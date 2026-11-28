import { z } from "zod";

export const merchantIdSchema = z.number().int().positive().max(2147483647);
const plain = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[<>\u0000-\u001f]/.test(value), "不得包含控制字符或 HTML");
const productKey = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "日期无效");
export const merchantQualificationSchema = z.object({
  name: plain(100),
  // Internal evidence/reference identifier, not a public file URL.
  reference: plain(160).refine(value => !/https?:|\/\/|[\\/]/i.test(value), "请填写内部资质核验引用，不得填写文件地址"),
  validFrom: date,
  validUntil: date,
  productKeys: z.array(productKey).max(100).refine(keys => new Set(keys).size === keys.length, "商品范围重复"),
}).strict().refine(value => value.validUntil >= value.validFrom, "资质结束日期不得早于开始日期");
export const merchantProfileSchema = z.object({
  legalName: plain(120),
  entityType: z.enum(["company", "sole_proprietor", "individual"]),
  unifiedCreditCode: z.string().regex(/^[0-9A-HJ-NPQRTUWXY]{18}$/, "统一社会信用代码应为18位规范字符").nullable(),
  businessAddress: plain(300),
  qualifications: z.array(merchantQualificationSchema).max(30),
  qualificationsNotApplicableReason: plain(300).nullable(),
  reviewStatus: z.enum(["pending", "approved", "rejected"]),
  reviewNote: plain(500).nullable(),
  aftersalesContact: z.object({
    name: plain(80),
    phone: z.string().trim().regex(/^[+0-9() -]{5,32}$/, "售后电话格式无效"),
    email: z.string().trim().email().max(160).nullable(),
    serviceHours: plain(100),
  }).strict(),
}).strict().superRefine((profile, ctx) => {
  if (profile.entityType !== "individual" && !profile.unifiedCreditCode)
    ctx.addIssue({ code: "custom", path: ["unifiedCreditCode"], message: "经营主体必须提供统一社会信用代码" });
  if (!profile.qualifications.length && !profile.qualificationsNotApplicableReason)
    ctx.addIssue({ code: "custom", path: ["qualifications"], message: "必须提供适用资质或填写不适用的管理员核验理由" });
  if (profile.qualifications.length && profile.qualificationsNotApplicableReason)
    ctx.addIssue({ code: "custom", path: ["qualificationsNotApplicableReason"], message: "已有适用资质时不得同时填写不适用理由" });
  if (profile.reviewStatus === "rejected" && !profile.reviewNote)
    ctx.addIssue({ code: "custom", path: ["reviewNote"], message: "审核拒绝必须填写说明" });
});
export type MibanMerchantProfile = z.infer<typeof merchantProfileSchema>;
export type MibanMerchantProfileDTO = {
  supplierId: number;
  profile: MibanMerchantProfile | null;
  version: number;
  reviewedBy: number | null;
  reviewedAt: number | null;
};
export const merchantProfileInputSchema = z.object({ supplierId: merchantIdSchema }).strict();
export const merchantSaveProfileSchema = z.object({
  supplierId: merchantIdSchema,
  expectedVersion: z.number().int().min(0).max(2147483646),
  requestId: z.string().uuid(),
  profile: merchantProfileSchema,
}).strict();
export type MibanMerchantSaveInput = z.infer<typeof merchantSaveProfileSchema>;
export const merchantProductSellerSchema = z.object({ productKey }).strict();
export const merchantOrderSellerSchema = z.object({ orderId: merchantIdSchema }).strict();

/** This explicit allowlist excludes credit codes, evidence identifiers/URLs, review notes and reviewer IDs. */
export type MibanSellerDTO = {
  supplierId: number | null;
  status: "verified" | "unverified" | "expired" | "pending_assignment";
  legalName: string | null;
  entityType: MibanMerchantProfile["entityType"] | null;
  businessAddress: string | null;
  aftersalesContact: MibanMerchantProfile["aftersalesContact"] | null;
  qualifications: { name: string; validFrom: string; validUntil: string }[];
  profileVersion: number | null;
  source: "current_profile" | "order_snapshot" | "legacy_unknown";
  capturedAt: number | null;
  message: string;
};
export function merchantQualificationState(profile: MibanMerchantProfile, now: number, productKey?: string): "valid" | "expired" | "missing" {
  if (!profile.qualifications.length) return profile.qualificationsNotApplicableReason ? "valid" : "missing";
  const applicable = profile.qualifications.filter(item => !productKey || !item.productKeys.length || item.productKeys.includes(productKey));
  if (!applicable.length) return "missing";
  const today = new Date(now).toISOString().slice(0, 10);
  return applicable.every(item => item.validFrom <= today && item.validUntil >= today) ? "valid" : "expired";
}
export function unknownMibanSeller(source: MibanSellerDTO["source"] = "legacy_unknown"): MibanSellerDTO {
  return { supplierId: null, status: "pending_assignment", legalName: null, entityType: null, businessAddress: null,
    aftersalesContact: null, qualifications: [], profileVersion: null, source, capturedAt: null,
    message: "销售商家待确认，米伴负责处理" };
}
export function toPublicMibanSeller(dto: MibanMerchantProfileDTO, active: boolean, now: number, productKey?: string): MibanSellerDTO {
  const profile = dto.profile;
  const state = profile ? merchantQualificationState(profile, now, productKey) : "missing";
  const approved = !!profile && profile.reviewStatus === "approved" && dto.reviewedBy !== null && dto.reviewedAt !== null;
  const status = !active || !approved || state === "missing" ? "unverified" : state === "expired" ? "expired" : "verified";
  return { supplierId: dto.supplierId, status, legalName: approved ? profile!.legalName : null,
    entityType: approved ? profile!.entityType : null, businessAddress: approved ? profile!.businessAddress : null,
    aftersalesContact: approved ? { ...profile!.aftersalesContact } : null,
    qualifications: approved ? profile!.qualifications.filter(item => !productKey || !item.productKeys.length || item.productKeys.includes(productKey)).map(({ name, validFrom, validUntil }) => ({ name, validFrom, validUntil })) : [],
    profileVersion: dto.version, source: "current_profile", capturedAt: null,
    message: status === "verified" ? "销售商家经营资料已由米伴管理员核验；商家独立承担销售及售后责任，米伴提供聚合与监督。" : status === "expired" ? "销售商家资质尚未生效或已过期，暂不能创建新订单。" : "销售商家资料尚未完成有效核验，暂不能创建新订单。" };
}

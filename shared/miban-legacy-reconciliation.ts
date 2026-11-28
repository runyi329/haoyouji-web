import { z } from "zod";
import { MIBAN_PAYMENT_ASSETS, paymentDecimalUnits, paymentUnitsText } from "./miban-wallet-payment";

export const LEGACY_REVIEW_LABEL = "历史证据已人工核对（不改原卖家／支付／应结）";
export const legacyIdSchema = z.string().regex(/^[1-9]\d{0,19}$/, "编号必须为精确十进制字符串").refine(v => { try { return BigInt(v) <= BigInt("18446744073709551615"); } catch { return false; } }, "编号超出范围");
export const legacyMoneySchema = z.string().regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/, "原币最多18位小数，不支持科学计数法").refine(v => { try { return paymentDecimalUnits(v) > BigInt(0); } catch { return false; } }, "原币必须大于零");
export function legacyUnits(value: unknown): bigint {
  if (typeof value !== "string" || !/^-?(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(value)) throw new Error("来源金额精度不可核验");
  return paymentDecimalUnits(value);
}
export function legacyMoney(value: unknown): string { return paymentUnitsText(legacyUnits(value)); }
const text = z.string().trim().min(1).max(500).refine(v => !/[<>\x00-\x1f\x7f]/.test(v), "不接受HTML或控制字符");
const reference = z.string().min(1).max(160).regex(/^[A-Za-z0-9\u3400-\u9fff][A-Za-z0-9\u3400-\u9fff_.:/#-]*$/).refine(v => !/^(?:https?|file|data|javascript):/i.test(v) && !v.includes("://"), "仅内部证据编号，不接受URL");
const epoch = z.number().int().min(1).max(8640000000000000);
const asset = z.string().refine(v => (MIBAN_PAYMENT_ASSETS as readonly string[]).includes(v), "不支持或非规范资产码");
export const legacySellerEvidenceSchema = z.object({ kind: z.literal("seller"), supplierId: legacyIdSchema, legalName: text.max(160), occurredAt: epoch, internalReference: reference, note: text }).strict();
export const legacyPaymentEvidenceSchema = z.object({ kind: z.literal("payment"), assetCode: asset, amount: legacyMoneySchema, paidAt: epoch, sourceKind: z.enum(["af_manual_balances", "ai_wallet_asset_entries", "external_document"]), sourceEntryId: legacyIdSchema.optional(), internalReference: reference, note: text }).strict().superRefine((v, ctx) => {
  if ((v.sourceKind === "external_document") === (v.sourceEntryId !== undefined)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "内部来源必须有流水编号，外部资料不能冒充内部流水" });
});
export const legacyEvidenceSchema = z.union([legacySellerEvidenceSchema, legacyPaymentEvidenceSchema]);
export const legacyListSchema = z.object({ afterId: legacyIdSchema.optional(), limit: z.number().int().min(1).max(50).default(20), orderNo: z.string().trim().min(1).max(32).optional(), supplierId: legacyIdSchema.optional(), issue: z.enum(["all", "seller_unknown", "payment_missing", "needs_review"]).default("all") }).strict();
export const legacyDetailSchema = z.object({ orderId: legacyIdSchema }).strict();
const command = { orderId: legacyIdSchema, expectedVersion: z.number().int().min(0).max(2147483646), sourceHash: z.string().regex(/^[a-f0-9]{64}$/), requestId: z.string().uuid() };
export const legacyRegisterSchema = z.object({ ...command, evidence: legacyEvidenceSchema }).strict();
export const legacyReviewSchema = z.object({ ...command, evidenceId: z.string().uuid(), decision: z.enum(["approved", "rejected"]), note: text }).strict();
export type LegacyEvidenceInput = z.infer<typeof legacyEvidenceSchema>;
export type LegacyRegisterInput = z.infer<typeof legacyRegisterSchema>;
export type LegacyReviewInput = z.infer<typeof legacyReviewSchema>;
export type LegacyListInput = z.infer<typeof legacyListSchema>;
export type LegacyEvidenceDTO = { id: string; evidence: LegacyEvidenceInput; status: "pending" | "approved" | "rejected"; registeredBy: string; registeredAt: number; reviewedBy: string | null; reviewedAt: number | null; reviewNote: string | null; baseHash: string; sourceDigest: string | null; verifiedInternalSource: boolean; stale: boolean; sourceError: string | null };
export type LegacyAuditDTO = { action: string; actorId: string; createdAt: number; before: unknown; after: unknown; requestId: string };
export type LegacyDetailDTO = { orderId: string; orderNo: string; status: string; createdAt: number | null; buyerId: string; fulfillmentSupplierId: string | null; originalSeller: { supplierId: string; legalName: string } | null; paymentSnapshots: Array<{ assetCode: string; amount: string | null; entryId: string | null; verified: boolean; reason: string | null }>; reasons: string[]; version: number; sourceHash: string; evidence: LegacyEvidenceDTO[]; audits: LegacyAuditDTO[]; reviewLabel: string; financialUseAllowed: false };
export type LegacyPageDTO = { items: LegacyDetailDTO[]; nextCursor: string | null };

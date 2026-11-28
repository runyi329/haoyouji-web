import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max).refine(s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s), "不得包含HTML或控制字符");
export const d06SupplierId = z.string().regex(/^[1-9]\d{0,9}$/).refine(s => BigInt(s) <= BigInt("2147483647"), "商家编号无效");
export const d06Epoch = z.number().int().positive().max(8640000000000000);
const reference = text(300);
export const d06SupplierInput = z.object({ supplierId: d06SupplierId }).strict();
const command = { requestId: z.string().uuid() };
export const d06InvitationInput = d06SupplierInput.extend({ ...command, invitationReference: reference, invitedAt: d06Epoch }).strict();
export const d06Disclosure = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("licence_link"), url: z.string().url().max(1000).refine(s => { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password; }, "公示链接须为无凭据HTTPS地址") }).strict(),
  z.object({ kind: z.literal("exemption"), statement: text(1000), legalBasis: text(500), professionalReviewReference: reference }).strict(),
]);
export const d06ChangeInput = d06SupplierInput.extend({ ...command, expectedProfileVersion: z.number().int().positive(), changeNote: text(2000), disclosure: d06Disclosure }).strict();
export const d06ReviewInput = d06SupplierInput.extend({ ...command, changeId: z.string().uuid(), decision: z.enum(["approved", "rejected"]), reviewReference: reference, reason: text(1000) }).strict();
export const d06RuleDraftInput = z.object({ ...command, ruleKey: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/), title: text(160), body: z.string().max(100000) }).strict();
export const d06RuleActionInput = z.object({ ...command, ruleId: z.string().uuid(), action: z.enum(["consultation", "publish"]), professionalReviewReference: reference, effectiveAt: d06Epoch.optional(), publicationConfirmed: z.literal(true) }).strict();
export const d06RuleSearchInput = z.object({ query: z.string().trim().max(120).default(""), includeHistory: z.boolean().default(false) }).strict();
export const d06RuleIdInput = z.object({ ruleId: z.string().uuid() }).strict();
export const d06AcceptanceInput = d06SupplierInput.extend({ ...command, ruleId: z.string().uuid(), contentHash: z.string().regex(/^[a-f0-9]{64}$/), representativeName: text(120), authorityReference: reference, activelyAccepted: z.literal(true) }).strict();
export const d06OfflineInput = d06SupplierInput.extend({ ...command, documentVersion: text(120), documentReference: reference, documentSha256: z.string().regex(/^[a-f0-9]{64}$/), merchantRepresentative: text(120), merchantAuthorityReference: reference, platformRepresentative: text(120), platformAuthorityReference: reference, signedAt: d06Epoch, verificationReference: reference }).strict();
export const d06OpinionInput = z.object({ ...command, ruleId: z.string().uuid(), opinion: text(4000) }).strict();
export const d06ReplyInput = z.object({ ...command, opinionId: z.string().uuid(), reply: text(4000) }).strict();
export type D06Disclosure = z.infer<typeof d06Disclosure>;
export type D06Rule = { id: string; ruleKey: string; version: number; title: string; body: string; contentHash: string; status: "draft" | "consultation" | "published"; createdAt: number; consultationAt: number | null; publishedAt: number | null; effectiveAt: number | null };
export type D06PublicDisclosure = { supplierId: string; status: "approved" | "pending_completion" | "review_due"; legalName: string | null; disclosure: { kind: "licence_link"; url: string } | { kind: "exemption"; statement: string; legalBasis: string } | null; reviewedAt: number | null; reviewDueAt: number | null; message: string };
/** Six calendar months, clamped at month end; never infer a historic review date. */
export function d06ReviewDueAt(reviewedAt: number): number {
  const d = new Date(reviewedAt); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 6);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.getTime();
}
export function d06PublicDisclosure(supplierId: string, raw: { legalName: string; disclosure: D06Disclosure; reviewedAt: number } | null, now: number): D06PublicDisclosure {
  if (!raw) return { supplierId, status: "pending_completion", legalName: null, disclosure: null, reviewedAt: null, reviewDueAt: null, message: "经营公示待完善，请联系米伴核验；不代表已准入。" };
  const due = d06ReviewDueAt(raw.reviewedAt);
  const disclosure = raw.disclosure.kind === "licence_link" ? { kind: "licence_link" as const, url: raw.disclosure.url } : { kind: "exemption" as const, statement: raw.disclosure.statement, legalBasis: raw.disclosure.legalBasis };
  return { supplierId, status: now >= due ? "review_due" : "approved", legalName: raw.legalName, disclosure, reviewedAt: raw.reviewedAt, reviewDueAt: due, message: now >= due ? "经营主体定期复核已到期，需米伴人工复核。" : "仅公示已批准经营信息；主体及食品文案仍由专业人员核验。" };
}
export function d06RuleDownload(rule: D06Rule): { filename: string; mimeType: string; content: string; contentHash: string } {
  return { filename: `${rule.ruleKey}-v${rule.version}.txt`, mimeType: "text/plain;charset=utf-8", contentHash: rule.contentHash, content: `${rule.title}\n版本：${rule.version}\n正文SHA256：${rule.contentHash}\n公示时间(epoch毫秒)：${rule.publishedAt ?? "尚未发布"}\n生效时间(epoch毫秒)：${rule.effectiveAt ?? "尚未确定"}\n\n${rule.body}\n` };
}

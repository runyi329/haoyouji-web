import { z } from "zod";

export const d13Id = z.string().regex(/^[1-9]\d{0,19}$/).refine(v => BigInt(v) <= BigInt("18446744073709551615"), "ID超出范围");
export const d13SupplierId = d13Id.refine(v => BigInt(v) <= BigInt("2147483647"), "现有商家ID超出范围");
const text = (max = 2000) => z.string().trim().min(1).max(max).refine(v => !/[<>\u0000]/.test(v), "仅允许纯文本");
export const d13Reference = text(240).refine(v => !/^(https?:|javascript:|data:)/i.test(v), "仅保存资料编号，不开放私有下载链接");
export const d13SourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("merchant_profile"), version: z.number().int().positive() }).strict(),
  z.object({ kind: z.enum(["aftersale", "aftersale_item"]), id: d13Id, orderId: d13Id }).strict(),
]);
export const d13FieldsSchema = z.object({
  title: text(160), rule: z.object({ reference: d13Reference, version: text(80), clause: text(1000) }).strict(),
  scope: text(1000), sources: z.array(d13SourceSchema).min(1).max(20),
  internalEvidenceRefs: z.array(d13Reference).min(1).max(30),
  disclosedEvidenceRefs: z.array(d13Reference).max(30),
  conditions: z.array(z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/), text: text(500) }).strict()).min(1).max(20)
    .refine(v => new Set(v.map(x => x.id)).size === v.length, "恢复条件编号不能重复"),
}).strict();
export const d13CreateSchema = d13FieldsSchema.extend({ supplierId: d13SupplierId, reviewerId: d13SupplierId, requestId: z.string().uuid() }).strict();
export const d13ScopeSchema = z.object({ supplierId: d13SupplierId, mode: z.enum(["platform", "merchant"]) }).strict();
export const d13DetailSchema = d13ScopeSchema.extend({ caseId: z.string().uuid() }).strict();
export const d13ListSchema = d13ScopeSchema.extend({ page: z.number().int().min(1).max(10000).default(1), pageSize: z.number().int().min(1).max(50).default(20) }).strict();
const base = { supplierId: d13SupplierId, caseId: z.string().uuid(), expectedVersion: z.number().int().positive(), requestId: z.string().uuid() };
export const d13CommandSchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("edit"), fields: d13FieldsSchema }).strict(),
  z.object({ ...base, action: z.literal("archive"), reason: text() }).strict(),
  z.object({ ...base, action: z.literal("decide"), measure: z.enum(["rectification", "stop_new_orders"]), emergency: z.boolean(), reason: text() }).strict(),
  z.object({ ...base, action: z.literal("notify"), noticeText: text(), deliveryChannel: text(80), deliveryReference: d13Reference, deliveredAtMs: z.number().int().positive() }).strict(),
  z.object({ ...base, action: z.literal("appeal"), statement: text(), evidenceRefs: z.array(d13Reference).min(1).max(30) }).strict(),
  z.object({ ...base, action: z.literal("review"), outcome: z.enum(["uphold", "overturn", "remediate"]), reason: text(), evidenceRefs: z.array(d13Reference).min(1).max(30) }).strict(),
  z.object({ ...base, action: z.literal("request_restoration"), statement: text(), fulfillment: z.array(z.object({ conditionId: text(40), evidenceRef: d13Reference }).strict()).min(1).max(20) }).strict(),
  z.object({ ...base, action: z.literal("restore"), reason: text(), verifiedConditions: z.array(z.object({ conditionId: text(40), evidenceRef: d13Reference }).strict()).min(1).max(20) }).strict(),
  z.object({ ...base, action: z.literal("publish"), publicText: text(1200) }).strict(),
]);
export const d13StatusSchema = z.enum(["draft", "decided", "notified", "appealed", "reviewed", "restoration_pending", "resolved", "archived"]);
export const d13CaseSchema = d13FieldsSchema.extend({
  id: z.string().uuid(), supplierId: d13SupplierId, ownerId: d13SupplierId, reviewerId: d13SupplierId,
  decisionActorIds: z.array(d13SupplierId), status: d13StatusSchema, version: z.number().int().positive(),
  measure: z.enum(["none", "rectification", "stop_new_orders"]), emergency: z.boolean(), decisionReason: z.string(),
  blockNewOrders: z.boolean(), createdAtMs: z.number().int().positive(), updatedAtMs: z.number().int().positive(),
  sourceSnapshots: z.array(z.object({ kind: z.string(), id: z.string(), version: z.number().nullable(), status: z.string().nullable() }).strict()),
  notice: z.object({ text: z.string(), deliveryChannel: z.string(), deliveryReference: z.string(), deliveredAtMs: z.number(), recordedAtMs: z.number() }).strict().nullable(),
  appeal: z.object({ statement: z.string(), evidenceRefs: z.array(z.string()), submittedAtMs: z.number() }).strict().nullable(),
  review: z.object({ outcome: z.string(), reason: z.string(), evidenceRefs: z.array(z.string()), reviewedAtMs: z.number() }).strict().nullable(),
  restoration: z.object({ statement: z.string(), fulfillment: z.array(z.object({ conditionId: z.string(), evidenceRef: z.string() }).strict()), submittedAtMs: z.number() }).strict().nullable(),
  restorationDecision: z.object({ reason: z.string(), verifiedConditions: z.array(z.object({ conditionId: z.string(), evidenceRef: z.string() }).strict()), reviewedAtMs: z.number(), profileVersion: z.number() }).strict().nullable(),
  publication: z.object({ text: z.string(), publishedAtMs: z.number() }).strict().nullable(),
}).strict();
export type D13Case = z.infer<typeof d13CaseSchema>;
export type D13Command = z.infer<typeof d13CommandSchema>;
export type D13Event = { action: string; actorLabel: "平台监督" | "独立复核" | "当事商家"; atMs: number; version: number; text: string };
export type D13MerchantCase = ReturnType<typeof d13MerchantProjection>;
/** Rebuild allowlisted DTOs: never spread internal case JSON to merchant/public responses. */
export function d13MerchantProjection(c: D13Case) {
  return { id: c.id, supplierId: c.supplierId, title: c.title, rule: c.rule, scope: c.scope, conditions: c.conditions,
    status: c.status, version: c.version, measure: c.measure, emergency: c.emergency, blockNewOrders: c.blockNewOrders,
    disclosedEvidenceRefs: c.disclosedEvidenceRefs, notice: c.notice, appeal: c.appeal, review: c.review,
    restoration: c.restoration, restorationDecision: c.restorationDecision, publication: c.publication,
    createdAtMs: c.createdAtMs, updatedAtMs: c.updatedAtMs };
}
export function d13PublicProjection(c: D13Case) {
  return c.publication ? { caseId: c.id, supplierId: c.supplierId, status: c.status, text: c.publication.text, publishedAtMs: c.publication.publishedAtMs } : null;
}

import { z } from "zod";
import { settlementDecimalSchema, settlementUnits } from "./miban-settlement";
import type { StatementDTO } from "./miban-settlement-statements";
const id = z.string().regex(/^[1-9]\d{0,19}$/);
const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[<>\u0000-\u001f]/.test(v), "不得含HTML或控制字符");
const amount = settlementDecimalSchema.refine(v => settlementUnits(v) > BigInt(0), "原币金额必须大于零");
const asset = z.object({ assetCode: z.string().regex(/^[A-Z0-9]{1,16}$/), amount }).strict();
export const d24ScopeSchema = z.object({ supplierId: z.number().int().positive().max(2147483647), statementId: id }).strict();
export const d24RequestStatusSchema = d24ScopeSchema.extend({ requestId: z.string().uuid() }).strict();
export const d24RegisterSchema = d24ScopeSchema.extend({
  requestId: z.string().uuid(), expectedRevision: z.number().int().positive(), expectedVersion: z.number().int().positive(), expectedContentHash: z.string().regex(/^[a-f0-9]{64}$/),
  channel: text(40), channelReference: text(160), evidenceReference: text(160), evidenceDigest: z.string().regex(/^[a-f0-9]{64}$/), payer: text(160), payee: text(160), note: text(500),
  paidAtMs: z.number().int().nonnegative().max(8640000000000000), totals: z.array(asset).min(1).max(36),
  allocations: z.array(z.object({ orderId: id, assets: z.array(asset).min(1).max(36) }).strict()).min(1).max(500),
}).strict().superRefine((v, ctx) => {
  try { d24AssertConservation(v.totals, v.allocations); }
  catch (e) { ctx.addIssue({ code: "custom", message: e instanceof Error ? e.message : "逐币分配无效" }); }
});
export const d24CommandSchema = d24ScopeSchema.extend({ proofId: z.string().uuid(), expectedVersion: z.number().int().positive(), requestId: z.string().uuid(), evidenceReference: text(160), note: text(500) }).strict();
export type D24Register = z.infer<typeof d24RegisterSchema>;
export type D24Command = z.infer<typeof d24CommandSchema>;
export type D24Asset = { assetCode: string; amount: string };
export function d24AssertConservation(totals: D24Asset[], allocations: { orderId: string; assets: D24Asset[] }[]) {
  const declared = new Map<string, bigint>(), sums = new Map<string, bigint>(), orders = new Set<string>();
  for (const a of totals) { if (declared.has(a.assetCode)) throw new Error("凭证总额币种重复"); declared.set(a.assetCode, settlementUnits(a.amount)); }
  for (const l of allocations) {
    if (orders.has(l.orderId)) throw new Error("凭证订单范围重复"); orders.add(l.orderId);
    const seen = new Set<string>();
    for (const a of l.assets) { if (seen.has(a.assetCode)) throw new Error("同单币种重复"); seen.add(a.assetCode); sums.set(a.assetCode, (sums.get(a.assetCode) ?? BigInt(0)) + settlementUnits(a.amount)); }
  }
  if (sums.size !== declared.size || Array.from(declared).some(([code, n]) => n !== sums.get(code))) throw new Error("凭证逐币总额与订单分配不守恒，不可跨币抵销");
}
export function d24AssertScope(input: D24Register, s: StatementDTO) {
  if (!s.sourceCurrent || s.status !== "aligned" || s.openDispute || s.platformConfirmedBy == null || s.supplierConfirmedBy == null || s.platformConfirmedBy === s.supplierConfirmedBy || s.revision !== input.expectedRevision || s.version !== input.expectedVersion || s.contentHash !== input.expectedContentHash) throw new Error("双方确认版本或来源已失效，须修订并重新确认");
  for (const a of input.allocations) {
    const line = s.lines.find(l => l.orderId === a.orderId);
    if (!line || line.classification !== "reconcilable" || line.reviewReasons.length) throw new Error("凭证范围必须是本周期已到期、无售后暂缓的可靠订单");
    const expected = line.assets.filter(x => x.payable != null && settlementUnits(x.payable) > BigInt(0));
    if (expected.length !== a.assets.length || expected.some(x => !a.assets.some(y => y.assetCode === x.assetCode && settlementUnits(y.amount) === settlementUnits(x.payable)))) throw new Error("每单必须分配完整应结原币，不可部分、超额或换币");
  }
}
export type D24Proof = { id: string; supplierId: number; statementId: string; version: number; input: D24Register; recordedBy: number; recordedAtMs: number; reviewedBy: number | null; reviewedAtMs: number | null; merchantBy: number | null; merchantAtMs: number | null; appliedBy: number | null; appliedAtMs: number | null; label: string };
export const D24_LABEL = "外付资料存证／非系统打款、非渠道到账核验";
export function d24Status(p: D24Proof) { return p.appliedAtMs != null ? "已登记逐单外付（未核验到账）" : p.merchantBy != null ? "商家已确认收到资料（非到账）" : p.reviewedBy != null ? "已独立复核，待商家收到资料确认" : "待不同本人独立复核"; }

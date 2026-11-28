import { z } from "zod";

const epoch = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const evidence = z.string().trim().min(1).max(2000).refine(v => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(v), "证据不接受HTML或控制字符");
export const d30DispatchBasisSchema = z.enum(["tracking_entered", "carrier_collected"]);
/** Optional explicit promises only. No default from operations reminder thresholds. */
export const d30DispatchPromiseSchema = z.object({
  ordinary: z.object({ afterPaymentHours: z.number().int().min(1).max(8760), basis: d30DispatchBasisSchema }).strict().nullable(),
  subscription: z.object({ calendarDaysAfterScheduledDate: z.number().int().min(0).max(366), basis: d30DispatchBasisSchema }).strict().nullable(),
  publicRuleVersionRef: evidence.nullable(),
}).strict();
export type D30DispatchPromise = z.infer<typeof d30DispatchPromiseSchema>;
export const D30_UNKNOWN_PROMISE: D30DispatchPromise = { ordinary: null, subscription: null, publicRuleVersionRef: null };
export const d30FrozenPromiseSchema = z.object({
  productKey: z.string().min(1).max(80), productBasicsVersion: z.number().int().min(0),
  frozenAtMs: epoch, periodIndex: z.number().int().positive().nullable(), scheduledDate: z.string().nullable(),
  kind: z.enum(["ordinary", "subscription"]), deadlineAtMs: epoch.nullable(), basis: d30DispatchBasisSchema.nullable(),
  terms: d30DispatchPromiseSchema, deadlineMeaning: z.literal("dispatch_not_delivery"),
}).strict();
export type D30FrozenPromise = z.infer<typeof d30FrozenPromiseSchema>;

export function d30BeijingDayEnd(date: string, offset: number): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("订阅计划日期无效，不能推定发货承诺");
  const start = Date.parse(`${date}T00:00:00+08:00`);
  if (!Number.isFinite(start) || new Date(start + 8 * 3600000).toISOString().slice(0, 10) !== date) throw new Error("订阅计划日期无效");
  return start + (offset + 1) * 86400000 - 1;
}
export function freezeD30DispatchPromise(input: { productKey: string; productBasicsVersion: number; terms?: unknown; frozenAtMs: number; periodIndex?: number | null; scheduledDate?: string | null }): D30FrozenPromise {
  const terms = d30DispatchPromiseSchema.parse(input.terms ?? D30_UNKNOWN_PROMISE);
  const subscription = input.periodIndex != null;
  const promise = subscription ? terms.subscription : terms.ordinary;
  let deadlineAtMs: number | null = null;
  if (promise) {
    if (subscription) {
      if (!input.scheduledDate) throw new Error("订阅发货承诺须有本期计划日期");
      deadlineAtMs = d30BeijingDayEnd(input.scheduledDate, terms.subscription!.calendarDaysAfterScheduledDate);
    } else deadlineAtMs = input.frozenAtMs + terms.ordinary!.afterPaymentHours * 3600000;
  }
  return d30FrozenPromiseSchema.parse({ productKey: input.productKey, productBasicsVersion: input.productBasicsVersion, frozenAtMs: input.frozenAtMs,
    periodIndex: input.periodIndex ?? null, scheduledDate: input.scheduledDate ?? null, kind: subscription ? "subscription" : "ordinary", deadlineAtMs,
    basis: promise?.basis ?? null, terms, deadlineMeaning: "dispatch_not_delivery" });
}
export const d30ScopeSchema = z.object({ orderId: z.string().regex(/^[1-9]\d{0,19}$/), supplierId: z.number().int().positive().max(2147483647).optional() }).strict();
export const d30CompensationSchema = z.object({
  assetCode: z.string().regex(/^[A-Z][A-Z0-9_]{0,31}$/),
  amount: z.string().regex(/^(?:0|[1-9]\d{0,29})(?:\.\d{1,18})?$/).refine(v => BigInt(v.replace(".", "").replace(/^0+/, "") || "0") > BigInt(0), "补偿金额须大于0，原币最多18位"),
  responsibleParty: z.enum(["supplier", "platform"]), responsibilityRef: evidence, approvalEvidence: evidence,
}).strict();
export type D30Compensation = z.infer<typeof d30CompensationSchema>;
export const d30CommandSchema = d30ScopeSchema.extend({
  requestId: z.string().uuid(), expectedVersion: z.number().int().min(0).max(2147483646),
  action: z.enum(["note", "propose_extension", "accept_extension", "reject_extension", "record_collection", "review", "approve_compensation", "resolve"]),
  evidence, proposalId: z.string().uuid().optional(), deadlineAtMs: epoch.optional(),
  trackingCompany: z.string().trim().min(1).max(32).optional(), trackingNo: z.string().trim().min(4).max(64).optional(), collectedAtMs: epoch.optional(),
  compensation: d30CompensationSchema.optional(),
}).strict().superRefine((v, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (v.action === "propose_extension" && !v.deadlineAtMs) issue("延期须明确新的epoch毫秒截止");
  if (["accept_extension", "reject_extension"].includes(v.action) && !v.proposalId) issue("本人确认须引用当前提议ID");
  if (v.action === "record_collection" && (!v.trackingCompany || !v.trackingNo || !v.collectedAtMs)) issue("揽收须记录当前运单、时间和证据");
  if (v.action === "approve_compensation" && !v.compensation) issue("补偿仅审批留证，须有原币金额、责任与审批依据");
  if (v.action !== "approve_compensation" && v.compensation) issue("此动作不接受补偿字段");
  if (v.action !== "propose_extension" && v.deadlineAtMs !== undefined) issue("此动作不接受截止字段");
  if (!["accept_extension", "reject_extension"].includes(v.action) && v.proposalId) issue("此动作不接受提议ID");
  if (v.action !== "record_collection" && (v.trackingCompany || v.trackingNo || v.collectedAtMs)) issue("此动作不接受揽收字段");
});
export type D30Command = z.infer<typeof d30CommandSchema>;
export const d30StateSchema = z.object({
  orderId: z.string().regex(/^[1-9]\d{0,19}$/), version: z.number().int().min(0).max(2147483647), updatedAtMs: epoch.nullable(),
  status: z.enum(["negotiating", "resolved"]),
  proposals: z.array(z.object({ id: z.string().uuid(), deadlineAtMs: epoch, actorId: z.number().int().positive(), evidence,
    status: z.enum(["pending", "accepted", "rejected", "superseded"]), acceptedBy: z.number().int().positive().optional(), acceptedAtMs: epoch.optional(), acceptanceEvidence: evidence.optional(),
  }).strict()).max(500),
  collection: z.object({ trackingCompany: z.string().min(1).max(32), trackingNo: z.string().min(4).max(64), collectedAtMs: epoch, evidence, actorId: z.number().int().positive() }).strict().nullable(),
  compensation: d30CompensationSchema.extend({ approvedBy: z.number().int().positive(), approvedAtMs: epoch, paymentStatus: z.literal("not_executed") }).strict().nullable(),
}).strict().superRefine((s, ctx) => {
  if (new Set(s.proposals.map(p => p.id)).size !== s.proposals.length || s.proposals.filter(p => p.status === "pending").length > 1)
    ctx.addIssue({ code: "custom", message: "提议重复或多个待回复提议，待核对" });
  for (const p of s.proposals) if (["accepted", "rejected"].includes(p.status) && (!p.acceptedBy || p.acceptedBy === p.actorId || !p.acceptedAtMs || !p.acceptanceEvidence))
    ctx.addIssue({ code: "custom", message: "延期缺买家本人同意/拒绝证据" });
});
export type D30State = {
  orderId: string; version: number; updatedAtMs: number | null; status: "negotiating" | "resolved";
  proposals: { id: string; deadlineAtMs: number; actorId: number; evidence: string; status: "pending" | "accepted" | "rejected" | "superseded"; acceptedBy?: number; acceptedAtMs?: number; acceptanceEvidence?: string }[];
  collection: { trackingCompany: string; trackingNo: string; collectedAtMs: number; evidence: string; actorId: number } | null;
  compensation: (D30Compensation & { approvedBy: number; approvedAtMs: number; paymentStatus: "not_executed" }) | null;
};
export const emptyD30State = (orderId: string): D30State => ({ orderId, version: 0, updatedAtMs: null, status: "negotiating", proposals: [], collection: null, compensation: null });
export function assessD30Dispatch(promise: D30FrozenPromise, state: D30State, observed: { nowMs: number; enteredAtMs: number | null; trackingCompany: string | null; trackingNo: string | null }) {
  const accepted = state.proposals.filter(p => p.status === "accepted");
  const deadlineAtMs = promise.deadlineAtMs == null ? null : Math.max(promise.deadlineAtMs, ...accepted.map(p => p.deadlineAtMs));
  if (deadlineAtMs == null || promise.basis == null) return { status: "unknown" as const, deadlineAtMs, dispatchAtMs: null, originalDeadlineAtMs: promise.deadlineAtMs };
  const collection = state.collection;
  const dispatchAtMs = promise.basis === "tracking_entered" ? observed.enteredAtMs :
    collection && collection.trackingNo === observed.trackingNo && collection.trackingCompany === observed.trackingCompany ? collection.collectedAtMs : null;
  return { status: dispatchAtMs != null ? (dispatchAtMs <= deadlineAtMs ? "on_time" as const : "late" as const) : observed.nowMs > deadlineAtMs ? "overdue_unverified" as const : "pending" as const,
    deadlineAtMs, dispatchAtMs, originalDeadlineAtMs: promise.deadlineAtMs };
}
export type D30Detail = {
  orderId: string; orderNo: string; supplierId: number | null; viewer: "buyer" | "supplier" | "platform";
  storage: "ready" | "not_initialized"; state: D30State; promises: D30FrozenPromise[];
  assessments: ReturnType<typeof assessD30Dispatch>[]; events: { id: string; requestId: string; action: string; actorId: number; evidence: string; createdAtMs: number }[];
  notice: string;
};

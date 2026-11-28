import { z } from "zod";

const id = z.string().regex(/^[1-9]\d{0,19}$/);
const uuid = z.string().uuid().transform(value => value.toLowerCase());
export const mibanD21DetailSchema = z.object({ orderId: id, supplierId: z.number().int().positive().max(2147483647).optional() }).strict();
export const mibanD21PolicySchema = z.object({
  mode: z.literal("merchant_review"),
  assistanceAfterHours: z.number().int().min(1).max(720),
  effectiveFromMs: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  approvalReference: z.string().trim().min(1).max(1000),
  buyerExplanation: z.string().trim().min(1).max(2000),
}).strict();
export const mibanD21PolicyResultSchema = z.object({ requestId: uuid }).strict();
export const mibanD21SavePolicySchema = mibanD21PolicySchema.extend({ expectedVersion: z.number().int().min(0).max(2147483646), requestId: uuid }).strict();
export type MibanD21Policy = z.infer<typeof mibanD21PolicySchema> & {
  version: number; source: "approved_record" | "review_default"; approvedBy: string | null; recordedAtMs: number | null;
};
export const MIBAN_D21_DEFAULT_POLICY: MibanD21Policy = {
  mode: "merchant_review", assistanceAfterHours: 48, effectiveFromMs: 1,
  approvalReference: "", buyerExplanation: "未发货订单可请求取消，由商家审核；米伴接受问题反馈与平台协助。申请、提醒或超过协助阈值均不自动退资金。",
  version: 0, source: "review_default", approvedBy: null, recordedAtMs: null,
};
export const MIBAN_D21_CANCELLATION_NOTICE = "钱包已同步扣款，pending是已付待发货，不是待支付。取消须审核，资金仅在既有原币退款事务成功并核对实际流水后确认返还，不设待支付倒计时或超时自动关单。";
export const MIBAN_D21_BENEFIT_NOTICE = "全年计划只取消部分未来月份不会返券；同次核销关联的整车全部订单均取消，才恢复一次使用次数。保持原有效期，不延长、不追收其他子单差额；已发货部分退款不触发此规则。";
export type MibanD21LinkedOrder = { orderId: string; orderNo: string | null; status: string | null; ownerId: string | null };
/** The same predicate is used by the original refund restoration hook after its existing snapshot proof. */
export function mibanD21AllLinkedOrdersCancelled(orders: Array<{ status: unknown }>): boolean {
  return orders.length > 0 && orders.every(order => order.status === "cancelled");
}
export type MibanD21BenefitProgress = {
  usageId: string; name: string; restored: boolean; originalEnds: string | null;
  state: "restored" | "awaiting_all_cancelled" | "eligible_pending_execution" | "unknown";
  linkedOrders: MibanD21LinkedOrder[]; reason: string;
};
export function mibanD21BenefitProgress(input: {
  usageId: string; name: string; restored: boolean; originalEnds: string | null;
  buyerId: string; verifiedAssociation: boolean; linkedOrders: MibanD21LinkedOrder[];
}): MibanD21BenefitProgress {
  const known = input.verifiedAssociation && input.linkedOrders.length > 0 && input.linkedOrders.every(order => order.ownerId === input.buyerId && !!order.status);
  const all = known && mibanD21AllLinkedOrdersCancelled(input.linkedOrders);
  const state = !known || (input.restored && !all) ? "unknown" : input.restored ? "restored" : all ? "eligible_pending_execution" : "awaiting_all_cancelled";
  return { usageId: input.usageId, name: input.name, restored: input.restored, originalEnds: input.originalEnds, state,
    linkedOrders: known ? input.linkedOrders.map(({ ownerId: _ownerId, ...order }) => ({ ...order, ownerId: null })) : [],
    reason: state === "unknown" ? "核销关联或归属证据待核对，不能承诺返券" : state === "restored" ? "原核销记录已恢复一次，仍按原有效期使用" : state === "eligible_pending_execution" ? "全部关联订单已取消，尚未见恢复记录，请米伴核对；页面不会自行返券" : "仍有未取消关联订单，部分月份或部分子单取消不返券" };
}
export type MibanD21CaseProgress = {
  id: string; version: number; status: string; refundStatus: string; reply: string | null;
  requestedAtMs: number | null; assistanceAtMs: number | null; overdue: boolean;
  policy: MibanD21Policy | null; timeReason: string | null;
  events: Array<{ id: string; action: string; atMs: number | null }>;
};
export type MibanD21Detail = { orderId: string; orderNo: string; orderStatus: string; policy: MibanD21Policy; cases: MibanD21CaseProgress[]; benefits: MibanD21BenefitProgress[]; benefitEvidence: "available" | "unknown"; notice: string; benefitNotice: string };
export function mibanD21AssistanceProgress(status: string, requestedAtMs: number | null, policy: MibanD21Policy | null, now: number) {
  const assistanceAtMs = requestedAtMs !== null && policy !== null ? requestedAtMs + policy.assistanceAfterHours * 3600_000 : null;
  return { assistanceAtMs, overdue: assistanceAtMs !== null && now >= assistanceAtMs && ["pending", "replied"].includes(status) };
}

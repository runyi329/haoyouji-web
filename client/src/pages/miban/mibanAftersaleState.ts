import { getMibanOrderWalletPaymentSummary } from "@shared/miban-wallet-payment";
import type { MibanAftersaleDTO } from "@shared/miban-aftersale";

/** UI reads only the service DTO; no browser-entered amount can become a refund. */
export type MibanAftersaleView = MibanAftersaleDTO;
export type AftersaleAction = "approve_refund" | "reject" | "reply" | "intervene";
export const aftersaleInputClass = "w-full min-w-0 min-h-11 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[16px] text-gray-800 outline-none focus:border-orange-400 disabled:opacity-50";
export const aftersaleButtonClass = "inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-orange-200 px-3 py-2 text-sm font-semibold text-orange-700 disabled:cursor-not-allowed disabled:opacity-50";
export function canRequestUnshippedRefund(status: string): boolean {
  return ["pending", "confirmed", "packing"].includes(status);
}
export function canOpenAftersale(status: string): boolean {
  return canRequestUnshippedRefund(status) || ["shipped", "delivered"].includes(status);
}
export function isAftersaleOpen(request: MibanAftersaleView): boolean {
  return request.refundStatus !== "refunded" && ["pending", "replied", "escalated"].includes(request.status);
}
export function canMutateAftersale(request: MibanAftersaleView): boolean {
  return isAftersaleOpen(request) && Number.isSafeInteger(request.version) && request.version > 0 && request.id > 0 && request.source === "case" && !request.readOnly;
}
export function canEscalateAftersale(request: MibanAftersaleView): boolean {
  return request.refundStatus !== "refunded" && ["pending", "replied", "rejected"].includes(request.status) && Number.isSafeInteger(request.version) && request.version > 0 && request.id > 0 && request.source === "case" && !request.readOnly;
}
export function aftersaleStatusText(request: MibanAftersaleView): string {
  if (request.refundStatus === "refunded") return request.evidenceLevel===undefined||request.evidenceLevel==="actual_entries"?"已退款到账":"原退款处理记录 · 实际流水待核对";
  if (request.status === "completed" || request.status === "refunded") return "历史处理记录 · 退款待核对";
  return ({ pending: "待处理", replied: "已回复 · 处理中", approved: "已审批 · 尚未到账", rejected: "已拒绝", escalated: "平台介入处理中", settled: "普通投诉双方和解（非资金终局）", closed: "已关闭" } as Record<string, string>)[request.status] ?? "状态待核对";
}
export function aftersalePaymentText(request: MibanAftersaleView): string | null {
  if (request.refundStatus !== "refunded" || (request.evidenceLevel!==undefined&&request.evidenceLevel!=="actual_entries")) return null;
  const snapshot = getMibanOrderWalletPaymentSummary(request);
  return snapshot && snapshot !== "支付记录待核实" ? snapshot : null;
}
export function newAftersaleRequestId(): string {
  if (!globalThis.crypto?.randomUUID) throw new Error("当前环境无法安全生成请求编号，请使用 HTTPS 页面后重试。");
  return globalThis.crypto.randomUUID();
}
/** Synchronous lock closes the gap before React/useMutation pending rerenders.
 * A failed identical command retains its UUID for a safe response-loss retry. */
export function createAftersaleCommandGate(makeId = newAftersaleRequestId) {
  let pending = false;
  let previous: { fingerprint: string; requestId: string } | null = null;
  return {
    get pending() { return pending; },
    async run<T>(fingerprint: string, executor: (requestId: string) => Promise<T>): Promise<{ skipped: true } | { skipped: false; value: T }> {
      if (pending) return { skipped: true };
      pending = true;
      try {
        if (!previous || previous.fingerprint !== fingerprint) previous = { fingerprint, requestId: makeId() };
        const value = await executor(previous.requestId);
        previous = null;
        return { skipped: false, value };
      } finally {
        pending = false;
      }
    },
  };
}

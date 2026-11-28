import type { MibanOperationLink } from "@shared/miban-operations";
export type MibanOperationFocus = { tab: "orders" | "aftersale"; orderId: number; caseId: number | null };
const validId = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2147483647;
/** UI navigation only. Destination queries/mutations keep their original current authorization. */
export function resolveMibanOperationFocus(link: MibanOperationLink, mode: "platform" | "supplier" | "self", supplierId?: number): MibanOperationFocus | null {
  if (!link || !validId(link.orderId) || (link.caseId !== null && !validId(link.caseId)) || (link.supplierId !== null && !validId(link.supplierId))) return null;
  const targets = mode === "platform" ? ["admin_orders", "admin_aftersale"] : mode === "supplier" ? ["supplier_orders", "supplier_aftersale"] : ["buyer_orders"];
  if (!targets.includes(link.target)) return null;
  if (mode === "supplier" && (!validId(supplierId) || link.supplierId !== supplierId)) return null;
  const tab = link.target.endsWith("aftersale") ? "aftersale" : "orders";
  if (tab === "aftersale" && link.caseId === null) return null;
  return { tab, orderId: link.orderId, caseId: link.caseId };
}
export function MibanOperationFocusNotice({ orderId, caseId, onClear }: { orderId?: number; caseId?: number | null; onClear?: () => void }) {
  if (!validId(orderId)) return null;
  return <div role="status" className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[3px] border border-orange-200 bg-orange-50 p-3 text-xs leading-5 text-orange-800"><span>已定位订单 #{orderId}{validId(caseId) ? ` · 售后 #${caseId}` : ""}。仅显示当前仍有权访问的对应记录。</span>{onClear && <button type="button" onClick={onClear} className="min-h-11 shrink-0 px-3 font-semibold">查看全部</button>}</div>;
}

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { resolveMibanD14StockHandoff } from "@shared/miban-architecture-d14-stock-handoff";
import SupplierInventoryPanel from "./SupplierInventoryPanel";
import SupplierProductManagement from "./SupplierProductManagement";

const buttonClass = "min-h-11 w-full rounded-xl border border-orange-200 bg-white px-3 py-2 text-sm font-semibold text-orange-600 disabled:opacity-50";
/** No legacy writes, new hooks or new stock facts. The real existing workspaces
 * perform current scope/permission/version/UUID checks; routing is not a grant. */
export default function MibanArchitectureD14StockHandoff(props: { productKey: string; skuId: string }) {
  const identity = trpc.auth.me.useQuery(undefined, { retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const actor = identity.data;
  const ready = identity.isSuccess && !identity.error && !identity.isFetching && !!actor?.id && actor.role === "super_admin";
  const catalog = trpc.supplier.adminCatalog.useQuery(undefined, { enabled: ready, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const handoff = ready && catalog.isSuccess && !catalog.error && !catalog.isFetching && catalog.data
    ? resolveMibanD14StockHandoff(catalog.data, props.productKey, props.skuId) : null;
  if (!ready) return <p role="status" className="break-words text-xs leading-5">旧库存及上下架只读。本人管理员身份尚未核验，不能打开处理工作区。</p>;
  if (!handoff) return <div className="space-y-2"><p role={catalog.error ? "alert" : "status"} className="break-words text-xs leading-5">{catalog.error ? "商家归属读取失败，不使用旧范围或猜测平台归属。" : "正在核对当前商家归属，旧入口保持只读。"}</p><button type="button" className={buttonClass} disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>重新读取归属</button></div>;
  if (handoff.kind === "manual_review") return <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-3 text-xs leading-5"><p>{handoff.reason}</p><p>由平台核对实际主体、盘点与授权后，使用统一受保护命令处理；不以旧表单数量相等作为授权证据。原奖金编辑独立保留。</p></div>;
  return <AssignedWorkspace key={`${actor.id}:${handoff.supplierId}:${props.productKey}:${props.skuId}`} actorId={String(actor.id)} handoff={handoff} />;
}
function AssignedWorkspace({ actorId, handoff }: { actorId: string; handoff: Extract<ReturnType<typeof resolveMibanD14StockHandoff>, { kind: "assigned" }> }) {
  const [mode, setMode] = useState<"inventory" | "listing" | null>(null);
  const [enabled, setEnabled] = useState(false);
  return <section aria-label="旧库存入口交接" className="min-w-0 space-y-3">
    <p className="break-words text-xs leading-5">旧库存及上下架只读。当前归属：{handoff.supplier.name}。原库存数量仍为唯一来源；数量恢复原值也必须核对版本。奖金开关独立保留。</p>
    <div className="grid gap-2 sm:grid-cols-2"><button type="button" className={buttonClass} onClick={() => { setMode("inventory"); setEnabled(false); }}>打开受保护库存命令</button><button type="button" className={buttonClass} onClick={() => { setMode("listing"); setEnabled(false); }}>打开受保护上下架命令</button></div>
    {mode && <>
      <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />启用所选工作区处理（默认只读）</label>
      {mode === "inventory" ? <SupplierInventoryPanel actorId={actorId} supplierId={handoff.supplierId} ready readOnly={!enabled} admin /> : enabled ? <SupplierProductManagement supplierId={handoff.supplier.id} ready products={[handoff.product]} children={<p role="status">当前无可操作授权，保持只读。</p>} /> : <p role="status" className="text-xs">上下架命令尚未启用。启用后从真实目录取得原状态及UUID，不使用旧表单状态。</p>}
    </>}
  </section>;
}

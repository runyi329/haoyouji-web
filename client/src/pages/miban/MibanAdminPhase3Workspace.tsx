import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import { MibanAftersaleItemsPanel } from "./MibanAftersalePanel";
import SupplierInventoryPanel from "./SupplierInventoryPanel";
import D30DispatchPanel from "./miban-architecture-d30-DispatchPanel";
import MibanD18Panel, { MibanD18PlatformPanel } from "./miban-architecture-d18-panel";
import { Phase2GuardNotice, Phase2Notice } from "./mibanPhase2Ui";
import { phase2ButtonClass, phase2InputClass } from "./mibanPhase2State";

type Props = { actorId: number | null; ready: boolean; mode: "aftersale" | "inventory"; focusedOrderId?: number };
export default function MibanAdminPhase3Workspace(props: Props) {
  const identity = trpc.auth.me.useQuery(undefined, { enabled: props.ready, retry: false, staleTime: 15_000, refetchOnMount: false, refetchOnWindowFocus: true });
  if (!props.ready || !identity.isSuccess || identity.isFetching || identity.error || identity.data?.id !== props.actorId || identity.data?.role !== "super_admin") return <Phase2GuardNotice />;
  return <Workspace key={`${props.mode}:${props.actorId}:${props.focusedOrderId ?? "all"}`} {...props} actorId={identity.data.id} />;
}
function Workspace({ actorId, ready, mode, focusedOrderId }: Omit<Props, "actorId"> & { actorId: number }) {
  const catalog = trpc.supplier.adminCatalog.useQuery(undefined, { enabled: mode === "inventory", retry: false, refetchOnWindowFocus: true });
  const [supplierId, setSupplierId] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  const initialOrder = focusedOrderId && Number.isSafeInteger(focusedOrderId) && focusedOrderId > 0 ? String(focusedOrderId) : "";
  const [orderInput, setOrderInput] = useState(initialOrder);
  const [orderId, setOrderId] = useState(initialOrder);
  const [error, setError] = useState("");
  const selected = catalog.data?.suppliers.find(supplier => String(supplier.id) === supplierId);
  const currentScope = catalog.isSuccess && !catalog.error && !catalog.isFetching && selected?.active === true;
  function chooseOrder(event: FormEvent) {
    event.preventDefault();
    const id = orderInput.trim();
    if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > BigInt("18446744073709551615")) { setError("请输入订单详情中的有效内部ID，不使用订单号代替。"); return; }
    setError(""); setOrderId(id);
  }
  return <section aria-label={mode === "inventory" ? "商家独立库存授权" : "平台已发货商品售后"} className="min-w-0 space-y-3 rounded-2xl border border-orange-100 bg-white p-4">
    <h3 className="text-sm font-semibold">{mode === "inventory" ? "商家独立库存权限 / 库存审计" : "已发货退货、部分退款与同款补发"}</h3>
    <Phase2Notice>平台负责监督，商家承担销售和售后。库存权限独立于商品编辑和上架权限；对账、验收或登记外付证据不代表资金到账。</Phase2Notice>
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={!readOnly} onChange={event => setReadOnly(!event.target.checked)} className="accent-orange-500" />启用本工作区处理操作（默认只读）</label>
    {mode === "aftersale" ? <>
      <form onSubmit={chooseOrder} className="space-y-2"><label className="block text-xs leading-6">具体订单内部 ID<input aria-label="平台已发货售后订单ID" value={orderInput} onChange={event => setOrderInput(event.target.value)} inputMode="numeric" maxLength={20} className={phase2InputClass} placeholder="从订单详情复制内部 ID，不是订单号" /></label><button type="submit" className={phase2ButtonClass}>核对所选订单售后</button></form>
      {error && <Phase2Notice error>{error}</Phase2Notice>}
      {orderId && <D30DispatchPanel key={`d30-platform:${actorId}:${orderId}`} orderId={orderId} readOnly={readOnly} />}
      {orderId ? <MibanAftersaleItemsPanel key={`platform-items:${actorId}:${orderId}`} actorId={actorId} ready={ready} mode="platform" orderId={orderId} readOnly={readOnly} /> : <Phase2Notice>先明确选择一笔订单。新订单按冻结的商品原币份额处理；历史证据不完整或涉及无法核验净佣金时只进入待核对。</Phase2Notice>}
    </> : <>
      <MibanD18PlatformPanel actorId={String(actorId)} ready={ready} />
      <label className="block text-xs leading-6">商家范围<select aria-label="平台库存授权商家" value={supplierId} disabled={!catalog.isSuccess || !!catalog.error || catalog.isFetching} onChange={event => setSupplierId(event.target.value)} className={phase2InputClass}><option value="">请选择当前商家，不默认代选</option>{catalog.isSuccess && !catalog.error && catalog.data?.suppliers.map(supplier => <option key={supplier.id} value={String(supplier.id)}>{supplier.name}{supplier.active ? "" : "（已停用）"}</option>)}</select></label>
      {catalog.error && <Phase2Notice error>商家范围读取失败，已停止展示旧范围。<button type="button" className={phase2ButtonClass} onClick={() => void catalog.refetch()}>重新核验</button></Phase2Notice>}
      {actorId && selected && currentScope ? <SupplierInventoryPanel key={`platform-inventory:${actorId}:${supplierId}`} actorId={String(actorId)} supplierId={supplierId} ready={ready && currentScope} readOnly={readOnly} admin /> : <Phase2Notice>库存授权及审计仅作用于当前明确选择、已核验且活动的商家。</Phase2Notice>}
      {actorId && selected && currentScope && <MibanD18Panel key={`platform-d18:${actorId}:${supplierId}`} actorId={String(actorId)} supplierId={supplierId} ready={ready && currentScope} readOnly={readOnly} />}
    </>}
  </section>;
}

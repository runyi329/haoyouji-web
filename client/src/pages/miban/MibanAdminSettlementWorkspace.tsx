import { useState } from "react";
import { D05ProblemsPanel } from "./miban-architecture-d05-problems";
import { trpc } from "@/lib/trpc";
import MibanSettlementPanel from "./MibanSettlementPanel";
import MibanSettlementStatementsPanel from "./MibanSettlementStatementsPanel";
import { Phase2GuardNotice, Phase2Notice } from "./mibanPhase2Ui";
import { phase2ButtonClass, phase2InputClass } from "./mibanPhase2State";

type Props = { actorId: number | null; ready: boolean };
export default function MibanAdminSettlementWorkspace(props: Props) {
  const identity = trpc.auth.me.useQuery(undefined, { enabled: props.ready, retry: false, staleTime: 15_000, refetchOnMount: false, refetchOnWindowFocus: true });
  const authorized = props.ready && identity.isSuccess && !identity.error && identity.data?.id === props.actorId && identity.data?.role === "super_admin";
  if (!authorized) return <Phase2GuardNotice />;
  return <Workspace key={`settlement-owner:${props.actorId}`} {...props} />;
}
function Workspace({ actorId, ready }: Props) {
  const catalog = trpc.supplier.adminCatalog.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [view, setView] = useState<"orders" | "period">("orders");
  const selected = catalog.data?.suppliers.find(supplier => supplier.id === selectedId);
  const available = catalog.isSuccess && !catalog.error;
  return <div className="min-w-0 space-y-3">
    <details className="rounded-xl bg-white p-3 text-xs leading-6"><summary className="cursor-pointer font-semibold">受限佣金退款、运费与待扣回人工督办</summary><p>复用平台非资金问题工单；不解除退款保护，不自动补贴或追回。买家反馈保存到原工单。</p><D05ProblemsPanel platform /></details>
    <div className="grid grid-cols-2 gap-2" aria-label="管理员商家结算视图">
      <button type="button" className={phase2ButtonClass} aria-pressed={view === "orders"} onClick={() => setView("orders")}>逐单应结账本</button>
      <button type="button" className={phase2ButtonClass} aria-pressed={view === "period"} onClick={() => setView("period")}>周期冻结对账单</button>
    </div>
    <label className="block rounded-xl bg-white p-3 text-xs leading-6">选择商家 / 合同规则范围<select aria-label="应结账本商家范围" value={selectedId ?? "all"} disabled={!available || catalog.isFetching} onChange={event => {
      const next = event.target.value === "all" ? null : Number(event.target.value);
      setSelectedId(next !== null && (!Number.isSafeInteger(next) || next <= 0) ? null : next);
    }} className={phase2InputClass}>
      <option value="all">全部商家账本（不编辑合同规则）</option>
      {available && catalog.data?.suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}{supplier.active ? "" : "（已停用）"}</option>)}
    </select><span className="block pt-2 text-gray-500">选定商家后才可显式录入合同规则或生成周期单。规则仅用于未来订单，不批量回填或重新认领历史订单；双方确认对账不代表到账。</span></label>
    {catalog.error && <Phase2Notice error>商家范围读取失败，已停止展示旧范围：{catalog.error.message}<button type="button" className={phase2ButtonClass} onClick={() => void catalog.refetch()}>重新核验范围</button></Phase2Notice>}
    {available && selectedId !== null && !selected && <Phase2Notice error>所选商家已不在当前目录，已停止展示。<button type="button" className={phase2ButtonClass} onClick={() => setSelectedId(null)}>明确切回全部账本</button></Phase2Notice>}
    {view === "orders" ? <MibanSettlementPanel key={`settlement:${actorId}:${selectedId ?? "all"}`} mode="platform" actorId={actorId} supplierId={selected?.id} ready={ready && available && (selectedId === null || !!selected)} /> : selected && available ? <MibanSettlementStatementsPanel key={`statements:${actorId}:${selected.id}`} mode="platform" actorId={actorId} supplierId={selected.id} ready={ready && available && !catalog.isFetching && selected.active === true} readOnly={selected.active !== true} /> : <Phase2Notice>周期单必须明确选择一位当前商家，不自动代选；北京自然日按订单创建时刻归期，跨期变化通过新修订保留历史。</Phase2Notice>}
  </div>;
}

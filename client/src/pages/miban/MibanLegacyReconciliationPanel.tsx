import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { LEGACY_REVIEW_LABEL, type LegacyEvidenceInput, type LegacyDetailDTO } from "@shared/miban-legacy-reconciliation";
import { createPhase2CommandGate, phase2ButtonClass, phase2InputClass, phase2FailureText, phase2IsConflict } from "./mibanPhase2State";
export type MibanLegacyReconciliationPanelProps = { actorId: number | null; ready: boolean; supplierId?: string | null; readOnly?: boolean };
export default function MibanLegacyReconciliationPanel(props: MibanLegacyReconciliationPanelProps) {
  const identity = trpc.auth.me.useQuery(undefined, { enabled: props.ready, retry: false, refetchOnMount: false, refetchOnWindowFocus: true, staleTime: 15000 });
  const allowed = props.ready && Number.isSafeInteger(props.actorId) && (props.actorId ?? 0) > 0 && identity.isSuccess && !identity.isFetching && !identity.error && identity.data?.id === props.actorId && identity.data?.role === "super_admin";
  if (!allowed) return <div role="status" className="rounded-xl bg-amber-50 p-3 text-sm">历史证据仅本人当前平台管理员可查看。身份正在核验或权限不可用，旧资料已隐藏。</div>;
  return <Workspace key={`${props.actorId}:${props.supplierId ?? "all"}`} {...props} />;
}
function Workspace({ actorId, supplierId, readOnly }: MibanLegacyReconciliationPanelProps) {
  const [afterId, setAfterId] = useState<string | undefined>();
  const [issue, setIssue] = useState<"all" | "seller_unknown" | "payment_missing" | "needs_review">("all");
  const [orderNo, setOrderNo] = useState(""); const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const list = trpc.mibanLegacyReconciliation.adminList.useQuery({ afterId, limit: 20, issue, orderNo: search || undefined, supplierId: supplierId ?? undefined }, { retry: false, refetchOnWindowFocus: true, trpc: { abortOnUnmount: true } });
  const visible = list.isSuccess && !list.error && !list.isFetching;
  return <section aria-label="历史卖家与原支付证据核对" className="min-w-0 space-y-3 text-sm">
    <header className="rounded-xl bg-amber-50 p-3 leading-6"><h3 className="font-semibold">历史卖家 / 买家原支付核对</h3><p>全订单来源清单，包括无账本、取消和送达历史单。不认领历史卖家、不扣退款、不改变原支付或应结。缺证继续待核对。</p></header>
    <form onSubmit={e => { e.preventDefault(); setSearch(orderNo); setAfterId(undefined); setSelected(null); }} className="grid min-w-0 gap-2 sm:grid-cols-3"><label>精确订单号<input aria-label="历史精确订单号" className={phase2InputClass} value={orderNo} onChange={e => setOrderNo(e.target.value)} /></label><label>问题筛选<select aria-label="历史问题筛选" className={phase2InputClass} value={issue} onChange={e => { setIssue(e.target.value as typeof issue); setAfterId(undefined); setSelected(null); }}><option value="all">全订单</option><option value="seller_unknown">原卖家未知</option><option value="payment_missing">付款缺失 / 不一致</option><option value="needs_review">待核对</option></select></label><button className={phase2ButtonClass} type="submit">查询</button></form>
    {!visible && <p role="status">{list.error ? `读取失败，旧清单已隐藏：${list.error.message}` : "正在重新核验，旧清单已隐藏"}</p>}
    <button className={phase2ButtonClass} type="button" onClick={() => void list.refetch()}>重新核验清单</button>
    {visible && <div className="space-y-2">{list.data.items.length === 0 && <p>本页无匹配记录。过滤按全订单游标扫描，不代表平台没有待核对单。</p>}{list.data.items.map(item => <button type="button" key={item.orderId} onClick={() => setSelected(item.orderId)} className="block min-h-11 w-full rounded-xl border bg-white p-3 text-left"><span className="break-all font-semibold">{item.orderNo} / {item.status}</span><span className="block">履约商家：{item.fulfillmentSupplierId ?? "未分配"} · 原法定卖家：{item.originalSeller?.legalName ?? "待核对"}</span><span className="block break-words text-amber-800">{item.reasons.join("；") || "当前来源无异常；人工证据不放宽资金规则"}</span></button>)}</div>}
    {visible && list.data.nextCursor && <button type="button" className={phase2ButtonClass} onClick={() => { setAfterId(list.data.nextCursor ?? undefined); setSelected(null); }}>下一页全订单游标</button>}
    {afterId && <button type="button" className={phase2ButtonClass} onClick={() => { setAfterId(undefined); setSelected(null); }}>回第一页</button>}
    {visible && selected && <Detail key={`${actorId}:${supplierId ?? "all"}:${selected}`} orderId={selected} readOnly={!!readOnly} onSaved={() => void list.refetch()} />}
  </section>;
}
function Detail({ orderId, readOnly, onSaved }: { orderId: string; readOnly: boolean; onSaved: () => void }) {
  const query = trpc.mibanLegacyReconciliation.adminDetail.useQuery({ orderId }, { retry: false, refetchOnWindowFocus: true, trpc: { abortOnUnmount: true } });
  const register = trpc.mibanLegacyReconciliation.adminRegisterEvidence.useMutation();
  const review = trpc.mibanLegacyReconciliation.adminReviewEvidence.useMutation();
  const gateRef = useRef<ReturnType<typeof createPhase2CommandGate> | null>(null); if (!gateRef.current) gateRef.current = createPhase2CommandGate();
  const active = useRef(true); useEffect(() => { active.current = true; return () => { active.current = false; gateRef.current?.dispose(); }; }, []);
  const [kind, setKind] = useState<"seller" | "payment">("seller");
  const [supplier, setSupplier] = useState(""); const [legalName, setLegalName] = useState("");
  const [assetCode, setAssetCode] = useState("CNY"); const [amount, setAmount] = useState("");
  const [sourceKind, setSourceKind] = useState<"af_manual_balances" | "ai_wallet_asset_entries" | "external_document">("af_manual_balances");
  const [sourceEntryId, setSourceEntryId] = useState(""); const [time, setTime] = useState("");
  const [reference, setReference] = useState(""); const [note, setNote] = useState(""); const [reviewNote, setReviewNote] = useState("");
  const [message, setMessage] = useState(""); const [blocked, setBlocked] = useState(false); const [busy, setBusy] = useState(false);
  const visible = query.isSuccess && !query.error && !query.isFetching;
  const writable = visible && !readOnly && !blocked && !busy;
  async function run(body: Record<string, unknown>, execute: (requestId: string) => Promise<LegacyDetailDTO>) {
    if (!writable || gateRef.current?.pending) return;
    setBusy(true); setMessage("");
    try {
      const result = await gateRef.current!.run(JSON.stringify(body), execute);
      if (!active.current || result.skipped) return;
      setMessage("已保存历史核对资料；不改变原卖家、付款或应结。"); await query.refetch(); if (active.current) onSaved();
    } catch (e) { if (active.current) { setMessage(phase2FailureText(e)); if (phase2IsConflict(e)) setBlocked(true); } }
    finally { if (active.current) setBusy(false); }
  }
  async function refresh() { const result = await query.refetch(); if (active.current && result.data && !result.error) { setBlocked(false); gateRef.current?.clear(); } }
  const d = visible ? query.data : null;
  return <div className="min-w-0 rounded-xl border bg-white p-3 space-y-3">
    <h4 className="font-semibold">订单 {d?.orderNo ?? orderId} 证据登记与审核</h4>
    {!visible && <p role="status">{query.error ? `来源读取失败，旧详情已隐藏：${query.error.message}` : "来源重新核验中，旧详情已隐藏"}</p>}
    <button type="button" className={phase2ButtonClass} onClick={() => void refresh()}>刷新来源 / 版本（保留草稿）</button>
    {d && <div className="space-y-2 break-words"><p>版本 {d.version} · 买家 {d.buyerId} · 履约 {d.fulfillmentSupplierId ?? "未分配"} · 原法定卖家 {d.originalSeller?.legalName ?? "未知"}</p><p>{d.reasons.join("；")}</p>{d.paymentSnapshots.map(p => <p key={p.assetCode} className="break-all">原币 {p.assetCode} {p.amount ?? "缺证待核对"} · 实际流水 {p.entryId ?? "缺失"} · {p.verified ? "只读来源一致（不放宽资金规则）" : p.reason}</p>)}<p className="text-amber-800">{LEGACY_REVIEW_LABEL}</p></div>}
    {readOnly && <p role="status">只读：不可登记或审核。</p>}
    <form className="grid min-w-0 gap-3 sm:grid-cols-2" onSubmit={e => {
      e.preventDefault(); if (!d || !writable) return;
      const occurredAt = Number(time);
      const evidence: LegacyEvidenceInput = kind === "seller" ? { kind, supplierId: supplier, legalName, occurredAt, internalReference: reference, note } : { kind, assetCode, amount, paidAt: occurredAt, sourceKind, ...(sourceKind === "external_document" ? {} : { sourceEntryId }), internalReference: reference, note };
      const body = { orderId, expectedVersion: d.version, sourceHash: d.sourceHash, evidence };
      void run(body, requestId => register.mutateAsync({ ...body, requestId }));
    }}>
      <label>证据类型<select aria-label="历史证据类型" className={phase2InputClass} value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="seller">历史法定卖家资料</option><option value="payment">买家原支付资料</option></select></label>
      {kind === "seller" ? <><label>候选商家编号<input aria-label="历史候选商家编号" inputMode="numeric" className={phase2InputClass} value={supplier} onChange={e => setSupplier(e.target.value)} /></label><label>当时法定主体<input aria-label="历史法定主体" className={phase2InputClass} value={legalName} onChange={e => setLegalName(e.target.value)} /></label></> : <><label>原币资产码<input aria-label="历史原币资产码" className={phase2InputClass} value={assetCode} onChange={e => setAssetCode(e.target.value)} /></label><label>原币精确数量<input aria-label="历史原币数量" inputMode="decimal" className={phase2InputClass} value={amount} onChange={e => setAmount(e.target.value)} /></label><label>原始来源<select aria-label="历史原始来源" className={phase2InputClass} value={sourceKind} onChange={e => setSourceKind(e.target.value as typeof sourceKind)}><option value="af_manual_balances">真实 CNY / USDT 扣款流水</option><option value="ai_wallet_asset_entries">真实数字币扣款流水</option><option value="external_document">外部资料人工记录（不是资金证据）</option></select></label>{sourceKind !== "external_document" && <label>原流水编号（完整字符串）<input aria-label="历史原流水编号" inputMode="numeric" className={phase2InputClass} value={sourceEntryId} onChange={e => setSourceEntryId(e.target.value)} /></label>}</>}
      <label>当时真实时间（UTC epoch 毫秒）<input aria-label="历史证据时间毫秒" inputMode="numeric" className={phase2InputClass} value={time} onChange={e => setTime(e.target.value)} /><span className="block text-xs">内部支付时间须与原流水真实instant完全相符，不猜无时区壁钟。</span></label>
      <label>内部资料编号（不接受URL）<input aria-label="历史内部资料编号" className={phase2InputClass} value={reference} onChange={e => setReference(e.target.value)} /></label>
      <label>核对说明<textarea aria-label="历史核对说明" className={phase2InputClass} value={note} onChange={e => setNote(e.target.value)} /></label><button type="submit" disabled={!writable} className={phase2ButtonClass}>登记待审核证据</button>
    </form>
    {message && <p role="alert" className="break-words text-amber-800">{message}</p>}
    {blocked && <p>冲突已阻断写入；刷新后明确重试，输入仍保留。</p>}
    {d && <div className="space-y-3"><label>审核理由<textarea aria-label="历史审核理由" className={phase2InputClass} value={reviewNote} onChange={e => setReviewNote(e.target.value)} /></label>{d.evidence.map(evidence => <article key={evidence.id} className="rounded-xl border p-3 break-words"><p>{evidence.evidence.kind === "seller" ? evidence.evidence.legalName : `${evidence.evidence.assetCode} ${evidence.evidence.amount}`} · {evidence.status} {evidence.stale ? "／来源变化待核对" : ""}</p><p>资料 {evidence.evidence.internalReference} · {evidence.evidence.note}</p><p>{evidence.sourceError || evidence.reviewNote}</p><p>{evidence.verifiedInternalSource ? "内部扣款来源只读一致，不修改付款" : "仅资料记录，非付款到账证明"}</p>{evidence.status === "pending" && !evidence.stale && <div className="flex flex-wrap gap-2">{(["approved", "rejected"] as const).map(decision => <button key={decision} type="button" className={phase2ButtonClass} disabled={!writable || !reviewNote.trim()} onClick={() => { const body = { orderId, evidenceId: evidence.id, expectedVersion: d.version, sourceHash: d.sourceHash, decision, note: reviewNote }; void run(body, requestId => review.mutateAsync({ ...body, requestId })); }}>{decision === "approved" ? "人工核对通过（不转账）" : "拒绝此证据"}</button>)}</div>}</article>)}<details><summary className="min-h-11">历史审计（{d.audits.length}）</summary>{d.audits.map(a => <p key={a.requestId} className="break-all">{a.action} · 操作人 {a.actorId} · {new Date(a.createdAt).toISOString()} · UUID {a.requestId}</p>)}</details></div>}
  </div>;
}

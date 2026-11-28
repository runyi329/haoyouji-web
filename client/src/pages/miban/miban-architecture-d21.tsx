import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { MIBAN_D21_CANCELLATION_NOTICE, MIBAN_D21_BENEFIT_NOTICE, mibanD21SavePolicySchema } from "@shared/miban-architecture-d21";
import { createAftersaleCommandGate } from "./mibanAftersaleState";

export function MibanD21PolicyNotice() {
  return <aside aria-label="取消与退券政策" className="space-y-2 rounded-xl bg-orange-50 p-3 text-xs leading-5 text-orange-800">
    <p>{MIBAN_D21_CANCELLATION_NOTICE}</p><p>{MIBAN_D21_BENEFIT_NOTICE}</p>
    <p>超出协助阈值可在原申请请求米伴介入；无需等待阈值才能投诉。提醒不是法律截止，也不是自动退款授权。</p>
  </aside>;
}
export function MibanD21Progress(props: { actorId?: number | string; orderId: string; supplierId?: number; ready: boolean; caseId?: string }) {
  if (!props.ready || !props.actorId) return <p className="text-xs text-gray-500">请核对本人身份后查看取消进度。</p>;
  return <MibanD21ProgressBody key={`${props.actorId}:${props.supplierId ?? ""}:${props.orderId}:${props.caseId ?? ""}`} {...props} />;
}
function MibanD21ProgressBody({ orderId, supplierId, ready, caseId }: Parameters<typeof MibanD21Progress>[0]) {
  const query = trpc.mibanD21.detail.useQuery({ orderId, ...(supplierId ? { supplierId } : {}) }, { enabled: ready, retry: false, refetchOnMount: "always", refetchOnWindowFocus: true });
  if (query.error) return <p role="alert" className="break-words text-xs text-red-700">取消进度读取失败：{query.error.message}。不会当作无申请或已退券。</p>;
  if (!query.data || query.isFetching || !query.isFetchedAfterMount) return <p role="status" className="flex gap-2 text-xs text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />核对真实取消与退券关联…</p>;
  const data = query.data, cases = data.cases.filter(record => !caseId || record.id === caseId);
  return <section aria-label="真实取消进度" className="min-w-0 space-y-3 text-xs leading-5">
    <MibanD21PolicyNotice />
    <p className="whitespace-pre-wrap break-words text-gray-600">{data.policy.buyerExplanation}</p>
    <p className="text-gray-600">当前默认：商家审核 · 协助阈值 {data.policy.assistanceAfterHours} 小时{data.policy.source === "review_default" ? "（安全推荐默认，不冒充已批准经营文件）" : ` · 批准政策版本 ${data.policy.version}`}</p>
    {cases.map(record => <div key={record.id} className="space-y-1 rounded-xl border border-gray-100 p-3">
      <p className="break-all font-medium">取消申请 {record.id} · 版本 {record.version} · {({ pending: "等待商家审核", replied: "商家已回复，继续处理中", escalated: "米伴协助处理中", rejected: "已拒绝，可申请米伴复核", refunded: "退款流程已执行，请以实际流水核验为准" } as Record<string, string>)[record.status] ?? "状态待核对"}</p>
      <p>申请时间：{record.requestedAtMs === null ? "待核对" : new Date(record.requestedAtMs).toLocaleString("zh-CN")}</p>
      {record.policy && <p>本申请冻结规则：{record.policy.source === "review_default" ? "审核安全默认" : `版本${record.policy.version}`} · 协助阈值 {record.policy.assistanceAfterHours}小时 · {record.policy.buyerExplanation}</p>}
      {record.assistanceAtMs !== null && <p>可提示米伴协助时间：{new Date(record.assistanceAtMs).toLocaleString("zh-CN")}（不会自动关单或退款）</p>}
      {record.overdue && <p className="flex gap-1 text-orange-700"><AlertCircle className="h-4 w-4 shrink-0" />已达协助阈值，请用原申请的“申请平台介入”按钮；钱不会自动退回。</p>}
      {record.timeReason && <p className="text-orange-700">{record.timeReason}</p>}
      {record.reply && <p className="whitespace-pre-wrap break-words">处理回复：{record.reply}</p>}
      <ol aria-label="取消处理轨迹" className="list-inside list-decimal text-gray-500">{record.events.map(event => <li key={event.id}>记录 {event.id} · {({ submit: "提出申请", submit_duplicate: "核对原申请", reply: "处理回复", reject: "审核拒绝", approve_refund: "原币退款处理", intervene: "平台介入", escalate: "买家请求协助" } as Record<string, string>)[event.action] ?? event.action}（历史时间不猜测）</li>)}</ol>
    </div>)}
    {data.benefitEvidence === "unknown" ? <p className="text-orange-700">优惠侧表或历史关联未就绪，退券待核对，不能显示为“无优惠”。</p> : data.benefits.length === 0 ? <p className="text-gray-500">本单未找到优惠核销关联记录。</p> : data.benefits.map(benefit => <div key={benefit.usageId} className="rounded-xl bg-gray-50 p-3">
      <p className="break-all font-medium">{benefit.name} · 核销 {benefit.usageId}</p><p>{benefit.reason}</p><p>原有效期：{benefit.originalEnds || "原记录未设结束日期 / 待核对"}，取消不延长。</p>
      {benefit.linkedOrders.map(order => <p key={order.orderId} className="break-all">关联订单 {order.orderNo || order.orderId}：{order.status === "cancelled" ? "已取消" : "尚未取消"}</p>)}
    </div>)}
  </section>;
}
export function MibanD21PolicyEditor({ actorId, ready, readonly = false }: { actorId: number | null; ready: boolean; readonly?: boolean }) {
  if (!ready || !actorId || readonly) return null;
  return <MibanD21PolicyEditorBody key={actorId} />;
}
function MibanD21PolicyEditorBody() {
  const history = trpc.mibanD21.policyHistory.useQuery(undefined, { retry: false, refetchOnMount: "always", refetchOnWindowFocus: true });
  const mutation = trpc.mibanD21.savePolicy.useMutation();
  const [hours, setHours] = useState("48"), [effective, setEffective] = useState(""), [reference, setReference] = useState(""), [explanation, setExplanation] = useState("未发货取消由商家审核；超时可请求米伴协助，不自动退款。");
  const [requestId, setRequestId] = useState<string | null>(null);
  const original = trpc.mibanD21.policyResult.useQuery({ requestId: requestId ?? "00000000-0000-4000-8000-000000000000" }, { enabled: false, retry: false });
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false);
  const gate = useRef(createAftersaleCommandGate()), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const fresh = history.isSuccess && !history.error && !history.isFetching && history.isFetchedAfterMount;
  async function save(event: FormEvent) {
    event.preventDefault(); if (!fresh || busy || uncertain || gate.current.pending) return;
    const parsed = mibanD21SavePolicySchema.omit({ requestId: true }).safeParse({ mode: "merchant_review", assistanceAfterHours: Number(hours), effectiveFromMs: Date.parse(effective), approvalReference: reference, buyerExplanation: explanation, expectedVersion: history.data?.[0]?.version ?? 0 });
    if (!parsed.success) return setError(parsed.error.issues.map(issue => issue.message).join("；"));
    setError(""); setBusy(true);
    try { await gate.current.run(JSON.stringify(parsed.data), id => { setRequestId(id); return mutation.mutateAsync({ ...parsed.data, requestId: id }); }); if (alive.current) { setNotice("后续审核政策已留存。旧申请冻结规则不变，不启用自动退款。"); void history.refetch(); } }
    catch (failure) { if (alive.current) { setError(failure instanceof Error ? failure.message : "保存结果待核对"); setUncertain(true); void history.refetch(); } }
    finally { if (alive.current) setBusy(false); }
  }
  return <section aria-label="取消政策内部配置" className="min-w-0 space-y-3 rounded-2xl border border-gray-100 bg-white p-4 text-xs leading-5">
    <h3 className="text-sm font-semibold">取消政策后续版本（内部）</h3><MibanD21PolicyNotice />
    <p>仅留存已获批准的后续商家审核规则；本版本不开放即时取消。批准资料为空不保存，不能用输入框冒充法律文件。</p>
    {history.error && <p role="alert" className="text-red-700">政策读取失败：{history.error.message}</p>}
    {(history.data ?? []).map(policy => <p key={policy.version} className="break-words">版本 {policy.version} · 生效 {new Date(policy.effectiveFromMs).toLocaleString("zh-CN")} · 协助 {policy.assistanceAfterHours}小时 · 批准引用 {policy.approvalReference}</p>)}
    <form onSubmit={save} className="space-y-2">
      <label className="block">协助阈值（小时，非法律时限）<input aria-label="取消协助小时" type="number" min={1} max={720} value={hours} onChange={event => setHours(event.target.value)} className="min-h-11 w-full rounded-xl border p-2" /></label>
      <label className="block">后续生效时间（本地输入，保存epoch毫秒）<input aria-label="取消规则生效时间" type="datetime-local" value={effective} onChange={event => setEffective(event.target.value)} className="min-h-11 w-full min-w-0 rounded-xl border p-2" /></label>
      <label className="block">真实批准材料引用<textarea aria-label="取消政策批准引用" value={reference} maxLength={1000} onChange={event => setReference(event.target.value)} className="w-full rounded-xl border p-2" /></label>
      <label className="block">买家说明<textarea aria-label="取消规则买家说明" value={explanation} maxLength={2000} onChange={event => setExplanation(event.target.value)} className="w-full rounded-xl border p-2" /></label>
      {error && <p role="alert" className="break-words text-red-700">{error}。输入保留，若结果不确定请按原UUID核对，不自动换号重投。</p>}{notice && <p role="status">{notice}</p>}
      {uncertain && <div className="space-y-2 text-orange-700"><p className="break-all">保存已暂停。原请求 {requestId || "待核对"}；不把响应丢失当作确定失败。</p><button type="button" disabled={!requestId || original.isFetching} onClick={() => void original.refetch()} className="min-h-11 rounded-xl border p-2">只读核对原请求</button>{original.error && <p role="alert">原请求核对失败：{original.error.message}</p>}{original.data && <p>{original.data.state === "recorded" ? `已找到原批准版本 ${original.data.policy?.version}，不会重复保存` : "尚未找到可信原回执，结果仍待核对，不能当作确定失败重投"}</p>}</div>}
      <button disabled={!fresh || busy || mutation.isPending || uncertain} className="min-h-11 w-full rounded-xl bg-[#FF6900] p-3 text-white disabled:opacity-50">保存批准的后续审核政策</button>
    </form>
  </section>;
}

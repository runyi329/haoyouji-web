import { useRef, useState } from "react";
import { AlertCircle, Clock3, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { d30CommandSchema, type D30Command } from "@shared/miban-architecture-d30";
const inputClass = "min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-base text-gray-800";
const buttonClass = "min-h-11 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-700 disabled:opacity-50";
const statusLabel = { unknown: "无可验证承诺 / 未知", pending: "承诺期内待核查", on_time: "有依据按时发出（非到货）", late: "有证据迟发，协商处理", overdue_unverified: "已过承诺期，发出证据待核查" };
const labelTime = (ms: number | null) => ms == null ? "未知" : new Date(ms).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
export default function D30DispatchPanel({ orderId, supplierId, readOnly = false }: { orderId: string; supplierId?: number; readOnly?: boolean }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated || !user?.id) return <p role="status" className="text-xs text-gray-500">请使用本人账户核对发货承诺。</p>;
  return <D30AuthorizedPanel key={`${user.id}:${supplierId ?? "self"}:${orderId}`} actorId={user.id} orderId={orderId} supplierId={supplierId} readOnly={readOnly} />;
}
function D30AuthorizedPanel({ actorId, orderId, supplierId, readOnly }: { actorId: number; orderId: string; supplierId?: number; readOnly: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const identity = trpc.auth.me.useQuery(undefined, { enabled: expanded, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const identityReady = expanded && identity.isSuccess && !identity.isFetching && !identity.error && identity.data?.id === actorId;
  const query = trpc.mibanD30Dispatch.detail.useQuery({ orderId, ...(supplierId ? { supplierId } : {}) }, { enabled: identityReady, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const mutation = trpc.mibanD30Dispatch.command.useMutation({ retry: false });
  const [evidence, setEvidence] = useState("");
  const [deadline, setDeadline] = useState("");
  const [trackingCompany, setTrackingCompany] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [assetCode, setAssetCode] = useState("CNY");
  const [amount, setAmount] = useState("");
  const [responsibilityRef, setResponsibilityRef] = useState("");
  const [party, setParty] = useState<"supplier" | "platform">("supplier");
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const request = useRef<{ fingerprint: string; input: D30Command } | null>(null);
  const guard = useRef(false);
  const data = identityReady && !query.isFetching && !query.error ? query.data : undefined;
  const enabled = !readOnly && !!data && query.isSuccess && !query.isFetching && !query.error && !mutation.isPending && !uncertain;
  async function submit(action: D30Command["action"], proposalId?: string) {
    if (!enabled || !data || guard.current) return;
    guard.current = true; setError("");
    try {
      // Text is explicitly Beijing local wall time; converted once to epoch for the API.
      const parseTime = () => { const ms = Date.parse(`${deadline}:00+08:00`); if (!Number.isSafeInteger(ms)) throw new Error("请填北京时间，例如 2026-12-01T18:00"); return ms; };
      const raw = { orderId, ...(supplierId ? { supplierId } : {}), expectedVersion: data.state.version, action, evidence,
        ...(proposalId ? { proposalId } : {}), ...(action === "propose_extension" ? { deadlineAtMs: parseTime() } : {}),
        ...(action === "record_collection" ? { trackingCompany, trackingNo, collectedAtMs: parseTime() } : {}),
        ...(action === "approve_compensation" ? { compensation: { assetCode, amount, responsibleParty: party, responsibilityRef, approvalEvidence: evidence } } : {}) };
      const fingerprint = JSON.stringify(raw);
      const input = request.current?.fingerprint === fingerprint ? request.current.input : d30CommandSchema.parse({ ...raw, requestId: crypto.randomUUID() });
      request.current = { fingerprint, input };
      await mutation.mutateAsync(input);
      setEvidence(""); setUncertain(false); request.current = null;
      const result = await query.refetch();
      if (result.error) setError("记录已保存但刷新失败；请读取最新记录，不重复提交。");
    } catch (e) {
      const code = typeof e === "object" && e && "data" in e ? (e as { data?: { code?: string } }).data?.code : undefined;
      if (code === "INTERNAL_SERVER_ERROR") setUncertain(true);
      setError(e instanceof Error ? e.message : "处理失败，输入已保留");
    } finally { guard.current = false; }
  }
  return <section data-card-export-hide="true" className="min-w-0 space-y-3 rounded-xl border border-orange-100 p-3 text-xs" aria-label="发货承诺与迟发协商">
    <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-semibold text-orange-700" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}><span className="flex items-center gap-2"><Clock3 className="h-4 w-4" />发货承诺与迟发协商</span>{expanded ? "收起" : "查看 / 留证"}</button>
    {expanded && <>
      {!identityReady && <p role="status">当前本人身份待核对，未开放资料或处理操作。</p>}
      {query.isLoading && <p role="status" className="flex gap-2"><Loader2 className="h-4 w-4 animate-spin" />读取本人作用域资料…</p>}
      {query.error && <p role="alert" className="text-red-700">{query.error.message}，未显示假数据或执行操作。</p>}
      {data && !query.error && <>
        <p className="flex items-start gap-2 leading-5 text-gray-600"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{data.notice}</p>
        {!data.promises.length && <p className="rounded-lg bg-gray-50 p-2">历史单 / 未配置：无可验证的冻结承诺，截止未知，可先协商记录。</p>}
        {data.promises.map((p, i) => <div key={`${p.productKey}:${i}`} className="space-y-1 rounded-lg bg-gray-50 p-3"><p className="font-semibold">{p.productKey} · v{p.productBasicsVersion} · {p.kind === "subscription" ? `订阅第${p.periodIndex}期` : "普通购买"}</p><p>{statusLabel[data.assessments[i].status]}</p><p>原截止：{labelTime(p.deadlineAtMs)}</p><p>现行协商截止：{labelTime(data.assessments[i].deadlineAtMs)}</p><p>依据：{p.basis === "carrier_collected" ? "当前运单揽收证据" : p.basis === "tracking_entered" ? "填单时间（不是交付）" : "未知"}</p><p>公示引用：{p.terms.publicRuleVersionRef ?? "依D06待核对，未生成规则"}</p></div>)}
        <p className="text-gray-500">协商版本 v{data.state.version} · {data.state.status === "resolved" ? "平台已登记处理结果" : "协商中"} · {data.storage === "not_initialized" ? "尚未初始化记录表（只读未建表）" : "持久记录可用"}</p>
        {data.state.proposals.map(p => <div key={p.id} className="space-y-2 rounded-lg border border-gray-100 p-3"><p>延期提议：{labelTime(p.deadlineAtMs)} · {p.status}</p><p className="break-words">{p.evidence}</p>{p.acceptanceEvidence && <p>本人回复：{p.acceptanceEvidence}</p>}{data.viewer === "buyer" && p.status === "pending" && <div className="flex gap-2"><button type="button" disabled={!enabled} className={buttonClass} onClick={() => void submit("accept_extension", p.id)}>本人同意延期并留证</button><button type="button" disabled={!enabled} className={buttonClass} onClick={() => void submit("reject_extension", p.id)}>不同意并留证</button></div>}</div>)}
        {data.state.compensation && <p className="rounded-lg bg-orange-50 p-3 leading-5">审批登记：{data.state.compensation.amount} {data.state.compensation.assetCode} · {data.state.compensation.responsibleParty}责任。未执行打款，不是已到账。</p>}
        {data.events.length > 0 && <details><summary className="min-h-11 cursor-pointer py-3">协商及监督历史（{data.events.length}）</summary><div className="space-y-2">{data.events.map(e => <p key={e.id} className="break-words border-t border-gray-100 py-2">{labelTime(e.createdAtMs)} · {e.action} · 操作人#{e.actorId}<br />原请求：{e.requestId}<br />{e.evidence}</p>)}</div></details>}
        {!readOnly && <div className="space-y-3 border-t border-gray-100 pt-3">
          <label className="block">协商、通知或证据引用（必填）<textarea className={`${inputClass} mt-1`} maxLength={2000} value={evidence} onChange={e => setEvidence(e.target.value)} /></label>
          <button type="button" disabled={!enabled} className={buttonClass} onClick={() => void submit("note")}>保存协商说明</button>
          {data.viewer === "supplier" && <><label className="block">新延期截止 / 实际揽收时间（北京时间）<input type="datetime-local" className={`${inputClass} mt-1`} value={deadline} onChange={e => setDeadline(e.target.value)} /></label><button type="button" disabled={!enabled || !data.promises.some(p => p.deadlineAtMs != null)} className={buttonClass} onClick={() => void submit("propose_extension")}>提议延期，等待买家本人同意</button><label className="block">当前快递公司<input className={`${inputClass} mt-1`} value={trackingCompany} onChange={e => setTrackingCompany(e.target.value)} /></label><label className="block">当前运单号<input className={`${inputClass} mt-1`} value={trackingNo} onChange={e => setTrackingNo(e.target.value)} /></label><button type="button" disabled={!enabled} className={buttonClass} onClick={() => void submit("record_collection")}>登记本运单揽收证据（非交付）</button></>}
          {data.viewer === "platform" && <><div className="flex flex-wrap gap-2"><button type="button" disabled={!enabled} className={buttonClass} onClick={() => void submit("review")}>留监督复核证据</button><button type="button" disabled={!enabled} className={buttonClass} onClick={() => void submit("resolve")}>登记协商处理结果</button></div><details><summary className="min-h-11 cursor-pointer py-3">可审批补偿登记（不执行资金）</summary><div className="space-y-2"><label className="block">原币代码<input className={inputClass} value={assetCode} onChange={e => setAssetCode(e.target.value)} /></label><label className="block">原币金额（文本，最多18位小数）<input inputMode="decimal" className={inputClass} value={amount} onChange={e => setAmount(e.target.value)} /></label><label className="block">责任方<select className={inputClass} value={party} onChange={e => { if (e.target.value === "supplier" || e.target.value === "platform") setParty(e.target.value); }}><option value="supplier">商家</option><option value="platform">米伴（须有批准依据）</option></select></label><label className="block">责任及批准政策引用<input className={inputClass} value={responsibilityRef} onChange={e => setResponsibilityRef(e.target.value)} /></label><button type="button" disabled={!enabled || !!data.state.compensation} className={buttonClass} onClick={() => void submit("approve_compensation")}>审批留证，不打款 / 不扣款</button></div></details></>}
        </div>}
        {uncertain && <p className="leading-5 text-red-700">提交结果不确定，保留原请求 {request.current?.input.requestId}。只读核对事件后交平台处理，不自动换号重试。</p>}
      </>}
      {error && <p role="alert" className="break-words text-red-700">{error}</p>}
      <button type="button" disabled={query.isFetching || mutation.isPending} className={buttonClass} onClick={() => void query.refetch()}>只读核对最新记录</button>
    </>}
  </section>;
}

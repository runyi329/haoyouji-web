import { useState } from "react";
import { Link } from "wouter";
import { ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { D40_PRIVACY_NOTICE, type D40Ticket } from "@shared/miban-architecture-d40-privacy";
const input = "min-h-11 w-full rounded-xl border border-gray-200 bg-white p-3 text-base";
const button = "min-h-11 rounded-xl bg-[#FF6900] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
export default function MibanArchitectureD40RightsPanel({ mode = "me", supplierId }: { mode?: "me" | "platform" | "supplier"; supplierId?: string }) {
  const scope = mode === "supplier" ? { supplierId } : mode === "platform" ? { platform: true } : {};
  const list = trpc.mibanPrivacy.list.useQuery(scope, { retry: false, refetchOnWindowFocus: true });
  const submit = trpc.mibanPrivacy.submit.useMutation();
  const handle = trpc.mibanPrivacy.handle.useMutation();
  const [pendingSubmit, setPendingSubmit] = useState<Parameters<typeof submit.mutateAsync>[0] | null>(null);
  const [pendingHandle, setPendingHandle] = useState<Parameters<typeof handle.mutateAsync>[0] | null>(null);
  const [kind, setKind] = useState<"delete" | "correct">("delete"), [target, setTarget] = useState<"profile" | "order_receiver">("profile");
  const [orderId, setOrderId] = useState(""), [reason, setReason] = useState(""), [correction, setCorrection] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID()), [result, setResult] = useState("");
  const [selected, setSelected] = useState<D40Ticket | null>(null), [action, setAction] = useState<"restrict" | "merchant_receipt" | "resolve" | "reject" | "restore_redelete">(mode === "supplier" ? "merchant_receipt" : "restrict");
  const [evidenceReference, setEvidence] = useState(""), [until, setUntil] = useState(""), [restoreReference, setRestore] = useState("");
  const [handleId, setHandleId] = useState(() => crypto.randomUUID());
  const detail = trpc.mibanPrivacy.detail.useQuery({ ticketId: selected?.id ?? "00000000-0000-4000-8000-000000000000", ...(mode === "supplier" ? { supplierId } : {}) }, { enabled: !!selected, retry: false });
  async function send() { setResult(""); try { const original = pendingSubmit ?? { requestId, kind, target, ...(target === "order_receiver" ? { orderId } : {}), reason, ...(kind === "correct" ? { correction } : {}) }; setPendingSubmit(original); const t = await submit.mutateAsync(original); setPendingSubmit(null); setResult(`已持久受理：${t.id}。此回执不是资料已删除证明。`); setRequestId(crypto.randomUUID()); await list.refetch(); } catch (e) { setResult(e instanceof Error ? e.message : "结果待核对，请保留原编号"); } }
  async function process() { if (!selected || detail.error || detail.isFetching || !detail.data || list.error) return; setResult(""); try { const original = pendingHandle ?? { ticketId: selected.id, ...(mode === "supplier" ? { supplierId } : {}), expectedVersion: selected.version, requestId: handleId, action, reason, evidenceReference, ...(action === "restrict" ? { retainUntilMs: new Date(until).getTime() } : {}), ...(action === "restore_redelete" ? { restoreReference } : {}) }; setPendingHandle(original); const t = await handle.mutateAsync(original); setPendingHandle(null); setSelected(t); setHandleId(crypto.randomUUID()); setResult("已保存处置回执。没有自动删除财务证据、改写摘要或证明商家实际清理完成。"); await list.refetch(); await detail.refetch(); } catch (e) { setResult(e instanceof Error ? e.message : "结果待核对，请保留原编号"); } }
  return <section className="min-w-0 space-y-4 rounded-2xl border border-gray-100 bg-white p-4 text-sm">
    <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-orange-500" />资料更正 / 删除权利工单</h2>
    <p className="text-xs leading-6 text-gray-600">{D40_PRIVACY_NOTICE}</p>
    {mode === "me" && <div className="space-y-3">
      <label className="block">申请类型<select disabled={!!pendingSubmit || !!pendingHandle} className={input} value={kind} onChange={e => { setKind(e.target.value as typeof kind); setRequestId(crypto.randomUUID()); }}><option value="delete">删除申请（先限制额外披露）</option><option value="correct">更正申请（人工核对）</option></select></label>
      <label className="block">资料范围<select disabled={!!pendingSubmit || !!pendingHandle} className={input} value={target} onChange={e => { setTarget(e.target.value as typeof target); setRequestId(crypto.randomUUID()); }}><option value="profile">本人资料</option><option value="order_receiver">本人订单收货资料</option></select></label>
      {target === "order_receiver" && <label className="block">订单ID（不是订单号）<input disabled={!!pendingSubmit || !!pendingHandle} className={input} value={orderId} onChange={e => { setOrderId(e.target.value); setRequestId(crypto.randomUUID()); }} inputMode="numeric" /></label>}
      {kind === "correct" && <label className="block">希望更正的内容<textarea disabled={!!pendingSubmit || !!pendingHandle} className={input} maxLength={1000} value={correction} onChange={e => { setCorrection(e.target.value); setRequestId(crypto.randomUUID()); }} /></label>}
      <p className="break-all text-xs text-gray-500">原申请编号：{requestId}。失败后原内容原编号重试；结果不明先在列表核对。</p>
    </div>}
    {(mode === "me" || selected) && <label className="block">申请 / 处置理由（勿附无关敏感资料）<textarea disabled={!!pendingSubmit || !!pendingHandle} className={input} minLength={4} maxLength={500} value={reason} onChange={e => { setReason(e.target.value); if (mode === "me") setRequestId(crypto.randomUUID()); else setHandleId(crypto.randomUUID()); }} /></label>}
    {mode === "me" && <button className={button} disabled={submit.isPending || reason.trim().length < 4} onClick={() => void send()}>{pendingSubmit ? "核对 / 重放原申请" : "提交本人申请"}</button>}
    <h3 className="font-semibold">{mode === "me" ? "我的申请" : "内部受理 / 商家副本处理"}</h3>
    {list.isLoading ? <p role="status">正在读取真实工单…</p> : list.error ? <p role="alert">读取失败：{list.error.message}</p> : list.data === undefined ? <p role="status">工单尚未完成读取，不代表没有记录。</p> : !list.data.tickets.length ? <p>当前没有可见工单。</p> : list.data.tickets.map(t => <button key={t.id} className={`${input} text-left text-xs`} disabled={!!pendingHandle || list.isFetching} onClick={() => { setSelected(t); setHandleId(crypto.randomUUID()); setReason(""); setEvidence(""); }}>{t.id} · {t.kind === "delete" ? "删除" : "更正"} · {t.status}<br />受限保留：{t.restricted ? "是" : "否"} · 恢复后再删除核对标记：{t.deleteAfterRestore ? "是" : "否"}</button>)}
    {selected && <div className="space-y-3 rounded-xl bg-gray-50 p-3">
      {detail.error && <p role="alert">详情读取失败：{detail.error.message}</p>}
      {detail.data && !detail.error && !detail.isFetching && !list.error && <><p className="break-all">理由：{detail.data.ticket.reason}</p><p>受限保留理由：{detail.data.ticket.retentionReason ?? "尚未决定"}</p><p>复核时间：{detail.data.ticket.retainUntilMs ? new Date(detail.data.ticket.retainUntilMs).toLocaleString() : "待核对"}</p><p>商家副本回执：{detail.data.ticket.merchantReceipt ?? "未取得"}</p><p>实际处置证据引用：{detail.data.ticket.resolutionReference ?? "未取得"}</p><ol className="space-y-1 text-xs">{detail.data.events.map((e, index) => <li key={index}>{e.action} · {new Date(e.createdAtMs).toLocaleString()}</li>)}</ol></>}
      {mode !== "me" && <>
        <select disabled={!!pendingHandle} aria-label="工单处置" className={input} value={action} onChange={e => { setAction(e.target.value as typeof action); setHandleId(crypto.randomUUID()); }}>
          {mode === "supplier" ? <option value="merchant_receipt">登记实际副本处理 / 无副本回执</option> : <><option value="restrict">受限保留（注明必要理由）</option><option value="resolve">登记实际更正 / 删除处理结果</option><option value="reject">说明不能执行的理由</option><option value="restore_redelete">恢复后重新进入删除核对</option></>}
        </select>
        <label className="block">真实处置证据引用<input disabled={!!pendingSubmit || !!pendingHandle} className={input} value={evidenceReference} maxLength={200} onChange={e => { setEvidence(e.target.value); setHandleId(crypto.randomUUID()); }} /></label>
        {action === "restrict" && <label className="block">下次复核时间（非自动删除日）<input disabled={!!pendingHandle} type="datetime-local" className={input} value={until} onChange={e => { setUntil(e.target.value); setHandleId(crypto.randomUUID()); }} /></label>}
        {action === "restore_redelete" && <label className="block">恢复批次引用<input disabled={!!pendingSubmit || !!pendingHandle} className={input} value={restoreReference} onChange={e => { setRestore(e.target.value); setHandleId(crypto.randomUUID()); }} /></label>}
        <p className="break-all text-xs">处置请求：{handleId}，版本：{selected.version}</p>
        <button className={button} disabled={handle.isPending || detail.isFetching || !!detail.error || !!list.error || !detail.data || reason.trim().length < 4 || !evidenceReference.trim()} onClick={() => void process()}>{pendingHandle ? "核对 / 重放原处置" : "保存人工处置回执"}</button>
      </>}
    </div>}
    {(pendingSubmit || pendingHandle) && <p role="status" className="break-all">结果尚待核对，原请求号与输入已冻结，不能换号：{pendingSubmit?.requestId ?? pendingHandle?.requestId}</p>}
    {result && <p role="status" className="break-words rounded-xl bg-orange-50 p-3 text-xs leading-6">{result}</p>}
  </section>;
}
export function MibanArchitectureD40RightsPage() {
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  return <main className="mx-auto max-w-[480px] space-y-4 px-4 py-5"><Link href="/privacy-policy" className="text-sm text-orange-600">返回隐私说明</Link>{me.error ? <p role="alert">本人身份读取失败。</p> : me.isLoading ? <p>正在核对本人身份…</p> : !me.data?.id ? <Link href="/login?from=%2Fmiban%2Fprivacy-rights">请先登录本人账户</Link> : <MibanArchitectureD40RightsPanel key={String(me.data.id)} />}</main>;
}

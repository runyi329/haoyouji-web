import { useEffect, useRef, useState } from "react";
import { MessageSquare } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { D32_NONFINANCIAL_NOTICE, type D32Target, type D32Command, type D32Detail } from "@shared/miban-architecture-d32-communication";
import { aftersaleButtonClass, aftersaleInputClass, newAftersaleRequestId } from "./mibanAftersaleState";
export function D32CommunicationPanel({ target, actorId, readOnly = false, onChanged }: { target: D32Target; actorId: number | string; readOnly?: boolean; onChanged?: () => void }) {
  return <D32Body key={`${actorId}:${target.source}:${target.caseId}:${target.mode}:${target.supplierId ?? ""}`} actorId={actorId} target={target} readOnly={readOnly} onChanged={onChanged} />;
}
function D32Body({ target, actorId, readOnly, onChanged }: { target: D32Target; actorId: number | string; readOnly: boolean; onChanged?: () => void }) {
  const identity = trpc.auth.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const enabled = identity.isSuccess && !!identity.data?.id && String(identity.data.id) === String(actorId) && !identity.error && !identity.isFetching && (target.mode !== "platform" || identity.data.role === "super_admin");
  const detail = trpc.mibanD32Communication.detail.useQuery({ target }, { enabled, retry: false, refetchOnMount: "always" });
  const command = trpc.mibanD32Communication.command.useMutation();
  const [text, setText] = useState(""), [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const [cursor, setCursor] = useState<number | undefined>(), [history, setHistory] = useState<D32Detail["timeline"]>([]);
  const [nativeOffset, setNativeOffset] = useState<number | undefined>();
  const older = trpc.mibanD32Communication.detail.useQuery({ target, beforeRevision: cursor }, { enabled: enabled && !!cursor, retry: false });
  const nativeOlder = trpc.mibanD32Communication.detail.useQuery({ target, nativeOffset }, { enabled: enabled && nativeOffset !== undefined, retry: false });
  const request = useRef<D32Command | null>(null), alive = useRef(true), lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (older.data && cursor && !older.isFetching) setHistory(prev => [...older.data.timeline.filter(e => e.revision !== null && !prev.some(x => x.id === e.id)), ...prev]); }, [older.data, older.isFetching, cursor]);
  useEffect(() => { if (nativeOlder.data && nativeOffset !== undefined && !nativeOlder.isFetching) setHistory(prev => [...nativeOlder.data.timeline.filter(e => e.revision === null && !prev.some(x => x.id === e.id)), ...prev]); }, [nativeOlder.data, nativeOlder.isFetching, nativeOffset]);
  const fresh = enabled && detail.isSuccess && detail.isFetchedAfterMount && !detail.error && !detail.isFetching;
  const data = fresh ? detail.data : undefined;
  async function send(action: D32Command["action"]) {
    if (lock.current || readOnly || !fresh || (!request.current && !text.trim())) return;
    lock.current = true; setBusy(true); setError(""); setNotice("");
    try {
      if (!request.current) request.current = { target, action, text, expectedRevision: detail.data!.revision, expectedCaseVersion: detail.data!.caseVersion, requestId: newAftersaleRequestId(), references: detail.data!.orderId ? [{ kind: "order", id: detail.data!.orderId }] : [], ...(action === "confirm_settlement" && detail.data!.proposal ? { proposalId: detail.data!.proposal.id, proposalHash: detail.data!.proposal.inputHash } : {}) };
      const receipt = await command.mutateAsync(request.current);
      if (!alive.current) return;
      request.current = null; setText(""); setNotice(receipt.closed ? "双方已确认普通投诉和解；未执行资金或库存，不代表退款到账。" : "已保存原文与操作者；等待当前双方确认或进一步处理。");
      void detail.refetch(); onChanged?.();
    } catch (e) { if (alive.current) { setError(`${e instanceof Error ? e.message : "提交结果不明"}；原输入和UUID保留，只能核对或重放原请求。`); void detail.refetch(); } }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  if (!enabled) return <p role="alert" className="text-xs text-orange-700">当前本人身份未核对，不能读取私有沟通。</p>;
  return <section aria-label="案件证据与沟通时间线" className="min-w-0 space-y-3 rounded-xl border border-gray-100 bg-white p-3 text-xs">
    <h4 className="flex items-center gap-2 font-semibold"><MessageSquare className="h-4 w-4" />案件沟通 / 证据原文</h4>
    <p className="leading-5 text-gray-500">{D32_NONFINANCIAL_NOTICE}</p>
    {detail.error ? <p role="alert" className="break-words text-red-700">时间线读取失败，不代表无证据：{detail.error.message}</p> : !data ? <p role="status">重新核对当前权限与时间线…</p> : <>
      <p className="break-all">{data.target.source}:{data.target.caseId} · {data.status} · 沟通版本 {data.revision}</p>
      <p className="whitespace-pre-wrap break-words">原问题：{data.initialText}</p>
      <ol className="space-y-2">{[...history, ...data.timeline].filter((e, i, es) => es.findIndex(x => x.id === e.id) === i).map(e => <li key={e.id} className="min-w-0 rounded-lg bg-gray-50 p-3">
        <p className="break-all text-gray-500">{e.action} · 操作者 {e.actorId ?? "历史未保存"}{e.side ? ` · ${e.side === "buyer" ? "买家" : "责任处理方"}` : ""} · {e.createdAtMs === null ? `${e.historicalTime ?? "时间待核对"}（旧记录，不猜时区）` : new Date(e.createdAtMs).toLocaleString()}</p>
        <p className="whitespace-pre-wrap break-words leading-5">{e.text}</p>
        {e.references.map((r, i) => <p key={i} className="break-all text-gray-500">受控引用：{r.kind}:{r.id}（本站同案件范围，不自动打开外链）</p>)}
      </li>)}</ol>
      {(nativeOlder.error || nativeOlder.isFetching) && <p role={nativeOlder.error ? "alert" : "status"}>{nativeOlder.error ? `原操作历史读取失败：${nativeOlder.error.message}` : "读取更早原操作…"}</p>}
      {(nativeOlder.data?.nextNativeOffset ?? data.nextNativeOffset) != null && <button type="button" className={aftersaleButtonClass} disabled={nativeOlder.isFetching} onClick={() => setNativeOffset(nativeOlder.data?.nextNativeOffset ?? data.nextNativeOffset ?? undefined)}>读取更早原操作</button>}
      {(older.error || older.isFetching) && <p role={older.error ? "alert" : "status"}>{older.error ? `更早记录读取失败：${older.error.message}` : "读取更早沟通…"}</p>}
      {(older.data?.nextBeforeRevision ?? data.nextBeforeRevision) && <button type="button" className={aftersaleButtonClass} disabled={older.isFetching} onClick={() => setCursor(older.data?.nextBeforeRevision ?? data.nextBeforeRevision ?? undefined)}>读取更早沟通</button>}
      {data.proposal && <div className="rounded-lg border border-orange-100 p-3"><p>当前双方待确认方案</p><p className="whitespace-pre-wrap break-words">{data.proposal.text}</p><p className="break-all">方案 {data.proposal.id} · 已确认：{data.confirmedSides.length ? data.confirmedSides.join(" / ") : "尚无"}</p></div>}
      {!readOnly && <div className="space-y-2">
        <label className="block">回复 / 证据 / 和解确认原文<textarea aria-label="案件沟通原文" className={`${aftersaleInputClass} mt-1`} rows={3} maxLength={4000} value={text} disabled={busy || !!request.current} onChange={e => setText(e.target.value)} /></label>
        {request.current ? <><p className="break-all">原请求UUID：{request.current.requestId}</p><button type="button" className={aftersaleButtonClass} disabled={busy} onClick={() => void send(request.current!.action)}>核对 / 重放原请求</button></> : <div className="grid grid-cols-2 gap-2">
          <button type="button" className={aftersaleButtonClass} disabled={busy || !text.trim()} onClick={() => void send("reply")}>追加回复</button>
          <button type="button" className={aftersaleButtonClass} disabled={busy || !text.trim()} onClick={() => void send("evidence")}>追加证据文字</button>
          {data.canSettle && <button type="button" className={aftersaleButtonClass} disabled={busy || !text.trim()} onClick={() => void send("propose_settlement")}>提出非资金和解</button>}
          {data.canSettle && data.proposal && <button type="button" className={aftersaleButtonClass} disabled={busy || !text.trim() || data.confirmedSides.includes(target.mode === "buyer" ? "buyer" : "handler")} onClick={() => void send("confirm_settlement")}>本人确认此方案</button>}
        </div>}
      </div>}
    </>}
    {error && <p role="alert" className="break-words text-red-700">{error}</p>}{notice && <p role="status" className="text-orange-700">{notice}</p>}
    <button type="button" className={aftersaleButtonClass} disabled={busy} onClick={() => void detail.refetch()}>只读核对时间线</button>
  </section>;
}

import React, { useEffect, useRef, useState, type FormEvent } from "react";
import { Clock, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { mibanD04ReceiptPresentation, type MibanD04ReceiptExtension } from "@shared/miban-architecture-d04-receipt";
import { createAftersaleCommandGate } from "./mibanAftersaleState";

const time = (ms: number | null) => ms === null ? "待核对" : new Date(ms).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
export function MibanArchitectureD04ReceiptSource({ order }: { order: { status: string; receiptSource?: unknown; receiptConfirmedAtMs?: unknown } }) {
  if (order.status !== "delivered") return null;
  const receipt = mibanD04ReceiptPresentation(order);
  return <div className="min-w-0 rounded-xl bg-gray-50 p-2 text-[11px] leading-5 text-gray-500">
    <p className="break-words">{receipt.label}{receipt.confirmedAtMs !== null ? ` · ${time(receipt.confirmedAtMs)}` : ""}</p>
    <p>{receipt.note}</p>
  </div>;
}

/** Mount only in the existing internal platform workbench, not buyer controls.
 * UI role is convenience only; the server locks current role before replay. */
export function MibanArchitectureD04ReceiptExtension({ actorId, ready }: { actorId: number; ready: boolean }) {
  const [orderId, setOrderId] = useState("");
  const [selected, setSelected] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const gate = useRef(createAftersaleCommandGate());
  const [unresolved, setUnresolved] = useState<MibanD04ReceiptExtension | null>(null);
  const query = trpc.mibanD04Receipt.detail.useQuery({ orderId: selected }, { enabled: ready && /^[1-9]\d*$/.test(selected), retry: false });
  const mutation = trpc.mibanD04Receipt.extend.useMutation();
  const pending = mutation.isPending || gate.current.pending;
  const readable = ready && !!selected && query.isSuccess && !query.error && !query.isLoading && !!query.data;
  // Drop editable private drafts on loss of current readability, not the uncertain command's UUID/input.
  useEffect(() => {
    if (!readable) { setNewDeadline(""); setReason(""); setError(""); setNotice(""); }
  }, [readable]);
  async function reconcile() {
    if (!unresolved || !ready || pending) return;
    const result = await query.refetch();
    if (result.error || !result.data) return setError("原请求结果读取失败；保持原UUID与输入，不提交新请求。");
    const saved = result.data.extensions.find(e => e.actorId === actorId && e.requestId === unresolved.requestId);
    if (!saved) return setError(`原请求 ${unresolved.requestId} 暂未取得审计回执；请平台核对，不换号提交。`);
    if (saved.beforeDeadlineMs !== unresolved.expectedDeadlineMs || saved.afterDeadlineMs !== unresolved.newDeadlineMs || saved.reason !== unresolved.reason) return setError("原请求审计与输入不一致，暂停并联系平台核对。");
    setUnresolved(null); setReason(""); setError(""); setNotice("只读核对已找到原请求延期审计；未重复提交。");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const detail = query.data;
    if (!readable || pending || unresolved || query.isFetching || !detail || detail.status !== "shipped" || detail.deadlineMs === null) return;
    // The label specifies Beijing time; do not treat the operator's device zone as authority.
    const deadline = Date.parse(`${newDeadline}:00+08:00`);
    if (!Number.isSafeInteger(deadline) || !reason.trim()) return setError("请填写北京延期期限及批准理由。");
    const input = { orderId: selected, expectedDeadlineMs: detail.deadlineMs, newDeadlineMs: deadline, reason: reason.trim() };
    setError(""); setNotice("");
    let original: MibanD04ReceiptExtension | null = null;
    try {
      const result = await gate.current.run(JSON.stringify([actorId, input]), requestId => { original = { ...input, requestId }; return mutation.mutateAsync(original); });
      if (result.skipped) return;
      setNotice("延期及理由已同事务记录；没有执行退款或物流判定。");
      setReason(""); void query.refetch();
    } catch (e) { setUnresolved(original); setError(e instanceof Error ? `${e.message}；保留输入与原请求，请先核对结果。` : "结果待核对；保留原输入与请求。"); void query.refetch(); }
  }
  return <section className="min-w-0 rounded-2xl border border-gray-100 bg-white p-4">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4" />平台人工收货延期</h3>
    <p className="my-2 text-xs leading-5 text-gray-500">仅当前平台管理员可批准。填写未收到货或异常运输的实际理由；物流读取错误不构成自动退款证据。最长延至未来30天，延期不修改原发货时间或运单。</p>
    <form onSubmit={e => { e.preventDefault(); if (!pending && !unresolved) { setSelected(orderId.trim()); setNotice(""); setError(""); } }} className="flex min-w-0 gap-2">
      <input aria-label="核对延期订单ID" inputMode="numeric" value={orderId} disabled={pending || !ready || !!unresolved} onChange={e => setOrderId(e.target.value)} className="min-w-0 flex-1 rounded-lg border p-2 text-sm" />
      <button disabled={!ready || pending || !!unresolved || !/^[1-9]\d*$/.test(orderId.trim())} className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50">核对订单</button>
    </form>
    {query.isLoading && selected && <p role="status" className="mt-2 text-xs">正在核对订单…</p>}
    {query.error && <p role="alert" className="mt-2 break-words text-xs text-red-700">{query.error.message}。当前订单不可读取，旧订单资料、审计及延期草稿已隐藏。</p>}
    {selected && !readable && !query.error && !query.isLoading && <p role="status" className="mt-2 text-xs">当前订单未知 / 不可核验，不能依据旧资料批准延期。</p>}
    {readable && query.data && <div className="mt-3 space-y-3 text-xs">
      <p className="break-all">订单 {query.data.orderNo} · 当前期限 {time(query.data.deadlineMs)}</p>
      {query.data.status === "shipped" && query.data.deadlineMs !== null ? <form onSubmit={submit} className="space-y-3">
        <label className="block">批准延至（北京时间）<input aria-label="批准延至北京时间" type="datetime-local" value={newDeadline} disabled={!ready || pending || !!unresolved} onChange={e => setNewDeadline(e.target.value)} className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border p-2" /></label>
        <label className="block">批准理由<textarea aria-label="收货延期批准理由" value={reason} maxLength={2000} rows={3} disabled={!ready || pending || !!unresolved} onChange={e => setReason(e.target.value)} className="mt-1 w-full min-w-0 rounded-lg border p-2" /></label>
        <button disabled={!ready || pending || !!unresolved || query.isFetching || !reason.trim() || !newDeadline} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#FF6900] text-white disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}批准延期并留证</button>
      </form> : <p>仅已发货且有可信当前期限的订单可以延期。</p>}
      <ul className="space-y-2">{query.data.extensions.map(item => <li key={`${item.actorId}:${item.requestId}`} className="break-words rounded-lg bg-gray-50 p-2">{time(item.createdAtMs)} · 操作人 {item.actorId}<br />{time(item.beforeDeadlineMs)} → {time(item.afterDeadlineMs)}<br />{item.reason}</li>)}</ul>
    </div>}
    {unresolved && <div className="mt-3 rounded-lg bg-orange-50 p-3 text-xs"><p className="break-all">待核对原请求：{unresolved.requestId}。结果未确定前不换编号、不更改输入。</p><button type="button" disabled={!ready || pending || query.isFetching} onClick={() => void reconcile()} className="mt-2 min-h-11 rounded-lg border px-3 disabled:opacity-50">只读核对原请求结果</button></div>}
    {readable && error && <p role="alert" className="mt-3 break-words text-xs text-red-700">{error}</p>}
    {readable && notice && <p role="status" className="mt-3 text-xs text-green-700">{notice}</p>}
  </section>;
}

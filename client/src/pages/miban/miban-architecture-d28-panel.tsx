import { useState } from "react";
import { ClipboardCheck, RefreshCw, Truck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { D28_LABELS, type D28Action, type D28Item } from "@shared/miban-architecture-d28";

export default function MibanD28LogisticsPanel({ supplierId, readonly = false }: { supplierId?: string; readonly?: boolean }) {
  const [afterOrderId, setAfterOrderId] = useState("0");
  const [message, setMessage] = useState("");
  const input = { supplierId, afterOrderId, limit: 20 };
  const query = trpc.mibanD28.list.useQuery(input, { retry: false, refetchOnWindowFocus: false });
  const refresh = trpc.mibanD28.refresh.useMutation({ onSuccess: () => { void query.refetch(); }, onError: e => setMessage(e.message) });
  return <section aria-label="物流核查与异常认领" className="min-w-0 space-y-3 rounded-2xl border border-gray-100 bg-white p-4">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><Truck className="h-4 w-4" />物流核查与异常认领</h3>
    <p className="text-xs leading-5 text-gray-500">仅可信当前运单轨迹生成运输异常。零回调、服务错误、欠费和未知不等于丢件；关闭只记人工处理，不退款、不确认收货。生产订阅默认待启用。</p>
    <div className="flex flex-wrap gap-2">
      <button className="min-h-11 rounded-xl border px-3 text-sm disabled:opacity-50" disabled={readonly || refresh.isPending} onClick={() => refresh.mutate(input)}><RefreshCw className="mr-1 inline h-4 w-4" />核对当前页并生成可靠异常</button>
      <button className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => void query.refetch()}>只读刷新</button>
    </div>
    {message && <p role="status" className="break-words text-xs text-orange-700">{message}</p>}
    {query.isLoading && <p role="status" className="text-xs">正在读取物流记录…</p>}
    {query.error && <p role="alert" className="break-words text-xs text-red-700">读取失败：{query.error.message}。不视为无异常。</p>}
    {!query.error && query.data?.items.length === 0 && <p className="text-xs text-gray-500">当前页没有已发货订单。</p>}
    {!query.error && query.data?.items.map(item => <D28Card key={`${supplierId ?? "platform"}:${item.orderId}:${item.shipmentVersion}`} item={item} supplierId={supplierId} readonly={readonly} changed={() => void query.refetch()} />)}
    <div className="flex gap-2">
      {afterOrderId !== "0" && <button className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => setAfterOrderId("0")}>返回首页</button>}
      {query.data?.nextOrderId && <button className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => setAfterOrderId(query.data!.nextOrderId!)}>下一页</button>}
    </div>
  </section>;
}
function D28Card({ item, supplierId, readonly, changed }: { item: D28Item; supplierId?: string; readonly: boolean; changed(): void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<D28Action | null>(null);
  const mutation = trpc.mibanD28.act.useMutation({ onSuccess: () => { setPending(null); setNote(""); setError(""); changed(); }, onError: e => setError(`${e.message}；结果不明请只读刷新，保留原请求号。`) });
  const result = trpc.mibanD28.result.useQuery({ supplierId, orderId: item.orderId, taskId: item.task?.id ?? `d28:${item.orderId}:${item.shipmentVersion}`, requestId: pending?.requestId ?? "00000000-0000-4000-8000-000000000000" }, { enabled: false, retry: false });
  const checkResult = async () => {
    const r = await result.refetch();
    if (r.error) { setError(r.error.message); return; }
    if (r.data?.state === "recorded") { setPending(null); setNote(""); setError("原请求已留存，已恢复回执；请以最新待办为准。"); changed(); }
    else setError("原请求结果仍未知，请保留请求号交平台核对，勿换号重复提交。");
  };
  const act = (action: "claim" | "check" | "escalate" | "close") => {
    if (!item.task || note.trim().length < 2 || pending) return;
    const command = { supplierId, orderId: item.orderId, taskId: item.task.id, expectedVersion: item.task.version, requestId: crypto.randomUUID(), action, note: note.trim() };
    setPending(command); mutation.mutate(command);
  };
  const statusLabels: Record<string, string> = { awaiting_enable: "待生产启用", retry: "有界退避补订", inflight: "订阅结果核查中", awaiting_callback: "已提交，本站回调未验证", subscribed: "本站已收到当前版本回调", exhausted: "补订次数已耗尽，转人工", blocked: "服务条件待处理，转人工", needs_check: "结果或回调待人工核查", not_enqueued: "尚未入队", superseded: "旧版本已停止" };
  return <article className="min-w-0 space-y-2 rounded-xl bg-gray-50 p-3 text-xs">
    <p className="break-all font-semibold">订单 {item.orderNo}</p>
    <p>{D28_LABELS[item.observation]}</p>
    <p className="leading-5 text-gray-500">订阅：{statusLabels[item.subscription.status] ?? item.subscription.status}；已消耗 {item.subscription.attempts}/6 次。{item.sourceAt !== null && ` 来源核验：${new Date(item.sourceAt).toLocaleString()}`}</p>
    {item.task && <>
      <p>待办：{item.task.status === "resolved" ? "已关闭" : item.task.audience === "platform" ? "平台处理中" : "商家处理中"} · {item.task.assigneeId ? `认领人 #${item.task.assigneeId}` : "待认领"}</p>
      {item.task.status === "open" && !readonly && <>
        <label className="block">核查说明 / 处理结果<textarea className="mt-1 min-h-20 w-full rounded-xl border bg-white p-2 text-[16px]" maxLength={300} value={note} disabled={!!pending} onChange={e => setNote(e.target.value)} /></label>
        <div className="flex flex-wrap gap-2">{([['claim', '认领'], ['check', '记录核查'], ['escalate', '升级平台'], ['close', '关闭并留结果']] as const).map(([action, text]) => <button key={action} disabled={!!pending || note.trim().length < 2 || action === "close" && !item.task?.checked} className="min-h-11 rounded-xl border bg-white px-3 disabled:opacity-50" onClick={() => act(action)}><ClipboardCheck className="mr-1 inline h-3 w-3" />{text}</button>)}</div>
      </>}
      {item.history.length > 0 && <details><summary className="min-h-11 cursor-pointer py-3">核查与结果留痕（最近100条）</summary>{item.history.map(a => <p className="mb-2 break-words leading-5" key={a.id}>#{a.actorId} · {new Date(a.createdAt).toLocaleString()} · {a.note}</p>)}</details>}
    </>}
    {error && <p role="alert" className="break-words text-red-700">{error}</p>}
    {pending && <p className="break-all text-gray-500">原请求号：{pending.requestId}。先只读刷新核对；不要新建请求。</p>}
    {pending && !mutation.isPending && <button className="min-h-11 rounded-xl border bg-white px-3 disabled:opacity-50" disabled={result.isFetching} onClick={() => void checkResult()}>核对原请求结果（只读）</button>}
  </article>;
}

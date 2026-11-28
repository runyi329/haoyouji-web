import { useState } from "react";
import { Link } from "wouter";
import { mtrpc } from "./mibanTrpc";
export function MibanNewMessagesD38({ actorId }: { actorId: number | null }) {
  if (!actorId) return null;
  return <Messages key={actorId} />;
}
function Messages() {
  const query = mtrpc.mibanDiscoveryD38.messages.useQuery({ channelId: "miban-limited" }, { retry: false, refetchOnWindowFocus: true });
  const mutation = mtrpc.mibanDiscoveryD38.markRead.useMutation({ retry: false });
  const [failure, setFailure] = useState("");
  async function read(id: string) {
    if (mutation.isPending || query.isFetching || query.isError) return;
    try { await mutation.mutateAsync({ channelId: "miban-limited", notificationId: id }); setFailure(""); await query.refetch(); }
    catch { setFailure("已读保存未确认，请重新读取本人消息核对，不推定已读。"); }
  }
  return <details className="mt-3 rounded-md border border-orange-100 bg-white p-3 text-xs leading-5">
    <summary className="min-h-11 cursor-pointer">本人商家上新站内消息</summary>
    {query.isPending ? <p role="status">读取中…</p> : query.isError ? <div role="alert"><p>消息读取失败，并非没有消息。</p><button type="button" onClick={() => void query.refetch()} className="min-h-11 text-orange-700">重新读取</button></div> : query.data?.length ? query.data.map((message: any) => <div key={message.id} className="border-t py-2">
      <Link href={message.href} className="block min-h-11 text-orange-700">{message.title}</Link>
      <p>站内已保存 · {new Date(message.createdAtMs).toLocaleString("zh-CN")} · 未启用外部送达</p>
      {message.readAtMs === null ? <button type="button" disabled={mutation.isPending || query.isFetching} onClick={() => void read(message.id)} className="min-h-11 text-orange-700">本人标为已读</button> : <p>本人已读：{new Date(message.readAtMs).toLocaleString("zh-CN")}</p>}
    </div>) : <p>当前没有已保存的上新消息。</p>}
    {failure && <p role="alert">{failure}</p>}
  </details>;
}

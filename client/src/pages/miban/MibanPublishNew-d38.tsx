import { useRef, useState } from "react";
import { mtrpc } from "./mibanTrpc";
export function MibanPublishNewD38({ productKey, ready }: { productKey: string; ready: boolean }) {
  const mutation = mtrpc.mibanDiscoveryD38.publishNewProduct.useMutation({ retry: false });
  const utils = mtrpc.useUtils();
  const pending = useRef<null | { channelId: string; productKey: string; requestId: string }>(null);
  const busy = useRef(false);
  const [message, setMessage] = useState("");
  const [uncertain, setUncertain] = useState(false);
  async function publish() {
    if (!ready || mutation.isPending || busy.current || pending.current) return;
    busy.current = true;
    const input = { channelId: "miban-limited", productKey, requestId: crypto.randomUUID() };
    pending.current = input;
    try {
      const result = await mutation.mutateAsync(input);
      pending.current = null;
      setMessage(`已保存上新事件，${result.recipients} 位主动订阅者将由站内周期核验后处理；不是已送达或已读。`);
    } catch { setUncertain(true); setMessage("上新通知结果未确认，请仅按原请求查询，不要换号重复发送。"); }
    finally { busy.current = false; }
  }
  async function queryOriginal() {
    if (!pending.current || busy.current) return;
    busy.current = true;
    try {
      const original = await utils.mibanDiscoveryD38.publishResult.fetch(pending.current, { staleTime: 0 });
      if (original.status === "recorded") { pending.current = null; setUncertain(false); setMessage("已找回原上新事件回执，站内保存不等于已读或外部送达。"); }
      else setMessage("未找到原回执，不代表已确认失败。保留原编号交平台核对，不自动重发。");
    } catch { setMessage("原上新事件核对失败，请保留编号，仅稍后查询。"); }
    finally { busy.current = false; }
  }
  return <div className="text-xs leading-5">
    <button type="button" disabled={!ready || mutation.isPending || uncertain} onClick={() => void publish()} className="min-h-11 rounded-xl border border-orange-200 px-3 text-orange-600 disabled:opacity-50">通知主动订阅者：该商品上新</button>
    <p className="text-gray-500">仅当前授权商家本人主动发送，不默认每次改价或上架即通知，不外发短信。</p>
    {uncertain && <p className="break-all">原请求 {pending.current?.requestId}<button type="button" onClick={() => void queryOriginal()} className="min-h-11 px-2 text-orange-700">查询原上新事件</button></p>}
    {message && <p role="status">{message}</p>}
  </div>;
}

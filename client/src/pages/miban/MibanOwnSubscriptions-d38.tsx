import { useRef, useState } from "react";
import { mtrpc } from "./mibanTrpc";
export function MibanOwnSubscriptionsD38({ actorId }: { actorId: number | null }) {
  if (!actorId) return null;
  return <Own key={actorId} />;
}
function Own() {
  const query = mtrpc.mibanDiscoveryD38.ownSubscriptions.useQuery({channelId:"miban-limited"},{retry:false,refetchOnWindowFocus:true});
  const mutation = mtrpc.mibanDiscoveryD38.cancelOwnSubscription.useMutation({retry:false});
  const utils = mtrpc.useUtils();
  const pending = useRef<null | {channelId:string;supplierId:string;requestId:string}>(null);
  const [message,setMessage]=useState("");
  const [unknown,setUnknown]=useState(false);
  async function cancel(supplierId:string) {
    if(pending.current || mutation.isPending || query.isFetching || query.isError)return;
    const input={channelId:"miban-limited",supplierId,requestId:crypto.randomUUID()};pending.current=input;
    try {await mutation.mutateAsync(input);pending.current=null;setMessage("已退订本人原商家，不会自动转为新商家订阅。");await query.refetch();}
    catch {setUnknown(true);setMessage("退订结果待核对，只查原编号，不换号重复提交。");}
  }
  async function check() {
    if(!pending.current)return;
    try {const r=await utils.mibanDiscoveryD38.cancelOwnResult.fetch(pending.current,{staleTime:0});if(r.status==="recorded"){pending.current=null;setUnknown(false);await query.refetch();setMessage("已找回原退订回执。");}else setMessage("原回执尚未找到，不等于确定失败，请保留编号交平台核对。");}
    catch {setMessage("原退订核对失败，请仅稍后查询。");}
  }
  return <details className="mt-3 rounded-md border border-orange-100 bg-white p-3 text-xs leading-5"><summary className="min-h-11 cursor-pointer">本人已订阅商家 · 可随时退订</summary>
    {query.isPending?<p role="status">读取本人订阅中…</p>:query.isError?<div role="alert"><p>订阅读取失败，不是没有订阅。</p><button type="button" onClick={()=>void query.refetch()} className="min-h-11 text-orange-700">重新读取</button></div>:query.data?.length?query.data.map((s:any)=><div key={s.supplierId} className="border-t py-2"><p>{s.supplierName}</p><button type="button" disabled={mutation.isPending||query.isFetching||unknown} onClick={()=>void cancel(s.supplierId)} className="min-h-11 text-orange-700">退订该原商家上新</button></div>):<p>目前没有本人主动订阅的商家。</p>}
    {unknown&&<p className="break-all">原请求 {pending.current?.requestId}<button type="button" onClick={()=>void check()} className="min-h-11 px-2 text-orange-700">查询原退订</button></p>}{message&&<p role="status">{message}</p>}
  </details>;
}

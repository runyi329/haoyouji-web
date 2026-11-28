import React, { useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { Star, ChevronLeft, MessageSquare } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { mtrpc } from "./mibanTrpc";
import { D33_REVIEW_RULE, type D33Target, type D33PublicReview, type D33PublicList } from "../../../../shared/miban-architecture-d33-review";

type Action = "submit" | "buyerFollowup" | "merchantReply";
const card = "rounded-2xl border border-gray-100 bg-white p-4 space-y-3";
function useD33Command(action: Action, scope: string, changed: () => void) {
  const storageKey = `miban-d33-request:${scope}:${action}`;
  const [command, setCommand] = useState<Record<string, unknown> | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey) ?? "null"); } catch { return null; }
  });
  const [notice, setNotice] = useState(command ? "保留了原请求编号，请先只读核对结果。" : "");
  const [locked, setLocked] = useState(!!command);
  const submitting = useRef(!!command);
  const result = mtrpc.review.result.useQuery({ requestId: command?.requestId ?? "" }, { enabled: false, retry: false });
  function confirmed() {
    // Failure to erase local storage does not generate a second command: keep locked.
    try { sessionStorage.removeItem(storageKey); } catch { setNotice("已确认服务端回执，但本机原请求无法清除；请联系平台核对。"); return; }
    submitting.current = false; setCommand(null); setLocked(false); setNotice("已确认保存，正在刷新。"); changed();
  }
  const mutation = mtrpc.review[action].useMutation({
    onSuccess: confirmed,
    onError: (e: Error) => { setNotice(`${e.message} 原编号已保留，请只读核对；不要换号重做。`); setLocked(true); },
  });
  function send(payload: Record<string, unknown>) {
    if (locked || mutation.isPending) return;
    if (submitting.current) return;
    submitting.current = true;
    const next = { ...payload, requestId: crypto.randomUUID() };
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { submitting.current = false; setNotice("本机不能可靠保留原请求编号，未发送评价，请稍后重试。"); return; }
    setCommand(next); setLocked(true); setNotice("正在提交，原请求编号已保留。"); mutation.mutate(next);
  }
  async function check() {
    try {
      const response = await result.refetch();
      if (response.error) throw response.error;
      if (response.data?.status === "confirmed") confirmed();
      else setNotice("未找到本站回执不代表可靠回滚，请保留原编号与输入交平台核对，当前不允许新请求。");
    } catch (e) { setNotice(e instanceof Error ? e.message : "核对服务暂不可用，请保留原编号。"); }
  }
  return { send, locked, pending: mutation.isPending, notice, command, check, checking: result.isFetching };
}
function CommandNotice({ command }: { command: ReturnType<typeof useD33Command> }) {
  return <div className="space-y-2 text-xs leading-5 text-gray-600" aria-live="polite">
    {command.notice && <p role="status">{command.notice}</p>}
    {command.command && <><p className="break-all">原请求：{String(command.command.requestId)}</p>
      <button type="button" disabled={command.pending || command.checking} onClick={()=>void command.check()} className="min-h-11 rounded-xl border px-3 disabled:opacity-50">只读核对原请求</button></>}
  </div>;
}
export function D33ReviewCard({ review }: { review: D33PublicReview }) {
  return <article className={card}>
    <div className="flex flex-wrap justify-between gap-2 text-xs text-gray-500"><span>{review.userName}</span><span>{review.createdAtMs == null ? "历史时间待核对" : new Date(review.createdAtMs).toLocaleString("zh-CN")}</span></div>
    <p className="flex gap-1" aria-label={`${review.rating}星`}>{[1,2,3,4,5].map(s=><Star key={s} className="h-4 w-4 text-orange-500" fill={s<=review.rating?"currentColor":"none"} />)}</p>
    <p className="text-sm break-words whitespace-pre-wrap text-gray-700">{review.content || "买家仅提交了星级评价"}</p>
    <p className="text-xs text-gray-500">{review.target ? `${review.target.name} · ${review.target.skuName}` : "历史评价 · 商品/SKU归属未核实，不计入当前商品评分"}</p>
    {review.entries.map(e=><div key={e.id} className="rounded-xl bg-gray-50 p-3 text-xs leading-5"><p className="font-medium">{e.kind==="merchant_reply"?"商家回复":"买家追加"} · {new Date(e.createdAtMs).toLocaleString("zh-CN")}</p><p className="break-words whitespace-pre-wrap">{e.content}</p></div>)}
  </article>;
}
function AppendForm({ action, reviewId, actorId, changed, disabled = false }: { action: "buyerFollowup" | "merchantReply"; reviewId: string; actorId: string; changed: () => void; disabled?: boolean }) {
  const [content,setContent] = useState("");
  const command = useD33Command(action,`${actorId}:${reviewId}`,changed);
  return <div className="space-y-2 rounded-xl border border-gray-100 p-3">
    <label className="block text-xs font-medium">{action==="merchantReply"?"商家公开回复（不能修改/删除原评）":"追加评价（不会覆盖原评）"}
      <textarea value={content} onChange={e=>setContent(e.target.value)} disabled={disabled||command.locked} maxLength={1000} rows={3} className="mt-2 w-full rounded-xl border p-3 text-sm" /></label>
    <button type="button" disabled={disabled||command.locked||!content.trim()} onClick={()=>command.send({reviewId,content:content.trim()})} className="min-h-11 rounded-xl border border-orange-200 px-4 text-sm text-orange-700 disabled:opacity-50">保存追加文字</button>
    <CommandNotice command={command} />
  </div>;
}
function ReviewForm({ target, orderId, actorId, changed }: { target: D33Target; orderId: string; actorId: string; changed: () => void }) {
  const [rating,setRating]=useState(5), [content,setContent]=useState(""), [anonymous,setAnonymous]=useState(false);
  const command=useD33Command("submit",`${actorId}:${orderId}:${target.lineKey}`,changed);
  return <section className={card}>
    <h2 className="text-sm font-semibold">{target.name}</h2><p className="text-xs text-gray-500">{target.skuName} · 冻结数量 {target.quantity}</p>
    <fieldset disabled={command.locked} className="space-y-3">
      <legend className="text-xs text-gray-600">对此商品的评价</legend>
      <div className="flex gap-1">{[1,2,3,4,5].map(s=><button key={s} type="button" aria-label={`${s}星`} aria-pressed={rating===s} onClick={()=>setRating(s)} className="min-h-11 min-w-11"><Star className="h-7 w-7 text-orange-500" fill={s<=rating?"currentColor":"none"} /></button>)}</div>
      <label className="block text-xs">评价文字（选填）<textarea value={content} onChange={e=>setContent(e.target.value)} maxLength={500} rows={4} className="mt-2 w-full rounded-xl border p-3 text-sm" /></label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={anonymous} onChange={e=>setAnonymous(e.target.checked)} />匿名评价</label>
      <button type="button" onClick={()=>command.send({orderId,lineKey:target.lineKey,rating,content:content.trim(),isAnonymous:anonymous})} className="min-h-11 w-full rounded-xl bg-orange-500 px-4 text-sm font-semibold text-white disabled:opacity-50">提交此商品评价</button>
    </fieldset>
    <CommandNotice command={command} />
  </section>;
}
export function D33ReviewPage() {
  const search=useSearch(), [,navigate]=useLocation(), {user,isAuthenticated}=useAuth();
  const orderId=new URLSearchParams(search).get("orderId")??"", valid=/^[1-9]\d{0,19}$/.test(orderId);
  const query=mtrpc.review.targets.useQuery({orderId},{enabled:isAuthenticated&&valid,retry:false});
  const reviews: D33PublicReview[]=query.data?.reviews??[], targets: D33Target[]=query.data?.targets??[];
  return <main className="mx-auto min-h-screen max-w-[480px] bg-gray-50 pb-10">
    <header className="sticky top-0 flex min-h-14 items-center gap-2 border-b bg-white px-4"><button type="button" aria-label="返回订单" onClick={()=>navigate("/p/proj_hzxm2t/my-orders")} className="min-h-11 min-w-11"><ChevronLeft className="h-5 w-5" /></button><h1 className="text-base font-semibold">真实商品评价</h1></header>
    <div className="space-y-4 p-4"><p className="text-xs leading-5 text-gray-600">{D33_REVIEW_RULE}</p>
      {!isAuthenticated?<p>请先登录本人账户</p>:!valid?<p>订单编号无效</p>:query.isPending?<p role="status">正在读取冻结商品行…</p>:query.error?<p role="alert" className="text-sm text-red-700">评价服务暂不可用：{query.error.message}；未按“未评价”处理。</p>:<>
        {query.data?.eligibility!=="eligible"&&<p role="status" className="rounded-xl border border-amber-200 p-3 text-sm">{query.data?.reason??"历史归属待核对"}</p>}
        {targets.map(target=>{const existing=reviews.find(r=>r.target?.lineKey===target.lineKey);return existing?<div key={target.lineKey}><D33ReviewCard review={existing}/><AppendForm key={`${user?.id}:${existing.id}`} action="buyerFollowup" actorId={String(user?.id)} reviewId={existing.id} changed={()=>void query.refetch()}/></div>:<ReviewForm key={`${user?.id}:${orderId}:${target.lineKey}`} target={target} orderId={orderId} actorId={String(user?.id)} changed={()=>void query.refetch()}/>;})}
        {reviews.filter(r=>!r.target).map(r=><D33ReviewCard key={r.id} review={r}/>)}
      </>}
      <p className="text-xs text-gray-500">首期提供星级与文字闭环；新图片上传待受控附件能力接线，未读取旧商品素材。</p>
    </div>
  </main>;
}
export function D33PublicReviews({ productKey, skuId }: { productKey: string; skuId?: string }) {
  const [offset,setOffset]=useState(0), [showHistory,setShowHistory]=useState(false);
  const query=mtrpc.review.list.useQuery({productKey,skuId,limit:10,offset},{retry:false});
  const history=mtrpc.review.historical.useQuery({limit:10,offset:0},{enabled:showHistory,retry:false});
  const data: D33PublicList|undefined=query.data;
  return <section className="space-y-3 px-4 py-6" aria-label="商品真实评价"><h2 className="flex items-center gap-2 font-semibold"><MessageSquare className="h-4 w-4"/>买家评价</h2>
    {query.isPending?<p role="status" className="text-xs">正在读取评价…</p>:query.error||!data?<p role="alert" className="text-sm text-red-700">评价暂不可用，不代表零评价。<button type="button" onClick={()=>void query.refetch()} className="ml-2 min-h-11 underline">重试读取</button></p>:<>
      <p className="text-xs text-gray-500">{data.avgRating==null?"暂无可信商品评分":`${data.avgRating.toFixed(1)}星`} · {data.total}条可信商品行评价</p>
      {data.reviews.length?data.reviews.map(r=><D33ReviewCard key={r.id} review={r}/>):<p className="text-xs text-gray-500">尚无完整证据商品行评价</p>}
      <div className="flex gap-3 text-sm"><button type="button" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-10))} className="min-h-11 disabled:opacity-40">上一页</button><button type="button" disabled={offset+10>=data.total} onClick={()=>setOffset(offset+10)} className="min-h-11 disabled:opacity-40">下一页</button></div>
    </>}
    <p className="text-xs leading-5 text-gray-500">历史评价不自动归属本商品或计分。</p><button type="button" onClick={()=>setShowHistory(!showHistory)} className="min-h-11 text-xs underline">{showHistory?"收起":"查看独立历史评价（归属未核实）"}</button>
    {showHistory&&(history.isPending?<p role="status">读取历史中…</p>:history.error?<p role="alert">历史评价暂不可用</p>:<><p className="text-xs">{history.data?.historicalNotice}</p>{history.data?.reviews.map((r:D33PublicReview)=><D33ReviewCard key={r.id} review={r}/>)}</>)}
  </section>;
}
export function D33SupplierReviews({ supplierId, actorId, ready, readOnly }: { supplierId: string; actorId: string; ready: boolean; readOnly: boolean }) {
  const [offset,setOffset]=useState(0);
  const query=mtrpc.review.supplierInbox.useQuery({supplierId,limit:10,offset},{enabled:ready,retry:false});
  if (!ready) return <p className="text-xs">当前身份与商家范围尚未确认，未读取评价。</p>;
  return <section className="space-y-3"><h3 className="text-sm font-semibold">商品评价与商家公开回复</h3><p className="text-xs text-gray-500">只显示可信历史卖家冻结范围；原评不可修改或删除，平台不可冒充商家回复。</p>
    {query.isPending?<p role="status">读取评价中…</p>:query.error?<p role="alert" className="text-red-700">评价暂不可用：{query.error.message}</p>:<>
      {query.data?.reviews.map((r:D33PublicReview)=><div key={r.id}><D33ReviewCard review={r}/><AppendForm key={`${actorId}:${supplierId}:${r.id}`} action="merchantReply" actorId={actorId} reviewId={r.id} disabled={readOnly} changed={()=>void query.refetch()}/></div>)}
      {!query.data?.reviews.length&&<p className="text-xs text-gray-500">当前页没有可信商品评价</p>}
      <div className="flex gap-3 text-sm"><button type="button" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-10))} className="min-h-11 disabled:opacity-40">上一页</button><button type="button" disabled={(query.data?.reviews.length??0)<10} onClick={()=>setOffset(offset+10)} className="min-h-11 disabled:opacity-40">下一页</button></div>
    </>}
  </section>;
}

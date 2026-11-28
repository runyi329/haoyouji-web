import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MibanArchitectureD42Metrics } from "./miban-architecture-d42-metrics";
import { getQueryKey } from "@trpc/react-query";
import { trpc } from "@/lib/trpc";
import { analyticsDecimalText, supplierAnalyticsInputSchema, type SupplierAnalyticsInput, type SupplierAnalyticsDTO, type AnalyticsSettlementCategory } from "@shared/miban-supplier-analytics";

export type MibanSupplierAnalyticsPanelProps = { actorId: string | null; ready: boolean; supplierId: string | null; readOnly: boolean };
const inputClass = "min-h-[44px] w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-[16px]";
const buttonClass = "min-h-[44px] rounded-xl bg-orange-600 px-4 text-[16px] text-white disabled:opacity-50";
const labels: Record<AnalyticsSettlementCategory, string> = { due:"已到期未登记应结",not_due:"尚未到期",aftersale_hold:"售后暂缓",needs_review:"应结待核对",external_payment_recorded:"已登记线下付款（非系统打款）",recovery_required:"退款后待扣回（不会自动扣款）",refunded:"已退款" };
const emptyDraft = {startDate:"",endDate:"",productKey:"",skuId:""};
/** Keyed lifetime prevents drafts, cached money and late responses crossing identity/supplier. */
export function MibanSupplierAnalyticsPanel(props: MibanSupplierAnalyticsPanelProps) {
  if (!props.ready || !props.actorId || !props.supplierId) return <section className="rounded-xl border p-4 text-sm" role="status">请先确认本人身份并明确选择商家，经营统计未读取。</section>;
  return <ScopedAnalytics key={JSON.stringify([props.actorId,props.supplierId,props.ready,props.readOnly])} {...props} actorId={props.actorId} supplierId={props.supplierId} />;
}
function ScopedAnalytics({actorId,supplierId,readOnly}: MibanSupplierAnalyticsPanelProps & {actorId:string;supplierId:string}) {
  const cache = useQueryClient();
  const me = trpc.auth.me.useQuery(undefined,{retry:false,refetchOnMount:false,refetchOnWindowFocus:false});
  const identityAllowed = me.isSuccess && !me.isFetching && String(me.data?.id) === actorId;
  const [draft,setDraft] = useState(emptyDraft);
  const [input,setInput] = useState<SupplierAnalyticsInput>({supplierId});
  const [validation,setValidation] = useState("");
  const [revoked,setRevoked] = useState(false);
  const submitted = useRef(false);
  const query = trpc.mibanSupplierAnalytics.summary.useQuery(input,{enabled:identityAllowed&&!revoked,retry:false,refetchOnWindowFocus:false,staleTime:0,refetchOnMount:true});
  const queryKey = getQueryKey(trpc.mibanSupplierAnalytics.summary,input,"query");
  useEffect(() => () => { void cache.cancelQueries({queryKey}); cache.removeQueries({queryKey}); },[cache,JSON.stringify(queryKey)]);
  useEffect(() => {
    if (me.error || me.isSuccess && String(me.data?.id) !== actorId) {
      setDraft(emptyDraft); setInput({supplierId}); setValidation("");
      void cache.cancelQueries({queryKey}); cache.removeQueries({queryKey});
    }
  },[me.error,me.isSuccess,me.data?.id,actorId,supplierId,cache]);
  useEffect(() => { if (!query.isFetching) submitted.current=false; },[query.isFetching]);
  const error = query.error as {data?:{code?:string};message?:string}|null;
  useEffect(() => {
    if (error?.data?.code === "FORBIDDEN" || error?.data?.code === "UNAUTHORIZED") { setRevoked(true); setDraft(emptyDraft); void cache.cancelQueries({queryKey}); cache.removeQueries({queryKey}); }
  },[error?.data?.code,cache,JSON.stringify(queryKey)]);
  const data = identityAllowed&&!revoked&&!query.isFetching&&!query.error&&query.data?.actorId===actorId&&query.data?.supplierId===supplierId&&query.data?.readOnly===true ? query.data : undefined;
  const options = identityAllowed&&!revoked&&query.data?.actorId===actorId&&query.data?.supplierId===supplierId ? query.data.options : [];
  function submit(event:FormEvent) {
    event.preventDefault(); if(submitted.current||query.isFetching||!identityAllowed||revoked)return;
    const submittedInput: SupplierAnalyticsInput = {supplierId};
    if (draft.startDate) submittedInput.startDate = draft.startDate;
    if (draft.endDate) submittedInput.endDate = draft.endDate;
    if (draft.productKey) submittedInput.productKey = draft.productKey;
    if (draft.skuId) submittedInput.skuId = draft.skuId;
    const parsed=supplierAnalyticsInputSchema.safeParse(submittedInput);
    if(!parsed.success){setValidation(parsed.error.issues[0]?.message||"筛选无效");return;}
    setValidation("");submitted.current=true;
    if(JSON.stringify(parsed.data)===JSON.stringify(input))void query.refetch().finally(()=>{submitted.current=false;});else setInput(parsed.data);
  }
  if(!identityAllowed||revoked)return <section className="rounded-xl border p-4 text-sm" role="status">{revoked?"当前授权失效，已清除经营统计，请重新确认本人权限。":"本人身份确认中或已变化，旧经营统计已清屏。"}</section>;
  return <section className="min-w-0 space-y-4 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4" aria-label="商家同源经营统计" data-read-only={String(readOnly)}>
    <header className="space-y-2"><h3 className="font-semibold">商家经营统计 · 原币证据口径</h3><p className="text-xs leading-6 text-gray-500">按订单创建日筛选，北京时间开始日含、结束日不含；金额为这些订单截至查询时的累计原币成交、实际退款与净销售，不是期间退款发生额。统计仅只读，不能打款或扣回。</p></header>
    <form onSubmit={submit} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="min-w-0 space-y-1 text-sm">开始日（包含）<input aria-label="开始日（包含）" type="date" className={inputClass} value={draft.startDate} onChange={e=>setDraft({...draft,startDate:e.target.value})}/></label>
      <label className="min-w-0 space-y-1 text-sm">结束日（不包含）<input aria-label="结束日（不包含）" type="date" className={inputClass} value={draft.endDate} onChange={e=>setDraft({...draft,endDate:e.target.value})}/></label>
      <label className="min-w-0 space-y-1 text-sm">商品身份<select aria-label="商品身份" className={inputClass} value={draft.productKey} onChange={e=>setDraft({...draft,productKey:e.target.value,skuId:""})}><option value="">全部可信订单商品</option>{Array.from(new Set(options.map(o=>o.productKey))).map(key=><option key={key} value={key}>{key}</option>)}</select></label>
      <label className="min-w-0 space-y-1 text-sm">SKU身份<select aria-label="SKU身份" className={inputClass} value={draft.skuId} disabled={!draft.productKey} onChange={e=>setDraft({...draft,skuId:e.target.value})}><option value="">该商品全部SKU</option>{options.filter(o=>o.productKey===draft.productKey).map(o=><option key={o.skuId} value={o.skuId}>{o.skuId}</option>)}</select></label>
      <button className={buttonClass} type="submit" disabled={query.isFetching}>查询统计</button>
      <button className="min-h-[44px] rounded-xl border px-4 text-[16px]" type="button" disabled={query.isFetching} onClick={()=>{setDraft(emptyDraft);setValidation("");setInput({supplierId});}}>重置筛选</button>
    </form>
    {validation&&<p role="alert" className="break-words text-sm text-red-700">{validation}</p>}
    {query.isFetching&&<p role="status" className="text-sm">正在读取同源统计，旧金额不展示…</p>}
    {query.error&&<p role="alert" className="break-words text-sm text-red-700">统计读取失败，旧金额已隐藏；未作为空订单或零金额。{error?.message}</p>}
    {!query.isFetching&&!query.error&&!data&&<p role="status" className="text-sm">响应身份或商家范围未核验，金额不展示。</p>}
    {data&&<AnalyticsResult data={data}/>}
  </section>;
}
function AnalyticsResult({data}:{data:SupplierAnalyticsDTO}) {
  return <div className="min-w-0 space-y-4 text-sm leading-6">
    <MibanArchitectureD42Metrics metrics={data.readMetrics} />
    <p>命中订单 {data.matchedOrders} · 命中件数 {data.matchedQuantity} · 原币证据可靠 {data.verifiedOrders} · 原币待核对 {data.unknownOrders}</p>
    {data.unresolvedCandidateOrders>0&&<p className="text-orange-700">另有 {data.unresolvedCandidateOrders} 单缺稳定商品行，筛选是否命中待核对；未计入精确命中件数或原币金额。</p>}
    <p className="text-xs text-gray-500">截至 {new Date(data.asOf).toISOString()} · {data.complete?"所选行原币证据完整":"仅显示可靠原币记录；待核对订单未按零金额计入"}</p>
    <div className="space-y-3" aria-label="逐原币金额">
      {!data.nativeAssets.length&&<p>未有可展示的原币证据金额{data.unknownOrders>0?"，待平台核对":"；可靠空结果"}。</p>}
      {data.nativeAssets.map(a=><div key={a.assetCode} className="min-w-0 rounded-xl bg-gray-50 p-3" data-native-asset={a.assetCode}><p className="font-semibold">原币资产 {a.assetCode}</p><p className="break-all">成交：{analyticsDecimalText(a.gross)} {a.assetCode}</p><p className="break-all">实际退款：{analyticsDecimalText(a.refunded)} {a.assetCode}</p><p className="break-all font-semibold">净销售：{analyticsDecimalText(a.net)} {a.assetCode}</p></div>)}
    </div>
    <div className="min-w-0 rounded-xl border p-3"><p className="break-all">人民币参考估值：{analyticsDecimalText(data.referenceCny.amount)}</p><p className="text-xs text-gray-500">仅整单冻结付款参考，不等于人民币实收，不参与原币或跨币合计；未知 {data.referenceCny.unknownOrders} 单。</p></div>
    <div className="space-y-2" aria-label="逐币应结分类">{data.settlement.map(b=><div key={b.category} className="min-w-0 rounded-xl border p-3"><p>{labels[b.category]} · {b.orderCount} 单 · 金额待核对 {b.unknownOrderCount} 单</p>{b.assets.map(a=><p key={a.assetCode} className="break-all">{analyticsDecimalText(a.amount)} {a.assetCode}</p>)}</div>)}</div>
    <div className="rounded-xl bg-gray-50 p-3"><p>未发货事实：{data.shipping.unshippedOrders} 单 · 已到期待发货：{data.shipping.dueOrders} 单 · 未来计划：{data.shipping.futureOrders} 单</p><p>售后暂缓 {data.shipping.aftersaleHoldOrders} · 退款核对 {data.shipping.refundReviewOrders} · 全额实退 {data.shipping.fullyRefundedOrders} · 待核对 {data.shipping.unknownOrders}</p></div>
    {!!data.review.length&&<div role="status" className="space-y-2 rounded-xl bg-orange-50 p-3"><p className="font-semibold">待核对来源（不自动补造、退款或扣回）</p>{data.review.map(o=><p key={o.orderId} className="break-all">订单 {o.orderId}：{o.reasons.join("；")}</p>)}</div>}
    <p className="break-all text-xs text-gray-400">来源摘要 {data.sourceDigest}</p>
  </div>;
}
export default MibanSupplierAnalyticsPanel;

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, MessageSquare, ShieldCheck, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  aftersaleButtonClass, aftersaleInputClass, aftersalePaymentText, aftersaleStatusText,
  canMutateAftersale, canEscalateAftersale, canRequestUnshippedRefund, createAftersaleCommandGate, isAftersaleOpen,
  type AftersaleAction, type MibanAftersaleView,
} from "./mibanAftersaleState";
import { MibanOperationFocusNotice } from "./mibanOperationFocus";
import { D32CommunicationPanel } from "./miban-architecture-d32-communication";
import { MibanD31AftersaleLogistics } from "./miban-architecture-d31-logistics";
import { MibanD21PolicyNotice, MibanD21Progress } from "./miban-architecture-d21";

const cardClass = "min-w-0 rounded-2xl border border-gray-100 bg-white p-4";
function errorText(error: unknown) { return error instanceof Error ? error.message : "请求失败，请重试。"; }

export function MibanAftersaleApplication({ order, onClose, onSubmitted }: {
  order: { id: number; orderNo: string; status: string };
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const refundAllowed = canRequestUnshippedRefund(order.status);
  const [type, setType] = useState<"refund" | "complaint">(refundAllowed ? "refund" : "complaint");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const gate = useRef(createAftersaleCommandGate());
  const mutation = trpc.aftersale.submit.useMutation();
  const pending = busy || mutation.isPending;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (gate.current.pending || pending) return;
    const description = reason.trim();
    if (!description) return setError("请填写申请原因或问题描述。");
    if (!order.orderNo.trim()) return setError("订单编号待核对，请刷新订单后再申请。");
    if (type === "refund" && !refundAllowed) return setError("本批仅支持未发货整单退款，已发货问题请提交投诉。");
    setError(""); setBusy(true);
    const input = { orderId: order.id, orderNo: order.orderNo, type, reason: description };
    try {
      const result = await gate.current.run(JSON.stringify(input), requestId => mutation.mutateAsync({ ...input, requestId }));
      if (!result.skipped) onSubmitted();
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="miban-aftersale-title" className="max-h-[90dvh] w-full max-w-[480px] min-w-0 overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 id="miban-aftersale-title" className="text-base font-bold text-gray-800">{refundAllowed ? "申请退款 / 售后" : "提交售后问题"}</h2>
          <button type="button" aria-label="关闭售后申请" disabled={pending} onClick={() => { if (!gate.current.pending) onClose(); }} className="flex h-11 w-11 shrink-0 items-center justify-center text-gray-500 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </div>
        <p className="break-all text-xs text-gray-500">订单号：{order.orderNo || "待核对"}</p>
        <div className="my-3"><MibanD21PolicyNotice /></div>
        <p className="my-3 text-xs leading-5 text-orange-700">此入口为未发货整单取消审核或投诉；已发货商品请使用逐行售后。提交申请不代表退款到账。</p>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-xs text-gray-600">申请类型
            <select aria-label="售后申请类型" value={type} disabled={pending} onChange={event => setType(event.target.value as "refund" | "complaint")} className={`${aftersaleInputClass} mt-1`}>
              {refundAllowed && <option value="refund">未发货整单退款</option>}
              <option value="complaint">投诉 / 问题反馈</option>
            </select>
          </label>
          <label className="block text-xs text-gray-600">申请原因 / 问题描述
            <textarea autoFocus aria-label="售后申请原因" value={reason} disabled={pending} onChange={event => setReason(event.target.value)} maxLength={2000} rows={4} className={`${aftersaleInputClass} mt-1 resize-none`} placeholder="请说明申请原因，失败时内容会保留" />
          </label>
          {error && <p role="alert" className="break-words rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
          <button type="submit" disabled={pending || !reason.trim()} className={`${aftersaleButtonClass} w-full bg-[#FF6900] text-white`}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}{pending ? "提交中…" : "提交申请"}
          </button>
        </form>
      </section>
    </div>
  );
}

type PanelProps = { mode: "buyer" | "supplier" | "platform"; supplierId?: number; ready?: boolean; readonly?: boolean; onChanged?: () => void; focusedOrderId?: number; focusedCaseId?: number | null; onClearFocus?: () => void };
export default function MibanAftersalePanel({ mode, supplierId, ready = true, readonly = false, onChanged, focusedOrderId, focusedCaseId, onClearFocus }: PanelProps) {
  const identity = trpc.auth.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const authenticated = identity.isSuccess && !!identity.data?.id && !identity.error;
  const platformAllowed = authenticated && identity.data?.role === "super_admin";
  const enabled = ready && authenticated;
  const buyerQuery = trpc.aftersale.myRequests.useQuery(undefined, { enabled: enabled && mode === "buyer", retry: false });
  const supplierQuery = trpc.aftersale.supplierRequests.useQuery({ supplierId: supplierId ?? 0 }, { enabled: enabled && mode === "supplier" && !!supplierId, retry: false });
  const platformQuery = trpc.aftersale.allRequests.useQuery(undefined, { enabled: enabled && mode === "platform" && platformAllowed, retry: false });
  const query = mode === "buyer" ? buyerQuery : mode === "supplier" ? supplierQuery : platformQuery;
  const process = trpc.aftersale.process.useMutation();
  const escalate = trpc.aftersale.escalate.useMutation();
  const [filter, setFilter] = useState("all");
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const gate = useRef(createAftersaleCommandGate());
  const pending = busy || process.isPending || escalate.isPending;
  const requests = ((query.data ?? []) as MibanAftersaleView[]).filter(request => (focusedOrderId === undefined || request.orderId === focusedOrderId) && (focusedCaseId == null || request.id === focusedCaseId));
  const canOperate = enabled && !readonly && !identity.isFetching && query.isSuccess && !query.error && !query.isFetching && (mode !== "platform" || platformAllowed);
  async function command(request: MibanAftersaleView, action: AftersaleAction | "escalate") {
    if (!canOperate || !(action === "escalate" ? canEscalateAftersale(request) : canMutateAftersale(request)) || pending || gate.current.pending) return;
    if (mode === "supplier" && request.status === "escalated") return;
    if (mode === "buyer" && action !== "escalate") return;
    if (mode !== "buyer" && action === "escalate") return;
    const reply = replies[request.id]?.trim() || undefined;
    if (["reject", "reply"].includes(action) && !reply) return setError("拒绝或回复时请填写处理说明。");
    if (action === "approve_refund" && (request.type !== "refund" || !window.confirm("确认按此订单实付原币整单退款？金额由服务端核验，退款成功后才能显示到账。"))) return;
    setError(""); setNotice(""); setBusy(true);
    const base = { id: request.id, expectedVersion: request.version };
    const input = action === "escalate" ? base : { ...base, action, reply, ...(mode === "supplier" ? { supplierId } : {}) };
    try {
      const result = await gate.current.run(JSON.stringify([identity.data?.id, mode, input]), requestId => action === "escalate"
        ? escalate.mutateAsync({ ...base, requestId })
        : process.mutateAsync({ ...base, action, reply, ...(mode === "supplier" ? { supplierId } : {}), requestId }));
      if (!result.skipped) {
        setReplies(previous => ({ ...previous, [request.id]: "" }));
        setNotice("服务端已处理请求，正在核对最新售后状态；到账以真实退款记录为准。");
        void query.refetch(); onChanged?.();
      }
    } catch (failure) { setError(errorText(failure)); void query.refetch(); }
    finally { setBusy(false); }
  }
  if (identity.error) return <p role="alert" className={`${cardClass} text-sm text-red-700`}>本人身份读取失败：{identity.error.message}</p>;
  if (identity.isLoading) return <p role="status" className={`${cardClass} text-sm text-gray-500`}>正在核对售后访问身份…</p>;
  if (!authenticated) return <p className={`${cardClass} text-sm text-gray-500`}>请登录本人账户后查看售后。</p>;
  if (mode === "platform" && !platformAllowed) return <p role="alert" className={`${cardClass} text-sm text-orange-700`}>平台售后处理仅向真实平台管理员开放，不以用户名或商品管理权限代替授权。</p>;
  if (!ready || (mode === "supplier" && !supplierId)) return <p role="alert" className={`${cardClass} text-sm text-orange-700`}>请先确认当前商家授权；售后暂不可操作。</p>;
  const filtered = requests.filter(request => filter === "all" || (filter === "open" ? isAftersaleOpen(request) : filter === "refunded" ? request.refundStatus === "refunded" : request.status === "completed" && request.refundStatus !== "refunded"));
  return (
    <section aria-label={mode === "buyer" ? "我的售后" : mode === "supplier" ? "商家售后工作台" : "平台售后处理"} className="min-w-0 space-y-3">
      <MibanOperationFocusNotice orderId={focusedOrderId} caseId={focusedCaseId} onClear={onClearFocus} />
      <div className={`${cardClass} space-y-2`}>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-800">{mode === "platform" ? <ShieldCheck className="h-4 w-4 text-orange-500" /> : <MessageSquare className="h-4 w-4 text-orange-500" />}{mode === "buyer" ? "我的售后" : mode === "supplier" ? "商家售后工作台" : "平台售后处理 / 介入"}</h2>
        <p className="text-xs leading-5 text-gray-500">商家独立处理本商家订单售后，米伴监督并接受介入申请。未发货退款按整单实付原币返还；审批或历史完成不等于到账。</p>
        {readonly && <p className="text-xs text-orange-700">当前为只读审核模式，请到平台售后页处理；商家权限仍由服务端逐次核验。</p>}
        <div className="flex flex-wrap gap-2" aria-label="售后状态筛选">{[["all", "全部"], ["open", "待处理"], ["refunded", "已退款"], ["legacy", "历史待核对"]].map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`rounded-xl px-3 py-2 text-xs ${filter === key ? "bg-orange-50 font-semibold text-orange-700" : "bg-gray-50 text-gray-500"}`}>{label}</button>)}</div>
      </div>
      {error && <p role="alert" className="break-words rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-700">{error} 输入已保留，请核对最新版本后重试。</p>}
      {notice && <p role="status" className="rounded-xl bg-orange-50 p-3 text-xs leading-5 text-orange-700">{notice}</p>}
      {query.error ? <div className={`${cardClass} space-y-3`}><p role="alert" className="break-words text-sm text-red-700">售后读取失败：{query.error.message}。不会将读取失败当作无售后或退款成功。</p><button type="button" onClick={() => void query.refetch()} className={aftersaleButtonClass}>重新读取</button></div> : query.isLoading ? <p role="status" className={`${cardClass} text-sm text-gray-400`}>读取真实售后记录…</p> : <>
        {query.isFetching && <p role="status" className="text-xs text-gray-400">正在核对最新状态，操作暂不可用…</p>}
        {!filtered.length && <div className={`${cardClass} py-8 text-center text-sm leading-6 text-gray-500`}>暂无对应售后记录。{mode === "buyer" && <p className="mt-2 text-xs">未发货订单可在“我的订单”申请整单退款；已发货问题可提交投诉。</p>}</div>}
        {filtered.map(request => {
          const mutable = canMutateAftersale(request);
          const refund = aftersalePaymentText(request);
          const paidBack = request.refundStatus === "refunded" && (request.evidenceLevel===undefined || request.evidenceLevel==="actual_entries");
          const amount = request.refundAmount === null ? null : Number(request.refundAmount);
          return <article key={`${request.source}:${request.id}`} data-aftersale-case-id={request.id} className={`${cardClass} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="rounded-lg bg-gray-50 px-2 py-1 text-gray-600">{request.type === "refund" ? "未发货整单退款" : request.type === "exchange" ? "历史换货记录" : "投诉 / 问题反馈"}</span><span className={`rounded-lg px-2 py-1 ${paidBack ? "bg-green-50 text-green-700" : "bg-orange-50 text-orange-700"}`}>{aftersaleStatusText(request)}</span></div>
            <p className="break-all text-sm font-semibold text-gray-800">{request.orderNo}</p>
            {mode === "platform" && <p className="break-words text-xs text-gray-500">下单人：{request.userName || "待核对"} · 商家：{request.supplierId ?? "待确认，由米伴处理"}</p>}
            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-gray-600">{request.reason}</p>
            <p className="text-[11px] text-gray-400">{new Date(request.createdAt).toLocaleString("zh-CN")}</p>
            {request.adminReply && <p className="whitespace-pre-wrap break-words rounded-xl bg-gray-50 p-3 text-xs leading-5 text-gray-600">处理回复：{request.adminReply}</p>}
            {paidBack ? <div className="space-y-1 rounded-xl bg-green-50 p-3 text-xs leading-5 text-green-700"><p>已退款到账 · {refund ? `原币返还：${refund}` : "原币退款明细待核对，请查看钱包流水"}</p>{amount !== null && Number.isFinite(amount) && amount >= 0 && <p>实付快照人民币折算参考：¥{amount.toFixed(2)}（非新增人民币退款）</p>}</div> : request.status === "completed" ? <p className="flex items-start gap-1.5 text-xs leading-5 text-orange-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />旧“已完成”仅是历史处理标记，未确认实际退款到账，请联系平台核对。</p> : request.type === "refund" && <p className="text-xs text-gray-500">尚未确认退款到账，请以钱包退款记录为准。</p>}
            <D32CommunicationPanel actorId={identity.data!.id} target={{source:request.source==="legacy"?"legacy":"current",caseId:String(request.id),mode,...(mode==="supplier"?{supplierId}:{})}} readOnly={readonly||!canOperate} onChanged={()=>{void query.refetch();onChanged?.();}} />
            {request.type === "refund" && request.source === "case" && <MibanD21Progress actorId={identity.data?.id} orderId={String(request.orderId)} caseId={String(request.id)} ready={enabled && query.isSuccess && !query.error && !query.isFetching} {...(mode === "supplier" ? { supplierId } : {})} />}
            {request.type === "exchange" && <p className="text-xs leading-5 text-gray-500">仅兼容读取历史换货记录，本批不承诺完整换货闭环。</p>}
            {mode === "buyer" && (canEscalateAftersale(request) || request.status === "escalated") && <button type="button" disabled={!canOperate || pending || request.status === "escalated"} onClick={() => void command(request, "escalate")} className={`${aftersaleButtonClass} w-full`}>{pending ? "处理中…" : request.status === "escalated" ? "平台介入处理中" : request.status === "rejected" ? "不同意处理结果，申请平台介入" : "申请平台介入"}</button>}
            {mode === "supplier" && mutable && request.status === "escalated" && <p className="rounded-xl bg-orange-50 p-3 text-xs leading-5 text-orange-700">争议已申请平台介入，商家暂不可继续处理，请等待平台核对。</p>}
            {mode !== "buyer" && mutable && !readonly && !(mode === "supplier" && request.status === "escalated") && <div className="space-y-2 border-t border-gray-100 pt-3">
              <label className="block text-xs text-gray-600">处理回复<textarea aria-label={`售后 ${request.orderNo} 处理回复`} value={replies[request.id] ?? ""} disabled={!canOperate || pending} onChange={event => setReplies(previous => ({ ...previous, [request.id]: event.target.value }))} maxLength={2000} rows={3} className={`${aftersaleInputClass} mt-1 resize-none`} placeholder="拒绝或回复需填写说明；失败时内容保留" /></label>
              <div className="grid grid-cols-2 gap-2">
                {request.type === "refund" && <button type="button" disabled={!canOperate || pending} onClick={() => void command(request, "approve_refund")} className={`${aftersaleButtonClass} bg-[#FF6900] text-white`}>确认整单退款</button>}
                <button type="button" disabled={!canOperate || pending} onClick={() => void command(request, "reject")} className={aftersaleButtonClass}>拒绝并说明</button>
                <button type="button" disabled={!canOperate || pending} onClick={() => void command(request, "reply")} className={aftersaleButtonClass}>发送回复</button>
                {mode === "platform" && <button type="button" disabled={!canOperate || pending || request.status === "escalated"} onClick={() => void command(request, "intervene")} className={aftersaleButtonClass}>平台介入</button>}
              </div>
              <p className="text-[11px] leading-5 text-gray-400">金额与订单状态由服务端锁内校验，不提供手填金额或“标记完成”退款入口。</p>
            </div>}
          </article>;
        })}
      </>}
    </section>
  );
}


export type MibanAftersaleItemsPanelProps = {actorId:number|string;ready:boolean;supplierId?:number;readOnly:boolean;mode:"buyer"|"supplier"|"platform";orderId:string;orderNo?:string;onChanged?:()=>void};
/** Keyed child unmounts on actor/supplier/order change: private inputs and late callbacks never cross identity. */
export function MibanAftersaleItemsPanel(props:MibanAftersaleItemsPanelProps) {
  if(!props.ready||!props.actorId||(props.mode==="supplier"&&!props.supplierId))return <p role="alert" className="text-sm text-orange-700">请先核对当前本人/商家权限；已发货售后不可操作。</p>;
  return <MibanAftersaleItemsPanelBody key={`${props.actorId}:${props.supplierId??""}:${props.orderId}:${props.mode}`} {...props}/>;
}
function MibanAftersaleItemsPanelBody({actorId,ready,supplierId,readOnly,mode,orderId,orderNo,onChanged}:MibanAftersaleItemsPanelProps) {
  const detail=trpc.mibanAftersaleItems.detail.useQuery({orderId,...(mode==="supplier"?{supplierId}:{})},{enabled:ready,retry:false,refetchOnMount:"always"});
  const submitItems=trpc.mibanAftersaleItems.submit.useMutation();
  const commandItems=trpc.mibanAftersaleItems.command.useMutation();
  const [kind,setKind]=useState<"return_refund"|"partial_refund"|"exchange"|"replacement">("return_refund");
  const [quantities,setQuantities]=useState<Record<string,string>>({});const [reason,setReason]=useState("");const [evidence,setEvidence]=useState("");const [returnAddress,setReturnAddress]=useState("");const [company,setCompany]=useState("");const [tracking,setTracking]=useState("");
  const [acceptance,setAcceptance]=useState<Record<string,{received:string;accepted:string;saleable:string}>>({});const [error,setError]=useState("");const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);
  const gate=useRef(createAftersaleCommandGate()),alive=useRef(true);useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  const pending=busy||submitItems.isPending||commandItems.isPending;
  const fresh=detail.isSuccess&&!detail.error&&!detail.isFetching&&detail.isFetchedAfterMount;
  const data=fresh?detail.data:undefined;
  const canOperate=ready&&fresh&&!readOnly&&!pending;
  async function execute(base:any,application=false){if(!canOperate||gate.current.pending)return;setBusy(true);setError("");setNotice("");try{const response=await gate.current.run(JSON.stringify([actorId,supplierId,mode,base]),requestId=>application?submitItems.mutateAsync({...base,requestId}):commandItems.mutateAsync({...base,requestId}));if(!alive.current)return;if(!response.skipped){setNotice("服务端事务已处理，正在重新核验实际证据；审批/验收不是退款到账。");void detail.refetch();onChanged?.();}}catch(e){if(alive.current){setError(errorText(e)+"。输入已保留；不确定交易须平台核对，不自动重投。");void detail.refetch();}}finally{if(alive.current)setBusy(false);}}
  function application(event:FormEvent){event.preventDefault();if(!data?.evidence.verified)return;const items=data.evidence.lines.filter(l=>quantities[l.lineKey]&&quantities[l.lineKey]!=="0").map(l=>({lineKey:l.lineKey,quantity:Number(quantities[l.lineKey])}));if(!items.length||items.some(i=>!Number.isSafeInteger(i.quantity)||i.quantity<1)||!reason.trim()){setError("请选择商品整数数量并填写原因。");return;}void execute({orderId,orderNo:data.orderNo||orderNo||"",kind,items,reason:reason.trim()},true);}
  function command(c:NonNullable<typeof detail.data>["cases"][number],action:Parameters<typeof commandItems.mutateAsync>[0]["action"]){const base:any={orderId,caseId:c.id,expectedVersion:c.version,action,...(mode==="supplier"?{supplierId}:{})};if(["approve","reject","accept","ship"].includes(action))base.evidence=evidence.trim();if(action==="approve"&&["return_refund","exchange"].includes(c.kind))base.returnAddress=returnAddress.trim();if(["ship","return_tracking"].includes(action)){base.trackingCompany=company.trim();base.trackingNo=tracking.trim();}if(action==="accept")base.acceptance=c.items.map(i=>{const ac=acceptance[i.lineKey]??{received:String(i.quantity),accepted:String(i.quantity),saleable:"0"};return {lineKey:i.lineKey,receivedQuantity:Number(ac.received),acceptedQuantity:Number(ac.accepted),saleableQuantity:Number(ac.saleable)};});void execute(base);}
  return <section aria-label="已发货退货退款与同款补发" className="min-w-0 space-y-3 rounded-2xl border border-gray-100 bg-white p-4">
    <h3 className="text-sm font-semibold">已发货退货 / 部分退款 / 同款换货补发</h3>
    <p className="text-xs leading-5 text-gray-500">按原实际资产及固定商品份额退款，不按当前汇率重算。缺付款/分配证据或涉及未核验净佣金时平台待核对。旧未发货整单退款和历史换货保持独立。</p>
    {readOnly&&<p className="text-xs text-orange-700">当前只读模式，无资金或库存操作。</p>}
    {error&&<p role="alert" className="break-words text-xs text-red-700">{error}</p>}{notice&&<p role="status" className="text-xs text-orange-700">{notice}</p>}
    {detail.error?<p role="alert" className="text-sm text-red-700">售后证据读取失败，不能当作无记录：{detail.error.message}</p>:!data?<p role="status" className="text-sm text-gray-500">核对当前身份的实际商品与原币证据…</p>:<>
      <p className="break-all text-xs">订单：{data.orderNo}</p>
      {!data.evidence.verified?<p role="alert" className="text-sm text-orange-700">{data.evidence.reason||"原币证据待平台核对"}。不显示假余额或假退款成功。</p>:<div className="space-y-2">{data.evidence.lines.map(l=><div key={l.lineKey} className="min-w-0 rounded-xl bg-gray-50 p-3 text-xs"><p className="break-all">{l.productKey} / SKU {l.skuId}</p><p>已真实退款数量 {l.refundedQuantity} / 原数量 {l.quantity}；剩余 {l.remainingQuantity}</p>{l.assets.map(a=><p key={a.assetCode} className="break-all">{a.assetCode} 原份额 {a.amount} · 累计实际返还 {a.refundedAmount} · 剩余 {a.remainingAmount}</p>)}{mode==="buyer"&&!readOnly&&<label className="mt-2 block">本次申请数量<input aria-label={`${l.lineKey}申请数量`} inputMode="numeric" value={quantities[l.lineKey]??"0"} onChange={e=>setQuantities(v=>({...v,[l.lineKey]:e.target.value}))} disabled={!canOperate} className={aftersaleInputClass}/></label>}</div>)}</div>}
      {mode==="buyer"&&data.evidence.verified&&!readOnly&&<form onSubmit={application} className="space-y-2"><label className="block text-xs">申请类型<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)} disabled={!canOperate} className={aftersaleInputClass}><option value="return_refund">退货退款（须实物验收）</option><option value="partial_refund">部分商品 / 数量退款（无回库）</option><option value="exchange">同SKU换货（须退货验收）</option><option value="replacement">免退同SKU补发（须明确审批）</option></select></label><textarea aria-label="已发货售后原因" value={reason} onChange={e=>setReason(e.target.value)} maxLength={2000} disabled={!canOperate} className={aftersaleInputClass} placeholder="申请原因，失败保留"/><button type="submit" disabled={!canOperate} className={`${aftersaleButtonClass} w-full`}>提交商品售后</button></form>}
      {!readOnly&&<div className="space-y-2"><textarea aria-label="已发货售后处理证据" value={evidence} onChange={e=>setEvidence(e.target.value)} disabled={!canOperate} maxLength={2000} className={aftersaleInputClass} placeholder="审批/验收/补发证据说明"/>{mode!=="buyer"&&<textarea aria-label="退货授权地址" value={returnAddress} onChange={e=>setReturnAddress(e.target.value)} disabled={!canOperate} className={aftersaleInputClass} placeholder="冻结退货地址"/>}<input aria-label="独立运单承运商" value={company} onChange={e=>setCompany(e.target.value)} disabled={!canOperate} className={aftersaleInputClass} placeholder="承运商"/><input aria-label="独立运单号码" value={tracking} onChange={e=>setTracking(e.target.value)} disabled={!canOperate} className={aftersaleInputClass} placeholder="独立返件 / 补发运单，不覆盖原运单"/></div>}
      {data.cases.map(c=><article key={c.id} className="min-w-0 space-y-2 rounded-xl border p-3 text-xs"><p className="break-all">案件 {c.id} · {c.kind} · 版本 {c.version} · {c.status}{c.escalated?" · 平台介入":""}</p>{c.returnAddress&&<p className="break-words">授权退货地址：{c.returnAddress}</p>}{c.returnTracking&&<p className="break-all">返件：{c.returnTracking.company} {c.returnTracking.number}</p>}{c.replacementTracking&&<p className="break-all">独立补发：{c.replacementTracking.company} {c.replacementTracking.number}</p>}
        {c.rejectionReason&&<p className="whitespace-pre-wrap break-words rounded-lg bg-orange-50 p-2">拒绝理由原文：{c.rejectionReason} · 操作者 {c.rejectionActorId??"待核对"}{c.rejectionAtMs?` · ${new Date(c.rejectionAtMs).toLocaleString()}`:""}</p>}
        <D32CommunicationPanel actorId={actorId} target={{source:"items",caseId:c.id,mode,...(mode==="supplier"?{supplierId}:{})}} readOnly={readOnly} onChanged={()=>{void detail.refetch();onChanged?.();}} />
        {c.returnTracking&&<MibanD31AftersaleLogistics actorId={actorId} ready={ready} orderId={orderId} caseId={c.id} direction="return" {...(mode==="supplier"?{supplierId}:{})}/>}
        {c.replacementTracking&&<MibanD31AftersaleLogistics actorId={actorId} ready={ready} orderId={orderId} caseId={c.id} direction="replacement" {...(mode==="supplier"?{supplierId}:{})}/>}
        {c.status==="refunded"?<p className="break-all text-green-700">{data.evidence.verified&&data.evidence.executions.some(e=>e.executionId===c.executionId&&e.caseId===c.id)?`本次原币实际返还：${data.evidence.executions.filter(e=>e.executionId===c.executionId&&e.caseId===c.id).map(e=>`${e.amount} ${e.assetCode} / entry ${e.refundEntryId}`).join(" + ")}（不是整单全额退款标签）`:"退款实际流水待核对，不能确认到账"}</p>:<p>审批、验收、补发签收均不等于退款到账。</p>}
        {mode!=="buyer"&&c.status==="returning"&&!readOnly&&c.items.map(i=>{const value=acceptance[i.lineKey]??{received:String(i.quantity),accepted:String(i.quantity),saleable:"0"};return <div key={i.lineKey} className="space-y-1"><p className="break-all">{i.lineKey}（申请 {i.quantity}）</p>{(["received","accepted","saleable"] as const).map((k,index)=><label key={k} className="block">{["实物收到数量","接受处理数量","可售回库数量"][index]}<input aria-label={`${i.lineKey}${k}`} inputMode="numeric" value={value[k]} onChange={e=>setAcceptance(v=>({...v,[i.lineKey]:{...value,[k]:e.target.value}}))} disabled={!canOperate} className={aftersaleInputClass}/></label>)}</div>;})}
        {!readOnly&&<div className="grid grid-cols-2 gap-2">{(mode==="buyer"?[...(["pending","approved","returning","rejected"].includes(c.status)?["escalate" as const]:[]),...(c.status==="approved"&&["return_refund","exchange"].includes(c.kind)?["return_tracking" as const]:[]),...(c.status==="shipped"?["received" as const]:[])]:c.escalated&&mode!=="platform"?[]:[...(c.status==="pending"?["approve" as const,"reject" as const]:[]),...(c.status==="returning"?["accept" as const]:[]),...((c.kind==="return_refund"&&c.status==="accepted")||(c.kind==="partial_refund"&&c.status==="approved")?["refund" as const]:[]),...((c.kind==="exchange"&&c.status==="accepted")||(c.kind==="replacement"&&c.status==="approved")?["ship" as const]:[])]).map(action=><button key={action} disabled={!canOperate||!data.evidence.verified} onClick={()=>command(c,action)} className={aftersaleButtonClass}>{({approve:"批准方案",reject:"拒绝并说明",escalate:"申请平台介入",return_tracking:"登记返件",accept:"实物验收",refund:"执行本次原币退款",ship:"独立库存出库补发",received:"确认补发收货"})[action]}</button>)}</div>}
      </article>)}
    </>}
  </section>;
}

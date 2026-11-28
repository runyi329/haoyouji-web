import { useState } from "react";
import { History } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { PRODUCT_BASIC_INFORMATION_LABELS } from "@shared/miban-product-basics";
import type { D17History, D17HistorySource, D17OrderArchive } from "@shared/miban-architecture-d17";

const options = { retry: false as const, staleTime: 0, refetchOnMount: "always" as const, refetchOnWindowFocus: true };
const button = "min-h-11 rounded-xl border border-orange-100 px-3 py-2 text-xs font-semibold text-orange-700 disabled:opacity-50";
function Notice({ text, error = false }: { text: string; error?: boolean }) {
  return <p role={error ? "alert" : "status"} className={`break-words text-xs leading-5 ${error ? "text-red-700" : "text-gray-500"}`}>{text}</p>;
}
export function D17HistoryDetails({ data }: { data: D17History }) {
  return <div className="min-w-0 space-y-3"><Notice text={data.message} />
    {data.availability === "available" && !data.audits.length && <Notice text="此来源未找到已保存的审计；不证明历史从未变更。" />}
    {data.audits.map(a => <article key={a.id} className="min-w-0 space-y-2 rounded-xl bg-gray-50 p-3 text-xs leading-5">
      <h4 className="break-all font-semibold">{a.eventType} · 审计 {a.id}{a.skuId ? ` · SKU ${a.skuId}` : ""}</h4>
      <p>操作者 ID：{a.operatorId ?? "未知，待核对"}{a.supplierId ? ` · 当时商家 ${a.supplierId}` : " · 历史商家未冻结，不按当前归属推定"}</p>
      <p>{a.observedAtMs !== null ? new Date(a.observedAtMs).toLocaleString() : a.legacyTime ? `历史时间 ${a.legacyTime}（时区待核对）` : "时间待核对"}</p>
      {a.requestId && <p className="break-all">请求：{a.requestId}</p>}
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2"><div className="min-w-0"><p className="font-semibold">变更前</p><pre className="whitespace-pre-wrap break-all font-sans">{JSON.stringify(a.before, null, 2)}</pre></div><div className="min-w-0"><p className="font-semibold">变更后</p><pre className="whitespace-pre-wrap break-all font-sans">{JSON.stringify(a.after, null, 2)}</pre></div></div>
      {a.note && <p className="break-words">说明：{a.note}</p>}
    </article>)}
  </div>;
}
function HistoryQuery({ productKey, source }: { productKey: string; source: D17HistorySource }) {
  const identity = trpc.auth.me.useQuery(undefined, options);
  const [beforeId, setBeforeId] = useState<string>();
  const query = trpc.mibanD17Archive.history.useQuery({ storefront: "miban-limited", productKey, source, beforeId, limit: 20 }, { ...options, enabled: identity.isSuccess && !identity.isFetching && identity.data?.role === "super_admin" });
  if (identity.error || identity.data?.role !== "super_admin" && identity.isSuccess) return <Notice error text="请使用本人内部授权账号读取。" />;
  if (identity.isFetching || !identity.data || query.isFetching) return <Notice text="正在核验当前身份及审计范围…" />;
  if (query.error) return <Notice error text={`读取失败，未展示旧数据：${query.error.message}`} />;
  if (!query.data || query.data.actorId !== String(identity.data.id)) return <Notice text="审计资料待读取。" />;
  return <><D17HistoryDetails data={query.data} /><div className="flex gap-2"><button type="button" className={button} onClick={() => { setBeforeId(undefined); void query.refetch(); }}>重新读取最新记录</button>{query.data.nextBeforeId && <button type="button" className={button} onClick={() => setBeforeId(query.data!.nextBeforeId!)}>更早记录</button>}</div></>;
}
export function D17ProductHistory({ productKey }: { productKey: string }) {
  const [open, setOpen] = useState(false), [source, setSource] = useState<D17HistorySource>("basics");
  return <section aria-label="内部商品审计" className="min-w-0 space-y-3 rounded-xl border border-orange-100 bg-white p-3">
    <button type="button" aria-expanded={open} className={`${button} flex items-center gap-2`} onClick={() => setOpen(v => !v)}><History className="h-4 w-4" />{open ? "收起" : "读取"}商品变更历史（内部只读）</button>
    {open && <><label className="block text-xs leading-6">审计来源<select aria-label="审计来源" className="block min-h-11 w-full rounded-xl border bg-white px-3" value={source} onChange={e => setSource(e.target.value as D17HistorySource)}><option value="basics">商品前后资料</option><option value="listing">上下架</option><option value="inventory">库存审计（当时商家）</option><option value="movement">库存原始流水</option></select></label><HistoryQuery key={`${productKey}:${source}`} productKey={productKey} source={source} /></>}
  </section>;
}
export function D17OrderArchiveDetails({ data }: { data: D17OrderArchive }) {
  return <section aria-label="成交资料归档" className="min-w-0 space-y-3 text-xs leading-5"><h4 className="font-semibold">成交时商品资料（只读）</h4><Notice text={data.message} />
    {!data.lines.length && <Notice text="未找到限时商品冻结资料，待核对；不读取当前商品补齐。" />}
    {data.lines.map((l, index) => <article key={`${l.productKey}:${l.skuId}:${index}`} className="min-w-0 space-y-1 rounded-xl bg-gray-50 p-3">
      <p className="break-words font-semibold">{l.name ?? "名称待核对"} · {l.skuName ?? "规格待核对"}</p><p>成交资料版本：{l.productBasicsVersion ?? "待核对"} · {l.state === "pending" ? "部分资料待核对" : "已冻结"}</p>
      <p className="break-words">数量 {l.quantity ?? "待核对"} · 每份 {l.quantityPerOrder ?? "待核对"}{l.unitLabel ?? ""} · {l.netContentText ?? "净含量待核对"}</p>
      <p>人民币成交报价：单价 {l.unitPriceCny ?? "待核对"}，行总额 {l.lineTotalCny ?? "待核对"}（非实扣）</p>
      {l.information && Object.entries(l.information).map(([k, v]) => <p key={k} className="break-words">{PRODUCT_BASIC_INFORMATION_LABELS[k as keyof typeof PRODUCT_BASIC_INFORMATION_LABELS] ?? k}：{v}</p>)}
      <p className="break-words">配送冻结说明：{l.shipping?.text ?? "待核对"}</p>
      {l.templateEvidence && <details><summary className="min-h-11 cursor-pointer py-2">模板 / 素材引用摘要（无图片）</summary><p className="break-all">模板 SHA256：{l.templateEvidence.templateDigest}</p><p className="break-all">素材引用 SHA256：{l.templateEvidence.materialReferencesDigest}</p></details>}
      {l.limitations.map(note => <Notice key={note} text={note} />)}
    </article>)}
  </section>;
}
function OrderQuery({ orderId }: { orderId: string }) {
  const identity = trpc.auth.me.useQuery(undefined, options);
  const query = trpc.mibanD17Archive.orderArchive.useQuery({ orderId }, { ...options, enabled: identity.isSuccess && !identity.isFetching && !!identity.data });
  if (identity.error) return <Notice error text="本人身份读取失败，未展示成交资料。" />;
  if (identity.isFetching || !identity.data || query.isFetching) return <Notice text="正在核验本人订单成交范围…" />;
  if (query.error) return <Notice error text={`读取失败，未展示旧资料：${query.error.message}`} />;
  if (!query.data || query.data.actorId !== String(identity.data.id) || query.data.orderId !== orderId) return <Notice text="成交资料待核对。" />;
  return <D17OrderArchiveDetails data={query.data} />;
}
export function D17OrderArchive({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  return <div className="min-w-0 space-y-2"><button type="button" className={button} aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? "收起" : "读取"}本人 / 内部订单成交资料</button>{open && <OrderQuery key={orderId} orderId={orderId} />}</div>;
}

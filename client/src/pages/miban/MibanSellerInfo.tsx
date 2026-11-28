import { trpc } from "@/lib/trpc";
import type { MibanSellerDTO } from "@shared/miban-merchant";
import { Link } from "wouter";
import { MibanD06PublicDisclosure } from "./miban-architecture-d06-panel";

export const mibanMerchantApi = trpc.mibanMerchant;
export function MibanSellerDetails({ seller, className = "" }: { seller: MibanSellerDTO; className?: string }) {
  const snapshot = seller.source === "order_snapshot";
  return <section aria-label="销售商家" data-testid="miban-seller-info" className={`min-w-0 break-words text-[12px] leading-6 ${className}`}>
    <p><span className="font-semibold">销售商家：</span>{seller.legalName || "销售商家待确认"}</p>
    <p className="text-gray-500">{seller.message}</p>
    {seller.legalName && <>
      {seller.businessAddress && <p><span className="font-semibold">经营地址：</span>{seller.businessAddress}</p>}
      <p><span className="font-semibold">资料状态：</span>{snapshot && seller.status === "verified" ? "下单时已核验（订单快照，不代表当前资质）" : seller.status === "verified" ? "管理员已核验" : seller.status === "expired" ? "资质尚未生效或已过期" : "尚未有效核验"}</p>
      {seller.qualifications.map((item, index) => <p key={`${item.name}-${index}`}><span className="font-semibold">适用资质：</span>{item.name}（{item.validFrom} 至 {item.validUntil}）</p>)}
      {seller.aftersalesContact && <>
        <p><span className="font-semibold">商家售后：</span>{seller.aftersalesContact.name} · {seller.aftersalesContact.phone}{seller.aftersalesContact.email ? ` · ${seller.aftersalesContact.email}` : ""}</p>
        <p><span className="font-semibold">服务时间：</span>{seller.aftersalesContact.serviceHours}</p>
      </>}
    </>}
  </section>;
}
function ProductSeller({ productKey, className }: { productKey: string; className?: string }) {
  const query = mibanMerchantApi.productSeller.useQuery({ productKey }, { retry: false, refetchOnWindowFocus: true });
  if (query.error) return <p role="alert" className={`text-[12px] leading-6 ${className ?? ""}`}>销售商家资料暂不可用，请刷新或联系米伴处理。</p>;
  if (!query.data || query.isFetching) return <p role="status" className={`text-[12px] leading-6 ${className ?? ""}`}>正在确认销售商家资料…</p>;
  return <>
    <MibanSellerDetails seller={query.data} className={className} />
    {query.data.supplierId !== null && <MibanD06PublicDisclosure supplierId={String(query.data.supplierId)} />}
    <Link href="/p/proj_hzxm2t/rules" className="inline-flex min-h-11 items-center text-xs text-orange-700 underline">公开平台规则、下载、意见与历史版本</Link>
  </>;
}
function OrderSeller({ orderId, className }: { orderId: number; className?: string }) {
  const query = mibanMerchantApi.orderSeller.useQuery({ orderId }, { retry: false, refetchOnWindowFocus: true });
  if (query.error) return <p role="alert" className={`text-[12px] leading-6 ${className ?? ""}`}>订单销售商家读取失败，请使用本人授权账户或联系米伴处理。</p>;
  if (!query.data || query.isFetching) return <p role="status" className={`text-[12px] leading-6 ${className ?? ""}`}>正在读取订单销售商家快照…</p>;
  return <MibanSellerDetails seller={query.data} className={className} />;
}
/** Separate children avoid unconditional public queries when rendering a protected order seller. */
export default function MibanSellerInfo(props: ({ productKey: string; orderId?: never } | { orderId: number; productKey?: never }) & { className?: string }) {
  if (!mibanMerchantApi) return <p role="alert" className={`text-[12px] leading-6 ${props.className ?? ""}`}>销售商家资料接口尚未就绪，请联系米伴处理。</p>;
  return props.orderId !== undefined ? <OrderSeller orderId={props.orderId} className={props.className} /> : <ProductSeller productKey={props.productKey} className={props.className} />;
}
export { MibanSellerInfo };

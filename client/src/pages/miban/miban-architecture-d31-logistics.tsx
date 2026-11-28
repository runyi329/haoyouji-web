import { useState } from "react";
import { Truck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import type { MibanD31AftersaleLogisticsInput } from "@shared/miban-architecture-d31";

type Props = MibanD31AftersaleLogisticsInput & { actorId: number | string; ready: boolean };
/** Parent is identity keyed; this child additionally keys direction/case/supplier to prevent late data bleed. */
export function MibanD31AftersaleLogistics(props: Props) {
  if (!props.ready) return null;
  return <CaseLogistics key={`${props.actorId}:${props.supplierId ?? "buyer"}:${props.orderId}:${props.caseId}:${props.direction}`} {...props} />;
}
function CaseLogistics({ orderId, caseId, direction, supplierId }: Props) {
  const [open, setOpen] = useState(false);
  const query = trpc.mibanAftersaleItems.logistics.useQuery(
    { orderId, caseId, direction, ...(supplierId === undefined ? {} : { supplierId }) },
    { enabled: open, retry: false, staleTime: 0, gcTime: 0, refetchOnMount: "always", refetchOnWindowFocus: false, refetchOnReconnect: false },
  );
  const title = direction === "return" ? "返件查件" : "独立补发查件";
  // Hide cached private data on every refresh/error; never show a previous identity's timeline.
  const response = open && !query.error && !query.isFetching && query.isFetchedAfterMount ? query.data : undefined;
  const details = response?.logistics;
  const retryAt = details?.canRetryAt ? Date.parse(details.canRetryAt) : NaN;
  const blocked = Number.isFinite(retryAt) && retryAt > Date.now();
  return <section aria-label={title} className="min-w-0 space-y-2 rounded-xl bg-gray-50 p-3 text-xs">
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-orange-700 focus-visible:ring-2 focus-visible:ring-orange-400"><Truck className="h-4 w-4" aria-hidden="true" />{open ? `收起${title}` : title}</button>
    {open && <>
      <p className="leading-5 text-gray-500">仅查询当前案件已登记运单，每个运单由服务端30分钟缓存限频。承运商签收不代表实物验收、买家确认收货、退款到账或售后终局。</p>
      {query.error ? <p role="alert" className="break-words text-red-700">查件失败：{query.error.message}；不能当作已签收或处理完成。</p> : !details ? <p role="status" className="text-gray-500">核对当前案件权限及运单…</p> : <>
        <p className="break-all">{details.trackingCompany} {details.trackingNo}</p>
        <p>{details.stateLabel}{details.stale ? "（保留缓存，待更新）" : ""}</p>
        {details.message && <p role="status" className="break-words text-orange-700">{details.message}</p>}
        {details.updatedAt && <p className="text-gray-500">物流更新时间：{new Date(details.updatedAt).toLocaleString("zh-CN")}</p>}
        {details.records.length ? <ol aria-label={`${title}时间线`} className="space-y-2">{details.records.map((record, index) => <li key={`${record.time}:${index}`} className="break-words border-l-2 border-orange-100 pl-2"><p>{record.context}</p><p className="text-gray-500">{record.time}</p></li>)}</ol> : <p className="text-gray-500">暂无可核验轨迹，请联系商家核对。</p>}
        {blocked && <p className="text-gray-500">下次服务端查询窗口：{new Date(retryAt).toLocaleString("zh-CN")}，现在重新打开仅核验权限并读取缓存。</p>}
      </>}
      <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()} className="min-h-11 rounded-lg border border-orange-200 px-3 text-orange-700 disabled:opacity-40">重新核对案件 / 读取缓存</button>
    </>}
  </section>;
}

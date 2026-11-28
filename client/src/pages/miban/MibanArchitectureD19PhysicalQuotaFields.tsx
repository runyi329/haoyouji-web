import { useState } from "react";
import { D19_PHYSICAL_QUOTA_NOTICE, type D19PhysicalQuota, type D19PhysicalQuotaReview } from "@shared/miban-architecture-d19-physical-quota";

const inputClass = "mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[16px] text-gray-800 focus:border-orange-400";
/** Internal SKU editor only. The server, not this visual control, authorizes and stamps reviews. */
export function MibanArchitectureD19PhysicalQuotaFields({ skuId, quota, onChange, canReview, review, onReview }: {
  skuId: string; quota?: D19PhysicalQuota; onChange: (value: D19PhysicalQuota | undefined) => void;
  canReview: boolean; review?: D19PhysicalQuotaReview; onReview: (value: D19PhysicalQuotaReview | undefined) => void;
}) {
  const [reference, setReference] = useState(review?.reference ?? "");
  const current: D19PhysicalQuota = quota ?? { mode: "independent_packaging", allocationKey: "", sourceReference: "", sourceConfirmed: false };
  function change(patch: Partial<D19PhysicalQuota>) {
    onReview(undefined);
    onChange({ ...current, ...patch });
  }
  return <section aria-label={`SKU ${skuId}实物额度`} className="mt-3 min-w-0 space-y-3 rounded-xl border border-orange-100 bg-orange-50/40 p-3">
    <p className="text-[12px] font-semibold text-gray-700">实物额度声明与核对</p>
    <p className="break-words text-[11px] leading-5 text-gray-500">{D19_PHYSICAL_QUOTA_NOTICE}</p>
    <label className="block text-[12px] text-gray-600">库存模式<select aria-label={`${skuId}库存模式`} className={inputClass} value={current.mode} onChange={event => { const mode = event.target.value; if (mode === "independent_packaging" || mode === "non_overlapping_allocation") change({ mode }); }}>
      <option value="independent_packaging">独立包装实物</option><option value="non_overlapping_allocation">互不重叠可卖额度</option><option value="shared_components" disabled>共用组成库存（未启用）</option>
    </select></label>
    <label className="block text-[12px] text-gray-600">独立额度标识（每SKU不同）<input className={inputClass} aria-label={`${skuId}独立额度标识`} value={current.allocationKey} maxLength={100} placeholder="例如：warehouse-list-20261128-sku-a" onChange={event => change({ allocationKey: event.target.value })} /></label>
    <label className="block text-[12px] text-gray-600">来源、负责人及核对资料引用<input className={inputClass} aria-label={`${skuId}额度来源`} value={current.sourceReference} maxLength={500} placeholder="填写真实盘点/独立分配资料引用，不填虚构证据" onChange={event => change({ sourceReference: event.target.value })} /></label>
    <label className="flex min-h-11 items-start gap-2 text-[12px] leading-5 text-gray-600"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-orange-500" checked={current.sourceConfirmed} onChange={event => change({ sourceConfirmed: event.target.checked })} /><span>本人已取得并确认上述来源资料，本SKU实物或渠道额度不与其他SKU/渠道重复承诺。此声明不是系统盘点证明。</span></label>
    <p role="status" className="break-words text-[11px] leading-5 text-gray-500">{quota?.platformConfirmation ? `已留存平台核对：${quota.platformConfirmation.reference}；来源变更保存后须重新核对。` : "平台尚未核对；保存资料不会自动上架。"}</p>
    {canReview && <div className="space-y-2 border-t border-orange-100 pt-3"><label className="block text-[12px] text-gray-600">平台人工核对依据<input className={inputClass} aria-label={`${skuId}平台核对依据`} value={reference} maxLength={500} placeholder="填写实际核对记录引用，不代表自动查证" onChange={event => { setReference(event.target.value); if (review) onReview({ skuId, reference: event.target.value }); }} /></label>
      <label className="flex min-h-11 items-start gap-2 text-[12px] leading-5 text-gray-600"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-orange-500" checked={!!review} onChange={event => onReview(event.target.checked ? { skuId, reference } : undefined)} /><span>本人作为平台处理人已核对来源、独立包装/不重叠额度和资料，随本次保存留证。不确认共用组成库存。</span></label>
    </div>}
  </section>;
}

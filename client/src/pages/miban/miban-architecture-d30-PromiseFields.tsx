import { D30_UNKNOWN_PROMISE, type D30DispatchPromise } from "@shared/miban-architecture-d30";
const inputClass = "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-base text-gray-800";
export default function D30PromiseFields({ value, onChange }: { value?: D30DispatchPromise; onChange: (value: D30DispatchPromise) => void }) {
  const terms = value ?? D30_UNKNOWN_PROMISE;
  return <section className="mt-3 min-w-0 space-y-3 border-t border-gray-100 pt-3" aria-label="对外发货承诺">
    <h4 className="text-sm font-semibold">对外发货承诺 · 随商品资料版本冻结</h4>
    <p className="text-xs leading-5 text-gray-500">无承诺保持未知，不从运营小时提醒推定。此处承诺发出，不承诺送达；填单不等于揽收或交付。节假日不自动豁免，预售等特殊经营规则需另经 D06 公示核对。</p>
    {(["ordinary", "subscription"] as const).map(kind => {
      const promise = terms[kind];
      return <div key={kind} className="min-w-0 rounded-xl bg-gray-50 p-3">
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={promise !== null} onChange={e => onChange({ ...terms, [kind]: e.target.checked ? kind === "ordinary" ? { afterPaymentHours: 48, basis: "carrier_collected" } : { calendarDaysAfterScheduledDate: 0, basis: "carrier_collected" } : null })} />{kind === "ordinary" ? "明确普通一次购买发货承诺" : "明确订阅每期发货承诺"}</label>
        {promise && <div className="space-y-2">
          <label className="block text-xs">{kind === "ordinary" ? "付款成交后多少小时内（连续自然小时）" : "本期计划日期后多少自然日（北京时间当日23:59:59.999）"}<input type="number" min={kind === "ordinary" ? 1 : 0} max={kind === "ordinary" ? 8760 : 366} className={inputClass} value={kind === "ordinary" ? terms.ordinary!.afterPaymentHours : terms.subscription!.calendarDaysAfterScheduledDate} onChange={e => onChange({ ...terms, [kind]: { ...promise, [kind === "ordinary" ? "afterPaymentHours" : "calendarDaysAfterScheduledDate"]: Number(e.target.value) } })} /></label>
          <label className="block text-xs">判定依据<select className={inputClass} value={promise.basis} onChange={e => { const basis = e.target.value; if (basis === "tracking_entered" || basis === "carrier_collected") onChange({ ...terms, [kind]: { ...promise, basis } }); }}><option value="carrier_collected">本运单揽收证据（人工核查留证）</option><option value="tracking_entered">仅完成填单（不是交付）</option></select></label>
        </div>}
      </div>;
    })}
    <label className="block text-xs text-gray-600">已审批并公示的规则版本引用（依 D06；待核对可留空）<input maxLength={2000} className={inputClass} value={terms.publicRuleVersionRef ?? ""} onChange={e => onChange({ ...terms, publicRuleVersionRef: e.target.value.trim() || null })} /></label>
  </section>;
}

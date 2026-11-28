import { D27_CAPABILITY_NOTICE, D27_LOGISTICS_CARRIERS, getD27ShipmentCapability } from "@shared/miban-architecture-d27-logistics";
export function D27LogisticsCapability({ company, trackingNo }: { company?: string; trackingNo?: string }) {
  const result = company !== undefined && trackingNo !== undefined ? getD27ShipmentCapability(company, trackingNo) : null;
  return <section aria-label="站内查件能力范围" className="min-w-0 rounded-lg border border-orange-100 bg-orange-50 p-3 text-xs leading-5 text-orange-800 [overflow-wrap:anywhere]">
    <p>{D27_CAPABILITY_NOTICE}</p>
    <p className="mt-1">{D27_LOGISTICS_CARRIERS.map(c => c.name).join("、")}。</p>
    {result && <p className="mt-1 font-medium">{result.message}</p>}
    <p className="mt-1">人工网页查询或联系商家仍可使用；物流轨迹不替代本人确认收货。</p>
  </section>;
}

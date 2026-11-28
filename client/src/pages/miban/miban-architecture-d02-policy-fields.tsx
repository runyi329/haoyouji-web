import { d02FundingPolicySchema, type D02FundingPolicy } from "@shared/miban-architecture-d02-policy";
import { phase2InputClass } from "./mibanPhase2State";

export type D02PolicyDraft = {
  contractType: string; contractCheckedAtMs: string; signedEvidenceReference: string;
  supplierAcceptanceEvidenceReference: string; supplierResponsibleId: string; platformSupervisorId: string;
  responsibilityEvidenceReference: string; freightResponsibility: string; commissionDifferenceResponsibility: string;
  recoveryResponsibility: string; buyerFeedbackHours: string;
};
export const d02PolicyDraft = (p?: D02FundingPolicy): D02PolicyDraft => ({
  contractType: p?.contractType ?? "", contractCheckedAtMs: p ? String(p.contractCheckedAtMs) : "",
  signedEvidenceReference: p?.signedEvidenceReference ?? "", supplierAcceptanceEvidenceReference: p?.supplierAcceptanceEvidenceReference ?? "",
  supplierResponsibleId: p?.supplierResponsibleId ?? "", platformSupervisorId: p?.platformSupervisorId ?? "",
  responsibilityEvidenceReference: p?.responsibilityEvidenceReference ?? "", freightResponsibility: p?.freightResponsibility ?? "",
  commissionDifferenceResponsibility: p?.commissionDifferenceResponsibility ?? "", recoveryResponsibility: p?.recoveryResponsibility ?? "",
  buyerFeedbackHours: p ? String(p.buyerFeedbackHours) : "",
});
export const d02ParsePolicyDraft = (d: D02PolicyDraft) => d02FundingPolicySchema.safeParse({ ...d,
  contractCheckedAtMs: /^\d+$/.test(d.contractCheckedAtMs) ? Number(d.contractCheckedAtMs) : Number.NaN,
  buyerFeedbackHours: /^\d+$/.test(d.buyerFeedbackHours) ? Number(d.buyerFeedbackHours) : Number.NaN,
});
export function D02PolicyFields({ value, onChange }: { value: D02PolicyDraft; onChange: (next: D02PolicyDraft) => void }) {
  const set = (key: keyof D02PolicyDraft, text: string) => onChange({ ...value, [key]: text });
  const referenceFields: [keyof D02PolicyDraft, string, number][] = [
    ["signedEvidenceReference", "签署合同真实证据引用", 160], ["supplierAcceptanceEvidenceReference", "商家明确同意证据引用", 160],
    ["supplierResponsibleId", "当前商家资金负责人用户ID", 10], ["platformSupervisorId", "当前平台督办人用户ID", 10],
    ["responsibilityEvidenceReference", "运费、佣金差额与待扣回责任留证引用", 160], ["buyerFeedbackHours", "买家反馈间隔（小时，非退款截止）", 3],
  ];
  return <section className="space-y-3 rounded-xl border border-orange-100 p-3 text-xs leading-6" aria-label="优惠资金政策核对">
    <p>核对后的实收结算不另补差额。额外补贴只保存待核对资料，不增加应付；共同承担比例未实现。政策仅冻结未来订单，不覆盖历史规则。</p>
    <label className="block">核对合同类型<select className={phase2InputClass} aria-label="核对合同类型" value={value.contractType} onChange={e => set("contractType", e.target.value)}>
      <option value="">请按实际合同选择</option><option value="net_received_no_topup">优惠后实收减费用，不另补差额</option><option value="extra_subsidy_pending_review">另有补贴约定，仅待人工核对</option>
    </select></label>
    <label className="block">实际核对时间<input type="datetime-local" className={phase2InputClass} aria-label="实际合同核对时间" value={value.contractCheckedAtMs ? localInput(value.contractCheckedAtMs) : ""} onChange={e => set("contractCheckedAtMs", e.target.value ? String(new Date(e.target.value).getTime()) : "")} /></label>
    {referenceFields.map(([key, title, maxLength]) => <label className="block" key={key}>{title}<input className={phase2InputClass} aria-label={title} maxLength={maxLength} value={value[key]} onChange={e => set(key, e.target.value)} /></label>)}
    {([ ["freightResponsibility", "运费责任"], ["commissionDifferenceResponsibility", "已付佣金差额责任"], ["recoveryResponsibility", "外付后待扣回责任"] ] as const).map(([key, title]) => <label className="block" key={key}>{title}<select className={phase2InputClass} aria-label={title} value={value[key]} onChange={e => set(key, e.target.value)}>
      <option value="">按核对责任政策选择</option><option value="supplier">商家负责</option><option value="platform_approved_contract">已留证批准合同约定平台负责（非自动支付）</option><option value="pending_review">责任待核对</option>
    </select></label>)}
    <p>责任人ID需服务端在同事务内核验当前权限。引用为内部资料编号，不是系统已验证法律效力。受限退款仍走D05人工问题工单，不自动付运费、补钱或追回第三方。</p>
  </section>;
}
function localInput(ms: string): string {
  const n = Number(ms); if (!Number.isSafeInteger(n)) return "";
  const d = new Date(n); if (Number.isNaN(d.getTime())) return "";
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

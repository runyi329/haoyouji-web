import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[<>\u0000-\u001f]/.test(v), "不得含 HTML 或控制字符");
// Existing user/supplier identifiers are INTs; the new policy/API preserves them as strings.
export const d02ResponsibleIdSchema = z.string().regex(/^[1-9]\d{0,9}$/).refine(v => BigInt(v) <= BigInt("2147483647"), "责任人编号无效");
export const d02FundingPolicySchema = z.object({
  contractType: z.enum(["net_received_no_topup", "extra_subsidy_pending_review"]),
  contractCheckedAtMs: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  signedEvidenceReference: text(160),
  supplierAcceptanceEvidenceReference: text(160),
  supplierResponsibleId: d02ResponsibleIdSchema,
  platformSupervisorId: d02ResponsibleIdSchema,
  responsibilityEvidenceReference: text(160),
  freightResponsibility: z.enum(["supplier", "platform_approved_contract", "pending_review"]),
  commissionDifferenceResponsibility: z.enum(["supplier", "platform_approved_contract", "pending_review"]),
  recoveryResponsibility: z.enum(["supplier", "platform_approved_contract", "pending_review"]),
  buyerFeedbackHours: z.number().int().min(1).max(720),
}).strict().refine(v => v.supplierResponsibleId !== v.platformSupervisorId, "商家资金负责人与平台督办人必须不同");
export type D02FundingPolicy = z.infer<typeof d02FundingPolicySchema>;
export type D02PolicyCarrier = { fundingPolicy?: D02FundingPolicy; discountBearer?: string } | null | undefined;
export const D02_BENEFIT_FUNDING_NOTICE = "按成交时经核对的商家合同展示承担类型；首发仅按优惠后实收结算，不另补差额。额外补贴待人工核对，不承诺平台已补足。";
export const D02_BENEFIT_FUNDING_SHORT = "优惠承担按经核对合同 · 未核定补贴待核对";

export function d02FundingPolicyReviewReasons(rule: D02PolicyCarrier): string[] {
  if (!rule?.fundingPolicy) return ["优惠资金政策未核对，不能推定平台补足差额"];
  const parsed = d02FundingPolicySchema.safeParse(rule.fundingPolicy);
  if (!parsed.success) return ["优惠资金政策或责任留证无效，待核对"];
  const reasons: string[] = [];
  if (parsed.data.contractType === "extra_subsidy_pending_review") reasons.push("额外补贴合同待人工核对；不增加补贴应付，不自动补钱");
  if (rule.discountBearer === "shared") reasons.push("共同承担比例未核定，不能按枚举推定补贴分配");
  return reasons;
}
export function d02FundingPolicyLabel(rule: D02PolicyCarrier): string {
  const p = rule?.fundingPolicy;
  if (!p || !d02FundingPolicySchema.safeParse(p).success) return "合同类型待核对（未证明平台补差）";
  if (p.contractType !== "net_received_no_topup" || rule?.discountBearer === "shared") return "额外补贴／共同承担待核对（未形成额外应付）";
  return "已核对合同：优惠后实收减合同费用结算，不另补差额";
}
export const D02_RESPONSIBILITY_LABELS = { supplier: "商家依核对政策负责", platform_approved_contract: "平台依已留证批准合同负责（非自动赔付）", pending_review: "待人工核定，不推定任何方已出资" } as const;
export function d02FundingProblemText(kind: "restricted_commission_refund" | "freight_responsibility" | "external_payment_recovery"): string {
  return ({ restricted_commission_refund: "佣金已结或状态未知，退款仍受资金证据保护。请通过问题工单核对责任并向买家反馈，不得绕过退款保护。", freight_responsibility: "请通过问题工单核对运费责任及证据；未批准金额不自动支付。", external_payment_recovery: "外付后退款待扣回仅建立人工跟进；通过问题工单留证与反馈，不自动追回第三方资金。" })[kind];
}

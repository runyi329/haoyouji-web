import { z } from "zod";
import { d02ResponsibleIdSchema } from "./miban-architecture-d02-policy";
const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[<>\u0000-\u001f]/.test(v), "不得含HTML或控制字符");
export const d02FundingFeedbackSchema = z.object({
  problemId: z.string().uuid(), requestId: z.string().uuid(), expectedVersion: z.number().int().positive(),
  kind: z.enum(["restricted_commission_refund", "freight_responsibility", "external_payment_recovery"]),
  supplierId: d02ResponsibleIdSchema.nullable(), supplierResponsibleId: d02ResponsibleIdSchema.nullable(),
  platformSupervisorId: d02ResponsibleIdSchema, nextFeedbackAtMs: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  responsibility: z.enum(["supplier", "platform_approved_contract", "pending_review"]),
  policyReference: text(160), evidenceReference: text(160), buyerFeedback: text(700),
}).strict().superRefine((v, ctx) => {
  if ((v.supplierId === null) !== (v.supplierResponsibleId === null)) ctx.addIssue({ code: "custom", message: "商家与商家负责人须同时明确或同时未知" });
  if (v.supplierResponsibleId === v.platformSupervisorId) ctx.addIssue({ code: "custom", message: "商家负责人与平台督办人必须不同" });
  if (v.supplierId === null && v.responsibility === "supplier") ctx.addIssue({ code: "custom", message: "归属未知时不能指定任意商家承担" });
});
export type D02FundingFeedback = z.infer<typeof d02FundingFeedbackSchema>;
export const D02_FUNDING_KINDS = { restricted_commission_refund: "受限佣金退款", freight_responsibility: "运费责任", external_payment_recovery: "外付后待扣回" } as const;
/** Structured original input lives in the D05 event input/response. Never writes a second case or financial ledger. */
export function d02FeedbackReply(input: D02FundingFeedback): string {
  return ["【D02资金受限人工跟进；不执行退款或扣回】", `事项：${D02_FUNDING_KINDS[input.kind]}`,
    `商家：${input.supplierId ?? "归属待核对，仅平台受理"}；商家资金负责人：${input.supplierResponsibleId ?? "待核对"}；平台督办人：${input.platformSupervisorId}`,
    `下一反馈epoch毫秒：${input.nextFeedbackAtMs}；责任政策：${input.responsibility}；政策引用：${input.policyReference}；真实证据引用：${input.evidenceReference}`,
    `买家反馈：${input.buyerFeedback}`, "资金、佣金、运费及追偿待真实证据与批准政策核对；人工反馈不是到账、退款终局或自动支付授权。"].join("\n");
}

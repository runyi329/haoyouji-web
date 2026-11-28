import { z } from "zod";

const id = z.string().regex(/^[1-9]\d{0,19}$/, "订单ID须为正整数字符串");
const requestId = z.string().uuid();
export const d05SubmitSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("order"), orderId: id, requestId, description: z.string().trim().min(1).max(2000) }).strict(),
  z.object({ scope: z.literal("report"), requestId, subject: z.string().trim().min(1).max(200), description: z.string().trim().min(1).max(2000) }).strict(),
]);
export const d05ListSchema = z.object({ cursor: z.string().uuid().optional(), limit: z.number().int().min(1).max(50).default(20) }).strict();
export const d05DetailSchema = z.object({ problemId: z.string().uuid() }).strict();
export const d05IndexSchema = z.object({ source: z.enum(["items", "current", "legacy"]), cursor: id.optional(), limit: z.number().int().min(1).max(50).default(20) }).strict();
export const d05CommandSchema = z.object({ problemId: z.string().uuid(), requestId, expectedVersion: z.number().int().positive(), action: z.enum(["reply", "resolve"]), reply: z.string().trim().min(1).max(2000), policyReference: z.string().trim().min(1).max(200).optional(), timelinessReason: z.string().trim().min(1).max(1000).optional() }).strict().superRefine((v, ctx) => {
  if (v.action === "resolve" && (!v.policyReference || !v.timelinessReason)) ctx.addIssue({ code: "custom", message: "人工判定须记录实际规则引用与时限/缺证判断说明" });
});
export const D05_INTAKE_VERSION = "d05-nonfinancial-intake-v1";
export const D05_REMEDY_NOTICE = "24小时拍照是额外坏果包赔的举证提示，不是一律拒绝质量救济或投诉的截止。适用品类规则、实际签收证据及合理时限由平台人工核对；自动确认收货不等于实际签收。提交问题不执行退款、库存或签收操作。后续政策须按公开版本和生效范围适用，不追溯覆盖旧订单。";
export type D05Submit = z.infer<typeof d05SubmitSchema>;
export type D05Command = z.infer<typeof d05CommandSchema>;
export type D05Problem = { id: string; buyerId: number; scope: "order" | "report"; orderId: string | null; orderNo: string | null; subject: string | null; description: string; route: "platform"; status: "open" | "responded" | "resolved"; version: number; intakeVersion: string; reply: string | null; policyReference: string | null; timelinessReason: string | null; createdAtMs: number; updatedAtMs: number };
export type D05CaseIndex = { id: string; source: "items" | "current" | "legacy"; orderId: string; orderNo: string; status: string; createdAtMs: number | null; historicalTime: string | null; href: string; readOnly: true };

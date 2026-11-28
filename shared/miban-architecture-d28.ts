import { z } from "zod";
import type { MibanShipmentCacheOnly } from "./miban-operations-health";

export const d28Id = z.string().regex(/^[1-9]\d{0,19}$/);
export const d28ScopeSchema = z.object({ supplierId: d28Id.optional() }).strict();
export const d28PageSchema = d28ScopeSchema.extend({ afterOrderId: z.string().regex(/^(?:0|[1-9]\d{0,19})$/).default("0"), limit: z.number().int().min(1).max(50).default(20) }).strict();
export const d28ActionSchema = d28ScopeSchema.extend({
  orderId: d28Id, taskId: z.string().regex(/^d28:[1-9]\d{0,19}:[a-f0-9]{64}$/),
  expectedVersion: z.number().int().positive(), requestId: z.string().uuid(),
  action: z.enum(["claim", "check", "escalate", "close"]), note: z.string().trim().min(2).max(300).regex(/^[^\u0000-\u001f\u007f]*$/, "核查说明请使用普通文字"),
}).strict();
export type D28Action = z.infer<typeof d28ActionSchema>;
export const d28ResultSchema = d28ActionSchema.pick({ supplierId: true, orderId: true, taskId: true, requestId: true });
export type D28Observation = "transport_exception" | "normal" | "unknown" | "service_error" | "quota" | "authorization" | "needs_check";
export interface D28CacheEvidence {
  cache: MibanShipmentCacheOnly;
  queryCode: string | null;
  subscriptionCode: string | null;
  subscriptionStatus: "disabled" | "pending" | "active" | "shutdown" | "abort" | "error";
  callbackReceivedAt: number | null;
}
export interface D28Item {
  orderId: string; orderNo: string; supplierId: string | null; shipmentVersion: string;
  observation: D28Observation; carrierState: string | null; sourceAt: number | null;
  subscription: { status: string; attempts: number; nextAttemptAt: number; lastCode: string | null; callbackReceivedAt: number | null };
  task: { id: string; status: string; version: number; assigneeId: string | null; audience: string; checked: boolean } | null;
  history: Array<{ id: string; actorId: string; note: string; createdAt: number }>;
}
export const D28_LABELS: Record<D28Observation, string> = {
  transport_exception: "可信运输异常", normal: "已有正常运输记录", unknown: "物流未知，需人工查询",
  service_error: "查件服务错误（非运输异常）", quota: "物流服务额度或欠费待处理（非运输异常）",
  authorization: "物流服务授权待处理（非运输异常）", needs_check: "长期未收到本站回调，需核查（非运输异常）",
};

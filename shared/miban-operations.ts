import { z } from "zod";

const id = z.number().int().positive().max(2147483647);
const key = z.string().min(1).max(160);
const requestId = z.string().uuid().transform(value => value.toLowerCase());
const version = z.number().int().nonnegative().max(2147483646);
export const mibanTaskCategorySchema = z.enum(["shipping", "aftersale", "intervention", "unassigned", "refund_review", "logistics_exception", "notification_retry"]);
export type MibanTaskCategory = z.infer<typeof mibanTaskCategorySchema>;
export const mibanOperationsPageSchema = z.object({
  page: z.number().int().min(1).max(100000).default(1), pageSize: z.number().int().min(1).max(100).default(20),
  category: mibanTaskCategorySchema.optional(), status: z.enum(["open", "resolved"]).optional(), supplierId: id.optional(),
}).strict();
export const mibanOperationsMyPageSchema = mibanOperationsPageSchema.extend({ supplierId: id }).strict();
export const mibanOperationsDetailSchema = z.object({ taskId: key }).strict();
export const mibanOperationsMyDetailSchema = mibanOperationsDetailSchema.extend({ supplierId: id }).strict();
export const mibanOperationsCycleSchema = z.object({ limit: z.number().int().min(1).max(500).default(100) }).strict();
export const mibanOperationsAudienceSchema = z.object({ audience: z.enum(["platform", "supplier", "buyer"]), supplierId: id.optional() }).strict().refine(value => value.audience === "supplier" ? value.supplierId !== undefined : value.supplierId === undefined, "仅商家模式需要商家ID");
export const mibanOperationsNotificationsSchema = z.object({
  audience: z.enum(["platform", "supplier", "buyer"]), supplierId: id.optional(),
  page: z.number().int().min(1).max(100000).default(1), pageSize: z.number().int().min(1).max(100).default(20), unreadOnly: z.boolean().default(false),
}).strict().refine(value => value.audience === "supplier" ? value.supplierId !== undefined : value.supplierId === undefined, "仅商家模式需要商家ID");
export const mibanOperationsMarkReadSchema = z.object({ notificationId: key, audience: z.enum(["platform", "supplier", "buyer"]), supplierId: id.optional() }).strict().refine(value => value.audience === "supplier" ? value.supplierId !== undefined : value.supplierId === undefined, "仅商家模式需要商家ID");
export const mibanOperationsTakeSchema = z.object({ taskId: key, expectedVersion: version, requestId, note: z.string().trim().min(1).max(1000) }).strict();
const hours = z.number().int().min(1).max(87600).nullable();
export const mibanOperationsReminderSchema = z.object({ expectedVersion: version, requestId, shippingHours: hours, aftersaleHours: hours }).strict();
export const MIBAN_INTERNAL_REMINDER_DISCLAIMER = "平台内部提醒规则，不是法律时限，不会自动退款；未配置时不判定超时";
export type MibanOperationLink = { target: "admin_orders" | "admin_aftersale" | "supplier_orders" | "supplier_aftersale" | "buyer_orders"; orderId: number; caseId: number | null; supplierId: number | null };
export type MibanTaskDTO = {
  id: string; orderId: number; orderNo: string; supplierId: number | null; caseId: number | null;
  category: MibanTaskCategory; title: string; status: "open" | "resolved"; audience: "platform" | "supplier";
  assigneeId: number | null; version: number; createdAt: number; updatedAt: number;
  reminder: { configured: boolean; overdue: boolean; thresholdHours: number | null }; link: MibanOperationLink | null;
};
export type MibanTaskPageDTO = { items: MibanTaskDTO[]; page: number; pageSize: number; total: number };
export type MibanTaskDetailDTO = { task: MibanTaskDTO; audits: Array<{ actorId: number; note: string; createdAt: number }> };
export type MibanNotificationDTO = { id: string; orderId: number; orderNo: string; eventType: string; title: string; createdAt: number; readAt: number | null; delivery: "inbox_stored"; link: MibanOperationLink | null };
export type MibanNotificationPageDTO = { items: MibanNotificationDTO[]; page: number; pageSize: number; total: number };
export type MibanReminderRuleDTO = { version: number; shippingHours: number | null; aftersaleHours: number | null; disclaimer: string };
export type MibanOperationsCycleResult = { scanned: number; delivered: number; failed: number; skipped: number; nextCursor: number };
export const mibanOperationEventSchema = z.object({ orderId: id, actorId: z.number().int().min(0).max(2147483647), eventType: z.enum(["order_created", "order_updated", "aftersale_updated", "refund_updated", "maintenance"]), eventKey: key }).strict();
export type MibanOperationEvent = z.infer<typeof mibanOperationEventSchema>;

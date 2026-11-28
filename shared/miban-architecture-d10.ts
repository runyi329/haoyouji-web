import { z } from "zod";

export const d10IdSchema = z.string().regex(/^[1-9]\d{0,19}$/, "编号须为正整数字符串");
const epoch = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const d10ServiceScopeSchema = z.enum(["fulfillment", "aftersale", "settlement"]);
export type D10ServiceScope = z.infer<typeof d10ServiceScopeSchema>;
export const d10AssignmentSchema = z.object({
  orderId: d10IdSchema,
  responsibleUserId: d10IdSchema.nullable(),
  responsibleKind: z.enum(["supplier_member", "platform_coordinator"]),
  scopes: z.array(d10ServiceScopeSchema).min(1).max(3).refine(v => new Set(v).size === v.length),
  expiresAtMs: epoch,
  reason: z.string().trim().min(1).max(1000),
}).strict();
export const d10SaveSchema = z.object({
  supplierId: d10IdSchema,
  requestId: z.string().uuid(),
  expectedVersion: z.number().int().min(0).max(2147483646),
  reason: z.string().trim().min(1).max(1000),
  announcementReference: z.string().trim().min(1).max(1000),
  unshippedChecklist: z.string().trim().min(1).max(3000),
  aftersaleChecklist: z.string().trim().min(1).max(3000),
  reconciliationChecklist: z.string().trim().min(1).max(3000),
  assignments: z.array(d10AssignmentSchema).max(500).refine(v => new Set(v.map(a => a.orderId)).size === v.length, "每旧单仅一项委托"),
}).strict();
export type D10SaveInput = z.infer<typeof d10SaveSchema>;
export type D10Assignment = z.infer<typeof d10AssignmentSchema>;
export type D10ExitPlan = Omit<D10SaveInput, "requestId" | "expectedVersion"> & {
  status: "stopped_new_orders";
  version: number;
  stoppedAtMs: number;
  updatedAtMs: number;
  updatedBy: string;
};
export type D10PlanDTO = {
  supplierId: string;
  emergencyRevoked: boolean;
  acceptsNewOrders: boolean;
  version: number;
  plan: D10ExitPlan | null;
  handoverStatus: "not_started" | "pending_assignment" | "limited_assignments_recorded";
};
export const d10PlanInputSchema = z.object({ supplierId: d10IdSchema }).strict();

import { z } from "zod";
import type { D42ReadMetrics } from "./miban-architecture-d42-performance";
import type { AdminLogisticsHealth } from "./miban-logistics";

const page = z.number().int().min(1).max(10000).default(1);
export const mibanOperationsHealthInputSchema = z.object({
  qualificationWindowDays: z.number().int().min(0).max(365).default(30),
  notificationPage: page, qualificationPage: page, shipmentPage: page, refundPage: page,
  inventoryPage: page,
  pageSize: z.number().int().min(1).max(50).default(20),
}).strict();
export type MibanOperationsHealthInput = z.infer<typeof mibanOperationsHealthInputSchema>;
export type MibanHealthSection<T> = {
  state: "known" | "unknown" | "error";
  observedAt: number; sourceAt: number | null; source: string;
  reason: "source_missing" | "source_unreadable" | "not_connected" | "storage_unreadable" | null;
  data: T | null;
};
export type MibanHealthPage = { page: number; pageSize: number; total: string };
export type MibanNotificationHealth = MibanHealthPage & {
  pending: string; failed: string; due: string; exhausted: string; backlog: string;
  oldestBacklogAt: number | null;
  items: Array<{ orderId: string | null; attempts: number; errorCode: string; nextAttemptAt: number; createdAt: number }>;
};
export type MibanQualificationHealthState = "valid" | "expiring" | "expired" | "not_started" | "unverified" | "unknown" | "inactive" | "not_applicable";
export type MibanQualificationHealth = MibanHealthPage & {
  windowDays: number; dateBasis: "UTC_inclusive";
  items: Array<{
    supplierId: string; active: boolean; version: string | null; sourceAt: number | null;
    state: MibanQualificationHealthState;
    qualifications: Array<{ validFrom: string; validUntil: string; productKeys: string[]; state: "valid" | "expiring" | "expired" | "not_started" }>;
  }>;
};
export type MibanShipmentCacheOnly = {
  state: "known" | "unknown" | "error"; observedAt: number; sourceAt: number | null;
  source: "query" | "push" | null; stale: boolean;
  carrierCode: string | null; trackingNoMasked: string | null;
  carrierState: string | null; carrierStateLabel: string;
  exception: boolean;
};
export type MibanShipmentHealth = MibanHealthPage & {
  pageKnown: string; pageUnknown: string; pageStale: string; pageExceptions: string;
  items: Array<{ orderId: string; ownershipTrusted: boolean; supplierId: string | null; cache: MibanShipmentCacheOnly }>;
};
const count = z.string().regex(/^(?:0|[1-9]\d*)$/);
const epoch = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const mibanShipmentCacheOnlySchema = z.object({
  state: z.enum(["known", "unknown", "error"]), observedAt: epoch, sourceAt: epoch.nullable(),
  source: z.enum(["query", "push"]).nullable(), stale: z.boolean(),
  carrierCode: z.string().regex(/^[a-z0-9]{1,32}$/).nullable(),
  trackingNoMasked: z.string().regex(/^\*{4}[A-Za-z0-9-]{1,4}$/).nullable(),
  carrierState: z.string().regex(/^\d{1,4}$/).nullable(), carrierStateLabel: z.string().max(40),
  exception: z.boolean(),
}).strict();
export const mibanHealthReviewSummarySchema = z.object({
  total: count,
  page: z.number().int().min(1).max(10000), pageSize: z.number().int().min(1).max(50),
  items: z.array(z.object({ orderId: count, caseId: count.nullable(), sourceAt: epoch.nullable() }).strict()).max(50),
  interpretation: z.enum(["persisted_refund_review_projection", "verified_read_only_source"]),
}).strict();
export type MibanHealthReviewSummary = z.infer<typeof mibanHealthReviewSummarySchema>;
export const mibanHealthInventorySummarySchema = z.object({
  total: count, page: z.number().int().min(1).max(10000), pageSize: z.number().int().min(1).max(50),
  items: z.array(z.object({
    supplierId: z.string().regex(/^[1-9]\d*$/), productKey: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    skuId: z.string().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/),
    stockQty: z.number().int().min(-1).max(2147483647).nullable(),
    threshold: z.number().int().min(0).max(2147483647).nullable(),
    state: z.enum(["sold_out", "low", "unknown"]), sourceAt: epoch.nullable(),
  }).strict().superRefine((item, ctx) => {
    if (item.state === "sold_out" && item.stockQty !== 0)
      ctx.addIssue({ code: "custom", message: "售罄必须来自真实零库存" });
    if (item.state === "low" && (item.stockQty === null || item.stockQty <= 0 || item.threshold === null || item.stockQty > item.threshold))
      ctx.addIssue({ code: "custom", message: "低库存必须来自已配置阈值和真实有限数量" });
  })).max(50),
  interpretation: z.literal("verified_read_only_inventory_source"),
}).strict();
export type MibanHealthInventorySummary = z.infer<typeof mibanHealthInventorySummarySchema>;
export type MibanOperationsHealthDTO = {
  actorId: number; observedAt: number; readOnly: true;
  readMetrics?: D42ReadMetrics;
  notifications: MibanHealthSection<MibanNotificationHealth>;
  qualifications: MibanHealthSection<MibanQualificationHealth>;
  shipments: MibanHealthSection<MibanShipmentHealth>;
  logisticsService: MibanHealthSection<AdminLogisticsHealth>;
  refundReview: MibanHealthSection<MibanHealthReviewSummary>;
  aftersaleReview: MibanHealthSection<MibanHealthReviewSummary>;
  inventory: MibanHealthSection<MibanHealthInventorySummary>;
};
export type MibanHealthNavigation =
  | { target: "logistics_setup" | "operations_refund_review" }
  | { target: "merchant_profile"; supplierId: string }
  | { target: "admin_order"; orderId: string };
export const MIBAN_HEALTH_DISCLAIMER = "只读观察，不执行物流查询、订阅、通知重试、退款或库存操作；未知不代表正常，承运商签收不等于买家确认收货。";

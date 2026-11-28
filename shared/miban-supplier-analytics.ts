import { z } from "zod";
import type { D42ReadMetrics } from "./miban-architecture-d42-performance";
import { paymentDecimalUnits, paymentUnitsText } from "./miban-wallet-payment";

export const MIBAN_SUPPLIER_ANALYTICS_VERSION = "native-lines-v1" as const;
export const analyticsIdSchema = z.string().regex(/^[1-9]\d{0,19}$/, "编号须为十进制字符串").refine(v => /^[1-9]\d{0,19}$/.test(v) && BigInt(v) <= BigInt("18446744073709551615"), "编号超出BIGINT UNSIGNED边界");
const identityKey = z.string().trim().min(1).max(160).refine(v => !/[<>\u0000-\u001f]/.test(v), "商品身份含无效字符");
export function analyticsBeijingDayBoundary(day: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("日期须为 YYYY-MM-DD");
  const ms = Date.parse(day + "T00:00:00+08:00");
  if (!Number.isFinite(ms) || new Date(ms + 28800000).toISOString().slice(0, 10) !== day) throw new Error("日期无效");
  return ms;
}
const daySchema = z.string().refine(v => { try { analyticsBeijingDayBoundary(v); return true; } catch { return false; } }, "北京自然日无效");
export const supplierAnalyticsInputSchema = z.object({
  supplierId: analyticsIdSchema, startDate: daySchema.optional(), endDate: daySchema.optional(),
  productKey: identityKey.optional(), skuId: identityKey.optional(),
}).strict().superRefine((v, ctx) => {
  if (v.skuId && !v.productKey) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "SKU筛选必须附商品身份", path: ["skuId"] });
  if (v.startDate && v.endDate && analyticsBeijingDayBoundary(v.startDate) >= analyticsBeijingDayBoundary(v.endDate)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "结束日期须晚于开始日期（结束日不包含）", path: ["endDate"] });
});
export type SupplierAnalyticsInput = z.infer<typeof supplierAnalyticsInputSchema>;
/** Input source values are DECIMAL(36,18). Aggregate text can exceed 18 integer digits. */
export const analyticsDecimalSchema = z.string().regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/);
export const analyticsAssetSchema = z.string().regex(/^[A-Z0-9_]{1,16}$/);
export function analyticsUnits(value: string): bigint { return paymentDecimalUnits(analyticsDecimalSchema.parse(value)); }
export function analyticsDecimalText(value: string | null): string {
  if (value === null || !/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value)) return "待核对";
  return value.indexOf(".") < 0 ? value : value.replace(/0+$/, "").replace(/\.$/, "");
}
export function analyticsUnitsText(value: bigint): string { return paymentUnitsText(value); }
export const ANALYTICS_SETTLEMENT_CATEGORIES = ["due", "not_due", "aftersale_hold", "needs_review", "external_payment_recorded", "recovery_required", "refunded"] as const;
export type AnalyticsSettlementCategory = typeof ANALYTICS_SETTLEMENT_CATEGORIES[number];
export type AnalyticsNativeAsset = { assetCode: string; gross: string; refunded: string; net: string };
export type AnalyticsSettlementBucket = { category: AnalyticsSettlementCategory; orderCount: number; unknownOrderCount: number; assets: Array<{ assetCode: string; amount: string }> };
export type SupplierAnalyticsDTO = {
  definitionVersion: typeof MIBAN_SUPPLIER_ANALYTICS_VERSION; actorId: string; supplierId: string; readOnly: true;
  asOf: number; timezone: "Asia/Shanghai"; dateBasis: "order_created";
  startAt: number | null; endAt: number | null; sourceDigest: string;
  matchedOrders: number; matchedQuantity: number; unresolvedCandidateOrders: number; verifiedOrders: number; unknownOrders: number; complete: boolean;
  nativeAssets: AnalyticsNativeAsset[];
  referenceCny: { amount: string | null; basis: "frozen_payment_reference_whole_order_only"; knownOrders: number; unknownOrders: number };
  settlement: AnalyticsSettlementBucket[];
  shipping: { unshippedOrders: number; dueOrders: number; futureOrders: number; aftersaleHoldOrders: number; refundReviewOrders: number; fullyRefundedOrders: number; unknownOrders: number };
  review: Array<{ orderId: string; reasons: string[] }>;
  options: Array<{ productKey: string; skuId: string }>;
  readMetrics?: D42ReadMetrics;
};

import { z } from "zod";
import { mibanEvidenceId } from "./miban-order-financial-evidence";

export const d33Id = z.string().refine(v => { try { return mibanEvidenceId(v) === v; } catch { return false; } }, "ID须为可信十进制字符串");
export const d33OrderInput = z.object({ orderId: d33Id }).strict();
export const d33SubmitInput = d33OrderInput.extend({
  lineKey: z.string().min(1).max(192), requestId: z.string().uuid(),
  rating: z.number().int().min(1).max(5), content: z.string().trim().max(500).default(""),
  isAnonymous: z.boolean().default(false),
}).strict();
export const d33AppendInput = z.object({ reviewId: d33Id, requestId: z.string().uuid(), content: z.string().trim().min(1).max(1000) }).strict();
export const d33ListInput = z.object({ productKey: z.string().min(1).max(80), skuId: z.string().max(80).optional(), limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(10000).default(0) }).strict();
export const d33HistoryInput = z.object({ limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(10000).default(0) }).strict();
export const d33SupplierInput = z.object({ supplierId: d33Id, limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(10000).default(0) }).strict();
export const d33ResultInput = z.object({ requestId: z.string().uuid() }).strict();
export type D33Target = { lineKey: string; productKey: string; skuId: string; name: string; skuName: string; quantity: number };
export type D33PublicEntry = { id: string; kind: "merchant_reply" | "buyer_followup"; content: string; createdAtMs: number };
export type D33PublicReview = {
  id: string; rating: number; content: string; userName: string; isAnonymous: boolean;
  createdAtMs: number | null; attribution: "verified_order_line" | "historical_unverified";
  target: D33Target | null; entries: D33PublicEntry[];
};
export type D33PublicList = { status: "available"; reviews: D33PublicReview[]; total: number; avgRating: number | null; historicalNotice: string };
export const D33_HISTORY_NOTICE = "历史评价保留，商品/SKU归属未核实，不计入当前商品评分；不能据旧默认商品标识自动认领。";
export const D33_REVIEW_RULE = "仅本人已确认收货且有完整冻结行证据的商品可评价。原评不可被商家修改或删除；买家追加与商家回复单独留存，不覆盖原评。";

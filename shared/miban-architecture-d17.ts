import { z } from "zod";

export const d17IdSchema = z.string().regex(/^[1-9]\d{0,19}$/).refine(v => /^[1-9]\d{0,19}$/.test(v) && BigInt(v) <= BigInt("18446744073709551615"), "ID超出范围");
export const d17ProductKeySchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
export const d17HistoryInputSchema = z.object({
  storefront: z.literal("miban-limited"), productKey: d17ProductKeySchema,
  source: z.enum(["basics", "listing", "inventory", "movement"]),
  beforeId: d17IdSchema.optional(), limit: z.number().int().min(1).max(50).default(20),
}).strict();
export const d17OrderInputSchema = z.object({ orderId: d17IdSchema }).strict();
export type D17HistoryInput = z.input<typeof d17HistoryInputSchema>;
export type D17HistorySource = z.infer<typeof d17HistoryInputSchema>["source"];
export type D17TemplateEvidence = {
  format: "sha256-reference-only-v1"; templateDigest: string; materialReferencesDigest: string;
  capturedAtMs: number; contentArchived: false;
};
export type D17Audit = {
  id: string; source: D17HistorySource; productKey: string; skuId: string | null;
  operatorId: string | null; requestId: string | null; supplierId: string | null;
  eventType: string; before: Record<string, unknown>; after: Record<string, unknown>;
  note: string | null; observedAtMs: number | null; legacyTime: string | null;
  timeState: "epoch" | "legacy_timezone_pending" | "unknown";
};
export type D17History = {
  actorId: string; productKey: string; source: D17HistorySource;
  availability: "available" | "unavailable"; audits: D17Audit[]; nextBeforeId: string | null; message: string;
};
export type D17OrderLine = {
  productKey: string | null; skuId: string | null; name: string | null; skuName: string | null;
  quantity: number | null; quantityPerOrder: number | null; unitLabel: string | null; netContentText: string | null;
  productBasicsVersion: string | null; information: Record<string, string> | null;
  shipping: { mode: string; coverage: string; provinces: string[]; text: string } | null;
  unitPriceCny: string | null; lineTotalCny: string | null;
  templateEvidence: D17TemplateEvidence | null; state: "frozen" | "pending"; limitations: string[];
};
export type D17OrderArchive = {
  actorId: string; orderId: string; source: "order_ingredients_only";
  orderedAtMs: number | null; state: "frozen" | "pending"; lines: D17OrderLine[]; message: string;
};

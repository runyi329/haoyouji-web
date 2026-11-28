import { z } from "zod";
import { PRODUCT_BASIC_INFORMATION_KEYS, type ProductBasicsPatch, type ProductBasicsAdminRecord, type ProductBasicInformation } from "./miban-product-basics";

export const D15_CRITICAL_KEYS = ["origin", "standard", "storage", "shelfLife", "manufacturer"] as const;
export const d15Key = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
const text = z.string().trim().min(1).max(500).refine(v => !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v));
export const d15ChangeSchema = z.discriminatedUnion("operation", [
  z.object({ key: z.enum(D15_CRITICAL_KEYS), operation: z.literal("set"), value: text }).strict(),
  z.object({ key: z.enum(D15_CRITICAL_KEYS), operation: z.literal("remove") }).strict(),
]);
const scope = { storefront: z.literal("miban-limited"), productKey: d15Key };
export const d15HistorySchema = z.object(scope).strict();
export const d15RequestStatusSchema = z.object({ ...scope, requestId: z.string().uuid() }).strict();
export const d15SubmitSchema = z.object({ ...scope, expectedVersion: z.number().int().min(0).max(2147483646), requestId: z.string().uuid(), changes: z.array(d15ChangeSchema).min(1).max(5), note: text }).strict().refine(v => new Set(v.changes.map(c => c.key)).size === v.changes.length, "同一字段不可重复");
export const d15ReviewSchema = z.object({ ...scope, proposalId: z.string().uuid(), requestId: z.string().uuid(), decision: z.enum(["approve", "reject"]), note: text }).strict();
export const d15SkuCheckSchema = z.object({ ...scope, skuId: d15Key, expectedVersion: z.number().int().min(0), expectedStockQty: z.number().int().min(0).max(2147483647), expectedStockVersion: z.string().regex(/^(0|[1-9]\d{0,19})$/), requestId: z.string().uuid(), materialsChecked: z.literal(true), inventoryChecked: z.literal(true), note: text }).strict();
export type D15Change = z.infer<typeof d15ChangeSchema>;
export type D15Proposal = { id: string; productKey: string; supplierId: string; proposerId: string; expectedVersion: number; changes: D15Change[]; before: ProductBasicInformation; status: "pending" | "approved" | "rejected"; createdAtMs: number; reviewedAtMs: number | null; reviewerId: string | null; note: string; reviewNote: string | null; publishedVersion: number | null };
export type D15History = { actorId: string; canReview: boolean; proposals: D15Proposal[]; skuChecks: { skuId: string; reviewerId: string; reviewedAtMs: number; stockQty: number; stockVersion: string; note: string }[] };

/** Existing SKU identity describes the same physical item; ordinary name/subtitle/price remain editable. */
export function assertD15PhysicalSkuIdentity(before: ProductBasicsAdminRecord, patch: ProductBasicsPatch): void {
  for (const sku of patch.skus ?? []) {
    const old = before.skus.find(s => s.id === sku.id);
    const physicalNext = sku as typeof sku & { packagingText?: string; compositionText?: string };
    if (!old) {
      if (!physicalNext.packagingText?.trim() || !physicalNext.compositionText?.trim()) throw new Error("新增SKU须先填写实际包装和组成声明，保存后由平台人工核对素材与可卖库存");
      continue;
    }
    const physicalOld = old as typeof old & { packagingText?: string; compositionText?: string };
    if (old.netContentText !== sku.netContentText || old.quantityPerOrder !== sku.quantityPerOrder || old.unitLabel !== sku.unitLabel || old.fruitCountPerUnit !== sku.fruitCountPerUnit || physicalOld.packagingText !== physicalNext.packagingText || physicalOld.compositionText !== physicalNext.compositionText)
      throw new Error("实物包装、净含量或组成改变必须新增SKU，旧SKU不可改写；请提交人工素材与可卖库存核对");
  }
}
/** Kept separate from the legacy pure merge so persisted historical overlays remain readable. */
export function assertD15DirectInformation(before: ProductBasicsAdminRecord, patch: ProductBasicsPatch & { removeInformation?: readonly string[] }): void {
  for (const key of D15_CRITICAL_KEYS) {
    if (patch.information?.[key] !== undefined && patch.information[key] !== before.information[key] || patch.removeInformation?.includes(key))
      throw new Error("关键资料须提交差异审核；待审版本不会覆盖当前成交资料");
  }
}
export function d15ChangesPatch(changes: D15Change[]): ProductBasicsPatch & { removeInformation?: (typeof PRODUCT_BASIC_INFORMATION_KEYS)[number][] } {
  const information: ProductBasicInformation = {};
  const removeInformation: (typeof PRODUCT_BASIC_INFORMATION_KEYS)[number][] = [];
  for (const change of changes) {
    if (change.operation === "set") information[change.key] = change.value;
    else removeInformation.push(change.key);
  }
  return { ...(Object.keys(information).length ? { information } : {}), ...(removeInformation.length ? { removeInformation } : {}) };
}
export function d15PhysicalEvidence(sku: { id: string; sourceSkuId?: string; netContentText: string; quantityPerOrder: number; unitLabel: string; fruitCountPerUnit?: number; packagingText?: string; compositionText?: string }) {
  return { id: sku.id, sourceSkuId: sku.sourceSkuId ?? null, netContentText: sku.netContentText, quantityPerOrder: sku.quantityPerOrder, unitLabel: sku.unitLabel, fruitCountPerUnit: sku.fruitCountPerUnit ?? null, packagingText: sku.packagingText ?? null, compositionText: sku.compositionText ?? null };
}

import { resetD19CopiedQuota, type D19PhysicalQuotaReview } from "@shared/miban-architecture-d19-physical-quota";
import {
  PRODUCT_BASIC_INFORMATION_KEYS,
  productBasicsSaveSchema,
  type ProductBasicInformation,
  type ProductBasicsAdminRecord,
  type ProductBasicsSaveInput,
  type ProductBasicsSku,
  type ProductShippingPolicy,
} from "@shared/miban-product-basics";

export type ProductBasicsSkuDraft = Omit<ProductBasicsSku, "priceCny" | "marketPriceCny" | "quantityPerOrder" | "fruitCountPerUnit" | "maxPurchaseQty"> & {
  priceCny: string;
  marketPriceCny: string;
  quantityPerOrder: string;
  fruitCountPerUnit: string;
  maxPurchaseQty: string;
};
export type ProductBasicsDraft = {
  name: string;
  information: ProductBasicInformation;
  shipping: ProductShippingPolicy;
  skus: ProductBasicsSkuDraft[];
  physicalQuotaReviews?: D19PhysicalQuotaReview[];
};
/** Read the thrown request's code, never a stale mutation error from an earlier save. */
export function productBasicsSaveErrorCode(cause: unknown): string | undefined {
  if (typeof cause !== "object" || cause === null || !("data" in cause)) return undefined;
  const data = (cause as { data?: unknown }).data;
  if (typeof data !== "object" || data === null || !("code" in data)) return undefined;
  const code = (data as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}
export function createProductBasicsDraft(record: ProductBasicsAdminRecord): ProductBasicsDraft {
  return {
    name: record.name,
    information: { ...record.information },
    shipping: { ...structuredClone(record.shipping), provinces: [...record.shipping.provinces] },
    skus: record.skus.map(sku => ({
      id: sku.id,
      ...(sku.packagingText?.trim() ? { packagingText: sku.packagingText.trim() } : {}),
      ...(sku.compositionText?.trim() ? { compositionText: sku.compositionText.trim() } : {}),
      ...(sku.sourceSkuId ? { sourceSkuId: sku.sourceSkuId } : {}),
      ...(sku.physicalQuota ? { physicalQuota: structuredClone(sku.physicalQuota) } : {}),
      name: sku.name, subtitle: sku.subtitle, netContentText: sku.netContentText,
      unitLabel: sku.unitLabel, active: sku.active,
      priceCny: sku.priceCny.toFixed(2),
      marketPriceCny: sku.marketPriceCny === undefined ? "" : sku.marketPriceCny.toFixed(2),
      quantityPerOrder: String(sku.quantityPerOrder),
      fruitCountPerUnit: sku.fruitCountPerUnit === undefined ? "" : String(sku.fruitCountPerUnit),
      maxPurchaseQty: String(sku.maxPurchaseQty),
    })),
  };
}
export function copyProductBasicsSku(source: ProductBasicsSkuDraft, id: string): ProductBasicsSkuDraft {
  // IDs are generated once by the caller, not on render or serialization. No image URLs are submitted.
  return resetD19CopiedQuota({ ...source, id, sourceSkuId: source.sourceSkuId ?? source.id, name: `${source.name}（新套餐）`, active: false });
}
function decimal(value: string, label: string): number {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) throw new Error(`${label}请输入正数，最多两位小数（不自动四舍五入）`);
  return Number(trimmed);
}
function integer(value: string, label: string): number {
  if (!/^\d+$/.test(value.trim())) throw new Error(`${label}请输入正整数`);
  return Number(value.trim());
}
export function buildProductBasicsSaveInput(record: Pick<ProductBasicsAdminRecord, "productKey" | "version">, draft: ProductBasicsDraft, requestId: string): ProductBasicsSaveInput {
  const information: ProductBasicInformation = {};
  for (const key of PRODUCT_BASIC_INFORMATION_KEYS) {
    const value = draft.information[key]?.trim();
    // Empty values deliberately preserve current/server/template information; never erase it.
    if (value) information[key] = value;
  }
  const skus = draft.skus.map((sku, index) => {
    const label = `套餐${index + 1}`;
    return {
      id: sku.id,
      ...(sku.packagingText?.trim() ? { packagingText: sku.packagingText.trim() } : {}),
      ...(sku.compositionText?.trim() ? { compositionText: sku.compositionText.trim() } : {}),
      ...(sku.sourceSkuId ? { sourceSkuId: sku.sourceSkuId } : {}),
      ...(sku.physicalQuota ? { physicalQuota: sku.physicalQuota } : {}),
      name: sku.name, subtitle: sku.subtitle, netContentText: sku.netContentText,
      priceCny: decimal(sku.priceCny, `${label}售价`),
      ...(sku.marketPriceCny.trim() ? { marketPriceCny: decimal(sku.marketPriceCny, `${label}参考价`) } : {}),
      quantityPerOrder: integer(sku.quantityPerOrder, `${label}每单单位数`),
      unitLabel: sku.unitLabel,
      ...(sku.fruitCountPerUnit.trim() ? { fruitCountPerUnit: integer(sku.fruitCountPerUnit, `${label}每单位颗数`) } : {}),
      maxPurchaseQty: integer(sku.maxPurchaseQty, `${label}单次限购`), active: sku.active,
    };
  });
  const result = productBasicsSaveSchema.safeParse({ storefront: "miban-limited", productKey: record.productKey, version: record.version, requestId, patch: { name: draft.name, information, shipping: draft.shipping, skus },
    ...(draft.physicalQuotaReviews?.length ? { physicalQuotaReviews: draft.physicalQuotaReviews } : {}) });
  if (!result.success) {
    const issue = result.error.issues[0];
    const skuIndex = issue.path[1] === "skus" ? Number(issue.path[2]) : null;
    throw new Error(`${skuIndex === null ? "" : `套餐${skuIndex + 1}：`}${issue.message}`);
  }
  return result.data;
}

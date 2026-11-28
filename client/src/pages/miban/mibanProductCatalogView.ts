import type { LimitedProduct } from "@shared/miban-limited-products";
import type { MidaniangSelectionItem } from "@shared/midaniang-selection-catalog";
import type { LimitedCartItem } from "./LimitedProductCart";

export type ResolvedMidaniangSelectionItem = Omit<MidaniangSelectionItem, "title" | "priceCny" | "purchasable"> & { title: string; priceCny: number; purchasable: boolean };

export function midaniangSpecificationText(value: string): string {
  return value.replace(/\s*×\s*/g, "×").split(" · ").map((part, index) => index > 0 && /^\d+(?:\.\d+)?g/.test(part) ? `净含量${part}` : part).join(" · ");
}

/** Never substitute another SKU, including a new SKU cloned from the selected SKU's images. */
export function resolveMidaniangDisplay(item: MidaniangSelectionItem, product?: LimitedProduct): ResolvedMidaniangSelectionItem {
  const sku = product?.skus.find(candidate => candidate.id === item.skuId);
  return product ? {
    ...item,
    title: product.detail.title,
    specification: sku ? midaniangSpecificationText(sku.netContentText) : item.specification,
    priceCny: sku?.priceCny ?? item.priceCny,
    purchasable: product.status === "on_sale" && sku?.active === true,
  } : item;
}

/** Reprice ONLY the current, unsubmitted cart. Historical receipts/orders never pass through this function. */
export function resolveLimitedCartItems(items: LimitedCartItem[], products: LimitedProduct[], authoritative: boolean): LimitedCartItem[] {
  const byKey = new Map(products.map(product => [product.key, product]));
  return items.flatMap(item => {
    const product = byKey.get(item.productKey);
    const sku = product?.skus.find(candidate => candidate.id === item.skuId);
    if (!product || !sku || !sku.active || product.status !== "on_sale") return authoritative ? [] : [item];
    return [{
      ...item,
      checkoutGroupKey: product.checkoutGroupKey ?? product.key,
      groupLabel: `${product.brand}精选`,
      productName: product.detail.title,
      skuName: sku.name,
      image: sku.image ?? product.detail.productImage,
      unitLabel: sku.unitLabel,
      netContentText: sku.netContentText,
      priceCny: sku.priceCny,
      maxPurchaseQty: sku.maxPurchaseQty,
      quantity: Math.min(item.quantity, sku.maxPurchaseQty),
    }];
  });
}

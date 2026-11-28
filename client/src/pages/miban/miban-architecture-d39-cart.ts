import type { LimitedCartItem } from "./LimitedProductCart";
import type { LimitedProduct } from "@shared/miban-limited-products";
import { mibanD39Price, mibanD39Specification, type MibanD39ReorderDraft } from "@shared/miban-architecture-d39-reorder";

/** Replaces the existing unsubmitted cart only. No address, old quote, payment,
 * coupon or historical receipt crosses this boundary. All-or-nothing, no silent clamp. */
export function mibanD39CartItems(draft: MibanD39ReorderDraft, products: LimitedProduct[], ready: boolean): LimitedCartItem[] {
  if (!ready || !draft.lines.length || draft.lines.some(line => line.state !== "ready")) throw new Error("草稿有待重选商品，暂不能加入购物车");
  const merged = new Map<string, LimitedCartItem>();
  for (const line of draft.lines) {
    const product = products.find(p => p.key === line.productKey);
    const sku = product?.skus.find(s => s.id === line.skuId);
    if (!product || !sku || !sku.active || product.status !== "on_sale" || !line.quantity || !line.supplierId ||
        line.checkoutGroupKey !== (product.checkoutGroupKey ?? product.key) || mibanD39Price(sku.priceCny) !== line.currentPriceCny ||
        mibanD39Specification({ skuName: sku.name, unitLabel: sku.unitLabel, netContentText: sku.netContentText, quantityPerOrder: sku.quantityPerOrder, fruitCountPerUnit: sku.fruitCountPerUnit }) !== line.currentSpecification) throw new Error("商品现版已变化，请重新生成草稿");
    const key = JSON.stringify([product.key, sku.id]);
    const previous = merged.get(key);
    const quantity = (previous?.quantity ?? 0) + line.quantity;
    if (!Number.isSafeInteger(quantity) || quantity > sku.maxPurchaseQty || line.stockQty === null ||
        (line.stockQty >= 0 && quantity > line.stockQty)) throw new Error("复购合计数量超过当前库存或上限，请重选数量");
    merged.set(key, {
      checkoutGroupKey: line.checkoutGroupKey!, groupLabel: `${line.sellerName ?? product.brand}精选`,
      productKey: product.key, productName: product.detail.title, skuId: sku.id, skuName: sku.name,
      image: sku.image ?? product.detail.productImage, unitLabel: sku.unitLabel, netContentText: sku.netContentText,
      priceCny: sku.priceCny, maxPurchaseQty: sku.maxPurchaseQty, quantity, accent: product.card.theme.accent,
    });
  }
  return Array.from(merged.values());
}

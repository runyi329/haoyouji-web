import { TRPCError } from "@trpc/server";
import type { LimitedProduct } from "../shared/miban-limited-products";
import { assertMibanProductShipping } from "../shared/miban-product-basics";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { captureD17TemplateEvidence } from "./miban-architecture-d17";

type SqlExecutor = { execute(sql: string, values?: any[]): Promise<any> };

/** Checkout is allowed only against the exact product information shown before payment. */
export function assertMibanProductShippingForCheckout(
  product: LimitedProduct,
  receiverAddress: string,
  acknowledged = false,
): void {
  try {
    assertMibanProductShipping(product, receiverAddress, acknowledged);
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: error instanceof Error ? error.message : "请核对商品配送范围与运费规则",
    });
  }
}

/** Runs inside the existing user wallet transaction, before orders, debits or coupon use.
 * Catalog rows (including an empty storefront range) are locked before SKU/rule locks.
 * Infrastructure must have been initialized outside this transaction.
 */
export async function assertMibanProductBasicsCheckout(
  transaction: SqlExecutor,
  preparedProducts: LimitedProduct[],
  receiverAddress: string,
  acknowledged = false,
): Promise<void> {
  const current = await getResolvedMibanLimitedProducts(transaction, true);
  for (const prepared of preparedProducts) {
    const product = current.find(item => item.key === prepared.key);
    if (!product || product.status !== "on_sale" ||
        (product.productBasics?.version ?? 0) !== (prepared.productBasics?.version ?? 0)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "商品名称、规格、价格或配送规则已更新，请刷新后重新确认订单",
      });
    }
    if (prepared.skus.some(sku => sku.active && !product.skus.some(currentSku => currentSku.id === sku.id && currentSku.active))) {
      throw new TRPCError({ code: "CONFLICT", message: "规格已停用或新增SKU素材库存核对失效，请刷新后重新确认" });
    }
    assertMibanProductShippingForCheckout(product, receiverAddress, acknowledged);
  }
}

export function mibanProductBasicsOrderSnapshot(product: LimitedProduct) {
  return {
    productBasicsVersion: product.productBasics?.version ?? 0,
    // Metadata only: no image fetch or claim of immutable material contents.
    templateEvidence: captureD17TemplateEvidence(product),
    productInformationSnapshot: product.productBasics?.information ?? {},
    shippingPolicySnapshot: product.productBasics ? {
      ...product.productBasics.shipping,
      text: product.productBasics.shippingText,
    } : null,
  };
}

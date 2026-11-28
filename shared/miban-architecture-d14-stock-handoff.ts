import type { SupplierDTO, SupplierProductDTO } from "./miban-supplier";

export type MibanD14StockHandoff =
  | { kind: "assigned"; supplierId: string; supplier: SupplierDTO; product: SupplierProductDTO }
  | { kind: "manual_review"; reason: string };

/** UI routing only, never grants inventory or listing permission. It consumes the
 * real current admin catalog, not editable product names, cached SKU numbers,
 * membership roles, commission switches, or a client tenant ID. The destination
 * services re-authorize under their own same-executor locks before UUID replay. */
export function resolveMibanD14StockHandoff(
  catalog: { suppliers: SupplierDTO[]; products: SupplierProductDTO[] },
  productKey: string,
  skuId: string,
): MibanD14StockHandoff {
  const products = catalog.products.filter(product => product.productKey === productKey);
  if (products.length !== 1 || products[0].skus.filter(sku => sku.id === skuId).length !== 1) {
    return { kind: "manual_review", reason: "商品或规格归属证据不唯一，交平台人工核对。" };
  }
  const product = products[0];
  const owners = catalog.suppliers.filter(supplier => supplier.seriesKeys.includes(product.seriesKey));
  if (owners.length !== 1) return { kind: "manual_review", reason: "无可靠当前商家归属，库存及上下架保持只读，交平台人工核对。" };
  const supplier = owners[0];
  if (!Number.isSafeInteger(supplier.id) || supplier.id <= 0 || supplier.active !== true) {
    return { kind: "manual_review", reason: "当前归属商家已停用或主体ID证据异常，交平台人工核对，不自动转为平台库存。" };
  }
  return { kind: "assigned", supplierId: String(supplier.id), supplier, product };
}

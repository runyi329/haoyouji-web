import { z } from "zod";
import { mibanLimitedBrands } from "./miban-limited-brand-config";
import { mibanLimitedProducts } from "./miban-limited-products";

export const MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_STOREFRONT = "miban-limited" as const;
export const productPermissionsSchema = z.object({
  canEditBasics: z.boolean(),
  canManageListing: z.boolean(),
  scopeMode: z.enum(["series", "products"]),
  productKeys: z.array(z.string().min(1).max(80)).max(500)
    .refine(keys => new Set(keys).size === keys.length, "商品不能重复"),
}).strict();
export type ProductPermissions = z.infer<typeof productPermissionsSchema>;
export type SupplierProductPermissions = ProductPermissions;
export type SupplierProductPermissionIdentity = { productKey: string; seriesKey: string };
export const DEFAULT_SUPPLIER_PRODUCT_PERMISSIONS: Readonly<ProductPermissions> = Object.freeze({
  canEditBasics: false, canManageListing: false, scopeMode: "products", productKeys: [],
});

/** A fresh value, never a shared mutable grant; existing installations opt in explicitly. */
export function defaultSupplierProductPermissions(): ProductPermissions {
  return { canEditBasics: false, canManageListing: false, scopeMode: "products", productKeys: [] };
}

/** Identity comes only from a stable template key and its unique brand series, never editable labels. */
export function supplierProductPermissionIdentities(): SupplierProductPermissionIdentity[] {
  return mibanLimitedProducts.flatMap(product => {
    const series = mibanLimitedBrands.filter(series => series.brand === product.brand);
    // 频道可以没有独立品牌注册（例如“江海鲜选”），此时使用商品显式声明的主归属频道。
    const seriesKey = product.collectionSlug ?? (series.length === 1 ? series[0].slug : undefined);
    return seriesKey ? [{ productKey: product.key, seriesKey }] : [];
  });
}

export function validateSupplierProductPermissionsScope(
  permissions: ProductPermissions,
  seriesKeys: readonly string[],
  products: readonly SupplierProductPermissionIdentity[] = supplierProductPermissionIdentities()
): ProductPermissions {
  const parsed = productPermissionsSchema.parse(permissions);
  for (const key of parsed.productKeys) {
    const matches = products.filter(product => product.productKey === key);
    if (matches.length !== 1) throw new Error("未知商品，不能授权");
    if (!seriesKeys.includes(matches[0].seriesKey)) throw new Error("商品不属于该主体已分配品类");
  }
  return parsed;
}

/** Always intersect with CURRENT assigned series. Series grants inherit new keys; product grants do not. */
export function supplierProductPermissionApplies(
  permissions: ProductPermissions,
  seriesKeys: readonly string[],
  product: SupplierProductPermissionIdentity
): boolean {
  return seriesKeys.includes(product.seriesKey) &&
    (permissions.scopeMode === "series" || permissions.productKeys.includes(product.productKey));
}

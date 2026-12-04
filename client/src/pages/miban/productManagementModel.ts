import {
  isMibanLimitedProductInCollection,
  mibanLimitedCollections,
} from "@shared/miban-limited-collections";

export type ProductManagementView = "products" | "inventory" | "overview" | "classification";

export type ProductManagementCollection = {
  slug: string;
  title: string;
  source: "grain" | "sku";
};

/** 后台导航分组，不修改共享前台分类、品牌、商品或库存身份。 */
export const mibanProductManagementCollections: ProductManagementCollection[] = [
  { slug: "grains", title: "五谷杂粮精选", source: "grain" },
  ...mibanLimitedCollections.map(collection => ({
    slug: collection.slug,
    title: collection.title,
    source: "sku" as const,
  })),
];

function validCollectionSlug(slug: string | null): string | null {
  return slug !== null && mibanProductManagementCollections.some(collection => collection.slug === slug)
    ? slug
    : null;
}

function validView(view: string | null): ProductManagementView {
  return view === "inventory" || view === "overview" || view === "classification" ? view : "products";
}

/** 兼容旧后台链接；旧米库/库存入口优先于 URL 中的精选和视图参数。 */
export function resolveProductManagementRoute(
  search: string,
  legacyTab?: string,
): { collectionSlug: string | null; view: ProductManagementView } {
  const params = new URLSearchParams(search);
  const tab = legacyTab ?? params.get("tab");
  if (tab === "rice") return { collectionSlug: "grains", view: "products" };
  if (tab === "inventory") return { collectionSlug: "grains", view: "inventory" };

  const view = validView(params.get("view"));
  return {
    collectionSlug: view === "overview" || view === "classification"
      ? null
      : validCollectionSlug(params.get("collection")),
    view,
  };
}

/** 只改商品管理导航参数，保留其他查询参数及原有锚点。 */
export function buildProductManagementLocation(
  location: string,
  search: string,
  collectionSlug: string | null,
  view: ProductManagementView,
): string {
  const params = new URLSearchParams(search);
  const nextView = validView(view);
  const nextCollection = nextView === "overview" || nextView === "classification"
    ? null
    : validCollectionSlug(collectionSlug);
  params.set("tab", "products");
  if (nextCollection === null) params.delete("collection");
  else params.set("collection", nextCollection);
  if (nextView === "products") params.delete("view");
  else params.set("view", nextView);

  const hashIndex = location.indexOf("#");
  const hash = hashIndex === -1 ? "" : location.slice(hashIndex);
  const pathname = (hashIndex === -1 ? location : location.slice(0, hashIndex)).split("?")[0];
  return `${pathname}?${params.toString()}${hash}`;
}

/** 商品归属仍由既有品牌映射决定，粮食目录与 SKU 目录始终分离。 */
export function filterProductManagementCatalog<T extends { brand: string; collections?: string[] }>(
  catalog: T[],
  collectionSlug: string,
): T[] {
  const collection = mibanProductManagementCollections.find(item => item.slug === collectionSlug);
  if (!collection || collection.source !== "sku") return [];
  return catalog.filter(product => isMibanLimitedProductInCollection(product, collectionSlug));
}

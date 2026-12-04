import { describe, expect, it } from "vitest";
import {
  buildProductManagementLocation,
  filterProductManagementCatalog,
  mibanProductManagementCollections,
  resolveProductManagementRoute,
  type ProductManagementView,
} from "../client/src/pages/miban/productManagementModel";
import {
  getMibanLimitedProductCollectionSlug,
  mibanLimitedCollections,
} from "../shared/miban-limited-collections";
import { mibanCountryCollections } from "../shared/miban-country-collections";
import { mibanLimitedBrands } from "../shared/miban-limited-brand-config";
import { mibanLimitedProducts } from "../shared/miban-limited-products";

// 仅导入纯 UI 与共享静态配置；不导入后端路由、DB、认证或生产客户端。
describe("商品管理后台分组与真实目录归属（纯离线）", () => {
  it("prepends one UI-only grain group to all shared collections, without duplicates", () => {
    expect(mibanLimitedCollections).toHaveLength(53);
    expect(mibanProductManagementCollections).toHaveLength(54);
    expect(mibanProductManagementCollections[0]).toEqual({
      slug: "grains", title: "五谷杂粮精选", source: "grain",
    });
    expect(new Set(mibanProductManagementCollections.map(c => c.slug)).size).toBe(54);
    expect(mibanProductManagementCollections.slice(1)).toEqual(
      mibanLimitedCollections.map(c => ({ slug: c.slug, title: c.title, source: "sku" })),
    );
    expect(mibanLimitedCollections.some(c => c.slug === "grains")).toBe(false);
  });

  it("partitions every real product once by primary channel and keeps extra channel listings", () => {
    const beforeCatalog = JSON.stringify(mibanLimitedProducts);
    const beforeCollections = JSON.stringify(mibanLimitedCollections);
    const beforeBrands = JSON.stringify(mibanLimitedBrands);
    const partition = mibanProductManagementCollections.flatMap(collection =>
      filterProductManagementCatalog(mibanLimitedProducts, collection.slug),
    );
    expect(partition).toHaveLength(mibanLimitedProducts.reduce(
      (total, product) => total + 1 + (product.collections?.length ?? 0),
      0,
    ));
    expect(new Set(partition.map(p => p.key)).size).toBe(mibanLimitedProducts.length);
    expect(new Set(partition)).toEqual(new Set(mibanLimitedProducts));
    for (const product of mibanLimitedProducts) {
      const owners = mibanProductManagementCollections.filter(collection =>
        filterProductManagementCatalog([product], collection.slug).length > 0,
      );
      expect(owners.map(c => c.slug)).toEqual([
        getMibanLimitedProductCollectionSlug(product),
        ...(product.collections ?? []),
      ]);
    }
    expect(JSON.stringify(mibanLimitedProducts)).toBe(beforeCatalog);
    expect(JSON.stringify(mibanLimitedCollections)).toBe(beforeCollections);
    expect(JSON.stringify(mibanLimitedBrands)).toBe(beforeBrands);
  });

  it.each([
    ["herbalife", "康宝莱"], ["tuoquetang", "佗鹊堂"],
    ["lingchuang", "凌创生物"], ["fruits", "四季水果精选"],
    ["midaniang", "米大娘"], ["wangka", "旺咔"], ["spain", "西班牙"],
  ])("%s retains real %s products, identities, order and SKU objects", (slug, brand) => {
    const filtered = filterProductManagementCatalog(mibanLimitedProducts, slug);
    const expected = mibanLimitedProducts.filter(product => product.brand === brand);
    expect(expected.length).toBeGreaterThan(0);
    expect(filtered).toEqual(expected);
    expect(filtered).not.toBe(mibanLimitedProducts);
    filtered.forEach((product, index) => {
      expect(product).toBe(expected[index]);
      expect(product.skus).toBe(expected[index].skus);
    });
  });

  it("never reclassifies actual Mi Da Niang rice-gift SKUs into the UI-only grain catalog", () => {
    const gifts = mibanLimitedProducts.filter(p => p.brand === "米大娘");
    expect(gifts).toHaveLength(2);
    expect(filterProductManagementCatalog(gifts, "midaniang")).toEqual(gifts);
    expect(filterProductManagementCatalog(gifts, "grains")).toEqual([]);
  });

  it.each(mibanCountryCollections)("$slug stays empty without manufacturing sellable products or SKU stock", country => {
    expect(filterProductManagementCatalog(mibanLimitedProducts, country.slug)).toEqual([]);
    expect(mibanProductManagementCollections.find(c => c.slug === country.slug))
      .toEqual({ slug: country.slug, title: country.title, source: "sku" });
  });

  it("lists the real Jianghai ganbei product under its primary channel", () => {
    expect(filterProductManagementCatalog(mibanLimitedProducts, "jianghai").map(product => product.key))
      .toEqual(["jianghai-ganbei-yaozhu"]);
  });

  it("lists the real Wangka products without inventing catalog entries", () => {
    const expected = mibanLimitedProducts.filter(product => product.brand === "旺咔");
    expect(expected.length).toBeGreaterThan(0);
    expect(filterProductManagementCatalog(mibanLimitedProducts, "wangka")).toEqual(expected);
  });

  it.each(["guizhou", "amway", "marykay", "nuskin", "grains", "unknown"])(
    "%s creates no fake catalog entries", slug => {
      expect(filterProductManagementCatalog(mibanLimitedProducts, slug)).toEqual([]);
    },
  );

  it("uses only brand, never titles/categories or substring guesses, and preserves generic fields", () => {
    const catalog = [
      { brand: "西班牙", category: "五谷杂粮精选", marker: 1 },
      { brand: "西班牙精选", category: "红葡萄酒", marker: 2 },
      { brand: "unknown", category: "西班牙", marker: 3 },
    ];
    expect(filterProductManagementCatalog(catalog, "spain")).toEqual([catalog[0]]);
    expect(filterProductManagementCatalog(catalog, "grains")).toEqual([]);
    expect(filterProductManagementCatalog(catalog, "unknown")).toEqual([]);
    expect(catalog).toHaveLength(3);
    expect(filterProductManagementCatalog([], "spain")).toEqual([]);
  });
});

describe("商品管理 URL 解析与旧入口兼容（纯离线）", () => {
  it.each(["", "?", "?tab=products", "?tab=limitedProducts", "?tab=unknown", "?unrelated=1"])(
    "%s defaults to the product-management landing", search => {
      expect(resolveProductManagementRoute(search)).toEqual({ collectionSlug: null, view: "products" });
    },
  );

  it.each(["rice", "inventory"])("legacy tab %s overrides explicit collection/view", tab => {
    const expectedView = tab === "rice" ? "products" : "inventory";
    for (const view of ["products", "inventory", "overview", "invalid"]) {
      const search = `?tab=${tab}&collection=spain&view=${view}`;
      expect(resolveProductManagementRoute(search)).toEqual({ collectionSlug: "grains", view: expectedView });
      expect(resolveProductManagementRoute("?tab=products&collection=spain&view=overview", tab))
        .toEqual({ collectionSlug: "grains", view: expectedView });
    }
  });

  it("explicit legacyTab wins over conflicting query tab; other tabs use valid collection/view", () => {
    expect(resolveProductManagementRoute("?tab=inventory&collection=spain&view=inventory", "rice"))
      .toEqual({ collectionSlug: "grains", view: "products" });
    expect(resolveProductManagementRoute("?tab=rice&collection=fruits&view=inventory", "inventory"))
      .toEqual({ collectionSlug: "grains", view: "inventory" });
    expect(resolveProductManagementRoute("?tab=rice&collection=fruits&view=inventory", "limitedProducts"))
      .toEqual({ collectionSlug: "fruits", view: "inventory" });
  });

  it.each(mibanProductManagementCollections)("all valid views resolve $slug without changing shared slugs", collection => {
    for (const tab of ["products", "limitedProducts", "other"]) {
      expect(resolveProductManagementRoute(`?tab=${tab}&collection=${collection.slug}`))
        .toEqual({ collectionSlug: collection.slug, view: "products" });
      expect(resolveProductManagementRoute(`?tab=${tab}&collection=${collection.slug}&view=inventory`))
        .toEqual({ collectionSlug: collection.slug, view: "inventory" });
      expect(resolveProductManagementRoute(`?tab=${tab}&collection=${collection.slug}&view=overview`))
        .toEqual({ collectionSlug: null, view: "overview" });
    }
  });

  it.each(["unknown", "", "Spain", "spain/other", "__proto__", "grains "])("rejects invalid collection %s", slug => {
    expect(resolveProductManagementRoute(`?collection=${encodeURIComponent(slug)}&view=products`))
      .toEqual({ collectionSlug: null, view: "products" });
  });

  it.each(["", "invalid", "Inventory", "0"])("invalid view %s defaults to products", view => {
    expect(resolveProductManagementRoute(`?collection=spain&view=${view}`))
      .toEqual({ collectionSlug: "spain", view: "products" });
  });

  it("accepts search with or without leading ?, percent encoding and collection-independent overview", () => {
    expect(resolveProductManagementRoute("tab=limitedProducts&collection=%73pain&view=inventory"))
      .toEqual({ collectionSlug: "spain", view: "inventory" });
    expect(resolveProductManagementRoute("?view=overview"))
      .toEqual({ collectionSlug: null, view: "overview" });
    expect(resolveProductManagementRoute("?collection=unknown&view=overview"))
      .toEqual({ collectionSlug: null, view: "overview" });
  });
});

describe("商品管理 URL 构建与无关参数保留（纯离线）", () => {
  const path = "/p/proj_hzxm2t/admin";

  it("sets the canonical tab, omits default view and preserves unrelated values including repeated params", () => {
    const result = buildProductManagementLocation(
      `${path}?old=discarded`,
      "?tab=inventory&collection=fruits&view=inventory&keep=%E4%B8%AD%E6%96%87&keep=two&preview=1&empty=",
      "spain", "products",
    );
    const url = new URL(result, "https://offline.invalid");
    expect(url.pathname).toBe(path);
    expect(url.searchParams.get("tab")).toBe("products");
    expect(url.searchParams.get("collection")).toBe("spain");
    expect(url.searchParams.has("view")).toBe(false);
    expect(url.searchParams.getAll("keep")).toEqual(["中文", "two"]);
    expect(url.searchParams.get("preview")).toBe("1");
    expect(url.searchParams.get("empty")).toBe("");
    expect(url.searchParams.has("old")).toBe(false);
  });

  it.each([null, "unknown", "", "Spain", "__proto__"])("invalid or absent target %s removes stale collection", slug => {
    const result = buildProductManagementLocation(path, "?collection=spain&view=inventory&extra=1", slug, "products");
    const params = new URLSearchParams(result.split("?")[1]);
    expect(params.has("collection")).toBe(false);
    expect(params.has("view")).toBe(false);
    expect(params.get("tab")).toBe("products");
    expect(params.get("extra")).toBe("1");
  });

  it("overview always removes collection and writes its explicit view", () => {
    const result = buildProductManagementLocation(path, "?collection=grains&extra=1", "spain", "overview");
    const params = new URLSearchParams(result.split("?")[1]);
    expect(params.has("collection")).toBe(false);
    expect(params.get("view")).toBe("overview");
    expect(params.get("extra")).toBe("1");
    expect(resolveProductManagementRoute(params.toString()))
      .toEqual({ collectionSlug: null, view: "overview" });
  });

  it.each(mibanProductManagementCollections)("roundtrips $slug for products/inventory with no duplicate managed parameters", collection => {
    for (const view of ["products", "inventory"] as ProductManagementView[]) {
      const result = buildProductManagementLocation(
        path, "?tab=rice&tab=inventory&collection=old&collection=stale&view=overview&view=bad&extra=1",
        collection.slug, view,
      );
      const params = new URLSearchParams(result.split("?")[1]);
      expect(params.getAll("tab")).toEqual(["products"]);
      expect(params.getAll("collection")).toEqual([collection.slug]);
      expect(params.getAll("view")).toEqual(view === "products" ? [] : [view]);
      expect(params.get("extra")).toBe("1");
      expect(resolveProductManagementRoute(params.toString()))
        .toEqual({ collectionSlug: collection.slug, view });
    }
  });

  it("preserves a location hash and normalizes an invalid runtime view safely", () => {
    expect(buildProductManagementLocation(`${path}?old=1#section`, "", null, "products"))
      .toBe(`${path}?tab=products#section`);
    expect(buildProductManagementLocation(path, "?view=stale", "grains", "bad" as ProductManagementView))
      .toBe(`${path}?tab=products&collection=grains`);
  });
});

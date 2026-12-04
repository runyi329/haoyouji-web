import { describe, expect, it } from "vitest";
import {
  MIBAN_PRODUCT_SEARCH_INDEX,
  filterMibanProductSearch,
  getMibanProductBrandSlugs,
} from "../shared/miban-limited-product-search";

const ALL_BRANDS = new Set(MIBAN_PRODUCT_SEARCH_INDEX.map(item => item.collectionSlug));

describe("米伴限时商品级搜索", () => {
  it("索引中的商品键唯一，并覆盖贵州茅台与主要品牌", () => {
    const keys = MIBAN_PRODUCT_SEARCH_INDEX.map(item => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("moutai-feitian");
    expect(ALL_BRANDS).toEqual(new Set([
      "guizhou", "herbalife", "tuoquetang", "lingchuang", "fruits", "midaniang", "spain", "wangka",
    ]));
  });

  it("搜索茅台直接返回飞天茅台商品，而不是品牌入口", () => {
    const results = filterMibanProductSearch("茅台", {}, ALL_BRANDS);
    expect(results.map(item => item.key)).toEqual(["moutai-feitian"]);
    expect(results[0].title).toBe("飞天茅台");
    expect(results[0].href).toBe("/p/proj_hzxm2t/limited/moutai-feitian");
  });

  it("搜索酒会跨贵州与西班牙返回酒类商品，不混入火腿", () => {
    const results = filterMibanProductSearch("酒", {}, ALL_BRANDS);
    expect(results).toHaveLength(4);
    expect(results.every(item => item.categoryKeys.includes("酒水"))).toBe(true);
    expect(results.map(item => item.key)).toContain("moutai-feitian");
    expect(results.map(item => item.key)).toContain("spain-romanico");
    expect(results.map(item => item.key)).not.toContain("spain-ham-clover-white");
  });

  it("红酒只命中三款西班牙干红，白酒只命中飞天茅台", () => {
    expect(filterMibanProductSearch("红酒", {}, ALL_BRANDS).map(item => item.key)).toEqual([
      "spain-romanico", "spain-marthu", "spain-fidencio",
    ]);
    expect(filterMibanProductSearch("白酒", {}, ALL_BRANDS).map(item => item.key)).toEqual(["moutai-feitian"]);
  });

  it("护肤、牙膏、猫粮分别命中对应商品", () => {
    expect(filterMibanProductSearch("护肤", {}, ALL_BRANDS).map(item => item.key)).toEqual([
      "herbalife-niacinamide-30ml", "herbalife-daycream-spf30-50ml", "herbalife-cleanser-147ml",
    ]);
    expect(filterMibanProductSearch("牙膏", {}, ALL_BRANDS).map(item => item.key)).toEqual([
      "tuoquetang-blue-cloth-herbal-toothpaste",
    ]);
    expect(filterMibanProductSearch("猫粮", {}, ALL_BRANDS).map(item => item.key)).toEqual([
      "wangka-granatapet-surf-turf",
    ]);
    expect(filterMibanProductSearch("猫粮", {}, ALL_BRANDS)[0].badge).toBe("Summer Edition");
  });

  it("品牌与品类筛选在商品级组合生效", () => {
    const spainWine = filterMibanProductSearch("酒", { brand: ["spain"] }, ALL_BRANDS);
    expect(spainWine).toHaveLength(3);
    expect(spainWine.every(item => item.collectionSlug === "spain")).toBe(true);

    const beauty = filterMibanProductSearch("", { category: ["美妆护肤"] }, ALL_BRANDS);
    expect(beauty).toHaveLength(3);
    expect(beauty.every(item => item.categoryKeys.includes("美妆护肤"))).toBe(true);
  });

  it("关注热度高的商品排在前面，未点击时保持原顺序", () => {
    const baseline = filterMibanProductSearch("红酒", {}, ALL_BRANDS);
    expect(baseline.map(item => item.key)).toEqual([
      "spain-romanico", "spain-marthu", "spain-fidencio",
    ]);
    const attention = new Map([
      ["spain-fidencio", 3],
      ["spain-marthu", 1],
    ]);
    const ranked = filterMibanProductSearch("红酒", {}, ALL_BRANDS, attention);
    expect(ranked.map(item => item.key)).toEqual([
      "spain-fidencio", "spain-marthu", "spain-romanico",
    ]);
  });

  it("下架或不可见的精选不会进入搜索结果", () => {
    const visible = new Set(Array.from(ALL_BRANDS).filter(slug => slug !== "spain"));
    expect(filterMibanProductSearch("酒", {}, visible).every(item => item.collectionSlug !== "spain")).toBe(true);
    const spanishHam = filterMibanProductSearch("西班牙火腿", {}, ALL_BRANDS);
    expect(spanishHam).toHaveLength(5);
    expect(spanishHam.every(item => item.categoryLabel === "西班牙火腿")).toBe(true);
    expect(getMibanProductBrandSlugs("酒", visible).has("spain")).toBe(false);
  });
});

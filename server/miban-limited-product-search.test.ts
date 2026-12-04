import { describe, expect, it } from "vitest";
import {
  MIBAN_PRODUCT_SEARCH_INDEX,
  applyMibanClassificationTags,
  filterMibanProductSearch,
  getMibanProductBrandSlugs,
} from "../shared/miban-limited-product-search";
import {
  MIBAN_PRODUCT_NUTRITION_ORDER,
  getMibanProductNutritionTags,
} from "../shared/miban-product-nutrition";

const ALL_BRANDS = new Set(MIBAN_PRODUCT_SEARCH_INDEX.map(item => item.collectionSlug));

describe("米伴限时商品级搜索", () => {
  it("索引中的商品与频道组合唯一，并覆盖贵州茅台、江海和广西", () => {
    const keys = MIBAN_PRODUCT_SEARCH_INDEX.map(item => `${item.key}:${item.collectionSlug}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(MIBAN_PRODUCT_SEARCH_INDEX.map(item => item.key)).toContain("jianghai-ganbei-yaozhu");
    expect(keys).toContain("moutai-feitian:guizhou");
    expect(ALL_BRANDS).toEqual(new Set([
      "guizhou", "herbalife", "tuoquetang", "lingchuang", "fruits", "midaniang", "spain", "wangka",
      "jianghai", "guangxi",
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
    const expectedWangka = MIBAN_PRODUCT_SEARCH_INDEX
      .filter(item => item.collectionSlug === "wangka" && item.categoryKeys.includes("宠物"))
      .map(item => item.key);
    expect(filterMibanProductSearch("猫粮", {}, ALL_BRANDS).map(item => item.key)).toEqual(expectedWangka);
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

  it("营养成分筛选返回带对应标签的商品，并可与品牌组合", () => {
    const protein = filterMibanProductSearch("", { nutrition: ["protein"] }, ALL_BRANDS);
    expect(protein).toHaveLength(16);
    expect(protein.every(item => item.nutritionKeys.includes("protein"))).toBe(true);
    expect(protein.map(item => item.key)).toContain("herbalife-protein-400g");
    expect(protein.map(item => item.key)).toContain("spain-ham-clover-white");
    expect(protein.map(item => item.key)).not.toContain("spain-romanico");
    expect(protein.map(item => item.key)).not.toContain("wangka-granatapet-surf-turf");

    const spanishProtein = filterMibanProductSearch(
      "",
      { brand: ["spain"], nutrition: ["protein"] },
      ALL_BRANDS
    );
    expect(spanishProtein).toHaveLength(5);
    expect(spanishProtein.every(item => item.collectionSlug === "spain")).toBe(true);
  });

  it("搜索营养成分名称可以命中所有带该标签的商品", () => {
    const results = filterMibanProductSearch("蛋白质", {}, ALL_BRANDS);
    expect(results).toHaveLength(16);
    expect(results.every(item => item.nutritionKeys.includes("protein"))).toBe(true);
    expect(filterMibanProductSearch("膳食纤维", {}, ALL_BRANDS)).toHaveLength(11);
    expect(filterMibanProductSearch("微量元素", {}, ALL_BRANDS)).toHaveLength(21);
  });

  it("七类营养都有商品，非人体营养商品不进入营养筛选", () => {
    for (const key of MIBAN_PRODUCT_NUTRITION_ORDER) {
      expect(filterMibanProductSearch("", { nutrition: [key] }, ALL_BRANDS).length).toBeGreaterThan(0);
    }
    const nutritionProducts = MIBAN_PRODUCT_SEARCH_INDEX.filter(
      item => getMibanProductNutritionTags(item).length > 0
    );
    expect(nutritionProducts).toHaveLength(45);
    for (const item of nutritionProducts) {
      expect(item.nutritionKeys).toEqual(getMibanProductNutritionTags(item));
      for (const key of item.nutritionKeys) {
        expect(MIBAN_PRODUCT_NUTRITION_ORDER).toContain(key);
      }
    }
    expect(filterMibanProductSearch("", { nutrition: ["protein"] }, ALL_BRANDS).map(item => item.key))
      .not.toContain("moutai-feitian");
  });

  it("后台手动分类会覆盖自动标签并立即影响筛选与品牌聚合", () => {
    const target = "wangka-granatapet-surf-turf";
    const tags = new Map([
      [target, { brand: ["france"], category: ["食品"], origin: ["法国"], use: ["送礼"], price: ["100-300元"] }],
    ]);
    const index = applyMibanClassificationTags(MIBAN_PRODUCT_SEARCH_INDEX, tags);
    const visible = new Set([...ALL_BRANDS, "france"]);

    expect(filterMibanProductSearch("", { category: ["食品"] }, visible, undefined, index)
      .some(item => item.key === target)).toBe(true);
    expect(filterMibanProductSearch("", { origin: ["法国"] }, visible, undefined, index)
      .some(item => item.key === target)).toBe(true);
    expect(filterMibanProductSearch("", { brand: ["france"] }, visible, undefined, index)
      .some(item => item.key === target)).toBe(true);
    expect(filterMibanProductSearch("", { category: ["宠物"] }, visible, undefined, index)
      .some(item => item.key === target)).toBe(false);
    expect(getMibanProductBrandSlugs("", visible, index).has("france")).toBe(true);
    expect(getMibanProductBrandSlugs("", visible, index).has("wangka")).toBe(true);
    expect(filterMibanProductSearch("", {}, new Set(["france"]), undefined, index)
      .some(item => item.key === target)).toBe(true);
    expect(filterMibanProductSearch("", {}, new Set(["wangka"]), undefined, index)
      .some(item => item.key === target)).toBe(false);
  });

  it("手动清空某一维度后不会回退到自动标签", () => {
    const target = "wangka-granatapet-surf-turf";
    const tags = new Map([[target, { category: [] }]]);
    const index = applyMibanClassificationTags(MIBAN_PRODUCT_SEARCH_INDEX, tags);
    expect(filterMibanProductSearch("", { category: ["宠物"] }, ALL_BRANDS, undefined, index)
      .some(item => item.key === target)).toBe(false);
  });

  it("后台新增的任意维度同样参与筛选与关键词搜索", () => {
    const target = "wangka-granatapet-surf-turf";
    const tags = new Map([[target, { "custom-efficacy": ["sleep"] }]]);
    const labels = new Map([["custom-efficacy:sleep", "助眠"]]);
    const index = applyMibanClassificationTags(MIBAN_PRODUCT_SEARCH_INDEX, tags, labels);
    expect(filterMibanProductSearch("", { "custom-efficacy": ["sleep"] }, ALL_BRANDS, undefined, index)
      .map(item => item.key)).toContain(target);
    expect(filterMibanProductSearch("", { "custom-efficacy": ["美白"] }, ALL_BRANDS, undefined, index)
      .map(item => item.key)).not.toContain(target);
    expect(filterMibanProductSearch("助眠", {}, ALL_BRANDS, undefined, index)
      .map(item => item.key)).toContain(target);
  });

  it("干贝同时归属江海与广西，无品牌筛选只展示一次并进入独立详情页", () => {
    const all = filterMibanProductSearch("干贝", {}, ALL_BRANDS);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      key: "jianghai-ganbei-yaozhu",
      collectionSlug: "jianghai",
      href: "/miban-jianghai/ganbei.html",
    });
    expect(all[0].categoryKeys).toEqual(["食品"]);

    expect(filterMibanProductSearch("干贝", { brand: ["jianghai"] }, ALL_BRANDS)[0].collectionSlug).toBe("jianghai");
    expect(filterMibanProductSearch("干贝", { brand: ["guangxi"] }, ALL_BRANDS)[0].collectionSlug).toBe("guangxi");
  });
});

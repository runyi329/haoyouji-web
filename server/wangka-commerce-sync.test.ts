import { describe, expect, it } from "vitest";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { mergeWangkaCommerceProducts } from "./miban-product-basics";

const KEY = "wangka-bubalicious-roe-sarna";

describe("旺咔主档与米伴目录统一", () => {
  it("名称、规格名、售价、上下架状态以主档为准", () => {
    const base = mibanLimitedProducts.find(product => product.key === KEY)!;
    const commerce = structuredClone(base);
    commerce.card.title = "统一后的商品名";
    commerce.detail.title = "统一后的商品名";
    commerce.status = "off_sale";
    commerce.skus[0].name = "统一后的规格名";
    commerce.skus[0].priceCny = 44.25;
    commerce.skus[0].active = false;

    const merged = mergeWangkaCommerceProducts([base], [commerce]);
    expect(merged).toHaveLength(1);
    expect(merged[0].card.title).toBe("统一后的商品名");
    expect(merged[0].detail.title).toBe("统一后的商品名");
    expect(merged[0].status).toBe("off_sale");
    expect(merged[0].skus[0]).toMatchObject({
      id: base.skus[0].id,
      name: "统一后的规格名",
      priceCny: 44.25,
      active: false,
    });
    expect(merged[0].skus[0].image).toBe(base.skus[0].image);
  });

  it("主档新增商品会追加到目录，不会丢失", () => {
    const base = mibanLimitedProducts.find(product => product.key === KEY)!;
    const extra = structuredClone(base);
    extra.key = "wangka-new-product";
    extra.card.title = "新商品";
    extra.detail.title = "新商品";
    extra.skus[0].id = "new-sku";
    extra.skus[0].name = "新规格";
    extra.skus[0].priceCny = 66;

    const merged = mergeWangkaCommerceProducts([base], [extra]);
    expect(merged.map(product => product.key)).toEqual([base.key, "wangka-new-product"]);
    expect(merged[1].skus[0].priceCny).toBe(66);
  });
});

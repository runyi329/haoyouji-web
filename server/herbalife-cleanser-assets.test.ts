import { describe, expect, it } from "vitest";
import {
  getMibanLimitedProduct,
  getMibanLimitedProductSku,
  mibanLimitedProducts,
} from "../shared/miban-limited-products";
import {
  getMibanLimitedCollectionSlugForPath,
  getMibanLimitedProductCollectionSlug,
} from "../shared/miban-limited-collections";
import {
  HERBALIFE_SKIN_PRODUCT_PRIORITY,
  prioritizeHerbalifeSkinProducts,
} from "../shared/miban-herbalife-skin";
import { herbalifeListBenefits } from "../shared/herbalife-list-benefits";
import { herbalifeListImageBounds } from "../shared/herbalife-list-image-bounds";
import { HERBALIFE_THEME } from "../shared/herbalife-theme";

const productKey = "herbalife-cleanser-147ml";
const productName = "康宝莱焕肤凝胶洁面乳";
const benefit = "洗卸合一 水润不紧绷";
const originalBase =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/cleanser-147ml/user-cleanser-20261203/";
// Fixed SHA-256 prefixes of the seven supplied posters, IMG_4976..IMG_4982.
// No attachment, external manifest or outside-repository fixture is read at runtime.
const detailImages = [
  "01-c19efed09367.jpg", // IMG_4976.JPG
  "02-abd7a0c13890.jpg", // IMG_4977.JPG
  "03-38b1f71132b3.jpg", // IMG_4978.JPG
  "04-cce3bffc9283.jpg", // IMG_4979.JPG
  "05-7ba335c64f7f.jpg", // IMG_4980.JPG
  "06-18f859aaac39.jpg", // IMG_4981.JPG
  "07-88234a06e8ae.jpg", // IMG_4982.JPG
].map(file => `${originalBase}${file}`);
const primaryImage = `${originalBase}08-f53d9b06bdf0.png`; // IMG_4975.PNG
const priority = ["herbalife-niacinamide-30ml", "herbalife-daycream-spf30-50ml", productKey];
const product = () => getMibanLimitedProduct(productKey)!;

describe("康宝莱焕肤凝胶洁面乳：授权147ml单瓶、八张原图与三款前端置顶", () => {
  it("publishes the exact name, 147ml specification, CNY 151 and unchanged confirmed label", () => {
    const item = product();
    expect(item).toMatchObject({ key: productKey, status: "on_sale", brand: "康宝莱", category: "智慧美肤" });
    expect(item.card.title).toBe(productName);
    expect(item.detail.title).toBe(productName);
    expect(item.card.subtitle).toContain("147ml");
    expect(item.detail.subtitle).toContain("147ml");
    expect(item.detail.description).toContain("净含量147ml");
    expect(item.card.badge).toBe(benefit);
    expect(item.detail.tags).toEqual(["洗卸合一", "水润不紧绷", "海外购"]);
    expect(herbalifeListBenefits[productKey]).toEqual({ label: benefit });
    expect(item.skus.map(sku => sku.priceCny)).toEqual([151]);
    expect(item.detail.sourceNote).toContain("151元人民币");
    expect(JSON.stringify(item)).not.toContain("150ml");
  });

  it("preserves all seven original posters in exact order and IMG_4975.PNG in every primary slot", () => {
    const item = product();
    expect(item.detail.detailImages).toEqual(detailImages);
    expect(item.detail.detailImages).toHaveLength(7);
    expect(item.detail.detailImagesCaption).toContain("商家提供");
    expect(item.card.image).toBe(primaryImage);
    expect(item.detail.productImage).toBe(primaryImage);
    expect(item.detail.heroImages).toEqual([primaryImage]);
    expect(item.skus).toHaveLength(1);
    expect(item.skus[0].image).toBe(primaryImage);
    expect(item.skus[0].heroImages).toEqual([primaryImage]);
    expect(item.skus[0].detailImages).toEqual(detailImages);
    expect(new Set([primaryImage, ...detailImages]).size).toBe(8);
    expect(item.detail.detailImages).not.toContain(primaryImage);
    for (const url of [item.card.image, ...item.detail.heroImages, ...detailImages]) {
      expect(url).toContain(originalBase);
      expect(new URL(url).protocol).toBe("https:");
      expect(new URL(url).search).toBe("");
    }
  });

  it("uses one active featured 147ml bottle SKU with the same native order policy as serum and daycream", () => {
    const item = product();
    expect(item.detail.skuSelectionLabel).toBe("规格");
    expect(item.skus).toHaveLength(1);
    expect(item.skus[0]).toMatchObject({
      id: "cleanser-147ml", name: "147ml/瓶", netContentText: "147ml", priceCny: 151,
      unitLabel: "瓶", quantityPerOrder: 1, maxPurchaseQty: 10, featured: true, active: true,
    });
    expect(getMibanLimitedProductSku(item, "cleanser-147ml")).toBe(item.skus[0]);
    expect(item.orderPolicy).toEqual({
      commissionEligible: false, allowAddressBook: true, allowFavorite: true, enableReview: false,
    });
    for (const key of priority.slice(0, 2)) expect(item.orderPolicy).toEqual(getMibanLimitedProduct(key)!.orderPolicy);
    expect(item.publicPreview).toBeUndefined();
    expect(item.hiddenFromStorefront).not.toBe(true);
  });

  it("retains overseas disclosure, appropriate daily washing, eye precautions and heavy-makeup guidance without guarantees", () => {
    const item = product();
    expect(item.detail.isOverseas).toBe(true);
    const disclosure = [...item.detail.logistics.map(entry => `${entry.title} ${entry.description}`),
      ...item.detail.notices.map(entry => `${entry.label} ${entry.text}`)].join(" ");
    expect(disclosure).toContain("海外购");
    expect(disclosure).toContain("消费者告知书");
    expect(disclosure).toContain("商品标签及标准可能与境内商品不同");
    expect(item.detail.sourceNote).toContain("商家提供");
    for (const phrase of ["每日早晚", "取适量", "湿润掌心", "轻揉起泡", "面部打圈按摩", "避开眼周", "清水冲洗干净", "日常淡妆和防晒", "浓妆建议先使用专门卸妆产品"]) {
      expect(item.detail.usage).toContain(phrase);
    }
    for (const phrase of ["仅供外用", "儿童无法接触处", "避免直接接触眼睛", "不慎入眼", "立即用清水冲洗"]) {
      expect(item.detail.warning).toContain(phrase);
    }
    expect(JSON.stringify(item)).not.toMatch(/(?:保证|绝不|零|无)刺激|100%|医学级|药用|根治/);
  });

  it("uses the existing Herbalife collection, checkout group, green theme and measured original alpha bounds", () => {
    const item = product();
    expect(item.checkoutGroupKey).toBe("herbalife-limited");
    expect(getMibanLimitedProductCollectionSlug(item)).toBe("herbalife");
    expect(item.card.theme).toEqual({ accent: HERBALIFE_THEME.primary, background: HERBALIFE_THEME.surfaceMuted });
    for (const path of [
      `/p/proj_hzxm2t/limited/${productKey}`,
      `/p/proj_hzxm2t/limited/${productKey}/buy?sku=cleanser-147ml&quantity=1`,
    ]) expect(getMibanLimitedCollectionSlugForPath(path, getMibanLimitedProduct)).toBe("herbalife");
    const measurement = herbalifeListImageBounds[productKey];
    expect(measurement).toEqual({ width: 750, height: 750, bounds: [284, 34, 182, 683] });
    const [x, y, width, height] = measurement.bounds;
    expect(x + width).toBeLessThanOrEqual(measurement.width);
    expect(y + height).toBeLessThanOrEqual(measurement.height);
    const scale = 128 / Math.max(width, height);
    expect(Math.max(width * scale, height * scale)).toBeCloseTo(128);
    expect(Math.min(width * scale, height * scale)).toBeGreaterThan(0);
    expect(mibanLimitedProducts).toHaveLength(54);
    const herbalife = mibanLimitedProducts.filter(p => p.brand === "康宝莱");
    expect(herbalife).toHaveLength(38);
    expect(herbalife.flatMap(p => p.skus)).toHaveLength(52);
    expect(mibanLimitedProducts.filter(p => p.key === productKey)).toHaveLength(1);
  });

  it("prioritizes exactly serum, daycream and cleanser with stable tail order, original references and no input mutation", () => {
    expect(HERBALIFE_SKIN_PRODUCT_PRIORITY).toEqual(priority);
    const items = ["other-b", productKey, "other-a", priority[1], "other-b", priority[0]]
      .map((key, index) => Object.freeze({ key, index }));
    const before = JSON.stringify(items);
    Object.freeze(items);
    const sorted = prioritizeHerbalifeSkinProducts(items);
    expect(sorted).not.toBe(items);
    expect(sorted.slice(0, 3).map(item => item.key)).toEqual(priority);
    expect(sorted.slice(3)).toEqual([items[0], items[2], items[4]]);
    expect(sorted).toEqual([items[5], items[3], items[1], items[0], items[2], items[4]]);
    for (const item of sorted) expect(items.includes(item)).toBe(true);
    expect(JSON.stringify(items)).toBe(before);
    const otherBrand = [{ key: "spain-b" }, { key: "spain-a" }];
    expect(prioritizeHerbalifeSkinProducts(otherBrand)).toEqual(otherBrand);
  });

  it("never injects missing or off-shelf products after the caller has filtered visibility and handles empty input", () => {
    const visible = [{ key: "other-z" }, { key: priority[1] }, { key: "other-y" }];
    const sorted = prioritizeHerbalifeSkinProducts(visible);
    expect(sorted.map(item => item.key)).toEqual([priority[1], "other-z", "other-y"]);
    expect(sorted).toHaveLength(visible.length);
    expect(sorted.some(item => [priority[0], productKey].includes(item.key))).toBe(false);
    const filtered = priority.map(key => ({ key, onSale: key !== productKey })).filter(item => item.onSale);
    expect(prioritizeHerbalifeSkinProducts(filtered).map(item => item.key)).toEqual(priority.slice(0, 2));
    const empty: Array<{ key: string }> = [];
    expect(prioritizeHerbalifeSkinProducts(empty)).toEqual([]);
    expect(prioritizeHerbalifeSkinProducts(empty)).not.toBe(empty);
  });
});

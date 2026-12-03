import { createHash } from "node:crypto";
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
import { herbalifeListBenefits } from "../shared/herbalife-list-benefits";
import { herbalifeListImageBounds } from "../shared/herbalife-list-image-bounds";
import { HERBALIFE_THEME } from "../shared/herbalife-theme";

const productKey = "herbalife-daycream-spf30-50ml";
const productName = "康宝莱水润日间防护面霜SPF30";
const benefit = "保湿+防晒 双效护肤";
const originalBase =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/daycream-spf30-50ml/user-daycream-20261203/";
// Fixed source SHA-256 prefixes in the asset plan's deduplicated order.
// IMG_4971.JPG is byte-identical to IMG_4970.JPG and is intentionally not repeated.
// No attachment, external manifest or outside-repository fixture is read at runtime.
const detailImages = [
  "01-159e966b1f5b.jpg", // IMG_4965.JPG
  "02-39c269a7ef4d.jpg", // IMG_4966.JPG
  "03-7ac4b1eb11d7.jpg", // IMG_4967.JPG
  "04-59d2c2720106.jpg", // IMG_4969.JPG
  "05-bdb960533dd6.jpg", // IMG_4970.JPG (also IMG_4971.JPG)
  "06-cccea0bf98b5.jpg", // IMG_4972.JPG
  "07-ca00d78db75d.jpg", // IMG_4973.JPG
].map(file => `${originalBase}${file}`);
const primaryImage = `${originalBase}08-dae16ee31b07.png`; // IMG_4964.PNG
// Canonical SHA-256 of all 52 pre-daycream products, including niacinamide,
// derived from the parent's catalog-before.json at baseline 0cbcc1efc54f374a2c647ee24b6d1559b8bb0ec5.
const originalCatalogSha256 = "345e1bbb56ba4d7b2172e536a6ba97f1672ac27cee2037b860722442d9877ee6";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(object).sort().map(key => [key, canonical(object[key])]));
  }
  return value;
}
const product = () => getMibanLimitedProduct(productKey)!;

describe("康宝莱水润日间防护面霜SPF30：仅授权第二款与去重原件", () => {
  it("publishes the exact name, CNY 209, 50ml specification and unchanged confirmed label", () => {
    const item = product();
    expect(item).toMatchObject({
      key: productKey,
      status: "on_sale",
      brand: "康宝莱",
      category: "智慧美肤",
    });
    expect(item.card.title).toBe(productName);
    expect(item.detail.title).toBe(productName);
    expect(item.card.subtitle).toContain("50ml");
    expect(item.detail.subtitle).toContain("50ml");
    expect(item.card.badge).toBe(benefit);
    expect(item.detail.description).toContain("HL/Skin 深润补水系列");
    expect(item.detail.description).toContain("SPF30 UVA/UVB广谱防晒");
    expect(item.detail.tags).toEqual(["保湿", "SPF30 UVA/UVB广谱防晒", "海外购"]);
    expect(herbalifeListBenefits[productKey]).toEqual({ label: benefit });
    expect(item.skus.map(sku => sku.priceCny)).toEqual([209]);
    expect(item.detail.sourceNote).toContain("209元人民币");
  });

  it("keeps all seven deduplicated original posters in exact order and uses the original PNG for every primary slot", () => {
    const item = product();
    expect(item.detail.detailImages).toEqual(detailImages);
    expect(item.detail.detailImages).toHaveLength(7);
    expect(new Set(item.detail.detailImages).size).toBe(7);
    expect(item.detail.detailImagesCaption).toContain("商家提供");
    expect(item.card.image).toBe(primaryImage);
    expect(item.detail.productImage).toBe(primaryImage);
    expect(item.detail.heroImages).toEqual([primaryImage]);
    expect(item.skus).toHaveLength(1);
    expect(item.skus[0].image).toBe(primaryImage);
    expect(item.skus[0].heroImages).toEqual([primaryImage]);
    expect(item.skus[0].detailImages).toEqual(detailImages);
    expect(item.detail.detailImages).not.toContain(primaryImage);
    for (const url of [item.card.image, ...item.detail.heroImages, ...detailImages]) {
      expect(url).toMatch(/^https:\/\/haoyouji-images-1396946788\.cos\.ap-shanghai\.myqcloud\.com\//);
      expect(url).toContain(originalBase);
      expect(new URL(url).search).toBe("");
    }
  });

  it("uses one active standard 50ml bottle SKU and preserves native quantity and order policy", () => {
    const item = product();
    expect(item.detail.skuSelectionLabel).toBe("规格");
    expect(item.skus).toHaveLength(1);
    expect(item.skus[0]).toMatchObject({
      id: "daycream-spf30-50ml",
      name: "50ml/瓶",
      netContentText: "50ml",
      priceCny: 209,
      unitLabel: "瓶",
      quantityPerOrder: 1,
      maxPurchaseQty: 10,
      featured: true,
      active: true,
    });
    expect(getMibanLimitedProductSku(item, "daycream-spf30-50ml")).toBe(item.skus[0]);
    expect(item.orderPolicy).toEqual({
      commissionEligible: false,
      allowAddressBook: true,
      allowFavorite: true,
      enableReview: false,
    });
    expect(item.orderPolicy).toEqual(getMibanLimitedProduct("herbalife-niacinamide-30ml")!.orderPolicy);
  });

  it("retains overseas disclosure and explicit sunscreen reapplication without exaggerated protection claims", () => {
    const item = product();
    expect(item.detail.isOverseas).toBe(true);
    const logistics = item.detail.logistics.map(entry => `${entry.title} ${entry.description}`).join(" ");
    const notices = item.detail.notices.map(entry => `${entry.label} ${entry.text}`).join(" ");
    expect(`${logistics} ${notices}`).toContain("海外购");
    expect(`${logistics} ${notices}`).toContain("消费者告知书");
    expect(`${logistics} ${notices}`).toContain("商品标签及标准可能与境内商品不同");
    expect(item.detail.sourceNote).toContain("商家提供");
    expect(item.detail.usage).toContain("每日早晨护肤最后一步");
    expect(item.detail.usage).toContain("清洁后的面部与颈部");
    expect(item.detail.usage).toContain("轻轻按压至吸收");
    expect(item.detail.usage).toContain("出门前至少15分钟涂抹");
    expect(item.detail.usage).toContain("每2小时补涂");
    expect(item.detail.usage).toContain("出汗或游泳后及时补涂");
    expect(item.detail.warning).toContain("仅供外用");
    expect(item.detail.warning).toContain("避免接触眼睛");
    expect(item.detail.warning).toContain("儿童无法接触处");
    expect(item.detail.warning).toContain("阳光过度暴晒会对健康造成严重伤害");
    expect(item.detail.warning).toContain("长时间户外活动需足量补涂或使用更高防护产品");
    expect(JSON.stringify(item)).not.toMatch(/8小时(?:不用|无需|免|不必)补(?:涂|防晒)|100%|绝不刺激|全天无需补涂/);
  });

  it("uses the existing Herbalife collection, checkout group, green theme and true alpha bounds within the 128px envelope", () => {
    const item = product();
    expect(item.checkoutGroupKey).toBe("herbalife-limited");
    expect(getMibanLimitedProductCollectionSlug(item)).toBe("herbalife");
    expect(item.card.theme).toEqual({ accent: HERBALIFE_THEME.primary, background: HERBALIFE_THEME.surfaceMuted });
    expect(item.card.theme).toEqual(getMibanLimitedProduct("herbalife-niacinamide-30ml")!.card.theme);
    for (const path of [
      `/p/proj_hzxm2t/limited/${productKey}`,
      `/p/proj_hzxm2t/limited/${productKey}/buy?sku=daycream-spf30-50ml&quantity=1`,
    ]) {
      expect(getMibanLimitedCollectionSlugForPath(path, getMibanLimitedProduct)).toBe("herbalife");
    }
    const measurement = herbalifeListImageBounds[productKey];
    expect(measurement).toEqual({ width: 750, height: 750, bounds: [260, 43, 230, 680] });
    const [x, y, width, height] = measurement.bounds;
    expect([measurement.width, measurement.height, x, y, width, height].every(Number.isFinite)).toBe(true);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(measurement.width);
    expect(y + height).toBeLessThanOrEqual(measurement.height);
    const scale = 128 / Math.max(width, height);
    expect(Math.max(width * scale, height * scale)).toBeCloseTo(128);
    expect(width * scale).toBeLessThanOrEqual(128);
    expect(height * scale).toBeLessThanOrEqual(128);
  });

  it("keeps the second authorized product and every field and order of all 52 previous products intact after cleanser addition", () => {
    expect(mibanLimitedProducts).toHaveLength(54);
    expect(mibanLimitedProducts.filter(item => item.key === productKey)).toHaveLength(1);
    expect(mibanLimitedProducts.at(-2)?.key).toBe(productKey);
    expect(mibanLimitedProducts.at(-1)?.key).toBe("herbalife-cleanser-147ml");
    const previousProducts = mibanLimitedProducts.filter(item => ![productKey, "herbalife-cleanser-147ml"].includes(item.key));
    expect(previousProducts).toHaveLength(52);
    expect(createHash("sha256").update(JSON.stringify(canonical(previousProducts))).digest("hex"))
      .toBe(originalCatalogSha256);
    const herbalife = mibanLimitedProducts.filter(item => item.brand === "康宝莱");
    expect(herbalife).toHaveLength(38);
    expect(herbalife.flatMap(item => item.skus)).toHaveLength(52);
    expect(herbalife.filter(item => item.category === "智慧美肤").map(item => item.key))
      .toEqual(["herbalife-niacinamide-30ml", productKey, "herbalife-cleanser-147ml"]);
    expect(new Set(mibanLimitedProducts.map(item => item.key)).size).toBe(54);
    expect(product().publicPreview).toBeUndefined();
    expect(product().hiddenFromStorefront).not.toBe(true);
  });
});

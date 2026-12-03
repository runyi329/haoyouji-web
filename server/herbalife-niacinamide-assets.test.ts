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

const productKey = "herbalife-niacinamide-30ml";
const benefit = "提亮肤色 改善皮肤屏障";
const originalBase =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/niacinamide-30ml/user-niacinamide-20261203/";
// Fixed source SHA-256 prefixes from the asset plan. Tests never open attachments
// or depend on the external plan/source paths at runtime.
const detailImages = [
  "01-520f2ea1cd7a.jpg", // IMG_4953.JPG
  "02-ea468ac52d44.jpg", // IMG_4954.JPG
  "03-d2df81300ca3.jpg", // IMG_4955.JPG
  "04-f39fb509e31f.jpg", // IMG_4957.JPG
  "05-4af219dfe874.jpg", // IMG_4958.JPG
  "06-7c0af754b324.jpg", // IMG_4960.JPG
  "07-408b436e322b.jpg", // IMG_4961.JPG
].map(file => `${originalBase}${file}`);
const primaryImage = `${originalBase}08-2e3229cc2aaf.png`; // IMG_4962.PNG
const originalHerbalifeKeys = [
  "herbalife-red-ginseng",
  "herbalife-herbal-tea-lemon",
  "herbalife-aloe-nutrition",
  "herbalife-protein-shake-portable",
  "herbalife-ningyouran-sleep-5in1",
  "herbalife-youth-protein-portable",
  "herbalife-protein-400g",
  "herbalife-left-carnitine-1309",
  "herbalife-fiber-1330",
  "herbalife-vitamin-b-1345",
  "herbalife-probiotic-1829",
  "herbalife-vitamin-c-1346",
  "herbalife-garden9-1229",
  "herbalife-fish-oil-l879",
  "herbalife-arginine-taurine-1398",
  "herbalife-cordyceps-1307",
  "herbalife-next-1316",
  "herbalife-next-l859",
  "herbalife-next-l858",
  "herbalife-next-l857",
  "herbalife-next-l849",
  "herbalife-next-1375",
  "herbalife-next-1409",
  "herbalife-next-1343",
  "herbalife-next-l862",
  "herbalife-next-l851",
  "herbalife-next-l860",
  "herbalife-next-l848",
  "herbalife-next-l863",
  "herbalife-next-1324",
  "herbalife-next-0267",
  "herbalife-next-1439",
  "herbalife-next-l882",
  "herbalife-next-l850",
  "herbalife-next-l855",
];

const product = () => getMibanLimitedProduct(productKey)!;

describe("康宝莱10%烟酰胺精华：仅授权30ml单瓶商品与用户原图", () => {
  it("publishes the exact product name, CNY 170 price and unmodified confirmed benefit", () => {
    const item = product();
    expect(item).toMatchObject({
      key: productKey,
      brand: "康宝莱",
      status: "on_sale",
      category: "智慧美肤",
    });
    expect(item.card.title).toBe("康宝莱10%烟酰胺精华");
    expect(item.detail.title).toBe("康宝莱10%烟酰胺精华");
    expect(item.card.subtitle).toContain("30ml");
    expect(item.detail.subtitle).toContain("30ml");
    expect(item.card.badge).toBe(benefit);
    expect(item.detail.tags).toEqual(expect.arrayContaining(["提亮肤色", "改善皮肤屏障"]));
    expect(herbalifeListBenefits[productKey].label).toBe(benefit);
    expect(herbalifeListBenefits[productKey].previewLabel).toBeUndefined();
    expect(item.skus.map(sku => sku.priceCny)).toEqual([170]);
  });

  it("retains all seven exact original posters in supplied order and the original primary image at every detail/SKU entry", () => {
    const item = product();
    expect(item.detail.detailImages).toEqual(detailImages);
    expect(item.detail.detailImages).toHaveLength(7);
    expect(item.detail.detailImagesCaption).toContain("商家提供");
    expect(item.detail.productImage).toBe(primaryImage);
    expect(item.detail.heroImages).toEqual([primaryImage]);
    expect(item.skus).toHaveLength(1);
    expect(item.skus[0].image).toBe(primaryImage);
    expect(item.skus[0].heroImages).toEqual([primaryImage]);
    expect(item.skus[0].detailImages).toEqual(detailImages);
    expect(item.detail.detailImages).not.toContain(primaryImage);
    // A separate list cutout is allowed, but must never replace the supplied originals.
    if (item.card.image !== primaryImage) {
      expect(item.detail.heroImages).not.toContain(item.card.image);
      expect(item.detail.detailImages).not.toContain(item.card.image);
      expect(item.skus[0].heroImages).not.toContain(item.card.image);
      expect(item.skus[0].detailImages).not.toContain(item.card.image);
    }
  });

  it("uses one standard 30ml bottle SKU and preserves the original order policy", () => {
    const item = product();
    expect(item.skus).toHaveLength(1);
    expect(item.detail.skuSelectionLabel).toBe("规格");
    expect(item.skus[0]).toMatchObject({
      id: "niacinamide-30ml",
      name: "30ml/瓶",
      netContentText: "30ml",
      priceCny: 170,
      unitLabel: "瓶",
      quantityPerOrder: 1,
      maxPurchaseQty: 10,
      active: true,
    });
    expect(getMibanLimitedProductSku(item, "niacinamide-30ml")).toBe(item.skus[0]);
    expect(item.orderPolicy).toEqual({
      commissionEligible: false,
      allowAddressBook: true,
      allowFavorite: true,
      enableReview: false,
    });
    expect(item.orderPolicy).toEqual(getMibanLimitedProduct("herbalife-red-ginseng")!.orderPolicy);
  });

  it("explicitly marks overseas purchase and retains cosmetics usage cautions and source disclosure", () => {
    const item = product();
    expect(item.detail.isOverseas).toBe(true);
    const logistics = item.detail.logistics.map(entry => `${entry.title} ${entry.description}`).join(" ");
    const notices = item.detail.notices.map(entry => `${entry.label} ${entry.text}`).join(" ");
    expect(`${logistics} ${notices}`).toMatch(/海外购|跨境/);
    expect(`${logistics} ${notices}`).toContain("消费者告知书");
    expect(`${logistics} ${notices}`).toContain("商品标签及标准可能与境内商品不同");
    expect(item.detail.sourceNote).toContain("商家提供");
    expect(item.detail.usage).toContain("日间使用后请做好防晒");
    expect(item.detail.warning).toMatch(/外用/);
    expect(item.detail.warning).toMatch(/眼/);
    expect(item.detail.warning).toMatch(/不适|刺激|过敏/);
  });

  it("belongs to the existing Herbalife collection and checkout group with valid same-key list measurements", () => {
    const item = product();
    expect(item.checkoutGroupKey).toBe("herbalife-limited");
    expect(getMibanLimitedProductCollectionSlug(item)).toBe("herbalife");
    for (const path of [
      `/p/proj_hzxm2t/limited/${productKey}`,
      `/p/proj_hzxm2t/limited/${productKey}/buy?sku=niacinamide-30ml&quantity=1`,
    ]) {
      expect(getMibanLimitedCollectionSlugForPath(path, getMibanLimitedProduct)).toBe("herbalife");
    }
    const measurement = herbalifeListImageBounds[productKey];
    expect(measurement).toBeDefined();
    expect(measurement.bounds).toHaveLength(4);
    const [x, y, width, height] = measurement.bounds;
    expect([measurement.width, measurement.height, x, y, width, height].every(Number.isFinite)).toBe(true);
    expect(measurement.width).toBeGreaterThan(0);
    expect(measurement.height).toBeGreaterThan(0);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(x + width).toBeLessThanOrEqual(measurement.width);
    expect(y + height).toBeLessThanOrEqual(measurement.height);
  });

  it("retains all 35 original identities plus only the three authorized skincare products", () => {
    const herbalife = mibanLimitedProducts.filter(item => item.brand === "康宝莱");
    const authorizedSkincareKeys = [productKey, "herbalife-daycream-spf30-50ml", "herbalife-cleanser-147ml"];
    expect(herbalife).toHaveLength(38);
    expect(herbalife.flatMap(item => item.skus)).toHaveLength(52);
    expect(herbalife.map(item => item.key).sort()).toEqual([...originalHerbalifeKeys, ...authorizedSkincareKeys].sort());
    expect(herbalife.filter(item => !originalHerbalifeKeys.includes(item.key)).map(item => item.key)).toEqual(authorizedSkincareKeys);
    expect(herbalife.filter(item => item.category === "智慧美肤").map(item => item.key)).toEqual(authorizedSkincareKeys);
    expect(mibanLimitedProducts.filter(item => item.key === productKey)).toHaveLength(1);
    expect(product().publicPreview).toBeUndefined();
    expect(product().hiddenFromStorefront).not.toBe(true);
  });
});

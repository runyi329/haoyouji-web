import { describe, expect, it } from "vitest";
import { getMibanLimitedProduct, mibanLimitedProducts } from "../shared/miban-limited-products";

const probioticBase =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/";
const probioticDetailPattern = new RegExp(
  `^${probioticBase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(0[1-9])-[a-f0-9]{12}\\.jpg$`,
);
const probioticCardImage =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/imported-20261204/herbalife-probiotic-1829/pack-332d49ab65.webp";
const probioticOriginalBase =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/";
const garden9Base =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/";

function allSkus() {
  return mibanLimitedProducts.flatMap(product => product.skus);
}

describe("益生菌 9 张用户详情原图", () => {
  it("uses nine absolute COS URLs in 01..09 order at product and SKU level", () => {
    const product = getMibanLimitedProduct("herbalife-probiotic-1829")!;
    const detailImages = product.detail.detailImages!;
    const sku = product.skus.find(item => item.id === "probiotic-1829-30g")!;

    expect(detailImages).toHaveLength(9);
    expect(detailImages).toEqual(sku.detailImages);
    expect(detailImages).toEqual(
      detailImages.map((url, index) => {
        expect(url).toMatch(probioticDetailPattern);
        expect(new URL(url).protocol).toBe("https:");
        expect(url).toContain(probioticBase);
        expect(url.slice(probioticBase.length, probioticBase.length + 2)).toBe(
          String(index + 1).padStart(2, "0"),
        );
        return url;
      }),
    );
    expect(product.detail.detailImagesCaption).toContain("商家提供");
  });

  it("preserves the existing card, product, hero, SKU image, price and specification", () => {
    const product = getMibanLimitedProduct("herbalife-probiotic-1829")!;
    const sku = product.skus.find(item => item.id === "probiotic-1829-30g")!;

    expect(product.card.image).toBe(probioticCardImage);
    expect(product.detail.heroImages).toEqual([
      `${probioticOriginalBase}01.jpg`,
      `${probioticOriginalBase}02.jpg`,
    ]);
    expect(product.detail.productImage).toBe(`${probioticOriginalBase}01.jpg`);
    expect(product.status).toBe("on_sale");
    expect(sku).toMatchObject({
      id: "probiotic-1829-30g",
      name: "30g",
      netContentText: "30g",
      priceCny: 269,
      image: `${probioticOriginalBase}01.jpg`,
      heroImages: [`${probioticOriginalBase}01.jpg`],
    });
  });

  it("keeps Garden9's six supplied images separate from the probiotic base", () => {
    const garden9 = getMibanLimitedProduct("herbalife-garden9-1229")!;
    const garden9Images = garden9.detail.detailImages!;

    expect(garden9Images).toHaveLength(6);
    expect(garden9Images.every(url => !url.includes("user-probiotic-20261202"))).toBe(true);
    expect(garden9Images.every(url => url.startsWith(garden9Base))).toBe(true);
  });

  it("keeps the catalog totals and Formula 1 image-pending split unchanged", () => {
    const herbalife = mibanLimitedProducts.filter(product => product.brand === "康宝莱");
    const nextHerbalife = herbalife.filter(product => product.key.startsWith("herbalife-next-"));
    const formula1 = getMibanLimitedProduct("herbalife-next-1316")!;
    const formula1SkusWithImages = formula1.skus.filter(sku => Boolean(sku.image));
    const formula1SkusPendingImages = formula1.skus.filter(sku => sku.packagingImagePending);

    expect(herbalife).toHaveLength(38);
    expect(allSkus().filter(sku => herbalife.some(product => product.skus.includes(sku)))).toHaveLength(52);
    expect(nextHerbalife).toHaveLength(19);
    expect(nextHerbalife.flatMap(product => product.skus)).toHaveLength(30);
    expect(formula1.detail.subtitle).toContain("11种口味");
    expect(formula1.skus).toHaveLength(11);
    expect(formula1SkusWithImages).toHaveLength(4);
    expect(formula1SkusPendingImages).toHaveLength(7);
  });
});

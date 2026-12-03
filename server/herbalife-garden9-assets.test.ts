import { describe, expect, it } from "vitest";
import { getMibanLimitedProduct, mibanLimitedProducts } from "../shared/miban-limited-products";

const base = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/";
const originals = [
  "01-68c0c39ced8a.jpg", "02-9ac4a375911c.jpg", "03-1d3ea6561961.jpg",
  "04-99446aad0e63.jpg", "05-9f126560163f.jpg", "06-6fdf47771d78.png",
].map(name => `${base}user-20261202/${name}`);

describe("Garden9 user-supplied original posters", () => {
  it("uses all six original COS images in the supplied order at product and SKU level", () => {
    const p = getMibanLimitedProduct("herbalife-garden9-1229")!;
    expect(p.detail.detailImages).toEqual(originals);
    expect(p.skus).toHaveLength(1);
    expect(p.skus[0].detailImages).toEqual(originals);
    expect(p.detail.detailImagesCaption).toContain("商家提供");
    expect(p.detail.detailImagesCaption).not.toContain("官网公开");
  });
  it("preserves the existing pack photo, purchase hero, price and active SKU", () => {
    const p = getMibanLimitedProduct("herbalife-garden9-1229")!;
    expect(p.card.image).toBe(`${base}01.png`);
    expect(p.detail.productImage).toBe(`${base}01.png`);
    expect(p.detail.heroImages).toEqual([`${base}01.png`, `${base}02.png`]);
    expect(p.skus[0]).toMatchObject({ id: "garden9-1229-120", priceCny: 460, active: true, image: `${base}01.png`, heroImages: [`${base}01.png`] });
  });
  it("keeps all sixteen products on sale and isolates the six new images to Garden9", () => {
    const products = mibanLimitedProducts.filter(p => p.brand === "康宝莱" && !p.key.startsWith("herbalife-next-") && !["herbalife-niacinamide-30ml", "herbalife-daycream-spf30-50ml", "herbalife-cleanser-147ml"].includes(p.key));
    expect(products).toHaveLength(16);
    expect(products.every(p => p.status === "on_sale" && p.skus.every(s => s.active))).toBe(true);
    expect(products.flatMap(p => p.skus)).toHaveLength(19);
    for (const p of products.filter(p => p.key !== "herbalife-garden9-1229")) {
      expect(JSON.stringify(p)).not.toContain("user-20261202");
    }
  });
});

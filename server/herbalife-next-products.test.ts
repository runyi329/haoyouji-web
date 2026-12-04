import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { mibanLimitedProducts, getMibanLimitedProduct, getMibanLimitedProductSku } from "../shared/miban-limited-products";
import { mibanNextHerbalifeProducts, HERBALIFE_NEXT_LIST_CARD_CSS } from "../shared/miban-herbalife-next";
import { herbalifeListBenefits } from "../shared/herbalife-list-benefits";
import { herbalifeListImageBounds } from "../shared/herbalife-list-image-bounds";

describe("approved next Herbalife catalog", () => {
  it("adds nineteen products and thirty SKUs while retaining the original sixteen", () => {
    expect(mibanNextHerbalifeProducts).toHaveLength(19);
    expect(mibanNextHerbalifeProducts.flatMap(p => p.skus)).toHaveLength(30);
    const all = mibanLimitedProducts.filter(p => p.brand === "康宝莱");
    expect(all).toHaveLength(38);
    expect(all.flatMap(p => p.skus)).toHaveLength(52);
    expect(all.filter(p => !p.key.startsWith("herbalife-next-") && !["herbalife-niacinamide-30ml", "herbalife-daycream-spf30-50ml", "herbalife-cleanser-147ml"].includes(p.key))).toHaveLength(16);
    expect(new Set(mibanLimitedProducts.map(p => p.key)).size).toBe(mibanLimitedProducts.length);
    for (const product of mibanNextHerbalifeProducts) {
      expect(product.status).toBe("on_sale");
      expect(product.publicPreview).toBeUndefined();
      expect(product.checkoutGroupKey).toBe("herbalife-limited");
      expect(product.card.image).toMatch(/^https:\/\/haoyouji-images-1396946788\.cos\.ap-shanghai\.myqcloud\.com\/miban-shebei\/herbalife\/imported-20261204\//);
      expect(product.orderPolicy.commissionEligible).toBe(false);
      expect(herbalifeListBenefits[product.key].label).toBeTruthy();
      expect(herbalifeListImageBounds[product.key].bounds).toHaveLength(4);
      for (const sku of product.skus) {
        expect(sku.active).toBe(true);
        expect(sku.priceCny).toBeGreaterThan(0);
        expect(sku.maxPurchaseQty).toBe(10);
        expect(getMibanLimitedProductSku(product, sku.id)).toBe(sku);
      }
    }
  });
  it("keeps all eleven Formula 1 flavors and only the four verified new package images", () => {
    const product = getMibanLimitedProduct("herbalife-next-1316")!;
    expect(product.card.title).toBe("蛋白混合饮料");
    expect(product.card.subtitle).toBe("Formula 1 · 550克 · 11种口味");
    expect(product.skus).toHaveLength(11);
    expect(product.skus.every(s => s.priceCny === 363)).toBe(true);
    expect(product.skus.filter(s => s.image).map(s => s.id).sort()).toEqual(["cn-l861", "cn-l842", "cn-010k", "cn-1927"].sort());
    expect(product.skus.filter(s => s.packagingImagePending)).toHaveLength(7);
    expect(product.skus.find(s => s.featured)?.id).toBe("cn-010k");
    expect(product.skus.every(s => typeof s.usage === "string" && s.usage.length > 0)).toBe(true);
    expect(product.detail.factSheet!.items.some(i => i.label.includes("文号"))).toBe(false);
    expect(HERBALIFE_NEXT_LIST_CARD_CSS).toContain("width:158px!important");
    expect(HERBALIFE_NEXT_LIST_CARD_CSS).toContain(".hfl-copy{width:53%}");
    expect(JSON.stringify(mibanNextHerbalifeProducts)).not.toContain("/manus-storage/");
  });
  it("preserves both companion package prices and the previously excluded additions", () => {
    const pro = getMibanLimitedProduct("herbalife-next-1409")!;
    expect(pro.skus.map(s => s.priceCny).sort((a, b) => a - b)).toEqual([353, 1045]);
    expect(mibanNextHerbalifeProducts.some(p => /蛋糕|奶昔随享|奶昔易享|芦荟|草本浓缩茶/.test(p.card.title))).toBe(false);
    expect(getMibanLimitedProduct("herbalife-aloe-nutrition")?.status).toBe("on_sale");
    expect(getMibanLimitedProduct("herbalife-protein-shake-portable")?.status).toBe("on_sale");
    expect(getMibanLimitedProduct("herbalife-herbal-tea-lemon")?.status).toBe("on_sale");
    expect(getMibanLimitedProduct("herbalife-garden9-1229")?.detail.detailImages).toHaveLength(6);
  });
  it("keeps native purchase routing and pending-image treatment without altering wallet submission", () => {
    const detail = readFileSync(new URL("../client/src/pages/miban/HerbalifeRedGinsengDetail.tsx", import.meta.url), "utf8");
    expect(detail).toContain("selectedSku.packagingImagePending");
    expect(detail).toContain("selectedSku?.usage ?? currentProduct?.detail.usage");
    expect(detail).toContain("createOrder.mutate(input, callbacks)");
    expect(detail).toContain("paymentQuoteToken: preparedPayment.paymentQuoteToken");
    expect(detail).toContain("invoiceRequest: invoice.invoiceRequest");
  });
});

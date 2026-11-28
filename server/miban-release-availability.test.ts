import { describe, it, expect } from "vitest";
import { applyMibanLimitedInventoryReadiness, buildMibanLimitedPublicAvailability } from "./miban-limited-collections";
import { productBasicsSkuSchema } from "../shared/miban-product-basics";
import { mibanLimitedProducts } from "../shared/miban-limited-products";

const product = { key: "herbalife-red-ginseng", brand: "康宝莱", status: "on_sale", skus: [{ id: "sku", active: true }] };
const state = new Map([[`${product.key}:sku`, { isActive: true, stockQty: 5 }]]);
const active = new Map([["herbalife", true]]);
const ready = { productKey: product.key, skuId: "sku", isOnSale: true, stockQty: 5, inventoryConfirmation: "ready_finite" as const };

describe("release merge: collection visibility and verified inventory remain independent", () => {
  it("a visible active collection only sells when both projections permit it", () => {
    const rows = buildMibanLimitedPublicAvailability([product], state, active, null);
    expect(applyMibanLimitedInventoryReadiness(rows, [ready])).toMatchObject([{ isOnSale: true, stockQty: 5, inventoryConfirmation: "ready_finite" }]);
  });
  it("missing physical readiness never becomes a zero or a sale", () => {
    const rows = buildMibanLimitedPublicAvailability([product], state, active, null);
    expect(applyMibanLimitedInventoryReadiness(rows, [])).toMatchObject([{ isOnSale: false, stockQty: null, inventoryConfirmation: "pending_check" }]);
  });
  it("a pending physical check blocks even an otherwise active SKU", () => {
    const rows = buildMibanLimitedPublicAvailability([product], state, active, null);
    expect(applyMibanLimitedInventoryReadiness(rows, [{ ...ready, isOnSale: false, inventoryConfirmation: "pending_check" }])[0].isOnSale).toBe(false);
  });
  it("an administrator may inspect an off-shelf collection but cannot buy it", () => {
    const rows = buildMibanLimitedPublicAvailability([product], state, new Map([["herbalife", false]]), { role: "super_admin" });
    expect(applyMibanLimitedInventoryReadiness(rows, [ready])).toMatchObject([{ isOffShelf: true, isOnSale: false }]);
  });
  it("ordinary viewers do not regain hidden rows from the readiness projection", () => {
    const rows = buildMibanLimitedPublicAvailability([product], state, new Map([["herbalife", false]]), { role: "user" });
    expect(applyMibanLimitedInventoryReadiness(rows, [ready])).toEqual([]);
  });
  it("a readiness result for another SKU cannot activate this one", () => {
    const rows = buildMibanLimitedPublicAvailability([product], state, active, null);
    expect(applyMibanLimitedInventoryReadiness(rows, [{ ...ready, skuId: "different" }])).toMatchObject([{ isOnSale: false, stockQty: null }]);
  });
  it("a draft product stays off shelf for administrators even with a physical count", () => {
    const rows = buildMibanLimitedPublicAvailability([{ ...product, status: "draft" }], state, active, { role: "super_admin" });
    expect(applyMibanLimitedInventoryReadiness(rows, [ready])[0].isOnSale).toBe(false);
  });
  it("the remote Spain ham unit remains editable without dropping existing units", () => {
    const ham = mibanLimitedProducts.find(p => p.skus.some(sku => sku.unitLabel === "只"));
    expect(ham).toBeDefined();
    const sku = ham!.skus.find(s => s.unitLabel === "只")!;
    expect(productBasicsSkuSchema.parse({ id: sku.id, name: sku.name, subtitle: sku.subtitle, netContentText: sku.netContentText, priceCny: sku.priceCny, quantityPerOrder: sku.quantityPerOrder, unitLabel: sku.unitLabel, maxPurchaseQty: sku.maxPurchaseQty, active: false }).unitLabel).toBe("只");
  });
});

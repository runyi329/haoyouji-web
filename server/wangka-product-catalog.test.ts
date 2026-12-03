import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { LimitedProduct } from "../shared/miban-limited-products";

// All service I/O is replaced before import. No server, real connection, seed or order is run.
const offline = vi.hoisted(() => ({
  products: [] as LimitedProduct[],
  states: [] as Array<{ product_key: string; sku_id: string; is_active: number; stock_qty: number }>,
  queries: [] as string[],
  connection: null as null | { execute(sql: string): Promise<unknown>; end(): Promise<void> },
}));
const forbidden = () => { throw new Error("REAL DATABASE / WALLET / INFRASTRUCTURE FORBIDDEN IN OFFLINE CATALOG TEST"); };
vi.mock("./db", () => ({
  getDbConnection: async () => offline.connection,
  getDbTransactionConnection: () => { throw new Error("REAL TRANSACTION FORBIDDEN"); },
}));
vi.mock("./wallet-funding-guard", () => ({ withGlobalWalletTransaction: () => { throw new Error("WALLET FORBIDDEN"); } }));
vi.mock("./miban-architecture-d08-runtime", () => ({ readyD08Benefits: () => { throw new Error("INFRASTRUCTURE FORBIDDEN"); } }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "wangka-offline-only-test-secret-not-for-production" } }));
vi.mock("./miban-product-basics", () => ({ getResolvedMibanLimitedProducts: async () => structuredClone(offline.products) }));

import { getMibanLimitedProduct, getMibanLimitedProductSku, mibanLimitedProducts } from "../shared/miban-limited-products";
import { WANGKA_ASSETS } from "../shared/wangka-selection-assets";
import { getMibanLimitedBrandBySlug, WANGKA_THEME } from "../shared/miban-limited-brand-config";
import { getMibanLimitedProductCollectionSlug } from "../shared/miban-limited-collections";
import { mibanProductPriceToCents, productBasicsSkuSchema, toProductBasicsSku } from "../shared/miban-product-basics";
import { isD19PhysicalQuotaSellable, prepareD19PhysicalQuotaSave } from "../shared/miban-architecture-d19-physical-quota";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { getMibanBenefitQuote, assertMibanBenefitQuote } from "./miban-benefits";
import { applyMibanLimitedInventoryReadiness, buildMibanLimitedPublicAvailability } from "./miban-limited-collections";

const KEY = "wangka-granatapet-surf-turf";
const SKU = "surf-turf-beef-seafood-200g";
const product = () => getMibanLimitedProduct(KEY)!;
const cart = (quantity = 1) => [{ productKey: KEY, skuId: SKU, quantity }];
const posters = () => [WANGKA_ASSETS.detail01, WANGKA_ASSETS.detail02, WANGKA_ASSETS.detail03, WANGKA_ASSETS.detail04];

// Explicitly synthetic evidence is confined to a fresh test clone, never the production catalog.
function reviewedOfflineProduct(): LimitedProduct {
  const clone = structuredClone(product());
  clone.skus = prepareD19PhysicalQuotaSave(clone.skus, clone.skus.map(sku => ({
    ...sku,
    physicalQuota: {
      mode: "independent_packaging" as const,
      allocationKey: "QA_SYNTHETIC_ONLY:wangka-surf-turf",
      sourceReference: "QA_SYNTHETIC_ONLY: offline source evidence",
      sourceConfirmed: true,
    },
  })), { id: 1, role: "super_admin" }, [{ skuId: SKU, reference: "QA_SYNTHETIC_ONLY: offline platform review" }], 1);
  return clone;
}

beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "wangka-offline-only-test-secret-not-for-production");
  offline.products = [reviewedOfflineProduct()];
  offline.states = [{ product_key: KEY, sku_id: SKU, is_active: 1, stock_qty: 20 }];
  offline.queries = [];
  offline.connection = {
    async execute(sql: string) {
      offline.queries.push(sql);
      if (!sql.trim().startsWith("SELECT ")) return forbidden();
      if (sql.includes("FROM miban_benefit_rules")) return [[]];
      if (sql.includes("FROM miban_limited_collection_state")) return [[{ slug: "wangka", is_active: 1 }]];
      if (sql.includes("FROM miban_limited_sku_state")) return [structuredClone(offline.states)];
      throw new Error(`UNEXPECTED OFFLINE SQL: ${sql}`);
    },
    async end() {},
  };
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("approved Wangka GranataPet purchase catalog", () => {
  it("registers exactly one Wangka product and one confirmed flavor/size, without other reference cans", () => {
    expect(mibanLimitedProducts.filter(p => p.brand === getMibanLimitedBrandBySlug("wangka")!.brand).map(p => p.key)).toEqual([KEY]);
    expect(mibanLimitedProducts.filter(p => p.key === KEY)).toHaveLength(1);
    expect(new Set(mibanLimitedProducts.map(p => p.key)).size).toBe(mibanLimitedProducts.length);
    expect(product()).toMatchObject({ status: "on_sale", brand: "旺咔", checkoutGroupKey: "wangka-limited", category: "成猫主食罐" });
    expect(product().publicPreview).not.toBe(true);
    expect(product().skus.map(s => s.id)).toEqual([SKU]);
    expect(getMibanLimitedProductCollectionSlug(product())).toBe("wangka");
    expect(supplierProductPermissionIdentities().find(p => p.productKey === KEY)).toEqual({ productKey: KEY, seriesKey: "wangka" });
  });

  it("keeps CNY 45 per 200g can, quantity 1 and the existing 10-per-order cap, not a stock claim", () => {
    const sku = getMibanLimitedProductSku(product(), SKU)!;
    expect(sku).toBe(product().skus[0]);
    expect(sku).toMatchObject({ priceCny: 45, quantityPerOrder: 1, unitLabel: "罐", netContentText: "200g/罐", maxPurchaseQty: 10, active: true });
    expect(mibanProductPriceToCents(sku.priceCny)).toBe(4500);
    expect(sku.maxPurchaseQty).toBe(getMibanLimitedProduct("herbalife-aloe-nutrition")!.skus[0].maxPurchaseQty);
    for (const key of ["stockQty", "stock", "inventory", "priceUsdt", "marketPriceCny"]) expect(sku).not.toHaveProperty(key);
    expect(getMibanLimitedProductSku(product(), "unknown-sku")).toBeUndefined();
    expect(getMibanLimitedProductSku(product(), "surf-turf-beef-seafood-400g")).toBeUndefined();
    expect(getMibanLimitedProductSku({ ...product(), skus: [{ ...sku, active: false }] }, SKU)).toBeUndefined();
  });

  it("round-trips the can unit through the existing runtime basics schema needed for controlled D19 review", () => {
    // If the runtime enum still lacks 罐, this intentionally identifies the separate activation blocker.
    const parsed = productBasicsSkuSchema.parse(toProductBasicsSku(product().skus[0]));
    expect(parsed.unitLabel).toBe("罐");
    expect(parsed.priceCny).toBe(45);
  });

  it("uses the official packaging card, separate detail hero and all four posters in order", () => {
    const p = product();
    expect(p.card.image).toBe(WANGKA_ASSETS.official);
    expect(p.card.theme).toEqual({ accent: WANGKA_THEME.primary, background: WANGKA_THEME.surfaceMuted });
    expect(p.detail.productImage).toBe(WANGKA_ASSETS.card);
    expect(p.detail.heroImages).toEqual([WANGKA_ASSETS.card]);
    expect(p.detail.detailImages).toEqual(posters());
    expect(p.skus[0].image).toBe(WANGKA_ASSETS.official);
    expect(p.skus[0].heroImages).toEqual([WANGKA_ASSETS.card]);
    expect(p.skus[0].detailImages).toEqual(posters());
    expect(posters()).toHaveLength(4);
  });

  it("keeps confirmed food facts, domestic order policy and neutral fulfillment without unknown claims", () => {
    const p = product();
    const content = JSON.stringify(p);
    for (const fact of ["GranataPet", "DeliCATessen", "Summer Edition", "Surf'n'Turf", "牛肉60%", "海鲜10%", "成猫全价湿粮", "Pâté肉泥", "德国制造"]) expect(content).toContain(fact);
    for (const phrase of ["保质期", "批次", "包邮", "运费", "海外直邮", "保证清关", "官方授权", "治疗", "预防疾病", "库存充足"]) expect(content).not.toContain(phrase);
    expect(p.detail.isOverseas).not.toBe(true);
    expect(p.orderPolicy).toEqual(getMibanLimitedProduct("herbalife-aloe-nutrition")!.orderPolicy);
    expect(p.orderPolicy.commissionEligible).toBe(false);
    expect(p.detail.logistics).toEqual([
      { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
      { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
    ]);
  });
});

describe("Wangka offline price authority and quantity validation via public quote helpers", () => {
  it.each([[1, 4500], [10, 45000]])("prices %i can(s) from the shared SKU at %i cents", async (quantity, total) => {
    const quote = await getMibanBenefitQuote(7, cart(quantity));
    expect(quote.result.originalCents).toBe(total);
    expect(quote.result.totalCents).toBe(total);
    expect(quote.result.lines).toEqual([{ productKey: KEY, skuId: SKU, quantity, originalCents: total, totalCents: total }]);
    expect(quote.result.consumedRuleIds).toEqual([]);
    expect(offline.queries.every(sql => sql.startsWith("SELECT "))).toBe(true);
  });

  it.each([0, -1, 0.5, 11, 20, 21, NaN, Infinity])("rejects quantity %s without orders or writes", async quantity => {
    await expect(getMibanBenefitQuote(7, cart(quantity))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(offline.queries.every(sql => sql.startsWith("SELECT "))).toBe(true);
  });

  it("discards browser-supplied unit/total prices and keeps the server catalog price", async () => {
    const submitted = [{ ...cart(2)[0], priceCny: 0.01, activityPriceCny: 0.01, unitPriceCny: 0.01, totalCny: 0.02, maxPurchaseQty: 999, unitLabel: "盒" }];
    const quote = await getMibanBenefitQuote(7, submitted);
    expect(quote.result.originalCents).toBe(9000);
    expect(quote.result.totalCents).toBe(9000);
    const payload = JSON.parse(Buffer.from(quote.quoteToken.split(".")[0], "base64url").toString("utf8"));
    expect(payload.cart).toEqual(cart(2));
    expect(payload.cart[0]).not.toHaveProperty("priceCny");
  });

  it("revalidates a signed quote against current catalog prices rather than trusting the old amount", async () => {
    const quote = await getMibanBenefitQuote(7, cart(2));
    await expect(assertMibanBenefitQuote(offline.connection!, 7, cart(2), "once", quote.quoteToken, quote.result)).resolves.toMatchObject({ totalCents: 9000 });
    offline.products[0].skus[0].priceCny = 46;
    await expect(assertMibanBenefitQuote(offline.connection!, 7, cart(2), "once", quote.quoteToken, quote.result)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(product().skus[0].priceCny).toBe(45);
  });

  it("rejects unknown flavors/sizes, inactive SKU, duplicate lines and unsupported annual orders", async () => {
    await expect(getMibanBenefitQuote(7, [{ ...cart()[0], skuId: "other-flavor" }])).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(getMibanBenefitQuote(7, [...cart(), ...cart()])).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(getMibanBenefitQuote(7, cart(), "annual")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    offline.products[0].skus[0].active = false;
    await expect(getMibanBenefitQuote(7, cart())).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("does not infer sale readiness, reviewed physical quota or unlimited inventory from static on_sale", async () => {
    expect(product().skus[0].physicalQuota).toBeUndefined();
    expect(isD19PhysicalQuotaSellable(product().skus[0], 20)).toBe(false);
    expect(isD19PhysicalQuotaSellable(offline.products[0].skus[0], -1)).toBe(false);
    const collections = new Map([["wangka", true]]);
    expect(buildMibanLimitedPublicAvailability([product()], new Map(), collections, null)).toEqual([]);
    const rows = buildMibanLimitedPublicAvailability([product()], new Map([[`${KEY}:${SKU}`, { isActive: true, stockQty: 20 }]]), collections, null);
    expect(applyMibanLimitedInventoryReadiness(rows, [])[0]).toMatchObject({ isOnSale: false, inventoryConfirmation: "pending_check", stockQty: null });
    expect(applyMibanLimitedInventoryReadiness(rows, [{ productKey: KEY, skuId: SKU, isOnSale: false, stockQty: 20, inventoryConfirmation: "pending_check" }])[0].isOnSale).toBe(false);
    offline.products = [structuredClone(product())];
    await expect(getMibanBenefitQuote(7, cart())).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

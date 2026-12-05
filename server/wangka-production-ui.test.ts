import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { Router } from "wouter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMibanLimitedProduct, type LimitedProduct } from "../shared/miban-limited-products";
import { getMibanLimitedCollectionSlugForPath } from "../shared/miban-limited-collections";
import { WANGKA_ASSETS } from "../shared/wangka-selection-assets";
import { cnyToU } from "../client/src/pages/miban/useMibanUsdtCnyRate";

/**
 * OFFLINE ONLY. Execute the actual production page, canonical catalog, collection hook and cnyToU.
 * Query results below are explicitly synthetic test inputs, NOT production API,
 * identity, physical stock, wallet, payment or order evidence. No backend/DB/browser.
 * SSR uses React normally. The leaf harness executes real handlers with hook slots;
 * it does not claim DOM dispatch, hydration, browser layout or React scheduling.
 */
const boundary = vi.hoisted(() => ({
  active: null as any,
  baseProduct: null as any,
  path: "/p/proj_hzxm2t/limited/wangka-granatapet-surf-turf",
  user: null as any,
  catalog: null as any,
  collections: null as any,
  availability: null as any,
  prices: null as any,
  afGiftBadge: null as any,
  calls: vi.fn(),
  addItem: vi.fn(),
  navigate: vi.fn(),
  info: vi.fn(),
  network: vi.fn(),
}));
vi.mock("../shared/miban-limited-products", async () => {
  const actual = await vi.importActual<typeof import("../shared/miban-limited-products")>("../shared/miban-limited-products");
  boundary.baseProduct = actual.getMibanLimitedProduct("wangka-granatapet-surf-turf");
  return { ...actual, getMibanLimitedProduct: (key: string) => boundary.catalog === null
    ? actual.getMibanLimitedProduct(key)
    : boundary.catalog.data?.products.find((p: any) => p.key === key) };
});
vi.mock("../client/src/pages/miban/useMibanProductCatalog", async () => {
  const { mibanLimitedProducts } = await vi.importActual<typeof import("../shared/miban-limited-products")>("../shared/miban-limited-products");
  return {
    useMibanProductCatalog: () => {
      const query = boundary.catalog;
      const products = query?.data?.products ?? mibanLimitedProducts;
      const ready = Boolean(query?.data?.revision) && !query?.isPending && !query?.isError && !query?.isFetching;
      return {
        products,
        getProduct: (key: string) => products.find((product: any) => product.key === key),
        revision: query?.data?.revision ?? "display-template-only",
        paymentRevision: `${query?.data?.revision ?? "display-template-only"}:${ready ? "ready" : "blocked"}`,
        ready,
        hasCatalog: Boolean(query?.data),
        isLoading: Boolean(query?.isPending || query?.isFetching),
        isError: Boolean(query?.isError),
        statusMessage: ready ? "" : query?.isError ? "商品资料加载失败，请刷新后再购买" : "商品资料加载中，暂不可购买",
        refetch: () => undefined,
      };
    },
  };
});
vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useState: (value: any) => boundary.active ? boundary.active.useState(value) : actual.useState(value),
    useRef: (value: any) => boundary.active ? boundary.active.useRef(value) : actual.useRef(value),
    useMemo: (fn: any, deps: any) => boundary.active ? boundary.active.useMemo(fn, deps) : actual.useMemo(fn, deps),
    useCallback: (fn: any, deps: any) => boundary.active ? boundary.active.useMemo(() => fn, deps) : actual.useCallback(fn, deps),
    useEffect: (fn: any, deps: any) => boundary.active ? boundary.active.useEffect(fn, deps) : actual.useEffect(fn, deps),
  };
});
vi.mock("wouter", async () => ({
  ...await vi.importActual<typeof import("wouter")>("wouter"),
  useLocation: () => [boundary.path, boundary.navigate],
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: boundary.user, loading: false }) }));
vi.mock("sonner", () => ({ toast: { info: boundary.info } }));
vi.mock("../client/src/pages/miban/NavBar", () => ({ MibanWalletAvatarGroup: () => null }));
vi.mock("../client/src/pages/miban/LimitedProductCart", () => ({
  useLimitedProductCart: () => ({ addItem: boundary.addItem }),
  LimitedCartButton: () => null, // The original overlay is outside this page-only regression.
}));
vi.mock("@/lib/trpc", () => {
  const transport = (parts: string[] = []): any => new Proxy(() => undefined, {
    get: (_, key: string) => transport([...parts, key]),
    apply: (_, __, args) => {
      const operation = parts.join(".");
      boundary.calls(operation, ...args);

      if (operation === "getCryptoPrices.useQuery") return boundary.prices;
      if (operation === "limitedProduct.publicAfGiftBadge.useQuery") return boundary.afGiftBadge;
      throw new Error(`Forbidden offline API/write: ${operation}`);
    },
  });
  return { trpc: transport() };
});
vi.mock("../client/src/pages/miban/mibanTrpc", () => {
  const transport = (parts: string[] = []): any => new Proxy(() => undefined, {
    get: (_, key: string) => transport([...parts, key]),
    apply: (_, __, args) => {
      const operation = parts.join(".");
      boundary.calls(operation, ...args);
      if (operation === "limitedProduct.publicCollections.useQuery") return boundary.collections;
      if (operation === "limitedProduct.publicAvailability.useQuery") return boundary.availability;
      if (operation === "limitedProduct.publicAfGiftBadge.useQuery") return boundary.afGiftBadge;
      throw new Error(`Forbidden offline miban API/write: ${operation}`);
    },
  });
  return { mtrpc: transport() };
});

import { WangkaProductDetail, WangkaProductList } from "../client/src/pages/miban/WangkaSelection";

const KEY = "wangka-granatapet-surf-turf";
const SKU = "surf-turf-beef-seafood-200g";
const BASE = "/p/proj_hzxm2t";
const LIST = `${BASE}/limited/wangka`;
const DETAIL = `${BASE}/limited/${KEY}`;
const fixtureProduct = () => boundary.catalog.data.products[0] as LimitedProduct;
const fixtureSku = () => fixtureProduct().skus[0];
const posters = [WANGKA_ASSETS.detail01, WANGKA_ASSETS.detail02, WANGKA_ASSETS.detail03, WANGKA_ASSETS.detail04];
const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const pageSource = () => source("../client/src/pages/miban/WangkaSelection.tsx");
const appSource = () => source("../client/src/pages/miban/MibanApp.tsx");

function nodes(node: any, predicate: (value: any) => boolean): any[] {
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, predicate));
  if (!React.isValidElement(node)) return [];
  return [...(predicate(node) ? [node] : []), ...nodes((node.props as any).children, predicate)];
}
function text(node: any): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (React.isValidElement(node)) return text((node.props as any).children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}
function one(tree: any, predicate: (node: any) => boolean) {
  const found = nodes(tree, predicate);
  expect(found).toHaveLength(1);
  return found[0];
}
const byId = (tree: any, id: string) => one(tree, node => node.props["data-testid"] === id);
const byLabel = (tree: any, label: string) => one(tree, node => node.props["aria-label"] === label);
const byClass = (tree: any, name: string) => one(tree, node => (node.props.className ?? "").split(" ").includes(name));
const equalDeps = (a: any[], b: any[]) => Boolean(a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i])));
const harnesses: any[] = [];
function harness(render = WangkaProductDetail) {
  const slots: any[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  let dirty = false;
  const h = {
    useState(initial: any) {
      const i = cursor++;
      if (!(i in slots)) {
        slots[i] = { value: typeof initial === "function" ? initial() : initial };
        slots[i].set = (next: any) => {
          const value = typeof next === "function" ? next(slots[i].value) : next;
          if (!Object.is(value, slots[i].value)) { slots[i].value = value; dirty = true; }
        };
      }
      return [slots[i].value, slots[i].set];
    },
    useRef(initial: any) { const i = cursor++; return slots[i] ?? (slots[i] = { current: initial }); },
    useMemo(fn: any, deps: any[]) {
      const i = cursor++;
      if (!(i in slots) || !equalDeps(slots[i].deps, deps)) slots[i] = { value: fn(), deps };
      return slots[i].value;
    },
    useEffect(fn: any, deps: any[]) {
      const i = cursor++;
      if (!(i in slots) || !equalDeps(slots[i].deps, deps)) effects.push(() => {
        slots[i]?.cleanup?.();
        slots[i] = { deps, cleanup: fn() };
      });
    },
    render(): any {
      let tree: any;
      for (let pass = 0; pass < 10; pass++) {
        cursor = 0; effects = []; dirty = false;
        boundary.active = h;
        try { tree = render({ productKey: KEY }); } finally { boundary.active = null; }
        effects.forEach(effect => effect());
        if (!dirty) return tree;
      }
      throw new Error("Offline hook fixture did not settle");
    },
    clickId(id: string) { byId(h.render(), id).props.onClick(); return h.render(); },
    step(label: string) {
      const button = byLabel(h.render(), label);
      if (!button.props.disabled) button.props.onClick();
      return h.render();
    },
    cleanup() { slots.forEach(slot => slot?.cleanup?.()); },
  };
  harnesses.push(h);
  return h;
}
function expectBlocked(h = harness()) {
  const tree = h.render();
  for (const id of ["wangka-buy-now", "wangka-bottom-buy", "wangka-add-to-cart"]) {
    expect(byId(tree, id).props.disabled).toBe(true);
    byId(tree, id).props.onClick(); // Runtime gate, even if disabled handler is called directly.
  }
  expect(byLabel(tree, "增加罐数").props.disabled).toBe(true);
  expect(boundary.navigate).not.toHaveBeenCalled();
  expect(boundary.addItem).not.toHaveBeenCalled();
}
function ssr(component: React.ComponentType<any>) {
  return renderToStaticMarkup(React.createElement(Router, { ssrPath: boundary.path, children: React.createElement(component, { productKey: KEY }) }));
}

beforeEach(() => {
  boundary.active = null; boundary.user = null; boundary.path = DETAIL;
  boundary.calls.mockReset(); boundary.addItem.mockReset().mockReturnValue(true);
  boundary.navigate.mockReset(); boundary.info.mockReset();
  boundary.network.mockReset().mockImplementation(() => { throw new Error("Real network forbidden in Wangka offline regression"); });
  vi.stubGlobal("fetch", boundary.network);
  vi.stubGlobal("React", React);
  vi.stubGlobal("document", { title: "offline-original-title" });
  vi.stubGlobal("window", { scrollTo: vi.fn() });
  boundary.catalog = { data: { products: [structuredClone(boundary.baseProduct)], revision: "SYNTHETIC_OFFLINE_ONLY" }, isPending: false, isError: false, isFetching: false };
  boundary.collections = { data: { viewerUserId: null, canPreviewInactive: false, collections: [{ slug: "wangka", isActive: true }] }, isLoading: false, isError: false, isFetchedAfterMount: true };
  boundary.availability = { data: [{ productKey: KEY, skuId: SKU, isOnSale: true, isOffShelf: false, stockQty: 20 }], isLoading: false, isError: false, isFetchedAfterMount: true };
  boundary.prices = { data: { usdtCnyRate: 7.5, usdtCnyFx: { stale: false, asOf: "2026-12-03T00:00:00Z" } }, isLoading: false, isError: false };
  boundary.afGiftBadge = { data: { enabled: false, eligible: false, productKeys: [] }, isLoading: false, isError: false };
});
afterEach(() => {
  harnesses.splice(0).forEach(h => h.cleanup());
  boundary.active = null;
  expect(boundary.network).not.toHaveBeenCalled();
  const allowed = ["getCryptoPrices.useQuery", "limitedProduct.publicCollections.useQuery", "limitedProduct.publicAvailability.useQuery", "limitedProduct.publicAfGiftBadge.useQuery"];
  expect(boundary.calls.mock.calls.every(([operation]) => allowed.includes(operation))).toBe(true);
  vi.unstubAllGlobals();
});

describe("Wangka actual purchase page: offline query boundaries and component handlers", () => {
  it("reads the real catalog, identity-scoped availability/collections and refreshable quote contracts", () => {
    harness().render();
    expect(pageSource()).toContain("getMibanLimitedProduct(productKey)");
    expect(pageSource()).toContain("useMibanProductCatalog");
    for (const operation of ["limitedProduct.publicAvailability.useQuery", "limitedProduct.publicCollections.useQuery"]) {
      expect(boundary.calls).toHaveBeenCalledWith(operation, { viewerUserId: null }, expect.objectContaining({ staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 15_000 }));
    }
    expect(boundary.calls).toHaveBeenCalledWith("getCryptoPrices.useQuery", undefined, expect.objectContaining({ staleTime: 25_000, refetchInterval: 30_000 }));
  });

  it.each([45, 46.25])("list, detail, total and cart follow catalog CNY %s, not a hardcoded page price", price => {
    fixtureSku().priceCny = price;
    expect(text(harness(WangkaProductList).render())).toContain(`¥${price.toFixed(2)} / 罐`);
    const h = harness(); const tree = h.render();
    expect(text(byClass(tree, "wangka-price-copy"))).toContain(`¥${price.toFixed(2)} / 罐`);
    expect(text(byClass(tree, "wangka-bottom-price"))).toBe(`¥${price.toFixed(2)}`);
    expect(text(byClass(tree, "wangka-bottom-price-copy"))).toContain(`≈${cnyToU(price, 7.5).toFixed(2)} U`);
    h.clickId("wangka-add-to-cart");
    expect(boundary.addItem).toHaveBeenCalledWith(expect.objectContaining({ priceCny: price, quantity: 1 }));
  });

  it.each([
    "missing-product", "missing-sku", "inactive-sku", "off-sale-product",
    "category-off", "category-error", "category-unfetched", "identity-mismatch", "availability-error", "availability-unfetched", "missing-availability", "wrong-sku", "wrong-product", "off-sale-runtime", "zero-stock",
  ])("fails closed for %s even when static catalog says on_sale", state => {
    if (state === "missing-product") boundary.catalog.data.products = [];
    if (state === "missing-sku") fixtureProduct().skus = [];
    if (state === "missing-product" || state === "missing-sku") {
      const tree = harness().render();
      expect(text(tree)).toContain("没有找到这款商品");
      expect(boundary.addItem).not.toHaveBeenCalled();
      expect(boundary.navigate).not.toHaveBeenCalled();
      return;
    }
    if (state === "inactive-sku") fixtureSku().active = false;
    if (state === "off-sale-product") fixtureProduct().status = "off_sale" as any;
    if (state === "category-off") boundary.collections.data.collections[0].isActive = false;
    if (state === "category-error") boundary.collections.isError = true;
    if (state === "category-unfetched") boundary.collections.isFetchedAfterMount = false;
    if (state === "identity-mismatch") boundary.user = { id: 99, role: "super_admin" };
    if (state === "availability-error") boundary.availability.isError = true;
    if (state === "availability-unfetched") boundary.availability.isFetchedAfterMount = false;
    if (state === "missing-availability") boundary.availability.data = [];
    if (state === "wrong-sku") boundary.availability.data[0].skuId = "other-flavor";
    if (state === "wrong-product") boundary.availability.data[0].productKey = "other-product";
    if (state === "off-sale-runtime") boundary.availability.data[0].isOnSale = false;
    if (state === "zero-stock") boundary.availability.data[0].stockQty = 0;
    expectBlocked();
  });

  it("super-admin inactive-category preview remains read-only, not permission to buy", () => {
    boundary.user = { id: 99, role: "super_admin" };
    boundary.collections.data = { viewerUserId: 99, canPreviewInactive: true, collections: [{ slug: "wangka", isActive: false }] };
    expectBlocked();
  });

  it.each([{ stock: 20, cap: 10, max: 10 }, { stock: 3, cap: 10, max: 3 }, { stock: 20, cap: 2, max: 2 }])("quantity stays 1..$max (stock=$stock, catalog cap=$cap), and both footer amounts use that quantity", ({ stock, cap, max }) => {
    boundary.availability.data[0].stockQty = stock; fixtureSku().maxPurchaseQty = cap;
    const h = harness();
    expect(text(byId(h.render(), "wangka-quantity"))).toBe("1");
    expect(byLabel(h.render(), "减少罐数").props.disabled).toBe(true);
    for (let q = 1; q <= max; q++) {
      const tree = h.render();
      expect(text(byId(tree, "wangka-quantity"))).toBe(String(q));
      expect(text(byClass(tree, "wangka-bottom-price"))).toBe(`¥${(fixtureSku().priceCny * q).toFixed(2)}`);
      expect(text(byClass(tree, "wangka-bottom-price-copy"))).toContain(`≈${cnyToU(fixtureSku().priceCny * q, 7.5).toFixed(2)} U`);
      expect(text(byId(tree, "wangka-bottom-buy"))).toBe(`立即购买 · ${q}罐`);
      h.step("增加罐数");
    }
    expect(byLabel(h.render(), "增加罐数").props.disabled).toBe(true);
    expect(text(byId(h.render(), "wangka-quantity"))).toBe(String(max));
    for (let i = 0; i <= max; i++) h.step("减少罐数");
    expect(text(byId(h.render(), "wangka-quantity"))).toBe("1");
    expect(byLabel(h.render(), "减少罐数").props.disabled).toBe(true);
  });

  it("reconciles selected quantity when live stock or catalog cap falls, then blocks a sold-out item", () => {
    const h = harness(); for (let i = 0; i < 8; i++) h.step("增加罐数");
    boundary.availability.data[0].stockQty = 4;
    expect(text(byId(h.render(), "wangka-quantity"))).toBe("4");
    fixtureSku().maxPurchaseQty = 2;
    expect(text(byId(h.render(), "wangka-quantity"))).toBe("2");
    h.clickId("wangka-add-to-cart");
    expect(boundary.addItem).toHaveBeenLastCalledWith(expect.objectContaining({ quantity: 2, maxPurchaseQty: 2 }));
    boundary.addItem.mockClear(); boundary.availability.data[0].stockQty = 0;
    expect(text(byId(h.render(), "wangka-quantity"))).toBe("1");
    expectBlocked(h);
  });

  it("passes the unchanged original cart contract with current catalog metadata and selected quantity", () => {
    fixtureProduct().checkoutGroupKey = "SYNTHETIC_OFFLINE_GROUP";
    fixtureProduct().detail.title = "SYNTHETIC_OFFLINE_TITLE";
    fixtureSku().name = "SYNTHETIC_OFFLINE_SKU";
    fixtureSku().priceCny = 46.25; boundary.availability.data[0].stockQty = 3;
    const h = harness(); h.step("增加罐数"); h.step("增加罐数"); h.clickId("wangka-add-to-cart");
    const p = fixtureProduct(), s = fixtureSku();
    expect(boundary.addItem).toHaveBeenCalledOnce();
    expect(boundary.addItem).toHaveBeenCalledWith({
      checkoutGroupKey: p.checkoutGroupKey, groupLabel: "旺咔精选", productKey: p.key,
      productName: p.detail.title, skuId: s.id, skuName: s.name, image: s.image,
      unitLabel: s.unitLabel, netContentText: s.netContentText, priceCny: s.priceCny,
      maxPurchaseQty: 3, quantity: 3, accent: "#9d505b",
    });
    expect(boundary.navigate).not.toHaveBeenCalled();
  });

  it("uses original metadata fallbacks rather than inventing another cart format", () => {
    delete fixtureProduct().checkoutGroupKey; delete fixtureSku().image;
    const h = harness(); h.clickId("wangka-add-to-cart");
    expect(boundary.addItem).toHaveBeenCalledWith(expect.objectContaining({ checkoutGroupKey: KEY, image: fixtureProduct().detail.productImage }));
  });

  it.each(["wangka-buy-now", "wangka-bottom-buy"])("%s only navigates to the existing /buy with SKU and quantity, never adding or submitting", id => {
    const h = harness(); h.step("增加罐数"); h.step("增加罐数"); h.clickId(id);
    expect(boundary.navigate).toHaveBeenCalledOnce();
    expect(boundary.navigate).toHaveBeenCalledWith(`${DETAIL}/buy?sku=${encodeURIComponent(SKU)}&quantity=3`);
    expect(boundary.addItem).not.toHaveBeenCalled();
  });

  it.each(["stale", "error", "missing-fx", "loading", "zero", "negative", "nan", "infinite"])("%s FX never fabricates a numeric U price or changes CNY", state => {
    if (state === "stale") boundary.prices.data.usdtCnyFx.stale = true;
    if (state === "error") boundary.prices.isError = true;
    if (state === "missing-fx") delete boundary.prices.data.usdtCnyFx;
    if (state === "loading") boundary.prices = { data: undefined, isLoading: true };
    if (state === "zero") boundary.prices.data.usdtCnyRate = 0;
    if (state === "negative") boundary.prices.data.usdtCnyRate = -1;
    if (state === "nan") boundary.prices.data.usdtCnyRate = NaN;
    if (state === "infinite") boundary.prices.data.usdtCnyRate = Infinity;
    const h = harness(); h.step("增加罐数"); const tree = h.render();
    const bottom = text(byClass(tree, "wangka-bottom-price-copy"));
    expect(bottom).toContain("¥90.00"); expect(bottom).toContain(state === "loading" ? "U折算查询中" : "U折算暂不可用");
    expect(text(byClass(byClass(tree, "wangka-bottom-price-copy"), "wangka-u-price"))).not.toMatch(/\d(?:\.\d+)?\s*U/);
    expect(byId(tree, "wangka-buy-now").props.disabled).toBe(false);
  });

  it("updates both footer currency labels when quantity, price and live rate change", () => {
    const h = harness(); h.step("增加罐数"); h.step("增加罐数");
    fixtureSku().priceCny = 46.25; boundary.prices.data.usdtCnyRate = 8;
    const tree = h.render();
    expect(text(byClass(tree, "wangka-bottom-price-copy"))).toBe(`¥${(46.25 * 3).toFixed(2)}≈${cnyToU(46.25 * 3, 8).toFixed(2)} U`);
    expect(text(byClass(tree, "wangka-price-copy"))).toContain("¥46.25 / 罐");
  });

  it.each([0, -1, NaN, Infinity])("invalid catalog CNY %s must not authorize purchase when the page declares its price unavailable", price => {
    fixtureSku().priceCny = price;
    const h = harness();
    expect(text(byClass(h.render(), "wangka-bottom-price"))).toBe("价格暂不可用");
    expectBlocked(h);
  });
});

describe("Wangka SSR assets and existing route/security contracts (offline)", () => {
  it("SSR retains the approved four posters in order plus hero and original-package affordance", () => {
    const html = ssr(WangkaProductDetail);
    const images = Array.from(html.matchAll(/<img\b[^>]*class="wangka-detail-poster"[^>]*>/g), match => match[0]);
    expect(images).toHaveLength(4);
    images.forEach((img, i) => { expect(img).toContain(`src="${posters[i]}"`); expect(img).toContain('alt="'); });
    expect(html).toContain(`src="${WANGKA_ASSETS.card}"`);
    expect(html).toContain("查看原装"); expect(html).toContain("场景示意");
    expect(html).toContain('data-testid="wangka-buy-now"');
    expect(html).toContain('data-testid="wangka-bottom-buy"');
  });

  it("SSR list uses the official packaging and original list/detail links with the resolved catalog price", () => {
    boundary.path = LIST; fixtureSku().priceCny = 46.25;
    const html = ssr(WangkaProductList);
    expect(html).toContain(`src="${WANGKA_ASSETS.official}"`);
    expect(html).toContain(`href="${DETAIL}"`); expect(html).toContain(`href="${BASE}/limited"`);
    expect(html).toContain("¥46.25 / 罐"); expect(html).not.toContain("¥45.00");
  });

  it("dedicated branch matches only exact list/detail paths, not the original checkout or nested routes", () => {
    const content = appSource();
    const file = ts.createSourceFile("MibanApp.tsx", content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const branches: ts.IfStatement[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isIfStatement(node) && node.thenStatement.getText(file).includes("component={WangkaProductList}")) branches.push(node);
      ts.forEachChild(node, visit);
    };
    visit(file); expect(branches).toHaveLength(1);
    const branch = branches[0];
    // Evaluate the actual local route expression and its actual helper, not a duplicated matching algorithm.
    const helperText = content.match(/const isWangkaVisualPath = ([\s\S]*?);\n  if \(isWangkaVisualPath\)/)?.[1];
    expect(helperText).toBeTruthy();
    const routeExpression = branch.expression.getText(file);
    const matches = new Function("cleanPath", "BASE", `const isWangkaVisualPath = ${helperText}; return (${routeExpression});`) as (path: string, base: string) => boolean;
    for (const path of [LIST, DETAIL]) expect(matches(path, BASE)).toBe(true);
    for (const path of [`${DETAIL}/buy`, `${DETAIL}/buy?sku=${SKU}&quantity=3`, `${LIST}/other`, `${DETAIL}/other`]) expect(matches(path, BASE)).toBe(false);
    expect(content).toContain('const cleanPath = location.split("?")[0]');
    expect(branch.thenStatement.getText(file)).toContain("<LimitedProductCartProvider>");
    const originalBuy = content.indexOf('path={`${BASE}/limited/:productKey/buy`}');
    expect(originalBuy).toBeGreaterThan(branch.end);
    expect(content.slice(originalBuy, originalBuy + 130)).toContain("component={HerbalifeRedGinsengDetail}");
  });

  it("retains production personal-query identity preparation and category gate for list, detail AND the existing /buy path", () => {
    const content = appSource();
    expect(content).toContain("prepareMibanPersonalQueries(queryClient, fetchCurrentUser.current)");
    expect(content).toContain("getMibanLimitedCollectionSlugForPath(location, getMibanLimitedProduct)");
    expect(content).toContain("return <LimitedCategoryGate slug={collectionSlug}><MibanAppContent /></LimitedCategoryGate>");
    for (const path of [LIST, DETAIL, `${DETAIL}/buy?sku=${SKU}&quantity=3`]) {
      expect(getMibanLimitedCollectionSlugForPath(path, getMibanLimitedProduct)).toBe("wangka");
    }
  });

  it("page has no order/payment mutations, independent wallet algorithm or direct network/storage implementation", () => {
    const content = pageSource();
    const file = ts.createSourceFile("WangkaSelection.tsx", content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const writes: string[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && /(?:^|\.)(?:useMutation|mutate|mutateAsync|createOrder|createPayment|preparePayment|fetch|setItem)$/.test(node.expression.getText(file))) writes.push(node.expression.getText(file));
      ts.forEachChild(node, visit);
    };
    visit(file); expect(writes).toEqual([]);
    expect(content).toContain('import { cnyToU } from "./useMibanUsdtCnyRate"');
    expect(content).not.toMatch(/useMibanMixedPayment|walletPaymentQuote|deductCny|deductUsdt|localStorage/);
    expect(content).toContain("useLimitedProductCart()");
  });
});

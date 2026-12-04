import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { describe, expect, it, vi } from "vitest";
import {
  mibanLimitedCollections, getMibanLimitedCollectionSlugForPath,
  getMibanLimitedProductCollectionSlug,
} from "../shared/miban-limited-collections";
import { resolveMibanD09Channel } from "../shared/miban-architecture-d09-channels";
import { mibanCountryCollections } from "../shared/miban-country-collections";
import { mibanProvinceCollections } from "../shared/miban-province-collections";
import { mibanLimitedProducts, getMibanLimitedProduct } from "../shared/miban-limited-products";
import { herbalifeListImageBounds } from "../shared/herbalife-list-image-bounds";
import { herbalifeListBenefits } from "../shared/herbalife-list-benefits";
import {
  ensureMibanLimitedCollectionTables, readMibanLimitedCollections,
  readMibanLimitedCollectionStates, updateMibanLimitedCollectionState,
  assertMibanLimitedCollectionActive, isMibanLimitedProductCollectionActive,
} from "./miban-limited-collections";

// 34 个省级频道从「全国省份精选」总入口进入，不在首页各占一张卡。
const nestedProvinceSlugs = new Set(mibanProvinceCollections.map(province => province.slug));
const homeCollections = <T extends { slug: string }>(rows: readonly T[]) =>
  rows.filter(row => !nestedProvinceSlugs.has(row.slug));

// Pure in-memory SQL fixture. No main backend, DB module, wallet or production API.
class CollectionFixture {
  saved = new Map<string, number>();
  calls: Array<{ sql: string; values: any[] }> = [];
  error: any;
  async execute(sql: string, values: any[] = []): Promise<any> {
    this.calls.push({ sql, values });
    if (this.error) throw this.error;
    if (sql.startsWith("CREATE TABLE")) return [{ affectedRows: 0 }];
    if (sql.startsWith("INSERT IGNORE")) {
      for (let i = 0; i < values.length; i += 2) if (!this.saved.has(values[i])) this.saved.set(values[i], values[i + 1]);
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO")) {
      this.saved.set(values[0], values[1]);
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("SELECT")) return [[...this.saved].map(([slug, is_active]) => ({ slug, is_active }))];
    throw new Error(`Unexpected SQL: ${sql}`);
  }
}
const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("精选分类上下架独立状态", () => {
  it("preserves the Spain selection and defaults all configured empty countries off", () => {
    expect(mibanLimitedCollections.find(c => c.slug === "spain")).toMatchObject({ defaultActive: true });
    expect(new Set(mibanLimitedCollections.map(c => c.slug)).size).toBe(mibanLimitedCollections.length);
    expect(mibanLimitedCollections.filter(c => c.defaultActive).map(c => c.slug)).toEqual(expect.arrayContaining(["herbalife", "spain"]));
    expect(mibanLimitedCollections.filter(c => !c.defaultActive).map(c => c.slug)).toEqual(mibanCountryCollections.map(c => c.slug));
    expect(mibanLimitedProducts.filter(p => p.brand === "西班牙").every(p => getMibanLimitedProductCollectionSlug(p) === "spain")).toBe(true);
    expect(mibanLimitedCollections.map(c => c.slug)).toEqual(expect.arrayContaining(["guizhou", "amway", "marykay", "nuskin", "jianghai", "spain"]));
  });
  it.each(mibanCountryCollections)("$slug is seeded off, stays hidden after reseeding, and has no sellable products", async country => {
    const db = new CollectionFixture();
    await ensureMibanLimitedCollectionTables(db);
    await ensureMibanLimitedCollectionTables(db);
    expect(db.saved.get(country.slug)).toBe(0);
    expect((await readMibanLimitedCollections(db, true)).some(c => c.slug === country.slug)).toBe(false);
    expect((await readMibanLimitedCollections(db, false)).find(c => c.slug === country.slug)).toMatchObject({ title: country.title, isActive: false });
    expect(getMibanLimitedCollectionSlugForPath(`/p/proj_hzxm2t/limited/${country.slug}?preview=1`, getMibanLimitedProduct)).toBe(country.slug);
    expect(mibanLimitedProducts.filter(p => getMibanLimitedProductCollectionSlug(p) === country.slug)).toEqual([]);
    await expect(assertMibanLimitedCollectionActive(db, country.slug)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it.each(mibanLimitedCollections.map(c => c.slug))("%s off hides the category; admin still sees it; reseeding never relists it", async slug => {
    const db = new CollectionFixture();
    await ensureMibanLimitedCollectionTables(db);
    await updateMibanLimitedCollectionState(db, { slug, isActive: false }, 28);
    await ensureMibanLimitedCollectionTables(db);
    expect((await readMibanLimitedCollections(db, true)).some(c => c.slug === slug)).toBe(false);
    expect((await readMibanLimitedCollections(db, false)).find(c => c.slug === slug)?.isActive).toBe(false);
    await updateMibanLimitedCollectionState(db, { slug, isActive: true }, 28);
    expect((await readMibanLimitedCollections(db, true)).some(c => c.slug === slug)).toBe(true);
    expect(db.calls.every(c => !/UPDATE miban_limited_sku_state|stock_qty|miban_orders/.test(c.sql))).toBe(true);
  });
  it("all eight storefront Spain products disappear together without changing wines, five new ham SKUs or two inactive historical SKUs", async () => {
    const db = new CollectionFixture();
    await ensureMibanLimitedCollectionTables(db);
    const before = JSON.stringify(mibanLimitedProducts);
    const spain = mibanLimitedProducts.filter(p => p.brand === "西班牙");
    const storefront = spain.filter(p => !p.hiddenFromStorefront);
    expect(storefront).toHaveLength(8);
    expect(storefront.filter(p => p.checkoutGroupKey === "spain-wines")).toHaveLength(3);
    expect(storefront.filter(p => p.checkoutGroupKey === "spain-ham")).toHaveLength(5);
    expect(storefront.every(p => p.status === "on_sale")).toBe(true);
    expect(spain.flatMap(p => p.skus).filter(sku => sku.active)).toHaveLength(11);
    const legacy = getMibanLimitedProduct("spain-iberian-ham")!;
    expect(legacy).toMatchObject({ status: "off_sale", hiddenFromStorefront: true });
    expect(legacy.skus).toHaveLength(2);
    expect(legacy.skus.every(sku => !sku.active)).toBe(true);
    await updateMibanLimitedCollectionState(db, { slug: "spain", isActive: false }, 28);
    const states = await readMibanLimitedCollectionStates(db);
    expect(mibanLimitedProducts.filter(p => p.brand === "西班牙")).toHaveLength(9);
    expect(mibanLimitedProducts.filter(p => p.brand === "西班牙").every(p => !isMibanLimitedProductCollectionActive(p, states))).toBe(true);
    expect(isMibanLimitedProductCollectionActive(getMibanLimitedProduct("herbalife-red-ginseng"), states)).toBe(true);
    expect(JSON.stringify(mibanLimitedProducts)).toBe(before);
    await expect(assertMibanLimitedCollectionActive(db, "spain", true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.calls.some(c => c.sql.endsWith("FOR SHARE"))).toBe(true);
  });
  it("unknown categories and unmapped products never pass", async () => {
    const db = new CollectionFixture();
    await expect(updateMibanLimitedCollectionState(db, { slug: "not-a-selection", isActive: true }, 28)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.calls).toHaveLength(0);
    expect(isMibanLimitedProductCollectionActive({ brand: "unknown" }, new Map())).toBe(false);
    await expect(assertMibanLimitedCollectionActive(db, undefined)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("database failure does not silently show categories; only pre-rollout missing table uses explicit defaults", async () => {
    const db = new CollectionFixture();
    db.error = Object.assign(new Error("unavailable"), { code: "ECONNRESET" });
    await expect(readMibanLimitedCollectionStates(db)).rejects.toMatchObject({ code: "ECONNRESET" });
    db.error = Object.assign(new Error("old schema"), { code: "ER_NO_SUCH_TABLE" });
    expect((await readMibanLimitedCollectionStates(db)).get("spain")).toBe(true);
  });
  it.each([
    ["/p/proj_hzxm2t/limited/spain", "spain"],
    ["/p/proj_hzxm2t/limited/spain-romanico", "spain"],
    ["/p/proj_hzxm2t/limited/spain-romanico/buy?sku=spain-romanico-750ml-case-6&quantity=2", "spain"],
    ["/p/proj_hzxm2t/limited/spain-iberian-ham", "spain"],
    ["/p/proj_hzxm2t/limited/midaniang/classic-rice-gift", "midaniang"],
    ["/p/proj_hzxm2t/limited/midaniang-classic-rice-gift/buy?plan=annual", "midaniang"],
    ["/p/proj_hzxm2t/limited/guangfeng-majiayou", "fruits"],
    ["/p/proj_hzxm2t/pear/tiangui", "fruits"],
    ["/p/proj_hzxm2t/limited/guizhou", "guizhou"],
    ...["amway", "marykay", "nuskin"].flatMap(slug => [1, 2, 3, 4, 5].map(number => [
      `/p/proj_hzxm2t/limited/official/${slug}-official-${number}?preview=1`, slug,
    ] as [string, string])),
    ["/p/proj_hzxm2t/limited/moutai-feitian", "guizhou"],
    ["/p/proj_hzxm2t/limited/", undefined],
    ["/p/proj_hzxm2t/admin/panel", undefined],
    ["/p/proj_hzxm2t/my-orders", undefined],
  ])("maps %s without allowing query-string preview to bypass", (path, slug) => {
    expect(getMibanLimitedCollectionSlugForPath(path!, getMibanLimitedProduct)).toBe(slug);
  });
  it("uses the existing super-admin middleware and checks both single and cart stock transactions", () => {
    const backend = source("./miban.ts");
    expect(backend).toMatch(/adminCollections: mibanAdminProcedure/);
    expect(backend).toMatch(/adminUpdateCollectionState: mibanAdminProcedure/);
    const inventory = source("./miban-inventory-safety.ts");
    const lockStart = inventory.indexOf("export async function lockMibanLimitedSkuLinesInTransaction(");
    const reserveStart = inventory.indexOf("export async function reserveMibanLimitedSkuLinesInTransaction(");
    expect(lockStart).toBeGreaterThan(0);
    expect(reserveStart).toBeGreaterThan(lockStart);
    const lock = inventory.slice(lockStart, reserveStart);
    const categoryGate = lock.indexOf("readMibanLimitedCollectionStates(transaction, true)");
    const skuLock = lock.indexOf("SELECT is_active, stock_qty");
    expect(categoryGate).toBeGreaterThan(0);
    expect(skuLock).toBeGreaterThan(categoryGate);
    expect(lock).toContain("!isMibanLimitedProductCollectionActive(getMibanLimitedProduct(line.productKey), collectionStates)");
    expect(lock).toContain('code: "NOT_FOUND"');
    expect(inventory.slice(reserveStart)).toContain("await lockMibanLimitedSkuLinesInTransaction(transaction, lines)");
    const singleStart = backend.indexOf("  createOrder: d36AddressProcedure");
    const cartStart = backend.indexOf("  createCartOrder: d36AddressProcedure");
    expect(singleStart).toBeGreaterThan(0);
    expect(cartStart).toBeGreaterThan(singleStart);
    for (const route of [backend.slice(singleStart, cartStart), backend.slice(cartStart)]) {
      expect(route).toContain("reserveMibanLimitedSkuLinesInTransaction(transaction,");
      expect(route).toContain("withGlobalWalletTransaction(userId, async transaction =>");
    }
    expect(backend).toContain("isMibanLimitedPreviewAdministrator(ctx.user)");
    expect(source("./miban-benefits.ts")).toContain(".filter(p => isMibanLimitedProductCollectionActive(p, collectionStates))");
    expect(source("../client/src/pages/miban/MibanApp.tsx")).toContain("<LimitedCategoryGate slug={collectionSlug}>");
  });
});

const ui = vi.hoisted(() => ({ data: { viewerUserId: null as number | null, canPreviewInactive: false, collections: [] as any[] }, user: null as any, availability: [] as any[], isLoading: false, isError: false, isFetchedAfterMount: true }));
// Remote product basics and channel hooks now use the application tRPC client.
// Inert transport responses keep the real hooks, category UI and auth checks intact.
vi.mock("../client/src/lib/trpc", () => ({ trpc: {
  auth: { me: { useQuery: () => ({ data: ui.user, isSuccess: true, isFetching: false, error: null }) } },
  productBasics: {
    catalog: { useQuery: () => ({ data: { products: mibanLimitedProducts, revision: "offline-collections-v1" }, isPending: false, isFetching: false, isError: false }) },
    adminCatalog: { useQuery: () => ({ data: [], isLoading: false, isError: false }) },
  },
  mibanChannelsD09: { channel: { useQuery: (input: { channelId: string }) => {
    try { return { data: resolveMibanD09Channel(input), isPending: false, isFetching: false, isError: false }; }
    catch (error) { return { data: undefined, error, isPending: false, isFetching: false, isError: true }; }
  } } },
} }));
vi.mock("../client/src/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: ui.user, loading: false }) }));
vi.mock("../client/src/pages/miban/LimitedProductCart", () => ({ LimitedCartButton: () => null }));
vi.mock("../client/src/pages/miban/useMibanUsdtCnyRate", async importOriginal => ({ ...(await importOriginal<any>()), useMibanUsdtCnyRate: () => 7 }));
vi.mock("../client/src/pages/miban/mibanTrpc", () => {
  const query = () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() });
  const mutation = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });
  const routes = new Proxy({}, { get: (_target, name) => name === "publicCollections"
    ? { useQuery: () => ({ ...ui, refetch: vi.fn() }) }
    : name === "publicAvailability" ? { useQuery: () => ({ data: ui.availability, isLoading: false }) }
    : name === "adminCollections" ? { useQuery: () => ({ data: mibanLimitedCollections.map(c => ({ ...c, isActive: !["spain", "amway"].includes(c.slug) })), isLoading: false, isError: false }) }
    : { useQuery: query, useMutation: mutation } });
  return { cosImg: (url: string) => url, mtrpc: { useUtils: () => ({}), limitedProduct: routes, order: { adminCancel: { useMutation: mutation }, adminUpdateAddress: { useMutation: mutation } } } };
});
vi.mock("../client/src/pages/miban/MibanImage", () => ({ MibanImage: (props: any) => React.createElement("img", { src: props.src, alt: props.alt }) }));
import { LimitedCategoryGate } from "../client/src/pages/miban/useMibanLimitedCollections";
import LimitedSale from "../client/src/pages/miban/LimitedSale";
import LimitedProductsPanel from "../client/src/pages/miban/LimitedProductsPanel";
import LimitedBrandProducts from "../client/src/pages/miban/LimitedBrandProducts";
import { HerbalifeListCard, HERBALIFE_LIST_CARD_CSS } from "../client/src/pages/miban/HerbalifeListCard";
const render = (node: React.ReactNode) => renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/limited">{node}</Router>);

const setViewer = (admin: boolean, collections: any[]) => {
  ui.user = admin ? { id: 28, role: "super_admin" } : null;
  ui.data = { viewerUserId: admin ? 28 : null, canPreviewInactive: admin, collections };
  ui.isLoading = false; ui.isError = false; ui.isFetchedAfterMount = true;
};
describe("offline actual collection UI", () => {
  const cardOrder = () => Array.from(render(<LimitedSale />).matchAll(/data-collection-slug="([^"]+)"/g)).map(match => match[1]);
  it("shows Herbalife's new complete wordmark above its renamed selection without changing the entry or attention identity", () => {
    setViewer(false, [{ slug: "herbalife", isActive: true }]);
    const html = render(<LimitedSale />);
    expect(mibanLimitedCollections.find(c => c.slug === "herbalife")?.title).toBe("康宝莱精选");
    expect(html).toContain('src="/miban-herbalife/herbalife-wordmark-2023.png"');
    expect(html).toContain('alt="康宝莱新版Herbalife英文标识，右上角三片叶子"');
    expect(html).not.toContain("herbalife-circle-logo.png");
    expect(html.indexOf('alt="康宝莱新版Herbalife英文标识，右上角三片叶子"')).toBeLessThan(html.indexOf("康宝莱精选</h3>"));
    expect(html).toContain("查看康宝莱精选");
    expect(html).not.toContain("康宝莱营养精选");
    expect(html).not.toContain("查看营养精选");
    expect(html).toContain('href="/p/proj_hzxm2t/limited/herbalife"');
    expect(html.match(/data-testid="brand-cta-herbalife"/g)).toHaveLength(1);
    expect(html.match(/data-testid="herbalife-attention"/g)).toHaveLength(1);
  });
  it("blends all thirty-eight Herbalife list image slots without changing product images, links, SKUs or prices", () => {
    setViewer(false, [{ slug: "herbalife", isActive: true }]);
    const products = mibanLimitedProducts.filter(p => p.brand === "康宝莱");
    const before = JSON.stringify(products);
    ui.availability = products.flatMap(p => p.skus.map(sku => ({ productKey: p.key, skuId: sku.id, isOnSale: sku.active })));
    const html = renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/limited/herbalife"><LimitedBrandProducts /></Router>);
    expect(products).toHaveLength(38);
    expect(html.match(/data-testid="herbalife-list-image-blend"/g)).toHaveLength(38);
    expect(html.match(/<[a-z][^>]*data-product-key="/g)).toHaveLength(38);
    expect(html).not.toContain("关注 +");
    expect(html.match(/<img /g)).toHaveLength(38);
    expect(html).toContain("linear-gradient(180deg");
    expect(html).toContain("linear-gradient(90deg");
    expect(html.match(/data-testid="herbalife-green-card"/g)).toHaveLength(38);
    expect(Object.keys(herbalifeListBenefits)).toHaveLength(38);
    expect(products.every(product => herbalifeListBenefits[product.key]?.label)).toBe(true);
    expect(html.match(/data-testid="herbalife-benefit-badge"/g)).toHaveLength(38);
    expect(html.match(/data-label-status="standard"/g)).toHaveLength(38);
    expect(html).toContain("改善睡眠");
    expect(html).toContain("改善便秘");
    expect(html).toContain("抗氧化");
    expect(html).not.toContain("2026新版");
    expect(html).not.toContain("新版素材");
    expect(html).not.toContain("herbalife-circle-logo.png");
    expect(html.match(/data-testid="herbalife-fixed-image"/g)).toHaveLength(38);
    expect(html).toContain("background:#f4f7ec");
    expect(html).not.toContain("查看商品");
    expect(html).not.toContain("hfl-cta");
    expect(html.match(/class="hfl-link active:scale-\[0\.99\]"/g)).toHaveLength(38);
    expect(html).toContain("flex-direction:column;justify-content:center;width:58%");
    expect(html).toContain(".hfl-bottom{margin-top:12px;padding-top:0}");
    expect(html).not.toContain(".hfl-bottom{margin-top:auto");
    expect(html).toContain("right:0;top:0;width:44%;height:100%");
    expect(html).toContain("object-fit:contain");
    expect(html).toContain("filter:none");
    expect(html).toContain("mix-blend-mode:normal");
    expect(html).not.toContain("mix-blend-mode:multiply");
    expect(html).not.toContain("hue-rotate(");
    expect(html.match(/data-testid="herbalife-normalized-pack"/g)).toHaveLength(38);
    expect(html.match(/data-testid="herbalife-soft-grounding"/g)).toHaveLength(2);
    expect(html.match(/data-testid="herbalife-natural-shadow"/g)).toHaveLength(2);
    expect(html).not.toContain("herbalife-soft-light");
    expect(html).not.toContain("herbalife-ground-shadow");
    expect(html).not.toContain("herbalife-contact-shadow");
    for (const key of ["herbalife-protein-400g", "herbalife-probiotic-1829"]) {
      const card = html.match(new RegExp(`<a[^>]*data-product-key="${key}"[\\s\\S]*?</a>`))?.[0];
      expect(card).toBeDefined();
      expect(card!.match(/data-testid="herbalife-soft-grounding"/g)).toHaveLength(1);
      expect(card!.match(/data-testid="herbalife-natural-shadow"/g)).toHaveLength(1);
      expect(card!.match(/class="[^"]*hfl-shadow-cast[^"]*"/g)).toHaveLength(1);
      expect(card!.match(/class="[^"]*hfl-shadow-contact[^"]*"/g)).toHaveLength(1);
      expect(card).toContain('aria-hidden="true" class="hfl-natural-shadow" data-testid="herbalife-natural-shadow"');
      expect(card).toContain("background-image:url(");
      expect(card).not.toContain("mask-image:");
      expect(card).toContain(`background-image:url(&quot;${products.find(product => product.key === key)!.card.image}&quot;)`);
    }
    const nonGroundingKeys = products.map(product => product.key).filter(key => !["herbalife-protein-400g", "herbalife-probiotic-1829"].includes(key));
    for (const key of nonGroundingKeys) {
      const card = html.match(new RegExp(`<a[^>]*data-product-key="${key}"[\\s\\S]*?</a>`))?.[0];
      expect(card).toBeDefined();
      expect(card).not.toContain("data-testid=\"herbalife-soft-grounding\"");
      expect(card).not.toContain("data-testid=\"herbalife-natural-shadow\"");
      expect(card).not.toContain("hfl-shadow-cast");
      expect(card).not.toContain("hfl-shadow-contact");
      expect(card).toMatch(/<div class="hfl-picture"[^>]*>[\s\S]*?<div class="hfl-product-frame"/);
    }
    expect(html).not.toContain("radial-gradient");
    expect(html).toContain("hfl-shadow-cast");
    expect(html).toContain("hfl-shadow-contact");
    for (const product of products) {
      const measurement = herbalifeListImageBounds[product.key];
      expect(measurement).toBeDefined();
      const [x, y, width, height] = measurement.bounds;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(measurement.width);
      expect(y + height).toBeLessThanOrEqual(measurement.height);
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(html).toContain(`data-product-key="${product.key}"`);
      expect(html).toContain(`href="/p/proj_hzxm2t/limited/${product.key}`);
      expect(html).toContain(`src="${product.card.image}"`);
      expect(html).toContain(`≈ ¥${product.skus.find(sku => sku.active)!.priceCny.toFixed(2)}`);
    }
    expect(JSON.stringify(products)).toBe(before);
    setViewer(false, [{ slug: "spain", isActive: true }]);
    ui.availability = mibanLimitedProducts.filter(p => p.brand === "西班牙").flatMap(p => p.skus.map(sku => ({ productKey: p.key, skuId: sku.id, isOnSale: p.status === "on_sale" && sku.active })));
    const spain = renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/limited/spain"><LimitedBrandProducts /></Router>);
    expect(spain).not.toContain('data-testid="herbalife-list-image-blend"');
    expect(spain.match(/data-testid="spain-list-image-blend"/g)).toHaveLength(8);
  });
  it("renders serum, daycream and cleanser first while keeping all other Herbalife cards in catalog order and every link/image paired", () => {
    setViewer(false, [{ slug: "herbalife", isActive: true }]);
    const products = mibanLimitedProducts.filter(p => p.brand === "康宝莱");
    const before = JSON.stringify(mibanLimitedProducts);
    const priority = ["herbalife-niacinamide-30ml", "herbalife-daycream-spf30-50ml", "herbalife-cleanser-147ml"];
    ui.availability = products.flatMap(p => p.skus.map(sku => ({ productKey: p.key, skuId: sku.id, isOnSale: sku.active })));
    const html = renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/limited/herbalife"><LimitedBrandProducts /></Router>);
    const order = Array.from(html.matchAll(/<a[^>]*data-product-key="([^"]+)"/g)).map(match => match[1]);
    expect(order).toHaveLength(38);
    expect(order.slice(0, 3)).toEqual(priority);
    expect(order.slice(3)).toEqual(products.filter(p => !priority.includes(p.key)).map(p => p.key));
    expect(order.slice(3)).toHaveLength(35);
    expect(new Set(order).size).toBe(38);
    for (const product of products) {
      const card = html.match(new RegExp(`<a[^>]*data-product-key="${product.key}"[\\s\\S]*?</a>`))?.[0];
      expect(card).toBeDefined();
      expect(card).toContain(`href="/p/proj_hzxm2t/limited/${product.key}`);
      expect(card).toContain(`src="${product.card.image}"`);
      expect(card!.match(/<img /g)).toHaveLength(1);
      expect(card).toContain(`≈ ¥${product.skus.find(sku => sku.active)!.priceCny.toFixed(2)}`);
    }
    expect(JSON.stringify(mibanLimitedProducts)).toBe(before);
    setViewer(false, [{ slug: "spain", isActive: true }]);
    const spainProducts = mibanLimitedProducts.filter(p => p.brand === "西班牙" && !p.hiddenFromStorefront && p.status === "on_sale");
    ui.availability = spainProducts.flatMap(p => p.skus.map(sku => ({ productKey: p.key, skuId: sku.id, isOnSale: sku.active })));
    const spainHtml = renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/limited/spain"><LimitedBrandProducts /></Router>);
    expect(Array.from(spainHtml.matchAll(/<a[^>]*data-product-key="([^"]+)"/g)).map(match => match[1]))
      .toEqual(spainProducts.map(p => p.key));
  });
  it("publishes the user-confirmed benefit labels without candidate markers", () => {
    const expected = [
      ["herbalife-ningyouran-sleep-5in1", "改善睡眠"],
      ["herbalife-fiber-1330", "改善便秘"],
      ["herbalife-garden9-1229", "抗氧化"],
    ] as const;
    for (const [key, label] of expected) {
      const product = getMibanLimitedProduct(key)!;
      const html = render(<HerbalifeListCard product={product} sku={product.skus[0]} priceU={1} />);
      expect(html).toContain(`data-testid="herbalife-benefit-badge"`);
      expect(html).toContain(`data-label-status="standard"`);
      expect(html).not.toContain("候选文案");
      expect(html).toContain(label);
    }
  });
  it("uses a 165px compact card in product search results", () => {
    const product = getMibanLimitedProduct("herbalife-protein-400g")!;
    const html = render(
      <HerbalifeListCard product={product} sku={product.skus[0]} priceU={1} compact />
    );
    expect(html).toContain("hfl-card--compact");
    expect(HERBALIFE_LIST_CARD_CSS).toContain(".hfl-card.hfl-card--compact{height:165px}");
  });
  it("keeps the ten newly verified China products, prices, COS assets and vitamin C flavor selection intact", () => {
    const newKeys = [
      "herbalife-protein-400g", "herbalife-left-carnitine-1309", "herbalife-fiber-1330",
      "herbalife-vitamin-b-1345", "herbalife-probiotic-1829", "herbalife-vitamin-c-1346",
      "herbalife-garden9-1229", "herbalife-fish-oil-l879", "herbalife-arginine-taurine-1398",
      "herbalife-cordyceps-1307",
    ];
    const products = newKeys.map(key => getMibanLimitedProduct(key));
    expect(products.every(Boolean)).toBe(true);
    expect(products.every(product => product!.brand === "康宝莱" && product!.skus.length > 0)).toBe(true);
    const cutoutKeys = new Set(["herbalife-protein-400g", "herbalife-probiotic-1829"]);
    expect(products.filter(product => !cutoutKeys.has(product!.key)).flatMap(product => product!.card.image).every(image => image.startsWith("https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/"))).toBe(true);
    expect(products.every(product => product!.detail.productImage.startsWith("https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/"))).toBe(true);
    expect(products.map(product => product!.skus[0].priceCny)).toEqual([240, 437, 281, 110, 269, 100, 460, 355, 1101, 383]);
    const probiotic = getMibanLimitedProduct("herbalife-probiotic-1829")!;
    expect(probiotic.detail.sourceNote).toContain("2026年8月31日");
    expect(probiotic.detail.sourceNote).toContain("未发布明确换新公告");
    const vitaminC = getMibanLimitedProduct("herbalife-vitamin-c-1346")!;
    expect(vitaminC.skus.map(sku => sku.name)).toEqual(["草莓味", "橙子味"]);
    expect(vitaminC.skus.map(sku => sku.priceCny)).toEqual([100, 100]);
    expect(vitaminC.skus.map(sku => sku.image)).not.toEqual([vitaminC.skus[0].image, vitaminC.skus[0].image]);
  });
  it.each([
    ["herbalife-protein-400g", "protein-400g", 240, [587, 163, 879, 1711], "AFXOsDAQpAvslefz.png"],
    ["herbalife-probiotic-1829", "probiotic-1829", 269, [663, 521, 667, 1087], "TfYBGwbRmmAKQDek.png"],
  ] as const)("%s uses the transparent cutout only for the card while preserving official hero assets, expected detail images and measured bounds", (key, asset, price, bounds, cutout) => {
    const product = getMibanLimitedProduct(key)!;
    const base = `https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/${asset}`;
    const officialImages = [`${base}/01.jpg`, `${base}/02.jpg`, `${base}/03.${asset === "protein-400g" ? "jpg" : "png"}`, `${base}/04.${asset === "protein-400g" ? "jpg" : "png"}`];
    const expectedDetailImages = key === "herbalife-probiotic-1829"
      ? ["01-7e8619290743.jpg", "02-859ed1a7773c.jpg", "03-1f15b9dc12b8.jpg", "04-5360af7ae914.jpg", "05-0563441fc287.jpg", "06-7195ac7ab551.jpg", "07-eefd8ed91bb3.jpg", "08-f77a44cc6011.jpg", "09-86eac0367b78.jpg"]
        .map(file => `${base}/user-probiotic-20261202/${file}`)
      : officialImages;
    const measurement = herbalifeListImageBounds[key];

    expect(product.card.image).toBe(`https://files.manuscdn.com/user_upload_by_module/session_file/310519663304753420/${cutout}`);
    expect(product.detail.productImage).toBe(officialImages[0]);
    expect(product.detail.heroImages).toEqual(officialImages.slice(0, 2));
    expect(product.detail.detailImages).toEqual(expectedDetailImages);
    expect(product.detail.detailImages).not.toContain(product.card.image);
    expect(product.skus).toHaveLength(1);
    expect(product.skus[0].image).toBe(officialImages[0]);
    expect(product.skus[0].heroImages).toEqual([officialImages[0]]);
    expect(product.skus[0].detailImages).toEqual(expectedDetailImages);
    expect(product.skus[0].priceCny).toBe(price);
    expect(measurement).toEqual({ width: 2048, height: 2048, bounds });
  });
  it("places all seven inactive country cards after every active card by default", () => {
    // 全国省份精选保留为目录入口，不再在首页重复渲染一张聚合卡。
    const rows = homeCollections(mibanLimitedCollections
      .filter(c => c.slug !== "provinces")
      .map(c => ({ ...c, isActive: c.defaultActive })));
    setViewer(true, rows);
    const order = cardOrder();
    expect(order).toHaveLength(rows.length);
    expect(order.slice(-mibanCountryCollections.length)).toEqual(mibanCountryCollections.map(c => c.slug));
    expect(order.slice(0, -mibanCountryCollections.length).every(slug => !mibanCountryCollections.some(c => c.slug === slug))).toBe(true);
  });
  it("moves any inactive selection to the bottom, preserving order inside both groups", () => {
    const rows = homeCollections(mibanLimitedCollections.map(c => ({ ...c, isActive: true })));
    setViewer(true, rows);
    const baseline = cardOrder();
    const inactive = new Set(["guizhou", "spain", "herbalife", "amway", "norway"]);
    setViewer(true, rows.map(c => ({ ...c, isActive: !inactive.has(c.slug) })));
    expect(cardOrder()).toEqual([...baseline.filter(slug => !inactive.has(slug)), ...baseline.filter(slug => inactive.has(slug))]);
  });
  it("returns relisted cards to the active group and continues hiding inactive cards from ordinary users", () => {
    const rows = homeCollections(mibanLimitedCollections.map(c => ({ ...c, isActive: c.defaultActive || c.slug === "france" })));
    setViewer(true, rows);
    const order = cardOrder();
    const inactive = rows.filter(c => !c.isActive).map(c => c.slug);
    expect(order.slice(-inactive.length)).toEqual(inactive);
    expect(order.indexOf("france")).toBeLessThan(order.indexOf("germany"));
    setViewer(false, rows);
    expect(cardOrder()).toEqual(order.filter(slug => !inactive.includes(slug)));
  });
  it("inactive cards use a right-side grayscale gradient; active and ordinary-visible cards stay fully colored", () => {
    const rows = homeCollections(mibanLimitedCollections.map(c => ({ ...c, isActive: c.defaultActive })));
    setViewer(true, rows);
    const html = render(<LimitedSale />);
    expect(html.match(/data-testid="limited-off-shelf-gradient"/g)).toHaveLength(7);
    expect(html.match(/data-grayscale-side="right"/g)).toHaveLength(7);
    expect(html).toContain("mix-blend-mode:saturation");
    expect(html).toContain("linear-gradient(to right");
    expect(html).toContain("pointer-events-none absolute inset-0 z-20");
    setViewer(true, rows.map(row => ({ ...row, isActive: true })));
    expect(render(<LimitedSale />)).not.toContain('data-testid="limited-off-shelf-gradient"');
    setViewer(false, rows);
    expect(render(<LimitedSale />)).not.toContain('data-testid="limited-off-shelf-gradient"');
  });
  it.each(mibanCountryCollections)("$slug has exactly one card, CTA and real attention label for admin, an empty off-shelf detail blocked by its unregistered channel, and no public visibility", country => {
    const rows = [{ slug: country.slug, title: country.title, isActive: false }];
    setViewer(true, rows);
    const list = render(<LimitedSale />);
    expect(list).toContain(`data-brand-slug="${country.slug}"`);
    expect(list).toContain(`/miban-countries/${country.slug}-card-v1.webp`);
    expect(list.match(new RegExp(`data-testid="brand-cta-${country.slug}"`, "g"))).toHaveLength(1);
    expect(list).toContain(`href="/p/proj_hzxm2t/limited/${country.slug}"`);
    expect(list.match(/limited-off-shelf-badge/g)).toHaveLength(1);
    expect(list).toContain(`data-testid="${country.slug}-attention"`);
    const detail = renderToStaticMarkup(<Router ssrPath={`/p/proj_hzxm2t/limited/${country.slug}`}><LimitedCategoryGate slug={country.slug}><LimitedBrandProducts /></LimitedCategoryGate></Router>);
    expect(detail).toContain(country.title);
    expect(detail).toContain("已下架");
    expect(() => resolveMibanD09Channel({ channelId: `miban-limited:brand:${country.slug}` })).toThrow("未知展示频道");
    expect(detail).toContain("展示频道未登记或校验失败，暂不可按此频道购买");
    expect(detail).not.toContain("data-product-key");
    expect(detail).not.toContain(">购买<");
    setViewer(false, rows);
    expect(render(<LimitedSale />)).not.toContain(`data-brand-slug="${country.slug}"`);
    expect(render(<LimitedCategoryGate slug={country.slug}><div>COUNTRY SECRET</div></LimitedCategoryGate>)).not.toContain("COUNTRY SECRET");
  });
  it("ordinary users cannot render hidden category content", () => {
    setViewer(false, [{ slug: "herbalife", isActive: true }]);
    const html = render(<LimitedCategoryGate slug="spain"><div>SECRET PRODUCT CONTENT</div></LimitedCategoryGate>);
    expect(html).toContain("limited-category-unavailable");
    expect(html).not.toContain("SECRET PRODUCT CONTENT");
  });
  it.each(["amway", "marykay", "nuskin"])("%s retains the upstream real entry and blocks inactive official-detail direct links", slug => {
    setViewer(true, [{ slug, isActive: true }]);
    expect(render(<LimitedSale />)).toContain(`href="/p/proj_hzxm2t/limited/${slug}"`);
    const pathSlug = getMibanLimitedCollectionSlugForPath(`/p/proj_hzxm2t/limited/official/${slug}-official-1`, getMibanLimitedProduct);
    setViewer(false, [{ slug, isActive: false }]);
    expect(render(<LimitedCategoryGate slug={pathSlug}><div>OFFICIAL SECRET</div></LimitedCategoryGate>)).not.toContain("OFFICIAL SECRET");
    setViewer(true, [{ slug, isActive: false }]);
    const admin = render(<LimitedCategoryGate slug={pathSlug}><div>OFFICIAL PREVIEW</div></LimitedCategoryGate>);
    expect(admin).toContain("OFFICIAL PREVIEW");
    expect(admin).toContain("已下架");
  });
  it("ordinary users see only active cards, even if a malformed response includes inactive rows", () => {
    setViewer(false, [{ slug: "herbalife", isActive: true }, { slug: "amway", isActive: true }, { slug: "spain", isActive: false }]);
    const html = render(<LimitedSale />);
    expect(html).toContain('data-brand-slug="herbalife"');
    expect(html).toContain('data-brand-slug="amway"');
    expect(html).not.toContain('data-brand-slug="spain"');
    expect(html).not.toContain("limited-off-shelf-badge");
  });
  it("administrator sees inactive card and its category/detail content with off-shelf labels", () => {
    setViewer(true, [{ slug: "spain", isActive: false }, { slug: "herbalife", isActive: true }]);
    const list = render(<LimitedSale />);
    expect(list).toContain('data-brand-slug="spain"');
    expect(list).toContain("limited-off-shelf-badge");
    const detail = render(<LimitedCategoryGate slug="spain"><div>ADMIN READ ONLY CONTENT</div></LimitedCategoryGate>);
    expect(detail).toContain("ADMIN READ ONLY CONTENT");
    expect(detail).toContain("已下架");
    expect(detail).toContain("管理员可见，仅供查看");
  });
  it("a client-side role or preview flag cannot reuse another user's privileged cached response", () => {
    setViewer(true, [{ slug: "spain", isActive: false }]);
    ui.user = { id: 40, role: "super_admin" };
    expect(render(<LimitedSale />)).not.toContain('data-brand-slug="spain"');
    ui.user = { id: 28, role: "user", isAdmin: true };
    expect(render(<LimitedCategoryGate slug="spain"><div>SECRET</div></LimitedCategoryGate>)).not.toContain("SECRET");
    ui.user = { id: 28, role: "super_admin" }; ui.data.canPreviewInactive = false;
    expect(render(<LimitedSale />)).not.toContain('data-brand-slug="spain"');
  });
  it("administrator browses only eight Spain storefront products under an inactive category; retired ham stays hidden and no purchase CTA appears", () => {
    setViewer(true, [{ slug: "spain", isActive: false }]);
    ui.availability = mibanLimitedProducts.filter(p => p.brand === "西班牙").flatMap(p => p.skus.map(sku => ({ productKey: p.key, skuId: sku.id, isOnSale: false, isOffShelf: true })));
    const html = renderToStaticMarkup(<Router ssrPath="/p/proj_hzxm2t/limited/spain"><LimitedBrandProducts /></Router>);
    const storefront = mibanLimitedProducts.filter(p => p.brand === "西班牙" && !p.hiddenFromStorefront);
    expect(storefront).toHaveLength(8);
    for (const product of storefront) expect(html).toContain(`data-product-key="${product.key}"`);
    expect(html.match(/data-product-key="/g)).toHaveLength(8);
    expect(html).not.toContain('data-product-key="spain-iberian-ham"');
    expect(html.match(/limited-off-shelf-badge/g)).toHaveLength(8);
    expect(html.match(/data-testid="limited-off-shelf-gradient"/g)).toHaveLength(8);
    expect(html.match(/data-grayscale-side="left"/g)).toHaveLength(8);
    expect(html).not.toContain(">购买<");
  });
  it("loading, pre-fetch cache and errors cannot flash product details or cards", () => {
    setViewer(true, [{ slug: "spain", isActive: false }]); ui.isLoading = true;
    expect(render(<LimitedCategoryGate slug="spain"><div>SECRET</div></LimitedCategoryGate>)).not.toContain("SECRET");
    ui.isLoading = false; ui.isFetchedAfterMount = false;
    expect(render(<LimitedSale />)).not.toContain('data-brand-slug="spain"');
    ui.isFetchedAfterMount = true; ui.isError = true;
    expect(render(<LimitedSale />)).not.toContain('data-brand-slug="spain"');
    expect(render(<LimitedCategoryGate slug="spain"><div>SECRET</div></LimitedCategoryGate>)).not.toContain("SECRET");
    ui.isError = false;
  });
  it("cart uses active categories rather than administrator-visible categories", () => {
    const cart = source("../client/src/pages/miban/LimitedProductCart.tsx");
    expect(cart).toContain("activeSlugs.has(slug)");
    expect(cart).not.toContain("visibleSlugs.has(slug)");
  });
  it("admin can see all configured switches and relist empty or inactive categories", () => {
    setViewer(true, []);
    const html = render(<LimitedProductsPanel />);
    for (const c of mibanLimitedCollections) expect(html).toContain(`collection-toggle-${c.slug}`);
    expect(html).toContain("上架西班牙精选");
    expect(html).toContain("上架安利日用精选");
    expect(html).toContain("商品原有上下架和库存保持不变");
  });
});

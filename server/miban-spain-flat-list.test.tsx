import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import ts from "typescript";
import { Router } from "wouter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import { resolveMibanD09Channel } from "../shared/miban-architecture-d09-channels";

// Offline only: actual list, category gate and catalog. No backend/DB module,
// network, inventory initialization, app mount, order submission or wallet.
const ui = vi.hoisted(() => ({
  admin: false, active: true, availability: [] as any[],
  channelPending: false, channelError: false,
}));
// Substitute only transport responses; exercise both real catalog/channel hooks.
vi.mock("../client/src/lib/trpc", () => ({ trpc: {
  productBasics: { catalog: { useQuery: () => ({
    data: { products: mibanLimitedProducts.filter(product => product.brand === "西班牙"), revision: "offline-spain-catalog-v1" },
    isPending: false, isFetching: false, isError: false,
  }) } },
  mibanChannelsD09: { channel: { useQuery: (input: { channelId: string }) => ({
    data: resolveMibanD09Channel(input), isPending: ui.channelPending,
    isFetching: false, isError: ui.channelError,
  }) } },
} }));
vi.mock("../client/src/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: ui.admin ? { id: 28, role: "super_admin" } : null, loading: false }),
}));
vi.mock("../client/src/pages/miban/LimitedProductCart", () => ({ LimitedCartButton: () => null }));
vi.mock("../client/src/pages/miban/useMibanUsdtCnyRate", async importOriginal => ({
  ...(await importOriginal<any>()), useMibanUsdtCnyRate: () => 7,
}));
vi.mock("../client/src/pages/miban/MibanImage", () => ({
  MibanImage: ({ src, alt }: { src: string; alt: string }) => React.createElement("img", { src, alt }),
}));
vi.mock("../client/src/pages/miban/mibanTrpc", () => ({
  mtrpc: { limitedProduct: {
    publicCollections: { useQuery: () => ({
      data: { viewerUserId: ui.admin ? 28 : null, canPreviewInactive: ui.admin,
        collections: [{ slug: "spain", title: "西班牙精选", isActive: ui.active }] },
      isLoading: false, isError: false, isFetchedAfterMount: true,
    }) },
    publicAvailability: { useQuery: () => ({ data: ui.availability, isLoading: false }) },
  } },
}));
import LimitedBrandProducts from "../client/src/pages/miban/LimitedBrandProducts";
import { LimitedCategoryGate } from "../client/src/pages/miban/useMibanLimitedCollections";

const base = "/p/proj_hzxm2t/limited";
const spain = mibanLimitedProducts.filter(product => product.brand === "西班牙");
const wines = spain.filter(product => product.checkoutGroupKey === "spain-wines");
const hams = spain.filter(product => product.key.startsWith("spain-ham-"));
const legacyHam = spain.find(product => product.key === "spain-iberian-ham")!;
const publicProducts = [...wines, ...hams];
const expectedHams = [
  ["spain-ham-clover-white", "四叶草火腿白标", 3000, "white"],
  ["spain-ham-clover-green", "四叶草火腿绿标", 3500, "green"],
  ["spain-ham-clover-red", "四叶草火腿红标", 4300, "red"],
  ["spain-ham-clover-black", "四叶草火腿黑标", 4800, "black"],
  ["spain-ham-rodriguez", "罗德里格斯火腿", 2800, "rodriguez"],
] as const;
const renderList = (path = `${base}/spain`) => load(renderToStaticMarkup(
  <Router ssrPath={path}><LimitedCategoryGate slug="spain"><LimitedBrandProducts /></LimitedCategoryGate></Router>
));
const keys = ($: ReturnType<typeof load>) => $("a[data-product-key]").map((_, node) => $(node).attr("data-product-key")).get();
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const detailSource = read("../client/src/pages/miban/HerbalifeRedGinsengDetail.tsx");
const detailAst = ts.createSourceFile("detail.tsx", detailSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function initializer(name: string) {
  const matches: ts.Expression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer) matches.push(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(detailAst);
  expect(matches).toHaveLength(1);
  return matches[0].getText(detailAst);
}
function evaluate(expression: string, bindings: Record<string, unknown>) {
  expect(expression).not.toMatch(/useQuery|useMutation|fetch\s*\(/);
  const js = ts.transpileModule(`return (${expression});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function(...Object.keys(bindings), js)(...Object.values(bindings));
}
// Resolve the real pure gate dependencies; readiness/selection are explicit fixtures,
// never a replacement implementation of the production sale predicate.
function saleGate(bindings: Record<string, any>) {
  const deps: Record<string, any> = {
    catalog: { ready: true }, activeSkuId: bindings.selectedSku?.id ?? "",
    selectionInvalidated: false, ...bindings,
  };
  for (const name of ["selectedSkuValid", "runtimeSkuOnSale", "isProductBasicsActive"]) {
    if (initializer("isOnSale").includes(name)) deps[name] = evaluate(initializer(name), deps);
  }
  return evaluate(initializer("isOnSale"), deps);
}
function withProduct(product: LimitedProduct, run: () => void) {
  const index = mibanLimitedProducts.findIndex(item => item.key === product.key);
  const original = mibanLimitedProducts[index];
  mibanLimitedProducts[index] = product;
  try { run(); } finally { mibanLimitedProducts[index] = original; }
}

beforeEach(() => {
  vi.stubEnv("DEV", false);
  ui.admin = false;
  ui.active = true;
  ui.channelPending = false;
  ui.channelError = false;
  ui.availability = spain.flatMap(product => product.skus.map(sku => ({
    productKey: product.key, skuId: sku.id,
    isOnSale: product.status === "on_sale" && sku.active,
    isOffShelf: product.status === "off_sale" || !sku.active,
  })));
});
afterEach(() => vi.unstubAllEnvs());

describe("Spain flat brand list: three wines and five independent hams; retired legacy identity stays hidden", () => {
  it.each([false, true])("ordinary viewer sees eight sibling full-card product links in DEV=%s, with no ham landing entry", dev => {
    vi.stubEnv("DEV", dev);
    const $ = renderList();
    const cards = $("a[data-product-key]");
    expect(wines).toHaveLength(3);
    expect(hams).toHaveLength(5);
    expect(keys($)).toEqual(publicProducts.map(product => product.key));
    expect(cards).toHaveLength(8);
    const parent = cards.first().parent()[0];
    cards.each((index, node) => {
      const card = $(node);
      expect(card.parent()[0]).toBe(parent);
      expect(card.attr("href")).toBe(`${base}/${publicProducts[index].key}${dev ? "?preview=1" : ""}`);
      expect(card.children("article")).toHaveLength(1);
      expect(card.find("article img")).toHaveLength(1);
      expect(card.find("a, button")).toHaveLength(0);
    });
    // Only the three wines and five latest hams have storefront product links.
    expect($("section a")).toHaveLength(8);
    expect($(`a[href^='${base}/spain-iberian-ham']`)).toHaveLength(0);
    expect($(`a[href='${base}/spain-ham']`)).toHaveLength(0);
    expect($(`a[href='${base}/spain-hams']`)).toHaveLength(0);
    for (const product of publicProducts) {
      const card = $(`a[data-product-key='${product.key}']`);
      const sku = product.skus.find(item => item.active)!;
      expect(card.find("h2").text()).toBe(product.card.title);
      expect(card.find("img").attr("src")).toBe(product.card.image);
      expect(card.find("img").attr("alt")).toBe(product.card.title);
      expect(card.text()).toContain(`≈ ¥${sku.priceCny.toFixed(2)}`);
      expect(card.text()).toContain((sku.priceCny / 7).toFixed(2));
    }
    for (const [key, name, price, visual] of expectedHams) {
      expect(hams.find(product => product.key === key)?.status).toBe("on_sale");
      expect(hams.find(product => product.key === key)?.publicPreview).toBeUndefined();
      const card = $(`a[data-product-key='${key}']`);
      expect(card.find("h2").text()).toBe(name);
      expect(card.text()).toContain(`≈ ¥${price.toFixed(2)}`);
      expect(card.find("img").attr("src")).toBe(`/miban-spain/ham/v2/${visual}/list-centered.webp`);
      expect(card.text()).not.toContain("资料预览");
      expect(card.text()).toContain("购买");
      expect(card.find("button, input, select, a[href*='/buy']")).toHaveLength(0);
    }
  });

  it.each([false, true])("public and administrators both see eight products and never the retired hidden ham in DEV=%s", dev => {
    vi.stubEnv("DEV", dev);
    expect(legacyHam).toMatchObject({ status: "off_sale", hiddenFromStorefront: true });
    expect(legacyHam.skus.map(sku => [sku.id, sku.priceCny, sku.active])).toEqual([
      ["spain-ham-sliced-single", 60, false], ["spain-ham-whole-leg", 2400, false],
    ]);
    // Hidden is a storefront exclusion, not a role or sale-state permission.
    const activeHiddenFixture: LimitedProduct = { ...legacyHam, status: "on_sale",
      skus: legacyHam.skus.map(sku => ({ ...sku, active: true })) };
    ui.availability = spain.flatMap(product => product.skus.map(sku => ({ productKey: product.key, skuId: sku.id, isOnSale: true })));
    for (const product of [legacyHam, activeHiddenFixture]) {
      withProduct(product, () => {
        for (const admin of [false, true]) {
          ui.admin = admin;
          const $ = renderList(`${base}/spain?preview=1`);
          expect(keys($)).toEqual(publicProducts.map(item => item.key));
          expect(keys($)).toHaveLength(8);
          expect($(`a[data-product-key='${legacyHam.key}']`)).toHaveLength(0);
          expect($(`a[href^='${base}/${legacyHam.key}']`)).toHaveLength(0);
        }
      });
    }
  });

  it.each([false, true])("an explicitly non-hidden off-sale fixture retains the generic admin-only read-only behavior in DEV=%s", dev => {
    vi.stubEnv("DEV", dev);
    const inactiveFixture: LimitedProduct = { ...legacyHam, hiddenFromStorefront: false, status: "off_sale", publicPreview: true,
      skus: legacyHam.skus.map(sku => ({ ...sku, active: false })) };
    withProduct(inactiveFixture, () => {
      expect(keys(renderList())).toEqual([...wines, ...hams].map(product => product.key));
      ui.admin = true;
      const $ = renderList();
      expect(keys($)).toHaveLength(9);
      const old = $(`a[data-product-key='${legacyHam.key}']`);
      expect(old.find("[data-testid='limited-off-shelf-badge']")).toHaveLength(1);
      expect(old.text()).not.toContain("购买");
      expect(old.find("img").attr("src")).toBe(legacyHam.card.image);
    });
  });

  it("public draft preview uses an active catalog SKU without availability and falls back to its own image", () => {
    const product = hams[0];
    const sku = product.skus[0];
    const draftProduct: LimitedProduct = { ...product, status: "draft", publicPreview: true };
    ui.availability = [];
    withProduct({ ...draftProduct, card: { ...product.card, image: "" },
      skus: [{ ...sku, id: `${sku.id}-inactive-test-only`, active: false, priceCny: 1, image: "/not-the-selected-sku.webp" }, sku],
    }, () => {
      const $ = renderList();
      const card = $(`a[data-product-key='${product.key}']`);
      expect(keys($)).toEqual([product.key]);
      expect(card.find("img").attr("src")).toBe(sku.image);
      expect(card.text()).toContain(`≈ ¥${sku.priceCny.toFixed(2)}`);
      expect(card.text()).toContain("资料预览");
      expect(card.text()).not.toContain("购买");
    });
    withProduct({ ...draftProduct, publicPreview: false }, () => expect(keys(renderList())).not.toContain(product.key));
    withProduct({ ...draftProduct, skus: product.skus.map(item => ({ ...item, active: false })) }, () => expect(keys(renderList())).not.toContain(product.key));
  });

  it("production list requires true runtime availability for each on-sale ham", () => {
    const allHams = [...hams, legacyHam];
    for (const runtime of [undefined, false, "true"]) {
      ui.availability = allHams.flatMap(product => product.skus.map(sku => ({ productKey: product.key, skuId: sku.id, isOnSale: runtime })));
      expect(keys(renderList())).toEqual([]);
    }
    ui.availability = allHams.flatMap(product => product.skus.map(sku => ({ productKey: product.key, skuId: sku.id, isOnSale: true })));
    expect(keys(renderList())).toEqual(hams.map(product => product.key));
    for (const sku of legacyHam.skus) {
      ui.availability = [{ productKey: legacyHam.key, skuId: sku.id, isOnSale: true }];
      const $ = renderList();
      expect(keys($)).toEqual([]);
      expect($(`a[data-product-key='${legacyHam.key}']`)).toHaveLength(0);
    }
  });

  it.each([false, true])("category off still blocks all ordinary links even with preview=1 in DEV=%s", dev => {
    vi.stubEnv("DEV", dev);
    ui.active = false;
    const $ = renderList(`${base}/spain?preview=1`);
    expect($("[data-testid='limited-category-unavailable']")).toHaveLength(1);
    expect(keys($)).toHaveLength(0);
    ui.admin = true;
    const admin = renderList();
    expect(keys(admin)).toEqual(publicProducts.map(product => product.key));
    expect(keys(admin)).toHaveLength(8);
    expect(admin("[data-testid='limited-category-off-shelf']").text()).toContain("管理员可见，仅供查看");
    expect(admin("a[data-product-key] [data-testid='limited-off-shelf-badge']")).toHaveLength(8);
    expect(admin("a[data-product-key]").text()).not.toContain("购买");
  });

  it("draft preview cannot change the real detail isOnSale or category purchase gate in DEV or production", () => {
    const before = JSON.stringify(spain);
    for (const product of hams) {
      expect(product.status).toBe("on_sale");
      expect(product.publicPreview).toBeUndefined();
      const currentProduct: LimitedProduct = { ...product, status: "draft", publicPreview: true };
      const selectedSku = currentProduct.skus.find(item => item.active)!;
      expect(currentProduct).toMatchObject({ status: "draft", publicPreview: true });
      for (const localPreviewMode of [false, true]) {
        expect(evaluate(initializer("isPreviewProduct"), { currentProduct, localPreviewMode })).toBe(true);
        for (const isCollectionActive of [false, true]) {
          // Even a permissive runtime response cannot sell a draft catalog product.
          expect(saleGate({
            currentProduct, selectedSku, localPreviewMode, isCollectionActive,
            isOffShelf: false, canPreviewInactive: false, availabilityLoading: false,
            availabilityBySku: new Map([[`${currentProduct.key}:${selectedSku.id}`, { isOnSale: true }]]),
          })).toBe(false);
        }
      }
    }
    for (const currentProduct of publicProducts) {
      const selectedSku = currentProduct.skus.find(item => item.active)!;
      for (const localPreviewMode of [false, true]) {
        expect(saleGate({
          currentProduct, selectedSku, localPreviewMode, isCollectionActive: false,
          isOffShelf: false, canPreviewInactive: false, availabilityLoading: false,
          availabilityBySku: new Map([[`${currentProduct.key}:${selectedSku.id}`, { isOnSale: true }]]),
        })).toBe(false);
      }
    }
    expect(detailSource).toContain("if (!isOnSale || authLoading || isPreviewProduct");
    expect(read("../client/src/pages/miban/LimitedProductCart.tsx")).toContain('product?.status === "on_sale" && sku?.active');
    expect(JSON.stringify(spain)).toBe(before);
  });

  it("an unresolved or failed real channel hook cannot render Spain product links", () => {
    ui.channelPending = true;
    expect(keys(renderList())).toEqual([]);
    ui.channelPending = false;
    ui.channelError = true;
    expect(keys(renderList())).toEqual([]);
    ui.channelError = false;
    expect(keys(renderList())).toEqual(publicProducts.map(product => product.key));
  });
});

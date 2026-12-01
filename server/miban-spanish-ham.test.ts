import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import sharp from "sharp";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { HERBALIFE_THEME } from "../shared/herbalife-theme";
import { getMibanLimitedBrandByName } from "../shared/miban-limited-brand-config";
import { getMibanLimitedProduct, getMibanLimitedProductSku, getMibanLimitedProductSkuIncludingInactive, mibanLimitedProducts } from "../shared/miban-limited-products";
import { mibanSpanishHamProduct, mibanSpanishHamProducts } from "../shared/miban-spanish-ham";
import { groupMibanCartItems } from "../shared/miban-cart-checkout";
import { cnyToU } from "../client/src/pages/miban/useMibanUsdtCnyRate";

// Offline only. No live page, backend/router, DB, availability hook, order harness,
// wallet or API imports/execution. Extract only actual pure initializers/JSX.
// The sole SSR substitute is MibanImage -> an inert native img; no API mocks.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const detailPath = "../client/src/pages/miban/HerbalifeRedGinsengDetail.tsx";
const parse = (source: string) => ts.createSourceFile("presentation.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const detailAst = () => parse(read(detailPath));
const base = "/miban-spain/ham/v1";
const stories = Array.from({ length: 9 }, (_, i) => `${base}/story-${String(i + 1).padStart(2, "0")}.webp`);
const assets = [...stories, `${base}/connector.webp`, `${base}/list.webp`, `${base}/sliced-hero.webp`, `${base}/whole-hero.webp`];
const skuFixtures = [
  { id: "spain-ham-sliced-single", priceCny: 60, unitLabel: "包", name: "切片单包", hero: `${base}/sliced-hero.webp` },
  { id: "spain-ham-whole-leg", priceCny: 2400, unitLabel: "只", name: "整只火腿", hero: `${base}/whole-hero.webp` },
] as const;
const newHamFixtures = [
  { key: "spain-ham-clover-white", visual: "white", name: "四叶草火腿白标", priceCny: 3000, classification: "Cebo Ibérico（白标）", bloodline: "50%", ageing: "36个月", sourceId: 123 },
  { key: "spain-ham-clover-green", visual: "green", name: "四叶草火腿绿标", priceCny: 3500, classification: "Campo Ibérico（绿标）", bloodline: "50%", ageing: "42个月", sourceId: 126 },
  { key: "spain-ham-clover-red", visual: "red", name: "四叶草火腿红标", priceCny: 4300, classification: "Bellota Ibérico（红标）", bloodline: "50%", ageing: "60个月", sourceId: 125 },
  { key: "spain-ham-clover-black", visual: "black", name: "四叶草火腿黑标", priceCny: 4800, classification: "Bellota 100% Ibérico（黑标）", bloodline: "100%", ageing: "60个月", sourceId: 124 },
  { key: "spain-ham-rodriguez", visual: "rodriguez", name: "罗德里格斯火腿", priceCny: 2800, classification: "Rodriguez（官网品牌标识）", bloodline: "未明确", ageing: "+24 MESES", sourceId: 122 },
].map(fixture => ({ ...fixture, id: `${fixture.key}-whole` }));
const wineFixtures = [
  { key: "spain-romanico", id: "spain-romanico-750ml", priceCny: 328 },
  { key: "spain-marthu", id: "spain-marthu-750ml", priceCny: 198 },
  { key: "spain-fidencio", id: "spain-fidencio-750ml", priceCny: 168 },
];
function ham() {
  const product = getMibanLimitedProduct("spain-iberian-ham");
  expect(product, "ham must be registered in the real shared catalog").toBeDefined();
  return product!;
}
function walk(node: ts.Node, visitor: (node: ts.Node) => void) {
  visitor(node);
  ts.forEachChild(node, child => walk(child, visitor));
}
function expression(ast: ts.SourceFile, name: string) {
  const matches: ts.Expression[] = [];
  walk(ast, node => {
    if (!ts.isVariableDeclaration(node) || !node.initializer) return;
    const named = ts.isIdentifier(node.name) && node.name.text === name;
    const state = ts.isArrayBindingPattern(node.name) && node.name.elements.some(element =>
      ts.isBindingElement(element) && ts.isIdentifier(element.name) && element.name.text === name);
    if (named || state) matches.push(node.initializer);
  });
  expect(matches, `one real ${name} initializer`).toHaveLength(1);
  return matches[0];
}
function initializer(name: string) {
  const ast = detailAst();
  return expression(ast, name).getText(ast);
}
function evaluate(source: string, bindings: Record<string, unknown> = {}) {
  expect(source).not.toMatch(/useQuery|useMutation|useEffect|fetch\s*\(|preparePayment|createOrder|walletPayment/);
  const js = ts.transpileModule(`return (${source});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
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
function pureFunction(ast: ts.SourceFile, name: string, bindings: Record<string, unknown> = {}) {
  const node = ast.statements.find((item): item is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(item) && item.name?.text === name);
  expect(node, `real independent presentation function ${name}`).toBeDefined();
  return evaluate(node!.getText(ast).replace(/^export\s+/, ""), bindings);
}
function imagePresentation({ variant, priority: _priority, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { variant?: string; priority?: boolean }) {
  return React.createElement("img", { ...props, "data-miban-image-variant": variant });
}
function connectedPosters() {
  return pureFunction(parse(read("../client/src/pages/miban/MibanConnectedPosters.tsx")), "MibanConnectedPosters", {
    React, MibanImage: imagePresentation,
  }) as React.ComponentType<{ images: string[]; title: string; background: string; connectorImage: string }>;
}
function renderPosters(images = stories) {
  const product = ham();
  return renderToStaticMarkup(React.createElement(connectedPosters(), {
    images, title: product.detail.title, ...product.detail.posterPresentation!,
  }));
}
function flags(currentProduct = ham()) {
  const currentBrand = getMibanLimitedBrandByName(currentProduct.brand);
  const isSpainProduct = evaluate(initializer("isSpainProduct"), { currentBrand });
  return {
    isSpainProduct,
    isSpainWineProduct: evaluate(initializer("isSpainWineProduct"), { currentProduct, isSpainProduct }),
    isSpainHamProduct: evaluate(initializer("isSpainHamProduct"), { currentProduct, isSpainProduct }),
  };
}
function jsxExpressions(ast: ts.SourceFile, predicate: (text: string) => boolean) {
  const matches: ts.Expression[] = [];
  walk(ast, node => {
    if (ts.isJsxExpression(node) && node.expression && predicate(node.expression.getText(ast))) matches.push(node.expression);
  });
  return matches;
}

describe("Spanish ham: five independent on-sale products and the unchanged historical product identity", () => {
  it("registers five on-sale ham products and retains the hidden retired product with two inactive historical SKU IDs", () => {
    const products = mibanLimitedProducts.filter(product => product.key === "spain-iberian-ham" || product.checkoutGroupKey === "spain-ham");
    expect(products).toHaveLength(6);
    expect(products).toEqual([...mibanSpanishHamProducts, mibanSpanishHamProduct]);
    expect(ham()).toBe(mibanSpanishHamProduct);
    expect(ham()).toMatchObject({ key: "spain-iberian-ham", brand: "西班牙", category: "西班牙火腿", status: "off_sale", hiddenFromStorefront: true, checkoutGroupKey: "spain-ham", detail: { skuSelectionLabel: "规格" }, orderPolicy: { commissionEligible: false, allowAddressBook: true, allowFavorite: true, enableReview: false } });
    expect(ham().publicPreview).toBeUndefined();
    expect(ham().skus.map(sku => sku.id)).toEqual(skuFixtures.map(sku => sku.id));
    expect(ham().skus.filter(sku => sku.active)).toHaveLength(0);
    expect(mibanLimitedProducts.filter(product => product.key === ham().key)).toHaveLength(1);
    for (const fixture of skuFixtures) {
      expect(mibanLimitedProducts.flatMap(product => product.skus).filter(sku => sku.id === fixture.id)).toHaveLength(1);
    }
  });

  it.each(skuFixtures)("$id preserves the approved CNY price, unit and selected packaging", fixture => {
    const product = ham();
    const sku = getMibanLimitedProductSkuIncludingInactive(product, fixture.id)!;
    expect(getMibanLimitedProductSku(product, fixture.id)).toBeUndefined();
    expect(sku).toMatchObject({ id: fixture.id, name: fixture.name, priceCny: fixture.priceCny, unitLabel: fixture.unitLabel, active: false, quantityPerOrder: 1, maxPurchaseQty: 10, image: fixture.hero, heroImages: [fixture.hero] });
    expect(sku.marketPriceCny).toBeUndefined();
    expect(sku.netContentText).not.toMatch(/750\s*ml|瓶/i);
    expect(evaluate(initializer("productHeroImages"), { selectedSku: sku, currentProduct: product })).toEqual([fixture.hero]);
    expect(evaluate(initializer("detailImages"), { selectedSku: sku, currentProduct: product })).toEqual(stories);
    expect(evaluate(initializer("checkoutProductImage"), { selectedSku: sku, currentProduct: product })).toBe(fixture.hero);
    expect(JSON.stringify(sku)).not.toMatch(/"(?:priceU|priceUsdt|usdtPrice|fixedUPrice|usdtCnyRate|stockQty|stockQuantity|inventory|remainingStock)"\s*:/i);
  });

  it("retains nine historical catalog entries but only eight storefront products/eleven active SKUs with the wines unchanged", () => {
    const products = mibanLimitedProducts.filter(product => product.brand === "西班牙" || product.key.startsWith("spain-"));
    expect(products).toHaveLength(9);
    expect(products.flatMap(product => product.skus)).toHaveLength(13);
    expect(new Set(products.flatMap(product => product.skus.map(sku => sku.id))).size).toBe(13);
    expect(products.map(product => product.key).sort()).toEqual([...wineFixtures.map(wine => wine.key), ...newHamFixtures.map(fixture => fixture.key), ham().key].sort());
    const storefront = products.filter(product => !product.hiddenFromStorefront);
    expect(storefront).toHaveLength(8);
    expect(storefront.map(product => product.key).sort()).toEqual([...wineFixtures.map(wine => wine.key), ...newHamFixtures.map(fixture => fixture.key)].sort());
    expect(storefront.every(product => product.status === "on_sale")).toBe(true);
    expect(products.flatMap(product => product.skus).filter(sku => sku.active)).toHaveLength(11);
    const wines = products.filter(product => product.checkoutGroupKey === "spain-wines");
    expect(wines.map(product => product.key)).toEqual(wineFixtures.map(wine => wine.key));
    for (const fixture of wineFixtures) {
      const product = getMibanLimitedProduct(fixture.key)!;
      expect(product.skus).toHaveLength(2);
      expect(product.skus[0]).toMatchObject({ id: fixture.id, priceCny: fixture.priceCny, unitLabel: "瓶", active: true });
      expect(product.skus[1]).toMatchObject({ id: `${fixture.key}-case-6bottles`, priceCny: fixture.priceCny * 6, unitLabel: "箱", active: true, bottleCountPerUnit: 6 });
    }
  });

  it("all catalog image references resolve to exactly the thirteen approved local assets", () => {
    const product = ham();
    const references = [product.card.image, product.detail.productImage, ...product.detail.heroImages,
      ...product.detail.detailImages!, product.detail.posterPresentation!.connectorImage,
      ...product.skus.flatMap(sku => [sku.image!, ...sku.heroImages!])];
    expect([...new Set(references)].sort()).toEqual([...assets].sort());
    expect(readdirSync(new URL(`../client/public${base}/`, import.meta.url)).sort()).toEqual(assets.map(path => path.split("/").pop()!).sort());
    expect(new Set(assets.map(path => createHash("sha256").update(readFileSync(new URL(`../client/public${path}`, import.meta.url))).digest("hex"))).size).toBe(13);
  });
});

describe("Spanish ham: new five-product official facts and isolated v2 galleries", () => {
  it("uses five stable product keys and five globally unique whole-display SKU IDs without migrating historical IDs", () => {
    expect(mibanSpanishHamProducts.map(product => product.key)).toEqual(newHamFixtures.map(fixture => fixture.key));
    expect(mibanSpanishHamProducts.flatMap(product => product.skus.map(sku => sku.id))).toEqual(newHamFixtures.map(fixture => fixture.id));
    for (const fixture of newHamFixtures) {
      expect(mibanLimitedProducts.filter(product => product.key === fixture.key)).toHaveLength(1);
      expect(mibanLimitedProducts.flatMap(product => product.skus).filter(sku => sku.id === fixture.id)).toHaveLength(1);
      expect(getMibanLimitedProductSkuIncludingInactive(ham(), fixture.id)).toBeUndefined();
    }
  });

  it.each(newHamFixtures)("$key keeps the exact official name/CNY price and on-sale status with one weight-unconfirmed SKU", fixture => {
    const product = getMibanLimitedProduct(fixture.key)!;
    expect(product).toBe(mibanSpanishHamProducts.find(item => item.key === fixture.key));
    expect(product).toMatchObject({
      key: fixture.key, status: "on_sale", brand: "西班牙", category: "西班牙火腿", checkoutGroupKey: "spain-ham",
      card: { title: fixture.name },
      detail: { title: fixture.name, skuSelectionLabel: "规格", factSheet: { title: "商品资料" } },
      orderPolicy: { commissionEligible: false, allowAddressBook: true, allowFavorite: true, enableReview: false },
    });
    expect(product.publicPreview).toBeUndefined();
    expect(product.skus).toHaveLength(1);
    const sku = getMibanLimitedProductSku(product, fixture.id)!;
    expect(sku).toMatchObject({ id: fixture.id, name: fixture.name, priceCny: fixture.priceCny, active: true, quantityPerOrder: 1, unitLabel: "只", netContentText: "实际重量以商品标签为准", maxPurchaseQty: 10 });
    expect(sku.marketPriceCny).toBeUndefined();
    const facts = new Map(product.detail.factSheet!.items.map(item => [item.label, item.value]));
    expect(facts.get("官网来源")).toBe(`http://cachares.com/id-${fixture.sourceId}.html?t=zh-cn`);
    expect(facts.get("官网标价")).toBe(`${fixture.priceCny}元（人民币）`);
    expect(facts.get("官网分类")).toBe(fixture.classification);
    expect(facts.get("血统")).toContain(fixture.bloodline);
    expect(facts.get("熟成")).toContain(fixture.ageing);
    expect(facts.get("重量")).toBe("实际重量以商品标签为准");
    expect(product.detail.sourceNote).toContain(facts.get("官网来源"));
    expect(product.detail.description).toContain(fixture.name);
    expect(product.detail.description!.length).toBeLessThan(130);
    expect(product.detail.logistics).toEqual([]);
    expect(JSON.stringify(product)).not.toMatch(/\d+(?:\.\d+)?\s*(?:kg|公斤|千克)|橡木果饲养|(?:50|100)%橡果|卡斯蒂利亚|胡埃斯卡|进口授权|授权代理|全生命周期|全程放牧|保健|疗效|750\s*ml/i);
    expect(JSON.stringify(product)).not.toMatch(/"(?:priceU|priceUsdt|usdtPrice|fixedUPrice|usdtCnyRate|stockQty|stockQuantity|inventory|remainingStock)"\s*:/i);
    if (fixture.visual === "white" || fixture.visual === "green" || fixture.visual === "rodriguez") {
      expect(JSON.stringify(product)).not.toMatch(/Bellota|橡果|橡木果/);
    }
    if (fixture.visual === "rodriguez") {
      expect(JSON.stringify(product)).not.toMatch(/伊比利亚黑猪|50%|100%/);
      expect(facts.get("熟成")).toBe("+24 MESES（官网海报标注）");
    }
  });

  it.each(newHamFixtures)("$key has list plus nine ordered new images; only the decorative connector may reference v1", fixture => {
    const product = getMibanLimitedProduct(fixture.key)!;
    const sku = getMibanLimitedProductSku(product, fixture.id)!;
    const directory = `/miban-spain/ham/v2/${fixture.visual}`;
    const expectedStories = [`${directory}/hero.webp`, ...Array.from({ length: 8 }, (_, i) => `${directory}/story-${String(i + 2).padStart(2, "0")}.webp`)];
    expect(product.card.image).toBe(`${directory}/list-centered.webp`);
    expect(product.detail.productImage).toBe(`${directory}/list-centered.webp`);
    expect(sku.image).toBe(`${directory}/list-centered.webp`);
    expect(product.detail.heroImages).toEqual([expectedStories[0]]);
    expect(sku.heroImages).toEqual([expectedStories[0]]);
    expect(product.detail.detailImages).toEqual(expectedStories);
    expect(sku.detailImages).toEqual(expectedStories);
    expect(product.detail.posterPresentation).toEqual({ background: "#F4EAD8", connectorImage: `${base}/connector.webp` });
    const references = [product.card.image, product.detail.productImage, ...product.detail.heroImages, ...product.detail.detailImages!, sku.image!, ...sku.heroImages!, ...sku.detailImages!];
    expect(new Set(references).size).toBe(10);
    expect(references.every(path => path.startsWith(`${directory}/`))).toBe(true);
    expect(references).not.toContain(`${directory}/story-01.webp`);
    expect(evaluate(initializer("productHeroImages"), { selectedSku: sku, currentProduct: product })).toEqual([expectedStories[0]]);
    expect(evaluate(initializer("detailImages"), { selectedSku: sku, currentProduct: product })).toEqual(expectedStories);
    const html = renderToStaticMarkup(React.createElement(connectedPosters(), { images: expectedStories, title: product.detail.title, ...product.detail.posterPresentation! }));
    const $ = load(html);
    expect($('img[data-miban-image-variant="poster"]').map((_, element) => $(element).attr("src")).get()).toEqual(expectedStories);
    expect($('[data-testid="miban-poster-seam"]')).toHaveLength(8);
    // Asset generation belongs to the parent task: path/order contracts are tested
    // here without asserting file existence before those 50 new images are ready.
  });

  it("history lookup is pure, includes inactive SKUs and never changes active-only purchase semantics", () => {
    const originals = [ham(), ...mibanSpanishHamProducts, ...wineFixtures.map(fixture => getMibanLimitedProduct(fixture.key)!)];
    const inactiveFixtures = originals.map(product => ({ ...product, skus: product.skus.map(sku => ({ ...sku, active: false })) }));
    for (const original of [...originals, ...inactiveFixtures]) {
      const product = structuredClone(original);
      const before = JSON.stringify(product);
      for (const sku of product.skus) {
        Object.freeze(sku);
      }
      Object.freeze(product.skus);
      Object.freeze(product);
      for (const sku of product.skus) {
        expect(getMibanLimitedProductSkuIncludingInactive(product, sku.id)).toBe(sku);
        expect(getMibanLimitedProductSku(product, sku.id)).toBe(sku.active ? sku : undefined);
      }
      for (const invalid of ["", "unknown-sku", `${product.key}-missing`]) {
        expect(getMibanLimitedProductSkuIncludingInactive(product, invalid)).toBeUndefined();
        expect(getMibanLimitedProductSku(product, invalid)).toBeUndefined();
      }
      expect(JSON.stringify(product)).toBe(before);
    }
    const ast = parse(read("../shared/miban-limited-products.ts"));
    const history = ast.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "getMibanLimitedProductSkuIncludingInactive")!;
    expect(history.body!.getText(ast)).toBe("{\n  return product.skus.find(sku => sku.id === skuId);\n}");
  });

  it("retired historical SKUs stay non-purchasable even with stale runtime availability or an explicit on-sale product fixture", () => {
    for (const currentProduct of [ham(), { ...ham(), status: "on_sale" as const }]) {
    for (const fixture of skuFixtures) {
      const selectedSku = getMibanLimitedProductSkuIncludingInactive(currentProduct, fixture.id)!;
      expect(selectedSku.active).toBe(false);
      expect(getMibanLimitedProductSku(currentProduct, fixture.id)).toBeUndefined();
      const availabilityBySku = new Map([[`${currentProduct.key}:${selectedSku.id}`, { isOnSale: true }]]);
      const bindings = { currentProduct, selectedSku, isCollectionActive: true, isOffShelf: false, canPreviewInactive: false, availabilityLoading: false, availabilityBySku, isPreviewProduct: false };
      for (const localPreviewMode of [false, true]) {
        expect(saleGate({ ...bindings, localPreviewMode })).toBe(false);
        expect(evaluate(initializer("activeSkus"), { ...bindings, localPreviewMode })).toEqual([]);
      }
    }
    }
  });

  it("five distinct new products share the ham cart group without merging IDs or mixing in wines", () => {
    const products = [...mibanSpanishHamProducts, ...wineFixtures.map(fixture => getMibanLimitedProduct(fixture.key)!)];
    const items = products.flatMap((product, index) => product.skus.map(sku => ({
      productKey: product.key, skuId: sku.id, checkoutGroupKey: product.checkoutGroupKey!,
      groupLabel: product.checkoutGroupKey === "spain-ham" ? "西班牙火腿" : "西班牙红酒",
      priceCny: sku.priceCny, quantity: index < mibanSpanishHamProducts.length ? index + 1 : 1,
    })));
    const groups = groupMibanCartItems(items);
    expect(groups.map(group => group.checkoutGroupKey)).toEqual(["spain-ham", "spain-wines"]);
    expect(groups[0].items.map(item => item.productKey)).toEqual(newHamFixtures.map(fixture => fixture.key));
    expect(groups[0].items.map(item => item.skuId)).toEqual(newHamFixtures.map(fixture => fixture.id));
    expect(groups[0].totalCny).toBe(newHamFixtures.reduce((sum, fixture, index) => sum + fixture.priceCny * (index + 1), 0));
    expect(groups[1].items.every(item => item.checkoutGroupKey === "spain-wines")).toBe(true);
  });
});

describe("Spanish ham: decode the actual local WebP assets", () => {
  it.each(assets)("%s exists and fully decodes; stories are 1080x1920 and connector has real transparency", async path => {
    const file = new URL(`../client/public${path}`, import.meta.url);
    expect(existsSync(file), path).toBe(true);
    const bytes = readFileSync(file);
    expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
    const metadata = await sharp(bytes, { failOn: "warning" }).metadata();
    expect(metadata.format).toBe("webp");
    const decoded = await sharp(bytes, { failOn: "warning" }).raw().toBuffer({ resolveWithObject: true });
    expect(decoded.info.width).toBe(metadata.width);
    expect(decoded.info.height).toBe(metadata.height);
    expect(decoded.data.length).toBe(decoded.info.width * decoded.info.height * decoded.info.channels);
    expect(decoded.info.width).toBeGreaterThan(0);
    expect(decoded.info.height).toBeGreaterThan(0);
    if (stories.includes(path)) {
      expect(metadata.width).toBe(1080);
      expect(metadata.height).toBe(1920);
    }
    if (path === `${base}/connector.webp`) {
      expect(metadata).toMatchObject({ width: 1200, height: 800, hasAlpha: true });
      expect(decoded.info.channels).toBe(4);
      const alpha = await sharp(bytes).extractChannel("alpha").raw().toBuffer();
      expect(alpha.some(value => value === 0), "transparent background pixels").toBe(true);
      expect(alpha.some(value => value > 0), "visible connector pixels").toBe(true);
      expect(alpha.some(value => value > 0 && value < 255), "soft transparent edge pixels").toBe(true);
    }
  });
});

describe("Spanish ham: real pure pricing, query/state and production sale gates", () => {
  it.each([...skuFixtures, ...newHamFixtures])("$id dynamically displays CNY/U at changing public rates, including selection subtotal", fixture => {
    expect(vi.isMockFunction(cnyToU)).toBe(false);
    const Price = pureFunction(detailAst(), "Price", { React, cnyToU, HERBALIFE_THEME });
    const SelectionPrice = pureFunction(parse(read("../client/src/pages/miban/MibanWinePurchaseSheet.tsx")), "WineSelectionPrice", { React, cnyToU });
    const snapshots: string[] = [];
    for (const rate of [6.6541, 7.2, 8]) {
      expect(cnyToU(fixture.priceCny, rate)).toBeCloseTo(fixture.priceCny / rate, 12);
      snapshots.push(cnyToU(fixture.priceCny, rate).toFixed(2));
      const html = renderToStaticMarkup(React.createElement(Price, { value: fixture.priceCny, usdtCnyRate: rate }));
      expect(html).toContain(cnyToU(fixture.priceCny, rate).toFixed(2));
      expect(html).toContain("USDT");
      expect(html).toContain(`¥${fixture.priceCny.toFixed(2)}`);
      expect(html).not.toContain("line-through");
      const cny = fixture.priceCny * 3;
      const subtotal = renderToStaticMarkup(React.createElement(SelectionPrice, { cny, rate, accent: "#831C25" }));
      expect(subtotal).toContain(cnyToU(cny, rate).toFixed(2));
      expect(subtotal).toContain(`≈ ¥${cny.toFixed(2)}`);
    }
    expect(new Set(snapshots).size).toBe(3);
    expect(read("../shared/miban-spanish-ham.ts")).not.toMatch(/\b(?:6\.6541|7\.2|priceU|priceUsdt|usdtPrice|fixedUPrice)\b/);
  });

  it.each(skuFixtures)("$id retains retired historical identity and quantity on URL/state round-trip without restoring purchase lookup", fixture => {
    const product = ham();
    const sku = getMibanLimitedProductSkuIncludingInactive(product, fixture.id)!;
    expect(getMibanLimitedProductSku(product, fixture.id)).toBeUndefined();
    const normalize = pureFunction(detailAst(), "normalizePurchaseQuantity");
    const ast = detailAst();
    const selectedState = expression(ast, "selectedSkuId");
    const quantityState = expression(ast, "quantity");
    expect(ts.isCallExpression(selectedState) && selectedState.expression.getText(ast) === "useState").toBe(true);
    expect(ts.isCallExpression(quantityState) && quantityState.expression.getText(ast) === "useState").toBe(true);
    for (const quantity of [1, 3, sku.maxPurchaseQty]) {
      const checkoutPathBase = `/p/proj_hzxm2t/limited/${product.key}/buy`;
      const path = evaluate(initializer("checkoutPath"), { checkoutPathBase, activeSkuId: sku.id, requestedAnnualPlan: false, purchaseQuantity: quantity, ...flags(product) });
      const url = new URL(path, "https://offline.example.test");
      expect(url.pathname).toBe(checkoutPathBase);
      expect([...url.searchParams.entries()]).toEqual([["sku", sku.id], ["quantity", String(quantity)]]);
      const selected = evaluate((selectedState as ts.CallExpression).arguments[0].getText(ast), { checkoutSkuId: url.searchParams.get("sku") });
      const qty = evaluate((quantityState as ts.CallExpression).arguments[0].getText(ast), { checkoutQuery: url.searchParams, normalizePurchaseQuantity: normalize });
      expect(selected()).toBe(sku.id);
      expect(qty()).toBe(quantity);
      expect(evaluate(initializer("purchaseQuantity"), { quantity: qty(), maxQuantity: sku.maxPurchaseQty, normalizePurchaseQuantity: normalize })).toBe(quantity);
    }
    for (const invalid of [null, "", "0", "-1", "1.5", "NaN"]) expect(normalize(invalid, sku.maxPurchaseQty)).toBe(1);
    expect(normalize(100, sku.maxPurchaseQty)).toBe(sku.maxPurchaseQty);
  });

  it.each([...newHamFixtures, ...skuFixtures.map(fixture => ({ ...fixture, key: "spain-iberian-ham" }))])("$id is on-sale but still requires true production runtime availability and all catalog/selection/category gates", fixture => {
    const catalogProduct = getMibanLimitedProduct(fixture.key)!;
    // Explicit on-sale/active fixture preserves both old specifications' real
    // production gate coverage; the retired catalog object is never mutated.
    const currentProduct = fixture.key === "spain-iberian-ham"
      ? { ...catalogProduct, status: "on_sale" as const, hiddenFromStorefront: false, skus: catalogProduct.skus.map(sku => ({ ...sku, active: true })) }
      : catalogProduct;
    const selectedSku = getMibanLimitedProductSku(currentProduct, fixture.id)!;
    const key = `${currentProduct.key}:${selectedSku.id}`;
    const bindings = { isCollectionActive: true, isOffShelf: false, canPreviewInactive: false, currentProduct, selectedSku, isPreviewProduct: false, ...flags(currentProduct), localPreviewMode: false };
    expect(currentProduct.status).toBe("on_sale");
    expect(currentProduct.publicPreview).toBeUndefined();
    expect(evaluate(initializer("isPreviewProduct"), bindings)).toBe(false);
    for (const availabilityLoading of [true, false]) {
      for (const availabilityBySku of [new Map(), new Map([[key, { isOnSale: false }]]), new Map([[key, { isOnSale: "true" }]])]) {
        expect(saleGate({ ...bindings, availabilityLoading, availabilityBySku })).toBe(false);
        if (!availabilityLoading) expect(evaluate(initializer("activeSkus"), { ...bindings, availabilityLoading, availabilityBySku })).toEqual([]);
      }
    }
    const available = new Map([[key, { isOnSale: true }]]);
    expect(saleGate({ ...bindings, availabilityLoading: true, availabilityBySku: available })).toBe(false);
    expect(saleGate({ ...bindings, availabilityLoading: false, availabilityBySku: available })).toBe(true);
    expect(saleGate({ ...bindings, selectedSku: undefined, availabilityLoading: false, availabilityBySku: available })).toBe(false);
    for (const localPreviewMode of [false, true]) {
      const ready = { ...bindings, localPreviewMode, availabilityLoading: false, availabilityBySku: available };
      for (const blocked of [{ catalog: { ready: false } }, { selectionInvalidated: true }, { activeSkuId: `${selectedSku.id}-stale` }, { isCollectionActive: false }, { isOffShelf: true }, { selectedSku: { ...selectedSku, active: false } }]) {
        expect(saleGate({ ...ready, ...blocked })).toBe(false);
      }
      for (const status of ["draft", "off_sale"] as const) {
        const blockedProduct = { ...currentProduct, status, publicPreview: true };
        expect(saleGate({ ...ready, currentProduct: blockedProduct })).toBe(false);
      }
    }
    expect(evaluate(initializer("activeSkus"), { ...bindings, availabilityLoading: false, availabilityBySku: available })).toEqual([selectedSku]);
    // Loading may expose the catalog selection, but never authorizes a production sale.
    expect(evaluate(initializer("activeSkus"), { ...bindings, availabilityLoading: true, availabilityBySku: new Map() })).toEqual(currentProduct.skus.filter(sku => sku.active));
    const draftProduct = { ...currentProduct, status: "draft" as const, publicPreview: true };
    expect(evaluate(initializer("isPreviewProduct"), { ...bindings, currentProduct: draftProduct })).toBe(true);
    expect(evaluate(initializer("activeSkus"), { ...bindings, currentProduct: draftProduct, isPreviewProduct: true, availabilityLoading: false, availabilityBySku: new Map() })).toEqual(currentProduct.skus.filter(sku => sku.active));
  });

  it("historical cart rows retain both old ham specifications and remain separate from all three wines without authorizing purchase", () => {
    const products = [ham(), ...wineFixtures.map(wine => getMibanLimitedProduct(wine.key)!)];
    const items = products.flatMap(product => product.skus.map((sku, i) => ({
      productKey: product.key, skuId: sku.id, checkoutGroupKey: product.checkoutGroupKey!,
      groupLabel: product.checkoutGroupKey === "spain-ham" ? "西班牙火腿" : "西班牙红酒",
      priceCny: sku.priceCny, quantity: product === ham() ? (i === 0 ? 3 : 2) : 1,
    })));
    const groups = groupMibanCartItems(items);
    expect(groups).toHaveLength(2);
    expect(groups.map(group => group.checkoutGroupKey)).toEqual(["spain-ham", "spain-wines"]);
    expect(groups[0]).toMatchObject({ itemCount: 5, totalCny: 60 * 3 + 2400 * 2 });
    expect(groups[0].items).toEqual(items.slice(0, 2));
    expect(groups[1]).toMatchObject({ itemCount: 6, totalCny: wineFixtures.reduce((sum, wine) => sum + wine.priceCny * 7, 0) });
    expect(groups[1].items).toEqual(items.slice(2));
    const source = read(detailPath);
    const cartAdd = source.match(/addCartItem\(\{([\s\S]*?)\}\);/)?.[1];
    expect(cartAdd).toContain("checkoutGroupKey: currentProduct.checkoutGroupKey ?? currentProduct.key");
    expect(cartAdd).toContain("skuId: selectedSku.id");
    expect(cartAdd).toContain("priceCny: selectedSku.priceCny");
    expect(cartAdd).toContain("quantity: purchaseQuantity");
    expect(cartAdd).not.toMatch(/priceU|cnyToU|usdtCnyRate/);
  });
});

describe("Spanish ham: connected posters render natural full images and eight transparent seams", () => {
  it("SSR renders nine real main images in order and eight inert connector overlays", () => {
    const $ = load(renderPosters());
    const container = $('[data-testid="miban-connected-posters"]');
    expect(container).toHaveLength(1);
    expect(container.attr("style")).toContain(`background:${ham().detail.posterPresentation!.background}`);
    expect(container.attr("class")).not.toContain("overflow-hidden");
    const figures = container.children("figure");
    expect(figures).toHaveLength(9);
    expect(container.find('img[data-miban-image-variant="poster"]')).toHaveLength(9);
    expect(container.find('[data-testid="miban-poster-seam"]')).toHaveLength(8);
    figures.each((index, node) => {
      const figure = $(node);
      expect(figure.attr("class")).toBe("relative m-0 p-0");
      expect(figure.attr("class")).not.toMatch(/overflow-hidden|aspect-|h-\[/);
      const image = figure.children('img[data-miban-image-variant="poster"]');
      expect(image.attr("src")).toBe(stories[index]);
      expect(image.attr("width")).toBe("1080");
      expect(image.attr("height")).toBe("1920");
      expect(image.attr("class")).toBe("block h-auto w-full");
      expect(image.attr("style")).toContain("aspect-ratio:9 / 16");
      expect(image.attr("class")).not.toMatch(/object-cover|absolute|h-full/);
      expect(image.attr("loading")).toBe("lazy");
      expect(figure.find('[data-testid="miban-poster-seam"]')).toHaveLength(index < 8 ? 1 : 0);
    });
  });

  it("each seam crosses the bottom by half its own height and alternates right/left without intercepting input", () => {
    const $ = load(renderPosters());
    $('[data-testid="miban-poster-seam"]').each((index, node) => {
      const seam = $(node);
      expect(seam.attr("src")).toBe(ham().detail.posterPresentation!.connectorImage);
      expect(seam.attr("data-miban-image-variant")).toBe("original");
      expect(seam.attr("width")).toBe("1200");
      expect(seam.attr("height")).toBe("800");
      expect(seam.attr("aria-hidden")).toBe("true");
      expect(seam.attr("alt")).toBe("");
      expect(seam.attr("class")).toContain("pointer-events-none absolute bottom-0 z-10 h-auto");
      const style = seam.attr("style")!;
      expect(style).toContain("translateY(50%)");
      if (index % 2 === 1) {
        expect(style).toContain("left:0");
        expect(style).not.toContain("right:");
        expect(style).toContain("width:46%");
        expect(style).toContain("scaleX(-1)");
      } else {
        expect(style).toContain("right:0");
        expect(style).not.toContain("left:");
        expect(style).toContain("width:54%");
        expect(style).not.toContain("scaleX");
      }
      expect(style).not.toMatch(/background:|height:|overflow:/);
    });
    const html = renderPosters();
    expect(html).not.toMatch(/750\s*ml|预览|核验|<footer|<button|USDT|钱包/i);
  });

  it("the final image never receives a trailing connector, including the single-image boundary", () => {
    for (const count of [0, 1, 2, 9]) {
      const $ = load(renderPosters(stories.slice(0, count)));
      expect($("figure")).toHaveLength(count);
      expect($('[data-testid="miban-poster-seam"]')).toHaveLength(Math.max(0, count - 1));
      expect($("figure").last().find('[data-testid="miban-poster-seam"]')).toHaveLength(0);
    }
  });

  it("the detail page passes the actual catalog poster config and suppresses the old generic image caption", () => {
    const ast = detailAst();
    const gates = jsxExpressions(ast, text => text.startsWith("detailImages.length > 0 &&") && text.includes("<MibanConnectedPosters"));
    expect(gates).toHaveLength(1);
    // The real conditional selects the connected branch. Unselected legacy JSX
    // cannot execute, and only its MibanImage presentation leaf is substituted.
    const element = evaluate(gates[0].getText(ast), {
      React, currentProduct: ham(), detailImages: stories, MibanConnectedPosters: connectedPosters(),
    });
    const html = renderToStaticMarkup(element);
    expect(load(html)('[data-testid="miban-poster-seam"]')).toHaveLength(8);
    const caption = jsxExpressions(ast, text => text.startsWith("!currentProduct.detail.posterPresentation &&"));
    expect(caption).toHaveLength(1);
    expect(evaluate(caption[0].getText(ast), { currentProduct: ham() })).toBe(false);
    expect(read(detailPath)).toContain('from "./MibanConnectedPosters"');
  });
});

describe("Spanish ham: wine-only wording and existing invoice route are preserved", () => {
  it("the actual Spain wine flag selects only the three wines and no ham gallery or SKU claims 750ml", () => {
    for (const product of mibanLimitedProducts.filter(product => product.brand === "西班牙")) {
      expect(flags(product).isSpainWineProduct, product.key).toBe(product.brand === "西班牙" && product.checkoutGroupKey === "spain-wines");
    }
    expect(flags(ham()).isSpainHamProduct).toBe(true);
    const ast = detailAst();
    const gates = jsxExpressions(ast, text => text.startsWith("!isSpainWineProduct &&"));
    expect(gates).toHaveLength(1);
    expect(ts.isBinaryExpression(gates[0])).toBe(true);
    const visible = (gates[0] as ts.BinaryExpression).left.getText(ast);
    expect(evaluate(visible, flags(ham()))).toBe(true);
    for (const product of mibanSpanishHamProducts) {
      expect(flags(product).isSpainWineProduct).toBe(false);
      expect(evaluate(visible, flags(product))).toBe(true);
      expect(JSON.stringify(product)).not.toMatch(/750\s*ml|瓶/i);
    }
    for (const fixture of wineFixtures) {
      const wine = getMibanLimitedProduct(fixture.key)!;
      expect(evaluate(visible, flags(wine))).toBe(false);
      expect(wine.detail.tags.join(" ")).not.toMatch(/单瓶|整箱|按需选择/);
    }
    expect(JSON.stringify(ham())).not.toMatch(/750\s*ml|资料预览|仅供.*核验|尚未上架/i);
    const footer: ts.JsxElement[] = [];
    walk(ast, node => {
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === "footer") footer.push(node);
    });
    expect(footer.filter(node => /预览|核验|设计|参考/.test(node.getText(ast)))).toHaveLength(0);
    expect(read(detailPath)).not.toMatch(/火腿[^\n]*仅供[^\n]*预览|本地预览说明|本地预览素材|当前为火腿视觉预览/);
    expect(ham().detail.logistics).toEqual([]);
    expect(ham().detail.notices).toEqual([]);
  });

  it("source only: ham uses generic signed-wallet createOrder and its unchanged optional invoice flow", () => {
    const source = read(detailPath);
    expect(source).toContain("const createOrder = mtrpc.limitedProduct.createOrder.useMutation");
    const support = source.indexOf("support = await mibanUtils.limitedProduct.invoiceSupport.fetch");
    const prepared = source.indexOf("const preparedPayment = await walletPayment.preparePayment()");
    expect(support).toBeGreaterThan(0);
    expect(support).toBeLessThan(prepared);
    const input = source.slice(source.indexOf("const input = {", prepared), source.indexOf("const callbacks =", prepared));
    expect(input).toContain("productKey: currentProduct.key");
    expect(input).toContain("skuId: selectedSku.id");
    expect(input).toContain("quantity: purchaseQuantity");
    expect(input).toContain("paymentQuoteToken: preparedPayment.paymentQuoteToken");
    expect(input).toContain("...(invoice.invoiceRequest ? { invoiceRequest: invoice.invoiceRequest } : {})");
    expect(source).toMatch(/if \(isAnnualPlan\) \{\s*createAnnualOrder\.mutate\(input, callbacks\);\s*\} else \{\s*createOrder\.mutate\(input, callbacks\);/);
    expect(source).not.toMatch(/(?:ham|Ham)(?:Create|create|OrderMutation|InvoiceMutation)/);
    const backend = read("./miban.ts");
    const normalOrder = backend.slice(backend.indexOf("  createOrder: d36AddressProcedure"), backend.indexOf("  createCartOrder: d36AddressProcedure"));
    const cartOrder = backend.slice(backend.indexOf("  createCartOrder: d36AddressProcedure"));
    for (const route of [normalOrder, cartOrder]) {
      expect(route).toContain("invoiceRequest: mibanInvoiceRequestSchema.optional()");
      expect(route).toContain("if (input.invoiceRequest) await readyD08OrderInvoice()");
      expect(route).toMatch(/insertMibanOrderInvoiceRequest\(\{ transaction, orderId(?:: createdOrderId)?, userId, invoiceRequest: input\.invoiceRequest \}\)/);
    }
    const readiness = read("./miban-architecture-d08-runtime.ts");
    expect(readiness).toContain('readyD08OrderInvoice = () => prepareD08ReadonlyInfrastructure(undefined, ["miban_order_invoice_requests"])');
    const invoiceSource = read("./miban-order-invoice.ts");
    const persistInvoice = invoiceSource.slice(invoiceSource.indexOf("export async function insertMibanOrderInvoiceRequest("), invoiceSource.indexOf("export async function readMibanOrderInvoiceRequests("));
    expect(persistInvoice).toContain("mibanInvoiceRequestSchema.safeParse(params.invoiceRequest)");
    expect(persistInvoice).toContain("await params.transaction.execute(");
    expect(persistInvoice).toContain("INSERT INTO miban_order_invoice_requests");
    expect(persistInvoice).not.toMatch(/getDbConnection|CREATE TABLE|\.commit\(|\.beginTransaction\(/);
    expect(normalOrder).toContain("getResolvedMibanLimitedProduct(input.productKey)");
    expect(cartOrder).toContain("catalog.find(product => product.key === item.productKey)");
    expect(cartOrder).toContain("const checkoutGroupKey = product.checkoutGroupKey ?? product.key;");
    expect(cartOrder).toContain("groupedLines.set(checkoutGroupKey, group)");
  });
});

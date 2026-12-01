import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { load } from "cheerio";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMibanLimitedProduct, getMibanLimitedProductSku, type LimitedProduct } from "../shared/miban-limited-products";
import { getMibanLimitedBrandByName, SPAIN_THEME } from "../shared/miban-limited-brand-config";
import { MibanHamInformation } from "../client/src/pages/miban/MibanHamInformation";
import { MibanWineInformation } from "../client/src/pages/miban/MibanWineInformation";
import { MibanCheckoutConfirmationDetails, type MibanCheckoutProductSummary } from "../client/src/pages/miban/MibanCheckoutConfirmationDetails";
import { getMibanImageSource } from "../client/src/pages/miban/MibanImage";
import type { MibanInvoiceDraft } from "../client/src/pages/miban/MibanInvoiceRequestForm";

// Offline presentation only: real catalog/components, no app mount, wallet/API mocks,
// router, availability calls, DB, network, order submission or inventory initialization.
// Extract actual pure JSX/initializers rather than execute page hooks.
beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => vi.unstubAllGlobals());
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const detailSource = read("../client/src/pages/miban/HerbalifeRedGinsengDetail.tsx");
const cartSource = read("../client/src/pages/miban/LimitedProductCart.tsx");
const parse = (source: string) => ts.createSourceFile("presentation.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const detailAst = parse(detailSource);
const cartAst = parse(cartSource);
const fixtures = [
  { key: "spain-ham-clover-white", name: "四叶草火腿白标", visual: "white" },
  { key: "spain-ham-clover-green", name: "四叶草火腿绿标", visual: "green" },
  { key: "spain-ham-clover-red", name: "四叶草火腿红标", visual: "red" },
  { key: "spain-ham-clover-black", name: "四叶草火腿黑标", visual: "black" },
  { key: "spain-ham-rodriguez", name: "罗德里格斯火腿", visual: "rodriguez" },
] as const;
const offInvoice: MibanInvoiceDraft = { enabled: false, type: "personal", title: "个人", taxNo: "" };
const companyInvoice: MibanInvoiceDraft = { enabled: true, type: "company", title: "离线呈现检查公司", taxNo: "OFFLINE-NOT-SAVED" };
function walk(node: ts.Node, visitor: (node: ts.Node) => void) {
  visitor(node);
  ts.forEachChild(node, child => walk(child, visitor));
}
function initializer(name: string, ast = detailAst) {
  const matches: ts.Expression[] = [];
  walk(ast, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer) matches.push(node.initializer);
  });
  expect(matches, `one real ${name} initializer`).toHaveLength(1);
  return matches[0].getText(ast);
}
function evaluate(source: string, bindings: Record<string, unknown>) {
  expect(source).not.toMatch(/useQuery|useMutation|useEffect|fetch\s*\(|preparePayment|createOrder|walletPayment/);
  const js = ts.transpileModule(`return (${source});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
  }).outputText;
  return new Function(...Object.keys(bindings), js)(...Object.values(bindings));
}
function expressionWhere(predicate: (text: string) => boolean) {
  const matches: ts.Expression[] = [];
  walk(detailAst, node => {
    if (ts.isJsxExpression(node) && node.expression && predicate(node.expression.getText(detailAst))) matches.push(node.expression);
  });
  expect(matches).toHaveLength(1);
  return matches[0].getText(detailAst);
}
function summaryExpression(ast: ts.SourceFile) {
  const matches: ts.Expression[] = [];
  walk(ast, node => {
    if (!ts.isJsxSelfClosingElement(node) || node.tagName.getText(ast) !== "MibanCheckoutConfirmationDetails") return;
    const items = node.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(ast) === "items");
    if (items && ts.isJsxAttribute(items) && items.initializer && ts.isJsxExpression(items.initializer) && items.initializer.expression) matches.push(items.initializer.expression);
  });
  expect(matches).toHaveLength(1);
  return matches[0].getText(ast);
}
function productFor(key: string) {
  const product = getMibanLimitedProduct(key);
  expect(product, `${key} must exist in real catalog`).toBeDefined();
  return product!;
}
function flags(currentProduct: LimitedProduct) {
  const currentBrand = getMibanLimitedBrandByName(currentProduct.brand);
  const isSpainProduct = evaluate(initializer("isSpainProduct"), { currentBrand });
  const isSpainHamProduct = evaluate(initializer("isSpainHamProduct"), { currentProduct, isSpainProduct });
  return {
    isSpainProduct, isSpainHamProduct,
    isSpainWineProduct: evaluate(initializer("isSpainWineProduct"), { currentProduct, isSpainProduct }),
    isSpainHamPosterProduct: evaluate(initializer("isSpainHamPosterProduct"), { currentProduct, isSpainHamProduct }),
  };
}
function confirmation(items: MibanCheckoutProductSummary[], invoiceDraft = offInvoice) {
  return renderToStaticMarkup(React.createElement(MibanCheckoutConfirmationDetails, {
    items, invoiceDraft, receiverName: "离线呈现检查", receiverPhone: "--", receiverAddress: "仅离线组件呈现，未保存或提交", userNote: "离线备注", deliverySchedule: "按订单安排配送",
  }));
}
function singleSummary(product: LimitedProduct, quantity = 2): MibanCheckoutProductSummary[] {
  const selectedSku = getMibanLimitedProductSku(product, `${product.key}-whole`)!;
  expect(selectedSku).toBeDefined();
  const checkoutProductImage = evaluate(initializer("checkoutProductImage"), { selectedSku, currentProduct: product });
  return evaluate(summaryExpression(detailAst), { currentProduct: product, selectedSku, checkoutProductImage, purchaseQuantity: quantity, isAnnualPlan: false, totalQuantity: quantity });
}

describe("five independent ham pages: real catalog name/image and readonly final confirmation", () => {
  it.each(fixtures)("$key maps its own name and selected SKU image into 64px confirmation", fixture => {
    const product = productFor(fixture.key);
    const sku = getMibanLimitedProductSku(product, `${fixture.key}-whole`)!;
    expect(product.status).toBe("on_sale");
    expect(product.publicPreview).toBeUndefined();
    expect(product.detail.title).toBe(fixture.name);
    expect(sku.name).toBe(fixture.name);
    expect(sku.image).toBe(`/miban-spain/ham/v2/${fixture.visual}/list-centered.webp`);
    expect(flags(product)).toMatchObject({ isSpainHamProduct: true, isSpainWineProduct: false, isSpainHamPosterProduct: true });
    const summary = singleSummary(product);
    expect(summary[0]).toMatchObject({ name: fixture.name, image: sku.image, quantity: `2${sku.unitLabel}`, specification: `${sku.name} · ${sku.netContentText}` });
    const $ = load(confirmation(summary, companyInvoice));
    const line = $("[data-checkout-product]");
    expect(line).toHaveLength(1);
    expect(line.find("[data-checkout-product-name]").text()).toBe(fixture.name);
    const image = line.find("img");
    expect(image.attr("src")).toBe(getMibanImageSource(sku.image, "thumbnail"));
    expect(image.attr("alt")).toBe(fixture.name);
    expect(image.attr("width")).toBe("64");
    expect(image.attr("height")).toBe("64");
    expect(image.attr("data-miban-image-variant")).toBe("thumbnail");
    expect(image.attr("class")).toContain("rounded-[4px]");
    expect(image.attr("class")).toContain("object-contain");
    expect($("body").text()).toContain(companyInvoice.title);
    expect($("body").text()).toContain(companyInvoice.taxNo);
    expect($("input, select, button")).toHaveLength(0);
  });

  it("cart final confirmation preserves each selected snapshot image, name, SKU and quantity", () => {
    const items = fixtures.map((fixture, index) => {
      const product = productFor(fixture.key);
      const sku = product.skus[0];
      return { productKey: product.key, skuId: sku.id, productName: product.detail.title, skuName: sku.name, image: sku.image, netContentText: sku.netContentText, unitLabel: sku.unitLabel, quantity: index + 1 };
    });
    const summaries: MibanCheckoutProductSummary[] = evaluate(summaryExpression(cartAst), { items });
    const $ = load(confirmation(summaries));
    expect($("[data-checkout-product]")).toHaveLength(5);
    $("[data-checkout-product]").each((index, node) => {
      const item = items[index];
      const line = $(node);
      expect(line.find("[data-checkout-product-name]").text()).toBe(item.productName);
      expect(line.find("[data-checkout-product-specification]").text()).toBe(`${item.skuName} · ${item.netContentText}`);
      expect(line.find("[data-checkout-product-quantity]").text()).toBe(`${item.quantity}${item.unitLabel}`);
      expect(line.find("img").attr("src")).toBe(getMibanImageSource(item.image, "thumbnail"));
      expect(line.find("img").attr("alt")).toBe(item.productName);
    });
    // A captured selected photo must not be replaced with brand art or a newly selected product.
    const snapshotItems = [{ ...items[0], image: "/offline-selected-sku-snapshot.webp" }];
    expect(evaluate(summaryExpression(cartAst), { items: snapshotItems })[0].image).toBe(snapshotItems[0].image);
  });

  it("old optional no-image callers and imageAlt remain compatible", () => {
    const old = { name: "旧商品", specification: "原规格", quantity: "1盒" };
    const $ = load(confirmation([old]));
    expect($("img")).toHaveLength(0);
    expect($("[data-checkout-product-name]").text()).toBe(old.name);
    expect($("[data-checkout-product-specification]").text()).toBe(old.specification);
    expect($("[data-checkout-product-quantity]").text()).toBe(old.quantity);
    expect(load(confirmation([{ ...old, image: "/offline-image.webp", imageAlt: "所选商品实物" }]))("img").attr("alt")).toBe("所选商品实物");
    expect(load(confirmation([]))("[data-checkout-product]")).toHaveLength(0);
  });

  it("company, personal and disabled invoice fields survive the thumbnail addition", () => {
    for (const invoice of [companyInvoice, { ...companyInvoice, type: "personal" as const, title: "个人抬头" }, { ...companyInvoice, enabled: false }]) {
      const html = confirmation(singleSummary(productFor(fixtures[0].key)), invoice);
      const $ = load(html);
      for (const text of ["配送方式", "快递配送", "配送安排", "收货人", "收货地址", "索取发票", "顾客备注", "离线备注"]) expect($("body").text()).toContain(text);
      expect(html.includes(invoice.taxNo)).toBe(invoice.enabled && invoice.type === "company");
      expect($("body").text()).toContain(invoice.enabled ? invoice.title : "不索取发票");
      expect($("input, select, button")).toHaveLength(0);
    }
  });
});

describe("food-friendly ham facts and full vertical hero without product auto-navigation", () => {
  it.each(fixtures)("$key renders its own catalog factSheet/description without wine-only labels", fixture => {
    const currentProduct = productFor(fixture.key);
    const branch = expressionWhere(text => text.startsWith("isSpainHamProduct ?") && text.includes("<MibanHamInformation"));
    const info = evaluate(branch, { React, currentProduct, theme: SPAIN_THEME, ...flags(currentProduct), MibanHamInformation, MibanWineInformation });
    const description = expressionWhere(text => text.startsWith("currentProduct.detail.description &&") && text.includes("<p"));
    const descriptionElement = evaluate(description, { React, currentProduct });
    const html = renderToStaticMarkup(React.createElement(React.Fragment, null, info, descriptionElement));
    const $ = load(html);
    expect($("[data-testid='ham-fact-sheet']")).toHaveLength(1);
    expect($("[data-testid='wine-fact-sheet'], [data-testid='wine-serving-guide']")).toHaveLength(0);
    expect($("dt")).toHaveLength(currentProduct.detail.factSheet!.items.length);
    for (const item of currentProduct.detail.factSheet!.items) {
      expect($("body").text()).toContain(item.label);
      expect($("body").text()).toContain(item.value);
    }
    expect($("body").text()).toContain(currentProduct.detail.description!);
    expect(html).not.toMatch(/WINE PROFILE|年份、酒精度|以酒标|酒精度|750\s*ml/i);
    expect(html).not.toMatch(/<input|<button|<select/);
  });

  it("servingGuide is optional and rendered verbatim with food labels when catalog provides it", () => {
    const original = productFor(fixtures[0].key).detail;
    // Isolated component props, not fabricated catalog/app/wallet data.
    const guide = { title: "目录食用指南标题", items: [{ title: "目录建议", description: "只展示调用方传入的食用建议。" }], note: "目录说明" };
    const html = renderToStaticMarkup(React.createElement(MibanHamInformation, { detail: { ...original, factSheet: undefined, servingGuide: guide }, theme: SPAIN_THEME }));
    for (const text of [guide.title, guide.items[0].title, guide.items[0].description, guide.note, "食用指南"]) expect(html).toContain(text);
    expect(html).not.toContain("ham-fact-sheet");
    expect(html).not.toMatch(/WINE PROFILE|酒精度|酒标/);
    expect(renderToStaticMarkup(React.createElement(MibanHamInformation, { detail: { ...original, factSheet: undefined, servingGuide: undefined }, theme: SPAIN_THEME }))).toBe("");
  });

  it("new five hero containers use 9:16 and object-contain; historical ham and wines retain 1:1", () => {
    const style = expressionWhere(text => text.startsWith("{ aspectRatio: isSpainHamPosterProduct ?"));
    const className = expressionWhere(text => text.startsWith("isSpainHamPosterProduct") && text.includes('"block h-full w-full object-contain"'));
    for (const fixture of fixtures) {
      const product = productFor(fixture.key);
      expect(evaluate(style, flags(product))).toEqual({ aspectRatio: "9 / 16" });
      expect(evaluate(className, { ...flags(product), heroBackgroundImage: undefined, index: 0, hasSkuHeroCarousel: true })).toBe("block h-full w-full object-contain");
      expect(evaluate(initializer("productHeroImages"), { selectedSku: product.skus[0], currentProduct: product })).toEqual(product.skus[0].heroImages);
    }
    for (const key of ["spain-iberian-ham", "spain-romanico", "spain-marthu", "spain-fidencio"]) {
      const product = productFor(key);
      expect(evaluate(style, flags(product))).toEqual({ aspectRatio: "1 / 1" });
      expect(flags(product).isSpainHamPosterProduct).toBe(false);
    }
    expect(detailSource).not.toMatch(/mibanSpanishHamProducts|setInterval\s*\(|embla-carousel-autoplay/);
  });

  it("new ham cart thumbnails contain the complete photo instead of cropping it", () => {
    const classes: ts.Expression[] = [];
    walk(cartAst, node => {
      if (ts.isJsxAttribute(node) && node.name.getText(cartAst) === "className" && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression && node.initializer.expression.getText(cartAst).includes('item.productKey.startsWith("spain-ham-")')) classes.push(node.initializer.expression);
    });
    expect(classes).toHaveLength(2);
    for (const fixture of fixtures) {
      for (const expression of classes) {
        const className = evaluate(expression.getText(cartAst), { item: { productKey: fixture.key } });
        expect(className).toContain("object-contain");
        expect(className).not.toContain("object-cover");
      }
    }
  });

  it("new ham gets generic quantity wording; two-packaging hint remains restricted to historical key", () => {
    const hint = expressionWhere(text => text.startsWith('skuSelectionLabel === "口味"') && text.includes('"按所选商品和数量下单"'));
    for (const fixture of fixtures) {
      const currentProduct = productFor(fixture.key);
      expect(evaluate(hint, { currentProduct, ...flags(currentProduct), skuSelectionLabel: "规格", isPreviewProduct: false })).toBe("按所选商品和数量下单");
    }
    const currentProduct = productFor("spain-iberian-ham");
    expect(evaluate(hint, { currentProduct, ...flags(currentProduct), skuSelectionLabel: "规格", isPreviewProduct: false })).toBe("切片单包或整只装，按所选数量下单");
  });
});

describe("on-sale ham retains catalog, selection, runtime, draft/off-sale, category and payment/invoice gates", () => {
  it.each(fixtures)("$key selects its available SKU and preserves real catalog/selection/runtime/category gates", fixture => {
    const currentProduct = productFor(fixture.key);
    const selectedSku = currentProduct.skus[0];
    expect(currentProduct.status).toBe("on_sale");
    expect(currentProduct.publicPreview).toBeUndefined();
    for (const localPreviewMode of [false, true]) {
      const selectionInvalidated = false;
      const availabilityBySku = new Map([[`${currentProduct.key}:${selectedSku.id}`, { isOnSale: true }]]);
      const isPreviewProduct = evaluate(initializer("isPreviewProduct"), { currentProduct, localPreviewMode });
      expect(isPreviewProduct).toBe(false);
      const activeSkus = evaluate(initializer("activeSkus"), { currentProduct, localPreviewMode, isPreviewProduct, canPreviewInactive: false, availabilityLoading: false, availabilityBySku });
      expect(activeSkus).toEqual([selectedSku]);
      const defaultSku = evaluate(initializer("defaultSku"), { activeSkus, canPreviewInactive: false, currentProduct, availabilityBySku });
      expect(defaultSku).toBe(selectedSku);
      const activeSkuId = evaluate(initializer("activeSkuId"), { selectedSkuId: "", selectionInvalidated, defaultSku });
      expect(activeSkuId).toBe(`${fixture.key}-whole`);
      expect(evaluate(initializer("activeSkuId"), { selectedSkuId: "", selectionInvalidated: true, defaultSku })).toBe("");
      expect(evaluate(initializer("selectedSku"), { currentProduct, activeSkus, activeSkuId })).toBe(selectedSku);
      const selectedSkuValid = evaluate(initializer("selectedSkuValid"), { activeSkuId, selectedSku, selectionInvalidated });
      const runtimeSkuOnSale = evaluate(initializer("runtimeSkuOnSale"), { currentProduct, selectedSku, availabilityBySku });
      expect(selectedSkuValid).toBe(true);
      expect(runtimeSkuOnSale).toBe(true);
      expect(evaluate(initializer("selectedSkuValid"), { activeSkuId, selectedSku, selectionInvalidated: true })).toBe(false);
      const bindings = { catalog: { ready: true }, currentProduct, selectedSku, selectedSkuValid, runtimeSkuOnSale, localPreviewMode, isCollectionActive: true, isOffShelf: false, canPreviewInactive: false, availabilityLoading: false };
      expect(evaluate(initializer("isOnSale"), bindings)).toBe(true);
      for (const blocked of [{ catalog: { ready: false } }, { selectedSkuValid: false }, { selectedSku: undefined }, { selectedSku: { ...selectedSku, active: false } }, { isCollectionActive: false }, { isOffShelf: true }]) {
        expect(evaluate(initializer("isOnSale"), { ...bindings, ...blocked })).toBe(false);
      }
      expect(evaluate(initializer("isOnSale"), { ...bindings, localPreviewMode: true, selectedSku: { ...selectedSku, productBasics: { isNew: true } } })).toBe(false);
      if (!localPreviewMode) {
        expect(evaluate(initializer("isOnSale"), { ...bindings, availabilityLoading: true })).toBe(false);
        for (const runtime of [undefined, false, "true"]) {
          const unavailable = new Map([[`${currentProduct.key}:${selectedSku.id}`, { isOnSale: runtime }]]);
          const runtimeSkuOnSale = evaluate(initializer("runtimeSkuOnSale"), { currentProduct, selectedSku, availabilityBySku: unavailable });
          expect(runtimeSkuOnSale).toBe(false);
          expect(evaluate(initializer("isOnSale"), { ...bindings, runtimeSkuOnSale })).toBe(false);
          expect(evaluate(initializer("activeSkus"), { ...bindings, isPreviewProduct, availabilityBySku: unavailable })).toEqual([]);
        }
      }
    }
  });

  it.each(fixtures)("$key explicit draft/off-sale fixtures remain non-purchasable even with every other gate open", fixture => {
    const product = productFor(fixture.key);
    const selectedSku = product.skus[0];
    for (const status of ["draft", "off_sale"] as const) {
      const currentProduct: LimitedProduct = { ...product, status, publicPreview: true };
      for (const localPreviewMode of [false, true]) {
        const isPreviewProduct = evaluate(initializer("isPreviewProduct"), { currentProduct, localPreviewMode });
        expect(isPreviewProduct).toBe(status === "draft");
        const bindings = { catalog: { ready: true }, currentProduct, selectedSku, selectedSkuValid: true, runtimeSkuOnSale: true, localPreviewMode, isPreviewProduct, isCollectionActive: true, isOffShelf: false, canPreviewInactive: false, availabilityLoading: false };
        expect(evaluate(initializer("isOnSale"), bindings)).toBe(false);
        if (status === "draft") {
          expect(evaluate(initializer("activeSkus"), { ...bindings, availabilityBySku: new Map() })).toEqual([selectedSku]);
        }
      }
    }
  });

  it("catalog prices render CNY and changing public U while production on-sale availability queries remain enabled", () => {
    const rateAst = parse(read("../client/src/pages/miban/useMibanUsdtCnyRate.ts"));
    const cnyNode = rateAst.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "cnyToU")!;
    const cnyToU = evaluate(cnyNode.getText(rateAst).replace(/^export\s+/, ""), {});
    const priceNode = detailAst.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "Price")!;
    const Price = evaluate(priceNode.getText(detailAst), { React, cnyToU, HERBALIFE_THEME: SPAIN_THEME });
    for (const fixture of fixtures) {
      const sku = productFor(fixture.key).skus[0];
      const displays: string[] = [];
      for (const rate of [6.65, 7.2, 8]) {
        const html = renderToStaticMarkup(React.createElement(Price, { value: sku.priceCny, usdtCnyRate: rate }));
        const amount = cnyToU(sku.priceCny, rate).toFixed(2);
        displays.push(amount);
        expect(html).toContain(amount);
        expect(html).toContain(`≈ ¥${sku.priceCny.toFixed(2)}`);
        expect(html).toContain("USDT");
      }
      expect(new Set(displays).size).toBe(3);
    }
    const enabled: ts.Expression[] = [];
    walk(detailAst, node => {
      if (!ts.isCallExpression(node) || node.expression.getText(detailAst) !== "mtrpc.limitedProduct.publicAvailability.useQuery") return;
      const options = node.arguments[1];
      if (!options || !ts.isObjectLiteralExpression(options)) return;
      for (const property of options.properties) if (ts.isPropertyAssignment(property) && property.name.getText(detailAst) === "enabled") enabled.push(property.initializer);
    });
    expect(enabled).toHaveLength(1);
    for (const localPreviewMode of [false, true]) for (const canPreviewInactive of [false, true]) {
      expect(evaluate(enabled[0].getText(detailAst), { isPreviewProduct: false, localPreviewMode, canPreviewInactive })).toBe(!localPreviewMode || canPreviewInactive);
      // Explicit draft presentation still never queries or initializes runtime availability.
      expect(evaluate(enabled[0].getText(detailAst), { isPreviewProduct: true, localPreviewMode, canPreviewInactive })).toBe(false);
    }
    expect(detailSource).toContain("if (!isPreviewProduct && availabilityLoading");
  });

  it("real benefits quote enabled expression requires authenticated, settled auth and all checkout gates", () => {
    const enabled: ts.Expression[] = [];
    walk(detailAst, node => {
      if (!ts.isCallExpression(node) || node.expression.getText(detailAst) !== "useMibanBenefitsQuote") return;
      const options = node.arguments[0];
      if (!options || !ts.isObjectLiteralExpression(options)) return;
      for (const property of options.properties) if (ts.isPropertyAssignment(property) && property.name.getText(detailAst) === "enabled") enabled.push(property.initializer);
    });
    expect(enabled).toHaveLength(1);
    const ready = { isCheckoutPage: true, isAuthenticated: true, authLoading: false, isOnSale: true, isPreviewProduct: false, annualPlanUnavailable: false, orderSuccess: null };
    expect(evaluate(enabled[0].getText(detailAst), ready)).toBe(true);
    for (const blocked of [{ isCheckoutPage: false }, { isAuthenticated: false }, { authLoading: true }, { isOnSale: false }, { isPreviewProduct: true }, { annualPlanUnavailable: true }, { orderSuccess: {} }]) {
      expect(evaluate(enabled[0].getText(detailAst), { ...ready, ...blocked })).toBe(false);
    }
  });

  it("source-only checks preserve signed quote, deduction, shipping and optional invoice inputs", () => {
    for (const source of [detailSource, cartSource]) {
      for (const text of ["validateMibanInvoiceRequest(invoiceDraft)", "invoiceSupport.fetch", "staleTime: 0", "retry: false", "benefits.refreshForConfirmation()", "benefitsQuoteToken: benefitsQuote.quoteToken", "...(invoice.invoiceRequest ? { invoiceRequest: invoice.invoiceRequest } : {})"]) expect(source).toContain(text);
    }
    for (const text of ["cnyAmount: preparedPayment.cnyAmount", "paymentAssets: preparedPayment.paymentAssets", "paymentQuoteToken: preparedPayment.paymentQuoteToken", "if (!isOnSale || authLoading || isPreviewProduct", "!isCheckoutPage || !isOnSale) return", "isCheckoutPage && !orderSuccess && !isPreviewProduct && !isOffShelf"]) expect(detailSource).toContain(text);
    expect(cartSource).toContain('product?.status === "on_sale" && sku?.active');
    // The cart now freezes its signed payload before recovery registration/submission.
    // Assert all old order/payment/benefit inputs plus the new allocation/request tokens.
    const payload = initializer("payload", cartAst);
    for (const text of ["...orderInput", "...preparedPayment", "benefitsQuoteToken: benefitsQuote.quoteToken", "cartAllocationQuoteToken: allocationQuote.cartAllocationQuoteToken", "requestId: d03Draft.requestId"]) expect(payload).toContain(text);
    const handlePay = initializer("handlePay", cartAst);
    expect(handlePay).toContain("d03Recovery.submit(d03Draft.requestId, payload)");
    expect(handlePay).toContain("createOrder.mutate(payload)");
    expect(handlePay.indexOf("d03Recovery.submit(d03Draft.requestId, payload)")).toBeLessThan(handlePay.indexOf("createOrder.mutate(payload)"));
  });
});

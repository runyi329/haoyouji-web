import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync as git } from "node:child_process";
import { renderToStaticMarkup } from "react-dom/server";
import { mibanLimitedProducts } from "@shared/miban-limited-products";
import { resolveMibanProductBasics, toProductBasicsSku } from "@shared/miban-product-basics";
import { midaniangSelectionCatalog } from "@shared/midaniang-selection-catalog";
import { resolveLimitedCartItems, resolveMidaniangDisplay } from "./mibanProductCatalogView";
import { MibanProductBasicsInfo, MibanProductShippingConfirmation, getMibanProductShippingError } from "./MibanProductBasicsInfo";
import type { LimitedCartItem } from "./LimitedProductCart";
const boundary = vi.hoisted(() => ({ query: vi.fn(), value: {} as any }));
vi.mock("@/lib/trpc", () => ({ trpc: { productBasics: { catalog: { useQuery: boundary.query } } } }));
import { useMibanProductCatalog } from "./useMibanProductCatalog";
const base = mibanLimitedProducts.find(product => product.key === "midaniang-classic-rice-gift")!;
const sku = base.skus[0];
const modified = () => resolveMibanProductBasics(base, {
  name: "后台礼盒新名称", information: { origin: "测试产地", dispatchLocation: "测试发货地", standard: "测试标准", storage: "测试储存", shelfLife: "12个月", manufacturer: "测试厂商" },
  shipping: { mode: "collect", coverage: "only", provinces: ["上海市"] },
  skus: [{ ...toProductBasicsSku(sku), priceCny: 259.99, name: "后台新套餐", netContentText: "100g×8包", maxPurchaseQty: 3 }],
}, 2);
const item: LimitedCartItem = { checkoutGroupKey: "old", groupLabel: "米大娘精选", productKey: base.key, productName: "stale", skuId: sku.id, skuName: "stale", image: "stale", unitLabel: "盒", netContentText: "stale", priceCny: 0.01, maxPurchaseQty: 10, quantity: 5, accent: "#8d292c" };
function catalog() {
  let result!: ReturnType<typeof useMibanProductCatalog>;
  function Harness() { result = useMibanProductCatalog(); return null; }
  renderToStaticMarkup(<Harness />);
  return result;
}
const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
beforeEach(() => { boundary.value = { data: { products: [modified()], revision: "rev2" }, isError: false, isPending: false, isFetching: false, refetch: vi.fn() }; boundary.query.mockReset().mockImplementation(() => boundary.value); });
describe("resolved real catalog hook — mocked transport only", () => {
  it("queries typed root catalog and exposes backend products/revision", () => {
    const result = catalog();
    expect(result.ready).toBe(true);
    expect(result.paymentReady).toBe(true);
    expect(result.getProduct(base.key)?.detail.title).toBe("后台礼盒新名称");
    expect(result.revision).toBe("rev2");
    expect(boundary.query).toHaveBeenCalledWith({ storefront: "miban-limited" }, expect.objectContaining({ retry: false, staleTime: 60_000 }));
  });
  it("initial pending keeps display but forbids purchase and invalidates prepared-payment revision", () => {
    const previous = catalog(); boundary.value.isPending = true;
    const next = catalog(); expect(next.ready).toBe(false); expect(next.paymentReady).toBe(false); expect(next.products).toEqual(previous.products);
    expect(next.paymentRevision).not.toBe(previous.paymentRevision);
  });
  it("a failed background refresh keeps the last valid catalog visible but blocks payment", () => {
    const previous = catalog(); boundary.value.isError = true;
    const next = catalog(); expect(next.ready).toBe(true); expect(next.paymentReady).toBe(false); expect(next.products).toEqual(previous.products);
    expect(next.statusMessage).toBe("商品资料更新失败，结算暂不可用");
    expect(next.paymentRevision).not.toBe(previous.paymentRevision);
  });
  it("a background refetch keeps the purchase area ready but blocks payment until the refresh settles", () => {
    const previous = catalog(); boundary.value.isFetching = true;
    const next = catalog();
    expect(next.ready).toBe(true);
    expect(next.paymentReady).toBe(false);
    expect(next.products).toEqual(previous.products);
    expect(next.statusMessage).toBe("商品资料更新中，结算暂不可用");
    expect(next.paymentRevision).not.toBe(previous.paymentRevision);
    expect(next.paymentRevision).toContain(":blocked");
  });
  it("no catalog is display-only template; an empty authoritative catalog must not restore removed products", () => {
    boundary.value.data = undefined; expect(catalog().ready).toBe(false); expect(catalog().hasCatalog).toBe(false); expect(catalog().products).toBe(mibanLimitedProducts);
    boundary.value.data = { products: [], revision: "empty" }; expect(catalog().products).toEqual([]); expect(catalog().getProduct(base.key)).toBeUndefined();
  });
});
describe("identity-preserving cart and display", () => {
  it("old localStorage cart reprices by exact stable identity and clamps quantities", () => {
    const result = resolveLimitedCartItems([item], [modified()], true);
    expect(result[0]).toMatchObject({ productName: "后台礼盒新名称", skuName: "后台新套餐", netContentText: "100g×8包", priceCny: 259.99, quantity: 3, skuId: sku.id });
    expect(item.priceCny).toBe(0.01);
  });
  it("inactive/deleted products/SKUs are removed, never switched to a clone using the same images", () => {
    const inactive = modified(); inactive.skus[0].active = false; inactive.skus.push({ ...inactive.skus[0], id: "new-copy", active: true, sourceSkuId: sku.id });
    expect(resolveLimitedCartItems([item], [inactive], true)).toEqual([]);
    expect(resolveLimitedCartItems([item], [], true)).toEqual([]);
    expect(resolveLimitedCartItems([item], [], false)).toEqual([item]);
  });
  it("米大娘 display catalog and checkout use the same resolved name/spec/price", () => {
    const display = resolveMidaniangDisplay(midaniangSelectionCatalog[0], modified());
    expect(display).toMatchObject({ title: "后台礼盒新名称", specification: "100g×8包", priceCny: 259.99, skuId: sku.id });
  });
});
describe("shipping templates, structured provinces and collect acknowledgement", () => {
  it("requires explicit collect acknowledgement, never hidden extra online shipping deduction", () => {
    expect(getMibanProductShippingError(modified(), { province: "上海市" }, false)).toContain("已知晓运费到付");
    expect(getMibanProductShippingError(modified(), { province: "上海市" }, true)).toBeNull();
    const html = renderToStaticMarkup(<MibanProductBasicsInfo product={modified()} />);
    for (const value of ["产地", "执行标准", "储存", "保质期", "生产商", "发货地", "测试产地", "测试发货地", "商品款线上支付，运费收货时向承运商另付", "仅配送地区：上海市"]) expect(html).toContain(value);
  });
  it("province takes precedence; address body must not bypass restriction", () => {
    expect(getMibanProductShippingError(modified(), { province: "浙江省", receiverAddress: "上海市XX路" }, true)).toContain("不配送至浙江省");
    expect(getMibanProductShippingError(modified(), { province: "invalid", receiverAddress: "上海市XX路" }, true)).toContain("无法识别");
    expect(getMibanProductShippingError(modified(), { receiverAddress: "XX路上海市" }, true)).toContain("无法识别");
  });
  it("multiple collect products use exactly one unchecked acknowledgement", () => {
    const second = { ...modified(), key: "second" };
    const html = renderToStaticMarkup(<MibanProductShippingConfirmation products={[modified(), second, modified()]} acknowledged={false} onAcknowledgedChange={() => {}} />);
    expect(html.match(/type="checkbox"/g)).toHaveLength(1); expect(html).not.toContain("checked=");
  });
  it("free delivery and inherit do not demand acknowledgement", () => {
    const free = resolveMibanProductBasics(base, { shipping: { mode: "free", coverage: "all", provinces: [] } });
    expect(getMibanProductShippingError(free, { province: "浙江省" }, false)).toBeNull();
    expect(renderToStaticMarkup(<MibanProductBasicsInfo product={free} />)).toContain("包邮");
    expect(renderToStaticMarkup(<MibanProductBasicsInfo product={resolveMibanProductBasics(base)} />)).not.toContain("商品款线上支付");
  });
});
describe("checkout wiring and unchanged design boundaries", () => {
  it.each(["./HerbalifeRedGinsengDetail.tsx", "./LimitedProductCart.tsx"])("%s preserves signed two-stage flow and includes policy revision/ack", file => {
    const text = source(file);
    expect(text.indexOf("await benefits.refreshForConfirmation()")).toBeLessThan(text.indexOf(".preparePayment()"));
    for (const guard of ["scope !== latestCheckoutScope.current", "!benefits.isCurrent(benefitsQuote)", "benefitsQuoteToken: benefitsQuote.quoteToken", "catalog.paymentRevision", "shippingPolicyAcknowledged: requiresShippingAcknowledgement ? shippingPolicyAcknowledged : false", "cancelPendingPayment()"]) expect(text).toContain(guard);
    expect(text).not.toContain("shippingFee");
  });
  it("detail prevents invalidated SKU purchases; quote scope includes catalog revision, no timers", () => {
    expect(source("./HerbalifeRedGinsengDetail.tsx")).toContain("setSelectionInvalidated(true)");
    expect(source("./HerbalifeRedGinsengDetail.tsx")).toContain("selectedSku?.id === activeSkuId");
    expect(source("./useMibanBenefitsQuote.tsx")).toContain("JSON.stringify([owner, input, catalogRevision])");
    expect(source("./useMibanProductCatalog.ts")).not.toContain("refetchInterval");
  });
  it("original midaniang poster block and image URLs/CSS are byte-identical", () => {
    const path = "client/src/pages/miban/MidaniangSelectionDetail.tsx";
    const old = git("git", ["show", `HEAD:${path}`], { encoding: "utf8" });
    const current = source("./MidaniangSelectionDetail.tsx");
    const poster = (text: string) => text.slice(text.indexOf("{/* Five original-ratio posters"), text.indexOf('<div className="px-5">'));
    expect(poster(current)).toBe(poster(old));
    for (const file of ["client/src/components/MoutaiDetail.css", "client/src/lib/moutai.ts", "shared/midaniang-selection-assets.ts", "shared/herbalife-theme.ts"]) expect(readFileSync(file, "utf8")).toBe(git("git", ["show", `HEAD:${file}`], { encoding: "utf8" }));
  });
});

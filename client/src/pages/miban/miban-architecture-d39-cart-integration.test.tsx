import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { mibanLimitedProducts } from "@shared/miban-limited-products";
import { mibanD39Price, mibanD39Specification, type MibanD39ReorderDraft } from "@shared/miban-architecture-d39-reorder";
const fake = vi.hoisted(() => ({ products: [] as unknown[], ready: true, userId: 7, mutate: vi.fn(), cancel: vi.fn(), prepare: vi.fn(), addresses: [{ id: 3, name: "旧默认地址收货人", phone: "13812345678", province: "北京市", city: "北京市", district: "朝阳区", detail: "旧默认门牌号", is_default: 1 }] }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: fake.userId }, isAuthenticated: true, loading: false }) }));
vi.mock("./useMibanProductCatalog", () => ({ useMibanProductCatalog: () => ({ products: fake.products, ready: fake.ready, hasCatalog: true, getProduct: (key: string) => fake.products.find((p: any) => p.key === key), paymentRevision: "d39-revision", revision: "d39-revision" }) }));
vi.mock("./MibanMixedPayment", () => ({ useMibanMixedPayment: () => ({ ready: true, canPay: true, paymentSummary: "1 U", usdtCnyRate: 7, cancelPendingPayment: fake.cancel, preparePayment: fake.prepare, resetToCnyFirst: vi.fn() }), MibanPaymentConfirmation: () => null, MibanWalletAvailableSummary: () => null }));
vi.mock("./useMibanBenefitsQuote", () => ({ useMibanBenefitsQuote: () => ({ totalCny: 1, ready: true, result: null }), MibanBenefitsQuoteSummary: () => null }));
vi.mock("./MibanProductBasicsInfo", () => ({ getMibanProductShippingError: () => null, MibanProductShippingConfirmation: () => null }));
vi.mock("./MibanCheckoutPaymentAmount", () => ({ MibanCheckoutPaymentAmount: () => null }));
vi.mock("./MibanCheckoutConfirmationDetails", () => ({ MibanCheckoutConfirmationDetails: () => null }));
vi.mock("./MibanImage", () => ({ MibanImage: () => <span>图片保留不读取</span> }));
vi.mock("./AddressBook", () => ({ default: () => <span>地址簿由用户主动选取</span> }));
vi.mock("./MibanInvoiceRequestForm", () => ({ default: () => null, createMibanInvoiceDraft: () => ({}), validateMibanInvoiceRequest: () => ({ success: true }), MIBAN_INVOICE_UNAVAILABLE_NOTICE: "" }));
vi.mock("@/lib/trpc", () => ({ trpc: { useUtils: () => ({}) } }));
vi.mock("./mibanTrpc", () => ({ mtrpc: { useUtils: () => ({}), address: { list: { useQuery: () => ({ data: fake.addresses }) } }, limitedProduct: { createCartOrder: { useMutation: () => ({ isPending: false, mutateAsync: fake.mutate }) } } } }));
// Vite plugin applies D39-integration.patch in memory to the actual existing component.
// No file copies, no altered original assertions, no mock guard, no DB and no browser.
import { LimitedProductCartProvider, useLimitedProductCart } from "d39-patched-cart";
const product = mibanLimitedProducts.find(p => p.status === "on_sale" && p.skus.some(s => s.active))!;
const sku = product.skus.find(s => s.active)!;
const spec = mibanD39Specification({ skuName: sku.name, unitLabel: sku.unitLabel, netContentText: sku.netContentText, quantityPerOrder: sku.quantityPerOrder, fruitCountPerUnit: sku.fruitCountPerUnit });
function draft(): MibanD39ReorderDraft { return { sourceOrderIds: ["10"], observedAtMs: 1795827600000, requiresAddressSelection: true, requiresNewPaymentConfirmation: true,
  lines: [{ sourceOrderId: "10", productKey: product.key, skuId: sku.id, productName: product.detail.title, skuName: sku.name, quantity: 1, previousPriceCny: mibanD39Price(sku.priceCny), currentPriceCny: mibanD39Price(sku.priceCny), previousSpecification: spec, currentSpecification: spec, stockQty: 100, maxPurchaseQty: sku.maxPurchaseQty, supplierId: "11", sellerName: "虚构D39商家", checkoutGroupKey: product.checkoutGroupKey ?? product.key, state: "ready", notices: [] }] }; }
let context: ReturnType<typeof useLimitedProductCart>;
function Harness() { context = useLimitedProductCart(); return <button onClick={() => context.replaceWithD39Draft(draft(), "7")}>D39仅导入</button>; }
let root: Root, container: HTMLDivElement;
beforeEach(() => { document.body.innerHTML = ""; window.localStorage.clear(); container = document.createElement("div"); document.body.append(container); root = createRoot(container); fake.products = [product]; fake.ready = true; fake.userId = 7; fake.mutate.mockReset(); fake.cancel.mockReset(); fake.prepare.mockReset(); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
async function render() { await act(async () => root.render(<LimitedProductCartProvider><Harness /></LimitedProductCartProvider>)); }
async function click(text: string) { await act(async () => { const b = [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent?.includes(text)); if (!b) throw new Error(`missing button ${text}`); b.click(); }); }
describe("D39 real LimitedProductCart integration patch applied only in memory", () => {
  it("persists draft through the existing real STORAGE_KEY and opens cart only, zero payment calls", async () => {
    await render(); await click("D39仅导入");
    const persisted = JSON.parse(window.localStorage.getItem("miban-limited-product-cart-v1")!);
    expect(persisted).toHaveLength(1); expect(persisted[0].productKey).toBe(product.key); expect(persisted[0].skuId).toBe(sku.id); expect(persisted[0].quantity).toBe(1);
    expect(context.open).toBe(true); expect(context.d39ReorderEpoch).toBe(1); expect(fake.mutate).not.toHaveBeenCalled(); expect(fake.prepare).not.toHaveBeenCalled();
  });
  it("repeat import replaces draft instead of doubling count and never creates another payment", async () => {
    await render(); await click("D39仅导入"); await click("D39仅导入");
    expect(context.itemCount).toBe(1); expect(context.d39ReorderEpoch).toBe(2); expect(fake.mutate).not.toHaveBeenCalled(); expect(fake.prepare).not.toHaveBeenCalled();
  });
  it("must actively select address, never carries previous default into reorder checkout", async () => {
    await render(); await click("D39仅导入"); await click("统一买单");
    expect(document.body.textContent).not.toContain("旧默认地址收货人"); expect(document.body.textContent).not.toContain("旧默认门牌号");
    expect(document.body.textContent).toContain("选择"); expect(fake.mutate).not.toHaveBeenCalled(); expect(fake.prepare).not.toHaveBeenCalled();
  });
  it("current user change blocks stale draft import without clearing or writing another account cart", async () => {
    await render(); fake.userId = 8; await render(); await click("D39仅导入");
    expect(context.itemCount).toBe(0); expect(context.d39ReorderEpoch).toBe(0); expect(fake.mutate).not.toHaveBeenCalled();
  });
  it("catalog unavailable cannot store draft or invoke payment", async () => {
    fake.ready = false; await render(); await click("D39仅导入"); expect(context.itemCount).toBe(0); expect(fake.mutate).not.toHaveBeenCalled(); expect(fake.prepare).not.toHaveBeenCalled();
  });
});

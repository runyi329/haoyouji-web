import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { mibanD39CartItems } from "./miban-architecture-d39-cart";
import { prepareMibanD39OrderExportClone } from "@/components/miban-architecture-d39-image-privacy";
import { mibanLimitedProducts, type LimitedProduct } from "@shared/miban-limited-products";
import { mibanD39Price, mibanD39Specification, type MibanD39ReorderDraft } from "@shared/miban-architecture-d39-reorder";
const fake = vi.hoisted(() => ({ data: null as MibanD39ReorderDraft | null, isError: false, isFetching: false, refetch: vi.fn(), replace: vi.fn(), mutate: vi.fn(), user: { id: 7 } as { id: number } | null }));
// UI-only RPC responses, never mock the server guard. This test cannot prove root checkout.
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: fake.user }) }));
vi.mock("./LimitedProductCart", () => ({ useLimitedProductCart: () => ({ replaceWithD39Draft: fake.replace }) }));
vi.mock("./mibanTrpc", () => ({ mtrpc: { mibanReorder: { draft: { useQuery: () => ({ data: fake.data, isError: fake.isError, isFetching: fake.isFetching, refetch: fake.refetch }) } }, limitedProduct: { createCartOrder: { useMutation: () => ({ mutateAsync: fake.mutate }) } } } }));
import { MibanD39ReorderButton } from "./miban-architecture-d39-ReorderButton";
const products = mibanLimitedProducts.filter(p => p.status === "on_sale" && p.skus.some(s => s.active));
function draftFor(product: LimitedProduct = products[0], supplierId = "11"): MibanD39ReorderDraft {
  const sku = product.skus.find(s => s.active)!;
  const specification = mibanD39Specification({ skuName: sku.name, unitLabel: sku.unitLabel, netContentText: sku.netContentText, quantityPerOrder: sku.quantityPerOrder, fruitCountPerUnit: sku.fruitCountPerUnit });
  return { sourceOrderIds: ["9007199254740993"], observedAtMs: 1795827600000, requiresAddressSelection: true, requiresNewPaymentConfirmation: true,
    lines: [{ sourceOrderId: "9007199254740993", productKey: product.key, skuId: sku.id, productName: product.detail.title, skuName: sku.name,
      quantity: 1, previousPriceCny: mibanD39Price(sku.priceCny), currentPriceCny: mibanD39Price(sku.priceCny), previousSpecification: specification,
      currentSpecification: specification, stockQty: 100, maxPurchaseQty: sku.maxPurchaseQty, supplierId, sellerName: "虚构D39商家", checkoutGroupKey: product.checkoutGroupKey ?? product.key, state: "ready", notices: ["现库存100，未预留"] }] };
}
let root: Root, container: HTMLDivElement;
beforeEach(() => { document.body.innerHTML = ""; container = document.createElement("div"); document.body.append(container); root = createRoot(container); fake.data = draftFor(); fake.user = { id: 7 }; fake.isError = false; fake.isFetching = false; fake.refetch.mockReset(); fake.replace.mockReset().mockReturnValue(true); fake.mutate.mockReset(); fake.refetch.mockImplementation(async () => ({ data: fake.data })); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
async function render(node: ReactNode) { await act(async () => root.render(node)); }
async function click(text: string) { await act(async () => { const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === text); if (!button) throw new Error(`missing ${text}`); button.click(); }); }
async function acknowledge() { await act(async () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click()); }
describe("D39 cart conversion and real review component (root integration pending)", () => {
  it("builds only current product/SKU/quantity, no old receiver/payment/coupon", () => {
    const items = mibanD39CartItems(draftFor(), products, true);
    expect(items).toHaveLength(1); expect(items[0].quantity).toBe(1); expect(items[0].skuId).toBe(draftFor().lines[0].skuId);
    expect(JSON.stringify(items)).not.toMatch(/receiver|paymentQuote|coupon|sourceOrder/);
  });
  it("keeps different sellers in different current groups", () => {
    const second = products.find(p => (p.checkoutGroupKey ?? p.key) !== (products[0].checkoutGroupKey ?? products[0].key))!;
    expect(second).toBeTruthy(); const draft = draftFor(); draft.lines.push(...draftFor(second, "12").lines);
    const items = mibanD39CartItems(draft, products, true); expect(new Set(items.map(i => i.checkoutGroupKey)).size).toBe(2);
  });
  it("blocks entire import with unavailable/DIY line, not partial silent import", () => { const draft = draftFor(); draft.lines.push({ ...draft.lines[0], state: "reselect", productKey: null }); expect(() => mibanD39CartItems(draft, products, true)).toThrow("待重选"); });
  it("never clamps combined quantity and never imports template fallback", () => {
    const draft = draftFor(); draft.lines[0].quantity = draft.lines[0].maxPurchaseQty!; draft.lines.push({ ...draft.lines[0] });
    expect(() => mibanD39CartItems(draft, products, true)).toThrow("合计数量"); expect(() => mibanD39CartItems(draftFor(), products, false)).toThrow();
  });
  it("changed price or specification between review and import blocks", () => {
    const price = draftFor(); price.lines[0].currentPriceCny = "0.000000000000000001"; expect(() => mibanD39CartItems(price, products, true)).toThrow("现版已变化");
    const spec = draftFor(); spec.lines[0].currentSpecification = "changed"; expect(() => mibanD39CartItems(spec, products, true)).toThrow("现版已变化");
  });
  it("opening and cancelling draft never calls a payment mutation", async () => {
    await render(<MibanD39ReorderButton orderIds={["9007199254740993"]} />); await click("再来一单");
    expect(document.body.textContent).toContain("不沿用旧地址或支付报价"); expect(fake.replace).not.toHaveBeenCalled(); expect(fake.mutate).not.toHaveBeenCalled();
  });
  it("explicit confirmation re-reads then imports once, zero second payment", async () => {
    await render(<MibanD39ReorderButton orderIds={["9007199254740993"]} />); await click("再来一单"); await acknowledge(); await click("仅放入购物车草稿");
    expect(fake.refetch).toHaveBeenCalledTimes(1); expect(fake.replace).toHaveBeenCalledTimes(1); expect(fake.replace).toHaveBeenCalledWith(fake.data, "7"); expect(fake.mutate).not.toHaveBeenCalled();
  });
  it("changed inventory after confirmation requires another review, no import or second payment", async () => {
    await render(<MibanD39ReorderButton orderIds={["9007199254740993"]} />); await click("再来一单"); await acknowledge();
    fake.refetch.mockResolvedValue({ data: { ...fake.data, lines: [{ ...fake.data!.lines[0], stockQty: 0, state: "reselect" }] } });
    await click("仅放入购物车草稿"); expect(fake.replace).not.toHaveBeenCalled(); expect(fake.mutate).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
  });
  it("read failure cannot turn into cart import", async () => {
    fake.isError = true; await render(<MibanD39ReorderButton orderIds={["1"]} />); await click("再来一单");
    const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === "仅放入购物车草稿")!; expect(button.disabled).toBe(true); expect(fake.replace).not.toHaveBeenCalled(); expect(fake.mutate).not.toHaveBeenCalled();
  });
});
const fields = { receiverName: "张测试", receiverPhone: "13812345678", receiverAddress: "短地址7号", userNote: "请电话13812345678联系，私人门禁" };
function card(expanded: boolean) {
  const root = document.createElement("div"); root.setAttribute("data-personal-order-id", "9007199254740993"); root.innerHTML = `
    <div class="avatar"><img alt="原头像" src="data:image/png;base64," /></div>
    <span data-d39-private="receiverName">${fields.receiverName}</span>
    <span data-d39-private="receiverPhone" title="${fields.receiverPhone}">${expanded ? fields.receiverPhone : "138****5678"}</span>
    <span data-d39-private="receiverAddress">${expanded ? fields.receiverAddress : "地址略"}</span>
    <span data-d39-private="userNote">${fields.userNote}</span>
    <span data-d39-private="orderNo">订单秘密12345</span><span data-d39-private="ordererName">实名用户名</span>
    <div data-d39-export-exclude="true">发票私密信息及联系方式</div><span>下单时间2026-11-28</span>`;
  return root;
}
describe("D39 styled clone privacy, no original images opened", () => {
  it.each([false, true])("share is always redacted with detail expanded=%s, original untouched and avatar/time retained", expanded => {
    const original = card(expanded); const clone = original.cloneNode(true) as HTMLElement;
    const avatar = clone.querySelector("img")!.outerHTML;
    prepareMibanD39OrderExportClone(clone, fields, "share");
    for (const secret of [...Object.values(fields), "订单秘密", "实名用户名", "发票私密"]) expect(clone.outerHTML).not.toContain(secret);
    expect(clone.outerHTML).not.toContain("9007199254740993"); expect(clone.querySelector("img")!.outerHTML).toBe(avatar); expect(clone.textContent).toContain("下单时间2026-11-28");
    expect(original.textContent).toContain(fields.receiverName); expect(clone.textContent).toContain("地址已脱敏");
  });
  it("private save requires explicit consent, fills full fields even if source is collapsed", () => {
    expect(() => prepareMibanD39OrderExportClone(card(false), fields, "private")).toThrow("主动选择");
    const clone = card(false); prepareMibanD39OrderExportClone(clone, fields, "private", true);
    for (const full of Object.values(fields)) expect(clone.textContent).toContain(full);
  });
  it("missing privacy markers fail closed instead of exporting full live card", () => { expect(() => prepareMibanD39OrderExportClone(document.createElement("div"), fields, "share")).toThrow("已阻止导出"); });
});

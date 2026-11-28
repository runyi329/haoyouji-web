import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mibanLimitedProducts, getMibanLimitedProduct } from "@shared/miban-limited-products";
import { calculateBenefits, MIBAN_BENEFITS_STOREFRONT, type BenefitQuote } from "@shared/miban-benefits";
import { buildMibanPaymentPlan, type MibanWalletPaymentQuote } from "@shared/miban-wallet-payment";
import type { MibanD20CartAllocationInput, MibanD20CartAllocationQuote } from "@shared/miban-architecture-d20-cart-allocation";
import { buildMibanD20AllocationComposition, signMibanD20AllocationQuote } from "../../../../server/miban-architecture-d20-cart-allocation";

// External transport/auth/router only. Actual React DOM, catalog resolution,
// benefits/payment/D20/D03 hooks, money maths and D36/D23 components run unchanged.
const rpc = vi.hoisted(() => ({
  owner: 28, benefitsInput: null as any, benefit: null as any,
  wallet: null as any, nextWallet: null as any, wallets: new Map<string, any>(),
  walletError: false, benefitError: false, mutationOptions: null as any,
  walletQuery: vi.fn(), walletRead: vi.fn(), benefitRead: vi.fn(), allocationRead: vi.fn(),
  confirmAddress: vi.fn(), mutate: vi.fn(), resultRead: vi.fn(), invalidate: vi.fn(),
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn(), message: vi.fn() },
  network: vi.fn(), utils: null as any, rootUtils: null as any,
}));
vi.mock("./mibanTrpc", () => ({ mtrpc: {
  useUtils: () => rpc.utils,
  address: { list: { useQuery: () => ({ data: addresses }) } },
  order: { walletPaymentQuote: { useQuery: (...args: any[]) => rpc.walletQuery(...args) } },
  limitedProduct: { createCartOrder: { useMutation: (options: any) => {
    rpc.mutationOptions = options; return { mutate: rpc.mutate, isPending: false };
  } } },
} }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  productBasics: { catalog: { useQuery: () => ({ data: { products: mibanLimitedProducts, revision: "d20-focused-catalog" }, isPending: false, isFetching: false, isError: false }) } },
  benefits: { quote: { useQuery: (input: any) => {
    rpc.benefitsInput = input;
    return { data: rpc.benefit, isFetching: false, isError: rpc.benefitError, refetch: rpc.benefitRead };
  } } },
  auth: { me: { useQuery: () => ({ data: { id: rpc.owner, name: "隔离测试用户" } }) } },
  useUtils: () => rpc.rootUtils,
} }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ isAuthenticated: true, loading: false, user: { id: rpc.owner } }) }));
vi.mock("wouter", async () => ({ ...(await vi.importActual<typeof import("wouter")>("wouter")), useLocation: () => ["/d20-focused", vi.fn()] }));
vi.mock("sonner", () => ({ toast: rpc.toast }));
import { LimitedProductCartProvider, useLimitedProductCart } from "./LimitedProductCart";
import { useMibanD20CartAllocation } from "./miban-architecture-d20-cart-allocation";

const NOW = Date.parse("2026-11-28T04:00:00Z");
const addresses = [{ id: 1, name: "报价恢复测试收货人", phone: "13800138000", province: "北京市", city: "北京市", district: "朝阳区", detail: "单元测试地址一号楼", is_default: 1 }];
let root: Root, container: HTMLDivElement, sequence = 0;
let cart: ReturnType<typeof useLimitedProductCart>;
let allocation: ReturnType<typeof useMibanD20CartAllocation>;
function ProbeCart() { cart = useLimitedProductCart(); return null; }
function ProbeAllocation({ input, economic = "same", owner = "28" }: { input: MibanD20CartAllocationInput | null; economic?: string; owner?: string }) {
  allocation = useMibanD20CartAllocation(input, owner, true, economic, "fixed-cart");
  return <div>{allocation.error ?? allocation.notice}</div>;
}
function quote(token = `wallet-${++sequence}`, at = Date.now()): MibanWalletPaymentQuote {
  const time = new Date(at).toISOString();
  return { quoteToken: token, quotedAt: time, expiresAt: new Date(at + 60_000).toISOString(), usdtCnyRate: "7", assets: [
    { assetCode: "CNY", assetName: "人民币", available: "0", frozen: "0", priceCny: "1", priceUsdt: "0.142857142857142857", priceUpdatedAt: time },
    { assetCode: "USDT", assetName: "USDT", available: "600", frozen: "0", priceCny: "7", priceUsdt: "1", priceUpdatedAt: time },
    { assetCode: "ETH", assetName: "Ethereum", available: "1", frozen: "0", priceCny: "14000", priceUsdt: "2000", priceUpdatedAt: time },
  ] };
}
function benefit(): BenefitQuote {
  return { storefront: MIBAN_BENEFITS_STOREFRONT, quoteToken: `benefit-${++sequence}`, expiresAt: Date.now() + 300_000,
    result: calculateBenefits([], rpc.benefitsInput.items.map((item: any) => {
      const product = getMibanLimitedProduct(item.productKey)!;
      const sku = product.skus.find(sku => sku.id === item.skuId)!;
      return { ...item, priceCny: sku.priceCny, category: product.brand, series: product.checkoutGroupKey ?? product.key };
    })) };
}
function item(key: string) {
  const product = getMibanLimitedProduct(key)!; const sku = product.skus[0];
  return { checkoutGroupKey: product.checkoutGroupKey ?? product.key, groupLabel: `${product.brand}精选`, productKey: key,
    productName: product.detail.title, skuId: sku.id, skuName: sku.name, image: "", unitLabel: sku.unitLabel,
    netContentText: sku.netContentText, priceCny: sku.priceCny, maxPurchaseQty: sku.maxPurchaseQty, quantity: 1, accent: product.card.theme.accent };
}
function signed(input: MibanD20CartAllocationInput): MibanD20CartAllocationQuote {
  const wallet = rpc.wallets.get(input.paymentQuoteToken);
  if (!wallet || Date.parse(wallet.expiresAt) <= Date.now()) throw new Error("fixture rejects absent/expired wallet token");
  const currentBenefit = rpc.benefit as BenefitQuote;
  if (!currentBenefit || input.benefitsQuoteToken !== currentBenefit.quoteToken || currentBenefit.expiresAt <= Date.now()) throw new Error("fixture rejects absent/expired benefit token");
  const plan = buildMibanPaymentPlan(currentBenefit.result.totalCents / 100, wallet, input.paymentAssets.map(row => row.assetCode), input.paymentAssets.find(row => row.assetCode === "CNY")?.amount, Date.now());
  if (!plan.canPay || JSON.stringify(plan.paymentAssets) !== JSON.stringify(input.paymentAssets)) throw new Error("fixture rejects mismatched native payment plan");
  return signMibanD20AllocationQuote(rpc.owner, input, buildMibanD20AllocationComposition(input, currentBenefit.result, mibanLimitedProducts, plan.deductions), Math.min(Date.now() + 60_000, Date.parse(wallet.expiresAt), currentBenefit.expiresAt), "d20-focused-test-key-not-production");
}
function deferred<T>() { let resolve!: (v: T) => void, reject!: (e: Error) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
async function settle() { await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); }); }
async function render(node: React.ReactNode) { await act(async () => { root.render(node); }); await settle(); }
function button(prefix: string) {
  const found = [...container.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent?.startsWith(prefix));
  if (!found) throw new Error(`missing button: ${prefix}; ${container.textContent?.slice(-1000)}`);
  return found;
}
async function click(prefix: string) { const b = button(prefix); expect(b.disabled, prefix).toBe(false); await act(async () => { b.click(); }); await settle(); }
async function begin() {
  await render(<LimitedProductCartProvider><ProbeCart /></LimitedProductCartProvider>);
  await act(async () => { cart.addItem(item("midaniang-classic-rice-gift")); cart.addItem(item("herbalife-aloe-nutrition")); cart.openCart(); });
  await click("统一买单");
  expect(button("去支付").disabled).toBe(false);
}
async function wallet() {
  await click("去支付");
  const label = [...container.querySelectorAll("label")].find(e => e.textContent?.includes("我已完整核对收货人"))!;
  const checkbox = label.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  expect(checkbox.checked).toBe(false);
  expect(button("确认支付").disabled).toBe(true);
  await act(async () => checkbox.click());
  expect(button("确认支付").disabled).toBe(false);
}
function stored() { return JSON.parse(localStorage.getItem("miban-d03-payment:28")!); }
async function tick(ms: number) { vi.setSystemTime(Date.now() + ms); await render(<LimitedProductCartProvider><ProbeCart /></LimitedProductCartProvider>); }
function freshWallet() { rpc.nextWallet = quote(); rpc.wallets.set(rpc.nextWallet.quoteToken, rpc.nextWallet); return rpc.nextWallet; }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] }); vi.setSystemTime(NOW); sequence = 0;
  localStorage.clear(); document.body.innerHTML = "";
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  vi.clearAllMocks(); rpc.owner = 28; rpc.benefit = null; rpc.benefitError = false; rpc.walletError = false; rpc.wallets.clear();
  rpc.wallet = quote("displayed-wallet"); rpc.wallets.set(rpc.wallet.quoteToken, rpc.wallet); freshWallet();
  rpc.walletRead.mockImplementation(async () => ({ data: rpc.nextWallet, isError: false }));
  rpc.walletQuery.mockImplementation(() => ({ data: rpc.wallet, isSuccess: true, isError: rpc.walletError, isFetching: false, refetch: rpc.walletRead }));
  rpc.benefitRead.mockImplementation(async () => { rpc.benefit = benefit(); return { data: rpc.benefit, isError: false }; });
  rpc.allocationRead.mockImplementation(async input => signed(input));
  rpc.confirmAddress.mockResolvedValue({ supported: true, version: 1 });
  rpc.resultRead.mockImplementation(async ({ requestId }: any) => ({ requestId, status: "unconfirmed" }));
  rpc.utils = { address: { confirmCheckout: { fetch: rpc.confirmAddress } }, order: { walletPaymentQuote: { invalidate: rpc.invalidate } },
    limitedProduct: { cartAllocationQuote: { fetch: rpc.allocationRead }, paymentResult: { fetch: rpc.resultRead }, invoiceSupport: { fetch: async () => ({ supported: true, version: 1 }) } } };
  rpc.rootUtils = { recharge: Object.fromEntries(["getBalance", "getCnyBalance", "getUsdtBalanceSummary", "getCnyBalanceSummary", "getMultiAssetBalances"].map(k => [k, { invalidate: rpc.invalidate }])),
    client: { limitedProduct: { invoiceFavorites: { query: async () => [] }, rememberInvoice: { mutate: async () => ({ saved: true }) } } } };
  rpc.network.mockImplementation(() => { throw new Error("network prohibited in focused test"); }); vi.stubGlobal("fetch", rpc.network);
});
afterEach(async () => {
  await act(async () => root.unmount()); container.remove(); expect(rpc.network).not.toHaveBeenCalled(); vi.useRealTimers(); vi.unstubAllGlobals();
});

describe("D20 quote recovery: actual cart DOM and transport-only boundaries", () => {
  it("an expired snapshot on the order page still opens the wallet for fresh verification and explicit reconfirmation", async () => {
    await begin(); const id = stored().requestId;
    await tick(60_001); freshWallet();
    expect(button("去支付").disabled).toBe(false);
    await wallet(); await click("确认支付");
    expect(rpc.mutate).not.toHaveBeenCalled(); expect(stored().requestId).toBe(id);
    await click("确认支付"); expect(rpc.mutate).toHaveBeenCalledOnce();
  });

  it("initial D20 read error is not a passed snapshot, blocks entry and only explicit successful retry recovers", async () => {
    rpc.allocationRead.mockRejectedValueOnce(new Error("initial D20 read failed"));
    await render(<LimitedProductCartProvider><ProbeCart /></LimitedProductCartProvider>);
    await act(async () => { cart.addItem(item("midaniang-classic-rice-gift")); cart.openCart(); });
    await click("统一买单");
    expect(container.textContent).toContain("initial D20 read failed"); expect(button("去支付").disabled).toBe(true);
    expect(rpc.mutate).not.toHaveBeenCalled();
    await click("重新核验子单报价"); expect(button("去支付").disabled).toBe(false);
  });

  it("expired wallet/D20 snapshots can start revalidation without submitting old signatures and recover after explicit reconfirmation", async () => {
    await begin(); await wallet(); const id = stored().requestId;
    await tick(60_001); const fresh = freshWallet();
    expect(button("确认支付").disabled).toBe(false);
    await click("确认支付");
    expect(rpc.walletRead).toHaveBeenCalled(); expect(rpc.mutate).not.toHaveBeenCalled();
    expect(container.textContent).toContain("再次确认支付"); expect(stored().requestId).toBe(id);
    await click("确认支付");
    expect(rpc.mutate).toHaveBeenCalledOnce();
    expect(rpc.mutate.mock.calls[0][0]).toMatchObject({ requestId: id, paymentQuoteToken: fresh.quoteToken, addressConfirmed: true, addressId: "1" });
    expect(rpc.mutate.mock.calls[0][0].cartAllocationQuoteToken).toBeTruthy();
    expect(rpc.mutate.mock.calls[0][0].paymentQuoteToken).not.toBe("displayed-wallet");
  });

  it("expired benefits refresh first, then fresh D20 must settle and be explicitly confirmed before payment", async () => {
    await begin(); await wallet(); await tick(300_001); freshWallet();
    expect(button("确认支付").disabled).toBe(false);
    await click("确认支付"); expect(rpc.mutate).not.toHaveBeenCalled();
    expect(container.textContent).toContain("再次确认支付");
    await click("确认支付"); expect(rpc.mutate).not.toHaveBeenCalled();
    await click("确认支付"); expect(rpc.mutate).toHaveBeenCalledOnce();
  });

  it.each(["USDT", "ETH"])("%s selection waits for current D20 and latest insufficient balance cannot submit", async code => {
    await begin();
    // ETH is the initial default. Switch away first to exercise a real change.
    if (code === "ETH") { await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="使用USDT支付"]')!.click()); await settle(); }
    const delayed = deferred<MibanD20CartAllocationQuote>();
    rpc.allocationRead.mockImplementationOnce(() => delayed.promise);
    const assetButton = container.querySelector<HTMLButtonElement>(`button[aria-label="使用${code}支付"]`)!;
    await act(async () => assetButton.click()); await settle();
    expect(button("去支付").disabled).toBe(true); expect(rpc.mutate).not.toHaveBeenCalled();
    await act(async () => delayed.resolve(signed(rpc.allocationRead.mock.calls.at(-1)![0]))); await settle();
    await wallet();
    const next = freshWallet(); next.assets.find(row => row.assetCode === code)!.available = code === "ETH" ? "0.001" : "1";
    await click("确认支付");
    expect(rpc.mutate).not.toHaveBeenCalled(); expect(button("确认支付").disabled).toBe(true);
    expect(container.textContent).toContain("不足");
  });

  it.each(["USDT", "ETH"])("raw %s economic change requires a second explicit click, then uses exact fresh token and native units", async code => {
    await begin();
    await act(async () => container.querySelector<HTMLButtonElement>(`button[aria-label="使用${code}支付"]`)!.click()); await settle();
    await wallet(); const next = freshWallet();
    next.assets.find(row => row.assetCode === code)!.priceCny = code === "USDT" ? "7.0001" : "14001";
    if (code === "USDT") next.usdtCnyRate = "7.0001";
    const reads = rpc.walletRead.mock.calls.length;
    await click("确认支付"); expect(rpc.mutate).not.toHaveBeenCalled();
    const native = code === "USDT" ? "52.99924287" : "0.026498107278051568";
    expect(container.textContent).toContain(native);
    await click("确认支付");
    expect(rpc.mutate).toHaveBeenCalledOnce(); expect(rpc.walletRead.mock.calls.length).toBe(reads + 1);
    expect(rpc.mutate.mock.calls[0][0]).toMatchObject({ paymentQuoteToken: next.quoteToken, paymentAssets: [{ assetCode: code, amount: native }] });
  });

  it("D20 read failure fails closed despite an old passed snapshot, explicit retry can recover", async () => {
    await begin(); await wallet(); const id = stored().requestId;
    rpc.allocationRead.mockRejectedValueOnce(new Error("D20 read failed"));
    await click("确认支付"); expect(rpc.mutate).not.toHaveBeenCalled();
    expect(container.textContent).toContain("D20 read failed"); expect(button("确认支付").disabled).toBe(true);
    await click("重新核验子单报价"); expect(button("确认支付").disabled).toBe(false);
    await click("确认支付"); expect(rpc.mutate).toHaveBeenCalledOnce(); expect(stored().requestId).toBe(id);
  });

  it("wallet read failure cannot reuse a prior D20 pass, refresh recovery does not bypass final D20", async () => {
    await begin(); await wallet(); const before = rpc.allocationRead.mock.calls.length;
    rpc.walletRead.mockResolvedValueOnce({ data: rpc.nextWallet, isError: true });
    await click("确认支付"); expect(rpc.mutate).not.toHaveBeenCalled(); expect(button("确认支付").disabled).toBe(true);
    expect(rpc.allocationRead.mock.calls.length).toBe(before);
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="返回确认订单"]')!.click());
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="刷新钱包可用余额"]')!.click()); await settle();
    await wallet(); await click("确认支付"); expect(rpc.mutate).toHaveBeenCalledOnce();
    expect(rpc.allocationRead.mock.calls.length).toBeGreaterThan(before);
  });

  it("rapid duplicate clicks while final D20 is pending submit at most once; unknown retains the original UUID and freezes new payment", async () => {
    await begin(); await wallet(); const id = stored().requestId;
    const gate = deferred<MibanD20CartAllocationQuote>(); let finalInput!: MibanD20CartAllocationInput;
    rpc.allocationRead.mockImplementationOnce(input => { finalInput = input; return gate.promise; });
    const pay = button("确认支付");
    await act(async () => { pay.click(); pay.click(); }); await settle();
    expect(rpc.mutate).not.toHaveBeenCalled(); expect(pay.disabled).toBe(true);
    await act(async () => gate.resolve(signed(finalInput))); await settle();
    expect(rpc.mutate, container.textContent ?? "").toHaveBeenCalledOnce(); expect(stored().requestId).toBe(id);
    await act(async () => rpc.mutationOptions.onError({ message: "response lost / unknown" }));
    expect(stored()).toMatchObject({ phase: "unconfirmed", requestId: id });
    await tick(60_001); freshWallet();
    const dialogButtons = container.querySelectorAll<HTMLButtonElement>('[data-testid="cart-wallet-confirmation"] button');
    expect(dialogButtons[dialogButtons.length - 1].disabled).toBe(true);
    await click("查询原付款结果"); expect(rpc.resultRead).toHaveBeenCalledWith({ requestId: id }, { staleTime: 0, retry: false });
    expect(stored()).toMatchObject({ phase: "unconfirmed", requestId: id }); expect(rpc.mutate).toHaveBeenCalledOnce();
  });

  it("wallet token replacement during delayed final D20 cannot submit a stale signed payload", async () => {
    await begin(); await wallet();
    const gate = deferred<MibanD20CartAllocationQuote>(); let candidate!: MibanD20CartAllocationInput;
    rpc.allocationRead.mockImplementationOnce(input => { candidate = input; return gate.promise; });
    await click("确认支付"); expect(rpc.mutate).not.toHaveBeenCalled();
    // A user may cancel the dialog and refresh; old in-flight work must stay invalid.
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="返回确认订单"]')!.click());
    const newer = freshWallet();
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="刷新钱包可用余额"]')!.click()); await settle();
    await act(async () => gate.resolve(signed(candidate))); await settle();
    expect(rpc.mutate).not.toHaveBeenCalled();
    if (container.textContent?.includes("付款报价已变化")) await click("重新核验子单报价");
    await wallet(); await click("确认支付");
    expect(rpc.mutate).toHaveBeenCalledOnce(); expect(rpc.mutate.mock.calls[0][0].paymentQuoteToken).toBe(newer.quoteToken);
  });
});

describe("D20 current-input asynchronous hook guards", () => {
  async function initial() {
    rpc.benefitsInput = { items: [{ productKey: "midaniang-classic-rice-gift", skuId: getMibanLimitedProduct("midaniang-classic-rice-gift")!.skus[0].id, quantity: 1 }] };
    rpc.benefit = benefit();
    const wallet = rpc.wallet as MibanWalletPaymentQuote;
    const plan = buildMibanPaymentPlan(rpc.benefit.result.totalCents / 100, wallet, ["USDT"]);
    const input: MibanD20CartAllocationInput = { items: rpc.benefitsInput.items, benefitsQuoteToken: rpc.benefit.quoteToken, paymentQuoteToken: wallet.quoteToken, paymentAssets: plan.paymentAssets };
    await render(<ProbeAllocation input={input} />); expect(allocation.ready).toBe(true); return input;
  }
  it("input disappears during a read: the late quote must not become passed for a later nonce", async () => {
    const input = await initial(); const gate = deferred<MibanD20CartAllocationQuote>();
    rpc.allocationRead.mockImplementationOnce(() => gate.promise);
    let pending!: Promise<MibanD20CartAllocationQuote | null>;
    await act(async () => { pending = allocation.prepareForConfirmation(input); });
    await render(<ProbeAllocation input={null} />);
    await act(async () => gate.resolve(signed(input)));
    expect(await pending).toBeNull(); expect(allocation.ready).toBe(false);
  });
  it("same-economic replacement wallet nonce invalidates an in-flight old-token confirmation", async () => {
    const input = await initial(); const gate = deferred<MibanD20CartAllocationQuote>();
    rpc.allocationRead.mockImplementationOnce(() => gate.promise);
    let pending!: Promise<MibanD20CartAllocationQuote | null>;
    await act(async () => { pending = allocation.prepareForConfirmation(input); });
    const next = freshWallet(); const updated = { ...input, paymentQuoteToken: next.quoteToken };
    await render(<ProbeAllocation input={updated} />);
    await act(async () => gate.resolve(signed(input)));
    expect(await pending).toBeNull();
  });

  it("a missing token then the original token returning cannot resurrect its old pending read (ABA)", async () => {
    const input = await initial(); const gate = deferred<MibanD20CartAllocationQuote>();
    rpc.allocationRead.mockImplementationOnce(() => gate.promise);
    let pending!: Promise<MibanD20CartAllocationQuote | null>;
    await act(async () => { pending = allocation.prepareForConfirmation(input); });
    await render(<ProbeAllocation input={null} />); await render(<ProbeAllocation input={input} />);
    await act(async () => gate.resolve(signed(input)));
    expect(await pending).toBeNull(); expect(allocation.ready).toBe(false);
    expect(allocation.error).toContain("付款报价已变化");
  });

  it("owner changes hide old quotes immediately and reject that owner's delayed final read", async () => {
    const input = await initial(); const gate = deferred<MibanD20CartAllocationQuote>();
    rpc.allocationRead.mockImplementationOnce(() => gate.promise);
    let pending!: Promise<MibanD20CartAllocationQuote | null>;
    await act(async () => { pending = allocation.prepareForConfirmation(input); });
    const nextGate = deferred<MibanD20CartAllocationQuote>(); rpc.allocationRead.mockImplementationOnce(() => nextGate.promise);
    await render(<ProbeAllocation input={input} owner="29" />);
    expect(allocation.quote).toBeNull(); expect(allocation.ready).toBe(false);
    await act(async () => gate.resolve(signed(input))); expect(await pending).toBeNull();
    expect(allocation.quote).toBeNull();
  });
});

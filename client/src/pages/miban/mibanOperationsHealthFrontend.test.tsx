import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MibanOperationsHealthDTO, MibanHealthSection } from "@shared/miban-operations-health";
const fake = vi.hoisted(() => ({
  identity: { isSuccess: true, isFetching: false, error: undefined as unknown, data: { id: 1, role: "super_admin" } },
  health: { data: undefined as MibanOperationsHealthDTO | undefined, error: undefined as unknown, isFetching: false, refetch: vi.fn(async () => ({})) },
  calls: vi.fn(), authCalls: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({ trpc: {
  auth: { me: { useQuery: (_input: unknown, options: unknown) => { fake.authCalls(options); return fake.identity; } } },
  mibanOperationsHealth: { adminHealth: { useQuery: (input: unknown, options: unknown) => { fake.calls(input, options); return fake.health; } } },
} }));
import { MibanOperationsHealthPanel } from "./MibanOperationsHealthPanel";
const NOW = Date.parse("2026-11-28T07:00:00.000Z"), BIG = "9007199254740993123";
const known = <T,>(data: T): MibanHealthSection<T> => ({ state: "known", observedAt: NOW, sourceAt: null, source: "fabricated-read-only-test", reason: null, data });
const unknown = <T,>(): MibanHealthSection<T> => ({ state: "unknown", observedAt: NOW, sourceAt: null, source: "not-connected", reason: "not_connected", data: null });
function dto(actorId = 1): MibanOperationsHealthDTO { return {
  actorId, observedAt: NOW, readOnly: true,
  notifications: known({ page: 1, pageSize: 20, total: "21", pending: "0", failed: "21", due: "3", exhausted: "1", backlog: "21", oldestBacklogAt: NOW - 1, items: [{ orderId: BIG, attempts: 1, errorCode: "inbox_write:FAILED", createdAt: NOW - 1, nextAttemptAt: NOW + 1 }] }),
  qualifications: known({ page: 1, pageSize: 20, total: "21", windowDays: 30, dateBasis: "UTC_inclusive", items: [{ supplierId: BIG, active: true, version: "9007199254740993", sourceAt: NOW, state: "expiring", qualifications: [{ validFrom: "2026-01-01", validUntil: "2026-12-28", productKeys: ["fiction-sku"], state: "expiring" }] }] }),
  shipments: known({ page: 1, pageSize: 20, total: "21", pageKnown: "1", pageUnknown: "0", pageStale: "0", pageExceptions: "1", items: [{ orderId: BIG, supplierId: "1", ownershipTrusted: true, cache: { state: "known", observedAt: NOW, sourceAt: NOW - 1, source: "push", stale: false, carrierCode: "shunfeng", trackingNoMasked: "****7890", carrierState: "2", carrierStateLabel: "物流异常", exception: true } }] }),
  logisticsService: known({ queryConfigured: true, subscriptionEnabled: false, callbackConfigured: false, balanceStatus: "unknown", lastQuery: null, lastCallback: null, lastSubscription: null, recent: [], storageWarning: null, checkedAt: new Date(NOW).toISOString() }),
  refundReview: known({ total: "1", page: 1, pageSize: 20, items: [{ orderId: BIG, caseId: null, sourceAt: NOW }], interpretation: "persisted_refund_review_projection" }),
  aftersaleReview: unknown(), inventory: unknown(),
}; }
let container: HTMLDivElement, root: Root;
const navigation = vi.fn();
const lastQuery = () => fake.calls.mock.calls[fake.calls.mock.calls.length - 1];
async function render(props: Partial<ComponentProps<typeof MibanOperationsHealthPanel>> = {}) { await act(async () => { root.render(<MibanOperationsHealthPanel ready actorId={1} readOnly onNavigate={navigation} {...props} />); }); }
const buttons = () => Array.from(container.querySelectorAll("button"));
const button = (text: string) => { const found = buttons().find(b => b.textContent?.includes(text)); if (!found) throw new Error(`missing button ${text}`); return found; };
async function click(text: string) { await act(async () => { button(text).click(); }); }
async function input(value: string) { const field = container.querySelector("input")!; await act(async () => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!; setter.call(field, value); field.dispatchEvent(new Event("input", { bubbles: true })); field.dispatchEvent(new Event("change", { bubbles: true })); }); }
beforeEach(() => {
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
  fake.identity = { isSuccess: true, isFetching: false, error: undefined, data: { id: 1, role: "super_admin" } };
  fake.health = { data: dto(), error: undefined, isFetching: false, refetch: vi.fn(async () => ({})) };
  fake.calls.mockClear(); fake.authCalls.mockClear(); navigation.mockClear();
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); });
describe("E真实健康组件只读/身份/手机DOM", () => {
  it("uses actual namespace query with strict options, no polling/mutations, known zero differs from unknown", async () => {
    await render(); expect(fake.calls).toHaveBeenCalledWith({ qualificationWindowDays: 30, notificationPage: 1, qualificationPage: 1, shipmentPage: 1, refundPage: 1, inventoryPage: 1, pageSize: 20 }, expect.objectContaining({ retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false }));
    expect(container.textContent).toContain("待投递 0"); expect(container.textContent).toContain("未知 / 待核对"); expect(container.textContent).toContain("不显示 0"); expect(container.textContent).toContain("不是实际账本核验"); expect(container.textContent).toContain("不是全商城异常总数");
    expect(buttons().some(b => /立即退款|发送短信|执行补偿|保存库存|订阅物流/.test(b.textContent ?? ""))).toBe(false);
  });
  it.each([{ ready: false }, { actorId: null }, { supplierId: 5 }, { readOnly: false }])("scope not ready / supplier / nonreadonly does not mount health hooks %j", async props => {
    await render(props); expect(fake.calls).not.toHaveBeenCalled(); expect(container.textContent).not.toContain(BIG); expect(fake.authCalls).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });
  it("current actor mismatch / role revoked / identity refetch failure hides all prior private health", async () => {
    await render(); expect(container.textContent).toContain(BIG);
    fake.identity.data = { id: 2, role: "super_admin" }; await render(); expect(container.textContent).not.toContain(BIG);
    fake.identity.data = { id: 1, role: "parent" }; await render(); expect(container.textContent).not.toContain(BIG);
    fake.identity.data = { id: 1, role: "super_admin" }; fake.identity.isFetching = true; await render(); expect(container.textContent).not.toContain(BIG);
    fake.identity.isFetching = false; fake.identity.error = new Error("identity read failed"); await render(); expect(container.textContent).not.toContain(BIG);
  });
  it("actor switching discards late previous-actor health even when auth is valid, resets window/page state", async () => {
    await render(); await input("45"); await click("应用窗口"); expect(lastQuery()?.[0].qualificationWindowDays).toBe(45);
    fake.identity.data = { id: 2, role: "super_admin" }; await render({ actorId: 2 }); expect(container.textContent).not.toContain(BIG); expect(container.querySelector("input")?.value).toBe("30");
    fake.health.data = dto(2); await render({ actorId: 2 }); expect(container.textContent).toContain(BIG);
    await render({ ready: false }); expect(container.textContent).not.toContain(BIG);
  });
  it("health auth failure clears all sections immediately and does not create refetch loop", async () => {
    await render(); fake.health.error = Object.assign(new Error("FORBIDDEN"), { data: { code: "FORBIDDEN" } }); await render();
    expect(container.textContent).toContain("已清屏"); expect(container.textContent).not.toContain(BIG); expect(fake.health.refetch).not.toHaveBeenCalled();
    expect(lastQuery()?.[1].enabled).toBe(false);
  });
  it("generic read failure and active refresh hide stale data while preserving draft", async () => {
    await render(); await input("42"); fake.health.error = new Error("SQL read failed"); await render();
    expect(container.textContent).not.toContain(BIG); expect(container.querySelector("input")?.value).toBe("42"); expect(container.textContent).toContain("旧数据已隐藏");
    fake.health.error = undefined; fake.health.isFetching = true; await render(); expect(container.textContent).not.toContain(BIG); expect(button("只读刷新").disabled).toBe(true);
  });
  it("double-click refresh is synchronous gated, no command UUID needed because no mutation", async () => {
    let resolve: (() => void) | undefined; fake.health.refetch.mockImplementation(() => new Promise(r => { resolve = () => r({}); }));
    await render(); await act(async () => { button("只读刷新").click(); button("只读刷新").click(); });
    expect(fake.health.refetch).toHaveBeenCalledTimes(1); expect(button("只读刷新").disabled).toBe(true);
    await act(async () => { resolve!(); }); expect(button("只读刷新").disabled).toBe(false);
  });
  it("window invalid input is kept, no wrong query; exact 0 / 365 accepted and pages reset", async () => {
    await render(); await input("366"); await click("应用窗口"); expect(container.querySelector("input")?.value).toBe("366"); expect(container.textContent).toContain("输入已保留"); expect(lastQuery()?.[0].qualificationWindowDays).toBe(30);
    await input("0"); await click("应用窗口"); expect(lastQuery()?.[0].qualificationWindowDays).toBe(0);
    await input("365"); await click("应用窗口"); expect(lastQuery()?.[0].qualificationWindowDays).toBe(365);
  });
  it("navigation exact big IDs and allowlisted destinations only; query failure disables navigation", async () => {
    await render(); await click("到原商家核验"); expect(navigation).toHaveBeenLastCalledWith({ target: "merchant_profile", supplierId: BIG }); await click("到原订单核对"); expect(navigation).toHaveBeenLastCalledWith({ target: "admin_order", orderId: BIG });
    await click("到原物流配置"); expect(navigation).toHaveBeenLastCalledWith({ target: "logistics_setup" }); await click("到原退款核对待办"); expect(navigation).toHaveBeenLastCalledWith({ target: "operations_refund_review" });
    fake.health.error = new Error("read failed"); await render(); expect(buttons().some(b => /到原/.test(b.textContent ?? ""))).toBe(false);
  });
  it("inventory read-only source displays exact supplier/SKU/threshold without fake order navigation", async () => {
    fake.health.data = { ...dto(), inventory: known({ total: "2", page: 1, pageSize: 20, interpretation: "verified_read_only_inventory_source", items: [
      { supplierId: BIG, productKey: "fiction-sku", skuId: "sku-1", stockQty: 0, threshold: 3, state: "sold_out", sourceAt: NOW },
      { supplierId: BIG, productKey: "fiction-sku", skuId: "sku-2", stockQty: 2, threshold: 3, state: "low", sourceAt: NOW },
    ] }) };
    await render(); const inventory = container.querySelector('article[aria-label="库存只读源"]')!;
    expect(inventory.textContent).toContain(BIG); expect(inventory.textContent).toContain("SKU sku-1"); expect(inventory.textContent).toContain("售罄"); expect(inventory.textContent).toContain("低库存"); expect(inventory.textContent).toContain("阈值 3");
    expect(Array.from(inventory.querySelectorAll("button")).map(b => b.textContent)).toEqual(["上一页", "下一页"]); expect(navigation).not.toHaveBeenCalled();
    fake.health.data = { ...fake.health.data!, inventory: known({ ...fake.health.data!.inventory.data!, total: "21" }) }; await render();
    await act(async () => (container.querySelector('nav[aria-label="库存健康分页"]')!.querySelectorAll("button")[1] as HTMLButtonElement).click());
    expect(lastQuery()?.[0].inventoryPage).toBe(2); expect(navigation).not.toHaveBeenCalled();
  });
  it("bounded string-count pagination uses exact BigInt, not rounded IDs/counts", async () => {
    await render(); const nav = container.querySelector('nav[aria-label="通知失败分页"]')!; await act(async () => (nav.querySelectorAll("button")[1] as HTMLButtonElement).click());
    expect(lastQuery()?.[0].notificationPage).toBe(2); expect(container.textContent).toContain(BIG);
  });
  it.each([360, 390, 1280])("%spx mobile-first DOM wraps, no horizontal fixed table, 16px input / 44px controls", async width => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true }); await render();
    expect(container.querySelector("input")?.className).toContain("text-[16px]"); expect(buttons().every(b => b.className.includes("min-h-11"))).toBe(true);
    expect(container.querySelector("table")).toBeNull(); expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('[data-health-read-only="true"]')?.className).toContain("max-w-full"); expect(container.querySelector(".grid-cols-1")).not.toBeNull();
  });
});

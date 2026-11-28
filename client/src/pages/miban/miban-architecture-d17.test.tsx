import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ identity: {} as any, archive: {} as any, history: {} as any, orderHook: vi.fn(), historyHook: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: { auth: { me: { useQuery: () => fake.identity } }, mibanD17Archive: { orderArchive: { useQuery: (...args: any[]) => { fake.orderHook(...args); return fake.archive; } }, history: { useQuery: (...args: any[]) => { fake.historyHook(...args); return fake.history; } } } } }));
import { D17HistoryDetails, D17OrderArchiveDetails, D17OrderArchive, D17ProductHistory } from "./MibanArchitecture-d17-Archive";
import { isMibanPersonalQuery } from "@/lib/miban-wallet-query-scope";
const order: any = { actorId: "7", orderId: "9007199254740993", source: "order_ingredients_only", orderedAtMs: 1800000000123, state: "pending", message: "冻结资料，不用当前资料补齐", lines: [{ productKey: "p", skuId: "s", name: "成交旧名称", skuName: "旧包装", quantity: 2, quantityPerOrder: 1, unitLabel: "件", netContentText: "旧含量", productBasicsVersion: "3", information: { manufacturer: "成交生产商" }, shipping: { text: "当时运费到付" }, unitPriceCny: "12.123456789012345678", lineTotalCny: "24.246913578024691356", templateEvidence: null, state: "pending", limitations: ["旧海报版本缺失，待核对"] }] };
const history: any = { actorId: "7", productKey: "p", source: "inventory", availability: "available", message: "只读审计", nextBeforeId: null, audits: [{ id: "9007199254740993", eventType: "order_deduct", operatorId: "7", skuId: "s", supplierId: "11", requestId: "ORIGINAL_UUID", observedAtMs: null, legacyTime: "2026-10-01 10:00:00", timeState: "legacy_timezone_pending", before: { stockQty: 10 }, after: { stockQty: 8 }, note: "真实扣减" }] };
let container: HTMLDivElement, root: Root;
beforeEach(() => { vi.clearAllMocks(); fake.identity = { isSuccess: true, isFetching: false, data: { id: 7, role: "super_admin" } }; fake.archive = { data: order }; fake.history = { data: history }; container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const render = async (node: any) => { await act(async () => root.render(node)); };
describe("D17 mobile read-only archive components", () => {
  it("shows order-time footer/spec/version and exact currency text without image nodes or payment actions", async () => {
    await render(<D17OrderArchiveDetails data={order} />);
    expect(container.textContent).toContain("成交旧名称"); expect(container.textContent).toContain("旧包装"); expect(container.textContent).toContain("成交生产商"); expect(container.textContent).toContain("当时运费到付"); expect(container.textContent).toContain("12.123456789012345678"); expect(container.textContent).toContain("非实扣"); expect(container.textContent).toContain("旧海报版本缺失，待核对"); expect(container.querySelector("img,iframe,video,form")).toBeNull();
  });
  it("missing legacy material and fields visibly pending, no invented template", async () => {
    await render(<D17OrderArchiveDetails data={{ ...order, lines: [{ ...order.lines[0], information: null, shipping: null, productBasicsVersion: null, name: null }] }} />);
    expect(container.textContent).toContain("名称待核对"); expect(container.textContent).toContain("配送冻结说明：待核对"); expect(container.textContent).not.toContain("素材引用 SHA256");
  });
  it("audit shows real before/after, operator and event-time supplier with legacy timezone warning", async () => {
    await render(<D17HistoryDetails data={history} />);
    expect(container.textContent).toContain("操作者 ID：7"); expect(container.textContent).toContain("当时商家 11"); expect(container.textContent).toContain('"stockQty": 10'); expect(container.textContent).toContain('"stockQty": 8'); expect(container.textContent).toContain("时区待核对"); expect(container.textContent).toContain("ORIGINAL_UUID"); expect(container.querySelector("img,iframe,video")).toBeNull();
  });
  it("unavailable source not displayed as empty successful history", async () => {
    await render(<D17HistoryDetails data={{ ...history, availability: "unavailable", audits: [], message: "审计存储未就绪" }} />); expect(container.textContent).toContain("审计存储未就绪"); expect(container.textContent).not.toContain("未找到已保存");
  });
  it("lazy read button does not query until explicitly opened", async () => {
    await render(<D17OrderArchive orderId={order.orderId} />); expect(fake.orderHook).not.toHaveBeenCalled();
    await act(async () => container.querySelector("button")!.click()); expect(fake.orderHook.mock.calls[0][0]).toEqual({ orderId: order.orderId }); expect(container.textContent).toContain("成交旧名称");
  });
  it("current actor mismatch never exposes another cached archive", async () => {
    fake.identity.data.id = 8; await render(<D17OrderArchive orderId={order.orderId} />); await act(async () => container.querySelector("button")!.click());
    expect(container.textContent).not.toContain("成交旧名称"); expect(container.textContent).toContain("成交资料待核对");
  });
  it("query error hides any stale archive and exposes actionable failure", async () => {
    fake.archive.error = new Error("当前授权已撤销"); await render(<D17OrderArchive orderId={order.orderId} />); await act(async () => container.querySelector("button")!.click());
    expect(container.textContent).not.toContain("成交旧名称"); expect(container.querySelector('[role="alert"]')?.textContent).toContain("当前授权已撤销");
  });
  it("identity refetch in progress hides cached archive", async () => {
    fake.identity.isFetching = true; await render(<D17OrderArchive orderId={order.orderId} />); await act(async () => container.querySelector("button")!.click());
    expect(container.textContent).not.toContain("成交旧名称"); expect(fake.orderHook.mock.calls[0][1].enabled).toBe(false);
  });
  it("history internal role gate is not a supplier self-service history claim", async () => {
    fake.identity.data.role = "supplier"; await render(<D17ProductHistory productKey="p" />); await act(async () => container.querySelector("button")!.click());
    expect(container.textContent).toContain("本人内部授权"); expect(container.textContent).not.toContain("真实扣减"); expect(fake.historyHook.mock.calls[0][1].enabled).toBe(false);
  });
  it("new private router already included in existing identity cancel/remove barrier", () => {
    expect(isMibanPersonalQuery({ queryKey: [["mibanD17Archive", "orderArchive"], { input: { orderId: order.orderId } }] })).toBe(true);
    expect(isMibanPersonalQuery({ queryKey: [["mibanD17Archive", "history"]] })).toBe(true);
    expect(isMibanPersonalQuery({ queryKey: [["mibanMerchant", "productSeller"]] })).toBe(false);
  });
});

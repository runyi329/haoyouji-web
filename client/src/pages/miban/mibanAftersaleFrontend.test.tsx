import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { MibanAftersaleView } from "./mibanAftersaleState";
const fake = vi.hoisted(() => ({ identity: {} as any, query: {} as any, submit: vi.fn(), process: vi.fn(), escalate: vi.fn(), buyerQuery: vi.fn(), supplierQuery: vi.fn(), platformQuery: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  auth: { me: { useQuery: () => fake.identity } },
  aftersale: {
    submit: { useMutation: () => ({ isPending: false, mutateAsync: fake.submit }) },
    process: { useMutation: () => ({ isPending: false, mutateAsync: fake.process }) },
    escalate: { useMutation: () => ({ isPending: false, mutateAsync: fake.escalate }) },
    myRequests: { useQuery: (...args: any[]) => { fake.buyerQuery(...args); return fake.query; } },
    supplierRequests: { useQuery: (...args: any[]) => { fake.supplierQuery(...args); return fake.query; } },
    allRequests: { useQuery: (...args: any[]) => { fake.platformQuery(...args); return fake.query; } },
  },
} }));
import { trpc } from "@/lib/trpc";
import MibanAftersalePanel, { MibanAftersaleApplication } from "./MibanAftersalePanel";
const dto = (patch: Partial<MibanAftersaleView> = {}): MibanAftersaleView => ({ id: 2, orderId: 8, orderNo: "MB8", type: "refund", reason: "未发货申请", status: "pending", adminReply: null, refundStatus: "pending", refundAmount: 200, walletPayments: [], version: 3, supplierId: 7, createdAt: "2026-11-28T01:00:00Z", source: "case", readOnly: false, ...patch });
let container: HTMLDivElement; let root: Root;
async function render(node: ReactNode) { await act(async () => { root.render(node); }); }
async function click(text: string) { const button = Array.from(container.querySelectorAll("button")).find(button => button.textContent === text); expect(button, text).toBeDefined(); await act(async () => { button!.click(); }); }
async function type(value: string, selector = "textarea") {
  const element = container.querySelector(selector) as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!;
  await act(async () => { setter.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); });
}
async function submit() { await act(async () => { container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); }
const source = (file: string) => {
  const own = readFileSync(new URL(file, import.meta.url), "utf8");
  return file === "./MyOrders.tsx" ? [own, readFileSync(new URL("../../components/miban-architecture-d39-OrderImageDownload.tsx", import.meta.url), "utf8"), readFileSync(new URL("./miban-architecture-d39-ReorderButton.tsx", import.meta.url), "utf8")].join("\n") : own;
};
beforeEach(() => {
  const unread = () => ({ data: undefined, isSuccess: false, isFetchedAfterMount: false, isFetching: false, error: undefined, refetch: vi.fn(async () => ({ data: undefined })) });
  Object.assign(trpc, {
    mibanD32Communication: { detail: { useQuery: unread }, command: { useMutation: () => ({ isPending: false, mutateAsync: vi.fn(async () => { throw new Error("沟通写入未设定I/O回执"); }) }) } },
    mibanD21: { detail: { useQuery: unread } },
  });
  vi.clearAllMocks(); fake.identity = { isSuccess: true, isLoading: false, isFetching: false, data: { id: 10, role: "user" } };
  fake.query = { data: [dto()], isSuccess: true, isLoading: false, isFetching: false, refetch: vi.fn() };
  fake.submit.mockResolvedValue(dto()); fake.process.mockResolvedValue(dto()); fake.escalate.mockResolvedValue(dto({ status: "escalated" }));
  window.confirm = vi.fn(() => true);
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

describe("E buyer application interaction — fake tRPC only, no server/DB", () => {
  it.each(["pending", "confirmed", "packing"])("%s offers refund and complaint, no exchange", async status => {
    await render(<MibanAftersaleApplication order={{ id: 8, orderNo: "MB8", status }} onClose={vi.fn()} onSubmitted={vi.fn()} />);
    expect(container.querySelector('option[value="refund"]')).not.toBeNull(); expect(container.querySelector('option[value="complaint"]')).not.toBeNull(); expect(container.querySelector('option[value="exchange"]')).toBeNull();
    expect(container.querySelector("textarea")!.className).toContain("text-[16px]");
  });
  it.each(["shipped", "delivered"])("%s is complaint-only, never promises shipped refund", async status => {
    await render(<MibanAftersaleApplication order={{ id: 8, orderNo: "MB8", status }} onClose={vi.fn()} onSubmitted={vi.fn()} />);
    expect(container.querySelector('option[value="refund"]')).toBeNull(); await type("商品问题"); await submit(); expect(fake.submit.mock.calls[0][0].type).toBe("complaint");
  });
  it("failure preserves reason/dialog, same retry UUID and success-only close callback", async () => {
    const done = vi.fn(); fake.submit.mockRejectedValueOnce(new Error("事务回滚"));
    await render(<MibanAftersaleApplication order={{ id: 8, orderNo: "MB8", status: "pending" }} onClose={vi.fn()} onSubmitted={done} />);
    await type("  暂不需要  "); await submit(); expect(done).not.toHaveBeenCalled(); expect(container.querySelector("textarea")!.value).toBe("  暂不需要  "); expect(container.textContent).toContain("事务回滚");
    expect(fake.submit.mock.calls[0][0]).toMatchObject({ orderId: 8, orderNo: "MB8", type: "refund", reason: "暂不需要" });
    expect(fake.submit.mock.calls[0][0].requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f-]{27}$/);
    await submit(); expect(fake.submit.mock.calls[1][0].requestId).toBe(fake.submit.mock.calls[0][0].requestId); expect(done).toHaveBeenCalledTimes(1);
  });
  it("rapid double submit executes once and cannot close while pending", async () => {
    let finish!: (value: any) => void; fake.submit.mockImplementation(() => new Promise(resolve => { finish = resolve; })); const close = vi.fn(); const done = vi.fn();
    await render(<MibanAftersaleApplication order={{ id: 8, orderNo: "MB8", status: "pending" }} onClose={close} onSubmitted={done} />); await type("原因");
    await act(async () => { const form = container.querySelector("form")!; form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(fake.submit).toHaveBeenCalledTimes(1); expect(container.querySelector<HTMLButtonElement>('[aria-label="关闭售后申请"]')!.disabled).toBe(true); expect(done).not.toHaveBeenCalled();
    await act(async () => finish(dto())); expect(done).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  });
  it("blank reason and missing orderNo fail closed without mutation", async () => {
    await render(<MibanAftersaleApplication order={{ id: 8, orderNo: "", status: "pending" }} onClose={vi.fn()} onSubmitted={vi.fn()} />); await submit(); expect(fake.submit).not.toHaveBeenCalled(); await type("原因"); await submit(); expect(fake.submit).not.toHaveBeenCalled(); expect(container.textContent).toContain("订单编号待核对");
  });
});
describe("E scoped aftersale workbench and truthful money display", () => {
  it("buyer only enables myRequests, versioned escalation has no admin fields", async () => {
    await render(<MibanAftersalePanel mode="buyer" />); expect(fake.buyerQuery).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: true })); expect(fake.platformQuery).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: false }));
    await click("申请平台介入"); expect(fake.escalate.mock.calls[0][0]).toEqual({ id: 2, expectedVersion: 3, requestId: expect.any(String) }); expect(fake.process).not.toHaveBeenCalled(); expect(container.textContent).not.toContain("已退款到账");
  });
  it("legacy completed with nonzero amount is readonly and never says refunded", async () => {
    fake.query.data = [dto({ status: "completed", refundStatus: "needs_review", refundAmount: 200, source: "legacy", readOnly: true, version: 0 })];
    await render(<MibanAftersalePanel mode="buyer" />); expect(container.textContent).toContain("退款待核对"); expect(container.textContent).not.toContain("已退款到账"); expect(container.textContent).not.toContain("¥200"); expect(container.textContent).not.toContain("申请平台介入");
  });
  it("refunded marker renders original BTC+USDT snapshots, amount only as reference", async () => {
    fake.query.data = [dto({ status: "refunded", refundStatus: "refunded", walletPayments: [{ assetCode: "BTC", amount: "0.00000001", priceCny: "100000", priceUsdt: "10000", cnyValue: "0.001", refunded: true }, { assetCode: "USDT", amount: "1.23", priceCny: "7", priceUsdt: "1", cnyValue: "8.61", refunded: true }] })];
    await render(<MibanAftersalePanel mode="buyer" />); expect(container.textContent).toContain("已退款到账"); expect(container.textContent).toContain("0.00000001 BTC + 1.23 U"); expect(container.textContent).toContain("非新增人民币退款");
  });
  it("supplier query and process carry exact supplier/version, never client amount/status", async () => {
    await render(<MibanAftersalePanel mode="supplier" supplierId={7} />); expect(fake.supplierQuery).toHaveBeenCalledWith({ supplierId: 7 }, expect.objectContaining({ enabled: true }));
    await click("确认整单退款"); expect(fake.process.mock.calls[0][0]).toEqual({ id: 2, action: "approve_refund", reply: undefined, supplierId: 7, expectedVersion: 3, requestId: expect.any(String) }); expect(container.querySelector('input[type="number"]')).toBeNull();
  });
  it("failure retains merchant reply and no false success or arrival message", async () => {
    fake.process.mockRejectedValue(new Error("权限已撤销 / 回滚")); await render(<MibanAftersalePanel mode="supplier" supplierId={7} />); await type("已检查，需要核对"); await click("发送回复"); expect(container.querySelector("textarea")!.value).toBe("已检查，需要核对"); expect(container.textContent).toContain("权限已撤销 / 回滚"); expect(container.textContent).not.toContain("已退款到账"); expect(container.textContent).not.toContain("服务端已处理请求");
  });
  it("supplier escalation is platform-only and readonly hides writes", async () => {
    fake.query.data = [dto({ status: "escalated" })]; await render(<MibanAftersalePanel mode="supplier" supplierId={7} />); expect(container.textContent).toContain("商家暂不可继续处理"); expect(container.querySelector("textarea")).toBeNull();
    fake.query.data = [dto()]; await render(<MibanAftersalePanel mode="supplier" supplierId={7} readonly />); expect(container.querySelector("textarea")).toBeNull(); expect(fake.process).not.toHaveBeenCalled();
  });
  it("non-super-admin cannot enable platform reads or process via username", async () => {
    fake.identity.data = { id: 10, role: "user", username: "jiang" }; await render(<MibanAftersalePanel mode="platform" />); expect(container.textContent).toContain("真实平台管理员"); expect(fake.platformQuery).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: false })); expect(container.querySelector("textarea")).toBeNull();
  });
  it("real platform admin enables allRequests and versioned intervention without supplier spoofing", async () => {
    fake.identity.data.role = "super_admin"; await render(<MibanAftersalePanel mode="platform" />); await click("平台介入"); expect(fake.platformQuery).toHaveBeenCalledWith(undefined, expect.objectContaining({ enabled: true })); expect(fake.process.mock.calls[0][0]).toEqual({ id: 2, action: "intervene", reply: undefined, expectedVersion: 3, requestId: expect.any(String) });
  });
  it.each(["query-error", "query-fetching", "identity-fetching", "not-ready"])("%s cannot process stale privileges/data", async flag => {
    if (flag === "query-error") fake.query.error = new Error("读取失败"); if (flag === "query-fetching") fake.query.isFetching = true; if (flag === "identity-fetching") fake.identity.isFetching = true;
    await render(<MibanAftersalePanel mode="supplier" supplierId={7} ready={flag !== "not-ready"} />); const button = Array.from(container.querySelectorAll("button")).find(button => button.textContent === "确认整单退款"); if (button) expect(button.disabled).toBe(true); expect(fake.process).not.toHaveBeenCalled(); expect(container.textContent).not.toContain("已退款到账");
  });
  it("reject/reply require text and refund confirmation can be declined", async () => {
    await render(<MibanAftersalePanel mode="supplier" supplierId={7} />); await click("拒绝并说明"); expect(fake.process).not.toHaveBeenCalled(); expect(container.textContent).toContain("请填写处理说明"); window.confirm = vi.fn(() => false); await click("确认整单退款"); expect(fake.process).not.toHaveBeenCalled();
  });
  it("rapid double process does not duplicate money command", async () => {
    let finish!: (value: any) => void; fake.process.mockImplementation(() => new Promise(resolve => { finish = resolve; })); await render(<MibanAftersalePanel mode="supplier" supplierId={7} />);
    await act(async () => { const button = Array.from(container.querySelectorAll("button")).find(button => button.textContent === "确认整单退款")!; button.click(); button.click(); }); expect(fake.process).toHaveBeenCalledTimes(1); await act(async () => finish(dto()));
  });
});
describe("E integration and unchanged features (source checks, not production UI)", () => {
  it("orders retain search/filter/image/reorder, protected seller snapshot and scoped refund", () => {
    const text = source("./MyOrders.tsx"); for (const feature of ["getPersonalOrderSearchText", "PERSONAL_ORDER_STATUS_TABS", "OrderCardImageDownload", "再来一单", "保存图片", "<MibanSellerInfo orderId={order.id}", "canRequestUnshippedRefund(order.status)", "<MibanAftersaleApplication", '<MibanAftersalePanel mode="buyer"']) expect(text).toContain(feature); expect(text).not.toContain("mtrpc.aftersale");
  });
  it("admin removes legacy amount/complete writes and gates platform with true identity", () => {
    const text = source("./UnifiedAdmin.tsx"); expect(text).not.toContain("refundInputs"); expect(text).not.toContain("mtrpc.aftersale"); expect(text).toContain('identity.data?.role === "super_admin"'); expect(text).toContain('mode="platform"');
  });
  it("supplier keeps product permissions and bulk fulfillment alongside new tab", () => {
    const text = source("./SupplierCenter.tsx"); for (const feature of ["SupplierProductManagement", "<FulfillmentPanel", "scopeKey={`supplier:", 'key: "aftersale"', 'mode="supplier"', "supplierId={supplier.id}", "readonly={isAdmin || readonly}"]) expect(text).toContain(feature);
  });
  it("360/390-ready layouts use small-screen wrap/grid and 16px fields without assets", () => {
    const html = renderToStaticMarkup(<MibanAftersaleApplication order={{ id: 8, orderNo: "MB8", status: "pending" }} onClose={vi.fn()} onSubmitted={vi.fn()} />); expect(html).toContain("max-w-[480px]"); expect(html).toContain("text-[16px]"); expect(html).not.toContain("<img"); expect(source("./MibanAftersalePanel.tsx")).toContain("grid-cols-2");
  });
});

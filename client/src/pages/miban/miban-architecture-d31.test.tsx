import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateFulfillmentDrafts } from "./fulfillmentModel";
import { MIBAN_D31_SINGLE_PACKAGE_NOTICE } from "@shared/miban-architecture-d31";
const fake = vi.hoisted(() => ({ query: {} as any, read: vi.fn(), refetch: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: { mibanAftersaleItems: { logistics: { useQuery: (...args: any[]) => { fake.read(...args); return fake.query; } } } } }));
import { MibanD31AftersaleLogistics } from "./miban-architecture-d31-logistics";
let root: Root, container: HTMLDivElement;
const props = { actorId: 1, ready: true, orderId: "10", caseId: "9007199254740993", direction: "replacement" as const };
const response = { caseId: props.caseId, caseVersion: 4, logistics: { trackingCompany: "中通快递", trackingNo: "REPLACE123456", state: "3", stateLabel: "承运商已签收", stale: false, records: [{ time: "2026-11-28 08:00:00", context: "离线轨迹" }], updatedAt: "2026-11-28T00:00:00Z", message: null, canRetryAt: null } };
async function render(extra: Record<string, unknown> = {}) { await act(async () => root.render(<MibanD31AftersaleLogistics {...props} {...extra} />)); }
async function toggle() { await act(async () => container.querySelector<HTMLButtonElement>("button")!.click()); }
beforeEach(() => {
  vi.clearAllMocks();
  fake.query = { data: response, error: null, isFetching: false, isFetchedAfterMount: true, refetch: fake.refetch };
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
describe("D31 手机优先案件查件UI", () => {
  it("默认不查件，点击只发case/order/direction且保留20位字符串身份", async () => {
    await render(); expect(fake.read).toHaveBeenLastCalledWith({ orderId: "10", caseId: props.caseId, direction: "replacement" }, expect.objectContaining({ enabled: false, retry: false, gcTime: 0 }));
    expect(container.textContent).not.toContain("离线轨迹");
    await toggle(); expect(fake.read).toHaveBeenLastCalledWith({ orderId: "10", caseId: props.caseId, direction: "replacement" }, expect.objectContaining({ enabled: true, refetchOnWindowFocus: false, refetchOnReconnect: false }));
    expect(container.querySelectorAll("input")).toHaveLength(0);
    expect(container.querySelector("button")!.className).toContain("min-h-11");
    expect(container.textContent).toContain("离线轨迹"); expect(container.textContent).toContain("不代表实物验收"); expect(container.textContent).toContain("售后终局");
    expect(container.textContent).not.toContain("退款已到账");
  });
  it("商家查询带当前scope，切换身份/商家/方向重新折叠且旧轨迹清空", async () => {
    await render({ supplierId: 3 }); await toggle();
    expect(fake.read).toHaveBeenLastCalledWith({ orderId: "10", caseId: props.caseId, direction: "replacement", supplierId: 3 }, expect.anything());
    await render({ actorId: 2, supplierId: 4, direction: "return" });
    expect(fake.read).toHaveBeenLastCalledWith({ orderId: "10", caseId: props.caseId, direction: "return", supplierId: 4 }, expect.objectContaining({ enabled: false }));
    expect(container.textContent).not.toContain("离线轨迹"); expect(container.querySelector("button")!.getAttribute("aria-expanded")).toBe("false");
  });
  it.each(["error", "fetching", "notFresh"])("%s隐藏旧私有轨迹，错误不伪装签收", async mode => {
    if (mode === "error") fake.query.error = new Error("当前权限已撤销");
    if (mode === "fetching") fake.query.isFetching = true;
    if (mode === "notFresh") fake.query.isFetchedAfterMount = false;
    await render(); await toggle();
    expect(container.textContent).not.toContain("离线轨迹");
    if (mode === "error") expect(container.textContent).toContain("不能当作已签收或处理完成");
  });
  it("ready=false不挂载查询也不显示旧案件内容", async () => {
    await render({ ready: false }); expect(fake.read).not.toHaveBeenCalled(); expect(container.textContent).toBe("");
  });
  it("限频窗口提示准确，手动只读缓存刷新不提交新单或改收货", async () => {
    fake.query.data = { ...response, logistics: { ...response.logistics, canRetryAt: "2099-11-28T00:00:00Z" } };
    await render(); await toggle(); expect(container.textContent).toContain("现在重新打开仅核验权限并读取缓存");
    await act(async () => container.querySelectorAll<HTMLButtonElement>("button")[1].click()); expect(fake.refetch).toHaveBeenCalledOnce();
  });
  it("空轨迹及返件缺电话提示如实显示，不承诺生产自动查件已启用", async () => {
    fake.query.data = { ...response, logistics: { ...response.logistics, records: [], message: "返件未保存结构化收件校验电话" } };
    await render({ direction: "return" }); await toggle(); expect(container.textContent).toContain("暂无可核验轨迹"); expect(container.textContent).toContain("未保存结构化收件校验电话");
  });
  it("UI与服务端共享单包裹限制：列表单号、同单两行及合单均本地阻断", () => {
    const row = { orderNo: "MB10", trackingCompany: "中通快递", trackingNo: "000012345678901234567890" };
    expect(validateFulfillmentDrafts([row])[0].error).toBeUndefined();
    expect(validateFulfillmentDrafts([{ ...row, trackingNo: "SF1,SF2" }])[0].error).toContain("一个文本运单号");
    expect(validateFulfillmentDrafts([row, { ...row, trackingNo: "SF2" }]).every(r => !!r.error)).toBe(true);
    expect(validateFulfillmentDrafts([row, { ...row, orderNo: "MB11" }]).every(r => r.error?.includes("不支持合单"))).toBe(true);
    expect(MIBAN_D31_SINGLE_PACKAGE_NOTICE).toContain("不支持部分先发或一单两箱");
    expect(MIBAN_D31_SINGLE_PACKAGE_NOTICE).toContain("更正仅用于录入纠错");
  });
});

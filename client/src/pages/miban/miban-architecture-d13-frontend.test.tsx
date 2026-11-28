import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ identity: {} as any, access: {} as any, list: {} as any, detail: {} as any, result: {} as any, notices: {} as any, calls: vi.fn(), create: vi.fn(), command: vi.fn(), resultRefetch: vi.fn(), publicCalls: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  auth: { me: { useQuery: () => fake.identity } },
  mibanD13Supervision: {
    access: { useQuery: () => fake.access },
    list: { useQuery: (input: any, options: any) => { fake.calls("list", input, options); return fake.list; } },
    detail: { useQuery: (input: any, options: any) => { fake.calls("detail", input, options); return fake.detail; } },
    result: { useQuery: (input: any, options: any) => { fake.calls("result", input, options); return fake.result; } },
    create: { useMutation: () => ({ mutateAsync: fake.create }) }, command: { useMutation: () => ({ mutateAsync: fake.command }) },
    publicNotices: { useQuery: (input: any, options: any) => { fake.publicCalls(input, options); return fake.notices; } },
  },
} }));
vi.mock("wouter", () => ({ Link: ({ children, ...props }: any) => <a {...props}>{children}</a>, useSearch: () => "supplierId=10" }));
import Workspace from "./miban-architecture-d13-workspace";
import Public from "./miban-architecture-d13-public-notices";
const caseId = "8c513c87-c715-41ed-942c-3c00e6c95a2d", now = 1795856400000;
function fixture() { return { id: caseId, supplierId: "10", title: "真实接口fixture标题", rule: { reference: "RULE", version: "v1", clause: "人工规则条款" }, scope: "新单", conditions: [{ id: "c1", text: "资质核验" }], status: "notified", version: 3, measure: "stop_new_orders", emergency: true, blockNewOrders: true, disclosedEvidenceRefs: ["DISCLOSED"], notice: { text: "本人商家告知", deliveryChannel: "人工", deliveryReference: "DELIVERY", deliveredAtMs: now, recordedAtMs: now }, appeal: null, review: null, restoration: null, restorationDecision: null, publication: null, createdAtMs: now, updatedAtMs: now }; }
let container: HTMLDivElement, root: Root;
async function render(component = <Workspace />) { await act(async () => root.render(component)); }
async function choose(selector: string, value: string) { const field = container.querySelector(selector)!; await act(async () => { const proto = field.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : field.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value); field.dispatchEvent(new Event(field.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }); }
async function click(text: string) { const b = Array.from(container.querySelectorAll("button")).find(b => b.textContent?.includes(text)); if (!b) throw new Error("missing button " + text); await act(async () => b.click()); }
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
  fake.identity = { isSuccess: true, isFetching: false, error: undefined, data: { id: 2, role: "user" } };
  fake.access = { isSuccess: true, isFetching: false, error: undefined, data: { actorId: "2", isPlatform: false, suppliers: [{ id: "10", name: "fixture商家", active: false }] }, refetch: vi.fn() };
  fake.list = { isSuccess: true, isFetching: false, error: undefined, data: { items: [fixture()], hasMore: false, page: 1 }, refetch: vi.fn(async () => ({ data: fake.list.data })) };
  fake.detail = { isSuccess: true, isFetching: false, error: undefined, data: { case: fixture(), timeline: [{ action: "notify", actorLabel: "平台监督", atMs: now, version: 3, text: "告知真实送达" }] }, refetch: vi.fn(async () => ({ data: fake.detail.data })) };
  fake.resultRefetch.mockReset(); fake.resultRefetch.mockResolvedValue({ data: { status: "unknown", case: null } }); fake.result = { refetch: fake.resultRefetch };
  fake.notices = { isSuccess: true, isFetching: false, error: undefined, data: { items: [{ caseId, supplierId: "10", status: "notified", text: "公开脱敏正文", publishedAtMs: now }] } };
  fake.calls.mockClear(); fake.publicCalls.mockClear(); fake.create.mockReset(); fake.command.mockReset(); fake.command.mockResolvedValue(fixture());
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
async function selected() { await render(); await choose("select", "10"); await click("真实接口fixture标题"); }
describe("D13手机内部工作区定向DOM（未接线不冒称根路由验收）", () => {
  it("no private data before identity, no fake data, max480/min44 controls and explicit inactive appeal access", async () => {
    fake.identity.isFetching = true; await render(); expect(fake.calls).not.toHaveBeenCalled(); expect(container.textContent).not.toContain("真实接口fixture标题");
    fake.identity.isFetching = false; await selected(); expect(container.textContent).toContain("原停用，仍可申诉"); expect(container.querySelector("main")?.className).toContain("max-w-[480px]"); expect(container.querySelector("select")?.className).toContain("min-h-11");
    expect(fake.calls).toHaveBeenCalledWith("list", expect.objectContaining({ supplierId: "10", mode: "merchant" }), expect.objectContaining({ retry: false }));
  });
  it("merchant UI only appeals/restoration and timeline; no internal refs or sanction approval", async () => {
    await selected(); expect(container.textContent).toContain("不可变时间线"); expect(container.textContent).toContain("告知真实送达");
    const options = Array.from(container.querySelectorAll("option")).map(x => x.value); expect(options).toContain("appeal"); expect(options).toContain("request_restoration"); for (const op of ["review", "restore", "decide", "publish"]) expect(options).not.toContain(op);
    expect(container.textContent).not.toContain("内部材料（仅平台）");
  });
  it.each(["identity", "access", "list", "detail"])("%s refetch error hides old case immediately", async key => {
    await selected(); expect(container.textContent).toContain("本人商家告知"); (fake as any)[key].error = new Error("撤权或读取失败"); await render(); expect(container.textContent).not.toContain("本人商家告知"); expect(container.textContent).not.toContain("告知真实送达");
  });
  it("submits genuine typed action/string IDs/UUID and no client admin assertion", async () => {
    await selected(); const textareas = container.querySelectorAll("textarea"); expect(textareas).toHaveLength(2);
    await choose("textarea", "商家本人真实申诉说明"); await choose("textarea:last-of-type", "APPEAL-EVIDENCE");
    // last-of-type is per label; target second textarea by stable DOM property setter
    await act(async () => { const t = container.querySelectorAll("textarea")[1]; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(t, "APPEAL-EVIDENCE"); t.dispatchEvent(new Event("input", { bubbles: true })); });
    await click("提交本人操作"); expect(fake.command).toHaveBeenCalledTimes(1); expect(fake.command.mock.calls[0][0]).toMatchObject({ supplierId: "10", caseId, expectedVersion: 3, action: "appeal", evidenceRefs: ["APPEAL-EVIDENCE"] }); expect(fake.command.mock.calls[0][0].requestId).toMatch(/^[a-f0-9-]{36}$/); expect(fake.command.mock.calls[0][0]).not.toHaveProperty("actorId");
  });
  it("unknown submission locks changes and uses only original UUID read reconciliation", async () => {
    fake.command.mockRejectedValue(new Error("提交结果未知")); await selected();
    await choose("textarea", "原申诉"); await act(async () => { const t = container.querySelectorAll("textarea")[1]; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(t, "EVIDENCE"); t.dispatchEvent(new Event("input", { bubbles: true })); });
    await click("提交本人操作"); const id = fake.command.mock.calls[0][0].requestId; expect(container.textContent).toContain(id); await click("只读核对原请求结果"); expect(fake.resultRefetch).toHaveBeenCalledTimes(1); expect(fake.command).toHaveBeenCalledTimes(1); expect(container.textContent).toContain("不要换UUID重做");
    expect(fake.calls.mock.calls.filter(x => x[0] === "result").at(-1)?.[1].requestId).toBe(id);
  });
  it("public page calls only public endpoint and never mounts private/mutation hooks", async () => {
    await render(<Public />); expect(fake.publicCalls).toHaveBeenCalledWith({ supplierId: "10", page: 1 }, expect.objectContaining({ retry: false })); expect(fake.calls).not.toHaveBeenCalled(); expect(fake.create).not.toHaveBeenCalled(); expect(fake.command).not.toHaveBeenCalled(); expect(container.textContent).toContain("公开脱敏正文");
    fake.notices.error = new Error("读取错误"); await render(<Public />); expect(container.textContent).not.toContain("公开脱敏正文"); expect(container.textContent).toContain("公示读取失败");
  });
});

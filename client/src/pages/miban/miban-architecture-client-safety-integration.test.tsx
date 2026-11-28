import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const rpc = vi.hoisted(() => ({ submit: vi.fn(), handle: vi.fn(), problems: vi.fn(), list: {} as any, detail: {} as any, identity: {} as any }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  auth: { me: { useQuery: () => rpc.identity } },
  mibanPrivacy: { list: { useQuery: () => rpc.list }, detail: { useQuery: () => rpc.detail }, submit: { useMutation: () => ({ mutateAsync: rpc.submit, isPending: false }) }, handle: { useMutation: () => ({ mutateAsync: rpc.handle, isPending: false }) } },
  mibanD05Problems: { submit: { useMutation: () => ({ mutateAsync: rpc.problems, isPending: false }) } },
  useUtils: () => ({ mibanD05Problems: { myList: { invalidate: async () => {} } } }),
} }));
vi.mock("./miban-architecture-d32-communication", () => ({ D32CommunicationPanel: () => null }));
vi.mock("./miban-architecture-d02-feedback-panel", () => ({ D02FundingFeedbackPanel: () => null }));
import MibanArchitectureD40RightsPanel from "./MibanArchitectureD40RightsPanel";
import { D05ProblemForm } from "./miban-architecture-d05-problems";
import { D35ReadStatus } from "@/components/miban-architecture-d35-read-status";
import { D37Dialog, D37LiveStatus } from "@/components/miban-architecture-d37-accessibility";
let root: Root, container: HTMLDivElement;
async function render(node: React.ReactNode) { await act(async () => { root.render(node); await new Promise(resolve => setTimeout(resolve, 10)); }); }
async function click(text: string) { await act(async () => { const b = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(b => b.textContent?.includes(text)); if (!b) throw new Error(`missing ${text}`); b.click(); await new Promise(resolve => setTimeout(resolve, 10)); }); }
async function type(el: HTMLTextAreaElement, value: string) { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); }); }
beforeEach(() => { document.body.innerHTML = ""; container = document.createElement("div"); document.body.append(container); root = createRoot(container); vi.clearAllMocks(); rpc.identity = { isSuccess: true, isFetching: false, data: { id: 7, role: "user" } }; rpc.list = { isLoading: false, isFetching: false, data: { tickets: [] }, refetch: async () => {} }; rpc.detail = { isFetching: false, refetch: async () => {} }; });
afterEach(async () => { await act(async () => { root.unmount(); await new Promise(resolve => setTimeout(resolve, 20)); }); container.remove(); });
describe("mounted client rights/intake/read/accessibility lifecycle, transport only", () => {
  it("rights response loss freezes exact UUID and input and original retry cannot change data", async () => {
    rpc.submit.mockRejectedValue(new Error("COMMIT response lost"));
    await render(<MibanArchitectureD40RightsPanel />); await type(container.querySelector("textarea")!, "虚构本人资料删除理由"); await click("提交本人申请");
    const first = rpc.submit.mock.calls[0][0]; expect(container.textContent).toContain(first.requestId); expect(container.textContent).toContain("原请求号与输入已冻结");
    expect(container.querySelector("textarea")!.disabled).toBe(true); expect(Array.from(container.querySelectorAll("select")).every(s => s.disabled)).toBe(true);
    await click("核对 / 重放原申请"); expect(rpc.submit.mock.calls[1][0]).toEqual(first);
  });
  it("rights missing query data stays unknown rather than successful empty", async () => {
    rpc.list.data = undefined; await render(<MibanArchitectureD40RightsPanel />); expect(container.textContent).toContain("尚未完成读取"); expect(container.textContent).not.toContain("当前没有可见工单");
  });
  it("old private ticket details disappear and processing stops when refresh fails", async () => {
    rpc.identity.data.role = "super_admin"; const ticket = { id: "00000000-0000-4000-8000-000000000001", version: "1", kind: "delete", status: "open", restricted: true, reason: "PRIVATE-MARKER" };
    rpc.list.data = { tickets: [ticket] }; rpc.detail.data = { ticket, events: [] }; await render(<MibanArchitectureD40RightsPanel mode="platform" />); await click(ticket.id); expect(container.textContent).toContain("PRIVATE-MARKER");
    rpc.detail.error = new Error("current authorization unreadable"); await render(<MibanArchitectureD40RightsPanel mode="platform" />); expect(container.textContent).not.toContain("PRIVATE-MARKER"); expect(Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(b => b.textContent?.includes("保存人工处置回执"))!.disabled).toBe(true); expect(rpc.handle).not.toHaveBeenCalled();
  });
  it.each(["cancelled", "delivered", "legacy-unknown"])("all-order intake %s passes only original string order ID and no refund proof", async () => {
    rpc.problems.mockResolvedValue({ id: "problem-original", status: "open" }); await render(<D05ProblemForm orderId="9007199254740993" />); await type(container.querySelector("textarea")!, "历史本人订单质量问题"); await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(rpc.problems).toHaveBeenCalledWith(expect.objectContaining({ scope: "order", orderId: "9007199254740993" })); expect(rpc.problems.mock.calls[0][0]).not.toHaveProperty("paymentEntryId"); expect(rpc.problems.mock.calls[0][0]).not.toHaveProperty("supplierId"); expect(container.textContent).toContain("不代表退款到账");
  });
  it("D35 failed undefined balance announces unknown and real retry, not empty zero", async () => {
    const refetch = vi.fn(); await render(<D35ReadStatus query={{ isError: true, error: new Error("database unreadable"), data: undefined, refetch }} label="人民币余额" />); expect(container.querySelector('[role="alert"]')).not.toBeNull(); expect(container.textContent).not.toContain("¥0"); expect(container.textContent).not.toContain("暂无"); await click("重新加载"); expect(refetch).toHaveBeenCalledTimes(1);
  });
  it("real modal uses focus trap, hides background, busy prevents Escape and closing returns focus", async () => {
    function Harness({ busy = false }: { busy?: boolean }) { const [open, setOpen] = useState(false); return <><button onClick={() => setOpen(true)}>地址核对入口</button><D37Dialog open={open} title="地址核对" description="完整信息核对" onClose={() => setOpen(false)} busy={busy}><input aria-label="姓名" /></D37Dialog></>; }
    await render(<Harness busy />); const opener = container.querySelector("button")!; opener.focus(); await click("地址核对入口"); const modal = document.querySelector('[role="dialog"]')!; expect(modal.contains(document.activeElement)).toBe(true); expect(container.getAttribute("aria-hidden")).toBe("true"); await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await render(<Harness />); await act(async () => { (document.querySelector('[aria-label="关闭地址核对"]') as HTMLButtonElement).click(); await new Promise(resolve => setTimeout(resolve, 10)); }); await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); }); expect(document.activeElement).toBe(opener);
  });
  it("live status is polite and atomic without stealing focus", async () => { await render(<><input /><D37LiveStatus>核验中</D37LiveStatus></>); const input = container.querySelector("input")!; input.focus(); await render(<><input /><D37LiveStatus>核验完成</D37LiveStatus></>); expect(document.activeElement).toBe(input); expect(container.querySelector('[role="status"]')!.getAttribute("aria-live")).toBe("polite"); expect(container.querySelector('[role="status"]')!.getAttribute("aria-atomic")).toBe("true"); });
});

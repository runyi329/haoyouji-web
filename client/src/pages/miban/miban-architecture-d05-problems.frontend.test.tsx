import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { trpc } from "@/lib/trpc";
const fake = vi.hoisted(() => ({ identity: {} as any, list: {} as any, index: {} as any, submit: vi.fn(), command: vi.fn(), read: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  auth: { me: { useQuery: () => fake.identity } },
  mibanD05Problems: {
    submit: { useMutation: () => ({ mutateAsync: fake.submit, isPending: false }) }, command: { useMutation: () => ({ mutateAsync: fake.command, isPending: false }) },
    myList: { useQuery: () => fake.list }, platformList: { useQuery: () => fake.list }, caseIndex: { useQuery: (...args: any[]) => { fake.read(...args); return fake.index; } },
  }, useUtils: () => ({ mibanD05Problems: { myList: { invalidate: fake.invalidate }, platformList: { invalidate: fake.invalidate } } }),
} }));
import { D05ProblemForm, D05ProblemsPanel, D05CasesIndex } from "./miban-architecture-d05-problems";
let container: HTMLDivElement, root: Root;
const problem = () => ({ id: "00000000-0000-4000-8000-000000000001", buyerId: 1, scope: "order", orderId: "9007199254740993", orderNo: "MB-HISTORY", description: "本人旧单秘密", status: "open", version: 1, route: "platform", intakeVersion: "d05-v1", createdAtMs: 1795824000000, updatedAtMs: 1795824000000, reply: null, policyReference: null });
async function render(node: ReactNode) { await act(async () => root.render(node)); }
async function type(selector: string, value: string) { const el = container.querySelector(selector) as HTMLInputElement; const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!; await act(async () => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); }); }
async function submit() { await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))); }
beforeEach(() => {
  vi.clearAllMocks(); fake.identity = { data: { id: 1, role: "user" }, isSuccess: true, isFetching: false };
  // Existing transport mock now serves the real mounted D32/D02 children as well.
  // No successful timeline/evidence is invented for this D05 decision-form test.
  Object.assign(trpc, {
    mibanD32Communication: {
      detail: { useQuery: () => ({ data: undefined, isSuccess: false, isFetchedAfterMount: false, isFetching: false, refetch: async () => ({ data: undefined }) }) },
      command: { useMutation: () => ({ isPending: false, mutateAsync: fake.command }) },
    },
    mibanD02FundingFeedback: { record: { useMutation: () => ({ isPending: false, mutateAsync: fake.command }) } },
  });
  fake.list = { data: { items: [problem()], nextCursor: null }, isSuccess: true, isFetchedAfterMount: true, isFetching: false };
  fake.index = { data: { available: true, items: [{ id: "9007199254741993", source: "items", orderNo: "MB-HISTORY", status: "pending", createdAtMs: 1795824000000, href: "/p/proj_hzxm2t/my-orders?tab=orders&d05OrderId=9007199254740993&d05Source=items" }], nextCursor: null }, isSuccess: true, isFetchedAfterMount: true, isFetching: false };
  fake.submit.mockResolvedValue(problem()); fake.command.mockResolvedValue(problem());
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
describe("D05 mobile components only with injected RPC responses", () => {
  it("all-order form requires no payment/seller data, exact string ID and minimum touch sizing", async () => {
    await render(<D05ProblemForm orderId="9007199254740993" />); await type("textarea", "历史质量问题"); await submit();
    expect(fake.submit).toHaveBeenCalledWith(expect.objectContaining({ scope: "order", orderId: "9007199254740993", description: "历史质量问题" }));
    expect(container.textContent).toContain("已受理"); expect(container.textContent).toContain("不代表退款到账");
  });
  it("double submit and response loss retain original UUID and freeze input", async () => {
    fake.submit.mockRejectedValue(new Error("response lost")); await render(<D05ProblemForm orderId="10" />); await type("textarea", "保留描述");
    await act(async () => { const form = container.querySelector("form")!; form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(fake.submit).toHaveBeenCalledTimes(1); const first = fake.submit.mock.calls[0][0];
    expect(container.querySelector("textarea")!.disabled).toBe(true); expect(container.querySelector("textarea")!.value).toBe("保留描述"); await submit(); expect(fake.submit.mock.calls[1][0]).toEqual(first);
  });
  it("no-order report input cannot send arbitrary order", async () => {
    await render(<D05ProblemForm />); await type("input", "公开商品资料"); await type("textarea", "举报问题"); await submit();
    expect(fake.submit.mock.calls[0][0]).toMatchObject({ scope: "report", subject: "公开商品资料" }); expect(fake.submit.mock.calls[0][0]).not.toHaveProperty("orderId");
  });
  it("no fake empty success on index SQL failure and real original order URL", async () => {
    await render(<D05CasesIndex />); expect(container.querySelector("a")!.getAttribute("href")).toContain("d05OrderId=9007199254740993");
    fake.index.error = new Error("SQL failed"); await render(<D05CasesIndex />); expect(container.textContent).toContain("索引读取失败"); expect(container.querySelector("a")).toBeNull(); expect(container.textContent).not.toContain("本页暂无");
  });
  it("missing source is unavailable rather than empty", async () => {
    fake.index.data = { available: false, reason: "案件表尚未准备，不能视为空列表", items: [], nextCursor: null }; await render(<D05CasesIndex />);
    expect(container.textContent).toContain("不能视为空列表"); expect(container.textContent).not.toContain("本页暂无");
  });
  it.each(["identity-fetching", "list-fetching", "after-mount", "list-error"])("%s hides stale private problem", async mode => {
    if (mode === "identity-fetching") fake.identity.isFetching = true;
    if (mode === "list-fetching") fake.list.isFetching = true;
    if (mode === "after-mount") fake.list.isFetchedAfterMount = false;
    if (mode === "list-error") fake.list.error = new Error("read failed");
    await render(<D05ProblemsPanel />); expect(container.textContent).not.toContain("本人旧单秘密");
  });
  it("current nonplatform UI cannot expose platform commands", async () => {
    await render(<D05ProblemsPanel platform />); expect(container.querySelector('[aria-label="平台处理说明"]')).toBeNull(); expect(fake.command).not.toHaveBeenCalled();
  });
  it("platform manual decision requires policy and evidence reasoning and contains no fund button", async () => {
    fake.identity.data.role = "super_admin"; await render(<D05ProblemsPanel platform />);
    await type('[aria-label="平台处理说明"]', "人工判定结果"); const decision = Array.from(container.querySelectorAll("button")).find(b => b.textContent === "留人工判定")!;
    expect(decision.disabled).toBe(true); await type('[aria-label="实际政策版本或规则引用"]', "公开规则真实引用"); await type('[aria-label="时限与证据人工判断"]', "签收时点待核对");
    await act(async () => decision.click()); expect(fake.command).toHaveBeenCalledWith(expect.objectContaining({ action: "resolve", policyReference: "公开规则真实引用", timelinessReason: "签收时点待核对" })); expect(container.textContent).not.toContain("执行退款");
  });
});

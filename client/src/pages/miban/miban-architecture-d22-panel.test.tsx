import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ calls: vi.fn(), observe: vi.fn(), open: vi.fn(), review: vi.fn(), list: {} as any, summary: {} as any, cases: {} as any, csv: {} as any }));
vi.mock("@/lib/trpc", () => ({ trpc: { mibanD22: {
  observations: { useQuery: (input: any, options: any) => { fake.calls("observations", input, options); return fake.list; } },
  summary: { useQuery: (input: any, options: any) => { fake.calls("summary", input, options); return fake.summary; } },
  cases: { useQuery: (input: any, options: any) => { fake.calls("cases", input, options); return fake.cases; } },
  csv: { useQuery: (input: any, options: any) => { fake.calls("csv", input, options); return fake.csv; } },
  observe: { useMutation: () => ({ mutateAsync: fake.observe, isPending: false }) },
  openCase: { useMutation: () => ({ mutateAsync: fake.open, isPending: false }) },
  reviewCase: { useMutation: () => ({ mutateAsync: fake.review, isPending: false }) },
} } }));
import Panel from "./miban-architecture-d22-panel";
const U1 = "11111111-1111-4111-8111-111111111111", U2 = "22222222-2222-4222-8222-222222222222";
const query = (data: any) => ({ data, error: null, isFetching: false, refetch: vi.fn(async () => ({ data, error: null })) });
let host: HTMLDivElement, root: Root;
async function render(ready = true) { await act(async () => { root.render(<Panel actorId={7} ready={ready} />); }); }
function button(text: string) { const b = [...host.querySelectorAll("button")].find(b => b.textContent?.includes(text)); if (!b) throw new Error(`Missing ${text}`); return b; }
async function click(text: string) { await act(async () => { button(text).dispatchEvent(new MouseEvent("click", { bubbles: true })); }); }
async function input(label: string, value: string) {
  const node = host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
  await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), "value")!.set!.call(node, value); node.dispatchEvent(new Event(node.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
}
async function account() { await input("账户ID", "9007199254740993"); await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); }
async function selectClosing() { await input("固定期末", U2); }
beforeEach(() => {
  vi.clearAllMocks(); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  fake.list = query([{ id: U1, observed_at_ms: 1800000000000, source_digest: "a" }, { id: U2, observed_at_ms: 1800000001000, source_digest: "b" }]);
  fake.summary = query({ notice: "仅核验米伴范围", currencies: [{ assetCode: "BTC", status: "unknown", openingTotal: null, closingTotal: "999999999999999999.000000000000000001", mibanPayments: null, mibanRefunds: null, otherObservedNet: null, openingFrozen: null, closingFrozen: "0", closingAvailable: "999999999999999999.000000000000000001", expectedClosing: null, difference: null, gaps: ["missing_reliable_opening"], entryIds: [] }] });
  fake.cases = query([]); fake.csv = query({ filename: "test.csv", content: "test" }); fake.observe.mockResolvedValue({ id: U2 }); fake.open.mockResolvedValue({}); fake.review.mockResolvedValue({});
  vi.spyOn(crypto, "randomUUID").mockReturnValue(U1);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); vi.restoreAllMocks(); });
describe("D22 actual internal mobile panel", () => {
  it("keeps exact native strings, unknown instead of fabricated opening and all account IDs as strings", async () => {
    await render(); await account(); await selectClosing();
    expect(host.textContent).toContain("999999999999999999.000000000000000001"); expect(host.textContent).toContain("unknown");
    expect(fake.calls).toHaveBeenCalledWith("summary", { accountId: "9007199254740993", closingId: U2 }, expect.anything());
    expect(host.textContent).not.toMatch(/立即打款|自动调账|立即补平/);
    expect((host.querySelector('[aria-label="账户ID"]') as HTMLElement).className).toContain("min-h-11");
  });
  it("ready false and query authorization/refetch errors hide cached private values", async () => {
    await render(); await account(); await selectClosing(); await render(false); expect(host.textContent).not.toContain("999999999999999999"); expect(host.querySelector("form")).toBeNull();
    await render(true); fake.summary.error = new Error("撤权"); await render(); expect(host.textContent).not.toContain("999999999999999999");
    fake.summary.error = null; fake.summary.isFetching = true; await render(); expect(host.textContent).not.toContain("999999999999999999");
  });
  it("observation response loss preserves original UUID and synchronous double click executes once", async () => {
    await render(); await account(); let reject!: (e: Error) => void; fake.observe.mockImplementationOnce(() => new Promise((_, r) => { reject = r; }));
    await act(async () => { button("保存真实只读观察").dispatchEvent(new MouseEvent("click", { bubbles: true })); button("保存真实只读观察").dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(fake.observe).toHaveBeenCalledTimes(1); await act(async () => { reject(new Error("response lost")); });
    await click("按原UUID核对观察"); expect(fake.observe).toHaveBeenCalledTimes(2); expect(fake.observe.mock.calls[0][0]).toEqual(fake.observe.mock.calls[1][0]);
  });
  it("case creation uses fixed observation IDs and response-loss retry never switches UUID", async () => {
    await render(); await account(); await selectClosing(); await input("人工核对说明", "核实期初缺口"); fake.open.mockRejectedValueOnce(new Error("response lost"));
    await click("建立人工核对案件"); await click("建立人工核对案件");
    expect(fake.open).toHaveBeenCalledTimes(2); expect(fake.open.mock.calls[0][0]).toEqual({ accountId: "9007199254740993", closingId: U2, requestId: U1, assetCode: "BTC", note: "核实期初缺口" }); expect(fake.open.mock.calls[1][0]).toEqual(fake.open.mock.calls[0][0]);
  });
  it("case closure is evidence-only, versioned and keeps original request after uncertain response", async () => {
    fake.cases = query([{ id: U1, assetCode: "BTC", version: 3, status: "needs_review", note: "缺口", result: { difference: null } }]);
    await render(); await account(); await selectClosing(); await input("人工核对说明", "交接已核对"); await input("核对证据引用", "内部凭证/001");
    fake.review.mockRejectedValueOnce(new Error("response lost")); await click("留证关闭"); await click("留证关闭");
    expect(fake.review).toHaveBeenCalledTimes(2); expect(fake.review.mock.calls[0][0]).toEqual(fake.review.mock.calls[1][0]); expect(fake.review.mock.calls[0][0]).toMatchObject({ accountId: "9007199254740993", caseId: U1, expectedVersion: 3, status: "closed", requestId: U1, evidenceReference: "内部凭证/001" }); expect(host.textContent).toContain("案件关闭不改变差额或资金");
  });
  it.each([360, 390, 1280])("mobile width %s retains bounded card layout without assets", async width => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width }); await render(); await account(); await selectClosing();
    expect(host.querySelector("section")?.className).toContain("max-w-4xl"); expect(host.querySelector("img")).toBeNull(); expect(host.querySelector("article")?.className).toContain("min-w-0");
  });
});

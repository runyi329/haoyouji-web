import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({
  identity: { isSuccess: true, isFetching: false, data: { id: 11, role: "super_admin" }, error: undefined as Error | undefined },
  catalog: { isSuccess: true, isFetching: false, data: { suppliers: [{ id: 21, name: "隔离范围甲", active: true }, { id: 22, name: "隔离范围乙", active: false }] }, error: undefined as Error | undefined, refetch: vi.fn(async () => {}) },
  query: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({ trpc: { auth: { me: { useQuery: () => fake.identity } }, supplier: { adminCatalog: { useQuery: () => { fake.query(); return fake.catalog; } } } } }));
vi.mock("./MibanSettlementPanel", () => ({ default: (props: { ready: boolean; supplierId?: number; actorId: number }) => props.ready ? <div data-scope={props.supplierId ?? "all"} data-actor={props.actorId}>隔离账本组件边界</div> : null }));
import { trpc } from "@/lib/trpc";
import Workspace from "./MibanAdminSettlementWorkspace";
let host: HTMLDivElement, root: Root;
async function render(actorId = 11, ready = true) { await act(async () => root.render(<Workspace actorId={actorId} ready={ready} />)); }
async function select(value: string) { await act(async () => { const input = host.querySelector("select")!; input.value = value; input.dispatchEvent(new Event("change", { bubbles: true })); }); }
beforeEach(() => {
  const problems = { data: { items: [], nextCursor: null }, isSuccess: true, isFetchedAfterMount: true, isFetching: false, error: undefined, refetch: vi.fn(async () => ({ data: { items: [], nextCursor: null } })) };
  Object.assign(trpc, { mibanD05Problems: { myList: { useQuery: () => problems }, platformList: { useQuery: () => problems } } });
  fake.identity = { isSuccess: true, isFetching: false, data: { id: 11, role: "super_admin" }, error: undefined };
  fake.catalog = { isSuccess: true, isFetching: false, data: { suppliers: [{ id: 21, name: "隔离范围甲", active: true }, { id: 22, name: "隔离范围乙", active: false }] }, error: undefined, refetch: vi.fn(async () => {}) }; fake.query.mockClear();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe("parent explicit merchant settlement scope", () => {
  it("does not choose the first merchant or create a default rule", async () => { await render(); expect(host.querySelector("select")!.value).toBe("all"); expect(host.querySelector("[data-scope]")!.getAttribute("data-scope")).toBe("all"); });
  it("binds rule scope only after an explicit choice", async () => { await render(); await select("21"); expect(host.querySelector("[data-scope]")!.getAttribute("data-scope")).toBe("21"); await select("22"); expect(host.querySelector("[data-scope]")!.getAttribute("data-scope")).toBe("22"); });
  it("does not request merchant catalog before identity is ready", async () => { await render(11, false); expect(fake.query).not.toHaveBeenCalled(); expect(host.querySelector("[data-scope]")).toBeNull(); });
  it("rejects a mismatched real actor even if old identity data remains", async () => { await render(12); expect(fake.query).not.toHaveBeenCalled(); expect(host.querySelector("select")).toBeNull(); });
  it("does not trust cached data when identity read fails", async () => { fake.identity.error = new Error("授权读取失败"); await render(); expect(fake.query).not.toHaveBeenCalled(); expect(host.querySelector("[data-scope]")).toBeNull(); });
  it("clears selected merchant on current role revocation", async () => { await render(); await select("21"); fake.identity.data.role = "user"; await render(); expect(host.querySelector("[data-scope]")).toBeNull(); fake.identity.data.role = "super_admin"; await render(); expect(host.querySelector("select")!.value).toBe("all"); });
  it("does not silently widen a removed selected merchant to all records", async () => { await render(); await select("21"); fake.catalog.data.suppliers = [{ id: 22, name: "隔离范围乙", active: false }]; await render(); expect(host.textContent).toContain("所选商家已不在当前目录"); expect(host.querySelector("[data-scope]")).toBeNull(); });
  it("does not display cached merchant records after a catalog authorization error", async () => { await render(); await select("21"); fake.catalog.error = new Error("无当前范围权限"); await render(); expect(host.textContent).toContain("已停止展示旧范围"); expect(host.querySelector("[data-scope]")).toBeNull(); });
});

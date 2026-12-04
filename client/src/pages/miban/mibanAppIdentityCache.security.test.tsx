import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider, useQuery, notifyManager } from "@tanstack/react-query";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ fetchUser: vi.fn(), queryClient: null as any, newPrivate: null as any }));
vi.mock("@/lib/trpc", () => ({ trpc: { useUtils: () => ({ auth: { me: { fetch: fake.fetchUser } } }) } }));
vi.mock("@/lib/authIdentity", () => ({ clearLedgerViewAsState: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/p/proj_hzxm2t/my-orders"],
  Switch: ({ children }: { children: ReactNode }) => children,
  Route: ({ path, component: Component }: any) => path === "/p/proj_hzxm2t/my-orders" ? <Component /> : null }));
vi.mock("./NavBar", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("./LimitedProductCart", () => ({ LimitedProductCartProvider: ({ children }: { children: ReactNode }) => children }));
vi.mock("./MyOrders", () => ({ default: function TestOrders() {
  const { data } = useQuery({ queryKey: [["aftersale", "myRequests"], { type: "query" }], queryFn: () => fake.newPrivate.promise });
  return <div data-testid="private-list">{data ? JSON.stringify(data) : "NEW PRIVATE LOADING"}</div>;
} }));
import { trpc } from "@/lib/trpc";
import MibanApp from "./MibanApp";
const key = (route: string[]) => [route, { type: "query" }] as const;
const routes = [["aftersale", "myRequests"], ["aftersale", "allRequests"], ["aftersale", "supplierRequests"],
  ["mibanMerchant", "adminProfile"], ["mibanMerchant", "myProfile"], ["mibanMerchant", "orderSeller"],
  ["supplier", "access"], ["benefits", "myBenefits"]];
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
let container: HTMLDivElement, root: Root, queryClient: QueryClient;
const render = async () => { await act(async () => root.render(<QueryClientProvider client={queryClient}><MibanApp /></QueryClientProvider>)); };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("DATABASE_URL", ""); vi.stubEnv("DEV_BYPASS_AUTH", "false");
  Object.assign(trpc, { auth: { me: { useQuery: (_input: unknown, options: { enabled?: boolean }) => useQuery({ queryKey: key(["auth", "me"]), queryFn: () => fake.fetchUser(undefined, { staleTime: 0, retry: false }), enabled: options.enabled, retry: false }) } } });
  notifyManager.setNotifyFunction(callback => { act(() => { callback(); }); });
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
  fake.queryClient = queryClient; fake.newPrivate = deferred<any>();
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount()); queryClient.clear(); container.remove();
  notifyManager.setNotifyFunction(callback => { callback(); }); vi.unstubAllEnvs();
});
describe("MibanApp identity gate secure regression (real React + QueryClient, fake network)", () => {
  it("cancels/removes supplier benefits aftersale and merchant caches before new identity; old late data never renders", async () => {
    routes.forEach(route => queryClient.setQueryData(key(route), [{ owner: 1, reason: "OLD PRIVATE REASON" }]));
    const publicKey = key(["mibanMerchant", "productSeller"]); queryClient.setQueryData(publicKey, "PUBLIC SELLER");
    const old = deferred<any>(); let signal!: AbortSignal;
    const oldFetch = queryClient.fetchQuery({ queryKey: key(["aftersale", "myRequests"]), staleTime: 0,
      queryFn: ctx => { signal = ctx.signal; return old.promise; } }).catch(error => error);
    const nextUser = deferred<any>();
    fake.fetchUser.mockImplementation(() => {
      expect(signal.aborted).toBe(true); routes.forEach(route => expect(queryClient.getQueryState(key(route))).toBeUndefined());
      return nextUser.promise;
    });
    await render(); expect(container.textContent).toContain("正在读取本人账户"); expect(container.textContent).not.toContain("OLD");
    await act(async () => { nextUser.resolve({ id: 2 }); });
    await vi.waitFor(() => expect(container.querySelector('[data-testid="private-list"]')).not.toBeNull());
    expect(container.textContent).toContain("NEW PRIVATE LOADING"); expect(container.textContent).not.toContain("OLD");
    await act(async () => { old.resolve([{ owner: 1, reason: "OLD DELAYED PRIVATE REASON" }]); await oldFetch; });
    expect(container.textContent).not.toContain("OLD"); expect(queryClient.getQueryData(key(["aftersale", "myRequests"]))).toBeUndefined();
    await act(async () => {
      fake.newPrivate.resolve([{ owner: 2, reason: "NEW IDENTITY PRIVATE ONLY" }]);
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    await vi.waitFor(() => expect(container.textContent).toContain("NEW IDENTITY PRIVATE ONLY"));
    expect(container.textContent).not.toContain("OLD"); expect(queryClient.getQueryData(publicKey)).toBe("PUBLIC SELLER");
    expect(fake.fetchUser).toHaveBeenCalledWith(undefined, { staleTime: 0, retry: false });
  });
  it("identity error blocks private child mount; retry clears old caches again before exposing new identity", async () => {
    routes.forEach(route => queryClient.setQueryData(key(route), "OLD PRIVATE"));
    fake.fetchUser.mockRejectedValueOnce(new Error("identity unavailable")); await render();
    await vi.waitFor(() => expect(container.textContent).toContain("本人账户读取失败"));
    expect(container.querySelector('[data-testid="private-list"]')).toBeNull(); routes.forEach(route => expect(queryClient.getQueryData(key(route))).toBeUndefined());
    routes.forEach(route => queryClient.setQueryData(key(route), "OLD RETRY PRIVATE"));
    fake.fetchUser.mockImplementationOnce(async () => { routes.forEach(route => expect(queryClient.getQueryData(key(route))).toBeUndefined()); return { id: 2 }; });
    await act(async () => { container.querySelector("button")!.click(); });
    await vi.waitFor(() => expect(container.querySelector('[data-testid="private-list"]')).not.toBeNull());
    expect(container.textContent).not.toContain("OLD"); expect(fake.fetchUser).toHaveBeenCalledTimes(2);
  });
});

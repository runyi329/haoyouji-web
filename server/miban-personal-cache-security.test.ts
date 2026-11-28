import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const identity = vi.hoisted(() => ({ clearLedgerViewAsState: vi.fn() }));
vi.mock("../client/src/lib/authIdentity", () => identity);
import { isMibanPersonalQuery, prepareMibanPersonalQueries } from "../client/src/lib/miban-wallet-query-scope";
const key = (route: string[], input?: unknown) => [route, { type: "query", input }] as const;
const privateRoutes = [
  ["aftersale", "myRequests"], ["aftersale", "allRequests"], ["aftersale", "supplierRequests"],
  ["mibanMerchant", "adminProfile"], ["mibanMerchant", "myProfile"], ["mibanMerchant", "orderSeller"],
  ["supplier", "access"], ["supplier", "workspace"], ["benefits", "myBenefits"],
];
const clients: QueryClient[] = [];
function client() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
  clients.push(queryClient); return queryClient;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve };
}
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("DATABASE_URL", ""); vi.stubEnv("DEV_BYPASS_AUTH", "false"); });
afterEach(() => { clients.splice(0).forEach(queryClient => queryClient.clear()); vi.unstubAllEnvs(); });

describe("secure regression QA-01: intended private/public query classification", () => {
  it.each(privateRoutes)("private route %j belongs to the same identity cancel/remove barrier", (...route) => {
    expect(isMibanPersonalQuery({ queryKey: key(route) })).toBe(true);
  });
  it.each([
    key(["mibanMerchant", "productSeller"], { productKey: "public" }), key(["merchant", "publicSeller"]),
    key(["public", "config"]), key(["getCryptoPrices"]), ["aftersale.myRequests"], ["aftersale", "myRequests"],
  ].map(queryKey => ({ queryKey })))("public or non-tRPC key $queryKey is not included", ({ queryKey }) => {
    expect(isMibanPersonalQuery({ queryKey })).toBe(false);
  });
  it("all private caches are removed before fresh identity becomes visible, public seller remains", async () => {
    const queryClient = client(); const authKey = key(["auth", "me"]); const sellerKey = key(["mibanMerchant", "productSeller"]);
    queryClient.setQueryData(authKey, { id: 1 }); queryClient.setQueryData(sellerKey, { legalName: "PUBLIC SELLER" });
    const queries = privateRoutes.map(route => key(route, { supplierId: 5, orderId: 10 }));
    queries.forEach(queryKey => queryClient.setQueryData(queryKey, { owner: 1, reason: "OLD PRIVATE REASON", orderNo: "OLDPRIVATE" }));
    await prepareMibanPersonalQueries(queryClient, async () => {
      expect(identity.clearLedgerViewAsState).toHaveBeenCalledOnce();
      queries.forEach(queryKey => expect(queryClient.getQueryState(queryKey)).toBeUndefined());
      queryClient.setQueryData(authKey, { id: 2 });
    });
    expect(queryClient.getQueryData(authKey)).toEqual({ id: 2 });
    expect(queryClient.getQueryData(sellerKey)).toEqual({ legalName: "PUBLIC SELLER" });
    expect(JSON.stringify(queryClient.getQueryCache().getAll().map(query => query.state.data))).not.toContain("OLD");
  });
});

describe("secure regression delayed old network isolation", () => {
  it.each(privateRoutes)("old delayed %j is aborted and cannot refill the new person's same fixed key", async (...route) => {
    const queryClient = client(); const queryKey = key(route); const oldNetwork = deferred<{ owner: number; reason: string }>();
    let signal!: AbortSignal;
    queryClient.setQueryData(queryKey, { owner: 1, reason: "OLD CACHED PRIVATE" });
    const originalQuery = queryClient.getQueryCache().find({ queryKey });
    const pending = queryClient.fetchQuery({ queryKey, staleTime: 0, queryFn: context => {
      signal = context.signal; return oldNetwork.promise; // Ignores abort deliberately.
    } }).catch(error => error);
    const remove = vi.spyOn(queryClient, "removeQueries");
    await prepareMibanPersonalQueries(queryClient, async () => {
      expect(signal.aborted).toBe(true); expect(queryClient.getQueryState(queryKey)).toBeUndefined();
      // The new user's observer never sees old cached data while its fetch is delayed.
    });
    expect(remove).toHaveBeenCalledOnce();
    // TanStack cancellation with prior data resolves the old caller to its
    // reverted value; removal still destroys the old Query and aborts the wire.
    await pending;
    const newNetwork = deferred<{ owner: number; reason: string }>();
    const newObserver = new QueryObserver(queryClient, { queryKey, queryFn: () => newNetwork.promise, staleTime: 0 });
    const seen: unknown[] = [];
    const unsubscribe = newObserver.subscribe(result => seen.push(result.data));
    try {
      expect(newObserver.getCurrentResult().data).toBeUndefined();
      expect(queryClient.getQueryCache().find({ queryKey })).not.toBe(originalQuery);
      oldNetwork.resolve({ owner: 1, reason: "OLD DELAYED PRIVATE" }); await oldNetwork.promise; await Promise.resolve();
      expect(queryClient.getQueryData(queryKey)).toBeUndefined();
      newNetwork.resolve({ owner: 2, reason: "NEW IDENTITY ONLY" });
      await vi.waitFor(() => expect(queryClient.getQueryData(queryKey)).toEqual({ owner: 2, reason: "NEW IDENTITY ONLY" }));
      expect(JSON.stringify(seen)).not.toContain("OLD"); expect(JSON.stringify(seen)).not.toContain('"owner":1');
    } finally { unsubscribe(); }
  });
  it("public productSeller pending request is neither cancelled nor removed", async () => {
    const queryClient = client(); const queryKey = key(["mibanMerchant", "productSeller"]); const network = deferred<string>();
    let signal!: AbortSignal;
    const pending = queryClient.fetchQuery({ queryKey, queryFn: ctx => { signal = ctx.signal; return network.promise; } });
    const oldQuery = queryClient.getQueryCache().find({ queryKey });
    await prepareMibanPersonalQueries(queryClient, async () => {});
    expect(signal.aborted).toBe(false); expect(queryClient.getQueryCache().find({ queryKey })).toBe(oldQuery);
    network.resolve("PUBLIC SELLER"); await expect(pending).resolves.toBe("PUBLIC SELLER");
    expect(queryClient.getQueryData(queryKey)).toBe("PUBLIC SELLER");
  });
  it("identity fetch failure still removes every old private cache and propagates failure", async () => {
    const queryClient = client(); privateRoutes.forEach(route => queryClient.setQueryData(key(route), "OLD PRIVATE"));
    const error = new Error("fresh identity unavailable");
    await expect(prepareMibanPersonalQueries(queryClient, async () => { throw error; })).rejects.toBe(error);
    privateRoutes.forEach(route => expect(queryClient.getQueryData(key(route))).toBeUndefined());
  });
});

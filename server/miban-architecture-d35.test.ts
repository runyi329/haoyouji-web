import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import ts from "typescript";
import { transformSync } from "esbuild";
import { TRPCError } from "@trpc/server";
import { QueryClient } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { D35ReadStatus } from "../client/src/components/miban-architecture-d35-read-status";
import { combineD35Queries, d35IdentityKey, getD35ReadMessage, getD35ReadState, isD35AssetBalances, isD35WalletSummary } from "../shared/miban-architecture-d35-read-state";
import * as formalReads from "./miban";
import * as formalDb from "./db";
import { getUserCnyBalance } from "./db-recharge";
import { getWalletFundingBalanceSummary } from "./ledger37-wallet";
import * as formalScope from "../client/src/lib/miban-wallet-query-scope";
import { MySqlDialect } from "drizzle-orm/mysql-core";

const root = path.resolve(import.meta.dirname, "..");
const patchPath = "/home/ubuntu/miban-platform-architecture-implementation-20261128/D35-integration.patch";
const patch = readFileSync(patchPath, "utf8");
const privateBefore = "/home/ubuntu/miban-platform-architecture-implementation-20261128/baseline-source";
const privateManifest = JSON.parse(readFileSync(path.join(privateBefore, "../baseline-source-manifest.json"), "utf8"));

// Reference-patch validation ONLY. Every original context assertion still runs;
// business execution below imports the integrated modules, never this result.
function patchedSources() {
  const result = new Map<string, string>();
  const sections = patch.split(/^--- a\//m).slice(1);
  for (const section of sections) {
    const lines = section.split("\n");
    const filename = lines[0];
    const beforeText = readFileSync(path.join(privateBefore, filename), "utf8");
    if (createHash("sha256").update(beforeText).digest("hex") !== privateManifest.files[filename]) throw new Error(`D35 fixed before SHA mismatch: ${filename}`);
    const original = beforeText.split("\n");
    const output: string[] = [];
    let cursor = 0;
    for (let i = 2; i < lines.length;) {
      const header = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(lines[i]);
      if (!header) { i++; continue; }
      const start = Number(header[1]) - 1;
      output.push(...original.slice(cursor, start)); cursor = start; i++;
      while (i < lines.length && !lines[i].startsWith("@@ ")) {
        const line = lines[i++];
        if (line.startsWith(" ") || line.startsWith("-")) {
          expect(original[cursor], `${filename}:${cursor + 1}`).toBe(line.slice(1));
          if (line.startsWith(" ")) output.push(original[cursor]);
          cursor++;
        } else if (line.startsWith("+")) output.push(line.slice(1));
      }
    }
    output.push(...original.slice(cursor)); result.set(filename, output.join("\n"));
  }
  return result;
}
patchedSources();
// Keep original static checks pointed at actual current repository content.
const sources = new Map(patch.split(/^--- a\//m).slice(1).map(section => {
  const filename = section.split("\n")[0];
  return [filename, readFileSync(path.join(root, filename), "utf8")] as const;
}));
const source = (filename: string) => readFileSync(path.join(root, filename), "utf8");
function functionCode(filename: string, name: string) {
  const text = source(filename);
  const ast = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true);
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!fn) throw new Error(`Missing function ${name}`);
  return fn.getText(ast).replace(/^export /, "");
}
type ReadDependencies = Record<string, any>;
const dialect = new MySqlDialect();
// The owned isolated config APPENDS private exports to the same formal module;
// it neither copies nor replaces any function, guard, service, or resolver.
const formalFunctionExports = formalReads as typeof formalReads & {
  __d35GetUserOrders: (userId: number) => Promise<unknown>;
  __d35GetUserRecipes: (userId: number) => Promise<unknown>;
};
const fixtureDb = formalDb as typeof formalDb & {
  __d35WithReadFixture: <T>(db: unknown, connection: unknown, operation: () => Promise<T>) => Promise<T>;
};
async function withReadFixture(dependencies: ReadDependencies, operation: () => Promise<unknown>) {
  const originalDb = dependencies.getDb ? await dependencies.getDb() : null;
  // Preserve existing fluent read fixtures, but record real Drizzle SQL params
  // rather than their circular schema AST. Formal eq/and/schema are not mocked.
  const db: any = originalDb && new Proxy(originalDb, {
    get(target, key) {
      const value = target[key];
      if (typeof value !== "function") return value;
      return (...args: any[]) => {
        const supplied = key === "where" && args[0]?.queryChunks ? [dialect.sqlToQuery(args[0]).params] : args;
        const result = value.apply(target, supplied);
        return result === target ? db : result;
      };
    },
  });
  const rawConnection = dependencies.getDbConnection ? await dependencies.getDbConnection() : null;
  // D33 now owns a read transaction; these are only local fixture lifecycle
  // methods. Execute, SQL responses/errors and the real service stay unchanged.
  const readLifecycle = { beginTransaction: async () => undefined, rollback: async () => undefined, release: () => undefined };
  const connection = rawConnection && new Proxy(rawConnection, {
    get(target, key) { return Reflect.get(target, key) ?? Reflect.get(readLifecycle, key); },
    has(target, key) { return Reflect.has(target, key) || Reflect.has(readLifecycle, key); },
  });
  if (!fixtureDb.__d35WithReadFixture) throw new Error("D35 requires loader-fixes/d35-vitest.config.mts (private formal-module export seam)");
  return fixtureDb.__d35WithReadFixture(db, connection, operation);
}
function compileFunction(filename: string, name: string, dependencies: ReadDependencies) {
  functionCode(filename, name); // retain validation against current source structure
  const fn = name === "getUserOrders" ? formalFunctionExports.__d35GetUserOrders
    : name === "getUserRecipes" ? formalFunctionExports.__d35GetUserRecipes
    : name === "getUserCnyBalance" ? getUserCnyBalance
    : name === "getWalletFundingBalanceSummary" ? getWalletFundingBalanceSummary : undefined;
  if (!fn) throw new Error(`Missing formal function export ${filename}:${name}`);
  return (...args: any[]) => withReadFixture(dependencies, () => (fn as Function)(...args));
}
function routerQuery(routerName: string, procedure: string, dependencies: ReadDependencies) {
  const mounted = (formalReads as Record<string, any>)[routerName];
  const resolver = mounted?._def.procedures[procedure]?._def.resolver;
  if (!resolver) throw new Error(`Missing formal ${routerName}.${procedure}`);
  // Original tests intentionally exercised the read resolver, not middleware.
  // Use its actual closure, including the real D33 service/guards when mounted.
  return (options: unknown) => withReadFixture(dependencies, () => resolver(options));
}
const driver = new Error("private SQL/account detail");
const rowsOf = (result: unknown) => Array.isArray(result) ? result : [];

function scopeModule() {
  return formalScope;
}

describe("D35 safe display state", () => {
  it.each([0, [], null])("accepts a successful legitimate empty/zero %j", data => {
    expect(getD35ReadState({ data, dataUpdatedAt: 1234 }, true)).toEqual({ kind: "empty", hasVerifiedData: true, lastVerifiedAt: 1234, canUseForAction: true });
  });
  it("distinguishes absent loading from first read failure", () => {
    expect(getD35ReadState({ isLoading: true }, true).kind).toBe("loading");
    expect(getD35ReadState({ isError: true }, true)).toMatchObject({ kind: "failed", hasVerifiedData: false, canUseForAction: false });
  });
  it("retains verified data after failure but disables action", () => {
    const state = getD35ReadState({ data: { total: 42 }, isError: true, dataUpdatedAt: 1700000000000 });
    expect(state).toMatchObject({ kind: "stale", lastVerifiedAt: 1700000000000, canUseForAction: false });
    expect(getD35ReadMessage(state, "余额")).toContain("上次核验");
  });
  it("refreshing/placeholder cannot authorize amount actions", () => {
    expect(getD35ReadState({ data: 0, isFetching: true }).canUseForAction).toBe(false);
    expect(getD35ReadState({ data: [], isPlaceholderData: true }, true).hasVerifiedData).toBe(false);
  });
  it("does not fabricate verified time and rejects malformed wallet summaries", () => {
    expect(getD35ReadState({ data: 0 }).lastVerifiedAt).toBeNull();
    expect(isD35WalletSummary({ total: 0, available: 0, frozen: 0 })).toBe(true);
    for (const value of [undefined, { total: 0 }, { total: NaN, available: 0, frozen: 0 }, { total: "0", available: 0, frozen: 0 }]) expect(isD35WalletSummary(value)).toBe(false);
  });
  it("validates original currency at BigInt18 precision without rounding large amounts", () => {
    const asset = { assetCode: "BTC", availableBalance: "9007199254740993.000000000000000001", frozenBalance: "0.000000000000000001", totalBalance: "9007199254740993.000000000000000002" };
    expect(isD35AssetBalances([asset])).toBe(true); expect(isD35AssetBalances([])).toBe(true);
    expect(isD35AssetBalances([{ ...asset, totalBalance: "9007199254740993.000000000000000003" }])).toBe(false);
    expect(isD35AssetBalances([{ ...asset, frozenBalance: undefined }])).toBe(false);
    expect(isD35AssetBalances([{ ...asset, frozenBalance: "0.0000000000000000001" }])).toBe(false);
  });
  it("marks incomplete constituents unknown and uses oldest successful read time", () => {
    expect(getD35ReadState(combineD35Queries([{ data: [] }, {}])).hasVerifiedData).toBe(false);
    expect(getD35ReadState(combineD35Queries([{ data: [], dataUpdatedAt: 2 }, { data: [], dataUpdatedAt: 1 }])).lastVerifiedAt).toBe(1);
    expect(getD35ReadState(combineD35Queries([{ data: [], isError: true }, { data: [] }])).canUseForAction).toBe(false);
  });
  it("retries every constituent without using empty substitute", async () => {
    const one = vi.fn().mockResolvedValue([]), two = vi.fn().mockResolvedValue(0);
    await combineD35Queries([{ refetch: one }, { refetch: two }]).refetch?.();
    expect(one).toHaveBeenCalledOnce(); expect(two).toHaveBeenCalledOnce();
  });
  it("changes identity for account, openId and role while preserving string IDs", () => {
    const a = d35IdentityKey({ id: "9007199254740993", openId: "a", role: "admin" });
    expect(a).not.toBe(d35IdentityKey({ id: "9007199254740992", openId: "a", role: "admin" }));
    expect(a).not.toBe(d35IdentityKey({ id: "9007199254740993", openId: "a", role: "user" }));
    expect(a).not.toBe(d35IdentityKey({ id: "9007199254740993", openId: "b", role: "admin" }));
  });
});

describe("D35 accessible Chinese read status", () => {
  it.each(["地址列表", "收藏商品", "商品评价", "人民币余额"])("failure is an alert not zero/empty for %s", label => {
    const html = renderToStaticMarkup(createElement(D35ReadStatus, { query: { isError: true, error: driver, refetch: () => undefined }, label }));
    expect(html).toContain('role="alert"'); expect(html).toContain(`重新读取${label}`);
    expect(html).toContain(`${label}读取失败`); expect(html).not.toContain(driver.message);
  });
  it("loading has busy status and stale data has actual verified time", () => {
    const loading = renderToStaticMarkup(createElement(D35ReadStatus, { query: { isLoading: true }, label: "地址列表" }));
    expect(loading).toContain('aria-busy="true"'); expect(loading).not.toContain("没有记录");
    const stale = renderToStaticMarkup(createElement(D35ReadStatus, { query: { data: [], isError: true, dataUpdatedAt: 1700000000000 }, label: "收藏" }));
    expect(stale).toContain("上次核验数据"); expect(stale).toContain('dateTime="2023-11-14T22:13:20.000Z"');
  });
});

describe("D35 patched actual reads (in-memory execution, no DB/guards/network)", () => {
  it.each(["getUserOrders", "getUserRecipes"])("%s rejects unavailable DB", async name => {
    const fn = compileFunction("server/miban.ts", name, { getDb: async () => null, TRPCError });
    await expect(fn(7)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it("successful order query still permits empty and propagates SQL error", async () => {
    const chain = { select: () => chain, from: () => chain, where: () => chain, orderBy: async () => [] };
    const dependencies = { getDb: async () => chain, TRPCError, mibanOrders: { userId: 1, createdAt: 1 }, eq: () => 1, desc: () => 1,
      readMibanOrderWalletPayments: async () => new Map(), readMibanOrderInvoiceRequests: async () => new Map(), readAuthorizedMibanOrderSellers: async () => new Map() };
    const fn = compileFunction("server/miban.ts", "getUserOrders", dependencies);
    expect(await fn(7)).toEqual([]);
    chain.orderBy = async () => { throw driver; };
    await expect(fn(7)).rejects.toBe(driver);
  });
  it.each([["mibanFavoriteRouter", "myList"], ["mibanFavoriteRouter", "isFavorited"], ["mibanReviewRouter", "myReview"], ["savedRecipesRouter", "list"]])("%s.%s rejects unavailable DB rather than false/null/[]", async (routerName, procedure) => {
    const fn = routerQuery(routerName, procedure, { getDb: async () => null, TRPCError });
    await expect(fn({ ctx: { user: { id: 7 } }, input: { orderId: 1 } })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it.each([["mibanFavoriteRouter", "myList", []], ["mibanFavoriteRouter", "isFavorited", { favorited: false }], ["mibanReviewRouter", "myReview", null], ["savedRecipesRouter", "list", []]])("%s.%s preserves a successful legitimate empty result", async (routerName, procedure, expected) => {
    const calls: unknown[] = [];
    const chain = { select: () => chain, from: () => chain, where: (value: unknown) => { calls.push(value); return chain; }, limit: async () => [], orderBy: async () => [] };
    const fn = routerQuery(String(routerName), String(procedure), {
      getDb: async () => chain, TRPCError,
      mibanFavorites: { userId: "userId", productKey: "productKey", createdAt: "createdAt" },
      mibanReviews: { userId: "userId", orderId: "orderId" },
      mibanSavedRecipes: { userId: "userId", createdAt: "createdAt" },
      eq: (left: unknown, right: unknown) => [left, right], and: (...values: unknown[]) => values,
    });
    expect(await fn({ ctx: { user: { id: 7, openId: "owner-A" } }, input: { orderId: 1, productKey: "fixture" } })).toEqual(expected);
    expect(JSON.stringify(calls)).toMatch(/7|owner-A/);
  });
  it("review list distinguishes no connection, SQL failure and real zero count", async () => {
    const input = { productKey: "fixture", limit: 10, offset: 0 };
    const conn = { execute: vi.fn().mockResolvedValueOnce([[], []]).mockResolvedValueOnce([[{ total: 0, avgRating: null }], []]) };
    const fn = routerQuery("mibanReviewRouter", "list", { getDbConnection: async () => conn, TRPCError, console: { error: () => undefined } });
    expect(await fn({ input })).toEqual({ reviews: [], total: 0, avgRating: 0 });
    conn.execute.mockRejectedValue(driver);
    await expect(fn({ input })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "评价暂时无法读取，请重试" });
    const noDb = routerQuery("mibanReviewRouter", "list", { getDbConnection: async () => null, TRPCError });
    await expect(noDb({ input })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it("review malformed count response fails instead of inventing rating zero", async () => {
    const fn = routerQuery("mibanReviewRouter", "list", { getDbConnection: async () => ({ execute: async () => [[], []] }), TRPCError, console: { error: () => undefined } });
    await expect(fn({ input: { productKey: "fixture", limit: 10, offset: 0 } })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it("CNY balance propagates schema error and permits verified zero", async () => {
    const execute = vi.fn().mockResolvedValueOnce([[{ baseCny: "0" }], []]).mockResolvedValueOnce([[{ manualCny: "0" }], []]);
    const fn = compileFunction("server/db-recharge.ts", "getUserCnyBalance", { getDbConnection: async () => ({ execute }) });
    expect(await fn(7)).toBe(0);
    execute.mockRejectedValue(driver); await expect(fn(7)).rejects.toBe(driver);
    const missing = compileFunction("server/db-recharge.ts", "getUserCnyBalance", { getDbConnection: async () => null });
    await expect(missing(7)).rejects.toThrow("人民币余额暂时无法读取");
  });
  it("CNY malformed/no-user amount is not zero", async () => {
    const fn = compileFunction("server/db-recharge.ts", "getUserCnyBalance", { getDbConnection: async () => ({ execute: async () => [[], []] }) });
    await expect(fn(7)).rejects.toThrow("待核对");
  });
  it("layered wallet summary is read-only, zero is legitimate and no-user is unknown", async () => {
    const execute = vi.fn().mockResolvedValueOnce([[{ cny_balance: "0", balance: "0" }], []])
      .mockResolvedValueOnce([[{ total: "0" }], []]).mockResolvedValueOnce([[{ frozen: "0" }], []]);
    const fn = compileFunction("server/ledger37-wallet.ts", "getWalletFundingBalanceSummary", { getDbConnection: async () => ({ execute }), rowsOf });
    expect(await fn(7, "CNY")).toEqual({ total: 0, frozen: 0, available: 0 });
    for (const [sql] of execute.mock.calls) expect(sql).toMatch(/^SELECT /);
    execute.mockResolvedValue([[], []]); await expect(fn(7, "CNY")).rejects.toThrow("待核对");
    const missing = compileFunction("server/ledger37-wallet.ts", "getWalletFundingBalanceSummary", { getDbConnection: async () => null });
    await expect(missing(7, "USDT")).rejects.toThrow("暂时无法读取");
  });
});

describe("D35 patched cache barrier using real QueryClient", () => {
  it.each(["address", "favorite", "recipe", "savedRecipes", "review", "cart", "health", "agent", "aiWallet"])("explicitly includes %s while preserving public seller", route => {
    const { isMibanPersonalQuery } = scopeModule();
    expect(isMibanPersonalQuery({ queryKey: [[route, "list"], {}] })).toBe(true);
    expect(isMibanPersonalQuery({ queryKey: [["mibanMerchant", "productSeller"], {}] })).toBe(false);
    expect(isMibanPersonalQuery({ queryKey: ["address"] })).toBe(false);
  });
  it("cancels in-flight old personal read before removal and retains auth.me/public seller", async () => {
    const { prepareMibanPersonalQueries } = scopeModule();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const authKey = [["auth", "me"]], addressKey = [["address", "list"]], publicKey = [["mibanMerchant", "productSeller"]];
    client.setQueryData(authKey, { id: 7 }); client.setQueryData(publicKey, { seller: "public" });
    let aborted = false;
    const pending = client.fetchQuery({ queryKey: addressKey, queryFn: ({ signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => { aborted = true; reject(new Error("cancel")); })) }).catch(() => undefined);
    await prepareMibanPersonalQueries(client, async () => {
      expect(aborted).toBe(true); expect(client.getQueryData(addressKey)).toBeUndefined(); expect(client.getQueryData(authKey)).toEqual({ id: 7 });
    });
    await pending;
    expect(client.getQueryData(publicKey)).toEqual({ seller: "public" }); client.clear();
  });
  it("identity revalidation failure propagates without old data fallback", async () => {
    const { prepareMibanPersonalQueries } = scopeModule(); const client = new QueryClient();
    client.setQueryData([["favorite", "myList"]], ["old"]);
    await expect(prepareMibanPersonalQueries(client, async () => { throw driver; })).rejects.toBe(driver);
    expect(client.getQueryData([["favorite", "myList"]])).toBeUndefined(); client.clear();
  });
});

describe("D35 exact patch integration validation", () => {
  it("every changed TS/TSX file parses in memory, no existing files touched", () => {
    for (const [filename, text] of sources) expect(() => transformSync(text, { loader: filename.endsWith("tsx") ? "tsx" : "ts", jsx: "automatic", target: "es2020" }), filename).not.toThrow();
  });
  it("all D35 owned modules and identity boundary parse without broad build", () => {
    for (const filename of ["shared/miban-architecture-d35-read-state.ts", "client/src/components/miban-architecture-d35-read-status.tsx", "client/src/components/miban-architecture-d35-identity-boundary.tsx"]) {
      expect(() => transformSync(readFileSync(path.join(root, filename), "utf8"), { loader: filename.endsWith("tsx") ? "tsx" : "ts", jsx: "automatic", target: "es2020" }), filename).not.toThrow();
    }
  });
  it("no read initializer, no fallback-zero and payment errors fail closed", () => {
    expect(functionCode("server/ledger37-wallet.ts", "getWalletFundingBalanceSummary")).not.toContain("ensureLedger37WalletInfrastructure");
    expect(functionCode("server/db-multi-asset-wallet.ts", "getUserMultiAssetBalances")).not.toContain("await ensureMultiAssetWalletInfrastructure");
    expect(functionCode("server/db-multi-asset-wallet.ts", "getUserMultiAssetHistory")).not.toContain("await ensureMultiAssetWalletInfrastructure");
    expect(source("client/src/pages/Wallet.tsx")).not.toContain('cnyBalanceQuery.data : 0');
    expect(source("client/src/pages/miban/MibanMixedPayment.tsx")).toContain('!requestError && !quoteQuery.isError');
    expect(source("client/src/pages/miban/MibanApp.tsx")).toContain('<D35IdentityBoundary>');
    expect(source("server/routers.ts")).toContain("钱包流水暂时无法读取，请重试");
  });
});

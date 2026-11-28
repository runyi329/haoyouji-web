import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { z } from "zod";
import { D41SqlFixture } from "./miban-architecture-d41-fixture";
const state = vi.hoisted(() => ({ conn: null as any }));
vi.mock("./db", () => ({ getDbTransactionConnection: async () => state.conn, setCurrentIsGuest: () => {}, getActiveZidingLoginBlock: async () => null }));
import { router, publicProcedure } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d41WithAiBudget, d41AttentionInTransaction, type D41Context } from "./miban-architecture-d41-security";
const implementation = "/home/ubuntu/miban-platform-architecture-implementation-20261128";
const source = readFileSync(resolve(implementation, "d41-staged/server/miban.ts"), "utf8");
const patch = readFileSync(resolve(implementation, "D41-integration.patch"), "utf8");
function context(userId?: number): D41Context { return { user: userId ? { id: userId } : null, realUser: userId ? { id: userId } : null, req: { method: "POST", secure: true, headers: { origin: "https://shop.example", host: "shop.example" }, socket: { remoteAddress: "10.0.0.10" } } as any, res: {} as any }; }
function diy(invoke: any) {
  const block = source.slice(source.indexOf("export const mibanDiyRouter = router({"), source.indexOf("export const mibanRecipeRouter"));
  const compiled = ts.transpileModule(block.replace("export const mibanDiyRouter", "const mibanDiyRouter"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  return new Function("z", "router", "publicProcedure", "protectedProcedure", "d41WithAiBudget", "invokeLLM", `${compiled}; return mibanDiyRouter;`)(z, router, publicProcedure, mibanProtectedProcedure, d41WithAiBudget, invoke);
}
beforeEach(() => { vi.stubEnv("NETWORK_FAIL_CLOSED", ""); vi.stubEnv("JWT_SECRET", "8cc41a7729837b4da550760e84b797d634496f539b865ef16ea8d371aaaad187"); vi.stubEnv("AUTH_TRUSTED_ORIGINS", "https://shop.example"); state.conn = new D41SqlFixture(); });

describe("D41 proposed actual entry blocks (not yet mounted formal root)", () => {
  it("denies anonymous DIY AI through actual protected entry without calling external dependency", async () => { const invoke = vi.fn(); const caller = diy(invoke).createCaller(context()); await expect(caller.aiRecommend({ need: "普通饮食" })).rejects.toMatchObject({ code: "UNAUTHORIZED" }); await expect(caller.aiRatio({ selectedIds: ["white"] })).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(invoke).not.toHaveBeenCalled(); });
  it("denies viewAs before LLM and locks", async () => { const c = context(1); c.isViewingAs = true; const invoke = vi.fn(); await expect(diy(invoke).createCaller(c).aiRecommend({ need: "普通饮食" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(invoke).not.toHaveBeenCalled(); expect(state.conn.calls).toHaveLength(0); });
  it("validates ratio preferences and rice IDs before budget/LLM", async () => { const invoke = vi.fn(); const caller = diy(invoke).createCaller(context(1)); await expect(caller.aiRatio({ selectedIds: ["x".repeat(33)], preferences: [] })).rejects.toMatchObject({ code: "BAD_REQUEST" }); await expect(caller.aiRatio({ selectedIds: ["white"], preferences: ["x".repeat(61)] })).rejects.toMatchObject({ code: "BAD_REQUEST" }); await expect(caller.aiRatio({ selectedIds: ["white"], preferences: Array(9).fill("x") })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(invoke).not.toHaveBeenCalled(); });
  it("actual entry uses budget and explicit bounded output with no real external request", async () => { const invoke = vi.fn(async () => ({ choices: [{ message: { content: '{"recommended":["white"],"reason":"local fixture"}' } }] })); const result = await diy(invoke).createCaller(context(1)).aiRecommend({ need: "普通饮食" }); expect(result.recommended).toEqual(["white"]); expect(invoke).toHaveBeenCalledOnce(); expect(invoke.mock.calls[0][0].maxTokens).toBe(512); expect(state.conn.budgets.size).toBe(3); });
  it("actual entry cannot exceed two calls/minute by alternating endpoints", async () => { const invoke = vi.fn(async () => ({ choices: [{ message: { content: '{"recommended":["white"],"ratios":{"white":100},"reason":"local fixture"}' } }] })); const caller = diy(invoke).createCaller(context(1)); await caller.aiRecommend({ need: "普通饮食" }); await caller.aiRatio({ selectedIds: ["white"] }); await expect(caller.aiRecommend({ need: "又一个请求" })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" }); expect(invoke).toHaveBeenCalledTimes(2); });
  it("existing hotness function runs callback before every new/replayed event", () => { const attention = readFileSync(resolve(implementation, "d41-staged/server/miban-brand-attention.ts"), "utf8"); expect(attention.indexOf("if (authorize) await authorize(connection)")).toBeLessThan(attention.indexOf("INSERT IGNORE INTO miban_brand_attention_events")); expect(source).toContain("recordBrandAttention(conn, input, tx => d41AttentionInTransaction(tx, ctx))"); expect(source).not.toContain("await ensureBrandAttentionTables(conn)"); });
  it("new UUID does not participate in attention quota key", async () => { for (let i = 0; i < 12; i++) await d41AttentionInTransaction(state.conn, context()); await expect(d41AttentionInTransaction(state.conn, context())).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" }); });
  it("root replaces cart mount and removes unsafe legacy implementation", () => { expect(readFileSync(resolve(implementation, "d41-staged/server/routers.ts"), "utf8")).toContain("cart: mibanD41CartRouter"); expect(source).toContain("export const mibanCartRouter = mibanD41CartRouter"); expect(source).not.toContain("delete(mibanCartItems).where(eq(mibanCartItems.id, input.id))"); });
  it("error middleware is mounted before global 50mb parser and old duplicate route is removed", () => { const index = readFileSync(resolve(implementation, "d41-staged/server/_core/index.ts"), "utf8"); expect(index.indexOf("app.use(createD41ErrorLogRouter())")).toBeLessThan(index.indexOf('express.json({ limit: "50mb" })')); expect(index).not.toContain("app.post('/api/log-client-error'"); });
  it("cookie entry and schema exports are present without auth cookie weakening", () => { expect(patch).toContain('d41CookieOptions as getD41CartCookieOptions'); expect(patch).toContain('export { mibanD41CartSessions, mibanD41PublicBudgets }'); expect(patch).toContain('<D41CartClaim userId='); });
  it("explicit max output tokens are honored by original LLM helper patch", () => { const llm = readFileSync(resolve(implementation, "d41-staged/server/_core/llm.ts"), "utf8"); expect(llm).toContain("params.maxTokens ?? params.max_tokens"); expect(llm).toContain("Math.min(requestedMaxTokens, isDeepSeek ? 4096 : 32768)"); });
  it("all nine changed existing source mirrors parse, no whole-repo tsc/build", () => {
    const files = JSON.parse(readFileSync(resolve(implementation, "d41-patch-manifest.json"), "utf8")) as { path: string }[];
    expect(files).toHaveLength(9);
    for (const entry of files) {
      const code = readFileSync(resolve(implementation, "d41-staged", entry.path), "utf8");
      const result = ts.transpileModule(code, { fileName: entry.path, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
      expect(result.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error), entry.path).toEqual([]);
    }
  });
});

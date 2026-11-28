import { describe, expect, it, vi } from "vitest";
// Only the I/O boundary is blocked. Real procedure guards/services are never replaced.
const io = vi.hoisted(() => ({ calls: 0 }));
vi.mock("./db", () => ({
  getDbConnection: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  getDbTransactionConnection: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  getDb: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  getActiveZidingLoginBlock: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  setCurrentIsGuest: () => {},
}));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "d12-fiction-only", mainDatabaseUrl: "", databaseUrl: "", forgeApiUrl: "", forgeApiKey: "" } }));
import { router, publicProcedure } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { MIBAN_D12_CAPABILITIES, MIBAN_D12_TABLE_OWNERS, assertMibanD12Registration, assertMibanD12RootRegistration } from "./miban-architecture-d12-manifest";
import { readFileSync } from "node:fs";
import ts from "typescript";

async function entries() {
  const { createMibanD12ApplicationEntries } = await import("./miban-architecture-d12-entry");
  return createMibanD12ApplicationEntries();
}
function invoke(caller: unknown, path: string) {
  const [namespace, name] = path.split(".");
  return (caller as Record<string, Record<string, (input?: unknown) => Promise<unknown>>>)[namespace][name]();
}
describe("D12 thin application entry registration", () => {
  it("import and composition start no timer, database, DDL or external request", async () => {
    const timeout = vi.spyOn(globalThis, "setTimeout");
    const interval = vi.spyOn(globalThis, "setInterval");
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => { throw new Error("NETWORK_FAIL_CLOSED"); });
    const before = io.calls;
    try {
      await entries();
      expect(io.calls).toBe(before);
      expect(timeout).not.toHaveBeenCalled();
      expect(interval).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally { timeout.mockRestore(); interval.mockRestore(); fetch.mockRestore(); }
  });
  it("checks every actually mounted procedure and actual canonical authentication middleware", async () => {
    const mounts = await entries();
    expect(Object.keys(mounts)).toHaveLength(6);
    expect(MIBAN_D12_CAPABILITIES).toHaveLength(26);
    expect(() => assertMibanD12Registration(mounts, mibanProtectedProcedure._def.middlewares)).not.toThrow();
    expect(() => assertMibanD12RootRegistration(router(mounts), mounts)).not.toThrow();
  });
  it("rejects missing, unknown, wrong-kind and less-guarded registrations", async () => {
    const mounts = await entries();
    const deleted = { ...mounts } as Record<string, typeof mounts.mibanInventory>;
    delete deleted.mibanInventory;
    expect(() => assertMibanD12Registration(deleted, mibanProtectedProcedure._def.middlewares)).toThrow("undeclared");
    expect(() => assertMibanD12Registration({ ...mounts, accidental: mounts.mibanInventory }, mibanProtectedProcedure._def.middlewares)).toThrow("undeclared");
    const wrongKind = router({ ...mounts.mibanAftersaleItems._def.record, detail: mibanProtectedProcedure.mutation(() => ({})) });
    expect(() => assertMibanD12Registration({ ...mounts, mibanAftersaleItems: wrongKind }, mibanProtectedProcedure._def.middlewares)).toThrow("kind drift");
    const weak = router({ ...mounts.mibanAftersaleItems._def.record, detail: publicProcedure.query(() => ({})) });
    expect(() => assertMibanD12Registration({ ...mounts, mibanAftersaleItems: weak }, mibanProtectedProcedure._def.middlewares)).toThrow("guard drift");
  });
  it("rejects root replacement and duplicate mutation aliases rather than letting aliases bypass registration", async () => {
    const mounts = await entries();
    const root = router({ ...mounts, unsafeAlias: mounts.mibanInventory });
    expect(() => assertMibanD12RootRegistration(root, mounts)).toThrow("alias");
    const replaced = router({ ...mounts, mibanInventory: router({ ...mounts.mibanInventory._def.record, updateStock: publicProcedure.mutation(() => ({})) }) });
    expect(() => assertMibanD12RootRegistration(replaced, mounts)).toThrow("replaced");
  });
  it("declares exactly one owner per table and preserves the only physical stock quantity source", () => {
    const tables = MIBAN_D12_TABLE_OWNERS.flatMap(row => row.tables);
    expect(new Set(tables).size).toBe(tables.length);
    expect(MIBAN_D12_TABLE_OWNERS.find(row => row.tables.includes("miban_limited_sku_state"))?.owner).toBe("miban-inventory-safety");
    expect(MIBAN_D12_TABLE_OWNERS.find(row => row.tables.includes("miban_order_financial_evidence"))?.owner).toBe("miban-order-financial-evidence");
  });
  it("registration owns the actual scoped DDL tables, not a fictional parallel data model", () => {
    const schemas = ["aftersale-items", "order-financial-evidence", "settlement-statements", "legacy-reconciliation", "inventory", "settlement", "operations"];
    const declared = MIBAN_D12_TABLE_OWNERS.flatMap(row => row.tables).filter(table => !["miban_limited_sku_state", "miban_limited_stock_movements"].includes(table)).sort();
    const actual = schemas.flatMap(name => Array.from(readFileSync(new URL(`./miban-${name}-schema.ts`, import.meta.url), "utf8").matchAll(/CREATE TABLE IF NOT EXISTS\s+(miban_[a-z_]+)/g), match => match[1])).sort();
    expect(actual).toEqual(declared);
  });
  it("thin application files never import root, reopen transaction or start runtime tasks", () => {
    for (const name of ["entry", "manifest", "paid-orders"]) {
      const source = readFileSync(new URL(`./miban-architecture-d12-${name}.ts`, import.meta.url), "utf8");
      const ast = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true);
      const visit = (node: ts.Node): void => {
        if (ts.isImportDeclaration(node)) expect(["./routers", "./miban", "./db", "./_core/index"]).not.toContain((node.moduleSpecifier as ts.StringLiteral).text);
        if (ts.isCallExpression(node)) expect(node.expression.getText(ast)).not.toMatch(/^(setInterval|setTimeout|fetch)$|\.(beginTransaction|commit|rollback|release)$/);
        ts.forEachChild(node, visit);
      };
      visit(ast);
    }
  });
  it.each(MIBAN_D12_CAPABILITIES.map(c => c.path))("%s rejects missing personal identity before I/O", async path => {
    const root = router(await entries()); const before = io.calls;
    await expect(invoke(root.createCaller({ user: null } as never), path)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(io.calls).toBe(before);
  });
  it.each(MIBAN_D12_CAPABILITIES.map(c => c.path))("%s rejects impersonation before authentication database or input validation", async path => {
    const root = router(await entries()); const before = io.calls;
    await expect(invoke(root.createCaller({ user: { id: 1, role: "super_admin" }, realUser: { id: 2 }, isViewingAs: true } as never), path)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(io.calls).toBe(before);
  });
});

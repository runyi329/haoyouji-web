import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { createMibanD12ApplicationEntries } from "./miban-architecture-d12-entry";
import type { createMibanAftersaleItemsRouter } from "./miban-aftersale-items";
import type { mibanSettlementStatementsRouter } from "./miban-settlement-statements";
import type { createMibanLegacyReconciliationRouter } from "./miban-legacy-reconciliation";
import type { mibanInventoryRouter } from "./miban-inventory-router";
import type { createMibanOperationsHealthRouter } from "./miban-operations-health";
import type { createMibanSupplierAnalyticsRouter } from "./miban-supplier-analytics";

// Block only external I/O. All routers, services, metadata and guards are real.
const io = vi.hoisted(() => ({ calls: 0 }));
vi.mock("./db", () => ({
  getDbConnection: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  getDbTransactionConnection: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  getDb: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  getActiveZidingLoginBlock: () => { io.calls++; throw new Error("NETWORK_FAIL_CLOSED"); },
  setCurrentIsGuest: () => {},
}));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "d12-composition-test-only", mainDatabaseUrl: "", databaseUrl: "", forgeApiUrl: "", forgeApiKey: "" } }));

type Entries = ReturnType<typeof createMibanD12ApplicationEntries>;
type ConcreteEntries = Readonly<{
  mibanAftersaleItems: ReturnType<typeof createMibanAftersaleItemsRouter>;
  mibanSettlementStatements: typeof mibanSettlementStatementsRouter;
  mibanLegacyReconciliation: ReturnType<typeof createMibanLegacyReconciliationRouter>;
  mibanInventory: typeof mibanInventoryRouter;
  mibanOperationsHealth: ReturnType<typeof createMibanOperationsHealthRouter>;
  mibanSupplierAnalytics: ReturnType<typeof createMibanSupplierAnalyticsRouter>;
}>;

async function composition() {
  const [{ createMibanD12ApplicationEntries: create }, trpc, registration, manifest, identity] = await Promise.all([
    import("./miban-architecture-d12-entry"),
    import("./_core/trpc"),
    import("./_core/miban-root-entries"),
    import("./miban-architecture-d12-manifest"),
    import("./miban-execution-identity"),
  ]);
  return { entries: create(), ...trpc, ...registration, ...manifest, ...identity };
}

function invoke(caller: unknown, path: string) {
  const [namespace, name] = path.split(".");
  return (caller as Record<string, Record<string, () => Promise<unknown>>>)[namespace][name]();
}

describe("FIX-D12 actual approved composition", () => {
  it("imports and assembles the real independent factory with zero DB/DDL/request/timer work", async () => {
    const timeout = vi.spyOn(globalThis, "setTimeout");
    const interval = vi.spyOn(globalThis, "setInterval");
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => { throw new Error("NETWORK_FAIL_CLOSED"); });
    const before = io.calls;
    try {
      const { createMibanD12ApplicationEntries: create } = await import("./miban-architecture-d12-entry");
      const entries = create();
      expect(Object.isFrozen(entries)).toBe(true);
      expect(io.calls).toBe(before);
      expect(timeout).not.toHaveBeenCalled();
      expect(interval).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally { timeout.mockRestore(); interval.mockRestore(); fetch.mockRestore(); }
  });

  it("returns the exact six concrete router types, including their original inputs/outputs", async () => {
    expectTypeOf<Entries>().toEqualTypeOf<ConcreteEntries>();
    expectTypeOf<keyof Entries>().toEqualTypeOf<keyof ConcreteEntries>();
    const { entries } = await composition();
    expect(Object.keys(entries).sort()).toEqual([
      "mibanAftersaleItems", "mibanInventory", "mibanLegacyReconciliation",
      "mibanOperationsHealth", "mibanSettlementStatements", "mibanSupplierAnalytics",
    ]);
  });

  it("accepts all real approved extensions without changing canonical26", async () => {
    const { entries, router, assertMibanRootEntries, assertMibanRootRegistration, MIBAN_D12_CAPABILITIES, mibanProtectedProcedure } = await composition();
    expect(MIBAN_D12_CAPABILITIES).toHaveLength(26);
    expect(() => assertMibanRootEntries(entries)).not.toThrow();
    const root = router(entries);
    expect(() => assertMibanRootRegistration(root, entries)).not.toThrow();
    const paths = Object.keys(root._def.procedures);
    expect(paths.length).toBeGreaterThan(MIBAN_D12_CAPABILITIES.length);
    const strict = paths.filter(path => MIBAN_D12_CAPABILITIES.some(c => c.path === path));
    expect(strict.sort()).toEqual(MIBAN_D12_CAPABILITIES.map(c => c.path).sort());
    for (const namespace of Object.keys(entries) as (keyof Entries)[]) {
      for (const name of Object.keys(entries[namespace]._def.procedures)) {
        const procedure = entries[namespace]._def.procedures[name];
        expect(root._def.procedures[`${namespace}.${name}`]).toBe(procedure);
        const definition = procedure._def;
        expect("middlewares" in definition).toBe(true);
        if (!("middlewares" in definition) || !Array.isArray(definition.middlewares)) throw new Error("missing real metadata");
        const middlewares = definition.middlewares;
        mibanProtectedProcedure._def.middlewares.forEach((guard, index) => {
          expect(middlewares[index]).toBe(guard);
        });
      }
    }
    const source = readFileSync(`${process.cwd()}/server/miban-architecture-d12-entry.ts`, "utf8");
    expect(source).toContain('from "./_core/miban-root-entries"');
    expect(source).not.toMatch(/"miban[A-Za-z]+\.(?:requestResult|logistics|adminWorkCommand)"/);
  });

  it("keeps the identity and path of existing singleton APIs and each canonical mutation", async () => {
    const { entries, router, MIBAN_D12_CAPABILITIES } = await composition();
    const [{ mibanInventoryRouter: inventory }, { mibanSettlementStatementsRouter: statements }] = await Promise.all([
      import("./miban-inventory-router"), import("./miban-settlement-statements"),
    ]);
    expect(entries.mibanInventory).toBe(inventory);
    expect(entries.mibanSettlementStatements).toBe(statements);
    const root = router(entries);
    for (const capability of MIBAN_D12_CAPABILITIES) {
      const [namespace, name] = capability.path.split(".");
      const procedure = entries[namespace as keyof Entries]._def.procedures[name];
      expect(root._def.procedures[capability.path]).toBe(procedure);
      expect(procedure._def.type).toBe(capability.kind);
      if (capability.kind === "mutation") {
        expect(Object.keys(root._def.procedures).filter(path => root._def.procedures[path] === procedure)).toEqual([capability.path]);
      }
    }
  });

  it("rejects unapproved additions even when they have a real canonical guard", async () => {
    const { entries, router, mibanProtectedProcedure, assertMibanRootEntries, assertMibanRootRegistration } = await composition();
    const undeclared = {
      ...entries,
      mibanAftersaleItems: router({ ...entries.mibanAftersaleItems._def.record, notApproved: mibanProtectedProcedure.query(() => ({})) }),
    };
    expect(() => assertMibanRootEntries(undeclared)).toThrow("undeclared");
    expect(() => assertMibanRootRegistration(router(undeclared), undeclared)).toThrow("undeclared");
  });

  it("rejects missing and wrong-kind approved extensions", async () => {
    const { entries, router, mibanProtectedProcedure, assertMibanRootEntries } = await composition();
    const { logistics, ...withoutLogistics } = entries.mibanAftersaleItems._def.record;
    expect(logistics._def.type).toBe("query");
    expect(() => assertMibanRootEntries({ ...entries, mibanAftersaleItems: router(withoutLogistics) })).toThrow("missing approved extension");
    const wrongKind = router({ ...entries.mibanAftersaleItems._def.record, logistics: mibanProtectedProcedure.mutation(() => ({})) });
    expect(() => assertMibanRootEntries({ ...entries, mibanAftersaleItems: wrongKind })).toThrow("kind/guard drift");
  });

  it("rejects weaker guards on both canonical procedures and approved extensions", async () => {
    const { entries, router, publicProcedure, assertMibanRootEntries } = await composition();
    const weakOriginal = router({ ...entries.mibanAftersaleItems._def.record, detail: publicProcedure.query(() => ({})) });
    const weakExtension = router({ ...entries.mibanAftersaleItems._def.record, logistics: publicProcedure.query(() => ({})) });
    expect(() => assertMibanRootEntries({ ...entries, mibanAftersaleItems: weakOriginal })).toThrow("guard drift");
    expect(() => assertMibanRootEntries({ ...entries, mibanAftersaleItems: weakExtension })).toThrow("kind/guard drift");
  });

  it("the independent factory itself rejects missing real middleware metadata", async () => {
    const { entries } = await composition();
    const { createMibanD12ApplicationEntries: create } = await import("./miban-architecture-d12-entry");
    const definition = entries.mibanInventory._def.record.requestResult._def;
    const descriptor = Object.getOwnPropertyDescriptor(definition, "middlewares");
    if (!descriptor) throw new Error("real middleware metadata absent before test");
    try {
      Object.defineProperty(definition, "middlewares", { ...descriptor, value: undefined });
      expect(() => create()).toThrow("missing procedure middleware metadata mibanInventory.requestResult");
    } finally { Object.defineProperty(definition, "middlewares", descriptor); }
    expect(() => create()).not.toThrow();
  });

  it("rejects actual root replacement instead of trusting a path or matching kind", async () => {
    const { entries, router, mibanProtectedProcedure, assertMibanRootRegistration } = await composition();
    const replaced = router({
      ...entries,
      mibanAftersaleItems: router({ ...entries.mibanAftersaleItems._def.record, logistics: mibanProtectedProcedure.query(() => ({})) }),
    });
    expect(() => assertMibanRootRegistration(replaced, entries)).toThrow("replaced");
  });

  it("rejects duplicate mutation aliases for canonical and approved extension commands", async () => {
    const { entries, router, assertMibanRootRegistration } = await composition();
    const canonicalAlias = router({ ...entries, extraCommands: router({ update: entries.mibanInventory._def.record.updateStock }) });
    expect(() => assertMibanRootRegistration(canonicalAlias, entries)).toThrow("alias");
    const approvedAlias = router({ ...entries, extraCommands: router({ work: entries.mibanSettlementStatements._def.record.adminWorkCommand }) });
    expect(() => assertMibanRootRegistration(approvedAlias, entries)).toThrow("alias");
  });

  it("retains real anonymous and impersonation rejection before I/O for every mounted capability", async () => {
    const { entries, router } = await composition();
    const root = router(entries);
    const before = io.calls;
    for (const path of Object.keys(root._def.procedures)) {
      await expect(invoke(root.createCaller({ user: null } as never), path)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(invoke(root.createCaller({ user: { id: 1, role: "super_admin" }, realUser: { id: 2 }, isViewingAs: true } as never), path)).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(io.calls).toBe(before);
  });
});

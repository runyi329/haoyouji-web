import { mibanProtectedProcedure } from "../miban-execution-identity";
import { createMibanAftersaleItemsRouter } from "../miban-aftersale-items";
import { mibanSettlementStatementsRouter } from "../miban-settlement-statements";
import { createMibanLegacyReconciliationRouter } from "../miban-legacy-reconciliation";
import { mibanInventoryRouter } from "../miban-inventory-router";
import { createMibanOperationsHealthRouter } from "../miban-operations-health";
import { createMibanSupplierAnalyticsRouter } from "../miban-supplier-analytics";
import { applyMibanAftersaleInventoryBridgeInTransaction } from "../miban-platform-phase3-bridge";
import { readMibanAftersaleHealthInTransaction, readMibanInventoryHealthInTransaction } from "../miban-platform-phase3-health-providers";
import { readyD08Phase2 } from "../miban-architecture-d08-runtime";
import { assertMibanD12Registration, assertMibanD12RootRegistration, MIBAN_D12_CAPABILITIES, type MibanD12Router } from "../miban-architecture-d12-manifest";

/** Integration-owned additions to the original D12 six namespaces. No facts, DDL,
 * timer or alternate procedure builder. Each approved service owns its original guard. */
const additions: Readonly<Record<string, "query" | "mutation">> = Object.freeze({
  "mibanAftersaleItems.logistics": "query", // D31
  "mibanAftersaleItems.requestResult": "query", // D03
  "mibanInventory.requestResult": "query", // D03
  "mibanSettlementStatements.requestResult": "query", // D03
  "mibanSettlementStatements.adminWorklist": "query", // D25
  "mibanSettlementStatements.myWorklist": "query",
  "mibanSettlementStatements.adminWorkCommand": "mutation",
  "mibanSettlementStatements.myWorkCommand": "mutation",
});
function originalProjection(entries: Record<string, MibanD12Router>) {
  const projected: Record<string, MibanD12Router> = {};
  for (const [namespace, value] of Object.entries(entries)) {
    projected[namespace] = { _def: { procedures: Object.fromEntries(Object.entries(value._def.procedures)
      .filter(([name]) => !( `${namespace}.${name}` in additions))) } };
  }
  return projected;
}
export function assertMibanRootEntries(raw: unknown) {
  const entries = raw as Record<string, MibanD12Router>;
  if (!entries || typeof entries !== "object" || Object.values(entries).some(value => !value?._def?.procedures)) throw new Error("D12 integration: invalid runtime entries");
  const original = originalProjection(entries);
  // Retains the exact original set/kind/canonical authentication checks, no bypass.
  assertMibanD12Registration(original, mibanProtectedProcedure._def.middlewares);
  const actual = Object.entries(entries).flatMap(([namespace, value]) =>
    Object.entries(value._def.procedures).filter(([name]) => `${namespace}.${name}` in additions)
      .map(([name]) => `${namespace}.${name}`)).sort();
  if (JSON.stringify(actual) !== JSON.stringify(Object.keys(additions).sort())) throw new Error("D12 integration: missing approved extension");
  for (const [path, kind] of Object.entries(additions)) {
    const [namespace, name] = path.split(".");
    const procedure = entries[namespace]._def.procedures[name];
    if (procedure._def.type !== kind || !mibanProtectedProcedure._def.middlewares.every((guard, i) => procedure._def.middlewares[i] === guard))
      throw new Error(`D12 integration: extension kind/guard drift ${path}`);
  }
}
export function createMibanRootEntries() {
  const entries = {
    mibanAftersaleItems: createMibanAftersaleItemsRouter({
      inventory: applyMibanAftersaleInventoryBridgeInTransaction,
      prepare: () => readyD08Phase2(),
    }),
    mibanSettlementStatements: mibanSettlementStatementsRouter,
    mibanLegacyReconciliation: createMibanLegacyReconciliationRouter(),
    mibanInventory: mibanInventoryRouter,
    mibanOperationsHealth: createMibanOperationsHealthRouter({
      aftersaleReview: readMibanAftersaleHealthInTransaction,
      inventory: readMibanInventoryHealthInTransaction,
    }),
    mibanSupplierAnalytics: createMibanSupplierAnalyticsRouter(),
  };
  assertMibanRootEntries(entries);
  return Object.freeze(entries);
}
export function assertMibanRootRegistration(rawRoot: unknown, rawEntries: unknown) {
  const root = rawRoot as MibanD12Router, entries = rawEntries as Record<string, MibanD12Router>;
  if (!root?._def?.procedures) throw new Error("D12 integration: invalid runtime root");
  assertMibanRootEntries(entries);
  const original = originalProjection(entries);
  // Supply the original exact root projection, then independently check ALL approved
  // extensions and their mutation aliases on the real appRouter below.
  const namespaces = new Set(Object.keys(entries));
  const originalRoot = { _def: { procedures: Object.fromEntries(Object.entries(root._def.procedures)
    .filter(([path]) => !(path in additions))) } };
  assertMibanD12RootRegistration(originalRoot, original);
  const allowed = new Set([...MIBAN_D12_CAPABILITIES.map(c => c.path), ...Object.keys(additions)]);
  const canonicalMutations = new Map<unknown, string>();
  for (const [namespace, value] of Object.entries(entries)) {
    for (const [name, procedure] of Object.entries(value._def.procedures)) {
      const path = `${namespace}.${name}`;
      if (root._def.procedures[path] !== procedure) throw new Error(`D12 integration: actual root entry replaced ${path}`);
      if (procedure._def.type === "mutation") canonicalMutations.set(procedure, path);
    }
  }
  for (const [path, procedure] of Object.entries(root._def.procedures)) {
    if (namespaces.has(path.split(".")[0]) && !allowed.has(path)) throw new Error(`D12 integration: undeclared root entry ${path}`);
    const originalPath = canonicalMutations.get(procedure);
    if (originalPath && originalPath !== path) throw new Error(`D12 integration: duplicate mutation alias ${path}`);
  }
}

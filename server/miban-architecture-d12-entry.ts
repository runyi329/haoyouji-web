import { router } from "./_core/trpc";
import { assertMibanRootRegistration } from "./_core/miban-root-entries";
import { createMibanAftersaleItemsRouter } from "./miban-aftersale-items";
import { mibanSettlementStatementsRouter } from "./miban-settlement-statements";
import { createMibanLegacyReconciliationRouter } from "./miban-legacy-reconciliation";
import { mibanInventoryRouter } from "./miban-inventory-router";
import { createMibanOperationsHealthRouter } from "./miban-operations-health";
import { createMibanSupplierAnalyticsRouter } from "./miban-supplier-analytics";
import { applyMibanAftersaleInventoryBridgeInTransaction } from "./miban-platform-phase3-bridge";
import { readMibanAftersaleHealthInTransaction, readMibanInventoryHealthInTransaction } from "./miban-platform-phase3-health-providers";
import { ensureMibanPlatformPhase2Infrastructure } from "./miban-platform-phase2-hooks";
import { type MibanD12Router } from "./miban-architecture-d12-manifest";

type MibanD12InspectableRouter = {
  readonly _def: {
    readonly procedures: Record<string, { readonly _def: { readonly type: string } }>;
  };
};

/** tRPC retains middleware metadata at runtime but omits it from Procedure's
 * public type. Inspect the real definitions rather than asserting or copying
 * guards, so registration still compares the actual middleware identities. */
function assertMibanD12MiddlewareMetadata(
  mounts: Record<string, MibanD12InspectableRouter>,
): asserts mounts is Record<string, MibanD12Router> {
  for (const namespace of Object.keys(mounts)) {
    const procedures = mounts[namespace]._def.procedures;
    for (const name of Object.keys(procedures)) {
      const definition = procedures[name]._def;
      if (!("middlewares" in definition) || !Array.isArray(definition.middlewares)) {
        throw new Error(`D12: missing procedure middleware metadata ${namespace}.${name}`);
      }
    }
  }
}

/** Thin composition only. No DB/DDL/requests/timers execute during import or assembly.
 * No alternate procedure builders or permission cache: real services retain their
 * current actor/member/resource lock checks BEFORE idempotent replay.
 * The inventory bridge gets the original aftersale executor; never split a transaction.
 * Reuse the integration-owned approval set; the canonical 26 manifest stays exact.
 */
export function createMibanD12ApplicationEntries() {
  const entries = {
    mibanAftersaleItems: createMibanAftersaleItemsRouter({
      inventory: applyMibanAftersaleInventoryBridgeInTransaction,
      prepare: () => ensureMibanPlatformPhase2Infrastructure(),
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
  // Keep the concrete router return types intact; this alias is the same object.
  const registration: Record<string, MibanD12InspectableRouter> = entries;
  assertMibanD12MiddlewareMetadata(registration);
  // Validate real flattened identities as well as guards/approved extensions. This
  // catches mutation aliases too, without copying the root's approval metadata.
  assertMibanRootRegistration(router(entries), registration);
  return Object.freeze(entries);
}

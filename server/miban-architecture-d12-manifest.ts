/** Server-owned registration metadata, not a second permission or business data source.
 * Authorization stays in mibanProtectedProcedure + the existing locked services.
 * D43 may call assertMibanD12RootRegistration after importing a side-effect-free root.
 */
export type MibanD12Procedure = {
  readonly _def: { readonly type: string; readonly middlewares: readonly unknown[] };
};
export type MibanD12Router = {
  readonly _def: { readonly procedures: Record<string, MibanD12Procedure> };
};
type Capability = {
  readonly path: string;
  readonly kind: "query" | "mutation";
  readonly scope: string;
  readonly command: string;
};
const capability = (path: string, kind: Capability["kind"], scope: string): Capability =>
  Object.freeze({ path, kind, scope, command: path });
export const MIBAN_D12_CAPABILITIES: readonly Capability[] = Object.freeze([
  capability("mibanAftersaleItems.detail", "query", "current_buyer_or_supplier_or_platform"),
  capability("mibanAftersaleItems.submit", "mutation", "current_buyer"),
  capability("mibanAftersaleItems.command", "mutation", "current_action_scope_and_locked_case"),
  ...["adminPreview", "adminList", "adminDetail", "adminExport"].map(name => capability(`mibanSettlementStatements.${name}`, "query", "current_platform")),
  ...["myList", "myDetail", "myExport"].map(name => capability(`mibanSettlementStatements.${name}`, "query", "current_supplier")),
  ...["adminGenerate", "adminCommand", "adminRevise"].map(name => capability(`mibanSettlementStatements.${name}`, "mutation", "current_platform_and_locked_statement")),
  capability("mibanSettlementStatements.myCommand", "mutation", "current_supplier_and_locked_statement"),
  ...["adminList", "adminDetail"].map(name => capability(`mibanLegacyReconciliation.${name}`, "query", "current_platform_no_guest")),
  ...["adminRegisterEvidence", "adminReviewEvidence"].map(name => capability(`mibanLegacyReconciliation.${name}`, "mutation", "current_platform_no_guest_and_locked_order")),
  ...["catalog", "permissions", "audits"].map(name => capability(`mibanInventory.${name}`, "query", "current_supplier_or_platform")),
  capability("mibanInventory.adminSavePermissions", "mutation", "current_platform_and_locked_supplier"),
  ...["updateStock", "saveLowStockRule"].map(name => capability(`mibanInventory.${name}`, "mutation", "current_inventory_grant_and_locked_product")),
  capability("mibanOperationsHealth.adminHealth", "query", "current_platform_read_only"),
  capability("mibanSupplierAnalytics.summary", "query", "current_supplier_or_platform_read_only"),
]);
export const MIBAN_D12_ROOT_NAMESPACES = Object.freeze(Array.from(new Set(MIBAN_D12_CAPABILITIES.map(c => c.path.split(".")[0]))));

/** Concrete physical table ownership, never duplicates stock/financial facts.
 * Shared writes must use the owner's existing InTransaction export on the caller executor.
 * These six modules and the extracted paid-order composition are the bounded D12 scope.
 */
export const MIBAN_D12_TABLE_OWNERS = Object.freeze([
  { owner: "miban-aftersale-items", tables: ["miban_aftersale_item_cases", "miban_aftersale_item_events", "miban_aftersale_item_refund_executions"] },
  { owner: "miban-order-financial-evidence", tables: ["miban_order_financial_evidence"] },
  { owner: "miban-settlement-statements", tables: ["miban_settlement_statements", "miban_settlement_statement_revisions", "miban_settlement_statement_orders", "miban_settlement_statement_events"] },
  { owner: "miban-legacy-reconciliation", tables: ["miban_legacy_reconciliation_cases", "miban_legacy_reconciliation_evidence", "miban_legacy_reconciliation_audits", "miban_legacy_reconciliation_claims"] },
  { owner: "miban-inventory", tables: ["miban_inventory_permissions", "miban_inventory_versions", "miban_inventory_rules", "miban_inventory_requests", "miban_inventory_audits", "miban_inventory_aftersale_movements"] },
  { owner: "miban-inventory-safety", tables: ["miban_limited_sku_state", "miban_limited_stock_movements"] },
  { owner: "miban-settlement", tables: ["miban_settlement_rules", "miban_settlement_ledgers", "miban_settlement_events"] },
  { owner: "miban-operations", tables: ["miban_operation_tasks", "miban_operation_outbox", "miban_operation_inbox", "miban_operation_state", "miban_operation_requests", "miban_operation_audits", "miban_operation_rules", "miban_operation_cursor", "miban_operation_refund_failures"] },
].map(item => Object.freeze({ owner: item.owner, tables: Object.freeze(item.tables) })));
export const MIBAN_D12_DEPENDENCY_RULES = Object.freeze({
  applicationEntry: "miban-architecture-d12-entry",
  paidApplication: "miban-architecture-d12-paid-orders",
  servicesImportRoot: false,
  importStartsTasks: false,
  transactionOwner: "existing_caller",
  ddl: "existing_authorized_preflight_outside_business_transaction",
  readCreatesTables: false,
  money: "existing_native_asset_bigint_18",
});

export function assertMibanD12Registration(
  mounts: Record<string, MibanD12Router>, protectedMiddlewares: readonly unknown[],
): void {
  if (!protectedMiddlewares.length) throw new Error("D12: missing canonical identity middleware");
  const expected = MIBAN_D12_CAPABILITIES.map(c => c.path).sort();
  const actual = Object.keys(mounts).flatMap(namespace => Object.keys(mounts[namespace]._def.procedures).map(name => `${namespace}.${name}`)).sort();
  if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error("D12: undeclared, missing or duplicate namespace/procedure");
  const commands = new Map<string, MibanD12Procedure>();
  for (const c of MIBAN_D12_CAPABILITIES) {
    const [namespace, name] = c.path.split(".");
    const procedure = mounts[namespace]._def.procedures[name];
    if (procedure._def.type !== c.kind) throw new Error(`D12: procedure kind drift ${c.path}`);
    if (!protectedMiddlewares.every((guard, index) => procedure._def.middlewares[index] === guard)) {
      throw new Error(`D12: canonical identity/authentication guard drift ${c.path}`);
    }
    const prior = commands.get(c.command);
    if (prior && prior !== procedure) throw new Error(`D12: same command has different entry ${c.command}`);
    commands.set(c.command, procedure);
  }
}

/** No root import here: the explicit root caller supplies its actual router.
 * Canonical mutations cannot be mounted again under an undeclared/less guarded alias.
 */
export function assertMibanD12RootRegistration(
  root: MibanD12Router, mounts: Record<string, MibanD12Router>,
): void {
  const canonical = new Map<MibanD12Procedure, string>();
  for (const c of MIBAN_D12_CAPABILITIES) {
    const [namespace, name] = c.path.split(".");
    const procedure = mounts[namespace]._def.procedures[name];
    if (root._def.procedures[c.path] !== procedure) throw new Error(`D12: root entry replaced or missing ${c.path}`);
    if (c.kind === "mutation") canonical.set(procedure, c.path);
  }
  for (const path of Object.keys(root._def.procedures)) {
    const procedure = root._def.procedures[path];
    const declared = canonical.get(procedure);
    if (declared && declared !== path) throw new Error(`D12: undeclared command alias ${path}`);
    const namespace = path.split(".")[0];
    if (MIBAN_D12_ROOT_NAMESPACES.includes(namespace) && !MIBAN_D12_CAPABILITIES.some(c => c.path === path)) {
      throw new Error(`D12: undeclared root procedure ${path}`);
    }
  }
}

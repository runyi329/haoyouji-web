import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { TRPCError } from "@trpc/server";
import ts from "typescript";
import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { assertMibanD14LegacyCommissionOnly } from "./miban-architecture-d14-legacy-stock";
import { d07RecheckActorSession } from "./miban-architecture-d07-sessions";

/**
 * Offline orchestration regression, NOT the retired standalone checkout fixture.
 * Execute unmodified AST-extracted production mutation/schema/admin middleware,
 * connection helpers, current-role guards and the real commission patch helper.
 * Only infrastructure/catalog/SQL are isolated; unknown SQL/dependencies fail shut.
 *
 * Scope: middleware preflight -> D14 -> preparation -> work transaction -> current
 * role -> locked product re-resolution -> patch -> commit/rollback -> finally.
 * The original protectedProcedure/request authentication, D07 bound sessions,
 * D16/D19 positive stock/listing workflows, MySQL lock scheduling and real DDL are
 * NOT simulated/proved here. The existing D14/D16/D19/inventory suites cover them.
 * In particular D14 is NEVER stubbed open to reach the now-inaccessible stock or
 * version branch: runtime tests assert zero bumps, plus a separate AST/predicate
 * regression pins that retained branch without pretending it is reachable.
 */
function sourceFile(file: string) {
  return ts.createSourceFile(file, readFileSync(new URL(file, import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
}
const root = sourceFile("./miban.ts");
const identity = sourceFile("./miban-execution-identity.ts");
const currentRole = sourceFile("./miban-root-admin-current-role.ts");
const inventory = sourceFile("./miban-inventory-safety.ts");

function declaration(file: ts.SourceFile, name: string): ts.FunctionDeclaration | ts.Expression {
  const matches: Array<ts.FunctionDeclaration | ts.Expression> = [];
  for (const node of file.statements) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) matches.push(node);
    if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        if (d.name.getText(file) === name && d.initializer) matches.push(d.initializer);
      }
    }
  }
  assert.equal(matches.length, 1, `expected one production declaration: ${name}`);
  return matches[0];
}
function evaluate<T>(file: ts.SourceFile, node: ts.FunctionDeclaration | ts.Expression, deps: Record<string, unknown>): T {
  // Strip only the export modifier; do not rewrite guards, branches or SQL.
  const text = node.getText(file).replace(/^export\s+/, "");
  const expression = ts.isFunctionDeclaration(node)
    ? `${text}\nconst extracted = ${node.name!.text};`
    : `const extracted = (${text});`;
  const compiled = ts.transpileModule(expression, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    reportDiagnostics: true,
  });
  assert.equal(compiled.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error).length ?? 0, 0);
  return runInNewContext(`${compiled.outputText}\nextracted;`, { ...deps }, {
    timeout: 1000, contextCodeGeneration: { strings: false, wasm: false },
  }) as T;
}
const routerNode = root.statements.find(n => ts.isVariableStatement(n) &&
  n.declarationList.declarations.some(d => d.name.getText(root) === "mibanLimitedProductRouter"));
assert.ok(routerNode, "production limited router must exist");
const properties: ts.PropertyAssignment[] = [];
function visit(node: ts.Node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(root) === "adminUpdateSkuState") properties.push(node);
  ts.forEachChild(node, visit);
}
visit(routerNode);
assert.equal(properties.length, 1);
const route = properties[0].initializer;
assert.ok(ts.isCallExpression(route) && ts.isPropertyAccessExpression(route.expression));
assert.equal(route.expression.name.text, "mutation");
assert.equal(route.arguments.length, 1);
const handlerNode = route.arguments[0];
assert.ok(ts.isArrowFunction(handlerNode) && ts.isBlock(handlerNode.body));
const middlewareExpression = declaration(root, "mibanAdminProcedure");
assert.ok(ts.isCallExpression(middlewareExpression));
assert.ok(ts.isPropertyAccessExpression(middlewareExpression.expression));
assert.equal(middlewareExpression.expression.expression.getText(root), "protectedProcedure");
assert.equal(middlewareExpression.expression.name.text, "use");
assert.equal(middlewareExpression.arguments.length, 1);
const middlewareNode = middlewareExpression.arguments[0];
assert.ok(ts.isArrowFunction(middlewareNode));

type Patch = {
  productKey: string; skuId: string; commissionEnabled?: boolean;
  stockQty?: number; expectedStockQty?: number; isActive?: boolean; note?: string;
};
type Result = { success: boolean; isActive: boolean; stockQty: number; commissionEnabled: boolean };
type Context = { user: { id: number; role: string } };
type Handler = (args: { input: Patch; ctx: Context }) => Promise<Result>;
type Middleware = (args: { ctx: Context; next: (args: { ctx: Context }) => Promise<Result> }) => Promise<Result>;
const PRODUCT = "offline-product", SKU = "offline-sku", ACTOR = 42;
const product = { key: PRODUCT, skus: [{ id: SKU }] };
const basePatch = { productKey: PRODUCT, skuId: SKU, commissionEnabled: true };
const initial = () => ({ is_active: 1, stock_qty: 8, commission_enabled: 0, updated_by: 9 });
type State = ReturnType<typeof initial>;
const roleSql = "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE";
const seedSql = "INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty, commission_enabled, updated_by) VALUES (?, ?, 0, 0, 0, ?)";
const lockSql = "SELECT is_active, stock_qty, commission_enabled FROM miban_limited_sku_state WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE";
const updateSql = "UPDATE miban_limited_sku_state SET commission_enabled = ?, updated_by = ? WHERE product_key = ? AND sku_id = ? AND stock_qty = ?";
type Fault = "preflight:begin" | "preflight:role" | "preflight:commit" | "work:begin" | "work:role" | "product:locked" | "helper:before" | "helper:after" | "sql:seed" | "sql:sku-lock" | "sql:commission" | "work:commit";
type Options = {
  role?: string | null; workRole?: string | null; fault?: Fault;
  missing?: "product" | "sku" | "locked-product" | "locked-sku";
  rollbackFails?: boolean; releaseFails?: boolean; workUnavailable?: boolean;
};

function fixture(options: Options = {}) {
  const trace: string[] = [];
  let committed: State | undefined = initial();
  const failure = new Error("isolated orchestration failure");
  let helperCompleted = false;
  function step(event: string) {
    trace.push(event);
    if (options.fault === event) throw failure;
  }
  function connection(name: "preflight" | "work") {
    let staged: State | undefined;
    let active = false;
    let roleChecked = false;
    let productLocked = false;
    let released = 0;
    const sqls: string[] = [];
    const conn = {
      get active() { return active; }, get roleChecked() { return roleChecked; },
      get productLocked() { return productLocked; }, get released() { return released; }, sqls,
      get staged() { return staged; },
      markRole() { roleChecked = true; }, markProduct() { productLocked = true; },
      async beginTransaction() {
        assert.equal(active, false); assert.equal(released, 0);
        step(`${name}:begin`); active = true; staged = committed ? { ...committed } : undefined;
      },
      async execute(raw: string, values: unknown[] = []) {
        assert.ok(active, "every SQL call must borrow the begun physical transaction");
        assert.equal(released, 0);
        const sql = raw.replace(/\s+/g, " ").trim(); sqls.push(sql);
        const params = Array.from(values);
        if (sql === roleSql) {
          step(`${name}:role`); assert.deepEqual(params, [ACTOR]);
          const role = name === "work" && "workRole" in options ? options.workRole : ("role" in options ? options.role : "super_admin");
          return [role === null ? [] : [{ id: ACTOR, role }], []];
        }
        assert.equal(name, "work"); assert.ok(roleChecked, "write/read must follow the real current-role guard");
        assert.ok(productLocked, "stock SQL must follow locked product re-resolution");
        if (sql === seedSql) {
          step("sql:seed"); assert.deepEqual(params, [PRODUCT, SKU, ACTOR]);
          staged ??= { is_active: 0, stock_qty: 0, commission_enabled: 0, updated_by: ACTOR };
          return [{ affectedRows: 1 }, []];
        }
        if (sql === lockSql) {
          step("sql:sku-lock"); assert.deepEqual(params, [PRODUCT, SKU]);
          return [staged ? [{ ...staged }] : [], []];
        }
        if (sql === updateSql) {
          step("sql:commission");
          assert.deepEqual(params.slice(1), [ACTOR, PRODUCT, SKU, staged!.stock_qty]);
          assert.ok(params[0] === 0 || params[0] === 1);
          staged!.commission_enabled = Number(params[0]); staged!.updated_by = ACTOR;
          return [{ affectedRows: 1 }, []];
        }
        throw new Error(`Unexpected SQL/DDL: ${sql}`);
      },
      async commit() {
        assert.ok(active);
        if (name === "work") assert.ok(helperCompleted, "commit must await helper completion");
        step(`${name}:commit`);
        if (name === "work") committed = staged ? { ...staged } : undefined;
        active = false;
      },
      async rollback() {
        trace.push(`${name}:rollback`); active = false; staged = undefined;
        if (options.rollbackFails) throw new Error("isolated rollback failure");
      },
      release() {
        assert.equal(active, false); assert.equal(released, 0);
        trace.push(`${name}:release`); released++;
        if (options.releaseFails) throw new Error("isolated release failure");
      },
    };
    return conn;
  }
  const preflight = connection("preflight"), work = connection("work");
  let gets = 0;
  const getDbTransactionConnection = vi.fn(async () => {
    gets++;
    trace.push(gets === 1 ? "preflight:get" : "work:get");
    assert.ok(gets <= 2, "no helper-owned nested transaction/connection");
    if (gets === 1) return preflight;
    assert.equal(preflight.released, 1, "preflight lock must be released before work acquisition");
    return options.workUnavailable ? null : work;
  });
  const close = vi.fn(evaluate<(conn: object) => Promise<void>>(root, declaration(root, "closeLimitedStockTransactionConnection"), {}));
  const readyManagement = vi.fn(async () => {
    assert.equal(preflight.released, 1, "preflight must finish before preparation/DDL");
    assert.equal(work.active, false); step("ddl:management");
    return { end: async () => { trace.push("ddl:close"); } };
  });
  const readyInventory = vi.fn(async () => { assert.equal(work.active, false); step("ddl:inventory"); });
  const getWork = evaluate<() => Promise<typeof work>>(root, declaration(root, "getLimitedStockTransactionConnection"), {
    readyD08LimitedProductManagementTables: readyManagement, readyD08Inventory: readyInventory,
    getDbTransactionConnection, TRPCError,
  });
  const readActor = evaluate<(tx: typeof work, actor: { id: number }) => Promise<{ id: number; role: string }>>(
    identity, declaration(identity, "readCurrentMibanActor"), { TRPCError, d07RecheckActorSession },
  );
  const realCurrentRole = evaluate<(tx: typeof work, id: number) => Promise<void>>(
    currentRole, declaration(currentRole, "assertMibanRootAdminCurrentRole"), { TRPCError, readCurrentMibanActor: readActor },
  );
  const assertRole = vi.fn(async (tx: typeof work, actor: number) => {
    assert.ok(tx === preflight || tx === work); assert.equal(actor, ACTOR);
    await realCurrentRole(tx, actor); tx.markRole();
  });
  const guard = vi.fn((patch: Patch) => { step("d14"); assertMibanD14LegacyCommissionOnly(patch); });
  const getProduct = vi.fn(async (key: string, tx?: typeof work, locked?: boolean) => {
    assert.equal(key, PRODUCT);
    if (tx) {
      assert.equal(tx, work); assert.equal(locked, true); assert.ok(tx.active && tx.roleChecked);
      step("product:locked"); tx.markProduct();
      if (options.missing === "locked-product") return null;
      return options.missing === "locked-sku" ? { key: PRODUCT, skus: [] } : product;
    }
    assert.equal(locked, undefined); step("product:preflight");
    if (options.missing === "product") return null;
    return options.missing === "sku" ? { key: PRODUCT, skus: [] } : product;
  });
  // Commission-only must never enter D16/D19 positive stock/listing gates. Fail,
  // rather than granting fake readiness, if production starts calling them here.
  const forbiddenStockGate = vi.fn(() => { throw new Error("stock/listing evidence is outside this commission-only fixture"); });
  const realPatch = evaluate<(tx: typeof work, input: Patch, id: number) => Promise<Result>>(
    inventory, declaration(inventory, "updateMibanLimitedSkuStateInTransaction"), {
      TRPCError,
      rowsOf: evaluate(inventory, declaration(inventory, "rowsOf"), {}),
      stockValue: evaluate(inventory, declaration(inventory, "stockValue"), {}),
      conflict: evaluate(inventory, declaration(inventory, "conflict"), { TRPCError }),
      assertD19PhysicalQuotaLinesInTransaction: forbiddenStockGate,
      assertD19PhysicalQuotaStock: forbiddenStockGate,
      assertMibanD16UnlimitedWriteInTransaction: forbiddenStockGate,
      assertMibanD16ReadyInTransaction: forbiddenStockGate,
      invalidateMibanD16CountInTransaction: forbiddenStockGate,
    },
  );
  let helperResult: Result | undefined;
  const patchHelper = vi.fn(async (tx: typeof work, patch: Patch, actor: number) => {
    assert.equal(tx, work); assert.ok(tx.active && tx.roleChecked && tx.productLocked);
    assert.equal(actor, ACTOR); step("helper:before");
    helperResult = await realPatch(tx, patch, actor);
    step("helper:after"); helperCompleted = true; return helperResult;
  });
  const bump = vi.fn(() => { throw new Error("D14 stock restriction must not be bypassed to execute version bump"); });
  const deps = {
    TRPCError, assertMibanD14LegacyCommissionOnly: guard,
    getResolvedMibanLimitedProduct: getProduct,
    getMibanLimitedProductSku: (p: typeof product, id: string) => p.skus.find(sku => sku.id === id) ?? null,
    getLimitedStockTransactionConnection: getWork, closeLimitedStockTransactionConnection: close,
    assertMibanRootAdminCurrentRole: assertRole, updateMibanLimitedSkuStateInTransaction: patchHelper,
    bumpMibanStockVersionInTransaction: bump,
  };
  const middleware = evaluate<Middleware>(root, middlewareNode, { ...deps, getDbTransactionConnection });
  let capturedSchema: z.ZodTypeAny | undefined;
  // Builder capture is not authentication: execute actual admin middleware below.
  // No claim about the upstream protectedProcedure is made by this VM harness.
  const handler = evaluate<Handler>(root, route, {
    ...deps, z,
    mibanAdminProcedure: { input(schema: z.ZodTypeAny) {
      capturedSchema = schema;
      return { mutation: (fn: Handler) => fn };
    } },
  });
  assert.ok(capturedSchema);
  const invoke = (extra: Partial<Patch> = {}, ctx: Context = { user: { id: ACTOR, role: "super_admin" } }) =>
    middleware({ ctx, next: async ({ ctx: checked }) => handler({ input: capturedSchema!.parse({ ...basePatch, ...extra }), ctx: checked }) });
  return {
    invoke, trace, preflight, work, failure, guard, patchHelper, bump, close,
    getProduct, getDbTransactionConnection, readyManagement, readyInventory, forbiddenStockGate,
    get state() { return committed; }, get helperResult() { return helperResult; },
    removeState() { committed = undefined; }, schema: capturedSchema,
  };
}

describe("adminUpdateSkuState actual VM route: D14/current-role/transaction orchestration", () => {
  it.each([
    { stockQty: 9, expectedStockQty: 8 },
    { stockQty: -1, expectedStockQty: 8 },
    { stockQty: 8, expectedStockQty: 8 },
    { isActive: false }, { isActive: true },
    { isActive: true, stockQty: 9, expectedStockQty: 8, commissionEnabled: false },
  ])("real D14 rejects legacy or mixed input before catalog, DDL, work and versions: %j", async input => {
    const f = fixture();
    await expect(f.invoke(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.trace).toEqual(["preflight:get", "preflight:begin", "preflight:role", "preflight:commit", "preflight:release", "d14"]);
    expect(f.getProduct).not.toHaveBeenCalled(); expect(f.readyManagement).not.toHaveBeenCalled();
    expect(f.readyInventory).not.toHaveBeenCalled(); expect(f.getDbTransactionConnection).toHaveBeenCalledTimes(1);
    expect(f.patchHelper).not.toHaveBeenCalled(); expect(f.bump).not.toHaveBeenCalled();
    expect(f.state).toEqual(initial()); expect(f.work.released).toBe(0);
  });

  it.each([true, false])("commission=%s executes real patch on work transaction, not preflight; never changes stock/listing/version", async enabled => {
    const f = fixture(); const result = await f.invoke({ commissionEnabled: enabled, note: "  audit note  " });
    expect(result).toBe(f.helperResult);
    expect(result).toEqual({ success: true, isActive: true, stockQty: 8, commissionEnabled: enabled });
    expect(f.state).toEqual({ ...initial(), commission_enabled: enabled ? 1 : 0, updated_by: ACTOR });
    expect(f.trace).toEqual([
      "preflight:get", "preflight:begin", "preflight:role", "preflight:commit", "preflight:release",
      "d14", "product:preflight", "ddl:management", "ddl:close", "ddl:inventory", "work:get",
      "work:begin", "work:role", "product:locked", "helper:before", "sql:seed", "sql:sku-lock",
      "sql:commission", "helper:after", "work:commit", "work:release",
    ]);
    expect(f.patchHelper).toHaveBeenCalledTimes(1);
    expect(f.patchHelper).toHaveBeenCalledWith(f.work, { ...basePatch, commissionEnabled: enabled, note: "audit note" }, ACTOR);
    expect(f.getProduct).toHaveBeenNthCalledWith(1, PRODUCT);
    expect(f.getProduct).toHaveBeenNthCalledWith(2, PRODUCT, f.work, true);
    expect(f.bump).not.toHaveBeenCalled(); expect(f.forbiddenStockGate).not.toHaveBeenCalled();
    expect(f.close.mock.calls.map(args => args[0])).toEqual([f.preflight, f.work]);
    expect(f.work.released).toBe(1);
  });

  it("missing state remains inactive/zero on commission seed, never defaults to on-sale/unlimited", async () => {
    const f = fixture(); f.removeState();
    expect(await f.invoke()).toEqual({ success: true, isActive: false, stockQty: 0, commissionEnabled: true });
    expect(f.state).toEqual({ is_active: 0, stock_qty: 0, commission_enabled: 1, updated_by: ACTOR });
    expect(f.bump).not.toHaveBeenCalled();
  });

  it.each(["product", "sku"] as const)("missing preflight %s rejects before preparation/work", async missing => {
    const f = fixture({ missing }); await expect(f.invoke()).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(f.readyManagement).not.toHaveBeenCalled(); expect(f.patchHelper).not.toHaveBeenCalled();
    expect(f.trace.slice(-2)).toEqual(["d14", "product:preflight"]); expect(f.state).toEqual(initial());
  });
  it.each(["locked-product", "locked-sku"] as const)("removed dynamic %s is rechecked under product lock then rolled back", async missing => {
    const f = fixture({ missing }); await expect(f.invoke()).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(f.patchHelper).not.toHaveBeenCalled(); expect(f.work.sqls).toEqual([roleSql]);
    expect(f.trace.slice(-3)).toEqual(["product:locked", "work:rollback", "work:release"]);
    expect(f.state).toEqual(initial()); expect(f.bump).not.toHaveBeenCalled();
  });

  it("ctx non-admin is rejected by actual admin middleware before any factory", async () => {
    const f = fixture();
    await expect(f.invoke({}, { user: { id: ACTOR, role: "supplier" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace).toEqual([]); expect(f.guard).not.toHaveBeenCalled();
  });
  it.each(["supplier", null])("stale ctx admin with current preflight role=%s is not authorized", async role => {
    const f = fixture({ role }); await expect(f.invoke()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace).toEqual(["preflight:get", "preflight:begin", "preflight:role", "preflight:rollback", "preflight:release"]);
    expect(f.guard).not.toHaveBeenCalled(); expect(f.readyManagement).not.toHaveBeenCalled();
  });
  it.each(["supplier", null])("preflight-to-work revocation (%s) denies on same work executor before product/write", async workRole => {
    const f = fixture({ workRole }); await expect(f.invoke()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.work.sqls).toEqual([roleSql]); expect(f.patchHelper).not.toHaveBeenCalled();
    expect(f.trace).not.toContain("product:locked"); expect(f.trace.slice(-2)).toEqual(["work:rollback", "work:release"]);
    expect(f.state).toEqual(initial()); expect(f.bump).not.toHaveBeenCalled();
  });

  it.each([
    "preflight:begin", "preflight:role", "preflight:commit", "work:begin", "work:role",
    "product:locked", "helper:before", "sql:seed", "sql:sku-lock", "sql:commission", "helper:after", "work:commit",
  ] as const)("%s failure retains original error, rolls back and finally releases without publishing", async fault => {
    const f = fixture({ fault }); await expect(f.invoke()).rejects.toBe(f.failure);
    const conn = fault.startsWith("preflight:") ? f.preflight : f.work;
    const name = fault.startsWith("preflight:") ? "preflight" : "work";
    expect(f.trace.slice(-2)).toEqual([`${name}:rollback`, `${name}:release`]);
    expect(conn.released).toBe(1); expect(conn.active).toBe(false); expect(f.state).toEqual(initial());
    expect(f.bump).not.toHaveBeenCalled();
    if (name === "preflight") expect(f.readyManagement).not.toHaveBeenCalled();
    if (fault === "helper:after") {
      expect(f.work.sqls).toContain(updateSql); expect(f.trace).not.toContain("work:commit");
    }
  });
  it("rollback/release faults cannot replace original helper error or skip finally cleanup", async () => {
    const f = fixture({ fault: "helper:after", rollbackFails: true, releaseFails: true });
    await expect(f.invoke()).rejects.toBe(f.failure);
    expect(f.trace.slice(-2)).toEqual(["work:rollback", "work:release"]);
    expect(f.work.released).toBe(1); expect(f.state).toEqual(initial());
    expect(f.close).toHaveBeenCalledTimes(2);
  });
  it("unavailable work connection does not begin/rollback/close a nonexistent transaction", async () => {
    const f = fixture({ workUnavailable: true });
    await expect(f.invoke()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(f.trace.at(-1)).toBe("work:get"); expect(f.close).toHaveBeenCalledTimes(1);
    expect(f.patchHelper).not.toHaveBeenCalled(); expect(f.work.released).toBe(0);
  });
  it("empty patch is rejected by actual helper inside transaction, not silently committed", async () => {
    const f = fixture(); await expect(f.invoke({ commissionEnabled: undefined })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(f.work.sqls).toEqual([roleSql]); expect(f.trace.slice(-2)).toEqual(["work:rollback", "work:release"]);
    expect(f.state).toEqual(initial()); expect(f.bump).not.toHaveBeenCalled();
  });
  it("actual input schema retains strict fields, integer bounds and mandatory stock snapshot", () => {
    const f = fixture();
    for (const extra of [
      { stockQty: 9 }, { stockQty: 1.5, expectedStockQty: 8 }, { stockQty: -2, expectedStockQty: 8 },
      { stockQty: 1_000_001, expectedStockQty: 8 }, { expectedStockQty: -2 },
      { expectedStockQty: 2147483648 }, { actorId: 99 }, { role: "super_admin" },
    ]) expect(f.schema.safeParse({ ...basePatch, ...extra }).success).toBe(false);
    expect(f.schema.safeParse({ ...basePatch, stockQty: 9, expectedStockQty: 8 }).success).toBe(true);
    // Schema acceptance is NOT policy acceptance: the real D14 denial is tested above.
  });
});

describe("retained stock-version branch: structural regression only, no D14 bypass", () => {
  it("bump remains awaited after patch and before commit, guarded by explicit changed stock on same executor/input", () => {
    assert.ok(ts.isBlock(handlerNode.body));
    const transaction = handlerNode.body.statements.find(ts.isTryStatement);
    assert.ok(transaction);
    const statements = Array.from(transaction.tryBlock.statements);
    const patchIndex = statements.findIndex(s => ts.isVariableStatement(s) &&
      s.declarationList.declarations.some(d => d.name.getText(root) === "result"));
    const bumpIndex = statements.findIndex(s => ts.isIfStatement(s) && s.thenStatement.getText(root).includes("bumpMibanStockVersionInTransaction"));
    const commitIndex = statements.findIndex(s => ts.isExpressionStatement(s) && s.getText(root).includes(".commit()"));
    const returnIndex = statements.findIndex(ts.isReturnStatement);
    expect(patchIndex).toBeGreaterThanOrEqual(0); expect(bumpIndex).toBeGreaterThan(patchIndex);
    expect(commitIndex).toBeGreaterThan(bumpIndex); expect(returnIndex).toBeGreaterThan(commitIndex);
    const patchStatement = statements[patchIndex];
    assert.ok(ts.isVariableStatement(patchStatement));
    const patchCall = patchStatement.declarationList.declarations[0].initializer;
    assert.ok(patchCall && ts.isAwaitExpression(patchCall) && ts.isCallExpression(patchCall.expression));
    expect(patchCall.expression.expression.getText(root)).toBe("updateMibanLimitedSkuStateInTransaction");
    expect(patchCall.expression.arguments.map(arg => arg.getText(root))).toEqual(["conn as any", "input", "ctx.user!.id"]);
    const branch = statements[bumpIndex]; assert.ok(ts.isIfStatement(branch));
    expect(branch.expression.getText(root)).toBe("input.stockQty !== undefined && input.stockQty !== input.expectedStockQty");
    assert.ok(ts.isExpressionStatement(branch.thenStatement));
    const awaited = branch.thenStatement.expression; assert.ok(ts.isAwaitExpression(awaited));
    const call = awaited.expression; assert.ok(ts.isCallExpression(call));
    expect(call.expression.getText(root)).toBe("bumpMibanStockVersionInTransaction");
    expect(call.arguments.map(arg => arg.getText(root))).toEqual(["conn as any", "input"]);
    const shouldBump = (input: Partial<Patch>) => evaluate<boolean>(root, branch.expression, { input });
    // Predicate evaluation alone does not execute a route or relax D14 policy.
    expect(shouldBump({ commissionEnabled: true })).toBe(false);
    expect(shouldBump({ stockQty: 8, expectedStockQty: 8 })).toBe(false);
    expect(shouldBump({ stockQty: 9, expectedStockQty: 8 })).toBe(true);
    expect(shouldBump({ stockQty: -1, expectedStockQty: 8 })).toBe(true);
  });
  it("real close helper prefers release, falls back to end and contains cleanup faults", async () => {
    const close = evaluate<(conn: object) => Promise<void>>(root, declaration(root, "closeLimitedStockTransactionConnection"), {});
    const end = vi.fn(async () => {}); await close({ end }); expect(end).toHaveBeenCalledTimes(1);
    const release = vi.fn(() => { throw new Error("release failure"); });
    const unusedEnd = vi.fn(async () => {}); await expect(close({ release, end: unusedEnd })).resolves.toBeUndefined();
    expect(release).toHaveBeenCalledTimes(1); expect(unusedEnd).not.toHaveBeenCalled();
    const brokenEnd = vi.fn(async () => { throw new Error("end failure"); });
    await expect(close({ end: brokenEnd })).resolves.toBeUndefined(); expect(brokenEnd).toHaveBeenCalledTimes(1);
  });
});

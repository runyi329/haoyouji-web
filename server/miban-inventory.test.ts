import { describe, it, expect, vi } from "vitest";
vi.mock("./db", () => ({ getDbConnection: vi.fn(() => { throw new Error("REAL_DB_FORBIDDEN"); }), getDbTransactionConnection: vi.fn(() => { throw new Error("REAL_DB_FORBIDDEN"); }), setCurrentIsGuest: vi.fn(), getActiveZidingLoginBlock: vi.fn(async () => null) }));
import { createMibanInventoryRouter } from "./miban-inventory-router";
import { createMibanInventoryService, ensureMibanInventoryInfrastructure } from "./miban-inventory";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { reserveMibanLimitedSkuLinesInTransaction, restockMibanLimitedOrderInTransaction } from "./miban-inventory-safety";
import { inventoryStockInputSchema, inventoryIdSchema, mibanInventoryLowState, defaultMibanInventoryPermissions } from "../shared/miban-inventory";
import { MibanInventoryFakeDatabase as FakeDB, inventoryFixtureProduct as product, inventoryFixtureSupplier as supplierId, inventoryFixtureOrder as orderId } from "./miban-inventory-fixture";
const actor = { id: 42, role: "supplier" };
const scope = { storefront: "miban-limited", supplierId } as const;
const uuid = (n = 1) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (changes: any = {}) => ({ ...scope, productKey: product.key, skuId: product.skus[0].id, stockQty: 9, expectedStockQty: 8, expectedVersion: "0", requestId: uuid(), note: "isolated fictional adjustment", ...changes });
const key = `${product.key}:${product.skus[0].id}`;
function setup(ctx: any = {}) {
  const db = new FakeDB(); const ddl = new FakeDB();
  const deps = { transactionFactory: async () => db, infrastructureFactory: async () => ddl, now: () => 1800000000000 };
  const router = createMibanInventoryRouter(deps);
  const caller = router.createCaller({ user: actor, realUser: null, isViewingAs: false, isGuest: false, ...ctx } as any);
  return { db, ddl, caller, service: createMibanInventoryService(deps) };
}
describe("D inventory actual tRPC safety", () => {
  it("keeps original quantity source and strict independent default deny, large IDs stay strings", () => {
    expect(defaultMibanInventoryPermissions()).toEqual({ canManageInventory: false, scopeMode: "series", productKeys: [] });
    expect(inventoryIdSchema.parse(supplierId)).toBe("9007199254740993");
    for (const extra of ["role", "actorId", "wallet", "isActive", "commissionEnabled", "price"]) expect(inventoryStockInputSchema.safeParse(input({ [extra]: 1 })).success).toBe(false);
    for (const stockQty of [1.5, -2, 1000001, NaN]) expect(inventoryStockInputSchema.safeParse(input({ stockQty })).success).toBe(false);
    expect(inventoryStockInputSchema.safeParse(input({ expectedVersion: "01" })).success).toBe(false);
  });
  it.each([{ user: null }, { isViewingAs: true }, { realUser: { id: 77 } }])("identity substitution or no login refuses before any factory use %#", async ctx => {
    const s = setup(ctx); await expect(s.caller.updateStock(input())).rejects.toBeTruthy(); expect(s.db.calls).toEqual([]); expect(s.ddl.calls).toEqual([]);
  });
  it.each(["member", "supplier", "series", "grant", "wrong-subject", "malformed-grant", "old-edit-listing-only"])("%s denies with no stock writes and no DDL", async condition => {
    const s = setup(); if (condition === "member") s.db.memberActive = 0; if (condition === "supplier") s.db.supplierActive = 0; if (condition === "series") s.db.assigned = false;
    if (condition === "grant") s.db.grant.can_manage_inventory = 0; if (condition === "malformed-grant") s.db.grant.can_manage_inventory = "true";
    if (condition === "old-edit-listing-only") s.db.grant = null;
    await expect(s.caller.updateStock(input(condition === "wrong-subject" ? { supplierId: "2" } : {}))).rejects.toBeTruthy();
    expect(s.db.calls.filter(q => /^(UPDATE|INSERT|DELETE)/.test(q.sql))).toEqual([]); expect(s.ddl.calls).toEqual([]);
  });
  it("stale ctx superadmin cannot grant or bypass membership; current role locked first", async () => {
    const s = setup({ user: { id: 42, role: "super_admin" } }); s.db.memberActive = 0;
    await expect(s.caller.updateStock(input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(s.db.calls[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    await expect(s.caller.adminSavePermissions({ ...scope, expectedVersion: "1", permissions: defaultMibanInventoryPermissions(), requestId: uuid(), note: "fictional grant" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("current-role supplier scope locks and all writes borrow one executor; response and audit keep large IDs", async () => {
    const s = setup(); const result = await s.caller.updateStock(input());
    expect(result).toEqual({ success: true, version: "1", stockQty: 9 }); expect(s.db.stocks[key].stock_qty).toBe(9); expect(s.db.versions[key]).toBe("1");
    const work = s.db.calls.slice(s.db.calls.findIndex(q => q.sql.startsWith("UPDATE")));
    expect(work.filter(q => /^(UPDATE|INSERT)/.test(q.sql)).every(q => q.inTransaction)).toBe(true);
    expect(s.ddl.calls.every(q => q.sql.startsWith("CREATE TABLE") && !q.inTransaction)).toBe(true);
    const tx = s.db.calls.filter(q => q.inTransaction);
    expect(tx.slice(0, 6).map(q => q.sql.match(/FROM (\w+)/)?.[1])).toEqual(["users", "miban_product_basics", "miban_supplier_series", "miban_suppliers", "miban_supplier_members", "miban_inventory_permissions"]);
    expect(s.db.audits[0].supplier_id).toBe(supplierId);
    const audits = await s.caller.audits({ ...scope, limit: 30 }); expect(audits.audits[0].id).toBe("9007199254741000"); expect(audits.audits[0].observedAt).toBe(1800000000000);
    expect(s.db.calls.some(q => /wallet|balance|commission_state/.test(q.sql))).toBe(false);
  });
  it("same UUID same payload returns once, changed payload rejected and revoked replay cannot return cached success", async () => {
    const s = setup(); const first = await s.caller.updateStock(input());
    expect(await s.caller.updateStock(input())).toEqual(first); expect(s.db.requests).toHaveLength(1); expect(s.db.audits).toHaveLength(1); expect(s.db.movements.filter(m => m.event === "manual_adjust")).toHaveLength(1);
    await expect(s.caller.updateStock(input({ stockQty: 10 }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    s.db.grant.can_manage_inventory = 0; await expect(s.caller.updateStock(input())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("permission revocation after preflight is re-read inside work transaction", async () => {
    const s = setup(); let begins = 0; s.db.onBegin = () => { begins++; if (begins === 2) s.db.memberActive = 0; };
    await expect(s.caller.updateStock(input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(s.db.stocks[key].stock_qty).toBe(8); expect(s.db.requests).toHaveLength(0);
  });
  it("stock save stale quantity/version and ABA reject with original quantity CAS intact", async () => {
    const s = setup(); await s.db.beginTransaction();
    await reserveMibanLimitedSkuLinesInTransaction(s.db, [{ productKey: product.key, skuId: product.skus[0].id, quantity: 1 }], bumpMibanStockVersionInTransaction);
    await s.db.execute("UPDATE miban_limited_sku_state SET stock_qty=? WHERE product_key=? AND sku_id=? AND stock_qty=?", [8, product.key, product.skus[0].id, 7]);
    await bumpMibanStockVersionInTransaction(s.db, input()); await s.db.commit();
    expect(s.db.stocks[key].stock_qty).toBe(8); expect(s.db.versions[key]).toBe("2");
    await expect(s.caller.updateStock(input())).rejects.toMatchObject({ code: "CONFLICT" }); expect(s.db.stocks[key].stock_qty).toBe(8); expect(s.db.requests).toHaveLength(0);
    expect(await s.caller.updateStock(input({ expectedVersion: "2", requestId: uuid(2) }))).toMatchObject({ version: "3" });
  });
  it("actual recovery increments version exactly once and unlimited keeps -1", async () => {
    const s = setup(); s.db.movements[0].orderId = "100"; s.db.movements[0].delta = -2;
    await s.db.beginTransaction(); await restockMibanLimitedOrderInTransaction(s.db, { id: 100 }, 42, "fictional cancel", bumpMibanStockVersionInTransaction); await s.db.commit();
    expect(s.db.stocks[key].stock_qty).toBe(10); expect(s.db.versions[key]).toBe("1");
    await s.db.beginTransaction(); await restockMibanLimitedOrderInTransaction(s.db, { id: 100 }, 42, "fictional cancel", bumpMibanStockVersionInTransaction); await s.db.commit();
    expect(s.db.stocks[key].stock_qty).toBe(10); expect(s.db.versions[key]).toBe("1");
    const u = setup(); u.db.stocks[key].stock_qty = -1; u.db.movements[0].orderId = "100"; await u.db.beginTransaction(); await restockMibanLimitedOrderInTransaction(u.db, { id: 100 }, 42, "fictional unlimited", bumpMibanStockVersionInTransaction); await u.db.commit(); expect(u.db.stocks[key].stock_qty).toBe(-1); expect(u.db.versions[key]).toBeUndefined();
  });
  it.each(["UPDATE miban_inventory_versions", "INSERT INTO miban_inventory_audits", "INSERT INTO miban_inventory_requests", "INSERT INTO miban_limited_stock_movements"])("late failure %s rolls original movement/quantity/version/request back", async fail => {
    const s = setup(); s.db.failSql = fail; await expect(s.caller.updateStock(input())).rejects.toBeTruthy(); expect(s.db.stocks[key].stock_qty).toBe(8); expect(s.db.versions[key]).toBeUndefined(); expect(s.db.audits).toEqual([]); expect(s.db.requests).toEqual([]); expect(s.db.movements).toHaveLength(1);
  });
  it.each(["miban_inventory_permissions", "miban_inventory_versions", "miban_inventory_rules", "miban_limited_sku_state"])("missing %s catalog fails closed with no DDL, no false zero", async missing => {
    const s = setup(); s.db.missing = missing; await expect(s.caller.catalog(scope)).rejects.toBeTruthy(); expect(s.ddl.calls).toEqual([]); expect(s.db.calls.every(q => q.sql.startsWith("SELECT"))).toBe(true);
  });
  it("SQL fault and commit or rollback unknown never return success", async () => {
    const s = setup(); s.db.failSql = "FROM miban_inventory_rules"; await expect(s.caller.catalog(scope)).rejects.toBeTruthy();
    const commit = setup(); let begins = 0; commit.db.onBegin = () => { if (++begins === 2) commit.db.commitFailure = true; }; await expect(commit.caller.updateStock(input())).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: expect.stringContaining("待核对") });
    const rollback = setup(); rollback.db.failSql = "INSERT INTO miban_inventory_audits"; rollback.db.rollbackFailure = true; await expect(rollback.caller.updateStock(input())).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: expect.stringContaining("待核对") });
  });
  it("rule version independent from stock, nullable rules are audited and low state is factual", async () => {
    const s = setup(); const raw = { ...scope, productKey: product.key, skuId: product.skus[0].id, threshold: 8, expectedVersion: "0", requestId: uuid(), note: "fictional threshold" };
    expect(await s.caller.saveLowStockRule(raw)).toEqual({ success: true, version: "1", threshold: 8 }); expect(s.db.stocks[key].stock_qty).toBe(8); expect(s.db.versions[key]).toBeUndefined();
    expect((await s.caller.catalog(scope)).skus[0].lowState).toBe("low");
    await expect(s.caller.saveLowStockRule({ ...raw, requestId: uuid(2) })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await s.caller.saveLowStockRule({ ...raw, threshold: null, expectedVersion: "1", requestId: uuid(3) })).toEqual({ success: true, version: "2", threshold: null });
    expect(s.db.audits).toHaveLength(2);
    expect([mibanInventoryLowState(null, 1), mibanInventoryLowState(-1, 1), mibanInventoryLowState(0, null), mibanInventoryLowState(1, null), mibanInventoryLowState(2, 1)]).toEqual(["unknown", "unlimited", "sold_out", "unconfigured", "normal"]);
  });
  it("audit uses operation-time supplier envelope, not current product ownership and does not expose actor or order", async () => {
    const s = setup(); await s.caller.updateStock(input()); s.db.audits.push({ ...s.db.audits[0], supplier_id: "2", note: "private-other-supplier" });
    const result = await s.caller.audits({ ...scope, limit: 30 }); expect(result.audits).toHaveLength(1); expect(JSON.stringify(result)).not.toContain("private-other-supplier"); expect(result.audits[0]).not.toHaveProperty("operatorId"); expect(result.audits[0]).not.toHaveProperty("orderId");
    await expect(s.caller.audits({ ...scope, supplierId: "2", limit: 30 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("admin grants independently with CAS and UUID, stale role cannot; version over safe integer exact", async () => {
    const s = setup(); s.db.role = "super_admin"; s.db.grant.version = "9007199254740993";
    const raw = { ...scope, permissions: { canManageInventory: false, scopeMode: "products" as const, productKeys: [product.key] }, expectedVersion: "9007199254740993", requestId: uuid(), note: "fictional revoke" };
    expect(await s.caller.adminSavePermissions(raw)).toEqual({ success: true, version: "9007199254740994" }); expect(s.db.grant.can_manage_inventory).toBe(0); expect(s.db.stocks[key].stock_qty).toBe(8);
    expect(await s.caller.adminSavePermissions(raw)).toEqual({ success: true, version: "9007199254740994" });
    s.db.role = "supplier"; await expect(s.caller.adminSavePermissions(raw)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("ensure is empty DDL only and connection absence fails closed", async () => {
    const db = new FakeDB(); await ensureMibanInventoryInfrastructure(async () => db); expect(db.calls).toHaveLength(6); expect(db.calls.every(q => q.sql.startsWith("CREATE TABLE"))).toBe(true);
    await expect(ensureMibanInventoryInfrastructure(async () => null)).rejects.toThrow("不可用");
    await expect(createMibanInventoryService({ transactionFactory: async () => null }).catalog(actor, scope)).rejects.toThrow("不可用");
  });
});

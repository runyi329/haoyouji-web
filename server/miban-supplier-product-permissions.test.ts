import { describe, it, expect, vi } from "vitest";
import {
  productPermissionsSchema, defaultSupplierProductPermissions,
  supplierProductPermissionIdentities, supplierProductPermissionApplies,
  validateSupplierProductPermissionsScope, type ProductPermissions,
} from "../shared/miban-supplier-product-permissions";
import {
  getSupplierProductPermissions, saveSupplierProductPermissions,
  getMibanProductActorAccess, assertMibanProductActorPermission,
  ensureMibanSupplierProductPermissionsInfrastructure,
} from "./miban-supplier-product-permissions";

vi.mock("./db", () => ({ getDbConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }) }));
const identities = supplierProductPermissionIdentities();
const first = identities[0];
const sibling = identities.find(product => product.seriesKey === first.seriesKey && product.productKey !== first.productKey);
const other = identities.find(product => product.seriesKey !== first.seriesKey)!;
const actor = { id: 10, role: "parent" };
const grant = (overrides: Partial<ProductPermissions> = {}): ProductPermissions => ({
  canEditBasics: true, canManageListing: true, scopeMode: "series", productKeys: [], ...overrides,
});
function fakeDatabase() {
  const state = {
    suppliers: [{ id: 1, name: "主体一", active: 1 }, { id: 2, name: "主体二", active: 1 }],
    members: [{ supplierId: 1, userId: 10, active: 1 }, { supplierId: 2, userId: 20, active: 1 }],
    series: [{ seriesKey: first.seriesKey, supplierId: 1 as number | null }, { seriesKey: other.seriesKey, supplierId: 2 as number | null }],
    permissions: new Map<number, ProductPermissions>([[1, grant()], [2, grant()]]),
    missing: "", failure: null as unknown,
  };
  const log: { sql: string; values: unknown[] }[] = [];
  const db = { execute: vi.fn(async (raw: string, values: unknown[] = []): Promise<any> => {
    const sql = raw.replace(/\s+/g, " ").trim();
    log.push({ sql, values });
    if (state.failure) throw state.failure;
    if (state.missing && sql.includes(state.missing)) throw Object.assign(new Error("missing"), { code: "ER_NO_SUCH_TABLE" });
    const result = (rows: unknown) => [rows, []];
    if (sql.startsWith("SELECT series_key AS seriesKey,supplier_id AS supplierId"))
      return result([...state.series].sort((a, b) => a.seriesKey.localeCompare(b.seriesKey)));
    if (sql.startsWith("SELECT id,name,active FROM miban_suppliers")) return result([...state.suppliers].sort((a, b) => a.id - b.id));
    if (sql.startsWith("SELECT supplier_id AS supplierId,user_id AS userId,active")) return result(state.members.filter(member => member.userId === values[0]));
    if (sql.startsWith("SELECT can_edit_basics,can_manage_listing,scope_mode,product_keys_json")) {
      const permissions = state.permissions.get(Number(values[0]));
      return result(permissions ? [{ can_edit_basics: permissions.canEditBasics ? 1 : 0, can_manage_listing: permissions.canManageListing ? 1 : 0,
        scope_mode: permissions.scopeMode, product_keys_json: JSON.stringify(permissions.productKeys) }] : []);
    }
    if (sql.startsWith("INSERT INTO miban_supplier_product_permissions")) {
      state.permissions.set(Number(values[0]), {
        canEditBasics: values[2] === 1, canManageListing: values[3] === 1,
        scopeMode: values[4] as "series" | "products", productKeys: JSON.parse(String(values[5])),
      });
      return result({ affectedRows: 1 });
    }
    throw new Error(`Unhandled fake SQL: ${sql}`);
  }) };
  return { db, state, log };
}

describe("supplier product permissions: strict scope and default deny", () => {
  it("fresh default denies both abilities and strict schema rejects identity, stock, role and malformed grants", () => {
    const deny = defaultSupplierProductPermissions();
    expect(deny).toEqual({ canEditBasics: false, canManageListing: false, scopeMode: "series", productKeys: [] });
    deny.productKeys.push("not-real");
    expect(defaultSupplierProductPermissions().productKeys).toEqual([]);
    for (const field of ["role", "supplierId", "stockQty", "commissionBaseCny"]) expect(productPermissionsSchema.safeParse({ ...grant(), [field]: 1 }).success).toBe(false);
    for (const value of ["true", 1, null, undefined]) expect(productPermissionsSchema.safeParse(grant({ canEditBasics: value as any })).success).toBe(false);
    expect(productPermissionsSchema.safeParse(grant({ productKeys: [first.productKey, first.productKey] })).success).toBe(false);
    expect(productPermissionsSchema.safeParse(grant({ scopeMode: "all" as any })).success).toBe(false);
  });
  it("unknown product and product outside assigned series are invalid even with both switches off or series mode", () => {
    expect(() => validateSupplierProductPermissionsScope(grant({ productKeys: ["unknown-product"] }), [first.seriesKey])).toThrow("未知商品");
    expect(() => validateSupplierProductPermissionsScope(grant({ canEditBasics: false, canManageListing: false, productKeys: [other.productKey] }), [first.seriesKey])).toThrow("已分配品类");
    expect(validateSupplierProductPermissionsScope(grant({ scopeMode: "products", productKeys: [first.productKey] }), [first.seriesKey]).productKeys).toEqual([first.productKey]);
  });
  it("series scope inherits future identity keys; products scope never does, and current assigned series always intersects", () => {
    const future = { productKey: "future-key-for-pure-scope-test-only", seriesKey: first.seriesKey };
    expect(supplierProductPermissionApplies(grant(), [first.seriesKey], future)).toBe(true);
    expect(supplierProductPermissionApplies(grant({ scopeMode: "products", productKeys: [first.productKey] }), [first.seriesKey], future)).toBe(false);
    expect(supplierProductPermissionApplies(grant(), [], first)).toBe(false);
  });
});

describe("supplier product permission helpers: SELECT-only fake DB authorization", () => {
  it("import never connects, normal users and forged supplier scope cannot escalate", async () => {
    const m = fakeDatabase();
    const dbModule = await import("./db");
    expect(dbModule.getDbConnection).not.toHaveBeenCalled();
    expect((await getMibanProductActorAccess(m.db, { id: 999, role: "parent" })).products).toEqual([]);
    expect((await getMibanProductActorAccess(m.db, actor, { supplierId: 2 })).products).toEqual([]);
    await expect(assertMibanProductActorPermission(m.db, actor, other.productKey, "edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
    for (const badActor of [{ id: 0, role: "super_admin" }, { id: 1.1, role: "super_admin" }, null])
      await expect(assertMibanProductActorPermission(m.db, badActor as any, first.productKey, "edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.log.every(query => query.sql.startsWith("SELECT "))).toBe(true);
  });
  it("admin grants all known static products without querying supplier tables; unknown keys still denied", async () => {
    const m = fakeDatabase();
    m.state.failure = new Error("supplier tables inaccessible");
    const admin = { id: 99, role: "super_admin" };
    expect((await getMibanProductActorAccess(m.db, admin)).products).toHaveLength(identities.length);
    await assertMibanProductActorPermission(m.db, admin, first.productKey, "edit");
    await assertMibanProductActorPermission(m.db, admin, other.productKey, "listing");
    await expect(assertMibanProductActorPermission(m.db, admin, "unknown", "edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.log).toEqual([]);
  });
  it("membership union and optional supplier filter preserve independent capabilities and product subsets", async () => {
    const m = fakeDatabase();
    m.state.members.push({ supplierId: 2, userId: 10, active: 1 });
    m.state.permissions.set(1, grant({ canManageListing: false, scopeMode: "products", productKeys: [first.productKey] }));
    m.state.permissions.set(2, grant({ canEditBasics: false }));
    const access = await getMibanProductActorAccess(m.db, actor);
    expect(access.supplierIds).toEqual([1, 2]);
    expect(access.products.find(product => product.productKey === first.productKey)).toEqual({ productKey: first.productKey, canEditBasics: true, canManageListing: false });
    expect(access.products.find(product => product.productKey === other.productKey)).toEqual({ productKey: other.productKey, canEditBasics: false, canManageListing: true });
    if (sibling) expect(access.products.some(product => product.productKey === sibling.productKey)).toBe(false);
    const selected = await getMibanProductActorAccess(m.db, actor, { supplierId: 2 });
    expect(selected.supplierIds).toEqual([2]);
    expect(selected.products.every(product => product.productKey !== first.productKey)).toBe(true);
    await expect(assertMibanProductActorPermission(m.db, actor, first.productKey, "listing")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["supplier", "member", "series", "edit", "listing"])("fresh transaction reauthorization denies after %s revocation", async kind => {
    const m = fakeDatabase();
    await assertMibanProductActorPermission(m.db, actor, first.productKey, "edit", false);
    if (kind === "supplier") m.state.suppliers[0].active = 0;
    if (kind === "member") m.state.members[0].active = 0;
    if (kind === "series") m.state.series[0].supplierId = null;
    if (kind === "edit") m.state.permissions.get(1)!.canEditBasics = false;
    if (kind === "listing") m.state.permissions.get(1)!.canManageListing = false;
    await expect(assertMibanProductActorPermission(m.db, actor, first.productKey, kind === "listing" ? "listing" : "edit", true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const queries = m.log.slice(4).filter(query => query.sql.includes("FOR UPDATE"));
    expect(queries[0].sql).toContain("miban_supplier_series ORDER BY series_key FOR UPDATE");
  });
  it("locking takes all sorted series, sorted suppliers, sorted actor members then supplier-id sorted permissions; nonlocking never locks or writes", async () => {
    const m = fakeDatabase();
    m.state.members.push({ supplierId: 2, userId: 10, active: 1 });
    await getMibanProductActorAccess(m.db, actor, { locking: true });
    expect(m.log.map(query => query.sql)).toEqual([
      expect.stringContaining("miban_supplier_series ORDER BY series_key FOR UPDATE"),
      expect.stringContaining("miban_suppliers ORDER BY id FOR UPDATE"),
      expect.stringContaining("miban_supplier_members WHERE user_id=? ORDER BY supplier_id,user_id FOR UPDATE"),
      expect.stringContaining("miban_supplier_product_permissions WHERE supplier_id=? AND storefront=? FOR UPDATE"),
      expect.stringContaining("miban_supplier_product_permissions WHERE supplier_id=? AND storefront=? FOR UPDATE"),
    ]);
    expect(m.log.slice(3).map(query => query.values)).toEqual([[1, "miban-limited"], [2, "miban-limited"]]);
    m.log.length = 0;
    await getMibanProductActorAccess(m.db, actor);
    expect(m.log.every(query => query.sql.startsWith("SELECT ") && !query.sql.includes("FOR UPDATE"))).toBe(true);
  });
  it.each(["miban_supplier_product_permissions", "miban_supplier_members", "miban_suppliers", "miban_supplier_series"])("missing %s fails closed without DDL", async table => {
    const m = fakeDatabase();
    m.state.missing = table;
    expect((await getMibanProductActorAccess(m.db, actor)).products).toEqual([]);
    await expect(assertMibanProductActorPermission(m.db, actor, first.productKey, "edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.log.every(query => query.sql.startsWith("SELECT "))).toBe(true);
    if (table === "miban_supplier_product_permissions") expect(await getSupplierProductPermissions(m.db, 1)).toEqual(defaultSupplierProductPermissions());
  });
  it("non-missing DB errors propagate and malformed stored flags/json deny", async () => {
    const m = fakeDatabase();
    m.state.failure = Object.assign(new Error("database permission error"), { code: "ER_ACCESS_DENIED_ERROR" });
    await expect(getSupplierProductPermissions(m.db, 1)).rejects.toThrow("database permission error");
    await expect(getMibanProductActorAccess(m.db, actor)).rejects.toThrow("database permission error");
    for (const row of [
      { can_edit_basics: "false", can_manage_listing: 1, scope_mode: "series", product_keys_json: "[]" },
      { can_edit_basics: 1, can_manage_listing: 1, scope_mode: "products", product_keys_json: "not-json" },
      { can_edit_basics: 2, can_manage_listing: 1, scope_mode: "series", product_keys_json: [] },
      { can_edit_basics: 1, can_manage_listing: 1, scope_mode: "series", product_keys_json: "[\"unknown-product\"]" },
    ]) {
      const db = { execute: vi.fn(async () => [[row], []]) };
      expect(await getSupplierProductPermissions(db, 1)).toEqual(defaultSupplierProductPermissions());
    }
  });
  it("save validates strict assigned scope before any SQL, writes audit operator only to permission row and allows full revocation", async () => {
    const m = fakeDatabase();
    for (const permissions of [grant({ productKeys: [other.productKey] }), grant({ productKeys: ["unknown-product"] }), { ...grant(), role: "super_admin" }])
      await expect(saveSupplierProductPermissions(m.db, 99, 1, permissions, [first.seriesKey])).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.log).toEqual([]);
    await saveSupplierProductPermissions(m.db, 99, 1, defaultSupplierProductPermissions(), [first.seriesKey]);
    expect(m.log[0].sql).toContain("FOR UPDATE");
    expect(m.log[1].values).toEqual([1, "miban-limited", 0, 0, "series", "[]", 99]);
    await expect(assertMibanProductActorPermission(m.db, actor, first.productKey, "edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.log.filter(query => !query.sql.startsWith("SELECT")).every(query => query.sql.startsWith("INSERT INTO miban_supplier_product_permissions"))).toBe(true);
  });
  it("explicit infrastructure ensure uses only empty permission-table DDL, closes connections and retries after failure", async () => {
    const { getDbConnection } = await import("./db");
    const failed = { execute: vi.fn(async () => { throw new Error("fake-DDL-failure"); }), release: vi.fn() };
    vi.mocked(getDbConnection).mockResolvedValueOnce(failed as any);
    await expect(ensureMibanSupplierProductPermissionsInfrastructure()).rejects.toThrow("fake-DDL-failure");
    expect(failed.release).toHaveBeenCalledOnce();
    const isolated = { execute: vi.fn(async (_sql: string, _values: unknown[] = []) => [[], []]), end: vi.fn(async () => undefined) };
    vi.mocked(getDbConnection).mockResolvedValueOnce(isolated as any);
    await ensureMibanSupplierProductPermissionsInfrastructure();
    await ensureMibanSupplierProductPermissionsInfrastructure();
    expect(isolated.execute).toHaveBeenCalledOnce();
    expect(isolated.execute.mock.calls[0][0]).toMatch(/^CREATE TABLE IF NOT EXISTS miban_supplier_product_permissions/);
    expect(isolated.execute.mock.calls[0][0]).not.toMatch(/wallet|miban_orders|INSERT|UPDATE /);
    expect(isolated.end).toHaveBeenCalledOnce();
  });
});

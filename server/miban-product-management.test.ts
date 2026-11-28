import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import * as crypto12 from "node:crypto";
import * as trpc12 from "@trpc/server";
import * as zod12 from "zod";
import * as connections12 from "./db";
import * as identity12 from "./miban-execution-identity";
import * as limited12 from "../shared/miban-limited-products";
import * as basicsShared12 from "../shared/miban-product-basics";
import * as basics12 from "./miban-product-basics";
import * as permissions12 from "./miban-supplier-product-permissions";
import * as listingSchema12 from "./miban-product-management-schema";
import * as d19Shared12 from "../shared/miban-architecture-d19-physical-quota";
import * as d16Ready12 from "./miban-architecture-d16-ready";
import { prepareD08ReadonlyFromDdl, assertD08RequestTablesReady } from "./miban-architecture-d08-runtime";
import { MIBAN_PRODUCT_BASICS_DDL } from "./miban-product-basics-schema";
import { MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL } from "./miban-supplier-product-permissions-schema";
import { emptyD11Capabilities } from "../shared/miban-architecture-d11-capabilities";
import { loadProductManagement12 } from "/home/ubuntu/miban-platform-architecture-implementation-20261128/sql-fixture-fixes/12-miban-product-management.test.ts/12-product-management-loader";

// Only connection/infrastructure boundaries are mocked. The actual resolved catalog and
// actual supplier permission helper run against FakeDB; never import a production connection.
const holder = vi.hoisted(() => ({ db: null as any, reads: 0, transactions: 0, stockEnsures: 0 }));
vi.mock("./db", () => ({
  getDbConnection: vi.fn(async () => { holder.reads++; return holder.db; }),
  getDbTransactionConnection: vi.fn(async () => { holder.transactions++; return holder.db; }),
}));
vi.mock("./miban", () => ({
  ensureLimitedProductManagementTables: vi.fn(async () => {
    holder.stockEnsures++;
    await holder.db.execute("CREATE TABLE IF NOT EXISTS miban_limited_sku_state (fake_only INT)");
    return holder.db;
  }),
}));
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import { toProductBasicsSku } from "../shared/miban-product-basics";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { MIBAN_PRODUCT_LISTING_DDL } from "./miban-product-management-schema";
import type {
  ProductListingInput,
} from "./miban-product-management";
const { getMibanProductManagementCatalog, setMibanProductListing: productionSetMibanProductListing,
  productManagementCatalogSchema, productListingInputSchema } = loadProductManagement12(
  `${process.cwd()}/server/miban-product-management.ts`, {
    "node:crypto": crypto12, "@trpc/server": trpc12, zod: zod12, "./db": connections12,
    "./miban-execution-identity": identity12, "../shared/miban-limited-products": limited12,
    "../shared/miban-product-basics": basicsShared12, "./miban-product-basics": basics12,
    "./miban-supplier-product-permissions": permissions12, "./miban-product-management-schema": listingSchema12,
    "../shared/miban-architecture-d19-physical-quota": d19Shared12, "./miban-architecture-d16-ready": d16Ready12,
    "./miban-architecture-d08-runtime": {
      readyD08ProductBasics: () => prepareD08ReadonlyFromDdl(connections12.getDbConnection, MIBAN_PRODUCT_BASICS_DDL),
      readyD08ProductPermissions: () => prepareD08ReadonlyFromDdl(connections12.getDbConnection, MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL),
      readyD08ProductListing: () => prepareD08ReadonlyFromDdl(connections12.getDbConnection, MIBAN_PRODUCT_LISTING_DDL),
      readyD08LimitedProductManagementTables: async () => {
        await prepareD08ReadonlyFromDdl(connections12.getDbConnection, MIBAN_PRODUCT_BASICS_DDL);
        const connection = await connections12.getDbConnection();
        await assertD08RequestTablesReady(connection!, ["miban_limited_sku_state", "miban_limited_category_commission_state", "miban_limited_stock_movements", "miban_order_operation_logs"]);
        return connection;
      },
    },
  }) as typeof import("./miban-product-management");
const schemaTables12 = JSON.parse(readFileSync(`${process.cwd()}/scripts/miban-architecture-d08-manifest.json`, "utf8")).tables.filter((table: any) =>
  ["miban_product_basics", "miban_product_basics_requests", "miban_product_basics_audits", "miban_supplier_product_permissions", "miban_product_listing_requests", "miban_product_listing_audits", "miban_limited_sku_state", "miban_limited_category_commission_state", "miban_limited_stock_movements", "miban_order_operation_logs"].includes(table.name));

// Legacy exact SQL-order assertions remain untouched. This fixture-only adapter
// explicitly supplies its fictional current actor; production defaults read users.
const setMibanProductListing: typeof productionSetMibanProductListing = (actor, input) =>
  productionSetMibanProductListing(actor, input, { readCurrentActor: async (_db, id) => ({ id: id.id, role: actor.role }) });
const STORE = "miban-limited" as const;
const admin = { id: 7, role: "super_admin" };
const member = { id: 42, role: "supplier" };
const identities = supplierProductPermissionIdentities();
const base = mibanLimitedProducts.find(product => product.key === "herbalife-protein-shake-portable")!;
const seriesKey = identities.find(product => product.productKey === base.key)!.seriesKey;
const crossSeries = identities.find(product => product.seriesKey !== seriesKey)!;
const sameSeries = identities.find(product => product.seriesKey === seriesKey && product.productKey !== base.key)!;
const uuid = (n = 1) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (override: Partial<ProductListingInput> = {}): ProductListingInput => ({
  storefront: STORE, productKey: base.key, skuId: base.skus[0].id,
  isActive: false, expectedIsActive: true, requestId: uuid(), ...override,
});

class FakeDB {
  calls: Array<{ sql: string; values: any[]; inTransaction: boolean }> = [];
  basics: any[] = [];
  stock: any[] = [{ product_key: base.key, sku_id: base.skus[0].id, is_active: 1, stock_qty: 8, commission_enabled: 1, updated_by: 99 }];
  requests: any[] = []; audits: any[] = [];
  suppliers = [{ id: 3, name: "fake-test-subject", active: 1 }];
  series = [{ seriesKey, supplierId: 3 }];
  members = [{ id: 12, supplierId: 3, userId: member.id, active: 1 }];
  permissions: any[] = [{ supplier_id: 3, storefront: STORE, can_edit_basics: 0, can_manage_listing: 1, scope_mode: "series", product_keys_json: "[]" }];
  currentRoles = new Map<number, string>([[7, "super_admin"], [42, "supplier"]]);
  missingPermissions = false; missingStock = false; missingBasics = false;
  inTransaction = false; snapshot: any; commits = 0; rollbacks = 0; releases = 0;
  exitPlans: any[] = [];
  skuChecks: any[] = []; // No SKU reviewer approval is implied by the old activation helper.
  capabilityGrants = [{ supplier_id: "3", user_id: "42", member_id: "12", version: "1", responsibility: "employee", job_title: "测试商品岗位", capabilities_json: JSON.stringify({ ...emptyD11Capabilities(), editBasics: true, inventory: true }), updated_at_ms: 1795852800000 }];
  stockVersions = [{ product_key: base.key, sku_id: base.skus[0].id, version: "1" }];
  stockReadiness: any[] = [];
  constructor() {
    // Fictional existing finite-stock source/platform confirmation, not a new-SKU approval.
    const skus = base.skus.map(sku => ({ ...toProductBasicsSku(sku), physicalQuota: {
      mode: "independent_packaging", allocationKey: `qa12-${sku.id}`, sourceReference: "qa12-fictional-existing-package",
      sourceConfirmed: true, sourceConfirmation: { actorId: "42", confirmedAtMs: 1795852800000 },
      platformConfirmation: { actorId: "7", confirmedAtMs: 1795852800000, reference: "qa12-fictional-existing-review" },
    } }));
    this.basics = [{ storefront: STORE, product_key: base.key, version: 1, override_json: JSON.stringify({ skus }) }];
    this.stockReadiness = [{ storefront: STORE, supplier_id: "3", product_key: base.key, sku_id: base.skus[0].id, version: "1", permit_json: null,
      count_json: JSON.stringify({ countedAtMs: 1795852800000, recordedAtMs: 1795852800000, sellableQty: 8, responsibleId: "42", evidenceVersion: "qa12-count-v1", evidenceRef: "qa12-fictional-finite-count", channelMode: "exclusive", channelExplanation: "qa12 fictional existing independent stock", specificationHash: d16Ready12.d16SpecificationHash(base, base.skus[0]), stockVersion: "1" }) }];
  }
  updateConflict = false; failSql = "";
  private beginCount = 0;
  private revocationAt = 0;
  private revocation?: () => void;
  set onBegin(value: (() => void) | undefined) {
    this.revocation = value;
    // The real listing code now has a transaction-based preflight. Preserve the
    // original event intent: externally commit revocation AFTER preflight, before mutation.
    this.revocationAt = this.beginCount + 2;
  }
  async beginTransaction() {
    this.beginCount++;
    if (this.beginCount === this.revocationAt) this.revocation?.();
    this.inTransaction = true;
    this.snapshot = structuredClone({ stock: this.stock, requests: this.requests, audits: this.audits, basics: this.basics, exitPlans: this.exitPlans, skuChecks: this.skuChecks, capabilityGrants: this.capabilityGrants, stockVersions: this.stockVersions, stockReadiness: this.stockReadiness });
  }
  async commit() { this.commits++; this.inTransaction = false; }
  async rollback() { this.rollbacks++; Object.assign(this, this.snapshot); this.inTransaction = false; }
  release() { this.releases++; }
  writes() { return this.calls.filter(call => /^(INSERT|UPDATE|DELETE|REPLACE)/i.test(call.sql)); }
  async execute(sql: string, values: any[] = []): Promise<any> {
    this.calls.push({ sql, values, inTransaction: this.inTransaction });
    if (this.failSql && sql.includes(this.failSql)) throw Object.assign(new Error("fake isolated failure"), { code: "TEST_FAILURE" });
    if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") {
      const role = this.currentRoles.get(values[0]); return [role ? [{ id: values[0], role }] : []];
    }
    if (sql.includes("FROM information_schema.COLUMNS")) return [schemaTables12.flatMap((table: any) => table.columns.map((column: any) => ({ TABLE_NAME: table.name, COLUMN_NAME: column.name, COLUMN_TYPE: column.type, IS_NULLABLE: column.nullable ? "YES" : "NO", COLUMN_DEFAULT: column.defaultValue, EXTRA: [column.auto ? "auto_increment" : "", column.update ? `on update ${column.update}` : ""].filter(Boolean).join(" "), COLLATION_NAME: column.collation })))];
    if (sql.includes("FROM information_schema.STATISTICS")) return [schemaTables12.flatMap((table: any) => table.indexes.flatMap((index: any) => index.columns.map((column: string, position: number) => ({ TABLE_NAME: table.name, INDEX_NAME: index.name, COLUMN_NAME: column, SEQ_IN_INDEX: position + 1, NON_UNIQUE: index.unique ? 0 : 1, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES" }))))];
    if (sql.includes("FROM information_schema.TABLES")) return [schemaTables12.map((table: any) => ({ TABLE_NAME: table.name, ENGINE: table.engine }))];
    if (sql.startsWith("SELECT CURRENT_USER()")) return [[{ identity: "qa12_isolated@localhost", session_timezone: "+00:00", global_timezone: "+00:00", system_timezone: "UTC" }]];
    if (sql.includes("FROM miban_d10_exit_plans")) return [this.exitPlans.filter(row => row.supplier_id === String(values[0])).map(row => ({ ...row }))];
    if (sql.includes("FROM miban_d11_member_capabilities")) return [this.capabilityGrants.filter(row => row.supplier_id === String(values[0]) && row.user_id === String(values[1])).map(row => ({ ...row }))];
    if (sql.includes("FROM miban_d15_sku_checks")) return [this.skuChecks.filter(row => row.storefront === values[0]).map(row => ({ ...row }))];
    if (sql.includes("FROM miban_inventory_versions")) return [this.stockVersions.filter(row => row.product_key === values[0] && row.sku_id === values[1]).map(row => ({ ...row }))];
    if (sql.includes("FROM miban_d16_stock_readiness")) return [this.stockReadiness.filter(row => row.storefront === values[0] && row.supplier_id === String(values[1]) && row.product_key === values[2] && row.sku_id === values[3]).map(row => ({ ...row }))];
    if (sql.startsWith("CREATE TABLE")) {
      if (this.inTransaction) throw new Error("DDL may not occur inside tx");
      return [{ affectedRows: 0 }];
    }
    if (sql.includes("FROM miban_product_basics WHERE")) {
      if (this.missingBasics) throw Object.assign(new Error("fake old basics"), { code: "ER_NO_SUCH_TABLE" });
      return [this.basics.filter(row => row.storefront === values[0]).sort((a, b) => a.product_key.localeCompare(b.product_key))];
    }
    if (sql.includes("FROM miban_supplier_series")) return [this.series.map(row => ({ ...row, supplierId: sql.includes("CAST(supplier_id AS CHAR)") ? String(row.supplierId) : row.supplierId }))];
    if (sql.includes("FROM miban_suppliers")) return [this.suppliers.filter(row => !sql.includes("WHERE id=?") || String(row.id) === String(values[0])).map(row => ({ ...row, id: sql.includes("CAST(id AS CHAR)") ? String(row.id) : row.id }))];
    if (sql.includes("FROM miban_supplier_members")) return [this.members.filter(row => sql.includes("WHERE supplier_id=?") ? String(row.supplierId) === String(values[0]) && String(row.userId) === String(values[1]) : row.userId === values[0]).map(row => ({ ...row, memberId: String(row.id) }))];
    if (sql.includes("FROM miban_supplier_product_permissions")) {
      if (this.missingPermissions) throw Object.assign(new Error("fake old permission table"), { code: "ER_NO_SUCH_TABLE" });
      return [this.permissions.filter(row => row.supplier_id === values[0] && row.storefront === values[1]).map(row => ({ ...row }))];
    }
    if (sql.includes("FROM miban_limited_sku_state")) {
      if (this.missingStock) throw Object.assign(new Error("fake old stock table"), { code: "ER_NO_SUCH_TABLE" });
      if (sql.includes("product_key IN")) return [this.stock.filter(row => values.includes(row.product_key)).map(row => ({ ...row }))];
      return [this.stock.filter(row => row.product_key === values[0] && row.sku_id === values[1]).map(row => ({ ...row }))];
    }
    if (sql.includes("FROM miban_product_listing_requests")) return [this.requests.filter(row => row.storefront === values[0] && row.operator_id === values[1] && row.request_id === values[2]).map(row => ({ ...row }))];
    if (sql.startsWith("UPDATE miban_limited_sku_state")) {
      const row = this.stock.find(row => row.product_key === values[2] && row.sku_id === values[3] && row.is_active === values[4]);
      if (!row || this.updateConflict) return [{ affectedRows: 0 }];
      Object.assign(row, { is_active: values[0], updated_by: values[1] });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO miban_product_listing_audits")) {
      this.audits.push({ storefront: values[0], product_key: values[1], sku_id: values[2], operator_id: values[3], request_id: values[4], before_json: values[5], after_json: values[6] });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO miban_product_listing_requests")) {
      this.requests.push({ storefront: values[0], operator_id: values[1], request_id: values[2], product_key: values[3], sku_id: values[4], input_hash: values[5], response_json: values[6] });
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected SQL (fail closed): ${sql}`);
  }
}
const db = () => holder.db as FakeDB;
function overlay(patch: any) {
  const existing = JSON.parse(db().basics[0].override_json);
  const currentSkus = existing.skus;
  const next = { ...existing, ...patch, ...(patch.skus ? { skus: patch.skus.map((sku: any) => ({ ...sku, ...(currentSkus.find((old: any) => old.id === sku.id)?.physicalQuota ? { physicalQuota: currentSkus.find((old: any) => old.id === sku.id).physicalQuota } : {}) })) } : {}) };
  db().basics[0] = { storefront: STORE, product_key: base.key, version: 1, override_json: JSON.stringify(next) };
}
function newSku(active: boolean) {
  const source = toProductBasicsSku(base.skus[0]);
  const added = { ...source, id: "fake-added-sku", sourceSkuId: source.id, active };
  overlay({ skus: [...base.skus.map(toProductBasicsSku), added] });
  return added;
}
function expectNoBusinessWrites() { expect(db().writes()).toHaveLength(0); expect(db().audits).toHaveLength(0); expect(db().requests).toHaveLength(0); }
beforeEach(() => { holder.db = new FakeDB(); holder.reads = 0; holder.transactions = 0; holder.stockEnsures = 0; });

describe("C listing/catalog with real permission helper and isolated fakeDB", () => {
  it("successful listing changes only is_active/updated_by, audits only listing, ensures outside tx, closes every acquired connection", async () => {
    const before = structuredClone(db().stock[0]);
    const result = await setMibanProductListing(member, input());
    expect(result).toEqual({ success: true, isActive: false, stockQty: 8 });
    expect(db().stock[0]).toEqual({ ...before, is_active: 0, updated_by: member.id });
    expect(db().writes().map(call => call.sql)).toHaveLength(3);
    const update = db().writes()[0];
    expect(update.sql).toBe("UPDATE miban_limited_sku_state SET is_active=?,updated_by=? WHERE product_key=? AND sku_id=? AND is_active=?");
    expect(JSON.parse(db().audits[0].before_json)).toEqual({ isActive: true });
    expect(JSON.parse(db().audits[0].after_json)).toEqual({ isActive: false });
    expect(db().requests).toHaveLength(1); expect(db().commits).toBe(1);
    expect(db().calls.filter(call => call.sql.startsWith("CREATE")).every(call => !call.inTransaction)).toBe(true);
    expect(db().releases).toBe(holder.reads + 1 + holder.stockEnsures);
    const tx = db().calls.filter(call => call.inTransaction).map(call => call.sql);
    expect(tx[0]).toContain("miban_product_basics");
    expect(tx[0]).toContain("ORDER BY product_key FOR UPDATE");
    expect(tx.slice(1, 5).map(sql => sql.match(/FROM (\w+)/)?.[1])).toEqual([
      "miban_supplier_series", "miban_suppliers", "miban_supplier_members", "miban_supplier_product_permissions",
    ]);
    expect(tx[5]).toContain("miban_limited_sku_state"); expect(tx[5]).toContain("FOR UPDATE");
    expect(tx[6]).toContain("miban_product_listing_requests");
    expect(db().calls.some(call => /wallet|balance|commission_state|stock_movements|miban_orders/.test(call.sql))).toBe(false);
    expect(tx.some(sql => sql.includes("miban_product_basics_requests"))).toBe(false);
  });

  it.each([
    ["not an active member", (d: FakeDB) => { d.members = []; }],
    ["subject disabled", (d: FakeDB) => { d.suppliers[0].active = 0; }],
    ["membership disabled", (d: FakeDB) => { d.members[0].active = 0; }],
    ["assigned series removed", (d: FakeDB) => { d.series = []; }],
    ["listing capability revoked", (d: FakeDB) => { d.permissions[0].can_manage_listing = 0; }],
    ["edit only is not listing", (d: FakeDB) => { d.permissions[0].can_edit_basics = 1; d.permissions[0].can_manage_listing = 0; }],
    ["missing table defaults deny", (d: FakeDB) => { d.missingPermissions = true; }],
    ["missing permission row defaults deny", (d: FakeDB) => { d.permissions = []; }],
    ["product scope excludes product", (d: FakeDB) => { d.permissions[0].scope_mode = "products"; d.permissions[0].product_keys_json = JSON.stringify([sameSeries.productKey]); }],
    ["persisted truthy flag is not grant", (d: FakeDB) => { d.permissions[0].can_manage_listing = 2; }],
  ])("unauthorized %s fails before any ensure or writes", async (_label, arrange) => {
    arrange(db());
    await expect(setMibanProductListing(member, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expectNoBusinessWrites();
    expect(db().calls.every(call => call.sql.startsWith("SELECT"))).toBe(true);
    expect(holder.stockEnsures).toBe(0); expect(holder.transactions).toBe(0);
    expect(db().releases).toBe(holder.reads);
  });

  it("cross-series products deny even with a corrupted productKeys grant and zero writes", async () => {
    db().permissions[0].scope_mode = "products";
    db().permissions[0].product_keys_json = JSON.stringify([base.key, crossSeries.productKey]);
    const cross = mibanLimitedProducts.find(p => p.key === crossSeries.productKey)!;
    await expect(setMibanProductListing(member, input({ productKey: cross.key, skuId: cross.skus[0].id }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expectNoBusinessWrites(); expect(holder.stockEnsures).toBe(0);
    expect(db().calls.every(call => call.sql.startsWith("SELECT"))).toBe(true);
  });

  it.each([
    ["revoke capability", (d: FakeDB) => { d.permissions[0].can_manage_listing = 0; }],
    ["disable subject", (d: FakeDB) => { d.suppliers[0].active = 0; }],
    ["remove member", (d: FakeDB) => { d.members = []; }],
    ["remove series", (d: FakeDB) => { d.series = []; }],
  ])("%s after preflight is rechecked under tx locks and does not write", async (_label, arrange) => {
    db().onBegin = () => arrange(db());
    await expect(setMibanProductListing(member, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expectNoBusinessWrites(); expect(db().rollbacks).toBe(1); expect(db().stock[0].is_active).toBe(1);
    expect(db().calls.filter(call => call.inTransaction).some(call => /miban_limited_sku_state|listing_requests/.test(call.sql))).toBe(false);
  });

  it("same UUID retry returns original response even after stock/state changed, but only after authorization", async () => {
    const first = await setMibanProductListing(member, input());
    db().stock[0].stock_qty = 5; db().stock[0].is_active = 1;
    const writeCount = db().writes().length;
    expect(await setMibanProductListing(member, input())).toEqual(first);
    expect(db().writes()).toHaveLength(writeCount); expect(db().audits).toHaveLength(1);
    expect(db().stock[0].stock_qty).toBe(5); expect(db().stock[0].is_active).toBe(1);
    db().permissions[0].can_manage_listing = 0;
    await expect(setMibanProductListing(member, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db().writes()).toHaveLength(writeCount);
  });

  it("revocation after retry preflight forbids returning an old successful response", async () => {
    await setMibanProductListing(member, input());
    const writes = db().writes().length;
    db().onBegin = () => { db().permissions[0].can_manage_listing = 0; };
    await expect(setMibanProductListing(member, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db().writes()).toHaveLength(writes); expect(db().commits).toBe(1);
  });

  it("reused UUID different payload/SKU/product rejects; request namespace is actor-scoped", async () => {
    await setMibanProductListing(member, input());
    await expect(setMibanProductListing(member, input({ isActive: true, expectedIsActive: false }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const otherSku = base.skus[1] ?? base.skus[0];
    if (otherSku.id !== base.skus[0].id) {
      db().stock.push({ product_key: base.key, sku_id: otherSku.id, is_active: 1, stock_qty: 2 });
      await expect(setMibanProductListing(member, input({ skuId: otherSku.id }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    const otherProduct = mibanLimitedProducts.find(p => p.key === sameSeries.productKey)!;
    db().stock.push({ product_key: otherProduct.key, sku_id: otherProduct.skus[0].id, is_active: 1, stock_qty: 2 });
    await expect(setMibanProductListing(member, input({ productKey: otherProduct.key, skuId: otherProduct.skus[0].id }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const response = await setMibanProductListing(admin, input({ expectedIsActive: false }));
    expect(response.isActive).toBe(false);
    expect(db().requests.map(row => row.operator_id)).toEqual([member.id, admin.id]);
    expect(db().audits).toHaveLength(2);
  });

  it.each(["stale expected state", "SQL CAS conflict"])("%s rejects with CONFLICT and no persisted partial writes", async mode => {
    if (mode === "SQL CAS conflict") db().updateConflict = true;
    await expect(setMibanProductListing(member, input({ expectedIsActive: mode === "stale expected state" ? false : true }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db().stock[0].is_active).toBe(1); expect(db().audits).toHaveLength(0); expect(db().requests).toHaveLength(0); expect(db().rollbacks).toBe(1);
  });

  it("zero-stock cannot be listed, but may be unlisted; existing -1 unlimited stock is retained", async () => {
    db().stock[0].stock_qty = 0; db().stock[0].is_active = 0;
    await expect(setMibanProductListing(member, input({ isActive: true, expectedIsActive: false }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expectNoBusinessWrites();
    db().stock[0].is_active = 1;
    expect(await setMibanProductListing(member, input())).toEqual({ success: true, isActive: false, stockQty: 0 });
    db().stock[0].stock_qty = -1;
    expect(await setMibanProductListing(member, input({ isActive: true, expectedIsActive: false, requestId: uuid(2) }))).toEqual({ success: true, isActive: true, stockQty: -1 });
    expect(db().stock[0].commission_enabled).toBe(1);
  });

  it.each(["missing row", "new active SKU with zero stock", "new inactive SKU"])("%s cannot be listed and service never seeds unlimited inventory", async mode => {
    db().stock = [];
    let skuId = base.skus[0].id;
    if (mode !== "missing row") {
      skuId = newSku(mode === "new active SKU with zero stock").id;
      db().stock.push({ product_key: base.key, sku_id: skuId, is_active: 0, stock_qty: 0, commission_enabled: 0 });
    }
    await expect(setMibanProductListing(member, input({ skuId, isActive: true, expectedIsActive: false }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expectNoBusinessWrites();
    expect(db().calls.some(call => /^INSERT.*miban_limited_sku_state/.test(call.sql))).toBe(false);
    expect(db().stock.every(row => row.stock_qty === 0)).toBe(true);
  });

  it("new SKU can be listed only after explicit basics activation and existing positive operating inventory", async () => {
    const added = newSku(true);
    db().stock.push({ product_key: base.key, sku_id: added.id, is_active: 0, stock_qty: 3, commission_enabled: 0 });
    expect(await setMibanProductListing(member, input({ skuId: added.id, isActive: true, expectedIsActive: false }))).toEqual({ success: true, isActive: true, stockQty: 3 });
    expect(db().stock[1].stock_qty).toBe(3); expect(db().stock[1].commission_enabled).toBe(0);
  });

  it("disabled basics SKU cannot be listed despite active inventory, but may be unlisted", async () => {
    overlay({ skus: base.skus.map(sku => ({ ...toProductBasicsSku(sku), active: false })) });
    db().stock[0].is_active = 0;
    await expect(setMibanProductListing(member, input({ isActive: true, expectedIsActive: false }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expectNoBusinessWrites();
    db().stock[0].is_active = 1;
    expect((await setMibanProductListing(member, input())).isActive).toBe(false);
  });

  it.each(["draft", "off_sale"] as const)("template %s cannot be listed even with active basics and stocked inventory", async status => {
    const product = mibanLimitedProducts.find(p => p.status === "draft") ?? base;
    const original = product.status;
    product.status = status;
    db().stock = db().stock.filter(row => row.product_key !== product.key);
    db().stock.push({ product_key: product.key, sku_id: product.skus[0].id, is_active: 0, stock_qty: 10 });
    try {
      await expect(setMibanProductListing(admin, input({ productKey: product.key, skuId: product.skus[0].id, isActive: true, expectedIsActive: false }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expectNoBusinessWrites();
    } finally { product.status = original; }
  });

  it("SKU from another product is rejected, never locks or changes that product's inventory", async () => {
    const product = mibanLimitedProducts.find(p => p.key === crossSeries.productKey)!;
    await expect(setMibanProductListing(member, input({ skuId: product.skus[0].id }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expectNoBusinessWrites();
    expect(db().calls.filter(call => call.inTransaction).some(call => call.sql.includes("miban_limited_sku_state"))).toBe(false);
  });

  it.each(["INSERT INTO miban_product_listing_audits", "INSERT INTO miban_product_listing_requests"])("%s failure atomically rolls back listing, audit and request", async failSql => {
    db().failSql = failSql;
    await expect(setMibanProductListing(member, input())).rejects.toThrow("fake isolated failure");
    expect(db().stock[0].is_active).toBe(1); expect(db().stock[0].updated_by).toBe(99);
    expect(db().requests).toHaveLength(0); expect(db().audits).toHaveLength(0); expect(db().rollbacks).toBe(1);
  });

  it.each(["stockQty", "stock_qty", "commissionEnabled", "commission_enabled", "supplierId", "actorId", "role", "realUser", "priceCny", "updated_by", "image"])("strict listing rejects extra %s before connection/DDL/writes", async field => {
    await expect(setMibanProductListing(member, { ...input(), [field]: 1 } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(holder.reads).toBe(0); expect(holder.transactions).toBe(0); expect(holder.stockEnsures).toBe(0); expect(db().calls).toHaveLength(0);
  });

  it.each([
    { storefront: "wrong" }, { requestId: "not-uuid" }, { productKey: "unknown-product" },
    { skuId: "bad id" }, { isActive: 1 }, { expectedIsActive: undefined },
  ])("invalid input %j fails before any connection", async patch => {
    await expect(setMibanProductListing(member, { ...input(), ...patch } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(holder.reads).toBe(0); expect(holder.stockEnsures).toBe(0); expect(db().calls).toHaveLength(0);
  });

  it("catalog shows only capability union, retains resolved editor records/full SKUs, missing state is off/zero; SELECT only", async () => {
    const added = newSku(false);
    db().basics[0].override_json = JSON.stringify({ ...JSON.parse(db().basics[0].override_json), name: "fake-test-resolved-title" });
    const result = await getMibanProductManagementCatalog(member, { storefront: STORE }, db());
    expect(result.products.every(product => identities.find(identity => identity.productKey === product.productKey)?.seriesKey === seriesKey)).toBe(true);
    const managed = result.products.find(product => product.productKey === base.key)!;
    expect(managed).toMatchObject({ version: 1, name: "fake-test-resolved-title", permissions: { canEditBasics: false, canManageListing: true } });
    expect(managed.baseProduct).toEqual(base); expect(managed.skus).toHaveLength(base.skus.length + 1);
    expect(managed.listingSkus.find(sku => sku.id === added.id)).toEqual({ id: added.id, isActive: false, stockQty: 0 });
    expect(managed.listingSkus[0]).toEqual({ id: base.skus[0].id, isActive: true, stockQty: 8 });
    expect(db().calls.every(call => call.sql.startsWith("SELECT") && !call.sql.includes("FOR UPDATE"))).toBe(true);
    const stockRead = db().calls.find(call => call.sql.includes("FROM miban_limited_sku_state"))!;
    expect(stockRead.values.every(key => result.products.some(product => product.productKey === key))).toBe(true);
    expect(holder.reads).toBe(0); expect(holder.stockEnsures).toBe(0);
  });

  it("catalog filters product scope, false capability and spoofed supplierId cannot elevate; no-permission skips stock query", async () => {
    db().permissions[0].scope_mode = "products"; db().permissions[0].product_keys_json = JSON.stringify([base.key]);
    db().permissions[0].can_edit_basics = 1; db().permissions[0].can_manage_listing = 0;
    const result = await getMibanProductManagementCatalog(member, { storefront: STORE, supplierId: 3 }, db());
    expect(result.products.map(product => product.productKey)).toEqual([base.key]);
    expect(result.products[0].permissions).toEqual({ canEditBasics: true, canManageListing: false });
    const before = db().calls.length;
    expect(await getMibanProductManagementCatalog(member, { storefront: STORE, supplierId: 999 }, db())).toEqual({ products: [] });
    expect(db().calls.slice(before).some(call => call.sql.includes("miban_limited_sku_state"))).toBe(false);
    db().permissions[0].can_edit_basics = 0;
    expect(await getMibanProductManagementCatalog(member, { storefront: STORE }, db())).toEqual({ products: [] });
    expectNoBusinessWrites();
  });

  it("catalog old missing basics/stock safely falls back without DDL, admin receives full catalog without supplier queries", async () => {
    db().missingBasics = true; db().missingStock = true;
    const result = await getMibanProductManagementCatalog(admin, { storefront: STORE });
    expect(result.products).toHaveLength(mibanLimitedProducts.length);
    expect(result.products.every(product => product.version === 0 && product.permissions.canManageListing && product.permissions.canEditBasics)).toBe(true);
    expect(result.products.flatMap(product => product.listingSkus).every(sku => !sku.isActive && sku.stockQty === 0)).toBe(true);
    expect(db().calls.every(call => call.sql.startsWith("SELECT"))).toBe(true);
    expect(db().calls.some(call => call.sql.includes("miban_supplier"))).toBe(false);
    expect(holder.stockEnsures).toBe(0); expect(db().releases).toBe(holder.reads);
  });

  it("missing permission table yields empty management catalog without read-side DDL", async () => {
    db().missingPermissions = true;
    expect(await getMibanProductManagementCatalog(member, { storefront: STORE }, db())).toEqual({ products: [] });
    expect(db().calls.every(call => call.sql.startsWith("SELECT"))).toBe(true); expect(holder.stockEnsures).toBe(0);
  });

  it("schema preserves literal storefront and UUID normalization, strict catalog disallows privilege/stock fields", async () => {
    expect(productListingInputSchema.parse(input()).storefront).toBe(STORE);
    const alphaUuid = "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA";
    expect(productListingInputSchema.parse(input({ requestId: alphaUuid })).requestId).toBe(alphaUuid.toLowerCase());
    expect(productManagementCatalogSchema.parse({ storefront: STORE })).toEqual({ storefront: STORE });
    for (const patch of [{ role: "super_admin" }, { stockQty: 1 }, { supplierId: 0 }, { supplierId: "3" }]) {
      await expect(getMibanProductManagementCatalog(member, { storefront: STORE, ...patch } as any, db())).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(db().calls).toHaveLength(0);
  });

  it("listing DDL is two independent empty tables, no original inventory/order/wallet/coupon changes", () => {
    expect(MIBAN_PRODUCT_LISTING_DDL).toHaveLength(2);
    expect(MIBAN_PRODUCT_LISTING_DDL.every(sql => sql.startsWith("CREATE TABLE IF NOT EXISTS miban_product_listing_"))).toBe(true);
    expect(MIBAN_PRODUCT_LISTING_DDL.join(" ")).not.toMatch(/ALTER|INSERT|UPDATE|stock_qty|commission|wallet|balance|order_id|coupon/i);
    expect(MIBAN_PRODUCT_LISTING_DDL[0]).toContain("PRIMARY KEY (storefront,operator_id,request_id)");
    expect(MIBAN_PRODUCT_LISTING_DDL[1]).toContain("UNIQUE KEY uq_mb_listing_audit_request");
  });
});

// Added security regressions use the actual default role SELECT, not the legacy
// adapter. All prior expect/matchers above are preserved verbatim.
describe("listing default current-role guard", () => {
  it("stale ctx superadmin loses bypass when real role is supplier and membership revoked", async () => {
    holder.db = new FakeDB(); holder.db.members = [];
    await expect(productionSetMibanProductListing({ ...member, role: "super_admin" }, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(holder.db.calls[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    expect(holder.db.writes()).toHaveLength(0);
  });
  it("preflight role revocation is rechecked under actual transaction before basics lock", async () => {
    holder.db = new FakeDB(); holder.db.onBegin = () => { holder.db.currentRoles.set(admin.id, "supplier"); };
    await expect(productionSetMibanProductListing(admin, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    const tx = holder.db.calls.filter((q: any) => q.inTransaction);
    expect(tx[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    expect(tx[1].sql).toContain("miban_product_basics");
    expect(holder.db.requests).toHaveLength(0);
  });
});

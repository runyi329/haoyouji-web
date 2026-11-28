import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";

const isolation = vi.hoisted(() => ({ factory: null as null | (() => Promise<any>), readFactory: null as null | (() => Promise<any>), forbidden: vi.fn(() => { throw new Error("D14_REAL_DATABASE_FORBIDDEN"); }) }));
vi.mock("mysql2", () => ({ default: { createConnection: isolation.forbidden, createPool: isolation.forbidden }, createConnection: isolation.forbidden, createPool: isolation.forbidden }));
vi.mock("mysql2/promise", () => ({ default: { createConnection: isolation.forbidden, createPool: isolation.forbidden }, createConnection: isolation.forbidden, createPool: isolation.forbidden }));
vi.mock("./db", () => ({ getDbConnection: () => isolation.readFactory ? isolation.readFactory() : isolation.forbidden(), getDbTransactionConnection: () => isolation.factory ? isolation.factory() : isolation.forbidden(), getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "d14-isolated-not-production" } }));

import { mibanLimitedProductRouter } from "./miban";
import { reserveMibanLimitedSkuLinesInTransaction, restockMibanLimitedOrderInTransaction } from "./miban-inventory-safety";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { createMibanInventoryService } from "./miban-inventory";
import { MibanInventoryFakeDatabase, inventoryFixtureProduct as product, inventoryFixtureSupplier as supplierId } from "./miban-inventory-fixture";
import { resolveMibanD14StockHandoff } from "../shared/miban-architecture-d14-stock-handoff";
import { supplierCatalog, type SupplierDTO } from "../shared/miban-supplier";
import { resolveMibanProductBasics, toProductBasicsSku } from "../shared/miban-product-basics";
import { prepareD19PhysicalQuotaSave } from "../shared/miban-architecture-d19-physical-quota";
import { d16SpecificationHash } from "./miban-architecture-d16-ready";
import { emptyD11Capabilities } from "../shared/miban-architecture-d11-capabilities";
import { MIBAN_INVENTORY_DDL } from "./miban-inventory-schema";
import { d08ParseDdl } from "./miban-architecture-d08-inspector";

const patchPath = "/home/ubuntu/miban-platform-architecture-implementation-20261128/D14-integration.patch";
const patch = readFileSync(patchPath, "utf8");
const referenceHashes: Record<string, string> = {
  "server/miban.ts": "3b113532089a00e93c34480172887fbca86ee0d5b81334f053613dce50518bef",
  "client/src/pages/miban/LimitedProductsPanel.tsx": "dec952318fc35eb3d0a895ad212745fbb1a2f86b41e674efc9ad155b72852e58",
};
/** Preserve and execute the original exact-hunk checks against fixed private before
 * source. The reference patch is NEVER transpiled or executed. Return only the
 * already-integrated production source for the original source assertions. */
function patchedSource(file: string) {
  let source = readFileSync(`/home/ubuntu/miban-platform-architecture-implementation-20261128/baseline-source/${file}`, "utf8");
  if (createHash("sha256").update(source).digest("hex") !== referenceHashes[file]) throw new Error(`D14 fixed before source SHA mismatch: ${file}`);
  const header = `--- a/${file}\n+++ b/${file}\n`;
  const section = patch.split(header)[1]?.split(/^--- a\//m)[0];
  if (!section) throw new Error(`D14 patch section missing: ${file}`);
  for (const hunk of section.split(/^@@[^\n]*\n/m).slice(1)) {
    const lines = hunk.trimEnd().split("\n");
    const before = lines.filter(line => line.startsWith(" ") || line.startsWith("-")).map(line => line.slice(1)).join("\n");
    const after = lines.filter(line => line.startsWith(" ") || line.startsWith("+")).map(line => line.slice(1)).join("\n");
    if (!source.includes(before) && source.split(after).length === 2) continue; // exact already-integrated hunk
    if (source.split(before).length !== 2) throw new Error(`D14 hunk context not unique: ${before.slice(0, 80)}`);
    source = source.replace(before, after);
  }
  return readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
}
const rootSource = patchedSource("server/miban.ts");
const rootAst = ts.createSourceFile("d14-root.ts", rootSource, ts.ScriptTarget.Latest, true);
function declaration(name: string) {
  const node = rootAst.statements.find(s => ts.isFunctionDeclaration(s) ? s.name?.text === name : ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(rootAst) === name));
  if (!node) throw new Error(`Missing actual declaration ${name}`);
  return node.getText(rootAst).replace(/^export /, "");
}
function procedure() {
  const root = rootAst.statements.find(s => ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(rootAst) === "mibanLimitedProductRouter"));
  let node: ts.PropertyAssignment | undefined;
  function visit(n: ts.Node) { if (ts.isPropertyAssignment(n) && n.name.getText(rootAst) === "adminUpdateSkuState") node = n; ts.forEachChild(n, visit); }
  if (!root) throw new Error("Missing actual limited router"); visit(root);
  if (!node) throw new Error("Missing actual SKU procedure"); return node.getText(rootAst);
}
// Execute original structural helpers on the formal source, but never execute
// extracted source: business cases import the real complete production router.
declaration("closeLimitedStockTransactionConnection"); declaration("mibanAdminProcedure"); procedure();
const actor = { id: 42, role: "super_admin" };
const ctx = (extra: any = {}) => ({ user: actor, realUser: actor, isViewingAs: false, isGuest: false, req: {}, res: {}, ...extra }) as any;
const skuId = product.skus[0].id, key = `${product.key}:${skuId}`;
const identity = { productKey: product.key, skuId };
const fixtureNow = 1800000000000;
// Fictional persisted prerequisite data only. Real D19/D16/D10/D11/D08 guards
// still parse, lock and validate these rows; no guard or service is replaced.
const fixtureSkus = prepareD19PhysicalQuotaSave([], product.skus.map(sku => ({
  ...toProductBasicsSku(sku),
  physicalQuota: { mode: "independent_packaging" as const, allocationKey: `d14-fictional-${sku.id}`, sourceReference: "D14 fictional independent package source", sourceConfirmed: true },
})), actor, product.skus.map(sku => ({ skuId: sku.id, reference: "D14 fictional platform package review" })), fixtureNow);
const fixtureProduct = resolveMibanProductBasics(product, { skus: fixtureSkus }, 1);
const metadataTables = MIBAN_INVENTORY_DDL.map(ddl => d08ParseDdl(ddl, "D14 fictional migrated SQL fixture"));
class D14DB extends MibanInventoryFakeDatabase {
  legacyInfrastructureCalls = 0;
  readonly memberId = "14001";
  readonly capabilityRow = { version: "1", member_id: this.memberId, responsibility: "employee", job_title: "D14 fictional stock operator", capabilities_json: JSON.stringify({ ...emptyD11Capabilities(), inventory: true }), updated_at_ms: fixtureNow };
  readiness: { version: string; count_json: string | null; permit_json: string | null } = { version: "1", count_json: JSON.stringify({ countedAtMs: fixtureNow, recordedAtMs: fixtureNow, sellableQty: 8, responsibleId: String(actor.id), evidenceVersion: "d14-fictional-count-v1", evidenceRef: "D14 fictional count evidence", channelMode: "exclusive", channelExplanation: "D14 fictional independent stock allocation", specificationHash: d16SpecificationHash(fixtureProduct, fixtureProduct.skus[0]), stockVersion: "0" }), permit_json: null };
  override async beginTransaction() {
    await super.beginTransaction();
    this.snapshot.readiness = structuredClone(this.readiness);
  }
  override async execute(raw: string, values: any[] = []): Promise<any> {
    const sql = raw.replace(/\s+/g, " ").trim();
    const result = (rows: any) => { this.calls.push({ sql, values, inTransaction: this.inTransaction }); return [rows, []]; };
    if (sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key" || sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key FOR UPDATE") {
      return result(values[0] === "miban-limited" ? [{ product_key: product.key, version: 1, override_json: JSON.stringify({ skus: fixtureSkus }) }] : []);
    }
    if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return result([]);
    if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(values[0] === supplierId && values[1] === this.roleId ? [{ memberId: this.memberId, active: this.memberActive }] : []);
    if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(values[0] === supplierId && values[1] === String(this.roleId) ? [this.capabilityRow] : []);
    if (sql === "SELECT CAST(version AS CHAR) AS version,count_json,permit_json FROM miban_d16_stock_readiness WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE") return result(values[0] === "miban-limited" && values[1] === supplierId && values[2] === product.key && values[3] === skuId ? [this.readiness] : []);
    if (sql === "UPDATE miban_d16_stock_readiness SET count_json=NULL,version=version+1 WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=?") {
      if (!this.inTransaction) throw new Error("D14_UNLOCKED_READINESS_WRITE");
      if (values[0] !== "miban-limited" || values[1] !== supplierId || values[2] !== product.key || values[3] !== skuId) return result({ affectedRows: 0 });
      this.readiness.count_json = null; this.readiness.version = (BigInt(this.readiness.version) + BigInt(1)).toString(); return result({ affectedRows: 1 });
    }
    if (sql === "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()") {
      this.legacyInfrastructureCalls++;
      return result(metadataTables.flatMap(table => table.columns.map(column => ({ TABLE_NAME: table.name, COLUMN_NAME: column.name, COLUMN_TYPE: column.type, IS_NULLABLE: column.nullable ? "YES" : "NO", COLUMN_DEFAULT: column.defaultValue, EXTRA: [column.auto ? "auto_increment" : "", column.update ? `on update ${column.update}` : ""].filter(Boolean).join(" "), COLLATION_NAME: column.collation }))));
    }
    if (sql === "SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX,NON_UNIQUE,SUB_PART,INDEX_TYPE,IS_VISIBLE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()") return result(metadataTables.flatMap(table => table.indexes.flatMap(index => index.columns.map((column, position) => ({ TABLE_NAME: table.name, INDEX_NAME: index.name, COLUMN_NAME: column, SEQ_IN_INDEX: position + 1, NON_UNIQUE: index.unique ? 0 : 1, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES" })))));
    if (sql === "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'") return result(metadataTables.map(table => ({ TABLE_NAME: table.name, ENGINE: table.engine })));
    if (sql === "SELECT CURRENT_USER() AS identity,@@session.time_zone AS session_timezone,@@global.time_zone AS global_timezone,@@system_time_zone AS system_timezone") return result([{ identity: "d14_fictional_request@localhost", session_timezone: "+00:00", global_timezone: "+00:00", system_timezone: "UTC" }]);
    if (sql.startsWith("UPDATE miban_limited_sku_state SET commission_enabled = ?")) {
      this.calls.push({ sql, values, inTransaction: this.inTransaction });
      if (!this.inTransaction) throw new Error("D14_UNLOCKED_COMMISSION_WRITE");
      const state = this.stocks[`${values[2]}:${values[3]}`];
      if (!state || state.stock_qty !== values[4]) return [{ affectedRows: 0 }, []];
      state.commission_enabled = values[0]; state.updated_by = values[1];
      return [{ affectedRows: 1 }, []];
    }
    return super.execute(raw, values);
  }
}
function actualCaller(db: D14DB, context = ctx()) {
  isolation.factory = async () => db;
  isolation.readFactory = async () => db;
  return mibanLimitedProductRouter.createCaller(context);
}
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function service(db: D14DB) { return createMibanInventoryService({ transactionFactory: async () => db, infrastructureFactory: async () => new D14DB(), now: () => 1800000000000 }); }
const stockInput = (changes = {}) => ({ storefront: "miban-limited", supplierId, ...identity, stockQty: 9, expectedStockQty: 8, expectedVersion: "0", requestId: uuid(1), note: "D14 isolated fictional adjustment", ...changes });

 describe("D14 exact integration, real guards and quantity/version source", () => {
  it.each([{ stockQty: 9, expectedStockQty: 8 }, { isActive: false }, { isActive: true, stockQty: 9, expectedStockQty: 8, commissionEnabled: false }])("legacy inventory/listing/mixed command rejected before DDL or any write %j", async fields => {
    const db = new D14DB(); db.role = "super_admin"; const before = structuredClone(db.stocks);
    await expect(actualCaller(db).adminUpdateSkuState({ ...identity, ...fields })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(db.stocks).toEqual(before); expect(db.legacyInfrastructureCalls).toBe(0);
    expect(db.calls.map(c => c.sql)).toEqual(["SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE"]);
    expect(db.versions).toEqual({}); expect(db.requests).toEqual([]); expect(db.audits).toEqual([]);
  });
  it("real reserve and real cancellation restore quantity A but version advances; stale legacy form cannot overwrite ABA", async () => {
    const db = new D14DB(); db.role = "super_admin";
    // Existing fixture order_deduct is unrelated; create the real linked movement
    // for this cancellation after reserve, with no new guard bypass.
    db.movements = [{ event: "order_deduct", orderId: "100", productKey: product.key, skuId, delta: -1 }];
    await db.beginTransaction();
    await reserveMibanLimitedSkuLinesInTransaction(db, [{ ...identity, quantity: 1 }], bumpMibanStockVersionInTransaction);
    await db.commit(); expect(db.stocks[key].stock_qty).toBe(7);
    await db.beginTransaction();
    await restockMibanLimitedOrderInTransaction(db, { id: 100, userId: actor.id }, actor.id, "D14 fictional cancellation", bumpMibanStockVersionInTransaction);
    await db.commit();
    expect(db.stocks[key].stock_qty).toBe(8); expect(db.versions[key]).toBe("2");
    await expect(actualCaller(db).adminUpdateSkuState({ ...identity, stockQty: 9, expectedStockQty: 8 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(service(db).updateStock(actor, stockInput())).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db.stocks[key].stock_qty).toBe(8); expect(db.requests).toEqual([]); expect(db.versions[key]).toBe("2");
    expect(await service(db).updateStock(actor, stockInput({ expectedVersion: "2", requestId: uuid(2) }))).toEqual({ success: true, version: "3", stockQty: 9 });
    expect(db.audits[0].supplier_id).toBe(supplierId); expect(db.audits[0].observed_at_ms).toBe(1800000000000);
  });
  it("existing unified stock command returns UUID only after current role/member/scope checks and persisted audit", async () => {
    const db = new D14DB(); const supplierActor = { id: 42, role: "supplier" }; const command = service(db);
    const first = await command.updateStock(supplierActor, stockInput());
    expect(await command.updateStock(supplierActor, stockInput())).toEqual(first);
    expect(db.requests).toHaveLength(1); expect(db.audits).toHaveLength(1);
    db.memberActive = 0;
    await expect(command.updateStock(supplierActor, stockInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.requests).toHaveLength(1); expect(db.stocks[key].stock_qty).toBe(9);
    expect(db.audits[0].supplier_id).toBe("9007199254740993");
  });
  it("legacy independent commission still executes actual original write and current-role locking, no quantity/listing/version change", async () => {
    const db = new D14DB(); db.role = "super_admin";
    expect(await actualCaller(db).adminUpdateSkuState({ ...identity, commissionEnabled: false })).toEqual({ success: true, isActive: true, stockQty: 8, commissionEnabled: false });
    expect(db.stocks[key]).toMatchObject({ stock_qty: 8, is_active: 1, commission_enabled: 0 });
    expect(db.calls.filter(c => c.sql.includes("FROM users"))).toHaveLength(2);
    expect(db.calls.filter(c => /^(UPDATE|INSERT)/.test(c.sql)).every(c => c.inTransaction)).toBe(true);
    expect(db.versions).toEqual({}); expect(db.audits).toEqual([]);
  });
  it.each([{ isViewingAs: true }, { realUser: { id: 77 } }, { user: null }])("old endpoint retains本人identity denial before authorization/factories %j", async extra => {
    const db = new D14DB(); db.role = "super_admin";
    await expect(actualCaller(db, ctx(extra)).adminUpdateSkuState({ ...identity, commissionEnabled: false })).rejects.toBeTruthy();
    expect(db.calls).toEqual([]); expect(db.legacyInfrastructureCalls).toBe(0);
  });
  it("stale ctx administrator and preflight-to-work revocation cannot edit commission", async () => {
    const db = new D14DB(); db.role = "supplier";
    await expect(actualCaller(db).adminUpdateSkuState({ ...identity, commissionEnabled: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const later = new D14DB(); later.role = "super_admin"; let begins = 0;
    later.onBegin = () => { if (++begins === 2) later.role = "supplier"; };
    await expect(actualCaller(later).adminUpdateSkuState({ ...identity, commissionEnabled: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(later.stocks[key].commission_enabled).toBe(1); expect(later.calls.filter(c => /^(INSERT|UPDATE)/.test(c.sql))).toEqual([]);
  });
  it("exact UI patch deletes quantity-only and old toggle submissions while preserving independent commission and original imagery", () => {
    const panel = patchedSource("client/src/pages/miban/LimitedProductsPanel.tsx");
    expect(panel).not.toMatch(/const saveSku|const toggleSku|stockInput|onClick=\{saveSku\}|onClick=\{toggleSku\}/);
    expect(panel).toContain("<MibanArchitectureD14StockHandoff");
    for (const name of ["adminUpdateSkuState", "adminUpdateCategoryCommissionState", "commissionEnabled: nextValue", "MibanImage", "cosImg", "adminStockMovements"]) expect(panel).toContain(name);
    const source = readFileSync(new URL("../client/src/pages/miban/miban-architecture-d14-stock-handoff.tsx", import.meta.url), "utf8");
    for (const text of ["trpc.auth.me.useQuery", "trpc.supplier.adminCatalog.useQuery", "<SupplierInventoryPanel", "<SupplierProductManagement", "readOnly={!enabled}", "useState(false)", "catalog.isFetching", "identity.isFetching"]) expect(source).toContain(text);
    expect(source).not.toMatch(/ts-nocheck|as any|\bfetch\(|adminUpdateSkuState|crypto.randomUUID/);
    expect(isolation.forbidden).not.toHaveBeenCalled();
  });
});

describe("D14 real catalog handoff is scope routing, never grants permissions", () => {
  const catalog = supplierCatalog(); const item = catalog.products.find(p => p.productKey === product.key)!;
  const owner: SupplierDTO = { id: 12, name: "fictional owner", active: true, seriesKeys: [item.seriesKey], members: [] };
  it("uses unique current series assignment and string ID without names or commission grant", () => {
    const result = resolveMibanD14StockHandoff({ products: [item], suppliers: [owner] }, product.key, skuId);
    expect(result.kind).toBe("assigned"); if (result.kind === "assigned") expect(result.supplierId).toBe("12");
    expect(result).not.toHaveProperty("canManageInventory");
  });
  it.each([[], [{ ...owner, active: false }], [owner, { ...owner, id: 13 }], [{ ...owner, id: Number.MAX_SAFE_INTEGER + 1 }], [{ ...owner, seriesKeys: [] }]].map(suppliers => ({ suppliers })))("unassigned/inactive/ambiguous/unsafe identity fails closed %j", ({ suppliers }) => {
    expect(resolveMibanD14StockHandoff({ products: [item], suppliers }, product.key, skuId).kind).toBe("manual_review");
  });
  it("duplicate product or unknown SKU never routes from guessed name or brand", () => {
    expect(resolveMibanD14StockHandoff({ products: [item, item], suppliers: [owner] }, product.key, skuId).kind).toBe("manual_review");
    expect(resolveMibanD14StockHandoff({ products: [item], suppliers: [owner] }, product.key, "nonexistent").kind).toBe("manual_review");
  });
});

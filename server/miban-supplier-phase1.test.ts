import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { readFileSync } from "node:fs";
import { transpileModule, ModuleKind, ScriptTarget } from "typescript";
import { resolveSupplierOrderScope, parseSupplierOrderItems, toSupplierOrderDTO, supplierOrdersCsv } from "../shared/miban-supplier";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { authorizeSupplier, createMibanSupplierRouter, snapshotMibanSupplierOrderScope, withSupplierTransaction } from "./miban-supplier";
import { createFulfillmentService } from "./miban-fulfillment";
import { assertMibanOrderNoOpenAftersale } from "./miban-aftersale";
import * as aftersale from "./miban-aftersale";
import { snapshotMibanOrderSeller, assertMibanNewTradeSellerInTransaction } from "./miban-merchant";
import { assertMibanD01NewOrderScope } from "./miban-architecture-d01-new-trade";
import { freezeD30OrderIngredientsInTransaction } from "./miban-architecture-d30";
import { MIBAN_D11_CAPABILITIES_DDL } from "../drizzle/miban-architecture-d11-schema";
import { phase1Admin as admin, phase1Base as base, phase1Context as ctx, phase1Database as originalFixture,
  phase1DynamicId as dynamicId, phase1Line as line, phase1Member as member, phase1Order as order,
  phase1Other as other, phase1Series as seriesKey, phase1Tracking as row } from "./miban-supplier-phase1-fixture";

vi.mock("./db", () => ({
  getDbConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }),
  getDbTransactionConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }),
  getActiveZidingLoginBlock: vi.fn(async () => null), setCurrentIsGuest: vi.fn(),
}));
// Preserve the actual service and all dispute/role/version behavior. Only the
// new phase2 table boundary is injected; actual bridge covers its composition.
vi.mock("./miban-fulfillment", async importOriginal => {
  const actual = await importOriginal<typeof import("./miban-fulfillment")>();
  return { ...actual, createFulfillmentService: (...args: Parameters<typeof actual.createFulfillmentService>) =>
    actual.createFulfillmentService(args[0], args[1], { prepare: vi.fn(async () => {}), sync: vi.fn(async () => {}) }) };
});
// Spy retains the REAL D guard by default; individual rejection injections test fail-closed paths.
const realDispute = assertMibanOrderNoOpenAftersale;
const dispute = vi.spyOn(aftersale, "assertMibanOrderNoOpenAftersale");
/** Extend only this test's fake. Persisted role never comes from a caller/ctx role. */
function fixture() {
  const m = originalFixture();
  const state = m.state as typeof m.state & {
    members: (typeof m.state.members[number] & { id: number })[];
    users: { id: number; role: string }[];
    sellers: { orderId: number; supplierId: number | null; sellerJson: string }[];
    profiles: { supplierId: number; version: number; profileJson: string; reviewedBy: number; reviewedAt: number }[];
    personalGrants: { supplierId: number; userId: number; member_id: string; version: string; responsibility: string; job_title: string; capabilities_json: string; updated_at_ms: number }[];
    logisticsWork: { work_key: string; order_id: string; shipment_version: string; observation: string; status: string; attempts: number; next_attempt_at: number; last_code: string | null; callback_received_at: number | null; created_at: number; updated_at: number }[];
    operationTasks: { task_key: string; order_id: string; category: string; status: string; version: number; updated_at: number }[];
  };
  state.users = [{ id: 10, role: "parent" }, { id: 20, role: "parent" }, { id: 50, role: "parent" }, { id: 99, role: "super_admin" }];
  state.sellers = [];
  state.logisticsWork = [];
  state.operationTasks = [];
  // Explicit fictional fulfillment/export jobs for the two existing employees;
  // never infer grants from ctx role, and keep each grant tied to its membership ID.
  state.members.forEach((employee, index) => { employee.id = index + 1; });
  state.personalGrants = state.members.map(employee => ({
    supplierId: employee.supplierId, userId: employee.userId, member_id: String(employee.id),
    version: "1", responsibility: "employee", job_title: "隔离测试履约与订单导出岗",
    capabilities_json: JSON.stringify({ fulfillment: true, aftersale: false, editBasics: false,
      inventory: false, export: true, financeConfirm: false, fullAddress: true }),
    updated_at_ms: Date.now(),
  }));
  state.profiles = [{ supplierId: 1, version: 1, reviewedBy: 99, reviewedAt: Date.now(), profileJson: JSON.stringify({
    legalName: "隔离测试销售企业", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "隔离测试经营地址",
    qualifications: [{ name: "适用经营资质", reference: "PHASE1-EVIDENCE", validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [] }],
    qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: "fake fixture 核验",
    aftersalesContact: { name: "测试售后", phone: "13800000000", email: "phase1@example.test", serviceHours: "09:00-18:00" },
  }) }];
  const factory = async () => {
    const db = await m.factory(), execute = db.execute.bind(db), connection = m.connections.indexOf(db);
    let inTransaction = false;
    const begin = db.beginTransaction.bind(db), commit = db.commit.bind(db), rollback = db.rollback.bind(db);
    db.beginTransaction = vi.fn(async () => { await begin(); inTransaction = true; });
    db.commit = vi.fn(async () => { await commit(); inTransaction = false; });
    db.rollback = vi.fn(async () => { await rollback(); inTransaction = false; });
    db.execute = vi.fn(async (raw, values = []) => {
      const sql = raw.replace(/\s+/g, " ").trim();
      const b = m.state as typeof state;
      const result = (rows: unknown) => { m.log.push({ connection, sql, values }); return [rows, []]; };
      const sameId = (left: unknown, right: unknown) => String(left) === String(right);
      if (MIBAN_D11_CAPABILITIES_DDL.some(ddl => ddl.replace(/\s+/g, " ").trim() === sql)) {
        if (inTransaction) throw new Error("DDL FORBIDDEN IN BUSINESS TRANSACTION");
        return result({ affectedRows: 0 });
      }
      if (sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key" || sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE")
        return result(b.series.map(s => ({ seriesKey: s.seriesKey, supplierId: s.supplierId == null ? null : String(s.supplierId) })));
      if (sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE")
        return result(b.suppliers.map(s => ({ id: String(s.id), active: s.active })));
      if (sql === "SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=?" || sql === "SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=? FOR UPDATE") return result([]);
      if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE")
        return result(b.suppliers.filter(s => sameId(s.id, values[0])).map(s => ({ ...s, id: String(s.id) })));
      if (sql === "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE") return result(b.suppliers.filter(s => sameId(s.id, values[0])));
      if (sql === "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE")
        return result(b.members.filter(employee => sameId(employee.supplierId, values[0]) && sameId(employee.userId, values[1])));
      if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE")
        return result(b.members.filter(employee => sameId(employee.supplierId, values[0]) && sameId(employee.userId, values[1])).map(employee => ({ memberId: String(employee.id), active: employee.active })));
      if (sql === "SELECT CAST(id AS CHAR) AS memberId,CAST(user_id AS CHAR) AS userId,active FROM miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR UPDATE")
        return result(b.members.filter(employee => sameId(employee.supplierId, values[0])).map(employee => ({ memberId: String(employee.id), userId: String(employee.userId), active: employee.active })));
      if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE")
        return result(b.personalGrants.filter(grant => sameId(grant.supplierId, values[0]) && sameId(grant.userId, values[1])));
      if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return result([]);
      // No invitation, SKU review, exit plan or supervision event is invented.
      if (sql === "SELECT supplier_id FROM miban_d06_invitations WHERE supplier_id=? FOR UPDATE") return result([]);
      if (sql === "SELECT id FROM miban_d13_supervision_cases WHERE supplier_id=? AND block_new_orders=1 LIMIT 1 FOR SHARE") return result([]);
      if (sql === "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE") return result(b.series.filter(s => s.seriesKey === values[0]));
      if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") return result(b.users.filter(u => u.id === values[0]));
      if (sql === "SELECT id,status,refund_status,user_id,order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE" || sql === "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE") return result([]);
      if (sql === "SELECT id,type,status,refund_status,user_id,order_id,supplier_id,version,active_order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result([]);
      if (sql === "SELECT supplier_id AS supplierId,series_key AS seriesKey FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE") return result(b.scopes.filter(row => row.orderId === values[0]));
      if (sql === "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE") return result(b.suppliers.filter(row => sameId(row.id, values[0])));
      if (sql === "SELECT CAST(id AS CHAR) AS id,orderNo,status,trackingCompany,trackingNo,receiverPhone FROM miban_orders WHERE id=? FOR UPDATE")
        return result(b.orders.filter(order => sameId(order.id, values[0])).map(order => ({ ...order, id: String(order.id) })));
      if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id,series_key FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE")
        return result(b.scopes.filter(scope => sameId(scope.orderId, values[0])).map(scope => ({ supplier_id: scope.supplierId == null ? null : String(scope.supplierId), series_key: scope.seriesKey })));
      if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id FROM miban_order_sellers WHERE order_id=? FOR UPDATE")
        return result(b.sellers.filter(seller => sameId(seller.orderId, values[0])).map(seller => ({ supplier_id: seller.supplierId == null ? null : String(seller.supplierId) })));
      if (sql === "SELECT CAST(id AS CHAR) AS id FROM miban_supplier_audit WHERE order_id=? AND action IN ('ship','correct_tracking') ORDER BY id DESC LIMIT 1 FOR UPDATE")
        return result(b.audits.map((audit, index) => ({ audit, id: String(index + 1) })).filter(row => sameId(row.audit[2], values[0]) && ["ship", "correct_tracking"].includes(String(row.audit[3]))).slice(-1).map(row => ({ id: row.id })));
      if (sql === "UPDATE miban_d28_logistics_work SET status='superseded',updated_at=? WHERE order_id=? AND shipment_version<>? AND status<>'superseded'") {
        const changed = b.logisticsWork.filter(work => sameId(work.order_id, values[1]) && work.shipment_version !== values[2] && work.status !== "superseded");
        changed.forEach(work => { work.status = "superseded"; work.updated_at = Number(values[0]); });
        return result({ affectedRows: changed.length });
      }
      if (sql === "UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE order_id=? AND category='logistics_exception' AND task_key LIKE 'd28:%' AND task_key<>? AND status<>'resolved'") {
        const changed = b.operationTasks.filter(task => sameId(task.order_id, values[1]) && task.category === "logistics_exception" && task.task_key.startsWith("d28:") && task.task_key !== values[2] && task.status !== "resolved");
        changed.forEach(task => { task.status = "resolved"; task.version += 1; task.updated_at = Number(values[0]); });
        return result({ affectedRows: changed.length });
      }
      if (sql === "INSERT IGNORE INTO miban_d28_logistics_work (work_key,order_id,shipment_version,observation,status,attempts,next_attempt_at,last_code,callback_received_at,created_at,updated_at) VALUES (?,?,?,'unknown','awaiting_enable',0,?,NULL,NULL,?,?)") {
        if (b.logisticsWork.some(work => work.work_key === values[0])) return result({ affectedRows: 0 });
        b.logisticsWork.push({ work_key: String(values[0]), order_id: String(values[1]), shipment_version: String(values[2]), observation: "unknown", status: "awaiting_enable", attempts: 0, next_attempt_at: Number(values[3]), last_code: null, callback_received_at: null, created_at: Number(values[4]), updated_at: Number(values[5]) });
        return result({ affectedRows: 1 });
      }
      if (sql === "SELECT version,profile_json AS profileJson,reviewed_by AS reviewedBy,reviewed_at AS reviewedAt FROM miban_merchant_profiles WHERE supplier_id=? FOR UPDATE") return result(b.profiles.filter(row => row.supplierId === values[0]));
      if (sql === "INSERT INTO miban_order_sellers (order_id,supplier_id,seller_json,actor_id,captured_at) VALUES (?,?,?,?,?)") {
        if (b.sellers.some(row => row.orderId === values[0])) throw new Error("duplicate immutable seller");
        b.sellers.push({ orderId: Number(values[0]), supplierId: values[1] == null ? null : Number(values[1]), sellerJson: String(values[2]) }); return result({ affectedRows: 1 });
      }
      return execute(raw, values);
    });
    return db;
  };
  return { ...m, get state() { return m.state as typeof state; }, factory };
}
beforeEach(() => {
  dispute.mockReset(); dispute.mockImplementation(realDispute);
  vi.stubEnv("DEV_BYPASS_AUTH", "false");
  vi.stubEnv("KUAIDI100_SUBSCRIPTION_ENABLED", "false");
  vi.stubEnv("MIBAN_FULFILLMENT_SECRET", "isolated-phase1-test-only");
});
async function catalog(m: ReturnType<typeof fixture>) { return getResolvedMibanLimitedProducts(await m.factory()); }
async function plan(m: ReturnType<typeof fixture>, actor = member, rows = [row()]) {
  const service = createFulfillmentService(m.factory, authorizeSupplier);
  const preview = await service.preview(actor, { supplierId: 1, mode: "ship", rows });
  return { service, preview, input: { supplierId: 1, mode: "ship" as const,
    rows: preview.rows.map(r => ({ ...r, revision: r.revision ?? "0".repeat(64) })) } };
}

describe("A trusted dynamic supplier SKU identity", () => {
  it("default shared scope and DTO stay static even if ingredient includes forged catalog/snapshot", async () => {
    const m = fixture(), products = await catalog(m);
    const ingredients = [{ ...line(), resolvedProducts: products, productBasicsSnapshot: products[0],
      brand: base.brand, name: base.detail.title, checkoutGroupKey: base.checkoutGroupKey }];
    expect(resolveSupplierOrderScope(ingredients)).toEqual({ kind: "denied", reason: "unknown" });
    expect(parseSupplierOrderItems(ingredients)).toEqual([]);
    expect(toSupplierOrderDTO(order(100, ingredients)).items).toEqual([]);
  });
  it("recognizes stable dynamic SKU from server reader including inactive historical SKU", async () => {
    const m = fixture(), products = await catalog(m);
    const product = products.find(p => p.key === base.key)!;
    expect(product.skus.find(s => s.id === dynamicId)!.active).toBe(false);
    expect(resolveSupplierOrderScope([line()], products)).toEqual({ kind: "series", seriesKey });
    expect(parseSupplierOrderItems([line()], products)[0]).toMatchObject({
      skuId: dynamicId, name: "当前服务端商品名", skuName: "可信新增规格", quantity: 2, quantityPerOrder: 7,
    });
    expect(toSupplierOrderDTO(order(), products).items).toHaveLength(1);
  });
  it("static brand mapping wins over mutable trusted catalog labels and client group fields", async () => {
    const products = await catalog(fixture());
    const product = products.find(p => p.key === base.key)!;
    product.brand = other.brand; product.checkoutGroupKey = other.checkoutGroupKey;
    expect(resolveSupplierOrderScope([{ ...line(), brand: other.brand, name: other.detail.title,
      checkoutGroupKey: other.checkoutGroupKey }], products)).toEqual({ kind: "series", seriesKey });
  });
  it.each(["forged SKU", "cross-product SKU", "unknown key", "duplicate product", "duplicate SKU", "untrusted new product"])("rejects %s", async kind => {
    const products = await catalog(fixture());
    let ingredients: unknown = [line()];
    if (kind === "forged SKU") ingredients = [{ ...line(), skuId: "invented", productBasicsSnapshot: { skuId: "invented" } }];
    if (kind === "cross-product SKU") ingredients = [{ ...line(), skuId: other.skus[0].id }];
    if (kind === "unknown key") ingredients = [{ ...line(), productKey: "no-such-product" }];
    if (kind === "duplicate product") products.push(structuredClone(products.find(p => p.key === base.key)!));
    if (kind === "duplicate SKU") {
      const p = products.find(p => p.key === base.key)!; p.skus.push(structuredClone(p.skus.find(s => s.id === dynamicId)!));
    }
    if (kind === "untrusted new product") {
      products.push({ ...structuredClone(base), key: "no-such-product" });
      ingredients = [{ ...line(base.skus[0].id), productKey: "no-such-product" }];
    }
    expect(resolveSupplierOrderScope(ingredients, products)).toEqual({ kind: "denied", reason: "unknown" });
    expect(parseSupplierOrderItems(ingredients, products)).toEqual([]);
  });
  it.each([0, -1, 1.5, "2", true, null, undefined, [], Number.MAX_SAFE_INTEGER + 1])("quantity %s must be a numeric positive safe integer", async quantity => {
    const products = await catalog(fixture()), ingredients = [{ ...line(), quantity }];
    expect(resolveSupplierOrderScope(ingredients, products).kind).toBe("denied");
    expect(parseSupplierOrderItems(ingredients, products)).toEqual([]);
  });
  it("same-series products and dynamic SKU resolve uniquely, cross-series/ordinary mixtures do not", async () => {
    const products = await catalog(fixture());
    const same = mibanLimitedProducts.find(p => p.key !== base.key && p.brand === base.brand)!;
    expect(resolveSupplierOrderScope([line(), { ...line(same.skus[0].id), productKey: same.key }], products)).toEqual({ kind: "series", seriesKey });
    expect(resolveSupplierOrderScope([line(), { ...line(other.skus[0].id), productKey: other.key }], products)).toEqual({ kind: "denied", reason: "mixed" });
    expect(resolveSupplierOrderScope([line(), { riceId: 1 }], products)).toEqual({ kind: "denied", reason: "mixed" });
  });
});

describe("A supplier snapshots, workspace and historical assignment", () => {
  it.each([false, true])("current B createOrder resolves dynamic catalog and inserts A scope on same executor; audit failure=%s", async failAudit => {
    const m = fixture();
    if (failAudit) m.setFailAudit();
    const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
    const start = source.indexOf("async function createOrder("), end = source.indexOf("async function createUniqueMibanOrderNo", start);
    expect(start).toBeGreaterThan(-1); expect(end).toBeGreaterThan(start);
    const compiled = transpileModule(source.slice(start, end), { compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ES2020 } }).outputText;
    const getDb = vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); });
    const reader = vi.fn(getResolvedMibanLimitedProducts);
    const createOrder = new Function("drizzle", "getDb", "mibanOrders", "getResolvedMibanLimitedProducts",
      "resolveSupplierOrderScope", "snapshotMibanSupplierOrderScope", "snapshotMibanOrderSeller", "TRPCError", "console",
      "assertMibanD01NewOrderScope", "assertMibanNewTradeSellerInTransaction", "freezeD30OrderIngredientsInTransaction",
      `${compiled};return createOrder;`)(
      (db: unknown) => ({ insert: () => ({ values: async (value: ReturnType<typeof order>) => {
        expect(m.connections).toContain(db); m.state.orders.push(value); return [{ insertId: value.id }];
      } }) }), getDb, {}, reader, resolveSupplierOrderScope, snapshotMibanSupplierOrderScope, snapshotMibanOrderSeller,
      TRPCError, { error: vi.fn(), log: vi.fn() }, assertMibanD01NewOrderScope,
      assertMibanNewTradeSellerInTransaction, freezeD30OrderIngredientsInTransaction);
    const result = withSupplierTransaction(m.factory, db => createOrder(order(300), db));
    if (failAudit) {
      await expect(result).rejects.toThrow("audit failure");
      expect(m.state.orders.some(o => o.id === 300)).toBe(false);
      expect(m.state.scopes.some(s => s.orderId === 300)).toBe(false);
      expect(m.state.sellers.some(s => s.orderId === 300)).toBe(false);
    } else {
      await expect(result).resolves.toBe(300);
      expect(m.state.scopes.find(s => s.orderId === 300)).toMatchObject({ supplierId: 1, seriesKey });
      expect(m.state.sellers.filter(s => s.orderId === 300)).toHaveLength(1);
      expect(JSON.parse(m.state.sellers.find(s => s.orderId === 300)!.sellerJson)).toMatchObject({ supplierId: 1, status: "verified", source: "order_snapshot" });
    }
    expect(reader).toHaveBeenCalledWith(m.connections[0]);
    expect(getDb).not.toHaveBeenCalled();
    expect(new Set(m.log.filter(q => q.sql.includes("miban_product_basics") || q.sql.includes("INSERT INTO miban_supplier_order_scope")).map(q => q.connection)).size).toBe(1);
  });
  it("snapshots dynamic scope using exact physical executor without DDL; duplicate immutable INSERT rolls back", async () => {
    const m = fixture();
    await withSupplierTransaction(m.factory, db => snapshotMibanSupplierOrderScope(db, 300, [line()], 10));
    expect(m.state.scopes.find(s => s.orderId === 300)).toEqual({ orderId: 300, seriesKey, supplierId: 1 });
    expect(m.log.filter(q => q.sql.includes("miban_product_basics"))[0].connection).toBe(0);
    expect(m.log.every(q => !/CREATE TABLE|ALTER TABLE/.test(q.sql))).toBe(true);
    await expect(withSupplierTransaction(m.factory, db => snapshotMibanSupplierOrderScope(db, 300, [line()], 10))).rejects.toThrow("duplicate immutable");
    expect(m.state.scopes.filter(s => s.orderId === 300)).toHaveLength(1);
    expect(m.state.audits).toHaveLength(1);
  });
  it("ordinary snapshot does not open connections or touch supplier/catalog SQL", async () => {
    const m = fixture(), db = await m.factory();
    await snapshotMibanSupplierOrderScope(db, 300, [{ riceId: 1 }], 10);
    expect(m.log).toHaveLength(0);
  });
  it("forged snapshot and mixed series never write order scope", async () => {
    const m = fixture();
    for (const ingredients of [[{ ...line("forged"), productBasicsSnapshot: base }],
      [line(), { ...line(other.skus[0].id), productKey: other.key }]]) {
      await expect(withSupplierTransaction(m.factory, db => snapshotMibanSupplierOrderScope(db, 300, ingredients, 10))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(m.state.scopes.some(s => s.orderId === 300)).toBe(false);
    expect(m.state.audits).toHaveLength(0);
  });
  it("workspace, stats and CSV display dynamic order but exclude forged and mixed orders", async () => {
    const m = fixture();
    m.state.orders.push(order(101, [line("forged")]), order(102, [line(), { ...line(other.skus[0].id), productKey: other.key }]));
    m.state.scopes.push(...[101, 102].map(orderId => ({ orderId, seriesKey, supplierId: 1 })));
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(member));
    const workspace = await caller.workspace({ supplierId: 1 });
    expect(workspace.orders.map(o => o.id)).toEqual([100]);
    expect(workspace.orders[0].items[0].skuName).toBe("可信新增规格");
    expect(workspace.stats).toMatchObject({ orderCount: 1, soldUnits: 14, salesCny: "46.00" });
    expect((await caller.exportOrders({ supplierId: 1 })).csv).toContain("可信新增规格");
    expect(supplierOrdersCsv(workspace.orders)).not.toContain("AA101");
  });
  it("historical dynamic order requires explicit assignment and cannot transfer old supplier ownership", async () => {
    const m = fixture(); m.state.orders.push(order(300));
    const router = createMibanSupplierRouter(m.factory), buyer = router.createCaller(ctx(member)), management = router.createCaller(ctx(admin));
    expect((await management.adminHistory({ supplierId: 1 })).candidates.map(o => o.id)).toEqual([300]);
    expect((await buyer.workspace({ supplierId: 1 })).orders.map(o => o.id)).toEqual([100]);
    expect(await management.adminAssignHistory({ supplierId: 1, orderIds: [300] })).toEqual({ assignedCount: 1 });
    expect((await buyer.workspace({ supplierId: 1 })).orders.map(o => o.id)).toEqual([100, 300]);
    expect(await management.adminAssignHistory({ supplierId: 1, orderIds: [300] })).toEqual({ assignedCount: 0 });
    m.state.series.find(s => s.seriesKey === seriesKey)!.supplierId = 2;
    await expect(management.adminAssignHistory({ supplierId: 2, orderIds: [300] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.state.scopes.find(s => s.orderId === 300)!.supplierId).toBe(1);
    expect((await router.createCaller(ctx({ id: 20, role: "parent" })).workspace({ supplierId: 2 })).orders).toEqual([]);
    expect((await buyer.workspace({ supplierId: 1 })).orders.map(o => o.id)).toEqual([100, 300]);
  });
  it("historical mismatched snapshot and forged SKU are unresolved and cannot be assigned", async () => {
    const m = fixture(); m.state.orders.push(order(300), order(301, [line("forged")]));
    m.state.scopes.push({ orderId: 300, seriesKey: "immutable-other-series", supplierId: null });
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(admin));
    expect(await caller.adminHistory({ supplierId: 1 })).toMatchObject({ candidates: [], unresolvedCount: 2 });
    await expect(caller.adminAssignHistory({ supplierId: 1, orderIds: [300] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.adminAssignHistory({ supplierId: 1, orderIds: [301] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("later supplier allocation does not claim unassigned dynamic scope", async () => {
    const m = fixture(); m.state.series.find(s => s.seriesKey === seriesKey)!.supplierId = null;
    await withSupplierTransaction(m.factory, db => snapshotMibanSupplierOrderScope(db, 300, [line()], 10));
    await createMibanSupplierRouter(m.factory).createCaller(ctx(admin)).adminSave({ id: 1, name: "新名称", active: true, seriesKeys: [seriesKey], userIds: [10] });
    expect(m.state.scopes.find(s => s.orderId === 300)!.supplierId).toBeNull();
    expect(m.log.some(q => q.sql.startsWith("UPDATE miban_supplier_order_scope"))).toBe(false);
  });
  it("snapshot audit failure rolls back exact transaction without partial scope", async () => {
    const m = fixture(); m.setFailAudit();
    await expect(withSupplierTransaction(m.factory, db => snapshotMibanSupplierOrderScope(db, 300, [line()], 10))).rejects.toThrow("audit failure");
    expect(m.state.scopes.some(s => s.orderId === 300)).toBe(false);
    expect(m.connections[0].rollback).toHaveBeenCalledOnce();
  });
  it("revoked member cannot read workspace or CSV before loading any private order", async () => {
    const m = fixture(); m.state.members[0].active = 0;
    const caller = createMibanSupplierRouter(m.factory).createCaller(ctx(member));
    await expect(caller.workspace({ supplierId: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.exportOrders({ supplierId: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.log.some(q => q.sql.includes("FROM miban_orders"))).toBe(false);
  });
});

describe("A fulfillment dynamic SKU and locked dispute guard", () => {
  it("ships trusted inactive historical SKU while holding supplier then order locks until commit", async () => {
    const m = fixture(), { service, preview, input } = await plan(m);
    expect(preview.validCount).toBe(1);
    expect((await service.apply(member, input)).successCount).toBe(1);
    expect(m.state.orders[0].status).toBe("shipped");
    const write = m.log.find(q => q.sql.startsWith("UPDATE miban_orders"))!;
    const queries = m.log.filter(q => q.connection === write.connection);
    expect(queries.findIndex(q => q.sql.includes("FROM miban_suppliers"))).toBeLessThan(queries.findIndex(q => q.sql.includes("FROM miban_orders")));
    expect(queries.some(q => q.sql.includes("miban_product_basics"))).toBe(true);
    expect(dispute).toHaveBeenCalledWith(m.connections[write.connection], 100);
    expect(m.connections[write.connection].commit).toHaveBeenCalledOnce();
  });
  it.each(["forged SKU", "mixed series", "other owner"])("rejects supplier %s without private preview DTO", async kind => {
    const m = fixture();
    if (kind === "forged SKU") m.state.orders[0].ingredients = JSON.stringify([line("forged")]);
    if (kind === "mixed series") m.state.orders[0].ingredients = JSON.stringify([line(), { ...line(other.skus[0].id), productKey: other.key }]);
    if (kind === "other owner") m.state.scopes[0].supplierId = 2;
    const { preview } = await plan(m);
    expect(preview.validCount).toBe(0);
    expect(JSON.stringify(preview)).not.toContain("仅归属商家可见");
    expect(dispute).not.toHaveBeenCalled();
  });
  it("member revoked after clean preview is rechecked before order lock and cannot ship", async () => {
    const m = fixture(), { service, input } = await plan(m);
    m.state.members[0].active = 0; m.log.splice(0);
    await expect(service.apply(member, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.log.some(q => q.sql.includes("FROM miban_orders"))).toBe(false);
    expect(m.state.orders[0].status).toBe("pending");
  });
  it.each([member, admin])("dispute submitted after preview blocks %s shipping after same order lock", async actor => {
    const m = fixture(), { service, input } = await plan(m, actor);
    dispute.mockImplementation(async (db, orderId) => {
      const index = m.connections.indexOf(db as typeof m.connections[number]);
      expect(orderId).toBe(100);
      expect(m.log.some(q => q.connection === index && q.sql.includes("FROM miban_orders o WHERE o.orderNo=? FOR UPDATE"))).toBe(true);
      expect(m.log.some(q => q.connection === index && q.sql.startsWith("UPDATE miban_orders"))).toBe(false);
      throw new TRPCError({ code: "CONFLICT", message: "订单存在未结束售后争议，不能发货" });
    });
    const applied = await service.apply(actor, input);
    expect(applied.successCount).toBe(0);
    expect(applied.results[0].error).toContain("售后争议");
    expect(m.state.orders[0]).toMatchObject({ status: "pending", trackingNo: null, shippedAt: null });
    expect(m.state.audits).toHaveLength(0);
    expect(m.connections.at(-1)!.rollback).toHaveBeenCalledOnce();
    expect(m.log.some(q => q.sql.startsWith("UPDATE miban_orders"))).toBe(false);
  });
  it("open dispute fails preview and missing infrastructure fails closed instead of successful envelope", async () => {
    const m = fixture(), service = createFulfillmentService(m.factory, authorizeSupplier);
    dispute.mockRejectedValueOnce(new TRPCError({ code: "CONFLICT", message: "未结束售后" }));
    expect((await service.preview(member, { supplierId: 1, mode: "ship", rows: [row()] })).validCount).toBe(0);
    dispute.mockRejectedValueOnce(new Error("dispute tables missing"));
    await expect(service.preview(admin, { mode: "ship", rows: [row()] })).rejects.toThrow("dispute tables missing");
    expect(m.state.orders[0].status).toBe("pending");
  });
  it("dispute infrastructure failure on apply has no writes and returns failed row", async () => {
    const m = fixture(), { service, input } = await plan(m);
    dispute.mockRejectedValue(new Error("dispute table missing"));
    expect((await service.apply(member, input)).successCount).toBe(0);
    expect(m.state.audits).toHaveLength(0);
    expect(m.state.orders[0].status).toBe("pending");
  });
  it.each(["audit", "update"])("forced %s failure rolls back shipment and keeps commit empty", async failure => {
    const m = fixture(), { service, input } = await plan(m);
    if (failure === "audit") m.setFailAudit(); else m.setFailUpdate();
    expect((await service.apply(member, input)).successCount).toBe(0);
    expect(m.state.orders[0]).toMatchObject({ status: "pending", shippedAt: null, trackingNo: null, autoConfirmAt: null });
    expect(m.state.audits).toHaveLength(0);
    expect(m.connections.at(-1)!.rollback).toHaveBeenCalledOnce();
    expect(m.connections.at(-1)!.commit).not.toHaveBeenCalled();
  });
  it("concurrent admin and supplier shipping the same dynamic order commits exactly once", async () => {
    const m = fixture(), one = await plan(m), two = await plan(m, admin);
    const results = await Promise.all([one.service.apply(member, one.input), two.service.apply(admin, two.input)]);
    expect(results.map(r => r.successCount).sort()).toEqual([0, 1]);
    expect(m.state.audits).toHaveLength(1);
    expect(m.state.orders[0].status).toBe("shipped");
  });
  it("keeps all shared dynamic inputs opt-in and service calls explicit", () => {
    const supplier = readFileSync(new URL("./miban-supplier.ts", import.meta.url), "utf8");
    const fulfillment = readFileSync(new URL("./miban-fulfillment.ts", import.meta.url), "utf8");
    expect(supplier).toContain("getResolvedMibanLimitedProducts(db)");
    expect(fulfillment).toContain('import { assertMibanOrderNoOpenAftersale } from "./miban-aftersale"');
  });
});

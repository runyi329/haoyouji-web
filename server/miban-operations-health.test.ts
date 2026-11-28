import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
import { createRequire } from "node:module";
vi.mock("./db", () => ({ getDbTransactionConnection: vi.fn(() => { throw new Error("DEFAULT_DB_FORBIDDEN"); }) }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { createMibanOperationsHealthService, createMibanOperationsHealthRouter, type OperationsHealthConnection, type MibanOperationsHealthDependencies } from "./miban-operations-health";
import { mibanOperationsHealthInputSchema } from "../shared/miban-operations-health";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const NOW = Date.parse("2026-11-28T07:00:00.000Z"), BIG = "9007199254740993123";
const databases: Array<{ close(): void }> = [];
afterEach(() => { databases.splice(0).forEach(db => db.close()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const profile = (qualifications: unknown[] = [{ name: "fixture", reference: "PRIVATE_REFERENCE", validFrom: "2026-01-01", validUntil: "2026-12-28", productKeys: ["fiction-sku"] }]) => ({ legalName: "fiction", entityType: "individual", unifiedCreditCode: null, businessAddress: "PRIVATE_ADDRESS", qualifications, qualificationsNotApplicableReason: qualifications.length ? null : "PRIVATE_REASON", reviewStatus: "approved", reviewNote: "PRIVATE_NOTE", aftersalesContact: { name: "PRIVATE_PERSON", phone: "13800138000", email: null, serviceHours: "fiction" } });
function fixture() {
  const sql = new DatabaseSync(":memory:"); databases.push(sql);
  sql.function("UNIX_TIMESTAMP", (v: string) => Date.parse(v) / 1000);
  sql.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT); INSERT INTO users VALUES(1,'super_admin'),(2,'parent'),(3,'supplier');
    CREATE TABLE miban_operation_outbox(event_key TEXT PRIMARY KEY,order_id TEXT,status TEXT,attempts INTEGER,next_attempt_at INTEGER,created_at INTEGER,last_error TEXT);
    CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER);
    CREATE TABLE miban_merchant_profiles(supplier_id INTEGER PRIMARY KEY,version INTEGER,profile_json TEXT,reviewed_by INTEGER,reviewed_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_orders(id TEXT PRIMARY KEY,status TEXT,trackingCompany TEXT,trackingNo TEXT,updatedAt TEXT);
    CREATE TABLE miban_supplier_order_scope(order_id TEXT PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_order_sellers(order_id TEXT PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_operation_tasks(task_key TEXT PRIMARY KEY,order_id TEXT,case_id TEXT,category TEXT,audience TEXT,status TEXT,source_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_operation_inbox(notification_id TEXT,read_at INTEGER);
    CREATE TABLE wallets(asset TEXT,amount TEXT); INSERT INTO wallets VALUES('ETH','0.000000000000000001'),('CNY','9007199254740993.123456789012345678');
    INSERT INTO miban_suppliers VALUES(1,1);`);
  const run = (s: string, values: any[] = []) => sql.prepare(s).run(...values);
  const all = (s: string) => sql.prepare(s).all();
  const trace: string[] = []; let failSource = "", failCode = "ER_NO_SUCH_TABLE", commitFailure = false, rollbackFailure = false, factories = 0;
  const factory = async (): Promise<OperationsHealthConnection> => {
    factories++;
    return {
      async beginTransaction() { trace.push("BEGIN"); sql.exec("BEGIN"); },
      async commit() { trace.push("COMMIT"); if (commitFailure) throw new Error("commit_unknown"); sql.exec("COMMIT"); },
      async rollback() { trace.push("ROLLBACK"); sql.exec("ROLLBACK"); if (rollbackFailure) throw new Error("rollback_unknown"); },
      release() { trace.push("RELEASE"); },
      async execute(original, values = []) {
        trace.push(original);
        if (!original.startsWith("SELECT ")) throw new Error("WRITE_DENIED");
        if (/LIMIT \?|OFFSET \?/.test(original)) throw new Error("BOUND_LIMIT_DENIED");
        if (failSource && original.includes(failSource)) throw Object.assign(new Error("PRIVATE_SQL_PASSWORD_PHONE"), { code: failCode });
        const statement = original.replace(/\s+FOR SHARE\b/g, "").replace(/AS CHAR/g, "AS TEXT");
        try { return [sql.prepare(statement).all(...values), []]; }
        catch (e: any) { if (/no such table/.test(e.message)) e.code = "ER_NO_SUCH_TABLE"; throw e; }
      },
    };
  };
  const logisticsHealth = vi.fn(async () => ({ queryConfigured: false, subscriptionEnabled: false, callbackConfigured: false, balanceStatus: "unknown" as const, lastQuery: null, lastSubscription: null, lastCallback: null, recent: [], storageWarning: null, checkedAt: new Date(NOW).toISOString() }));
  const shipmentCacheOnly = vi.fn(async (_input: unknown) => ({ state: "known" as const, observedAt: NOW, sourceAt: NOW - 1, source: "push" as const, stale: false, carrierCode: "shunfeng", trackingNoMasked: "****7890", carrierState: "2", carrierStateLabel: "物流异常", exception: true }));
  const deps: MibanOperationsHealthDependencies = { connection: factory, now: () => NOW, logisticsHealth, shipmentCacheOnly };
  const service = createMibanOperationsHealthService(deps);
  const addProfile = (id: number, p = profile(), reviewer: number | null = 1) => { run("INSERT INTO miban_merchant_profiles VALUES(?,1,?,?,?,?)", [id, JSON.stringify(p), reviewer, NOW - 1, NOW - 1]); };
  const addEvent = (key: string, status: string, attempts: number, next: number, created = NOW - 100, error = "inbox_write:ER_LOCK_DEADLOCK") => run("INSERT INTO miban_operation_outbox VALUES(?,?,?,?,?,?,?)", [key, BIG, status, attempts, next, created, error]);
  const addShipment = () => { run("INSERT INTO miban_orders VALUES(?,'shipped','顺丰速运','SF1234567890','2026-11-28T06:59:59.000Z')", [BIG]); run("INSERT INTO miban_supplier_order_scope VALUES(?,1)", [BIG]); run("INSERT INTO miban_order_sellers VALUES(?,1)", [BIG]); };
  return { sql, all, run, trace, deps, service, logisticsHealth, shipmentCacheOnly, addProfile, addEvent, addShipment,
    fail(source: string, code = "ER_NO_SUCH_TABLE") { failSource = source; failCode = code; },
    failure(commit: boolean, rollback = false) { commitFailure = commit; rollbackFailure = rollback; }, factories: () => factories };
}
describe("E真实只读健康SQL与动态授权", () => {
  it("genuine empty sections are known zero; missing adapters remain unknown null; all SQL is SELECT", async () => {
    const f = fixture(), before = JSON.stringify(f.all("SELECT * FROM wallets"));
    const d = await f.service.adminHealth({ id: 1, role: "parent" }, {});
    expect(d.notifications.state).toBe("known"); expect(d.notifications.data?.backlog).toBe("0");
    expect(d.refundReview.data?.total).toBe("0"); expect(d.shipments.data?.total).toBe("0");
    expect(d.aftersaleReview).toMatchObject({ state: "unknown", data: null, reason: "not_connected" });
    expect(d.inventory).toMatchObject({ state: "unknown", data: null });
    expect(f.trace.filter(s => !["BEGIN", "COMMIT", "RELEASE"].includes(s)).every(s => s.startsWith("SELECT "))).toBe(true);
    expect(JSON.stringify(f.all("SELECT * FROM wallets"))).toBe(before);
  });
  it.each([2, 3])("current nonadmin %s rejected before private IO despite stale ctx role", async id => {
    const f = fixture(); await expect(f.service.adminHealth({ id, role: "super_admin" }, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.filter(s => s.startsWith("SELECT"))).toHaveLength(1); expect(f.logisticsHealth).not.toHaveBeenCalled(); expect(f.shipmentCacheOnly).not.toHaveBeenCalled();
  });
  it("router rejects guest / viewAs / real actor mismatch before factory, and reads actual current role", async () => {
    const f = fixture(), r = createMibanOperationsHealthRouter(f.deps);
    for (const ctx of [{ user: null }, { user: { id: 1 }, isViewingAs: true }, { user: { id: 1 }, realUser: { id: 2 } }]) await expect(r.createCaller(ctx as any).adminHealth({})).rejects.toThrow();
    expect(f.factories()).toBe(0);
    expect((await r.createCaller({ user: { id: 1, role: "parent" } } as any).adminHealth({})).readOnly).toBe(true);
    f.run("UPDATE users SET role='parent' WHERE id=1");
    await expect(r.createCaller({ user: { id: 1, role: "super_admin" } } as any).adminHealth({})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("outbox counts events not audiences, follows due boundary/exhaustion, keeps requeued pending", async () => {
    const f = fixture();
    f.addEvent("p", "pending", 10, NOW, NOW - 500); f.addEvent("future", "pending", 0, NOW + 1);
    f.addEvent("f1", "failed", 9, NOW); f.addEvent("f2", "failed", 10, NOW); f.addEvent("f3", "failed", 1, NOW + 1); f.addEvent("done", "delivered", 2, NOW);
    f.run("INSERT INTO miban_operation_inbox VALUES('a',NULL),('b',1),('c',NULL)");
    const d = await f.service.adminHealth({ id: 1 }, { pageSize: 1, notificationPage: 2 });
    expect(d.notifications.data).toMatchObject({ pending: "2", failed: "3", due: "2", exhausted: "1", backlog: "5", total: "3", oldestBacklogAt: NOW - 500 });
    expect(d.notifications.data?.items).toHaveLength(1); expect(d.notifications.data?.items[0].orderId).toBe(BIG);
    f.run("UPDATE miban_operation_inbox SET read_at=123"); f.run("UPDATE miban_operation_outbox SET status='pending' WHERE event_key='f2'");
    const next = await f.service.adminHealth({ id: 1 }, {}); expect(next.notifications.data).toMatchObject({ pending: "3", failed: "2", exhausted: "0", backlog: "5", due: "3" });
  });
  it.each(["miban_operation_outbox", "miban_merchant_profiles", "miban_operation_tasks", "miban_orders"])("missing %s is section unknown, not zero; other sections remain truthful", async source => {
    const f = fixture(); f.fail(source); const d = await f.service.adminHealth({ id: 1 }, {});
    const key = source === "miban_operation_outbox" ? "notifications" : source === "miban_merchant_profiles" ? "qualifications" : source === "miban_operation_tasks" ? "refundReview" : "shipments";
    expect(d[key]).toMatchObject({ state: "unknown", data: null, reason: "source_missing" });
    expect(JSON.stringify(d)).not.toContain("PRIVATE_SQL"); expect(d.logisticsService.state).toBe("known");
  });
  it.each(["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT", "ECONNRESET", "PROTOCOL_CONNECTION_LOST"])("transaction safety failure %s aborts before private IO instead of continuing with lost role locks", async code => {
    const f = fixture(); f.fail("miban_operation_outbox", code);
    await expect(f.service.adminHealth({ id: 1 }, {})).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.not.stringContaining("PRIVATE_SQL") });
    expect(f.logisticsHealth).not.toHaveBeenCalled(); expect(f.shipmentCacheOnly).not.toHaveBeenCalled(); expect(f.factories()).toBe(1);
  });
  it("cache adapter private extra fields and fake anomaly are never forwarded", async () => {
    const f = fixture(); f.addShipment();
    f.shipmentCacheOnly.mockResolvedValueOnce({ ...await f.shipmentCacheOnly({}), PRIVATE: "raw tracking" } as any);
    const rejected = await f.service.adminHealth({ id: 1 }, {}); expect(rejected.shipments).toMatchObject({ state: "error", data: null }); expect(JSON.stringify(rejected)).not.toContain("PRIVATE");
    f.shipmentCacheOnly.mockResolvedValueOnce({ ...await f.shipmentCacheOnly({}), carrierState: "3", exception: true } as any);
    const d = await f.service.adminHealth({ id: 1 }, {}); expect(d.shipments.data?.pageExceptions).toBe("0"); expect(d.shipments.data?.items[0].cache.exception).toBe(false);
  });
  it("actual SQL failure / malformed aggregate and storageWarning never turn into successful zero", async () => {
    const f = fixture(); f.fail("miban_operation_outbox", "ER_ACCESS_DENIED_ERROR");
    f.logisticsHealth.mockResolvedValueOnce({ ...await f.logisticsHealth(), storageWarning: "storage failed" } as any);
    const d = await f.service.adminHealth({ id: 1 }, {});
    expect(d.notifications).toMatchObject({ state: "error", data: null }); expect(d.logisticsService).toMatchObject({ state: "unknown", reason: "storage_unreadable", data: null });
  });
  it("qualification inclusive UTC window boundary, future/expired/unverified/corrupt/inactive/no-profile/not-applicable; no private leakage", async () => {
    const f = fixture(); f.run("INSERT INTO miban_suppliers VALUES(2,1),(3,1),(4,1),(5,1),(6,1),(7,0),(8,1),(9,1)");
    f.addProfile(1); f.addProfile(2, profile([{ name: "fixture", reference: "PRIVATE", validFrom: "2026-11-29", validUntil: "2027-01-01", productKeys: [] }]));
    f.addProfile(3, profile([{ name: "fixture", reference: "PRIVATE", validFrom: "2026-01-01", validUntil: "2026-11-27", productKeys: [] }]));
    f.addProfile(4, profile(), null); f.run("INSERT INTO miban_merchant_profiles VALUES(5,1,'{broken',1,?,?)", [NOW, NOW]);
    f.addProfile(6, profile([{ name: "fixture", reference: "PRIVATE", validFrom: "2026-01-01", validUntil: "2026-11-28", productKeys: [] }])); f.addProfile(7); f.addProfile(9, profile([]));
    const d = await f.service.adminHealth({ id: 1 }, {});
    expect(d.qualifications.data?.items.map(i => i.state)).toEqual(["expiring", "not_started", "expired", "unverified", "unknown", "expiring", "inactive", "unknown", "not_applicable"]);
    expect(JSON.stringify(d)).not.toMatch(/PRIVATE|13800138000/);
    const zero = await f.service.adminHealth({ id: 1 }, { qualificationWindowDays: 0 }); expect(zero.qualifications.data?.items[0].state).toBe("valid"); expect(zero.qualifications.data?.items[5].state).toBe("expiring");
  });
  it("merchant total is global with bounded pages, not page category counts", async () => {
    const f = fixture(); for (let i = 2; i <= 57; i++) f.run("INSERT INTO miban_suppliers VALUES(?,1)", [i]);
    const d = await f.service.adminHealth({ id: 1 }, { pageSize: 20, qualificationPage: 3 });
    expect(d.qualifications.data?.total).toBe("57"); expect(d.qualifications.data?.items).toHaveLength(17); expect(d.qualifications.data?.items[0].supplierId).toBe("41");
    expect(f.trace.some(s => s.includes("LIMIT 20 OFFSET 40"))).toBe(true);
  });
  it("reads current shipment under order/actor locks before cache; big IDs stay exact, ownership mismatch stays untrusted", async () => {
    const f = fixture(); f.addShipment(); let held = false;
    f.shipmentCacheOnly.mockImplementationOnce(async input => { held = f.trace.some(s => s.includes("UNIX_TIMESTAMP(updatedAt)*1000") && s.endsWith("FOR SHARE")) && !f.trace.includes("COMMIT"); expect(input).toEqual({ trackingCompany: "顺丰速运", trackingNo: "SF1234567890" }); return { state: "unknown", observedAt: NOW, sourceAt: null, source: null, stale: true, carrierCode: null, trackingNoMasked: null, carrierState: null, carrierStateLabel: "暂无物流状态", exception: false } as any; });
    const d = await f.service.adminHealth({ id: 1 }, {}); expect(held).toBe(true); expect(d.shipments.data).toMatchObject({ total: "1", pageUnknown: "1", pageExceptions: "0" });
    expect(d.shipments.data?.items[0]).toMatchObject({ orderId: BIG, supplierId: "1", ownershipTrusted: true });
    f.run("UPDATE miban_orders SET trackingNo='SFNEW' WHERE id=?", [BIG]); f.run("UPDATE miban_order_sellers SET supplier_id=2");
    const next = await f.service.adminHealth({ id: 1 }, {}); expect(f.shipmentCacheOnly).toHaveBeenLastCalledWith({ trackingCompany: "顺丰速运", trackingNo: "SFNEW" }); expect(next.shipments.data?.items[0].ownershipTrusted).toBe(false);
  });
  it("refund review is explicit existing projection, no money inference from fake positive entry", async () => {
    const f = fixture(); f.run("INSERT INTO miban_operation_tasks VALUES('refund',?,NULL,'refund_review','platform','open',?,?)", [BIG, NOW - 10, NOW - 1]);
    const d = await f.service.adminHealth({ id: 1 }, {}); expect(d.refundReview.data).toMatchObject({ total: "1", interpretation: "persisted_refund_review_projection" });
    expect(d.refundReview.data?.items[0].orderId).toBe(BIG); expect(f.trace.some(s => /wallet|payment|refund_entry/.test(s))).toBe(false);
  });
  it("injected source shares executor and fails closed on writes/DDL/private extra fields", async () => {
    const f = fixture(); const inventory = vi.fn(async (db: any) => { await db.execute("UPDATE wallets SET amount='0'"); return {} as any; });
    const aftersaleReview = vi.fn(async () => ({ state: "known", observedAt: NOW, sourceAt: null, data: { total: "0", page: 1, pageSize: 20, items: [], interpretation: "verified_read_only_source", PRIVATE: "phone" } } as any));
    const d = await createMibanOperationsHealthService({ ...f.deps, inventory, aftersaleReview }).adminHealth({ id: 1 }, {});
    expect(d.inventory).toMatchObject({ state: "error", data: null }); expect(d.aftersaleReview).toMatchObject({ state: "error", data: null }); expect(f.all("SELECT * FROM wallets")[0].amount).toBe("0.000000000000000001"); expect(f.factories()).toBe(1);
  });
  it("inventory provider same-executor verified summary preserves supplier/SKU and does not invent orderId", async () => {
    const f = fixture(); let seen = false;
    const inventory = async (db: any, context: any) => {
      seen = true; expect(context.actorId).toBe(1); await db.execute("SELECT CAST(COUNT(*) AS CHAR) AS total FROM miban_suppliers");
      return { state: "known", observedAt: NOW, sourceAt: NOW - 1, source: "real-inventory-fixture", reason: null,
        data: { total: "2", page: 1, pageSize: 20, interpretation: "verified_read_only_inventory_source", items: [
          { supplierId: BIG, productKey: "fiction-sku", skuId: "sku-1", stockQty: 0, threshold: 3, state: "sold_out", sourceAt: NOW - 1 },
          { supplierId: BIG, productKey: "fiction-sku", skuId: "sku-2", stockQty: 2, threshold: 3, state: "low", sourceAt: NOW - 1 },
        ] } } as any;
    };
    const d = await createMibanOperationsHealthService({ ...f.deps, inventory }).adminHealth({ id: 1 }, {});
    expect(seen).toBe(true); expect(d.inventory.state).toBe("known"); expect(d.inventory.data?.items[0]).toMatchObject({ supplierId: BIG, skuId: "sku-1", state: "sold_out" });
    expect(JSON.stringify(d.inventory)).not.toMatch(/orderId|caseId/); expect(f.factories()).toBe(1);
  });
  it.each([{ stockQty: -1, threshold: 3, state: "low" }, { stockQty: 2, threshold: null, state: "low" }, { stockQty: 3, threshold: 2, state: "low" }, { stockQty: 1, threshold: 3, state: "sold_out" }, { stockQty: 0, threshold: 3, state: "sold_out", orderId: "0" }])("inventory invalid/fake low or fake order %j is error, never false count", async item => {
    const f = fixture(); const inventory = async () => ({ state: "known", observedAt: NOW, sourceAt: null, data: { total: "1", page: 1, pageSize: 20, interpretation: "verified_read_only_inventory_source", items: [{ supplierId: "1", productKey: "fiction-sku", skuId: "sku-1", sourceAt: NOW, ...item }] } } as any);
    expect((await createMibanOperationsHealthService({ ...f.deps, inventory }).adminHealth({ id: 1 }, {})).inventory).toMatchObject({ state: "error", data: null });
  });
  it.each([false, true])("commit ambiguity rollbackFailure=%s never returns read-success or auto retries", async rb => {
    const f = fixture(); f.failure(true, rb); await expect(f.service.adminHealth({ id: 1 }, {})).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: "健康只读事务未能可靠完成，请核对来源；未返回成功数据，不自动重试" }); expect(f.factories()).toBe(1); expect(f.trace.filter(s => s === "COMMIT")).toHaveLength(1); expect(f.trace[f.trace.length - 1]).toBe("RELEASE");
  });
  it("default un-injected network factory fails closed and strict bounded input rejects IDs/mutation payload", async () => {
    await expect(createMibanOperationsHealthService().adminHealth({ id: 1 }, {})).rejects.toThrow("隔离连接");
    for (const input of [{ qualificationWindowDays: -1 }, { qualificationWindowDays: 366 }, { qualificationWindowDays: 0.5 }, { pageSize: 51 }, { shipmentPage: 10001 }, { supplierId: 1 }, { requestId: "uuid" }]) expect(mibanOperationsHealthInputSchema.safeParse(input).success).toBe(false);
    expect(mibanOperationsHealthInputSchema.parse({ qualificationWindowDays: 0 }).qualificationWindowDays).toBe(0);
  });
});

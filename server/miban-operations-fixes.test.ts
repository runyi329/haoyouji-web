import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { initTRPC } from "@trpc/server";
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("B_FIX_DEFAULT_DB_FORBIDDEN"); } }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { createMibanOperationsService, recordMibanOperationEventInTransaction, runMibanOperationsCycle, type OperationsConnection } from "./miban-operations";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const NOW = Date.parse("2026-11-28T10:00:00Z"), ADMIN = { id: 99 }, MERCHANT = { id: 10 };
const UUID = "12345678-1234-4234-8234-123456789abc";
const ruleInput = { expectedVersion: 0, requestId: UUID, shippingHours: 24, aftersaleHours: null };
const databases: Array<{ close(): void }> = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); vi.restoreAllMocks(); });

// This fixture executes the module's actual SQL guards, not a mirror of supplierCurrentGuard.
// Lock suffix translation + a finite transaction queue are SQLite adaptations, not InnoDB proof.
function sqlFixture() {
  const sql = new DatabaseSync(":memory:"); databases.push(sql);
  // Explicit UTC fixture instants only; no local/session-timezone guess.
  sql.function("UNIX_TIMESTAMP", (value: string | null) => value == null ? null : Date.parse(value.includes("T") ? value : value.replace(" ", "T") + "Z") / 1000);
  // SQLite json_extract already returns unquoted scalar strings.
  sql.function("JSON_UNQUOTE", (value: string | null) => value);
  sql.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
    CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER,name TEXT);
    CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER,id INTEGER PRIMARY KEY);
    CREATE TABLE miban_d10_exit_plans(supplier_id INTEGER PRIMARY KEY,version INTEGER,plan_json TEXT,stopped_at_ms INTEGER,updated_at_ms INTEGER);
    CREATE TABLE miban_d11_member_capabilities(supplier_id INTEGER,user_id INTEGER,member_id INTEGER,version INTEGER,responsibility TEXT,job_title TEXT,capabilities_json TEXT,operator_id INTEGER,updated_at_ms INTEGER,PRIMARY KEY(supplier_id,user_id));
    CREATE TABLE miban_orders(id INTEGER PRIMARY KEY,orderNo TEXT,userId INTEGER,status TEXT,createdAt TEXT,updatedAt TEXT,scheduledShipDate TEXT);
    CREATE TABLE miban_supplier_order_scope(order_id INTEGER PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_order_sellers(order_id INTEGER PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_aftersale_cases(id INTEGER PRIMARY KEY,order_id INTEGER,type TEXT,status TEXT,refund_status TEXT,supplier_id INTEGER,version INTEGER,created_at TEXT,updated_at TEXT,user_id INTEGER DEFAULT 50,active_order_id INTEGER,wallet_payments_json TEXT);
    CREATE TABLE miban_aftersale_item_cases(id TEXT PRIMARY KEY,order_id INTEGER,order_no TEXT,user_id INTEGER,supplier_id INTEGER,kind TEXT,status TEXT,version INTEGER,escalated INTEGER,data_json TEXT,created_at_ms INTEGER,updated_at_ms INTEGER);
    CREATE TABLE miban_order_financial_evidence(order_id INTEGER PRIMARY KEY,source_hash TEXT,snapshot_json TEXT,actor_id INTEGER,created_at_ms INTEGER);
    CREATE TABLE miban_aftersale_item_refund_executions(execution_id TEXT,asset_code TEXT,case_id TEXT,order_id INTEGER,user_id INTEGER,amount TEXT,payment_entry_id TEXT,refund_entry_id TEXT,items_json TEXT,actor_id INTEGER,created_at_ms INTEGER,PRIMARY KEY(execution_id,asset_code));
    CREATE TABLE miban_inventory_aftersale_movements(order_id INTEGER,case_id TEXT,execution_id TEXT,direction TEXT,product_key TEXT,sku_id TEXT,quantity INTEGER,supplier_id INTEGER,response_json TEXT);
    CREATE TABLE miban_aftersale_requests(id INTEGER PRIMARY KEY,order_id INTEGER,status TEXT,created_at TEXT);
    CREATE TABLE miban_order_wallet_payments(order_id INTEGER,user_id INTEGER,asset_code TEXT,amount TEXT,refunded INTEGER,refund_entry_id TEXT,UNIQUE(order_id,asset_code));
    CREATE TABLE miban_operation_tasks(task_key TEXT PRIMARY KEY,order_id INTEGER,supplier_id INTEGER,case_id INTEGER,category TEXT,audience TEXT,title TEXT,status TEXT,version INTEGER,assignee_id INTEGER,source_hash TEXT,source_at INTEGER,created_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_operation_outbox(event_key TEXT PRIMARY KEY,order_id INTEGER,event_type TEXT,actor_id INTEGER,input_hash TEXT,payload_json TEXT,status TEXT,attempts INTEGER,last_error TEXT,next_attempt_at INTEGER,created_at INTEGER,delivered_at INTEGER);
    CREATE TABLE miban_operation_inbox(notification_id TEXT PRIMARY KEY,event_key TEXT,order_id INTEGER,recipient_id INTEGER,audience TEXT,supplier_id INTEGER,created_at INTEGER,read_at INTEGER,UNIQUE(event_key,recipient_id,audience));
    CREATE TABLE miban_operation_state(order_id INTEGER PRIMARY KEY,source_hash TEXT,revision INTEGER);
    CREATE TABLE miban_operation_rules(rule_key TEXT PRIMARY KEY,version INTEGER,shipping_hours INTEGER,aftersale_hours INTEGER);
    CREATE TABLE miban_operation_requests(request_key TEXT PRIMARY KEY,input_hash TEXT,response_json TEXT);
    CREATE TABLE miban_operation_audits(id INTEGER PRIMARY KEY AUTOINCREMENT,task_key TEXT,actor_id INTEGER,request_id TEXT,note TEXT,created_at INTEGER);
    CREATE TABLE miban_operation_refund_failures(failure_key TEXT PRIMARY KEY,order_id INTEGER,case_id INTEGER,actor_id INTEGER,input_hash TEXT,failure_code TEXT,created_at INTEGER);
    CREATE TABLE miban_operation_cursor(cursor_key TEXT PRIMARY KEY,last_order_id INTEGER);
    -- D34 owns a real persisted finite cycle. These empty sources mean no inventory
    -- assignment, shipment work or merchant verification; never invented approval.
    CREATE TABLE miban_d34_lease(lease_key TEXT PRIMARY KEY,token TEXT,lease_until_ms INTEGER,run_id TEXT);
    CREATE TABLE miban_d34_cycles(run_id TEXT PRIMARY KEY,token TEXT,status TEXT,started_at_ms INTEGER,ended_at_ms INTEGER,duration_ms INTEGER,error_code TEXT,result_json TEXT);
    CREATE TABLE miban_d34_resources(event_key TEXT PRIMARY KEY,resource_json TEXT);
    CREATE TABLE miban_product_basics(storefront TEXT,product_key TEXT,version INTEGER,override_json TEXT,PRIMARY KEY(storefront,product_key));
    CREATE TABLE miban_supplier_series(series_key TEXT PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_d18_responsibility(supplier_id INTEGER PRIMARY KEY,owner_id INTEGER,review_hours INTEGER,version INTEGER,last_reviewed_at_ms INTEGER,updated_at_ms INTEGER);
    CREATE TABLE miban_d18_events(event_key TEXT PRIMARY KEY,supplier_id INTEGER,product_key TEXT,sku_id TEXT,source_hash TEXT,kind TEXT,status TEXT,version INTEGER,assignee_id INTEGER,last_viewed_at_ms INTEGER,last_handled_at_ms INTEGER,created_at_ms INTEGER,updated_at_ms INTEGER,evidence_json TEXT);
    CREATE TABLE miban_d28_logistics_work(work_key TEXT PRIMARY KEY,order_id INTEGER,status TEXT,next_attempt_at INTEGER);
    CREATE TABLE miban_merchant_profiles(supplier_id INTEGER PRIMARY KEY,version INTEGER,profile_json TEXT,reviewed_by INTEGER,reviewed_at INTEGER,updated_at INTEGER);
    INSERT INTO users VALUES(99,'super_admin'),(10,'parent'),(50,'parent');
    INSERT INTO miban_suppliers VALUES(1,1,'B-FIX supplier');
    INSERT INTO miban_supplier_members VALUES(1,10,1,1);
    -- Explicit fixture role for merchant 10/member 1 only. Real D11 checks current
    -- user, supplier activity and this membership before reading the persisted grant.
    INSERT INTO miban_d11_member_capabilities VALUES(1,10,1,1,'employee','售后待办',
      '{"fulfillment":false,"aftersale":true,"editBasics":false,"inventory":false,"export":false,"financeConfirm":false,"fullAddress":false}',99,1795860000000);
    INSERT INTO miban_orders VALUES(100,'B-FIX-100',50,'packing','2026-11-27 09:00:00','2026-11-27 09:00:00',NULL);
    INSERT INTO miban_supplier_order_scope VALUES(100,1);
    INSERT INTO miban_order_sellers VALUES(100,1);
    INSERT INTO miban_order_wallet_payments VALUES(100,50,'ETH','0.000000000000000001',0,NULL);
  `);
  const run = (s: string, p: any[] = []) => sql.prepare(s).run(...p);
  const all = (s: string, p: any[] = []): any[] => sql.prepare(s).all(...p);
  const trace: Array<{ id: number; sql: string; values: unknown[] }> = [];
  let id = 0, queue = Promise.resolve();
  const factory = async (): Promise<OperationsConnection> => {
    const cid = ++id; let unlock: (() => void) | undefined;
    return {
      async beginTransaction() { const before = queue; queue = new Promise<void>(r => { unlock = r; }); await before; sql.exec("BEGIN"); },
      async commit() { sql.exec("COMMIT"); unlock?.(); unlock = undefined; },
      async rollback() { sql.exec("ROLLBACK"); unlock?.(); unlock = undefined; },
      release() {},
      async execute(original, values = []) {
        trace.push({ id: cid, sql: original, values: [...values] });
        // Model the strict mysql2.execute failure, never silently accept the old SQL.
        if (/\b(?:LIMIT|OFFSET)\s+\?/.test(original)) throw { code: "ER_WRONG_ARGUMENTS", errno: 1210 };
        if (/^CREATE\b/.test(original)) throw new Error("B_FIX_QUERY_DDL_FORBIDDEN");
        let s = original.replace(/\s+FOR (?:UPDATE|SHARE)\b/g, "");
        if (s.startsWith("INSERT INTO miban_operation_cursor")) s = s.replace("INSERT INTO", "INSERT OR REPLACE INTO").replace(/ ON DUPLICATE KEY.*$/, "");
        // Only D34's singleton insert has a no-op duplicate branch; retain its
        // existing token/lease/run instead of replacing a currently held lease.
        if (s === "INSERT INTO miban_d34_lease (lease_key,token,lease_until_ms,run_id) VALUES ('operations',NULL,NULL,NULL) ON DUPLICATE KEY UPDATE lease_key=VALUES(lease_key)") s = "INSERT OR IGNORE INTO miban_d34_lease (lease_key,token,lease_until_ms,run_id) VALUES ('operations',NULL,NULL,NULL)";
        try {
          if (/^SELECT\b/.test(s)) return [all(s, values), []];
          if (/^(?:SAVEPOINT|RELEASE SAVEPOINT|ROLLBACK TO SAVEPOINT)/.test(s)) { sql.exec(s); return [{ affectedRows: 0 }, []]; }
          const r = run(s, values); return [{ affectedRows: Number(r.changes), insertId: Number(r.lastInsertRowid) }, []];
        } catch (e: any) { if (e.message.includes("no such table")) e.code = "ER_NO_SUCH_TABLE"; throw e; }
      },
    };
  };
  const service = createMibanOperationsService({ connection: factory, now: () => NOW });
  const cycle = (limit = 100) => runMibanOperationsCycle({ connection: factory, now: () => NOW, limit });
  async function seedOldEntries() {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    const db = await factory(); await db.beginTransaction();
    try { await recordMibanOperationEventInTransaction(db, { orderId: 100, actorId: 99, eventType: "order_updated", eventKey: "B-FIX:100:1" }); await db.commit(); }
    catch (e) { await db.rollback(); throw e; }
    await cycle();
    const notification = (await service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).items[0];
    expect(notification).toBeDefined(); expect((await service.myTasks(MERCHANT, { supplierId: 1 })).items).toHaveLength(1);
    return notification.id;
  }
  const newCase = (status = "refunded", refundStatus: string | null = "refunded") => run("INSERT INTO miban_aftersale_cases(id,order_id,type,status,refund_status,supplier_id,version,created_at,updated_at) VALUES(1,100,'refund',?,?,1,1,'2026-11-28 09:00:00','2026-11-28 09:00:00')", [status, refundStatus]);
  return { sql, run, all, trace, factory, service, cycle, seedOldEntries, newCase };
}

describe("B修复：实时SQL退款证据授权一致", () => {
  it.each([
    "not_refunded", "missing_entry", "zero_entry", "wrong_buyer", "empty_payments", "one_asset_missing", "zero_amount", "negative_amount", "refund_status_pending", "refund_status_null", "pending_refund_tag", "failed_refund", "cancelled_unproven", "failure_outside_case",
  ])("%s未证明退款：不等worker过滤列表/总数/详情/通知，并禁止标读", async kind => {
    const f = sqlFixture(), noticeId = await f.seedOldEntries();
    f.newCase();
    f.run("UPDATE miban_order_wallet_payments SET refunded=1,refund_entry_id='9007199254740995'");
    if (kind === "not_refunded") f.run("UPDATE miban_order_wallet_payments SET refunded=0");
    if (kind === "missing_entry") f.run("UPDATE miban_order_wallet_payments SET refund_entry_id=NULL");
    if (kind === "zero_entry") f.run("UPDATE miban_order_wallet_payments SET refund_entry_id='0'");
    if (kind === "wrong_buyer") f.run("UPDATE miban_order_wallet_payments SET user_id=10");
    if (kind === "empty_payments") f.run("DELETE FROM miban_order_wallet_payments");
    if (kind === "one_asset_missing") f.run("INSERT INTO miban_order_wallet_payments VALUES(100,50,'CNY','9007199254740993.123456789012345678',1,NULL)");
    if (kind === "zero_amount") f.run("UPDATE miban_order_wallet_payments SET amount='0'");
    if (kind === "negative_amount") f.run("UPDATE miban_order_wallet_payments SET amount='-1'");
    if (kind === "refund_status_pending") f.run("UPDATE miban_aftersale_cases SET refund_status='pending'");
    if (kind === "refund_status_null") f.run("UPDATE miban_aftersale_cases SET refund_status=NULL");
    if (kind === "pending_refund_tag") { f.run("UPDATE miban_aftersale_cases SET status='pending'"); f.run("UPDATE miban_order_wallet_payments SET refunded=0,refund_entry_id=NULL"); }
    if (kind === "failed_refund") f.run("UPDATE miban_aftersale_cases SET status='pending',refund_status='failed'");
    if (kind === "cancelled_unproven") { f.run("DELETE FROM miban_aftersale_cases"); f.run("UPDATE miban_orders SET status='cancelled'"); f.run("UPDATE miban_order_wallet_payments SET refunded=0,refund_entry_id=NULL"); }
    if (kind === "failure_outside_case") { f.run("DELETE FROM miban_aftersale_cases"); f.run("UPDATE miban_order_wallet_payments SET refunded=0,refund_entry_id=NULL"); f.run("INSERT INTO miban_operation_refund_failures VALUES('failure',100,1,99,'hash','ER_FIX',1)"); }
    const start = f.trace.length;
    const tasks = await f.service.myTasks(MERCHANT, { supplierId: 1 });
    expect(tasks.items).toEqual([]); expect(tasks.total).toBe(0);
    await expect(f.service.myTaskDetail(MERCHANT, { supplierId: 1, taskId: "order:100:shipping:0" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const notices = await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 });
    expect(notices.items).toEqual([]); expect(notices.total).toBe(0);
    await expect(f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId: noticeId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.all("SELECT read_at FROM miban_operation_inbox WHERE notification_id=?", [noticeId])[0].read_at).toBeNull();
    expect(f.all("SELECT status FROM miban_operation_tasks WHERE task_key='order:100:shipping:0'")[0].status).toBe("open");
    expect(f.trace.slice(start).some(t => /^INSERT|^CREATE/.test(t.sql))).toBe(false);
    expect((await f.service.notifications(ADMIN, { audience: "platform" })).items).toHaveLength(1);
    expect((await f.service.notifications({ id: 50 }, { audience: "buyer" })).items).toHaveLength(1);
  });
  it("全资产真实退款+refund_status证明关闭才允许历史消息；18位原币和超安全整数entry不取Number", async () => {
    const f = sqlFixture(), id = await f.seedOldEntries(); f.newCase();
    f.run("UPDATE miban_order_wallet_payments SET refunded=1,refund_entry_id='9007199254740995'");
    f.run("INSERT INTO miban_order_wallet_payments VALUES(100,50,'CNY','9007199254740993.123456789012345678',1,'9007199254740996')");
    expect((await f.service.myTasks(MERCHANT, { supplierId: 1 })).total).toBe(1);
    expect((await f.service.myTaskDetail(MERCHANT, { supplierId: 1, taskId: "order:100:shipping:0" })).audits).toEqual([]);
    expect((await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).total).toBe(1);
    expect((await f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId: id })).readAt).toBe(NOW);
    await f.cycle(); expect(f.all("SELECT status FROM miban_operation_tasks WHERE category='shipping'")[0].status).toBe("resolved");
    expect(f.all("SELECT amount FROM miban_order_wallet_payments ORDER BY asset_code").map(p => p.amount)).toEqual(["9007199254740993.123456789012345678", "0.000000000000000001"]);
  });
  it.each(["pending", "replied", "rejected"])("正常%s未介入案件不误封当前商家历史通知", async status => {
    const f = sqlFixture(), id = await f.seedOldEntries(); f.newCase(status, "pending");
    expect((await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).total).toBe(1);
    expect((await f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId: id })).readAt).toBe(NOW);
  });
  it.each(["miban_order_wallet_payments", "miban_aftersale_cases", "miban_aftersale_requests", "miban_operation_refund_failures"])("即时授权缺%s源fail closed，不在query里DDL", async table => {
    const f = sqlFixture(); await f.seedOldEntries(); f.sql.exec(`DROP TABLE ${table}`);
    await expect(f.service.myTasks(MERCHANT, { supplierId: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.trace.some(t => /^CREATE/.test(t.sql))).toBe(false);
  });
});

// Independent connections, no all-transaction queue. Stage each transaction's writes locally;
// force an initial empty-row gap-lock victim while the winner owns the singleton insert.
function ruleFixture(options: { alwaysDeadlock?: boolean; error?: any; at?: string; revoke?: boolean; rollbackFails?: boolean; commitError?: any } = {}) {
  type Request = { request_key: unknown; input_hash: unknown; response_json: unknown };
  let role = "super_admin", rule: any = null, requests: Request[] = [], audits: unknown[][] = [], cid = 0, owner = 0;
  let winnerDone: (() => void) | undefined; const done = new Promise<void>(r => { winnerDone = r; });
  const trace: Array<{ id: number; sql: string; values: unknown[] }> = [];
  let injected = false;
  const factory = async (): Promise<OperationsConnection> => {
    const id = ++cid; let stagedRule: any = null, stagedRequests: Request[] = [], stagedAudits: unknown[][] = [], owns = false;
    const log = (sql: string, values: unknown[] = []) => { trace.push({ id, sql, values }); };
    return {
      async beginTransaction() { log("BEGIN"); },
      async commit() {
        log("COMMIT"); if (options.commitError) throw options.commitError;
        if (stagedRule) rule = stagedRule; requests.push(...stagedRequests); audits.push(...stagedAudits);
        if (owns) { owner = 0; winnerDone?.(); }
      },
      async rollback() {
        log("ROLLBACK"); stagedRule = null; stagedRequests = []; stagedAudits = [];
        if (options.revoke) role = "parent";
        if (options.rollbackFails) throw new Error("ROLLBACK_UNCERTAIN");
        if (owns) { owner = 0; winnerDone?.(); } else if (owner) await done;
      },
      release() { log("RELEASE"); },
      async execute(sql, values = []) {
        log(sql, values);
        if (options.alwaysDeadlock && sql.startsWith("SELECT version FROM")) throw { code: "ER_LOCK_DEADLOCK", errno: 1213 };
        if (!injected && options.error && sql.startsWith(options.at ?? "SELECT version FROM")) { injected = true; throw options.error; }
        if (sql.startsWith("SELECT id,role FROM users")) return [[{ id: 99, role }], []];
        if (sql.startsWith("SELECT version FROM")) return [rule ? [{ version: rule.version }] : [], []];
        if (sql.startsWith("SELECT input_hash,response_json")) return [requests.filter(r => r.request_key === values[0]), []];
        if (sql.startsWith("INSERT INTO miban_operation_rules")) {
          if (owner && owner !== id) throw { code: "ER_LOCK_DEADLOCK", errno: 1213 };
          owner = id; owns = true; stagedRule = { version: values[0], shipping_hours: values[1], aftersale_hours: values[2] };
        } else if (sql.startsWith("UPDATE miban_operation_rules")) stagedRule = { version: values[0], shipping_hours: values[1], aftersale_hours: values[2] };
        else if (sql.startsWith("INSERT INTO miban_operation_audits")) stagedAudits.push([...values]);
        else if (sql.startsWith("INSERT INTO miban_operation_requests")) stagedRequests.push({ request_key: values[0], input_hash: values[1], response_json: values[2] });
        else throw new Error("B_FIX_UNHANDLED_RULE_SQL: " + sql);
        return [{ affectedRows: 1 }, []];
      },
    };
  };
  return { factory, trace, get rule() { return rule; }, get requests() { return requests; }, get audits() { return audits; }, get connections() { return cid; } };
}

describe("B修复：提醒singleton有限安全完整事务重试", () => {
  it("空internal规则双连接同UUID，一连接真实形状1213受害后新事务重读，两个成功只一份审计/request", async () => {
    const f = ruleFixture(), s = createMibanOperationsService({ connection: f.factory, now: () => NOW });
    const [a, b] = await Promise.all([s.adminSaveReminderRule(ADMIN, ruleInput), s.adminSaveReminderRule(ADMIN, ruleInput)]);
    expect(a).toEqual(b); expect(a.version).toBe(1); expect(f.connections).toBe(3);
    expect(f.rule).toEqual({ version: 1, shipping_hours: 24, aftersale_hours: null }); expect(f.requests).toHaveLength(1); expect(f.audits).toHaveLength(1);
    expect(f.trace.filter(t => t.sql === "ROLLBACK")).toHaveLength(1);
    for (const id of [1, 2, 3]) {
      const t = f.trace.filter(t => t.id === id);
      expect(t.findIndex(t => t.sql.includes("FROM users"))).toBeLessThan(t.findIndex(t => t.sql.includes("FROM miban_operation_rules")));
      expect(t.findIndex(t => t.sql.includes("FROM miban_operation_rules"))).toBeLessThan(t.findIndex(t => t.sql.includes("FROM miban_operation_requests")));
      expect(t[t.length - 1].sql).toBe("RELEASE");
    }
    await expect(s.adminSaveReminderRule(ADMIN, { ...ruleInput, shippingHours: 48 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(f.requests).toHaveLength(1); expect(f.audits).toHaveLength(1);
  });
  it("已有singleton规则四连接同UUID重放只一次保存，版本冲突和异内容不重试", async () => {
    const f = ruleFixture(), s = createMibanOperationsService({ connection: f.factory, now: () => NOW });
    await s.adminSaveReminderRule(ADMIN, ruleInput);
    const next = { ...ruleInput, expectedVersion: 1, requestId: "12345678-1234-4234-8234-123456789abd", shippingHours: 48 };
    // Stage one save before four simultaneous replay reads; actual row-lock concurrency is a4's boundary.
    const result = await s.adminSaveReminderRule(ADMIN, next);
    const replays = await Promise.all(Array.from({ length: 4 }, () => s.adminSaveReminderRule(ADMIN, next)));
    expect(replays).toEqual(Array(4).fill(result)); expect(result.version).toBe(2);
    expect(f.requests).toHaveLength(2); expect(f.audits).toHaveLength(2); expect(f.trace.some(t => t.sql === "ROLLBACK")).toBe(false);
    const count = f.connections;
    await expect(s.adminSaveReminderRule(ADMIN, { ...next, shippingHours: 49 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(s.adminSaveReminderRule(ADMIN, { ...next, expectedVersion: 0, requestId: "12345678-1234-4234-8234-123456789abe" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(f.connections).toBe(count + 2); expect(f.requests).toHaveLength(2); expect(f.audits).toHaveLength(2);
  });
  it("审计前deadlock将已staged规则完整回滚，重做仅保存一次，null不是默认时限", async () => {
    const f = ruleFixture({ error: { errno: 1213 }, at: "INSERT INTO miban_operation_audits" });
    const s = createMibanOperationsService({ connection: f.factory, now: () => NOW });
    expect((await s.adminSaveReminderRule(ADMIN, { ...ruleInput, shippingHours: null })).version).toBe(1);
    expect(f.connections).toBe(2); expect(f.rule).toEqual({ version: 1, shipping_hours: null, aftersale_hours: null }); expect(f.requests).toHaveLength(1); expect(f.audits).toHaveLength(1);
  });
  it("连续1213最多三次事务，全部rollback/release，失败不冒充成功", async () => {
    const f = ruleFixture({ alwaysDeadlock: true }), s = createMibanOperationsService({ connection: f.factory });
    await expect(s.adminSaveReminderRule(ADMIN, ruleInput)).rejects.toMatchObject({ code: "ER_LOCK_DEADLOCK", errno: 1213 });
    expect(f.connections).toBe(3); expect(f.trace.filter(t => t.sql === "ROLLBACK")).toHaveLength(3); expect(f.trace.filter(t => t.sql === "RELEASE")).toHaveLength(3); expect(f.rule).toBeNull(); expect(f.requests).toEqual([]); expect(f.audits).toEqual([]);
  });
  it("deadlock后撤role，下一实际事务重授权拒绝，不重放旧管理员授权", async () => {
    const f = ruleFixture({ error: { code: "ER_LOCK_DEADLOCK", errno: 1213 }, revoke: true }), s = createMibanOperationsService({ connection: f.factory });
    await expect(s.adminSaveReminderRule(ADMIN, ruleInput)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.connections).toBe(2); expect(f.rule).toBeNull(); expect(f.trace.filter(t => t.id === 2 && t.sql.includes("miban_operation_rules"))).toEqual([]);
  });
  it.each([
    { name: "1205 lock timeout", error: { code: "ER_LOCK_WAIT_TIMEOUT", errno: 1205 } },
    { name: "duplicate key", error: { code: "ER_DUP_ENTRY", errno: 1062 } },
    { name: "connection failure", error: { code: "ECONNRESET" } },
  ])("$name不是安全deadlock，不自动重试", async ({ error }) => {
    const f = ruleFixture({ error }), s = createMibanOperationsService({ connection: f.factory });
    await expect(s.adminSaveReminderRule(ADMIN, ruleInput)).rejects.toBe(error); expect(f.connections).toBe(1); expect(f.rule).toBeNull();
  });
  it("rollback不确定即使1213也不重试", async () => {
    const error = { code: "ER_LOCK_DEADLOCK", errno: 1213 }, f = ruleFixture({ error, rollbackFails: true });
    await expect(createMibanOperationsService({ connection: f.factory }).adminSaveReminderRule(ADMIN, ruleInput)).rejects.toBe(error); expect(f.connections).toBe(1);
  });
  it("COMMIT阶段错误包括1213不能自动重试或报告成功", async () => {
    const error = { code: "ER_LOCK_DEADLOCK", errno: 1213 }, f = ruleFixture({ commitError: error });
    await expect(createMibanOperationsService({ connection: f.factory }).adminSaveReminderRule(ADMIN, ruleInput)).rejects.toBe(error); expect(f.connections).toBe(1); expect(f.rule).toBeNull(); expect(f.audits).toEqual([]);
  });
});

describe("B修复：execute安全有限整数字面量分页", () => {
  it("系统actor0仅内部hook，不能用规则/查询服务获得API授权", async () => {
    const f = sqlFixture();
    await expect(f.service.adminSaveReminderRule({ id: 0 }, ruleInput)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(f.service.adminTasks({ id: 0 }, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(f.service.notifications({ id: 0 }, { audience: "buyer" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace).toEqual([]); expect(f.all("SELECT * FROM miban_operation_rules")).toEqual([]);
  });
  it("任务/通知分页、scan及wrap、worker候选/管理员补偿均不用LIMIT?，其它值仍绑定", async () => {
    const f = sqlFixture(); await f.seedOldEntries();
    for (const page of [1, 2, 100000]) {
      const tasks = await f.service.myTasks(MERCHANT, { supplierId: 1, page, pageSize: 100, status: "open", category: "shipping" });
      expect(tasks.total).toBe(1); expect(tasks.items).toHaveLength(page === 1 ? 1 : 0);
      const notices = await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1, page, pageSize: 100, unreadOnly: true });
      expect(notices.total).toBe(1); expect(notices.items).toHaveLength(page === 1 ? 1 : 0);
    }
    await f.cycle(500); // cursor wrap around to id 100
    f.run("UPDATE miban_operation_outbox SET status='failed',attempts=10,next_attempt_at=0");
    f.run("DELETE FROM miban_operation_inbox");
    expect((await f.service.adminRetryNotifications(ADMIN, { limit: 500 })).delivered).toBe(1);
    const paginated = f.trace.filter(t => /\bLIMIT\b/.test(t.sql));
    expect(paginated.length).toBeGreaterThan(10); expect(paginated.every(t => !/\b(?:LIMIT|OFFSET)\s+\?/.test(t.sql))).toBe(true);
    expect(f.trace.some(t => t.sql.endsWith("LIMIT 100 OFFSET 9999900"))).toBe(true);
    expect(f.trace.find(t => t.sql.includes("t.category=?") && t.sql.includes("LIMIT"))?.values).toEqual([1, "shipping", "open"]);
    expect(f.trace.find(t => t.sql.includes("n.read_at IS NULL") && t.sql.includes("LIMIT"))?.values).toEqual([10, "supplier", 1]);
    expect(f.trace.filter(t => t.sql.startsWith("SELECT id FROM miban_orders WHERE id>?")).map(t => t.values)).toContainEqual([0]);
    expect(f.trace.filter(t => t.sql.includes("next_attempt_at<=?")).every(t => t.values.length === 1 && t.values[0] === NOW)).toBe(true);
  });
  it.each([0, -1, 1.5, 501, Infinity, NaN, "100; DROP TABLE users"])("非法周期limit=%s在factory前拒绝，不字符串插值", async limit => {
    const factory = vi.fn(async (): Promise<OperationsConnection | null> => { throw new Error("MUST_NOT_REACH_DB"); });
    await expect(runMibanOperationsCycle({ connection: factory, limit: limit as number })).rejects.toThrow(); expect(factory).not.toHaveBeenCalled();
  });
  it.each([{ page: 0 }, { page: 100001 }, { page: 1.5 }, { pageSize: 0 }, { pageSize: 101 }, { pageSize: "20 OFFSET 0;--" }, { page: Infinity }])("非法分页%j在factory前拒绝", async patch => {
    const factory = vi.fn(async (): Promise<OperationsConnection | null> => { throw new Error("MUST_NOT_REACH_DB"); }), s = createMibanOperationsService({ connection: factory });
    await expect(s.myTasks(MERCHANT, { supplierId: 1, ...patch })).rejects.toThrow();
    await expect(s.notifications(MERCHANT, { audience: "supplier", supplierId: 1, ...patch })).rejects.toThrow(); expect(factory).not.toHaveBeenCalled();
  });
});


describe("phase3 fixture：新case真实SQL即时隔离", () => {
  const insertItemCase = (f: ReturnType<typeof sqlFixture>, change: Record<string, unknown> = {}) => {
    const row = { id: "20", order_id: 100, order_no: "B-FIX-100", user_id: 50, supplier_id: 1,
      kind: "partial_refund", status: "pending", version: 1, escalated: 0,
      data_json: JSON.stringify({ items: [{ lineKey: "fixture-line", quantity: 1 }], executionId: UUID }),
      created_at_ms: NOW - 1000, updated_at_ms: NOW, ...change };
    f.run("INSERT INTO miban_aftersale_item_cases VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", Object.values(row));
  };
  it.each([
    { name: "pending缺冻结源", change: {} },
    { name: "refunded仅终局标签", change: { status: "refunded" } },
    { name: "received仅运单标签", change: { status: "received", data_json: JSON.stringify({ items: [], executionId: UUID, replacementTracking: { company: "SF", number: "NEW-PARCEL" } }) } },
    { name: "rejected但已介入", change: { status: "rejected", escalated: 1 } },
    { name: "rejected错买家", change: { status: "rejected", user_id: 10 } },
    { name: "rejected错商家", change: { status: "rejected", supplier_id: 2 } },
    { name: "未知新case状态", change: { status: "corrupt" } },
  ])("$name不等worker就隐藏旧商家列表/总数/详情/通知且不能标读", async ({ change }) => {
    const f = sqlFixture(), notificationId = await f.seedOldEntries(); insertItemCase(f, change);
    const start = f.trace.length;
    expect(await f.service.myTasks(MERCHANT, { supplierId: 1 })).toMatchObject({ items: [], total: 0 });
    await expect(f.service.myTaskDetail(MERCHANT, { supplierId: 1, taskId: "order:100:shipping:0" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).toMatchObject({ items: [], total: 0 });
    await expect(f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.all("SELECT read_at FROM miban_operation_inbox WHERE notification_id=?", [notificationId])[0].read_at).toBeNull();
    const trace = f.trace.slice(start), candidates = trace.filter(t => t.sql.startsWith("SELECT DISTINCT"));
    expect(candidates).toHaveLength(3);
    for (const candidate of candidates) {
      expect(candidate.sql).toContain("JOIN miban_aftersale_item_cases ic");
      expect(candidate.sql).toContain("LIMIT 501"); expect(candidate.values).toEqual([1]);
      expect(trace.some(t => t.id === candidate.id && t.sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE")).toBe(true);
    }
    expect(trace.some(t => /^(CREATE|INSERT|UPDATE)/.test(t.sql))).toBe(false);
    expect((await f.service.notifications(ADMIN, { audience: "platform" })).total).toBe(1);
    expect((await f.service.notifications({ id: 50 }, { audience: "buyer" })).total).toBe(1);
  });
  it("同商家已拒绝新case不误封；候选核验和NOT EXISTS SQL仍实际执行", async () => {
    const f = sqlFixture(), notificationId = await f.seedOldEntries(); insertItemCase(f, { status: "rejected" });
    const start = f.trace.length;
    expect((await f.service.myTasks(MERCHANT, { supplierId: 1 })).total).toBe(1);
    expect((await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).total).toBe(1);
    expect((await f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId })).readAt).toBe(NOW);
    expect(f.trace.slice(start).some(t => t.sql.includes("NOT EXISTS (SELECT 1 FROM miban_aftersale_item_cases ic"))).toBe(true);
    expect(f.trace.slice(start).some(t => t.sql === "SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR SHARE")).toBe(true);
  });
  it.each(["miban_aftersale_item_cases"])("新source缺%s fail closed且不在查询补DDL", async table => {
    const f = sqlFixture(), notificationId = await f.seedOldEntries(); insertItemCase(f, { status: "refunded" }); f.sql.exec(`DROP TABLE ${table}`);
    const start = f.trace.length;
    await expect(f.service.myTasks(MERCHANT, { supplierId: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.trace.slice(start).some(t => /^(CREATE|INSERT|UPDATE)/.test(t.sql))).toBe(false);
  });
  it("证据表缺失按A契约返回unknown并隔离，终局标签不能冒充verified", async () => {
    const f = sqlFixture(), notificationId = await f.seedOldEntries(); insertItemCase(f, { status: "refunded" }); f.sql.exec("DROP TABLE miban_order_financial_evidence");
    const start = f.trace.length;
    expect(await f.service.myTasks(MERCHANT, { supplierId: 1 })).toMatchObject({ items: [], total: 0 });
    expect(await f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).toMatchObject({ items: [], total: 0 });
    await expect(f.service.markRead(MERCHANT, { audience: "supplier", supplierId: 1, notificationId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.slice(start).some(t => /^(CREATE|INSERT|UPDATE)/.test(t.sql))).toBe(false);
  });
  it("501个独立候选在分页/总数前fail closed，不以未核验页面冒充完整范围", async () => {
    const f = sqlFixture();
    for (let n = 101; n <= 601; n++) {
      f.run("INSERT INTO miban_orders VALUES(?,?,50,'packing','2026-11-27 09:00:00','2026-11-27 09:00:00',NULL)", [n, `ITEM-CANDIDATE-${n}`]);
      insertItemCase(f, { id: String(n), order_id: n, status: "rejected" });
      f.run("INSERT INTO miban_operation_tasks(task_key,order_id,supplier_id,audience) VALUES(?,?,1,'supplier')", [`item-task-${n}`, n]);
      f.run("INSERT INTO miban_operation_inbox(notification_id,event_key,order_id,recipient_id,audience,supplier_id) VALUES(?,?,?,10,'supplier',1)", [`item-inbox-${n}`, `item-event-${n}`, n]);
    }
    await expect(f.service.myTasks(MERCHANT, { supplierId: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(f.service.notifications(MERCHANT, { audience: "supplier", supplierId: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.trace.filter(t => t.sql.startsWith("SELECT DISTINCT"))).toHaveLength(2);
    expect(f.trace.some(t => t.sql.startsWith("SELECT COUNT(*)") || t.sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE")).toBe(false);
  });
});

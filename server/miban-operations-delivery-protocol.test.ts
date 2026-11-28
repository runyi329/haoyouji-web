import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { initTRPC } from "@trpc/server";
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("DELIVERY_PROTOCOL_DEFAULT_DB_FORBIDDEN"); } }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { recordMibanOperationEventInTransaction, runMibanOperationsCycle, type OperationsConnection } from "./miban-operations";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const NOW = Date.parse("2026-11-28T10:00:00Z"), KEY = "protocol:100:1";
const databases: Array<{ close(): void }> = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); vi.restoreAllMocks(); });
type Options = {
  savepointError?: any; supportsSavepoint?: boolean; inboxError?: any; failOnce?: boolean;
  rollbackFails?: boolean; commitFailure?: "before_delivery" | "after_delivery" | "before_failure";
  lateSavepointError?: boolean;
};

// Executes actual module SQL in an in-memory SQLite DB, with recorded InnoDB lock suffixes.
// It models execute-only mysql2 error shapes + transaction boundaries, NOT real MySQL locking.
function fixture(options: Options = {}) {
  const sql = new DatabaseSync(":memory:"); databases.push(sql);
  // Explicit UTC fixture instants only; no local/session-timezone guess.
  sql.function("UNIX_TIMESTAMP", (value: string | null) => value == null ? null : Date.parse(value.includes("T") ? value : value.replace(" ", "T") + "Z") / 1000);
  sql.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
    CREATE TABLE miban_suppliers(id INTEGER PRIMARY KEY,active INTEGER);
    CREATE TABLE miban_supplier_members(supplier_id INTEGER,user_id INTEGER,active INTEGER);
    CREATE TABLE miban_orders(id INTEGER PRIMARY KEY,orderNo TEXT,userId INTEGER,status TEXT,createdAt TEXT,updatedAt TEXT,scheduledShipDate TEXT);
    CREATE TABLE miban_supplier_order_scope(order_id INTEGER PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_order_sellers(order_id INTEGER PRIMARY KEY,supplier_id INTEGER);
    CREATE TABLE miban_aftersale_cases(id INTEGER PRIMARY KEY,order_id INTEGER,type TEXT,status TEXT,refund_status TEXT,supplier_id INTEGER,version INTEGER,created_at TEXT,updated_at TEXT);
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
    CREATE TABLE miban_operation_refund_failures(failure_key TEXT PRIMARY KEY,order_id INTEGER,case_id INTEGER,actor_id INTEGER,input_hash TEXT,failure_code TEXT,created_at INTEGER);
    CREATE TABLE miban_operation_cursor(cursor_key TEXT PRIMARY KEY,last_order_id INTEGER);
    INSERT INTO users VALUES(99,'super_admin'),(10,'parent'),(50,'parent');
    INSERT INTO miban_suppliers VALUES(1,1);
    INSERT INTO miban_supplier_members VALUES(1,10,1);
    INSERT INTO miban_orders VALUES(100,'B-PROTOCOL-100',50,'packing','2026-11-27 09:00:00','2026-11-27 09:00:00',NULL);
    INSERT INTO miban_supplier_order_scope VALUES(100,1);
    INSERT INTO miban_order_sellers VALUES(100,1);
    INSERT INTO miban_order_wallet_payments VALUES(100,50,'ETH','0.000000000000000001',0,NULL);
  `);
  const run = (s: string, p: any[] = []) => sql.prepare(s).run(...p);
  const all = (s: string, p: any[] = []): any[] => sql.prepare(s).all(...p);
  const trace: Array<{ id: number; sql: string; values: unknown[] }> = [];
  let id = 0, queue = Promise.resolve(), fail = !!options.inboxError, commitFailed = false;
  let afterRollback: (() => Promise<void> | void) | undefined;
  const factory = async (): Promise<OperationsConnection> => {
    const cid = ++id; let unlock: (() => void) | undefined, active = false, unsupported = false, inboxFailure = false, inserts = 0, delivered = false, failed = false, rolledBack = false;
    const log = (s: string, values: unknown[] = []) => trace.push({ id: cid, sql: s, values: [...values] });
    const finish = () => { unlock?.(); unlock = undefined; };
    return {
      async beginTransaction() { const before = queue; queue = new Promise<void>(r => { unlock = r; }); await before; log("BEGIN"); sql.exec("BEGIN"); active = true; },
      async commit() {
        log("COMMIT");
        const mode = !commitFailed && options.commitFailure;
        if (mode === "before_delivery" && delivered || mode === "before_failure" && failed) { commitFailed = true; throw { code: "ER_LOCK_DEADLOCK", errno: 1213, message: "COMMIT_UNCERTAIN" }; }
        sql.exec("COMMIT"); active = false; finish();
        if (mode === "after_delivery" && delivered) { commitFailed = true; throw { code: "ECONNRESET", message: "COMMIT_REPLY_LOST" }; }
      },
      async rollback() {
        log("ROLLBACK"); if (active) { sql.exec("ROLLBACK"); active = false; } finish(); rolledBack = true;
        if (options.rollbackFails && unsupported && inboxFailure) throw new Error("ROLLBACK_UNCERTAIN");
      },
      async end() {
        log("END"); finish();
        if (rolledBack && unsupported && inboxFailure && afterRollback) { const hook = afterRollback; afterRollback = undefined; await hook(); }
      },
      async execute(original, values = []) {
        log(original, values);
        if (/\b(?:LIMIT|OFFSET)\s+\?/.test(original)) throw { code: "ER_WRONG_ARGUMENTS", errno: 1210 };
        if (/^CREATE\b/.test(original)) throw new Error("DELIVERY_PROTOCOL_DDL_FORBIDDEN");
        if (original.startsWith("SAVEPOINT") && !options.supportsSavepoint) { unsupported = true; throw options.savepointError ?? { code: "ER_UNSUPPORTED_PS", errno: 1295 }; }
        if (original.startsWith("RELEASE SAVEPOINT") && options.lateSavepointError) throw { code: "ER_UNSUPPORTED_PS", errno: 1295 };
        if (original.startsWith("INSERT INTO miban_operation_inbox")) {
          inserts += 1;
          if (fail && inserts === 2) { inboxFailure = true; if (options.failOnce) fail = false; throw options.inboxError; }
        }
        if (original.startsWith("UPDATE miban_operation_outbox") && original.includes("status='delivered'")) delivered = true;
        if (original.startsWith("UPDATE miban_operation_outbox") && original.includes("status='failed'")) failed = true;
        let s = original.replace(/\s+FOR (?:UPDATE|SHARE)\b/g, "");
        if (s.startsWith("INSERT INTO miban_operation_cursor")) s = s.replace("INSERT INTO", "INSERT OR REPLACE INTO").replace(/ ON DUPLICATE KEY.*$/, "");
        try {
          if (/^SELECT\b/.test(s)) return [all(s, values), []];
          if (/^(?:SAVEPOINT|RELEASE SAVEPOINT|ROLLBACK TO SAVEPOINT)/.test(s)) { sql.exec(s); return [{ affectedRows: 0 }, []]; }
          const r = run(s, values); return [{ affectedRows: Number(r.changes), insertId: Number(r.lastInsertRowid) }, []];
        } catch (e: any) { if (e.message.includes("no such table")) e.code = "ER_NO_SUCH_TABLE"; throw e; }
      },
    };
  };
  const cycle = (at = NOW, authorizeAdmin?: { id: number }) => runMibanOperationsCycle({ connection: factory, now: () => at, authorizeAdmin });
  const seed = async () => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    const db = await factory(); await db.beginTransaction();
    try { await recordMibanOperationEventInTransaction(db, { orderId: 100, actorId: 99, eventType: "order_updated", eventKey: KEY }); await db.commit(); }
    catch (e) { await db.rollback(); throw e; } finally { await db.end?.(); }
  };
  return { run, all, trace, factory, seed, cycle, setFail: (value: boolean) => { fail = value; }, afterRollback: (hook: () => Promise<void> | void) => { afterRollback = hook; } };
}
const writeError = { code: "ER_SIGNAL_EXCEPTION", errno: 1644, message: "PRIVATE SQL / phone must never persist" };
const event = (f: ReturnType<typeof fixture>) => f.all("SELECT * FROM miban_operation_outbox WHERE event_key=?", [KEY])[0];
const inbox = (f: ReturnType<typeof fixture>) => f.all("SELECT * FROM miban_operation_inbox");
const retry = (f: ReturnType<typeof fixture>) => f.all("SELECT * FROM miban_operation_tasks WHERE category='notification_retry'");

describe("B投递协议：仅首SAVEPOINT明确1295降级", () => {
  it.each([{ code: "ER_UNSUPPORTED_PS", errno: 1295 }, { code: "ER_UNSUPPORTED_PS" }, { errno: 1295 }])("execute-only %j全部收件箱与delivered同事务commit，不写假失败", async savepointError => {
    const f = fixture({ savepointError }); await f.seed(); const db = await f.factory(); expect("query" in db).toBe(false); await db.end?.();
    expect((await f.cycle()).delivered).toBe(1); expect(inbox(f)).toHaveLength(3); expect(event(f)).toMatchObject({ status: "delivered", attempts: 1, last_error: null }); expect(retry(f)).toEqual([]);
    const attempt = f.trace.find(t => t.sql.startsWith("SAVEPOINT"))!, t = f.trace.filter(t => t.id === attempt.id);
    expect(t.filter(t => t.sql.startsWith("INSERT INTO miban_operation_inbox"))).toHaveLength(3);
    expect(t.filter(t => t.sql === "COMMIT")).toHaveLength(1); expect(t.some(t => /ROLLBACK TO|RELEASE SAVEPOINT|SET status='failed'/.test(t.sql))).toBe(false);
  });
  it.each([{ code: "ER_TABLEACCESS_DENIED_ERROR", errno: 1142 }, { code: "ECONNRESET" }, { code: "ER_LOCK_DEADLOCK", errno: 1213 }, { code: "ER_PARSE_ERROR", errno: 1064 }])("首SAVEPOINT非unsupported %j直接上抛完整rollback、不投递、不重试", async savepointError => {
    const f = fixture({ savepointError }); await f.seed(); await expect(f.cycle()).rejects.toBe(savepointError);
    expect(inbox(f)).toEqual([]); expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(retry(f)).toEqual([]);
    expect(f.trace.filter(t => t.sql.startsWith("SAVEPOINT"))).toHaveLength(1); expect(f.trace.some(t => t.sql.startsWith("INSERT INTO miban_operation_inbox"))).toBe(false);
  });
  it("原支持保存点执行器保留同事务rollback-to-savepoint+失败记录，无全事务失败重试", async () => {
    const f = fixture({ supportsSavepoint: true, inboxError: writeError }); await f.seed(); expect((await f.cycle()).failed).toBe(1);
    expect(inbox(f)).toEqual([]); expect(event(f)).toMatchObject({ status: "failed", attempts: 1, next_attempt_at: NOW + 60000 });
    const point = f.trace.find(t => t.sql.startsWith("SAVEPOINT"))!, t = f.trace.filter(t => t.id === point.id);
    expect(t.some(t => t.sql === "ROLLBACK TO SAVEPOINT miban_inbox_delivery")).toBe(true);
    expect(t.some(t => t.sql.includes("status='failed'"))).toBe(true); expect(t.some(t => t.sql === "ROLLBACK")).toBe(false);
  });
  it("已有insert后RELEASE报1295绝不切换fallback，保存点回滚失败上抛", async () => {
    const f = fixture({ supportsSavepoint: true, lateSavepointError: true }); await f.seed(); await expect(f.cycle()).rejects.toMatchObject({ errno: 1295 });
    expect(inbox(f)).toEqual([]); expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(retry(f)).toEqual([]);
    expect(f.trace.filter(t => t.sql.startsWith("SAVEPOINT"))).toHaveLength(1); expect(f.trace.some(t => t.sql.includes("SET status='failed'"))).toBe(false);
  });
});

describe("B投递协议：完整rollback后的失败专用新事务", () => {
  it("第二收件人失败0半投递，完整rollback确认后新锁事务记60秒退避，恢复恰好一次", async () => {
    const f = fixture({ inboxError: writeError }); await f.seed(); expect((await f.cycle()).failed).toBe(1);
    expect(inbox(f)).toEqual([]); expect(event(f)).toMatchObject({ status: "failed", attempts: 1, last_error: "inbox_write:ER_SIGNAL_EXCEPTION", next_attempt_at: NOW + 60000, delivered_at: null });
    expect(retry(f)).toHaveLength(1); expect(f.all("SELECT status FROM miban_orders")[0].status).toBe("packing");
    const attempt = f.trace.find(t => t.sql.startsWith("SAVEPOINT"))!, failure = f.trace.find(t => t.sql.includes("SET status='failed'"))!;
    const first = f.trace.filter(t => t.id === attempt.id), second = f.trace.filter(t => t.id === failure.id);
    expect(first.filter(t => t.sql.startsWith("INSERT INTO miban_operation_inbox"))).toHaveLength(2);
    expect(first.some(t => t.sql === "ROLLBACK")).toBe(true); expect(first.some(t => t.sql === "COMMIT")).toBe(false); expect(first.some(t => t.sql.includes("status='failed'"))).toBe(false);
    expect(failure.id).not.toBe(attempt.id); expect(second[0].sql).toBe("BEGIN");
    const locks = second.findIndex(t => t.sql.includes("FROM users") && t.sql.includes("FOR SHARE")), order = second.findIndex(t => t.sql.includes("FROM miban_orders WHERE id=? FOR UPDATE")), outbox = second.findIndex(t => t.sql === "SELECT * FROM miban_operation_outbox WHERE event_key=? FOR UPDATE");
    expect(locks).toBeGreaterThan(0); expect(order).toBeGreaterThan(locks); expect(outbox).toBeGreaterThan(order);
    expect(second.some(t => /INSERT INTO miban_operation_inbox|SAVEPOINT/.test(t.sql))).toBe(false);
    expect(failure.sql).toContain("AND order_id=? AND input_hash=? AND status=? AND attempts=? AND next_attempt_at=?");
    expect((await f.cycle(NOW + 59999)).failed).toBe(0); f.setFail(false);
    expect((await f.cycle(NOW + 60000)).delivered).toBe(1); expect((await f.cycle(NOW + 60000)).delivered).toBe(0);
    expect(inbox(f)).toHaveLength(3); expect(new Set(inbox(f).map(n => n.notification_id)).size).toBe(3); expect(inbox(f).every(n => n.read_at === null)).toBe(true);
    expect(event(f)).toMatchObject({ status: "delivered", attempts: 2, last_error: null }); expect(retry(f)[0].status).toBe("resolved");
  });
  it("当前0收件人同样完整rollback后持久失败，不声称投递", async () => {
    const f = fixture(); await f.seed(); f.run("DELETE FROM users"); expect((await f.cycle()).failed).toBe(1);
    expect(event(f)).toMatchObject({ status: "failed", attempts: 1, last_error: "inbox_write:NO_CURRENT_RECIPIENT" }); expect(inbox(f)).toEqual([]);
  });
  it("失败专用事务使用新来源：介入变化重新reconcile而非旧shipping权限", async () => {
    const f = fixture({ inboxError: writeError }); await f.seed();
    f.afterRollback(() => { f.run("INSERT INTO miban_aftersale_cases VALUES(1,100,'refund','escalated','pending',1,1,'2026-11-28 09:00:00','2026-11-28 09:00:00')"); });
    expect((await f.cycle()).failed).toBe(1); expect(inbox(f)).toEqual([]);
    expect(f.all("SELECT category,status,audience FROM miban_operation_tasks WHERE category='intervention'")[0]).toMatchObject({ status: "open", audience: "platform" });
    expect(f.all("SELECT status FROM miban_operation_tasks WHERE category='shipping'")[0].status).toBe("resolved");
  });
  it("失败专用事务重新授权：rollback后管理员撤权直接拒绝且不记假失败", async () => {
    const f = fixture({ inboxError: writeError }); await f.seed(); f.afterRollback(() => { f.run("UPDATE users SET role='parent' WHERE id=99"); });
    await expect(f.cycle(NOW, { id: 99 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(retry(f)).toEqual([]); expect(inbox(f)).toEqual([]);
  });
  it("失败专用事务真实源缺表上抛、不吞为通知失败，不创建表", async () => {
    const f = fixture({ inboxError: writeError }); await f.seed(); f.afterRollback(() => { f.run("DROP TABLE miban_aftersale_requests"); });
    await expect(f.cycle()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(retry(f)).toEqual([]); expect(inbox(f)).toEqual([]);
  });
  it.each([{ errno: 1142 }, { errno: 1370 }, { code: "FORBIDDEN" }, { fatal: true }])("权限仅errno或fatal %j也上抛不新开失败事务", async inboxError => {
    const f = fixture({ inboxError }); await f.seed(); await expect(f.cycle()).rejects.toBe(inboxError);
    expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(inbox(f)).toEqual([]); expect(retry(f)).toEqual([]);
    expect(f.trace.some(t => t.sql.includes("SET status='failed'"))).toBe(false);
  });
  it.each([{ code: "ER_NO_SUCH_TABLE", errno: 1146, expected: "PRECONDITION_FAILED" }, { code: "ER_TABLEACCESS_DENIED_ERROR", errno: 1142 }, { code: "ECONNRESET" }])("收件箱%s致命失败全rollback、上抛而非成功或持久假失败", async error => {
    const f = fixture({ inboxError: error }); await f.seed(); await expect(f.cycle()).rejects.toMatchObject({ code: error.expected ?? error.code });
    expect(inbox(f)).toEqual([]); expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(retry(f)).toEqual([]); expect(f.trace.some(t => t.sql.includes("SET status='failed'"))).toBe(false);
  });
});

describe("B投递协议：多worker与不确定事务禁止伪成功/重投", () => {
  it("双worker execute-only成功合计投递一次，确定性唯一键不重复", async () => {
    const f = fixture(); await f.seed(); const result = await Promise.all([f.cycle(), f.cycle()]); expect(result.reduce((n, r) => n + r.delivered, 0)).toBe(1);
    expect(inbox(f)).toHaveLength(3); expect(event(f)).toMatchObject({ status: "delivered", attempts: 1 });
  });
  it("第一worker失败rollback释放后第二worker已delivered，失败记录重验skipped不得覆盖", async () => {
    const f = fixture({ inboxError: writeError, failOnce: true }); await f.seed(); let winner: any;
    f.afterRollback(async () => { winner = await f.cycle(); }); const loser = await f.cycle();
    expect(winner.delivered).toBe(1); expect(loser).toMatchObject({ delivered: 0, failed: 0, skipped: 1 });
    expect(inbox(f)).toHaveLength(3); expect(event(f)).toMatchObject({ status: "delivered", attempts: 1, last_error: null }); expect(retry(f)).toEqual([]);
    expect(f.trace.some(t => t.sql.includes("SET status='failed'"))).toBe(false);
  });
  it.each(["failed", "requeued", "changed_event"])("rollback间隙其它worker %s新状态优先，不复写旧失败", async kind => {
    const f = fixture({ inboxError: writeError }); await f.seed();
    f.afterRollback(() => { if (kind === "failed") f.run("UPDATE miban_operation_outbox SET status='failed',attempts=1,next_attempt_at=?", [NOW + 60000]); else if (kind === "requeued") f.run("UPDATE miban_operation_outbox SET next_attempt_at=?", [NOW + 1]); else f.run("UPDATE miban_operation_outbox SET input_hash='different_event'"); });
    expect((await f.cycle()).skipped).toBe(1); expect(f.trace.some(t => t.sql.includes("SET status='failed'"))).toBe(false); expect(retry(f)).toEqual([]); expect(inbox(f)).toEqual([]);
  });
  it("rollback不确定不启新事务持久失败、不自动重投", async () => {
    const f = fixture({ inboxError: writeError, rollbackFails: true }); await f.seed(); await expect(f.cycle()).rejects.toBe(writeError);
    expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(retry(f)).toEqual([]); expect(inbox(f)).toEqual([]);
    const point = f.trace.find(t => t.sql.startsWith("SAVEPOINT"))!; expect(f.trace.filter(t => t.id > point.id && t.sql === "BEGIN")).toEqual([]); expect(f.trace.filter(t => t.sql.startsWith("SAVEPOINT"))).toHaveLength(1);
  });
  it("delivered COMMIT前失败即使1213不重试，也不另记假失败", async () => {
    const f = fixture({ commitFailure: "before_delivery" }); await f.seed(); await expect(f.cycle()).rejects.toMatchObject({ errno: 1213 });
    expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(inbox(f)).toEqual([]); expect(retry(f)).toEqual([]);
    expect(f.trace.filter(t => t.sql.startsWith("SAVEPOINT"))).toHaveLength(1); expect(f.trace.some(t => t.sql.includes("SET status='failed'"))).toBe(false);
  });
  it("COMMIT实际完成但回包丢失上抛不重投，下一周期当前delivered保护", async () => {
    const f = fixture({ commitFailure: "after_delivery" }); await f.seed(); await expect(f.cycle()).rejects.toMatchObject({ code: "ECONNRESET" });
    expect(event(f)).toMatchObject({ status: "delivered", attempts: 1 }); expect(inbox(f)).toHaveLength(3); expect(retry(f)).toEqual([]);
    expect(f.trace.filter(t => t.sql.startsWith("SAVEPOINT"))).toHaveLength(1); expect((await f.cycle()).delivered).toBe(0); expect(inbox(f)).toHaveLength(3);
  });
  it("失败专用新事务COMMIT失败上抛，全失败记录/task回滚，无再次投递", async () => {
    const f = fixture({ inboxError: writeError, commitFailure: "before_failure" }); await f.seed(); await expect(f.cycle()).rejects.toMatchObject({ errno: 1213 });
    expect(event(f)).toMatchObject({ status: "pending", attempts: 0 }); expect(inbox(f)).toEqual([]); expect(retry(f)).toEqual([]); expect(f.trace.filter(t => t.sql.startsWith("SAVEPOINT"))).toHaveLength(1);
  });
});

import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { runMibanOperationsCycle, type OperationsActor, type OperationsConnection, type OperationsConnectionFactory, type OperationsSqlExecutor } from "./miban-operations";
import { getShipmentLogisticsCacheOnly } from "./miban-logistics";
import { merchantProfileSchema } from "../shared/miban-merchant";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { d34Id, d34Version, d34RunSchema, d34DutySchema, d34ClaimSchema, d34MessageSchema, d34RecoverSchema, type D34Resource, type D34Cycle, type D34Duty, type D34Status, type D34Message } from "../shared/miban-architecture-d34";
import { MIBAN_D34_DDL } from "../drizzle/miban-architecture-d34-schema";
import { observeMibanD18InD34Transaction } from "./miban-architecture-d18";
import { deliverMibanD38WithD34 } from "./miban-architecture-d38-notifications";
function canonical(v: unknown): unknown { if (Array.isArray(v)) return v.map(canonical); if (v !== null && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical((v as Record<string, unknown>)[k])])); return v; }
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
const json = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "当前本人无内部值守权限" }); };
const conflict = (s: string): never => { throw new TRPCError({ code: "CONFLICT", message: s }); };
const epoch = (v: unknown): number => { const n = Number(v); if (v == null || !Number.isSafeInteger(n) || n < 0) throw new Error("D34时间证据无效"); return n; };
const enabled = (v: any) => v === true || v === 1 || v === "1";
const errorCode = (e: any) => typeof e?.code === "string" && /^[A-Z0-9_]{1,64}$/.test(e.code) ? e.code : "EXECUTION_FAILED";
const defaultFactory: OperationsConnectionFactory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED || process.env.PREVIEW_READONLY === "true" || process.env.FAST_PREVIEW === "true" || process.env.DEV_BYPASS_AUTH === "true") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "D34预览/隔离禁止生产连接，请注入隔离连接" });
  const { getDbTransactionConnection } = await import("./db"); return getDbTransactionConnection();
};
export type D34Dependencies = { connection?: OperationsConnectionFactory; now?: () => number; cacheOnly?: typeof getShipmentLogisticsCacheOnly };
async function rows(db: OperationsSqlExecutor, sql: string, args: unknown[] = []): Promise<any[]> { const [r] = await db.execute(sql, args) as [unknown, unknown]; if (!Array.isArray(r)) throw new Error("D34读取异常"); return r; }
async function close(db: OperationsConnection) { if (db.release) db.release(); else await db.end?.(); }
async function admin(db: OperationsSqlExecutor, actor: OperationsActor) { if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") deny(); }
async function dutyUsers(db: OperationsSqlExecutor, actor: OperationsActor, targets: string[] = []) {
  const [candidate] = await rows(db, "SELECT CAST(primary_id AS CHAR) AS primary_id,CAST(backup_id AS CHAR) AS backup_id FROM miban_d34_duty WHERE duty_key='internal'");
  const ids = Array.from(new Set([String(actor.id), ...targets, ...(candidate ? [candidate.primary_id, candidate.backup_id] : [])]));
  ids.sort((a,b) => BigInt(a)<BigInt(b)?-1:1);
  for (const id of ids) await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [d34Id.parse(id)]);
  await admin(db, actor);
}
async function transaction<T>(factory: OperationsConnectionFactory, work: (db: OperationsConnection) => Promise<T>, read = false): Promise<T> {
  const db = await factory(); if (!db) throw new Error("D34基础设施未就绪"); let begun = false, committing = false;
  try { await db.beginTransaction(); begun = true; const result = await work(db); if (read) await db.rollback(); else { committing = true; await db.commit(); } return result; }
  catch (e) { let unknown = committing; if (begun) try { await db.rollback(); } catch { unknown = true; }
    if (unknown) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "值守执行结果待核对，请保留原编号；不自动重做", cause: e }); throw e;
  } finally { await close(db); }
}
/** No DDL at query, cycle or notification delivery. Preflight finishes rollback + release first. */
export async function prepareMibanD34Infrastructure(actor: OperationsActor, deps: D34Dependencies = {}) {
  const factory = deps.connection ?? defaultFactory; await transaction(factory, db => admin(db, actor), true);
  const db = await factory(); if (!db) throw new Error("D34迁移连接不可用");
  try { for (const ddl of MIBAN_D34_DDL) await db.execute(ddl); } finally { await close(db); }
}
function cycleDTO(r: any): D34Cycle { return { runId: String(r.run_id), status: r.status, startedAt: epoch(r.started_at_ms), endedAt: r.ended_at_ms == null ? null : epoch(r.ended_at_ms), durationMs: r.duration_ms == null ? null : epoch(r.duration_ms), errorCode: r.error_code, result: r.result_json == null ? null : json(r.result_json) }; }
async function currentDuty(db: OperationsSqlExecutor, at: number): Promise<D34Duty | null> {
  const [candidate] = await rows(db, "SELECT CAST(primary_id AS CHAR) AS primary_id,CAST(backup_id AS CHAR) AS backup_id FROM miban_d34_duty WHERE duty_key='internal'"); if (!candidate) return null;
  const active: Record<string, boolean> = {};
  for (const id of [candidate.primary_id, candidate.backup_id].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1)) { const [u] = await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [d34Id.parse(id)]); active[id] = u?.role === "super_admin"; }
  const [r] = await rows(db, "SELECT CAST(version AS CHAR) AS version,CAST(primary_id AS CHAR) AS primary_id,CAST(backup_id AS CHAR) AS backup_id,CAST(assignee_id AS CHAR) AS assignee_id,max_delay_minutes,review_minutes,last_reviewed_at_ms FROM miban_d34_duty WHERE duty_key='internal' FOR UPDATE");
  if (!r || r.primary_id !== candidate.primary_id || r.backup_id !== candidate.backup_id) conflict("主备人员变化，请重新读取");
  return { version: d34Version.parse(r.version), primaryId: d34Id.parse(r.primary_id), backupId: d34Id.parse(r.backup_id), primaryActive: active[r.primary_id], backupActive: active[r.backup_id], assigneeId: r.assignee_id == null ? null : d34Id.parse(r.assignee_id), lastReviewedAt: r.last_reviewed_at_ms == null ? null : epoch(r.last_reviewed_at_ms), maxDelayMinutes: epoch(r.max_delay_minutes), reviewMinutes: epoch(r.review_minutes), overdue: r.last_reviewed_at_ms == null || at - epoch(r.last_reviewed_at_ms) >= epoch(r.review_minutes) * 60000 };
}
async function replay(db: OperationsSqlExecutor, actor: OperationsActor, requestId: string, input: unknown) {
  const key = `${actor.id}:${requestId}`, [r] = await rows(db, "SELECT input_hash,response_json FROM miban_operation_requests WHERE request_key=? FOR UPDATE", [key]);
  if (r && r.input_hash !== hash(input)) conflict("原UUID已用于不同参数"); return r ? json(r.response_json) : null;
}
async function save(db: OperationsSqlExecutor, actor: OperationsActor, requestId: string, input: unknown, result: unknown, note: string, at: number) {
  await db.execute("INSERT INTO miban_operation_requests (request_key,input_hash,response_json) VALUES (?,?,?)", [`${actor.id}:${requestId}`, hash(input), JSON.stringify(result)]);
  await db.execute("INSERT INTO miban_operation_audits (task_key,actor_id,request_id,note,created_at) VALUES ('d34_duty',?,?,?,?)", [actor.id, requestId, note, at]);
}
/** Resource read rechecks source/version on the SAME executor; returns null rather than inferred normal. */
export async function readD34ResourceInTransaction(db: OperationsSqlExecutor, resource: Pick<D34Resource, "kind" | "supplierId" | "orderId" | "eventId">, at: number, cacheOnly = getShipmentLogisticsCacheOnly): Promise<D34Resource | null> {
  if (resource.kind === "inventory") {
    // Nonlocking candidate grants nothing. Follow original catalog -> series -> supplier -> stock
    // -> version/rule -> watch/event order; D18 must never wait on an event we locked first.
    const [candidate] = await rows(db, "SELECT product_key,sku_id FROM miban_d18_events WHERE event_key=? AND supplier_id=?", [resource.eventId, resource.supplierId]);
    if (!candidate) return null;
    const products = await getResolvedMibanLimitedProducts(db as Parameters<typeof getResolvedMibanLimitedProducts>[0], true);
    const product = products.find(p => p.key === candidate.product_key && p.skus.some(s => s.id === candidate.sku_id));
    if (!product) return null;
    const identity = supplierProductPermissionIdentities().find(i => i.productKey === candidate.product_key); if (!identity) return null;
    const [series] = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id FROM miban_supplier_series WHERE series_key=? FOR SHARE", [identity.seriesKey]);
    const [s] = await rows(db, "SELECT active FROM miban_suppliers WHERE id=? FOR SHARE", [resource.supplierId]);
    if (series?.supplier_id !== resource.supplierId || !enabled(s?.active)) return null;
    const [stock] = await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? FOR UPDATE", [candidate.product_key, candidate.sku_id]);
    const [version] = await rows(db, "SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=? FOR UPDATE", [candidate.product_key, candidate.sku_id]);
    const [rule] = await rows(db, "SELECT threshold_qty,CAST(version AS CHAR) AS version FROM miban_inventory_rules WHERE supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE", [resource.supplierId, candidate.product_key, candidate.sku_id]);
    const [e] = await rows(db, "SELECT e.*,w.source_hash AS watch_hash FROM miban_d18_events e JOIN miban_d18_watch w ON w.supplier_id=e.supplier_id AND w.product_key=e.product_key AND w.sku_id=e.sku_id WHERE e.event_key=? AND e.supplier_id=? FOR UPDATE", [resource.eventId, resource.supplierId]);
    if (!e || e.status === "superseded" || e.watch_hash !== e.source_hash) return null;
    const evidence = json(e.evidence_json);
    if (e.product_key !== candidate.product_key || e.sku_id !== candidate.sku_id || !stock || (product.status === "on_sale" && product.skus.find(s => s.id === e.sku_id)?.active === true) !== evidence.baseActive || String(version?.version ?? "0") !== evidence.stockVersion || String(rule?.version ?? "0") !== evidence.ruleVersion || Number(stock.stock_qty) !== evidence.stockQty || (rule?.threshold_qty ?? null) !== evidence.threshold || enabled(stock.is_active) !== evidence.isActive) return null;
    return { ...resource, supplierId: resource.supplierId, orderId: null, evidenceHash: hash([e.source_hash, e.kind, e.status]), title: e.kind === "recovered" ? "库存恢复待人工核对" : e.kind === "sold_out" ? "库存售罄待人工处置" : "低库存待人工处置" };
  }
  if (resource.kind === "qualification") {
    const [s] = await rows(db, "SELECT active FROM miban_suppliers WHERE id=? FOR SHARE", [resource.supplierId]);
    const [p] = await rows(db, "SELECT CAST(version AS CHAR) AS version,profile_json,reviewed_by,reviewed_at,updated_at FROM miban_merchant_profiles WHERE supplier_id=? FOR SHARE", [resource.supplierId]);
    if (!s) return null;
    let state = !enabled(s?.active) ? "inactive" : "unknown";
    if (p?.profile_json && enabled(s?.active)) {
      const parsed = merchantProfileSchema.safeParse(json(p.profile_json));
      if (parsed.success) { const data = parsed.data, today = new Date(at).toISOString().slice(0, 10), boundary = new Date(at + 30 * 86400000).toISOString().slice(0, 10);
        state = data.reviewStatus !== "approved" || p.reviewed_by == null || p.reviewed_at == null ? "unverified" : data.qualifications.some(q => q.validUntil < today) ? "expired" : data.qualifications.some(q => q.validFrom > today) ? "not_started" : data.qualifications.some(q => q.validUntil <= boundary) ? "expiring" : "valid"; }
    }
    if (state === "valid") return null;
    return { ...resource, supplierId: resource.supplierId, orderId: null, evidenceHash: hash([state, p?.version ?? null, p?.profile_json ?? null, p?.reviewed_at ?? null]), title: `商家资质${({ inactive: "停用交接", unknown: "待完善/待核对", unverified: "未完成核验", expired: "已到期", not_started: "尚未生效", expiring: "30日观察窗临期" } as Record<string,string>)[state]}，请人工处理` };
  }
  const [order] = await rows(db, "SELECT status,trackingCompany,trackingNo FROM miban_orders WHERE id=? FOR UPDATE", [resource.orderId]);
  if (!order || order.status !== "shipped") return null;
  const cache = await cacheOnly({ trackingCompany: order.trackingCompany ?? "", trackingNo: order.trackingNo ?? "" });
  if (cache.state === "error") throw new Error("可信物流缓存读取失败");
  if (cache.state !== "known" || cache.stale || cache.sourceAt === null || cache.sourceAt > at || !cache.source || !["2", "13", "14"].includes(String(cache.carrierState))) return null;
  return { ...resource, supplierId: null, orderId: resource.orderId, evidenceHash: hash([order.trackingCompany, order.trackingNo, cache.carrierState, cache.sourceAt, cache.source]), title: "可信物流缓存异常待人工核对（不自动查询/订阅）" };
}
/** Reuses existing outbox and inbox. Nullable order_id is reserved ONLY for explicit resources. */
export async function queueD34ResourceInTransaction(db: OperationsSqlExecutor, resource: D34Resource, at: number) {
  const eventKey = `d34:${hash(resource)}`;
  const [r] = await rows(db, "SELECT input_hash FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [eventKey]);
  if (r) { if (r.input_hash !== hash(resource)) conflict("资源通知摘要冲突"); return eventKey; }
  await db.execute("INSERT INTO miban_d34_resources (event_key,resource_json) VALUES (?,?)", [eventKey, JSON.stringify(resource)]);
  await db.execute("INSERT INTO miban_operation_outbox (event_key,order_id,event_type,actor_id,input_hash,payload_json,status,attempts,last_error,next_attempt_at,created_at,delivered_at) VALUES (?,?,'d34_resource',0,?,?,'pending',0,NULL,?,?,NULL)", [eventKey, resource.orderId, hash(resource), JSON.stringify({ title: resource.title }), at, at]);
  return eventKey;
}
export async function deliverD34Resources(factory: OperationsConnectionFactory, at: () => number, limit: number, cacheOnly: typeof getShipmentLogisticsCacheOnly = getShipmentLogisticsCacheOnly) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error("D34资源批次越界");
  const candidates = await transaction(factory, db => rows(db, `SELECT event_key FROM miban_operation_outbox WHERE event_type='d34_resource' AND (status='pending' OR (status='failed' AND attempts<10)) AND next_attempt_at<=? ORDER BY next_attempt_at,event_key LIMIT ${limit}`, [at()]));
  let delivered = 0, skipped = 0, failed = 0;
  for (const c of candidates) {
    let attempted: { status: string; attempts: number; nextAttemptAt: number; inputHash: string } | null = null;
    try { const outcome = await transaction(factory, async db => {
      const users = await rows(db, "SELECT id FROM users WHERE role='super_admin' ORDER BY id LIMIT 101"); const current: string[] = [];
      if (users.length > 100) throw new Error("D34内部收件人超过安全上限，请缩小人员范围");
      for (const u of users) { const id = d34Id.parse(String(u.id)); const [locked] = await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [id]); if (locked?.role === "super_admin") current.push(id); }
      const [r] = await rows(db, "SELECT resource_json FROM miban_d34_resources WHERE event_key=?", [c.event_key]); if (!r) throw new Error("D34资源证据缺失");
      const old: D34Resource = json(r.resource_json), fresh = await readD34ResourceInTransaction(db, old, at(), cacheOnly);
      const [e] = await rows(db, "SELECT * FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [c.event_key]);
      if (!e || !["pending", "failed"].includes(e.status) || e.attempts >= 10 || epoch(e.next_attempt_at) > at()) return "skipped";
      if (e.input_hash !== hash(old)) conflict("资源事件原摘要不一致");
      attempted = { status: e.status, attempts: e.attempts, nextAttemptAt: epoch(e.next_attempt_at), inputHash: e.input_hash };
      if (!fresh || hash(fresh) !== hash(old)) { await db.execute("UPDATE miban_operation_outbox SET status='superseded',last_error=NULL WHERE event_key=?", [c.event_key]); return "skipped"; }
      if (!current.length) throw { code: "NO_CURRENT_RECIPIENT" };
      for (const recipient of current) await db.execute("INSERT INTO miban_operation_inbox (notification_id,event_key,order_id,recipient_id,audience,supplier_id,created_at,read_at) VALUES (?,?,?,?,'platform',?,?,NULL)", [hash([c.event_key, recipient, "platform"]), c.event_key, fresh.orderId, recipient, fresh.supplierId, at()]);
      await db.execute("UPDATE miban_operation_outbox SET status='delivered',attempts=attempts+1,last_error=NULL,delivered_at=? WHERE event_key=?", [at(), c.event_key]); return "delivered";
    }); if (outcome === "delivered") delivered++; else skipped++;
    } catch (e: any) {
      // Only known local statement errors after confirmed rollback may write a failure. COMMIT,
      // permission, deadlock/timeout and connection uncertainty never auto-retry or overwrite.
      if (!["ER_SIGNAL_EXCEPTION", "NO_CURRENT_RECIPIENT"].includes(e?.code)) throw e;
      await transaction(factory, async db => { const [row] = await rows(db, "SELECT status,attempts,next_attempt_at,input_hash FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [c.event_key]); if (!attempted || !row || row.status !== attempted.status || row.attempts !== attempted.attempts || row.input_hash !== attempted.inputHash || epoch(row.next_attempt_at) !== attempted.nextAttemptAt) return;
        const attempts = row.attempts + 1; await db.execute("UPDATE miban_operation_outbox SET status='failed',attempts=?,last_error=?,next_attempt_at=? WHERE event_key=?", [attempts, `inbox_write:${errorCode(e)}`, at() + Math.min(86400000, 60000 * Math.pow(2, attempts - 1)), c.event_key]); }); failed++;
    }
  }
  return { delivered, failed, skipped };
}
/** One finite application-owned invocation. No timer, daemon, schedule or external calls.
 * Lease lock is held for EVERY core/resource physical transaction; old tokens cannot continue.
 * A transaction already running blocks takeover. Expiry abandons old run, never fabricates failure. */
export async function runMibanD34Cycle(input: { runId?: string; limit?: number; actor?: OperationsActor }, deps: D34Dependencies = {}) {
  const limit = input.limit ?? 30; if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error("D34批次上限1—100");
  const runId = d34RunSchema.parse({ requestId: input.runId ?? randomUUID(), limit }).requestId;
  const factory = deps.connection ?? defaultFactory, now = () => epoch((deps.now ?? Date.now)()), token = randomUUID();
  // No unauthorized lease creation; released authorization preflight before lease-first hierarchy.
  const actor = input.actor;
  if (actor) await transaction(factory, db => admin(db, actor), true);
  const acquired: { started?: boolean; busy?: boolean; replay?: D34Cycle } = await transaction(factory, async db => {
    await db.execute("INSERT INTO miban_d34_lease (lease_key,token,lease_until_ms,run_id) VALUES ('operations',NULL,NULL,NULL) ON DUPLICATE KEY UPDATE lease_key=VALUES(lease_key)");
    const [lease] = await rows(db, "SELECT * FROM miban_d34_lease WHERE lease_key='operations' FOR UPDATE");
    if (input.actor) await admin(db, input.actor);
    const [replayRun] = await rows(db, "SELECT * FROM miban_d34_cycles WHERE run_id=? FOR UPDATE", [runId]);
    if (replayRun) { const saved = json(replayRun.result_json); if (saved?.limit !== limit || saved?.actorId !== (input.actor ? String(input.actor.id) : null)) conflict("周期UUID已用于其他参数/本人"); return { replay: cycleDTO(replayRun) }; }
    if (lease?.token && epoch(lease.lease_until_ms) > now()) return { busy: true };
    if (lease?.run_id) await db.execute("UPDATE miban_d34_cycles SET status='abandoned',ended_at_ms=?,duration_ms=?-started_at_ms,error_code='LEASE_EXPIRED' WHERE run_id=? AND status='running'", [now(), now(), lease.run_id]);
    await db.execute("UPDATE miban_d34_lease SET token=?,lease_until_ms=?,run_id=? WHERE lease_key='operations'", [token, now() + 120000, runId]);
    await db.execute("INSERT INTO miban_d34_cycles (run_id,token,status,started_at_ms,ended_at_ms,duration_ms,error_code,result_json) VALUES (?,?,'running',?,NULL,NULL,NULL,?)", [runId, token, now(), JSON.stringify({ limit, actorId: input.actor ? String(input.actor.id) : null })]); return { started: true };
  });
  if (!acquired.started) return { runId, ...acquired };
  const guardedFactory: OperationsConnectionFactory = async () => {
    const db = await factory(); if (!db) throw new Error("D34连接不可用");
    return { execute: (sql, args) => db.execute(sql, args), commit: () => db.commit(), rollback: () => db.rollback(), end: () => close(db),
      async beginTransaction() { await db.beginTransaction(); try {
        const [lease] = await rows(db, "SELECT token,lease_until_ms FROM miban_d34_lease WHERE lease_key='operations' FOR UPDATE");
        if (input.actor) await admin(db, input.actor);
        if (lease?.token !== token || epoch(lease.lease_until_ms) <= now()) conflict("周期租约已过期/已接手，停止执行");
        await db.execute("UPDATE miban_d34_lease SET lease_until_ms=? WHERE lease_key='operations' AND token=?", [now() + 120000, token]);
      } catch (e) { await db.rollback(); throw e; } },
    };
  };
  try {
    const core = await runMibanOperationsCycle({ connection: guardedFactory, now, limit, authorizeAdmin: input.actor });
    // Persisted bounded cursors reuse the existing operation cursor fact. D18 observes
    // under the same live lease; it cannot pretend an operator reviewed the page.
    const inventoryObservation = await transaction(guardedFactory, async db => {
      const [cursor] = await rows(db, "SELECT last_order_id FROM miban_operation_cursor WHERE cursor_key='d18observe' FOR UPDATE");
      let suppliers = await rows(db, `SELECT CAST(id AS CHAR) AS id FROM miban_suppliers WHERE active=1 AND id>? ORDER BY id LIMIT ${Math.min(limit, 10)}`, [cursor?.last_order_id ?? '0']);
      if (!suppliers.length && cursor?.last_order_id) suppliers = await rows(db, `SELECT CAST(id AS CHAR) AS id FROM miban_suppliers WHERE active=1 AND id>0 ORDER BY id LIMIT ${Math.min(limit, 10)}`);
      for (const supplier of suppliers) await observeMibanD18InD34Transaction(db, d34Id.parse(supplier.id), token, now());
      await db.execute("INSERT INTO miban_operation_cursor (cursor_key,last_order_id) VALUES ('d18observe',?) ON DUPLICATE KEY UPDATE last_order_id=VALUES(last_order_id)", [suppliers.length ? suppliers[suppliers.length-1].id : '0']);
      return { scanned: suppliers.length };
    });
    const d28Cursor = await transaction(guardedFactory, async db => (await rows(db, "SELECT last_order_id FROM miban_operation_cursor WHERE cursor_key='d28cycle' FOR UPDATE"))[0]?.last_order_id ?? '0');
    const { runMibanD28LogisticsCycle } = await import("./miban-architecture-d28-router");
    const logistics = await runMibanD28LogisticsCycle({ limit: Math.min(limit, 50), afterOrderId: String(d28Cursor) }, { connection: guardedFactory, now });
    await transaction(guardedFactory, db => db.execute("INSERT INTO miban_operation_cursor (cursor_key,last_order_id) VALUES ('d28cycle',?) ON DUPLICATE KEY UPDATE last_order_id=VALUES(last_order_id)", [logistics.nextOrderId]));
    // Resource discovery uses existing cursor store; no new authoritative business quantities.
    const offered = await transaction(guardedFactory, async db => {
      let offered = 0;
      const inv = await rows(db, `SELECT e.event_key,CAST(e.supplier_id AS CHAR) AS supplier_id FROM miban_d18_events e WHERE e.status IN ('open','recovered') AND NOT EXISTS (SELECT 1 FROM miban_d34_resources r WHERE JSON_UNQUOTE(JSON_EXTRACT(r.resource_json,'$.kind'))='inventory' AND JSON_UNQUOTE(JSON_EXTRACT(r.resource_json,'$.eventId'))=e.event_key) ORDER BY e.created_at_ms,e.event_key LIMIT ${limit}`);
      for (const e of inv) { const r = await readD34ResourceInTransaction(db, { kind: "inventory", supplierId: d34Id.parse(e.supplier_id), orderId: null, eventId: e.event_key }, now(), deps.cacheOnly); if (r) { await queueD34ResourceInTransaction(db, r, now()); offered++; } }
      for (const kind of ["qualification", "logistics"] as const) {
        const cursorKey = kind === "qualification" ? "d34profile" : "d34logistics", [cursor] = await rows(db, "SELECT last_order_id FROM miban_operation_cursor WHERE cursor_key=? FOR UPDATE", [cursorKey]);
        const table = kind === "qualification" ? "miban_suppliers" : "miban_orders";
        const clause = kind === "logistics" ? " AND status='shipped'" : "";
        let candidates = await rows(db, `SELECT CAST(id AS CHAR) AS id FROM ${table} WHERE id>?${clause} ORDER BY id LIMIT ${limit}`, [cursor?.last_order_id ?? 0]);
        if (!candidates.length && cursor?.last_order_id) candidates = await rows(db, `SELECT CAST(id AS CHAR) AS id FROM ${table} WHERE id>0${clause} ORDER BY id LIMIT ${limit}`);
        for (const c of candidates) { const id = d34Id.parse(c.id), r = await readD34ResourceInTransaction(db, { kind, supplierId: kind === "qualification" ? id : null, orderId: kind === "logistics" ? id : null, eventId: id }, now(), deps.cacheOnly); if (r) { await queueD34ResourceInTransaction(db, r, now()); offered++; } }
        await db.execute("INSERT INTO miban_operation_cursor (cursor_key,last_order_id) VALUES (?,?) ON DUPLICATE KEY UPDATE last_order_id=VALUES(last_order_id)", [cursorKey, candidates.length ? candidates[candidates.length - 1].id : "0"]);
      }
      return offered;
    });
    const resources = await deliverD34Resources(guardedFactory, now, limit, deps.cacheOnly ?? getShipmentLogisticsCacheOnly);
    const newProducts = await deliverMibanD38WithD34(guardedFactory, now, limit);
    const result = { limit, actorId: input.actor ? String(input.actor.id) : null, core, inventoryObservation, logistics, resources, newProducts, offered };
    await transaction(guardedFactory, async db => {
      await db.execute("UPDATE miban_d34_cycles SET status=?,ended_at_ms=?,duration_ms=?-started_at_ms,error_code=?,result_json=? WHERE run_id=? AND token=? AND status='running'", [core.failed || resources.failed || newProducts.failed ? "failed" : "success", now(), now(), core.failed || resources.failed || newProducts.failed ? "INBOX_FAILURE" : null, JSON.stringify(result), runId, token]);
      await db.execute("UPDATE miban_d34_lease SET token=NULL,lease_until_ms=NULL WHERE lease_key='operations' AND token=?", [token]);
    }); return { runId, result };
  } catch (error) {
    // Failure evidence only, never repeats core operations or overwrites a newer lease owner's run.
    try { await transaction(factory, async db => {
      const [l] = await rows(db, "SELECT token FROM miban_d34_lease WHERE lease_key='operations' FOR UPDATE"); if (l?.token !== token) return;
      const e = error as { code?: string; fatal?: boolean };
      const uncertain = e?.fatal || ["INTERNAL_SERVER_ERROR", "ECONNRESET", "EPIPE", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST"].includes(String(e?.code));
      await db.execute("UPDATE miban_d34_cycles SET status=?,ended_at_ms=?,duration_ms=?-started_at_ms,error_code=? WHERE run_id=? AND token=? AND status='running'", [uncertain ? "unknown" : "failed", now(), now(), errorCode(error), runId, token]);
      await db.execute("UPDATE miban_d34_lease SET token=NULL,lease_until_ms=NULL WHERE lease_key='operations' AND token=?", [token]);
    }); } catch { /* Durable running record remains unknown; expiry exposes abandoned, not success. */ }
    throw error;
  }
}
export function createMibanD34Service(deps: D34Dependencies = {}) {
  const factory = deps.connection ?? defaultFactory, now = () => epoch((deps.now ?? Date.now)());
  return {
    async failures(actor: OperationsActor): Promise<Array<{ eventKey: string; title: string; attempts: number; nextAttemptAt: number; exhausted: boolean }>> { return transaction(factory, async db => {
      await admin(db, actor);
      const found = await rows(db, "SELECT e.event_key,e.attempts,e.next_attempt_at,r.resource_json FROM miban_operation_outbox e JOIN miban_d34_resources r ON r.event_key=e.event_key WHERE e.status='failed' ORDER BY e.next_attempt_at,e.event_key LIMIT 30");
      return found.map(e => ({ eventKey: String(e.event_key), title: String(json(e.resource_json).title), attempts: epoch(e.attempts), nextAttemptAt: epoch(e.next_attempt_at), exhausted: epoch(e.attempts) >= 10 }));
    }, true); },
    async status(actor: OperationsActor): Promise<D34Status> { return transaction(factory, async db => { await dutyUsers(db, actor);
      const [latest] = await rows(db, "SELECT * FROM miban_d34_cycles ORDER BY started_at_ms DESC,run_id DESC LIMIT 1"), [success] = await rows(db, "SELECT MAX(ended_at_ms) AS at FROM miban_d34_cycles WHERE status='success'");
      const [lease] = await rows(db, "SELECT lease_until_ms FROM miban_d34_lease WHERE lease_key='operations'");
      const [count] = await rows(db, "SELECT CAST(COUNT(*) AS CHAR) AS total FROM miban_operation_inbox n JOIN miban_operation_outbox e ON e.event_key=n.event_key WHERE n.recipient_id=? AND n.audience='platform' AND n.read_at IS NULL AND e.status='delivered'", [actor.id]);
      const [outbox] = await rows(db, "SELECT CAST(COUNT(CASE WHEN status='failed' AND attempts>=10 THEN 1 END) AS CHAR) AS exhausted,MIN(CASE WHEN status IN ('pending','failed') THEN created_at END) AS oldest FROM miban_operation_outbox");
      return { observedAt: now(), deployment: "unknown", latest: latest ? cycleDTO(latest) : null, lastSuccessAt: success.at == null ? null : epoch(success.at), leaseUntil: lease?.lease_until_ms == null ? null : epoch(lease.lease_until_ms), duty: await currentDuty(db, now()), unread: String(count.total), exhausted: String(outbox.exhausted), oldestPendingAt: outbox.oldest == null ? null : epoch(outbox.oldest) };
    }, true); },
    async saveDuty(actor: OperationsActor, raw: unknown) { const input = d34DutySchema.parse(raw); return transaction(factory, async db => {
      await dutyUsers(db, actor, [input.primaryId, input.backupId]); for (const id of [input.primaryId, input.backupId]) { const [u] = await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [id]); if (u?.role !== "super_admin") deny(); }
      const before = await currentDuty(db, now()); const request = { kind: "d34_duty", input }; const old = await replay(db, actor, input.requestId, request); if (old) return old;
      if ((before?.version ?? "0") !== input.expectedVersion) conflict("值守配置版本变化"); const version = (BigInt(input.expectedVersion) + BigInt(1)).toString(); d34Version.parse(version);
      await db.execute("INSERT INTO miban_d34_duty (duty_key,version,primary_id,backup_id,assignee_id,max_delay_minutes,review_minutes,last_reviewed_at_ms) VALUES ('internal',?,?,?,NULL,?,?,NULL) ON DUPLICATE KEY UPDATE version=VALUES(version),primary_id=VALUES(primary_id),backup_id=VALUES(backup_id),assignee_id=NULL,max_delay_minutes=VALUES(max_delay_minutes),review_minutes=VALUES(review_minutes),last_reviewed_at_ms=NULL", [version, input.primaryId, input.backupId, input.maxDelayMinutes, input.reviewMinutes]);
      const result = { version }; await save(db, actor, input.requestId, request, result, input.note, now()); return result;
    }); },
    async claimDuty(actor: OperationsActor, raw: unknown) { const input = d34ClaimSchema.parse(raw); return transaction(factory, async db => {
      await dutyUsers(db, actor); const duty = await currentDuty(db, now()); if (!duty || ![duty.primaryId, duty.backupId].includes(String(actor.id))) return deny();
      const request = { kind: "d34_claim", input }; const old = await replay(db, actor, input.requestId, request); if (old) return old;
      if (duty.version !== input.expectedVersion) conflict("值守版本变化");
      if (String(actor.id) === duty.backupId && duty.primaryActive && !duty.overdue && duty.assigneeId !== duty.backupId) conflict("主值守仍有效且未逾期，禁止抢接");
      const version = (BigInt(duty.version)+BigInt(1)).toString(); d34Version.parse(version);
      await db.execute("UPDATE miban_d34_duty SET version=?,assignee_id=?,last_reviewed_at_ms=? WHERE duty_key='internal'", [version, String(actor.id), now()]);
      const result = { version, assigneeId: String(actor.id), reviewedAt: now() }; await save(db, actor, input.requestId, request, result, input.note, now()); return result;
    }); },
    async messages(actor: OperationsActor): Promise<D34Message[]> { return transaction(factory, async db => { await admin(db, actor);
      const found = await rows(db, "SELECT n.*,r.resource_json FROM miban_operation_inbox n JOIN miban_operation_outbox e ON e.event_key=n.event_key JOIN miban_d34_resources r ON r.event_key=n.event_key WHERE n.recipient_id=? AND n.audience='platform' AND e.status='delivered' ORDER BY n.created_at DESC,n.notification_id LIMIT 100", [actor.id]);
      // Read page never opens cache files or runs business observation. Current detail check occurs only
      // during delivery/explicit mark; list is a historic inbox fact, not current anomaly assertion.
      return found.map(n => { const r: D34Resource = json(n.resource_json); return { id: String(n.notification_id), eventKey: n.event_key, title: r.title, kind: r.kind, supplierId: r.supplierId, orderId: r.orderId, createdAt: epoch(n.created_at), readAt: n.read_at == null ? null : epoch(n.read_at), delivery: "inbox_stored" as const, externalDelivery: "not_enabled" as const, current: false }; });
    }, true); },
    async markRead(actor: OperationsActor, raw: unknown) { const input = d34MessageSchema.parse(raw); return transaction(factory, async db => { await admin(db, actor);
      const [n] = await rows(db, "SELECT n.read_at FROM miban_operation_inbox n JOIN miban_d34_resources r ON r.event_key=n.event_key JOIN miban_operation_outbox e ON e.event_key=n.event_key WHERE n.notification_id=? AND n.recipient_id=? AND n.audience='platform' AND e.status='delivered' FOR UPDATE", [input.notificationId, actor.id]); if (!n) deny();
      const at = n.read_at == null ? now() : epoch(n.read_at); await db.execute("UPDATE miban_operation_inbox SET read_at=? WHERE notification_id=? AND recipient_id=?", [at, input.notificationId, actor.id]); return { readAt: at };
    }); },
    async recover(actor: OperationsActor, raw: unknown) { const input = d34RecoverSchema.parse(raw); return transaction(factory, async db => { await admin(db, actor);
      const [r] = await rows(db, "SELECT resource_json FROM miban_d34_resources WHERE event_key=?", [input.eventKey]); if (!r) deny(); const resource: D34Resource = json(r.resource_json), fresh = await readD34ResourceInTransaction(db, resource, now(), deps.cacheOnly);
      if (!fresh || hash(resource) !== hash(fresh)) conflict("原事件来源已变化，不能恢复旧提醒");
      const [e] = await rows(db, "SELECT status,attempts FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [input.eventKey]);
      const request = { kind: "d34_recover", input }, old = await replay(db, actor, input.requestId, request); if (old) return old;
      if (!e || e.status !== "failed") conflict("原事件不是可恢复失败");
      await db.execute("UPDATE miban_operation_outbox SET status='pending',attempts=0,next_attempt_at=? WHERE event_key=? AND status='failed'", [now(), input.eventKey]);
      const result = { eventKey: input.eventKey, recovery: "original_event_requeued", previousAttempts: epoch(e.attempts) }; await save(db, actor, input.requestId, request, result, `${input.note}；原尝试次数 ${e.attempts}，沿原事件恢复`, now()); return result;
    }); },
  };
}

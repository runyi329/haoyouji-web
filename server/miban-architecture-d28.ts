import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { assertD11CapabilityInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction } from "./miban-architecture-d10";
import type { SupplierSqlExecutor, SupplierConnectionFactory } from "./miban-supplier";
import { d28ActionSchema, d28PageSchema, d28ResultSchema, type D28CacheEvidence, type D28Item, type D28Observation } from "../shared/miban-architecture-d28";
import { MIBAN_D28_DDL } from "../drizzle/miban-architecture-d28-schema";
import { d28ShipmentVersion } from "./miban-architecture-d28-version";

export type D28Actor = { id: number; role?: string };
export type D28Shipment = { trackingCompany: string; trackingNo: string; phone?: string; shipmentVersion: string };
export interface D28Dependencies {
  connection: SupplierConnectionFactory;
  evidence(input: D28Shipment): Promise<D28CacheEvidence>;
  subscribe(input: D28Shipment): Promise<unknown>;
  subscriptionEnabled(): boolean;
  now?: () => number;
}
interface D28Source { orderId: string; orderNo: string; supplierId: string | null; status: string; shipmentVersion: string; trusted: boolean; shipment: D28Shipment }
interface D28Work { work_key: string; order_id: string; shipment_version: string; observation: D28Observation; status: string; attempts: number; next_attempt_at: number; last_code: string | null; callback_received_at: number | null; created_at: number; updated_at: number }
interface D28Task { task_key: string; status: string; version: number; assignee_id: string | null; audience: string; source_hash: string; supplier_id: string | null }
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const fail = (code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED", message: string): never => { throw new TRPCError({ code, message }); };
const forbidden = (): never => fail("FORBIDDEN", "当前本人无此物流待办权限");
const parse = (value: unknown): any => typeof value === "string" ? JSON.parse(value) : value;
async function rows<T>(db: SupplierSqlExecutor, sql: string, values: unknown[] = []): Promise<T[]> {
  const result = (await db.execute(sql, values) as [T[], unknown])[0];
  if (!Array.isArray(result)) throw new Error("物流工作记录读取异常");
  return result;
}
const sid = (value: unknown): string | null => value == null ? null : String(value);
export const D28_MAX_ATTEMPTS = 6;
export const D28_CALLBACK_WAIT_MS = 24 * 60 * 60 * 1000;
export const D28_LEASE_MS = 10 * 60 * 1000;
export function d28RetryDelay(attempt: number): number {
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > D28_MAX_ATTEMPTS) throw new Error("补订次数越界");
  return Math.min(24 * 60 * 60 * 1000, 30 * 60 * 1000 * Math.pow(2, attempt - 1));
}
export function classifyD28Evidence(e: D28CacheEvidence, now: number, createdAt: number): D28Observation {
  const c = e.cache;
  if ([e.queryCode, e.subscriptionCode].includes("601")) return "quota";
  if (e.queryCode === "503" || e.subscriptionCode === "600") return "authorization";
  if (c.state === "error" || e.queryCode && !["200", "500"].includes(e.queryCode) || e.subscriptionStatus === "error" || e.subscriptionStatus === "abort") return "service_error";
  if (c.state === "known" && !c.stale && c.sourceAt !== null && c.sourceAt <= now && ["query", "push"].includes(c.source ?? "")) {
    if (["2", "4", "6", "13", "14"].includes(c.carrierState ?? "")) return "transport_exception";
    if (["0", "1", "3", "5", "7", "8", "10", "11", "12", "301", "302", "303", "304", "501", "502"].includes(c.carrierState ?? "")) return "normal";
  }
  if (e.callbackReceivedAt === null && now - createdAt >= D28_CALLBACK_WAIT_MS) return "needs_check";
  return "unknown";
}
/** Current actor->supplier/member->order->immutable scope/seller->work/task lock order.
 * No client supplied merchant attribution and no stale ctx.role decisions. */
async function authorize(db: SupplierSqlExecutor, actor: D28Actor, supplierId?: string): Promise<boolean> {
  const current = await readCurrentMibanActor(db, actor);
  if (current.role === "super_admin") return true;
  if (!supplierId) forbidden();
  const [supplier] = await rows<{ active: number }>(db, "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  const [member] = await rows<{ active: number }>(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actor.id]);
  if (Number(supplier?.active) !== 1 || Number(member?.active) !== 1) forbidden();
  await assertD11CapabilityInTransaction(db, actor, supplierId!, "fulfillment");
  await authorizeMibanD10ServiceInTransaction(db, actor, supplierId!, "fulfillment");
  return false;
}
async function load(db: SupplierSqlExecutor, orderId: string): Promise<D28Source> {
  const [o] = await rows<{ id: string; orderNo: string; status: string; trackingCompany: string | null; trackingNo: string | null; receiverPhone: string | null }>(db,
    "SELECT CAST(id AS CHAR) AS id,orderNo,status,trackingCompany,trackingNo,receiverPhone FROM miban_orders WHERE id=? FOR UPDATE", [orderId]);
  if (!o) forbidden();
  const [scope] = await rows<{ supplier_id: string | null; series_key: string }>(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id,series_key FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE", [orderId]);
  const [seller] = await rows<{ supplier_id: string | null }>(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id FROM miban_order_sellers WHERE order_id=? FOR UPDATE", [orderId]);
  const [audit] = await rows<{ id: string }>(db, "SELECT CAST(id AS CHAR) AS id FROM miban_supplier_audit WHERE order_id=? AND action IN ('ship','correct_tracking') ORDER BY id DESC LIMIT 1 FOR UPDATE", [orderId]);
  const trackingCompany = o.trackingCompany?.trim() ?? "", trackingNo = o.trackingNo?.trim() ?? "";
  const shipmentVersion = d28ShipmentVersion(orderId, trackingCompany, trackingNo, audit?.id ?? null);
  return { orderId, orderNo: o.orderNo, status: o.status,
    supplierId: scope?.supplier_id != null && sid(scope.supplier_id) === sid(seller?.supplier_id) ? String(scope.supplier_id) : null,
    trusted: Boolean(audit?.id && trackingCompany && trackingNo), shipmentVersion,
    shipment: { trackingCompany, trackingNo, shipmentVersion, ...(o.receiverPhone ? { phone: o.receiverPhone } : {}) } };
}
async function requireOwnership(db: SupplierSqlExecutor, actor: D28Actor, source: D28Source, platform: boolean, supplierId?: string) {
  if (!platform && (source.supplierId === null || source.supplierId !== supplierId)) forbidden();
  if (!platform) await authorizeMibanD10ServiceInTransaction(db, actor, supplierId!, "fulfillment", source.orderId);
}
const taskKey = (s: D28Source) => `d28:${s.orderId}:${s.shipmentVersion}`;
const workKey = (s: D28Source) => hash([s.orderId, s.shipmentVersion]);
const evidenceHash = (e: D28CacheEvidence) => hash([e.cache.state, e.cache.sourceAt, e.cache.source, e.cache.carrierState]);
async function getWork(db: SupplierSqlExecutor, s: D28Source) {
  return (await rows<D28Work>(db, "SELECT * FROM miban_d28_logistics_work WHERE work_key=? FOR UPDATE", [workKey(s)]))[0] ?? null;
}
async function getTask(db: SupplierSqlExecutor, s: D28Source) {
  return (await rows<D28Task>(db, "SELECT task_key,status,version,CAST(assignee_id AS CHAR) AS assignee_id,audience,source_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_operation_tasks WHERE task_key=? FOR UPDATE", [taskKey(s)]))[0] ?? null;
}
async function audits(db: SupplierSqlExecutor, s: D28Source) {
  return rows<{ id: string; actorId: string; note: string; createdAt: number }>(db,
    "SELECT CAST(id AS CHAR) AS id,CAST(actor_id AS CHAR) AS actorId,note,created_at AS createdAt FROM miban_operation_audits WHERE task_key=? ORDER BY id DESC LIMIT 100", [taskKey(s)]);
}
function isChecked(history: Array<{ actorId: string; note: string }>, task: D28Task): boolean {
  return history.some(a => { try { const n = JSON.parse(a.note); return n.kind === "d28" && n.action === "check" && n.evidenceHash === task.source_hash && a.actorId === sid(task.assignee_id); } catch { return false; } });
}
async function appendAudit(db: SupplierSqlExecutor, s: D28Source, actorId: number, requestId: string, note: unknown, now: number) {
  await db.execute("INSERT INTO miban_operation_audits (task_key,actor_id,request_id,note,created_at) VALUES (?,?,?,?,?)", [taskKey(s), actorId, requestId, JSON.stringify(note), now]);
}
/** Business transaction hook. No DDL, new connection, provider calls, guessed epochs or role changes. */
export async function captureMibanD28ShipmentInTransaction(db: SupplierSqlExecutor, orderId: string, now = Date.now()): Promise<void> {
  const s = await load(db, orderId);
  if (s.status !== "shipped" || !s.trusted) return;
  await db.execute("UPDATE miban_d28_logistics_work SET status='superseded',updated_at=? WHERE order_id=? AND shipment_version<>? AND status<>'superseded'", [now, orderId, s.shipmentVersion]);
  await db.execute("UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE order_id=? AND category='logistics_exception' AND task_key LIKE 'd28:%' AND task_key<>? AND status<>'resolved'", [now, orderId, taskKey(s)]);
  await db.execute("INSERT IGNORE INTO miban_d28_logistics_work (work_key,order_id,shipment_version,observation,status,attempts,next_attempt_at,last_code,callback_received_at,created_at,updated_at) VALUES (?,?,?,'unknown','awaiting_enable',0,?,NULL,NULL,?,?)", [workKey(s), orderId, s.shipmentVersion, now, now, now]);
}

export function createMibanD28Service(deps: D28Dependencies) {
  const now = () => { const n = (deps.now ?? Date.now)(); if (!Number.isSafeInteger(n) || n < 0) throw new Error("物流时点无效"); return n; };
  async function tx<T>(fn: (db: SupplierSqlExecutor) => Promise<T>): Promise<T> {
    const c = await deps.connection(); if (!c) return fail("PRECONDITION_FAILED", "物流待办存储不可用");
    let committing = false;
    try { await c.beginTransaction(); const value = await fn(c); committing = true; await c.commit(); return value; }
    catch (error) { try { await c.rollback(); } catch { /* Unknown result must not be replayed automatically. */ }
      if (committing) fail("PRECONDITION_FAILED", "提交结果待核对，请沿用原请求编号查询，勿创建新请求"); throw error; }
    finally { if (c.release) await c.release(); else await (c as { end?: () => Promise<unknown> }).end?.(); }
  }
  async function evidence(s: D28Source): Promise<D28CacheEvidence> {
    if (!s.trusted) return { cache: { state: "unknown", observedAt: now(), sourceAt: null, source: null, stale: true, carrierCode: null, trackingNoMasked: null, carrierState: null, carrierStateLabel: "运单版本待核对", exception: false }, queryCode: null, subscriptionCode: null, subscriptionStatus: "disabled", callbackReceivedAt: null };
    return deps.evidence(s.shipment);
  }
  async function reconcile(db: SupplierSqlExecutor, s: D28Source): Promise<{ work: D28Work | null; task: D28Task | null; e: D28CacheEvidence }> {
    const e = await evidence(s), work = await getWork(db, s);
    const observation = classifyD28Evidence(e, now(), work?.created_at ?? now());
    let task = await getTask(db, s);
    if (work) await db.execute("UPDATE miban_d28_logistics_work SET observation=?,callback_received_at=?,updated_at=? WHERE work_key=?", [observation, e.callbackReceivedAt, now(), work.work_key]);
    if (s.status === "shipped" && s.trusted && observation === "transport_exception") {
      if (!task) {
        await db.execute("INSERT INTO miban_operation_tasks (task_key,order_id,supplier_id,case_id,category,audience,title,status,version,assignee_id,source_hash,source_at,created_at,updated_at) VALUES (?,?,?,NULL,'logistics_exception',?,'可靠物流异常待核对','open',1,NULL,?,?,?,?)", [taskKey(s), s.orderId, s.supplierId, s.supplierId ? "supplier" : "platform", evidenceHash(e), e.cache.sourceAt, now(), now()]);
      } else if (task.status === "open" && task.source_hash !== evidenceHash(e)) {
        await db.execute("UPDATE miban_operation_tasks SET source_hash=?,source_at=?,version=version+1,updated_at=? WHERE task_key=?", [evidenceHash(e), e.cache.sourceAt, now(), taskKey(s)]);
      } else if (task.status === "resolved" && work && work.observation === "normal") {
        await db.execute("UPDATE miban_operation_tasks SET status='open',assignee_id=NULL,source_hash=?,source_at=?,version=version+1,updated_at=? WHERE task_key=?", [evidenceHash(e), e.cache.sourceAt, now(), taskKey(s)]);
      }
      task = await getTask(db, s);
    }
    if (task?.status === "open" && task.source_hash !== evidenceHash(e)) {
      await db.execute("UPDATE miban_operation_tasks SET source_hash=?,source_at=?,version=version+1,updated_at=? WHERE task_key=?", [evidenceHash(e), e.cache.sourceAt ?? now(), now(), taskKey(s)]);
      task = await getTask(db, s);
    }
    return { work: work ? { ...work, observation, callback_received_at: e.callbackReceivedAt } : null, task, e };
  }
  async function dto(db: SupplierSqlExecutor, s: D28Source, work: D28Work | null, task: D28Task | null, e: D28CacheEvidence): Promise<D28Item> {
    const history = task ? await audits(db, s) : [];
    return { orderId: s.orderId, orderNo: s.orderNo, supplierId: s.supplierId, shipmentVersion: s.shipmentVersion,
      observation: classifyD28Evidence(e, now(), work?.created_at ?? now()), carrierState: e.cache.carrierState, sourceAt: e.cache.sourceAt,
      subscription: { status: work?.status ?? "not_enqueued", attempts: Number(work?.attempts ?? 0), nextAttemptAt: Number(work?.next_attempt_at ?? now()), lastCode: work?.last_code ?? null, callbackReceivedAt: e.callbackReceivedAt },
      task: task ? { id: task.task_key, status: task.status, version: Number(task.version), assigneeId: sid(task.assignee_id), audience: task.audience, checked: isChecked(history, task) } : null,
      history: history.map(a => ({ ...a, id: String(a.id), actorId: String(a.actorId), createdAt: Number(a.createdAt) })) };
  }
  async function candidates(db: SupplierSqlExecutor, supplierId: string | undefined, after: string, limit: number): Promise<string[]> {
    const selected = await rows<{ id: string }>(db, `SELECT CAST(o.id AS CHAR) AS id FROM miban_orders o ${supplierId ? "JOIN miban_supplier_order_scope s ON s.order_id=o.id JOIN miban_order_sellers v ON v.order_id=o.id AND v.supplier_id=s.supplier_id" : ""} WHERE (o.status='shipped' OR o.status='delivered' AND EXISTS (SELECT 1 FROM miban_operation_tasks t WHERE t.order_id=o.id AND t.category='logistics_exception' AND t.task_key LIKE 'd28:%' AND t.status='open')) AND o.id>? ${supplierId ? "AND s.supplier_id=?" : ""} ORDER BY o.id LIMIT ${limit}`, supplierId ? [after, supplierId] : [after]);
    return selected.map(o => String(o.id));
  }
  return {
    /** Explicit admin migration: authorize, rollback and release FIRST; DDL is never in a business transaction/read/worker. */
    async prepare(actor: D28Actor) {
      const check = await deps.connection(); if (!check) return fail("PRECONDITION_FAILED", "物流存储不可用");
      try { await check.beginTransaction(); if (!await authorize(check, actor)) forbidden(); await check.rollback(); }
      catch (error) { await check.rollback(); throw error; }
      finally { check.release?.(); }
      const db = await deps.connection(); if (!db) return fail("PRECONDITION_FAILED", "物流存储不可用");
      try { for (const ddl of MIBAN_D28_DDL) await db.execute(ddl); } finally { db.release?.(); }
    },
    async enqueueOwned(actor: D28Actor, orderId: string): Promise<void> {
      d28ResultSchema.shape.orderId.parse(orderId);
      await tx(async db => {
        await readCurrentMibanActor(db, actor);
        const [owner] = await rows<{ userId: string }>(db, "SELECT CAST(userId AS CHAR) AS userId FROM miban_orders WHERE id=? FOR UPDATE", [orderId]);
        if (!owner || String(owner.userId) !== String(actor.id)) forbidden();
        await captureMibanD28ShipmentInTransaction(db, orderId, now());
      });
    },
    async list(actor: D28Actor, raw: unknown): Promise<{ items: D28Item[]; nextOrderId: string | null }> {
      const input = d28PageSchema.parse(raw);
      return tx(async db => {
        const platform = await authorize(db, actor, input.supplierId);
        const ids = await candidates(db, input.supplierId, input.afterOrderId, input.limit);
        const items: D28Item[] = [];
        for (const id of ids) {
          const s = await load(db, id); await requireOwnership(db, actor, s, platform, input.supplierId);
          items.push(await dto(db, s, await getWork(db, s), await getTask(db, s), await evidence(s)));
        }
        return { items, nextOrderId: ids.length === input.limit ? ids[ids.length - 1] : null };
      });
    },
    async refresh(actor: D28Actor, raw: unknown) {
      const input = d28PageSchema.parse(raw);
      return tx(async db => {
        const platform = await authorize(db, actor, input.supplierId);
        const ids = await candidates(db, input.supplierId, input.afterOrderId, input.limit);
        for (const id of ids) { const s = await load(db, id); await requireOwnership(db, actor, s, platform, input.supplierId); await captureMibanD28ShipmentInTransaction(db, id, now()); await reconcile(db, s); }
        return { refreshed: ids.length, nextOrderId: ids.length === input.limit ? ids[ids.length - 1] : null };
      });
    },
    async result(actor: D28Actor, raw: unknown): Promise<{ state: "recorded" | "unknown"; receipt: D28Item | null }> {
      const input = d28ResultSchema.parse(raw);
      return tx(async db => {
        const platform = await authorize(db, actor, input.supplierId);
        const s = await load(db, input.orderId); await requireOwnership(db, actor, s, platform, input.supplierId);
        if (taskKey(s) !== input.taskId) fail("CONFLICT", "运单版本已变化，原请求需平台核对");
        const [r] = await rows<{ response_json: unknown }>(db, "SELECT input_hash,response_json FROM miban_operation_requests WHERE request_key=? FOR UPDATE", [`${actor.id}:${input.requestId}`]);
        if (!r) return { state: "unknown", receipt: null };
        const receipt = parse(r.response_json) as D28Item;
        if (receipt.orderId !== s.orderId || receipt.task?.id !== input.taskId || receipt.shipmentVersion !== s.shipmentVersion) forbidden();
        return { state: "recorded", receipt };
      });
    },
    async act(actor: D28Actor, raw: unknown): Promise<D28Item> {
      const input = d28ActionSchema.parse(raw);
      return tx(async db => {
        const platform = await authorize(db, actor, input.supplierId);
        const s = await load(db, input.orderId); await requireOwnership(db, actor, s, platform, input.supplierId);
        if (taskKey(s) !== input.taskId || !s.trusted) fail("CONFLICT", "当前运单版本或订单状态已变化，请刷新核查");
        const task = await getTask(db, s); if (!task) forbidden();
        if (sid(task.supplier_id) !== s.supplierId) forbidden();
        const key = `${actor.id}:${input.requestId}`, digest = hash({ kind: "d28", input });
        const [replay] = await rows<{ input_hash: string; response_json: unknown }>(db, "SELECT input_hash,response_json FROM miban_operation_requests WHERE request_key=? FOR UPDATE", [key]);
        if (replay) { if (replay.input_hash !== digest) fail("CONFLICT", "原请求编号对应其他内容，请先核对"); return parse(replay.response_json) as D28Item; }
        if (task.audience === "platform" && !platform) forbidden();
        if (!["shipped", "delivered"].includes(s.status)) fail("CONFLICT", "订单状态已变化，原案件请平台核对");
        const { e } = await reconcile(db, s), current = await getTask(db, s);
        if (!current || current.status !== "open" || Number(current.version) !== input.expectedVersion) fail("CONFLICT", "待办或证据已变化，请刷新核查");
        if (input.action === "claim") {
          if (current.assignee_id !== null && sid(current.assignee_id) !== String(actor.id)) fail("CONFLICT", "已由其他处理人认领，请升级平台协调");
          await db.execute("UPDATE miban_operation_tasks SET assignee_id=?,version=version+1,updated_at=? WHERE task_key=?", [actor.id, now(), input.taskId]);
        } else if (input.action === "escalate") {
          await db.execute("UPDATE miban_operation_tasks SET audience='platform',assignee_id=NULL,version=version+1,updated_at=? WHERE task_key=?", [now(), input.taskId]);
        } else {
          if (sid(current.assignee_id) !== String(actor.id)) fail("CONFLICT", "请由当前认领人先核查");
          if (input.action === "close" && !isChecked(await audits(db, s), current)) fail("PRECONDITION_FAILED", "必须先记录当前证据版本核查及处理结果，关闭不代表退款或签收");
          await db.execute("UPDATE miban_operation_tasks SET status=?,version=version+1,updated_at=? WHERE task_key=?", [input.action === "close" ? "resolved" : "open", now(), input.taskId]);
        }
        await appendAudit(db, s, actor.id, input.requestId, { kind: "d28", action: input.action, note: input.note, shipmentVersion: s.shipmentVersion, evidenceHash: evidenceHash(e), interpretation: "manual_logistics_only_no_refund_or_receipt" }, now());
        const result = await dto(db, s, await getWork(db, s), await getTask(db, s), e);
        await db.execute("INSERT INTO miban_operation_requests (request_key,input_hash,response_json) VALUES (?,?,?)", [key, digest, JSON.stringify(result)]);
        return result;
      });
    },
    /** Application-owned finite worker only; no scheduler, DDL, external enablement or browser credential access. */
    async cycle(raw: { limit?: number; afterOrderId?: string; actor?: D28Actor } = {}) {
      const input = d28PageSchema.parse({ limit: raw.limit ?? 10, afterOrderId: raw.afterOrderId ?? "0" });
      const ids = await tx(async db => {
        if (raw.actor && !await authorize(db, raw.actor)) forbidden();
        const scan = await candidates(db, undefined, input.afterOrderId, input.limit);
        const due = await rows<{ order_id: string }>(db, `SELECT order_id FROM miban_d28_logistics_work WHERE status IN ('awaiting_enable','pending','retry','inflight','awaiting_callback') AND next_attempt_at<=? ORDER BY next_attempt_at,work_key LIMIT ${input.limit}`, [now()]);
        return { scan, due: due.map(w => String(w.order_id)) };
      });
      let attempted = 0;
      // Each phase is bounded; scan cursor never suppresses due recovery of an earlier order.
      for (const orderId of Array.from(new Set(ids.scan.concat(ids.due)))) {
        const reservation = await tx(async db => {
          if (raw.actor && !await authorize(db, raw.actor)) forbidden();
          const s = await load(db, orderId);
          if (s.status !== "shipped" || !s.trusted) {
            await db.execute("UPDATE miban_d28_logistics_work SET status='stopped',updated_at=? WHERE order_id=? AND status NOT IN ('stopped','superseded')", [now(), orderId]);
            return null;
          }
          await captureMibanD28ShipmentInTransaction(db, orderId, now());
          const { work, e } = await reconcile(db, s); if (!work) return null;
          if (e.callbackReceivedAt !== null && !["abort", "error"].includes(e.subscriptionStatus)) {
            await db.execute("UPDATE miban_d28_logistics_work SET status='subscribed',updated_at=? WHERE work_key=?", [now(), work.work_key]); return null;
          }
          if (["blocked", "exhausted", "needs_check"].includes(work.status) || work.status === "subscribed" && !["abort", "error"].includes(e.subscriptionStatus) || Number(work.next_attempt_at) > now()) return null;
          if (!deps.subscriptionEnabled()) {
            await db.execute("UPDATE miban_d28_logistics_work SET status='awaiting_enable',next_attempt_at=?,updated_at=? WHERE work_key=?", [now() + D28_CALLBACK_WAIT_MS, now(), work.work_key]); return null;
          }
          if (["active", "shutdown"].includes(e.subscriptionStatus)) {
            const status = now() - Number(work.created_at) >= D28_CALLBACK_WAIT_MS ? "needs_check" : "awaiting_callback";
            await db.execute("UPDATE miban_d28_logistics_work SET status=?,next_attempt_at=?,updated_at=? WHERE work_key=?", [status, Number(work.created_at) + D28_CALLBACK_WAIT_MS, now(), work.work_key]); return null;
          }
          if (work.status === "inflight" || Number(work.attempts) >= D28_MAX_ATTEMPTS) {
            await db.execute("UPDATE miban_d28_logistics_work SET status='needs_check',last_code='OUTCOME_UNKNOWN',updated_at=? WHERE work_key=?", [now(), work.work_key]); return null;
          }
          const attempt = Number(work.attempts) + 1;
          // Durable intent precedes network; a crash never forgets a consumed attempt.
          await db.execute("UPDATE miban_d28_logistics_work SET status='inflight',attempts=?,next_attempt_at=?,updated_at=? WHERE work_key=?", [attempt, now() + D28_LEASE_MS, now(), work.work_key]);
          return { version: s.shipmentVersion, workKey: work.work_key, attempt };
        });
        if (!reservation) continue;
        await tx(async db => {
          if (raw.actor && !await authorize(db, raw.actor)) forbidden();
          const s = await load(db, orderId), work = await getWork(db, s);
          if (s.status !== "shipped" || s.shipmentVersion !== reservation.version || !work || work.status !== "inflight" || Number(work.attempts) !== reservation.attempt) return;
          if (!deps.subscriptionEnabled()) { await db.execute("UPDATE miban_d28_logistics_work SET status='awaiting_enable',next_attempt_at=?,updated_at=? WHERE work_key=?", [now() + D28_CALLBACK_WAIT_MS, now(), work.work_key]); return; }
          // Keep the current order/version lock while invoking the EXISTING provider/cache service.
          // Correction cannot race an old-waybill side effect into a current task.
          attempted += 1;
          try { await deps.subscribe(s.shipment); }
          catch { await db.execute("UPDATE miban_d28_logistics_work SET status='needs_check',last_code='OUTCOME_UNKNOWN',updated_at=? WHERE work_key=?", [now(), work.work_key]); return; }
          const e = await evidence(s), code = e.subscriptionCode;
          let status: string, next: number = now() + D28_CALLBACK_WAIT_MS;
          if (["active", "shutdown"].includes(e.subscriptionStatus)) status = e.callbackReceivedAt === null ? "awaiting_callback" : "subscribed";
          else if (["600", "601", "702"].includes(code ?? "")) status = "blocked";
          else { status = reservation.attempt >= D28_MAX_ATTEMPTS ? "exhausted" : "retry"; next = now() + d28RetryDelay(reservation.attempt); }
          await db.execute("UPDATE miban_d28_logistics_work SET status=?,next_attempt_at=?,last_code=?,callback_received_at=?,updated_at=? WHERE work_key=?", [status, next, code, e.callbackReceivedAt, now(), work.work_key]);
          await reconcile(db, s);
        });
      }
      return { scanned: ids.scan.length, due: ids.due.length, attempted, nextOrderId: ids.scan.length === input.limit ? ids.scan[ids.scan.length - 1] : "0" };
    },
  };
}

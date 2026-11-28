import { TRPCError } from "@trpc/server";
import { createD42ReadMeter, type D42ReadMeter } from "./miban-architecture-d42-performance";
import { getDbTransactionConnection } from "./db";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { getLogisticsServiceHealth, getShipmentLogisticsCacheOnly, type ShipmentLogisticsInput } from "./miban-logistics";
import { d28ShipmentVersion } from "./miban-architecture-d28-version";
import { merchantProfileSchema } from "../shared/miban-merchant";
import { getLogisticsStateLabel } from "../shared/miban-logistics";
import {
  mibanOperationsHealthInputSchema, mibanHealthReviewSummarySchema, mibanHealthInventorySummarySchema, mibanShipmentCacheOnlySchema,
  type MibanOperationsHealthInput, type MibanOperationsHealthDTO, type MibanHealthSection,
  type MibanHealthReviewSummary, type MibanHealthInventorySummary, type MibanNotificationHealth, type MibanQualificationHealth,
  type MibanShipmentHealth, type MibanShipmentCacheOnly,
} from "../shared/miban-operations-health";
import type { AdminLogisticsHealth } from "../shared/miban-logistics";

export interface OperationsHealthSqlExecutor { execute(sql: string, values?: unknown[]): Promise<unknown> }
export interface OperationsHealthConnection extends OperationsHealthSqlExecutor {
  beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>;
  release?: () => void; end?: () => Promise<unknown>;
}
export type OperationsHealthConnectionFactory = () => Promise<OperationsHealthConnection | null>;
export type MibanOperationsHealthReadProvider = (db: OperationsHealthSqlExecutor, context: {
  actorId: number; observedAt: number; input: MibanOperationsHealthInput;
}) => Promise<MibanHealthSection<MibanHealthReviewSummary>>;
export type MibanOperationsHealthInventoryReadProvider = (db: OperationsHealthSqlExecutor, context: {
  actorId: number; observedAt: number; input: MibanOperationsHealthInput;
}) => Promise<MibanHealthSection<MibanHealthInventorySummary>>;
export type MibanOperationsHealthDependencies = {
  connection?: OperationsHealthConnectionFactory; now?: () => number;
  logisticsHealth?: () => Promise<AdminLogisticsHealth>;
  shipmentCacheOnly?: (input: Pick<ShipmentLogisticsInput, "trackingCompany" | "trackingNo" | "shipmentVersion">) => Promise<MibanShipmentCacheOnly>;
  aftersaleReview?: MibanOperationsHealthReadProvider; inventory?: MibanOperationsHealthInventoryReadProvider;
};
const defaultConnection: OperationsHealthConnectionFactory = () => {
  if (process.env.NETWORK_FAIL_CLOSED) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "只读健康测试必须注入隔离连接" });
  return getDbTransactionConnection();
};
function epoch(value: unknown): number {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value))) throw new Error("Invalid source time");
  const n = Number(value); if (!Number.isSafeInteger(n) || n < 0) throw new Error("Invalid source time"); return n;
}
function decimalId(value: unknown, allowZero = false): string {
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw new Error("Unsafe source integer");
  const text = String(value); if (!/^(?:0|[1-9]\d*)$/.test(text) || !allowZero && text === "0") throw new Error("Invalid source integer"); return text;
}
function known<T>(source: string, observedAt: number, data: T, sourceAt: number | null = null): MibanHealthSection<T> {
  return { state: "known", observedAt, sourceAt, source, reason: null, data };
}
function unknown<T>(source: string, observedAt: number): MibanHealthSection<T> {
  return { state: "unknown", observedAt, sourceAt: null, source, reason: "not_connected", data: null };
}
function missing(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; cause?: { code?: string } };
  return e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146 || e?.cause?.code === "ER_NO_SUCH_TABLE";
}
async function section<T>(source: string, observedAt: number, work: () => Promise<MibanHealthSection<T>>): Promise<MibanHealthSection<T>> {
  try { return await work(); } catch (error) {
    if (error instanceof TRPCError && ["FORBIDDEN", "UNAUTHORIZED"].includes(error.code)) throw error;
    const e = error as { code?: string; errno?: number; fatal?: boolean };
    // Deadlock/connection failure may have rolled back the whole transaction and released role locks.
    // Abort the complete read before private IO; no retry and no section-level fake success.
    if (e?.fatal || e?.errno === 1213 || ["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT", "ECONNRESET", "ECONNREFUSED", "EPIPE", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST", "PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR"].includes(String(e?.code))) throw error;
    return { state: missing(error) ? "unknown" : "error", observedAt, sourceAt: null, source,
      reason: missing(error) ? "source_missing" : "source_unreadable", data: null };
  }
}
/** Enforce read-only on every injected same-executor adapter too; connections never escape. */
function readonlyExecutor(db: OperationsHealthSqlExecutor, meter: D42ReadMeter): OperationsHealthSqlExecutor {
  return { execute(sql, values) {
    if (!/^SELECT\s/i.test(sql) || /;|\b(?:INTO|OUTFILE|DUMPFILE|GET_LOCK|RELEASE_LOCK|SLEEP|BENCHMARK)\b/i.test(sql)) throw new Error("Health executor is read-only");
    return meter.measureSql(sql, () => db.execute(sql, values));
  } };
}
async function rows(db: OperationsHealthSqlExecutor, sql: string, values: unknown[] = []): Promise<Record<string, any>[]> {
  const result = (await db.execute(sql, values) as [unknown, unknown])[0];
  if (!Array.isArray(result)) throw new Error("Unreadable source"); return result;
}
function pageClause(page: number, size: number): string { return `LIMIT ${size} OFFSET ${(page - 1) * size}`; }
const safeError = (value: unknown) => typeof value === "string" && /^inbox_write:(?:ER_LOCK_DEADLOCK|ER_LOCK_WAIT_TIMEOUT|ER_DUP_ENTRY|FAILED|ECONNRESET|ETIMEDOUT)$/.test(value) ? value : "inbox_write:FAILED";
async function notificationSection(db: OperationsHealthSqlExecutor, input: MibanOperationsHealthInput, now: number): Promise<MibanHealthSection<MibanNotificationHealth>> {
  const [c] = await rows(db, `SELECT CAST(COUNT(CASE WHEN status='pending' THEN 1 END) AS CHAR) AS pending,CAST(COUNT(CASE WHEN status='failed' THEN 1 END) AS CHAR) AS failed,CAST(COUNT(CASE WHEN (status='pending' OR (status='failed' AND attempts<10)) AND next_attempt_at<=? THEN 1 END) AS CHAR) AS due,CAST(COUNT(CASE WHEN status='failed' AND attempts>=10 THEN 1 END) AS CHAR) AS exhausted,CAST(COUNT(CASE WHEN status IN ('pending','failed') THEN 1 END) AS CHAR) AS backlog,MIN(CASE WHEN status IN ('pending','failed') THEN created_at END) AS oldestBacklogAt,MAX(created_at) AS sourceAt FROM miban_operation_outbox`, [now]);
  if (!c) throw new Error("Missing aggregate");
  const data = await rows(db, `SELECT CAST(order_id AS CHAR) AS orderId,attempts,last_error,next_attempt_at,created_at FROM miban_operation_outbox WHERE status='failed' ORDER BY next_attempt_at,event_key ${pageClause(input.notificationPage, input.pageSize)}`);
  return known("outbox_events", now, {
    page: input.notificationPage, pageSize: input.pageSize, total: decimalId(c.failed, true),
    pending: decimalId(c.pending, true), failed: decimalId(c.failed, true), due: decimalId(c.due, true),
    exhausted: decimalId(c.exhausted, true), backlog: decimalId(c.backlog, true), oldestBacklogAt: c.oldestBacklogAt == null ? null : epoch(c.oldestBacklogAt),
    items: data.map(r => ({ orderId: r.orderId == null ? null : decimalId(r.orderId), attempts: epoch(r.attempts), errorCode: safeError(r.last_error), nextAttemptAt: epoch(r.next_attempt_at), createdAt: epoch(r.created_at) })),
  }, c.sourceAt == null ? null : epoch(c.sourceAt));
}
async function qualificationSection(db: OperationsHealthSqlExecutor, input: MibanOperationsHealthInput, now: number): Promise<MibanHealthSection<MibanQualificationHealth>> {
  const [c] = await rows(db, "SELECT CAST(COUNT(*) AS CHAR) AS total,MAX(p.updated_at) AS sourceAt FROM miban_suppliers s LEFT JOIN miban_merchant_profiles p ON p.supplier_id=s.id");
  if (!c) throw new Error("Missing aggregate");
  const data = await rows(db, `SELECT CAST(s.id AS CHAR) AS supplierId,s.active,CAST(p.version AS CHAR) AS version,p.profile_json,p.reviewed_by,p.reviewed_at,p.updated_at FROM miban_suppliers s LEFT JOIN miban_merchant_profiles p ON p.supplier_id=s.id ORDER BY s.id ${pageClause(input.qualificationPage, input.pageSize)}`);
  const today = new Date(now).toISOString().slice(0, 10), boundary = new Date(now + input.qualificationWindowDays * 86400000).toISOString().slice(0, 10);
  const items: MibanQualificationHealth["items"] = data.map(r => {
    const item: MibanQualificationHealth["items"][number] = { supplierId: decimalId(r.supplierId), active: r.active === 1 || r.active === "1", version: r.version == null ? null : decimalId(r.version), sourceAt: r.updated_at == null ? null : epoch(r.updated_at), state: "unknown", qualifications: [] };
    if (!item.active) { item.state = "inactive"; return item; }
    if (r.profile_json == null) return item;
    try {
      const profile = merchantProfileSchema.parse(typeof r.profile_json === "string" ? JSON.parse(r.profile_json) : r.profile_json);
      if (profile.reviewStatus !== "approved" || r.reviewed_by == null || r.reviewed_at == null) { item.state = "unverified"; return item; }
      decimalId(r.reviewed_by); epoch(r.reviewed_at);
      item.qualifications = profile.qualifications.map(q => ({ validFrom: q.validFrom, validUntil: q.validUntil, productKeys: q.productKeys.slice(),
        state: q.validFrom > today ? "not_started" : q.validUntil < today ? "expired" : q.validUntil <= boundary ? "expiring" : "valid" }));
      if (!item.qualifications.length) item.state = "not_applicable";
      else item.state = item.qualifications.some(q => q.state === "expired") ? "expired" : item.qualifications.some(q => q.state === "not_started") ? "not_started" : item.qualifications.some(q => q.state === "expiring") ? "expiring" : "valid";
    } catch { item.state = "unknown"; item.qualifications = []; }
    return item;
  });
  return known("current_merchant_profiles", now, { page: input.qualificationPage, pageSize: input.pageSize, total: decimalId(c.total, true), windowDays: input.qualificationWindowDays, dateBasis: "UTC_inclusive", items }, c.sourceAt == null ? null : epoch(c.sourceAt));
}
async function refundSection(db: OperationsHealthSqlExecutor, input: MibanOperationsHealthInput, now: number): Promise<MibanHealthSection<MibanHealthReviewSummary>> {
  const where = "FROM miban_operation_tasks WHERE category='refund_review' AND audience='platform' AND status='open'";
  const [c] = await rows(db, `SELECT CAST(COUNT(*) AS CHAR) AS total,MAX(updated_at) AS sourceAt ${where}`); if (!c) throw new Error("Missing aggregate");
  const data = await rows(db, `SELECT CAST(order_id AS CHAR) AS orderId,CAST(case_id AS CHAR) AS caseId,source_at ${where} ORDER BY updated_at DESC,task_key ${pageClause(input.refundPage, input.pageSize)}`);
  return known("persisted_refund_review_projection", now, { page: input.refundPage, pageSize: input.pageSize, total: decimalId(c.total, true), interpretation: "persisted_refund_review_projection",
    items: data.map(r => ({ orderId: decimalId(r.orderId), caseId: r.caseId == null ? null : decimalId(r.caseId), sourceAt: r.source_at == null ? null : epoch(r.source_at) })) }, c.sourceAt == null ? null : epoch(c.sourceAt));
}
async function shipmentSection(db: OperationsHealthSqlExecutor, input: MibanOperationsHealthInput, now: number, read: NonNullable<MibanOperationsHealthDependencies["shipmentCacheOnly"]>): Promise<MibanHealthSection<MibanShipmentHealth>> {
  const [c] = await rows(db, "SELECT CAST(COUNT(*) AS CHAR) AS total FROM miban_orders WHERE status='shipped'"); if (!c) throw new Error("Missing aggregate");
  // Select current order identities under shared order locks, before private cache IO; no old waybill carry-over.
  const candidates = await rows(db, `SELECT CAST(id AS CHAR) AS orderId,trackingCompany,trackingNo,UNIX_TIMESTAMP(updatedAt)*1000 AS sourceAt FROM miban_orders WHERE status='shipped' ORDER BY id ${pageClause(input.shipmentPage, input.pageSize)} FOR SHARE`);
  const items: MibanShipmentHealth["items"] = [];
  for (const o of candidates) {
    const [s] = await rows(db, "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=?", [decimalId(o.orderId)]);
    const trusted = !!s && s.scopeSupplierId != null && s.sellerSupplierId != null && decimalId(s.scopeSupplierId) === decimalId(s.sellerSupplierId);
    const [shippingAudit] = await rows(db, "SELECT CAST(id AS CHAR) AS id FROM miban_supplier_audit WHERE order_id=? AND action IN ('ship','correct_tracking') ORDER BY id DESC LIMIT 1 FOR SHARE", [decimalId(o.orderId)]);
    const cache = mibanShipmentCacheOnlySchema.parse(await read({ trackingCompany: o.trackingCompany ?? "", trackingNo: o.trackingNo ?? "", ...(shippingAudit?.id ? { shipmentVersion: d28ShipmentVersion(decimalId(o.orderId), o.trackingCompany ?? "", o.trackingNo ?? "", String(shippingAudit.id)) } : {}) }));
    cache.carrierStateLabel = getLogisticsStateLabel(cache.carrierState);
    cache.exception = cache.state === "known" && !cache.stale && cache.sourceAt !== null && cache.sourceAt <= now && cache.source !== null && ["2", "13", "14"].includes(String(cache.carrierState));
    if (cache.state === "known" && (cache.sourceAt === null || cache.sourceAt > now || cache.source === null || cache.carrierState === null)) throw new Error("Unverified cache fact");
    items.push({ orderId: decimalId(o.orderId), supplierId: trusted ? decimalId(s.scopeSupplierId) : null, ownershipTrusted: trusted, cache });
  }
  const sourceTimes = candidates.filter(o => o.sourceAt != null).map(o => epoch(o.sourceAt));
  return known("current_order_cache_only", now, { page: input.shipmentPage, pageSize: input.pageSize, total: decimalId(c.total, true),
    pageKnown: String(items.filter(i => i.cache.state === "known").length), pageUnknown: String(items.filter(i => i.cache.state !== "known").length),
    pageStale: String(items.filter(i => i.cache.state === "known" && i.cache.stale).length), pageExceptions: String(items.filter(i => i.cache.state === "known" && !i.cache.stale && i.cache.exception).length), items }, sourceTimes.length ? Math.max(...sourceTimes) : null);
}
async function adapterSection(provider: MibanOperationsHealthReadProvider | undefined, db: OperationsHealthSqlExecutor, context: { actorId: number; observedAt: number; input: MibanOperationsHealthInput }, source: string): Promise<MibanHealthSection<MibanHealthReviewSummary>> {
  if (!provider) return unknown(source, context.observedAt);
  const result = await provider(db, context);
  if (result.state !== "known") return { ...unknown<MibanHealthReviewSummary>(source, context.observedAt), state: result.state === "error" ? "error" : "unknown", reason: result.state === "error" ? "source_unreadable" : "not_connected" };
  return known(source, context.observedAt, mibanHealthReviewSummarySchema.parse(result.data), result.sourceAt == null ? null : epoch(result.sourceAt));
}
async function inventoryAdapterSection(provider: MibanOperationsHealthInventoryReadProvider | undefined, db: OperationsHealthSqlExecutor, context: { actorId: number; observedAt: number; input: MibanOperationsHealthInput }): Promise<MibanHealthSection<MibanHealthInventorySummary>> {
  const source = "inventory_read_only_adapter";
  if (!provider) return unknown(source, context.observedAt);
  const result = await provider(db, context);
  if (result.state !== "known") return { ...unknown<MibanHealthInventorySummary>(source, context.observedAt), state: result.state === "error" ? "error" : "unknown", reason: result.state === "error" ? "source_unreadable" : "not_connected" };
  return known(source, context.observedAt, mibanHealthInventorySummarySchema.parse(result.data), result.sourceAt == null ? null : epoch(result.sourceAt));
}
export function createMibanOperationsHealthService(dependencies: MibanOperationsHealthDependencies = {}) {
  const connection = dependencies.connection ?? defaultConnection;
  return { async adminHealth(actor: { id: number; role?: string }, raw: unknown): Promise<MibanOperationsHealthDTO> {
    const input = mibanOperationsHealthInputSchema.parse(raw), observedAt = epoch((dependencies.now ?? Date.now)());
    if (!Number.isSafeInteger(actor.id) || actor.id <= 0) throw new TRPCError({ code: "FORBIDDEN", message: "本人账户权限不可用" });
    const meter = createD42ReadMeter("operations_health");
    let db: OperationsHealthConnection | null;
    let result: MibanOperationsHealthDTO;
    try { db = await connection(); } catch (error) {
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "健康只读连接不可用，不展示旧数据或宣称正常" });
    }
    if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "健康只读数据库未就绪" });
    try {
      await db.beginTransaction(); const readDb = readonlyExecutor(db, meter);
      if ((await readCurrentMibanActor(readDb, actor)).role !== "super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "当前本人无运营健康权限" });
      const context = { actorId: actor.id, observedAt, input };
      result = {
        actorId: actor.id, observedAt, readOnly: true,
        notifications: await section("outbox_events", observedAt, () => notificationSection(readDb, input, observedAt)),
        qualifications: await section("current_merchant_profiles", observedAt, () => qualificationSection(readDb, input, observedAt)),
        refundReview: await section("persisted_refund_review_projection", observedAt, () => refundSection(readDb, input, observedAt)),
        shipments: await section("current_order_cache_only", observedAt, () => shipmentSection(readDb, input, observedAt, dependencies.shipmentCacheOnly ?? getShipmentLogisticsCacheOnly)),
        logisticsService: await section("local_logistics_telemetry", observedAt, async () => {
          const data = await (dependencies.logisticsHealth ?? getLogisticsServiceHealth)();
          if (data.storageWarning) return { state: "unknown", observedAt, sourceAt: null, source: "local_logistics_telemetry", reason: "storage_unreadable", data: null };
          return known("local_logistics_telemetry", observedAt, data, data.recent.length ? Math.max(...data.recent.map(r => Date.parse(r.at))) : null);
        }),
        aftersaleReview: await section("aftersale_read_only_adapter", observedAt, () => adapterSection(dependencies.aftersaleReview, readDb, context, "aftersale_read_only_adapter")),
        inventory: await section("inventory_read_only_adapter", observedAt, () => inventoryAdapterSection(dependencies.inventory, readDb, context)),
      };
      // Read result cannot escape on commit/connection ambiguity; no writes, failure recorder or retry.
      await db.commit();
    } catch (error) {
      try { await db.rollback(); } catch { /* Never fabricate successful read or retry. */ }
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "健康只读事务未能可靠完成，请核对来源；未返回成功数据，不自动重试" });
    } finally {
      try { if (db.release) db.release(); else await db.end?.(); }
      catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "健康只读连接释放未确认，不返回成功数据" }); }
    }
    return { ...result, readMetrics: meter.snapshot(Date.now()) };
  } };
}
export function createMibanOperationsHealthRouter(dependencies: MibanOperationsHealthDependencies = {}) {
  const service = createMibanOperationsHealthService(dependencies);
  return router({ adminHealth: mibanProtectedProcedure.input(mibanOperationsHealthInputSchema).query(({ ctx, input }) => service.adminHealth({ id: ctx.user.id }, input)) });
}
export const mibanOperationsHealthRouter = createMibanOperationsHealthRouter();

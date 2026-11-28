import { assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { z } from "zod";
import { isMibanD32SettledComplaintInTransaction } from "./miban-architecture-d32-communication";
import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { paymentDecimalUnits } from "../shared/miban-wallet-payment";
import { MIBAN_OPERATIONS_DDL } from "./miban-operations-schema";
import {
  mibanOperationEventSchema, mibanOperationsPageSchema, mibanOperationsMyPageSchema,
  mibanOperationsDetailSchema, mibanOperationsMyDetailSchema, mibanOperationsCycleSchema,
  mibanOperationsNotificationsSchema, mibanOperationsMarkReadSchema, mibanOperationsTakeSchema,
  mibanOperationsReminderSchema, MIBAN_INTERNAL_REMINDER_DISCLAIMER,
  type MibanOperationEvent, type MibanTaskDTO, type MibanTaskPageDTO, type MibanTaskDetailDTO,
  type MibanNotificationDTO, type MibanNotificationPageDTO, type MibanOperationLink,
  type MibanOperationsCycleResult, type MibanReminderRuleDTO, type MibanTaskCategory,
} from "../shared/miban-operations";

export interface OperationsSqlExecutor { execute(sql: string, values?: unknown[]): Promise<unknown> }
export interface OperationsConnection extends OperationsSqlExecutor {
  beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>;
  release?: () => void; end?: () => Promise<unknown>;
}
export type OperationsConnectionFactory = () => Promise<OperationsConnection | null>;
export type OperationsActor = { id: number; role?: string };
export type MibanOperationsDependencies = { connection?: OperationsConnectionFactory; now?: () => number; limit?: number };
const defaultConnection: OperationsConnectionFactory = () => {
  if (process.env.NETWORK_FAIL_CLOSED) throw new Error("NETWORK_FAIL_CLOSED: 必须注入独立验证连接");
  return getDbTransactionConnection();
};
function fail(code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED", message: string): never { throw new TRPCError({ code, message }); }
function forbidden(): never { return fail("FORBIDDEN", "当前本人无此米伴订单、商家或通知权限"); }
function unavailable(): never { return fail("PRECONDITION_FAILED", "米伴待办通知基础设施未就绪，请完成批准的迁移后重试"); }
function missing(error: unknown): boolean { const e = error as { code?: string; errno?: number; cause?: { code?: string } }; return e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146 || e?.cause?.code === "ER_NO_SUCH_TABLE"; }
async function rows<T = Record<string, any>>(db: OperationsSqlExecutor, sql: string, values: unknown[] = []): Promise<T[]> {
  const result = (await db.execute(sql, values) as [T[], unknown])[0];
  if (!Array.isArray(result)) throw new Error("待办读取结果异常");
  return result;
}
/** Private handoff only: tx confirms full rollback before delivery may record a failure elsewhere. */
class InboxDeliveryRollback extends Error {
  rolledBack = false;
  constructor(readonly failure: unknown, readonly event: Record<string, any>) {
    super("Inbox delivery requires full rollback"); Object.setPrototypeOf(this, InboxDeliveryRollback.prototype);
  }
}
async function close(db: OperationsConnection) { if (db.release) db.release(); else await db.end?.(); }
async function tx<T>(factory: OperationsConnectionFactory, work: (db: OperationsSqlExecutor) => Promise<T>, deadlockRetries = 0): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const db = await factory(); if (!db) unavailable();
    let committing = false;
    try { await db.beginTransaction(); const result = await work(db); committing = true; await db.commit(); return result; }
    catch (error) {
      let rolledBack = false;
      try { await db.rollback(); rolledBack = true; } catch { /* Preserve the failure, never claim delivery or retry uncertain state. */ }
      if (missing(error)) unavailable();
      if (error instanceof InboxDeliveryRollback && !committing && rolledBack) error.rolledBack = true;
      const e = error as { code?: string; errno?: number };
      // Opt-in only for reminder rules: a confirmed victim rollback permits a fresh transaction.
      // Never retry commit/connection ambiguity, permission/version errors or notification delivery.
      if (!committing && rolledBack && attempt < deadlockRetries && (e?.code === "ER_LOCK_DEADLOCK" || e?.errno === 1213)) continue;
      throw error;
    }
    finally { await close(db); }
  }
}
async function readConnection<T>(factory: OperationsConnectionFactory, work: (db: OperationsSqlExecutor) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) unavailable();
  try { return await work(db); } catch (error) { if (missing(error)) unavailable(); throw error; } finally { await close(db); }
}
const digest = (value: unknown): string => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function parse(value: unknown): any { return typeof value === "string" ? JSON.parse(value) : value; }
function timestamp(value: unknown): number { const result = value instanceof Date ? value.getTime() : typeof value === "number" ? value : new Date(String(value)).getTime(); if (!Number.isFinite(result)) throw new Error("真实源时间无效"); return result; }
const nullableId = (value: unknown): number | null => value == null ? null : Number(value);
/** Mutation preflight must authorize BEFORE this initializer; never invoke from reads/hooks/cycles. */
export async function ensureMibanOperationsInfrastructure(factory: OperationsConnectionFactory = defaultConnection): Promise<void> {
  await readConnection(factory, async db => { for (const ddl of MIBAN_OPERATIONS_DDL) await db.execute(ddl); });
}
async function admin(db: OperationsSqlExecutor, actor: OperationsActor): Promise<void> { if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") forbidden(); }
async function supplier(db: OperationsSqlExecutor, actor: OperationsActor, supplierId: number): Promise<void> {
  await readCurrentMibanActor(db, actor);
  const [entity] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR SHARE", [supplierId]);
  const [member] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR SHARE", [supplierId, actor.id]);
  if (Number(entity?.active) !== 1 || Number(member?.active) !== 1) forbidden();
  await assertMibanD10FullSupplierAccessInTransaction(db, String(supplierId));
  await assertD11CapabilityInTransaction(db, actor, String(supplierId), "aftersale");
}
async function authorizeAudience(db: OperationsSqlExecutor, actor: OperationsActor, audience: string, supplierId?: number) {
  if (audience === "platform") await admin(db, actor);
  else if (audience === "supplier") { if (!supplierId) forbidden(); await supplier(db, actor, supplierId); }
  else await readCurrentMibanActor(db, actor);
}

type Source = {
  order: Record<string, any>; supplierId: number | null; ownershipTrusted: boolean;
  cases: Record<string, any>[]; legacy: Record<string, any>[]; payments: Record<string, any>[];
  failures: Record<string, any>[]; openCases: Record<string, any>[]; legacyOpen: boolean; intervention: boolean; refundReview: boolean; fullyRefunded: boolean;
  hash: string;
};
/** Caller already holds actor/membership locks. Hooks only take order->case/payment/task locks,
 * NEVER users/suppliers, and never another connection or transaction. */
async function source(db: OperationsSqlExecutor, orderId: number): Promise<Source> {
  const [order] = await rows(db, "SELECT id,orderNo,userId,status,createdAt,updatedAt,scheduledShipDate,UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms,UNIX_TIMESTAMP(updatedAt)*1000 AS order_updated_at_ms FROM miban_orders WHERE id=? FOR UPDATE", [orderId]);
  if (!order) forbidden();
  for (const [target, key] of [["createdAt", "order_created_at_ms"], ["updatedAt", "order_updated_at_ms"]]) {
    if (order[key] == null) continue;
    const instant = Number(order[key]);
    if (!Number.isSafeInteger(instant) || instant < 0) throw new Error("订单实际时间来源异常");
    order[target] = instant;
  }
  const [ownership] = await rows(db, "SELECT s.supplier_id AS scopeSupplierId,v.supplier_id AS sellerSupplierId,v.order_id AS sellerOrderId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=?", [orderId]);
  const ownershipTrusted = !!ownership && ownership.sellerOrderId != null && nullableId(ownership.scopeSupplierId) === nullableId(ownership.sellerSupplierId);
  const supplierId = ownershipTrusted ? nullableId(ownership!.scopeSupplierId) : null;
  const cases = await rows(db, "SELECT id,type,status,refund_status,user_id,order_id,supplier_id,version,active_order_id,wallet_payments_json,created_at,updated_at FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE", [orderId]);
  // Legacy table is an actual dispute source, not optional empty fiction. Missing table fails closed.
  const legacy = await rows(db, "SELECT id,status,created_at FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE", [orderId]);
  const payments = await rows(db, "SELECT user_id,asset_code,amount,refunded,refund_entry_id FROM miban_order_wallet_payments WHERE order_id=? ORDER BY asset_code FOR UPDATE", [orderId]);
  let paymentValid = payments.length > 0;
  const assets: string[] = [];
  for (const p of payments) {
    try { if (Number(p.user_id) !== Number(order.userId) || typeof p.amount !== "string" || !/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(p.amount) || paymentDecimalUnits(p.amount) <= BigInt(0) || !/^[A-Z0-9_]{1,16}$/.test(String(p.asset_code)) || assets.includes(String(p.asset_code)) || ![0, 1].includes(Number(p.refunded))) paymentValid = false; }
    catch { paymentValid = false; }
    assets.push(String(p.asset_code));
  }
  const hasRefundEntry = (p: Record<string, any>): boolean => /^\d+$/.test(String(p.refund_entry_id)) && BigInt(String(p.refund_entry_id)) > BigInt(0);
  const oldFullyRefunded = paymentValid && payments.every(p => Number(p.refunded) === 1 && hasRefundEntry(p));
  const { readMibanItemsOperationSourceInTransaction } = await import("./miban-platform-phase3-operations-source");
  const itemSource = await readMibanItemsOperationSourceInTransaction(db, { orderId, buyerId: Number(order.userId), supplierId });
  const fullyRefunded = oldFullyRefunded || itemSource.fullyRefunded;
  const settledComplaints = new Set<string>();
  for (const c of cases) if (c.status === "settled" && await isMibanD32SettledComplaintInTransaction(db, c)) settledComplaints.add(String(c.id));
  const openCases = cases.filter(c => !settledComplaints.has(String(c.id)) && c.status !== "rejected" && !(c.status === "refunded" && c.refund_status === "refunded" && oldFullyRefunded)).concat(itemSource.openCases);
  const legacyOpen = legacy.some(c => c.status !== "rejected");
  const intervention = openCases.filter(c => c.source_kind !== "items").some(c => ! ["pending", "replied"].includes(String(c.status)) || nullableId(c.supplier_id) !== supplierId) || legacyOpen || itemSource.intervention;
  const failures = await rows(db, "SELECT case_id,failure_code,created_at FROM miban_operation_refund_failures WHERE order_id=? ORDER BY failure_key FOR UPDATE", [orderId]);
  const refundReview = itemSource.refundReview || failures.length > 0 && !oldFullyRefunded || cases.some(c => ["needs_review", "failed"].includes(c.refund_status) || (c.status === "refunded" || c.refund_status === "refunded") && !oldFullyRefunded) || order.status === "cancelled" && !fullyRefunded || payments.some(p => Number(p.refunded) === 1 && !hasRefundEntry(p)) || payments.length > 0 && !paymentValid;
  // Buyer/row validity and the complete ordered payment collection affect authorization
  // and refund review even when amount/refund flags have not changed. This is a source
  // fingerprint, not independent proof that a referenced wallet entry exists.
  const hash = digest({ orderId, buyerId: Number(order.userId), status: order.status, updatedAt: String(order.updatedAt), supplierId, ownershipTrusted,
    cases: cases.map(c => [c.id, c.status, c.refund_status, c.supplier_id, c.version]), legacy: legacy.map(c => [c.id, c.status]),
    paymentValid, paymentRowCount: payments.length,
    itemCases: itemSource.cases, itemFinancialEvidence: itemSource.evidenceDigest,
    payments: payments.map(p => [p.user_id, p.asset_code, p.amount, p.refunded, String(p.refund_entry_id)]), failures, scheduledShipDate: order.scheduledShipDate });
  return { order, supplierId, ownershipTrusted, cases: cases.concat(itemSource.cases), legacy, payments, failures, openCases, legacyOpen, intervention, refundReview, fullyRefunded, hash };
}
const titles: Record<MibanTaskCategory, string> = { shipping: "待发货", aftersale: "待处理售后", intervention: "平台介入待接手", unassigned: "订单商家归属待核对 / 平台待接手", refund_review: "退款证据待核对", logistics_exception: "可靠物流异常待核对", notification_retry: "站内通知写入失败待重试" };
type DesiredTask = { category: MibanTaskCategory; audience: "platform" | "supplier"; caseId: number | null; sourceAt: number };
function desiredTasks(s: Source, now: number): DesiredTask[] {
  const result: DesiredTask[] = [];
  const active = !["cancelled", "delivered"].includes(String(s.order.status));
  if ((!s.ownershipTrusted || s.supplierId == null) && (active || s.openCases.length || s.legacyOpen || s.refundReview)) result.push({ category: "unassigned", audience: "platform", caseId: null, sourceAt: timestamp(s.order.createdAt) });
  if (s.refundReview) result.push({ category: "refund_review", audience: "platform", caseId: null, sourceAt: timestamp(s.order.updatedAt) });
  if (s.legacyOpen) result.push({ category: "intervention", audience: "platform", caseId: null, sourceAt: timestamp(s.legacy.find(c => c.status !== "rejected")!.created_at) });
  for (const c of s.openCases) result.push({ category: s.intervention || s.supplierId == null ? "intervention" : "aftersale", audience: s.intervention || s.supplierId == null ? "platform" : "supplier", caseId: Number(c.id), sourceAt: timestamp(c.created_at) });
  if (["pending", "confirmed", "packing"].includes(String(s.order.status)) && !s.openCases.length && !s.legacyOpen && !s.refundReview && !s.fullyRefunded) {
    // Subscription shipping dates are real source facts; do not mark future installments as due.
    if (!s.order.scheduledShipDate || timestamp(s.order.scheduledShipDate) <= now) result.push({ category: "shipping", audience: s.supplierId == null ? "platform" : "supplier", caseId: null, sourceAt: s.order.scheduledShipDate ? timestamp(s.order.scheduledShipDate) : timestamp(s.order.createdAt) });
  }
  // No trusted provider exception persistence currently exists: no inferred logistics_exception.
  return result;
}
async function reconcile(db: OperationsSqlExecutor, s: Source, now: number): Promise<void> {
  const existing = await rows(db, "SELECT * FROM miban_operation_tasks WHERE order_id=? ORDER BY task_key FOR UPDATE", [s.order.id]);
  const wanted = desiredTasks(s, now);
  const keys: string[] = [];
  for (const task of wanted) {
    const key = `order:${s.order.id}:${task.category}:${task.caseId ?? 0}`; keys.push(key);
    const before = existing.find(row => row.task_key === key);
    const hash = digest({ source: s.hash, task });
    if (!before) await db.execute("INSERT INTO miban_operation_tasks (task_key,order_id,supplier_id,case_id,category,audience,title,status,version,assignee_id,source_hash,source_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'open',1,NULL,?,?,?,?)", [key, s.order.id, s.supplierId, task.caseId, task.category, task.audience, titles[task.category], hash, task.sourceAt, now, now]);
    else if (before.source_hash !== hash || before.status !== "open") await db.execute("UPDATE miban_operation_tasks SET supplier_id=?,audience=?,status='open',version=version+1,source_hash=?,source_at=?,updated_at=? WHERE task_key=?", [s.supplierId, task.audience, hash, task.sourceAt, now, key]);
  }
  for (const old of existing) if (old.category !== "notification_retry" && !String(old.task_key).startsWith("d28:") && !keys.includes(old.task_key) && old.status !== "resolved") await db.execute("UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE task_key=?", [now, old.task_key]);
}
function payload(s: Source) {
  return { orderNo: String(s.order.orderNo), buyerId: Number(s.order.userId), supplierId: s.supplierId,
    caseId: s.openCases.length ? Number(s.openCases[0].id) : null,
    allowSupplier: s.ownershipTrusted && s.supplierId != null && !s.intervention && !s.refundReview,
    title: s.refundReview ? titles.refund_review : s.intervention ? titles.intervention : s.openCases.length ? titles.aftersale : "订单状态已更新" };
}
async function putOutbox(db: OperationsSqlExecutor, event: MibanOperationEvent, s: Source, now: number): Promise<void> {
  const hash = digest(event);
  const [replay] = await rows(db, "SELECT input_hash FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [event.eventKey]);
  if (replay) { if (replay.input_hash !== hash) fail("CONFLICT", "事件key已用于不同订单或操作"); return; }
  await db.execute("INSERT INTO miban_operation_outbox (event_key,order_id,event_type,actor_id,input_hash,payload_json,status,attempts,last_error,next_attempt_at,created_at,delivered_at) VALUES (?,?,?,?,?,?,'pending',0,NULL,?,?,NULL)", [event.eventKey, event.orderId, event.eventType, event.actorId, hash, JSON.stringify(payload(s)), now, now]);
}
async function syncState(db: OperationsSqlExecutor, s: Source): Promise<{ changed: boolean; revision: number }> {
  const [state] = await rows(db, "SELECT source_hash,revision FROM miban_operation_state WHERE order_id=? FOR UPDATE", [s.order.id]);
  if (state?.source_hash === s.hash) return { changed: false, revision: Number(state.revision) };
  const revision = state ? Number(state.revision) + 1 : 1;
  if (state) await db.execute("UPDATE miban_operation_state SET source_hash=?,revision=? WHERE order_id=?", [s.hash, revision, s.order.id]);
  else await db.execute("INSERT INTO miban_operation_state (order_id,source_hash,revision) VALUES (?,?,?)", [s.order.id, s.hash, revision]);
  return { changed: true, revision };
}
/** Same physical caller transaction, after its authoritative business writes. Failure MUST roll back
 * the business. actorId=0 means application system action, not a fabricated buyer/admin identity. */
export async function recordMibanOperationEventInTransaction(db: OperationsSqlExecutor, raw: MibanOperationEvent): Promise<void> {
  const event = mibanOperationEventSchema.parse(raw);
  try { const s = await source(db, event.orderId); const now = Date.now(); await reconcile(db, s, now); await syncState(db, s); await putOutbox(db, event, s, now); }
  catch (error) { if (missing(error)) unavailable(); throw error; }
}

async function rule(db: OperationsSqlExecutor): Promise<MibanReminderRuleDTO> {
  const [row] = await rows(db, "SELECT version,shipping_hours,aftersale_hours FROM miban_operation_rules WHERE rule_key='internal' FOR SHARE");
  return { version: row ? Number(row.version) : 0, shippingHours: nullableId(row?.shipping_hours), aftersaleHours: nullableId(row?.aftersale_hours), disclaimer: MIBAN_INTERNAL_REMINDER_DISCLAIMER };
}
function link(audience: "platform" | "supplier" | "buyer", orderId: number, supplierId: number | null, caseId: number | null): MibanOperationLink {
  return { target: audience === "buyer" ? "buyer_orders" : audience === "platform" ? caseId ? "admin_aftersale" : "admin_orders" : caseId ? "supplier_aftersale" : "supplier_orders", orderId, supplierId, caseId };
}
function taskDTO(t: Record<string, any>, r: MibanReminderRuleDTO, now: number, mode: "platform" | "supplier"): MibanTaskDTO {
  const thresholdHours = t.category === "shipping" ? r.shippingHours : ["aftersale", "intervention"].includes(t.category) ? r.aftersaleHours : null;
  const orderId = Number(t.order_id), caseId = nullableId(t.case_id), supplierId = nullableId(t.supplier_id);
  return { id: String(t.task_key), orderId, orderNo: String(t.orderNo), supplierId, caseId, category: t.category,
    title: String(t.title), status: t.status, audience: t.audience, assigneeId: nullableId(t.assignee_id), version: Number(t.version),
    createdAt: Number(t.created_at), updatedAt: Number(t.updated_at),
    reminder: { configured: thresholdHours !== null, overdue: t.status === "open" && thresholdHours !== null && now - Number(t.source_at) >= thresholdHours * 3600000, thresholdHours },
    link: mode === "supplier" && t.audience !== "supplier" ? null : link(mode, orderId, supplierId, caseId) };
}
const taskSelect = "SELECT t.*,o.orderNo FROM miban_operation_tasks t JOIN miban_orders o ON o.id=t.order_id";
/** Each query joins immutable seller+scope and active dispute states again. A persisted task/link
 * never grants permission, even before the next maintenance refresh. */
function supplierCurrentGuard(alias: "t" | "n"): string {
  // Production columns are DECIMAL(36,18), TINYINT and BIGINT UNSIGNED, not JS money Numbers.
  // Require at least one payment and every original asset's real buyer/refund/entry evidence.
  const fullRefund = `EXISTS (SELECT 1 FROM miban_order_wallet_payments p WHERE p.order_id=${alias}.order_id) AND NOT EXISTS (SELECT 1 FROM miban_order_wallet_payments p WHERE p.order_id=${alias}.order_id AND (p.user_id IS NULL OR p.user_id<>o.userId OR p.amount IS NULL OR CAST(p.amount AS DECIMAL(36,18))<=0 OR p.refunded IS NULL OR p.refunded<>1 OR p.refund_entry_id IS NULL OR CAST(p.refund_entry_id AS DECIMAL(20,0))<=0))`;
  const invalidPayment = `EXISTS (SELECT 1 FROM miban_order_wallet_payments p WHERE p.order_id=${alias}.order_id AND (p.user_id IS NULL OR p.user_id<>o.userId OR p.amount IS NULL OR CAST(p.amount AS DECIMAL(36,18))<=0 OR p.refunded IS NULL OR p.refunded NOT IN (0,1) OR (p.refunded=1 AND (p.refund_entry_id IS NULL OR CAST(p.refund_entry_id AS DECIMAL(20,0))<=0))))`;
  const invalidItems = `NOT EXISTS (SELECT 1 FROM miban_aftersale_item_cases ic WHERE ic.order_id=${alias}.order_id AND (ic.user_id IS NULL OR ic.user_id<>o.userId OR ic.supplier_id IS NULL OR ic.supplier_id<>${alias}.supplier_id OR ic.escalated IS NULL OR ic.escalated<>0 OR ic.status IS NULL OR ic.status NOT IN ('pending','approved','returning','accepted','shipped','rejected','refunded','received')))`;
  return `${alias}.supplier_id=? AND EXISTS (SELECT 1 FROM miban_supplier_order_scope s JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=${alias}.order_id AND s.supplier_id=${alias}.supplier_id AND v.supplier_id=s.supplier_id) AND ${invalidItems} AND NOT EXISTS (SELECT 1 FROM miban_aftersale_cases c WHERE c.order_id=${alias}.order_id AND (c.status IS NULL OR c.status NOT IN ('pending','replied','rejected','refunded') OR c.supplier_id IS NULL OR c.supplier_id<>${alias}.supplier_id OR c.refund_status IN ('needs_review','failed') OR (c.status='refunded' AND (c.refund_status IS NULL OR c.refund_status<>'refunded' OR NOT (${fullRefund}))) OR (c.refund_status='refunded' AND NOT (${fullRefund})))) AND NOT EXISTS (SELECT 1 FROM miban_aftersale_requests l WHERE l.order_id=${alias}.order_id AND (l.status IS NULL OR l.status<>'rejected')) AND NOT (${invalidPayment}) AND (o.status<>'cancelled' OR (${fullRefund})) AND (NOT EXISTS (SELECT 1 FROM miban_operation_refund_failures f WHERE f.order_id=${alias}.order_id) OR (${fullRefund}))`;
}
const supplierTaskGuard = `t.audience='supplier' AND ${supplierCurrentGuard("t")}`;
/** Labels alone cannot prove a new refund/received terminal. Re-read every current
 * scoped new-case source before count/page/inbox queries in this same transaction.
 * Bounded overflow fails closed instead of leaking a partial unverified page. */
async function supplierFreshItemsExclusions(db: OperationsSqlExecutor, alias: "t" | "n", supplierId: number): Promise<number[]> {
  const table = alias === "t" ? "miban_operation_tasks" : "miban_operation_inbox";
  const candidates = await rows(db, `SELECT DISTINCT ${alias}.order_id AS orderId FROM ${table} ${alias} JOIN miban_orders o ON o.id=${alias}.order_id JOIN miban_aftersale_item_cases ic ON ic.order_id=${alias}.order_id WHERE ${alias}.supplier_id=? ORDER BY ${alias}.order_id LIMIT 501`, [supplierId]);
  if (candidates.length > 500) fail("PRECONDITION_FAILED", "新售后实时核对范围超过安全上限，请平台先处理待核对案件");
  const excluded: number[] = [];
  for (const candidate of candidates) {
    const orderId = Number(candidate.orderId);
    if (!Number.isSafeInteger(orderId) || orderId <= 0) unavailable();
    const current = await source(db, orderId);
    if (current.supplierId !== supplierId || current.intervention || current.refundReview) excluded.push(orderId);
  }
  return excluded;
}
function itemsExclusionClause(alias: "t" | "n", excluded: number[]): string {
  return excluded.length ? ` AND ${alias}.order_id NOT IN (${excluded.map(() => "?").join(",")})` : "";
}
/** mysql2/MySQL8 prepared LIMIT numeric parameters are not portable. Only validated bounded
 * integers may become SQL literals; identifiers, filters, order IDs and all other values stay bound. */
function sqlInteger(value: number, max: number, min = 0): string {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error("待办分页整数越界");
  return String(value);
}
function pageSql(input: { page: number; pageSize: number }): string {
  return `LIMIT ${sqlInteger(input.pageSize, 100, 1)} OFFSET ${sqlInteger((input.page - 1) * input.pageSize, 9999900)}`;
}

export function createMibanOperationsService(dependencies: MibanOperationsDependencies = {}) {
  const connection = dependencies.connection ?? defaultConnection, now = dependencies.now ?? Date.now;
  async function list(actor: OperationsActor, raw: unknown, mode: "platform" | "supplier"): Promise<MibanTaskPageDTO> {
    const input = (mode === "platform" ? mibanOperationsPageSchema : mibanOperationsMyPageSchema).parse(raw);
    return tx(connection, async db => {
      if (mode === "platform") await admin(db, actor); else await supplier(db, actor, input.supplierId!);
      const where: string[] = [], values: unknown[] = [];
      if (mode === "supplier") { where.push(supplierTaskGuard); values.push(input.supplierId); }
      else if (input.supplierId) { where.push("t.supplier_id=?"); values.push(input.supplierId); }
      if (input.category) { where.push("t.category=?"); values.push(input.category); }
      if (input.status) { where.push("t.status=?"); values.push(input.status); }
      const excluded = mode === "supplier" ? await supplierFreshItemsExclusions(db, "t", input.supplierId!) : [];
      const clause = (where.length ? ` WHERE ${where.join(" AND ")}` : "") + itemsExclusionClause("t", excluded);
      values.push(...excluded);
      const [count] = await rows(db, `SELECT COUNT(*) AS total FROM miban_operation_tasks t JOIN miban_orders o ON o.id=t.order_id${clause}`, values);
      const data = await rows(db, `${taskSelect}${clause} ORDER BY t.updated_at DESC,t.task_key ${pageSql(input)}`, values);
      const r = await rule(db);
      return { items: data.map(t => taskDTO(t, r, now(), mode)), total: Number(count.total), page: input.page, pageSize: input.pageSize };
    });
  }
  async function detail(actor: OperationsActor, raw: unknown, mode: "platform" | "supplier"): Promise<MibanTaskDetailDTO> {
    const input = (mode === "platform" ? mibanOperationsDetailSchema : mibanOperationsMyDetailSchema).parse(raw);
    return tx(connection, async db => {
      if (mode === "platform") await admin(db, actor); else await supplier(db, actor, "supplierId" in input ? Number(input.supplierId) : 0);
      const guard = mode === "supplier" ? ` AND ${supplierTaskGuard}` : "";
      const values: unknown[] = [input.taskId]; if (mode === "supplier" && "supplierId" in input) values.push(input.supplierId);
      const excluded = mode === "supplier" && "supplierId" in input ? await supplierFreshItemsExclusions(db, "t", Number(input.supplierId)) : [];
      values.push(...excluded);
      const [t] = await rows(db, `${taskSelect} WHERE t.task_key=?${guard}${itemsExclusionClause("t", excluded)}`, values); if (!t) forbidden();
      const audits = mode === "platform" ? await rows(db, "SELECT actor_id,note,created_at FROM miban_operation_audits WHERE task_key=? ORDER BY id", [input.taskId]) : [];
      return { task: taskDTO(t, await rule(db), now(), mode), audits: audits.map(a => ({ actorId: Number(a.actor_id), note: String(a.note), createdAt: Number(a.created_at) })) };
    });
  }
  async function mutationPreflight(actor: OperationsActor) { await tx(connection, db => admin(db, actor)); }
  return {
    adminTasks: (actor: OperationsActor, raw: unknown) => list(actor, raw, "platform"),
    myTasks: (actor: OperationsActor, raw: unknown) => list(actor, raw, "supplier"),
    adminTaskDetail: (actor: OperationsActor, raw: unknown) => detail(actor, raw, "platform"),
    myTaskDetail: (actor: OperationsActor, raw: unknown) => detail(actor, raw, "supplier"),
    async adminReminderRule(actor: OperationsActor): Promise<MibanReminderRuleDTO> { return tx(connection, async db => { await admin(db, actor); return rule(db); }); },
    async adminSaveReminderRule(actor: OperationsActor, raw: unknown): Promise<MibanReminderRuleDTO> {
      const input = mibanOperationsReminderSchema.parse(raw);
      return tx(connection, async db => {
        await admin(db, actor);
        // FOR SHARE authorizes, it does NOT serialize. Empty singleton gap locks may deadlock;
        // retry at most twice after full rollback, reacquiring current authority->rule->request.
        const [saved] = await rows(db, "SELECT version FROM miban_operation_rules WHERE rule_key='internal' FOR UPDATE");
        const requestKey = `${actor.id}:${input.requestId}`, hash = digest({ kind: "rule", input });
        const [replay] = await rows(db, "SELECT input_hash,response_json FROM miban_operation_requests WHERE request_key=? FOR UPDATE", [requestKey]);
        if (replay) { if (replay.input_hash !== hash) fail("CONFLICT", "UUID已用于不同请求"); return parse(replay.response_json) as MibanReminderRuleDTO; }
        if (Number(saved?.version ?? 0) !== input.expectedVersion) fail("CONFLICT", "提醒规则已变化，请刷新后重试");
        const result = { version: input.expectedVersion + 1, shippingHours: input.shippingHours, aftersaleHours: input.aftersaleHours, disclaimer: MIBAN_INTERNAL_REMINDER_DISCLAIMER };
        if (saved) await db.execute("UPDATE miban_operation_rules SET version=?,shipping_hours=?,aftersale_hours=? WHERE rule_key='internal'", [result.version, result.shippingHours, result.aftersaleHours]);
        else await db.execute("INSERT INTO miban_operation_rules (rule_key,version,shipping_hours,aftersale_hours) VALUES ('internal',?,?,?)", [result.version, result.shippingHours, result.aftersaleHours]);
        await db.execute("INSERT INTO miban_operation_audits (task_key,actor_id,request_id,note,created_at) VALUES ('internal_rule',?,?,?,?)", [actor.id, input.requestId, JSON.stringify({ before: saved?.version ?? 0, ...result }), now()]);
        await db.execute("INSERT INTO miban_operation_requests (request_key,input_hash,response_json) VALUES (?,?,?)", [requestKey, hash, JSON.stringify(result)]);
        return result;
      }, 2);
    },
    async adminTakeTask(actor: OperationsActor, raw: unknown): Promise<MibanTaskDTO> {
      const input = mibanOperationsTakeSchema.parse(raw);
      return tx(connection, async db => {
        await admin(db, actor);
        const [candidate] = await rows(db, "SELECT order_id FROM miban_operation_tasks WHERE task_key=?", [input.taskId]); if (!candidate) forbidden();
        if (String(input.taskId).startsWith("d28:")) fail("PRECONDITION_FAILED", "物流异常请在D28物流核查面板认领，保留当前运单版本核查");
        const currentSource = await source(db, Number(candidate.order_id));
        await reconcile(db, currentSource, now());
        const [task] = await rows(db, `${taskSelect} WHERE t.task_key=? FOR UPDATE`, [input.taskId]); if (!task) forbidden();
        const requestKey = `${actor.id}:${input.requestId}`, hash = digest({ kind: "take", input });
        const [replay] = await rows(db, "SELECT input_hash,response_json FROM miban_operation_requests WHERE request_key=? FOR UPDATE", [requestKey]);
        if (replay) { if (replay.input_hash !== hash) fail("CONFLICT", "UUID已用于不同请求"); return parse(replay.response_json) as MibanTaskDTO; }
        if (Number(task.version) !== input.expectedVersion || task.status !== "open") fail("CONFLICT", "待办状态或版本已变化，请刷新后重试");
        await db.execute("UPDATE miban_operation_tasks SET assignee_id=?,version=version+1,updated_at=? WHERE task_key=?", [actor.id, now(), input.taskId]);
        const result = taskDTO({ ...task, assignee_id: actor.id, version: Number(task.version) + 1, updated_at: now() }, await rule(db), now(), "platform");
        await db.execute("INSERT INTO miban_operation_audits (task_key,actor_id,request_id,note,created_at) VALUES (?,?,?,?,?)", [input.taskId, actor.id, input.requestId, input.note, now()]);
        await db.execute("INSERT INTO miban_operation_requests (request_key,input_hash,response_json) VALUES (?,?,?)", [requestKey, hash, JSON.stringify(result)]);
        return result;
      });
    },
    async notifications(actor: OperationsActor, raw: unknown): Promise<MibanNotificationPageDTO> {
      const input = mibanOperationsNotificationsSchema.parse(raw);
      return tx(connection, async db => {
        await authorizeAudience(db, actor, input.audience, input.supplierId);
        const excluded = input.audience === "supplier" ? await supplierFreshItemsExclusions(db, "n", input.supplierId!) : [];
        const where = notificationWhere(input.audience, input.unreadOnly) + itemsExclusionClause("n", excluded);
        const values: unknown[] = [actor.id, input.audience]; if (input.audience === "supplier") values.push(input.supplierId);
        values.push(...excluded);
        const [count] = await rows(db, `SELECT COUNT(*) AS total ${inboxFrom} WHERE ${where}`, values);
        const data = await rows(db, `SELECT n.*,e.event_type,e.payload_json,o.orderNo ${inboxFrom} WHERE ${where} ORDER BY n.created_at DESC,n.notification_id ${pageSql(input)}`, values);
        return { items: data.map(n => notificationDTO(n, input.audience)), page: input.page, pageSize: input.pageSize, total: Number(count.total) };
      });
    },
    async markRead(actor: OperationsActor, raw: unknown): Promise<{ notificationId: string; readAt: number }> {
      const input = mibanOperationsMarkReadSchema.parse(raw);
      return tx(connection, async db => {
        await authorizeAudience(db, actor, input.audience, input.supplierId);
        const [candidate] = await rows(db, "SELECT order_id FROM miban_operation_inbox WHERE notification_id=? AND recipient_id=?", [input.notificationId, actor.id]); if (!candidate) forbidden();
        const current = await source(db, Number(candidate.order_id));
        if (input.audience === "supplier" && (current.intervention || current.refundReview)) forbidden();
        const values: unknown[] = [actor.id, input.audience]; if (input.audience === "supplier") values.push(input.supplierId); values.push(input.notificationId);
        const [n] = await rows(db, `SELECT n.*,e.event_type,e.payload_json,o.orderNo ${inboxFrom} WHERE ${notificationWhere(input.audience, false)} AND n.notification_id=? FOR UPDATE`, values); if (!n) forbidden();
        const readAt = n.read_at == null ? now() : Number(n.read_at);
        await db.execute("UPDATE miban_operation_inbox SET read_at=? WHERE notification_id=? AND recipient_id=?", [readAt, input.notificationId, actor.id]);
        return { notificationId: input.notificationId, readAt };
      });
    },
    async adminRefresh(actor: OperationsActor, raw: unknown): Promise<MibanOperationsCycleResult> {
      const input = mibanOperationsCycleSchema.parse(raw); await mutationPreflight(actor);
      const { runMibanD34Cycle } = await import("./miban-architecture-d34");
      const cycle = await runMibanD34Cycle({ limit: Math.min(input.limit, 100), actor }, { connection, now });
      if (!("result" in cycle) || !cycle.result) fail("CONFLICT", "已有有限周期租约，本次未执行，请只读核对持久周期");
      return cycle.result.core;
    },
    async adminRetryNotifications(actor: OperationsActor, raw: unknown): Promise<MibanOperationsCycleResult> {
      const input = mibanOperationsCycleSchema.parse(raw); await mutationPreflight(actor);
      const candidates = await tx(connection, async db => { await admin(db, actor); return rows(db, `SELECT event_key,order_id FROM miban_operation_outbox WHERE status='failed' AND order_id IS NOT NULL AND event_type NOT IN ('d34_resource','d38_new_product') ORDER BY next_attempt_at,event_key LIMIT ${sqlInteger(input.limit, 500, 1)}`); });
      for (const c of candidates) await tx(connection, async db => {
        await admin(db, actor); await source(db, Number(c.order_id));
        await db.execute("UPDATE miban_operation_outbox SET status='pending',next_attempt_at=? WHERE event_key=? AND status='failed'", [now(), c.event_key]);
      });
      const { runMibanD34Cycle } = await import("./miban-architecture-d34");
      const cycle = await runMibanD34Cycle({ limit: Math.min(input.limit, 100), actor }, { connection, now });
      if (!("result" in cycle) || !cycle.result) fail("CONFLICT", "已有有限周期租约，本次未执行，请只读核对持久周期");
      return cycle.result.core;
    },
  };
}
const inboxFrom = "FROM miban_operation_inbox n JOIN miban_operation_outbox e ON e.event_key=n.event_key JOIN miban_orders o ON o.id=n.order_id";
function notificationWhere(audience: string, unreadOnly: boolean): string {
  let result = "n.recipient_id=? AND n.audience=? AND e.status='delivered'";
  if (unreadOnly) result += " AND n.read_at IS NULL";
  if (audience === "buyer") result += " AND o.userId=n.recipient_id";
  if (audience === "supplier") result += ` AND ${supplierCurrentGuard("n")}`;
  return result;
}
function notificationDTO(n: Record<string, any>, audience: "platform" | "supplier" | "buyer"): MibanNotificationDTO {
  const p = parse(n.payload_json);
  return { id: String(n.notification_id), orderId: Number(n.order_id), orderNo: String(n.orderNo), eventType: String(n.event_type), title: String(p.title),
    createdAt: Number(n.created_at), readAt: nullableId(n.read_at), delivery: "inbox_stored", link: link(audience, Number(n.order_id), nullableId(n.supplier_id), nullableId(p.caseId)) };
}

/** Lock current recipients before the order. Candidate reads confer no authority; all roles,
 * supplier activity/membership and immutable ownership are checked again under locks. */
async function recipientLocks(db: OperationsSqlExecutor, orderId: number): Promise<{ users: Array<{ id: number; role: string }>; buyerId: number; supplierId: number | null; memberIds: number[] }> {
  const [candidate] = await rows(db, "SELECT o.userId,s.supplier_id AS supplierId FROM miban_orders o LEFT JOIN miban_supplier_order_scope s ON s.order_id=o.id WHERE o.id=?", [orderId]);
  if (!candidate) forbidden();
  const supplierId = nullableId(candidate.supplierId), buyerId = Number(candidate.userId);
  const candidates = await rows(db, "SELECT id FROM users WHERE role='super_admin' OR id=? OR id IN (SELECT user_id FROM miban_supplier_members WHERE supplier_id=? AND active=1) ORDER BY id", [buyerId, supplierId]);
  const users: Array<{ id: number; role: string }> = [];
  for (const c of candidates) {
    const [u] = await rows(db, "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [Number(c.id)]);
    if (u) users.push({ id: Number(u.id), role: String(u.role) });
  }
  let memberIds: number[] = [];
  if (supplierId != null) {
    const [entity] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR SHARE", [supplierId]);
    const members = await rows(db, "SELECT user_id,active FROM miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR SHARE", [supplierId]);
    if (Number(entity?.active) === 1) memberIds = members.filter(m => Number(m.active) === 1 && users.some(u => u.id === Number(m.user_id))).map(m => Number(m.user_id));
  }
  return { users, buyerId, supplierId, memberIds };
}
async function retryTask(db: OperationsSqlExecutor, s: Source, now: number): Promise<void> {
  const key = `order:${s.order.id}:notification_retry:0`;
  const [task] = await rows(db, "SELECT task_key,status FROM miban_operation_tasks WHERE task_key=? FOR UPDATE", [key]);
  if (!task) await db.execute("INSERT INTO miban_operation_tasks (task_key,order_id,supplier_id,case_id,category,audience,title,status,version,assignee_id,source_hash,source_at,created_at,updated_at) VALUES (?,?,?,NULL,'notification_retry','platform',?,'open',1,NULL,?,?,?,?)", [key, s.order.id, s.supplierId, titles.notification_retry, s.hash, now, now, now]);
  else await db.execute("UPDATE miban_operation_tasks SET status='open',version=version+1,updated_at=? WHERE task_key=?", [now, key]);
}
function safeDeliveryError(error: unknown): string {
  const e = error as { code?: unknown; errno?: unknown };
  // Store codes only. Driver messages may contain SQL/private data and must not enter inbox/task text.
  return typeof e?.code === "string" && /^[A-Z0-9_]{1,64}$/.test(e.code) ? `inbox_write:${e.code}` : "inbox_write:FAILED";
}
function unsupportedSavepoint(error: unknown): boolean {
  const e = error as { code?: string; errno?: number };
  return e?.code === "ER_UNSUPPORTED_PS" || e?.errno === 1295;
}
function fatalDeliveryError(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; fatal?: boolean };
  return missing(error) || error instanceof TRPCError || e?.fatal === true || [1044, 1045, 1142, 1143, 1227, 1370].includes(Number(e?.errno)) || [
    "FORBIDDEN", "UNAUTHORIZED", "PRECONDITION_FAILED", "ER_ACCESS_DENIED_ERROR", "ER_DBACCESS_DENIED_ERROR", "ER_TABLEACCESS_DENIED_ERROR", "ER_COLUMNACCESS_DENIED_ERROR", "ER_SPECIFIC_ACCESS_DENIED_ERROR", "ER_PROCACCESS_DENIED_ERROR",
    "ECONNRESET", "ECONNREFUSED", "EPIPE", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST", "PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR",
  ].includes(String(e?.code));
}
function deliveryDue(event: Record<string, any> | undefined, now: number): boolean {
  return !!event && event.status !== "delivered" && Number(event.next_attempt_at) <= now && !(event.status === "failed" && Number(event.attempts) >= 10);
}
async function persistDeliveryFailure(db: OperationsSqlExecutor, event: Record<string, any>, s: Source, now: number, error: unknown): Promise<"failed"> {
  const attempts = Number(event.attempts) + 1;
  const delay = Math.min(86400000, 60000 * Math.pow(2, Math.min(attempts - 1, 11)));
  await db.execute("UPDATE miban_operation_outbox SET status='failed',attempts=?,last_error=?,next_attempt_at=? WHERE event_key=? AND order_id=? AND input_hash=? AND status=? AND attempts=? AND next_attempt_at=?", [attempts, safeDeliveryError(error), now + delay, event.event_key, event.order_id, event.input_hash, event.status, event.attempts, event.next_attempt_at]);
  await retryTask(db, s, now);
  return "failed";
}
async function deliverOne(factory: OperationsConnectionFactory, candidate: { event_key: string; order_id: number }, now: number, authorizeAdmin?: OperationsActor): Promise<"delivered" | "failed" | "skipped"> {
  try { return await tx(factory, async db => {
    if (authorizeAdmin) await admin(db, authorizeAdmin);
    const recipients = await recipientLocks(db, Number(candidate.order_id));
    const s = await source(db, Number(candidate.order_id));
    await reconcile(db, s, now);
    const [event] = await rows(db, "SELECT * FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [candidate.event_key]);
    if (!deliveryDue(event, now)) return "skipped";
    if (Number(event.order_id) !== Number(candidate.order_id)) fail("CONFLICT", "通知事件订单已变化");
    const p = parse(event.payload_json);
    const target: Array<{ id: number; audience: "platform" | "supplier" | "buyer"; supplierId: number | null }> = [];
    for (const u of recipients.users) {
      if (u.role === "super_admin") target.push({ id: u.id, audience: "platform", supplierId: null });
      if (u.id === Number(s.order.userId) && recipients.buyerId === Number(s.order.userId) && u.id === Number(p.buyerId)) target.push({ id: u.id, audience: "buyer", supplierId: null });
      if (p.allowSupplier && !s.intervention && !s.refundReview && s.ownershipTrusted && s.supplierId != null && s.supplierId === recipients.supplierId && s.supplierId === nullableId(p.supplierId) && recipients.memberIds.includes(u.id)) target.push({ id: u.id, audience: "supplier", supplierId: s.supplierId });
    }
    // Only this first SAVEPOINT, before ANY inbox insert, may negotiate unsupported PS (MySQL8
    // execute-only). Successful delivery still commits all inserts + event in one outer transaction.
    let savepoint = true;
    try { await db.execute("SAVEPOINT miban_inbox_delivery"); }
    catch (error) { if (!unsupportedSavepoint(error)) throw error; savepoint = false; }
    try {
      if (!target.length) throw { code: "NO_CURRENT_RECIPIENT" };
      for (const recipient of target) {
        const notificationId = digest([candidate.event_key, recipient.id, recipient.audience]);
        await db.execute("INSERT INTO miban_operation_inbox (notification_id,event_key,order_id,recipient_id,audience,supplier_id,created_at,read_at) VALUES (?,?,?,?,?,?,?,NULL)", [notificationId, candidate.event_key, candidate.order_id, recipient.id, recipient.audience, recipient.supplierId, now]);
      }
      if (savepoint) await db.execute("RELEASE SAVEPOINT miban_inbox_delivery");
    } catch (error) {
      // Missing tables, permissions and connection ambiguity are not a recoverable inbox failure.
      if (fatalDeliveryError(error)) throw error;
      if (!savepoint) throw new InboxDeliveryRollback(error, event);
      // If rollback-to-savepoint itself fails, outer transaction must fail. Never silently succeed.
      await db.execute("ROLLBACK TO SAVEPOINT miban_inbox_delivery");
      await db.execute("RELEASE SAVEPOINT miban_inbox_delivery");
      return persistDeliveryFailure(db, event, s, now, error);
    }
    await db.execute("UPDATE miban_operation_outbox SET status='delivered',attempts=attempts+1,last_error=NULL,delivered_at=? WHERE event_key=?", [now, candidate.event_key]);
    const [pending] = await rows(db, "SELECT COUNT(*) AS total FROM miban_operation_outbox WHERE order_id=? AND status='failed'", [candidate.order_id]);
    if (Number(pending.total) === 0) await db.execute("UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE task_key=? AND status='open'", [now, `order:${candidate.order_id}:notification_retry:0`]);
    return "delivered";
  }); } catch (error) {
    if (!(error instanceof InboxDeliveryRollback)) throw error;
    // Never reinsert recipients here. Only a confirmed outer rollback permits a NEW failure-only
    // transaction; commit/rollback uncertainty never reaches this handoff or any delivery retry.
    if (!error.rolledBack) throw error.failure;
    return tx(factory, async db => {
      if (authorizeAdmin) await admin(db, authorizeAdmin);
      await recipientLocks(db, Number(candidate.order_id));
      const s = await source(db, Number(candidate.order_id));
      await reconcile(db, s, now);
      const [current] = await rows(db, "SELECT * FROM miban_operation_outbox WHERE event_key=? FOR UPDATE", [candidate.event_key]);
      const attempted = error.event;
      // Another worker may have delivered/failed/requeued after our rollback. Its newer result wins.
      if (!deliveryDue(current, now) || Number(current.order_id) !== Number(attempted.order_id) || current.input_hash !== attempted.input_hash || current.status !== attempted.status || Number(current.attempts) !== Number(attempted.attempts) || Number(current.next_attempt_at) !== Number(attempted.next_attempt_at)) return "skipped";
      return persistDeliveryFailure(db, current, s, now, error.failure);
    });
  }
}
/** Finite cycle, no timer registration and no external notification channel. Missing source/new
 * tables fail closed; failure persistence is not silently skipped. Parent owns hourly wiring. */
export async function runMibanOperationsCycle(dependencies: MibanOperationsDependencies & { authorizeAdmin?: OperationsActor } = {}): Promise<MibanOperationsCycleResult> {
  const factory = dependencies.connection ?? defaultConnection, now = (dependencies.now ?? Date.now)();
  const limit = mibanOperationsCycleSchema.parse({ limit: dependencies.limit ?? 100 }).limit;
  const batch = await tx(factory, async db => {
    if (dependencies.authorizeAdmin) await admin(db, dependencies.authorizeAdmin);
    const [cursor] = await rows(db, "SELECT last_order_id FROM miban_operation_cursor WHERE cursor_key='scan' FOR UPDATE");
    const previous = Number(cursor?.last_order_id ?? 0);
    let orders = await rows(db, `SELECT id FROM miban_orders WHERE id>? ORDER BY id LIMIT ${sqlInteger(limit, 500, 1)}`, [previous]);
    if (!orders.length && previous > 0) orders = await rows(db, `SELECT id FROM miban_orders WHERE id>? ORDER BY id LIMIT ${sqlInteger(limit, 500, 1)}`, [0]);
    return { orders, hadCursor: !!cursor, nextCursor: orders.length ? Number(orders[orders.length - 1].id) : 0 };
  });
  for (const candidate of batch.orders) await tx(factory, async db => {
    if (dependencies.authorizeAdmin) await admin(db, dependencies.authorizeAdmin);
    const s = await source(db, Number(candidate.id));
    await reconcile(db, s, now);
    const state = await syncState(db, s);
    if (state.changed) await putOutbox(db, { orderId: Number(candidate.id), eventType: "maintenance", actorId: 0, eventKey: `maintenance:${candidate.id}:${state.revision}` }, s, now);
  });
  await tx(factory, async db => {
    if (dependencies.authorizeAdmin) await admin(db, dependencies.authorizeAdmin);
    // Upsert only cursor metadata. True order/seller ownership and events are never upserted.
    await db.execute("INSERT INTO miban_operation_cursor (cursor_key,last_order_id) VALUES ('scan',?) ON DUPLICATE KEY UPDATE last_order_id=VALUES(last_order_id)", [batch.nextCursor]);
  });
  const candidates = await tx(factory, async db => {
    if (dependencies.authorizeAdmin) await admin(db, dependencies.authorizeAdmin);
    return rows<{ event_key: string; order_id: number }>(db, `SELECT event_key,order_id FROM miban_operation_outbox WHERE order_id IS NOT NULL AND event_type NOT IN ('d34_resource','d38_new_product') AND (status='pending' OR (status='failed' AND attempts<10)) AND next_attempt_at<=? ORDER BY next_attempt_at,event_key LIMIT ${sqlInteger(limit, 500, 1)}`, [now]);
  });
  const result: MibanOperationsCycleResult = { scanned: batch.orders.length, delivered: 0, failed: 0, skipped: 0, nextCursor: batch.nextCursor };
  for (const candidate of candidates) { const outcome = await deliverOne(factory, candidate, now, dependencies.authorizeAdmin); result[outcome] += 1; }
  return result;
}
export function createMibanOperationsRouter(dependencies: MibanOperationsDependencies = {}) {
  const service = createMibanOperationsService(dependencies);
  return router({
    adminTasks: mibanProtectedProcedure.input(mibanOperationsPageSchema).query(({ ctx, input }) => service.adminTasks(ctx.user, input)),
    myTasks: mibanProtectedProcedure.input(mibanOperationsMyPageSchema).query(({ ctx, input }) => service.myTasks(ctx.user, input)),
    adminTaskDetail: mibanProtectedProcedure.input(mibanOperationsDetailSchema).query(({ ctx, input }) => service.adminTaskDetail(ctx.user, input)),
    myTaskDetail: mibanProtectedProcedure.input(mibanOperationsMyDetailSchema).query(({ ctx, input }) => service.myTaskDetail(ctx.user, input)),
    adminRefresh: mibanProtectedProcedure.input(mibanOperationsCycleSchema).mutation(({ ctx, input }) => service.adminRefresh(ctx.user, input)),
    notifications: mibanProtectedProcedure.input(mibanOperationsNotificationsSchema).query(({ ctx, input }) => service.notifications(ctx.user, input)),
    markRead: mibanProtectedProcedure.input(mibanOperationsMarkReadSchema).mutation(({ ctx, input }) => service.markRead(ctx.user, input)),
    adminRetryNotifications: mibanProtectedProcedure.input(mibanOperationsCycleSchema).mutation(({ ctx, input }) => service.adminRetryNotifications(ctx.user, input)),
    adminTakeTask: mibanProtectedProcedure.input(mibanOperationsTakeSchema).mutation(({ ctx, input }) => service.adminTakeTask(ctx.user, input)),
    adminReminderRule: mibanProtectedProcedure.query(({ ctx }) => service.adminReminderRule(ctx.user)),
    adminSaveReminderRule: mibanProtectedProcedure.input(mibanOperationsReminderSchema).mutation(({ ctx, input }) => service.adminSaveReminderRule(ctx.user, input)),
  });
}
export const mibanOperationsRouter = createMibanOperationsRouter();

const refundFailureSchema = z.object({
  actor: z.object({ id: z.number().int().positive().max(2147483647), role: z.string().optional() }).strict(),
  orderId: z.number().int().positive().max(2147483647), caseId: z.number().int().positive().max(2147483647),
  requestId: z.string().uuid().transform(value => value.toLowerCase()), failureCode: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
}).strict();
/** SERVER ONLY, never mounted as a client procedure. Parent may call only after an authorized
 * approve_refund execution actually failed and its business transaction fully rolled back.
 * Reauthorize under this NEW transaction; no recycled authority from a failed transaction.
 * This is an execution-failure record, never a refund/money success or dispute closure. */
export async function recordMibanRefundExecutionFailure(raw: {
  actor: OperationsActor; orderId: number; caseId: number; requestId: string; failureCode: string;
}, dependencies: MibanOperationsDependencies = {}): Promise<{ recorded: boolean }> {
  const input = refundFailureSchema.parse(raw);
  if (["FORBIDDEN", "UNAUTHORIZED", "BAD_REQUEST", "CONFLICT", "PRECONDITION_FAILED", "NOT_FOUND"].includes(input.failureCode)) return { recorded: false };
  const connection = dependencies.connection ?? defaultConnection, now = (dependencies.now ?? Date.now)();
  return tx(connection, async db => {
    const actor = await readCurrentMibanActor(db, input.actor);
    const [scope] = await rows(db, "SELECT s.supplier_id AS scopeSupplierId,v.supplier_id AS sellerSupplierId,v.order_id AS sellerOrderId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=?", [input.orderId]);
    const sid = scope && scope.sellerOrderId != null && nullableId(scope.scopeSupplierId) === nullableId(scope.sellerSupplierId) ? nullableId(scope.scopeSupplierId) : null;
    if (actor.role !== "super_admin") { if (sid == null) forbidden(); await supplier(db, actor, sid); }
    const s = await source(db, input.orderId);
    const c = s.cases.find(row => Number(row.id) === input.caseId);
    if (!c || c.type !== "refund") forbidden();
    if (actor.role !== "super_admin" && (s.supplierId !== sid || !s.ownershipTrusted || s.intervention || nullableId(c.supplier_id) !== sid)) forbidden();
    if (s.fullyRefunded || !["pending", "confirmed", "packing"].includes(String(s.order.status)) || !["pending", "replied", "escalated"].includes(String(c.status))) return { recorded: false };
    const failureKey = `${actor.id}:${input.requestId}`, hash = digest({ ...input, actor: { id: actor.id } });
    const [replay] = await rows(db, "SELECT input_hash FROM miban_operation_refund_failures WHERE failure_key=? FOR UPDATE", [failureKey]);
    if (replay) { if (replay.input_hash !== hash) fail("CONFLICT", "退款执行UUID已用于不同失败记录"); return { recorded: true }; }
    await db.execute("INSERT INTO miban_operation_refund_failures (failure_key,order_id,case_id,actor_id,input_hash,failure_code,created_at) VALUES (?,?,?,?,?,?,?)", [failureKey, input.orderId, input.caseId, actor.id, hash, input.failureCode, now]);
    const updated = await source(db, input.orderId);
    await reconcile(db, updated, now); await syncState(db, updated);
    await putOutbox(db, { orderId: input.orderId, actorId: actor.id, eventType: "refund_updated", eventKey: `refund_failure:${failureKey}` }, updated, now);
    return { recorded: true };
  });
}

import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { authorizeMibanD10ServiceInTransaction, assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { assertD11CapabilityInTransaction } from "./miban-architecture-d11-capabilities";
import { MIBAN_D40_PRIVACY_DDL } from "../drizzle/miban-architecture-d40-schema";
import { d40Access, d40Handle, d40Id, d40PolicySave, d40Scope, d40Submit, d40TicketList, d40TicketScope, canD40Disclose, type D40Ticket } from "../shared/miban-architecture-d40-privacy";
import { supplierCsvCell } from "../shared/miban-supplier";
export type D40Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D40Actor = { id: number; role?: string };
export type D40Connection = D40Executor & { beginTransaction(): Promise<any>; commit(): Promise<any>; rollback(): Promise<any>; release?: () => void; end?: () => Promise<any> };
export type D40Factory = () => Promise<D40Connection | null>;
const fail = (code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED" | "BAD_REQUEST", message: string): never => { throw new TRPCError({ code, message }); };
const deny = (): never => fail("FORBIDDEN", "无当前本人资料/工单/商家作用域权限");
const json = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
async function rows(db: D40Executor, sql: string, values: any[] = []): Promise<any[]> { const [result] = await db.execute(sql, values); if (!Array.isArray(result)) throw new Error("隐私SQL结果异常"); return result; }
const defaultFactory: D40Factory = async () => { if (process.env.NETWORK_FAIL_CLOSED === "1") fail("PRECONDITION_FAILED", "隔离环境禁用真实数据库"); const { getDbTransactionConnection } = await import("./db"); return getDbTransactionConnection(); };
async function close(db: D40Connection) { if (db.release) db.release(); else await db.end?.(); }
async function transaction<T>(factory: D40Factory, work: (db: D40Executor) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "隐私数据库不可用"); let committing = false;
  try { await db.beginTransaction(); const result = await work(db); committing = true; await db.commit(); return result; }
  catch (e) { let uncertain = committing; try { await db.rollback(); } catch { uncertain = true; } if (uncertain) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "结果待核对，请保留原请求编号，仅核对原申请，不换号重做", cause: e }); throw e; }
  finally { await close(db); }
}
/** No automatic call on reads or disclosure; deployment must prepare before enabling the entry. */
export async function ensureD40PrivacyInfrastructure(factory: D40Factory = defaultFactory): Promise<void> { const db = await factory(); if (!db) return fail("PRECONDITION_FAILED", "隐私准备不可用"); try { for (const ddl of MIBAN_D40_PRIVACY_DDL) await db.execute(ddl, []); } finally { await close(db); } }
async function admin(db: D40Executor, actor: D40Actor) { const current = await readCurrentMibanActor(db, actor); if (current.role !== "super_admin") deny(); return current; }
async function adminSupplier(db: D40Executor, actor: D40Actor, supplierId: string) { await admin(db, actor); const [s] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]); if (!s || String(s.id) !== supplierId) deny(); }
async function policy(db: D40Executor, supplierId: string) {
  const found = await rows(db, "SELECT version,necessary_window_ms,reason,updated_at_ms FROM miban_d40_privacy_policies WHERE supplier_id=? FOR UPDATE", [supplierId]);
  if (!found.length) return { supplierId, version: "0", necessaryWindowMs: 0, reason: "未核定必要窗口：终结即隐藏", updatedAtMs: null as number | null };
  const p = found[0], n = Number(p.necessary_window_ms);
  if (found.length !== 1 || !Number.isSafeInteger(n) || n < 0 || n > 90 * 86400000) fail("PRECONDITION_FAILED", "必要窗口证据损坏");
  return { supplierId, version: String(p.version), necessaryWindowMs: n, reason: String(p.reason), updatedAtMs: Number(p.updated_at_ms) };
}
function ticket(row: any): D40Ticket { const t = json(row.data_json) as D40Ticket; if (!t || t.id !== row.id || t.userId !== row.user_id || t.orderId !== row.order_id || t.supplierId !== row.supplier_id || t.version !== row.version || typeof t.restricted !== "boolean") fail("PRECONDITION_FAILED", "权利工单证据损坏"); return t; }
async function readTicket(db: D40Executor, id: string) { const found = await rows(db, "SELECT * FROM miban_d40_rights_tickets WHERE id=? FOR UPDATE", [id]); if (found.length !== 1) deny(); return ticket(found[0]); }
async function event(db: D40Executor, actor: D40Actor, ticketId: string | null, action: string, evidence: unknown, at: number) { await db.execute("INSERT INTO miban_d40_rights_events (id,ticket_id,operator_id,action,evidence_json,created_at_ms) VALUES (?,?,?,?,?,?)", [randomUUID(), ticketId, actor.id, action, JSON.stringify(evidence), at]); }
async function replay(db: D40Executor, actor: D40Actor, input: any) { const found = await rows(db, "SELECT input_hash,response_json FROM miban_d40_privacy_requests WHERE operator_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]); if (!found.length) return null; if (found.length !== 1 || found[0].input_hash !== hash(input)) fail("CONFLICT", "原UUID已用于不同申请，输入保留"); return json(found[0].response_json); }
async function receipt(db: D40Executor, actor: D40Actor, input: any, response: unknown, at: number) { await db.execute("INSERT INTO miban_d40_privacy_requests (operator_id,request_id,input_hash,response_json,created_at_ms) VALUES (?,?,?,?,?)", [actor.id, input.requestId, hash(input), JSON.stringify(response), at]); }
async function lockOrderScope(db: D40Executor, orderId: string, supplierId?: string) {
  const [o] = await rows(db, "SELECT CAST(id AS CHAR) AS id,CAST(userId AS CHAR) AS userId,orderNo,status,receiverName,receiverPhone,receiverAddress,UNIX_TIMESTAMP(confirmedAt)*1000 AS terminalAtMs FROM miban_orders WHERE id=? FOR UPDATE", [orderId]);
  const scopes = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE", [orderId]);
  if (!o || String(o.id) !== orderId || (supplierId && (scopes.length !== 1 || scopes[0].supplierId !== supplierId))) deny();
  return { ...o, supplierId: scopes.length === 1 ? scopes[0].supplierId : null };
}
async function owned(db: D40Executor, actor: D40Actor, orderId?: string) { await readCurrentMibanActor(db, actor); if (!orderId) return null; const o = await lockOrderScope(db, orderId); if (o.userId !== String(actor.id)) deny(); return o; }
async function restricted(db: D40Executor, order: { id: string; userId: string }) { const ts = await rows(db, "SELECT * FROM miban_d40_rights_tickets WHERE user_id=? AND (order_id=? OR order_id IS NULL) ORDER BY id FOR UPDATE", [order.userId, order.id]); return ts.some(t => ticket(t).restricted); }
export type D40Receiver = { orderId: string; orderNo: string; receiverName: string; receiverPhone: string; receiverAddress: string };
/** Reuses D11 exact same executor and existing immutable order scope. No cached ctx roles. No DDL. */
export async function discloseD40ReceiversInTransaction(db: D40Executor, actor: D40Actor, raw: unknown, accessKind: "view" | "export", nowMs = Date.now()): Promise<D40Receiver[]> {
  const input = d40Access.parse(raw);
  await assertD11CapabilityInTransaction(db, actor, input.supplierId, "fullAddress");
  await assertD11CapabilityInTransaction(db, actor, input.supplierId, input.purpose);
  if (accessKind === "export") await assertD11CapabilityInTransaction(db, actor, input.supplierId, "export");
  await authorizeMibanD10ServiceInTransaction(db, actor, input.supplierId, input.purpose);
  const p = await policy(db, input.supplierId), out: D40Receiver[] = [];
  for (const id of [...input.orderIds].sort((a, b) => BigInt(a) < BigInt(b) ? -1 : 1)) {
    await authorizeMibanD10ServiceInTransaction(db, actor, input.supplierId, input.purpose, id);
    const o = await lockOrderScope(db, id, input.supplierId);
    // cancelledAt does not exist in baseline: cancelled rows therefore hide, never infer from updatedAt.
    if (!canD40Disclose(o.status, o.status === "delivered" ? o.terminalAtMs : null, p.necessaryWindowMs, nowMs) || await restricted(db, o)) fail("PRECONDITION_FAILED", "收货资料已隐藏或受限保留，请通过权利/争议工单核对，不允许批量继续导出");
    const item: D40Receiver = { orderId: id, orderNo: String(o.orderNo), receiverName: String(o.receiverName ?? ""), receiverPhone: String(o.receiverPhone ?? ""), receiverAddress: String(o.receiverAddress ?? "") };
    await db.execute("INSERT INTO miban_d40_disclosure_logs (id,operator_id,supplier_id,order_id,access_kind,purpose,reason,created_at_ms) VALUES (?,?,?,?,?,?,?,?)", [randomUUID(), actor.id, input.supplierId, id, accessKind, input.purpose, input.reason, nowMs]); out.push(item);
  }
  return out;
}
function merchantView(t: D40Ticket): D40Ticket { return { ...t, userId: "已隐藏", reason: "本人资料权利申请，请仅核对该订单已下载的商家副本", correction: null, retentionReason: t.retentionReason ? "平台受限保留，非履约使用" : null, resolutionReference: null }; }
async function authorizeTicket(db: D40Executor, actor: D40Actor, id: string, supplierId?: string) {
  const current = await readCurrentMibanActor(db, actor);
  if (supplierId) await assertD11CapabilityInTransaction(db, actor, supplierId, "aftersale");
  // Non-locking hint only chooses lock order; every field is revalidated after the locked current read.
  const hints = await rows(db, "SELECT * FROM miban_d40_rights_tickets WHERE id=?", [id]);
  if (hints.length !== 1) deny(); const hint = ticket(hints[0]);
  if (supplierId && (hint.supplierId !== supplierId || !hint.orderId)) deny();
  if (!supplierId && current.role !== "super_admin" && hint.userId !== String(actor.id)) deny();
  if (supplierId && hint.orderId) await authorizeMibanD10ServiceInTransaction(db, actor, supplierId, "aftersale", hint.orderId);
  if (hint.orderId) { const order = await lockOrderScope(db, hint.orderId, supplierId); if (order.userId !== hint.userId) deny(); }
  const t = await readTicket(db, id);
  if (t.userId !== hint.userId || t.orderId !== hint.orderId || t.supplierId !== hint.supplierId) deny();
  if (supplierId) { if (t.supplierId !== supplierId || !t.orderId) deny(); }
  else if (current.role !== "super_admin" && t.userId !== String(actor.id)) deny();
  return { t, current };
}
export function createD40PrivacyService(deps: { connection?: D40Factory; prepare?: () => Promise<void>; now?: () => number } = {}) {
  const factory = deps.connection ?? defaultFactory, prepare = deps.prepare ?? (() => ensureD40PrivacyInfrastructure(factory));
  const time = () => { const n = (deps.now ?? Date.now)(); if (!Number.isSafeInteger(n) || n < 0) throw new Error("隐私epoch毫秒无效"); return n; };
  return {
    readPolicy: (actor: D40Actor, raw: unknown) => { const i = d40Scope.parse(raw); return transaction(factory, async db => { await adminSupplier(db, actor, i.supplierId); return policy(db, i.supplierId); }); },
    savePolicy: async (actor: D40Actor, raw: unknown) => {
      const i = d40PolicySave.parse(raw); await transaction(factory, db => adminSupplier(db, actor, i.supplierId)); await prepare();
      return transaction(factory, async db => { await adminSupplier(db, actor, i.supplierId); const p = await policy(db, i.supplierId), prior = await replay(db, actor, i); if (prior) return prior; if (p.version !== i.expectedVersion) fail("CONFLICT", "必要窗口版本已变化"); const at = time(), result = { supplierId: i.supplierId, version: (BigInt(p.version) + BigInt(1)).toString(), necessaryWindowMs: i.necessaryWindowMs, reason: i.reason, updatedAtMs: at };
        await db.execute("INSERT INTO miban_d40_privacy_policies (supplier_id,version,necessary_window_ms,reason,operator_id,updated_at_ms) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE version=VALUES(version),necessary_window_ms=VALUES(necessary_window_ms),reason=VALUES(reason),operator_id=VALUES(operator_id),updated_at_ms=VALUES(updated_at_ms)", [i.supplierId, result.version, i.necessaryWindowMs, i.reason, actor.id, at]); await event(db, actor, null, "configure_window", { before: p, after: result }, at); await receipt(db, actor, i, result, at); return result; });
    },
    view: (actor: D40Actor, raw: unknown) => transaction(factory, async db => ({ rows: await discloseD40ReceiversInTransaction(db, actor, raw, "view", time()) })),
    export: (actor: D40Actor, raw: unknown) => transaction(factory, async db => { const list = await discloseD40ReceiversInTransaction(db, actor, raw, "export", time()); return { csv: [["订单号", "收货人", "电话", "地址"], ...list.map(r => [r.orderNo, r.receiverName, r.receiverPhone, r.receiverAddress])].map(row => row.map(supplierCsvCell).join(",")).join("\r\n"), count: list.length }; }),
    logs: (actor: D40Actor, raw: unknown) => { const i = d40Scope.parse(raw); return transaction(factory, async db => { await adminSupplier(db, actor, i.supplierId); return { rows: await rows(db, "SELECT id,CAST(operator_id AS CHAR) AS operatorId,order_id AS orderId,access_kind AS accessKind,purpose,created_at_ms AS createdAtMs FROM miban_d40_disclosure_logs WHERE supplier_id=? ORDER BY created_at_ms DESC,id DESC LIMIT 100", [i.supplierId]) }; }); },
    submit: async (actor: D40Actor, raw: unknown): Promise<D40Ticket> => {
      const i = d40Submit.parse(raw); await transaction(factory, db => owned(db, actor, i.orderId)); await prepare();
      return transaction(factory, async db => { const o = await owned(db, actor, i.orderId), prior = await replay(db, actor, i); if (prior) return prior; const at = time();
        const t: D40Ticket = { id: randomUUID(), userId: String(actor.id), orderId: i.orderId ?? null, supplierId: o?.supplierId ?? null, kind: i.kind, target: i.target, reason: i.reason, correction: i.correction ?? null, status: "submitted", version: "1", restricted: i.kind === "delete", deleteAfterRestore: i.kind === "delete", retainUntilMs: null, retentionReason: null, merchantReceipt: null, resolutionReference: null, createdAtMs: at, updatedAtMs: at };
        await db.execute("INSERT INTO miban_d40_rights_tickets (id,user_id,order_id,supplier_id,version,data_json,updated_at_ms) VALUES (?,?,?,?,?,?,?)", [t.id, t.userId, t.orderId, t.supplierId, t.version, JSON.stringify(t), at]); await event(db, actor, t.id, "submit", { kind: t.kind, target: t.target }, at); await receipt(db, actor, i, t, at); return t; });
    },
    list: (actor: D40Actor, raw: unknown) => { const i = d40TicketList.parse(raw); return transaction(factory, async db => { const current = await readCurrentMibanActor(db, actor); if (i.platform && current.role !== "super_admin") deny(); if (i.supplierId) { await assertD11CapabilityInTransaction(db, actor, i.supplierId, "aftersale"); await assertMibanD10FullSupplierAccessInTransaction(db, i.supplierId); } const query = i.supplierId ? "supplier_id=?" : i.platform ? "1=1" : "user_id=?"; const found = await rows(db, `SELECT * FROM miban_d40_rights_tickets WHERE ${query} ORDER BY updated_at_ms DESC,id DESC LIMIT 100`, i.supplierId ? [i.supplierId] : i.platform ? [] : [String(actor.id)]); return { tickets: found.map(ticket).map(t => i.supplierId ? merchantView(t) : t) }; }); },
    detail: (actor: D40Actor, raw: unknown) => { const i = d40TicketScope.parse(raw); return transaction(factory, async db => { const { t } = await authorizeTicket(db, actor, i.ticketId, i.supplierId); const found = await rows(db, "SELECT action,evidence_json,created_at_ms FROM miban_d40_rights_events WHERE ticket_id=? ORDER BY created_at_ms,id", [t.id]); return { ticket: i.supplierId ? merchantView(t) : t, events: found.map(e => ({ action: String(e.action), evidence: i.supplierId ? null : json(e.evidence_json), createdAtMs: Number(e.created_at_ms) })) }; }); },
    handle: async (actor: D40Actor, raw: unknown): Promise<D40Ticket> => {
      const i = d40Handle.parse(raw);
      // Infrastructure already exists for a ticket. This mutation never runs DDL.
      return transaction(factory, async db => {
        const { t, current } = await authorizeTicket(db, actor, i.ticketId, i.supplierId);
        if (i.action === "merchant_receipt") { if (!i.supplierId) return deny(); await assertD11CapabilityInTransaction(db, actor, i.supplierId, "export"); }
        else if (current.role !== "super_admin" || i.supplierId) deny();
        const prior = await replay(db, actor, i); if (prior) return i.supplierId ? merchantView(prior) : prior;
        if (t.version !== i.expectedVersion) fail("CONFLICT", "权利工单已变化，请刷新并保留原输入");
        const at = time(), next: D40Ticket = { ...t, version: (BigInt(t.version) + BigInt(1)).toString(), updatedAtMs: at };
        if (i.action === "restrict") { if (!i.retainUntilMs || i.retainUntilMs <= at) return fail("BAD_REQUEST", "受限保留须填写将来复核时间与理由，非自动删除承诺"); next.status = "restricted_retention"; next.restricted = true; next.retainUntilMs = i.retainUntilMs; next.retentionReason = i.reason; }
        if (i.action === "merchant_receipt") { if (["resolved", "rejected"].includes(t.status)) fail("CONFLICT", "工单已终结"); next.merchantReceipt = i.evidenceReference; next.status = "copy_receipted"; }
        if (i.action === "resolve") { if (["resolved", "rejected"].includes(t.status)) fail("CONFLICT", "工单已终结"); if (t.supplierId && !t.merchantReceipt) fail("PRECONDITION_FAILED", "须先取得实际商家副本处理回执（包括确认无副本），不假定已清理");
          if (t.target === "profile" && t.kind === "delete") {
            const orderCopies = await rows(db, "SELECT CAST(o.id AS CHAR) AS orderId FROM miban_orders o JOIN miban_supplier_order_scope s ON s.order_id=o.id WHERE o.userId=? AND s.supplier_id IS NOT NULL ORDER BY o.id", [t.userId]);
            const related = (await rows(db, "SELECT * FROM miban_d40_rights_tickets WHERE user_id=? ORDER BY id FOR UPDATE", [t.userId])).map(ticket);
            if (orderCopies.some(o => !related.some(r => r.orderId === o.orderId && r.kind === "delete" && r.status === "resolved" && !!r.merchantReceipt))) fail("PRECONDITION_FAILED", "本人资料删除涉及商家副本：须逐订单取得已解决的删除工单及实际副本回执，不能直接关闭总申请");
          }
          next.status = "resolved"; next.resolutionReference = i.evidenceReference; next.restricted = t.kind === "delete"; }
        if (i.action === "reject") { if (["resolved", "rejected"].includes(t.status)) fail("CONFLICT", "工单已终结"); next.status = "rejected"; next.resolutionReference = i.evidenceReference; next.retentionReason = i.reason; /* conservative: existing restrictions/restore marker remain */ }
        if (i.action === "restore_redelete") { if (!t.deleteAfterRestore || !i.restoreReference) fail("BAD_REQUEST", "须提供恢复批次引用并已有删除标记"); next.status = "restricted_retention"; next.restricted = true; next.resolutionReference = null; next.merchantReceipt = null; next.retentionReason = "恢复后须重新核对删除：" + i.reason; }
        const [updated] = await db.execute("UPDATE miban_d40_rights_tickets SET version=?,data_json=?,updated_at_ms=? WHERE id=? AND version=?", [next.version, JSON.stringify(next), at, t.id, t.version]); if (Number(updated.affectedRows ?? updated.changes) !== 1) fail("CONFLICT", "权利工单版本冲突");
        await event(db, actor, t.id, i.action, { reason: i.reason, evidenceReference: i.evidenceReference, restoreReference: i.restoreReference ?? null, retainUntilMs: i.retainUntilMs ?? null }, at); await receipt(db, actor, i, next, at); return i.supplierId ? merchantView(next) : next;
      });
    },
  };
}

import { assertD11CapabilityInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction, assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { rememberMibanTransactionFailureProof } from "./wallet-funding-guard";
import { MIBAN_D32_COMMUNICATION_DDL } from "../drizzle/miban-architecture-d32-communication-schema";
import { d32CommandSchema, d32DetailSchema, type D32Command, type D32Target, type D32Entry, type D32Receipt, type D32Detail } from "../shared/miban-architecture-d32-communication";
import type { z } from "zod";
export interface D32Executor { execute(sql: string, values?: unknown[]): Promise<any> }
export interface D32Connection extends D32Executor { beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => unknown; end?: () => Promise<unknown> }
export type D32Dependencies = { connection?: () => Promise<D32Connection | null>; prepare?: () => Promise<void>; now?: () => number; onClosed?: (db: D32Executor, input: { orderId: string; actorId: number; eventId: string }) => Promise<unknown> };
const table = { items: "miban_aftersale_item_cases", current: "miban_aftersale_cases", legacy: "miban_aftersale_requests", problem: "miban_d05_problems" };
const parse = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
function fail(code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED" | "BAD_REQUEST", message: string): never { throw new TRPCError({ code, message }); }
const denied = () => fail("FORBIDDEN", "无当前本人、商家或平台案件权限");
const conflict = () => fail("CONFLICT", "案件、责任方或沟通版本已变化；保留原输入核对");
async function rows(db: D32Executor, sql: string, args: unknown[] = []): Promise<any[]> { const [r] = await db.execute(sql, args); if (!Array.isArray(r)) fail("PRECONDITION_FAILED", "案件读取异常，不能视为空"); return r; }
async function close(db: D32Connection) { if (db.release) await db.release(); else if (db.end) await db.end(); else fail("PRECONDITION_FAILED", "连接释放不可验证"); }
async function transaction<T>(factory: () => Promise<D32Connection | null>, work: (db: D32Executor) => Promise<T>, preflight = false): Promise<T> {
  const db = await factory(); if (!db) fail("PRECONDITION_FAILED", "案件数据库不可用，未提交");
  let failed: unknown, commitAttempted = false, rollbackConfirmed = false;
  try { await db.beginTransaction(); const value = await work(db); if (preflight) { await db.rollback(); rollbackConfirmed = true; } else { commitAttempted = true; await db.commit(); } return value; }
  catch (e) { failed = e; try { await db.rollback(); rollbackConfirmed = true; } catch {} throw e; }
  finally { let releaseConfirmed = false; try { await close(db); releaseConfirmed = true; } catch (e) { if (!failed) { failed = e; throw e; } } finally { if (failed) rememberMibanTransactionFailureProof(failed, { commitAttempted, rollbackConfirmed, releaseConfirmed }); } }
}
export async function ensureMibanD32CommunicationInfrastructure(factory: () => Promise<D32Connection | null> = getDbTransactionConnection) { const db = await factory(); if (!db) fail("PRECONDITION_FAILED", "沟通表未准备"); try { for (const ddl of MIBAN_D32_COMMUNICATION_DDL) await db.execute(ddl, []); } finally { await close(db); } }
type Scope = { row: any; order: any; buyerId: number; side: "buyer" | "handler"; handler: "supplier" | "platform"; supplierId: number | null; version: number | null; canSettle: boolean; scopeHash: string; initialText: string };
async function authorize(db: D32Executor, who: { id: number }, target: D32Target, write = false): Promise<Scope> {
  const platformActors = await rows(db, "SELECT id,role FROM users WHERE role='super_admin' ORDER BY id FOR UPDATE", []);
  if (write) await rows(db, "SELECT id FROM users WHERE id=? LIMIT 1 FOR UPDATE", [who.id]);
  const actor = await readCurrentMibanActor(db, who);
  if (target.mode === "platform" && actor.role !== "super_admin") denied();
  // Match existing merchant -> order -> case locking order. Client supplierId is only a selector.
  if (target.mode === "supplier") {
    const [s] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [target.supplierId]);
    const [m] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [target.supplierId, who.id]);
    if (Number(s?.active) !== 1 || Number(m?.active) !== 1) denied();
    await assertD11CapabilityInTransaction(db, who, String(target.supplierId), "aftersale");
  }
  const [hint] = await rows(db, `SELECT *,CAST(id AS CHAR) AS id,CAST(order_id AS CHAR) AS order_id FROM ${table[target.source]} WHERE id=? LIMIT 1`, [target.caseId]); if (!hint) denied();
  const orderId = hint.order_id == null ? null : String(hint.order_id);
  if (target.mode === "supplier") { if (!orderId) return denied(); await authorizeMibanD10ServiceInTransaction(db, who, String(target.supplierId), "aftersale", orderId); }
  let hintedSupplier: any = null;
  if (["items", "current"].includes(target.source) && hint.supplier_id != null) {
    [hintedSupplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR SHARE", [hint.supplier_id]);
  }
  const handlerMembers = ["items", "current"].includes(target.source) && Number(hintedSupplier?.active) === 1
    ? await rows(db, "SELECT user_id,active FROM miban_supplier_members WHERE supplier_id=? ORDER BY user_id FOR SHARE", [hint.supplier_id]) : [];
  let order: any = null;
  if (orderId) { [order] = await rows(db, "SELECT CAST(id AS CHAR) AS id,userId,orderNo FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [orderId]); if (!order || String(order.id) !== orderId) denied(); }
  const [row] = await rows(db, `SELECT *,CAST(id AS CHAR) AS id,CAST(order_id AS CHAR) AS order_id FROM ${table[target.source]} WHERE id=? LIMIT 1 FOR UPDATE`, [target.caseId]);
  const buyerId = Number(target.source === "problem" ? row?.buyer_id : row?.user_id);
  if (!row || !Number.isSafeInteger(buyerId) || buyerId < 1 || String(row.order_id ?? "") !== String(orderId ?? "") || (order && (Number(order.userId) !== buyerId || String(order.orderNo) !== String(row.order_no)))) denied();
  if (!order && !(target.source === "problem" && row.scope === "report")) denied();
  let supplierId: number | null = null;
  // Problems always belong to the existing platform intake, legacy records are platform-reviewed.
  if (order && ["items", "current"].includes(target.source)) {
    const scopes = await rows(db, "SELECT supplier_id,source FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [orderId]);
    const sellers = await rows(db, "SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE", [orderId]);
    if (scopes.length === 1 && sellers.length === 1) {
      const snapshot = parse(sellers[0].seller_json);
      const id = Number(scopes[0].supplier_id);
      if (Number.isSafeInteger(id) && id > 0 && scopes[0].source === "new_order" && String(sellers[0].supplier_id) === String(id) && String(row.supplier_id) === String(id) && snapshot?.source === "order_snapshot" && snapshot.status === "verified" && String(snapshot.supplierId) === String(id) && snapshot.legalName) supplierId = id;
    }
  }
  // Changed supplier during the hint/order wait must be reloaded by a new read, not locked in reverse order.
  if (String(row.supplier_id ?? "") !== String(hint.supplier_id ?? "")) conflict();
  const active = supplierId !== null && String(hintedSupplier?.id) === String(supplierId) && Number(hintedSupplier?.active) === 1;
  const handler = active && row.status !== "escalated" && Number(row.escalated ?? 0) !== 1 ? "supplier" : "platform";
  if (target.mode === "buyer" && buyerId !== who.id) denied();
  if (target.mode === "supplier" && (handler !== "supplier" || supplierId !== target.supplierId || who.id === buyerId)) denied();
  const version = target.source === "legacy" ? null : Number(row.version);
  if (version !== null && (!Number.isSafeInteger(version) || version < 1)) fail("PRECONDITION_FAILED", "案件版本异常");
  const cleanPayments = row.wallet_payments_json == null || (Array.isArray(parse(row.wallet_payments_json)) && parse(row.wallet_payments_json).length === 0);
  const canSettle = target.source === "problem" ? row.route === "platform" && ["open", "responded"].includes(row.status) : target.source === "current" && row.type === "complaint" && row.refund_status === "not_requested" && cleanPayments && ["pending", "replied", "escalated"].includes(row.status);
  return { row, order, buyerId, side: target.mode === "buyer" ? "buyer" : "handler", handler, supplierId, version, canSettle, scopeHash: hash({ source: target.source, id: target.caseId, orderId, buyerId, supplierId, handler, version, handlerMembers: handler === "supplier" ? handlerMembers.filter(m => Number(m.active) === 1).map(m => String(m.user_id)) : platformActors.map(u => String(u.id)) }), initialText: String(target.source === "problem" ? row.description : target.source === "items" ? parse(row.data_json)?.reason ?? "" : row.reason ?? "") };
}
function entry(e: any): D32Entry { return { id: String(e.id), revision: Number(e.revision), action: String(e.action), actorId: Number(e.actor_id), side: String(e.side), text: String(e.text), references: parse(e.references_json), createdAtMs: Number(e.created_at_ms), proposalId: e.proposal_id ?? null, inputHash: String(e.input_hash), caseVersion: e.case_version == null ? null : Number(e.case_version) }; }
async function latest(db: D32Executor, t: D32Target) { return (await rows(db, "SELECT * FROM miban_d32_communications WHERE source=? AND case_id=? ORDER BY revision DESC LIMIT 1 FOR UPDATE", [t.source, t.caseId]))[0]; }
async function proposal(db: D32Executor, t: D32Target) { return (await rows(db, "SELECT * FROM miban_d32_communications WHERE source=? AND case_id=? AND action='propose_settlement' ORDER BY revision DESC LIMIT 1 FOR UPDATE", [t.source, t.caseId]))[0]; }
async function confirmations(db: D32Executor, t: D32Target, id: string) { return rows(db, "SELECT * FROM miban_d32_communications WHERE source=? AND case_id=? AND proposal_id=? AND action='confirm_settlement' ORDER BY revision FOR UPDATE", [t.source, t.caseId, id]); }
/** Existing dispute helper calls this with its SAME order-lock executor. Missing/corrupt evidence is open, never terminal. */
export async function isMibanD32SettledComplaintInTransaction(db: D32Executor, row: any): Promise<boolean> {
  if (row.status !== "settled" || row.type !== "complaint" || row.refund_status !== "not_requested" || row.active_order_id != null) return false;
  try {
    if (row.wallet_payments_json != null && (!Array.isArray(parse(row.wallet_payments_json)) || parse(row.wallet_payments_json).length)) return false;
    const t: D32Target = { source: "current", caseId: String(row.id), mode: "platform" };
    const p = await proposal(db, t); if (!p || p.case_version !== Number(row.version) - 1 || hash(parse(p.input_json)) !== p.input_hash) return false;
    const saved = parse(p.response_json), pi = parse(p.input_json);
    if (saved.source !== "current" || saved.caseId !== String(row.id) || saved.orderId !== String(row.order_id) || saved.buyerId !== Number(row.user_id) || String(saved.supplierId ?? "") !== String(row.supplier_id ?? "") || pi.target?.source !== "current" || pi.target.caseId !== String(row.id) || pi.action !== "propose_settlement" || pi.text !== p.text) return false;
    const cs = await confirmations(db, t, p.id);
    if (cs.length !== 2 || new Set(cs.map(c => Number(c.actor_id))).size !== 2 || cs.filter(c => c.side === "buyer" && Number(c.actor_id) === Number(row.user_id)).length !== 1 || cs.filter(c => c.side === "handler" && Number(c.actor_id) !== Number(row.user_id)).length !== 1) return false;
    const scopeHash = parse(p.response_json)?.scopeHash;
    return cs.every(c => { const input = parse(c.input_json), response = parse(c.response_json); return c.case_version === p.case_version && c.proposal_id === p.id && input.proposalHash === p.input_hash && input.proposalId === p.id && input.target?.source === "current" && input.target.caseId === String(row.id) && input.action === "confirm_settlement" && input.text === c.text && hash(input) === c.input_hash && response.scopeHash === scopeHash && response.proposalHash === p.input_hash && response.caseId === String(row.id) && response.moneyExecuted === false && response.inventoryExecuted === false; }) && parse(cs[1].response_json)?.closed === true && parse(cs[1].response_json)?.caseVersion === Number(row.version);
  } catch (e: any) { if (e?.code === "ER_NO_SUCH_TABLE" || e instanceof SyntaxError) return false; throw e; }
}
export function createMibanD32CommunicationService(deps: D32Dependencies = {}) {
  const factory = deps.connection ?? getDbTransactionConnection;
  const prepare = deps.prepare ?? (() => ensureMibanD32CommunicationInfrastructure(factory));
  const now = deps.now ?? Date.now;
  return {
    async detail(who: { id: number }, raw: z.input<typeof d32DetailSchema>): Promise<D32Detail> {
      const input = d32DetailSchema.parse(raw), t = input.target;
      return transaction(factory, async db => {
        const a = await authorize(db, who, t); const last = await latest(db, t), p = await proposal(db, t);
        const args: unknown[] = [t.source, t.caseId]; if (input.beforeRevision) args.push(input.beforeRevision); args.push(51);
        const all = await rows(db, `SELECT * FROM miban_d32_communications WHERE source=? AND case_id=?${input.beforeRevision ? " AND revision<?" : ""} ORDER BY revision DESC LIMIT ?`, args);
        let native: D32Entry[] = [], truncated = false;
        // Native snapshots contain original replies; never expose addresses, wallet notes or opaque audit blobs.
        if (t.source !== "legacy") {
          const nativeTable = t.source === "items" ? "miban_aftersale_item_events" : t.source === "current" ? "miban_aftersale_events" : "miban_d05_problem_events";
          const key = t.source === "problem" ? "problem_id" : "case_id";
          const time = t.source === "current" ? "NULL AS created_at_ms,CAST(created_at AS CHAR) AS historical_time" : "created_at_ms,NULL AS historical_time";
          const es = await rows(db, `SELECT actor_id,action,after_json,${time} FROM ${nativeTable} WHERE ${key}=? ORDER BY ${t.source === "current" ? "id DESC" : "created_at_ms DESC,request_id DESC"} LIMIT 51 OFFSET ?`, [t.caseId, input.nativeOffset]);
          truncated = es.length > 50;
          native = es.slice(0, 50).map((e, i) => { const after = parse(e.after_json); const itemText = e.action === "reject" ? after?.rejectionReason : e.action === "approve" ? after?.approvalEvidence : e.action === "accept" ? after?.acceptanceEvidence : e.action === "ship" ? after?.shipmentEvidence : e.action === "submit" ? after?.reason : null; return { id: `native:${input.nativeOffset + i}`, revision: null, action: String(e.action), actorId: Number(e.actor_id), side: null, text: String(itemText ?? after?.admin_reply ?? after?.reply ?? "原操作未保存可见理由原文，待核对"), references: [], createdAtMs: e.created_at_ms == null ? null : Number(e.created_at_ms), historicalTime: e.historical_time }; });
        }
        const cs = p ? await confirmations(db, t, p.id) : [];
        const validP = p && parse(p.response_json)?.scopeHash === a.scopeHash;
        return { target: t, orderId: a.order ? String(a.order.id) : null, orderNo: a.order ? String(a.order.orderNo) : null, caseVersion: a.version, revision: last ? Number(last.revision) : 0, status: String(a.row.status), canSettle: a.canSettle && (t.mode === "buyer" || t.mode === a.handler), initialText: a.initialText, timeline: [...native.reverse(), ...all.slice(0, 50).reverse().map(entry)], nextBeforeRevision: all.length > 50 ? Number(all[49].revision) : null, nextNativeOffset: truncated ? input.nativeOffset + 50 : null, nativeHistoryTruncated: truncated, proposal: validP ? entry(p) : null, confirmedSides: validP ? cs.map(c => String(c.side)) : [] };
      });
    },
    async command(who: { id: number }, raw: z.input<typeof d32CommandSchema>): Promise<D32Receipt> {
      const input = d32CommandSchema.parse(raw), t = input.target;
      await transaction(factory, db => authorize(db, who, t, true), true); await prepare();
      return transaction(factory, async db => {
        const a = await authorize(db, who, t, true);
        const [prior] = await rows(db, "SELECT * FROM miban_d32_communications WHERE actor_id=? AND request_id=? FOR UPDATE", [who.id, input.requestId]);
        if (prior) { if (prior.input_hash !== hash(input)) conflict(); return parse(prior.response_json); }
        const last = await latest(db, t), revision = last ? Number(last.revision) : 0;
        if (revision !== input.expectedRevision || a.version !== input.expectedCaseVersion) conflict();
        for (const ref of input.references) {
          if (ref.kind === "order") { if (!a.order || ref.id !== String(a.order.id)) denied(); }
          else { const [e] = await rows(db, "SELECT * FROM miban_d32_communications WHERE id=? AND source=? AND case_id=? FOR SHARE", [ref.id, t.source, t.caseId]); if (!e) denied(); }
        }
        const id = randomUUID(); let closed = false, proposalId: string | null = null, proposalHash: string | null = null;
        if (["propose_settlement", "confirm_settlement"].includes(input.action)) {
          if (!a.canSettle || (t.mode !== "buyer" && t.mode !== a.handler) || (a.side === "handler" && who.id === a.buyerId)) fail("PRECONDITION_FAILED", "仅普通非资金投诉，由买家和当前责任处理方分别确认；不能标记退款或库存完成");
          if (input.action === "propose_settlement") { proposalId = id; proposalHash = hash(input); }
          else {
            const p = await proposal(db, t);
            if (!p || p.id !== input.proposalId || p.input_hash !== input.proposalHash || p.case_version !== a.version || parse(p.response_json)?.scopeHash !== a.scopeHash) conflict();
            if (hash(parse(p.input_json)) !== p.input_hash) fail("PRECONDITION_FAILED", "和解方案原文摘要损坏，待核对");
            proposalId = p.id; proposalHash = p.input_hash;
            const cs = await confirmations(db, t, p.id);
            if (cs.length > 1 || cs.some(c => hash(parse(c.input_json)) !== c.input_hash || parse(c.input_json)?.proposalHash !== p.input_hash || parse(c.response_json)?.scopeHash !== a.scopeHash || c.case_version !== a.version || (c.side === "buyer" ? Number(c.actor_id) !== a.buyerId : c.side !== "handler" || Number(c.actor_id) === a.buyerId))) fail("PRECONDITION_FAILED", "既有确认原文或当前责任方不一致，待核对");
            if (cs.some(c => c.side === a.side || Number(c.actor_id) === who.id)) conflict();
            closed = cs.length === 1 && cs[0].side !== a.side && Number(cs[0].actor_id) !== who.id;
            if (closed) {
              for (const confirmation of cs.filter(c => c.side === "handler")) {
                const previousTarget = parse(confirmation.input_json)?.target;
                if (!previousTarget || !["supplier", "platform"].includes(previousTarget.mode)) conflict();
                try {
                  const authorized = await authorize(db, { id: Number(confirmation.actor_id) }, previousTarget, true);
                  if (authorized.scopeHash !== a.scopeHash || authorized.side !== "handler") conflict();
                } catch (error) { if (error instanceof TRPCError && error.code === "FORBIDDEN") conflict(); throw error; }
              }
              const status = t.source === "problem" ? "resolved" : "settled";
              const sql = t.source === "problem" ? "UPDATE miban_d05_problems SET status='resolved',version=version+1,updated_at_ms=? WHERE id=? AND version=? AND status=?" : "UPDATE miban_aftersale_cases SET status='settled',active_order_id=NULL,version=version+1,updated_at=NOW() WHERE id=? AND version=? AND status=? AND type='complaint' AND refund_status='not_requested'";
              const [r] = await db.execute(sql, t.source === "problem" ? [now(), t.caseId, a.version, a.row.status] : [t.caseId, a.version, a.row.status]);
              if (Number(r.affectedRows) !== 1) conflict(); a.row.status = status;
            }
          }
        }
        const response: D32Receipt & { scopeHash: string; orderId: string | null; buyerId: number; supplierId: number | null } = { eventId: id, source: t.source, caseId: t.caseId, revision: revision + 1, caseVersion: a.version === null ? null : a.version + (closed ? 1 : 0), status: String(a.row.status), closed, proposalId, proposalHash, moneyExecuted: false, inventoryExecuted: false, scopeHash: a.scopeHash, orderId: a.order ? String(a.order.id) : null, buyerId: a.buyerId, supplierId: a.row.supplier_id == null ? null : Number(a.row.supplier_id) };
        await db.execute("INSERT INTO miban_d32_communications (id,source,case_id,revision,case_version,actor_id,side,request_id,action,text,references_json,input_json,input_hash,proposal_id,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [id, t.source, t.caseId, revision + 1, a.version, who.id, a.side, input.requestId, input.action, input.text, JSON.stringify(input.references), JSON.stringify(input), hash(input), proposalId, JSON.stringify(response), now()]);
        if (closed && t.source === "current" && a.order && deps.onClosed) await deps.onClosed(db, { orderId: String(a.order.id), actorId: who.id, eventId: id });
        return response;
      });
    },
  };
}
export function createMibanD32CommunicationRouter(deps: D32Dependencies = {}) { const s = createMibanD32CommunicationService(deps); return router({ detail: mibanProtectedProcedure.input(d32DetailSchema).query(({ ctx, input }) => s.detail(ctx.user, input)), command: mibanProtectedProcedure.input(d32CommandSchema).mutation(({ ctx, input }) => s.command(ctx.user, input)) }); }
export const mibanD32CommunicationRouter = createMibanD32CommunicationRouter();

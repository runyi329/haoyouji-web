import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { hasOpenMibanAftersale } from "./miban-aftersale";
import { hasOpenMibanAftersaleItemsInTransaction } from "./miban-aftersale-items";
import { mibanEvidenceRows as rows } from "./miban-order-financial-evidence";
import { rememberMibanTransactionFailureProof } from "./wallet-funding-guard";
import { mibanD04ReceiptDetailSchema, mibanD04ReceiptExtensionSchema, mibanD04ReceiptPresentation, type MibanD04ReceiptView, type MibanD04ReceiptExtension } from "../shared/miban-architecture-d04-receipt";

/** Caller owns the current order FOR UPDATE lock. Legacy helper permits an absent
 * ancient table for other flows; automation deliberately does not. Both reads
 * use this executor and the item helper reuses the actual common terminal proof.
 * Never catch a read failure and convert it to no dispute. */
export async function hasOpenMibanD04ReceiptDisputeInTransaction(db: { execute(sql: string, values?: any[]): Promise<any> }, orderId: number): Promise<boolean> {
  await rows(db, "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE", [orderId]);
  const old = await hasOpenMibanAftersale(db, orderId);
  const items = await hasOpenMibanAftersaleItemsInTransaction(db, String(orderId));
  return old || items;
}

type Connection = { execute(sql: string, values?: any[]): Promise<any>; beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => void; end?: () => Promise<unknown> };
export type MibanD04ReceiptDependencies = { connection?: () => Promise<Connection | null>; now?: () => number };
const denied = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "无当前订单或平台延期权限" }); };
const conflict = (message: string): never => { throw new TRPCError({ code: "CONFLICT", message }); };
const instant = (v: unknown): number | null => v == null ? null : Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
const parse = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const digest = (input: MibanD04ReceiptExtension) => createHash("sha256").update(JSON.stringify(input)).digest("hex");

/** No runtime DDL. Missing migration fails closed. All mutation authorization,
 * CAS, original response and audit are held in one physical transaction. */
export function createMibanD04ReceiptService(deps: MibanD04ReceiptDependencies = {}) {
  const factory = deps.connection ?? getDbTransactionConnection;
  const now = deps.now ?? Date.now;
  async function transaction<T>(work: (db: Connection) => Promise<T>): Promise<T> {
    const db: Connection | null = await factory();
    if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "收货保护数据库不可用" });
    let failed: unknown, commitAttempted = false, rollbackConfirmed = false;
    try {
      await db.beginTransaction();
      const result = await work(db);
      commitAttempted = true; await db.commit(); return result;
    } catch (e) {
      failed = e; try { await db.rollback(); rollbackConfirmed = true; } catch {}
      throw e;
    } finally {
      let released = false;
      try { if (db.release) db.release(); else await db.end?.(); released = true; }
      catch (e) { if (!failed) throw e; }
      finally { if (failed) rememberMibanTransactionFailureProof(failed, { commitAttempted, rollbackConfirmed, releaseConfirmed: released }); }
    }
  }
  async function authorize(db: Connection, actor: { id: number }, orderId: string, platformOnly: boolean) {
    const current = await readCurrentMibanActor(db, actor);
    if (platformOnly && current.role !== "super_admin") denied();
    const found = await rows(db, `SELECT id,orderNo,userId,status,receiptSource,receiptConfirmedAtMs,
      UNIX_TIMESTAMP(confirmedAt)*1000 AS confirmed_at_ms,
      UNIX_TIMESTAMP(autoConfirmAt)*1000 AS deadline_ms
      FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE`, [orderId]);
    if (found.length !== 1 || String(found[0].id) !== orderId || current.role !== "super_admin" && Number(found[0].userId) !== actor.id) denied();
    return found[0];
  }
  function view(order: any): MibanD04ReceiptView {
    const presented = mibanD04ReceiptPresentation(order);
    return { orderId: String(order.id), orderNo: String(order.orderNo), status: String(order.status), source: presented.source,
      confirmedAtMs: presented.confirmedAtMs ?? instant(order.confirmed_at_ms), deadlineMs: instant(order.deadline_ms) };
  }
  return {
    async detail(actor: { id: number }, raw: { orderId: string }) {
      const input = mibanD04ReceiptDetailSchema.parse(raw);
      return transaction(async db => {
        const order = await authorize(db, actor, input.orderId, false);
        const history = await rows(db, "SELECT actor_id,request_id,before_deadline_ms,after_deadline_ms,reason,created_at_ms FROM miban_d04_receipt_extensions WHERE order_id=? ORDER BY created_at_ms,request_id", [input.orderId]);
        return { ...view(order), extensions: history.map(r => ({ actorId: Number(r.actor_id), requestId: String(r.request_id), beforeDeadlineMs: instant(r.before_deadline_ms), afterDeadlineMs: instant(r.after_deadline_ms), reason: String(r.reason), createdAtMs: instant(r.created_at_ms) })) };
      });
    },
    async extend(actor: { id: number }, raw: MibanD04ReceiptExtension): Promise<MibanD04ReceiptView> {
      const input = mibanD04ReceiptExtensionSchema.parse(raw);
      return transaction(async db => {
        // Re-read CURRENT platform authority and resource before UUID replay.
        const order = await authorize(db, actor, input.orderId, true);
        const previous = await rows(db, "SELECT input_hash,response_json,order_id FROM miban_d04_receipt_extensions WHERE actor_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
        if (previous.length) {
          if (previous.length !== 1 || String(previous[0].order_id) !== input.orderId || previous[0].input_hash !== digest(input)) conflict("UUID已用于其他内容；请按原请求核对");
          return parse(previous[0].response_json) as MibanD04ReceiptView;
        }
        const nowMs = now();
        if (!Number.isSafeInteger(nowMs) || nowMs <= 0) throw new Error("平台时间不可核对");
        const deadline = instant(order.deadline_ms);
        if (order.status !== "shipped" || deadline === null || deadline !== input.expectedDeadlineMs) return conflict("订单状态或收货期限已变化；请刷新核对");
        // Bounded manual protection, not a promise to refund or a carrier verdict.
        if (input.newDeadlineMs <= deadline || input.newDeadlineMs <= nowMs || input.newDeadlineMs > nowMs + 30 * 86400000 || input.newDeadlineMs > 2147483647000) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "延期期限须晚于当前期限与现在，且在未来30天及现有TIMESTAMP范围内" });
        }
        const [updated] = await db.execute("UPDATE miban_orders SET autoConfirmAt=FROM_UNIXTIME(?/1000) WHERE id=? AND status='shipped' AND UNIX_TIMESTAMP(autoConfirmAt)*1000=?", [input.newDeadlineMs, input.orderId, input.expectedDeadlineMs]);
        if (Number(updated?.affectedRows) !== 1) conflict("订单期限并发变化，延期未覆盖");
        const response = { ...view(order), deadlineMs: input.newDeadlineMs };
        await db.execute(`INSERT INTO miban_d04_receipt_extensions (actor_id,request_id,order_id,input_hash,before_deadline_ms,after_deadline_ms,reason,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?)`, [actor.id, input.requestId, input.orderId, digest(input), input.expectedDeadlineMs, input.newDeadlineMs, input.reason, JSON.stringify(response), nowMs]);
        return response;
      });
    },
  };
}
export function createMibanD04ReceiptRouter(deps: MibanD04ReceiptDependencies = {}) {
  const service = createMibanD04ReceiptService(deps);
  return router({
    detail: mibanProtectedProcedure.input(mibanD04ReceiptDetailSchema).query(({ ctx, input }) => service.detail(ctx.user, input)),
    extend: mibanProtectedProcedure.input(mibanD04ReceiptExtensionSchema).mutation(({ ctx, input }) => service.extend(ctx.user, input)),
  });
}

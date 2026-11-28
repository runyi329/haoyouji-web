import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { rememberMibanTransactionFailureProof } from "./wallet-funding-guard";
import { MIBAN_D05_PROBLEMS_DDL } from "../drizzle/miban-architecture-d05-problems-schema";
import { d05SubmitSchema, d05CommandSchema, d05ListSchema, d05DetailSchema, d05IndexSchema, D05_INTAKE_VERSION, type D05Submit, type D05Command, type D05Problem, type D05CaseIndex } from "../shared/miban-architecture-d05-problems";
import type { z } from "zod";

export interface D05Executor { execute(sql: string, values?: unknown[]): Promise<any> }
export interface D05Connection extends D05Executor { beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => unknown; end?: () => Promise<unknown> }
export type D05Dependencies = { connection?: () => Promise<D05Connection | null>; prepare?: () => Promise<void>; now?: () => number; beforeCommand?: (db: D05Executor, who: { id: number }, problem: D05Problem, input: D05Command) => Promise<void> };
type Actor = { id: number };
function fail(code: "FORBIDDEN" | "CONFLICT" | "PRECONDITION_FAILED", message: string): never { throw new TRPCError({ code, message }); }
const denied = () => fail("FORBIDDEN", "无当前本人订单或平台处理权限");
const conflict = () => fail("CONFLICT", "原请求内容或问题单版本已变化，请保留输入并核对");
const digest = (input: unknown) => createHash("sha256").update(JSON.stringify(input)).digest("hex");
const parse = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
async function rows(db: D05Executor, sql: string, values: unknown[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  if (!Array.isArray(result)) fail("PRECONDITION_FAILED", "问题单读取异常，待核对");
  return result;
}
async function close(db: D05Connection) { if (db.release) await db.release(); else if (db.end) await db.end(); else fail("PRECONDITION_FAILED", "连接释放不可验证"); }
/** Preflight intentionally rolls back and releases before returning: failed cleanup MUST prevent DDL. */
async function transaction<T>(factory: () => Promise<D05Connection | null>, work: (db: D05Executor) => Promise<T>, preflight = false): Promise<T> {
  const db = await factory();
  if (!db) fail("PRECONDITION_FAILED", "问题受理数据库不可用，未提交");
  let failed: unknown, commitAttempted = false, rollbackConfirmed = false;
  try {
    await db.beginTransaction();
    const result = await work(db);
    if (preflight) { await db.rollback(); rollbackConfirmed = true; }
    else { commitAttempted = true; await db.commit(); }
    return result;
  } catch (error) {
    failed = error;
    try { await db.rollback(); rollbackConfirmed = true; } catch { /* preserve uncertainty */ }
    throw error;
  } finally {
    let releaseConfirmed = false;
    try { await close(db); releaseConfirmed = true; } catch (error) { if (!failed) { failed = error; throw error; } }
    finally { if (failed) rememberMibanTransactionFailureProof(failed, { commitAttempted, rollbackConfirmed, releaseConfirmed }); }
  }
}
/** Explicit mutation preparation only; no existing business table and no import-time or query-time DDL. */
export async function ensureMibanD05ProblemsInfrastructure(factory: () => Promise<D05Connection | null> = getDbTransactionConnection): Promise<void> {
  const db = await factory();
  if (!db) fail("PRECONDITION_FAILED", "问题受理表准备不可用");
  try { for (const ddl of MIBAN_D05_PROBLEMS_DDL) await db.execute(ddl, []); } finally { await close(db); }
}
function dto(r: any): D05Problem {
  if (!r || !["order", "report"].includes(r.scope) || r.route !== "platform" || !["open", "responded", "resolved"].includes(r.status) || !Number.isSafeInteger(Number(r.version)) || !Number.isSafeInteger(Number(r.created_at_ms)) || !Number.isSafeInteger(Number(r.updated_at_ms))) fail("PRECONDITION_FAILED", "问题记录损坏，待核对");
  return { id: String(r.id), buyerId: Number(r.buyer_id), scope: r.scope, orderId: r.order_id == null ? null : String(r.order_id), orderNo: r.order_no == null ? null : String(r.order_no), subject: r.subject ?? null, description: String(r.description), route: "platform", status: r.status, version: Number(r.version), intakeVersion: String(r.intake_version), reply: r.reply ?? null, policyReference: r.policy_reference ?? null, timelinessReason: r.timeliness_reason ?? null, createdAtMs: Number(r.created_at_ms), updatedAtMs: Number(r.updated_at_ms) };
}
async function actor(db: D05Executor, who: Actor, platform = false, write = false) {
  // Serializes actor-scoped UUID claims without another connection or a global lock.
  if (write) await rows(db, "SELECT id FROM users WHERE id=? LIMIT 1 FOR UPDATE", [who.id]);
  const current = await readCurrentMibanActor(db, who);
  if (platform && current.role !== "super_admin") denied();
  return current;
}
async function ownOrder(db: D05Executor, who: Actor, orderId: string) {
  const [order] = await rows(db, "SELECT CAST(id AS CHAR) AS id,userId,orderNo,status FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [orderId]);
  if (!order || Number(order.userId) !== who.id || String(order.id) !== orderId) denied();
  return order;
}
async function problem(db: D05Executor, who: Actor, id: string, platform: boolean): Promise<D05Problem> {
  const [row] = await rows(db, "SELECT * FROM miban_d05_problems WHERE id=? LIMIT 1 FOR UPDATE", [id]);
  if (!row || (!platform && Number(row.buyer_id) !== who.id)) denied();
  const result = dto(row);
  if (result.scope === "order") {
    if (!result.orderId) return denied();
    const order = await ownOrder(db, { id: result.buyerId }, result.orderId);
    if (String(order.orderNo) !== result.orderNo) denied();
  }
  return result;
}
async function replay(db: D05Executor, who: Actor, input: unknown): Promise<D05Problem | null> {
  const [e] = await rows(db, "SELECT input_hash,response_json FROM miban_d05_problem_events WHERE actor_id=? AND request_id=? FOR UPDATE", [who.id, (input as { requestId: string }).requestId]);
  if (!e) return null;
  if (e.input_hash !== digest(input)) conflict();
  return parse(e.response_json) as D05Problem;
}
async function event(db: D05Executor, who: Actor, input: D05Submit | D05Command, before: D05Problem | null, after: D05Problem, now: number) {
  await db.execute("INSERT INTO miban_d05_problem_events (actor_id,request_id,problem_id,action,input_hash,before_json,after_json,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?)", [who.id, input.requestId, after.id, "action" in input ? input.action : "submit", digest(input), JSON.stringify(before), JSON.stringify(after), JSON.stringify(after), now]);
}

export function createMibanD05ProblemsService(deps: D05Dependencies = {}) {
  const factory = deps.connection ?? getDbTransactionConnection;
  const prepare = deps.prepare ?? (() => ensureMibanD05ProblemsInfrastructure(factory));
  const now = deps.now ?? Date.now;
  async function authorizeSubmit(db: D05Executor, who: Actor, input: D05Submit) {
    await actor(db, who, false, true);
    return input.scope === "order" ? ownOrder(db, who, input.orderId) : null;
  }
  async function authorizeCommand(db: D05Executor, who: Actor, input: D05Command) {
    await actor(db, who, true, true);
    const currentProblem = await problem(db, who, input.problemId, true);
    await deps.beforeCommand?.(db, who, currentProblem, input);
    return currentProblem;
  }
  return {
    d02BeforeCommandSupported: true as const,
    async submit(who: Actor, raw: D05Submit): Promise<D05Problem> {
      const input = d05SubmitSchema.parse(raw);
      await transaction(factory, db => authorizeSubmit(db, who, input), true);
      await prepare();
      return transaction(factory, async db => {
        const order = await authorizeSubmit(db, who, input);
        const prior = await replay(db, who, input); if (prior) return prior;
        const time = now();
        const result: D05Problem = { id: randomUUID(), buyerId: who.id, scope: input.scope, orderId: input.scope === "order" ? input.orderId : null, orderNo: order ? String(order.orderNo) : null, subject: input.scope === "report" ? input.subject : null, description: input.description, route: "platform", status: "open", version: 1, intakeVersion: D05_INTAKE_VERSION, reply: null, policyReference: null, timelinessReason: null, createdAtMs: time, updatedAtMs: time };
        await db.execute("INSERT INTO miban_d05_problems (id,buyer_id,scope,order_id,order_no,subject,description,route,status,version,intake_version,created_at_ms,updated_at_ms) VALUES (?,?,?,?,?,?,?,'platform','open',1,?,?,?)", [result.id, who.id, result.scope, result.orderId, result.orderNo, result.subject, result.description, result.intakeVersion, time, time]);
        await event(db, who, input, null, result, time);
        return result;
      });
    },
    async list(who: Actor, raw: z.input<typeof d05ListSchema> = {}, platform = false) {
      const input = d05ListSchema.parse(raw);
      return transaction(factory, async db => {
        await actor(db, who, platform);
        const condition = platform ? "1=1" : "buyer_id=?";
        const values: unknown[] = platform ? [] : [who.id];
        if (input.cursor) values.push(input.cursor);
        values.push(input.limit + 1);
        const all = (await rows(db, `SELECT * FROM miban_d05_problems WHERE ${condition}${input.cursor ? " AND id<?" : ""} ORDER BY id DESC LIMIT ?`, values)).map(dto);
        for (const record of all) {
          if (record.scope === "order") {
            if (!record.orderId) return denied();
            const order = await ownOrder(db, { id: record.buyerId }, record.orderId);
            if (String(order.orderNo) !== record.orderNo) denied();
          }
        }
        return { items: all.slice(0, input.limit), nextCursor: all.length > input.limit ? all[input.limit - 1].id : null, ordering: "id_desc" as const };
      });
    },
    async detail(who: Actor, raw: z.input<typeof d05DetailSchema>, platform = false) {
      const input = d05DetailSchema.parse(raw);
      return transaction(factory, async db => {
        await actor(db, who, platform);
        const record = await problem(db, who, input.problemId, platform);
        const timeline = await rows(db, "SELECT actor_id,action,before_json,after_json,created_at_ms FROM miban_d05_problem_events WHERE problem_id=? ORDER BY created_at_ms,request_id", [record.id]);
        return { problem: record, timeline: timeline.map(e => ({ actorId: Number(e.actor_id), action: String(e.action), before: parse(e.before_json), after: parse(e.after_json), createdAtMs: Number(e.created_at_ms) })) };
      });
    },
    async command(who: Actor, raw: D05Command): Promise<D05Problem> {
      const input = d05CommandSchema.parse(raw);
      await transaction(factory, db => authorizeCommand(db, who, input), true);
      await prepare();
      return transaction(factory, async db => {
        const before = await authorizeCommand(db, who, input);
        const prior = await replay(db, who, input); if (prior) return prior;
        if (before.version !== input.expectedVersion || before.status === "resolved") conflict();
        const time = now();
        const after: D05Problem = { ...before, status: input.action === "resolve" ? "resolved" : "responded", reply: input.reply, policyReference: input.policyReference ?? before.policyReference, timelinessReason: input.timelinessReason ?? before.timelinessReason, version: before.version + 1, updatedAtMs: time };
        const [r] = await db.execute("UPDATE miban_d05_problems SET status=?,reply=?,policy_reference=?,timeliness_reason=?,version=version+1,updated_at_ms=? WHERE id=? AND version=?", [after.status, after.reply, after.policyReference, after.timelinessReason, time, after.id, before.version]);
        if (Number(r.affectedRows) !== 1) conflict();
        await event(db, who, input, before, after, time);
        return after;
      });
    },
    /** Pure index: never authorize refunds or infer sellers from today's merchant assignment. */
    async caseIndex(who: Actor, raw: z.input<typeof d05IndexSchema>) {
      const input = d05IndexSchema.parse(raw);
      return transaction(factory, async db => {
        await actor(db, who);
        const table = { items: "miban_aftersale_item_cases", current: "miban_aftersale_cases", legacy: "miban_aftersale_requests" }[input.source];
        const time = input.source === "items" ? "a.created_at_ms AS createdAtMs,NULL AS historicalTime" : "NULL AS createdAtMs,CAST(a.created_at AS CHAR) AS historicalTime";
        const values: unknown[] = [who.id]; if (input.cursor) values.push(input.cursor); values.push(input.limit + 1);
        let all: any[];
        try {
          all = await rows(db, `SELECT CAST(a.id AS CHAR) AS id,CAST(a.order_id AS CHAR) AS orderId,a.order_no AS orderNo,a.status,${time} FROM ${table} a JOIN miban_orders o ON o.id=a.order_id AND o.userId=a.user_id AND o.orderNo=a.order_no WHERE o.userId=?${input.cursor ? " AND a.id<?" : ""} ORDER BY a.id DESC LIMIT ?`, values);
        } catch (error: any) {
          if (error?.code === "ER_NO_SUCH_TABLE") return { available: false as const, reason: "案件表尚未准备，不能视为空列表", items: [] as D05CaseIndex[], nextCursor: null };
          throw error;
        }
        const items: D05CaseIndex[] = all.slice(0, input.limit).map(r => ({ id: String(r.id), source: input.source, orderId: String(r.orderId), orderNo: String(r.orderNo), status: String(r.status), createdAtMs: r.createdAtMs == null ? null : Number(r.createdAtMs), historicalTime: r.historicalTime == null ? null : String(r.historicalTime), href: `/p/proj_hzxm2t/my-orders?tab=orders&d05OrderId=${encodeURIComponent(String(r.orderId))}&d05Source=${input.source}`, readOnly: true }));
        return { available: true as const, items, nextCursor: all.length > input.limit ? String(all[input.limit - 1].id) : null };
      });
    },
  };
}
export function createMibanD05ProblemsRouter(deps: D05Dependencies = {}) {
  const service = createMibanD05ProblemsService(deps);
  return router({
    submit: mibanProtectedProcedure.input(d05SubmitSchema).mutation(({ ctx, input }) => service.submit(ctx.user, input)),
    myList: mibanProtectedProcedure.input(d05ListSchema).query(({ ctx, input }) => service.list(ctx.user, input)),
    platformList: mibanProtectedProcedure.input(d05ListSchema).query(({ ctx, input }) => service.list(ctx.user, input, true)),
    detail: mibanProtectedProcedure.input(d05DetailSchema).query(({ ctx, input }) => service.detail(ctx.user, input)),
    platformDetail: mibanProtectedProcedure.input(d05DetailSchema).query(({ ctx, input }) => service.detail(ctx.user, input, true)),
    command: mibanProtectedProcedure.input(d05CommandSchema).mutation(({ ctx, input }) => service.command(ctx.user, input)),
    caseIndex: mibanProtectedProcedure.input(d05IndexSchema).query(({ ctx, input }) => service.caseIndex(ctx.user, input)),
  });
}
export const mibanD05ProblemsRouter = createMibanD05ProblemsRouter();

import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { MIBAN_D10_DDL } from "./miban-architecture-d10-schema";
import { d10IdSchema, d10SaveSchema, type D10ExitPlan, type D10PlanDTO, type D10SaveInput, type D10ServiceScope } from "../shared/miban-architecture-d10";

export interface D10Executor { execute(sql: string, values?: unknown[]): Promise<unknown> }
export interface D10Connection extends D10Executor {
  beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>;
  release?: () => void; end?: () => Promise<unknown>;
}
export type D10Factory = () => Promise<D10Connection | null>;
type Actor = { id: number };
const fail = (code: "FORBIDDEN" | "CONFLICT" | "BAD_REQUEST" | "PRECONDITION_FAILED", message: string): never => { throw new TRPCError({ code, message }); };
const deny = (): never => fail("FORBIDDEN", "无此商家当前服务范围权限；停止接单不会恢复完整销售权限");
const unavailable = (): never => fail("PRECONDITION_FAILED", "退出服务计划基础设施或证据不可用，请平台核对；未按未退出处理");
const parse = (v: unknown): any => typeof v === "string" ? JSON.parse(v) : v;
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
async function rows(db: D10Executor, sql: string, values: unknown[] = []): Promise<any[]> {
  try {
    const [r] = await db.execute(sql, values) as [unknown, unknown];
    if (!Array.isArray(r)) return unavailable();
    return r;
  } catch (error: any) {
    if ((error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE") unavailable();
    throw error;
  }
}
export const d10DefaultFactory: D10Factory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") return unavailable();
  const { getDbTransactionConnection } = await import("./db");
  return getDbTransactionConnection();
};
async function close(db: D10Connection) { if (db.release) db.release(); else await db.end?.(); }
export async function d10Transaction<T>(factory: D10Factory, work: (db: D10Executor) => Promise<T>): Promise<T> {
  const db = await factory(); if (!db) return unavailable();
  try { await db.beginTransaction(); const result = await work(db); await db.commit(); return result; }
  catch (error) { try { await db.rollback(); } catch { /* preserve original; no automatic command retry */ } throw error; }
  finally { await close(db); }
}
/** Migration preparation only: caller must complete authorization transaction AND release first. */
export async function ensureMibanD10Infrastructure(factory: D10Factory = d10DefaultFactory): Promise<void> {
  const db = await factory(); if (!db) return unavailable();
  try { for (const ddl of MIBAN_D10_DDL) await db.execute(ddl, []); } finally { await close(db); }
}
async function lockSupplier(db: D10Executor, supplierId: string) {
  d10IdSchema.parse(supplierId);
  const [s] = await rows(db, "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (!s || String(s.id) !== supplierId) return deny();
  return s;
}
async function lockMember(db: D10Executor, supplierId: string, actorId: number) {
  const [m] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actorId]);
  return Number(m?.active) === 1;
}
async function readPlan(db: D10Executor, supplierId: string): Promise<D10ExitPlan | null> {
  const found = await rows(db, "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE", [supplierId]);
  if (!found.length) return null;
  if (found.length !== 1) return unavailable();
  try {
    const r = found[0], p = parse(r.plan_json);
    const { status: _status, version: _version, stoppedAtMs: _stopped, updatedAtMs: _updated, updatedBy: _actor, ...input } = p;
    const checked = d10SaveSchema.parse({ ...input, requestId: "00000000-0000-4000-8000-000000000000", expectedVersion: Number(r.version) - 1 });
    if (checked.supplierId !== supplierId || p.status !== "stopped_new_orders" || p.version !== Number(r.version) || p.stoppedAtMs !== Number(r.stopped_at_ms) || p.updatedAtMs !== Number(r.updated_at_ms) || !Number.isSafeInteger(p.stoppedAtMs) || p.stoppedAtMs < 0 || !Number.isSafeInteger(p.updatedAtMs) || p.updatedAtMs < p.stoppedAtMs || !d10IdSchema.safeParse(p.updatedBy).success) return unavailable();
    return p as D10ExitPlan;
  } catch (error) { if (error instanceof TRPCError) throw error; return unavailable(); }
}
function dto(supplierId: string, active: unknown, plan: D10ExitPlan | null): D10PlanDTO {
  return { supplierId, emergencyRevoked: Number(active) !== 1, acceptsNewOrders: Number(active) === 1 && !plan, version: plan?.version ?? 0, plan,
    handoverStatus: !plan ? "not_started" : !plan.assignments.length || plan.assignments.some(a => a.responsibleUserId === null) ? "pending_assignment" : "limited_assignments_recorded" };
}
/** D01 integration hook: SAME checkout executor, after current series/supplier locks; no actor trust, no DDL or connection. */
export async function assertMibanD10NewOrdersInTransaction(db: D10Executor, supplierId: string): Promise<void> {
  const supplier = await lockSupplier(db, supplierId);
  if (Number(supplier.active) !== 1 || await readPlan(db, supplierId)) fail("PRECONDITION_FAILED", "该商家已停止接新单或被紧急停用，仅保留明确授权的旧单服务");
}
/** Broad catalog/inventory/supplier workspaces must not become service delegation shortcuts. */
export async function assertMibanD10FullSupplierAccessInTransaction(db: D10Executor, supplierId: string): Promise<void> {
  const supplier = await lockSupplier(db, supplierId);
  if (Number(supplier.active) !== 1 || await readPlan(db, supplierId)) deny();
}
/** Current role + supplier + membership + plan + explicit immutable order scope are locked on this executor.
 * No inference from current series, no snapshot changes, no new sales, no delegated platform financial signature. */
export async function authorizeMibanD10ServiceInTransaction(db: D10Executor, actor: Actor, supplierId: string, scope: D10ServiceScope, orderId?: string, now = Date.now()): Promise<{ stopped: boolean; responsibleKind: string | null }> {
  if (!["fulfillment", "aftersale", "settlement"].includes(scope) || !Number.isSafeInteger(now) || now < 0) return deny();
  const current = await readCurrentMibanActor(db, actor);
  const supplier = await lockSupplier(db, supplierId);
  if (Number(supplier.active) !== 1) return deny(); // Emergency switch always wins, including prior UUID responses.
  const member = await lockMember(db, supplierId, current.id);
  if (current.role !== "super_admin" && !member) return deny();
  const plan = await readPlan(db, supplierId);
  if (!plan) return { stopped: false, responsibleKind: null };
  // A supplier-wide preliminary check grants no per-order data. Every resource call MUST supply orderId.
  if (orderId === undefined) {
    if (!plan.assignments.some(a => a.responsibleUserId === String(current.id) && a.scopes.includes(scope) && a.expiresAtMs > now && (a.responsibleKind === "supplier_member" ? member : current.role === "super_admin" && scope !== "settlement"))) return deny();
    return { stopped: true, responsibleKind: null };
  }
  d10IdSchema.parse(orderId);
  const assignment = plan.assignments.find(a => a.orderId === orderId && a.responsibleUserId === String(current.id) && a.scopes.includes(scope) && a.expiresAtMs > now);
  if (!assignment || (assignment.responsibleKind === "supplier_member" ? !member : current.role !== "super_admin" || scope === "settlement")) return deny();
  const [order] = await rows(db, "SELECT CAST(id AS CHAR) AS id,UNIX_TIMESTAMP(createdAt)*1000 AS createdAtMs FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [orderId]);
  const ss = await rows(db, "SELECT CAST(order_id AS CHAR) AS orderId,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [orderId]);
  if (!order || String(order.id) !== orderId || !Number.isSafeInteger(Number(order.createdAtMs)) || order.createdAtMs == null || Number(order.createdAtMs) > plan.stoppedAtMs || ss.length !== 1 || String(ss[0].supplierId) !== supplierId || String(ss[0].orderId) !== orderId) return deny();
  return { stopped: true, responsibleKind: assignment.responsibleKind };
}
/** Bounded filter for existing protected lists. Never swallows SQL/unavailable errors as an empty list. */
export async function filterMibanD10ServiceOrdersInTransaction<T>(db: D10Executor, actor: Actor, supplierId: string, scope: D10ServiceScope, items: T[], orderId: (item: T) => string): Promise<T[]> {
  const preliminary = await authorizeMibanD10ServiceInTransaction(db, actor, supplierId, scope);
  if (!preliminary.stopped) return items;
  const allowed: T[] = [];
  for (const item of items) {
    try { await authorizeMibanD10ServiceInTransaction(db, actor, supplierId, scope, orderId(item)); allowed.push(item); }
    catch (error) { if (!(error instanceof TRPCError) || error.code !== "FORBIDDEN") throw error; }
  }
  return allowed;
}
/** Workspace union only. Commands continue checking exact service capability. */
export async function filterMibanD10AnyServiceOrdersInTransaction<T>(db: D10Executor, actor: Actor, supplierId: string, items: T[], orderId: (item: T) => string): Promise<T[]> {
  const current = await readCurrentMibanActor(db, actor);
  const supplier = await lockSupplier(db, supplierId);
  if (Number(supplier.active) !== 1 || !await lockMember(db, supplierId, current.id)) return deny();
  const plan = await readPlan(db, supplierId);
  if (!plan) return items;
  const allowed: T[] = [];
  for (const item of items) {
    for (const scope of ["fulfillment", "aftersale", "settlement"] as const) {
      try { await authorizeMibanD10ServiceInTransaction(db, actor, supplierId, scope, orderId(item)); allowed.push(item); break; }
      catch (error) { if (!(error instanceof TRPCError) || error.code !== "FORBIDDEN") throw error; }
    }
  }
  return allowed;
}
export function createMibanD10Service(deps: { connection?: D10Factory; prepare?: () => Promise<void>; now?: () => number } = {}) {
  const factory = deps.connection ?? d10DefaultFactory, now = deps.now ?? Date.now;
  const tx = <T>(work: (db: D10Executor) => Promise<T>) => d10Transaction(factory, work);
  async function admin(db: D10Executor, actor: Actor) { const current = await readCurrentMibanActor(db, actor); if (current.role !== "super_admin") deny(); return current; }
  return {
    async myStatus(actor: Actor, supplierId: string) {
      return tx(async db => {
        const current = await readCurrentMibanActor(db, actor);
        const supplier = await lockSupplier(db, supplierId);
        if (Number(supplier.active) !== 1) return deny();
        const member = await lockMember(db, supplierId, current.id);
        if (current.role !== "super_admin" && !member) return deny();
        const plan = await readPlan(db, supplierId);
        const assignments = plan?.assignments.filter(a => member && a.responsibleKind === "supplier_member" && a.responsibleUserId === String(actor.id) && a.expiresAtMs > now()) ?? [];
        return { actorId: String(actor.id), supplierId, stopped: !!plan, stoppedAtMs: plan?.stoppedAtMs ?? null, version: plan?.version ?? 0, assignments };
      });
    },
    async detail(actor: Actor, supplierId: string): Promise<D10PlanDTO> {
      return tx(async db => {
        await admin(db, actor); const supplier = await lockSupplier(db, supplierId);
        return dto(supplierId, supplier.active, await readPlan(db, supplierId));
      });
    },
    async result(actor: Actor, supplierId: string, requestId: string): Promise<{ status: "recorded" | "unknown"; response: D10PlanDTO | null }> {
      d10SaveSchema.shape.requestId.parse(requestId);
      return tx(async db => {
        await admin(db, actor); await lockSupplier(db, supplierId);
        const [event] = await rows(db, "SELECT response_json FROM miban_d10_exit_events WHERE actor_id=? AND request_id=? AND supplier_id=? FOR SHARE", [actor.id, requestId, supplierId]);
        return event ? { status: "recorded", response: parse(event.response_json) as D10PlanDTO } : { status: "unknown", response: null };
      });
    },
    async save(actor: Actor, raw: D10SaveInput): Promise<D10PlanDTO> {
      const input = d10SaveSchema.parse(raw);
      // Preflight closes/releases BEFORE DDL. A revoked actor cannot create infrastructure.
      await tx(async db => { await admin(db, actor); await lockSupplier(db, input.supplierId); });
      await (deps.prepare ?? (() => ensureMibanD10Infrastructure(factory)))();
      return tx(async db => {
        await admin(db, actor);
        // All current-user locks precede supplier locks, matching service execution.
        // Never hold supplier while waiting on an assignee already waiting for it.
        const assigneeIds = Array.from(new Set(input.assignments.flatMap(a => a.responsibleUserId ? [a.responsibleUserId] : []))).sort((a,b) => a.length - b.length || a.localeCompare(b));
        const users = new Map<string, any>();
        for (const id of assigneeIds) { const [u] = await rows(db, "SELECT CAST(id AS CHAR) AS id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [id]); if (!u) fail("BAD_REQUEST", "接手账户不存在"); users.set(id, u); }
        const supplier = await lockSupplier(db, input.supplierId);
        const before = await readPlan(db, input.supplierId);
        const [replay] = await rows(db, "SELECT input_hash,response_json FROM miban_d10_exit_events WHERE actor_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
        if (replay) {
          if (replay.input_hash !== digest(input)) fail("CONFLICT", "同一请求编号已用于不同输入；请保留原编号核对结果");
          // Caller is still a CURRENT admin with the SAME supplier lock before any replay.
          return parse(replay.response_json) as D10PlanDTO;
        }
        if ((before?.version ?? 0) !== input.expectedVersion) fail("CONFLICT", "退出计划已更新，请保留输入并重新核对版本");
        const savedAt = now(); if (!Number.isSafeInteger(savedAt) || savedAt < 0) return unavailable();
        const stoppedAtMs = before?.stoppedAtMs ?? savedAt;
        // Membership/role is checked again by each later scoped service command.
        for (const a of input.assignments) {
          if (a.expiresAtMs <= savedAt) fail("BAD_REQUEST", "旧单委托必须指定未来受限期限");
          if (a.responsibleUserId) {
            const u = users.get(a.responsibleUserId);
            if (a.responsibleKind === "platform_coordinator") { if (u.role !== "super_admin") fail("BAD_REQUEST", "平台协调人须为当前平台管理员"); }
            else {
              const [member] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [input.supplierId, a.responsibleUserId]);
              if (Number(member?.active) !== 1) fail("BAD_REQUEST", "旧单商家负责人必须为当前活动成员");
            }
          }
        }
        for (const a of [...input.assignments].sort((a,b) => a.orderId.length - b.orderId.length || a.orderId.localeCompare(b.orderId))) {
          const [order] = await rows(db, "SELECT CAST(id AS CHAR) AS id,UNIX_TIMESTAMP(createdAt)*1000 AS createdAtMs FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [a.orderId]);
          const scopes = await rows(db, "SELECT CAST(order_id AS CHAR) AS orderId,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE", [a.orderId]);
          if (!order || order.createdAtMs == null || !Number.isSafeInteger(Number(order.createdAtMs)) || Number(order.createdAtMs) > stoppedAtMs || scopes.length !== 1 || String(scopes[0].supplierId) !== input.supplierId || String(scopes[0].orderId) !== a.orderId) fail("BAD_REQUEST", "只可委托停止接单前已有明确归属的旧单，不认领未知卖家");
        }
        const { requestId: _requestId, expectedVersion: _expectedVersion, ...body } = input;
        const after: D10ExitPlan = { ...body, status: "stopped_new_orders", version: (before?.version ?? 0) + 1, stoppedAtMs, updatedAtMs: savedAt, updatedBy: String(actor.id) };
        const response = dto(input.supplierId, supplier.active, after);
        await db.execute("INSERT INTO miban_d10_exit_plans (supplier_id,version,plan_json,stopped_at_ms,updated_at_ms) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE version=VALUES(version),plan_json=VALUES(plan_json),updated_at_ms=VALUES(updated_at_ms)", [input.supplierId, after.version, JSON.stringify(after), stoppedAtMs, savedAt]);
        await db.execute("INSERT INTO miban_d10_exit_events (actor_id,request_id,supplier_id,version,input_hash,before_json,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?)", [actor.id, input.requestId, input.supplierId, after.version, digest(input), JSON.stringify(before), JSON.stringify(response), savedAt]);
        return response;
      });
    },
  };
}

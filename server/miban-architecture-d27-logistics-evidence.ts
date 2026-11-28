import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { D27_LOGISTICS_EVIDENCE_DDL } from "../drizzle/miban-architecture-d27-logistics-schema";
import { d27EvidenceSchema, d27ReviewSchema, d27ScopeSchema, evaluateD27LaunchEvidence,
  type D27Event, type D27Evidence, type D27EvidenceReceipt, type D27Review, type D27Scope } from "../shared/miban-architecture-d27-logistics";
export interface D27SqlExecutor { execute(sql: string, values?: unknown[]): Promise<unknown> }
export interface D27Connection extends D27SqlExecutor {
  beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>;
  release?: () => unknown; end?: () => Promise<unknown>;
}
export interface D27Dependencies { connection?: () => Promise<D27Connection | null>; now?: () => number }
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const scopeKey = (v: D27Scope) => hash(JSON.stringify({ deploymentRef: v.deploymentRef, accountRef: v.accountRef, carrierCode: v.carrierCode }));
const projection = "request_id,subject_id,scope_key,action,actor_id,input_hash,input_json,response_json,created_at";
const defaultConnection = async (): Promise<D27Connection | null> => {
  if (process.env.NETWORK_FAIL_CLOSED) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "D27隔离环境禁止连接业务数据库" });
  const { getDbTransactionConnection } = await import("./db");
  return getDbTransactionConnection() as Promise<D27Connection | null>;
};
async function close(db: D27Connection) {
  if (db.release) await db.release(); else if (db.end) await db.end(); else throw new Error("Missing release");
}
function lifecycle(db: D27Connection) {
  if (![db.beginTransaction, db.commit, db.rollback, db.release ?? db.end].every(f => typeof f === "function")) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "证据连接缺少可靠事务生命周期" });
}
async function authorize(db: D27SqlExecutor, actor: { id: number }) {
  if ((await readCurrentMibanActor(db, actor)).role !== "super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "仅当前本人系统管理员可核对物流上线证据" });
}
async function rows(db: D27SqlExecutor, sql: string, values: unknown[] = []): Promise<Record<string, unknown>[]> {
  const value = (await db.execute(sql, values) as [unknown, unknown])[0];
  if (!Array.isArray(value)) throw new Error("Unreadable evidence source"); return value;
}
const json = (v: unknown): unknown => typeof v === "string" ? JSON.parse(v) : v;
function event(row: Record<string, unknown>): D27Event {
  const input = row.action === "register" ? d27EvidenceSchema.parse(json(row.input_json)) : d27ReviewSchema.parse(json(row.input_json));
  if (!Number.isSafeInteger(Number(row.created_at)) || Number(row.created_at) < 0 ||
      !/^[1-9]\d{0,19}$/.test(String(row.actor_id)) || !["register", "review"].includes(String(row.action)) ||
      row.input_hash !== hash(JSON.stringify(input)) || row.request_id !== input.requestId ||
      row.subject_id !== (row.action === "register" ? input.requestId : (input as D27Review).subjectId)) throw new Error("Invalid persisted evidence");
  return { requestId: input.requestId, subjectId: String(row.subject_id), actorId: String(row.actor_id), action: row.action as D27Event["action"], inputHash: String(row.input_hash), input, createdAt: Number(row.created_at) };
}
function replay(row: Record<string, unknown>, actor: { id: number }, input: D27Evidence | D27Review, action: D27Event["action"]): D27EvidenceReceipt {
  const original = event(row);
  if (original.actorId !== String(actor.id) || original.action !== action || original.inputHash !== hash(JSON.stringify(input))) throw new TRPCError({ code: "CONFLICT", message: "请求编号已使用，请按原请求核对；不可改变参数重放" });
  const receipt = json(row.response_json) as D27EvidenceReceipt;
  if (!receipt || receipt.requestId !== original.requestId || receipt.subjectId !== original.subjectId || receipt.action !== original.action || receipt.recordedAt !== original.createdAt) throw new Error("Invalid original receipt");
  return { requestId: receipt.requestId, subjectId: receipt.subjectId, action: receipt.action, recordedAt: receipt.recordedAt };
}
export function createD27LogisticsEvidenceService(deps: D27Dependencies = {}) {
  const connection = deps.connection ?? defaultConnection;
  const now = () => { const t = (deps.now ?? Date.now)(); if (!Number.isSafeInteger(t) || t < 0) throw new Error("Invalid epoch"); return t; };
  async function transaction<T>(actor: { id: number }, work: (db: D27Connection) => Promise<T>): Promise<T> {
    const db = await connection(); if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "物流证据数据库未就绪" });
    try {
      lifecycle(db); await db.beginTransaction(); await authorize(db, actor);
      const result = await work(db); await db.commit(); return result;
    } catch (error) {
      try { await db.rollback(); } catch { /* Never retry or return successful receipt. */ }
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "物流证据结果未确认，请用原请求编号只读核对，不自动重做" });
    } finally { try { await close(db); } catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "连接释放未确认，证据结果需原编号核对" }); } }
  }
  async function persist(db: D27SqlExecutor, actor: { id: number }, input: D27Evidence | D27Review, action: D27Event["action"], subjectId: string, key: string) {
    const receipt: D27EvidenceReceipt = { requestId: input.requestId, subjectId, action, recordedAt: now() };
    await db.execute("INSERT INTO miban_d27_logistics_evidence_events (request_id,subject_id,scope_key,action,actor_id,input_hash,input_json,response_json,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      [input.requestId, subjectId, key, action, String(actor.id), hash(JSON.stringify(input)), JSON.stringify(input), JSON.stringify(receipt), receipt.recordedAt]);
    return receipt;
  }
  return {
    // Explicit deployment/preflight only. Neither read nor business mutation calls this.
    async prepareInfrastructure(actor: { id: number }) {
      const preflight = await connection(); if (!preflight) throw new Error("No preflight connection");
      try { lifecycle(preflight); await preflight.beginTransaction(); await authorize(preflight, actor); await preflight.rollback(); }
      catch (error) { try { await preflight.rollback(); } catch {} throw error; }
      finally { await close(preflight); }
      const ddl = await connection(); if (!ddl) throw new Error("No DDL connection");
      try { lifecycle(ddl); await ddl.execute(D27_LOGISTICS_EVIDENCE_DDL); } finally { await close(ddl); }
    },
    async register(actor: { id: number }, raw: unknown) {
      const input = d27EvidenceSchema.parse(raw);
      return transaction(actor, async db => {
        // Current actor row is locked before reading any original receipt.
        const [old] = await rows(db, `SELECT ${projection} FROM miban_d27_logistics_evidence_events WHERE request_id=? LIMIT 1 FOR UPDATE`, [input.requestId]);
        if (old) return replay(old, actor, input, "register");
        if (input.observedAt > now() || input.validUntil <= now()) throw new TRPCError({ code: "BAD_REQUEST", message: "不能登记未来或已过期的核验结论" });
        return persist(db, actor, input, "register", input.requestId, scopeKey(input));
      });
    },
    async review(actor: { id: number }, raw: unknown) {
      const input = d27ReviewSchema.parse(raw);
      return transaction(actor, async db => {
        const [old] = await rows(db, `SELECT ${projection} FROM miban_d27_logistics_evidence_events WHERE request_id=? LIMIT 1 FOR UPDATE`, [input.requestId]);
        if (old) return replay(old, actor, input, "review");
        const [subject] = await rows(db, `SELECT ${projection} FROM miban_d27_logistics_evidence_events WHERE request_id=? AND action='register' LIMIT 1 FOR UPDATE`, [input.subjectId]);
        if (!subject) throw new TRPCError({ code: "NOT_FOUND", message: "原证据不存在" });
        const original = event(subject), evidence = original.input as D27Evidence;
        if (original.actorId === String(actor.id)) throw new TRPCError({ code: "FORBIDDEN", message: "登记与复核必须不同本人" });
        if (input.decision === "approved" && (evidence.observedAt > now() || evidence.validUntil <= now())) throw new TRPCError({ code: "BAD_REQUEST", message: "证据已过期或时间不可确认" });
        const [reviewed] = await rows(db, `SELECT ${projection} FROM miban_d27_logistics_evidence_events WHERE subject_id=? AND action='review' LIMIT 1`, [input.subjectId]);
        if (reviewed) throw new TRPCError({ code: "CONFLICT", message: "原证据已复核，不可覆盖；更正须另登记新证据" });
        return persist(db, actor, input, "review", input.subjectId, scopeKey(evidence));
      });
    },
    async status(actor: { id: number }, raw: unknown) {
      const scope = d27ScopeSchema.parse(raw);
      return transaction(actor, async db => {
        const source = await rows(db, `SELECT ${projection} FROM miban_d27_logistics_evidence_events WHERE scope_key=? ORDER BY created_at DESC,request_id LIMIT 501 FOR SHARE`, [scopeKey(scope)]);
        if (source.length > 500) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "本部署证据超过500项，请拆分部署核验版本，不截断结论" });
        for (const r of source) if (r.scope_key !== scopeKey(scope)) throw new Error("Scope mismatch");
        return evaluateD27LaunchEvidence(scope, source.map(event), now());
      });
    },
    async requestResult(actor: { id: number }, requestId: string) {
      d27ReviewSchema.shape.requestId.parse(requestId);
      return transaction(actor, async db => {
        const [source] = await rows(db, `SELECT ${projection} FROM miban_d27_logistics_evidence_events WHERE request_id=? LIMIT 1 FOR SHARE`, [requestId]);
        if (!source) return { state: "unknown" as const, receipt: null };
        const original = event(source);
        if (original.actorId !== String(actor.id)) throw new TRPCError({ code: "NOT_FOUND", message: "原请求不存在或不属于本人" });
        return { state: "recorded" as const, receipt: replay(source, actor, original.input, original.action) };
      });
    },
  };
}

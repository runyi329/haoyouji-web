import { assertD11CapabilityInTransaction } from "./miban-architecture-d11-capabilities";
import { authorizeMibanD10ServiceInTransaction, assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { readMibanD24StatementInTransaction } from "./miban-settlement-statements";
import { registerMibanD24ExternalPaymentInTransaction, type SettlementActor, type SettlementConnectionFactory, type SettlementSqlExecutor } from "./miban-settlement";
import { d24ScopeSchema, d24RequestStatusSchema, d24RegisterSchema, d24CommandSchema, d24AssertScope, D24_LABEL, type D24Proof, type D24Command } from "../shared/miban-architecture-d24";
import { MIBAN_D24_DDL } from "./miban-architecture-d24-schema";
const stop = (message: string, code: "PRECONDITION_FAILED" | "FORBIDDEN" | "CONFLICT" | "BAD_REQUEST" = "PRECONDITION_FAILED"): never => { throw new TRPCError({ code, message }); };
const parse = <T>(v: any): T => typeof v === "string" ? JSON.parse(v) : v;
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v, (_k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x)).digest("hex");
async function rows(db: SettlementSqlExecutor, sql: string, p: any[] = []): Promise<any[]> { const [r] = await db.execute(sql, p); if (!Array.isArray(r)) stop("凭证读取异常，不能当作空记录"); return r; }
const defaultFactory: SettlementConnectionFactory = async () => { if (process.env.NETWORK_FAIL_CLOSED === "1") stop("当前环境外付操作已阻断"); const { getDbTransactionConnection } = await import("./db"); return getDbTransactionConnection(); };
export interface D24Dependencies { connection?: SettlementConnectionFactory; now?: () => number }
export function createMibanArchitectureD24Service(deps: D24Dependencies = {}) {
  const factory = deps.connection ?? defaultFactory, now = deps.now ?? Date.now;
  async function transaction<T>(work: (db: SettlementSqlExecutor) => Promise<T>, readonly = false): Promise<T> {
    const db = await factory(); if (!db) return stop("凭证数据库不可用");
    let committing = false;
    try {
      await db.beginTransaction();
      try { const out = await work(db); if (readonly) await db.rollback(); else { committing = true; await db.commit(); } return out; }
      catch (e: any) { try { await db.rollback(); } catch { stop("回滚结果不确定，保留原请求编号，只读核对；不得自动重投"); } if (committing) stop("提交结果不确定，保留原请求编号，只读核对；不得自动重投"); if ((e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE") stop("凭证或来源基础设施缺失，已安全停止"); throw e; }
    } finally { if (db.release) db.release(); else await db.end?.(); }
  }
  async function authorize(db: SettlementSqlExecutor, actor: SettlementActor, supplierId: number, administrator: boolean) {
    const current = await readCurrentMibanActor(db, actor);
    if (administrator && current.role !== "super_admin") stop("当前本人无平台外付权限", "FORBIDDEN");
    const [supplier] = await rows(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
    if (Number(supplier?.active) !== 1) stop("商家当前不可操作", "FORBIDDEN");
    if (!administrator) { await authorizeMibanD10ServiceInTransaction(db, actor, String(supplierId), "settlement"); await assertD11CapabilityInTransaction(db, actor, String(supplierId), "financeConfirm"); const [member] = await rows(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actor.id]); if (Number(member?.active) !== 1) stop("当前商家成员权限失效", "FORBIDDEN"); }
  }
  async function ensure(actor: SettlementActor, scope: { supplierId: number; statementId: string }, administrator: boolean) {
    // The preflight has released/rolled back before any DDL; the business transaction reauthorizes.
    await transaction(async db => { await authorize(db, actor, scope.supplierId, administrator); await statement(db, actor, scope, administrator); }, true);
    const db = await factory(); if (!db) return stop("凭证基础设施不可用");
    try { for (const ddl of MIBAN_D24_DDL) await db.execute(ddl, []); }
    finally { if (db.release) db.release(); else await db.end?.(); }
  }
  async function statement(db: SettlementSqlExecutor, actor: SettlementActor, input: { supplierId: number; statementId: string }, administrator: boolean) {
    return readMibanD24StatementInTransaction(db, actor, { supplierId: input.supplierId, id: input.statementId }, administrator);
  }
  async function replay(db: SettlementSqlExecutor, actor: SettlementActor, requestId: string, body: unknown): Promise<D24Proof | null> {
    const [e] = await rows(db, "SELECT * FROM miban_d24_external_events WHERE event_key=? FOR UPDATE", [`d24:${actor.id}:${requestId}`]);
    if (!e) return null; if (e.input_hash !== hash(body)) stop("同一UUID不能用于不同凭证内容", "CONFLICT"); return parse<D24Proof>(e.response_json);
  }
  async function event(db: SettlementSqlExecutor, actor: SettlementActor, requestId: string, action: string, body: unknown, p: D24Proof) {
    await db.execute("INSERT INTO miban_d24_external_events (event_key,proof_id,actor_id,action,input_hash,input_json,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?)", [`d24:${actor.id}:${requestId}`, p.id, actor.id, action, hash(body), JSON.stringify(body), JSON.stringify(p), now()]);
  }
  async function proof(db: SettlementSqlExecutor, scope: { supplierId: number; statementId: string; proofId: string }): Promise<D24Proof> {
    const [r] = await rows(db, "SELECT * FROM miban_d24_external_proofs WHERE id=? AND supplier_id=? AND statement_id=? FOR UPDATE", [scope.proofId, scope.supplierId, scope.statementId]);
    if (!r) return stop("无此凭证作用域权限", "FORBIDDEN"); const p = parse<D24Proof>(r.proof_json);
    if (p.id !== r.id || p.supplierId !== scope.supplierId || p.statementId !== scope.statementId || p.version !== Number(r.version)) stop("凭证存储摘要不一致"); return p;
  }
  async function save(db: SettlementSqlExecutor, p: D24Proof, version: number) {
    const [r] = await db.execute("UPDATE miban_d24_external_proofs SET version=?,proof_json=? WHERE id=? AND version=?", [p.version, JSON.stringify(p), p.id, version]);
    if (Number(r.affectedRows) !== 1) stop("凭证版本变化，请刷新保留输入", "CONFLICT");
  }
  async function register(actor: SettlementActor, raw: unknown) {
    const input = d24RegisterSchema.parse(raw); if (input.paidAtMs > now()) stop("外付资料时间不得在未来", "BAD_REQUEST");
    await ensure(actor, input, true);
    return transaction(async db => {
      await authorize(db, actor, input.supplierId, true);
      const s = await statement(db, actor, input, true);
      const body = { action: "register", ...input }, previous = await replay(db, actor, input.requestId, body);
      if (previous) return previous; // Current actor/member/resource authorization always precedes replay.
      try { d24AssertScope(input, s); } catch (e) { stop((e as Error).message, "CONFLICT"); }
      const p: D24Proof = { id: randomUUID(), supplierId: input.supplierId, statementId: input.statementId, version: 1, input, recordedBy: actor.id, recordedAtMs: now(), reviewedBy: null, reviewedAtMs: null, merchantBy: null, merchantAtMs: null, appliedBy: null, appliedAtMs: null, label: D24_LABEL };
      // Same reference may cover many orders. No uniqueness constraint on free-text evidence references.
      await db.execute("INSERT INTO miban_d24_external_proofs (id,supplier_id,statement_id,version,proof_json,created_at_ms) VALUES (?,?,?,1,?,?)", [p.id, p.supplierId, p.statementId, JSON.stringify(p), p.recordedAtMs]);
      await event(db, actor, input.requestId, "register", body, p); return p;
    });
  }
  async function command(actor: SettlementActor, raw: unknown, action: "review" | "merchant" | "apply") {
    const input: D24Command = d24CommandSchema.parse(raw), administrator = action !== "merchant";
    await ensure(actor, input, administrator);
    return transaction(async db => {
      await authorize(db, actor, input.supplierId, administrator);
      // Real financial/source/order locks, then statement/proof/event locks; never a second executor.
      const s = await statement(db, actor, input, administrator), p = await proof(db, input);
      const body = { action, ...input }, previous = await replay(db, actor, input.requestId, body); if (previous) return previous;
      if (p.version !== input.expectedVersion) stop("凭证版本变化，请刷新保留输入", "CONFLICT");
      try { d24AssertScope(p.input, s); } catch (e) { stop((e as Error).message, "CONFLICT"); }
      if (p.appliedAtMs != null) stop("凭证已逐单登记，不可再次执行", "CONFLICT");
      if (action === "review") {
        if (p.recordedBy === actor.id || p.reviewedBy != null) stop("须由登记人以外另一位平台本人独立复核", "FORBIDDEN");
        p.reviewedBy = actor.id; p.reviewedAtMs = now();
      } else if (action === "merchant") {
        if (p.reviewedBy == null || p.recordedBy === actor.id || p.reviewedBy === actor.id || p.merchantBy != null) stop("须独立复核完成后由不同商家本人确认收到资料", "FORBIDDEN");
        p.merchantBy = actor.id; p.merchantAtMs = now();
      } else {
        if (p.reviewedBy == null || p.merchantBy == null || p.recordedBy === p.reviewedBy || p.recordedBy === p.merchantBy || p.reviewedBy === p.merchantBy) return stop("登记、独立复核和商家收到资料三方必须不同本人", "FORBIDDEN");
        // The existing core keeps all original amount/status/aftersale guards; no wallet/payment call.
        for (const allocation of [...p.input.allocations].sort((a, b) => BigInt(a.orderId) < BigInt(b.orderId) ? -1 : 1)) {
          const line = s.lines.find(l => l.orderId === allocation.orderId)!;
          const [ledger] = await rows(db, "SELECT id,version FROM miban_settlement_ledgers WHERE id=? FOR UPDATE", [line.ledgerId]);
          if (!ledger) stop("原结算账本缺失");
          await registerMibanD24ExternalPaymentInTransaction(db, actor, {
            id: line.ledgerId, expectedVersion: Number(ledger.version),
            requestId: input.requestId, evidenceReference: p.input.evidenceReference, note: p.input.note,
            paidAt: new Date(p.input.paidAtMs).toISOString(), assets: allocation.assets,
          }, { proofId: p.id, statementId: p.statementId, revision: p.input.expectedRevision, statementVersion: p.input.expectedVersion, contentHash: p.input.expectedContentHash, recordedBy: p.recordedBy, reviewedBy: p.reviewedBy, merchantBy: p.merchantBy }, now());
        }
        p.appliedBy = actor.id; p.appliedAtMs = now();
      }
      const oldVersion = p.version; p.version++; await save(db, p, oldVersion); await event(db, actor, input.requestId, action, body, p); return p;
    });
  }
  async function list(actor: SettlementActor, raw: unknown, administrator: boolean) {
    const input = d24ScopeSchema.parse(raw);
    return transaction(async db => {
      await authorize(db, actor, input.supplierId, administrator); const s = await statement(db, actor, input, administrator);
      const result = await rows(db, "SELECT * FROM miban_d24_external_proofs WHERE supplier_id=? AND statement_id=? ORDER BY created_at_ms,id LIMIT 101", [input.supplierId, input.statementId]);
      if (result.length > 100) stop("本周期凭证超过100张，请平台缩小凭证归档范围；不会截断");
      return { items: result.map(r => parse<D24Proof>(r.proof_json)), sourceCurrent: s.sourceCurrent, label: D24_LABEL };
    });
  }
  async function requestStatus(actor: SettlementActor, raw: unknown, administrator: boolean) {
    const input = d24RequestStatusSchema.parse(raw);
    return transaction(async db => {
      await authorize(db, actor, input.supplierId, administrator); await statement(db, actor, input, administrator);
      const [e] = await rows(db, "SELECT * FROM miban_d24_external_events WHERE event_key=?", [`d24:${actor.id}:${input.requestId}`]);
      if (!e) return { status: "not_found" as const, receipt: null, label: "原号未找到回执，不代表确定失败；请平台核对，不自动重投" };
      const receipt = parse<D24Proof>(e.response_json);
      if (receipt.supplierId !== input.supplierId || receipt.statementId !== input.statementId) stop("原请求不在当前作用域", "FORBIDDEN");
      return { status: "recorded" as const, receipt, label: "已找到原回执；仅存证，不证明到账" };
    });
  }
  async function prepare(actor: SettlementActor, raw: unknown) {
    const input = d24ScopeSchema.parse(raw);
    // Verify resource ownership before DDL too; not just ctx role or arbitrary tenantId.
    await transaction(async db => { await authorize(db, actor, input.supplierId, true); await statement(db, actor, input, true); });
    await ensure(actor, input, true);
    return { ready: true, label: "仅准备空凭证表，无外付记录、无付款或到账状态" };
  }
  return { adminPrepare: prepare, adminRequestStatus: (a: SettlementActor, r: unknown) => requestStatus(a, r, true), myRequestStatus: (a: SettlementActor, r: unknown) => requestStatus(a, r, false), adminRegister: register, adminReview: (a: SettlementActor, r: unknown) => command(a, r, "review"), myConfirmMaterials: (a: SettlementActor, r: unknown) => command(a, r, "merchant"), adminApply: (a: SettlementActor, r: unknown) => command(a, r, "apply"), adminList: (a: SettlementActor, r: unknown) => list(a, r, true), myList: (a: SettlementActor, r: unknown) => list(a, r, false) };
}
export function createMibanArchitectureD24Router(deps: D24Dependencies = {}) {
  const s = createMibanArchitectureD24Service(deps);
  return router({
    adminPrepare: mibanProtectedProcedure.input(d24ScopeSchema).mutation(({ ctx, input }) => s.adminPrepare(ctx.user, input)),
    adminRequestStatus: mibanProtectedProcedure.input(d24RequestStatusSchema).query(({ ctx, input }) => s.adminRequestStatus(ctx.user, input)),
    myRequestStatus: mibanProtectedProcedure.input(d24RequestStatusSchema).query(({ ctx, input }) => s.myRequestStatus(ctx.user, input)),
    adminRegister: mibanProtectedProcedure.input(d24RegisterSchema).mutation(({ ctx, input }) => s.adminRegister(ctx.user, input)),
    adminReview: mibanProtectedProcedure.input(d24CommandSchema).mutation(({ ctx, input }) => s.adminReview(ctx.user, input)),
    myConfirmMaterials: mibanProtectedProcedure.input(d24CommandSchema).mutation(({ ctx, input }) => s.myConfirmMaterials(ctx.user, input)),
    adminApply: mibanProtectedProcedure.input(d24CommandSchema).mutation(({ ctx, input }) => s.adminApply(ctx.user, input)),
    adminList: mibanProtectedProcedure.input(d24ScopeSchema).query(({ ctx, input }) => s.adminList(ctx.user, input)),
    myList: mibanProtectedProcedure.input(d24ScopeSchema).query(({ ctx, input }) => s.myList(ctx.user, input)),
  });
}
export const mibanArchitectureD24Router = createMibanArchitectureD24Router();
export function createMibanArchitectureD24FeatureRoot() { return router({ mibanArchitectureD24: mibanArchitectureD24Router }); }
export type MibanArchitectureD24FeatureRoot = ReturnType<typeof createMibanArchitectureD24FeatureRoot>;

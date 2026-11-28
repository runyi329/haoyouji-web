import { createHash, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { d22Id, d22Units, d22Text, d22MaxId, d22AccountInput, d22ObserveInput, d22SummaryInput, d22CaseInput, d22ReviewInput, d22Csv, type D22Observation, type D22Entry, type D22Balance, type D22Payment, type D22Refund, type D22Case, type D22SummaryInput } from "../shared/miban-architecture-d22";
import { reconcileD22Observations } from "./miban-architecture-d22-engine";

export interface D22Executor { execute(sql: string, values?: unknown[]): Promise<any> }
export interface D22Connection extends D22Executor { beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?(): void; end?(): Promise<unknown> }
export type D22Factory = () => Promise<D22Connection | null>;
type Actor = { id: number; role?: string };
const bad = (message: string): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); };
const conflict = (): never => { throw new TRPCError({ code: "CONFLICT", message: "D22请求或观察版本冲突；请按原UUID核对，不自动重试" }); };
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const json = <T>(v: unknown): T => typeof v === "string" ? JSON.parse(v) : v as T;
const exactId = (v: unknown) => d22Id.parse(v);
const missing = (e: any) => (e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE";
const defaultFactory: D22Factory = async () => {
  if (process.env.NETWORK_FAIL_CLOSED === "1") bad("D22预览/隔离环境禁止访问业务数据库");
  return (await import("./db")).getDbTransactionConnection();
};
async function rows(db: D22Executor, sql: string, values: unknown[] = []): Promise<any[]> {
  const result = await db.execute(sql, values);
  if (!Array.isArray(result) || !Array.isArray(result[0])) bad("D22 SQL来源返回异常，未显示假零");
  return result[0];
}
/** Borrowed physical executor; no SQL capabilities other than single side-effect-free SELECT. */
export function d22ReadOnlyExecutor(connection: D22Executor): D22Executor {
  return { async execute(sql, values = []) {
    if (!/^SELECT\s/i.test(sql.trim()) || /;|\/\*|--|#|:=|\b(?:INTO|OUTFILE|DUMPFILE|GET_LOCK|RELEASE_LOCK|SLEEP|BENCHMARK|LOAD_FILE|FOR\s+UPDATE)\b/i.test(sql)) bad("D22只读来源禁止副作用SQL");
    return connection.execute(sql, values);
  } };
}
async function authorize(db: D22Executor, actor: Actor, accountId: string): Promise<any> {
  const current = await readCurrentMibanActor(db, actor);
  if (current.role !== "super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "仅当前本人平台管理员可核对账户，不向商家暴露买家全部钱包" });
  const [account] = await rows(db, "SELECT CAST(id AS CHAR) AS id,CAST(balance AS CHAR) AS usdt_base,CAST(cny_balance AS CHAR) AS cny_base FROM users WHERE id=? LIMIT 1 FOR SHARE", [accountId]);
  if (!account || exactId(account.id) !== accountId) throw new TRPCError({ code: "NOT_FOUND", message: "核对账户不存在" });
  return account;
}
function money(v: unknown): string { return d22Text(d22Units(v)); }
function capped(data: any[]): any[] { if (data.length > 2000) bad("D22账户单来源超过2000条；拒绝部分合计，需平台离线完整审计扩展"); return data; }
async function collect(db: D22Executor, account: any, id: string, actorId: number, now: () => number): Promise<D22Observation> {
  const accountId = exactId(account.id), gaps: string[] = [];
  const read = d22ReadOnlyExecutor(db);
  async function source(name: string, sql: string, values: unknown[] = [accountId]): Promise<any[]> {
    try { return capped(await rows(read, sql, values)); }
    catch (e) { if (missing(e)) { gaps.push(`missing_source:${name}`); return []; } throw e; }
  }
  const funding = await source("af_manual_balances", "SELECT CAST(id AS CHAR) AS id,CAST(user_id AS CHAR) AS user_id,CAST(amount AS CHAR) AS amount,note FROM af_manual_balances WHERE user_id=? ORDER BY id LIMIT 2001");
  const crypto = await source("ai_wallet_asset_entries", "SELECT CAST(id AS CHAR) AS id,CAST(user_id AS CHAR) AS user_id,asset_code,CAST(amount AS CHAR) AS amount,note,event_type,request_id FROM ai_wallet_asset_entries WHERE user_id=? ORDER BY id LIMIT 2001");
  const rawBalances = await source("ai_wallet_asset_balances", "SELECT asset_code,CAST(available_balance AS CHAR) AS available_balance,CAST(frozen_balance AS CHAR) AS frozen_balance FROM ai_wallet_asset_balances WHERE user_id=? ORDER BY asset_code LIMIT 2001");
  const holds = await source("ai_wallet_project_holds", "SELECT CAST(id AS CHAR) AS id,asset_code,CAST(amount AS CHAR) AS amount,CAST(released_amount AS CHAR) AS released_amount,status FROM ai_wallet_project_holds WHERE user_id=? AND asset_code IN ('CNY','USDT') ORDER BY id LIMIT 2001");
  const p = await source("miban_order_wallet_payments", "SELECT CAST(p.id AS CHAR) AS id,CAST(p.order_id AS CHAR) AS order_id,CAST(p.user_id AS CHAR) AS user_id,CAST(o.userId AS CHAR) AS buyer_id,p.asset_code,CAST(p.amount AS CHAR) AS amount,CAST(p.payment_entry_id AS CHAR) AS payment_entry_id,CAST(p.refund_entry_id AS CHAR) AS refund_entry_id,CAST(p.refunded AS CHAR) AS refunded FROM miban_order_wallet_payments p LEFT JOIN miban_orders o ON o.id=p.order_id WHERE p.user_id=? OR EXISTS (SELECT 1 FROM miban_order_wallet_payments g WHERE g.user_id=? AND g.asset_code=p.asset_code AND g.payment_entry_id=p.payment_entry_id) ORDER BY p.id LIMIT 2001", [accountId, accountId]);
  const r = await source("miban_aftersale_item_refund_executions", "SELECT execution_id,CAST(order_id AS CHAR) AS order_id,CAST(user_id AS CHAR) AS user_id,asset_code,CAST(amount AS CHAR) AS amount,CAST(payment_entry_id AS CHAR) AS payment_entry_id,CAST(refund_entry_id AS CHAR) AS refund_entry_id FROM miban_aftersale_item_refund_executions WHERE user_id=? ORDER BY execution_id,asset_code LIMIT 2001");
  const entries: D22Entry[] = [
    ...funding.map(e => ({ source: "funding" as const, id: exactId(e.id), userId: exactId(e.user_id), assetCode: String(e.note ?? "").startsWith("[CNY]") ? "CNY" : "USDT", amount: money(e.amount), note: String(e.note ?? ""), eventType: "", requestId: "" })),
    ...crypto.filter(e => !["CNY", "USDT"].includes(e.asset_code)).map(e => ({ source: "crypto" as const, id: exactId(e.id), userId: exactId(e.user_id), assetCode: String(e.asset_code), amount: money(e.amount), note: String(e.note ?? ""), eventType: String(e.event_type), requestId: String(e.request_id) })),
  ];
  if (entries.some(e => e.userId !== accountId)) bad("D22资金源账户归属异常");
  const payments: D22Payment[] = p.map(e => ({ id: exactId(e.id), orderId: exactId(e.order_id), userId: exactId(e.user_id), buyerId: e.buyer_id === null ? null : exactId(e.buyer_id), assetCode: String(e.asset_code), amount: money(e.amount), paymentEntryId: e.payment_entry_id === null ? "0" : exactId(e.payment_entry_id), refundEntryId: e.refund_entry_id === null ? null : exactId(e.refund_entry_id), refunded: String(e.refunded) }));
  const refunds: D22Refund[] = r.map(e => ({ executionId: String(e.execution_id), orderId: exactId(e.order_id), userId: exactId(e.user_id), assetCode: String(e.asset_code), amount: money(e.amount), paymentEntryId: exactId(e.payment_entry_id), refundEntryId: exactId(e.refund_entry_id) }));
  const balances: D22Balance[] = [];
  for (const assetCode of ["CNY", "USDT"]) {
    const issues: string[] = [], rawBase = assetCode === "CNY" ? account.cny_base : account.usdt_base;
    let base: bigint | null = null; if (rawBase === null) issues.push("base_balance_missing"); else base = d22Units(rawBase);
    let adjustment = BigInt(0), frozen = BigInt(0);
    for (const e of entries.filter(e => e.source === "funding" && e.assetCode === assetCode)) if (!e.note.startsWith("[BALANCE_BASE]")) adjustment += d22Units(e.amount);
    for (const h of holds.filter(h => h.asset_code === assetCode)) {
      const amount = d22Units(h.amount), released = d22Units(h.released_amount);
      if (amount < BigInt(0) || released < BigInt(0) || released > amount || !["active", "released"].includes(h.status) || (h.status === "released" && released !== amount)) issues.push("invalid_funding_freeze");
      if (h.status === "active") frozen += amount - released;
    }
    const total = base === null || gaps.includes("missing_source:af_manual_balances") ? null : d22Text(base + adjustment);
    const frozenText = issues.length || gaps.includes("missing_source:ai_wallet_project_holds") ? null : d22Text(frozen);
    if (total !== null && frozenText !== null && d22Units(total) < frozen) issues.push("frozen_exceeds_total");
    balances.push({ assetCode, base: base === null ? null : d22Text(base), total, frozen: frozenText, available: total !== null && frozenText !== null ? d22Text(d22Units(total) - frozen) : null, provenance: "wallet_storage_observation", gaps: issues });
  }
  for (const e of rawBalances.filter(e => !["CNY", "USDT"].includes(e.asset_code))) {
    const available = d22Units(e.available_balance), frozen = d22Units(e.frozen_balance);
    balances.push({ assetCode: String(e.asset_code), total: d22Text(available + frozen), frozen: d22Text(frozen), available: d22Text(available), base: null, provenance: "wallet_storage_observation", gaps: available < BigInt(0) || frozen < BigInt(0) ? ["invalid_crypto_balance"] : [] });
  }
  const observedAtMs = now(); if (!Number.isSafeInteger(observedAtMs) || observedAtMs < 0) bad("D22观察时点无效");
  const body = { id, accountId, observedAtMs, actorId: String(actorId), version: "d22-v1" as const, entries, payments, refunds, balances, gaps, boundaries: { funding: d22MaxId(entries, "funding"), crypto: d22MaxId(entries, "crypto") } };
  return { ...body, sourceDigest: hash(body) };
}

export function createMibanD22Service(deps: { connection?: D22Factory; now?: () => number; uuid?: () => string } = {}) {
  const factory = deps.connection ?? defaultFactory, now = deps.now ?? Date.now, uuid = deps.uuid ?? randomUUID;
  async function tx<T>(work: (db: D22Connection) => Promise<T>, readOnly = false): Promise<T> {
    const db = await factory(); if (!db) return bad("D22数据库不可用"); let began = false;
    try { await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ", []); await db.beginTransaction(); began = true; const result = await work(db); if (readOnly) await db.rollback(); else await db.commit(); began = false; return result; }
    catch (e: any) { if (began) { try { await db.rollback(); } catch { bad("D22事务结果不确定，按原请求只读核对"); } } if (e?.code === "ER_DUP_ENTRY") conflict(); if (missing(e)) bad("D22基础表待授权部署，读接口不会建表"); throw e; }
    finally { if (db.release) db.release(); else await db.end?.(); }
  }
  async function observation(db: D22Executor, accountId: string, id: string): Promise<D22Observation> {
    const [row] = await rows(db, "SELECT account_id,source_digest,observation_json FROM miban_d22_observations WHERE id=? AND account_id=? LIMIT 1", [id, accountId]);
    if (!row || row.account_id !== accountId) bad("D22观察不存在或归属不匹配");
    const result = json<D22Observation>(row.observation_json), { sourceDigest, ...body } = result;
    if (result.id !== id || result.accountId !== accountId || result.version !== "d22-v1" || row.source_digest !== sourceDigest || hash(body) !== sourceDigest) bad("D22观察摘要不一致，未返回差额");
    return result;
  }
  async function summary(db: D22Executor, input: D22SummaryInput) {
    const closing = await observation(db, input.accountId, input.closingId), opening = input.openingId ? await observation(db, input.accountId, input.openingId) : null;
    return reconcileD22Observations(opening, closing);
  }
  async function command(actor: Actor, input: any, action: "open" | "review"): Promise<D22Case> {
    return tx(async db => {
      await authorize(db, actor, input.accountId);
      const inputHash = hash({ actorId: actor.id, action, input });
      const [replay] = await rows(db, "SELECT account_id,actor_id,input_hash,response_json FROM miban_d22_events WHERE request_id=? LIMIT 1", [input.requestId]);
      if (replay) { if (replay.account_id !== input.accountId || replay.actor_id !== actor.id || replay.input_hash !== inputHash) conflict(); return json<D22Case>(replay.response_json); }
      let result: D22Case, before: D22Case | null = null;
      if (action === "open") {
        const s = await summary(db, input), currency = s.currencies.find(c => c.assetCode === input.assetCode);
        if (!currency || currency.status === "matched_in_scope") return bad("D22仅为未知或真实差额建人工核对案件");
        const at = now(); result = { id: uuid(), accountId: input.accountId, assetCode: input.assetCode, openingId: input.openingId ?? null, closingId: input.closingId, version: 1, status: "needs_review", result: currency, note: input.note, evidenceReference: null, createdAtMs: at, updatedAtMs: at, createdBy: String(actor.id), reviewedBy: null, financialEffect: "none" };
        await db.execute("INSERT INTO miban_d22_cases (id,account_id,case_json,version,updated_at_ms) VALUES (?,?,?,?,?)", [result.id, input.accountId, JSON.stringify(result), 1, at]);
      } else {
        const [row] = await rows(db, "SELECT account_id,version,case_json FROM miban_d22_cases WHERE id=? AND account_id=? LIMIT 1 FOR UPDATE", [input.caseId, input.accountId]);
        if (!row || row.account_id !== input.accountId) bad("D22案件不存在或无权读取");
        before = json<D22Case>(row.case_json); if (row.version !== input.expectedVersion || before.version !== row.version || before.status === "closed") conflict();
        result = { ...before, version: before.version + 1, status: input.status, note: input.note, evidenceReference: input.evidenceReference, updatedAtMs: now(), reviewedBy: String(actor.id), financialEffect: "none" };
        const [updated] = await db.execute("UPDATE miban_d22_cases SET case_json=?,version=?,updated_at_ms=? WHERE id=? AND account_id=? AND version=?", [JSON.stringify(result), result.version, result.updatedAtMs, result.id, input.accountId, input.expectedVersion]);
        if (updated.affectedRows !== 1) conflict();
      }
      await db.execute("INSERT INTO miban_d22_events (request_id,account_id,actor_id,action,input_hash,case_id,before_json,response_json,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?)", [input.requestId, input.accountId, actor.id, action, inputHash, result.id, before ? JSON.stringify(before) : null, JSON.stringify(result), now()]);
      return result;
    });
  }
  return {
    async observe(actor: Actor, raw: unknown): Promise<D22Observation> {
      const input = d22ObserveInput.parse(raw);
      return tx(async db => {
        const account = await authorize(db, actor, input.accountId), inputHash = hash({ actorId: actor.id, input });
        const [replay] = await rows(db, "SELECT account_id,actor_id,input_hash FROM miban_d22_observations WHERE id=? LIMIT 1", [input.requestId]);
        if (replay) { if (replay.account_id !== input.accountId || replay.actor_id !== actor.id || replay.input_hash !== inputHash) conflict(); return observation(db, input.accountId, input.requestId); }
        const result = await collect(db, account, input.requestId, actor.id, now);
        await db.execute("INSERT INTO miban_d22_observations (id,account_id,actor_id,input_hash,source_digest,observation_json,observed_at_ms) VALUES (?,?,?,?,?,?,?)", [result.id, result.accountId, actor.id, inputHash, result.sourceDigest, JSON.stringify(result), result.observedAtMs]);
        return result;
      });
    },
    async observations(actor: Actor, raw: unknown): Promise<Array<{ id: string; observed_at_ms: number; source_digest: string }>> { const input = d22AccountInput.parse(raw); return tx(async db => { await authorize(db, actor, input.accountId); return (await rows(d22ReadOnlyExecutor(db), "SELECT id,observed_at_ms,source_digest FROM miban_d22_observations WHERE account_id=? ORDER BY observed_at_ms DESC,id DESC LIMIT 100", [input.accountId])).map(r => ({ id: String(r.id), observed_at_ms: Number(r.observed_at_ms), source_digest: String(r.source_digest) })); }, true); },
    async summary(actor: Actor, raw: unknown) { const input = d22SummaryInput.parse(raw); return tx(async db => { await authorize(db, actor, input.accountId); return summary(d22ReadOnlyExecutor(db), input); }, true); },
    async csv(actor: Actor, raw: unknown) { const input = d22SummaryInput.parse(raw); return tx(async db => { await authorize(db, actor, input.accountId); return { filename: `miban-d22-${input.closingId}.csv`, content: d22Csv(await summary(d22ReadOnlyExecutor(db), input)) }; }, true); },
    async cases(actor: Actor, raw: unknown): Promise<D22Case[]> { const input = d22AccountInput.parse(raw); return tx(async db => { await authorize(db, actor, input.accountId); return (await rows(d22ReadOnlyExecutor(db), "SELECT case_json FROM miban_d22_cases WHERE account_id=? ORDER BY updated_at_ms DESC,id DESC LIMIT 100", [input.accountId])).map(r => json<D22Case>(r.case_json)); }, true); },
    async openCase(actor: Actor, raw: unknown) { return command(actor, d22CaseInput.parse(raw), "open"); },
    async reviewCase(actor: Actor, raw: unknown) { return command(actor, d22ReviewInput.parse(raw), "review"); },
  };
}
export function createMibanD22Router(deps: Parameters<typeof createMibanD22Service>[0] = {}) {
  const service = createMibanD22Service(deps);
  return router({
    observe: mibanProtectedProcedure.input(d22ObserveInput).mutation(({ ctx, input }) => service.observe(ctx.user, input)),
    observations: mibanProtectedProcedure.input(d22AccountInput).query(({ ctx, input }) => service.observations(ctx.user, input)),
    summary: mibanProtectedProcedure.input(d22SummaryInput).query(({ ctx, input }) => service.summary(ctx.user, input)),
    csv: mibanProtectedProcedure.input(d22SummaryInput).query(({ ctx, input }) => service.csv(ctx.user, input)),
    cases: mibanProtectedProcedure.input(d22AccountInput).query(({ ctx, input }) => service.cases(ctx.user, input)),
    openCase: mibanProtectedProcedure.input(d22CaseInput).mutation(({ ctx, input }) => service.openCase(ctx.user, input)),
    reviewCase: mibanProtectedProcedure.input(d22ReviewInput).mutation(({ ctx, input }) => service.reviewCase(ctx.user, input)),
  });
}

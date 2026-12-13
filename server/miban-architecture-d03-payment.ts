import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertMibanExecutionIdentity, readCurrentMibanActor } from "./miban-execution-identity";
import { readMibanTransactionFailureProof } from "./wallet-funding-guard";
import { MIBAN_D03_PAYMENT_DDL, MIBAN_D03_ATTEMPT_DDL } from "./miban-architecture-d03-schema";
import { paymentDecimalUnits, paymentUnitsText } from "../shared/miban-wallet-payment";
import { parseMibanFundingEntryAnchor } from "../shared/miban-funding-entry-anchor";

export const d03RequestIdSchema = z.string().uuid().transform(v => v.toLowerCase());
export const d03ResultInputSchema = z.object({ requestId: d03RequestIdSchema });
export type D03PaymentKind = "single" | "cart" | "annual";
type Executor = { execute(sql: string, values?: any[]): Promise<any> };
type Connection = Executor & { beginTransaction(): Promise<void>; commit(): Promise<void>; rollback(): Promise<void>; release?: () => void; end?: () => Promise<unknown> };
type Identity = { user: { id: number } | null; realUser?: { id: number } | null; isViewingAs?: boolean };
type PaymentInput = { requestId: string; d03RetryToken?: string; [key: string]: unknown };
export type D03Result = { requestId: string; status: "confirmed"; kind: D03PaymentKind; inputHash: string; receipt: any; observedAtMs: number } | { requestId: string; status: "unconfirmed"; retryAllowed: false; canDismiss: boolean; observedAtMs: number; message: string };
const pendingMessage = "付款结果尚未确认；缺记录不代表失败。请保留原请求号查询，勿换号再次付款";
/** 已证明回滚的请求可凭原令牌重试15分钟；超过窗口后它不可能成为付款，不能再阻挡下一次购买。 */
export const D03_ROLLED_BACK_RELEASE_MS = 16 * 60 * 1000;
const fail = (message: string): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message }); };
const parse = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
export function d03Canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v).sort()) out[key] = v[key];
    return out;
  });
}
const hash = (v: unknown) => createHash("sha256").update(d03Canonical(v)).digest("hex");
/** Signed quotes ARE part of the submitted commitment; never refresh them during an uncertain replay. */
export function d03PaymentInputHash(kind: D03PaymentKind, input: PaymentInput): string {
  const { requestId: _request, d03RetryToken: _retry, ...parameters } = input;
  return hash({ kind, parameters });
}
function id(value: unknown): string {
  const text = String(value ?? "");
  if (!/^[1-9]\d{0,19}$/.test(text) || (typeof value === "number" && !Number.isSafeInteger(value))) fail("订单ID精度异常，付款结果待核对");
  return text;
}
async function rows(db: Executor, sql: string, p: any[] = []): Promise<any[]> {
  const [r] = await db.execute(sql, p);
  if (!Array.isArray(r)) fail("请求记录读取异常，待核对");
  return r;
}
function rolledBackCutoff(nowMs = Date.now()): number {
  return nowMs - D03_ROLLED_BACK_RELEASE_MS;
}
/** Only called inside the admission write transaction, after DDL preparation.
 * A rolled_back row was written only after pre-COMMIT rollback and release were both proven.
 * It has no request receipt and can never become a payment; retire it after the retry window. */
async function releaseStaleRolledBackAttempts(db: Executor, userId: number, currentRequestId: string, nowMs: number): Promise<void> {
  await db.execute(
    `UPDATE miban_d03_payment_attempts
     SET state='resolved', updated_at_ms=?
     WHERE user_id=? AND request_id<>? AND state='rolled_back' AND updated_at_ms<?
       AND NOT EXISTS (SELECT 1 FROM miban_d03_payment_requests r
         WHERE r.request_id=miban_d03_payment_attempts.request_id AND r.user_id=miban_d03_payment_attempts.user_id AND r.response_json IS NOT NULL)`,
    [nowMs, userId, currentRequestId, rolledBackCutoff(nowMs)]
  );
}
async function connection(): Promise<Connection> {
  if (process.env.NETWORK_FAIL_CLOSED === "1") fail("D03数据库访问已关闭，未执行操作");
  const db = await import("./db");
  const conn = await db.getDbTransactionConnection();
  if (!conn) fail("付款结果服务不可用");
  return conn as unknown as Connection;
}
async function close(db: Connection): Promise<void> {
  if (db.release) await db.release(); else if (db.end) await db.end(); else fail("物理连接释放不可确认");
}
/** Deliberate rollback for preflight/read locks. A failed rollback/release prevents DDL and mutation. */
async function readTransaction<T>(work: (db: Executor) => Promise<T>, factory: () => Promise<Connection> = connection): Promise<T> {
  const db = await factory();
  try {
    await db.beginTransaction();
    try { return await work(db); } finally { await db.rollback(); }
  } finally { await close(db); }
}
function normalizeReceipt(raw: any): any {
  const receipt = JSON.parse(JSON.stringify(raw));
  if (!receipt || typeof receipt !== "object" || !receipt.orderId || !receipt.orderNo) fail("完整付款回执缺失");
  receipt.orderId = id(receipt.orderId);
  if (receipt.orderIds) receipt.orderIds = receipt.orderIds.map(id);
  if (receipt.orders) receipt.orders = receipt.orders.map((o: any) => ({ ...o, orderId: id(o.orderId) }));
  return receipt;
}
function receiptOrders(receipt: any): Array<{ orderId: string; orderNo: string }> {
  const result = Array.isArray(receipt.orders) ? receipt.orders.map((o: any) => ({ orderId: id(o.orderId), orderNo: o.orderNo }))
    : Array.isArray(receipt.orderIds) ? receipt.orderIds.map((v: unknown, i: number) => ({ orderId: id(v), orderNo: receipt.orderNos?.[i] }))
    : [{ orderId: id(receipt.orderId), orderNo: receipt.orderNo }];
  if (!result.length || new Set(result.map((o: any) => o.orderId)).size !== result.length || result.some((o: any) => typeof o.orderNo !== "string" || !o.orderNo)) fail("子单回执不完整");
  return result;
}
async function paymentReferences(db: Executor, userId: number, children: Array<{ orderId: string; orderNo: string }>, expectedReferences?: unknown) {
  const payments = await rows(db, `SELECT CAST(order_id AS CHAR) AS order_id,user_id,asset_code,amount,price_cny,price_usdt,cny_value,quoted_at,CAST(payment_entry_id AS CHAR) AS payment_entry_id FROM miban_order_wallet_payments WHERE order_id IN (${children.map(() => "?").join(",")}) ORDER BY order_id,asset_code FOR SHARE`, children.map(o => o.orderId));
  const seen = new Set<string>();
  const references = payments.map(p => {
    const orderId = id(p.order_id), assetCode = String(p.asset_code), key = `${orderId}:${assetCode}`;
    if (Number(p.user_id) !== userId || !children.some(o => o.orderId === orderId) || !/^[A-Z][A-Z0-9]{1,15}$/.test(assetCode) || seen.has(key)) fail("真实付款引用归属异常");
    seen.add(key);
    const exact = (v: unknown) => paymentUnitsText(paymentDecimalUnits(String(v)));
    const amount = exact(p.amount), priceCny = exact(p.price_cny), priceUsdt = exact(p.price_usdt), cnyValue = exact(p.cny_value);
    if (paymentDecimalUnits(amount) <= BigInt(0) || paymentDecimalUnits(priceCny) <= BigInt(0) || paymentDecimalUnits(priceUsdt) <= BigInt(0)) fail("真实原币付款引用缺失");
    return { orderId, assetCode, amount, priceCny, priceUsdt, cnyValue, quotedAt: String(p.quoted_at), paymentEntryId: id(p.payment_entry_id) };
  });
  if (children.some(o => !references.some(p => p.orderId === o.orderId))) fail("子单缺真实原币付款引用");
  if (expectedReferences !== undefined && hash(references) !== hash(expectedReferences)) fail("原付款entry引用已变动，结果待核对");
  const verifiedEntries = new Set<string>();
  for (const p of references) {
    const key = `${p.assetCode}:${p.paymentEntryId}`;
    if (verifiedEntries.has(key)) continue;
    verifiedEntries.add(key);
    const funding = p.assetCode === "CNY" || p.assetCode === "USDT";
    const [entry] = await rows(db, funding ? "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id=? LIMIT 1 FOR SHARE" : "SELECT id,user_id,asset_code,amount,event_type,request_id,created_at FROM ai_wallet_asset_entries WHERE id=? LIMIT 1 FOR SHARE", [p.paymentEntryId]);
    if (!entry || Number(entry.user_id) !== userId || !entry.created_at || paymentDecimalUnits(String(entry.amount)) >= BigInt(0)) fail("原付款实际entry缺失或方向不符");
    const groups = await rows(db, "SELECT CAST(order_id AS CHAR) AS order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY miban_order_wallet_payments.order_id FOR SHARE", [p.paymentEntryId, p.assetCode]);
    const related = references.filter(r => r.assetCode === p.assetCode && r.paymentEntryId === p.paymentEntryId);
    if (!groups.length || groups.length !== related.length || groups.some(g => Number(g.user_id) !== userId || g.asset_code !== p.assetCode || !related.some(r => r.orderId === id(g.order_id) && paymentDecimalUnits(r.amount) === paymentDecimalUnits(String(g.amount)))) || groups.reduce((sum, g) => sum + paymentDecimalUnits(String(g.amount)), BigInt(0)) !== -paymentDecimalUnits(String(entry.amount))) fail("原付款entry与全部子单原币不守恒");
    const firstOrder = id(groups[0].order_id);
    if (funding) {
      const anchor = parseMibanFundingEntryAnchor(entry.note, p.assetCode as "CNY" | "USDT");
      if (!anchor || anchor.kind !== "payment" || anchor.orderId !== firstOrder) fail("原付款完整资金锚点不符");
    } else if (entry.asset_code !== p.assetCode || entry.event_type !== "miban_payment" || entry.request_id !== `miban_payment_${firstOrder}_${p.assetCode}`) fail("原数字币付款业务键不符");
  }
  return references;
}
async function persisted(db: Executor, userId: number, requestId: string, expected?: { kind: D03PaymentKind; inputHash: string }): Promise<any | null> {
  const found = await rows(db, "SELECT * FROM miban_d03_payment_requests WHERE request_id=? FOR SHARE", [requestId]);
  if (!found.length) return null;
  const record = found[0];
  if (found.length !== 1 || Number(record.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无本人付款请求权限" });
  if (expected && (record.kind !== expected.kind || record.input_hash !== expected.inputHash)) throw new TRPCError({ code: "CONFLICT", message: "原请求号已绑定其他付款参数；请只查询原结果，不能换号重付" });
  if (!["single", "cart", "annual"].includes(record.kind)) fail("请求类型证据异常");
  const receipt = normalizeReceipt(parse(record.response_json));
  if (receipt.requestId !== requestId || receipt.ownerUserId !== String(userId) || record.response_hash !== hash(receipt)) fail("原回执摘要异常，付款结果待核对");
  const children = receiptOrders(receipt);
  const links = await rows(db, "SELECT order_id,order_no FROM miban_d03_payment_orders WHERE request_id=? ORDER BY order_id FOR SHARE", [requestId]);
  if (links.length !== children.length || children.some(o => !links.some(l => l.order_id === o.orderId && l.order_no === o.orderNo))) fail("原请求子单关联待核对");
  // This owner check is BEFORE replay, using current locking reads on the same executor.
  const orders = await rows(db, `SELECT CAST(id AS CHAR) AS id,userId,orderNo FROM miban_orders WHERE id IN (${children.map(() => "?").join(",")}) ORDER BY id FOR SHARE`, children.map(o => o.orderId));
  if (orders.length !== children.length || children.some(o => !orders.some(r => r.id === o.orderId && r.orderNo === o.orderNo && Number(r.userId) === userId))) throw new TRPCError({ code: "FORBIDDEN", message: "当前子单归属已变动，停止付款回放" });
  if (!Array.isArray(receipt.paymentReferences)) fail("原付款entry引用不完整");
  await paymentReferences(db, userId, children, receipt.paymentReferences);
  return { record, receipt };
}
export async function readMibanD03PaymentResult(ctx: Identity, raw: { requestId: string }, factory: () => Promise<Connection> = connection): Promise<D03Result> {
  assertMibanExecutionIdentity(ctx);
  const { requestId } = d03ResultInputSchema.parse(raw);
  return readTransaction(async db => {
    const current = await readCurrentMibanActor(db, ctx.user!);
    let prior: any = null;
    try { prior = await persisted(db, current.id, requestId); }
    catch (error: any) { if (error?.code !== "ER_NO_SUCH_TABLE") throw error; }
    let canDismiss = false;
    if (!prior) {
      try {
        const attempts = await rows(db, "SELECT request_id,state,updated_at_ms FROM miban_d03_payment_attempts WHERE request_id=? LIMIT 1", [requestId]);
        const attempt = attempts[0];
        canDismiss = attempts.length === 0 || !!attempt && (
          attempt.state === "resolved" ||
          attempt.state === "rolled_back" && Number(attempt.updated_at_ms) < rolledBackCutoff()
        );
      } catch (error: any) {
        if (error?.code === "ER_NO_SUCH_TABLE") canDismiss = true;
        else throw error;
      }
    }
    return prior ? { requestId, status: "confirmed", kind: prior.record.kind, inputHash: prior.record.input_hash, receipt: prior.receipt, observedAtMs: Date.now() }
      : { requestId, status: "unconfirmed", retryAllowed: false, canDismiss, observedAtMs: Date.now(), message: pendingMessage };
  }, factory);
}
export interface D03PaymentSession {
  /** FIRST callback operation on existing withGlobalWalletTransaction's executor, before SKU/order work. */
  begin(db: Executor): Promise<any | null>;
  /** LAST callback operation after real debit/evidence/stock hooks; owns no commit or other connection. */
  finish(db: Executor, receipt: any): Promise<any>;
  /** Prepared roots call immediately around their ORIGINAL wallet transaction.
   * Durable admission completes before work can acquire/write that transaction. */
  runBusiness<T>(work: () => Promise<T>): Promise<T>;
}
export function d03FailureDisposition(error: unknown): "rolled_back" | "unconfirmed" {
  const p = readMibanTransactionFailureProof(error);
  return p && !p.commitAttempted && p.rollbackConfirmed && p.releaseConfirmed ? "rolled_back" : "unconfirmed";
}
function retryToken(userId: number, kind: D03PaymentKind, input: PaymentInput): string | null {
  const key = process.env.JWT_SECRET;
  if (!key) return null;
  const payload = Buffer.from(d03Canonical({ userId, kind, requestId: input.requestId, inputHash: d03PaymentInputHash(kind, input), expiresAtMs: Date.now() + 15 * 60 * 1000 })).toString("base64url");
  return `${payload}.${createHmac("sha256", key).update(`miban-d03-retry:${payload}`).digest("hex")}`;
}
function verifyRetry(userId: number, kind: D03PaymentKind, input: PaymentInput): void {
  if (!input.d03RetryToken) return;
  const [payload, signature] = input.d03RetryToken.split(".");
  const key = process.env.JWT_SECRET;
  if (!key || !payload || !/^[a-f0-9]{64}$/.test(signature ?? "")) return fail("原回滚证明无效，勿重复付款");
  const expected = createHmac("sha256", key).update(`miban-d03-retry:${payload}`).digest();
  if (!timingSafeEqual(Buffer.from(signature, "hex"), expected)) fail("原回滚证明无效，勿重复付款");
  const p = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (p.userId !== userId || p.kind !== kind || p.requestId !== input.requestId || p.inputHash !== d03PaymentInputHash(kind, input) || !Number.isSafeInteger(p.expiresAtMs) || Date.now() >= p.expiresAtMs) fail("同号重做须保留原参数且回滚证明有效，勿新建付款");
}
async function attemptTransaction<T>(factory: () => Promise<Connection>, work: (db: Executor) => Promise<T>): Promise<T> {
  const db = await factory();
  try {
    await db.beginTransaction();
    try { const result = await work(db); await db.commit(); return result; }
    catch (error) { try { await db.rollback(); } catch { /* Never retry uncertain admission. */ } throw error; }
  } finally { await close(db); }
}
/** Admission is SELECT-only and runs after authorized original-receipt replay,
 * but before DDL/admission COMMIT or the business callback. Its rejection proves
 * this invocation never started business; it does NOT resolve any prior attempt. */
export async function runMibanD03Payment(ctx: Identity, input: PaymentInput, kind: D03PaymentKind, operation: (session: D03PaymentSession) => Promise<any>, factory: () => Promise<Connection> = connection, admission?: (db: Executor) => Promise<void> | void, deferUntilBusiness = false): Promise<any> {
  assertMibanExecutionIdentity(ctx);
  input = { ...input, requestId: d03RequestIdSchema.parse(input.requestId) };
  const userId = ctx.user!.id;
  const inputHash = d03PaymentInputHash(kind, input);
  const prior = await readTransaction(async db => {
    await readCurrentMibanActor(db, { id: userId });
    let replay: any = null;
    try { replay = await persisted(db, userId, input.requestId, { kind, inputHash }); }
    catch (error: any) { if (error?.code !== "ER_NO_SUCH_TABLE") throw error; }
    if (replay || !admission) return replay;
    // An invalid new payload must not hide an existing uncertain payment, nor
    // turn a prior pending attempt into a definitely-not-started retry.
    let a: any[] = [];
    let unresolved: any[] = [];
    try {
      a = await rows(db, "SELECT * FROM miban_d03_payment_attempts WHERE request_id=? FOR SHARE", [input.requestId]);
      if (a.length) {
        if (a.length !== 1 || Number(a[0].user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无本人请求权限" });
        if (a[0].kind !== kind || a[0].input_hash !== inputHash) throw new TRPCError({ code: "CONFLICT", message: "原请求号已绑定其他参数，不可换号重付" });
        if (!input.d03RetryToken || a[0].state !== "rolled_back") fail(pendingMessage);
      }
      unresolved = await rows(db, "SELECT a.request_id FROM miban_d03_payment_attempts a WHERE a.user_id=? AND a.request_id<>? AND (a.state='pending' OR (a.state='rolled_back' AND a.updated_at_ms>=?)) AND NOT EXISTS (SELECT 1 FROM miban_d03_payment_requests r WHERE r.request_id=a.request_id AND r.user_id=a.user_id AND r.response_json IS NOT NULL) FOR SHARE", [userId, input.requestId, rolledBackCutoff()]);
    } catch (error: any) {
      // 首次付款时三张 D03 表尚未创建；准入阶段会在独立连接上幂等建表。
      if (error?.code !== "ER_NO_SUCH_TABLE") throw error;
    }
    if (unresolved.length) fail(pendingMessage);
    verifyRetry(userId, kind, input);
    await admission({ async execute(statement, values) {
      if (!/^\s*SELECT\b/i.test(statement)) fail("付款准入只允许只读核验，未开始新交易");
      return db.execute(statement, values);
    } }); // rollback + release must both complete before any write.
    return null;
  }, factory);
  if (prior) return prior.receipt; // Before prices, signed-quote expiry, or current catalog preconditions.
  verifyRetry(userId, kind, input);
  const admitAttempt = async () => {
    const preparation = await factory();
    try { for (const ddl of [...MIBAN_D03_PAYMENT_DDL, MIBAN_D03_ATTEMPT_DDL]) await preparation.execute(ddl, []); } finally { await close(preparation); }
    await attemptTransaction(factory, async db => {
    const lockedOwner = await rows(db, "SELECT id FROM users WHERE id=? LIMIT 1 FOR UPDATE", [userId]);
    if (lockedOwner.length !== 1) fail("当前本人账户不可用");
    await readCurrentMibanActor(db, { id: userId });
    const nowMs = Date.now();
    await releaseStaleRolledBackAttempts(db, userId, input.requestId, nowMs);
    const unresolved = await rows(db, "SELECT a.request_id FROM miban_d03_payment_attempts a WHERE a.user_id=? AND a.request_id<>? AND (a.state='pending' OR (a.state='rolled_back' AND a.updated_at_ms>=?)) AND NOT EXISTS (SELECT 1 FROM miban_d03_payment_requests r WHERE r.request_id=a.request_id AND r.user_id=a.user_id AND r.response_json IS NOT NULL) FOR UPDATE", [userId, input.requestId, rolledBackCutoff(nowMs)]);
    if (unresolved.length) fail(pendingMessage);
    const a = await rows(db, "SELECT * FROM miban_d03_payment_attempts WHERE request_id=? FOR UPDATE", [input.requestId]);
    if (a.length) {
      if (a.length !== 1 || Number(a[0].user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无本人请求权限" });
      if (a[0].kind !== kind || a[0].input_hash !== inputHash) throw new TRPCError({ code: "CONFLICT", message: "原请求号已绑定其他参数，不可换号重付" });
      if (!input.d03RetryToken || a[0].state !== "rolled_back") fail(pendingMessage);
      await db.execute("UPDATE miban_d03_payment_attempts SET state='pending',updated_at_ms=? WHERE request_id=? AND state='rolled_back'", [Date.now(), input.requestId]);
    } else {
      try { await db.execute("INSERT INTO miban_d03_payment_attempts (request_id,user_id,kind,input_hash,state,updated_at_ms) VALUES (?,?,?,?,'pending',?)", [input.requestId, userId, kind, inputHash, Date.now()]); }
      catch (error: any) { if (error?.code === "ER_DUP_ENTRY") fail(pendingMessage); throw error; }
    }
    });
  };
  let businessAdmitted = false;
  if (!deferUntilBusiness) { await admitAttempt(); businessAdmitted = true; }
  const session: D03PaymentSession = {
    async runBusiness(work) {
      if (deferUntilBusiness) {
        if (businessAdmitted) fail("同次付款业务事务不可重复执行");
        // Mark BEFORE admission COMMIT: even an ACK/release loss must remain
        // unknown. No error-code whitelist or pending deletion can prove failure.
        businessAdmitted = true;
        await admitAttempt();
      }
      return work();
    },
    async begin(db) {
      if (!businessAdmitted) fail("付款须先完成持久准入，未开始业务事务");
      await readCurrentMibanActor(db, { id: userId });
      const replay = await persisted(db, userId, input.requestId, { kind, inputHash });
      if (replay) return replay.receipt;
      try { await db.execute("INSERT INTO miban_d03_payment_requests (request_id,user_id,kind,input_hash,created_at_ms) VALUES (?,?,?,?,?)", [input.requestId, userId, kind, inputHash, Date.now()]); }
      catch (error: any) { if (error?.code === "ER_DUP_ENTRY") throw new TRPCError({ code: "CONFLICT", message: pendingMessage }); throw error; }
      return null;
    },
    async finish(db, raw) {
      const receipt = normalizeReceipt({ ...raw, requestId: input.requestId, ownerUserId: String(userId) });
      receipt.paymentReferences = await paymentReferences(db, userId, receiptOrders(receipt));
      const totals = new Map<string, bigint>();
      for (const p of receipt.paymentReferences) totals.set(p.assetCode, (totals.get(p.assetCode) ?? BigInt(0)) + paymentDecimalUnits(p.amount));
      if (!Array.isArray(receipt.walletPayments) || totals.size !== receipt.walletPayments.length || receipt.walletPayments.some((p: any) => totals.get(p.assetCode) !== paymentDecimalUnits(String(p.amount)))) fail("完整回执原币合计与真实子单引用不守恒");
      for (const order of receiptOrders(receipt)) await db.execute("INSERT INTO miban_d03_payment_orders (request_id,order_id,order_no) VALUES (?,?,?)", [input.requestId, order.orderId, order.orderNo]);
      const [saved] = await db.execute("UPDATE miban_d03_payment_requests SET response_hash=?,response_json=? WHERE request_id=? AND user_id=? AND input_hash=? AND response_json IS NULL", [hash(receipt), JSON.stringify(receipt), input.requestId, userId, inputHash]);
      if (Number(saved.affectedRows) !== 1) fail("请求回执未原子保存，停止付款");
      // Prove current ownership and the complete association before the caller commits.
      await persisted(db, userId, input.requestId, { kind, inputHash });
      return receipt;
    },
  };
  try { return await operation(session); }
  catch (error) {
    // Only the explicit prepared-root boundary proves no attempt COMMIT and no
    // business invocation happened. A prior unresolved UUID was already blocked.
    if (!businessAdmitted) throw error;
    if (d03FailureDisposition(error) === "rolled_back") {
      const token = retryToken(userId, kind, input);
      if (token) {
        await attemptTransaction(factory, async db => {
          await readCurrentMibanActor(db, { id: userId });
          const [changed] = await db.execute("UPDATE miban_d03_payment_attempts SET state='rolled_back',updated_at_ms=? WHERE request_id=? AND user_id=? AND input_hash=? AND state='pending'", [Date.now(), input.requestId, userId, inputHash]);
          if (Number(changed.affectedRows) !== 1) fail(pendingMessage);
        });
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: `D03_ROLLED_BACK:${token}`, cause: error });
      }
    }
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: pendingMessage, cause: error });
  }
}

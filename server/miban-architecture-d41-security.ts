import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Request, Response } from "express";
import { parse as parseCookie } from "cookie";
import { TRPCError } from "@trpc/server";
import { d07AssertWriteSource, d07SecurityConfig } from "./miban-architecture-d07-security";

export interface D41Executor { execute(sql: string, values?: unknown[]): Promise<any>; }
export interface D41Connection extends D41Executor {
  beginTransaction(): Promise<void>; commit(): Promise<void>; rollback(): Promise<void>;
  release?: () => void; end?: () => Promise<void>;
}
export type D41Context = {
  req: Request; res: Response; user: { id: number } | null;
  realUser?: { id: number } | null; isViewingAs?: boolean; isGuest?: boolean;
};
export const D41_COOKIE = "miban_d41_cart";
export const D41_COOKIE_TTL_MS = 7 * 86400000;
export const d41Hash = (value: string) => createHash("sha256").update(value).digest("hex");
export function d41SigningKey(key = process.env.JWT_SECRET ?? ""): string {
  if (Buffer.byteLength(key) < 32 || key === "haoyouji-dev-fallback-secret-2026" || /^(secret|development|dev[-_]|test[-_])/i.test(key))
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "安全会话密钥不可用" });
  return key;
}
const mac = (payload: string, key: string) => createHmac("sha256", d41SigningKey(key)).update(`miban:d41:cart:v1:${payload}`).digest("base64url");
export function d41MintCookie(key: string, now = Date.now()): { token: string; sessionHash: string; expiresAtMs: number } {
  const id = randomBytes(32).toString("hex");
  const expiresAtMs = now + D41_COOKIE_TTL_MS;
  const payload = `${id}.${expiresAtMs}`;
  return { token: `${payload}.${mac(payload, key)}`, sessionHash: d41Hash(id), expiresAtMs };
}
export function d41VerifyCookie(token: unknown, key: string, now = Date.now()): { sessionHash: string; expiresAtMs: number } | null {
  if (typeof token !== "string" || token.length > 160) return null;
  const match = /^([0-9a-f]{64})\.([0-9]{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const expiry = Number(match[2]);
  if (!Number.isSafeInteger(expiry) || expiry <= now || expiry > now + D41_COOKIE_TTL_MS) return null;
  const actual = Buffer.from(match[3]);
  const expected = Buffer.from(mac(`${match[1]}.${match[2]}`, key));
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  return { sessionHash: d41Hash(match[1]), expiresAtMs: expiry };
}
/** Never accepts a browser sessionId. Unknown proxy topology means socket peer only.
 * Explicit exact proxy IPs must be verified by deployment owner; hop counts are unsafe. */
export function d41ClientIp(req: Pick<Request, "headers" | "socket">, trustedPeers: readonly string[] = []): string {
  const peer = String(req.socket?.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (!trustedPeers.includes(peer)) return peer;
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded !== "string") return peer;
  const hops = forwarded.split(",").map(v => v.trim().replace(/^::ffff:/, ""));
  if (!hops.length || hops.length > 10 || hops.some(v => !isIP(v))) return peer;
  for (let i = hops.length - 1; i >= 0; i--) if (!trustedPeers.includes(hops[i])) return hops[i];
  return peer;
}
export function d41CookieOptions() {
  return { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: D41_COOKIE_TTL_MS };
}
export function d41RequestSession(ctx: D41Context, key = d41SigningKey(), now = Date.now()) {
  const raw = ctx.req.headers.cookie;
  if (!raw) return null;
  // Duplicate name cookies are ambiguous; fail closed instead of cookie parser first-wins.
  if (raw.split(";").filter(s => s.trim().startsWith(`${D41_COOKIE}=`)).length !== 1) return null;
  return d41VerifyCookie(parseCookie(raw)[D41_COOKIE], key, now);
}
export function d41AssertOwnIdentity(ctx: D41Context, requireLogin = false) {
  if (ctx.isViewingAs || (ctx.realUser && ctx.realUser.id !== ctx.user?.id) || ctx.isGuest)
    throw new TRPCError({ code: "FORBIDDEN", message: "请切回本人账户" });
  if (requireLogin && !ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "AI推荐请先登录本人账户" });
}
export function d41AssertWriteOrigin(req: Request) {
  try { d07AssertWriteSource(req, d07SecurityConfig()); }
  catch { throw new TRPCError({ code: "FORBIDDEN", message: "请求来源或HTTPS验证未通过" }); }
}
/** Uses caller's current executor/transaction. No cached ctx role decisions. */
export async function d41ReadCurrentActor(tx: D41Executor, ctx: D41Context) {
  d41AssertOwnIdentity(ctx, true);
  if (!Number.isSafeInteger(ctx.user!.id) || ctx.user!.id <= 0) throw new TRPCError({ code: "FORBIDDEN" });
  const { readCurrentMibanActor } = await import("./miban-execution-identity");
  const actor = await readCurrentMibanActor(tx, ctx.user!);
  const [rows] = await tx.execute("SELECT isLocked FROM users WHERE id=? LIMIT 1 FOR SHARE", [String(actor.id)]);
  if (!rows[0] || Number(rows[0].isLocked) !== 0) throw new TRPCError({ code: "FORBIDDEN", message: "本人账户不可用" });
  return String(actor.id);
}
export async function d41InTransaction<T>(conn: D41Connection, work: (tx: D41Connection) => Promise<T>): Promise<T> {
  await conn.beginTransaction();
  try { const result = await work(conn); await conn.commit(); return result; }
  catch (error) { try { await conn.rollback(); } catch {} throw error; }
}
export function d41AssertRuntimeReady() {
  if (process.env.NETWORK_FAIL_CLOSED === "1" || process.env.FAST_PREVIEW === "true" || process.env.PREVIEW_READONLY === "true")
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "只读隔离预览不开放购物车写入或匿名服务连接" });
}
export async function d41WithConnection<T>(work: (conn: D41Connection) => Promise<T>): Promise<T> {
  d41AssertRuntimeReady();
  const { getDbTransactionConnection } = await import("./db");
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "服务暂不可用" });
  try { return await work(conn as D41Connection); }
  finally { if ("release" in conn) conn.release(); else await conn.end(); }
}
export interface D41Budget { scope: string; subject: string; windowMs: number; limit: number; }
/** Lock ordered counters; missing schema/SQL errors propagate. Budget consumed before work. */
export async function d41ConsumeBudgets(tx: D41Executor, budgets: D41Budget[], now = Date.now()) {
  const counters = budgets.map(b => ({ ...b, key: d41Hash(`d41:${b.scope}:${b.subject}`), start: Math.floor(now / b.windowMs) * b.windowMs }))
    .sort((a, b) => a.key.localeCompare(b.key) || a.start - b.start);
  for (const b of counters) {
    if (!Number.isSafeInteger(b.limit) || b.limit < 1 || !Number.isSafeInteger(b.windowMs) || b.windowMs < 1000) throw new Error("Invalid D41 budget");
    await tx.execute("INSERT INTO miban_d41_public_budgets (budget_key,window_start_ms,used_count) VALUES (?,?,0) ON DUPLICATE KEY UPDATE budget_key=VALUES(budget_key)", [b.key, b.start]);
    const [rows] = await tx.execute("SELECT used_count FROM miban_d41_public_budgets WHERE budget_key=? AND window_start_ms=? FOR UPDATE", [b.key, b.start]);
    if (!rows[0] || !Number.isSafeInteger(Number(rows[0].used_count))) throw new Error("Invalid D41 budget state");
    if (Number(rows[0].used_count) >= b.limit) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "调用额度已用完，请稍后再试" });
    await tx.execute("UPDATE miban_d41_public_budgets SET used_count=used_count+1 WHERE budget_key=? AND window_start_ms=?", [b.key, b.start]);
  }
}
export async function d41LimitAttention(ctx: D41Context) {
  d41AssertOwnIdentity(ctx); d41AssertWriteOrigin(ctx.req);
  return d41WithConnection(conn => d41InTransaction(conn, tx => d41AttentionInTransaction(tx, ctx)));
}
export async function d41AttentionInTransaction(tx: D41Executor, ctx: D41Context) {
  d41AssertOwnIdentity(ctx); d41AssertWriteOrigin(ctx.req);
  const subject = ctx.user ? `user:${await d41ReadCurrentActor(tx, ctx)}` : `peer:${d41ClientIp(ctx.req)}`;
  await d41ConsumeBudgets(tx, [
    { scope: "attention-minute", subject, windowMs: 60000, limit: 12 },
    { scope: "attention-peer", subject: d41ClientIp(ctx.req), windowMs: 60000, limit: 30 },
    { scope: "attention-day", subject, windowMs: 86400000, limit: 200 },
    { scope: "attention-service-day", subject: "all", windowMs: 86400000, limit: 20000 },
  ]);
}
/** No anonymous paid calls. Cross-process MySQL named locks: 1/user, 4/service.
 * Never auto-retry an uncertain external response; counters include failed attempts. */
export async function d41WithAiBudget<T>(ctx: D41Context, work: () => Promise<T>) {
  d41AssertOwnIdentity(ctx, true); d41AssertWriteOrigin(ctx.req);
  return d41WithConnection(async conn => {
    const locks: string[] = [];
    const acquire = async (name: string) => {
      const [rows] = await conn.execute("SELECT GET_LOCK(?,0) AS acquired", [name]);
      if (Number(rows[0]?.acquired) === 1) { locks.push(name); return true; }
      return false;
    };
    try {
      if (!await acquire(`miban:d41:ai:user:${ctx.user!.id}`)) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "已有AI请求处理中" });
      let available = false;
      for (let i = 0; i < 4; i++) if (await acquire(`miban:d41:ai:slot:${i}`)) { available = true; break; }
      if (!available) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "AI服务繁忙" });
      await d41InTransaction(conn, async tx => {
        const userId = await d41ReadCurrentActor(tx, ctx);
        await d41ConsumeBudgets(tx, [
          { scope: "ai-minute", subject: userId, windowMs: 60000, limit: 2 },
          { scope: "ai-day", subject: userId, windowMs: 86400000, limit: 10 },
          { scope: "ai-service-day", subject: "all", windowMs: 86400000, limit: 100 },
        ]);
      });
      return await work();
    } finally {
      // An unconfirmed release must not return a named-lock-bearing connection to pool.
      let releaseFailure = false;
      for (const name of locks.reverse()) {
        try { const [rows] = await conn.execute("SELECT RELEASE_LOCK(?) AS released", [name]); if (Number(rows[0]?.released) !== 1) releaseFailure = true; }
        catch { releaseFailure = true; }
      }
      if (releaseFailure && "destroy" in conn && typeof conn.destroy === "function") conn.destroy();
    }
  });
}

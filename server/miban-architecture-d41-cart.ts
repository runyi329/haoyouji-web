import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  D41_COOKIE, d41AssertOwnIdentity, d41AssertWriteOrigin, d41CookieOptions,
  d41MintCookie, d41RequestSession, d41SigningKey, d41ReadCurrentActor,
  d41WithConnection, d41InTransaction, d41ConsumeBudgets, d41ClientIp,
  type D41Context, type D41Executor,
} from "./miban-architecture-d41-security";

// Compatibility: old clients may still send sessionId, but it NEVER contributes to authorization.
export const d41CartScopeInput = z.object({ sessionId: z.string().max(128).optional(), cacheScope: z.string().max(64).optional() });
export const d41CartRemoveInput = z.object({ id: z.union([z.string(), z.number().int().positive().max(2147483647)]).transform(String).refine(v => /^[1-9][0-9]{0,9}$/.test(v) && BigInt(v) <= BigInt("2147483647"), "购物车编号无效") });
export const d41CartAddInput = z.object({
  sessionId: z.string().max(128).optional(), recipeName: z.string().max(64).optional(), recipeId: z.string().max(64).optional(),
  items: z.array(z.object({ riceId: z.string().min(1).max(32), riceName: z.string().min(1).max(64),
    weightJin: z.number().finite().positive().max(999999.99), pricePerJin: z.number().finite().positive().max(999999.99), ratio: z.number().int().min(0).max(100),
  })).min(1).max(32),
});
type Scope = { sql: string; values: string[] };
async function lockAnonymous(tx: D41Executor, ctx: D41Context, now: number) {
  const proof = d41RequestSession(ctx, d41SigningKey(), now);
  if (!proof) throw new TRPCError({ code: "UNAUTHORIZED", message: "匿名购物车会话已失效，请重新添加" });
  const [rows] = await tx.execute("SELECT bound_user_id,expires_at_ms FROM miban_d41_cart_sessions WHERE session_hash=? FOR UPDATE", [proof.sessionHash]);
  if (!rows[0] || Number(rows[0].expires_at_ms) <= now) throw new TRPCError({ code: "UNAUTHORIZED", message: "匿名购物车会话已失效" });
  return { ...proof, boundUserId: rows[0].bound_user_id == null ? null : String(rows[0].bound_user_id) };
}
export async function d41CartScopeInTransaction(tx: D41Executor, ctx: D41Context, now = Date.now()): Promise<Scope> {
  d41AssertOwnIdentity(ctx);
  if (ctx.user) return { sql: "userId=?", values: [await d41ReadCurrentActor(tx, ctx)] };
  const session = await lockAnonymous(tx, ctx, now);
  if (session.boundUserId) throw new TRPCError({ code: "FORBIDDEN", message: "购物车已绑定本人账户，请登录该账户" });
  return { sql: "userId IS NULL AND sessionId=?", values: [session.sessionHash] };
}
export async function d41CartListInTransaction(tx: D41Executor, ctx: D41Context, now = Date.now()) {
  d41AssertOwnIdentity(ctx);
  // No cookie means no cart. GET never creates a cookie/table/session or silently trusts old localStorage.
  if (!ctx.user && !d41RequestSession(ctx, d41SigningKey(), now)) return [];
  const scope = await d41CartScopeInTransaction(tx, ctx, now);
  const [rows] = await tx.execute(`SELECT CAST(id AS CHAR) AS id,riceId,riceName,CAST(weightJin AS CHAR) AS weightJin,CAST(pricePerJin AS CHAR) AS pricePerJin,ratio,recipeId,recipeName,CAST(UNIX_TIMESTAMP(createdAt)*1000 AS UNSIGNED) AS createdAtMs,CAST(UNIX_TIMESTAMP(updatedAt)*1000 AS UNSIGNED) AS updatedAtMs FROM miban_cart_items WHERE ${scope.sql} ORDER BY createdAt,id`, scope.values);
  return rows;
}
export async function d41CartRemoveInTransaction(tx: D41Executor, ctx: D41Context, id: string) {
  const parsed = d41CartRemoveInput.parse({ id });
  const scope = await d41CartScopeInTransaction(tx, ctx);
  // A conditional write enforces ownership under the row lock. No information oracle for another owner's ID.
  const [result] = await tx.execute(`DELETE FROM miban_cart_items WHERE id=? AND ${scope.sql}`, [parsed.id, ...scope.values]);
  if (Number(result.affectedRows) !== 1) throw new TRPCError({ code: "NOT_FOUND", message: "购物车条目不存在或不属于当前会话" });
  return { success: true as const };
}
export async function d41CartClearInTransaction(tx: D41Executor, ctx: D41Context) {
  const scope = await d41CartScopeInTransaction(tx, ctx);
  await tx.execute(`DELETE FROM miban_cart_items WHERE ${scope.sql}`, scope.values);
  return { success: true as const };
}
export async function d41CartMigrateInTransaction(tx: D41Executor, ctx: D41Context, now = Date.now()) {
  const userId = await d41ReadCurrentActor(tx, ctx);
  if (!d41RequestSession(ctx, d41SigningKey(), now)) return { success: true as const, migrated: 0 };
  const session = await lockAnonymous(tx, ctx, now);
  // Even a replay must re-read current actor and current binding before returning.
  if (session.boundUserId && session.boundUserId !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "不能迁移其他账户已绑定的购物车" });
  await tx.execute("UPDATE miban_d41_cart_sessions SET bound_user_id=? WHERE session_hash=? AND (bound_user_id IS NULL OR bound_user_id=?)", [userId, session.sessionHash, userId]);
  const [result] = await tx.execute("UPDATE miban_cart_items SET userId=?,sessionId=NULL WHERE userId IS NULL AND sessionId=?", [userId, session.sessionHash]);
  return { success: true as const, migrated: Number(result.affectedRows) };
}
export async function d41CartAddInTransaction(tx: D41Executor, ctx: D41Context, raw: z.input<typeof d41CartAddInput>) {
  const input = d41CartAddInput.parse(raw);
  d41AssertOwnIdentity(ctx);
  await d41ConsumeBudgets(tx, [
    { scope: "cart-add-peer-minute", subject: d41ClientIp(ctx.req), windowMs: 60000, limit: 20 },
    { scope: "cart-add-peer-day", subject: d41ClientIp(ctx.req), windowMs: 86400000, limit: 200 },
    { scope: "cart-add-service-day", subject: "all", windowMs: 86400000, limit: 10000 },
  ]);
  let cookie: ReturnType<typeof d41MintCookie> | null = null;
  let userId: string | null = null, sessionId: string | null = null;
  if (ctx.user) userId = await d41ReadCurrentActor(tx, ctx);
  else {
    const key = d41SigningKey();
    if (!d41RequestSession(ctx, key)) {
      cookie = d41MintCookie(key); sessionId = cookie.sessionHash;
      await tx.execute("INSERT INTO miban_d41_cart_sessions (session_hash,bound_user_id,expires_at_ms,created_at_ms) VALUES (?,NULL,?,?)", [sessionId, cookie.expiresAtMs, Date.now()]);
    } else {
      const session = await lockAnonymous(tx, ctx, Date.now());
      if (session.boundUserId) throw new TRPCError({ code: "FORBIDDEN", message: "请登录购物车绑定账户" });
      sessionId = session.sessionHash;
    }
  }
  // Retain the existing cart table as the only item source. Its two-decimal display prices are not payment evidence.
  for (const item of input.items) await tx.execute("INSERT INTO miban_cart_items (userId,sessionId,riceId,riceName,weightJin,pricePerJin,ratio,recipeId,recipeName) VALUES (?,?,?,?,?,?,?,?,?)", [userId, sessionId, item.riceId, item.riceName, String(item.weightJin), String(item.pricePerJin), item.ratio, input.recipeId ?? null, input.recipeName ?? null]);
  return { response: { success: true as const, count: input.items.length }, cookie };
}
export const d41CartList = (ctx: D41Context) => d41WithConnection(conn => d41InTransaction(conn, tx => d41CartListInTransaction(tx, ctx)));
export const d41CartRemove = (ctx: D41Context, id: string) => { d41AssertWriteOrigin(ctx.req); return d41WithConnection(conn => d41InTransaction(conn, tx => d41CartRemoveInTransaction(tx, ctx, id))); };
export const d41CartClear = (ctx: D41Context) => { d41AssertWriteOrigin(ctx.req); return d41WithConnection(conn => d41InTransaction(conn, tx => d41CartClearInTransaction(tx, ctx))); };
export const d41CartMigrate = (ctx: D41Context) => { d41AssertWriteOrigin(ctx.req); return d41WithConnection(conn => d41InTransaction(conn, tx => d41CartMigrateInTransaction(tx, ctx))); };
export async function d41CartAdd(ctx: D41Context, input: z.input<typeof d41CartAddInput>) {
  d41AssertWriteOrigin(ctx.req);
  const { response, cookie } = await d41WithConnection(conn => d41InTransaction(conn, tx => d41CartAddInTransaction(tx, ctx, input)));
  // Only disclose a proof for a committed server session.
  if (cookie) ctx.res.cookie(D41_COOKIE, cookie.token, d41CookieOptions());
  return response;
}

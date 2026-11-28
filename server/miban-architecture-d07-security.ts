import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { parse } from "cookie";

export type D07SecurityConfig = { production: boolean; secret: string; origins: string[] };
const FIXED_SECRET = "haoyouji-dev-fallback-secret-2026";
export function d07SecurityConfig(env: Record<string, string | undefined> = process.env): D07SecurityConfig {
  const production = env.NODE_ENV === "production";
  const secret = env.JWT_SECRET || "";
  if (!secret || secret === FIXED_SECRET || secret.length < 32) throw new Error("D07: explicit strong JWT_SECRET required; no signing fallback");
  if (production && ["DEV_BYPASS_AUTH", "FAST_PREVIEW", "ENABLE_DEBUG_ENDPOINTS", "USE_DEV_DB"].some(k => env[k] === "true")) throw new Error("D07: production development bypass forbidden");
  if (production && ["DEV_FORCE_USER_ID", "DEV_BYPASS_USER_ID"].some(k => !!env[k])) throw new Error("D07: production forced identity forbidden");
  const origins = (env.AUTH_TRUSTED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean).map(value => {
    const url = new URL(value);
    if (url.origin !== value || url.username || url.password || (production && url.protocol !== "https:") || !["https:", "http:"].includes(url.protocol)) throw new Error("D07: invalid trusted origin configuration");
    return url.origin;
  });
  if (production && !origins.length) throw new Error("D07: production trusted origins required");
  return { production, secret, origins };
}
export function d07SafeLogUrl(value: unknown): string {
  if (typeof value !== "string") return "unknown";
  try { return new URL(value, "https://invalid.local").pathname.replace(/[\r\n]/g, "").slice(0, 200); } catch { return "invalid-url"; }
}
export function d07CookieOptions(production = process.env.NODE_ENV === "production") {
  // WeChat uses the same server-only, host-only cookie. No UA-based weakening.
  return { httpOnly: true, path: "/", sameSite: "lax" as const, secure: production || process.env.NODE_ENV !== "development" };
}
export const D07_CSRF_COOKIE = "d07_csrf";
export function d07MintCsrf(config: D07SecurityConfig, now = Date.now()) {
  const payload = `${now}.${randomBytes(32).toString("hex")}`;
  return `${payload}.${createHmac("sha256", config.secret).update(`d07-csrf:${payload}`).digest("hex")}`;
}
export function d07VerifyCsrf(cookie: unknown, header: unknown, config: D07SecurityConfig, now = Date.now()) {
  if (typeof cookie !== "string" || typeof header !== "string" || !/^\d{13}\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(cookie) || cookie !== header) return false;
  const [at, nonce, signature] = cookie.split(".");
  if (Number(at) > now || now - Number(at) > 2 * 60 * 60 * 1000) return false;
  const expected = createHmac("sha256", config.secret).update(`d07-csrf:${at}.${nonce}`).digest("hex");
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
export function d07AssertWriteSource(req: Pick<Request, "method" | "headers" | "secure">, config: D07SecurityConfig) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) return;
  if (config.production && !req.secure) throw new Error("正式写请求必须使用可信HTTPS代理");
  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (typeof origin !== "string" || !config.origins.includes(origin)) throw new Error("请求来源未获授权");
    return;
  }
  const referer = req.headers.referer;
  if (typeof referer === "string") {
    try { if (config.origins.includes(new URL(referer).origin)) return; } catch { /* fail closed */ }
  }
  const cookies = parse(req.headers.cookie || "");
  if (d07VerifyCsrf(cookies[D07_CSRF_COOKIE], req.headers["x-d07-csrf"], config)) return;
  throw new Error("缺少可信来源或CSRF证明，请刷新会话后重试");
}
export function d07WriteSourceGuard(config: D07SecurityConfig): RequestHandler {
  return (req, res, next) => {
    try { d07AssertWriteSource(req, config); next(); }
    catch { res.status(403).json({ error: "请求来源或HTTPS验证未通过，请从正式入口重新进入" }); }
  };
}

export type D07SupportContext = { isViewingAs?: boolean; supportSession?: boolean; realUser?: { id: number } | null; user?: { id: number } | null };
export function d07AssertSupportOperation(ctx: D07SupportContext, type: string, path: string) {
  const delegated = ctx.supportSession || ctx.isViewingAs || (ctx.realUser != null && ctx.user != null && ctx.realUser.id !== ctx.user.id);
  if (delegated && type !== "query" && !["auth.logout", "auth.superViewReturn"].includes(path)) throw new Error("只读支持会话不能写入或交易，请本人重新登录");
  // Legacy query handlers may have side effects. Signed support sessions expose only
  // these reviewed identity reads; extending this list requires side-effect review.
  if (ctx.supportSession && type === "query" && !["auth.me", "auth.viewAsStatus"].includes(path)) throw new Error("该资料未开放只读支持，请本人登录");
}

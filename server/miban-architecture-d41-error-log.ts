import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { d41AssertWriteOrigin, d41ClientIp, d41ConsumeBudgets, d41InTransaction, d41WithConnection, d41Hash } from "./miban-architecture-d41-security";

export const D41_ERROR_BODY_LIMIT = 8192;
const payloadSchema = z.object({ message: z.string().max(1000), stack: z.string().max(3000).optional(), componentStack: z.string().max(2000).optional(), url: z.string().max(1000).optional(), userAgent: z.string().max(500).optional(), timestamp: z.string().max(40).optional() }).strict();
export function d41ErrorMetadata(raw: unknown) {
  const input = payloadSchema.parse(raw);
  // Never persist free text, URL/query, tokens, stack, client timestamp or IP in console logs.
  return { kind: /chunk|importing a module|dynamically imported module/i.test(input.message) ? "resource-load" : "client-runtime", fingerprint: d41Hash(input.message).slice(0, 24), observedAtMs: Date.now() };
}
export const d41ErrorPreflight: RequestHandler = (req, res, next) => {
  try {
    d41AssertWriteOrigin(req);
    if (!req.is("application/json") || (req.headers["content-encoding"] && req.headers["content-encoding"] !== "identity")) { res.status(415).json({ error: "仅接受未压缩JSON" }); return; }
    const length = req.headers["content-length"];
    if (length && (!/^[0-9]+$/.test(length) || BigInt(length) > BigInt(D41_ERROR_BODY_LIMIT))) { res.status(413).json({ error: "错误上报请求过大" }); return; }
    next();
  } catch { res.status(403).json({ error: "错误上报来源未通过" }); }
};
export const d41ErrorRateLimit: RequestHandler = async (req, res, next) => {
  try {
    await d41WithConnection(conn => d41InTransaction(conn, tx => d41ConsumeBudgets(tx, [
      { scope: "error-peer-minute", subject: d41ClientIp(req), windowMs: 60000, limit: 5 },
      { scope: "error-service-minute", subject: "all", windowMs: 60000, limit: 100 },
      { scope: "error-service-day", subject: "all", windowMs: 86400000, limit: 1000 },
    ])));
    next();
  } catch (error) { res.status(error instanceof TRPCError && error.code === "TOO_MANY_REQUESTS" ? 429 : 503).json({ error: "错误上报暂不可用" }); }
};
export function createD41ErrorLogRouter() {
  const routes = express.Router();
  routes.post("/api/log-client-error", d41ErrorPreflight, d41ErrorRateLimit,
    express.json({ limit: D41_ERROR_BODY_LIMIT, strict: true, inflate: false }),
    (req, res) => {
      const parsed = payloadSchema.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ error: "错误上报格式无效" }); return; }
      console.error("[前端错误]", d41ErrorMetadata(parsed.data));
      res.status(202).json({ ok: true });
    });
  const parseError: ErrorRequestHandler = (error, _req, res, _next) => {
    res.status(error?.type === "entity.too.large" ? 413 : 400).json({ error: "错误上报格式或大小无效" });
  };
  routes.use(parseError);
  return routes;
}

import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { User } from "../../drizzle/schema";
import type { TrpcContext } from "./context";
import { getActiveZidingLoginBlock, setCurrentIsGuest } from "../db";
import { assertRootWriteEnvironment } from "./miban-root-write-environment";
import { d07AssertSupportOperation } from "../miban-architecture-d07-security";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

// 慢请求日志：只记录超过 2 秒的请求，用于定位页面卡顿（路径+耗时+结果）。
// 不做周期性输出，避免日志暴涨；隐私字段不输出。
const SLOW_REQUEST_LOG_MS = 2_000;
const logSlowRequest = t.middleware(async ({ path, type, next }) => {
  const startedAt = Date.now();
  try {
    const result = await next();
    const elapsed = Date.now() - startedAt;
    if (elapsed >= SLOW_REQUEST_LOG_MS) console.log(`[慢请求] ${type} ${path} ${elapsed}ms ok`);
    return result;
  } catch (error) {
    const elapsed = Date.now() - startedAt;
    if (elapsed >= SLOW_REQUEST_LOG_MS) console.log(`[慢请求] ${type} ${path} ${elapsed}ms error`);
    throw error;
  }
});

export const router = t.router;
const d07SupportReadonly = t.middleware(({ ctx, type, path, next }) => {
  if (type === "mutation" && (process.env.FAST_PREVIEW === "true" || process.env.PREVIEW_READONLY === "true" || process.env.DEV_BYPASS_AUTH === "true")) assertRootWriteEnvironment();
  try { d07AssertSupportOperation(ctx, type, path); }
  catch { throw new TRPCError({ code: "FORBIDDEN", message: "只读支持会话不能写入或交易，请本人重新登录" }); }
  return next({ ctx });
});

// 在每个请求开始时设置isGuest标记
const setGuestContext = t.middleware(async opts => {
  const { ctx, next } = opts;
  setCurrentIsGuest(ctx.isGuest);
  return next();
});

export const publicProcedure = t.procedure.use(logSlowRequest).use(d07SupportReadonly).use(setGuestContext);

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;


  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  // 管理员在紫鼎会员管理中执行“删除会员”后，该用户不得继续使用已有会话访问受保护功能。
  // 系统超级管理员的代入查看仍保留，以便处理支持与恢复操作。
  if (
    ctx.realUser?.role !== "super_admin" &&
    (await getActiveZidingLoginBlock(ctx.user.id))
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "该账号已被管理员停用，请联系为您开通账号的管理员",
    });
  }

  return next({
    ctx: {
      ...ctx,
      // Real persisted user object unchanged. Historical domains compare runtime
      // role strings beyond the Drizzle enum; this does NOT grant any role.
      user: ctx.user as Omit<User, "role"> & { role: string },
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireUser);

export const adminProcedure = publicProcedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'super_admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);

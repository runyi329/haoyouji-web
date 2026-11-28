import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";
import { HttpError } from "@shared/_core/errors";
import { d07RequestSessions } from "../miban-architecture-d07-sessions";

// Database role values flow through as runtime strings; every operation still
// makes its actual current-role decision in existing guards, not this DTO.
export type RuntimeContextUser = Omit<User, "role"> & { role: string };
export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: RuntimeContextUser | null;
  realUser: RuntimeContextUser | null; // 管理员真实身份（viewAs模式下与user不同）
  isViewingAs: boolean;  // 是否处于身份代入模式
  isGuest: boolean;
  supportSession?: boolean;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // 缺少、过期或已失效的会话可以按匿名请求继续，使 publicProcedure 可访问。
    // 但不能把数据库/认证服务异常伪装成未登录；否则 protectedProcedure 会返回
    // UNAUTHORIZED，前端会把短暂服务故障误判为“登录已过期”。
    if (
      error instanceof HttpError &&
      error.statusCode === 403 &&
      (error.message === "Invalid session cookie" || error.message === "User not found")
    ) {
      user = null;
    } else {
      console.error("[Auth] Authentication context unavailable", {
        event: "authentication_unavailable",
        method: opts.req.method,
      });
      throw new Error("Authentication service temporarily unavailable");
    }
  }

  // 开启 DEV_BYPASS_AUTH 时自动使用测试用户；可通过 DEV_BYPASS_USER_ID
  // 指定真实账户，便于本地按目标权限预览。生产环境不会进入此分支。
  // DEV_FORCE_USER_ID 仅供热预览强制锁定身份，即使浏览器残留了其他账户的令牌也不受影响。
  const canBypass = process.env.NODE_ENV !== 'production' && process.env.DEV_BYPASS_AUTH === 'true';
  const forcedUserId = canBypass ? Number(process.env.DEV_FORCE_USER_ID || 0) : 0;
  if (Number.isInteger(forcedUserId) && forcedUserId > 0) {
    user = await sdk.getCachedUserById(forcedUserId) ?? user;
  }
  // 常规预览下，若请求携带 Authorization header，说明前端已有真实 token，不走 bypass。
  const hasAuthHeader = !!(opts.req.headers.authorization);
  if (canBypass && !forcedUserId && !user && !hasAuthHeader) {
    const configuredUserId = Number(process.env.DEV_BYPASS_USER_ID || 28);
    const configuredUser = Number.isInteger(configuredUserId) && configuredUserId > 0
      ? await sdk.getCachedUserById(configuredUserId)
      : undefined;
    user = configuredUser ?? null;
  }

  const GUEST_USER_ID = 5070293;


  // ===== viewAs 身份代入逻辑 =====
  // 只有 super_admin / admin / parent 才允许身份代入
  // 前端切换视角时，通过请求头 x-view-as-user-id 传入目标用户ID
  let realUser: User | null = user;
  let isViewingAs = false;
  const signedSession = d07RequestSessions.get(opts.req);
  const supportSession = signedSession?.mode === "support_readonly";
  if (supportSession && user) {
    const target = await sdk.getCachedUserById(Number(signedSession.targetUserId));
    if (!target) throw new Error("Support target unavailable");
    user = target;
    isViewingAs = true;
  }

  const viewAsHeader = opts.req.headers['x-view-as-user-id'];
  const viewAsUserIdRaw = Array.isArray(viewAsHeader) ? viewAsHeader[0] : viewAsHeader;
  const viewAsUserId = viewAsUserIdRaw ? parseInt(viewAsUserIdRaw, 10) : null;

  if (
    !supportSession &&
    user &&
    viewAsUserId &&
    !isNaN(viewAsUserId) &&
    viewAsUserId !== user.id &&
    (user.role === 'super_admin' || user.role === 'admin' || user.role === 'parent')
  ) {
    try {
      const targetUser = await sdk.getCachedUserById(viewAsUserId);
      if (targetUser) {
        user = targetUser as User;
        isViewingAs = true;
      }
    } catch (e) {
      // 获取目标用户失败，保持原用户
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    realUser,
    isViewingAs,
    isGuest: user?.id === GUEST_USER_ID,
    supportSession,
  };
}

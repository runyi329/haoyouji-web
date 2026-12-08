import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { ENV } from "./env";
import { d07SecurityConfig } from "../miban-architecture-d07-security";
import { d07SessionService, d07ParseSession, d07RequestSessions, d07ActorSessions, type D07Session } from "../miban-architecture-d07-sessions";

// Utility function
const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

export type SessionPayload = {
  userId: string;
  appId: string;
  name: string;
  session?: D07Session;
};

type CachedUser = {
  user: User;
  expiresAt: number;
  lastSignedInWriteAt: number;
};

class SDKServer {
  // 身份代入目标可短时复用，避免管理员连续切换页面时重复读取同一用户；
  // 实际登录用户仍逐请求从数据库读取，确保角色/锁定状态立即生效。
  private readonly userCache = new Map<number, CachedUser>();
  private readonly userCacheTtlMs = 15_000;
  private readonly lastSignedInWriteIntervalMs = 5 * 60_000;

  private pruneUserCache(now: number) {
    if (this.userCache.size < 2_048) return;
    for (const [id, entry] of this.userCache) {
      if (entry.expiresAt <= now) this.userCache.delete(id);
    }
  }

  async getCachedUserById(userId: number): Promise<User | undefined> {
    const now = Date.now();
    const cached = this.userCache.get(userId);
    if (cached && cached.expiresAt > now) return cached.user;

    this.pruneUserCache(now);
    const user = await db.getUserById(userId);
    if (!user) return undefined;
    this.userCache.set(userId, {
      user,
      expiresAt: now + this.userCacheTtlMs,
      // 首次加载可立即记录；后续请求在限频窗口内不再等待写操作。
      lastSignedInWriteAt: 0,
    });
    return user;
  }

  private cacheUser(user: User) {
    const now = Date.now();
    const prior = this.userCache.get(user.id);
    this.userCache.set(user.id, {
      user,
      expiresAt: now + this.userCacheTtlMs,
      lastSignedInWriteAt: prior?.lastSignedInWriteAt ?? 0,
    });
  }

  private refreshLastSignedIn(userId: number) {
    const now = Date.now();
    const cached = this.userCache.get(userId);
    if (!cached || now - cached.lastSignedInWriteAt < this.lastSignedInWriteIntervalMs) return;
    cached.lastSignedInWriteAt = now;
    // 活跃标记是辅助信息，不应阻塞受保护页面的读取路径。
    void db.updateUserLastSignedIn(userId, new Date(now)).catch((error) => {
      console.warn('[Auth] Failed to refresh last signed-in timestamp');
    });
  }

  private parseCookies(cookieHeader: string | undefined) {
    if (!cookieHeader) {
      return new Map<string, string>();
    }

    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }

  private getSessionSecret() {
    return new TextEncoder().encode(d07SecurityConfig().secret);
  }

  /**
   * Create a session token for a user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(
    userId: string,
    options: { expiresInMs?: number; name?: string; password?: string } = {}
  ): Promise<string> {
    d07SecurityConfig(); // reject key/bypass failures BEFORE session persistence
    const session = options.password !== undefined
      ? await d07SessionService.issuePassword(userId, options.password, (await import("../auth")).verifyPassword, options.expiresInMs)
      : await d07SessionService.issueNative(userId, options.expiresInMs);
    return this.signSession(
      {
        userId,
        appId: "local-app",
        name: options.name || "",
        session,
      },
      options
    );
  }

  async signSession(
    payload: SessionPayload,
    options: { expiresInMs?: number } = {}
  ): Promise<string> {
    if (!payload.session || !d07ParseSession(payload.session)) throw new Error("D07: persistent session required");
    return new SignJWT({ ...payload.session, appId: payload.appId, name: payload.name })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt(Math.floor(payload.session.issuedAtMs / 1000))
      .setExpirationTime(Math.floor(payload.session.expiresAtMs / 1000))
      .sign(this.getSessionSecret());
  }

  async createParentLoginToken(req: Request, targetUserId: string, password: string): Promise<string> {
    const parent = d07RequestSessions.get(req);
    if (!parent) throw ForbiddenError("Invalid session cookie");
    const session = await d07SessionService.issueParentLogin(parent, targetUserId, password, (await import("../auth")).verifyPassword);
    return this.signSession({ userId: session.userId, appId: "local-app", name: "", session });
  }

  async createSupportSessionToken(req: Request, targetUserId: string): Promise<string> {
    const parent = d07RequestSessions.get(req);
    if (!parent) throw ForbiddenError("Invalid session cookie");
    const session = await d07SessionService.issueSupport(parent, targetUserId);
    return this.signSession({ userId: session.userId, appId: "local-app", name: "", session });
  }

  /**
   * 超级管理员真实账户切换：目标拿到可完整操作的 native 会话，同时签发一张
   * 绑定管理员原会话的 HttpOnly 返回凭证。调用方负责设置两个 Cookie。
   */
  async createAdminSwitchSessionToken(req: Request, targetUserId: string): Promise<{ targetToken: string; returnProofToken: string }> {
    const parent = d07RequestSessions.get(req);
    if (!parent) throw ForbiddenError("Invalid session cookie");
    const { targetSession, returnProof } = await d07SessionService.issueAdminSwitch(parent, targetUserId);
    return {
      targetToken: await this.signSession({ userId: targetSession.userId, appId: "local-app", name: "", session: targetSession }),
      returnProofToken: await this.signSession({ userId: returnProof.userId, appId: "local-app", name: "", session: returnProof }),
    };
  }

  /** 只有当前目标 native 会话与返回凭证匹配时才恢复管理员原会话。 */
  async returnFromAdminSwitch(req: Request, originalUserId: string): Promise<string> {
    const session = d07RequestSessions.get(req);
    if (!session) throw ForbiddenError("Invalid session cookie");
    const returnProofToken = this.parseCookies(req.headers.cookie).get("d07_native_return");
    const returnProof = await this.verifySession(returnProofToken);
    const native = await d07SessionService.returnFromAdminSwitch(session, originalUserId, returnProof ?? undefined);
    if (!native) throw ForbiddenError("Invalid session cookie");
    return this.signSession({ userId: native.userId, appId: "local-app", name: "", session: native });
  }

  /** 返回凭证只用于服务端校验，绝不作为当前登录身份使用。 */
  async adminSwitchStatus(req: Request) {
    const session = d07RequestSessions.get(req);
    if (!session) return null;
    const returnProofToken = this.parseCookies(req.headers.cookie).get("d07_native_return");
    const returnProof = await this.verifySession(returnProofToken);
    if (!returnProof) return null;
    return d07SessionService.adminSwitchStatus(session, returnProof);
  }

  async preserveNativeReturn(req: Request, res: import("express").Response): Promise<void> {
    const originalToken = this.parseCookies(req.headers.cookie).get(COOKIE_NAME);
    const original = await this.verifySession(originalToken);
    if (!original || original.mode !== "native" || original.sessionId !== d07RequestSessions.get(req)?.sessionId) throw ForbiddenError("Invalid session cookie");
    res.cookie("d07_native_return", originalToken, { ...(await import("./cookies")).getSessionCookieOptions(req), maxAge: 1800000 });
  }

  async returnFromSupport(req: Request, originalUserId: string): Promise<string> {
    const session = d07RequestSessions.get(req);
    if (!session) throw ForbiddenError("Invalid session cookie");
    const originalToken = this.parseCookies(req.headers.cookie).get("d07_native_return");
    const proof = await this.verifySession(originalToken);
    if (!proof) throw ForbiddenError("Invalid session cookie");
    const native = await d07SessionService.returnFromSupport(session, originalUserId, proof);
    if (!native) throw ForbiddenError("Invalid session cookie");
    return this.signSession({ userId: native.userId, appId: "local-app", name: "", session: native });
  }

  async verifySession(
    cookieValue: string | undefined | null
  ): Promise<(D07Session & { appId: string; name: string }) | null> {
    if (!cookieValue) {
      return null;
    }

    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"],
      });
      const { userId, appId, name } = payload as Record<string, unknown>;
      const session = d07ParseSession(payload);

      if (
        !isNonEmptyString(userId) ||
        !isNonEmptyString(appId) ||
        typeof name !== 'string' || !session
      ) {
        console.warn("[Auth] Session payload invalid");
        return null;
      }

      return {
        ...session!,
        userId,
        appId,
        name,
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed");
      return null;
    }
  }

  async authenticateRequest(req: Request): Promise<User> {
    // Browser sessions are server-only. Explicit Bearer is retained for existing API clients;
    // an old versionless JWT is rejected, never upgraded into an unmarked native session.
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionCookie = cookies.get(COOKIE_NAME);
    if (!sessionCookie && req.headers.authorization?.startsWith("Bearer ")) sessionCookie = req.headers.authorization.slice(7);
    const session = await this.verifySession(sessionCookie);

    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }

    try { await d07SessionService.validate(session); }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === "FORBIDDEN") throw ForbiddenError("Invalid session cookie");
      throw error;
    }
    d07RequestSessions.set(req, session);
    const sessionUserId = Number(session.userId);
    if (!Number.isSafeInteger(sessionUserId) || sessionUserId <= 0) throw ForbiddenError("Invalid session cookie");
    let user: User | undefined;
    try {
      user = await db.getUserById(sessionUserId);
      if (user) this.cacheUser(user);
    } catch (e: any) {
      console.error('[Auth] User lookup unavailable');
      throw e;
    }

    if (!user) {
      throw ForbiddenError("User not found");
    }

    if (session.mode === "native") this.refreshLastSignedIn(user.id);
    d07ActorSessions.set(user, session);

    return user;
  }
}

export const sdk = new SDKServer();

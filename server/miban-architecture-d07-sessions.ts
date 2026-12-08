import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { ONE_YEAR_MS } from "@shared/const";
import { D07_AUTH_DDL } from "./miban-architecture-d07-schema";

/** Native/password sessions follow the product's long-lived login; support sessions stay short. */
export const D07_NATIVE_SESSION_TTL_MS = ONE_YEAR_MS;
export const D07_SUPPORT_SESSION_TTL_MS = 1800000;
/** 管理员真实账户切换的返回凭证有效期；足够完成一次工作，又不会长期留在浏览器。 */
export const D07_ADMIN_SWITCH_TTL_MS = 8 * 60 * 60 * 1000;

export type D07Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D07Connection = D07Executor & { beginTransaction(): Promise<void>; commit(): Promise<void>; rollback(): Promise<void>; release?: () => void; end?: () => Promise<void> };
export type D07Session = { userId: string; sessionVersion: string; sessionId: string; mode: "native" | "support_readonly"; targetUserId?: string; parentSessionId?: string; adminReturnProof?: boolean; issuedAtMs: number; expiresAtMs: number };
export type D07Actor = { id: string; role: string; passwordHash: string | null; name: string | null; username: string | null; isLocked: unknown };
const deny: () => never = () => { throw new TRPCError({ code: "FORBIDDEN", message: "当前真实账户会话或支持权限不可用，请本人重新登录" }); };
const id = (value: string) => { if (!/^[1-9]\d{0,19}$/.test(value)) deny(); return value; };
const version = (value: unknown): string => { if (typeof value !== "string" || !/^[1-9]\d{0,19}$/.test(value) || BigInt(value) > BigInt("18446744073709551615")) throw new Error("D07 invalid session version evidence"); return value; };
const ms = (value: number) => { if (!Number.isSafeInteger(value) || value < 0) throw new Error("D07 invalid epoch milliseconds"); return value; };
async function rows(ex: D07Executor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await ex.execute(sql, values);
  if (!Array.isArray(result)) throw new Error("D07 invalid SQL read evidence");
  return result;
}
async function close(ex: D07Connection) { if (ex.release) ex.release(); else if (ex.end) await ex.end(); }
async function current(ex: D07Executor, userId: string, lock = false): Promise<D07Actor> {
  const found = await rows(ex, `SELECT CAST(id AS CHAR) AS id,role,passwordHash,name,username,isLocked FROM users WHERE id=? LIMIT 1${lock ? " FOR UPDATE" : ""}`, [id(userId)]);
  if (found.length !== 1 || found[0].id !== userId || ![0, "0", false].includes(found[0].isLocked)) deny();
  return found[0];
}
async function checkSupport(ex: D07Executor, actor: D07Actor, targetId: string, lock = false) {
  const target = await current(ex, targetId, lock);
  if (actor.role === "super_admin") return target;
  if (actor.role !== "parent" || target.role !== "baby") deny();
  const links = await rows(ex, `SELECT CAST(userId AS CHAR) AS userId FROM special_kids WHERE parentUserId=? AND userId=?${lock ? " LOCK IN SHARE MODE" : ""}`, [actor.id, targetId]);
  if (!links.length) deny();
  return target;
}
export function d07ParseSession(value: unknown): D07Session | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  try {
    if (typeof v.userId !== "string" || typeof v.sessionId !== "string" || !/^[a-f0-9-]{36}$/.test(v.sessionId) || !["native", "support_readonly"].includes(String(v.mode))) return null;
    id(v.userId); version(v.sessionVersion);
    if (typeof v.issuedAtMs !== "number" || typeof v.expiresAtMs !== "number") return null;
    ms(v.issuedAtMs); ms(v.expiresAtMs);
    if (v.expiresAtMs <= v.issuedAtMs || v.expiresAtMs - v.issuedAtMs > D07_NATIVE_SESSION_TTL_MS) return null;
    if (v.mode === "support_readonly") {
      if (typeof v.targetUserId !== "string" || typeof v.parentSessionId !== "string" || !/^[a-f0-9-]{36}$/.test(v.parentSessionId)) return null;
      id(v.targetUserId);
      if (v.targetUserId === v.userId) return null;
      if (v.adminReturnProof != null && v.adminReturnProof !== true) return null;
      if (v.expiresAtMs - v.issuedAtMs > (v.adminReturnProof === true ? D07_ADMIN_SWITCH_TTL_MS : D07_SUPPORT_SESSION_TTL_MS)) return null;
    } else if (v.targetUserId != null || v.parentSessionId != null || v.adminReturnProof != null) return null;
    return v as unknown as D07Session;
  } catch { return null; }
}

/** Called only by authorized migration preflight, outside all business transactions. */
export async function d07PrepareInfrastructure(ex: D07Executor) { for (const ddl of D07_AUTH_DDL) await ex.execute(ddl, []); }
export async function d07CheckInfrastructure(ex: D07Executor) {
  await ex.execute("SELECT user_id,version,changed_at_ms FROM d07_auth_versions LIMIT 0", []);
  await ex.execute("SELECT session_id,user_id,version,mode,target_user_id,parent_session_id,issued_at_ms,expires_at_ms,revoked_at_ms FROM d07_auth_devices LIMIT 0", []);
}
export async function d07ValidateSessionInExecutor(ex: D07Executor, session: D07Session, now = Date.now(), lock = false): Promise<D07Actor> {
  if (!d07ParseSession(session) || session.expiresAtMs <= ms(now) || session.issuedAtMs > now) deny();
  const actor = await current(ex, session.userId, lock);
  const versions = await rows(ex, `SELECT CAST(version AS CHAR) AS version FROM d07_auth_versions WHERE user_id=?${lock ? " FOR UPDATE" : ""}`, [session.userId]);
  if (versions.length !== 1 || version(versions[0].version) !== session.sessionVersion) deny();
  const devices = await rows(ex, `SELECT session_id,user_id,CAST(version AS CHAR) AS version,mode,target_user_id,parent_session_id,issued_at_ms,expires_at_ms,revoked_at_ms FROM d07_auth_devices WHERE session_id=?${lock ? " FOR UPDATE" : ""}`, [session.sessionId]);
  const d = devices[0];
  if (devices.length !== 1 || d.revoked_at_ms != null || d.user_id !== session.userId || d.version !== session.sessionVersion || d.mode !== session.mode || (d.target_user_id ?? undefined) !== session.targetUserId || (d.parent_session_id ?? undefined) !== session.parentSessionId || Number(d.issued_at_ms) !== session.issuedAtMs || Number(d.expires_at_ms) !== session.expiresAtMs) deny();
  if (session.mode === "support_readonly") {
    const parents = await rows(ex, `SELECT session_id,user_id,CAST(version AS CHAR) AS version,mode,expires_at_ms,revoked_at_ms FROM d07_auth_devices WHERE session_id=?${lock ? " LOCK IN SHARE MODE" : ""}`, [session.parentSessionId]);
    const parent = parents[0];
    if (parents.length !== 1 || parent.user_id !== session.userId || parent.version !== session.sessionVersion || parent.mode !== "native" || parent.revoked_at_ms != null || Number(parent.expires_at_ms) <= now) deny();
    await checkSupport(ex, actor, session.targetUserId!, lock);
  }
  return actor;
}

export function createD07SessionService(dependencies: { transactionFactory?: () => Promise<D07Connection | null>; now?: () => number; uuid?: () => string } = {}) {
  const factory = dependencies.transactionFactory ?? (async () => (await import("./db")).getDbTransactionConnection() as Promise<D07Connection | null>);
  const now = dependencies.now ?? Date.now;
  async function transaction<T>(work: (ex: D07Connection) => Promise<T>): Promise<T> {
    const ex = await factory(); if (!ex) throw new Error("D07 authentication service unavailable");
    let begun = false; let committing = false;
    try { await ex.beginTransaction(); begun = true; const result = await work(ex); committing = true; await ex.commit(); return result; }
    catch (error) {
      let unknown = committing;
      if (begun) { try { await ex.rollback(); } catch { unknown = true; } }
      if (unknown) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "会话变更结果待核对，请重新登录核对，不要自动重复提交" });
      throw error;
    } finally { await close(ex); }
  }
  async function issue(ex: D07Executor, actorId: string, ttlMs: number, support?: { targetId: string; parentSessionId: string; adminReturnProof?: boolean }, issuedAtMs?: number) {
    const at = ms(issuedAtMs ?? now());
    await ex.execute("INSERT INTO d07_auth_versions (user_id,version,changed_at_ms) VALUES (?,1,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)", [actorId, at]);
    const versions = await rows(ex, "SELECT CAST(version AS CHAR) AS version FROM d07_auth_versions WHERE user_id=? FOR UPDATE", [actorId]);
    if (versions.length !== 1) throw new Error("D07 missing version evidence");
    const session: D07Session = { userId: actorId, sessionVersion: version(versions[0].version), sessionId: (dependencies.uuid ?? randomUUID)(), mode: support ? "support_readonly" : "native", ...(support ? { targetUserId: support.targetId, parentSessionId: support.parentSessionId, ...(support.adminReturnProof ? { adminReturnProof: true } : {}) } : {}), issuedAtMs: at, expiresAtMs: ms(at + ttlMs) };
    if (!d07ParseSession(session)) throw new Error("D07 invalid issued session");
    await ex.execute("INSERT INTO d07_auth_devices (session_id,user_id,version,mode,target_user_id,parent_session_id,issued_at_ms,expires_at_ms) VALUES (?,?,?,?,?,?,?,?)", [session.sessionId, actorId, session.sessionVersion, session.mode, session.targetUserId ?? null, session.parentSessionId ?? null, at, session.expiresAtMs]);
    return session;
  }
  async function bump(ex: D07Executor, userId: string) {
    const at = ms(now());
    await ex.execute("INSERT INTO d07_auth_versions (user_id,version,changed_at_ms) VALUES (?,1,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)", [userId, at]);
    const versions = await rows(ex, "SELECT CAST(version AS CHAR) AS version FROM d07_auth_versions WHERE user_id=? FOR UPDATE", [userId]);
    const old = version(versions[0]?.version); if (old === "18446744073709551615") throw new Error("D07 version exhausted");
    await ex.execute("UPDATE d07_auth_versions SET version=?,changed_at_ms=? WHERE user_id=?", [(BigInt(old) + BigInt(1)).toString(), at, userId]);
    await ex.execute("UPDATE d07_auth_devices SET revoked_at_ms=? WHERE user_id=? AND revoked_at_ms IS NULL", [at, userId]);
  }
  return {
    issueNative: (userId: string, ttlMs = D07_NATIVE_SESSION_TTL_MS) => transaction(async ex => { await current(ex, id(userId), true); return issue(ex, userId, Math.min(Math.max(ttlMs, 1000), D07_NATIVE_SESSION_TTL_MS)); }),
    issuePassword: (userId: string, password: string, verify: (password: string, hash: string) => Promise<boolean>, ttlMs = D07_NATIVE_SESSION_TTL_MS) => transaction(async ex => {
      const actor = await current(ex, id(userId), true);
      if (!actor.passwordHash || !await verify(password, actor.passwordHash)) deny();
      return issue(ex, userId, Math.min(Math.max(ttlMs, 1000), D07_NATIVE_SESSION_TTL_MS));
    }),
    issueParentLogin: (session: D07Session, targetId: string, password: string, verify: (password: string, hash: string) => Promise<boolean>) => transaction(async ex => {
      const child = await d07ValidateSessionInExecutor(ex, session, now(), true);
      const parent = await current(ex, id(targetId), true);
      if (session.mode !== "native" || child.role !== "baby" || parent.role !== "parent") deny();
      const links = await rows(ex, "SELECT CAST(userId AS CHAR) AS userId FROM special_kids WHERE parentUserId=? AND userId=? LOCK IN SHARE MODE", [targetId, child.id]);
      if (!links.length || !parent.passwordHash || !await verify(password, parent.passwordHash)) deny();
      return issue(ex, parent.id, D07_NATIVE_SESSION_TTL_MS);
    }),
    issueSupport: (parent: D07Session, targetId: string) => transaction(async ex => {
      const actor = await d07ValidateSessionInExecutor(ex, parent, now(), true);
      if (parent.mode !== "native") deny();
      await checkSupport(ex, actor, id(targetId), true);
      return issue(ex, actor.id, Math.min(D07_SUPPORT_SESSION_TTL_MS, parent.expiresAtMs - now()), { targetId, parentSessionId: parent.sessionId });
    }),
    /**
     * 超级管理员正式登录目标用户：目标获得真实 native 会话，返回凭证是绑定
     * 管理员原会话与目标用户的短时 support_readonly 会话，仅用于安全退回。
     * 两张设备记录在同一事务内签发，避免出现“切过去却回不来”的半成品状态。
     */
    issueAdminSwitch: (parent: D07Session, targetId: string) => transaction(async ex => {
      const actor = await d07ValidateSessionInExecutor(ex, parent, now(), true);
      if (parent.mode !== "native" || actor.role !== "super_admin") deny();
      const target = await current(ex, id(targetId), true);
      if (target.role === "super_admin") deny();
      const at = ms(now());
      const remaining = parent.expiresAtMs - at;
      if (remaining <= 0) deny();
      const targetSession = await issue(ex, target.id, D07_NATIVE_SESSION_TTL_MS, undefined, at);
      const returnProof = await issue(ex, actor.id, Math.min(D07_ADMIN_SWITCH_TTL_MS, remaining), {
        targetId: target.id,
        parentSessionId: parent.sessionId,
        adminReturnProof: true,
      }, at);
      return { targetSession, returnProof };
    }),
    /** 仅当当前 native 会话与返回凭证精确匹配时，恢复管理员原会话并撤销本次目标会话。 */
    returnFromAdminSwitch: (session: D07Session, originalUserId: string, returnProof?: D07Session) => transaction(async ex => {
      await d07ValidateSessionInExecutor(ex, session, now(), true);
      if (session.mode !== "native" || session.userId === originalUserId) deny();
      if (!returnProof || returnProof.mode !== "support_readonly" || returnProof.adminReturnProof !== true || returnProof.userId !== originalUserId || returnProof.targetUserId !== session.userId || !returnProof.parentSessionId) deny();
      await d07ValidateSessionInExecutor(ex, returnProof, now(), true);
      const parents = await rows(ex, `SELECT session_id,user_id,CAST(version AS CHAR) AS version,mode,issued_at_ms,expires_at_ms,revoked_at_ms FROM d07_auth_devices WHERE session_id=? FOR UPDATE`, [returnProof.parentSessionId]);
      const parentRow = parents[0];
      if (parents.length !== 1 || parentRow.user_id !== originalUserId || parentRow.mode !== "native" || parentRow.revoked_at_ms != null) deny();
      const parent: D07Session = {
        userId: String(parentRow.user_id),
        sessionVersion: version(parentRow.version),
        sessionId: String(parentRow.session_id),
        mode: "native",
        issuedAtMs: Number(parentRow.issued_at_ms),
        expiresAtMs: Number(parentRow.expires_at_ms),
      };
      const parentActor = await d07ValidateSessionInExecutor(ex, parent, now(), true);
      if (parentActor.role !== "super_admin") deny();
      const at = ms(now());
      await ex.execute("UPDATE d07_auth_devices SET revoked_at_ms=? WHERE session_id=? AND user_id=? AND revoked_at_ms IS NULL", [at, session.sessionId, session.userId]);
      await ex.execute("UPDATE d07_auth_devices SET revoked_at_ms=? WHERE session_id=? AND user_id=? AND revoked_at_ms IS NULL", [at, returnProof.sessionId, returnProof.userId]);
      return parent;
    }),
    /** 返回凭证是否仍有效；查询不产生副作用，用于决定是否展示“返回管理账户”悬浮条。 */
    adminSwitchStatus: (session: D07Session, returnProof?: D07Session) => transaction(async ex => {
      if (session.mode !== "native" || !returnProof || returnProof.mode !== "support_readonly" || returnProof.adminReturnProof !== true || returnProof.userId === session.userId || returnProof.targetUserId !== session.userId) return null;
      try {
        await d07ValidateSessionInExecutor(ex, session, now(), false);
        await d07ValidateSessionInExecutor(ex, returnProof, now(), false);
        const admin = await current(ex, returnProof.userId);
        const target = await current(ex, session.userId);
        if (admin.role !== "super_admin") return null;
        return {
          active: true as const,
          admin: { id: Number(admin.id), username: admin.username, name: admin.name },
          target: { id: Number(target.id), username: target.username, name: target.name },
          expiresAtMs: returnProof.expiresAtMs,
        };
      } catch {
        return null;
      }
    }),
    returnFromSupport: (session: D07Session, originalUserId: string, nativeProof?: D07Session) => transaction(async ex => {
      await d07ValidateSessionInExecutor(ex, session, now(), true);
      if (session.mode !== "support_readonly" || session.userId !== originalUserId || !nativeProof || nativeProof.mode !== "native" || nativeProof.userId !== originalUserId || nativeProof.sessionId !== session.parentSessionId) deny();
      await d07ValidateSessionInExecutor(ex, nativeProof, now(), true);
      await ex.execute("UPDATE d07_auth_devices SET revoked_at_ms=? WHERE session_id=? AND user_id=?", [ms(now()), session.sessionId, session.userId]);
      return nativeProof; // restore existing original device; never elevate a support token alone
    }),
    revokeDevice: (session: D07Session, sessionId = session.sessionId) => transaction(async ex => {
      await d07ValidateSessionInExecutor(ex, session, now(), true);
      if (session.mode !== "native" && sessionId !== session.sessionId) deny();
      const owned = await rows(ex, "SELECT session_id FROM d07_auth_devices WHERE session_id=? AND user_id=? FOR UPDATE", [sessionId, session.userId]);
      if (owned.length !== 1) deny();
      await ex.execute("UPDATE d07_auth_devices SET revoked_at_ms=? WHERE (session_id=? OR parent_session_id=?) AND user_id=? AND revoked_at_ms IS NULL", [ms(now()), sessionId, sessionId, session.userId]);
      return { success: true } as const;
    }),
    logoutAll: (session: D07Session) => transaction(async ex => {
      await d07ValidateSessionInExecutor(ex, session, now(), true); if (session.mode !== "native") deny();
      await bump(ex, session.userId); return { success: true } as const;
    }),
    changePassword: (session: D07Session, currentPassword: string, newHash: string, verify: (password: string, hash: string) => Promise<boolean>) => transaction(async ex => {
      const actor = await d07ValidateSessionInExecutor(ex, session, now(), true);
      if (session.mode !== "native" || !actor.passwordHash || !await verify(currentPassword, actor.passwordHash)) deny();
      await ex.execute("UPDATE users SET passwordHash=? WHERE id=?", [newHash, actor.id]);
      await bump(ex, actor.id); return { success: true } as const;
    }),
    resetPassword: (session: D07Session, targetId: string, newHash: string) => transaction(async ex => {
      const actor = await d07ValidateSessionInExecutor(ex, session, now(), true);
      if (session.mode !== "native" || actor.role !== "super_admin") deny();
      await current(ex, id(targetId), true);
      await ex.execute("UPDATE users SET passwordHash=? WHERE id=?", [newHash, targetId]);
      await bump(ex, targetId); return { success: true } as const;
    }),
    validate: (session: D07Session) => transaction(ex => d07ValidateSessionInExecutor(ex, session, now(), true)),
    listDevices: (session: D07Session) => transaction(async ex => {
      await d07ValidateSessionInExecutor(ex, session, now(), true); if (session.mode !== "native") deny();
      const devices = await rows(ex, "SELECT session_id,mode,issued_at_ms,expires_at_ms,revoked_at_ms FROM d07_auth_devices WHERE user_id=? ORDER BY issued_at_ms DESC LIMIT 100", [session.userId]);
      return devices.map(d => ({ sessionId: String(d.session_id), mode: String(d.mode), issuedAtMs: Number(d.issued_at_ms), expiresAtMs: Number(d.expires_at_ms), revokedAtMs: d.revoked_at_ms == null ? null : Number(d.revoked_at_ms), current: d.session_id === session.sessionId }));
    }),
  };
}
export const d07SessionService = createD07SessionService();
export const d07RequestSessions = new WeakMap<object, D07Session>();
export function d07RequireRequestSession(req: object): D07Session { const session = d07RequestSessions.get(req); if (!session) deny(); return session; }
/** Request-local association only; durable versions/devices remain the single source. */
export const d07ActorSessions = new WeakMap<object, D07Session>();
export async function d07RecheckActorSession(ex: D07Executor, actor: { id: number }) {
  const session = d07ActorSessions.get(actor);
  if (!session) return; // internal/isolated actor callers still use their original authorization
  if (session.mode !== "native" || session.userId !== String(actor.id)) deny();
  await d07ValidateSessionInExecutor(ex, session, Date.now(), true);
}

import { describe, expect, it, beforeEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";

const state = vi.hoisted(() => ({ users: new Map<string, any>(), versions: new Map<string, string>(), devices: new Map<string, any>(), sql: [] as string[], down: false }));
vi.mock("./db", () => {
  const execute = async (sql: string, v: any[] = []) => {
    state.sql.push(sql); if (state.down) throw new Error("private DB failure token=DO_NOT_LOG");
    if (sql.includes("FROM users")) return [[state.users.get(v[0])].filter(Boolean), []];
    if (sql.startsWith("INSERT INTO d07_auth_versions")) { if (!state.versions.has(v[0])) state.versions.set(v[0], "1"); return [{}, []]; }
    if (sql.includes("FROM d07_auth_versions")) return [state.versions.has(v[0]) ? [{ version: state.versions.get(v[0]) }] : [], []];
    if (sql.startsWith("INSERT INTO d07_auth_devices")) { state.devices.set(v[0], { session_id: v[0], user_id: v[1], version: v[2], mode: v[3], target_user_id: v[4], parent_session_id: v[5], issued_at_ms: v[6], expires_at_ms: v[7], revoked_at_ms: null }); return [{}, []]; }
    if (sql.includes("FROM d07_auth_devices")) return [[state.devices.get(v[0])].filter(Boolean), []];
    if (sql.startsWith("UPDATE d07_auth_devices")) { const device = state.devices.get(v[1]); if (device?.user_id === v[2]) device.revoked_at_ms = v[0]; return [{}, []]; }
    throw new Error(`Unexpected integration SQL: ${sql}`);
  };
  return { getDbTransactionConnection: async () => ({ execute, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {} }), getUserById: async (id: number) => { if (state.down) throw new Error("private DB failure token=DO_NOT_LOG"); const user = state.users.get(String(id)); return user ? { ...user, id } : undefined; }, updateUserLastSignedIn: async () => {}, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} };
});
import { sdk } from "./_core/sdk";
import { createContext } from "./_core/context";
import { router, publicProcedure } from "./_core/trpc";
import { getSessionCookieOptions } from "./_core/cookies";
import { d07RequestSessions, d07ActorSessions, d07RecheckActorSession } from "./miban-architecture-d07-sessions";
import { assertMibanExecutionIdentity } from "./miban-execution-identity";

const secret = "d07-test-explicit-only-key-1234567890";
function req(token?: string, extra: Record<string, any> = {}) { return { headers: token ? { cookie: `app_session_id=${token}` } : {}, path: "/api/trpc", method: "GET", protocol: "https", secure: true, ...extra } as any; }
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("JWT_SECRET", secret); vi.stubEnv("AUTH_TRUSTED_ORIGINS", "https://shop.example"); vi.stubEnv("DEV_BYPASS_AUTH", "false"); vi.stubEnv("FAST_PREVIEW", "false"); vi.stubEnv("ENABLE_DEBUG_ENDPOINTS", "false"); vi.stubEnv("USE_DEV_DB", "false"); vi.stubEnv("DEV_FORCE_USER_ID", ""); vi.stubEnv("DEV_BYPASS_USER_ID", "");
  state.users = new Map([["1", { id: "1", role: "super_admin", passwordHash: "hidden", name: "real", username: "real", isLocked: 0 }], ["2", { id: "2", role: "parent", passwordHash: "hidden2", name: "target", username: "target", isLocked: 0 }]]); state.versions.clear(); state.devices.clear(); state.sql = []; state.down = false;
});

describe("D07 isolated staged SDK/context/cookies/tRPC integration", () => {
  it("creates and verifies real HS256 JWT with persisted version and native mode", async () => {
    const token = await sdk.createSessionToken("1"); const claims = await sdk.verifySession(token); expect(claims).toMatchObject({ userId: "1", sessionVersion: "1", mode: "native" }); expect(state.devices.size).toBe(1);
  });
  it("does not authenticate an old validly signed versionless ordinary target JWT", async () => {
    const old = await new SignJWT({ userId: "2", appId: "local-app", name: "" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(new TextEncoder().encode(secret)); expect(await sdk.verifySession(old)).toBeNull();
    await expect(sdk.authenticateRequest(req(old))).rejects.toThrow("Invalid session cookie");
  });
  it("does not permit signSession to mint an unpersisted generic target token", async () => await expect(sdk.signSession({ userId: "2", appId: "local-app", name: "" })).rejects.toThrow("persistent session required"));
  it("cookie takes precedence over stale JS Bearer to avoid legitimate-account silent lockout", async () => {
    const token = await sdk.createSessionToken("1"); const request = req(token); request.headers.authorization = "Bearer invalid-old-local-token"; expect((await sdk.authenticateRequest(request)).id).toBe(1);
  });
  it("constructs support context with real operator and target marker from signed token", async () => {
    const native = await sdk.createSessionToken("1"); const source = req(native); await sdk.authenticateRequest(source); const support = await sdk.createSupportSessionToken(source, "2"); const claims = await sdk.verifySession(support); expect(claims).toMatchObject({ userId: "1", targetUserId: "2", mode: "support_readonly" });
    const ctx = await createContext({ req: req(support), res: {} as any }); expect(ctx.realUser?.id).toBe(1); expect(ctx.user?.id).toBe(2); expect(ctx.isViewingAs).toBe(true); expect(ctx.supportSession).toBe(true); expect(() => assertMibanExecutionIdentity(ctx)).toThrow();
  });
  it("admin native login creates a true target identity instead of a read-only view-as session", async () => {
    const targetNative = await sdk.createSessionToken("2");
    const claims = await sdk.verifySession(targetNative);
    expect(claims).toMatchObject({ userId: "2", mode: "native" });
    const ctx = await createContext({ req: req(targetNative), res: {} as any });
    expect(ctx.user?.id).toBe(2);
    expect(ctx.realUser?.id).toBe(2);
    expect(ctx.isViewingAs).toBe(false);
    expect(ctx.supportSession).toBe(false);
    expect(() => assertMibanExecutionIdentity(ctx)).not.toThrow();
    const calls = router({ lookup: publicProcedure.query(() => true) }).createCaller(ctx);
    await expect(calls.lookup()).resolves.toBe(true);
  });
  it("real tRPC middleware blocks public mutations and unreviewed support queries", async () => {
    const native = await sdk.createSessionToken("1"); const source = req(native); await sdk.authenticateRequest(source); const support = await sdk.createSupportSessionToken(source, "2"); const ctx = await createContext({ req: req(support), res: {} as any });
    let writes = 0; const calls = router({ change: publicProcedure.mutation(() => { writes++; return true; }), lookup: publicProcedure.query(() => true), auth: router({ me: publicProcedure.query(({ ctx }) => ctx.user), logout: publicProcedure.mutation(() => true) }) }).createCaller(ctx);
    await expect(calls.change()).rejects.toThrow("只读支持"); await expect(calls.lookup()).rejects.toThrow(); expect(writes).toBe(0); await expect(calls.auth.me()).resolves.toMatchObject({ id: 2 }); await expect(calls.auth.logout()).resolves.toBe(true);
  });
  it("support token alone cannot restore admin; original HttpOnly native proof restores same device", async () => {
    const native = await sdk.createSessionToken("1"); const source = req(native); await sdk.authenticateRequest(source);
    const cookie = vi.fn(); await sdk.preserveNativeReturn(source, { cookie } as any);
    expect(cookie.mock.calls[0][0]).toBe("d07_native_return"); expect(cookie.mock.calls[0][2]).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax" });
    const support = await sdk.createSupportSessionToken(source, "2"); const request = req(support); await sdk.authenticateRequest(request);
    await expect(sdk.returnFromSupport(request, "1")).rejects.toThrow("Invalid session cookie");
    request.headers.cookie += `; d07_native_return=${native}`;
    const back = await sdk.returnFromSupport(request, "1"); const claims = await sdk.verifySession(back); expect(claims?.mode).toBe("native"); expect(claims?.sessionId).toBe((await sdk.verifySession(native))?.sessionId);
  });
  it("already revoked device fails SDK authentication rather than retaining cached role", async () => {
    const token = await sdk.createSessionToken("1"); const request = req(token); await sdk.authenticateRequest(request); const session = d07RequestSessions.get(request)!; state.devices.get(session.sessionId).revoked_at_ms = Date.now(); await expect(sdk.authenticateRequest(req(token))).rejects.toThrow("Invalid session cookie");
  });
  it("rechecks session version inside the same borrowed business executor", async () => {
    const token = await sdk.createSessionToken("1"); const request = req(token); const actor = await sdk.authenticateRequest(request); expect(d07ActorSessions.get(actor)).toBeDefined(); state.versions.set("1", "2");
    const calls: string[] = []; const executor = { execute: async (sql: string) => { calls.push(sql); if (sql.includes("FROM users")) return [[state.users.get("1")], []]; if (sql.includes("FROM d07_auth_versions")) return [[{ version: "2" }], []]; throw new Error("must fail before business locks"); } };
    await expect(d07RecheckActorSession(executor, actor)).rejects.toThrow(); expect(calls.every(sql => sql.includes("FOR UPDATE"))).toBe(true); expect(calls.some(sql => sql.includes("supplier"))).toBe(false);
  });
  it("missing/expired cookie remains public anonymous but DB outage is not anonymous", async () => {
    expect((await createContext({ req: req(), res: {} as any })).user).toBeNull(); const token = await sdk.createSessionToken("1"); state.down = true; await expect(createContext({ req: req(token), res: {} as any })).rejects.toThrow("temporarily unavailable");
  });
  it("WeChat and ordinary requests both receive HttpOnly HTTPS Lax host-only cookie", () => {
    expect(getSessionCookieOptions(req(undefined, { headers: { "user-agent": "MicroMessenger", host: "evil.example", "x-forwarded-proto": "http" } }))).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  });
  it("authentication logs never include token fragments or raw database messages", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {}); const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try { await sdk.verifySession("AUTH_TOKEN_SENTINEL.secret.signature"); const token = await sdk.createSessionToken("1"); state.down = true; await expect(createContext({ req: req(token), res: {} as any })).rejects.toThrow(); const log = JSON.stringify([...warn.mock.calls, ...error.mock.calls]); expect(log).not.toContain("AUTH_TOKEN_SENTINEL"); expect(log).not.toContain("DO_NOT_LOG"); } finally { warn.mockRestore(); error.mockRestore(); }
  });
  it("tampered support target claims fail the actual JWT verification", async () => {
    const token = await sdk.createSessionToken("1"); const parts = token.split("."); const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString()); payload.mode = "support_readonly"; payload.targetUserId = "2"; payload.parentSessionId = randomUUID(); parts[1] = Buffer.from(JSON.stringify(payload)).toString("base64url"); expect(await sdk.verifySession(parts.join("."))).toBeNull();
  });
});

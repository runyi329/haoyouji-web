import { describe, expect, it, vi, beforeEach } from "vitest";
import { d07SecurityConfig, d07AssertWriteSource, d07MintCsrf, d07VerifyCsrf, d07CookieOptions, d07SafeLogUrl, d07AssertSupportOperation } from "./miban-architecture-d07-security";
import { createD07SessionService, d07ParseSession, d07CheckInfrastructure, d07PrepareInfrastructure, D07_NATIVE_SESSION_TTL_MS, D07_ADMIN_SWITCH_TTL_MS, type D07Session, type D07Connection } from "./miban-architecture-d07-sessions";

const config = d07SecurityConfig({ NODE_ENV: "production", JWT_SECRET: "d07-test-secret-not-production-1234567890", AUTH_TRUSTED_ORIGINS: "https://shop.example" });
const at = 1795850000000;
const ids = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
  "66666666-6666-4666-8666-666666666666",
];
// SQL state fixture, not auth mocks: every new validator/guard and transaction service runs unmodified.
class D07SqlFixture implements D07Connection {
  users = new Map<string, any>([["1", { id: "1", role: "super_admin", passwordHash: "hash1", name: "real", username: "real", isLocked: 0 }], ["2", { id: "2", role: "parent", passwordHash: "hash2", name: "target", username: "target", isLocked: 0 }], ["3", { id: "3", role: "baby", passwordHash: "hash3", name: "child", username: "child", isLocked: 0 }]]);
  versions = new Map<string, string>(); devices = new Map<string, any>(); links = new Set(["2:3"]);
  log: string[] = []; snapshot: any; failAt = ""; unknownCommit = false;
  async beginTransaction() { this.log.push("BEGIN"); this.snapshot = { users: structuredClone(this.users), versions: structuredClone(this.versions), devices: structuredClone(this.devices) }; }
  async commit() { this.log.push("COMMIT"); if (this.unknownCommit) throw new Error("socket lost"); }
  async rollback() { this.log.push("ROLLBACK"); if (!this.unknownCommit) Object.assign(this, this.snapshot); }
  release() { this.log.push("RELEASE"); }
  async execute(sql: string, v: any[] = []): Promise<any> {
    this.log.push(sql);
    if (this.failAt && sql.includes(this.failAt)) throw new Error("injected SQL failure");
    if (sql.includes("FROM users")) return [[this.users.get(v[0])].filter(Boolean), []];
    if (sql.includes("FROM special_kids")) return [this.links.has(`${v[0]}:${v[1]}`) ? [{ userId: v[1] }] : [], []];
    if (sql.startsWith("INSERT INTO d07_auth_versions")) { if (!this.versions.has(v[0])) this.versions.set(v[0], "1"); return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith("SELECT") && sql.includes("FROM d07_auth_versions")) return [sql.includes("LIMIT 0") ? [] : this.versions.has(v[0]) ? [{ version: this.versions.get(v[0]) }] : [], []];
    if (sql.startsWith("INSERT INTO d07_auth_devices")) {
      this.devices.set(v[0], { session_id: v[0], user_id: v[1], version: v[2], mode: v[3], target_user_id: v[4], parent_session_id: v[5], issued_at_ms: v[6], expires_at_ms: v[7], revoked_at_ms: null });
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith("SELECT") && sql.includes("FROM d07_auth_devices")) {
      if (sql.includes("LIMIT 0")) return [[], []];
      if (sql.includes("ORDER BY")) return [[...this.devices.values()].filter(d => d.user_id === v[0]), []];
      const d = this.devices.get(v[0]); return [d && (!sql.includes("AND user_id=?") || d.user_id === v[1]) ? [d] : [], []];
    }
    if (sql.startsWith("UPDATE d07_auth_versions")) { this.versions.set(v[2], v[0]); return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith("UPDATE d07_auth_devices")) {
      for (const d of this.devices.values()) {
        const match = sql.includes("parent_session_id=?") ? ((d.session_id === v[1] || d.parent_session_id === v[2]) && d.user_id === v[3]) : sql.includes("session_id=?") ? d.session_id === v[1] && d.user_id === v[2] : d.user_id === v[1];
        if (match && d.revoked_at_ms == null) d.revoked_at_ms = v[0];
      }
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith("UPDATE users")) { this.users.get(v[1]).passwordHash = v[0]; return [{ affectedRows: 1 }, []]; }
    if (sql.startsWith("CREATE TABLE")) return [{}, []];
    throw new Error(`Unexpected D07 SQL: ${sql}`);
  }
}
function setup() { const db = new D07SqlFixture(); let n = 0; const service = createD07SessionService({ transactionFactory: async () => db, now: () => at, uuid: () => ids[n++ % ids.length] }); return { db, service }; }

describe("D07 production and request source policy", () => {
  it.each([undefined, "", "haoyouji-dev-fallback-secret-2026", "short"])("rejects signing secret %s without fallback", secret => expect(() => d07SecurityConfig({ NODE_ENV: "production", JWT_SECRET: secret, AUTH_TRUSTED_ORIGINS: "https://shop.example" })).toThrow());
  it.each(["DEV_BYPASS_AUTH", "FAST_PREVIEW", "ENABLE_DEBUG_ENDPOINTS", "USE_DEV_DB"])("blocks production bypass %s", key => expect(() => d07SecurityConfig({ NODE_ENV: "production", JWT_SECRET: config.secret, AUTH_TRUSTED_ORIGINS: "https://shop.example", [key]: "true" })).toThrow());
  it.each(["DEV_FORCE_USER_ID", "DEV_BYPASS_USER_ID"])("blocks production forced identity %s", key => expect(() => d07SecurityConfig({ NODE_ENV: "production", JWT_SECRET: config.secret, AUTH_TRUSTED_ORIGINS: "https://shop.example", [key]: "28" })).toThrow());
  it.each([undefined, "http://shop.example", "https://shop.example/", "https://user:pass@shop.example"])("blocks bad or missing trusted origin %s", origin => expect(() => d07SecurityConfig({ NODE_ENV: "production", JWT_SECRET: config.secret, AUTH_TRUSTED_ORIGINS: origin })).toThrow());
  it("accepts HTTPS trusted Origin regardless of forged Host", () => expect(() => d07AssertWriteSource({ method: "POST", secure: true, headers: { origin: "https://shop.example", host: "evil.example" } }, config)).not.toThrow());
  it("accepts trusted referer fallback for WebViews", () => expect(() => d07AssertWriteSource({ method: "POST", secure: true, headers: { referer: "https://shop.example/login" } }, config)).not.toThrow());
  it("never turns Host or forwarded-proto into trust", () => expect(() => d07AssertWriteSource({ method: "POST", secure: false, headers: { host: "shop.example", "x-forwarded-proto": "https" } }, config)).toThrow());
  it("rejects hostile or null Origin even with good referer", () => expect(() => d07AssertWriteSource({ method: "POST", secure: true, headers: { origin: "null", referer: "https://shop.example" } }, config)).toThrow());
  it("issues unforgeable matching CSRF proof and rejects replay after expiry", () => {
    const csrf = d07MintCsrf(config, at); expect(d07VerifyCsrf(csrf, csrf, config, at)).toBe(true);
    expect(d07VerifyCsrf(csrf, csrf, config, at + 7200001)).toBe(false);
    expect(d07VerifyCsrf(csrf, csrf.slice(0, -1) + "0", config, at)).toBe(false);
    expect(d07VerifyCsrf(csrf, csrf, { ...config, secret: "other" }, at)).toBe(false);
  });
  it("permits signed double-submit without Origin but not bare Bearer", () => {
    const csrf = d07MintCsrf(config);
    expect(() => d07AssertWriteSource({ method: "POST", secure: true, headers: { cookie: `d07_csrf=${csrf}`, "x-d07-csrf": csrf } }, config)).not.toThrow();
    expect(() => d07AssertWriteSource({ method: "POST", secure: true, headers: { authorization: "Bearer fake" } }, config)).toThrow();
  });
  it("keeps anonymous GET available without authentication", () => expect(() => d07AssertWriteSource({ method: "GET", secure: false, headers: {} }, config)).not.toThrow());
  it("keeps production cookie HttpOnly Secure Lax host-only for all user agents", () => expect(d07CookieOptions(true)).toEqual({ httpOnly: true, path: "/", sameSite: "lax", secure: true }));
  it("strips authentication query fragments and URL credentials from logs", () => expect(d07SafeLogUrl("https://u:secret@shop.example/login?token=abc#password=xyz")).toBe("/login"));
  it.each(["mutation", "subscription"])("blocks support %s regardless target role", type => expect(() => d07AssertSupportOperation({ supportSession: true }, type, "miban.confirmPayment")).toThrow());
  it("allows only reviewed identity queries and support termination", () => {
    expect(() => d07AssertSupportOperation({ supportSession: true }, "query", "auth.me")).not.toThrow();
    expect(() => d07AssertSupportOperation({ supportSession: true }, "query", "logistics.refresh")).toThrow();
    expect(() => d07AssertSupportOperation({ supportSession: true }, "mutation", "auth.superViewReturn")).not.toThrow();
    expect(() => d07AssertSupportOperation({}, "mutation", "miban.confirmPayment")).not.toThrow();
  });
});

describe("D07 persisted sessions and executor authorization", () => {
  it("refuses legacy unmarked JWT claims instead of silently upgrading", () => expect(d07ParseSession({ userId: "1", appId: "local-app", name: "" })).toBeNull());
  it("keeps real actor in support claims and creates durable device record", async () => {
    const { db, service } = setup(); const native = await service.issueNative("1"); const support = await service.issueSupport(native, "2");
    expect(support.userId).toBe("1"); expect(support.targetUserId).toBe("2"); expect(support.mode).toBe("support_readonly"); expect(support.expiresAtMs).toBe(at + 1800000);
    expect(db.devices.get(support.sessionId).parent_session_id).toBe(native.sessionId);
    expect(db.log.filter(q => q.includes("FROM users") && q.includes("FOR UPDATE")).length).toBeGreaterThanOrEqual(3);
  });
  it("keeps native/password login for one year and rejects anything longer", async () => {
    const { service } = setup();
    const native = await service.issueNative("1");
    expect(native.expiresAtMs - native.issuedAtMs).toBe(D07_NATIVE_SESSION_TTL_MS);
    const capped = await service.issueNative("1", D07_NATIVE_SESSION_TTL_MS * 2);
    expect(capped.expiresAtMs - capped.issuedAtMs).toBe(D07_NATIVE_SESSION_TTL_MS);
    expect(d07ParseSession({ ...native, expiresAtMs: native.issuedAtMs + D07_NATIVE_SESSION_TTL_MS + 1 })).toBeNull();
  });
  it("rejects current administrator revocation before support issue and replay", async () => {
    const { db, service } = setup(); const native = await service.issueNative("1"); const support = await service.issueSupport(native, "2"); db.users.get("1").role = "baby";
    await expect(service.validate(support)).rejects.toThrow(); await expect(service.issueSupport(native, "2")).rejects.toThrow();
  });
  it("checks current parent ownership and rejects removed member relationship", async () => {
    const { db, service } = setup(); const native = await service.issueNative("2"); const support = await service.issueSupport(native, "3"); db.links.clear();
    await expect(service.validate(support)).rejects.toThrow();
  });
  it("forbids target ordinary account from returning to arbitrary admin", async () => {
    const { service } = setup(); const target = await service.issueNative("2"); await expect(service.returnFromSupport(target, "1")).rejects.toThrow();
  });
  it("returns only to signed real actor and revokes support device", async () => {
    const { service } = setup(); const native = await service.issueNative("1"); const support = await service.issueSupport(native, "2");
    await expect(service.returnFromSupport(support, "2")).rejects.toThrow();
    await expect(service.returnFromSupport(support, "1")).rejects.toThrow();
    const back = await service.returnFromSupport(support, "1", native); expect(back.userId).toBe("1"); expect(back.mode).toBe("native"); expect(back.sessionId).toBe(native.sessionId); await expect(service.validate(support)).rejects.toThrow();
  });
  it("admin switch issues a real native target session plus a bound return proof", async () => {
    const { db, service } = setup(); const admin = await service.issueNative("1");
    const { targetSession, returnProof } = await service.issueAdminSwitch(admin, "2");
    expect(targetSession).toMatchObject({ userId: "2", mode: "native" });
    expect(targetSession.expiresAtMs - targetSession.issuedAtMs).toBe(D07_NATIVE_SESSION_TTL_MS);
    expect(returnProof).toMatchObject({ userId: "1", mode: "support_readonly", targetUserId: "2", parentSessionId: admin.sessionId, adminReturnProof: true });
    expect(returnProof.expiresAtMs - returnProof.issuedAtMs).toBe(D07_ADMIN_SWITCH_TTL_MS);
    expect(db.devices.get(targetSession.sessionId).parent_session_id).toBeNull();
    await expect(service.validate(targetSession)).resolves.toMatchObject({ id: "2" });
  });
  it("admin switch rejects non-admin actors and super-admin targets", async () => {
    const { service } = setup(); const parent = await service.issueNative("2");
    await expect(service.issueAdminSwitch(parent, "3")).rejects.toThrow();
    const admin = await service.issueNative("1");
    await expect(service.issueAdminSwitch(admin, "1")).rejects.toThrow();
  });
  it("returns from admin switch only with the exact target session and proof", async () => {
    const { service } = setup(); const admin = await service.issueNative("1"); const { targetSession, returnProof } = await service.issueAdminSwitch(admin, "2");
    await expect(service.returnFromAdminSwitch(targetSession, "1")).rejects.toThrow();
    await expect(service.returnFromAdminSwitch(targetSession, "1", { ...returnProof, targetUserId: "3" })).rejects.toThrow();
    const ordinarySupport = await service.issueSupport(admin, "2");
    await expect(service.returnFromAdminSwitch(targetSession, "1", ordinarySupport)).rejects.toThrow();
    expect(await service.adminSwitchStatus(targetSession, ordinarySupport)).toBeNull();
    const back = await service.returnFromAdminSwitch(targetSession, "1", returnProof);
    expect(back.sessionId).toBe(admin.sessionId);
    await expect(service.validate(targetSession)).rejects.toThrow();
    await expect(service.validate(returnProof)).rejects.toThrow();
    await expect(service.validate(admin)).resolves.toMatchObject({ id: "1" });
  });
  it("reports active admin switch only while both current target and proof remain valid", async () => {
    const { service } = setup(); const admin = await service.issueNative("1"); const { targetSession, returnProof } = await service.issueAdminSwitch(admin, "2");
    expect(await service.adminSwitchStatus(targetSession, returnProof)).toMatchObject({ active: true, admin: { id: 1 }, target: { id: 2 } });
    expect(await service.adminSwitchStatus(targetSession)).toBeNull();
    await service.returnFromAdminSwitch(targetSession, "1", returnProof);
    expect(await service.adminSwitchStatus(targetSession, returnProof)).toBeNull();
  });
  it("revokes a device and its support children but keeps other native device", async () => {
    const { service } = setup(); const one = await service.issueNative("1"); const support = await service.issueSupport(one, "2"); const other = await service.issueNative("1");
    await service.revokeDevice(one); await expect(service.validate(one)).rejects.toThrow(); await expect(service.validate(support)).rejects.toThrow(); await expect(service.validate(other)).resolves.toMatchObject({ id: "1" });
  });
  it("cannot revoke another user device", async () => {
    const { service } = setup(); const one = await service.issueNative("1"); const two = await service.issueNative("2"); await expect(service.revokeDevice(one, two.sessionId)).rejects.toThrow(); await expect(service.validate(two)).resolves.toMatchObject({ id: "2" });
  });
  it("password change atomically revokes every device and support session", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); const support = await service.issueSupport(one, "2"); await service.changePassword(one, "old", "newHash", async (_p, h) => h === "hash1");
    expect(db.users.get("1").passwordHash).toBe("newHash"); expect(db.versions.get("1")).toBe("2"); await expect(service.validate(one)).rejects.toThrow(); await expect(service.validate(support)).rejects.toThrow();
  });
  it("bad old password cannot change hash or revoke session", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); await expect(service.changePassword(one, "wrong", "newHash", async () => false)).rejects.toThrow(); expect(db.users.get("1").passwordHash).toBe("hash1"); await expect(service.validate(one)).resolves.toMatchObject({ id: "1" });
  });
  it("later version write failure rolls back password and devices together", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); db.failAt = "UPDATE d07_auth_versions"; await expect(service.changePassword(one, "old", "newHash", async () => true)).rejects.toThrow(); expect(db.users.get("1").passwordHash).toBe("hash1"); expect(db.devices.get(one.sessionId).revoked_at_ms).toBeNull();
  });
  it("logout all increments BigInt string version without number rounding", async () => {
    const { db, service } = setup(); db.versions.set("1", "9007199254740993"); const one = await service.issueNative("1"); await service.logoutAll(one); expect(db.versions.get("1")).toBe("9007199254740994"); await expect(service.validate(one)).rejects.toThrow();
  });
  it("support cannot change password, issue another support, or logout all", async () => {
    const { service } = setup(); const one = await service.issueNative("1"); const support = await service.issueSupport(one, "2"); await expect(service.logoutAll(support)).rejects.toThrow(); await expect(service.issueSupport(support, "3")).rejects.toThrow(); await expect(service.changePassword(support, "old", "hash", async () => true)).rejects.toThrow();
  });
  it("current admin role required for password reset and revokes target sessions", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); const two = await service.issueNative("2"); await service.resetPassword(one, "2", "newHash"); await expect(service.validate(two)).rejects.toThrow(); db.users.get("1").role = "parent"; await expect(service.resetPassword(one, "2", "another")).rejects.toThrow();
  });
  it("password login revalidates current hash inside locked transaction", async () => {
    const { db, service } = setup(); db.users.get("2").passwordHash = "changed"; await expect(service.issuePassword("2", "old", async (_p, h) => h === "hash2")).rejects.toThrow(); expect(db.devices.size).toBe(0);
  });
  it("child return requires current owned parent and real password", async () => {
    const { db, service } = setup(); const child = await service.issueNative("3"); await expect(service.issueParentLogin(child, "2", "secret", async (_p, h) => h === "hash2")).resolves.toMatchObject({ userId: "2", mode: "native" }); db.links.clear(); await expect(service.issueParentLogin(child, "2", "secret", async () => true)).rejects.toThrow();
  });
  it("commit uncertainty returns explicit no-auto-retry outcome", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); db.unknownCommit = true; await expect(service.logoutAll(one)).rejects.toThrow("结果待核对"); expect(db.log.slice(-3)).toEqual(["COMMIT", "ROLLBACK", "RELEASE"]);
  });
  it("session validation and infrastructure checks never create tables or insert", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); db.log = []; await service.validate(one); await d07CheckInfrastructure(db); expect(db.log.some(sql => /^(CREATE|INSERT|UPDATE|DELETE)\b/.test(sql))).toBe(false);
  });
  it("DDL preparation is explicit and never begins a business transaction", async () => {
    const { db } = setup(); await d07PrepareInfrastructure(db); expect(db.log).toHaveLength(2); expect(db.log.every(sql => sql.startsWith("CREATE TABLE"))).toBe(true);
  });
  it("missing sidecar evidence fails closed without manufacturing version zero", async () => {
    const { db, service } = setup(); const one = await service.issueNative("1"); db.versions.clear(); await expect(service.validate(one)).rejects.toThrow(); expect(db.versions.size).toBe(0);
  });
  it("lists only current authenticated owner's devices without cookies/tokens", async () => {
    const { service } = setup(); const one = await service.issueNative("1"); await service.issueNative("2"); const list = await service.listDevices(one); expect(list).toHaveLength(1); expect(list[0].current).toBe(true); expect(JSON.stringify(list)).not.toContain("password");
  });
});

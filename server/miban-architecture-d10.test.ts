import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
// Only the external DB connector boundary is inert. Real identity middleware,
// readCurrentMibanActor, all D10 guards and service SQL run unchanged below.
vi.mock("./db", () => ({ getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {}, getDbTransactionConnection: async () => { throw new Error("external DB forbidden"); } }));
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
import { assertMibanD10NewOrdersInTransaction, assertMibanD10FullSupplierAccessInTransaction, authorizeMibanD10ServiceInTransaction, filterMibanD10ServiceOrdersInTransaction, filterMibanD10AnyServiceOrdersInTransaction, createMibanD10Service, type D10Connection } from "./miban-architecture-d10";
import { createMibanD10Router } from "./miban-architecture-d10-router";
import { d10SaveSchema, type D10SaveInput } from "../shared/miban-architecture-d10";
import { MIBAN_D10_DDL } from "./miban-architecture-d10-schema";

const NOW = 1795856400000;
const UUID = "b747be9d-ff43-4844-9524-c48b183967bc";
const UUID2 = "d747be9d-ff43-4844-9524-c48b183967bc";
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
function input(overrides: Partial<D10SaveInput> = {}): D10SaveInput {
  return { supplierId: "7", requestId: UUID, expectedVersion: 0, reason: "人工正常退出", announcementReference: "实际告知记录#7", unshippedChecklist: "订单901待履约", aftersaleChecklist: "901原商家负责售后", reconciliationChecklist: "901原期对账，无自动扣款", assignments: [{ orderId: "901", responsibleUserId: "20", responsibleKind: "supplier_member", scopes: ["aftersale", "settlement"], expiresAtMs: NOW + 86400000, reason: "原商家继续有限处理" }], ...overrides };
}
class Fixture {
  users: Record<string,{ id: number; role: string }> = { "1": { id: 1, role: "super_admin" }, "20": { id: 20, role: "user" }, "21": { id: 21, role: "user" }, "30": { id: 30, role: "super_admin" } };
  suppliers: Record<string,any> = { "7": { id: "7", name: "原商家", active: 1 }, "8": { id: "8", name: "其他商家", active: 1 } };
  members: Record<string,number> = { "7:20": 1, "7:21": 1 };
  orders: Record<string,any> = { "901": { id: "901", createdAtMs: NOW - 1000 }, "902": { id: "902", createdAtMs: NOW - 1000 }, "903": { id: "903", createdAtMs: NOW + 1 }, "90071992547409931": { id: "90071992547409931", createdAtMs: NOW - 1000 } };
  scopes: Record<string,any> = { "901": { orderId: "901", supplierId: "7" }, "902": { orderId: "902", supplierId: "8" }, "903": { orderId: "903", supplierId: "7" }, "90071992547409931": { orderId: "90071992547409931", supplierId: "7" } };
  plans: Record<string,any> = {};
  events: Record<string,any> = {};
  trace: { sql: string; values: unknown[]; connection: number; active: boolean }[] = [];
  lifecycle: string[] = [];
  connections = 0;
  missing = false;
  readError: Error | null = null;
  failAudit = false;
  onPrepare: (() => void) | null = null;
  async connect(): Promise<D10Connection> {
    const id = ++this.connections;
    let active = false, snapshot: any = null;
    return {
      beginTransaction: async () => { active = true; snapshot = clone({ plans: this.plans, events: this.events }); this.lifecycle.push(`begin:${id}`); },
      commit: async () => { this.lifecycle.push(`commit:${id}`); active = false; },
      rollback: async () => { this.lifecycle.push(`rollback:${id}`); if (snapshot) { this.plans = snapshot.plans; this.events = snapshot.events; } active = false; },
      release: () => { this.lifecycle.push(`release:${id}`); },
      execute: async (sql, values = []) => {
        this.trace.push({ sql, values: clone(values), connection: id, active });
        const out = (r: unknown) => [r, []];
        if (sql.startsWith("CREATE TABLE")) { if (active) throw new Error("DDL in business transaction"); this.lifecycle.push(`ddl:${id}`); this.onPrepare?.(); return out({ affectedRows: 0 }); }
        if (sql.startsWith("SELECT id,role FROM users")) return out(this.users[String(values[0])] ? [clone(this.users[String(values[0])])] : []);
        if (sql.startsWith("SELECT CAST(id AS CHAR) AS id,role FROM users")) { const u = this.users[String(values[0])]; return out(u ? [{ id: String(u.id), role: u.role }] : []); }
        if (sql.includes("FROM miban_suppliers WHERE")) return out(this.suppliers[String(values[0])] ? [clone(this.suppliers[String(values[0])])] : []);
        if (sql.includes("FROM miban_supplier_members WHERE")) return out([{ active: this.members[`${values[0]}:${values[1]}`] ?? 0 }]);
        if (sql.includes("FROM miban_d10_exit_plans")) { if (this.missing) throw Object.assign(new Error("missing"), { code: "ER_NO_SUCH_TABLE" }); if (this.readError) throw this.readError; const r = this.plans[String(values[0])]; return out(r ? [clone(r)] : []); }
        if (sql.includes("FROM miban_d10_exit_events")) { const e = this.events[`${values[0]}:${values[1]}`]; return out(e && (values.length < 3 || e.supplier_id === values[2]) ? [clone(e)] : []); }
        if (sql.includes("FROM miban_orders WHERE")) { if (this.readError) throw this.readError; const o = this.orders[String(values[0])]; return out(o ? [clone(o)] : []); }
        if (sql.includes("FROM miban_supplier_order_scope")) { const s = this.scopes[String(values[0])]; return out(s ? [clone(s)] : []); }
        if (sql.startsWith("INSERT INTO miban_d10_exit_plans")) { const [supplier_id,version,plan_json,stopped_at_ms,updated_at_ms] = values; this.plans[String(supplier_id)] = { version, plan_json, stopped_at_ms, updated_at_ms }; return out({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_d10_exit_events")) { if (this.failAudit) throw new Error("audit failure"); const [actor_id,request_id,supplier_id,version,input_hash,before_json,response_json,created_at_ms] = values; const key = `${actor_id}:${request_id}`; if (this.events[key]) throw new Error("duplicate event"); this.events[key] = { supplier_id, version,input_hash,before_json,response_json,created_at_ms }; return out({ affectedRows: 1 }); }
        throw new Error(`Unrecognized D10 SQL: ${sql}`);
      },
    };
  }
  service() { return createMibanD10Service({ connection: () => this.connect(), now: () => NOW }); }
  async stopped(v: Partial<D10SaveInput> = {}) { return this.service().save({ id: 1 }, input(v)); }
  async db() { const db = await this.connect(); await db.beginTransaction(); return db; }
}
let f: Fixture;
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); f = new Fixture(); });
afterEach(() => { vi.useRealTimers(); });

describe("D10 persisted stop-new-orders and scoped old-order service", () => {
  it("persists current plan plus immutable audit atomically, leaving original suppliers/orders/seller ownership untouched", async () => {
    const old = clone({ suppliers: f.suppliers, orders: f.orders, scopes: f.scopes });
    const result = await f.stopped();
    expect(result).toMatchObject({ acceptsNewOrders: false, version: 1, emergencyRevoked: false, handoverStatus: "limited_assignments_recorded" });
    expect(Object.keys(f.events)).toEqual([`1:${UUID}`]);
    expect(JSON.parse(f.events[`1:${UUID}`].response_json)).toEqual(result);
    expect({ suppliers: f.suppliers, orders: f.orders, scopes: f.scopes }).toEqual(old);
    expect(f.trace.filter(t => /^(INSERT|UPDATE|DELETE)/.test(t.sql)).every(t => /miban_d10_exit_/.test(t.sql))).toBe(true);
    expect(f.trace.filter(t => t.sql.startsWith("INSERT")).every(t => t.active && t.connection === 3)).toBe(true);
  });
  it("runs DDL only after authorized preflight commit/release and outside business transaction", async () => {
    await f.stopped();
    const lastRelease = f.lifecycle.indexOf("release:1"), ddl = f.lifecycle.indexOf("ddl:2"), business = f.lifecycle.indexOf("begin:3");
    expect(lastRelease).toBeGreaterThan(-1); expect(ddl).toBeGreaterThan(lastRelease); expect(business).toBeGreaterThan(ddl);
    expect(f.trace.filter(t => t.sql.startsWith("CREATE TABLE")).map(t => t.active)).toEqual([false,false]);
  });
  it("does not create tables from plan reads or new-order reads", async () => {
    await f.service().detail({ id: 1 }, "7");
    await assertMibanD10NewOrdersInTransaction(await f.db(), "7");
    expect(f.trace.every(t => t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("unassigned and empty exit checklists stay explicitly pending, never claim platform takeover", async () => {
    const pending = await f.stopped({ assignments: [{ ...input().assignments[0], responsibleUserId: null }] });
    expect(pending.handoverStatus).toBe("pending_assignment");
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 20 }, "7", "aftersale", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const empty = await f.service().save({ id: 1 }, input({ expectedVersion: 1, requestId: UUID2, assignments: [] }));
    expect(empty.handoverStatus).toBe("pending_assignment");
    expect(empty.acceptsNewOrders).toBe(false);
  });
  it("allows current assignee only within exact order, capability and future deadline", async () => {
    await f.stopped();
    const db = await f.db();
    await expect(authorizeMibanD10ServiceInTransaction(db, { id: 20 }, "7", "aftersale", "901", NOW)).resolves.toMatchObject({ stopped: true, responsibleKind: "supplier_member" });
    await expect(authorizeMibanD10ServiceInTransaction(db, { id: 20 }, "7", "settlement", "901", NOW)).resolves.toMatchObject({ stopped: true });
    await expect(authorizeMibanD10ServiceInTransaction(db, { id: 20 }, "7", "fulfillment", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authorizeMibanD10ServiceInTransaction(db, { id: 21 }, "7", "aftersale", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authorizeMibanD10ServiceInTransaction(db, { id: 20 }, "7", "aftersale", "902", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authorizeMibanD10ServiceInTransaction(db, { id: 20 }, "7", "aftersale", "901", NOW+86400000)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("emergency active=false immediately revokes an otherwise valid old-order assignment", async () => {
    await f.stopped(); f.suppliers["7"].active = 0;
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 20 }, "7", "aftersale", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertMibanD10NewOrdersInTransaction(await f.db(), "7")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(f.service().myStatus({ id: 20 }, "7")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("ordinary re-enable cannot clear permanent stop-new-orders or restore broad product/inventory authority", async () => {
    await f.stopped(); f.suppliers["7"].active = 0; f.suppliers["7"].active = 1;
    await expect(assertMibanD10NewOrdersInTransaction(await f.db(), "7")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(assertMibanD10FullSupplierAccessInTransaction(await f.db(), "7")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(JSON.parse(f.plans["7"].plan_json).status).toBe("stopped_new_orders");
  });
  it("rechecks activity of current membership rather than trusting original assignment or cached role", async () => {
    await f.stopped(); f.members["7:20"] = 0;
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 20, role: "super_admin" } as any, "7", "aftersale", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.some(t => t.sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE")).toBe(true);
    expect(f.trace.some(t => t.sql.includes("miban_supplier_members") && t.sql.endsWith("FOR UPDATE"))).toBe(true);
  });
  it("missing or SQL-failed plan reads fail closed and do not return normal/empty business state", async () => {
    f.missing = true;
    await expect(assertMibanD10NewOrdersInTransaction(await f.db(), "7")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(f.service().detail({ id: 1 }, "7")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    f.missing = false; f.readError = new Error("SQL unavailable");
    await expect(filterMibanD10ServiceOrdersInTransaction(await f.db(), { id: 20 }, "7", "aftersale", ["901"], x => x)).rejects.toThrow("SQL unavailable");
  });
  it("malformed persisted plan cannot be interpreted as unrestricted normal operation", async () => {
    await f.stopped(); const plan = JSON.parse(f.plans["7"].plan_json); delete plan.reason; f.plans["7"].plan_json = JSON.stringify(plan);
    await expect(assertMibanD10NewOrdersInTransaction(await f.db(), "7")).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("new-order guard and broad permission guard accept only active suppliers with no exit plan", async () => {
    await expect(assertMibanD10NewOrdersInTransaction(await f.db(), "7")).resolves.toBeUndefined();
    await expect(assertMibanD10FullSupplierAccessInTransaction(await f.db(), "7")).resolves.toBeUndefined();
    f.suppliers["7"].active = 0;
    await expect(assertMibanD10FullSupplierAccessInTransaction(await f.db(), "7")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("same UUID replays exact original receipt with no duplicate version or audit", async () => {
    const a = await f.stopped(), b = await f.stopped();
    expect(b).toEqual(a); expect(Object.keys(f.events)).toHaveLength(1); expect(f.plans["7"].version).toBe(1);
  });
  it("same UUID changed body conflicts without overwriting the saved plan", async () => {
    await f.stopped();
    await expect(f.service().save({ id: 1 }, input({ reason: "different" }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(f.plans["7"].version).toBe(1); expect(Object.keys(f.events)).toHaveLength(1);
  });
  it("current admin demotion blocks both original UUID replay and readonly result access before event lookup", async () => {
    await f.stopped(); f.users["1"].role = "user"; f.trace = [];
    await expect(f.stopped()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(f.service().result({ id: 1 }, "7", UUID)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace.some(t => t.sql.includes("miban_d10_exit_events"))).toBe(false);
    expect(f.trace.some(t => t.sql.startsWith("CREATE TABLE"))).toBe(false);
  });
  it("rechecks current admin after DDL preflight even if revoked during migration preparation", async () => {
    f.onPrepare = () => { f.users["1"].role = "user"; };
    await expect(f.stopped()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(Object.keys(f.plans)).toHaveLength(0); expect(Object.keys(f.events)).toHaveLength(0);
  });
  it("stale plan version conflicts rather than overwriting another editor", async () => {
    await f.stopped();
    await expect(f.service().save({ id: 1 }, input({ requestId: UUID2, expectedVersion: 0 }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(f.plans["7"].version).toBe(1);
  });
  it("versioned revocation removes old scopes while preserving original stop time and both audits", async () => {
    await f.stopped();
    const r = await f.service().save({ id: 1 }, input({ requestId: UUID2, expectedVersion: 1, assignments: [] }));
    expect(r.version).toBe(2); expect(r.plan?.stoppedAtMs).toBe(NOW); expect(Object.keys(f.events)).toHaveLength(2);
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 20 }, "7", "aftersale", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("late audit failure rolls back the current-plan write in the same physical transaction", async () => {
    f.failAudit = true;
    await expect(f.stopped()).rejects.toThrow("audit failure");
    expect(Object.keys(f.plans)).toHaveLength(0); expect(Object.keys(f.events)).toHaveLength(0);
    expect(f.lifecycle).toContain("rollback:3"); expect(f.lifecycle.at(-1)).toBe("release:3");
  });
  it.each(["902", "903", "999"])("rejects unknown/cross-supplier/post-stop order %s without creating a plan", async orderId => {
    await expect(f.service().save({ id: 1 }, input({ assignments: [{ ...input().assignments[0], orderId }] }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(Object.keys(f.plans)).toHaveLength(0);
  });
  it("requires future finite expiry and an actual active member or current platform coordinator", async () => {
    for (const assignment of [{ ...input().assignments[0], expiresAtMs: NOW }, { ...input().assignments[0], responsibleUserId: "99" }, { ...input().assignments[0], responsibleUserId: "30" }, { ...input().assignments[0], responsibleKind: "platform_coordinator" as const }]) {
      await expect(f.service().save({ id: 1 }, input({ assignments: [assignment] }))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(Object.keys(f.plans)).toHaveLength(0);
  });
  it("platform coordination cannot substitute for a merchant settlement signature and demotion invalidates scope", async () => {
    await f.stopped({ assignments: [{ ...input().assignments[0], responsibleUserId: "30", responsibleKind: "platform_coordinator" }] });
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 30 }, "7", "aftersale", "901", NOW)).resolves.toMatchObject({ responsibleKind: "platform_coordinator" });
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 30 }, "7", "settlement", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.users["30"].role = "user";
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 30 }, "7", "aftersale", "901", NOW)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("service filtering preserves only explicitly owned old orders, never swallows evidence errors", async () => {
    await f.stopped();
    expect(await filterMibanD10ServiceOrdersInTransaction(await f.db(), { id: 20 }, "7", "aftersale", ["901","902","903"], x => x)).toEqual(["901"]);
    expect(await filterMibanD10AnyServiceOrdersInTransaction(await f.db(), { id: 20 }, "7", ["901","902"], x => x)).toEqual(["901"]);
  });
  it("keeps IDs as exact strings including values beyond JS safe integer range", async () => {
    const orderId = "90071992547409931";
    const result = await f.stopped({ assignments: [{ ...input().assignments[0], orderId }] });
    expect(result.plan?.assignments[0].orderId).toBe(orderId);
    await expect(authorizeMibanD10ServiceInTransaction(await f.db(), { id: 20 }, "7", "aftersale", orderId, NOW)).resolves.toMatchObject({ stopped: true });
    expect(f.trace.filter(t => t.sql.includes("FROM miban_orders")).every(t => typeof t.values[0] === "string")).toBe(true);
  });
  it("own status exposes only own unexpired assignments and never all exit checklist details", async () => {
    await f.stopped();
    const own = await f.service().myStatus({ id: 20 }, "7"), other = await f.service().myStatus({ id: 21 }, "7");
    expect(own).toMatchObject({ actorId: "20", supplierId: "7", stopped: true });
    expect(own.assignments).toHaveLength(1); expect(other.assignments).toEqual([]);
    expect("reason" in own).toBe(false); expect("announcementReference" in own).toBe(false);
  });
  it("original readonly request result is recorded or unknown, never claims definitive failure", async () => {
    expect(await f.service().result({ id: 1 }, "7", UUID)).toEqual({ status: "unknown", response: null });
    const receipt = await f.stopped(); f.trace = [];
    expect(await f.service().result({ id: 1 }, "7", UUID)).toEqual({ status: "recorded", response: receipt });
    expect(await f.service().result({ id: 1 }, "8", UUID)).toEqual({ status: "unknown", response: null });
    expect(f.trace.every(t => t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("rejects identity impersonation via real original middleware before SQL", async () => {
    expect(() => assertMibanExecutionIdentity({ user: { id: 1 }, realUser: { id: 20 }, isViewingAs: true })).toThrow(/身份代入/);
    const caller = createMibanD10Router({ connection: () => f.connect() }).createCaller({ user: { id: 1, role: "super_admin" }, realUser: { id: 20 }, isViewingAs: true } as any);
    await expect(caller.detail({ supplierId: "7" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.trace).toEqual([]);
  });
  it("strict schema disallows a resume-sales field and defaults to no implicit handover", () => {
    expect(d10SaveSchema.safeParse({ ...input(), acceptsNewOrders: true }).success).toBe(false);
    expect(d10SaveSchema.safeParse(input({ assignments: [] })).success).toBe(true);
    expect(d10SaveSchema.safeParse({ ...input(), supplierId: 7 }).success).toBe(false);
  });
  it("migration has exactly two sidecars with unique request and version evidence, no seller or money rewrite", () => {
    expect(MIBAN_D10_DDL).toHaveLength(2);
    expect(MIBAN_D10_DDL.join("\n")).toContain("UNIQUE KEY uk_miban_d10_version(supplier_id,version)");
    expect(MIBAN_D10_DDL.every(s => s.startsWith("CREATE TABLE IF NOT EXISTS miban_d10_"))).toBe(true);
  });
  it("locks current assignee identities before the merchant and all resource reads use the business executor", async () => {
    await f.stopped();
    const business = f.trace.filter(t => t.connection === 3);
    const assignee = business.findIndex(t => t.sql.startsWith("SELECT CAST(id AS CHAR) AS id,role FROM users"));
    const supplier = business.findIndex(t => t.sql.includes("FROM miban_suppliers"));
    expect(assignee).toBeGreaterThan(-1); expect(supplier).toBeGreaterThan(assignee);
    expect(business.every(t => t.active)).toBe(true);
  });
  it("phone-first panel uses tRPC, stable original request recovery and does not invent takeover or automatic payment", () => {
    const panel = readFileSync(new URL("../client/src/pages/miban/miban-architecture-d10-panel.tsx", import.meta.url), "utf8");
    expect(panel).toContain("trpc.mibanD10.save.useMutation");
    expect(panel).toContain("utils.mibanD10.result.fetch");
    expect(panel).toContain("request.current || version === null");
    expect(panel).toContain("未指定接手人");
    expect(panel).toContain("不会赋权");
    expect(panel).toContain("min-h-11");
    expect(panel).not.toContain("await fetch(");
    expect(panel).not.toContain("axios");
    expect(panel).not.toContain("acceptsNewOrders: true");
  });
});

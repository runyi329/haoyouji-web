import { describe, expect, it, vi } from "vitest";
const external = vi.hoisted(() => ({ blocked: vi.fn(() => { throw new Error("REAL DB / NETWORK FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: external.blocked, getDbConnection: external.blocked, getDb: external.blocked, setCurrentIsGuest: () => {}, getActiveZidingLoginBlock: external.blocked }));
import { createMibanD05ProblemsService, createMibanD05ProblemsRouter } from "./miban-architecture-d05-problems";
import { readMibanTransactionFailureProof } from "./wallet-funding-guard";
import { d05SubmitSchema, d05CommandSchema, D05_REMEDY_NOTICE } from "../shared/miban-architecture-d05-problems";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const buyer = { id: 1, role: "user" }, admin = { id: 9, role: "super_admin" };
function fixture() {
  let state: any = { users: [buyer, admin], orders: [{ id: "9007199254740993", userId: 1, orderNo: "MB-HISTORY", status: "cancelled" }], problems: [], events: [] };
  const trace: { sql: string; args: any[]; tx: boolean }[] = [];
  const faults = { event: false, read: false, commit: false, rollback: false, release: false, missing: false };
  let tail = Promise.resolve();
  const connection = async () => {
    let local: any, unlock: (() => void) | undefined;
    return {
      async beginTransaction() { const old = tail; tail = new Promise<void>(resolve => { unlock = resolve; }); await old; local = structuredClone(state); },
      async commit() { if (faults.commit) throw new Error("commit response lost"); state = local; local = undefined; },
      async rollback() { if (faults.rollback) throw new Error("rollback failed"); local = undefined; },
      async release() { unlock?.(); if (faults.release) throw new Error("release failed"); },
      async execute(sql: string, args: any[] = []): Promise<any> {
        trace.push({ sql, args, tx: !!local }); const data = local ?? state;
        if (sql.startsWith("CREATE TABLE")) { if (local) throw new Error("DDL in business transaction"); return [[], []]; }
        if (sql.includes("FROM users")) return [data.users.filter((u: any) => u.id === args[0]), []];
        if (sql.includes("FROM miban_orders WHERE")) return [data.orders.filter((o: any) => o.id === args[0]), []];
        if (sql.startsWith("SELECT") && faults.read && sql.includes("miban_d05")) throw new Error("SQL read failed");
        if (sql.startsWith("SELECT input_hash")) return [data.events.filter((e: any) => e.actor_id === args[0] && e.request_id === args[1]), []];
        if (sql.startsWith("SELECT actor_id")) return [data.events.filter((e: any) => e.problem_id === args[0]), []];
        if (sql.startsWith("SELECT * FROM miban_d05_problems WHERE id=")) return [data.problems.filter((p: any) => p.id === args[0]), []];
        if (sql.startsWith("SELECT * FROM miban_d05_problems")) {
          let found = data.problems.filter((p: any) => !sql.includes("buyer_id=?") || p.buyer_id === args[0]);
          if (sql.includes("id<?")) found = found.filter((p: any) => p.id < args[sql.includes("buyer_id=?") ? 1 : 0]);
          return [found.sort((a: any, b: any) => b.id.localeCompare(a.id)).slice(0, args[args.length - 1]), []];
        }
        if (sql.startsWith("INSERT INTO miban_d05_problems")) {
          const [id, buyer_id, scope, order_id, order_no, subject, description, intake_version, created_at_ms, updated_at_ms] = args;
          data.problems.push({ id, buyer_id, scope, order_id, order_no, subject, description, intake_version, created_at_ms, updated_at_ms, route: "platform", status: "open", version: 1 });
          return [{ affectedRows: 1 }, []];
        }
        if (sql.startsWith("INSERT INTO miban_d05_problem_events")) {
          if (faults.event) throw new Error("event insert failed");
          const [actor_id, request_id, problem_id, action, input_hash, before_json, after_json, response_json, created_at_ms] = args;
          if (data.events.some((e: any) => e.actor_id === actor_id && e.request_id === request_id)) throw new Error("duplicate UUID");
          data.events.push({ actor_id, request_id, problem_id, action, input_hash, before_json, after_json, response_json, created_at_ms }); return [{ affectedRows: 1 }, []];
        }
        if (sql.startsWith("UPDATE miban_d05_problems")) {
          const [status, reply, policy_reference, timeliness_reason, updated_at_ms, id, version] = args;
          const p = data.problems.find((p: any) => p.id === id && p.version === version);
          if (!p) return [{ affectedRows: 0 }, []];
          Object.assign(p, { status, reply, policy_reference, timeliness_reason, updated_at_ms, version: version + 1 }); return [{ affectedRows: 1 }, []];
        }
        if (sql.includes(" JOIN miban_orders o ")) {
          if (faults.missing) throw Object.assign(new Error("missing"), { code: "ER_NO_SUCH_TABLE" });
          if (faults.read) throw new Error("index SQL failed");
          return [[{ id: "9007199254741993", orderId: "9007199254740993", orderNo: "MB-HISTORY", status: "pending", createdAtMs: sql.includes("a.created_at_ms") ? 1795824000000 : null, historicalTime: sql.includes("CAST(a.created_at") ? "2026-11-28 10:00:00" : null }], []];
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      },
    };
  };
  const service = createMibanD05ProblemsService({ connection, now: () => 1795824000000 });
  return { service, connection, trace, faults, get state() { return state; } };
}
const input = (n = 1) => ({ scope: "order" as const, orderId: "9007199254740993", requestId: uuid(n), description: "取消旧单仍存在质量问题" });
const command = (id: string, n = 20) => ({ problemId: id, requestId: uuid(n), expectedVersion: 1, action: "reply" as const, reply: "平台已受理，签收时点待核对" });
describe("D05 all-own-order nonfinancial intake", () => {
  it.each(["cancelled", "pending", "processing", "shipped", "delivered", "historical_unknown"])("accepts %s own order without payment or merchant evidence", async status => {
    const f = fixture(); f.state.orders[0].status = status;
    const r = await f.service.submit(buyer, input());
    expect(r.orderId).toBe("9007199254740993"); expect(r.route).toBe("platform"); expect(r.status).toBe("open"); expect(f.state.problems).toHaveLength(1); expect(f.state.events).toHaveLength(1);
    expect(f.trace.some(t => /seller|supplier|wallet|stock|payment|confirmedAt/i.test(t.sql))).toBe(false);
    expect(f.trace.filter(t => t.sql.startsWith("CREATE")).every(t => !t.tx)).toBe(true);
  });
  it("rejects foreign order before any DDL", async () => {
    const f = fixture(); f.state.orders[0].userId = 9;
    await expect(f.service.submit(buyer, input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.trace.some(t => t.sql.startsWith("CREATE"))).toBe(false); expect(f.state.problems).toHaveLength(0);
  });
  it("does not use super_admin to claim another person's order", async () => {
    const f = fixture(); await expect(f.service.submit(admin, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("requires current actor, not stale context", async () => {
    const f = fixture(); f.state.users = [admin]; await expect(f.service.submit(buyer, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("preflight rollback or release failure blocks DDL", async () => {
    for (const key of ["rollback", "release"] as const) { const f = fixture(); f.faults[key] = true; await expect(f.service.submit(buyer, input())).rejects.toThrow(); expect(f.trace.some(t => t.sql.startsWith("CREATE"))).toBe(false); }
  });
  it("reauthorizes under actual executor after preparation", async () => {
    const f = fixture(); const s = createMibanD05ProblemsService({ connection: f.connection, prepare: async () => { f.state.orders[0].userId = 9; } });
    await expect(s.submit(buyer, input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.state.problems).toHaveLength(0);
  });
  it("replays identical UUID original receipt, refuses changed input, and reauthorizes before replay", async () => {
    const f = fixture(); const first = await f.service.submit(buyer, input());
    expect(await f.service.submit(buyer, input())).toEqual(first); expect(f.state.problems).toHaveLength(1);
    await expect(f.service.submit(buyer, { ...input(), description: "other" })).rejects.toMatchObject({ code: "CONFLICT" });
    f.state.orders[0].userId = 9; await expect(f.service.submit(buyer, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("four parallel same UUID claims persist one problem", async () => {
    const f = fixture(); const all = await Promise.all([1, 2, 3, 4].map(() => f.service.submit(buyer, input()))); expect(new Set(all.map(x => x.id)).size).toBe(1); expect(f.state.events).toHaveLength(1);
  });
  it("late audit failure rolls back complete problem", async () => {
    const f = fixture(); f.faults.event = true; let error: unknown;
    try { await f.service.submit(buyer, input()); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(Error); expect(f.state.problems).toHaveLength(0); expect(f.state.events).toHaveLength(0);
    expect(readMibanTransactionFailureProof(error)).toEqual({ commitAttempted: false, rollbackConfirmed: true, releaseConfirmed: true });
  });
  it("records commit uncertainty without retrying", async () => {
    const f = fixture(); f.faults.commit = true; let error: unknown;
    try { await f.service.submit(buyer, input()); } catch (e) { error = e; }
    expect(readMibanTransactionFailureProof(error)).toEqual({ commitAttempted: true, rollbackConfirmed: true, releaseConfirmed: true }); expect(f.trace.filter(t => t.sql.startsWith("INSERT INTO miban_d05_problems"))).toHaveLength(1);
  });
  it("accepts independent report and refuses report order injection", async () => {
    const f = fixture(); const r = await f.service.submit(buyer, { scope: "report", subject: "公开商品描述问题", description: "请平台核对", requestId: uuid(1) });
    expect(r.orderId).toBeNull(); expect(r.orderNo).toBeNull(); expect(f.trace.some(t => t.sql.includes("FROM miban_orders"))).toBe(false);
    expect(d05SubmitSchema.safeParse({ scope: "report", subject: "x", description: "x", requestId: uuid(2), orderId: "10" }).success).toBe(false);
  });
  it("validates UUID and string order ID before SQL", async () => {
    const f = fixture(); await expect(f.service.submit(buyer, { ...input(), requestId: "bad" })).rejects.toThrow(); await expect(f.service.submit(buyer, { ...input(), orderId: 10 } as any)).rejects.toThrow(); expect(f.trace).toHaveLength(0);
  });
  it("list and detail enforce buyer and current order ownership and never DDL", async () => {
    const f = fixture(); const r = await f.service.submit(buyer, input()); f.trace.length = 0;
    expect((await f.service.list(buyer)).items).toHaveLength(1); expect((await f.service.detail(buyer, { problemId: r.id })).timeline).toHaveLength(1);
    await expect(f.service.detail(admin, { problemId: r.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await f.service.list(admin)).items).toHaveLength(0); expect(f.trace.every(t => !/^(CREATE|INSERT|UPDATE|DELETE|ALTER)/.test(t.sql))).toBe(true);
    f.state.orders[0].userId = 9; await expect(f.service.list(buyer)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("platform current role and version protect replies and replay", async () => {
    const f = fixture(); const p = await f.service.submit(buyer, input()); const cmd = command(p.id);
    await expect(f.service.command(buyer, cmd)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const r = await f.service.command(admin, cmd); expect(r.version).toBe(2); expect(await f.service.command(admin, cmd)).toEqual(r);
    await expect(f.service.command(admin, { ...cmd, requestId: uuid(21) })).rejects.toMatchObject({ code: "CONFLICT" });
    f.state.users.find((u: any) => u.id === 9).role = "user";
    await expect(f.service.command(admin, cmd)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("manual decision requires real policy reference and timeliness reasoning; no funds or receipt writes", async () => {
    const f = fixture(); const p = await f.service.submit(buyer, input());
    expect(d05CommandSchema.safeParse({ ...command(p.id), action: "resolve" }).success).toBe(false);
    const r = await f.service.command(admin, { ...command(p.id), action: "resolve", policyReference: "人工核对规则记录", timelinessReason: "缺实际签收证据，不能用自动确认推定超时" });
    expect(r.status).toBe("resolved"); expect(r.policyReference).toBe("人工核对规则记录"); expect(f.trace.some(t => /^(UPDATE|INSERT).*?(wallet|stock|miban_orders|supplier)/.test(t.sql))).toBe(false);
  });
  it.each(["items", "current", "legacy"] as const)("%s index stays own read-only with exact IDs and no seller gate", async source => {
    const f = fixture(); const r = await f.service.caseIndex(buyer, { source });
    expect(r.available).toBe(true); expect(r.items[0].id).toBe("9007199254741993"); expect(r.items[0].readOnly).toBe(true); expect(r.items[0].href).toContain("d05OrderId=9007199254740993");
    expect(f.trace.find(t => t.sql.includes(" JOIN miban_orders "))?.sql).toContain("WHERE o.userId=?"); expect(f.trace.every(t => !/^(CREATE|INSERT|UPDATE|DELETE)/.test(t.sql))).toBe(true);
    if (source !== "items") { expect(r.items[0].createdAtMs).toBeNull(); expect(r.items[0].historicalTime).toBe("2026-11-28 10:00:00"); }
  });
  it("index missing table is unavailable, SQL error is not empty success", async () => {
    const f = fixture(); f.faults.missing = true; expect((await f.service.caseIndex(buyer, { source: "legacy" })).available).toBe(false);
    f.faults.missing = false; f.faults.read = true; await expect(f.service.caseIndex(buyer, { source: "items" })).rejects.toThrow("index SQL failed");
  });
  it("unchanged real identity middleware rejects impersonation before protected auth DB", async () => {
    const f = fixture(); const r = createMibanD05ProblemsRouter({ connection: f.connection });
    const ctx = { user: buyer, realUser: admin, isViewingAs: true, req: {}, res: {} } as any;
    await expect(r.createCaller(ctx).submit(input())).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.trace).toHaveLength(0); expect(external.blocked).not.toHaveBeenCalled();
  });
  it("notice does not treat 24h as quality remedy exclusion or autoconfirm as receipt", () => {
    expect(D05_REMEDY_NOTICE).toContain("不是一律拒绝质量救济"); expect(D05_REMEDY_NOTICE).toContain("自动确认收货不等于实际签收"); expect(D05_REMEDY_NOTICE).toContain("不追溯覆盖旧订单");
  });
});

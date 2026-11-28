import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const realDb = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("REAL DATABASE FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: realDb.forbidden, getDbConnection: realDb.forbidden,
  getDb: realDb.forbidden, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "isolated-rejected-escalation-only" } }));
import { createMibanAftersaleService, createMibanAftersaleRouter, assertMibanOrderNoOpenAftersale } from "./miban-aftersale";
const buyer = { id: 3, role: "parent" }, admin = { id: 9, role: "super_admin" };
const uuid = (n = 1) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (n = 1) => ({ id: 7, expectedVersion: 2, requestId: uuid(n) });
const rejected = () => ({ id: 7, order_id: 10, order_no: "REJECT10", user_id: 3, supplier_id: 5,
  type: "refund", reason: "买家异议", status: "rejected", refund_status: "rejected", version: 2,
  active_order_id: null, wallet_payments_json: null, admin_reply: "商家拒绝", created_at: "2026-11-28" });
function fixture() {
  let state: any = { order: { id: 10, orderNo: "REJECT10", userId: 3, status: "packing" },
    cases: [rejected()], events: [], legacy: [] };
  let tail = Promise.resolve(), nextId = 0;
  const logs: { id: number; sql: string; args: any[] }[] = [];
  const faults = { sql: "", commit: false };
  const connection = vi.fn(async () => {
    const id = ++nextId; let local: any, unlock: (() => void) | undefined;
    const trace = (sql: string, args: any[] = []) => logs.push({ id, sql, args });
    return {
      beginTransaction: async () => { const prev = tail; tail = new Promise<void>(r => { unlock = r; }); await prev; local = structuredClone(state); trace("BEGIN"); },
      commit: async () => { trace("COMMIT"); if (faults.commit) throw new Error("injected COMMIT"); state = local; local = undefined; unlock?.(); },
      rollback: async () => { trace("ROLLBACK"); local = undefined; unlock?.(); }, release: () => trace("RELEASE"),
      execute: async (raw: string, args: any[] = []) => {
        const sql = raw.replace(/\s+/g, " ").trim(); trace(sql, args); const s = local ?? state; const result = (v: any) => [structuredClone(v), []];
        if (/^(CREATE|ALTER|DROP|TRUNCATE)/.test(sql)) throw new Error("DDL FORBIDDEN");
        if (faults.sql && sql.includes(faults.sql)) throw new Error(`injected ${faults.sql}`);
        if (sql.startsWith("SELECT id, COALESCE(balance")) return result([{ id: args[0] }]);
        if (sql.startsWith("SELECT id,role FROM users")) return result([{ id: args[0], role: args[0] === 9 ? "super_admin" : "parent" }]);
        if (sql.includes("FROM miban_orders")) return result([s.order]);
        if (sql.includes("FROM miban_order_sellers")) return result([{supplier_id:5,seller_json:JSON.stringify({source:"order_snapshot",status:"verified",supplierId:5,legalName:"虚构测试商家"})}]);
        if (sql.includes("FROM miban_supplier_order_scope")) return result([{ supplierId: 5 }]);
        if (sql.includes("FROM miban_aftersale_item_cases"))return result([]);
        if (sql.includes("FROM miban_aftersale_cases WHERE id")) return result(s.cases.filter((v: any) => v.id === args[0]));
        if (sql.includes("FROM miban_aftersale_cases WHERE order_id")) return result(s.cases.filter((v: any) => v.order_id === args[0]));
        if (sql.includes("FROM miban_aftersale_requests")) return result(s.legacy);
        if (sql.includes("FROM miban_aftersale_events")) return result(s.events.filter((v: any) => v.actor_id === args[0] && v.request_id === args[1]));
        if (sql.startsWith("UPDATE miban_aftersale_cases SET status='escalated',refund_status=")) {
          const row = s.cases.find((v: any) => v.id === args[2] && v.version === args[3] && v.status === args[4]);
          if (!row) return result({ affectedRows: 0 });
          Object.assign(row, { status: "escalated", refund_status: args[0], active_order_id: args[1], version: row.version + 1 }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_aftersale_cases SET status='escalated'")) {
          const row = s.cases.find((v: any) => v.id === args[0] && v.version === args[1] && v.status === args[2]);
          if (!row) return result({ affectedRows: 0 }); row.status = "escalated"; row.version++; return result({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_aftersale_events")) { s.events.push({ actor_id: args[1], request_id: args[2], input_hash: args[4], response_json: args[7] }); return result({ affectedRows: 1 }); }
        throw new Error(`UNHANDLED REJECTED-ESCALATION SQL: ${sql}`);
      },
    };
  });
  const ensureInfrastructure = vi.fn(async () => {});
  const forbiddenMoney = vi.fn(async () => { throw new Error("NO MONEY OPERATION EXPECTED"); });
  const phase2 = { ensurePhase2Infrastructure: vi.fn(async () => {}), syncPhase2: vi.fn(async () => {}), recordRefundFailure: vi.fn(async () => ({ recorded: false })) };
  const dependencies = { connection, ensureInfrastructure, cancelOrder: forbiddenMoney as any,
    ...phase2,
    restoreBenefits: forbiddenMoney as any, restockOrder: forbiddenMoney as any, readPayments: vi.fn(async () => new Map()) };
  return { get state() { return state; }, logs, faults, connection, ensureInfrastructure,
    forbiddenMoney, service: createMibanAftersaleService(dependencies), router: createMibanAftersaleRouter(dependencies) };
}
let db: ReturnType<typeof fixture>;
const ctx = (actor: any) => ({ user: actor, realUser: actor, isViewingAs: false, isGuest: false, req: {}, res: {} } as any);
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("DATABASE_URL", ""); vi.stubEnv("DEV_BYPASS_AUTH", "false"); db = fixture(); });
afterEach(() => { expect(realDb.forbidden).not.toHaveBeenCalled(); expect(db.forbiddenMoney).not.toHaveBeenCalled(); vi.unstubAllEnvs(); });

describe("buyer rejected new-case platform escalation secure regression", () => {
  it("actual buyer router reopens rejected refund pending + active order, audited within same transaction", async () => {
    const result = await db.router.createCaller(ctx(buyer)).escalate(input());
    expect(result).toMatchObject({ status: "escalated", refundStatus: "pending", version: 3, adminReply: "商家拒绝" });
    expect(db.state.cases[0]).toMatchObject({ status: "escalated", refund_status: "pending", active_order_id: 10, version: 3 });
    expect(db.state.events).toHaveLength(1);
    const txLog = db.logs.filter(v => v.sql !== "RELEASE" && v.sql.includes("FOR UPDATE") || v.sql.startsWith("UPDATE") || v.sql.startsWith("INSERT"));
    expect(new Set(txLog.map(v => v.id)).size).toBe(1);
    const orderLock = db.logs.findIndex(v => v.sql.includes("FROM miban_orders"));
    const caseLock = db.logs.findIndex(v => v.sql.includes("WHERE id=? FOR UPDATE"));
    const allCases = db.logs.findIndex(v => v.sql.includes("WHERE order_id=? ORDER BY id FOR UPDATE"));
    expect(orderLock).toBeLessThan(caseLock); expect(caseLock).toBeLessThan(allCases);
    expect(db.logs.some(v => /^(CREATE|ALTER)/.test(v.sql))).toBe(false);
  });
  it("reopened rejected complaint keeps not_requested, no fake refund", async () => {
    Object.assign(db.state.cases[0], { type: "complaint", refund_status: "not_requested" });
    expect(await db.service.escalate(buyer, input())).toMatchObject({ status: "escalated", refundStatus: "not_requested", walletPayments: [] });
    expect(db.state.cases[0].active_order_id).toBe(10);
  });
  it.each(["shipped", "delivered", "cancelled"])("%s order may lodge platform dispute but approve_refund keeps original unshipped rule", async status => {
    db.state.order.status = status; await db.service.escalate(buyer, input());
    await expect(db.service.process(admin, { id: 7, expectedVersion: 3, requestId: uuid(2), action: "approve_refund" }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.state.cases[0]).toMatchObject({ status: "escalated", refund_status: "pending" });
  });
  it("reopened dispute uses actual D guard to block fulfillment/auto-confirm", async () => {
    await db.service.escalate(buyer, input());
    const tx = await db.connection(); await tx.beginTransaction();
    await expect(assertMibanOrderNoOpenAftersale(tx, 10)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); await tx.rollback(); tx.release();
  });
  it.each(["wrong buyer", "order owner changed", "order number changed"])("%s rejects before replay/update", async scenario => {
    let actor = buyer;
    if (scenario === "wrong buyer") actor = { id: 4, role: "parent" };
    if (scenario === "order owner changed") db.state.order.userId = 4;
    if (scenario === "order number changed") db.state.order.orderNo = "DIFFERENT";
    await expect(db.service.escalate(actor, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.logs.some(v => v.sql.startsWith("UPDATE") || v.sql.startsWith("INSERT"))).toBe(false);
  });
  it("same UUID replays once but rechecks current order ownership before replay", async () => {
    const first = await db.service.escalate(buyer, input()); expect(await db.service.escalate(buyer, input())).toEqual(first);
    expect(db.state.events).toHaveLength(1); db.state.order.userId = 4;
    await expect(db.service.escalate(buyer, input())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("stale version rejects and another active case cannot be stolen", async () => {
    await expect(db.service.escalate(buyer, { ...input(), expectedVersion: 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    db.state.cases.push({ ...rejected(), id: 8, status: "pending", refund_status: "pending", active_order_id: 10 });
    await expect(db.service.escalate(buyer, input())).rejects.toMatchObject({ code: "CONFLICT" });
    expect(db.state.cases[0]).toMatchObject({ status: "rejected", active_order_id: null }); expect(db.state.events).toHaveLength(0);
  });
  it("same-order competing reopened cases serialize; only one owns active_order_id", async () => {
    db.state.cases.push({ ...rejected(), id: 8 });
    const results = await Promise.allSettled([db.service.escalate(buyer, input()), db.service.escalate(buyer, { ...input(2), id: 8 })]);
    expect(results.map(v => v.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(db.state.cases.filter((v: any) => v.active_order_id === 10)).toHaveLength(1); expect(db.state.events).toHaveLength(1);
  });
  it.each(["refunded", "forged rejected refunded", "rejected with refund proof"])("%s cannot reopen", async scenario => {
    if (scenario === "refunded") Object.assign(db.state.cases[0], { status: "refunded", refund_status: "refunded" });
    if (scenario === "forged rejected refunded") db.state.cases[0].refund_status = "refunded";
    if (scenario === "rejected with refund proof") db.state.cases[0].wallet_payments_json = [{ assetCode: "CNY", amount: "4", priceCny: "1", priceUsdt: "0.125", cnyValue: "4" }];
    await expect(db.service.escalate(buyer, input())).rejects.toBeDefined();
    expect(db.logs.some(v => v.sql.startsWith("UPDATE") || v.sql.startsWith("INSERT"))).toBe(false);
  });
  it("negative legacy ID cannot be mutated; legacy data remains untouched", async () => {
    db.state.legacy.push({ id: 99, order_id: 10, status: "completed" }); const before = structuredClone(db.state);
    await expect(db.router.createCaller(ctx(buyer)).escalate({ ...input(), id: -99 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.state).toEqual(before); expect(db.logs).toEqual([]);
  });
  it.each(["UPDATE miban_aftersale_cases", "INSERT INTO miban_aftersale_events", "COMMIT"])("%s failure rolls back reopened case and audit", async fail => {
    if (fail === "COMMIT") db.faults.commit = true; else db.faults.sql = fail;
    const before = structuredClone(db.state); await expect(db.service.escalate(buyer, input())).rejects.toThrow("injected");
    expect(db.state).toEqual(before); expect(db.logs.some(v => v.sql === "ROLLBACK")).toBe(true);
  });
});

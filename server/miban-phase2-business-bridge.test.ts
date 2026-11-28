import { afterEach, describe, expect, it, vi } from "vitest";
const isolation = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("PHASE2 BRIDGE REAL DATABASE FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDb: isolation.forbidden, getDbConnection: isolation.forbidden,
  getDbTransactionConnection: isolation.forbidden, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "phase2-business-bridge-isolated-only" } }));
import { createMibanAftersaleService } from "./miban-aftersale";
import { createFulfillmentService } from "./miban-fulfillment";
import { autoConfirmMibanOrder, runMibanAutoConfirmation } from "./miban-order-auto-confirm";
import { authorizeSupplier } from "./miban-supplier";
import { createMibanPlatformPhase2Hooks, type MibanPhase2HooksDependencies } from "./miban-platform-phase2-hooks";
import { supplierCatalog } from "../shared/miban-supplier";

const buyer = { id: 1, role: "parent" }, merchant = { id: 2, role: "parent" }, admin = { id: 9, role: "super_admin" };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const product = supplierCatalog().products[0];
const now = new Date("2026-11-28T00:00:00Z");
type Trace = { db: any; sql: string; args: any[] };
/** Strict in-memory executor: explicit known business SQL only; no driver, network,
 * DDL or broad empty fallback. New A/B boundaries are spies which write transactional
 * state through the SAME executor, so their rollback is observable, not a no-op. */
function fixture() {
  let state: any = {
    order: { id: 10, orderNo: "BRIDGE10", userId: 1, status: "packing", walletDeductCny: "0", walletDeductUsdt: "0",
      ingredients: JSON.stringify([{ kind: "limited_product", productKey: product.productKey, skuId: product.skus[0].id, quantity: 1 }]),
      receiverName: "虚构收货人", receiverPhone: "13800000000", receiverAddress: "隔离测试地址", trackingCompany: null, trackingNo: null,
      shippedAt: null, autoConfirmAt: null, updatedAt: "2026-11-28 00:00:00" },
    cases: [], audits: [], supplierAudits: [], settlement: [], outbox: [], funds: [], histories: [],
    suppliers: [{ id: 3, name: "虚构商家", active: 1 }],
    members: [{ id: "32", supplier_id: 3, user_id: 2, active: 1 }],
    // Explicit fictional current-member grant, not inferred from merchant/team role.
    // Only the capabilities exercised by this bridge are enabled; membership and
    // matching member_id are re-read by the REAL D11 guard on every transaction.
    grants: [{ supplier_id: "3", user_id: "2", member_id: "32", version: "1",
      responsibility: "employee", job_title: "隔离夹具售后与发货核对员",
      capabilities_json: JSON.stringify({ fulfillment: true, aftersale: true, financeConfirm: true,
        editBasics: false, inventory: false, export: false, fullAddress: false }), updated_at_ms: now.getTime() }],
    exitPlans: [], cancellationPolicies: [], policySnapshots: [], logisticsWork: [], operationTasks: [],
    // This original paid fixture now retains the real business-key/owner/date entry
    // consumed by the actual refund verifier. Separate from newly written refunds.
    originalFunds: [{ id: "100", user_id: 1, ledger_id: 37, amount: "-3.25", note: "[CNY]米伴订单原币扣款 #10", created_at: "2026-11-28T00:00:00Z" }],
    payments: [{ id: 1, order_id: 10, user_id: 1, asset_code: "CNY", amount: "3.25", price_cny: "1", price_usdt: "0.125", cny_value: "3.25", quoted_at: "2026-11-28T00:00:00Z", payment_entry_id: "100", refund_entry_id: null, refunded_at: null, refunded: 0 }],
  };
  const trace: Trace[] = [], connections: any[] = [];
  let active = 0, failure = "";
  const connection = vi.fn(async () => {
    let local: any;
    const db: any = {
      beginTransaction: vi.fn(async () => { expect(local).toBeUndefined(); local = structuredClone(state); active++; trace.push({ db, sql: "BEGIN", args: [] }); }),
      commit: vi.fn(async () => { trace.push({ db, sql: "COMMIT", args: [] }); if (failure === "COMMIT") throw new Error("injected COMMIT"); state = local; local = undefined; active--; }),
      rollback: vi.fn(async () => { trace.push({ db, sql: "ROLLBACK", args: [] }); if (local) active--; local = undefined; }),
      release: vi.fn(() => { expect(local).toBeUndefined(); trace.push({ db, sql: "RELEASE", args: [] }); }),
      execute: vi.fn(async (raw: string, args: any[] = []) => {
        const sql = raw.replace(/\s+/g, " ").trim(); trace.push({ db, sql, args });
        const s = local ?? state, result = (value: any) => [structuredClone(value), []];
        if (/^(CREATE|ALTER|DROP|TRUNCATE)/.test(sql)) throw new Error("BRIDGE DDL FORBIDDEN");
        if (failure && sql.includes(failure)) throw new Error(`injected ${failure}`);
        if (sql === "BRIDGE SETTLEMENT" || sql === "BRIDGE OUTBOX" || sql === "BRIDGE SNAPSHOT") {
          expect(local).toBeDefined(); s[sql === "BRIDGE OUTBOX" ? "outbox" : "settlement"].push(args); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT id,role FROM users")) return result([buyer, merchant, admin].filter(u => u.id === args[0]));
        if (sql.startsWith("SELECT id, COALESCE(balance") || sql.startsWith("SELECT id FROM users")) return result([{ id: args[0], balance: "100", cny_balance: "100" }]);
        if (/^SELECT (?:id,(?:name,)?active|active,id) FROM miban_suppliers/.test(sql)) return result(s.suppliers.filter((r: any) => String(r.id) === String(args[0])));
        if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE") return result(s.suppliers.filter((r: any) => String(r.id) === String(args[0])).map((r: any) => ({ ...r, id: String(r.id) })));
        if (/^SELECT active(?:,user_id)? FROM miban_supplier_members/.test(sql)) return result(s.members.filter((r: any) => String(r.supplier_id) === String(args[0]) && String(r.user_id) === String(args[1])));
        if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(s.members.filter((r: any) => String(r.supplier_id) === String(args[0]) && String(r.user_id) === String(args[1])).map((r: any) => ({ memberId: r.id, active: r.active })));
        if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(s.grants.filter((r: any) => r.supplier_id === String(args[0]) && r.user_id === String(args[1])));
        if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return result(s.exitPlans.filter((r: any) => String(r.supplier_id) === String(args[0])));
        if (sql === "SELECT * FROM miban_d21_cancellation_policies ORDER BY version DESC FOR SHARE") return result(s.cancellationPolicies);
        if (sql === "INSERT INTO miban_d21_case_policy_snapshots (case_id,order_id,user_id,policy_json,requested_at_ms) VALUES (?,?,?,?,?)") {
          if (!local) throw new Error("BRIDGE POLICY SNAPSHOT REQUIRES TRANSACTION");
          s.policySnapshots.push({ case_id: args[0], order_id: args[1], user_id: args[2], policy_json: args[3], requested_at_ms: args[4] });
          return result({ affectedRows: 1 });
        }
        if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id,series_key FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE") return result(String(args[0]) === "10" ? [{ supplier_id: "3", series_key: product.seriesKey }] : []);
        if (sql.includes("FROM miban_supplier_order_scope")) return result([{ orderId: 10, supplierId: 3, seriesKey: product.seriesKey }]);
        if (sql.includes("FROM miban_product_basics")) return result([]);
        if (sql === "SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE") return result(args[0] === 10 ? [{ supplier_id: 3, seller_json: JSON.stringify({ source: "order_snapshot", status: "verified", supplierId: 3, legalName: "虚构商家" }) }] : []);
        if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result([]);
        if (sql === "SELECT execution_id FROM miban_aftersale_item_refund_executions WHERE order_id = ? LIMIT 1 FOR SHARE") return result([]);
        if (sql.includes("GET_LOCK")) return result([{ acquired: 1 }]);
        if (sql.includes("RELEASE_LOCK")) return result([{ released: 1 }]);
        if (sql.startsWith("SELECT id FROM miban_orders WHERE status")) return result(s.order.status === "shipped" ? [{ id: 10 }] : []);
        if (sql.startsWith("SELECT id,trackingCompany,trackingNo")) return result([]);
        if (sql.startsWith("SELECT id,orderNo,status,autoConfirmAt")) return result(s.order.status === "shipped" && s.order.autoConfirmAt ? [s.order] : []);
        if (sql.includes("FROM miban_orders")) return result([s.order]);
        if (sql.startsWith("SELECT * FROM miban_aftersale_events")) return result(s.audits.filter((a: any) => a.actor_id === args[0] && a.request_id === args[1]));
        if (sql.includes("FROM miban_aftersale_cases WHERE order_id")) return result(s.cases.filter((c: any) => c.order_id === args[0]));
        if (sql.includes("FROM miban_aftersale_cases WHERE id")) return result(s.cases.filter((c: any) => c.id === args[0]));
        if (sql.includes("FROM miban_aftersale_requests")) return result([]);
        if (sql.startsWith("INSERT INTO miban_aftersale_cases")) {
          s.cases.push({ id: 1, order_id: args[0], order_no: args[1], user_id: args[2], supplier_id: args[3], type: args[4], reason: args[5],
            status: "pending", refund_status: args[6], version: 1, active_order_id: args[7], wallet_payments_json: null, admin_reply: null, created_at: "2026-11-28" });
          return result({ insertId: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_aftersale_events")) { s.audits.push({ actor_id: args[1], request_id: args[2], input_hash: args[4], response_json: args[7] }); return result({ insertId: s.audits.length }); }
        if (sql.startsWith("UPDATE miban_aftersale_cases SET status=?")) {
          Object.assign(s.cases[0], { status: args[0], refund_status: args[1], admin_reply: args[2], wallet_payments_json: args[3], active_order_id: args[4], version: s.cases[0].version + 1 }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_aftersale_cases SET status='escalated'")) { s.cases[0].status = "escalated"; s.cases[0].version++; return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT id FROM miban_supplier_audit")) return result(s.supplierAudits.map((_: any, i: number) => ({ id: i + 1 })));
        if (sql.startsWith("INSERT INTO miban_supplier_audit")) { s.supplierAudits.push(args); return result({ insertId: s.supplierAudits.length }); }
        if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id FROM miban_order_sellers WHERE order_id=? FOR UPDATE") return result(String(args[0]) === "10" ? [{ supplier_id: "3" }] : []);
        if (sql === "SELECT CAST(id AS CHAR) AS id FROM miban_supplier_audit WHERE order_id=? AND action IN ('ship','correct_tracking') ORDER BY id DESC LIMIT 1 FOR UPDATE") return result(s.supplierAudits.map((a: any[], i: number) => ({ a, id: String(i + 1) })).filter((r: any) => String(r.a[2]) === String(args[0]) && ["ship", "correct_tracking"].includes(r.a[3])).slice(-1).map((r: any) => ({ id: r.id })));
        if (sql === "UPDATE miban_d28_logistics_work SET status='superseded',updated_at=? WHERE order_id=? AND shipment_version<>? AND status<>'superseded'") {
          const found = s.logisticsWork.filter((r: any) => r.order_id === args[1] && r.shipment_version !== args[2] && r.status !== "superseded");
          found.forEach((r: any) => Object.assign(r, { status: "superseded", updated_at: args[0] })); return result({ affectedRows: found.length });
        }
        if (sql === "UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE order_id=? AND category='logistics_exception' AND task_key LIKE 'd28:%' AND task_key<>? AND status<>'resolved'") {
          const found = s.operationTasks.filter((r: any) => r.order_id === args[1] && r.category === "logistics_exception" && r.task_key.startsWith("d28:") && r.task_key !== args[2] && r.status !== "resolved");
          found.forEach((r: any) => Object.assign(r, { status: "resolved", version: r.version + 1, updated_at: args[0] })); return result({ affectedRows: found.length });
        }
        if (sql === "INSERT IGNORE INTO miban_d28_logistics_work (work_key,order_id,shipment_version,observation,status,attempts,next_attempt_at,last_code,callback_received_at,created_at,updated_at) VALUES (?,?,?,'unknown','awaiting_enable',0,?,NULL,NULL,?,?)") {
          if (!local) throw new Error("BRIDGE LOGISTICS INTENT REQUIRES TRANSACTION");
          if (s.logisticsWork.some((r: any) => r.work_key === args[0])) return result({ affectedRows: 0 });
          s.logisticsWork.push({ work_key: args[0], order_id: args[1], shipment_version: args[2], observation: "unknown", status: "awaiting_enable", attempts: 0, next_attempt_at: args[3], last_code: null, callback_received_at: null, created_at: args[4], updated_at: args[5] });
          return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_orders SET status='shipped'")) { Object.assign(s.order, { status: "shipped", trackingCompany: args[0], trackingNo: args[1] }); if (sql.includes("shippedAt=?")) Object.assign(s.order, { shippedAt: args[2], autoConfirmAt: args[3] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_orders SET status = 'delivered'")) { s.order.status = "delivered"; return result({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_orders SET status = 'cancelled'")) { s.order.status = "cancelled"; return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT * FROM miban_order_wallet_payments")) return result(s.payments);
        if (sql.startsWith("SELECT id, status FROM miban_commissions")) return result([]);
        if (sql.startsWith("UPDATE miban_commissions")) return result({ affectedRows: 0 });
        if (sql.startsWith("SELECT ledger_id FROM af_manual_balances")) return result([]);
        if (sql.startsWith("INSERT INTO af_manual_balances")) { const id = s.funds.length + 1; s.funds.push({ id, user_id: args[1], ledger_id: args[0], amount: args[2], note: args[3], created_at: "2026-11-28T00:00:00Z" }); return result({ insertId: String(id) }); }
        if (sql.startsWith("SELECT amount FROM af_manual_balances WHERE id")) return result(s.funds.filter((f: any) => String(f.id) === String(args[0])));
        if (sql.startsWith("INSERT INTO balance_history")) { s.histories.push(args); return result({ insertId: s.histories.length }); }
        if (sql.startsWith("UPDATE miban_order_wallet_payments")) { Object.assign(s.payments[0], { refunded: 1, refund_entry_id: Number(args[0]), refunded_at: "2026-11-28T00:00:00Z", refunded_by: args[1] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT u.* FROM miban_benefit_usages") || sql.startsWith("SELECT product_key, sku_id, delta_qty")) return result([]);
        if (sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id = ? LIMIT 1 FOR SHARE") return result([...s.originalFunds, ...s.funds].filter((f: any) => String(f.id) === String(args[0])));
        if (sql === "SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY order_id FOR SHARE") return result(s.payments.filter((p: any) => String(p.payment_entry_id) === String(args[0]) && p.asset_code === args[1]));
        if (sql === "SELECT product_key,sku_id FROM miban_limited_stock_movements WHERE event_type='cancel_restock' AND order_id=? ORDER BY product_key,sku_id FOR UPDATE") return result([]); // This business bridge has no physical stock deduction/recovery.
        throw new Error(`BRIDGE UNHANDLED SQL: ${sql}`);
      }),
    };
    connections.push(db); return db;
  });
  const dependencies = {
    ensureSettlement: vi.fn(async () => { expect(active).toBe(0); trace.push({ db: null, sql: "PREPARE SETTLEMENT", args: [] }); }),
    ensureOperations: vi.fn(async () => { expect(active).toBe(0); trace.push({ db: null, sql: "PREPARE OPERATIONS", args: [] }); }),
    snapshotSettlement: vi.fn(async (db: any, orderId: number, actorId: number) => { await db.execute("BRIDGE SNAPSHOT", [orderId, actorId]); return undefined as unknown as Awaited<ReturnType<MibanPhase2HooksDependencies["snapshotSettlement"]>>; }),
    syncSettlement: vi.fn(async (db: any, orderId: number, actorId: number, eventKey?: string) => { await db.execute("BRIDGE SETTLEMENT", [orderId, actorId, eventKey]); return undefined as unknown as Awaited<ReturnType<MibanPhase2HooksDependencies["syncSettlement"]>>; }),
    recordEvent: vi.fn(async (db: any, event: any) => { await db.execute("BRIDGE OUTBOX", [event]); }),
  };
  // The actual hooks module is imported unmocked. Only module A/B boundaries are injected.
  const hooks = createMibanPlatformPhase2Hooks(dependencies);
  const recordRefundFailure = vi.fn(async (input: any, deps: any) => {
    expect(active).toBe(0); expect(deps.connection).toBe(connection);
    expect(trace[trace.length - 1].sql).toBe("RELEASE");
    trace.push({ db: null, sql: "RECORD REFUND FAILURE", args: [input] });
    return { recorded: true };
  });
  const service = createMibanAftersaleService({ connection, ensureInfrastructure: async () => {},
    ensurePhase2Infrastructure: () => hooks.prepare(connection), syncPhase2: hooks.changed, recordRefundFailure });
  const shipping = createFulfillmentService(connection, authorizeSupplier, { prepare: () => hooks.prepare(connection), sync: hooks.changed });
  return { service, shipping, hooks, dependencies, recordRefundFailure, connection, connections, trace,
    get state() { return state; }, setFailure(value: string) { failure = value; } };
}
type Fixture = ReturnType<typeof fixture>;
const submit = { orderId: 10, orderNo: "BRIDGE10", type: "refund" as const, reason: "未发货整单退款", requestId: uuid(1) };
async function mutate(f: Fixture, kind: string) {
  if (kind === "submit") return f.service.submit(buyer, submit);
  if (kind === "escalate") return f.service.escalate(buyer, { id: 1, expectedVersion: 1, requestId: uuid(2) });
  return f.service.process(kind === "intervene" ? admin : merchant, { id: 1, expectedVersion: 1, requestId: uuid(2),
    supplierId: kind === "intervene" ? undefined : 3, action: kind as "reply" | "reject" | "intervene" | "approve_refund", reply: "隔离测试核对" });
}
function assertBoundary(f: Fixture, audit: string, eventKey: string, actorId: number, eventType: string) {
  const calls = f.dependencies.syncSettlement.mock.calls;
  const call = calls[calls.length - 1], db = call[0];
  expect(call.slice(1)).toEqual([10, actorId, eventKey]);
  expect(f.dependencies.recordEvent).toHaveBeenLastCalledWith(db, { orderId: 10, actorId, eventType, eventKey });
  const tx = f.trace.filter(t => t.db === db), index = (prefix: string) => tx.findIndex(t => t.sql.startsWith(prefix));
  expect(index(audit)).toBeGreaterThan(index("BEGIN"));
  expect(index("BRIDGE SETTLEMENT")).toBeGreaterThan(index(audit));
  expect(index("BRIDGE OUTBOX")).toBeGreaterThan(index("BRIDGE SETTLEMENT"));
  expect(index("COMMIT")).toBeGreaterThan(index("BRIDGE OUTBOX"));
  expect(db.commit).toHaveBeenCalledTimes(1); expect(db.rollback).not.toHaveBeenCalled();
  expect(tx[tx.length - 1].sql).toBe("RELEASE");
}
afterEach(() => { expect(isolation.forbidden).not.toHaveBeenCalled(); });

describe("phase2 actual aftersale -> actual hook factory -> same physical transaction", () => {
  const kinds = ["submit", "reply", "reject", "intervene", "approve_refund", "escalate"];
  it.each(kinds)("%s writes original business audit, settlement then outbox before one commit", async kind => {
    const f = fixture(); if (kind !== "submit") await f.service.submit(buyer, submit);
    await mutate(f, kind);
    expect(f.recordRefundFailure).not.toHaveBeenCalled();
    assertBoundary(f, "INSERT INTO miban_aftersale_events", `aftersale:1:${kind === "submit" ? 1 : 2}`,
      kind === "submit" || kind === "escalate" ? 1 : kind === "intervene" ? 9 : 2,
      kind === "approve_refund" ? "refund_updated" : "aftersale_updated");
    const prepare = f.trace.findIndex(t => t.sql === "PREPARE OPERATIONS");
    expect(prepare).toBeLessThan(f.trace.findIndex(t => t.sql === "BEGIN"));
    if (kind === "approve_refund") {
      expect(f.state.funds.map((v: any) => v.amount)).toEqual(["3.25"]);
      expect(f.state.payments[0]).toMatchObject({ refunded: 1, refund_entry_id: 1 });
      expect(f.state.order.status).toBe("cancelled"); expect(f.state.cases[0].refund_status).toBe("refunded");
    }
  });
  it.each(kinds.flatMap(kind => ["BRIDGE SETTLEMENT", "BRIDGE OUTBOX"].map(fail => ({ kind, fail }))))(
    "$kind $fail rejects and rolls back business, audit, original native refund and new records", async ({ kind, fail }) => {
      const f = fixture(); if (kind !== "submit") await f.service.submit(buyer, submit);
      const before = structuredClone(f.state); f.setFailure(fail);
      await expect(mutate(f, kind)).rejects.toThrow(`injected ${fail}`);
      expect(f.state).toEqual(before);
      const db = f.connections[f.connections.length - 1]; expect(db.rollback).toHaveBeenCalledOnce(); expect(db.commit).not.toHaveBeenCalled(); expect(db.release).toHaveBeenCalledOnce();
      const tx = f.trace.filter(t => t.db === db);
      expect(tx.some(t => t.sql.startsWith("INSERT INTO miban_aftersale_events"))).toBe(true);
      expect(tx.slice(-2).map(t => t.sql)).toEqual(["ROLLBACK", "RELEASE"]);
      if (fail === "BRIDGE SETTLEMENT") expect(tx.some(t => t.sql === "BRIDGE OUTBOX")).toBe(false);
    });
});

async function shippingInput(f: Fixture, mode: "ship" | "correct") {
  const preview = await f.shipping.preview(merchant, { supplierId: 3, mode, rows: [{ orderNo: "BRIDGE10", trackingCompany: "SF", trackingNo: "BRIDGE-TRACK" }] });
  expect(preview.validCount).toBe(1);
  return { supplierId: 3, mode, rows: preview.rows.map(row => ({ orderNo: row.orderNo, trackingCompany: row.trackingCompany, trackingNo: row.trackingNo, revision: row.revision! })) };
}
describe("phase2 actual fulfillment bridge", () => {
  it.each(["ship", "correct"] as const)("%s hooks use row audit executor and preserve revision event key", async mode => {
    const f = fixture(); if (mode === "correct") Object.assign(f.state.order, { status: "shipped", trackingCompany: "SF", trackingNo: "OLD" });
    const input = await shippingInput(f, mode); expect((await f.shipping.apply(merchant, input, now)).successCount).toBe(1);
    assertBoundary(f, "INSERT INTO miban_supplier_audit", `fulfillment:10:${input.rows[0].revision}`, 2, "order_updated");
  });
  it.each(["BRIDGE SETTLEMENT", "BRIDGE OUTBOX"])("%s failure keeps original shipment/timestamps/audit and releases locked session", async fail => {
    const f = fixture(), input = await shippingInput(f, "ship"), before = structuredClone(f.state); f.setFailure(fail);
    const result = await f.shipping.apply(merchant, input, now); expect(result.successCount).toBe(0); expect(result.results[0].success).toBe(false);
    expect(f.state).toEqual(before); const db = f.connections[f.connections.length - 1];
    expect(db.commit).not.toHaveBeenCalled(); expect(db.rollback).toHaveBeenCalledOnce(); expect(db.release).toHaveBeenCalledOnce();
    const tx = f.trace.filter(t => t.db === db); expect(tx.some(t => t.sql.startsWith("INSERT INTO miban_supplier_audit"))).toBe(true);
    expect(tx.findIndex(t => t.sql === "ROLLBACK")).toBeLessThan(tx.findIndex(t => t.sql.includes("RELEASE_LOCK")));
  });
});

describe("phase2 actual auto-confirm bridge", () => {
  it("actual dispute guard, conditional update, actor0 settlement/outbox use original physical connection", async () => {
    const f = fixture(); Object.assign(f.state.order, { status: "shipped", autoConfirmAt: "2026-11-01T00:00:00Z" });
    const result = await autoConfirmMibanOrder({ orderId: 10, now, connectionFactory: f.connection, syncPhase2: f.hooks.changed });
    expect(result.confirmed).toBe(true); assertBoundary(f, "UPDATE miban_orders", "auto-receipt:10", 0, "order_updated");
    expect(f.state.order.status).toBe("delivered"); expect(f.dependencies.ensureSettlement).not.toHaveBeenCalled();
  });
  it.each(["BRIDGE SETTLEMENT", "BRIDGE OUTBOX", "COMMIT"])("%s failure cannot expose confirmed order or persist new records", async fail => {
    const f = fixture(); Object.assign(f.state.order, { status: "shipped", autoConfirmAt: "2026-11-01T00:00:00Z" });
    const before = structuredClone(f.state); f.setFailure(fail);
    await expect(autoConfirmMibanOrder({ orderId: 10, now, connectionFactory: f.connection, syncPhase2: f.hooks.changed })).rejects.toThrow(`injected ${fail}`);
    expect(f.state).toEqual(before); const db = f.connections[0]; expect(db.rollback).toHaveBeenCalledOnce(); expect(db.release).toHaveBeenCalledOnce();
  });
  it("cycle forwards hook to candidate transaction, never the read-only scan", async () => {
    const f = fixture(); Object.assign(f.state.order, { status: "shipped", autoConfirmAt: "2026-11-01T00:00:00Z" });
    expect(await runMibanAutoConfirmation({ now, connectionFactory: f.connection, syncPhase2: f.hooks.changed })).toEqual({ scanned: 1, confirmed: 1, protectedByDispute: 0 });
    expect(f.dependencies.syncSettlement.mock.calls[0][0]).toBe(f.connections[1]);
    expect(f.connections[0].beginTransaction).not.toHaveBeenCalled(); expect(f.connections[0].release).toHaveBeenCalledOnce();
  });
});

describe("phase2 actual hook boundaries supporting isolated root fixtures", () => {
  it("ordinary created hook only emits outbox, never manufactures a settlement snapshot", async () => {
    const f = fixture(), db = await f.connection(); await db.beginTransaction(); await f.hooks.created(db, 10, 1); await db.commit(); db.release();
    expect(f.dependencies.snapshotSettlement).not.toHaveBeenCalled(); expect(f.dependencies.syncSettlement).not.toHaveBeenCalled();
    expect(f.dependencies.recordEvent).toHaveBeenCalledWith(db, { orderId: 10, actorId: 1, eventType: "order_created", eventKey: "order-created:10" });
    expect(f.state.settlement).toEqual([]); expect(f.state.outbox).toHaveLength(1);
  });
  it("paid hook snapshots before event on borrowed executor, never opens lifecycle or another connection", async () => {
    const f = fixture(), db = await f.connection(); await db.beginTransaction(); await f.hooks.paid(db, 10, 1);
    expect(f.connection).toHaveBeenCalledOnce(); expect(db.commit).not.toHaveBeenCalled(); expect(db.rollback).not.toHaveBeenCalled();
    expect(f.dependencies.snapshotSettlement).toHaveBeenCalledWith(db, 10, 1);
    expect(f.dependencies.recordEvent).toHaveBeenCalledWith(db, { orderId: 10, actorId: 1, eventType: "order_created", eventKey: "order-paid:10" });
    expect(f.trace.filter(t => t.db === db).map(t => t.sql)).toEqual(["BEGIN", "BRIDGE SNAPSHOT", "BRIDGE OUTBOX"]);
    await db.rollback(); db.release(); expect(f.state.settlement).toEqual([]); expect(f.state.outbox).toEqual([]);
  });
});

describe("phase2 actual refund execution failure recording boundary", () => {
  it("actual cancel fund-write failure records only after original wallet rollback/release", async () => {
    const f = fixture(); await f.service.submit(buyer, submit); const before = structuredClone(f.state);
    f.setFailure("INSERT INTO af_manual_balances");
    await expect(mutate(f, "approve_refund")).rejects.toThrow("injected INSERT INTO af_manual_balances");
    expect(f.state).toEqual(before); expect(f.recordRefundFailure).toHaveBeenCalledOnce();
    expect(f.recordRefundFailure).toHaveBeenCalledWith({ actor: merchant, orderId: 10, caseId: 1, requestId: uuid(2), failureCode: "REFUND_TRANSACTION_FAILED" }, { connection: f.connection });
    const failureIndex = f.trace.findIndex(t => t.sql === "RECORD REFUND FAILURE");
    const rollbackIndex = f.trace.findIndex(t => t.sql === "ROLLBACK");
    expect(rollbackIndex).toBeGreaterThan(-1); expect(failureIndex).toBeGreaterThan(rollbackIndex);
    expect(f.trace[failureIndex - 1].sql).toBe("RELEASE");
  });
  it.each(["wrong merchant", "stale version", "forged original refund", "shipped"])("%s refuses before refund execution and never records a false refund failure", async kind => {
    const f = fixture(); await f.service.submit(buyer, submit);
    const actor = kind === "wrong merchant" ? { id: 4, role: "parent" } : merchant;
    if (kind === "forged original refund") f.state.payments[0].refunded = 1;
    if (kind === "shipped") f.state.order.status = "shipped";
    const before = structuredClone(f.state);
    await expect(f.service.process(actor, { id: 1, expectedVersion: kind === "stale version" ? 2 : 1, requestId: uuid(2), supplierId: 3, action: "approve_refund" })).rejects.toBeDefined();
    expect(f.state).toEqual(before); expect(f.recordRefundFailure).not.toHaveBeenCalled();
    expect(f.trace.some(t => t.sql.startsWith("INSERT INTO af_manual_balances"))).toBe(false);
  });
  it("recording failure keeps original exact execution Error and emits only static safe diagnostic", async () => {
    const f = fixture(); await f.service.submit(buyer, submit);
    const original = new Error("original isolated refund execution failure"), recording = new Error("private failure detail must not escape");
    const originalFactory = f.connection.getMockImplementation()!;
    f.connection.mockImplementation(async () => {
      const db = await originalFactory();
      const execute = db.execute;
      db.execute = vi.fn(async (sql: string, args?: any[]) => {
        if (sql.startsWith("INSERT INTO af_manual_balances")) throw original;
        return execute(sql, args);
      });
      return db;
    });
    f.recordRefundFailure.mockRejectedValueOnce(recording);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(mutate(f, "approve_refund")).rejects.toBe(original);
      expect(f.recordRefundFailure).toHaveBeenCalledOnce();
      expect(log).toHaveBeenCalledWith("[Miban aftersale] REFUND_FAILURE_RECORD_UNAVAILABLE; original refund failure preserved");
      expect(log.mock.calls.flat().join(" ")).not.toContain(recording.message);
      expect(f.state.funds).toEqual([]); expect(f.state.order.status).toBe("packing");
    } finally { log.mockRestore(); }
  });
});

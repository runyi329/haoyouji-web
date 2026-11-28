import { beforeEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
import { readFileSync } from "node:fs";
vi.mock("./db", () => ({ getDbTransactionConnection: vi.fn(() => { throw new Error("DEFAULT_DB_FORBIDDEN"); }) }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { createMibanOperationsRouter, createMibanOperationsService, ensureMibanOperationsInfrastructure, recordMibanOperationEventInTransaction, recordMibanRefundExecutionFailure, runMibanOperationsCycle, type OperationsConnection } from "./miban-operations";
import { mibanOperationEventSchema, mibanOperationsTakeSchema } from "../shared/miban-operations";
import { MIBAN_OPERATIONS_DDL } from "./miban-operations-schema";

type Store = { users: any[]; orders: any[]; scope: any[]; suppliers: any[]; members: any[]; cases: any[]; itemCases: any[]; financialEvidence: any[]; legacy: any[]; payments: any[]; tasks: any[]; state: any[]; outbox: any[]; inbox: any[]; requests: any[]; audits: any[]; failures: any[]; rule: any[]; cursor: any[]; exitPlans: any[]; capabilities: any[]; leases: any[]; cycles: any[]; resources: any[]; series: any[]; profiles: any[]; logisticsWork: any[]; inventoryEvents: any[] };
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const now = Date.parse("2026-11-28T04:00:00Z");
function fixture() {
  let store: Store = { users: [{ id: 1, role: "super_admin" }, { id: 2, role: "parent" }, { id: 3, role: "parent" }, { id: 4, role: "parent" }],
    orders: [{ id: 10, orderNo: "B-10", userId: 2, status: "packing", createdAt: "2026-11-25T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z", scheduledShipDate: null }],
    scope: [{ orderId: 10, scopeSupplierId: 5, sellerSupplierId: 5, sellerOrderId: 10 }], suppliers: [{ id: 5, name: "QA商家5", active: 1 }, { id: 6, name: "QA商家6", active: 1 }], members: [{ id: 53, supplier_id: 5, user_id: 3, active: 1 }, { id: 64, supplier_id: 6, user_id: 4, active: 1 }],
    cases: [], itemCases: [], financialEvidence: [], legacy: [], payments: [{ order_id: 10, user_id: 2, asset_code: "ETH", amount: "0.000000000000000001", refunded: 0, refund_entry_id: null }], tasks: [], state: [], outbox: [], inbox: [], requests: [], audits: [], failures: [], rule: [], cursor: [], exitPlans: [], capabilities: [], leases: [], cycles: [], resources: [], series: [], profiles: [], logisticsWork: [], inventoryEvents: [] };
  // Explicit QA grants belong only to the two original members and their stable
  // membership IDs. No finance, export, inventory or full-address authority.
  store.capabilities = store.members.map(m => ({ supplier_id: m.supplier_id, user_id: m.user_id, member_id: String(m.id), version: "1", responsibility: "employee", job_title: "QA售后岗位", capabilities_json: JSON.stringify({ fulfillment: false, aftersale: true, editBasics: false, inventory: false, export: false, financeConfirm: false, fullAddress: false }), updated_at_ms: now }));
  const trace: Array<{ sql: string; values: unknown[]; connection: number }> = [];
  let inboxFailure = false, missing = "", count = 0, active = false;
  let unlock: (() => void) | null = null;
  const queued: Array<() => void> = [];
  async function lock() { if (!active) { active = true; return; } await new Promise<void>(resolve => queued.push(resolve)); }
  function release() { const next = queued.shift(); if (next) next(); else active = false; }
  const result = (data: unknown = []) => Promise.resolve([copy(data), []]);
  const sqlPage = (sql: string) => {
    const match = /LIMIT (\d+)(?: OFFSET (\d+))?/.exec(sql);
    if (!match) throw new Error(`EXPECTED_LITERAL_PAGE: ${sql}`);
    return { limit: Number(match[1]), offset: Number(match[2] ?? 0) };
  };
  function currentSupplierAllowed(orderId: number, sid: number): boolean {
    const order = store.orders.find(o => o.id === orderId), ps = store.payments.filter(p => p.order_id === orderId);
    const valid = ps.every(p => p.user_id === order?.userId && typeof p.amount === "string" && /^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(p.amount) && BigInt(p.amount.replace(".", "")) > BigInt(0) && [0, 1].includes(p.refunded));
    const entry = (p: any) => /^\d+$/.test(String(p.refund_entry_id)) && BigInt(String(p.refund_entry_id)) > BigInt(0);
    const full = ps.length > 0 && valid && ps.every(p => p.refunded === 1 && entry(p));
    return store.scope.some(s => s.orderId === orderId && s.scopeSupplierId === sid && s.sellerSupplierId === sid && s.sellerOrderId)
      && !store.itemCases.some(c => String(c.order_id) === String(orderId) && (c.user_id == null || Number(c.user_id) !== order?.userId || c.supplier_id == null || Number(c.supplier_id) !== sid || c.escalated == null || Number(c.escalated) !== 0 || c.status == null || !["pending", "approved", "returning", "accepted", "shipped", "rejected", "refunded", "received"].includes(c.status)))
      && !store.cases.some(c => c.order_id === orderId && (c.status == null || !["pending", "replied", "rejected", "refunded"].includes(c.status) || c.supplier_id == null || c.supplier_id !== sid || ["needs_review", "failed"].includes(c.refund_status) || c.status === "refunded" && (c.refund_status !== "refunded" || !full) || c.refund_status === "refunded" && !full))
      && !store.legacy.some(l => l.order_id === orderId && l.status !== "rejected") && valid && !ps.some(p => p.refunded === 1 && !entry(p))
      && (order?.status !== "cancelled" || full) && (!store.failures.some(f => f.order_id === orderId) || full);
  }
  const factory = async (): Promise<OperationsConnection> => {
    const cid = ++count; let before: Store | null = null, savepoint: Store | null = null, held = false;
    return {
      async beginTransaction() { await lock(); held = true; before = copy(store); trace.push({ sql: "BEGIN", values: [], connection: cid }); },
      async commit() { before = null; trace.push({ sql: "COMMIT", values: [], connection: cid }); if (held) { held = false; release(); } },
      async rollback() { if (before) store = before; trace.push({ sql: "ROLLBACK", values: [], connection: cid }); if (held) { held = false; release(); } },
      release() { if (held) { held = false; release(); } },
      async execute(sql: string, values: unknown[] = []): Promise<unknown> {
        trace.push({ sql, values, connection: cid });
        if (missing && sql.includes(missing)) throw { code: "ER_NO_SUCH_TABLE" };
        if (sql.startsWith("CREATE TABLE")) return result({ affectedRows: 0 });
        if (sql.startsWith("SAVEPOINT")) { savepoint = copy(store); return result(); }
        if (sql.startsWith("ROLLBACK TO SAVEPOINT")) { if (savepoint) store = copy(savepoint); return result(); }
        if (sql.startsWith("RELEASE SAVEPOINT")) { savepoint = null; return result(); }
        if (sql.startsWith("INSERT INTO miban_d34_lease")) { if (!store.leases.length) store.leases.push({ lease_key: "operations", token: null, lease_until_ms: null, run_id: null }); return result({ affectedRows: 1 }); }
        if (/^SELECT (\*|token,lease_until_ms|token) FROM miban_d34_lease WHERE lease_key='operations' FOR UPDATE$/.test(sql)) return result(store.leases);
        if (sql.startsWith("UPDATE miban_d34_lease")) {
          const lease = store.leases[0]; if (!lease) return result({ affectedRows: 0 });
          if (sql.includes("SET token=?")) Object.assign(lease, { token: values[0], lease_until_ms: values[1], run_id: values[2] });
          else if (sql.includes("SET token=NULL")) { if (lease.token !== values[0]) return result({ affectedRows: 0 }); Object.assign(lease, { token: null, lease_until_ms: null }); }
          else { if (lease.token !== values[1]) return result({ affectedRows: 0 }); lease.lease_until_ms = values[0]; }
          return result({ affectedRows: 1 });
        }
        if (sql === "SELECT * FROM miban_d34_cycles WHERE run_id=? FOR UPDATE") return result(store.cycles.filter(c => c.run_id === values[0]));
        if (sql.startsWith("INSERT INTO miban_d34_cycles")) {
          if (store.cycles.some(c => c.run_id === values[0])) throw { code: "ER_DUP_ENTRY" };
          store.cycles.push({ run_id: values[0], token: values[1], status: "running", started_at_ms: values[2], ended_at_ms: null, duration_ms: null, error_code: null, result_json: values[3] }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_d34_cycles")) {
          const abandoned = sql.includes("status='abandoned'"), withResult = sql.includes("result_json=?");
          const runId = values[abandoned ? 2 : withResult ? 5 : 4], token = values[withResult ? 6 : 5];
          const c = store.cycles.find(c => c.run_id === runId && c.status === "running" && (abandoned || c.token === token));
          if (!c) return result({ affectedRows: 0 });
          Object.assign(c, { status: abandoned ? "abandoned" : values[0], ended_at_ms: values[abandoned ? 0 : 1], duration_ms: Number(values[abandoned ? 1 : 2]) - c.started_at_ms, error_code: abandoned ? "LEASE_EXPIRED" : values[3] });
          if (withResult) c.result_json = values[4]; return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT CAST(primary_id AS CHAR) AS primary_id,CAST(backup_id AS CHAR) AS backup_id FROM miban_d34_duty")) return result();
        if (sql.startsWith("SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key")) return result();
        if (sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE") return result(store.series);
        if (sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE") return result(store.suppliers.map(s => ({ id: String(s.id), active: s.active })));
        if (sql === "SELECT CAST(owner_id AS CHAR) AS owner_id,review_hours,CAST(version AS CHAR) AS version,last_reviewed_at_ms FROM miban_d18_responsibility WHERE supplier_id=? FOR UPDATE") return result();
        if (/^SELECT CAST\(id AS CHAR\) AS id FROM miban_suppliers WHERE (active=1 AND )?id>(\?|0) ORDER BY id LIMIT \d+$/.test(sql)) return result(store.suppliers.filter(s => (!sql.includes("active=1") || s.active === 1) && s.id > Number(sql.includes("id>?") ? values[0] : 0)).sort((a,b) => a.id-b.id).slice(0, sqlPage(sql).limit).map(s => ({ id: String(s.id) })));
        if (/^SELECT CAST\(id AS CHAR\) AS id FROM miban_orders WHERE id>(\?|0) AND status='shipped' ORDER BY id LIMIT \d+$/.test(sql)) return result(store.orders.filter(o => o.status === "shipped" && o.id > Number(sql.includes("id>?") ? values[0] : 0)).slice(0, sqlPage(sql).limit).map(o => ({ id: String(o.id) })));
        if (sql.startsWith("SELECT CAST(o.id AS CHAR) AS id FROM miban_orders o  WHERE (o.status='shipped'")) return result(store.orders.filter(o => (o.status === "shipped" || o.status === "delivered" && store.tasks.some(t => t.order_id === o.id && t.category === "logistics_exception" && t.task_key.startsWith("d28:") && t.status === "open")) && o.id > Number(values[0])).slice(0, sqlPage(sql).limit).map(o => ({ id: String(o.id) })));
        if (sql.startsWith("SELECT order_id FROM miban_d28_logistics_work WHERE status IN")) return result(store.logisticsWork.filter(w => ["awaiting_enable", "pending", "retry", "inflight", "awaiting_callback"].includes(w.status) && w.next_attempt_at <= Number(values[0])).slice(0, sqlPage(sql).limit));
        if (sql.startsWith("SELECT e.event_key,CAST(e.supplier_id AS CHAR) AS supplier_id FROM miban_d18_events e WHERE")) return result(store.inventoryEvents.filter(e => ["open", "recovered"].includes(e.status) && !store.resources.some(r => { const p = JSON.parse(r.resource_json); return p.kind === "inventory" && p.eventId === e.event_key; })).slice(0, sqlPage(sql).limit));
        if (sql === "SELECT active FROM miban_suppliers WHERE id=? FOR SHARE") return result(store.suppliers.filter(s => String(s.id) === String(values[0])));
        if (sql === "SELECT CAST(version AS CHAR) AS version,profile_json,reviewed_by,reviewed_at,updated_at FROM miban_merchant_profiles WHERE supplier_id=? FOR SHARE") return result(store.profiles.filter(p => String(p.supplier_id) === String(values[0])));
        if (sql.startsWith("INSERT INTO miban_d34_resources")) { if (store.resources.some(r => r.event_key === values[0])) throw { code: "ER_DUP_ENTRY" }; store.resources.push({ event_key: values[0], resource_json: values[1] }); return result({ affectedRows: 1 }); }
        if (sql === "SELECT resource_json FROM miban_d34_resources WHERE event_key=?") return result(store.resources.filter(r => r.event_key === values[0]));
        if (/^SELECT event_key FROM miban_operation_outbox WHERE event_type='(d34_resource|d38_new_product)'/.test(sql)) { const eventType = sql.includes("'d34_resource'") ? "d34_resource" : "d38_new_product"; return result(store.outbox.filter(e => e.event_type === eventType && (e.status === "pending" || e.status === "failed" && e.attempts < 10) && e.next_attempt_at <= Number(values[0])).slice(0, sqlPage(sql).limit)); }
        if (sql.startsWith("SELECT id,role FROM users")) return result(store.users.filter(u => String(u.id) === String(values[0])));
        if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE") return result(store.suppliers.filter(s => String(s.id) === String(values[0])).map(s => ({ ...s, id: String(s.id) })));
        if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return result(store.exitPlans.filter(p => String(p.supplier_id) === String(values[0])));
        if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(store.members.filter(m => String(m.supplier_id) === String(values[0]) && String(m.user_id) === String(values[1])).map(m => ({ memberId: String(m.id), active: m.active })));
        if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(store.capabilities.filter(g => String(g.supplier_id) === String(values[0]) && String(g.user_id) === String(values[1])));
        if (sql.startsWith("SELECT id FROM users")) return result(store.users.filter(u => u.role === "super_admin" || u.id === values[0] || store.members.some(m => m.supplier_id === values[1] && m.user_id === u.id && m.active)).map(u => ({ id: u.id })));
        if (sql.startsWith("SELECT id,active FROM miban_suppliers")) return result(store.suppliers.filter(s => String(s.id) === String(values[0])));
        if (sql.startsWith("SELECT active FROM miban_supplier_members")) return result(store.members.filter(m => m.supplier_id === values[0] && m.user_id === values[1]));
        if (sql.startsWith("SELECT user_id,active FROM miban_supplier_members")) return result(store.members.filter(m => m.supplier_id === values[0]));
        if (sql.startsWith("SELECT o.userId")) return result(store.orders.filter(o => o.id === values[0]).map(o => ({ userId: o.userId, supplierId: store.scope.find(s => s.orderId === o.id)?.scopeSupplierId ?? null })));
        if (sql.startsWith("SELECT id,orderNo,userId,status")) return result(store.orders.filter(o => o.id === values[0]).map(o => ({ ...o, order_created_at_ms: Date.parse(o.createdAt), order_updated_at_ms: Date.parse(o.updatedAt) })));
        if (sql.startsWith("SELECT s.supplier_id AS scopeSupplierId")) return result(store.scope.filter(s => s.orderId === values[0]));
        if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result(store.itemCases.filter(c => String(c.order_id) === String(values[0])));
        if (sql === "SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR SHARE") return result(store.financialEvidence.filter(e => String(e.order_id) === String(values[0])));
        if (/^SELECT DISTINCT [tn]\.order_id AS orderId FROM miban_operation_(tasks|inbox) /.test(sql)) {
          const alias = sql.startsWith("SELECT DISTINCT t.") ? "t" : "n", expected = `SELECT DISTINCT ${alias}.order_id AS orderId FROM miban_operation_${alias === "t" ? "tasks" : "inbox"} ${alias} JOIN miban_orders o ON o.id=${alias}.order_id JOIN miban_aftersale_item_cases ic ON ic.order_id=${alias}.order_id WHERE ${alias}.supplier_id=? ORDER BY ${alias}.order_id LIMIT 501`;
          if (sql !== expected || values.length !== 1) throw new Error(`UNHANDLED_ITEMS_CANDIDATE_SQL: ${sql}`);
          const source = alias === "t" ? store.tasks : store.inbox;
          return result([...new Set(source.filter(r => r.supplier_id === values[0] && store.orders.some(o => o.id === r.order_id) && store.itemCases.some(c => String(c.order_id) === String(r.order_id))).map(r => r.order_id))].sort((a, b) => a - b).slice(0, 501).map(orderId => ({ orderId })));
        }
        if (sql.includes("FROM miban_aftersale_cases WHERE order_id=?")) return result(store.cases.filter(c => c.order_id === values[0]));
        if (sql.includes("FROM miban_aftersale_requests WHERE order_id=?")) return result(store.legacy.filter(c => c.order_id === values[0]));
        if (sql.includes("FROM miban_order_wallet_payments WHERE order_id=?")) return result(store.payments.filter(p => p.order_id === values[0]));
        if (sql.startsWith("SELECT id FROM miban_orders WHERE id>")) return result(store.orders.filter(o => o.id > Number(values[0])).slice(0, sqlPage(sql).limit).map(o => ({ id: o.id })));
        if (sql.startsWith("SELECT last_order_id")) { const key = /cursor_key='([^']+)'/.exec(sql)?.[1] ?? values[0]; return result(store.cursor.filter(c => c.cursor_key === key)); }
        if (sql.startsWith("INSERT INTO miban_operation_cursor")) { const literal = /VALUES \('([^']+)',\?\)/.exec(sql)?.[1], key = literal ?? values[0], value = values[literal ? 0 : 1], current = store.cursor.find(c => c.cursor_key === key); if (current) current.last_order_id = value; else store.cursor.push({ cursor_key: key, last_order_id: value }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT source_hash,revision")) return result(store.state.filter(s => s.order_id === values[0]));
        if (sql.startsWith("INSERT INTO miban_operation_state")) { store.state.push({ order_id: values[0], source_hash: values[1], revision: values[2] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_operation_state")) { Object.assign(store.state.find(s => s.order_id === values[2]), { source_hash: values[0], revision: values[1] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT input_hash FROM miban_operation_refund_failures")) return result(store.failures.filter(f => f.failure_key === values[0]));
        if (sql.startsWith("INSERT INTO miban_operation_refund_failures")) { store.failures.push({ failure_key: values[0], order_id: values[1], case_id: values[2], actor_id: values[3], input_hash: values[4], failure_code: values[5], created_at: values[6] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT case_id,failure_code,created_at FROM miban_operation_refund_failures")) return result(store.failures.filter(f => f.order_id === values[0]));
        if (sql.startsWith("SELECT input_hash FROM miban_operation_outbox") || sql.startsWith("SELECT * FROM miban_operation_outbox")) return result(store.outbox.filter(e => e.event_key === values[0]));
        if (sql.startsWith("INSERT INTO miban_operation_outbox")) {
          if (store.outbox.some(e => e.event_key === values[0])) throw { code: "ER_DUP_ENTRY" };
          if (sql.includes("'d34_resource'")) { store.outbox.push({ event_key: values[0], order_id: values[1], event_type: "d34_resource", actor_id: 0, input_hash: values[2], payload_json: values[3], status: "pending", attempts: 0, last_error: null, next_attempt_at: values[4], created_at: values[5], delivered_at: null }); return result({ affectedRows: 1 }); }
          store.outbox.push({ event_key: values[0], order_id: values[1], event_type: values[2], actor_id: values[3], input_hash: values[4], payload_json: values[5], status: "pending", attempts: 0, last_error: null, next_attempt_at: values[6], created_at: values[7], delivered_at: null }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT event_key,order_id FROM miban_operation_outbox")) {
          const data = store.outbox.filter(e => e.order_id != null && !["d34_resource", "d38_new_product"].includes(e.event_type) && (sql.includes("WHERE status='failed'") ? e.status === "failed" : (e.status === "pending" || e.status === "failed" && e.attempts < 10) && e.next_attempt_at <= Number(values[0]))); return result(data.slice(0, sqlPage(sql).limit));
        }
        if (sql.startsWith("UPDATE miban_operation_outbox")) {
          if (sql.includes("status='delivered'")) Object.assign(store.outbox.find(e => e.event_key === values[1]), { status: "delivered", attempts: store.outbox.find(e => e.event_key === values[1]).attempts + 1, last_error: null, delivered_at: values[0] });
          else if (sql.includes("status='pending'")) Object.assign(store.outbox.find(e => e.event_key === values[1]), { status: "pending", next_attempt_at: values[0] });
          else Object.assign(store.outbox.find(e => e.event_key === values[3]), { status: "failed", attempts: values[0], last_error: values[1], next_attempt_at: values[2] }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT COUNT(*) AS total FROM miban_operation_outbox")) return result([{ total: store.outbox.filter(e => e.order_id === values[0] && e.status === "failed").length }]);
        if (sql.startsWith("SELECT * FROM miban_operation_tasks WHERE order_id")) return result(store.tasks.filter(t => t.order_id === values[0]));
        if (sql.startsWith("SELECT task_key,status")) return result(store.tasks.filter(t => t.task_key === values[0]));
        if (sql.startsWith("SELECT order_id FROM miban_operation_tasks")) return result(store.tasks.filter(t => t.task_key === values[0]));
        if (sql.startsWith("INSERT INTO miban_operation_tasks")) {
          const retry = sql.includes("'notification_retry'");
          store.tasks.push(retry ? { task_key: values[0], order_id: values[1], supplier_id: values[2], case_id: null, category: "notification_retry", audience: "platform", title: values[3], status: "open", version: 1, assignee_id: null, source_hash: values[4], source_at: values[5], created_at: values[6], updated_at: values[7] } : { task_key: values[0], order_id: values[1], supplier_id: values[2], case_id: values[3], category: values[4], audience: values[5], title: values[6], status: "open", version: 1, assignee_id: null, source_hash: values[7], source_at: values[8], created_at: values[9], updated_at: values[10] }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_operation_tasks")) {
          const t = store.tasks.find(t => t.task_key === values[values.length - 1]); if (!t) return result({ affectedRows: 0 });
          if (sql.includes("supplier_id=?")) Object.assign(t, { supplier_id: values[0], audience: values[1], status: "open", source_hash: values[2], source_at: values[3], updated_at: values[4] });
          else if (sql.includes("assignee_id=?")) Object.assign(t, { assignee_id: values[0], updated_at: values[1] });
          else Object.assign(t, { status: sql.includes("status='resolved'") ? "resolved" : "open", updated_at: values[0] }); t.version += 1; return result({ affectedRows: 1 });
        }
        if (sql.includes("FROM miban_operation_tasks t JOIN miban_orders")) {
          let data = store.tasks.map(t => ({ ...t, orderNo: store.orders.find(o => o.id === t.order_id)?.orderNo }));
          if (sql.includes("t.task_key=?")) data = data.filter(t => t.task_key === values[0]);
          if (sql.includes("t.audience='supplier'")) {
            const sid = Number(values[sql.includes("t.task_key=?") ? 1 : 0]);
            data = data.filter(t => t.audience === "supplier" && t.supplier_id === sid && currentSupplierAllowed(t.order_id, sid));
          }
          const excludedCount = /t\.order_id NOT IN \(([^)]+)\)/.exec(sql)?.[1].split(",").length ?? 0;
          if (excludedCount) data = data.filter(t => !values.slice(-excludedCount).includes(t.order_id));
          let offset = sql.includes("t.task_key=?") ? 1 : 0;
          if (sql.includes("t.audience='supplier'") || sql.includes(" WHERE t.supplier_id=?")) { if (sql.includes(" WHERE t.supplier_id=?")) data = data.filter(t => t.supplier_id === values[offset]); offset += 1; }
          if (sql.includes("t.category=?")) { data = data.filter(t => t.category === values[offset]); offset += 1; }
          if (sql.includes("t.status=?")) { data = data.filter(t => t.status === values[offset]); offset += 1; }
          if (sql.startsWith("SELECT COUNT")) return result([{ total: data.length }]);
          if (/LIMIT \d+ OFFSET \d+/.test(sql)) { const p = sqlPage(sql); data = data.slice(p.offset, p.offset + p.limit); } return result(data);
        }
        if (sql.startsWith("SELECT version,shipping_hours")) return result(store.rule);
        if (sql.startsWith("SELECT version FROM miban_operation_rules")) return result(store.rule);
        if (sql.startsWith("INSERT INTO miban_operation_rules") || sql.startsWith("UPDATE miban_operation_rules")) { store.rule = [{ version: values[0], shipping_hours: values[1], aftersale_hours: values[2] }]; return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT input_hash,response_json FROM miban_operation_requests")) return result(store.requests.filter(r => r.request_key === values[0]));
        if (sql.startsWith("INSERT INTO miban_operation_requests")) { store.requests.push({ request_key: values[0], input_hash: values[1], response_json: values[2] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_operation_audits")) { const internal = sql.includes("'internal_rule'"); store.audits.push(internal ? { task_key: "internal_rule", actor_id: values[0], request_id: values[1], note: values[2], created_at: values[3] } : { task_key: values[0], actor_id: values[1], request_id: values[2], note: values[3], created_at: values[4] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT actor_id,note,created_at")) return result(store.audits.filter(a => a.task_key === values[0]));
        if (sql.startsWith("INSERT INTO miban_operation_inbox")) {
          if (inboxFailure && values[3] === 3) throw { code: "ER_SIMULATED_WRITE", message: "secret phone / sql must not leak" };
          if (store.inbox.some(n => n.notification_id === values[0])) throw { code: "ER_DUP_ENTRY" };
          if (sql.includes("'platform'")) { store.inbox.push({ notification_id: values[0], event_key: values[1], order_id: values[2], recipient_id: values[3], audience: "platform", supplier_id: values[4], created_at: values[5], read_at: null }); return result({ affectedRows: 1 }); }
          store.inbox.push({ notification_id: values[0], event_key: values[1], order_id: values[2], recipient_id: values[3], audience: values[4], supplier_id: values[5], created_at: values[6], read_at: null }); return result({ affectedRows: 1 });
        }
        if (sql.startsWith("SELECT order_id FROM miban_operation_inbox")) return result(store.inbox.filter(n => n.notification_id === values[0] && n.recipient_id === values[1]));
        if (sql.includes("FROM miban_operation_inbox n JOIN")) {
          let data = store.inbox.filter(n => n.recipient_id === values[0] && n.audience === values[1]).map(n => ({ ...n, ...store.outbox.find(e => e.event_key === n.event_key), orderNo: store.orders.find(o => o.id === n.order_id)?.orderNo }));
          data = data.filter(n => n.status === "delivered");
          if (sql.includes("o.userId=n.recipient_id")) data = data.filter(n => store.orders.find(o => o.id === n.order_id)?.userId === n.recipient_id);
          if (sql.includes("n.supplier_id=?")) data = data.filter(n => n.supplier_id === values[2] && currentSupplierAllowed(n.order_id, n.supplier_id));
          const excludedCount = /n\.order_id NOT IN \(([^)]+)\)/.exec(sql)?.[1].split(",").length ?? 0;
          if (excludedCount) data = data.filter(n => !values.slice(-excludedCount).includes(n.order_id));
          if (sql.includes("n.notification_id=?")) data = data.filter(n => n.notification_id === values[values.length - 1]);
          if (sql.includes("n.read_at IS NULL")) data = data.filter(n => n.read_at == null);
          if (sql.startsWith("SELECT COUNT")) return result([{ total: data.length }]);
          if (/LIMIT \d+ OFFSET \d+/.test(sql)) { const p = sqlPage(sql); data = data.slice(p.offset, p.offset + p.limit); } return result(data);
        }
        if (sql.startsWith("UPDATE miban_operation_inbox")) { const n = store.inbox.find(n => n.notification_id === values[1] && n.recipient_id === values[2]); if (n) n.read_at = values[0]; return result({ affectedRows: n ? 1 : 0 }); }
        throw new Error(`UNHANDLED_SQL: ${sql}`);
      },
    };
  };
  return { factory, trace, get data() { return store; }, setFail(value: boolean) { inboxFailure = value; }, setMissing(value: string) { missing = value; } };
}
const event = { orderId: 10, actorId: 1, eventType: "order_updated" as const, eventKey: "order:10:packing:v1" };
const uuid = "11111111-1111-4111-8111-111111111111";
async function record(f: ReturnType<typeof fixture>, e = event) { const db = await f.factory(); await db.beginTransaction(); try { await recordMibanOperationEventInTransaction(db, e); await db.commit(); } catch (error) { await db.rollback(); throw error; } finally { db.release?.(); } }
async function cycle(f: ReturnType<typeof fixture>, at = now) { return runMibanOperationsCycle({ connection: f.factory, now: () => at }); }

describe("米伴B持久待办/outbox/收件箱安全", () => {
  beforeEach(() => { process.env.NETWORK_FAIL_CLOSED = "1"; vi.spyOn(Date, "now").mockReturnValue(now); });
  it("内部系统actorId=0允许，客户端不能提交通知或任意链接", () => {
    expect(mibanOperationEventSchema.parse({ ...event, actorId: 0 }).actorId).toBe(0);
    expect(() => mibanOperationEventSchema.parse({ ...event, title: "fake" })).toThrow();
    expect(() => mibanOperationsTakeSchema.parse({ taskId: "x", expectedVersion: 1, requestId: uuid, note: "接手", href: "https://evil" })).toThrow();
  });
  it("NETWORK_FAIL_CLOSED没有factory直接拒绝默认数据库", async () => { await expect(runMibanOperationsCycle()).rejects.toThrow("NETWORK_FAIL_CLOSED"); });
  it("真实订单hook同事务持久，重复event只一条，不外发/不自身commit", async () => {
    const f = fixture(); await record(f); await record(f);
    expect(f.data.outbox).toHaveLength(1); expect(f.data.tasks.map(t => t.category)).toEqual(["shipping"]); expect(f.data.inbox).toHaveLength(0);
    const work = f.trace.filter(t => t.connection === 1); expect(work.filter(t => t.sql === "BEGIN")).toHaveLength(1); expect(work.filter(t => t.sql === "COMMIT")).toHaveLength(1);
    expect(work.some(t => /FROM users|FROM miban_suppliers|FROM miban_supplier_members/.test(t.sql))).toBe(false);
  });
  it("同eventKey异订单/actor/type冲突并回滚", async () => { const f = fixture(); await record(f); await expect(record(f, { ...event, actorId: 2 })).rejects.toMatchObject({ code: "CONFLICT" }); expect(f.data.outbox).toHaveLength(1); });
  it("业务回滚不留outbox或待办，也不投递", async () => {
    const f = fixture(), db = await f.factory(); await db.beginTransaction(); await recordMibanOperationEventInTransaction(db, event); await db.rollback(); db.release?.();
    expect(f.data.outbox).toHaveLength(0); expect(f.data.tasks).toHaveLength(0); expect(f.data.inbox).toHaveLength(0);
  });
  it("缺新表/缺售后真实源fail closed，query绝不DDL", async () => {
    const f = fixture(); f.setMissing("miban_operation_tasks"); await expect(createMibanOperationsService({ connection: f.factory }).adminTasks({ id: 1 }, {})).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.trace.some(t => t.sql.startsWith("CREATE"))).toBe(false);
    f.setMissing("miban_aftersale_cases"); await expect(record(f)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(f.data.outbox).toHaveLength(0);
  });
  it("显式initializer只建9张空表，迁移DDL与运行initializer一致", async () => {
    const f = fixture(); await ensureMibanOperationsInfrastructure(f.factory); expect(f.trace.filter(t => t.sql.startsWith("CREATE"))).toHaveLength(9); expect(f.data.orders).toHaveLength(1);
    const migration = readFileSync(new URL("../drizzle/migrations/20261128_miban_operations.sql", import.meta.url), "utf8"); for (const ddl of MIBAN_OPERATIONS_DDL) expect(migration).toContain(ddl);
  });
  it("多worker当前订单锁+唯一通知键，每event每audience recipient恰好一次", async () => {
    const f = fixture(); await record(f); const outcomes = await Promise.all([cycle(f), cycle(f)]);
    expect(outcomes.reduce((sum, r) => sum + r.delivered, 0)).toBe(1); expect(f.data.inbox).toHaveLength(3); expect(new Set(f.data.inbox.map(n => n.notification_id)).size).toBe(3);
    expect(f.data.outbox[0].status).toBe("delivered"); expect(f.data.outbox[0].attempts).toBe(1);
  });
  it("站内投递一人失败全部收件箱插入回滚，指数退避记录不影响已成功订单", async () => {
    const f = fixture(); await record(f); f.setFail(true); expect((await cycle(f)).failed).toBe(1);
    expect(f.data.inbox).toHaveLength(0); expect(f.data.outbox[0]).toMatchObject({ status: "failed", attempts: 1, last_error: "inbox_write:ER_SIMULATED_WRITE", next_attempt_at: now + 60000 });
    expect(f.data.orders[0].status).toBe("packing"); expect(f.data.tasks.some(t => t.category === "notification_retry" && t.status === "open")).toBe(true);
    expect((await cycle(f, now + 30000)).failed).toBe(0); expect((await cycle(f, now + 60000)).failed).toBe(1); expect(f.data.outbox[0].next_attempt_at).toBe(now + 60000 + 120000);
    f.setFail(false); expect((await cycle(f, now + 180000)).delivered).toBe(1); expect(f.data.inbox).toHaveLength(3); expect(f.data.tasks.find(t => t.category === "notification_retry")?.status).toBe("resolved");
  });
  it("超过自动重试上限后仅管理员显式重试，保留attempt累计", async () => {
    const f = fixture(); await record(f); f.setFail(true); await cycle(f); const e = f.data.outbox[0]; e.attempts = 10; e.next_attempt_at = now - 1;
    expect((await cycle(f)).delivered).toBe(0); expect(f.data.inbox).toHaveLength(0);
    const s = createMibanOperationsService({ connection: f.factory, now: () => now });
    await expect(s.adminRetryNotifications({ id: 3 }, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.setFail(false); expect((await s.adminRetryNotifications({ id: 1 }, {})).delivered).toBe(1); expect(f.data.outbox[0].attempts).toBe(11); expect(f.data.inbox).toHaveLength(3);
  });
  it("无当前可用收件人不冒充已投递，保留失败任务而非静默丢弃", async () => {
    const f = fixture(); await record(f); f.data.users.length = 0;
    expect((await cycle(f)).failed).toBe(1); expect(f.data.outbox[0].last_error).toBe("inbox_write:NO_CURRENT_RECIPIENT"); expect(f.data.inbox).toHaveLength(0);
  });
  it("会员撤权在投递时再查，失活不获得商家消息", async () => {
    const f = fixture(); await record(f); f.data.members[0].active = 0; await cycle(f);
    expect(f.data.inbox.some(n => n.audience === "supplier")).toBe(false); expect(f.data.inbox).toHaveLength(2);
  });
  it("收件箱当前成员/当前role隔离，撤权后的历史通知也不可读", async () => {
    const f = fixture(); await record(f); await cycle(f); const service = createMibanOperationsService({ connection: f.factory, now: () => now });
    expect((await service.notifications({ id: 3 }, { audience: "supplier", supplierId: 5 })).items).toHaveLength(1);
    await expect(service.notifications({ id: 4 }, { audience: "supplier", supplierId: 5 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.data.members[0].active = 0; await expect(service.notifications({ id: 3 }, { audience: "supplier", supplierId: 5 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.data.users[0].role = "parent"; await expect(service.notifications({ id: 1, role: "super_admin" }, { audience: "platform" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("商家不能换supplierId，系列重新分配不改变订单快照权限", async () => {
    const f = fixture(); await record(f); const s = createMibanOperationsService({ connection: f.factory });
    await expect(s.myTasks({ id: 3 }, { supplierId: 6 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await s.myTasks({ id: 4 }, { supplierId: 6 })).items).toHaveLength(0);
    f.data.scope[0].sellerSupplierId = 6; expect((await s.myTasks({ id: 3 }, { supplierId: 5 })).items).toHaveLength(0);
    await cycle(f); expect(f.data.tasks.some(t => t.category === "unassigned" && t.audience === "platform")).toBe(true);
  });
  it("平台介入立即隔离旧商家待办/历史消息，商家不能接手或关闭争议", async () => {
    const f = fixture(); await record(f); await cycle(f); const s = createMibanOperationsService({ connection: f.factory });
    f.data.cases.push({ id: 7, type: "refund", order_id: 10, supplier_id: 5, status: "escalated", refund_status: "pending", version: 2, created_at: "2026-11-26T00:00:00Z", updated_at: "2026-11-28T00:00:00Z" });
    expect((await s.myTasks({ id: 3 }, { supplierId: 5 })).items).toHaveLength(0); expect((await s.notifications({ id: 3 }, { audience: "supplier", supplierId: 5 })).items).toHaveLength(0);
    await expect(s.adminTakeTask({ id: 3 }, { taskId: "order:10:shipping:0", expectedVersion: 1, requestId: uuid, note: "close" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await cycle(f); expect(f.data.tasks.find(t => t.category === "shipping")?.status).toBe("resolved"); expect(f.data.tasks.some(t => t.category === "intervention" && t.assignee_id == null)).toBe(true);
  });
  it("旧历史approved不是退款证据，平台争议待接手且商家无入口", async () => {
    const f = fixture(); f.data.legacy.push({ id: 6, order_id: 10, status: "approved", created_at: "2026-11-25T00:00:00Z" }); await cycle(f);
    expect(f.data.tasks.some(t => t.category === "intervention" && t.audience === "platform")).toBe(true); expect(f.data.tasks.some(t => t.category === "shipping")).toBe(false);
  });
  it("cancelled不能伪造退款成功，18位多币证据全部有效才收敛待核对", async () => {
    const f = fixture(); f.data.orders[0].status = "cancelled"; f.data.payments.push({ order_id: 10, user_id: 2, asset_code: "CNY", amount: "1.00", refunded: 1, refund_entry_id: "9007199254740993" }); await cycle(f);
    expect(f.data.tasks.find(t => t.category === "refund_review")?.status).toBe("open");
    f.data.payments[0].refunded = 1; f.data.payments[0].refund_entry_id = "9007199254740994"; await cycle(f);
    expect(f.data.tasks.find(t => t.category === "refund_review")?.status).toBe("resolved"); expect(f.data.payments[0].amount).toBe("0.000000000000000001");
  });
  it("标记refunded但entry=0/非法文本不能绕过退款证据核对", async () => {
    const f = fixture(); Object.assign(f.data.payments[0], { refunded: 1, refund_entry_id: "0" }); await cycle(f);
    expect(f.data.tasks.find(t => t.category === "refund_review")?.status).toBe("open");
    f.data.payments[0].refund_entry_id = "not-entry"; await cycle(f); expect(f.data.tasks.find(t => t.category === "refund_review")?.status).toBe("open");
  });
  it("付款user_id不等于真买家不能作为已退款证据", async () => {
    const f = fixture(); f.data.orders[0].status = "cancelled"; Object.assign(f.data.payments[0], { user_id: 4, refunded: 1, refund_entry_id: "9007199254740994" }); await cycle(f);
    expect(f.data.tasks.find(t => t.category === "refund_review")?.status).toBe("open");
  });
  it("待办分类/状态/分页返回总数，严格过滤非法输入", async () => {
    const f = fixture(); await record(f); f.data.scope[0].sellerSupplierId = 6; await cycle(f);
    const s = createMibanOperationsService({ connection: f.factory, now: () => now });
    const all = await s.adminTasks({ id: 1 }, { status: "open", pageSize: 1, page: 1 }); expect(all.total).toBe(2); expect(all.items).toHaveLength(1);
    expect((await s.adminTasks({ id: 1 }, { status: "open", pageSize: 1, page: 2 })).items).toHaveLength(1);
    const chosen = await s.adminTasks({ id: 1 }, { category: "unassigned", status: "open" }); expect(chosen.total).toBe(1); expect(chosen.items[0].category).toBe("unassigned");
    await expect(s.adminTasks({ id: 1 }, { pageSize: 1000 })).rejects.toThrow();
  });
  it("没有可靠物流异常源不创建异常任务", async () => { const f = fixture(); f.data.orders[0].status = "shipped"; await cycle(f); expect(f.data.tasks.some(t => t.category === "logistics_exception")).toBe(false); });
  it("未配置不宣称超时；显式规则版本/UUID/审计并保留内部规则声明", async () => {
    const f = fixture(); await record(f); const s = createMibanOperationsService({ connection: f.factory, now: () => now });
    expect((await s.adminTasks({ id: 1 }, {})).items[0].reminder).toEqual({ configured: false, overdue: false, thresholdHours: null });
    const input = { expectedVersion: 0, requestId: uuid, shippingHours: 24, aftersaleHours: null };
    const a = await s.adminSaveReminderRule({ id: 1 }, input); expect(a.version).toBe(1); expect(a.disclaimer).toContain("不是法律时限");
    expect(await s.adminSaveReminderRule({ id: 1 }, input)).toEqual(a); expect(f.data.audits).toHaveLength(1);
    await expect(s.adminSaveReminderRule({ id: 1 }, { ...input, shippingHours: 48 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await s.adminTasks({ id: 1 }, {})).items[0].reminder.overdue).toBe(true);
  });
  it("平台本人接手+备注审计+版本+UUID，深链不是权限，业务状态不改变", async () => {
    const f = fixture(); await record(f); const s = createMibanOperationsService({ connection: f.factory, now: () => now }); const input = { taskId: "order:10:shipping:0", expectedVersion: 1, requestId: uuid, note: "平台接手核实" };
    const taken = await s.adminTakeTask({ id: 1 }, input); expect(taken.assigneeId).toBe(1); expect(taken.version).toBe(2); expect(taken.link?.target).toBe("admin_orders");
    expect(await s.adminTakeTask({ id: 1 }, input)).toEqual(taken); expect(f.data.audits).toHaveLength(1); expect(f.data.orders[0].status).toBe("packing");
    await expect(s.adminTakeTask({ id: 1 }, { ...input, note: "异内容" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(s.adminTakeTask({ id: 1 }, { ...input, requestId: "22222222-2222-4222-8222-222222222222" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await s.myTaskDetail({ id: 3 }, { supplierId: 5, taskId: input.taskId })).audits).toHaveLength(0);
  });
  it("markRead只本人且读时间幂等，inbox_stored不冒充用户已读", async () => {
    const f = fixture(); await record(f); await cycle(f); const s = createMibanOperationsService({ connection: f.factory, now: () => now });
    const page = await s.notifications({ id: 2 }, { audience: "buyer" }); expect(page.items[0].delivery).toBe("inbox_stored"); expect(page.items[0].readAt).toBeNull();
    const input = { notificationId: page.items[0].id, audience: "buyer" as const }; const marked = await s.markRead({ id: 2 }, input); expect(marked.readAt).toBe(now); expect(await s.markRead({ id: 2 }, input)).toEqual(marked);
    await expect(s.markRead({ id: 4 }, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await s.notifications({ id: 2 }, { audience: "buyer", unreadOnly: true })).items).toHaveLength(0);
  });
  it("退款执行失败新事务重新授权，仅持久真实失败及平台待核对，UUID幂等", async () => {
    const f = fixture(); f.data.cases.push({ id: 7, type: "refund", order_id: 10, supplier_id: 5, status: "pending", refund_status: "pending", version: 1, created_at: "2026-11-26T00:00:00Z", updated_at: "2026-11-26T00:00:00Z" });
    const input = { actor: { id: 3 }, orderId: 10, caseId: 7, requestId: uuid, failureCode: "ER_REFUND_WRITE_FAILED" };
    expect(await recordMibanRefundExecutionFailure(input, { connection: f.factory, now: () => now })).toEqual({ recorded: true });
    expect(await recordMibanRefundExecutionFailure(input, { connection: f.factory, now: () => now })).toEqual({ recorded: true });
    expect(f.data.failures).toHaveLength(1); expect(f.data.outbox).toHaveLength(1); expect(f.data.tasks.some(t => t.category === "refund_review" && t.audience === "platform")).toBe(true);
    expect(f.data.orders[0].status).toBe("packing"); expect(f.data.cases[0].status).toBe("pending"); expect(f.data.payments[0].refunded).toBe(0);
    await expect(recordMibanRefundExecutionFailure({ ...input, failureCode: "ER_OTHER_ERROR" }, { connection: f.factory })).rejects.toMatchObject({ code: "CONFLICT" });
    f.data.members[0].active = 0;
    await expect(recordMibanRefundExecutionFailure(input, { connection: f.factory })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("权限/输入冲突不是退款执行失败，失败记录缺表或outbox写失败整体回滚", async () => {
    const f = fixture(); const input = { actor: { id: 1 }, orderId: 10, caseId: 7, requestId: uuid, failureCode: "FORBIDDEN" };
    expect(await recordMibanRefundExecutionFailure(input, { connection: f.factory })).toEqual({ recorded: false }); expect(f.trace).toHaveLength(0);
    f.data.cases.push({ id: 7, type: "refund", order_id: 10, supplier_id: 5, status: "pending", refund_status: "pending", version: 1, created_at: "2026-11-26T00:00:00Z", updated_at: "2026-11-26T00:00:00Z" });
    f.setMissing("miban_operation_outbox");
    await expect(recordMibanRefundExecutionFailure({ ...input, failureCode: "ER_REFUND_WRITE_FAILED" }, { connection: f.factory })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.data.failures).toHaveLength(0); expect(f.data.tasks).toHaveLength(0);
  });
  it("已退款及介入后的商家不记录伪失败", async () => {
    const f = fixture(); f.data.cases.push({ id: 7, type: "refund", order_id: 10, supplier_id: 5, status: "escalated", refund_status: "pending", version: 2, created_at: "2026-11-26T00:00:00Z", updated_at: "2026-11-26T00:00:00Z" });
    const input = { actor: { id: 3 }, orderId: 10, caseId: 7, requestId: uuid, failureCode: "ER_REFUND_WRITE_FAILED" };
    await expect(recordMibanRefundExecutionFailure(input, { connection: f.factory })).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.data.payments[0].refunded = 1; f.data.payments[0].refund_entry_id = "9007199254740994";
    expect(await recordMibanRefundExecutionFailure({ ...input, actor: { id: 1 } }, { connection: f.factory })).toEqual({ recorded: false }); expect(f.data.failures).toHaveLength(0);
  });
  it("router拒身份代入/伪realUser且无SQL触达", async () => {
    const f = fixture(), r = createMibanOperationsRouter({ connection: f.factory });
    await expect(r.createCaller({ user: { id: 1 }, realUser: { id: 3 }, isViewingAs: true } as any).adminTasks({})).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.trace).toHaveLength(0);
    await expect(r.createCaller({ user: { id: 1 }, realUser: { id: 3 } } as any).adminTasks({})).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.trace).toHaveLength(0);
  });
});

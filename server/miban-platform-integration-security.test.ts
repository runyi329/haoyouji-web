import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";
import { TRPCError } from "@trpc/server";
import { QueryClient } from "@tanstack/react-query";

const bridge = vi.hoisted(() => ({ factory: null as any, forbidden: vi.fn(() => { throw new Error("QA REAL DATABASE FORBIDDEN"); }) }));
const identity = vi.hoisted(() => ({ authenticate: vi.fn(), target: vi.fn() }));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: identity.authenticate, getCachedUserById: identity.target } }));
vi.mock("./db", () => ({ getDbConnection: bridge.forbidden, getDb: bridge.forbidden,
  getDbTransactionConnection: () => { if (!bridge.factory) return bridge.forbidden(); return bridge.factory(); },
  getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "qa-isolated-nonproduction-signing-key" } }));
vi.mock("../client/src/lib/authIdentity", () => ({ clearLedgerViewAsState: () => {} }));
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { supplierCatalog, resolveSupplierOrderScope } from "../shared/miban-supplier";
import { toProductBasicsSku } from "../shared/miban-product-basics";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { authorizeSupplier, snapshotMibanSupplierOrderScope, createMibanSupplierRouter } from "./miban-supplier";
import { snapshotMibanOrderSeller, createMibanMerchantService, createMibanMerchantRouter, readMibanOrderSellers } from "./miban-merchant";
import { createContext } from "./_core/context";
import { reserveMibanLimitedSkuLinesInTransaction, recordMibanLimitedStockDeductionsInTransaction,
  updateMibanLimitedSkuStateInTransaction, confirmMibanReceiptInTransaction, lockMibanOrderInTransaction } from "./miban-inventory-safety";
import { withGlobalWalletTransaction } from "./wallet-funding-guard";
import { debitMibanLegacyCartWalletPayment } from "./miban-wallet-payment-service";
import { createFulfillmentService } from "./miban-fulfillment";
import { createMibanAftersaleService, createMibanAftersaleRouter, hasOpenMibanAftersale, assertMibanOrderNoOpenAftersale } from "./miban-aftersale";
import { autoConfirmMibanOrder } from "./miban-order-auto-confirm";
import { aftersaleStatusText, aftersalePaymentText, canMutateAftersale, createAftersaleCommandGate } from "../client/src/pages/miban/mibanAftersaleState";
import { isMibanPersonalQuery, prepareMibanPersonalQueries } from "../client/src/lib/miban-wallet-query-scope";

import { assertMibanD01NewOrderScope } from "./miban-architecture-d01-new-trade";
import { assertMibanNewTradeSellerInTransaction } from "./miban-merchant";
import { freezeD30OrderIngredientsInTransaction } from "./miban-architecture-d30";
import { d15PhysicalEvidence } from "../shared/miban-architecture-d15";
import { d16SpecificationHash } from "./miban-architecture-d16-ready";
import { resolveMibanProductBasics } from "../shared/miban-product-basics";

const base = mibanLimitedProducts[0];
const seriesKey = supplierCatalog().products.find(p => p.productKey === base.key)!.seriesKey;
const dynamicId = "qa-trusted-dynamic";
const buyer = { id: 1, role: "parent" }, member = { id: 2, role: "parent" }, admin = { id: 9, role: "super_admin" };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const line = (extra = {}) => ({ kind: "limited_product", productKey: base.key, skuId: dynamicId, quantity: 2, productBasicsVersion: 1, ...extra });
const profile = () => ({ legalName: "QA 已核验商家", entityType: "sole_proprietor", unifiedCreditCode: "91330000QA00000001", businessAddress: "隔离测试经营地址",
  qualifications: [{ name: "适用资质", reference: "PRIVATE-EVIDENCE-REF", validFrom: "2026-01-01", validUntil: "2099-12-31", productKeys: [base.key] }],
  qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: null,
  aftersalesContact: { name: "售后联系", phone: "13800000000", email: null, serviceHours: "工作日" } });
const clone = <T>(v: T): T => structuredClone(v);
/** Serialized in-memory physical connections: queue models retained transaction locks, not InnoDB's granular lock graph. */
class IntegrationDB {
  state: any = { users: [buyer, member, admin].map(u => ({ ...u, balance: "1000", cny_balance: "1000" })), suppliers: [{ id: 3, name: "QA merchant", active: 1 }],
    members: [{ id: "21", supplierId: 3, userId: 2, active: 1 }], series: [{ seriesKey, supplierId: 3 }], scopes: [], orders: [], sellers: [],
    profiles: [{ supplierId: 3, version: 1, profileJson: profile(), reviewedBy: 9, reviewedAt: Date.now() - 86400000 }],
    basics: [{ product_key: base.key, version: 1, override_json: JSON.stringify({ skus: [...base.skus.map(toProductBasicsSku),
      { ...toProductBasicsSku(base.skus[0]), id: dynamicId, sourceSkuId: base.skus[0].id, name: "QA 可信新增规格", active: true, priceCny: 10 }] }) }],
    stock: { [`${base.key}:${dynamicId}`]: { is_active: 1, stock_qty: 10, commission_enabled: 0 } }, movements: [], payments: [], funds: [], histories: [],
    cases: [], events: [], legacy: [], audits: [], commissions: [], stockVersions: {}, inventoryAudits: [] };
  constructor() {
    // Fictional persisted evidence for this exact SKU and member only; never a guard replacement.
    const at = Date.now() - 86400000;
    const overlay = JSON.parse(this.state.basics[0].override_json);
    const sku = overlay.skus.find((value: any) => value.id === dynamicId);
    sku.physicalQuota = { mode: "independent_packaging", allocationKey: "qa-integration-dynamic-partition", sourceReference: "QA FICTIONAL partition of ten packages", sourceConfirmed: true,
      sourceConfirmation: { actorId: "2", confirmedAtMs: at }, platformConfirmation: { actorId: "9", confirmedAtMs: at, reference: "QA FICTIONAL independent physical quota review" } };
    this.state.basics[0].override_json = JSON.stringify(overlay);
    const resolved = resolveMibanProductBasics(base, overlay, 1);
    const resolvedSku = resolved.skus.find(value => value.id === dynamicId)!;
    this.state.skuChecks = [{ product_key: base.key, sku_id: dynamicId, supplier_id: "3", physical_hash: createHash("sha256").update(JSON.stringify(d15PhysicalEvidence(resolvedSku))).digest("hex") }];
    this.state.readiness = [{ supplierId: "3", productKey: base.key, skuId: dynamicId, version: "1", permit_json: null,
      count_json: JSON.stringify({ countedAtMs: at, recordedAtMs: at, sellableQty: 10, responsibleId: "2", evidenceVersion: "QA-1", evidenceRef: "QA FICTIONAL physical count of ten packages", channelMode: "exclusive", channelExplanation: "QA isolated partition only", specificationHash: d16SpecificationHash(resolved, resolvedSku), stockVersion: "0" }) }];
    this.state.capabilities = [{ supplierId: "3", userId: "2", member_id: "21", version: "1", responsibility: "employee", job_title: "QA 售后履约及原币退款确认岗位",
      capabilities_json: JSON.stringify({ fulfillment: true, aftersale: true, financeConfirm: true, editBasics: false, inventory: false, export: false, fullAddress: true }), updated_at_ms: at }];
    this.state.exitPlans = [];
    this.state.supervisionCases = [];
    this.state.invitations = [{ supplier_id: "3", reference: "QA FICTIONAL invitation" }];
    this.state.disclosures = [{ id: uuid(90), supplierId: "3", profileVersion: 1, status: "approved", reviewedAt: at, reviewedBy: 9,
      disclosureJson: { kind: "licence_link", url: "https://qa.invalid/fictional-license" } }];
    this.state.offlineAgreements = [{ id: uuid(91), supplierId: "3", profileVersion: 1 }];
    this.state.rules = [{ id: uuid(92), contentHash: "a".repeat(64), status: "published", effectiveAt: at }];
    this.state.acceptances = [{ id: uuid(93), supplierId: "3", profileVersion: 1, ruleId: uuid(92), contentHash: "a".repeat(64) }];
    this.state.cancellationPolicies = [];
    this.state.casePolicies = [];
    this.state.logisticsWork = [];
    this.state.operationTasks = [];
  }
  logs: Array<{ id: number; sql: string; args: any[] }> = [];
  tail: Promise<void> = Promise.resolve(); next = 0; fail = ""; missingNew = false;
  named: number | null = null; namedWaiters: (() => void)[] = [];
  factory = async () => {
    const id = ++this.next; let local: any; let unlock: (() => void) | undefined;
    const trace = (sql: string, args: any[] = []) => this.logs.push({ id, sql, args: clone(args) });
    const tx: any = {
      get local() { return local; },
      beginTransaction: async () => { if (local) throw new Error("nested physical transaction"); const previous = this.tail;
        this.tail = new Promise<void>(r => { unlock = r; }); await previous; local = clone(this.state); trace("BEGIN"); },
      commit: async () => { trace("COMMIT"); if (this.fail === "COMMIT") throw new Error("injected COMMIT"); this.state = local; local = undefined; unlock?.(); unlock = undefined; },
      rollback: async () => { trace("ROLLBACK"); local = undefined; unlock?.(); unlock = undefined; },
      release: () => trace("RELEASE"),
      execute: async (raw: string, args: any[] = []) => {
        const sql = raw.replace(/\s+/g, " ").trim(); trace(sql, args);
        const s = local ?? this.state;
        const result = (value: any) => [clone(value), []];
        if (/^(CREATE|ALTER|DROP)/.test(sql)) throw new Error("QA DDL FORBIDDEN");
        if (this.fail && sql.includes(this.fail)) throw new Error(`injected ${this.fail}`);
        if (sql.includes("miban_aftersale_cases") && this.missingNew) throw Object.assign(new Error("new dispute table absent"), { code: "ER_NO_SUCH_TABLE" });
        if (sql.includes("GET_LOCK")) { while (this.named != null) await new Promise<void>(r => this.namedWaiters.push(r)); this.named = id; return result([{ acquired: 1 }]); }
        if (sql.includes("RELEASE_LOCK")) { expect(this.named).toBe(id); this.named = null; this.namedWaiters.splice(0).forEach(r => r()); return result([{ released: 1 }]); }
        if (sql.startsWith("SELECT product_key,version,override_json")) return result(s.basics);
        if (/^SELECT series_key AS seriesKey,CAST\(supplier_id AS CHAR\) AS supplierId FROM miban_supplier_series ORDER BY series_key(?: FOR UPDATE)?$/.test(sql)) return result(s.series.map((v: any) => ({ ...v, supplierId: v.supplierId == null ? null : String(v.supplierId) })));
        if (/^SELECT CAST\(id AS CHAR\) AS id,active FROM miban_suppliers ORDER BY id(?: FOR UPDATE)?$/.test(sql)) return result(s.suppliers.map((v: any) => ({ ...v, id: String(v.id) })));
        if (/^SELECT product_key,sku_id,physical_hash,CAST\(supplier_id AS CHAR\) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=\?(?: FOR UPDATE)?$/.test(sql)) return result(args[0] === "miban-limited" ? s.skuChecks : []);
        if (/^SELECT CAST\(version AS CHAR\) AS version,count_json,permit_json FROM miban_d16_stock_readiness WHERE storefront=\? AND supplier_id=\? AND product_key=\? AND sku_id=\?(?: FOR UPDATE)?$/.test(sql)) return result(args[0] === "miban-limited" ? s.readiness.filter((v: any) => v.supplierId === args[1] && v.productKey === args[2] && v.skuId === args[3]) : []);
        if (sql === "UPDATE miban_d16_stock_readiness SET count_json=NULL,version=version+1 WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=?") { const found = args[0] === "miban-limited" ? s.readiness.filter((v: any) => v.supplierId === args[1] && v.productKey === args[2] && v.skuId === args[3]) : []; found.forEach((v: any) => { v.count_json = null; v.version = String(BigInt(v.version) + 1n); }); return result({ affectedRows: found.length }); }
        if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return result(s.exitPlans.filter((v: any) => v.supplierId === String(args[0])));
        if (sql === "SELECT id FROM miban_d13_supervision_cases WHERE supplier_id=? AND block_new_orders=1 LIMIT 1 FOR SHARE") return result(s.supervisionCases.filter((v: any) => v.supplierId === String(args[0]) && v.block_new_orders === 1).slice(0, 1));
        if (sql === "SELECT supplier_id FROM miban_d06_invitations WHERE supplier_id=? FOR UPDATE") return result(s.invitations.filter((v: any) => v.supplier_id === String(args[0])));
        if (sql.includes(" FROM miban_d06_changes WHERE supplier_id=? AND status='approved'")) return result(s.disclosures.filter((v: any) => v.supplierId === String(args[0]) && v.status === "approved").slice(-1));
        if (sql === "SELECT id FROM miban_d06_offline_agreements WHERE supplier_id=? AND profile_version=? LIMIT 1 FOR UPDATE") return result(s.offlineAgreements.filter((v: any) => v.supplierId === String(args[0]) && v.profileVersion === args[1]).slice(0, 1));
        if (sql.startsWith("SELECT r.id,r.content_hash AS contentHash FROM miban_d06_rules r WHERE")) return result(s.rules.filter((v: any) => v.status === "published" && v.effectiveAt <= args[0]));
        if (sql === "SELECT id FROM miban_d06_acceptances WHERE supplier_id=? AND rule_id=? AND content_hash=? AND profile_version=? LIMIT 1 FOR UPDATE") return result(s.acceptances.filter((v: any) => v.supplierId === String(args[0]) && v.ruleId === args[1] && v.contentHash === args[2] && v.profileVersion === args[3]).slice(0, 1));
        if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE") return result(s.suppliers.filter((v: any) => String(v.id) === String(args[0])).map((v: any) => ({ ...v, id: String(v.id) })));
        if (sql === "SELECT CAST(id AS CHAR) AS memberId,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(s.members.filter((v: any) => String(v.supplierId) === String(args[0]) && String(v.userId) === String(args[1])).map((v: any) => ({ memberId: v.id, active: v.active })));
        if (sql === "SELECT CAST(version AS CHAR) AS version,member_id,responsibility,job_title,capabilities_json,updated_at_ms FROM miban_d11_member_capabilities WHERE supplier_id=? AND user_id=? FOR UPDATE") return result(s.capabilities.filter((v: any) => v.supplierId === String(args[0]) && v.userId === String(args[1])));
        if (sql === "SELECT * FROM miban_d21_cancellation_policies ORDER BY version DESC FOR SHARE") return result([...s.cancellationPolicies].sort((a: any, b: any) => b.version - a.version));
        if (sql === "INSERT INTO miban_d21_case_policy_snapshots (case_id,order_id,user_id,policy_json,requested_at_ms) VALUES (?,?,?,?,?)") { if (!local) throw new Error("Cancellation snapshot outside original transaction"); if (s.casePolicies.some((v: any) => v.case_id === args[0])) throw new Error("duplicate frozen policy"); s.casePolicies.push({ case_id: args[0], order_id: args[1], user_id: args[2], policy_json: args[3], requested_at_ms: args[4] }); return result({ affectedRows: 1 }); }
        if (sql === "SELECT CAST(id AS CHAR) AS id,orderNo,status,trackingCompany,trackingNo,receiverPhone FROM miban_orders WHERE id=? FOR UPDATE") return result(s.orders.filter((v: any) => String(v.id) === String(args[0])).map((v: any) => ({ ...v, id: String(v.id) })));
        if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id,series_key FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE") return result(s.scopes.filter((v: any) => String(v.orderId) === String(args[0])).map((v: any) => ({ supplier_id: v.supplierId == null ? null : String(v.supplierId), series_key: v.seriesKey })));
        if (sql === "SELECT CAST(supplier_id AS CHAR) AS supplier_id FROM miban_order_sellers WHERE order_id=? FOR UPDATE") return result(s.sellers.filter((v: any) => String(v.orderId) === String(args[0])).map((v: any) => ({ supplier_id: v.supplierId == null ? null : String(v.supplierId) })));
        if (sql === "SELECT CAST(id AS CHAR) AS id FROM miban_supplier_audit WHERE order_id=? AND action IN ('ship','correct_tracking') ORDER BY id DESC LIMIT 1 FOR UPDATE") return result(s.audits.filter((v: any) => String(v.args[2]) === String(args[0]) && ["ship", "correct_tracking"].includes(v.args[3])).slice(-1).map((v: any) => ({ id: String(v.id) })));
        if (sql === "UPDATE miban_d28_logistics_work SET status='superseded',updated_at=? WHERE order_id=? AND shipment_version<>? AND status<>'superseded'") { const found = s.logisticsWork.filter((v: any) => v.order_id === args[1] && v.shipment_version !== args[2] && v.status !== "superseded"); found.forEach((v: any) => Object.assign(v, { status: "superseded", updated_at: args[0] })); return result({ affectedRows: found.length }); }
        if (sql === "UPDATE miban_operation_tasks SET status='resolved',version=version+1,updated_at=? WHERE order_id=? AND category='logistics_exception' AND task_key LIKE 'd28:%' AND task_key<>? AND status<>'resolved'") { const found = s.operationTasks.filter((v: any) => v.order_id === args[1] && v.category === "logistics_exception" && v.task_key.startsWith("d28:") && v.task_key !== args[2] && v.status !== "resolved"); found.forEach((v: any) => Object.assign(v, { status: "resolved", version: v.version + 1, updated_at: args[0] })); return result({ affectedRows: found.length }); }
        if (sql === "INSERT IGNORE INTO miban_d28_logistics_work (work_key,order_id,shipment_version,observation,status,attempts,next_attempt_at,last_code,callback_received_at,created_at,updated_at) VALUES (?,?,?,'unknown','awaiting_enable',0,?,NULL,NULL,?,?)") { if (!local) throw new Error("Logistics work outside original transaction"); if (s.logisticsWork.some((v: any) => v.work_key === args[0])) return result({ affectedRows: 0 }); s.logisticsWork.push({ work_key: args[0], order_id: args[1], shipment_version: args[2], observation: "unknown", status: "awaiting_enable", attempts: 0, next_attempt_at: args[3], last_code: null, callback_received_at: null, created_at: args[4], updated_at: args[5] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT id,role FROM users") || sql.startsWith("SELECT id FROM users") || sql.startsWith("SELECT id, COALESCE(balance")) return result(s.users.filter((u: any) => String(u.id) === String(args[0])));
        if (sql.startsWith("SELECT role FROM users")) return result(s.users.filter((u: any) => String(u.id) === String(args[0])));
        if (/^SELECT (?:id,(?:name,)?active|active,id|active) FROM miban_suppliers/.test(sql)) return result(s.suppliers.filter((u: any) => String(u.id) === String(args[0])));
        if (/^SELECT active(?:,user_id)? FROM miban_supplier_members/.test(sql)) return result(s.members.filter((m: any) => String(m.supplierId) === String(args[0]) && String(m.userId) === String(args[1])));
        if (sql.startsWith("INSERT IGNORE INTO miban_supplier_series")) { if (!s.series.some((v: any) => v.seriesKey === args[0])) s.series.push({ seriesKey: args[0], supplierId: null }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT series_key AS seriesKey,supplier_id AS supplierId")) return result(s.series.filter((v: any) => v.seriesKey === args[0]));
        if (sql.startsWith("SELECT supplier_id AS supplierId FROM miban_supplier_series")) return result(s.series.filter((v: any) => v.seriesKey === args[0]));
        if (sql.startsWith("INSERT INTO miban_supplier_order_scope")) { if (s.scopes.some((v: any) => v.orderId === args[0])) throw new Error("duplicate immutable scope");
          s.scopes.push({ orderId: args[0], seriesKey: args[1], supplierId: args[2] }); return result({ affectedRows: 1 }); }
        if (sql === "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE" || sql === "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE") return result(s.scopes.filter((v: any) => String(v.orderId) === String(args[0])).map((v: any) => ({ scopeSupplierId: v.supplierId == null ? null : String(v.supplierId), sellerSupplierId: s.sellers.find((seller: any) => seller.orderId === v.orderId)?.supplierId == null ? null : String(s.sellers.find((seller: any) => seller.orderId === v.orderId).supplierId) })));
        if (sql.includes("FROM miban_supplier_order_scope")) return result(s.scopes.filter((v: any) => v.orderId === args[0]));
        if (sql.startsWith("SELECT version,profile_json")) return result(s.profiles.filter((v: any) => String(v.supplierId) === String(args[0])));
        if (sql.startsWith("INSERT INTO miban_order_sellers")) { if (s.sellers.some((v: any) => v.orderId === args[0])) throw new Error("duplicate immutable seller");
          s.sellers.push({ orderId: args[0], order_id: args[0], supplierId: args[1], supplier_id: args[1], sellerJson: args[2], seller_json: args[2] }); return result({ affectedRows: 1 }); }
        if (sql.includes("FROM miban_order_sellers")) return result(s.sellers.filter((v: any) => args.includes(v.orderId)));
        if (sql === "QA INSERT ORDER") { const value = { ...args[0], id: s.orders.length + 10, status: "packing", trackingCompany: null, trackingNo: null,
          shippedAt: null, autoConfirmAt: null, updatedAt: "2026-11-28 01:00:00" }; s.orders.push(value); return result({ insertId: value.id }); }
        if (sql.startsWith("SELECT userId FROM miban_orders") || sql.startsWith("SELECT * FROM miban_orders") || sql.startsWith("SELECT id, userId, status FROM miban_orders")) return result(s.orders.filter((v: any) => String(v.id) === String(args[0])));
        if (sql.startsWith("SELECT o.* FROM miban_orders o WHERE id=? LIMIT 1")) return result(s.orders.filter((v: any) => String(v.id) === String(args[0])));
        if (sql.startsWith("SELECT o.id,o.orderNo")) return result(s.orders.filter((v: any) => v.orderNo === args[0]));
        if (sql.startsWith("SELECT id,orderNo,status,autoConfirmAt")) return result(s.orders.filter((v: any) => v.id === args[0] && v.status === "shipped" && v.autoConfirmAt && new Date(v.autoConfirmAt) <= args[1]));
        if (sql.startsWith("SELECT id,trackingCompany,trackingNo")) return result(s.orders.filter((v: any) => v.id !== args[0] && v.trackingNo != null));
        if (sql.startsWith("SELECT id FROM miban_supplier_audit")) return result(s.audits.filter((v: any) => v.args[2] === args[0]).map((v: any) => ({ id: v.id })).slice(-1));
        if (sql.startsWith("INSERT INTO miban_supplier_audit")) { s.audits.push({ id: s.audits.length + 1, args }); return result({ insertId: s.audits.length }); }
        if (sql.startsWith("UPDATE miban_orders SET status='shipped'")) { const index = sql.includes("shippedAt=?") ? 4 : 2; const order = s.orders.find((v: any) => v.id === args[index]);
          Object.assign(order, { status: "shipped", trackingCompany: args[0], trackingNo: args[1] }); if (index === 4) Object.assign(order, { shippedAt: args[2], autoConfirmAt: args[3] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_orders SET status = 'cancelled'")) { const order = s.orders.find((v: any) => v.id === args[0] && v.status === args[1]); if (!order) return result({ affectedRows: 0 }); order.status = "cancelled"; return result({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_orders SET status = 'delivered'")) { const auto = sql.includes("autoConfirmAt <= ?"); const order = s.orders.find((v: any) => v.id === args[auto ? 2 : 1] && v.status === "shipped" && (auto ? v.autoConfirmAt != null && new Date(v.autoConfirmAt) <= args[3] : v.userId === args[2]));
          if (!order) return result({ affectedRows: 0 }); Object.assign(order, { status: "delivered", confirmedAt: auto ? args[0] : new Date(), receiptSource: auto ? "expiry" : "buyer", receiptConfirmedAtMs: args[auto ? 1 : 0] }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT IGNORE INTO miban_limited_sku_state")) { s.stock[`${args[0]}:${args[1]}`] ??= { is_active: 0, stock_qty: 0, commission_enabled: 0 }; return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT") && sql.includes("FROM miban_limited_sku_state")) { const v = s.stock[`${args[0]}:${args[1]}`]; return result(v ? [v] : []); }
        if (sql.startsWith("UPDATE miban_limited_sku_state")) { const cols = sql.split(" SET ")[1].split(" WHERE ")[0].split(", "); const n = cols.length; const row = s.stock[`${args[n]}:${args[n+1]}`];
          if (!row || row.stock_qty !== args[n+2] || (sql.includes("is_active = 1 AND") && row.is_active !== 1)) return result({ affectedRows: 0 });
          cols.forEach((v, i) => { row[v.split(" = ")[0]] = args[i]; }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) { const event_type = /'([^']+)'/.exec(sql)![1]; s.movements.push({ id: s.movements.length + 1, product_key: args[0], sku_id: args[1], event_type,
          delta_qty: args[2], stock_before: args[3], stock_after: args[4], order_id: args[5] }); return result({ insertId: s.movements.length }); }
        if (sql === "SELECT CAST(id AS CHAR) AS id,delta_qty,stock_before,stock_after FROM miban_limited_stock_movements WHERE order_id=? AND product_key=? AND sku_id=? AND event_type=? FOR UPDATE") return result(s.movements.filter((v: any) => String(v.order_id) === String(args[0]) && v.product_key === args[1] && v.sku_id === args[2] && v.event_type === args[3]).map((v: any) => ({ ...v, id: String(v.id) })));
        if (sql === "SELECT product_key,sku_id FROM miban_limited_stock_movements WHERE event_type='cancel_restock' AND order_id=? ORDER BY product_key,sku_id FOR UPDATE") return result(s.movements.filter((v: any) => v.order_id === args[0] && v.event_type === "cancel_restock"));
        if (sql.includes("FROM miban_limited_stock_movements")) return result(s.movements.filter((v: any) => v.order_id === args[0] && v.event_type === (sql.includes("'cancel_restock'") ? "cancel_restock" : "order_deduct") && (args.length === 1 || v.product_key === args[1] && v.sku_id === args[2])));
        if (sql.startsWith("SELECT ledger_id FROM af_manual_balances")) return result([]);
        if (sql.startsWith("SELECT amount FROM af_manual_balances WHERE id")) return result(s.funds.filter((v: any) => String(v.id) === String(args[0])));
        if (sql.startsWith("SELECT amount FROM af_manual_balances")) return result(s.funds.filter((v: any) => sql.includes("NOT LIKE '[CNY]%'") ? !v.note.startsWith("[CNY]") : v.note.startsWith("[CNY]")));
        if (sql.includes("FROM ai_wallet_project_holds")) return result([]);
        if (sql.startsWith("INSERT INTO af_manual_balances")) { s.funds.push({ id: s.funds.length + 1, ledger_id: args[0], user_id: args[1], amount: args[2], note: args[3], created_at: "2026-11-28T00:00:00Z" }); return result({ insertId: String(s.funds.length) }); }
        if (sql.startsWith("INSERT INTO balance_history")) { s.histories.push(args); return result({ insertId: s.histories.length }); }
        if (sql.startsWith("INSERT INTO miban_order_wallet_payments")) { s.payments.push({ id: s.payments.length + 1, order_id: args[0], user_id: args[1], asset_code: args[2], amount: args[3], price_cny: args[4], price_usdt: args[5], cny_value: args[6], quoted_at: args[7], payment_entry_id: args[8], refund_entry_id: null, refunded_at: null, refunded: 0 }); return result({ insertId: s.payments.length }); }
        if (sql.startsWith("SELECT * FROM miban_order_wallet_payments")) return result(s.payments.filter((v: any) => args.some(arg => String(arg) === String(v.order_id))).sort((a: any, b: any) => a.asset_code.localeCompare(b.asset_code)));
        if (sql.startsWith("UPDATE miban_order_wallet_payments")) { const v = s.payments.find((v: any) => v.id === args[2] && v.refunded === 0); if (!v) return result({ affectedRows: 0 }); v.refunded = 1; v.refund_entry_id = args[0]; v.refunded_at = "2026-11-28T00:00:00Z"; v.refunded_by = args[1]; return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT id, status FROM miban_commissions")) return result(s.commissions.filter((v: any) => v.order_id === args[0]));
        if (sql.startsWith("UPDATE miban_commissions")) { s.commissions.filter((v: any) => v.order_id === args[0] && v.status === "pending").forEach((v: any) => { v.status = "cancelled"; }); return result({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT u.* FROM miban_benefit_usages")) return result([]); // Explicit no-benefit fixture; real restore helper still runs.
        if (sql.startsWith("SELECT id,order_id,user_id,order_no,supplier_id") || sql.startsWith("SELECT * FROM miban_aftersale_cases WHERE id")) return result(s.cases.filter((v: any) => v.id === args[0]));
        if (sql.includes("FROM miban_aftersale_cases WHERE order_id")) return result(s.cases.filter((v: any) => v.order_id === args[0]));
        if (sql.startsWith("SELECT id,status FROM miban_aftersale_requests")) return result(s.legacy.filter((v: any) => v.order_id === args[0]));
        if (sql.startsWith("SELECT * FROM miban_aftersale_events")) return result(s.events.filter((v: any) => v.actor_id === args[0] && v.request_id === args[1]));
        if (sql.startsWith("INSERT INTO miban_aftersale_cases")) { const id = s.cases.length + 1; if (s.cases.some((v: any) => v.active_order_id === args[0])) throw new Error("duplicate active case");
          s.cases.push({ id, order_id: args[0], order_no: args[1], user_id: args[2], supplier_id: args[3], type: args[4], reason: args[5], status: "pending", refund_status: args[6], active_order_id: args[7], version: 1, created_at: "2026-11-28 00:00:00", wallet_payments_json: null }); return result({ insertId: id }); }
        if (sql.startsWith("INSERT INTO miban_aftersale_events")) { s.events.push({ actor_id: args[1], request_id: args[2], input_hash: args[4], response_json: args[7] }); return result({ insertId: s.events.length }); }
        if (sql.startsWith("UPDATE miban_aftersale_cases SET status=?")) { const v = s.cases.find((v: any) => v.id === args[5] && v.version === args[6] && v.status === args[7]); if (!v) return result({ affectedRows: 0 });
          Object.assign(v, { status: args[0], refund_status: args[1], admin_reply: args[2], wallet_payments_json: args[3], active_order_id: args[4], version: v.version + 1 }); return result({ affectedRows: 1 }); }
        if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return result([]); // No new item case in this legacy fixture.
        if (sql === "SELECT execution_id FROM miban_aftersale_item_refund_executions WHERE order_id = ? LIMIT 1 FOR SHARE") return result([]); // No partial refund execution.
        if (sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id = ? LIMIT 1 FOR SHARE") return result(s.funds.filter((v: any) => String(v.id) === String(args[0])));
        if (sql === "SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY order_id FOR SHARE") return result(s.payments.filter((v: any) => String(v.payment_entry_id) === String(args[0]) && v.asset_code === args[1]).sort((a: any,b: any) => a.order_id-b.order_id));
        if (sql === "INSERT IGNORE INTO miban_inventory_versions (product_key,sku_id,version) VALUES (?,?,0)") { s.stockVersions[`${args[0]}:${args[1]}`] ??= "0"; return result({ affectedRows: 1 }); }
        if (sql === "SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=? FOR UPDATE") return result([{ version: s.stockVersions[`${args[0]}:${args[1]}`] ?? "0" }]);
        if (sql === "UPDATE miban_inventory_versions SET version=? WHERE product_key=? AND sku_id=? AND version=?") { const key = `${args[1]}:${args[2]}`; if (s.stockVersions[key] !== args[3]) return result({ affectedRows: 0 }); s.stockVersions[key] = args[0]; return result({ affectedRows: 1 }); }
        if (sql === "SELECT CAST(id AS CHAR) AS id FROM miban_inventory_audits WHERE supplier_id=? AND request_id=? AND product_key=? AND sku_id=? AND event_type=? FOR UPDATE") return result(s.inventoryAudits.filter((v: any) => v.supplierId === args[0] && v.requestId === args[1] && v.productKey === args[2] && v.skuId === args[3] && v.eventType === args[4]));
        if (sql === "INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)") { if (!local) throw new Error("Inventory audit outside original transaction"); const id = String(s.inventoryAudits.length + 1); s.inventoryAudits.push({ id, supplierId: args[0], productKey: args[1], skuId: args[2], eventType: args[3], actorId: args[4], requestId: args[5], before: args[6], after: args[7], note: args[8], observedAtMs: args[9] }); return result({ insertId: id, affectedRows: 1 }); }
        throw new Error(`QA UNHANDLED SQL: ${sql}`);
      },
    };
    return tx;
  };
}
/** Use the actual current root createOrder declaration, not a stubbed scope/seller routine. */
function rootCreate() {
  const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("miban.ts", source, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "createOrder")!.getText(ast);
  const deps = { drizzle: (tx: any) => ({ insert: () => ({ values: (data: any) => tx.execute("QA INSERT ORDER", [data]) }) }),
    getDb: bridge.forbidden, mibanOrders: {}, getResolvedMibanLimitedProducts, resolveSupplierOrderScope, snapshotMibanSupplierOrderScope,
    snapshotMibanOrderSeller, assertMibanD01NewOrderScope, assertMibanNewTradeSellerInTransaction, freezeD30OrderIngredientsInTransaction, TRPCError, console: { error() {} } };
  return { hasSellerWiring: /await snapshotMibanOrderSeller\(/.test(declaration), create: new Function(...Object.keys(deps),
    ts.transpileModule(`${declaration};return createOrder;`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText)(...Object.values(deps)) };
}
let db: IntegrationDB;
const phase2 = { prepare: vi.fn(async () => {}), sync: vi.fn(async () => {}) };
const phase2Dependencies = { ensurePhase2Infrastructure: phase2.prepare, syncPhase2: phase2.sync, recordRefundFailure: vi.fn(async () => ({ recorded: false })) };
const aftersale = () => createMibanAftersaleService({ ...phase2Dependencies, connection: db.factory, ensureInfrastructure: async () => {} });
const submission = (n = 1) => ({ orderId: 10, orderNo: "QA0010", type: "refund" as const, reason: "未发货原币整单退款", requestId: uuid(n) });
const approval = (n = 2) => ({ id: 1, action: "approve_refund" as const, supplierId: 3, expectedVersion: 1, requestId: uuid(n) });
const tracking = { orderNo: "QA0010", trackingCompany: "SF", trackingNo: "QA-TRACK-10" };
const shipping = () => createFulfillmentService(db.factory, authorizeSupplier, phase2);
/** Explicit QA composition calls C if parent wiring is not yet present; this does NOT prove root integration is finished. */
async function paid(extra = {}) {
  const source = rootCreate();
  expect(source.hasSellerWiring, "root must now capture the seller in its own physical order transaction").toBe(true);
  return withGlobalWalletTransaction(1, async transaction => {
    const ingredients = JSON.stringify([line(extra)]);
    const id = await source.create({ userId: 1, orderNo: "QA0010", ingredients, totalPrice: "20", receiverName: "QA PRIVATE BUYER",
      receiverPhone: "13800000000", receiverAddress: "QA private delivery address", walletDeductCny: "4", walletDeductUsdt: "2" }, transaction);
    const reservations = await reserveMibanLimitedSkuLinesInTransaction(transaction, [line()]);
    await recordMibanLimitedStockDeductionsInTransaction(transaction, reservations, id, 1, "QA0010");
    const deductions = [{ assetCode: "CNY", amount: "4", priceCny: "1", priceUsdt: "0.125", cnyValue: "4" },
      { assetCode: "USDT", amount: "2", priceCny: "8", priceUsdt: "1", cnyValue: "16" }];
    await debitMibanLegacyCartWalletPayment({ transaction, userId: 1, deductions, orders: [{ orderId: id, deductions }] });
    return id;
  });
}
async function preview(actor = member) {
  const service = shipping(); const input = { supplierId: 3, mode: "ship" as const, rows: [tracking] };
  const result = await service.preview(actor, input);
  return { service, result, input: { ...input, rows: result.rows.map(v => ({ orderNo: v.orderNo, trackingCompany: v.trackingCompany, trackingNo: v.trackingNo, revision: v.revision ?? "0".repeat(64) })) } };
}
const ctx = (actor: any) => ({ user: actor, realUser: actor, isGuest: false, isViewingAs: false, req: {}, res: {} } as any);
beforeEach(() => { db = new IntegrationDB(); bridge.factory = db.factory; bridge.forbidden.mockClear(); vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("DEV_BYPASS_AUTH", "false"); vi.stubEnv("KUAIDI100_SUBSCRIPTION_ENABLED", "false"); });

describe("QA genuine module-chain snapshot/stock/native money transaction", () => {
  it("actual createOrder + A + C + B + native debit use one physical transaction and immutable snapshots", async () => {
    await paid({ name: "forged merchant", brand: "forged brand", seller: { supplierId: 99 } });
    expect(db.state.scopes[0]).toMatchObject({ supplierId: 3, seriesKey });
    expect(JSON.parse(db.state.sellers[0].sellerJson)).toMatchObject({ supplierId: 3, legalName: "QA 已核验商家", source: "order_snapshot" });
    expect(db.state.stock[`${base.key}:${dynamicId}`].stock_qty).toBe(8);
    expect(db.state.payments.map((v: any) => [v.asset_code, v.amount])).toEqual([["CNY", "4"], ["USDT", "2"]]);
    expect(new Set(db.logs.filter(v => !["RELEASE"].includes(v.sql)).map(v => v.id)).size).toBe(1);
    expect(db.logs.filter(v => v.sql === "BEGIN")).toHaveLength(1); expect(db.logs.filter(v => v.sql === "COMMIT")).toHaveLength(1);
    const index = (text: string) => db.logs.findIndex(v => v.sql.includes(text));
    expect(index("INSERT INTO miban_order_sellers")).toBeLessThan(index("SELECT is_active, stock_qty"));
    expect(index("INSERT INTO miban_supplier_order_scope")).toBeLessThan(index("INSERT INTO miban_order_sellers"));
    expect(bridge.forbidden).not.toHaveBeenCalled();
  });
  it.each(["QA INSERT ORDER", "INSERT INTO miban_supplier_audit", "INSERT INTO miban_order_sellers", "INSERT INTO miban_limited_stock_movements", "INSERT INTO af_manual_balances", "INSERT INTO miban_order_wallet_payments", "COMMIT"])("full chain rollback on %s failure", async fail => {
    db.fail = fail; const before = clone(db.state); await expect(paid()).rejects.toThrow("injected"); expect(db.state).toEqual(before);
    expect(db.logs.some(v => v.sql === "ROLLBACK")).toBe(true);
  });
  it.each(["forged", "missing stock", "inactive", "unapproved", "expired", "disabled merchant"])("closed transaction on %s without funds/order/seller residue", async fault => {
    if (fault === "missing stock") delete db.state.stock[`${base.key}:${dynamicId}`];
    if (fault === "inactive") db.state.stock[`${base.key}:${dynamicId}`].is_active = 0;
    if (fault === "unapproved") db.state.profiles[0].profileJson.reviewStatus = "pending";
    if (fault === "expired") db.state.profiles[0].profileJson.qualifications[0].validUntil = "2020-01-01";
    if (fault === "disabled merchant") db.state.suppliers[0].active = 0;
    const before = clone(db.state); await expect(paid(fault === "forged" ? { skuId: "forged" } : {})).rejects.toThrow(); expect(db.state).toEqual(before);
  });
  it("two competing real compositions on last stock charge only one", async () => {
    db.state.stock[`${base.key}:${dynamicId}`].stock_qty = 2;
    const result = await Promise.allSettled([paid(), paid()]); expect(result.map(v => v.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(db.state.orders).toHaveLength(1); expect(db.state.sellers).toHaveLength(1); expect(db.state.payments).toHaveLength(2); expect(db.state.funds).toHaveLength(2);
  });
  it("stock-only CAS and flag-only update cannot overwrite each other's values", async () => {
    await withGlobalWalletTransaction(9, tx => updateMibanLimitedSkuStateInTransaction(tx, { productKey: base.key, skuId: dynamicId, isActive: false }, 9));
    await withGlobalWalletTransaction(9, tx => updateMibanLimitedSkuStateInTransaction(tx, { productKey: base.key, skuId: dynamicId, stockQty: 6, expectedStockQty: 10 }, 9));
    expect(db.state.stock[`${base.key}:${dynamicId}`]).toMatchObject({ is_active: 0, stock_qty: 6 });
    await expect(withGlobalWalletTransaction(9, tx => updateMibanLimitedSkuStateInTransaction(tx, { productKey: base.key, skuId: dynamicId, stockQty: 10, expectedStockQty: 10 }, 9))).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("QA actual D dispute + A fulfillment + B native refund mutual exclusion", () => {
  it.each([member, admin])("clean preview then actual buyer submission protects supplier/admin %j apply", async actor => {
    await paid(); const plan = await preview(actor); expect(plan.result.validCount).toBe(1);
    await aftersale().submit(buyer, submission()); db.logs = [];
    const applied = await plan.service.apply(actor, plan.input); expect(applied.successCount).toBe(0); expect(applied.results[0].error).toContain("售后争议");
    expect(db.state.orders[0]).toMatchObject({ status: "packing", trackingNo: null });
    const guard = db.logs.find(v => v.sql.includes("SELECT id,status,refund_status"))!;
    expect(db.logs.some(v => v.id === guard.id && v.sql.includes("WHERE o.orderNo=? FOR UPDATE"))).toBe(true);
    expect(db.logs.some(v => v.sql.startsWith("UPDATE miban_orders"))).toBe(false);
  });
  it.each([true, false])("real submit versus real shipping cannot both succeed (submit first=%s)", async submitFirst => {
    await paid(); const plan = await preview();
    const submit = () => aftersale().submit(buyer, submission()); const ship = () => plan.service.apply(member, plan.input);
    const outcomes = await Promise.allSettled(submitFirst ? [submit(), ship()] : [ship(), submit()]);
    const refundCreated = db.state.cases.length > 0, shipped = db.state.orders[0].status === "shipped";
    expect(refundCreated && shipped).toBe(false); expect(refundCreated || shipped).toBe(true);
    const successes = outcomes.filter(v => v.status === "fulfilled" && !("successCount" in v.value && v.value.successCount === 0)); expect(successes).toHaveLength(1);
  });
  it("real original CNY/USDT refund, real B restock, C seller preservation and E terminal DTO agree", async () => {
    await paid(); const immutable = db.state.sellers[0].sellerJson; await aftersale().submit(buyer, submission()); db.logs = [];
    const result = await aftersale().process(member, approval());
    expect(result.refundStatus).toBe("refunded"); expect(result.walletPayments.map(v => [v.assetCode, v.amount])).toEqual([["CNY", "4"], ["USDT", "2"]]);
    expect(result.refundAmount).toBe(20); expect(aftersaleStatusText(result)).toBe("已退款到账"); expect(aftersalePaymentText(result)).toContain("4"); expect(canMutateAftersale(result)).toBe(false);
    expect(db.state.orders[0].status).toBe("cancelled"); expect(db.state.stock[`${base.key}:${dynamicId}`].stock_qty).toBe(10);
    expect(db.state.funds.map((v: any) => v.amount)).toEqual(["-4", "-2", "4", "2"]); expect(db.state.sellers[0].sellerJson).toBe(immutable);
    const mutations = db.logs.filter(v => /^(INSERT|UPDATE)/.test(v.sql)); expect(new Set(mutations.map(v => v.id)).size).toBe(1);
    expect(db.logs.filter(v => v.sql === "COMMIT")).toHaveLength(1);
    const log = db.logs.filter(v => v.id === mutations[0].id).map(v => v.sql);
    expect(log.findIndex(v => v.includes("COALESCE(balance"))).toBeLessThan(log.findIndex(v => v.includes("FROM miban_suppliers")));
    expect(log.findIndex(v => v.includes("miban_supplier_members"))).toBeLessThan(log.findIndex(v => v.includes("FROM miban_orders")));
    expect(log.findIndex(v => v.includes("miban_benefit_usages"))).toBeLessThan(log.findIndex(v => v.includes("SELECT product_key, sku_id, delta_qty")));
    expect(await aftersale().process(member, approval())).toEqual(result); expect(db.state.funds).toHaveLength(4);
    expect(db.state.movements.filter((v: any) => v.event_type === "cancel_restock")).toHaveLength(1);
  });
  it.each(["INSERT INTO af_manual_balances", "SELECT u.* FROM miban_benefit_usages", "INSERT INTO miban_limited_stock_movements", "UPDATE miban_aftersale_cases", "INSERT INTO miban_aftersale_events", "COMMIT"])("real chain refund %s failure never emits refunded and rolls back all components", async fail => {
    await paid(); await aftersale().submit(buyer, submission()); db.fail = fail; const before = clone(db.state);
    await expect(aftersale().process(member, approval())).rejects.toThrow("injected"); expect(db.state).toEqual(before); expect(db.state.cases[0].refund_status).toBe("pending");
  });
  it("two real approvals with distinct UUID only refund/restock once", async () => {
    await paid(); await aftersale().submit(buyer, submission());
    const result = await Promise.allSettled([aftersale().process(member, approval(2)), aftersale().process(member, approval(3))]);
    expect(result.map(v => v.status).sort()).toEqual(["fulfilled", "rejected"]); expect(db.state.funds).toHaveLength(4);
    expect(db.state.movements.filter((v: any) => v.event_type === "cancel_restock")).toHaveLength(1);
  });
  it.each(["new table missing", "legacy completed", "fake refunded"])("actual D guard blocks %s for preview and buyer receipt", async fault => {
    await paid(); if (fault === "new table missing") db.missingNew = true;
    if (fault === "legacy completed") db.state.legacy.push({ id: 1, order_id: 10, status: "completed" });
    if (fault === "fake refunded") db.state.cases.push({ id: 1, order_id: 10, status: "refunded", refund_status: "refunded", wallet_payments_json: null });
    const plan = await preview(); expect(plan.result.validCount).toBe(0);
    db.state.orders[0].status = "shipped";
    await expect(withGlobalWalletTransaction(1, async tx => { await lockMibanOrderInTransaction(tx, 10, 1); await assertMibanOrderNoOpenAftersale(tx, 10); await confirmMibanReceiptInTransaction(tx, 10, 1); })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(db.state.orders[0].status).toBe("shipped");
  });
  it("parent auto-confirm module uses actual D guard, legacy completed protects then rejected allows", async () => {
    await paid(); Object.assign(db.state.orders[0], { status: "shipped", autoConfirmAt: "2026-11-01T00:00:00Z" });
    db.state.legacy.push({ id: 1, order_id: 10, status: "completed" });
    const params = { syncPhase2: phase2.sync, orderId: 10, now: new Date("2026-11-28T00:00:00Z"), connectionFactory: db.factory };
    expect(await autoConfirmMibanOrder(params)).toMatchObject({ confirmed: false, protectedByDispute: true });
    db.state.legacy[0].status = "rejected"; expect(await autoConfirmMibanOrder(params)).toMatchObject({ confirmed: true });
    expect(db.state.orders[0].status).toBe("delivered");
  });
});

describe("QA authorization, seller snapshot isolation and mobile data contract", () => {
  it("seller snapshot remains old merchant while current product assignment and legal name change", async () => {
    await paid(); db.state.series[0].supplierId = 4; db.state.profiles[0].profileJson.legalName = "new seller legal name";
    const service = createMibanMerchantService({ connection: db.factory });
    expect(await service.orderSeller(buyer, { orderId: 10 })).toMatchObject({ supplierId: 3, legalName: "QA 已核验商家" });
    expect(await service.orderSeller(member, { orderId: 10 })).toMatchObject({ supplierId: 3 });
    await expect(service.orderSeller({ id: 4, role: "parent" }, { orderId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    db.state.members[0].active = 0; await expect(service.orderSeller(member, { orderId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const map = await readMibanOrderSellers([10], await db.factory()); expect(JSON.stringify(map.get(10))).not.toContain("PRIVATE-EVIDENCE-REF");
  });
  it("actual D processes immutable scope, revoked member and stale super_admin cannot replay", async () => {
    await paid(); await aftersale().submit(buyer, submission()); db.state.series[0].supplierId = 4;
    await aftersale().process(member, approval()); db.state.members[0].active = 0;
    await expect(aftersale().process(member, approval())).rejects.toMatchObject({ code: "FORBIDDEN" });
    db.state.users.find((v: any) => v.id === 9).role = "parent";
    await expect(aftersale().process(admin, { ...approval(4), supplierId: undefined })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("actual protected D router rejects guests before any connection; client owner/admin fields fail strict schema", async () => {
    const caller = createMibanAftersaleRouter({ ...phase2Dependencies, connection: db.factory, ensureInfrastructure: async () => {} }).createCaller(ctx(null));
    await expect(caller.submit(submission())).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(db.logs).toEqual([]);
    const own = createMibanAftersaleRouter({ ...phase2Dependencies, connection: db.factory, ensureInfrastructure: async () => {} }).createCaller(ctx(buyer));
    await expect(own.submit({ ...submission(), userId: 9 } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(db.logs).toEqual([]);
  });
  it("supplier revoked between actual preview and apply cannot expose DTO or update", async () => {
    await paid(); const plan = await preview(); db.state.members[0].active = 0; db.logs = [];
    await expect(plan.service.apply(member, plan.input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.logs.some(v => v.sql.includes("FROM miban_orders"))).toBe(false); expect(db.state.orders[0].status).toBe("packing");
  });
  it("failure retry reuses UUID, synchronous mobile gate blocks repeated click, legacy completed not到账", async () => {
    const ids = vi.fn(() => uuid(8)); const gate = createAftersaleCommandGate(ids); const failure = new Error("response lost");
    await expect(gate.run("same", async () => { throw failure; })).rejects.toBe(failure);
    const second = vi.fn(async (id: string) => { expect(id).toBe(uuid(8)); return "refunded"; });
    const pending = gate.run("same", second); expect(await gate.run("same", second)).toEqual({ skipped: true }); await pending; expect(ids).toHaveBeenCalledOnce(); expect(second).toHaveBeenCalledOnce();
    expect(aftersaleStatusText({ status: "completed", refundStatus: "needs_review" } as any)).toContain("待核对");
    expect(aftersalePaymentText({ status: "completed", refundStatus: "needs_review" } as any)).toBeNull();
  });
});

// Original pre-fix reproductions are retained outside the repo in QA-original-repro.test.ts.
// These are stronger secure expectations, not skipped/removed vulnerability checks.
describe("QA verified fixes and real root integration", () => {
  it("REGRESSION QA-01: identity preparation removes old buyer aftersale private cache", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const key = [["aftersale", "myRequests"], { type: "query" }]; client.setQueryData(key, { ownerId: 1, reason: "OLD BUYER PRIVATE REASON" });
    expect(isMibanPersonalQuery({ queryKey: key })).toBe(true);
    await prepareMibanPersonalQueries(client, async () => ({ id: 2 }));
    expect(client.getQueryData(key)).toBeUndefined(); client.clear();
  });
  it("REGRESSION QA-02: current DB role revocation rejects supplier adminSearchUsers", async () => {
    db.state.users.find((v: any) => v.id === 9).role = "parent";
    const factory = async () => { const tx = await db.factory(); const execute = tx.execute; tx.execute = async (sql: string, args: any[]) => {
      if (sql.startsWith("SELECT id,name,COALESCE(username")) { db.logs.push({ id: 999, sql, args }); return [[{ id: 1, name: "PRIVATE USER", username: "private" }], []]; }
      return execute(sql, args);
    }; return tx; };
    const caller = createMibanSupplierRouter(factory).createCaller(ctx(admin));
    await expect(caller.adminSearchUsers({ keyword: "PRIVATE" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.logs.some(v => v.sql.includes("SELECT id,name,COALESCE(username"))).toBe(false);
    await expect(createMibanMerchantService({ connection: db.factory }).adminProfile(admin, { supplierId: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it.each(["merchant", "aftersale"])("REGRESSION QA-03: real parent viewAs admin cannot obtain %s protected admin authority", async module => {
    await paid(); await aftersale().submit(buyer, submission());
    identity.authenticate.mockResolvedValue(buyer); identity.target.mockResolvedValue(admin);
    const context = await createContext({ req: { headers: { "x-view-as-user-id": "9" }, path: "/api/trpc", method: "POST" }, res: {} } as any);
    expect(context.realUser?.id).toBe(1); expect(context.realUser?.role).toBe("parent"); expect(context.user?.id).toBe(9); expect(context.isViewingAs).toBe(true);
    const before = clone(db.state), beforeQueries = db.logs.length;
    if (module === "merchant") {
      const caller = createMibanMerchantRouter({ connection: db.factory }).createCaller(context);
      await expect(caller.adminProfile({ supplierId: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    } else {
      const caller = createMibanAftersaleRouter({ ...phase2Dependencies, connection: db.factory, ensureInfrastructure: async () => {} }).createCaller(context);
      await expect(caller.process({ ...approval(), supplierId: undefined })).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(db.state).toEqual(before);
    expect(db.logs.length).toBe(beforeQueries);
  });
});

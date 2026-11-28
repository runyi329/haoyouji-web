import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "phase2-isolation-only" } }));
vi.mock("./db", () => ({
  getDbTransactionConnection: () => { throw new Error("NETWORK_FAIL_CLOSED: no default connection"); },
  getDbConnection: () => { throw new Error("NETWORK_FAIL_CLOSED: no default connection"); },
  getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {},
}));
import { createMibanSettlementService, createMibanSettlementRouter, snapshotMibanSettlementInTransaction, syncMibanSettlementInTransaction, ensureMibanSettlementInfrastructure, settlementUtcMillis, type SettlementConnection } from "./miban-settlement";
import { settlementRuleSchema, settlementRegisterPaymentSchema, settlementUnits, type SettlementRule } from "../shared/miban-settlement";
import { paymentUnitsText } from "../shared/miban-wallet-payment";
const NOW = Date.parse("2026-11-28T10:00:00Z");
const ADMIN = { id: 99, role: "super_admin" }, MERCHANT = { id: 10, role: "parent" };
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const UUID1 = "11111111-1111-4111-8111-111111111111", UUID2 = "22222222-2222-4222-8222-222222222222", UUID3 = "33333333-3333-4333-8333-333333333333";
const rule: SettlementRule = { feeRate: "0.02", feeBase: "net_native_received", discountBearer: "supplier", discountTreatment: "included_in_sale_price_no_extra_payable", settlementTrigger: "payment_saved", delayDays: 0, contractReference: "contract-test-1", note: "显式测试合同，非业务默认", fundingPolicy: {
  contractType: "net_received_no_topup", contractCheckedAtMs: Date.parse("2026-11-28T08:00:00Z"),
  signedEvidenceReference: "fictional-test-contract-1", supplierAcceptanceEvidenceReference: "fictional-test-supplier-acceptance-1",
  supplierResponsibleId: "10", platformSupervisorId: "99", responsibilityEvidenceReference: "fictional-test-responsibility-1",
  freightResponsibility: "supplier", commissionDifferenceResponsibility: "supplier", recoveryResponsibility: "supplier", buyerFeedbackHours: 24,
} };
function fixture() {
  let state = {
    users: [{ id: 99, role: "super_admin" }, { id: 10, role: "parent" }, { id: 20, role: "parent" }],
    suppliers: [{ id: 1, active: 1 }, { id: 2, active: 1 }], members: [{ id: 1, supplier_id: 1, user_id: 10, active: 1 }, { id: 2, supplier_id: 2, user_id: 20, active: 1 }],
    // Explicit fictional grants for the original merchants' finance-reading role only.
    // The real D11 guard still checks current user, supplier/member activity and member identity.
    capabilities: [
      { supplier_id: 1, user_id: 10, member_id: "1", version: "1", responsibility: "employee", job_title: "测试财务读取", updated_at_ms: NOW, capabilities_json: JSON.stringify({ fulfillment: false, aftersale: false, editBasics: false, inventory: false, export: false, financeConfirm: true, fullAddress: false }) },
      { supplier_id: 2, user_id: 20, member_id: "2", version: "1", responsibility: "employee", job_title: "测试财务读取", updated_at_ms: NOW, capabilities_json: JSON.stringify({ fulfillment: false, aftersale: false, editBasics: false, inventory: false, export: false, financeConfirm: true, fullAddress: false }) },
    ],
    exitPlans: [] as any[],
    orders: [{ id: 100, orderNo: "A100", userId: 50, totalPrice: "100.00", status: "pending", createdAt: "2026-11-28 09:00:00", confirmedAt: null as string | null, ingredients: JSON.stringify([{ benefitSnapshot: { storefront: "miban-limited", originalCny: 120, paidCny: 100, savedCny: 20, ruleId: null } }]) }] as any[],
    sellers: [{ order_id: 100, supplier_id: 1, seller_json: JSON.stringify({ supplierId: 1, legalName: "测试法定商家一", entityType: "company", profileVersion: 3, source: "order_snapshot", status: "verified" }) }] as any[],
    scopes: [{ order_id: 100, supplier_id: 1, source: "new_order" }] as any[],
    payments: [{ id: 1, order_id: 100, user_id: 50, asset_code: "CNY", amount: "100.000000000000000000", price_cny: "1", price_usdt: "0.14", cny_value: "100", quoted_at: "2026-11-28T08:59:00Z", created_at: "2026-11-28 09:00:00", payment_entry_id: "9007199254740993", refunded: 0, refund_entry_id: null, refunded_at: null }] as any[],
    rules: [{ supplier_id: 1, version: 1, rule_json: JSON.stringify(rule), saved_at: Date.parse("2026-11-28T08:00:00Z"), order_cutoff: 99, actor_id: 99 }] as any[],
    cases: [] as any[], legacy: [] as any[], usages: [] as any[], ledgers: [] as any[], events: [] as any[],
  };
  const trace: string[] = [];
  let locked = Promise.resolve(), missingTable = "", fail = "", commitFail = false;
  function factory(): Promise<SettlementConnection> {
    let old: typeof state | null = null, unlock: (() => void) | null = null;
    const c: SettlementConnection = {
      async beginTransaction() {
        const predecessor = locked; locked = new Promise<void>(r => { unlock = r; });
        await predecessor; old = clone(state); trace.push("BEGIN");
      },
      async commit() { trace.push("COMMIT"); if (commitFail) throw new Error("commit rejected"); old = null; unlock?.(); unlock = null; },
      async rollback() { trace.push("ROLLBACK"); if (old) state = old; old = null; unlock?.(); unlock = null; },
      release() { trace.push("RELEASE"); },
      async execute(sql: string, p: any[] = []) {
        trace.push(sql);
        if (missingTable && sql.includes(missingTable)) throw Object.assign(new Error("missing table"), { code: "ER_NO_SUCH_TABLE" });
        if (fail && sql.includes(fail)) throw new Error("injected SQL failure");
        const rows = (r: any[]) => [clone(r), []];
        if (sql.startsWith("CREATE TABLE")) return [{ affectedRows: 0 }, []];
        if (sql.includes("FROM users WHERE id=?")) return rows(state.users.filter(u => u.id === p[0]));
        if (sql.includes("FROM miban_suppliers")) return rows(state.suppliers.filter(s => String(s.id) === String(p[0])).map(s => sql.includes("CAST(id AS CHAR) AS id") ? { ...s, id: String(s.id) } : s));
        if (sql.includes("FROM miban_supplier_members")) return rows(state.members.filter(m => String(m.supplier_id) === String(p[0]) && String(m.user_id) === String(p[1])).map(m => sql.includes("AS memberId") ? { ...m, memberId: String(m.id) } : m));
        if (sql.includes("FROM miban_d11_member_capabilities")) return rows(state.capabilities.filter(g => String(g.supplier_id) === String(p[0]) && String(g.user_id) === String(p[1])));
        if (sql.includes("FROM miban_d10_exit_plans")) return rows(state.exitPlans.filter(plan => String(plan.supplier_id) === String(p[0])));
        if (sql.includes("COALESCE(MAX(id),0) AS orderCutoff")) return rows([{ orderCutoff: Math.max(0, ...state.orders.map(o => o.id)) }]);
        if (sql.includes("FROM miban_orders WHERE id=?")) return rows(state.orders.filter(o => o.id === p[0]));
        if (sql.includes("FROM miban_order_sellers")) return rows(state.sellers.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_supplier_order_scope")) return rows(state.scopes.filter(s => s.order_id === p[0]));
        if (sql.includes("FROM miban_aftersale_cases")) return rows(state.cases.filter(c => c.order_id === p[0]));
        if (sql.includes("FROM miban_aftersale_requests")) return rows(state.legacy.filter(c => c.order_id === p[0]));
        if (sql.includes("FROM miban_order_wallet_payments")) return rows(state.payments.filter(x => x.order_id === p[0]).sort((a, b) => a.asset_code.localeCompare(b.asset_code)));
        if (sql.includes("FROM miban_benefit_usages")) return rows(state.usages.filter(u => u.order_id === p[0]).sort((a, b) => a.rule_id.localeCompare(b.rule_id)));
        if (sql.includes("FROM miban_settlement_rules")) return rows(state.rules.filter(r => r.supplier_id === p[0] && (p.length === 1 || r.saved_at <= p[1] && r.order_cutoff < p[2])).sort((a, b) => b.version - a.version).slice(0, 1));
        if (sql.startsWith("INSERT INTO miban_settlement_rules")) {
          if (state.rules.some(r => r.supplier_id === p[0] && r.version === p[1])) throw new Error("duplicate rule");
          state.rules.push({ supplier_id: p[0], version: p[1], rule_json: p[2], saved_at: p[3], order_cutoff: p[4], actor_id: p[5] }); return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("FROM miban_settlement_ledgers")) {
          let selected = state.ledgers;
          if (sql.includes("WHERE order_id=?")) selected = selected.filter(l => l.order_id === p[0]);
          else if (sql.includes("WHERE id=?")) selected = selected.filter(l => l.id === p[0]);
          else if (sql.includes("WHERE supplier_id=?")) selected = selected.filter(l => l.supplier_id === p[0]);
          return rows(selected.sort((a, b) => a.order_id - b.order_id));
        }
        if (sql.startsWith("INSERT INTO miban_settlement_ledgers")) {
          if (state.ledgers.some(l => l.order_id === p[0])) throw new Error("duplicate ledger");
          const id = state.ledgers.length + 1;
          state.ledgers.push({ id, order_id: p[0], supplier_id: p[1], version: 1, snapshot_json: p[2], state_json: p[3], created_at: p[4], updated_at: p[5], external_payment_json: null, review_flag_json: null });
          return [{ insertId: id, affectedRows: 1 }, []];
        }
        if (sql.startsWith("UPDATE miban_settlement_ledgers")) {
          const l = state.ledgers.find(l => l.id === p[sql.includes("version=version+1") ? 2 : 1]);
          if (!l || sql.includes("AND version=?") && l.version !== p[p.length - 1]) return [{ affectedRows: 0 }, []];
          if (sql.includes("external_payment_json=?")) l.external_payment_json = p[0];
          else if (sql.includes("review_flag_json=?")) l.review_flag_json = p[0];
          else { l.state_json = p[0]; if (sql.includes("version=version+1")) { l.version++; l.updated_at = p[1]; } }
          return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("FROM miban_settlement_events")) return rows(sql.includes("WHERE event_key=?") ? state.events.filter(e => e.event_key === p[0]) : state.events.filter(e => e.ledger_id === p[0]).sort((a, b) => b.id - a.id));
        if (sql.startsWith("INSERT INTO miban_settlement_events")) {
          if (state.events.some(e => e.event_key === p[0])) throw new Error("duplicate event");
          state.events.push({ id: state.events.length + 1, event_key: p[0], ledger_id: p[1], supplier_id: p[2], actor_id: p[3], action: p[4], input_hash: p[5], before_json: p[6], after_json: p[7], response_json: p[8], evidence_reference: p[9], note: p[10], created_at: p[11] });
          return [{ affectedRows: 1 }, []];
        }
        throw new Error("Unknown test SQL: " + sql);
      },
    };
    return Promise.resolve(c);
  }
  const svc = createMibanSettlementService({ connection: factory, ensureInfrastructure: async () => {}, now: () => NOW });
  async function physical<T>(work: (db: SettlementConnection) => Promise<T>): Promise<T> {
    const db = await factory(); await db.beginTransaction();
    try { const result = await work(db); await db.commit(); return result; } catch (e) { await db.rollback(); throw e; } finally { db.release?.(); }
  }
  const snap = () => physical(db => snapshotMibanSettlementInTransaction(db, 100, 50));
  const sync = (key?: string, actorId = 99) => physical(db => syncMibanSettlementInTransaction(db, 100, actorId, key));
  const register = (extra: Record<string, unknown> = {}) => svc.adminRegisterExternalPayment(ADMIN, { id: 1, expectedVersion: state.ledgers[0]?.version ?? 1, requestId: UUID1, evidenceReference: "external-test-proof", note: "管理员登记，未经渠道到账验证", paidAt: "2026-11-28T09:30:00Z", assets: [{ assetCode: "CNY", amount: "98" }], ...extra } as any);
  return { get state() { return state; }, trace, factory, svc, snap, sync, register, physical, missing: (v: string) => { missingTable = v; }, fail: (v: string) => { fail = v; }, commitFail: () => { commitFail = true; } };
}
let f: ReturnType<typeof fixture>;
beforeEach(() => { vi.restoreAllMocks(); vi.spyOn(Date, "now").mockReturnValue(NOW); process.env.NETWORK_FAIL_CLOSED = "1"; f = fixture(); });
function refundAll() { for (const p of f.state.payments) Object.assign(p, { refunded: 1, refund_entry_id: "9007199254741001", refunded_at: "2026-11-28 09:40:00" }); f.state.orders[0].status = "cancelled"; }
function caseRow(status = "pending", refund_status = "pending") { return { id: 1, order_id: 100, user_id: 50, order_no: "A100", status, refund_status, wallet_payments_json: null }; }
describe("settlement native money and immutable evidence", () => {
  it("captures legal seller, original payment and original/sale/discount without wallet writes", async () => {
    const dto = await f.snap(); expect(dto.assets[0]).toMatchObject({ received: "100", payable: "98", fee: "2", paymentEntryId: "9007199254740993" });
    expect(dto.seller.legalName).toBe("测试法定商家一"); expect([dto.originalCny, dto.saleCny, dto.discountCny]).toEqual(["120", "100", "20"]);
    expect(f.trace.some(s => /UPDATE users|balance_history|wallet_transactions|CREATE TABLE/.test(s))).toBe(false);
  });
  it("supports full 18-digit precision beyond Number exact range", async () => {
    f.state.payments[0].asset_code = "BTC"; f.state.payments[0].amount = "9007199254740993.123456789012345678";
    const dto = await f.snap(); const amount = settlementUnits(f.state.payments[0].amount), fee = amount * settlementUnits("0.02") / settlementUnits("1");
    expect(dto.assets[0].received).toBe(f.state.payments[0].amount); expect(dto.assets[0].payable).toBe(paymentUnitsText(amount - fee));
  });
  it("does not suppress a one-atto-unit native payment or manufacture CNY", async () => {
    Object.assign(f.state.payments[0], { asset_code: "BTC", amount: "0.000000000000000001", cny_value: "0.000000000000000001" });
    const dto = await f.snap(); expect(dto.assets[0].payable).toBe("0.000000000000000001"); expect(dto.assets[0].assetCode).toBe("BTC");
  });
  it("multiasset ledger never sums valuation into received CNY", async () => {
    f.state.payments.push({ ...f.state.payments[0], id: 2, asset_code: "USDT", amount: "3.00000001", payment_entry_id: "2", cny_value: "21" });
    const dto = await f.snap(); expect(dto.assets.map(a => [a.assetCode, a.received, a.payable])).toEqual([["CNY", "100", "98"], ["USDT", "3.00000001", "2.9400000098"]]);
    await expect(f.register({ assets: [{ assetCode: "CNY", amount: "118.58" }] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it.each(["-1", "1e2", "01", "1.0000000000000000001", "NaN", "0.0000000000000000001"])("rejects noncanonical/overprecision money %s", v => { expect(() => settlementUnits(v)).toThrow(); });
  it("rejects Number input at native money boundary", () => { expect(() => settlementUnits(1)).toThrow(); });
  it.each(["amount", "payment_entry_id", "refunded"])("corrupt %s freezes payment rather than guessing", async field => {
    f.state.payments[0][field] = field === "amount" ? "-10" : field === "refunded" ? 3 : null;
    const dto = await f.snap(); expect(dto.status).toBe("needs_review"); await expect(f.register()).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("missing payment records remain historical review, never wallet fallback", async () => { f.state.payments = []; const dto = await f.snap(); expect(dto.status).toBe("needs_review"); expect(dto.assets).toEqual([]); });
  it("unknown historical seller is not claimed from product/brand/series", async () => { f.state.sellers = []; f.state.scopes[0].source = "admin_history"; const dto = await f.snap(); expect(dto.supplierId).toBeNull(); expect(dto.status).toBe("needs_review"); });
  it("seller/scope mismatch cannot leak to merchant", async () => { await f.snap(); f.state.scopes[0].supplier_id = 2; await expect(f.svc.myDetail(MERCHANT, { supplierId: 1, id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("original payment mutation is detected, no recomputation as new revenue", async () => { await f.snap(); f.state.payments[0].amount = "200"; const dto = await f.svc.adminDetail(ADMIN, { id: 1 }); expect(dto.status).toBe("needs_review"); expect(dto.assets[0].payable).toBeNull(); });
  it("actual benefit usage snapshots are checked against order and user", async () => {
    const ingredients = JSON.parse(f.state.orders[0].ingredients); ingredients[0].benefitSnapshot.ruleId = "benefit-1"; f.state.orders[0].ingredients = JSON.stringify(ingredients);
    f.state.usages.push({ order_id: 100, user_id: 50, rule_id: "benefit-1", total_cents: "10000", snapshot_json: JSON.stringify({ rule: { id: "benefit-1" }, orders: [{ orderId: 100, totalCents: 10000 }] }) });
    expect((await f.snap()).status).toBe("pending_settlement");
    f.state.usages[0].user_id = 51; expect((await f.sync()).status).toBe("needs_review");
  });
  it("unexplained historical price/discount is not silently declared zero", async () => { f.state.orders[0].ingredients = "[{}]"; const dto = await f.snap(); expect(dto.status).toBe("needs_review"); expect(dto.originalCny).toBeNull(); expect(dto.discountCny).toBeNull(); });
  it("duplicate snapshot is idempotent and does not replace original rule", async () => { const first = await f.snap(); f.state.rules[0].rule_json = JSON.stringify({ ...rule, feeRate: "0.9" }); const next = await f.snap(); expect(next.assets).toEqual(first.assets); expect(f.state.ledgers).toHaveLength(1); expect(f.state.events).toHaveLength(1); });
});
describe("contract rule version and explicit settings", () => {
  it("no business defaults for rate/cycle/bearer", () => { expect(() => settlementRuleSchema.parse({})).toThrow(); });
  it.each(["-0.1", "1.01", "1e-2", "0.1234567890123456789"])("invalid fee rate %s rejected", v => { expect(() => settlementRuleSchema.parse({ ...rule, feeRate: v })).toThrow(); });
  it("zero fee requires explicit contract choice", async () => { f.state.rules[0].rule_json = JSON.stringify({ ...rule, feeRate: "0" }); expect((await f.snap()).assets[0].payable).toBe("100"); });
  it("absent rule is review not implicit free T+7 settlement", async () => { f.state.rules = []; expect((await f.snap()).status).toBe("needs_review"); });
  it("rule saved after order does not apply retroactively", async () => { f.state.rules[0].saved_at = NOW; expect((await f.snap()).status).toBe("needs_review"); });
  it("order cutoff prevents applying rule to already existing same-second order", async () => { f.state.rules[0].order_cutoff = 100; expect((await f.snap()).status).toBe("needs_review"); });
  it("missing historical ledger created by sync never adopts current saved rule", async () => { const dto = await f.sync(); expect(dto.status).toBe("needs_review"); expect(dto.rule).toBeNull(); });
  it("fee rule later save cannot change already captured fee", async () => { await f.snap(); await f.svc.adminSaveRule(ADMIN, { supplierId: 1, expectedVersion: 1, requestId: UUID2, rule: { ...rule, feeRate: "0.9" } }); expect((await f.sync()).assets[0].payable).toBe("98"); });
  it("save rule version UUID replay and audit evidence", async () => {
    const input = { supplierId: 1, expectedVersion: 1, requestId: UUID2, rule };
    const a = await f.svc.adminSaveRule(ADMIN, input), b = await f.svc.adminSaveRule(ADMIN, input); expect(b).toEqual(a); expect(f.state.rules).toHaveLength(2);
    expect(f.state.events[0].evidence_reference).toBe("contract-test-1");
    await expect(f.svc.adminSaveRule(ADMIN, { ...input, rule: { ...rule, feeRate: "0.03" } })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(f.svc.adminSaveRule(ADMIN, { ...input, requestId: UUID3 })).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("concurrent same UUID creates one rule and one event", async () => { const input = { supplierId: 1, expectedVersion: 1, requestId: UUID2, rule }; const [a, b] = await Promise.all([f.svc.adminSaveRule(ADMIN, input), f.svc.adminSaveRule(ADMIN, input)]); expect(a).toEqual(b); expect(f.state.rules).toHaveLength(2); expect(f.state.events).toHaveLength(1); });
  it("absent rule DTO is explicit version zero", async () => { f.state.rules = []; expect(await f.svc.adminGetRule(ADMIN, { supplierId: 1 })).toEqual({ supplierId: 1, version: 0, rule: null, savedAt: null }); });
  it("discount with none bearer freezes instead of claiming platform subsidy", async () => { f.state.rules[0].rule_json = JSON.stringify({ ...rule, discountBearer: "none" }); expect((await f.snap()).status).toBe("needs_review"); });
  it("trigger and delay are explicit; receipt evidence is required", async () => { f.state.rules[0].rule_json = JSON.stringify({ ...rule, settlementTrigger: "receipt_confirmed", delayDays: 1 }); const dto = await f.snap(); expect(dto.eligibleAt).toBeNull(); await expect(f.register()).rejects.toMatchObject({ code: "BAD_REQUEST" }); f.state.orders[0].status = "delivered"; f.state.orders[0].confirmedAt = "2026-11-28 09:00:00"; expect((await f.sync()).eligibleAt).toBe("2026-11-29T09:00:00.000Z"); await expect(f.register()).rejects.toMatchObject({ code: "BAD_REQUEST" }); });
  it("MySQL datetime parsed as UTC without local machine timezone", () => { expect(settlementUtcMillis("2026-11-28 09:00:00")).toBe(Date.parse("2026-11-28T09:00:00Z")); expect(() => settlementUtcMillis("2026-11-28T09:00:00")).toThrow(); });
});
describe("aftersale holds and external payment evidence", () => {
  it.each(["pending", "replied", "escalated", "unknown"])("active/corrupt new dispute %s holds payment", async s => { await f.snap(); f.state.cases.push(caseRow(s)); expect((await f.sync()).status).toBe("aftersale_hold"); await expect(f.register()).rejects.toMatchObject({ code: "BAD_REQUEST" }); });
  it.each(["pending", "approved", "completed", "unknown"])("legacy %s is not refund proof and holds", async status => { await f.snap(); f.state.legacy.push({ id: 1, order_id: 100, status }); expect((await f.sync()).status).toBe("aftersale_hold"); });
  it("rejected old/new dispute does not block when no other open case", async () => { await f.snap(); f.state.cases.push(caseRow("rejected", "rejected")); f.state.legacy.push({ id: 1, order_id: 100, status: "rejected" }); expect((await f.sync()).status).toBe("pending_settlement"); });
  it("cancelled without refund entry stays review not zero payable", async () => { await f.snap(); f.state.orders[0].status = "cancelled"; const dto = await f.sync(); expect(dto.status).toBe("needs_review"); expect(dto.assets[0].payable).toBeNull(); });
  it("refunded flag without entry is not proof", async () => { await f.snap(); f.state.payments[0].refunded = 1; f.state.cases.push(caseRow("refunded", "refunded")); expect((await f.sync()).status).toBe("aftersale_hold"); });
  it("full proven native refund zeros payable and is audited", async () => { await f.snap(); refundAll(); const dto = await f.sync("refund-proof"); expect(dto.status).toBe("refunded"); expect(dto.assets[0]).toMatchObject({ refunded: "100", fee: "0", payable: "0", refundEntryId: "9007199254741001" }); expect(f.state.events).toHaveLength(2); });
  it("external registration is evidence only and preserves explicit non-system label", async () => { await f.snap(); const dto = await f.register(); expect(dto.status).toBe("external_payment_recorded"); expect(dto.externalPayment?.label).toContain("非系统打款"); expect(dto.externalPayment?.label).toContain("未经渠道到账核验"); expect(f.trace.some(s => /UPDATE users|balance_history|wallet_transactions/.test(s))).toBe(false); });
  it("refund after external record retains proof and marks pending recovery, never automatic recovery", async () => { await f.snap(); await f.register(); refundAll(); const dto = await f.sync("post-payment-refund"); expect(dto.recoveryRequired).toBe(true); expect(dto.recoveryAssets).toEqual([{ assetCode: "CNY", amount: "98" }]); expect(dto.statusLabel).toContain("未自动扣回"); expect(dto.externalPayment?.evidenceReference).toBe("external-test-proof"); });
  it("partial multiasset refund marks only excess recorded native currency for recovery", async () => { f.state.payments.push({ ...f.state.payments[0], id: 2, asset_code: "BTC", amount: "1", payment_entry_id: "2" }); await f.snap(); await f.register({ assets: [{ assetCode: "CNY", amount: "98" }, { assetCode: "BTC", amount: "0.98" }] }); Object.assign(f.state.payments[1], { refunded: 1, refund_entry_id: "3", refunded_at: "2026-11-28 09:45:00" }); const dto = await f.sync(); expect(dto.recoveryAssets).toEqual([{ assetCode: "BTC", amount: "0.98" }]); });
  it("pending review flag cannot erase native refund recovery after external record", async () => { f.state.payments.push({ ...f.state.payments[0], id: 2, asset_code: "BTC", amount: "1", payment_entry_id: "2" }); await f.snap(); await f.register({ assets: [{ assetCode: "CNY", amount: "98" }, { assetCode: "BTC", amount: "0.98" }] }); await f.svc.adminReview(ADMIN, { id: 1, expectedVersion: 2, requestId: UUID2, action: "flag_review", evidenceReference: "review", note: "待复核" }); Object.assign(f.state.payments[1], { refunded: 1, refund_entry_id: "3", refunded_at: "2026-11-28 09:45:00" }); const dto = await f.sync(); expect(dto.status).toBe("needs_review"); expect(dto.assets[1].payable).toBeNull(); expect(dto.recoveryAssets).toEqual([{ assetCode: "BTC", amount: "0.98" }]); });
  it("concurrent same payment UUID records exactly one external evidence", async () => { await f.snap(); const [a, b] = await Promise.all([f.register({ expectedVersion: 1 }), f.register({ expectedVersion: 1 })]); expect(a).toEqual(b); expect(f.state.ledgers[0].version).toBe(2); expect(f.state.events.filter(e => e.action === "external_payment_recorded")).toHaveLength(1); });
  it("proven refund label with modified native amount never zeros untrusted revenue", async () => { await f.snap(); refundAll(); f.state.payments[0].amount = "1000"; const dto = await f.sync(); expect(dto.status).toBe("needs_review"); expect(dto.assets[0].payable).toBeNull(); });
  it.each(["97", "99", "0"])("partial/over/zero external amount %s rejected", async amount => { await f.snap(); await expect(f.register({ assets: [{ assetCode: "CNY", amount }] })).rejects.toThrow(); expect(f.state.ledgers[0].external_payment_json).toBeNull(); });
  it("external UUID retries preserve one record; conflict uses different content", async () => { await f.snap(); const input = { expectedVersion: 1 }; const a = await f.register(input), b = await f.register(input); expect(a).toEqual(b); expect(f.state.events).toHaveLength(2); await expect(f.register({ expectedVersion: 1, note: "异内容" })).rejects.toMatchObject({ code: "CONFLICT" }); });
  it("version stale or second registration is rejected", async () => { await f.snap(); await f.register(); await expect(f.register({ requestId: UUID2, expectedVersion: 1 })).rejects.toMatchObject({ code: "CONFLICT" }); await expect(f.register({ requestId: UUID2 })).rejects.toMatchObject({ code: "BAD_REQUEST" }); });
  it("missing evidence, future timestamp and repeated asset are rejected", async () => { await f.snap(); await expect(f.register({ evidenceReference: "" })).rejects.toThrow(); await expect(f.register({ paidAt: "2026-11-29T10:00:00Z" })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(() => settlementRegisterPaymentSchema.parse({ id: 1, expectedVersion: 1, requestId: UUID1, evidenceReference: "test", note: "test", paidAt: "2026-11-28T09:00:00Z", assets: [{ assetCode: "CNY", amount: "98" }, { assetCode: "CNY", amount: "98" }] })).toThrow(); });
  it("review flag and explicit evidence audit can clear only admin flag", async () => { await f.snap(); const r = await f.svc.adminReview(ADMIN, { id: 1, expectedVersion: 1, requestId: UUID2, action: "flag_review", evidenceReference: "review-test", note: "需要核对合同" }); expect(r.status).toBe("needs_review"); const cleared = await f.svc.adminReview(ADMIN, { id: 1, expectedVersion: 2, requestId: UUID3, action: "confirm_snapshot", evidenceReference: "confirm-test", note: "已复核原始合同" }); expect(cleared.status).toBe("pending_settlement"); expect(f.state.events[1].evidence_reference).toBe("review-test"); });
  it("confirmation never manufactures missing original seller/contract evidence", async () => { f.state.rules = []; await f.snap(); const dto = await f.svc.adminReview(ADMIN, { id: 1, expectedVersion: 1, requestId: UUID2, action: "confirm_snapshot", evidenceReference: "review-test", note: "复核" }); expect(dto.status).toBe("needs_review"); expect(dto.rule).toBeNull(); });
  it("serialized refund/payment race never registers money after refund; prior record requires recovery", async () => { await f.snap(); const results = await Promise.allSettled([f.register(), f.physical(async db => { refundAll(); return syncMibanSettlementInTransaction(db, 100, 99, "race-refund"); })]); expect(results[1].status).toBe("fulfilled"); const dto = await f.svc.adminDetail(ADMIN, { id: 1 }); expect(dto.status).toBe("refunded"); expect(dto.assets[0].payable).toBe("0"); if (results[0].status === "fulfilled") { expect(dto.recoveryRequired).toBe(true); expect(dto.externalPayment).not.toBeNull(); } else { expect(["CONFLICT", "BAD_REQUEST"]).toContain(results[0].reason.code); expect(dto.externalPayment).toBeNull(); expect(dto.recoveryRequired).toBe(false); } });
});
describe("current authorization, infrastructure and transaction boundaries", () => {
  it("merchant can only read own snapshot scope; no audit secrets", async () => { await f.snap(); const dto = await f.svc.myDetail(MERCHANT, { supplierId: 1, id: 1 }); expect(dto.readOnly).toBe(true); expect(dto.audits).toEqual([]); await expect(f.svc.myDetail(MERCHANT, { supplierId: 2, id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("revoked membership fails even same actor and same old detail request", async () => { await f.snap(); await f.svc.myDetail(MERCHANT, { supplierId: 1, id: 1 }); f.state.members[0].active = 0; await expect(f.svc.myDetail(MERCHANT, { supplierId: 1, id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); await expect(f.svc.myList(MERCHANT, { supplierId: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("inactive merchant cannot read", async () => { await f.snap(); f.state.suppliers[0].active = 0; await expect(f.svc.myList(MERCHANT, { supplierId: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("stale admin ctx cannot read/write after current role revoked; no DDL on forbidden preflight", async () => { await f.snap(); f.state.users[0].role = "parent"; await expect(f.svc.adminList(ADMIN)).rejects.toMatchObject({ code: "FORBIDDEN" }); await expect(f.register()).rejects.toMatchObject({ code: "FORBIDDEN" }); const ensure = vi.fn(async () => {}); const svc = createMibanSettlementService({ connection: f.factory, ensureInfrastructure: ensure }); await expect(svc.adminSaveRule(ADMIN, { supplierId: 1, expectedVersion: 1, requestId: UUID2, rule })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(ensure).not.toHaveBeenCalled(); });
  it("merchant cannot save/review/register", async () => { await f.snap(); await expect(f.svc.adminSaveRule(MERCHANT, { supplierId: 1, expectedVersion: 1, requestId: UUID2, rule })).rejects.toMatchObject({ code: "FORBIDDEN" }); await expect(f.svc.adminReview(MERCHANT, { id: 1, expectedVersion: 1, requestId: UUID2, action: "flag_review", evidenceReference: "test", note: "test" })).rejects.toMatchObject({ code: "FORBIDDEN" }); await expect(f.svc.adminRegisterExternalPayment(MERCHANT, { id: 1, expectedVersion: 1, requestId: UUID1, evidenceReference: "test", note: "test", paidAt: "2026-11-28T09:00:00Z", assets: [{ assetCode: "CNY", amount: "98" }] })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("router rejects impersonated identity before connector/auth DB", async () => { const r = createMibanSettlementRouter({ connection: f.factory, ensureInfrastructure: async () => {} }); const c = r.createCaller({ user: ADMIN, realUser: { id: 1 }, isViewingAs: true, isGuest: false, req: {}, res: {} } as any); await expect(c.adminList({ page: 1, pageSize: 20 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.trace).toEqual([]); });
  it("public actor zero is forbidden while internal system hook zero audited distinctly", async () => { await expect(f.svc.adminList({ id: 0, role: "super_admin" })).rejects.toMatchObject({ code: "FORBIDDEN" }); await f.snap(); await f.sync("system-receipt", 0); expect(f.state.events[1]).toMatchObject({ actor_id: 0, action: "system_sync" }); });
  it("query missing infrastructure rejects without DDL or fake empty", async () => { f.missing("miban_settlement_ledgers"); await expect(f.svc.adminList(ADMIN)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(f.trace.some(s => s.startsWith("CREATE TABLE"))).toBe(false); });
  it("hook missing dispute/payment infrastructure fails closed", async () => { f.missing("miban_aftersale_cases"); await expect(f.snap()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(f.state.ledgers).toEqual([]); });
  it.each(["miban_order_wallet_payments", "miban_order_sellers", "miban_supplier_order_scope", "miban_benefit_usages", "miban_settlement_rules"])("missing required %s never creates false empty evidence", async table => { f.missing(table); await expect(f.snap()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(f.state.ledgers).toEqual([]); });
  it("actual mutation transaction rechecks role revoked after successful preflight", async () => { await f.snap(); const svc = createMibanSettlementService({ connection: f.factory, now: () => NOW, ensureInfrastructure: async () => { f.state.users[0].role = "parent"; } }); await expect(svc.adminReview(ADMIN, { id: 1, expectedVersion: 1, requestId: UUID2, action: "flag_review", evidenceReference: "test", note: "test" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.state.ledgers[0].version).toBe(1); });
  it("old request UUID does not bypass current administrator revocation", async () => { await f.snap(); await f.register({ expectedVersion: 1 }); f.state.users[0].role = "parent"; await expect(f.register({ expectedVersion: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("supplier list cannot leak ledger after seller reassignment or a matching forged scope", async () => { await f.snap(); f.state.scopes[0].supplier_id = 2; f.state.sellers[0].supplier_id = 2; f.state.sellers[0].seller_json = JSON.stringify({ supplierId: 2, legalName: "测试法定商家二", profileVersion: 3, source: "order_snapshot", status: "verified" }); expect((await f.svc.myList(MERCHANT, { supplierId: 1 })).items).toEqual([]); await expect(f.svc.myDetail({ id: 20 }, { supplierId: 2, id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("explicit ensure is only DDL, not automatic hook creation", async () => { await ensureMibanSettlementInfrastructure(f.factory); expect(f.trace.filter(s => s.startsWith("CREATE TABLE"))).toHaveLength(3); f.trace.length = 0; await f.snap(); expect(f.trace.some(s => s.startsWith("CREATE TABLE"))).toBe(false); });
  it("injected connector never falls back to default network; null is unavailable", async () => { const isolated = createMibanSettlementService({ connection: async () => null }); await expect(isolated.adminList(ADMIN)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); await expect(ensureMibanSettlementInfrastructure()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); });
  it("same sync key replays; changed status same key conflicts", async () => { await f.snap(); const a = await f.sync("same-event"), b = await f.sync("same-event"); expect(a).toEqual(b); expect(f.state.events).toHaveLength(2); f.state.orders[0].status = "shipped"; await expect(f.sync("same-event")).rejects.toMatchObject({ code: "CONFLICT" }); });
  it("same sync key cannot swallow different actual refund evidence", async () => { await f.snap(); await f.sync("refund-sensitive"); refundAll(); await expect(f.sync("refund-sensitive")).rejects.toMatchObject({ code: "CONFLICT" }); });
  it("event insert failure rolls back external evidence and version", async () => { await f.snap(); f.fail("INSERT INTO miban_settlement_events"); await expect(f.register()).rejects.toThrow("injected SQL failure"); expect(f.state.ledgers[0].external_payment_json).toBeNull(); expect(f.state.ledgers[0].version).toBe(1); expect(f.state.events).toHaveLength(1); });
  it("commit failure exposes no success DTO and rolls back", async () => { await f.snap(); f.commitFail(); await expect(f.register()).rejects.toThrow("commit rejected"); expect(f.state.ledgers[0].external_payment_json).toBeNull(); });
  it("caller rollback removes hook ledger and audit", async () => { await expect(f.physical(async db => { await snapshotMibanSettlementInTransaction(db, 100, 50); throw new Error("business rollback"); })).rejects.toThrow("business rollback"); expect(f.state.ledgers).toEqual([]); expect(f.state.events).toEqual([]); });
  it("pagination/status filter derives live state and cannot show another supplier", async () => { await f.snap(); const dto = await f.svc.myList(MERCHANT, { supplierId: 1, status: "pending_settlement", page: 1, pageSize: 1 }); expect(dto.total).toBe(1); expect(dto.items).toHaveLength(1); f.state.cases.push(caseRow()); expect((await f.svc.myList(MERCHANT, { supplierId: 1, status: "pending_settlement" })).total).toBe(0); expect((await f.svc.adminList(ADMIN, { supplierId: 2 })).items).toEqual([]); });
  it("lock ordering role -> merchant -> order -> case -> ledger and hooks own no commit/DDL", async () => { await f.snap(); f.trace.length = 0; await f.svc.myDetail(MERCHANT, { supplierId: 1, id: 1 }); const t = f.trace; const user = t.findIndex(s => s.includes("FROM users")), supplier = t.findIndex(s => s.includes("FROM miban_suppliers")), order = t.findIndex(s => s.includes("FROM miban_orders WHERE")), caseIndex = t.findIndex(s => s.includes("FROM miban_aftersale_cases")), ledger = t.findIndex(s => s.includes("SELECT * FROM miban_settlement_ledgers")); expect(user).toBeLessThan(supplier); expect(supplier).toBeLessThan(order); expect(order).toBeLessThan(caseIndex); expect(caseIndex).toBeLessThan(ledger); });
  it("new migration has only three settlement tables, no wallet/seed/history SQL", () => { const sql = readFileSync(new URL("../drizzle/migrations/20261128_miban_settlement.sql", import.meta.url), "utf8"); expect((sql.match(/CREATE TABLE/g) ?? []).length).toBe(3); expect(sql).not.toMatch(/INSERT |UPDATE |DELETE |ALTER |wallet/i); });
});

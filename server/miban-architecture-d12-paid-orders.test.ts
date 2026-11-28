import { describe, expect, it, vi } from "vitest";
// No guard or core money/evidence function is mocked. Only network/database factories fail closed.
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getDbConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "d12-fiction-only" } }));
import { completeMibanD12PaidOrdersInTransaction, createMibanD12PaidOrderComposition } from "./miban-architecture-d12-paid-orders";
import { readMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";

function fixture() {
  const order = { id: "100", orderNo: "D12-FICTION-100", userId: 50, status: "pending", totalPrice: "9", createdAt: "2026-11-28T00:00:00Z", updatedAt: "2026-11-28T00:00:00Z", confirmedAt: null, order_created_at_ms: 1795824000000, order_updated_at_ms: 1795824000000, confirmed_at_ms: null, scheduledShipDate: null, ingredients: JSON.stringify([{ kind: "limited_product", productKey: "d12-fiction", skuId: "d12-fiction-sku", quantity: 3, lineTotalCny: "9", commissionEligible: false, benefitSnapshot: { storefront: "miban-limited", originalCny: 9, paidCny: 9, savedCny: 0, ruleId: null } }]) };
  const seller = { order_id: "100", supplier_id: 1, seller_json: JSON.stringify({ supplierId: 1, legalName: "D12虚构主体", entityType: "company", profileVersion: 1, source: "order_snapshot", status: "verified" }) };
  const scope = { order_id: "100", supplier_id: 1, source: "new_order" };
  const payment = { id: "1", order_id: "100", user_id: 50, asset_code: "ETH", amount: "0.000000000000000010", price_cny: "900000000000000000", price_usdt: "1", cny_value: "9", quoted_at: "2026-11-27T23:59:00Z", payment_entry_id: "9007199254741993", refunded: 0, refund_entry_id: null };
  const entry = { id: payment.payment_entry_id, user_id: 50, asset_code: "ETH", amount: "-0.000000000000000010", event_type: "miban_payment", request_id: "miban_payment_100_ETH", created_at: "2026-11-28T00:00:00Z" };
  const rule = { supplier_id: 1, version: 1, saved_at: 1795816800000, order_cutoff: 99, rule_json: JSON.stringify({ feeRate: "0", feeBase: "net_native_received", discountBearer: "supplier", discountTreatment: "included_in_sale_price_no_extra_payable", settlementTrigger: "payment_saved", delayDays: 0, contractReference: "d12-fiction-contract", note: "虚构测试不证明经营材料" }) };
  const state = { snapshots: [] as any[], ledgers: [] as any[], outbox: [] as any[], tasks: [] as any[], operations: [] as any[] };
  const trace: string[] = []; let fail = "";
  const rows = (value: unknown) => [JSON.parse(JSON.stringify(value)), []];
  const db = { async execute(sql: string, p: any[] = []) {
    trace.push(sql);
    if (sql.includes(fail) && fail) throw new Error("D12 simulated core SQL failure");
    if (sql.includes("FROM miban_order_financial_evidence")) return rows(state.snapshots);
    if (sql.startsWith("INSERT INTO miban_order_financial_evidence")) { state.snapshots.push({ order_id: p[0], source_hash: p[1], snapshot_json: p[2] }); return rows({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_orders")) return rows([order]);
    if (sql.includes("LEFT JOIN miban_order_sellers")) return rows([{ scopeSupplierId: 1, sellerSupplierId: 1, sellerOrderId: "100" }]);
    if (sql.includes("FROM miban_order_sellers")) return rows([seller]);
    if (sql.includes("FROM miban_supplier_order_scope")) return rows([scope]);
    if (sql.includes("FROM miban_order_wallet_payments")) return rows([payment]);
    if (sql.includes("FROM ai_wallet_asset_entries")) return rows([entry]);
    if (sql.includes("FROM miban_settlement_rules")) return rows([rule]);
    if (sql.includes("FROM miban_settlement_ledgers")) return rows(state.ledgers);
    if (sql.startsWith("INSERT INTO miban_settlement_ledgers")) { state.ledgers.push({ id: "1", order_id: "100", supplier_id: 1, version: 1, snapshot_json: p[2], state_json: p[3], created_at: p[4], updated_at: p[5], external_payment_json: null, review_flag_json: null }); return rows({ insertId: "1", affectedRows: 1 }); }
    if (sql.startsWith("UPDATE miban_settlement_ledgers")) { state.ledgers[0].state_json = p[0]; return rows({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_operation_outbox")) return rows(state.outbox);
    if (sql.startsWith("INSERT INTO miban_operation_outbox")) { state.outbox.push({ input_hash: p[4], payload_json: p[5] }); return rows({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_operation_tasks")) return rows(state.tasks);
    if (sql.startsWith("INSERT INTO miban_operation_tasks")) { state.tasks.push({ task_key: p[0], source_hash: p[7], status: "open" }); return rows({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_operation_state")) return rows(state.operations);
    if (sql.startsWith("INSERT INTO miban_operation_state")) { state.operations.push({ source_hash: p[1], revision: p[2] }); return rows({ affectedRows: 1 }); }
    if (sql.startsWith("SELECT") && /FROM miban_(aftersale|benefit|settlement_events|operation_refund)/.test(sql)) return rows([]);
    if (sql.startsWith("INSERT INTO miban_settlement_events")) return rows({ affectedRows: 1 });
    throw new Error("Unhandled D12 fixture SQL: " + sql);
  } };
  return { db, state, trace, payment, seller, setFail: (value: string) => { fail = value; } };
}
describe("D12 paid application uses real cores and original executor", () => {
  it("captures exact native financial proof, settlement and outbox in required order without DDL/connection/commit", async () => {
    const f = fixture();
    await completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "100", canonicalEvidence: true }], 50);
    const proof = await readMibanOrderFinancialEvidenceInTransaction(f.db, "100");
    expect(proof.verified).toBe(true);
    expect(proof.payments[0].paymentEntryId).toBe("9007199254741993");
    expect(proof.payments[0].amount).toBe("0.00000000000000001");
    expect(f.state.ledgers).toHaveLength(1); expect(f.state.outbox).toHaveLength(1);
    const evidence = f.trace.findIndex(sql => sql.startsWith("INSERT INTO miban_order_financial_evidence"));
    const ledger = f.trace.findIndex(sql => sql.startsWith("INSERT INTO miban_settlement_ledgers"));
    const outbox = f.trace.findIndex(sql => sql.startsWith("INSERT INTO miban_operation_outbox"));
    expect(evidence).toBeLessThan(ledger); expect(ledger).toBeLessThan(outbox);
    expect(f.trace.some(sql => /^(CREATE|ALTER|COMMIT|ROLLBACK|BEGIN)/.test(sql))).toBe(false);
  });
  it("real financial guard rejects wrong buyer and mismatching seller before settlement/outbox", async () => {
    const f = fixture();
    await expect(completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "100", canonicalEvidence: true }], 51)).rejects.toThrow("付款本人");
    expect(f.state.ledgers).toEqual([]); expect(f.state.outbox).toEqual([]);
    f.seller.supplier_id = 2;
    await expect(completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "100", canonicalEvidence: true }], 50)).rejects.toThrow("scope快照");
    expect(f.state.snapshots).toEqual([]);
  });
  it.each(["INSERT INTO miban_order_financial_evidence", "INSERT INTO miban_settlement_ledgers", "INSERT INTO miban_operation_outbox"])("%s failure rejects caller instead of returning paid or compensating", async failure => {
    const f = fixture(); f.setFail(failure);
    await expect(completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "100", canonicalEvidence: true }], 50)).rejects.toThrow("SQL failure");
    expect(f.trace.some(sql => /^(CREATE|ALTER|COMMIT|ROLLBACK|BEGIN)/.test(sql))).toBe(false);
  });
  it("explicit historical compatibility mode does not fabricate canonical evidence", async () => {
    const f = fixture();
    await completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "100", canonicalEvidence: false }], 50);
    expect(f.state.snapshots).toEqual([]);
    expect(JSON.parse(f.state.ledgers[0].state_json).status).toBe("needs_review");
  });
  it("validates all IDs before any core write and does not round large string entry IDs", async () => {
    const f = fixture();
    await expect(completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "100", canonicalEvidence: true }, { orderId: "100", canonicalEvidence: true }], 50)).rejects.toThrow("duplicate");
    expect(f.trace).toEqual([]);
    await expect(completeMibanD12PaidOrdersInTransaction(f.db, [{ orderId: "9007199254740993", canonicalEvidence: true }], 50)).rejects.toThrow("invalid");
    expect(f.trace).toEqual([]);
  });
  it("bounded composition migrates sequencing, not money logic, and passes the identical executor", async () => {
    const trace: string[] = []; const executor = fixture().db;
    const composition = createMibanD12PaidOrderComposition({
      capture: async (db, id, actor) => { expect(db).toBe(executor); expect(actor).toBe(50); trace.push(`capture:${id}`); return { verified: false } as never; },
      paid: async (db, id, actor) => { expect(db).toBe(executor); expect(actor).toBe(50); trace.push(`paid:${id}`); },
    });
    await composition(executor, [{ orderId: "100", canonicalEvidence: true }, { orderId: "101", canonicalEvidence: false }], 50);
    expect(trace).toEqual(["capture:100", "paid:100", "paid:101"]);
  });
});

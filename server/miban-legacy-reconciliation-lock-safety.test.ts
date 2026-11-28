import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "FICTION-C-lock-only" } }));
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getDbConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createMibanLegacyReconciliationService, type LegacyConnectionFactory } from "./miban-legacy-reconciliation";
import { legacyFixture, LEGACY_TEST_NOW, LEGACY_TEST_PAID, LEGACY_TEST_ENTRY } from "./miban-legacy-reconciliation.fixture";
import { legacyUnits } from "../shared/miban-legacy-reconciliation";
const A = { id: 99, role: "super_admin" };
const U1 = "11111111-1111-4111-8111-111111111111", U2 = "22222222-2222-4222-8222-222222222222", U3 = "33333333-3333-4333-8333-333333333333";
const payment = { kind: "payment" as const, assetCode: "CNY", amount: "5.000000000000000001", paidAt: LEGACY_TEST_PAID, sourceKind: "af_manual_balances" as const, sourceEntryId: LEGACY_TEST_ENTRY, internalReference: "FICTION-C-LOCK", note: "隔离锁路径测试，不是真实数据库并发证明" };
const register = (d: any, requestId = U1) => ({ orderId: d.orderId, expectedVersion: d.version, sourceHash: d.sourceHash, requestId, evidence: payment });
const review = (d: any, requestId = U2) => ({ orderId: d.orderId, expectedVersion: d.version, sourceHash: d.sourceHash, requestId, evidenceId: d.evidence[0].id, decision: "approved", note: "隔离审核" });
function intercepted(f: ReturnType<typeof legacyFixture>, intercept: (sql: string, p: any[]) => any): LegacyConnectionFactory {
  return async () => {
    const db = await f.factory(); const execute = db.execute.bind(db);
    db.execute = async (sql, p = []) => { const result = intercept(sql, p); return result === undefined ? execute(sql, p) : result; };
    return db;
  };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(LEGACY_TEST_NOW); });
afterEach(() => { vi.useRealTimers(); });
describe("C lock safety: fixture SQL shape / fault injection, not real InnoDB races", () => {
  it("new UUID and empty sidecars do not gap-lock before actual source; order/scope/source/claims locks remain", async () => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    const d = await s.adminDetail(A, { orderId: "100" }); f.trace.length = 0;
    const saved = await s.adminRegisterEvidence(A, register(d));
    const trace = f.trace;
    const order = trace.findIndex(sql => sql.includes("FROM miban_orders WHERE") && sql.endsWith("FOR UPDATE"));
    const replay = trace.findIndex(sql => sql.includes("audits WHERE request_id=?"));
    const source = trace.findIndex(sql => sql.includes("FROM af_manual_balances WHERE") && sql.endsWith("FOR UPDATE"));
    expect(order).toBeGreaterThan(-1); expect(replay).toBeGreaterThan(order); expect(source).toBeGreaterThan(replay);
    expect(trace[replay]).not.toMatch(/FOR (UPDATE|SHARE)/);
    expect(trace.filter(sql => /FROM miban_legacy_reconciliation_(cases|evidence)/.test(sql)).every(sql => !/FOR (UPDATE|SHARE)/.test(sql))).toBe(true);
    expect(trace.some(sql => sql.includes("FROM miban_supplier_order_scope") && sql.endsWith("FOR SHARE"))).toBe(true);
    trace.length = 0; await s.adminReviewEvidence(A, review(saved));
    const sourceReview = trace.findIndex(sql => sql.includes("FROM af_manual_balances WHERE") && sql.endsWith("FOR UPDATE"));
    const claims = trace.findIndex(sql => sql.includes("claims WHERE source_kind=?") && sql.endsWith("FOR UPDATE"));
    expect(sourceReview).toBeGreaterThan(-1); expect(claims).toBeGreaterThan(sourceReview);
    expect(f.state.claims).toHaveLength(1); expect(legacyUnits(f.state.claims[0].amount)).toBe(legacyUnits(payment.amount));
  });
  it("same-order immutable replay survives order serialization and stale expectedVersion", async () => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    const input = register(await s.adminDetail(A, { orderId: "100" }));
    const saved = await s.adminRegisterEvidence(A, input);
    expect(await s.adminRegisterEvidence(A, input)).toEqual(saved);
    expect(f.state.audits).toHaveLength(1); expect(f.state.cases[0].version).toBe(1);
  });
  it("hidden cross-order committed UUID at replay still loses at unique INSERT and rolls back registration", async () => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    await s.adminRegisterEvidence(A, register(await s.adminDetail(A, { orderId: "100" })));
    const d = await s.adminDetail(A, { orderId: "101" }); const before = JSON.stringify(f.state);
    const hidden = createMibanLegacyReconciliationService(intercepted(f, sql => sql.includes("audits WHERE request_id=?") ? [[], []] : undefined));
    await expect(hidden.adminRegisterEvidence(A, { ...register(d), evidence: { ...payment, amount: "4.999999999999999999" } })).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("已回滚") });
    expect(JSON.stringify(f.state)).toBe(before); expect(f.trace.slice(-2)).toEqual(["ROLLBACK", "RELEASE"]);
    // Deliberate stale-replay injection, NOT a concurrent/MySQL lock simulation.
  });
  it.each([{ code: "ER_DUP_ENTRY", errno: 1062 }, { errno: 1062 }, { cause: { code: "ER_DUP_ENTRY", errno: 1062 } }])("late audit duplicate %j rolls back claim/evidence/CAS with no retry", async shape => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    const saved = await s.adminRegisterEvidence(A, register(await s.adminDetail(A, { orderId: "100" })));
    const before = JSON.stringify(f.state); let attempts = 0;
    const faulty = createMibanLegacyReconciliationService(intercepted(f, sql => {
      if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_audits")) { attempts++; throw Object.assign(new Error("FICTION duplicate audit"), shape); }
    }));
    await expect(faulty.adminReviewEvidence(A, review(saved))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(attempts).toBe(1); expect(JSON.stringify(f.state)).toBe(before); expect(f.state.claims).toHaveLength(0);
    expect(f.trace.slice(-2)).toEqual(["ROLLBACK", "RELEASE"]);
  });
  it("numeric current claim order_id rejects duplicate allocation as CONFLICT before capacity BAD_REQUEST", async () => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    const saved = await s.adminRegisterEvidence(A, register(await s.adminDetail(A, { orderId: "100" })));
    f.state.claims.push({ source_kind: "af_manual_balances", source_entry_id: LEGACY_TEST_ENTRY, asset_code: "CNY", order_id: 100, evidence_id: U3, amount: "10" });
    const before = JSON.stringify(f.state);
    await expect(s.adminReviewEvidence(A, review(saved))).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("份额已经核对") });
    expect(JSON.stringify(f.state)).toBe(before);
  });
  it("1062 outside audit INSERT is propagated, not globally swallowed or retried", async () => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    const d = await s.adminDetail(A, { orderId: "100" }); const error = Object.assign(new Error("FICTION evidence duplicate"), { code: "ER_DUP_ENTRY", errno: 1062 }); let attempts = 0;
    const faulty = createMibanLegacyReconciliationService(intercepted(f, sql => { if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_evidence")) { attempts++; throw error; } }));
    await expect(faulty.adminRegisterEvidence(A, register(d))).rejects.toBe(error);
    expect(attempts).toBe(1); expect(f.state.evidence).toHaveLength(0); expect(f.state.audits).toHaveLength(0);
  });
  it("audit 1213 remains original error and rollback uncertainty still overrides UUID conflict", async () => {
    const f = legacyFixture(), s = createMibanLegacyReconciliationService(f.factory);
    const d = await s.adminDetail(A, { orderId: "100" }); const deadlock = Object.assign(new Error("FICTION deadlock"), { code: "ER_LOCK_DEADLOCK", errno: 1213 });
    const faulty = createMibanLegacyReconciliationService(intercepted(f, sql => { if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_audits")) throw deadlock; }));
    await expect(faulty.adminRegisterEvidence(A, register(d))).rejects.toBe(deadlock);
    expect(f.state.evidence).toHaveLength(0);
    f.rollbackFail();
    const duplicate = createMibanLegacyReconciliationService(intercepted(f, sql => { if (sql.startsWith("INSERT INTO miban_legacy_reconciliation_audits")) throw Object.assign(new Error("FICTION duplicate"), { errno: 1062 }); }));
    await expect(duplicate.adminRegisterEvidence(A, register(d))).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("回滚结果不确定") });
  });
});

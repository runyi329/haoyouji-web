import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
// Only connector plumbing is isolated: real execution identity and D02 authorization are never mocked.
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
import { assertD02FundingPolicyInTransaction } from "./miban-architecture-d02-policy";
import { authorizeD02FundingFeedbackInTransaction, assertD02CommandIntegration } from "./miban-architecture-d02-feedback";
import { d02FundingPolicySchema, d02FundingPolicyReviewReasons, d02FundingPolicyLabel, D02_BENEFIT_FUNDING_NOTICE } from "../shared/miban-architecture-d02-policy";
import { d02FundingFeedbackSchema, d02FeedbackReply, type D02FundingFeedback } from "../shared/miban-architecture-d02-feedback";
import type { D05Problem } from "../shared/miban-architecture-d05-problems";
const now = 1795856400000;
const policy = { contractType: "net_received_no_topup" as const, contractCheckedAtMs: now - 1000, signedEvidenceReference: "signed-contract-evidence", supplierAcceptanceEvidenceReference: "supplier-accepted-version", supplierResponsibleId: "10", platformSupervisorId: "99", responsibilityEvidenceReference: "responsibility-evidence", freightResponsibility: "pending_review" as const, commissionDifferenceResponsibility: "supplier" as const, recoveryResponsibility: "supplier" as const, buyerFeedbackHours: 24 };
const feedback: D02FundingFeedback = { problemId: "00000000-0000-4000-8000-000000000001", requestId: "00000000-0000-4000-8000-000000000002", expectedVersion: 1, kind: "restricted_commission_refund", supplierId: "1", supplierResponsibleId: "10", platformSupervisorId: "99", nextFeedbackAtMs: now + 1000, responsibility: "pending_review", policyReference: "contract-v1", evidenceReference: "commission-unconfirmed", buyerFeedback: "佣金证据待核对，资金未执行；平台已指定责任并会反馈。" };
const problem: D05Problem = { id: feedback.problemId, buyerId: 50, scope: "order", orderId: "100", orderNo: "A100", subject: null, description: "退款受限", route: "platform", status: "open", version: 1, intakeVersion: "d05-nonfinancial-intake-v1", reply: null, policyReference: null, timelinessReason: null, createdAtMs: now - 1000, updatedAtMs: now - 1000 };
function fixture() {
  const state = { role: "super_admin", memberActive: 1, supplierActive: 1, supplierId: "1", memberSupplier: "1", orderBuyer: 50, trusted: true, fail: "" };
  const trace: { sql: string; params: unknown[] }[] = [];
  const db = { async execute(sql: string, params: any[] = []) {
    trace.push({ sql, params }); if (state.fail && sql.includes(state.fail)) throw new Error("injected SQL failure");
    const out = (r: any[]) => [r, []];
    if (sql.includes("FROM users")) return out([{ id: Number(params[0]), role: String(params[0]) === "99" ? state.role : "parent" }]);
    if (sql.includes("FROM miban_suppliers")) return out([{ id: state.supplierId, active: state.supplierActive }]);
    if (sql.includes("FROM miban_supplier_members")) return out([{ supplier_id: state.memberSupplier, user_id: "10", active: state.memberActive }]);
    if (sql.includes("FROM miban_orders")) return out([{ id: "100", userId: state.orderBuyer, orderNo: "A100" }]);
    if (sql.includes("FROM miban_order_sellers")) return out(state.trusted ? [{ supplier_id: "1", seller_json: { supplierId: "1", source: "order_snapshot", status: "verified", legalName: "虚构合同测试商家" } }] : []);
    if (sql.includes("FROM miban_supplier_order_scope")) return out(state.trusted ? [{ supplier_id: "1", source: "new_order" }] : []);
    throw new Error("Unexpected SQL " + sql);
  } };
  return { db, state, trace };
}
describe("D02 funding policy safety", () => {
  it("requires nonempty actual contract/acceptance/responsibility references and separate responsible persons", () => {
    expect(d02FundingPolicySchema.parse(policy)).toEqual(policy);
    for (const key of ["signedEvidenceReference", "supplierAcceptanceEvidenceReference", "responsibilityEvidenceReference"]) expect(d02FundingPolicySchema.safeParse({ ...policy, [key]: "" }).success).toBe(false);
    expect(d02FundingPolicySchema.safeParse({ ...policy, supplierResponsibleId: "99" }).success).toBe(false);
    expect(d02FundingPolicySchema.safeParse({ ...policy, supplierResponsibleId: 10 }).success).toBe(false);
  });
  it("distinguishes net received from unapproved subsidy and absent policy, never implies platform topup", () => {
    expect(d02FundingPolicyReviewReasons({ fundingPolicy: policy, discountBearer: "supplier" })).toEqual([]);
    expect(d02FundingPolicyReviewReasons({ fundingPolicy: { ...policy, contractType: "extra_subsidy_pending_review" } })[0]).toContain("不自动补钱");
    expect(d02FundingPolicyReviewReasons({ fundingPolicy: policy, discountBearer: "shared" })).toEqual(["共同承担比例未核定，不能按枚举推定补贴分配"]);
    expect(d02FundingPolicyReviewReasons(null)).toHaveLength(1);
    expect(d02FundingPolicyLabel({ fundingPolicy: policy })).toContain("不另补差额");
    expect(d02FundingPolicyLabel({})).toContain("未证明平台补差");
    expect(D02_BENEFIT_FUNDING_NOTICE).not.toContain("默认平台承担");
  });
  it("checks real current member and supervisor using only the given executor with locks", async () => {
    const f = fixture(); expect(await assertD02FundingPolicyInTransaction(f.db, 1, policy, now)).toEqual(policy);
    expect(f.trace.map(t => t.sql).join("\n")).toContain("FOR UPDATE");
    expect(f.trace.filter(t => t.sql.includes("FROM users"))).toHaveLength(2);
    expect(f.trace.every(t => !/INSERT|UPDATE\s+\w|CREATE|wallet/i.test(t.sql))).toBe(true);
  });
  it.each(["memberActive", "supplierActive"] as const)("rejects current revoked %s", async key => { const f = fixture(); f.state[key] = 0; await expect(assertD02FundingPolicyInTransaction(f.db, 1, policy, now)).rejects.toMatchObject({ code: "FORBIDDEN" }); });
  it("rejects wrong member scope, stale supervisor role and future checked time", async () => {
    const f = fixture(); f.state.memberSupplier = "2"; await expect(assertD02FundingPolicyInTransaction(f.db, 1, policy, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.state.memberSupplier = "1"; f.state.role = "parent"; await expect(assertD02FundingPolicyInTransaction(f.db, 1, policy, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertD02FundingPolicyInTransaction(f.db, 1, { ...policy, contractCheckedAtMs: now + 1 }, now)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("fails closed on SQL errors, not an empty responsibility list", async () => { const f = fixture(); f.state.fail = "miban_supplier_members"; await expect(assertD02FundingPolicyInTransaction(f.db, 1, policy, now)).rejects.toThrow("injected SQL failure"); });
  it("preserves actual identity guard against view-as", () => { expect(() => assertMibanExecutionIdentity({ user: { id: 99 }, realUser: { id: 10 } })).toThrow("不支持身份代入"); });
});
describe("D02 uses D05 funding problem feedback, never funds", () => {
  it("validates feedback IDs as strings and unknown seller as platform-only", () => {
    expect(d02FundingFeedbackSchema.safeParse(feedback).success).toBe(true);
    expect(d02FundingFeedbackSchema.safeParse({ ...feedback, supplierId: 1 }).success).toBe(false);
    expect(d02FundingFeedbackSchema.safeParse({ ...feedback, supplierId: null }).success).toBe(false);
    expect(d02FundingFeedbackSchema.safeParse({ ...feedback, supplierId: null, supplierResponsibleId: null, responsibility: "supplier" }).success).toBe(false);
  });
  it("persists complete manual responsibility and truthful buyer feedback through D05 reply payload", () => {
    const reply = d02FeedbackReply(feedback); expect(reply).toContain(feedback.buyerFeedback); expect(reply).toContain("下一反馈epoch毫秒：" + feedback.nextFeedbackAtMs);
    expect(reply).toContain("商家资金负责人：10；平台督办人：99"); expect(reply.length).toBeLessThanOrEqual(2000); expect(reply).toContain("不是到账、退款终局或自动支付授权");
  });
  it("authorizes current platform self, order ownership and actual immutable seller under same executor", async () => { const f = fixture(); await authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, feedback, now); expect(f.trace.some(t => t.sql.includes("miban_order_sellers") && t.sql.includes("FOR SHARE"))).toBe(true); });
  it("rejects arbitrary supplier assignment and buyer mismatch", async () => {
    const f = fixture(); await expect(authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, { ...feedback, supplierId: "2" }, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.state.orderBuyer = 51; await expect(authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, feedback, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("accepts unknown seller only for platform responsibility review, without merchant access", async () => { const f = fixture(); f.state.trusted = false; await authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, { ...feedback, supplierId: null, supplierResponsibleId: null }, now); expect(f.trace.some(t => t.sql.includes("miban_supplier_members"))).toBe(false); });
  it("rechecks member revocation and current supervisor even for original UUID", async () => {
    const f = fixture(); await authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, feedback, now); f.state.memberActive = 0;
    await expect(authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, feedback, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.state.memberActive = 1; f.state.role = "parent";
    await expect(authorizeD02FundingFeedbackInTransaction(f.db, { id: 99 }, problem, feedback, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("rejects missing callback integration capability without connector or guard mocks", () => {
    expect(() => assertD02CommandIntegration({})).toThrow("尚未接线");
    expect(() => assertD02CommandIntegration({ d02BeforeCommandSupported: false })).toThrow("尚未接线");
    expect(() => assertD02CommandIntegration({ d02BeforeCommandSupported: true })).not.toThrow();
  });
  it("new modules declare no tables and no wallet operations", () => {
    for (const file of ["miban-architecture-d02-policy.ts", "miban-architecture-d02-feedback.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8"); expect(source).not.toMatch(/CREATE TABLE|INSERT INTO|UPDATE miban|refundMiban|debitWallet|creditWallet/);
    }
  });
});

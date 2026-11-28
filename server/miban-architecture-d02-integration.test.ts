import { describe, expect, it, vi } from "vitest";
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("NETWORK_FAIL_CLOSED"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createMibanD02FundingFeedbackService } from "./miban-architecture-d02-feedback";
import type { D05Connection } from "./miban-architecture-d05-problems";
import type { D02FundingFeedback } from "../shared/miban-architecture-d02-feedback";
const now = 1795856400000;
const input: D02FundingFeedback = { problemId: "00000000-0000-4000-8000-000000000001", requestId: "00000000-0000-4000-8000-000000000002", expectedVersion: 1, kind: "restricted_commission_refund", supplierId: "1", supplierResponsibleId: "10", platformSupervisorId: "99", nextFeedbackAtMs: now + 86400000, responsibility: "pending_review", policyReference: "actual-contract-v1", evidenceReference: "commission-evidence-ref", buyerFeedback: "佣金来源待核对，未执行资金，指定责任人会继续反馈。" };
function fixture() {
  let record: any = { id: input.problemId, buyer_id: 50, scope: "order", order_id: "100", order_no: "A100", subject: null, description: "退款资金受限", route: "platform", status: "open", version: 1, intake_version: "d05-nonfinancial-intake-v1", reply: null, policy_reference: null, timeliness_reason: null, created_at_ms: now - 1000, updated_at_ms: now - 1000 };
  let events: any[] = [], backup: any;
  const current = { role: "super_admin", memberActive: 1, failEvent: false };
  const trace: string[] = [];
  const clone = (v: any) => JSON.parse(JSON.stringify(v));
  const factory = async (): Promise<D05Connection> => ({
    async beginTransaction() { trace.push("BEGIN"); backup = clone({ record, events }); },
    async rollback() { trace.push("ROLLBACK"); record = backup.record; events = backup.events; },
    async commit() { trace.push("COMMIT"); }, release() { trace.push("RELEASE"); },
    async execute(sql, p = []) {
      trace.push(sql); const r = (values: any[]) => [clone(values), []];
      if (sql.includes("FROM users")) return r([{ id: Number(p[0]), role: String(p[0]) === "99" ? current.role : "parent" }]);
      if (sql.includes("FROM miban_orders")) return r([{ id: "100", userId: 50, orderNo: "A100", status: "shipped" }]);
      if (sql.includes("FROM miban_order_sellers")) return r([{ supplier_id: "1", seller_json: { supplierId: "1", source: "order_snapshot", status: "verified", legalName: "虚构测试商家" } }]);
      if (sql.includes("FROM miban_supplier_order_scope")) return r([{ supplier_id: "1", source: "new_order" }]);
      if (sql.includes("FROM miban_suppliers")) return r([{ id: "1", active: 1 }]);
      if (sql.includes("FROM miban_supplier_members")) return r([{ supplier_id: "1", user_id: "10", active: current.memberActive }]);
      if (sql.includes("FROM miban_d05_problems")) return r([record]);
      if (sql.includes("FROM miban_d05_problem_events")) return r(events.filter(e => e.actor_id === p[0] && e.request_id === p[1]));
      if (sql.startsWith("UPDATE miban_d05_problems")) { if (record.version !== p[6]) return [{ affectedRows: 0 }, []]; Object.assign(record, { status: p[0], reply: p[1], policy_reference: p[2], timeliness_reason: p[3], version: record.version + 1, updated_at_ms: p[4] }); return [{ affectedRows: 1 }, []]; }
      if (sql.startsWith("INSERT INTO miban_d05_problem_events")) { if (current.failEvent) throw new Error("event persistence failed"); events.push({ actor_id: p[0], request_id: p[1], problem_id: p[2], action: p[3], input_hash: p[4], before_json: p[5], after_json: p[6], response_json: p[7], created_at_ms: p[8] }); return [{ affectedRows: 1 }, []]; }
      throw new Error("Unexpected SQL: " + sql);
    },
  });
  let prepareCount = 0;
  const service = createMibanD02FundingFeedbackService({ connection: factory, now: () => now, prepare: async () => { expect(trace.slice(-1)).toEqual(["RELEASE"]); prepareCount++; } });
  return { service, current, trace, record: () => record, events: () => events, prepareCount: () => prepareCount };
}
/** Intentionally executed only AFTER D02-integration.patch is applied by the integrator.
 * Tests the real D05 transaction, evidence history and callback, no mocks of any new guard. */
describe("D02 integrated D05 responsibility feedback lifecycle", () => {
  it("persists real problem reply/event once and returns original receipt for same UUID", async () => {
    const f = fixture(); const a = await f.service.record({ id: 99 }, input); const b = await f.service.record({ id: 99 }, input);
    expect(a).toEqual(b); expect(a.version).toBe(2); expect(a.reply).toContain(input.buyerFeedback);
    expect(f.events()).toHaveLength(1); expect(f.record().reply).toContain("商家资金负责人：10；平台督办人：99");
    expect(f.prepareCount()).toBe(2); expect(f.trace.some(s => /wallet|commission_entries|miban_settlement_ledgers/i.test(s))).toBe(false);
  });
  it("reauthorizes current member and current actor before UUID receipt replay", async () => {
    const f = fixture(); await f.service.record({ id: 99 }, input); f.current.memberActive = 0;
    await expect(f.service.record({ id: 99 }, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(f.events()).toHaveLength(1); f.current.memberActive = 1; f.current.role = "parent";
    await expect(f.service.record({ id: 99 }, input)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(f.events()).toHaveLength(1);
  });
  it("same UUID different evidence is conflict, late audit failure rolls back problem reply", async () => {
    const f = fixture(); await f.service.record({ id: 99 }, input);
    await expect(f.service.record({ id: 99 }, { ...input, evidenceReference: "other-proof" })).rejects.toMatchObject({ code: "CONFLICT" }); expect(f.events()).toHaveLength(1);
    const fresh = fixture(); fresh.current.failEvent = true;
    await expect(fresh.service.record({ id: 99 }, input)).rejects.toThrow("event persistence failed"); expect(fresh.record().version).toBe(1); expect(fresh.record().reply).toBeNull(); expect(fresh.events()).toHaveLength(0);
  });
});

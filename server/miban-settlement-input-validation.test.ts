import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "phase2-input-isolation-only" } }));
vi.mock("./db", () => ({ getDbTransactionConnection: () => { throw new Error("DEFAULT NETWORK FORBIDDEN"); }, getDbConnection: () => { throw new Error("DEFAULT NETWORK FORBIDDEN"); }, getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {} }));
import { createMibanSettlementRouter } from "./miban-settlement";
import { settlementRuleSchema, settlementRegisterPaymentSchema } from "../shared/miban-settlement";
const uuid = "11111111-1111-4111-8111-111111111111";
const rule = { feeRate: "0.02", feeBase: "net_native_received", discountBearer: "supplier", discountTreatment: "included_in_sale_price_no_extra_payable", settlementTrigger: "payment_saved", delayDays: 0, contractReference: "隔离合同", note: "隔离测试，非默认业务规则" };
const payment = { id: 1, expectedVersion: 1, requestId: uuid, evidenceReference: "隔离证据", note: "不打款", paidAt: "2026-11-28T10:00:00Z", assets: [{ assetCode: "CNY", amount: "1" }] };
function caller() {
  const connection = vi.fn(async () => { throw new Error("INPUT MUST BE REJECTED BEFORE CONNECTOR"); });
  const ensure = vi.fn(async () => { throw new Error("INPUT MUST BE REJECTED BEFORE DDL"); });
  const route = createMibanSettlementRouter({ connection, ensureInfrastructure: ensure });
  return { api: route.createCaller({ user: { id: 99, role: "super_admin" }, isGuest: false, isViewingAs: false, req: {}, res: {} } as never), connection, ensure };
}
describe("应结输入格式拒绝不抛非Zod异常", () => {
  it.each(["", "abc", " ", ".5", "-0.1", "01", "1e2", "0.1234567890123456789", "1000000000000000000"])('费率 %j：共享schema false，实际router BAD_REQUEST，零连接', async value => {
    const parsed = settlementRuleSchema.safeParse({ ...rule, feeRate: value });
    expect(parsed.success).toBe(false); if (!parsed.success) expect(parsed.error).toBeInstanceOf(ZodError);
    const f = caller(); await expect(f.api.adminSaveRule({ supplierId: 1, expectedVersion: 0, requestId: uuid, rule: { ...rule, feeRate: value } } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(f.connection).not.toHaveBeenCalled(); expect(f.ensure).not.toHaveBeenCalled();
  });
  it.each(["", "abc", " ", "0", "-1", "01", "1.0000000000000000001"])('登记币量 %j：BAD_REQUEST而非500，不进入付款登记', async value => {
    const body = { ...payment, assets: [{ assetCode: "CNY", amount: value }] };
    const parsed = settlementRegisterPaymentSchema.safeParse(body); expect(parsed.success).toBe(false); if (!parsed.success) expect(parsed.error).toBeInstanceOf(ZodError);
    const f = caller(); await expect(f.api.adminRegisterExternalPayment(body)).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(f.connection).not.toHaveBeenCalled(); expect(f.ensure).not.toHaveBeenCalled();
  });
  it.each(["0", "0.000000000000000001", "1"])('合法费率 %s 保留精度且不放松上限', value => { const parsed=settlementRuleSchema.parse({...rule,feeRate:value});expect(parsed.feeRate).toBe(value);expect(settlementRuleSchema.safeParse({...rule,feeRate:"1.000000000000000001"}).success).toBe(false); });
  it("最小18位正币量保留，精确零仍拒绝", () => { expect(settlementRegisterPaymentSchema.parse({...payment,assets:[{assetCode:"BTC",amount:"0.000000000000000001"}]}).assets[0].amount).toBe("0.000000000000000001");expect(settlementRegisterPaymentSchema.safeParse({...payment,assets:[{assetCode:"BTC",amount:"0.000000000000000000"}]}).success).toBe(false); });
});

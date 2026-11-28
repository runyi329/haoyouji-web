import { describe, expect, it, vi } from "vitest";
import { aftersalePaymentText, aftersaleStatusText, canMutateAftersale, canOpenAftersale, canRequestUnshippedRefund, createAftersaleCommandGate, isAftersaleOpen, type MibanAftersaleView } from "./mibanAftersaleState";
const sample = (patch: Partial<MibanAftersaleView> = {}): MibanAftersaleView => ({ id: 1, orderId: 8, orderNo: "MB8", type: "refund", reason: "原因", status: "pending", adminReply: null, refundStatus: "pending", refundAmount: null, walletPayments: [], version: 1, supplierId: 2, createdAt: "2026-11-28T00:00:00Z", source: "case", readOnly: false, ...patch });
describe("E refund UI state — real service statuses only", () => {
  it.each(["pending", "confirmed", "packing"])("%s allows whole unshipped refund", status => { expect(canRequestUnshippedRefund(status)).toBe(true); expect(canOpenAftersale(status)).toBe(true); });
  it.each(["shipped", "delivered", "cancelled", "processing", "unknown"])("%s never offers a refund", status => { expect(canRequestUnshippedRefund(status)).toBe(false); expect(canOpenAftersale(status)).toBe(["shipped", "delivered"].includes(status)); });
  it.each(["pending", "replied", "escalated"])("D active %s allows versioned case commands", status => { expect(isAftersaleOpen(sample({ status }))).toBe(true); expect(canMutateAftersale(sample({ status }))).toBe(true); });
  it.each(["completed", "approved", "refunded", "rejected", "unknown"])("%s is not an actionable current case", status => expect(canMutateAftersale(sample({ status }))).toBe(false));
  it.each([{ version: 0 }, { version: NaN }, { version: 1.5 }, { source: "legacy" as const }, { readOnly: true }, { refundStatus: "refunded" as const }])("fails closed for invalid or readonly DTO %j", patch => expect(canMutateAftersale(sample(patch))).toBe(false));
  it("completed/refunded status or a nonzero amount alone never means money arrived", () => {
    for (const status of ["completed", "refunded", "approved"]) {
      const dto = sample({ status, refundAmount: 500 });
      expect(aftersaleStatusText(dto)).not.toContain("已退款到账"); expect(aftersalePaymentText(dto)).toBeNull();
    }
    expect(aftersaleStatusText(sample({ status: "completed", source: "legacy", refundStatus: "needs_review" }))).toContain("退款待核对");
  });
  it("only real refunded marker displays original multi-asset payment snapshot", () => {
    const dto = sample({ status: "refunded", refundStatus: "refunded", refundAmount: 2, walletPayments: [{ assetCode: "CNY", amount: "1", priceCny: "1", priceUsdt: "1", cnyValue: "1" }, { assetCode: "BTC", amount: "0.00000001", priceCny: "100000", priceUsdt: "10000", cnyValue: "0.001" }] });
    expect(aftersaleStatusText(dto)).toBe("已退款到账"); expect(aftersalePaymentText(dto)).toBe("¥1.00 + 0.00000001 BTC");
  });
  it("missing or malformed snapshots do not manufacture currency/amount", () => {
    expect(aftersalePaymentText(sample({ refundStatus: "refunded", refundAmount: 999 }))).toBeNull();
    expect(aftersalePaymentText(sample({ refundStatus: "refunded", walletPayments: [{ assetCode: "CNY", amount: "invalid" } as any] }))).toBeNull();
  });
});
describe("E synchronous command gate — injected fake executor, no SQL", () => {
  it("two simultaneous clicks execute only once even before a React pending render", async () => {
    const makeId = vi.fn(() => "uuid-1"); const gate = createAftersaleCommandGate(makeId);
    let finish!: (value: string) => void;
    const execute = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const first = gate.run("same", execute); expect(gate.pending).toBe(true);
    expect(await gate.run("same", execute)).toEqual({ skipped: true }); expect(execute).toHaveBeenCalledTimes(1);
    finish("done"); expect(await first).toEqual({ skipped: false, value: "done" }); expect(gate.pending).toBe(false); expect(makeId).toHaveBeenCalledTimes(1);
  });
  it("response-loss retry uses the same UUID; success clears it", async () => {
    let n = 0; const gate = createAftersaleCommandGate(() => `uuid-${++n}`);
    const failure = vi.fn(async (_id: string) => { throw new Error("rollback"); });
    await expect(gate.run("same payload", failure)).rejects.toThrow("rollback"); expect(gate.pending).toBe(false);
    const retry = vi.fn(async (_id: string) => true); await gate.run("same payload", retry); expect(retry).toHaveBeenCalledWith("uuid-1");
    await gate.run("same payload", retry); expect(retry).toHaveBeenLastCalledWith("uuid-2");
  });
  it("edited reason/version/supplier/actor changes the fingerprint and UUID", async () => {
    let n = 0; const gate = createAftersaleCommandGate(() => `uuid-${++n}`);
    const execute = vi.fn(async (_id: string) => { throw new Error("denied"); });
    await expect(gate.run("actor1:supplier2:v1:old", execute)).rejects.toThrow();
    await expect(gate.run("actor1:supplier2:v2:new", execute)).rejects.toThrow();
    expect(execute.mock.calls.map(call => call[0])).toEqual(["uuid-1", "uuid-2"]);
  });
  it("unsafe UUID failure releases guard and never calls executor", async () => {
    const gate = createAftersaleCommandGate(() => { throw new Error("HTTPS required"); }); const execute = vi.fn();
    await expect(gate.run("x", execute)).rejects.toThrow("HTTPS required"); expect(gate.pending).toBe(false); expect(execute).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from "vitest";
vi.mock("./miban-settlement", () => ({ ensureMibanSettlementInfrastructure: vi.fn(), snapshotMibanSettlementInTransaction: vi.fn(), syncMibanSettlementInTransaction: vi.fn() }));
vi.mock("./miban-operations", () => ({ ensureMibanOperationsInfrastructure: vi.fn(), recordMibanOperationEventInTransaction: vi.fn() }));
import { assertMibanOrderMayBeHardDeleted as assertMibanOrderMayBeHardDeletedWithAdditionalEvidence, createMibanPlatformPhase2Hooks } from "./miban-platform-phase2-hooks";
// This old fixture observes only the original payment/ledger boundary. The new
// default real sidecars are exercised separately, not globally mocked or skipped.
const assertMibanOrderMayBeHardDeleted: typeof assertMibanOrderMayBeHardDeletedWithAdditionalEvidence = (transaction, order) =>
  assertMibanOrderMayBeHardDeletedWithAdditionalEvidence(transaction, order, async () => {});

function fixture() {
  const transaction = { execute: vi.fn(async (_sql: string, _values?: unknown[]): Promise<[unknown[], unknown]> => [[], []]) };
  const dependencies = { ensureSettlement: vi.fn(async () => {}), ensureOperations: vi.fn(async () => {}), snapshotSettlement: vi.fn(async () => {}), syncSettlement: vi.fn(async () => {}), recordEvent: vi.fn(async () => {}) };
  return { transaction, dependencies, hooks: createMibanPlatformPhase2Hooks(dependencies) };
}
describe("phase2 parent physical transaction contract", () => {
  it("records ordinary rice orders without manufacturing a merchant payable", async () => {
    const f = fixture(); await f.hooks.created(f.transaction, 41, 9);
    expect(f.dependencies.snapshotSettlement).not.toHaveBeenCalled(); expect(f.dependencies.syncSettlement).not.toHaveBeenCalled();
    expect(f.dependencies.recordEvent).toHaveBeenCalledWith(f.transaction, { orderId: 41, actorId: 9, eventType: "order_created", eventKey: "order-created:41" });
    expect(f.dependencies.ensureSettlement).not.toHaveBeenCalled(); expect(f.dependencies.ensureOperations).not.toHaveBeenCalled();
  });
  it("passes the original connection to both immutable ledger snapshot and outbox", async () => {
    const f = fixture(); await f.hooks.paid(f.transaction, 41, 9);
    expect(f.dependencies.snapshotSettlement).toHaveBeenCalledWith(f.transaction, 41, 9);
    expect(f.dependencies.recordEvent).toHaveBeenCalledWith(f.transaction, { orderId: 41, actorId: 9, eventType: "order_created", eventKey: "order-paid:41" });
    expect(f.dependencies.snapshotSettlement.mock.invocationCallOrder[0]).toBeLessThan(f.dependencies.recordEvent.mock.invocationCallOrder[0]);
    expect(f.dependencies.ensureSettlement).not.toHaveBeenCalled(); expect(f.dependencies.ensureOperations).not.toHaveBeenCalled();
  });
  it("never writes an outbox when settlement creation fails", async () => {
    const f = fixture(); f.dependencies.snapshotSettlement.mockRejectedValueOnce(new Error("ledger unavailable"));
    await expect(f.hooks.paid(f.transaction, 41, 9)).rejects.toThrow("ledger unavailable"); expect(f.dependencies.recordEvent).not.toHaveBeenCalled();
  });
  it("propagates outbox failure so the caller rolls back rather than returns paid", async () => {
    const f = fixture(); f.dependencies.recordEvent.mockRejectedValueOnce(new Error("outbox unavailable"));
    const commit = vi.fn(), rollback = vi.fn(); let paid = false;
    try { await f.hooks.paid(f.transaction, 41, 9); commit(); paid = true; } catch { rollback(); }
    expect(commit).not.toHaveBeenCalled(); expect(rollback).toHaveBeenCalledOnce(); expect(paid).toBe(false);
  });
  it("syncs the same order and event key after real refunds", async () => {
    const f = fixture(); await f.hooks.changed(f.transaction, 41, 8, "aftersale:3:2", "refund_updated");
    expect(f.dependencies.syncSettlement).toHaveBeenCalledWith(f.transaction, 41, 8, "aftersale:3:2");
    expect(f.dependencies.recordEvent).toHaveBeenCalledWith(f.transaction, { orderId: 41, actorId: 8, eventKey: "aftersale:3:2", eventType: "refund_updated" });
  });
  it("records auto confirmation explicitly as system, not as the buyer", async () => {
    const f = fixture(); await f.hooks.changed(f.transaction, 41, 0, "auto-receipt:41");
    expect(f.dependencies.recordEvent).toHaveBeenCalledWith(f.transaction, { orderId: 41, actorId: 0, eventKey: "auto-receipt:41", eventType: "order_updated" });
  });
  it("prepares schema separately using the injected factory, never a production fallback", async () => {
    const f = fixture(); const factory = vi.fn(); await f.hooks.prepare(factory);
    expect(f.dependencies.ensureSettlement).toHaveBeenCalledWith(factory); expect(f.dependencies.ensureOperations).toHaveBeenCalledWith(factory);
    expect(f.dependencies.recordEvent).not.toHaveBeenCalled(); expect(f.transaction.execute).not.toHaveBeenCalled();
  });
});
describe("paid order evidence preservation", () => {
  it.each(["1", "0.000000000000000001", "-1"])("rejects legacy paid quantity %s without clearing history", async amount => {
    const f = fixture(); await expect(assertMibanOrderMayBeHardDeleted(f.transaction, { id: 41, walletDeductUsdt: amount })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(f.transaction.execute).not.toHaveBeenCalled();
  });
  it("rejects a digital payment with zero old CNY and USDT fields", async () => {
    const f = fixture(); f.transaction.execute.mockResolvedValueOnce([[{ id: 1 }], []]);
    await expect(assertMibanOrderMayBeHardDeleted(f.transaction, { id: 41, walletDeductUsdt: "0", walletDeductCny: "0" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(f.transaction.execute).toHaveBeenCalledTimes(1);
  });
  it("rejects a retained settlement ledger even without payment rows", async () => {
    const f = fixture(); f.transaction.execute.mockResolvedValueOnce([[], []]).mockResolvedValueOnce([[{ id: 8 }], []]);
    await expect(assertMibanOrderMayBeHardDeleted(f.transaction, { id: 41 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it("allows only an unpaid record without financial evidence", async () => {
    const f = fixture(); await expect(assertMibanOrderMayBeHardDeleted(f.transaction, { id: 41, walletDeductUsdt: "0", walletDeductCny: "0" })).resolves.toBeUndefined();
    expect(f.transaction.execute).toHaveBeenCalledTimes(2); expect(f.transaction.execute.mock.calls.every(([sql]) => String(sql).startsWith("SELECT"))).toBe(true);
  });
  it("fails closed when payment/ledger storage cannot be read", async () => {
    const f = fixture(); f.transaction.execute.mockRejectedValueOnce(new Error("ER_NO_SUCH_TABLE"));
    await expect(assertMibanOrderMayBeHardDeleted(f.transaction, { id: 41 })).rejects.toThrow("ER_NO_SUCH_TABLE");
  });
});

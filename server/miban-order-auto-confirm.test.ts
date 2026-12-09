import { describe, expect, it, vi } from "vitest";
vi.mock("./db", () => ({ getDbTransactionConnection: vi.fn(() => { throw new Error("REAL DATABASE FORBIDDEN"); }) }));
vi.mock("./miban-aftersale", () => ({ hasOpenMibanAftersale: vi.fn(() => { throw new Error("DISPUTE CHECK MUST BE INJECTED"); }) }));
import { autoConfirmMibanOrder, runMibanAutoConfirmation, type AutoConfirmSqlConnection } from "./miban-order-auto-confirm";

// Independent actual business bridge covers phase2 same-connection and rollback.
const syncPhase2 = vi.fn(async () => {});
const now = new Date("2026-11-28T04:00:00Z");
function connection(options: { eligible?: boolean; changed?: boolean; updateFailure?: boolean; candidates?: number[] } = {}) {
  const queries: string[] = [];
  const execute = vi.fn(async (sql: string) => {
    queries.push(sql);
    if (sql.startsWith("SELECT id FROM")) return [(options.candidates ?? []).map(id => ({ id }))];
    if (sql.startsWith("SELECT id,orderNo")) return [options.eligible === false ? [] : [{ id: 11, orderNo: "QA0011", status: "shipped" }]];
    if (sql.startsWith("UPDATE miban_orders")) {
      if (options.updateFailure) throw new Error("SIMULATED SQL FAILURE");
      return [{ affectedRows: options.changed ? 0 : 1 }];
    }
    throw new Error("UNEXPECTED SQL");
  });
  const db: AutoConfirmSqlConnection = {
    execute, beginTransaction: vi.fn(async () => undefined), commit: vi.fn(async () => undefined),
    rollback: vi.fn(async () => undefined), release: vi.fn(),
  };
  return { db, queries, execute };
}

describe("米伴自动收货事务与争议保护", () => {
  it("锁内重读 shipped 与到期条件，确认更新仍带同样条件", async () => {
    const c = connection();
    const dispute = vi.fn(async (db, id) => {
      expect(db).toBe(c.db); expect(id).toBe(11);
      expect(c.queries[0]).toContain("FOR UPDATE");
      return false;
    });
    expect(await autoConfirmMibanOrder({ syncPhase2, orderId: 11, now, connectionFactory: async () => c.db, disputeCheck: dispute })).toEqual({ confirmed: true, protectedByDispute: false, orderNo: "QA0011" });
    expect(c.queries[1]).toContain("AND status = 'shipped'");
    expect(c.queries[1]).toContain("autoConfirmAt <= ?");
    expect(c.db.commit).toHaveBeenCalledTimes(1);
    expect(c.db.rollback).not.toHaveBeenCalled();
    expect(c.db.release).toHaveBeenCalledTimes(1);
  });
  it.each(["已取消", "已收货", "未到期", "已删除"])("扫描后%s的订单不更新", async () => {
    const c = connection({ eligible: false });
    const dispute = vi.fn(async () => false);
    expect(await autoConfirmMibanOrder({ syncPhase2, orderId: 11, now, connectionFactory: async () => c.db, disputeCheck: dispute })).toEqual({ confirmed: false, protectedByDispute: false });
    expect(c.execute).toHaveBeenCalledTimes(1);
    expect(dispute).not.toHaveBeenCalled();
  });
  it("有售后争议时保留已发货状态，不能以快递签收替代买家确认", async () => {
    const c = connection();
    const result = await autoConfirmMibanOrder({ syncPhase2, orderId: 11, now, connectionFactory: async () => c.db, disputeCheck: async () => true });
    expect(result.protectedByDispute).toBe(true);
    expect(result.confirmed).toBe(false);
    expect(c.queries.some(sql => sql.startsWith("UPDATE"))).toBe(false);
  });
  it("售后表缺失或不可读时 fail closed 并回滚，不假设没有争议", async () => {
    const c = connection();
    await expect(autoConfirmMibanOrder({ syncPhase2, orderId: 11, now, connectionFactory: async () => c.db, disputeCheck: async () => { throw new Error("售后存储未就绪"); } })).rejects.toThrow("售后存储未就绪");
    expect(c.db.rollback).toHaveBeenCalledTimes(1);
    expect(c.db.commit).not.toHaveBeenCalled();
    expect(c.queries.some(sql => sql.startsWith("UPDATE"))).toBe(false);
  });
  it.each([{ changed: true }, { updateFailure: true }])("状态条件更新或 SQL 失败均回滚", async options => {
    const c = connection(options);
    await expect(autoConfirmMibanOrder({ syncPhase2, orderId: 11, now, connectionFactory: async () => c.db, disputeCheck: async () => false })).rejects.toThrow();
    expect(c.db.rollback).toHaveBeenCalledTimes(1);
    expect(c.db.commit).not.toHaveBeenCalled();
    expect(c.db.release).toHaveBeenCalledTimes(1);
  });
  it("非法编号与无效时间在获取数据库连接前拒绝", async () => {
    const factory = vi.fn(async () => connection().db);
    for (const orderId of [0, -1, 1.1, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(autoConfirmMibanOrder({ syncPhase2, orderId, now, connectionFactory: factory })).rejects.toThrow();
    }
    await expect(autoConfirmMibanOrder({ syncPhase2, orderId: 11, now: new Date("invalid"), connectionFactory: factory })).rejects.toThrow();
    expect(factory).not.toHaveBeenCalled();
  });
  it("扫描只读连接释放，每笔候选分别在短事务内重核验", async () => {
    const scan = connection({ candidates: [11, 12, 13] });
    const first = connection(); const second = connection(); const stale = connection({ eligible: false });
    const queue = [scan.db, first.db, second.db, stale.db];
    const settleDistribution = vi.fn(async () => ({ orderId: 11, settledLines: 1 }));
    const result = await runMibanAutoConfirmation({
      syncPhase2, now, connectionFactory: async () => queue.shift()!, disputeCheck: async (_db, id) => id === 12,
      settleDistribution,
    });
    expect(result).toEqual({ scanned: 3, confirmed: 1, protectedByDispute: 1, settled: 1 });
    expect(settleDistribution).toHaveBeenCalledTimes(1);
    expect(settleDistribution).toHaveBeenCalledWith(11);
    expect(scan.db.beginTransaction).not.toHaveBeenCalled();
    expect(scan.db.release).toHaveBeenCalledTimes(1);
    expect(first.db.beginTransaction).toHaveBeenCalledTimes(1);
    expect(second.db.beginTransaction).toHaveBeenCalledTimes(1);
    expect(stale.db.beginTransaction).toHaveBeenCalledTimes(1);
  });

  it("结算失败不改变自动收货结果，仍由管理员手动补结算", async () => {
    const scan = connection({ candidates: [11] });
    const order = connection();
    const queue = [scan.db, order.db];
    const result = await runMibanAutoConfirmation({
      syncPhase2, now, connectionFactory: async () => queue.shift()!,
      disputeCheck: async () => false,
      settleDistribution: async () => { throw new Error("结算库暂时不可用"); },
    });
    expect(result).toEqual({ scanned: 1, confirmed: 1, protectedByDispute: 0, settled: 0 });
    expect(order.db.commit).toHaveBeenCalledTimes(1);
  });
});

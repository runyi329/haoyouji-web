import { afterEach, describe, expect, it, vi } from "vitest";
import { writeFileSync } from "node:fs";
import net from "node:net";
import tls from "node:tls";
// Only infrastructure is blocked. Identity, authorization, evidence and business guards are real.
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "D42_ISOLATED_ONLY", databaseUrl: "", devBypassAuth: false } }));
vi.mock("./db", () => ({
  getDbTransactionConnection: () => { throw new Error("D42_DEFAULT_CONNECTION_FORBIDDEN"); },
  getDbConnection: () => { throw new Error("D42_DEFAULT_CONNECTION_FORBIDDEN"); },
  getActiveZidingLoginBlock: () => { throw new Error("D42_GLOBAL_DB_FORBIDDEN"); },
  setCurrentIsGuest: () => {},
}));
import { D42LoadFixture } from "./miban-architecture-d42-load-fixture";
import { createMibanSupplierAnalyticsService } from "./miban-supplier-analytics";
import { createD42ReadMeter } from "./miban-architecture-d42-performance";
import { lockMibanLimitedSkuLinesInTransaction, reserveMibanLimitedSkuLinesInTransaction, restockMibanLimitedOrderInTransaction } from "./miban-inventory-safety";
import { readCurrentMibanActor, assertMibanExecutionIdentity } from "./miban-execution-identity";
import { applyMibanAftersaleInventoryMovementInTransaction } from "./miban-inventory-aftersale";
import { analyticsUnits, analyticsUnitsText } from "../shared/miban-supplier-analytics";

const fixtures: D42LoadFixture[] = [];
const fixture = () => { const f = new D42LoadFixture(); fixtures.push(f); return f; };
const observedAt = Date.parse("2026-11-28T01:00:00Z");
const samples: unknown[] = [];
const network = vi.spyOn(net.Socket.prototype, "connect").mockImplementation(() => { throw new Error("D42_NETWORK_FORBIDDEN"); });
const secureNetwork = vi.spyOn(tls, "connect").mockImplementation(() => { throw new Error("D42_NETWORK_FORBIDDEN"); });
afterEach(() => { while (fixtures.length) fixtures.pop()!.close(); });
function metered(f: D42LoadFixture) {
  const meter = createD42ReadMeter("supplier_analytics");
  const execute = f.execute.bind(f);
  f.execute = (sql, values) => meter.measureSql(sql, () => execute(sql, values));
  return { meter, service: createMibanSupplierAnalyticsService({ connection: async () => f, now: () => observedAt }) };
}
function lockIds(f: D42LoadFixture) { return f.trace.filter(t => /^SELECT id,userId,status,ingredients/.test(t.sql)).map(t => String(t.values[0])); }

describe("D42有限脱敏SQL负载与真实证据", () => {
  it.each([0, 1, 50, 100, 500])("重复3次 %i 候选，完整原币不截断、未知应结不补零", async count => {
    const f = fixture(); await f.seedOrders(count);
    const { meter, service } = metered(f);
    for (let repeat = 0; repeat < 3; repeat++) {
      f.trace.length = 0;
      const before = performance.now();
      const d = await service.summary({ id: 2, role: "super_admin" }, { supplierId: "3", startDate: "2026-11-28", endDate: "2026-11-29" });
      const durationMs = performance.now() - before;
      expect(d.matchedOrders).toBe(count); expect(d.verifiedOrders).toBe(count);
      expect(d.nativeAssets).toEqual(count ? [{ assetCode: "ETH", gross: analyticsUnitsText(BigInt(count) * analyticsUnits("0.000000000000000010")), refunded: "0", net: analyticsUnitsText(BigInt(count) * analyticsUnits("0.000000000000000010")) }] : []);
      expect(d.referenceCny.amount).toBeNull(); expect(d.referenceCny.unknownOrders).toBe(count);
      expect(d.settlement.find(b => b.category === "needs_review")?.unknownOrderCount).toBe(count);
      expect(d.settlement.every(b => b.assets.length === 0)).toBe(true);
      const ids = lockIds(f); expect(ids).toHaveLength(count);
      expect(ids).toEqual([...ids].sort((a,b) => BigInt(a) < BigInt(b) ? -1 : 1));
      const lastOrderLock = f.trace.findLastIndex(t => /^SELECT id,userId,status,ingredients/.test(t.sql));
      const firstCaseLock = f.trace.findIndex(t => t.sql.includes("FROM miban_aftersale_cases"));
      if (count) expect(firstCaseLock).toBeGreaterThan(lastOrderLock);
      expect(f.trace.every(t => t.inTransaction && t.executor === f)).toBe(true);
      expect(f.trace.some(t => !t.sql.startsWith("SELECT"))).toBe(false);
      samples.push({ environment: "synthetic_sqlite_sql_translation_not_mysql", orders: count, repeat, durationMs, sqlAttempts: f.trace.length, productionCapacity: "unknown" });
    }
    const m = meter.snapshot(Date.now());
    expect(m.durationMs).not.toBeNull(); expect(m.sqlClientDurationMs).not.toBeNull(); expect(m.sqlFailures).toBe(0);
    expect(m.sharedCacheEnabled).toBe(false); expect(m.databaseLockWaitMs).toBeNull();
  });
  it("501候选真实SQL超限回滚，先拒绝而非读取部分订单", async () => {
    const f = fixture(); await f.seedOrders(501);
    await expect(metered(f).service.summary({ id: 2 }, { supplierId: "3" })).rejects.toThrow("超过500");
    expect(lockIds(f)).toEqual([]); expect(f.lifecycle).toEqual(["BEGIN", "ROLLBACK", "RELEASE"]);
  });
  it("当前锁内成员/角色撤权与跨商家拒绝，ctx旧管理员无效", async () => {
    const f = fixture(); await f.seedOrders(1);
    f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=2");
    await expect(metered(f).service.summary({ id: 2, role: "super_admin" }, { supplierId: "3" })).rejects.toThrow("当前经营统计权限");
    expect(lockIds(f)).toHaveLength(0);
    await expect(metered(f).service.summary({ id: 2 }, { supplierId: "4" })).rejects.toThrow();
    expect(() => assertMibanExecutionIdentity({ user: { id: 2 }, realUser: { id: 9 } })).toThrow("身份代入");
  });
  it("真实冻结证据缺失仍未知；SQL故障不变空或零", async () => {
    const f = fixture(); await f.seedOrders(1); f.run("DELETE FROM miban_order_financial_evidence");
    const d = await metered(f).service.summary({ id: 2 }, { supplierId: "3" });
    expect(d.nativeAssets).toEqual([]); expect(d.unknownOrders).toBe(1); expect(d.complete).toBe(false);
    f.failSource = "miban_aftersale_item_cases";
    await expect(metered(f).service.summary({ id: 2 }, { supplierId: "3" })).rejects.toThrow("SQL failure");
  });
});

describe("D42复用核心库存锁序（非MySQL并发性能证明）", () => {
  it("反向输入仍相同SKU锁序；所有锁先于写；借用同executor", async () => {
    const f = fixture(); f.addSku("d42-a", "b", 10, 0); f.addSku("d42-b", "a", 10, 0);
    const lines = [{ productKey: "d42-b", skuId: "a", quantity: 1 }, { productKey: "d42-a", skuId: "b", quantity: 1 }];
    const orders: string[][] = [];
    for (const input of [lines, [...lines].reverse()]) {
      f.trace.length = 0; await f.beginTransaction();
      await readCurrentMibanActor(f, { id: 2 });
      await reserveMibanLimitedSkuLinesInTransaction(f, input);
      orders.push(f.trace.filter(t => t.sql.startsWith("SELECT is_active, stock_qty")).map(t => JSON.stringify(t.values)));
      const firstWrite = f.trace.findIndex(t => t.sql.startsWith("UPDATE"));
      const lastLock = f.trace.findLastIndex(t => t.sql.endsWith("FOR UPDATE"));
      expect(firstWrite).toBeGreaterThan(lastLock); expect(f.trace.every(t => t.executor === f && t.inTransaction)).toBe(true);
      await f.rollback();
    }
    expect(orders[0]).toEqual(orders[1]); expect(f.all("SELECT stock_qty FROM miban_limited_sku_state WHERE product_key='d42-a'")[0].stock_qty).toBe(10);
  });
  it("重复SKU先拒绝；取消回库先锁订单后按原扣减排序SKU", async () => {
    const f = fixture(); const line = { productKey: f.productKey, skuId: f.skuId, quantity: 1 };
    await expect(lockMibanLimitedSkuLinesInTransaction(f, [line, line])).rejects.toThrow("无效");
    expect(f.trace).toHaveLength(0);
    f.run("INSERT INTO miban_orders(id,userId,status) VALUES('10',1,'cancelled')");
    await f.beginTransaction(); await readCurrentMibanActor(f, { id: 2 });
    await restockMibanLimitedOrderInTransaction(f, { id: 10, userId: 1 }, 2, "D42 FICTION ONLY");
    const orderIndex = f.trace.findIndex(t => t.sql.startsWith("SELECT id, userId, status"));
    const skuIndex = f.trace.findIndex(t => t.sql.startsWith("SELECT stock_qty"));
    expect(orderIndex).toBeGreaterThan(0); expect(skuIndex).toBeGreaterThan(orderIndex);
    expect(f.trace.some(t => t.sql.includes("ORDER BY product_key, sku_id FOR UPDATE"))).toBe(true);
    await f.rollback();
  });
  it("售后桥缺真实锁内verifier时拒绝，不能为负载mock新guard", async () => {
    const f = fixture();
    await expect(applyMibanAftersaleInventoryMovementInTransaction(f, { caseId: "20", executionId: "00000000-0000-4000-8000-000000000042", orderId: "10", supplierId: "3", productKey: f.productKey, skuId: f.skuId, quantity: 1, direction: "return_sellable", evidenceHash: "a".repeat(64), actorId: 2, note: "D42 FICTION" })).rejects.toThrow("真实验收");
    expect(f.trace).toHaveLength(0);
  });
});

describe("D42指标与可重复脚本证据", () => {
  it("单调时钟实际计数且不泄露SQL/参数；失败透传，无重试", async () => {
    let clock = 0; const m = createD42ReadMeter("supplier_analytics", () => clock++);
    await m.measureSql("SELECT secret FOR SHARE", async () => [[{ private: "never output" }], []]);
    const error = new Error("unchanged"); await expect(m.measureSql("SELECT private", async () => { throw error; })).rejects.toBe(error);
    m.candidates(500); const s = m.snapshot(observedAt);
    expect(s).toMatchObject({ sqlAttempts: 2, sqlFailures: 1, returnedRows: 1, lockingSelectAttempts: 1, candidateOrders: 500, sqlClientDurationMs: 2, maxSqlClientDurationMs: 1, productionCapacity: "unknown" });
    expect(JSON.stringify(s)).not.toContain("private"); expect(JSON.stringify(s)).not.toContain("secret");
    expect(() => m.candidates(502)).toThrow();
  });
  it("时钟不可靠返回未知而非虚假零；记录实际fixture耗时而非达标结论", () => {
    const s = createD42ReadMeter("operations_health", () => NaN).snapshot(observedAt);
    expect(s.durationMs).toBeNull(); expect(s.sqlClientDurationMs).toBeNull();
    expect(network).not.toHaveBeenCalled(); expect(secureNetwork).not.toHaveBeenCalled();
    const report = { id: "D42", environment: "synthetic_sqlite_sql_translation_not_mysql", generatedAtMs: Date.now(), rounds: 3, samples, mysqlLockConcurrency: "not_run", productionCapacity: "unknown", passingPerformanceThreshold: null };
    const path = process.env.D42_LOAD_RESULT_PATH;
    if (path) {
      if (!/^\/home\/ubuntu\/miban-platform-architecture-implementation-20261128\/d42-[a-z0-9-]+\.json$/.test(path)) throw new Error("D42 report path outside owner directory");
      writeFileSync(path, JSON.stringify(report, null, 2) + "\n");
    }
    console.log("D42_ACTUAL_FIXTURE_METRICS " + JSON.stringify(report));
  });
});

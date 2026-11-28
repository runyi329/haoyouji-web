import { afterEach, describe, expect, it, vi } from "vitest";
// Deliberately only run after D42-integration.patch has been applied by the shared-file owner.
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "D42_WIRING_ISOLATED_ONLY", databaseUrl: "", devBypassAuth: false } }));
vi.mock("./db", () => ({
  getDbTransactionConnection: () => { throw new Error("D42_DEFAULT_CONNECTION_FORBIDDEN"); },
  getDbConnection: () => { throw new Error("D42_DEFAULT_CONNECTION_FORBIDDEN"); },
  getActiveZidingLoginBlock: () => { throw new Error("D42_GLOBAL_DB_FORBIDDEN"); }, setCurrentIsGuest: () => {},
}));
import { createMibanSupplierAnalyticsService } from "./miban-supplier-analytics";
import { D42LoadFixture } from "./miban-architecture-d42-load-fixture";
import { createMibanOperationsHealthService } from "./miban-operations-health";
import type { D42ReadMetrics } from "../shared/miban-architecture-d42-performance";
const fs: D42LoadFixture[] = [];
const fixture = () => { const f = new D42LoadFixture(); fs.push(f); return f; };
afterEach(() => { while(fs.length) fs.pop()!.close(); });
const metrics = (dto: unknown): D42ReadMetrics | undefined => (dto as { readMetrics?: D42ReadMetrics }).readMetrics;
describe("D42仅统一接线后执行的真实请求内指标", () => {
  it("原统计服务自身返回完整事务/释放后metrics，无第二连接、无资金事实缓存", async () => {
    const f = fixture(); await f.seedOrders(50);
    const service = createMibanSupplierAnalyticsService({ connection: async () => f, now: () => Date.parse("2026-11-28T01:00:00Z") });
    const d = await service.summary({ id: 2 }, { supplierId: "3" });
    const m = metrics(d); expect(m).toBeDefined();
    expect(m?.operation).toBe("supplier_analytics"); expect(m?.sqlAttempts).toBe(f.trace.length);
    expect(m?.candidateOrders).toBe(50); expect(m?.sqlFailures).toBe(0);
    expect(m?.durationMs).toBeTypeOf("number"); expect(m?.observedAtMs).toBeGreaterThan(0);
    expect(m?.productionCapacity).toBe("unknown"); expect(m?.databaseLockWaitMs).toBeNull();
    expect(m?.largeReportsEnabled).toBe(false); expect(m?.sharedCacheEnabled).toBe(false);
    expect(f.lifecycle.at(-1)).toBe("RELEASE");
    expect(f.trace.every(t => t.executor === f && t.inTransaction && t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("健康服务同executor实测尝试/SQL失败，缺源未知，不建表或造正常", async () => {
    const f = fixture(); let connections = 0;
    // All optional domain tables are intentionally absent. Section source state remains unknown.
    const service = createMibanOperationsHealthService({ connection: async () => { connections++; return f; } });
    const d = await service.adminHealth({ id: 9 }, {}); const m = metrics(d);
    expect(m).toBeDefined(); expect(m?.operation).toBe("operations_health");
    expect(m?.sqlAttempts).toBe(f.trace.length); expect(m?.sqlFailures).toBeGreaterThan(0);
    expect(d.notifications.state).toBe("unknown"); expect(d.refundReview.state).toBe("unknown");
    expect(connections).toBe(1); expect(f.lifecycle.at(-1)).toBe("RELEASE");
    expect(f.trace.every(t => t.executor === f && t.inTransaction && t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("指标不会让COMMIT失败或身份撤销输出假成功", async () => {
    const f = fixture(); await f.seedOrders(1);
    const service = createMibanSupplierAnalyticsService({ connection: async () => f });
    f.commit = async () => { throw new Error("D42_COMMIT_UNCERTAIN"); };
    await expect(service.summary({ id: 2 }, { supplierId: "3" })).rejects.toThrow("COMMIT_UNCERTAIN");
    f.run("UPDATE miban_supplier_members SET active=0 WHERE user_id=2");
    await expect(service.summary({ id: 2, role: "super_admin" }, { supplierId: "3" })).rejects.toThrow("当前经营统计权限");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
const outside = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("REAL_CONNECTION_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: outside.forbidden, getDbConnection: outside.forbidden, getDb: outside.forbidden }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { readMibanAftersaleHealthInTransaction as aftersale, readMibanInventoryHealthInTransaction as inventory } from "./miban-platform-phase3-health-providers";
import { createMibanOperationsHealthService } from "./miban-operations-health";
import { mibanOperationsHealthInputSchema } from "../shared/miban-operations-health";
import { Phase3HelperFixture, helperNow, helperSeries } from "./miban-platform-phase3-helper-fixture";
const fixtures: Phase3HelperFixture[] = [];
afterEach(() => { fixtures.splice(0).forEach(f => f.close()); expect(outside.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
function fixture() {
  const f = new Phase3HelperFixture(); fixtures.push(f);
  f.sql.exec(`CREATE TABLE miban_operation_outbox(event_key TEXT,order_id TEXT,status TEXT,attempts INTEGER,next_attempt_at INTEGER,created_at INTEGER,last_error TEXT);
    CREATE TABLE miban_merchant_profiles(supplier_id TEXT,version INTEGER,profile_json TEXT,reviewed_by INTEGER,reviewed_at INTEGER,updated_at INTEGER);
    CREATE TABLE miban_operation_tasks(task_key TEXT,order_id TEXT,case_id TEXT,category TEXT,audience TEXT,status TEXT,source_at INTEGER,updated_at INTEGER);`);
  // Empty shipped candidates: no local file/provider IO is needed for this task.
  f.run("UPDATE miban_orders SET status='delivered'");
  f.run("INSERT INTO miban_inventory_rules VALUES('3',?,?,3)", [f.productKey, f.skuId]);
  const factory = vi.fn(async () => f);
  const logisticsHealth = vi.fn(async () => ({ queryConfigured: false, subscriptionEnabled: false, callbackConfigured: false, balanceStatus: "unknown" as const, lastQuery: null, lastSubscription: null, lastCallback: null, recent: [], storageWarning: null, checkedAt: new Date(helperNow).toISOString() }));
  const shipmentCacheOnly = vi.fn(async () => { throw new Error("CACHE_IO_FORBIDDEN_IN_HELPER_TEST"); });
  const service = createMibanOperationsHealthService({ connection: factory, now: () => helperNow, logisticsHealth, shipmentCacheOnly, aftersaleReview: aftersale, inventory });
  return { f, factory, logisticsHealth, shipmentCacheOnly, service };
}
const context = (input: any = {}) => ({ actorId: 9, observedAt: helperNow, input: mibanOperationsHealthInputSchema.parse(input) });
const inventoryRead = (f: Phase3HelperFixture, input: any = {}) => f.transaction(() => inventory(f, context(input)));
describe("父health providers真实SQL规则/归属 + E只读unknown包装", () => {
  it("售后仅读开放workflow事实，不将refunded/received标签说成已到账，18位ID精确保留", async () => {
    const { f } = fixture();
    f.setCase({ id: "9007199254740993123", status: "pending" });
    f.setCase({ id: "21", status: "refunded" }); f.setCase({ id: "22", status: "received" }); f.setCase({ id: "23", status: "rejected" });
    f.run("UPDATE miban_aftersale_item_cases SET order_id=? WHERE id=?", ["9007199254740993124", "9007199254740993123"]);
    const result = await f.transaction(() => aftersale(f, context()));
    expect(result).toMatchObject({ state: "known", observedAt: helperNow, sourceAt: helperNow + 1, source: "actual_open_item_aftersale_cases", data: { total: "1", interpretation: "verified_read_only_source", items: [{ orderId: "9007199254740993124", caseId: "9007199254740993123" }] } });
    expect(f.trace).toHaveLength(2); expect(f.trace.every(t => t.sql.startsWith("SELECT") && t.executor === f && t.inTransaction)).toBe(true);
    expect(f.trace.some(t => /financial|refund_execution|asset_entries|wallet/.test(t.sql))).toBe(false);
  });
  it("售后total真实全局聚合，稳定分页不把page count冒充total", async () => {
    const { f } = fixture(); for (let i = 1; i <= 23; i++) f.setCase({ id: String(i), status: i === 1 ? null : "pending" });
    // Persisted NULL is also a real open/unknown workflow fact.
    f.run("UPDATE miban_aftersale_item_cases SET status=NULL WHERE id='1'");
    const d = await f.transaction(() => aftersale(f, context({ pageSize: 20, refundPage: 2 })));
    expect(d.data).toMatchObject({ total: "23", page: 2, pageSize: 20 }); expect(d.data?.items).toHaveLength(3);
    expect(f.trace.at(-1)?.sql).toContain("LIMIT 20 OFFSET 20");
  });
  it.each([
    [0, 3, 1, "sold_out", "1"], [2, 3, 1, "low", "1"], [3, 3, 1, "low", "1"],
    [4, 3, 1, null, "0"], [-1, 3, 1, null, "0"], [2, null, 1, null, "0"], [0, null, 1, null, "0"],
    [2, 3, 0, null, "0"], [null, 3, 1, "unknown", "1"], [-2, 3, 1, "unknown", "1"],
    [2147483648, 3, 1, "unknown", "1"], [2, -1, 1, "unknown", "1"], [2, 1000001, 1, "unknown", "1"],
  ])("真实唯一SKU stock=%s threshold=%s active=%s 严格按库存规则分类%s", async (qty, threshold, active, state, total) => {
    const { f } = fixture(); f.run("UPDATE miban_limited_sku_state SET stock_qty=?,is_active=?", [qty, active]); f.run("UPDATE miban_inventory_rules SET threshold_qty=?", [threshold]);
    const result = await inventoryRead(f); expect(result.state).toBe("known"); expect(result.data?.total).toBe(total);
    if (state) { expect(result.data?.items).toHaveLength(1); expect(result.data?.items[0]).toMatchObject({ supplierId: "3", productKey: f.productKey, skuId: f.skuId, state }); }
    else expect(result.data?.items).toEqual([]);
    expect(f.trace.every(t => t.sql.startsWith("SELECT") && t.executor === f && t.inTransaction)).toBe(true);
  });
  it("缺唯一SKU行是实际unknown命中，不从目录虚构库存0", async () => {
    const { f } = fixture(); f.run("DELETE FROM miban_limited_sku_state");
    expect(await inventoryRead(f)).toMatchObject({ state: "known", data: { total: "1", items: [{ stockQty: null, state: "unknown", threshold: 3 }] } });
  });
  it.each(["no-rule", "wrong-series", "inactive-supplier", "wrong-product", "wrong-sku"])("当前 %s 不属于已配置可信库存来源，不跨商家/模板显示", async mode => {
    const { f } = fixture(); f.run("UPDATE miban_limited_sku_state SET stock_qty=2");
    if (mode === "no-rule") f.run("DELETE FROM miban_inventory_rules");
    if (mode === "wrong-series") f.run("UPDATE miban_supplier_series SET series_key='wrong-series'");
    if (mode === "inactive-supplier") f.run("UPDATE miban_suppliers SET active=0");
    if (mode === "wrong-product") f.run("UPDATE miban_inventory_rules SET product_key='fiction-wrong-product'");
    if (mode === "wrong-sku") f.run("UPDATE miban_inventory_rules SET sku_id='fiction-wrong-sku'");
    expect(await inventoryRead(f)).toMatchObject({ state: "known", data: { total: "0", items: [] } });
  });
  it("商品series实际转归属后旧商家rule不追认，新当前商家rule才命中且大supplierId精确", async () => {
    const { f } = fixture(); f.run("UPDATE miban_limited_sku_state SET stock_qty=2");
    expect((await inventoryRead(f)).data?.items[0].supplierId).toBe("3");
    const big = "9007199254740993123"; f.run("INSERT INTO miban_suppliers VALUES(?,1)", [big]);
    f.run("UPDATE miban_supplier_series SET supplier_id=?", [big]);
    expect((await inventoryRead(f)).data?.total).toBe("0");
    f.run("INSERT INTO miban_inventory_rules VALUES(?,?,?,3)", [big, f.productKey, f.skuId]);
    expect((await inventoryRead(f)).data?.items).toEqual([{ supplierId: big, productKey: f.productKey, skuId: f.skuId, stockQty: 2, threshold: 3, state: "low", sourceAt: null }]);
  });
  it("inventoryPage独立分页，全局异常total不等于页面命中数，不伪造orderId导航", async () => {
    const { f, service, factory, shipmentCacheOnly } = fixture(); f.run("UPDATE miban_limited_sku_state SET stock_qty=2");
    for (let i = 4; i <= 26; i++) { f.run("INSERT INTO miban_suppliers VALUES(?,1)", [String(i)]); f.run("INSERT INTO miban_supplier_series VALUES(?,?)", [String(i), helperSeries]); f.run("INSERT INTO miban_inventory_rules VALUES(?,?,?,3)", [String(i), f.productKey, f.skuId]); }
    const before = f.all("SELECT * FROM miban_limited_sku_state"); const result = await service.adminHealth({ id: 9 }, { inventoryPage: 2, refundPage: 3, pageSize: 20 });
    expect(result.inventory).toMatchObject({ state: "known", data: { total: "24", page: 2, pageSize: 20, interpretation: "verified_read_only_inventory_source" } });
    expect(result.inventory.data?.items).toHaveLength(4); expect(JSON.stringify(result.inventory)).not.toMatch(/orderId|caseId/);
    expect(result.aftersaleReview.data?.page).toBe(3); expect(f.all("SELECT * FROM miban_limited_sku_state")).toEqual(before);
    expect(factory).toHaveBeenCalledTimes(1); expect(shipmentCacheOnly).not.toHaveBeenCalled(); expect(f.trace.every(t => t.executor === f && t.inTransaction && t.sql.startsWith("SELECT"))).toBe(true);
  });
  it.each(["miban_aftersale_item_cases", "miban_inventory_rules", "miban_supplier_series", "miban_limited_sku_state"])("实际缺表 %s 包装unknown/null而非健康0，且不DDL", async table => {
    const { f, service } = fixture(); f.sql.exec(`DROP TABLE ${table}`); const d = await service.adminHealth({ id: 9 }, {});
    expect(table === "miban_aftersale_item_cases" ? d.aftersaleReview : d.inventory).toMatchObject({ state: "unknown", data: null, reason: "source_missing" });
    expect(f.trace.every(t => t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("没有已配置库存规则也必须读实际表，缺表不短路成known0", async () => {
    const { f, service } = fixture(); f.run("DELETE FROM miban_inventory_rules"); f.sql.exec("DROP TABLE miban_limited_sku_state");
    expect((await service.adminHealth({ id: 9 }, {})).inventory).toMatchObject({ state: "unknown", data: null, reason: "source_missing" });
  });
  it.each(["miban_aftersale_item_cases", "miban_inventory_rules", "miban_product_basics"])("真实SQL读取 %s 故障为error/null，不假unknown或0", async source => {
    const { f, service } = fixture(); f.failSource = source; f.failCode = "ER_ACCESS_DENIED_ERROR"; const result = await service.adminHealth({ id: 9 }, {});
    expect(source === "miban_aftersale_item_cases" ? result.aftersaleReview : result.inventory).toMatchObject({ state: "error", data: null, reason: "source_unreadable" });
    expect(JSON.stringify(result)).not.toContain("fiction-only SQL failure");
  });
  it("service锁内当前role撤权不执行父provider/private IO，不能承袭旧superadmin", async () => {
    const { f, service, factory, logisticsHealth, shipmentCacheOnly } = fixture(); f.run("UPDATE users SET role='parent' WHERE id=9");
    await expect(service.adminHealth({ id: 9, role: "super_admin" }, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(factory).toHaveBeenCalledTimes(1); expect(f.trace).toHaveLength(1); expect(logisticsHealth).not.toHaveBeenCalled(); expect(shipmentCacheOnly).not.toHaveBeenCalled(); expect(f.lifecycle).toEqual(["BEGIN", "ROLLBACK", "RELEASE"]);
  });
  it("正式E strict输入在factory前拒非法分页，不把客户端SQL碎片传父provider", async () => {
    const { service, factory } = fixture();
    for (const raw of [{ inventoryPage: 0 }, { inventoryPage: 1.2 }, { inventoryPage: "1;DROP TABLE users" }, { pageSize: 51 }, { refundPage: -1 }, { supplierId: 3 }]) await expect(service.adminHealth({ id: 9 }, raw)).rejects.toThrow();
    expect(factory).not.toHaveBeenCalled();
  });
});

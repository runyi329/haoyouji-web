import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
const outside = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("REAL_CONNECTION_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: outside.forbidden, getDbConnection: outside.forbidden, getDb: outside.forbidden }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { recordMibanOrderStockEvidenceInTransaction as record, recordMibanRestockedOrderAuditInTransaction as restock } from "./miban-platform-phase3-stock-audit";
import { applyMibanAftersaleInventoryBridgeInTransaction as apply } from "./miban-platform-phase3-bridge";
import { Phase3HelperFixture } from "./miban-platform-phase3-helper-fixture";
const fixtures: Phase3HelperFixture[] = [];
afterEach(() => { fixtures.splice(0).forEach(f => f.close()); expect(outside.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
function fixture() { const f = new Phase3HelperFixture(); fixtures.push(f); return f; }
const lines = (f: Phase3HelperFixture) => [{ productKey: f.productKey, skuId: f.skuId, quantity: 3 }];
const audit = (f: Phase3HelperFixture, input = lines(f), actor = 1) => f.transaction(() => record(f, 10, input, actor));
const stock = (f: Phase3HelperFixture) => f.all("SELECT stock_qty FROM miban_limited_sku_state")[0].stock_qty;
describe("父stock evidence → 真实D order audit：同executor且不复制数量", () => {
  it("有限SKU消费真实movement及当时seller/scope，audit大ID/version精确保留且幂等", async () => {
    const f = fixture(); const big = "9007199254740993123";
    f.run("UPDATE miban_order_sellers SET supplier_id=?", [big]); f.run("UPDATE miban_supplier_order_scope SET supplier_id=?", [big]);
    f.run("UPDATE miban_limited_stock_movements SET id=?", [BigInt("9007199254740993")]);
    f.run("INSERT INTO miban_inventory_versions VALUES(?,?,?)", [f.productKey, f.skuId, "9007199254740994"]);
    await audit(f); await audit(f);
    const audits = f.all("SELECT * FROM miban_inventory_audits"); expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ supplier_id: big, request_id: "stock-movement:9007199254740993", operator_id: 1, event_type: "order_deduct" });
    expect(JSON.parse(audits[0].before_json)).toEqual({ stockQty: 8 });
    expect(JSON.parse(audits[0].after_json)).toEqual({ stockQty: 5, version: "9007199254740994", movementId: "9007199254740993", deltaQty: -3 });
    expect(stock(f)).toBe(5); expect(f.all("SELECT * FROM miban_limited_stock_movements")).toHaveLength(1);
    expect(f.trace.every(t => t.executor === f && t.inTransaction)).toBe(true);
    expect(f.trace.filter(t => /^(INSERT|UPDATE)/.test(t.sql)).map(t => t.sql)).toHaveLength(1);
  });
  it("不限量需真实冻结line+active SKU -1才补order_deduct锚点，零quantity/版本变化，供真实A/D随后配额", async () => {
    const f = fixture(); f.run("DELETE FROM miban_limited_stock_movements"); f.run("UPDATE miban_limited_sku_state SET stock_qty=-1");
    expect((await f.capture()).verified).toBe(true); f.trace.length = 0;
    await audit(f); const movements = f.all("SELECT * FROM miban_limited_stock_movements"); expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ order_id: "10", product_key: f.productKey, sku_id: f.skuId, delta_qty: -3, stock_before: -1, stock_after: -1, event_type: "order_deduct", operator_user_id: 1 });
    expect(stock(f)).toBe(-1); expect(f.all("SELECT * FROM miban_inventory_versions")).toEqual([]);
    expect(f.trace.filter(t => t.sql.startsWith("UPDATE"))).toHaveLength(0);
    expect(JSON.parse(f.all("SELECT after_json FROM miban_inventory_audits")[0].after_json)).toMatchObject({ stockQty: -1, version: "0", deltaQty: -3 });
    await audit(f); expect(f.all("SELECT * FROM miban_limited_stock_movements")).toHaveLength(1); expect(f.all("SELECT * FROM miban_inventory_audits")).toHaveLength(1);
    f.setCase(); expect(await f.transaction(() => apply(f, f.context()))).toMatchObject({ success: true, stockQty: -1, version: "0" });
    expect(f.all("SELECT * FROM miban_inventory_aftersale_movements")).toHaveLength(1); expect(stock(f)).toBe(-1);
  });
  it.each(["wrongquantity", "buyer", "duplicate-line", "missing-freeze-line", "duplicate-freeze-line", "finite-missing", "unlimited-inactive", "missing-sku", "wrong-delta"])("%s 不补假movement/归属审计", async mode => {
    const f = fixture(); let input = lines(f), actor = 1;
    if (mode === "wrongquantity") input = [{ ...input[0], quantity: 2 }];
    if (mode === "buyer") actor = 2;
    if (mode === "duplicate-line") input.push({ ...input[0] });
    if (mode === "missing-freeze-line") f.run("UPDATE miban_orders SET ingredients='[]'");
    if (mode === "duplicate-freeze-line") { const a = JSON.parse(f.all("SELECT ingredients FROM miban_orders")[0].ingredients); f.run("UPDATE miban_orders SET ingredients=?", [JSON.stringify([...a, ...a])]); }
    if (["finite-missing", "unlimited-inactive", "missing-sku"].includes(mode)) f.run("DELETE FROM miban_limited_stock_movements");
    if (mode === "unlimited-inactive") f.run("UPDATE miban_limited_sku_state SET stock_qty=-1,is_active=0");
    if (mode === "missing-sku") f.run("DELETE FROM miban_limited_sku_state");
    if (mode === "wrong-delta") f.run("UPDATE miban_limited_stock_movements SET delta_qty=-2");
    const before = f.all("SELECT * FROM miban_limited_stock_movements"); await expect(audit(f, input, actor)).rejects.toThrow();
    expect(f.all("SELECT * FROM miban_limited_stock_movements")).toEqual(before); expect(f.all("SELECT * FROM miban_inventory_audits")).toEqual([]);
  });
  it.each(["absent-scope", "explicit-unknown"])("旧卖家%s 允许原movement但不伪造追溯supplier audit", async mode => {
    const f = fixture(); if (mode === "absent-scope") f.run("DELETE FROM miban_supplier_order_scope");
    else { f.run("UPDATE miban_supplier_order_scope SET supplier_id=NULL"); f.run("UPDATE miban_order_sellers SET supplier_id=NULL"); }
    await audit(f); expect(f.all("SELECT * FROM miban_inventory_audits")).toEqual([]); expect(f.all("SELECT * FROM miban_limited_stock_movements")).toHaveLength(1); expect(stock(f)).toBe(5);
  });
  it.each(["seller-missing", "scope-null", "mismatch"])("卖家/scope单边%s 不可伪造归属", async mode => {
    const f = fixture(); if (mode === "seller-missing") f.run("DELETE FROM miban_order_sellers");
    if (mode === "scope-null") f.run("UPDATE miban_supplier_order_scope SET supplier_id=NULL");
    if (mode === "mismatch") f.run("UPDATE miban_order_sellers SET supplier_id='4'");
    await expect(audit(f)).rejects.toThrow(); expect(f.all("SELECT * FROM miban_inventory_audits")).toEqual([]);
  });
  it("取消回库仅实际cancel_restock movement驱动真实D audit，读取原version且不再次回库", async () => {
    const f = fixture(); f.run("INSERT INTO miban_limited_stock_movements (event_type,order_id,product_key,sku_id,delta_qty,stock_before,stock_after) VALUES('cancel_restock',?,?,?,3,5,8)", [f.orderId, f.productKey, f.skuId]);
    f.run("UPDATE miban_limited_sku_state SET stock_qty=8"); f.run("INSERT INTO miban_inventory_versions VALUES(?,?,?)", [f.productKey, f.skuId, "2"]);
    await f.transaction(() => restock(f, 10, 9)); await f.transaction(() => restock(f, 10, 9));
    const audits = f.all("SELECT * FROM miban_inventory_audits"); expect(audits).toHaveLength(1); expect(audits[0]).toMatchObject({ supplier_id: "3", event_type: "cancel_restock", operator_id: 9 });
    expect(JSON.parse(audits[0].after_json)).toMatchObject({ stockQty: 8, version: "2", deltaQty: 3 }); expect(stock(f)).toBe(8);
    expect(f.trace.filter(t => t.sql.startsWith("UPDATE"))).toHaveLength(0);
  });
  it("无实际取消movement只读空事实，不造回库audit", async () => {
    const f = fixture(); await f.transaction(() => restock(f, 10, null)); expect(f.trace).toHaveLength(1); expect(f.all("SELECT * FROM miban_inventory_audits")).toEqual([]);
  });
  it.each(["miban_supplier_order_scope", "miban_order_sellers", "miban_limited_stock_movements", "miban_inventory_audits"])("表缺失%s 仍throw，不用合法unknown卖家fallback掩盖", async table => {
    const f = fixture(); f.failSource = table; f.failCode = "ER_NO_SUCH_TABLE"; await expect(audit(f)).rejects.toMatchObject({ code: "ER_NO_SUCH_TABLE" }); expect(f.all("SELECT * FROM miban_inventory_audits")).toEqual([]);
  });
  it("不限量补movement后audit故障由借用事务全部rollback，helper不自开事务", async () => {
    const f = fixture(); f.run("DELETE FROM miban_limited_stock_movements"); f.run("UPDATE miban_limited_sku_state SET stock_qty=-1"); f.failSource = "INSERT INTO miban_inventory_audits";
    await expect(audit(f)).rejects.toThrow(); expect(f.all("SELECT * FROM miban_limited_stock_movements")).toEqual([]); expect(stock(f)).toBe(-1); expect(f.lifecycle).toEqual(["BEGIN", "ROLLBACK"]);
  });
});

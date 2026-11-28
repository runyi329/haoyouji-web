import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
const outside = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("REAL_CONNECTION_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: outside.forbidden, getDbConnection: outside.forbidden, getDb: outside.forbidden }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { readMibanItemsOperationSourceInTransaction as read } from "./miban-platform-phase3-operations-source";
import { applyMibanAftersaleInventoryBridgeInTransaction as apply } from "./miban-platform-phase3-bridge";
import { readMibanOrderFinancialEvidenceInTransaction as proof } from "./miban-order-financial-evidence";
import { Phase3HelperFixture, helperNow, helperUuid } from "./miban-platform-phase3-helper-fixture";
const fixtures: Phase3HelperFixture[] = [];
afterEach(() => { fixtures.splice(0).forEach(f => f.close()); expect(outside.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
async function fixture(capture = true) { const f = new Phase3HelperFixture(); fixtures.push(f); if (capture) expect((await f.capture()).verified).toBe(true); f.trace.length = 0; f.lifecycle.length = 0; return f; }
const source = (f: Phase3HelperFixture, change: any = {}) => f.transaction(() => read(f, { orderId: 10, buyerId: 1, supplierId: 3, ...change }));
async function actualReplacement(f: Phase3HelperFixture, quantity = 3) {
  f.setCase({ kind: "replacement", status: "approved" }, { items: [{ lineKey: f.lineKey, quantity }] });
  const context = f.context({ direction: "replacement", quantity, tracking: { company: "fiction-carrier", number: "NEWTRACK" } });
  expect(await f.transaction(() => apply(f, context))).toMatchObject({ success: true });
  f.setCase({ kind: "replacement", status: "received", version: 6 }, { items: [{ lineKey: f.lineKey, quantity }], executionId: helperUuid(1), replacementTracking: { company: "fiction-carrier", number: "NEWTRACK" }, shipmentEvidence: context.evidence });
}
describe("父运营来源同executor真实金融终局与D movement覆盖", () => {
  it("无新case仅读case表，不读取financial/资金/库存，也不猜fullyRefunded", async () => {
    const f = await fixture(false); f.failSource = "miban_order_financial_evidence";
    expect(await source(f)).toEqual({ cases: [], openCases: [], intervention: false, refundReview: false, fullyRefunded: false, evidenceDigest: null });
    expect(f.trace).toHaveLength(1); expect(f.trace[0].sql).toBe("SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE");
  });
  it.each(["pending", "approved", "returning", "accepted", "shipped"])("真实verified %s case保留open，不虚报介入/退款终局", async status => {
    const f = await fixture(); f.setCase({ status }); const r = await source(f);
    expect(r.openCases).toHaveLength(1); expect(r.intervention).toBe(false); expect(r.refundReview).toBe(false); expect(r.fullyRefunded).toBe(false);
    expect(r.cases[0]).toMatchObject({ id: 20, source_kind: "items", created_at: helperNow });
    expect(r.evidenceDigest).toMatchObject({ verified: true, payments: [{ paymentEntryId: "9007199254741993", amount: "0.00000000000000001" }] });
    expect(f.trace.every(t => t.executor === f && t.inTransaction && t.sql.startsWith("SELECT"))).toBe(true);
  });
  it("refunded标签没有实际exec/entry不终局，真实累计两个部分退款守恒后才fullyRefunded", async () => {
    const f = await fixture(); f.setCase({ status: "refunded" }, { executionId: helperUuid(8) });
    expect(await source(f)).toMatchObject({ openCases: [expect.anything()], intervention: true, refundReview: true, fullyRefunded: false });
    f.addRefund({ quantity: 1, start: 0, amount: "0.000000000000000004" });
    f.setCase({ status: "refunded" }, { items: [{ lineKey: f.lineKey, quantity: 1 }], executionId: helperUuid(8) });
    const partial = await source(f); expect(partial.openCases).toHaveLength(0); expect(partial.fullyRefunded).toBe(false); expect(partial.evidenceDigest?.lines[0].remainingQuantity).toBe(2);
    f.setCase({ id: "21", status: "refunded" }, { items: [{ lineKey: f.lineKey, quantity: 2 }], executionId: helperUuid(9) });
    f.addRefund({ quantity: 2, start: 1, amount: "0.000000000000000006", caseId: "21", executionId: helperUuid(9), entryId: "9007199254742994" });
    const full = await source(f); expect(full.openCases).toHaveLength(0); expect(full.intervention).toBe(false); expect(full.refundReview).toBe(false); expect(full.fullyRefunded).toBe(true);
    expect(full.evidenceDigest?.executions.map(e => e.refundEntryId)).toEqual(["9007199254742993", "9007199254742994"]);
    expect(full.evidenceDigest?.lines[0].assets[0].remainingAmount).toBe("0");
  });
  it.each(["missing", "owner", "direction", "asset", "execution-key", "amount", "case-key"])("真实refund entry %s 异常仍争议，不信sidecar成功标签", async mode => {
    const f = await fixture(); f.setCase({ status: "refunded" }, { executionId: helperUuid(8) }); f.addRefund({ withEntry: mode !== "missing" });
    if (mode === "owner") f.run("UPDATE ai_wallet_asset_entries SET user_id=2 WHERE id='9007199254742993'");
    if (mode === "direction") f.run("UPDATE ai_wallet_asset_entries SET amount='-0.000000000000000010' WHERE id='9007199254742993'");
    if (mode === "asset") f.run("UPDATE ai_wallet_asset_entries SET asset_code='BTC' WHERE id='9007199254742993'");
    if (mode === "execution-key") f.run("UPDATE ai_wallet_asset_entries SET request_id='fake' WHERE id='9007199254742993'");
    if (mode === "amount") f.run("UPDATE ai_wallet_asset_entries SET amount='0.000000000000000009' WHERE id='9007199254742993'");
    if (mode === "case-key") f.run("UPDATE miban_aftersale_item_refund_executions SET case_id='21'");
    const r = await source(f); expect(r.openCases).toHaveLength(1); expect(r.intervention).toBe(true); expect(r.refundReview).toBe(true);
    if (mode !== "case-key") { expect(r.fullyRefunded).toBe(false); expect(r.evidenceDigest?.verified).toBe(false); }
  });
  it("received标签只有独立运单却没有实际D movement仍非终局", async () => {
    const f = await fixture(); f.setCase({ kind: "replacement", status: "received" }, { executionId: helperUuid(1), replacementTracking: { company: "fixture-carrier", number: "NEWTRACK" } });
    expect(await source(f)).toMatchObject({ openCases: [expect.anything()], intervention: true, refundReview: true, fullyRefunded: false });
  });
  it("真实D补发movement覆盖才received终局；读source不改库存/原运单", async () => {
    const f = await fixture(); await actualReplacement(f); const before = f.all("SELECT * FROM miban_limited_sku_state"); f.trace.length = 0;
    const r = await source(f); expect(r.openCases).toHaveLength(0); expect(r.intervention).toBe(false); expect(r.refundReview).toBe(false); expect(r.fullyRefunded).toBe(false);
    expect(f.all("SELECT * FROM miban_limited_sku_state")).toEqual(before); expect(f.all("SELECT trackingNo FROM miban_orders")[0].trackingNo).toBe("OLDTRACK");
    expect(f.trace.every(t => t.sql.startsWith("SELECT") && t.executor === f && t.inTransaction)).toBe(true);
  });
  it.each(["quantity", "sku", "product", "execution", "case", "direction", "missing-tracking"])("实际D movement %s 不匹配不得收货终局", async mode => {
    const f = await fixture(); await actualReplacement(f);
    if (mode === "quantity") f.run("UPDATE miban_inventory_aftersale_movements SET quantity=2");
    if (mode === "sku") f.run("UPDATE miban_inventory_aftersale_movements SET sku_id='wrong-sku'");
    if (mode === "product") f.run("UPDATE miban_inventory_aftersale_movements SET product_key='wrong-product'");
    if (mode === "execution") f.run("UPDATE miban_inventory_aftersale_movements SET execution_id=?", [helperUuid(2)]);
    if (mode === "case") f.run("UPDATE miban_inventory_aftersale_movements SET case_id='21'");
    if (mode === "direction") f.run("UPDATE miban_inventory_aftersale_movements SET direction='return_sellable'");
    if (mode === "missing-tracking") f.setCase({ kind: "replacement", status: "received" }, { executionId: helperUuid(1) });
    expect(await source(f)).toMatchObject({ openCases: [expect.anything()], intervention: true, refundReview: true });
  });
  it("两个真实SKU必须逐行覆盖，缺任一movement不接受整单received", async () => {
    const f = await fixture(); const secondSku = "second-fiction-sku", secondKey = `0001:${f.productKey}:${secondSku}`;
    f.run("DELETE FROM miban_order_financial_evidence");
    const ingredients = JSON.parse(f.all("SELECT ingredients FROM miban_orders")[0].ingredients); ingredients[0].lineTotalCny = "6";
    ingredients.push({ ...ingredients[0], skuId: secondSku, quantity: 1, lineTotalCny: "3" });
    f.run("UPDATE miban_orders SET ingredients=?", [JSON.stringify(ingredients)]); f.addSku(f.productKey, secondSku, 5, 1); expect((await f.capture()).verified).toBe(true);
    const items = [{ lineKey: f.lineKey, quantity: 3 }, { lineKey: secondKey, quantity: 1 }];
    f.setCase({ kind: "replacement", status: "approved" }, { items });
    const c = f.context({ direction: "replacement", quantity: 3, tracking: { company: "fixture", number: "NEWTRACK" } });
    await f.transaction(async () => { await apply(f, c); await apply(f, { ...c, skuId: secondSku, quantity: 1 }); });
    f.setCase({ kind: "replacement", status: "received", version: 6 }, { items, executionId: helperUuid(1), replacementTracking: c.tracking, shipmentEvidence: c.evidence });
    expect((await source(f)).openCases).toHaveLength(0);
    f.run("DELETE FROM miban_inventory_aftersale_movements WHERE sku_id=?", [secondSku]); expect((await source(f)).openCases).toHaveLength(1);
  });
  it("持久D response损坏不能仅凭数量让received终局（P1回归）", async () => {
    const f = await fixture(); await actualReplacement(f);
    f.run("UPDATE miban_inventory_aftersale_movements SET response_json=?", [JSON.stringify({ success: false, stockQty: 2, version: "1" })]);
    const r = await source(f); expect(r.openCases).toHaveLength(1); expect(r.refundReview).toBe(true);
  });
  it.each(["supplier", "evidence-hash", "input-hash", "original-tracking"])("received不能接受真实D持久 %s 损坏或原运单复用（P1回归）", async mode => {
    const f = await fixture(); await actualReplacement(f);
    if (mode === "supplier") f.run("UPDATE miban_inventory_aftersale_movements SET supplier_id='4'");
    if (mode === "evidence-hash") f.run("UPDATE miban_inventory_aftersale_movements SET evidence_hash=?", ["b".repeat(64)]);
    if (mode === "input-hash") f.run("UPDATE miban_inventory_aftersale_movements SET input_hash=?", ["b".repeat(64)]);
    if (mode === "original-tracking") f.run("UPDATE miban_orders SET trackingNo='NEWTRACK'");
    const r = await source(f); expect(r.openCases).toHaveLength(1); expect(r.refundReview).toBe(true);
  });
  it.each(["wrong-kind", "data-kind", "empty-items", "duplicate-items", "wrong-line", "wrong-quantity", "fraction-quantity", "missing-shipment-evidence"])("received伪%s 保守待核对而非信状态标签", async mode => {
    const f = await fixture(); await actualReplacement(f);
    const row = f.all("SELECT * FROM miban_aftersale_item_cases")[0], data = JSON.parse(row.data_json);
    if (mode === "wrong-kind") { data.kind = "partial_refund"; f.run("UPDATE miban_aftersale_item_cases SET kind='partial_refund'"); }
    if (mode === "data-kind") data.kind = "exchange";
    if (mode === "empty-items") data.items = [];
    if (mode === "duplicate-items") data.items.push({ ...data.items[0] });
    if (mode === "wrong-line") data.items[0].lineKey = "fake-line";
    if (mode === "wrong-quantity") data.items[0].quantity = 2;
    if (mode === "fraction-quantity") data.items[0].quantity = 1.5;
    if (mode === "missing-shipment-evidence") delete data.shipmentEvidence;
    f.run("UPDATE miban_aftersale_item_cases SET data_json=?", [JSON.stringify(data)]);
    const r = await source(f); expect(r.openCases).toHaveLength(1); expect(r.refundReview).toBe(true);
  });
  it.each(["wrong-kind", "data-kind", "wrong-quantity", "wrong-line", "duplicate-items", "empty-items"])("refunded伪%s 不靠实际另一数量exec完成案件", async mode => {
    const f = await fixture(); f.setCase({ status: "refunded" }, { executionId: helperUuid(8) }); f.addRefund();
    const data = JSON.parse(f.all("SELECT data_json FROM miban_aftersale_item_cases")[0].data_json);
    if (mode === "wrong-kind") { data.kind = "replacement"; f.run("UPDATE miban_aftersale_item_cases SET kind='replacement'"); }
    if (mode === "data-kind") data.kind = "partial_refund";
    if (mode === "wrong-quantity") data.items[0].quantity = 1;
    if (mode === "wrong-line") data.items[0].lineKey = "fake-line";
    if (mode === "duplicate-items") data.items.push({ ...data.items[0] });
    if (mode === "empty-items") data.items = [];
    f.run("UPDATE miban_aftersale_item_cases SET data_json=?", [JSON.stringify(data)]);
    const r = await source(f); expect(r.openCases).toHaveLength(1); expect(r.refundReview).toBe(true);
  });
  it.each(["buyer", "supplier", "row-buyer", "row-supplier", "snapshot", "escalated"])("真实proof与当前 %s 不一致保留争议", async mode => {
    const f = await fixture(); f.setCase();
    if (mode === "row-buyer") f.run("UPDATE miban_aftersale_item_cases SET user_id=2");
    if (mode === "row-supplier") f.run("UPDATE miban_aftersale_item_cases SET supplier_id='4'");
    if (mode === "snapshot") f.run("DELETE FROM miban_order_financial_evidence");
    if (mode === "escalated") f.run("UPDATE miban_aftersale_item_cases SET escalated=1");
    const r = await source(f, mode === "buyer" ? { buyerId: 2 } : mode === "supplier" ? { supplierId: 4 } : {});
    expect(r.openCases).toHaveLength(1); expect(r.intervention).toBe(true); expect(r.refundReview).toBe(mode !== "escalated");
  });
  it("来源buyer/supplier不匹配时不能报告可信fullyRefunded（P1回归）", async () => {
    const f = await fixture(); f.setCase({ status: "refunded" }, { executionId: helperUuid(8) }); f.addRefund();
    const r = await source(f, { supplierId: 4 }); expect(r.refundReview).toBe(true); expect(r.fullyRefunded).toBe(false);
  });
  it("超过安全范围case ID显式拒绝而非Number丢精度；大entry继续精确字符串", async () => {
    const f = await fixture(); f.setCase({ id: "9007199254740993" });
    await expect(source(f)).rejects.toThrow("ID范围不足");
    expect(f.lifecycle.at(-1)).toBe("ROLLBACK"); expect((await proof(f, f.orderId)).payments[0].paymentEntryId).toBe("9007199254741993");
  });
  it.each(["negative", "unsafe", "wall-clock"])("坏created_at_ms %s 不猜时间", async mode => {
    const f = await fixture(); f.setCase({ created_at_ms: mode === "negative" ? -1 : mode === "unsafe" ? "9007199254740993" : "2026-11-28 08:00:00" });
    await expect(source(f)).rejects.toThrow("时间证据异常");
  });
  it.each(["miban_aftersale_item_cases", "miban_order_financial_evidence", "miban_inventory_aftersale_movements"])("缺表 %s failclosed，不将未知冒充empty/终局", async table => {
    const f = await fixture(); await actualReplacement(f); f.failSource = table; f.failCode = "ER_NO_SUCH_TABLE";
    if (table === "miban_order_financial_evidence") { const r = await source(f); expect(r.evidenceDigest?.verified).toBe(false); expect(r.openCases).toHaveLength(1); expect(r.refundReview).toBe(true); }
    else await expect(source(f)).rejects.toMatchObject({ code: "ER_NO_SUCH_TABLE" });
  });
  it("实际SQL outage不可降级成无case或无退款", async () => { const f = await fixture(); f.setCase(); f.failSource = "miban_order_financial_evidence"; await expect(source(f)).rejects.toMatchObject({ code: "ER_TEST_FAILURE" }); });
});

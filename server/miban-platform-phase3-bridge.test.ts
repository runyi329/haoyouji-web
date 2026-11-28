import { afterEach, describe, expect, it, vi } from "vitest";
import { initTRPC } from "@trpc/server";
const outside = vi.hoisted(() => ({ forbidden: vi.fn(() => { throw new Error("REAL_CONNECTION_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: outside.forbidden, getDbConnection: outside.forbidden, getDb: outside.forbidden }));
vi.mock("./_core/trpc", () => { const t = initTRPC.context<any>().create(); return { router: t.router, publicProcedure: t.procedure, protectedProcedure: t.procedure }; });
import { applyMibanAftersaleInventoryBridgeInTransaction as apply } from "./miban-platform-phase3-bridge";
import { readMibanOrderFinancialEvidenceInTransaction as proof } from "./miban-order-financial-evidence";
import { Phase3HelperFixture, helperHash, helperUuid } from "./miban-platform-phase3-helper-fixture";
const fixtures: Phase3HelperFixture[] = [];
afterEach(() => { fixtures.splice(0).forEach(f => f.close()); expect(outside.forbidden).not.toHaveBeenCalled(); vi.clearAllMocks(); });
async function fixture(orderId?: string) { const f = new Phase3HelperFixture(orderId); fixtures.push(f); expect((await f.capture()).verified).toBe(true); f.setCase(); f.trace.length = 0; f.lifecycle.length = 0; return f; }
const stock = (f: Phase3HelperFixture) => f.all("SELECT stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=?", [f.productKey, f.skuId])[0].stock_qty;
const move = (f: Phase3HelperFixture, context: any) => f.transaction(() => apply(f, context));
function snapshot(f: Phase3HelperFixture) { return ["miban_limited_sku_state", "miban_inventory_versions", "miban_inventory_aftersale_movements", "miban_inventory_audits"].map(t => f.all(`SELECT * FROM ${t}`)); }
describe("父bridge → 真实A金融proof → 真实D movement（虚构SQL，同executor）", () => {
  it("完整验收digest驱动可售+不可售共同持久化；不可售零delta不虚构版本/库存", async () => {
    const f = await fixture(); const sellable = f.context();
    const r = await move(f, sellable);
    expect(r).toEqual({ success: true, stockQty: 7, version: "1", movementId: `${helperUuid(1)}/${f.productKey}/${f.skuId}/return_sellable` });
    const unsellable = f.context({ direction: "return_unsellable", quantity: 1 });
    const u = await move(f, unsellable);
    expect(u).toEqual({ success: true, stockQty: 7, version: "1", movementId: `${helperUuid(1)}/${f.productKey}/${f.skuId}/return_unsellable` });
    expect(f.all("SELECT direction,quantity,evidence_hash FROM miban_inventory_aftersale_movements ORDER BY direction")).toEqual([
      { direction: "return_sellable", quantity: 2, evidence_hash: sellable.evidenceHash }, { direction: "return_unsellable", quantity: 1, evidence_hash: sellable.evidenceHash },
    ]);
    expect(f.all("SELECT * FROM miban_inventory_audits")).toHaveLength(2);
    expect(stock(f)).toBe(7);
    const versionWrites = f.trace.filter(t => t.sql.startsWith("UPDATE miban_inventory_versions")); expect(versionWrites).toHaveLength(1);
    expect(f.trace.every(t => t.executor === f && t.inTransaction)).toBe(true);
    expect(f.trace[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    expect(f.trace.some(t => t.sql.startsWith("SELECT * FROM miban_order_financial_evidence"))).toBe(true);
    expect(f.lifecycle).toEqual(["BEGIN", "COMMIT", "BEGIN", "COMMIT"]);
    expect((await proof(f, f.orderId)).verified).toBe(true);
  });
  it("全不可售也真实记录movement/audit但零stock delta、零版本写", async () => {
    const f = await fixture(); const c = f.context({ direction: "return_unsellable", quantity: 3, acceptance: [{ lineKey: f.lineKey, receivedQuantity: 3, acceptedQuantity: 3, saleableQuantity: 0 }] });
    expect(await move(f, c)).toMatchObject({ success: true, stockQty: 5, version: "0" });
    expect(f.all("SELECT * FROM miban_inventory_aftersale_movements")).toHaveLength(1);
    expect(f.all("SELECT * FROM miban_inventory_audits")).toHaveLength(1);
    expect(f.trace.filter(t => t.sql.startsWith("UPDATE"))).toHaveLength(0);
  });
  it("UUID/durable key重放一次；同UUID改变完整验收digest必须拒绝", async () => {
    const f = await fixture(); const c = f.context(); const first = await move(f, c);
    expect(await move(f, c)).toEqual(first); expect(f.all("SELECT * FROM miban_inventory_aftersale_movements")).toHaveLength(1);
    expect(f.all("SELECT * FROM miban_inventory_audits")).toHaveLength(1);
    const altered = f.context({ acceptance: [{ lineKey: f.lineKey, receivedQuantity: 3, acceptedQuantity: 3, saleableQuantity: 1 }], quantity: 1 });
    const before = snapshot(f); await expect(move(f, altered)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(snapshot(f)).toEqual(before);
    await expect(move(f, f.context({ executionId: "9007199254740993", requestId: "9007199254740993" }))).rejects.toThrow();
  });
  it("可售+不可售累计达到原扣减后，新的验收UUID不得借max伪造再回库", async () => {
    const f = await fixture(); await move(f, f.context()); await move(f, f.context({ direction: "return_unsellable", quantity: 1 }));
    const before = snapshot(f); await expect(move(f, f.context({ executionId: helperUuid(2), requestId: helperUuid(2), maximumQuantity: 999999 }))).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(snapshot(f)).toEqual(before);
  });
  it.each(["missing-freeze", "changed-freeze", "payment-entry-missing", "scope", "seller", "buyer", "deduction"])("字面verified/max不能替代真实 %s", async reason => {
    const f = await fixture();
    if (reason === "missing-freeze") f.run("DELETE FROM miban_order_financial_evidence");
    if (reason === "changed-freeze") f.run("UPDATE miban_order_financial_evidence SET source_hash=?", ["a".repeat(64)]);
    if (reason === "payment-entry-missing") f.run("DELETE FROM ai_wallet_asset_entries");
    if (reason === "scope") f.run("UPDATE miban_supplier_order_scope SET supplier_id='4'");
    if (reason === "seller") f.run("UPDATE miban_order_sellers SET supplier_id='4'");
    if (reason === "buyer") f.run("UPDATE miban_aftersale_item_cases SET user_id=2");
    if (reason === "deduction") f.run("UPDATE miban_limited_stock_movements SET delta_qty=-4");
    const before = snapshot(f); await expect(move(f, f.context({ verified: true, maximumQuantity: 999999 }))).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(snapshot(f)).toEqual(before);
  });
  it.each(["member", "supplier", "current-admin-role", "case-version", "case-scope", "escalated"])("已执行后的撤权/当前 %s 仍阻断cached success", async reason => {
    const f = await fixture(); const c = f.context(reason === "current-admin-role" ? { actorId: 9 } : {}); await move(f, c);
    if (reason === "member") f.run("UPDATE miban_supplier_members SET active=0");
    if (reason === "supplier") f.run("UPDATE miban_suppliers SET active=0");
    if (reason === "current-admin-role") f.run("UPDATE users SET role='parent' WHERE id=9");
    if (reason === "case-version") f.run("UPDATE miban_aftersale_item_cases SET version=5");
    if (reason === "case-scope") f.run("UPDATE miban_aftersale_item_cases SET supplier_id='4'");
    if (reason === "escalated") f.run("UPDATE miban_aftersale_item_cases SET escalated=1");
    const before = snapshot(f); await expect(move(f, c)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(snapshot(f)).toEqual(before);
  });
  it.each(["received", "accepted", "saleable", "duplicate", "missing", "hash", "request", "status"])("完整实物验收 %s 伪造拒绝且不改库存", async mode => {
    const f = await fixture(); const acceptance: any[] = [{ lineKey: f.lineKey, receivedQuantity: 3, acceptedQuantity: 3, saleableQuantity: 2 }];
    if (mode === "received") acceptance[0].receivedQuantity = 2;
    if (mode === "accepted") acceptance[0].acceptedQuantity = 2;
    if (mode === "saleable") acceptance[0].saleableQuantity = 4;
    if (mode === "duplicate") acceptance.push({ ...acceptance[0] });
    if (mode === "missing") acceptance.splice(0);
    if (mode === "status") f.run("UPDATE miban_aftersale_item_cases SET status='accepted'");
    const c = f.context({ acceptance, ...(mode === "hash" ? { evidenceHash: "b".repeat(64) } : {}), ...(mode === "request" ? { requestId: helperUuid(3) } : {}) });
    await expect(move(f, c)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(stock(f)).toBe(5); expect(f.all("SELECT * FROM miban_inventory_aftersale_movements")).toHaveLength(0);
  });
  it("多行验收hash必须覆盖未执行行，不能只hash当前SKU", async () => {
    const f = await fixture(); const second = f.productKey + "-secondary", sku = "sku-secondary", key = `0001:${second}:${sku}`;
    f.run("DELETE FROM miban_order_financial_evidence");
    const original = JSON.parse(f.all("SELECT ingredients FROM miban_orders")[0].ingredients);
    original[0].lineTotalCny = "6"; original.push({ kind: "limited_product", productKey: second, skuId: sku, quantity: 1, lineTotalCny: "3", commissionEligible: false });
    f.run("UPDATE miban_orders SET ingredients=?", [JSON.stringify(original)]); f.addSku(second, sku, 5, 1); await f.capture();
    f.setCase({}, { items: [{ lineKey: f.lineKey, quantity: 3 }, { lineKey: key, quantity: 1 }] });
    const acceptance = [{ lineKey: f.lineKey, receivedQuantity: 3, acceptedQuantity: 3, saleableQuantity: 2 }, { lineKey: key, receivedQuantity: 1, acceptedQuantity: 1, saleableQuantity: 0 }];
    const c = f.context({ acceptance }); const firstOnly = helperHash({ caseId: c.caseId, version: c.caseVersion, action: "accept", acceptance: acceptance.slice(0, 1), evidence: c.evidence });
    await expect(move(f, { ...c, evidenceHash: firstOnly })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(await move(f, c)).toMatchObject({ success: true, stockQty: 7 });
  });
  it("真实批准补发扣独立库存，多个批准case累计额度可消费，不复用原运单", async () => {
    const f = await fixture(); f.setCase({ kind: "replacement", status: "approved" }, { items: [{ lineKey: f.lineKey, quantity: 1 }] });
    const c = f.context({ direction: "replacement", quantity: 1, tracking: { company: "fiction-carrier", number: "NEWTRACK1" } });
    expect(await move(f, c)).toMatchObject({ stockQty: 4, version: "1", movementId: `${helperUuid(1)}/${f.productKey}/${f.skuId}/replacement_deduct` });
    f.run("UPDATE miban_aftersale_item_cases SET status='shipped' WHERE id='20'");
    f.setCase({ id: "21", kind: "replacement", status: "approved" }, { items: [{ lineKey: f.lineKey, quantity: 2 }] });
    const next = f.context({ caseId: "21", executionId: helperUuid(2), requestId: helperUuid(2), direction: "replacement", quantity: 2, tracking: { company: "fiction-carrier", number: "NEWTRACK2" } });
    expect(await move(f, next)).toMatchObject({ stockQty: 2, version: "2" });
    expect(f.all("SELECT trackingNo FROM miban_orders")[0].trackingNo).toBe("OLDTRACK"); expect(f.all("SELECT * FROM miban_aftersale_item_refund_executions")).toHaveLength(0);
    await expect(move(f, f.context({ ...next, executionId: helperUuid(3), requestId: helperUuid(3) }))).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
  it.each(["same-tracking", "blank-tracking", "wrong-kind", "over-approved", "stock-shortage", "cancelled"])("补发 %s 不能靠verified/max伪造", async mode => {
    const f = await fixture(); f.setCase({ kind: "replacement", status: "approved" }, { items: [{ lineKey: f.lineKey, quantity: 1 }] });
    if (mode === "wrong-kind") f.run("UPDATE miban_aftersale_item_cases SET kind='partial_refund'");
    if (mode === "stock-shortage") f.run("UPDATE miban_limited_sku_state SET stock_qty=0");
    if (mode === "cancelled") f.run("INSERT INTO miban_limited_stock_movements (event_type,order_id,product_key,sku_id,delta_qty,stock_before,stock_after) VALUES('cancel_restock',?,?,?,3,5,8)", [f.orderId, f.productKey, f.skuId]);
    const c = f.context({ direction: "replacement", quantity: mode === "over-approved" ? 2 : 1, tracking: { company: "fiction-carrier", number: mode === "same-tracking" ? "OLDTRACK" : mode === "blank-tracking" ? "" : "NEWTRACK" } });
    await expect(move(f, c)).rejects.toThrow(); expect(f.all("SELECT * FROM miban_inventory_aftersale_movements")).toHaveLength(0);
  });
  it("18位order/case与UUID durable key均精确保留，库存版本不经Number截断", async () => {
    const f = await fixture("9007199254740993123"); f.caseId = "9007199254740993124"; f.setCase();
    f.run("INSERT INTO miban_inventory_versions VALUES(?,?,?)", [f.productKey, f.skuId, "9007199254740993"]);
    expect(await move(f, f.context())).toMatchObject({ version: "9007199254740994" });
    expect(f.all("SELECT order_id,case_id,execution_id FROM miban_inventory_aftersale_movements")[0]).toEqual({ order_id: f.orderId, case_id: f.caseId, execution_id: helperUuid(1) });
  });
  it.each(["durable-corrupt", "movement-insert", "audit-insert", "version-update", "quantity-cas"])("真实D后置 %s 故障全部rollback，不返回伪movementId", async mode => {
    const f = await fixture(); const before = snapshot(f);
    f.tamperDurable = mode === "durable-corrupt"; f.casFailure = mode === "quantity-cas";
    f.failSource = mode === "movement-insert" ? "INSERT INTO miban_inventory_aftersale_movements" : mode === "audit-insert" ? "INSERT INTO miban_inventory_audits" : mode === "version-update" ? "UPDATE miban_inventory_versions" : "";
    await expect(move(f, f.context())).rejects.toThrow(); expect(snapshot(f)).toEqual(before); expect(f.lifecycle).toEqual(["BEGIN", "ROLLBACK"]);
  });
});

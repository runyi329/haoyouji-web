import { describe, expect, it, vi } from "vitest";
// Only DB boundaries are local. Neither execution identity nor current-role guard is mocked.
const boundary = vi.hoisted(() => ({ login: vi.fn(async () => null), open: vi.fn(async () => { throw new Error("REAL_DB_FORBIDDEN"); }) }));
vi.mock("./db", () => ({ getDbTransactionConnection: boundary.open, getDbConnection: boundary.open, getActiveZidingLoginBlock: boundary.login, setCurrentIsGuest: vi.fn() }));
import { captureD17TemplateEvidence, createD17ArchiveService, readD17FrozenOrderLines, readD17HistoryInTransaction, readD17OrderArchiveInTransaction, assertD17OrderEvidenceRetainedInTransaction } from "./miban-architecture-d17";
import { createD17ArchiveRouter } from "./miban-architecture-d17-router";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { resolveMibanProductBasics } from "../shared/miban-product-basics";
import { d17IdSchema } from "../shared/miban-architecture-d17";
const product = resolveMibanProductBasics(mibanLimitedProducts[0]);
const actor = { id: 7, role: "super_admin" }, orderId = "9007199254740993", auditId = "9007199254740995";
function line(overrides: any = {}) {
  return { kind: "limited_product", productKey: product.key, skuId: product.skus[0].id, name: "下单时商品名称", skuName: "成交包装", quantity: 2, quantityPerOrder: 1, unitLabel: "件", netContentText: "真实成交含量",
    productBasicsVersion: 3, productInformationSnapshot: { origin: "成交产地", manufacturer: "成交生产商", secret: "NEVER_LEAK" }, shippingPolicySnapshot: { mode: "collect", coverage: "only", provinces: ["北京市"], text: "下单时运费到付，仅送北京" }, unitPriceCny: "99999999999999999.123456789012345678", lineTotalCny: "99999999999999999.123456789012345678", image: "DO_NOT_OPEN_OLD_IMAGE", receiverPhone: "NEVER_LEAK", templateEvidence: captureD17TemplateEvidence(product, 1800000000123), ...overrides };
}
function fixture(config: any = {}) {
  const state = { role: "super_admin", owner: "7", orderPresent: true, audits: [] as any[], ingredients: [line()], failure: "", missing: false, corrupt: false, ...config };
  const trace: Array<{ sql: string; values: any[]; executor: unknown }> = [];
  const db = {
    beginTransaction: vi.fn(async () => undefined), rollback: vi.fn(async () => undefined), release: vi.fn(),
    async execute(sql: string, values: any[] = []): Promise<any> {
      trace.push({ sql, values, executor: this }); expect(this).toBe(db);
      if (!sql.startsWith("SELECT ")) throw new Error(`READ_ONLY_SQL_FORBIDDEN: ${sql}`);
      if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") return [[{ id: 7, role: state.role }], []];
      if (sql.includes("FROM miban_orders")) {
        if (!state.orderPresent) return [[], []];
        return [[{ id: orderId, user_id: state.owner, ingredients: state.ingredients, ordered_at_ms: "1800000000123" }], []];
      }
      if (/FROM miban_(product_basics_audits|product_listing_audits|inventory_audits|limited_stock_movements)/.test(sql)) {
        expect(values).toContain(product.key);
        if (state.missing) throw Object.assign(new Error("table missing"), { code: "ER_NO_SUCH_TABLE" });
        if (state.failure) throw new Error(state.failure);
        if (state.corrupt) return [{ affectedRows: 0 }, []];
        return [state.audits, []];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
  return { db, state, trace, service: createD17ArchiveService({ connection: async () => db }) };
}
const historyInput = (source = "basics", more = {}) => ({ storefront: "miban-limited", productKey: product.key, source, ...more });
const basicsAudit = (overrides: any = {}) => ({ id: auditId, product_key: product.key, sku_id: null, operator_id: "9007199254740997", request_id: "known-original-request", before_version: "2", after_version: "3", before_json: { productKey: product.key, version: 2, name: "之前", information: { origin: "原产地" }, baseProduct: { image: "NEVER_LEAK" } }, after_json: { productKey: product.key, version: 3, name: "之后", information: { origin: "新产地" } }, legacy_time: "2026-11-01 10:20:00", ...overrides });
describe("D17 real scoped SELECT-only archive", () => {
  it("locks current role on same executor, returns exact before/after and IDs without current template/images", async () => {
    const f = fixture({ audits: [basicsAudit()] }); const result = await f.service.history(actor, historyInput());
    expect(f.trace[0].sql).toBe("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE");
    expect(f.trace.every(t => t.executor === f.db && t.sql.startsWith("SELECT "))).toBe(true);
    expect(f.trace[1].values).toEqual(["miban-limited", product.key, 21]);
    expect(result.audits[0]).toMatchObject({ id: auditId, operatorId: "9007199254740997", before: { name: "之前", version: "2" }, after: { name: "之后", version: "3" }, observedAtMs: null, legacyTime: "2026-11-01 10:20:00", timeState: "legacy_timezone_pending" });
    expect(JSON.stringify(result)).not.toContain("NEVER_LEAK");
    expect(f.db.beginTransaction).toHaveBeenCalledTimes(1); expect(f.db.rollback).toHaveBeenCalledTimes(1); expect(f.db.release).toHaveBeenCalledTimes(1);
  });
  it.each(["parent", "supplier", "admin"])("stale ctx super_admin cannot read history after current role=%s", async role => {
    const f = fixture({ role }); await expect(f.service.history(actor, historyInput())).rejects.toThrow(/授权/);
    expect(f.trace).toHaveLength(1); expect(f.db.rollback).toHaveBeenCalledTimes(1);
  });
  it("role is sourced from locked DB, not a stale lower ctx role", async () => {
    const f = fixture(); await expect(f.service.history({ id: 7, role: "parent" }, historyInput())).resolves.toMatchObject({ actorId: "7" });
  });
  it.each(["basics", "listing", "inventory", "movement"])("%s source missing explicitly unavailable, never empty success", async source => {
    const f = fixture({ missing: true }); expect(await f.service.history(actor, historyInput(source))).toMatchObject({ availability: "unavailable", audits: [], nextBeforeId: null });
    expect(f.trace).toHaveLength(2); expect(f.trace.every(t => t.sql.startsWith("SELECT "))).toBe(true);
  });
  it.each(["basics", "listing", "inventory", "movement"])("%s SQL outage propagates, no fabricated zero", async source => {
    const f = fixture({ failure: "SQL_OUTAGE" }); await expect(f.service.history(actor, historyInput(source))).rejects.toThrow("SQL_OUTAGE");
  });
  it("invalid SQL result fails closed", async () => { const f = fixture({ corrupt: true }); await expect(f.service.history(actor, historyInput())).rejects.toThrow("SQL读取异常"); });
  it("unexpected cross-product persisted row fails closed", async () => { const f = fixture({ audits: [basicsAudit({ product_key: "other" })] }); await expect(f.service.history(actor, historyInput())).rejects.toThrow("范围异常"); });
  it("keyset pagination preserves BigInt ID text and uses one extra row", async () => {
    const f = fixture({ audits: [basicsAudit(), basicsAudit({ id: "9007199254740994" })] });
    const r = await f.service.history(actor, historyInput("basics", { limit: 1, beforeId: "9007199254740996" }));
    expect(r.audits).toHaveLength(1); expect(r.nextBeforeId).toBe(auditId); expect(f.trace[1].values).toEqual(["miban-limited", product.key, "9007199254740996", 2]);
  });
  it("listing preserves both old/new activity and operator", async () => {
    const f = fixture({ audits: [basicsAudit({ before_json: { isActive: true }, after_json: { isActive: false }, sku_id: "original-sku" })] });
    expect((await f.service.history(actor, historyInput("listing"))).audits[0]).toMatchObject({ skuId: "original-sku", before: { isActive: true }, after: { isActive: false }, operatorId: "9007199254740997" });
  });
  it("inventory exposes actual event-time supplier, operator, quantity and epoch", async () => {
    const f = fixture({ audits: [basicsAudit({ supplier_id: "11", event_type: "order_deduct", observed_at_ms: "1800000000123", before_json: { stockQty: 10 }, after_json: { stockQty: 8, version: "5", movementId: auditId, deltaQty: -2 }, legacy_time: null })] });
    const r = await f.service.history(actor, historyInput("inventory")); expect(r.audits[0]).toMatchObject({ supplierId: "11", operatorId: "9007199254740997", before: { stockQty: 10 }, after: { stockQty: 8, version: "5", movementId: auditId }, timeState: "epoch", observedAtMs: 1800000000123 });
  });
  it("legacy movement DATETIME does not guess timezone or invent ownership", async () => {
    const f = fixture({ audits: [{ id: auditId, product_key: product.key, sku_id: "old-sku", operator_id: null, stock_before: 4, stock_after: 7, delta_qty: 3, event_type: "manual_adjust", legacy_time: "2020-11-01 01:00:00" }] });
    expect((await f.service.history(actor, historyInput("movement"))).audits[0]).toMatchObject({ before: { stockQty: 4 }, after: { stockQty: 7, deltaQty: 3 }, operatorId: null, supplierId: null, observedAtMs: null, timeState: "legacy_timezone_pending" }); expect(f.trace[1].sql).not.toContain("UNIX_TIMESTAMP");
  });
  it("owner reads actual order version, shipping, footer and exact 18-place quoted CNY only", async () => {
    const f = fixture({ role: "parent" }); const r = await f.service.orderArchive(actor, { orderId });
    expect(r.orderId).toBe(orderId); expect(r.source).toBe("order_ingredients_only"); expect(r.lines[0]).toMatchObject({ productBasicsVersion: "3", name: "下单时商品名称", information: { origin: "成交产地", manufacturer: "成交生产商" }, shipping: { text: "下单时运费到付，仅送北京" }, lineTotalCny: "99999999999999999.123456789012345678", state: "frozen" });
    expect(JSON.stringify(r)).not.toContain("DO_NOT_OPEN_OLD_IMAGE"); expect(JSON.stringify(r)).not.toContain("NEVER_LEAK");
    expect(f.trace).toHaveLength(2); expect(f.trace[1].sql).toContain("UNIX_TIMESTAMP(createdAt)"); expect(f.trace.every(t => !t.sql.includes("product_basics"))).toBe(true);
  });
  it("current internal role can read another order, no spoofed tenant or supplier parameters", async () => {
    const f = fixture({ owner: "9" }); await expect(f.service.orderArchive(actor, { orderId })).resolves.toMatchObject({ actorId: "7" });
    await expect(f.service.orderArchive(actor, { orderId, supplierId: "11" })).rejects.toThrow();
  });
  it.each(["parent", "supplier", "admin"])("another buyer archive forbidden even with stale admin ctx: %s", async role => {
    const f = fixture({ role, owner: "9" }); await expect(f.service.orderArchive(actor, { orderId })).rejects.toThrow(/授权/);
  });
  it("missing order forbidden without leaking existence/detail", async () => { const f = fixture({ orderPresent: false }); await expect(f.service.orderArchive(actor, { orderId })).rejects.toThrow(/授权/); });
  it("legacy absent footer/template remains pending, never substituted with current catalogue", async () => {
    const f = fixture({ ingredients: [line({ productBasicsVersion: undefined, productInformationSnapshot: undefined, shippingPolicySnapshot: undefined, templateEvidence: undefined })] });
    const r = await f.service.orderArchive(actor, { orderId }); expect(r.state).toBe("pending"); expect(r.lines[0]).toMatchObject({ productBasicsVersion: null, information: null, shipping: null, templateEvidence: null }); expect(r.lines[0].limitations.join()).toContain("不使用当前");
  });
  it("existing footer without old image version honestly marks unrestoreable evidence", () => {
    const r = readD17FrozenOrderLines([line({ templateEvidence: undefined })]); expect(r[0].state).toBe("pending"); expect(r[0].limitations.join()).toContain("无法证明旧海报可还原");
  });
  it("missing net content does not falsely claim complete frozen specification", () => {
    const r = readD17FrozenOrderLines([line({ netContentText: undefined })]); expect(r[0].state).toBe("pending"); expect(r[0].limitations.join()).toContain("净含量未完整冻结");
  });
  it("product audit converts only original price snapshots to 18-place BigInt decimal text", async () => {
    const price = "99999999999999999.123456789012345678";
    const f = fixture({ audits: [basicsAudit({ before_json: { skus: [{ id: "s", priceCny: price }] }, after_json: { skus: [{ id: "s", priceCny: "12.5" }] } })] });
    const result = await f.service.history(actor, historyInput());
    expect(result.audits[0].before.skus).toEqual([{ id: "s", priceCny: price }]); expect(result.audits[0].after.skus).toEqual([{ id: "s", priceCny: "12.5" }]);
  });
  it("corrupt persisted shipping is not silently repaired", () => { expect(() => readD17FrozenOrderLines([line({ shippingPolicySnapshot: { mode: "free" } })])).toThrow(); });
  it("unexpected material format/digest rejects rather than rendering old URL", () => { expect(() => readD17FrozenOrderLines([line({ templateEvidence: { format: "remote-image", url: "OLD" } })])).toThrow(); });
  it("borrowed executor functions never own transactions", async () => {
    const f = fixture(); await readD17HistoryInTransaction(f.db, actor, historyInput()); await readD17OrderArchiveInTransaction(f.db, actor, { orderId });
    expect(f.db.beginTransaction).not.toHaveBeenCalled(); expect(f.db.rollback).not.toHaveBeenCalled(); expect(f.db.release).not.toHaveBeenCalled();
  });
  it("rollback failure prevents response and still releases physical connection", async () => {
    const f = fixture(); f.db.rollback.mockRejectedValueOnce(new Error("ROLLBACK_UNKNOWN")); await expect(f.service.orderArchive(actor, { orderId })).rejects.toThrow("ROLLBACK_UNKNOWN"); expect(f.db.release).toHaveBeenCalledTimes(1);
  });
  it("default connection cannot escape isolated DB boundary", async () => { await expect(createD17ArchiveService().history(actor, historyInput())).rejects.toThrow("REAL_DB_FORBIDDEN"); });
  it.each(["0", "01", "18446744073709551616", "1e3", "-1"])("invalid ID %s rejected", bad => { expect(d17IdSchema.safeParse(bad).success).toBe(false); });
});
describe("D17 retention and metadata only", () => {
  it("freezes reference digests without mutating product or claiming content archived", () => {
    const before = JSON.stringify(product), evidence = captureD17TemplateEvidence(product, 1800000000123);
    expect(evidence).toMatchObject({ contentArchived: false, capturedAtMs: 1800000000123 }); expect(evidence.templateDigest).toMatch(/^[a-f0-9]{64}$/); expect(evidence.materialReferencesDigest).toMatch(/^[a-f0-9]{64}$/); expect(JSON.stringify(product)).toBe(before); expect(JSON.stringify(evidence)).not.toContain("http");
  });
  it("reference change yields a new digest; no fetching/storage/network API", () => {
    const changed = structuredClone(product); changed.skus[0].image = "metadata-only-changed-reference";
    const old = captureD17TemplateEvidence(product, 1800000000000), next = captureD17TemplateEvidence(changed, 1800000000000);
    expect(next.materialReferencesDigest).not.toBe(old.materialReferencesDigest); expect(next.templateDigest).toBe(old.templateDigest);
  });
  it("actual limited order evidence prevents arbitrary hard delete on same executor", async () => {
    const f = fixture(); await expect(assertD17OrderEvidenceRetainedInTransaction(f.db, orderId)).rejects.toThrow("不能直接删除"); expect(f.trace[0].sql).toContain("FOR SHARE"); expect(f.db.beginTransaction).not.toHaveBeenCalled();
  });
  it.each([null, "bad-json", {}])("corrupt order ingredients fail closed for retention: %j", async ingredients => { const f = fixture({ ingredients }); await expect(assertD17OrderEvidenceRetainedInTransaction(f.db, orderId)).rejects.toThrow(); });
  it("evidence-free ordinary rice unchanged, never modifies rice/team rules", async () => { const f = fixture({ ingredients: [{ kind: "rice", name: "普通米" }] }); await expect(assertD17OrderEvidenceRetainedInTransaction(f.db, orderId)).resolves.toBeUndefined(); });
});
describe("D17 router keeps real identity middleware", () => {
  const ctx = (extra = {}) => ({ user: { id: 7, role: "super_admin" }, req: {}, res: {}, ...extra }) as any;
  it.each([{}, { realUser: { id: 8 } }, { isViewingAs: true }])("unauthorized/impersonated request blocks before transaction: %j", async extra => {
    const f = fixture(); const factory = vi.fn(async () => f.db); const caller = createD17ArchiveRouter({ connection: factory }).createCaller(ctx(Object.keys(extra).length ? extra : { user: null }));
    await expect(caller.orderArchive({ orderId })).rejects.toThrow(); expect(factory).not.toHaveBeenCalled(); expect(f.trace).toHaveLength(0);
  });
  it("authenticated real router runs actual locked owner guard and no mutation route", async () => {
    const f = fixture({ role: "parent" }); const r = createD17ArchiveRouter({ connection: async () => f.db });
    await expect(r.createCaller(ctx()).orderArchive({ orderId })).resolves.toMatchObject({ orderId, actorId: "7" });
    expect(Object.keys(r._def.procedures).sort()).toEqual(["history", "orderArchive"]); expect(f.trace[0].sql).toContain("FOR SHARE");
  });
});

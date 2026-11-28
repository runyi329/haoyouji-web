import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readMibanD39ReorderDraftInTransaction, getMibanD39ReorderDraft, type MibanD39Executor } from "./miban-architecture-d39-reorder";
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import { supplierCatalog } from "../shared/miban-supplier";
import { mibanD39Price, mibanD39PriceChanged } from "../shared/miban-architecture-d39-reorder";
import { assertMibanExecutionIdentity } from "./miban-execution-identity";
const templates = supplierCatalog().products.filter(p => p.status === "on_sale");
const product = mibanLimitedProducts.find(p => p.key === templates[0].productKey)!;
const sku = product.skus.find(s => s.active)!;
const now = 1795827600000;
const profile = { legalName: "D39虚构隔离商家", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "虚构测试地址",
  qualifications: [], qualificationsNotApplicableReason: "虚构测试核验", reviewStatus: "approved", reviewNote: null,
  aftersalesContact: { name: "虚构联系人", phone: "12345", email: null, serviceHours: "测试" } };
function snapshot(overrides = {}) { return { kind: "limited_product", productKey: product.key, skuId: sku.id, skuName: sku.name,
  quantity: 1, quantityPerOrder: sku.quantityPerOrder, unitLabel: sku.unitLabel, netContentText: sku.netContentText,
  ...(sku.fruitCountPerUnit ? { fruitCountPerUnit: sku.fruitCountPerUnit } : {}), unitPriceCny: sku.priceCny, productBasicsVersion: 0, ...overrides }; }
function fixture(options: { owner?: boolean; user?: boolean; lines?: unknown; stock?: unknown; active?: number; assigned?: boolean; approved?: boolean; failStock?: boolean; products?: LimitedProduct[] } = {}) {
  const statements: string[] = [];
  const db: MibanD39Executor = { async execute(sql, values = []) {
    statements.push(sql);
    if (!/^SELECT\s/i.test(sql)) throw new Error("non-read SQL forbidden");
    if (sql.includes("FROM users")) return [options.user === false ? [] : [{ id: 7, role: "user" }], []];
    if (sql.includes("FROM miban_orders")) { expect(values[1]).toBe(7); expect(typeof values[0]).toBe("string"); return [options.owner === false ? [] : [{ id: String(values[0]), ingredients: JSON.stringify(options.lines ?? [snapshot()]) }], []]; }
    if (sql.includes("miban_supplier_series")) return [options.assigned === false ? [] : [{ supplierId: "9007199254740993" }], []];
    if (sql.includes("miban_suppliers")) return [[{ active: options.active ?? 1 }], []];
    if (sql.includes("miban_merchant_profiles")) return [[{ version: 1, profileJson: { ...profile, reviewStatus: options.approved === false ? "pending" : "approved" }, reviewedBy: 9, reviewedAt: now - 1 }], []];
    if (sql.includes("miban_limited_sku_state")) { if (options.failStock) throw Object.assign(new Error("SQL fail"), { code: "ECONNRESET" }); return [[{ is_active: 1, stock_qty: options.stock === undefined ? 100 : options.stock }], []]; }
    throw new Error(`unexpected fixture SQL ${sql}`);
  } };
  const reader = async (executor: MibanD39Executor) => { expect(executor).toBe(db); return options.products ?? [product]; };
  return { statements, db, read: () => readMibanD39ReorderDraftInTransaction(db, { id: 7 }, { orderIds: ["9007199254740995"] }, reader, now) };
}
describe("D39 read-only reorder draft with existing identity guard", () => {
  it("locks current user first, owner order second, same executor; only SELECT and no old address/payment", async () => {
    const f = fixture(); const result = await f.read();
    expect(f.statements[0]).toContain("FROM users"); expect(f.statements[0]).toContain("FOR SHARE");
    expect(f.statements[1]).toContain("AND userId=?"); expect(f.statements.every(s => /^SELECT\s/.test(s))).toBe(true);
    expect(result.lines[0].state).toBe("ready"); expect(result.lines[0].supplierId).toBe("9007199254740993");
    expect(result.sourceOrderIds).toEqual(["9007199254740995"]); expect(result.requiresAddressSelection).toBe(true); expect(result.requiresNewPaymentConfirmation).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/receiverAddress|receiverPhone|quoteToken|paymentAssets|walletPayments/);
  });
  it("current user removal blocks before private order SQL", async () => {
    const f = fixture({ user: false }); await expect(f.read()).rejects.toThrow("本人账户权限不可用"); expect(f.statements).toHaveLength(1);
  });
  it("cross-owner order rejected even when context has existing identity", async () => {
    const f = fixture({ owner: false }); await expect(f.read()).rejects.toThrow("仅能复购本人订单"); expect(f.statements).toHaveLength(2);
  });
  it("identity代入 is rejected by the original guard, not mocked", () => {
    expect(() => assertMibanExecutionIdentity({ user: { id: 7 }, realUser: { id: 8 } })).toThrow("不支持身份代入");
    expect(() => assertMibanExecutionIdentity({ user: { id: 7 }, isViewingAs: true })).toThrow("不支持身份代入");
  });
  it("replay rereads current user and source, no wallet/stock writes and no second payment", async () => {
    const f = fixture(); const a = await f.read(); const b = await f.read(); expect(a).toEqual(b);
    expect(f.statements.filter(s => s.includes("FROM users"))).toHaveLength(2); expect(f.statements.every(s => /^SELECT\s/.test(s))).toBe(true);
    expect(f.statements.join(" ")).not.toMatch(/INSERT|UPDATE|DELETE|CREATE|wallet|balance|coupon/i);
  });
  it("price/spec/version changes are per-line notices, exact stable SKU retained", async () => {
    const f = fixture({ lines: [snapshot({ unitPriceCny: "0.100000000000000001", netContentText: "历史规格", productBasicsVersion: 8 })] });
    const line = (await f.read()).lines[0]; expect(line.skuId).toBe(sku.id); expect(line.notices.join(" ")).toMatch(/单价变化/); expect(line.notices.join(" ")).toMatch(/规格已变化/); expect(line.notices.join(" ")).toMatch(/版本变化/);
  });
  it.each([null, 0, "bad", -2])("unknown/insufficient stock %s explicitly reselects", async stock => {
    const line = (await fixture({ stock }).read()).lines[0]; expect(line.state).toBe("reselect"); expect(line.notices.join(" ")).toMatch(/库存/);
  });
  it("valid declared unlimited stock is distinct from unknown", async () => {
    const line = (await fixture({ stock: -1 }).read()).lines[0]; expect(line.stockQty).toBe(-1); expect(line.notices.join(" ")).toMatch(/不限量/); expect(line.state).toBe("ready");
  });
  it("DIY and no snapshot never infer catalog identity", async () => {
    const a = (await fixture({ lines: [{ name: product.detail.title, weightJin: 2 }] }).read()).lines[0]; expect(a.state).toBe("reselect"); expect(a.productKey).toBeNull(); expect(a.notices.join(" ")).toMatch(/DIY/);
    const b = (await fixture({ lines: [] }).read()).lines[0]; expect(b.notices.join(" ")).toMatch(/缺可信/);
  });
  it.each([{ assigned: false }, { active: 0 }, { approved: false }])("untrusted current seller %o blocks", async opts => {
    const line = (await fixture(opts).read()).lines[0]; expect(line.state).toBe("reselect"); expect(line.notices.join(" ")).toMatch(/商家/);
  });
  it("SKU not found and over-limit quantity explicitly reselect without substitution/clamping", async () => {
    const missing = (await fixture({ lines: [snapshot({ skuId: "missing" })] }).read()).lines[0]; expect(missing.state).toBe("reselect"); expect(missing.skuId).toBe("missing");
    const excess = (await fixture({ lines: [snapshot({ quantity: sku.maxPurchaseQty + 1 })] }).read()).lines[0]; expect(excess.state).toBe("reselect"); expect(excess.quantity).toBe(sku.maxPurchaseQty + 1);
  });
  it("stock SQL error never becomes zero or readiness", async () => { await expect(fixture({ failStock: true }).read()).rejects.toThrow("SQL fail"); });
  it("18-digit price comparison never passes through Number", () => {
    expect(mibanD39PriceChanged("1.000000000000000001", "1.000000000000000002")).toBe(true); expect(mibanD39Price("0.000000000000000001")).toBe("0.000000000000000001");
  });
  it("fail-closed wrapper cannot obtain DB in isolated environment", async () => { await expect(getMibanD39ReorderDraft({ id: 7 }, { orderIds: ["1"] })).rejects.toThrow("隔离预览"); });
  it("integration patch mounts guarded query and reuses real persisted cart without createCartOrder call", () => {
    const patch = readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D39-integration.patch", "utf8");
    expect(patch).toContain("mibanReorder: mibanD39ReorderRouter"); expect(patch).toContain("setItems(next)"); expect(patch).toContain("existing STORAGE_KEY effect");
    expect(patch).toContain("setSelectedAddress(null)"); expect(patch).toContain("d39RequiresAddressSelection ||");
    const added = patch.split("\n").filter(l => l.startsWith("+") && !l.startsWith("+++")).join("\n"); expect(added).not.toMatch(/createCartOrder|\.mutate\(|\.mutateAsync\(/);
  });
});

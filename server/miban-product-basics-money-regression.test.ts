import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { TRPCError } from "@trpc/server";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { toProductBasicsSku, type ProductBasicsPatch, type ProductShippingPolicy } from "../shared/miban-product-basics";
import type { Rule } from "../shared/miban-benefits";

// Import real services, but all connections fail closed unless this file injects its in-memory DB.
const holder = vi.hoisted(() => ({ db: null as any }));
vi.mock("./db", () => ({
  getDbConnection: vi.fn(async () => { if (!holder.db) throw new Error("Real DB forbidden"); return holder.db; }),
  getDbTransactionConnection: vi.fn(async () => { throw new Error("No money transaction connection permitted in this read-only fixture"); }),
}));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "money-regression-test-only-signing-key-20261128" } }));
import { ensureMibanProductBasicsInfrastructure, getResolvedMibanLimitedProduct, getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { getMibanBenefitQuote, assertMibanBenefitQuote, readMibanBenefitsCatalog } from "./miban-benefits";
import { assertMibanProductBasicsCheckout, assertMibanProductShippingForCheckout, mibanProductBasicsOrderSnapshot } from "./miban-product-basics-checkout";

const STORE = "miban-limited";
const KEY = "midaniang-classic-rice-gift";
const base = mibanLimitedProducts.find(p => p.key === KEY)!;
const SKU = base.skus[0].id;
const items = [{ productKey: KEY, skuId: SKU, quantity: 1 }];
class ReadOnlyMoneyDB {
  calls: Array<{ sql: string; values: any[] }> = [];
  basics: Array<{ product_key: string; version: number; override_json: string }> = [];
  rules: any[] = [];
  states = mibanLimitedProducts.flatMap(p => p.skus.map(s => ({ product_key: p.key, sku_id: s.id, is_active: 1, stock_qty: 1000 })));
  release() {}
  async execute(sql: string, values: any[] = []) {
    this.calls.push({ sql, values });
    if (sql.startsWith("CREATE TABLE") && sql.includes("miban_benefit_")) return [{ affectedRows: 0 }];
    // Any order, wallet, stock or basics write is an immediate test failure.
    if (!sql.startsWith("SELECT ")) throw new Error(`Business write forbidden: ${sql}`);
    if (sql.includes("FROM miban_product_basics")) {
      expect(values).toEqual([STORE]);
      return [structuredClone(this.basics)];
    }
    if (sql.includes("FROM miban_limited_sku_state")) return [structuredClone(this.states)];
    if (sql.includes("FROM miban_benefit_rules")) {
      expect(values).toEqual([STORE, 7]); return [structuredClone(this.rules)];
    }
    throw new Error(`Unexpected test SQL: ${sql}`);
  }
  overlay(patch: ProductBasicsPatch, version = 1) {
    this.basics = [{ product_key: KEY, version, override_json: JSON.stringify(patch) }];
  }
  rule(patch: Partial<Rule>) {
    const r: Rule = { id: "benefit", userId: "7", kind: "rate", name: "离线八折", scope: "all", targets: [],
      value: 8, threshold: 0, starts: "2026-01-01", ends: "2026-12-31", unlimited: true,
      maxUses: 0, uses: 0, state: "active", note: "内部", created: "2026-01-01", version: 1, ...patch };
    this.rules = [{ id: r.id, user_id: 7, kind: r.kind, state: r.state, starts: r.starts, ends: r.ends,
      unlimited: Number(r.unlimited), max_uses: r.maxUses, uses: r.uses, version: r.version, rule_json: JSON.stringify(r) }];
  }
}
let db: ReadOnlyMoneyDB;
beforeEach(() => {
  db = new ReadOnlyMoneyDB(); holder.db = db; delete process.env.JWT_SECRET;
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-28T10:00:00+08:00"));
});
afterEach(() => { vi.useRealTimers(); holder.db = null; });
const editSkus = (patch: object) => base.skus.map((s, index) => ({ ...toProductBasicsSku(s), ...(index === 0 ? patch : {}) }));
const edits: Array<[string, ProductBasicsPatch]> = [
  ["改价", { skus: editSkus({ priceCny: 229.01 }) }],
  ["改名字", { name: "新标题不改品牌海报" }],
  ["改规格名字和净含量", { skus: editSkus({ name: "新规格", netContentText: "新净含量" }) }],
  ["只改发货地", { information: { dispatchLocation: "浙江省杭州市" } }],
  ["只改运费模板", { shipping: { mode: "collect", coverage: "all", provinces: [] } }],
  ["只改地区", { shipping: { mode: "inherit", coverage: "only", provinces: ["浙江省"] } }],
];

describe("商品基础资料 × 优惠/资金真实service只读回归", () => {
  it.each(edits)("%s：旧签名quote失效，事务内旧资料拒绝，重新确认才允许", async (_label, patch) => {
    const prepared = await getResolvedMibanLimitedProduct(KEY, db);
    const before = await getMibanBenefitQuote(7, items);
    db.overlay(patch);
    await expect(assertMibanBenefitQuote(db, 7, items, "once", before.quoteToken)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(assertMibanProductBasicsCheckout(db, [prepared!], "浙江省杭州市离线地址", true)).rejects.toMatchObject({ code: "CONFLICT" });
    const current = await getResolvedMibanLimitedProduct(KEY, db);
    const refreshed = await getMibanBenefitQuote(7, items);
    await expect(assertMibanBenefitQuote(db, 7, items, "once", refreshed.quoteToken)).resolves.toEqual(refreshed.result);
    await expect(assertMibanProductBasicsCheckout(db, [current!], "浙江省杭州市离线地址", true)).resolves.toBeUndefined();
    expect(db.calls.filter(c => !c.sql.startsWith("SELECT ") && !c.sql.startsWith("CREATE TABLE"))).toEqual([]);
    expect(db.rules).toEqual([]);
  });

  it("内容及金额完全相同但version递增仍废弃旧quote，不能靠金额相等绕过", async () => {
    db.overlay({ name: "同样内容" });
    const quote = await getMibanBenefitQuote(7, items);
    db.basics[0].version = 2;
    await expect(assertMibanBenefitQuote(db, 7, items, "once", quote.quoteToken)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getMibanBenefitQuote(7, items)).result).toEqual(quote.result);
  });

  it.each(["once", "annual"] as const)("%s报价实际使用覆盖价整数分，而非模板价或浏览器价格", async mode => {
    db.overlay({ skus: editSkus({ priceCny: 229.01 }) });
    db.rule({});
    const q = await getMibanBenefitQuote(7, items, mode);
    const factor = mode === "annual" ? 12 : 1;
    expect(q.result.originalCents).toBe(22901 * factor);
    expect(q.result.lines[0].quantity).toBe(factor);
    expect(q.result.savedCents + q.result.totalCents).toBe(q.result.originalCents);
    await expect(assertMibanBenefitQuote(db, 7, items, mode, q.quoteToken)).resolves.toEqual(q.result);
  });

  it("新SKU保留新ID：单SKU权益不误绑来源SKU，全商品权益覆盖新SKU", async () => {
    const newId = "money-regression-new-package";
    db.overlay({ skus: [...base.skus.map(toProductBasicsSku), { ...toProductBasicsSku(base.skus[0]),
      id: newId, sourceSkuId: SKU, name: "新增套餐", priceCny: 100, active: true }] });
    db.states.push({ product_key: KEY, sku_id: newId, is_active: 1, stock_qty: 100 });
    const catalog = await readMibanBenefitsCatalog(db);
    expect(catalog.find(p => p.productKey === KEY)!.skus.map(s => s.id)).toContain(`limited:${KEY}:${newId}`);
    db.rule({ scope: "sku", targets: [`limited:${KEY}:${SKU}`] });
    const cart = [{ productKey: KEY, skuId: newId, quantity: 1 }];
    const single = await getMibanBenefitQuote(7, cart);
    expect(single.result.totalCents).toBe(10000);
    expect(single.result.consumedRuleIds).toEqual([]);
    db.rule({ scope: "product", targets: [`limited:${KEY}`] });
    const product = await getMibanBenefitQuote(7, cart);
    expect(product.result.totalCents).toBe(8000);
    expect(product.result.consumedRuleIds).toEqual(["benefit"]);
    const resolved = await getResolvedMibanLimitedProduct(KEY, db);
    expect(resolved!.skus.find(s => s.id === newId)!.sourceSkuId).toBe(SKU);
  });

  it("新增SKU未配置库存状态时不可售，不继承sourceSKU不限库存或优惠可售状态", async () => {
    const id = "money-unconfigured-sku";
    db.overlay({ skus: [...base.skus.map(toProductBasicsSku), { ...toProductBasicsSku(base.skus[0]), id,
      sourceSkuId: SKU, name: "尚未运营上架", active: true }] });
    const catalog = await readMibanBenefitsCatalog(db);
    expect(catalog.find(p => p.productKey === KEY)!.skus.find(s => s.skuId === id)).toMatchObject({ active: false, available: false, stock: null });
    await expect(getMibanBenefitQuote(7, [{ productKey: KEY, skuId: id, quantity: 1 }])).rejects.toThrow();
  });

  it("资料校验锁优先于库存及优惠规则，实际锁查询只有SELECT，不在钱包事务做DDL", async () => {
    const prepared = await getResolvedMibanLimitedProduct(KEY, db);
    const q = await getMibanBenefitQuote(7, items);
    db.calls = [];
    await assertMibanProductBasicsCheckout(db, [prepared!], "浙江省杭州市离线地址");
    await assertMibanBenefitQuote(db, 7, items, "once", q.quoteToken);
    expect(db.calls[0].sql).toMatch(/FROM miban_product_basics .*FOR UPDATE$/);
    expect(db.calls.every(c => c.sql.startsWith("SELECT ") && c.sql.endsWith("FOR UPDATE"))).toBe(true);
    const firstStock = db.calls.findIndex(c => c.sql.includes("FROM miban_limited_sku_state"));
    const firstRule = db.calls.findIndex(c => c.sql.includes("FROM miban_benefit_rules"));
    expect(firstStock).toBeGreaterThan(0); expect(firstRule).toBeGreaterThan(0);
  });

  it("原下单基础资料/配送/价格快照不被后来编辑重写", async () => {
    db.overlay({ name: "原购买标题", information: { dispatchLocation: "原发货地" }, shipping: { mode: "free", coverage: "all", provinces: [] } });
    const old = await getResolvedMibanLimitedProduct(KEY, db);
    const historical = { name: old!.detail.title, skuName: old!.skus[0].name, unitPriceCny: old!.skus[0].priceCny, ...mibanProductBasicsOrderSnapshot(old!) };
    const original = structuredClone(historical);
    db.overlay({ name: "新购买标题", information: { dispatchLocation: "新发货地" }, shipping: { mode: "collect", coverage: "all", provinces: [] }, skus: editSkus({ priceCny: 999 }) }, 2);
    const current = await getResolvedMibanLimitedProduct(KEY, db);
    expect(current!.detail.title).not.toBe(old!.detail.title);
    expect(current!.skus[0].priceCny).toBe(999);
    expect(historical).toEqual(original);
    expect(historical).toMatchObject({ productBasicsVersion: 1, productInformationSnapshot: { dispatchLocation: "原发货地" }, shippingPolicySnapshot: { mode: "free" } });
  });
});

describe("真实checkout配送安全校验，不使用无条件noop", () => {
  async function shipping(policy: ProductShippingPolicy) {
    db.overlay({ shipping: policy });
    return (await getResolvedMibanLimitedProduct(KEY, db))!;
  }
  it("到付必须明确确认且报价只含商品款，无额外钱包运费", async () => {
    const p = await shipping({ mode: "collect", coverage: "all", provinces: [] });
    expect(() => assertMibanProductShippingForCheckout(p, "浙江省杭州市离线地址")).toThrow("已知晓运费到付");
    expect(() => assertMibanProductShippingForCheckout(p, "浙江省杭州市离线地址", true)).not.toThrow();
    await expect(assertMibanProductBasicsCheckout(db, [p], "浙江省杭州市离线地址", false)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect((await getMibanBenefitQuote(7, items)).result.totalCents).toBe(base.skus[0].priceCny * 100);
    expect(p.productBasics!.shippingText).toContain("运费收货时向承运商另付");
  });
  it.each([
    ["only", "浙江省杭州市", true], ["only", "广东省广州市", false],
    ["exclude", "浙江省杭州市", false], ["exclude", "广东省广州市", true],
    ["only", "杭州市浙江省", false], ["exclude", "杭州市浙江省", false],
    ["only", "浙江杭州", false], ["exclude", "无法识别地址", false],
  ] as const)("%s地区 %s => %s，省份只能从规范前缀匹配", async (coverage, address, allowed) => {
    const p = await shipping({ mode: "free", coverage, provinces: ["浙江省"] });
    if (allowed) await expect(assertMibanProductBasicsCheckout(db, [p], address)).resolves.toBeUndefined();
    else await expect(assertMibanProductBasicsCheckout(db, [p], address)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.calls.every(c => c.sql.startsWith("SELECT "))).toBe(true);
  });
  it("任一合单商品不支持地区整单拒绝，不能只检查首条", async () => {
    const restricted = await shipping({ mode: "free", coverage: "only", provinces: ["浙江省"] });
    const other = (await getResolvedMibanLimitedProducts(db)).find(p => p.status === "on_sale" && p.key !== KEY)!;
    await expect(assertMibanProductBasicsCheckout(db, [other, restricted], "广东省广州市离线地址", true)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

// No business module import: isolate only the actual initializer/legacy reader declarations.
const mibanSource = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const mibanAst = ts.createSourceFile("miban.ts", mibanSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
function isolatedFunction(name: string, bindings: Record<string, unknown>, prefix = "") {
  const declaration = mibanAst.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  if (!declaration) throw new Error(`Missing isolated actual function ${name}`);
  const js = ts.transpileModule(`${prefix}\n${declaration.getText(mibanAst)}\n${name};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new vm.Script(js).runInContext(vm.createContext({ exports: {}, ...bindings }, { codeGeneration: { strings: false, wasm: false } }), { timeout: 1000 });
}

describe("真实库存初始化和旧订单读取AST安全回归", () => {
  it("基础设施在库存初始化前；新SKU seed 0/0，原SKU仍为-1，重复初始化不重置管理员库存", async () => {
    const newId = "money-seed-new-sku";
    db.overlay({ skus: [...base.skus.map(toProductBasicsSku), { ...toProductBasicsSku(base.skus[0]), id: newId,
      sourceSkuId: SKU, name: "新增可选规格", active: true }] });
    const calls: Array<{ sql: string; values: any[] }> = [];
    const stock = new Map<string, { active: number; stock: number }>();
    stock.set(`${KEY}:${SKU}`, { active: 1, stock: 7 }); // existing operator-managed row must survive INSERT IGNORE
    const executor = {
      release() {},
      async execute(raw: string, values: any[] = []): Promise<any> {
        const sql = raw.replace(/\s+/g, " ").trim(); calls.push({ sql, values });
        if (/^(CREATE TABLE|ALTER TABLE)/.test(sql)) return [{ affectedRows: 0 }];
        if (sql.includes("FROM miban_product_basics")) return db.execute(sql, values);
        if (sql.startsWith("INSERT IGNORE INTO miban_limited_category_commission_state")) return [{ affectedRows: 1 }];
        if (sql.startsWith("INSERT IGNORE INTO miban_limited_sku_state")) {
          const key = `${values[0]}:${values[1]}`;
          if (!stock.has(key)) stock.set(key, { active: values[2], stock: values[3] });
          return [{ affectedRows: 1 }];
        }
        throw new Error(`Unexpected initializer SQL: ${sql}`);
      },
    };
    holder.db = executor;
    const initialize = isolatedFunction("ensureLimitedProductManagementTables", {
      ensureMibanProductBasicsInfrastructure, getDbConnection: async () => executor,
      getResolvedMibanLimitedProducts, mibanLimitedProducts, TRPCError,
    }, "let limitedProductManagementSchemaReady = false; let limitedProductManagementSchemaPromise = null;");
    await initialize();
    expect(calls[0].sql).toMatch(/^CREATE TABLE IF NOT EXISTS miban_product_basics /);
    const writes = calls.filter(c => c.sql.startsWith("INSERT IGNORE INTO miban_limited_sku_state"));
    expect(writes.find(c => c.values[0] === KEY && c.values[1] === newId)!.values).toEqual([KEY, newId, 0, 0]);
    expect(writes.find(c => c.values[0] === KEY && c.values[1] === SKU)!.values).toEqual([KEY, SKU, 0, 0]);
    // INSERT IGNORE preserves existing explicit state; missing static SKU is now fail-closed too.
    expect(stock.get(`${KEY}:${SKU}`)).toEqual({ active: 1, stock: 7 });
    expect(stock.get(`${KEY}:${newId}`)).toEqual({ active: 0, stock: 0 });
    const draftKeys = mibanLimitedProducts.filter(p => p.status !== "on_sale").map(p => p.key);
    expect(writes.every(c => !draftKeys.includes(c.values[0]))).toBe(true);
    stock.set(`${KEY}:${newId}`, { active: 1, stock: 9 });
    await initialize();
    expect(stock.get(`${KEY}:${newId}`)).toEqual({ active: 1, stock: 9 });
    expect(calls.every(c => /^(SELECT |CREATE TABLE|ALTER TABLE|INSERT IGNORE INTO miban_limited_)/.test(c.sql))).toBe(true);
  });

  it("历史无快照行仍合并数量且新增字段undefined，已有名字/规格/单位快照优先而不查新目录", () => {
    const read = isolatedFunction("readLimitedProductLines", {});
    const row = { kind: "limited_product", productKey: KEY, skuId: SKU, quantity: 1 };
    // VM object prototypes differ by realm; structuredClone preserves undefined own fields.
    expect(structuredClone(read({ ingredients: JSON.stringify([row, { ...row, quantity: 2 }]) }))).toStrictEqual([
      { productKey: KEY, skuId: SKU, quantity: 3, name: undefined, skuName: undefined, unitLabel: undefined },
    ]);
    expect(structuredClone(read({ ingredients: JSON.stringify([
      { ...row, name: "下单标题", skuName: "下单规格", unitLabel: "盒" },
      { ...row, name: "后来的名字", skuName: "后来的规格", unitLabel: "箱", quantity: 2 },
      { ...row, kind: "diy", quantity: 999 }, { ...row, quantity: 0 },
    ]) }))).toStrictEqual([
      { productKey: KEY, skuId: SKU, quantity: 3, name: "下单标题", skuName: "下单规格", unitLabel: "盒" },
    ]);
    expect(read({ ingredients: "not-json" })).toEqual([]);
    expect(read({ ingredients: "{}" })).toEqual([]);
  });
});

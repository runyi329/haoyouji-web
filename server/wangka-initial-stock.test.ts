import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import * as initialStock from "./wangka-initial-stock";
import type { WangkaInitialStockConnection } from "./wangka-initial-stock";

const productKey = "wangka-granatapet-surf-turf";
const skuId = "surf-turf-beef-seafood-200g";
const target = { productKey, skuId, isActive: true };
type SkuState = {
  productKey: string; skuId: string; isActive: number;
  stock: number; commission: number; updatedBy: number | null;
};
type Movement = {
  productKey: string; skuId: string; event: string; delta: number;
  before: number; after: number; orderId: null; operator: null; note: string;
};
type Failure = "begin" | "sku" | "audit" | "commit-before" | "commit-after";

// 只实现现有 conn 接口；无网络、无数据库模块、无 DDL/钱包/订单执行能力。
function fixture(existing?: SkuState, failure?: Failure) {
  let state = { rows: existing ? [structuredClone(existing)] : [] as SkuState[], audits: [] as Movement[] };
  let snapshot: typeof state | undefined;
  let failAt = failure;
  let rollbackFails = false;
  let resultOverride: { value: unknown } | undefined;
  const error = new Error(`injected ${failure}`);
  const calls: { sql: string; values: unknown[] }[] = [];
  const events: string[] = [];
  const conn = {
    beginTransaction: vi.fn(async () => {
      events.push("begin");
      if (failAt === "begin") throw error;
      snapshot = structuredClone(state);
    }),
    execute: vi.fn(async (sql: string, values: unknown[]) => {
      calls.push({ sql, values });
      const normalized = sql.replace(/\s+/g, " ").trim();
      if (normalized.startsWith("INSERT IGNORE INTO miban_limited_sku_state")) {
        events.push("sku");
        if (failAt === "sku") throw error;
        expect(normalized).toBe("INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty, commission_enabled, updated_by) VALUES (?, ?, ?, 1000, 0, NULL)");
        expect(values).toHaveLength(3);
        const found = state.rows.some(row => row.productKey === values[0] && row.skuId === values[1]);
        if (!found) state.rows.push({ productKey: values[0] as string, skuId: values[1] as string, isActive: values[2] as number, stock: 1000, commission: 0, updatedBy: null });
        return [{ affectedRows: resultOverride ? resultOverride.value : found ? 0 : 1 }, []];
      }
      if (normalized.startsWith("INSERT INTO miban_limited_stock_movements")) {
        events.push("audit");
        expect(normalized).toBe("INSERT INTO miban_limited_stock_movements (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note) VALUES (?, ?, 'manual_adjust', 1000, 0, 1000, NULL, NULL, ?)");
        expect(values).toHaveLength(3);
        state.audits.push({ productKey: values[0] as string, skuId: values[1] as string, event: "manual_adjust", delta: 1000, before: 0, after: 1000, orderId: null, operator: null, note: values[2] as string });
        if (failAt === "audit") throw error;
        return [{ affectedRows: 1 }, []];
      }
      throw new Error(`FORBIDDEN SQL: ${sql}`);
    }),
    commit: vi.fn(async () => {
      events.push("commit");
      if (failAt === "commit-before") throw error;
      snapshot = undefined;
      if (failAt === "commit-after") throw error;
    }),
    rollback: vi.fn(async () => {
      events.push("rollback");
      if (snapshot) state = snapshot;
      snapshot = undefined;
      if (rollbackFails) throw new Error("rollback failed");
    }),
    release: vi.fn(),
  } satisfies WangkaInitialStockConnection & { release: ReturnType<typeof vi.fn> };
  return {
    conn, calls, events, error,
    get state() { return state; },
    clearFailure() { failAt = undefined; },
    failRollback() { rollbackFails = true; },
    overrideAffectedRows(value: unknown) { resultOverride = { value }; },
  };
}

const mibanSource = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const canonicalStart = mibanSource.indexOf("  // 仅正式上架商品在 mutation 初始化时补齐状态。");
const canonicalEnd = mibanSource.indexOf("\n  return conn;", canonicalStart);
const canonical = mibanSource.slice(canonicalStart, canonicalEnd);

// 执行真实 canonical 注册局部，不导入 miban/db/app，跳过全部现有 DDL。
async function runCanonical(products: unknown[], db = fixture(), available = true) {
  const execute = vi.fn(async (sql: string, values: unknown[]) => {
    const normalized = sql.replace(/\s+/g, " ").trim();
    if (normalized.startsWith("INSERT IGNORE INTO miban_limited_category_commission_state")) return [{ affectedRows: 1 }, []];
    expect(normalized).toBe("INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty) VALUES (?, ?, ?, ?)");
    return [{ affectedRows: 1 }, []];
  });
  const getTransaction = vi.fn(async () => available ? db.conn : null);
  const closeTransaction = vi.fn(async (conn: typeof db.conn) => conn.release());
  const isolated = canonical
    .replace("await getResolvedMibanLimitedProducts(conn as any)", "mibanLimitedProducts")
    .replace('await import("./wangka-initial-stock")', "await loadInitialStock()");
  expect(isolated).not.toBe(canonical);
  const js = transpileModule(`async function run() { ${isolated} } return run();`, {
    compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ES2022 },
  }).outputText;
  const run = new Function("conn", "mibanLimitedProducts", "getDbTransactionConnection", "closeLimitedStockTransactionConnection", "loadInitialStock", js);
  await run({ execute }, products, getTransaction, closeTransaction, async () => initialStock);
  return { execute, getTransaction, closeTransaction, db };
}
const product = (status = "on_sale", active = true) => ({ key: productKey, status, brand: "旺咔", category: "宠物食品", skus: [{ id: skuId, active }] });

describe("旺咔首次库存：精确身份、原子性和仅插入幂等", () => {
  it.each([
    [productKey, skuId, true],
    ["other-product", skuId, false],
    [productKey, "other-sku", false],
    [productKey.toUpperCase(), skuId, false],
    [` ${productKey}`, skuId, false],
    [productKey, `${skuId} `, false],
    ["wangka-other", "surf-turf-beef-seafood-400g", false],
  ])("只精确匹配 %s / %s", async (key, sku, matches) => {
    expect(initialStock.isWangkaInitialStockSku(key, sku)).toBe(matches);
    if (!matches) {
      const db = fixture();
      expect(await initialStock.initializeWangkaInitialStock(db.conn, { productKey: key, skuId: sku, isActive: true })).toBe("not_target");
      expect(db.events).toEqual([]);
      expect(db.calls).toEqual([]);
    }
  });

  it.each([true, false])("首行库存1000，active=%s来自正式配置，奖金0/无管理员身份", async isActive => {
    const db = fixture();
    expect(await initialStock.initializeWangkaInitialStock(db.conn, { ...target, isActive })).toBe("initialized");
    expect(db.state.rows).toEqual([{ productKey, skuId, isActive: isActive ? 1 : 0, stock: 1000, commission: 0, updatedBy: null }]);
    expect(db.events).toEqual(["begin", "sku", "audit", "commit"]);
    expect(db.state.audits).toHaveLength(1);
    expect(db.state.audits[0]).toMatchObject({ productKey, skuId, event: "manual_adjust", delta: 1000, before: 0, after: 1000, orderId: null, operator: null });
    const note = db.state.audits[0].note;
    expect(note).toContain("wangka-launch-20261203");
    expect(note).toContain("2026-12-03 17:56");
    expect(note).toContain("库存1000好了");
    expect(note.length).toBeLessThanOrEqual(500);
  });

  it.each([
    [1, 1], [999, 1], [0, 1], [1000, 1], [-1, 1],
    [1, 0], [999, 0], [0, 0],
  ])("已存在 stock=%i / active=%i 从不重置、补库或审计", async (stock, isActive) => {
    const row = { productKey, skuId, isActive, stock, commission: 1, updatedBy: 123 };
    const db = fixture(row);
    expect(await initialStock.initializeWangkaInitialStock(db.conn, target)).toBe("existing");
    expect(await initialStock.initializeWangkaInitialStock(db.conn, { ...target, isActive: false })).toBe("existing");
    expect(db.state.rows).toEqual([row]);
    expect(db.state.audits).toEqual([]);
    expect(db.events).toEqual(["begin", "sku", "commit", "begin", "sku", "commit"]);
  });

  it("首次成功后重复调用无重复审计，模拟售出至0也不补库/重新启用", async () => {
    const db = fixture();
    await initialStock.initializeWangkaInitialStock(db.conn, target);
    expect(await initialStock.initializeWangkaInitialStock(db.conn, target)).toBe("existing");
    db.state.rows[0].stock = 0;
    db.state.rows[0].isActive = 0;
    expect(await initialStock.initializeWangkaInitialStock(db.conn, target)).toBe("existing");
    expect(db.state.rows[0]).toMatchObject({ stock: 0, isActive: 0 });
    expect(db.state.audits).toHaveLength(1);
  });

  it.each(["begin", "sku", "audit", "commit-before"] as Failure[])("%s失败回滚并抛错；无残留库存或审计", async failure => {
    const db = fixture(undefined, failure);
    await expect(initialStock.initializeWangkaInitialStock(db.conn, target)).rejects.toBe(db.error);
    expect(db.conn.rollback).toHaveBeenCalledTimes(1);
    expect(db.state).toEqual({ rows: [], audits: [] });
    db.clearFailure();
    expect(await initialStock.initializeWangkaInitialStock(db.conn, target)).toBe("initialized");
    expect(db.state.audits).toHaveLength(1);
  });

  it("提交实际完成但响应丢失不冒成功；重试不重置或重复审计", async () => {
    const db = fixture(undefined, "commit-after");
    await expect(initialStock.initializeWangkaInitialStock(db.conn, target)).rejects.toBe(db.error);
    expect(db.conn.rollback).toHaveBeenCalledTimes(1);
    expect(db.state.rows[0].stock).toBe(1000);
    expect(db.state.audits).toHaveLength(1);
    db.clearFailure();
    expect(await initialStock.initializeWangkaInitialStock(db.conn, target)).toBe("existing");
    expect(db.state.audits).toHaveLength(1);
  });

  it("回滚也失败仍保留原故障而非成功", async () => {
    const db = fixture(undefined, "audit");
    db.failRollback();
    await expect(initialStock.initializeWangkaInitialStock(db.conn, target)).rejects.toBe(db.error);
    expect(db.conn.commit).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 2, -1, "1"])("不明affectedRows=%s不审计、不提交", async affectedRows => {
    const db = fixture();
    db.overrideAffectedRows(affectedRows);
    await expect(initialStock.initializeWangkaInitialStock(db.conn, target)).rejects.toThrow("注册结果无法确认");
    expect(db.state).toEqual({ rows: [], audits: [] });
    expect(db.conn.commit).not.toHaveBeenCalled();
    expect(db.calls).toHaveLength(1);
  });

  it("helper无DB/app/server导入，所有SQL只写现有库存两表，无钱包/订单/DDL", async () => {
    const helperSource = readFileSync(new URL("./wangka-initial-stock.ts", import.meta.url), "utf8");
    expect(helperSource).not.toMatch(/(?:import|require)\s*(?:\(|[{*'"])/);
    const db = fixture();
    await initialStock.initializeWangkaInitialStock(db.conn, target);
    expect(db.calls.map(call => call.sql.match(/INTO\s+(\w+)/i)?.[1])).toEqual(["miban_limited_sku_state", "miban_limited_stock_movements"]);
    expect(db.calls.map(call => call.sql).join("\n")).not.toMatch(/\b(?:CREATE|ALTER|DROP|UPDATE|DELETE|REPLACE)\b|wallet|balance|miban_orders/i);
  });
});

describe("真实canonical默认注册局部（不执行DDL、不加载server）", () => {
  it("目标SKU只经独占事务注册1000，无-1注册窗口，正常释放连接", async () => {
    const result = await runCanonical([product()]);
    expect(result.getTransaction).toHaveBeenCalledTimes(1);
    expect(result.closeTransaction).toHaveBeenCalledWith(result.db.conn);
    expect(result.db.conn.release).toHaveBeenCalledTimes(1);
    expect(result.execute).toHaveBeenCalledTimes(1); // 仅既有分类状态注册
    expect(result.db.state.rows[0].stock).toBe(1000);
    expect(result.db.state.audits).toHaveLength(1);
  });

  it("草稿/下架商品不注册，正式inactive SKU按配置为停用且库存有限", async () => {
    const skipped = await runCanonical([product("draft"), product("off_sale")]);
    expect(skipped.execute).not.toHaveBeenCalled();
    expect(skipped.getTransaction).not.toHaveBeenCalled();
    const inactive = await runCanonical([product("on_sale", false)]);
    expect(inactive.db.state.rows[0]).toMatchObject({ stock: 1000, isActive: 0 });
  });

  it("其他商品/规格保留原INSERT IGNORE零库存下架且不调用初始库存事务", async () => {
    const result = await runCanonical([
      { ...product(), key: "other-product" },
      { ...product(), skus: [{ id: "other-sku", active: false }] },
    ]);
    expect(result.getTransaction).not.toHaveBeenCalled();
    expect(result.db.calls).toEqual([]);
    const writes = result.execute.mock.calls.filter(([sql]) => sql.includes("miban_limited_sku_state"));
    expect(writes).toEqual([
      ["INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)\n         VALUES (?, ?, ?, ?)", ["other-product", skuId, 0, 0]],
      ["INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)\n         VALUES (?, ?, ?, ?)", [productKey, "other-sku", 0, 0]],
    ]);
  });

  it("helper失败/连接不可用不fallback到-1；事务连接仍释放", async () => {
    const db = fixture(undefined, "audit");
    await expect(runCanonical([product()], db)).rejects.toBe(db.error);
    expect(db.conn.release).toHaveBeenCalledTimes(1);
    expect(db.state).toEqual({ rows: [], audits: [] });
    await expect(runCanonical([product()], fixture(), false)).rejects.toThrow("初始库存服务暂不可用");
  });
});

describe("第二批十款猫主食初始库存", () => {
  const batch2 = [
    ["wangka-puro-miau-fiesta", "puro-miau-fiesta-100g"],
    ["wangka-felia-winter-gefluegel", "felia-winter-190g"],
    ["wangka-felia-junior-huhn", "felia-junior-190g"],
    ["wangka-felia-huhn", "felia-huhn-190g"],
    ["wangka-felia-seehecht", "felia-seehecht-190g"],
    ["wangka-felia-hirsch", "felia-hirsch-190g"],
    ["wangka-cookas-beef-salmon", "cookas-beef-100g"],
    ["wangka-cookas-chicken-catnip", "cookas-chicken-100g"],
    ["wangka-baltica-cielecina", "baltica-cielecina-185g"],
    ["wangka-baltica-gesina", "baltica-gesina-185g"],
  ] as const;

  it.each(batch2)("%s / %s 精确注册1000并记录第二批来源", async (key, sku) => {
    expect(initialStock.isWangkaInitialStockSku(key, sku)).toBe(true);
    const db = fixture();
    expect(await initialStock.initializeWangkaInitialStock(db.conn, { productKey: key, skuId: sku, isActive: true })).toBe("initialized");
    expect(db.state.rows[0]).toMatchObject({ productKey: key, skuId: sku, stock: 1000 });
    expect(db.state.audits[0].note).toContain("wangka-batch2-20261204");
    expect(db.state.audits[0].note.length).toBeLessThanOrEqual(500);
  });
});

describe("第三批二十三款犬用与护理商品初始库存", () => {
  const batch3 = [
    ["wangka-eden-organic-trout", "eden-organic-trout"],
    ["wangka-bettys-wild-gefluegel-prei", "bettys-wild-gefluegel-prei"],
    ["wangka-bettys-hirsch-kartoffel", "bettys-hirsch-kartoffel"],
    ["wangka-bettys-pferd-kartoffel-distel", "bettys-pferd-kartoffel-distel"],
    ["wangka-bettys-kangaroo-kartoffel", "bettys-kangaroo-kartoffel"],
    ["wangka-ruitomo-seafood", "ruitomo-seafood"],
    ["wangka-ruitomo-hirsch", "ruitomo-hirsch"],
    ["wangka-ruitomo-pferd", "ruitomo-pferd"],
    ["wangka-fred-champions-turkey-pumpkin", "fred-champions-turkey-pumpkin"],
    ["wangka-fred-tricolore", "fred-tricolore"],
    ["wangka-fred-halloween-biscuits", "fred-halloween-biscuits"],
    ["wangka-fred-veggie-squares", "fred-veggie-squares"],
    ["wangka-cookas-rainbow-dogfetti", "cookas-rainbow-dogfetti"],
    ["wangka-terra-canis-puppy-chicken-pumpkin", "terra-canis-puppy-chicken-pumpkin"],
    ["wangka-terra-canis-puppy-beef-apple", "terra-canis-puppy-beef-apple"],
    ["wangka-pets-truly-wipes", "pets-truly-wipes"],
    ["wangka-strayz-salmon-potato", "strayz-salmon-potato"],
    ["wangka-deserve-crocodile", "deserve-crocodile"],
    ["wangka-muvore-shrimp", "muvore-shrimp"],
    ["wangka-muvore-quail-neck", "muvore-quail-neck"],
    ["wangka-muvore-crocodile", "muvore-crocodile"],
    ["wangka-herzenshund-winter-zauber", "herzenshund-winter-zauber"],
    ["wangka-cookas-real-venison", "cookas-real-venison"],
  ] as const;

  it.each(batch3)("%s / %s 精确注册1000并记录第三批来源", async (key, sku) => {
    expect(initialStock.isWangkaInitialStockSku(key, sku)).toBe(true);
    const db = fixture();
    expect(await initialStock.initializeWangkaInitialStock(db.conn, { productKey: key, skuId: sku, isActive: true })).toBe("initialized");
    expect(db.state.rows[0]).toMatchObject({ productKey: key, skuId: sku, stock: 1000 });
    expect(db.state.audits[0].note).toContain("wangka-batch3-20261204");
    expect(db.state.audits[0].note.length).toBeLessThanOrEqual(500);
  });
});

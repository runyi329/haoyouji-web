import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";
import {
  getMibanLimitedProduct,
  getMibanLimitedProductSku,
  getMibanLimitedProductSkuIncludingInactive,
  mibanLimitedProducts,
  type LimitedProduct,
} from "../shared/miban-limited-products";

/**
 * Offline regression: import only the static catalog, then AST-extract the real
 * parser/admin query/cancel identity handoff. Never import the backend/router,
 * initialize credentials, open a connection, or read/write any real database.
 * The cancel fixture is an in-memory call recorder, not a SQL integration test.
 * Creation shapes were verified in miban.ts and historical single/cart commits:
 * ingredients is JSON.stringify([line, ...]), with name/skuName/unitLabel.
 */
const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("miban.ts", source, ts.ScriptTarget.Latest, true);
const OLD_KEY = "spain-iberian-ham";
const SLICED = "spain-ham-sliced-single";
const WHOLE = "spain-ham-whole-leg";
const NEW_KEYS = [
  "spain-ham-clover-white",
  "spain-ham-clover-green",
  "spain-ham-clover-red",
  "spain-ham-clover-black",
  "spain-ham-rodriguez",
];
const oldProduct = getMibanLimitedProduct(OLD_KEY)!;
assert.ok(oldProduct, "old catalog identity must remain available");

type HistoryLine = {
  productKey: string;
  skuId: string;
  quantity: number;
  name?: string;
  skuName?: string;
  unitLabel?: string;
};
type DisplayLine = HistoryLine & {
  brand: string;
  category: string;
  productName: string;
  skuName: string;
  unitLabel: string;
};
type Order = { id: number; recipeName?: string; ingredients: string };
type AdminInput = { brand?: string; category?: string; productKey?: string; skuId?: string };
type AdminOrder = Order & { limitedProduct: DisplayLine; limitedProducts: DisplayLine[] };

function functionNode(name: string, owner = ast): ts.FunctionDeclaration {
  const matches = owner.statements.filter(
    (node): node is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(node) && node.name?.text === name
  );
  assert.equal(matches.length, 1, `expected one production ${name}`);
  return matches[0];
}
function queryNode(name: string): ts.ArrowFunction {
  const matches: ts.ArrowFunction[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText(ast) === name) {
      const call = node.initializer;
      assert.ok(ts.isCallExpression(call));
      assert.ok(ts.isPropertyAccessExpression(call.expression));
      assert.equal(call.expression.name.text, "query");
      assert.equal(call.arguments.length, 1);
      assert.ok(ts.isArrowFunction(call.arguments[0]));
      matches.push(call.arguments[0]);
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.equal(matches.length, 1, `expected one ${name}.query`);
  return matches[0];
}
function evaluate<T>(node: ts.FunctionDeclaration | ts.ArrowFunction, deps: Record<string, unknown>): T {
  const expression = ts.isArrowFunction(node)
    ? `const extracted = (${node.getText(node.getSourceFile())});`
    : `${node.getText(node.getSourceFile()).replace(/^export\s+/, "")}; const extracted = ${node.name!.text};`;
  const compiled = ts.transpileModule(expression, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    reportDiagnostics: true,
  });
  assert.equal(compiled.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error).length ?? 0, 0);
  // Fail closed if production starts depending on process/import/fetch/DB globals.
  return runInNewContext(`${compiled.outputText}\nextracted;`, { ...deps }, {
    timeout: 1000,
    contextCodeGeneration: { strings: false, wasm: false },
  }) as T;
}
const readLines = evaluate<(order: Order) => HistoryLine[]>(functionNode("readLimitedProductLines"), {});
const adminNode = queryNode("adminOrders");
const order = (lines: unknown[], id = 71): Order => ({ id, ingredients: JSON.stringify(lines) });
const identity = (skuId = SLICED, quantity = 2) => ({ kind: "limited_product", productKey: OLD_KEY, skuId, quantity });
const snapshot = (skuId = SLICED, quantity = 2) => {
  const sku = getMibanLimitedProductSkuIncludingInactive(oldProduct, skuId)!;
  return { ...identity(skuId, quantity), name: "西班牙火腿", skuName: sku.name, unitLabel: sku.unitLabel };
};
function adminFixture(orders: Order[], products: LimitedProduct[] = mibanLimitedProducts) {
  const historySku = vi.fn(getMibanLimitedProductSkuIncludingInactive);
  const getOrders = vi.fn(async () => orders);
  const run = evaluate<(args: { input?: AdminInput }) => Promise<AdminOrder[]>>(adminNode, {
    getResolvedMibanLimitedProducts: vi.fn(async () => products),
    readLimitedProductLines: readLines,
    getMibanLimitedProductSkuIncludingInactive: historySku,
    getAllOrders: getOrders,
  });
  return { run: (input?: AdminInput) => run({ input }), historySku, getOrders };
}
const display = (skuId = SLICED, quantity = 2): DisplayLine => ({
  productKey: OLD_KEY, skuId, quantity,
  brand: "西班牙", category: "西班牙火腿", productName: "西班牙火腿",
  skuName: skuId === SLICED ? "切片单包" : "整只火腿",
  unitLabel: skuId === SLICED ? "包" : "只",
});

describe("retired ham historical order display: AST-extracted production, offline", () => {
  it("旧key退场隐藏且两SKU停用保留原价；历史可查但购买helper拒绝", () => {
    expect(oldProduct).toMatchObject({ status: "off_sale", hiddenFromStorefront: true });
    expect(oldProduct.skus.map(sku => sku.id)).toEqual([SLICED, WHOLE]);
    expect(oldProduct.skus.map(sku => sku.priceCny)).toEqual([60, 2400]);
    for (const sku of oldProduct.skus) {
      expect(sku.active).toBe(false);
      expect(getMibanLimitedProductSku(oldProduct, sku.id)).toBeUndefined();
      expect(getMibanLimitedProductSkuIncludingInactive(oldProduct, sku.id)).toBe(sku);
    }
    const inactiveFixture = { ...oldProduct, skus: oldProduct.skus.map(sku => ({ ...sku, active: false })) };
    for (const sku of inactiveFixture.skus) {
      expect(getMibanLimitedProductSku(inactiveFixture, sku.id)).toBeUndefined();
      expect(getMibanLimitedProductSkuIncludingInactive(inactiveFixture, sku.id)).toBe(sku);
    }
  });

  it.each([SLICED, WHOLE])("历史单商品%s保留成交原名与单位，不回退ID/件", async skuId => {
    const saved = order([snapshot(skuId)]);
    const f = adminFixture([saved]);
    const rows = await f.run();
    expect(rows).toHaveLength(1);
    expect(rows[0].limitedProduct).toEqual(display(skuId));
    expect(rows[0].limitedProducts).toEqual([display(skuId)]);
    expect(rows[0].ingredients).toBe(saved.ingredients);
    expect(f.historySku).not.toHaveBeenCalled();
  });

  it("合单逐行使用快照，商品/SKU现名及单位改变也不能追溯替换", async () => {
    const changed = {
      ...oldProduct,
      detail: { ...oldProduct.detail, title: "新目录商品名" },
      skus: oldProduct.skus.map(sku => ({ ...sku, name: "新目录规格名", unitLabel: "盒" as const })),
    };
    const f = adminFixture([order([snapshot(SLICED, 3), snapshot(WHOLE, 1)])], [changed]);
    const rows = await f.run();
    expect(rows[0].limitedProducts).toEqual([display(SLICED, 3), display(WHOLE, 1)]);
    expect(rows[0].limitedProduct).toEqual(display(SLICED, 3));
    expect(f.historySku).not.toHaveBeenCalled();
  });

  it.each([SLICED, WHOLE])("无快照旧%s按原配置回退，显式停用后也不选首个或新产品SKU", async skuId => {
    const inactiveFixture = { ...oldProduct, skus: oldProduct.skus.map(sku => ({ ...sku, active: false })) };
    for (const product of [oldProduct, inactiveFixture]) {
      const f = adminFixture([order([identity(skuId)])], [product]);
      expect((await f.run())[0].limitedProduct).toEqual(display(skuId));
      expect(f.historySku).toHaveBeenCalledTimes(1);
      expect(f.historySku).toHaveBeenCalledWith(product, skuId);
    }
    expect(readLines(order([identity(skuId)]))).toEqual([{ productKey: OLD_KEY, skuId, quantity: 2 }]);
  });

  it("缺少字段逐字段回退：成交名称/单位不被旧配置覆盖", async () => {
    const saved = order([
      { ...identity(SLICED), name: "成交时的火腿名称", unitLabel: "成交包" },
      { ...identity(WHOLE), skuName: "成交时的整只规格" },
    ]);
    const f = adminFixture([saved]);
    const lines = (await f.run())[0].limitedProducts;
    expect(lines).toEqual([
      { ...display(SLICED), productName: "成交时的火腿名称", unitLabel: "成交包" },
      { ...display(WHOLE), skuName: "成交时的整只规格" },
    ]);
    expect(f.historySku).toHaveBeenCalledTimes(2);
  });

  it("空白/非文本快照视为缺失；只认实际创建的unitLabel，不猜unit或recipeName", async () => {
    const saved = { ...order([{ ...identity(), name: "  ", skuName: 123, unitLabel: {}, unit: "猜测单位" }]), recipeName: "不是行快照的拼接标题" };
    expect(readLines(saved)).toEqual([{ productKey: OLD_KEY, skuId: SLICED, quantity: 2 }]);
    expect((await adminFixture([saved]).run())[0].limitedProduct).toEqual(display());
  });

  it("重复旧行按原key/SKU合并数量，首个有效快照保留，后行仅补缺", async () => {
    const saved = order([
      { ...identity(SLICED, 1), name: "首个成交原名", skuName: "  " },
      { ...identity(SLICED, 3), name: "不能覆盖首行", skuName: "首个有效规格", unitLabel: "包" },
      { ...identity(SLICED, 2), skuName: "不能覆盖规格", unitLabel: "件" },
      snapshot(WHOLE, 1),
    ]);
    const lines = readLines(saved);
    expect(lines).toEqual([
      { productKey: OLD_KEY, skuId: SLICED, quantity: 6, name: "首个成交原名", skuName: "首个有效规格", unitLabel: "包" },
      { productKey: OLD_KEY, skuId: WHOLE, quantity: 1, name: "西班牙火腿", skuName: "整只火腿", unitLabel: "只" },
    ]);
    expect((await adminFixture([saved]).run())[0].limitedProducts[0]).toEqual({
      ...display(SLICED, 6), productName: "首个成交原名", skuName: "首个有效规格",
    });
  });

  it("解析门禁原样：非法JSON/非数组/非法kind、key、SKU、数量仍排除", () => {
    for (const ingredients of ["bad json", "null", "{}", "42"]) {
      expect(readLines({ id: 1, ingredients })).toEqual([]);
    }
    expect(readLines(order([
      { ...identity(), kind: "rice" }, { ...identity(), productKey: "" },
      { ...identity(), skuId: " " }, { ...identity(), quantity: 0 },
      { ...identity(), quantity: -1 }, { ...identity(), quantity: 1.5 },
      { ...identity(), quantity: "bad" }, null,
      { ...snapshot(), productKey: ` ${OLD_KEY} `, skuId: ` ${SLICED} `, quantity: "2" },
    ]))).toEqual([{ productKey: OLD_KEY, skuId: SLICED, quantity: 2, name: "西班牙火腿", skuName: "切片单包", unitLabel: "包" }]);
  });

  it("未知SKU有快照照常显示；真正缺失配置和快照才用ID/件兜底", async () => {
    const unknown = "retired-imported-ham-sku";
    const saved = order([
      { ...identity(unknown), name: "旧导入火腿", skuName: "旧导入规格", unitLabel: "只" },
      identity("missing-sku-no-snapshot"),
    ]);
    const lines = (await adminFixture([saved]).run())[0].limitedProducts;
    expect(lines[0]).toMatchObject({ skuId: unknown, productName: "旧导入火腿", skuName: "旧导入规格", unitLabel: "只" });
    expect(lines[1]).toMatchObject({ skuName: "missing-sku-no-snapshot", unitLabel: "件" });
  });

  it("新增五产品不能重映射旧成交身份；旧合单过滤及limitedProduct兼容字段不变", async () => {
    const newProducts = NEW_KEYS.map(key => getMibanLimitedProduct(key));
    expect(newProducts.every(Boolean)).toBe(true);
    expect(new Set(newProducts.map(product => product!.key)).size).toBe(5);
    for (const product of newProducts) {
      expect(product!.key).not.toBe(OLD_KEY);
      expect(product!.skus.some(sku => sku.id === SLICED || sku.id === WHOLE)).toBe(false);
    }
    // Put all new items first to catch positional/default-product lookup mistakes.
    const catalog = [...newProducts as LimitedProduct[], oldProduct];
    const f = adminFixture([order([snapshot(SLICED), identity(WHOLE, 1)])], catalog);
    const rows = await f.run({ brand: "西班牙", category: "西班牙火腿", productKey: OLD_KEY, skuId: WHOLE });
    expect(rows[0].limitedProducts).toEqual([display(SLICED), display(WHOLE, 1)]);
    expect(rows[0].limitedProduct).toEqual(display(SLICED));
    for (const key of NEW_KEYS) expect(await f.run({ productKey: key })).toEqual([]);
    expect(await f.run({ skuId: "missing" })).toEqual([]);
  });

  it("取消回补只认原扣减流水的旧key/SKU/数量，不按新展示名或可变ingredients改身份；重试不重复回补", async () => {
    const inventorySource = readFileSync(new URL("./miban-inventory-safety.ts", import.meta.url), "utf8");
    const inventoryAst = ts.createSourceFile("miban-inventory-safety.ts", inventorySource, ts.ScriptTarget.Latest, true);
    const rowsNode = inventoryAst.statements.flatMap(node => ts.isVariableStatement(node)
      ? [...node.declarationList.declarations] : []).find(node => ts.isIdentifier(node.name) && node.name.text === "rowsOf")?.initializer;
    assert.ok(rowsNode && ts.isArrowFunction(rowsNode));
    const rowsOf = evaluate<(value: unknown) => unknown[]>(rowsNode, {});
    const conflict = evaluate<(message: string) => never>(functionNode("conflict", inventoryAst), { TRPCError });
    const stockValue = evaluate<(value: unknown) => number>(functionNode("stockValue", inventoryAst), {});
    const restockNode = functionNode("restockMibanLimitedOrderInTransaction", inventoryAst);
    const restock = evaluate<(tx: { execute: typeof execute }, order: Order & { userId?: number }, actor: number, note: string, versionHook?: typeof version) => Promise<boolean>>(
      restockNode, { rowsOf, conflict, stockValue }
    );
    // A corrupt/renamed ingredient snapshot cannot override durable actual deductions.
    const saved = order([
      { ...snapshot(SLICED, 999), name: "看起来像新产品的名称", productKey: NEW_KEYS[0] },
      snapshot(WHOLE, 88),
    ]);
    const originalIngredients = saved.ingredients;
    let currentStatus = "cancelled";
    let deductions = [{ product_key: OLD_KEY, sku_id: SLICED, delta_qty: -3 }];
    let stock = 10;
    let restored = false;
    const execute = vi.fn(async (sql: string, params: unknown[] = []): Promise<any> => {
      if (sql.startsWith("SELECT id, userId, status FROM miban_orders")) return [[{ id: 71, userId: 7, status: currentStatus }]];
      if (sql.includes("SELECT product_key, sku_id, delta_qty")) return [deductions];
      if (sql.startsWith("SELECT stock_qty")) return [[{ stock_qty: stock }]];
      if (sql.includes("SELECT id FROM miban_limited_stock_movements")) return [restored ? [{ id: 9 }] : []];
      if (sql.startsWith("UPDATE miban_limited_sku_state")) { stock = Number(params[0]); return [{ affectedRows: 1 }]; }
      if (sql.includes("INSERT INTO miban_limited_stock_movements")) { restored = true; return [{ affectedRows: 1 }]; }
      throw new Error(`Unexpected offline statement: ${sql}`);
    });
    const transaction = { execute };
    const version = vi.fn(async () => {});
    expect(await restock(transaction, saved, 42, "取消旧订单", version)).toBe(true);
    expect(stock).toBe(13);
    const writes = execute.mock.calls.filter(([sql]) => /^(UPDATE|INSERT)/.test(sql.trim()));
    expect(writes.map(([, params]) => params)).toEqual([
      [13, OLD_KEY, SLICED, 10],
      [OLD_KEY, SLICED, 3, 10, 13, 71, 42, "取消旧订单"],
    ]);
    expect(version).toHaveBeenCalledWith(transaction, { productKey: OLD_KEY, skuId: SLICED });
    expect(execute.mock.calls.some(([sql, params]) => sql.includes("event_type = 'order_deduct'") && JSON.stringify(params) === "[71]")).toBe(true);
    expect(await restock(transaction, saved, 42, "重试", version)).toBe(false);
    expect(stock).toBe(13);
    expect(version).toHaveBeenCalledTimes(1);
    deductions = [];
    expect(await restock(transaction, saved, 42, "无扣减旧单", version)).toBe(false);
    currentStatus = "pending";
    await expect(restock(transaction, saved, 42, "不能提前回补")).rejects.toThrow("仅已在当前退款事务取消的订单可以回库");
    currentStatus = "cancelled";
    await expect(restock(transaction, { ...saved, userId: 99 }, 42, "归属错误")).rejects.toThrow("回库订单归属已变动");
    expect(saved.ingredients).toBe(originalIngredients);
    expect(restockNode.getText(inventoryAst)).not.toMatch(/ingredients|readLimitedProductLines|getDbConnection|\.commit\(|\.end\(/);
    expect(source).toContain("restockMibanLimitedOrderInTransaction(transaction, cancelled.order, ctx.user!.id,");
    expect(source).toContain("await assertMibanRootAdminCurrentRole(transaction, ctx.user!.id)");
  });

  it("AST边界：includingInactive仅adminOrders调用，三个快照字段readonly", () => {
    const calls: ts.CallExpression[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
          node.expression.text === "getMibanLimitedProductSkuIncludingInactive") calls.push(node);
      ts.forEachChild(node, visit);
    };
    visit(ast);
    expect(calls).toHaveLength(1);
    expect(calls[0].pos).toBeGreaterThan(adminNode.pos);
    expect(calls[0].end).toBeLessThan(adminNode.end);
    const lineType = ast.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === "LimitedProductLine");
    assert.ok(lineType && ts.isTypeAliasDeclaration(lineType) && ts.isTypeLiteralNode(lineType.type));
    for (const field of ["name", "skuName", "unitLabel"]) {
      const member = lineType.type.members.find(node => ts.isPropertySignature(node) && node.name.getText(ast) === field);
      assert.ok(member && ts.isPropertySignature(member));
      expect(member.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ReadonlyKeyword)).toBe(true);
    }
  });
});

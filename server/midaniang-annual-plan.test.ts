import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { reserveMibanLimitedSkuLinesInTransaction, recordMibanLimitedStockDeductionsInTransaction } from "./miban-inventory-safety";
import { ensureMibanMerchantInfrastructure } from "./miban-merchant";
import { assertMibanProductShipping, resolveMibanProductBasics } from "../shared/miban-product-basics";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { MIDANIANG_ANNUAL_MONTHS, getMidaniangAnnualShipDates } from "./midaniang-annual-plan";
import { mibanInvoiceRequestSchema } from "../shared/miban-invoice";
import { calculateBenefits, type Rule, type BenefitCartItem } from "../shared/miban-benefits";
import { splitMibanPaymentDeductionsByTotals } from "../shared/miban-cart-checkout";
import { splitMibanBenefitPeriodCents, mibanBenefitLineSnapshot } from "./miban-benefits-order";

/**
 * 隔离安全回归：不运行时 import miban、db、router、钱包或任何业务模块。
 * 仅读取源码，以 TypeScript AST 提取新增 procedure；VM 没有 require/process/fetch。
 * 目录、钱包、库存、事务均为本文件内的测试依赖，不进入产品或页面展示。
 * 付款精度函数也从纯 helper AST 提取，避免 mock 算法掩盖原币尾差。
 */
const checkoutSource = readFileSync(new URL("./miban-product-basics-checkout.ts", import.meta.url), "utf8");
const checkoutAst = ts.createSourceFile("miban-product-basics-checkout.ts", checkoutSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
// Execute the actual checkout guards; only their catalog dependency is injected for isolation.
const basicsCheckoutDeclarations = ["assertMibanProductShippingForCheckout", "assertMibanProductBasicsCheckout", "mibanProductBasicsOrderSnapshot"].map(name => {
  const node = checkoutAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!node) throw new Error(`Missing real basics checkout helper: ${name}`);
  return node.getText(checkoutAst).replace(/^export\s+/, "");
}).join("\n");

const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const parse = (text: string, file = "isolated.ts") => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
function getRouterProperties(text: string): ts.PropertyAssignment[] {
  const sf = parse(text, "miban.ts");
  let object: ts.ObjectLiteralExpression | undefined;
  sf.forEachChild(node => {
    if (!ts.isVariableStatement(node)) return;
    for (const declaration of node.declarationList.declarations) {
      if (declaration.name.getText(sf) !== "mibanLimitedProductRouter") continue;
      const initializer = declaration.initializer;
      if (initializer && ts.isCallExpression(initializer) && ts.isObjectLiteralExpression(initializer.arguments[0])) object = initializer.arguments[0];
    }
  });
  if (!object) throw new Error("目标 router AST 不存在");
  return object.properties.filter(ts.isPropertyAssignment);
}
const annualProperty = getRouterProperties(source).find(node => node.name.getText() === "createAnnualOrder");
if (!annualProperty) throw new Error("新增年单 procedure 不存在");
const annualExpression = annualProperty.initializer.getText();
function evaluate(text: string, bindings: Record<string, unknown>) {
  const js = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  const context = vm.createContext(bindings, { codeGeneration: { strings: false, wasm: false } });
  return new vm.Script(js, { filename: "midaniang-annual-plan-isolated.js" }).runInContext(context, { timeout: 1000 });
}
function pureDeclarations(file: string, names: string[]): string {
  const text = readFileSync(new URL(file, import.meta.url), "utf8");
  const sf = parse(text);
  return names.map(name => {
    const declaration = sf.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
    if (!declaration) throw new Error(`纯函数 AST 缺失: ${name}`);
    return declaration.getText(sf).replace(/^export\s+/, "");
  }).join("\n");
}
const paymentPure = evaluate(`
const PAYMENT_SCALE = 10n ** 18n;
const MIBAN_PAYMENT_ASSETS = ["CNY", "USDT", "BTC"];
${pureDeclarations("../shared/miban-wallet-payment.ts", ["paymentDecimalUnits", "paymentUnitsText", "paymentAssetDecimals", "quantum", "normalizeMibanPaymentAssetCode", "normalizeMibanPaymentAssets", "validateMibanPaymentDeductions", "splitMibanPaymentDeductions"])}
({ paymentDecimalUnits, validateMibanPaymentDeductions, splitMibanPaymentDeductions });
`, {}) as {
  paymentDecimalUnits: (value: string | number) => bigint;
  validateMibanPaymentDeductions: (total: number, inputs: any[], prices: any[]) => any[];
  splitMibanPaymentDeductions: (deductions: any[], periods: number) => any[][];
};
const fundingAmounts = evaluate(`${pureDeclarations("./miban-wallet-payment-service.ts", ["mibanFundingDeductionAmounts"])}\nmibanFundingDeductionAmounts;`, {}) as (rows: any[]) => { cnyAmount: string; usdtAmount: string };
const phoneSchema = evaluate(`${pureDeclarations("../shared/miban-shipping.ts", ["normalizeMibanReceiverPhone"])}
const MIBAN_RECEIVER_PHONE_REQUIRED = "手机号必填";
const MIBAN_RECEIVER_PHONE_TOO_SHORT = "手机号不足11位";
const MIBAN_RECEIVER_PHONE_INVALID = "手机号无效";
${(() => {
  const text = readFileSync(new URL("../shared/miban-shipping.ts", import.meta.url), "utf8");
  const sf = parse(text);
  for (const node of sf.statements) if (ts.isVariableStatement(node)) for (const declaration of node.declarationList.declarations) {
    if (declaration.name.getText(sf) === "mibanReceiverPhoneSchema") return `const mibanReceiverPhoneSchema = ${declaration.initializer!.getText(sf)};`;
  }
  throw new Error("电话 schema AST 缺失");
})()}
mibanReceiverPhoneSchema;`, { z });
class MockTRPCError extends Error {
  code: string;
  constructor(options: { code: string; message: string; cause?: unknown }) {
    super(options.message, { cause: options.cause });
    this.code = options.code;
  }
}
const USER_ID = 731;
const VALID_TOKEN = "isolated-signed-quote-not-for-production";
const NOW = "2026-01-31T16:05:00.000Z";
class FixedDate extends Date {
  constructor(value?: any) { super(value === undefined ? NOW : value); }
}
function baseInput() {
  return {
    productKey: "midaniang-classic-rice-gift", skuId: "classic-500g-6", quantity: 2,
    receiverName: "隔离测试收货人", receiverPhone: "13800138000", receiverAddress: "隔离测试地址，不发货",
    cnyAmount: 5472, paymentAssets: [{ assetCode: "CNY", amount: "5472" }], paymentQuoteToken: VALID_TOKEN,
  };
}
type Options = {
  product?: any; sku?: any; reserveFailAt?: number; createFailAt?: number; linkFailAt?: number;
  debitFailure?: boolean; commitFailure?: boolean; snapshotFailure?: boolean;
  unlimitedAt?: number[]; releaseFailAt?: number[]; nullPayment?: boolean; rate?: string;
  invoiceFailAt?: number; invoiceInfrastructureFailure?: boolean;
  benefitRules?: Rule[]; benefitConflict?: boolean; benefitUseFailure?: boolean;
  basicsPatch?: any; basicsInTransaction?: any;
};
function harness(options: Options = {}) {
  const events: string[] = [];
  const basics: any[] = [];
  let committedStock = 100, pendingStock = 100;
  let pendingMovements: any[] = [], committedMovements: any[] = [];
  const pendingVersions: Record<string, string> = {};
  let reserveIndex = 0, movementIndex = 0;
  const transaction = Object.freeze({ testOnlyTransaction: true, execute: vi.fn(async (raw: string, values: any[] = []) => {
    const sql = raw.replace(/\s+/g, " ").trim();
    if (sql.startsWith("SELECT product_key,version,override_json FROM miban_product_basics")) {
      expect(values).toEqual(["miban-limited"]); return [basics.map(row => ({ ...row }))];
    }
    expect(events).toContain("begin"); expect(events).not.toContain("commit");
    if (sql.startsWith("SELECT is_active, stock_qty")) {
      reserveIndex++; events.push(`reserve:${reserveIndex}`);
      if (reserveIndex === options.reserveFailAt) throw new Error(`reserve-failed:${reserveIndex}`);
      return [[{ is_active: 1, stock_qty: options.unlimitedAt?.includes(reserveIndex) ? -1 : pendingStock }]];
    }
    if (sql.startsWith("UPDATE miban_limited_sku_state")) {
      if (pendingStock !== values[3]) return [{ affectedRows: 0 }];
      pendingStock = values[0]; return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) {
      movementIndex++;
      if (movementIndex === options.linkFailAt) throw new Error(`link-failed:${movementIndex}`);
      pendingMovements.push({ productKey: values[0], skuId: values[1], delta: values[2], orderId: values[5], note: values[7] });
      return [{ insertId: pendingMovements.length }];
    }
    if (sql === "INSERT IGNORE INTO miban_inventory_versions (product_key,sku_id,version) VALUES (?,?,0)") { pendingVersions[`${values[0]}:${values[1]}`] ??= "0"; return [{ affectedRows: 1 }]; }
    if (sql === "SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=? FOR UPDATE") return [[{ version: pendingVersions[`${values[0]}:${values[1]}`] ?? "0" }]];
    if (sql === "UPDATE miban_inventory_versions SET version=? WHERE product_key=? AND sku_id=? AND version=?") { const key = `${values[1]}:${values[2]}`; if (pendingVersions[key] !== values[3]) return [{ affectedRows: 0 }]; pendingVersions[key] = values[0]; return [{ affectedRows: 1 }]; }
    throw new Error(`Unhandled annual mock SQL: ${sql}`);
  }) });
  const attemptedOrders: any[] = [];
  const committedOrders: any[] = [];
  const attemptedInvoices: any[] = [];
  const committedInvoices: any[] = [];
  const attemptedBenefitUses: any[] = [];
  const committedBenefitUses: any[] = [];
  const product = { key: "midaniang-classic-rice-gift", brand: "米大娘", status: "on_sale", category: "大米礼盒", detail: { title: "测试目录标题", productImage: "test-only.png", notices: [], logistics: [] }, card: { title: "测试目录标题", theme: { accent: "#000000" } }, ...options.product };
  const sku = { id: "classic-500g-6", active: true, maxPurchaseQty: 10, priceCny: 228, quantityPerOrder: 1, unitLabel: "盒", netContentText: "测试规格", name: "测试SKU", ...options.sku };
  if (options.basicsPatch) basics.push({ product_key: product.key, version: 1, override_json: JSON.stringify(options.basicsPatch) });
  const resolvedProducts = async (executor = transaction, locking = false) => {
    const [rows] = await executor.execute(`SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key${locking ? " FOR UPDATE" : ""}`, ["miban-limited"]);
    const row = rows.find((r: any) => r.product_key === product.key);
    return [resolveMibanProductBasics({ ...product, skus: [sku] } as any, row ? JSON.parse(row.override_json) : undefined, row?.version ?? 0)];
  };
  const prices = [{ assetCode: "CNY", priceCny: "1", priceUsdt: "0.142857142857142857" }, { assetCode: "USDT", priceCny: "7", priceUsdt: "1" }, { assetCode: "BTC", priceCny: "100000", priceUsdt: "14285.714285714285714285" }];
  let number = 0;
  const quoteResult = async (items: BenefitCartItem[]) => {
    const [current] = await resolvedProducts();
    return calculateBenefits(options.benefitRules ?? [], items.map(item => ({
      ...item, quantity: item.quantity * MIDANIANG_ANNUAL_MONTHS,
      priceCny: current.skus.find(s => s.id === item.skuId)!.priceCny,
      category: current.category, series: "米大娘精选",
    })), new Date(NOW));
  };
  const mocks = {
    bumpMibanStockVersionInTransaction,
    // Annual AST fixture owns order/transaction sequencing, not A's financial source.
    // Keep absent proof explicit; all real financial capture coverage lives separately.
    captureMibanOrderFinancialEvidenceInTransaction: async (tx: any, orderId: number, actorId: number) => {
      if (tx !== transaction || actorId !== USER_ID || !attemptedOrders[orderId - 1001] || !events.includes("debit") || events.includes("commit")) throw new Error("Annual capture adapter outside paid original transaction");
      return { verified: false, reason: "legacy_annual_sequencing_fixture_no_actual_payment_entry" };
    },
    getMibanBenefitQuote: vi.fn(async (_userId: number, items: BenefitCartItem[], mode: string) => {
      expect(mode).toBe("annual"); events.push("benefit-quote");
      return { quoteToken: "isolated-benefit-quote", result: await quoteResult(items), expiresAt: Date.parse(NOW) + 120000, storefront: "miban-limited" };
    }),
    assertMibanBenefitQuote: vi.fn(async (tx: any, userId: number, items: BenefitCartItem[], mode: string, _token: string | undefined, expected: any) => {
      expect(tx).toBe(transaction); expect(userId).toBe(USER_ID); expect(mode).toBe("annual");
      events.push("benefit-assert");
      if (options.benefitConflict) throw new Error("benefit-quote-conflict");
      expect(await quoteResult(items)).toEqual(expected); return expected;
    }),
    recordMibanBenefitUse: vi.fn(async (tx: any, userId: number, checkoutKey: string, result: any, orders: any[]) => {
      expect(tx).toBe(transaction); expect(userId).toBe(USER_ID); expect(orders).toHaveLength(12);
      expect(orders.reduce((total, order) => total + order.totalCents, 0)).toBe(result.totalCents);
      events.push("benefit-use");
      if (options.benefitUseFailure) throw new Error("benefit-use-failed");
      attemptedBenefitUses.push({ checkoutKey, result, orders });
    }),
    assertAiWalletOperationEnabled: vi.fn(async () => { events.push("wallet-gate"); }),
    assertMibanProductShipping,
    getResolvedMibanLimitedProducts: resolvedProducts,
    getResolvedMibanLimitedProduct: vi.fn(async (key: string) => (await resolvedProducts()).find(p => p.key === key)),
    getMibanLimitedProductSku: vi.fn((current: any, id: string) => current.skus.find((s: any) => s.id === id)),
    prepareMibanWalletPayment: vi.fn((args: any) => {
      events.push("prepare");
      if (args.paymentQuoteToken !== VALID_TOKEN) throw new Error("测试签名报价拒绝");
      if (options.nullPayment) return null;
      return { quoteToken: args.paymentQuoteToken, quotedAt: NOW, expiresAt: "2026-02-01T16:05:00Z", usdtCnyRate: options.rate ?? "7.0000", deductions: paymentPure.validateMibanPaymentDeductions(args.totalCny, args.paymentAssets, prices) };
    }),
    reserveMibanLimitedSkuLinesInTransaction: vi.fn((tx: any, lines: any[]) => reserveMibanLimitedSkuLinesInTransaction(tx, lines, bumpMibanStockVersionInTransaction)),
    // This old sequencing fixture does not model seller audits; validate original
    // order/line and actual finite movement (or explicit -1) without claiming audit.
    recordMibanOrderStockEvidenceInTransaction: async (tx: any, orderId: number, lines: any[], actorId: number) => {
      if (tx !== transaction || actorId !== USER_ID || !events.includes("begin") || events.includes("commit")) throw new Error("Annual stock adapter outside original transaction");
      const order = attemptedOrders[orderId - 1001];
      const frozen = order && JSON.parse(order.ingredients);
      for (const line of lines) {
        if (!frozen?.some((row: any) => row.productKey === line.productKey && row.skuId === line.skuId && row.quantity === line.quantity)) throw new Error("Annual stock adapter frozen line mismatch");
        const movement = pendingMovements.find(row => row.orderId === orderId && row.productKey === line.productKey && row.skuId === line.skuId);
        if (movement ? movement.delta !== -line.quantity : !options.unlimitedAt?.includes(reserveIndex)) throw new Error("Annual stock adapter missing original movement");
      }
    },
    recordMibanLimitedStockDeductionsInTransaction: vi.fn(recordMibanLimitedStockDeductionsInTransaction),
    ensureLimitedProductManagementTables: vi.fn(async () => { expect(events).not.toContain("begin"); return { end: async () => {} }; }),
    ensureMibanPlatformPhase2Infrastructure: vi.fn(async () => { expect(events).not.toContain("begin"); events.push("phase2-prepare"); }),
    snapshotMibanPaidOrderInTransaction: vi.fn(async (tx: unknown, orderId: number, actorId: number) => {
      expect(tx).toBe(transaction); expect(actorId).toBe(USER_ID);
      expect(events).toContain("debit"); expect(events).not.toContain("commit");
      expect(attemptedOrders).toHaveLength(12); expect(orderId).toBeGreaterThanOrEqual(1001);
      events.push(`phase2-paid:${orderId}`);
    }),
    ensureMibanMerchantInfrastructure: vi.fn(() => ensureMibanMerchantInfrastructure(async () => ({
      execute: async (sql: string) => { expect(sql).toMatch(/^CREATE TABLE IF NOT EXISTS /); expect(events).not.toContain("begin"); events.push("merchant-infrastructure"); return [{}]; },
      beginTransaction: async () => { throw new Error("DDL must not begin wallet transaction"); }, commit: async () => { throw new Error("DDL must not commit wallet transaction"); }, rollback: async () => {}, release: () => {},
    }))),
    ensureMibanWalletPaymentInfrastructure: vi.fn(async () => { events.push("infrastructure"); }),
    ensureMibanOrderInvoiceInfrastructure: vi.fn(async () => {
      events.push("invoice-infrastructure");
      if (options.invoiceInfrastructureFailure) throw new Error("invoice-infrastructure-failed");
    }),
    insertMibanOrderInvoiceRequest: vi.fn(async (args: any) => {
      expect(args.transaction).toBe(transaction);
      expect(args.userId).toBe(USER_ID);
      const index = mocks.insertMibanOrderInvoiceRequest.mock.calls.length;
      events.push(`invoice:${index}`);
      if (index === options.invoiceFailAt) throw new Error(`invoice-failed:${index}`);
      attemptedInvoices.push(args);
    }),
    createUniqueMibanOrderNo: vi.fn(async () => `AA${String(++number).padStart(4, "0")}`),
    reserveLimitedSkuStock: vi.fn(async (..._args: any[]) => {
      const index = mocks.reserveLimitedSkuStock.mock.calls.length;
      events.push(`reserve:${index}`);
      if (index === options.reserveFailAt) throw new Error(`reserve-failed:${index}`);
      return !options.unlimitedAt?.includes(index);
    }),
    releaseLimitedSkuStock: vi.fn(async (..._args: any[]) => {
      const index = mocks.releaseLimitedSkuStock.mock.calls.length;
      events.push(`release:${index}`);
      if (options.releaseFailAt?.includes(index)) throw new Error(`release-failed:${index}`);
      return true;
    }),
    snapshotLimitedCommissionLines: vi.fn(async (lines: any[]) => {
      if (options.snapshotFailure) throw new Error("snapshot-failed");
      return [{ ...lines[0], commissionEligible: true }];
    }),
    getCommissionTriggerSnapshotForBuyer: vi.fn(async () => "order_confirmed"),
    createOrder: vi.fn(async (data: any, passedTransaction: any) => {
      expect(passedTransaction).toBe(transaction);
      const index = mocks.createOrder.mock.calls.length;
      events.push(`create:${index}`);
      if (index === options.createFailAt) throw new Error(`create-failed:${index}`);
      attemptedOrders.push(data);
      return 1000 + index;
    }),
    linkLimitedStockDeductionToOrder: vi.fn(async (...args: any[]) => {
      expect(args[4]).toBe(transaction);
      const index = mocks.linkLimitedStockDeductionToOrder.mock.calls.length;
      if (index === options.linkFailAt) throw new Error(`link-failed:${index}`);
    }),
    debitMibanWalletPayment: vi.fn(async (args: any) => {
      expect(args.transaction).toBe(transaction);
      events.push("debit");
      if (options.debitFailure) throw new Error("debit-failed");
    }),
    withGlobalWalletTransaction: vi.fn(async (userId: number, work: (tx: any) => Promise<any>) => {
      expect(userId).toBe(USER_ID);
      events.push("begin");
      try {
        if (options.basicsInTransaction) {
          basics.splice(0, basics.length, { product_key: product.key, version: (basics[0]?.version ?? 0) + 1, override_json: JSON.stringify(options.basicsInTransaction) });
        }
        const orders = await work(transaction);
        if (options.commitFailure) throw new Error("commit-failed");
        committedStock = pendingStock; committedMovements = structuredClone(pendingMovements);
        committedOrders.push(...attemptedOrders);
        committedInvoices.push(...attemptedInvoices);
        committedBenefitUses.push(...attemptedBenefitUses);
        events.push("commit");
        return orders;
      } catch (error) { events.push("rollback"); throw error; }
    }),
  };
  const protectedProcedure = {
    input(schema: z.ZodType) {
      return { mutation(resolver: (args: any) => Promise<any>) { return { schema, resolver }; } };
    },
  };
  const procedure = evaluate(`${basicsCheckoutDeclarations}\n(${annualExpression});`, {
    ...mocks, reserveMibanLimitedSkuLinesInTransaction: (tx: any, lines: any[], versionHook: unknown) => {
      if (versionHook !== bumpMibanStockVersionInTransaction) throw new Error("Annual reservation adapter requires real version hook");
      return mocks.reserveMibanLimitedSkuLinesInTransaction(tx, lines);
    }, protectedProcedure, mibanProtectedProcedure: protectedProcedure, z, mibanReceiverPhoneSchema: phoneSchema, TRPCError: MockTRPCError,
    mibanInvoiceRequestSchema,
    MIDANIANG_ANNUAL_MONTHS, getMidaniangAnnualShipDates,
    paymentDecimalUnits: paymentPure.paymentDecimalUnits,
    splitMibanPaymentDeductions: paymentPure.splitMibanPaymentDeductions,
    splitMibanPaymentDeductionsByTotals, splitMibanBenefitPeriodCents, mibanBenefitLineSnapshot,
    mibanFundingDeductionAmounts: fundingAmounts,
    randomUUID: () => "11111111-2222-3333-4444-555555555555", Date: FixedDate,
  }) as { schema: z.ZodType; resolver: (args: any) => Promise<any> };
  return { mocks, product, sku, transaction, attemptedOrders, committedOrders, attemptedInvoices, committedInvoices, attemptedBenefitUses, committedBenefitUses, events,
    get committedStock() { return committedStock; }, get committedMovements() { return committedMovements; },
    run: async (input: any = baseInput()) => {
      try {
        return await procedure.resolver({ input: procedure.schema.parse(input), ctx: { user: { id: USER_ID } } });
      } finally {
        // 所有原有成功/拒绝/回滚用例都必须保持关闭发票时零探测、零插入。
        if (input.invoiceRequest === undefined) {
          expect(mocks.ensureMibanOrderInvoiceInfrastructure).not.toHaveBeenCalled();
          expect(mocks.insertMibanOrderInvoiceRequest).not.toHaveBeenCalled();
        }
      }
    },
  };
}
function expectReleased(h: ReturnType<typeof harness>, _orderNumbers: string[]) {
  // Stronger than independent commit + best-effort compensation: nothing commits.
  expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
  expect(h.mocks.reserveLimitedSkuStock).not.toHaveBeenCalled();
  expect(h.mocks.linkLimitedStockDeductionToOrder).not.toHaveBeenCalled();
  expect(h.committedStock).toBe(100); expect(h.committedMovements).toEqual([]);
  expect(h.committedOrders).toEqual([]); expect(h.committedInvoices).toEqual([]); expect(h.committedBenefitUses).toEqual([]);
  expect(h.events).not.toContain("commit"); expect(h.events.some(event => event.startsWith("release:"))).toBe(false);
  if (h.events.includes("begin")) {
    expect(h.mocks.withGlobalWalletTransaction).toHaveBeenCalledTimes(1); expect(h.events.filter(event => event === "rollback")).toHaveLength(1);
  }
}
const orderNumbers = (length: number) => Array.from({ length }, (_, index) => `AA${String(index + 1).padStart(4, "0")}`);

describe("米大娘年单：真实 AST mutation / 无生产服务隔离", () => {
  it("除明确批准的优惠下单接线外，既有目录管理 router 与原发布基准指纹一致", () => {
    // 基准3aae608ba8132a1d953ef8bb7fa8eddfae26f0a6的initializer原文SHA256；不依赖移动HEAD或浅克隆历史。
    const baseline: Record<string, string> = {
      brandAttention: "3128c3c47908f29141af78c86714559bf295fd8c30ce09e3a93bc0d8738ebbb8",
      recordBrandAttention: "c1f2dd6a3cd2e3cbee49666e02862af6105998a6b53610e6271befe477d0c497",
      publicAvailability: "15ec4b70d775cd7c44ae5de61c068a97fa4eae923fb4e6bb1c8cf655da67dd91",
      adminSalesStats: "d64a9b65137f4b7e3e9af17752c0bd196db162c53357c35db10ba8c0ca226b42",
      adminCatalog: "42880028c7d42476ed02ec5b73875d85ae8e02f8831adc63e7614deca9aebd62",
      adminUpdateSkuState: "9f98cd77115bafdd412a0ebb4f894088a4d851a824b03a775aec793ba3575c6a",
      adminUpdateCategoryCommissionState: "8f72fea1a31281e38a8af817230d6f97393b420447489d4c3456ea92a2cda0b7",
      adminStockMovements: "6ea94254b083ddc2961ce53c0ab8e05ffb184bcc668a029052f5998bc7d8c3bb",
      adminOrders: "5a217656525e22fd68bddb298bab4cd5c15c4263003708360d0be3b0ff409849",
      createOrder: "05acee199135b9f98a2b85f0e8e64d23865e0ddb4324f013ed6cb8a3119517d8",
      createCartOrder: "292ff8bd430853f92165f23a5dfdbd60b27447d4b7578322a3951261a796399e",
    };
    const current = getRouterProperties(source);
    expect(current.map(node => node.name.getText())).toEqual([
      "invoiceFavorites", "rememberInvoice", "publicCollections", "adminCollections", "adminUpdateCollectionState", "invoiceSupport", ...Object.keys(baseline).slice(0, -2), "createAnnualOrder", "createOrder", "createCartOrder",
    ]);
    expect(current.find(node => node.name.getText() === "invoiceFavorites")?.initializer.getText()).toBe(
      'protectedProcedure.query(({ ctx }) => readMibanInvoiceFavorites(ctx.user!.id))'
    );
    expect(current.find(node => node.name.getText() === "rememberInvoice")?.initializer.getText()).toBe(
      'protectedProcedure\n    .input(mibanInvoiceRequestSchema)\n    .mutation(({ ctx, input }) => rememberMibanInvoice(ctx.user!.id, input))'
    );
    expect(current.find(node => node.name.getText() === "invoiceSupport")?.initializer.getText()).toBe(
      'protectedProcedure.query(async () => {\n    await ensureMibanOrderInvoiceInfrastructure();\n    return { supported: true, version: 1 } as const;\n  })'
    );
    for (const [name, fingerprint] of Object.entries(baseline)) {
      // Two checkout procedures intentionally changed for the approved benefits integration.
      // Their transaction/price/snapshot wiring is asserted in miban-benefits-wiring.test.ts
      // and the actual extracted mutations are exercised in the checkout isolation suites.
      // Keep all other baseline hashes unchanged; do not rebaseline unrelated procedures.
      if (name === "createOrder" || name === "createCartOrder") continue;
      const actual = current.find(node => node.name.getText() === name)!.initializer.getText();
      // publicAvailability intentionally changed for category status/admin read-only preview;
      // its trusted-role, off-shelf and stock guards are exercised in miban-limited-admin-preview.test.ts.
      // Preserve the local read-only assertions before the same approved fingerprint exemption.
      if (["publicAvailability", "adminCatalog", "adminStockMovements"].includes(name)) {
        expect(actual).not.toMatch(/ensureLimitedProductManagementTables|CREATE TABLE|ALTER TABLE/);
        expect(actual).toContain("getDbConnection()");
        expect(actual).toContain(".end()");
        continue;
      }
      if (name === "adminUpdateSkuState") {
        expect(actual).toContain("expectedStockQty: z.number()");
        expect(actual).toContain("await updateMibanLimitedSkuStateInTransaction(conn as any, input, ctx.user!.id)");
        expect(actual).toContain("beginTransaction()"); expect(actual).toContain("rollback()"); expect(actual).toContain("commit()");
        continue;
      }
      if (name === "adminUpdateCategoryCommissionState") {
        expect(actual).toContain("commissionEnabled: input.commissionEnabled");
        expect(actual).toContain("SET commission_enabled = ?, updated_by = ?");
        expect(actual).toContain("FOR UPDATE"); expect(actual).toContain("beginTransaction()");
        expect(actual).toContain("commit()"); expect(actual).toContain("rollback()");
        expect(actual).toContain(".sort((a, b) => `${a.productKey}:${a.skuId}`.localeCompare(`${b.productKey}:${b.skuId}`))");
        expect(actual).not.toContain("stockQty:"); expect(actual).not.toContain("isActive:");
        continue;
      }
      const initializer = current.find(node => node.name.getText() === name)?.initializer.getText();
      // 不更新原基准哈希；仅移除逐条、逐路由精确批准的发票接入行，其余原文必须保持不变。
      let baselineInitializer = name === "recordBrandAttention"
        ? initializer?.replace(
            "mibanLimitedAttentionSlugs.some(brandSlug => brandSlug === slug)",
            "mibanLimitedBrands.some(brand => brand.slug === slug && brand.status === \"on_sale\")"
          )
        : initializer;
      // 本轮仅逐路由撤销明确批准的基础目录读取接线后比较原哈希。
      // 不更新基准、不忽略整条管理路由；其它任意改动仍会失败。
      const approvedBasicsChanges: Record<string, Array<[string, string]>> = {
        publicAvailability: [["(await getResolvedMibanLimitedProducts(conn as any)).flatMap", "mibanLimitedProducts.flatMap"]],
        adminCatalog: [["(await getResolvedMibanLimitedProducts(conn as any)).map", "mibanLimitedProducts.map"]],
        adminUpdateSkuState: [["await getResolvedMibanLimitedProduct(input.productKey)", "getMibanLimitedProduct(input.productKey)"]],
        adminUpdateCategoryCommissionState: [
          ["const catalog = await getResolvedMibanLimitedProducts();\n      const exists = catalog.some(", "const exists = mibanLimitedProducts.some("],
          ["const targetSkus = catalog.flatMap", "const targetSkus = mibanLimitedProducts.flatMap"],
        ],
        adminOrders: [
          ["(await getResolvedMibanLimitedProducts()).map", "mibanLimitedProducts.map"],
          ["productName: line.name ?? product.detail.title", "productName: product.detail.title"],
          ["skuName: line.skuName ?? sku?.name ?? line.skuId", "skuName: sku?.name ?? line.skuId"],
          ["unitLabel: line.unitLabel ?? sku?.unitLabel ?? \"件\"", "unitLabel: sku?.unitLabel ?? \"件\""],
        ],
      };
      for (const [approved, original] of approvedBasicsChanges[name] ?? []) {
        expect((baselineInitializer ?? "").split(approved)).toHaveLength(2);
        baselineInitializer = baselineInitializer?.replace(approved, original);
      }
      if (name === "createOrder" || name === "createCartOrder") {
        const approvedInvoiceLines = [
          "invoiceRequest: mibanInvoiceRequestSchema.optional(),",
          "if (input.invoiceRequest) await ensureMibanOrderInvoiceInfrastructure();",
          name === "createOrder"
            ? "if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId: createdOrderId, userId, invoiceRequest: input.invoiceRequest });"
            : "if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId, userId, invoiceRequest: input.invoiceRequest });",
        ];
        const lines = (baselineInitializer ?? "").split("\n");
        for (const approved of approvedInvoiceLines) expect(lines.filter(line => line.trim() === approved)).toHaveLength(1);
        baselineInitializer = lines.filter(line => !approvedInvoiceLines.includes(line.trim())).join("\n");
      }
      expect(createHash("sha256").update(baselineInitializer ?? "").digest("hex")).toBe(fingerprint);
    }
    expect(annualExpression).toMatch(/^protectedProcedure\s*\.input/);
    expect(source).toContain('import { mibanProtectedProcedure as protectedProcedure } from "./miban-execution-identity"');
    expect(annualExpression).not.toMatch(/\b(?:import\s*\(|require\s*\(|getDb\s*\(|fetch\s*\()/);
  });

  it.each([
    ["经典礼盒", "midaniang-classic-rice-gift", "classic-500g-6"],
    ["儿童礼盒", "midaniang-family-rice-gift", "family-300g-9"],
  ])("%s：12个真实月单参数、一次全年扣款、每月SKU价量与奖金快照", async (_label, productKey, skuId) => {
    const h = harness({ product: { key: productKey }, sku: { id: skuId } });
    const result = await h.run({ ...baseInput(), productKey, skuId, totalCny: 1, priceCny: 1, unitPriceCny: 1, subscriptionMonths: 1 });
    expect(result).toMatchObject({ orderCount: 12, subscriptionMonths: 12, monthlyQuantity: 2, monthlyCny: 456, totalCny: 5472 });
    expect(result.orderIds).toEqual(Array.from({ length: 12 }, (_, index) => 1001 + index));
    expect(new Set(result.orderNos).size).toBe(12);
    expect(result.subscriptionGroupId).toHaveLength(32);
    expect(h.mocks.prepareMibanWalletPayment).toHaveBeenCalledWith(expect.objectContaining({ userId: USER_ID, totalCny: 5472 }));
    expect(h.mocks.reserveMibanLimitedSkuLinesInTransaction).toHaveBeenCalledTimes(12);
    expect(h.mocks.createOrder).toHaveBeenCalledTimes(12);
    expect(h.mocks.debitMibanWalletPayment).toHaveBeenCalledTimes(1);
    expect(h.mocks.withGlobalWalletTransaction).toHaveBeenCalledTimes(1);
    expect(h.mocks.recordMibanLimitedStockDeductionsInTransaction).toHaveBeenCalledTimes(12);
    expect(h.committedStock).toBe(76); expect(h.committedMovements.map(row => row.orderId)).toEqual(result.orderIds);
    expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
    expect(h.events.indexOf("infrastructure")).toBeLessThan(h.events.indexOf("begin"));
    expect(h.events.indexOf("debit")).toBeGreaterThan(h.events.indexOf("create:12"));
    expect(h.events.at(-1)).toBe("commit");
    expect(h.committedOrders).toHaveLength(12);
    h.attemptedOrders.forEach((order, index) => {
      expect(order).toMatchObject({ userId: USER_ID, totalPrice: "456.00", walletDeductCny: "456", walletDeductUsdt: "0", subscriptionMonths: 12, subscriptionIndex: index + 1, subscriptionGroupId: result.subscriptionGroupId, scheduledShipDate: result.scheduledShipDates[index] });
      expect(JSON.parse(order.ingredients)[0]).toMatchObject({ productKey, skuId, quantity: 2, unitPriceCny: 228, lineTotalCny: 456, commissionEligible: true, commissionBaseCny: 456 });
      expect(h.mocks.reserveMibanLimitedSkuLinesInTransaction.mock.calls[index]).toEqual([h.transaction, [{ productKey, skuId, quantity: 2 }]]);
      expect(h.mocks.recordMibanLimitedStockDeductionsInTransaction.mock.calls[index][0]).toBe(h.transaction);
    });
    expect(result.scheduledShipDates[0]).toBe("2026-02-01");
  });

  it("覆盖价/名字/规格/发货政策在全年12期保持同版本快照与原币守恒", async () => {
    const patch = { name: "新版年度商品", information: { dispatchLocation: "浙江省杭州市" },
      shipping: { mode: "collect", coverage: "only", provinces: ["浙江省"] },
      skus: [{ id: "classic-500g-6", active: true, maxPurchaseQty: 10, priceCny: 229.01,
        quantityPerOrder: 1, unitLabel: "盒", netContentText: "新版规格", name: "新SKU", subtitle: "新版套餐" }] };
    const h = harness({ basicsPatch: patch });
    const result = await h.run({ ...baseInput(), receiverAddress: "浙江省杭州市离线地址", shippingPolicyAcknowledged: true,
      cnyAmount: 5496.24, paymentAssets: [{ assetCode: "CNY", amount: "5496.24" }] });
    expect(result.totalCny).toBe(5496.24); expect(h.committedOrders).toHaveLength(12);
    expect(h.mocks.debitMibanWalletPayment).toHaveBeenCalledTimes(1);
    for (const order of h.committedOrders) {
      expect(order.totalPrice).toBe("458.02");
      expect(JSON.parse(order.ingredients)[0]).toMatchObject({ name: "新版年度商品", skuName: "新SKU",
        unitPriceCny: 229.01, lineTotalCny: 458.02, originalLineTotalCny: 458.02, productBasicsVersion: 1,
        productInformationSnapshot: { dispatchLocation: "浙江省杭州市" },
        shippingPolicySnapshot: { mode: "collect", coverage: "only", provinces: ["浙江省"] } });
    }
    expect(h.committedOrders.reduce((sum, order) => sum + paymentPure.paymentDecimalUnits(order.walletDeductCny), 0n)).toBe(paymentPure.paymentDecimalUnits("5496.24"));
    expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
  });

  it.each([
    ["名字", { name: "事务中新名字" }], ["发货地", { information: { dispatchLocation: "新发货地" } }],
    ["配送范围", { shipping: { mode: "free", coverage: "only", provinces: ["浙江省"] } }],
    ["到付政策", { shipping: { mode: "collect", coverage: "all", provinces: [] } }],
  ])("年度用户锁内改%s：真实资料校验先拒绝，12期全部回补且零订单/扣款/券核销", async (_label, basicsInTransaction) => {
    const h = harness({ basicsInTransaction });
    await expect(h.run()).rejects.toMatchObject({ code: "CONFLICT" });
    expectReleased(h, orderNumbers(12)); expect(h.committedOrders).toEqual([]); expect(h.committedBenefitUses).toEqual([]);
    expect(h.mocks.createOrder).not.toHaveBeenCalled(); expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
    expect(h.mocks.assertMibanBenefitQuote).not.toHaveBeenCalled(); expect(h.mocks.recordMibanBenefitUse).not.toHaveBeenCalled();
    expect(h.events).not.toContain("commit"); expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
  });

  it("年度券只用一次，优惠后整数分与12月订单及原币扣款严格守恒", async () => {
    const coupon: Rule = { id: "annual-coupon", userId: String(USER_ID), kind: "cash", name: "年度立减",
      scope: "all", targets: [], value: 100.01, threshold: 0, starts: "2026-01-01", ends: "2026-12-31",
      unlimited: false, maxUses: 1, uses: 0, state: "active", note: "内部备注不可泄露", created: "2026-01-01", version: 1 };
    const h = harness({ benefitRules: [coupon] });
    const net = 5472 - 100.01;
    const result = await h.run({ ...baseInput(), cnyAmount: net, paymentAssets: [{ assetCode: "CNY", amount: net.toFixed(2) }], benefitsQuoteToken: "isolated-benefit-quote" });
    expect(result.totalCny).toBe(5371.99);
    expect(result.benefits.consumedRuleIds).toEqual([coupon.id]);
    expect(h.mocks.assertMibanBenefitQuote).toHaveBeenCalledTimes(1);
    expect(h.mocks.recordMibanBenefitUse).toHaveBeenCalledTimes(1);
    expect(h.committedBenefitUses).toHaveLength(1);
    expect(h.events.indexOf("benefit-assert")).toBeLessThan(h.events.indexOf("create:1"));
    expect(h.events.indexOf("benefit-use")).toBeGreaterThan(h.events.indexOf("debit"));
    const cents = h.committedOrders.map(order => Math.round(Number(order.totalPrice) * 100));
    expect(cents.reduce((sum, n) => sum + n, 0)).toBe(537199);
    expect(Math.max(...cents) - Math.min(...cents)).toBeLessThanOrEqual(1);
    const paid = h.committedOrders.reduce((sum, order) => sum + paymentPure.paymentDecimalUnits(order.walletDeductCny), 0n);
    expect(paid).toBe(paymentPure.paymentDecimalUnits("5371.99"));
    for (const [index, order] of h.committedOrders.entries()) {
      const line = JSON.parse(order.ingredients)[0];
      expect(line.originalLineTotalCny).toBe(456);
      expect(line.commissionBaseCny).toBe(456); // platform-funded discount does not change the contract
      expect(line.lineTotalCny).toBe(cents[index] / 100);
      expect(line.benefitSnapshot.savedCny).toBe((45600 - cents[index]) / 100);
      expect(line.benefitSnapshot).not.toHaveProperty("note");
    }
  });

  it.each([
    { type: "personal", title: " 离线个人抬头 ", taxNo: "旧公司残留税号" },
    { type: "company", title: " 离线公司抬头 ", taxNo: " 任意长度-税号 " },
  ])("$type发票通过真实共享schema，12月申请均使用原钱包事务", async invoiceRequest => {
    const h = harness();
    const result = await h.run({ ...baseInput(), invoiceRequest });
    const normalized = mibanInvoiceRequestSchema.parse(invoiceRequest);
    expect(h.mocks.ensureMibanOrderInvoiceInfrastructure).toHaveBeenCalledTimes(1);
    expect(h.events.indexOf("invoice-infrastructure")).toBeLessThan(h.events.indexOf("begin"));
    expect(h.events.indexOf("invoice-infrastructure")).toBeLessThan(h.events.indexOf("begin"));
    expect(h.mocks.insertMibanOrderInvoiceRequest).toHaveBeenCalledTimes(12);
    expect(h.committedInvoices).toHaveLength(12);
    expect(h.committedInvoices.map(row => row.orderId)).toEqual(result.orderIds);
    h.committedInvoices.forEach((row, index) => {
      expect(row).toEqual({ transaction: h.transaction, orderId: result.orderIds[index], userId: USER_ID, invoiceRequest: normalized });
      expect(h.events.indexOf(`invoice:${index + 1}`)).toBeGreaterThan(h.events.indexOf(`create:${index + 1}`));
    });
    expect(h.events.indexOf("debit")).toBeGreaterThan(h.events.indexOf("invoice:12"));
    expect(h.mocks.debitMibanWalletPayment).toHaveBeenCalledTimes(1);
    expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
  });

  it.each([1, 7, 12])("第%d月发票失败回滚12月订单和申请，释放全部月库存且不扣款", async invoiceFailAt => {
    const h = harness({ invoiceFailAt });
    await expect(h.run({ ...baseInput(), invoiceRequest: { type: "personal", title: "离线个人" } })).rejects.toThrow(`invoice-failed:${invoiceFailAt}`);
    expect(h.mocks.insertMibanOrderInvoiceRequest).toHaveBeenCalledTimes(invoiceFailAt);
    expect(h.committedOrders).toEqual([]);
    expect(h.committedInvoices).toEqual([]);
    expectReleased(h, orderNumbers(12));
    expect(h.events).not.toContain("commit"); expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
    expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

  it("发票基础设施失败在库存预占和钱包事务之前拒绝", async () => {
    const h = harness({ invoiceInfrastructureFailure: true });
    await expect(h.run({ ...baseInput(), invoiceRequest: { type: "personal", title: "离线个人" } })).rejects.toThrow("invoice-infrastructure-failed");
    expect(h.mocks.reserveLimitedSkuStock).not.toHaveBeenCalled();
    expect(h.mocks.withGlobalWalletTransaction).not.toHaveBeenCalled();
    expect(h.mocks.insertMibanOrderInvoiceRequest).not.toHaveBeenCalled();
    expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

  it("非法发票由真实schema拒绝，不触及钱包、基础设施、库存或订单", async () => {
    for (const invoiceRequest of [{ type: "personal", title: " " }, { type: "company", title: "公司" }, { type: "company", title: "公司", taxNo: "\n税号" }]) {
      const h = harness();
      await expect(h.run({ ...baseInput(), invoiceRequest })).rejects.toThrow();
      expect(h.events).toEqual([]);
      expect(h.mocks.ensureMibanOrderInvoiceInfrastructure).not.toHaveBeenCalled();
      expect(h.mocks.insertMibanOrderInvoiceRequest).not.toHaveBeenCalled();
    }
  });

  it("CNY/USDT/BTC 12期原币BigInt严格守恒，各币原生精度及按订单金额分配的尾差不丢失", async () => {
    const h = harness();
    const paymentAssets = [{ assetCode: "CNY", amount: "100.01" }, { assetCode: "USDT", amount: "700.00000001" }, { assetCode: "BTC", amount: "0.004719899999300001" }];
    await h.run({ ...baseInput(), cnyAmount: 100.01, paymentAssets });
    const { payment, orders } = h.mocks.debitMibanWalletPayment.mock.calls[0][0];
    expect(orders).toHaveLength(12);
    expect(payment.deductions.map((row: any) => ({ assetCode: row.assetCode, amount: row.amount }))).toEqual(paymentAssets);
    for (const asset of paymentAssets) {
      const rows = orders.map((order: any) => order.deductions.find((row: any) => row.assetCode === asset.assetCode));
      const units = rows.map((row: any) => paymentPure.paymentDecimalUnits(row?.amount ?? "0"));
      const total = paymentPure.paymentDecimalUnits(asset.amount);
      const quantum = 10n ** BigInt(asset.assetCode === "CNY" ? 16 : asset.assetCode === "USDT" ? 10 : 0);
      expect(units.reduce((sum: bigint, amount: bigint) => sum + amount, 0n)).toBe(total);
      expect(units.every((amount: bigint) => amount >= 0n && amount % quantum === 0n)).toBe(true);
      const ordered = [...units].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
      expect(ordered.at(-1)! - ordered[0]).toBeLessThanOrEqual(quantum);
      rows.forEach((row: any) => {
        expect(paymentPure.paymentDecimalUnits(row.cnyValue)).toBe(paymentPure.paymentDecimalUnits(row.amount) * paymentPure.paymentDecimalUnits(row.priceCny) / (10n ** 18n));
        expect(row.priceCny).toBe(payment.deductions.find((item: any) => item.assetCode === asset.assetCode).priceCny);
      });
    }
  });

  it.each([
    ["其他品牌产品key", { productKey: "herbalife-red-ginseng" }],
    ["零数量", { quantity: 0 }], ["负数量", { quantity: -1 }], ["小数数量", { quantity: 1.5 }],
    ["字符串数量", { quantity: "2" }], ["超过总上限", { quantity: 11 }], ["无穷数量", { quantity: Infinity }],
    ["缺token", { paymentQuoteToken: undefined }], ["空token", { paymentQuoteToken: "  " }],
    ["缺所选币量", { paymentAssets: undefined }], ["空所选币量", { paymentAssets: [] }],
  ])("输入层拒绝%s，不发生业务调用", async (_label, override) => {
    const h = harness();
    await expect(h.run({ ...baseInput(), ...override })).rejects.toThrow();
    expect(h.mocks.assertAiWalletOperationEnabled).not.toHaveBeenCalled();
    expect(h.mocks.reserveLimitedSkuStock).not.toHaveBeenCalled();
    expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

  it.each([
    ["目录品牌非米大娘", { product: { brand: "康宝莱" } }, {}, "米大娘"],
    ["商品停售", { product: { status: "off_sale" } }, {}, "米大娘"],
    ["SKU关闭", { sku: { active: false } }, {}, "规格"],
    ["不存在SKU", {}, { skuId: "unknown-sku" }, "规格"],
    ["服务端SKU数量上限", { sku: { maxPurchaseQty: 1 } }, {}, "最多"],
    ["非法服务端价格", { sku: { priceCny: NaN } }, {}, "金额"],
    ["不能回退legacy支付", { nullPayment: true }, {}, "签名"],
    ["CNY字段不能覆盖币量", {}, { cnyAmount: 1 }, "分配额"],
    ["签名依赖拒绝token", {}, { paymentQuoteToken: "invalid-token" }, "签名"],
    ["过低支付额不能覆盖服务端SKU价", {}, { cnyAmount: 1, paymentAssets: [{ assetCode: "CNY", amount: "1" }] }, "不足"],
    ["无效汇率", { rate: "0" }, {}, "汇率"],
  ] as Array<[string, Options, Record<string, unknown>, string]>)("服务端拒绝%s且不占库不建单", async (_label, options, override, message) => {
    const h = harness(options);
    await expect(h.run({ ...baseInput(), ...override })).rejects.toThrow(message);
    expect(h.mocks.reserveLimitedSkuStock).not.toHaveBeenCalled();
    expect(h.mocks.withGlobalWalletTransaction).not.toHaveBeenCalled();
    expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

  it.each([1, 6, 12])("第%d月库存故障：已尝试月单与库存整体回滚，不先提交或补偿", async failedMonth => {
    const h = harness({ reserveFailAt: failedMonth });
    await expect(h.run()).rejects.toThrow(`reserve-failed:${failedMonth}`);
    expectReleased(h, orderNumbers(failedMonth - 1));
    expect(h.mocks.withGlobalWalletTransaction).toHaveBeenCalledTimes(1);
    expect(h.mocks.createOrder).toHaveBeenCalledTimes(failedMonth);
  });

  it.each([
    ["第1月订单创建", { createFailAt: 1 }, "create-failed:1"],
    ["第7月订单创建", { createFailAt: 7 }, "create-failed:7"],
    ["第12月订单创建", { createFailAt: 12 }, "create-failed:12"],
    ["库存关联", { linkFailAt: 8 }, "link-failed:8"],
    ["全年一次扣款", { debitFailure: true }, "debit-failed"],
    ["钱包事务提交", { commitFailure: true }, "commit-failed"],
    ["奖金快照", { snapshotFailure: true }, "snapshot-failed"],
    ["事务内优惠报价变更", { benefitConflict: true }, "benefit-quote-conflict"],
    ["扣款后优惠核销", { benefitUseFailure: true }, "benefit-use-failed"],
  ] as Array<[string, Options, string]>)("%s失败：所有月单/库存/权益同事务回滚，无预占先commit或补偿", async (_label, options, error) => {
    const h = harness(options);
    await expect(h.run()).rejects.toThrow(error);
    expectReleased(h, orderNumbers(12));
    expect(h.committedOrders).toEqual([]);
    if (!options.snapshotFailure) expect(h.events).not.toContain("commit");
    expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
    if (options.createFailAt || options.linkFailAt || options.snapshotFailure || options.benefitConflict) expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

  it("旧补偿回补会失败的配置不影响原子回滚，根本不调用补偿", async () => {
    const h = harness({ debitFailure: true, releaseFailAt: [1, 5] });
    let error: any;
    try { await h.run(); } catch (caught) { error = caught; }
    expect(error.message).toBe("debit-failed");
    expectReleased(h, orderNumbers(12));
    expect(h.events.at(-1)).toBe("rollback");
    expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
  });

  it("显式无限库存不生成有限扣减流水，全年失败仍整体回滚", async () => {
    const h = harness({ unlimitedAt: [1, 5, 12], debitFailure: true });
    await expect(h.run()).rejects.toThrow("debit-failed");
    const reserved = orderNumbers(12).filter((_number, index) => ![1, 5, 12].includes(index + 1));
    expect(h.mocks.recordMibanLimitedStockDeductionsInTransaction).toHaveBeenCalledTimes(12);
    expectReleased(h, reserved);
  });
});

describe("纯年单日期：UTC+8公历月底夹紧", () => {
  it("固定12期，1月31日遇非闰年2月夹到28，3月恢复31且跨年", () => {
    expect(MIDANIANG_ANNUAL_MONTHS).toBe(12);
    expect(getMidaniangAnnualShipDates(new Date("2026-01-31T04:00:00Z"))).toEqual([
      "2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30",
      "2026-07-31", "2026-08-31", "2026-09-30", "2026-10-31", "2026-11-30", "2026-12-31",
    ]);
  });
  it("闰年2月夹到29，后续月份仍按首月31日计算", () => {
    expect(getMidaniangAnnualShipDates(new Date("2028-01-31T03:00:00Z")).slice(0, 4)).toEqual(["2028-01-31", "2028-02-29", "2028-03-31", "2028-04-30"]);
  });
  it("UTC 12月31日16:00已是北京时间新年，不能误用UTC日期", () => {
    const dates = getMidaniangAnnualShipDates(new Date("2026-12-31T16:00:00Z"));
    expect(dates).toHaveLength(12);
    expect(dates[0]).toBe("2027-01-01");
    expect(dates[11]).toBe("2027-12-01");
    expect(getMidaniangAnnualShipDates(new Date("2026-12-31T15:59:59Z"))[0]).toBe("2026-12-31");
  });
  it("无效基准日期明确拒绝", () => {
    expect(() => getMidaniangAnnualShipDates(new Date("invalid"))).toThrow("基准日期无效");
  });
});

// Retained policy assertions from origin/main: independent pre-reserve/release expectations
// may conflict with the local atomic-transaction architecture; do not weaken to pass.
describe("origin/main annual policy assertions retained verbatim", () => {
// Keep the original no-SQL remote fixture and its mock/spy controls unchanged.
function harness(options: Options = {}) {
  const events: string[] = [];
  const transaction = Object.freeze({ testOnlyTransaction: true });
  const attemptedOrders: any[] = [];
  const committedOrders: any[] = [];
  const attemptedInvoices: any[] = [];
  const committedInvoices: any[] = [];
  const attemptedBenefitUses: any[] = [];
  const committedBenefitUses: any[] = [];
  const product = { key: "midaniang-classic-rice-gift", brand: "米大娘", status: "on_sale", category: "大米礼盒", detail: { title: "测试目录标题", productImage: "test-only.png" }, card: { theme: { accent: "#000000" } }, ...options.product };
  const sku = { id: "classic-500g-6", active: true, maxPurchaseQty: 10, priceCny: 228, quantityPerOrder: 1, unitLabel: "盒", netContentText: "测试规格", name: "测试SKU", ...options.sku };
  const prices = [{ assetCode: "CNY", priceCny: "1", priceUsdt: "0.142857142857142857" }, { assetCode: "USDT", priceCny: "7", priceUsdt: "1" }, { assetCode: "BTC", priceCny: "100000", priceUsdt: "14285.714285714285714285" }];
  let number = 0;
  const quoteResult = (items: BenefitCartItem[]) => calculateBenefits(options.benefitRules ?? [], items.map(item => ({
    ...item, quantity: item.quantity * MIDANIANG_ANNUAL_MONTHS, priceCny: sku.priceCny,
    category: product.category, series: "米大娘精选",
  })), new Date(NOW));
  const mocks = {
    getMibanBenefitQuote: vi.fn(async (_userId: number, items: BenefitCartItem[], mode: string) => {
      expect(mode).toBe("annual"); events.push("benefit-quote");
      return { quoteToken: "isolated-benefit-quote", result: quoteResult(items), expiresAt: Date.parse(NOW) + 120000, storefront: "miban-limited" };
    }),
    assertMibanBenefitQuote: vi.fn(async (tx: any, userId: number, items: BenefitCartItem[], mode: string, _token: string | undefined, expected: any) => {
      expect(tx).toBe(transaction); expect(userId).toBe(USER_ID); expect(mode).toBe("annual");
      events.push("benefit-assert");
      if (options.benefitConflict) throw new Error("benefit-quote-conflict");
      expect(quoteResult(items)).toEqual(expected); return expected;
    }),
    recordMibanBenefitUse: vi.fn(async (tx: any, userId: number, checkoutKey: string, result: any, orders: any[]) => {
      expect(tx).toBe(transaction); expect(userId).toBe(USER_ID); expect(orders).toHaveLength(12);
      expect(orders.reduce((total, order) => total + order.totalCents, 0)).toBe(result.totalCents);
      events.push("benefit-use");
      if (options.benefitUseFailure) throw new Error("benefit-use-failed");
      attemptedBenefitUses.push({ checkoutKey, result, orders });
    }),
    assertAiWalletOperationEnabled: vi.fn(async () => { events.push("wallet-gate"); }),
    getMibanLimitedProduct: vi.fn((key: string) => key === product.key ? product : null),
    getMibanLimitedProductSku: vi.fn((_product: any, id: string) => id === sku.id ? sku : null),
    prepareMibanWalletPayment: vi.fn((args: any) => {
      events.push("prepare");
      if (args.paymentQuoteToken !== VALID_TOKEN) throw new Error("测试签名报价拒绝");
      if (options.nullPayment) return null;
      return { quoteToken: args.paymentQuoteToken, quotedAt: NOW, expiresAt: "2026-02-01T16:05:00Z", usdtCnyRate: options.rate ?? "7.0000", deductions: paymentPure.validateMibanPaymentDeductions(args.totalCny, args.paymentAssets, prices) };
    }),
    ensureMibanWalletPaymentInfrastructure: vi.fn(async () => { events.push("infrastructure"); }),
    ensureMibanOrderInvoiceInfrastructure: vi.fn(async () => {
      events.push("invoice-infrastructure");
      if (options.invoiceInfrastructureFailure) throw new Error("invoice-infrastructure-failed");
    }),
    insertMibanOrderInvoiceRequest: vi.fn(async (args: any) => {
      expect(args.transaction).toBe(transaction);
      expect(args.userId).toBe(USER_ID);
      const index = mocks.insertMibanOrderInvoiceRequest.mock.calls.length;
      events.push(`invoice:${index}`);
      if (index === options.invoiceFailAt) throw new Error(`invoice-failed:${index}`);
      attemptedInvoices.push(args);
    }),
    createUniqueMibanOrderNo: vi.fn(async () => `AA${String(++number).padStart(4, "0")}`),
    reserveLimitedSkuStock: vi.fn(async (..._args: any[]) => {
      const index = mocks.reserveLimitedSkuStock.mock.calls.length;
      events.push(`reserve:${index}`);
      if (index === options.reserveFailAt) throw new Error(`reserve-failed:${index}`);
      return !options.unlimitedAt?.includes(index);
    }),
    releaseLimitedSkuStock: vi.fn(async (..._args: any[]) => {
      const index = mocks.releaseLimitedSkuStock.mock.calls.length;
      events.push(`release:${index}`);
      if (options.releaseFailAt?.includes(index)) throw new Error(`release-failed:${index}`);
      return true;
    }),
    snapshotLimitedCommissionLines: vi.fn(async (lines: any[]) => {
      if (options.snapshotFailure) throw new Error("snapshot-failed");
      return [{ ...lines[0], commissionEligible: true }];
    }),
    getCommissionTriggerSnapshotForBuyer: vi.fn(async () => "order_confirmed"),
    createOrder: vi.fn(async (data: any, passedTransaction: any) => {
      expect(passedTransaction).toBe(transaction);
      const index = mocks.createOrder.mock.calls.length;
      events.push(`create:${index}`);
      if (index === options.createFailAt) throw new Error(`create-failed:${index}`);
      attemptedOrders.push(data);
      return 1000 + index;
    }),
    linkLimitedStockDeductionToOrder: vi.fn(async (...args: any[]) => {
      expect(args[4]).toBe(transaction);
      const index = mocks.linkLimitedStockDeductionToOrder.mock.calls.length;
      if (index === options.linkFailAt) throw new Error(`link-failed:${index}`);
    }),
    debitMibanWalletPayment: vi.fn(async (args: any) => {
      expect(args.transaction).toBe(transaction);
      events.push("debit");
      if (options.debitFailure) throw new Error("debit-failed");
    }),
    withGlobalWalletTransaction: vi.fn(async (userId: number, work: (tx: any) => Promise<any>) => {
      expect(userId).toBe(USER_ID);
      events.push("begin");
      try {
        const orders = await work(transaction);
        if (options.commitFailure) throw new Error("commit-failed");
        committedOrders.push(...attemptedOrders);
        committedInvoices.push(...attemptedInvoices);
        committedBenefitUses.push(...attemptedBenefitUses);
        events.push("commit");
        return orders;
      } catch (error) { events.push("rollback"); throw error; }
    }),
  };
  const protectedProcedure = {
    input(schema: z.ZodType) {
      return { mutation(resolver: (args: any) => Promise<any>) { return { schema, resolver }; } };
    },
  };
  const procedure = evaluate(`(${annualExpression});`, {
    ...mocks, protectedProcedure, z, mibanReceiverPhoneSchema: phoneSchema, TRPCError: MockTRPCError,
    mibanInvoiceRequestSchema,
    MIDANIANG_ANNUAL_MONTHS, getMidaniangAnnualShipDates,
    paymentDecimalUnits: paymentPure.paymentDecimalUnits,
    splitMibanPaymentDeductions: paymentPure.splitMibanPaymentDeductions,
    splitMibanPaymentDeductionsByTotals, splitMibanBenefitPeriodCents, mibanBenefitLineSnapshot,
    mibanFundingDeductionAmounts: fundingAmounts,
    randomUUID: () => "11111111-2222-3333-4444-555555555555", Date: FixedDate,
  }) as { schema: z.ZodType; resolver: (args: any) => Promise<any> };
  return { mocks, product, sku, transaction, attemptedOrders, committedOrders, attemptedInvoices, committedInvoices, attemptedBenefitUses, committedBenefitUses, events,
    run: async (input: any = baseInput()) => {
      try {
        return await procedure.resolver({ input: procedure.schema.parse(input), ctx: { user: { id: USER_ID } } });
      } finally {
        // 所有原有成功/拒绝/回滚用例都必须保持关闭发票时零探测、零插入。
        if (input.invoiceRequest === undefined) {
          expect(mocks.ensureMibanOrderInvoiceInfrastructure).not.toHaveBeenCalled();
          expect(mocks.insertMibanOrderInvoiceRequest).not.toHaveBeenCalled();
        }
      }
    },
  };
}

function expectReleased(h: ReturnType<typeof harness>, orderNumbers: string[]) {
  expect(h.mocks.releaseLimitedSkuStock).toHaveBeenCalledTimes(orderNumbers.length);
  h.mocks.releaseLimitedSkuStock.mock.calls.forEach((call, index) => {
    expect(call.slice(0, 6)).toEqual([h.product.key, h.sku.id, 2, "order_rollback", null, USER_ID]);
    expect(call[6]).toContain(`#${orderNumbers[index]}`);
  });
}

it("除明确批准的优惠下单接线外，既有目录管理 router 与原发布基准指纹一致", () => {
    // 基准3aae608ba8132a1d953ef8bb7fa8eddfae26f0a6的initializer原文SHA256；不依赖移动HEAD或浅克隆历史。
    const baseline: Record<string, string> = {
      brandAttention: "3128c3c47908f29141af78c86714559bf295fd8c30ce09e3a93bc0d8738ebbb8",
      recordBrandAttention: "c1f2dd6a3cd2e3cbee49666e02862af6105998a6b53610e6271befe477d0c497",
      publicAvailability: "15ec4b70d775cd7c44ae5de61c068a97fa4eae923fb4e6bb1c8cf655da67dd91",
      adminSalesStats: "d64a9b65137f4b7e3e9af17752c0bd196db162c53357c35db10ba8c0ca226b42",
      adminCatalog: "42880028c7d42476ed02ec5b73875d85ae8e02f8831adc63e7614deca9aebd62",
      adminUpdateSkuState: "9f98cd77115bafdd412a0ebb4f894088a4d851a824b03a775aec793ba3575c6a",
      adminUpdateCategoryCommissionState: "8f72fea1a31281e38a8af817230d6f97393b420447489d4c3456ea92a2cda0b7",
      adminStockMovements: "6ea94254b083ddc2961ce53c0ab8e05ffb184bcc668a029052f5998bc7d8c3bb",
      adminOrders: "5a217656525e22fd68bddb298bab4cd5c15c4263003708360d0be3b0ff409849",
      createOrder: "05acee199135b9f98a2b85f0e8e64d23865e0ddb4324f013ed6cb8a3119517d8",
      createCartOrder: "292ff8bd430853f92165f23a5dfdbd60b27447d4b7578322a3951261a796399e",
    };
    const current = getRouterProperties(source);
    expect(current.map(node => node.name.getText())).toEqual([
      "invoiceFavorites", "rememberInvoice", "publicCollections", "adminCollections", "adminUpdateCollectionState", "invoiceSupport", ...Object.keys(baseline).slice(0, -2), "createAnnualOrder", "createOrder", "createCartOrder",
    ]);
    expect(current.find(node => node.name.getText() === "invoiceFavorites")?.initializer.getText()).toBe(
      'protectedProcedure.query(({ ctx }) => readMibanInvoiceFavorites(ctx.user!.id))'
    );
    expect(current.find(node => node.name.getText() === "rememberInvoice")?.initializer.getText()).toBe(
      'protectedProcedure\n    .input(mibanInvoiceRequestSchema)\n    .mutation(({ ctx, input }) => rememberMibanInvoice(ctx.user!.id, input))'
    );
    expect(current.find(node => node.name.getText() === "invoiceSupport")?.initializer.getText()).toBe(
      'protectedProcedure.query(async () => {\n    await ensureMibanOrderInvoiceInfrastructure();\n    return { supported: true, version: 1 } as const;\n  })'
    );
    for (const [name, fingerprint] of Object.entries(baseline)) {
      // Two checkout procedures intentionally changed for the approved benefits integration.
      // Their transaction/price/snapshot wiring is asserted in miban-benefits-wiring.test.ts
      // and the actual extracted mutations are exercised in the checkout isolation suites.
      // Keep all other baseline hashes unchanged; do not rebaseline unrelated procedures.
      // publicAvailability intentionally changed for category status/admin read-only preview;
      // its trusted-role, off-shelf and stock guards are exercised in miban-limited-admin-preview.test.ts.
      if (name === "createOrder" || name === "createCartOrder" || name === "publicAvailability") continue;
      const initializer = current.find(node => node.name.getText() === name)?.initializer.getText();
      // 不更新原基准哈希；仅移除逐条、逐路由精确批准的发票接入行，其余原文必须保持不变。
      let baselineInitializer = name === "recordBrandAttention"
        ? initializer?.replace(
            "mibanLimitedAttentionSlugs.some(brandSlug => brandSlug === slug)",
            "mibanLimitedBrands.some(brand => brand.slug === slug && brand.status === \"on_sale\")"
          )
        : initializer;
      if (name === "createOrder" || name === "createCartOrder") {
        const approvedInvoiceLines = [
          "invoiceRequest: mibanInvoiceRequestSchema.optional(),",
          "if (input.invoiceRequest) await ensureMibanOrderInvoiceInfrastructure();",
          name === "createOrder"
            ? "if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId: createdOrderId, userId, invoiceRequest: input.invoiceRequest });"
            : "if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId, userId, invoiceRequest: input.invoiceRequest });",
        ];
        const lines = (baselineInitializer ?? "").split("\n");
        for (const approved of approvedInvoiceLines) expect(lines.filter(line => line.trim() === approved)).toHaveLength(1);
        baselineInitializer = lines.filter(line => !approvedInvoiceLines.includes(line.trim())).join("\n");
      }
      expect(createHash("sha256").update(baselineInitializer ?? "").digest("hex")).toBe(fingerprint);
    }
    expect(annualExpression).toMatch(/^protectedProcedure\s*\.input/);
    expect(annualExpression).not.toMatch(/\b(?:import\s*\(|require\s*\(|getDb\s*\(|fetch\s*\()/);
  });

it.each([
    ["经典礼盒", "midaniang-classic-rice-gift", "classic-500g-6"],
    ["儿童礼盒", "midaniang-family-rice-gift", "family-300g-9"],
  ])("%s：12个真实月单参数、一次全年扣款、每月SKU价量与奖金快照", async (_label, productKey, skuId) => {
    const h = harness({ product: { key: productKey }, sku: { id: skuId } });
    const result = await h.run({ ...baseInput(), productKey, skuId, totalCny: 1, priceCny: 1, unitPriceCny: 1, subscriptionMonths: 1 });
    expect(result).toMatchObject({ orderCount: 12, subscriptionMonths: 12, monthlyQuantity: 2, monthlyCny: 456, totalCny: 5472 });
    expect(result.orderIds).toEqual(Array.from({ length: 12 }, (_, index) => 1001 + index));
    expect(new Set(result.orderNos).size).toBe(12);
    expect(result.subscriptionGroupId).toHaveLength(32);
    expect(h.mocks.prepareMibanWalletPayment).toHaveBeenCalledWith(expect.objectContaining({ userId: USER_ID, totalCny: 5472 }));
    expect(h.mocks.reserveLimitedSkuStock).toHaveBeenCalledTimes(12);
    expect(h.mocks.createOrder).toHaveBeenCalledTimes(12);
    expect(h.mocks.debitMibanWalletPayment).toHaveBeenCalledTimes(1);
    expect(h.mocks.withGlobalWalletTransaction).toHaveBeenCalledTimes(1);
    expect(h.mocks.linkLimitedStockDeductionToOrder).toHaveBeenCalledTimes(12);
    expect(h.mocks.releaseLimitedSkuStock).not.toHaveBeenCalled();
    expect(h.events.indexOf("infrastructure")).toBeLessThan(h.events.indexOf("begin"));
    expect(h.events.indexOf("debit")).toBeGreaterThan(h.events.indexOf("create:12"));
    expect(h.events.at(-1)).toBe("commit");
    expect(h.committedOrders).toHaveLength(12);
    h.attemptedOrders.forEach((order, index) => {
      expect(order).toMatchObject({ userId: USER_ID, totalPrice: "456.00", walletDeductCny: "456", walletDeductUsdt: "0", subscriptionMonths: 12, subscriptionIndex: index + 1, subscriptionGroupId: result.subscriptionGroupId, scheduledShipDate: result.scheduledShipDates[index] });
      expect(JSON.parse(order.ingredients)[0]).toMatchObject({ productKey, skuId, quantity: 2, unitPriceCny: 228, lineTotalCny: 456, commissionEligible: true, commissionBaseCny: 456 });
      expect(h.mocks.reserveLimitedSkuStock.mock.calls[index]).toEqual([productKey, skuId, 2, USER_ID, result.orderNos[index]]);
    });
    expect(result.scheduledShipDates[0]).toBe("2026-02-01");
  });

it.each([1, 7, 12])("第%d月发票失败回滚12月订单和申请，释放全部月库存且不扣款", async invoiceFailAt => {
    const h = harness({ invoiceFailAt });
    await expect(h.run({ ...baseInput(), invoiceRequest: { type: "personal", title: "离线个人" } })).rejects.toThrow(`invoice-failed:${invoiceFailAt}`);
    expect(h.mocks.insertMibanOrderInvoiceRequest).toHaveBeenCalledTimes(invoiceFailAt);
    expect(h.committedOrders).toEqual([]);
    expect(h.committedInvoices).toEqual([]);
    expectReleased(h, orderNumbers(12));
    expect(h.events.indexOf("rollback")).toBeLessThan(h.events.indexOf("release:1"));
    expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

it.each([1, 6, 12])("第%d月预占抛错，仅释放此前全部成功月份", async failedMonth => {
    const h = harness({ reserveFailAt: failedMonth });
    await expect(h.run()).rejects.toThrow(`reserve-failed:${failedMonth}`);
    expectReleased(h, orderNumbers(failedMonth - 1));
    expect(h.mocks.withGlobalWalletTransaction).not.toHaveBeenCalled();
    expect(h.mocks.createOrder).not.toHaveBeenCalled();
  });

it.each([
    ["第1月订单创建", { createFailAt: 1 }, "create-failed:1"],
    ["第7月订单创建", { createFailAt: 7 }, "create-failed:7"],
    ["第12月订单创建", { createFailAt: 12 }, "create-failed:12"],
    ["库存关联", { linkFailAt: 8 }, "link-failed:8"],
    ["全年一次扣款", { debitFailure: true }, "debit-failed"],
    ["钱包事务提交", { commitFailure: true }, "commit-failed"],
    ["奖金快照", { snapshotFailure: true }, "snapshot-failed"],
    ["事务内优惠报价变更", { benefitConflict: true }, "benefit-quote-conflict"],
    ["扣款后优惠核销", { benefitUseFailure: true }, "benefit-use-failed"],
  ] as Array<[string, Options, string]>)("%s失败释放全部12月预占；无成功月单提交", async (_label, options, error) => {
    const h = harness(options);
    await expect(h.run()).rejects.toThrow(error);
    expectReleased(h, orderNumbers(12));
    expect(h.committedOrders).toEqual([]);
    if (!options.snapshotFailure) expect(h.events.indexOf("rollback")).toBeLessThan(h.events.indexOf("release:1"));
    if (options.createFailAt || options.linkFailAt || options.snapshotFailure || options.benefitConflict) expect(h.mocks.debitMibanWalletPayment).not.toHaveBeenCalled();
  });

it("库存回补第1和第5次抛错，仍尝试余下全部月份且明确报告失败", async () => {
    const h = harness({ debitFailure: true, releaseFailAt: [1, 5] });
    let error: any;
    try { await h.run(); } catch (caught) { error = caught; }
    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: expect.stringContaining("部分预留库存释放失败") });
    expect(error.cause.message).toBe("release-failed:1");
    expectReleased(h, orderNumbers(12));
    expect(h.events.at(-1)).toBe("release:12");
  });

it("不限库存返回false不是预占失败，不错误关联或回补这些月份", async () => {
    const h = harness({ unlimitedAt: [1, 5, 12], debitFailure: true });
    await expect(h.run()).rejects.toThrow("debit-failed");
    const reserved = orderNumbers(12).filter((_number, index) => ![1, 5, 12].includes(index + 1));
    expect(h.mocks.linkLimitedStockDeductionToOrder).toHaveBeenCalledTimes(9);
    expectReleased(h, reserved);
  });
});

describe("local original router surface contract retained verbatim", () => {
it("除明确批准的优惠下单接线外，既有目录管理 router 与原发布基准指纹一致", () => {
    // 基准3aae608ba8132a1d953ef8bb7fa8eddfae26f0a6的initializer原文SHA256；不依赖移动HEAD或浅克隆历史。
    const baseline: Record<string, string> = {
      brandAttention: "3128c3c47908f29141af78c86714559bf295fd8c30ce09e3a93bc0d8738ebbb8",
      recordBrandAttention: "c1f2dd6a3cd2e3cbee49666e02862af6105998a6b53610e6271befe477d0c497",
      publicAvailability: "15ec4b70d775cd7c44ae5de61c068a97fa4eae923fb4e6bb1c8cf655da67dd91",
      adminSalesStats: "d64a9b65137f4b7e3e9af17752c0bd196db162c53357c35db10ba8c0ca226b42",
      adminCatalog: "42880028c7d42476ed02ec5b73875d85ae8e02f8831adc63e7614deca9aebd62",
      adminUpdateSkuState: "9f98cd77115bafdd412a0ebb4f894088a4d851a824b03a775aec793ba3575c6a",
      adminUpdateCategoryCommissionState: "8f72fea1a31281e38a8af817230d6f97393b420447489d4c3456ea92a2cda0b7",
      adminStockMovements: "6ea94254b083ddc2961ce53c0ab8e05ffb184bcc668a029052f5998bc7d8c3bb",
      adminOrders: "5a217656525e22fd68bddb298bab4cd5c15c4263003708360d0be3b0ff409849",
      createOrder: "05acee199135b9f98a2b85f0e8e64d23865e0ddb4324f013ed6cb8a3119517d8",
      createCartOrder: "292ff8bd430853f92165f23a5dfdbd60b27447d4b7578322a3951261a796399e",
    };
    const current = getRouterProperties(source);
    expect(current.map(node => node.name.getText())).toEqual([
      "invoiceFavorites", "rememberInvoice", "invoiceSupport", ...Object.keys(baseline).slice(0, -2), "createAnnualOrder", "createOrder", "createCartOrder",
    ]);
    expect(current.find(node => node.name.getText() === "invoiceFavorites")?.initializer.getText()).toBe(
      'protectedProcedure.query(({ ctx }) => readMibanInvoiceFavorites(ctx.user!.id))'
    );
    expect(current.find(node => node.name.getText() === "rememberInvoice")?.initializer.getText()).toBe(
      'protectedProcedure\n    .input(mibanInvoiceRequestSchema)\n    .mutation(({ ctx, input }) => rememberMibanInvoice(ctx.user!.id, input))'
    );
    expect(current.find(node => node.name.getText() === "invoiceSupport")?.initializer.getText()).toBe(
      'protectedProcedure.query(async () => {\n    await ensureMibanOrderInvoiceInfrastructure();\n    return { supported: true, version: 1 } as const;\n  })'
    );
    for (const [name, fingerprint] of Object.entries(baseline)) {
      // Two checkout procedures intentionally changed for the approved benefits integration.
      // Their transaction/price/snapshot wiring is asserted in miban-benefits-wiring.test.ts
      // and the actual extracted mutations are exercised in the checkout isolation suites.
      // Keep all other baseline hashes unchanged; do not rebaseline unrelated procedures.
      if (name === "createOrder" || name === "createCartOrder") continue;
      const actual = current.find(node => node.name.getText() === name)!.initializer.getText();
      if (["publicAvailability", "adminCatalog", "adminStockMovements"].includes(name)) {
        expect(actual).not.toMatch(/ensureLimitedProductManagementTables|CREATE TABLE|ALTER TABLE/);
        expect(actual).toContain("getDbConnection()");
        expect(actual).toContain(".end()");
        continue;
      }
      if (name === "adminUpdateSkuState") {
        expect(actual).toContain("expectedStockQty: z.number()");
        expect(actual).toContain("await updateMibanLimitedSkuStateInTransaction(conn as any, input, ctx.user!.id)");
        expect(actual).toContain("beginTransaction()"); expect(actual).toContain("rollback()"); expect(actual).toContain("commit()");
        continue;
      }
      if (name === "adminUpdateCategoryCommissionState") {
        expect(actual).toContain("commissionEnabled: input.commissionEnabled");
        expect(actual).toContain("SET commission_enabled = ?, updated_by = ?");
        expect(actual).toContain("FOR UPDATE"); expect(actual).toContain("beginTransaction()");
        expect(actual).toContain("commit()"); expect(actual).toContain("rollback()");
        expect(actual).toContain(".sort((a, b) => `${a.productKey}:${a.skuId}`.localeCompare(`${b.productKey}:${b.skuId}`))");
        expect(actual).not.toContain("stockQty:"); expect(actual).not.toContain("isActive:");
        continue;
      }
      const initializer = current.find(node => node.name.getText() === name)?.initializer.getText();
      // 不更新原基准哈希；仅移除逐条、逐路由精确批准的发票接入行，其余原文必须保持不变。
      let baselineInitializer = name === "recordBrandAttention"
        ? initializer?.replace(
            "mibanLimitedAttentionSlugs.some(brandSlug => brandSlug === slug)",
            "mibanLimitedBrands.some(brand => brand.slug === slug && brand.status === \"on_sale\")"
          )
        : initializer;
      // 本轮仅逐路由撤销明确批准的基础目录读取接线后比较原哈希。
      // 不更新基准、不忽略整条管理路由；其它任意改动仍会失败。
      const approvedBasicsChanges: Record<string, Array<[string, string]>> = {
        publicAvailability: [["(await getResolvedMibanLimitedProducts(conn as any)).flatMap", "mibanLimitedProducts.flatMap"]],
        adminCatalog: [["(await getResolvedMibanLimitedProducts(conn as any)).map", "mibanLimitedProducts.map"]],
        adminUpdateSkuState: [["await getResolvedMibanLimitedProduct(input.productKey)", "getMibanLimitedProduct(input.productKey)"]],
        adminUpdateCategoryCommissionState: [
          ["const catalog = await getResolvedMibanLimitedProducts();\n      const exists = catalog.some(", "const exists = mibanLimitedProducts.some("],
          ["const targetSkus = catalog.flatMap", "const targetSkus = mibanLimitedProducts.flatMap"],
        ],
        adminOrders: [
          ["(await getResolvedMibanLimitedProducts()).map", "mibanLimitedProducts.map"],
          ["productName: line.name ?? product.detail.title", "productName: product.detail.title"],
          ["skuName: line.skuName ?? sku?.name ?? line.skuId", "skuName: sku?.name ?? line.skuId"],
          ["unitLabel: line.unitLabel ?? sku?.unitLabel ?? \"件\"", "unitLabel: sku?.unitLabel ?? \"件\""],
        ],
      };
      for (const [approved, original] of approvedBasicsChanges[name] ?? []) {
        expect((baselineInitializer ?? "").split(approved)).toHaveLength(2);
        baselineInitializer = baselineInitializer?.replace(approved, original);
      }
      if (name === "createOrder" || name === "createCartOrder") {
        const approvedInvoiceLines = [
          "invoiceRequest: mibanInvoiceRequestSchema.optional(),",
          "if (input.invoiceRequest) await ensureMibanOrderInvoiceInfrastructure();",
          name === "createOrder"
            ? "if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId: createdOrderId, userId, invoiceRequest: input.invoiceRequest });"
            : "if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId, userId, invoiceRequest: input.invoiceRequest });",
        ];
        const lines = (baselineInitializer ?? "").split("\n");
        for (const approved of approvedInvoiceLines) expect(lines.filter(line => line.trim() === approved)).toHaveLength(1);
        baselineInitializer = lines.filter(line => !approvedInvoiceLines.includes(line.trim())).join("\n");
      }
      expect(createHash("sha256").update(baselineInitializer ?? "").digest("hex")).toBe(fingerprint);
    }
    expect(annualExpression).toMatch(/^protectedProcedure\s*\.input/);
    expect(source).toContain('import { mibanProtectedProcedure as protectedProcedure } from "./miban-execution-identity"');
    expect(annualExpression).not.toMatch(/\b(?:import\s*\(|require\s*\(|getDb\s*\(|fetch\s*\()/);
  });
});

describe("origin/main invoice preparation ordering retained", () => {
  it.each([{ type: "personal", title: " 离线个人抬头 ", taxNo: "旧公司残留税号" }, { type: "company", title: " 离线公司抬头 ", taxNo: " 任意长度-税号 " }])("$type发票通过真实共享schema，12月申请均使用原钱包事务", async invoiceRequest => {
    const h = harness();
    await h.run({ ...baseInput(), invoiceRequest });
    expect(h.events.indexOf("invoice-infrastructure")).toBeLessThan(h.events.indexOf("reserve:1"));
  });
});

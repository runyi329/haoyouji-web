import { recordMibanOrderStockEvidenceInTransaction, recordMibanRestockedOrderAuditInTransaction } from "./miban-platform-phase3-stock-audit";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { readMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { reserveMibanLimitedSkuLinesInTransaction, recordMibanLimitedStockDeductionsInTransaction, restockMibanLimitedOrderInTransaction } from "./miban-inventory-safety";
import { ensureMibanMerchantInfrastructure } from "./miban-merchant";
import { assertMibanProductShipping, resolveMibanProductBasics } from "../shared/miban-product-basics";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { TRPCError } from "@trpc/server";
import {
  PAYMENT_SCALE, paymentDecimalUnits, paymentUnitsText, type MibanPaymentDeduction,
} from "../shared/miban-wallet-payment";
import { splitMibanPaymentDeductionsByTotals } from "../shared/miban-cart-checkout";
import { calculateBenefits, status, type BenefitCartItem, type BenefitResult, type Rule } from "../shared/miban-benefits";
import { mibanBenefitLineSnapshot } from "./miban-benefits-order";

// Keep newly wired root guards real. In particular, the production root factory
// must retain its NETWORK_FAIL_CLOSED policy instead of granting isolated writes.
import { rootPaymentConnectionFactory, assertRootPaymentSessionInTransaction } from "./_core/miban-root-execution";
import { runMibanD03Payment } from "./miban-architecture-d03-payment";
import { assertMibanD01NewTradeProtocol, assertMibanD01NewOrderScope, assertMibanD01CurrentPaymentQuoteInTransaction } from "./miban-architecture-d01-new-trade";
import { readyD08Benefits, readyD08WalletPayment, readyD08Merchant, readyD08Phase2, readyD08OrderInvoice, readyD08LimitedProductManagementTables, assertD08RootCheckoutReady } from "./miban-architecture-d08-runtime";
import { assertMibanNewTradeSellerInTransaction } from "./miban-merchant";
import { assertD36CheckoutAddressInTransaction } from "./miban-architecture-d36-address";
import { buildMibanD20AllocationComposition, assertMibanD20AllocationQuote } from "./miban-architecture-d20-cart-allocation";
import { completeMibanD12PaidOrdersInTransaction } from "./miban-architecture-d12-paid-orders";
import { resolveSupplierOrderScope } from "../shared/miban-supplier";
import { getDbTransactionConnection } from "./db";

// Only safe payment primitives are imported. No miban module, routers, SDK, real DB or DDL.
const mocks = vi.hoisted(() => ({ connection: vi.fn(), transaction: vi.fn(), infrastructure: vi.fn(), verify: vi.fn() }));
vi.mock("./db", () => ({ getDbConnection: mocks.connection, getDbTransactionConnection: mocks.transaction }));
vi.mock("./db-multi-asset-wallet", () => ({ ensureMultiAssetWalletInfrastructure: mocks.infrastructure }));
vi.mock("./miban-wallet-payment-quote", () => ({ verifyMibanPaymentQuoteToken: mocks.verify }));
import { debitGlobalWallet, withGlobalWalletTransaction } from "./wallet-funding-guard";
import {
  cancelMibanOrderWithWalletRefund, debitMibanLegacyCartWalletPayment, debitMibanWalletPayment,
  mibanFundingDeductionAmounts, prepareMibanWalletPayment,
} from "./miban-wallet-payment-service";

const checkoutSource = readFileSync(new URL("./miban-product-basics-checkout.ts", import.meta.url), "utf8");
const checkoutAst = ts.createSourceFile("miban-product-basics-checkout.ts", checkoutSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
// Execute the actual checkout guards; only their catalog dependency is injected for isolation.
const basicsCheckoutDeclarations = ["assertMibanProductShippingForCheckout", "assertMibanProductBasicsCheckout", "mibanProductBasicsOrderSnapshot"].map(name => {
  const node = checkoutAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!node) throw new Error(`Missing real basics checkout helper: ${name}`);
  return node.getText(checkoutAst).replace(/^export\s+/, "");
}).join("\n");

const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("miban.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
let handler: ts.ArrowFunction | undefined;
function visit(node: ts.Node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === "createCartOrder") {
    const mutation = node.initializer;
    if (ts.isCallExpression(mutation) && ts.isArrowFunction(mutation.arguments[0])) handler = mutation.arguments[0];
  }
  ts.forEachChild(node, visit);
}
visit(ast);
if (!handler) throw new Error("createCartOrder mutation missing");
const functionNames = ["readLimitedProductLines", "getLimitedOrderCommissionBaseCny", "admitMibanD03NewPayment", "preflightMibanD01NewTrade", "mibanD01TrustedGroups"];
const declarations = functionNames.map(name => {
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!declaration) throw new Error(`Target function missing: ${name}`);
  return declaration.getText(ast);
}).join("\n");
const isolatedJs = ts.transpileModule(`${basicsCheckoutDeclarations}\n${declarations}\nreturn { checkout: (${handler.getText(ast)}), getLimitedOrderCommissionBaseCny };`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const add = (a: string, b: string) => paymentUnitsText(paymentDecimalUnits(a) + paymentDecimalUnits(b));
const deduction = (assetCode: string, amount: string, priceCny: string, priceUsdt = "1"): MibanPaymentDeduction => ({
  assetCode, amount, priceCny, priceUsdt,
  cnyValue: paymentUnitsText(paymentDecimalUnits(amount) * paymentDecimalUnits(priceCny) / PAYMENT_SCALE),
});
const fixture = (key: string, price: number, group: string | undefined, brand: string, eligible = true) => ({
  key, status: "on_sale", checkoutGroupKey: group, brand, category: eligible ? "eligible" : "excluded",
  detail: { title: `${brand}商品`, productImage: `${key}.png`, notices: [], logistics: [] }, card: { title: `${brand}商品`, theme: { accent: "#123456" } },
  skus: [{ id: "sku", name: `${brand}规格`, subtitle: "隔离测试套餐", quantityPerOrder: 1, active: true, priceCny: price, maxPurchaseQty: 10, unitLabel: "件", netContentText: "1件" }],
});

const benefitRule = (id: string, overrides: Partial<Rule> = {}): Rule => ({
  id, userId: "1", kind: "rate", name: `隔离优惠${id}`, scope: "all", targets: [],
  value: 8, threshold: 0, starts: "2020-01-01", ends: "", unlimited: false,
  maxUses: 10, uses: 0, state: "active", note: "仅内存测试", created: "2020-01-01", version: 1,
  ...overrides,
});

class Harness {
  state: any = {
    user: { id: 1, balance: "1000", cny_balance: "1000" },
    balances: { ETH: { available_balance: "10", frozen_balance: "8" }, BTC: { available_balance: "10", frozen_balance: "4" } },
    manual: [], holds: [], uses: [], snapshots: [], entries: [], history: [], orders: [], commissions: [],
    basics: [], benefitRules: [], benefitUses: [],
    stockVersions: {}, stock: { "a:sku": 100, "b:sku": 100, "c:sku": 100 }, movements: [],
  };
  products: any = { a: fixture("a", 228, "group-a", "品牌甲"), b: fixture("b", 59, "group-b", "品牌乙", false), c: fixture("c", 45, "group-a", "品牌甲") };
  trace: string[] = [];
  nextOrderId = 1;
  nextOrderNo = 1;
  suppliedOrderNos: string[] = [];
  fail = "";
  rate = 7;
  quote = { quotedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(), usdtCnyRate: "7", assets: [] as MibanPaymentDeduction[] };
  expireInTransaction = false;
  tail: Promise<void> = Promise.resolve();
  debitCalls = 0;
  legacyCalls = 0;
  reserveCalls = 0;
  basicsInTransaction: any;
  infrastructureCalls: boolean[] = [];

  connection() {
    const h = this; let book: any; let unlock: (() => void) | undefined;
    const tx: any = {
      async beginTransaction() {
        const previous = h.tail; h.tail = new Promise<void>(resolve => { unlock = resolve; });
        await previous; book = structuredClone(h.state); h.trace.push("begin");
      },
      async commit() { h.state = book; h.trace.push("commit"); unlock?.(); },
      async rollback() { h.trace.push("rollback"); unlock?.(); },
      release() { h.trace.push("release"); }, async end() {},
      get book() { return book ?? h.state; },
      async execute(rawSql: string, args: any[] = []) {
        const sql = rawSql.replace(/\s+/g, " ").trim(); h.trace.push(sql);
        const b = book ?? h.state;
        if (h.fail === "snapshot" && sql.startsWith("INSERT INTO miban_order_wallet_payments") && b.snapshots.length >= 3) throw new Error("snapshot failure");
        if (h.fail === "remark" && sql.startsWith("INSERT INTO miban_limited_stock_movements") && args[0] === "b") throw new Error("movement note failure");
        if (h.fail === "link" && sql.startsWith("INSERT INTO miban_limited_stock_movements") && args[0] === "b") throw new Error("movement order_id failure");
        if (h.fail === "inventory-write" && sql.startsWith("UPDATE miban_limited_sku_state") && args[1] === "b") throw new Error("inventory failure");
        if (sql.includes("FROM miban_product_basics")) {
          expect(sql).toMatch(/^SELECT /); expect(args).toEqual(["miban-limited"]);
          return [b.basics.map((row: any) => ({ ...row }))];
        }
        if (sql.includes("FROM users")) return [[b.user]];
        if (sql.includes("SELECT is_active, stock_qty")) {
          const key = `${args[0]}:${args[1]}`;
          return [b.stock[key] === undefined ? [] : [{ stock_qty: b.stock[key], is_active: 1 }]];
        }
        if (sql.startsWith("SELECT id, userId, status FROM miban_orders")) return [b.orders.filter((r: any) => r.id === args[0])];
        if (sql.startsWith("SELECT product_key, sku_id, delta_qty FROM miban_limited_stock_movements")) return [b.movements.filter((r: any) => r.order_id === args[0] && r.event_type === "order_deduct")];
        if (sql.startsWith("SELECT stock_qty")) return [[{ stock_qty: b.stock[`${args[0]}:${args[1]}`] }]];
        if (sql.startsWith("UPDATE miban_limited_sku_state")) { const key = `${args[1]}:${args[2]}`; if (b.stock[key] !== args[3]) return [{ affectedRows: 0 }]; b.stock[key] = args[0]; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) {
          if (sql.includes("'order_deduct'")) b.movements.push({ product_key: args[0], sku_id: args[1], event_type: "order_deduct", delta_qty: args[2], note: args[7], order_id: args[5] });
          else b.movements.push({ product_key: args[0], sku_id: args[1], event_type: "cancel_restock", delta_qty: args[2], order_id: args[5], note: args[7] });
          return [{ insertId: b.movements.length }];
        }
        if (sql.startsWith("UPDATE miban_limited_stock_movements SET note")) {
          const rows = b.movements.filter((r: any) => r.product_key === args[1] && r.sku_id === args[2] && r.event_type === "order_deduct" && r.order_id === null && r.note === args[3]);
          rows.forEach((r: any) => { r.note = args[0]; }); return [{ affectedRows: rows.length }];
        }
        if (sql.startsWith("UPDATE miban_limited_stock_movements SET order_id")) {
          const rows = b.movements.filter((r: any) => r.product_key === args[1] && r.sku_id === args[2] && r.event_type === "order_deduct" && r.order_id === null && r.note === args[3]);
          rows.forEach((r: any) => { r.order_id = args[0]; }); return [{ affectedRows: rows.length }];
        }
        if (sql.startsWith("SELECT id FROM miban_limited_stock_movements")) {
          const event = sql.includes("'cancel_restock'") ? "cancel_restock" : "order_deduct";
          return [b.movements.filter((r: any) => r.event_type === event && r.order_id === args[0] && r.product_key === args[1] && r.sku_id === args[2])];
        }
        if (sql.startsWith("SELECT amount FROM af_manual_balances WHERE id")) return [[b.manual[Number(args[0]) - 1]]];
        if (sql.startsWith("SELECT amount FROM af_manual_balances")) return [b.manual.filter((r: any) => sql.includes("NOT LIKE") ? !r.note.startsWith("[CNY]") : r.note.startsWith("[CNY]"))];
        if (sql.includes("FROM ai_wallet_project_holds")) return [b.holds.filter((r: any) => r.asset_code === args[1])];
        if (sql.startsWith("SELECT ledger_id")) return [[{ ledger_id: 52 }]];
        if (sql.startsWith("INSERT INTO miban_wallet_payment_quote_uses")) {
          if (b.uses.includes(args[0])) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
          b.uses.push(args[0]); return [{ insertId: b.uses.length }];
        }
        if (sql.startsWith("SELECT available_balance")) return [b.balances[args[1]] ? [b.balances[args[1]]] : []];
        if (sql.startsWith("UPDATE ai_wallet_asset_balances")) {
          const r = b.balances[args[2]];
          if (!r || paymentDecimalUnits(add(r.available_balance, args[0])) < 0n) return [{ affectedRows: 0 }];
          r.available_balance = add(r.available_balance, args[0]); return [{ affectedRows: 1 }];
        }
        if (sql.startsWith("INSERT INTO ai_wallet_asset_entries")) { b.entries.push(args); return [{ insertId: String(b.entries.length) }]; }
        if (sql.startsWith("INSERT INTO af_manual_balances")) { b.manual.push({ id: String(b.manual.length + 1), ledger_id: args[0], user_id: args[1], amount: args[2], note: args[3], created_at: "2026-11-28T00:00:00Z" }); return [{ insertId: String(b.manual.length) }]; }
        if (sql.startsWith("INSERT INTO balance_history")) { b.history.push(args); return [{ insertId: b.history.length }]; }
        if (sql.startsWith("INSERT INTO miban_order_wallet_payments")) {
          b.snapshots.push({ id: b.snapshots.length + 1, order_id: args[0], user_id: args[1], asset_code: args[2], amount: args[3], price_cny: args[4], price_usdt: args[5], cny_value: args[6], quoted_at: args[7], payment_entry_id: args[8], refund_entry_id: null, refunded: 0 });
          return [{ insertId: b.snapshots.length }];
        }
        if (sql.startsWith("SELECT * FROM miban_order_wallet_payments")) return [b.snapshots.filter((r: any) => args.includes(r.order_id))];
        if (sql.startsWith("UPDATE miban_order_wallet_payments")) { const r = b.snapshots.find((r: any) => r.id === args[2]); if (!r || r.refunded) return [{ affectedRows: 0 }]; r.refunded = 1; r.refund_entry_id = args[0]; r.refunded_at = "2026-11-28T00:00:00Z"; r.refunded_by = args[1]; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("SELECT * FROM miban_orders")) return [b.orders.filter((r: any) => r.id === args[0])];
        if (sql.startsWith("SELECT id, status FROM miban_commissions")) return [b.commissions.filter((r: any) => r.order_id === args[0])];
        if (sql.startsWith("UPDATE miban_commissions")) { b.commissions.forEach((r: any) => { if (r.order_id === args[0] && r.status === "pending") r.status = "cancelled"; }); return [{ affectedRows: 1 }]; }
        if (sql.startsWith("UPDATE miban_orders")) { const r = b.orders.find((r: any) => r.id === args[0]); if (!r || r.status !== args[1]) return [{ affectedRows: 0 }]; r.status = "cancelled"; return [{ affectedRows: 1 }]; }
        if (sql === "INSERT IGNORE INTO miban_inventory_versions (product_key,sku_id,version) VALUES (?,?,0)") { b.stockVersions[`${args[0]}:${args[1]}`] ??= "0"; return [{ affectedRows: 1 }]; }
        if (sql === "SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=? FOR UPDATE") return [[{ version: b.stockVersions[`${args[0]}:${args[1]}`] ?? "0" }]];
        if (sql === "UPDATE miban_inventory_versions SET version=? WHERE product_key=? AND sku_id=? AND version=?") { const key = `${args[1]}:${args[2]}`; if (b.stockVersions[key] !== args[3]) return [{ affectedRows: 0 }]; b.stockVersions[key] = args[0]; return [{ affectedRows: 1 }]; }
        if (sql === "SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR SHARE") return [[]]; // This legacy fixture deliberately has no frozen line evidence.
        if (sql === "SELECT execution_id FROM miban_aftersale_item_refund_executions WHERE order_id = ? LIMIT 1 FOR SHARE") return [[]]; // Explicitly no partial execution.
        if (sql === "SELECT userId,ingredients FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE") return [b.orders.filter((row: any) => String(row.id) === String(args[0]))];
        if (sql === "SELECT delta_qty FROM miban_limited_stock_movements WHERE event_type='order_deduct' AND order_id=? AND product_key=? AND sku_id=? FOR UPDATE") return [b.movements.filter((row: any) => row.event_type === "order_deduct" && row.order_id === args[0] && row.product_key === args[1] && row.sku_id === args[2])];
        if (sql === "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE") return [[{ scopeSupplierId: null, sellerSupplierId: null }]]; // Explicit unassigned legacy fixture, never fabricated supplier audit.
        throw new Error(`Unexpected isolated SQL: ${sql}`);
      },
    };
    return tx;
  }

  benefitResult(items: BenefitCartItem[], book = this.state): BenefitResult {
    return calculateBenefits(book.benefitRules, items.map(item => {
      const base = this.products[item.productKey];
      const row = book.basics.find((r: any) => r.product_key === item.productKey);
      const product = base && resolveMibanProductBasics(base, row ? JSON.parse(row.override_json) : undefined, row?.version ?? 0);
      const sku = product?.skus.find((row: any) => row.id === item.skuId);
      if (!product || !sku || !sku.active || product.status !== "on_sale") throw new Error("商品规格不可购买");
      return { ...item, priceCny: sku.priceCny, activityPriceCny: sku.priceCny,
        category: product.category, series: product.brand };
    }));
  }

  targets() {
    mocks.transaction.mockImplementation(async () => this.connection());
    mocks.verify.mockImplementation(() => {
      if (Date.now() >= Date.parse(this.quote.expiresAt)) throw new Error("支付报价已过期");
      return this.quote;
    });
    const dependencies = {
      TRPCError, PAYMENT_SCALE, paymentDecimalUnits, paymentUnitsText, splitMibanPaymentDeductionsByTotals,
      runMibanD03Payment, rootPaymentConnectionFactory, assertRootPaymentSessionInTransaction,
      assertMibanD01NewTradeProtocol, assertMibanD01NewOrderScope, assertMibanD01CurrentPaymentQuoteInTransaction,
      readyD08Benefits, readyD08WalletPayment, readyD08Merchant, readyD08Phase2, readyD08OrderInvoice,
      readyD08LimitedProductManagementTables, assertD08RootCheckoutReady,
      assertMibanNewTradeSellerInTransaction, assertD36CheckoutAddressInTransaction,
      buildMibanD20AllocationComposition, assertMibanD20AllocationQuote, completeMibanD12PaidOrdersInTransaction,
      resolveSupplierOrderScope, getDbTransactionConnection,
      reserveMibanLimitedSkuLinesInTransaction, recordMibanLimitedStockDeductionsInTransaction, bumpMibanStockVersionInTransaction, recordMibanOrderStockEvidenceInTransaction, recordMibanRestockedOrderAuditInTransaction,
      // Scoped legacy adapter: assert owner/order and real wallet writes on the supplied
      // executor, then return the real read-only missing-evidence DTO. It does not
      // pretend to capture verified A evidence or replace the production helper.
      captureMibanOrderFinancialEvidenceInTransaction: async (tx: any, orderId: number, actorId: number) => {
        const order = tx.book.orders.find((row: any) => row.id === orderId);
        if (!order || order.userId !== actorId || tx.book.manual.length === 0) throw new Error("Legacy capture adapter missing actual paid owner/order");
        return readMibanOrderFinancialEvidenceInTransaction(tx, orderId);
      },
      ensureMibanPlatformPhase2Infrastructure: vi.fn(async () => {}),
      snapshotMibanPaidOrderInTransaction: vi.fn(async () => {}),
      recordMibanCreatedOrderInTransaction: vi.fn(async () => {}),
      syncMibanOrderOperationsInTransaction: vi.fn(async () => {}),
      ensureMibanMerchantInfrastructure: () => ensureMibanMerchantInfrastructure(async () => ({
        execute: async (sql: string) => { expect(sql).toMatch(/^CREATE TABLE IF NOT EXISTS /); expect(this.trace.filter(event => event === "begin").length).toBe(this.trace.filter(event => event === "commit" || event === "rollback").length); return [{}]; },
        beginTransaction: async () => { throw new Error("DDL must not enter a transaction"); }, commit: async () => { throw new Error("DDL must not commit wallet transaction"); }, rollback: async () => {}, release: () => {},
      })),
      assertAiWalletOperationEnabled: vi.fn().mockResolvedValue(undefined),
      assertMibanProductShipping,
      getResolvedMibanLimitedProducts: async (executor = this.connection(), locking = false) => {
        const [rows] = await executor.execute(`SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key${locking ? " FOR UPDATE" : ""}`, ["miban-limited"]);
        return Object.values(this.products).map((base: any) => {
          const row = rows.find((r: any) => r.product_key === base.key);
          return resolveMibanProductBasics(base, row ? JSON.parse(row.override_json) : undefined, row?.version ?? 0);
        });
      },
      getMibanLimitedProductSku: (product: any, id: string) => product.skus.find((sku: any) => sku.id === id),
      getMibanBenefitQuote: async (userId: number, items: BenefitCartItem[], mode = "once") => {
        expect(userId).toBe(1); expect(mode).toBe("once");
        return { result: this.benefitResult(items), quoteToken: "isolated-benefits-not-for-production",
          expiresAt: Date.now() + 60_000, storefront: "miban-limited" };
      },
      assertMibanBenefitQuote: async (tx: any, userId: number, items: BenefitCartItem[], mode: string, _token: string | undefined, expected: BenefitResult) => {
        expect(userId).toBe(1); expect(mode).toBe("once");
        expect(this.trace).toContain("SELECT id, COALESCE(balance, 0) AS balance, COALESCE(cny_balance, 0) AS cny_balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE");
        const current = this.benefitResult(items, tx.book);
        if (JSON.stringify(current) !== JSON.stringify(expected)) throw new Error("优惠报价已变更");
        return current;
      },
      recordMibanBenefitUse: async (tx: any, userId: number, checkoutKey: string, result: BenefitResult, orders: Array<{ orderId: number; totalCents: number }>) => {
        expect(userId).toBe(1);
        expect(orders.reduce((sum, order) => sum + order.totalCents, 0)).toBe(result.totalCents);
        for (const order of orders) {
          const actual = tx.book.orders.find((row: any) => row.id === order.orderId);
          expect(actual.userId).toBe(userId); expect(Math.round(Number(actual.totalPrice) * 100)).toBe(order.totalCents);
        }
        for (const ruleId of result.consumedRuleIds) {
          const rule = tx.book.benefitRules.find((row: Rule) => row.id === ruleId);
          if (!rule || status(rule) !== "生效中") throw new Error("优惠次数不足");
          if (tx.book.benefitUses.some((row: any) => row.checkoutKey === checkoutKey && row.ruleId === ruleId)) throw new Error("优惠重复核销");
          rule.uses++; rule.version++;
          if (rule.kind === "cash" || rule.kind === "threshold" || (!rule.unlimited && rule.uses >= rule.maxUses)) rule.state = "used";
          tx.book.benefitUses.push({ checkoutKey, ruleId, result: structuredClone(result), orders: structuredClone(orders) });
        }
        // Fail AFTER writes so transaction rollback, not an early stub rejection, is verified.
        if (this.fail === "benefit-consume") throw new Error("benefit consume failure");
      },
      mibanBenefitLineSnapshot,
      prepareMibanWalletPayment, mibanFundingDeductionAmounts,
      ensureMibanWalletPaymentInfrastructure: async (crypto: boolean) => { this.infrastructureCalls.push(crypto); },
      getGlobalWalletFundingBalance: async (_id: number, code: string) => ({ available: Number(code === "CNY" ? this.state.user.cny_balance : this.state.user.balance) }),
      getUsdtCnyRate: async () => this.rate,
      createUniqueMibanOrderNo: async () => this.suppliedOrderNos.shift() ?? `AA${String(this.nextOrderNo++).padStart(4, "0")}`,
      getLimitedStockTransactionConnection: async () => { this.reserveCalls++; return this.connection(); },
      closeLimitedStockTransactionConnection: async () => {},
      ensureLimitedProductManagementTables: async () => this.connection(),
      mibanLimitedBrands: [{ brand: "品牌甲", title: "甲精选" }, { brand: "品牌乙", title: "乙精选" }],
      snapshotLimitedCommissionLines: async (lines: any[]) => lines.map(line => ({ ...line, commissionEligible: line.category === "eligible", commissionBaseCny: line.category === "eligible" ? line.commissionBaseCny : 0 })),
      getCommissionTriggerSnapshotForBuyer: async () => "order_confirmed",
      withGlobalWalletTransaction: async (userId: number, work: any) => withGlobalWalletTransaction(userId, async tx => {
        if (this.expireInTransaction) this.quote.expiresAt = new Date(Date.now() - 1).toISOString();
        if (this.fail === "benefit-quote-change") { tx.book.benefitRules[0].value = 7; tx.book.benefitRules[0].version++; }
        if (this.basicsInTransaction) tx.book.basics = [{ product_key: "b", version: (tx.book.basics[0]?.version ?? 0) + 1, override_json: JSON.stringify(this.basicsInTransaction) }];
        return work(tx);
      }),
      createOrder: async (order: any, tx: any) => {
        if (this.fail === "order" && tx.book.orders.length === 1) throw new Error("order failure");
        const id = this.nextOrderId++;
        tx.book.orders.push({ ...order, id, status: "pending" });
        tx.book.commissions.push({ id, order_id: id, status: "pending" });
        return id;
      },
      debitMibanWalletPayment: async (params: any) => { this.debitCalls++; await debitMibanWalletPayment(params); },
      debitMibanLegacyCartWalletPayment: async (params: any) => { this.legacyCalls++; await debitMibanLegacyCartWalletPayment(params); },
      debitGlobalWallet,
    };
    return new Function(...Object.keys(dependencies), isolatedJs)(...Object.values(dependencies));
  }
  input(rows?: MibanPaymentDeduction[], items = [{ productKey: "a", skuId: "sku", quantity: 1 }, { productKey: "b", skuId: "sku", quantity: 1 }]) {
    if (rows) this.quote.assets = rows;
    return { items, receiverName: "测试", receiverPhone: "13800000000", receiverAddress: "测试隔离地址", cnyAmount: 0,
      ...(rows ? { paymentQuoteToken: "server-signed-single-use", paymentAssets: rows.map(({ assetCode, amount }) => ({ assetCode, amount })) } : {}) };
  }
  async checkout(input = this.input([deduction("CNY", "7", "1", "0.142857142857142857"), deduction("USDT", "10", "7"), deduction("ETH", "2.1", "100", "14.285714285714285714")])) {
    return this.targets().checkout({ input, ctx: { user: { id: 1 } } });
  }
  async cancel(orderId: number) {
    const targets = this.targets();
    return withGlobalWalletTransaction(1, async transaction => {
      const result = await cancelMibanOrderWithWalletRefund({ transaction, userId: 1, orderId, actorUserId: 9 });
      const restocked = await restockMibanLimitedOrderInTransaction(transaction, result.order, 9, "isolated cancellation");
      return { ...result, restocked };
    });
  }
}

beforeEach(() => { vi.clearAllMocks(); mocks.connection.mockImplementation(() => { throw new Error("Real/non-injected DB access forbidden"); }); });

describe("AST-isolated cross-brand shared checkout", () => {
  it("creates price-weighted independent orders, debits each selected asset once and persists separate honest snapshots", async () => {
    const h = new Harness(); const result = await h.checkout();
    expect(result.totalCny).toBe(287); expect(result.orders.map((r: any) => r.totalCny)).toEqual([228, 59]);
    expect(result.orders.map((r: any) => r.groupLabel)).toEqual(["甲精选", "乙精选"]);
    expect(result.orderId).toBe(result.orders[0].orderId); expect(result.orderNo).toBe(result.orders[0].orderNo);
    expect(result.signedRate).toBe("7"); expect(result.itemCount).toBe(2); expect(result.totalQuantity).toBe(2);
    expect(h.debitCalls).toBe(1); expect(h.legacyCalls).toBe(0); expect(h.state.uses).toHaveLength(1);
    expect(h.state.manual).toHaveLength(2); expect(h.state.entries).toHaveLength(1); expect(h.state.snapshots).toHaveLength(6);
    expect(h.state.balances.ETH).toEqual({ available_balance: "7.9", frozen_balance: "8" });
    expect(h.state.orders.map((r: any) => r.commissionTrigger)).toEqual(["order_confirmed", "not_eligible"]);
    for (const order of h.state.orders) {
      const lines = JSON.parse(order.ingredients); expect(lines).toHaveLength(1);
      expect(lines[0].productKey).toBe(order.id === result.orderId ? "a" : "b");
      expect(h.targets().getLimitedOrderCommissionBaseCny(order)).toBe(order.id === result.orderId ? 228 : 0);
      const movements = h.state.movements.filter((r: any) => r.order_id === order.id);
      expect(movements).toHaveLength(1); expect(movements[0].note).toBe(`用户下单扣减库存 #${order.orderNo}`);
    }
    expect(result.orders[0].walletPayments.find((r: any) => r.assetCode === "ETH").amount).not.toBe("1.05");
    for (const original of result.walletPayments) {
      const rows = h.state.snapshots.filter((r: any) => r.asset_code === original.assetCode);
      expect(paymentUnitsText(rows.reduce((sum: bigint, r: any) => sum + paymentDecimalUnits(r.amount), 0n))).toBe(original.amount);
      for (const row of rows) {
        expect(row.price_cny).toBe(original.priceCny); expect(row.price_usdt).toBe(original.priceUsdt);
        expect(row.cny_value).toBe(paymentUnitsText(paymentDecimalUnits(row.amount) * paymentDecimalUnits(row.price_cny) / PAYMENT_SCALE));
      }
    }
    expect(h.trace.some(sql => /CREATE TABLE|ALTER TABLE/.test(sql))).toBe(false);
    expect(h.trace.filter(event => event === "begin")).toHaveLength(1);
    expect(h.trace.filter(event => event === "commit")).toHaveLength(1);
    expect(h.reserveCalls).toBe(0);
    expect(h.trace.indexOf("begin")).toBeLessThan(h.trace.findIndex(sql => sql.startsWith("UPDATE miban_limited_sku_state")));
    expect(mocks.connection).not.toHaveBeenCalled();
  });

  it("cancels only one group, refunds its original assets and restocks only linked group; replay is idempotent", async () => {
    const h = new Harness(); const result = await h.checkout();
    const first = result.orders[0]; const second = result.orders[1];
    const beforeEth = h.state.balances.ETH.available_balance;
    const ethShare = first.walletPayments.find((r: any) => r.assetCode === "ETH").amount;
    const refund = await h.cancel(first.orderId);
    expect(refund.alreadyCancelled).toBe(false); expect(refund.restocked).toBe(true);
    expect(h.state.balances.ETH.available_balance).toBe(add(beforeEth, ethShare));
    expect(h.state.stock).toMatchObject({ "a:sku": 100, "b:sku": 99 });
    expect(h.state.orders.find((r: any) => r.id === second.orderId).status).toBe("pending");
    expect(h.state.snapshots.filter((r: any) => r.order_id === second.orderId).every((r: any) => r.refunded === 0)).toBe(true);
    const after = structuredClone(h.state); const replay = await h.cancel(first.orderId);
    expect(replay.alreadyCancelled).toBe(true); expect(replay.restocked).toBe(false); expect(h.state).toEqual(after);
    await h.cancel(second.orderId);
    expect(h.state.stock).toMatchObject({ "a:sku": 100, "b:sku": 100 });
    expect(h.state.balances.ETH).toEqual({ available_balance: "10", frozen_balance: "8" });
    expect(h.state.manual.reduce((sum: bigint, r: any) => sum + paymentDecimalUnits(r.amount), 0n)).toBe(0n);
  });

  it.each(["order", "link", "remark", "snapshot"])("rolls back all orders/coins/snapshots and releases the entire reserved cart after %s failure", async failure => {
    const h = new Harness(); h.fail = failure;
    await expect(h.checkout()).rejects.toThrow();
    expect(h.state.orders).toEqual([]); expect(h.state.uses).toEqual([]); expect(h.state.snapshots).toEqual([]);
    expect(h.state.manual).toEqual([]); expect(h.state.entries).toEqual([]);
    expect(h.state.stock).toMatchObject({ "a:sku": 100, "b:sku": 100 });
    expect(h.state.balances.ETH.available_balance).toBe("10");
    expect(h.state.movements).toEqual([]);
    expect(h.trace.filter(event => event === "begin")).toHaveLength(1);
    expect(h.trace.filter(event => event === "rollback")).toHaveLength(1);
    expect(h.trace).not.toContain("commit");
    expect(h.reserveCalls).toBe(0); // No independent inventory connection or compensating commit.
    expect(h.trace.some(sql => sql.includes("order_rollback") || sql.startsWith("UPDATE miban_limited_stock_movements"))).toBe(false);
  });

  it("checks all balances before any debit, rolling back both orders and releasing stocks if crypto availability changed", async () => {
    const h = new Harness(); h.state.balances.ETH.available_balance = "2";
    await expect(h.checkout()).rejects.toThrow("可用余额不足");
    expect(h.state.manual).toEqual([]); expect(h.state.orders).toEqual([]); expect(h.state.uses).toEqual([]);
    expect(h.state.stock["a:sku"]).toBe(100); expect(h.state.stock["b:sku"]).toBe(100);
  });

  it("atomically rejects insufficient/inactive inventory before order creation and never partially reserves on a stock write failure", async () => {
    const h = new Harness(); h.state.stock["b:sku"] = 0;
    await expect(h.checkout()).rejects.toThrow("库存不足"); expect(h.state.stock["a:sku"]).toBe(100); expect(h.state.movements).toEqual([]);
    h.state.stock["b:sku"] = 100; h.fail = "inventory-write";
    await expect(h.checkout()).rejects.toThrow("inventory failure"); expect(h.state.stock["a:sku"]).toBe(100); expect(h.state.orders).toEqual([]);
    h.fail = ""; delete h.state.stock["b:sku"];
    await expect(h.checkout()).rejects.toThrow("已下架"); expect(h.state.movements).toEqual([]);
  });

  it("one successful quote cannot create or debit again, including simultaneous full checkout requests", async () => {
    const h = new Harness(); const input = h.input([deduction("USDT", "41", "7")]);
    const results = await Promise.allSettled([h.checkout(input), h.checkout(input)]);
    expect(results.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(h.state.orders).toHaveLength(2); expect(h.state.uses).toHaveLength(1); expect(h.state.manual).toHaveLength(1);
    expect(h.state.stock["a:sku"]).toBe(99); expect(h.state.stock["b:sku"]).toBe(99);
    await expect(h.checkout(input)).rejects.toThrow("已成功使用");
    expect(h.state.orders).toHaveLength(2); expect(h.state.manual).toHaveLength(1); expect(h.state.stock["b:sku"]).toBe(99);
  });

  it("rechecks quote expiry inside the locked transaction after reservations and rolls back the entire checkout", async () => {
    const h = new Harness(); h.expireInTransaction = true;
    await expect(h.checkout()).rejects.toThrow("过期");
    expect(h.state.orders).toEqual([]); expect(h.state.uses).toEqual([]); expect(h.state.stock["a:sku"]).toBe(100);
  });

  it("legacy two-wallet cross-group checkout uses one exact 8-digit U debit, price snapshots and conserving refunds", async () => {
    const h = new Harness(); h.rate = 7.03;
    const input = h.input(); input.cnyAmount = 0.01;
    const result = await h.checkout(input);
    expect(h.legacyCalls).toBe(1); expect(h.debitCalls).toBe(0); expect(h.state.uses).toEqual([]);
    expect(h.state.manual).toHaveLength(2); expect(h.state.snapshots).toHaveLength(3);
    expect(h.infrastructureCalls).toEqual([false]);
    const u = result.walletPayments.find((r: any) => r.assetCode === "USDT");
    expect(u.priceCny).toBe("7.0300"); expect(u.priceUsdt).toBe("1");
    expect(paymentDecimalUnits(u.amount) % (10n ** 10n)).toBe(0n);
    expect(paymentDecimalUnits(u.cnyValue) + paymentDecimalUnits("0.01")).toBeGreaterThanOrEqual(paymentDecimalUnits(287));
    expect(paymentDecimalUnits(u.cnyValue) + paymentDecimalUnits("0.01") - paymentDecimalUnits(287)).toBeLessThan(paymentDecimalUnits("0.01"));
    for (const code of ["CNY", "USDT"]) {
      const amount = result.walletPayments.find((r: any) => r.assetCode === code).amount;
      const shares = result.orders.flatMap((r: any) => r.walletPayments).filter((r: any) => r.assetCode === code);
      expect(paymentUnitsText(shares.reduce((sum: bigint, r: any) => sum + paymentDecimalUnits(r.amount), 0n))).toBe(amount);
    }
    await h.cancel(result.orders[1].orderId); expect(h.state.stock["a:sku"]).toBe(99); expect(h.state.stock["b:sku"]).toBe(100);
    await h.cancel(result.orders[0].orderId);
    expect(h.state.manual.reduce((sum: bigint, r: any) => sum + paymentDecimalUnits(r.amount), 0n)).toBe(0n);
    expect(h.state.manual.some((r: any) => /ETH|BTC/.test(r.note))).toBe(false);
  });

  it("pure-U 228+59 at a nondivisible rate succeeds without per-group ceil or extra native debit", async () => {
    const h = new Harness(); h.rate = 7.03;
    const result = await h.checkout(h.input());
    expect(h.state.manual).toHaveLength(1); expect(h.legacyCalls).toBe(1);
    const total = result.walletPayments[0].amount;
    expect(paymentUnitsText(result.orders.reduce((sum: bigint, r: any) => sum + paymentDecimalUnits(r.walletPayments[0].amount), 0n))).toBe(total);
    expect(result.orders.map((r: any) => r.totalCny)).toEqual([228, 59]);
  });

  it("signed pure-U nondivisible payment keeps one native debit and signed prices even when live rates are unavailable", async () => {
    const h = new Harness(); h.quote.usdtCnyRate = "7.03"; h.rate = Number.NaN;
    const step = 10n ** 10n;
    const numerator = paymentDecimalUnits(287) * PAYMENT_SCALE;
    const denominator = paymentDecimalUnits("7.03") * step;
    const amount = paymentUnitsText((numerator + denominator - 1n) / denominator * step);
    const result = await h.checkout(h.input([deduction("USDT", amount, "7.03")]));
    expect(h.debitCalls).toBe(1); expect(h.state.manual).toHaveLength(1); expect(h.state.uses).toHaveLength(1);
    expect(result.signedRate).toBe("7.03"); expect(result.walletPayments[0].amount).toBe(amount);
    expect(paymentUnitsText(result.orders.reduce((sum: bigint, order: any) => sum + paymentDecimalUnits(order.walletPayments[0].amount), 0n))).toBe(amount);
    for (const order of result.orders) {
      const value = paymentDecimalUnits(order.walletPayments[0].cnyValue);
      const difference = value - paymentDecimalUnits(order.totalCny);
      expect(difference < 0n ? -difference : difference).toBeLessThan(paymentDecimalUnits("0.01"));
      expect(order.walletPayments[0].priceCny).toBe("7.03");
    }
  });

  it("same-group multi-line native and legacy paths remain one order with their original quantities/prices", async () => {
    const items = [{ productKey: "a", skuId: "sku", quantity: 2 }, { productKey: "c", skuId: "sku", quantity: 1 }];
    const h = new Harness(); const result = await h.checkout(h.input([deduction("USDT", "71.57142858", "7")], items));
    expect(result.orders).toHaveLength(1); expect(result.totalCny).toBe(501); expect(result.totalQuantity).toBe(3);
    expect(result.orders[0].itemCount).toBe(2); expect(JSON.parse(h.state.orders[0].ingredients)).toHaveLength(2); expect(h.debitCalls).toBe(1);
    const old = new Harness(); old.rate = 7.03; const legacy = await old.checkout(old.input(undefined, items));
    expect(legacy.orders).toHaveLength(1); expect(legacy.deductUsdt).toBe(Number((501 / 7.03).toFixed(8)));
    expect(old.legacyCalls).toBe(0); expect(old.debitCalls).toBe(0); expect(old.infrastructureCalls).toEqual([]); expect(old.state.snapshots).toEqual([]);
  });

  it("fallback product key isolates products lacking checkoutGroupKey and deduplicates batch-generated order numbers", async () => {
    const h = new Harness(); delete h.products.a.checkoutGroupKey; delete h.products.b.checkoutGroupKey;
    h.suppliedOrderNos = ["ZZ1111", "ZZ1111", "ZZ1112"];
    const result = await h.checkout();
    expect(result.orders.map((r: any) => r.checkoutGroupKey)).toEqual(["a", "b"]);
    expect(result.orders.map((r: any) => r.orderNo)).toEqual(["ZZ1111", "ZZ1112"]);
  });

  it("server catalog prices are authoritative and duplicate/inactive/max-quantity checks run before reservation", async () => {
    const h = new Harness();
    const duplicate = h.input(undefined, [{ productKey: "a", skuId: "sku", quantity: 1 }, { productKey: "a", skuId: "sku", quantity: 1 }]);
    await expect(h.checkout(duplicate)).rejects.toThrow("重复商品"); expect(h.reserveCalls).toBe(0);
    h.products.b.skus[0].active = false;
    await expect(h.checkout()).rejects.toThrow("规格不可购买"); expect(h.reserveCalls).toBe(0);
    h.products.b.skus[0].active = true; h.products.a.skus[0].maxPurchaseQty = 0;
    await expect(h.checkout()).rejects.toThrow("单笔最多"); expect(h.reserveCalls).toBe(0);
    h.products.a.skus[0].maxPurchaseQty = 10; h.products.b.status = "off_sale";
    await expect(h.checkout()).rejects.toThrow("暂未上架"); expect(h.reserveCalls).toBe(0);
    h.products.b.status = "on_sale"; h.products.b.skus[0].priceCny = 60;
    await expect(h.checkout()).rejects.toThrow("支付金额不足"); expect(h.reserveCalls).toBe(0);
  });

  it("discounts the whole cart once, uses actual discounted group prices for native splits, and preserves immutable original amounts", async () => {
    const h = new Harness(); h.state.benefitRules = [benefitRule("rate")];
    const result = await h.checkout(h.input([
      deduction("CNY", "7", "1", "0.142857142857142857"),
      deduction("USDT", "10", "7"), deduction("ETH", "1.526", "100", "14.285714285714285714"),
    ]));
    expect(result.totalCny).toBe(229.6); expect(result.orders.map((order: any) => order.totalCny)).toEqual([182.4, 47.2]);
    expect(result.benefits).toMatchObject({ originalCents: 28700, totalCents: 22960, savedCents: 5740, consumedRuleIds: ["rate"] });
    expect(h.state.benefitRules[0].uses).toBe(1); expect(h.state.benefitUses).toHaveLength(1);
    expect(h.state.benefitUses[0].orders).toEqual(result.orders.map((order: any) => ({ orderId: order.orderId, totalCents: Math.round(order.totalCny * 100) })));
    expect(h.debitCalls).toBe(1); expect(h.state.entries).toHaveLength(1); expect(h.state.manual).toHaveLength(2);
    for (const order of h.state.orders) {
      const line = JSON.parse(order.ingredients)[0]; const original = line.productKey === "a" ? 228 : 59;
      expect(line.originalLineTotalCny).toBe(original);
      expect(line.benefitSnapshot).toMatchObject({ storefront: "miban-limited", originalCny: original, paidCny: Number(order.totalPrice), ruleId: "rate" });
      expect(line.commissionBaseCny).toBe(line.productKey === "a" ? 228 : 0);
    }
    for (const asset of result.walletPayments) {
      const shares = result.orders.flatMap((order: any) => order.walletPayments).filter((row: any) => row.assetCode === asset.assetCode);
      expect(paymentUnitsText(shares.reduce((sum: bigint, row: any) => sum + paymentDecimalUnits(row.amount), 0n))).toBe(asset.amount);
    }
    for (const order of result.orders) {
      const value = order.walletPayments.reduce((sum: bigint, row: any) => sum + paymentDecimalUnits(row.cnyValue), 0n);
      const difference = value - paymentDecimalUnits(order.totalCny);
      expect(difference < 0n ? -difference : difference).toBeLessThan(paymentDecimalUnits("0.01"));
    }
  });

  it("a better whole-cart coupon replaces covered discounts rather than stacking, and only the selected coupon is consumed", async () => {
    const h = new Harness(); h.state.benefitRules = [
      benefitRule("rate-a", { scope: "product", targets: ["limited:a"] }),
      benefitRule("cash", { kind: "cash", value: 50, maxUses: 1 }),
      benefitRule("cash-worse", { kind: "cash", value: 20, maxUses: 1 }),
    ];
    const result = await h.checkout(h.input([deduction("CNY", "237", "1")]));
    expect(result.totalCny).toBe(237); // 287 - 50, NOT (228 * .8 + 59) - 50
    expect(result.benefits.consumedRuleIds).toEqual(["cash"]);
    expect(result.benefits.lines.every((line: any) => line.ruleId === "cash")).toBe(true);
    expect(h.state.benefitRules.map((rule: Rule) => [rule.id, rule.uses])).toEqual([["rate-a", 0], ["cash", 1], ["cash-worse", 0]]);
    expect(h.state.benefitUses).toHaveLength(1);
  });

  it("a weaker coupon is not stacked on a better discount and is not consumed", async () => {
    const h = new Harness(); h.state.benefitRules = [benefitRule("rate"), benefitRule("cash", { kind: "cash", value: 20, maxUses: 1 })];
    const result = await h.checkout(h.input([deduction("CNY", "229.6", "1")]));
    expect(result.totalCny).toBe(229.6); expect(result.benefits.consumedRuleIds).toEqual(["rate"]);
    expect(h.state.benefitRules[1].uses).toBe(0); expect(h.state.benefitRules[1].state).toBe("active");
  });

  it("a late benefit consumption failure rolls back native payment, quote use, orders, snapshots and benefit use, then releases stock", async () => {
    const h = new Harness(); h.state.benefitRules = [benefitRule("rate")]; h.fail = "benefit-consume";
    const before = structuredClone(h.state.benefitRules);
    await expect(h.checkout(h.input([deduction("ETH", "2.296", "100")]))).rejects.toThrow("benefit consume failure");
    expect(h.debitCalls).toBe(1); expect(h.state.orders).toEqual([]); expect(h.state.snapshots).toEqual([]);
    expect(h.state.entries).toEqual([]); expect(h.state.manual).toEqual([]); expect(h.state.uses).toEqual([]);
    expect(h.state.benefitUses).toEqual([]); expect(h.state.benefitRules).toEqual(before);
    expect(h.state.balances.ETH).toEqual({ available_balance: "10", frozen_balance: "8" });
    expect(h.state.stock).toMatchObject({ "a:sku": 100, "b:sku": 100 });
    expect(h.state.movements).toEqual([]);
    expect(h.trace.filter(event => event === "begin")).toHaveLength(1);
    expect(h.trace).not.toContain("commit"); expect(h.reserveCalls).toBe(0);
  });

  it("recalculates benefits under the user lock and rejects changed rules before creating or charging orders", async () => {
    const h = new Harness(); h.state.benefitRules = [benefitRule("rate")]; h.fail = "benefit-quote-change";
    await expect(h.checkout(h.input([deduction("CNY", "229.6", "1")]))).rejects.toThrow("优惠报价已变更");
    expect(h.debitCalls).toBe(0); expect(h.state.orders).toEqual([]); expect(h.state.benefitUses).toEqual([]);
    expect(h.state.manual).toEqual([]); expect(h.state.uses).toEqual([]);
    expect(h.state.stock).toMatchObject({ "a:sku": 100, "b:sku": 100 });
  });

  it("does not reject its own successful last-unit stock reservations when asserting benefits", async () => {
    const h = new Harness(); h.state.benefitRules = [benefitRule("rate")]; h.state.stock["a:sku"] = 1; h.state.stock["b:sku"] = 1;
    const result = await h.checkout(h.input([deduction("CNY", "229.6", "1")]));
    expect(result.orders).toHaveLength(2); expect(h.state.stock).toMatchObject({ "a:sku": 0, "b:sku": 0 });
    expect(h.state.benefitRules[0].uses).toBe(1);
  });

  it.each([
    ["改价", { skus: [{ ...fixture("b", 59, "group-b", "品牌乙").skus[0], priceCny: 60 }] }],
    ["改名字", { name: "乙商品新标题" }],
    ["改规格", { skus: [{ ...fixture("b", 59, "group-b", "品牌乙").skus[0], name: "新规格", netContentText: "新包装" }] }],
    ["改发货地", { information: { dispatchLocation: "浙江省杭州市" } }],
    ["改运费", { shipping: { mode: "collect", coverage: "all", provinces: [] } }],
    ["改地区", { shipping: { mode: "free", coverage: "only", provinces: ["浙江省"] } }],
  ])("用户锁内%s：真实基础资料校验阻止全部订单/扣款/核销，释放整单库存", async (_label, patch) => {
    const h = new Harness(); h.basicsInTransaction = patch;
    h.state.benefitRules = [benefitRule("cash", { kind: "cash", value: 30, maxUses: 1 })];
    const before = structuredClone(h.state.benefitRules);
    await expect(h.checkout(h.input([deduction("CNY", "257", "1")]))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(h.debitCalls).toBe(0); expect(h.legacyCalls).toBe(0);
    expect(h.state.orders).toEqual([]); expect(h.state.snapshots).toEqual([]);
    expect(h.state.entries).toEqual([]); expect(h.state.manual).toEqual([]); expect(h.state.uses).toEqual([]);
    expect(h.state.benefitRules).toEqual(before); expect(h.state.benefitUses).toEqual([]);
    expect(h.state.stock).toMatchObject({ "a:sku": 100, "b:sku": 100 });
    expect(h.state.movements).toEqual([]);
    expect(h.trace.filter(event => event === "begin")).toHaveLength(1);
    expect(h.trace).not.toContain("commit"); expect(h.reserveCalls).toBe(0);
  });

  it("到付与省级配送限制在预占前真实校验，确认到付后只扣商品款", async () => {
    const h = new Harness();
    h.state.basics = [{ product_key: "b", version: 1, override_json: JSON.stringify({ shipping: { mode: "collect", coverage: "only", provinces: ["浙江省"] } }) }];
    const input: any = h.input([deduction("CNY", "287", "1")]);
    input.receiverAddress = "浙江省杭州市离线测试地址";
    await expect(h.checkout(input)).rejects.toThrow("已知晓运费到付"); expect(h.reserveCalls).toBe(0);
    input.shippingPolicyAcknowledged = true; input.receiverAddress = "广东省广州市离线测试地址";
    await expect(h.checkout(input)).rejects.toThrow("暂不配送"); expect(h.reserveCalls).toBe(0);
    input.receiverAddress = "浙江省杭州市离线测试地址";
    const result = await h.checkout(input); expect(result.totalCny).toBe(287);
    expect(h.state.manual).toHaveLength(1); expect(h.state.manual[0].amount).toBe("-287");
    const line = JSON.parse(h.state.orders.find((o: any) => JSON.parse(o.ingredients)[0].productKey === "b").ingredients)[0];
    expect(line).toMatchObject({ productBasicsVersion: 1, shippingPolicySnapshot: { mode: "collect", coverage: "only", provinces: ["浙江省"] } });
    expect(line.shippingPolicySnapshot.text).toContain("运费收货时向承运商另付");
  });

  it("rejects fractional legacy CNY cents in cross-group input rather than silently changing the requested quantity", async () => {
    const h = new Harness(); const input = h.input(); input.cnyAmount = 0.001;
    await expect(h.checkout(input)).rejects.toThrow("两位小数"); expect(h.reserveCalls).toBe(0);
  });
});

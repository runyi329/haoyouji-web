import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createHash } from "node:crypto";
import { runMibanD03Payment } from "./miban-architecture-d03-payment";
import { rootPaymentConnectionFactory, assertRootPaymentSessionInTransaction } from "./_core/miban-root-execution";
import { assertMibanD01NewTradeProtocol, assertMibanD01NewOrderScope, assertMibanD01CurrentPaymentQuoteInTransaction } from "./miban-architecture-d01-new-trade";
import { assertMibanNewTradeSellerInTransaction } from "./miban-merchant";
import { freezeD30OrderIngredientsInTransaction } from "./miban-architecture-d30";
import { assertMibanD14LegacyCommissionOnly } from "./miban-architecture-d14-legacy-stock";
import { lockD36AddressOwner, assertD36CheckoutAddressInTransaction } from "./miban-architecture-d36-address";
import { assertD36BuyerOrderAddress } from "./miban-architecture-d36-order-address";
import { readyD08Phase2 } from "./miban-architecture-d08-runtime";
import { d16SpecificationHash } from "./miban-architecture-d16-ready";
import { d15PhysicalEvidence } from "../shared/miban-architecture-d15";
import { resolveMibanProductBasics } from "../shared/miban-product-basics";
import { TRPCError } from "@trpc/server";
import { randomUUID } from "node:crypto";
import * as inventory from "./miban-inventory-safety";
import { paymentDecimalUnits, paymentUnitsText, splitMibanPaymentDeductions, PAYMENT_SCALE, type MibanPaymentDeduction } from "../shared/miban-wallet-payment";
import { splitMibanPaymentDeductionsByTotals } from "../shared/miban-cart-checkout";
import { MIDANIANG_ANNUAL_MONTHS, getMidaniangAnnualShipDates } from "./midaniang-annual-plan";
import { resolveSupplierOrderScope, supplierCatalog } from "../shared/miban-supplier";
import { snapshotMibanSupplierOrderScope } from "./miban-supplier";
import { snapshotMibanOrderSeller, ensureMibanMerchantInfrastructure } from "./miban-merchant";
import { MIBAN_MERCHANT_DDL } from "./miban-merchant-schema";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { recordMibanOrderStockEvidenceInTransaction, recordMibanRestockedOrderAuditInTransaction } from "./miban-platform-phase3-stock-audit";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { assertMibanRootAdminCurrentRole } from "./miban-root-admin-current-role";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { toProductBasicsSku } from "../shared/miban-product-basics";
import { mibanLimitedProducts, getMibanLimitedProductSku } from "../shared/miban-limited-products";
const otherKey = mibanLimitedProducts.find(p => p.brand !== "米大娘")!.key;
const mocks = vi.hoisted(() => ({ connection: vi.fn(), transaction: vi.fn(), verify: vi.fn() }));
vi.mock("./db", () => ({ getDbConnection: mocks.connection, getDbTransactionConnection: mocks.transaction }));
vi.mock("./db-multi-asset-wallet", () => ({ ensureMultiAssetWalletInfrastructure: vi.fn() }));
vi.mock("./miban-wallet-payment-quote", () => ({ verifyMibanPaymentQuoteToken: mocks.verify }));
import { withGlobalWalletTransaction, debitGlobalWallet } from "./wallet-funding-guard";
import { assertMibanOrderNoOpenAftersale } from "./miban-aftersale";
import { cancelMibanOrderWithWalletRefund, debitMibanWalletPayment, debitMibanLegacyCartWalletPayment, mibanFundingDeductionAmounts } from "./miban-wallet-payment-service";
const rootSource = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("miban.ts", rootSource, ts.ScriptTarget.Latest, true);
function handler(router: string, name: string): string {
  let expression: ts.ArrowFunction | undefined;
  const statement = ast.statements.find(s => ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(ast) === router));
  if (!statement) throw new Error(`Missing router ${router}`);
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(ast) === name && ts.isCallExpression(node.initializer) && ts.isArrowFunction(node.initializer.arguments[0])) expression = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(statement);
  if (!expression) throw new Error(`Missing ${router}.${name}`);
  return expression.getText(ast);
}
function compiled(expression: string, deps: Record<string, any>): any {
  const js = ts.transpileModule(`return (${expression});`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new Function(...Object.keys(deps), js)(...Object.values(deps));
}
const add = (a: string, b: string) => paymentUnitsText(paymentDecimalUnits(a) + paymentDecimalUnits(b));
const skuKey = (args: any[], offset = 0) => `${args[offset]}:${args[offset + 1]}`;
const qa03SchemaManifest = JSON.parse(readFileSync(new URL("../scripts/miban-architecture-d08-manifest.json", import.meta.url), "utf8"));
const qa03MetadataColumns = qa03SchemaManifest.tables.flatMap((table: any) => table.columns.map((column: any) => ({ TABLE_NAME: table.name, COLUMN_NAME: column.name, COLUMN_TYPE: column.type, IS_NULLABLE: column.nullable ? "YES" : "NO", COLUMN_DEFAULT: column.defaultValue, EXTRA: [column.auto ? "auto_increment" : "", column.update ? `on update ${column.update}` : ""].filter(Boolean).join(" "), COLLATION_NAME: column.collation }))).concat([{ TABLE_NAME: "af_manual_balances", COLUMN_NAME: "amount", COLUMN_TYPE: "decimal(36,18)", IS_NULLABLE: "NO", COLUMN_DEFAULT: null, EXTRA: "", COLLATION_NAME: null }]);
const qa03MetadataIndexes = qa03SchemaManifest.tables.flatMap((table: any) => table.indexes.flatMap((index: any) => index.columns.map((column: string, offset: number) => ({ TABLE_NAME: table.name, INDEX_NAME: index.name, COLUMN_NAME: column, SEQ_IN_INDEX: offset + 1, NON_UNIQUE: index.unique ? 0 : 1, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES" }))));
/** Serial fake transactions model retained locks and rollback. No driver/socket/production DB is instantiated. */
class Harness {
  state: any = { user: { id: 1, role: "super_admin", balance: "100000", cny_balance: "100000" }, otherUsers: [{ id: 2, role: "parent", balance: "100000", cny_balance: "100000" }], stock: {}, stockVersions: {}, orders: [], movements: [], manual: [], snapshots: [], entries: [], history: [], uses: [], commissions: [], balances: { ETH: { available_balance: "10", frozen_balance: "8" } }, benefitUses: [], scopes: [], sellers: [], audits: [], series: supplierCatalog().series.map(row => ({ seriesKey: row.key, supplierId: null })), open: false };
  trace: Array<{ id: number; sql: string; args: any[] }> = [];
  tail: Promise<void> = Promise.resolve(); nextTx = 0; nextNo = 0; fail = ""; failAfter = 0; count = 0;
  product(key = "midaniang-classic-rice-gift", price = 10, group = "midaniang") {
    return { key, status: "on_sale", brand: mibanLimitedProducts.find(p => p.key === key)?.brand ?? "米大娘", category: "gift", checkoutGroupKey: group, detail: { title: key, productImage: "test.png" }, card: { theme: { accent: "#aabbcc" } }, skus: [{ id: "sku", active: true, name: "月盒", priceCny: price, quantityPerOrder: 1, unitLabel: "盒", maxPurchaseQty: 20, netContentText: "1盒" }] };
  }
  products = [this.product(), this.product(otherKey, 5, "other")];
  // Fictional, finite, independently checked packages for inventory QA, not a
  // production release, seller profile, payment session or unlimited permission.
  basicsRows() { return this.products.map(p => {
    const base = mibanLimitedProducts.find(item => item.key === p.key)!;
    const physicalQuota = { mode: "independent_packaging", allocationKey: `qa03:${p.key}:sku`, sourceReference: "QA03 fictional separate package", sourceConfirmed: true, sourceConfirmation: { actorId: "1", confirmedAtMs: 1795824000000 }, platformConfirmation: { actorId: "1", confirmedAtMs: 1795824000000, reference: "QA03 fictional finite quota review" } };
    return { product_key: p.key, version: 1, override_json: JSON.stringify({ skus: [...base.skus.map(toProductBasicsSku), { ...toProductBasicsSku(base.skus[0]), id: "sku", sourceSkuId: base.skus[0].id, priceCny: p.skus[0].priceCny, active: true, quantityPerOrder: 1, packagingText: "QA03 fictional sealed package", compositionText: "QA03 fictional standalone package contents", physicalQuota }] }) };
  }); }
  constructor(stock = 100) {
    this.state.suppliers = [{ id: "11", active: 1 }]; this.state.skuChecks = []; this.state.readiness = {};
    for (const p of this.products) {
      this.state.stock[`${p.key}:sku`] = { stock_qty: stock, is_active: 1, commission_enabled: 1 };
      const seriesKey = supplierCatalog().products.find(item => item.productKey === p.key)!.seriesKey;
      this.state.series.find((item: any) => item.seriesKey === seriesKey).supplierId = 11;
    }
    for (const row of this.basicsRows()) {
      const product = resolveMibanProductBasics(mibanLimitedProducts.find(p => p.key === row.product_key)!, JSON.parse(row.override_json), row.version);
      const sku = product.skus.find(s => s.id === "sku")!;
      this.state.skuChecks.push({ product_key: product.key, sku_id: sku.id, supplier_id: "11", physical_hash: createHash("sha256").update(JSON.stringify(d15PhysicalEvidence(sku))).digest("hex") });
      this.state.readiness[`${product.key}:sku`] = { version: "1", count_json: JSON.stringify({ countedAtMs: 1795824000000, recordedAtMs: 1795824000000, sellableQty: Math.max(0, stock), responsibleId: "1", evidenceVersion: "qa03-count-v1", evidenceRef: "QA03 fictional count", channelMode: "exclusive", channelExplanation: "QA03 standalone finite package", specificationHash: d16SpecificationHash(product, sku), stockVersion: "0" }), permit_json: null };
    }
  }
  connection() {
    const h = this; const id = ++h.nextTx; let book: any; let unlock: (() => void) | undefined;
    const tx: any = {
      get book() { return book ?? h.state; },
      async beginTransaction() { const prev = h.tail; h.tail = new Promise<void>(r => { unlock = r; }); await prev; book = structuredClone(h.state); h.trace.push({ id, sql: "begin", args: [] }); },
      async commit() { h.state = book; h.trace.push({ id, sql: "commit", args: [] }); unlock?.(); },
      async rollback() { h.trace.push({ id, sql: "rollback", args: [] }); unlock?.(); },
      release() {}, async end() {},
      async execute(raw: string, args: any[] = []) {
        const sql = raw.replace(/\s+/g, " ").trim(); const b = book ?? h.state; h.trace.push({ id, sql, args });
        if (h.fail && sql.includes(h.fail) && ++h.count > h.failAfter) throw new Error("injected SQL failure");
        if (/^(CREATE|ALTER)/.test(sql)) throw new Error("DDL forbidden in test");
        if (sql === "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()") return [qa03MetadataColumns];
        if (sql === "SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX,NON_UNIQUE,SUB_PART,INDEX_TYPE,IS_VISIBLE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()") return [qa03MetadataIndexes];
        if (sql === "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'") return [qa03SchemaManifest.tables.map((table: any) => ({ TABLE_NAME: table.name, ENGINE: table.engine }))];
        if (sql === "SELECT CURRENT_USER() AS identity,@@session.time_zone AS session_timezone,@@global.time_zone AS global_timezone,@@system_time_zone AS system_timezone") return [[{ identity: "qa03_fictional_readonly@offline", session_timezone: "+00:00", global_timezone: "+00:00", system_timezone: "UTC" }]];
        if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") return [[b.user, ...b.otherUsers].filter(user => user.id === args[0]).map(({ id, role }) => ({ id, role }))];
        if (sql === "SELECT id, openId, role FROM users WHERE id = ? LIMIT 1 FOR UPDATE") return [[b.user, ...b.otherUsers].filter(user => user.id === args[0])];
        if (sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key" || sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE") return [b.series.map((row: any) => ({ ...row, supplierId: row.supplierId == null ? null : String(row.supplierId) }))];
        if (sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id" || sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE") return [b.suppliers];
        if (sql === "SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=?" || sql === "SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=? FOR UPDATE") return [args[0] === "miban-limited" ? b.skuChecks : []];
        if (sql === "SELECT CAST(version AS CHAR) AS version,count_json,permit_json FROM miban_d16_stock_readiness WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE") return [args[0] === "miban-limited" && args[1] === "11" && b.readiness[skuKey(args, 2)] ? [b.readiness[skuKey(args, 2)]] : []];
        if (sql === "UPDATE miban_d16_stock_readiness SET count_json=NULL,version=version+1 WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=?") { const row = args[0] === "miban-limited" && args[1] === "11" ? b.readiness[skuKey(args, 2)] : null; if (!row) return [{ affectedRows: 0 }]; row.count_json = null; row.version = String(BigInt(row.version) + BigInt(1)); return [{ affectedRows: 1 }]; }
        if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return [[]];
        if (sql === "SELECT id, COALESCE(balance, 0) AS balance, COALESCE(cny_balance, 0) AS cny_balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE" || sql === "SELECT id FROM users WHERE id = ? LIMIT 1 FOR UPDATE") return [[b.user, ...b.otherUsers].filter(user => user.id === args[0])];
        if (sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key" || sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key FOR UPDATE") return [args[0] === "miban-limited" ? h.basicsRows() : []];
        if (sql === "INSERT IGNORE INTO miban_supplier_series (series_key,supplier_id) VALUES (?,NULL)") return [{ affectedRows: 0 }];
        if (sql === "SELECT series_key AS seriesKey,supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE" || sql === "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE") return [b.series.filter((row: any) => row.seriesKey === args[0])];
        if (sql === "INSERT INTO miban_supplier_order_scope (order_id,series_key,supplier_id,source) VALUES (?,?,?,'new_order')") {
          if (b.scopes.some((row: any) => row.orderId === args[0])) throw new Error("duplicate immutable scope");
          b.scopes.push({ orderId: args[0], seriesKey: args[1], supplierId: args[2] }); return [{ affectedRows: 1 }];
        }
        if (sql === "INSERT INTO miban_supplier_audit (actor_id,supplier_id,order_id,action,before_json,after_json) VALUES (?,?,?,?,?,?)") { b.audits.push(args); return [{ insertId: b.audits.length }]; }
        if (sql === "SELECT supplier_id AS supplierId,series_key AS seriesKey FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE") return [b.scopes.filter((row: any) => row.orderId === args[0])];
        if (sql === "INSERT INTO miban_order_sellers (order_id,supplier_id,seller_json,actor_id,captured_at) VALUES (?,?,?,?,?)") {
          if (b.sellers.some((row: any) => row.orderId === args[0])) throw new Error("duplicate immutable seller");
          b.sellers.push({ orderId: args[0], supplierId: args[1], sellerJson: args[2] }); return [{ affectedRows: 1 }];
        }
        if (sql === "SELECT id,status,refund_status,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE" || sql === "SELECT id,status,refund_status,user_id,order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE") return [b.open ? [{ id: 1, status: "pending", refund_status: "pending" }] : []];
        if (sql === "SELECT id,type,status,refund_status,user_id,order_id,supplier_id,version,active_order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE") { const order = b.orders.find((row: any) => row.id === args[0]); return [b.open && order ? [{ id: 1, type: "refund", status: "pending", refund_status: "pending", user_id: order.userId, order_id: order.id, supplier_id: b.scopes.find((row: any) => row.orderId === order.id)?.supplierId ?? null, version: 1, active_order_id: order.id, wallet_payments_json: null }] : []]; }
        if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return [[]];
        if (sql === "SELECT execution_id FROM miban_aftersale_item_refund_executions WHERE order_id = ? LIMIT 1 FOR SHARE") return [[]];
        if (sql === "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE") return [[]];
        if (sql === "INSERT IGNORE INTO miban_inventory_versions (product_key,sku_id,version) VALUES (?,?,0)") { b.stockVersions[skuKey(args)] ??= "0"; return [{ affectedRows: 1 }]; }
        if (sql === "SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=? FOR UPDATE") return [b.stockVersions[skuKey(args)] === undefined ? [] : [{ version: b.stockVersions[skuKey(args)] }]];
        if (sql === "UPDATE miban_inventory_versions SET version=? WHERE product_key=? AND sku_id=? AND version=?") { const key = skuKey(args, 1); if (b.stockVersions[key] !== args[3]) return [{ affectedRows: 0 }]; b.stockVersions[key] = args[0]; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("INSERT IGNORE INTO miban_limited_sku_state")) { b.stock[skuKey(args)] ??= { is_active: 0, stock_qty: 0, commission_enabled: 0 }; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("SELECT") && sql.includes("FROM miban_limited_sku_state")) return [b.stock[skuKey(args)] ? [b.stock[skuKey(args)]] : []];
        if (sql.startsWith("UPDATE miban_limited_sku_state")) {
          const columns = sql.slice(sql.indexOf(" SET ") + 5, sql.indexOf(" WHERE ")).split(", "); const n = columns.length;
          const row = b.stock[skuKey(args, n)]; if (!row || row.stock_qty !== args[n + 2] || (sql.includes("is_active = 1 AND") && row.is_active !== 1)) return [{ affectedRows: 0 }];
          columns.forEach((column, index) => { row[column.split(" = ")[0]] = args[index]; }); return [{ affectedRows: 1 }];
        }
        if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) {
          const type = /'([^']+)'/.exec(sql)![1];
          if (type !== "manual_adjust" && b.movements.some((r: any) => r.event_type === type && r.order_id === args[5] && r.product_key === args[0] && r.sku_id === args[1])) throw Object.assign(new Error("duplicate movement"), { code: "ER_DUP_ENTRY" });
          b.movements.push({ id: b.movements.length + 1, product_key: args[0], sku_id: args[1], event_type: type, delta_qty: args[2], stock_before: args[3], stock_after: args[4], order_id: type === "manual_adjust" ? null : args[5] }); return [{ insertId: b.movements.length }];
        }
        if (sql.startsWith("SELECT") && sql.includes("FROM miban_limited_stock_movements")) return [b.movements.filter((r: any) => r.order_id === args[0] && r.event_type === (sql.includes("'cancel_restock'") ? "cancel_restock" : "order_deduct") && (args.length === 1 || r.product_key === args[1] && r.sku_id === args[2]))];
        if (sql === "INSERT TEST_ORDER") { const row = { ...args[0], id: b.orders.length + 1, status: "pending" }; b.orders.push(row); return [{ insertId: row.id }]; }
        if (sql.startsWith("SELECT") && sql.includes("FROM miban_orders")) return [b.orders.filter((r: any) => r.id === args[0])];
        if (sql.startsWith("UPDATE miban_orders SET receiverName")) { const row = b.orders.find((r: any) => r.id === args[3] && r.userId === args[4] && r.status === args[5]); if (!row) return [{ affectedRows: 0 }]; [row.receiverName, row.receiverPhone, row.receiverAddress] = args; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("UPDATE miban_orders SET status = 'delivered'")) { const row = b.orders.find((r: any) => r.id === args[1] && r.userId === args[2] && r.status === "shipped"); if (!row) return [{ affectedRows: 0 }]; row.status = "delivered"; row.receiptSource = "buyer"; row.receiptConfirmedAtMs = args[0]; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("UPDATE miban_orders SET status = 'cancelled'")) { const row = b.orders.find((r: any) => r.id === args[0] && r.status === args[1]); if (!row) return [{ affectedRows: 0 }]; row.status = "cancelled"; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("UPDATE miban_orders SET status = ?")) { const row = b.orders.find((r: any) => r.id === args[args.length - 2] && r.status === args[args.length - 1]); if (!row) return [{ affectedRows: 0 }]; row.status = args[0]; return [{ affectedRows: 1 }]; }
        if (sql === "SHIP TEST_ORDER") { const row = b.orders.find((r: any) => r.id === args[0] && ["pending", "confirmed", "packing"].includes(r.status)); if (!row) throw new Error("cannot ship"); row.status = "shipped"; return [{ affectedRows: 1 }]; }
        if (sql.startsWith("SELECT id, status FROM miban_commissions")) return [b.commissions];
        if (sql.startsWith("UPDATE miban_commissions")) return [{ affectedRows: 0 }];
        if (sql.startsWith("SELECT amount FROM af_manual_balances WHERE id")) return [[b.manual[args[0] - 1]]];
        if (sql.startsWith("SELECT amount FROM af_manual_balances")) return [b.manual.filter((r: any) => sql.includes("NOT LIKE") ? !r.note.startsWith("[CNY]") : r.note.startsWith("[CNY]"))];
        if (sql.includes("FROM ai_wallet_project_holds")) return [[]];
        if (sql.startsWith("SELECT ledger_id")) return [[{ ledger_id: 52 }]];
        if (sql.startsWith("INSERT INTO af_manual_balances")) { b.manual.push({ id: String(b.manual.length + 1), user_id: args[1], ledger_id: args[0], amount: args[2], note: args[3], created_at: "2026-11-28T00:00:00Z" }); return [{ insertId: String(b.manual.length) }]; }
        if (sql.startsWith("INSERT INTO balance_history")) { b.history.push(args); return [{ insertId: b.history.length }]; }
        if (sql.startsWith("INSERT INTO miban_wallet_payment_quote_uses")) { if (b.uses.includes(args[0])) throw Object.assign(new Error("duplicate quote"), { code: "ER_DUP_ENTRY" }); b.uses.push(args[0]); return [{ insertId: b.uses.length }]; }
        if (sql.startsWith("SELECT available_balance")) return [[b.balances[args[1]]]];
        if (sql.startsWith("UPDATE ai_wallet_asset_balances")) { const row = b.balances[args[2]]; row.available_balance = add(row.available_balance, args[0]); return [{ affectedRows: 1 }]; }
        if (sql.startsWith("INSERT INTO ai_wallet_asset_entries")) { b.entries.push(args); return [{ insertId: String(b.entries.length) }]; }
        if (sql.startsWith("INSERT INTO miban_order_wallet_payments")) { b.snapshots.push({ id: b.snapshots.length + 1, order_id: args[0], user_id: args[1], asset_code: args[2], amount: args[3], price_cny: args[4], price_usdt: args[5], cny_value: args[6], quoted_at: args[7], payment_entry_id: args[8], refund_entry_id: null, refunded: 0 }); return [{ insertId: b.snapshots.length }]; }
        if (sql.startsWith("SELECT * FROM miban_order_wallet_payments")) return [b.snapshots.filter((r: any) => r.order_id === args[0])];
        if (sql.startsWith("UPDATE miban_order_wallet_payments")) { const row = b.snapshots.find((r: any) => r.id === args[2]); if (row.refunded) return [{ affectedRows: 0 }]; row.refunded = 1; row.refund_entry_id = args[0]; row.refunded_at = "2026-11-28T00:00:00Z"; row.refunded_by = args[1]; return [{ affectedRows: 1 }]; }
        if (sql === "SELECT delta_qty FROM miban_limited_stock_movements WHERE event_type='order_deduct' AND order_id=? AND product_key=? AND sku_id=? FOR UPDATE") return [b.movements.filter((row: any) => row.event_type === "order_deduct" && row.order_id === args[0] && row.product_key === args[1] && row.sku_id === args[2])];
        if (sql === "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE") return [b.scopes.filter((row: any) => row.orderId === args[0]).map((row: any) => ({ scopeSupplierId: row.supplierId, sellerSupplierId: b.sellers.find((seller: any) => seller.orderId === row.orderId)?.supplierId ?? null }))];
        throw new Error(`Unhandled fake SQL ${sql}`);
      },
    };
    return tx;
  }
  install() { mocks.transaction.mockImplementation(async () => this.connection()); mocks.connection.mockImplementation(async () => this.connection()); }
}
const line = (quantity = 1, productKey = "midaniang-classic-rice-gift") => ({ productKey, skuId: "sku", quantity });
const input = (extra: any = {}) => ({ ...line(), receiverName: "买家", receiverPhone: "13800000000", receiverAddress: "广东省广州市天河区测试街道123号", cnyAmount: 10, shippingPolicyAcknowledged: true, ...extra });
const ctx = { user: { id: 1, role: "super_admin" } };
function rootTargets(h: Harness) {
  const deps: any = { ...inventory, bumpMibanStockVersionInTransaction, recordMibanOrderStockEvidenceInTransaction, recordMibanRestockedOrderAuditInTransaction,
    runMibanD03Payment, rootPaymentConnectionFactory, assertRootPaymentSessionInTransaction,
    assertMibanD01NewTradeProtocol, assertMibanD01NewOrderScope, assertMibanD01CurrentPaymentQuoteInTransaction,
    assertMibanNewTradeSellerInTransaction, freezeD30OrderIngredientsInTransaction,
    lockD36AddressOwner, assertD36CheckoutAddressInTransaction, assertD36BuyerOrderAddress,
    getDbTransactionConnection: mocks.transaction,
    readyD08Phase2: () => readyD08Phase2(async () => h.connection()),
      // Parent's new financial evidence capture is outside this legacy inventory
      // fixture's proof scope; explicit missing evidence, never fabricated verified.
      captureMibanOrderFinancialEvidenceInTransaction: vi.fn(async () => ({ verified: false, reason: "fictional_legacy_fixture_no_line_evidence" })), TRPCError, randomUUID, readCurrentMibanActor, assertMibanRootAdminCurrentRole,
    ensureMibanPlatformPhase2Infrastructure: vi.fn(async () => {}),
    snapshotMibanPaidOrderInTransaction: vi.fn(async () => {}),
    recordMibanCreatedOrderInTransaction: vi.fn(async () => {}),
    syncMibanOrderOperationsInTransaction: vi.fn(async () => {}),
    ensureMibanMerchantInfrastructure: () => ensureMibanMerchantInfrastructure(async () => ({ execute: async (ddl: string) => { expect(MIBAN_MERCHANT_DDL).toContain(ddl); return [{ affectedRows: 0 }]; }, beginTransaction: async () => { throw new Error("initializer transaction forbidden"); }, commit: async () => { throw new Error("initializer commit forbidden"); }, rollback: async () => {} })), console: { log() {}, warn() {} }, PAYMENT_SCALE, paymentDecimalUnits, paymentUnitsText, splitMibanPaymentDeductions,
    splitMibanPaymentDeductionsByTotals, MIDANIANG_ANNUAL_MONTHS, getMidaniangAnnualShipDates, getMibanLimitedProductSku,
    mibanFundingDeductionAmounts, debitMibanWalletPayment, debitMibanLegacyCartWalletPayment, debitGlobalWallet, withGlobalWalletTransaction,
    assertAiWalletOperationEnabled: async () => {}, getResolvedMibanLimitedProducts: async () => h.products,
    getResolvedMibanLimitedProduct: async (key: string) => h.products.find(p => p.key === key),
    assertMibanProductShippingForCheckout: () => {}, assertMibanProductBasicsCheckout: async (tx: any) => { expect(tx.book).toBeDefined(); },
    getGlobalWalletFundingBalance: async () => ({ available: 100000 }), getUsdtCnyRate: async () => 10,
    getMibanBenefitQuote: async (_id: number, items: any[], mode: string) => { const totalCents = items.reduce((sum, item) => sum + h.products.find(p => p.key === item.productKey)!.skus[0].priceCny * item.quantity * 100, 0) * (mode === "annual" ? 12 : 1); return { quoteToken: "benefit", result: { totalCents, lines: items.map(item => ({ ...item, totalCents: h.products.find(p => p.key === item.productKey)!.skus[0].priceCny * item.quantity * 100 })) } }; },
    assertMibanBenefitQuote: async () => {}, recordMibanBenefitUse: async (tx: any) => { tx.book.benefitUses.push(1); },
    splitMibanBenefitPeriodCents: (cents: number, n: number) => Array(n).fill(cents / n), mibanBenefitLineSnapshot: () => ({}), mibanProductBasicsOrderSnapshot: () => ({}),
    prepareMibanWalletPayment: (p: any) => p.paymentAssets ? ({ quoteToken: p.paymentQuoteToken, quotedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString(), usdtCnyRate: "10", deductions: p.paymentAssets.map((r: any) => ({ ...r, priceCny: r.assetCode === "CNY" ? "1" : "100", priceUsdt: r.assetCode === "CNY" ? "0.1" : "10", cnyValue: String(Number(r.amount) * (r.assetCode === "CNY" ? 1 : 100)) })) }) : null,
    ensureMibanWalletPaymentInfrastructure: async () => {}, ensureMibanOrderInvoiceInfrastructure: async () => {}, insertMibanOrderInvoiceRequest: async () => {},
    ensureLimitedProductManagementTables: async () => ({ async end() {} }), snapshotLimitedCommissionLines: async (lines: any[]) => lines.map(l => ({ ...l, commissionEligible: false, commissionBaseCny: 0 })), getCommissionTriggerSnapshotForBuyer: async () => "not_eligible",
    createUniqueMibanOrderNo: async () => `AA${String(++h.nextNo).padStart(4, "0")}`,
    createOrder: compiled(ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "createOrder")!.getText(ast).replace(/^async function createOrder/, "async function"), {
      drizzle: (tx: any) => { if (!tx) throw new Error("Missing transaction"); return { insert: () => ({ values: async (data: any) => tx.execute("INSERT TEST_ORDER", [data]) }) }; },
      getDb: () => { throw new Error("REAL DB FORBIDDEN"); }, mibanOrders: {}, getResolvedMibanLimitedProducts,
      resolveSupplierOrderScope, snapshotMibanSupplierOrderScope, snapshotMibanOrderSeller, assertMibanD01NewOrderScope, assertMibanNewTradeSellerInTransaction, freezeD30OrderIngredientsInTransaction, TRPCError, console: { error() {} },
    }),
    mibanLimitedBrands: [], assertMibanOrderNoOpenAftersale, getCommissionableOrderAmount: () => 0,
  };
  return { once: compiled(handler("mibanLimitedProductRouter", "createOrder"), deps), annual: compiled(handler("mibanLimitedProductRouter", "createAnnualOrder"), deps), cart: compiled(handler("mibanLimitedProductRouter", "createCartOrder"), deps), receipt: compiled(handler("mibanOrderRouter", "confirmReceipt"), deps), address: compiled(handler("mibanOrderRouter", "updateAddress"), deps) };
}
beforeEach(() => { vi.clearAllMocks(); mocks.verify.mockReturnValue({}); });
describe("B borrowed physical transaction inventory", () => {
  it("locks all SKU lines before changing any and preserves explicit unlimited", async () => { const h = new Harness(); h.install(); h.state.stock[`${otherKey}:sku`].stock_qty = -1; await withGlobalWalletTransaction(1, async tx => { const reserved = await inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line(2, otherKey), line(3)]); expect(reserved).toHaveLength(1); }); expect(h.state.stock[`${otherKey}:sku`].stock_qty).toBe(-1); const reads = h.trace.filter(r => r.sql.includes("SELECT is_active")); const firstWrite = h.trace.findIndex(r => r.sql.startsWith("UPDATE miban_limited_sku_state")); expect(reads.every(r => h.trace.indexOf(r) < firstWrite)).toBe(true); });
  it.each([0, -2, NaN, undefined])("fails closed on insufficient or corrupt stock %s", async value => { const h = new Harness(); h.install(); h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty = value; await expect(withGlobalWalletTransaction(1, tx => inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line()]))).rejects.toThrow(); });
  it("missing SKU cannot silently become unlimited or on-sale", async () => { const h = new Harness(); h.install(); delete h.state.stock["midaniang-classic-rice-gift:sku"]; await expect(withGlobalWalletTransaction(1, tx => inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line()]))).rejects.toThrow("下架"); });
  it("rejects duplicate and fractional quantity before SQL", async () => { const tx = { execute: vi.fn() }; await expect(inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line(), line()])).rejects.toThrow(); await expect(inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line(1.5)])).rejects.toThrow(); expect(tx.execute).not.toHaveBeenCalled(); });
  it("CAS fails closed even when executor reports a lost stock update", async () => { const tx = { execute: vi.fn().mockResolvedValueOnce([[{ stock_qty: 2, is_active: 1 }]]).mockResolvedValueOnce([{ affectedRows: 0 }]) }; const reads = new Harness(2).connection(); tx.execute.mockReset(); tx.execute.mockImplementation(async (sql: string, args: any[] = []) => sql.replace(/\s+/g, " ").trim().startsWith("UPDATE miban_limited_sku_state") ? [{ affectedRows: 0 }] : reads.execute(sql, args)); await expect(inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line()])).rejects.toThrow("库存已变动"); });
  it("only writes requested is_active; never rewrites concurrent stock or commission", async () => { const h = new Harness(9); h.install(); await withGlobalWalletTransaction(1, tx => inventory.updateMibanLimitedSkuStateInTransaction(tx, { ...line(), isActive: false }, 9)); const sql = h.trace.find(r => r.sql.startsWith("UPDATE miban_limited_sku_state"))!.sql; expect(sql.split(" WHERE ")[0]).toBe("UPDATE miban_limited_sku_state SET is_active = ?, updated_by = ?"); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(9); expect(h.state.movements).toEqual([]); });
  it("commission-only new SKU remains zero/inactive", async () => { const h = new Harness(); h.install(); await withGlobalWalletTransaction(1, tx => inventory.updateMibanLimitedSkuStateInTransaction(tx, { productKey: "new", skuId: "new", commissionEnabled: true }, 9)); expect(h.state.stock["new:new"]).toMatchObject({ stock_qty: 0, is_active: 0, commission_enabled: 1 }); });
  it("stale or absent expectedStockQty refuses even explicit stock writes", async () => { const h = new Harness(9); h.install(); for (const expectedStockQty of [undefined, 10]) await expect(withGlobalWalletTransaction(1, tx => inventory.updateMibanLimitedSkuStateInTransaction(tx, { ...line(), stockQty: 10, expectedStockQty }, 9))).rejects.toThrow(); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(9); });
  it("manual adjustment and audit rollback together", async () => { const h = new Harness(9); h.install(); h.fail = "INSERT INTO miban_limited_stock_movements"; await expect(withGlobalWalletTransaction(1, tx => inventory.updateMibanLimitedSkuStateInTransaction(tx, { ...line(), stockQty: 5, expectedStockQty: 9 }, 9))).rejects.toThrow("injected"); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(9); });
});
describe("B actual root checkout handlers, isolated SQL and real wallet primitives", () => {
  it("single legacy checkout writes stock/order/wallet/benefits in exactly one physical transaction", async () => { const h = new Harness(2); h.install(); const result = await rootTargets(h).once({ input: input(), ctx }); expect(result.orderId).toBe(1); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(1); expect(h.state.manual[0].amount).toBe("-10.00000000"); expect(h.state.movements[0]).toMatchObject({ event_type: "order_deduct", order_id: 1, delta_qty: -1 }); expect(new Set(h.trace.map(r => r.id)).size).toBe(1); expect(h.trace.filter(r => r.sql === "commit")).toHaveLength(1); });
  it.each(["INSERT TEST_ORDER", "INSERT INTO miban_limited_stock_movements", "INSERT INTO af_manual_balances", "INSERT INTO miban_order_wallet_payments"])("signed checkout rolls back everything on %s failure", async failure => { const h = new Harness(2); h.install(); h.fail = failure; const before = structuredClone(h.state); await expect(rootTargets(h).once({ input: input({ paymentAssets: [{ assetCode: "CNY", amount: "10" }], paymentQuoteToken: "signed" }), ctx })).rejects.toThrow("injected"); expect(h.state).toEqual(before); expect(h.trace.some(r => r.sql === "commit")).toBe(false); });
  it("last stock competing checkouts allow one success with no extra charge", async () => { const h = new Harness(1); h.install(); const once = rootTargets(h).once; const result = await Promise.allSettled([once({ input: input(), ctx }), once({ input: input(), ctx })]); expect(result.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]); expect(h.state.orders).toHaveLength(1); expect(h.state.manual).toHaveLength(1); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(0); });
  it("annual twelve child deductions commit once with per-month order IDs", async () => { const h = new Harness(12); h.install(); const result = await rootTargets(h).annual({ input: input({ paymentAssets: [{ assetCode: "CNY", amount: "120" }], paymentQuoteToken: "year", cnyAmount: 120 }), ctx }); expect(result.orderCount).toBe(12); expect(h.state.movements.map((r: any) => r.order_id)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1)); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(0); expect(h.state.manual).toHaveLength(1); expect(h.trace.filter(r => r.sql === "commit")).toHaveLength(1); });
  it("annual seventh-month shortage rolls back first six months and orders", async () => { const h = new Harness(6); h.install(); const before = structuredClone(h.state); await expect(rootTargets(h).annual({ input: input({ paymentAssets: [{ assetCode: "CNY", amount: "120" }], paymentQuoteToken: "year", cnyAmount: 120 }), ctx })).rejects.toThrow("库存不足"); expect(h.state).toEqual(before); });
  it("annual late wallet snapshot failure rolls back all twelve deductions", async () => { const h = new Harness(12); h.install(); h.fail = "INSERT INTO miban_order_wallet_payments"; h.failAfter = 6; const before = structuredClone(h.state); await expect(rootTargets(h).annual({ input: input({ paymentAssets: [{ assetCode: "CNY", amount: "120" }], paymentQuoteToken: "year", cnyAmount: 120 }), ctx })).rejects.toThrow("injected"); expect(h.state).toEqual(before); });
  it("cross-group cart preserves order IDs and sums real CNY payment once", async () => { const h = new Harness(2); h.install(); const result = await rootTargets(h).cart({ input: input({ items: [line(), line(1, otherKey)], cnyAmount: 15 }), ctx }); expect(result.orders).toHaveLength(2); expect(h.state.movements.map((r: any) => r.order_id)).toEqual([1, 2]); expect(h.state.manual).toHaveLength(1); expect(h.state.manual[0].amount).toBe("-15"); expect(h.state.snapshots.map((r: any) => r.amount)).toEqual(["10", "5"]); expect(new Set(h.trace.map(r => r.id)).size).toBe(1); });
  it("cross-group cart later child construction failure restores the whole cart", async () => { const h = new Harness(2); h.install(); h.fail = "INSERT TEST_ORDER"; h.failAfter = 1; const before = structuredClone(h.state); await expect(rootTargets(h).cart({ input: input({ items: [line(), line(1, otherKey)], cnyAmount: 15 }), ctx })).rejects.toThrow("injected"); expect(h.state).toEqual(before); });
  it("crypto debit late failure preserves independent available and frozen", async () => { const h = new Harness(); h.install(); h.fail = "INSERT INTO miban_order_wallet_payments"; await expect(rootTargets(h).once({ input: input({ paymentAssets: [{ assetCode: "ETH", amount: "0.1" }], paymentQuoteToken: "eth", cnyAmount: 0 }), ctx })).rejects.toThrow(); expect(h.state.balances.ETH).toEqual({ available_balance: "10", frozen_balance: "8" }); expect(h.state.entries).toEqual([]); expect(h.state.orders).toEqual([]); });
});
describe("B refund/restock and status mutual exclusion", () => {
  async function paid(h: Harness) { h.install(); await rootTargets(h).once({ input: input({ paymentAssets: [{ assetCode: "CNY", amount: "10" }], paymentQuoteToken: "paid" }), ctx }); }
  async function cancel(h: Harness) { return withGlobalWalletTransaction(1, async tx => { const result = await cancelMibanOrderWithWalletRefund({ transaction: tx, userId: 1, orderId: 1, actorUserId: 9 }); await inventory.restockMibanLimitedOrderInTransaction(tx, { ...result.order, ingredients: "untrusted quantities ignored" }, 9, "refund restock"); return result; }); }
  it("real wallet cancellation and actual deducted quantity restock share one commit and replay once", async () => { const h = new Harness(2); await paid(h); await cancel(h); await cancel(h); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(2); expect(h.state.manual.map((r: any) => r.amount)).toEqual(["-10", "10"]); expect(h.state.movements.filter((r: any) => r.event_type === "cancel_restock")).toHaveLength(1); expect(h.state.snapshots[0].refunded).toBe(1); });
  it("restock write failure rolls back real refund, payment mark, order state and stock", async () => { const h = new Harness(2); await paid(h); const before = structuredClone(h.state); h.fail = "INSERT INTO miban_limited_stock_movements"; await expect(cancel(h)).rejects.toThrow("injected"); expect(h.state).toEqual(before); });
  it("missing inventory SKU fails refund closed rather than claiming restored", async () => { const h = new Harness(2); await paid(h); delete h.state.stock["midaniang-classic-rice-gift:sku"]; await expect(cancel(h)).rejects.toThrow("规格缺失"); expect(h.state.orders[0].status).toBe("pending"); expect(h.state.snapshots[0].refunded).toBe(0); });
  it("historical order without deduction never invents stock", async () => { const h = new Harness(2); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "cancelled" }); await expect(withGlobalWalletTransaction(1, tx => inventory.restockMibanLimitedOrderInTransaction(tx, { id: 1 }, 9, "old"))).resolves.toBe(false); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(2); });
  it("explicit switch to unlimited is preserved and real deduction closed once", async () => { const h = new Harness(2); await paid(h); h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty = -1; await cancel(h); await cancel(h); expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(-1); expect(h.state.movements.filter((r: any) => r.event_type === "cancel_restock")).toHaveLength(1); });
  it.each([true, false])("cancel and fake shipment conditional update cannot both succeed (cancel first=%s)", async cancelFirst => { const h = new Harness(2); await paid(h); const ship = () => withGlobalWalletTransaction(1, async tx => { const order = await inventory.lockMibanOrderInTransaction(tx, 1); if (!["pending", "confirmed", "packing"].includes(order.status)) throw new Error("cannot ship"); await tx.execute("SHIP TEST_ORDER", [1]); }); const result = await Promise.allSettled(cancelFirst ? [cancel(h), ship()] : [ship(), cancel(h)]); expect(result.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]); expect(h.state.orders[0].status).toBe(cancelFirst ? "cancelled" : "shipped"); expect(h.state.manual).toHaveLength(cancelFirst ? 2 : 1); });
  it("buyer ownership and dispute guard precede delivered conditional update", async () => { const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "shipped" }); h.state.open = true; await expect(rootTargets(h).receipt({ input: { orderId: 1 }, ctx })).rejects.toThrow("售后争议"); expect(h.state.orders[0].status).toBe("shipped"); h.state.open = false; await expect(rootTargets(h).receipt({ input: { orderId: 1 }, ctx: { user: { id: 2 } } })).rejects.toThrow("订单不存在"); await rootTargets(h).receipt({ input: { orderId: 1 }, ctx }); expect(h.state.orders[0].status).toBe("delivered"); await expect(rootTargets(h).receipt({ input: { orderId: 1 }, ctx })).rejects.toThrow("状态"); expect(h.trace.find(r => r.sql.startsWith("UPDATE miban_orders SET status = 'delivered'"))!.sql).toContain("AND status = 'shipped'"); });
  it("buyer pending address only, owned lock and status CAS", async () => { const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "pending" }); await rootTargets(h).address({ input: { orderId: 1, ...input() }, ctx }); h.state.orders[0].status = "shipped"; await expect(rootTargets(h).address({ input: { orderId: 1, ...input({ receiverAddress: "bad rewrite" }) }, ctx })).rejects.toThrow("仅待确认"); expect(h.state.orders[0].receiverAddress).toBe(input().receiverAddress); });
  it.each(["delivered", "cancelled", "shipped", "packing"])("admin cannot jump pending -> %s", async status => { const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "pending" }); await expect(withGlobalWalletTransaction(1, tx => inventory.updateMibanAdminOrderStatusInTransaction(tx, 1, status))).rejects.toThrow(); expect(h.state.orders[0].status).toBe("pending"); });
  it("admin sequential steps permitted, never reopen terminal order", async () => { const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "pending" }); for (const status of ["confirmed", "packing"]) await withGlobalWalletTransaction(1, tx => inventory.updateMibanAdminOrderStatusInTransaction(tx, 1, status)); await expect(withGlobalWalletTransaction(1, tx => inventory.updateMibanAdminOrderStatusInTransaction(tx, 1, "pending"))).rejects.toThrow(); });
});
describe("B source integration and trusted resolver", () => {
  it("createOrder resolver receives only server catalog read from supplied transaction", async () => {
    const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "createOrder")!.getText(ast);
    const scopes: any[] = [], sellers: any[] = [];
    const transaction = { execute: vi.fn(async (sql: string, args: any[]) => {
      if (sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key FOR UPDATE") return transaction.execute("SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key", args);
      if (sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key" || sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE") return [supplierCatalog().series.map(row => ({ seriesKey: row.key, supplierId: null }))];
      if (sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE") return [[]];
      if (sql === "SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=?" || sql === "SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=? FOR UPDATE") return [[]];
      if (sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key") {
        const base = mibanLimitedProducts.find(p => p.key === "midaniang-classic-rice-gift")!;
        return [[{ product_key: base.key, version: 1, override_json: JSON.stringify({ skus: [...base.skus.map(toProductBasicsSku), { ...toProductBasicsSku(base.skus[0]), id: "new-dynamic", sourceSkuId: base.skus[0].id }] }) }]];
      }
      if (sql === "INSERT IGNORE INTO miban_supplier_series (series_key,supplier_id) VALUES (?,NULL)") return [{ affectedRows: 0 }];
      if (sql === "SELECT series_key AS seriesKey,supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE" || sql === "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE") return [[{ supplierId: null, seriesKey: args[0] }]];
      if (sql === "INSERT INTO miban_supplier_order_scope (order_id,series_key,supplier_id,source) VALUES (?,?,?,'new_order')") { scopes.push({ orderId: args[0], seriesKey: args[1], supplierId: args[2] }); return [{ affectedRows: 1 }]; }
      if (sql === "INSERT INTO miban_supplier_audit (actor_id,supplier_id,order_id,action,before_json,after_json) VALUES (?,?,?,?,?,?)") return [{ affectedRows: 1 }];
      if (sql === "SELECT supplier_id AS supplierId,series_key AS seriesKey FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE") return [scopes.filter(row => row.orderId === args[0])];
      if (sql === "INSERT INTO miban_order_sellers (order_id,supplier_id,seller_json,actor_id,captured_at) VALUES (?,?,?,?,?)") { expect(args[0]).toBe(4); sellers.push(args); return [{ affectedRows: 1 }]; }
      throw new Error(`Unhandled trusted resolver SQL ${sql}`);
    }) }; const base = mibanLimitedProducts.find(p => p.key === "midaniang-classic-rice-gift")!;
    const product = { ...base, skus: [...base.skus, { ...base.skus[0], id: "new-dynamic" }] };
    const resolve = vi.fn(resolveSupplierOrderScope); const getCatalog = vi.fn(async (tx: any) => { expect(tx).toBe(transaction); return [product]; }); const snapshot = vi.fn(snapshotMibanSupplierOrderScope);
    const create = new Function("drizzle", "getDb", "TRPCError", "console", "getResolvedMibanLimitedProducts", "resolveSupplierOrderScope", "snapshotMibanSupplierOrderScope", "snapshotMibanOrderSeller", "mibanOrders", "assertMibanD01NewOrderScope", "assertMibanNewTradeSellerInTransaction", "freezeD30OrderIngredientsInTransaction", ts.transpileModule(`${declaration}; return createOrder;`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText)(() => ({ insert: () => ({ values: async () => [{ insertId: 4 }] }) }), vi.fn(), TRPCError, { error() {} }, getCatalog, resolve, snapshot, snapshotMibanOrderSeller, {}, assertMibanD01NewOrderScope, assertMibanNewTradeSellerInTransaction, freezeD30OrderIngredientsInTransaction);
    const ingredients = JSON.stringify([{ kind: "limited_product", productKey: base.key, skuId: "new-dynamic", quantity: 1, brand: "untrusted" }]);
    await expect(create({ userId: 1, ingredients }, transaction)).resolves.toBe(4); expect(resolve).toHaveBeenCalledWith(ingredients, [product]); expect(snapshot).toHaveBeenCalledWith(transaction, 4, ingredients, 1);
    expect(scopes).toHaveLength(1); expect(sellers).toHaveLength(1);
  });
  it("removes old aftersale service and no reservation compensation remains", () => { expect(rootSource).toContain('export { mibanAftersaleRouter } from "./miban-aftersale"'); expect(rootSource).not.toContain("export const mibanAftersaleRouter"); expect(rootSource).not.toMatch(/async function (reserveLimited|releaseLimited|restockLimited)/); });
  it("all finite checkout guards use same transaction; state API strict + expected stock CAS", () => { for (const name of ["createOrder", "createAnnualOrder", "createCartOrder"]) { const text = handler("mibanLimitedProductRouter", name); expect(text.match(/withGlobalWalletTransaction\(/g)).toHaveLength(1); expect(text).toContain("reserveMibanLimitedSkuLinesInTransaction(transaction"); expect(text).toContain("recordMibanLimitedStockDeductionsInTransaction(transaction"); expect(text).not.toMatch(/\.commit\(|\.beginTransaction\(|releaseLimited/); } expect(rootSource).toContain("expectedStockQty: z.number()"); });
  it("category commission update never writes inventory quantities", () => { expect(handler("mibanLimitedProductRouter", "adminUpdateCategoryCommissionState")).not.toContain("stock_qty ="); });
  it("borrowed safety module has no DB import, DDL or transaction lifecycle", () => { const safety = readFileSync(new URL("./miban-inventory-safety.ts", import.meta.url), "utf8"); expect(safety).not.toMatch(/from ["']\.\/db|\.beginTransaction\(|\.commit\(|\.rollback\(|CREATE TABLE|ALTER TABLE/); });
});

describe("B real administrator root handler wiring", () => {
  function adminTargets(h: Harness) {
    const fakeDb = { select: () => ({ from: () => ({ where: () => ({ limit: async () => h.state.orders[0] ? [{ userId: h.state.orders[0].userId }] : [] }) }) }) };
    const deps: any = { ...inventory, bumpMibanStockVersionInTransaction, recordMibanRestockedOrderAuditInTransaction,
      assertMibanD14LegacyCommissionOnly,
      // Parent's new financial evidence capture is outside this legacy inventory
      // fixture's proof scope; explicit missing evidence, never fabricated verified.
      captureMibanOrderFinancialEvidenceInTransaction: vi.fn(async () => ({ verified: false, reason: "fictional_legacy_fixture_no_line_evidence" })), TRPCError, readCurrentMibanActor, assertMibanRootAdminCurrentRole, getDb: async () => fakeDb, mibanOrders: { userId: "userId", id: "id" }, eq: () => true,
      cancelMibanOrderWithWalletRefund, withGlobalWalletTransaction, mibanFundingDeductionAmounts,
      ensureMibanPlatformPhase2Infrastructure: vi.fn(async () => {}),
      syncMibanOrderOperationsInTransaction: vi.fn(async () => {}),
      ensureMibanBenefitsInfrastructure: async () => {}, restoreMibanBenefitsForCancelledOrder: async (tx: any) => { tx.book.benefitUses.push("restore"); },
      ensureLimitedProductManagementTables: async () => ({ async end() {} }),
      getLimitedStockTransactionConnection: async () => h.connection(), closeLimitedStockTransactionConnection: async () => {},
      getResolvedMibanLimitedProduct: async (key: string, _tx?: any) => h.products.find(p => p.key === key), getMibanLimitedProductSku,
      readLimitedProductLine: () => line(),
    };
    return { cancel: compiled(handler("mibanOrderRouter", "adminCancel"), deps), address: compiled(handler("mibanOrderRouter", "adminUpdateAddress"), deps), sku: compiled(handler("mibanLimitedProductRouter", "adminUpdateSkuState"), deps) };
  }
  it("root adminCancel writes actual refund, benefits and restock under same physical transaction", async () => {
    const h = new Harness(2); h.install(); await rootTargets(h).once({ input: input({ paymentAssets: [{ assetCode: "CNY", amount: "10" }], paymentQuoteToken: "admin-paid" }), ctx });
    h.trace = []; const result = await adminTargets(h).cancel({ input: { id: 1 }, ctx });
    expect(result).toMatchObject({ success: true, refundCny: 10, alreadyCancelled: false, restocked: true });
    expect(new Set(h.trace.map(r => r.id)).size).toBe(1); expect(h.state.benefitUses).toContain("restore");
    expect(h.state.stock["midaniang-classic-rice-gift:sku"].stock_qty).toBe(2);
  });
  it("root adminCancel late restock failure returns no success and leaves original wallet/order/benefit state", async () => {
    const h = new Harness(2); h.install(); await rootTargets(h).once({ input: input(), ctx }); const before = structuredClone(h.state); h.fail = "INSERT INTO miban_limited_stock_movements";
    await expect(adminTargets(h).cancel({ input: { id: 1 }, ctx })).rejects.toThrow("injected"); expect(h.state).toEqual(before);
  });
  it("root adminSku only writes explicit commission and protects stale stock form", async () => {
    const h = new Harness(4); h.install(); await adminTargets(h).sku({ input: { productKey: line().productKey, skuId: "sku", commissionEnabled: false }, ctx });
    expect(h.state.stock[`${line().productKey}:sku`]).toMatchObject({ stock_qty: 4, is_active: 1, commission_enabled: 0 });
    await expect(adminTargets(h).sku({ input: { ...line(), stockQty: 10, expectedStockQty: 5 }, ctx })).rejects.toThrow("未覆盖最新库存");
    expect(h.state.stock[`${line().productKey}:sku`].stock_qty).toBe(4);
  });
  it("admin address audit failure rolls back conditional address write", async () => {
    const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "packing", receiverAddress: "before" }); h.fail = "INSERT INTO miban_order_operation_logs";
    await expect(adminTargets(h).address({ input: { orderId: 1, ...input(), reason: "correction" }, ctx })).rejects.toThrow("injected");
    expect(h.state.orders[0].receiverAddress).toBe("before");
  });
  it("admin address never changes a shipped current row", async () => {
    const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "shipped", receiverAddress: "before" });
    await expect(adminTargets(h).address({ input: { orderId: 1, ...input(), reason: "correction" }, ctx })).rejects.toThrow("不能再修改地址");
    expect(h.state.orders[0].receiverAddress).toBe("before");
  });
  it("concurrent stock debit and stale admin adjustment cannot restore the sold item", async () => {
    const h = new Harness(2); h.install(); const admin = adminTargets(h);
    let deducted!: () => void; let release!: () => void;
    const deductedGate = new Promise<void>(r => { deducted = r; });
    const releaseGate = new Promise<void>(r => { release = r; });
    const debit = withGlobalWalletTransaction(1, async tx => {
      await inventory.reserveMibanLimitedSkuLinesInTransaction(tx, [line()]);
      deducted(); await releaseGate;
    });
    await deductedGate;
    const adjustment = admin.sku({ input: { ...line(), stockQty: 5, expectedStockQty: 2 }, ctx });
    release();
    const result = await Promise.allSettled([debit, adjustment]);
    expect(result.map(r => r.status).sort()).toEqual(["fulfilled", "rejected"]); expect(h.state.stock[`${line().productKey}:sku`].stock_qty).toBe(1);
  });
  it("public availability and administrator stock queries cannot initialize tables", () => {
    for (const name of ["publicAvailability", "adminCatalog", "adminStockMovements"]) expect(handler("mibanLimitedProductRouter", name)).not.toContain("ensureLimitedProductManagementTables");
  });
  it("cart supplier snapshots precede any SKU writes and deductions still share wallet transaction", () => {
    const text = handler("mibanLimitedProductRouter", "createCartOrder"); expect(text.indexOf("await createOrder")).toBeLessThan(text.indexOf("reserveMibanLimitedSkuLinesInTransaction"));
    expect(text.indexOf("reserveMibanLimitedSkuLinesInTransaction")).toBeLessThan(text.indexOf("await debitMibanWalletPayment"));
  });
});

describe("B address and shipment lock races", () => {
  it("shipment holds current order lock; buyer address resumes and refuses shipped row", async () => {
    const h = new Harness(); h.install(); h.state.orders.push({ id: 1, userId: 1, status: "pending", receiverAddress: "original" });
    let locked!: () => void; let release!: () => void;
    const ready = new Promise<void>(r => { locked = r; }); const gate = new Promise<void>(r => { release = r; });
    const shipment = withGlobalWalletTransaction(1, async tx => { await inventory.lockMibanOrderInTransaction(tx, 1); locked(); await gate; await tx.execute("SHIP TEST_ORDER", [1]); });
    await ready; const address = rootTargets(h).address({ input: { orderId: 1, ...input() }, ctx }); release();
    const outcomes = await Promise.allSettled([shipment, address]); expect(outcomes.map(r => r.status)).toEqual(["fulfilled", "rejected"]);
    expect(h.state.orders[0]).toMatchObject({ status: "shipped", receiverAddress: "original" });
  });
  it("address conditional update refuses lost status CAS", async () => {
    const execute = vi.fn(async (_statement: string, _parameters?: any[]) => [{ affectedRows: 0 }]);
    await expect(inventory.updateMibanOrderAddressInTransaction({ execute }, { id: 1, userId: 1, status: "pending" }, input())).rejects.toThrow("地址未修改");
    expect(execute.mock.calls[0][0]).toContain("AND userId = ? AND status = ?");
  });
});

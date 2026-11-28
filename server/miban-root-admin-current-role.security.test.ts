import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import ts from "typescript";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

const isolation = vi.hoisted(() => ({
  factory: null as null | (() => Promise<any>),
  realDatabase: vi.fn(() => { throw new Error("ROOT ROLE TEST: REAL DATABASE/DRIVER FORBIDDEN"); }),
}));
vi.mock("mysql2", () => ({ default: { createConnection: isolation.realDatabase, createPool: isolation.realDatabase }, createConnection: isolation.realDatabase, createPool: isolation.realDatabase }));
vi.mock("mysql2/promise", () => ({ default: { createConnection: isolation.realDatabase, createPool: isolation.realDatabase }, createConnection: isolation.realDatabase, createPool: isolation.realDatabase }));
vi.mock("./db", () => ({
  getDb: isolation.realDatabase, getDbConnection: isolation.realDatabase,
  getDbTransactionConnection: () => isolation.factory ? isolation.factory() : isolation.realDatabase(),
  getActiveZidingLoginBlock: async () => null, setCurrentIsGuest: () => {},
}));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "root-admin-isolated-nonproduction-key" } }));
vi.mock("./db-multi-asset-wallet", () => ({ ensureMultiAssetWalletInfrastructure: isolation.realDatabase }));
vi.mock("./miban-wallet-payment-quote", () => ({ verifyMibanPaymentQuoteToken: isolation.realDatabase }));
vi.mock("./miban-product-basics", () => ({ getResolvedMibanLimitedProducts: isolation.realDatabase }));

import { router } from "./_core/trpc";
import { mibanProtectedProcedure as protectedProcedure } from "./miban-execution-identity";
import { assertMibanRootAdminCurrentRole } from "./miban-root-admin-current-role";
import { withGlobalWalletTransaction } from "./wallet-funding-guard";
import { cancelMibanOrderWithWalletRefund, mibanFundingDeductionAmounts } from "./miban-wallet-payment-service";
import { restoreMibanBenefitsForCancelledOrder } from "./miban-benefits";
import * as inventory from "./miban-inventory-safety";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { mibanReceiverPhoneSchema } from "../shared/miban-shipping";
import { assertMibanD14LegacyCommissionOnly } from "./miban-architecture-d14-legacy-stock";
import { readyD08Benefits as inspectBenefitsReady, readyD08Phase2 as inspectPhase2Ready,
  prepareD08ReadonlyInfrastructure } from "./miban-architecture-d08-runtime";
import { loadD08RuntimeManifest } from "./miban-architecture-d08-router";
import { MIBAN_BENEFITS_DDL } from "./miban-benefits-schema";
import { MIBAN_SETTLEMENT_DDL } from "./miban-settlement-schema";
import { MIBAN_OPERATIONS_DDL } from "./miban-operations-schema";
import { MIBAN_AFTERSALE_ITEMS_DDL } from "./miban-aftersale-items-schema";
import { MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL } from "./miban-order-financial-evidence-schema";
import { MIBAN_INVENTORY_DDL } from "./miban-inventory-schema";
import { MIBAN_PRODUCT_BASICS_DDL } from "./miban-product-basics-schema";

const source = readFileSync(new URL("./miban.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("miban.ts", source, ts.ScriptTarget.Latest, true);
function declaration(name: string): string {
  const node = ast.statements.find(s => ts.isFunctionDeclaration(s) ? s.name?.text === name
    : ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(ast) === name));
  if (!node) throw new Error(`Missing real root declaration: ${name}`);
  return node.getText(ast).replace(/^export /, "");
}
function property(owner: string, name: string): string {
  const node = ast.statements.find(s => ts.isVariableStatement(s) && s.declarationList.declarations.some(d => d.name.getText(ast) === owner));
  let result: ts.PropertyAssignment | undefined;
  if (!node) throw new Error(`Missing root router: ${owner}`);
  function visit(child: ts.Node) {
    if (ts.isPropertyAssignment(child) && child.name.getText(ast) === name) result = child;
    ts.forEachChild(child, visit);
  }
  visit(node);
  if (!result) throw new Error(`Missing actual root property: ${owner}.${name}`);
  return result.getText(ast);
}
const admin = { id: 9, role: "super_admin" }, buyer = { id: 1, role: "parent" };
const context = (user: any = admin, extra = {}) => ({ user, realUser: user, isViewingAs: false, req: {}, res: {}, ...extra }) as any;
const clone = <T>(value: T): T => structuredClone(value);
const product = { key: "test-product", brand: "测试品牌", category: "gift", skus: [{ id: "b" }, { id: "a" }] };
const roleSql = "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE";
const normalizedRoleSql = roleSql.replace(/\s+/g, " ");
const stockKey = (args: any[], start = 0) => `${args[start]}:${args[start + 1]}`;
const readinessTableNames = [
  ...[...MIBAN_BENEFITS_DDL, ...MIBAN_SETTLEMENT_DDL, ...MIBAN_OPERATIONS_DDL,
    ...MIBAN_AFTERSALE_ITEMS_DDL, ...MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL,
    ...MIBAN_INVENTORY_DDL, ...MIBAN_PRODUCT_BASICS_DDL].map(ddl => {
      const name = ddl.match(/^\s*CREATE TABLE(?: IF NOT EXISTS)?\s+`?(\w+)/i)?.[1];
      if (!name) throw new Error("ROOT ROLE FIXTURE: unknown readiness DDL");
      return name;
    }),
  "miban_limited_sku_state", "miban_limited_category_commission_state",
  "miban_limited_stock_movements", "miban_order_operation_logs",
];

/** Strict, finite in-memory physical transaction model. Any outer transaction
 * surviving into next(), unlocked write, unknown SQL, DDL or real driver fails.
 * The role current read deliberately uses live state, not the RR snapshot. */
class RoleDB {
  state: any = {
    orders: [{ id: 11, userId: 1, orderNo: "QA11", status: "pending", ingredients: "[]", receiverName: "旧收货人", receiverPhone: "13800000000", receiverAddress: "旧测试地址123号", commissionTrigger: "not_eligible" }],
    stock: { "test-product:a": { is_active: 1, stock_qty: 8, commission_enabled: 0 }, "test-product:b": { is_active: 0, stock_qty: 4, commission_enabled: 0 } },
    stockVersions: {},
    movements: [{ id: 1, product_key: "test-product", sku_id: "a", event_type: "order_deduct", delta_qty: -2, stock_before: 10, stock_after: 8, order_id: 11 }],
    payments: [{ id: 1, order_id: 11, user_id: 1, asset_code: "CNY", amount: "10", price_cny: "1", price_usdt: "0.1", cny_value: "10", refunded: 0 },
      { id: 2, order_id: 11, user_id: 1, asset_code: "USDT", amount: "0.00000001", price_cny: "10", price_usdt: "1", cny_value: "0.0000001", refunded: 0 }],
    funds: [], history: [], audits: [], category: false,
  };
  currentRole = "super_admin"; actorExists = true; revokeAfterPreflight = false;
  revokeWhenWorkLocked = false; pendingRevoke = false; fail = "";
  active: number | null = null; next = 0;
  readinessTrace: string[] = [];
  /** Dedicated SELECT-only schema fixture, never a business/authorization executor.
   * Metadata represents only the explicitly deployed tables used by these roots.
   * Real D08 manifest hash/structure/precision checks run without any guard stub. */
  readinessConnection = async () => {
    if (this.active !== null) throw new Error("ROOT ROLE FIXTURE: readiness inside business transaction");
    const manifest = await loadD08RuntimeManifest();
    const tables = manifest.tables.filter(table => readinessTableNames.includes(table.name));
    if (readinessTableNames.some(name => !tables.some(table => table.name === name)))
      throw new Error("ROOT ROLE FIXTURE: explicit readiness table missing from real manifest");
    let closed = false;
    const close = () => { closed = true; };
    return {
      end: async () => close(), release: close,
      execute: async (raw: string, args: any[] = []) => {
        const sql = raw.replace(/\s+/g, " ").trim();
        if (closed || this.active !== null || args.length) throw new Error("ROOT ROLE FIXTURE: invalid readiness I/O");
        this.readinessTrace.push(sql);
        const rows = (value: any[]) => [clone(value), []];
        if (sql === "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()")
          return rows([...tables.flatMap(table => table.columns.map(column => ({
            TABLE_NAME: table.name, COLUMN_NAME: column.name, COLUMN_TYPE: column.type,
            IS_NULLABLE: column.nullable ? "YES" : "NO", COLUMN_DEFAULT: column.defaultValue,
            EXTRA: [column.auto ? "auto_increment" : "", column.update ? `on update ${column.update}` : ""].filter(Boolean).join(" "),
            COLLATION_NAME: column.collation,
          }))),
          { TABLE_NAME: "af_manual_balances", COLUMN_NAME: "amount", COLUMN_TYPE: "decimal(36,18)" },
          { TABLE_NAME: "ai_wallet_asset_entries", COLUMN_NAME: "amount", COLUMN_TYPE: "decimal(36,18)" },
          { TABLE_NAME: "ai_wallet_asset_balances", COLUMN_NAME: "available_balance", COLUMN_TYPE: "decimal(36,18)" }]);
        if (sql === "SELECT TABLE_NAME,INDEX_NAME,COLUMN_NAME,SEQ_IN_INDEX,NON_UNIQUE,SUB_PART,INDEX_TYPE,IS_VISIBLE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()")
          return rows(tables.flatMap(table => table.indexes.flatMap(index => index.columns.map((column, i) => ({
            TABLE_NAME: table.name, INDEX_NAME: index.name, COLUMN_NAME: column, SEQ_IN_INDEX: i + 1,
            NON_UNIQUE: index.unique ? 0 : 1, SUB_PART: null, INDEX_TYPE: "BTREE", IS_VISIBLE: "YES",
          })))));
        if (sql === "SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")
          return rows(tables.map(table => ({ TABLE_NAME: table.name, ENGINE: table.engine })));
        if (sql === "SELECT CURRENT_USER() AS identity,@@session.time_zone AS session_timezone,@@global.time_zone AS global_timezone,@@system_time_zone AS system_timezone")
          return rows([{ identity: "root_role_fixture@offline", session_timezone: "+00:00", global_timezone: "+00:00", system_timezone: "UTC" }]);
        throw new Error(`UNHANDLED STRICT READINESS SQL: ${sql}`);
      },
    };
  };
  trace: Array<{ id: number; sql: string; args: any[]; active: boolean }> = [];
  connection = async () => {
    const h = this, id = ++h.next; let local: any; let roleLocked = false;
    const log = (sql: string, args: any[] = []) => h.trace.push({ id, sql, args: clone(args), active: h.active === id });
    const tx: any = {
      beginTransaction: async () => {
        if (h.active !== null) throw new Error("OUTER AUTHORIZATION TRANSACTION RETAINED / NESTED DEADLOCK");
        h.active = id; local = clone(h.state); log("BEGIN");
      },
      commit: async () => {
        log("COMMIT"); if (h.fail === "COMMIT" || (h.fail === "WORK COMMIT" && id > 1)) throw new Error("injected commit");
        h.state = local; local = undefined; h.active = null; roleLocked = false;
      },
      rollback: async () => { log("ROLLBACK"); local = undefined; h.active = null; roleLocked = false; },
      release: () => {
        if (h.active === id) throw new Error("released active transaction"); log("RELEASE");
        if (id === 1 && h.revokeAfterPreflight || h.pendingRevoke) { h.currentRole = "parent"; h.pendingRevoke = false; }
      },
      execute: async (raw: string, args: any[] = []) => {
        const sql = raw.replace(/\s+/g, " ").trim(); log(sql, args);
        if (h.active !== id || !local) throw new Error("SQL OUTSIDE ACTUAL TRANSACTION");
        if (/^(CREATE|ALTER|DROP|TRUNCATE)/.test(sql)) throw new Error("DDL FORBIDDEN");
        if (h.fail === sql || h.fail && sql.includes(h.fail)) throw new Error("injected SQL");
        const rows = (value: any) => [clone(value), []];
        if (sql === normalizedRoleSql) {
          expect(args).toEqual([admin.id]); roleLocked = true;
          if (id > 1 && h.revokeWhenWorkLocked) { h.pendingRevoke = true; }
          return rows(h.actorExists ? [{ id: admin.id, role: h.currentRole }] : []);
        }
        if (sql.startsWith("SELECT id, COALESCE(balance") || sql === "SELECT id FROM users WHERE id = ? LIMIT 1 FOR UPDATE") {
          expect(args).toEqual([buyer.id]); return rows([{ ...buyer, balance: "100", cny_balance: "100" }]);
        }
        // All order/product/SKU reads and every business write require the same
        // transaction's current-role lock, not preflight authorization alone.
        if (!roleLocked) throw new Error("BUSINESS SQL BEFORE CURRENT ROLE LOCK");
        if (sql === "QA PRODUCT LOCK") return rows([]);
        if (sql === "INSERT IGNORE INTO miban_inventory_versions (product_key,sku_id,version) VALUES (?,?,0)") { local.stockVersions[stockKey(args)] ??= "0"; return rows({ affectedRows: 1 }); }
        if (sql === "SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=? FOR UPDATE") return rows([{ version: local.stockVersions[stockKey(args)] ?? "0" }]);
        if (sql === "UPDATE miban_inventory_versions SET version=? WHERE product_key=? AND sku_id=? AND version=?") { const key = stockKey(args, 1); if (local.stockVersions[key] !== args[3]) return rows({ affectedRows: 0 }); local.stockVersions[key] = args[0]; return rows({ affectedRows: 1 }); }
        if (sql === "SELECT execution_id FROM miban_aftersale_item_refund_executions WHERE order_id = ? LIMIT 1 FOR SHARE") return rows([]);
        if (sql.startsWith("SELECT") && sql.includes("FROM miban_orders")) return rows(local.orders.filter((o: any) => o.id === args[0]));
        if (sql.startsWith("SELECT") && sql.includes("FROM miban_limited_sku_state")) { const row = local.stock[stockKey(args)]; return rows(row ? [row] : []); }
        if (sql.startsWith("INSERT IGNORE INTO miban_limited_sku_state")) { local.stock[stockKey(args)] ??= { is_active: 0, stock_qty: 0, commission_enabled: 0 }; return rows({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_limited_sku_state")) {
          const fields = sql.split(" SET ")[1].split(" WHERE ")[0].split(", "); const n = fields.length;
          const row = local.stock[stockKey(args, n)];
          if (!row || sql.includes("AND stock_qty = ?") && row.stock_qty !== args[n + 2]) return rows({ affectedRows: 0 });
          fields.forEach((field, i) => { row[field.split(" = ")[0]] = args[i]; }); return rows({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_limited_category_commission_state")) { local.category = args[2] === 1; return rows({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) {
          const event = /'([^']+)'/.exec(sql)![1]; local.movements.push({ id: local.movements.length + 1, product_key: args[0], sku_id: args[1], event_type: event, delta_qty: args[2], stock_before: args[3], stock_after: args[4], order_id: event === "manual_adjust" ? null : args[5] }); return rows({ insertId: local.movements.length });
        }
        if (sql.includes("FROM miban_limited_stock_movements")) return rows(local.movements.filter((m: any) => m.order_id === args[0] && m.event_type === (sql.includes("'cancel_restock'") ? "cancel_restock" : "order_deduct") && (args.length === 1 || m.product_key === args[1] && m.sku_id === args[2])));
        if (sql.startsWith("UPDATE miban_orders SET receiverName")) { const order = local.orders.find((o: any) => o.id === args[3] && o.userId === args[4] && o.status === args[5]); if (!order) return rows({ affectedRows: 0 }); [order.receiverName, order.receiverPhone, order.receiverAddress] = args; return rows({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_orders SET status")) { const explicit = sql.includes("status = 'cancelled'"); const order = local.orders.find((o: any) => o.id === args[explicit ? 0 : args.length - 2] && o.status === args[explicit ? 1 : args.length - 1]); if (!order) return rows({ affectedRows: 0 }); order.status = explicit ? "cancelled" : args[0]; return rows({ affectedRows: 1 }); }
        if (sql.startsWith("INSERT INTO miban_order_operation_logs")) { local.audits.push(args); return rows({ insertId: local.audits.length }); }
        if (sql.startsWith("SELECT id, status FROM miban_commissions")) return rows([]);
        if (sql.startsWith("UPDATE miban_commissions")) return rows({ affectedRows: 0 });
        if (sql.startsWith("SELECT * FROM miban_order_wallet_payments")) return rows(local.payments.filter((p: any) => p.order_id === args[0]));
        if (sql.startsWith("UPDATE miban_order_wallet_payments")) { const payment = local.payments.find((p: any) => p.id === args[2] && p.refunded === 0); if (!payment) return rows({ affectedRows: 0 }); payment.refunded = 1; return rows({ affectedRows: 1 }); }
        if (sql.startsWith("SELECT ledger_id")) return rows([]);
        if (sql.startsWith("INSERT INTO af_manual_balances")) { local.funds.push({ id: local.funds.length + 1, user_id: args[1], amount: args[2], note: args[3], created_at: "2026-11-28T00:00:00Z" }); return rows({ insertId: String(local.funds.length) }); }
        if (sql.startsWith("SELECT amount FROM af_manual_balances WHERE id")) return rows(local.funds.filter((f: any) => String(f.id) === String(args[0])));
        if (sql.startsWith("INSERT INTO balance_history")) { local.history.push(args); return rows({ insertId: local.history.length }); }
        if (sql.startsWith("SELECT u.* FROM miban_benefit_usages")) return rows([]);
        throw new Error(`UNHANDLED STRICT FAKE SQL: ${sql}`);
      },
    };
    return tx;
  };
  install() { isolation.factory = this.connection; }
}

/** Compile the exact real root middleware, full procedure/schema expressions and
 * status helper from AST; this is a real tRPC caller, not a replica of handlers. */
function actualRoot(db: RoleDB) {
  const deps: Record<string, any> = {
    z, TRPCError, router, protectedProcedure, assertMibanRootAdminCurrentRole, randomUUID,
    assertMibanD14LegacyCommissionOnly,
    readyD08Benefits: () => inspectBenefitsReady(db.readinessConnection),
    readyD08Phase2: () => inspectPhase2Ready(db.readinessConnection),
    readyD08LimitedProductManagementTables: async () => {
      await prepareD08ReadonlyInfrastructure(db.readinessConnection, [
        ...MIBAN_PRODUCT_BASICS_DDL.map(ddl => ddl.match(/^\s*CREATE TABLE(?: IF NOT EXISTS)?\s+`?(\w+)/i)![1]),
        "miban_limited_sku_state", "miban_limited_category_commission_state",
        "miban_limited_stock_movements", "miban_order_operation_logs",
      ]);
      return db.readinessConnection();
    },
    ...inventory, bumpMibanStockVersionInTransaction, withGlobalWalletTransaction,
    recordMibanRestockedOrderAuditInTransaction: async (tx: any, orderId: number, actorId: number) => {
      if (db.active == null || actorId !== admin.id) throw new Error("Root restock adapter outside current-admin transaction");
      const [movements] = await tx.execute("SELECT product_key,sku_id FROM miban_limited_stock_movements WHERE event_type='cancel_restock' AND order_id=? ORDER BY product_key,sku_id FOR UPDATE", [orderId]);
      if (!Array.isArray(movements) || !movements.length) throw new Error("Root restock adapter missing actual linked recovery movement");
      // No seller fixture exists here: never invent attributed supplier audit.
    }, cancelMibanOrderWithWalletRefund,
    restoreMibanBenefitsForCancelledOrder, mibanFundingDeductionAmounts,
    ensureMibanPlatformPhase2Infrastructure: vi.fn(async () => { expect(db.active).toBeNull(); }),
    snapshotMibanPaidOrderInTransaction: vi.fn(async () => {}),
    recordMibanCreatedOrderInTransaction: vi.fn(async () => {}),
    syncMibanOrderOperationsInTransaction: vi.fn(async () => { expect(db.active).not.toBeNull(); }),
    getDbTransactionConnection: () => db.connection(),
    getLimitedStockTransactionConnection: () => db.connection(),
    getDb: async () => ({ select: () => ({ from: () => ({ where: () => ({ limit: async () => clone(db.state.orders) }) }) }) }),
    mibanOrders: { id: "id", userId: "userId" }, eq: () => ({}),
    getResolvedMibanLimitedProduct: async (_key: string, tx?: any, lock?: boolean) => { if (lock) await tx.execute("QA PRODUCT LOCK"); return product; },
    getResolvedMibanLimitedProducts: async () => [product],
    getMibanLimitedProductSku: (p: any, sku: string) => p.skus.find((s: any) => s.id === sku),
    readLimitedProductLine: () => ({ kind: "limited_product" }), mibanReceiverPhoneSchema,
    ensureMibanBenefitsInfrastructure: async () => {}, ensureLimitedProductManagementTables: async () => ({ end: async () => {} }),
    getAllOrders: async () => { expect(db.active).toBeNull(); return [{ id: 11 }]; },
    rejectLegacyFulfillment: () => { throw new TRPCError({ code: "BAD_REQUEST", message: "legacy fulfilment forbidden" }); },
    getCommissionableOrderAmount: () => 0, triggerMultiLevelCommission: isolation.realDatabase, console: { log() {}, error() {} },
  };
  const names = ["adminCancel", "adminUpdateAddress", "updateStatus", "allOrders"];
  const limited = ["adminUpdateSkuState", "adminUpdateCategoryCommissionState"];
  const code = [declaration("closeLimitedStockTransactionConnection"), declaration("mibanAdminProcedure"), declaration("updateOrderStatus"),
    `return router({${names.map(n => property("mibanOrderRouter", n)).join(",")},${limited.map(n => property("mibanLimitedProductRouter", n)).join(",")}});`].join("\n");
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new Function(...Object.keys(deps), js)(...Object.values(deps));
}
const commands = [
  { name: "SKU库存", method: "adminUpdateSkuState", input: { productKey: product.key, skuId: "a", stockQty: 5, expectedStockQty: 8 } },
  { name: "分类佣金", method: "adminUpdateCategoryCommissionState", input: { brand: product.brand, category: product.category, commissionEnabled: true } },
  { name: "原币退款与回库", method: "adminCancel", input: { id: 11 } },
  { name: "订单状态", method: "updateStatus", input: { id: 11, status: "confirmed" } },
  { name: "订单地址", method: "adminUpdateAddress", input: { orderId: 11, receiverName: "新收货人", receiverPhone: "13800000000", receiverAddress: "新测试地址123号", reason: "买家授权修正" } },
];
function run(db: RoleDB, command: typeof commands[number], ctx = context()) {
  db.install(); return actualRoot(db).createCaller(ctx)[command.method](command.input);
}
function assertTransactionSequence(db: RoleDB, refund: boolean) {
  const roles = db.trace.filter(t => t.sql === normalizedRoleSql);
  expect(roles).toHaveLength(2); expect(roles.every(t => t.active && t.args[0] === admin.id)).toBe(true);
  const preflight = db.trace.filter(t => t.id === roles[0].id);
  expect(preflight.map(t => t.sql)).toEqual(["BEGIN", normalizedRoleSql, "COMMIT", "RELEASE"]);
  expect(db.trace.indexOf(preflight[3])).toBeLessThan(db.trace.findIndex(t => t.id === roles[1].id));
  const work = db.trace.filter(t => t.id === roles[1].id);
  expect(work[0].sql).toBe("BEGIN");
  if (refund) { expect(work[1].sql).toContain("SELECT id, COALESCE(balance"); expect(work[2].sql).toBe(normalizedRoleSql); }
  else expect(work[1].sql).toBe(normalizedRoleSql);
  expect(work.filter(t => /^(INSERT|UPDATE)/.test(t.sql)).every(t => t.active && work.indexOf(t) > work.indexOf(roles[1]))).toBe(true);
  expect(work.slice(-2).map(t => t.sql)).toEqual(["COMMIT", "RELEASE"]);
  expect(db.active).toBeNull();
}

beforeEach(() => {
  process.env.DATABASE_URL = ""; process.env.DEV_BYPASS_AUTH = "false";
  isolation.factory = null; vi.clearAllMocks();
});

describe("ROOT current-admin authorization: real AST procedures / real caller / no database", () => {
  it.each(commands)("stale ctx super_admin already revoked: $name never enters business", async command => {
    const db = new RoleDB(); db.currentRole = "parent"; const before = clone(db.state);
    await expect(run(db, command)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.state).toEqual(before); expect(db.trace.map(t => t.sql)).toEqual(["BEGIN", normalizedRoleSql, "ROLLBACK", "RELEASE"]);
    expect(isolation.realDatabase).not.toHaveBeenCalled();
  });
  it.each(commands)("revocation after preflight: $name refuses every money/stock/state write", async command => {
    const db = new RoleDB(); db.revokeAfterPreflight = true; const before = clone(db.state);
    await expect(run(db, command)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.state).toEqual(before); expect(db.trace.filter(t => /^(INSERT|UPDATE)/.test(t.sql))).toEqual([]);
    expect(db.trace.filter(t => /FROM miban_orders|FROM miban_limited_sku_state|QA PRODUCT LOCK/.test(t.sql))).toEqual([]);
    expect(db.trace.filter(t => t.sql === normalizedRoleSql)).toHaveLength(2);
    expect(db.trace.slice(-2).map(t => t.sql)).toEqual(["ROLLBACK", "RELEASE"]); expect(db.active).toBeNull();
    expect(isolation.realDatabase).not.toHaveBeenCalled();
  });
  it.each(commands)("normal current admin: $name commits independent preflight then actual work", async command => {
    const db = new RoleDB(); const ctx = context(); const user = clone(ctx.user);
    await run(db, command, ctx); assertTransactionSequence(db, command.method === "adminCancel");
    expect(ctx.user).toEqual(user); expect(ctx.realUser).toEqual(user); expect(isolation.realDatabase).not.toHaveBeenCalled();
    if (command.method === "adminUpdateSkuState") expect(db.state.stock["test-product:a"].stock_qty).toBe(5);
    if (command.method === "adminUpdateCategoryCommissionState") { expect(db.state.category).toBe(true); expect(db.state.stock["test-product:a"]).toMatchObject({ stock_qty: 8, is_active: 1, commission_enabled: 1 }); expect(db.state.stock["test-product:b"]).toMatchObject({ stock_qty: 4, is_active: 0, commission_enabled: 1 }); }
    if (command.method === "updateStatus") expect(db.state.orders[0].status).toBe("confirmed");
    if (command.method === "adminUpdateAddress") { expect(db.state.orders[0].receiverName).toBe("新收货人"); expect(db.state.audits).toHaveLength(1); }
    if (command.method === "adminCancel") { expect(db.state.orders[0].status).toBe("cancelled"); expect(db.state.funds.map((f: any) => f.amount)).toEqual(["10", "0.00000001"]); expect(db.state.payments.every((p: any) => p.refunded === 1)).toBe(true); expect(db.state.stock["test-product:a"].stock_qty).toBe(10); }
  });
  it.each(commands)("work role lock retained to commit blocks revocation during $name", async command => {
    const db = new RoleDB(); db.revokeWhenWorkLocked = true;
    await run(db, command); assertTransactionSequence(db, command.method === "adminCancel"); expect(db.currentRole).toBe("parent");
    const before = clone(db.state); await expect(run(db, command)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(db.state).toEqual(before);
  });
  it.each(commands)("actual work commit failure rolls back $name", async command => {
    const db = new RoleDB(); db.fail = "WORK COMMIT"; const before = clone(db.state);
    await expect(run(db, command)).rejects.toThrow("injected commit"); expect(db.state).toEqual(before);
    expect(db.trace.slice(-2).map(t => t.sql)).toEqual(["ROLLBACK", "RELEASE"]); expect(db.active).toBeNull();
  });
  it("nonadmin ctx fast rejection does not acquire an authorization connection", async () => {
    const db = new RoleDB(); await expect(run(db, commands[0], context(buyer))).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(db.trace).toEqual([]);
  });
  it.each([{ isViewingAs: true }, { realUser: buyer }])("identity guard precedes preflight for %j", async extra => {
    const db = new RoleDB(); await expect(run(db, commands[0], context(admin, extra))).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(db.trace).toEqual([]);
  });
  it("admin-only query stale role is refused, normal query runs after preflight release", async () => {
    const db = new RoleDB(); db.install(); db.currentRole = "parent";
    await expect(actualRoot(db).createCaller(context()).allOrders()).rejects.toMatchObject({ code: "FORBIDDEN" });
    db.currentRole = "super_admin"; await expect(actualRoot(db).createCaller(context()).allOrders()).resolves.toEqual([{ id: 11 }]); expect(db.active).toBeNull();
  });
  it("missing actor and failed role SQL are rolled back inside authorization transaction", async () => {
    for (const failure of ["missing", "sql"]) {
      const db = new RoleDB(); if (failure === "missing") db.actorExists = false; else db.fail = normalizedRoleSql;
      await expect(run(db, commands[0])).rejects.toThrow(); expect(db.trace.slice(-2).map(t => t.sql)).toEqual(["ROLLBACK", "RELEASE"]); expect(db.active).toBeNull();
    }
  });
  it("preflight commit failure never calls next or starts nested work", async () => {
    const db = new RoleDB(); db.fail = "COMMIT"; const before = clone(db.state);
    await expect(run(db, commands[0])).rejects.toThrow("injected commit"); expect(db.state).toEqual(before); expect(db.next).toBe(1); expect(db.active).toBeNull();
  });
  it("role helper rejects invalid actor before SQL and does not invent an administrator", async () => {
    const tx = { execute: vi.fn() }; await expect(assertMibanRootAdminCurrentRole(tx, 0)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(tx.execute).not.toHaveBeenCalled();
    tx.execute.mockResolvedValue([[{ id: 9, role: "parent" }], []]); await expect(assertMibanRootAdminCurrentRole(tx, 9)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(tx.execute).toHaveBeenCalledWith(roleSql, [9]);
  });
  it("classification locks all actual SKU rows in stable order before any write", async () => {
    const db = new RoleDB(); await run(db, commands[1]); const work = db.trace.filter(t => t.id === 2);
    const locks = work.filter(t => t.sql.includes("FROM miban_limited_sku_state") && t.sql.includes("FOR UPDATE"));
    expect(locks.map(t => t.args)).toEqual([["test-product", "a"], ["test-product", "b"]]);
    const firstWrite = work.findIndex(t => /^(INSERT|UPDATE)/.test(t.sql)); expect(locks.every(t => work.indexOf(t) < firstWrite)).toBe(true);
    const updates = work.filter(t => t.sql.startsWith("UPDATE miban_limited_sku_state")); expect(updates.every(t => t.sql.split(" WHERE ")[0] === "UPDATE miban_limited_sku_state SET commission_enabled = ?, updated_by = ?")).toBe(true);
  });
  it("classification missing SKU fails closed before category or any SKU write", async () => {
    const db = new RoleDB(); delete db.state.stock["test-product:b"]; const before = clone(db.state);
    await expect(run(db, commands[1])).rejects.toMatchObject({ code: "CONFLICT" }); expect(db.state).toEqual(before); expect(db.trace.filter(t => /^(INSERT|UPDATE)/.test(t.sql))).toEqual([]);
  });
  it.each(["INSERT INTO miban_limited_category_commission_state", "UPDATE miban_limited_sku_state", "INSERT INTO af_manual_balances", "INSERT INTO miban_limited_stock_movements", "INSERT INTO miban_order_operation_logs"])("real work failure %s rolls back without partial effects", async failure => {
    const db = new RoleDB(); db.fail = failure; const before = clone(db.state);
    const command = failure.includes("category") || failure.startsWith("UPDATE") ? commands[1] : failure.includes("operation_logs") ? commands[4] : commands[2];
    await expect(run(db, command)).rejects.toThrow("injected SQL"); expect(db.state).toEqual(before); expect(db.active).toBeNull();
  });
  it("no database configured and no bypass; direct connectors hard fail", async () => {
    expect(process.env.DATABASE_URL).toBe(""); expect(process.env.DEV_BYPASS_AUTH).toBe("false");
    const driver = await import("mysql2/promise"); expect(() => driver.createConnection({})).toThrow("REAL DATABASE/DRIVER FORBIDDEN");
    const connector = await import("./db"); expect(() => connector.getDbConnection()).toThrow("REAL DATABASE/DRIVER FORBIDDEN");
  });
});

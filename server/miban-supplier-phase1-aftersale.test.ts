import { describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { readFileSync } from "node:fs";
import { transpileModule, ModuleKind, ScriptTarget } from "typescript";
import { createFulfillmentService } from "./miban-fulfillment";
import { mibanEvidenceId } from "../shared/miban-order-financial-evidence";
import { readMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { normalizeMibanPaymentAssetCode } from "../shared/miban-wallet-payment";
import { parseMibanFundingEntryAnchor } from "../shared/miban-funding-entry-anchor";
import { authorizeSupplier } from "./miban-supplier";
import { phase1Admin as admin, phase1Database as fixture, phase1Member as member, phase1Tracking as row } from "./miban-supplier-phase1-fixture";

vi.mock("./db", () => ({ getDbConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }),
  getDbTransactionConnection: vi.fn(() => { throw new Error("REAL DB FORBIDDEN"); }),
  getActiveZidingLoginBlock: vi.fn(async () => null), setCurrentIsGuest: vi.fn() }));
const phase2 = { prepare: vi.fn(async () => {}), sync: vi.fn(async () => {}) };
/** Only the actual dispute guard functions are extracted. No schema/initializer/wallet/router import. */
function actualGuard() {
  const source = readFileSync(new URL("./miban-aftersale.ts", import.meta.url), "utf8");
  const extract = (start: string, end: string) => {
    const a = source.indexOf(start), b = source.indexOf(end, a);
    if (a < 0 || b < 0) throw new Error("D guard extraction boundary changed");
    return source.slice(a, b);
  };
  const walletSource = readFileSync(new URL("./wallet-funding-guard.ts", import.meta.url), "utf8");
  const funding = walletSource.slice(walletSource.indexOf("const SCALE ="), walletSource.indexOf("/** Legacy funding ledger"));
  const paymentSource = readFileSync(new URL("./miban-wallet-payment-service.ts", import.meta.url), "utf8");
  const itemsSource = readFileSync(new URL("./miban-aftersale-items.ts", import.meta.url), "utf8");
  // Pure declarations and the real read-only proof implementation are extracted;
  // no wallet initializer/router is imported or replaced with a success stub.
  const actualPaymentProof = paymentSource.slice(paymentSource.indexOf("export async function verifyMibanOrderRefundEntriesInTransaction("));
  const actualItemsGuard = itemsSource.slice(itemsSource.indexOf("function dto("), itemsSource.indexOf("export function createMibanAftersaleItemsService("));
  const code = [extract("const missingTable =", "async function close("),
    extract("export async function hasOpenMibanAftersale(", "const json ="),
    'const json = value => typeof value === "string" ? JSON.parse(value) : value;',
    extract("function refundSnapshot(", "function refundable("), funding,
    paymentSource.match(/^const rowsOf = .*$/m)![0], paymentSource.match(/^const isFunding = .*$/m)![0],
    paymentSource.match(/^function nativeUnits\(.*$/m)![0], actualPaymentProof,
    'const parse = value => typeof value === "string" ? JSON.parse(value) : value;',
    'const fail = (code, message) => { throw new TRPCError({ code, message }); };', actualItemsGuard].join("\n").replace(/export /g, "");
  const compiled = transpileModule(code, { compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ES2020 } }).outputText;
  return new Function("TRPCError", "normalizeMibanPaymentAssetCode", "mibanEvidenceId", "readMibanOrderFinancialEvidenceInTransaction", "parseMibanFundingEntryAnchor", `${compiled};return assertMibanOrderNoOpenAftersale;`)(TRPCError, normalizeMibanPaymentAssetCode, mibanEvidenceId, readMibanOrderFinancialEvidenceInTransaction, parseMibanFundingEntryAnchor) as (db: { execute(sql: string, values?: unknown[]): Promise<unknown> }, id: number) => Promise<void>;
}
vi.mock("./miban-aftersale", () => ({ assertMibanOrderNoOpenAftersale: async (db: any, id: number) => actualGuard()(db, id) }));

function disputeDatabase(current: unknown[] | "missing", legacy: unknown[] | "missing" = []) {
  const m = fixture();
  // Explicit persisted actors; never echo stale request roles.
  const state = m.state as typeof m.state & { users: { id: number; role: string }[] };
  state.users = [{ id: 10, role: "parent" }, { id: 20, role: "parent" }, { id: 99, role: "super_admin" }];
  const proven = Array.isArray(current) && current.some((row: any) => row.status === "refunded" && row.wallet_payments_json);
  const paymentRows = proven ? [{ order_id: 100, user_id: 50, asset_code: "CNY", amount: "46", payment_entry_id: "9007199254741001", refunded: 1, refund_entry_id: "9007199254741002", refunded_at: "2026-11-28T00:00:02Z" }] : [];
  const fundingEntries = proven ? [
    { id: "9007199254741001", user_id: 50, amount: "-46", note: "[CNY]米伴订单原币扣款 #100", created_at: "2026-11-28T00:00:00Z" },
    { id: "9007199254741002", user_id: 50, amount: "46", note: "[CNY]米伴订单原币退款 #100", created_at: "2026-11-28T00:00:02Z" },
  ] : [];
  const guardCalls: { connection: number; sql: string }[] = [];
  const factory = async () => {
    const db = await m.factory(), execute = db.execute.bind(db), index = m.connections.indexOf(db);
    db.execute = async (raw, values = []) => {
      const sql = raw.replace(/\s+/g, " ").trim();
      if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") {
        m.log.push({ connection: index, sql, values });
        return [(m.state as typeof state).users.filter(user => user.id === values[0]), []];
      }
      if (sql === "SELECT id,status,refund_status,user_id,order_id,wallet_payments_json FROM miban_aftersale_cases WHERE order_id=? ORDER BY id FOR UPDATE" || sql === "SELECT id,status FROM miban_aftersale_requests WHERE order_id=? ORDER BY id FOR UPDATE") {
        guardCalls.push({ connection: index, sql });
        const found = sql.includes("FROM miban_aftersale_cases") ? current : legacy;
        if (found === "missing") throw Object.assign(new Error("missing table"), { code: "ER_NO_SUCH_TABLE" });
        return [Array.isArray(found) ? found.map((row: any) => ({ order_id: 100, user_id: 50, ...row })) : found, []];
      }
      if (sql === "SELECT * FROM miban_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR SHARE") return [paymentRows.filter(row => row.order_id === values[0]), []];
      if (sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id = ? LIMIT 1 FOR SHARE") return [fundingEntries.filter(row => row.id === values[0]), []];
      if (sql === "SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY order_id FOR SHARE") return [paymentRows.filter(row => row.payment_entry_id === values[0] && row.asset_code === values[1]), []];
      return execute(sql, values);
    };
    return db;
  };
  return { ...m, factory, guardCalls, m };
}

describe("A actual D dispute guard -> locked fulfillment (fake executor, no wallet imports)", () => {
  it.each([member, admin])("actual D pending case blocks supplier/platform preview after order lock", async actor => {
    const test = disputeDatabase([{ id: 1, status: "pending", refund_status: "pending" }]);
    const service = createFulfillmentService(test.factory, authorizeSupplier, phase2);
    const preview = await service.preview(actor, { supplierId: 1, mode: "ship", rows: [row()] });
    expect(preview.validCount).toBe(0);
    expect(preview.rows[0].error).toContain("售后争议");
    expect(test.guardCalls).toHaveLength(2);
    for (const call of test.guardCalls) {
      expect(call.sql.endsWith("FOR UPDATE")).toBe(true);
      expect(test.log.some(q => q.connection === call.connection && q.sql.includes("FROM miban_orders o WHERE o.orderNo=? FOR UPDATE"))).toBe(true);
    }
    expect(test.m.state.orders[0].status).toBe("pending");
  });
  it.each(["pending", "completed", "approved"])("actual legacy %s remains protected rather than treated refunded", async status => {
    const test = disputeDatabase([], [{ id: 2, status }]);
    const preview = await createFulfillmentService(test.factory, authorizeSupplier, phase2).preview(admin, { mode: "ship", rows: [row()] });
    expect(preview.rows[0].error).toContain("售后争议");
  });
  it("missing new table fails closed and does not issue read-side DDL", async () => {
    const test = disputeDatabase("missing");
    const preview = await createFulfillmentService(test.factory, authorizeSupplier, phase2).preview(admin, { mode: "ship", rows: [row()] });
    expect(preview.validCount).toBe(0);
    expect(preview.rows[0].error).toContain("尚未就绪");
    expect(test.log.some(q => /CREATE|ALTER/.test(q.sql))).toBe(false);
  });
  it("actual guard permits closed proven refunded/rejected cases and absent optional old table", async () => {
    const test = disputeDatabase([{ id: 1, status: "refunded", refund_status: "refunded", wallet_payments_json: JSON.stringify([
      { assetCode: "CNY", amount: "46", priceCny: "1", priceUsdt: "0.14", cnyValue: "46" },
    ]) }, { id: 2, status: "rejected", refund_status: "rejected" }], "missing");
    const service = createFulfillmentService(test.factory, authorizeSupplier, phase2);
    const preview = await service.preview(member, { supplierId: 1, mode: "ship", rows: [row()] });
    expect(preview.validCount).toBe(1);
    const applied = await service.apply(member, { supplierId: 1, mode: "ship", rows: preview.rows.map(r => ({ ...r, revision: r.revision! })) });
    expect(applied.successCount).toBe(1);
    expect(test.m.state.orders[0].status).toBe("shipped");
    const write = test.log.find(q => q.sql.startsWith("UPDATE miban_orders"))!;
    expect(test.guardCalls.some(q => q.connection === write.connection && q.sql.includes("miban_aftersale_cases"))).toBe(true);
  });
});


describe("phase3 fixture：actualGuard真实helperbinding", () => {
  it("旧case关闭但商品级sidecar仍pending时实际guard阻断履约", async () => {
    const test = disputeDatabase([]);
    test.m.state.itemAftersaleCases.push({ id: "20", order_id: "100", status: "pending" });
    const preview = await createFulfillmentService(test.factory, authorizeSupplier, phase2).preview(admin, { mode: "ship", rows: [row()] });
    expect(preview.validCount).toBe(0); expect(preview.rows[0].error).toContain("售后争议");
    expect(test.log.some(q => q.sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE" && q.values[0] === "100")).toBe(true);
    expect(test.m.state.orders[0].status).toBe("pending");
  });
  it("商品级sidecar SQL故障不被AST helper当空表绕过", async () => {
    const test = disputeDatabase([]), failure = Object.assign(new Error("FICTION_ITEM_SOURCE_UNAVAILABLE"), { code: "ER_TABLEACCESS_DENIED_ERROR" });
    const db = await test.factory(), execute = db.execute.bind(db);
    db.execute = async (sql, values = []) => { if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") throw failure; return execute(sql, values); };
    await expect(actualGuard()(db, 100)).rejects.toBe(failure);
  });
  it("JSON refunded标签与真实退款entry金额不一致仍阻断", async () => {
    const test = disputeDatabase([{ id: 1, status: "refunded", refund_status: "refunded", wallet_payments_json: JSON.stringify([
      { assetCode: "CNY", amount: "46", priceCny: "1", priceUsdt: "0.14", cnyValue: "46" },
    ]) }]);
    const db = await test.factory(), execute = db.execute.bind(db);
    db.execute = async (sql, values = []) => {
      const response = await execute(sql, values);
      if (sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id = ? LIMIT 1 FOR SHARE" && values[0] === "9007199254741002") return [[{ id: "9007199254741002", user_id: 50, amount: "45", note: "[CNY]米伴订单退款 #100", created_at: "2026-11-28T00:00:02Z" }], []];
      return response;
    };
    await expect(actualGuard()(db, 100)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
});

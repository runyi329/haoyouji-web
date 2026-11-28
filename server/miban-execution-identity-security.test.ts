import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ authenticate: vi.fn(), target: vi.fn() }));
const dbBridge = vi.hoisted(() => ({
  realConnection: vi.fn(() => { throw new Error("SECURITY TEST REAL DB FORBIDDEN"); }),
  loginBlock: vi.fn(async () => null), guest: vi.fn(),
}));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: auth.authenticate, getCachedUserById: auth.target } }));
vi.mock("./_core/env", () => ({ ENV: { cookieSecret: "isolated-security-regression-only" } }));
vi.mock("./db", () => ({ getDb: dbBridge.realConnection, getDbConnection: dbBridge.realConnection,
  getDbTransactionConnection: dbBridge.realConnection, getActiveZidingLoginBlock: dbBridge.loginBlock,
  setCurrentIsGuest: dbBridge.guest }));

import { createContext } from "./_core/context";
import { router } from "./_core/trpc";
import { assertMibanExecutionIdentity, mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { createMibanMerchantRouter } from "./miban-merchant";
import { createMibanAftersaleRouter } from "./miban-aftersale";
import { createMibanSupplierRouter, authorizeSupplier } from "./miban-supplier";
import { createFulfillmentService } from "./miban-fulfillment";
import { supplierCatalog } from "../shared/miban-supplier";

const signedParent = { id: 1, role: "parent" };
const buyer = { id: 3, role: "parent" };
const member = { id: 2, role: "parent" };
const admin = { id: 9, role: "super_admin" };
const product = supplierCatalog().products[0];
const requestId = "00000000-0000-4000-8000-000000000001";
const phase2 = { prepare: vi.fn(async () => {}), sync: vi.fn(async () => {}) };
const profile = { legalName: "隔离安全测试商家", entityType: "individual", unifiedCreditCode: null,
  businessAddress: "隔离测试地址", qualifications: [{ name: "经营资质", reference: "PRIVATE-EVIDENCE-REGRESSION",
    validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [] }],
  qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: null,
  aftersalesContact: { name: "售后联系人", phone: "13800000000", email: null, serviceHours: "工作日" } };
const submitInput = { orderId: 10, orderNo: "SAFE10", type: "refund" as const, reason: "未发货整单退款", requestId };
const processInput = { id: 7, action: "approve_refund" as const, expectedVersion: 1, requestId };
const escalation = { id: 7, expectedVersion: 1, requestId };
const saveInput = { supplierId: 5, expectedVersion: 0, requestId, profile };
const payments = [{ assetCode: "CNY", amount: "4", priceCny: "1", priceUsdt: "0.125", cnyValue: "4", refunded: true },
  { assetCode: "USDT", amount: "2", priceCny: "8", priceUsdt: "1", cnyValue: "16", refunded: true }];

/** Only known fake SQL is accepted; DDL always fails. No real connector exists. */
function fixture() {
  const roles: Record<number, string> = { 1: "parent", 2: "parent", 3: "parent", 9: "super_admin" };
  let membership = 1;
  let caseRow: any = { id: 7, order_id: 10, order_no: "SAFE10", user_id: 3, supplier_id: 5,
    type: "refund", reason: "PRIVATE BUYER REASON", status: "pending", refund_status: "pending",
    version: 1, created_at: "2026-11-28", wallet_payments_json: null, admin_reply: null };
  const order = { id: 10, orderNo: "SAFE10", userId: 3, status: "packing" };
  const paymentRows: any[] = [{ order_id: 10, user_id: 3, asset_code: "CNY", amount: "4", payment_entry_id: "9007199254742001", refunded: 0, refund_entry_id: null, refunded_at: null },
    { order_id: 10, user_id: 3, asset_code: "USDT", amount: "2", payment_entry_id: "9007199254742003", refunded: 0, refund_entry_id: null, refunded_at: null }];
  const fundingEntries: any[] = [{ id: "9007199254742001", user_id: 3, amount: "-4", note: "[CNY]米伴订单原币扣款 #10", created_at: "2026-11-28T00:00:00Z" },
    { id: "9007199254742003", user_id: 3, amount: "-2", note: "[扣款] 米伴订单原币扣款 #10", created_at: "2026-11-28T00:00:00Z" }];
  const execute = vi.fn(async (raw: string, values: any[] = []) => {
    const sql = raw.replace(/\s+/g, " ").trim();
    const rows = (data: any) => [data, []];
    if (/^(CREATE|ALTER|DROP|TRUNCATE)/i.test(sql)) throw new Error("SECURITY DDL FORBIDDEN");
    if (sql.includes("GET_LOCK")) return rows([{ acquired: 1 }]);
    if (sql.includes("RELEASE_LOCK")) return rows([{ released: 1 }]);
    if (sql.includes("FROM miban_supplier_audit")) return rows([]);
    if (sql.startsWith("INSERT INTO miban_supplier_audit") || sql.startsWith("UPDATE miban_orders")) return rows({ affectedRows: 1 });
    if (sql.startsWith("SELECT role FROM users")) return rows(roles[values[0]] ? [{ role: roles[values[0]] }] : []);
    if (sql.startsWith("SELECT id,role FROM users")) return rows(roles[values[0]] ? [{ id: values[0], role: roles[values[0]] }] : []);
    if (sql.startsWith("SELECT id, COALESCE(balance")) return rows([{ id: values[0], balance: "100", cny_balance: "100" }]);
    if (sql.startsWith("SELECT id,name,COALESCE(username")) return rows([{ id: 3, name: "PRIVATE USER", username: "private-user" }]);
    if (/^SELECT id,(name,)?active FROM miban_suppliers/.test(sql)) return rows([{ id: 5, name: "隔离商家", active: 1 }]);
    if (sql === "SELECT active,id FROM miban_suppliers WHERE id=?") return rows(values[0] === 5 ? [{ active: 1, id: 5 }] : []);
    if (sql === "SELECT active,user_id FROM miban_supplier_members WHERE supplier_id=? AND user_id=?") return rows(values[0] === 5 && values[1] === 2 ? [{ active: membership, user_id: 2 }] : []);
    if (sql.startsWith("SELECT active FROM miban_supplier_members")) return rows([{ active: values[1] === 2 ? membership : 0 }]);
    if (sql.startsWith("SELECT version,profile_json")) return rows([]);
    if (sql.includes("FROM miban_merchant_requests")) return rows([]);
    if (sql.includes("FROM miban_supplier_series")) return rows([{ supplierId: null }]);
    if (sql === "SELECT supplier_id,seller_json FROM miban_order_sellers WHERE order_id=? FOR SHARE") return rows(values[0] === 10 ? [{ supplier_id: 5, seller_json: JSON.stringify({ source: "order_snapshot", status: "verified", supplierId: 5, legalName: "隔离安全测试商家" }) }] : []);
    if (sql.includes("FROM miban_order_sellers")) return rows([]);
    if (sql.includes("FROM miban_orders")) return rows([order]);
    if (sql.includes("FROM miban_supplier_order_scope")) return rows([{ supplierId: 5 }]);
    if (sql.startsWith("SELECT a.*") || sql.startsWith("SELECT a.id")) return rows([]);
    if (sql.includes("FROM miban_aftersale_events")) return rows([]);
    if (sql === "SELECT * FROM miban_aftersale_item_cases WHERE order_id=? ORDER BY id FOR UPDATE") return rows([]);
    if (sql.includes("FROM miban_aftersale_requests")) return rows([]);
    if (sql === "SELECT * FROM miban_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR SHARE") return rows(paymentRows.filter(p => p.order_id === values[0]));
    if (sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id = ? LIMIT 1 FOR SHARE") return rows(fundingEntries.filter(e => e.id === values[0]));
    if (sql === "SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY order_id FOR SHARE") return rows(paymentRows.filter(p => p.payment_entry_id === values[0] && p.asset_code === values[1]));
    if (sql.includes("FROM miban_order_wallet_payments")) return rows([]);
    if (sql.includes("FROM miban_aftersale_cases WHERE order_id")) return rows([]);
    if (sql.includes("FROM miban_aftersale_cases WHERE id")) return rows([caseRow]);
    if (sql.startsWith("INSERT INTO miban_aftersale_cases")) return rows({ insertId: 7, affectedRows: 1 });
    if (sql.startsWith("UPDATE miban_aftersale_cases SET status=?")) {
      caseRow = { ...caseRow, status: values[0], refund_status: values[1], admin_reply: values[2],
        wallet_payments_json: values[3], version: caseRow.version + 1 };
      return rows({ affectedRows: 1 });
    }
    if (sql.startsWith("UPDATE miban_aftersale_cases SET status='escalated'")) return rows({ affectedRows: 1 });
    if (sql.startsWith("INSERT INTO miban_merchant_") || sql.startsWith("INSERT INTO miban_aftersale_events")) return rows({ affectedRows: 1 });
    throw new Error(`UNHANDLED SECURITY FAKE SQL: ${sql}`);
  });
  const beginTransaction = vi.fn(async () => {}), commit = vi.fn(async () => {}), rollback = vi.fn(async () => {}), release = vi.fn();
  const connection = vi.fn(async () => ({ execute, beginTransaction, commit, rollback, release }));
  const ensureInfrastructure = vi.fn(async () => {});
  // Existing injected cancel boundary now persists real fictional source entries,
  // so the actual A guard can verify owner/amount/asset/business key, not an empty-table fallback.
  const cancelOrder = vi.fn(async () => {
    Object.assign(paymentRows[0], { refunded: 1, refund_entry_id: "9007199254742002", refunded_at: "2026-11-28T00:00:02Z" });
    Object.assign(paymentRows[1], { refunded: 1, refund_entry_id: "9007199254742004", refunded_at: "2026-11-28T00:00:02Z" });
    fundingEntries.push({ id: "9007199254742002", user_id: 3, amount: "4", note: "[CNY]米伴订单原币退款 #10", created_at: "2026-11-28T00:00:02Z" },
      { id: "9007199254742004", user_id: 3, amount: "2", note: "[退款] 米伴订单原币退款 #10", created_at: "2026-11-28T00:00:02Z" });
    return { order, alreadyCancelled: false, walletPayments: payments };
  });
  const restoreBenefits = vi.fn(async () => {}), restockOrder = vi.fn(async () => {});
  const readPayments = vi.fn(async () => new Map());
  const walletTransaction = vi.fn(async (_id: number, work: any) => { await beginTransaction();
    try { const result = await work({ execute }); await commit(); return result; }
    catch (error) { await rollback(); throw error; } });
  const merchant = createMibanMerchantRouter({ connection, ensureInfrastructure });
  const aftersale = createMibanAftersaleRouter({ connection, ensureInfrastructure, walletTransaction,
    ensurePhase2Infrastructure: phase2.prepare, syncPhase2: phase2.sync,
    recordRefundFailure: vi.fn(async () => ({ recorded: false })),
    cancelOrder: cancelOrder as any, restoreBenefits, restockOrder, readPayments });
  return { roles, revokeMember: () => { membership = 0; }, execute, connection, ensureInfrastructure,
    cancelOrder, restoreBenefits, restockOrder, readPayments, walletTransaction, beginTransaction,
    commit, rollback, release, merchant, aftersale, paymentRows, fundingEntries };
}
let db: ReturnType<typeof fixture>;
async function realContext(user: typeof buyer, target?: typeof buyer) {
  auth.authenticate.mockResolvedValue(user); auth.target.mockResolvedValue(target);
  return createContext({ req: { headers: target ? { "x-view-as-user-id": String(target.id) } : {},
    path: "/api/trpc", method: "POST" }, res: {} } as any);
}
function expectUntouched() {
  for (const fn of [db.connection, db.execute, db.ensureInfrastructure, db.walletTransaction,
    db.cancelOrder, db.restoreBenefits, db.restockOrder, db.readPayments, db.beginTransaction,
    db.commit, db.rollback, db.release, dbBridge.realConnection, dbBridge.loginBlock]) expect(fn).not.toHaveBeenCalled();
}
const privateCalls = [
  { name: "C adminProfile", target: admin, run: (ctx: any) => db.merchant.createCaller(ctx).adminProfile({ supplierId: 5 }) },
  { name: "C adminSaveProfile", target: admin, run: (ctx: any) => db.merchant.createCaller(ctx).adminSaveProfile(saveInput as any) },
  { name: "C myProfile supplier", target: member, run: (ctx: any) => db.merchant.createCaller(ctx).myProfile({ supplierId: 5 }) },
  { name: "C orderSeller buyer", target: buyer, run: (ctx: any) => db.merchant.createCaller(ctx).orderSeller({ orderId: 10 }) },
  { name: "D submit buyer", target: buyer, run: (ctx: any) => db.aftersale.createCaller(ctx).submit(submitInput) },
  { name: "D process platform refund", target: admin, run: (ctx: any) => db.aftersale.createCaller(ctx).process(processInput) },
  { name: "D escalate buyer", target: buyer, run: (ctx: any) => db.aftersale.createCaller(ctx).escalate(escalation) },
  { name: "D myRequests buyer", target: buyer, run: (ctx: any) => db.aftersale.createCaller(ctx).myRequests() },
  { name: "D allRequests platform", target: admin, run: (ctx: any) => db.aftersale.createCaller(ctx).allRequests() },
  { name: "D supplierRequests", target: member, run: (ctx: any) => db.aftersale.createCaller(ctx).supplierRequests({ supplierId: 5 }) },
  { name: "D process supplier refund", target: member, run: (ctx: any) => db.aftersale.createCaller(ctx).process({ ...processInput, supplierId: 5 }) },
];
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("DATABASE_URL", ""); vi.stubEnv("DEV_BYPASS_AUTH", "false");
  vi.stubEnv("KUAIDI100_SUBSCRIPTION_ENABLED", "false"); db = fixture();
});
afterEach(() => { expect(dbBridge.realConnection).not.toHaveBeenCalled(); vi.unstubAllEnvs(); });

describe("secure regression QA-03: real context + actual C/D private router caller", () => {
  it.each(privateCalls)("$name rejects real parent viewAs before any DB/DDL/wallet work", async item => {
    const ctx = await realContext(signedParent, item.target);
    expect(ctx).toMatchObject({ user: item.target, realUser: signedParent, isViewingAs: true });
    await expect(item.run(ctx)).rejects.toMatchObject({ code: "FORBIDDEN" }); expectUntouched();
  });
  it.each(privateCalls)("$name rejects mismatched realUser even if isViewingAs is absent", async item => {
    const ctx = await realContext(item.target); delete (ctx as any).isViewingAs; ctx.realUser = signedParent as any;
    await expect(item.run(ctx)).rejects.toMatchObject({ code: "FORBIDDEN" }); expectUntouched();
  });
  it.each(privateCalls)("$name continues for real same-user context", async item => {
    const ctx = await realContext(item.target);
    expect(ctx.realUser?.id).toBe(ctx.user?.id); expect(ctx.isViewingAs).toBe(false);
    await expect(item.run(ctx)).resolves.toBeDefined();
    // Preserve original protectedProcedure's real-super-admin login-block exemption.
    expect(dbBridge.loginBlock).toHaveBeenCalledTimes(item.target.role === "super_admin" ? 0 : 1);
  });
  it("even a real super_admin may not execute as a buyer", async () => {
    await expect(db.aftersale.createCaller(await realContext(admin, buyer)).submit(submitInput)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expectUntouched();
  });
  it("isViewingAs flag alone fails closed even with equal IDs", async () => {
    const ctx = await realContext(admin); ctx.isViewingAs = true;
    await expect(db.merchant.createCaller(ctx).adminProfile({ supplierId: 5 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expectUntouched();
  });
  it("legacy fixtures without realUser/isViewingAs remain compatible, including supplier", async () => {
    const ctx = await realContext(member); delete (ctx as any).realUser; delete (ctx as any).isViewingAs;
    await expect(db.merchant.createCaller(ctx).myProfile({ supplierId: 5 })).resolves.toMatchObject({ supplierId: 5 });
    await expect(db.aftersale.createCaller(ctx).supplierRequests({ supplierId: 5 })).resolves.toEqual([]);
  });
  it("guests stay UNAUTHORIZED without database work", async () => {
    const ctx = await realContext(null as any);
    await expect(db.aftersale.createCaller(ctx).myRequests()).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expectUntouched();
  });
  it("original protected login-block rejection is retained for same user", async () => {
    dbBridge.loginBlock.mockResolvedValueOnce({ blocked: true } as any);
    await expect(db.merchant.createCaller(await realContext(buyer)).orderSeller({ orderId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.connection).not.toHaveBeenCalled();
  });
  it.each(["anonymous", "viewAs", "own"])("C productSeller remains public in %s context", async kind => {
    const ctx = kind === "anonymous" ? await realContext(null as any) : kind === "viewAs" ? await realContext(signedParent, admin) : await realContext(buyer);
    await expect(db.merchant.createCaller(ctx).productSeller({ productKey: product.productKey })).resolves.toMatchObject({ status: "pending_assignment" });
    expect(dbBridge.loginBlock).not.toHaveBeenCalled(); expect(db.ensureInfrastructure).not.toHaveBeenCalled(); expect(db.cancelOrder).not.toHaveBeenCalled();
  });
});

describe("secure regression QA-02: supplier/fulfillment current role in actual transaction", () => {
  it("exact supplier.adminSearchUsers stale super_admin context rejects after current role revocation", async () => {
    const ctx = await realContext(admin); db.roles[9] = "parent";
    await expect(createMibanSupplierRouter(db.connection).createCaller(ctx).adminSearchUsers({ keyword: "PRIVATE" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.execute).toHaveBeenCalledWith("SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [9]);
    expect(db.execute.mock.calls.some(([sql]) => sql.includes("COALESCE(username"))).toBe(false);
    expect(db.ensureInfrastructure).not.toHaveBeenCalled(); expect(db.rollback).toHaveBeenCalledOnce();
  });
  it("normal real adminSearchUsers authorizes again in actual work transaction, no outer lock retention", async () => {
    const ctx = await realContext(admin);
    await expect(createMibanSupplierRouter(db.connection).createCaller(ctx).adminSearchUsers({ keyword: "PRIVATE" })).resolves.toHaveLength(1);
    expect(db.beginTransaction).toHaveBeenCalledTimes(2); expect(db.commit).toHaveBeenCalledTimes(2);
    const roleReads = db.execute.mock.calls.filter(([sql]) => sql.startsWith("SELECT id,role")); expect(roleReads).toHaveLength(2);
    expect(db.commit.mock.invocationCallOrder[0]).toBeLessThan(db.beginTransaction.mock.invocationCallOrder[1]);
    expect(db.release.mock.invocationCallOrder[0]).toBeLessThan(db.beginTransaction.mock.invocationCallOrder[1]);
  });
  it("revocation after middleware preflight is caught before actual private search", async () => {
    db.commit.mockImplementationOnce(async () => { db.roles[9] = "parent"; });
    await expect(createMibanSupplierRouter(db.connection).createCaller(await realContext(admin)).adminSearchUsers({ keyword: "PRIVATE" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.execute.mock.calls.some(([sql]) => sql.includes("COALESCE(username"))).toBe(false);
  });
  it("supplier viewAs rejects before admin preflight or business connection", async () => {
    await expect(createMibanSupplierRouter(db.connection).createCaller(await realContext(signedParent, admin)).adminSearchUsers({ keyword: "PRIVATE" })).rejects.toMatchObject({ code: "FORBIDDEN" }); expectUntouched();
  });
  it("authorizeSupplier stale admin cannot bypass current membership", async () => {
    db.roles[9] = "parent";
    const tx = await db.connection(); await tx.beginTransaction();
    await expect(authorizeSupplier(tx, admin, 5)).rejects.toMatchObject({ code: "FORBIDDEN" }); await tx.rollback();
    expect(db.execute.mock.calls.map(([sql]) => sql).slice(0, 3)).toEqual([
      "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE",
      "SELECT id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE",
      "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE",
    ]);
  });
  it("authorizeSupplier actual admin/member continue, revoked member rejects", async () => {
    const tx = await db.connection(); await tx.beginTransaction();
    await expect(authorizeSupplier(tx, admin, 5)).resolves.toMatchObject({ id: 5 });
    await expect(authorizeSupplier(tx, member, 5)).resolves.toMatchObject({ id: 5 }); db.revokeMember();
    await expect(authorizeSupplier(tx, member, 5)).rejects.toMatchObject({ code: "FORBIDDEN" }); await tx.rollback();
  });
  it.each(["preview", "apply"])("fulfillment %s rejects revoked admin before reading order or logistics write", async op => {
    db.roles[9] = "parent";
    const service = createFulfillmentService(db.connection, authorizeSupplier, phase2);
    const input: any = { mode: "ship", rows: [{ orderNo: "SAFE10", trackingCompany: "SF", trackingNo: "SAFE-TRACK", revision: "a".repeat(64) }] };
    await expect(service[op](admin, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.execute.mock.calls.some(([sql]) => sql.includes("FROM miban_orders") || /^(UPDATE|INSERT)/.test(sql))).toBe(false);
    expect(db.execute.mock.calls[0]).toEqual(["SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE", [9]]);
  });
  it("actual current admin fulfillment preview/apply still works with role checks in each physical row transaction", async () => {
    const service = createFulfillmentService(db.connection, authorizeSupplier, phase2);
    const input = { mode: "ship" as const, rows: [{ orderNo: "SAFE10", trackingCompany: "SF", trackingNo: "SAFE-TRACK" }] };
    const preview = await service.preview(admin, input); expect(preview.validCount).toBe(1);
    const applied = await service.apply(admin, { ...input, rows: preview.rows.map(row => ({ ...row, revision: row.revision! })) });
    expect(applied.successCount).toBe(1);
    expect(db.execute.mock.calls.filter(([sql]) => sql.startsWith("SELECT id,role"))).toHaveLength(4);
    expect(db.beginTransaction).toHaveBeenCalledTimes(3); expect(db.commit).toHaveBeenCalledTimes(3);
  });
  it("role revoked after fulfillment apply preflight is caught inside each row and cannot write", async () => {
    const service = createFulfillmentService(db.connection, authorizeSupplier, phase2);
    const input = { mode: "ship" as const, rows: [{ orderNo: "SAFE10", trackingCompany: "SF", trackingNo: "SAFE-TRACK" }] };
    const preview = await service.preview(admin, input); db.execute.mockClear();
    db.commit.mockImplementationOnce(async () => { db.roles[9] = "parent"; });
    const applied = await service.apply(admin, { ...input, rows: preview.rows.map(row => ({ ...row, revision: row.revision! })) });
    expect(applied.successCount).toBe(0); expect(applied.results[0].error).toContain("权限");
    expect(db.execute.mock.calls.some(([sql]) => sql.includes("FROM miban_orders") || /^(UPDATE|INSERT)/.test(sql))).toBe(false);
    expect(db.rollback).toHaveBeenCalledOnce();
  });
  it("supplier adminSave stale role is refused before initializer/DDL", async () => {
    db.roles[9] = "parent";
    const ensure = vi.fn(async () => {});
    await expect(createMibanSupplierRouter(db.connection, { ensureProductPermissionsInfrastructure: ensure })
      .createCaller(await realContext(admin)).adminSave({ name: "私有商家", active: true, seriesKeys: [], userIds: [] }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(ensure).not.toHaveBeenCalled(); expect(db.execute.mock.calls.some(([sql]) => /^(CREATE|UPDATE|INSERT)/.test(sql))).toBe(false);
  });
  it("missing current actor fails closed rather than returning the stale role", async () => {
    delete db.roles[9]; await expect(readCurrentMibanActor({ execute: db.execute }, admin)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("execution helper contract", () => {
  it("does not replace target actor with realUser to repair mismatched permissions", async () => {
    const ctx = await realContext(signedParent, admin);
    expect(() => assertMibanExecutionIdentity(ctx)).toThrow(); expect(ctx.user).toEqual(admin); expect(ctx.realUser).toEqual(signedParent);
  });
  it("composed protected procedure preserves target current user only after identity check", async () => {
    const test = router({ who: mibanProtectedProcedure.query(({ ctx }) => ctx.user.id) });
    expect(await test.createCaller(await realContext(buyer)).who()).toBe(3);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import { createHash, createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import * as d01 from "./miban-architecture-d01-new-trade";
import { buildMibanWalletPaymentQuote, verifyMibanPaymentQuoteToken } from "./miban-wallet-payment-quote";
import { supplierCatalog, resolveSupplierOrderScope } from "../shared/miban-supplier";
import { merchantIdSchema, merchantProfileSchema, toPublicMibanSeller, unknownMibanSeller } from "../shared/miban-merchant";
import { mibanLimitedProducts, getMibanLimitedProductSku } from "../shared/miban-limited-products";
import * as evidence from "../shared/miban-order-financial-evidence";
import { paymentUnitsText } from "../shared/miban-wallet-payment";
import { parseMibanFundingEntryAnchor } from "../shared/miban-funding-entry-anchor";
import { d01Functions, d01Mutation } from "./miban-architecture-d01-test-support";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import * as integratedMerchant from "./miban-merchant";
import * as integratedFinancial from "./miban-order-financial-evidence";
import { assertMibanD10NewOrdersInTransaction } from "./miban-architecture-d10";
import { assertD06AdmissionInTransaction } from "./miban-architecture-d06";
import { assertMibanD13NewOrdersAllowedInTransaction } from "./miban-architecture-d13";
import { isD19PhysicalQuotaSellable } from "../shared/miban-architecture-d19-physical-quota";
import { buildMibanD23Explanation } from "../shared/miban-architecture-d23";
import { runMibanD03Payment } from "./miban-architecture-d03-payment";
import { assertRootPaymentSessionInTransaction, rootPaymentConnectionFactory } from "./_core/miban-root-execution";
import { d07RequestSessions } from "./miban-architecture-d07-sessions";

// Integrated QA reads only the coordinator-wired files. The original helper
// applies D01's pre-wiring diff by old line numbers and must not project a second
// implementation over the current root. Function/handler extraction below is
// still the original helper, operating on these unmodified official sources.
const d01Source = (name: string) => ({
  source: readFileSync(new URL(name, import.meta.url), "utf8"), projected: false,
});

const root = d01Source("miban.ts");
const merchant = d01Source("miban-merchant.ts");
const product = supplierCatalog().products[0];
const now = Date.now();
const key = process.env.JWT_SECRET ?? "d01-isolated-key-no-production-access";
const quote = (userId = 1, issued = now) => buildMibanWalletPaymentQuote({ userId, key, now: issued,
  cny: { total: "100", frozen: "0", available: "100" }, usdt: { total: "0", frozen: "0", available: "0" }, balances: [],
  market: { prices: {}, updatedAt: {}, health: {}, usdtCnyRate: "10", usdtCnyFx: { stale: false, observedAt: new Date(issued).toISOString() } },
}).quoteToken;
const protocol = () => ({ paymentAssets: [{ assetCode: "CNY", amount: "1" }], paymentQuoteToken: quote(), benefitsQuoteToken: "signed-benefit-required" });
const profile = () => ({ legalName: "虚构D01责任商家", entityType: "company", unifiedCreditCode: "91350100M000100Y43", businessAddress: "虚构测试地址",
  qualifications: [{ name: "虚构资质", reference: "D01-TEST", validFrom: "2020-01-01", validUntil: "2099-12-31", productKeys: [] as string[] }],
  qualificationsNotApplicableReason: null, reviewStatus: "approved", reviewNote: "虚构隔离fixture，不是经营证据",
  aftersalesContact: { name: "虚构联系人", phone: "400-123-4567", email: null, serviceHours: "工作日" } });

// Request/SQL fixtures model the genuine D07 session association, not a verifier
// replacement. The original three-argument preflight calls are adapted only for
// the newly required ctx parameter; all actual session/identity gates still run.
const session = { userId: "1", sessionVersion: "1", sessionId: "00000000-0000-4000-8000-000000000001", mode: "native" as const, issuedAtMs: now - 1000, expiresAtMs: now + 60_000 };
function preflightFixture(fn: (...args: any[]) => Promise<void>) {
  return (userId: number, token: string, groups: unknown) => {
    const req = {}; d07RequestSessions.set(req, session);
    return fn({ req, user: { id: userId } }, userId, token, groups);
  };
}

class SellerExecutor {
  trace: string[] = []; assignment: number | null = 10; active = 1; buyerExists = true;
  scope: any = { supplierId: 10, seriesKey: product.seriesKey };
  saved: any[] = []; failOn = ""; malformedOn = ""; duplicate = false;
  dto: any = { version: 1, profileJson: JSON.stringify(profile()), reviewedBy: 5, reviewedAt: now };
  async execute(sql: string, values: unknown[] = []): Promise<any> {
    this.trace.push(sql);
    if (this.failOn && sql.includes(this.failOn)) throw Object.assign(new Error("D01 injected SQL failure"), { code: "ER_NO_SUCH_TABLE" });
    if (this.malformedOn && sql.includes(this.malformedOn)) return [{ notRows: true }, []];
    const result = (rows: unknown) => [structuredClone(rows), []];
    if (sql === "SELECT CAST(id AS CHAR) AS id,role,passwordHash,name,username,isLocked FROM users WHERE id=? LIMIT 1 FOR UPDATE") return result(this.buyerExists ? [{ id: "1", role: "user", passwordHash: null, name: "虚构D01用户", username: null, isLocked: 0 }] : []);
    if (sql === "SELECT CAST(version AS CHAR) AS version FROM d07_auth_versions WHERE user_id=? FOR UPDATE") return result([{ version: "1" }]);
    if (sql === "SELECT session_id,user_id,CAST(version AS CHAR) AS version,mode,target_user_id,parent_session_id,issued_at_ms,expires_at_ms,revoked_at_ms FROM d07_auth_devices WHERE session_id=? FOR UPDATE") return result([{ session_id: session.sessionId, user_id: session.userId, version: session.sessionVersion, mode: session.mode, target_user_id: null, parent_session_id: null, issued_at_ms: session.issuedAtMs, expires_at_ms: session.expiresAtMs, revoked_at_ms: null }]);
    if (sql === "SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key FOR UPDATE") return result([]);
    if (sql === "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE") return result([{ seriesKey: product.seriesKey, supplierId: this.assignment == null ? null : String(this.assignment) }]);
    if (sql === "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE") return result([{ id: "10", active: this.active }]);
    if (sql === "SELECT CAST(id AS CHAR) AS id,name,active FROM miban_suppliers WHERE id=? FOR UPDATE") return result([{ id: String(values[0]), name: "虚构D01商家", active: this.active }]);
    if (sql === "SELECT version,plan_json,stopped_at_ms,updated_at_ms FROM miban_d10_exit_plans WHERE supplier_id=? FOR UPDATE") return result([]);
    if (sql === "SELECT active FROM miban_suppliers WHERE id=? FOR UPDATE") return result([{ active: this.active }]);
    if (sql === "SELECT supplier_id FROM miban_d06_invitations WHERE supplier_id=? FOR UPDATE") return result([{ supplier_id: values[0] }]);
    if (sql === "SELECT version,profile_json AS profileJson,reviewed_at AS reviewedAt,reviewed_by AS reviewedBy FROM miban_merchant_profiles WHERE supplier_id=? FOR UPDATE") return result(this.dto ? [this.dto] : []);
    if (sql === "SELECT id,CAST(supplier_id AS CHAR) AS supplierId,profile_version AS profileVersion,disclosure_json AS disclosureJson,change_note AS changeNote,status,submitted_by AS submittedBy,created_at AS createdAt,reviewed_at AS reviewedAt,reviewed_by AS reviewedBy,review_reference AS reviewReference,reason FROM miban_d06_changes WHERE supplier_id=? AND status='approved' ORDER BY reviewed_at DESC,id DESC LIMIT 1 FOR UPDATE") return result([{ id: "00000000-0000-4000-8000-000000000006", profileVersion: 1, disclosureJson: JSON.stringify({ kind: "licence_link", url: "https://d01.invalid/fictional-licence" }), reviewedAt: now, reviewedBy: 5 }]);
    if (sql === "SELECT id FROM miban_d06_offline_agreements WHERE supplier_id=? AND profile_version=? LIMIT 1 FOR UPDATE") return result([{ id: "D01-FICTIONAL-OFFLINE-ONLY" }]);
    if (sql === "SELECT r.id,r.content_hash AS contentHash FROM miban_d06_rules r WHERE r.status='published' AND r.effective_at<=? AND NOT EXISTS (SELECT 1 FROM miban_d06_rules newer WHERE newer.rule_key=r.rule_key AND newer.status='published' AND newer.effective_at<=? AND newer.version>r.version) FOR UPDATE") return result([{ id: "00000000-0000-4000-8000-000000000016", contentHash: "0".repeat(64) }]);
    if (sql === "SELECT id FROM miban_d06_acceptances WHERE supplier_id=? AND rule_id=? AND content_hash=? AND profile_version=? LIMIT 1 FOR UPDATE") return result([{ id: "D01-FICTIONAL-ACCEPTANCE-ONLY" }]);
    if (sql === "SELECT id FROM miban_d13_supervision_cases WHERE supplier_id=? AND block_new_orders=1 LIMIT 1 FOR SHARE") return result([]);
    if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR UPDATE") return result(this.buyerExists ? [{ id: values[0], role: "user" }] : []);
    if (sql === "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE") return result([{ supplierId: this.assignment }]);
    if (sql === "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE") return result([{ id: values[0], active: this.active }]);
    if (sql === "SELECT version,profile_json AS profileJson,reviewed_by AS reviewedBy,reviewed_at AS reviewedAt FROM miban_merchant_profiles WHERE supplier_id=? FOR UPDATE") return result(this.dto ? [this.dto] : []);
    if (sql === "SELECT supplier_id AS supplierId,series_key AS seriesKey FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE") return result(this.scope ? [this.scope] : []);
    if (sql === "INSERT INTO miban_order_sellers (order_id,supplier_id,seller_json,actor_id,captured_at) VALUES (?,?,?,?,?)") {
      if (this.duplicate) throw Object.assign(new Error("duplicate immutable snapshot"), { code: "ER_DUP_ENTRY" });
      this.saved.push(values); return [{ affectedRows: 1 }, []];
    }
    throw new Error(`D01 unexpected/DDL/business SQL: ${sql}`);
  }
}
const sellerFns = Object.assign(d01Functions(merchant.source, ["fail", "unavailable", "rows", "parseJson", "profileDTO", "supplierExists", "assertMibanNewTradeSellerInTransaction", "snapshotMibanOrderSeller"], {
  TRPCError, supplierCatalog, merchantIdSchema, merchantProfileSchema, toPublicMibanSeller, unknownMibanSeller,
  getResolvedMibanLimitedProducts, assertMibanD10NewOrdersInTransaction, assertD06AdmissionInTransaction, assertMibanD13NewOrdersAllowedInTransaction,
}), integratedMerchant);
const seller = (db: SellerExecutor) => sellerFns.assertMibanNewTradeSellerInTransaction(db, product.seriesKey, [product.productKey]);
const ingredients = [{ kind: "limited_product", productKey: product.productKey, skuId: product.skus[0].id, quantity: 1 }];

describe("D01 new-trade protocol and cryptographic current-buyer gate (no mocked guards)", () => {
  it.each([{}, { paymentAssets: [] }, { paymentAssets: [{ assetCode: "CNY", amount: "1" }] }, { paymentQuoteToken: "x" }, { ...protocol(), paymentQuoteToken: " " }])("rejects unsigned/empty old protocol %#", input => {
    expect(() => d01.assertMibanD01NewTradeProtocol(input)).toThrow("签名钱包报价");
  });
  it.each([undefined, "", " "])("rejects absent applicable benefit quote %s", token => {
    expect(() => d01.assertMibanD01NewTradeProtocol({ ...protocol(), benefitsQuoteToken: token })).toThrow("优惠签名报价");
  });
  it("requires both quotes while not claiming presence alone proves their signatures", () => {
    expect(() => d01.assertMibanD01NewTradeProtocol(protocol())).not.toThrow();
    expect(() => d01.assertMibanD01OrdinaryRiceNewTradeClosed()).toThrow("法定卖家");
  });
  it.each([{ kind: "none" }, { kind: "denied", reason: "mixed" }])("rejects ordinary/unknown scope before order insert %#", scope => {
    expect(() => d01.assertMibanD01NewOrderScope(scope as any, {})).toThrow();
  });
  it("requires original transaction for trusted scope and retains exact quantities", () => {
    expect(() => d01.assertMibanD01NewOrderScope({ kind: "series", seriesKey: product.seriesKey }, null)).toThrow("物理事务");
    expect(() => d01.assertMibanD01NewOrderScope({ kind: "series", seriesKey: product.seriesKey }, {})).not.toThrow();
  });
  it("verifies actual signature and reads current buyer under lock without writes", async () => {
    const db = new SellerExecutor();
    await d01.assertMibanD01CurrentPaymentQuoteInTransaction(db, 1, quote());
    expect(db.trace).toEqual(["SELECT id,role FROM users WHERE id=? LIMIT 1 FOR UPDATE"]);
  });
  it.each(["other-user", "expired", "tampered", "missing"])("actual wallet signature rejects %s before new writes", async mode => {
    const db = new SellerExecutor(); const token = mode === "other-user" ? quote(2) : mode === "expired" ? quote(1, now - 60_001) : mode === "tampered" ? quote().replace(/^./, "!") : undefined;
    await expect(d01.assertMibanD01CurrentPaymentQuoteInTransaction(db, 1, token)).rejects.toThrow();
    expect(db.saved).toEqual([]); expect(db.trace.every(sql => sql.startsWith("SELECT"))).toBe(true);
  });
  it("missing current buyer cannot use a previously valid quote", async () => {
    const db = new SellerExecutor(); db.buyerExists = false;
    await expect(d01.assertMibanD01CurrentPaymentQuoteInTransaction(db, 1, quote())).rejects.toThrow("本人暂不可核验");
  });
});

describe("D01 real proposed merchant functions, same-executor ownership revalidation", () => {
  it("valid seller gate is SELECT-only with current assignment, supplier and profile locks", async () => {
    const db = new SellerExecutor(); const dto = await seller(db);
    expect(dto).toMatchObject({ supplierId: 10, status: "verified", source: "order_snapshot", profileVersion: 1 });
    expect(Number.isSafeInteger(dto.capturedAt)).toBe(true);
    expect(db.trace).toHaveLength(3); expect(db.trace.every(sql => sql.endsWith("FOR UPDATE"))).toBe(true);
  });
  it.each(["unassigned", "inactive", "no-profile", "pending", "unreviewed", "expired", "wrong-product-qualification"])("rejects %s seller before immutable INSERT", async mode => {
    const db = new SellerExecutor(); const p = profile();
    if (mode === "unassigned") db.assignment = null;
    if (mode === "inactive") db.active = 0;
    if (mode === "no-profile") db.dto = null;
    if (mode === "pending") p.reviewStatus = "pending";
    if (mode === "unreviewed") db.dto.reviewedBy = null;
    if (mode === "expired") p.qualifications[0].validUntil = "2020-12-31";
    if (mode === "wrong-product-qualification") p.qualifications[0].productKeys = ["other-product"];
    if (db.dto) db.dto.profileJson = JSON.stringify(p);
    await expect(seller(db)).rejects.toThrow(); expect(db.saved).toEqual([]);
    expect(db.trace.every(sql => sql.startsWith("SELECT"))).toBe(true);
  });
  it.each(["miban_supplier_series", "miban_suppliers", "miban_merchant_profiles"])("SQL failure %s never converts to unknown/allowed seller", async table => {
    const db = new SellerExecutor(); db.failOn = table;
    await expect(seller(db)).rejects.toThrow("SQL failure"); expect(db.saved).toEqual([]);
  });
  it("untrusted client seller IDs/brand cannot determine supplier ownership", async () => {
    const db = new SellerExecutor();
    await expect(sellerFns.assertMibanNewTradeSellerInTransaction(db, "forged-series", [product.productKey])).rejects.toThrow("可信销售系列");
    expect(db.trace).toEqual([]);
  });
  it.each([null, { supplierId: null, seriesKey: product.seriesKey }, { supplierId: 20, seriesKey: product.seriesKey }])("missing/unassigned/mismatched immutable scope %# rejects", async scope => {
    const db = new SellerExecutor(); db.scope = scope;
    await expect(sellerFns.snapshotMibanOrderSeller(db, 100, ingredients, 1)).rejects.toThrow(); expect(db.saved).toEqual([]);
  });
  it("snapshot INSERT preserves immutable seller and forbids overwrite", async () => {
    const db = new SellerExecutor(); await sellerFns.snapshotMibanOrderSeller(db, 100, ingredients, 1);
    expect(JSON.parse(db.saved[0][2])).toMatchObject({ supplierId: 10, status: "verified", source: "order_snapshot" });
    db.duplicate = true; await expect(sellerFns.snapshotMibanOrderSeller(db, 100, ingredients, 1)).rejects.toThrow("duplicate");
    expect(db.saved).toHaveLength(1); expect(db.trace.some(sql => /^(UPDATE|CREATE|ALTER)/.test(sql))).toBe(false);
  });
  it("seller valid during preflight but deactivated before actual snapshot is rechecked", async () => {
    const db = new SellerExecutor(); await seller(db); db.active = 0;
    await expect(sellerFns.snapshotMibanOrderSeller(db, 100, ingredients, 1)).rejects.toThrow(); expect(db.saved).toEqual([]);
  });
});

describe("D01 exact root patch negative reachability, not mounted runtime claim", () => {
  const routes = [["mibanOrderRouter", "create"], ["mibanLimitedProductRouter", "createAnnualOrder"], ["mibanLimitedProductRouter", "createOrder"], ["mibanLimitedProductRouter", "createCartOrder"]];
  it.each(routes)("%s.%s legacy protocol rejects before any DB/DDL/debit", async (router, route) => {
    let sideEffects = 0;
    const handler = d01Mutation(root.source, router, route, { ...d01, runMibanD03Payment, rootPaymentConnectionFactory, assertAiWalletOperationEnabled: () => { sideEffects++; throw new Error("must not reach business switch"); } });
    await expect(handler({ input: {}, ctx: { user: { id: 1 } } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(sideEffects).toBe(0);
  });
  it("ordinary signed recipe remains closed, not implicitly platform self-operated", async () => {
    const handler = d01Mutation(root.source, "mibanOrderRouter", "create", { ...d01 });
    await expect(handler({ input: protocol(), ctx: { user: { id: 1 } } })).rejects.toThrow("普通米饭");
  });
  it.each(["rollback", "release", "identity", "seller"])("authorization preflight %s failure aborts before DDL", async failAt => {
    const db = new SellerExecutor(); const trace: string[] = [];
    if (failAt === "identity") db.buyerExists = false;
    if (failAt === "seller") db.assignment = null;
    const conn = Object.assign(db, {
      beginTransaction: async () => { trace.push("begin"); },
      rollback: async () => { trace.push("rollback"); if (failAt === "rollback") throw new Error("rollback unconfirmed"); },
      release: async () => { trace.push("release"); if (failAt === "release") throw new Error("release unconfirmed"); },
    });
    const fn = preflightFixture(d01Functions(root.source, ["preflightMibanD01NewTrade"], { ...d01, TRPCError,
      assertMibanNewTradeSellerInTransaction: sellerFns.assertMibanNewTradeSellerInTransaction,
      getDbTransactionConnection: async () => conn, assertRootPaymentSessionInTransaction,
    }).preflightMibanD01NewTrade);
    await expect(fn(1, quote(), [{ seriesKey: product.seriesKey, productKeys: [product.productKey] }])).rejects.toThrow();
    expect(trace).toEqual(["begin", "rollback", "release"]); expect(db.saved).toEqual([]);
  });
  it("preflight succeeds only after confirmed rollback and release; business seller is rechecked", async () => {
    const db = new SellerExecutor(); const trace: string[] = [];
    const conn = Object.assign(db, { beginTransaction: async () => { trace.push("begin"); }, rollback: async () => { trace.push("rollback"); }, release: async () => { trace.push("release"); } });
    const fn = preflightFixture(d01Functions(root.source, ["preflightMibanD01NewTrade"], { ...d01, TRPCError,
      assertMibanNewTradeSellerInTransaction: sellerFns.assertMibanNewTradeSellerInTransaction, getDbTransactionConnection: async () => conn, assertRootPaymentSessionInTransaction,
    }).preflightMibanD01NewTrade);
    await fn(1, quote(), [{ seriesKey: product.seriesKey, productKeys: [product.productKey] }]);
    expect(trace).toEqual(["begin", "rollback", "release"]); expect(db.trace.every(sql => sql.startsWith("SELECT"))).toBe(true);
    db.assignment = null; await expect(seller(db)).rejects.toThrow("法定卖家");
  });
  it("all live roots use client benefit token, actual wallet debit and unconditional cold-read capture", () => {
    const live = root.source.slice(root.source.indexOf("  createAnnualOrder:"), root.source.indexOf("// 售后唯一实现"));
    expect(live.match(/assertMibanD01NewTradeProtocol\(input\)/g)).toHaveLength(3);
    expect(live.match(/assertMibanD01CurrentPaymentQuoteInTransaction\(transaction/g)).toHaveLength(3);
    expect(live).not.toContain("input.benefitsQuoteToken ?? benefitQuote.quoteToken");
    expect(live).not.toContain("else await debitGlobalWallet"); expect(live).not.toContain("await debitMibanLegacyCartWalletPayment");
    expect(live).not.toContain("if (payment) await captureMibanOrderFinancialEvidenceInTransaction");
    expect(live).not.toContain("if (payment || groups.length > 1)");
    expect(live.match(/await captureMibanOrderFinancialEvidenceInTransaction/g)).toHaveLength(3);
    expect(live).toContain("walletDeductCny: funding!.cnyAmount");
  });
  it("quote read no longer invokes DDL initialization while mutation explicitly prepares after preflight", () => {
    const benefit = d01Source("miban-benefits.ts").source;
    const query = benefit.slice(benefit.indexOf("export async function getMibanBenefitQuote"), benefit.indexOf("export async function assertMibanBenefitQuote"));
    expect(query).not.toContain("await ensureMibanBenefitsInfrastructure");
    expect(root.source.match(/await ensureMibanBenefitsInfrastructure\(\); \/\/ authorized mutation preflight/g)).toHaveLength(3);
  });
  it("historical seller reads and reconciliation remain unchanged in proposed patch", () => {
    const current = readFileSync(new URL("./miban-merchant.ts", import.meta.url), "utf8");
    const extract = (s: string) => s.slice(s.indexOf("export async function readMibanOrderSellers"), s.indexOf("export function createMibanMerchantRouter"));
    expect(extract(merchant.source)).toBe(extract(current));
    const oldOrderRead = unknownMibanSeller(); expect(oldOrderRead.status).toBe("pending_assignment"); expect(oldOrderRead.legalName).toBeNull();
  });
});

const financialSource = readFileSync(new URL("./miban-order-financial-evidence.ts", import.meta.url), "utf8");
const financialFns = Object.assign(d01Functions(financialSource, ["sqlFailures", "mibanEvidenceRows", "parse", "canonical", "hash", "snapshotMoney", "actualEntry", "source", "captureMibanOrderFinancialEvidenceInTransaction", "readMibanOrderFinancialEvidenceInTransaction"], {
  ...evidence, createHash, paymentUnitsText, parseMibanFundingEntryAnchor,
}), integratedFinancial);
function financialFixture(assetCode = "CNY") {
  const amount = assetCode === "ETH" ? "3.000000000000000001" : "3.01"; const entryId = "18446744073709551615";
  const order = { id: "100", userId: 1, orderNo: "D01FAKE", order_created_at_ms: now, totalPrice: amount,
    ingredients: JSON.stringify([{ ...ingredients[0], quantity: 1, lineTotalCny: amount, commissionEligible: false }]) };
  const sellerRow: any = { supplier_id: 10, seller_json: JSON.stringify({ supplierId: 10, status: "verified", source: "order_snapshot", legalName: "虚构D01责任商家" }) };
  const scope: any = { supplier_id: 10, source: "new_order" };
  const pay: any = { order_id: "100", user_id: 1, asset_code: assetCode, amount, price_cny: "1", price_usdt: "0.1", cny_value: amount,
    payment_entry_id: entryId, quoted_at: new Date(now).toISOString(), refunded: 0, refund_entry_id: null };
  const actual: any = { id: entryId, user_id: 1, asset_code: assetCode, event_type: "miban_payment", request_id: `miban_payment_100_${assetCode}`,
    amount: `-${amount}`, note: "[CNY]米伴订单原币扣款 #100", created_at: "2026-11-28T00:00:00Z" };
  const snapshots: any[] = []; const trace: string[] = []; let failAfterInsert = false;
  const db = { async execute(sql: string, args: any[] = []): Promise<any> {
    trace.push(sql); const result = (r: unknown) => [structuredClone(r), []];
    if (sql.includes("FROM miban_orders")) return result([order]);
    if (sql.includes("FROM miban_order_sellers")) return result([sellerRow]);
    if (sql.includes("FROM miban_supplier_order_scope")) return result([scope]);
    if (sql.includes("FROM af_manual_balances") || sql.includes("FROM ai_wallet_asset_entries")) return result([actual]);
    if (sql.includes("FROM miban_order_wallet_payments")) return result([pay]);
    if (sql.startsWith("SELECT * FROM miban_order_financial_evidence")) return result(snapshots);
    if (sql.includes("FROM miban_aftersale_item_refund_executions")) return result([]);
    if (sql.startsWith("INSERT INTO miban_order_financial_evidence")) {
      snapshots.push({ order_id: args[0], source_hash: args[1], snapshot_json: args[2] });
      if (failAfterInsert) actual.note = "[CNY]free note #100";
      return result({ affectedRows: 1 });
    }
    throw new Error(`Unexpected financial SQL ${sql}`);
  } };
  return { db, pay, actual, sellerRow, scope, snapshots, trace, failColdRead: () => { failAfterInsert = true; }, capture: () => financialFns.captureMibanOrderFinancialEvidenceInTransaction(db, "100", 1) };
}
describe("D01 existing actual financial capture stays mandatory and fails closed", () => {
  it("actual capture/cold-read retains 18 decimal quantity, maximum string entry ID and epoch", async () => {
    const f = financialFixture("ETH"); const result = await f.capture();
    expect(result.verified).toBe(true); expect(result.payments[0].amount).toBe("3.000000000000000001");
    expect(result.payments[0].paymentEntryId).toBe("18446744073709551615");
    expect(JSON.parse(f.snapshots[0].snapshot_json).orderCreatedAtMs).toBe(now);
    expect(f.trace.some(sql => /^(CREATE|ALTER|UPDATE|DELETE)/.test(sql))).toBe(false);
  });
  it("CNY sub-cent native amount still rejects without weakening the original guard", async () => {
    const f = financialFixture(); f.pay.amount = "3.01000001";
    f.actual.amount = "-3.01000001"; f.pay.cny_value = "3.01000001";
    await expect(f.capture()).rejects.toThrow("最小记账单位"); expect(f.snapshots).toEqual([]);
  });
  it.each(["unknown-seller", "manual-scope", "seller-scope-mismatch", "forged-entry-note", "wrong-buyer", "missing-entry-id"])("real freeze rejects %s and writes no evidence", async mode => {
    const f = financialFixture();
    if (mode === "unknown-seller") f.sellerRow.supplier_id = null;
    if (mode === "manual-scope") f.scope.source = "manual";
    if (mode === "seller-scope-mismatch") f.scope.supplier_id = 20;
    if (mode === "forged-entry-note") f.actual.note = "[CNY]free note #100";
    if (mode === "wrong-buyer") f.actual.user_id = 2;
    if (mode === "missing-entry-id") f.pay.payment_entry_id = null;
    await expect(f.capture()).rejects.toThrow(); expect(f.snapshots).toEqual([]);
  });
  it("late real cold-read failure rejects transaction completion, not a fake capture success", async () => {
    const f = financialFixture(); f.failColdRead();
    await expect(f.capture()).rejects.toThrow("实际冷读校验");
    // This executor models exact SQL, NOT MySQL commit/rollback durability.
    // Root transaction coordinator must verify real rollback in the private lifecycle suite.
  });
});

// Real benefit quote generator/parser/lock-time validator; only actual SQL and trusted
// resolved-catalog I/O are isolated. No replacement verifier or guard is installed.
import { calculateBenefits, isCoupon, benefitApplies } from "../shared/miban-benefits";
import { getMibanLimitedBrandByName } from "../shared/miban-limited-brand-config";
function benefitFixture() {
  const resolved = mibanLimitedProducts.filter(p => p.key === product.productKey).map(p => ({ ...p, status: "on_sale", skus: p.skus.map(s => ({ ...s, active: true,
    physicalQuota: { mode: "independent_packaging" as const, allocationKey: `d01-fictional:${p.key}:${s.id}`, sourceReference: "虚构D01隔离fixture，非经营凭据", sourceConfirmed: true,
      sourceConfirmation: { actorId: "5", confirmedAtMs: now }, platformConfirmation: { actorId: "5", confirmedAtMs: now, reference: "虚构D01隔离核对，非经营凭据" } },
  })) }));
  const db = { trace: [] as string[], async execute(sql: string): Promise<any> {
    this.trace.push(sql);
    if (sql.startsWith("SELECT * FROM miban_benefit_rules")) return [[], []];
    if (sql.startsWith("SELECT product_key, sku_id, is_active, stock_qty")) return [resolved.flatMap(p => p.skus.map(s => ({ product_key: p.key, sku_id: s.id, is_active: 1, stock_qty: 100 }))), []];
    throw new Error(`D01 unexpected benefit SQL/DDL: ${sql}`);
  } };
  const names = ["bad", "conflict", "json", "hash", "missingTable", "rows", "owner", "mappedRule", "readRules", "readMibanBenefitsCatalog", "canonicalCart", "buildPricing", "catalogFingerprint", "ruleFingerprint", "secret", "DOMAIN", "sign", "parseToken", "calculateCurrent", "getMibanBenefitQuote", "assertMibanBenefitQuote"];
  const fns = d01Functions(d01Source("miban-benefits.ts").source, names, { TRPCError, createHash, createHmac, timingSafeEqual, randomUUID, Buffer,
    process: { env: { JWT_SECRET: key } }, ENV: { cookieSecret: key }, STORE: "miban-limited", calculateBenefits, isCoupon, benefitApplies, getMibanLimitedBrandByName,
    isD19PhysicalQuotaSellable, buildMibanD23Explanation,
    getResolvedMibanLimitedProducts: async (executor: unknown) => { expect(executor).toBe(db); return resolved; },
    readConnection: async (fn: (executor: unknown) => Promise<unknown>) => fn(db),
  });
  const items = [{ productKey: product.productKey, skuId: product.skus[0].id, quantity: 1 }];
  return { db, fns, items };
}
describe("D01 existing applicable-benefit signature is not substituted by a fresh server token", () => {
  it("real quote and current locked validation succeed without query DDL", async () => {
    const f = benefitFixture(); const q = await f.fns.getMibanBenefitQuote(1, f.items);
    const actual = await f.fns.assertMibanBenefitQuote(f.db, 1, f.items, "once", q.quoteToken, q.result);
    expect(actual).toEqual(q.result); expect(f.db.trace.every(sql => sql.startsWith("SELECT"))).toBe(true);
    expect(f.db.trace.some(sql => sql.endsWith("FOR UPDATE"))).toBe(true);
  });
  it.each(["tampered", "other-user", "changed-cart", "expired"])("actual benefit guard rejects %s", async mode => {
    const f = benefitFixture(); const q = await f.fns.getMibanBenefitQuote(1, f.items);
    let token = q.quoteToken; let userId = 1; let items = f.items;
    if (mode === "tampered") token += "x";
    if (mode === "other-user") userId = 2;
    if (mode === "changed-cart") items = [{ ...f.items[0], quantity: 2 }];
    if (mode === "expired") { const payload = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()); payload.expiresAt = now - 1;
      const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url"); token = `${encoded}.${f.fns.sign(encoded)}`; }
    await expect(f.fns.assertMibanBenefitQuote(f.db, userId, items, "once", token, q.result)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(f.db.trace.every(sql => sql.startsWith("SELECT"))).toBe(true);
  });
});

describe("D01 actual proposed root-to-seller rejection has zero new order/debit/DDL", () => {
  it.each(["createAnnualOrder", "createOrder", "createCartOrder"])("%s known catalog but unassigned legal seller fails before quote initialization", async route => {
    const db = new SellerExecutor(); db.assignment = null;
    const base = route === "createAnnualOrder" ? mibanLimitedProducts.find(p => p.brand === "米大娘")! : mibanLimitedProducts[0];
    const p = { ...base, status: "on_sale", skus: base.skus.map(s => ({ ...s, active: true })) };
    const trace: string[] = [];
    const conn = Object.assign(db, { beginTransaction: async () => { trace.push("begin"); }, rollback: async () => { trace.push("rollback"); }, release: async () => { trace.push("release"); } });
    const scope: Record<string, unknown> = { ...d01, TRPCError, resolveSupplierOrderScope, runMibanD03Payment, rootPaymentConnectionFactory, assertRootPaymentSessionInTransaction,
      assertMibanNewTradeSellerInTransaction: sellerFns.assertMibanNewTradeSellerInTransaction,
      getDbTransactionConnection: async () => conn,
      getResolvedMibanLimitedProduct: async () => p, getResolvedMibanLimitedProducts: async () => [p], getMibanLimitedProductSku,
      assertAiWalletOperationEnabled: async () => {}, assertMibanProductShippingForCheckout: () => {}, MIDANIANG_ANNUAL_MONTHS: 12,
      ensureMibanBenefitsInfrastructure: () => { trace.push("DDL forbidden"); throw new Error("must not initialize"); },
      getMibanBenefitQuote: () => { trace.push("quote forbidden"); throw new Error("must not create quote"); },
    };
    const helpers = d01Functions(root.source, ["preflightMibanD01NewTrade", "mibanD01TrustedGroups"], scope);
    const handler = d01Mutation(root.source, "mibanLimitedProductRouter", route, { ...scope, ...helpers });
    const item = { productKey: p.key, skuId: p.skus[0].id, quantity: 1 };
    await expect(handler({ input: { ...item, ...protocol(), items: [item], receiverAddress: "虚构地址不调用外部服务" }, ctx: { user: { id: 1 } } })).rejects.toThrow("法定卖家");
    expect(trace).toEqual(["begin", "rollback", "release"]); expect(db.saved).toEqual([]);
    expect(db.trace.every(sql => sql.startsWith("SELECT"))).toBe(true);
  });
  it.each(["ordinary", "unassigned", "inactive"])("actual shared order INSERT guard rejects %s before row creation", async mode => {
    const db = new SellerExecutor(); let inserts = 0;
    if (mode === "unassigned") db.assignment = null;
    if (mode === "inactive") db.active = 0;
    const fn = d01Functions(root.source, ["createOrder"], { ...d01, TRPCError, resolveSupplierOrderScope,
      getResolvedMibanLimitedProducts: async (tx: unknown) => { expect(tx).toBe(db); return mibanLimitedProducts; },
      assertMibanNewTradeSellerInTransaction: sellerFns.assertMibanNewTradeSellerInTransaction,
      drizzle: () => ({ insert: () => ({ values: () => { inserts++; throw new Error("must not INSERT"); } }) }),
      console: { error: () => {} }, mibanOrders: {},
    }).createOrder;
    await expect(fn({ userId: 1, ingredients: mode === "ordinary" ? [{ riceId: 1, weightJin: 1 }] : ingredients }, db)).rejects.toThrow();
    expect(inserts).toBe(0); expect(db.saved).toEqual([]);
  });
});

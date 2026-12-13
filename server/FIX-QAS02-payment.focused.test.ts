import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import net from "node:net";
import tls from "node:tls";
import { createHash, createHmac } from "node:crypto";
// ENV.cookieSecret is captured by the real wallet module during static imports.
// Initialize only this file's fictional signing environment before those imports;
// beforeEach alone is too late when the caller supplies a different test key.
const signingEnvironment = vi.hoisted(() => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "QAS02_SYNTHETIC_ONLY_20261128_8f20b4fd186548a7";
  return { previous };
});
const io = vi.hoisted(() => ({ connection: null as any }));
// Only storage transport is isolated. Actual root, identity/session, D01/D03,
// benefit/wallet/cart signatures, entry parser and wallet failure proofs run.
vi.mock("./db", async importOriginal => {
  const original = await importOriginal<any>();
  return { ...original, getDb: async () => null,
    getDbConnection: async () => { if (!io.connection) throw new Error("QAS02_NO_STORAGE"); return io.connection; },
    getDbTransactionConnection: async () => { if (!io.connection) throw new Error("QAS02_NO_STORAGE"); return io.connection; } };
});
import { d07RequestSessions } from "./miban-architecture-d07-sessions";
import { assertMibanD01NewTradeProtocol } from "./miban-architecture-d01-new-trade";
import { buildMibanWalletPaymentQuote, verifyMibanPaymentQuoteToken } from "./miban-wallet-payment-quote";
import { getMibanBenefitQuote } from "./miban-benefits";
import { runMibanD03Payment, readMibanD03PaymentResult, d03Canonical, d03PaymentInputHash } from "./miban-architecture-d03-payment";
import { withGlobalWalletTransaction } from "./wallet-funding-guard";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { toProductBasicsSku } from "../shared/miban-product-basics";
import { mibanLimitedCollections } from "../shared/miban-limited-collections";
const KEY = "QAS02_SYNTHETIC_ONLY_20261128_8f20b4fd186548a7";
const UUID = "00000000-0000-4000-8000-000000000111";
const NEXT = "00000000-0000-4000-8000-000000000112";
const ITEM = { productKey: "midaniang-classic-rice-gift", skuId: "classic-500g-6", quantity: 1 };
const ADDRESS = { receiverName: "QA虚构本人", receiverPhone: "13800000000", receiverAddress: "广东省广州市天河区 QA虚构测试路1号", addressConfirmed: true };
let app: any, network: any[];
beforeAll(async () => {
  const reject = () => { throw new Error("QAS02_EXTERNAL_NETWORK_FORBIDDEN"); };
  network = [vi.spyOn(net, "connect").mockImplementation(reject as any), vi.spyOn(net, "createConnection").mockImplementation(reject as any), vi.spyOn(tls, "connect").mockImplementation(reject as any)];
  vi.stubGlobal("fetch", vi.fn(reject));
  app = (await import("./routers")).appRouter;
}, 45000);
beforeEach(() => {
  io.connection = null;
  vi.stubEnv("JWT_SECRET", KEY); vi.stubEnv("AUTH_TRUSTED_ORIGINS", "https://qas02.invalid");
  vi.stubEnv("NETWORK_FAIL_CLOSED", "1"); vi.stubEnv("DATABASE_URL", ""); vi.stubEnv("ORIGINAL_DATABASE_URL", ""); vi.stubEnv("DEV_DATABASE_URL", "");
  vi.stubEnv("DEV_BYPASS_AUTH", "false"); vi.stubEnv("KUAIDI100_SUBSCRIPTION_ENABLED", "false");
});
afterEach(() => { expect(network.flatMap(s => s.mock.calls)).toEqual([]); expect((fetch as any).mock.calls).toEqual([]); vi.unstubAllEnvs(); });
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
afterAll(() => {
  if (signingEnvironment.previous === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = signingEnvironment.previous;
});
function rootWritableFixtureOnly() { vi.stubEnv("NETWORK_FAIL_CLOSED", ""); vi.stubEnv("FAST_PREVIEW", ""); vi.stubEnv("PREVIEW_READONLY", ""); }
function fixture() {
  let state: any = { attempts: {}, requests: {}, links: [], orders: [], payments: [], entries: {}, current: true, revoked: false, debits: 0 };
  const trace: string[] = [];
  const failures = { commit: false, admissionCommit: false, rollback: false, release: false, preflightRollback: false, preflightRelease: false };
  const ctx: any = { user: { id: 1, role: "super_admin", openId: "QA_SYNTHETIC_ONLY" }, realUser: { id: 1, role: "super_admin" }, isViewingAs: false, isGuest: false,
    req: { method: "POST", secure: true, headers: { host: "qas02.invalid", origin: "https://qas02.invalid" }, socket: { remoteAddress: "127.0.0.5" } }, res: { cookie: vi.fn(), clearCookie: vi.fn() } };
  const session: any = { userId: "1", sessionVersion: "9007199254741003", sessionId: "00000000-0000-4000-8000-000000000001", mode: "native", issuedAtMs: Date.now() - 1000, expiresAtMs: Date.now() + 60000 };
  d07RequestSessions.set(ctx.req, session);
  function connection() {
    let snapshot: any = null, business = false;
    return {
      async beginTransaction() { trace.push("BEGIN"); snapshot = structuredClone(state); },
      async commit() { trace.push("COMMIT"); snapshot = null; if ((business && failures.commit) || (!business && failures.admissionCommit)) throw new Error("lost COMMIT ACK"); },
      async rollback() { trace.push("ROLLBACK"); if ((business && failures.rollback) || (!business && failures.preflightRollback)) throw new Error("rollback disconnected"); if (snapshot) state = snapshot; snapshot = null; },
      release() { trace.push("RELEASE"); if (business && failures.release) throw new Error("release disconnected"); if (!business && failures.preflightRelease) return Promise.reject(new Error("release disconnected")); },
      async execute(q: string, p: any[] = []): Promise<any> {
        trace.push(q); const out = (r: any) => [r, []];
        if (q.includes("FROM d07_auth_versions")) return out([{ version: session.sessionVersion }]);
        if (q.includes("FROM d07_auth_devices")) return out([{ session_id: session.sessionId, user_id: "1", version: session.sessionVersion, mode: "native", target_user_id: null, parent_session_id: null, issued_at_ms: session.issuedAtMs, expires_at_ms: session.expiresAtMs, revoked_at_ms: state.revoked ? Date.now() : null }]);
        if (q.includes("FROM users")) return out(state.current ? [{ id: q.includes("CAST(id AS CHAR)") ? "1" : 1, role: "parent", balance: "10000", cny_balance: "10000", isLocked: 0, passwordHash: "QA_ONLY", name: "QA", username: "QA" }] : []);
        if (q.includes("FROM miban_suppliers")) return out([]);
        if (q.startsWith("SELECT * FROM miban_d03_payment_requests")) return out(state.requests[p[0]] ? [state.requests[p[0]]] : []);
        if (q.startsWith("SELECT * FROM miban_d03_payment_attempts")) return out(state.attempts[p[0]] ? [state.attempts[p[0]]] : []);
        if (q.startsWith("SELECT request_id,state,updated_at_ms FROM miban_d03_payment_attempts")) return out(state.attempts[p[0]] ? [state.attempts[p[0]]] : []);
        if (q.startsWith("SELECT a.request_id")) {
          const cutoff = Number(p[2] ?? 0);
          return out(Object.values(state.attempts).filter((a: any) => a.user_id === p[0] && a.request_id !== p[1] && (a.state === "pending" || a.state === "rolled_back" && Number(a.updated_at_ms) >= cutoff) && !state.requests[a.request_id]?.response_json).map((a: any) => ({ request_id: a.request_id })));
        }
        if (q.startsWith("SELECT order_id,order_no")) return out(state.links.filter((l: any) => l.request_id === p[0]));
        if (q.includes("FROM miban_orders")) return out(state.orders.filter((o: any) => p.includes(o.id)));
        if (q.includes("FROM ai_wallet_asset_entries")) return out(state.entries[p[0]] ? [state.entries[p[0]]] : []);
        if (q.includes("FROM miban_order_wallet_payments")) return out(q.includes("WHERE payment_entry_id=?") ? state.payments.filter((v: any) => v.payment_entry_id === p[0] && v.asset_code === p[1]) : state.payments.filter((v: any) => p.includes(v.order_id)));
        if (q.includes("FROM miban_benefit_rules")) return out([]);
        if (q.startsWith("SELECT slug, is_active FROM miban_limited_collection_state ORDER BY slug")) return out(mibanLimitedCollections.map(c => ({ slug: c.slug, is_active: c.defaultActive ? 1 : 0 })));
        if (q.includes("FROM miban_product_basics")) return out(mibanLimitedProducts.filter(v => v.key === ITEM.productKey).map(v => ({ product_key: v.key, version: 1, override_json: JSON.stringify({ skus: v.skus.map(s => ({ ...toProductBasicsSku(s), physicalQuota: { mode: "independent_packaging", allocationKey: "QA_SYNTHETIC_ONLY:" + s.id, sourceReference: "QA_SYNTHETIC_ONLY", sourceConfirmed: true, sourceConfirmation: { actorId: "1", confirmedAtMs: 1 }, platformConfirmation: { actorId: "2", confirmedAtMs: 1, reference: "QA_SYNTHETIC_ONLY" } } })) }) })));
        if (q.includes("FROM miban_limited_sku_state")) return out(mibanLimitedProducts.flatMap(v => v.skus.map(s => ({ product_key: v.key, sku_id: s.id, is_active: 1, stock_qty: 100 }))));
        if (q.startsWith("CREATE TABLE")) return out({ affectedRows: 0 });
        if (q.startsWith("INSERT INTO miban_d03_payment_attempts")) { const [request_id, user_id, kind, input_hash, updated_at_ms] = p; state.attempts[request_id] = { request_id, user_id, kind, input_hash, state: "pending", updated_at_ms }; return out({ affectedRows: 1 }); }
        if (q.startsWith("INSERT INTO miban_d03_payment_requests")) { business = true; const [request_id, user_id, kind, input_hash] = p; state.requests[request_id] = { request_id, user_id, kind, input_hash, response_json: null }; return out({ affectedRows: 1 }); }
        if (q === "QAS02_SYNTHETIC_DEBIT") { business = true; state.debits++; return out({ affectedRows: 1 }); }
        if (q.startsWith("INSERT INTO miban_d03_payment_orders")) { state.links.push({ request_id: p[0], order_id: p[1], order_no: p[2] }); return out({ affectedRows: 1 }); }
        if (q.startsWith("UPDATE miban_d03_payment_requests")) { Object.assign(state.requests[p[2]], { response_hash: p[0], response_json: p[1] }); return out({ affectedRows: 1 }); }
        if (q.includes("SET state='resolved'")) {
          const [now, user_id, current_request_id, cutoff] = p;
          let changed = 0;
          for (const a of Object.values(state.attempts) as any[]) {
            if (a.request_id !== current_request_id && a.user_id === user_id && a.state === "rolled_back" && Number(a.updated_at_ms) < Number(cutoff) && !state.requests[a.request_id]?.response_json) {
              a.state = "resolved"; a.updated_at_ms = now; changed++;
            }
          }
          return out({ affectedRows: changed });
        }
        if (q.startsWith("UPDATE miban_d03_payment_attempts")) { const a = state.attempts[p[1]]; if (!a) return out({ affectedRows: 0 }); a.state = q.includes("SET state='rolled_back'") ? "rolled_back" : "pending"; a.updated_at_ms = p[0]; return out({ affectedRows: 1 }); }
        throw new Error("QAS02_UNHANDLED_SQL:" + q);
      },
    };
  }
  const conn = connection();
  return { ctx, session, state: () => state, trace, failures, conn, connection, factory: async () => connection() };
}
function walletToken(userId = 1, now = Date.now()) {
  return buildMibanWalletPaymentQuote({ userId, key: KEY, now, cny: { total: "10000", available: "10000", frozen: "0" }, usdt: { total: "10000", available: "10000", frozen: "0" }, balances: [], market: { prices: {}, updatedAt: {}, health: {}, usdtCnyRate: "7", usdtCnyFx: { stale: false, observedAt: new Date(now).toISOString() } } }).quoteToken;
}
const methods = ["createOrder", "createAnnualOrder", "createCartOrder"] as const;
function rootInput(method: typeof methods[number]): any {
  return { ...ADDRESS, requestId: UUID, ...ITEM, items: [ITEM], cnyAmount: 228, paymentAssets: [{ assetCode: "CNY", amount: method === "createAnnualOrder" ? "2736" : "228" }], paymentQuoteToken: walletToken(), benefitsQuoteToken: "invalid-benefit", cartAllocationQuoteToken: "invalid-allocation" };
}
function parsedInput(method: typeof methods[number], input: any): any {
  const { items, cartAllocationQuoteToken, productKey, skuId, quantity, ...common } = input;
  return method === "createCartOrder" ? { ...common, items, cartAllocationQuoteToken } : { ...common, productKey, skuId, quantity };
}
function pending(f: ReturnType<typeof fixture>, input: any, kind: "single" | "annual" | "cart") {
  f.state().attempts[input.requestId] = { request_id: input.requestId, user_id: 1, kind, input_hash: d03PaymentInputHash(kind, input), state: "pending" };
}
function seedReceipt(f: ReturnType<typeof fixture>, input: any, kind: "single" | "annual" | "cart", persist = true) {
  const orderId = "9007199254740993", entryId = "18446744073709551615", quotedAt = "2026-11-28T09:00:00Z";
  const reference = { orderId, assetCode: "ETH", amount: "0.000000000000000001", priceCny: "1", priceUsdt: "1", cnyValue: "0.000000000000000001", quotedAt, paymentEntryId: entryId };
  const receipt = { orderId, orderNo: "QA_SYNTHETIC_ONLY", requestId: input.requestId, ownerUserId: "1", walletPayments: [{ assetCode: "ETH", amount: reference.amount, paymentEntryId: entryId }], paymentReferences: [reference] };
  f.state().orders = [{ id: orderId, userId: 1, orderNo: receipt.orderNo }];
  f.state().payments = [{ order_id: orderId, user_id: 1, asset_code: "ETH", amount: reference.amount, price_cny: "1", price_usdt: "1", cny_value: reference.cnyValue, quoted_at: quotedAt, payment_entry_id: entryId }];
  f.state().entries[entryId] = { id: entryId, user_id: 1, asset_code: "ETH", amount: "-0.000000000000000001", event_type: "miban_payment", request_id: `miban_payment_${orderId}_ETH`, created_at: quotedAt };
  if (persist) {
    pending(f, input, kind);
    f.state().links = [{ request_id: input.requestId, order_id: orderId, order_no: receipt.orderNo }];
    f.state().requests[input.requestId] = { request_id: input.requestId, user_id: 1, kind, input_hash: d03PaymentInputHash(kind, input), response_json: JSON.stringify(receipt), response_hash: createHash("sha256").update(d03Canonical(receipt)).digest("hex") };
  }
  return receipt;
}
const writes = (f: ReturnType<typeof fixture>) => f.trace.filter(q => /^(INSERT|UPDATE|DELETE|CREATE|ALTER)/.test(q));
describe("FIX-QAS02 three real mounted checkout roots", () => {
  it.each(methods)("%s missing protocol/benefit rejects without a pending attempt or business writes", async method => {
    rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn; const input = rootInput(method); delete input.benefitsQuoteToken;
    if (method !== "createAnnualOrder") { delete input.paymentAssets; delete input.paymentQuoteToken; }
    await expect(app.createCaller(f.ctx).limitedProduct[method](input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("新交易必须提交") });
    expect(f.state().attempts).toEqual({}); expect(writes(f)).toEqual([]); expect(f.trace).toContain("ROLLBACK"); expect(f.trace.at(-1)).toBe("RELEASE");
    const result = await app.createCaller(f.ctx).limitedProduct.paymentResult({ requestId: UUID });
    expect(result).toMatchObject({ status: "unconfirmed", retryAllowed: false });
    // No pending was manufactured: another invalid number gets the same truthful
    // protocol rejection, not a fabricated unknown-payment lock. No retry is issued.
    await expect(app.createCaller(f.ctx).limitedProduct[method]({ ...input, requestId: NEXT })).rejects.toThrow("新交易必须提交");
    expect(writes(f)).toEqual([]);
  });
  it.each(methods)("%s forged/expired/cross-owner wallet signature rejects before durable attempt", async method => {
    for (const token of ["invalid-wallet", walletToken(2), walletToken(1, Date.now() - 3600000)]) {
      rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn;
      await expect(app.createCaller(f.ctx).limitedProduct[method]({ ...rootInput(method), paymentQuoteToken: token })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
      expect(f.state().attempts).toEqual({}); expect(writes(f)).toEqual([]);
    }
  });
  it.each(methods)("%s real benefit signature rejects without D03 pending", async method => {
    rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn;
    await expect(app.createCaller(f.ctx).limitedProduct[method](rootInput(method))).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("优惠或商品报价") });
    expect(f.state().attempts).toEqual({}); expect(writes(f)).toEqual([]);
  });
  it.each(methods)("%s expired/cross-owner/changed-cart benefit token rejects before pending", async method => {
    for (const mode of ["expired", "owner", "cart"]) {
      rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn;
      const quote = await getMibanBenefitQuote(mode === "owner" ? 2 : 1, [ITEM], method === "createAnnualOrder" ? "annual" : "once");
      let token = quote.quoteToken;
      if (mode !== "owner") {
        // Fictional signing key only: valid HMAC with bad semantic evidence still
        // must fail in the real parser; no signature/identity guard is mocked.
        const payload = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString());
        if (mode === "expired") payload.expiresAt = 1;
        if (mode === "cart") payload.cart[0].quantity = 2;
        const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
        token = encoded + "." + createHmac("sha256", KEY).update("miban-benefits-quote:v1:" + encoded).digest("base64url");
      }
      await expect(app.createCaller(f.ctx).limitedProduct[method]({ ...rootInput(method), benefitsQuoteToken: token })).rejects.toMatchObject({ code: "CONFLICT" });
      expect(f.state().attempts).toEqual({}); expect(writes(f)).toEqual([]);
    }
  });
  it("cart allocation signature uses actual wallet+benefit validation before pending", async () => {
    rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn;
    const benefits = await getMibanBenefitQuote(1, [ITEM]); const input = { ...rootInput("createCartOrder"), benefitsQuoteToken: benefits.quoteToken };
    await expect(app.createCaller(f.ctx).limitedProduct.createCartOrder(input)).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: expect.stringContaining("子单报价") });
    expect(f.state().attempts).toEqual({}); expect(writes(f)).toEqual([]); expect(f.trace.some(q => q.includes("FROM miban_benefit_rules"))).toBe(true);
  });
  it.each(methods)("%s original expired receipt replays BEFORE new signature gates, preserving exact input hash", async method => {
    rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn;
    const input = { ...rootInput(method), paymentQuoteToken: walletToken(1, Date.now() - 3600000) };
    const kind = method === "createOrder" ? "single" : method === "createAnnualOrder" ? "annual" : "cart";
    const receipt = seedReceipt(f, parsedInput(method, input), kind);
    expect(await app.createCaller(f.ctx).limitedProduct[method](input)).toEqual(receipt); expect(writes(f)).toEqual([]);
    await expect(app.createCaller(f.ctx).limitedProduct[method]({ ...input, receiverAddress: ADDRESS.receiverAddress + "变更" })).rejects.toMatchObject({ code: "CONFLICT" });
    f.state().revoked = true;
    await expect(app.createCaller(f.ctx).limitedProduct[method](input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(writes(f)).toEqual([]);
  });
  it.each(methods)("%s existing pending remains unknown even if its signature is missing; same and other UUID cannot run", async method => {
    rootWritableFixtureOnly(); const f = fixture(); io.connection = f.conn; const input = rootInput(method); delete input.benefitsQuoteToken;
    const kind = method === "createOrder" ? "single" : method === "createAnnualOrder" ? "annual" : "cart";
    pending(f, parsedInput(method, input), kind);
    for (const requestId of [UUID, NEXT]) await expect(app.createCaller(f.ctx).limitedProduct[method]({ ...input, requestId })).rejects.toThrow("尚未确认");
    expect(Object.keys(f.state().attempts)).toEqual([UUID]); expect(f.state().attempts[UUID].state).toBe("pending"); expect(writes(f)).toEqual([]);
  });
  it.each(["unauthenticated", "support", "revoked", "current-removed", "readonly"])("%s still denies before quote/pending writes", async mode => {
    const f = fixture(); io.connection = f.conn; rootWritableFixtureOnly();
    if (mode === "unauthenticated") f.ctx.user = null;
    if (mode === "support") { f.ctx.isViewingAs = true; f.ctx.supportSession = true; }
    if (mode === "revoked") f.state().revoked = true;
    if (mode === "current-removed") f.state().current = false;
    if (mode === "readonly") vi.stubEnv("NETWORK_FAIL_CLOSED", "1");
    await expect(app.createCaller(f.ctx).limitedProduct.createOrder(rootInput("createOrder"))).rejects.toThrow();
    expect(writes(f)).toEqual([]); expect(f.state().attempts).toEqual({});
  });
});
const owner = { user: { id: 1 } };
function unitInput() { return { requestId: UUID, ...ITEM, paymentAssets: [{ assetCode: "CNY", amount: "228" }], paymentQuoteToken: walletToken(), benefitsQuoteToken: "QA_SYNTHETIC_ONLY" }; }
function admission(input: any) { return () => { assertMibanD01NewTradeProtocol(input); verifyMibanPaymentQuoteToken(input.paymentQuoteToken, 1); }; }
async function business(f: ReturnType<typeof fixture>, input: any, failBeforeCommit = false) {
  seedReceipt(f, input, "single", false);
  return runMibanD03Payment(owner, input, "single", session => {
    return session.runBusiness(() => {
      io.connection = f.connection();
      return withGlobalWalletTransaction(1, async db => {
      const prior = await session.begin(db); if (prior) return prior;
      await db.execute("QAS02_SYNTHETIC_DEBIT");
      if (failBeforeCommit) throw new Error("QAS02_BEFORE_COMMIT");
      return session.finish(db, { orderId: "9007199254740993", orderNo: "QA_SYNTHETIC_ONLY", walletPayments: [{ assetCode: "ETH", amount: "0.000000000000000001" }] });
      });
    });
  }, f.factory, admission(input), true);
}
describe("FIX-QAS02 admission/unknown separation using the real wallet transaction", () => {
  it("signature becoming expired during preparation denies before durable/business admission", async () => {
    const f = fixture(), input = unitInput(), work = vi.fn();
    await expect(runMibanD03Payment(owner, input, "single", async session => {
      verifyMibanPaymentQuoteToken(input.paymentQuoteToken, 1, KEY, Date.now() + 3600000);
      return session.runBusiness(work);
    }, f.factory, admission(input), true)).rejects.toThrow("已过期");
    expect(work).not.toHaveBeenCalled(); expect(writes(f)).toEqual([]); expect(f.state().attempts).toEqual({});
  });
  it("admission COMMIT ACK loss is unknown and blocks replacement without invoking business", async () => {
    const f = fixture(), input = unitInput(), work = vi.fn(); f.failures.admissionCommit = true;
    await expect(runMibanD03Payment(owner, input, "single", session => session.runBusiness(work), f.factory, admission(input), true)).rejects.toThrow("尚未确认");
    expect(work).not.toHaveBeenCalled(); expect(f.state().attempts[UUID].state).toBe("pending");
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "unconfirmed", retryAllowed: false });
    await expect(runMibanD03Payment(owner, { ...input, requestId: NEXT }, "single", work, f.factory, admission(input), true)).rejects.toThrow("尚未确认");
    expect(work).not.toHaveBeenCalled(); expect(Object.keys(f.state().attempts)).toEqual([UUID]);
  });
  it("admission denies accidental writes and has no pending or business invocation", async () => {
    const f = fixture(), work = vi.fn();
    await expect(runMibanD03Payment(owner, unitInput(), "single", work, f.factory, db => db.execute("INSERT INTO QAS02_FORBIDDEN").then(() => {}))).rejects.toThrow("只允许只读");
    expect(work).not.toHaveBeenCalled(); expect(writes(f)).toEqual([]);
  });
  it.each(["preflightRollback", "preflightRelease"] as const)("%s failure prevents any durable admission or business", async mode => {
    const f = fixture(); f.failures[mode] = true; const work = vi.fn(), input = unitInput();
    await expect(runMibanD03Payment(owner, input, "single", work, f.factory, admission(input))).rejects.toThrow("disconnected");
    expect(work).not.toHaveBeenCalled(); expect(writes(f)).toEqual([]);
  });
  it("COMMIT ACK loss stays unknown, only original receipt recovers and never re-debits", async () => {
    const f = fixture(), input = unitInput(); f.failures.commit = true;
    await expect(business(f, input)).rejects.toThrow("尚未确认"); expect(f.state().attempts[UUID].state).toBe("pending"); expect(f.state().debits).toBe(1);
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "confirmed" });
    const work = vi.fn(), guard = vi.fn(); expect(await runMibanD03Payment(owner, input, "single", work, f.factory, guard)).toMatchObject({ requestId: UUID });
    expect(work).not.toHaveBeenCalled(); expect(guard).not.toHaveBeenCalled(); expect(f.state().debits).toBe(1);
  });
  it("no business proof after durable pending remains unknown (not classified by error code/message)", async () => {
    const f = fixture(), input = unitInput();
    await expect(runMibanD03Payment(owner, input, "single", () => { assertMibanD01NewTradeProtocol({}); return Promise.resolve(); }, f.factory, admission(input))).rejects.toThrow("尚未确认");
    expect(f.state().attempts[UUID].state).toBe("pending");
    const work = vi.fn(); await expect(runMibanD03Payment(owner, { ...input, requestId: NEXT }, "single", work, f.factory, admission(input))).rejects.toThrow("尚未确认");
    expect(work).not.toHaveBeenCalled(); expect(Object.keys(f.state().attempts)).toEqual([UUID]);
  });
  it("unconfirmed business release after acknowledged COMMIT retains pending without retry proof", async () => {
    const f = fixture(), input = unitInput(); f.failures.release = true;
    await expect(business(f, input)).rejects.toThrow("尚未确认");
    expect(f.state().attempts[UUID].state).toBe("pending"); expect(f.state().debits).toBe(1);
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "confirmed" });
  });
  it("rollback uncertainty without a receipt stays pending and denies original or replacement UUID", async () => {
    const f = fixture(), input = unitInput(); f.failures.rollback = true;
    await expect(business(f, input, true)).rejects.toThrow("尚未确认");
    // Simulate restarting after the unconfirmed transaction no longer exposes its request row.
    f.state().requests = {}; f.failures.rollback = false;
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "unconfirmed", retryAllowed: false });
    const work = vi.fn();
    for (const requestId of [UUID, NEXT]) await expect(runMibanD03Payment(owner, { ...input, requestId }, "single", work, f.factory, admission(input))).rejects.toThrow("尚未确认");
    expect(work).not.toHaveBeenCalled(); expect(f.state().attempts[UUID].state).toBe("pending");
  });
  it("real confirmed rollback preserves same UUID+original parameters retry proof; changed or replacement requests deny", async () => {
    const f = fixture(), input = unitInput(); let error: any;
    try { await business(f, input, true); } catch (e) { error = e; }
    expect(error.message).toMatch(/^D03_ROLLED_BACK:/); expect(f.state().debits).toBe(0); expect(f.state().attempts[UUID].state).toBe("rolled_back");
    const d03RetryToken = error.message.slice("D03_ROLLED_BACK:".length), work = vi.fn();
    await expect(runMibanD03Payment(owner, { ...input, quantity: 2, d03RetryToken }, "single", work, f.factory, admission(input))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(runMibanD03Payment(owner, { ...input, requestId: NEXT, d03RetryToken }, "single", work, f.factory, admission(input))).rejects.toThrow("尚未确认");
    expect(work).not.toHaveBeenCalled(); expect(await business(f, { ...input, d03RetryToken })).toMatchObject({ requestId: UUID }); expect(f.state().debits).toBe(1);
  });
});

describe("FIX-QAS02 import-time signing fixture", () => {
  it("initializes the real wallet key before imports without bypassing HMAC, owner or expiry validation", async () => {
    const { ENV } = await import("./_core/env");
    expect(ENV.cookieSecret).toBe(KEY);
    expect(process.env.JWT_SECRET).toBe(KEY);
    expect(() => verifyMibanPaymentQuoteToken(walletToken(), 1)).not.toThrow();
    expect(() => verifyMibanPaymentQuoteToken(walletToken(), 1, "QAS02_OTHER_SYNTHETIC_ONLY_WRONG_KEY")).toThrow("验签失败");
    expect(() => verifyMibanPaymentQuoteToken(walletToken(2), 1)).toThrow("不属于当前用户");
    expect(() => verifyMibanPaymentQuoteToken(walletToken(1, Date.now() - 3600000), 1)).toThrow("已过期");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
const harness = vi.hoisted(() => ({ db: null as any }));
// SQL-only isolation: all identity/transaction/money safety guards remain the real implementation.
vi.mock("./db", () => ({ getDbTransactionConnection: async () => harness.db, getDbConnection: async () => harness.db }));
import { withGlobalWalletTransaction, rememberMibanTransactionFailureProof } from "./wallet-funding-guard";
import { runMibanD03Payment, readMibanD03PaymentResult, d03PaymentInputHash, d03FailureDisposition, D03_ROLLED_BACK_RELEASE_MS } from "./miban-architecture-d03-payment";
import { createD03ClientStore } from "../client/src/pages/miban/miban-architecture-d03-client";
import { d03Unconfirmed } from "../shared/miban-architecture-d03-command";
const UUID = "8b4e7d73-0c13-4cbd-8cfe-12f43af33111";
const owner = { user: { id: 7 } };
const payload = () => ({ requestId: UUID, productKey: "real-product", skuId: "sku", quantity: 1, paymentQuoteToken: "original-signed-quote", paymentAssets: [{ assetCode: "USDT", amount: "0.000000000000000001" }] });
function sqlFixture() {
  let state: any = { requests: {}, attempts: {}, links: [], orders: [{ id: "9007199254740993", userId: 7, orderNo: "MB1" }, { id: "9007199254740994", userId: 7, orderNo: "MB2" }], entryNote: "[扣款] 米伴订单原币扣款 #9007199254740993", entryAmount: "-0.000000000000000002", payments: ["9007199254740993", "9007199254740994"].map(order_id => ({ order_id, user_id: 7, asset_code: "USDT", amount: "0.000000000000000001", price_cny: "7", price_usdt: "1", cny_value: "0.000000000000000007", quoted_at: "2026-11-28T00:00:00Z", payment_entry_id: "18446744073709551615" })), debits: 0, current: true };
  const calls: Array<{ sql: string; values: any[]; transaction: boolean }> = [];
  const failures = { businessCommit: false, businessRollback: false, release: false, preflightRollback: false, duplicateAdmission: false };
  let inTransaction = false, snapshot: any;
  function connection() {
    let business = false;
    return {
      async beginTransaction() { if (inTransaction) throw new Error("nested physical transaction"); inTransaction = true; snapshot = structuredClone(state); },
      async commit() { inTransaction = false; snapshot = null; if (business && failures.businessCommit) throw new Error("lost COMMIT response"); },
      async rollback() {
        if ((!business && failures.preflightRollback) || (business && failures.businessRollback)) throw new Error("rollback disconnected");
        if (snapshot) state = structuredClone(snapshot); inTransaction = false; snapshot = null;
      },
      release() { if (failures.release && business) throw new Error("release disconnected"); },
      async execute(sql: string, values: any[] = []): Promise<any> {
        calls.push({ sql, values, transaction: inTransaction });
        const rows = (r: any) => [r, []];
        if (sql.startsWith("CREATE TABLE")) { if (inTransaction) throw new Error("DDL inside transaction"); return rows({}); }
        if (sql.includes("FROM users")) return rows(state.current ? [{ id: 7, role: "user", balance: "1", cny_balance: "0" }] : []);
        if (sql.startsWith("SELECT a.request_id FROM miban_d03_payment_attempts")) {
          const cutoff = Number(values[2] ?? 0);
          return rows(Object.entries(state.attempts).filter(([k, v]: any) => k !== values[1] && v.user_id === values[0] && (v.state === "pending" || v.state === "rolled_back" && Number(v.updated_at_ms) >= cutoff) && !state.requests[k]?.response_json).map(([k]) => ({ request_id: k })));
        }
        if (sql.startsWith("SELECT * FROM miban_d03_payment_requests")) return rows(state.requests[values[0]] ? [state.requests[values[0]]] : []);
        if (sql.startsWith("SELECT * FROM miban_d03_payment_attempts")) return rows(state.attempts[values[0]] ? [state.attempts[values[0]]] : []);
        if (sql.startsWith("SELECT request_id,state,updated_at_ms FROM miban_d03_payment_attempts")) return rows(state.attempts[values[0]] ? [state.attempts[values[0]]] : []);
        if (sql.startsWith("SELECT order_id,order_no FROM miban_d03_payment_orders")) return rows(state.links.filter((l: any) => l.request_id === values[0]));
        if (sql.includes("FROM af_manual_balances")) return rows([{ id: values[0], user_id: 7, amount: state.entryAmount, note: state.entryNote, created_at: "2026-11-28T00:00:00Z" }]);
        if (sql.includes("WHERE payment_entry_id=?")) return rows(state.payments.filter((p: any) => p.payment_entry_id === values[0] && p.asset_code === values[1]));
        if (sql.includes("FROM miban_order_wallet_payments")) return rows(state.payments.filter((p: any) => values.includes(p.order_id)));
        if (sql.includes("FROM miban_orders")) return rows(state.orders.filter((o: any) => values.includes(o.id)));
        if (sql.startsWith("INSERT INTO miban_d03_payment_attempts")) {
          if (failures.duplicateAdmission || state.attempts[values[0]]) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
          const [request_id, user_id, kind, input_hash, updated_at_ms] = values;
          state.attempts[request_id] = { request_id, user_id, kind, input_hash, state: "pending", updated_at_ms }; return rows({ affectedRows: 1 });
        }
        if (sql.includes("SET state='resolved'")) {
          const [now, user_id, current_request_id, cutoff] = values;
          let changed = 0;
          for (const [rid, a] of Object.entries(state.attempts) as Array<[string, any]>) {
            if (rid !== current_request_id && a.user_id === user_id && a.state === "rolled_back" && Number(a.updated_at_ms) < Number(cutoff) && !state.requests[rid]?.response_json) {
              a.state = "resolved"; a.updated_at_ms = now; changed++;
            }
          }
          return rows({ affectedRows: changed });
        }
        if (sql.startsWith("UPDATE miban_d03_payment_attempts")) {
          const r = state.attempts[values[1]];
          if (!r) return rows({ affectedRows: 0 });
          r.state = sql.includes("SET state='rolled_back'") ? "rolled_back" : "pending"; return rows({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_d03_payment_requests")) {
          business = true;
          const [request_id, user_id, kind, input_hash, created_at_ms] = values;
          if (state.requests[request_id]) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
          state.requests[request_id] = { request_id, user_id, kind, input_hash, created_at_ms, response_json: null }; return rows({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_d03_payment_orders")) {
          const [request_id, order_id, order_no] = values; state.links.push({ request_id, order_id, order_no }); return rows({ affectedRows: 1 });
        }
        if (sql.startsWith("UPDATE miban_d03_payment_requests")) {
          const [response_hash, response_json, request_id, user_id, input_hash] = values;
          const r = state.requests[request_id];
          if (!r || r.user_id !== user_id || r.input_hash !== input_hash || r.response_json !== null) return rows({ affectedRows: 0 });
          Object.assign(r, { response_hash, response_json }); return rows({ affectedRows: 1 });
        }
        if (sql === "D03_FIXTURE_DEBIT") { business = true; state.debits++; return rows({ affectedRows: 1 }); }
        throw new Error("unexpected SQL: " + sql);
      },
    };
  }
  return { state: () => state, calls, failures, factory: async () => connection(), newConnection: connection };
}
function receipt() { return { orderId: "9007199254740993", orderNo: "MB1", orders: [{ orderId: "9007199254740993", orderNo: "MB1" }, { orderId: "9007199254740994", orderNo: "MB2" }], walletPayments: [{ assetCode: "USDT", amount: "0.000000000000000002", paymentEntryId: "18446744073709551615" }] }; }
async function submit(f: ReturnType<typeof sqlFixture>, input = payload(), failBeforeCommit = false) {
  return runMibanD03Payment(owner, input, "cart", session => {
    harness.db = f.newConnection();
    return withGlobalWalletTransaction(7, async db => {
      const prior = await session.begin(db); if (prior) return prior;
      await db.execute("D03_FIXTURE_DEBIT", []);
      if (failBeforeCommit) throw new Error("before COMMIT");
      return session.finish(db, receipt());
    });
  }, f.factory);
}
beforeEach(() => { process.env.JWT_SECRET = "d03-test-signing-key-not-production"; });
describe("D03 atomic request receipt and honest outcome recovery", () => {
  it("stores child links/full native receipt in the exact debit executor, keeping string IDs", async () => {
    const f = sqlFixture(); const result = await submit(f);
    expect(result.requestId).toBe(UUID); expect(result.orders).toHaveLength(2);
    expect(result.orderId).toBe("9007199254740993"); expect(result.walletPayments[0].paymentEntryId).toBe("18446744073709551615");
    expect(result.paymentReferences[0].amount).toBe("0.000000000000000001");
    expect(result.walletPayments[0].amount).toBe("0.000000000000000002");
    expect(f.state().debits).toBe(1); expect(f.state().links).toHaveLength(2);
    expect(f.calls.filter(c => c.sql.startsWith("CREATE TABLE")).every(c => !c.transaction)).toBe(true);
    expect(f.calls.filter(c => c.sql.startsWith("INSERT INTO miban_d03_payment_orders") || c.sql.startsWith("UPDATE miban_d03_payment_requests")).every(c => c.transaction)).toBe(true);
  });
  it.each(["single", "cart", "annual"] as const)("%s request type persists/query-recovers without another quote or debit", async kind => {
    const f = sqlFixture(); const input = payload();
    const result = await runMibanD03Payment(owner, input, kind, session => {
      harness.db = f.newConnection(); return withGlobalWalletTransaction(7, async db => {
        const prior = await session.begin(db); if (prior) return prior;
        await db.execute("D03_FIXTURE_DEBIT", []); return session.finish(db, receipt());
      });
    }, f.factory);
    const query = await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory);
    expect(query).toMatchObject({ status: "confirmed", kind, receipt: result }); expect(f.state().debits).toBe(1);
  });
  it("lost success response recovers ALL suborders read-only; replay does not reprice or debit", async () => {
    const f = sqlFixture(); const result = await submit(f); const before = f.calls.length;
    const restored = await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory);
    expect(restored.status).toBe("confirmed"); if (restored.status === "confirmed") expect(restored.receipt).toEqual(result);
    expect(f.calls.slice(before).every(c => c.sql.startsWith("SELECT"))).toBe(true);
    const forbiddenOperation = vi.fn(() => { throw new Error("must not quote again"); });
    expect(await runMibanD03Payment(owner, payload(), "cart", forbiddenOperation, f.factory)).toEqual(result);
    expect(forbiddenOperation).not.toHaveBeenCalled(); expect(f.state().debits).toBe(1);
  });
  it("real wallet guard proves pre-COMMIT rollback/release, only same UUID+parameters may retry", async () => {
    const f = sqlFixture(); let error: any;
    try { await submit(f, payload(), true); } catch (e) { error = e; }
    expect(error.message).toMatch(/^D03_ROLLED_BACK:/); expect(f.state().debits).toBe(0); expect(f.state().links).toHaveLength(0);
    expect(f.state().attempts[UUID].state).toBe("rolled_back");
    const d03RetryToken = error.message.slice("D03_ROLLED_BACK:".length);
    await expect(runMibanD03Payment(owner, { ...payload(), quantity: 2, d03RetryToken }, "cart", vi.fn(), f.factory)).rejects.toThrow("原参数");
    const success = await submit(f, { ...payload(), d03RetryToken } as any);
    expect(success.requestId).toBe(UUID); expect(f.state().debits).toBe(1);
  });
  it("commit persisted but response lost is unconfirmed even if rollback afterwards succeeds", async () => {
    const f = sqlFixture(); f.failures.businessCommit = true;
    await expect(submit(f)).rejects.toThrow("尚未确认");
    expect(f.state().debits).toBe(1);
    const result = await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory);
    expect(result.status).toBe("confirmed");
    f.failures.businessCommit = false; await submit(f); expect(f.state().debits).toBe(1);
  });
  it("failed rollback yields no retry proof and never considers missing request record definite failure", async () => {
    const f = sqlFixture(); f.failures.businessRollback = true;
    await expect(submit(f, payload(), true)).rejects.toThrow("尚未确认");
    expect(f.state().attempts[UUID].state).toBe("pending");
  });
  it("restarted pending attempt without receipt blocks a second invocation rather than opening a new UUID", async () => {
    const f = sqlFixture(); f.state().attempts[UUID] = { user_id: 7, kind: "cart", input_hash: d03PaymentInputHash("cart", payload()), state: "pending" };
    const operation = vi.fn(); await expect(runMibanD03Payment(owner, payload(), "cart", operation, f.factory)).rejects.toThrow("尚未确认");
    expect(operation).not.toHaveBeenCalled(); const r = await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory);
    expect(r).toMatchObject({ status: "unconfirmed", retryAllowed: false }); expect(f.state().debits).toBe(0);
  });
  it("backend rejects a new UUID while this owner's original payment remains pending", async () => {
    const f = sqlFixture(); f.state().attempts[UUID] = { user_id: 7, kind: "cart", input_hash: d03PaymentInputHash("cart", payload()), state: "pending" };
    const operation = vi.fn();
    await expect(runMibanD03Payment(owner, { ...payload(), requestId: "1b4e7d73-0c13-4cbd-8cfe-12f43af33111" }, "cart", operation, f.factory)).rejects.toThrow("尚未确认");
    expect(operation).not.toHaveBeenCalled(); expect(Object.keys(f.state().attempts)).toEqual([UUID]);
  });
  it("unique admission competition cannot trigger another operation or automatic UUID replacement", async () => {
    const f = sqlFixture(); f.failures.duplicateAdmission = true; const operation = vi.fn();
    await expect(runMibanD03Payment(owner, payload(), "cart", operation, f.factory)).rejects.toThrow("尚未确认");
    expect(operation).not.toHaveBeenCalled(); expect(f.state().debits).toBe(0);
  });
  it("changed quantity, address, native coin or fresh signed quote cannot replay an original completed request", async () => {
    const f = sqlFixture(); await submit(f);
    for (const change of [{ quantity: 2 }, { receiverAddress: "new" }, { paymentQuoteToken: "new-signed-quote" }, { paymentAssets: [{ assetCode: "USDT", amount: "2" }] }]) {
      await expect(runMibanD03Payment(owner, { ...payload(), ...change }, "cart", vi.fn(), f.factory)).rejects.toThrow("其他付款参数");
    }
    expect(f.state().debits).toBe(1);
  });
  it("identity代入 is rejected BEFORE any connection or DDL", async () => {
    const f = sqlFixture(); const factory = vi.fn(f.factory);
    await expect(runMibanD03Payment({ ...owner, realUser: { id: 9 } }, payload(), "cart", vi.fn(), factory)).rejects.toThrow("身份代入");
    await expect(readMibanD03PaymentResult({ ...owner, isViewingAs: true }, { requestId: UUID }, factory)).rejects.toThrow("身份代入");
    expect(factory).not.toHaveBeenCalled();
  });
  it("replay and query re-read current identity and order ownership, not stale ctx", async () => {
    const f = sqlFixture(); await submit(f); f.state().orders[1].userId = 99;
    await expect(submit(f)).rejects.toThrow("归属已变动"); await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("归属已变动");
    f.state().orders[1].userId = 7; f.state().current = false;
    await expect(submit(f)).rejects.toThrow("本人账户权限"); expect(f.state().debits).toBe(1);
  });
  it("tampered receipt digest or missing atomic child association fails closed", async () => {
    const f = sqlFixture(); await submit(f); const r = f.state().requests[UUID]; const before = r.response_json;
    r.response_json = JSON.stringify({ ...JSON.parse(before), orderNo: "FORGED" });
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("摘要异常");
    f.state().requests[UUID].response_json = before; f.state().links.pop();
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("子单关联");
  });
  it("actual payment entry reference tampering cannot be mistaken for a confirmed original receipt", async () => {
    const f = sqlFixture(); await submit(f); f.state().payments[0].payment_entry_id = "18446744073709551614";
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("entry引用已变动");
    expect(f.state().debits).toBe(1);
  });
  it("complete funding anchor and actual per-coin debit magnitude are reverified on recovery", async () => {
    const f = sqlFixture(); await submit(f); f.state().entryNote = "自由备注订单 #9007199254740993";
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("完整资金锚点");
    f.state().entryNote = "[扣款] 米伴订单原币扣款 #9007199254740993"; f.state().entryAmount = "-1";
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("原币不守恒");
  });
  it("no-record read creates no tables and returns unconfirmed, never false failure", async () => {
    const f = sqlFixture(); const r = await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory);
    expect(r).toMatchObject({ status: "unconfirmed", retryAllowed: false, canDismiss: true }); expect(f.calls.every(c => c.sql.startsWith("SELECT"))).toBe(true);
  });
  it("only a missing admission record is dismissible; a pending attempt stays locked", async () => {
    const f = sqlFixture();
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "unconfirmed", canDismiss: true });
    f.state().attempts[UUID] = { request_id: UUID, user_id: 7, kind: "cart", input_hash: "pending", state: "pending", updated_at_ms: 1 };
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "unconfirmed", canDismiss: false });
  });
  it("preflight rollback failure prevents any DDL or operation", async () => {
    const f = sqlFixture(); f.failures.preflightRollback = true; const operation = vi.fn();
    await expect(runMibanD03Payment(owner, payload(), "cart", operation, f.factory)).rejects.toThrow("rollback disconnected");
    expect(f.calls.some(c => c.sql.startsWith("CREATE TABLE"))).toBe(false); expect(operation).not.toHaveBeenCalled();
  });
  it("confirmed rollback alone is insufficient after COMMIT was attempted, or release failed", () => {
    for (const proof of [{ commitAttempted: true, rollbackConfirmed: true, releaseConfirmed: true }, { commitAttempted: false, rollbackConfirmed: true, releaseConfirmed: false }, { commitAttempted: false, rollbackConfirmed: false, releaseConfirmed: true }]) {
      const e = new Error("test"); rememberMibanTransactionFailureProof(e, proof); expect(d03FailureDisposition(e)).toBe("unconfirmed");
    }
    expect(d03FailureDisposition(new Error("no proof"))).toBe("unconfirmed");
  });
  it("stale rolled-back attempt without receipt is released so a new UUID can pay", async () => {
    const f = sqlFixture(); const oldId = "1b4e7d73-0c13-4cbd-8cfe-12f43af33111";
    f.state().attempts[oldId] = { request_id: oldId, user_id: 7, kind: "single", input_hash: "old", state: "rolled_back", updated_at_ms: Date.now() - D03_ROLLED_BACK_RELEASE_MS - 1 };
    const operation = vi.fn(async () => ({ ok: true }));
    await runMibanD03Payment(owner, { ...payload(), requestId: "2b4e7d73-0c13-4cbd-8cfe-12f43af33111" }, "single", operation, f.factory);
    expect(operation).toHaveBeenCalledTimes(1);
    expect(f.state().attempts[oldId].state).toBe("resolved");
  });
  it("recent rolled-back attempt still reserves the original retry window", async () => {
    const f = sqlFixture(); const oldId = "1b4e7d73-0c13-4cbd-8cfe-12f43af33111";
    f.state().attempts[oldId] = { request_id: oldId, user_id: 7, kind: "single", input_hash: "old", state: "rolled_back", updated_at_ms: Date.now() };
    const operation = vi.fn();
    await expect(runMibanD03Payment(owner, { ...payload(), requestId: "2b4e7d73-0c13-4cbd-8cfe-12f43af33111" }, "single", operation, f.factory)).rejects.toThrow("尚未确认");
    expect(operation).not.toHaveBeenCalled(); expect(f.state().attempts[oldId].state).toBe("rolled_back");
  });
  it("only stale rolled-back attempts are dismissible; recent retry windows remain locked", async () => {
    const f = sqlFixture(); const oldId = "1b4e7d73-0c13-4cbd-8cfe-12f43af33111";
    f.state().attempts[oldId] = { request_id: oldId, user_id: 7, kind: "single", input_hash: "old", state: "rolled_back", updated_at_ms: Date.now() - D03_ROLLED_BACK_RELEASE_MS - 1 };
    expect(await readMibanD03PaymentResult(owner, { requestId: oldId }, f.factory)).toMatchObject({ status: "unconfirmed", canDismiss: true });
    f.state().attempts[oldId].updated_at_ms = Date.now();
    expect(await readMibanD03PaymentResult(owner, { requestId: oldId }, f.factory)).toMatchObject({ status: "unconfirmed", canDismiss: false });
  });
});
describe("D03 stable client request across quotes, lost response and reload", () => {
  function fixture(ownerId = "7") { const values = new Map<string, string>(); const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); }, removeItem: (k: string) => { values.delete(k); } }; const uuid = vi.fn(() => UUID); return { values, storage, uuid, store: createD03ClientStore(storage, ownerId, uuid) }; }
  it("reserve before any quote hook binds the eventual full input to the very same request ID", () => {
    const f = fixture(); const beforeQuote = f.store.reserve("single");
    expect(beforeQuote.requestId).toBe(UUID);
    const bound = f.store.draft("annual", { quantity: 12, address: "real-address" });
    expect(bound.requestId).toBe(beforeQuote.requestId); expect(bound.kind).toBe("annual"); expect(f.uuid).toHaveBeenCalledTimes(1);
  });
  it("UUID exists before first quote refresh and repeated unchanged draft never changes it", () => {
    const f = fixture(); const a = f.store.draft("cart", { items: ["A"] }); const quote = vi.fn(); quote();
    expect(a.requestId).toBe(UUID); expect(f.store.draft("cart", { items: ["A"] }).requestId).toBe(UUID); expect(f.uuid).toHaveBeenCalledTimes(1);
  });
  it("unsubmitted input changes may create a fresh draft; submitted input changes cannot", () => {
    const f = fixture(); f.store.draft("cart", { qty: 1 }); f.store.draft("cart", { qty: 2 }); expect(f.uuid).toHaveBeenCalledTimes(2);
    f.store.submit(UUID, payload()); f.store.failed("response lost"); expect(() => f.store.draft("annual", { qty: 12 })).toThrow("不能改变输入"); expect(f.uuid).toHaveBeenCalledTimes(2);
  });
  it("reload restores submitted request and missing result cannot authorize retry", () => {
    const f = fixture(); f.store.draft("cart", { qty: 1 }); f.store.submit(UUID, payload());
    const reload = createD03ClientStore(f.storage, "7", f.uuid);
    expect(reload.read()?.phase).toBe("submitted"); reload.restore({ requestId: UUID, status: "unconfirmed" }); expect(() => reload.retry()).toThrow("确定回滚");
    expect(() => reload.draft("single", {})).toThrow("尚待恢复"); expect(f.uuid).toHaveBeenCalledTimes(1);
  });
  it("complete recovered receipt includes original UUID; confirmation permits an explicit subsequent purchase", () => {
    const f = fixture(); f.store.draft("cart", {}); f.store.submit(UUID, payload()); const original = { ...receipt(), requestId: UUID };
    expect(f.store.restore({ requestId: UUID, status: "confirmed", receipt: original }).receipt).toEqual(original);
    f.store.draft("single", { qty: 1 }); expect(f.uuid).toHaveBeenCalledTimes(2);
  });
  it("client retains exact original quote/input for rollback-proven retry, not freshly prepared amounts", () => {
    const f = fixture(); f.store.draft("cart", {}); f.store.submit(UUID, payload()); f.store.failed("D03_ROLLED_BACK:" + "payload." + "a".repeat(64));
    f.store.restore({ requestId: UUID, status: "unconfirmed" });
    const retry = f.store.retry(); expect(retry.paymentQuoteToken).toBe("original-signed-quote"); expect(retry.requestId).toBe(UUID); expect(retry.paymentAssets).toEqual(payload().paymentAssets);
    expect(() => f.store.retry()).toThrow("确定回滚");
  });
  it("accounts are isolated; corrupt persistent state fails closed rather than silently creating UUID", () => {
    const f = fixture(); f.store.draft("cart", {}); f.store.submit(UUID, payload());
    expect(createD03ClientStore(f.storage, "8", f.uuid).read()).toBeNull(); f.values.set("miban-d03-payment:7", "{}"); expect(() => f.store.draft("cart", {})).toThrow("记录损坏");
  });
  it("all existing business UUID query contracts explicitly return unknown and no retry on absence", () => {
    expect(d03Unconfirmed(UUID)).toMatchObject({ requestId: UUID, status: "unconfirmed", retryAllowed: false });
  });
});

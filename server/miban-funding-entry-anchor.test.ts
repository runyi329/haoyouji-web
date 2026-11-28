import { describe, expect, it } from "vitest";
import { parseMibanFundingEntryAnchor } from "../shared/miban-funding-entry-anchor";
import { captureMibanOrderFinancialEvidenceInTransaction, readMibanOrderFinancialEvidenceInTransaction } from "./miban-order-financial-evidence";
import { creditMibanAftersaleNativeAssetInTransaction, refundMibanOrderWalletPayment, verifyMibanOrderRefundEntriesInTransaction } from "./miban-wallet-payment-service";

const executionId = "00000000-0000-4000-8000-000000000001";
const otherExecutionId = "00000000-0000-4000-8000-000000000002";
const maxId = "18446744073709551615";
const prefix = (asset: string, refund = false) => asset === "CNY" ? "[CNY]" : refund ? "[退款] " : "[扣款] ";
const paymentNote = (asset: string, id = "100") => `${prefix(asset)}米伴订单原币扣款 #${id}`;
const refundNote = (asset: string, id = "100") => `${prefix(asset, true)}米伴订单原币退款 #${id}`;
const partialNote = (asset: string, id = "100", execution = executionId) => `${prefix(asset, true)}米伴订单部分原币退款 #${id} execution:${execution}`;

describe("strict native funding entry anchor", () => {
  it.each(["CNY", "USDT"])("accepts only actual %s payment, whole refund, legacy refund and partial refund formats", asset => {
    expect(parseMibanFundingEntryAnchor(paymentNote(asset), asset)).toEqual({ orderId: "100", kind: "payment" });
    expect(parseMibanFundingEntryAnchor(refundNote(asset), asset)).toEqual({ orderId: "100", kind: "refund" });
    expect(parseMibanFundingEntryAnchor(`${prefix(asset, true)}米伴历史订单原币退款 #100`, asset)).toEqual({ orderId: "100", kind: "legacy_refund" });
    expect(parseMibanFundingEntryAnchor(partialNote(asset), asset)).toEqual({ orderId: "100", kind: "partial_refund", executionId });
  });
  it.each(["CNY", "USDT"])("preserves %s maximum unsigned BIGINT ID and never conflates #100 with #1000", asset => {
    expect(parseMibanFundingEntryAnchor(paymentNote(asset, maxId), asset)?.orderId).toBe(maxId);
    expect(parseMibanFundingEntryAnchor(partialNote(asset, maxId), asset)?.orderId).toBe(maxId);
    expect(parseMibanFundingEntryAnchor(paymentNote(asset, "1000"), asset)?.orderId).toBe("1000");
    expect(parseMibanFundingEntryAnchor(paymentNote(asset, "1000"), asset)?.orderId).not.toBe("100");
  });
  it.each(["CNY", "USDT"])("rejects %s free notes, bad prefixes, leading/trailing bytes and malformed execution IDs", asset => {
    const notes: unknown[] = [null, undefined, 100, {}, "米伴订单原币扣款 #100", "free note #100",
      `free ${paymentNote(asset)}`, `${paymentNote(asset)} trailing`, `${paymentNote(asset)}\n`, `${paymentNote(asset)}\r\n`,
      ` ${paymentNote(asset)}`, paymentNote(asset, "0"), paymentNote(asset, "0100"), paymentNote(asset, "-100"),
      paymentNote(asset, "100000000000000000000"), paymentNote(asset).replace("#100", "#100.0"),
      paymentNote(asset).replace(prefix(asset), asset === "CNY" ? "[USDT]" : "[退款] "),
      partialNote(asset).replace(executionId, "not-a-uuid"), partialNote(asset).replace(executionId, "00000000-0000-4000-8000-00000000000g"),
      partialNote(asset).replace(executionId, "00000000000040008000000000000001"), `${partialNote(asset)} trailing`,
      `${partialNote(asset)}\n`, partialNote(asset).replace(" execution:", " execution: ")];
    for (const note of notes) expect(parseMibanFundingEntryAnchor(note, asset), String(note)).toBeNull();
  });
  it("rejects unsupported/case-altered assets and cross-currency prefixes", () => {
    for (const asset of ["BTC", "cny", "usdt", "", "CNY "]) expect(parseMibanFundingEntryAnchor(paymentNote("CNY"), asset)).toBeNull();
    expect(parseMibanFundingEntryAnchor(paymentNote("USDT"), "CNY")).toBeNull();
    expect(parseMibanFundingEntryAnchor(paymentNote("CNY"), "USDT")).toBeNull();
    expect(parseMibanFundingEntryAnchor("[扣款] 米伴订单原币退款 #100", "USDT")).toBeNull();
    expect(parseMibanFundingEntryAnchor("[退款] 米伴订单原币扣款 #100", "USDT")).toBeNull();
  });
});

/** Exact known SQL only. All capture/read/credit/whole-refund/proof functions are
 * imported unmocked. This is a local physical executor, not a DB/global mock of
 * the security feature. Unknown SQL and DDL fail rather than return fake success. */
function fixture(asset: string, shared = false) {
  const selectedId = shared ? "101" : "100";
  const amount = asset === "CNY" ? shared ? "2" : "3" : shared ? "0.2" : "0.3";
  const total = shared ? "2" : "3";
  const quantity = shared ? 2 : 3;
  const time = "2026-11-28T00:00:00Z";
  const pay = { id: "1", order_id: selectedId, user_id: 1, asset_code: asset, amount,
    price_cny: asset === "CNY" ? "1" : "10", price_usdt: asset === "USDT" ? "1" : "0.1",
    cny_value: total, quoted_at: time, payment_entry_id: maxId, refunded: 0, refund_entry_id: null as string | null,
    refunded_at: null as string | null };
  const groups: any[] = shared ? [{ order_id: "100", user_id: 1, amount: asset === "CNY" ? "1" : "0.1", asset_code: asset }, pay] : [pay];
  const manual: any[] = [{ id: maxId, user_id: 1, amount: asset === "CNY" ? "-3" : "-0.3", note: paymentNote(asset), created_at: time }];
  const order = { id: selectedId, userId: 1, orderNo: `FICTION${selectedId}`, totalPrice: total,
    order_created_at_ms: 1795824000000, ingredients: JSON.stringify([{ kind: "limited_product", productKey: "fiction",
      skuId: "9007199254740993", quantity, lineTotalCny: total, commissionEligible: false }]) };
  const seller = { supplier_id: 3, seller_json: JSON.stringify({ source: "order_snapshot", status: "verified", supplierId: 3, legalName: "虚构测试商家" }) };
  const snapshots: any[] = [], records: any[] = [], histories: any[] = [];
  const trace: Array<{ executor: unknown; sql: string; args: any[] }> = [];
  let seq = BigInt("9007199254742993");
  const db = {
    async execute(sql: string, args: any[] = []): Promise<any> {
      trace.push({ executor: this, sql, args: structuredClone(args) });
      expect(this).toBe(db);
      const result = (rows: any) => [structuredClone(rows), []];
      if (/^(CREATE|ALTER|DROP|TRUNCATE|DELETE)/.test(sql)) throw new Error("DDL/destructive SQL forbidden");
      if (sql === "SELECT *, UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE" || sql === "SELECT *, UNIX_TIMESTAMP(createdAt)*1000 AS order_created_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR SHARE") return result(args[0] === selectedId ? [order] : []);
      if (sql === "SELECT * FROM miban_order_sellers WHERE order_id=? FOR SHARE") return result([seller]);
      if (sql === "SELECT * FROM miban_supplier_order_scope WHERE order_id=? FOR SHARE") return result([{ supplier_id: 3, source: "new_order" }]);
      if (sql === "SELECT * FROM miban_order_wallet_payments WHERE order_id=? ORDER BY asset_code FOR SHARE" || sql === "SELECT * FROM miban_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR UPDATE" || sql === "SELECT * FROM miban_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR SHARE") return result(String(args[0]) === selectedId ? [pay] : []);
      if (sql === "SELECT order_id,user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY order_id FOR SHARE") return result(args[0] === maxId && args[1] === asset ? groups : []);
      if (sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id=? LIMIT 1 FOR SHARE" || sql === "SELECT id,user_id,amount,note,created_at FROM af_manual_balances WHERE id = ? LIMIT 1 FOR SHARE" || sql === "SELECT amount FROM af_manual_balances WHERE id = ? LIMIT 1 FOR UPDATE") return result(manual.filter(row => row.id === args[0]));
      if (sql === "SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR UPDATE" || sql === "SELECT * FROM miban_order_financial_evidence WHERE order_id=? FOR SHARE") return result(snapshots);
      if (sql === "INSERT INTO miban_order_financial_evidence (order_id,source_hash,snapshot_json,actor_id,created_at_ms) VALUES (?,?,?,?,?)") { snapshots.push({ order_id: args[0], source_hash: args[1], snapshot_json: args[2] }); return result({ affectedRows: 1 }); }
      if (sql === "SELECT * FROM miban_aftersale_item_refund_executions WHERE order_id=? ORDER BY execution_id,asset_code FOR SHARE" || sql === "SELECT * FROM miban_aftersale_item_refund_executions WHERE order_id=? ORDER BY created_at_ms,execution_id,asset_code FOR SHARE" || sql === "SELECT execution_id FROM miban_aftersale_item_refund_executions WHERE order_id = ? LIMIT 1 FOR SHARE") return result(records);
      if (sql === "SELECT refunded FROM miban_order_wallet_payments WHERE order_id=? FOR SHARE" || sql === "SELECT refunded,refund_entry_id FROM miban_order_wallet_payments WHERE order_id=? FOR SHARE") return result([pay]);
      if (sql === "SELECT ledger_id FROM af_manual_balances WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1") return result([]);
      if (sql === "INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, CAST(? AS DECIMAL(36,18)), ?, NOW(), NOW())") { const id = String(++seq); manual.push({ id, user_id: args[1], amount: args[2], note: args[3], created_at: time }); return result({ insertId: id }); }
      if (sql === "INSERT INTO balance_history (user_id, amount, type, currency, related_id, balance, description) VALUES (?, ?, ?, 'USDT', ?, 0, ?)") { histories.push(args); return result({ affectedRows: 1 }); }
      if (sql === "UPDATE miban_order_wallet_payments SET refunded = 1, refund_entry_id = ?, refunded_at = NOW(), refunded_by = ? WHERE id = ? AND refunded = 0") { if (pay.refunded !== 0 || args[2] !== pay.id) return result({ affectedRows: 0 }); pay.refunded = 1; pay.refund_entry_id = args[0]; pay.refunded_at = time; return result({ affectedRows: 1 }); }
      throw new Error(`Unhandled exact funding anchor SQL: ${sql}`);
    },
  };
  const capture = () => captureMibanOrderFinancialEvidenceInTransaction(db, selectedId, 1);
  const read = () => readMibanOrderFinancialEvidenceInTransaction(db, selectedId);
  const expected = [{ assetCode: asset, amount, priceCny: pay.price_cny, priceUsdt: pay.price_usdt, cnyValue: total }];
  const wholeRefund = () => refundMibanOrderWalletPayment({ transaction: db, order: { id: Number(selectedId), userId: 1 }, actorUserId: 9 });
  const wholeProof = () => verifyMibanOrderRefundEntriesInTransaction(db, Number(selectedId), 1, expected);
  async function partial() {
    const refundAmount = asset === "CNY" ? "1" : "0.1";
    const entry = await creditMibanAftersaleNativeAssetInTransaction(db, { userId: 1, actorUserId: 9, orderId: Number(selectedId), executionId, assetCode: asset, amount: refundAmount });
    records.push({ execution_id: executionId, case_id: "1", asset_code: asset, order_id: selectedId, user_id: 1,
      amount: refundAmount, payment_entry_id: maxId, refund_entry_id: entry,
      items_json: JSON.stringify([{ lineKey: "0000:fiction:9007199254740993", quantity: 1, start: 0 }]), created_at_ms: 1795824000000 });
    return manual.find(row => row.id === entry);
  }
  return { db, pay, manual, snapshots, records, groups, trace, capture, read, partial, wholeRefund, wholeProof, histories };
}

describe("actual funding capture, cold-read and refund entry anchors", () => {
  it.each(["CNY", "USDT"])("real %s capture and partial-refund writer/read preserve exact string IDs and same executor", async asset => {
    const f = fixture(asset);
    const captured = await f.capture();
    expect(captured.verified).toBe(true);
    expect(captured.payments[0].paymentEntryId).toBe(maxId);
    const start = f.trace.length;
    expect((await f.read()).verified).toBe(true);
    expect(f.trace.slice(start).every(row => row.sql.startsWith("SELECT "))).toBe(true);
    const refund = await f.partial();
    expect(refund.note).toBe(partialNote(asset));
    expect(typeof refund.id).toBe("string");
    const proof = await f.read();
    expect(proof.verified).toBe(true);
    expect(proof.executions[0].executionId).toBe(executionId);
    expect(proof.lines[0].remainingQuantity).toBe(2);
    expect(f.trace.every(row => row.executor === f.db)).toBe(true);
  });
  it.each(["CNY", "USDT"])("legal %s shared payment group verifies non-anchor order without requiring its own note", async asset => {
    const f = fixture(asset, true);
    expect((await f.capture()).verified).toBe(true);
    expect((await f.read()).orderId).toBe("101");
    expect((await f.read()).verified).toBe(true);
    await f.wholeRefund();
    expect(await f.wholeProof()).toBe(true);
    expect(f.manual[1].note).toBe(refundNote(asset, "101"));
  });
  it.each(["CNY", "USDT"])("real %s whole-refund writer produces independently verified exact order note", async asset => {
    const f = fixture(asset);
    await f.wholeRefund();
    expect(f.manual[1].note).toBe(refundNote(asset));
    expect(await f.wholeProof()).toBe(true);
    const start = f.trace.length;
    expect(await f.wholeProof()).toBe(true);
    expect(f.trace.slice(start).every(row => row.sql.startsWith("SELECT "))).toBe(true);
  });
  for (const asset of ["CNY", "USDT"]) {
    it.each(["prefix_collision", "free_note", "bad_prefix", "trailing", "refund_instead"])(`${asset} invalid payment %s rejects capture and invalidates actual cold read`, async mode => {
      const invalid = mode === "prefix_collision" ? paymentNote(asset, "1000") : mode === "free_note" ? "free note #100" : mode === "bad_prefix" ? paymentNote(asset).replace(prefix(asset), "[wrong]") : mode === "trailing" ? `${paymentNote(asset)} anything` : refundNote(asset);
      const bad = fixture(asset); bad.manual[0].note = invalid;
      await expect(bad.capture()).rejects.toThrow();
      expect(bad.snapshots).toHaveLength(0);
      const f = fixture(asset); await f.capture(); f.manual[0].note = invalid;
      expect((await f.read()).verified).toBe(false);
      await f.wholeRefund();
      expect(f.pay.refunded).toBe(1);
      expect(await f.wholeProof()).toBe(false);
    });
    it.each(["wrong_order", "wrong_execution", "free_note", "trailing", "whole_refund"])(`${asset} partial refund %s cannot be claimed by another order/execution`, async mode => {
      const f = fixture(asset); await f.capture(); const refund = await f.partial();
      refund.note = mode === "wrong_order" ? partialNote(asset, "1000") : mode === "wrong_execution" ? partialNote(asset, "100", otherExecutionId) : mode === "free_note" ? `free note #100 execution:${executionId}` : mode === "trailing" ? `${partialNote(asset)} tail` : refundNote(asset);
      const start = f.trace.length;
      expect((await f.read()).verified).toBe(false);
      expect(f.trace.slice(start).every(row => row.sql.startsWith("SELECT "))).toBe(true);
    });
    it.each(["wrong_order", "free_note", "bad_prefix", "trailing", "partial_instead"])(`${asset} whole-refund proof rejects %s rather than trusting persisted refunded flag`, async mode => {
      const f = fixture(asset); await f.wholeRefund();
      f.manual[1].note = mode === "wrong_order" ? refundNote(asset, "1000") : mode === "free_note" ? "refund note #100" : mode === "bad_prefix" ? refundNote(asset).replace(prefix(asset, true), "[bad]") : mode === "trailing" ? `${refundNote(asset)} tail` : partialNote(asset);
      expect(f.pay.refunded).toBe(1);
      expect(await f.wholeProof()).toBe(false);
    });
    it.each(["owner", "sum", "anchor"])(`${asset} invalid shared group %s never becomes verified`, async mode => {
      const f = fixture(asset, true);
      if (mode === "owner") f.groups[0].user_id = 2;
      if (mode === "sum") f.groups[0].amount = "0";
      if (mode === "anchor") f.manual[0].note = paymentNote(asset, "101");
      await expect(f.capture()).rejects.toThrow();
      expect(f.snapshots).toHaveLength(0);
    });
  }
});

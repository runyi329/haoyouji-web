import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import net from "node:net";
import tls from "node:tls";
const transport = vi.hoisted(() => ({ connection: null as any }));
// Only SQL transport is isolated. Identity, funding parser, D03 finish/cold read,
// receipt hashes, 18-place arithmetic and the wallet transaction guard are real.
vi.mock("./db", () => ({
  getDbTransactionConnection: async () => {
    if (!transport.connection) throw new Error("D03_ANCHOR_NO_SQL_TRANSPORT");
    return transport.connection;
  },
  getDbConnection: async () => { throw new Error("D03_ANCHOR_UNEXPECTED_CONNECTION"); },
}));
import { runMibanD03Payment, readMibanD03PaymentResult, type D03PaymentKind } from "./miban-architecture-d03-payment";
import { withGlobalWalletTransaction } from "./wallet-funding-guard";
import { paymentDecimalUnits, paymentUnitsText } from "../shared/miban-wallet-payment";
const UUID = "79fe265b-6411-4abf-9a06-a5d21e3cd303";
const owner = { user: { id: 7 } };
const ENTRY = "18446744073709551615";
const OTHER_ENTRY = "18446744073709551614";
const STAMP = "2026-11-28T00:00:00Z";
type Coin = "CNY" | "USDT" | "ETH";
type PaymentRow = { order_id: bigint; user_id: number; asset_code: Coin; amount: string; price_cny: string; price_usdt: string; cny_value: string; quoted_at: string; payment_entry_id: string };
type Entry = { id: string; user_id: number; amount: string; created_at: string; note?: string; asset_code?: Coin; event_type?: string; request_id?: string };
type State = { requests: Record<string, any>; attempts: Record<string, any>; links: any[]; orders: Array<{ id: string; userId: number; orderNo: string }>; payments: PaymentRow[]; entries: Record<string, Entry>; debits: number };
const lex = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const numeric = (a: bigint, b: bigint) => a < b ? -1 : a > b ? 1 : 0;
const projected = (p: PaymentRow) => ({ ...p, order_id: p.order_id.toString() });
/** A deliberately bounded SQL model, NOT a MySQL integration test.
 * Physical order_id is numeric (BigInt); CAST(... AS CHAR) is projected text.
 * Unqualified ORDER BY resolves the SELECT alias, qualified table.order_id the
 * native column. Unknown ORDER/SQL fails rather than defaulting to input order.
 */
function paymentSelect(sql: string, values: any[], payments: PaymentRow[]) {
  const order = /\bORDER BY (.+?) FOR SHARE$/i.exec(sql)?.[1];
  if (!order) throw new Error("D03_ANCHOR_MISSING_ORDER:" + sql);
  const group = sql.includes("WHERE payment_entry_id=? AND asset_code=?");
  const selected = payments.filter(p => group ? p.payment_entry_id === values[0] && p.asset_code === values[1] : values.includes(p.order_id.toString()));
  if (order === "miban_order_wallet_payments.order_id") return selected.sort((a, b) => numeric(a.order_id, b.order_id)).map(projected);
  if (order === "order_id" || order === "order_id,asset_code") {
    if (!sql.includes("CAST(order_id AS CHAR) AS order_id")) return selected.sort((a, b) => numeric(a.order_id, b.order_id)).map(projected);
    return selected.map(projected).sort((a, b) => lex(a.order_id, b.order_id) || (order.endsWith(",asset_code") ? lex(a.asset_code, b.asset_code) : 0));
  }
  throw new Error("D03_ANCHOR_UNMODELLED_ORDER:" + order);
}
const groupSelect = (cast: boolean, qualified: boolean) => `SELECT ${cast ? "CAST(order_id AS CHAR) AS order_id" : "order_id"},user_id,amount,asset_code FROM miban_order_wallet_payments WHERE payment_entry_id=? AND asset_code=? ORDER BY ${qualified ? "miban_order_wallet_payments.order_id" : "order_id"} FOR SHARE`;
function fixture(ids: string[], asset: Coin = "CNY") {
  const perOrder = asset === "CNY" ? "228.00" : asset === "USDT" ? "0.00000001" : "0.000000000000000001";
  const total = paymentUnitsText(paymentDecimalUnits(perOrder) * BigInt(ids.length));
  const note = `${asset === "CNY" ? "[CNY]" : "[扣款] "}米伴订单原币扣款 #${ids[0]}`;
  let state: State = {
    requests: {}, attempts: {}, links: [], debits: 0,
    orders: ids.map(id => ({ id, userId: 7, orderNo: `D03_SYNTHETIC_ONLY_${id}` })),
    // Reverse physical storage order to prove SELECT sorting, not fixture order.
    payments: ids.map(order_id => ({ order_id: BigInt(order_id), user_id: 7, asset_code: asset, amount: perOrder, price_cny: "1", price_usdt: "1", cny_value: perOrder, quoted_at: STAMP, payment_entry_id: ENTRY })).reverse(),
    entries: { [ENTRY]: { id: ENTRY, user_id: 7, amount: `-${total}`, created_at: STAMP, ...(asset === "ETH" ? { asset_code: asset, event_type: "miban_payment", request_id: `miban_payment_${ids[0]}_${asset}` } : { note }) } },
  };
  const calls: Array<{ connection: number; sql: string; values: any[]; transaction: boolean }> = [];
  let connections = 0;
  function connection() {
    const serial = ++connections;
    let snapshot: State | null = null;
    return {
      async beginTransaction() { if (snapshot) throw new Error("nested physical transaction"); snapshot = structuredClone(state); },
      async commit() { if (!snapshot) throw new Error("commit outside transaction"); snapshot = null; },
      async rollback() { if (!snapshot) throw new Error("rollback outside transaction"); state = snapshot; snapshot = null; },
      release() { if (snapshot) throw new Error("release while transaction active"); },
      async execute(sql: string, values: any[] = []): Promise<any> {
        calls.push({ connection: serial, sql, values, transaction: snapshot !== null });
        const out = (rows: any) => [structuredClone(rows), []];
        if (sql.startsWith("CREATE TABLE")) { if (snapshot) throw new Error("DDL inside transaction"); return out({ affectedRows: 0 }); }
        if (sql.includes("FROM users")) return out([{ id: 7, role: "user", balance: "100000", cny_balance: "100000" }]);
        if (sql.startsWith("SELECT * FROM miban_d03_payment_requests")) return out(state.requests[values[0]] ? [state.requests[values[0]]] : []);
        if (sql.startsWith("SELECT * FROM miban_d03_payment_attempts")) return out(state.attempts[values[0]] ? [state.attempts[values[0]]] : []);
        if (sql.startsWith("SELECT request_id,state,updated_at_ms FROM miban_d03_payment_attempts")) return out(state.attempts[values[0]] ? [state.attempts[values[0]]] : []);
        if (sql.startsWith("SELECT a.request_id")) {
          const cutoff = Number(values[2] ?? 0);
          return out(Object.entries(state.attempts).filter(([key, a]) => key !== values[1] && a.user_id === values[0] && (a.state === "pending" || a.state === "rolled_back" && Number(a.updated_at_ms) >= cutoff) && !state.requests[key]?.response_json).map(([request_id]) => ({ request_id })));
        }
        if (sql.startsWith("SELECT order_id,order_no FROM miban_d03_payment_orders")) return out(state.links.filter(l => l.request_id === values[0]));
        if (sql.includes("FROM miban_orders")) return out(state.orders.filter(o => values.includes(o.id)).sort((a, b) => lex(a.id, b.id)));
        if (sql.includes("FROM miban_order_wallet_payments")) return out(paymentSelect(sql, values, state.payments));
        if (sql.includes("FROM af_manual_balances") || sql.includes("FROM ai_wallet_asset_entries")) return out(state.entries[values[0]] ? [state.entries[values[0]]] : []);
        if (!snapshot) throw new Error("write outside transaction:" + sql);
        if (sql.startsWith("INSERT INTO miban_d03_payment_attempts")) {
          const [request_id, user_id, kind, input_hash, updated_at_ms] = values;
          if (state.attempts[request_id]) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
          state.attempts[request_id] = { request_id, user_id, kind, input_hash, state: "pending", updated_at_ms }; return out({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_d03_payment_requests")) {
          const [request_id, user_id, kind, input_hash] = values;
          if (state.requests[request_id]) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
          state.requests[request_id] = { request_id, user_id, kind, input_hash, response_json: null }; return out({ affectedRows: 1 });
        }
        if (sql.startsWith("INSERT INTO miban_d03_payment_orders")) { state.links.push({ request_id: values[0], order_id: values[1], order_no: values[2] }); return out({ affectedRows: 1 }); }
        if (sql.startsWith("UPDATE miban_d03_payment_requests")) {
          const [response_hash, response_json, request_id, user_id, input_hash] = values, r = state.requests[request_id];
          if (!r || r.user_id !== user_id || r.input_hash !== input_hash || r.response_json !== null) return out({ affectedRows: 0 });
          Object.assign(r, { response_hash, response_json }); return out({ affectedRows: 1 });
        }
        if (sql.includes("SET state='resolved'")) {
          const [now, user_id, current_request_id, cutoff] = values;
          let changed = 0;
          for (const [rid, a] of Object.entries(state.attempts) as Array<[string, any]>) {
            if (rid !== current_request_id && a.user_id === user_id && a.state === "rolled_back" && Number(a.updated_at_ms) < Number(cutoff) && !state.requests[rid]?.response_json) {
              a.state = "resolved"; a.updated_at_ms = now; changed++;
            }
          }
          return out({ affectedRows: changed });
        }
        if (sql.startsWith("UPDATE miban_d03_payment_attempts SET state='rolled_back'")) {
          const r = state.attempts[values[1]];
          if (!r || r.user_id !== values[2] || r.input_hash !== values[3] || r.state !== "pending") return out({ affectedRows: 0 });
          r.state = "rolled_back"; r.updated_at_ms = values[0]; return out({ affectedRows: 1 });
        }
        if (sql === "D03_ANCHOR_SYNTHETIC_DEBIT") { state.debits++; return out({ affectedRows: 1 }); }
        throw new Error("D03_ANCHOR_UNMODELLED_SQL:" + sql);
      },
    };
  }
  const input = { requestId: UUID, syntheticScope: "D03_ANCHOR_ONLY", orderIds: ids, paymentAssets: [{ assetCode: asset, amount: total }] };
  const receipt = () => ({ orderId: ids[0], orderNo: state.orders[0].orderNo, orders: state.orders.map(o => ({ orderId: o.id, orderNo: o.orderNo })), walletPayments: [{ assetCode: asset, amount: total, paymentEntryId: ENTRY }] });
  return { state: () => state, calls, connection, factory: async () => connection(), input, receipt, total, perOrder, note, asset };
}
async function submit(f: ReturnType<typeof fixture>, kind: D03PaymentKind = "annual") {
  return runMibanD03Payment(owner, f.input, kind, session => {
    transport.connection = f.connection();
    return withGlobalWalletTransaction(7, async db => {
      const prior = await session.begin(db); if (prior) return prior;
      // Seeded native payment rows model one shared debit; NOT a writer/root test.
      await db.execute("D03_ANCHOR_SYNTHETIC_DEBIT");
      return session.finish(db, f.receipt());
    });
  }, f.factory);
}
let networkSpies: any[];
beforeAll(() => {
  const deny = () => { throw new Error("D03_ANCHOR_EXTERNAL_NETWORK_FORBIDDEN"); };
  networkSpies = [vi.spyOn(net, "connect").mockImplementation(deny as any), vi.spyOn(net, "createConnection").mockImplementation(deny as any), vi.spyOn(tls, "connect").mockImplementation(deny as any)];
  vi.stubGlobal("fetch", vi.fn(deny));
});
afterAll(() => {
  expect(networkSpies.flatMap(s => s.mock.calls)).toEqual([]);
  expect((fetch as any).mock.calls).toEqual([]);
  vi.restoreAllMocks(); vi.unstubAllGlobals(); transport.connection = null;
});
const ANNUAL = Array.from({ length: 12 }, (_, i) => (BigInt(i) + 4n).toString());
const BOUNDARIES = [
  { title: "annual 4..15 across 9/10", ids: ANNUAL, kind: "annual" as const },
  { title: "cart 9/10", ids: ["9", "10"], kind: "cart" as const },
  { title: "cart 99/100", ids: ["99", "100"], kind: "cart" as const },
  { title: "annual 94..105 across 99/100", ids: Array.from({ length: 12 }, (_, i) => (BigInt(i) + 94n).toString()), kind: "annual" as const },
];
describe("FIX-D03 native numeric anchor, original CHAR reference protocol", () => {
  it.each(BOUNDARIES)("SQL fixture distinguishes native numeric ORDER vs CHAR alias: $title", async ({ ids }) => {
    const f = fixture(ids), conn = f.connection();
    const [native] = await conn.execute(groupSelect(false, false), [ENTRY, "CNY"]);
    const [alias] = await conn.execute(groupSelect(true, false), [ENTRY, "CNY"]);
    const [qualified] = await conn.execute(groupSelect(true, true), [ENTRY, "CNY"]);
    expect(native.map((p: any) => p.order_id)).toEqual(ids);
    expect(qualified).toEqual(native);
    expect(alias.map((p: any) => p.order_id)).toEqual([...ids].sort(lex));
    expect(alias[0].order_id).not.toBe(native[0].order_id);
    expect(typeof qualified[0].order_id).toBe("string");
  });
  for (const asset of ["CNY", "USDT", "ETH"] as const) {
    it.each(BOUNDARIES)(`${asset} real finish + cold recovery + replay preserves shared native entry: $title`, async ({ ids, kind }) => {
      const f = fixture(ids, asset), result = await submit(f, kind);
      const expectedRefs = [...ids].sort(lex);
      expect(result.orders.map((o: any) => o.orderId)).toEqual(ids);
      expect(result.paymentReferences.map((p: any) => p.orderId)).toEqual(expectedRefs);
      expect(result.paymentReferences.every((p: any) => p.paymentEntryId === ENTRY && typeof p.paymentEntryId === "string" && p.amount === paymentUnitsText(paymentDecimalUnits(f.perOrder)))).toBe(true);
      expect(result.walletPayments).toEqual([{ assetCode: asset, amount: f.total, paymentEntryId: ENTRY }]);
      expect(new Set(f.state().payments.map(p => p.payment_entry_id))).toEqual(new Set([ENTRY]));
      expect(Object.keys(f.state().entries)).toEqual([ENTRY]);
      expect(f.state().entries[ENTRY].amount).toBe(`-${f.total}`);
      if (asset !== "ETH") expect(f.state().entries[ENTRY].note).toBe(f.note);
      expect(f.state().debits).toBe(1); expect(f.state().links).toHaveLength(ids.length);
      const businessWrites = f.calls.filter(c => c.sql === "D03_ANCHOR_SYNTHETIC_DEBIT" || c.sql.startsWith("INSERT INTO miban_d03_payment_orders") || c.sql.startsWith("UPDATE miban_d03_payment_requests"));
      expect(new Set(businessWrites.map(c => c.connection)).size).toBe(1);
      expect(businessWrites.every(c => c.transaction)).toBe(true);
      const previousConnection = Math.max(...f.calls.map(c => c.connection)), before = f.calls.length;
      const cold = await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory);
      expect(cold).toMatchObject({ status: "confirmed", kind, receipt: result });
      expect(f.calls.slice(before).every(c => c.connection > previousConnection && c.sql.startsWith("SELECT"))).toBe(true);
      const afterCold = f.calls.length, operation = vi.fn(() => { throw new Error("must not reprice/debit"); });
      expect(await runMibanD03Payment(owner, f.input, kind, operation, f.factory)).toEqual(result);
      expect(operation).not.toHaveBeenCalled();
      expect(f.calls.slice(afterCold).every(c => c.sql.startsWith("SELECT"))).toBe(true);
      expect(f.state().debits).toBe(1); expect(f.state().links).toHaveLength(ids.length);
      expect(f.state().requests[UUID].response_json).toBe(JSON.stringify(result));
    });
  }
  it("legacy 1..12 cold receipt keeps original line79 CHAR array order and hash", async () => {
    const ids = Array.from({ length: 12 }, (_, i) => (BigInt(i) + 1n).toString()), f = fixture(ids);
    const result = await submit(f);
    expect(result.paymentReferences.map((p: any) => p.orderId)).toEqual(["1", "10", "11", "12", "2", "3", "4", "5", "6", "7", "8", "9"]);
    const before = structuredClone(f.state().requests[UUID]);
    expect(await readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).toMatchObject({ status: "confirmed", receipt: result });
    expect(f.state().requests[UUID]).toEqual(before);
  });
});
const BAD_NOTES = [
  { title: "free text", note: "自由备注订单 #4" },
  { title: "wrong order", note: "[CNY]米伴订单原币扣款 #10" },
  { title: "trailing text", note: "[CNY]米伴订单原币扣款 #4 extra" },
  { title: "order prefix collision", note: "[CNY]米伴订单原币扣款 #40" },
  { title: "wrong asset prefix", note: "[扣款] 米伴订单原币扣款 #4" },
  { title: "refund masquerading as payment", note: "[CNY]米伴订单原币退款 #4" },
];
describe("FIX-D03 full anchor and native conservation remain fail-closed", () => {
  it.each(BAD_NOTES)("finish rejects $title and atomically rolls back request/links", async ({ note }) => {
    const f = fixture(ANNUAL); f.state().entries[ENTRY].note = note;
    const error: any = await submit(f).catch(e => e);
    expect(error.cause?.message).toBe("原付款完整资金锚点不符");
    expect(f.state().debits).toBe(0); expect(f.state().links).toEqual([]); expect(f.state().requests).toEqual({});
  });
  it.each(BAD_NOTES)("cold read and replay reject $title without writes", async ({ note }) => {
    const f = fixture(ANNUAL); await submit(f); f.state().entries[ENTRY].note = note;
    const before = f.calls.length, work = vi.fn();
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("完整资金锚点");
    await expect(runMibanD03Payment(owner, f.input, "annual", work, f.factory)).rejects.toThrow("完整资金锚点");
    expect(work).not.toHaveBeenCalled(); expect(f.calls.slice(before).every(c => c.sql.startsWith("SELECT"))).toBe(true); expect(f.state().debits).toBe(1);
  });
  const corruptions: Array<{ title: string; expected: string; mutate: (s: State) => void }> = [
    { title: "actual entry owner", expected: "实际entry", mutate: s => { s.entries[ENTRY].user_id = 8; } },
    { title: "payment owner", expected: "引用归属", mutate: s => { s.payments[0].user_id = 8; } },
    { title: "current order owner", expected: "归属已变动", mutate: s => { s.orders[0].userId = 8; } },
    { title: "actual entry direction", expected: "实际entry", mutate: s => { s.entries[ENTRY].amount = "2736"; } },
    { title: "actual entry one-atom magnitude", expected: "原币不守恒", mutate: s => { s.entries[ENTRY].amount = "-2736.000000000000000001"; } },
    { title: "payment one-atom share", expected: "entry引用已变动", mutate: s => { s.payments[0].amount = "228.000000000000000001"; } },
    { title: "different entry reference", expected: "entry引用已变动", mutate: s => { s.payments[0].payment_entry_id = OTHER_ENTRY; } },
    { title: "missing actual entry", expected: "实际entry", mutate: s => { delete s.entries[ENTRY]; } },
    { title: "extra child sharing same entry", expected: "原币不守恒", mutate: s => { s.payments.push({ ...s.payments[0], order_id: 16n }); } },
  ];
  it.each(corruptions)("cold recovery/replay refuses $title", async ({ mutate, expected }) => {
    const f = fixture(ANNUAL); await submit(f); mutate(f.state());
    const before = f.calls.length, operation = vi.fn();
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow(expected);
    await expect(runMibanD03Payment(owner, f.input, "annual", operation, f.factory)).rejects.toThrow(expected);
    expect(operation).not.toHaveBeenCalled(); expect(f.calls.slice(before).every(c => c.sql.startsWith("SELECT"))).toBe(true); expect(f.state().debits).toBe(1);
  });
  it("finish rejects native share/entry mismatch without epsilon tolerance", async () => {
    const f = fixture(ANNUAL); f.state().entries[ENTRY].amount = "-2736.000000000000000001";
    const error: any = await submit(f).catch(e => e);
    expect(error.cause?.message).toBe("原付款entry与全部子单原币不守恒");
    expect(f.state().debits).toBe(0); expect(f.state().requests).toEqual({}); expect(f.state().links).toEqual([]);
  });
  it.each(["request_id", "asset_code", "event_type"] as const)("ETH cold recovery rejects changed %s", async field => {
    const f = fixture(["99", "100"], "ETH"); await submit(f);
    f.state().entries[ENTRY][field] = field === "asset_code" ? "USDT" : field === "request_id" ? "miban_payment_100_ETH" : "miban_refund";
    await expect(readMibanD03PaymentResult(owner, { requestId: UUID }, f.factory)).rejects.toThrow("数字币付款业务键");
    expect(f.state().debits).toBe(1);
  });
});

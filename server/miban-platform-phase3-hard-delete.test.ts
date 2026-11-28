import { describe, expect, it, vi } from "vitest";
import { assertMibanOrderMayBeHardDeleted } from "./miban-platform-phase2-hooks";

const tables = [
  "miban_order_wallet_payments", "miban_settlement_ledgers",
  "miban_legacy_reconciliation_cases", "miban_legacy_reconciliation_evidence",
  "miban_legacy_reconciliation_audits", "miban_legacy_reconciliation_claims",
  "miban_order_financial_evidence", "miban_aftersale_item_cases",
  "miban_aftersale_item_events", "miban_aftersale_item_refund_executions",
  "miban_inventory_aftersale_movements", "miban_settlement_statement_orders",
] as const;
const order = { id: 100, walletDeductCny: "0", walletDeductUsdt: "0" };
const queries = tables.map((table, i) => i < 2
  ? `SELECT id FROM ${table} WHERE order_id=? LIMIT 1`
  : `SELECT order_id FROM ${table} WHERE order_id=? LIMIT 1${i < 6 ? " FOR SHARE" : ""}`);

/** No injected additionalGuard: the actual default hook and its dynamic legacy
 * import must inspect all real sidecars. Only the physical SQL executor is local. */
function executor(target?: typeof tables[number], mode = "empty") {
  const trace: Array<{ executor: unknown; sql: string; values: unknown[] }> = [];
  const forbidden = vi.fn(() => { throw new Error("No transaction ownership/DDL/network permitted"); });
  const db = {
    beginTransaction: forbidden, commit: forbidden, rollback: forbidden, release: forbidden,
    async execute(sql: string, values: unknown[] = []): Promise<any> {
      trace.push({ executor: this, sql, values });
      const index = queries.indexOf(sql);
      if (index < 0) throw new Error(`Unexpected SQL (DDL/writes forbidden): ${sql}`);
      expect(this).toBe(db);
      expect(values).toEqual([index >= 2 && index < 6 ? "100" : 100]);
      if (tables[index] === target) {
        if (mode === "present") return [[{ order_id: "100", id: "1" }], []];
        if (mode === "missing") throw Object.assign(new Error(`Missing ${target}`), { code: "ER_NO_SUCH_TABLE" });
        if (mode === "outage") throw Object.assign(new Error(`Outage ${target}`), { code: "ER_TEST_OUTAGE" });
        if (mode === "corrupt") return [{ affectedRows: 0 }, []];
      }
      return [[], []];
    },
  };
  return { db, trace, forbidden };
}

describe("phase3 actual default hard-delete evidence guard", () => {
  it("allows only all twelve empty SELECTs on the same caller executor without DDL or transaction ownership", async () => {
    const f = executor();
    await expect(assertMibanOrderMayBeHardDeleted(f.db, order)).resolves.toBeUndefined();
    expect(f.trace.map(row => row.sql)).toEqual(queries);
    expect(f.trace).toHaveLength(12);
    expect(f.trace.every(row => row.executor === f.db && row.sql.startsWith("SELECT "))).toBe(true);
    expect(f.forbidden).not.toHaveBeenCalled();
  });
  it.each(tables)("actual evidence in %s forbids deletion", async table => {
    const f = executor(table, "present");
    await expect(assertMibanOrderMayBeHardDeleted(f.db, order)).rejects.toThrow();
    expect(f.trace.map(row => row.sql)).toEqual(queries.slice(0, tables.indexOf(table) + 1));
    expect(f.forbidden).not.toHaveBeenCalled();
  });
  it.each(tables)("missing %s fails closed rather than becoming an empty adapter", async table => {
    const f = executor(table, "missing");
    await expect(assertMibanOrderMayBeHardDeleted(f.db, order)).rejects.toThrow();
    expect(f.trace.map(row => row.sql)).toEqual(queries.slice(0, tables.indexOf(table) + 1));
    expect(f.forbidden).not.toHaveBeenCalled();
  });
  it.each(tables)("corrupt row result from %s fails closed", async table => {
    const f = executor(table, "corrupt");
    await expect(assertMibanOrderMayBeHardDeleted(f.db, order)).rejects.toThrow();
    expect(f.trace).toHaveLength(tables.indexOf(table) + 1);
    expect(f.forbidden).not.toHaveBeenCalled();
  });
  it.each(tables)("SQL outage in %s propagates without writes", async table => {
    const f = executor(table, "outage");
    await expect(assertMibanOrderMayBeHardDeleted(f.db, order)).rejects.toThrow(`Outage ${table}`);
    expect(f.trace.every(row => row.sql.startsWith("SELECT "))).toBe(true);
    expect(f.forbidden).not.toHaveBeenCalled();
  });
  it.each([{ walletDeductCny: "0.01" }, { walletDeductUsdt: "0.00000001" }, { walletDeductCny: "-0.01" }])(
    "native nonzero legacy deduction blocks before any SQL: %j", async value => {
      const f = executor();
      await expect(assertMibanOrderMayBeHardDeleted(f.db, { ...order, ...value })).rejects.toThrow();
      expect(f.trace).toHaveLength(0);
    });
});

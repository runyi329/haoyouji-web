import { describe, expect, it } from "vitest";
import { recordMibanInventoryOrderAuditInTransaction as record } from "./miban-inventory-order-audit";
const input = { orderId: "9007199254740993", productKey: "fictional-product", skuId: "fictional-sku", eventType: "order_deduct" as const, actorId: 42, note: "fictional actual source" };
function fixture() {
  const state = { scope: [{ scopeSupplierId: "9007199254741000", sellerSupplierId: "9007199254741000" }], movement: [{ id: "9007199254741010", delta_qty: -2, stock_before: 8, stock_after: 6 }], version: "9007199254741005", audits: [] as any[], calls: [] as any[] };
  const db = { async execute(sql: string, values: any[] = []): Promise<any> {
    state.calls.push({ sql, values });
    if (sql.includes("FROM miban_supplier_order_scope")) return [state.scope];
    if (sql.includes("FROM miban_limited_stock_movements")) return [state.movement];
    if (sql.includes("FROM miban_inventory_versions")) return [[{ version: state.version }]];
    if (sql.includes("FROM miban_inventory_audits")) return [state.audits.map((_: any, n: number) => ({ id: String(n + 1) }))];
    if (sql.startsWith("INSERT INTO miban_inventory_audits")) { state.audits.push(values); return [{ affectedRows: 1 }]; }
    throw new Error(`UNHANDLED_FAKE_SQL:${sql}`);
  } };
  return { state, db };
}
describe("D operation-time order stock audit envelope", () => {
  it("reads real seller+scope and movement under same executor, large IDs/version preserved, retry exactly once", async () => { const f = fixture(); await record(f.db, input); await record(f.db, input); expect(f.state.audits).toHaveLength(1); expect(f.state.audits[0][0]).toBe("9007199254741000"); expect(JSON.parse(f.state.audits[0][7])).toEqual({ stockQty: 6, version: "9007199254741005", movementId: "9007199254741010", deltaQty: -2 }); expect(f.state.calls.every(c => !/^(CREATE|UPDATE|DELETE)/.test(c.sql))).toBe(true); });
  it.each(["missing-seller", "mismatch", "missing-movement", "bad-quantity", "rounded-id"])("%s cannot create merchant historical audit", async reason => { const f = fixture(); if (reason === "missing-seller") f.state.scope = []; if (reason === "mismatch") f.state.scope[0].sellerSupplierId = "2"; if (reason === "missing-movement") f.state.movement = []; if (reason === "bad-quantity") f.state.movement[0].delta_qty = 0.5; if (reason === "rounded-id") (f.state.movement[0] as any).id = 9007199254741010; await expect(record(f.db, input)).rejects.toBeTruthy(); expect(f.state.audits).toHaveLength(0); });
});

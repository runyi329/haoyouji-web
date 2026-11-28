import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
export const inventoryFixtureProduct = mibanLimitedProducts.find(p => p.key === "herbalife-protein-shake-portable")!;
export const inventoryFixtureSeries = supplierProductPermissionIdentities().find(p => p.productKey === inventoryFixtureProduct.key)!.seriesKey;
export const inventoryFixtureSupplier = "9007199254740993";
export const inventoryFixtureOrder = "9007199254741001";
/** Test-only in-memory SQL fixture. All SQL outside the explicit whitelist fails. */
export class MibanInventoryFakeDatabase {
  role = "supplier"; roleId = 42; supplierActive = 1; memberActive = 1; assigned = true;
  grant: any = { version: "1", can_manage_inventory: 1, scope_mode: "products", product_keys_json: JSON.stringify([inventoryFixtureProduct.key]) };
  stocks: Record<string, any> = {}; versions: Record<string, string> = {}; rules: Record<string, any> = {};
  requests: any[] = []; audits: any[] = []; movements: any[] = []; aftersale: any[] = [];
  calls: { sql: string; values: any[]; inTransaction: boolean }[] = [];
  inTransaction = false; commits = 0; rollbacks = 0; releases = 0; snapshot: any;
  failSql = ""; missing = ""; commitFailure = false; rollbackFailure = false; onBegin?: () => void;
  constructor() { for (const s of inventoryFixtureProduct.skus) this.stocks[`${inventoryFixtureProduct.key}:${s.id}`] = { stock_qty: 8, is_active: 1, commission_enabled: 1 }; this.movements.push({ event: "order_deduct", orderId: inventoryFixtureOrder, productKey: inventoryFixtureProduct.key, skuId: inventoryFixtureProduct.skus[0].id, delta: -8 }); }
  async beginTransaction() { this.onBegin?.(); this.inTransaction = true; this.snapshot = structuredClone({ stocks: this.stocks, versions: this.versions, rules: this.rules, requests: this.requests, audits: this.audits, movements: this.movements, aftersale: this.aftersale, grant: this.grant }); }
  async commit() { if (this.commitFailure) throw new Error("FAKE_COMMIT_UNKNOWN"); this.commits++; this.inTransaction = false; }
  async rollback() { this.rollbacks++; if (this.rollbackFailure) throw new Error("FAKE_ROLLBACK_UNKNOWN"); if (this.snapshot) Object.assign(this, this.snapshot); this.inTransaction = false; }
  release() { this.releases++; }
  async execute(raw: string, values: any[] = []): Promise<any> {
    const sql = raw.replace(/\s+/g, " ").trim(); this.calls.push({ sql, values, inTransaction: this.inTransaction });
    if (this.failSql && sql.includes(this.failSql)) throw new Error("FAKE_SQL_FAILURE");
    if (this.missing && sql.includes(this.missing)) throw Object.assign(new Error("FAKE_MISSING_TABLE"), { code: "ER_NO_SUCH_TABLE" });
    const result = (r: any) => [r, []]; const key = (p: any, s: any) => `${p}:${s}`;
    if (sql.startsWith("CREATE TABLE")) { if (this.inTransaction) throw new Error("DDL_IN_TRANSACTION_FORBIDDEN"); return result({ affectedRows: 0 }); }
    if (sql === "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE") return result(values[0] === this.roleId ? [{ id: this.roleId, role: this.role }] : []);
    if (sql.includes("FROM miban_product_basics WHERE")) return result([]);
    if (sql.includes("FROM miban_supplier_series")) return result([{ seriesKey: inventoryFixtureSeries, supplierId: this.assigned ? inventoryFixtureSupplier : "2" }]);
    if (sql.includes("FROM miban_suppliers")) return result([{ id: inventoryFixtureSupplier, active: this.supplierActive }]);
    if (sql.includes("FROM miban_supplier_members")) return result(values[0] === this.roleId ? [{ supplierId: inventoryFixtureSupplier, userId: this.roleId, active: this.memberActive }] : []);
    if (sql.includes("FROM miban_inventory_permissions")) return result(values[0] === inventoryFixtureSupplier && this.grant ? [this.grant] : []);
    if (sql.startsWith("INSERT INTO miban_inventory_permissions")) { this.grant = { version: values[2], can_manage_inventory: values[3], scope_mode: values[4], product_keys_json: values[5] }; return result({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_inventory_versions")) return result(this.versions[key(values[0], values[1])] === undefined ? [] : [{ version: this.versions[key(values[0], values[1])] }]);
    if (sql.startsWith("INSERT IGNORE INTO miban_inventory_versions")) { const k = key(values[0], values[1]); if (this.versions[k] === undefined) this.versions[k] = "0"; return result({ affectedRows: 1 }); }
    if (sql.startsWith("UPDATE miban_inventory_versions")) { const k = key(values[1], values[2]); if (this.versions[k] !== values[3]) return result({ affectedRows: 0 }); this.versions[k] = values[0]; return result({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_inventory_rules")) return result(this.rules[key(values[1], values[2])] ? [this.rules[key(values[1], values[2])]] : []);
    if (sql.startsWith("INSERT INTO miban_inventory_rules")) { this.rules[key(values[1], values[2])] = { threshold_qty: values[3], version: values[4] }; return result({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_inventory_requests")) return result(this.requests.filter(r => r.actorId === values[1] && r.requestId === values[2]));
    if (sql.startsWith("INSERT INTO miban_inventory_requests")) { if (this.requests.some(r => r.actorId === values[1] && r.requestId === values[2])) throw Object.assign(new Error("duplicate UUID"), { code: "ER_DUP_ENTRY" }); this.requests.push({ actorId: values[1], requestId: values[2], supplier_id: values[3], input_hash: values[4], response_json: values[5] }); return result({ affectedRows: 1 }); }
    if (sql.startsWith("INSERT INTO miban_inventory_audits")) { this.audits.push({ id: String(BigInt("9007199254741000") + BigInt(this.audits.length)), supplier_id: values[0], product_key: values[1], sku_id: values[2], event_type: values[3], operator_id: values[4], request_id: values[5], before_json: values[6], after_json: values[7], note: values[8], observed_at_ms: values[9] }); return result({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_inventory_audits")) { const keys = values.filter(v => typeof v === "string" && v === inventoryFixtureProduct.key); return result(this.audits.filter(a => a.supplier_id === values[0] && (keys.includes(a.product_key) || (sql.includes("OR product_key IS NULL") && a.product_key === null))).slice().reverse().slice(0, values[values.length - 1])); }
    if (sql.includes("FROM miban_limited_sku_state")) return result(this.stocks[key(values[0], values[1])] ? [this.stocks[key(values[0], values[1])]] : []);
    if (sql.startsWith("INSERT IGNORE INTO miban_limited_sku_state")) { const k = key(values[0], values[1]); if (!this.stocks[k]) this.stocks[k] = { stock_qty: 0, is_active: 0, commission_enabled: 0 }; return result({ affectedRows: 1 }); }
    if (sql.startsWith("UPDATE miban_limited_sku_state")) { const multi = sql.includes("updated_by"); const k = key(values[multi ? 2 : 1], values[multi ? 3 : 2]); const s = this.stocks[k]; if (!s || s.stock_qty !== values[multi ? 4 : 3]) return result({ affectedRows: 0 }); s.stock_qty = values[0]; if (multi) s.updated_by = values[1]; return result({ affectedRows: 1 }); }
    if (sql.startsWith("INSERT INTO miban_limited_stock_movements")) { this.movements.push({ event: sql.includes("'manual_adjust'") ? "manual_adjust" : sql.includes("'cancel_restock'") ? "cancel_restock" : "order_deduct", productKey: values[0], skuId: values[1], delta: values[2], before: values[3], after: values[4], orderId: sql.includes("'manual_adjust'") ? undefined : String(values[5]) }); return result({ affectedRows: 1 }); }
    if (sql.includes("FROM miban_supplier_order_scope s JOIN miban_order_sellers")) return result([{ scopeSupplierId: inventoryFixtureSupplier, sellerSupplierId: inventoryFixtureSupplier }]);
    if (sql.includes("FROM miban_limited_stock_movements")) { const event = sql.includes("'cancel_restock'") ? "cancel_restock" : "order_deduct"; const found = this.movements.filter(m => m.event === event && m.orderId === String(values[0]) && (values.length === 1 || (m.productKey === values[1] && m.skuId === values[2]))); return result(found.map(m => ({ id: "1", delta_qty: m.delta, product_key: m.productKey, sku_id: m.skuId }))); }
    if (sql.includes("FROM miban_orders")) return result([{ id: values[0], status: "cancelled", userId: this.roleId }]);
    if (sql.includes("FROM miban_inventory_aftersale_movements WHERE execution_id")) return result(this.aftersale.filter(a => a.executionId === values[0] && a.productKey === values[1] && a.skuId === values[2] && a.direction === values[3]));
    if (sql.includes("FROM miban_inventory_aftersale_movements WHERE order_id")) return result(this.aftersale.filter(a => a.orderId === values[0] && a.productKey === values[1] && a.skuId === values[2]));
    if (sql.startsWith("INSERT INTO miban_inventory_aftersale_movements")) { this.aftersale.push({ caseId: values[0], executionId: values[1], orderId: values[2], supplierId: values[3], productKey: values[4], skuId: values[5], direction: values[6], quantity: values[7], input_hash: values[8], response_json: values[10] }); return result({ affectedRows: 1 }); }
    throw new Error(`UNHANDLED_FAKE_SQL:${sql}`);
  }
}

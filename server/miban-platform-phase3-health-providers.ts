import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { mibanInventoryLowState } from "../shared/miban-inventory";
import type { MibanOperationsHealthReadProvider, MibanOperationsHealthInventoryReadProvider, OperationsHealthSqlExecutor } from "./miban-operations-health";
import { mibanOperationsHealthInputSchema } from "../shared/miban-operations-health";

async function rows(db: OperationsHealthSqlExecutor, sql: string, values: unknown[] = []): Promise<Record<string, any>[]> {
  const result = await db.execute(sql, values) as [unknown, unknown];
  if (!Array.isArray(result[0])) throw new Error("健康实际来源返回异常");
  return result[0];
}
function id(value: unknown, zero = false): string {
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw new Error("健康来源ID失真");
  const s = String(value);
  if (!/^(0|[1-9]\d*)$/.test(s) || !zero && s === "0") throw new Error("健康来源ID无效");
  return s;
}
function instant(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("健康来源实际时间异常");
  return n;
}
function quantity(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= -1 && n <= 2147483647 ? n : null;
}
export const readMibanAftersaleHealthInTransaction: MibanOperationsHealthReadProvider = async (db, { observedAt, input }) => {
  input = mibanOperationsHealthInputSchema.parse(input);
  // Open workflow facts, not refund completion or money balances.
  const where = "FROM miban_aftersale_item_cases WHERE status NOT IN ('rejected','refunded','received') OR status IS NULL";
  const [count] = await rows(db, `SELECT CAST(COUNT(*) AS CHAR) AS total,MAX(updated_at_ms) AS sourceAt ${where}`);
  if (!count) throw new Error("售后健康聚合缺失");
  const data = await rows(db, `SELECT CAST(order_id AS CHAR) AS orderId,CAST(id AS CHAR) AS caseId,updated_at_ms AS sourceAt ${where} ORDER BY updated_at_ms DESC,id LIMIT ${input.pageSize} OFFSET ${(input.refundPage - 1) * input.pageSize}`);
  return { state: "known", source: "actual_open_item_aftersale_cases", observedAt, sourceAt: instant(count.sourceAt), reason: null,
    data: { total: id(count.total, true), page: input.refundPage, pageSize: input.pageSize,
      items: data.map(item => ({ orderId: id(item.orderId), caseId: id(item.caseId), sourceAt: instant(item.sourceAt) })), interpretation: "verified_read_only_source" } };
};
export const readMibanInventoryHealthInTransaction: MibanOperationsHealthInventoryReadProvider = async (db, { observedAt, input }) => {
  input = mibanOperationsHealthInputSchema.parse(input);
  const products = await getResolvedMibanLimitedProducts(db);
  if (products.length > 500) throw new Error("健康目录超过有限读取上限");
  const identities = supplierProductPermissionIdentities();
  const conditions: string[] = [];
  const values: unknown[] = [];
  for (const product of products) {
    const identity = identities.find(i => i.productKey === product.key);
    if (!identity || product.status !== "on_sale" || !product.skus.length) continue;
    if (product.skus.length > 100) throw new Error("健康规格超过有限读取上限");
    conditions.push(`(r.product_key=? AND ss.series_key=? AND r.sku_id IN (${product.skus.map(() => "?").join(",")}))`);
    values.push(product.key, identity.seriesKey, ...product.skus.map(sku => sku.id));
  }
  // Probe actual storage even when no current products match; missing tables must
  // remain unknown, never a shortcut returning fictional healthy zero.
  const scope = conditions.length ? `(${conditions.join(" OR ")})` : "1=0";
  const from = `FROM miban_inventory_rules r JOIN miban_supplier_series ss ON ss.supplier_id=r.supplier_id JOIN miban_suppliers s ON s.id=r.supplier_id LEFT JOIN miban_limited_sku_state u ON u.product_key=r.product_key AND u.sku_id=r.sku_id WHERE s.active=1 AND ${scope} AND r.threshold_qty IS NOT NULL AND (u.product_key IS NULL OR u.stock_qty IS NULL OR u.stock_qty<-1 OR u.stock_qty>2147483647 OR r.threshold_qty<0 OR r.threshold_qty>1000000 OR (u.is_active=1 AND u.stock_qty>=0 AND u.stock_qty<=r.threshold_qty))`;
  const [count] = await rows(db, `SELECT CAST(COUNT(*) AS CHAR) AS total ${from}`, values);
  if (!count) throw new Error("库存健康聚合缺失");
  const data = await rows(db, `SELECT CAST(r.supplier_id AS CHAR) AS supplierId,r.product_key AS productKey,r.sku_id AS skuId,u.stock_qty AS stockQty,r.threshold_qty AS threshold ${from} ORDER BY r.supplier_id,r.product_key,r.sku_id LIMIT ${input.pageSize} OFFSET ${(input.inventoryPage - 1) * input.pageSize}`, values);
  return { state: "known", source: "configured_current_inventory_rules", observedAt, sourceAt: null, reason: null,
    data: { total: id(count.total, true), page: input.inventoryPage, pageSize: input.pageSize,
      items: data.map(item => {
        const stockQty = quantity(item.stockQty);
        const rawThreshold = quantity(item.threshold);
        const threshold = rawThreshold !== null && rawThreshold >= 0 && rawThreshold <= 1000000 ? rawThreshold : null;
        const state = mibanInventoryLowState(stockQty, threshold);
        return { supplierId: id(item.supplierId), productKey: String(item.productKey), skuId: String(item.skuId), stockQty, threshold,
          state: state === "sold_out" || state === "low" ? state : "unknown" as const, sourceAt: null };
      }), interpretation: "verified_read_only_inventory_source" } };
};

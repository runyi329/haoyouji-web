import { recordMibanInventoryOrderAuditInTransaction } from "./miban-inventory-order-audit";
import type { MibanInventoryTransaction, MibanLimitedStockLine } from "./miban-inventory-safety";

async function rows(db: MibanInventoryTransaction, sql: string, values: any[]): Promise<any[]> {
  const [r] = await db.execute(sql, values);
  if (!Array.isArray(r)) throw new Error("库存订单证据读取异常");
  return r;
}
/** Existing caller transaction only. No second connection or quantity copy.
 * Unlimited stock remains -1, but a newly created order still needs a durable
 * ordered-quantity anchor for later verified returns/replacements. */
export async function recordMibanOrderStockEvidenceInTransaction(
  db: MibanInventoryTransaction, orderId: number, lines: MibanLimitedStockLine[], actorId: number,
): Promise<void> {
  const [order] = await rows(db, "SELECT userId,ingredients FROM miban_orders WHERE id=? LIMIT 1 FOR UPDATE", [orderId]);
  if (!order || Number(order.userId) !== actorId) throw new Error("库存订单买家归属不一致");
  const ingredients = typeof order.ingredients === "string" ? JSON.parse(order.ingredients) : order.ingredients;
  if (!Array.isArray(ingredients)) throw new Error("库存订单冻结商品缺失");
  const seen = new Set<string>();
  for (const line of [...lines].sort((a, b) => `${a.productKey}:${a.skuId}`.localeCompare(`${b.productKey}:${b.skuId}`))) {
    const key = `${line.productKey}:${line.skuId}`;
    const matched = ingredients.filter(i => i.kind === "limited_product" && i.productKey === line.productKey && i.skuId === line.skuId);
    if (seen.has(key) || matched.length !== 1 || matched[0].quantity !== line.quantity || !Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new Error("库存订单逐行数量不一致");
    seen.add(key);
    const movements = await rows(db, "SELECT delta_qty FROM miban_limited_stock_movements WHERE event_type='order_deduct' AND order_id=? AND product_key=? AND sku_id=? FOR UPDATE", [orderId, line.productKey, line.skuId]);
    if (!movements.length) {
      const [stock] = await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [line.productKey, line.skuId]);
      if (!stock || Number(stock.stock_qty) !== -1 || Number(stock.is_active) !== 1) throw new Error("有限库存缺扣减证据，事务已停止");
      await db.execute("INSERT INTO miban_limited_stock_movements (product_key,sku_id,event_type,delta_qty,stock_before,stock_after,order_id,operator_user_id,note) VALUES (?,?,'order_deduct',?,-1,-1,?,?,?)", [line.productKey, line.skuId, -line.quantity, orderId, actorId, "不限量SKU实际下单数量证据；库存仍为-1"]);
    } else if (movements.length !== 1 || Number(movements[0].delta_qty) !== -line.quantity) throw new Error("库存实际扣减数量不一致");
    await auditAttributed(db, orderId, line.productKey, line.skuId, "order_deduct", actorId);
  }
}
async function auditAttributed(db: MibanInventoryTransaction, orderId: number, productKey: string, skuId: string, eventType: "order_deduct" | "cancel_restock", actorId: number | null): Promise<void> {
  const ownership = await rows(db, "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s LEFT JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE", [orderId]);
  if (!ownership.length) return; // No retrospective assignment for legacy orders.
  if (ownership.length !== 1) throw new Error("库存订单归属证据缺失");
  // Ordinary legacy/platform orders can have an explicitly unknown seller. Do
  // not fabricate supplier ownership or retrospectively assign their audit.
  if (ownership[0].scopeSupplierId == null && ownership[0].sellerSupplierId == null) return;
  if (ownership[0].scopeSupplierId == null || ownership[0].scopeSupplierId !== ownership[0].sellerSupplierId) throw new Error("库存订单卖家与作用域冲突");
  await recordMibanInventoryOrderAuditInTransaction(db, { orderId: String(orderId), productKey, skuId, eventType, actorId, note: eventType === "order_deduct" ? "原付款事务真实下单库存证据" : "原退款事务真实取消回库证据" });
}
export async function recordMibanRestockedOrderAuditInTransaction(db: MibanInventoryTransaction, orderId: number, actorId: number | null): Promise<void> {
  const movements = await rows(db, "SELECT product_key,sku_id FROM miban_limited_stock_movements WHERE event_type='cancel_restock' AND order_id=? ORDER BY product_key,sku_id FOR UPDATE", [orderId]);
  for (const movement of movements) await auditAttributed(db, orderId, String(movement.product_key), String(movement.sku_id), "cancel_restock", actorId);
}

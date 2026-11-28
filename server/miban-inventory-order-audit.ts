import { z } from "zod";
import { inventoryIdSchema, inventoryKeySchema } from "../shared/miban-inventory";
import { readMibanStockVersionInTransaction, type MibanStockExecutor } from "./miban-inventory-version";
const inputSchema = z.object({ orderId: inventoryIdSchema, productKey: inventoryKeySchema, skuId: inventoryKeySchema, eventType: z.enum(["order_deduct", "cancel_restock"]), actorId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(), note: z.string().trim().min(1).max(500) }).strict();
/** Call AFTER original movement + seller/scope evidence are saved in same order
 * transaction. Never guesses historical seller or emits another stock movement. */
export async function recordMibanInventoryOrderAuditInTransaction(db: MibanStockExecutor, raw: z.infer<typeof inputSchema>): Promise<void> {
  const input = inputSchema.parse(raw);
  const [ownership] = await db.execute("SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE", [input.orderId]);
  if (!Array.isArray(ownership) || ownership.length !== 1 || ownership[0].scopeSupplierId !== ownership[0].sellerSupplierId || !inventoryIdSchema.safeParse(ownership[0].scopeSupplierId).success) throw new Error("库存订单审计缺少确定卖家归属，已停止");
  const [movements] = await db.execute("SELECT CAST(id AS CHAR) AS id,delta_qty,stock_before,stock_after FROM miban_limited_stock_movements WHERE order_id=? AND product_key=? AND sku_id=? AND event_type=? FOR UPDATE", [input.orderId, input.productKey, input.skuId, input.eventType]);
  if (!Array.isArray(movements) || movements.length !== 1 || !inventoryIdSchema.safeParse(movements[0].id).success) throw new Error("库存订单审计缺实际movement");
  const movement = movements[0];
  for (const v of [movement.delta_qty, movement.stock_before, movement.stock_after]) if (v === null || !Number.isSafeInteger(Number(v))) throw new Error("库存movement数量异常");
  const before = Number(movement.stock_before); const after = Number(movement.stock_after); const delta = Number(movement.delta_qty);
  if (before < -1 || after < -1 || before > 2147483647 || after > 2147483647 || (input.eventType === "order_deduct" ? delta >= 0 : delta <= 0) || (before !== -1 && after - before !== delta) || (before === -1 && after !== -1)) throw new Error("库存movement方向或数量守恒异常");
  const version = await readMibanStockVersionInTransaction(db, input);
  const requestId = `stock-movement:${movement.id}`;
  const [existing] = await db.execute("SELECT CAST(id AS CHAR) AS id FROM miban_inventory_audits WHERE supplier_id=? AND request_id=? AND product_key=? AND sku_id=? AND event_type=? FOR UPDATE", [ownership[0].scopeSupplierId, requestId, input.productKey, input.skuId, input.eventType]);
  if (!Array.isArray(existing)) throw new Error("库存审计读取异常");
  if (existing.length) return;
  await db.execute("INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)", [ownership[0].scopeSupplierId, input.productKey, input.skuId, input.eventType, input.actorId, requestId, JSON.stringify({ stockQty: Number(movement.stock_before) }), JSON.stringify({ stockQty: Number(movement.stock_after), version, movementId: movement.id, deltaQty: Number(movement.delta_qty) }), input.note, Date.now()]);
}

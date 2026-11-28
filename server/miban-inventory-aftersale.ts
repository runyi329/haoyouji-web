import { createHash } from "node:crypto";
import { assertD19PhysicalQuotaStock } from "../shared/miban-architecture-d19-physical-quota";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { inventoryIdSchema, inventoryKeySchema, inventoryVersionSchema } from "../shared/miban-inventory";
import { bumpMibanStockVersionInTransaction, readMibanStockVersionInTransaction, type MibanStockExecutor } from "./miban-inventory-version";
export const mibanAftersaleInventoryMovementSchema = z.object({ caseId: inventoryIdSchema, executionId: z.string().uuid().transform(v => v.toLowerCase()), orderId: inventoryIdSchema, supplierId: inventoryIdSchema, productKey: inventoryKeySchema, skuId: inventoryKeySchema, quantity: z.number().int().positive().max(2147483647), direction: z.enum(["return_sellable", "return_unsellable", "replacement_deduct"]), evidenceHash: z.string().regex(/^[a-f0-9]{64}$/), actorId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), note: z.string().trim().min(1).max(500) }).strict();
export type MibanAftersaleInventoryMovementInput = z.infer<typeof mibanAftersaleInventoryMovementSchema>;
export type MibanAftersaleInventoryProof = { verified: boolean; supplierId: string; orderId: string; productKey: string; skuId: string; direction: MibanAftersaleInventoryMovementInput["direction"]; maximumQuantity: number; evidenceHash: string };
export type MibanAftersaleInventoryVerifier = (db: MibanStockExecutor, input: MibanAftersaleInventoryMovementInput) => Promise<MibanAftersaleInventoryProof>;
async function rows(db: MibanStockExecutor, sql: string, values: any[] = []): Promise<any[]> { const [result] = await db.execute(sql, values); if (!Array.isArray(result)) throw new Error("售后库存证据SQL异常"); return result; }
const denied = (): never => { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "缺少锁内真实验收或补发证据，库存动作待核对" }); };
/** A owns role/member -> order -> case/execution locks and evidence verification.
 * No DDL, no connection, no commit, no wallet math. Default verifier FAILS CLOSED. */
export async function applyMibanAftersaleInventoryMovementInTransaction(db: MibanStockExecutor, raw: MibanAftersaleInventoryMovementInput, verifyEvidence?: MibanAftersaleInventoryVerifier): Promise<{ success: true; stockQty: number; version: string }> {
  const input = mibanAftersaleInventoryMovementSchema.parse(raw);
  if (!verifyEvidence) denied();
  const proof = await verifyEvidence!(db, input);
  if (proof?.verified !== true || proof.supplierId !== input.supplierId || proof.orderId !== input.orderId || proof.productKey !== input.productKey || proof.skuId !== input.skuId || proof.direction !== input.direction || proof.evidenceHash !== input.evidenceHash || !Number.isSafeInteger(proof.maximumQuantity) || proof.maximumQuantity < input.quantity) denied();
  const scope = await rows(db, "SELECT CAST(s.supplier_id AS CHAR) AS scopeSupplierId,CAST(v.supplier_id AS CHAR) AS sellerSupplierId FROM miban_supplier_order_scope s JOIN miban_order_sellers v ON v.order_id=s.order_id WHERE s.order_id=? FOR SHARE", [input.orderId]);
  if (scope.length !== 1 || scope[0].scopeSupplierId !== input.supplierId || scope[0].sellerSupplierId !== input.supplierId) denied();
  const deductions = await rows(db, "SELECT delta_qty FROM miban_limited_stock_movements WHERE event_type='order_deduct' AND order_id=? AND product_key=? AND sku_id=? FOR UPDATE", [input.orderId, input.productKey, input.skuId]);
  if (deductions.length !== 1) denied();
  const originalQuantity = -Number(deductions[0].delta_qty);
  if (!Number.isSafeInteger(originalQuantity) || originalQuantity <= 0) denied();
  const sku = (await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [input.productKey, input.skuId]))[0];
  if (!sku || sku.stock_qty === null || !Number.isSafeInteger(Number(sku.stock_qty)) || Number(sku.stock_qty) < -1 || Number(sku.stock_qty) > 2147483647) denied();
  const before = Number(sku.stock_qty);
  const beforeVersion = await readMibanStockVersionInTransaction(db, input);
  const inputHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const old = await rows(db, "SELECT input_hash,response_json FROM miban_inventory_aftersale_movements WHERE execution_id=? AND product_key=? AND sku_id=? AND direction=? FOR UPDATE", [input.executionId, input.productKey, input.skuId, input.direction]);
  if (old.length) { if (old.length !== 1 || old[0].input_hash !== inputHash) denied(); const result = typeof old[0].response_json === "string" ? JSON.parse(old[0].response_json) : old[0].response_json; if (result?.success !== true || !inventoryVersionSchema.safeParse(result.version).success || !Number.isSafeInteger(result.stockQty) || result.stockQty < -1 || result.stockQty > 2147483647) denied(); return result; }
  const previous = await rows(db, "SELECT direction,quantity FROM miban_inventory_aftersale_movements WHERE order_id=? AND product_key=? AND sku_id=? ORDER BY execution_id,direction FOR UPDATE", [input.orderId, input.productKey, input.skuId]);
  let returned = 0; let replacements = 0;
  for (const event of previous) {
    const quantity = Number(event.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) denied();
    if (["return_sellable", "return_unsellable"].includes(event.direction)) returned += quantity;
    else if (event.direction === "replacement_deduct") replacements += quantity;
    else denied();
    if (!Number.isSafeInteger(returned) || !Number.isSafeInteger(replacements)) denied();
  }
  if (input.direction === "replacement_deduct") { if (replacements + input.quantity > proof.maximumQuantity) denied(); }
  else if (returned + input.quantity > originalQuantity || returned + input.quantity > proof.maximumQuantity) denied();
  const cancelled = await rows(db, "SELECT id FROM miban_limited_stock_movements WHERE event_type='cancel_restock' AND order_id=? AND product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [input.orderId, input.productKey, input.skuId]);
  if (cancelled.length) denied();
  if (input.direction === "replacement_deduct" && (! [true, 1, "1"].includes(sku.is_active) || (before !== -1 && before < input.quantity))) throw new TRPCError({ code: "CONFLICT", message: "补发库存不足或已下架" });
  // Preserve legacy cancellation/return eligibility; new physical replacement must be finite.
  if (input.direction === "replacement_deduct") assertD19PhysicalQuotaStock(before);
  const delta = input.direction === "return_sellable" ? input.quantity : input.direction === "replacement_deduct" ? -input.quantity : 0;
  const after = before === -1 ? -1 : before + delta;
  if (!Number.isSafeInteger(after) || after < -1 || after > 2147483647) denied();
  let version = beforeVersion;
  if (after !== before) {
    const [result] = await db.execute("UPDATE miban_limited_sku_state SET stock_qty=? WHERE product_key=? AND sku_id=? AND stock_qty=?", [after, input.productKey, input.skuId, before]);
    if (Number(result?.affectedRows) !== 1) throw new TRPCError({ code: "CONFLICT", message: "售后库存冲突，已停止执行" });
    version = await bumpMibanStockVersionInTransaction(db, input);
  }
  const response = { success: true as const, stockQty: after, version };
  // Original movement uniqueness is order+SKU+event. Keep original events untouched;
  // each execution's durable movement lives in this idempotent sidecar and audit.
  await db.execute("INSERT INTO miban_inventory_aftersale_movements (case_id,execution_id,order_id,supplier_id,product_key,sku_id,direction,quantity,input_hash,evidence_hash,response_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [input.caseId, input.executionId, input.orderId, input.supplierId, input.productKey, input.skuId, input.direction, input.quantity, inputHash, input.evidenceHash, JSON.stringify(response)]);
  await db.execute("INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)", [input.supplierId, input.productKey, input.skuId, input.direction, input.actorId, `aftersale:${input.executionId}`, JSON.stringify({ stockQty: before, version: beforeVersion }), JSON.stringify({ ...response, quantity: input.quantity, evidenceHash: input.evidenceHash }), input.note, Date.now()]);
  return response;
}

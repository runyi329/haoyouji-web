import { TRPCError } from "@trpc/server";
import { inventoryKeySchema, inventoryVersionSchema } from "../shared/miban-inventory";
export type MibanStockExecutor = { execute(sql: string, values?: any[]): Promise<any> };
export type MibanStockIdentity = { productKey: string; skuId: string };
export type MibanStockVersionHook = (db: MibanStockExecutor, sku: MibanStockIdentity) => Promise<unknown>;
export async function readMibanStockVersionInTransaction(db: MibanStockExecutor, sku: MibanStockIdentity, locking = true): Promise<string> {
  inventoryKeySchema.parse(sku.productKey); inventoryKeySchema.parse(sku.skuId);
  const [rows] = await db.execute(`SELECT CAST(version AS CHAR) AS version FROM miban_inventory_versions WHERE product_key=? AND sku_id=?${locking ? " FOR UPDATE" : ""}`, [sku.productKey, sku.skuId]);
  if (!Array.isArray(rows)) throw new Error("库存版本读取异常");
  if (!rows.length) return "0";
  if (rows.length !== 1 || typeof rows[0].version !== "string") throw new Error("库存版本证据异常");
  return inventoryVersionSchema.parse(rows[0].version);
}
/** Caller already holds original SKU row lock. No DDL, no independent transaction. */
export async function bumpMibanStockVersionInTransaction(db: MibanStockExecutor, sku: MibanStockIdentity): Promise<string> {
  await db.execute("INSERT IGNORE INTO miban_inventory_versions (product_key,sku_id,version) VALUES (?,?,0)", [sku.productKey, sku.skuId]);
  const before = await readMibanStockVersionInTransaction(db, sku);
  if (before === "18446744073709551615") throw new Error("库存版本耗尽，已停止写入");
  const after = (BigInt(before) + BigInt(1)).toString();
  const [result] = await db.execute("UPDATE miban_inventory_versions SET version=? WHERE product_key=? AND sku_id=? AND version=?", [after, sku.productKey, sku.skuId, before]);
  if (Number(result?.affectedRows) !== 1) throw new TRPCError({ code: "CONFLICT", message: "库存版本冲突，请刷新核对，原输入已保留" });
  return after;
}

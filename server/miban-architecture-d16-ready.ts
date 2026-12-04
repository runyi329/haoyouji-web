import { isD19PhysicalQuotaSellable } from "../shared/miban-architecture-d19-physical-quota";
import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { inventoryIdSchema, inventoryVersionSchema } from "../shared/miban-inventory";
import { d16SkuScopeSchema, d16CountEvidenceSchema, d16PermitEvidenceSchema, type D16Readiness } from "../shared/miban-architecture-d16-stock-readiness";
import { readMibanStockVersionInTransaction, type MibanStockExecutor, type MibanStockIdentity } from "./miban-inventory-version";
import type { LimitedProduct, LimitedProductSku } from "../shared/miban-limited-products";
export const d16Json = (v: unknown): any => typeof v === "string" ? JSON.parse(v) : v;
export async function d16Rows(db: MibanStockExecutor, sql: string, values: any[] = []): Promise<any[]> { const [r] = await db.execute(sql, values); if (!Array.isArray(r)) throw new Error("D16库存核对读取结果异常"); return r; }
export function d16SpecificationHash(product: LimitedProduct, sku: LimitedProductSku): string {
  // Price/copy edits do not invalidate a physical count. Packaging/contents do.
  return createHash("sha256").update(JSON.stringify({ productKey: product.key, skuId: sku.id, sourceSkuId: sku.sourceSkuId ?? null, quantityPerOrder: sku.quantityPerOrder, unitLabel: sku.unitLabel, netContentText: sku.netContentText, fruitCountPerUnit: sku.fruitCountPerUnit ?? null, packagingText: sku.packagingText ?? null, compositionText: sku.compositionText ?? null })).digest("hex");
}
/** Borrowed transaction only. No DDL, independent transaction, seed or quantity copy. */
export async function readMibanD16EvidenceInTransaction(db: MibanStockExecutor, scope: { supplierId: string; productKey: string; skuId: string }, locking = true) {
  const input = d16SkuScopeSchema.parse({ storefront: "miban-limited", supplierId: scope.supplierId, productKey: scope.productKey, skuId: scope.skuId });
  let found: any[];
  try { found = await d16Rows(db, `SELECT CAST(version AS CHAR) AS version,count_json,permit_json FROM miban_d16_stock_readiness WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=?${locking ? " FOR UPDATE" : ""}`, [input.storefront, input.supplierId, input.productKey, input.skuId]); }
  catch (e: any) { if (e?.code === "ER_NO_SUCH_TABLE") return { version: "0", count: null, permit: null, missing: true }; throw e; }
  if (found.length > 1) throw new Error("D16库存核对证据重复");
  const row = found[0];
  return { version: row ? inventoryVersionSchema.parse(row.version) : "0", count: row?.count_json == null ? null : d16CountEvidenceSchema.parse(d16Json(row.count_json)), permit: row?.permit_json == null ? null : d16PermitEvidenceSchema.parse(d16Json(row.permit_json)), missing: false };
}
/** Resolves seller and SKU from current locked server catalog/series; never trusts a client supplier. */
export async function readMibanD16ReadyInTransaction(db: MibanStockExecutor, sku: MibanStockIdentity, expectedSupplierId?: string, locking = true): Promise<D16Readiness> {
  sku = { productKey: sku.productKey, skuId: sku.skuId };
  const products = await getResolvedMibanLimitedProducts(db, locking);
  const product = products.find(p => p.key === sku.productKey); const resolvedSku = product?.skus.find(s => s.id === sku.skuId);
  if (!product || !resolvedSku) throw new TRPCError({ code: "BAD_REQUEST", message: "盘点规格不属于当前商品" });
  const identity = supplierProductPermissionIdentities().find(p => p.productKey === sku.productKey);
  const series = await d16Rows(db, `SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key${locking ? " FOR UPDATE" : ""}`);
  const owner = series.filter(s => s.seriesKey === identity?.seriesKey);
  const ownerSupplierId = owner.length === 1 ? inventoryIdSchema.safeParse(owner[0].supplierId) : null;
  const supplierId = ownerSupplierId?.success ? ownerSupplierId.data : "";
  if (!supplierId || (expectedSupplierId && supplierId !== expectedSupplierId)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "库存卖家归属待核对，未开放上架或交易" });
  const suppliers = await d16Rows(db, `SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id${locking ? " FOR UPDATE" : ""}`);
  const active = suppliers.some(s => s.id === supplierId && [1, "1", true].includes(s.active));
  const states = await d16Rows(db, `SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1${locking ? " FOR UPDATE" : ""}`, [sku.productKey, sku.skuId]);
  const raw = states[0]?.stock_qty;
  const stockQty = raw == null ? null : Number(raw);
  if (stockQty !== null && (!Number.isSafeInteger(stockQty) || stockQty < -1 || stockQty > 2147483647)) throw new Error("D16可卖库存数量异常");
  const stockVersion = await readMibanStockVersionInTransaction(db, sku, locking);
  const evidence = await readMibanD16EvidenceInTransaction(db, { supplierId, ...sku }, locking);
  const result: D16Readiness = { supplierId, ...sku, evidenceVersion: evidence.version, status: "pending_check", reason: "实物库存待核对", count: evidence.count, permit: evidence.permit, stockQty, stockVersion };
  const spec = d16SpecificationHash(product, resolvedSku);
  if (!active) result.reason = "商家当前停用";
  else if (product.status !== "on_sale" || resolvedSku.active !== true) result.reason = "商品或基础规格停用，不能上架或成交";
  else if (!evidence.count || evidence.count.specificationHash !== spec) result.reason = "未盘点或实物规格变更，待核对";
  else if (stockQty === null || stockQty === 0) result.reason = stockQty === null ? "库存未配置，待核对" : "已售罄，不能上架或成交";
  else if (stockQty === -1 && (!evidence.permit?.permitted || evidence.permit.specificationHash !== spec)) result.reason = "实体不限量未经平台显式许可";
  else { result.status = stockQty === -1 ? "ready_unlimited" : "ready_finite"; result.reason = stockQty === -1 ? "已盘点且平台显式许可不限量；不证明无限实物" : "已记录盘点，按独立渠道额度销售"; }
  return result;
}
export async function assertMibanD16ReadyInTransaction(db: MibanStockExecutor, sku: MibanStockIdentity, expectedSupplierId?: string): Promise<D16Readiness> { const ready = await readMibanD16ReadyInTransaction(db, sku, expectedSupplierId); if (ready.status === "pending_check") throw new TRPCError({ code: "PRECONDITION_FAILED", message: ready.reason }); return ready; }
/** This authorizes switching *to* -1, including old platform writers. Supplier may not choose -1 even with a permit. */
export async function assertMibanD16UnlimitedWriteInTransaction(db: MibanStockExecutor, sku: MibanStockIdentity, actorId: number): Promise<void> {
  const actor = await readCurrentMibanActor(db, { id: actorId });
  if (actor.role !== "super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "商家不能自行设置实体不限量，请由平台核对许可" });
  const ready = await readMibanD16ReadyInTransaction(db, sku);
  if (!ready.count || !ready.permit?.permitted || ready.count.specificationHash !== ready.permit.specificationHash || ready.status === "pending_check") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "须先完成盘点并由平台登记有效不限量许可" });
}
/** Manual quantity changes invalidate count; buying/cancelling/accepted returns keep their real audited lifecycle. */
export async function invalidateMibanD16CountInTransaction(db: MibanStockExecutor, sku: MibanStockIdentity): Promise<void> {
  let evidence: D16Readiness;
  try { evidence = await readMibanD16ReadyInTransaction(db, sku); }
  catch (e) { if (e instanceof TRPCError && e.code === "PRECONDITION_FAILED" && e.message === "库存卖家归属待核对，未开放上架或交易") return; throw e; }
  const stored = await readMibanD16EvidenceInTransaction(db, { supplierId: evidence.supplierId, ...sku });
  if (stored.missing) return; // absent table still means pending; never read-side DDL
  if (evidence.evidenceVersion === "18446744073709551615") throw new Error("D16核对版本耗尽");
  await db.execute("UPDATE miban_d16_stock_readiness SET count_json=NULL,version=version+1 WHERE storefront=? AND supplier_id=? AND product_key=? AND sku_id=?", ["miban-limited", evidence.supplierId, sku.productKey, sku.skuId]);
}

/** Public projection exposes no staff/evidence references. SELECT-only; checkout rechecks under locks. */
export async function getMibanD16PublicAvailability(db: MibanStockExecutor): Promise<Array<{ productKey: string; skuId: string; isOnSale: boolean; stockQty: number | null; inventoryConfirmation: "pending_check" | "ready_finite" | "ready_unlimited" }>> {
  const products = await getResolvedMibanLimitedProducts(db);
  const result: Awaited<ReturnType<typeof getMibanD16PublicAvailability>> = [];
  for (const product of products) for (const sku of product.skus) {
    try {
      const ready = await readMibanD16ReadyInTransaction(db, { productKey: product.key, skuId: sku.id }, undefined, false);
      const states = await d16Rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1", [product.key, sku.id]);
      result.push({ productKey: product.key, skuId: sku.id, stockQty: ready.stockQty, inventoryConfirmation: ready.status, isOnSale: ready.status !== "pending_check" && Number(states[0]?.is_active) === 1 && ready.stockQty !== null && isD19PhysicalQuotaSellable(sku, ready.stockQty) });
    } catch (e) {
      if (e instanceof TRPCError && e.code === "PRECONDITION_FAILED") result.push({ productKey: product.key, skuId: sku.id, stockQty: null, inventoryConfirmation: "pending_check", isOnSale: false });
      else throw e;
    }
  }
  return result;
}

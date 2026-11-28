import { TRPCError } from "@trpc/server";
import type { LimitedProduct } from "../shared/miban-limited-products";
import { supplierCatalog } from "../shared/miban-supplier";
import { merchantProfileSchema, toPublicMibanSeller } from "../shared/miban-merchant";
import {
  mibanD39ReorderInput, mibanD39Price, mibanD39PriceChanged, mibanD39Specification,
  type MibanD39ReorderDraft, type MibanD39ReorderLine,
} from "../shared/miban-architecture-d39-reorder";

export interface MibanD39Executor { execute(sql: string, values?: unknown[]): Promise<unknown> }
async function rows(db: MibanD39Executor, sql: string, values: unknown[] = []): Promise<Record<string, unknown>[]> {
  const [data] = await db.execute(sql, values) as [unknown, unknown];
  if (!Array.isArray(data)) throw new Error("复购资料暂不可读取");
  return data;
}
function sourceLines(value: unknown): unknown[] {
  try { const parsed = typeof value === "string" ? JSON.parse(value) : value; return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}
function baseLine(orderId: string): MibanD39ReorderLine {
  return { sourceOrderId: orderId, productKey: null, skuId: null, productName: "原单商品", skuName: "",
    quantity: null, previousPriceCny: null, currentPriceCny: null, previousSpecification: null,
    currentSpecification: null, stockQty: null, maxPurchaseQty: null, supplierId: null,
    sellerName: null, checkoutGroupKey: null, state: "reselect", notices: [] };
}
/** SELECT only. Uses the existing catalog resolver and current identity guard on the SAME
 * executor. No durable order, address, quote, coupon, stock or wallet is copied or mutated. */
export async function readMibanD39ReorderDraftInTransaction(
  db: MibanD39Executor, actor: { id: number }, raw: unknown,
  catalogReader?: (db: MibanD39Executor) => Promise<LimitedProduct[]>, now = Date.now(),
): Promise<MibanD39ReorderDraft> {
  const input = mibanD39ReorderInput.parse(raw);
  const { readCurrentMibanActor } = await import("./miban-execution-identity");
  await readCurrentMibanActor(db, actor); // before any private data, every read/replay
  if (!Number.isSafeInteger(now) || now < 1) throw new Error("复购观察时间无效");
  const originals: Array<{ id: string; lines: unknown[] }> = [];
  for (const id of [...input.orderIds].sort()) {
    const found = await rows(db, "SELECT CAST(id AS CHAR) AS id,ingredients FROM miban_orders WHERE id=? AND userId=? LIMIT 1 FOR SHARE", [id, actor.id]);
    if (found.length !== 1 || String(found[0].id) !== id) throw new TRPCError({ code: "FORBIDDEN", message: "仅能复购本人订单" });
    originals.push({ id, lines: sourceLines(found[0].ingredients) });
  }
  const products = await (catalogReader ?? (async executor => {
    const { getResolvedMibanLimitedProducts } = await import("./miban-product-basics");
    return getResolvedMibanLimitedProducts(executor, true);
  }))(db);
  const identities = supplierCatalog(products).products;
  const result: MibanD39ReorderLine[] = [];
  for (const original of originals) {
    if (!original.lines.length) {
      result.push({ ...baseLine(original.id), notices: ["原单缺可信商品快照，请重新选择商品；不会沿用旧地址或自动付款"] });
      continue;
    }
    if (original.lines.length > 100) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "原单商品过多，请分次重新选择" });
    const seen = new Set<string>();
    for (const rawLine of original.lines) {
      const line = baseLine(original.id);
      const snapshot = rawLine && typeof rawLine === "object" ? rawLine as Record<string, unknown> : {};
      if (snapshot.kind !== "limited_product" || typeof snapshot.productKey !== "string" || typeof snapshot.skuId !== "string") {
        line.notices.push("DIY组合或无可信商品身份，必须重新选择配方、商品及数量"); result.push(line); continue;
      }
      line.productKey = snapshot.productKey; line.skuId = snapshot.skuId;
      const product = products.find(p => p.key === line.productKey);
      const sku = product?.skus.find(s => s.id === line.skuId);
      line.productName = product?.detail.title ?? "原单商品不可用"; line.skuName = sku?.name ?? "原规格不可用";
      line.quantity = Number.isSafeInteger(snapshot.quantity) && Number(snapshot.quantity) > 0 ? Number(snapshot.quantity) : null;
      line.previousPriceCny = mibanD39Price(snapshot.unitPriceCny);
      line.previousSpecification = mibanD39Specification(snapshot);
      const key = `${line.productKey}:${line.skuId}`;
      if (seen.has(key)) { line.notices.push("原单同规格重复，数量待核对，请重选"); result.push(line); continue; }
      seen.add(key);
      if (!product || !sku || !line.quantity) { line.notices.push("原商品、SKU或数量无法核验，请重新选择"); result.push(line); continue; }
      line.currentPriceCny = mibanD39Price(sku.priceCny);
      line.currentSpecification = mibanD39Specification({ skuName: sku.name, unitLabel: sku.unitLabel, netContentText: sku.netContentText, quantityPerOrder: sku.quantityPerOrder, fruitCountPerUnit: sku.fruitCountPerUnit });
      line.maxPurchaseQty = sku.maxPurchaseQty;
      if (!line.previousPriceCny) line.notices.push("原单单价未知，须复核当前单价");
      else if (line.currentPriceCny && mibanD39PriceChanged(line.previousPriceCny, line.currentPriceCny)) line.notices.push(`单价变化：¥${line.previousPriceCny} → ¥${line.currentPriceCny}`);
      if (!line.previousSpecification) line.notices.push("原单规格资料不完整，须复核当前规格");
      else if (line.previousSpecification !== line.currentSpecification) line.notices.push("规格已变化，请逐项核对当前规格，不自动替换SKU");
      if (snapshot.productBasicsVersion !== (product.productBasics?.version ?? 0)) line.notices.push("商品资料或配送规则版本变化，请复核现版");
      const identity = identities.find(p => p.productKey === product.key);
      if (!identity) { line.notices.push("无可信商品销售范围，请重新选择"); result.push(line); continue; }
      const [assignment] = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series WHERE series_key=? FOR SHARE", [identity.seriesKey]);
      if (typeof assignment?.supplierId !== "string" || !/^[1-9]\d*$/.test(assignment.supplierId)) { line.notices.push("销售商家待核验，请重新选择"); result.push(line); continue; }
      const supplierId = assignment.supplierId;
      const [supplier] = await rows(db, "SELECT active FROM miban_suppliers WHERE id=? FOR SHARE", [supplierId]);
      const [profile] = await rows(db, "SELECT version,profile_json AS profileJson,reviewed_by AS reviewedBy,reviewed_at AS reviewedAt FROM miban_merchant_profiles WHERE supplier_id=? FOR SHARE", [supplierId]);
      if (!profile) { line.notices.push("商家档案缺失，请重新选择"); result.push(line); continue; }
      const parsed = typeof profile.profileJson === "string" ? JSON.parse(profile.profileJson) : profile.profileJson;
      // Type-only bridge to the pre-existing legacy DTO. Keep actual SQL CHAR ID,
      // no Number conversion, fabricated ID or arithmetic; validator only copies it.
      const seller = toPublicMibanSeller({ supplierId: supplierId as unknown as number, profile: merchantProfileSchema.parse(parsed), version: Number(profile.version), reviewedBy: profile.reviewedBy as number | null, reviewedAt: profile.reviewedAt == null ? null : Number(profile.reviewedAt) }, Number(supplier?.active) === 1, now, product.key);
      if (seller.status !== "verified") { line.notices.push("销售商家未有效核验或已停用，请重新选择"); result.push(line); continue; }
      line.supplierId = supplierId; line.sellerName = seller.legalName;
      line.checkoutGroupKey = product.checkoutGroupKey ?? product.key;
      const [state] = await rows(db, "SELECT is_active,stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR SHARE", [product.key, sku.id]);
      if (!state || state.stock_qty == null || !Number.isSafeInteger(Number(state.stock_qty)) || Number(state.stock_qty) < -1) {
        line.notices.push("当前库存未知，请重新选择或联系平台核对"); result.push(line); continue;
      }
      line.stockQty = Number(state.stock_qty);
      line.notices.push(line.stockQty === -1 ? "当前为已声明不限量；仍须付款时核验" : `当前可售库存 ${line.stockQty} 件；未预留，付款时重新核验`);
      if (product.status !== "on_sale" || !sku.active || Number(state.is_active) !== 1 || !line.currentPriceCny || !line.currentSpecification) line.notices.push("商品或规格已下架/资料无效，请重选");
      else if (line.quantity > sku.maxPurchaseQty || (line.stockQty >= 0 && line.quantity > line.stockQty)) line.notices.push(`数量 ${line.quantity} 超过当前库存或单笔上限 ${sku.maxPurchaseQty}，请调整后重选`);
      else line.state = "ready";
      result.push(line);
    }
  }
  // A frontend grouping key must never combine current sellers; server checkout still owns split.
  const owners = new Map<string, string>();
  for (const line of result.filter(l => l.state === "ready")) {
    const previous = owners.get(line.checkoutGroupKey!);
    if (previous && previous !== line.supplierId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "同一订单分组出现不同卖家，请平台核对后重选" });
    owners.set(line.checkoutGroupKey!, line.supplierId!);
  }
  return { sourceOrderIds: input.orderIds, observedAtMs: now, lines: result, requiresAddressSelection: true, requiresNewPaymentConfirmation: true };
}

export async function getMibanD39ReorderDraft(actor: { id: number }, raw: unknown): Promise<MibanD39ReorderDraft> {
  // Sandbox preview must never fall back to the production connection.
  if (process.env.FAST_PREVIEW === "true" || process.env.NETWORK_FAIL_CLOSED === "1") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "隔离预览不读取正式复购资料" });
  const { getDbTransactionConnection } = await import("./db");
  const db = await getDbTransactionConnection();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "复购资料读取失败，请稍后重试" });
  let started = false, rollbackAttempted = false;
  try {
    await db.beginTransaction(); started = true;
    const draft = await readMibanD39ReorderDraftInTransaction(db, actor, raw);
    rollbackAttempted = true; await db.rollback();
    return draft;
  } catch (error) {
    if (started && !rollbackAttempted) await db.rollback();
    throw error;
  } finally {
    if ("release" in db && typeof db.release === "function") db.release();
    else await db.end();
  }
}

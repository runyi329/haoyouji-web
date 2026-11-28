import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import { PRODUCT_BASIC_INFORMATION_KEYS, productShippingPolicySchema } from "../shared/miban-product-basics";
import { paymentDecimalUnits, paymentUnitsText } from "../shared/miban-wallet-payment";
import { d17IdSchema, d17HistoryInputSchema, d17OrderInputSchema, type D17Audit, type D17History, type D17OrderArchive, type D17OrderLine, type D17TemplateEvidence } from "../shared/miban-architecture-d17";

export type D17Executor = { execute(sql: string, values?: any[]): Promise<any> };
export type D17Connection = D17Executor & { beginTransaction(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => void; end?: () => Promise<unknown> };
export type D17Actor = { id: number; role?: string };
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "仅内部当前授权账号或订单本人可读取对应成交资料" }); };
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const object = (v: unknown): Record<string, any> => {
  const parsed = typeof v === "string" ? JSON.parse(v) : v;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("冻结资料结构异常，须核对");
  return parsed as Record<string, any>;
};
const text = (v: unknown): string | null => typeof v === "string" && v.length <= 5000 ? v : null;
const count = (v: unknown): number | null => typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null;
const epoch = (v: unknown): number | null => v != null && /^\d+$/.test(String(v)) && Number.isSafeInteger(Number(v)) && Number(v) <= 8640000000000000 ? Number(v) : null;
const id = (v: unknown): string => d17IdSchema.parse(v);
async function rows(db: D17Executor, sql: string, values: any[] = []): Promise<any[]> {
  const [found] = await db.execute(sql, values);
  if (!Array.isArray(found)) throw new Error("审计SQL读取异常，未把故障视为空记录");
  return found;
}
/** Freeze metadata only; never downloads/opens material bytes or claims an image is immutable. */
export function captureD17TemplateEvidence(product: LimitedProduct, now = Date.now()): D17TemplateEvidence {
  const template = mibanLimitedProducts.find(p => p.key === product.key);
  if (!template || epoch(now) === null) throw new Error("模板或冻结时间无效");
  const { productBasics: _basics, ...base } = template;
  return { format: "sha256-reference-only-v1", templateDigest: digest(base),
    materialReferencesDigest: digest({ card: product.card.image, detail: { heroImages: product.detail.heroImages, heroBackgroundImage: product.detail.heroBackgroundImage, productImage: product.detail.productImage, detailImage: product.detail.detailImage, detailImages: product.detail.detailImages, storySections: product.detail.storySections }, skus: product.skus.map(s => ({ id: s.id, sourceSkuId: s.sourceSkuId, image: s.image, heroImages: s.heroImages, detailImage: s.detailImage, detailImages: s.detailImages })) }),
    capturedAtMs: now, contentArchived: false };
}
function templateEvidence(v: unknown): D17TemplateEvidence | null {
  if (!v) return null;
  const e = object(v);
  if (e.format !== "sha256-reference-only-v1" || !/^[a-f0-9]{64}$/.test(e.templateDigest) || !/^[a-f0-9]{64}$/.test(e.materialReferencesDigest) || e.contentArchived !== false || epoch(e.capturedAtMs) === null) throw new Error("素材引用冻结证据异常");
  return { format: e.format, templateDigest: e.templateDigest, materialReferencesDigest: e.materialReferencesDigest, capturedAtMs: e.capturedAtMs, contentArchived: false };
}
function money(v: unknown): string | null {
  if (v == null) return null;
  // Historical JSON numeric quotes are preserved as quoted, never current catalogue or FX.
  const raw = String(v);
  if (!/^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(raw)) throw new Error("订单原币金额无效，须核对");
  return paymentUnitsText(paymentDecimalUnits(raw));
}
function info(v: unknown): Record<string, string> | null {
  if (v == null) return null;
  const obj = object(v), result: Record<string, string> = {};
  for (const key of PRODUCT_BASIC_INFORMATION_KEYS) if (obj[key] !== undefined) {
    const val = text(obj[key]); if (val === null) throw new Error("底部冻结资料异常"); result[key] = val;
  }
  return result;
}
function shipping(v: unknown): D17OrderLine["shipping"] {
  if (v == null) return null;
  const obj = object(v); const policy = productShippingPolicySchema.parse({ mode: obj.mode, coverage: obj.coverage, provinces: obj.provinces });
  const frozenText = text(obj.text); if (!frozenText) throw new Error("成交配送说明缺少冻结文本");
  return { ...policy, text: frozenText };
}
export function readD17FrozenOrderLines(ingredients: unknown): D17OrderLine[] {
  const parsed = typeof ingredients === "string" ? JSON.parse(ingredients) : ingredients;
  if (!Array.isArray(parsed) || parsed.length > 500) throw new Error("订单冻结商品行无效，须核对");
  return parsed.filter(v => v && typeof v === "object" && (v.kind === "limited_product" || typeof v.productKey === "string" || "productBasicsVersion" in v)).map(v => {
    const version = v.productBasicsVersion == null ? null : String(v.productBasicsVersion);
    if (version !== null && !/^(?:0|[1-9]\d{0,9})$/.test(version)) throw new Error("成交资料版本异常");
    const information = info(v.productInformationSnapshot), frozenShipping = shipping(v.shippingPolicySnapshot), evidence = templateEvidence(v.templateEvidence);
    const limitations: string[] = [];
    if (version === null || information === null || frozenShipping === null) limitations.push("历史底部资料或版本缺失，待核对；不使用当前商品资料补齐");
    if (!evidence) limitations.push("旧模板及素材版本未冻结，无法证明旧海报可还原，待核对");
    else limitations.push("仅保留模板与素材引用摘要，未归档图片内容，不能据此证明图片可长期还原");
    const productKey = text(v.productKey), skuId = text(v.skuId), name = text(v.name), skuName = text(v.skuName), quantity = count(v.quantity);
    const unitPriceCny = money(v.unitPriceCny), lineTotalCny = money(v.lineTotalCny);
    const quantityPerOrder = count(v.quantityPerOrder), unitLabel = text(v.unitLabel), netContentText = text(v.netContentText);
    if (!quantityPerOrder || !unitLabel || !netContentText) limitations.push("每份组成、单位或净含量未完整冻结，待核对");
    if (!productKey || !skuId || !name || !skuName || !quantity || unitPriceCny === null || lineTotalCny === null) limitations.push("成交名称、规格、数量或人民币报价快照不完整，待核对");
    return { productKey, skuId, name, skuName, quantity, quantityPerOrder, unitLabel, netContentText, productBasicsVersion: version, information, shipping: frozenShipping, unitPriceCny, lineTotalCny, templateEvidence: evidence,
      state: limitations.some(s => /待核对/.test(s)) ? "pending" as const : "frozen" as const, limitations };
  });
}
/** Retains limited-product transaction evidence even when no financial sidecar exists. */
export async function assertD17OrderEvidenceRetainedInTransaction(db: D17Executor, orderId: string): Promise<void> {
  id(orderId);
  const found = await rows(db, "SELECT ingredients FROM miban_orders WHERE id=? LIMIT 1 FOR SHARE", [orderId]);
  if (found.length !== 1) throw new Error("订单成交证据不存在或读取异常，禁止硬删");
  const parsed = typeof found[0].ingredients === "string" ? JSON.parse(found[0].ingredients) : found[0].ingredients;
  if (!Array.isArray(parsed)) throw new Error("订单成交证据异常，禁止硬删");
  if (parsed.some(v => v && typeof v === "object" && (v.kind === "limited_product" || "productKey" in v || "productBasicsVersion" in v))) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "订单含商品成交冻结证据，必须保留归档，不能直接删除" });
}
function pick(v: unknown, keys: string[]): Record<string, unknown> {
  const obj = object(v); const result: Record<string, unknown> = {};
  for (const k of keys) if (obj[k] !== undefined) result[k] = obj[k];
  return result;
}
function sanitizeAudit(v: unknown, source: string): Record<string, unknown> {
  if (source === "listing") return pick(v, ["isActive"]);
  if (source === "inventory") return pick(v, ["stockQty", "version", "movementId", "deltaQty", "threshold", "success"]);
  const obj = pick(v, ["productKey", "version", "name"]), original = object(v);
  if (original.information !== undefined) obj.information = info(original.information);
  if (original.shipping !== undefined) obj.shipping = productShippingPolicySchema.parse(original.shipping);
  if (original.skus !== undefined) {
    if (!Array.isArray(original.skus)) throw new Error("SKU审计异常");
    obj.skus = original.skus.map((s: unknown) => {
      const sku = pick(s, ["id", "sourceSkuId", "name", "subtitle", "netContentText", "quantityPerOrder", "unitLabel", "fruitCountPerUnit", "maxPurchaseQty", "active"]);
      const raw = object(s);
      if (raw.priceCny !== undefined) sku.priceCny = money(raw.priceCny);
      if (raw.marketPriceCny !== undefined) sku.marketPriceCny = money(raw.marketPriceCny);
      return sku;
    });
  }
  return obj;
}
/** Executor is the existing caller transaction; this helper never starts/commits/creates tables. */
export async function readD17HistoryInTransaction(db: D17Executor, actor: D17Actor, raw: unknown): Promise<D17History> {
  const input = d17HistoryInputSchema.parse(raw);
  const current = await readCurrentMibanActor(db, actor);
  // Minimum rollout is internal-only. Current assignment cannot confer old merchant history.
  if (current.role !== "super_admin") deny();
  const cursor = input.beforeId ? " AND id<?" : "";
  const values: any[] = input.source === "basics" || input.source === "listing" ? [input.storefront, input.productKey] : [input.productKey];
  if (input.beforeId) values.push(input.beforeId); values.push(input.limit + 1);
  const common = "CAST(id AS CHAR) AS id,product_key,sku_id,CAST(operator_id AS CHAR) AS operator_id,request_id,before_json,after_json";
  let sql: string;
  if (input.source === "basics") sql = `SELECT CAST(id AS CHAR) AS id,product_key,NULL AS sku_id,CAST(operator_id AS CHAR) AS operator_id,request_id,before_json,after_json,CAST(before_version AS CHAR) AS before_version,CAST(after_version AS CHAR) AS after_version,CAST(created_at AS CHAR) AS legacy_time FROM miban_product_basics_audits WHERE storefront=? AND product_key=?${cursor} ORDER BY id DESC LIMIT ?`;
  else if (input.source === "listing") sql = `SELECT ${common},CAST(created_at AS CHAR) AS legacy_time FROM miban_product_listing_audits WHERE storefront=? AND product_key=?${cursor} ORDER BY id DESC LIMIT ?`;
  else if (input.source === "inventory") sql = `SELECT ${common},CAST(supplier_id AS CHAR) AS supplier_id,event_type,note,observed_at_ms FROM miban_inventory_audits WHERE product_key=?${cursor} ORDER BY id DESC LIMIT ?`;
  else sql = `SELECT CAST(id AS CHAR) AS id,product_key,sku_id,CAST(operator_user_id AS CHAR) AS operator_id,event_type,stock_before,stock_after,delta_qty,note,CAST(created_at AS CHAR) AS legacy_time FROM miban_limited_stock_movements WHERE product_key=?${cursor} ORDER BY id DESC LIMIT ?`;
  const base = { actorId: String(current.id), productKey: input.productKey, source: input.source };
  let found: any[];
  try { found = await rows(db, sql, values); }
  catch (error: any) { if ((error?.code ?? error?.cause?.code) !== "ER_NO_SUCH_TABLE") throw error;
    return { ...base, availability: "unavailable", audits: [], nextBeforeId: null, message: "审计存储未就绪，历史不可推定为空；请平台核对迁移" }; }
  const audits: D17Audit[] = found.slice(0, input.limit).map(r => {
    if (r.product_key !== input.productKey) throw new Error("商品审计范围异常");
    const observedAtMs = epoch(r.observed_at_ms), legacyTime = text(r.legacy_time);
    if (r.observed_at_ms != null && observedAtMs === null) throw new Error("审计epoch时间异常");
    const before: D17Audit["before"] = input.source === "movement" ? { stockQty: r.stock_before } : sanitizeAudit(r.before_json, input.source);
    const after: D17Audit["after"] = input.source === "movement" ? { stockQty: r.stock_after, deltaQty: r.delta_qty } : sanitizeAudit(r.after_json, input.source);
    if (input.source === "basics") { before.version = String(r.before_version); after.version = String(r.after_version); }
    return { id: id(r.id), source: input.source, productKey: input.productKey, skuId: text(r.sku_id), operatorId: r.operator_id == null ? null : id(r.operator_id), requestId: text(r.request_id), supplierId: r.supplier_id == null ? null : id(r.supplier_id), eventType: text(r.event_type) ?? input.source, before, after, note: text(r.note), observedAtMs, legacyTime, timeState: observedAtMs !== null ? "epoch" : legacyTime ? "legacy_timezone_pending" : "unknown" };
  });
  return { ...base, availability: "available", audits, nextBeforeId: found.length > input.limit ? audits[audits.length - 1].id : null, message: "内部只读证据。旧DATETIME时区未核对时不转换epoch；未知操作者不推定为当前人员" };
}
export async function readD17OrderArchiveInTransaction(db: D17Executor, actor: D17Actor, raw: unknown): Promise<D17OrderArchive> {
  const input = d17OrderInputSchema.parse(raw), current = await readCurrentMibanActor(db, actor);
  // No supplier access in the minimum rollout: avoids inheriting historical ownership from catalogue.
  const found = await rows(db, "SELECT CAST(id AS CHAR) AS id,CAST(userId AS CHAR) AS user_id,ingredients,CAST(ROUND(UNIX_TIMESTAMP(createdAt)*1000) AS CHAR) AS ordered_at_ms FROM miban_orders WHERE id=? LIMIT 1 FOR SHARE", [input.orderId]);
  const order = found[0];
  if (found.length !== 1 || order.id !== input.orderId || current.role !== "super_admin" && order.user_id !== String(current.id)) deny();
  const lines = readD17FrozenOrderLines(order.ingredients);
  return { actorId: String(current.id), orderId: input.orderId, source: "order_ingredients_only", orderedAtMs: epoch(order.ordered_at_ms), lines,
    state: lines.length && lines.every(l => l.state === "frozen") ? "frozen" : "pending",
    message: "仅展示此订单成交时冻结资料；人民币字段是当时报价，不代表实际付款资产。旧资料缺失待核对，不以当前资料替换" };
}
export function createD17ArchiveService(dependencies: { connection?: () => Promise<D17Connection | null> } = {}) {
  const factory = dependencies.connection ?? (async () => { const { getDbTransactionConnection } = await import("./db"); return getDbTransactionConnection() as Promise<D17Connection | null>; });
  async function read<T>(work: (db: D17Executor) => Promise<T>): Promise<T> {
    const db = await factory(); if (!db) throw new Error("商品审计读取服务不可用");
    let begun = false, rollbackAttempted = false;
    try { await db.beginTransaction(); begun = true; const result = await work(db); rollbackAttempted = true; await db.rollback(); return result; }
    catch (error) { if (begun && !rollbackAttempted) { try { await db.rollback(); } catch (rollbackError) { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "只读事务回滚未确认，未返回成交资料", cause: new AggregateError([error, rollbackError]) }); } } throw error; }
    finally { if (db.release) db.release(); else if (db.end) await db.end(); }
  }
  return { history: (actor: D17Actor, raw: unknown) => read(db => readD17HistoryInTransaction(db, actor, raw)), orderArchive: (actor: D17Actor, raw: unknown) => read(db => readD17OrderArchiveInTransaction(db, actor, raw)) };
}

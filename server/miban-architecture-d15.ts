import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { assertMibanProductActorPermission } from "./miban-supplier-product-permissions";
import { getResolvedMibanLimitedProducts, getMibanProductBasicsReviewCatalogInTransaction, ensureMibanProductBasicsInfrastructure, type ProductBasicsActor, type ProductBasicsSqlExecutor } from "./miban-product-basics";
import { readMibanStockVersionInTransaction } from "./miban-inventory-version";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { toProductBasicsAdminRecord } from "../shared/miban-product-basics";
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import { d15SubmitSchema, d15ReviewSchema, d15SkuCheckSchema, d15HistorySchema, d15RequestStatusSchema, d15ChangesPatch, d15PhysicalEvidence, type D15Proposal, type D15History } from "../shared/miban-architecture-d15";
import { D15_DDL } from "./miban-architecture-d15-schema";
const STORE = "miban-limited";
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const json = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "当前账户无此商品权限，商家不能自批关键资料或素材库存核对" }); };
const conflict = (): never => { throw new TRPCError({ code: "CONFLICT", message: "商品、归属或库存版本已改变，请重新核对，未覆盖当前版本" }); };
async function rows(db: ProductBasicsSqlExecutor, sql: string, values: any[] = []): Promise<any[]> { const [r] = await db.execute(sql, values); if (!Array.isArray(r)) throw new Error("商品审核读取异常"); return r; }
async function close(db: any) { if (db.release) await db.release(); else if (db.end) await db.end(); }
const timestamp = () => { const value = Date.now(); if (!Number.isSafeInteger(value) || value < 0) throw new Error("审核时间无效"); return value; };
async function transaction<T>(work: (db: ProductBasicsSqlExecutor) => Promise<T>, readonly = false): Promise<T> {
  const db = await getDbTransactionConnection(); if (!db) throw new Error("商品审核服务不可用");
  let begun = false; let committing = false; let rolled = false;
  try { await db.beginTransaction(); begun = true; const r = await work(db as any); if (readonly) { rolled = true; await db.rollback(); } else { committing = true; await db.commit(); } return r; }
  catch (error) { let uncertain = false; if (begun && !rolled) try { await db.rollback(); } catch { uncertain = true; } if (committing || uncertain || rolled) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "事务结果未确认，请保留原请求编号只读核对，不要换号重复提交", cause: error }); throw error; }
  finally { await close(db); }
}
/** Every path uses role -> basics -> series/supplier/member/grant on the same executor. */
async function access(db: ProductBasicsSqlExecutor, actor: ProductBasicsActor, productKey: string, reviewing = false) {
  const current = await readCurrentMibanActor(db, actor);
  const products = await getMibanProductBasicsReviewCatalogInTransaction(db);
  await assertMibanProductActorPermission(db, current, productKey, "edit", true);
  const series = await rows(db, "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE");
  const suppliers = await rows(db, "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE");
  const members = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplierId,user_id AS userId,active FROM miban_supplier_members WHERE user_id=? ORDER BY supplier_id,user_id FOR UPDATE", [current.id]);
  const identity = supplierProductPermissionIdentities().find(p => p.productKey === productKey);
  const assigned = series.filter(s => s.seriesKey === identity?.seriesKey);
  if (assigned.length !== 1 || !suppliers.some(s => s.id === assigned[0].supplierId && Number(s.active) === 1)) deny();
  const supplierId = assigned[0].supplierId;
  if (typeof supplierId !== "string" || !/^[1-9]\d*$/.test(supplierId)) deny();
  const merchant = members.some(m => m.supplierId === supplierId && Number(m.userId) === current.id && Number(m.active) === 1);
  if (reviewing && (current.role !== "super_admin" || merchant)) deny();
  const product = products.find(p => p.key === productKey); if (!product) deny();
  return { current, product: product!, supplierId, canReview: current.role === "super_admin" && !merchant };
}
async function prepare(actor: ProductBasicsActor, productKey: string, reviewing = false) {
  await transaction(db => access(db, actor, productKey, reviewing), true); // rollback AND release must finish before DDL
  await ensureMibanProductBasicsInfrastructure();
  const db = await getDbConnection(); if (!db) throw new Error("审核基础设施不可用");
  try { for (const ddl of D15_DDL) await db.execute(ddl, []); } finally { await close(db); }
}
async function replay(db: ProductBasicsSqlExecutor, input: any, actor: ProductBasicsActor, kind: string, supplierId: string) {
  const found = await rows(db, "SELECT product_key,input_hash,response_json,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", [STORE, actor.id, input.requestId]);
  if (!found.length) return undefined;
  if (found[0].supplier_id !== supplierId) deny();
  if (found.length !== 1 || found[0].product_key !== input.productKey || found[0].input_hash !== hash({ kind, input })) throw new TRPCError({ code: "BAD_REQUEST", message: "请求编号已用于不同参数，请核对原请求" });
  return json(found[0].response_json);
}
async function receipt(db: ProductBasicsSqlExecutor, input: any, actor: ProductBasicsActor, kind: string, response: unknown, supplierId: string) {
  await db.execute("INSERT INTO miban_d15_requests (storefront,operator_id,request_id,product_key,input_hash,response_json,created_at_ms,supplier_id) VALUES (?,?,?,?,?,?,?,?)", [STORE, actor.id, input.requestId, input.productKey, hash({ kind, input }), JSON.stringify(response), timestamp(), supplierId]);
}
function proposal(row: any): D15Proposal {
  return { id: String(row.id), productKey: row.product_key, supplierId: String(row.supplier_id), proposerId: String(row.proposer_id), expectedVersion: Number(row.expected_version), changes: json(row.changes_json), before: json(row.before_json), status: row.status, createdAtMs: Number(row.created_at_ms), reviewerId: row.reviewer_id === null ? null : String(row.reviewer_id), reviewedAtMs: row.reviewed_at_ms === null ? null : Number(row.reviewed_at_ms), note: row.note, reviewNote: row.review_note, publishedVersion: row.published_version === null ? null : Number(row.published_version) };
}
export async function submitD15Proposal(actor: ProductBasicsActor, raw: unknown) {
  const input = d15SubmitSchema.parse(raw); await prepare(actor, input.productKey);
  return transaction(async db => {
    const scope = await access(db, actor, input.productKey);
    const old = await replay(db, input, actor, "submit", scope.supplierId); if (old) return old;
    const before = toProductBasicsAdminRecord(mibanLimitedProducts.find(p => p.key === input.productKey)!, scope.product);
    if (before.version !== input.expectedVersion) conflict();
    if (input.changes.every(c => c.operation === "set" ? before.information[c.key] === c.value : before.information[c.key] === undefined)) throw new TRPCError({ code: "BAD_REQUEST", message: "没有关键资料差异" });
    const result = { success: true, proposalId: input.requestId, status: "pending", currentVersion: before.version };
    await db.execute("INSERT INTO miban_d15_proposals (id,storefront,product_key,supplier_id,proposer_id,expected_version,changes_json,before_json,status,note,created_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?)", [input.requestId, STORE, input.productKey, scope.supplierId, String(actor.id), before.version, JSON.stringify(input.changes), JSON.stringify(before.information), "pending", input.note, timestamp()]);
    await receipt(db, input, actor, "submit", result, scope.supplierId); return result;
  });
}
export async function reviewD15Proposal(actor: ProductBasicsActor, raw: unknown) {
  const input = d15ReviewSchema.parse(raw); await prepare(actor, input.productKey, true);
  return transaction(async db => {
    const scope = await access(db, actor, input.productKey, true);
    const old = await replay(db, input, actor, "review", scope.supplierId); if (old) return old;
    const found = await rows(db, "SELECT *,CAST(supplier_id AS CHAR) AS supplier_id,CAST(proposer_id AS CHAR) AS proposer_id FROM miban_d15_proposals WHERE storefront=? AND product_key=? AND id=? FOR UPDATE", [STORE, input.productKey, input.proposalId]);
    if (found.length !== 1 || found[0].supplier_id !== scope.supplierId) deny();
    const p = proposal(found[0]); if (p.proposerId === String(actor.id)) deny(); if (p.status !== "pending") conflict();
    let publishedVersion: number | null = null;
    if (input.decision === "approve") {
      if (scope.product.productBasics?.version !== p.expectedVersion) conflict();
      // The unified connector extracts the existing persistence core. No nested save/transaction.
      const basics = await import("./miban-product-basics");
      const saved = await basics.saveMibanProductBasicsInTransaction(db, actor, { storefront: "miban-limited", productKey: input.productKey, version: p.expectedVersion, requestId: input.requestId, patch: d15ChangesPatch(p.changes) }, { approvedCritical: true });
      publishedVersion = saved.version;
    }
    const status = input.decision === "approve" ? "approved" : "rejected";
    const [changed] = await db.execute("UPDATE miban_d15_proposals SET status=?,reviewer_id=?,reviewed_at_ms=?,review_note=?,published_version=? WHERE id=? AND status='pending'", [status, String(actor.id), timestamp(), input.note, publishedVersion, p.id]);
    if (Number(changed.affectedRows) !== 1) conflict();
    const result = { success: true, proposalId: p.id, status, publishedVersion };
    await receipt(db, input, actor, "review", result, scope.supplierId); return result;
  });
}
export async function checkD15Sku(actor: ProductBasicsActor, raw: unknown) {
  const input = d15SkuCheckSchema.parse(raw); await prepare(actor, input.productKey, true);
  return transaction(async db => {
    const scope = await access(db, actor, input.productKey, true);
    const sku = scope.product.skus.find(s => s.id === input.skuId && s.productBasics?.isNew);
    if (!sku) throw new TRPCError({ code: "BAD_REQUEST", message: "仅新增SKU需要此人工核对" });
    const physical = sku as typeof sku & { packagingText?: string; compositionText?: string };
    if (!physical.packagingText?.trim() || !physical.compositionText?.trim())
      throw new TRPCError({ code: "BAD_REQUEST", message: "新增SKU实际包装和组成声明待完善，不能推定核对通过" });
    const old = await replay(db, input, actor, "sku_check", scope.supplierId); if (old) return old;
    const state = (await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [input.productKey, input.skuId]))[0];
    const version = await readMibanStockVersionInTransaction(db, input);
    if (!state || !Number.isSafeInteger(Number(state.stock_qty)) || Number(state.stock_qty) < 0 || scope.product.productBasics?.version !== input.expectedVersion || Number(state.stock_qty) !== input.expectedStockQty || version !== input.expectedStockVersion) conflict();
    await db.execute("INSERT INTO miban_d15_sku_checks (storefront,product_key,sku_id,supplier_id,physical_hash,reviewer_id,reviewed_at_ms,stock_qty,stock_version,note) VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE supplier_id=VALUES(supplier_id),physical_hash=VALUES(physical_hash),reviewer_id=VALUES(reviewer_id),reviewed_at_ms=VALUES(reviewed_at_ms),stock_qty=VALUES(stock_qty),stock_version=VALUES(stock_version),note=VALUES(note)", [STORE, input.productKey, input.skuId, scope.supplierId, hash(d15PhysicalEvidence(sku!)), String(actor.id), timestamp(), input.expectedStockQty, version, input.note]);
    const result = { success: true, skuId: input.skuId, status: "checked", stockQty: input.expectedStockQty, stockVersion: version };
    await receipt(db, input, actor, "sku_check", result, scope.supplierId); return result;
  });
}
export async function getD15RequestStatus(actor: ProductBasicsActor, raw: unknown): Promise<{ status: "confirmed"; response: unknown } | { status: "unknown" }> {
  const input = d15RequestStatusSchema.parse(raw);
  return transaction(async db => {
    const scope = await access(db, actor, input.productKey);
    const found = await rows(db, "SELECT product_key,input_hash,response_json,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", [STORE, actor.id, input.requestId]);
    if (!found.length) return { status: "unknown" as const };
    if (found.length !== 1 || found[0].product_key !== input.productKey || found[0].supplier_id !== scope.supplierId) deny();
    const response = json(found[0].response_json);
    if (["approved", "rejected", "checked"].includes(response?.status) && !scope.canReview) deny();
    return { status: "confirmed" as const, response };
  }, true);
}
export async function getD15History(actor: ProductBasicsActor, raw: unknown): Promise<D15History & { pendingSkus: { skuId: string; stockQty: number | null; stockVersion: string | null; currentVersion: number }[] }> {
  const input = d15HistorySchema.parse(raw);
  return transaction(async db => {
    const scope = await access(db, actor, input.productKey);
    const found = await rows(db, "SELECT *,CAST(supplier_id AS CHAR) AS supplier_id,CAST(proposer_id AS CHAR) AS proposer_id,CAST(reviewer_id AS CHAR) AS reviewer_id FROM miban_d15_proposals WHERE storefront=? AND product_key=? AND supplier_id=? ORDER BY created_at_ms DESC,id DESC LIMIT 101", [STORE, input.productKey, scope.supplierId]);
    if (found.length > 100) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "审核历史超过100项，请平台扩展分页，未静默截断" });
    const checked = await rows(db, "SELECT sku_id,CAST(reviewer_id AS CHAR) AS reviewer_id,reviewed_at_ms,stock_qty,stock_version,note FROM miban_d15_sku_checks WHERE storefront=? AND product_key=? AND supplier_id=? ORDER BY sku_id", [STORE, input.productKey, scope.supplierId]);
    const pendingSkus = [];
    for (const sku of scope.product.skus.filter(s => s.productBasics?.isNew)) {
      const state = (await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [input.productKey, sku.id]))[0];
      pendingSkus.push({ skuId: sku.id, stockQty: state ? Number(state.stock_qty) : null, stockVersion: state ? await readMibanStockVersionInTransaction(db, { productKey: input.productKey, skuId: sku.id }) : null, currentVersion: scope.product.productBasics?.version ?? 0 });
    }
    return { actorId: String(actor.id), canReview: scope.canReview, proposals: found.map(proposal), skuChecks: checked.map(c => ({ skuId: c.sku_id, reviewerId: c.reviewer_id, reviewedAtMs: Number(c.reviewed_at_ms), stockQty: Number(c.stock_qty), stockVersion: c.stock_version, note: c.note })), pendingSkus };
  }, true);
}
/** Read-only catalog overlay. No stock mutation, table creation, or new inventory fact source. */
export async function applyD15SkuPublicationGate(db: ProductBasicsSqlExecutor, products: LimitedProduct[], locking = false): Promise<LimitedProduct[]> {
  if (!products.some(p => p.skus.some(s => s.productBasics?.isNew))) return products;
  // Basics range is already held by locking callers. Assignment locks precede new sidecars.
  const series = await rows(db, `SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key${locking ? " FOR UPDATE" : ""}`);
  if (locking) await rows(db, "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE");
  let checks: any[] = [];
  try { checks = await rows(db, `SELECT product_key,sku_id,physical_hash,CAST(supplier_id AS CHAR) AS supplier_id FROM miban_d15_sku_checks WHERE storefront=?${locking ? " FOR UPDATE" : ""}`, [STORE]); }
  catch (error: any) { if (error?.code !== "ER_NO_SUCH_TABLE") throw error; }
  const identities = supplierProductPermissionIdentities();
  return products.map(product => ({ ...product, skus: product.skus.map(sku => {
    if (!sku.productBasics?.isNew) return sku;
    const assigned = series.filter(s => s.seriesKey === identities.find(i => i.productKey === product.key)?.seriesKey);
    const valid = assigned.length === 1 && checks.some(c => c.product_key === product.key && c.sku_id === sku.id && c.supplier_id === assigned[0].supplierId && c.physical_hash === hash(d15PhysicalEvidence(sku)));
    return valid ? sku : { ...sku, active: false };
  }) }));
}

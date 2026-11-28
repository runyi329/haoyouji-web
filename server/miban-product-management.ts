import { assertD19PhysicalQuotaSellable, assertD19PhysicalQuotaStock } from "../shared/miban-architecture-d19-physical-quota";
import { createHash } from "node:crypto";
import { readyD08LimitedProductManagementTables } from "./miban-architecture-d08-runtime";
import { readyD08ProductBasics, readyD08ProductListing, readyD08ProductPermissions } from "./miban-architecture-d08-runtime";
import { TRPCError } from "@trpc/server";
import { z, ZodError } from "zod";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import {
  MIBAN_PRODUCT_BASICS_STOREFRONT as STORE, toProductBasicsAdminRecord,
  type ProductBasicsAdminRecord,
} from "../shared/miban-product-basics";
import {
  ensureMibanProductBasicsInfrastructure, getResolvedMibanLimitedProducts,
  type ProductBasicsActor, type ProductBasicsSqlExecutor,
} from "./miban-product-basics";
import {
  ensureMibanSupplierProductPermissionsInfrastructure,
  getMibanProductActorAccess, assertMibanProductActorPermission,
} from "./miban-supplier-product-permissions";
import { MIBAN_PRODUCT_LISTING_DDL } from "./miban-product-management-schema";
import { assertMibanD16ReadyInTransaction } from "./miban-architecture-d16-ready";

const identity = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/, "商品或规格ID无效");
export const productManagementCatalogSchema = z.object({
  storefront: z.literal(STORE), supplierId: z.number().int().positive().max(2147483647).optional(),
}).strict();
export const productListingInputSchema = z.object({
  storefront: z.literal(STORE), productKey: identity, skuId: identity,
  isActive: z.boolean(), expectedIsActive: z.boolean(),
  requestId: z.string().uuid().transform(value => value.toLowerCase()),
}).strict();
export const productListingSchema = productListingInputSchema;
export type ProductManagementCatalogInput = z.input<typeof productManagementCatalogSchema>;
export type ProductListingInput = z.input<typeof productListingInputSchema>;
export type ProductListingResult = { success: true; isActive: boolean; stockQty: number };
export type ProductManagementRecord = ProductBasicsAdminRecord & {
  permissions: { canEditBasics: boolean; canManageListing: boolean };
  listingSkus: { id: string; isActive: boolean; stockQty: number }[];
};

function parse<T extends z.ZodTypeAny>(schema: T, raw: unknown): z.output<T> {
  try { return schema.parse(raw); }
  catch (error) {
    throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof ZodError ? error.issues[0]?.message : "商品管理输入无效", cause: error });
  }
}
function assertActor(actor: ProductBasicsActor): void {
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id <= 0 || typeof actor.role !== "string")
    throw new TRPCError({ code: "FORBIDDEN", message: "请使用当前有效登录账号管理商品" });
}
async function rows(db: ProductBasicsSqlExecutor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  return Array.isArray(result) ? result : [];
}
async function close(db: any): Promise<void> {
  if (typeof db.release === "function") db.release();
  else if (typeof db.end === "function") await db.end();
}
async function readConnection<T>(work: (db: ProductBasicsSqlExecutor) => Promise<T>): Promise<T> {
  const db = await getDbConnection();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品管理服务暂不可用" });
  try { return await work(db as any); } finally { await close(db); }
}
const missingTable = (error: any) => (error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE";
const conflict = (): never => {
  throw new TRPCError({ code: "CONFLICT", message: "商品上下架状态已变更，请刷新后重试" });
};
const json = <T>(value: unknown): T => typeof value === "string" ? JSON.parse(value) : value as T;
let infrastructure: Promise<void> | null = null;
/** Called only AFTER listing permission preflight, always outside the mutation transaction. */
export async function ensureMibanProductListingInfrastructure(): Promise<void> {
  if (!infrastructure) infrastructure = readConnection(async db => {
    for (const ddl of MIBAN_PRODUCT_LISTING_DDL) await db.execute(ddl, []);
  }).catch(error => { infrastructure = null; throw error; });
  await infrastructure;
}

/** SELECT-only, no read-side DDL/stock seeds. Missing state is conservatively off/zero. */
export async function getMibanProductManagementCatalog(
  actor: ProductBasicsActor, raw: ProductManagementCatalogInput, executor?: ProductBasicsSqlExecutor,
): Promise<{ products: ProductManagementRecord[] }> {
  assertActor(actor);
  const input = parse(productManagementCatalogSchema, raw);
  if (!executor) {
    const db = await getDbTransactionConnection();
    if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "商品权限读取事务不可用" });
    let begun = false, rollbackAttempted = false;
    try {
      await db.beginTransaction(); begun = true;
      const result = await getMibanProductManagementCatalog(actor, input, db);
      rollbackAttempted = true; await db.rollback(); return result;
    } catch (error) {
      if (begun && !rollbackAttempted) await db.rollback();
      throw error;
    } finally { await close(db); }
  }
  const current = await readCurrentMibanActor(executor, actor);
  // Keep the shared catalog order: resolved basics first, then supplier access, then stock.
  const products = await getResolvedMibanLimitedProducts(executor);
  const access = await getMibanProductActorAccess(executor, current, { supplierId: input.supplierId, locking: false });
  const permissions = new Map(access.products.map(product => {
    const identity = product as { key?: string; productKey?: string };
    return [identity.key ?? identity.productKey, product] as const;
  }));
  const allowed = products.filter(product => {
    const permission = permissions.get(product.key);
    return permission?.canEditBasics === true || permission?.canManageListing === true;
  });
  if (!allowed.length) return { products: [] };
  let stateRows: any[];
  try {
    // Scope stock reads to authorized products; never use a caller-supplied SKU/stock value.
    stateRows = await rows(executor,
      `SELECT product_key,sku_id,is_active,stock_qty FROM miban_limited_sku_state WHERE product_key IN (${allowed.map(() => "?").join(",")}) ORDER BY product_key,sku_id`,
      allowed.map(product => product.key));
  } catch (error) {
    if (!missingTable(error)) throw error;
    stateRows = [];
  }
  const state = new Map(stateRows.map(row => [JSON.stringify([String(row.product_key), String(row.sku_id)]), row]));
  return { products: allowed.map(product => {
    const base = mibanLimitedProducts.find(template => template.key === product.key)!;
    const permission = permissions.get(product.key)!;
    return {
      ...toProductBasicsAdminRecord(base, product),
      canReviewPhysicalQuota: current.role === "super_admin",
      permissions: { canEditBasics: permission.canEditBasics === true, canManageListing: permission.canManageListing === true },
      listingSkus: product.skus.map(sku => {
        const row = state.get(JSON.stringify([product.key, sku.id]));
        return { id: sku.id, isActive: row ? Number(row.is_active) === 1 : false, stockQty: row ? Number(row.stock_qty) : 0 };
      }),
    };
  }) };
}

/** Listing-only, actor-scoped UUID idempotence. No inventory creation or stock/commission changes. */
export async function setMibanProductListing(actor: ProductBasicsActor, raw: ProductListingInput, dependencies: {
  readCurrentActor?: (db: ProductBasicsSqlExecutor, actor: { id: number }) => Promise<ProductBasicsActor>;
} = {}): Promise<ProductListingResult> {
  assertActor(actor);
  const readCurrentActor = dependencies.readCurrentActor ?? readCurrentMibanActor;
  const input = parse(productListingSchema, raw);
  const base = mibanLimitedProducts.find(product => product.key === input.productKey);
  if (!base) throw new TRPCError({ code: "BAD_REQUEST", message: "商品不存在，不可新增商品身份" });
  // Authorization must precede *all* DDL/seeds, including the legacy stock ensure.
  {
    const db = await getDbTransactionConnection();
    if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "上下架授权预检事务不可用" });
    let started = false, rollbackAttempted = false;
    try {
      await db.beginTransaction(); started = true;
      const current = await readCurrentActor(db, actor);
      await assertMibanProductActorPermission(db, current, input.productKey, "listing", true);
      rollbackAttempted = true; await db.rollback();
    } catch (error) {
      if (started && !rollbackAttempted) await db.rollback();
      throw error;
    } finally { await close(db); }
  }
  await readyD08ProductBasics();
  await readyD08ProductPermissions();
  const stockConnection = await readyD08LimitedProductManagementTables();
  try { /* Legacy infrastructure lives outside the transaction; do not operate on stock here. */ }
  finally { await close(stockConnection); }
  await readyD08ProductListing();
  const connection = await getDbTransactionConnection();
  if (!connection) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品管理服务暂不可用，未修改上下架状态" });
  const db = connection as any;
  try {
    await db.beginTransaction();
    const current = await readCurrentActor(db, actor);
    // The same first lock as basics save / checkout: the entire resolved basics range.
    const products = await getResolvedMibanLimitedProducts(db, true);
    // Re-check active supplier/member, assigned scope and capability under the helper's
    // series -> supplier -> member -> permissions locks, BEFORE any idempotent return.
    await assertMibanProductActorPermission(db, current, input.productKey, "listing", true);
    const product = products.find(item => item.key === input.productKey)!;
    const sku = product.skus.find(item => item.id === input.skuId);
    if (!sku) throw new TRPCError({ code: "BAD_REQUEST", message: "规格不属于该商品，请刷新商品目录" });
    // D16 before replay too: no cached listing approval bypasses current stock readiness.
    if (input.isActive) {
      await assertMibanD16ReadyInTransaction(db, input);
      try { assertD19PhysicalQuotaSellable(sku); }
      catch (error) { throw new TRPCError({ code: "PRECONDITION_FAILED", message: error instanceof Error ? error.message : "实物额度待平台核对", cause: error }); }
    }
    const state = (await rows(db,
      "SELECT is_active,stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE",
      [input.productKey, input.skuId]))[0];
    if (input.isActive) { try { assertD19PhysicalQuotaStock(state?.stock_qty); } catch (error) { throw new TRPCError({ code: "PRECONDITION_FAILED", message: error instanceof Error ? error.message : "实物库存待核对", cause: error }); } }
    const requestHash = createHash("sha256").update(JSON.stringify({
      productKey: input.productKey, skuId: input.skuId, isActive: input.isActive, expectedIsActive: input.expectedIsActive,
    })).digest("hex");
    const request = (await rows(db,
      "SELECT product_key,sku_id,input_hash,response_json FROM miban_product_listing_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE",
      [STORE, actor.id, input.requestId]))[0];
    if (request) {
      if (request.product_key !== input.productKey || request.sku_id !== input.skuId || request.input_hash !== requestHash)
        throw new TRPCError({ code: "BAD_REQUEST", message: "该请求编号已用于不同操作，请使用新的请求编号" });
      const response = json<ProductListingResult>(request.response_json);
      await db.commit();
      return response;
    }
    // An unconfigured SKU must never be upserted here (especially never stock=-1).
    if (!state) throw new TRPCError({ code: "BAD_REQUEST", message: "该规格尚未配置运营库存，请联系管理员补充库存" });
    const beforeIsActive = Number(state.is_active) === 1;
    const stockQty = Number(state.stock_qty);
    if (beforeIsActive !== input.expectedIsActive) conflict();
    if (input.isActive) {
      try { assertD19PhysicalQuotaSellable(sku); assertD19PhysicalQuotaStock(stockQty); }
      catch (error) { throw new TRPCError({ code: "PRECONDITION_FAILED", message: error instanceof Error ? error.message : "实物额度待平台核对", cause: error }); }
      if (product.status !== "on_sale" || sku.active !== true)
        throw new TRPCError({ code: "BAD_REQUEST", message: "商品未正式上架或基础规格已停用，请联系管理员核对商品资料" });
      if (!Number.isSafeInteger(stockQty) || stockQty < -1 || stockQty === 0)
        throw new TRPCError({ code: "BAD_REQUEST", message: "该规格库存不足或未配置，请联系管理员补充库存" });
    }
    const response: ProductListingResult = { success: true, isActive: input.isActive, stockQty };
    if (beforeIsActive !== input.isActive) {
      // Exact field allowlist. Never assign stock_qty, commission_enabled, price or identity.
      const [updated] = await db.execute(
        "UPDATE miban_limited_sku_state SET is_active=?,updated_by=? WHERE product_key=? AND sku_id=? AND is_active=?",
        [input.isActive ? 1 : 0, actor.id, input.productKey, input.skuId, input.expectedIsActive ? 1 : 0]);
      if (Number(updated.affectedRows) !== 1) conflict();
    }
    await db.execute(
      "INSERT INTO miban_product_listing_audits (storefront,product_key,sku_id,operator_id,request_id,before_json,after_json) VALUES (?,?,?,?,?,?,?)",
      [STORE, input.productKey, input.skuId, actor.id, input.requestId, JSON.stringify({ isActive: beforeIsActive }), JSON.stringify({ isActive: input.isActive })]);
    await db.execute(
      "INSERT INTO miban_product_listing_requests (storefront,operator_id,request_id,product_key,sku_id,input_hash,response_json) VALUES (?,?,?,?,?,?,?)",
      [STORE, actor.id, input.requestId, input.productKey, input.skuId, requestHash, JSON.stringify(response)]);
    await db.commit();
    return response;
  } catch (error: any) {
    try { await db.rollback(); } catch { /* preserve the original mutation failure */ }
    if (["ER_DUP_ENTRY", "ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error?.code)) conflict();
    throw error;
  } finally { await close(db); }
}

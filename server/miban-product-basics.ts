import { prepareD19PhysicalQuotaSave, assertD19UniqueAllocationKeys, redactD19PhysicalQuota } from "../shared/miban-architecture-d19-physical-quota";
import { assertD15PhysicalSkuIdentity, assertD15DirectInformation } from "../shared/miban-architecture-d15";
import { applyD15SkuPublicationGate } from "./miban-architecture-d15";
import { createHash } from "node:crypto";
import { readyD08ProductBasics } from "./miban-architecture-d08-runtime";
import { TRPCError } from "@trpc/server";
import { ZodError } from "zod";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { assertMibanProductActorPermission, readCurrentMibanProductActorInTransaction } from "./miban-supplier-product-permissions";
import { MIBAN_PRODUCT_BASICS_DDL } from "./miban-product-basics-schema";
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import { isWangkaCommerceCatalogEnabled, readWangkaProductCatalogRows } from "./wangka-products";
import {
  MIBAN_PRODUCT_BASICS_STOREFRONT as STORE, productBasicsSaveSchema, productBasicsPatchSchema,
  resolveMibanProductBasics, toProductBasicsAdminRecord, validateMibanProductBasicsPatch,
  type ProductBasicsOverride, type ProductBasicsAdminRecord, type ProductBasicsSaveInput,
} from "../shared/miban-product-basics";

export type ProductBasicsSqlExecutor = { execute(sql: string, values?: any[]): Promise<any> };
export type ProductBasicsActor = { id: number; role: string };
/** Trusted server-side adapter only; never supplied from a request/DTO. Legacy
 * fictional fixtures may inject it without changing their exact basics lock assertions. */
export type ProductBasicsDependencies = {
  readCurrentActor?: (db: ProductBasicsSqlExecutor, actor: { id: number }) => Promise<ProductBasicsActor>;
};
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const json = <T>(value: unknown): T => typeof value === "string" ? JSON.parse(value) : value as T;
const missingTable = (e: any) => (e?.code ?? e?.cause?.code) === "ER_NO_SUCH_TABLE";
const priceOverlayUnavailable = (e: any) => ["ER_NO_SUCH_TABLE", "ER_UNKNOWN_TABLE"].includes(e?.code ?? e?.cause?.code);
const conflict = (): never => { throw new TRPCError({ code: "CONFLICT", message: "商品基础资料已变更，请刷新后重新编辑或核对报价" }); };
function admin(actor: ProductBasicsActor): void {
  if (!actor || actor.role !== "super_admin" || !Number.isSafeInteger(actor.id) || actor.id <= 0)
    throw new TRPCError({ code: "FORBIDDEN", message: "仅系统超级管理员可编辑商品基础资料" });
}
function storefront(store: string): void {
  if (store !== STORE) throw new TRPCError({ code: "BAD_REQUEST", message: "基础资料仅适用于米伴限时商城" });
}
async function rows(db: ProductBasicsSqlExecutor, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  return Array.isArray(result) ? result : [];
}
async function close(db: any): Promise<void> {
  if (typeof db.release === "function") await db.release();
  else if (typeof db.end === "function") await db.end();
}
async function readConnection<T>(work: (db: ProductBasicsSqlExecutor) => Promise<T>): Promise<T> {
  const db = await getDbConnection();
  if (!db) throw new Error("数据库不可用，无法读取商品基础资料");
  try { return await work(db as any); } finally { await close(db); }
}
/** A SELECT-only authorization/catalog transaction must own one physical connection.
 * getDbConnection can be a pool facade, so it must not be used for role locking.
 * Roll back even on successful reads, and fail closed if cleanup is uncertain. */
async function readTransaction<T>(work: (db: ProductBasicsSqlExecutor) => Promise<T>): Promise<T> {
  const db = await getDbTransactionConnection();
  if (!db) throw new Error("数据库不可用，无法核验商品基础资料权限");
  let started = false;
  let rollbackAttempted = false;
  try {
    await db.beginTransaction();
    started = true;
    const result = await work(db as any);
    rollbackAttempted = true;
    await db.rollback();
    return result;
  } catch (error) {
    if (started && !rollbackAttempted) {
      try { await db.rollback(); }
      catch (rollbackError) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品权限核验事务回滚未确认，未执行保存或初始化", cause: new AggregateError([error, rollbackError]) });
      }
    }
    throw error;
  } finally { await close(db); }
}
let infrastructure: Promise<void> | null = null;
/** Caller must await BEFORE any order/wallet transaction. Does not seed or alter business rows. */
export async function ensureMibanProductBasicsInfrastructure(): Promise<void> {
  if (!infrastructure) infrastructure = readConnection(async db => {
    for (const ddl of MIBAN_PRODUCT_BASICS_DDL) await db.execute(ddl, []);
  }).catch(error => { infrastructure = null; throw error; });
  await infrastructure;
}
/** Locks the entire storefront range, including gaps; always before caller locks SKU stock. */
async function readOverrideRows(db: ProductBasicsSqlExecutor, locking = false): Promise<{ rows: any[]; missing: boolean }> {
  try {
    return {
      rows: await rows(db, `SELECT product_key,version,override_json FROM miban_product_basics WHERE storefront=? ORDER BY product_key${locking ? " FOR UPDATE" : ""}`, [STORE]),
      missing: false,
    };
  } catch (error) {
    if (missingTable(error)) return { rows: [], missing: true }; // old installations: templates only, no read-side DDL/seed
    throw error;
  }
}
function resolveRows(found: any[]): LimitedProduct[] {
  const byKey = new Map(found.map(row => [String(row.product_key), row]));
  return mibanLimitedProducts.map(base => {
    const row = byKey.get(base.key);
    if (!row) return resolveMibanProductBasics(base);
    const overlay = productBasicsPatchSchema.parse(json<ProductBasicsOverride>(row.override_json));
    // Defend persisted data as well as requests: no images, identity keys or template SKU deletion.
    const validated = validateMibanProductBasicsPatch(base, resolveMibanProductBasics(base), overlay, mibanLimitedProducts);
    const version = Number(row.version);
    if (!Number.isSafeInteger(version) || version < 1) throw new Error("商品基础资料持久化版本无效");
    return resolveMibanProductBasics(base, validated, version);
  });
}

/**
 * 旺咔商品主档是旺咔品牌商品的唯一价格来源。米伴限时目录只覆盖展示资料，
 * 价格必须在读取时叠加 commerce_product_skus，避免两套价格长期漂移。
 * 旧库尚未建旺咔商品表时保持模板价，不影响其他品牌的米伴商品。
 */
export async function applyWangkaSkuPrices(
  db: ProductBasicsSqlExecutor,
  products: LimitedProduct[]
): Promise<LimitedProduct[]> {
  const wangkaKeys = products
    .filter(product => product.brand === "旺咔")
    .map(product => product.key);
  if (!wangkaKeys.length) return products;

  let found: any[];
  try {
    found = await rows(
      db,
      `SELECT s.product_key, s.sku_id, s.price_cny
       FROM commerce_product_skus s
       JOIN commerce_product_master m ON m.product_key = s.product_key
       WHERE m.brand_store_key = 'wangka'
         AND s.product_key IN (${wangkaKeys.map(() => "?").join(",")})`,
      wangkaKeys
    );
  } catch (error) {
    if (priceOverlayUnavailable(error)) return products;
    throw error;
  }

  const prices = new Map(
    found.map(row => [
      `${String(row.product_key)}:${String(row.sku_id)}`,
      Number(row.price_cny),
    ])
  );
  if (!prices.size) return products;

  return products.map(product => {
    if (product.brand !== "旺咔") return product;
    let changed = false;
    const skus = product.skus.map(sku => {
      const price = prices.get(`${product.key}:${sku.id}`);
      if (!Number.isFinite(price) || price <= 0 || price === sku.priceCny) return sku;
      changed = true;
      return { ...sku, priceCny: price };
    });
    return changed ? { ...product, skus } : product;
  });
}

/** 主档只统一名称、售价、上下架和图片；详情文案、分类、配送说明仍沿用米伴模板。 */
export function mergeWangkaCommerceProducts(products: LimitedProduct[], commerceProducts: LimitedProduct[]): LimitedProduct[] {
  if (!commerceProducts.length) return products;
  const sourceByKey = new Map(commerceProducts.map(product => [product.key, product]));
  const merged = products.map(base => {
    const source = sourceByKey.get(base.key);
    if (!source) return base;
    sourceByKey.delete(base.key);
    const baseSkuById = new Map(base.skus.map(sku => [sku.id, sku]));
    return {
      ...base,
      status: source.status,
      hiddenFromStorefront: source.hiddenFromStorefront,
      category: source.category || base.category,
      card: {
        ...base.card,
        title: source.card.title,
        subtitle: source.card.subtitle || base.card.subtitle,
        badge: source.card.badge || base.card.badge,
        highlights: source.card.highlights.length ? source.card.highlights : base.card.highlights,
        image: source.card.image || base.card.image,
      },
      detail: {
        ...base.detail,
        title: source.detail.title,
        subtitle: source.detail.subtitle || base.detail.subtitle,
        heroImages: source.detail.heroImages.length ? source.detail.heroImages : base.detail.heroImages,
        detailImages: source.detail.detailImages?.length ? source.detail.detailImages : base.detail.detailImages,
        productImage: source.detail.productImage || base.detail.productImage,
      },
      skus: source.skus.map(sourceSku => {
        const baseSku = baseSkuById.get(sourceSku.id);
        if (!baseSku) return sourceSku;
        return {
          ...baseSku,
          name: sourceSku.name,
          subtitle: sourceSku.subtitle || baseSku.subtitle,
          priceCny: sourceSku.priceCny,
          maxPurchaseQty: sourceSku.maxPurchaseQty || baseSku.maxPurchaseQty,
          unitLabel: sourceSku.unitLabel || baseSku.unitLabel,
          netContentText: sourceSku.netContentText || baseSku.netContentText,
          image: sourceSku.image || baseSku.image,
          active: sourceSku.active,
        };
      }),
    };
  });
  // 旺咔后台新上架、模板尚未收录的商品追加在末尾，至少先在米伴/代理目录可见。
  return [...merged, ...Array.from(sourceByKey.values())];
}

async function applyWangkaCommerceOverlay(db: ProductBasicsSqlExecutor, products: LimitedProduct[]): Promise<LimitedProduct[]> {
  if (!isWangkaCommerceCatalogEnabled()) return products;
  try {
    return mergeWangkaCommerceProducts(products, await readWangkaProductCatalogRows(db, { includeAll: true }));
  } catch (error) {
    if (missingTable(error)) return products;
    throw error;
  }
}

/** 米伴后台改名称/上下架时回写同一份旺咔主档；售价由 syncWangkaSkuPrices 做 CAS 回写。 */
async function syncWangkaCommerceFromBasics(db: ProductBasicsSqlExecutor, productKey: string, record: ProductBasicsAdminRecord): Promise<void> {
  if (!isWangkaCommerceCatalogEnabled()) return;
  try {
    const [masterResult] = await db.execute("SELECT brand_store_key,title,image_url FROM commerce_product_master WHERE product_key=? LIMIT 1", [productKey]);
    const master = (Array.isArray(masterResult) ? masterResult : [])[0] as any;
    if (!master || master.brand_store_key !== "wangka") return;
    const [skuResult] = await db.execute("SELECT sku_id,name,is_active FROM commerce_product_skus WHERE product_key=? ORDER BY sort_order,id", [productKey]);
    const currentSkus = new Map((Array.isArray(skuResult) ? skuResult : []).map((row: any) => [String(row.sku_id), row]));
    let changed = String(master.title ?? "") !== record.name;
    for (let index = 0; index < record.skus.length; index += 1) {
      const sku = record.skus[index];
      const current = currentSkus.get(sku.id) as any;
      if (!current) {
        // 新增规格只允许在旺咔后台操作；此处仅做防御，正常保存会先被 syncWangkaSkuPrices 拒绝。
        throw new TRPCError({ code: "BAD_REQUEST", message: "旺咔商品新增规格请在旺咔后台操作" });
      }
      if (String(current.name ?? "") !== sku.name || Number(current.is_active) !== (sku.active ? 1 : 0)) {
        changed = true;
        await db.execute(
          "UPDATE commerce_product_skus SET name=?,is_active=?,sort_order=? WHERE product_key=? AND sku_id=?",
          [sku.name, sku.active ? 1 : 0, index, productKey, sku.id]
        );
      }
    }
    if (changed) {
      await db.execute("UPDATE commerce_product_master SET title=?,version=version+1 WHERE product_key=?", [record.name, productKey]);
    }
  } catch (error) {
    if (missingTable(error)) return;
    throw error;
  }
}
/** Internal current-authorized review only: same raw canonical rows, not a second catalog.
 * Pending new SKUs must remain visible to the independent reviewer who can approve them. */
export async function getMibanProductBasicsReviewCatalogInTransaction(db: ProductBasicsSqlExecutor): Promise<LimitedProduct[]> {
  const found = await readOverrideRows(db, true);
  const products = resolveRows(found.rows);
  return found.missing ? products : applyWangkaCommerceOverlay(db, products);
}
/** No DDL/seed, no stock queries: all consumers share this source, then apply stock operations separately. */
export async function getResolvedMibanLimitedProducts(executor?: ProductBasicsSqlExecutor, locking = false): Promise<LimitedProduct[]> {
  if (!executor) {
    if (locking) throw new Error("锁定商品基础资料须传入既有事务执行器");
    return readConnection(db => getResolvedMibanLimitedProducts(db));
  }
  const found = await readOverrideRows(executor, locking);
  const products = resolveRows(found.rows);
  const resolved = found.missing ? products : await applyWangkaCommerceOverlay(executor, products);
  return applyD15SkuPublicationGate(executor, resolved, locking);
}
export async function getResolvedMibanLimitedProduct(key: string, executor?: ProductBasicsSqlExecutor, locking = false): Promise<LimitedProduct | undefined> {
  return (await getResolvedMibanLimitedProducts(executor, locking)).find(p => p.key === key);
}
export async function getMibanProductBasicsCatalog(store = STORE, executor?: ProductBasicsSqlExecutor): Promise<{ products: LimitedProduct[]; revision: string }> {
  storefront(store);
  const products = (await getResolvedMibanLimitedProducts(executor)).filter(p => p.status !== "draft" || p.publicPreview);
  return { products: products.map(redactD19PhysicalQuota), revision: hash(products) };
}
export async function getMibanProductBasicsAdminCatalog(actor: ProductBasicsActor, store = STORE, executor?: ProductBasicsSqlExecutor): Promise<{ products: ProductBasicsAdminRecord[] }> {
  storefront(store);
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id <= 0)
    throw new TRPCError({ code: "FORBIDDEN", message: "仅系统超级管理员可编辑商品基础资料" });
  // An explicit executor belongs to the caller's existing physical transaction;
  // otherwise own a SELECT-only transaction. No role decision comes from ctx.role.
  if (!executor) return readTransaction(db => getMibanProductBasicsAdminCatalog(actor, store, db));
  const current = await readCurrentMibanProductActorInTransaction(executor, actor);
  admin(current);
  const products = await getResolvedMibanLimitedProducts(executor);
  const baseByKey = new Map(mibanLimitedProducts.map(product => [product.key, product]));
  return { products: products.map(p => ({ ...toProductBasicsAdminRecord(baseByKey.get(p.key) ?? p, p), canReviewPhysicalQuota: true })) };
}
function businessSnapshot(record: ProductBasicsAdminRecord) {
  const { baseProduct: _baseProduct, ...snapshot } = record;
  return snapshot;
}
/** 旺咔商品的售价只有一个来源：commerce_product_skus。米伴侧改价时直接写回
 * 旺咔主表，不把价格另存到 miban_product_basics，避免两套价格再次漂移。
 * current 必须是叠加旺咔主档后的当前生效目录，CAS 旧价可防止并发覆盖。 */
export async function syncWangkaSkuPrices(
  db: ProductBasicsSqlExecutor,
  base: LimitedProduct,
  current: LimitedProduct,
  skus: ProductBasicsOverride["skus"],
): Promise<void> {
  if (base.brand !== "旺咔" || !skus?.length) return;
  for (const sku of skus) {
    const original = current.skus.find(item => item.id === sku.id);
    if (!original) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "旺咔商品新增规格请在旺咔后台操作" });
    }
    if (sku.priceCny === original.priceCny) continue;
    let updated: any;
    try {
      [updated] = await db.execute(
        "UPDATE commerce_product_skus SET price_cny=? WHERE product_key=? AND sku_id=? AND price_cny=?",
        [sku.priceCny, base.key, sku.id, original.priceCny],
      );
    } catch (error) {
      if (missingTable(error)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "旺咔商品主档不可用，无法同步售价" });
      }
      throw error;
    }
    if (Number(updated?.affectedRows) !== 1) {
      throw new TRPCError({ code: "CONFLICT", message: "旺咔商品价格已被其他操作更新，请刷新后重试" });
    }
  }
}

/** Dedicated non-money transaction. Actor-scoped UUID requests, store isolation and version check are atomic. */
export async function saveMibanProductBasics(actor: ProductBasicsActor, raw: ProductBasicsSaveInput, dependencies: ProductBasicsDependencies = {}): Promise<ProductBasicsAdminRecord> {
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id <= 0)
    throw new TRPCError({ code: "FORBIDDEN", message: "请使用本人已授权账户编辑商品" });
  const readCurrentActor = dependencies.readCurrentActor ?? readCurrentMibanProductActorInTransaction;
  let input: ReturnType<typeof productBasicsSaveSchema.parse>;
  try { input = productBasicsSaveSchema.parse(raw); }
  catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof ZodError ? error.issues[0]?.message : "基础资料输入无效", cause: error }); }
  const base = mibanLimitedProducts.find(p => p.key === input.productKey);
  if (!base) throw new TRPCError({ code: "BAD_REQUEST", message: "不可新增商品或修改商品身份" });
  // Read-only preflight prevents unauthorized callers from creating infrastructure.
  // Even a ctx super_admin must re-read the current role as this transaction's first lock.
  await readTransaction(async db => {
    const current = await readCurrentActor(db, actor);
    await assertMibanProductActorPermission(db, current, input.productKey, "edit", false);
    if (input.physicalQuotaReviews?.length && current.role !== "super_admin")
      throw new TRPCError({ code: "FORBIDDEN", message: "仅平台当前超级管理员可核对实物额度" });
  });
  await readyD08ProductBasics();
  const connection = await getDbTransactionConnection();
  if (!connection) throw new Error("数据库不可用，未保存商品基础资料");
  const db = connection as any;
  let started = false;
  let commitAttempted = false;
  try {
    await db.beginTransaction();
    started = true;
    const after = await saveMibanProductBasicsInTransaction(db, actor, input, {}, dependencies);
    commitAttempted = true;
    await db.commit();
    return after;
  } catch (error: any) {
    if (started) {
      try { await db.rollback(); }
      catch (rollbackError) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品保存事务回滚未确认，请核对后再操作", cause: new AggregateError([error, rollbackError]) });
      }
    }
    // A failed commit acknowledgement is not proof that the UUID/business writes
    // failed, even if rollback is acknowledged afterwards. Never report retryable CAS.
    if (commitAttempted)
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品保存提交结果未确认，请使用原请求编号核对，勿发起新操作", cause: error });
    if (["ER_DUP_ENTRY", "ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error?.code)) conflict();
    throw error;
  } finally { await close(db); }
}

/** Borrowed same executor: no DDL, connection, commit, rollback or nested save.
 * approvedCritical is a trusted internal approval flag, never present in request schemas. */
export async function saveMibanProductBasicsInTransaction(
  db: ProductBasicsSqlExecutor, actor: ProductBasicsActor, raw: ProductBasicsSaveInput,
  options: { approvedCritical?: boolean } = {}, dependencies: ProductBasicsDependencies = {},
): Promise<ProductBasicsAdminRecord> {
  const input = productBasicsSaveSchema.parse(raw);
  const readCurrentActor = dependencies.readCurrentActor ?? readCurrentMibanProductActorInTransaction;
    const currentActor = await readCurrentActor(db, actor);
    // Current role first, then the entire basics range, then scope/member/grant.
    // Never lock wallet or stock in this dedicated transaction.
    const found = await readOverrideRows(db, true);
    // Recheck current membership, assignment and grant before even returning a cached retry.
    await assertMibanProductActorPermission(db, currentActor, input.productKey, "edit", true);
    // D19 review commands are part of the ORIGINAL idempotent input, never client timestamps.
    if (input.physicalQuotaReviews?.length && currentActor.role !== "super_admin")
      throw new TRPCError({ code: "FORBIDDEN", message: "仅平台当前超级管理员可核对实物额度" });
    const requestHash = hash({ productKey: input.productKey, version: input.version, patch: input.patch,
      ...(input.physicalQuotaReviews ? { physicalQuotaReviews: input.physicalQuotaReviews } : {}) });
    const request = (await rows(db, "SELECT * FROM miban_product_basics_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", [STORE, actor.id, input.requestId]))[0];
    if (request) {
      if (request.product_key !== input.productKey || request.input_hash !== requestHash)
        throw new TRPCError({ code: "BAD_REQUEST", message: "该请求编号已用于不同操作，请使用新的请求编号" });
      const response = json<ProductBasicsAdminRecord>(request.response_json);
      return response;
    }
    const staticProducts = resolveRows(found.rows);
    const catalog = found.missing ? staticProducts : await applyWangkaCommerceOverlay(db, staticProducts);
    const current = catalog.find(p => p.key === input.productKey);
    if (!current) throw new TRPCError({ code: "BAD_REQUEST", message: "商品身份不存在" });
    const base = mibanLimitedProducts.find(p => p.key === input.productKey) ?? current;
    // 旺咔商品在米伴侧显示的是旺咔主档价格；保存前后都用生效价，避免审计和响应回退到模板价。
    const effectiveCurrent = base.brand === "旺咔" && !process.env.VITEST
      ? (await applyWangkaSkuPrices(db, [current]))[0]
      : current;
    const before = toProductBasicsAdminRecord(base, effectiveCurrent);
    try {
      assertD15PhysicalSkuIdentity(before, input.patch);
      if (!options.approvedCritical) assertD15DirectInformation(before, input.patch);
      else if (currentActor.role !== "super_admin") throw new Error("关键资料只能由当前平台审核人发布");
    } catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "商品变更校验失败", cause: error }); }
    if (before.version !== input.version) conflict();
    let overlay: ProductBasicsOverride;
    try {
      overlay = validateMibanProductBasicsPatch(base, current, input.patch, catalog);
      // 售价只有一个来源：按旧价 CAS 写回旺咔主档，并拒绝在米伴侧新增旺咔规格。
      await syncWangkaSkuPrices(db, base, effectiveCurrent, overlay.skus ?? current.skus);
      overlay.skus = prepareD19PhysicalQuotaSave(current.skus, overlay.skus ?? current.skus, currentActor, input.physicalQuotaReviews);
      assertD19UniqueAllocationKeys(catalog.map(product => product.key === base.key ? { key: base.key, skus: overlay.skus! } : product));
    }
    catch (error) {
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "基础资料校验失败", cause: error });
    }
    const resolvedAfter = resolveMibanProductBasics(base, overlay, before.version + 1);
    const effectiveAfter = base.brand === "旺咔" && !process.env.VITEST
      ? (await applyWangkaSkuPrices(db, [resolvedAfter]))[0]
      : resolvedAfter;
    const after = { ...toProductBasicsAdminRecord(base, effectiveAfter), canReviewPhysicalQuota: currentActor.role === "super_admin" };
    if (before.version === 0) {
      await db.execute("INSERT INTO miban_product_basics (storefront,product_key,version,override_json,operator_id) VALUES (?,?,?,?,?)", [STORE, base.key, after.version, JSON.stringify(overlay), actor.id]);
    } else {
      const [updated] = await db.execute("UPDATE miban_product_basics SET version=?,override_json=?,operator_id=?,updated_at=NOW() WHERE storefront=? AND product_key=? AND version=?", [after.version, JSON.stringify(overlay), actor.id, STORE, base.key, before.version]);
      if (Number(updated.affectedRows) !== 1) conflict();
    }
    await db.execute("INSERT INTO miban_product_basics_audits (storefront,product_key,operator_id,request_id,before_version,after_version,before_json,after_json) VALUES (?,?,?,?,?,?,?,?)", [STORE, base.key, actor.id, input.requestId, before.version, after.version, JSON.stringify(businessSnapshot(before)), JSON.stringify(businessSnapshot(after))]);
    await db.execute("INSERT INTO miban_product_basics_requests (storefront,operator_id,request_id,product_key,input_hash,response_json) VALUES (?,?,?,?,?,?)", [STORE, actor.id, input.requestId, base.key, requestHash, JSON.stringify(after)]);
    await syncWangkaCommerceFromBasics(db, base.key, after);
    return after;
}

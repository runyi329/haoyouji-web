/**
 * 奢贝美容院（设备版）商品主档。
 *
 * 与米伴精选、旺咔共用同一套统一商品库：
 *  - commerce_product_master / commerce_product_skus 存商品与规格；
 *  - miban_limited_sku_state 存库存，全平台同一份口径；
 *  - commerce_product_audits 记录上架、改价、上下架操作。
 * brand_store_key='beauty' 区分奢贝自营商品，米伴目录按品牌过滤，不会串到其他商城。
 * 旧表 merchant_products(ownerMerchantId=2) 在启动时一次性迁入主档，旧数据只读保留。
 */
import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { ensureWangkaProductSchema } from "./wangka-products";

type DbConn = any;

export const BEAUTY_BRAND_KEY = "beauty";
export const BEAUTY_BRAND_LABEL = "奢贝";
export const BEAUTY_DEFAULT_CATEGORY = "美容养护";
export const BEAUTY_LEGACY_MERCHANT_ID = 2;
export const BEAUTY_ORDER_STORE_KEY = "beauty";

const BEAUTY_STATUSES = ["on_sale", "off_sale"] as const;
export type BeautyProductStatus = (typeof BEAUTY_STATUSES)[number];

export type BeautySkuInput = {
  skuId?: string;
  name: string;
  spec?: string;
  priceCny: number;
  stockQty?: number;
  preserveStock?: boolean;
  maxPurchaseQty?: number;
  unitLabel?: string;
  isActive?: boolean;
};

export type BeautyProductInput = {
  title: string;
  subtitle?: string;
  category?: string;
  badge?: string;
  highlights?: string[];
  imageUrl: string;
  detailImages?: string[];
  description?: string;
  skus: BeautySkuInput[];
  status?: BeautyProductStatus;
};

export type BeautyProductActor = { id: number | null; label: string };

export type BeautySkuView = {
  skuId: string;
  name: string;
  spec: string;
  priceCny: number;
  stockQty: number;
  maxPurchaseQty: number;
  unitLabel: string;
  isActive: boolean;
  imageUrl: string;
};

export type BeautyProductView = {
  id: number;
  productKey: string;
  name: string;
  subtitle: string;
  category: string;
  badge: string;
  highlights: string[];
  imageUrl: string;
  detailImages: string[];
  description: string;
  status: string;
  version: number;
  price: number;
  minPrice: number;
  maxPrice: number;
  stock: number;
  specification: string;
  skus: BeautySkuView[];
  createdAt: any;
  updatedAt: any;
};

const rowsOf = (rows: any): any[] => (Array.isArray(rows) ? rows : []);
const int = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;
const money = (value: unknown) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
const text = (value: unknown) => String(value ?? "").trim();

function parseJson(value: unknown): any {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
}

function jsonArray(value: unknown): string[] {
  const parsed = parseJson(value);
  return Array.isArray(parsed) ? parsed.map((item) => String(item || "").trim()).filter(Boolean) : [];
}

function normalizeStatus(value: unknown): BeautyProductStatus {
  return String(value || "") === "on_sale" ? "on_sale" : "off_sale";
}

function newProductKey(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24);
  const rand = crypto.randomBytes(4).toString("hex");
  return `${BEAUTY_BRAND_KEY}-${slug || "item"}-${rand}`.slice(0, 80);
}

function newSkuId(): string {
  return `s${crypto.randomBytes(4).toString("hex")}`;
}

function assertSkuInput(skus: BeautySkuInput[]): void {
  if (!skus.length) throw new TRPCError({ code: "BAD_REQUEST", message: "至少需要一个规格" });
  const seen = new Set<string>();
  for (const sku of skus) {
    if (!text(sku.name)) throw new TRPCError({ code: "BAD_REQUEST", message: "规格名称不能为空" });
    const price = Number(sku.priceCny);
    if (!Number.isFinite(price) || price <= 0 || price > 9999999) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `${sku.name} 的售价无效` });
    }
    if (sku.skuId) {
      if (seen.has(sku.skuId)) throw new TRPCError({ code: "BAD_REQUEST", message: "规格编号重复" });
      seen.add(sku.skuId);
    }
  }
}

async function rows(conn: DbConn, sql: string, params: any[] = []): Promise<any[]> {
  const [result] = await conn.execute(sql, params);
  return rowsOf(result);
}

async function execute(conn: DbConn, sql: string, params: any[] = []): Promise<any> {
  const [result] = await conn.execute(sql, params);
  return result;
}

async function audit(conn: DbConn, productKey: string, actor: BeautyProductActor, action: string, before: any, after: any) {
  await execute(
    conn,
    `INSERT INTO commerce_product_audits (product_key, actor_user_id, actor_store_key, action, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [productKey, actor.id, BEAUTY_BRAND_KEY, action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]
  );
}

/** 旧商家商品表是否可用；不可用时跳过迁移，不影响新主档。 */
async function tableExists(conn: DbConn, name: string): Promise<boolean> {
  const found = await rows(
    conn,
    `SELECT 1 FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? LIMIT 1`,
    [name]
  );
  return found.length > 0;
}

function legacyCategoryOf(name: string, subtitle: string): string {
  const all = `${name}${subtitle}`;
  if (all.includes("红光")) return "红光养护";
  if (all.includes("私定") || all.includes("私人定制")) return "私享定制";
  return BEAUTY_DEFAULT_CATEGORY;
}

async function migrateLegacyMerchantProducts(conn: DbConn): Promise<number> {
  if (!(await tableExists(conn, "merchant_products"))) return 0;
  const legacy = await rows(
    conn,
    `SELECT id, name, subtitle, description, mainImageUrl, thumbnailUrl, imageUrls, basePrice, stock, status, sortOrder, unit
       FROM merchant_products WHERE ownerMerchantId=? ORDER BY sortOrder, id`,
    [BEAUTY_LEGACY_MERCHANT_ID]
  );
  if (!legacy.length) return 0;
  const keys = legacy.map((row) => `beauty-legacy-${int(row.id)}`);
  const existing = new Set(
    (await rows(
      conn,
      `SELECT product_key FROM commerce_product_master WHERE product_key IN (${keys.map(() => "?").join(",")})`,
      keys
    )).map((row) => String(row.product_key))
  );
  let migrated = 0;
  for (const row of legacy) {
    const productKey = `beauty-legacy-${int(row.id)}`;
    if (existing.has(productKey)) continue;
    const status = String(row.status || "") === "active" ? "on_sale" : "off_sale";
    const images = jsonArray(row.imageUrls);
    const mainImage = text(row.mainImageUrl) || text(row.thumbnailUrl) || images[0] || "";
    const detailImages = images.length ? images : mainImage ? [mainImage] : [];
    const name = text(row.name) || "奢贝商品";
    const subtitle = text(row.subtitle);
    await execute(
      conn,
      `INSERT IGNORE INTO commerce_product_master
        (product_key, brand_store_key, brand_label, title, subtitle, category, badge, highlights_json,
         image_url, detail_images_json, description, shipping_mode, agent_scope, status, source, created_by, reviewed_by, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, '', '[]', ?, ?, ?, 'inherit', 'all_agents', ?, 'beauty_legacy', NULL, NULL, NULL)`,
      [
        productKey,
        BEAUTY_BRAND_KEY,
        BEAUTY_BRAND_LABEL,
        name.slice(0, 120),
        subtitle.slice(0, 300),
        legacyCategoryOf(name, subtitle),
        mainImage,
        JSON.stringify(detailImages),
        String(row.description || ""),
        status,
      ]
    );
    await execute(
      conn,
      `INSERT IGNORE INTO commerce_product_skus
        (product_key, sku_id, name, spec, price_cny, max_purchase_qty, unit_label, net_content_text, image_url, is_active, sort_order)
       VALUES (?, 'default', ?, ?, ?, 20, ?, '', ?, ?, 0)`,
      [
        productKey,
        (subtitle || "标准规格").slice(0, 100),
        subtitle.slice(0, 200),
        money(row.basePrice),
        text(row.unit).slice(0, 16) || "次",
        mainImage,
        status === "on_sale" ? 1 : 0,
      ]
    );
    await execute(
      conn,
      `INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
       VALUES (?, 'default', ?, ?)`,
      [productKey, status === "on_sale" ? 1 : 0, Math.max(0, int(row.stock))]
    );
    await audit(conn, productKey, { id: null, label: "system" }, "legacy_migrate", null, { legacyMerchantProductId: int(row.id), status });
    migrated += 1;
  }
  return migrated;
}

let catalogPromise: Promise<void> | null = null;

/** 启动或首次访问时确保统一商品库可用，并完成旧商品迁移（幂等）。 */
export async function ensureBeautyCommerceCatalog(conn?: DbConn): Promise<void> {
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const ownsConnection = !conn;
      const target: DbConn = conn ?? (await (await import("./db")).getDbConnection());
      if (!target) throw new Error("数据库连接失败，无法初始化奢贝商品主档");
      try {
        await ensureWangkaProductSchema(target);
        const migrated = await migrateLegacyMerchantProducts(target);
        if (migrated > 0) console.log(`[奢贝商品主档] 已迁入旧商品 ${migrated} 个`);
      } finally {
        if (ownsConnection) { try { await target.end(); } catch { /* ignore */ } }
      }
    })().catch((error) => {
      catalogPromise = null;
      throw error;
    });
  }
  return catalogPromise;
}

async function readStockMap(conn: DbConn, productKeys: string[]) {
  const map = new Map<string, { stockQty: number; isActive: boolean }>();
  if (!productKeys.length) return map;
  const found = await rows(
    conn,
    `SELECT product_key, sku_id, stock_qty, is_active FROM miban_limited_sku_state WHERE product_key IN (${productKeys.map(() => "?").join(",")})`,
    productKeys
  );
  for (const row of found) {
    map.set(`${row.product_key}:${row.sku_id}`, {
      stockQty: Math.max(0, int(row.stock_qty)),
      isActive: int(row.is_active) === 1,
    });
  }
  return map;
}

function toProductView(
  master: any,
  skuRows: any[],
  stock: Map<string, { stockQty: number; isActive: boolean }>
): BeautyProductView {
  const productKey = String(master.product_key);
  const skus: BeautySkuView[] = skuRows.map((sku) => {
    const state = stock.get(`${productKey}:${sku.sku_id}`);
    return {
      skuId: String(sku.sku_id),
      name: String(sku.name || ""),
      spec: String(sku.spec || ""),
      priceCny: money(sku.price_cny),
      stockQty: state?.stockQty ?? 0,
      maxPurchaseQty: Math.max(1, int(sku.max_purchase_qty) || 20),
      unitLabel: String(sku.unit_label || "件"),
      isActive: int(sku.is_active) === 1 && (state ? state.isActive : true),
      imageUrl: String(sku.image_url || master.image_url || ""),
    };
  });
  const priced = skus.filter((sku) => sku.isActive);
  const prices = (priced.length ? priced : skus).map((sku) => sku.priceCny).filter((value) => value > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const detailImages = jsonArray(master.detail_images_json);
  return {
    id: int(master.id),
    productKey,
    name: String(master.title || ""),
    subtitle: String(master.subtitle || ""),
    category: String(master.category || BEAUTY_DEFAULT_CATEGORY),
    badge: String(master.badge || ""),
    highlights: jsonArray(master.highlights_json),
    imageUrl: String(master.image_url || ""),
    detailImages: detailImages.length ? detailImages : master.image_url ? [String(master.image_url)] : [],
    description: String(master.description || ""),
    status: normalizeStatus(master.status),
    version: int(master.version) || 1,
    price: minPrice,
    minPrice,
    maxPrice,
    stock: priced.reduce((sum, sku) => sum + sku.stockQty, 0),
    specification: skus[0]?.spec || "",
    skus,
    createdAt: master.created_at,
    updatedAt: master.updated_at,
  };
}

async function readSkus(conn: DbConn, productKeys: string[]) {
  const map = new Map<string, any[]>();
  if (!productKeys.length) return map;
  const found = await rows(
    conn,
    `SELECT * FROM commerce_product_skus WHERE product_key IN (${productKeys.map(() => "?").join(",")}) ORDER BY sort_order, id`,
    productKeys
  );
  for (const row of found) {
    const list = map.get(String(row.product_key)) || [];
    list.push(row);
    map.set(String(row.product_key), list);
  }
  return map;
}

async function readBeautyMasters(conn: DbConn, options: { includeAll?: boolean; productKey?: string } = {}): Promise<any[]> {
  const params: any[] = [BEAUTY_BRAND_KEY];
  let where = "brand_store_key=?";
  if (!options.includeAll) where += " AND status='on_sale'";
  if (options.productKey) { where += " AND product_key=?"; params.push(options.productKey); }
  return rows(conn, `SELECT * FROM commerce_product_master WHERE ${where} ORDER BY id ASC`, params);
}

async function buildViews(conn: DbConn, masters: any[]): Promise<BeautyProductView[]> {
  const keys = masters.map((row) => String(row.product_key));
  const skus = await readSkus(conn, keys);
  const stock = await readStockMap(conn, keys);
  return masters.map((row) => toProductView(row, skus.get(String(row.product_key)) || [], stock));
}

/** 设备版商城前台商品：只返回已上架且至少一个可售规格。 */
export async function listBeautyStorefrontProducts(conn: DbConn, filters: { category?: string } = {}): Promise<BeautyProductView[]> {
  await ensureBeautyCommerceCatalog(conn);
  const masters = await readBeautyMasters(conn);
  const views = await buildViews(conn, masters);
  return views
    .filter((view) => view.skus.some((sku) => sku.isActive))
    .filter((view) => !filters.category || view.category === filters.category);
}

export async function getBeautyStorefrontProduct(
  conn: DbConn,
  input: { id?: number; productKey?: string }
): Promise<BeautyProductView | null> {
  await ensureBeautyCommerceCatalog(conn);
  const masters = await readBeautyMasters(conn, { productKey: input.productKey });
  let master = masters.find((row) => (input.productKey && String(row.product_key) === input.productKey)
    || (!input.productKey && input.id && int(row.id) === input.id));
  // 旧版收藏存的是 merchant_products.id（如 beauty:4），迁移后对应 beauty-legacy-4。
  if (!master && !input.productKey && input.id && int(input.id) > 0) {
    const legacyKey = `beauty-legacy-${int(input.id)}`;
    master = (await readBeautyMasters(conn, { productKey: legacyKey }))
      .find((row) => String(row.product_key) === legacyKey);
  }
  if (!master) return null;
  const [view] = await buildViews(conn, [master]);
  if (!view || view.status !== "on_sale") return null;
  return view;
}

export async function listBeautyCategories(conn: DbConn): Promise<Array<{ name: string; count: number }>> {
  const products = await listBeautyStorefrontProducts(conn);
  const counter = new Map<string, number>();
  for (const product of products) counter.set(product.category, (counter.get(product.category) || 0) + 1);
  return [...counter.entries()].map(([name, count]) => ({ name, count }));
}

export async function listBeautyAdminProducts(conn: DbConn): Promise<BeautyProductView[]> {
  await ensureBeautyCommerceCatalog(conn);
  const masters = await readBeautyMasters(conn, { includeAll: true });
  return buildViews(conn, masters);
}

export async function createBeautyProduct(conn: DbConn, actor: BeautyProductActor, input: BeautyProductInput): Promise<{ productKey: string; status: string }> {
  await ensureBeautyCommerceCatalog(conn);
  if (!text(input.title)) throw new TRPCError({ code: "BAD_REQUEST", message: "商品名称不能为空" });
  if (!text(input.imageUrl)) throw new TRPCError({ code: "BAD_REQUEST", message: "请上传商品主图" });
  assertSkuInput(input.skus);
  const status = input.status === "on_sale" ? "on_sale" : "off_sale";
  const productKey = newProductKey(text(input.title));
  const created = await execute(
    conn,
    `INSERT INTO commerce_product_master
      (product_key, brand_store_key, brand_label, title, subtitle, category, badge, highlights_json,
       image_url, detail_images_json, description, shipping_mode, agent_scope, status, source, created_by, reviewed_by, reviewed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'inherit', 'all_agents', ?, 'beauty_admin', ?, ?, ?)`,
    [
      productKey,
      BEAUTY_BRAND_KEY,
      BEAUTY_BRAND_LABEL,
      text(input.title).slice(0, 120),
      text(input.subtitle).slice(0, 300),
      text(input.category).slice(0, 80) || BEAUTY_DEFAULT_CATEGORY,
      text(input.badge).slice(0, 60),
      JSON.stringify((input.highlights || []).map(text).filter(Boolean)),
      text(input.imageUrl),
      JSON.stringify((input.detailImages || []).map(text).filter(Boolean)),
      String(input.description || ""),
      status,
      actor.id,
      actor.id,
      status === "on_sale" ? new Date() : null,
    ]
  );
  const masterId = int((created as any)?.insertId);
  for (let index = 0; index < input.skus.length; index += 1) {
    const sku = input.skus[index];
    const skuId = text(sku.skuId) || newSkuId();
    await execute(
      conn,
      `INSERT INTO commerce_product_skus
        (product_key, sku_id, name, spec, price_cny, max_purchase_qty, unit_label, net_content_text, image_url, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productKey,
        skuId,
        text(sku.name).slice(0, 100),
        text(sku.spec).slice(0, 200),
        money(sku.priceCny),
        Math.max(1, Math.min(999, int(sku.maxPurchaseQty) || 20)),
        text(sku.unitLabel).slice(0, 16) || "件",
        text(sku.spec),
        text(sku.imageUrl) || text(input.imageUrl),
        status === "on_sale" && sku.isActive !== false ? 1 : 0,
        index,
      ]
    );
    await execute(
      conn,
      `INSERT INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE stock_qty=VALUES(stock_qty), is_active=VALUES(is_active)`,
      [productKey, skuId, status === "on_sale" && sku.isActive !== false ? 1 : 0, Math.max(0, int(sku.stockQty))]
    );
  }
  await audit(conn, productKey, actor, "create", null, { productKey, status, masterId, input });
  return { productKey, status };
}

export async function updateBeautyProduct(
  conn: DbConn,
  actor: BeautyProductActor,
  input: BeautyProductInput & { productKey: string; version: number }
): Promise<{ productKey: string; version: number }> {
  await ensureBeautyCommerceCatalog(conn);
  if (!text(input.title)) throw new TRPCError({ code: "BAD_REQUEST", message: "商品名称不能为空" });
  if (!text(input.imageUrl)) throw new TRPCError({ code: "BAD_REQUEST", message: "请上传商品主图" });
  assertSkuInput(input.skus);
  const [master] = await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1 FOR UPDATE`, [input.productKey]);
  if (!master || String(master.brand_store_key) !== BEAUTY_BRAND_KEY) {
    throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在" });
  }
  if (int(master.version) !== int(input.version)) {
    throw new TRPCError({ code: "CONFLICT", message: "商品刚被修改过，请刷新后重试" });
  }
  const status = normalizeStatus(master.status);
  const nextStatus = input.status ? (input.status === "on_sale" ? "on_sale" : "off_sale") : status;
  const [result] = await conn.execute(
    `UPDATE commerce_product_master SET title=?, subtitle=?, category=?, badge=?, highlights_json=?, image_url=?,
        detail_images_json=?, description=?, status=?, version=version+1,
        reviewed_by=CASE WHEN ?='on_sale' AND status<>'on_sale' THEN ? ELSE reviewed_by END,
        reviewed_at=CASE WHEN ?='on_sale' AND status<>'on_sale' THEN NOW() ELSE reviewed_at END
      WHERE product_key=? AND version=?`,
    [
      text(input.title).slice(0, 120),
      text(input.subtitle).slice(0, 300),
      text(input.category).slice(0, 80) || BEAUTY_DEFAULT_CATEGORY,
      text(input.badge).slice(0, 60),
      JSON.stringify((input.highlights || []).map(text).filter(Boolean)),
      text(input.imageUrl),
      JSON.stringify((input.detailImages || []).map(text).filter(Boolean)),
      String(input.description || ""),
      nextStatus,
      nextStatus,
      actor.id,
      nextStatus,
      input.productKey,
      int(input.version),
    ]
  );
  if (int((result as any)?.affectedRows) !== 1) throw new TRPCError({ code: "CONFLICT", message: "商品刚被修改过，请刷新后重试" });
  const beforeSkus = await readSkus(conn, [input.productKey]);
  const existing = new Map((beforeSkus.get(input.productKey) || []).map((sku) => [String(sku.sku_id), sku]));
  const keep = new Set<string>();
  for (let index = 0; index < input.skus.length; index += 1) {
    const sku = input.skus[index];
    const skuId = text(sku.skuId) || newSkuId();
    keep.add(skuId);
    const active = nextStatus === "on_sale" && sku.isActive !== false ? 1 : 0;
    await execute(
      conn,
      `INSERT INTO commerce_product_skus
        (product_key, sku_id, name, spec, price_cny, max_purchase_qty, unit_label, net_content_text, image_url, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), spec=VALUES(spec), price_cny=VALUES(price_cny),
         max_purchase_qty=VALUES(max_purchase_qty), unit_label=VALUES(unit_label), net_content_text=VALUES(net_content_text),
         image_url=VALUES(image_url), is_active=VALUES(is_active), sort_order=VALUES(sort_order)`,
      [
        input.productKey,
        skuId,
        text(sku.name).slice(0, 100),
        text(sku.spec).slice(0, 200),
        money(sku.priceCny),
        Math.max(1, Math.min(999, int(sku.maxPurchaseQty) || 20)),
        text(sku.unitLabel).slice(0, 16) || "件",
        text(sku.spec),
        text(sku.imageUrl) || text(input.imageUrl),
        active,
        index,
      ]
    );
    const stockQty = sku.preserveStock || sku.stockQty === undefined ? null : Math.max(0, int(sku.stockQty));
    let beforeStock: number | null = null;
    if (stockQty !== null) {
      const [stateRows] = await rows(
        conn,
        `SELECT stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1`,
        [input.productKey, skuId]
      );
      beforeStock = stateRows[0] ? int((stateRows[0] as any).stock_qty) : null;
    }
    await execute(
      conn,
      `INSERT INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE stock_qty=IF(? IS NULL, stock_qty, VALUES(stock_qty)), is_active=VALUES(is_active)`,
      [input.productKey, skuId, active, stockQty ?? 0, stockQty]
    );
    if (stockQty !== null && beforeStock !== null && beforeStock !== stockQty) {
      try {
        await execute(
          conn,
          `INSERT IGNORE INTO miban_limited_stock_movements
             (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note)
           VALUES (?, ?, 'beauty_stock_set', ?, ?, ?, NULL, ?, ?)`,
          [input.productKey, skuId, stockQty - beforeStock, beforeStock, stockQty, actor.id ?? null, "奢贝后台设置库存"]
        );
      } catch (error: any) {
        if (error?.code !== "ER_NO_SUCH_TABLE" && error?.errno !== 1146) throw error;
      }
    }
  }
  for (const skuId of existing.keys()) {
    if (keep.has(skuId)) continue;
    await execute(conn, `UPDATE commerce_product_skus SET is_active=0 WHERE product_key=? AND sku_id=?`, [input.productKey, skuId]);
    await execute(conn, `UPDATE miban_limited_sku_state SET is_active=0 WHERE product_key=? AND sku_id=?`, [input.productKey, skuId]);
  }
  const [after] = await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1`, [input.productKey]);
  await audit(conn, input.productKey, actor, status !== nextStatus ? `status_${nextStatus}` : "update", master, after);
  return { productKey: input.productKey, version: int(after?.version) || int(input.version) + 1 };
}

export async function setBeautyProductStatus(
  conn: DbConn,
  actor: BeautyProductActor,
  input: { productKey: string; status: BeautyProductStatus }
): Promise<{ status: string }> {
  await ensureBeautyCommerceCatalog(conn);
  const [master] = await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1 FOR UPDATE`, [input.productKey]);
  if (!master || String(master.brand_store_key) !== BEAUTY_BRAND_KEY) {
    throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在" });
  }
  const status = input.status === "on_sale" ? "on_sale" : "off_sale";
  await execute(
    conn,
    `UPDATE commerce_product_master SET status=?, version=version+1, reviewed_by=?, reviewed_at=NOW() WHERE product_key=?`,
    [status, actor.id, input.productKey]
  );
  const active = status === "on_sale" ? 1 : 0;
  await execute(conn, `UPDATE commerce_product_skus SET is_active=? WHERE product_key=?`, [active, input.productKey]);
  await execute(conn, `UPDATE miban_limited_sku_state SET is_active=? WHERE product_key=?`, [active, input.productKey]);
  await audit(conn, input.productKey, actor, status === "on_sale" ? "approve" : "reject", master, { status });
  return { status };
}

/** 下单时读取可售规格（锁外校验；库存扣减在订单事务内完成）。 */
export async function readBeautySellableSku(conn: DbConn, productKey: string, skuId: string) {
  const [master] = await rows(
    conn,
    `SELECT * FROM commerce_product_master WHERE product_key=? AND brand_store_key=? AND status='on_sale' LIMIT 1`,
    [productKey, BEAUTY_BRAND_KEY]
  );
  if (!master) return null;
  const [sku] = await rows(
    conn,
    `SELECT * FROM commerce_product_skus WHERE product_key=? AND sku_id=? AND is_active=1 LIMIT 1`,
    [productKey, skuId]
  );
  if (!sku) return null;
  const [state] = await rows(
    conn,
    `SELECT stock_qty, is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1`,
    [productKey, skuId]
  );
  if (!state || int(state.is_active) !== 1) return null;
  return {
    master,
    sku,
    stockQty: Math.max(0, int(state.stock_qty)),
    priceCny: money(sku.price_cny),
    maxPurchaseQty: Math.max(1, int(sku.max_purchase_qty) || 20),
  };
}

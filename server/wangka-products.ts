/**
 * 旺咔商品主档与代理上架服务。
 *
 * 数据边界：
 *  - 商品所有权全部归米伴总店；brand_store_key 只表示品牌标签与履约店。
 *  - 商品主档一份，代理店只建立 listing 关系，不复制商品。
 *  - 库存仍写 miban_limited_sku_state，保证米伴、旺咔和代理店看到同一份库存。
 *  - 旺咔可维护自己品牌商品的名称、价格、库存、包邮；代理店只读。
 */
import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { WANGKA_THEME } from "../shared/miban-limited-brand-config";
import { formatMibanProductShipping } from "../shared/miban-product-basics";
import { mibanLimitedProducts, type LimitedProduct, type LimitedProductSku } from "../shared/miban-limited-products";

export const WANGKA_PRODUCT_BRAND_KEY = "wangka";
export const WANGKA_PRODUCT_BRAND_LABEL = "旺咔";
let commerceCatalogEnabled = false;
/** 服务启动完成主档初始化后，米伴目录才叠加旺咔主档，避免旧库/测试环境凭空多查表。 */
export function isWangkaCommerceCatalogEnabled(): boolean {
  return commerceCatalogEnabled;
}
const SHIPPING_MODES = ["inherit", "free", "collect"] as const;
export type ProductShippingMode = (typeof SHIPPING_MODES)[number];
const AGENT_SCOPES = ["brand_only", "all_agents"] as const;
export type ProductAgentScope = (typeof AGENT_SCOPES)[number];

type Db = any;

export type WangkaProductSkuInput = {
  skuId: string;
  name: string;
  spec?: string;
  priceCny: number;
  stockQty?: number;
  preserveStock?: boolean;
  maxPurchaseQty?: number;
  unitLabel?: string;
  netContentText?: string;
  imageUrl?: string;
  isActive?: boolean;
};

export type WangkaProductInput = {
  productKey?: string;
  version?: number;
  title: string;
  subtitle?: string;
  category?: string;
  badge?: string;
  highlights?: string[];
  imageUrl: string;
  detailImages?: string[];
  description?: string;
  shippingMode?: ProductShippingMode;
  agentScope?: ProductAgentScope;
  skus: WangkaProductSkuInput[];
};

export type WangkaProductActor = {
  id: number;
  isSuperAdmin: boolean;
  canManageWangka: boolean;
};

type MasterRow = {
  id: number;
  product_key: string;
  brand_store_key: string;
  brand_label: string;
  title: string;
  subtitle: string;
  category: string;
  badge: string;
  highlights_json: any;
  image_url: string;
  detail_images_json: any;
  description: string;
  shipping_mode: ProductShippingMode;
  agent_scope: ProductAgentScope;
  status: "pending_review" | "on_sale" | "off_sale";
  source: "hq" | "wangka_submission";
  version: number;
  created_by: number | null;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

type SkuRow = {
  id: number;
  product_key: string;
  sku_id: string;
  name: string;
  spec: string;
  price_cny: string | number;
  max_purchase_qty: number;
  unit_label: string;
  net_content_text: string;
  image_url: string;
  is_active: number;
  sort_order: number;
};

let schemaPromise: Promise<void> | null = null;

const text = (value: unknown) => String(value ?? "").trim();
const number = (value: unknown) => Number(Number(value ?? 0).toFixed(2));
const int = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;
const jsonArray = (value: unknown): any[] => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};
const jsonText = (value: unknown) => JSON.stringify(value ?? []);

function normalizeShipping(_value: unknown): ProductShippingMode {
  // 旺咔商城全部商品统一包邮，历史 inherit/collect 数据不再对外生效。
  return "free";
}
function normalizeAgentScope(value: unknown): ProductAgentScope {
  return AGENT_SCOPES.includes(value as ProductAgentScope) ? (value as ProductAgentScope) : "brand_only";
}
function slug(value: string) {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return base || "product";
}
function newProductKey(title: string) {
  return `wangka-${slug(title)}-${crypto.randomBytes(4).toString("hex")}`;
}
function newSkuId(name: string) {
  return `sku-${slug(name)}-${crypto.randomBytes(3).toString("hex")}`.slice(0, 80);
}
function assertActor(actor: WangkaProductActor) {
  if (!actor?.id) throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录" });
  if (!actor.isSuperAdmin && !actor.canManageWangka) throw new TRPCError({ code: "FORBIDDEN", message: "没有商品管理权限" });
}
function assertSuper(actor: WangkaProductActor) {
  if (!actor.isSuperAdmin) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可审核或设置代理范围" });
}
function assertSkuInput(skus: WangkaProductSkuInput[]) {
  if (!Array.isArray(skus) || skus.length < 1 || skus.length > 20) throw new TRPCError({ code: "BAD_REQUEST", message: "至少保留一个商品规格" });
  const seen = new Set<string>();
  for (const sku of skus) {
    if (!text(sku.name)) throw new TRPCError({ code: "BAD_REQUEST", message: "规格名称不能为空" });
    if (sku.skuId) {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(sku.skuId)) throw new TRPCError({ code: "BAD_REQUEST", message: "规格编号格式不正确" });
      if (seen.has(sku.skuId)) throw new TRPCError({ code: "BAD_REQUEST", message: "规格编号不能重复" });
      seen.add(sku.skuId);
    }
    if (!Number.isFinite(sku.priceCny) || sku.priceCny <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "价格必须大于 0" });
    if (sku.stockQty !== undefined && (!Number.isInteger(sku.stockQty) || sku.stockQty < 0)) throw new TRPCError({ code: "BAD_REQUEST", message: "库存必须是非负整数" });
  }
}

async function rows(db: Db, sql: string, values: any[] = []): Promise<any[]> {
  const [result] = await db.execute(sql, values);
  return Array.isArray(result) ? result : [];
}
async function execute(db: Db, sql: string, values: any[] = []): Promise<any> {
  const [result] = await db.execute(sql, values);
  return result;
}
async function columnExists(db: Db, table: string, column: string) {
  const found = await rows(
    db,
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=? LIMIT 1`,
    [table, column]
  );
  return found.length > 0;
}
async function addColumn(db: Db, table: string, column: string, ddl: string) {
  if (await columnExists(db, table, column)) return;
  try {
    await execute(db, `ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  } catch (error: any) {
    // 并发初始化时另一个请求可能已补列，重复列错误可忽略。
    if (!String(error?.message || "").includes("Duplicate column")) throw error;
  }
}

export async function ensureWangkaProductSchema(conn: Db): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await execute(conn, `CREATE TABLE IF NOT EXISTS commerce_product_master (
        id INT NOT NULL AUTO_INCREMENT,
        product_key VARCHAR(80) NOT NULL,
        brand_store_key VARCHAR(32) NOT NULL DEFAULT 'wangka',
        brand_label VARCHAR(40) NOT NULL DEFAULT '旺咔',
        title VARCHAR(120) NOT NULL,
        subtitle VARCHAR(300) NOT NULL DEFAULT '',
        category VARCHAR(80) NOT NULL DEFAULT '宠物用品',
        badge VARCHAR(60) NOT NULL DEFAULT '',
        highlights_json JSON NULL,
        image_url VARCHAR(1024) NOT NULL,
        detail_images_json JSON NULL,
        description TEXT NULL,
        shipping_mode VARCHAR(16) NOT NULL DEFAULT 'inherit',
        agent_scope VARCHAR(16) NOT NULL DEFAULT 'brand_only',
        status VARCHAR(20) NOT NULL DEFAULT 'pending_review',
        source VARCHAR(20) NOT NULL DEFAULT 'wangka_submission',
        version INT NOT NULL DEFAULT 1,
        created_by INT NULL,
        reviewed_by INT NULL,
        reviewed_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_commerce_product_master_key (product_key),
        KEY idx_commerce_product_master_brand (brand_store_key, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await execute(conn, `CREATE TABLE IF NOT EXISTS commerce_product_skus (
        id INT NOT NULL AUTO_INCREMENT,
        product_key VARCHAR(80) NOT NULL,
        sku_id VARCHAR(80) NOT NULL,
        name VARCHAR(100) NOT NULL,
        spec VARCHAR(200) NOT NULL DEFAULT '',
        price_cny DECIMAL(12,2) NOT NULL,
        max_purchase_qty INT NOT NULL DEFAULT 10,
        unit_label VARCHAR(16) NOT NULL DEFAULT '件',
        net_content_text VARCHAR(200) NOT NULL DEFAULT '',
        image_url VARCHAR(1024) NOT NULL DEFAULT '',
        is_active TINYINT(1) NOT NULL DEFAULT 0,
        sort_order INT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_commerce_product_sku (product_key, sku_id),
        KEY idx_commerce_product_sku_product (product_key, sort_order)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await execute(conn, `CREATE TABLE IF NOT EXISTS commerce_product_audits (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        product_key VARCHAR(80) NOT NULL,
        actor_user_id INT NULL,
        actor_store_key VARCHAR(32) NOT NULL DEFAULT 'miban',
        action VARCHAR(32) NOT NULL,
        before_json JSON NULL,
        after_json JSON NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_commerce_product_audit (product_key, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await execute(conn, `CREATE TABLE IF NOT EXISTS commerce_store_listings (
        id INT NOT NULL AUTO_INCREMENT,
        store_id INT NOT NULL,
        product_key VARCHAR(80) NOT NULL,
        sku_id VARCHAR(80) NOT NULL DEFAULT '',
        active TINYINT(1) NOT NULL DEFAULT 1,
        price_cny DECIMAL(12,2) NULL,
        sort_order INT NOT NULL DEFAULT 0,
        listing_type VARCHAR(16) NOT NULL DEFAULT 'brand',
        owner_store_key VARCHAR(32) NOT NULL DEFAULT 'miban',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_commerce_listing (store_id, product_key, sku_id),
        KEY idx_commerce_listing_store (store_id, active)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
      await addColumn(conn, "commerce_store_listings", "listing_type", "VARCHAR(16) NOT NULL DEFAULT 'brand' AFTER sort_order");
      await addColumn(conn, "commerce_store_listings", "owner_store_key", "VARCHAR(32) NOT NULL DEFAULT 'miban' AFTER listing_type");
      await seedStaticWangkaProducts(conn);
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
  commerceCatalogEnabled = true;
}

async function seedStaticWangkaProducts(conn: Db) {
  const staticProducts = mibanLimitedProducts.filter((product) => product.brand === WANGKA_PRODUCT_BRAND_LABEL && product.status === "on_sale");
  const existing = new Set(
    (await rows(conn, "SELECT product_key FROM commerce_product_master WHERE brand_store_key=?", [WANGKA_PRODUCT_BRAND_KEY]))
      .map((row) => String(row.product_key))
  );
  for (const product of staticProducts) {
    if (existing.has(product.key)) continue;
    const shippingMode = normalizeShipping(product.productBasics?.shipping?.mode || "inherit");
    const detailImages = product.detail.detailImages?.length ? product.detail.detailImages : [product.card.image];
    await execute(
      conn,
      `INSERT IGNORE INTO commerce_product_master
        (product_key, brand_store_key, brand_label, title, subtitle, category, badge, highlights_json,
         image_url, detail_images_json, description, shipping_mode, agent_scope, status, source, created_by, reviewed_by, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'brand_only', 'on_sale', 'hq', NULL, NULL, NOW())`,
      [
        product.key,
        WANGKA_PRODUCT_BRAND_KEY,
        WANGKA_PRODUCT_BRAND_LABEL,
        product.card.title,
        product.card.subtitle,
        product.category,
        product.card.badge,
        jsonText(product.card.highlights),
        product.card.image,
        jsonText(detailImages),
        product.detail.description || product.detail.subtitle || "",
        shippingMode,
      ]
    );
    for (let index = 0; index < product.skus.length; index += 1) {
      const sku = product.skus[index];
      await execute(
        conn,
        `INSERT IGNORE INTO commerce_product_skus
          (product_key, sku_id, name, spec, price_cny, max_purchase_qty, unit_label, net_content_text, image_url, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product.key,
          sku.id,
          sku.name,
          sku.subtitle || sku.netContentText || "",
          sku.priceCny,
          sku.maxPurchaseQty,
          sku.unitLabel,
          sku.netContentText || "",
          sku.image || product.card.image,
          sku.active === false ? 0 : 1,
          index,
        ]
      );
      await execute(
        conn,
        `INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
         VALUES (?, ?, 0, 0)`,
        [product.key, sku.id]
      );
    }
    await ensureBrandListing(conn, product.key);
  }
}

async function wangkaStoreId(conn: Db): Promise<number | null> {
  const found = await rows(conn, `SELECT id FROM commerce_stores WHERE store_key='wangka' LIMIT 1`);
  const id = int(found[0]?.id);
  return id > 0 ? id : null;
}

async function ensureBrandListing(conn: Db, productKey: string) {
  const storeId = await wangkaStoreId(conn);
  if (!storeId) return;
  try {
    await execute(
      conn,
      `INSERT IGNORE INTO commerce_store_listings (store_id, product_key, sku_id, active, listing_type, owner_store_key)
       VALUES (?, ?, '', 1, 'brand', 'miban')`,
      [storeId, productKey]
    );
  } catch {
    // 统一订单基础设施尚未初始化时，商品主档仍可独立工作。
  }
}

async function readMasterRows(conn: Db, options: { includeAll?: boolean } = {}): Promise<MasterRow[]> {
  const where = options.includeAll ? "" : "WHERE status='on_sale'";
  return rows(conn, `SELECT * FROM commerce_product_master ${where} ORDER BY id ASC`);
}
async function readSkuRows(conn: Db, productKeys: string[]): Promise<Map<string, SkuRow[]>> {
  if (!productKeys.length) return new Map();
  const placeholders = productKeys.map(() => "?").join(",");
  const found = await rows(conn, `SELECT * FROM commerce_product_skus WHERE product_key IN (${placeholders}) ORDER BY sort_order, id`, productKeys);
  const map = new Map<string, SkuRow[]>();
  for (const row of found) {
    const list = map.get(String(row.product_key)) || [];
    list.push(row as SkuRow);
    map.set(String(row.product_key), list);
  }
  return map;
}
async function readStockMap(conn: Db): Promise<Map<string, { stockQty: number; isActive: boolean }>> {
  const found = await rows(conn, `SELECT product_key, sku_id, stock_qty, is_active FROM miban_limited_sku_state`);
  const map = new Map<string, { stockQty: number; isActive: boolean }>();
  for (const row of found) {
    map.set(`${row.product_key}:${row.sku_id}`, {
      stockQty: Math.max(0, int(row.stock_qty)),
      isActive: int(row.is_active) === 1,
    });
  }
  return map;
}

function shippingText(mode: ProductShippingMode) {
  return formatMibanProductShipping({ mode, coverage: "all", provinces: [] });
}

function toLimitedProduct(master: MasterRow, skus: SkuRow[], stock?: Map<string, { stockQty: number; isActive: boolean }>): LimitedProduct {
  const highlights = jsonArray(master.highlights_json).map(String).filter(Boolean);
  const detailImages = jsonArray(master.detail_images_json).map(String).filter(Boolean);
  const images = detailImages.length ? detailImages : [master.image_url];
  const shipping = shippingText(normalizeShipping(master.shipping_mode));
  const mappedSkus: LimitedProductSku[] = skus.map((sku) => {
    const state = stock?.get(`${master.product_key}:${sku.sku_id}`);
    return {
      id: String(sku.sku_id),
      name: String(sku.name),
      subtitle: String(sku.spec || ""),
      priceCny: number(sku.price_cny),
      quantityPerOrder: 1,
      unitLabel: "件",
      netContentText: String(sku.net_content_text || sku.spec || ""),
      maxPurchaseQty: Math.max(1, int(sku.max_purchase_qty) || 1),
      active: int(sku.is_active) === 1 && (state ? state.isActive : true),
      image: String(sku.image_url || master.image_url),
      heroImages: [String(sku.image_url || master.image_url)],
      detailImages: images,
    };
  });
  return {
    key: master.product_key,
    status: master.status === "on_sale" ? "on_sale" : master.status === "pending_review" ? "draft" : "off_sale",
    hiddenFromStorefront: master.status !== "on_sale",
    brand: master.brand_label,
    checkoutGroupKey: "wangka-limited",
    category: master.category,
    card: {
      badge: master.badge || "旺咔精选",
      title: master.title,
      subtitle: master.subtitle,
      highlights: highlights.length ? highlights : [master.category],
      image: master.image_url,
      theme: { accent: WANGKA_THEME.primary, background: WANGKA_THEME.surfaceMuted },
    },
    detail: {
      title: master.title,
      subtitle: master.subtitle,
      tags: highlights.length ? highlights : [master.category],
      heroImages: [master.image_url],
      detailImages: images,
      detailImagesCaption: "商品图片由商家提供，实际商品信息以收到实物标签为准。",
      productImage: master.image_url,
      description: master.description || "",
      logistics: [{ title: "配送说明", description: shipping }],
      notices: [{ label: "运费", text: shipping }],
    },
    productBasics: {
      version: int(master.version) || 1,
      information: {},
      shipping: { mode: normalizeShipping(master.shipping_mode), coverage: "all", provinces: [] },
      shippingText: shipping,
      addedSkuIds: [],
    },
    skus: mappedSkus,
    orderPolicy: { commissionEligible: false, allowAddressBook: true, allowFavorite: true, enableReview: false },
  };
}

export async function listWangkaCatalog(conn: Db): Promise<LimitedProduct[]> {
  await ensureWangkaProductSchema(conn);
  const masters = await readMasterRows(conn);
  const skus = await readSkuRows(conn, masters.map((row) => row.product_key));
  const stock = await readStockMap(conn);
  return masters
    .filter((row) => row.brand_store_key === WANGKA_PRODUCT_BRAND_KEY && row.status === "on_sale")
    .map((row) => toLimitedProduct(row, skus.get(row.product_key) || [], stock))
    .filter((product) => product.skus.length > 0);
}

/** 只读主档，不建表、不播种；供米伴统一目录叠加名称、价格、上下架状态。 */
export async function readWangkaProductCatalogRows(conn: Db, options: { includeAll?: boolean } = { includeAll: true }): Promise<LimitedProduct[]> {
  const masters = (await readMasterRows(conn, options)).filter((row) => row.brand_store_key === WANGKA_PRODUCT_BRAND_KEY);
  const skus = await readSkuRows(conn, masters.map((row) => row.product_key));
  return masters
    .map((row) => toLimitedProduct(row, skus.get(row.product_key) || [], undefined))
    .filter((product) => product.skus.length > 0);
}

export async function listWangkaAdminProducts(conn: Db): Promise<any[]> {
  await ensureWangkaProductSchema(conn);
  const masters = (await readMasterRows(conn, { includeAll: true })).filter((row) => row.brand_store_key === WANGKA_PRODUCT_BRAND_KEY);
  const skus = await readSkuRows(conn, masters.map((row) => row.product_key));
  const stock = await readStockMap(conn);
  return masters.map((row) => {
    const product = toLimitedProduct(row, skus.get(row.product_key) || [], stock);
    return {
      ...product,
      title: row.title,
      subtitle: row.subtitle,
      category: row.category,
      badge: row.badge,
      image: row.image_url,
      shippingText: shippingText(normalizeShipping(row.shipping_mode)),
      master: {
        id: row.id,
        brandStoreKey: row.brand_store_key,
        brandLabel: row.brand_label,
        title: row.title,
        subtitle: row.subtitle,
        category: row.category,
        badge: row.badge,
        imageUrl: row.image_url,
        detailImages: jsonArray(row.detail_images_json),
        description: row.description,
        shippingMode: normalizeShipping(row.shipping_mode),
        shippingText: shippingText(normalizeShipping(row.shipping_mode)),
        agentScope: normalizeAgentScope(row.agent_scope),
        status: row.status,
        source: row.source,
        version: int(row.version),
        createdBy: row.created_by,
        reviewedBy: row.reviewed_by,
        reviewedAt: row.reviewed_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
      skus: product.skus.map((sku) => {
        const source = (skus.get(row.product_key) || []).find((item) => String(item.sku_id) === sku.id);
        return {
          ...sku,
          skuId: sku.id,
          spec: source?.spec || "",
          isActive: sku.active,
          stockQty: stock.get(`${row.product_key}:${sku.id}`)?.stockQty ?? 0,
        };
      }),
      totalStock: product.skus.reduce((sum, sku) => sum + (stock.get(`${row.product_key}:${sku.id}`)?.stockQty ?? 0), 0),
    };
  });
}

async function audit(conn: Db, productKey: string, actor: WangkaProductActor, action: string, before: any, after: any) {
  await execute(
    conn,
    `INSERT INTO commerce_product_audits (product_key, actor_user_id, actor_store_key, action, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [productKey, actor.id, actor.isSuperAdmin ? "miban" : "wangka", action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]
  );
}

export async function createWangkaProduct(conn: Db, actor: WangkaProductActor, input: WangkaProductInput): Promise<{ productKey: string; status: string }> {
  assertActor(actor);
  await ensureWangkaProductSchema(conn);
  assertSkuInput(input.skus);
  const productKey = input.productKey && /^[a-z0-9-]{3,80}$/.test(input.productKey) ? input.productKey : newProductKey(input.title);
  const status = actor.isSuperAdmin ? "on_sale" : "pending_review";
  const source = actor.isSuperAdmin ? "hq" : "wangka_submission";
  const shippingMode = normalizeShipping(input.shippingMode);
  const agentScope = actor.isSuperAdmin ? normalizeAgentScope(input.agentScope) : "brand_only";
  try {
    await execute(
      conn,
      `INSERT INTO commerce_product_master
        (product_key, brand_store_key, brand_label, title, subtitle, category, badge, highlights_json,
         image_url, detail_images_json, description, shipping_mode, agent_scope, status, source, created_by, reviewed_by, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productKey,
        WANGKA_PRODUCT_BRAND_KEY,
        WANGKA_PRODUCT_BRAND_LABEL,
        text(input.title),
        text(input.subtitle),
        text(input.category) || "宠物用品",
        text(input.badge),
        jsonText(input.highlights || []),
        text(input.imageUrl),
        jsonText(input.detailImages || []),
        text(input.description),
        shippingMode,
        agentScope,
        status,
        source,
        actor.id,
        actor.isSuperAdmin ? actor.id : null,
        actor.isSuperAdmin ? new Date() : null,
      ]
    );
  } catch (error: any) {
    if (String(error?.code || "").includes("ER_DUP_ENTRY")) throw new TRPCError({ code: "CONFLICT", message: "商品编号已存在，请重试" });
    throw error;
  }
  for (let index = 0; index < input.skus.length; index += 1) {
    const sku = input.skus[index];
    const skuId = sku.skuId || newSkuId(sku.name);
    await execute(
      conn,
      `INSERT INTO commerce_product_skus
        (product_key, sku_id, name, spec, price_cny, max_purchase_qty, unit_label, net_content_text, image_url, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productKey,
        skuId,
        text(sku.name),
        text(sku.spec),
        number(sku.priceCny),
        Math.max(1, Math.min(20, int(sku.maxPurchaseQty) || 10)),
        text(sku.unitLabel) || "件",
        text(sku.netContentText),
        text(sku.imageUrl) || text(input.imageUrl),
        status === "on_sale" ? 1 : 0,
        index,
      ]
    );
    await execute(
      conn,
      `INSERT INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE stock_qty=VALUES(stock_qty), is_active=VALUES(is_active)`,
      [productKey, skuId, status === "on_sale" ? 1 : 0, sku.stockQty ?? 0]
    );
  }
  await ensureBrandListing(conn, productKey);
  await audit(conn, productKey, actor, "create", null, { productKey, status, source, input });
  return { productKey, status };
}

export async function updateWangkaProduct(conn: Db, actor: WangkaProductActor, input: WangkaProductInput & { productKey: string; version: number }): Promise<{ productKey: string; version: number }> {
  assertActor(actor);
  await ensureWangkaProductSchema(conn);
  assertSkuInput(input.skus);
  const found = await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1 FOR UPDATE`, [input.productKey]);
  const master = found[0] as MasterRow | undefined;
  if (!master) throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在" });
  if (master.brand_store_key !== WANGKA_PRODUCT_BRAND_KEY) throw new TRPCError({ code: "FORBIDDEN", message: "只能维护旺咔品牌商品" });
  if (!actor.isSuperAdmin && !actor.canManageWangka) throw new TRPCError({ code: "FORBIDDEN", message: "没有商品管理权限" });
  if (int(master.version) !== int(input.version)) throw new TRPCError({ code: "CONFLICT", message: "商品已被其他人修改，请刷新后重试" });
  const beforeSkus = await readSkuRows(conn, [input.productKey]);
  const shippingMode = normalizeShipping(input.shippingMode);
  const agentScope = actor.isSuperAdmin ? normalizeAgentScope(input.agentScope ?? master.agent_scope) : normalizeAgentScope(master.agent_scope);
  // 图片、详情、分类与卖点归米伴总店；分店只维护名称、售价、库存和包邮。
  const nextSubtitle = actor.isSuperAdmin ? text(input.subtitle) : master.subtitle;
  const nextCategory = actor.isSuperAdmin ? text(input.category) || "宠物用品" : master.category;
  const nextBadge = actor.isSuperAdmin ? text(input.badge) : master.badge;
  const nextHighlights = actor.isSuperAdmin ? jsonText(input.highlights || []) : JSON.stringify(jsonArray(master.highlights_json));
  const nextImageUrl = actor.isSuperAdmin ? text(input.imageUrl) : master.image_url;
  const nextDetailImages = actor.isSuperAdmin ? jsonText(input.detailImages || []) : JSON.stringify(jsonArray(master.detail_images_json));
  const nextDescription = actor.isSuperAdmin ? text(input.description) : master.description;
  await execute(
    conn,
    `UPDATE commerce_product_master
     SET title=?, subtitle=?, category=?, badge=?, highlights_json=?, image_url=?, detail_images_json=?, description=?,
         shipping_mode=?, agent_scope=?, version=version+1
     WHERE product_key=? AND version=?`,
    [
      text(input.title),
      nextSubtitle,
      nextCategory,
      nextBadge,
      nextHighlights,
      nextImageUrl,
      nextDetailImages,
      nextDescription,
      shippingMode,
      agentScope,
      input.productKey,
      int(input.version),
    ]
  );
  const existing = new Map((beforeSkus.get(input.productKey) || []).map((sku) => [String(sku.sku_id), sku]));
  const keep = new Set<string>();
  for (let index = 0; index < input.skus.length; index += 1) {
    const sku = input.skus[index];
    const skuId = sku.skuId || newSkuId(sku.name);
    keep.add(skuId);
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
        text(sku.name),
        text(sku.spec),
        number(sku.priceCny),
        Math.max(1, Math.min(20, int(sku.maxPurchaseQty) || 10)),
        text(sku.unitLabel) || "件",
        text(sku.netContentText),
        text(sku.imageUrl) || text(input.imageUrl),
        master.status === "on_sale" && sku.isActive !== false ? 1 : 0,
        index,
      ]
    );
    const stockQty = sku.preserveStock || sku.stockQty === undefined ? null : int(sku.stockQty);
    await execute(
      conn,
      `INSERT INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE stock_qty=IF(? IS NULL, stock_qty, VALUES(stock_qty)), is_active=VALUES(is_active)`,
      [input.productKey, skuId, master.status === "on_sale" && sku.isActive !== false ? 1 : 0, stockQty ?? 0, stockQty]
    );
  }
  for (const skuId of existing.keys()) {
    if (!keep.has(skuId)) {
      await execute(conn, `UPDATE commerce_product_skus SET is_active=0 WHERE product_key=? AND sku_id=?`, [input.productKey, skuId]);
      await execute(conn, `UPDATE miban_limited_sku_state SET is_active=0 WHERE product_key=? AND sku_id=?`, [input.productKey, skuId]);
    }
  }
  const after = await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1`, [input.productKey]);
  await audit(conn, input.productKey, actor, "update", master, after[0]);
  return { productKey: input.productKey, version: int(after[0]?.version) || int(input.version) + 1 };
}

export async function reviewWangkaProduct(conn: Db, actor: WangkaProductActor, input: { productKey: string; approve: boolean; note?: string }): Promise<{ status: string }> {
  assertSuper(actor);
  await ensureWangkaProductSchema(conn);
  const found = await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1 FOR UPDATE`, [input.productKey]);
  const master = found[0] as MasterRow | undefined;
  if (!master) throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在" });
  const status = input.approve ? "on_sale" : "off_sale";
  await execute(
    conn,
    `UPDATE commerce_product_master SET status=?, reviewed_by=?, reviewed_at=NOW(), version=version+1 WHERE product_key=?`,
    [status, actor.id, input.productKey]
  );
  await execute(conn, `UPDATE commerce_product_skus SET is_active=? WHERE product_key=?`, [input.approve ? 1 : 0, input.productKey]);
  await execute(conn, `UPDATE miban_limited_sku_state SET is_active=? WHERE product_key=?`, [input.approve ? 1 : 0, input.productKey]);
  if (input.approve) await ensureBrandListing(conn, input.productKey);
  await audit(conn, input.productKey, actor, input.approve ? "approve" : "reject", master, { status, note: input.note || "" });
  return { status };
}

export async function listAgentProducts(conn: Db, storeId: number): Promise<any[]> {
  await ensureWangkaProductSchema(conn);
  const masters = (await readMasterRows(conn)).filter((row) => row.agent_scope === "all_agents" && row.status === "on_sale");
  const skus = await readSkuRows(conn, masters.map((row) => row.product_key));
  const stock = await readStockMap(conn);
  const listed = await rows(conn, `SELECT product_key, active FROM commerce_store_listings WHERE store_id=? AND listing_type='agent'`, [storeId]);
  const listedMap = new Map(listed.map((row) => [String(row.product_key), int(row.active) === 1]));
  return masters.map((row) => {
    const product = toLimitedProduct(row, skus.get(row.product_key) || [], stock);
    return { ...product, listed: Boolean(listedMap.get(row.product_key)) };
  });
}

export async function setAgentListing(conn: Db, actor: WangkaProductActor, input: { storeId: number; productKey: string; active: boolean }): Promise<{ ok: boolean }> {
  assertActor(actor);
  await ensureWangkaProductSchema(conn);
  const master = (await rows(conn, `SELECT * FROM commerce_product_master WHERE product_key=? LIMIT 1`, [input.productKey]))[0] as MasterRow | undefined;
  if (!master || master.status !== "on_sale") throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在或未上架" });
  if (master.agent_scope !== "all_agents") throw new TRPCError({ code: "FORBIDDEN", message: "该商品未开放代理" });
  const store = (await rows(conn, `SELECT id, store_key FROM commerce_stores WHERE id=? AND store_key NOT IN ('miban','wangka') LIMIT 1`, [input.storeId]))[0];
  if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "代理门店不存在或不是子品牌门店" });
  await execute(
    conn,
    `INSERT INTO commerce_store_listings (store_id, product_key, sku_id, active, listing_type, owner_store_key)
     VALUES (?, ?, '', ?, 'agent', 'miban')
     ON DUPLICATE KEY UPDATE active=VALUES(active), listing_type='agent', owner_store_key='miban'`,
    [input.storeId, input.productKey, input.active ? 1 : 0]
  );
  await audit(conn, input.productKey, actor, input.active ? "agent_list" : "agent_unlist", null, { storeId: input.storeId });
  return { ok: true };
}

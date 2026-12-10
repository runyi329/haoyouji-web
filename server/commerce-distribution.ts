/**
 * 跨店分销：商品主人设置佣金，分销店卖货后按商品主人零售价分账。
 *
 * 规则：
 *  - 商品主人（旺咔商品是旺咔店，米伴商品是米伴店）设置佣金率，0 表示不分销。
 *  - 分销店按商品主人零售价拿佣金，客户实付低于零售价的差额由分销店自己承担。
 *  - 商品主人收入 = 零售价 × 数量 - 佣金；分销店收入 = 客户实付 - 商品主人收入。
 *  - 订单确认收货后，商品主人货款和分销店佣金分别进入各自店铺账户。
 */
import { TRPCError } from "@trpc/server";
import { mibanLimitedProducts } from "../shared/miban-limited-products";
import { getDbConnection, getDbTransactionConnection } from "./db";
import {
  creditCommerceStoreAccountInTransaction,
  debitCommerceStoreAccountInTransaction,
} from "./commerce-store-accounts";

type DbConn = any;

const BPS_MAX = 10_000;
const DEFAULT_COMMISSION_SETTING_KEY = "default_commission_rate_bps";

function toInt(value: unknown): number {
  return Number.parseInt(String(value ?? 0), 10) || 0;
}

function roundMoney(value: number): number {
  return Number(Number(value || 0).toFixed(2));
}

function moneyText(value: number): string {
  return roundMoney(value).toFixed(2);
}

function parseItems(value: unknown): any[] {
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
}

function lineQuantity(item: any): number {
  return Math.max(1, toInt(item?.quantity ?? item?.qty ?? 1));
}

function lineUnitFallback(item: any): number {
  const value = Number(item?.unitPriceCny ?? item?.priceCny ?? 0);
  return Number.isFinite(value) && value > 0 ? roundMoney(value) : 0;
}

function lineCustomerPaid(item: any): number {
  const value = Number(item?.lineTotalCny ?? item?.subtotalCny ?? 0);
  if (Number.isFinite(value) && value > 0) return roundMoney(value);
  return roundMoney(lineUnitFallback(item) * lineQuantity(item));
}

let infrastructurePromise: Promise<void> | null = null;

async function columnExists(conn: DbConn, table: string, column: string): Promise<boolean> {
  const [rows] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.columns
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=? LIMIT 1`,
    [table, column]
  );
  return Boolean((rows as any[])[0]);
}

async function ensureColumn(conn: DbConn, column: string, definition: string): Promise<void> {
  if (await columnExists(conn, "commerce_orders", column)) return;
  await conn.execute(`ALTER TABLE commerce_orders ADD COLUMN ${column} ${definition}`);
}

async function ensureAllocationColumn(conn: DbConn, column: string, definition: string): Promise<void> {
  const [rows] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.columns
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='commerce_order_allocations' AND COLUMN_NAME=? LIMIT 1`,
    [column]
  );
  if ((rows as any[])[0]) return;
  await conn.execute(`ALTER TABLE commerce_order_allocations ADD COLUMN ${column} ${definition}`);
}

export async function ensureCommerceDistributionInfrastructure(): Promise<void> {
  if (!infrastructurePromise) {
    infrastructurePromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("分销数据库连接不可用");
      try {
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_product_commissions (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          owner_store_id INT NOT NULL,
          product_key VARCHAR(80) NOT NULL,
          sku_id VARCHAR(80) NOT NULL DEFAULT '',
          commission_rate_bps INT NOT NULL DEFAULT 0,
          updated_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_commerce_product_commission (owner_store_id, product_key, sku_id),
          KEY idx_commerce_product_commission_product (product_key, sku_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_order_allocations (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          commerce_order_id BIGINT UNSIGNED NOT NULL,
          seller_store_id INT NOT NULL,
          merchant_store_id INT NOT NULL,
          product_key VARCHAR(80) NOT NULL,
          sku_id VARCHAR(80) NOT NULL DEFAULT '',
          product_name VARCHAR(255) NOT NULL DEFAULT '',
          quantity INT NOT NULL DEFAULT 1,
          retail_unit_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
          gross_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
          commission_rate_bps INT NOT NULL DEFAULT 0,
          commission_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
          merchant_net_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
          customer_paid_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
          seller_net_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
          status VARCHAR(16) NOT NULL DEFAULT 'pending',
          settled_at DATETIME NULL,
          reversed_at DATETIME NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_commerce_order_allocation (commerce_order_id, product_key, sku_id),
          KEY idx_commerce_allocation_merchant (merchant_store_id, status),
          KEY idx_commerce_allocation_seller (seller_store_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_distribution_settings (
          setting_key VARCHAR(64) NOT NULL,
          setting_value VARCHAR(255) NOT NULL DEFAULT '',
          updated_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (setting_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_agent_commission_settings (
          agent_store_id INT NOT NULL,
          commission_rate_bps INT NOT NULL DEFAULT 0,
          updated_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (agent_store_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_agent_product_commissions (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          agent_store_id INT NOT NULL,
          product_key VARCHAR(80) NOT NULL,
          commission_rate_bps INT NOT NULL DEFAULT 0,
          updated_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_commerce_agent_product_commission (agent_store_id, product_key),
          KEY idx_commerce_agent_product_commission_product (product_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
        for (const table of ["commerce_agent_commission_settings", "commerce_agent_product_commissions"]) {
          const [collationRows] = await conn.execute(
            `SELECT TABLE_COLLATION FROM information_schema.TABLES
              WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? LIMIT 1`,
            [table]
          );
          const collation = String((collationRows as any[])[0]?.TABLE_COLLATION || "").toLowerCase();
          if (collation && collation !== "utf8mb4_0900_ai_ci") {
            await conn.execute(`ALTER TABLE ${table} CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
          }
        }
        await ensureAllocationColumn(conn, "reversed_at", "DATETIME NULL AFTER settled_at");
        await ensureColumn(conn, "seller_store_id", "INT NULL AFTER store_id");
        await ensureColumn(conn, "merchant_store_id", "INT NULL AFTER seller_store_id");
        await conn.execute(
          `UPDATE commerce_orders co JOIN commerce_stores s ON s.store_key=co.source
              SET co.seller_store_id=COALESCE(co.seller_store_id, s.id),
                  co.merchant_store_id=COALESCE(co.merchant_store_id, co.store_id)
            WHERE co.seller_store_id IS NULL OR co.merchant_store_id IS NULL`
        );
      } finally {
        try { await conn.end(); } catch {}
      }
    })().catch((error) => {
      infrastructurePromise = null;
      throw error;
    });
  }
  return infrastructurePromise;
}

export async function getCommerceStoreIdByKey(conn: DbConn, storeKey: string): Promise<number | null> {
  const [rows] = await conn.execute(`SELECT id FROM commerce_stores WHERE store_key=? LIMIT 1`, [storeKey]);
  const row = (rows as any[])[0];
  return row ? toInt(row.id) : null;
}

export async function getCommerceProductOwnerStoreId(conn: DbConn, productKey: string): Promise<number | null> {
  const [rows] = await conn.execute(
    `SELECT brand_store_key FROM commerce_product_master WHERE product_key=? LIMIT 1`,
    [productKey]
  );
  const brand = String((rows as any[])[0]?.brand_store_key || "").trim();
  const fallbackKey = productKey.startsWith("wangka") ? "wangka" : "miban";
  return (brand ? await getCommerceStoreIdByKey(conn, brand) : null)
    ?? await getCommerceStoreIdByKey(conn, fallbackKey)
    ?? await getCommerceStoreIdByKey(conn, "miban");
}

export async function getCommerceProductCommissionRate(
  conn: DbConn,
  productKey: string,
  skuId: string,
  ownerStoreId: number
): Promise<number | null> {
  const [rows] = await conn.execute(
    `SELECT commission_rate_bps FROM commerce_product_commissions
      WHERE owner_store_id=? AND product_key=? AND sku_id IN (?, '')
      ORDER BY CASE WHEN sku_id=? THEN 0 ELSE 1 END LIMIT 1`,
    [ownerStoreId, productKey, skuId, skuId]
  );
  const row = (rows as any[])[0];
  // null 表示没有显式配置，调用方应回退到全局默认比例；0 是明确的“不分销”。
  return row ? Math.max(0, Math.min(BPS_MAX, toInt(row.commission_rate_bps))) : null;
}

export async function listCommerceProductCommissions(productKey: string): Promise<{
  ownerStoreId: number | null;
  rows: Array<{ skuId: string; commissionRateBps: number }>;
  defaultCommissionRateBps: number;
  effectiveCommissionRateBps: number;
  isDefault: boolean;
}> {
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    const ownerStoreId = await getCommerceProductOwnerStoreId(conn, productKey);
    const defaultCommissionRateBps = await getCommerceDefaultCommissionRateBps(conn);
    if (!ownerStoreId) {
      return {
        ownerStoreId: null,
        rows: [],
        defaultCommissionRateBps,
        effectiveCommissionRateBps: defaultCommissionRateBps,
        isDefault: true,
      };
    }
    const [rows] = await conn.execute(
      `SELECT sku_id, commission_rate_bps FROM commerce_product_commissions
        WHERE owner_store_id=? AND product_key=? ORDER BY sku_id`,
      [ownerStoreId, productKey]
    );
    const normalizedRows = (Array.isArray(rows) ? rows : []).map((row: any) => ({
      skuId: String(row.sku_id || ""),
      commissionRateBps: toInt(row.commission_rate_bps),
    }));
    const productLevel = normalizedRows.find((row) => !row.skuId);
    return {
      ownerStoreId,
      rows: normalizedRows,
      defaultCommissionRateBps,
      effectiveCommissionRateBps: productLevel?.commissionRateBps ?? defaultCommissionRateBps,
      isDefault: !productLevel,
    };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function setCommerceProductCommission(input: {
  productKey: string;
  skuId?: string;
  commissionRateBps: number;
  actorUserId: number;
}): Promise<{ productKey: string; skuId: string; commissionRateBps: number; ownerStoreId: number }> {
  const productKey = String(input.productKey || "").trim();
  if (!productKey || productKey.length > 80) throw new TRPCError({ code: "BAD_REQUEST", message: "商品编号无效" });
  const skuId = String(input.skuId || "").trim().slice(0, 80);
  const rate = Math.round(Number(input.commissionRateBps));
  if (!Number.isFinite(rate) || rate < 0 || rate > BPS_MAX) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "佣金比例必须在 0% 到 100% 之间" });
  }
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    const ownerStoreId = await getCommerceProductOwnerStoreId(conn, productKey);
    if (!ownerStoreId) throw new TRPCError({ code: "NOT_FOUND", message: "商品主人店铺不存在" });
    await conn.execute(
      `INSERT INTO commerce_product_commissions
         (owner_store_id, product_key, sku_id, commission_rate_bps, updated_by)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE commission_rate_bps=VALUES(commission_rate_bps), updated_by=VALUES(updated_by), updated_at=NOW()`,
      [ownerStoreId, productKey, skuId, rate, input.actorUserId]
    );
    return { productKey, skuId, commissionRateBps: rate, ownerStoreId };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function getCommerceDefaultCommissionRateBps(conn: DbConn): Promise<number> {
  try {
    const [rows] = await conn.execute(
      `SELECT setting_value FROM commerce_distribution_settings WHERE setting_key=? LIMIT 1`,
      [DEFAULT_COMMISSION_SETTING_KEY]
    );
    const value = toInt((rows as any[])[0]?.setting_value);
    return Math.max(0, Math.min(BPS_MAX, value));
  } catch (error: any) {
    // 老库第一次结算可能早于后台初始化；缺表时按 0% 处理，后续 ensure 会补建。
    if (error?.code === "ER_NO_SUCH_TABLE") return 0;
    throw error;
  }
}

export async function setCommerceDefaultCommissionRateBps(input: {
  commissionRateBps: number;
  actorUserId: number;
}): Promise<{ commissionRateBps: number }> {
  const rate = Math.round(Number(input.commissionRateBps));
  if (!Number.isFinite(rate) || rate < 0 || rate > BPS_MAX) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "默认分销比例必须在 0% 到 100% 之间" });
  }
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    await conn.execute(
      `INSERT INTO commerce_distribution_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value), updated_by=VALUES(updated_by), updated_at=NOW()`,
      [DEFAULT_COMMISSION_SETTING_KEY, String(rate), input.actorUserId]
    );
    return { commissionRateBps: rate };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function clearCommerceProductCommission(input: {
  productKey: string;
  skuId?: string;
  actorUserId: number;
}): Promise<{ productKey: string; skuId: string; cleared: boolean; ownerStoreId: number }> {
  const productKey = String(input.productKey || "").trim();
  if (!productKey || productKey.length > 80) throw new TRPCError({ code: "BAD_REQUEST", message: "商品编号无效" });
  const skuId = String(input.skuId || "").trim().slice(0, 80);
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    const ownerStoreId = await getCommerceProductOwnerStoreId(conn, productKey);
    if (!ownerStoreId) throw new TRPCError({ code: "NOT_FOUND", message: "商品主人店铺不存在" });
    const [result] = await conn.execute(
      `DELETE FROM commerce_product_commissions WHERE owner_store_id=? AND product_key=? AND sku_id=?`,
      [ownerStoreId, productKey, skuId]
    );
    return {
      productKey,
      skuId,
      cleared: Number((result as any)?.affectedRows || 0) > 0,
      ownerStoreId,
    };
  } finally {
    try { await conn.end(); } catch {}
  }
}

async function readCommerceAgentStore(conn: DbConn, agentStoreId: number): Promise<{
  id: number;
  storeKey: string;
  storeName: string;
} | null> {
  const [rows] = await conn.execute(
    `SELECT id, store_key, name FROM commerce_stores
      WHERE id=? AND store_key <> 'wangka' LIMIT 1`,
    [agentStoreId]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  return {
    id: toInt(row.id),
    storeKey: String(row.store_key || ""),
    storeName: String(row.name || ""),
  };
}

/**
 * 代理店分佣配置：
 *  - defaultRateBps 为 null 表示该店尚未单独设置，结算时回退平台默认；
 *  - manualRates 是商品级单独设置，存在即表示不再接受全店统一分佣。
 */
export async function getCommerceAgentCommissionConfig(
  conn: DbConn,
  agentStoreId: number
): Promise<{ defaultRateBps: number | null; manualRates: Map<string, number> }> {
  const storeId = toInt(agentStoreId);
  const empty = { defaultRateBps: null as number | null, manualRates: new Map<string, number>() };
  if (!storeId) return empty;
  try {
    const [settingRows] = await conn.execute(
      `SELECT commission_rate_bps FROM commerce_agent_commission_settings WHERE agent_store_id=? LIMIT 1`,
      [storeId]
    );
    const setting = (settingRows as any[])[0];
    const [manualRows] = await conn.execute(
      `SELECT product_key, commission_rate_bps FROM commerce_agent_product_commissions WHERE agent_store_id=?`,
      [storeId]
    );
    const manualRates = new Map<string, number>();
    for (const row of Array.isArray(manualRows) ? manualRows : []) {
      const productKey = String((row as any).product_key || "").trim();
      if (!productKey) continue;
      manualRates.set(productKey, Math.max(0, Math.min(BPS_MAX, toInt((row as any).commission_rate_bps))));
    }
    return {
      defaultRateBps: setting
        ? Math.max(0, Math.min(BPS_MAX, toInt(setting.commission_rate_bps)))
        : null,
      manualRates,
    };
  } catch (error: any) {
    if (error?.code === "ER_NO_SUCH_TABLE" || error?.code === "ER_BAD_TABLE_ERROR") return empty;
    throw error;
  }
}

export async function listCommerceAgentCommissionSettings(agentStoreId: number): Promise<{
  storeId: number;
  storeName: string;
  hasDefault: boolean;
  defaultCommissionRateBps: number;
  platformDefaultCommissionRateBps: number;
  manual: Array<{ productKey: string; commissionRateBps: number }>;
}> {
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    const store = await readCommerceAgentStore(conn, toInt(agentStoreId));
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "代理门店不存在或不是子品牌门店" });
    const config = await getCommerceAgentCommissionConfig(conn, store.id);
    const platformDefaultCommissionRateBps = await getCommerceDefaultCommissionRateBps(conn);
    return {
      storeId: store.id,
      storeName: store.storeName,
      hasDefault: config.defaultRateBps !== null,
      defaultCommissionRateBps: config.defaultRateBps ?? platformDefaultCommissionRateBps,
      platformDefaultCommissionRateBps,
      manual: Array.from(config.manualRates.entries()).map(([productKey, commissionRateBps]) => ({
        productKey,
        commissionRateBps,
      })),
    };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function setCommerceAgentCommissionDefaultRateBps(input: {
  agentStoreId: number;
  commissionRateBps: number;
  actorUserId: number;
}): Promise<{ agentStoreId: number; commissionRateBps: number }> {
  const rate = Math.round(Number(input.commissionRateBps));
  if (!Number.isFinite(rate) || rate < 0 || rate > BPS_MAX) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "全店分佣比例必须在 0% 到 100% 之间" });
  }
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    const store = await readCommerceAgentStore(conn, toInt(input.agentStoreId));
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "代理门店不存在或不是子品牌门店" });
    await conn.execute(
      `INSERT INTO commerce_agent_commission_settings
         (agent_store_id, commission_rate_bps, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE commission_rate_bps=VALUES(commission_rate_bps), updated_by=VALUES(updated_by), updated_at=NOW()`,
      [store.id, rate, input.actorUserId]
    );
    return { agentStoreId: store.id, commissionRateBps: rate };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function setCommerceAgentProductCommission(input: {
  agentStoreId: number;
  productKey: string;
  commissionRateBps: number | null;
  actorUserId: number;
}): Promise<{
  agentStoreId: number;
  productKey: string;
  mode: "global" | "manual";
  commissionRateBps: number;
}> {
  const productKey = String(input.productKey || "").trim();
  if (!productKey || productKey.length > 80) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "商品编号无效" });
  }
  const rate = input.commissionRateBps === null ? null : Math.round(Number(input.commissionRateBps));
  if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > BPS_MAX)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "单独分佣比例必须在 0% 到 100% 之间" });
  }
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    const store = await readCommerceAgentStore(conn, toInt(input.agentStoreId));
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "代理门店不存在或不是子品牌门店" });
    const [productRows] = await conn.execute(
      `SELECT product_key FROM commerce_product_master WHERE product_key=? LIMIT 1`,
      [productKey]
    );
    if (!(productRows as any[])[0]) throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在" });
    if (rate === null) {
      await conn.execute(
        `DELETE FROM commerce_agent_product_commissions WHERE agent_store_id=? AND product_key=?`,
        [store.id, productKey]
      );
      return { agentStoreId: store.id, productKey, mode: "global", commissionRateBps: 0 };
    }
    await conn.execute(
      `INSERT INTO commerce_agent_product_commissions
         (agent_store_id, product_key, commission_rate_bps, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE commission_rate_bps=VALUES(commission_rate_bps), updated_by=VALUES(updated_by), updated_at=NOW()`,
      [store.id, productKey, rate, input.actorUserId]
    );
    return { agentStoreId: store.id, productKey, mode: "manual", commissionRateBps: rate };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function batchSetCommerceAgentCommissions(input: {
  agentStoreId: number;
  commissionRateBps: number;
  resetManual: boolean;
  actorUserId: number;
}): Promise<{
  agentStoreId: number;
  defaultCommissionRateBps: number;
  totalProducts: number;
  globalProducts: number;
  manualProducts: number;
  resetManual: boolean;
}> {
  const rate = Math.round(Number(input.commissionRateBps));
  if (!Number.isFinite(rate) || rate < 0 || rate > BPS_MAX) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "全店分佣比例必须在 0% 到 100% 之间" });
  }
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("分销数据库连接不可用");
  try {
    await conn.beginTransaction();
    const store = await readCommerceAgentStore(conn, toInt(input.agentStoreId));
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "代理门店不存在或不是子品牌门店" });
    await conn.execute(
      `INSERT INTO commerce_agent_commission_settings
         (agent_store_id, commission_rate_bps, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE commission_rate_bps=VALUES(commission_rate_bps), updated_by=VALUES(updated_by), updated_at=NOW()`,
      [store.id, rate, input.actorUserId]
    );
    if (input.resetManual) {
      await conn.execute(
        `DELETE FROM commerce_agent_product_commissions WHERE agent_store_id=?`,
        [store.id]
      );
    }
    const [totalRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM commerce_product_master WHERE status='on_sale'`
    );
    const totalProducts = toInt((totalRows as any[])[0]?.total);
    const [manualRows] = await conn.execute(
      `SELECT COUNT(*) AS total
         FROM commerce_agent_product_commissions c
         JOIN commerce_product_master p ON p.product_key=c.product_key
        WHERE c.agent_store_id=? AND p.status='on_sale'`,
      [store.id]
    );
    const manualProducts = input.resetManual ? 0 : toInt((manualRows as any[])[0]?.total);
    await conn.commit();
    return {
      agentStoreId: store.id,
      defaultCommissionRateBps: rate,
      totalProducts,
      globalProducts: Math.max(0, totalProducts - manualProducts),
      manualProducts,
      resetManual: input.resetManual,
    };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    try { (conn as any).release?.(); } catch {}
  }
}

async function retailUnitForLine(conn: DbConn, productKey: string, skuId: string, fallback: number): Promise<number> {
  const [rows] = await conn.execute(
    `SELECT price_cny FROM commerce_product_skus WHERE product_key=? AND sku_id=? LIMIT 1`,
    [productKey, skuId]
  );
  const price = Number((rows as any[])[0]?.price_cny ?? 0);
  if (Number.isFinite(price) && price > 0) return roundMoney(price);
  const product = mibanLimitedProducts.find((item) => item.key === productKey);
  const sku = product?.skus.find((item) => item.id === skuId);
  const templatePrice = Number(sku?.priceCny ?? 0);
  if (Number.isFinite(templatePrice) && templatePrice > 0) return roundMoney(templatePrice);
  return roundMoney(fallback);
}

async function buildOrderAllocations(conn: DbConn, order: any): Promise<any[]> {
  const items = parseItems(order.items_json);
  if (!items.length) return [];
  const sellerStoreId = toInt(order.seller_store_id) || await getCommerceStoreIdByKey(conn, String(order.source || ""));
  if (!sellerStoreId) return [];
  const ownerCache = new Map<string, number | null>();
  let agentCommissionConfig: { defaultRateBps: number | null; manualRates: Map<string, number> } | undefined;
  const lines = new Map<string, any>();
  let defaultCommissionRateBps: number | undefined;

  for (const item of items) {
    const productKey = String(item?.productKey || "").trim();
    const skuId = String(item?.skuId || "").trim();
    if (!productKey) continue;
    const qty = lineQuantity(item);
    const customerPaid = lineCustomerPaid(item);
    const key = `${productKey}:${skuId}`;
    const current = lines.get(key);
    if (current) {
      current.quantity += qty;
      current.customerPaid = roundMoney(current.customerPaid + customerPaid);
      continue;
    }
    lines.set(key, {
      productKey,
      skuId,
      productName: String(item?.name || productKey).slice(0, 255),
      quantity: qty,
      customerPaid,
      fallbackUnit: lineUnitFallback(item),
    });
  }

  const allocations: any[] = [];
  for (const line of lines.values()) {
    let ownerStoreId = ownerCache.get(line.productKey);
    if (ownerStoreId === undefined) {
      ownerStoreId = await getCommerceProductOwnerStoreId(conn, line.productKey);
      ownerCache.set(line.productKey, ownerStoreId);
    }
    if (!ownerStoreId) continue;
    const retailUnit = await retailUnitForLine(conn, line.productKey, line.skuId, line.fallbackUnit);
    const gross = roundMoney(retailUnit * line.quantity);
    const sameStore = ownerStoreId === sellerStoreId;
    let rate = 0;
    if (!sameStore) {
      if (!agentCommissionConfig) {
        agentCommissionConfig = await getCommerceAgentCommissionConfig(conn, sellerStoreId);
      }
      const agentManualRate = agentCommissionConfig.manualRates.get(line.productKey);
      if (agentManualRate !== undefined) {
        rate = agentManualRate;
      } else if (agentCommissionConfig.defaultRateBps !== null) {
        rate = agentCommissionConfig.defaultRateBps;
      } else {
        const explicitRate = await getCommerceProductCommissionRate(conn, line.productKey, line.skuId, ownerStoreId);
        if (explicitRate !== null) {
          rate = explicitRate;
        } else {
          if (defaultCommissionRateBps === undefined) {
            defaultCommissionRateBps = await getCommerceDefaultCommissionRateBps(conn);
          }
          rate = defaultCommissionRateBps;
        }
      }
    }
    const commission = roundMoney(gross * rate / BPS_MAX);
    const merchantNet = roundMoney(gross - commission);
    const sellerNet = roundMoney(line.customerPaid - merchantNet);
    allocations.push({
      ...line,
      sellerStoreId,
      merchantStoreId: ownerStoreId,
      retailUnit,
      gross,
      rate,
      commission,
      merchantNet,
      sellerNet,
    });
  }
  return allocations;
}

export async function syncCommerceOrderAllocations(conn: DbConn, commerceOrderId: number): Promise<void> {
  const [orderRows] = await conn.execute(
    `SELECT id, store_id, seller_store_id, merchant_store_id, source, status, items_json
       FROM commerce_orders WHERE id=? LIMIT 1 FOR UPDATE`,
    [commerceOrderId]
  );
  const order = (orderRows as any[])[0];
  if (!order) return;
  const allocations = await buildOrderAllocations(conn, order);
  for (const line of allocations) {
    await conn.execute(
      `INSERT INTO commerce_order_allocations
         (commerce_order_id, seller_store_id, merchant_store_id, product_key, sku_id, product_name,
          quantity, retail_unit_cny, gross_cny, commission_rate_bps, commission_cny, merchant_net_cny,
          customer_paid_cny, seller_net_cny, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE
         seller_store_id=VALUES(seller_store_id), merchant_store_id=VALUES(merchant_store_id),
         product_name=VALUES(product_name), quantity=VALUES(quantity), retail_unit_cny=VALUES(retail_unit_cny),
         gross_cny=VALUES(gross_cny),
         commission_rate_bps=IF(status='settled', commission_rate_bps, VALUES(commission_rate_bps)),
         commission_cny=IF(status='settled', commission_cny, VALUES(commission_cny)),
         merchant_net_cny=IF(status='settled', merchant_net_cny, VALUES(merchant_net_cny)),
         customer_paid_cny=IF(status='settled', customer_paid_cny, VALUES(customer_paid_cny)),
         seller_net_cny=IF(status='settled', seller_net_cny, VALUES(seller_net_cny)),
         updated_at=NOW()`,
      [commerceOrderId, line.sellerStoreId, line.merchantStoreId, line.productKey, line.skuId, line.productName,
        line.quantity, moneyText(line.retailUnit), moneyText(line.gross), line.rate, moneyText(line.commission),
        moneyText(line.merchantNet), moneyText(line.customerPaid), moneyText(line.sellerNet)]
    );
  }
}

export async function getCommerceOrderAllocations(conn: DbConn, commerceOrderId: number): Promise<any[]> {
  const [rows] = await conn.execute(
    `SELECT a.*, ms.store_key AS merchant_store_key, ms.name AS merchant_store_name,
            ss.store_key AS seller_store_key, ss.name AS seller_store_name
       FROM commerce_order_allocations a
       LEFT JOIN commerce_stores ms ON ms.id=a.merchant_store_id
       LEFT JOIN commerce_stores ss ON ss.id=a.seller_store_id
      WHERE a.commerce_order_id=? ORDER BY a.id`,
    [commerceOrderId]
  );
  return (Array.isArray(rows) ? rows : []).map((row: any) => ({
    id: toInt(row.id),
    productKey: String(row.product_key || ""),
    skuId: String(row.sku_id || ""),
    productName: String(row.product_name || ""),
    quantity: toInt(row.quantity),
    retailUnitCny: roundMoney(Number(row.retail_unit_cny || 0)),
    grossCny: roundMoney(Number(row.gross_cny || 0)),
    commissionRateBps: toInt(row.commission_rate_bps),
    commissionCny: roundMoney(Number(row.commission_cny || 0)),
    merchantNetCny: roundMoney(Number(row.merchant_net_cny || 0)),
    customerPaidCny: roundMoney(Number(row.customer_paid_cny || 0)),
    sellerNetCny: roundMoney(Number(row.seller_net_cny || 0)),
    merchantStoreId: toInt(row.merchant_store_id),
    merchantStoreKey: String(row.merchant_store_key || ""),
    merchantStoreName: String(row.merchant_store_name || ""),
    sellerStoreId: toInt(row.seller_store_id),
    sellerStoreKey: String(row.seller_store_key || ""),
    sellerStoreName: String(row.seller_store_name || ""),
    status: String(row.status || ""),
    settledAt: row.settled_at ? String(row.settled_at) : "",
    reversedAt: row.reversed_at ? String(row.reversed_at) : "",
  }));
}

export async function settleCommerceOrderDistribution(commerceOrderId: number): Promise<{
  orderId: number;
  settledLines: number;
  merchantTotal: number;
  sellerTotal: number;
}> {
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("分销结算数据库连接不可用");
  try {
    await conn.beginTransaction();
    const [orderRows] = await conn.execute(
      `SELECT id, status, seller_store_id, merchant_store_id FROM commerce_orders WHERE id=? LIMIT 1 FOR UPDATE`,
      [commerceOrderId]
    );
    const order = (orderRows as any[])[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (String(order.status) !== "delivered") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "只有已收货订单可以结算" });
    }
    await syncCommerceOrderAllocations(conn, commerceOrderId);
    const [rows] = await conn.execute(
      `SELECT * FROM commerce_order_allocations WHERE commerce_order_id=? AND status='pending' ORDER BY id FOR UPDATE`,
      [commerceOrderId]
    );
    let merchantTotal = 0;
    let sellerTotal = 0;
    let settledLines = 0;
    for (const line of Array.isArray(rows) ? rows : []) {
      const lineId = toInt((line as any).id);
      const merchantStoreId = toInt((line as any).merchant_store_id);
      const sellerStoreId = toInt((line as any).seller_store_id);
      const merchantNet = roundMoney(Number((line as any).merchant_net_cny || 0));
      const sellerNet = roundMoney(Number((line as any).seller_net_cny || 0));
      if (merchantStoreId && merchantNet > 0) {
        await creditCommerceStoreAccountInTransaction(conn, {
          storeId: merchantStoreId,
          amount: moneyText(merchantNet),
          requestId: `alloc-m-${commerceOrderId}-${lineId}`,
          eventType: "order_settlement",
          commerceOrderId,
          note: "订单分账：商品款",
        });
        merchantTotal = roundMoney(merchantTotal + merchantNet);
      }
      if (sellerStoreId && sellerNet > 0) {
        await creditCommerceStoreAccountInTransaction(conn, {
          storeId: sellerStoreId,
          amount: moneyText(sellerNet),
          requestId: `alloc-s-${commerceOrderId}-${lineId}`,
          eventType: "commission",
          commerceOrderId,
          note: "订单分账：分销佣金",
        });
        sellerTotal = roundMoney(sellerTotal + sellerNet);
      } else if (sellerStoreId && sellerNet < 0) {
        await debitCommerceStoreAccountInTransaction(conn, {
          storeId: sellerStoreId,
          amount: moneyText(Math.abs(sellerNet)),
          requestId: `alloc-s-${commerceOrderId}-${lineId}`,
          eventType: "commission_clawback",
          commerceOrderId,
          note: "订单分账：分销让利超出佣金",
        });
        sellerTotal = roundMoney(sellerTotal + sellerNet);
      }
      await conn.execute(
        `UPDATE commerce_order_allocations SET status='settled', settled_at=NOW(), updated_at=NOW() WHERE id=?`,
        [lineId]
      );
      settledLines += 1;
    }
    await conn.commit();
    return { orderId: commerceOrderId, settledLines, merchantTotal, sellerTotal };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    try { await conn.release?.(); } catch {}
  }
}

/**
 * 已结算订单发生取消或售后退款时，按原分账金额整单冲回。
 * 退款属于必须完成的动作，因此允许店铺账户暂时为负；后续结算或充值会自动抵扣。
 * 同一个分账行只会冲回一次，重复调用返回 0。
 */
export async function reverseCommerceOrderDistribution(
  commerceOrderId: number,
  reason = "订单取消或退款"
): Promise<{
  orderId: number;
  reversedLines: number;
  merchantTotal: number;
  sellerTotal: number;
}> {
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("分销结算数据库连接不可用");
  try {
    await conn.beginTransaction();
    const [orderRows] = await conn.execute(
      `SELECT id, status, seller_store_id, merchant_store_id FROM commerce_orders WHERE id=? LIMIT 1 FOR UPDATE`,
      [commerceOrderId]
    );
    const order = (orderRows as any[])[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    const [rows] = await conn.execute(
      `SELECT * FROM commerce_order_allocations WHERE commerce_order_id=? AND status='settled' ORDER BY id FOR UPDATE`,
      [commerceOrderId]
    );
    let merchantTotal = 0;
    let sellerTotal = 0;
    let reversedLines = 0;
    for (const line of Array.isArray(rows) ? rows : []) {
      const lineId = toInt((line as any).id);
      const merchantStoreId = toInt((line as any).merchant_store_id);
      const sellerStoreId = toInt((line as any).seller_store_id);
      const merchantNet = roundMoney(Number((line as any).merchant_net_cny || 0));
      const sellerNet = roundMoney(Number((line as any).seller_net_cny || 0));
      const note = String(reason || "订单取消或退款").slice(0, 200);
      if (merchantStoreId && merchantNet > 0) {
        await debitCommerceStoreAccountInTransaction(conn, {
          storeId: merchantStoreId,
          amount: moneyText(merchantNet),
          requestId: `alloc-m-rev-${commerceOrderId}-${lineId}`,
          eventType: "refund",
          commerceOrderId,
          note: `订单分账冲回：商品款 · ${note}`,
          allowNegative: true,
        });
        merchantTotal = roundMoney(merchantTotal - merchantNet);
      }
      if (sellerStoreId && sellerNet > 0) {
        await debitCommerceStoreAccountInTransaction(conn, {
          storeId: sellerStoreId,
          amount: moneyText(sellerNet),
          requestId: `alloc-s-rev-${commerceOrderId}-${lineId}`,
          eventType: "refund_commission",
          commerceOrderId,
          note: `订单分账冲回：分销佣金 · ${note}`,
          allowNegative: true,
        });
        sellerTotal = roundMoney(sellerTotal - sellerNet);
      } else if (sellerStoreId && sellerNet < 0) {
        await creditCommerceStoreAccountInTransaction(conn, {
          storeId: sellerStoreId,
          amount: moneyText(Math.abs(sellerNet)),
          requestId: `alloc-s-rev-${commerceOrderId}-${lineId}`,
          eventType: "refund_commission_clawback",
          commerceOrderId,
          note: `订单分账冲回：分销让利扣回 · ${note}`,
        });
        sellerTotal = roundMoney(sellerTotal - sellerNet);
      }
      await conn.execute(
        `UPDATE commerce_order_allocations SET status='reversed', reversed_at=NOW(), updated_at=NOW() WHERE id=?`,
        [lineId]
      );
      reversedLines += 1;
    }
    await conn.commit();
    return { orderId: commerceOrderId, reversedLines, merchantTotal, sellerTotal };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    try { await conn.release?.(); } catch {}
  }
}

/** 业务订单完成后自动尝试结算；结算失败只记录日志，不阻断发货或收货。 */
export async function settleCommerceDistributionForSource(
  source: "miban" | "wangka",
  sourceOrderId: number
): Promise<{ orderId: number; settledLines: number; merchantTotal: number; sellerTotal: number } | null> {
  if (!Number.isSafeInteger(sourceOrderId) || sourceOrderId <= 0) return null;
  const conn = await getDbConnection();
  if (!conn) return null;
  let commerceOrderId = 0;
  try {
    const [rows] = await conn.execute(
      `SELECT id FROM commerce_orders WHERE source=? AND source_order_id=? LIMIT 1`,
      [source, sourceOrderId]
    );
    commerceOrderId = toInt((rows as any[])[0]?.id);
  } finally {
    try { await conn.end(); } catch {}
  }
  if (!commerceOrderId) return null;
  try {
    return await settleCommerceOrderDistribution(commerceOrderId);
  } catch (error: any) {
    console.warn("[CommerceDistribution] auto settle failed:", source, sourceOrderId, error?.message || error);
    return null;
  }
}

export async function reconcileCommerceStoreDistribution(storeId: number, limit = 20): Promise<{
  settledOrders: number;
  failedOrders: number;
  merchantTotal: number;
  sellerTotal: number;
}> {
  await ensureCommerceDistributionInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("分销结算数据库连接不可用");
  let orderIds: number[] = [];
  try {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit) || 20));
    const [rows] = await conn.execute(
      `SELECT co.id FROM commerce_orders co
        WHERE co.status='delivered' AND co.items_json IS NOT NULL
          AND (
            co.merchant_store_id=? OR co.seller_store_id=?
            OR EXISTS (SELECT 1 FROM commerce_order_allocations a WHERE a.commerce_order_id=co.id AND (a.merchant_store_id=? OR a.seller_store_id=?))
          )
          AND (
            NOT EXISTS (SELECT 1 FROM commerce_order_allocations a WHERE a.commerce_order_id=co.id)
            OR EXISTS (SELECT 1 FROM commerce_order_allocations a WHERE a.commerce_order_id=co.id AND a.status='pending')
          )
        ORDER BY co.id ASC LIMIT ${safeLimit}`,
      [storeId, storeId, storeId, storeId]
    );
    orderIds = (Array.isArray(rows) ? rows : []).map((row: any) => toInt(row.id)).filter((id) => id > 0);
  } finally {
    try { await conn.end(); } catch {}
  }

  let settledOrders = 0;
  let failedOrders = 0;
  let merchantTotal = 0;
  let sellerTotal = 0;
  for (const orderId of orderIds) {
    try {
      const result = await settleCommerceOrderDistribution(orderId);
      settledOrders += 1;
      merchantTotal = roundMoney(merchantTotal + result.merchantTotal);
      sellerTotal = roundMoney(sellerTotal + result.sellerTotal);
    } catch (error: any) {
      failedOrders += 1;
      console.warn("[CommerceDistribution] settle failed:", orderId, error?.message || error);
    }
  }
  return { settledOrders, failedOrders, merchantTotal, sellerTotal };
}

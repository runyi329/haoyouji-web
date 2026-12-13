/**
 * 旺咔宠物食品商城 - 后端路由
 *
 * 项目版本：site_versions.version_key = proj_cg22u3（落地 /p/proj_cg22u3）
 *
 * 数据边界：
 *  - 商品图文、SKU、价格：读取米伴共享商品目录（miban_product_basics + 静态模板），
 *    与米伴「旺咔限时」保持同一份资料，不复制商品主数据。
 *  - 库存：直接读写米伴共享库存表 miban_limited_sku_state，并写入
 *    miban_limited_stock_movements 审计流水，因此米伴与旺咔看到的库存始终一致。
 *  - 订单：旺咔独立订单表 wangka_orders / wangka_order_items，不与米伴订单混写；
 *    余额支付在订单事务内即时扣减共享库存并写钱包快照，客服转账订单由管理员确认收款时扣减；
 *    取消或未确认的订单不占用库存，待发货余额订单取消时原路退款并回补库存。
 *  - 会员、档案、商品码：旺咔独立表，前缀 wangka_。
 *
 * 风格与安全：移动端优先；所有写接口均做登录与归属校验；管理员写共享库存时
 * 使用行锁和审计流水；付款凭证上传到私有 COS 对象，前端只拿短时签名地址。
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { getMibanProductBasicsCatalog } from "./miban-product-basics";
import type { LimitedProduct, LimitedProductSku } from "../shared/miban-limited-products";
import { mibanInvoiceRequestSchema } from "../shared/miban-invoice";
import { mysqlBeijingIso } from "../shared/auto-confirm";
import { uploadImageToCOS, uploadPrivateWangkaPaymentProof, createWangkaPaymentProofViewUrl, deleteImageFromCOS } from "./cos-upload";
import { prepareMibanWalletPayment } from "./miban-wallet-payment-service";
import {
  debitWangkaWalletPayment,
  ensureWangkaWalletCryptoInfrastructure,
  ensureWangkaWalletPaymentInfrastructure,
  readWangkaOrderWalletPayments,
  refundWangkaWalletPayment,
} from "./wangka-wallet-payment";
import { isWangkaEligibleUser, listMergedWangkaMembers } from "./wangka-membership";
import { commerceLegacyUrl } from "./commerce-orders";
import {
  batchSetCommerceAgentCommissions,
  listCommerceAgentCommissionSettings,
  setCommerceAgentCommissionDefaultRateBps,
  setCommerceAgentProductCommission,
  settleCommerceDistributionForSource,
} from "./commerce-distribution";
import { readWangkaPurchaseCounts } from "./wangka-purchase-counts";
import {
  ensureWangkaFavoriteSchema,
  readWangkaFavoriteKeys,
  readWangkaFavoriteRecords,
  removeWangkaFavorite,
  toggleWangkaFavorite,
} from "./wangka-favorites";
import {
  WANGKA_PRODUCT_BRAND_KEY,
  createWangkaProduct,
  ensureWangkaProductSchema,
  listAgentProducts,
  listWangkaAdminProducts,
  listWangkaCatalog,
  reviewWangkaProduct,
  setAgentListing,
  updateWangkaProduct,
} from "./wangka-products";
import {
  addWangkaLedgerRecord,
  assignWangkaLedgerRecordPet,
  createWangkaLedgerInvite,
  deleteWangkaLedgerRecord,
  ensureWangkaLedgerTables,
  getWangkaLedgerOverview,
  getWangkaLedgerRecordLogs,
  syncWangkaLedgerOrders,
  syncWangkaLedgerPets,
  updateWangkaLedgerRecord,
} from "./wangka-ledger";

export const WANGKA_PROJECT_KEY = "proj_cg22u3";
export const WANGKA_BRAND = "旺咔";
const WANGKA_STORE = "miban-limited";
const BEIJING_TIME_ZONE = "Asia/Shanghai";

type DbConn = any;

const ORDER_STATUS = {
  pending_payment: "待付款",
  proof_submitted: "待确认收款",
  paid: "待发货",
  refund_requested: "取消申请中",
  shipped: "已发货",
  completed: "已完成",
  cancelled: "已取消",
  revoked: "已撤销",
} as const;
type WangkaOrderStatus = keyof typeof ORDER_STATUS;

const MIBAN_ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "待处理",
  confirmed: "已确认",
  packing: "打包中",
  shipped: "已发货",
  delivered: "已确认收货",
  cancelled: "已取消",
};

const money = (value: unknown) => Number(Number(value || 0).toFixed(2));
const toInt = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;
const dateOnly = (value: unknown) => {
  if (!value) return "";
  if (value instanceof Date) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: BEIJING_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(value);
  }
  const matched = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  return matched ? matched[0] : "";
};

function parseJsonValue(raw: unknown): unknown {
  if (raw == null) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (Buffer.isBuffer(raw)) {
    try {
      return JSON.parse(raw.toString("utf8"));
    } catch {
      return null;
    }
  }
  return raw;
}

function parsePetIds(raw: unknown, fallbackPetId?: unknown): number[] {
  const value = parseJsonValue(raw);
  const ids = Array.isArray(value)
    ? value.map((item) => toInt(item)).filter((id) => id > 0)
    : [];
  const fallback = toInt(fallbackPetId);
  if (!ids.length && fallback > 0) return [fallback];
  return [...new Set(ids)];
}

type StoredPhotoPetTag = {
  petIds: number[];
  scores: Record<string, number>;
  confidence: number;
  auto: boolean;
};

function uniquePetIds(ids: number[]) {
  return [...new Set(ids.map((id) => toInt(id)).filter((id) => id > 0))];
}

function normalizePhotoPetIds(
  photoCount: number,
  photoPetIds: number[][] | undefined,
  fallbackIds: number[] = []
) {
  return Array.from({ length: photoCount }, (_, index) =>
    uniquePetIds(photoPetIds ? (photoPetIds[index] || []) : fallbackIds)
  );
}

function photoTagsFromIds(photoPetIds: number[][]): StoredPhotoPetTag[] {
  return photoPetIds.map((ids) => {
    const petIds = uniquePetIds(ids);
    return {
      petIds,
      scores: {},
      confidence: petIds.length ? 1 : 0,
      auto: false,
    };
  });
}

function parsePhotoPetTags(raw: unknown): StoredPhotoPetTag[] {
  const value = parseJsonValue(raw);
  if (!Array.isArray(value)) return [];
  return value.map((item: any) => {
    const ids = Array.isArray(item?.petIds)
      ? item.petIds.map((id: unknown) => toInt(id)).filter((id: number) => id > 0)
      : [];
    return {
      petIds: [...new Set(ids)],
      scores: item?.scores && typeof item.scores === "object" ? item.scores : {},
      confidence: Number(item?.confidence || 0),
      auto: item?.auto !== false,
    };
  });
}

function beijingNowText() {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: BEIJING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}${get("month")}${get("day")}${get("hour")}${get("minute")}${get("second")}`;
}

function genOrderNo() {
  return `WK${beijingNowText()}${Math.floor(1000 + Math.random() * 9000)}`;
}

function actorId(ctx: any): number {
  return toInt(ctx?.user?.id);
}

function isSystemSuperAdmin(ctx: any): boolean {
  return String(ctx?.user?.role || "") === "super_admin";
}

// ─── 表结构 ───────────────────────────────────────────────────────
let schemaPromise: Promise<void> | null = null;

async function ensureWangkaSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_members (
        id INT NOT NULL AUTO_INCREMENT,
        user_id INT NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'member',
        tier VARCHAR(20) NOT NULL DEFAULT 'member',
        nickname VARCHAR(80) NULL,
        phone VARCHAR(30) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_wangka_members_user (user_id),
        KEY idx_wangka_members_role (role)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_pets (
        id INT NOT NULL AUTO_INCREMENT,
        user_id INT NOT NULL,
        name VARCHAR(60) NOT NULL,
        species VARCHAR(20) NOT NULL DEFAULT 'cat',
        breed VARCHAR(80) NULL,
        gender VARCHAR(10) NULL,
        birthday DATE NULL,
        birthplace VARCHAR(120) NULL,
        weight_kg DECIMAL(6,2) NULL,
        weight_range VARCHAR(30) NULL,
        coat_color VARCHAR(60) NULL,
        personality VARCHAR(500) NULL,
        sterilized TINYINT(1) NOT NULL DEFAULT 0,
        sterilized_date DATE NULL,
        had_offspring TINYINT(1) NOT NULL DEFAULT 0,
        offspring_date DATE NULL,
        offspring_years VARCHAR(60) NULL,
        offspring_count INT NULL,
        medical_history VARCHAR(1000) NULL,
        vaccine_date DATE NULL,
        deworm_date DATE NULL,
        avatar_url VARCHAR(1024) NULL,
        cover_url VARCHAR(1024) NULL,
        photos_json JSON NULL,
        notes VARCHAR(1000) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_wangka_pets_user (user_id, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      // 老表补齐出生地字段。
      {
        const [petColumns] = await conn.execute(
          `SELECT COLUMN_NAME FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='wangka_pets' AND COLUMN_NAME='birthplace' LIMIT 1`
        );
        if (!(petColumns as any[]).length) {
          await conn.execute(`ALTER TABLE wangka_pets ADD COLUMN birthplace VARCHAR(120) NULL AFTER birthday`);
        }
        const ensurePetColumn = async (column: string, ddl: string) => {
          const [cols] = await conn.execute(
            `SELECT COLUMN_NAME FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='wangka_pets' AND COLUMN_NAME=? LIMIT 1`,
            [column]
          );
          if (!(cols as any[]).length) await conn.execute(`ALTER TABLE wangka_pets ADD COLUMN ${ddl}`);
        };
        await ensurePetColumn("sterilized_date", "sterilized_date DATE NULL AFTER sterilized");
        await ensurePetColumn("had_offspring", "had_offspring TINYINT(1) NOT NULL DEFAULT 0 AFTER sterilized_date");
        await ensurePetColumn("offspring_date", "offspring_date DATE NULL AFTER had_offspring");
        await ensurePetColumn("offspring_years", "offspring_years VARCHAR(60) NULL AFTER offspring_date");
        await ensurePetColumn("offspring_count", "offspring_count INT NULL AFTER offspring_years");
        await ensurePetColumn("weight_range", "weight_range VARCHAR(30) NULL AFTER weight_kg");
        await ensurePetColumn("coat_color", "coat_color VARCHAR(60) NULL AFTER weight_range");
        await ensurePetColumn("personality", "personality VARCHAR(500) NULL AFTER coat_color");
        await ensurePetColumn("medical_history", "medical_history VARCHAR(1000) NULL AFTER offspring_count");
        await ensurePetColumn("cover_url", "cover_url VARCHAR(1024) NULL AFTER avatar_url");
      }
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_pet_moments (
        id INT NOT NULL AUTO_INCREMENT,
        pet_id INT NULL,
        user_id INT NOT NULL,
        content VARCHAR(1000) NULL,
        photos_json JSON NULL,
        video_url VARCHAR(1024) NULL,
        video_duration_seconds INT NULL,
        videos_json JSON NULL,
        happened_at DATE NULL,
        location VARCHAR(120) NULL,
        pet_ids_json JSON NULL,
        photo_pet_tags_json JSON NULL,
        recognition_status VARCHAR(16) NOT NULL DEFAULT 'done',
        recognition_error VARCHAR(255) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at DATETIME NULL,
        PRIMARY KEY (id),
        KEY idx_wangka_pet_moments (pet_id, happened_at, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_user_preferences (
        user_id INT NOT NULL,
        album_view VARCHAR(16) NOT NULL DEFAULT 'date',
        album_columns TINYINT NOT NULL DEFAULT 3,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      {
        const [cols] = await conn.execute(
          `SELECT COLUMN_NAME FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='wangka_user_preferences' AND COLUMN_NAME='album_columns' LIMIT 1`
        );
        if (!(cols as any[]).length) {
          await conn.execute(`ALTER TABLE wangka_user_preferences ADD COLUMN album_columns TINYINT NOT NULL DEFAULT 3 AFTER album_view`);
        }
      }
      {
        const ensureMomentColumn = async (column: string, ddl: string) => {
          const [cols] = await conn.execute(
            `SELECT COLUMN_NAME FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='wangka_pet_moments' AND COLUMN_NAME=? LIMIT 1`,
            [column]
          );
          if (!(cols as any[]).length) await conn.execute(`ALTER TABLE wangka_pet_moments ADD COLUMN ${ddl}`);
        };
        await ensureMomentColumn("location", "location VARCHAR(120) NULL AFTER happened_at");
        await ensureMomentColumn("video_url", "video_url VARCHAR(1024) NULL AFTER photos_json");
        await ensureMomentColumn("video_duration_seconds", "video_duration_seconds INT NULL AFTER video_url");
        await ensureMomentColumn("videos_json", "videos_json JSON NULL AFTER video_duration_seconds");
        await ensureMomentColumn("pet_ids_json", "pet_ids_json JSON NULL AFTER location");
        await ensureMomentColumn("photo_pet_tags_json", "photo_pet_tags_json JSON NULL AFTER pet_ids_json");
        await ensureMomentColumn("recognition_status", "recognition_status VARCHAR(16) NOT NULL DEFAULT 'done' AFTER photo_pet_tags_json");
        await ensureMomentColumn("recognition_error", "recognition_error VARCHAR(255) NULL AFTER recognition_status");
        await ensureMomentColumn("deleted_at", "deleted_at DATETIME NULL AFTER created_at");
        // 自动识别已停用：历史队列里的待处理记录统一收口，避免前端继续轮询。
        await conn.execute(
          `UPDATE wangka_pet_moments
           SET recognition_status='done', recognition_error=NULL
           WHERE recognition_status IN ('pending','processing')`
        );
        const [nullable] = await conn.execute(
          `SELECT IS_NULLABLE FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='wangka_pet_moments' AND COLUMN_NAME='pet_id' LIMIT 1`
        );
        if ((nullable as any[])[0]?.IS_NULLABLE === "NO") {
          await conn.execute(`ALTER TABLE wangka_pet_moments MODIFY COLUMN pet_id INT NULL`);
        }
        await conn.execute(
          `UPDATE wangka_pet_moments
           SET pet_ids_json=JSON_ARRAY(pet_id), recognition_status='done'
           WHERE pet_id IS NOT NULL AND pet_ids_json IS NULL`
        );
      }
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_home_album (
        id INT NOT NULL AUTO_INCREMENT,
        user_id INT NOT NULL,
        photo_url VARCHAR(1024) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_wangka_home_album_user (user_id, sort_order, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_home_album_settings (
        user_id INT NOT NULL,
        slideshow_enabled TINYINT(1) NOT NULL DEFAULT 1,
        selected_photo_id INT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_orders (
        id INT NOT NULL AUTO_INCREMENT,
        order_no VARCHAR(40) NOT NULL,
        user_id INT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'pending_payment',
        total_cny DECIMAL(12,2) NOT NULL,
        receiver_name VARCHAR(60) NOT NULL,
        receiver_phone VARCHAR(30) NOT NULL,
        receiver_address VARCHAR(500) NOT NULL,
        receiver_address_id INT NULL,
        buyer_note VARCHAR(500) NULL,
        invoice_type VARCHAR(16) NULL,
        invoice_title VARCHAR(200) NULL,
        invoice_tax_no VARCHAR(100) NULL,
        payment_proof_key VARCHAR(512) NULL,
        payment_note VARCHAR(500) NULL,
        tracking_no VARCHAR(80) NULL,
        tracking_company VARCHAR(40) NULL,
        stock_deducted TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        paid_at DATETIME NULL,
        shipped_at DATETIME NULL,
        completed_at DATETIME NULL,
        PRIMARY KEY (id),
        UNIQUE KEY uq_wangka_orders_no (order_no),
        KEY idx_wangka_orders_user (user_id, created_at),
        KEY idx_wangka_orders_status (status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      // 老表补齐地址簿与发票字段（CREATE TABLE IF NOT EXISTS 不会修改已存在的表）。
      const ensureOrderColumn = async (column: string, ddl: string) => {
        const [columns] = await conn.execute(
          `SELECT COLUMN_NAME FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='wangka_orders' AND COLUMN_NAME=? LIMIT 1`,
          [column]
        );
        if (!(columns as any[]).length) await conn.execute(`ALTER TABLE wangka_orders ADD COLUMN ${ddl}`);
      };
      await ensureOrderColumn("receiver_address_id", "receiver_address_id INT NULL AFTER receiver_address");
      await ensureOrderColumn("invoice_type", "invoice_type VARCHAR(16) NULL AFTER buyer_note");
      await ensureOrderColumn("invoice_title", "invoice_title VARCHAR(200) NULL AFTER invoice_type");
      await ensureOrderColumn("invoice_tax_no", "invoice_tax_no VARCHAR(100) NULL AFTER invoice_title");
      await ensureOrderColumn("refund_reason", "refund_reason VARCHAR(500) NULL AFTER payment_note");
      await ensureOrderColumn("refund_requested_at", "refund_requested_at DATETIME NULL AFTER refund_reason");
      await ensureOrderColumn("refund_previous_status", "refund_previous_status VARCHAR(24) NULL AFTER refund_requested_at");
      await ensureOrderColumn("refund_handled_at", "refund_handled_at DATETIME NULL AFTER refund_previous_status");
      await ensureOrderColumn("refund_handled_by", "refund_handled_by INT NULL AFTER refund_handled_at");
      await ensureOrderColumn("refund_admin_note", "refund_admin_note VARCHAR(500) NULL AFTER refund_handled_by");
      await ensureOrderColumn("refund_status", "refund_status VARCHAR(24) NOT NULL DEFAULT 'none' AFTER refund_admin_note");
      await ensureOrderColumn("refund_method", "refund_method VARCHAR(24) NULL AFTER refund_status");
      await ensureOrderColumn("refund_amount_cny", "refund_amount_cny DECIMAL(12,2) NULL AFTER refund_method");
      await ensureOrderColumn("refunded_at", "refunded_at DATETIME NULL AFTER refund_amount_cny");
      await ensureOrderColumn("refunded_by", "refunded_by INT NULL AFTER refunded_at");
      await ensureOrderColumn("refund_note", "refund_note VARCHAR(500) NULL AFTER refunded_by");
      await ensureOrderColumn("cancelled_at", "cancelled_at DATETIME NULL AFTER refund_note");
      await ensureOrderColumn("cancelled_by", "cancelled_by INT NULL AFTER cancelled_at");
      await ensureOrderColumn("revoked_at", "revoked_at DATETIME NULL AFTER cancelled_by");
      await ensureOrderColumn("revoked_by", "revoked_by INT NULL AFTER revoked_at");
      await ensureOrderColumn("revoke_note", "revoke_note VARCHAR(500) NULL AFTER revoked_by");
      await ensureOrderColumn("deleted_at", "deleted_at DATETIME NULL AFTER revoke_note");
      await ensureOrderColumn("deleted_by", "deleted_by INT NULL AFTER deleted_at");
      await ensureOrderColumn("tracking_company", "tracking_company VARCHAR(40) NULL AFTER tracking_no");
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_order_items (
        id INT NOT NULL AUTO_INCREMENT,
        order_id INT NOT NULL,
        product_key VARCHAR(80) NOT NULL,
        sku_id VARCHAR(80) NOT NULL,
        name VARCHAR(200) NOT NULL,
        image_url VARCHAR(1024) NULL,
        price_cny DECIMAL(12,2) NOT NULL,
        qty INT NOT NULL,
        subtotal_cny DECIMAL(12,2) NOT NULL,
        PRIMARY KEY (id),
        KEY idx_wangka_order_items_order (order_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_barcodes (
        id INT NOT NULL AUTO_INCREMENT,
        code VARCHAR(120) NOT NULL,
        product_key VARCHAR(80) NOT NULL,
        sku_id VARCHAR(80) NOT NULL,
        note VARCHAR(200) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_wangka_barcodes_code (code),
        KEY idx_wangka_barcodes_sku (product_key, sku_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_settings (
        setting_key VARCHAR(60) NOT NULL,
        setting_value TEXT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (setting_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await ensureWangkaLedgerTables(conn);
      await ensureWangkaFavoriteSchema(conn);
      await conn.execute(
        `INSERT IGNORE INTO wangka_settings (setting_key, setting_value) VALUES (?, ?)`,
        [
          "payment_instruction",
          "下单后请联系旺咔客服确认付款方式。付款完成后，把付款截图上传到订单详情，管理员确认收款后会尽快安排发货。",
        ]
      );
      await conn.execute(
        `INSERT IGNORE INTO wangka_settings (setting_key, setting_value) VALUES (?, ?)`,
        ["service_contact", "客服微信：wangka-pet（添加时请备注旺咔订单号）"]
      );
      // 清理早期开发阶段写入的系统默认码；它不是厂家条形码，不能计入“已绑定”。
      await conn.execute(
        `DELETE FROM wangka_barcodes WHERE code=? AND note=?`,
        ["WANGKA|wangka-granatapet-surf-turf|surf-turf-beef-seafood-200g", "旺咔商品码（系统默认）"]
      );
      await ensureWangkaProductSchema(conn);
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

async function withWangkaConn<T>(fn: (conn: DbConn) => Promise<T>): Promise<T> {
  await ensureWangkaSchema();
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  return fn(conn);
}

async function withWangkaTx<T>(fn: (conn: DbConn) => Promise<T>): Promise<T> {
  await ensureWangkaSchema();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (error) {
    if (started) {
      try {
        await conn.rollback();
      } catch {
        // 回滚失败时保留原始错误，交由上层提示重试。
      }
    }
    throw error;
  } finally {
    if (typeof conn.release === "function") conn.release();
  }
}

// ─── 会员 ─────────────────────────────────────────────────────────
async function ensureMember(conn: DbConn, user: any) {
  const userId = toInt(user?.id);
  if (!userId) throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录" });
  await conn.execute(
    `INSERT INTO wangka_members (user_id, role, tier, nickname, phone)
     VALUES (?, 'member', 'member', ?, ?)
     ON DUPLICATE KEY UPDATE nickname=VALUES(nickname), phone=VALUES(phone)`,
    [userId, String(user?.name || "").slice(0, 80), String(user?.phone || "").slice(0, 30)]
  );
  const [rows] = await conn.execute(`SELECT * FROM wangka_members WHERE user_id=? LIMIT 1`, [userId]);
  return (rows as any[])[0] || null;
}

async function readMember(conn: DbConn, userId: number) {
  const [rows] = await conn.execute(`SELECT * FROM wangka_members WHERE user_id=? LIMIT 1`, [userId]);
  return (rows as any[])[0] || null;
}

async function isWangkaAdmin(userId: number): Promise<boolean> {
  if (!userId) return false;
  const member = await withWangkaConn((conn) => readMember(conn, userId));
  return String(member?.role || "") === "admin";
}

/** 米伴里被授权「旺咔」精选系列的商家，同时拥有旺咔后台的商品、库存与订单管理权。 */
async function isWangkaMerchant(userId: number, existingConn?: DbConn): Promise<boolean> {
  if (!userId) return false;
  try {
    const check = async (conn: DbConn) => {
      const [rows] = await conn.execute(
        `SELECT 1
           FROM miban_supplier_members m
           JOIN miban_suppliers s ON s.id=m.supplier_id
           JOIN miban_supplier_series ss ON ss.supplier_id=m.supplier_id
          WHERE m.user_id=? AND m.active=1 AND s.active=1 AND ss.series_key='wangka'
          LIMIT 1`,
        [userId]
      );
      return Boolean((rows as any[])[0]);
    };
    return existingConn ? await check(existingConn) : await withWangkaConn(check);
  } catch {
    // 商家体系尚未初始化时，不影响原有超级管理员与旺咔管理员。
    return false;
  }
}

const wangkaAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const ok = isSystemSuperAdmin(ctx) || (await isWangkaAdmin(actorId(ctx))) || (await isWangkaMerchant(actorId(ctx)));
  if (!ok) throw new TRPCError({ code: "FORBIDDEN", message: "仅旺咔管理员可操作" });
  return next({ ctx });
});

async function requireWangkaAdmin(ctx: any): Promise<void> {
  const ok = isSystemSuperAdmin(ctx) || (await isWangkaAdmin(actorId(ctx))) || (await isWangkaMerchant(actorId(ctx)));
  if (!ok) throw new TRPCError({ code: "FORBIDDEN", message: "仅旺咔管理员可操作" });
}

// ─── 商品与库存 ───────────────────────────────────────────────────
async function readCatalog(conn?: DbConn): Promise<LimitedProduct[]> {
  const catalog = await getMibanProductBasicsCatalog(WANGKA_STORE, conn);
  const staticProducts = catalog.products.filter((product) => product.brand === WANGKA_BRAND);
  if (!conn) return staticProducts;
  const dynamicProducts = await listWangkaCatalog(conn);
  // 主档里已存在的商品（含待审核、已下架）一律以主档状态为准，不能回退到静态目录。
  const [masterRows] = await conn.execute(
    `SELECT product_key FROM commerce_product_master WHERE brand_store_key=?`,
    [WANGKA_PRODUCT_BRAND_KEY]
  );
  const masterKeys = new Set((masterRows as any[]).map((row) => String(row.product_key)));
  return [...dynamicProducts, ...staticProducts.filter((product) => !masterKeys.has(product.key))];
}

function findProduct(products: LimitedProduct[], key: string) {
  return products.find((product) => product.key === key);
}

function findSku(product: LimitedProduct, skuId: string) {
  return product.skus.find((sku) => sku.id === skuId);
}

async function readStockStates(conn: DbConn): Promise<Map<string, { stockQty: number; isActive: boolean }>> {
  const [rows] = await conn.execute(
    `SELECT product_key, sku_id, is_active, stock_qty FROM miban_limited_sku_state`
  );
  const map = new Map<string, { stockQty: number; isActive: boolean }>();
  for (const row of rows as any[]) {
    map.set(`${row.product_key}:${row.sku_id}`, {
      stockQty: Math.max(0, toInt(row.stock_qty)),
      isActive: toInt(row.is_active) === 1,
    });
  }
  return map;
}

type PublicSku = {
  id: string;
  name: string;
  subtitle: string;
  priceCny: number;
  unitLabel: string;
  netContentText: string;
  maxPurchaseQty: number;
  image: string;
  heroImages: string[];
  detailImages: string[];
  stockQty: number;
  isActive: boolean;
};

type PublicProduct = {
  key: string;
  brand: string;
  status: string;
  category: string;
  badge: string;
  title: string;
  subtitle: string;
  highlights: string[];
  image: string;
  detail: LimitedProduct["detail"];
  skus: PublicSku[];
  totalStock: number;
  minPrice: number;
  shippingText: string;
  purchaseCount: number;
  isFavorite: boolean;
};

function mapPublicProduct(
  product: LimitedProduct,
  states: Map<string, { stockQty: number; isActive: boolean }>,
  purchaseCount = 0,
  isFavorite = false
): PublicProduct {
  const skus: PublicSku[] = product.skus.map((sku: LimitedProductSku) => {
    const state = states.get(`${product.key}:${sku.id}`);
    return {
      id: sku.id,
      name: sku.name,
      subtitle: sku.subtitle,
      priceCny: money(sku.priceCny),
      unitLabel: sku.unitLabel,
      netContentText: sku.netContentText,
      maxPurchaseQty: Math.max(1, toInt(sku.maxPurchaseQty) || 1),
      image: sku.image,
      heroImages: sku.heroImages || [],
      detailImages: sku.detailImages || [],
      stockQty: state?.stockQty ?? 0,
      isActive: Boolean(state?.isActive) && sku.active !== false,
    };
  });
  return {
    key: product.key,
    brand: product.brand,
    status: product.status,
    category: product.category,
    badge: product.card.badge,
    title: product.card.title,
    subtitle: product.card.subtitle,
    highlights: product.card.highlights,
    image: product.card.image,
    detail: product.detail,
    skus,
    totalStock: skus.reduce((sum, sku) => sum + sku.stockQty, 0),
    minPrice: skus.length ? Math.min(...skus.map((sku) => sku.priceCny)) : 0,
    shippingText: product.productBasics?.shippingText || "",
    purchaseCount: Math.max(0, toInt(purchaseCount)),
    isFavorite: Boolean(isFavorite),
  };
}

async function adjustStock(
  conn: DbConn,
  input: {
    productKey: string;
    skuId: string;
    delta: number;
    eventType: string;
    operatorUserId?: number | null;
    note?: string | null;
    orderId?: number | null;
  }
): Promise<{ before: number; after: number }> {
  const [rows] = await conn.execute(
    `SELECT stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? FOR UPDATE`,
    [input.productKey, input.skuId]
  );
  const existing = (rows as any[])[0];
  if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "库存记录不存在，请先在米伴商品后台初始化该商品库存" });
  const before = toInt(existing.stock_qty);
  const after = before + input.delta;
  if (after < 0) throw new TRPCError({ code: "BAD_REQUEST", message: `库存不足，当前仅剩 ${before} 件` });
  await conn.execute(
    `UPDATE miban_limited_sku_state SET stock_qty=?, updated_by=? WHERE product_key=? AND sku_id=?`,
    [after, input.operatorUserId ?? null, input.productKey, input.skuId]
  );
  await conn.execute(
    `INSERT INTO miban_limited_stock_movements
       (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.productKey,
      input.skuId,
      input.eventType,
      input.delta,
      before,
      after,
      input.orderId ?? null,
      input.operatorUserId ?? null,
      input.note ? String(input.note).slice(0, 500) : null,
    ]
  );
  return { before, after };
}

async function resolveScanCode(conn: DbConn, code: string) {
  const trimmed = String(code || "").trim();
  if (!trimmed) throw new TRPCError({ code: "BAD_REQUEST", message: "请输入或扫描商品码" });
  const [rows] = await conn.execute(`SELECT * FROM wangka_barcodes WHERE code=? LIMIT 1`, [trimmed]);
  let mapping = (rows as any[])[0];
  if (!mapping && trimmed.startsWith("WANGKA|")) {
    const [, productKey, skuId] = trimmed.split("|");
    if (productKey && skuId) mapping = { product_key: productKey, sku_id: skuId };
  }
  if (!mapping) throw new TRPCError({ code: "NOT_FOUND", message: "未识别这个商品码，请先在商品管理里绑定条码" });
  const products = await readCatalog(conn);
  const product = findProduct(products, String(mapping.product_key));
  const sku = product ? findSku(product, String(mapping.sku_id)) : undefined;
  if (!product || !sku) throw new TRPCError({ code: "NOT_FOUND", message: "商品码对应的商品不存在" });
  return { code: trimmed, product, sku };
}

// ─── 订单映射 ─────────────────────────────────────────────────────
function mapOrderRow(row: any) {
  return {
    id: toInt(row.id),
    userId: toInt(row.user_id),
    orderNo: String(row.order_no),
    status: String(row.status) as WangkaOrderStatus,
    statusLabel: ORDER_STATUS[String(row.status) as WangkaOrderStatus] || String(row.status),
    totalCny: money(row.total_cny),
    receiverName: String(row.receiver_name || ""),
    receiverPhone: String(row.receiver_phone || ""),
    receiverAddress: String(row.receiver_address || ""),
    receiverAddressId: row.receiver_address_id == null ? null : toInt(row.receiver_address_id),
    buyerNote: row.buyer_note || "",
    invoice: row.invoice_type
      ? {
          type: String(row.invoice_type),
          title: String(row.invoice_title || ""),
          taxNo: row.invoice_tax_no ? String(row.invoice_tax_no) : "",
        }
      : null,
    paymentNote: row.payment_note || "",
    hasPaymentProof: Boolean(row.payment_proof_key),
    trackingNo: row.tracking_no || "",
    trackingCompany: row.tracking_company || "",
    refundReason: row.refund_reason || "",
    refundRequestedAt: row.refund_requested_at || null,
    refundPreviousStatus: row.refund_previous_status || "",
    refundHandledAt: row.refund_handled_at || null,
    refundAdminNote: row.refund_admin_note || "",
    refundStatus: String(row.refund_status || "none"),
    refundMethod: String(row.refund_method || ""),
    refundAmountCny: money(row.refund_amount_cny),
    refundedAt: row.refunded_at || null,
    refundedBy: row.refunded_by == null ? null : toInt(row.refunded_by),
    refundNote: row.refund_note || "",
    cancelledAt: row.cancelled_at || null,
    cancelledBy: row.cancelled_by == null ? null : toInt(row.cancelled_by),
    revokedAt: row.revoked_at || null,
    revokedBy: row.revoked_by == null ? null : toInt(row.revoked_by),
    revokeNote: row.revoke_note || "",
    deletedAt: row.deleted_at || null,
    deletedBy: row.deleted_by == null ? null : toInt(row.deleted_by),
    createdAt: row.created_at,
    paidAt: row.paid_at,
    shippedAt: mysqlBeijingIso(row.shipped_at),
    completedAt: row.completed_at,
  };
}

async function readOrderItems(conn: DbConn, orderIds: number[]) {
  if (!orderIds.length) return new Map<number, any[]>();
  const placeholders = orderIds.map(() => "?").join(",");
  const [rows] = await conn.execute(
    `SELECT * FROM wangka_order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
    orderIds
  );
  const map = new Map<number, any[]>();
  for (const row of rows as any[]) {
    const list = map.get(toInt(row.order_id)) || [];
    list.push({
      id: toInt(row.id),
      productKey: String(row.product_key),
      skuId: String(row.sku_id),
      name: String(row.name),
      imageUrl: row.image_url || "",
      priceCny: money(row.price_cny),
      qty: toInt(row.qty),
      subtotalCny: money(row.subtotal_cny),
    });
    map.set(toInt(row.order_id), list);
  }
  return map;
}

async function readOrderDetail(conn: DbConn, orderId: number) {
  const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? LIMIT 1`, [orderId]);
  const row = (rows as any[])[0];
  if (!row) return null;
  const items = await readOrderItems(conn, [orderId]);
  const walletPayments = await readWangkaOrderWalletPayments([orderId], conn);
  return {
    ...mapOrderRow(row),
    items: items.get(orderId) || [],
    walletPayments: walletPayments.get(orderId) || [],
  };
}

async function attachWalletPayments(conn: DbConn, orders: any[]) {
  const walletPayments = await readWangkaOrderWalletPayments(orders.map((order) => order.id), conn);
  return orders.map((order) => ({ ...order, walletPayments: walletPayments.get(order.id) || [] }));
}

async function refundWangkaPaidOrder(conn: DbConn, order: any, actorUserId: number, note: string) {
  const orderId = toInt(order.id);
  const walletPayments = await readWangkaOrderWalletPayments([orderId], conn);
  let refunded = false;
  if (walletPayments.get(orderId)?.length) {
    await refundWangkaWalletPayment({
      transaction: conn,
      order: { id: orderId, userId: toInt(order.user_id), orderNo: String(order.order_no) },
      actorUserId,
    });
    refunded = true;
  }
  if (toInt(order.stock_deducted) === 1) {
    const items = await readOrderItems(conn, [orderId]);
    for (const item of items.get(orderId) || []) {
      await adjustStock(conn, {
        productKey: item.productKey,
        skuId: item.skuId,
        delta: item.qty,
        eventType: "wangka_refund",
        operatorUserId: actorUserId,
        note,
        orderId,
      });
    }
  }
  await conn.execute(`UPDATE wangka_orders SET status='cancelled', stock_deducted=0 WHERE id=?`, [orderId]);
  return { refunded };
}

function roundCny(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function wangkaWalletPaidCny(payments: Array<{ cnyValue?: unknown }>): number {
  return roundCny(payments.reduce((sum, payment) => sum + Number(payment?.cnyValue || 0), 0));
}

/**
 * 管理员取消订单：
 * - 未付款订单直接取消，不需要退款；
 * - 旺咔钱包付款在事务内原币退回；
 * - 非钱包付款必须由管理员确认已完成原路退款，避免“取消但钱没退”；
 * - 已扣库存回补，账本支出在事务外由调用方撤销。
 */
async function cancelWangkaOrder(params: {
  conn: DbConn;
  order: any;
  actorUserId: number;
  note: string;
  offlineRefundConfirmed: boolean;
}) {
  const { conn, order, actorUserId, note, offlineRefundConfirmed } = params;
  const orderId = toInt(order.id);
  const status = String(order.status || "");
  if (!["pending_payment", "proof_submitted", "paid", "refund_requested"].includes(status)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "当前订单状态不能取消" });
  }

  const payments = (await readWangkaOrderWalletPayments([orderId], conn)).get(orderId) || [];
  const totalCny = roundCny(Number(order.total_cny || 0));
  const walletPaidCny = wangkaWalletPaidCny(payments);
  const offlineCny = roundCny(Math.max(0, totalCny - walletPaidCny));
  const needsOfflineConfirmation = offlineCny > 0.005 && (status !== "pending_payment" || walletPaidCny > 0);
  if (needsOfflineConfirmation && !offlineRefundConfirmed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `该订单还有 ¥${offlineCny.toFixed(2)} 非钱包付款，请确认已完成原路退款后再取消`,
    });
  }

  await refundWangkaPaidOrder(conn, order, actorUserId, note || `旺咔订单 ${order.order_no} 管理员取消`);

  const hasRefund = status !== "pending_payment" || walletPaidCny > 0;
  const refundMethod = !hasRefund
    ? "none"
    : walletPaidCny > 0 && offlineCny > 0.005
      ? "mixed"
      : walletPaidCny > 0
        ? "wallet"
        : offlineCny > 0.005
          ? "offline"
          : "none";
  const refundStatus = hasRefund ? "refunded" : "not_required";
  const refundAmountCny = hasRefund ? totalCny : 0;

  await conn.execute(
    `UPDATE wangka_orders
     SET status='cancelled', stock_deducted=0, cancelled_at=NOW(), cancelled_by=?,
         refund_status=?, refund_method=?, refund_amount_cny=?,
         refunded_at=CASE WHEN ?=1 THEN NOW() ELSE NULL END,
         refunded_by=CASE WHEN ?=1 THEN ? ELSE NULL END,
         refund_note=?, refund_handled_at=NOW(), refund_handled_by=?,
         refund_admin_note=COALESCE(NULLIF(?, ''), refund_admin_note)
     WHERE id=?`,
    [
      actorUserId,
      refundStatus,
      refundMethod,
      refundAmountCny,
      hasRefund ? 1 : 0,
      hasRefund ? 1 : 0,
      actorUserId,
      note || null,
      actorUserId,
      note || "",
      orderId,
    ]
  );

  return {
    refunded: hasRefund,
    refundStatus,
    refundMethod,
    refundAmountCny,
    walletPaidCny,
    offlineCny,
    orderUserId: toInt(order.user_id),
  };
}

/** 为历史取消单或线下退款单登记退款完成；钱包未退部分会先自动原币退回。 */
async function markWangkaOrderRefunded(params: {
  conn: DbConn;
  order: any;
  actorUserId: number;
  note: string;
  offlineRefundConfirmed: boolean;
}) {
  const { conn, order, actorUserId, note, offlineRefundConfirmed } = params;
  const orderId = toInt(order.id);
  if (String(order.status) !== "cancelled") {
    throw new TRPCError({ code: "BAD_REQUEST", message: "只有已取消订单可以登记退款" });
  }
  if (String(order.refund_status || "") === "refunded" || String(order.refund_status || "") === "not_required") {
    return { ok: true, alreadyMarked: true, orderUserId: toInt(order.user_id) };
  }

  const payments = (await readWangkaOrderWalletPayments([orderId], conn)).get(orderId) || [];
  const totalCny = roundCny(Number(order.total_cny || 0));
  const walletPaidCny = wangkaWalletPaidCny(payments);
  const offlineCny = roundCny(Math.max(0, totalCny - walletPaidCny));
  const hasPaymentEvidence = Boolean(order.paid_at) || Boolean(order.payment_proof_key) || payments.length > 0;
  if (!hasPaymentEvidence && String(order.refund_status || "") === "none") {
    await conn.execute(
      `UPDATE wangka_orders SET refund_status='not_required', refund_method='none', refund_amount_cny=0 WHERE id=?`,
      [orderId]
    );
    return { ok: true, alreadyMarked: true, refundMethod: "none", refundAmountCny: 0, orderUserId: toInt(order.user_id) };
  }
  if (offlineCny > 0.005 && !offlineRefundConfirmed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `该订单还有 ¥${offlineCny.toFixed(2)} 非钱包付款，请确认已完成原路退款后再登记`,
    });
  }
  if (payments.some((payment: any) => !payment.refunded)) {
    await refundWangkaWalletPayment({
      transaction: conn,
      order: { id: orderId, userId: toInt(order.user_id), orderNo: String(order.order_no) },
      actorUserId,
    });
  }
  const refundMethod = walletPaidCny > 0 && offlineCny > 0.005
    ? "mixed"
    : walletPaidCny > 0
      ? "wallet"
      : offlineCny > 0.005
        ? "offline"
        : "none";
  await conn.execute(
    `UPDATE wangka_orders
     SET refund_status='refunded', refund_method=?, refund_amount_cny=?,
         refunded_at=NOW(), refunded_by=?, refund_note=?
     WHERE id=?`,
    [refundMethod, totalCny, actorUserId, note || null, orderId]
  );
  return { ok: true, alreadyMarked: false, refundMethod, refundAmountCny: totalCny, orderUserId: toInt(order.user_id) };
}

// ─── 路由 ─────────────────────────────────────────────────────────
export const wangkaRouter = router({
  /** 当前用户进入旺咔时的会员上下文（首次访问自动建档，不单独注册）。 */
  myContext: protectedProcedure.query(async ({ ctx }) => {
    return withWangkaConn(async (conn) => {
      const member = await ensureMember(conn, ctx.user);
      const userId = actorId(ctx);
      const [petRows] = await conn.execute(`SELECT COUNT(*) AS total FROM wangka_pets WHERE user_id=?`, [userId]);
      const [orderRows] = await conn.execute(
        `SELECT COUNT(*) AS total FROM wangka_orders
         WHERE user_id=? AND deleted_at IS NULL AND status NOT IN ('completed','cancelled','revoked')`,
        [userId]
      );
      return {
        user: {
          id: userId,
          name: String(ctx.user?.name || ""),
          phone: String(ctx.user?.phone || ""),
          avatar: String(ctx.user?.avatar || ""),
        },
        member: {
          role: String(member?.role || "member"),
          tier: String(member?.tier || "member"),
          isAdmin: isSystemSuperAdmin(ctx) || String(member?.role || "") === "admin" || (await isWangkaMerchant(userId, conn)),
          isSuperAdmin: isSystemSuperAdmin(ctx),
          since: member?.created_at || null,
        },
        petCount: toInt((petRows as any[])[0]?.total),
        activeOrderCount: toInt((orderRows as any[])[0]?.total),
      };
    });
  }),

  products: router({
    list: publicProcedure.query(async ({ ctx }) => {
      return withWangkaConn(async (conn) => {
        const userId = toInt((ctx.user as any)?.id);
        const [products, states, favoriteKeys, purchaseCounts] = await Promise.all([
          readCatalog(conn),
          readStockStates(conn),
          readWangkaFavoriteKeys(conn, userId),
          readWangkaPurchaseCounts(conn, userId),
        ]);
        return products.map((product) =>
          mapPublicProduct(
            product,
            states,
            purchaseCounts.get(product.key) || 0,
            favoriteKeys.has(product.key)
          )
        );
      });
    }),
    get: publicProcedure.input(z.object({ key: z.string().min(1).max(80) })).query(async ({ ctx, input }) => {
      return withWangkaConn(async (conn) => {
        const userId = toInt((ctx.user as any)?.id);
        const [products, states, favoriteKeys, purchaseCounts] = await Promise.all([
          readCatalog(conn),
          readStockStates(conn),
          readWangkaFavoriteKeys(conn, userId),
          readWangkaPurchaseCounts(conn, userId),
        ]);
        const product = findProduct(products, input.key);
        if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在或已下架" });
        return mapPublicProduct(
          product,
          states,
          purchaseCounts.get(product.key) || 0,
          favoriteKeys.has(product.key)
        );
      });
    }),
  }),

  favorites: router({
    list: protectedProcedure.query(async ({ ctx }) =>
      withWangkaConn(async (conn) => {
        const userId = toInt(ctx.user?.id);
        const records = await readWangkaFavoriteRecords(conn, userId);
        if (!records.length) return [];
        const [products, states, purchaseCounts] = await Promise.all([
          readCatalog(conn),
          readStockStates(conn),
          readWangkaPurchaseCounts(conn, userId),
        ]);
        return records.map((record) => {
          const product = findProduct(products, record.productKey);
          if (!product) {
            return {
              productKey: record.productKey,
              productName: record.productName,
              productImage: record.productImage,
              createdAt: record.createdAt,
              exists: false,
              status: "off_sale",
              totalStock: 0,
              availability: "off_sale" as const,
              product: null,
            };
          }
          const mapped = mapPublicProduct(
            product,
            states,
            purchaseCounts.get(product.key) || 0,
            true
          );
          const availability = mapped.status !== "on_sale"
            ? ("off_sale" as const)
            : mapped.totalStock <= 0
              ? ("out_of_stock" as const)
              : ("available" as const);
          return {
            productKey: record.productKey,
            productName: mapped.title || record.productName,
            productImage: mapped.image || record.productImage,
            createdAt: record.createdAt,
            exists: true,
            status: mapped.status,
            totalStock: mapped.totalStock,
            availability,
            product: mapped,
          };
        });
      })
    ),
    toggle: protectedProcedure
      .input(z.object({ productKey: z.string().min(1).max(80) }))
      .mutation(async ({ ctx, input }) =>
        withWangkaConn(async (conn) => {
          const userId = toInt(ctx.user?.id);
          const [products, states, favoriteKeys] = await Promise.all([
            readCatalog(conn),
            readStockStates(conn),
            readWangkaFavoriteKeys(conn, userId),
          ]);
          const product = findProduct(products, input.productKey);
          if (!product) throw new TRPCError({ code: "NOT_FOUND", message: "商品不存在或已下架" });
          if (!favoriteKeys.has(product.key) && product.status !== "on_sale") {
            throw new TRPCError({ code: "BAD_REQUEST", message: "商品已下架，暂时不能收藏" });
          }
          const mapped = mapPublicProduct(product, states);
          return toggleWangkaFavorite(conn, {
            userId,
            productKey: product.key,
            productName: mapped.title,
            productImage: mapped.image,
          });
        })
      ),
    remove: protectedProcedure
      .input(z.object({ productKey: z.string().min(1).max(80) }))
      .mutation(async ({ ctx, input }) =>
        withWangkaConn(async (conn) =>
          removeWangkaFavorite(conn, {
            userId: toInt(ctx.user?.id),
            productKey: input.productKey,
          })
        )
      ),
  }),

  storeSettings: publicProcedure.query(async () => {
    return withWangkaConn(async (conn) => {
      const [rows] = await conn.execute(`SELECT setting_key, setting_value FROM wangka_settings`);
      const map: Record<string, string> = {};
      for (const row of rows as any[]) map[String(row.setting_key)] = String(row.setting_value || "");
      return {
        paymentInstruction: map.payment_instruction || "",
        serviceContact: map.service_contact || "",
      };
    });
  }),

  orders: router({
    create: protectedProcedure
      .input(
        z.object({
          items: z
            .array(
              z.object({
                productKey: z.string().min(1).max(80),
                skuId: z.string().min(1).max(80),
                qty: z.number().int().min(1).max(99),
              })
            )
            .min(1)
            .max(20),
          receiverName: z.string().trim().min(1).max(60),
          receiverPhone: z.string().trim().min(5).max(30),
          receiverAddress: z.string().trim().min(5).max(500),
          addressId: z.number().int().positive().optional(),
          invoiceRequest: mibanInvoiceRequestSchema.optional(),
          buyerNote: z.string().trim().max(500).optional().default(""),
          paymentAssets: z
            .array(z.object({ assetCode: z.string().trim().min(1).max(16), amount: z.string().trim().min(1).max(80) }))
            .min(1)
            .max(36)
            .optional(),
          paymentQuoteToken: z.string().trim().min(1).max(16000).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        const usingWallet = input.paymentAssets !== undefined || input.paymentQuoteToken !== undefined;
        if (usingWallet) {
          await ensureWangkaWalletPaymentInfrastructure();
          await ensureWangkaWalletCryptoInfrastructure((input.paymentAssets || []).map((row) => row.assetCode));
        }
        const created = await withWangkaTx(async (conn) => {
          await ensureMember(conn, ctx.user);
          const [products, states] = await Promise.all([readCatalog(conn), readStockStates(conn)]);
          const lines: Array<{
            productKey: string;
            skuId: string;
            name: string;
            imageUrl: string;
            priceCny: number;
            qty: number;
            subtotalCny: number;
          }> = [];
          for (const item of input.items) {
            const product = findProduct(products, item.productKey);
            const sku = product ? findSku(product, item.skuId) : undefined;
            if (!product || !sku) throw new TRPCError({ code: "BAD_REQUEST", message: "商品或规格不存在" });
            if (product.status !== "on_sale" || sku.active === false) {
              throw new TRPCError({ code: "BAD_REQUEST", message: `${product.card.title} 暂不可购买` });
            }
            const state = states.get(`${product.key}:${sku.id}`);
            if (!state?.isActive) throw new TRPCError({ code: "BAD_REQUEST", message: `${product.card.title} 暂未上架` });
            if (state.stockQty < item.qty) {
              throw new TRPCError({ code: "BAD_REQUEST", message: `${product.card.title} 库存不足，仅剩 ${state.stockQty} 件` });
            }
            if (item.qty > (toInt(sku.maxPurchaseQty) || 1)) {
              throw new TRPCError({ code: "BAD_REQUEST", message: `${product.card.title} 每单最多购买 ${toInt(sku.maxPurchaseQty) || 1} 件` });
            }
            const priceCny = money(sku.priceCny);
            lines.push({
              productKey: product.key,
              skuId: sku.id,
              name: `${product.card.title} · ${sku.name}`,
              imageUrl: product.card.image || sku.image,
              priceCny,
              qty: item.qty,
              subtotalCny: money(priceCny * item.qty),
            });
          }
          const totalCny = money(lines.reduce((sum, line) => sum + line.subtotalCny, 0));
          const payment = prepareMibanWalletPayment({
            userId,
            totalCny,
            paymentAssets: input.paymentAssets,
            paymentQuoteToken: input.paymentQuoteToken,
          });
          const orderNo = genOrderNo();
          const invoice = input.invoiceRequest;
          const [result] = await conn.execute(
            `INSERT INTO wangka_orders
               (order_no, user_id, status, total_cny, receiver_name, receiver_phone, receiver_address,
                receiver_address_id, buyer_note, invoice_type, invoice_title, invoice_tax_no,
                stock_deducted, paid_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              orderNo,
              userId,
              payment ? "paid" : "pending_payment",
              totalCny,
              input.receiverName,
              input.receiverPhone,
              input.receiverAddress,
              input.addressId || null,
              input.buyerNote || null,
              invoice?.type || null,
              invoice?.title || null,
              invoice?.type === "company" ? invoice.taxNo : null,
              payment ? 1 : 0,
              payment ? new Date() : null,
            ]
          );
          const orderId = toInt((result as any).insertId);
          for (const line of lines) {
            await conn.execute(
              `INSERT INTO wangka_order_items
                 (order_id, product_key, sku_id, name, image_url, price_cny, qty, subtotal_cny)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [orderId, line.productKey, line.skuId, line.name, line.imageUrl, line.priceCny, line.qty, line.subtotalCny]
            );
          }
          if (payment) {
            // 余额支付在同一个订单事务内完成扣款与共享库存扣减，任何一步失败都整体回滚。
            await debitWangkaWalletPayment({ transaction: conn, userId, payment, orderId, orderNo });
            for (const line of lines) {
              await adjustStock(conn, {
                productKey: line.productKey,
                skuId: line.skuId,
                delta: -line.qty,
                eventType: "wangka_order",
                operatorUserId: userId,
                note: `旺咔订单 ${orderNo} 余额支付扣库存`,
                orderId,
              });
            }
          }
          return {
            id: orderId,
            orderNo,
            totalCny,
            paid: Boolean(payment),
            walletPayments: payment?.deductions || [],
          };
        });
        if (created.paid) {
          await syncWangkaLedgerOrders(userId).catch((error) => {
            console.error("[wangka-ledger] 商城订单自动记账失败:", error);
          });
        }
        return created;
      }),

    my: protectedProcedure.query(async ({ ctx }) => {
      const userId = actorId(ctx);
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(
          `SELECT * FROM wangka_orders WHERE user_id=? AND deleted_at IS NULL ORDER BY id DESC LIMIT 100`,
          [userId]
        );
        const orders = (rows as any[]).map(mapOrderRow);
        const items = await readOrderItems(conn, orders.map((order) => order.id));
        const withWallet = await attachWalletPayments(conn, orders);
        return withWallet.map((order) => ({ ...order, items: items.get(order.id) || [] }));
      });
    }),

    detail: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const userId = actorId(ctx);
      return withWangkaConn(async (conn) => {
        const [visibleRows] = await conn.execute(
          `SELECT id FROM wangka_orders WHERE id=? AND deleted_at IS NULL LIMIT 1`,
          [input.id]
        );
        if (!(visibleRows as any[])[0]) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        const detail = await readOrderDetail(conn, input.id);
        if (!detail) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        const isAdmin = isSystemSuperAdmin(ctx) || (await isWangkaAdmin(userId));
        if (detail.userId !== userId && !isAdmin) throw new TRPCError({ code: "FORBIDDEN", message: "无权查看该订单" });
        return detail;
      });
    }),

    cancel: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const userId = actorId(ctx);
      return withWangkaTx(async (conn) => {
        const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
        const order = (rows as any[])[0];
        if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        if (toInt(order.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权操作该订单" });
        const status = String(order.status);
        if (status === "pending_payment") {
          await cancelWangkaOrder({
            conn,
            order,
            actorUserId: userId,
            note: "用户取消未付款订单",
            offlineRefundConfirmed: true,
          });
          return { ok: true, refunded: false };
        }
        if (status === "paid" || status === "refund_requested") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "请在「我的订单」中申请取消，由商家审核处理" });
        }
        throw new TRPCError({ code: "BAD_REQUEST", message: "当前订单状态不能取消" });
      });
    }),

    requestRefund: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), reason: z.string().trim().min(2).max(300) }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        return withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (toInt(order.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权操作该订单" });
          const status = String(order.status);
          if (!["proof_submitted", "paid"].includes(status)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "只有待发货订单可以申请取消" });
          }
          await conn.execute(
            `UPDATE wangka_orders
             SET status='refund_requested', refund_reason=?, refund_requested_at=NOW(),
                 refund_previous_status=?, refund_handled_at=NULL, refund_handled_by=NULL, refund_admin_note=NULL
             WHERE id=?`,
            [input.reason, status, input.id]
          );
          return { ok: true, status: "refund_requested" };
        });
      }),

    submitProof: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          imageData: z.string().min(50),
          note: z.string().trim().max(500).optional().default(""),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        const conn = await getDbConnection();
        if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
        const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? LIMIT 1`, [input.id]);
        const order = (rows as any[])[0];
        if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        if (toInt(order.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权操作该订单" });
        if (!["pending_payment", "proof_submitted"].includes(String(order.status))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "当前订单状态不能上传付款凭证" });
        }
        const uploaded = await uploadPrivateWangkaPaymentProof({
          imageData: input.imageData,
          orderId: input.id,
          ownerUserId: userId,
        });
        await withWangkaTx(async (tx) => {
          await tx.execute(
            `UPDATE wangka_orders SET payment_proof_key=?, payment_note=?, status='proof_submitted' WHERE id=?`,
            [uploaded.objectKey, input.note || null, input.id]
          );
        });
        return { ok: true, status: "proof_submitted" };
    }),
  }),

  ledger: router({
    overview: protectedProcedure.query(async ({ ctx }) => {
      return getWangkaLedgerOverview(actorId(ctx));
    }),

    addRecord: protectedProcedure
      .input(
        z.object({
          direction: z.enum(["expense", "income"]),
          amount: z.number().min(0.01).max(99999999.99),
          petId: z.number().int().min(0).default(0),
          description: z.string().trim().max(500).optional().default(""),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "请选择正确的记账日期"),
          images: z.array(z.string().url().max(2048)).max(10).optional().default([]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return addWangkaLedgerRecord(actorId(ctx), input);
      }),

    updateRecord: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          direction: z.enum(["expense", "income"]),
          amount: z.number().min(0.01).max(99999999.99),
          petId: z.number().int().min(0).default(0),
          description: z.string().trim().max(500).optional().default(""),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "请选择正确的记账日期"),
          images: z.array(z.string().url().max(2048)).max(10).optional().default([]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return updateWangkaLedgerRecord(actorId(ctx), input);
      }),

    recordLogs: protectedProcedure
      .input(z.object({ recordId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        return getWangkaLedgerRecordLogs(actorId(ctx), input.recordId);
      }),

    deleteRecord: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        return deleteWangkaLedgerRecord(actorId(ctx), input.id);
      }),

    assignRecordPet: protectedProcedure
      .input(
        z.object({
          recordId: z.number().int().positive(),
          petId: z.number().int().min(0),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return assignWangkaLedgerRecordPet(actorId(ctx), input.recordId, input.petId);
      }),

    invite: protectedProcedure.mutation(async ({ ctx }) => {
      return createWangkaLedgerInvite(actorId(ctx));
    }),
  }),

  pets: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const userId = actorId(ctx);
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(
          `SELECT * FROM wangka_pets WHERE user_id=? ORDER BY id DESC`,
          [userId]
        );
        return (rows as any[]).map((row) => ({
          id: toInt(row.id),
          name: String(row.name),
          species: String(row.species || "cat"),
          breed: row.breed || "",
          gender: row.gender || "",
          birthday: dateOnly(row.birthday),
          birthplace: row.birthplace || "",
          weightKg: row.weight_kg == null ? null : Number(row.weight_kg),
          weightRange: row.weight_range || "",
          coatColor: row.coat_color || "",
          personality: row.personality || "",
          sterilized: toInt(row.sterilized) === 1,
          sterilizedDate: dateOnly(row.sterilized_date),
          hadOffspring: toInt(row.had_offspring) === 1,
          offspringDate: dateOnly(row.offspring_date),
          offspringYears: row.offspring_years || "",
          offspringCount: row.offspring_count == null ? "" : String(row.offspring_count),
          medicalHistory: row.medical_history || "",
          vaccineDate: dateOnly(row.vaccine_date),
          dewormDate: dateOnly(row.deworm_date),
          avatarUrl: row.avatar_url || "",
          coverUrl: row.cover_url || "",
          photos: parsePhotos(row.photos_json),
          notes: row.notes || "",
          createdAt: row.created_at,
        }));
      });
    }),

    preferences: router({
      get: protectedProcedure.query(async ({ ctx }) => {
        const userId = actorId(ctx);
        return withWangkaConn(async (conn) => {
          const [rows] = await conn.execute(
            `SELECT album_view, album_columns FROM wangka_user_preferences WHERE user_id=? LIMIT 1`,
            [userId]
          );
          const row = (rows as any[])[0];
          const saved = String(row?.album_view || "");
          const columns = toInt(row?.album_columns);
          return {
            albumView: saved === "album" || saved === "date" ? saved : null,
            albumColumns: [1, 2, 3, 4].includes(columns) ? columns : 3,
          };
        });
      }),

      setAlbumView: protectedProcedure
        .input(z.object({ view: z.enum(["date", "album"]) }))
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          return withWangkaConn(async (conn) => {
            await conn.execute(
              `INSERT INTO wangka_user_preferences (user_id, album_view) VALUES (?, ?)
               ON DUPLICATE KEY UPDATE album_view=?, updated_at=CURRENT_TIMESTAMP`,
              [userId, input.view, input.view]
            );
            return { albumView: input.view };
          });
        }),

      setAlbumColumns: protectedProcedure
        .input(z.object({ columns: z.number().int().min(1).max(4) }))
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          return withWangkaConn(async (conn) => {
            await conn.execute(
              `INSERT INTO wangka_user_preferences (user_id, album_view, album_columns) VALUES (?, 'album', ?)
               ON DUPLICATE KEY UPDATE album_columns=?, updated_at=CURRENT_TIMESTAMP`,
              [userId, input.columns, input.columns]
            );
            return { albumColumns: input.columns };
          });
        }),
    }),

    save: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive().optional(),
          name: z.string().trim().max(60).optional().default(""),
          species: z.enum(["cat", "dog", "other"]).default("cat"),
          breed: z.string().trim().max(80).optional().default(""),
          gender: z.enum(["", "male", "female", "unknown"]).default(""),
          birthday: z.string().trim().max(10).optional().default(""),
          birthplace: z.string().trim().max(120).optional().default(""),
          weightKg: z.number().min(0).max(200).nullable().optional(),
          weightRange: z.string().trim().max(30).optional().default(""),
          coatColor: z.string().trim().max(60).optional().default(""),
          personality: z.string().trim().max(500).optional().default(""),
          sterilized: z.boolean().default(false),
          sterilizedDate: z.string().trim().max(10).optional().default(""),
          hadOffspring: z.boolean().default(false),
          offspringDate: z.string().trim().max(10).optional().default(""),
          offspringYears: z.string().trim().max(60).optional().default(""),
          offspringCount: z.string().trim().max(3).regex(/^\d*$/, "请输入数字").optional().default(""),
          medicalHistory: z.string().trim().max(1000).optional().default(""),
          vaccineDate: z.string().trim().max(10).optional().default(""),
          dewormDate: z.string().trim().max(10).optional().default(""),
          avatarUrl: z.string().trim().max(1024).optional().default(""),
          coverUrl: z.string().trim().max(1024).optional().default(""),
          photos: z.array(z.string().trim().max(1024)).max(6).default([]),
          notes: z.string().trim().max(1000).optional().default(""),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        const displayName = input.name || "未命名";
        const dateOrNull = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
        const hadOffspring = input.gender === "female" && input.hadOffspring;
        const result = await withWangkaTx(async (conn) => {
          if (input.id) {
            const [rows] = await conn.execute(`SELECT user_id FROM wangka_pets WHERE id=? LIMIT 1`, [input.id]);
            const row = (rows as any[])[0];
            if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "档案不存在" });
            if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权修改该档案" });
            await conn.execute(
              `UPDATE wangka_pets SET name=?, species=?, breed=?, gender=?, birthday=?, weight_kg=?,
                 weight_range=?, coat_color=?, personality=?, birthplace=?, sterilized=?, sterilized_date=?, had_offspring=?, offspring_date=?, offspring_years=?, offspring_count=?,
                 medical_history=?, vaccine_date=?, deworm_date=?, avatar_url=?, cover_url=?, photos_json=?, notes=?
               WHERE id=?`,
              [
                displayName,
                input.species,
                input.breed || null,
                input.gender || null,
                dateOrNull(input.birthday),
                input.weightKg ?? null,
                input.weightRange || null,
                input.coatColor || null,
                input.personality || null,
                input.birthplace || null,
                input.sterilized ? 1 : 0,
                input.sterilized ? dateOrNull(input.sterilizedDate) : null,
                hadOffspring ? 1 : 0,
                hadOffspring ? dateOrNull(input.offspringDate) : null,
                hadOffspring ? input.offspringYears || null : null,
                hadOffspring && input.offspringCount ? Number(input.offspringCount) : null,
                input.medicalHistory || null,
                dateOrNull(input.vaccineDate),
                dateOrNull(input.dewormDate),
                input.avatarUrl || null,
                input.coverUrl || null,
                JSON.stringify(input.photos || []),
                input.notes || null,
                input.id,
              ]
            );
            return { id: input.id };
          }
          const [result] = await conn.execute(
            `INSERT INTO wangka_pets
               (user_id, name, species, breed, gender, birthday, birthplace, weight_kg, weight_range, coat_color, personality, sterilized, sterilized_date,
                had_offspring, offspring_date, offspring_years, offspring_count, medical_history, vaccine_date, deworm_date, avatar_url, cover_url, photos_json, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              displayName,
              input.species,
              input.breed || null,
              input.gender || null,
              dateOrNull(input.birthday),
              input.birthplace || null,
              input.weightKg ?? null,
              input.weightRange || null,
              input.coatColor || null,
              input.personality || null,
              input.sterilized ? 1 : 0,
              input.sterilized ? dateOrNull(input.sterilizedDate) : null,
              hadOffspring ? 1 : 0,
              hadOffspring ? dateOrNull(input.offspringDate) : null,
              hadOffspring ? input.offspringYears || null : null,
              hadOffspring && input.offspringCount ? Number(input.offspringCount) : null,
              input.medicalHistory || null,
              dateOrNull(input.vaccineDate),
              dateOrNull(input.dewormDate),
              input.avatarUrl || null,
              input.coverUrl || null,
              JSON.stringify(input.photos || []),
              input.notes || null,
            ]
          );
          return { id: toInt((result as any).insertId) };
        });
        await syncWangkaLedgerPets(userId).catch((error) => {
          console.error("[wangka-ledger] 同步狗狗分类失败:", error);
        });
        return result;
      }),

    remove: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const userId = actorId(ctx);
      const result = await withWangkaTx(async (conn) => {
        const [rows] = await conn.execute(`SELECT user_id, avatar_url, cover_url, photos_json FROM wangka_pets WHERE id=? LIMIT 1`, [input.id]);
        const row = (rows as any[])[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "档案不存在" });
        if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权删除该档案" });
        const photos = new Set<string>(parsePhotos(row.photos_json));
        if (row.avatar_url) photos.add(String(row.avatar_url));
        if (row.cover_url) photos.add(String(row.cover_url));
        const [momentRows] = await conn.execute(
          `SELECT id, pet_id, photos_json, video_url, video_duration_seconds, videos_json, pet_ids_json, photo_pet_tags_json
           FROM wangka_pet_moments WHERE user_id=?`,
          [userId]
        );
        for (const moment of momentRows as any[]) {
          const petIds = parsePetIds(moment.pet_ids_json, moment.pet_id);
          if (!petIds.includes(input.id)) continue;
          const remaining = petIds.filter((id) => id !== input.id);
          if (!remaining.length) {
            // 只属于这只宠物的记录随档案一起删除；共享记录只摘掉这只宠物。
            for (const photo of parsePhotos(moment.photos_json)) photos.add(photo);
            for (const video of parseMomentVideos(moment.videos_json, moment.video_url, moment.video_duration_seconds)) {
              photos.add(video.url);
            }
            await conn.execute(`DELETE FROM wangka_pet_moments WHERE id=?`, [toInt(moment.id)]);
            continue;
          }
          const tags = parsePhotoPetTags(moment.photo_pet_tags_json).map((tag) => {
            const scores = { ...tag.scores };
            delete scores[String(input.id)];
            return { ...tag, petIds: tag.petIds.filter((id) => id !== input.id), scores };
          });
          await conn.execute(
            `UPDATE wangka_pet_moments
             SET pet_id=?, pet_ids_json=?, photo_pet_tags_json=?, recognition_status='manual'
             WHERE id=?`,
            [remaining[0] ?? null, JSON.stringify(remaining), JSON.stringify(tags), toInt(moment.id)]
          );
        }
        await conn.execute(`DELETE FROM wangka_pets WHERE id=?`, [input.id]);
        return { photos: [...photos] };
      });
      await Promise.allSettled(result.photos.map((photo) => deleteImageFromCOS(photo)));
      await syncWangkaLedgerPets(userId).catch((error) => {
        console.error("[wangka-ledger] 归档狗狗分类失败:", error);
      });
      return { ok: true };
    }),

    setCover: protectedProcedure
      .input(z.object({
        id: z.number().int().positive(),
        avatarUrl: z.string().trim().min(1).max(1024),
      }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        return withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT user_id FROM wangka_pets WHERE id=? LIMIT 1`, [input.id]);
          const row = (rows as any[])[0];
          if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "档案不存在" });
          if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权修改该档案" });
          await conn.execute(`UPDATE wangka_pets SET avatar_url=? WHERE id=?`, [input.avatarUrl, input.id]);
          return { id: input.id, avatarUrl: input.avatarUrl };
        });
      }),

    moments: router({
      all: protectedProcedure.query(async ({ ctx }) => {
        const userId = actorId(ctx);
        const result = await withWangkaConn(async (conn) => {
          const [petRows] = await conn.execute(
            `SELECT id, name, avatar_url, species FROM wangka_pets WHERE user_id=? ORDER BY id ASC`,
            [userId]
          );
          const pets = new Map<number, any>(
            (petRows as any[]).map((pet) => [toInt(pet.id), pet])
          );
          const [rows] = await conn.execute(
            `SELECT id, pet_id, content, photos_json, video_url, video_duration_seconds, happened_at, location, created_at,
                    videos_json, pet_ids_json, photo_pet_tags_json, recognition_status, recognition_error
             FROM wangka_pet_moments
             WHERE user_id=? AND deleted_at IS NULL
             ORDER BY happened_at DESC, id DESC LIMIT 300`,
            [userId]
          );
          return (rows as any[]).map((row) => {
            const petIds = parsePetIds(row.pet_ids_json, row.pet_id);
            const firstPet = petIds.length ? pets.get(petIds[0]) : null;
            return {
              id: toInt(row.id),
              petId: petIds[0] || 0,
              petIds,
              petName: firstPet?.name || "",
              petAvatarUrl: firstPet?.avatar_url || "",
              petSpecies: firstPet?.species || "",
              content: row.content || "",
              photos: parsePhotos(row.photos_json),
              videoUrl: row.video_url || "",
              videoDurationSeconds: row.video_duration_seconds == null ? 0 : Number(row.video_duration_seconds),
              videos: parseMomentVideos(row.videos_json, row.video_url, row.video_duration_seconds),
              photoPetTags: parsePhotoPetTags(row.photo_pet_tags_json),
              happenedAt: dateOnly(row.happened_at),
              location: row.location || "",
              recognitionStatus: row.recognition_status || "done",
              recognitionError: row.recognition_error || "",
              createdAt: row.created_at,
            };
          });
        });
        return result;
      }),

      list: protectedProcedure
        .input(z.object({ petId: z.number().int().positive() }))
        .query(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          return withWangkaConn(async (conn) => {
            const [petRows] = await conn.execute(`SELECT user_id FROM wangka_pets WHERE id=? LIMIT 1`, [input.petId]);
            const pet = (petRows as any[])[0];
            if (!pet) throw new TRPCError({ code: "NOT_FOUND", message: "档案不存在" });
            if (toInt(pet.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权查看该档案" });
            const [rows] = await conn.execute(
              `SELECT * FROM wangka_pet_moments WHERE user_id=? AND deleted_at IS NULL ORDER BY happened_at DESC, id DESC LIMIT 200`,
              [userId]
            );
            return (rows as any[])
              .filter((row) => {
                const aggregateIds = parsePetIds(row.pet_ids_json, row.pet_id);
                if (aggregateIds.includes(input.petId)) return true;
                return parsePhotoPetTags(row.photo_pet_tags_json)
                  .some((tag) => tag.petIds.includes(input.petId));
              })
              .map((row) => ({
                id: toInt(row.id),
                petId: input.petId,
                petIds: parsePetIds(row.pet_ids_json, row.pet_id),
                content: row.content || "",
                photos: parsePhotos(row.photos_json),
                videoUrl: row.video_url || "",
                videoDurationSeconds: row.video_duration_seconds == null ? 0 : Number(row.video_duration_seconds),
                videos: parseMomentVideos(row.videos_json, row.video_url, row.video_duration_seconds),
                photoPetTags: parsePhotoPetTags(row.photo_pet_tags_json),
                happenedAt: dateOnly(row.happened_at),
                location: row.location || "",
                recognitionStatus: row.recognition_status || "done",
                recognitionError: row.recognition_error || "",
                createdAt: row.created_at,
              }));
          });
        }),

      add: protectedProcedure
        .input(
          z.object({
            petId: z.number().int().positive().optional(),
            petIds: z.array(z.number().int().positive()).max(8).optional().default([]),
            videoPetIds: z.array(z.number().int().positive()).max(8).optional(),
            photoPetIds: z.array(z.array(z.number().int().positive()).max(8)).max(9).optional(),
            content: z.string().trim().max(1000).optional().default(""),
            photos: z.array(z.string().trim().max(1024)).max(9).default([]),
            videoUrl: z.string().trim().max(1024).optional().default(""),
            videoDurationSeconds: z.number().int().min(0).max(300).optional().default(0),
            videos: z.array(z.object({
              url: z.string().trim().min(1).max(1024),
              durationSeconds: z.number().int().min(0).max(300).optional().default(0),
              startSeconds: z.number().int().min(0).max(86400).optional().default(0),
            })).max(1).optional().default([]),
            happenedAt: z.string().trim().max(10).optional().default(""),
            location: z.string().trim().max(120).optional().default(""),
          })
        )
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          const inputVideos = input.videos.length
            ? input.videos
            : input.videoUrl
              ? [{ url: input.videoUrl, durationSeconds: input.videoDurationSeconds || 0, startSeconds: 0 }]
              : [];
          if (!input.content && input.photos.length === 0 && inputVideos.length === 0) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "写点什么或放张照片、视频吧" });
          }
          for (const video of inputVideos) {
            if (!video.url.startsWith("https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/wangka-pet-moments/")) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "视频地址无效" });
            }
          }
          const dateOrNull = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
          const explicitVideoPetIds = input.videoPetIds !== undefined
            ? uniquePetIds(input.videoPetIds)
            : uniquePetIds(input.petIds || []);
          const requestedIds = uniquePetIds([
            ...(input.petIds || []),
            ...(input.petId ? [input.petId] : []),
            ...explicitVideoPetIds,
          ]);
          const result = await withWangkaTx(async (conn) => {
            const photos = input.photos || [];
            const photoPetIds = normalizePhotoPetIds(photos.length, input.photoPetIds, requestedIds);
            const taggedIds = uniquePetIds(photoPetIds.flat());
            if (photos.length && photoPetIds.some((ids) => ids.length === 0)) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "请给每张照片至少标记一只宠物" });
            }
            if (inputVideos.length && explicitVideoPetIds.length === 0) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "请给视频至少标记一只宠物" });
            }
            const allPetIds = uniquePetIds([...requestedIds, ...taggedIds]);
            if (allPetIds.length) {
              const [petRows] = await conn.execute(
                `SELECT id FROM wangka_pets WHERE user_id=? AND id IN (${allPetIds.map(() => "?").join(",")})`,
                [userId, ...allPetIds]
              );
              if ((petRows as any[]).length !== allPetIds.length) {
                throw new TRPCError({ code: "FORBIDDEN", message: "宠物档案不属于当前用户" });
              }
            }
            const manualTags = photos.length ? photoTagsFromIds(photoPetIds) : null;
            const aggregateIds = allPetIds;
            const recognitionStatus = photos.length ? "manual" : "done";
            const [result] = await conn.execute(
              `INSERT INTO wangka_pet_moments
               (pet_id, user_id, content, photos_json, video_url, video_duration_seconds, videos_json, happened_at, location, pet_ids_json, photo_pet_tags_json, recognition_status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                aggregateIds[0] ?? null,
                userId,
                input.content || null,
                JSON.stringify(photos),
                inputVideos[0]?.url || null,
                inputVideos[0] ? inputVideos[0].durationSeconds || null : null,
                inputVideos.length ? JSON.stringify(inputVideos) : null,
                dateOrNull(input.happenedAt),
                input.location || null,
                JSON.stringify(aggregateIds),
                manualTags ? JSON.stringify(manualTags) : null,
                recognitionStatus,
              ]
            );
            return { id: toInt((result as any).insertId), recognitionStatus };
          });
          return result;
        }),

      update: protectedProcedure
        .input(
          z.object({
            id: z.number().int().positive(),
            petIds: z.array(z.number().int().positive()).max(8).optional().default([]),
            videoPetIds: z.array(z.number().int().positive()).max(8).optional(),
            content: z.string().trim().max(1000).optional().default(""),
            photos: z.array(z.string().trim().max(1024)).max(9).default([]),
            photoPetIds: z.array(z.array(z.number().int().positive()).max(8)).max(9).optional(),
            videoUrl: z.string().trim().max(1024).optional().default(""),
            videoDurationSeconds: z.number().int().min(0).max(300).optional().default(0),
            videos: z.array(z.object({
              url: z.string().trim().min(1).max(1024),
              durationSeconds: z.number().int().min(0).max(300).optional().default(0),
              startSeconds: z.number().int().min(0).max(86400).optional().default(0),
            })).max(1).optional().default([]),
            happenedAt: z.string().trim().max(10).optional().default(""),
            location: z.string().trim().max(120).optional().default(""),
          })
        )
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          const inputVideos = input.videos.length
            ? input.videos
            : input.videoUrl
              ? [{ url: input.videoUrl, durationSeconds: input.videoDurationSeconds || 0, startSeconds: 0 }]
              : [];
          if (!input.content && input.photos.length === 0 && inputVideos.length === 0) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "写点什么或放张照片、视频吧" });
          }
          for (const video of inputVideos) {
            if (!video.url.startsWith("https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/wangka-pet-moments/")) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "视频地址无效" });
            }
          }
          const dateOrNull = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
          const explicitVideoPetIds = input.videoPetIds !== undefined
            ? uniquePetIds(input.videoPetIds)
            : uniquePetIds(input.petIds || []);
          const result = await withWangkaTx(async (conn) => {
            const [rows] = await conn.execute(
              `SELECT user_id, photos_json, video_url, video_duration_seconds, videos_json, pet_id, pet_ids_json, photo_pet_tags_json, recognition_status
               FROM wangka_pet_moments WHERE id=? AND deleted_at IS NULL LIMIT 1`,
              [input.id]
            );
            const row = (rows as any[])[0];
            if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "记录不存在" });
            if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权修改该记录" });

            const oldPhotos = parsePhotos(row.photos_json);
            const oldVideos = parseMomentVideos(row.videos_json, row.video_url, row.video_duration_seconds);
            const petIds = parsePetIds(row.pet_ids_json, row.pet_id);
            const photosChanged = oldPhotos.length !== input.photos.length
              || oldPhotos.some((photo, index) => photo !== input.photos[index]);
            const oldTags = parsePhotoPetTags(row.photo_pet_tags_json);
            const oldTagByPhoto = new Map(
              oldPhotos.map((url, index) => [url, oldTags[index]?.petIds?.length ? oldTags[index].petIds : petIds])
            );
            // 只改文字/日期/地点时保留原标签；照片有增删或换序时，未重新提交
            // 标签的旧照片按原图沿用，新照片继承当前记录已有的宠物标签。
            const photoPetIds = input.photoPetIds
              ? normalizePhotoPetIds(input.photos.length, input.photoPetIds)
              : input.photos.map((url, index) =>
                  uniquePetIds(
                    photosChanged
                      ? (oldTagByPhoto.get(url) || petIds)
                      : (oldTags[index]?.petIds?.length ? oldTags[index].petIds : petIds)
                  )
                );
            const photoPetTags = photoTagsFromIds(photoPetIds);
            const taggedIds = uniquePetIds(photoPetIds.flat());
            if (input.photos.length && photoPetIds.some((ids) => ids.length === 0)) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "请给每张照片至少标记一只宠物" });
            }
            if (inputVideos.length && explicitVideoPetIds.length === 0) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "请给视频至少标记一只宠物" });
            }
            // 照片标签和视频标签合并；纯视频记录不能因为“照片从有变无”就清空归属。
            const hasMedia = input.photos.length > 0 || inputVideos.length > 0;
            const nextPetIds = hasMedia
              ? uniquePetIds([...explicitVideoPetIds, ...taggedIds])
              : petIds;
            const recognitionStatus = input.photos.length ? "manual" : "done";

            if (nextPetIds.length) {
              const [petRows] = await conn.execute(
                `SELECT id FROM wangka_pets WHERE user_id=? AND id IN (${nextPetIds.map(() => "?").join(",")})`,
                [userId, ...nextPetIds]
              );
              if ((petRows as any[]).length !== nextPetIds.length) {
                throw new TRPCError({ code: "FORBIDDEN", message: "宠物档案不属于当前用户" });
              }
            }

            await conn.execute(
              `UPDATE wangka_pet_moments
               SET content=?, photos_json=?, video_url=?, video_duration_seconds=?, videos_json=?, happened_at=?, location=?,
                   pet_id=?, pet_ids_json=?, photo_pet_tags_json=?, recognition_status=?, recognition_error=NULL
               WHERE id=?`,
              [
                input.content || null,
                JSON.stringify(input.photos),
                inputVideos[0]?.url || null,
                inputVideos[0] ? inputVideos[0].durationSeconds || null : null,
                inputVideos.length ? JSON.stringify(inputVideos) : null,
                dateOrNull(input.happenedAt),
                input.location || null,
                nextPetIds[0] ?? null,
                JSON.stringify(nextPetIds),
                photoPetTags.length ? JSON.stringify(photoPetTags) : null,
                recognitionStatus,
                input.id,
              ]
            );

            return {
              removedPhotos: oldPhotos.filter((photo) => !input.photos.includes(photo)),
              removedVideos: oldVideos
                .map((video) => video.url)
                .filter((url) => !inputVideos.some((video) => video.url === url)),
            };
          });

          const removed = [
            ...result.removedPhotos,
            ...result.removedVideos,
          ];
          await Promise.allSettled(removed.map((photo) => deleteImageFromCOS(photo)));
          return { ok: true };
        }),

      setPets: protectedProcedure
        .input(
          z.object({
            id: z.number().int().positive(),
            petIds: z.array(z.number().int().positive()).max(8).default([]),
            photoPetIds: z.array(z.array(z.number().int().positive()).max(8)).max(9).optional(),
          })
        )
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          return withWangkaTx(async (conn) => {
            const [rows] = await conn.execute(
              `SELECT user_id, photos_json, video_url, video_duration_seconds, videos_json, pet_id, pet_ids_json, photo_pet_tags_json
               FROM wangka_pet_moments WHERE id=? AND deleted_at IS NULL LIMIT 1`,
              [input.id]
            );
            const moment = (rows as any[])[0];
            if (!moment) throw new TRPCError({ code: "NOT_FOUND", message: "记录不存在" });
            if (toInt(moment.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权修改该记录" });
            const photos = parsePhotos(moment.photos_json);
            const photoPetIds = normalizePhotoPetIds(
              photos.length,
              input.photoPetIds,
              uniquePetIds(input.petIds)
            );
            if (photos.length && photoPetIds.some((ids) => ids.length === 0)) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "请给每张照片至少标记一只宠物" });
            }
            const hasVideo = parseMomentVideos(
              moment.videos_json,
              moment.video_url,
              moment.video_duration_seconds
            ).length > 0;
            const existingPetIds = parsePetIds(moment.pet_ids_json, moment.pet_id);
            const oldPhotoTagIds = uniquePetIds(
              parsePhotoPetTags(moment.photo_pet_tags_json).flatMap((tag) => tag.petIds)
            );
            const videoOnlyIds = hasVideo
              ? existingPetIds.filter((id) => !oldPhotoTagIds.includes(id))
              : [];
            const petIds = uniquePetIds([...photoPetIds.flat(), ...videoOnlyIds]);
            if (petIds.length) {
              const [petRows] = await conn.execute(
                `SELECT id FROM wangka_pets WHERE user_id=? AND id IN (${petIds.map(() => "?").join(",")})`,
                [userId, ...petIds]
              );
              if ((petRows as any[]).length !== petIds.length) {
                throw new TRPCError({ code: "FORBIDDEN", message: "宠物档案不属于当前用户" });
              }
            }
            const tags = photoTagsFromIds(photoPetIds);
            await conn.execute(
              `UPDATE wangka_pet_moments
               SET pet_id=?, pet_ids_json=?, photo_pet_tags_json=?, recognition_status=?, recognition_error=NULL
               WHERE id=?`,
              [
                petIds[0] ?? null,
                JSON.stringify(petIds),
                tags.length ? JSON.stringify(tags) : null,
                photos.length ? "manual" : "done",
                input.id,
              ]
            );
            return { ok: true, petIds, photoPetIds };
          });
        }),

      deleted: protectedProcedure.query(async ({ ctx }) => {
        const userId = actorId(ctx);
        const result = await withWangkaConn(async (conn) => {
          // 到期记录在用户打开“最近删除”时清理，连同 COS 原图一起删除。
          const [expiredRows] = await conn.execute(
            `SELECT id, photos_json, video_url, video_duration_seconds, videos_json
             FROM wangka_pet_moments
             WHERE user_id=? AND deleted_at IS NOT NULL
               AND deleted_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
            [userId]
          );
          const expiredMedia = (expiredRows as any[]).flatMap((row) => [
            ...parsePhotos(row.photos_json),
            ...parseMomentVideos(row.videos_json, row.video_url, row.video_duration_seconds).map((video) => video.url),
          ]);
          if ((expiredRows as any[]).length) {
            await conn.execute(
              `DELETE FROM wangka_pet_moments
               WHERE user_id=? AND deleted_at IS NOT NULL
                 AND deleted_at < DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
              [userId]
            );
          }

          const [petRows] = await conn.execute(
            `SELECT id, name, avatar_url, species FROM wangka_pets WHERE user_id=? ORDER BY id ASC`,
            [userId]
          );
          const pets = new Map<number, any>(
            (petRows as any[]).map((pet) => [toInt(pet.id), pet])
          );
          const [rows] = await conn.execute(
            `SELECT id, pet_id, content, photos_json, video_url, video_duration_seconds,
                    videos_json, happened_at, location, pet_ids_json, photo_pet_tags_json,
                    recognition_status, recognition_error, created_at, deleted_at
             FROM wangka_pet_moments
             WHERE user_id=? AND deleted_at IS NOT NULL
               AND deleted_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
             ORDER BY deleted_at DESC, id DESC LIMIT 50`,
            [userId]
          );
          const moments = (rows as any[]).map((row) => {
            const petIds = parsePetIds(row.pet_ids_json, row.pet_id);
            const firstPet = petIds.length ? pets.get(petIds[0]) : null;
            return {
              id: toInt(row.id),
              petId: petIds[0] || 0,
              petIds,
              petName: firstPet?.name || "",
              petAvatarUrl: firstPet?.avatar_url || "",
              petSpecies: firstPet?.species || "",
              content: row.content || "",
              photos: parsePhotos(row.photos_json),
              videoUrl: row.video_url || "",
              videoDurationSeconds: row.video_duration_seconds == null ? 0 : Number(row.video_duration_seconds),
              videos: parseMomentVideos(row.videos_json, row.video_url, row.video_duration_seconds),
              photoPetTags: parsePhotoPetTags(row.photo_pet_tags_json),
              happenedAt: dateOnly(row.happened_at),
              location: row.location || "",
              recognitionStatus: row.recognition_status || "done",
              recognitionError: row.recognition_error || "",
              createdAt: row.created_at,
              deletedAt: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
            };
          });
          return { moments, expiredMedia };
        });
        await Promise.allSettled(result.expiredMedia.map((url) => deleteImageFromCOS(url)));
        return result.moments;
      }),

      restore: protectedProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          return withWangkaTx(async (conn) => {
            const [rows] = await conn.execute(
              `SELECT user_id, deleted_at FROM wangka_pet_moments WHERE id=? LIMIT 1`,
              [input.id]
            );
            const row = (rows as any[])[0];
            if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "记录不存在" });
            if (toInt(row.user_id) !== userId) {
              throw new TRPCError({ code: "FORBIDDEN", message: "无权恢复该记录" });
            }
            if (!row.deleted_at) return { ok: true };
            const deletedAt = new Date(row.deleted_at).getTime();
            if (!Number.isFinite(deletedAt) || Date.now() - deletedAt > 24 * 60 * 60 * 1000) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "已超过 24 小时，无法恢复" });
            }
            await conn.execute(
              `UPDATE wangka_pet_moments SET deleted_at=NULL WHERE id=?`,
              [input.id]
            );
            return { ok: true };
          });
        }),

      remove: protectedProcedure
        .input(z.object({ id: z.number().int().positive() }))
        .mutation(async ({ ctx, input }) => {
          const userId = actorId(ctx);
          return withWangkaTx(async (conn) => {
            const [rows] = await conn.execute(
              `SELECT user_id
               FROM wangka_pet_moments WHERE id=? LIMIT 1`,
              [input.id]
            );
            const row = (rows as any[])[0];
            if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "记录不存在" });
            if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权删除该记录" });
            // 先软删除，保留 24 小时供用户撤销/恢复；COS 原图到期后再清理。
            await conn.execute(
              `UPDATE wangka_pet_moments SET deleted_at=NOW() WHERE id=? AND deleted_at IS NULL`,
              [input.id]
            );
            return { ok: true };
          });
        }),
    }),

    uploadPhoto: protectedProcedure
      .input(z.object({ imageData: z.string().min(50), purpose: z.enum(["profile", "moment"]).optional() }))
      .mutation(async ({ input }) => {
        const folder = input.purpose === "moment" ? "wangka-pet-moments" : "wangka-pets";
        const url = await uploadImageToCOS(input.imageData, folder);
        return { url };
      }),
  }),

  homeAlbum: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const userId = actorId(ctx);
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(
          `SELECT id, photo_url, sort_order FROM wangka_home_album WHERE user_id=? ORDER BY sort_order ASC, id ASC`,
          [userId]
        );
        const photos = (rows as any[]).map((row) => ({
          id: toInt(row.id),
          photoUrl: String(row.photo_url || ""),
          sortOrder: toInt(row.sort_order),
        }));
        const [settingRows] = await conn.execute(
          `SELECT slideshow_enabled, selected_photo_id FROM wangka_home_album_settings WHERE user_id=? LIMIT 1`,
          [userId]
        );
        const setting = (settingRows as any[])[0];
        return {
          photos,
          slideshowEnabled: setting ? toInt(setting.slideshow_enabled) === 1 : true,
          selectedPhotoId: setting?.selected_photo_id == null ? null : toInt(setting.selected_photo_id),
        };
      });
    }),

    setSlideshow: protectedProcedure
      .input(z.object({ enabled: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        await withWangkaConn(async (conn) => {
          await conn.execute(
            `INSERT INTO wangka_home_album_settings (user_id, slideshow_enabled) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE slideshow_enabled=VALUES(slideshow_enabled)`,
            [userId, input.enabled ? 1 : 0]
          );
        });
        return { ok: true, slideshowEnabled: input.enabled };
      }),

    selectPhoto: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        await withWangkaConn(async (conn) => {
          const [rows] = await conn.execute(
            `SELECT user_id FROM wangka_home_album WHERE id=? LIMIT 1`,
            [input.id]
          );
          const row = (rows as any[])[0];
          if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "照片不存在" });
          if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权设置这张照片" });
          await conn.execute(
            `INSERT INTO wangka_home_album_settings (user_id, slideshow_enabled, selected_photo_id) VALUES (?, 0, ?)
             ON DUPLICATE KEY UPDATE slideshow_enabled=0, selected_photo_id=VALUES(selected_photo_id)`,
            [userId, input.id]
          );
        });
        return { ok: true };
      }),

    add: protectedProcedure
      .input(z.object({ imageData: z.string().min(50) }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        const current = await withWangkaConn(async (conn) => {
          const [rows] = await conn.execute(`SELECT COUNT(*) AS total FROM wangka_home_album WHERE user_id=?`, [userId]);
          return toInt((rows as any[])[0]?.total);
        });
        if (current >= 6) throw new TRPCError({ code: "BAD_REQUEST", message: "首页相册最多保存 6 张照片" });

        const photoUrl = await uploadImageToCOS(input.imageData, "wangka-home-album");
        return withWangkaTx(async (conn) => {
          const [countRows] = await conn.execute(`SELECT COUNT(*) AS total FROM wangka_home_album WHERE user_id=?`, [userId]);
          if (toInt((countRows as any[])[0]?.total) >= 6) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "首页相册最多保存 6 张照片" });
          }
          const [orderRows] = await conn.execute(
            `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM wangka_home_album WHERE user_id=?`,
            [userId]
          );
          const sortOrder = toInt((orderRows as any[])[0]?.next_order);
          const [result] = await conn.execute(
            `INSERT INTO wangka_home_album (user_id, photo_url, sort_order) VALUES (?, ?, ?)`,
            [userId, photoUrl, sortOrder]
          );
          return { id: toInt((result as any).insertId), photoUrl, sortOrder };
        });
      }),

    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        const photoUrl = await withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(
            `SELECT user_id, photo_url FROM wangka_home_album WHERE id=? LIMIT 1`,
            [input.id]
          );
          const row = (rows as any[])[0];
          if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "照片不存在" });
          if (toInt(row.user_id) !== userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权删除这张照片" });
          await conn.execute(`DELETE FROM wangka_home_album WHERE id=?`, [input.id]);
          await conn.execute(
            `UPDATE wangka_home_album_settings SET selected_photo_id=NULL WHERE user_id=? AND selected_photo_id=?`,
            [userId, input.id]
          );
          return String(row.photo_url || "");
        });
        if (photoUrl) {
          void deleteImageFromCOS(photoUrl).catch((error) => {
            console.warn("[wangka] 首页相册 COS 清理失败，已保留数据库删除结果:", error);
          });
        }
        return { ok: true };
      }),

    reorder: protectedProcedure
      .input(z.object({ ids: z.array(z.number().int().positive()).min(1).max(6) }))
      .mutation(async ({ ctx, input }) => {
        const userId = actorId(ctx);
        return withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT id FROM wangka_home_album WHERE user_id=?`, [userId]);
          const existing = (rows as any[]).map((row) => toInt(row.id));
          const uniqueIds = Array.from(new Set(input.ids));
          if (
            uniqueIds.length !== input.ids.length ||
            existing.length !== input.ids.length ||
            existing.some((id) => !input.ids.includes(id))
          ) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "相册顺序已变化，请刷新后重试" });
          }
          for (let index = 0; index < input.ids.length; index += 1) {
            await conn.execute(
              `UPDATE wangka_home_album SET sort_order=? WHERE id=? AND user_id=?`,
              [index, input.ids[index], userId]
            );
          }
          return { ok: true };
        });
      }),
  }),

  scan: router({
    resolve: wangkaAdminProcedure
      .input(z.object({ code: z.string().trim().min(1).max(200) }))
      .query(async ({ input }) => {
        return withWangkaConn(async (conn) => {
          const resolved = await resolveScanCode(conn, input.code);
          const [stockRows] = await conn.execute(
            `SELECT stock_qty, is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1`,
            [resolved.product.key, resolved.sku.id]
          );
          const state = (stockRows as any[])[0];
          return {
            code: resolved.code,
            productKey: resolved.product.key,
            skuId: resolved.sku.id,
            title: resolved.product.card.title,
            skuName: resolved.sku.name,
            image: resolved.sku.image || resolved.product.card.image,
            stockQty: toInt(state?.stock_qty),
            isActive: toInt(state?.is_active) === 1,
          };
        });
      }),
  }),

  admin: router({
    summary: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => {
        const [orderRows] = await conn.execute(
          `SELECT status, COUNT(*) AS total FROM wangka_orders WHERE deleted_at IS NULL GROUP BY status`
        );
        const counts: Record<string, number> = {};
        for (const row of orderRows as any[]) counts[String(row.status)] = toInt(row.total);
        const members = await listMergedWangkaMembers(conn);
        const [petRows] = await conn.execute(`SELECT COUNT(*) AS total FROM wangka_pets`);
        const [products, states] = await Promise.all([readCatalog(conn), readStockStates(conn)]);
        const stock = products.reduce(
          (sum, product) =>
            sum + product.skus.reduce((sub, sku) => sub + (states.get(`${product.key}:${sku.id}`)?.stockQty || 0), 0),
          0
        );
        return {
          pendingPayment: counts.pending_payment || 0,
          proofSubmitted: counts.proof_submitted || 0,
          paid: counts.paid || 0,
          refundRequested: counts.refund_requested || 0,
          shipped: counts.shipped || 0,
          completed: counts.completed || 0,
          cancelled: counts.cancelled || 0,
          revoked: counts.revoked || 0,
          members: members.length,
          pets: toInt((petRows as any[])[0]?.total),
          stock,
        };
      });
    }),

    products: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => listWangkaAdminProducts(conn));
    }),

    saveProduct: wangkaAdminProcedure
      .input(
        z.object({
          productKey: z.string().regex(/^[a-z0-9-]{3,80}$/).optional(),
          version: z.number().int().min(1).max(2147483646).optional(),
          title: z.string().trim().min(1).max(120),
          subtitle: z.string().trim().max(300).optional().default(""),
          category: z.string().trim().max(80).optional().default("宠物用品"),
          badge: z.string().trim().max(60).optional().default(""),
          highlights: z.array(z.string().trim().max(40)).max(8).optional().default([]),
          imageUrl: z.string().trim().min(1).max(1024),
          detailImages: z.array(z.string().trim().max(1024)).max(12).optional().default([]),
          description: z.string().trim().max(2000).optional().default(""),
          shippingMode: z.enum(["inherit", "free", "collect"]).optional().default("free"),
          skus: z
            .array(
              z.object({
                skuId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/).optional(),
                name: z.string().trim().min(1).max(100),
                spec: z.string().trim().max(200).optional().default(""),
                priceCny: z.number().positive().max(10_000_000),
                stockQty: z.number().int().min(0).max(1_000_000).optional(),
                preserveStock: z.boolean().optional(),
                maxPurchaseQty: z.number().int().min(1).max(20).optional().default(10),
                unitLabel: z.string().trim().max(16).optional().default("件"),
                netContentText: z.string().trim().max(200).optional().default(""),
                imageUrl: z.string().trim().max(1024).optional().default(""),
                isActive: z.boolean().optional().default(true),
              })
            )
            .min(1)
            .max(20),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!input.productKey && !isSystemSuperAdmin(ctx)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "需要更高权限" });
        }
        const actor = {
          id: actorId(ctx),
          isSuperAdmin: isSystemSuperAdmin(ctx),
          canManageWangka: true,
        };
        return withWangkaTx(async (conn) => {
          if (input.productKey) {
            if (!input.version) throw new TRPCError({ code: "BAD_REQUEST", message: "编辑商品需要版本号" });
            return updateWangkaProduct(conn, actor, {
              ...input,
              productKey: input.productKey,
              version: input.version,
            });
          }
          return createWangkaProduct(conn, actor, input);
        });
      }),

    reviewProduct: wangkaAdminProcedure
      .input(z.object({ productKey: z.string().min(1).max(80), approve: z.boolean(), note: z.string().trim().max(300).optional().default("") }))
      .mutation(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可审核商品" });
        return withWangkaTx(async (conn) =>
          reviewWangkaProduct(
            conn,
            { id: actorId(ctx), isSuperAdmin: true, canManageWangka: true },
            input
          )
        );
      }),

    uploadProductImage: wangkaAdminProcedure
      .input(z.object({ imageData: z.string().min(20).max(15_000_000) }))
      .mutation(async ({ input }) => {
        const url = await uploadImageToCOS(input.imageData, "wangka-products");
        return { url };
      }),

    agentStores: wangkaAdminProcedure.query(async ({ ctx }) => {
      if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理" });
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(
          `SELECT id, store_key, name AS store_name FROM commerce_stores
           WHERE store_key <> 'wangka'
           ORDER BY id`
        );
        return (rows as any[]).map((row) => ({ id: toInt(row.id), storeKey: String(row.store_key), storeName: String(row.store_name) }));
      });
    }),

    agentProducts: wangkaAdminProcedure
      .input(z.object({ storeId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理" });
        return withWangkaConn(async (conn) => listAgentProducts(conn, input.storeId));
      }),

    setAgentListing: wangkaAdminProcedure
      .input(z.object({ storeId: z.number().int().positive(), productKey: z.string().min(1).max(80), active: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理" });
        return withWangkaTx(async (conn) =>
          setAgentListing(conn, { id: actorId(ctx), isSuperAdmin: true, canManageWangka: true }, input)
        );
      }),

    agentCommission: wangkaAdminProcedure
      .input(z.object({ storeId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理分佣" });
        return listCommerceAgentCommissionSettings(input.storeId);
      }),

    setAgentCommissionDefault: wangkaAdminProcedure
      .input(z.object({
        storeId: z.number().int().positive(),
        commissionRateBps: z.number().int().min(0).max(10_000),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理分佣" });
        return setCommerceAgentCommissionDefaultRateBps({
          agentStoreId: input.storeId,
          commissionRateBps: input.commissionRateBps,
          actorUserId: actorId(ctx),
        });
      }),

    setAgentProductCommission: wangkaAdminProcedure
      .input(z.object({
        storeId: z.number().int().positive(),
        productKey: z.string().trim().min(1).max(80),
        mode: z.enum(["global", "manual"]),
        commissionRateBps: z.number().int().min(0).max(10_000).optional(),
      }).refine((value) => value.mode === "global" || typeof value.commissionRateBps === "number", {
        message: "请填写单独分佣比例",
        path: ["commissionRateBps"],
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理分佣" });
        return setCommerceAgentProductCommission({
          agentStoreId: input.storeId,
          productKey: input.productKey,
          commissionRateBps: input.mode === "global" ? null : input.commissionRateBps!,
          actorUserId: actorId(ctx),
        });
      }),

    batchSetAgentCommission: wangkaAdminProcedure
      .input(z.object({
        storeId: z.number().int().positive(),
        commissionRateBps: z.number().int().min(0).max(10_000),
        resetManual: z.boolean(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) throw new TRPCError({ code: "FORBIDDEN", message: "仅米伴总店超级管理员可管理代理分佣" });
        return batchSetCommerceAgentCommissions({
          agentStoreId: input.storeId,
          commissionRateBps: input.commissionRateBps,
          resetManual: input.resetManual,
          actorUserId: actorId(ctx),
        });
      }),

    setStock: wangkaAdminProcedure
      .input(
        z.object({
          productKey: z.string().min(1).max(80),
          skuId: z.string().min(1).max(80),
          stockQty: z.number().int().min(0).max(1_000_000),
          expectedStock: z.number().int().min(0).max(1_000_000).optional(),
          note: z.string().trim().max(200).optional().default(""),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(
            `SELECT stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? FOR UPDATE`,
            [input.productKey, input.skuId]
          );
          const existing = (rows as any[])[0];
          if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "库存记录不存在" });
          const before = toInt(existing.stock_qty);
          if (input.expectedStock !== undefined && before !== input.expectedStock) {
            throw new TRPCError({ code: "CONFLICT", message: `库存已被扫码更新为 ${before} 件，请刷新后重试` });
          }
          const delta = input.stockQty - before;
          if (delta === 0) return { before, after: before };
          await conn.execute(
            `UPDATE miban_limited_sku_state SET stock_qty=?, updated_by=? WHERE product_key=? AND sku_id=?`,
            [input.stockQty, actorId(ctx), input.productKey, input.skuId]
          );
          await conn.execute(
            `INSERT INTO miban_limited_stock_movements
               (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note)
             VALUES (?, ?, 'wangka_set', ?, ?, ?, NULL, ?, ?)`,
            [input.productKey, input.skuId, delta, before, input.stockQty, actorId(ctx), input.note || "旺咔后台直接设置库存"]
          );
          return { before, after: input.stockQty };
        });
      }),

    toggleActive: wangkaAdminProcedure
      .input(z.object({ productKey: z.string().min(1).max(80), skuId: z.string().min(1).max(80), isActive: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        return withWangkaTx(async (conn) => {
          const [result] = await conn.execute(
            `UPDATE miban_limited_sku_state SET is_active=?, updated_by=? WHERE product_key=? AND sku_id=?`,
            [input.isActive ? 1 : 0, actorId(ctx), input.productKey, input.skuId]
          );
          if (!(result as any).affectedRows) throw new TRPCError({ code: "NOT_FOUND", message: "库存记录不存在" });
          return { ok: true };
        });
      }),

    orders: wangkaAdminProcedure
      .input(z.object({ status: z.string().trim().max(24).optional().default("all") }))
      .query(async ({ input }) => {
        return withWangkaConn(async (conn) => {
          const hasStatus = Boolean(input.status && input.status !== "all");
          const where = hasStatus
            ? `WHERE o.deleted_at IS NULL AND o.status=?`
            : `WHERE o.deleted_at IS NULL`;
          const params = hasStatus ? [input.status] : [];
          const [rows] = await conn.execute(
            `SELECT o.*, u.name AS user_name, u.phone AS user_phone
             FROM wangka_orders o LEFT JOIN users u ON u.id=o.user_id
             ${where} ORDER BY o.id DESC LIMIT 200`,
            params
          );
          const orders = (rows as any[]).map((row) => ({
            ...mapOrderRow(row),
            userId: toInt(row.user_id),
            userName: row.user_name || "",
            userPhone: row.user_phone || "",
          }));
          const items = await readOrderItems(conn, orders.map((order) => order.id));
          const withWallet = await attachWalletPayments(conn, orders);
          return withWallet.map((order) => ({ ...order, items: items.get(order.id) || [] }));
        });
      }),

    channelOrders: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => {
        try {
          const [rows] = await conn.execute(
            `SELECT o.*, s.store_key, s.name AS store_name, u.name AS user_name, u.phone AS user_phone
             FROM commerce_orders o
             JOIN commerce_stores s ON s.id=o.store_id
             LEFT JOIN users u ON u.id=o.user_id
             WHERE s.store_key='wangka' AND o.source='miban'
             ORDER BY o.created_at DESC LIMIT 100`
          );
          return (rows as any[]).map((row) => {
            let items: any[] = [];
            try {
              const parsed = typeof row.items_json === "string" ? JSON.parse(row.items_json) : row.items_json;
              items = Array.isArray(parsed) ? parsed : [];
            } catch {
              items = [];
            }
            return {
              id: toInt(row.id),
              globalOrderNo: String(row.global_order_no || ""),
              sourceOrderId: toInt(row.source_order_id),
              legacyOrderNo: String(row.legacy_order_no || ""),
              status: String(row.status || ""),
              sourceStatus: String(row.source_status || ""),
              statusLabel: MIBAN_ORDER_STATUS_LABEL[String(row.source_status || "")] || String(row.status || ""),
              totalCny: money(row.total_cny),
              itemCount: toInt(row.item_count),
              receiverName: String(row.receiver_name || ""),
              receiverPhone: String(row.receiver_phone || ""),
              receiverAddress: String(row.receiver_address || ""),
              buyerNote: String(row.buyer_note || ""),
              trackingNo: String(row.tracking_no || ""),
              createdAt: row.created_at,
              items: items.map((item: any) => ({
                id: String(item.id || ""),
                productKey: String(item.productKey || ""),
                skuId: String(item.skuId || ""),
                name: String(item.name || "商品"),
                imageUrl: String(item.imageUrl || ""),
                priceCny: money(item.priceCny),
                qty: toInt(item.qty),
                subtotalCny: money(item.subtotalCny),
              })),
              legacyUrl: commerceLegacyUrl("miban", toInt(row.source_order_id)),
            };
          });
        } catch {
          // 统一订单表尚未初始化时不阻塞旺咔自己的订单页。
          return [];
        }
      });
    }),

    mibanOrders: wangkaAdminProcedure
      .input(
        z.object({
          status: z.string().trim().max(24).optional().default("all"),
          page: z.number().int().min(1).max(1000).optional().default(1),
          pageSize: z.number().int().min(5).max(50).optional().default(20),
        })
      )
      .query(async ({ input }) => {
        return withWangkaConn(async (conn) => {
          const scopeWhere = `(EXISTS (SELECT 1 FROM miban_supplier_order_scope sc WHERE sc.order_id=o.id AND sc.series_key='wangka') OR JSON_SEARCH(o.ingredients, 'one', 'wangka-%') IS NOT NULL)`;
          const status = input.status && input.status !== "all" ? input.status : "";
          const where = status ? `${scopeWhere} AND o.status=?` : scopeWhere;
          const params = status ? [status] : [];

          const [statusRows] = await conn.execute(
            `SELECT o.status, COUNT(*) AS count FROM miban_orders o WHERE ${scopeWhere} GROUP BY o.status`
          );
          const statusCounts: Record<string, number> = {
            all: 0,
            pending: 0,
            confirmed: 0,
            packing: 0,
            shipped: 0,
            delivered: 0,
            cancelled: 0,
          };
          for (const row of statusRows as any[]) {
            const key = String(row.status || "");
            const count = toInt(row.count);
            statusCounts[key] = count;
            statusCounts.all += count;
          }

          const [countRows] = await conn.execute(
            `SELECT COUNT(*) AS total FROM miban_orders o WHERE ${where}`,
            params
          );
          const total = toInt((countRows as any[])[0]?.total);
          const pageSize = input.pageSize;
          const maxPage = Math.max(1, Math.ceil(total / pageSize));
          const page = Math.min(input.page, maxPage);
          const offset = (page - 1) * pageSize;

          const [rows] = await conn.execute(
            `SELECT o.id, o.userId, o.orderNo, o.status, o.totalPrice, o.totalWeightJin, o.ingredients,
                    o.receiverName, o.receiverPhone, o.receiverAddress, o.trackingNo, o.trackingCompany,
                    o.userNote, o.adminNote, o.productImg, o.walletDeductCny, o.walletDeductUsdt,
                    o.usdtCnyRateAtOrder,
                    DATE_FORMAT(o.createdAt,'%Y-%m-%d %H:%i:%s') AS created_at,
                    DATE_FORMAT(o.shippedAt,'%Y-%m-%d %H:%i:%s') AS shipped_at,
                    u.name AS user_name, u.phone AS user_phone
             FROM miban_orders o LEFT JOIN users u ON u.id=o.userId
             WHERE ${where}
             ORDER BY o.id DESC
             LIMIT ${pageSize} OFFSET ${offset}`,
            params
          );

          const orders = (rows as any[]).map((row) => {
            let parsed: any[] = [];
            try {
              const raw = typeof row.ingredients === "string" ? JSON.parse(row.ingredients) : row.ingredients;
              if (Array.isArray(raw)) parsed = raw;
            } catch {
              parsed = [];
            }
            const wangkaItems = parsed.filter((item) =>
              String(item?.productKey || "").toLowerCase().startsWith("wangka-")
            );
            const visibleItems = wangkaItems.length ? wangkaItems : parsed;
            const items = visibleItems.map((item: any) => {
              const qty = toInt(item?.quantity ?? item?.quantityPerOrder ?? 1);
              return {
                productKey: String(item?.productKey || ""),
                skuId: String(item?.skuId || ""),
                name: String(item?.name || item?.recipeName || "商品"),
                skuName: String(item?.skuName || ""),
                quantity: qty,
                unitPriceCny: money(item?.unitPriceCny),
                lineTotalCny: money(item?.lineTotalCny ?? item?.unitPriceCny),
              };
            });
            const statusKey = String(row.status || "");
            return {
              id: toInt(row.id),
              orderNo: String(row.orderNo || ""),
              status: statusKey,
              statusLabel: MIBAN_ORDER_STATUS_LABEL[statusKey] || statusKey,
              totalPrice: money(row.totalPrice),
              totalWeightJin: row.totalWeightJin == null ? null : Number(row.totalWeightJin),
              items,
              itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
              receiverName: String(row.receiverName || ""),
              receiverPhone: String(row.receiverPhone || ""),
              receiverAddress: String(row.receiverAddress || ""),
              trackingNo: String(row.trackingNo || ""),
              trackingCompany: String(row.trackingCompany || ""),
              userNote: String(row.userNote || ""),
              adminNote: String(row.adminNote || ""),
              productImg: row.productImg ? String(row.productImg) : null,
              walletDeductCny: money(row.walletDeductCny),
              walletDeductUsdt: Number(Number(row.walletDeductUsdt || 0).toFixed(4)),
              usdtCnyRateAtOrder: row.usdtCnyRateAtOrder == null ? null : Number(row.usdtCnyRateAtOrder),
              createdAt: String(row.created_at || ""),
              shippedAt: String(row.shipped_at || ""),
              userId: toInt(row.userId),
              userName: String(row.user_name || ""),
              userPhone: String(row.user_phone || ""),
              source: "miban" as const,
              storeName: "米伴精选",
              mibanUrl: `/p/proj_hzxm2t/admin?tab=orders&orderId=${toInt(row.id)}`,
            };
          });

          return { orders, total, page, pageSize, statusCounts };
        });
      }),

    orderDetail: wangkaAdminProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
      return withWangkaConn(async (conn) => {
        const detail = await readOrderDetail(conn, input.id);
        if (!detail) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        let proofUrl: string | null = null;
        if (detail.hasPaymentProof) {
          const [rows] = await conn.execute(`SELECT payment_proof_key FROM wangka_orders WHERE id=? LIMIT 1`, [input.id]);
          const key = (rows as any[])[0]?.payment_proof_key;
          if (key) {
            try {
              proofUrl = (await createWangkaPaymentProofViewUrl(String(key), 300)).url;
            } catch {
              proofUrl = null;
            }
          }
        }
        return { ...detail, proofUrl };
      });
    }),

    confirmPaid: wangkaAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const orderUserId = await withWangkaTx(async (conn) => {
        const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
        const order = (rows as any[])[0];
        if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        if (!["pending_payment", "proof_submitted"].includes(String(order.status))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "当前状态不能确认收款" });
        }
        const items = await readOrderItems(conn, [input.id]);
        for (const item of items.get(input.id) || []) {
          await adjustStock(conn, {
            productKey: item.productKey,
            skuId: item.skuId,
            delta: -toInt(item.qty),
            eventType: "wangka_order",
            operatorUserId: actorId(ctx),
            note: `旺咔订单 ${order.order_no} 确认收款扣库存`,
            orderId: input.id,
          });
        }
        await conn.execute(
          `UPDATE wangka_orders SET status='paid', paid_at=NOW(), stock_deducted=1 WHERE id=?`,
          [input.id]
        );
        return toInt(order.user_id);
      });
      await syncWangkaLedgerOrders(orderUserId).catch((error) => {
        console.error("[wangka-ledger] 确认收款后自动记账失败:", error);
      });
      return { ok: true };
    }),

    ship: wangkaAdminProcedure
      .input(z.object({
        id: z.number().int().positive(),
        trackingNo: z.string().trim().max(80).optional().default(""),
        trackingCompany: z.string().trim().max(40).optional().default(""),
      }))
      .mutation(async ({ input }) => {
        return withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT status FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (String(order.status) !== "paid") throw new TRPCError({ code: "BAD_REQUEST", message: "只有待发货订单可以发货" });
          await conn.execute(
            `UPDATE wangka_orders SET status='shipped', shipped_at=NOW(), tracking_no=?, tracking_company=? WHERE id=?`,
            [input.trackingNo || null, input.trackingCompany || null, input.id]
          );
          return { ok: true };
        });
      }),

    complete: wangkaAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
      const result = await withWangkaTx(async (conn) => {
        const [rows] = await conn.execute(`SELECT status FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
        const order = (rows as any[])[0];
        if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        if (String(order.status) !== "shipped") throw new TRPCError({ code: "BAD_REQUEST", message: "只有已发货订单可以完成" });
        await conn.execute(`UPDATE wangka_orders SET status='completed', completed_at=NOW() WHERE id=?`, [input.id]);
        return { ok: true };
      });
      await settleCommerceDistributionForSource("wangka", input.id);
      return result;
    }),

    resolveRefund: wangkaAdminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          approve: z.boolean(),
          note: z.string().trim().max(500).optional().default(""),
          offlineRefundConfirmed: z.boolean().optional().default(false),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const outcome = await withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (String(order.status) !== "refund_requested") {
            throw new TRPCError({ code: "BAD_REQUEST", message: "该订单没有待处理的退款申请" });
          }
          const actorUserId = actorId(ctx);
          if (!input.approve) {
            const restoreStatus = String(order.refund_previous_status || "paid");
            await conn.execute(
              `UPDATE wangka_orders
               SET status=?, refund_handled_at=NOW(), refund_handled_by=?, refund_admin_note=?
               WHERE id=?`,
              [restoreStatus, actorUserId, input.note || null, input.id]
            );
            return { ok: true, rejected: true, refunded: false, orderUserId: toInt(order.user_id) };
          }
          const result = await cancelWangkaOrder({
            conn,
            order,
            actorUserId,
            note: input.note || `旺咔订单 ${order.order_no} 取消申请通过，回补库存`,
            offlineRefundConfirmed: input.offlineRefundConfirmed,
          });
          return {
            ok: true,
            rejected: false,
            refunded: result.refunded,
            refundStatus: result.refundStatus,
            orderUserId: toInt(order.user_id),
          };
        });
        await syncWangkaLedgerOrders(outcome.orderUserId).catch((error) => {
          console.error("[wangka-ledger] 退款后撤销账本支出失败:", error);
        });
        return {
          ok: outcome.ok,
          rejected: outcome.rejected,
          refunded: outcome.refunded,
        };
      }),

    cancel: wangkaAdminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          note: z.string().trim().max(500).optional().default(""),
          offlineRefundConfirmed: z.boolean().optional().default(false),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const outcome = await withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (order.deleted_at) throw new TRPCError({ code: "BAD_REQUEST", message: "已删除订单不能取消" });
          return cancelWangkaOrder({
            conn,
            order,
            actorUserId: actorId(ctx),
            note: input.note,
            offlineRefundConfirmed: input.offlineRefundConfirmed,
          });
        });
        await syncWangkaLedgerOrders(outcome.orderUserId).catch((error) => {
          console.error("[wangka-ledger] 管理员取消订单后撤销账本支出失败:", error);
        });
        return { ok: true, ...outcome };
      }),

    markRefunded: wangkaAdminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          note: z.string().trim().max(500).optional().default(""),
          offlineRefundConfirmed: z.boolean().optional().default(false),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const outcome = await withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (order.deleted_at) throw new TRPCError({ code: "BAD_REQUEST", message: "已删除订单不能登记退款" });
          return markWangkaOrderRefunded({
            conn,
            order,
            actorUserId: actorId(ctx),
            note: input.note,
            offlineRefundConfirmed: input.offlineRefundConfirmed,
          });
        });
        await syncWangkaLedgerOrders(outcome.orderUserId).catch((error) => {
          console.error("[wangka-ledger] 登记退款后撤销账本支出失败:", error);
        });
        return outcome;
      }),

    revoke: wangkaAdminProcedure
      .input(z.object({ id: z.number().int().positive(), note: z.string().trim().max(500).optional().default("") }))
      .mutation(async ({ ctx, input }) => {
        const outcome = await withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (order.deleted_at) throw new TRPCError({ code: "BAD_REQUEST", message: "已删除订单不能撤销" });
          if (String(order.status) !== "cancelled") {
            throw new TRPCError({ code: "BAD_REQUEST", message: "只有已取消订单可以撤销" });
          }
          const payments = (await readWangkaOrderWalletPayments([input.id], conn)).get(input.id) || [];
          const hasPaymentEvidence = Boolean(order.paid_at) || Boolean(order.payment_proof_key) || payments.length > 0;
          if (!["refunded", "not_required"].includes(String(order.refund_status || "")) && hasPaymentEvidence) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "退款未完成，不能撤销订单" });
          }
          if (payments.some((payment: any) => !payment.refunded)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "钱包退款未完成，不能撤销订单" });
          }
          if (!hasPaymentEvidence && String(order.refund_status || "") === "none") {
            await conn.execute(
              `UPDATE wangka_orders SET refund_status='not_required', refund_method='none', refund_amount_cny=0 WHERE id=?`,
              [input.id]
            );
          }
          await conn.execute(
            `UPDATE wangka_orders
             SET status='revoked', revoked_at=NOW(), revoked_by=?, revoke_note=?
             WHERE id=?`,
            [actorId(ctx), input.note || null, input.id]
          );
          return { ok: true, orderUserId: toInt(order.user_id) };
        });
        await syncWangkaLedgerOrders(outcome.orderUserId).catch((error) => {
          console.error("[wangka-ledger] 撤销订单后同步账本失败:", error);
        });
        return outcome;
      }),

    delete: wangkaAdminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        return withWangkaTx(async (conn) => {
          const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? FOR UPDATE`, [input.id]);
          const order = (rows as any[])[0];
          if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
          if (order.deleted_at) return { ok: true, alreadyDeleted: true };
          if (String(order.status) !== "revoked") {
            throw new TRPCError({ code: "BAD_REQUEST", message: "只有已撤销订单可以删除" });
          }
          await conn.execute(
            `UPDATE wangka_orders SET deleted_at=NOW(), deleted_by=? WHERE id=?`,
            [actorId(ctx), input.id]
          );
          return { ok: true };
        });
      }),

    movements: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(
          `SELECT m.*, u.name AS operator_name
           FROM miban_limited_stock_movements m
           LEFT JOIN users u ON u.id=m.operator_user_id
           WHERE m.product_key LIKE 'wangka%'
           ORDER BY m.id DESC LIMIT 80`
        );
        return (rows as any[]).map((row) => ({
          id: toInt(row.id),
          productKey: String(row.product_key),
          skuId: String(row.sku_id),
          eventType: String(row.event_type),
          deltaQty: toInt(row.delta_qty),
          stockBefore: toInt(row.stock_before),
          stockAfter: toInt(row.stock_after),
          orderId: row.order_id == null ? null : toInt(row.order_id),
          operatorName: row.operator_name || "",
          note: row.note || "",
          createdAt: row.created_at,
        }));
      });
    }),

    scanAdjust: wangkaAdminProcedure
      .input(
        z.object({
          code: z.string().trim().min(1).max(200),
          direction: z.enum(["in", "out"]),
          qty: z.number().int().min(1).max(10000),
          note: z.string().trim().max(200).optional().default(""),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return withWangkaTx(async (conn) => {
          const resolved = await resolveScanCode(conn, input.code);
          const delta = input.direction === "in" ? input.qty : -input.qty;
          const result = await adjustStock(conn, {
            productKey: resolved.product.key,
            skuId: resolved.sku.id,
            delta,
            eventType: input.direction === "in" ? "wangka_scan_in" : "wangka_scan_out",
            operatorUserId: actorId(ctx),
            note: input.note || `扫码${input.direction === "in" ? "入库" : "出库"} ${input.qty} 件`,
          });
          return {
            productKey: resolved.product.key,
            skuId: resolved.sku.id,
            title: resolved.product.card.title,
            skuName: resolved.sku.name,
            ...result,
          };
        });
      }),

    scanAdjustBatch: wangkaAdminProcedure
      .input(
        z.object({
          direction: z.enum(["in", "out"]),
          items: z
            .array(
              z.object({
                productKey: z.string().trim().min(1).max(80),
                skuId: z.string().trim().min(1).max(80),
                qty: z.number().int().min(1).max(10000),
              })
            )
            .min(1)
            .max(50),
          note: z.string().trim().max(200).optional().default(""),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return withWangkaTx(async (conn) => {
          const merged = new Map<string, { productKey: string; skuId: string; qty: number }>();
          for (const item of input.items) {
            const key = `${item.productKey}:${item.skuId}`;
            const existing = merged.get(key);
            if (existing) existing.qty += item.qty;
            else merged.set(key, { ...item });
          }
          const results: Array<{ productKey: string; skuId: string; qty: number; before: number; after: number }> = [];
          let totalQty = 0;
          for (const item of merged.values()) {
            const result = await adjustStock(conn, {
              productKey: item.productKey,
              skuId: item.skuId,
              delta: input.direction === "in" ? item.qty : -item.qty,
              eventType: input.direction === "in" ? "wangka_scan_in" : "wangka_scan_out",
              operatorUserId: actorId(ctx),
              note: input.note || `扫码${input.direction === "in" ? "入库" : "出库"} ${item.qty} 件`,
            });
            results.push({ ...item, ...result });
            totalQty += item.qty;
          }
          return { direction: input.direction, totalQty, items: results };
        });
      }),

    members: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => listMergedWangkaMembers(conn));
    }),

    setMemberRole: protectedProcedure
      .input(z.object({ userId: z.number().int().positive(), role: z.enum(["member", "admin"]) }))
      .mutation(async ({ ctx, input }) => {
        if (!isSystemSuperAdmin(ctx)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "仅系统超级管理员可设置或取消管理员" });
        }
        return withWangkaTx(async (conn) => {
          const [userRows] = await conn.execute(
            `SELECT id, name, phone, role FROM users WHERE id=? LIMIT 1`,
            [input.userId]
          );
          const user = (userRows as any[])[0];
          if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "用户不存在" });

          const [memberRows] = await conn.execute(
            `SELECT user_id, role FROM wangka_members WHERE user_id=? LIMIT 1`,
            [input.userId]
          );
          const existing = (memberRows as any[])[0];
          const eligible = await isWangkaEligibleUser(conn, input.userId);
          if (!eligible && !existing) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "该用户当前不在旺咔版本范围内" });
          }
          if (String(user.role || "") === "super_admin" || (await isWangkaMerchant(input.userId, conn))) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "超级管理员或商家管理员身份不能在这里取消" });
          }

          await conn.execute(
            `INSERT INTO wangka_members (user_id, role, tier, nickname, phone)
             VALUES (?, ?, 'member', ?, ?)
             ON DUPLICATE KEY UPDATE role=VALUES(role), nickname=VALUES(nickname), phone=VALUES(phone)`,
            [
              input.userId,
              input.role,
              String(user.name || "").slice(0, 80),
              String(user.phone || "").slice(0, 30),
            ]
          );
          return { ok: true };
        });
      }),

    barcodes: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(`SELECT * FROM wangka_barcodes ORDER BY id DESC LIMIT 200`);
        return (rows as any[]).map((row) => ({
          id: toInt(row.id),
          code: String(row.code),
          productKey: String(row.product_key),
          skuId: String(row.sku_id),
          note: row.note || "",
          createdAt: row.created_at,
        }));
      });
    }),

    saveBarcode: wangkaAdminProcedure
      .input(
        z.object({
          code: z.string().trim().min(3).max(120),
          productKey: z.string().min(1).max(80),
          skuId: z.string().min(1).max(80),
          note: z.string().trim().max(200).optional().default(""),
        })
      )
      .mutation(async ({ input }) => {
        if (input.code.startsWith("WANGKA|")) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "这是系统商品二维码，不是厂家条形码；请扫描商品包装上的条形码",
          });
        }
        const products = await readCatalog(conn);
        const product = findProduct(products, input.productKey);
        const sku = product ? findSku(product, input.skuId) : undefined;
        if (!product || !sku) throw new TRPCError({ code: "BAD_REQUEST", message: "商品或规格不存在" });
        return withWangkaTx(async (conn) => {
          await conn.execute(
            `INSERT INTO wangka_barcodes (code, product_key, sku_id, note) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE product_key=VALUES(product_key), sku_id=VALUES(sku_id), note=VALUES(note)`,
            [input.code, input.productKey, input.skuId, input.note || null]
          );
          return { ok: true };
        });
      }),

    deleteBarcode: wangkaAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
      return withWangkaTx(async (conn) => {
        await conn.execute(`DELETE FROM wangka_barcodes WHERE id=?`, [input.id]);
        return { ok: true };
      });
    }),

    settings: wangkaAdminProcedure.query(async () => {
      return withWangkaConn(async (conn) => {
        const [rows] = await conn.execute(`SELECT setting_key, setting_value FROM wangka_settings`);
        const map: Record<string, string> = {};
        for (const row of rows as any[]) map[String(row.setting_key)] = String(row.setting_value || "");
        return {
          paymentInstruction: map.payment_instruction || "",
          serviceContact: map.service_contact || "",
        };
      });
    }),

    saveSettings: wangkaAdminProcedure
      .input(z.object({ paymentInstruction: z.string().trim().max(2000), serviceContact: z.string().trim().max(500).optional().default("") }))
      .mutation(async ({ input }) => {
        return withWangkaTx(async (conn) => {
          await conn.execute(
            `INSERT INTO wangka_settings (setting_key, setting_value) VALUES ('payment_instruction', ?)
             ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)`,
            [input.paymentInstruction]
          );
          await conn.execute(
            `INSERT INTO wangka_settings (setting_key, setting_value) VALUES ('service_contact', ?)
             ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)`,
            [input.serviceContact]
          );
          return { ok: true };
        });
      }),
  }),
});

function parsePhotos(raw: unknown): string[] {
  if (!raw) return [];
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(value) ? value.filter((item) => typeof item === "string").slice(0, 9) : [];
  } catch {
    return [];
  }
}

type StoredMomentVideo = {
  url: string;
  durationSeconds: number;
  startSeconds: number;
};

function parseMomentVideos(
  raw: unknown,
  fallbackUrl?: unknown,
  fallbackDuration?: unknown
): StoredMomentVideo[] {
  const value = parseJsonValue(raw);
  const videos = Array.isArray(value)
    ? value
        .map((item: any) => ({
          url: String(item?.url || "").trim(),
          durationSeconds: Math.max(0, Math.min(300, toInt(item?.durationSeconds))),
          startSeconds: Math.max(0, Math.min(86400, toInt(item?.startSeconds))),
        }))
        .filter((item) => item.url)
    : [];
  if (videos.length) return videos.slice(0, 1);
  const url = String(fallbackUrl || "").trim();
  if (!url) return [];
  return [{ url, durationSeconds: Math.max(0, Math.min(300, toInt(fallbackDuration))), startSeconds: 0 }];
}

/**
 * 统一订单中心基础设施。
 *
 * 现有 miban_orders / wangka_orders 继续承载原业务写入与履约；commerce_orders
 * 是跨门店的统一主表与索引，记录全局订单号、门店、统一状态、商品快照、
 * 钱包支付快照、库存预留、支付记录与状态事件。这样既不改坏旧链路，
 * 又让米伴后台能按门店汇总全部订单，并为后续结算/售后迁移提供稳定主键。
 */
import { randomInt } from "node:crypto";
import { getDbConnection } from "./db";

type DbConn = any;
type CommerceSource = "miban" | "wangka" | "beauty";

const STORE_SEEDS = [
  { key: "miban", name: "米伴精选", prefix: "MB", sortOrder: 0 },
  { key: "wangka", name: "旺咔宠物", prefix: "WK", sortOrder: 1 },
  { key: "beauty", name: "奢贝美容院", prefix: "SB", sortOrder: 2 },
];

const MIBAN_NORMALIZED_STATUS: Record<string, string> = {
  pending: "pending",
  confirmed: "confirmed",
  packing: "packing",
  shipped: "shipped",
  delivered: "delivered",
  cancelled: "cancelled",
};

const WANGKA_NORMALIZED_STATUS: Record<string, string> = {
  pending_payment: "pending",
  proof_submitted: "confirmed",
  paid: "confirmed",
  refund_requested: "confirmed",
  shipped: "shipped",
  completed: "delivered",
  cancelled: "cancelled",
  revoked: "cancelled",
};

const BEAUTY_NORMALIZED_STATUS: Record<string, string> = {
  pending: "pending",
  paid: "confirmed",
  refund_requested: "confirmed",
  shipped: "shipped",
  completed: "delivered",
  cancelled: "cancelled",
};

const COMMERCE_TABLES = [
  `CREATE TABLE IF NOT EXISTS commerce_stores (
    id INT NOT NULL AUTO_INCREMENT,
    store_key VARCHAR(32) NOT NULL,
    name VARCHAR(80) NOT NULL,
    order_prefix VARCHAR(8) NOT NULL,
    owner_user_id INT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_store_key (store_key),
    UNIQUE KEY uq_commerce_store_prefix (order_prefix)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_store_members (
    id INT NOT NULL AUTO_INCREMENT,
    store_id INT NOT NULL,
    user_id INT NOT NULL,
    role VARCHAR(16) NOT NULL DEFAULT 'admin',
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_store_member (store_id, user_id),
    KEY idx_commerce_member_user (user_id, active)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_store_listings (
    id INT NOT NULL AUTO_INCREMENT,
    store_id INT NOT NULL,
    product_key VARCHAR(80) NOT NULL,
    sku_id VARCHAR(80) NOT NULL DEFAULT '',
    active TINYINT(1) NOT NULL DEFAULT 1,
    price_cny DECIMAL(12,2) NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_listing (store_id, product_key, sku_id),
    KEY idx_commerce_listing_store (store_id, active)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_orders (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    global_order_no VARCHAR(48) NOT NULL,
    store_id INT NOT NULL,
    seller_store_id INT NULL,
    merchant_store_id INT NULL,
    source VARCHAR(16) NOT NULL,
    source_order_id INT NOT NULL,
    user_id INT NOT NULL,
    status VARCHAR(24) NOT NULL,
    source_status VARCHAR(24) NOT NULL,
    total_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
    item_count INT NOT NULL DEFAULT 0,
    items_json JSON NULL,
    wallet_payments_json JSON NULL,
    receiver_name VARCHAR(60) NOT NULL DEFAULT '',
    receiver_phone VARCHAR(30) NOT NULL DEFAULT '',
    receiver_address VARCHAR(500) NOT NULL DEFAULT '',
    tracking_no VARCHAR(80) NULL,
    tracking_company VARCHAR(60) NULL,
    wallet_deduct_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
    wallet_deduct_usdt DECIMAL(18,8) NOT NULL DEFAULT 0,
    legacy_order_no VARCHAR(48) NULL,
    buyer_note VARCHAR(500) NULL,
    admin_note VARCHAR(500) NULL,
    paid_at DATETIME NULL,
    shipped_at DATETIME NULL,
    completed_at DATETIME NULL,
    cancelled_at DATETIME NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_global_no (global_order_no),
    UNIQUE KEY uq_commerce_source_order (source, source_order_id),
    KEY idx_commerce_store_status (store_id, status),
    KEY idx_commerce_user (user_id),
    KEY idx_commerce_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_order_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    commerce_order_id BIGINT UNSIGNED NOT NULL,
    event_type VARCHAR(48) NOT NULL,
    from_status VARCHAR(24) NULL,
    to_status VARCHAR(24) NULL,
    actor_user_id INT NULL,
    payload_json JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_commerce_event_order (commerce_order_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_inventory_reservations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    commerce_order_id BIGINT UNSIGNED NOT NULL,
    store_id INT NOT NULL,
    product_key VARCHAR(80) NOT NULL,
    sku_id VARCHAR(80) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL DEFAULT 'reserved',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_reservation (commerce_order_id, product_key, sku_id),
    KEY idx_commerce_reservation_store (store_id, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_payment_records (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    commerce_order_id BIGINT UNSIGNED NOT NULL,
    provider VARCHAR(32) NOT NULL DEFAULT 'wallet',
    asset_code VARCHAR(16) NOT NULL,
    amount DECIMAL(36,18) NOT NULL DEFAULT 0,
    cny_value DECIMAL(18,8) NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL DEFAULT 'paid',
    idempotency_key VARCHAR(160) NOT NULL,
    external_ref VARCHAR(160) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_payment_idempotency (idempotency_key),
    KEY idx_commerce_payment_order (commerce_order_id, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_refunds (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    commerce_order_id BIGINT UNSIGNED NOT NULL,
    payment_record_id BIGINT UNSIGNED NULL,
    amount_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
    reason VARCHAR(255) NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    idempotency_key VARCHAR(160) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_refund_idempotency (idempotency_key),
    KEY idx_commerce_refund_order (commerce_order_id, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS commerce_settlements (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    store_id INT NOT NULL,
    commerce_order_id BIGINT UNSIGNED NOT NULL,
    gross_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
    platform_fee_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
    store_net_cny DECIMAL(12,2) NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    settled_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_commerce_settlement_order (commerce_order_id),
    KEY idx_commerce_settlement_store (store_id, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

let ensurePromise: Promise<void> | null = null;

function toInt(value: unknown): number {
  return Number.parseInt(String(value ?? 0), 10) || 0;
}

function money(value: unknown): number {
  return Number(Number(value || 0).toFixed(2));
}

function parseJson(value: unknown): any {
  if (value == null) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
}

function isMissingTableError(error: any): boolean {
  return error?.code === "ER_NO_SUCH_TABLE" || /doesn't exist|does not exist/i.test(String(error?.message || ""));
}

async function ensureCommerceOrderColumn(conn: DbConn, column: string, definition: string): Promise<void> {
  const [rows] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.columns
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='commerce_orders' AND COLUMN_NAME=? LIMIT 1`,
    [column]
  );
  if ((rows as any[])[0]) return;
  await conn.execute(`ALTER TABLE commerce_orders ADD COLUMN ${column} ${definition}`);
}

function normalizeStatus(source: CommerceSource, status: string): string {
  if (source === "miban") return MIBAN_NORMALIZED_STATUS[status] || "pending";
  if (source === "beauty") return BEAUTY_NORMALIZED_STATUS[status] || "pending";
  return WANGKA_NORMALIZED_STATUS[status] || "pending";
}

function storeKeyForMibanItems(items: any[]): string {
  return items.some((item) => String(item?.productKey || "").toLowerCase().startsWith("wangka-")) ? "wangka" : "miban";
}

function buildGlobalOrderNo(prefix: string): string {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()).replace(/-/g, "");
  const suffix = randomInt(0, 36 ** 6).toString(36).toUpperCase().padStart(6, "0");
  return `${prefix}-${date}-${suffix}`;
}

async function readStore(conn: DbConn, storeKey: string): Promise<{ id: number; store_key: string; name: string; order_prefix: string }> {
  const [rows] = await conn.execute(
    `SELECT id, store_key, name, order_prefix FROM commerce_stores WHERE store_key=? LIMIT 1`,
    [storeKey]
  );
  const row = (rows as any[])[0];
  if (!row) throw new Error(`统一订单门店不存在：${storeKey}`);
  return row;
}

async function readStoreBySource(conn: DbConn, source: CommerceSource): Promise<{ id: number; store_key: string; name: string; order_prefix: string }> {
  return readStore(conn, source === "wangka" ? "wangka" : source === "beauty" ? "beauty" : "miban");
}

async function readCommerceOrderId(conn: DbConn, source: CommerceSource, sourceOrderId: number): Promise<number | null> {
  const [rows] = await conn.execute(
    `SELECT id FROM commerce_orders WHERE source=? AND source_order_id=? LIMIT 1`,
    [source, sourceOrderId]
  );
  const id = toInt((rows as any[])[0]?.id);
  return id > 0 ? id : null;
}

async function ensureTrigger(conn: DbConn, sql: string): Promise<void> {
  try {
    // mysql2 的 execute() 走预处理协议，MySQL 不支持在预处理语句里创建触发器；
    // query() 走文本协议，可正常执行包含 BEGIN...END 的 CREATE TRIGGER。
    await conn.query(sql);
  } catch (error: any) {
    if (error?.code === "ER_TRIGGER_ALREADY_EXISTS" || error?.errno === 1359) return;
    console.warn("[Commerce] trigger skipped:", error?.message || error);
  }
}

async function ensureCommerceSchemaOn(conn: DbConn): Promise<void> {
  for (const ddl of COMMERCE_TABLES) await conn.execute(ddl);
  await ensureCommerceOrderColumn(conn, "seller_store_id", "INT NULL AFTER store_id");
  await ensureCommerceOrderColumn(conn, "merchant_store_id", "INT NULL AFTER seller_store_id");
  for (const store of STORE_SEEDS) {
    await conn.execute(
      `INSERT INTO commerce_stores (store_key, name, order_prefix, sort_order)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), order_prefix=VALUES(order_prefix), sort_order=VALUES(sort_order)`,
      [store.key, store.name, store.prefix, store.sortOrder]
    );
  }
  await conn.execute(
    `UPDATE commerce_orders co JOIN commerce_stores s ON s.store_key=co.source
        SET co.seller_store_id=COALESCE(co.seller_store_id, s.id),
            co.merchant_store_id=COALESCE(co.merchant_store_id, co.store_id)
      WHERE co.seller_store_id IS NULL OR co.merchant_store_id IS NULL`
  );
  try {
    await conn.execute(
      `INSERT IGNORE INTO commerce_store_members (store_id, user_id, role, active)
       SELECT s.id, m.user_id, 'admin', m.active
       FROM commerce_stores s
       JOIN miban_supplier_members m ON m.active=1
       JOIN miban_supplier_series ss ON ss.supplier_id=m.supplier_id AND ss.series_key='wangka'
       JOIN miban_suppliers sup ON sup.id=m.supplier_id AND sup.active=1
       WHERE s.store_key='wangka'`
    );
  } catch (error: any) {
    if (!isMissingTableError(error)) console.warn("[Commerce] store members seed skipped:", error?.message || error);
  }
  try {
    await conn.execute(
      `INSERT IGNORE INTO commerce_store_members (store_id, user_id, role, active)
       SELECT s.id, m.user_id, 'admin', 1
       FROM commerce_stores s
       JOIN wangka_members m ON m.role='admin'
       WHERE s.store_key='wangka'`
    );
  } catch (error: any) {
    if (!isMissingTableError(error)) console.warn("[Commerce] wangka store members seed skipped:", error?.message || error);
  }
  try {
    // 奢贝美容院：设备版商家（merchants.id=2，商家代码 liulifan）负责人进入统一订单中心门店视图。
    await conn.execute(
      `INSERT IGNORE INTO commerce_store_members (store_id, user_id, role, active)
       SELECT s.id, m.userId, 'owner', 1
       FROM commerce_stores s
       JOIN merchants m ON m.id=2 AND m.status='active'
       WHERE s.store_key='beauty'`
    );
  } catch (error: any) {
    if (!isMissingTableError(error)) console.warn("[Commerce] beauty store members seed skipped:", error?.message || error);
  }
  try {
    await conn.execute(
      `INSERT IGNORE INTO commerce_store_listings (store_id, product_key, sku_id, active)
       SELECT s.id, k.product_key, k.sku_id, k.is_active
       FROM commerce_stores s
       JOIN miban_limited_sku_state k
       WHERE s.store_key='wangka'`
    );
  } catch (error: any) {
    if (!isMissingTableError(error)) console.warn("[Commerce] store listings seed skipped:", error?.message || error);
  }
  await conn.query("DROP TRIGGER IF EXISTS commerce_miban_orders_ai_v2");
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_orders_ai_v3 AFTER INSERT ON miban_orders
    FOR EACH ROW
    INSERT INTO commerce_orders
      (global_order_no, store_id, seller_store_id, merchant_store_id, source, source_order_id, user_id, status, source_status, total_cny, item_count,
       items_json, wallet_payments_json, receiver_name, receiver_phone, receiver_address, tracking_no, tracking_company,
       wallet_deduct_cny, wallet_deduct_usdt, legacy_order_no, buyer_note, admin_note, paid_at, shipped_at, completed_at, cancelled_at, created_at)
    SELECT CONCAT(s.order_prefix, '-', DATE_FORMAT(NOW(), '%Y%m%d'), '-', UPPER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 8))),
      s.id, (SELECT id FROM commerce_stores WHERE store_key='miban' LIMIT 1), s.id, 'miban', NEW.id, NEW.userId,
      CASE NEW.status
        WHEN 'pending' THEN 'pending' WHEN 'confirmed' THEN 'confirmed' WHEN 'packing' THEN 'packing'
        WHEN 'shipped' THEN 'shipped' WHEN 'delivered' THEN 'delivered' WHEN 'cancelled' THEN 'cancelled'
        ELSE 'pending' END,
      NEW.status, NEW.totalPrice, COALESCE(JSON_LENGTH(NEW.ingredients), 0), NEW.ingredients, JSON_ARRAY(),
      COALESCE(NEW.receiverName, ''), COALESCE(NEW.receiverPhone, ''), COALESCE(NEW.receiverAddress, ''),
      NEW.trackingNo, NEW.trackingCompany,
      COALESCE(NEW.walletDeductCny, 0), COALESCE(NEW.walletDeductUsdt, 0),
      NEW.orderNo, NEW.userNote, NEW.adminNote,
      CASE WHEN COALESCE(NEW.walletDeductCny, 0) > 0 OR COALESCE(NEW.walletDeductUsdt, 0) > 0 THEN NEW.createdAt ELSE NULL END,
      NEW.shippedAt, NEW.confirmedAt,
      CASE WHEN NEW.status='cancelled' THEN NOW() ELSE NULL END,
      NEW.createdAt
    FROM commerce_stores s
    WHERE s.store_key = CASE
      WHEN JSON_SEARCH(NEW.ingredients, 'one', 'wangka-%') IS NOT NULL
        OR EXISTS (SELECT 1 FROM miban_supplier_order_scope sc WHERE sc.order_id=NEW.id AND sc.series_key='wangka')
      THEN 'wangka' ELSE 'miban' END
    ON DUPLICATE KEY UPDATE
      store_id=VALUES(store_id), seller_store_id=VALUES(seller_store_id), merchant_store_id=VALUES(merchant_store_id),
      status=VALUES(status), source_status=VALUES(source_status), total_cny=VALUES(total_cny),
      item_count=VALUES(item_count), items_json=VALUES(items_json), receiver_name=VALUES(receiver_name),
      receiver_phone=VALUES(receiver_phone), receiver_address=VALUES(receiver_address), tracking_no=VALUES(tracking_no),
      tracking_company=VALUES(tracking_company), wallet_deduct_cny=VALUES(wallet_deduct_cny),
      wallet_deduct_usdt=VALUES(wallet_deduct_usdt), legacy_order_no=VALUES(legacy_order_no), buyer_note=VALUES(buyer_note),
      admin_note=VALUES(admin_note), paid_at=VALUES(paid_at), shipped_at=VALUES(shipped_at), completed_at=VALUES(completed_at),
      cancelled_at=VALUES(cancelled_at), updated_at=NOW()`);
  await conn.query("DROP TRIGGER IF EXISTS commerce_wangka_orders_ai_v2");
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_orders_ai_v3 AFTER INSERT ON wangka_orders
    FOR EACH ROW
    INSERT INTO commerce_orders
      (global_order_no, store_id, seller_store_id, merchant_store_id, source, source_order_id, user_id, status, source_status, total_cny, item_count,
       items_json, wallet_payments_json, receiver_name, receiver_phone, receiver_address, tracking_no, tracking_company,
       wallet_deduct_cny, wallet_deduct_usdt, legacy_order_no, buyer_note, admin_note, paid_at, shipped_at, completed_at, cancelled_at, created_at)
    SELECT CONCAT(s.order_prefix, '-', DATE_FORMAT(NOW(), '%Y%m%d'), '-', UPPER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 8))),
      s.id, s.id, s.id, 'wangka', NEW.id, NEW.user_id,
      CASE NEW.status
        WHEN 'pending_payment' THEN 'pending' WHEN 'proof_submitted' THEN 'confirmed' WHEN 'paid' THEN 'confirmed'
        WHEN 'refund_requested' THEN 'confirmed'
        WHEN 'shipped' THEN 'shipped' WHEN 'completed' THEN 'delivered' WHEN 'cancelled' THEN 'cancelled'
        WHEN 'revoked' THEN 'cancelled'
        ELSE 'pending' END,
      NEW.status, NEW.total_cny, 0, JSON_ARRAY(), JSON_ARRAY(),
      COALESCE(NEW.receiver_name, ''), COALESCE(NEW.receiver_phone, ''), COALESCE(NEW.receiver_address, ''),
      NEW.tracking_no, NULL,
      0, 0, NEW.order_no, NEW.buyer_note, NULL,
      NEW.paid_at, NEW.shipped_at, NEW.completed_at,
      CASE WHEN NEW.status='cancelled' THEN COALESCE(NEW.updated_at, NOW()) ELSE NULL END,
      NEW.created_at
    FROM commerce_stores s
    WHERE s.store_key='wangka'
    ON DUPLICATE KEY UPDATE
      store_id=VALUES(store_id), seller_store_id=VALUES(seller_store_id), merchant_store_id=VALUES(merchant_store_id),
      status=VALUES(status), source_status=VALUES(source_status), total_cny=VALUES(total_cny),
      receiver_name=VALUES(receiver_name), receiver_phone=VALUES(receiver_phone), receiver_address=VALUES(receiver_address),
      tracking_no=VALUES(tracking_no), legacy_order_no=VALUES(legacy_order_no), buyer_note=VALUES(buyer_note),
      paid_at=VALUES(paid_at), shipped_at=VALUES(shipped_at), completed_at=VALUES(completed_at),
      cancelled_at=VALUES(cancelled_at), updated_at=NOW()`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_items_ai_v1 AFTER INSERT ON wangka_order_items
    FOR EACH ROW
    UPDATE commerce_orders SET
      items_json = JSON_ARRAY_APPEND(COALESCE(items_json, JSON_ARRAY()), '$', JSON_OBJECT(
        'id', CONCAT('wangka-', NEW.order_id, '-', NEW.id),
        'productKey', NEW.product_key,
        'skuId', NEW.sku_id,
        'name', NEW.name,
        'skuName', '',
        'imageUrl', COALESCE(NEW.image_url, ''),
        'priceCny', NEW.price_cny,
        'qty', NEW.qty,
        'subtotalCny', NEW.subtotal_cny
      )),
      item_count = item_count + NEW.qty,
      updated_at = NOW()
    WHERE source='wangka' AND source_order_id=NEW.order_id`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_reservations_ai_v1 AFTER INSERT ON miban_orders
    FOR EACH ROW
    BEGIN
      IF NEW.ingredients IS NOT NULL AND JSON_VALID(NEW.ingredients) THEN
        INSERT INTO commerce_inventory_reservations
          (commerce_order_id, store_id, product_key, sku_id, quantity, status)
        SELECT co.id, co.store_id, jt.product_key, COALESCE(jt.sku_id, ''), GREATEST(COALESCE(jt.qty, 1), 1),
          CASE WHEN co.status='cancelled' THEN 'released'
               WHEN co.wallet_deduct_cny > 0 OR co.wallet_deduct_usdt > 0 THEN 'deducted'
               ELSE 'reserved' END
        FROM commerce_orders co
        JOIN JSON_TABLE(NEW.ingredients, '$[*]' COLUMNS(
          product_key VARCHAR(80) PATH '$.productKey',
          sku_id VARCHAR(80) PATH '$.skuId',
          qty INT PATH '$.quantity'
        )) AS jt
        WHERE co.source='miban' AND co.source_order_id=NEW.id
          AND jt.product_key IS NOT NULL AND jt.product_key <> ''
        ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity), status=VALUES(status), updated_at=NOW();
      END IF;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_reservations_ai_v1 AFTER INSERT ON wangka_order_items
    FOR EACH ROW
    INSERT INTO commerce_inventory_reservations
      (commerce_order_id, store_id, product_key, sku_id, quantity, status)
    SELECT co.id, co.store_id, NEW.product_key, COALESCE(NEW.sku_id, ''), GREATEST(COALESCE(NEW.qty, 1), 1),
      CASE WHEN co.status='cancelled' THEN 'released'
           WHEN co.wallet_deduct_cny > 0 OR co.wallet_deduct_usdt > 0 THEN 'deducted'
           ELSE 'reserved' END
    FROM commerce_orders co
    WHERE co.source='wangka' AND co.source_order_id=NEW.order_id
    ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity), status=VALUES(status), updated_at=NOW()`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_payments_ai_v1 AFTER INSERT ON miban_order_wallet_payments
    FOR EACH ROW
    BEGIN
      INSERT INTO commerce_payment_records
        (commerce_order_id, provider, asset_code, amount, cny_value, status, idempotency_key, external_ref)
      SELECT co.id, 'wallet', NEW.asset_code, NEW.amount, NEW.cny_value, 'paid',
        CONCAT('wallet:miban:', NEW.order_id, ':', NEW.asset_code), CAST(NEW.payment_entry_id AS CHAR)
      FROM commerce_orders co WHERE co.source='miban' AND co.source_order_id=NEW.order_id
      ON DUPLICATE KEY UPDATE amount=NEW.amount, cny_value=NEW.cny_value, status='paid', external_ref=CAST(NEW.payment_entry_id AS CHAR), updated_at=NOW();
      UPDATE commerce_orders SET
        wallet_deduct_cny=(SELECT COALESCE(SUM(cny_value), 0) FROM miban_order_wallet_payments WHERE order_id=NEW.order_id AND refunded=0),
        wallet_deduct_usdt=(SELECT COALESCE(SUM(amount), 0) FROM miban_order_wallet_payments WHERE order_id=NEW.order_id AND asset_code='USDT' AND refunded=0),
        updated_at=NOW()
      WHERE source='miban' AND source_order_id=NEW.order_id;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_payments_ai_v1 AFTER INSERT ON wangka_order_wallet_payments
    FOR EACH ROW
    BEGIN
      INSERT INTO commerce_payment_records
        (commerce_order_id, provider, asset_code, amount, cny_value, status, idempotency_key, external_ref)
      SELECT co.id, 'wallet', NEW.asset_code, NEW.amount, NEW.cny_value, 'paid',
        CONCAT('wallet:wangka:', NEW.order_id, ':', NEW.asset_code), CAST(NEW.payment_entry_id AS CHAR)
      FROM commerce_orders co WHERE co.source='wangka' AND co.source_order_id=NEW.order_id
      ON DUPLICATE KEY UPDATE amount=NEW.amount, cny_value=NEW.cny_value, status='paid', external_ref=CAST(NEW.payment_entry_id AS CHAR), updated_at=NOW();
      UPDATE commerce_orders SET
        wallet_deduct_cny=(SELECT COALESCE(SUM(cny_value), 0) FROM wangka_order_wallet_payments WHERE order_id=NEW.order_id AND refunded=0),
        wallet_deduct_usdt=(SELECT COALESCE(SUM(amount), 0) FROM wangka_order_wallet_payments WHERE order_id=NEW.order_id AND asset_code='USDT' AND refunded=0),
        updated_at=NOW()
      WHERE source='wangka' AND source_order_id=NEW.order_id;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_payments_au_v1 AFTER UPDATE ON miban_order_wallet_payments
    FOR EACH ROW
    BEGIN
      IF NEW.refunded=1 AND OLD.refunded=0 THEN
        UPDATE commerce_payment_records SET status='refunded', updated_at=NOW()
        WHERE idempotency_key=CONCAT('wallet:miban:', NEW.order_id, ':', NEW.asset_code);
        INSERT INTO commerce_refunds
          (commerce_order_id, payment_record_id, amount_cny, reason, status, idempotency_key)
        SELECT co.id, p.id, NEW.cny_value, 'wallet_refund', 'completed', CONCAT('refund:miban:', NEW.id)
        FROM commerce_orders co
        LEFT JOIN commerce_payment_records p ON p.idempotency_key=CONCAT('wallet:miban:', NEW.order_id, ':', NEW.asset_code)
        WHERE co.source='miban' AND co.source_order_id=NEW.order_id
        ON DUPLICATE KEY UPDATE status='completed', updated_at=NOW();
        UPDATE commerce_orders SET
          wallet_deduct_cny=(SELECT COALESCE(SUM(cny_value), 0) FROM miban_order_wallet_payments WHERE order_id=NEW.order_id AND refunded=0),
          wallet_deduct_usdt=(SELECT COALESCE(SUM(amount), 0) FROM miban_order_wallet_payments WHERE order_id=NEW.order_id AND asset_code='USDT' AND refunded=0),
          updated_at=NOW()
        WHERE source='miban' AND source_order_id=NEW.order_id;
      END IF;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_payments_au_v1 AFTER UPDATE ON wangka_order_wallet_payments
    FOR EACH ROW
    BEGIN
      IF NEW.refunded=1 AND OLD.refunded=0 THEN
        UPDATE commerce_payment_records SET status='refunded', updated_at=NOW()
        WHERE idempotency_key=CONCAT('wallet:wangka:', NEW.order_id, ':', NEW.asset_code);
        INSERT INTO commerce_refunds
          (commerce_order_id, payment_record_id, amount_cny, reason, status, idempotency_key)
        SELECT co.id, p.id, NEW.cny_value, 'wallet_refund', 'completed', CONCAT('refund:wangka:', NEW.id)
        FROM commerce_orders co
        LEFT JOIN commerce_payment_records p ON p.idempotency_key=CONCAT('wallet:wangka:', NEW.order_id, ':', NEW.asset_code)
        WHERE co.source='wangka' AND co.source_order_id=NEW.order_id
        ON DUPLICATE KEY UPDATE status='completed', updated_at=NOW();
        UPDATE commerce_orders SET
          wallet_deduct_cny=(SELECT COALESCE(SUM(cny_value), 0) FROM wangka_order_wallet_payments WHERE order_id=NEW.order_id AND refunded=0),
          wallet_deduct_usdt=(SELECT COALESCE(SUM(amount), 0) FROM wangka_order_wallet_payments WHERE order_id=NEW.order_id AND asset_code='USDT' AND refunded=0),
          updated_at=NOW()
        WHERE source='wangka' AND source_order_id=NEW.order_id;
      END IF;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_orders_au_v1 AFTER UPDATE ON miban_orders
    FOR EACH ROW
    UPDATE commerce_orders SET
      status = CASE NEW.status
        WHEN 'pending' THEN 'pending' WHEN 'confirmed' THEN 'confirmed' WHEN 'packing' THEN 'packing'
        WHEN 'shipped' THEN 'shipped' WHEN 'delivered' THEN 'delivered' WHEN 'cancelled' THEN 'cancelled'
        ELSE status END,
      source_status = NEW.status,
      tracking_no = COALESCE(NEW.trackingNo, tracking_no),
      tracking_company = COALESCE(NEW.trackingCompany, tracking_company),
      wallet_deduct_cny = COALESCE(NEW.walletDeductCny, wallet_deduct_cny),
      wallet_deduct_usdt = COALESCE(NEW.walletDeductUsdt, wallet_deduct_usdt),
      shipped_at = COALESCE(NEW.shippedAt, shipped_at),
      completed_at = COALESCE(NEW.confirmedAt, completed_at),
      cancelled_at = CASE WHEN NEW.status='cancelled' THEN COALESCE(cancelled_at, NOW()) ELSE cancelled_at END,
      updated_at = NOW()
    WHERE source='miban' AND source_order_id=NEW.id`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_orders_au_v1 AFTER UPDATE ON wangka_orders
    FOR EACH ROW
    UPDATE commerce_orders SET
      status = CASE NEW.status
        WHEN 'pending_payment' THEN 'pending' WHEN 'proof_submitted' THEN 'confirmed' WHEN 'paid' THEN 'confirmed'
        WHEN 'refund_requested' THEN 'confirmed'
        WHEN 'shipped' THEN 'shipped' WHEN 'completed' THEN 'delivered' WHEN 'cancelled' THEN 'cancelled'
        WHEN 'revoked' THEN 'cancelled'
        ELSE status END,
      source_status = NEW.status,
      tracking_no = COALESCE(NEW.tracking_no, tracking_no),
      shipped_at = COALESCE(NEW.shipped_at, shipped_at),
      completed_at = COALESCE(NEW.completed_at, completed_at),
      cancelled_at = CASE WHEN NEW.status='cancelled' THEN COALESCE(cancelled_at, NOW()) ELSE cancelled_at END,
      updated_at = NOW()
    WHERE source='wangka' AND source_order_id=NEW.id`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_events_ai_v1 AFTER INSERT ON miban_orders
    FOR EACH ROW
    INSERT INTO commerce_order_events (commerce_order_id, event_type, from_status, to_status, actor_user_id, payload_json)
    SELECT co.id, 'order_created', NULL, co.status, co.user_id,
      JSON_OBJECT('source', 'miban', 'sourceOrderId', NEW.id, 'orderNo', NEW.orderNo)
    FROM commerce_orders co WHERE co.source='miban' AND co.source_order_id=NEW.id`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_events_ai_v1 AFTER INSERT ON wangka_orders
    FOR EACH ROW
    INSERT INTO commerce_order_events (commerce_order_id, event_type, from_status, to_status, actor_user_id, payload_json)
    SELECT co.id, 'order_created', NULL, co.status, co.user_id,
      JSON_OBJECT('source', 'wangka', 'sourceOrderId', NEW.id, 'orderNo', NEW.order_no)
    FROM commerce_orders co WHERE co.source='wangka' AND co.source_order_id=NEW.id`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_miban_events_au_v1 AFTER UPDATE ON miban_orders
    FOR EACH ROW
    BEGIN
      IF OLD.status <> NEW.status THEN
        INSERT INTO commerce_order_events (commerce_order_id, event_type, from_status, to_status, actor_user_id, payload_json)
        SELECT co.id, 'status_changed', OLD.status, NEW.status, co.user_id,
          JSON_OBJECT('source', 'miban', 'sourceOrderId', NEW.id, 'orderNo', NEW.orderNo)
        FROM commerce_orders co WHERE co.source='miban' AND co.source_order_id=NEW.id;
      END IF;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_wangka_events_au_v1 AFTER UPDATE ON wangka_orders
    FOR EACH ROW
    BEGIN
      IF OLD.status <> NEW.status THEN
        INSERT INTO commerce_order_events (commerce_order_id, event_type, from_status, to_status, actor_user_id, payload_json)
        SELECT co.id, 'status_changed', OLD.status, NEW.status, co.user_id,
          JSON_OBJECT('source', 'wangka', 'sourceOrderId', NEW.id, 'orderNo', NEW.order_no)
        FROM commerce_orders co WHERE co.source='wangka' AND co.source_order_id=NEW.id;
      END IF;
    END`);
  // v2 使用 CASE NEW.status ... ELSE status END，在 MariaDB 中会把比较表达式
  // 推断为 DECIMAL，导致 "UPDATE ... status='confirmed'" 报
  // Truncated incorrect DECIMAL value。v3 改为 IF 分支，MySQL / MariaDB 行为一致。
  await conn.query("DROP TRIGGER IF EXISTS commerce_orders_au_reservations_v1");
  await conn.query("DROP TRIGGER IF EXISTS commerce_orders_au_reservations_v2");
  await ensureTrigger(conn, `CREATE TRIGGER commerce_orders_au_reservations_v3 AFTER UPDATE ON commerce_orders
    FOR EACH ROW
    BEGIN
      IF NEW.status = 'cancelled' THEN
        UPDATE commerce_inventory_reservations SET status='released', updated_at=NOW() WHERE commerce_order_id=NEW.id;
      ELSEIF NEW.status IN ('shipped','delivered') OR NEW.wallet_deduct_cny > 0 OR NEW.wallet_deduct_usdt > 0 THEN
        UPDATE commerce_inventory_reservations SET status='deducted', updated_at=NOW() WHERE commerce_order_id=NEW.id;
      END IF;
    END`);
  await ensureTrigger(conn, `CREATE TRIGGER commerce_orders_au_settlements_v1 AFTER UPDATE ON commerce_orders
    FOR EACH ROW
    INSERT INTO commerce_settlements
      (store_id, commerce_order_id, gross_cny, platform_fee_cny, store_net_cny, status)
    SELECT NEW.store_id, NEW.id, NEW.total_cny, 0, NEW.total_cny, 'pending'
    WHERE NEW.status='delivered'
    ON DUPLICATE KEY UPDATE gross_cny=VALUES(gross_cny), store_net_cny=VALUES(store_net_cny), updated_at=NOW()`);
}

export async function ensureCommerceOrderInfrastructure(connection?: DbConn): Promise<void> {
  if (connection) {
    await ensureCommerceSchemaOn(connection);
    return;
  }
  if (!ensurePromise) {
    ensurePromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("统一订单中心数据库连接不可用");
      try {
        await ensureCommerceSchemaOn(conn);
      } finally {
        try { await conn.end(); } catch {}
      }
    })().catch((error) => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
}

async function insertCommerceOrder(
  conn: DbConn,
  payload: {
    source: CommerceSource;
    sourceOrderId: number;
    store: { id: number; order_prefix: string };
    userId: number;
    status: string;
    sourceStatus: string;
    totalCny: number;
    itemCount: number;
    items: any[];
    walletPayments: any[];
    receiverName: string;
    receiverPhone: string;
    receiverAddress: string;
    trackingNo: string;
    trackingCompany: string;
    walletDeductCny: number;
    walletDeductUsdt: number;
    legacyOrderNo: string;
    buyerNote: string;
    adminNote: string;
    paidAt: any;
    shippedAt: any;
    completedAt: any;
    cancelledAt: any;
    createdAt: any;
  }
): Promise<number> {
  const existing = await readCommerceOrderId(conn, payload.source, payload.sourceOrderId);
  const fields = [
    payload.store.id,
    payload.source,
    payload.sourceOrderId,
    payload.userId,
    payload.status,
    payload.sourceStatus,
    payload.totalCny,
    payload.itemCount,
    JSON.stringify(payload.items || []),
    JSON.stringify(payload.walletPayments || []),
    payload.receiverName,
    payload.receiverPhone,
    payload.receiverAddress,
    payload.trackingNo || null,
    payload.trackingCompany || null,
    payload.walletDeductCny,
    payload.walletDeductUsdt,
    payload.legacyOrderNo || null,
    payload.buyerNote || null,
    payload.adminNote || null,
    payload.paidAt || null,
    payload.shippedAt || null,
    payload.completedAt || null,
    payload.cancelledAt || null,
    payload.createdAt || new Date(),
  ];
  if (existing) {
    await conn.execute(
      `UPDATE commerce_orders SET
        store_id=?, status=?, source_status=?, total_cny=?, item_count=?, items_json=?, wallet_payments_json=?,
        receiver_name=?, receiver_phone=?, receiver_address=?, tracking_no=?, tracking_company=?,
        wallet_deduct_cny=?, wallet_deduct_usdt=?, legacy_order_no=?, buyer_note=?, admin_note=?,
        paid_at=?, shipped_at=?, completed_at=?, cancelled_at=?, updated_at=NOW()
       WHERE id=?`,
      [...fields.slice(0, 1), ...fields.slice(4, 24), existing]
    );
    return existing;
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const globalOrderNo = buildGlobalOrderNo(payload.store.order_prefix);
    try {
      const [result] = await conn.execute(
        `INSERT INTO commerce_orders
          (global_order_no, store_id, source, source_order_id, user_id, status, source_status, total_cny, item_count,
           items_json, wallet_payments_json, receiver_name, receiver_phone, receiver_address, tracking_no, tracking_company,
           wallet_deduct_cny, wallet_deduct_usdt, legacy_order_no, buyer_note, admin_note, paid_at, shipped_at, completed_at, cancelled_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [globalOrderNo, ...fields]
      );
      return toInt((result as any).insertId);
    } catch (error: any) {
      if (error?.code !== "ER_DUP_ENTRY") throw error;
      const raced = await readCommerceOrderId(conn, payload.source, payload.sourceOrderId);
      if (raced) return raced;
    }
  }
  throw new Error("统一订单号生成失败，请重试");
}

async function recordEvent(
  conn: DbConn,
  commerceOrderId: number,
  eventType: string,
  fromStatus: string | null,
  toStatus: string | null,
  actorUserId?: number | null,
  payload?: any
): Promise<void> {
  await conn.execute(
    `INSERT INTO commerce_order_events (commerce_order_id, event_type, from_status, to_status, actor_user_id, payload_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [commerceOrderId, eventType, fromStatus, toStatus, actorUserId || null, payload ? JSON.stringify(payload) : null]
  );
}

async function syncReservations(
  conn: DbConn,
  commerceOrderId: number,
  storeId: number,
  items: any[],
  normalizedStatus: string,
  source: CommerceSource,
  sourceStatus: string,
  walletDeductCny: number
): Promise<void> {
  const paidOrFulfilled = walletDeductCny > 0
    || normalizedStatus === "shipped"
    || normalizedStatus === "delivered"
    || (source === "wangka" && sourceStatus === "paid")
    || (source === "beauty" && sourceStatus === "paid");
  const reservationStatus = normalizedStatus === "cancelled" ? "released" : paidOrFulfilled ? "deducted" : "reserved";
  for (const item of items) {
    if (!item?.productKey || !item?.skuId) continue;
    await conn.execute(
      `INSERT INTO commerce_inventory_reservations
        (commerce_order_id, store_id, product_key, sku_id, quantity, status)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity=VALUES(quantity), status=VALUES(status), updated_at=NOW()`,
      [commerceOrderId, storeId, String(item.productKey), String(item.skuId), toInt(item.qty), reservationStatus]
    );
  }
}

async function syncPayments(
  conn: DbConn,
  commerceOrderId: number,
  source: CommerceSource,
  sourceOrderId: number,
  walletPayments: any[]
): Promise<void> {
  for (const payment of walletPayments) {
    const assetCode = String(payment?.assetCode || "").trim();
    if (!assetCode) continue;
    const refunded = Boolean(payment.refunded);
    const idempotencyKey = `wallet:${source}:${sourceOrderId}:${assetCode}`;
    await conn.execute(
      `INSERT INTO commerce_payment_records
        (commerce_order_id, provider, asset_code, amount, cny_value, status, idempotency_key, external_ref)
       VALUES (?, 'wallet', ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE amount=VALUES(amount), cny_value=VALUES(cny_value), status=VALUES(status), external_ref=VALUES(external_ref), updated_at=NOW()`,
      [
        commerceOrderId,
        assetCode,
        String(payment.amount ?? 0),
        money(payment.cnyValue),
        refunded ? "refunded" : "paid",
        idempotencyKey,
        payment.paymentEntryId ? String(payment.paymentEntryId) : null,
      ]
    );
    if (refunded) {
      await conn.execute(
        `INSERT INTO commerce_refunds
          (commerce_order_id, payment_record_id, amount_cny, reason, status, idempotency_key)
         SELECT ?, p.id, ?, 'wallet_refund', 'completed', ?
         FROM commerce_payment_records p WHERE p.idempotency_key=?
         ON DUPLICATE KEY UPDATE status='completed', updated_at=NOW()`,
        [commerceOrderId, money(payment.cnyValue), `refund:${idempotencyKey}`, idempotencyKey]
      );
    }
  }
}

async function readWalletPayments(conn: DbConn, source: CommerceSource, orderId: number): Promise<any[]> {
  const table = source === "miban"
    ? "miban_order_wallet_payments"
    : source === "beauty"
      ? "beauty_order_wallet_payments"
      : "wangka_order_wallet_payments";
  try {
    const [rows] = await conn.execute(
      `SELECT id, order_id, asset_code, amount, cny_value, refunded, payment_entry_id
       FROM ${table} WHERE order_id=? ORDER BY asset_code`,
      [orderId]
    );
    return (Array.isArray(rows) ? rows : []).map((row: any) => ({
      id: toInt(row.id),
      assetCode: String(row.asset_code || ""),
      amount: String(row.amount ?? 0),
      cnyValue: money(row.cny_value),
      refunded: toInt(row.refunded) === 1,
      paymentEntryId: row.payment_entry_id ? String(row.payment_entry_id) : null,
    }));
  } catch (error: any) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
}

export async function recordMibanOrderInCommerce(conn: DbConn, orderId: number): Promise<number | null> {
  const [rows] = await conn.execute(`SELECT * FROM miban_orders WHERE id=? LIMIT 1`, [orderId]);
  const row = (rows as any[])[0];
  if (!row) return null;
  const rawItems = parseJson(row.ingredients);
  const items = (Array.isArray(rawItems) ? rawItems : []).map((item: any, index: number) => {
    const qty = toInt(item?.quantity ?? item?.quantityPerOrder ?? 1);
    const price = money(item?.unitPriceCny ?? item?.priceCny ?? 0);
    return {
      id: `miban-${orderId}-${index + 1}`,
      productKey: String(item?.productKey || ""),
      skuId: String(item?.skuId || ""),
      name: String(item?.name || item?.recipeName || "商品"),
      skuName: String(item?.skuName || ""),
      imageUrl: String(item?.imageUrl || row.productImg || ""),
      priceCny: price,
      qty,
      subtotalCny: money(item?.lineTotalCny ?? price * qty),
    };
  });
  const walletPayments = await readWalletPayments(conn, "miban", orderId);
  const activeWalletPayments = walletPayments.filter((payment) => !payment.refunded);
  const walletDeductCny = activeWalletPayments.length
    ? money(activeWalletPayments.reduce((sum, payment) => sum + Number(payment.cnyValue || 0), 0))
    : money(row.walletDeductCny);
  const walletDeductUsdt = activeWalletPayments.length
    ? Number(activeWalletPayments.filter((payment) => payment.assetCode === "USDT").reduce((sum, payment) => sum + Number(payment.amount || 0), 0).toFixed(8))
    : Number(Number(row.walletDeductUsdt || 0).toFixed(8));
  let storeKey = storeKeyForMibanItems(items);
  if (storeKey !== "wangka") {
    try {
      const [scopeRows] = await conn.execute(
        `SELECT 1 FROM miban_supplier_order_scope WHERE order_id=? AND series_key='wangka' LIMIT 1`,
        [orderId]
      );
      if ((scopeRows as any[])[0]) storeKey = "wangka";
    } catch (error: any) {
      if (!isMissingTableError(error)) throw error;
    }
  }
  const store = await readStore(conn, storeKey);
  const sourceStatus = String(row.status || "pending");
  const normalizedStatus = normalizeStatus("miban", sourceStatus);
  const commerceOrderId = await insertCommerceOrder(conn, {
    source: "miban",
    sourceOrderId: orderId,
    store,
    userId: toInt(row.userId),
    status: normalizedStatus,
    sourceStatus,
    totalCny: money(row.totalPrice),
    itemCount: items.reduce((sum, item) => sum + item.qty, 0),
    items,
    walletPayments,
    receiverName: String(row.receiverName || ""),
    receiverPhone: String(row.receiverPhone || ""),
    receiverAddress: String(row.receiverAddress || ""),
    trackingNo: String(row.trackingNo || ""),
    trackingCompany: String(row.trackingCompany || ""),
    walletDeductCny,
    walletDeductUsdt,
    legacyOrderNo: String(row.orderNo || ""),
    buyerNote: String(row.userNote || ""),
    adminNote: String(row.adminNote || ""),
    paidAt: walletDeductCny > 0 || walletDeductUsdt > 0 ? row.createdAt : null,
    shippedAt: row.shippedAt || null,
    completedAt: row.confirmedAt || null,
    cancelledAt: normalizedStatus === "cancelled" ? row.updatedAt || new Date() : null,
    createdAt: row.createdAt || new Date(),
  });
  await recordEvent(conn, commerceOrderId, "order_synced", null, normalizedStatus, row.userId, {
    source: "miban",
    sourceOrderId: orderId,
    orderNo: row.orderNo,
  });
  await syncReservations(conn, commerceOrderId, store.id, items, normalizedStatus, "miban", sourceStatus, walletDeductCny);
  await syncPayments(conn, commerceOrderId, "miban", orderId, walletPayments);
  return commerceOrderId;
}

export async function recordWangkaOrderInCommerce(conn: DbConn, orderId: number): Promise<number | null> {
  const [rows] = await conn.execute(`SELECT * FROM wangka_orders WHERE id=? LIMIT 1`, [orderId]);
  const row = (rows as any[])[0];
  if (!row) return null;
  const [itemRows] = await conn.execute(
    `SELECT id, product_key, sku_id, name, image_url, price_cny, qty, subtotal_cny
     FROM wangka_order_items WHERE order_id=? ORDER BY id`,
    [orderId]
  );
  const items = (Array.isArray(itemRows) ? itemRows : []).map((item: any) => ({
    id: `wangka-${orderId}-${toInt(item.id)}`,
    productKey: String(item.product_key || ""),
    skuId: String(item.sku_id || ""),
    name: String(item.name || "商品"),
    skuName: "",
    imageUrl: String(item.image_url || ""),
    priceCny: money(item.price_cny),
    qty: toInt(item.qty),
    subtotalCny: money(item.subtotal_cny),
  }));
  const walletPayments = await readWalletPayments(conn, "wangka", orderId);
  const activeWalletPayments = walletPayments.filter((payment) => !payment.refunded);
  const walletDeductCny = money(activeWalletPayments.reduce((sum, payment) => sum + Number(payment.cnyValue || 0), 0));
  const walletDeductUsdt = Number(activeWalletPayments.filter((payment) => payment.assetCode === "USDT").reduce((sum, payment) => sum + Number(payment.amount || 0), 0).toFixed(8));
  const store = await readStoreBySource(conn, "wangka");
  const sourceStatus = String(row.status || "pending_payment");
  const normalizedStatus = normalizeStatus("wangka", sourceStatus);
  const commerceOrderId = await insertCommerceOrder(conn, {
    source: "wangka",
    sourceOrderId: orderId,
    store,
    userId: toInt(row.user_id),
    status: normalizedStatus,
    sourceStatus,
    totalCny: money(row.total_cny),
    itemCount: items.reduce((sum, item) => sum + item.qty, 0),
    items,
    walletPayments,
    receiverName: String(row.receiver_name || ""),
    receiverPhone: String(row.receiver_phone || ""),
    receiverAddress: String(row.receiver_address || ""),
    trackingNo: String(row.tracking_no || ""),
    trackingCompany: "",
    walletDeductCny,
    walletDeductUsdt,
    legacyOrderNo: String(row.order_no || ""),
    buyerNote: String(row.buyer_note || ""),
    adminNote: "",
    paidAt: row.paid_at || null,
    shippedAt: row.shipped_at || null,
    completedAt: row.completed_at || null,
    cancelledAt: normalizedStatus === "cancelled" ? row.updated_at || new Date() : null,
    createdAt: row.created_at || new Date(),
  });
  await recordEvent(conn, commerceOrderId, "order_synced", null, normalizedStatus, toInt(row.user_id), {
    source: "wangka",
    sourceOrderId: orderId,
    orderNo: row.order_no,
  });
  await syncReservations(conn, commerceOrderId, store.id, items, normalizedStatus, "wangka", sourceStatus, walletDeductCny);
  await syncPayments(conn, commerceOrderId, "wangka", orderId, walletPayments);
  return commerceOrderId;
}

/** 奢贝美容院订单：下单、取消、发货、完成、删除后全量刷新统一订单。 */
export async function recordBeautyOrderInCommerce(conn: DbConn, orderId: number): Promise<number | null> {
  const [rows] = await conn.execute(`SELECT * FROM beauty_orders WHERE id=? LIMIT 1`, [orderId]);
  const row = (rows as any[])[0];
  if (!row) return null;
  const [itemRows] = await conn.execute(
    `SELECT *
     FROM beauty_order_items WHERE orderId=? ORDER BY id`,
    [orderId]
  );
  const items = (Array.isArray(itemRows) ? itemRows : []).map((item: any) => ({
    id: `beauty-${orderId}-${toInt(item.id)}`,
    productKey: String(item.product_key || ""),
    skuId: String(item.sku_id || ""),
    name: String(item.productName || item.product_name || "商品"),
    skuName: String(item.sku_name || ""),
    imageUrl: String(item.image_url || ""),
    priceCny: money(item.price ?? item.price_cny),
    qty: toInt(item.quantity ?? item.qty),
    subtotalCny: money(item.subtotal ?? item.subtotal_cny),
  }));
  const walletPayments = await readWalletPayments(conn, "beauty", orderId);
  const activeWalletPayments = walletPayments.filter((payment) => !payment.refunded);
  const walletDeductCny = money(activeWalletPayments.reduce((sum, payment) => sum + Number(payment.cnyValue || 0), 0));
  const walletDeductUsdt = Number(activeWalletPayments.filter((payment) => payment.assetCode === "USDT").reduce((sum, payment) => sum + Number(payment.amount || 0), 0).toFixed(8));
  const store = await readStoreBySource(conn, "beauty");
  const sourceStatus = String(row.status || "pending");
  const normalizedStatus = normalizeStatus("beauty", sourceStatus);
  const commerceOrderId = await insertCommerceOrder(conn, {
    source: "beauty",
    sourceOrderId: orderId,
    store,
    userId: toInt(row.userId ?? row.user_id),
    status: normalizedStatus,
    sourceStatus,
    totalCny: money(row.totalAmount ?? row.total_cny),
    itemCount: items.reduce((sum, item) => sum + item.qty, 0),
    items,
    walletPayments,
    receiverName: String(row.receiver_name || ""),
    receiverPhone: String(row.receiver_phone || ""),
    receiverAddress: String(row.shippingAddress || row.receiver_address || ""),
    trackingNo: String(row.tracking_no || ""),
    trackingCompany: String(row.tracking_company || ""),
    walletDeductCny,
    walletDeductUsdt,
    legacyOrderNo: String(row.orderNumber || row.order_no || ""),
    buyerNote: String(row.buyer_note || row.notes || ""),
    adminNote: String(row.admin_note || ""),
    paidAt: row.paid_at || null,
    shippedAt: row.shipped_at || null,
    completedAt: row.completed_at || null,
    cancelledAt: normalizedStatus === "cancelled" ? row.cancelled_at || row.updatedAt || new Date() : null,
    createdAt: row.createdAt || new Date(),
  });
  await recordEvent(conn, commerceOrderId, "order_synced", null, normalizedStatus, toInt(row.userId ?? row.user_id), {
    source: "beauty",
    sourceOrderId: orderId,
    orderNo: row.orderNumber || row.order_no,
  });
  await syncReservations(conn, commerceOrderId, store.id, items, normalizedStatus, "beauty", sourceStatus, walletDeductCny);
  await syncPayments(conn, commerceOrderId, "beauty", orderId, walletPayments);
  return commerceOrderId;
}

export async function syncCommerceOrderPayments(
  conn: DbConn,
  source: CommerceSource,
  orderIds: number[]
): Promise<void> {
  const ids = [...new Set(orderIds.map(toInt).filter((id) => id > 0))];
  for (const orderId of ids) {
    if (source === "miban") await recordMibanOrderInCommerce(conn, orderId);
    else if (source === "beauty") await recordBeautyOrderInCommerce(conn, orderId);
    else await recordWangkaOrderInCommerce(conn, orderId);
  }
}

export async function syncCommerceOrderStatus(
  conn: DbConn,
  source: CommerceSource,
  sourceOrderId: number,
  sourceStatus: string,
  patch?: {
    trackingNo?: string;
    trackingCompany?: string;
    walletDeductCny?: number;
    walletDeductUsdt?: number;
    shippedAt?: any;
    completedAt?: any;
    cancelledAt?: any;
    actorUserId?: number;
  }
): Promise<void> {
  const [rows] = await conn.execute(
    `SELECT id, status FROM commerce_orders WHERE source=? AND source_order_id=? LIMIT 1`,
    [source, sourceOrderId]
  );
  const current = (rows as any[])[0];
  if (!current) {
    if (source === "miban") await recordMibanOrderInCommerce(conn, sourceOrderId);
    else if (source === "beauty") await recordBeautyOrderInCommerce(conn, sourceOrderId);
    else await recordWangkaOrderInCommerce(conn, sourceOrderId);
    return;
  }
  const normalizedStatus = normalizeStatus(source, sourceStatus);
  const sets = ["status=?", "source_status=?", "updated_at=NOW()"];
  const params: any[] = [normalizedStatus, sourceStatus];
  if (patch?.trackingNo !== undefined) { sets.push("tracking_no=?"); params.push(patch.trackingNo || null); }
  if (patch?.trackingCompany !== undefined) { sets.push("tracking_company=?"); params.push(patch.trackingCompany || null); }
  if (patch?.walletDeductCny !== undefined) { sets.push("wallet_deduct_cny=?"); params.push(patch.walletDeductCny); }
  if (patch?.walletDeductUsdt !== undefined) { sets.push("wallet_deduct_usdt=?"); params.push(patch.walletDeductUsdt); }
  if (patch?.shippedAt !== undefined) { sets.push("shipped_at=?"); params.push(patch.shippedAt || null); }
  if (patch?.completedAt !== undefined) { sets.push("completed_at=?"); params.push(patch.completedAt || null); }
  if (patch?.cancelledAt !== undefined) { sets.push("cancelled_at=?"); params.push(patch.cancelledAt || null); }
  if (normalizedStatus === "cancelled") sets.push("cancelled_at=COALESCE(cancelled_at, NOW())");
  params.push(toInt(current.id));
  await conn.execute(`UPDATE commerce_orders SET ${sets.join(", ")} WHERE id=?`, params);
  if (["cancelled", "shipped", "delivered"].includes(normalizedStatus)) {
    await conn.execute(
      `UPDATE commerce_inventory_reservations SET status=?, updated_at=NOW() WHERE commerce_order_id=?`,
      [normalizedStatus === "cancelled" ? "released" : "deducted", toInt(current.id)]
    );
  }
  if (String(current.status) !== normalizedStatus) {
    await recordEvent(conn, toInt(current.id), "status_changed", String(current.status), normalizedStatus, patch?.actorUserId, {
      source,
      sourceOrderId,
      sourceStatus,
    });
  }
}

export async function backfillCommerceOrders(connection?: DbConn): Promise<{ miban: number; wangka: number; beauty: number }> {
  const conn = connection ?? await getDbConnection();
  if (!conn) throw new Error("统一订单中心数据库连接不可用");
  const ownsConnection = !connection;
  try {
    await ensureCommerceSchemaOn(conn);
    const [mibanRows] = await conn.execute(
      `SELECT o.id FROM miban_orders o
       LEFT JOIN commerce_orders c ON c.source='miban' AND c.source_order_id=o.id
       WHERE c.id IS NULL ORDER BY o.id ASC LIMIT 20000`
    );
    let miban = 0;
    for (const row of Array.isArray(mibanRows) ? mibanRows : []) {
      try {
        await recordMibanOrderInCommerce(conn, toInt((row as any).id));
        miban += 1;
      } catch (error: any) {
        console.warn(`[Commerce] miban backfill skipped #${(row as any).id}:`, error?.message || error);
      }
    }
    const [wangkaRows] = await conn.execute(
      `SELECT o.id FROM wangka_orders o
       LEFT JOIN commerce_orders c ON c.source='wangka' AND c.source_order_id=o.id
       WHERE c.id IS NULL ORDER BY o.id ASC LIMIT 20000`
    );
    let wangka = 0;
    for (const row of Array.isArray(wangkaRows) ? wangkaRows : []) {
      try {
        await recordWangkaOrderInCommerce(conn, toInt((row as any).id));
        wangka += 1;
      } catch (error: any) {
        console.warn(`[Commerce] wangka backfill skipped #${(row as any).id}:`, error?.message || error);
      }
    }
    let beauty = 0;
    try {
      const [beautyRows] = await conn.execute(
        `SELECT o.id FROM beauty_orders o
         LEFT JOIN commerce_orders c ON c.source='beauty' AND c.source_order_id=o.id
         WHERE c.id IS NULL ORDER BY o.id ASC LIMIT 20000`
      );
      for (const row of Array.isArray(beautyRows) ? beautyRows : []) {
        try {
          await recordBeautyOrderInCommerce(conn, toInt((row as any).id));
          beauty += 1;
        } catch (error: any) {
          console.warn(`[Commerce] beauty backfill skipped #${(row as any).id}:`, error?.message || error);
        }
      }
    } catch (error: any) {
      if (!isMissingTableError(error)) throw error;
    }
    await conn.execute(
      `INSERT IGNORE INTO commerce_settlements
        (store_id, commerce_order_id, gross_cny, platform_fee_cny, store_net_cny, status)
       SELECT store_id, id, total_cny, 0, total_cny, 'pending'
       FROM commerce_orders WHERE status='delivered'`
    );
    await conn.execute(
      `UPDATE commerce_orders co JOIN commerce_stores s ON s.store_key=co.source
          SET co.seller_store_id=COALESCE(co.seller_store_id, s.id),
              co.merchant_store_id=COALESCE(co.merchant_store_id, co.store_id)
        WHERE co.seller_store_id IS NULL OR co.merchant_store_id IS NULL`
    );
    return { miban, wangka, beauty };
  } finally {
    if (ownsConnection) {
      try { await conn.end(); } catch {}
    }
  }
}

export function commerceLegacyUrl(source: string, sourceOrderId: number): string {
  if (source === "wangka") return `/p/proj_cg22u3/admin?tab=orders&orderId=${sourceOrderId}`;
  if (source === "beauty") return `/beauty/admin/orders?orderId=${sourceOrderId}`;
  return `/p/proj_hzxm2t/admin?tab=orders&orderId=${sourceOrderId}`;
}

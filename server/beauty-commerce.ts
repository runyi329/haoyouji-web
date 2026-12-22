/**
 * 奢贝美容院（设备版）统一商城订单。
 *
 * 商品来自统一商品主档（beauty-commerce-products.ts），资金走全局钱包（beauty-wallet-payment.ts），
 * 订单继续写 beauty_orders / beauty_order_items（保留历史数据），并在同一事务内同步到
 * 统一订单中心 commerce_orders（source='beauty'），米伴后台“统一订单”按门店查看。
 *
 * 状态：pending 待付款 / paid 已付款待发货 / shipped 已发货 / completed 已完成 / cancelled 已取消。
 * refund_requested：用户申请撤销，等待门店处理（通过=撤销退款，拒绝=恢复待发货）。
 * 取消与撤销：未发货订单可取消，已付款的按原币原路退回钱包；已取消订单可删除（软删除）。
 * 库存：下单扣减、撤销回补都写 miban_limited_stock_movements，与米伴、旺咔共用同一份库存流水。
 */
import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import {
  BEAUTY_BRAND_KEY,
  ensureBeautyCommerceCatalog,
  readBeautySellableSku,
} from "./beauty-commerce-products";
import {
  debitBeautyWalletPayment,
  ensureBeautyWalletCryptoInfrastructure,
  ensureBeautyWalletPaymentInfrastructure,
  readBeautyOrderWalletPayments,
  refundBeautyWalletPayment,
} from "./beauty-wallet-payment";
import { recordBeautyOrderInCommerce } from "./commerce-orders";
import { prepareMibanWalletPayment } from "./miban-wallet-payment-service";

type DbConn = any;
const rowsOf = (rows: any): any[] => (Array.isArray(rows) ? rows : []);
const int = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;
const money = (value: number) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const BEAUTY_ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "待付款",
  paid: "待发货",
  refund_requested: "撤销申请中",
  shipped: "已发货",
  completed: "已完成",
  cancelled: "已取消",
};

const BEAUTY_STATUS_ENUM_SQL = "ENUM('pending','paid','shipped','completed','cancelled','refund_requested') NOT NULL DEFAULT 'pending'";

let schemaPromise: Promise<void> | null = null;

async function isMissingTableError(error: any): Promise<boolean> {
  return Boolean(error) && (error.code === "ER_NO_SUCH_TABLE" || error.errno === 1146);
}

/** 库存流水：与米伴、旺咔同一张表，唯一键 (event_type, order_id, product_key, sku_id)，重复写入忽略。 */
async function recordBeautyStockMovement(
  conn: DbConn,
  input: {
    productKey: string;
    skuId: string;
    eventType: string;
    delta: number;
    before: number;
    after: number;
    orderId?: number | null;
    operatorUserId?: number | null;
    note?: string | null;
  }
) {
  try {
    await conn.execute(
      `INSERT IGNORE INTO miban_limited_stock_movements
         (product_key, sku_id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.productKey,
        input.skuId,
        input.eventType,
        input.delta,
        input.before,
        input.after,
        input.orderId ?? null,
        input.operatorUserId ?? null,
        (input.note || "").slice(0, 500) || null,
      ]
    );
  } catch (error) {
    if (!(await isMissingTableError(error))) throw error;
  }
}

async function columnExists(conn: DbConn, table: string, column: string): Promise<boolean> {
  const [result] = await conn.execute(
    `SELECT 1 FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=? LIMIT 1`,
    [table, column]
  );
  return rowsOf(result).length > 0;
}

async function addColumn(conn: DbConn, table: string, column: string, definition: string) {
  if (await columnExists(conn, table, column)) return;
  await conn.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

/** 旧开发库里购物车列曾为蛇形命名；线上为驼峰列。统一为重命名为驼峰，避免两套结构。 */
async function renameColumnIfPresent(conn: DbConn, table: string, from: string, to: string, definition: string) {
  if (!(await columnExists(conn, table, from)) || (await columnExists(conn, table, to))) return;
  await conn.execute(`ALTER TABLE ${table} CHANGE COLUMN ${from} ${to} ${definition}`);
}

async function ensureTables(conn: DbConn) {
  await conn.execute(`CREATE TABLE IF NOT EXISTS beauty_orders (
    id INT NOT NULL AUTO_INCREMENT,
    userId INT NOT NULL,
    orderNumber VARCHAR(50) NOT NULL,
    totalAmount DECIMAL(10,2) NOT NULL,
    status ENUM('pending','paid','shipped','completed','cancelled') NOT NULL DEFAULT 'pending',
    shippingAddress TEXT NULL,
    notes TEXT NULL,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY orderNumber (orderNumber),
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await conn.execute(`CREATE TABLE IF NOT EXISTS beauty_order_items (
    id INT NOT NULL AUTO_INCREMENT,
    orderId INT NOT NULL,
    productId INT NOT NULL DEFAULT 0,
    productName VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    quantity INT NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await conn.execute(`CREATE TABLE IF NOT EXISTS beauty_cart_items (
    id INT NOT NULL AUTO_INCREMENT,
    userId INT NOT NULL,
    productId INT NOT NULL DEFAULT 0,
    productName VARCHAR(200) NOT NULL DEFAULT '',
    productPrice DECIMAL(10,2) NOT NULL DEFAULT 0,
    productImageUrl VARCHAR(500) NULL,
    quantity INT NOT NULL DEFAULT 1,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await addColumn(conn, "beauty_orders", "receiver_name", "VARCHAR(60) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_orders", "receiver_phone", "VARCHAR(30) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_orders", "total_usdt", "DECIMAL(36,18) NULL");
  await addColumn(conn, "beauty_orders", "usdt_cny_rate", "DECIMAL(36,18) NULL");
  await addColumn(conn, "beauty_orders", "buyer_note", "VARCHAR(500) NULL");
  await addColumn(conn, "beauty_orders", "paid_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "shipped_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "completed_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "cancelled_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "deleted_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "tracking_no", "VARCHAR(80) NULL");
  await addColumn(conn, "beauty_orders", "tracking_company", "VARCHAR(60) NULL");
  await addColumn(conn, "beauty_orders", "admin_note", "VARCHAR(500) NULL");
  await addColumn(conn, "beauty_orders", "cancel_reason", "VARCHAR(200) NULL");
  await addColumn(conn, "beauty_orders", "refund_reason", "VARCHAR(300) NULL");
  await addColumn(conn, "beauty_orders", "refund_requested_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "refund_previous_status", "VARCHAR(24) NULL");
  await addColumn(conn, "beauty_orders", "refund_handled_at", "DATETIME NULL");
  await addColumn(conn, "beauty_orders", "refund_handled_by", "INT NULL");
  await addColumn(conn, "beauty_orders", "refund_admin_note", "VARCHAR(500) NULL");
  const [statusColumnRows] = await conn.execute(
    `SELECT COLUMN_TYPE FROM information_schema.columns
      WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='beauty_orders' AND COLUMN_NAME='status' LIMIT 1`
  );
  const statusType = String((rowsOf(statusColumnRows)[0] as any)?.COLUMN_TYPE || "").toLowerCase();
  if (statusType && !statusType.includes("refund_requested")) {
    await conn.execute(`ALTER TABLE beauty_orders MODIFY COLUMN status ${BEAUTY_STATUS_ENUM_SQL}`);
  }
  await addColumn(conn, "beauty_order_items", "product_key", "VARCHAR(80) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_order_items", "sku_id", "VARCHAR(80) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_order_items", "sku_name", "VARCHAR(200) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_order_items", "image_url", "VARCHAR(500) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_cart_items", "product_key", "VARCHAR(80) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_cart_items", "sku_id", "VARCHAR(80) NOT NULL DEFAULT ''");
  await renameColumnIfPresent(conn, "beauty_cart_items", "product_name", "productName", "VARCHAR(200) NOT NULL DEFAULT ''");
  await renameColumnIfPresent(conn, "beauty_cart_items", "product_price", "productPrice", "DECIMAL(10,2) NOT NULL DEFAULT 0");
  await renameColumnIfPresent(conn, "beauty_cart_items", "product_image_url", "productImageUrl", "VARCHAR(500) NULL");
  await addColumn(conn, "beauty_cart_items", "productName", "VARCHAR(200) NOT NULL DEFAULT ''");
  await addColumn(conn, "beauty_cart_items", "productPrice", "DECIMAL(10,2) NOT NULL DEFAULT 0");
  await addColumn(conn, "beauty_cart_items", "productImageUrl", "VARCHAR(500) NULL");
}

/** 订单链路所需的全部结构；在资金事务外调用。 */
export async function ensureBeautyCommerceTables(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接失败，无法初始化奢贝订单");
      try {
        await ensureBeautyCommerceCatalog(conn);
        await ensureBeautyWalletPaymentInfrastructure();
        await ensureTables(conn);
      } finally {
        try { await conn.end(); } catch { /* ignore */ }
      }
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

function orderNo(): string {
  const now = new Date();
  const stamp = new Date(now.getTime() + 8 * 3600 * 1000).toISOString().replace(/\D/g, "").slice(2, 14);
  const rand = crypto.randomInt(1000, 9999);
  return `SB${stamp}${rand}`;
}

export type BeautyOrderLine = {
  productKey: string;
  skuId: string;
  productId: number;
  productName: string;
  skuName: string;
  imageUrl: string;
  priceCny: number;
  qty: number;
  subtotalCny: number;
};

/** 规格描述：与商品名相同的部分不重复展示。 */
function skuDisplayName(master: any, sku: any): string {
  const title = String(master?.title || "").trim();
  const parts = [String(sku?.name || "").trim(), String(sku?.spec || "").trim()]
    .filter((part) => part && part !== title);
  return [...new Set(parts)].join(" · ").slice(0, 200);
}

async function buildOrderLines(conn: DbConn, items: Array<{ productKey: string; skuId: string; qty: number }>): Promise<BeautyOrderLine[]> {
  if (!items.length) throw new TRPCError({ code: "BAD_REQUEST", message: "请选择要购买的商品" });
  const merged = new Map<string, { productKey: string; skuId: string; qty: number }>();
  for (const item of items) {
    const key = `${item.productKey}:${item.skuId}`;
    const prev = merged.get(key);
    merged.set(key, { ...item, qty: (prev?.qty || 0) + item.qty });
  }
  const lines: BeautyOrderLine[] = [];
  for (const item of merged.values()) {
    const sellable = await readBeautySellableSku(conn, item.productKey, item.skuId);
    if (!sellable) throw new TRPCError({ code: "BAD_REQUEST", message: "部分商品已下架，请刷新后重新选择" });
    if (item.qty < 1 || item.qty > sellable.maxPurchaseQty) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `${sellable.master.title} 每单最多购买 ${sellable.maxPurchaseQty} 件` });
    }
    lines.push({
      productKey: item.productKey,
      skuId: item.skuId,
      productId: int(sellable.master.id),
      productName: String(sellable.master.title || "商品").slice(0, 100),
      skuName: skuDisplayName(sellable.master, sellable.sku),
      imageUrl: String(sellable.sku.image_url || sellable.master.image_url || ""),
      priceCny: sellable.priceCny,
      qty: item.qty,
      subtotalCny: money(sellable.priceCny * item.qty),
    });
  }
  return lines;
}

export async function createBeautyOrder(params: {
  userId: number;
  items: Array<{ productKey: string; skuId: string; qty: number }>;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  buyerNote?: string;
  paymentAssets?: Array<{ assetCode: string; amount: string }>;
  paymentQuoteToken?: string;
}) {
  const usingWallet = Boolean(params.paymentAssets?.length || params.paymentQuoteToken);
  if (usingWallet) {
    await ensureBeautyWalletPaymentInfrastructure();
    await ensureBeautyWalletCryptoInfrastructure((params.paymentAssets || []).map((row) => row.assetCode));
  }
  await ensureBeautyCommerceTables();

  const readConn = await getDbConnection();
  if (!readConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let lines: BeautyOrderLine[];
  try {
    lines = await buildOrderLines(readConn, params.items);
  } finally {
    try { await readConn.end(); } catch { /* ignore */ }
  }
  const totalCny = money(lines.reduce((sum, line) => sum + line.subtotalCny, 0));
  const payment = prepareMibanWalletPayment({
    userId: params.userId,
    totalCny,
    paymentAssets: params.paymentAssets,
    paymentQuoteToken: params.paymentQuoteToken,
  });
  if (!payment) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "请选择钱包支付方式后重试" });
  }
  const totalUsdt = payment.usdtCnyRate
    ? (totalCny / Number(payment.usdtCnyRate)).toFixed(6)
    : null;
  const shippingAddress = [params.receiverName, params.receiverPhone, params.receiverAddress].filter(Boolean).join(" ").slice(0, 2000);

  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const no = orderNo();
    const [result] = await conn.execute(
      `INSERT INTO beauty_orders
        (orderNumber, userId, status, totalAmount, total_usdt, usdt_cny_rate,
         receiver_name, receiver_phone, shippingAddress, buyer_note, paid_at)
       VALUES (?, ?, 'paid', ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        no,
        params.userId,
        totalCny,
        totalUsdt,
        payment.usdtCnyRate || null,
        params.receiverName,
        params.receiverPhone,
        shippingAddress,
        params.buyerNote || null,
      ]
    );
    const orderId = int((result as any).insertId);
    for (const line of lines) {
      const [stockRows] = await conn.execute(
        "SELECT stock_qty, is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE",
        [line.productKey, line.skuId]
      );
      const stock = rowsOf(stockRows)[0];
      if (!stock || int(stock.is_active) !== 1 || int(stock.stock_qty) < line.qty) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `${line.productName} 库存不足，请调整数量` });
      }
      const beforeQty = int(stock.stock_qty);
      await conn.execute(
        "UPDATE miban_limited_sku_state SET stock_qty = stock_qty - ? WHERE product_key=? AND sku_id=?",
        [line.qty, line.productKey, line.skuId]
      );
      await recordBeautyStockMovement(conn, {
        productKey: line.productKey,
        skuId: line.skuId,
        eventType: "beauty_order_deduct",
        delta: -line.qty,
        before: beforeQty,
        after: beforeQty - line.qty,
        orderId,
        operatorUserId: params.userId,
        note: `奢贝订单 ${no} 下单扣减`,
      });
      await conn.execute(
        `INSERT INTO beauty_order_items
          (orderId, productId, product_key, sku_id, productName, sku_name, image_url, price, quantity, subtotal)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, line.productId, line.productKey, line.skuId, line.productName, line.skuName, line.imageUrl, line.priceCny, line.qty, line.subtotalCny]
      );
      await conn.execute(
        `DELETE FROM beauty_cart_items WHERE userId=? AND product_key=? AND sku_id=?`,
        [params.userId, line.productKey, line.skuId]
      );
    }
    await debitBeautyWalletPayment({
      transaction: conn,
      userId: params.userId,
      payment,
      orderId,
      orderNo: no,
    });
    await recordBeautyOrderInCommerce(conn, orderId);
    await conn.commit();
    return {
      id: orderId,
      orderNo: no,
      totalCny,
      totalUsdt,
      walletPayments: payment.deductions,
    };
  } catch (error) {
    if (started) {
      try { await conn.rollback(); } catch { /* 保留原始错误 */ }
    }
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** 取消或撤销：未发货订单可按原币退回钱包并回补库存；已取消订单直接返回。 */
export async function cancelBeautyOrder(params: {
  orderId: number;
  actorUserId: number;
  requireOwner?: number;
  reason?: string;
}): Promise<{ status: string; refunded: Array<{ assetCode: string; amount: string }> }> {
  await ensureBeautyCommerceTables();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const [orderRows] = await conn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1 FOR UPDATE", [params.orderId]);
    const order = rowsOf(orderRows)[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (params.requireOwner && int(order.userId) !== params.requireOwner) {
      throw new TRPCError({ code: "FORBIDDEN", message: "无权操作此订单" });
    }
    const status = String(order.status);
    if (status === "cancelled") {
      await conn.commit();
      return { status, refunded: [] };
    }
    if (status === "shipped" || status === "completed") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "订单已发货，无法取消，请联系客服处理" });
    }
    if (status !== "paid" && status !== "refund_requested") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "当前订单状态不能撤销" });
    }
    // 单表 UPDATE 的 SET 子句从左到右求值，status 赋值后无法再用旧状态判断，
    // 因此这里先在 JS 中确定是否撤销申请，取消原因优先保留用户申请时的原因。
    const fromRequest = status === "refund_requested";
    const adminReason = (params.reason || "").slice(0, 500) || null;
    const cancelReason = fromRequest
      ? String(order.refund_reason || params.reason || "").slice(0, 200) || null
      : (params.reason || "").slice(0, 200) || null;
    const refunded = await refundBeautyWalletPayment({
      transaction: conn,
      order: { id: int(order.id), userId: int(order.userId), orderNo: String(order.orderNumber) },
      actorUserId: params.actorUserId,
    });
    const [itemRows] = await conn.execute(
      "SELECT product_key, sku_id, quantity FROM beauty_order_items WHERE orderId=?",
      [params.orderId]
    );
    for (const item of rowsOf(itemRows)) {
      if (!item.product_key || !item.sku_id) continue;
      const [stateRows] = await conn.execute(
        "SELECT stock_qty FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE",
        [String(item.product_key), String(item.sku_id)]
      );
      const beforeQty = int((rowsOf(stateRows)[0] as any)?.stock_qty);
      await conn.execute(
        `UPDATE miban_limited_sku_state SET stock_qty = stock_qty + ? WHERE product_key=? AND sku_id=?`,
        [int(item.quantity), String(item.product_key), String(item.sku_id)]
      );
      await recordBeautyStockMovement(conn, {
        productKey: String(item.product_key),
        skuId: String(item.sku_id),
        eventType: "beauty_order_restore",
        delta: int(item.quantity),
        before: beforeQty,
        after: beforeQty + int(item.quantity),
        orderId: params.orderId,
        operatorUserId: params.actorUserId,
        note: `奢贝订单 ${String(order.orderNumber || "")} 撤销回补库存`,
      });
    }
    await conn.execute(
      `UPDATE beauty_orders SET status='cancelled', cancelled_at=NOW(), cancel_reason=?, admin_note=COALESCE(admin_note, ?),
         refund_handled_at=IF(?, NOW(), refund_handled_at),
         refund_handled_by=IF(?, ?, refund_handled_by),
         refund_admin_note=IF(?, COALESCE(refund_admin_note, ?), refund_admin_note)
       WHERE id=?`,
      [
        cancelReason,
        adminReason,
        fromRequest ? 1 : 0,
        fromRequest ? 1 : 0,
        params.actorUserId,
        fromRequest ? 1 : 0,
        adminReason,
        params.orderId,
      ]
    );
    await recordBeautyOrderInCommerce(conn, params.orderId);
    await conn.commit();
    return {
      status: "cancelled",
      refunded: refunded.map((row) => ({ assetCode: row.assetCode, amount: row.amount })),
    };
  } catch (error) {
    if (started) {
      try { await conn.rollback(); } catch { /* 保留原始错误 */ }
    }
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** 用户申请撤销：仅已付款待发货订单；门店审核通过后原币退款并回补库存。 */
export async function requestBeautyOrderCancel(params: {
  orderId: number;
  userId: number;
  reason: string;
}): Promise<{ status: string }> {
  await ensureBeautyCommerceTables();
  const reason = String(params.reason || "").trim();
  if (reason.length < 2) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写撤销原因" });
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const [orderRows] = await conn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1 FOR UPDATE", [params.orderId]);
    const order = rowsOf(orderRows)[0];
    if (!order || order.deleted_at) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (int(order.userId) !== params.userId) throw new TRPCError({ code: "FORBIDDEN", message: "无权操作此订单" });
    const status = String(order.status);
    if (status === "refund_requested") {
      await conn.commit();
      return { status };
    }
    if (status !== "paid") throw new TRPCError({ code: "BAD_REQUEST", message: "只有待发货订单可以申请撤销" });
    await conn.execute(
      `UPDATE beauty_orders SET status='refund_requested', refund_reason=?, refund_requested_at=NOW(),
         refund_previous_status='paid', refund_handled_at=NULL, refund_handled_by=NULL, refund_admin_note=NULL
       WHERE id=?`,
      [reason.slice(0, 300), params.orderId]
    );
    await recordBeautyOrderInCommerce(conn, params.orderId);
    await conn.commit();
    return { status: "refund_requested" };
  } catch (error) {
    if (started) {
      try { await conn.rollback(); } catch { /* 保留原始错误 */ }
    }
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** 门店处理撤销申请：通过=原币退款、回补库存、订单取消；拒绝=恢复待发货。 */
export async function reviewBeautyOrderCancel(params: {
  orderId: number;
  actorUserId: number;
  approve: boolean;
  note?: string;
}): Promise<{ status: string; refunded: Array<{ assetCode: string; amount: string }> }> {
  await ensureBeautyCommerceTables();
  const readConn = await getDbConnection();
  if (!readConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let order: any;
  try {
    const [rows] = await readConn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1", [params.orderId]);
    order = rowsOf(rows)[0];
  } finally {
    try { await readConn.end(); } catch { /* ignore */ }
  }
  if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
  if (String(order.status) !== "refund_requested") {
    throw new TRPCError({ code: "BAD_REQUEST", message: "该订单没有待处理的撤销申请" });
  }
  if (params.approve) {
    const result = await cancelBeautyOrder({
      orderId: params.orderId,
      actorUserId: params.actorUserId,
      reason: params.note?.trim() || "门店同意撤销申请",
    });
    return result;
  }
  const restore = String(order.refund_previous_status || "paid") === "pending" ? "pending" : "paid";
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const [orderRows] = await conn.execute("SELECT status FROM beauty_orders WHERE id=? LIMIT 1 FOR UPDATE", [params.orderId]);
    if (String((rowsOf(orderRows)[0] as any)?.status) !== "refund_requested") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "申请状态已变化，请刷新后重试" });
    }
    await conn.execute(
      `UPDATE beauty_orders SET status=?, refund_handled_at=NOW(), refund_handled_by=?, refund_admin_note=? WHERE id=?`,
      [restore, params.actorUserId, (params.note || "").trim().slice(0, 500) || null, params.orderId]
    );
    await recordBeautyOrderInCommerce(conn, params.orderId);
    await conn.commit();
    return { status: restore, refunded: [] };
  } catch (error) {
    if (started) {
      try { await conn.rollback(); } catch { /* 保留原始错误 */ }
    }
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** 发货：仅已付款订单；写物流单号并同步统一订单。 */
export async function shipBeautyOrder(params: {
  orderId: number;
  actorUserId: number;
  trackingNo: string;
  trackingCompany?: string;
}): Promise<{ status: string }> {
  await ensureBeautyCommerceTables();
  if (!params.trackingNo.trim()) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写物流单号" });
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const [orderRows] = await conn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1 FOR UPDATE", [params.orderId]);
    const order = rowsOf(orderRows)[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (String(order.status) !== "paid") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "只有已付款未发货的订单可以发货" });
    }
    await conn.execute(
      "UPDATE beauty_orders SET status='shipped', shipped_at=NOW(), tracking_no=?, tracking_company=? WHERE id=?",
      [params.trackingNo.trim().slice(0, 80), (params.trackingCompany || "").trim().slice(0, 60) || null, params.orderId]
    );
    await recordBeautyOrderInCommerce(conn, params.orderId);
    await conn.commit();
    return { status: "shipped" };
  } catch (error) {
    if (started) {
      try { await conn.rollback(); } catch { /* 保留原始错误 */ }
    }
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** 确认完成：已发货订单由用户或管理员确认收货。 */
export async function completeBeautyOrder(params: { orderId: number; requireOwner?: number }): Promise<{ status: string }> {
  await ensureBeautyCommerceTables();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const [orderRows] = await conn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1 FOR UPDATE", [params.orderId]);
    const order = rowsOf(orderRows)[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (params.requireOwner && int(order.userId) !== params.requireOwner) {
      throw new TRPCError({ code: "FORBIDDEN", message: "无权操作此订单" });
    }
    const status = String(order.status);
    if (status === "completed") {
      await conn.commit();
      return { status };
    }
    if (status !== "shipped") throw new TRPCError({ code: "BAD_REQUEST", message: "订单尚未发货，无法确认完成" });
    await conn.execute("UPDATE beauty_orders SET status='completed', completed_at=NOW() WHERE id=?", [params.orderId]);
    await recordBeautyOrderInCommerce(conn, params.orderId);
    await conn.commit();
    return { status: "completed" };
  } catch (error) {
    if (started) {
      try { await conn.rollback(); } catch { /* 保留原始错误 */ }
    }
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** 删除：只有已取消（已退款）订单可删除，软删除保留统一订单审计。 */
export async function deleteBeautyOrder(params: { orderId: number; requireOwner?: number }): Promise<{ ok: true }> {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  try {
    const [orderRows] = await conn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1", [params.orderId]);
    const order = rowsOf(orderRows)[0];
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (params.requireOwner && int(order.userId) !== params.requireOwner) {
      throw new TRPCError({ code: "FORBIDDEN", message: "无权操作此订单" });
    }
    if (String(order.status) !== "cancelled") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "只有已撤销的订单可以删除" });
    }
    await conn.execute("UPDATE beauty_orders SET deleted_at=NOW() WHERE id=? AND deleted_at IS NULL", [params.orderId]);
    return { ok: true };
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export type BeautyOrderItemView = {
  productKey: string;
  skuId: string;
  productName: string;
  skuName: string;
  imageUrl: string;
  priceCny: number;
  qty: number;
  subtotalCny: number;
};

export type BeautyOrderView = {
  id: number;
  orderNo: string;
  status: string;
  statusLabel: string;
  totalCny: number;
  totalUsdt: string | null;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  buyerNote: string;
  adminNote: string;
  trackingNo: string;
  trackingCompany: string;
  cancelReason: string;
  refundReason: string;
  refundRequestedAt: any;
  refundHandledAt: any;
  refundAdminNote: string;
  createdAt: any;
  paidAt: any;
  shippedAt: any;
  completedAt: any;
  cancelledAt: any;
  items: BeautyOrderItemView[];
  walletPayments: Array<{ assetCode: string; amount: string; cnyValue: string; refunded: boolean }>;
};

function receiverFrom(row: any): { name: string; phone: string; address: string } {
  const name = String(row.receiver_name || "").trim();
  const phone = String(row.receiver_phone || "").trim();
  if (name || phone) {
    // 旧结构只有一个 shippingAddress 文本，下单时写入了"姓名 电话 地址"，展示时剥离前缀。
    let address = String(row.shippingAddress || "").trim();
    for (const prefix of [`${name} ${phone}`, `${name}${phone}`]) {
      if (name && phone && address.startsWith(prefix)) { address = address.slice(prefix.length).trim(); break; }
    }
    return { name, phone, address };
  }
  // 旧订单只存了一行地址文本，尽量拆出姓名与电话。
  const text = String(row.shippingAddress || "").trim();
  const parts = text.split(/\s+/).filter(Boolean);
  const phoneIndex = parts.findIndex((part) => /^[0-9+\-\s]{5,30}$/.test(part));
  if (phoneIndex >= 0) {
    return {
      name: parts.slice(0, phoneIndex).join(""),
      phone: parts[phoneIndex],
      address: parts.slice(phoneIndex + 1).join(""),
    };
  }
  return { name: "", phone: "", address: text };
}

async function assembleOrders(rows: any[]): Promise<BeautyOrderView[]> {
  if (!rows.length) return [];
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取奢贝订单");
  try {
    const ids = rows.map((row) => int(row.id));
    const [itemRows] = await conn.execute(
      `SELECT * FROM beauty_order_items WHERE orderId IN (${ids.map(() => "?").join(",")}) ORDER BY id`,
      ids
    );
    const payments = await readBeautyOrderWalletPayments(ids, conn);
    const itemsByOrder = new Map<number, BeautyOrderItemView[]>();
    for (const item of rowsOf(itemRows)) {
      const list = itemsByOrder.get(int(item.orderId)) || [];
      list.push({
        productKey: String(item.product_key || ""),
        skuId: String(item.sku_id || ""),
        productName: String(item.productName || ""),
        skuName: String(item.sku_name || ""),
        imageUrl: String(item.image_url || ""),
        priceCny: Number(item.price || 0),
        qty: int(item.quantity),
        subtotalCny: Number(item.subtotal || 0),
      });
      itemsByOrder.set(int(item.orderId), list);
    }
    return rows.map((row) => {
      const receiver = receiverFrom(row);
      const status = String(row.status || "pending");
      return {
        id: int(row.id),
        orderNo: String(row.orderNumber || ""),
        status,
        statusLabel: BEAUTY_ORDER_STATUS_LABELS[status] || status,
        totalCny: Number(row.totalAmount || 0),
        totalUsdt: row.total_usdt == null ? null : String(row.total_usdt),
        receiverName: receiver.name,
        receiverPhone: receiver.phone,
        receiverAddress: receiver.address,
        buyerNote: String(row.buyer_note || row.notes || ""),
        adminNote: String(row.admin_note || ""),
        trackingNo: String(row.tracking_no || ""),
        trackingCompany: String(row.tracking_company || ""),
        cancelReason: String(row.cancel_reason || ""),
        refundReason: String(row.refund_reason || ""),
        refundRequestedAt: row.refund_requested_at || null,
        refundHandledAt: row.refund_handled_at || null,
        refundAdminNote: String(row.refund_admin_note || ""),
        createdAt: row.createdAt,
        paidAt: row.paid_at,
        shippedAt: row.shipped_at,
        completedAt: row.completed_at,
        cancelledAt: row.cancelled_at,
        items: itemsByOrder.get(int(row.id)) || [],
        walletPayments: (payments.get(int(row.id)) || []).map((payment) => ({
          assetCode: payment.assetCode,
          amount: payment.amount,
          cnyValue: payment.cnyValue,
          refunded: Boolean(payment.refunded),
        })),
      };
    });
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export async function listBeautyOrdersForUser(userId: number): Promise<BeautyOrderView[]> {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取奢贝订单");
  let rows: any[];
  try {
    [rows] = await conn.execute(
      "SELECT * FROM beauty_orders WHERE userId=? AND deleted_at IS NULL ORDER BY createdAt DESC, id DESC LIMIT 100",
      [userId]
    );
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
  return assembleOrders(rowsOf(rows));
}

export async function listBeautyOrdersForAdmin(filters: { status?: string; search?: string; limit?: number }): Promise<BeautyOrderView[]> {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取奢贝订单");
  const clauses: string[] = ["deleted_at IS NULL"];
  const params: any[] = [];
  if (filters.status && filters.status !== "all") {
    clauses.push("status=?");
    params.push(filters.status);
  }
  if (filters.search) {
    clauses.push("(orderNumber LIKE ? OR receiver_name LIKE ? OR receiver_phone LIKE ? OR tracking_no LIKE ?)");
    const like = `%${filters.search}%`;
    params.push(like, like, like, like);
  }
  const limit = Math.max(1, Math.min(200, filters.limit || 100));
  let rows: any[];
  try {
    [rows] = await conn.execute(
      `SELECT * FROM beauty_orders WHERE ${clauses.join(" AND ")} ORDER BY createdAt DESC, id DESC LIMIT ${limit}`,
      params
    );
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
  return assembleOrders(rowsOf(rows));
}

export async function getBeautyOrder(orderId: number): Promise<BeautyOrderView | null> {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取奢贝订单");
  let rows: any[];
  try {
    [rows] = await conn.execute("SELECT * FROM beauty_orders WHERE id=? LIMIT 1", [orderId]);
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
  const [order] = await assembleOrders(rowsOf(rows));
  return order || null;
}

/** 购物车视图：按统一主档实时取价，已下架商品标记为不可购买。 */
export async function listBeautyCart(userId: number) {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取购物车");
  try {
    const [rows] = await conn.execute(
      "SELECT * FROM beauty_cart_items WHERE userId=? ORDER BY id",
      [userId]
    );
    const cart = rowsOf(rows);
    const items = [] as Array<{
      id: number;
      productKey: string;
      skuId: string;
      quantity: number;
      productName: string;
      productImageUrl: string;
      productSpec: string;
      productPrice: number;
      maxPurchaseQty: number;
      stockQty: number;
      available: boolean;
    }>;
    for (const row of cart) {
      const productKey = String(row.product_key || "");
      const skuId = String(row.sku_id || "");
      if (!productKey || !skuId) {
        items.push({
          id: int(row.id),
          productKey,
          skuId,
          quantity: int(row.quantity),
          productName: String(row.productName || ""),
          productImageUrl: String(row.productImageUrl || ""),
          productSpec: "",
          productPrice: Number(row.productPrice || 0),
          maxPurchaseQty: 1,
          stockQty: 0,
          available: false,
        });
        continue;
      }
      const sellable = await readBeautySellableSku(conn, productKey, skuId);
      items.push({
        id: int(row.id),
        productKey,
        skuId,
        quantity: int(row.quantity),
        productName: sellable ? String(sellable.master.title || "") : String(row.productName || ""),
        productImageUrl: sellable ? String(sellable.sku.image_url || sellable.master.image_url || "") : String(row.productImageUrl || ""),
        productSpec: sellable ? skuDisplayName(sellable.master, sellable.sku) : "",
        productPrice: sellable ? sellable.priceCny : Number(row.productPrice || 0),
        maxPurchaseQty: sellable?.maxPurchaseQty || 1,
        stockQty: sellable?.stockQty ?? 0,
        available: Boolean(sellable),
      });
    }
    return items;
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export async function addBeautyCartItem(userId: number, productKey: string, skuId: string, quantity: number) {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  try {
    const sellable = await readBeautySellableSku(conn, productKey, skuId);
    if (!sellable) throw new TRPCError({ code: "BAD_REQUEST", message: "商品已下架" });
    const [existingRows] = await conn.execute(
      "SELECT * FROM beauty_cart_items WHERE userId=? AND product_key=? AND sku_id=? LIMIT 1",
      [userId, productKey, skuId]
    );
    const existing = rowsOf(existingRows)[0];
    const maxQty = Math.min(sellable.maxPurchaseQty, Math.max(1, sellable.stockQty));
    const nextQty = Math.min(maxQty, (existing ? int(existing.quantity) : 0) + Math.max(1, quantity));
    const name = String(sellable.master.title || "").slice(0, 200);
    const image = String(sellable.sku.image_url || sellable.master.image_url || "");
    if (existing) {
      await conn.execute(
        "UPDATE beauty_cart_items SET quantity=?, productName=?, productPrice=?, productImageUrl=? WHERE id=? AND userId=?",
        [nextQty, name, sellable.priceCny, image, int(existing.id), userId]
      );
    } else {
      await conn.execute(
        `INSERT INTO beauty_cart_items (userId, productId, product_key, sku_id, productName, productPrice, productImageUrl, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, int(sellable.master.id), productKey, skuId, name, sellable.priceCny, image, nextQty]
      );
    }
    return { success: true, quantity: nextQty, capped: (existing ? int(existing.quantity) : 0) + quantity > maxQty };
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export async function updateBeautyCartQuantity(userId: number, cartId: number, quantity: number) {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  try {
    const [rows] = await conn.execute("SELECT * FROM beauty_cart_items WHERE id=? AND userId=? LIMIT 1", [cartId, userId]);
    const item = rowsOf(rows)[0];
    if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "购物车商品不存在" });
    let next = Math.max(1, quantity);
    if (item.product_key && item.sku_id) {
      const sellable = await readBeautySellableSku(conn, String(item.product_key), String(item.sku_id));
      if (!sellable) throw new TRPCError({ code: "BAD_REQUEST", message: "商品已下架，请移除" });
      next = Math.min(next, Math.max(1, Math.min(sellable.maxPurchaseQty, sellable.stockQty)));
    }
    await conn.execute("UPDATE beauty_cart_items SET quantity=? WHERE id=? AND userId=?", [next, cartId, userId]);
    return { success: true, quantity: next };
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export async function removeBeautyCartItem(userId: number, cartId: number) {
  await ensureBeautyCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  try {
    await conn.execute("DELETE FROM beauty_cart_items WHERE id=? AND userId=?", [cartId, userId]);
    return { success: true };
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export async function clearBeautyCart(userId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  try {
    await conn.execute("DELETE FROM beauty_cart_items WHERE userId=?", [userId]);
    return { success: true };
  } finally {
    try { await conn.end(); } catch { /* ignore */ }
  }
}

export { BEAUTY_BRAND_KEY };

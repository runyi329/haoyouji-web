/**
 * 链上安利独立商城订单。
 *
 * 商品与价格来自 shared/amway-products.ts；资金仍走米伴/脉动网同一套全局钱包，
 * 订单与支付快照使用 amway_ 前缀，不混写米伴或旺咔订单。
 */
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import {
  amwayProducts,
  type AmwayProduct,
  type AmwayProductSku,
} from "../shared/amway-products";
import {
  ensureAmwayWalletCryptoInfrastructure,
  ensureAmwayWalletPaymentInfrastructure,
  debitAmwayWalletPayment,
} from "./amway-wallet-payment";
import { prepareMibanWalletPayment } from "./miban-wallet-payment-service";

type DbConn = any;
const rowsOf = (rows: any): any[] => (Array.isArray(rows) ? rows : []);

let schemaPromise: Promise<void> | null = null;

export async function ensureAmwayCommerceTables(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接失败，无法初始化链上安利订单");
      await conn.execute(`CREATE TABLE IF NOT EXISTS amway_orders (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_no VARCHAR(40) NOT NULL,
        user_id INT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'pending_payment',
        total_cny DECIMAL(18,2) NOT NULL,
        total_usdt DECIMAL(36,18) NULL,
        usdt_cny_rate DECIMAL(36,18) NULL,
        receiver_name VARCHAR(60) NOT NULL,
        receiver_phone VARCHAR(30) NOT NULL,
        receiver_address VARCHAR(500) NOT NULL,
        buyer_note VARCHAR(500) NULL,
        paid_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_amway_order_no (order_no),
        KEY idx_amway_order_user (user_id, created_at),
        KEY idx_amway_order_status (status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await conn.execute(`CREATE TABLE IF NOT EXISTS amway_sku_inventory (
        sku_code VARCHAR(40) NOT NULL,
        sku_id VARCHAR(80) NOT NULL,
        stock_qty INT NOT NULL DEFAULT 1000,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (sku_code, sku_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      for (const product of amwayProducts) {
        for (const sku of product.skus.filter((row) => row.active)) {
          await conn.execute(
            "INSERT IGNORE INTO amway_sku_inventory (sku_code, sku_id, stock_qty) VALUES (?, ?, 1000)",
            [product.skuCode, sku.id]
          );
        }
      }
      await conn.execute(`CREATE TABLE IF NOT EXISTS amway_order_items (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        order_id INT UNSIGNED NOT NULL,
        product_key VARCHAR(80) NOT NULL,
        sku_code VARCHAR(40) NOT NULL,
        sku_id VARCHAR(80) NOT NULL,
        product_name VARCHAR(180) NOT NULL,
        sku_name VARCHAR(180) NOT NULL,
        image_url VARCHAR(500) NOT NULL,
        price_cny DECIMAL(18,2) NOT NULL,
        qty INT NOT NULL,
        subtotal_cny DECIMAL(18,2) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_amway_order_items_order (order_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

function money(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function orderNo(): string {
  const now = new Date();
  const stamp = now.toISOString().replace(/\D/g, "").slice(0, 14);
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `AMW${stamp}${rand}`;
}

export function findAmwayProduct(skuCode: string): AmwayProduct | undefined {
  return amwayProducts.find((product) => product.skuCode === skuCode);
}

export function findAmwaySku(product: AmwayProduct, skuId: string): AmwayProductSku | undefined {
  return product.skus.find((sku) => sku.id === skuId && sku.active);
}

export type AmwayOrderLine = {
  productKey: string;
  skuCode: string;
  skuId: string;
  productName: string;
  skuName: string;
  imageUrl: string;
  priceCny: number;
  qty: number;
  subtotalCny: number;
};

export function buildAmwayOrderLines(
  items: Array<{ skuCode: string; skuId: string; qty: number }>
): AmwayOrderLine[] {
  const lines: AmwayOrderLine[] = [];
  for (const item of items) {
    const product = findAmwayProduct(item.skuCode);
    if (!product) throw new TRPCError({ code: "BAD_REQUEST", message: "商品不存在或已下架" });
    const sku = findAmwaySku(product, item.skuId);
    if (!sku) throw new TRPCError({ code: "BAD_REQUEST", message: `${product.shortName} 的规格不可购买` });
    if (item.qty < 1 || item.qty > sku.maxPurchaseQty) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `${product.shortName} 每单最多购买 ${sku.maxPurchaseQty} 件` });
    }
    const priceCny = money(sku.priceCny);
    lines.push({
      productKey: product.key,
      skuCode: product.skuCode,
      skuId: sku.id,
      productName: product.name,
      skuName: sku.name,
      imageUrl: product.listImage ?? product.cardImage,
      priceCny,
      qty: item.qty,
      subtotalCny: money(priceCny * item.qty),
    });
  }
  return lines;
}

export async function createAmwayOrder(params: {
  userId: number;
  items: Array<{ skuCode: string; skuId: string; qty: number }>;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  buyerNote?: string;
  paymentAssets?: Array<{ assetCode: string; amount: string }>;
  paymentQuoteToken?: string;
}) {
  const usingWallet = Boolean(params.paymentAssets?.length || params.paymentQuoteToken);
  if (usingWallet) {
    await ensureAmwayWalletPaymentInfrastructure();
    await ensureAmwayWalletCryptoInfrastructure((params.paymentAssets || []).map((row) => row.assetCode));
  }
  await ensureAmwayCommerceTables();
  const lines = buildAmwayOrderLines(params.items);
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

  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  let started = false;
  try {
    await conn.beginTransaction();
    started = true;
    const no = orderNo();
    const [result] = await conn.execute(
      `INSERT INTO amway_orders
        (order_no, user_id, status, total_cny, total_usdt, usdt_cny_rate,
         receiver_name, receiver_phone, receiver_address, buyer_note, paid_at)
       VALUES (?, ?, 'paid', ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        no,
        params.userId,
        totalCny,
        totalUsdt,
        payment.usdtCnyRate || null,
        params.receiverName,
        params.receiverPhone,
        params.receiverAddress,
        params.buyerNote || null,
      ]
    );
    const orderId = Number((result as any).insertId);
    for (const line of lines) {
      const [stockRows] = await conn.execute(
        "SELECT stock_qty FROM amway_sku_inventory WHERE sku_code = ? AND sku_id = ? LIMIT 1 FOR UPDATE",
        [line.skuCode, line.skuId]
      );
      const stock = rowsOf(stockRows)[0];
      if (!stock || Number(stock.stock_qty) < line.qty) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `${line.productName} 库存不足，请调整数量` });
      }
      await conn.execute(
        "UPDATE amway_sku_inventory SET stock_qty = stock_qty - ? WHERE sku_code = ? AND sku_id = ?",
        [line.qty, line.skuCode, line.skuId]
      );
      await conn.execute(
        `INSERT INTO amway_order_items
          (order_id, product_key, sku_code, sku_id, product_name, sku_name, image_url, price_cny, qty, subtotal_cny)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, line.productKey, line.skuCode, line.skuId, line.productName, line.skuName, line.imageUrl, line.priceCny, line.qty, line.subtotalCny]
      );
    }
    await debitAmwayWalletPayment({
      transaction: conn,
      userId: params.userId,
      payment,
      orderId,
      orderNo: no,
    });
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

export async function listAmwayOrders(userId: number) {
  await ensureAmwayCommerceTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取安利订单");
  const [rows] = await conn.execute(
    `SELECT o.*, i.product_name, i.sku_name, i.image_url, i.qty, i.price_cny, i.subtotal_cny
       FROM amway_orders o
       LEFT JOIN amway_order_items i ON i.order_id = o.id
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC, o.id DESC, i.id ASC
      LIMIT 100`,
    [userId]
  );
  const orders = new Map<number, any>();
  for (const row of rowsOf(rows)) {
    const id = Number(row.id);
    if (!orders.has(id)) {
      orders.set(id, {
        id,
        orderNo: row.order_no,
        status: row.status,
        totalCny: Number(row.total_cny),
        totalUsdt: row.total_usdt === null ? null : String(row.total_usdt),
        createdAt: row.created_at,
        receiverName: row.receiver_name,
        receiverPhone: row.receiver_phone,
        receiverAddress: row.receiver_address,
        items: [],
      });
    }
    if (row.product_name) {
      orders.get(id).items.push({
        productName: row.product_name,
        skuName: row.sku_name,
        imageUrl: row.image_url,
        qty: Number(row.qty),
        priceCny: Number(row.price_cny),
        subtotalCny: Number(row.subtotal_cny),
      });
    }
  }
  return [...orders.values()];
}

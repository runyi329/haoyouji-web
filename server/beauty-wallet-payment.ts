/**
 * 奢贝美容院（设备版）订单的全局智能钱包支付。
 *
 * 与米伴精选、旺咔、链上安利共用同一套用户资金账本（users / af_manual_balances /
 * ai_wallet_asset_balances / ai_wallet_asset_entries / balance_history），奢贝订单使用
 * beauty_ 前缀的独立支付快照表，避免与米伴订单号冲突。扣款、退款都必须在外层订单事务内
 * 执行；本文件不自行提交事务。
 */
import { randomUUID } from "node:crypto";
import { getDbConnection } from "./db";
import { ensureMultiAssetWalletInfrastructure } from "./db-multi-asset-wallet";
import { assertGlobalWalletDebit, fundingUnits } from "./wallet-funding-guard";
import {
  PAYMENT_SCALE,
  normalizeMibanPaymentAssetCode,
  paymentUnitsText,
  type MibanPaymentDeduction,
} from "../shared/miban-wallet-payment";

type DbConn = any;
const rowsOf = (rows: any): any[] => (Array.isArray(rows) ? rows : []);
const isFunding = (code: string) => code === "CNY" || code === "USDT";
const missingTable = (error: any) => (error?.code ?? error?.cause?.code) === "ER_NO_SUCH_TABLE";

let infrastructure: Promise<void> | null = null;

/** 必须在资金事务开始前调用；不在事务内执行 DDL。 */
export async function ensureBeautyWalletPaymentInfrastructure(): Promise<void> {
  if (!infrastructure) {
    infrastructure = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接失败，无法初始化奢贝钱包支付");
      try {
        await conn.execute(`CREATE TABLE IF NOT EXISTS beauty_order_wallet_payments (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          order_id INT NOT NULL,
          user_id INT NOT NULL,
          asset_code VARCHAR(16) NOT NULL,
          amount DECIMAL(36,18) NOT NULL,
          price_cny DECIMAL(36,18) NOT NULL,
          price_usdt DECIMAL(36,18) NOT NULL,
          cny_value DECIMAL(36,18) NOT NULL,
          quoted_at VARCHAR(32) NOT NULL,
          refunded TINYINT(1) NOT NULL DEFAULT 0,
          payment_entry_id BIGINT UNSIGNED NULL,
          refund_entry_id BIGINT UNSIGNED NULL,
          refunded_at DATETIME NULL,
          refunded_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_beauty_order_wallet_asset (order_id, asset_code),
          KEY idx_beauty_wallet_payment_user (user_id, order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS beauty_wallet_payment_quote_uses (
          quote_hash CHAR(64) NOT NULL PRIMARY KEY,
          user_id INT NOT NULL,
          order_id INT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          KEY idx_beauty_wallet_quote_user (user_id, order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      } finally {
        try { await conn.end(); } catch { /* ignore */ }
      }
    })().catch((error) => {
      infrastructure = null;
      throw error;
    });
  }
  return infrastructure;
}

function walletEntryId(value: unknown): string {
  const text = String(value ?? "");
  if (!/^[1-9]\d{0,19}$/.test(text) || (typeof value === "number" && !Number.isSafeInteger(value))) {
    throw new Error("资金流水 ID 精度不可靠，已停止操作");
  }
  return text;
}

function nativeUnits(value: unknown): bigint {
  return fundingUnits(value);
}

function exactText(value: unknown): string {
  return paymentUnitsText(nativeUnits(value));
}

function positiveSnapshot(row: any): MibanPaymentDeduction {
  const assetCode = normalizeMibanPaymentAssetCode(String(row.asset_code));
  const amount = exactText(row.amount);
  const priceCny = exactText(row.price_cny);
  const priceUsdt = exactText(row.price_usdt);
  if (nativeUnits(amount) <= 0n || nativeUnits(priceCny) <= 0n || nativeUnits(priceUsdt) <= 0n) {
    throw new Error("奢贝订单原币支付快照异常，已停止退款");
  }
  return {
    assetCode,
    amount,
    priceCny,
    priceUsdt,
    cnyValue: exactText(row.cny_value),
    refunded: Number(row.refunded) === 1,
  };
}

async function lockOwner(transaction: DbConn, userId: number): Promise<void> {
  if (!transaction || !Number.isSafeInteger(userId) || userId <= 0) throw new Error("钱包资金事务或用户无效");
  const [rows] = await transaction.execute("SELECT id FROM users WHERE id = ? LIMIT 1 FOR UPDATE", [userId]);
  if (!rowsOf(rows)[0]) throw new Error("钱包用户不存在");
}

async function writeFunding(
  transaction: DbConn,
  params: { userId: number; assetCode: string; amount: string; orderId: number; note: string; refund: boolean }
): Promise<string> {
  const [ledgerRows] = await transaction.execute(
    "SELECT ledger_id FROM af_manual_balances WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1",
    [params.userId]
  );
  const ledgerId = rowsOf(ledgerRows)[0]?.ledger_id ?? (params.assetCode === "CNY" ? 37 : 52);
  const signedAmount = params.refund ? params.amount : `-${params.amount}`;
  const note = params.assetCode === "CNY"
    ? `[CNY]${params.note}`
    : `${params.refund ? "[退款]" : "[扣款]"} ${params.note}`;
  const [result] = await transaction.execute(
    "INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, CAST(? AS DECIMAL(36,18)), ?, NOW(), NOW())",
    [ledgerId, params.userId, signedAmount, note]
  );
  const [persistedRows] = await transaction.execute(
    "SELECT amount FROM af_manual_balances WHERE id = ? LIMIT 1 FOR UPDATE",
    [walletEntryId(result.insertId)]
  );
  const persisted = rowsOf(persistedRows)[0];
  if (!persisted || nativeUnits(persisted.amount) !== nativeUnits(signedAmount)) {
    throw new Error("资金账本精度不足，已停止奢贝钱包扣款或退款，请联系管理员核对");
  }
  if (params.assetCode === "USDT") {
    await transaction.execute(
      "INSERT INTO balance_history (user_id, amount, type, currency, related_id, balance, description) VALUES (?, ?, ?, 'USDT', ?, 0, ?)",
      [params.userId, signedAmount, params.refund ? "refund" : "consume", params.orderId, params.note]
    );
  }
  return walletEntryId(result.insertId);
}

async function lockedCryptoBalance(transaction: DbConn, userId: number, assetCode: string) {
  const [rows] = await transaction.execute(
    "SELECT available_balance, frozen_balance FROM ai_wallet_asset_balances WHERE user_id = ? AND asset_code = ? LIMIT 1 FOR UPDATE",
    [userId, assetCode]
  );
  const row = rowsOf(rows)[0];
  if (!row || nativeUnits(row.available_balance) < 0n || nativeUnits(row.frozen_balance) < 0n) {
    throw new Error(`${assetCode}钱包余额或冻结台账异常`);
  }
  return row;
}

async function writeCrypto(
  transaction: DbConn,
  params: { userId: number; assetCode: string; amount: string; orderId: number; actorUserId: number; refund: boolean }
): Promise<string> {
  const signed = params.refund ? params.amount : `-${params.amount}`;
  const [result] = await transaction.execute(
    `UPDATE ai_wallet_asset_balances SET available_balance = available_balance + CAST(? AS DECIMAL(36,18)), updated_at = NOW()
      WHERE user_id = ? AND asset_code = ? AND frozen_balance >= 0
        AND available_balance + CAST(? AS DECIMAL(36,18)) >= 0`,
    [signed, params.userId, params.assetCode, signed]
  );
  if (Number(result.affectedRows) !== 1) throw new Error(`${params.assetCode}可用余额不足；冻结资金不可用于扣款`);
  const balance = await lockedCryptoBalance(transaction, params.userId, params.assetCode);
  const [insert] = await transaction.execute(
    `INSERT INTO ai_wallet_asset_entries
      (entry_no, request_id, user_id, asset_code, amount, balance_after, event_type, note, source_ledger_id, actor_user_id)
      VALUES (?, ?, ?, ?, CAST(? AS DECIMAL(36,18)), ?, ?, ?, 52, ?)`,
    [
      `WKE${randomUUID()}`,
      `beauty_${params.refund ? "refund" : "payment"}_${params.orderId}_${params.assetCode}`,
      params.userId,
      params.assetCode,
      signed,
      String(balance.available_balance),
      params.refund ? "beauty_refund" : "beauty_payment",
      `奢贝订单${params.refund ? "原币退款" : "原币扣款"} #${params.orderId}`,
      params.actorUserId,
    ]
  );
  return walletEntryId(insert.insertId);
}

/** 校验报价有效期、一次性使用、全部币种余额后再扣款；调用方负责提交/回滚。 */
export async function debitBeautyWalletPayment(params: {
  transaction: DbConn;
  userId: number;
  payment: {
    quoteToken: string;
    quotedAt: string;
    expiresAt: string;
    deductions: MibanPaymentDeduction[];
  };
  orderId: number;
  orderNo: string;
}): Promise<void> {
  const { transaction, userId, payment, orderId } = params;
  await lockOwner(transaction, userId);
  if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new Error("奢贝支付订单无效");
  if (Date.now() >= Date.parse(payment.expiresAt)) throw new Error("支付报价已过期，请刷新后重新核对");
  const sorted = [...payment.deductions].sort((a, b) => a.assetCode.localeCompare(b.assetCode));
  if (!sorted.length) throw new Error("支付币种无效");
  let total = 0n;
  const seen = new Set<string>();
  for (const row of sorted) {
    if (seen.has(row.assetCode) || nativeUnits(row.amount) <= 0n) throw new Error("支付币种或币量异常");
    seen.add(row.assetCode);
    if (nativeUnits(row.cnyValue) !== nativeUnits(row.amount) * nativeUnits(row.priceCny) / PAYMENT_SCALE) {
      throw new Error("支付金额折算异常，已停止扣款");
    }
    total += nativeUnits(row.cnyValue);
  }
  if (total <= 0n) throw new Error("支付金额必须大于零");
  const hash = (await import("node:crypto")).createHash("sha256")
    .update(`beauty-payment:${userId}:${payment.quoteToken}`)
    .digest("hex");
  try {
    await transaction.execute(
      "INSERT INTO beauty_wallet_payment_quote_uses (quote_hash, user_id, order_id) VALUES (?, ?, ?)",
      [hash, userId, orderId]
    );
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") throw new Error("该支付报价已成功使用，请查看订单，勿重复支付");
    throw error;
  }
  // 先校验全部币种，任何一项不足都不写账。
  for (const row of sorted) {
    if (isFunding(row.assetCode)) {
      await assertGlobalWalletDebit(transaction, userId, row.assetCode as "CNY" | "USDT", row.amount);
    } else {
      const balance = await lockedCryptoBalance(transaction, userId, row.assetCode);
      if (nativeUnits(row.amount) > nativeUnits(balance.available_balance)) {
        throw new Error(`${row.assetCode}可用余额不足；冻结资金不可用于扣款`);
      }
    }
  }
  const entries = new Map<string, string>();
  for (const row of sorted) {
    const note = `奢贝订单 ${params.orderNo} 余额支付`;
    const entry = isFunding(row.assetCode)
      ? await writeFunding(transaction, {
          userId,
          assetCode: row.assetCode,
          amount: row.amount,
          orderId,
          note,
          refund: false,
        })
      : await writeCrypto(transaction, {
          userId,
          assetCode: row.assetCode,
          amount: row.amount,
          orderId,
          actorUserId: userId,
          refund: false,
        });
    entries.set(row.assetCode, entry);
  }
  for (const row of sorted) {
    await transaction.execute(
      `INSERT INTO beauty_order_wallet_payments
        (order_id, user_id, asset_code, amount, price_cny, price_usdt, cny_value, quoted_at, payment_entry_id)
        VALUES (?, ?, ?, CAST(? AS DECIMAL(36,18)), CAST(? AS DECIMAL(36,18)), CAST(? AS DECIMAL(36,18)), CAST(? AS DECIMAL(36,18)), ?, ?)`,
      [
        orderId,
        userId,
        row.assetCode,
        row.amount,
        row.priceCny,
        row.priceUsdt,
        row.cnyValue,
        payment.quotedAt,
        entries.get(row.assetCode),
      ]
    );
  }
}

/** 只读查询；表尚未创建时按“无钱包支付”处理，其他错误必须抛出。 */
export async function readBeautyOrderWalletPayments(
  orderIds: number[],
  connection?: DbConn
): Promise<Map<number, MibanPaymentDeduction[]>> {
  const result = new Map<number, MibanPaymentDeduction[]>();
  const ids = [...new Set(orderIds)].filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return result;
  const conn = connection ?? (await getDbConnection());
  if (!conn) throw new Error("数据库连接失败，无法读取奢贝钱包支付记录");
  let rows: any;
  try {
    [rows] = await conn.execute(
      `SELECT * FROM beauty_order_wallet_payments WHERE order_id IN (${ids.map(() => "?").join(",")}) ORDER BY order_id, asset_code`,
      ids
    );
  } catch (error: any) {
    if (missingTable(error)) return result;
    throw error;
  }
  for (const row of rowsOf(rows)) {
    const orderId = Number(row.order_id);
    result.set(orderId, [...(result.get(orderId) ?? []), positiveSnapshot(row)]);
  }
  return result;
}

/** 整单退款；调用方必须先锁定订单并确认尚未发货。已退款记录跳过，可安全重试。 */
export async function refundBeautyWalletPayment(params: {
  transaction: DbConn;
  order: { id: number; userId: number; orderNo: string };
  actorUserId: number;
}): Promise<MibanPaymentDeduction[]> {
  const { transaction, order, actorUserId } = params;
  let snapshots: any[] = [];
  try {
    const [rows] = await transaction.execute(
      "SELECT * FROM beauty_order_wallet_payments WHERE order_id = ? ORDER BY asset_code FOR UPDATE",
      [order.id]
    );
    snapshots = rowsOf(rows);
  } catch (error: any) {
    if (!missingTable(error)) throw error;
  }
  const refunded: MibanPaymentDeduction[] = [];
  for (const row of snapshots) {
    if (Number(row.user_id) !== order.userId || ![0, 1].includes(Number(row.refunded))) {
      throw new Error("奢贝原币支付归属或退款状态异常");
    }
    if (Number(row.refunded) === 1) continue;
    const snapshot = positiveSnapshot(row);
    const note = `奢贝订单 ${order.orderNo} 余额退款`;
    const entryId = isFunding(snapshot.assetCode)
      ? await writeFunding(transaction, {
          userId: order.userId,
          assetCode: snapshot.assetCode,
          amount: snapshot.amount,
          orderId: order.id,
          note,
          refund: true,
        })
      : await writeCrypto(transaction, {
          userId: order.userId,
          assetCode: snapshot.assetCode,
          amount: snapshot.amount,
          orderId: order.id,
          actorUserId,
          refund: true,
        });
    await transaction.execute(
      "UPDATE beauty_order_wallet_payments SET refunded=1, refund_entry_id=?, refunded_at=NOW(), refunded_by=? WHERE id=?",
      [entryId, actorUserId, row.id]
    );
    refunded.push(snapshot);
  }
  return refunded;
}

/** 有数字币时确保多资产账本已初始化；必须在事务外调用。 */
export async function ensureBeautyWalletCryptoInfrastructure(assetCodes: string[]): Promise<void> {
  if (assetCodes.some((code) => !isFunding(normalizeMibanPaymentAssetCode(code)))) {
    await ensureMultiAssetWalletInfrastructure();
  }
}

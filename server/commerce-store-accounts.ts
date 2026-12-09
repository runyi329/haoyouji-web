/**
 * 店铺账户：钱属于店铺，不属于某个管理员。
 *
 * 一个店铺一种币种只有一份余额；店铺成员可以查看，只有当前店长（owner_user_id）
 * 能把可用余额提现到自己的个人钱包。提现与店铺扣款、个人钱包入账在同一个事务内，
 * 每笔都有唯一请求号和不可变流水，重复请求不会重复打款。
 */
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { addUserBalance } from "./db-recharge";

type DbConn = any;

export const COMMERCE_STORE_ACCOUNT_ASSET = "CNY";
const AMOUNT_PATTERN = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/;
const REQUEST_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;

export type CommerceStoreAccountEntry = {
  id: number;
  amount: string;
  balanceAfter: string;
  eventType: string;
  commerceOrderId: number | null;
  settlementId: number | null;
  operatorUserId: number | null;
  note: string;
  createdAt: string;
};

export type CommerceStoreAccountSummary = {
  store: {
    id: number;
    storeKey: string;
    name: string;
    ownerUserId: number | null;
    ownerName: string;
  };
  assetCode: string;
  availableBalance: string;
  pendingBalance: string;
  entries: CommerceStoreAccountEntry[];
};

export type CommerceStoreAccountAccess = {
  storeId: number;
  storeKey: string;
  storeName: string;
  ownerUserId: number | null;
  isOwner: boolean;
  isMember: boolean;
};

let infrastructurePromise: Promise<void> | null = null;

function toInt(value: unknown): number {
  return Number.parseInt(String(value ?? 0), 10) || 0;
}

function moneyText(value: unknown): string {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) throw new Error("店铺账户余额异常");
  return number.toFixed(2);
}

export function normalizeCommerceStoreAccountAmount(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!AMOUNT_PATTERN.test(text)) throw new Error("金额格式无效，最多两位小数");
  const number = Number(text);
  if (!Number.isFinite(number) || number <= 0) throw new Error("金额必须大于 0");
  if (number > 10_000_000) throw new Error("单笔金额超出上限");
  return number.toFixed(2);
}

export function normalizeCommerceStoreAccountRequestId(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!REQUEST_PATTERN.test(text)) throw new Error("请求编号无效");
  return `storeacct:${text}`;
}

export function assertCommerceStoreOwnerCanWithdraw(ownerUserId: number | null, actorUserId: number): void {
  if (!ownerUserId || ownerUserId !== actorUserId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "只有当前店长可以提现到自己的钱包" });
  }
}

export async function ensureCommerceStoreAccountInfrastructure(): Promise<void> {
  if (!infrastructurePromise) {
    infrastructurePromise = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接失败");
      try {
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_store_accounts (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          store_id INT NOT NULL,
          asset_code VARCHAR(16) NOT NULL DEFAULT 'CNY',
          available_balance DECIMAL(20,8) NOT NULL DEFAULT 0,
          pending_balance DECIMAL(20,8) NOT NULL DEFAULT 0,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_commerce_store_account (store_id, asset_code),
          KEY idx_commerce_store_account_store (store_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_store_account_entries (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          store_id INT NOT NULL,
          asset_code VARCHAR(16) NOT NULL DEFAULT 'CNY',
          amount DECIMAL(20,8) NOT NULL,
          balance_after DECIMAL(20,8) NOT NULL,
          event_type VARCHAR(32) NOT NULL,
          commerce_order_id BIGINT UNSIGNED NULL,
          settlement_id BIGINT UNSIGNED NULL,
          request_id VARCHAR(96) NOT NULL,
          operator_user_id INT NULL,
          note VARCHAR(500) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_commerce_store_account_entry_request (request_id),
          KEY idx_commerce_store_account_entry (store_id, asset_code, id),
          KEY idx_commerce_store_account_entry_order (commerce_order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        await conn.execute(`CREATE TABLE IF NOT EXISTS commerce_store_account_withdrawals (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          store_id INT NOT NULL,
          user_id INT NOT NULL,
          asset_code VARCHAR(16) NOT NULL DEFAULT 'CNY',
          amount DECIMAL(20,8) NOT NULL,
          status VARCHAR(16) NOT NULL DEFAULT 'completed',
          request_id VARCHAR(96) NOT NULL,
          store_entry_id BIGINT UNSIGNED NULL,
          wallet_balance_after DECIMAL(20,8) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_commerce_store_account_withdrawal_request (request_id),
          KEY idx_commerce_store_account_withdrawal_store (store_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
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

async function ensureAccountRow(conn: DbConn, storeId: number): Promise<void> {
  await conn.execute(
    `INSERT IGNORE INTO commerce_store_accounts (store_id, asset_code, available_balance, pending_balance) VALUES (?, ?, 0, 0)`,
    [storeId, COMMERCE_STORE_ACCOUNT_ASSET]
  );
}

async function readAccountForUpdate(conn: DbConn, storeId: number): Promise<any> {
  const [rows] = await conn.execute(
    `SELECT id, available_balance, pending_balance FROM commerce_store_accounts WHERE store_id=? AND asset_code=? LIMIT 1 FOR UPDATE`,
    [storeId, COMMERCE_STORE_ACCOUNT_ASSET]
  );
  return (rows as any[])[0];
}

export async function getCommerceStoreAccount(storeId: number, limit = 50): Promise<CommerceStoreAccountSummary> {
  await ensureCommerceStoreAccountInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败");
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit) || 50));
  try {
    const [storeRows] = await conn.execute(
      `SELECT s.id, s.store_key, s.name, s.owner_user_id, u.name AS owner_name
       FROM commerce_stores s LEFT JOIN users u ON u.id=s.owner_user_id
       WHERE s.id=? LIMIT 1`,
      [storeId]
    );
    const store = (storeRows as any[])[0];
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "店铺不存在" });
    const [accountRows] = await conn.execute(
      `SELECT available_balance, pending_balance FROM commerce_store_accounts WHERE store_id=? AND asset_code=? LIMIT 1`,
      [storeId, COMMERCE_STORE_ACCOUNT_ASSET]
    );
    const account = (accountRows as any[])[0];
    const [entryRows] = await conn.execute(
      `SELECT id, amount, balance_after, event_type, commerce_order_id, settlement_id, operator_user_id, note,
              DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS created_at_text
       FROM commerce_store_account_entries
       WHERE store_id=? AND asset_code=?
       ORDER BY id DESC LIMIT ${safeLimit}`,
      [storeId, COMMERCE_STORE_ACCOUNT_ASSET]
    );
    return {
      store: {
        id: toInt(store.id),
        storeKey: String(store.store_key || ""),
        name: String(store.name || ""),
        ownerUserId: store.owner_user_id == null ? null : toInt(store.owner_user_id),
        ownerName: String(store.owner_name || ""),
      },
      assetCode: COMMERCE_STORE_ACCOUNT_ASSET,
      availableBalance: moneyText(account?.available_balance),
      pendingBalance: moneyText(account?.pending_balance),
      entries: (Array.isArray(entryRows) ? entryRows : []).map((row: any) => ({
        id: toInt(row.id),
        amount: moneyText(row.amount),
        balanceAfter: moneyText(row.balance_after),
        eventType: String(row.event_type || ""),
        commerceOrderId: row.commerce_order_id == null ? null : toInt(row.commerce_order_id),
        settlementId: row.settlement_id == null ? null : toInt(row.settlement_id),
        operatorUserId: row.operator_user_id == null ? null : toInt(row.operator_user_id),
        note: String(row.note || ""),
        createdAt: String(row.created_at_text || ""),
      })),
    };
  } finally {
    try { await conn.end(); } catch {}
  }
}

export async function getCommerceStoreAccountAccess(conn: DbConn, storeId: number, userId: number): Promise<CommerceStoreAccountAccess | null> {
  const [rows] = await conn.execute(
    `SELECT s.id, s.store_key, s.name, s.owner_user_id,
            EXISTS(SELECT 1 FROM commerce_store_members m WHERE m.store_id=s.id AND m.user_id=? AND m.active=1) AS is_member
     FROM commerce_stores s WHERE s.id=? LIMIT 1`,
    [userId, storeId]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  const ownerUserId = row.owner_user_id == null ? null : toInt(row.owner_user_id);
  return {
    storeId: toInt(row.id),
    storeKey: String(row.store_key || ""),
    storeName: String(row.name || ""),
    ownerUserId,
    isOwner: ownerUserId !== null && ownerUserId === userId,
    isMember: Number(row.is_member) === 1,
  };
}

export async function setCommerceStoreOwner(input: {
  storeId: number;
  ownerUserId: number;
}): Promise<{ storeId: number; ownerUserId: number }> {
  await ensureCommerceStoreAccountInfrastructure();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("数据库连接失败");
  try {
    await conn.beginTransaction();
    const [storeRows] = await conn.execute(
      `SELECT id, name FROM commerce_stores WHERE id=? LIMIT 1 FOR UPDATE`,
      [input.storeId]
    );
    const store = (storeRows as any[])[0];
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "店铺不存在" });
    const [userRows] = await conn.execute(`SELECT id, name FROM users WHERE id=? LIMIT 1`, [input.ownerUserId]);
    if (!(userRows as any[])[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "店长账号不存在" });
    await conn.execute(`UPDATE commerce_stores SET owner_user_id=? WHERE id=?`, [input.ownerUserId, input.storeId]);
    await conn.execute(
      `INSERT INTO commerce_store_members (store_id, user_id, role, active)
       VALUES (?, ?, 'owner', 1)
       ON DUPLICATE KEY UPDATE role='owner', active=1`,
      [input.storeId, input.ownerUserId]
    );
    await conn.execute(
      `UPDATE commerce_store_members SET role='admin' WHERE store_id=? AND user_id<>? AND role='owner'`,
      [input.storeId, input.ownerUserId]
    );
    await conn.commit();
    return { storeId: input.storeId, ownerUserId: input.ownerUserId };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    try { await conn.release?.(); } catch {}
  }
}

export async function creditCommerceStoreAccountInTransaction(conn: DbConn, input: {
  storeId: number;
  amount: string | number;
  requestId: string;
  eventType?: string;
  commerceOrderId?: number | null;
  settlementId?: number | null;
  operatorUserId?: number | null;
  note?: string;
}): Promise<{ entryId: number; balanceAfter: string; alreadyCompleted: boolean }> {
  const amount = normalizeCommerceStoreAccountAmount(input.amount);
  const requestId = normalizeCommerceStoreAccountRequestId(input.requestId);
  const [existingRows] = await conn.execute(
    `SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries WHERE request_id=? LIMIT 1`,
    [requestId]
  );
  const existing = (existingRows as any[])[0];
  if (existing) {
    if (toInt(existing.store_id) !== input.storeId || moneyText(existing.amount) !== amount) {
      throw new TRPCError({ code: "CONFLICT", message: "店铺账户请求号已被其他入账使用" });
    }
    return { entryId: toInt(existing.id), balanceAfter: moneyText(existing.balance_after), alreadyCompleted: true };
  }

  await ensureAccountRow(conn, input.storeId);
  const account = await readAccountForUpdate(conn, input.storeId);
  if (!account) throw new Error("店铺账户不存在");
  await conn.execute(
    `UPDATE commerce_store_accounts SET available_balance = available_balance + CAST(? AS DECIMAL(20,8)) WHERE id=?`,
    [amount, account.id]
  );
  const [balanceRows] = await conn.execute(`SELECT available_balance FROM commerce_store_accounts WHERE id=? LIMIT 1`, [account.id]);
  const balanceAfter = moneyText((balanceRows as any[])[0]?.available_balance);
  const [insert] = await conn.execute(
    `INSERT INTO commerce_store_account_entries
       (store_id, asset_code, amount, balance_after, event_type, commerce_order_id, settlement_id, request_id, operator_user_id, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.storeId, COMMERCE_STORE_ACCOUNT_ASSET, amount, balanceAfter, String(input.eventType || "credit"),
      input.commerceOrderId ?? null, input.settlementId ?? null, requestId, input.operatorUserId ?? null, input.note ?? null]
  );
  return { entryId: toInt((insert as any).insertId), balanceAfter, alreadyCompleted: false };
}

export async function debitCommerceStoreAccountInTransaction(conn: DbConn, input: {
  storeId: number;
  amount: string | number;
  requestId: string;
  eventType?: string;
  commerceOrderId?: number | null;
  settlementId?: number | null;
  operatorUserId?: number | null;
  note?: string;
  allowNegative?: boolean;
}): Promise<{ entryId: number; balanceAfter: string; alreadyCompleted: boolean }> {
  const amount = normalizeCommerceStoreAccountAmount(input.amount);
  const requestId = normalizeCommerceStoreAccountRequestId(input.requestId);
  const [existingRows] = await conn.execute(
    `SELECT id, store_id, amount, balance_after FROM commerce_store_account_entries WHERE request_id=? LIMIT 1`,
    [requestId]
  );
  const existing = (existingRows as any[])[0];
  if (existing) {
    if (toInt(existing.store_id) !== input.storeId || moneyText(existing.amount) !== amount) {
      throw new TRPCError({ code: "CONFLICT", message: "店铺账户请求号已被其他扣款使用" });
    }
    return { entryId: toInt(existing.id), balanceAfter: moneyText(existing.balance_after), alreadyCompleted: true };
  }

  await ensureAccountRow(conn, input.storeId);
  const account = await readAccountForUpdate(conn, input.storeId);
  if (!account) throw new Error("店铺账户不存在");
  const [update] = await conn.execute(
    `UPDATE commerce_store_accounts
        SET available_balance = available_balance - CAST(? AS DECIMAL(20,8))
      WHERE id=?${input.allowNegative ? "" : " AND available_balance >= CAST(? AS DECIMAL(20,8))"}`,
    input.allowNegative ? [amount, account.id] : [amount, account.id, amount]
  );
  if (Number((update as any).affectedRows) !== 1) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "店铺账户可用余额不足" });
  }
  const [balanceRows] = await conn.execute(`SELECT available_balance FROM commerce_store_accounts WHERE id=? LIMIT 1`, [account.id]);
  const balanceAfter = moneyText((balanceRows as any[])[0]?.available_balance);
  const [insert] = await conn.execute(
    `INSERT INTO commerce_store_account_entries
       (store_id, asset_code, amount, balance_after, event_type, commerce_order_id, settlement_id, request_id, operator_user_id, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.storeId, COMMERCE_STORE_ACCOUNT_ASSET, `-${amount}`, balanceAfter, String(input.eventType || "debit"),
      input.commerceOrderId ?? null, input.settlementId ?? null, requestId, input.operatorUserId ?? null, input.note ?? null]
  );
  return { entryId: toInt((insert as any).insertId), balanceAfter, alreadyCompleted: false };
}

export async function withdrawCommerceStoreAccount(input: {
  storeId: number;
  actorUserId: number;
  amount: string | number;
  requestId: string;
}): Promise<{
  withdrawalId: number;
  amount: string;
  storeBalance: string;
  personalBalance: string;
  alreadyCompleted: boolean;
}> {
  const amount = normalizeCommerceStoreAccountAmount(input.amount);
  const requestId = normalizeCommerceStoreAccountRequestId(input.requestId);
  await ensureCommerceStoreAccountInfrastructure();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("数据库连接失败");
  try {
    await conn.beginTransaction();
    const [storeRows] = await conn.execute(
      `SELECT id, name, owner_user_id FROM commerce_stores WHERE id=? LIMIT 1 FOR UPDATE`,
      [input.storeId]
    );
    const store = (storeRows as any[])[0];
    if (!store) throw new TRPCError({ code: "NOT_FOUND", message: "店铺不存在" });
    assertCommerceStoreOwnerCanWithdraw(store.owner_user_id == null ? null : toInt(store.owner_user_id), input.actorUserId);

    const [existingRows] = await conn.execute(
      `SELECT id, amount, wallet_balance_after FROM commerce_store_account_withdrawals WHERE request_id=? LIMIT 1`,
      [requestId]
    );
    const existing = (existingRows as any[])[0];
    if (existing) {
      const [accountRows] = await conn.execute(
        `SELECT available_balance FROM commerce_store_accounts WHERE store_id=? AND asset_code=? LIMIT 1`,
        [input.storeId, COMMERCE_STORE_ACCOUNT_ASSET]
      );
      const [userRows] = await conn.execute(`SELECT balance FROM users WHERE id=? LIMIT 1`, [input.actorUserId]);
      await conn.commit();
      return {
        withdrawalId: toInt(existing.id),
        amount: moneyText(existing.amount),
        storeBalance: moneyText((accountRows as any[])[0]?.available_balance),
        personalBalance: moneyText((userRows as any[])[0]?.balance),
        alreadyCompleted: true,
      };
    }

    await ensureAccountRow(conn, input.storeId);
    const account = await readAccountForUpdate(conn, input.storeId);
    if (!account) throw new Error("店铺账户不存在");
    const [update] = await conn.execute(
      `UPDATE commerce_store_accounts
          SET available_balance = available_balance - CAST(? AS DECIMAL(20,8))
        WHERE id=? AND available_balance >= CAST(? AS DECIMAL(20,8))`,
      [amount, account.id, amount]
    );
    if (Number((update as any).affectedRows) !== 1) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "店铺账户可用余额不足" });
    }
    const [balanceRows] = await conn.execute(`SELECT available_balance FROM commerce_store_accounts WHERE id=? LIMIT 1`, [account.id]);
    const storeBalance = moneyText((balanceRows as any[])[0]?.available_balance);
    const [entry] = await conn.execute(
      `INSERT INTO commerce_store_account_entries
         (store_id, asset_code, amount, balance_after, event_type, request_id, operator_user_id, note)
       VALUES (?, ?, ?, ?, 'withdraw', ?, ?, ?)`,
      [input.storeId, COMMERCE_STORE_ACCOUNT_ASSET, `-${amount}`, storeBalance, requestId, input.actorUserId, `店长提现到个人钱包：${String(store.name || "")}`]
    );
    const storeEntryId = toInt((entry as any).insertId);
    const [withdrawal] = await conn.execute(
      `INSERT INTO commerce_store_account_withdrawals
         (store_id, user_id, asset_code, amount, status, request_id, store_entry_id)
       VALUES (?, ?, ?, ?, 'completed', ?, ?)`,
      [input.storeId, input.actorUserId, COMMERCE_STORE_ACCOUNT_ASSET, amount, requestId, storeEntryId]
    );
    const withdrawalId = toInt((withdrawal as any).insertId);
    const personalBalance = await addUserBalance(
      input.actorUserId,
      Number(amount),
      "commission",
      withdrawalId,
      `店铺账户提现：${String(store.name || "")} #${withdrawalId}`,
      52,
      conn
    );
    await conn.execute(
      `UPDATE commerce_store_account_withdrawals SET wallet_balance_after=? WHERE id=?`,
      [moneyText(personalBalance), withdrawalId]
    );
    await conn.commit();
    return {
      withdrawalId,
      amount,
      storeBalance,
      personalBalance: moneyText(personalBalance),
      alreadyCompleted: false,
    };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    try { await conn.release?.(); } catch {}
  }
}

/**
 * 店铺账户：钱属于店铺，不属于某个管理员。
 *
 * 一个店铺一种币种只有一份余额；店铺成员可以查看，店长和店铺管理员都能发起提现，
 * 并选择本店任意一位店长或管理员作为个人钱包收款人。提现与店铺扣款、个人钱包入账
 * 在同一个事务内，每笔都有唯一请求号和不可变流水，重复请求不会重复打款。
 */
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { creditUserCnyBalanceInTransaction } from "./db-recharge";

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

export type CommerceStoreAccountAdmin = {
  userId: number;
  name: string;
  role: string;
  isOwner: boolean;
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
  admins: CommerceStoreAccountAdmin[];
  entries: CommerceStoreAccountEntry[];
};

export type CommerceStoreAccountAccess = {
  storeId: number;
  storeKey: string;
  storeName: string;
  ownerUserId: number | null;
  role: string;
  isOwner: boolean;
  isAdmin: boolean;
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

export function canCommerceStoreAdminWithdraw(role: string | null | undefined, isSuperAdmin = false): boolean {
  return isSuperAdmin || role === "owner" || role === "admin";
}

export function assertCommerceStoreWithdrawalRecipient(role: string | null | undefined): void {
  if (role !== "owner" && role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "收款人必须是本店店长或管理员" });
  }
}

async function ensureWithdrawalColumn(conn: DbConn, column: string, definition: string): Promise<void> {
  const [rows] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.columns
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='commerce_store_account_withdrawals' AND COLUMN_NAME=? LIMIT 1`,
    [column]
  );
  if ((rows as any[])[0]) return;
  await conn.execute(`ALTER TABLE commerce_store_account_withdrawals ADD COLUMN ${column} ${definition}`);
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
          operator_user_id INT NULL,
          recipient_user_id INT NULL,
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
        await ensureWithdrawalColumn(conn, "operator_user_id", "INT NULL AFTER user_id");
        await ensureWithdrawalColumn(conn, "recipient_user_id", "INT NULL AFTER operator_user_id");
        await conn.execute(
          `UPDATE commerce_store_account_withdrawals
              SET recipient_user_id=COALESCE(recipient_user_id, user_id),
                  operator_user_id=COALESCE(operator_user_id, user_id)
            WHERE recipient_user_id IS NULL OR operator_user_id IS NULL`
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
    const [adminRows] = await conn.execute(
      `SELECT m.user_id, m.role, u.name
       FROM commerce_store_members m
       JOIN users u ON u.id=m.user_id
       WHERE m.store_id=? AND m.active=1 AND m.role IN ('owner','admin')
       ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, m.id`,
      [storeId]
    );
    const ownerUserId = store.owner_user_id == null ? null : toInt(store.owner_user_id);
    const admins: CommerceStoreAccountAdmin[] = (Array.isArray(adminRows) ? adminRows : []).map((row: any) => {
      const userId = toInt(row.user_id);
      const isOwner = ownerUserId !== null && userId === ownerUserId;
      return {
        userId,
        name: String(row.name || ""),
        role: isOwner ? "owner" : String(row.role || "admin"),
        isOwner,
      };
    });
    if (ownerUserId && !admins.some((admin) => admin.userId === ownerUserId)) {
      admins.unshift({
        userId: ownerUserId,
        name: String(store.owner_name || ""),
        role: "owner",
        isOwner: true,
      });
    }
    return {
      store: {
        id: toInt(store.id),
        storeKey: String(store.store_key || ""),
        name: String(store.name || ""),
        ownerUserId,
        ownerName: String(store.owner_name || ""),
      },
      assetCode: COMMERCE_STORE_ACCOUNT_ASSET,
      availableBalance: moneyText(account?.available_balance),
      pendingBalance: moneyText(account?.pending_balance),
      admins,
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
            m.role AS member_role, m.active AS member_active
     FROM commerce_stores s
     LEFT JOIN commerce_store_members m ON m.store_id=s.id AND m.user_id=?
     WHERE s.id=? LIMIT 1`,
    [userId, storeId]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  const ownerUserId = row.owner_user_id == null ? null : toInt(row.owner_user_id);
  const isMember = Number(row.member_active) === 1;
  const role = isMember ? String(row.member_role || "") : "";
  return {
    storeId: toInt(row.id),
    storeKey: String(row.store_key || ""),
    storeName: String(row.name || ""),
    ownerUserId,
    role,
    isOwner: ownerUserId !== null && ownerUserId === userId,
    isAdmin: canCommerceStoreAdminWithdraw(role),
    isMember,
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
  recipientUserId?: number;
  actorIsSuperAdmin?: boolean;
  amount: string | number;
  requestId: string;
}): Promise<{
  withdrawalId: number;
  amount: string;
  storeBalance: string;
  personalBalance: string;
  recipientUserId: number;
  recipientName: string;
  operatorUserId: number;
  alreadyCompleted: boolean;
}> {
  const amount = normalizeCommerceStoreAccountAmount(input.amount);
  const requestId = normalizeCommerceStoreAccountRequestId(input.requestId);
  const recipientUserId = input.recipientUserId ?? input.actorUserId;
  if (!Number.isSafeInteger(recipientUserId) || recipientUserId <= 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "收款管理员无效" });
  }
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

    const [actorRows] = await conn.execute(
      `SELECT u.name, m.role
         FROM users u
         LEFT JOIN commerce_store_members m ON m.user_id=u.id AND m.store_id=? AND m.active=1
        WHERE u.id=? LIMIT 1`,
      [input.storeId, input.actorUserId]
    );
    const actor = (actorRows as any[])[0];
    if (!actor) throw new TRPCError({ code: "NOT_FOUND", message: "操作账号不存在" });
    if (!canCommerceStoreAdminWithdraw(actor.role == null ? null : String(actor.role), input.actorIsSuperAdmin)) {
      throw new TRPCError({ code: "FORBIDDEN", message: "只有本店店长或管理员可以发起提现" });
    }
    const actorName = String(actor.name || "");

    const [existingRows] = await conn.execute(
      `SELECT id, amount, wallet_balance_after, user_id, recipient_user_id
         FROM commerce_store_account_withdrawals WHERE request_id=? LIMIT 1`,
      [requestId]
    );
    const existing = (existingRows as any[])[0];
    if (existing) {
      const existingRecipient = toInt(existing.recipient_user_id) || toInt(existing.user_id);
      if (existingRecipient !== recipientUserId || moneyText(existing.amount) !== amount) {
        throw new TRPCError({ code: "CONFLICT", message: "提现请求号已被其他收款人或金额使用" });
      }
      const [accountRows] = await conn.execute(
        `SELECT available_balance FROM commerce_store_accounts WHERE store_id=? AND asset_code=? LIMIT 1`,
        [input.storeId, COMMERCE_STORE_ACCOUNT_ASSET]
      );
      const [userRows] = await conn.execute(
        `SELECT u.name,
                COALESCE(u.cny_balance, 0) + COALESCE((
                  SELECT SUM(m.amount) FROM af_manual_balances m
                   WHERE m.user_id = u.id AND m.note LIKE '[CNY]%'
                ), 0) AS cny_balance
           FROM users u WHERE u.id=? LIMIT 1`,
        [recipientUserId]
      );
      const existingUser = (userRows as any[])[0];
      await conn.commit();
      return {
        withdrawalId: toInt(existing.id),
        amount: moneyText(existing.amount),
        storeBalance: moneyText((accountRows as any[])[0]?.available_balance),
        personalBalance: moneyText(existingUser?.cny_balance),
        recipientUserId,
        recipientName: String(existingUser?.name || ""),
        operatorUserId: input.actorUserId,
        alreadyCompleted: true,
      };
    }

    const [recipientRows] = await conn.execute(
      `SELECT m.user_id, m.role, u.name
         FROM commerce_store_members m
         JOIN users u ON u.id=m.user_id
        WHERE m.store_id=? AND m.user_id=? AND m.active=1 AND m.role IN ('owner','admin')
        LIMIT 1`,
      [input.storeId, recipientUserId]
    );
    let recipient = (recipientRows as any[])[0];
    if (!recipient && toInt(store.owner_user_id) === recipientUserId) {
      const [ownerRows] = await conn.execute(`SELECT id AS user_id, 'owner' AS role, name FROM users WHERE id=? LIMIT 1`, [recipientUserId]);
      recipient = (ownerRows as any[])[0];
    }
    if (!recipient) throw new TRPCError({ code: "BAD_REQUEST", message: "收款人必须是本店店长或管理员" });
    assertCommerceStoreWithdrawalRecipient(String(recipient.role || ""));
    const recipientName = String(recipient.name || "");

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
      [input.storeId, COMMERCE_STORE_ACCOUNT_ASSET, `-${amount}`, storeBalance, requestId, input.actorUserId,
        `提现到 ${recipientName} 的人民币钱包（操作人 ${actorName}）`]
    );
    const storeEntryId = toInt((entry as any).insertId);
    const [withdrawal] = await conn.execute(
      `INSERT INTO commerce_store_account_withdrawals
         (store_id, user_id, operator_user_id, recipient_user_id, asset_code, amount, status, request_id, store_entry_id)
       VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?)`,
      [input.storeId, recipientUserId, input.actorUserId, recipientUserId, COMMERCE_STORE_ACCOUNT_ASSET, amount, requestId, storeEntryId]
    );
    const withdrawalId = toInt((withdrawal as any).insertId);
    const personalBalance = await creditUserCnyBalanceInTransaction(
      recipientUserId,
      Number(amount),
      `店铺账户提现：${String(store.name || "")} #${withdrawalId}（操作人 ${actorName}）`,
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
      recipientUserId,
      recipientName,
      operatorUserId: input.actorUserId,
      alreadyCompleted: false,
    };
  } catch (error) {
    try { await conn.rollback(); } catch {}
    throw error;
  } finally {
    try { await conn.release?.(); } catch {}
  }
}

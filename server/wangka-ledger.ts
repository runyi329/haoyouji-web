/**
 * 旺卡账本：复用钱脉共享账本的底层表（ledgers / ledger_members / ledger_categories / ledger_records），
 * 只在旺卡侧维护“用户 -> 账本”“狗狗 -> 分类”“商城订单 -> 自动账目”的映射。
 *
 * 设计原则：
 *  - 一个旺卡用户只自动创建一个账本，账本本身仍是钱脉里的普通共享账本；
 *  - 每只狗狗自动生成“支出/收入”两个分类，另有“毛孩子共享”收支分类；
 *  - 商城订单付款后自动记到“毛孩子共享·支出”，取消/退款后自动撤销；
 *  - 所有同步都做幂等，页面打开时再补一次，避免某次请求失败造成永久漏记。
 */
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection, withDatabaseLock } from "./db";
import { addTransaction, createLedger, deleteTransaction, generateInviteToken } from "./db-ledger";
import { decryptFieldsArray, encryptFields } from "./encryption";

type DbConn = any;
type LedgerDirection = "expense" | "income";

const BEIJING_TIME_ZONE = "Asia/Shanghai";
const SHARED_PET_ID = 0;
const LEDGER_NAME = "旺卡账本";
const LEDGER_DESCRIPTION = "旺卡宠物专属账本：按狗狗记录每一笔收支，商城订单自动记账。";
const ORDER_STATUSES_WITH_RECORD = ["paid", "refund_requested", "shipped", "completed"];

const CATEGORY_COLORS: Record<LedgerDirection, string> = {
  expense: "#B83367",
  income: "#2E9E6B",
};

const CATEGORY_ICONS: Record<LedgerDirection, string> = {
  expense: "PawPrint",
  income: "HeartHandshake",
};

type LedgerSyncState = { ledgerId: number; syncedAt: number };
const ledgerSyncCache = new Map<number, LedgerSyncState>();
const LEDGER_SYNC_TTL_MS = 5 * 60_000;

function markLedgerSynced(userId: number, ledgerId: number): void {
  ledgerSyncCache.set(userId, { ledgerId, syncedAt: Date.now() });
}

export type WangkaLedgerPet = {
  id: number;
  name: string;
  species: string;
  breed: string;
  avatarUrl: string;
  expense: number;
  income: number;
  balance: number;
  monthExpense: number;
  monthIncome: number;
  monthBalance: number;
  expenseCategoryId: number | null;
  incomeCategoryId: number | null;
};

export type WangkaLedgerRecord = {
  id: number;
  type: LedgerDirection;
  amount: number;
  categoryId: number | null;
  categoryName: string;
  description: string;
  images: string[];
  date: string;
  createdAt: string;
  createdBy: number;
  petId: number;
  petName: string;
  source: "manual" | "order";
  orderId: number | null;
  orderNo: string;
  orderImageUrl: string;
};

function toInt(value: unknown): number {
  return Number.parseInt(String(value ?? 0), 10) || 0;
}

function money(value: unknown): number {
  return Number(Number(value || 0).toFixed(2));
}

function dateOnly(value: unknown): string {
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
}

function parseRecordImages(images: unknown, imageUrl: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(images)) {
    list = images;
  } else if (typeof images === "string" && images.trim()) {
    try {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  const urls = list
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => /^https?:\/\//i.test(item));
  const fallback = typeof imageUrl === "string" && /^https?:\/\//i.test(imageUrl.trim())
    ? imageUrl.trim()
    : "";
  if (!urls.length && fallback) urls.push(fallback);
  return Array.from(new Set(urls)).slice(0, 10);
}

export function todayInBeijing(): string {
  return dateOnly(new Date());
}

export function petLedgerCategoryName(petName: string, direction: LedgerDirection): string {
  const safeName = String(petName || "毛孩子").trim().slice(0, 45) || "毛孩子";
  return `${safeName}·${direction === "expense" ? "支出" : "收入"}`;
}

export function sharedLedgerCategoryName(direction: LedgerDirection): string {
  return `毛孩子共享·${direction === "expense" ? "支出" : "收入"}`;
}

export function formatWangkaOrderDescription(
  orderNo: string,
  items: Array<{ name: string; qty: number }>
): string {
  const summary = items
    .slice(0, 3)
    .map((item) => `${item.name}×${item.qty}`)
    .join("、");
  const more = items.length > 3 ? ` 等${items.length}件` : "";
  const text = `旺咔商城订单 ${orderNo}${summary ? `：${summary}${more}` : ""}`;
  return text.slice(0, 500);
}

export function normalizeLedgerDate(value: string): string {
  const raw = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "请选择正确的记账日期" });
  }
  if (dateOnly(new Date(`${raw}T00:00:00+08:00`)) !== raw) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "请选择真实存在的记账日期" });
  }
  return raw;
}

export async function ensureWangkaLedgerTables(conn: DbConn): Promise<void> {
  await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_pet_ledger_links (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    ledger_id INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_wangka_pet_ledger_user (user_id),
    UNIQUE KEY uq_wangka_pet_ledger_ledger (ledger_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_pet_ledger_categories (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    ledger_id INT NOT NULL,
    category_key VARCHAR(80) NOT NULL,
    pet_id INT NOT NULL DEFAULT 0,
    direction VARCHAR(8) NOT NULL,
    category_id INT NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_wangka_pet_ledger_category (user_id, category_key),
    KEY idx_wangka_pet_ledger_category_ledger (ledger_id),
    KEY idx_wangka_pet_ledger_category_pet (user_id, pet_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await conn.execute(`CREATE TABLE IF NOT EXISTS wangka_ledger_order_links (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    order_id INT NOT NULL,
    ledger_id INT NOT NULL,
    record_id INT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    reversed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_wangka_ledger_order (order_id),
    UNIQUE KEY uq_wangka_ledger_order_record (record_id),
    KEY idx_wangka_ledger_order_user (user_id),
    KEY idx_wangka_ledger_order_ledger (ledger_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

async function findLedgerLink(conn: DbConn, userId: number) {
  const [rows] = await conn.execute(
    `SELECT l.id, l.user_id, l.ledger_id, led.id AS existing_ledger_id, led.isArchived
     FROM wangka_pet_ledger_links l
     LEFT JOIN ledgers led ON led.id = l.ledger_id
     WHERE l.user_id = ? LIMIT 1`,
    [userId]
  );
  return (rows as any[])[0] || null;
}

async function ensureSharedCategories(conn: DbConn, userId: number, ledgerId: number): Promise<void> {
  const directions: LedgerDirection[] = ["expense", "income"];
  const [mappingRows] = await conn.execute(
    `SELECT m.id, m.category_key, m.category_id, m.status, c.name AS category_name
     FROM wangka_pet_ledger_categories m
     LEFT JOIN ledger_categories c ON c.id=m.category_id AND c.ledgerId=?
     WHERE m.user_id=? AND m.category_key IN (?, ?)`,
    [ledgerId, userId, ...directions.map((direction) => `shared:${direction}`)]
  );
  const mappings = new Map<string, any>(
    (mappingRows as any[]).map((row) => [String(row.category_key), row])
  );
  const categoryNames = new Map<number, string>(
    (mappingRows as any[]).map((row) => [toInt(row.category_id), String(row.category_name || "")])
  );

  for (const direction of directions) {
    const key = `shared:${direction}`;
    const name = sharedLedgerCategoryName(direction);
    const mapping = mappings.get(key);
    if (mapping?.category_id) {
      const categoryId = toInt(mapping.category_id);
      if (categoryNames.get(categoryId) !== name) {
        await conn.execute(
          `UPDATE ledger_categories SET name=? WHERE id=? AND ledgerId=?`,
          [name, categoryId, ledgerId]
        );
      }
      if (mapping.status !== "active") {
        await conn.execute(
          `UPDATE wangka_pet_ledger_categories SET status='active' WHERE id=?`,
          [mapping.id]
        );
      }
      continue;
    }
    const [result] = await conn.execute(
      `INSERT INTO ledger_categories
         (ledgerId, name, type, parentId, icon, color, sortOrder, isDefault, createdBy)
       VALUES (?, ?, ?, NULL, ?, ?, ?, 0, ?)`,
      [ledgerId, name, direction, CATEGORY_ICONS[direction], CATEGORY_COLORS[direction], direction === "expense" ? 10 : 11, userId]
    );
    const categoryId = toInt((result as any).insertId);
    await conn.execute(
      `INSERT INTO wangka_pet_ledger_categories
         (user_id, ledger_id, category_key, pet_id, direction, category_id, status)
       VALUES (?, ?, ?, 0, ?, ?, 'active')`,
      [userId, ledgerId, key, direction, categoryId]
    );
  }
}

async function createWangkaLedgerForUser(userId: number): Promise<number> {
  const created = await createLedger({
    name: LEDGER_NAME,
    description: LEDGER_DESCRIPTION,
    type: "wangka_pet",
    currency: "CNY",
    createdBy: userId,
    memberNickname: "旺卡会员",
  });
  return created.id;
}

/**
 * 确保当前旺卡用户有钱脉底层账本。首次打开账本、首次添加狗狗或首次产生商城订单时调用。
 * 使用命名锁避免并发打开时创建两个账本。
 */
export async function ensureWangkaLedger(userId: number): Promise<number> {
  const fastConn = await getDbConnection();
  if (!fastConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  const existing = await findLedgerLink(fastConn, userId);
  if (existing?.existing_ledger_id && !toInt(existing.isArchived)) {
    await ensureSharedCategories(fastConn, userId, toInt(existing.ledger_id));
    return toInt(existing.ledger_id);
  }

  return withDatabaseLock(`wangka-pet-ledger:${userId}`, async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
    const link = await findLedgerLink(conn, userId);
    if (link?.existing_ledger_id && !toInt(link.isArchived)) {
      await ensureSharedCategories(conn, userId, toInt(link.ledger_id));
      return toInt(link.ledger_id);
    }

    const ledgerId = await createWangkaLedgerForUser(userId);
    if (link) {
      await conn.execute(
        `UPDATE wangka_pet_ledger_links SET ledger_id=? WHERE user_id=?`,
        [ledgerId, userId]
      );
    } else {
      try {
        await conn.execute(
          `INSERT INTO wangka_pet_ledger_links (user_id, ledger_id) VALUES (?, ?)`,
          [userId, ledgerId]
        );
      } catch (error: any) {
        // 极少数并发场景下另一个请求已经插入；以数据库里的映射为准。
        if (String(error?.code || "") !== "ER_DUP_ENTRY") throw error;
        const current = await findLedgerLink(conn, userId);
        if (current?.ledger_id) return toInt(current.ledger_id);
        throw error;
      }
    }
    await ensureSharedCategories(conn, userId, ledgerId);
    return ledgerId;
  });
}

async function ensureCategoryMapping(
  conn: DbConn,
  input: {
    userId: number;
    ledgerId: number;
    key: string;
    petId: number;
    direction: LedgerDirection;
    name: string;
    sortOrder: number;
  }
): Promise<number> {
  const [rows] = await conn.execute(
    `SELECT id, category_id, status FROM wangka_pet_ledger_categories
     WHERE user_id=? AND category_key=? LIMIT 1`,
    [input.userId, input.key]
  );
  const mapping = (rows as any[])[0];
  if (mapping?.category_id) {
    await conn.execute(
      `UPDATE ledger_categories SET name=? WHERE id=? AND ledgerId=? AND name<>?`,
      [input.name, mapping.category_id, input.ledgerId, input.name]
    );
    if (mapping.status !== "active") {
      await conn.execute(
        `UPDATE wangka_pet_ledger_categories SET status='active' WHERE id=?`,
        [mapping.id]
      );
    }
    return toInt(mapping.category_id);
  }

  const [result] = await conn.execute(
    `INSERT INTO ledger_categories
       (ledgerId, name, type, parentId, icon, color, sortOrder, isDefault, createdBy)
     VALUES (?, ?, ?, NULL, ?, ?, ?, 0, ?)`,
    [
      input.ledgerId,
      input.name,
      input.direction,
      CATEGORY_ICONS[input.direction],
      CATEGORY_COLORS[input.direction],
      input.sortOrder,
      input.userId,
    ]
  );
  const categoryId = toInt((result as any).insertId);
  await conn.execute(
    `INSERT INTO wangka_pet_ledger_categories
       (user_id, ledger_id, category_key, pet_id, direction, category_id, status)
     VALUES (?, ?, ?, ?, ?, ?, 'active')`,
    [input.userId, input.ledgerId, input.key, input.petId, input.direction, categoryId]
  );
  return categoryId;
}

/**
 * 把旺卡档案里的狗狗同步成账本分类；删除狗狗时只归档映射，历史账目保留。
 */
export async function syncWangkaLedgerPets(userId: number, knownLedgerId?: number): Promise<number> {
  const ledgerId = knownLedgerId ?? await ensureWangkaLedger(userId);
  return withDatabaseLock(`wangka-pet-ledger-pets:${userId}`, async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
    const [petRows] = await conn.execute(
      `SELECT id, name FROM wangka_pets WHERE user_id=? ORDER BY id ASC`,
      [userId]
    );
    const pets = (petRows as any[]).map((row) => ({ id: toInt(row.id), name: String(row.name || "毛孩子") }));
    const petIds = new Set(pets.map((pet) => pet.id));

    const [mappingRows] = await conn.execute(
      `SELECT id, category_key, category_id, pet_id, status
       FROM wangka_pet_ledger_categories
       WHERE user_id=? AND pet_id>0`,
      [userId]
    );
    const mappings = mappingRows as any[];
    const mappingByKey = new Map<string, any>(
      mappings.map((row) => [String(row.category_key), row])
    );
    const categoryIds = mappings
      .map((row) => toInt(row.category_id))
      .filter((id) => id > 0);
    const categoryNames = new Map<number, string>();
    if (categoryIds.length) {
      const [nameRows] = await conn.execute(
        `SELECT id, name FROM ledger_categories WHERE ledgerId=? AND id IN (${categoryIds.map(() => "?").join(",")})`,
        [ledgerId, ...categoryIds]
      );
      for (const row of nameRows as any[]) categoryNames.set(toInt(row.id), String(row.name || ""));
    }

    for (let index = 0; index < pets.length; index += 1) {
      const pet = pets[index];
      for (const direction of ["expense", "income"] as LedgerDirection[]) {
        const key = `pet:${pet.id}:${direction}`;
        const name = petLedgerCategoryName(pet.name, direction);
        const mapping = mappingByKey.get(key);
        if (mapping?.category_id) {
          const categoryId = toInt(mapping.category_id);
          if (categoryNames.get(categoryId) !== name) {
            await conn.execute(
              `UPDATE ledger_categories SET name=? WHERE id=? AND ledgerId=?`,
              [name, categoryId, ledgerId]
            );
          }
          if (mapping.status !== "active") {
            await conn.execute(
              `UPDATE wangka_pet_ledger_categories SET status='active' WHERE id=?`,
              [mapping.id]
            );
          }
          continue;
        }
        const [result] = await conn.execute(
          `INSERT INTO ledger_categories
             (ledgerId, name, type, parentId, icon, color, sortOrder, isDefault, createdBy)
           VALUES (?, ?, ?, NULL, ?, ?, ?, 0, ?)`,
          [
            ledgerId,
            name,
            direction,
            CATEGORY_ICONS[direction],
            CATEGORY_COLORS[direction],
            100 + index * 2 + (direction === "expense" ? 0 : 1),
            userId,
          ]
        );
        const categoryId = toInt((result as any).insertId);
        await conn.execute(
          `INSERT INTO wangka_pet_ledger_categories
             (user_id, ledger_id, category_key, pet_id, direction, category_id, status)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`,
          [userId, ledgerId, key, pet.id, direction, categoryId]
        );
      }
    }

    const archiveIds = mappings
      .filter((mapping) => toInt(mapping.pet_id) > 0 && !petIds.has(toInt(mapping.pet_id)) && mapping.status === "active")
      .map((mapping) => toInt(mapping.id))
      .filter((id) => id > 0);
    if (archiveIds.length) {
      await conn.execute(
        `UPDATE wangka_pet_ledger_categories SET status='archived'
         WHERE id IN (${archiveIds.map(() => "?").join(",")})`,
        archiveIds
      );
    }
    return ledgerId;
  });
}

async function withLedgerTx<T>(fn: (conn: DbConn) => Promise<T>): Promise<T> {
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
        // 保留原始错误。
      }
    }
    throw error;
  } finally {
    const releasable = conn as any;
    if (typeof releasable.release === "function") releasable.release();
  }
}

async function getCategoryId(conn: DbConn, userId: number, key: string): Promise<number> {
  const [rows] = await conn.execute(
    `SELECT category_id FROM wangka_pet_ledger_categories
     WHERE user_id=? AND category_key=? AND status='active' LIMIT 1`,
    [userId, key]
  );
  const categoryId = toInt((rows as any[])[0]?.category_id);
  if (!categoryId) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "账本分类尚未准备好，请刷新后重试" });
  return categoryId;
}

async function reverseOrderRecord(
  userId: number,
  ledgerId: number,
  orderId: number
): Promise<void> {
  await withDatabaseLock(`wangka-ledger-order:${orderId}`, async () => {
    await withLedgerTx(async (conn) => {
      const [linkRows] = await conn.execute(
        `SELECT * FROM wangka_ledger_order_links WHERE order_id=? FOR UPDATE`,
        [orderId]
      );
      const link = (linkRows as any[])[0];
      if (!link || link.status === "reversed") return;
      const recordLedgerId = toInt(link.ledger_id) || ledgerId;
      if (link.record_id) {
        await conn.execute(
          `UPDATE ledger_records SET deleted_at=NOW(), deleted_by=?
           WHERE id=? AND ledgerId=? AND deleted_at IS NULL`,
          [userId, toInt(link.record_id), recordLedgerId]
        );
      }
      await conn.execute(
        `UPDATE wangka_ledger_order_links
         SET status='reversed', reversed_at=NOW()
         WHERE order_id=?`,
        [orderId]
      );
    });
  });
}

async function ensureOrderRecord(
  userId: number,
  ledgerId: number,
  order: { id: number; orderNo: string; totalCny: number; recordDate: string },
  items: Array<{ name: string; qty: number }>
): Promise<void> {
  if (order.totalCny <= 0) return;
  await withDatabaseLock(`wangka-ledger-order:${order.id}`, async () => {
    await withLedgerTx(async (conn) => {
      const [linkRows] = await conn.execute(
        `SELECT * FROM wangka_ledger_order_links WHERE order_id=? FOR UPDATE`,
        [order.id]
      );
      const link = (linkRows as any[])[0];
      if (link?.record_id && link.status === "active") {
        const [recordRows] = await conn.execute(
          `SELECT id FROM ledger_records WHERE id=? AND ledgerId=? AND deleted_at IS NULL LIMIT 1`,
          [toInt(link.record_id), ledgerId]
        );
        if ((recordRows as any[])[0]) return;
      }

      const categoryId = await getCategoryId(conn, userId, "shared:expense");
      const description = formatWangkaOrderDescription(order.orderNo, items);
      const encrypted = await encryptFields(null, "ledger_records", { description }, ["description"]);
      const [result] = await conn.execute(
        `INSERT INTO ledger_records
           (ledgerId, type, amount, categoryId, description, recordDate, createdBy, reimbursement_status)
         VALUES (?, 'expense', ?, ?, ?, ?, ?, 'none')`,
        [ledgerId, order.totalCny, categoryId, encrypted.description || null, order.recordDate, userId]
      );
      const recordId = toInt((result as any).insertId);
      if (!recordId) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "订单已付款，但账目确认失败，请刷新后重试",
        });
      }
      if (link) {
        await conn.execute(
          `UPDATE wangka_ledger_order_links
           SET ledger_id=?, record_id=?, status='active', reversed_at=NULL
           WHERE order_id=?`,
          [ledgerId, recordId, order.id]
        );
      } else {
        await conn.execute(
          `INSERT INTO wangka_ledger_order_links (user_id, order_id, ledger_id, record_id, status)
           VALUES (?, ?, ?, ?, 'active')`,
          [userId, order.id, ledgerId, recordId]
        );
      }
    });
  });
}

/**
 * 商城订单自动记账：已付款的订单记一笔“毛孩子共享·支出”；取消/退款后撤销。
 * 每次打开旺卡账本都会再跑一遍，作为网络或部署中断后的补偿。
 */
export async function syncWangkaLedgerOrders(userId: number, knownLedgerId?: number): Promise<number> {
  const ledgerId = knownLedgerId ?? await ensureWangkaLedger(userId);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });

  const [cancelledRows] = await conn.execute(
    `SELECT l.order_id
     FROM wangka_ledger_order_links l
     INNER JOIN wangka_orders o ON o.id=l.order_id
     WHERE l.user_id=? AND l.status='active' AND o.status IN ('cancelled','revoked')`,
    [userId]
  );
  for (const row of cancelledRows as any[]) {
    await reverseOrderRecord(userId, ledgerId, toInt(row.order_id));
  }

  const [orderRows] = await conn.execute(
    `SELECT o.id, o.order_no, o.total_cny, o.paid_at, o.created_at
     FROM wangka_orders o
     LEFT JOIN wangka_ledger_order_links l
       ON l.order_id=o.id AND l.status='active'
     LEFT JOIN ledger_records r
       ON r.id=l.record_id AND r.deleted_at IS NULL
     WHERE o.user_id=? AND o.paid_at IS NOT NULL
       AND o.status IN (${ORDER_STATUSES_WITH_RECORD.map(() => "?").join(",")})
       AND (l.id IS NULL OR r.id IS NULL)
     ORDER BY o.id ASC`,
    [userId, ...ORDER_STATUSES_WITH_RECORD]
  );
  const orders = orderRows as any[];
  if (!orders.length) return ledgerId;

  const orderIds = orders.map((row) => toInt(row.id));
  const [itemRows] = await conn.execute(
    `SELECT order_id, name, qty FROM wangka_order_items
     WHERE order_id IN (${orderIds.map(() => "?").join(",")})
     ORDER BY id ASC`,
    orderIds
  );
  const itemsByOrder = new Map<number, Array<{ name: string; qty: number }>>();
  for (const item of itemRows as any[]) {
    const orderId = toInt(item.order_id);
    const list = itemsByOrder.get(orderId) || [];
    list.push({ name: String(item.name || "商品"), qty: toInt(item.qty) });
    itemsByOrder.set(orderId, list);
  }

  for (const row of orders) {
    await ensureOrderRecord(
      userId,
      ledgerId,
      {
        id: toInt(row.id),
        orderNo: String(row.order_no || ""),
        totalCny: money(row.total_cny),
        recordDate: dateOnly(row.paid_at || row.created_at),
      },
      itemsByOrder.get(toInt(row.id)) || []
    );
  }
  return ledgerId;
}

function monthRange(): { start: string; end: string } {
  const today = todayInBeijing();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const endDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${today.slice(0, 7)}-01`,
    end: `${today.slice(0, 7)}-${String(endDay).padStart(2, "0")}`,
  };
}

export async function getWangkaLedgerOverview(userId: number) {
  const cached = ledgerSyncCache.get(userId);
  let ledgerId: number;
  if (cached && Date.now() - cached.syncedAt < LEDGER_SYNC_TTL_MS) {
    ledgerId = cached.ledgerId;
  } else {
    ledgerId = await ensureWangkaLedger(userId);
    await syncWangkaLedgerPets(userId, ledgerId);
    await syncWangkaLedgerOrders(userId, ledgerId);
    markLedgerSynced(userId, ledgerId);
  }

  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });

  const range = monthRange();
  const [
    [petRows],
    [mappingRows],
    [categoryRows],
    [summaryRows],
    [recordRows],
  ] = await Promise.all([
    conn.execute(
      `SELECT id, name, species, breed, avatar_url FROM wangka_pets
       WHERE user_id=? ORDER BY id ASC`,
      [userId]
    ),
    conn.execute(
      `SELECT pet_id, direction, category_id, status
       FROM wangka_pet_ledger_categories WHERE user_id=?`,
      [userId]
    ),
    conn.execute(
      `SELECT id, name FROM ledger_categories WHERE ledgerId=?`,
      [ledgerId]
    ),
    conn.execute(
      `SELECT categoryId, type,
              SUM(amount) AS total,
              SUM(CASE WHEN recordDate BETWEEN ? AND ? THEN amount ELSE 0 END) AS monthTotal
       FROM ledger_records
       WHERE ledgerId=? AND deleted_at IS NULL AND type IN ('expense','income')
       GROUP BY categoryId, type`,
      [range.start, range.end, ledgerId]
    ),
    conn.execute(
      `SELECT r.id, r.type, r.amount, r.categoryId, r.description, r.recordDate, r.createdAt, r.createdBy,
              r.images, r.imageUrl, l.order_id, o.order_no
       FROM ledger_records r
       LEFT JOIN wangka_ledger_order_links l ON l.record_id=r.id AND l.status='active'
       LEFT JOIN wangka_orders o ON o.id=l.order_id
       WHERE r.ledgerId=? AND r.deleted_at IS NULL AND r.type IN ('expense','income')
       ORDER BY r.recordDate DESC, r.id DESC
       LIMIT 200`,
      [ledgerId]
    ),
  ]);

  const pets: WangkaLedgerPet[] = (petRows as any[]).map((row) => ({
    id: toInt(row.id),
    name: String(row.name || "毛孩子"),
    species: String(row.species || "dog"),
    breed: String(row.breed || ""),
    avatarUrl: String(row.avatar_url || ""),
    expense: 0,
    income: 0,
    balance: 0,
    monthExpense: 0,
    monthIncome: 0,
    monthBalance: 0,
    expenseCategoryId: null,
    incomeCategoryId: null,
  }));
  const petById = new Map(pets.map((pet) => [pet.id, pet]));

  const mappingByCategory = new Map<number, { petId: number; direction: LedgerDirection }>();
  for (const row of mappingRows as any[]) {
    const categoryId = toInt(row.category_id);
    const petId = toInt(row.pet_id);
    const direction = String(row.direction) === "income" ? "income" : "expense";
    mappingByCategory.set(categoryId, { petId, direction });
    if (row.status !== "active") continue;
    const pet = petById.get(petId);
    if (!pet) continue;
    if (direction === "expense") pet.expenseCategoryId = categoryId;
    else pet.incomeCategoryId = categoryId;
  }

  const categoryNames = new Map<number, string>(
    (categoryRows as any[]).map((row) => [toInt(row.id), String(row.name || "其他")])
  );

  let totalExpense = 0;
  let totalIncome = 0;
  let sharedExpense = 0;
  let sharedIncome = 0;
  let sharedMonthExpense = 0;
  let sharedMonthIncome = 0;
  let monthExpense = 0;
  let monthIncome = 0;
  for (const row of summaryRows as any[]) {
    const type = String(row.type) === "income" ? "income" : "expense";
    const total = money(row.total);
    const monthTotal = money(row.monthTotal);
    if (type === "expense") {
      totalExpense += total;
      monthExpense += monthTotal;
    } else {
      totalIncome += total;
      monthIncome += monthTotal;
    }
    const mapping = mappingByCategory.get(toInt(row.categoryId));
    if (!mapping) continue;
    if (mapping.petId <= 0) {
      if (type === "expense") {
        sharedExpense += total;
        sharedMonthExpense += monthTotal;
      } else {
        sharedIncome += total;
        sharedMonthIncome += monthTotal;
      }
      continue;
    }
    const pet = petById.get(mapping.petId);
    if (!pet) continue;
    if (type === "expense") {
      pet.expense += total;
      pet.monthExpense += monthTotal;
    } else {
      pet.income += total;
      pet.monthIncome += monthTotal;
    }
  }
  totalExpense = money(totalExpense);
  totalIncome = money(totalIncome);
  monthExpense = money(monthExpense);
  monthIncome = money(monthIncome);
  sharedExpense = money(sharedExpense);
  sharedIncome = money(sharedIncome);
  sharedMonthExpense = money(sharedMonthExpense);
  sharedMonthIncome = money(sharedMonthIncome);
  for (const pet of pets) {
    pet.balance = money(pet.income - pet.expense);
  }
  for (const pet of pets) {
    pet.monthBalance = money(pet.monthIncome - pet.monthExpense);
  }

  const { decryptFieldsArray } = await import("./encryption");
  const decrypted = await decryptFieldsArray(null, "ledger_records", recordRows as any[], ["description"]);
  const recordOrderIds = Array.from(
    new Set(
      (recordRows as any[])
        .map((row) => toInt(row.order_id))
        .filter((id) => id > 0)
    )
  );
  const orderImageById = new Map<number, string>();
  if (recordOrderIds.length) {
    const [orderItemRows] = await conn.execute(
      `SELECT order_id, product_key, image_url FROM wangka_order_items
       WHERE order_id IN (${recordOrderIds.map(() => "?").join(",")})
       ORDER BY id ASC`,
      recordOrderIds
    );
    const orderItemsById = new Map<number, Array<{ productKey: string; imageUrl: string }>>();
    const productKeys = new Set<string>();
    for (const item of orderItemRows as any[]) {
      const orderId = toInt(item.order_id);
      if (!orderId) continue;
      const productKey = String(item.product_key || "");
      const imageUrl = String(item.image_url || "").trim();
      if (productKey) productKeys.add(productKey);
      const list = orderItemsById.get(orderId) || [];
      list.push({ productKey, imageUrl });
      orderItemsById.set(orderId, list);
    }
    const listImageByProductKey = new Map<string, string>();
    if (productKeys.size) {
      try {
        const [masterRows] = await conn.execute(
          `SELECT product_key, image_url FROM commerce_product_master
           WHERE product_key IN (${Array.from(productKeys).map(() => "?").join(",")})`,
          Array.from(productKeys)
        );
        for (const master of masterRows as any[]) {
          const key = String(master.product_key || "");
          const imageUrl = String(master.image_url || "").trim();
          if (key && imageUrl) listImageByProductKey.set(key, imageUrl);
        }
      } catch {
        // 商品主档不可用时回退到订单快照里的图片，不影响账本读取。
      }
    }
    for (const [orderId, items] of Array.from(orderItemsById.entries())) {
      const listImage = items
        .map((item) => listImageByProductKey.get(item.productKey) || "")
        .find(Boolean);
      const snapshotImage = items.map((item) => item.imageUrl).find(Boolean);
      const imageUrl = listImage || snapshotImage || "";
      if (imageUrl) orderImageById.set(orderId, imageUrl);
    }
  }
  const records: WangkaLedgerRecord[] = decrypted.map((row: any) => {
    const categoryId = row.categoryId == null ? null : toInt(row.categoryId);
    const mapping = categoryId == null ? null : mappingByCategory.get(categoryId);
    const petId = mapping?.petId ?? SHARED_PET_ID;
    const pet = petId > 0 ? petById.get(petId) : null;
    const orderNo = row.order_no ? String(row.order_no) : "";
    return {
      id: toInt(row.id),
      type: String(row.type) === "income" ? "income" : "expense",
      amount: money(row.amount),
      categoryId,
      categoryName: categoryId == null ? "其他" : categoryNames.get(categoryId) || "其他",
      description: String(row.description || ""),
      images: parseRecordImages(row.images, row.imageUrl),
      date: dateOnly(row.recordDate),
      createdAt: String(row.createdAt || ""),
      createdBy: toInt(row.createdBy),
      petId,
      petName: pet?.name || (petId > 0 ? "已归档毛孩子" : "毛孩子共享"),
      source: orderNo ? "order" : "manual",
      orderId: row.order_id ? toInt(row.order_id) : null,
      orderNo,
      orderImageUrl: orderImageById.get(toInt(row.order_id)) || "",
    };
  });

  return {
    ledgerId,
    ledgerName: LEDGER_NAME,
    summary: {
      expense: totalExpense,
      income: totalIncome,
      balance: money(totalIncome - totalExpense),
      monthExpense,
      monthIncome,
      monthBalance: money(monthIncome - monthExpense),
    },
    shared: {
      expense: sharedExpense,
      income: sharedIncome,
      balance: money(sharedIncome - sharedExpense),
      monthExpense: sharedMonthExpense,
      monthIncome: sharedMonthIncome,
      monthBalance: money(sharedMonthIncome - sharedMonthExpense),
    },
    pets,
    records,
  };
}

export async function addWangkaLedgerRecord(
  userId: number,
  input: {
    direction: LedgerDirection;
    amount: number;
    petId: number;
    description?: string;
    date: string;
    images?: string[];
  }
): Promise<{ id: number; needApproval: boolean }> {
  const amount = money(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "请输入正确的金额" });
  }
  const date = normalizeLedgerDate(input.date);
  const petId = toInt(input.petId);
  if (petId < 0) throw new TRPCError({ code: "BAD_REQUEST", message: "请选择毛孩子" });
  const images = Array.from(
    new Set(
      (Array.isArray(input.images) ? input.images : [])
        .map((item) => String(item || "").trim())
        .filter((item) => /^https?:\/\//i.test(item))
    )
  ).slice(0, 10);

  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  if (petId > 0) {
    const [petRows] = await conn.execute(
      `SELECT id FROM wangka_pets WHERE id=? AND user_id=? LIMIT 1`,
      [petId, userId]
    );
    if (!(petRows as any[])[0]) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "这只毛孩子的档案不存在" });
    }
  }

  const ledgerId = await syncWangkaLedgerPets(userId);
  markLedgerSynced(userId, ledgerId);
  const key = petId > 0 ? `pet:${petId}:${input.direction}` : `shared:${input.direction}`;
  const [mappingRows] = await conn.execute(
    `SELECT category_id FROM wangka_pet_ledger_categories
     WHERE user_id=? AND category_key=? AND status='active' LIMIT 1`,
    [userId, key]
  );
  const categoryId = toInt((mappingRows as any[])[0]?.category_id);
  if (!categoryId) {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "账本分类尚未准备好，请刷新后重试" });
  }

  const [beforeRows] = await conn.execute(
    `SELECT COALESCE(MAX(id), 0) AS max_id FROM ledger_records WHERE ledgerId=?`,
    [ledgerId]
  );
  const beforeMaxId = toInt((beforeRows as any[])[0]?.max_id);
  const description = String(input.description || "").trim().slice(0, 500);
  const result = await addTransaction({
    ledgerId,
    userId,
    type: input.direction,
    amount,
    categoryId,
    description,
    images,
    transactionDate: date,
  });
  let recordId = toInt(result.id);
  if (!recordId) {
    // Drizzle 在部分 MySQL/MariaDB 驱动组合下返回 [ResultSetHeader, fields]，
    // addTransaction 的 result.insertId 会是 undefined；这里回查刚插入的最新一条。
    const [rows] = await conn.execute(
      `SELECT id FROM ledger_records
       WHERE ledgerId=? AND categoryId=? AND createdBy=? AND recordDate=? AND id>? AND deleted_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [ledgerId, categoryId, userId, date, beforeMaxId]
    );
    recordId = toInt((rows as any[])[0]?.id);
  }
  if (!recordId) {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "记账已提交，但未能确认账目，请刷新后查看" });
  }
  return { id: recordId, needApproval: result.needApproval };
}

export async function updateWangkaLedgerRecord(
  userId: number,
  input: {
    id: number;
    direction: LedgerDirection;
    amount: number;
    petId: number;
    description?: string;
    date: string;
    images?: string[];
  }
) {
  const amount = money(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "请输入正确的金额" });
  }
  const date = normalizeLedgerDate(input.date);
  const petId = toInt(input.petId);
  if (petId < 0) throw new TRPCError({ code: "BAD_REQUEST", message: "请选择毛孩子" });
  const images = Array.from(
    new Set(
      (Array.isArray(input.images) ? input.images : [])
        .map((item) => String(item || "").trim())
        .filter((item) => /^https?:\/\//i.test(item))
    )
  ).slice(0, 10);
  const description = String(input.description || "").trim().slice(0, 500);

  const ledgerId = await syncWangkaLedgerPets(userId);
  markLedgerSynced(userId, ledgerId);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });

  const [recordRows] = await conn.execute(
    `SELECT id, type, amount, categoryId, description, recordDate, images, imageUrl
     FROM ledger_records
     WHERE id=? AND ledgerId=? AND deleted_at IS NULL LIMIT 1`,
    [input.id, ledgerId]
  );
  const record = (recordRows as any[])[0];
  if (!record) throw new TRPCError({ code: "NOT_FOUND", message: "这笔账目不存在" });

  const oldType = String(record.type) === "income" ? "income" : "expense";
  const typeLabel = (value: string) => value === "income" ? "收入" : "支出";
  const oldCategoryId = toInt(record.categoryId);
  const [oldMappingRows] = await conn.execute(
    `SELECT m.pet_id, p.name AS pet_name
     FROM wangka_pet_ledger_categories m
     LEFT JOIN wangka_pets p ON p.id=m.pet_id AND p.user_id=m.user_id
     WHERE m.category_id=? AND m.user_id=? LIMIT 1`,
    [record.categoryId, userId]
  );
  const oldMapping = (oldMappingRows as any[])[0];
  const oldPetId = toInt(oldMapping?.pet_id);
  const oldPetName = oldPetId > 0 ? String(oldMapping?.pet_name || "已归档毛孩子") : "毛孩子共享";
  const [newPetRows] = await conn.execute(
    `SELECT name FROM wangka_pets WHERE id=? AND user_id=? LIMIT 1`,
    [petId, userId]
  );
  const newPet = (newPetRows as any[])[0];
  if (petId > 0 && !newPet && petId !== oldPetId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "这只毛孩子的档案不存在" });
  }

  // 毛孩子归档后历史账目仍可改金额、日期和备注；只要归属和类型没变，就沿用原分类。
  const keepCategory = oldCategoryId > 0 && oldPetId === petId && oldType === input.direction;
  let categoryId = 0;
  let categoryName = "";
  if (keepCategory) {
    const [oldCategoryRows] = await conn.execute(
      `SELECT name FROM ledger_categories WHERE id=? AND ledgerId=? LIMIT 1`,
      [oldCategoryId, ledgerId]
    );
    categoryId = oldCategoryId;
    categoryName = String(
      (oldCategoryRows as any[])[0]?.name || `${oldPetName}·${typeLabel(input.direction)}`
    );
  } else {
    if (petId > 0 && !newPet) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "这只毛孩子已归档，请重新选择花给谁" });
    }
    const categoryKey = petId > 0 ? `pet:${petId}:${input.direction}` : `shared:${input.direction}`;
    const [categoryRows] = await conn.execute(
      `SELECT m.category_id, c.name AS category_name
       FROM wangka_pet_ledger_categories m
       LEFT JOIN ledger_categories c ON c.id=m.category_id AND c.ledgerId=m.ledger_id
       WHERE m.user_id=? AND m.category_key=? AND m.status='active' LIMIT 1`,
      [userId, categoryKey]
    );
    const category = (categoryRows as any[])[0];
    categoryId = toInt(category?.category_id);
    categoryName = String(category?.category_name || "");
    if (!categoryId) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "账本分类尚未准备好，请刷新后重试" });
    }
  }
  const newPetName = petId > 0
    ? String(newPet?.name || (petId === oldPetId ? oldPetName : "毛孩子"))
    : "毛孩子共享";

  const [decrypted] = await decryptFieldsArray(null, "ledger_records", [record], ["description"]);
  const oldDescription = String(decrypted?.description || "");
  const oldImages = parseRecordImages(record.images, record.imageUrl);
  const oldAmount = money(record.amount);
  const oldDate = dateOnly(record.recordDate);

  const changes: Array<{ fieldName: string; oldValue: string; newValue: string }> = [];
  if (oldType !== input.direction) {
    changes.push({ fieldName: "类型", oldValue: typeLabel(oldType), newValue: typeLabel(input.direction) });
  }
  if (oldAmount !== amount) {
    changes.push({ fieldName: "金额", oldValue: oldAmount.toFixed(2), newValue: amount.toFixed(2) });
  }
  if (oldPetId !== petId) {
    changes.push({ fieldName: "支付对象", oldValue: oldPetName, newValue: newPetName });
  }
  if (oldDate !== date) {
    changes.push({ fieldName: "日期", oldValue: oldDate, newValue: date });
  }
  if (oldDescription !== description) {
    changes.push({ fieldName: "备注", oldValue: oldDescription || "无", newValue: description || "无" });
  }
  if (JSON.stringify(oldImages) !== JSON.stringify(images)) {
    changes.push({ fieldName: "图片", oldValue: `${oldImages.length} 张`, newValue: `${images.length} 张` });
  }

  const encrypted = await encryptFields(null, "ledger_records", { description }, ["description"]);
  await withLedgerTx(async (tx) => {
    await tx.execute(
      `UPDATE ledger_records
       SET type=?, amount=?, categoryId=?, description=?, recordDate=?, images=?, imageUrl=?
       WHERE id=? AND ledgerId=? AND deleted_at IS NULL`,
      [
        input.direction,
        amount,
        categoryId,
        encrypted.description || null,
        date,
        images.length ? JSON.stringify(images) : null,
        images[0] || null,
        input.id,
        ledgerId,
      ]
    );
    for (const change of changes) {
      await tx.execute(
        `INSERT INTO ledger_record_logs
           (record_id, ledger_id, operator_id, action, field_name, old_value, new_value, created_at)
         VALUES (?, ?, ?, 'edit', ?, ?, ?, CONVERT_TZ(NOW(), '+00:00', '+08:00'))`,
        [input.id, ledgerId, userId, change.fieldName, change.oldValue, change.newValue]
      );
    }
  });

  return {
    success: true,
    type: input.direction,
    amount,
    categoryId,
    categoryName: categoryName || `${newPetName}·${typeLabel(input.direction)}`,
    description,
    date,
    images,
    petId,
    petName: newPetName,
  };
}

export async function getWangkaLedgerRecordLogs(userId: number, recordId: number) {
  const ledgerId = await ensureWangkaLedger(userId);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  const [recordRows] = await conn.execute(
    `SELECT id FROM ledger_records WHERE id=? AND ledgerId=? AND deleted_at IS NULL LIMIT 1`,
    [recordId, ledgerId]
  );
  if (!(recordRows as any[])[0]) {
    throw new TRPCError({ code: "NOT_FOUND", message: "这笔账目不存在" });
  }
  const [rows] = await conn.execute(
    `SELECT l.id, l.action, l.field_name, l.old_value, l.new_value,
            DATE_FORMAT(l.created_at, '%Y-%m-%d %H:%i') AS created_at,
            COALESCE(NULLIF(u.name, ''), u.username) AS operator_name
     FROM ledger_record_logs l
     LEFT JOIN users u ON u.id=l.operator_id
     WHERE l.record_id=? AND l.ledger_id=?
     ORDER BY l.created_at DESC, l.id DESC`,
    [recordId, ledgerId]
  );
  return (rows as any[]).map((row) => ({
    id: toInt(row.id),
    action: String(row.action || "edit"),
    fieldName: String(row.field_name || ""),
    oldValue: row.old_value == null ? "" : String(row.old_value),
    newValue: row.new_value == null ? "" : String(row.new_value),
    operatorName: String(row.operator_name || "用户"),
    createdAt: String(row.created_at || ""),
  }));
}

export async function deleteWangkaLedgerRecord(
  userId: number,
  recordId: number
): Promise<{ success: boolean }> {
  const ledgerId = await ensureWangkaLedger(userId);
  markLedgerSynced(userId, ledgerId);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  const [rows] = await conn.execute(
    `SELECT id, ledgerId, createdBy FROM ledger_records
     WHERE id=? AND deleted_at IS NULL LIMIT 1`,
    [recordId]
  );
  const record = (rows as any[])[0];
  if (!record || toInt(record.ledgerId) !== ledgerId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "这笔账目不存在" });
  }
  const [linkRows] = await conn.execute(
    `SELECT id FROM wangka_ledger_order_links
     WHERE record_id=? AND status='active' LIMIT 1`,
    [recordId]
  );
  if ((linkRows as any[])[0]) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "商城订单自动记账不能手动删除；订单取消或退款后会自动撤销",
    });
  }
  return deleteTransaction(recordId, userId);
}

/**
 * 账目默认落在某只毛孩子或“毛孩子共享”；用户可随时点头像改归属。
 * 商城订单、手动账目和其他自动生成的账目都走同一套分类映射。
 */
export async function assignWangkaLedgerRecordPet(
  userId: number,
  recordId: number,
  petId: number
): Promise<{ success: boolean; petId: number }> {
  const targetPetId = toInt(petId);
  if (targetPetId < 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "请选择毛孩子" });
  }
  const ledgerId = await syncWangkaLedgerPets(userId);
  markLedgerSynced(userId, ledgerId);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接不可用" });
  const [recordRows] = await conn.execute(
    `SELECT id, ledgerId, type FROM ledger_records
     WHERE id=? AND deleted_at IS NULL LIMIT 1`,
    [recordId]
  );
  const record = (recordRows as any[])[0];
  if (!record || toInt(record.ledgerId) !== ledgerId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "这笔账目不存在" });
  }
  if (targetPetId > 0) {
    const [petRows] = await conn.execute(
      `SELECT id FROM wangka_pets WHERE id=? AND user_id=? LIMIT 1`,
      [targetPetId, userId]
    );
    if (!(petRows as any[])[0]) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "这只毛孩子的档案不存在" });
    }
  }
  const direction: LedgerDirection = String(record.type) === "income" ? "income" : "expense";
  const categoryKey = targetPetId > 0 ? `pet:${targetPetId}:${direction}` : `shared:${direction}`;
  const [mappingRows] = await conn.execute(
    `SELECT category_id FROM wangka_pet_ledger_categories
     WHERE user_id=? AND ledger_id=? AND category_key=? AND status='active' LIMIT 1`,
    [userId, ledgerId, categoryKey]
  );
  const categoryId = toInt((mappingRows as any[])[0]?.category_id);
  if (!categoryId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "这个毛孩子的账本分类还没准备好，请刷新后重试" });
  }
  await conn.execute(
    `UPDATE ledger_records SET categoryId=? WHERE id=? AND ledgerId=? AND deleted_at IS NULL`,
    [categoryId, recordId, ledgerId]
  );
  return { success: true, petId: targetPetId };
}

export async function createWangkaLedgerInvite(userId: number): Promise<{ token: string }> {
  const ledgerId = await ensureWangkaLedger(userId);
  const token = await generateInviteToken(ledgerId, userId);
  return { token };
}

import { TRPCError } from "@trpc/server";
import { getDbConnection } from "./db";

/**
 * 账本饭店菜单。
 *
 * 设计目标：
 * - 先服务 105 号“羊肉炉”，但表结构、服务和页面都按 ledgerId 隔离，未来其他账本可直接复用。
 * - 观察者只读；账本 owner/admin 与系统 super_admin 可维护。
 * - 分类和菜品都使用显式 sort_order，首版通过上移/下移排序，避免移动端拖拽的不稳定。
 * - 图片沿用 ledger.uploadLedgerImage 上传到腾讯云 COS，这里只保存 URL。
 */

export type LedgerMenuActor = {
  id: number;
  role?: string | null;
};

export type LedgerMenuItem = {
  id: number;
  ledgerId: number;
  categoryId: number;
  name: string;
  subtitle: string | null;
  description: string | null;
  priceText: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdBy: number | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type LedgerMenuCategory = {
  id: number;
  ledgerId: number;
  name: string;
  sortOrder: number;
  items: LedgerMenuItem[];
};

export type LedgerMenuPayload = {
  enabled: boolean;
  canManage: boolean;
  ledgerId: number;
  ledgerName: string;
  title: string;
  subtitle: string;
  categories: LedgerMenuCategory[];
  itemCount: number;
  activeItemCount: number;
};

type RawRow = Record<string, any>;

const DEFAULT_CATEGORIES = [
  { name: "活动", sortOrder: 10 },
  { name: "主菜", sortOrder: 20 },
  { name: "饮料", sortOrder: 30 },
];

let ensurePromise: Promise<void> | null = null;

function rowsOf(result: any): RawRow[] {
  const rows = Array.isArray(result) ? result[0] : result;
  return Array.isArray(rows) ? rows : [];
}

function numberValue(value: any): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function textValue(value: any): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function normalizePrice(value: string | null | undefined): string | null {
  const text = textValue(value);
  return text ? text.slice(0, 40) : null;
}

function normalizeImageUrl(value: string | null | undefined): string | null {
  const text = textValue(value);
  if (!text) return null;
  if (!/^https?:\/\//i.test(text) && !text.startsWith("/")) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "图片地址格式不正确" });
  }
  return text.slice(0, 1000);
}

function toItem(row: RawRow): LedgerMenuItem {
  return {
    id: numberValue(row.id),
    ledgerId: numberValue(row.ledger_id),
    categoryId: numberValue(row.category_id),
    name: String(row.name || ""),
    subtitle: textValue(row.subtitle),
    description: textValue(row.description),
    priceText: textValue(row.price_text),
    imageUrl: textValue(row.image_url),
    isActive: numberValue(row.is_active) === 1,
    sortOrder: numberValue(row.sort_order),
    createdBy: row.created_by === null || row.created_by === undefined ? null : numberValue(row.created_by),
    createdAt: row.created_at ? String(row.created_at) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

async function ensureTablesInternal(): Promise<void> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_menu_settings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ledger_id INT NOT NULL,
      title VARCHAR(80) NOT NULL DEFAULT '',
      subtitle VARCHAR(160) NOT NULL DEFAULT '',
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      defaults_seeded TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_ledger_menu_settings_ledger (ledger_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_menu_categories (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ledger_id INT NOT NULL,
      name VARCHAR(40) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_ledger_menu_category_name (ledger_id, name),
      KEY idx_ledger_menu_category_sort (ledger_id, sort_order, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_menu_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ledger_id INT NOT NULL,
      category_id BIGINT UNSIGNED NOT NULL,
      name VARCHAR(80) NOT NULL,
      subtitle VARCHAR(160) NULL,
      description TEXT NULL,
      price_text VARCHAR(40) NULL,
      image_url VARCHAR(1000) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      sort_order INT NOT NULL DEFAULT 0,
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_ledger_menu_item_category_sort (ledger_id, category_id, sort_order, id),
      KEY idx_ledger_menu_item_ledger_sort (ledger_id, sort_order, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // 105 号试点账本自动开通菜单。使用 INSERT IGNORE，不覆盖以后在后台改过的标题/副标题。
  await conn.execute(`
    INSERT IGNORE INTO ledger_menu_settings (ledger_id, title, subtitle, is_enabled)
    SELECT id, CONCAT(name, '菜单'), '招牌菜 · 活动 · 饮品', 1
    FROM ledgers
    WHERE id = 105
  `);

  // 每个新开通的账本只播种一次默认分类；以后管理员删掉分类不会在下次启动时被重新加回来。
  const pending = rowsOf(await conn.execute(
    `SELECT ledger_id FROM ledger_menu_settings
     WHERE is_enabled = 1 AND defaults_seeded = 0
     ORDER BY ledger_id ASC`,
  ));

  for (const row of pending) {
    const ledgerId = numberValue(row.ledger_id);
    if (!ledgerId) continue;
    for (const category of DEFAULT_CATEGORIES) {
      await conn.execute(
        `INSERT IGNORE INTO ledger_menu_categories (ledger_id, name, sort_order)
         VALUES (?, ?, ?)`,
        [ledgerId, category.name, category.sortOrder],
      );
    }
    await conn.execute(
      `UPDATE ledger_menu_settings SET defaults_seeded = 1 WHERE ledger_id = ?`,
      [ledgerId],
    );
  }
}

export function ensureLedgerMenuTables(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = ensureTablesInternal().catch((error) => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
}

async function loadLedger(conn: any, ledgerId: number) {
  const rows = rowsOf(await conn.execute(
    `SELECT id, name, ownerId FROM ledgers WHERE id = ? LIMIT 1`,
    [ledgerId],
  ));
  const ledger = rows[0];
  if (!ledger) {
    throw new TRPCError({ code: "NOT_FOUND", message: "账本不存在" });
  }
  return {
    id: numberValue(ledger.id),
    name: String(ledger.name || ""),
    ownerId: numberValue(ledger.ownerId),
  };
}

async function loadMemberRole(conn: any, ledgerId: number, userId: number): Promise<string | null> {
  const rows = rowsOf(await conn.execute(
    `SELECT role FROM ledger_members
     WHERE ledgerId = ? AND userId = ? AND member_type = 'real'
     LIMIT 1`,
    [ledgerId, userId],
  ));
  return rows[0]?.role ? String(rows[0].role) : null;
}

async function assertCanManage(conn: any, ledgerId: number, actor: LedgerMenuActor) {
  const ledger = await loadLedger(conn, ledgerId);
  const memberRole = await loadMemberRole(conn, ledgerId, actor.id);
  const canManage = actor.role === "super_admin"
    || ledger.ownerId === actor.id
    || memberRole === "owner"
    || memberRole === "admin";
  if (!canManage) {
    throw new TRPCError({ code: "FORBIDDEN", message: "只有账本管理员可以编辑菜单" });
  }
  return ledger;
}

async function assertCategory(conn: any, ledgerId: number, categoryId: number) {
  const rows = rowsOf(await conn.execute(
    `SELECT id, name, sort_order FROM ledger_menu_categories
     WHERE id = ? AND ledger_id = ? LIMIT 1`,
    [categoryId, ledgerId],
  ));
  if (!rows[0]) {
    throw new TRPCError({ code: "NOT_FOUND", message: "菜单分类不存在" });
  }
  return rows[0];
}

async function assertItem(conn: any, ledgerId: number, itemId: number) {
  const rows = rowsOf(await conn.execute(
    `SELECT * FROM ledger_menu_items WHERE id = ? AND ledger_id = ? LIMIT 1`,
    [itemId, ledgerId],
  ));
  if (!rows[0]) {
    throw new TRPCError({ code: "NOT_FOUND", message: "菜品不存在" });
  }
  return rows[0];
}

export async function getLedgerMenu(ledgerId: number, actor: LedgerMenuActor): Promise<LedgerMenuPayload> {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");

  const ledger = await loadLedger(conn, ledgerId);
  const memberRole = await loadMemberRole(conn, ledgerId, actor.id);
  const canManage = actor.role === "super_admin"
    || ledger.ownerId === actor.id
    || memberRole === "owner"
    || memberRole === "admin";

  const settingsRows = rowsOf(await conn.execute(
    `SELECT title, subtitle, is_enabled FROM ledger_menu_settings WHERE ledger_id = ? LIMIT 1`,
    [ledgerId],
  ));
  const settings = settingsRows[0];
  if (!settings || numberValue(settings.is_enabled) !== 1) {
    return {
      enabled: false,
      canManage,
      ledgerId,
      ledgerName: ledger.name,
      title: `${ledger.name}菜单`,
      subtitle: "招牌菜 · 活动 · 饮品",
      categories: [],
      itemCount: 0,
      activeItemCount: 0,
    };
  }

  const categoryRows = rowsOf(await conn.execute(
    `SELECT id, name, sort_order FROM ledger_menu_categories
     WHERE ledger_id = ?
     ORDER BY sort_order ASC, id ASC`,
    [ledgerId],
  ));

  const itemRows = rowsOf(await conn.execute(
    `SELECT * FROM ledger_menu_items
     WHERE ledger_id = ?${canManage ? "" : " AND is_active = 1"}
     ORDER BY sort_order ASC, id ASC`,
    [ledgerId],
  ));

  const itemsByCategory = new Map<number, LedgerMenuItem[]>();
  for (const row of itemRows) {
    const item = toItem(row);
    const list = itemsByCategory.get(item.categoryId) || [];
    list.push(item);
    itemsByCategory.set(item.categoryId, list);
  }

  const categories: LedgerMenuCategory[] = categoryRows.map((row) => ({
    id: numberValue(row.id),
    ledgerId,
    name: String(row.name || ""),
    sortOrder: numberValue(row.sort_order),
    items: itemsByCategory.get(numberValue(row.id)) || [],
  }));

  const activeItemCount = itemRows.filter((row) => numberValue(row.is_active) === 1).length;

  return {
    enabled: true,
    canManage,
    ledgerId,
    ledgerName: ledger.name,
    title: textValue(settings.title) || `${ledger.name}菜单`,
    subtitle: textValue(settings.subtitle) || "招牌菜 · 活动 · 饮品",
    categories,
    itemCount: itemRows.length,
    activeItemCount,
  };
}

export async function createLedgerMenuCategory(input: {
  ledgerId: number;
  name: string;
  sortOrder?: number;
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);

  const name = input.name.trim().slice(0, 40);
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写分类名称" });

  let sortOrder = input.sortOrder;
  if (sortOrder === undefined) {
    const rows = rowsOf(await conn.execute(
      `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next_sort
       FROM ledger_menu_categories WHERE ledger_id = ?`,
      [input.ledgerId],
    ));
    sortOrder = numberValue(rows[0]?.next_sort) || 10;
  }

  try {
    const result: any = await conn.execute(
      `INSERT INTO ledger_menu_categories (ledger_id, name, sort_order) VALUES (?, ?, ?)`,
      [input.ledgerId, name, sortOrder],
    );
    const insertId = numberValue(result?.[0]?.insertId);
    return { id: insertId, ledgerId: input.ledgerId, name, sortOrder };
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new TRPCError({ code: "CONFLICT", message: "这个分类已经存在" });
    }
    throw error;
  }
}

export async function updateLedgerMenuCategory(input: {
  ledgerId: number;
  categoryId: number;
  name?: string;
  sortOrder?: number;
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const current = await assertCategory(conn, input.ledgerId, input.categoryId);

  const name = input.name === undefined ? String(current.name || "") : input.name.trim().slice(0, 40);
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写分类名称" });
  const sortOrder = input.sortOrder === undefined ? numberValue(current.sort_order) : input.sortOrder;

  try {
    await conn.execute(
      `UPDATE ledger_menu_categories SET name = ?, sort_order = ?
       WHERE id = ? AND ledger_id = ?`,
      [name, sortOrder, input.categoryId, input.ledgerId],
    );
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new TRPCError({ code: "CONFLICT", message: "这个分类名称已经存在" });
    }
    throw error;
  }
  return { id: input.categoryId, ledgerId: input.ledgerId, name, sortOrder };
}

export async function deleteLedgerMenuCategory(input: {
  ledgerId: number;
  categoryId: number;
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertCategory(conn, input.ledgerId, input.categoryId);

  const rows = rowsOf(await conn.execute(
    `SELECT COUNT(*) AS count FROM ledger_menu_items
     WHERE ledger_id = ? AND category_id = ?`,
    [input.ledgerId, input.categoryId],
  ));
  if (numberValue(rows[0]?.count) > 0) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "这个分类下还有菜品，请先删除或移动菜品",
    });
  }

  await conn.execute(
    `DELETE FROM ledger_menu_categories WHERE id = ? AND ledger_id = ?`,
    [input.categoryId, input.ledgerId],
  );
  return { success: true };
}

export async function createLedgerMenuItem(input: {
  ledgerId: number;
  categoryId: number;
  name: string;
  subtitle?: string | null;
  description?: string | null;
  priceText?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertCategory(conn, input.ledgerId, input.categoryId);

  const name = input.name.trim().slice(0, 80);
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写菜品名称" });

  let sortOrder = input.sortOrder;
  if (sortOrder === undefined) {
    const rows = rowsOf(await conn.execute(
      `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next_sort
       FROM ledger_menu_items WHERE ledger_id = ? AND category_id = ?`,
      [input.ledgerId, input.categoryId],
    ));
    sortOrder = numberValue(rows[0]?.next_sort) || 10;
  }

  const result: any = await conn.execute(
    `INSERT INTO ledger_menu_items
      (ledger_id, category_id, name, subtitle, description, price_text, image_url, is_active, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.ledgerId,
      input.categoryId,
      name,
      textValue(input.subtitle)?.slice(0, 160) || null,
      textValue(input.description)?.slice(0, 2000) || null,
      normalizePrice(input.priceText),
      normalizeImageUrl(input.imageUrl),
      input.isActive === false ? 0 : 1,
      sortOrder,
      input.actor.id,
    ],
  );
  const insertId = numberValue(result?.[0]?.insertId);
  return { id: insertId, ledgerId: input.ledgerId, categoryId: input.categoryId };
}

export async function updateLedgerMenuItem(input: {
  ledgerId: number;
  itemId: number;
  categoryId?: number;
  name?: string;
  subtitle?: string | null;
  description?: string | null;
  priceText?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const current = await assertItem(conn, input.ledgerId, input.itemId);

  const categoryId = input.categoryId === undefined ? numberValue(current.category_id) : input.categoryId;
  await assertCategory(conn, input.ledgerId, categoryId);

  const name = input.name === undefined ? String(current.name || "") : input.name.trim().slice(0, 80);
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写菜品名称" });

  const subtitle = input.subtitle === undefined
    ? textValue(current.subtitle)
    : textValue(input.subtitle)?.slice(0, 160) || null;
  const description = input.description === undefined
    ? textValue(current.description)
    : textValue(input.description)?.slice(0, 2000) || null;
  const priceText = input.priceText === undefined
    ? textValue(current.price_text)
    : normalizePrice(input.priceText);
  const imageUrl = input.imageUrl === undefined
    ? textValue(current.image_url)
    : normalizeImageUrl(input.imageUrl);
  const isActive = input.isActive === undefined
    ? numberValue(current.is_active) === 1
    : input.isActive;
  let sortOrder = input.sortOrder === undefined
    ? numberValue(current.sort_order)
    : input.sortOrder;
  if (
    input.sortOrder === undefined
    && input.categoryId !== undefined
    && input.categoryId !== numberValue(current.category_id)
  ) {
    const rows = rowsOf(await conn.execute(
      `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next_sort
       FROM ledger_menu_items WHERE ledger_id = ? AND category_id = ?`,
      [input.ledgerId, categoryId],
    ));
    sortOrder = numberValue(rows[0]?.next_sort) || 10;
  }

  await conn.execute(
    `UPDATE ledger_menu_items
     SET category_id = ?, name = ?, subtitle = ?, description = ?, price_text = ?,
         image_url = ?, is_active = ?, sort_order = ?
     WHERE id = ? AND ledger_id = ?`,
    [
      categoryId,
      name,
      subtitle,
      description,
      priceText,
      imageUrl,
      isActive ? 1 : 0,
      sortOrder,
      input.itemId,
      input.ledgerId,
    ],
  );
  return { id: input.itemId, ledgerId: input.ledgerId, categoryId, name, isActive, sortOrder };
}

export async function deleteLedgerMenuItem(input: {
  ledgerId: number;
  itemId: number;
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertItem(conn, input.ledgerId, input.itemId);
  await conn.execute(
    `DELETE FROM ledger_menu_items WHERE id = ? AND ledger_id = ?`,
    [input.itemId, input.ledgerId],
  );
  return { success: true };
}

export async function reorderLedgerMenuItems(input: {
  ledgerId: number;
  categoryId: number;
  orderedIds: number[];
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertCategory(conn, input.ledgerId, input.categoryId);

  const rows = rowsOf(await conn.execute(
    `SELECT id FROM ledger_menu_items WHERE ledger_id = ? AND category_id = ?`,
    [input.ledgerId, input.categoryId],
  ));
  const existingIds = new Set(rows.map((row) => numberValue(row.id)));
  const ordered = input.orderedIds.map(Number).filter((id) => Number.isFinite(id) && id > 0);
  if (ordered.length !== existingIds.size || ordered.some((id) => !existingIds.has(id))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "排序列表已过期，请刷新后重试" });
  }

  for (let index = 0; index < ordered.length; index += 1) {
    await conn.execute(
      `UPDATE ledger_menu_items SET sort_order = ?
       WHERE id = ? AND ledger_id = ? AND category_id = ?`,
      [(index + 1) * 10, ordered[index], input.ledgerId, input.categoryId],
    );
  }
  return { success: true };
}

export async function reorderLedgerMenuCategories(input: {
  ledgerId: number;
  orderedIds: number[];
  actor: LedgerMenuActor;
}) {
  await ensureLedgerMenuTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);

  const rows = rowsOf(await conn.execute(
    `SELECT id FROM ledger_menu_categories WHERE ledger_id = ?`,
    [input.ledgerId],
  ));
  const existingIds = new Set(rows.map((row) => numberValue(row.id)));
  const ordered = input.orderedIds.map(Number).filter((id) => Number.isFinite(id) && id > 0);
  if (ordered.length !== existingIds.size || ordered.some((id) => !existingIds.has(id))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "分类排序列表已过期，请刷新后重试" });
  }

  for (let index = 0; index < ordered.length; index += 1) {
    await conn.execute(
      `UPDATE ledger_menu_categories SET sort_order = ?
       WHERE id = ? AND ledger_id = ?`,
      [(index + 1) * 10, ordered[index], input.ledgerId],
    );
  }
  return { success: true };
}

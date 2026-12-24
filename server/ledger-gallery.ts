import { TRPCError } from "@trpc/server";
import { getDbConnection } from "./db";

/**
 * 门店相册（店铺照片 + 菜单融合）。
 *
 * - 105、108 及 109-128 号门店账本共用。
 * - 分类和照片都由商家自己建、自己改标题；菜单仍是独立表（ledger-menu.ts），
 *   相册页以「菜单」分类呈现，菜品卡复用菜单数据。
 * - 只有账本 owner/admin 与系统 super_admin 可编辑，其余成员只读。
 * - 图片由前端压缩后上传到腾讯云 COS，这里只保存 URL。
 */

export type GalleryActor = { id: number; role?: string | null };

export type GalleryImage = {
  id: number;
  ledgerId: number;
  categoryId: number | null;
  title: string;
  caption: string | null;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  createdBy: number | null;
};

export type GalleryCategory = {
  id: number;
  ledgerId: number;
  name: string;
  sortOrder: number;
  coverUrl: string | null;
  images: GalleryImage[];
};

export type GalleryPayload = {
  canManage: boolean;
  ledgerId: number;
  ledgerName: string;
  categories: GalleryCategory[];
  unassigned: GalleryImage[];
  imageCount: number;
  viewMode: "album" | "list";
  albumColumns: 1 | 2;
  listColumns: 1 | 2;
};

export type VenueCover = {
  ledgerId: number;
  ledgerName: string;
  cardUrl: string | null;
  headerUrl: string | null;
  subtitle: string | null;
  canManage: boolean;
};

type RawRow = Record<string, any>;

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

function normalizeUrl(value: string | null | undefined): string | null {
  const text = textValue(value);
  if (!text) return null;
  if (!/^https?:\/\//i.test(text)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "图片地址不正确" });
  }
  return text;
}

function toImage(row: RawRow): GalleryImage {
  return {
    id: numberValue(row.id),
    ledgerId: numberValue(row.ledger_id),
    categoryId: row.category_id === null || row.category_id === undefined ? null : numberValue(row.category_id),
    title: String(row.title || ""),
    caption: textValue(row.caption),
    imageUrl: String(row.image_url || ""),
    isActive: numberValue(row.is_active) === 1,
    sortOrder: numberValue(row.sort_order),
    createdBy: row.created_by === null ? null : numberValue(row.created_by),
  };
}

async function ensureColumn(conn: any, table: string, column: string, definition: string) {
  const rows = rowsOf(await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  ));
  if (rows.length === 0) {
    await conn.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function ensureTablesInternal(): Promise<void> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_gallery_categories (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ledger_id INT NOT NULL,
      name VARCHAR(40) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_ledger_gallery_category_name (ledger_id, name),
      KEY idx_ledger_gallery_category_sort (ledger_id, sort_order, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS ledger_gallery_images (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      ledger_id INT NOT NULL,
      category_id BIGINT UNSIGNED NULL,
      title VARCHAR(80) NOT NULL DEFAULT '',
      caption VARCHAR(160) NULL,
      image_url VARCHAR(1000) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      sort_order INT NOT NULL DEFAULT 0,
      created_by INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_ledger_gallery_image_category_sort (ledger_id, category_id, sort_order, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await conn.execute(`ALTER TABLE ledger_gallery_images MODIFY category_id BIGINT UNSIGNED NULL`).catch(() => undefined);
  await ensureColumn(conn, "ledger_gallery_categories", "cover_url", "VARCHAR(1000) NULL");
  await ensureColumn(conn, "ledgers", "gallery_view", "VARCHAR(16) NOT NULL DEFAULT 'list'");
  await ensureColumn(conn, "ledgers", "gallery_album_columns", "TINYINT NOT NULL DEFAULT 2");
  await ensureColumn(conn, "ledgers", "gallery_list_columns", "TINYINT NOT NULL DEFAULT 1");

  // 门店账本（105、108、109-128）默认播种「门头」「内部环境」两个分类，只播种一次。
  const pending = rowsOf(await conn.execute(
    `SELECT l.id AS ledger_id FROM ledgers l
     WHERE (l.type = 'business')
       AND l.id IN (105, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128)
       AND NOT EXISTS (SELECT 1 FROM ledger_gallery_categories c WHERE c.ledger_id = l.id)
       AND NOT EXISTS (SELECT 1 FROM ledger_gallery_images i WHERE i.ledger_id = l.id)
     LIMIT 500`,
  ));
  for (const row of pending) {
    const ledgerId = numberValue(row.ledger_id);
    if (!ledgerId) continue;
    await conn.execute(
      `INSERT IGNORE INTO ledger_gallery_categories (ledger_id, name, sort_order) VALUES
       (?, '门头', 10), (?, '内部环境', 20), (?, '包间', 30)`,
      [ledgerId, ledgerId, ledgerId],
    );
  }
}

export function ensureGalleryTables(): Promise<void> {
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
    `SELECT id, name, ownerId, gallery_view, gallery_album_columns, gallery_list_columns FROM ledgers WHERE id = ? LIMIT 1`,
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
    viewMode: (String(ledger.gallery_view || "list") === "album" ? "album" : "list") as "album" | "list",
    albumColumns: (numberValue(ledger.gallery_album_columns) === 1 ? 1 : 2) as 1 | 2,
    listColumns: (numberValue(ledger.gallery_list_columns) === 2 ? 2 : 1) as 1 | 2,
  };
}

async function loadMemberRole(conn: any, ledgerId: number, userId: number): Promise<string | null> {
  const rows = rowsOf(await conn.execute(
    `SELECT role FROM ledger_members WHERE ledgerId = ? AND userId = ? AND member_type = 'real' LIMIT 1`,
    [ledgerId, userId],
  ));
  return rows[0]?.role ? String(rows[0].role) : null;
}

async function canManage(conn: any, ledgerId: number, actor: GalleryActor) {
  const ledger = await loadLedger(conn, ledgerId);
  const memberRole = await loadMemberRole(conn, ledgerId, actor.id);
  const ok = actor.role === "super_admin"
    || ledger.ownerId === actor.id
    || memberRole === "owner"
    || memberRole === "admin";
  return { ledger, ok };
}

async function assertCanManage(conn: any, ledgerId: number, actor: GalleryActor) {
  const { ledger, ok } = await canManage(conn, ledgerId, actor);
  if (!ok) {
    throw new TRPCError({ code: "FORBIDDEN", message: "只有账本管理员可以编辑相册" });
  }
  return ledger;
}

async function assertCategory(conn: any, ledgerId: number, categoryId: number) {
  const rows = rowsOf(await conn.execute(
    `SELECT id, name, sort_order, cover_url FROM ledger_gallery_categories WHERE id = ? AND ledger_id = ? LIMIT 1`,
    [categoryId, ledgerId],
  ));
  if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "相册分类不存在" });
  return rows[0];
}

async function assertImage(conn: any, ledgerId: number, imageId: number) {
  const rows = rowsOf(await conn.execute(
    `SELECT * FROM ledger_gallery_images WHERE id = ? AND ledger_id = ? LIMIT 1`,
    [imageId, ledgerId],
  ));
  if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "照片不存在" });
  return rows[0];
}

export async function getGallery(ledgerId: number, actor: GalleryActor): Promise<GalleryPayload> {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const { ledger, ok } = await canManage(conn, ledgerId, actor);

  const categoryRows = rowsOf(await conn.execute(
    `SELECT id, name, sort_order, cover_url FROM ledger_gallery_categories
     WHERE ledger_id = ? ORDER BY sort_order ASC, id ASC`,
    [ledgerId],
  ));
  const imageRows = rowsOf(await conn.execute(
    `SELECT * FROM ledger_gallery_images
     WHERE ledger_id = ?${ok ? "" : " AND is_active = 1"}
     ORDER BY sort_order ASC, id ASC`,
    [ledgerId],
  ));
  const byCategory = new Map<number, GalleryImage[]>();
  const unassigned: GalleryImage[] = [];
  for (const row of imageRows) {
    const image = toImage(row);
    if (image.categoryId === null) {
      unassigned.push(image);
      continue;
    }
    const list = byCategory.get(image.categoryId) || [];
    list.push(image);
    byCategory.set(image.categoryId, list);
  }
  const categories: GalleryCategory[] = categoryRows.map((row) => ({
    id: numberValue(row.id),
    ledgerId,
    name: String(row.name || ""),
    sortOrder: numberValue(row.sort_order),
    coverUrl: textValue(row.cover_url),
    images: byCategory.get(numberValue(row.id)) || [],
  }));
  return {
    canManage: ok,
    ledgerId,
    ledgerName: ledger.name,
    categories,
    unassigned,
    imageCount: imageRows.length,
    viewMode: ledger.viewMode,
    albumColumns: ledger.albumColumns,
    listColumns: ledger.listColumns,
  };
}

export async function createGalleryCategory(input: {
  ledgerId: number; name: string; sortOrder?: number; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const name = input.name.trim().slice(0, 40);
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写分类名称" });
  let sortOrder = input.sortOrder;
  if (sortOrder === undefined) {
    const rows = rowsOf(await conn.execute(
      `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next_sort FROM ledger_gallery_categories WHERE ledger_id = ?`,
      [input.ledgerId],
    ));
    sortOrder = numberValue(rows[0]?.next_sort) || 10;
  }
  try {
    const result: any = await conn.execute(
      `INSERT INTO ledger_gallery_categories (ledger_id, name, sort_order) VALUES (?, ?, ?)`,
      [input.ledgerId, name, sortOrder],
    );
    return { id: numberValue(result?.[0]?.insertId), ledgerId: input.ledgerId, name, sortOrder };
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new TRPCError({ code: "CONFLICT", message: "这个分类已经存在" });
    }
    throw error;
  }
}

export async function updateGalleryCategory(input: {
  ledgerId: number; categoryId: number; name?: string; sortOrder?: number; coverUrl?: string | null; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const current = await assertCategory(conn, input.ledgerId, input.categoryId);
  const name = input.name === undefined ? String(current.name || "") : input.name.trim().slice(0, 40);
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写分类名称" });
  const sortOrder = input.sortOrder === undefined ? numberValue(current.sort_order) : input.sortOrder;
  const coverUrl = input.coverUrl === undefined ? textValue(current.cover_url) : normalizeUrl(input.coverUrl);
  try {
    await conn.execute(
      `UPDATE ledger_gallery_categories SET name = ?, sort_order = ?, cover_url = ? WHERE id = ? AND ledger_id = ?`,
      [name, sortOrder, coverUrl, input.categoryId, input.ledgerId],
    );
  } catch (error: any) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new TRPCError({ code: "CONFLICT", message: "这个分类名称已经存在" });
    }
    throw error;
  }
  return { id: input.categoryId, ledgerId: input.ledgerId, name, sortOrder, coverUrl };
}

export async function deleteGalleryCategory(input: {
  ledgerId: number; categoryId: number; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertCategory(conn, input.ledgerId, input.categoryId);
  const rows = rowsOf(await conn.execute(
    `SELECT COUNT(*) AS count FROM ledger_gallery_images WHERE ledger_id = ? AND category_id = ?`,
    [input.ledgerId, input.categoryId],
  ));
  if (numberValue(rows[0]?.count) > 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "这个分类下还有照片，请先删除或移动照片" });
  }
  await conn.execute(`DELETE FROM ledger_gallery_categories WHERE id = ? AND ledger_id = ?`, [input.categoryId, input.ledgerId]);
  return { success: true };
}

export async function createGalleryImage(input: {
  ledgerId: number; categoryId?: number | null; title: string; caption?: string | null; imageUrl: string;
  isActive?: boolean; sortOrder?: number; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const categoryId = input.categoryId ? input.categoryId : null;
  if (categoryId) await assertCategory(conn, input.ledgerId, categoryId);
  const title = input.title.trim().slice(0, 80);
  if (!title) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写照片标题" });
  const imageUrl = normalizeUrl(input.imageUrl);
  if (!imageUrl) throw new TRPCError({ code: "BAD_REQUEST", message: "请先上传照片" });
  let sortOrder = input.sortOrder;
  if (sortOrder === undefined) {
    const rows = rowsOf(await conn.execute(
      `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next_sort FROM ledger_gallery_images
       WHERE ledger_id = ? AND ${categoryId ? "category_id = ?" : "category_id IS NULL"}`,
      categoryId ? [input.ledgerId, categoryId] : [input.ledgerId],
    ));
    sortOrder = numberValue(rows[0]?.next_sort) || 10;
  }
  const result: any = await conn.execute(
    `INSERT INTO ledger_gallery_images (ledger_id, category_id, title, caption, image_url, is_active, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.ledgerId, categoryId, title, textValue(input.caption), imageUrl,
      input.isActive === false ? 0 : 1, sortOrder, input.actor.id,
    ],
  );
  return { id: numberValue(result?.[0]?.insertId), ledgerId: input.ledgerId, categoryId, title, imageUrl, sortOrder };
}

export async function updateGalleryImage(input: {
  ledgerId: number; imageId: number; categoryId?: number | null; title?: string; caption?: string | null;
  imageUrl?: string | null; isActive?: boolean; sortOrder?: number; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const current = await assertImage(conn, input.ledgerId, input.imageId);
  const currentCategory = current.category_id === null || current.category_id === undefined ? null : numberValue(current.category_id);
  const categoryId = input.categoryId === undefined ? currentCategory : input.categoryId ? input.categoryId : null;
  if (categoryId) await assertCategory(conn, input.ledgerId, categoryId);
  const title = input.title === undefined ? String(current.title || "") : input.title.trim().slice(0, 80);
  if (!title) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写照片标题" });
  const imageUrl = input.imageUrl === undefined ? String(current.image_url || "") : normalizeUrl(input.imageUrl);
  if (!imageUrl) throw new TRPCError({ code: "BAD_REQUEST", message: "请先上传照片" });
  const caption = input.caption === undefined ? textValue(current.caption) : textValue(input.caption);
  const isActive = input.isActive === undefined ? numberValue(current.is_active) : input.isActive ? 1 : 0;
  const sortOrder = input.sortOrder === undefined ? numberValue(current.sort_order) : input.sortOrder;
  await conn.execute(
    `UPDATE ledger_gallery_images SET category_id = ?, title = ?, caption = ?, image_url = ?, is_active = ?, sort_order = ?
     WHERE id = ? AND ledger_id = ?`,
    [categoryId, title, caption, imageUrl, isActive, sortOrder, input.imageId, input.ledgerId],
  );
  return { id: input.imageId, ledgerId: input.ledgerId, categoryId, title, imageUrl, sortOrder };
}

export async function deleteGalleryImage(input: { ledgerId: number; imageId: number; actor: GalleryActor }) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertImage(conn, input.ledgerId, input.imageId);
  await conn.execute(`DELETE FROM ledger_gallery_images WHERE id = ? AND ledger_id = ?`, [input.imageId, input.ledgerId]);
  return { success: true };
}

export async function reorderGalleryImages(input: {
  ledgerId: number; categoryId: number; orderedIds: number[]; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  await assertCategory(conn, input.ledgerId, input.categoryId);
  let order = 10;
  for (const id of input.orderedIds) {
    await conn.execute(
      `UPDATE ledger_gallery_images SET sort_order = ? WHERE id = ? AND ledger_id = ? AND category_id = ?`,
      [order, id, input.ledgerId, input.categoryId],
    );
    order += 10;
  }
  return { success: true };
}

export async function reorderGalleryCategories(input: { ledgerId: number; orderedIds: number[]; actor: GalleryActor }) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  let order = 10;
  for (const id of input.orderedIds) {
    await conn.execute(
      `UPDATE ledger_gallery_categories SET sort_order = ? WHERE id = ? AND ledger_id = ?`,
      [order, id, input.ledgerId],
    );
    order += 10;
  }
  return { success: true };
}

/* ---------------- 门店封面（卡片图、详情页头图、副标题） ---------------- */

export async function getVenueCover(ledgerId: number, actor: GalleryActor): Promise<VenueCover> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const { ledger, ok } = await canManage(conn, ledgerId, actor);
  const rows = rowsOf(await conn.execute(
    `SELECT venue_card_url, venue_header_url, venue_subtitle FROM ledgers WHERE id = ? LIMIT 1`,
    [ledgerId],
  ));
  const row = rows[0] || {};
  return {
    ledgerId,
    ledgerName: ledger.name,
    cardUrl: textValue(row.venue_card_url),
    headerUrl: textValue(row.venue_header_url),
    subtitle: textValue(row.venue_subtitle),
    canManage: ok,
  };
}

export async function updateVenueCover(input: {
  ledgerId: number;
  cardUrl?: string | null;
  headerUrl?: string | null;
  subtitle?: string | null;
  actor: GalleryActor;
}) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  await assertCanManage(conn, input.ledgerId, input.actor);
  const rows = rowsOf(await conn.execute(
    `SELECT venue_card_url, venue_header_url, venue_subtitle FROM ledgers WHERE id = ? LIMIT 1`,
    [input.ledgerId],
  ));
  if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "账本不存在" });
  const current = rows[0];
  const cardUrl = input.cardUrl === undefined ? textValue(current.venue_card_url) : normalizeUrl(input.cardUrl);
  const headerUrl = input.headerUrl === undefined ? textValue(current.venue_header_url) : normalizeUrl(input.headerUrl);
  const subtitle = input.subtitle === undefined ? textValue(current.venue_subtitle) : (input.subtitle || "").trim().slice(0, 160) || null;
  await conn.execute(
    `UPDATE ledgers SET venue_card_url = ?, venue_header_url = ?, venue_subtitle = ? WHERE id = ?`,
    [cardUrl, headerUrl, subtitle, input.ledgerId],
  );
  return { ledgerId: input.ledgerId, cardUrl, headerUrl, subtitle };
}

/* ---------------- 相册展示 / 陈列展示 切换 ---------------- */

export async function updateGalleryView(input: {
  ledgerId: number; viewMode?: "album" | "list"; albumColumns?: 1 | 2; listColumns?: 1 | 2; actor: GalleryActor;
}) {
  await ensureGalleryTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database not available");
  const ledger = await assertCanManage(conn, input.ledgerId, input.actor);
  const albumColumns = input.albumColumns || ledger.albumColumns;
  const listColumns = input.listColumns || ledger.listColumns;
  const viewMode = input.viewMode || ledger.viewMode;
  await conn.execute(
    `UPDATE ledgers SET gallery_view = ?, gallery_album_columns = ?, gallery_list_columns = ? WHERE id = ?`,
    [viewMode, albumColumns, listColumns, input.ledgerId],
  );
  return { ledgerId: input.ledgerId, viewMode, albumColumns, listColumns };
}

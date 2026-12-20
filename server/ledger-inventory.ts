import { TRPCError } from "@trpc/server";
import { randomBytes } from "crypto";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { addTransaction, deleteTransaction } from "./db-ledger";

/**
 * 共享账本库存（第一阶段：物品管理 + 入库）。
 *
 * 设计原则：
 * - 库存区域默认空白，记什么物品、入库方式（手动 / 标签 / 扫码）全部由商家自己决定。
 * - 表结构按 ledgerId 隔离，所有账本可复用；前端入口只对共享账本（business）开放。
 * - 入库时如勾选“同时记一笔支出”，复用 dbLedger.addTransaction 生成一条普通支出账目，
 *   库存流水记录关联的账目 ID；撤销入库时同步撤销。
 */

export type InventoryActor = {
  id: number;
  role?: string | null;
};

export type InventoryInMode = "manual" | "tag" | "scan";
export type InventoryMoveKind = "in" | "out" | "adjust";

export type InventoryItem = {
  id: number;
  ledgerId: number;
  name: string;
  spec: string | null;
  unit: string | null;
  price: number;
  stockQty: number;
  warnQty: number | null;
  tag: string | null;
  categoryId: number | null;
  categoryPath: string | null;
  inMode: InventoryInMode;
  scanCode: string | null;
  barcodes: string[];
  sortOrder: number;
  createdBy: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  lastMoveAt: string | null;
  lastOperatorName: string | null;
  warn: boolean;
};

export type InventoryMove = {
  id: number;
  ledgerId: number;
  itemId: number;
  itemName: string;
  unit: string | null;
  kind: InventoryMoveKind;
  qty: number;
  unitPrice: number;
  amount: number;
  stockBefore: number;
  stockAfter: number;
  source: InventoryInMode;
  batchNo: string | null;
  recordId: number | null;
  note: string | null;
  supplier: string | null;
  operatorId: number | null;
  operatorName: string | null;
  createdAt: string | null;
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

function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : String(round3(n));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function textValue(value: any): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function dateTimeText(value: any): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    const t = value.getTime();
    return new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 19).replace("T", " ");
  }
  return String(value);
}

function parseBarcodes(value: any): string[] {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.map((v) => String(v)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function todayInChina(): string {
  const now = new Date();
  const china = new Date(now.getTime() + 8 * 3600 * 1000);
  return china.toISOString().slice(0, 10);
}

const ITEMS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS ledger_inventory_items (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    ledger_id INT NOT NULL,
    name VARCHAR(80) NOT NULL,
    spec VARCHAR(120) NULL,
    unit VARCHAR(20) NULL,
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    stock_qty DECIMAL(14,3) NOT NULL DEFAULT 0,
    warn_qty DECIMAL(14,3) NULL,
    tag VARCHAR(40) NULL,
    category_id INT NULL,
    category_path VARCHAR(300) NULL,
    in_mode VARCHAR(10) NOT NULL DEFAULT 'manual',
    scan_code VARCHAR(120) NULL,
    barcodes TEXT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_inv_item_ledger (ledger_id, is_active, sort_order, id),
    KEY idx_inv_item_code (ledger_id, scan_code)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

const MOVES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS ledger_inventory_moves (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    ledger_id INT NOT NULL,
    item_id BIGINT UNSIGNED NOT NULL,
    item_name VARCHAR(80) NOT NULL,
    unit VARCHAR(20) NULL,
    kind VARCHAR(10) NOT NULL,
    qty DECIMAL(14,3) NOT NULL,
    unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
    amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    stock_before DECIMAL(14,3) NOT NULL DEFAULT 0,
    stock_after DECIMAL(14,3) NOT NULL DEFAULT 0,
    source VARCHAR(10) NOT NULL DEFAULT 'manual',
    batch_no VARCHAR(40) NULL,
    record_id INT NULL,
    note VARCHAR(300) NULL,
    supplier VARCHAR(80) NULL,
    operator_id INT NULL,
    deleted_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_inv_move_ledger (ledger_id, created_at, id),
    KEY idx_inv_move_item (ledger_id, item_id, id),
    KEY idx_inv_move_record (record_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

async function ensureTablesInternal(): Promise<void> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("Database connection failed");
  await conn.execute(ITEMS_TABLE_SQL);
  await conn.execute(MOVES_TABLE_SQL);
  // 旧表补列：物品分类（与账本三级分类同一套）
  const cols = rowsOf(await conn.execute(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ledger_inventory_items'`,
  )).map((r) => String(r.name).toLowerCase());
  if (!cols.includes("category_id")) {
    await conn.execute(`ALTER TABLE ledger_inventory_items ADD COLUMN category_id INT NULL AFTER tag`);
  }
  if (!cols.includes("category_path")) {
    await conn.execute(`ALTER TABLE ledger_inventory_items ADD COLUMN category_path VARCHAR(300) NULL AFTER category_id`);
  }
}

export function ensureLedgerInventoryTables(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = ensureTablesInternal().catch((error) => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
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

/** 校验账本存在且当前用户是账本成员；返回该用户是否为管理者。 */
export async function assertInventoryMember(ledgerId: number, actor: InventoryActor): Promise<{ canManage: boolean }> {
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  const ledgerRows = rowsOf(await conn.execute(
    `SELECT id, ownerId, type FROM ledgers WHERE id = ? LIMIT 1`,
    [ledgerId],
  ));
  const ledger = ledgerRows[0];
  if (!ledger) throw new TRPCError({ code: "NOT_FOUND", message: "账本不存在" });
  // 库存只对“生意账本”（门店账本）开通，其他类型账本不支持
  if (String(ledger.type || "") !== "business") {
    throw new TRPCError({ code: "FORBIDDEN", message: "该账本没有开通库存，库存仅用于门店账本" });
  }
  const memberRole = await loadMemberRole(conn, ledgerId, actor.id);
  if (!memberRole && actor.role !== "super_admin" && numberValue(ledger.ownerId) !== actor.id) {
    throw new TRPCError({ code: "FORBIDDEN", message: "您不是该账本的成员" });
  }
  const canManage = actor.role === "super_admin"
    || numberValue(ledger.ownerId) === actor.id
    || memberRole === "owner"
    || memberRole === "admin";
  return { canManage };
}

function mapItem(row: RawRow, operatorNames: Map<number, string>): InventoryItem {
  const stockQty = numberValue(row.stock_qty);
  const warnQty = row.warn_qty === null || row.warn_qty === undefined ? null : numberValue(row.warn_qty);
  const lastOperator = row.last_operator_id === null || row.last_operator_id === undefined
    ? null
    : numberValue(row.last_operator_id);
  return {
    id: numberValue(row.id),
    ledgerId: numberValue(row.ledger_id),
    name: String(row.name || ""),
    spec: textValue(row.spec),
    unit: textValue(row.unit),
    price: numberValue(row.price),
    stockQty: round3(stockQty),
    warnQty,
    tag: textValue(row.tag),
    categoryId: row.category_id === null || row.category_id === undefined ? null : numberValue(row.category_id),
    categoryPath: textValue(row.category_path),
    inMode: (["manual", "tag", "scan"].includes(String(row.in_mode)) ? String(row.in_mode) : "manual") as InventoryInMode,
    scanCode: textValue(row.scan_code),
    barcodes: parseBarcodes(row.barcodes),
    sortOrder: numberValue(row.sort_order),
    createdBy: row.created_by === null ? null : numberValue(row.created_by),
    createdAt: dateTimeText(row.created_at),
    updatedAt: dateTimeText(row.updated_at),
    lastMoveAt: dateTimeText(row.last_move_at),
    lastOperatorName: lastOperator ? operatorNames.get(lastOperator) || null : null,
    warn: warnQty !== null && warnQty > 0 && stockQty <= warnQty,
  };
}

function mapMove(row: RawRow): InventoryMove {
  const kind = String(row.kind);
  return {
    id: numberValue(row.id),
    ledgerId: numberValue(row.ledger_id),
    itemId: numberValue(row.item_id),
    itemName: String(row.item_name || ""),
    unit: textValue(row.unit),
    kind: (kind === "out" || kind === "adjust" ? kind : "in") as InventoryMoveKind,
    qty: round3(numberValue(row.qty)),
    unitPrice: numberValue(row.unit_price),
    amount: round2(numberValue(row.amount)),
    stockBefore: round3(numberValue(row.stock_before)),
    stockAfter: round3(numberValue(row.stock_after)),
    source: (String(row.source || "manual") as InventoryInMode),
    batchNo: textValue(row.batch_no),
    recordId: row.record_id === null ? null : numberValue(row.record_id),
    note: textValue(row.note),
    supplier: textValue(row.supplier),
    operatorId: row.operator_id === null ? null : numberValue(row.operator_id),
    operatorName: textValue(row.operator_name),
    createdAt: dateTimeText(row.created_at),
  };
}

export async function getLedgerInventory(ledgerId: number, actor: InventoryActor) {
  await ensureLedgerInventoryTables();
  const { canManage } = await assertInventoryMember(ledgerId, actor);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });

  const itemRows = rowsOf(await conn.execute(
    `SELECT i.*, lm.last_move_at, lm.last_operator_id
     FROM ledger_inventory_items i
     LEFT JOIN (
       SELECT m.item_id, MAX(m.created_at) AS last_move_at,
         SUBSTRING_INDEX(GROUP_CONCAT(m.operator_id ORDER BY m.id DESC), ',', 1) AS last_operator_id
       FROM ledger_inventory_moves m
       WHERE m.ledger_id = ? AND m.deleted_at IS NULL
       GROUP BY m.item_id
     ) lm ON lm.item_id = i.id
     WHERE i.ledger_id = ? AND i.is_active = 1
     ORDER BY i.sort_order ASC, i.id ASC`,
    [ledgerId, ledgerId],
  ));

  const operatorIds = Array.from(new Set(itemRows.map((r) => numberValue(r.last_operator_id)).filter(Boolean)));
  const operatorNames = new Map<number, string>();
  if (operatorIds.length > 0) {
    const userRows = rowsOf(await conn.execute(
      `SELECT id, COALESCE(NULLIF(name, ''), NULLIF(nickname, ''), username) AS display_name FROM users WHERE id IN (${operatorIds.map(() => "?").join(",")})`,
      operatorIds,
    ));
    for (const u of userRows) operatorNames.set(numberValue(u.id), String(u.display_name || ""));
  }

  const items = itemRows.map((row) => mapItem(row, operatorNames));
  const tags = Array.from(new Set(items.map((i) => i.tag).filter((t): t is string => !!t)));

  const moveRows = rowsOf(await conn.execute(
    `SELECT m.*, u.name AS operator_name
     FROM ledger_inventory_moves m
     LEFT JOIN users u ON u.id = m.operator_id
     WHERE m.ledger_id = ? AND m.deleted_at IS NULL
     ORDER BY m.id DESC LIMIT 120`,
    [ledgerId],
  ));
  const moves = moveRows.map(mapMove);

  const warnCount = items.filter((i) => i.warn).length;
  const stockValue = round2(items.reduce((sum, i) => sum + i.stockQty * i.price, 0));
  const totalQty = round3(items.reduce((sum, i) => sum + i.stockQty, 0));

  return {
    canManage,
    items,
    tags,
    moves,
    summary: { itemCount: items.length, warnCount, stockValue, totalQty },
  };
}

function randomCode(length = 6): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export async function saveLedgerInventoryItem(input: {
  ledgerId: number;
  itemId?: number | null;
  name: string;
  spec?: string | null;
  unit?: string | null;
  price?: number;
  warnQty?: number | null;
  tag?: string | null;
  categoryId?: number | null;
  categoryPath?: string | null;
  inMode: InventoryInMode;
  barcodes?: string[];
  openingQty?: number | null;
  actor: InventoryActor;
}) {
  await ensureLedgerInventoryTables();
  const { canManage } = await assertInventoryMember(input.ledgerId, input.actor);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });

  const name = input.name.trim();
  if (!name) throw new TRPCError({ code: "BAD_REQUEST", message: "请填写物品名称" });
  const spec = textValue(input.spec);
  const unit = textValue(input.unit);
  const price = Math.max(0, round2(numberValue(input.price)));
  const warnQty = input.warnQty === null || input.warnQty === undefined || Number.isNaN(Number(input.warnQty))
    ? null
    : Math.max(0, round3(Number(input.warnQty)));
  const tag = textValue(input.tag);
  const categoryId = input.categoryId ? numberValue(input.categoryId) || null : null;
  const categoryPath = categoryId ? textValue(input.categoryPath) : null;
  const inMode = (["manual", "tag", "scan"].includes(input.inMode) ? input.inMode : "manual") as InventoryInMode;
  const barcodes = Array.from(new Set((input.barcodes || []).map((c) => String(c).trim()).filter(Boolean))).slice(0, 20);

  if (input.itemId) {
    const rows = rowsOf(await conn.execute(
      `SELECT * FROM ledger_inventory_items WHERE id = ? AND ledger_id = ? AND is_active = 1 LIMIT 1`,
      [input.itemId, input.ledgerId],
    ));
    const existing = rows[0];
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "物品不存在" });
    // 补货预警由管理员设置：成员编辑物品时保留原预警值
    const nextWarnQty = canManage
      ? warnQty
      : (existing.warn_qty === null || existing.warn_qty === undefined ? null : numberValue(existing.warn_qty));
    await conn.execute(
      `UPDATE ledger_inventory_items
       SET name = ?, spec = ?, unit = ?, price = ?, warn_qty = ?, tag = ?, category_id = ?, category_path = ?, in_mode = ?, barcodes = ?
       WHERE id = ? AND ledger_id = ?`,
      [name, spec, unit, price, nextWarnQty, tag, categoryId, categoryPath, inMode, JSON.stringify(barcodes), input.itemId, input.ledgerId],
    );
    // 修改“当前库存”时写入一条调整流水，保证台账可追溯。
    const openingQty = input.openingQty === null || input.openingQty === undefined ? null : round3(Number(input.openingQty));
    if (openingQty !== null && Number.isFinite(openingQty) && openingQty !== numberValue(existing.stock_qty)) {
      const before = numberValue(existing.stock_qty);
      await conn.execute(`UPDATE ledger_inventory_items SET stock_qty = ? WHERE id = ?`, [openingQty, input.itemId]);
      await conn.execute(
        `INSERT INTO ledger_inventory_moves (ledger_id, item_id, item_name, unit, kind, qty, unit_price, amount, stock_before, stock_after, source, note, operator_id)
         VALUES (?, ?, ?, ?, 'adjust', ?, ?, 0, ?, ?, 'manual', ?, ?)`,
        [input.ledgerId, input.itemId, name, unit, round3(Math.abs(openingQty - before)), price, before, openingQty, "修改库存数量", input.actor.id],
      );
    }
    return { id: input.itemId, existing: false };
  }

  // 新建时先查重：同名物品直接复用，避免同一件东西因写法不同被记成两样。
  const sameName = rowsOf(await conn.execute(
    `SELECT id FROM ledger_inventory_items
     WHERE ledger_id = ? AND is_active = 1 AND LOWER(TRIM(name)) = LOWER(TRIM(?))
     ORDER BY id ASC LIMIT 1`,
    [input.ledgerId, name],
  ));
  if (sameName[0]) {
    return { id: numberValue(sameName[0].id), existing: true };
  }

  const openingQty = input.openingQty === null || input.openingQty === undefined ? 0 : round3(Number(input.openingQty));
  const sortRows = rowsOf(await conn.execute(
    `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next_order FROM ledger_inventory_items WHERE ledger_id = ?`,
    [input.ledgerId],
  ));
  const sortOrder = numberValue(sortRows[0]?.next_order) || 10;
  const [result] = await conn.execute(
    `INSERT INTO ledger_inventory_items
      (ledger_id, name, spec, unit, price, stock_qty, warn_qty, tag, category_id, category_path, in_mode, barcodes, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.ledgerId, name, spec, unit, price, Number.isFinite(openingQty) ? openingQty : 0, canManage ? warnQty : null, tag, categoryId, categoryPath, inMode, JSON.stringify(barcodes), sortOrder, input.actor.id],
  ) as any;
  const itemId = numberValue(result?.insertId);
  if (Number.isFinite(openingQty) && openingQty > 0) {
    await conn.execute(
      `INSERT INTO ledger_inventory_moves (ledger_id, item_id, item_name, unit, kind, qty, unit_price, amount, stock_before, stock_after, source, note, operator_id)
       VALUES (?, ?, ?, ?, 'adjust', ?, ?, 0, 0, ?, 'manual', ?, ?)`,
      [input.ledgerId, itemId, name, unit, openingQty, price, openingQty, "新建物品初始库存", input.actor.id],
    );
  }
  return { id: itemId, existing: false };
}

export async function deleteLedgerInventoryItem(input: {
  ledgerId: number;
  itemId: number;
  actor: InventoryActor;
}) {
  await ensureLedgerInventoryTables();
  const { canManage } = await assertInventoryMember(input.ledgerId, input.actor);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  const rows = rowsOf(await conn.execute(
    `SELECT id, created_by FROM ledger_inventory_items WHERE id = ? AND ledger_id = ? AND is_active = 1 LIMIT 1`,
    [input.itemId, input.ledgerId],
  ));
  if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "物品不存在" });
  if (!canManage && numberValue(rows[0].created_by) !== input.actor.id) {
    throw new TRPCError({ code: "FORBIDDEN", message: "只有物品创建人或账本管理员可以删除" });
  }
  await conn.execute(`UPDATE ledger_inventory_items SET is_active = 0 WHERE id = ? AND ledger_id = ?`, [input.itemId, input.ledgerId]);
  return { ok: true };
}

/** 为扫码物品生成专属二维码内容（首次需要时生成并保存）。 */
export async function ensureInventoryItemScanCode(input: {
  ledgerId: number;
  itemId: number;
  actor: InventoryActor;
}): Promise<string> {
  await ensureLedgerInventoryTables();
  await assertInventoryMember(input.ledgerId, input.actor);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  const rows = rowsOf(await conn.execute(
    `SELECT id, scan_code FROM ledger_inventory_items WHERE id = ? AND ledger_id = ? AND is_active = 1 LIMIT 1`,
    [input.itemId, input.ledgerId],
  ));
  if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "物品不存在" });
  const existing = textValue(rows[0].scan_code);
  if (existing) return existing;
  const code = `HYJINV|${input.ledgerId}|${input.itemId}|${randomCode(6)}`;
  await conn.execute(`UPDATE ledger_inventory_items SET scan_code = ? WHERE id = ? AND ledger_id = ?`, [code, input.itemId, input.ledgerId]);
  return code;
}

export async function resolveInventoryScanCode(input: {
  ledgerId: number;
  code: string;
  actor: InventoryActor;
}) {
  await ensureLedgerInventoryTables();
  await assertInventoryMember(input.ledgerId, input.actor);
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  const code = input.code.trim();
  if (!code) throw new TRPCError({ code: "BAD_REQUEST", message: "没有识别到二维码内容" });
  let rows = rowsOf(await conn.execute(
    `SELECT * FROM ledger_inventory_items WHERE ledger_id = ? AND is_active = 1 AND scan_code = ? LIMIT 1`,
    [input.ledgerId, code],
  ));
  if (!rows[0]) {
    rows = rowsOf(await conn.execute(
      `SELECT * FROM ledger_inventory_items
       WHERE ledger_id = ? AND is_active = 1
         AND barcodes IS NOT NULL
         AND JSON_VALID(barcodes)
         AND JSON_CONTAINS(barcodes, JSON_QUOTE(?))
       LIMIT 1`,
      [input.ledgerId, code],
    ));
  }
  if (!rows[0]) {
    // 其他账本的系统码给出明确提示，避免误扫。
    if (code.startsWith("HYJINV|")) {
      throw new TRPCError({ code: "NOT_FOUND", message: "这个二维码属于其他账本的物品" });
    }
    throw new TRPCError({ code: "NOT_FOUND", message: "未识别这个码，请先在物品设置里绑定" });
  }
  return mapItem(rows[0], new Map());
}

export type InventoryInboundLine = {
  itemId: number;
  qty: number;
  unitPrice?: number | null;
};

export async function createInventoryInbound(input: {
  ledgerId: number;
  actor: InventoryActor;
  items: InventoryInboundLine[];
  source: InventoryInMode;
  tag?: string | null;
  supplier?: string | null;
  note?: string | null;
  /** 已生成的账目 ID（记账时顺手入库），写入流水便于追溯与撤销。 */
  recordId?: number | null;
  expense?: {
    enabled: boolean;
    categoryId?: number | null;
    amount?: number | null;
    description?: string | null;
  } | null;
}) {
  await ensureLedgerInventoryTables();
  await assertInventoryMember(input.ledgerId, input.actor);

  const lines = new Map<number, InventoryInboundLine>();
  for (const line of input.items) {
    const qty = round3(Number(line.qty));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const prev = lines.get(line.itemId);
    if (prev) {
      prev.qty = round3(prev.qty + qty);
      if (line.unitPrice !== undefined && line.unitPrice !== null && Number(line.unitPrice) >= 0) prev.unitPrice = Number(line.unitPrice);
    } else {
      lines.set(line.itemId, { itemId: line.itemId, qty, unitPrice: line.unitPrice === undefined ? null : line.unitPrice });
    }
  }
  if (lines.size === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "请先添加入库物品和数量" });

  const tx = await getDbTransactionConnection();
  if (!tx) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  const ids = Array.from(lines.keys());
  const batchNo = `B${Date.now().toString(36).toUpperCase()}${randomCode(4)}`;
  const supplier = textValue(input.supplier);
  const note = textValue(input.note);
  let totalQty = 0;
  let totalAmount = 0;

  try {
    await tx.beginTransaction();
    const rows = rowsOf(await tx.execute(
      `SELECT * FROM ledger_inventory_items
       WHERE ledger_id = ? AND is_active = 1 AND id IN (${ids.map(() => "?").join(",")})
       FOR UPDATE`,
      [input.ledgerId, ...ids],
    ));
    const byId = new Map(rows.map((r) => [numberValue(r.id), r]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length > 0) throw new TRPCError({ code: "NOT_FOUND", message: "部分物品不存在或已删除，请刷新后重试" });

    for (const line of lines.values()) {
      const row = byId.get(line.itemId)!;
      const before = numberValue(row.stock_qty);
      const after = round3(before + line.qty);
      const price = line.unitPrice !== null && line.unitPrice !== undefined && Number(line.unitPrice) >= 0
        ? round2(Number(line.unitPrice))
        : numberValue(row.price);
      const amount = round2(line.qty * price);
      await tx.execute(`UPDATE ledger_inventory_items SET stock_qty = ?, price = ? WHERE id = ?`, [after, price, line.itemId]);
      await tx.execute(
        `INSERT INTO ledger_inventory_moves
          (ledger_id, item_id, item_name, unit, kind, qty, unit_price, amount, stock_before, stock_after, source, batch_no, note, supplier, operator_id)
         VALUES (?, ?, ?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [input.ledgerId, line.itemId, String(row.name || ""), textValue(row.unit), line.qty, price, amount, before, after, input.source, batchNo, note, supplier, input.actor.id],
      );
      totalQty = round3(totalQty + line.qty);
      totalAmount = round2(totalAmount + amount);
    }
    await tx.commit();
  } catch (error) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw error;
  }

  let recordId: number | null = input.recordId ? numberValue(input.recordId) || null : null;
  if (recordId) {
    const conn = await getDbConnection();
    if (conn) {
      await conn.execute(
        `UPDATE ledger_inventory_moves SET record_id = ? WHERE ledger_id = ? AND batch_no = ? AND deleted_at IS NULL`,
        [recordId, input.ledgerId, batchNo],
      );
    }
  }
  let expenseError: string | null = null;
  const expense = input.expense;
  const expenseAmount = expense && expense.enabled
    ? (expense.amount !== null && expense.amount !== undefined && Number(expense.amount) > 0 ? round2(Number(expense.amount)) : totalAmount)
    : 0;
  if (expense && expense.enabled && expenseAmount > 0) {
    if (!expense.categoryId) {
      expenseError = "库存已入库，但没有选择支出分类，未生成支出账目";
    } else {
      try {
        const description = textValue(expense.description)
          || `入库 ${lines.size} 种，共 ${totalQty}`;
        const result = await addTransaction({
          ledgerId: input.ledgerId,
          userId: input.actor.id,
          type: "expense",
          amount: expenseAmount,
          categoryId: expense.categoryId,
          description: supplier ? `${description}（${supplier}）` : description,
          transactionDate: todayInChina(),
        });
        recordId = numberValue(result?.id) || null;
        if (recordId) {
          const conn = await getDbConnection();
          if (conn) {
            await conn.execute(
              `UPDATE ledger_inventory_moves SET record_id = ? WHERE ledger_id = ? AND batch_no = ? AND deleted_at IS NULL`,
              [recordId, input.ledgerId, batchNo],
            );
          }
        }
      } catch (error: any) {
        expenseError = `库存已入库，但支出记账失败：${error?.message || "未知错误"}`;
      }
    }
  }

  return { batchNo, totalQty, totalAmount, expenseAmount, recordId, expenseError };
}

/** 出库：领用 / 消耗，按当前单价扣减库存，不生成账目（仅记流水）。 */
export async function createInventoryOutbound(input: {
  ledgerId: number;
  actor: InventoryActor;
  items: { itemId: number; qty: number }[];
  note?: string | null;
}) {
  await ensureLedgerInventoryTables();
  await assertInventoryMember(input.ledgerId, input.actor);

  const lines = new Map<number, number>();
  for (const line of input.items) {
    const qty = round3(Number(line.qty));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    lines.set(line.itemId, round3((lines.get(line.itemId) || 0) + qty));
  }
  if (lines.size === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "请先添加出库物品和数量" });

  const tx = await getDbTransactionConnection();
  if (!tx) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  const ids = Array.from(lines.keys());
  const batchNo = `O${Date.now().toString(36).toUpperCase()}${randomCode(4)}`;
  const note = textValue(input.note);
  let totalQty = 0;
  let totalAmount = 0;

  try {
    await tx.beginTransaction();
    const rows = rowsOf(await tx.execute(
      `SELECT * FROM ledger_inventory_items
       WHERE ledger_id = ? AND is_active = 1 AND id IN (${ids.map(() => "?").join(",")})
       FOR UPDATE`,
      [input.ledgerId, ...ids],
    ));
    const byId = new Map(rows.map((r) => [numberValue(r.id), r]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length > 0) throw new TRPCError({ code: "NOT_FOUND", message: "部分物品不存在或已删除，请刷新后重试" });
    for (const [itemId, qty] of Array.from(lines.entries())) {
      const row = byId.get(itemId)!;
      const before = numberValue(row.stock_qty);
      if (qty > before + 0.0001) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `「${String(row.name || "")}」现有 ${formatQty(before)}，不够出库 ${formatQty(qty)}` });
      }
      const after = round3(before - qty);
      const price = numberValue(row.price);
      const amount = round2(qty * price);
      await tx.execute(`UPDATE ledger_inventory_items SET stock_qty = ? WHERE id = ?`, [after, itemId]);
      await tx.execute(
        `INSERT INTO ledger_inventory_moves
          (ledger_id, item_id, item_name, unit, kind, qty, unit_price, amount, stock_before, stock_after, source, batch_no, note, supplier, operator_id)
         VALUES (?, ?, ?, ?, 'out', ?, ?, ?, ?, ?, 'manual', ?, ?, NULL, ?)`,
        [input.ledgerId, itemId, String(row.name || ""), textValue(row.unit), qty, price, amount, before, after, batchNo, note, input.actor.id],
      );
      totalQty = round3(totalQty + qty);
      totalAmount = round2(totalAmount + amount);
    }
    await tx.commit();
  } catch (error) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw error;
  }
  return { batchNo, totalQty, totalAmount };
}

/** 撤销一次入库 / 出库：恢复库存并撤销关联支出（仅管理者）。 */
export async function revokeInventoryMove(input: {
  ledgerId: number;
  moveId: number;
  actor: InventoryActor;
}) {
  await ensureLedgerInventoryTables();
  const { canManage } = await assertInventoryMember(input.ledgerId, input.actor);
  if (!canManage) throw new TRPCError({ code: "FORBIDDEN", message: "只有账本管理员可以撤销出入库记录" });

  const tx = await getDbTransactionConnection();
  if (!tx) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库连接失败" });
  let recordId: number | null = null;
  try {
    await tx.beginTransaction();
    const rows = rowsOf(await tx.execute(
      `SELECT * FROM ledger_inventory_moves WHERE id = ? AND ledger_id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE`,
      [input.moveId, input.ledgerId],
    ));
    const move = rows[0];
    if (!move) throw new TRPCError({ code: "NOT_FOUND", message: "库存记录不存在或已撤销" });
    const kind = String(move.kind);
    if (kind !== "in" && kind !== "out") throw new TRPCError({ code: "BAD_REQUEST", message: "盘点调整不能撤销，可在物品里直接改库存" });
    const qty = numberValue(move.qty);
    const itemRows = rowsOf(await tx.execute(
      `SELECT * FROM ledger_inventory_items WHERE id = ? AND ledger_id = ? LIMIT 1 FOR UPDATE`,
      [numberValue(move.item_id), input.ledgerId],
    ));
    const item = itemRows[0];
    if (item) {
      const next = kind === "out"
        ? round3(numberValue(item.stock_qty) + qty)
        : round3(numberValue(item.stock_qty) - qty);
      await tx.execute(`UPDATE ledger_inventory_items SET stock_qty = ? WHERE id = ?`, [next, numberValue(item.id)]);
    }
    await tx.execute(`UPDATE ledger_inventory_moves SET deleted_at = NOW() WHERE id = ?`, [input.moveId]);
    recordId = move.record_id === null ? null : numberValue(move.record_id);
    await tx.commit();
  } catch (error) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw error;
  }

  let expenseError: string | null = null;
  if (recordId) {
    try {
      await deleteTransaction(recordId, input.actor.id);
    } catch (error: any) {
      expenseError = `库存已撤销，但支出账目撤销失败：${error?.message || "未知错误"}`;
    }
  }
  return { ok: true, expenseError };
}

/**
 * ETH 时间认领：业务实现（52 号账本）。
 * 规则依据：《ETH 时间认领：规则书与前端开发规格》v1.0。
 *
 * - 入场 / 付款从用户统一 USDT 钱包余额扣除（af_manual_balances [consume]，ledger_id=52），
 *   提现退回同一钱包（[refund]）。所有资金变动与认领行更新在同一数据库事务中完成。
 * - 精确金额计算使用 1e-8 最小单位 bigint，数据库以 DECIMAL(36,18) 存储。
 * - 每日 00:00（北京时间）结算：active 增加公司时间 CT；active/full_paid/sold 增加客户时间 UT；
 *   CT 冻结且 G=0 转时间还清；active 且结算价 ≤ 安全线转终止。
 */
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { assertGlobalWalletDebit, getGlobalWalletFundingBalance, withGlobalWalletTransaction } from "./wallet-funding-guard";
import {
  ETH_CLAIM_LEDGER_ID,
  calcClaim,
  decimalToNumber,
  isDecimalText,
  normalizeEthClaimConfig,
  resolveEntryBps,
  statusMessage,
  validateEthClaimConfig,
  type EthClaimConfig,
  type EthClaimStatus,
  type EthClaimTier,
} from "../shared/eth-claim";
import { aggregateEthClaimPrice, fetchWindowLow, getEthClaimPrice, getEthClaimPriceForDisplay, getSolUsdtPrice, getSolUsdtPriceForDisplay, type EthClaimPriceSnapshot } from "./eth-claim-price";

const SCALE = 100_000_000n;
const DAY_MS = 86_400_000;
const MAX_PAY_AMOUNT = 1_000_000_000n * SCALE; // 单笔金额绝对上限，防止异常输入
const SETTLEMENT_RETRY_MS = 10 * 60 * 1000;
const SETTLEMENT_MAX_ATTEMPTS = 6;

const TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS eth_claim_config (
    id INT NOT NULL PRIMARY KEY,
    config_json MEDIUMTEXT NOT NULL,
    updated_by INT NULL,
    updated_at_ms BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS eth_claims (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    order_no VARCHAR(8) NULL,
    symbol VARCHAR(8) NOT NULL DEFAULT 'ETH',
    user_id INT NOT NULL,
    ledger_id INT NOT NULL,
    created_at_ms BIGINT NOT NULL,
    updated_at_ms BIGINT NOT NULL,
    p0 DECIMAL(36,18) NOT NULL,
    qty INT NOT NULL,
    entry_pct DECIMAL(12,6) NOT NULL,
    entry_bps INT NOT NULL,
    tier VARCHAR(16) NOT NULL,
    status VARCHAR(16) NOT NULL,
    total_paid DECIMAL(36,18) NOT NULL DEFAULT 0,
    balance DECIMAL(36,18) NOT NULL DEFAULT 0,
    company_time DECIMAL(40,8) NOT NULL DEFAULT 0,
    client_time DECIMAL(40,8) NOT NULL DEFAULT 0,
    ct_frozen TINYINT NOT NULL DEFAULT 0,
    last_settle_date VARCHAR(10) NOT NULL,
    full_paid_at_ms BIGINT NULL,
    sold_at_ms BIGINT NULL,
    sale_proceeds DECIMAL(36,18) NULL,
    terminated_at_ms BIGINT NULL,
    terminated_price DECIMAL(36,18) NULL,
    withdrawn_total DECIMAL(36,18) NOT NULL DEFAULT 0,
    UNIQUE KEY uk_eth_claim_order_no (order_no),
    KEY idx_user_updated (user_id, updated_at_ms),
    KEY idx_status_settle (status, last_settle_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS eth_claim_ledger_entries (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    claim_id INT NOT NULL,
    user_id INT NOT NULL,
    type VARCHAR(16) NOT NULL,
    amount DECIMAL(36,18) NOT NULL,
    price DECIMAL(36,18) NULL,
    at_ms BIGINT NOT NULL,
    balance_after DECIMAL(36,18) NOT NULL,
    wallet_balance_after DECIMAL(36,18) NULL,
    note VARCHAR(255) NULL,
    KEY idx_claim_at (claim_id, at_ms),
    KEY idx_user_at (user_id, at_ms)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS eth_claim_daily_snapshots (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    claim_id INT NOT NULL,
    date VARCHAR(10) NOT NULL,
    price DECIMAL(36,18) NOT NULL,
    balance DECIMAL(36,18) NOT NULL,
    company_time DECIMAL(40,8) NOT NULL,
    client_time DECIMAL(40,8) NOT NULL,
    gap DECIMAL(40,8) NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at_ms BIGINT NOT NULL,
    UNIQUE KEY uq_claim_date (claim_id, date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS eth_claim_settlement_runs (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    settle_date VARCHAR(10) NOT NULL UNIQUE,
    status VARCHAR(16) NOT NULL,
    price DECIMAL(36,18) NULL,
    change_pct DECIMAL(16,6) NULL,
    sources_json TEXT NULL,
    reason VARCHAR(500) NULL,
    processed INT NOT NULL DEFAULT 0,
    failed INT NOT NULL DEFAULT 0,
    attempts INT NOT NULL DEFAULT 0,
    last_attempt_ms BIGINT NOT NULL,
    finished_at_ms BIGINT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS eth_claim_daily_prices (
    symbol VARCHAR(8) NOT NULL,
    date VARCHAR(10) NOT NULL,
    low DECIMAL(36,18) NOT NULL,
    sources VARCHAR(64) NULL,
    created_at_ms BIGINT NOT NULL,
    PRIMARY KEY (symbol, date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS eth_claim_day_factors (
    claim_id INT NOT NULL,
    date VARCHAR(10) NOT NULL,
    low DECIMAL(36,18) NOT NULL,
    days INT NOT NULL,
    mode VARCHAR(4) NOT NULL,
    PRIMARY KEY (claim_id, date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // 管理员按用户设置的最低首付比例（bps，100 = 1%）；为空表示沿用档位默认（10%）。
  `CREATE TABLE IF NOT EXISTS eth_claim_user_settings (
    user_id INT NOT NULL PRIMARY KEY,
    min_entry_bps INT NULL,
    updated_by INT NULL,
    updated_at_ms BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // 卖出记录：保存卖出前订单行快照、卖出时写入的流水起始 ID，用于管理员卖错后撤回。
  `CREATE TABLE IF NOT EXISTS eth_claim_sales (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    claim_id INT NOT NULL,
    user_id INT NOT NULL,
    actor_user_id INT NULL,
    by_admin TINYINT NOT NULL DEFAULT 0,
    before_json MEDIUMTEXT NOT NULL,
    first_entry_id BIGINT NOT NULL,
    credited_amount DECIMAL(36,18) NOT NULL DEFAULT 0,
    factor_dates_json TEXT NULL,
    created_at_ms BIGINT NOT NULL,
    reverted_at_ms BIGINT NULL,
    reverted_by INT NULL,
    KEY idx_claim (claim_id, created_at_ms)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // 管理员手工时间元：挂在某张订单的某一天，当天公司贷出增加，账本显示“手工”标签。
  `CREATE TABLE IF NOT EXISTS eth_claim_manual_time (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    claim_id INT NOT NULL,
    user_id INT NOT NULL,
    date VARCHAR(10) NOT NULL,
    amount DECIMAL(36,18) NOT NULL,
    note VARCHAR(500) NULL,
    created_by INT NULL,
    created_at_ms BIGINT NOT NULL,
    reverted_at_ms BIGINT NULL,
    reverted_by INT NULL,
    KEY idx_claim (claim_id, date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

let ensured = false;
let ensuring: Promise<void> | null = null;

/** 订单号字母：去掉容易混淆的 I、O。 */
const ORDER_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * ETH 时间购买订单号：E + 1 位字母 + 4 位数字（6 位），
 * 与 52 号账本融资付息（F + 字母 + 4 位数字）同一标准；E 开头不会与融资付息重复。
 */
export function makeEthClaimOrderNo(random: () => number = Math.random): string {
  const letter = ORDER_LETTERS[Math.floor(random() * ORDER_LETTERS.length)] ?? "A";
  const digits = Math.floor(random() * 10000);
  return `E${letter}${String(digits).padStart(4, "0")}`;
}

async function uniqueEthClaimOrderNo(pool: any): Promise<string> {
  for (let i = 0; i < 30; i += 1) {
    const no = makeEthClaimOrderNo();
    const [rows] = await pool.execute("SELECT 1 FROM eth_claims WHERE order_no = ? LIMIT 1", [no]) as any[];
    if (!(rows as any[]).length) return no;
  }
  throw new Error("订单号生成失败，请重试");
}

export async function ensureEthClaimInfrastructure(): Promise<void> {
  if (ensured) return;
  if (ensuring) return ensuring;
  ensuring = (async () => {
    const pool = await getDbConnection();
    if (!pool) throw new Error("数据库连接失败");
    for (const ddl of TABLE_DDL) await (pool as any).execute(ddl);
    // 老库补齐订单号列（已存在时忽略）。
    for (const alter of [
      "ALTER TABLE eth_claims ADD COLUMN order_no VARCHAR(8) NULL",
      "ALTER TABLE eth_claims ADD COLUMN symbol VARCHAR(8) NOT NULL DEFAULT 'ETH'",
      "ALTER TABLE eth_claims ADD UNIQUE KEY uk_eth_claim_order_no (order_no)",
    ]) {
      try {
        await (pool as any).execute(alter);
      } catch (error: any) {
        if (!/Duplicate column|Duplicate key name/i.test(String(error?.message ?? error))) throw error;
      }
    }
    // 存量订单回填订单号。
    const [missing] = await (pool as any).execute("SELECT id FROM eth_claims WHERE order_no IS NULL OR order_no = ''") as any[];
    for (const r of (missing as any[])) {
      await (pool as any).execute("UPDATE eth_claims SET order_no = ? WHERE id = ?", [await uniqueEthClaimOrderNo(pool), num(r.id)]);
    }
    ensured = true;
  })().finally(() => { ensuring = null; });
  return ensuring;
}

// ── 单位换算 ──────────────────────────────────────────────────────────────

export function toUnits(value: string | number | bigint | null | undefined): bigint {
  if (value == null || value === "") return 0n;
  if (typeof value === "bigint") return value;
  let text = typeof value === "number" ? (Number.isFinite(value) ? value.toFixed(8).replace(/\.?0+$/, "") || "0" : "0") : String(value).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) throw new Error("金额格式无效");
  const negative = text.startsWith("-");
  if (negative) text = text.slice(1);
  const [intPart, fracPart = ""] = text.split(".");
  if (intPart.length > 18) throw new Error("金额超出范围");
  const frac = (fracPart + "00000000").slice(0, 8);
  const units = BigInt(intPart || "0") * SCALE + BigInt(frac || "0");
  return negative ? -units : units;
}

export function fromUnits(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const intPart = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(8, "0");
  return `${negative ? "-" : ""}${intPart}.${frac}`;
}

function unitsNumber(value: bigint | string | number | null | undefined): number {
  if (value == null) return 0;
  try {
    return Number(fromUnits(typeof value === "bigint" ? value : toUnits(value)));
  } catch {
    return 0;
  }
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function mulBps(value: bigint, bps: number): bigint {
  return (value * BigInt(Math.max(0, Math.round(bps)))) / 10_000n;
}

function positiveBig(value: bigint): bigint {
  return value > 0n ? value : 0n;
}

// ── 记账日期：UTC+8 北京时间（每天 00:00 北京时间切日） ───────────────────

const BJ_OFFSET_MS = 8 * 3_600_000;

export function utcDate(ms: number): string {
  return new Date(ms + BJ_OFFSET_MS).toISOString().slice(0, 10);
}

export function utcDayStartMs(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`) - BJ_OFFSET_MS;
}

export function utcDaysBetween(fromDate: string, toDate: string): number {
  const diff = utcDayStartMs(toDate) - utcDayStartMs(fromDate);
  return Math.round(diff / DAY_MS);
}

function settleTimeMsFor(ms: number, hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  const day = utcDate(ms);
  return utcDayStartMs(day) + (h || 0) * 3_600_000 + (m || 0) * 60_000;
}

// ── 配置 ──────────────────────────────────────────────────────────────────

let configCache: { config: EthClaimConfig; at: number } | null = null;
const CONFIG_TTL_MS = 30_000;

export async function getEthClaimConfig(force = false): Promise<EthClaimConfig> {
  await ensureEthClaimInfrastructure();
  if (!force && configCache && Date.now() - configCache.at < CONFIG_TTL_MS) return configCache.config;
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT config_json FROM eth_claim_config WHERE id = 1 LIMIT 1") as any[];
  const row = (rows as any[])[0];
  const config = row?.config_json ? normalizeEthClaimConfig(row.config_json) : normalizeEthClaimConfig(null);
  if (!row) {
    try {
      await (pool as any).execute(
        "INSERT IGNORE INTO eth_claim_config (id, config_json, updated_by, updated_at_ms) VALUES (1, ?, NULL, ?)",
        [JSON.stringify(config), Date.now()],
      );
    } catch (error: any) {
      console.error("[EthClaim] 初始化参数失败", error?.message);
    }
  }
  configCache = { config, at: Date.now() };
  return config;
}

export async function saveEthClaimConfig(input: unknown, userId: number): Promise<EthClaimConfig> {
  await ensureEthClaimInfrastructure();
  const { config, errors } = validateEthClaimConfig(input);
  if (errors.length > 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: errors.join("；") });
  }
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  await (pool as any).execute(
    `INSERT INTO eth_claim_config (id, config_json, updated_by, updated_at_ms) VALUES (1, ?, ?, ?)
     ON DUPLICATE KEY UPDATE config_json = VALUES(config_json), updated_by = VALUES(updated_by), updated_at_ms = VALUES(updated_at_ms)`,
    [JSON.stringify(config), userId, Date.now()],
  );
  configCache = { config, at: Date.now() };
  return config;
}


// ── MRA 实时保证金重估：方案 A / 方案 B ───────────────────────────────────

/**
 * 单日 MRA 判定（纯函数）：
 * - 前一天最低价不低于买入价，或当天结束时保证金比例 ≥ 首付比例 → 方案 A：1 U × 1 天。
 * - 否则方案 B：1 U × 1 天 × 天数（跌破 1% → 2 天，跌破 5% → 6 天，每多 1% 多 1 天，不设上限）。
 * 保证金比例 =（最低价 × 数量 − 欠资金方的钱）÷ 欠资金方的钱。
 */
export function mraDay(input: { p0: number; qty: number; low: number | null; debt: number; entryRatio: number }): { days: number; mode: "A" | "B" } {
  const { p0, qty, low, entryRatio } = input;
  const debt = Math.max(0, input.debt);
  if (low == null || !(low > 0) || !(p0 > 0) || low >= p0 || debt <= 1e-9) return { days: 1, mode: "A" };
  const ratio = (low * qty - debt) / debt;
  if (ratio + 1e-9 >= entryRatio) return { days: 1, mode: "A" };
  const dropPct = ((p0 - low) / p0) * 100;
  // 跌破 1% 以内 1 天；跌破 1% 2 天；跌破 2% 3 天；跌破 5% 6 天……每多跌 1% 多 1 天，不设上限。
  const days = dropPct + 1e-9 < 1 ? 1 : Math.floor(dropPct + 1e-9) + 1;
  return { days, mode: "B" };
}

/** 读取（并补齐）每个北京日的最低价，键为 `SYMBOL|date`。任何一天取不到都返回缺失列表。 */
async function ensureDailyLows(pool: any, symbols: string[], dates: string[]): Promise<{ lows: Map<string, number>; missing: string[] }> {
  const lows = new Map<string, number>();
  if (symbols.length === 0 || dates.length === 0) return { lows, missing: [] };
  const syms = Array.from(new Set(symbols.map(x => (x === "SOL" ? "SOL" : "ETH"))));
  for (const sym of syms) {
    const [rows] = await pool.execute(
      `SELECT date, low FROM eth_claim_daily_prices WHERE symbol = ? AND date >= ? AND date <= ?`,
      [sym, dates[0], dates[dates.length - 1]],
    ) as any[];
    for (const r of rows as any[]) lows.set(`${sym}|${String(r.date)}`, unitsNumber(r.low));
  }
  const missing: string[] = [];
  const todo: { sym: string; date: string; key: string }[] = [];
  for (const sym of syms) {
    for (const date of dates) {
      const key = `${sym}|${date}`;
      if (!lows.has(key)) todo.push({ sym, date, key });
    }
  }
  // 并发 8 路拉取缺失日的最低价。
  for (let i = 0; i < todo.length; i += 8) {
    const batch = todo.slice(i, i + 8);
    await Promise.all(batch.map(async ({ sym, date, key }) => {
      const start = utcDayStartMs(date);
      const got = await fetchWindowLow(sym, start, start + DAY_MS);
      if (!got) { missing.push(key); return; }
      lows.set(key, got.low);
      await pool.execute(
        `INSERT INTO eth_claim_daily_prices (symbol, date, low, sources, created_at_ms) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE low = VALUES(low), sources = VALUES(sources)`,
        [sym, date, got.low.toFixed(8), got.sources.join(","), Date.now()],
      );
    }));
  }
  return { lows, missing };
}

function dateRange(fromDate: string, toDateExclusive: string, limit = 3660): string[] {
  const n = Math.max(0, Math.min(limit, utcDaysBetween(fromDate, toDateExclusive)));
  const start = utcDayStartMs(fromDate);
  const out: string[] = [];
  for (let i = 0; i < n; i += 1) out.push(utcDate(start + i * DAY_MS));
  return out;
}

// ── 权限 ──────────────────────────────────────────────────────────────────

export interface EthClaimAccess {
  userId: number;
  ledgerRole: string | null;
  isAdmin: boolean;
  isMember: boolean;
  displayName: string | null;
  realName: string | null;
}

export async function resolveEthClaimAccess(user: { id: number; role?: string } | null | undefined): Promise<EthClaimAccess> {
  if (!user?.id) throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录" });
  await ensureEthClaimInfrastructure();
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [memberRows] = await (pool as any).execute(
    `SELECT m.role AS ledgerRole, u.role AS userRole, u.name AS name, u.real_name AS realName
       FROM users u LEFT JOIN ledger_members m ON m.userId = u.id AND m.ledgerId = ?
      WHERE u.id = ? LIMIT 1`,
    [ETH_CLAIM_LEDGER_ID, user.id],
  ) as any[];
  const row = (memberRows as any[])[0];
  if (!row) throw new TRPCError({ code: "FORBIDDEN", message: "账户不可用" });
  const ledgerRole: string | null = row.ledgerRole ?? null;
  const systemRole = String(row.userRole ?? "");
  const isSysAdmin = systemRole === "super_admin" || systemRole === "admin";
  const isAdmin = ledgerRole === "owner" || isSysAdmin;
  // 资方角色为资金方，不参与客户侧时间认领；系统管理员可代为查看。
  const isMember = isAdmin || ledgerRole === "owner" || ledgerRole === "member";
  return {
    userId: user.id,
    ledgerRole,
    isAdmin,
    isMember,
    displayName: row.name ?? null,
    realName: row.realName ?? null,
  };
}

export async function requireEthClaimMember(user: { id: number; role?: string } | null | undefined): Promise<EthClaimAccess> {
  const access = await resolveEthClaimAccess(user);
  if (!access.isMember) throw new TRPCError({ code: "FORBIDDEN", message: "仅 52 号账本成员可参与时间购买" });
  return access;
}

export async function requireEthClaimAdmin(user: { id: number; role?: string } | null | undefined): Promise<EthClaimAccess> {
  const access = await resolveEthClaimAccess(user);
  if (!access.isAdmin) throw new TRPCError({ code: "FORBIDDEN", message: "仅账本管理员可修改参数" });
  return access;
}

// ── 钱包辅助（事务内） ────────────────────────────────────────────────────

async function readWalletBalanceInTx(tx: any, userId: number): Promise<bigint> {
  const [rows] = await tx.execute(
    `SELECT COALESCE(u.balance, 0) + COALESCE((
        SELECT SUM(m.amount) FROM af_manual_balances m
         WHERE m.user_id = u.id
           AND COALESCE(m.note, '') NOT LIKE '[CNY]%'
           AND COALESCE(m.note, '') NOT LIKE '[BALANCE_BASE]%'), 0) AS total
       FROM users u WHERE u.id = ? LIMIT 1`,
    [userId],
  ) as any[];
  return toUnits((rows as any[])[0]?.total ?? "0");
}

async function debitWalletInTx(tx: any, userId: number, claimId: number, amount: bigint, note: string): Promise<bigint> {
  if (amount <= 0n) throw new TRPCError({ code: "BAD_REQUEST", message: "扣款金额必须大于 0" });
  await assertGlobalWalletDebit(tx, userId, "USDT", fromUnits(amount));
  await tx.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [ETH_CLAIM_LEDGER_ID, userId, fromUnits(-amount), `[consume] ${note}`.slice(0, 255)],
  );
  const after = await readWalletBalanceInTx(tx, userId);
  await tx.execute(
    `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description) VALUES (?, ?, 'consume', ?, ?, ?)`,
    [userId, fromUnits(-amount), claimId, fromUnits(after), note.slice(0, 500)],
  );
  return after;
}

async function creditWalletInTx(tx: any, userId: number, claimId: number, amount: bigint, note: string): Promise<bigint> {
  if (amount <= 0n) throw new TRPCError({ code: "BAD_REQUEST", message: "入账金额必须大于 0" });
  await tx.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [ETH_CLAIM_LEDGER_ID, userId, fromUnits(amount), `[refund] ${note}`.slice(0, 255)],
  );
  const after = await readWalletBalanceInTx(tx, userId);
  await tx.execute(
    `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description) VALUES (?, ?, 'refund', ?, ?, ?)`,
    [userId, fromUnits(amount), claimId, fromUnits(after), note.slice(0, 500)],
  );
  return after;
}

async function insertEntryInTx(tx: any, params: {
  claimId: number;
  userId: number;
  type: "entry" | "pay" | "sale" | "withdraw" | "terminate";
  amount: bigint;
  price: string | null;
  atMs: number;
  balanceAfter: bigint;
  walletBalanceAfter: bigint | null;
  note: string | null;
}): Promise<void> {
  await tx.execute(
    `INSERT INTO eth_claim_ledger_entries (claim_id, user_id, type, amount, price, at_ms, balance_after, wallet_balance_after, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.claimId,
      params.userId,
      params.type,
      fromUnits(params.amount),
      params.price,
      params.atMs,
      fromUnits(params.balanceAfter),
      params.walletBalanceAfter == null ? null : fromUnits(params.walletBalanceAfter),
      params.note ? params.note.slice(0, 255) : null,
    ],
  );
}

// ── 视图 ──────────────────────────────────────────────────────────────────

export interface EthClaimRow {
  id: number;
  order_no: string | null;
  symbol?: string | null;
  user_id: number;
  ledger_id: number;
  created_at_ms: number;
  updated_at_ms: number;
  p0: string;
  qty: number;
  entry_pct: string;
  entry_bps: number;
  tier: EthClaimTier;
  status: EthClaimStatus;
  total_paid: string;
  balance: string;
  company_time: string;
  client_time: string;
  ct_frozen: number;
  last_settle_date: string;
  full_paid_at_ms: number | null;
  sold_at_ms: number | null;
  sale_proceeds: string | null;
  terminated_at_ms: number | null;
  terminated_price: string | null;
  withdrawn_total: string;
}

export interface EthClaimView {
  id: number;
  orderNo: string;
  /** 尚欠公司时间元（截至最新结算日，与时间元账本最后一行一致）。 */
  timeOwed?: number;
  symbol: "ETH" | "SOL";
  tier: EthClaimTier;
  status: EthClaimStatus;
  statusLabel: string;
  statusMessage: string;
  createdAt: number;
  updatedAt: number;
  p0: number;
  qty: number;
  entryPct: number;
  leverage: number;
  entryAmount: number;
  totalPaid: number;
  balance: number;
  companyTime: number;
  clientTime: number;
  ctFrozen: boolean;
  lastSettleDate: string;
  fullPaidAt: number | null;
  soldAt: number | null;
  saleProceeds: number | null;
  terminatedAt: number | null;
  terminatedPrice: number | null;
  withdrawnTotal: number;
  target: number;
  gap: number;
  equity: number;
  progress: number;
  settleDays: number | null;
  canWithdraw: boolean;
  withdrawable: number;
  safetyPrice: number | null;
  safetyDropPct: number | null;
  holding: boolean;
  price: number | null;
  priceUpdatedAt: number;
  displayName?: string | null;
}

const STATUS_LABEL: Record<EthClaimStatus, string> = {
  active: "持仓中",
  full_paid: "单向期",
  sold: "已卖出",
  settled: "时间还清",
  terminated: "已终止",
  closed: "已关闭",
};

export function buildClaimView(row: EthClaimRow, price: string | null, priceUpdatedAt: number, displayName?: string | null): EthClaimView {
  const calc = calcClaim({
    p0: row.p0,
    qty: row.qty,
    status: row.status,
    totalPaid: row.total_paid,
    balance: row.balance,
    companyTime: row.company_time,
    clientTime: row.client_time,
    ctFrozen: row.ct_frozen,
    price,
    terminatedPrice: row.terminated_price,
  });
  const entryBps = num(row.entry_bps);
  const entryAmount = mulBps(toUnits(row.p0) * BigInt(num(row.qty)), entryBps);
  return {
    id: row.id,
    orderNo: row.order_no ?? `#${row.id}`,
    symbol: row.symbol === "SOL" ? "SOL" : "ETH",
    tier: row.tier,
    status: row.status,
    statusLabel: STATUS_LABEL[row.status] ?? row.status,
    statusMessage: statusMessage(row.status, calc.settleDays, calc.gap),
    createdAt: num(row.created_at_ms),
    updatedAt: num(row.updated_at_ms),
    p0: unitsNumber(row.p0),
    qty: num(row.qty),
    entryPct: entryBps / 10000,
    leverage: entryBps > 0 ? 10000 / entryBps : 0,
    entryAmount: unitsNumber(entryAmount),
    totalPaid: unitsNumber(row.total_paid),
    balance: unitsNumber(row.balance),
    companyTime: unitsNumber(row.company_time),
    clientTime: unitsNumber(row.client_time),
    ctFrozen: num(row.ct_frozen) === 1,
    lastSettleDate: row.last_settle_date,
    fullPaidAt: row.full_paid_at_ms == null ? null : num(row.full_paid_at_ms),
    soldAt: row.sold_at_ms == null ? null : num(row.sold_at_ms),
    saleProceeds: row.sale_proceeds == null ? null : unitsNumber(row.sale_proceeds),
    terminatedAt: row.terminated_at_ms == null ? null : num(row.terminated_at_ms),
    terminatedPrice: row.terminated_price == null ? null : unitsNumber(row.terminated_price),
    withdrawnTotal: unitsNumber(row.withdrawn_total),
    target: calc.target,
    gap: calc.gap,
    equity: calc.equity,
    progress: calc.progress,
    settleDays: calc.settleDays,
    canWithdraw: calc.canWithdraw,
    withdrawable: calc.withdrawable,
    safetyPrice: calc.safetyPrice,
    safetyDropPct: calc.safetyDropPct,
    holding: calc.holding,
    price: price == null ? null : unitsNumber(price),
    priceUpdatedAt,
    displayName: displayName ?? null,
  };
}

/** forDisplay：认领首页/订单列表/详情等只读展示，沿用最近成功价、每个行情源 3 秒封顶；
 *  交易（购买/付款/卖出）不传此参数，保持原有严格等待。 */
async function loadPriceSnapshot(config: EthClaimConfig, options: { forDisplay?: boolean } = {}): Promise<EthClaimPriceSnapshot> {
  try {
    return options.forDisplay ? await getEthClaimPriceForDisplay(config) : await getEthClaimPrice(config);
  } catch (error: any) {
    console.error("[EthClaim] 行情获取失败", error?.message);
    return {
      price: null, change24hPct: null, updatedAt: Date.now(), sources: [], usableIds: [], usableCount: 0,
      outliers: [], paused: true, pauseReason: "行情获取失败",
    };
  }
}

// ── 产品概览（认领页） ────────────────────────────────────────────────────

/** 读取用户专属最低首付（bps）；未设置或非法值返回 null（沿用档位默认）。 */
export async function getEthClaimUserMinEntryBps(userId: number): Promise<number | null> {
  await ensureEthClaimInfrastructure();
  const pool = await getDbConnection();
  if (!pool) return null;
  const [rows] = await (pool as any).execute("SELECT min_entry_bps FROM eth_claim_user_settings WHERE user_id = ? LIMIT 1", [userId]) as any[];
  const raw = (rows as any[])[0]?.min_entry_bps;
  if (raw == null) return null;
  const bps = Math.round(Number(raw));
  return Number.isFinite(bps) && bps >= 100 && bps <= 10000 ? bps : null;
}

export async function getEthClaimOverview(user: { id: number; role?: string } | null | undefined) {
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const userMinEntryBps = await getEthClaimUserMinEntryBps(access.userId).catch(() => null);
  const [priceSnapshot, solSnapshot] = await Promise.all([
    loadPriceSnapshot(config, { forDisplay: true }),
    getSolUsdtPriceForDisplay().catch(() => null),
  ]);
  let wallet: { total: number; frozen: number; available: number } = { total: 0, frozen: 0, available: 0 };
  try {
    wallet = await getGlobalWalletFundingBalance(access.userId, "USDT");
  } catch (error: any) {
    console.warn("[EthClaim] 钱包余额读取失败", error?.message);
  }
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [mine] = await (pool as any).execute(
    `SELECT status, COUNT(*) AS cnt FROM eth_claims WHERE user_id = ? AND status NOT IN ('closed') GROUP BY status`,
    [access.userId],
  ) as any[];
  const [expRows] = await (pool as any).execute(
    `SELECT COALESCE(SUM(qty), 0) AS qty FROM eth_claims
      WHERE user_id = ? AND tier = 'experience' AND status NOT IN ('terminated', 'closed')`,
    [access.userId],
  ) as any[];
  const [platformRows] = await (pool as any).execute(
    `SELECT COALESCE(SUM(qty), 0) AS qty, COUNT(*) AS cnt FROM eth_claims
      WHERE status NOT IN ('terminated', 'closed') AND tier = 'standard'`,
  ) as any[];
  const [stdRows] = await (pool as any).execute(
    `SELECT COALESCE(SUM(qty), 0) AS qty FROM eth_claims
      WHERE user_id = ? AND tier = 'standard' AND status NOT IN ('terminated', 'closed')`,
    [access.userId],
  ) as any[];
  return {
    isAdmin: access.isAdmin,
    ledgerRole: access.ledgerRole,
    // 管理员为该用户设置的最低首付（bps）；null 表示按档位默认。
    minEntryBpsOverride: userMinEntryBps,
    realNameVerified: Boolean(access.realName && String(access.realName).trim()),
    price: {
      price: priceSnapshot.price,
      change24hPct: priceSnapshot.change24hPct,
      updatedAt: priceSnapshot.updatedAt,
      paused: priceSnapshot.paused,
      pauseReason: priceSnapshot.pauseReason,
      usableCount: priceSnapshot.usableCount,
    },
    sol: solSnapshot,
    config: {
      product: config.product,
      tiers: config.tiers,
      qtyTiers: config.qtyTiers,
      safetyLine: config.safetyLine,
      price: { minSources: config.price.minSources, pauseDeviationPct: config.price.pauseDeviationPct, sourceCount: config.price.sources.length },
      risk: { kycRequired: config.risk.kycRequired },
      access: config.access,
    },
    wallet,
    mine: {
      activeCount: ((mine as any[]) ?? []).reduce((sum, r) => sum + num(r.cnt), 0),
      byStatus: Object.fromEntries(((mine as any[]) ?? []).map(r => [r.status, num(r.cnt)])),
    },
    limits: {
      experienceUsedQty: num((expRows as any[])[0]?.qty),
      standardUsedQty: num((stdRows as any[])[0]?.qty),
      platformUsedQty: num((platformRows as any[])[0]?.qty),
    },
  };
}

// ── 认领 ──────────────────────────────────────────────────────────────────

function requirePriceForTrade(snapshot: EthClaimPriceSnapshot): string {
  if (snapshot.paused || !snapshot.price) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: snapshot.pauseReason || "行情异常，暂不可操作" });
  }
  return snapshot.price;
}

/** 手续费千分之一：买入、卖出各扣 0.1%。 */
const FEE_ONE_THOUSAND = 1000n;
/** 买卖双边手续费：下单时一次扣掉（买入千分之一 + 卖出千分之一 = 千分之二）。 */
const ROUND_TRIP_FEE_BPS = 2n;

/** 扣买卖双边千分之二手续费后仍不盈利则不允许平仓：卖出价 × 数量 × 1000 ≤ 开仓价 × 数量 × 1002。 */
function closeNotProfitable(price: bigint, p0Text: string, qtyNum: number | string): boolean {
  const q = BigInt(num(qtyNum));
  return price * q * 1000n <= toUnits(p0Text) * q * (1000n + ROUND_TRIP_FEE_BPS);
}

export async function createEthClaim(user: { id: number; role?: string }, input: { qty: number; tier: EthClaimTier; symbol?: "ETH" | "SOL"; entryBps?: number | null }) {
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const tier: EthClaimTier = input.tier === "experience" ? "experience" : "standard";
  const tierConfig = config.tiers[tier];
  const symbol: "ETH" | "SOL" = input.symbol === "SOL" ? "SOL" : "ETH";
  const perOrderMax = symbol === "SOL" ? 1000 : 100;
  const qty = Number(input.qty);
  if (!Number.isInteger(qty) || qty < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "购买数量须为正整数" });
  if (qty > perOrderMax) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `单笔最多购买 ${perOrderMax} 个` });
  }
  if (config.risk.kycRequired && !(access.realName && access.realName.trim())) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "请先完成实名认证（KYC）后再购买" });
  }
  let priceText: string;
  if (symbol === "SOL") {
    const sol = await getSolUsdtPrice();
    if (!sol.price || Number(sol.price) <= 0) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "SOL 行情暂时不可用，请稍后再试" });
    }
    priceText = String(sol.price);
  } else {
    const snapshot = await getEthClaimPrice(config, { force: false });
    priceText = requirePriceForTrade(snapshot);
  }
  const p0 = toUnits(priceText);
  if (p0 <= 0n) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "行情价格异常" });
  // 首付比例：默认按档位最低比例；客户可在最低比例到 100% 之间按 1% 上调。
  const minEntryBps = (await getEthClaimUserMinEntryBps(access.userId).catch(() => null)) ?? resolveEntryBps(config, tier, qty);
  let entryBps = minEntryBps;
  if (input.entryBps != null) {
    const requested = Number(input.entryBps);
    if (!Number.isInteger(requested) || requested % 100 !== 0 || requested < minEntryBps || requested > 10000) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `首付比例须为 1% 的整数倍，且不低于最低首付 ${(minEntryBps / 100).toFixed(0)}%` });
    }
    entryBps = requested;
  }
  const target = p0 * BigInt(qty);
  const entryAmount = mulBps(target, entryBps);
  if (entryAmount <= 0n) throw new TRPCError({ code: "BAD_REQUEST", message: "购买金额过小" });
  const now = Date.now();
  const today = utcDate(now);
  const entryPctText = (entryBps / 10000).toFixed(6);

  const claimResult = await withGlobalWalletTransaction(access.userId, async (tx: any) => {
    const pool = tx;
    if (tier === "experience" && config.access.experienceMaxPerUser > 0) {
      const [expRows] = await pool.execute(
        `SELECT COALESCE(SUM(qty), 0) AS qty FROM eth_claims
          WHERE user_id = ? AND tier = 'experience' AND status NOT IN ('terminated', 'closed')`,
        [access.userId],
      ) as any[];
      const used = num((expRows as any[])[0]?.qty);
      if (used + qty > config.access.experienceMaxPerUser) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `体验档每人最多购买 ${config.access.experienceMaxPerUser} 个` });
      }
    }
    if (tier === "standard" && config.risk.singleStandardMaxQty > 0) {
      const [stdRows] = await pool.execute(
        `SELECT COALESCE(SUM(qty), 0) AS qty FROM eth_claims
          WHERE user_id = ? AND tier = 'standard' AND status NOT IN ('terminated', 'closed')`,
        [access.userId],
      ) as any[];
      const used = num((stdRows as any[])[0]?.qty);
      if (used + qty > config.risk.singleStandardMaxQty) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `标准档每人最多购买 ${config.risk.singleStandardMaxQty} 个` });
      }
    }
    if (tier === "standard" && config.risk.platformMaxClaims > 0) {
      const [platRows] = await pool.execute(
        `SELECT COALESCE(SUM(qty), 0) AS qty FROM eth_claims
          WHERE tier = 'standard' AND status NOT IN ('terminated', 'closed')`,
      ) as any[];
      const used = num((platRows as any[])[0]?.qty);
      if (used + qty > config.risk.platformMaxClaims) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "平台购买总量已达上限，暂不可购买" });
      }
    }
    const buyFee = (target * ROUND_TRIP_FEE_BPS) / FEE_ONE_THOUSAND;
    const walletAfter = await debitWalletInTx(tx, access.userId, 0, entryAmount + buyFee, `${symbol}时间元首付 ${qty} 个 @${priceText}（含买卖手续费 ${fromUnits(buyFee)} U）`);
    const orderNo = await uniqueEthClaimOrderNo(pool);
    const [result] = await tx.execute(
      `INSERT INTO eth_claims (order_no, symbol, user_id, ledger_id, created_at_ms, updated_at_ms, p0, qty, entry_pct, entry_bps, tier, status,
          total_paid, balance, company_time, client_time, ct_frozen, last_settle_date, withdrawn_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 0, 0, 0, ?, 0)`,
      [orderNo, symbol, access.userId, ETH_CLAIM_LEDGER_ID, now, now, priceText, qty, entryPctText, entryBps, tier,
        fromUnits(entryAmount), fromUnits(entryAmount), today],
    ) as any[];
    const newId = Number(result.insertId);
    await insertEntryInTx(tx, {
      claimId: newId, userId: access.userId, type: "entry", amount: entryAmount, price: priceText,
      atMs: now, balanceAfter: entryAmount, walletBalanceAfter: walletAfter,
      note: `${tier === "experience" ? "体验档" : ""}${symbol}购买，价格 ${priceText} U`,
    });
    return { newId, orderNo };
  });
  return { claimId: claimResult.newId, orderNo: claimResult.orderNo, price: priceText, entryAmount: unitsNumber(entryAmount) };
}

async function loadClaimForUpdate(tx: any, claimId: number, userId?: number): Promise<EthClaimRow> {
  const params: any[] = [claimId];
  let sql = "SELECT * FROM eth_claims WHERE id = ?";
  if (userId != null) { sql += " AND user_id = ?"; params.push(userId); }
  sql += " FOR UPDATE";
  const [rows] = await tx.execute(sql, params) as any[];
  const row = (rows as any[])[0];
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "购买不存在" });
  return row as EthClaimRow;
}

function parseAmountInput(amount: unknown, label: string): bigint {
  const text = typeof amount === "number" ? String(amount) : typeof amount === "string" ? amount.trim() : "";
  if (!isDecimalText(text)) throw new TRPCError({ code: "BAD_REQUEST", message: `${label}格式无效，最多 8 位小数` });
  const units = toUnits(text);
  if (units <= 0n) throw new TRPCError({ code: "BAD_REQUEST", message: `${label}必须大于 0` });
  if (units > MAX_PAY_AMOUNT) throw new TRPCError({ code: "BAD_REQUEST", message: `${label}超出范围` });
  return units;
}

export async function payEthClaim(user: { id: number; role?: string }, input: { claimId: number; amount: string | number }) {
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const amount = parseAmountInput(input.amount, "付款金额");
  const minPay = toUnits(config.product.minPay);
  if (amount < minPay) throw new TRPCError({ code: "BAD_REQUEST", message: `单笔最低付款 ${config.product.minPay} U` });
  if (config.product.maxPay && amount > toUnits(config.product.maxPay)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `单笔付款不超过 ${config.product.maxPay} U` });
  }
  const now = Date.now();
  await withGlobalWalletTransaction(access.userId, async (tx: any) => {
    const row = await loadClaimForUpdate(tx, Number(input.claimId), access.userId);
    if (row.status !== "active" && row.status !== "full_paid") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "当前状态不可付款" });
    }
    // 未付清时，付款金额不能超过剩余尾款，避免超付。
    const payTarget = toUnits(row.p0) * BigInt(num(row.qty));
    const remainingDue = positiveBig(payTarget - toUnits(row.total_paid));
    if (remainingDue > 0n && amount > remainingDue) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `超过剩余尾款，最多 ${Number(fromUnits(remainingDue))} U` });
    }
    const walletAfter = await debitWalletInTx(tx, access.userId, row.id, amount, `ETH时间元付款 #${row.id}`);
    const balance = toUnits(row.balance) + amount;
    const totalPaid = toUnits(row.total_paid) + amount;
    const fullPaidAt = row.full_paid_at_ms != null || totalPaid >= payTarget ? (row.full_paid_at_ms ?? now) : null;
    await tx.execute(
      "UPDATE eth_claims SET balance = ?, total_paid = ?, full_paid_at_ms = ?, updated_at_ms = ? WHERE id = ?",
      [fromUnits(balance), fromUnits(totalPaid), fullPaidAt, now, row.id],
    );
    await insertEntryInTx(tx, {
      claimId: row.id, userId: access.userId, type: "pay", amount, price: null,
      atMs: now, balanceAfter: balance, walletBalanceAfter: walletAfter,
      note: fullPaidAt != null && row.full_paid_at_ms == null ? "付款已付满本金" : null,
    });
  });
  return { success: true as const };
}

/**
 * 平仓款解锁：时间元还清后，退回钱包 = 客户全部投入本金 + 盈利（手续费下单时已扣）。
 * 平仓时 balance 只记客户自有资金（本金 + 毛利润），公司垫付尾款已由卖出款当场收回。
 */
async function releaseSaleFundsInTx(tx: any, params: { claimId: number; userId: number; balance: bigint; target: bigint; symText: string; now: number }): Promise<bigint> {
  const release = positiveBig(params.balance);
  if (release <= 0n) return params.balance;
  const nextBalance = params.balance - release;
  const walletAfter = await creditWalletInTx(tx, params.userId, params.claimId, release, `${params.symText}时间元平仓解锁 #${params.claimId}`);
  await tx.execute(
    "UPDATE eth_claims SET balance = ?, withdrawn_total = withdrawn_total + ? WHERE id = ?",
    [fromUnits(nextBalance), fromUnits(release), params.claimId],
  );
  await insertEntryInTx(tx, {
    claimId: params.claimId, userId: params.userId, type: "withdraw", amount: -release, price: null,
    atMs: params.now, balanceAfter: nextBalance, walletBalanceAfter: walletAfter,
    note: "时间已还清，本金和盈利（已扣手续费）退回钱包",
  });
  return nextBalance;
}

/**
 * 平仓时的时间元天数（含首尾两天）：当天买当天卖 = 1 天，今天买明天卖 = 2 天。
 * active 单在平仓时把“上次结算日 ~ 平仓日”的天数补进公司贷出；full_paid 单的公司时间已冻结。
 */
async function closeDayCompanyTime(row: EthClaimRow, qty: bigint, now: number): Promise<{ companyTime: bigint; factors: { date: string; low: number; days: number }[] }> {
  const ct = toUnits(row.company_time);
  const factors: { date: string; low: number; days: number }[] = [];
  if (row.status !== "active") return { companyTime: ct, factors };
  const ls = row.last_settle_date as unknown;
  const lastDay = typeof ls === "string" ? ls.slice(0, 10) : utcDate(new Date(ls as any).getTime());
  const today = utcDate(now);
  // 已结束的天按 MRA（前一天最低价 + 当天结束时已付）算，今天照 1 天。
  const completed = dateRange(lastDay, today);
  let totalDays = completed.length + 1;
  if (completed.length > 0) {
    const pool = await getDbConnection();
    if (!pool) throw new Error("数据库连接失败");
    const symbol = row.symbol === "SOL" ? "SOL" : "ETH";
    const got = await ensureDailyLows(pool, [symbol], completed);
    if (got.missing.length > 0) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "行情数据暂未就绪，请稍后再试" });
    const [payRows] = await pool.execute(
      "SELECT type, amount, at_ms FROM eth_claim_ledger_entries WHERE claim_id = ? AND type IN ('entry','pay') ORDER BY at_ms ASC, id ASC",
      [row.id],
    ) as any[];
    const pays = (payRows as any[]).map(e => ({ at: num(e.at_ms), amount: Math.max(0, unitsNumber(e.amount)) }));
    const p0n = unitsNumber(row.p0);
    const qtyn = num(row.qty);
    const target = p0n * qtyn;
    const entryRatio = Math.max(0, num(row.entry_bps)) / 10000;
    let pi = 0;
    let paid = 0;
    for (const date of completed) {
      const endMs = utcDayStartMs(date) + DAY_MS;
      while (pi < pays.length && pays[pi].at < endMs) { paid += pays[pi].amount; pi += 1; }
      const low = got.lows.get(`${symbol}|${date}`) ?? null;
      const res = mraDay({ p0: p0n, qty: qtyn, low, debt: Math.max(0, target - paid), entryRatio });
      if (res.days > 1) {
        totalDays += res.days - 1;
        factors.push({ date, low: low ?? 0, days: res.days });
      }
    }
  }
  return { companyTime: ct + toUnits(row.p0) * qty * BigInt(totalDays), factors };
}

export async function sellEthClaim(user: { id: number; role?: string }, input: { claimId: number }) {
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const snapshot = await getEthClaimPrice(config, { force: true });
  const solSnap = await getSolUsdtPrice().catch(() => null);
  const now = Date.now();
  return await withGlobalWalletTransaction(access.userId, async (tx: any) => {
    const row = await loadClaimForUpdate(tx, Number(input.claimId), access.userId);
    const priceText = pickSellPriceText(row, solSnap, snapshot);
    return sellClaimCoreInTx(tx, row, priceText, now, { actorUserId: access.userId, byAdmin: false });
  });
}

/** 按订单币种取卖出价：SOL 用 SOL 行情，其余用 ETH 行情；不可用直接报错。 */
function pickSellPriceText(row: EthClaimRow, solSnap: any, snapshot: EthClaimPriceSnapshot): string {
  const isSol = row.symbol === "SOL";
  const priceText = isSol
    ? (solSnap?.price && Number(solSnap.price) > 0 ? String(solSnap.price) : null)
    : requirePriceForTrade(snapshot);
  if (!priceText) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "SOL 行情暂时不可用，稍后再卖出" });
  return priceText;
}

/**
 * 卖出一笔订单（调用方负责行锁）。返回卖出结果，并写入 eth_claim_sales 日志，
 * 供管理员卖错后撤回。
 */
async function sellClaimCoreInTx(tx: any, row: EthClaimRow, priceText: string, now: number, opts: { actorUserId: number | null; byAdmin: boolean }) {
  {
    if (row.status !== "active" && row.status !== "full_paid") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "当前状态不可卖出" });
    }
    const beforeRow = { ...row };
    const [maxRows] = await tx.execute("SELECT COALESCE(MAX(id), 0) AS maxId FROM eth_claim_ledger_entries WHERE claim_id = ?", [row.id]) as any[];
    const firstEntryId = BigInt(String((maxRows as any[])[0]?.maxId ?? 0));
    const price = toUnits(priceText);
    // 扣手续费后未盈利不允许平仓。
    if (closeNotProfitable(price, row.p0, row.qty)) throw new TRPCError({ code: "BAD_REQUEST", message: "扣手续费后未盈利，暂不能平仓" });
    const isSol = row.symbol === "SOL";
    const qty = BigInt(num(row.qty));
    const proceeds = price * qty;
    const saleFee = 0n; // 双边手续费下单时已扣
    const net = proceeds;
    const target = toUnits(row.p0) * qty;
    const paid = toUnits(row.total_paid);
    const unpaid = positiveBig(target - paid);
    // 平仓款 = 客户已付本金 + 卖出额；其中公司垫付的尾款当场收回，只有客户自有资金（本金 + 毛利润）留在账上抵扣时间元。
    const balance = positiveBig(paid + net - target);
    const nextPaid = paid > target ? paid : target;
    const fullPaidAt = row.full_paid_at_ms ?? now;
    const closeCalc = await closeDayCompanyTime(row, qty, now);
    const companyTime = closeCalc.companyTime;
    const gap = positiveBig(companyTime - toUnits(row.client_time));
    const nextStatus: EthClaimStatus = gap === 0n ? "settled" : "sold";
    await tx.execute(
      `UPDATE eth_claims SET balance = ?, total_paid = ?, full_paid_at_ms = ?, sold_at_ms = ?, sale_proceeds = ?, company_time = ?, ct_frozen = 1, status = ?, updated_at_ms = ? WHERE id = ?`,
      [fromUnits(balance), fromUnits(nextPaid), fullPaidAt, now, fromUnits(proceeds), fromUnits(companyTime), nextStatus, now, row.id],
    );
    for (const f of closeCalc.factors) {
      await tx.execute(
        `INSERT INTO eth_claim_day_factors (claim_id, date, low, days, mode) VALUES (?, ?, ?, ?, 'B')
         ON DUPLICATE KEY UPDATE low = VALUES(low), days = VALUES(days), mode = VALUES(mode)`,
        [row.id, f.date, f.low.toFixed(8), f.days],
      );
    }
    if (unpaid > 0n) {
      await insertEntryInTx(tx, {
        claimId: row.id, userId: Number(row.user_id), type: "pay", amount: unpaid, price: null,
        atMs: now, balanceAfter: balance, walletBalanceAfter: null,
        note: `平仓：卖出款中收回公司垫付尾款 ${fromUnits(unpaid)} U（不参与抵扣时间元）`,
      });
    }
    await insertEntryInTx(tx, {
      claimId: row.id, userId: Number(row.user_id), type: "sale", amount: proceeds, price: priceText,
      atMs: now, balanceAfter: balance, walletBalanceAfter: null,
      note: `卖出 ${num(row.qty)} 个 ${isSol ? "SOL" : "ETH"}，卖出款留在公司抵扣时间费`,
    });
    // 平仓即还清：本金和盈利当场解锁退回钱包。
    let credited = 0n;
    if (nextStatus === "settled") {
      const beforeRelease = balance;
      const afterRelease = await releaseSaleFundsInTx(tx, { claimId: row.id, userId: Number(row.user_id), balance, target, symText: isSol ? "SOL" : "ETH", now });
      credited = beforeRelease - afterRelease;
    }
    await tx.execute(
      `INSERT INTO eth_claim_sales (claim_id, user_id, actor_user_id, by_admin, before_json, first_entry_id, credited_amount, factor_dates_json, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [row.id, Number(row.user_id), opts.actorUserId, opts.byAdmin ? 1 : 0, JSON.stringify(beforeRow), String(firstEntryId),
        fromUnits(credited), JSON.stringify(closeCalc.factors.map(f => f.date)), now],
    );
    return { success: true as const, price: priceText, proceeds: unitsNumber(proceeds), status: nextStatus };
  }
}

/** 一键平仓：按市价卖出全部持仓（active / full_paid），不支持部分数量。 */
export async function sellAllEthClaims(user: { id: number; role?: string }, input: { symbol?: "ETH" | "SOL" } = {}) {
  const symbolFilter: "ETH" | "SOL" | null = input.symbol === "SOL" ? "SOL" : input.symbol === "ETH" ? "ETH" : null;
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const snapshot = await getEthClaimPrice(config, { force: true });
  const solSnap = await getSolUsdtPrice().catch(() => null);
  const now = Date.now();
  return await withGlobalWalletTransaction(access.userId, async (tx: any) => {
    const [rows] = await tx.execute(
      `SELECT * FROM eth_claims WHERE user_id = ? AND status IN ('active','full_paid')${symbolFilter ? " AND symbol = ?" : ""} FOR UPDATE`,
      symbolFilter ? [access.userId, symbolFilter] : [access.userId],
    ) as any[];
    const list = rows as EthClaimRow[];
    if (list.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "没有可平仓的订单" });
    let skipped = 0;
    const needsEth = list.some(r => r.symbol !== "SOL");
    const ethPriceText = needsEth ? requirePriceForTrade(snapshot) : null;
    let count = 0;
    let ethQty = 0;
    let solQty = 0;
    let total = 0n;
    for (const row of list) {
      const isSol = row.symbol === "SOL";
      const priceText = isSol
        ? (solSnap?.price && Number(solSnap.price) > 0 ? String(solSnap.price) : null)
        : ethPriceText;
      if (!priceText) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "SOL 行情暂时不可用，稍后再平仓" });
      // 扣手续费后未盈利不允许平仓：跳过该单，不写任何记录。
      if (closeNotProfitable(toUnits(priceText), row.p0, row.qty)) continue;
      const res = await sellClaimCoreInTx(tx, row, priceText, now, { actorUserId: access.userId, byAdmin: false });
      count += 1;
      total += toUnits(priceText) * BigInt(num(row.qty));
      if (isSol) solQty += num(row.qty); else ethQty += num(row.qty);
      void res;
    }
    skipped = list.length - count;
    if (count === 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "扣手续费后未盈利，暂不能平仓" });
    }
    return { count, totalProceeds: unitsNumber(total), ethQty, solQty, skipped };
  });
}

export async function withdrawEthClaim(user: { id: number; role?: string }, input: { claimId: number; amount: string | number }) {
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const amount = parseAmountInput(input.amount, "提现金额");
  const withdrawMin = toUnits(config.product.withdrawMin);
  if (amount < withdrawMin) throw new TRPCError({ code: "BAD_REQUEST", message: `最低提现 ${config.product.withdrawMin} U` });
  const now = Date.now();
  return await withGlobalWalletTransaction(access.userId, async (tx: any) => {
    const row = await loadClaimForUpdate(tx, Number(input.claimId), access.userId);
    if (row.status !== "settled" && row.status !== "terminated") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "时间还清或购买终止后才可提现" });
    }
    const qty = BigInt(num(row.qty));
    const target = toUnits(row.p0) * qty;
    const balance = toUnits(row.balance);
    const terminatedPrice = row.terminated_price == null ? 0n : toUnits(row.terminated_price);
    const withdrawable = row.status === "terminated"
      ? positiveBig(balance + terminatedPrice * qty - target)
      : positiveBig(balance - target);
    if (amount > withdrawable) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `可提现余额不足，当前可提现 ${fromUnits(withdrawable)} U` });
    }
    const nextBalance = balance - amount;
    const remaining = row.status === "terminated"
      ? positiveBig(nextBalance + terminatedPrice * qty - target)
      : positiveBig(nextBalance - target);
    const nextStatus: EthClaimStatus = remaining <= 0n ? "closed" : row.status;
    const walletAfter = await creditWalletInTx(tx, access.userId, row.id, amount, `ETH时间元提现 #${row.id}`);
    await tx.execute(
      "UPDATE eth_claims SET balance = ?, withdrawn_total = withdrawn_total + ?, status = ?, updated_at_ms = ? WHERE id = ?",
      [fromUnits(nextBalance), fromUnits(amount), nextStatus, now, row.id],
    );
    await insertEntryInTx(tx, {
      claimId: row.id, userId: access.userId, type: "withdraw", amount: -amount, price: null,
      atMs: now, balanceAfter: nextBalance, walletBalanceAfter: walletAfter,
      note: nextStatus === "closed" ? "全额提现，购买关闭" : "提现到钱包余额",
    });
    return { success: true as const, status: nextStatus };
  });
}

// ── 查询 ──────────────────────────────────────────────────────────────────

const ALL_STATUSES: EthClaimStatus[] = ["active", "full_paid", "sold", "settled", "terminated", "closed"];

export async function listEthClaims(user: { id: number; role?: string }, input: { status?: string | null }) {
  const access = await requireEthClaimMember(user);
  return listClaimsForUser(access.userId, input.status ?? null);
}

/** 列出指定用户的订单视图（本人首页与管理员代管共用）。 */
async function listClaimsForUser(userId: number, statusInput: string | null) {
  const config = await getEthClaimConfig();
  const snapshot = await loadPriceSnapshot(config, { forDisplay: true });
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const status = statusInput && (ALL_STATUSES as string[]).includes(statusInput) ? statusInput : null;
  const [rows] = await (pool as any).execute(
    `SELECT * FROM eth_claims WHERE user_id = ? ${status ? "AND status = ?" : ""} ORDER BY updated_at_ms DESC LIMIT 200`,
    status ? [userId, status] : [userId],
  ) as any[];
  const claimRows = rows as EthClaimRow[];
  const views = claimRows.map(r => buildClaimView(r, snapshot.price, snapshot.updatedAt));
  // 汇总“欠公司时间元”：按时间元账本规则逐笔算到最后一行剩余。
  const openRows = claimRows.filter(r => r.status === "active" || r.status === "full_paid");
  if (openRows.length > 0) {
    const ids = openRows.map(r => Number(r.id));
    const [entryRows] = await (pool as any).execute(
      `SELECT claim_id, type, amount, at_ms, balance_after FROM eth_claim_ledger_entries
        WHERE claim_id IN (${ids.map(() => "?").join(",")}) AND type IN ('entry','pay')
        ORDER BY at_ms ASC, id ASC`,
      ids,
    ) as any[];
    const byClaim = new Map<number, any[]>();
    for (const e of (entryRows as any[])) {
      const k = Number(e.claim_id);
      if (!byClaim.has(k)) byClaim.set(k, []);
      byClaim.get(k)!.push(e);
    }
    const owed = new Map<number, number>();
    const factorMap = await loadDayDays(pool, ids);
    const manualMap = await loadManualTime(pool, ids).catch(() => new Map());
    for (const r of openRows) {
      const days = buildTimeDaily({
        createdAt: num(r.created_at_ms),
        p0: unitsNumber(r.p0),
        qty: num(r.qty),
        fullPaidAt: r.full_paid_at_ms == null ? null : num(r.full_paid_at_ms),
        lastSettleDate: r.last_settle_date,
        companyTime: unitsNumber(r.company_time),
        clientTime: unitsNumber(r.client_time),
        payments: (byClaim.get(Number(r.id)) ?? []).map(e => ({
          at: num(e.at_ms),
          amount: unitsNumber(e.amount),
          balanceAfter: unitsNumber(e.balance_after),
          kind: e.type === "entry" ? "entry" as const : "pay" as const,
        })),
        status: r.status,
        balance: unitsNumber(r.balance),
        soldAt: r.sold_at_ms == null ? null : num(r.sold_at_ms),
        dayDays: factorMap.get(Number(r.id)),
        manualByDate: (manualMap as any).get(Number(r.id)),
      });
      owed.set(Number(r.id), days.length > 0 ? days[days.length - 1].remaining : 0);
    }
    for (const v of views) v.timeOwed = owed.get(v.id) ?? 0;
  }
  return {
    price: snapshot.price,
    change24hPct: snapshot.change24hPct,
    priceUpdatedAt: snapshot.updatedAt,
    claims: views,
  };
}

export async function getEthClaimDetail(user: { id: number; role?: string }, input: { claimId: number }) {
  const access = await requireEthClaimMember(user);
  const config = await getEthClaimConfig();
  const snapshot = await loadPriceSnapshot(config, { forDisplay: true });
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT * FROM eth_claims WHERE id = ? LIMIT 1", [Number(input.claimId)]) as any[];
  const row = (rows as any[])[0] as EthClaimRow | undefined;
  if (!row || (row.user_id !== access.userId && !access.isAdmin)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "购买不存在" });
  }
  const [snapRows] = await (pool as any).execute(
    "SELECT * FROM eth_claim_daily_snapshots WHERE claim_id = ? ORDER BY date DESC LIMIT 10",
    [row.id],
  ) as any[];
  const [entryRows] = await (pool as any).execute(
    "SELECT * FROM eth_claim_ledger_entries WHERE claim_id = ? ORDER BY at_ms DESC, id DESC LIMIT 50",
    [row.id],
  ) as any[];
  let displayName: string | null = null;
  if (row.user_id !== access.userId) {
    const [uRows] = await (pool as any).execute("SELECT name, username FROM users WHERE id = ? LIMIT 1", [row.user_id]) as any[];
    displayName = (uRows as any[])[0]?.name || (uRows as any[])[0]?.username || null;
  }
  return {
    price: snapshot.price,
    change24hPct: snapshot.change24hPct,
    priceUpdatedAt: snapshot.updatedAt,
    pricePaused: snapshot.paused,
    pricePauseReason: snapshot.pauseReason,
    claim: buildClaimView(row, snapshot.price, snapshot.updatedAt, displayName),
    isAdmin: access.isAdmin,
    isOwnerView: row.user_id === access.userId,
    config: {
      product: config.product,
      safetyLine: config.safetyLine,
    },
    snapshots: (snapRows as any[]).map(s => ({
      date: s.date,
      price: unitsNumber(s.price),
      balance: unitsNumber(s.balance),
      companyTime: unitsNumber(s.company_time),
      clientTime: unitsNumber(s.client_time),
      gap: unitsNumber(s.gap),
      status: s.status as EthClaimStatus,
    })),
    entries: (entryRows as any[]).map(e => ({
      id: num(e.id),
      type: e.type as "entry" | "pay" | "sale" | "withdraw" | "terminate",
      amount: unitsNumber(e.amount),
      price: e.price == null ? null : unitsNumber(e.price),
      at: num(e.at_ms),
      balanceAfter: unitsNumber(e.balance_after),
      note: e.note ?? null,
    })),
  };
}

export async function listEthClaimEntries(user: { id: number; role?: string }, input: { claimId?: number | null }) {
  const access = await requireEthClaimMember(user);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const claimId = input.claimId ? Number(input.claimId) : null;
  const [rows] = await (pool as any).execute(
    `SELECT * FROM eth_claim_ledger_entries WHERE user_id = ? ${claimId ? "AND claim_id = ?" : ""} ORDER BY at_ms DESC, id DESC LIMIT 200`,
    claimId ? [access.userId, claimId] : [access.userId],
  ) as any[];
  return {
    entries: (rows as any[]).map(e => ({
      id: num(e.id),
      claimId: num(e.claim_id),
      type: e.type as "entry" | "pay" | "sale" | "withdraw" | "terminate",
      amount: unitsNumber(e.amount),
      price: e.price == null ? null : unitsNumber(e.price),
      at: num(e.at_ms),
      balanceAfter: unitsNumber(e.balance_after),
      walletBalanceAfter: e.wallet_balance_after == null ? null : unitsNumber(e.wallet_balance_after),
      note: e.note ?? null,
    })),
  };
}

/**
 * 时间元每日明细（纯函数，只读重算，规则与 settleClaimMath 一致）：
 * - 购买当天就是第一天；每天 00:00 UTC 结算一次。
 * - 公司时间 CT：每天增加 购买价 × 数量（第一天全部贷出）；付满日当天不计，付满后冻结。
 * - 已付时间 UT：每天增加当天结算时的已付总额 M（购买当天已含首付，
 *   所以第一天：公司贷 100%，客户付 10%，剩余欠 90%）。
 * - 当天剩余欠款 = 前一天剩余 + 公司新增 − 客户已付（最低为 0）。
 * - payAdd / pays：当天（00:00–24:00 UTC）客户新付入的金额，用于标出“还款”的日子。
 * 只列出已结算的天（截至 lastSettleDate，不含）。
 */
export function buildTimeDaily(input: {
  createdAt: number;
  p0: number;
  qty: number;
  fullPaidAt: number | null;
  lastSettleDate: string;
  companyTime: number;
  clientTime: number;
  payments: { at: number; amount: number; balanceAfter: number; kind: "entry" | "pay" }[];
  status?: string;
  balance?: number;
  /** 可选：回填包含当天实时行的累计值（含未结算的今天）。 */
  totals?: { company: number; client: number };
  /** 可选：平仓时间；平仓当天公司照贷一天。 */
  soldAt?: number | null;
  /** 可选：MRA 方案 B 的风险日 → 当天天数（缺省 1）。 */
  dayDays?: Map<string, number>;
  /** 可选：手工时间元（日期 → 金额），计入当天公司贷出。 */
  manualByDate?: Map<string, { amount: number; notes: string[] }>;
}): { date: string; companyAdd: number; clientAdd: number; remaining: number; payAdd: number; days: number; manualAdd: number; manualNotes: string[]; isManual: boolean }[] {
  const daily = Math.max(0, input.p0 * input.qty);
  const firstDay = utcDate(input.createdAt);
  const firstMs = utcDayStartMs(firstDay);
  const settleStartMs = utcDayStartMs(input.lastSettleDate);
  // 买入当天即记当天账：账本一直列到“北京时间今天”，未结算的当天行按实时余额显示。
  const todayStartMs = utcDayStartMs(utcDate(Date.now()));
  const endMs = Math.max(settleStartMs + DAY_MS, todayStartMs + DAY_MS);
  const liveStartMs = Math.max(settleStartMs, todayStartMs);
  const totalDays = Math.max(0, Math.min(3660, Math.round((endMs - firstMs) / DAY_MS)));
  const fullPaidDay = input.fullPaidAt != null ? utcDate(input.fullPaidAt) : null;
  const pays = [...input.payments].sort((a, b) => a.at - b.at);
  const rows: { date: string; companyAdd: number; clientAdd: number; remaining: number; payAdd: number; days: number; manualAdd: number; manualNotes: string[]; isManual: boolean }[] = [];
  let ctCum = 0;
  let utCum = 0;
  let remaining = 0;
  let pi = 0;
  let bal = 0;
  for (let i = 0; i < totalDays; i += 1) {
    const ms = firstMs + i * DAY_MS;
    const nextMs = ms + DAY_MS;
    const date = utcDate(ms);
    let payAdd = 0;
    while (pi < pays.length && pays[pi].at < nextMs) {
      bal = pays[pi].balanceAfter;
      if (pays[pi].at >= ms) payAdd += Math.max(0, pays[pi].amount);
      pi += 1;
    }
    const live = ms >= liveStartMs;
    // 公司时间以实际累计 CT 封顶（终止、卖出、付满后不再增加）；平仓当天公司照贷一天。
    const soldDay = input.soldAt != null ? utcDate(input.soldAt) : null;
    const dd = input.dayDays?.get(date) ?? 1;
    let ctAdd = date === soldDay
      ? daily
      : fullPaidDay != null && date >= fullPaidDay
        ? 0
        : live
          ? (input.status === "active" ? daily : 0)
          : Math.min(daily * dd, Math.max(0, input.companyTime - ctCum));
    const manual = input.manualByDate?.get(date);
    const manualAdd = manual ? Math.max(0, manual.amount) : 0;
    // 实时行：当天按当前余额抵扣一天（active 为首付+已付，sold 为冻结的平仓款）。
    const clientAdd = live
      ? Math.max(0, input.balance ?? bal)
      : Math.min(bal, Math.max(0, input.clientTime - utCum));
    ctCum += ctAdd;
    utCum += clientAdd;
    remaining = Math.max(0, remaining + ctAdd - clientAdd);
    rows.push({ date, companyAdd: ctAdd, clientAdd, remaining, payAdd, days: live ? 1 : dd, manualAdd: 0, manualNotes: [], isManual: false });
    // 手工时间元：在这一天的自动账下面单独一行，当日贷出只算手工金额，剩余在当天基础上累加。
    if (manualAdd > 0) {
      remaining += manualAdd;
      rows.push({ date, companyAdd: manualAdd, clientAdd: 0, remaining, payAdd: 0, days: 0, manualAdd, manualNotes: manual?.notes ?? [], isManual: true });
    }
    // 付满后不再有公司贷出，只有客户还；还清当天算给客户，还清即结束，之后不再列出。
    if (fullPaidDay != null && remaining <= 1e-6) break;
  }
  if (input.totals) {
    input.totals.company = ctCum;
    input.totals.client = utCum;
  }
  return rows;
}

async function loadDayDays(pool: any, claimIds: number[]): Promise<Map<number, Map<string, number>>> {
  const out = new Map<number, Map<string, number>>();
  if (claimIds.length === 0) return out;
  const [rows] = await pool.execute(
    `SELECT claim_id, date, days FROM eth_claim_day_factors WHERE claim_id IN (${claimIds.map(() => "?").join(",")})`,
    claimIds,
  ) as any[];
  for (const r of rows as any[]) {
    const k = Number(r.claim_id);
    if (!out.has(k)) out.set(k, new Map());
    out.get(k)!.set(String(r.date), Math.max(1, num(r.days)));
  }
  return out;
}

/** 读取方案 B 风险日明细（最低价、天数），用于账本 MRA 弹框。 */
async function loadDayFactorRows(pool: any, claimId: number): Promise<Map<string, { low: number; days: number; mode: string }>> {
  const out = new Map<string, { low: number; days: number; mode: string }>();
  const [rows] = await pool.execute(
    `SELECT date, low, days, mode FROM eth_claim_day_factors WHERE claim_id = ?`,
    [claimId],
  ) as any[];
  for (const r of rows as any[]) {
    out.set(String(r.date).slice(0, 10), { low: unitsNumber(r.low), days: Math.max(1, num(r.days)), mode: String(r.mode ?? "B") });
  }
  return out;
}

export async function getEthClaimTimeDaily(user: { id: number; role?: string }, input: { claimId: number }) {
  const access = await requireEthClaimMember(user);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT * FROM eth_claims WHERE id = ? LIMIT 1", [Number(input.claimId)]) as any[];
  const row = (rows as any[])[0] as EthClaimRow | undefined;
  if (!row || (row.user_id !== access.userId && !access.isAdmin)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "购买不存在" });
  }
  const [entryRows] = await (pool as any).execute(
    "SELECT type, amount, at_ms, balance_after, price, note FROM eth_claim_ledger_entries WHERE claim_id = ? AND type IN ('entry','pay','sale') ORDER BY at_ms ASC, id ASC",
    [row.id],
  ) as any[];
  const claim = buildClaimView(row, null, 0);
  let trade: {
    openAt: number;
    openPrice: number;
    closeAt: number | null;
    closePrice: number | null;
    buyFee: number;
    sellFee: number | null;
    profit: number | null;
  };
  // 交易信息：开仓/平仓时间与价格、买入卖出各千分之一手续费、本单利润。
  {
    const allEntries = entryRows as any[];
    const saleRows = allEntries.filter(e => e.type === "sale");
    const target = claim.p0 * claim.qty;
    // 手续费：下单时扣双边千分之二（买 + 卖）。
    const buyFee = (target * 2) / 1000;
    const lastSale = saleRows.length > 0 ? saleRows[saleRows.length - 1] : null;
    if (lastSale) {
      const gross = unitsNumber(lastSale.amount);
      const sellFee = 0;
      // 本单利润 = 卖出净额（扣卖出费）− 买入本金 − 买入费。
      trade = {
        openAt: claim.createdAt,
        openPrice: claim.p0,
        closeAt: num(lastSale.at_ms),
        closePrice: lastSale.price == null ? null : unitsNumber(lastSale.price),
        buyFee,
        sellFee,
        profit: gross - sellFee - buyFee - target,
      };
    } else {
      trade = { openAt: claim.createdAt, openPrice: claim.p0, closeAt: null, closePrice: null, buyFee, sellFee: null, profit: null };
    }
  }
  const totals = { company: 0, client: 0 };
  const dayDays = (await loadDayDays(pool, [Number(row.id)])).get(Number(row.id));
  // MRA 风险日明细：当天最低价、跌破买入价幅度、当天保证金比例（不够时还需补多少 U）。
  const factorRows = await loadDayFactorRows(pool, Number(row.id));
  const paidEntries = (entryRows as any[]).filter(e => e.type === "entry" || e.type === "pay");
  const mraDays: {
    date: string; low: number; dropPct: number; ratio: number; required: number;
    enough: boolean; shortfall: number; days: number; mode: string;
  }[] = [];
  for (const [date, f] of Array.from(factorRows.entries())) {
    const nextMs = utcDayStartMs(date) + DAY_MS;
    let paid = 0;
    for (const e of paidEntries) if (num(e.at_ms) < nextMs) paid = unitsNumber(e.balance_after);
    const debt = Math.max(0, claim.p0 * claim.qty - paid);
    const ratio = debt > 1e-9 ? (f.low * claim.qty - debt) / debt : 0;
    const required = 0.1;
    const needU = Math.max(0, debt * (1 + required) - f.low * claim.qty);
    mraDays.push({
      date,
      low: f.low,
      dropPct: claim.p0 > 0 ? ((claim.p0 - f.low) / claim.p0) * 100 : 0,
      ratio,
      required,
      enough: ratio + 1e-9 >= required,
      shortfall: needU,
      days: f.days,
      mode: f.mode,
    });
  }
  const days = buildTimeDaily({
    totals,
    createdAt: num(row.created_at_ms),
    p0: unitsNumber(row.p0),
    qty: num(row.qty),
    fullPaidAt: row.full_paid_at_ms == null ? null : num(row.full_paid_at_ms),
    lastSettleDate: row.last_settle_date,
    companyTime: unitsNumber(row.company_time),
    clientTime: unitsNumber(row.client_time),
    payments: (entryRows as any[]).filter(e => e.type !== "sale").map(e => ({
      at: num(e.at_ms),
      amount: unitsNumber(e.amount),
      balanceAfter: unitsNumber(e.balance_after),
      kind: e.type === "entry" ? "entry" as const : "pay" as const,
    })),
    status: row.status,
    balance: unitsNumber(row.balance),
    dayDays,
    manualByDate: (await loadManualTime(pool, [Number(row.id)])).get(Number(row.id)),
  });
  const [manualRows] = await (pool as any).execute(
    `SELECT m.id, m.date, m.amount, m.note, m.created_at_ms, m.reverted_at_ms, m.created_by,
            cu.name AS createdByName, cu.username AS createdByUsername, ru.name AS revertedByName, ru.username AS revertedByUsername
       FROM eth_claim_manual_time m
       LEFT JOIN users cu ON cu.id = m.created_by
       LEFT JOIN users ru ON ru.id = m.reverted_by
      WHERE m.claim_id = ? ORDER BY m.id DESC`,
    [Number(row.id)],
  ) as any[];
  const manualTimes = (manualRows as any[]).map(r => ({
    id: num(r.id),
    date: String(r.date).slice(0, 10),
    amount: unitsNumber(r.amount),
    note: r.note ? String(r.note) : "",
    createdAt: num(r.created_at_ms),
    createdByName: r.createdByName || r.createdByUsername || null,
    revertedAt: r.reverted_at_ms == null ? null : num(r.reverted_at_ms),
    revertedByName: r.revertedByName || r.revertedByUsername || null,
  }));
  return {
    claim: {
      id: claim.id,
      orderNo: claim.orderNo,
      symbol: claim.symbol,
      qty: claim.qty,
      p0: claim.p0,
      status: claim.status,
      createdAt: claim.createdAt,
      totalPaid: claim.totalPaid,
      // 汇总含当天（未结算的今天也按实时计入）。
      companyTime: Math.max(claim.companyTime, totals.company),
      clientTime: Math.max(claim.clientTime, totals.client),
      gap: Math.max(0, Math.max(claim.companyTime, totals.company) - Math.max(claim.clientTime, totals.client)),
      fullPaidAt: claim.fullPaidAt,
      lastSettleDate: claim.lastSettleDate,
    },
    dailyAmount: Math.max(0, claim.p0 * claim.qty),
    trade,
    mraDays,
    manualTimes,
    // 最新的天排在最上面。
    days: days.reverse(),
  };
}

// ── 管理员视图 ────────────────────────────────────────────────────────────

export async function getEthClaimAdminState(user: { id: number; role?: string }) {
  const access = await requireEthClaimAdmin(user);
  const config = await getEthClaimConfig(true);
  const snapshot = await loadPriceSnapshot(config);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [runRows] = await (pool as any).execute(
    "SELECT * FROM eth_claim_settlement_runs ORDER BY settle_date DESC LIMIT 14",
  ) as any[];
  const [statRows] = await (pool as any).execute(
    `SELECT status, tier, COUNT(*) AS cnt, COALESCE(SUM(qty), 0) AS qty, COALESCE(SUM(balance), 0) AS balance
       FROM eth_claims GROUP BY status, tier`,
  ) as any[];
  const [todayRows] = await (pool as any).execute(
    "SELECT COUNT(*) AS cnt FROM eth_claims WHERE created_at_ms >= ?",
    [utcDayStartMs(utcDate(Date.now()))],
  ) as any[];
  const [userRows] = await (pool as any).execute(
    "SELECT COUNT(DISTINCT user_id) AS cnt FROM eth_claims",
  ) as any[];
  return {
    isAdmin: access.isAdmin,
    config,
    price: snapshot,
    settlementRuns: (runRows as any[]).map(r => ({
      settleDate: r.settle_date,
      status: r.status,
      price: r.price == null ? null : unitsNumber(r.price),
      changePct: r.change_pct == null ? null : num(r.change_pct),
      sources: safeParse(r.sources_json),
      reason: r.reason ?? null,
      processed: num(r.processed),
      failed: num(r.failed),
      attempts: num(r.attempts),
      lastAttemptAt: num(r.last_attempt_ms),
      finishedAt: r.finished_at_ms == null ? null : num(r.finished_at_ms),
    })),
    stats: {
      openClaims: ((statRows as any[]) ?? []).filter(r => r.status !== "closed" && r.status !== "terminated"),
      todayNewClaims: num((todayRows as any[])[0]?.cnt),
      totalUsers: num((userRows as any[])[0]?.cnt),
    },
  };
}

function safeParse(text: unknown): unknown {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
}

// ── 每日结算 ──────────────────────────────────────────────────────────────

export interface SettlementResult {
  ran: boolean;
  reason: string;
  settleDate: string;
  processed?: number;
  failed?: number;
  price?: string | null;
}

interface ClaimSettlementOutcome {
  status: EthClaimStatus;
  companyTime: bigint;
  clientTime: bigint;
  gap: bigint;
  terminated: boolean;
}

/**
 * 单个认领的结算计算（纯函数，便于测试）。
 * - active：CT 按天数增加；若已付满，CT 只计到付满日 00:00（付满当天不计公司时间）并冻结。
 * - active / full_paid / sold：UT 按天数累加当前 M（CT 冻结后 UT 继续累加，直至差额归零）。
 * - CT 冻结且 G=0 → settled。
 * - active 且结算价 ≤ 安全线 → terminated。
 */
export function settleClaimMath(params: {
  status: EthClaimStatus;
  p0: bigint;
  qty: number;
  balance: bigint;
  companyTime: bigint;
  clientTime: bigint;
  lastSettleDate: string;
  settleDate: string;
  fullPaidDay: string | null;
  safetyEnabled: boolean;
  price: bigint;
  /** MRA：lastSettleDate 起每一天的天数（方案 A 为 1，方案 B 为跌破百分点数）；缺省全按 1。 */
  dayDays?: number[];
  /** 平仓单：平仓日（北京时间），公司时间只计到平仓日（含）。 */
  soldDay?: string | null;
}): ClaimSettlementOutcome {
  const { p0, qty, balance, safetyEnabled, price } = params;
  const gapDays = Math.max(0, utcDaysBetween(params.lastSettleDate, params.settleDate));
  const dayAt = (i: number) => Math.max(1, Math.round(params.dayDays?.[i] ?? 1));
  const sumDays = (count: number) => { let t = 0; for (let i = 0; i < count; i += 1) t += dayAt(i); return BigInt(t); };
  const daily = p0 * BigInt(qty);
  let status = params.status;
  let ct = params.companyTime;
  let ut = params.clientTime;
  let ctFrozen = status !== "active" || (params.fullPaidDay != null);

  if (status === "active") {
    if (params.fullPaidDay != null) {
      const capDays = Math.max(0, utcDaysBetween(params.lastSettleDate, params.fullPaidDay));
      ct += daily * sumDays(Math.min(gapDays, capDays));
      status = "full_paid";
    } else {
      ct += daily * sumDays(gapDays);
    }
  }
  if (status === "sold" && params.soldDay && params.lastSettleDate <= params.soldDay) {
    // 平仓单：公司时间计到平仓日（含），之前多结算的天按比例回退。
    const capDays = params.settleDate <= params.soldDay ? gapDays : Math.max(0, utcDaysBetween(params.lastSettleDate, params.soldDay) + 1);
    ct += daily * sumDays(capDays);
  }
  if (status === "active" || status === "full_paid" || status === "sold") {
    ut += balance * BigInt(gapDays);
  }
  const gap = positiveBig(ct - ut);
  if (ctFrozen && gap === 0n && (status === "full_paid" || status === "sold")) status = "settled";

  let terminated = false;
  if (status === "active" && safetyEnabled) {
    const q = BigInt(qty);
    // S = P0 − M/q；结算价 ≤ S  ⇔  结算价 × q ≤ P0 × q − M
    if (q > 0n && price * q <= p0 * q - balance) {
      status = "terminated";
      terminated = true;
    }
  }
  return { status, companyTime: ct, clientTime: ut, gap, terminated };
}

async function reserveSettlementRun(settleDate: string, now: number, force: boolean): Promise<{ ok: boolean; reason: string }> {
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("数据库连接失败");
  const tx = conn as any;
  try {
    await tx.beginTransaction();
    const [rows] = await tx.execute("SELECT * FROM eth_claim_settlement_runs WHERE settle_date = ? FOR UPDATE", [settleDate]) as any[];
    const run = (rows as any[])[0];
    if (run) {
      const status = String(run.status);
      const attempts = num(run.attempts);
      const lastAttempt = num(run.last_attempt_ms);
      if (status === "done") { await tx.rollback(); return { ok: false, reason: "done" }; }
      if ((status === "running" || status === "partial") && now - lastAttempt < SETTLEMENT_RETRY_MS) { await tx.rollback(); return { ok: false, reason: status }; }
      if (status === "paused" && attempts >= SETTLEMENT_MAX_ATTEMPTS && !force) { await tx.rollback(); return { ok: false, reason: "paused" }; }
      if (status === "paused" && now - lastAttempt < SETTLEMENT_RETRY_MS && !force) { await tx.rollback(); return { ok: false, reason: "retry_wait" }; }
      await tx.execute(
        "UPDATE eth_claim_settlement_runs SET status = 'running', attempts = attempts + 1, last_attempt_ms = ? WHERE settle_date = ?",
        [now, settleDate],
      );
    } else {
      await tx.execute(
        "INSERT INTO eth_claim_settlement_runs (settle_date, status, attempts, last_attempt_ms) VALUES (?, 'running', 1, ?)",
        [settleDate, now],
      );
    }
    await tx.commit();
    return { ok: true, reason: "reserved" };
  } catch (error) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw error;
  } finally {
    try { tx.release?.(); } catch { /* ignore */ }
  }
}

async function markRun(settleDate: string, patch: {
  status: string; price?: string | null; changePct?: string | null; sourcesJson?: string | null;
  reason?: string | null; processed?: number; failed?: number; finished?: boolean;
}): Promise<void> {
  const pool = await getDbConnection();
  if (!pool) return;
  await (pool as any).execute(
    `UPDATE eth_claim_settlement_runs SET status = ?, price = ?, change_pct = ?, sources_json = ?, reason = ?, processed = ?, failed = ?, finished_at_ms = ?
      WHERE settle_date = ?`,
    [
      patch.status,
      patch.price ?? null,
      patch.changePct ?? null,
      patch.sourcesJson ?? null,
      patch.reason ? patch.reason.slice(0, 500) : null,
      patch.processed ?? 0,
      patch.failed ?? 0,
      patch.finished ? Date.now() : null,
      settleDate,
    ],
  );
}

async function settleOneClaim(claimId: number, settleDate: string, priceText: string, config: EthClaimConfig, now: number, lows: Map<string, number>, options: { skipTermination?: boolean } = {}): Promise<boolean> {
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("数据库连接失败");
  const tx = conn as any;
  try {
    await tx.beginTransaction();
    const row = await loadClaimForUpdate(tx, claimId);
    if (row.last_settle_date >= settleDate || !["active", "full_paid", "sold"].includes(row.status)) {
      await tx.rollback();
      return true;
    }
    const price = toUnits(priceText);
    const fullPaidDay = row.full_paid_at_ms != null && toUnits(row.total_paid) >= toUnits(row.p0) * BigInt(num(row.qty))
      ? utcDate(num(row.full_paid_at_ms))
      : null;
    // MRA：逐天按前一天最低价 + 当天结束时客户已付的钱，判定方案 A / 方案 B。
    const symbol = row.symbol === "SOL" ? "SOL" : "ETH";
    const p0n = unitsNumber(row.p0);
    const qtyn = num(row.qty);
    const target = p0n * qtyn;
    const entryRatio = Math.max(0, num(row.entry_bps)) / 10000;
    const [payRows] = await tx.execute(
      "SELECT type, amount, at_ms FROM eth_claim_ledger_entries WHERE claim_id = ? AND type IN ('entry','pay') ORDER BY at_ms ASC, id ASC",
      [row.id],
    ) as any[];
    const pays = (payRows as any[]).map(e => ({ at: num(e.at_ms), amount: Math.max(0, unitsNumber(e.amount)) }));
    const soldDay = row.sold_at_ms != null ? utcDate(num(row.sold_at_ms)) : null;
    const ctDays = row.status === "active"
      ? dateRange(row.last_settle_date, settleDate)
      : row.status === "sold" && soldDay
        ? dateRange(row.last_settle_date, settleDate < utcDate(utcDayStartMs(soldDay) + DAY_MS) ? settleDate : utcDate(utcDayStartMs(soldDay) + DAY_MS))
        : [];
    const dayDays: number[] = [];
    const factorRows: { date: string; low: number; days: number; mode: string }[] = [];
    {
      let pi = 0;
      let paid = 0;
      for (const date of ctDays) {
        const endMs = utcDayStartMs(date) + DAY_MS;
        while (pi < pays.length && pays[pi].at < endMs) { paid += pays[pi].amount; pi += 1; }
        const low = lows.get(`${symbol}|${date}`) ?? null;
        const res = mraDay({ p0: p0n, qty: qtyn, low, debt: Math.max(0, target - paid), entryRatio });
        dayDays.push(res.days);
        if (res.days > 1) factorRows.push({ date, low: low ?? 0, days: res.days, mode: res.mode });
      }
    }
    const outcome = settleClaimMath({
      status: row.status,
      p0: toUnits(row.p0),
      qty: num(row.qty),
      balance: toUnits(row.balance),
      companyTime: toUnits(row.company_time),
      clientTime: toUnits(row.client_time),
      lastSettleDate: row.last_settle_date,
      settleDate,
      fullPaidDay,
      safetyEnabled: config.safetyLine.enabled && !options.skipTermination,
      price,
      dayDays,
      soldDay,
    });
    const frozen = outcome.status !== "active" || fullPaidDay != null;
    await tx.execute(
      `UPDATE eth_claims SET company_time = ?, client_time = ?, status = ?, ct_frozen = ?, last_settle_date = ?, updated_at_ms = ?,
          terminated_at_ms = ?, terminated_price = ? WHERE id = ?`,
      [
        fromUnits(outcome.companyTime),
        fromUnits(outcome.clientTime),
        outcome.status,
        frozen ? 1 : 0,
        settleDate,
        now,
        outcome.terminated ? now : row.terminated_at_ms ?? null,
        outcome.terminated ? priceText : row.terminated_price ?? null,
        row.id,
      ],
    );
    for (const f of factorRows) {
      await tx.execute(
        `INSERT INTO eth_claim_day_factors (claim_id, date, low, days, mode) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE low = VALUES(low), days = VALUES(days), mode = VALUES(mode)`,
        [row.id, f.date, f.low.toFixed(8), f.days, f.mode],
      );
    }
    if (outcome.terminated) {
      const saleValue = price * BigInt(num(row.qty));
      await insertEntryInTx(tx, {
        claimId: row.id,
        userId: row.user_id,
        type: "terminate",
        amount: saleValue - target,
        price: priceText,
        atMs: now,
        balanceAfter: toUnits(row.balance),
        walletBalanceAfter: null,
        note: `市价触及安全线 ${settleDate} 结算价 ${priceText} U，购买自动结束`,
      });
    }
    // 平仓订单：时间元还清的当天，冻结的平仓款自动解锁，退回钱包余额。
    if (outcome.status === "settled" && row.status === "sold") {
      const target = toUnits(row.p0) * BigInt(num(row.qty));
      await releaseSaleFundsInTx(tx, {
        claimId: row.id, userId: row.user_id, balance: toUnits(row.balance), target,
        symText: row.symbol === "SOL" ? "SOL" : "ETH", now,
      });
    }
    await tx.execute(
      `INSERT INTO eth_claim_daily_snapshots (claim_id, date, price, balance, company_time, client_time, gap, status, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE price = VALUES(price), balance = VALUES(balance), company_time = VALUES(company_time),
         client_time = VALUES(client_time), gap = VALUES(gap), status = VALUES(status), created_at_ms = VALUES(created_at_ms)`,
      [
        row.id, settleDate, priceText, row.balance,
        fromUnits(outcome.companyTime), fromUnits(outcome.clientTime), fromUnits(outcome.gap), outcome.status, now,
      ],
    );
    await tx.commit();
    return true;
  } catch (error) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw error;
  } finally {
    try { tx.release?.(); } catch { /* ignore */ }
  }
}

let settlementRunning = false;

export async function runEthClaimSettlement(options: { now?: number; force?: boolean; skipTermination?: boolean } = {}): Promise<SettlementResult> {
  const now = options.now ?? Date.now();
  const force = Boolean(options.force);
  const settleDate = utcDate(now);
  if (settlementRunning) return { ran: false, reason: "busy", settleDate };
  settlementRunning = true;
  try {
    await ensureEthClaimInfrastructure();
    const config = await getEthClaimConfig(true);
    if (!force && now < settleTimeMsFor(now, config.product.settleTimeUtc)) {
      return { ran: false, reason: "not_due", settleDate };
    }
    const reservation = await reserveSettlementRun(settleDate, now, force);
    if (!reservation.ok) return { ran: false, reason: reservation.reason, settleDate };

    let snapshot: EthClaimPriceSnapshot;
    try {
      snapshot = await aggregateEthClaimPrice(config);
    } catch (error: any) {
      const reason = `行情聚合失败：${error?.message || error}`;
      await markRun(settleDate, { status: "paused", reason, finished: true });
      return { ran: false, reason: "price_unavailable", settleDate };
    }
    if (snapshot.paused || !snapshot.price) {
      await markRun(settleDate, {
        status: "paused",
        reason: snapshot.pauseReason || "行情异常，结算暂停",
        sourcesJson: JSON.stringify(snapshot.sources),
        finished: true,
      });
      console.warn(`[EthClaim] ${settleDate} 结算暂停：${snapshot.pauseReason}`);
      return { ran: false, reason: "paused", settleDate };
    }

    const pool = await getDbConnection();
    if (!pool) throw new Error("数据库连接失败");
    // 结算前先备齐所有待结算天数的最低价；任何一天取不到就暂停，不按错误价格记账。
    const [needRows] = await (pool as any).execute(
      `SELECT MIN(last_settle_date) AS mn FROM eth_claims WHERE status IN ('active', 'full_paid', 'sold') AND last_settle_date < ?`,
      [settleDate],
    ) as any[];
    const mn = (needRows as any[])[0]?.mn ? String((needRows as any[])[0].mn) : null;
    const lows = new Map<string, number>();
    if (mn && mn < settleDate) {
      const [symRows] = await (pool as any).execute(
        "SELECT DISTINCT symbol FROM eth_claims WHERE status IN ('active', 'full_paid', 'sold') AND last_settle_date < ?",
        [settleDate],
      ) as any[];
      const got = await ensureDailyLows(pool, (symRows as any[]).map(r => String(r.symbol ?? "ETH")), dateRange(mn, settleDate));
      for (const [k, v] of Array.from(got.lows.entries())) lows.set(k, v);
      if (got.missing.length > 0) {
        const reason = `最低价获取失败（${got.missing.slice(0, 3).join("、")}），结算稍后重试`;
        await markRun(settleDate, { status: "paused", reason, finished: true });
        console.warn(`[EthClaim] ${settleDate} ${reason}`);
        return { ran: false, reason: "low_unavailable", settleDate };
      }
    }
    let processed = 0;
    let failed = 0;
    const batchSize = 200;
    for (;;) {
      const [rows] = await (pool as any).execute(
        `SELECT id FROM eth_claims WHERE status IN ('active', 'full_paid', 'sold') AND last_settle_date < ? ORDER BY id LIMIT ${batchSize}`,
        [settleDate],
      ) as any[];
      if (!(rows as any[]).length) break;
      for (const r of rows as any[]) {
        try {
          const ok = await settleOneClaim(num(r.id), settleDate, snapshot.price, config, Date.now(), lows, { skipTermination: options.skipTermination });
          if (ok) processed += 1;
        } catch (error: any) {
          failed += 1;
          console.error(`[EthClaim] 认领 #${r.id} 结算失败：${error?.message || error}`);
        }
      }
    }
    const status = failed > 0 ? "partial" : "done";
    await markRun(settleDate, {
      status,
      price: snapshot.price,
      changePct: snapshot.change24hPct,
      sourcesJson: JSON.stringify(snapshot.sources),
      reason: failed > 0 ? `${failed} 个购买结算失败，稍后自动重试` : null,
      processed,
      failed,
      finished: true,
    });
    console.log(`[EthClaim] ${settleDate} 结算完成：价格 ${snapshot.price}，处理 ${processed}，失败 ${failed}`);
    return { ran: true, reason: status, settleDate, processed, failed, price: snapshot.price };
  } catch (error: any) {
    console.error("[EthClaim] 每日结算失败", error?.message || error);
    try { await markRun(settleDate, { status: "partial", reason: `结算异常：${error?.message || error}`, finished: true }); } catch { /* ignore */ }
    return { ran: false, reason: "error", settleDate };
  } finally {
    settlementRunning = false;
  }
}

let schedulerStarted = false;

export function startEthClaimSettlementScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const tick = async () => {
    try {
      const result = await runEthClaimSettlement();
      if (result.ran) console.log(`[EthClaim] 调度结算：${result.settleDate} ${result.reason}`);
    } catch (error: any) {
      console.error("[EthClaim] 调度异常", error?.message || error);
    }
  };
  setTimeout(tick, 20_000);
  setInterval(tick, 60_000);
  console.log("[EthClaim] ETH 时间认领每日结算调度器已启动（00:00 北京时间结算，每分钟检查）");
}

export function ethClaimAmountNumber(value: bigint): number {
  return unitsNumber(value);
}

export { decimalToNumber };

/**
 * 一次性回填：按 MRA 规则把全部订单的公司时间/客户时间从头重算。
 * 重置后逐天重跑结算（不触发安全线自动结束），结果写入快照与风险日表。
 */
export async function backfillEthClaimMra(options: { dryRun?: boolean } = {}): Promise<{ claims: { id: number; orderNo: string | null; status: string }[]; days: string[] }> {
  await ensureEthClaimInfrastructure();
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await pool.execute("SELECT id, order_no, status, created_at_ms, sold_at_ms, full_paid_at_ms FROM eth_claims ORDER BY id") as any[];
  const claims: { id: number; orderNo: string | null; status: string }[] = [];
  let minFirst: string | null = null;
  for (const r of rows as any[]) {
    if (String(r.status) === "terminated") { claims.push({ id: Number(r.id), orderNo: r.order_no ?? null, status: "terminated(跳过)" }); continue; }
    const first = utcDate(num(r.created_at_ms));
    if (minFirst == null || first < minFirst) minFirst = first;
    const status = r.sold_at_ms != null ? "sold" : r.full_paid_at_ms != null ? "full_paid" : "active";
    claims.push({ id: Number(r.id), orderNo: r.order_no ?? null, status });
    if (options.dryRun) continue;
    await pool.execute(
      "UPDATE eth_claims SET company_time = 0, client_time = 0, last_settle_date = ?, status = ?, ct_frozen = 0 WHERE id = ?",
      [first, status, Number(r.id)],
    );
    await pool.execute("DELETE FROM eth_claim_day_factors WHERE claim_id = ?", [Number(r.id)]);
    await pool.execute("DELETE FROM eth_claim_daily_snapshots WHERE claim_id = ?", [Number(r.id)]);
  }
  const days: string[] = [];
  if (options.dryRun || minFirst == null) return { claims, days };
  await pool.execute("DELETE FROM eth_claim_settlement_runs WHERE settle_date >= ?", [minFirst]);
  const today = utcDate(Date.now());
  for (const date of dateRange(minFirst, utcDate(utcDayStartMs(today) + DAY_MS))) {
    if (utcDaysBetween(minFirst, date) === 0) continue;
    days.push(date);
    const res = await runEthClaimSettlement({ now: utcDayStartMs(date) + DAY_MS / 2, force: true, skipTermination: true });
    console.log(`[EthClaim][回填] ${date}`, res);
    if (!res.ran && res.reason !== "done") throw new Error(`回填 ${date} 失败：${res.reason}`);
  }
  return { claims, days };
}


// ── 管理员代管（52 号账本 owner/admin） ─────────────────────────────────

/** 用户列表：每位客户的最低首付设置 + 当前持有汇总。 */
export async function adminListEthClaimUsers(user: { id: number; role?: string }) {
  await requireEthClaimAdmin(user);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute(
    `SELECT m.userId, m.role AS ledgerRole, COALESCE(NULLIF(m.nickname, ''), NULLIF(u.name, ''), u.username) AS name,
            u.username, u.avatar, s.min_entry_bps, s.updated_at_ms AS settingsUpdatedAtMs,
            (SELECT COUNT(*) FROM eth_claims c WHERE c.user_id = m.userId AND c.status IN ('active','full_paid')) AS activeCount,
            (SELECT COALESCE(SUM(c.qty), 0) FROM eth_claims c WHERE c.user_id = m.userId AND c.status IN ('active','full_paid')) AS activeQty,
            (SELECT COALESCE(SUM(c.balance), 0) FROM eth_claims c WHERE c.user_id = m.userId AND c.status IN ('active','full_paid')) AS activeBalance,
            (SELECT COUNT(*) FROM eth_claims c WHERE c.user_id = m.userId) AS orderCount
       FROM ledger_members m
       LEFT JOIN users u ON u.id = m.userId
       LEFT JOIN eth_claim_user_settings s ON s.user_id = m.userId
      WHERE m.ledgerId = ? AND m.role IN ('member', 'owner')
        AND EXISTS (SELECT 1 FROM eth_claims c WHERE c.user_id = m.userId)
      ORDER BY (COALESCE(activeCount, 0) > 0) DESC, orderCount DESC, name ASC`,
    [ETH_CLAIM_LEDGER_ID],
  ) as any[];
  const users: any[] = (rows as any[]).map(r => ({
      userId: Number(r.userId),
      name: r.name || r.username || `用户${r.userId}`,
      username: r.username || null,
      avatar: r.avatar || null,
      ledgerRole: r.ledgerRole || null,
      minEntryBps: r.min_entry_bps == null ? null : Math.round(Number(r.min_entry_bps)),
      updatedAtMs: r.settingsUpdatedAtMs == null ? null : num(r.settingsUpdatedAtMs),
      activeCount: num(r.activeCount),
      activeQty: num(r.activeQty),
      activeBalance: unitsNumber(r.activeBalance),
      orderCount: num(r.orderCount),
      coins: null as null | Record<"ETH" | "SOL", { qty: number; avgPrice: number; owed: number; value: number; paid: number }>,
      totalOwed: 0,
      entryTotal: 0,
      manualOwed: 0,
      manualCount: 0,
  }));
  // 持有中的订单：按币种汇总数量、合并均价（按数量加权）、尚欠时间元。
  for (const u of users) {
    if (u.activeCount <= 0) continue;
    try {
      const data = await listClaimsForUser(u.userId, null);
      let entryTotal = 0;
      const acc: Record<"ETH" | "SOL", { qty: number; value: number; owed: number; paid: number }> = {
        ETH: { qty: 0, value: 0, owed: 0, paid: 0 },
        SOL: { qty: 0, value: 0, owed: 0, paid: 0 },
      };
      for (const c of data.claims as any[]) {
        if (c.status !== "active" && c.status !== "full_paid") continue;
        const k: "ETH" | "SOL" = c.symbol === "SOL" ? "SOL" : "ETH";
        const qty = Number(c.qty) || 0;
        acc[k].qty += qty;
        acc[k].value += (Number(c.p0) || 0) * qty;
        acc[k].owed += Math.max(0, Number(c.timeOwed ?? 0) || 0);
        acc[k].paid += Math.max(0, Number(c.entryAmount ?? 0) || 0);
        entryTotal += Math.max(0, Number(c.entryAmount ?? 0) || 0);
      }
      u.coins = {
        ETH: { qty: acc.ETH.qty, avgPrice: acc.ETH.qty > 0 ? acc.ETH.value / acc.ETH.qty : 0, owed: acc.ETH.owed, value: acc.ETH.value, paid: acc.ETH.paid },
        SOL: { qty: acc.SOL.qty, avgPrice: acc.SOL.qty > 0 ? acc.SOL.value / acc.SOL.qty : 0, owed: acc.SOL.owed, value: acc.SOL.value, paid: acc.SOL.paid },
      };
      u.totalOwed = acc.ETH.owed + acc.SOL.owed;
      u.entryTotal = entryTotal;
    } catch (error: any) {
      console.warn("[EthClaim] 客户持仓汇总失败", u.userId, error?.message || error);
    }
  }
  return { users };
}

/** 设置/清除某用户的最低首付（bps，100 = 1%，10000 = 100%）。 */
export async function adminSetEthClaimUserMinEntryBps(user: { id: number; role?: string }, input: { targetUserId: number; minEntryBps: number | null }) {
  const access = await requireEthClaimAdmin(user);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const targetUserId = Number(input.targetUserId);
  const [memberRows] = await (pool as any).execute(
    "SELECT role FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1",
    [ETH_CLAIM_LEDGER_ID, targetUserId],
  ) as any[];
  if (!(memberRows as any[])[0]) throw new TRPCError({ code: "NOT_FOUND", message: "该用户不是 52 号账本成员" });
  let bps: number | null = null;
  if (input.minEntryBps != null) {
    bps = Math.round(Number(input.minEntryBps));
    if (!Number.isInteger(bps) || bps % 100 !== 0 || bps < 100 || bps > 10000) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "最低首付须为 1% 的整数倍，范围 1%–100%" });
    }
  }
  await (pool as any).execute(
    `INSERT INTO eth_claim_user_settings (user_id, min_entry_bps, updated_by, updated_at_ms) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE min_entry_bps = VALUES(min_entry_bps), updated_by = VALUES(updated_by), updated_at_ms = VALUES(updated_at_ms)`,
    [targetUserId, bps, access.userId, Date.now()],
  );
  return { success: true as const, targetUserId, minEntryBps: bps };
}

/** 某用户的订单列表，并附最近一次卖出记录（是否可撤回）。 */
export async function adminListEthClaimUserClaims(user: { id: number; role?: string }, input: { userId: number; status?: string | null }) {
  await requireEthClaimAdmin(user);
  const targetUserId = Number(input.userId);
  const data = await listClaimsForUser(targetUserId, input.status ?? null);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [saleRows] = await (pool as any).execute(
    `SELECT s.id, s.claim_id, s.by_admin, s.credited_amount, s.created_at_ms, s.reverted_at_ms, s.reverted_by, ru.name AS revertedByName, ru.username AS revertedByUsername
       FROM eth_claim_sales s
       LEFT JOIN users ru ON ru.id = s.reverted_by
      WHERE s.user_id = ?
      ORDER BY s.id DESC`,
    [targetUserId],
  ) as any[];
  const latestSale = new Map<number, any>();
  for (const r of (saleRows as any[])) {
    const cid = Number(r.claim_id);
    if (latestSale.has(cid)) continue;
    latestSale.set(cid, r);
  }
  return {
    ...data,
    claims: (data.claims as any[]).map(c => {
      const sale = latestSale.get(Number(c.id));
      return {
        ...c,
        lastSale: sale ? {
          id: num(sale.id),
          byAdmin: Number(sale.by_admin) === 1,
          credited: unitsNumber(sale.credited_amount),
          at: num(sale.created_at_ms),
          revertedAt: sale.reverted_at_ms == null ? null : num(sale.reverted_at_ms),
          revertedByName: sale.revertedByName || sale.revertedByUsername || null,
        } : null,
      };
    }),
  };
}

/** 管理员代客户卖出（按市价，与客户自己卖出规则一致）。 */
export async function adminSellEthClaim(user: { id: number; role?: string }, input: { claimId: number }) {
  const access = await requireEthClaimAdmin(user);
  const config = await getEthClaimConfig();
  const snapshot = await getEthClaimPrice(config, { force: true });
  const solSnap = await getSolUsdtPrice().catch(() => null);
  const now = Date.now();
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT user_id FROM eth_claims WHERE id = ? LIMIT 1", [Number(input.claimId)]) as any[];
  const ownerUserId = Number((rows as any[])[0]?.user_id || 0);
  if (!ownerUserId) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
  return await withGlobalWalletTransaction(ownerUserId, async (tx: any) => {
    const row = await loadClaimForUpdate(tx, Number(input.claimId));
    const priceText = pickSellPriceText(row, solSnap, snapshot);
    return sellClaimCoreInTx(tx, row, priceText, now, { actorUserId: access.userId, byAdmin: true });
  });
}

/** 撤回管理员卖出：恢复订单卖出前的全部字段，删除卖出产生的流水并扣回已退回钱包的金额。 */
export async function adminRevertEthClaimSale(user: { id: number; role?: string }, input: { claimId: number }) {
  const access = await requireEthClaimAdmin(user);
  const claimId = Number(input.claimId);
  const now = Date.now();
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT user_id FROM eth_claims WHERE id = ? LIMIT 1", [claimId]) as any[];
  const ownerUserId = Number((rows as any[])[0]?.user_id || 0);
  if (!ownerUserId) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
  return await withGlobalWalletTransaction(ownerUserId, async (tx: any) => {
    const row = await loadClaimForUpdate(tx, claimId);
    if (row.status !== "sold" && row.status !== "settled") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "只有已卖出的订单可以撤回" });
    }
    const [saleRows] = await tx.execute(
      "SELECT * FROM eth_claim_sales WHERE claim_id = ? AND by_admin = 1 AND reverted_at_ms IS NULL ORDER BY id DESC LIMIT 1 FOR UPDATE",
      [claimId],
    ) as any[];
    const sale = (saleRows as any[])[0];
    if (!sale) throw new TRPCError({ code: "BAD_REQUEST", message: "这笔订单没有可撤回的管理员卖出记录" });
    const [laterEntries] = await tx.execute(
      "SELECT COUNT(*) AS cnt FROM eth_claim_ledger_entries WHERE claim_id = ? AND id > ?",
      [claimId, sale.first_entry_id],
    ) as any[];
    if (num((laterEntries as any[])[0]?.cnt) > 0) {
      throw new TRPCError({ code: "CONFLICT", message: "卖出后已有新的资金记录，不能自动撤回，请联系技术处理" });
    }
    const [laterSnaps] = await tx.execute(
      "SELECT COUNT(*) AS cnt FROM eth_claim_daily_snapshots WHERE claim_id = ? AND created_at_ms > ?",
      [claimId, num(sale.created_at_ms)],
    ) as any[];
    if (num((laterSnaps as any[])[0]?.cnt) > 0) {
      throw new TRPCError({ code: "CONFLICT", message: "卖出后已经过结算，不能自动撤回" });
    }
    const credited = toUnits(sale.credited_amount ?? "0");
    let walletAfter: bigint | null = null;
    if (credited > 0n) {
      await assertGlobalWalletDebit(tx, ownerUserId, "USDT", fromUnits(credited));
      await tx.execute(
        `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
        [ETH_CLAIM_LEDGER_ID, ownerUserId, fromUnits(-credited), `[consume] 撤回时间元卖出解锁 #${claimId}`.slice(0, 255)],
      );
      walletAfter = await readWalletBalanceInTx(tx, ownerUserId);
      await tx.execute(
        `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description) VALUES (?, ?, 'consume', ?, ?, ?)`,
        [ownerUserId, fromUnits(-credited), claimId, fromUnits(walletAfter), `撤回管理员卖出，扣回已退回钱包 ${fromUnits(credited)} U`],
      );
    }
    await tx.execute("DELETE FROM eth_claim_ledger_entries WHERE claim_id = ? AND id > ?", [claimId, sale.first_entry_id]);
    let factorDates: string[] = [];
    try { factorDates = JSON.parse(String(sale.factor_dates_json || "[]")); } catch { factorDates = []; }
    for (const d of factorDates.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(String(x)))) {
      await tx.execute("DELETE FROM eth_claim_day_factors WHERE claim_id = ? AND date = ?", [claimId, d]);
    }
    const before = safeParse(sale.before_json) as any;
    if (!before) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "卖出前快照损坏，无法撤回" });
    await tx.execute(
      `UPDATE eth_claims SET balance = ?, total_paid = ?, full_paid_at_ms = ?, sold_at_ms = ?, sale_proceeds = ?, company_time = ?, ct_frozen = ?, status = ?, withdrawn_total = ?, updated_at_ms = ? WHERE id = ?`,
      [before.balance, before.total_paid, before.full_paid_at_ms ?? null, before.sold_at_ms ?? null, before.sale_proceeds ?? null,
        before.company_time, num(before.ct_frozen), before.status, before.withdrawn_total ?? "0", now, claimId],
    );
    await tx.execute("UPDATE eth_claim_sales SET reverted_at_ms = ?, reverted_by = ? WHERE id = ?", [now, access.userId, sale.id]);
    return { success: true as const, restoredStatus: String(before.status || "active"), walletDeducted: unitsNumber(credited), walletAfter: walletAfter == null ? null : unitsNumber(walletAfter) };
  });
}

/** 管理员：在某张订单的某一天增加手工时间元（当天公司贷出增加）。 */
export async function adminAddEthClaimManualTime(user: { id: number; role?: string }, input: { claimId: number; date?: string | null; amount: number; note?: string | null }) {
  const access = await requireEthClaimAdmin(user);
  await ensureEthClaimInfrastructure();
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT id, user_id, status, created_at_ms FROM eth_claims WHERE id = ? LIMIT 1", [Number(input.claimId)]) as any[];
  const claim = (rows as any[])[0];
  if (!claim) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
  if (claim.status !== "active" && claim.status !== "full_paid") throw new TRPCError({ code: "BAD_REQUEST", message: "只能给持有中的订单加时间元" });
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "时间元须大于 0" });
  if (amount > 1_000_000_000) throw new TRPCError({ code: "BAD_REQUEST", message: "单笔时间元过大" });
  const today = utcDate(Date.now());
  const firstDay = utcDate(num(claim.created_at_ms));
  let date = input.date ? String(input.date).slice(0, 10) : today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new TRPCError({ code: "BAD_REQUEST", message: "日期格式不正确" });
  if (date < firstDay) throw new TRPCError({ code: "BAD_REQUEST", message: `不能早于订单开始日 ${firstDay}` });
  if (date > today) date = today;
  const note = String(input.note ?? "").trim().slice(0, 500);
  const amountText = amount.toFixed(8).replace(/\.?0+$/, "");
  const [result] = await (pool as any).execute(
    "INSERT INTO eth_claim_manual_time (claim_id, user_id, date, amount, note, created_by, created_at_ms) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [Number(input.claimId), Number(claim.user_id), date, amountText, note || null, access.userId, Date.now()],
  ) as any[];
  return { id: Number(result.insertId), date, amount };
}

/** 管理员：撤回手工时间元。 */
export async function adminRevertEthClaimManualTime(user: { id: number; role?: string }, input: { id: number }) {
  const access = await requireEthClaimAdmin(user);
  const pool = await getDbConnection();
  if (!pool) throw new Error("数据库连接失败");
  const [rows] = await (pool as any).execute("SELECT id, reverted_at_ms FROM eth_claim_manual_time WHERE id = ? LIMIT 1", [Number(input.id)]) as any[];
  const row = (rows as any[])[0];
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "手工记录不存在" });
  if (row.reverted_at_ms != null) throw new TRPCError({ code: "BAD_REQUEST", message: "该手工记录已撤回" });
  await (pool as any).execute("UPDATE eth_claim_manual_time SET reverted_at_ms = ?, reverted_by = ? WHERE id = ?", [Date.now(), access.userId, Number(input.id)]);
  return { success: true as const };
}

/** 读取若干订单的手工时间元（按订单 → 日期汇总）。 */
async function loadManualTime(pool: any, claimIds: number[]): Promise<Map<number, Map<string, { amount: number; notes: string[] }>>> {
  const out = new Map<number, Map<string, { amount: number; notes: string[] }>>();
  if (claimIds.length === 0) return out;
  const [rows] = await (pool as any).execute(
    `SELECT claim_id, date, amount, note FROM eth_claim_manual_time
      WHERE claim_id IN (${claimIds.map(() => "?").join(",")}) AND reverted_at_ms IS NULL ORDER BY id ASC`,
    claimIds,
  ) as any[];
  for (const r of rows as any[]) {
    const k = Number(r.claim_id);
    if (!out.has(k)) out.set(k, new Map());
    const m = out.get(k)!;
    const d = String(r.date).slice(0, 10);
    const cur = m.get(d) ?? { amount: 0, notes: [] };
    cur.amount += Math.max(0, unitsNumber(r.amount));
    if (r.note) cur.notes.push(String(r.note));
    m.set(d, cur);
  }
  return out;
}

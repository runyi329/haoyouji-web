import { createStockLotUpsideVersion, type StockLotUpsideRule } from '../shared/stock-lot-downside';

export const STOCK_LOT_UPSIDE_RULES_DDL = `CREATE TABLE IF NOT EXISTS ledger_stock_lot_upside_rules (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, ledger_id INT NOT NULL, category_id INT NOT NULL,
  lot_id BIGINT NOT NULL, user_id INT NOT NULL, version INT NOT NULL, enabled BOOLEAN NOT NULL,
  threshold_price DECIMAL(30,12) NOT NULL, profit_percent DECIMAL(12,8) NOT NULL,
  remaining_percent DECIMAL(12,8) NOT NULL DEFAULT 0,
  start_date DATE NOT NULL, effective_at DATETIME(3) NOT NULL COMMENT 'UTC business effective instant',
  baseline_raw_price DECIMAL(30,12) NOT NULL, baseline_counted_price DECIMAL(30,12) NOT NULL,
  baseline_status VARCHAR(12) NOT NULL, baseline_source VARCHAR(24) NOT NULL,
  holding_start_at VARCHAR(40) NULL, currency VARCHAR(4) NOT NULL,
  created_at DATETIME(3) NOT NULL COMMENT 'UTC server audit time',
  UNIQUE KEY uk_stock_lot_upside_version (ledger_id,category_id,lot_id,version),
  INDEX idx_stock_lot_upside_category (ledger_id,category_id,effective_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const missingTable = (e: any) => e?.code === 'ER_NO_SUCH_TABLE' || e?.errno === 1146;
const iso = (value: unknown) => value instanceof Date ? value.toISOString() : String(value);
const utcMillisColumn = (name: string) => `CONCAT(LEFT(DATE_FORMAT(${name},'%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS ${name}`;
const columns = `ledger_id,category_id,lot_id,user_id,version,enabled,threshold_price,profit_percent,remaining_percent,
  DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,${utcMillisColumn('effective_at')},
  baseline_raw_price,baseline_counted_price,baseline_status,baseline_source,holding_start_at,currency,
  ${utcMillisColumn('created_at')}`;
function decode(r: any): StockLotUpsideRule {
  return { ledgerId: Number(r.ledger_id), categoryId: Number(r.category_id), lotId: Number(r.lot_id), userId: Number(r.user_id),
    version: Number(r.version), enabled: Number(r.enabled) === 1, thresholdPrice: Number(r.threshold_price),
    profitPercent: Number(r.profit_percent), remainingPercent: Number(r.remaining_percent ?? 0),
    startDate: r.start_date ? String(r.start_date) : undefined, effectiveAt: iso(r.effective_at),
    baselineRawPrice: Number(r.baseline_raw_price), baselineCountedPrice: Number(r.baseline_counted_price),
    baselineStatus: r.baseline_status ?? undefined, baselineSource: r.baseline_source ?? undefined,
    holdingStartAt: r.holding_start_at ?? undefined, currency: r.currency, createdAt: iso(r.created_at) };
}
/** SELECT-only whole-ledger batch for settings/CAS: every saved version, no date filter. */
export async function readAllStockLotUpsideRules(conn: any, ledgerId: number,
  onRows?: (rows: any[]) => void): Promise<StockLotUpsideRule[]> {
  try {
    const [rows] = await conn.execute(`SELECT ${columns} FROM ledger_stock_lot_upside_rules
      WHERE ledger_id=? ORDER BY category_id,lot_id,version`, [ledgerId]);
    onRows?.(rows as any[]);
    return (rows as any[]).map(decode);
  } catch (e) { if (missingTable(e)) { onRows?.([]); return []; } throw e; }
}
/** SELECT-only category batch used by current portfolio/member valuation. */
export async function readStockLotUpsideRules(conn: any, ledgerId: number, categoryId: number): Promise<StockLotUpsideRule[]> {
  try {
    const [rows] = await conn.execute(`SELECT ${columns} FROM ledger_stock_lot_upside_rules
      WHERE ledger_id=? AND category_id=? ORDER BY lot_id,version`, [ledgerId, categoryId]);
    return (rows as any[]).map(decode);
  } catch (e) { if (missingTable(e)) return []; throw e; }
}
/** SELECT-only current highest version; caller locks lot then opening event first. */
export async function readLatestStockLotUpsideRuleForUpdate(conn: any, ledgerId: number, categoryId: number, lotId: number): Promise<StockLotUpsideRule | null> {
  try {
    const [rows] = await conn.execute(`SELECT ${columns} FROM ledger_stock_lot_upside_rules
      WHERE ledger_id=? AND category_id=? AND lot_id=? ORDER BY version DESC LIMIT 1 FOR UPDATE`,
    [ledgerId, categoryId, lotId]);
    return rows[0] ? decode(rows[0]) : null;
  } catch (e) { if (missingTable(e)) return null; throw e; }
}
/** Owner-only lazy migration; reads never create tables. */
export async function ensureStockLotUpsideRulesTable(conn: any): Promise<void> {
  await conn.execute(STOCK_LOT_UPSIDE_RULES_DDL);
}
const mysqlUtc = (s: string) => new Date(s).toISOString().slice(0, 23).replace('T', ' ');
/** Caller holds the scoped lot FOR UPDATE in a transaction; unique version enforces CAS too. */
export async function appendStockLotUpsideRule(conn: any, input: Parameters<typeof createStockLotUpsideVersion>[0]): Promise<StockLotUpsideRule> {
  const [rows] = await conn.execute(`SELECT ${columns} FROM ledger_stock_lot_upside_rules
    WHERE ledger_id=? AND category_id=? AND lot_id=? ORDER BY version DESC LIMIT 1 FOR UPDATE`,
  [input.ledgerId, input.categoryId, input.lotId]);
  const next = createStockLotUpsideVersion(input, rows[0] ? decode(rows[0]) : null);
  try {
    await conn.execute(`INSERT INTO ledger_stock_lot_upside_rules
      (ledger_id,category_id,lot_id,user_id,version,enabled,threshold_price,profit_percent,remaining_percent,
       start_date,effective_at,baseline_raw_price,baseline_counted_price,baseline_status,baseline_source,
       holding_start_at,currency,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [next.ledgerId, next.categoryId, next.lotId, next.userId, next.version, next.enabled ? 1 : 0, next.thresholdPrice,
      next.profitPercent, next.remainingPercent, next.startDate, mysqlUtc(next.effectiveAt),
      next.baselineRawPrice, next.baselineCountedPrice, next.baselineStatus ?? 'ready',
      next.baselineSource ?? 'owner_threshold', next.holdingStartAt ?? null, next.currency, mysqlUtc(next.createdAt!)]);
  } catch (e: any) { if (e?.code === 'ER_DUP_ENTRY') throw new Error('止盈版本冲突，请刷新后重试'); throw e; }
  return next;
}

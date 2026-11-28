import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import type { Ledger37Actor } from './ledger37-calendar-recorder';
import { parsePortfolioInstrument } from '../shared/portfolio-instruments';
import type { Ledger37AiProjectStatsResult, Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';

export const ledger37AiProjectStatsSchema = z.object({ ledgerId: z.literal(37) }).strict();
export type Ledger37AiProjectStatsDependencies = { connection: any };
const FORBIDDEN = '仅37号账本真实所有者或真实管理员可读取AI项目统计';
const PENDING = '原始买入或剩余数量待核验；初始市值及合计可能不完整';
const ZERO = BigInt(0);
const SCALE = BigInt('100000000');
const authorizationErrors = new WeakSet<TRPCError>();
function invalid(): never { throw new Error('invalid read evidence'); }
function forbidden(): never {
  const error = new TRPCError({ code: 'FORBIDDEN', message: FORBIDDEN });
  authorizationErrors.add(error);
  throw error;
}
function positiveId(raw: unknown): number {
  if ((typeof raw !== 'number' && typeof raw !== 'string') || (typeof raw === 'string' && !/^\d+$/.test(raw))) return invalid();
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) return invalid();
  return value;
}
function count(raw: unknown): number {
  if (raw === 0 || raw === '0') return 0;
  return positiveId(raw);
}
/** MySQL DECIMAL must arrive as text. Reject lossy driver decimalNumbers, exponent and overflow. */
function decimal(raw: unknown, integerDigits: number): bigint | null {
  if (typeof raw !== 'string' || raw.length > integerDigits + 9) return null;
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(raw);
  if (!match || match[1].replace(/^0+/, '').length > integerDigits) return null;
  return BigInt(match[1]) * SCALE + BigInt((match[2] ?? '').padEnd(8, '0'));
}
function decimalText(units: bigint, scale = SCALE, digits = 8): string {
  const fraction = String(units % scale).padStart(digits, '0').replace(/0+$/, '');
  return `${units / scale}${fraction ? `.${fraction}` : ''}`;
}
function nullableText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  return typeof raw === 'string' ? raw : invalid();
}
function dateText(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === raw ? raw : null;
}
async function select(connection: any, sql: string, values: unknown[] = []): Promise<any[]> {
  const [rows] = await connection.execute(sql, values);
  if (!Array.isArray(rows)) return invalid();
  return rows;
}
async function authorize(ctx: Ledger37Actor, connection: any): Promise<void> {
  if (!ctx?.user || !Number.isSafeInteger(ctx.user.id) || ctx.user.id <= 0
    || ctx.isViewingAs || (ctx.realUser && ctx.realUser.id !== ctx.user.id)) return forbidden();
  const rows = await select(connection, `SELECT l.id AS ledgerId, l.ownerId, m.userId AS memberUserId,
    m.role AS memberRole, m.member_type AS memberType
    FROM ledgers l INNER JOIN ledger_members m ON m.ledgerId = l.id AND m.userId = ?
    INNER JOIN users u ON u.id = m.userId
    WHERE l.id = 37 AND m.member_type = 'real' ORDER BY m.id ASC`, [ctx.user.id]);
  if (rows.length !== 1) return forbidden();
  const row = rows[0];
  if (Number(row.ledgerId) !== 37 || Number(row.memberUserId) !== ctx.user.id || row.memberType !== 'real') return forbidden();
  if (Number(row.ownerId) !== ctx.user.id && row.memberRole !== 'admin') return forbidden();
}
function verifyScope(row: any): void {
  if (positiveId(row.ledgerId) !== 37 || positiveId(row.categoryLedgerId) !== 37
    || row.parentId !== null || row.accountingMode !== 'stock_portfolio') return invalid();
  positiveId(row.categoryId);
}
function buildRow(raw: any, sold: any | undefined): Ledger37AiProjectStatsRow {
  verifyScope(raw);
  const lotId = positiveId(raw.lotId), categoryId = positiveId(raw.categoryId);
  if (typeof raw.projectName !== 'string' || !raw.projectName.trim() || typeof raw.symbol !== 'string') return invalid();
  const instrument = parsePortfolioInstrument(raw.symbol);
  const quantity = decimal(raw.initialQuantity, 16), unitCost = decimal(raw.unitCost, 12);
  const eventQuantity = decimal(raw.openingQuantity, 16), executionPrice = decimal(raw.executionPrice, 12);
  // Both persisted originals must independently agree. No fallback to reference price, amount, fees or participation.
  const openingVerified = raw.openingEventId != null
    && positiveId(raw.openingEventId) === positiveId(raw.openedEventId)
    && Number(raw.openingLedgerId) === 37 && Number(raw.openingCategoryId) === categoryId
    && raw.openingSymbol === raw.symbol && raw.openingStatus === 'active'
    && ['buy', 'add'].includes(raw.openingType);
  const originalVerified = openingVerified && quantity !== null && quantity > ZERO
    && unitCost !== null && unitCost > ZERO && quantity === eventQuantity && unitCost === executionPrice;
  const soldQuantity = sold ? decimal(sold.soldQuantity, 48) : ZERO;
  const remaining = originalVerified && soldQuantity !== null && soldQuantity <= quantity!
    && (!sold || count(sold.invalidSaleCount) === 0) ? quantity! - soldQuantity : null;
  const ready = originalVerified && instrument !== null && remaining !== null;
  const priceVerified = openingVerified && unitCost !== null && unitCost > ZERO && unitCost === executionPrice;
  const quantityVerified = openingVerified && quantity !== null && quantity > ZERO && quantity === eventQuantity;
  return {
    lotId, categoryId, projectName: raw.projectName, symbol: instrument?.symbol ?? raw.symbol,
    stockName: nullableText(raw.stockName), displaySymbol: instrument?.displaySymbol ?? raw.symbol,
    currency: instrument?.currency ?? null, quantityUnit: instrument?.quantityUnit ?? null,
    openedDate: dateText(raw.openedDate), note: nullableText(raw.note),
    initialQuantity: quantityVerified ? decimalText(quantity!) : null,
    buyPrice: priceVerified ? decimalText(unitCost!) : null,
    remainingQuantity: remaining === null ? null : decimalText(remaining),
    initialMarketValue: ready ? decimalText(quantity! * executionPrice!, SCALE * SCALE, 16) : null,
    status: ready ? remaining === ZERO ? 'closed' : 'active' : 'pending', notice: ready ? null : PENDING,
  };
}
/**
 * Independent SELECT-only reader; no DB module, ensure, transaction, quote, overview or write dependency.
 * The caller owns a single injected connection (and may wrap it in a READ ONLY transaction).
 * Returns every verified active/closed lot; does not choose the future UI's status filter.
 */
export async function readLedger37AiProjectStats(
  ctx: Ledger37Actor, raw: unknown, deps: Ledger37AiProjectStatsDependencies,
): Promise<Ledger37AiProjectStatsResult> {
  const input = ledger37AiProjectStatsSchema.safeParse(raw);
  if (!input.success) throw new TRPCError({ code: 'BAD_REQUEST', message: '无效的37号AI项目统计输入' });
  try {
    await authorize(ctx, deps.connection);
    // Start from scoped lots, retaining absent/mismatched opening links as pending instead of dropping them.
    const lots = await select(deps.connection, `SELECT l.id AS lotId, l.ledger_id AS ledgerId,
      l.category_id AS categoryId, c.ledgerId AS categoryLedgerId, c.name AS projectName,
      c.parentId, c.accounting_mode AS accountingMode, l.symbol, l.stock_name AS stockName,
      l.opened_event_id AS openedEventId, DATE_FORMAT(l.opened_at, '%Y-%m-%d') AS openedDate, l.note,
      CAST(l.initial_quantity AS CHAR) AS initialQuantity, CAST(l.unit_cost AS CHAR) AS unitCost,
      opening.id AS openingEventId, opening.ledger_id AS openingLedgerId, opening.category_id AS openingCategoryId,
      opening.symbol AS openingSymbol, opening.status AS openingStatus, opening.event_type AS openingType,
      CAST(opening.quantity AS CHAR) AS openingQuantity, CAST(opening.execution_price AS CHAR) AS executionPrice
      FROM ledger_stock_lots l
      INNER JOIN ledger_categories c ON c.id = l.category_id AND c.ledgerId = l.ledger_id
      LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
        AND opening.ledger_id = l.ledger_id AND opening.category_id = l.category_id AND opening.symbol = l.symbol
      WHERE l.ledger_id = 37 AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
        AND (opening.id IS NULL OR opening.status = 'active') ORDER BY c.id ASC, l.id ASC`);
    // An active buy without a same-ledger/category/symbol lot cannot silently become an empty/zero result.
    const orphans = await select(deps.connection, `SELECT opening.id AS openingEventId
      FROM ledger_stock_events opening
      INNER JOIN ledger_categories c ON c.id = opening.category_id AND c.ledgerId = opening.ledger_id
      WHERE opening.ledger_id = 37 AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
        AND opening.status = 'active' AND opening.event_type IN ('buy', 'add')
        AND NOT EXISTS (SELECT 1 FROM ledger_stock_lots l WHERE l.opened_event_id = opening.id
          AND l.ledger_id = opening.ledger_id AND l.category_id = opening.category_id AND l.symbol = opening.symbol)`);
    if (orphans.length) return invalid();
    // Check the other direction too: a scoped active sale cannot point at an absent/out-of-scope lot.
    const crossSales = await select(deps.connection, `SELECT sale.id AS saleEventId
      FROM ledger_stock_events sale
      INNER JOIN ledger_categories c ON c.id = sale.category_id AND c.ledgerId = sale.ledger_id
      INNER JOIN ledger_stock_event_lot_allocations a ON a.event_id = sale.id
      LEFT JOIN ledger_stock_lots l ON l.id = a.lot_id AND l.ledger_id = sale.ledger_id
        AND l.category_id = sale.category_id AND l.symbol = sale.symbol
      WHERE sale.ledger_id = 37 AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
        AND sale.status = 'active' AND sale.event_type IN ('reduce', 'sell') AND l.id IS NULL`);
    if (crossSales.length) return invalid();
    // Exactly one aggregated row per lot; never join raw sales into the original price/quantity query.
    // Voided/inactive sales do not reduce remaining quantity. Missing/cross links are explicit bad evidence.
    const sales = await select(deps.connection, `SELECT l.id AS lotId, l.ledger_id AS ledgerId,
      l.category_id AS categoryId, c.ledgerId AS categoryLedgerId, c.parentId, c.accounting_mode AS accountingMode,
      CAST(SUM(CASE WHEN sale.status = 'active' AND sale.event_type IN ('reduce', 'sell')
        THEN a.quantity ELSE 0 END) AS CHAR) AS soldQuantity,
      (SUM(CASE WHEN sale.id IS NULL OR sale.status IS NULL
        OR (sale.status = 'active' AND (sale.event_type IS NULL OR sale.event_type NOT IN ('reduce', 'sell')
          OR a.quantity IS NULL OR a.quantity <= 0))
        THEN 1 ELSE 0 END)
        + COUNT(CASE WHEN sale.status = 'active' THEN a.event_id END)
        - COUNT(DISTINCT CASE WHEN sale.status = 'active' THEN a.event_id END)) AS invalidSaleCount
      FROM ledger_stock_event_lot_allocations a
      INNER JOIN ledger_stock_lots l ON l.id = a.lot_id
      INNER JOIN ledger_categories c ON c.id = l.category_id AND c.ledgerId = l.ledger_id
      LEFT JOIN ledger_stock_events sale ON sale.id = a.event_id AND sale.ledger_id = l.ledger_id
        AND sale.category_id = l.category_id AND sale.symbol = l.symbol
      WHERE l.ledger_id = 37 AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
      GROUP BY l.id, l.ledger_id, l.category_id, c.ledgerId, c.parentId, c.accounting_mode`);
    const saleMap = new Map<number, any>();
    for (const sale of sales) {
      verifyScope(sale);
      const id = positiveId(sale.lotId);
      if (saleMap.has(id)) return invalid();
      count(sale.invalidSaleCount);
      saleMap.set(id, sale);
    }
    const lotIds = new Set<number>(), openingIds = new Set<number>();
    const rows: Ledger37AiProjectStatsRow[] = [];
    for (const lot of lots) {
      const id = positiveId(lot.lotId);
      if (lotIds.has(id)) return invalid();
      lotIds.add(id);
      // Also fail closed if a broken fake/driver bypasses the SQL inactive-opening exclusion.
      if (lot.openingEventId != null && ['voided', 'closed'].includes(lot.openingStatus)) continue;
      if (lot.openingEventId != null) {
        const eventId = positiveId(lot.openingEventId);
        if (openingIds.has(eventId)) return invalid();
        openingIds.add(eventId);
      }
      const sale = saleMap.get(id);
      if (sale && positiveId(sale.categoryId) !== positiveId(lot.categoryId)) return invalid();
      rows.push(buildRow(lot, sale));
    }
    return { ledgerId: 37, checkedAt: new Date().toISOString(), rows };
  } catch (error) {
    if (error instanceof TRPCError && authorizationErrors.has(error)) throw error;
    // Do not serialize driver/SQL/credential details, including those nested in a TRPCError.
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'AI项目统计暂不可读取，请稍后重试' });
  }
}

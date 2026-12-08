import type { Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow, Ledger37AiProjectStockRow } from '../shared/ledger37-ai-project-ownership';
import { parsePortfolioInstrument } from '../shared/portfolio-instruments';

export type Ledger37OwnershipQuote = { symbol: string; price: string; asOf: string; priceDate: string; source: string; stale?: boolean };
export type Ledger37OwnershipPnlDependencies = {
  connection: any;
  now?: Date;
  getCryptoQuotes?: (symbols: readonly string[]) => Promise<Record<string, Ledger37OwnershipQuote>>;
};
type PnlFields = {
  marketPrice: string | null; floatingPnl: string | null; realizedPnl: string | null;
  closedMarketValueCny: string | null;
  realizedPnlCny: string | null; pnlAsOf: string | null; pnlSource: string | null; fxLockedAt: string | null;
};
type Row = Ledger37AiProjectOwnershipRow & PnlFields;
type StockRow = Ledger37AiProjectStockRow & PnlFields;
type QuoteRow = Pick<Row, 'categoryId' | 'symbol' | 'status'>;
type LockRow = Pick<Row, 'categoryId' | 'currency'>;
type Decimal = { units: bigint; scale: number };
type Quote = Ledger37OwnershipQuote & { time: number; rank: number; value: Decimal };
const ZERO = BigInt(0);
const ONE: Decimal = { units: BigInt(1), scale: 0 };
const EMPTY: PnlFields = { marketPrice: null, floatingPnl: null, realizedPnl: null,
  realizedPnlCny: null, closedMarketValueCny: null, pnlAsOf: null, pnlSource: null, fxLockedAt: null };
const ERROR = 'R1个人盈亏证据暂不可读取';
function invalid(): never { throw new Error(ERROR); }
function id(raw: unknown): number {
  if ((typeof raw !== 'number' && typeof raw !== 'string') || (typeof raw === 'string' && !/^\d+$/.test(raw))) return invalid();
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : invalid();
}
// Variable-scale arithmetic: a live price is not rounded to the stored quantity's eight decimals.
function decimal(raw: unknown): Decimal | null {
  if (typeof raw !== 'string' || raw.length > 160) return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
  return match ? { units: BigInt(match[1] + (match[2] ?? '')), scale: (match[2] ?? '').length } : null;
}
function power(scale: number): bigint { return BigInt(`1${'0'.repeat(scale)}`); }
function add(a: Decimal, b: Decimal, subtract = false): Decimal {
  const scale = Math.max(a.scale, b.scale);
  return { units: a.units * power(scale - a.scale) + (subtract ? -b.units : b.units) * power(scale - b.scale), scale };
}
function multiply(a: Decimal, b: Decimal): Decimal { return { units: a.units * b.units, scale: a.scale + b.scale }; }
function equal(a: Decimal | null, b: Decimal | null): boolean { return a !== null && b !== null && add(a, b, true).units === ZERO; }
function text(value: Decimal): string {
  if (value.units === ZERO) return '0';
  const negative = value.units < ZERO;
  const units = negative ? -value.units : value.units;
  const scale = power(value.scale);
  const fraction = value.scale ? String(units % scale).padStart(value.scale, '0').replace(/0+$/, '') : '';
  return `${negative ? '-' : ''}${units / scale}${fraction ? `.${fraction}` : ''}`;
}
function date(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const value = new Date(`${raw}T00:00:00.000Z`);
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === raw ? raw : null;
}
// The existing MySQL DATETIME convention is Beijing time; provider timestamps must have a zone.
function timestamp(raw: unknown, stored = false): { iso: string; time: number } | null {
  if (typeof raw !== 'string') return null;
  const normalized = stored ? raw.replace(' ', 'T') : raw;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})?$/.exec(normalized);
  if (!match || !date(match[1]) || Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4]) > 59
    || (!stored && !match[6])) return null;
  if (match[6] && match[6] !== 'Z') {
    const [hours, minutes] = match[6].slice(1).split(':').map(Number);
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) return null;
  }
  const time = Date.parse(normalized + (match[6] ? '' : '+08:00'));
  return Number.isFinite(time) ? { time, iso: new Date(time).toISOString() } : null;
}
function beijingDate(time: number): string { return new Date(time + 8 * 60 * 60_000).toISOString().slice(0, 10); }
async function select(connection: any, sql: string, values: unknown[] = []): Promise<any[]> {
  const [rows] = await connection.execute(sql, values);
  return Array.isArray(rows) ? rows : invalid();
}
function quote(raw: any, now: number, today: string, crypto: boolean): Quote | null {
  const instrument = parsePortfolioInstrument(raw?.symbol);
  const price = decimal(raw?.price), asOf = timestamp(raw?.asOf, !crypto), priceDate = date(raw?.priceDate);
  if (!instrument || raw.symbol !== instrument.symbol || (instrument.market === 'CRYPTO') !== crypto
    || !price || price.units <= ZERO || !asOf || !priceDate || priceDate > today) return null;
  if (crypto) {
    const allowed = ['Gate.io', 'HTX', 'PancakeSwap V2 (BSC)', 'Hotcoin BTY/USDT 现货', 'MEXC BTY/USDT 现货'];
    if (!allowed.includes(raw.source) || asOf.time > now + 5_000
      || (!raw.stale && now - asOf.time > 120_000)) return null;
  } else if (!['close', 'intraday', 'reference'].includes(raw.source) || asOf.time > now) return null;
  return { symbol: raw.symbol, price: text(price), asOf: asOf.iso, priceDate, source: raw.source,
    time: asOf.time, rank: raw.source === 'intraday' ? 3 : raw.source === 'close' ? 2 : 1, value: price };
}
function newer(a: Quote, b: Quote): boolean {
  return a.priceDate > b.priceDate || (a.priceDate === b.priceDate && (a.time > b.time || (a.time === b.time && a.rank > b.rank)));
}
async function stockQuotes(rows: readonly QuoteRow[], connection: any, now: number, today: string): Promise<Map<string, Quote>> {
  const result = new Map<string, Quote>();
  const active = rows.filter(row => row.status === 'active' && parsePortfolioInstrument(row.symbol)?.market !== 'CRYPTO');
  if (!active.length) return result;
  const categories = Array.from(new Set(active.map(row => row.categoryId)));
  const symbols = Array.from(new Set(active.map(row => row.symbol)));
  const allowed = new Set(active.map(row => `${row.categoryId}:${row.symbol}`));
  const placeholders = (values: unknown[]) => values.map(() => '?').join(',');
  const scope = `ledger_id = 37 AND category_id IN (${placeholders(categories)}) AND symbol IN (${placeholders(symbols)})`;
  const mysqlNow = new Date(now + 8 * 60 * 60_000).toISOString().slice(0, 23).replace('T', ' ');
  const records = await select(connection, `SELECT ranked.ledgerId, ranked.categoryId, ranked.symbol,
    ranked.price, ranked.priceDate, ranked.asOf, ranked.source FROM (
      SELECT ledger_id AS ledgerId, category_id AS categoryId, symbol, CAST(price AS CHAR) AS price,
        DATE_FORMAT(price_date, '%Y-%m-%d') AS priceDate,
        DATE_FORMAT(captured_at, '%Y-%m-%d %H:%i:%s.%f') AS asOf, 'close' AS source,
        ROW_NUMBER() OVER (PARTITION BY category_id, symbol ORDER BY price_date DESC, captured_at DESC, id DESC) AS rowRank
      FROM ledger_stock_price_snapshots WHERE ${scope} AND price > 0 AND price_date <= ? AND captured_at <= ?
    ) ranked WHERE ranked.rowRank = 1
    UNION ALL
    SELECT ledger_id AS ledgerId, category_id AS categoryId, symbol, CAST(price AS CHAR) AS price,
      DATE_FORMAT(price_date, '%Y-%m-%d') AS priceDate,
      DATE_FORMAT(captured_at, '%Y-%m-%d %H:%i:%s.%f') AS asOf, 'intraday' AS source
    FROM ledger_stock_intraday_quotes WHERE ${scope} AND price > 0 AND price_date <= ? AND captured_at <= ?
    UNION ALL
    SELECT ranked.ledgerId, ranked.categoryId, ranked.symbol, ranked.price, ranked.priceDate, ranked.asOf, ranked.source FROM (
      SELECT ledger_id AS ledgerId, category_id AS categoryId, symbol, CAST(market_reference_price AS CHAR) AS price,
        DATE_FORMAT(market_reference_at, '%Y-%m-%d') AS priceDate,
        DATE_FORMAT(market_reference_at, '%Y-%m-%d %H:%i:%s.%f') AS asOf, 'reference' AS source,
        ROW_NUMBER() OVER (PARTITION BY category_id, symbol ORDER BY id DESC) AS rowRank
      FROM ledger_stock_events WHERE ${scope} AND status = 'active' AND market_reference_price IS NOT NULL
    ) ranked WHERE ranked.rowRank = 1`,
    [...categories, ...symbols, today, mysqlNow, ...categories, ...symbols, today, mysqlNow, ...categories, ...symbols]);
  for (const record of records) {
    const categoryId = id(record.categoryId), key = `${categoryId}:${record.symbol}`;
    if (id(record.ledgerId) !== 37 || !allowed.has(key)) return invalid();
    const value = quote(record, now, today, false);
    const old = result.get(key);
    if (value && (!old || newer(value, old))) result.set(key, value);
  }
  return result;
}
function lockRate(c: any, row: LockRow, now: number): { rate: Decimal; lockedAt: string; time: number } | null {
  if (c.lockEventId == null) return null;
  const rate = decimal(c.cnyRate), asOf = timestamp(c.quoteAsOf, true), lockedAt = timestamp(c.lockedAt, true);
  if (id(c.lockEventId) !== id(c.sellEventId) || id(c.lockLedgerId) !== 37 || id(c.lockCategoryId) !== row.categoryId
    || row.categoryId !== 90250 || c.lockCurrency !== row.currency || !['CNY', 'USD', 'USDT'].includes(c.lockCurrency)
    || !rate || rate.units <= ZERO || add(rate, { units: BigInt(100), scale: 0 }, true).units >= ZERO
    || (row.currency === 'CNY' && !equal(rate, ONE)) || !asOf || !lockedAt
    || asOf.time > lockedAt.time + 5_000 || lockedAt.time > now || asOf.time > now + 5_000
    || typeof c.lockSource !== 'string' || !c.lockSource.trim() || c.lockSource.length > 80
    || !['sale', 'existing_baseline'].includes(c.lockKind)) return null;
  return { rate, lockedAt: lockedAt.iso, time: lockedAt.time };
}
type ClosureTotal = { quantity: Decimal; pnl: Decimal; cny: Decimal; saleCny: Decimal; foreignValid: boolean;
  latest: { iso: string; time: number } | null; latestDate: string | null; lockTime: { iso: string; time: number } | null };
async function saleLocksAvailable(connection: any): Promise<boolean> {
  const tables = await select(connection, `SELECT TABLE_NAME FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_sale_fx_locks' LIMIT 1`);
  return tables.some(table => (table.TABLE_NAME ?? table.table_name) === 'ledger_stock_sale_fx_locks');
}
async function realized(rows: Row[], connection: any, now: number, today: string, hasLocks: boolean): Promise<void> {
  if (!rows.length) return;
  // Without the optional lock table, still re-read real quantities/prices; foreign CNY stays unknown.
  const ids = rows.map(row => row.participationId);
  const records = await select(connection, `SELECT closure.id AS closureId, closure.participation_id AS participationId,
    closure.sell_event_id AS sellEventId, CAST(closure.quantity AS CHAR) AS quantity,
    CAST(closure.sale_price AS CHAR) AS salePrice, CAST(p.entry_price AS CHAR) AS entryPrice,
    p.ledger_id AS ledgerId, p.category_id AS categoryId, p.lot_id AS lotId, p.user_id AS userId,
    l.id AS scopedLotId, l.ledger_id AS lotLedgerId, l.category_id AS lotCategoryId, l.symbol AS lotSymbol,
    c.ledgerId AS categoryLedgerId, c.parentId, c.accounting_mode AS accountingMode,
    opening.id AS openingEventId, opening.status AS openingStatus,
    sale.id AS saleEventId, sale.ledger_id AS saleLedgerId, sale.category_id AS saleCategoryId,
    sale.symbol AS saleSymbol, sale.status AS saleStatus, sale.event_type AS saleType,
    DATE_FORMAT(sale.actual_traded_at, '%Y-%m-%d') AS closedDate,
    DATE_FORMAT(sale.actual_traded_at, '%Y-%m-%d %H:%i:%s.%f') AS saleAsOf,
    ${hasLocks ? `fx.event_id AS lockEventId, fx.ledger_id AS lockLedgerId, fx.category_id AS lockCategoryId,
    fx.currency AS lockCurrency, CAST(fx.cny_rate AS CHAR) AS cnyRate,
    DATE_FORMAT(fx.quote_as_of, '%Y-%m-%d %H:%i:%s.%f') AS quoteAsOf,
    DATE_FORMAT(fx.locked_at, '%Y-%m-%d %H:%i:%s.%f') AS lockedAt, fx.source AS lockSource, fx.lock_kind AS lockKind` : 'NULL AS lockEventId'}
    FROM ledger_stock_participation_closures closure
    INNER JOIN ledger_stock_lot_participations p ON p.id = closure.participation_id AND p.ledger_id = 37
    LEFT JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = 37 AND l.category_id = p.category_id
    LEFT JOIN ledger_categories c ON c.id = p.category_id AND c.ledgerId = 37
    LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
      AND opening.ledger_id = 37 AND opening.category_id = p.category_id AND opening.symbol = l.symbol
    LEFT JOIN ledger_stock_events sale ON sale.id = closure.sell_event_id AND sale.ledger_id = 37
      AND sale.category_id = p.category_id AND sale.symbol = l.symbol
    ${hasLocks ? 'LEFT JOIN ledger_stock_sale_fx_locks fx ON fx.event_id = sale.id AND fx.ledger_id = 37 AND fx.category_id = p.category_id' : ''}
    WHERE p.ledger_id = 37 AND p.id IN (${ids.map(() => '?').join(',')})
      AND (c.id IS NULL OR (c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'))
      AND (opening.id IS NULL OR opening.status = 'active')
    ORDER BY closure.participation_id ASC, closure.id ASC`, ids);
  const byId = new Map(rows.map(row => [row.participationId, row]));
  if (byId.size !== rows.length) return invalid();
  const totals = new Map<number, ClosureTotal>();
  const seenIds = new Set<number>(), seenEvents = new Set<string>();
  for (const c of records) {
    const participationId = id(c.participationId), row = byId.get(participationId);
    const closureId = id(c.closureId), sellEventId = id(c.sellEventId), key = `${participationId}:${sellEventId}`;
    if (!row || id(c.ledgerId) !== 37 || id(c.categoryLedgerId) !== 37 || id(c.lotLedgerId) !== 37
      || id(c.categoryId) !== row.categoryId || id(c.lotCategoryId) !== row.categoryId
      || id(c.lotId) !== row.lotId || id(c.scopedLotId) !== row.lotId || id(c.userId) !== row.userId
      || c.lotSymbol !== row.symbol || c.parentId !== null || c.accountingMode !== 'stock_portfolio'
      || seenIds.has(closureId) || seenEvents.has(key) || !equal(decimal(c.entryPrice), decimal(row.buyPrice))) return invalid();
    seenIds.add(closureId); seenEvents.add(key);
    if (c.openingEventId != null && c.openingStatus !== 'active') return invalid();
    if (id(c.saleEventId) !== sellEventId || id(c.saleLedgerId) !== 37 || id(c.saleCategoryId) !== row.categoryId
      || c.saleSymbol !== row.symbol) return invalid();
    if (['voided', 'closed'].includes(c.saleStatus)) continue;
    const quantity = decimal(c.quantity), price = decimal(c.salePrice), closedDate = date(c.closedDate);
    const saleAsOf = timestamp(c.saleAsOf, true);
    if (c.saleStatus !== 'active' || !['sell', 'reduce'].includes(c.saleType)
      || !quantity || quantity.units <= ZERO || !price || price.units <= ZERO || !closedDate || closedDate > today
      || (row.openedDate !== null && closedDate < row.openedDate) || !saleAsOf || saleAsOf.time > now
      || beijingDate(saleAsOf.time) !== closedDate) return invalid();
    const total = totals.get(participationId) ?? { quantity: { units: ZERO, scale: 0 }, pnl: { units: ZERO, scale: 0 },
      cny: { units: ZERO, scale: 0 }, saleCny: { units: ZERO, scale: 0 }, foreignValid: true, latest: null, latestDate: null, lockTime: null };
    totals.set(participationId, total);
    const pnl = multiply(quantity, add(decimal(row.buyPrice)!, price, true));
    total.quantity = add(total.quantity, quantity); total.pnl = add(total.pnl, pnl);
    // Bad lock evidence cannot make even a genuine zero foreign profit look CNY-verified.
    let lock: ReturnType<typeof lockRate> = null;
    try { lock = hasLocks ? lockRate(c, row, now) : null; } catch { lock = null; }
    const rate = lock?.rate ?? (row.currency === 'CNY' ? ONE : null);
    if (rate) {
      total.cny = add(total.cny, multiply(pnl, rate));
      total.saleCny = add(total.saleCny, multiply(multiply(quantity, price), rate));
    } else total.foreignValid = false;
    if (lock && (!total.lockTime || lock.time > total.lockTime.time)) total.lockTime = { iso: lock.lockedAt, time: lock.time };
    if (!total.latest || saleAsOf.time > total.latest.time) total.latest = saleAsOf;
    if (!total.latestDate || closedDate > total.latestDate) total.latestDate = closedDate;
  }
  // Commit fields only after the entire batch has passed scope/identity validation.
  for (const row of rows) {
    const total = totals.get(row.participationId);
    const expected = decimal(row.closedQuantity);
    if (!expected || !equal(expected, total?.quantity ?? { units: ZERO, scale: 0 })
      || (!total && row.closedQuantity !== '0')
      || (total && total.latestDate !== row.closedDate)) continue;
    row.realizedPnl = total ? text(total.pnl) : '0';
    row.realizedPnlCny = !total ? '0' : total.foreignValid ? text(total.cny) : null;
    row.closedMarketValueCny = row.status === 'closed' && total?.foreignValid ? text(total.saleCny) : null;
    row.fxLockedAt = total?.foreignValid ? total.lockTime?.iso ?? null : null;
    if (row.pnlAsOf === null && total?.latest) {
      row.pnlAsOf = total.latest.iso; row.pnlSource = 'participation_closures';
    }
  }
}

// Full-lot evidence only: no participation, user, profit-allocation or rule linkage.
// Only closed lots need realized amounts; active partial lots retain unknown realized fields.
async function stockRealized(rows: StockRow[], connection: any, now: number, today: string, hasLocks: boolean): Promise<void> {
  if (!rows.length) return;
  const byId = new Map(rows.map(row => [row.lotId, row]));
  if (byId.size !== rows.length) return invalid();
  const ids = rows.map(row => row.lotId);
  const records = await select(connection, `SELECT a.id AS allocationId, a.lot_id AS allocatedLotId,
    a.event_id AS sellEventId, CAST(a.quantity AS CHAR) AS quantity,
    l.id AS lotId, l.ledger_id AS lotLedgerId, l.category_id AS lotCategoryId, l.symbol AS lotSymbol,
    CAST(l.initial_quantity AS CHAR) AS initialQuantity, CAST(l.unit_cost AS CHAR) AS entryPrice,
    DATE_FORMAT(l.opened_at, '%Y-%m-%d') AS openedDate, l.opened_event_id AS openedEventId,
    c.ledgerId AS categoryLedgerId, c.parentId, c.accounting_mode AS accountingMode,
    opening.id AS openingEventId, opening.ledger_id AS openingLedgerId,
    opening.category_id AS openingCategoryId, opening.symbol AS openingSymbol,
    opening.status AS openingStatus, opening.event_type AS openingType,
    CAST(opening.quantity AS CHAR) AS openingQuantity, CAST(opening.execution_price AS CHAR) AS openingPrice,
    sale.id AS saleEventId, sale.ledger_id AS saleLedgerId, sale.category_id AS saleCategoryId,
    sale.symbol AS saleSymbol, sale.status AS saleStatus, sale.event_type AS saleType,
    CAST(sale.execution_price AS CHAR) AS salePrice,
    DATE_FORMAT(sale.actual_traded_at, '%Y-%m-%d') AS closedDate,
    DATE_FORMAT(sale.actual_traded_at, '%Y-%m-%d %H:%i:%s.%f') AS saleAsOf,
    ${hasLocks ? `fx.event_id AS lockEventId, fx.ledger_id AS lockLedgerId, fx.category_id AS lockCategoryId,
    fx.currency AS lockCurrency, CAST(fx.cny_rate AS CHAR) AS cnyRate,
    DATE_FORMAT(fx.quote_as_of, '%Y-%m-%d %H:%i:%s.%f') AS quoteAsOf,
    DATE_FORMAT(fx.locked_at, '%Y-%m-%d %H:%i:%s.%f') AS lockedAt, fx.source AS lockSource, fx.lock_kind AS lockKind` : 'NULL AS lockEventId'}
    FROM ledger_stock_lots l
    LEFT JOIN ledger_categories c ON c.id = l.category_id AND c.ledgerId = 37
    LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
      AND opening.ledger_id = 37 AND opening.category_id = l.category_id AND opening.symbol = l.symbol
    LEFT JOIN ledger_stock_event_lot_allocations a ON a.lot_id = l.id
    LEFT JOIN ledger_stock_events sale ON sale.id = a.event_id AND sale.ledger_id = 37
      AND sale.category_id = l.category_id AND sale.symbol = l.symbol
    ${hasLocks ? 'LEFT JOIN ledger_stock_sale_fx_locks fx ON fx.event_id = sale.id AND fx.ledger_id = 37 AND fx.category_id = l.category_id' : ''}
    WHERE l.ledger_id = 37 AND l.id IN (${ids.map(() => '?').join(',')})
      AND (c.id IS NULL OR (c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'))
      AND (opening.id IS NULL OR opening.status = 'active')
    ORDER BY l.id ASC, a.id ASC`, ids);
  const totals = new Map<number, ClosureTotal>();
  const seenIds = new Set<number>(), seenEvents = new Set<string>();
  for (const c of records) {
    const lotId = id(c.lotId), row = byId.get(lotId);
    if (!row || id(c.lotLedgerId) !== 37 || id(c.categoryLedgerId) !== 37
      || id(c.lotCategoryId) !== row.categoryId || c.lotSymbol !== row.symbol
      || c.parentId !== null || c.accountingMode !== 'stock_portfolio'
      || !equal(decimal(c.initialQuantity), decimal(row.initialQuantity))
      || !equal(decimal(c.entryPrice), decimal(row.buyPrice)) || c.openedDate !== row.openedDate
      || id(c.openingEventId) !== id(c.openedEventId) || id(c.openingLedgerId) !== 37
      || id(c.openingCategoryId) !== row.categoryId || c.openingSymbol !== row.symbol
      || c.openingStatus !== 'active' || !['buy', 'add'].includes(c.openingType)
      || !equal(decimal(c.openingQuantity), decimal(row.initialQuantity))
      || !equal(decimal(c.openingPrice), decimal(row.buyPrice))) return invalid();
    if (c.allocationId == null) {
      if (c.allocatedLotId != null || c.sellEventId != null || c.saleEventId != null) return invalid();
      continue;
    }
    const allocationId = id(c.allocationId), sellEventId = id(c.sellEventId), key = `${lotId}:${sellEventId}`;
    if (id(c.allocatedLotId) !== lotId || seenIds.has(allocationId) || seenEvents.has(key)
      || id(c.saleEventId) !== sellEventId || id(c.saleLedgerId) !== 37
      || id(c.saleCategoryId) !== row.categoryId || c.saleSymbol !== row.symbol) return invalid();
    seenIds.add(allocationId); seenEvents.add(key);
    if (['voided', 'closed'].includes(c.saleStatus)) continue;
    const quantity = decimal(c.quantity), price = decimal(c.salePrice), closedDate = date(c.closedDate);
    const saleAsOf = timestamp(c.saleAsOf, true);
    if (c.saleStatus !== 'active' || !['sell', 'reduce'].includes(c.saleType)
      || !quantity || quantity.units <= ZERO || !price || price.units <= ZERO || !closedDate || closedDate > today
      || (row.openedDate !== null && closedDate < row.openedDate) || !saleAsOf || saleAsOf.time > now
      || beijingDate(saleAsOf.time) !== closedDate) return invalid();
    const total = totals.get(lotId) ?? { quantity: { units: ZERO, scale: 0 }, pnl: { units: ZERO, scale: 0 },
      cny: { units: ZERO, scale: 0 }, saleCny: { units: ZERO, scale: 0 }, foreignValid: true,
      latest: null, latestDate: null, lockTime: null };
    totals.set(lotId, total);
    const pnl = multiply(quantity, add(price, decimal(row.buyPrice)!, true));
    total.quantity = add(total.quantity, quantity); total.pnl = add(total.pnl, pnl);
    let lock: ReturnType<typeof lockRate> = null;
    try { lock = hasLocks ? lockRate(c, row, now) : null; } catch { lock = null; }
    const rate = lock?.rate ?? (row.currency === 'CNY' ? ONE : null);
    if (rate) {
      total.cny = add(total.cny, multiply(pnl, rate));
      total.saleCny = add(total.saleCny, multiply(multiply(quantity, price), rate));
    } else total.foreignValid = false;
    if (lock && (!total.lockTime || lock.time > total.lockTime.time)) total.lockTime = { iso: lock.lockedAt, time: lock.time };
    if (!total.latest || saleAsOf.time > total.latest.time) total.latest = saleAsOf;
  }
  // Commit only after the complete independent stock batch passes identity checks and lot conservation.
  for (const row of rows) {
    const initial = decimal(row.initialQuantity), remaining = decimal(row.remainingQuantity), total = totals.get(row.lotId);
    if (!initial || !remaining || !total || !equal(add(initial, remaining, true), total.quantity)) continue;
    row.realizedPnl = text(total.pnl);
    row.realizedPnlCny = total.foreignValid ? text(total.cny) : null;
    row.closedMarketValueCny = row.status === 'closed' && total.foreignValid ? text(total.saleCny) : null;
    row.fxLockedAt = total.foreignValid ? total.lockTime?.iso ?? null : null;
    row.pnlAsOf = total.latest?.iso ?? null; row.pnlSource = 'stock_event_lot_allocations';
  }
}

// Pure enrichment boundary: callers MUST first run the authorized, strictly validated ownership reader.
// No actor/DB discovery, rule reads, migration, cache, background jobs, or network operations live here.
// Legacy: at most three SELECTs. Optional full stockRows: at most one extra batch, never per lot.
export async function attachLedger37AiOwnershipPnl(
  result: Ledger37AiProjectOwnershipResult, deps: Ledger37OwnershipPnlDependencies,
): Promise<Ledger37AiProjectOwnershipResult> {
  const rows: Row[] = result.rows.map(row => ({ ...row, ...EMPTY }));
  const stockRows: StockRow[] | undefined = result.stockRows?.map(row => ({ ...row, ...EMPTY }));
  const copy = { ...result, members: result.members.map(member => ({ ...member })), rows,
    ...(stockRows === undefined ? {} : { stockRows }) };
  const now = (deps.now ?? new Date()).getTime();
  if (result.ledgerId !== 37 || !Number.isFinite(now)) return copy;
  const today = beijingDate(now);
  const isEligible = (row: Row | StockRow) => {
    const instrument = parsePortfolioInstrument(row.symbol), entry = decimal(row.buyPrice), remaining = decimal(row.remainingQuantity);
    return (row.status === 'active' || row.status === 'closed') && instrument?.symbol === row.symbol
      && instrument.currency === row.currency && entry !== null && entry.units > ZERO && remaining !== null
      && (row.status === 'active' ? remaining.units > ZERO : remaining.units === ZERO);
  };
  const eligible = rows.filter(isEligible);
  const eligibleStocks = (stockRows ?? []).filter(row => {
    const initial = decimal(row.initialQuantity), remaining = decimal(row.remainingQuantity);
    return isEligible(row) && initial !== null && initial.units > ZERO && remaining !== null
      && add(initial, remaining, true).units >= ZERO;
  });
  const quoteRows: QuoteRow[] = [...eligible, ...eligibleStocks];
  let stocks = new Map<string, Quote>();
  try { stocks = await stockQuotes(quoteRows, deps.connection, now, today); } catch { /* Optional price evidence unavailable. */ }
  const cryptoSymbols = Array.from(new Set(quoteRows.filter(row => row.status === 'active'
    && parsePortfolioInstrument(row.symbol)?.market === 'CRYPTO').map(row => row.symbol)));
  const crypto = new Map<string, Quote>();
  if (cryptoSymbols.length && deps.getCryptoQuotes) {
    try {
      const records = await deps.getCryptoQuotes(cryptoSymbols);
      const cryptoNow = deps.now ? deps.now.getTime() : Date.now();
      for (const symbol of cryptoSymbols) {
        const raw = records?.[symbol];
        if (!raw || raw.symbol !== symbol) continue;
        const value = quote(raw, cryptoNow, beijingDate(cryptoNow), true);
        if (value) crypto.set(symbol, value);
      }
    } catch { /* No stale stock/day-close fallback for live crypto. */ }
  }
  const attachFloating = (row: Row | StockRow, stockDirection: boolean) => {
    if (row.status !== 'active') return;
    const value = parsePortfolioInstrument(row.symbol)?.market === 'CRYPTO'
      ? crypto.get(row.symbol) : stocks.get(`${row.categoryId}:${row.symbol}`);
    if (!value) return;
    row.marketPrice = value.price;
    const change = stockDirection ? add(value.value, decimal(row.buyPrice)!, true)
      : add(decimal(row.buyPrice)!, value.value, true);
    row.floatingPnl = text(multiply(decimal(row.remainingQuantity)!, change));
    row.pnlAsOf = value.asOf; row.pnlSource = value.source;
  };
  for (const row of eligible) attachFloating(row, false);
  for (const row of eligibleStocks) attachFloating(row, true);
  const closedStocks = eligibleStocks.filter(row => row.status === 'closed');
  if (eligible.length || closedStocks.length) {
    try {
      const hasLocks = await saleLocksAvailable(deps.connection);
      try { await realized(eligible, deps.connection, now, today, hasLocks); } catch { /* Preserve every authorized personal row. */ }
      try { await stockRealized(closedStocks, deps.connection, now, today, hasLocks); } catch { /* Stock evidence never overrides personal evidence. */ }
    } catch { /* Optional lock-table metadata unavailable; no realized fields fabricated. */ }
  }
  return copy;
}

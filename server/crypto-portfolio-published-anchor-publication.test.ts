import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';
import { buildCryptoPortfolioDailyPayload, cryptoPortfolioStockAnchor } from './shared/crypto-portfolio-calendar';

const m = vi.hoisted(() => ({ conn: null as any, tx: null as any, usd: vi.fn(), stock: vi.fn(), crypto: vi.fn(), dirty: vi.fn() }));
vi.mock('./db', () => ({ getDbConnection: async () => m.conn, getDbTransactionConnection: async () => m.tx }));
vi.mock('./stock-usd-cny-rate', () => ({ fetchStockUsdCnyAtClose: m.usd, getLiveStockUsdCnyQuote: vi.fn() }));
vi.mock('./crypto-portfolio-quotes', () => ({ fetchCryptoPortfolioCloseQuotes: m.crypto, fetchCryptoPortfolioQuotes: vi.fn() }));
vi.mock('./stock-unified-close-quotes', async original => ({ ...(await original<any>()), fetchOvernightUnifiedCloseQuotes: m.stock, fetchUnifiedCloseQuotes: m.stock }));
vi.mock('./stock-calendar-result-cache', () => ({ decodeStockCalendarResult: (value: string) => JSON.parse(value), markStockCalendarResultDirty: m.dirty }));

const categoryId = 90250, userId = 510025, symbol = 'CRYPTO:UNI-USDT', friday = '2026-11-27';
const lots = [
  { id: 1, symbol: '301228.SZ', initialQuantity: 2, unitCost: 100, openingFee: 0, openedDate: '2026-11-24', actualTradedAt: '2026-11-24T14:00:00+08:00', registeredAt: '2026-11-24T14:01:00+08:00' },
  { id: 2, symbol: 'AAOI', initialQuantity: 2, unitCost: 100, openingFee: 0, openedDate: '2026-11-25', actualTradedAt: '2026-11-25T22:00:00+08:00', registeredAt: '2026-11-25T22:01:00+08:00' },
  { id: 3, symbol, initialQuantity: 10, unitCost: 4.2, openingFee: 0, openedDate: '2026-11-21', actualTradedAt: '2026-11-21T12:00:00+08:00', registeredAt: '2026-11-21T12:01:00+08:00' },
];
const participations = lots.map(l => ({ id: l.id + 10, lotId: l.id, userId, allocatedQuantity: l.initialQuantity / 2, remainingQuantity: l.initialQuantity / 2, entryPrice: l.unitCost,
  startDate: l.openedDate, pauseDate: null, assignedAt: l.registeredAt, updatedAt: l.registeredAt }));
const quote = (date: string, price: number) => ({ symbol, price, currency: 'USDT' as const, priceDate: date, source: 'crypto_close_gate_1505', updatedAt: `${date}T15:05:03+08:00`, cutoffAt: `${date}T15:05:00+08:00` });
const usd = (date: string) => ({ snapshotDate: date, pair: 'USD/CNY' as const, usdCnyRate: 6.6549, asOf: `${date}T15:04:01+08:00`, lockedAt: `${date}T15:05:00+08:00`, source: 'sina_usdcny' });
function payload(date: string, price: number, previous?: ReturnType<typeof buildCryptoPortfolioDailyPayload>) {
  const dates = cryptoPortfolioStockAnchor(date)!;
  const usdFx = usd(dates.A);
  return buildCryptoPortfolioDailyPayload({ categoryId, snapshotDate: date, activationDate: '2026-11-21', now: new Date(`${date}T15:10:00+08:00`),
    lots, participations, sales: [], closures: [], observations: [], previous,
    quotes: [
      { symbol: '301228.SZ', price: 105, currency: 'CNY', priceDate: dates.A, source: 'unified_close_sina', updatedAt: `${dates.A}T15:05:02+08:00` },
      { symbol: 'AAOI', price: 110, currency: 'USD', priceDate: dates.US, source: 'unified_close_yahoo', updatedAt: `${dates.A}T06:00:00+08:00` },
      quote(date, price),
    ], usdFx,
    usdtFx: { snapshotDate: date, pair: 'USDT/CNY', usdtCnyRate: 6.6549, asOf: usdFx.asOf, lockedAt: `${date}T15:05:00+08:00`,
      carried: dates.A !== date, forexSnapshotDate: dates.A, usdCnyRate: usdFx.usdCnyRate, usdCnyAsOf: usdFx.asOf, usdCnySource: usdFx.source,
      usdtUsdRate: 1, usdtUsdAsOf: `${date}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE, conversionPolicy: USDT_USD_PARITY_POLICY,
      observedAt: `${date}T15:05:03+08:00`, source: `${USDT_USD_PARITY_SOURCE}_x_sina_usdcny${dates.A !== date ? `_carried_A_anchor_${dates.A}` : ''}` },
    captureHistoryEvidence: true });
}
function state(options: { anchorMissing?: boolean; invalidAnchor?: boolean; invalidStock?: boolean; stockOnly?: boolean; cryptoOnly?: boolean; paused?: boolean; missingPausedQuote?: boolean } = {}) {
  const frozen = payload(friday, 4.3, payload('2026-11-26', 4.1));
  if (options.invalidAnchor) frozen.fx.usd!.lockedAt = `${friday}T15:06:00+08:00`;
  if (options.invalidAnchor) frozen.fx.usdt = null;
  if (options.invalidStock) frozen.quotes = frozen.quotes.filter(q => q.symbol !== 'AAOI');
  if (options.cryptoOnly) frozen.fx.usd = null;
  if (options.paused && !options.missingPausedQuote) frozen.quotes.push(quote('2026-11-26', 4.4));
  const saved = new Map<string, string>(options.anchorMissing ? [] : [[friday, JSON.stringify(frozen)]]), staged = new Map<string, string>();
  const calls: Array<{ sql: string; params: any[]; transaction: boolean }> = [];
  let started = false;
  const tx: any = { beginTransaction: vi.fn(async () => { started = true; }), commit: vi.fn(async () => { staged.forEach((value, d) => saved.set(d, value)); staged.clear(); started = false; }),
    rollback: vi.fn(async () => { staged.clear(); started = false; }), release: vi.fn(), execute: vi.fn(async (sql: string, params: any[] = []) => {
      calls.push({ sql, params, transaction: started });
      if (sql.includes('GET_LOCK')) return [[{ acquired: 1 }]];
      if (sql.includes('RELEASE_LOCK')) return [[]];
      if (sql.startsWith('SELECT payload FROM ledger_crypto')) return [saved.has(params[2]) ? [{ payload: saved.get(params[2]) }] : []];
      // READ ONLY export reproduced ER_OUT_OF_SORTMEMORY for the formatted DATE alias.
      if (sql.includes('DATE_FORMAT(snapshot_date') && /ORDER BY\s+snapshot_date\s+DESC/i.test(sql))
        throw Object.assign(new Error('formatted_date_alias_filesort_forbidden'), { code: 'ER_OUT_OF_SORTMEMORY' });
      if (sql.includes('ORDER BY ledger_crypto_portfolio_daily_snapshots.snapshot_date DESC LIMIT 1')) {
        const date = [...saved.keys()].filter(d => d < params[3]).sort().at(-1);
        return [date ? [{ ledger_id: 37, category_id: categoryId, policy_version: CRYPTO_PORTFOLIO_POLICY_VERSION,
          snapshot_date: date, payload: saved.get(date) }] : []];
      }
      if (sql.includes('MIN(e.settlement_effective_date)')) return [[{ activation_date: '2026-11-21' }]];
      if (sql.includes('MIN(activation_date)')) return [[{ ledger_id: 37, category_id: categoryId, policy_version: CRYPTO_PORTFOLIO_POLICY_VERSION, activation_date: '2026-11-21', snapshot_date: friday }]];
      if (sql.includes('FROM ledger_stock_lot_downside_rules')) return [[]];
      if (sql.includes('FROM ledger_stock_participation_transfer_closures')) return [[]];
      if (sql.includes('FROM ledger_stock_lots l INNER JOIN ledger_stock_events e')) return [lots.filter(l => !options.cryptoOnly || l.symbol === symbol).map(l => ({ id: l.id, symbol: l.symbol, initial_quantity: l.initialQuantity, unit_cost: l.unitCost, opening_fee: l.openingFee,
        actual_traded_at: l.actualTradedAt.slice(0, 19).replace('T', ' '), registered_at: l.registeredAt.slice(0, 19).replace('T', ' '), effective_date: l.openedDate }))];
      if (sql.includes('FROM ledger_stock_lot_participations p INNER JOIN')) return [participations.filter(p => !options.cryptoOnly || p.lotId === 3).map(p => ({ id: p.id, lot_id: p.lotId, user_id: p.userId, allocated_quantity: p.allocatedQuantity, remaining_quantity: p.remainingQuantity,
        entry_price: p.entryPrice, start_date: p.startDate, pause_date: options.paused && p.lotId === 3 ? '2026-11-26' : null, assigned_at: p.assignedAt.slice(0, 19).replace('T', ' '), updated_at: p.updatedAt.slice(0, 19).replace('T', ' ') }))];
      if (sql.includes('FROM ledger_stock_event_lot_allocations') || sql.includes('FROM ledger_stock_participation_closures') || sql.includes('FROM ledger_stock_lot_observations') || sql.includes('FROM ledger_stock_unified_close_prices') || sql.includes('FROM ledger_stock_unified_close_fx')) return [[]];
      if (sql.startsWith('INSERT IGNORE INTO ledger_crypto')) { staged.set(params[2], params[5]); return [{ affectedRows: 1 }]; }
      throw new Error('unexpected test SQL: ' + sql);
    }) };
  const conn = { execute: vi.fn(async (sql: string) => {
    if (sql.startsWith('CREATE TABLE')) return [{ affectedRows: 0 }];
    if (sql.includes('SELECT DISTINCT category.id')) return [options.stockOnly ? [] : [{ id: categoryId }]];
    throw new Error('non-transaction evidence read: ' + sql);
  }) };
  m.conn = conn; m.tx = tx;
  return { saved, calls, tx };
}
let api: typeof import('./crypto-portfolio-settlement');
beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-29T17:00:00+08:00'));
  m.usd.mockReset().mockResolvedValue(null); m.stock.mockReset().mockResolvedValue({}); m.dirty.mockReset().mockResolvedValue(undefined);
  m.crypto.mockReset().mockImplementation(async (symbols: string[], d: string) => Object.fromEntries(symbols.map(s => [s, { ...quote(d, d === '2026-11-28' ? 4.5 : 4.7), symbol: s }])));
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network forbidden in publication tests'); }));
  api = await import('./crypto-portfolio-settlement');
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('weekend publication reuses immutable mixed-tag A/US and USD evidence', () => {
  it('Saturday and Sunday publish independent crypto prices without stock/FX network, preserving Friday bytes', async () => {
    const s = state(), fridayBefore = s.saved.get(friday);
    for (const date of ['2026-11-28', '2026-11-29']) {
      expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: date })).toMatchObject({ published: 1, skipped: 0 });
      const row = JSON.parse(s.saved.get(date)!);
      expect(row.members[String(userId)].dailyPnlReady).toBe(true);
      expect(row.total.sourceDates).toEqual({ A: friday, US: '2026-11-25', CRYPTO: date });
      expect(row.fx.usdt).toMatchObject({ carried: true, forexSnapshotDate: friday, usdCnyRate: 6.6549, asOf: '2026-11-27T07:04:01.000Z', lockedAt: `${date}T15:05:00+08:00` });
      expect(row.quotes.find((q: any) => q.symbol === symbol).priceDate).toBe(date);
      expect(row.quotes.find((q: any) => q.symbol === 'AAOI').priceDate).toBe('2026-11-25');
      expect(row.quotes.filter((q: any) => q.symbol === symbol)).toHaveLength(1);
    }
    expect(s.saved.get(friday)).toBe(fridayBefore);
    expect(m.stock).not.toHaveBeenCalled(); expect(m.usd).not.toHaveBeenCalled();
    expect(m.crypto.mock.calls.map(c => c[1])).toEqual(['2026-11-28', '2026-11-29']);
    expect(m.dirty).toHaveBeenCalledTimes(2);
    const saturday = JSON.parse(s.saved.get('2026-11-28')!), sunday = JSON.parse(s.saved.get('2026-11-29')!);
    expect(saturday.members[String(userId)].dailyPnl).toBeCloseTo(-0.2 * 5 * 6.6549, 8);
    expect(sunday.members[String(userId)].dailyPnl).toBeCloseTo(-0.2 * 5 * 6.6549, 8);
    expect(s.calls.filter(c => c.transaction && c.sql.startsWith('SELECT payload FROM') && c.params[2] === friday).every(c => JSON.stringify(c.params) === JSON.stringify([37, categoryId, friday, CRYPTO_PORTFOLIO_POLICY_VERSION]))).toBe(true);
    expect(s.calls.filter(c => !c.sql.startsWith('SELECT')).every(c => c.sql.startsWith('INSERT IGNORE INTO ledger_crypto'))).toBe(true);
  });
  it('crypto-only Friday policy USD leg can bridge the weekend without a saved fx.usd', async () => {
    const s = state({ cryptoOnly: true });
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ published: 1 });
    expect(JSON.parse(s.saved.get('2026-11-28')!).fx.usd).toBeNull();
    expect(m.usd).not.toHaveBeenCalled(); expect(m.stock).not.toHaveBeenCalled();
  });
  it('existing published day short-circuits all anchor/market reads and never changes saved amounts', async () => {
    const s = state(); await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' });
    const frozen = s.saved.get('2026-11-28'); s.calls.length = 0; m.crypto.mockClear();
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ alreadyPublished: 1, published: 0 });
    expect(s.saved.get('2026-11-28')).toBe(frozen); expect(m.crypto).not.toHaveBeenCalled();
    expect(s.calls.some(c => c.sql.includes('unified_close_fx') || c.params[2] === friday)).toBe(false);
  });
  it('old Friday crypto price cannot fill a missing Saturday 15:05 close', async () => {
    const s = state(); m.crypto.mockResolvedValue({});
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ published: 0, failures: [{ reason: 'missing_verified_close', missingSymbols: [symbol] }] });
    expect(s.saved.has('2026-11-28')).toBe(false); expect(s.tx.rollback).toHaveBeenCalled(); expect(m.dirty).not.toHaveBeenCalled();
  });
  it('invalid published FX still needs verified historical fallback; no fixed rate or current-price publication', async () => {
    const s = state({ invalidAnchor: true });
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ published: 0, failures: [{ reason: 'missing_historical_fx' }] });
    expect(s.saved.has('2026-11-28')).toBe(false); expect(m.usd).toHaveBeenCalledWith(friday); expect(m.dirty).not.toHaveBeenCalled();
  });
  it('missing archived US symbol uses only the exact A/overnight-US fallback and remains pending if absent', async () => {
    const s = state({ invalidStock: true });
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ published: 0, failures: [{ reason: 'missing_verified_close', missingSymbols: ['AAOI'] }] });
    expect(m.stock).toHaveBeenCalledWith(['AAOI'], friday); expect(s.saved.has('2026-11-28')).toBe(false);
  });
  it('an exact sealed pause-day crypto price is reused without requesting an expired minute again', async () => {
    const s = state({ paused: true });
    m.crypto.mockImplementation(async (symbols: string[], date: string) => date === '2026-11-28'
      ? Object.fromEntries(symbols.map(sym => [sym, { ...quote(date, 4.5), symbol: sym }])) : {});
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ published: 1 });
    const row = JSON.parse(s.saved.get('2026-11-28')!);
    expect(row.members[String(userId)].quoteAsOf.find((q: any) => q.symbol === symbol).priceDate).toBe('2026-11-26');
    expect(row.quotes.filter((q: any) => q.symbol === symbol).map((q: any) => q.priceDate).sort()).toEqual(['2026-11-26', '2026-11-28']);
    expect(m.crypto.mock.calls.map(c => c[1])).toEqual(['2026-11-28']);
  });
  it('a missing sealed pause quote still needs its exact old date, not Saturday current price', async () => {
    const s = state({ paused: true, missingPausedQuote: true });
    m.crypto.mockImplementation(async (symbols: string[], date: string) => date === '2026-11-28'
      ? Object.fromEntries(symbols.map(sym => [sym, { ...quote(date, 4.5), symbol: sym }])) : {});
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ published: 0, failures: [{ reason: 'missing_verified_close', missingSymbols: [symbol] }] });
    expect(m.crypto.mock.calls.map(c => c[1])).toEqual(['2026-11-26', '2026-11-28']);
    expect(s.saved.has('2026-11-28')).toBe(false); expect(m.dirty).not.toHaveBeenCalled();
  });
  it('a new A trading day cannot reuse Friday FX instead of its own real close', async () => {
    const s = state(), date = '2026-11-30';
    vi.setSystemTime(new Date(`${date}T17:00:00+08:00`));
    m.stock.mockResolvedValue({
      '301228.SZ': { symbol: '301228.SZ', price: 105, currency: 'CNY', priceDate: date, source: 'unified_close_sina', updatedAt: `${date}T15:05:02+08:00` },
      AAOI: { symbol: 'AAOI', price: 110, currency: 'USD', priceDate: friday, source: 'unified_close_yahoo', updatedAt: `${date}T06:00:00+08:00` },
    });
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: date })).toMatchObject({ published: 0, failures: [{ reason: 'missing_historical_fx' }] });
    expect(m.usd).toHaveBeenCalledWith(date); expect(s.saved.has(date)).toBe(false);
    expect(s.calls.some(c => c.sql.startsWith('SELECT payload FROM') && c.params[2] === friday)).toBe(false);
  });
  it.each(['2026-11-30', '2026-12-01'])('missing previous %s row reuses only exact older paused proof, not its FX or baseline', async date => {
    const s = state({ paused: true }), bytes = s.saved.get(friday);
    vi.setSystemTime(new Date('2026-12-02T11:00:00+08:00'));
    const dates = cryptoPortfolioStockAnchor(date)!;
    m.usd.mockResolvedValue(usd(date));
    m.stock.mockResolvedValue({
      '301228.SZ': { symbol: '301228.SZ', price: 105, currency: 'CNY', priceDate: date, source: 'unified_close_sina', updatedAt: `${date}T15:05:02+08:00` },
      AAOI: { symbol: 'AAOI', price: 110, currency: 'USD', priceDate: dates.US, source: 'unified_close_yahoo', updatedAt: `${date}T06:00:00+08:00` },
    });
    m.crypto.mockImplementation(async (symbols: string[], d: string) => d === date
      ? Object.fromEntries(symbols.map(sym => [sym, { ...quote(d, 4.5), symbol: sym }])) : {});
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: date })).toMatchObject({ published: 1, skipped: 0 });
    const row = JSON.parse(s.saved.get(date)!);
    expect(row.members[String(userId)]).toMatchObject({ ready: true, dailyPnl: null, dailyPnlReason: 'missing_reliable_previous_baseline' });
    expect(row.members[String(userId)].quoteAsOf.find((q: any) => q.symbol === symbol).priceDate).toBe('2026-11-26');
    expect(row.total.sourceDates).toEqual(dates);
    expect(row.fx.usdt.forexSnapshotDate).toBe(date);
    expect(m.usd).toHaveBeenCalledWith(date);
    expect(m.crypto.mock.calls.map(c => c[1])).toEqual([date]);
    expect(s.saved.get(friday)).toBe(bytes);
    const select = s.calls.find(c => c.sql.includes('ORDER BY ledger_crypto_portfolio_daily_snapshots.snapshot_date DESC LIMIT 1'))!;
    expect(select.transaction).toBe(true);
    expect(select.params).toEqual([37, categoryId, CRYPTO_PORTFOLIO_POLICY_VERSION, date === '2026-12-01' ? '2026-11-30' : '2026-11-29']);
    expect(s.calls.filter(c => !c.sql.startsWith('SELECT')).every(c => c.sql.startsWith('INSERT IGNORE INTO ledger_crypto') && c.params[2] === date)).toBe(true);
  });
  it('older paused proof cannot supply the missing new A-day FX, and failure leaves all bytes unchanged', async () => {
    const s = state({ paused: true }), bytes = s.saved.get(friday), date = '2026-12-01';
    vi.setSystemTime(new Date('2026-12-02T11:00:00+08:00'));
    const dates = cryptoPortfolioStockAnchor(date)!;
    m.stock.mockResolvedValue({
      '301228.SZ': { symbol: '301228.SZ', price: 105, currency: 'CNY', priceDate: date, source: 'unified_close_sina', updatedAt: `${date}T15:05:02+08:00` },
      AAOI: { symbol: 'AAOI', price: 110, currency: 'USD', priceDate: dates.US, source: 'unified_close_yahoo', updatedAt: `${date}T06:00:00+08:00` },
    });
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: date })).toMatchObject({ published: 0, failures: [{ reason: 'missing_historical_fx' }] });
    expect(m.usd).toHaveBeenCalledWith(date);
    expect(m.crypto.mock.calls.map(c => c[1])).toEqual([date]);
    expect(s.saved.size).toBe(1); expect(s.saved.get(friday)).toBe(bytes); expect(m.dirty).not.toHaveBeenCalled();
  });
  it.each(['foreign-category', 'old-policy', 'malformed-payload', 'duplicate-rows'])('earlier fallback rejects %s and still demands the exact missing pause close', async fault => {
    const s = state({ paused: true }), bytes = s.saved.get(friday), date = '2026-12-01';
    const original = s.tx.execute;
    s.tx.execute = vi.fn(async (sql: string, params: any[]) => {
      if (sql.includes('ORDER BY ledger_crypto_portfolio_daily_snapshots.snapshot_date DESC LIMIT 1')) {
        const row: any = { ledger_id: 37, category_id: categoryId, policy_version: CRYPTO_PORTFOLIO_POLICY_VERSION,
          snapshot_date: friday, payload: bytes };
        if (fault === 'foreign-category') row.category_id = categoryId + 1;
        if (fault === 'old-policy') row.policy_version = 'old';
        if (fault === 'malformed-payload') row.payload = 'bad JSON';
        return [fault === 'duplicate-rows' ? [row, row] : [row]];
      }
      return original(sql, params);
    });
    vi.setSystemTime(new Date('2026-12-02T11:00:00+08:00'));
    const dates = cryptoPortfolioStockAnchor(date)!;
    m.usd.mockResolvedValue(usd(date));
    m.stock.mockResolvedValue({
      '301228.SZ': { symbol: '301228.SZ', price: 105, currency: 'CNY', priceDate: date, source: 'unified_close_sina', updatedAt: `${date}T15:05:02+08:00` },
      AAOI: { symbol: 'AAOI', price: 110, currency: 'USD', priceDate: dates.US, source: 'unified_close_yahoo', updatedAt: `${date}T06:00:00+08:00` },
    });
    m.crypto.mockImplementation(async (symbols: string[], d: string) => d === date
      ? Object.fromEntries(symbols.map(sym => [sym, { ...quote(d, 4.5), symbol: sym }])) : {});
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: date })).toMatchObject({ published: 0,
      failures: [{ reason: 'missing_verified_close', missingSymbols: [symbol] }] });
    expect(m.crypto.mock.calls.map(c => c[1])).toEqual(['2026-11-26', date]);
    expect(s.saved.size).toBe(1); expect(s.saved.get(friday)).toBe(bytes); expect(m.dirty).not.toHaveBeenCalled();
  });
  it('before cutoff makes no publication or anchor query', async () => {
    const s = state(); vi.setSystemTime(new Date('2026-11-28T15:04:59+08:00'));
    expect(await api.publishCryptoPortfolioSnapshots({ categoryId, snapshotDate: '2026-11-28' })).toMatchObject({ categories: 0, published: 0 });
    expect(s.calls).toHaveLength(0); expect(m.crypto).not.toHaveBeenCalled();
  });
  it('stock-only categories are not switched to a crypto natural-day policy', async () => {
    const s = state({ stockOnly: true });
    expect(await api.publishCryptoPortfolioSnapshots({ snapshotDate: '2026-11-28' })).toMatchObject({ categories: 0, published: 0 });
    expect(s.calls).toHaveLength(0); expect(m.crypto).not.toHaveBeenCalled();
  });
});

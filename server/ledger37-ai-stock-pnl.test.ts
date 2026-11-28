import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow, Ledger37AiProjectStockRow } from '../shared/ledger37-ai-project-ownership';
import { attachLedger37AiOwnershipPnl, type Ledger37OwnershipQuote } from './ledger37-ai-ownership-pnl';

const NOW = new Date('2026-11-28T05:00:00.000Z');
function lot(extra: Partial<Ledger37AiProjectStockRow> = {}): Ledger37AiProjectStockRow {
  return { lotId: 11, categoryId: 90250, projectName: 'R1', symbol: '600519.SH', stockName: '股票',
    displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股', openedDate: '2026-11-20', note: null,
    initialQuantity: '100', buyPrice: '10', remainingQuantity: '100', initialMarketValue: '1000',
    status: 'active', notice: null, ...extra };
}
function personal(extra: Partial<Ledger37AiProjectOwnershipRow> = {}): Ledger37AiProjectOwnershipRow {
  return { ...lot(), participationId: 501, userId: 201, startDate: '2026-11-20', pauseDate: null,
    closedDate: null, closedQuantity: '0', lotInitialQuantity: '100', lotOpenedDate: '2026-11-20',
    initialQuantity: '10', buyPrice: '23', remainingQuantity: '10', initialMarketValue: '230', ...extra };
}
function input(stockRows: Ledger37AiProjectStockRow[] = [lot()], rows: Ledger37AiProjectOwnershipRow[] = []): Ledger37AiProjectOwnershipResult {
  return { ledgerId: 37, checkedAt: NOW.toISOString(), members: [], rows, stockRows };
}
function closed(extra: Partial<Ledger37AiProjectStockRow> = {}) { return lot({ status: 'closed', remainingQuantity: '0', ...extra }); }
function foreign(extra: Partial<Ledger37AiProjectStockRow> = {}) {
  return closed({ symbol: 'AAPL', displaySymbol: 'AAPL', currency: 'USD', ...extra });
}
function cryptoLot(extra: Partial<Ledger37AiProjectStockRow> = {}) {
  return lot({ symbol: 'CRYPTO:BTC-USDT', displaySymbol: 'BTC/USDT', currency: 'USDT', quantityUnit: '币', ...extra });
}
function allocation(extra: any = {}) {
  return { allocationId: 701, allocatedLotId: 11, sellEventId: 901, lotId: 11, lotLedgerId: 37,
    lotCategoryId: 90250, lotSymbol: '600519.SH', initialQuantity: '100.00000000', entryPrice: '10.00000000',
    openedDate: '2026-11-20', openedEventId: 111, categoryLedgerId: 37, parentId: null,
    accountingMode: 'stock_portfolio', openingEventId: 111, openingLedgerId: 37, openingCategoryId: 90250,
    openingSymbol: '600519.SH', openingStatus: 'active', openingType: 'buy', openingQuantity: '100', openingPrice: '10',
    saleEventId: 901, saleLedgerId: 37, saleCategoryId: 90250, saleSymbol: '600519.SH', saleStatus: 'active',
    saleType: 'reduce', quantity: '100.00000000', salePrice: '19.00000000', closedDate: '2026-11-25',
    saleAsOf: '2026-11-25 12:00:00.000000', lockEventId: null, ...extra };
}
function lock(extra: any = {}) {
  return { lockEventId: 901, lockLedgerId: 37, lockCategoryId: 90250, lockCurrency: 'USD', cnyRate: '7.1',
    quoteAsOf: '2026-11-25 11:59:00.000000', lockedAt: '2026-11-25 12:00:00.000000',
    lockSource: 'frozen_fixture', lockKind: 'sale', ...extra };
}
function foreignAllocation(extra: any = {}) {
  return allocation({ lotSymbol: 'AAPL', openingSymbol: 'AAPL', saleSymbol: 'AAPL', ...lock(), ...extra });
}
function quote(extra: any = {}) {
  return { ledgerId: 37, categoryId: 90250, symbol: '600519.SH', price: '19', priceDate: '2026-11-28',
    asOf: '2026-11-28 12:59:00.000000', source: 'intraday', ...extra };
}
function live(extra: Partial<Ledger37OwnershipQuote> = {}): Ledger37OwnershipQuote {
  return { symbol: 'CRYPTO:BTC-USDT', price: '19', priceDate: '2026-11-28', asOf: '2026-11-28T04:59:30.000Z', source: 'Gate.io', ...extra };
}
function closure(extra: any = {}) {
  return { closureId: 801, participationId: 501, sellEventId: 901, quantity: '10', salePrice: '19', entryPrice: '23',
    ledgerId: 37, categoryId: 90250, lotId: 11, userId: 201, scopedLotId: 11, lotLedgerId: 37,
    lotCategoryId: 90250, lotSymbol: '600519.SH', categoryLedgerId: 37, parentId: null,
    accountingMode: 'stock_portfolio', openingEventId: 111, openingStatus: 'active', saleEventId: 901,
    saleLedgerId: 37, saleCategoryId: 90250, saleSymbol: '600519.SH', saleStatus: 'active', saleType: 'sell',
    closedDate: '2026-11-25', saleAsOf: '2026-11-25 12:00:00.000000', lockEventId: null, ...extra };
}
function harness(value = input()) {
  const state = { quotes: [quote()] as any[], allocations: [] as any[], closures: [] as any[], hasLocks: true, fail: '' };
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const connection = { execute: vi.fn(async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values });
    expect(sql.trim()).toMatch(/^SELECT\b/i);
    expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|REPLACE|COMMIT|ROLLBACK|BEGIN)\b/i);
    if (sql.includes('FROM information_schema.tables')) {
      if (state.fail === 'table') throw new Error('SECRET_DATABASE_PASSWORD');
      return [state.hasLocks ? [{ TABLE_NAME: 'ledger_stock_sale_fx_locks' }] : []];
    }
    if (sql.includes('FROM ledger_stock_price_snapshots')) {
      if (state.fail === 'quotes') throw new Error('SECRET_QUOTE_SQL');
      return [state.quotes];
    }
    if (sql.includes('FROM ledger_stock_participation_closures')) {
      if (state.fail === 'personal') throw new Error('SECRET_PERSONAL_SQL');
      return [state.closures.map(c => state.hasLocks ? c : { ...c, lockEventId: null })];
    }
    if (sql.includes('LEFT JOIN ledger_stock_event_lot_allocations a')) {
      if (state.fail === 'stocks') throw new Error('SECRET_STOCK_SQL');
      return [state.allocations.map(c => state.hasLocks ? c : { ...c, lockEventId: null })];
    }
    throw new Error('Unexpected offline query');
  }) };
  const read = (getCryptoQuotes?: (symbols: readonly string[]) => Promise<Record<string, Ledger37OwnershipQuote>>, fixedNow = true) =>
    attachLedger37AiOwnershipPnl(value, { connection, ...(fixedNow ? { now: NOW } : {}), getCryptoQuotes });
  return { input: value, state, calls, connection, read };
}
beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Network forbidden'); })));
afterEach(() => { expect(globalThis.fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

 describe('full-stock input is independent from personal rows', () => {
  it('full lot quantity and lot entry, not personal quantity/entry or reversed personal sum', async () => {
    const h = harness(input([lot()], [personal(), personal({ participationId: 502, userId: 202, buyPrice: '5', remainingQuantity: '3' })]));
    const value = await h.read();
    expect(value.stockRows![0]).toMatchObject({ initialQuantity: '100', buyPrice: '10', remainingQuantity: '100', floatingPnl: '900', realizedPnl: null });
    expect(value.rows.map(r => r.floatingPnl)).toEqual(['40', '-42']);
    expect(h.calls).toHaveLength(3);
    const q = h.calls[0]; expect(q.values.filter(v => v === 90250)).toHaveLength(3);
    expect(q.values.filter(v => v === '600519.SH')).toHaveLength(3);
  });
  it('no members or participations still retains and enriches all stocks', async () => {
    const h = harness(input([lot(), lot({ lotId: 12, symbol: 'AAPL', currency: 'USD' })]));
    h.state.quotes.push(quote({ symbol: 'AAPL', price: '12' }));
    const value = await h.read(); expect(value.members).toEqual([]); expect(value.rows).toEqual([]);
    expect(value.stockRows!.map(r => r.floatingPnl)).toEqual(['900', '200']); expect(h.calls).toHaveLength(1);
  });
  it('copies all frozen lots, including pending and unowned, without mutating input or retaining stale PnL', async () => {
    const h = harness(input([lot(), lot({ lotId: 12, status: 'pending', remainingQuantity: null, buyPrice: null, floatingPnl: '123' }), closed({ lotId: 13 })]));
    const before = JSON.stringify(h.input);
    h.input.stockRows!.forEach(Object.freeze); Object.freeze(h.input.stockRows); Object.freeze(h.input);
    const value = await h.read(); expect(JSON.stringify(h.input)).toBe(before);
    expect(value.stockRows).not.toBe(h.input.stockRows); expect(value.stockRows).toHaveLength(3);
    value.stockRows!.forEach((r, i) => expect(r).not.toBe(h.input.stockRows![i]));
    expect(value.stockRows![1]).toMatchObject({ status: 'pending', buyPrice: null, floatingPnl: null, realizedPnl: null });
    expect(value.stockRows![2]).toMatchObject({ status: 'closed', remainingQuantity: '0', realizedPnl: null });
  });
  it('legacy result without stockRows never invents stock rows or changes three-SELECT boundary', async () => {
    const value = input([], [personal()]); delete value.stockRows;
    const h = harness(value); expect(await h.read()).not.toHaveProperty('stockRows'); expect(h.calls).toHaveLength(3);
  });
  it('active partial lot uses full remaining quantity, never requests realized allocation or closed amount', async () => {
    const h = harness(input([lot({ remainingQuantity: '60' })])); h.state.allocations = [allocation({ quantity: '40' })];
    expect((await h.read()).stockRows![0]).toMatchObject({ floatingPnl: '540', realizedPnl: null, realizedPnlCny: null, closedMarketValueCny: null });
    expect(h.calls).toHaveLength(1);
  });
  it('at most four fixed SELECTs for many lots and participations with one shared lock check', async () => {
    const h = harness(input(Array.from({ length: 100 }, (_, i) => closed({ lotId: i + 1 })),
      Array.from({ length: 100 }, (_, i) => personal({ participationId: i + 1, userId: i + 1 }))));
    await h.read(); expect(h.calls).toHaveLength(4);
    expect(h.calls.filter(c => c.sql.includes('information_schema'))).toHaveLength(1);
    const sql = h.calls.find(c => c.sql.includes('LEFT JOIN ledger_stock_event_lot_allocations'))!;
    expect(sql.values).toHaveLength(100);
    expect(sql.sql).toContain('CAST(a.quantity AS CHAR) AS quantity');
    expect(sql.sql).toContain('CAST(sale.execution_price AS CHAR) AS salePrice');
    expect(sql.sql).toContain('CAST(l.unit_cost AS CHAR) AS entryPrice');
    expect(sql.sql).not.toMatch(/participation|user_id|profit_allocations|rules|current.*fx|closure/);
  });
  it('closed-stock allocation and personal-closure prices and quantities remain independent', async () => {
    const h = harness(input([closed()], [personal({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25' })]));
    h.state.allocations = [allocation()]; h.state.closures = [closure({ salePrice: '18' })];
    const value = await h.read();
    expect(value.stockRows![0]).toMatchObject({ realizedPnl: '900', realizedPnlCny: '900', closedMarketValueCny: '1900' });
    expect(value.rows[0]).toMatchObject({ realizedPnl: '50', closedMarketValueCny: '180' });
  });
  it.each(['stocks', 'personal'])('optional %s read failure cannot override the other evidence chain', async fail => {
    const h = harness(input([closed()], [personal({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25' })]));
    h.state.allocations = [allocation()]; h.state.closures = [closure()]; h.state.fail = fail;
    const value = await h.read(); expect(JSON.stringify(value)).not.toMatch(/SECRET|PASSWORD|SQL/);
    expect(value.stockRows![0].realizedPnl).toBe(fail === 'stocks' ? null : '900');
    expect(value.rows[0].realizedPnl).toBe(fail === 'personal' ? null : '40');
  });
  it('malformed stock allocation never wipes already verified personal realization', async () => {
    const h = harness(input([closed()], [personal({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25' })]));
    h.state.allocations = [allocation({ saleLedgerId: 38 })]; h.state.closures = [closure()];
    const value = await h.read(); expect(value.rows[0].realizedPnl).toBe('40'); expect(value.stockRows![0].realizedPnl).toBeNull();
  });
});

describe('closed full-lot sales use exact native direction and immutable per-sale FX', () => {
  it('partial sells together conserve the closed lot; apply distinct sale FX before summing', async () => {
    const h = harness(input([foreign()])); h.state.allocations = [foreignAllocation({ quantity: '40' }),
      foreignAllocation({ allocationId: 702, sellEventId: 902, saleEventId: 902, quantity: '60', salePrice: '8',
        ...lock({ lockEventId: 902, cnyRate: '7.2', lockedAt: '2026-11-25 12:01:00', quoteAsOf: '2026-11-25 12:01:00' }),
        saleAsOf: '2026-11-25 12:01:00' })];
    expect((await h.read()).stockRows![0]).toMatchObject({ floatingPnl: null, marketPrice: null, realizedPnl: '240',
      realizedPnlCny: '1692', closedMarketValueCny: '8852', fxLockedAt: '2026-11-25T04:01:00.000Z',
      pnlAsOf: '2026-11-25T04:01:00.000Z', pnlSource: 'stock_event_lot_allocations' });
    expect(h.calls).toHaveLength(2);
  });
  it('CNY is intrinsically one without optional locks; no current FX table is queried', async () => {
    const h = harness(input([closed()])); h.state.hasLocks = false; h.state.allocations = [allocation()];
    expect((await h.read()).stockRows![0]).toMatchObject({ realizedPnl: '900', realizedPnlCny: '900', closedMarketValueCny: '1900', fxLockedAt: null });
    expect(h.calls[1].sql).not.toContain('JOIN ledger_stock_sale_fx_locks');
  });
  it('missing foreign lock table preserves native realized but CNY and amount stay unknown', async () => {
    const h = harness(input([foreign()])); h.state.hasLocks = false; h.state.allocations = [foreignAllocation()];
    expect((await h.read()).stockRows![0]).toMatchObject({ realizedPnl: '900', realizedPnlCny: null, closedMarketValueCny: null, fxLockedAt: null });
  });
  it.each([
    { lockEventId: null }, { lockEventId: 902 }, { lockLedgerId: 38 }, { lockCategoryId: 90251 }, { lockCurrency: 'USDT' },
    { cnyRate: null }, { cnyRate: 7.1 }, { cnyRate: '0' }, { cnyRate: '100' }, { cnyRate: '1e1' },
    { quoteAsOf: '2026-11-25 12:00:05.001000' }, { quoteAsOf: '2026-02-30 12:00:00' },
    { quoteAsOf: '2026-11-29 12:00:00' }, { lockedAt: '2026-11-29 12:00:00' }, { lockedAt: null },
    { lockSource: '' }, { lockSource: '   ' }, { lockSource: 'x'.repeat(81) }, { lockKind: 'revalued' },
  ])('strict invalid sale lock never substitutes current FX: %j', async patch => {
    const h = harness(input([foreign()])); h.state.allocations = [foreignAllocation(patch)];
    expect((await h.read()).stockRows![0]).toMatchObject({ realizedPnl: '900', realizedPnlCny: null, closedMarketValueCny: null, fxLockedAt: null });
  });
  it('one missing lock invalidates entire foreign CNY even if native PnL nets to zero', async () => {
    const h = harness(input([foreign()])); h.state.allocations = [foreignAllocation({ quantity: '50', salePrice: '12' }),
      foreignAllocation({ allocationId: 702, sellEventId: 902, saleEventId: 902, quantity: '50', salePrice: '8', lockEventId: null })];
    expect((await h.read()).stockRows![0]).toMatchObject({ realizedPnl: '0', realizedPnlCny: null, closedMarketValueCny: null, fxLockedAt: null });
  });
  it('existing_baseline lock remains valid, without relabeling as current FX', async () => {
    const h = harness(input([foreign()])); h.state.allocations = [foreignAllocation({ lockKind: 'existing_baseline' })];
    expect((await h.read()).stockRows![0].realizedPnlCny).toBe('6390');
  });
  it('USDT needs its own sale lock, not a USD lock', async () => {
    const h = harness(input([cryptoLot({ status: 'closed', remainingQuantity: '0' })]));
    h.state.allocations = [allocation({ lotSymbol: 'CRYPTO:BTC-USDT', openingSymbol: 'CRYPTO:BTC-USDT', saleSymbol: 'CRYPTO:BTC-USDT', ...lock() })];
    expect((await h.read()).stockRows![0].realizedPnlCny).toBeNull();
    h.state.allocations[0].lockCurrency = 'USDT'; expect((await h.read()).stockRows![0].realizedPnlCny).toBe('6390');
  });
  it('large quantity above 2^53 and sale prices beyond 24 fractional places stay exact', async () => {
    const quantity = '9007199254740993.99999999';
    const h = harness(input([closed({ initialQuantity: quantity, buyPrice: '0.00000001' })]));
    h.state.allocations = [allocation({ quantity, initialQuantity: quantity, openingQuantity: quantity,
      entryPrice: '0.00000001', openingPrice: '0.00000001', salePrice: '0.0000000000000000000000001' })];
    const value = (await h.read()).stockRows![0];
    expect(value.realizedPnl).toBe('-90071992.547409939099279974525900600000001');
    expect(value.closedMarketValueCny).toBe('0.000000000900719925474099399999999');
  });
});

describe('allocation scope and lot conservation fail closed without fabricated zero', () => {
  it.each([
    { allocatedLotId: 12 }, { lotId: 12 }, { lotLedgerId: 38 }, { lotCategoryId: 90251 }, { categoryLedgerId: 38 },
    { parentId: 1 }, { accountingMode: 'cash' }, { lotSymbol: '600519' }, { initialQuantity: '99' }, { entryPrice: '23' },
    { openedDate: '2026-11-19' }, { openedEventId: 112 }, { openingEventId: null }, { openingLedgerId: 38 },
    { openingCategoryId: 90251 }, { openingSymbol: '600519.sh' }, { openingStatus: 'voided' }, { openingType: 'sell' },
    { openingQuantity: '99' }, { openingPrice: '23' }, { saleEventId: 902 }, { saleEventId: null }, { saleLedgerId: 38 },
    { saleCategoryId: 90251 }, { saleSymbol: '600519' }, { saleType: 'buy' }, { saleStatus: 'unknown' },
    { quantity: '0' }, { quantity: null }, { quantity: 100 }, { quantity: '99.99999999' }, { quantity: '100.00000001' },
    { salePrice: '0' }, { salePrice: null }, { salePrice: 19 }, { salePrice: '-1' }, { closedDate: null },
    { closedDate: '2026-02-30' }, { closedDate: '2026-11-29' }, { closedDate: '2026-11-19', saleAsOf: '2026-11-19 12:00:00' },
    { saleAsOf: null }, { saleAsOf: '2026-11-29 12:00:00' }, { saleAsOf: '2026-11-24 12:00:00' },
  ])('bad stock allocation or sale is unknown: %j', async patch => {
    const h = harness(input([closed()])); h.state.allocations = [allocation(patch)];
    expect((await h.read()).stockRows![0]).toMatchObject({ realizedPnl: null, realizedPnlCny: null, closedMarketValueCny: null });
  });
  it.each(['duplicate allocation ID', 'duplicate lot/sale'])('%s cannot double count or manufacture conservation', async kind => {
    const h = harness(input([closed()])); h.state.allocations = [allocation({ quantity: '50' }),
      allocation(kind === 'duplicate allocation ID' ? { sellEventId: 902, saleEventId: 902, quantity: '50' } : { allocationId: 702, quantity: '50' })];
    expect((await h.read()).stockRows![0].realizedPnl).toBeNull();
  });
  it.each(['voided', 'closed'])('inactive %s sale is excluded and cannot close a lot', async saleStatus => {
    const h = harness(input([closed()])); h.state.allocations = [allocation({ saleStatus })];
    expect((await h.read()).stockRows![0].realizedPnl).toBeNull();
  });
  it('inactive sale plus genuine active full sale does not affect native/CNY amounts', async () => {
    const h = harness(input([closed()])); h.state.allocations = [allocation(),
      allocation({ allocationId: 702, sellEventId: 902, saleEventId: 902, quantity: '9999', salePrice: null, saleStatus: 'voided' })];
    expect((await h.read()).stockRows![0].realizedPnl).toBe('900');
  });
  it('empty closure evidence or null allocation placeholder never invents closed zero', async () => {
    const h = harness(input([closed()])); expect((await h.read()).stockRows![0].realizedPnl).toBeNull();
    h.state.allocations = [allocation({ allocationId: null, allocatedLotId: null, sellEventId: null, saleEventId: null })];
    expect((await h.read()).stockRows![0].realizedPnl).toBeNull();
  });
  it('same symbol in different categories and lots remains separate', async () => {
    const h = harness(input([closed(), closed({ lotId: 12, categoryId: 90251, buyPrice: '20' })]));
    h.state.allocations = [allocation(), allocation({ allocationId: 702, allocatedLotId: 12, lotId: 12, lotCategoryId: 90251,
      openingCategoryId: 90251, saleCategoryId: 90251, openedEventId: 112, openingEventId: 112, entryPrice: '20', openingPrice: '20' })];
    expect((await h.read()).stockRows!.map(r => r.realizedPnl)).toEqual(['900', '-100']);
  });
  it.each([{ buyPrice: null }, { initialQuantity: null }, { remainingQuantity: null }, { symbol: '600519' }, { currency: 'USD' },
    { initialQuantity: '99', remainingQuantity: '100' }, { status: 'pending' }])('unknown stock input never creates zero or requests quote: %j', async patch => {
    const h = harness(input([lot(patch as any)])); const value = await h.read();
    expect(value.stockRows![0]).toMatchObject({ floatingPnl: null, realizedPnl: null }); expect(h.calls).toHaveLength(0);
  });
});

describe('deduplicated stock/personal quotes and live crypto boundaries', () => {
  it('one crypto batch includes all full-stock active symbols, excludes closed and pending, deduplicates personal symbols', async () => {
    const h = harness(input([cryptoLot(), cryptoLot({ lotId: 12, symbol: 'CRYPTO:ETH-USDT' }),
      cryptoLot({ lotId: 13, symbol: 'CRYPTO:SOL-USDT', status: 'closed', remainingQuantity: '0' }),
      cryptoLot({ lotId: 14, symbol: 'CRYPTO:XRP-USDT', status: 'pending' })],
      [personal({ symbol: 'CRYPTO:BTC-USDT', currency: 'USDT' })]));
    const get = vi.fn(async () => ({ 'CRYPTO:BTC-USDT': live(), 'CRYPTO:ETH-USDT': live({ symbol: 'CRYPTO:ETH-USDT', price: '12', source: 'HTX' }) }));
    const value = await h.read(get); expect(get).toHaveBeenCalledTimes(1); expect(get).toHaveBeenCalledWith(['CRYPTO:BTC-USDT', 'CRYPTO:ETH-USDT']);
    expect(value.stockRows!.map(r => r.floatingPnl)).toEqual(['900', '200', null, null]);
    expect(value.rows[0].floatingPnl).toBe('40'); expect(h.calls.every(c => !c.sql.includes('price_snapshots'))).toBe(true);
  });
  it('post-API clock freshness applies even if no personal members exist', async () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW); const h = harness(input([cryptoLot()]));
    const value = await h.read(async () => { vi.setSystemTime(new Date('2026-11-28T05:02:12Z'));
      return { 'CRYPTO:BTC-USDT': live({ asOf: '2026-11-28T05:02:12Z' }) }; }, false);
    expect(value.stockRows![0]).toMatchObject({ marketPrice: '19', floatingPnl: '900', pnlAsOf: '2026-11-28T05:02:12.000Z' });
  });
  it.each(['2026-11-28T04:58:00.000Z', '2026-11-28T05:00:05.000Z'])('full-stock crypto exact 120-second/5-second boundary accepted: %s', async asOf => {
    const h = harness(input([cryptoLot()])); expect((await h.read(async () => ({ 'CRYPTO:BTC-USDT': live({ asOf }) }))).stockRows![0].marketPrice).toBe('19');
  });
  it.each([{ asOf: '2026-11-28T04:57:59.999Z' }, { asOf: '2026-11-28T05:00:05.001Z' },
    { asOf: '2026-11-28T04:59:30' }, { source: 'close' }, { price: null }, { price: 19 }, { price: '1e-8' }])('bad live quote cannot fall back to stale stock quote: %j', async patch => {
    const h = harness(input([cryptoLot()])); expect((await h.read(async () => ({ 'CRYPTO:BTC-USDT': live(patch as any) }))).stockRows![0].floatingPnl).toBeNull();
    expect(h.calls).toHaveLength(0);
  });
  it('variable-scale live price beyond 24 fractional digits and >2^53 quantity never rounds', async () => {
    const quantity = '9007199254740993.99999999';
    const h = harness(input([cryptoLot({ initialQuantity: quantity, remainingQuantity: quantity, buyPrice: '0.00000001' })]));
    const value = (await h.read(async () => ({ 'CRYPTO:BTC-USDT': live({ price: '0.0000000000000000000000001' }) }))).stockRows![0];
    expect(value.marketPrice).toBe('0.0000000000000000000000001');
    expect(value.floatingPnl).toBe('-90071992.547409939099279974525900600000001');
  });
  it('same full symbol in two categories cannot borrow cross-category market quote', async () => {
    const h = harness(input([lot(), lot({ lotId: 12, categoryId: 90251 })]));
    expect((await h.read()).stockRows!.map(r => r.marketPrice)).toEqual(['19', null]); expect(h.calls).toHaveLength(1);
  });
  it('missing quote or provider retains full lots with unknown fields', async () => {
    const h = harness(); h.state.quotes = []; expect((await h.read()).stockRows![0].floatingPnl).toBeNull();
    const c = harness(input([cryptoLot()])); expect((await c.read()).stockRows![0].floatingPnl).toBeNull();
  });
  it('module imports no business/db/reader modules, performs no write/network/scan/timer', () => {
    const source = readFileSync(new URL('./ledger37-ai-ownership-pnl.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from ['"]\.\/(?:db|routers|ledger-stock-portfolio|ledger37-ai-project-ownership|_core\/index)['"]/);
    expect(source).not.toMatch(/fetch\s*\(|getDbConnection|ensure\w*\s*\(|setInterval|setTimeout|\b\d+n\b/);
  });
});

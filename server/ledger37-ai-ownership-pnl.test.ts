import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow } from '../shared/ledger37-ai-project-ownership';
import { attachLedger37AiOwnershipPnl, type Ledger37OwnershipQuote } from './ledger37-ai-ownership-pnl';

const NOW = new Date('2026-11-28T05:00:00.000Z');
function row(extra: Partial<Ledger37AiProjectOwnershipRow> = {}): Ledger37AiProjectOwnershipRow {
  return { participationId: 501, userId: 201, lotId: 11, categoryId: 90250, projectName: 'R1',
    symbol: '600519.SH', stockName: '股票', displaySymbol: '600519.SH', currency: 'CNY', quantityUnit: '股',
    openedDate: '2026-11-20', note: null, initialQuantity: '10', buyPrice: '23', remainingQuantity: '10',
    initialMarketValue: '230', status: 'active', notice: null, startDate: '2026-11-20', pauseDate: null,
    closedDate: null, closedQuantity: '0', lotInitialQuantity: '100', lotOpenedDate: '2026-11-20', ...extra };
}
function result(rows = [row()]): Ledger37AiProjectOwnershipResult {
  return { ledgerId: 37, checkedAt: NOW.toISOString(), members: [{ userId: 201, username: 'user201', displayName: '个人', avatar: null }], rows };
}
function stock(extra: any = {}) {
  return { ledgerId: 37, categoryId: 90250, symbol: '600519.SH', price: '19', priceDate: '2026-11-28',
    asOf: '2026-11-28 12:59:00.000000', source: 'intraday', ...extra };
}
function crypto(extra: Partial<Ledger37OwnershipQuote> = {}): Ledger37OwnershipQuote {
  return { symbol: 'CRYPTO:BTC-USDT', price: '19', priceDate: '2026-11-28',
    asOf: '2026-11-28T04:59:30.000Z', source: 'Gate.io', ...extra };
}
function closure(extra: any = {}) {
  return { closureId: 701, participationId: 501, sellEventId: 901, ledgerId: 37, categoryId: 90250,
    lotId: 11, userId: 201, scopedLotId: 11, lotLedgerId: 37, lotCategoryId: 90250,
    categoryLedgerId: 37, parentId: null, accountingMode: 'stock_portfolio', lotSymbol: '600519.SH',
    entryPrice: '23.00000000', openingEventId: 111, openingStatus: 'active', saleEventId: 901,
    saleLedgerId: 37, saleCategoryId: 90250, saleSymbol: '600519.SH', saleStatus: 'active', saleType: 'reduce',
    quantity: '4.00000000', salePrice: '19.00000000', closedDate: '2026-11-25',
    saleAsOf: '2026-11-25 12:00:00.000000', lockEventId: null, ...extra };
}
function lock(extra: any = {}) {
  return { lockEventId: 901, lockLedgerId: 37, lockCategoryId: 90250, lockCurrency: 'USD', cnyRate: '7.1',
    quoteAsOf: '2026-11-25 11:59:00.000000', lockedAt: '2026-11-25 12:00:00.000000',
    lockSource: 'fixed_quote', lockKind: 'sale', ...extra };
}
function foreignRow(extra: Partial<Ledger37AiProjectOwnershipRow> = {}) {
  return row({ symbol: 'AAPL', displaySymbol: 'AAPL', currency: 'USD', status: 'closed', remainingQuantity: '0',
    closedQuantity: '10', closedDate: '2026-11-25', ...extra });
}
function cryptoRow(extra: Partial<Ledger37AiProjectOwnershipRow> = {}) {
  return row({ symbol: 'CRYPTO:BTC-USDT', displaySymbol: 'BTC/USDT', currency: 'USDT', quantityUnit: '币', ...extra });
}
function harness(input = result()) {
  const state = { quotes: [stock()] as any[], closures: [] as any[], hasTable: true, fail: '' };
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const connection = { execute: vi.fn(async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values });
    expect(sql.trim()).toMatch(/^SELECT\b/i);
    expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|REPLACE|COMMIT|ROLLBACK|BEGIN)\b/i);
    if (sql.includes('FROM information_schema.tables')) {
      if (state.fail === 'table') throw new Error('SECRET_SQL_password');
      return [state.hasTable ? [{ TABLE_NAME: 'ledger_stock_sale_fx_locks' }] : []];
    }
    if (sql.includes('FROM ledger_stock_price_snapshots')) {
      if (state.fail === 'quotes') throw new Error('SECRET_SQL_password');
      return [state.quotes];
    }
    if (sql.includes('FROM ledger_stock_participation_closures')) {
      if (state.fail === 'closures') throw new Error('SECRET_SQL_password');
      return [state.closures.map(c => state.hasTable ? c : { ...c, lockEventId: null })];
    }
    throw new Error('unexpected SELECT');
  }) };
  const read = async (getCryptoQuotes?: (symbols: readonly string[]) => Promise<Record<string, Ledger37OwnershipQuote>>) => {
    const value = await attachLedger37AiOwnershipPnl(input, { connection, now: NOW, getCryptoQuotes });
    return value as Ledger37AiProjectOwnershipResult & { rows: Array<Ledger37AiProjectOwnershipRow & {
      marketPrice: string | null; floatingPnl: string | null; realizedPnl: string | null; realizedPnlCny: string | null;
      pnlAsOf: string | null; pnlSource: string | null; fxLockedAt: string | null;
    }> };
  };
  return { input, state, calls, connection, read };
}
beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => { throw new Error('network forbidden'); })));
afterEach(() => { expect(globalThis.fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('authorized-result-only pure enrichment boundary', () => {
  it('imports no reader/business/DB module, writes, network, background logic, or Number PnL aggregate', () => {
    const source = readFileSync(new URL('./ledger37-ai-ownership-pnl.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from ['"]\.\/(?:ledger37-ai-project-ownership|ledger-stock-portfolio|db|routers|.*scanner)['"]/);
    expect(source).not.toMatch(/fetch\s*\(|getDbConnection|ensure\w*\s*\(|setInterval|setTimeout|aggregateFrozenStockSaleAmounts|\b\d+n\b|\/\*\*/);
  });
  it('copies result, members and every row, preserving all original fields and input contents', async () => {
    const h = harness(); const before = JSON.stringify(h.input);
    Object.freeze(h.input.rows[0]); Object.freeze(h.input.members[0]); Object.freeze(h.input.rows); Object.freeze(h.input);
    const enriched = await h.read();
    expect(JSON.stringify(h.input)).toBe(before); expect(enriched).not.toBe(h.input);
    expect(enriched.rows[0]).not.toBe(h.input.rows[0]); expect(enriched.members[0]).not.toBe(h.input.members[0]);
    expect(enriched.rows[0]).toMatchObject(h.input.rows[0]);
    expect(enriched.rows[0]).toMatchObject({ marketPrice: '19', floatingPnl: '40', realizedPnl: '0', realizedPnlCny: '0' });
  });
  it('preserves pending personal rows but never invents zero PnL or requests crypto for them', async () => {
    const h = harness(result([cryptoRow({ status: 'pending', buyPrice: null, remainingQuantity: null, closedQuantity: null })]));
    const api = vi.fn(async () => ({})); const enriched = await h.read(api);
    expect(enriched.rows).toHaveLength(1); expect(enriched.rows[0]).toMatchObject({ marketPrice: null, floatingPnl: null,
      realizedPnl: null, realizedPnlCny: null, pnlAsOf: null, pnlSource: null, fxLockedAt: null });
    expect(api).not.toHaveBeenCalled(); expect(h.calls).toHaveLength(0);
  });
  it('wrong ledger is not an enrichment entrypoint', async () => {
    const input = result(); (input as any).ledgerId = 38;
    const h = harness(input); expect((await h.read()).rows[0].floatingPnl).toBeNull(); expect(h.calls).toHaveLength(0);
  });
  it('is fixed three SELECTs for many participations, never queries business rules or per-user data', async () => {
    const h = harness(result(Array.from({ length: 100 }, (_, i) => row({ participationId: i + 1, userId: i + 1 }))));
    const enriched = await h.read(); expect(enriched.rows).toHaveLength(100); expect(h.calls).toHaveLength(3);
    expect(h.calls.map(c => c.sql).join('\n')).not.toMatch(/profit_allocations|business_rules|stock_overview/);
    const sql = h.calls.find(c => c.sql.includes('FROM ledger_stock_participation_closures'))!.sql;
    expect(sql).toContain('CAST(closure.quantity AS CHAR)'); expect(sql).toContain('CAST(closure.sale_price AS CHAR)');
    expect(sql).toContain('CAST(fx.cny_rate AS CHAR)'); expect(sql).toContain('LEFT JOIN ledger_stock_sale_fx_locks');
    for (const call of h.calls.filter(c => !c.sql.includes('information_schema'))) expect(call.sql).toContain('ledger_id = 37');
  });
});

describe('real remaining-quantity counterparty floating PnL', () => {
  it('same symbol users stay separate and partial realization is not added to floating PnL', async () => {
    const h = harness(result([row({ remainingQuantity: '6', closedQuantity: '4', closedDate: '2026-11-25' }),
      row({ participationId: 502, userId: 202, buyPrice: '10', initialQuantity: '3', remainingQuantity: '3' })]));
    h.state.closures = [closure()]; const value = await h.read();
    expect(value.rows[0]).toMatchObject({ floatingPnl: '24', realizedPnl: '16', realizedPnlCny: '16' });
    expect(value.rows[0].closedMarketValueCny).toBeNull();
    expect(value.rows[1]).toMatchObject({ floatingPnl: '-27', realizedPnl: '0' });
  });
  it('preserves quantities beyond 2^53 and 24 decimal live prices without premature rounding', async () => {
    const h = harness(result([cryptoRow({ initialQuantity: '9007199254740993.99999999', remainingQuantity: '9007199254740993.99999999', buyPrice: '0.00000001' })]));
    const get = vi.fn(async () => ({ 'CRYPTO:BTC-USDT': crypto({ price: '0.000000000000000000000001' }) }));
    const value = (await h.read(get)).rows[0];
    expect(value.marketPrice).toBe('0.000000000000000000000001');
    expect(value.floatingPnl).toBe('90071992.54740993099280064525900600000001');
    expect(h.calls).toHaveLength(2); expect(h.calls.every(c => !c.sql.includes('price_snapshots'))).toBe(true);
  });
  it('signed fractional result has no malformed whole/fraction or negative zero', async () => {
    const h = harness(result([row({ initialQuantity: '0.00000001', remainingQuantity: '0.00000001', buyPrice: '0.00000001' })]));
    h.state.quotes = [stock({ price: '0.00000002' })];
    expect((await h.read()).rows[0].floatingPnl).toBe('-0.0000000000000001');
    h.state.quotes = [stock({ price: '0.00000001' })];
    expect((await h.read()).rows[0].floatingPnl).toBe('0');
  });
  it('quote unavailable keeps the row and unknown floating value, not fake zero', async () => {
    const h = harness(); h.state.quotes = [];
    expect((await h.read()).rows[0]).toMatchObject({ marketPrice: null, floatingPnl: null, realizedPnl: '0' });
  });
  it('closed rows never request live prices or show floating zero', async () => {
    const h = harness(result([foreignRow()])); h.state.closures = [closure({ lotSymbol: 'AAPL', saleSymbol: 'AAPL', quantity: '10', ...lock() })];
    const api = vi.fn(async () => ({})); const value = (await h.read(api)).rows[0];
    expect(value).toMatchObject({ marketPrice: null, floatingPnl: null, realizedPnl: '40', realizedPnlCny: '284' });
    expect(api).not.toHaveBeenCalled(); expect(h.calls).toHaveLength(2);
  });
});

describe('stock quote date/time/source precedence and evidence', () => {
  it.each([
    ['newest priceDate beats newer asOf', [stock({ priceDate: '2026-11-27', price: '1' }), stock({ source: 'close', price: '2', asOf: '2026-11-28 09:00:00' })], '2', 'close'],
    ['same day newest time beats source', [stock({ price: '1', asOf: '2026-11-28 09:00:00' }), stock({ source: 'close', price: '2' })], '2', 'close'],
    ['equal time intraday beats close and reference', [stock({ source: 'reference', price: '1' }), stock({ source: 'close', price: '2' }), stock({ price: '3' })], '3', 'intraday'],
    ['equal time close beats reference', [stock({ source: 'reference', price: '1' }), stock({ source: 'close', price: '2' })], '2', 'close'],
  ])('%s', async (_name, quotes, expected, source) => {
    const h = harness(); h.state.quotes = quotes as any[];
    expect((await h.read()).rows[0]).toMatchObject({ marketPrice: expected, pnlSource: source });
    const query = h.calls.find(c => c.sql.includes('price_snapshots'))!.sql;
    expect(query.match(/UNION ALL/g)).toHaveLength(2); expect(query).toContain('ORDER BY id DESC');
    expect(query).toContain("status = 'active'"); expect(query).toContain('price_date DESC, captured_at DESC');
  });
  it.each([
    { price: null }, { price: 19 }, { price: '0' }, { price: '-1' }, { price: 'NaN' },
    { asOf: null }, { asOf: '2026-11-28 13:00:00.001' }, { asOf: '2026-02-30 12:00:00' },
    { asOf: '2026-11-28 25:00:00' }, { priceDate: '2026-11-29' }, { priceDate: '2026-02-30' }, { source: 'unknown' },
  ])('invalid quote yields unknown, not a zero: %j', async patch => {
    const h = harness(); h.state.quotes = [stock(patch)];
    expect((await h.read()).rows[0]).toMatchObject({ marketPrice: null, floatingPnl: null });
  });
  it.each([{ ledgerId: 38 }, { categoryId: 9 }, { symbol: '600519.sh' }, { symbol: '600519' }])('cross-scope/canonical quote is rejected: %j', async patch => {
    const h = harness(); h.state.quotes = [stock(patch)]; expect((await h.read()).rows[0].marketPrice).toBeNull();
  });
  it('same canonical symbol in separate categories cannot borrow another category quote', async () => {
    const h = harness(result([row(), row({ categoryId: 90251, lotId: 12, participationId: 502 })]));
    expect((await h.read()).rows.map(r => r.marketPrice)).toEqual(['19', null]);
  });
});

describe('live injected crypto only, one batch of real active symbols', () => {
  it('one deduplicated active-symbol API request; HTX accepted and stale stock crypto ignored', async () => {
    const h = harness(result([cryptoRow(), cryptoRow({ userId: 202, participationId: 502 }),
      cryptoRow({ symbol: 'CRYPTO:ETH-USDT', status: 'closed', remainingQuantity: '0', closedQuantity: '10' }),
      cryptoRow({ symbol: 'CRYPTO:SOL-USDT', status: 'pending' })]));
    const get = vi.fn(async () => ({ 'CRYPTO:BTC-USDT': crypto({ source: 'HTX' }) }));
    const value = await h.read(get);
    expect(get).toHaveBeenCalledTimes(1); expect(get).toHaveBeenCalledWith(['CRYPTO:BTC-USDT']);
    expect(value.rows.slice(0, 2).map(r => r.floatingPnl)).toEqual(['40', '40']);
    expect(h.calls.every(c => !c.sql.includes('price_snapshots'))).toBe(true);
  });
  it('validates live crypto against the post-API clock when no fixed now is injected', async () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    const h = harness(result([cryptoRow()]));
    const getCryptoQuotes = vi.fn(async () => {
      vi.setSystemTime(new Date('2026-11-28T05:00:12.000Z'));
      return { 'CRYPTO:BTC-USDT': crypto({ asOf: '2026-11-28T05:00:12.000Z' }) };
    });
    const value: any = await attachLedger37AiOwnershipPnl(h.input, { connection: h.connection, getCryptoQuotes });
    expect(value.rows[0]).toMatchObject({ marketPrice: '19', floatingPnl: '40', pnlAsOf: '2026-11-28T05:00:12.000Z' });
  });
  it('explicit deps.now remains fixed even if provider advances the wall clock', async () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW);
    const h = harness(result([cryptoRow()]));
    const value = await h.read(async () => {
      vi.setSystemTime(new Date('2026-11-28T05:00:12.000Z'));
      return { 'CRYPTO:BTC-USDT': crypto({ asOf: '2026-11-28T05:00:12.000Z' }) };
    });
    expect(value.rows[0].marketPrice).toBeNull();
  });
  it.each([
    { asOf: '2026-11-28T04:57:59.999Z' }, { asOf: '2026-11-28T05:00:05.001Z' },
    { asOf: '2026-11-28T04:59:30' }, { asOf: '2026-02-30T04:59:30Z' },
    { symbol: 'BTC' }, { symbol: 'crypto:btc-usdt' }, { symbol: 'CRYPTO:BTC-USD' },
    { source: 'close' }, { source: 'intraday' }, { price: '0' }, { price: '1e-8' },
  ])('invalid crypto quote is null with no fallback: %j', async patch => {
    const h = harness(result([cryptoRow()]));
    const get = vi.fn(async () => ({ 'CRYPTO:BTC-USDT': crypto(patch) }));
    expect((await h.read(get)).rows[0]).toMatchObject({ marketPrice: null, floatingPnl: null });
  });
  it.each(['2026-11-28T04:58:00.000Z', '2026-11-28T05:00:05.000Z'])('accepts exact freshness boundaries %s', async asOf => {
    const h = harness(result([cryptoRow()]));
    expect((await h.read(async () => ({ 'CRYPTO:BTC-USDT': crypto({ asOf }) }))).rows[0].marketPrice).toBe('19');
  });
  it('missing provider, missing symbol and provider rejection preserve rows', async () => {
    const h = harness(result([cryptoRow()]));
    for (const get of [undefined, async () => ({}), async () => { throw new Error('SECRET_API_key'); }]) {
      const value = await h.read(get); expect(value.rows).toHaveLength(1); expect(value.rows[0].marketPrice).toBeNull();
      expect(JSON.stringify(value)).not.toMatch(/SECRET_API/);
    }
  });
  it.each([{ symbol: 'crypto:btc-usdt' }, { currency: 'USD' }, { symbol: 'CRYPTO:BTC-USD' }])('unverified row identity is not requested: %j', async patch => {
    const h = harness(result([cryptoRow(patch as any)])); const api = vi.fn(async () => ({}));
    expect((await h.read(api)).rows[0].floatingPnl).toBeNull(); expect(api).not.toHaveBeenCalled();
  });
});

describe('realized closures use each immutable event rate with exact signed arithmetic', () => {
  it('separate sell-event rates are multiplied before summing (not latest FX)', async () => {
    const h = harness(result([foreignRow()])); h.state.closures = [
      closure({ quantity: '4', salePrice: '19', lotSymbol: 'AAPL', saleSymbol: 'AAPL', ...lock() }),
      closure({ closureId: 702, sellEventId: 902, saleEventId: 902, quantity: '6', salePrice: '25', lotSymbol: 'AAPL', saleSymbol: 'AAPL',
        ...lock({ lockEventId: 902, cnyRate: '7.2', lockedAt: '2026-11-25 12:01:00.000000' }) }),
    ];
    expect((await h.read()).rows[0]).toMatchObject({ realizedPnl: '4', realizedPnlCny: '27.2', closedMarketValueCny: '1619.6',
      fxLockedAt: '2026-11-25T04:01:00.000Z', pnlSource: 'participation_closures', pnlAsOf: '2026-11-25T04:00:00.000Z' });
  });
  it('exact closure amount beyond 2^53 uses no Number arithmetic', async () => {
    const quantity = '9007199254740993.99999999';
    const h = harness(result([foreignRow({ buyPrice: '0.00000002', initialQuantity: quantity, closedQuantity: quantity })]));
    h.state.closures = [closure({ lotSymbol: 'AAPL', saleSymbol: 'AAPL', quantity, entryPrice: '0.00000002', salePrice: '0.00000001', ...lock({ cnyRate: '7.12345678' }) })];
    const value = (await h.read()).rows[0];
    expect(value.realizedPnl).toBe('90071992.5474099399999999');
    expect(value.realizedPnlCny).toBe('641623945.999956808532392487654322');
    expect(value.closedMarketValueCny).toBe('641623945.999956808532392487654322');
  });
  it('CNY is intrinsically one without an optional table; no FX is reconstructed', async () => {
    const h = harness(result([row({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25' })]));
    h.state.hasTable = false; h.state.closures = [closure({ quantity: '10' })];
    expect((await h.read()).rows[0]).toMatchObject({ realizedPnl: '40', realizedPnlCny: '40', closedMarketValueCny: '190', fxLockedAt: null });
    expect(h.calls.at(-1)!.sql).not.toContain('JOIN ledger_stock_sale_fx_locks');
  });
  it('missing foreign table still returns genuine native profit and quantity, foreign CNY null', async () => {
    const h = harness(result([foreignRow()])); h.state.hasTable = false;
    h.state.closures = [closure({ quantity: '10', lotSymbol: 'AAPL', saleSymbol: 'AAPL', ...lock() })];
    expect((await h.read()).rows[0]).toMatchObject({ closedQuantity: '10', realizedPnl: '40', realizedPnlCny: null, closedMarketValueCny: null, fxLockedAt: null });
  });
  it.each([
    { lockEventId: null }, { lockEventId: 902 }, { lockLedgerId: 38 }, { lockCategoryId: 90251 },
    { lockCurrency: 'USDT' }, { cnyRate: null }, { cnyRate: 7.1 }, { cnyRate: '0' }, { cnyRate: '100' },
    { quoteAsOf: '2026-11-25 12:00:05.001000' }, { quoteAsOf: '2026-02-30 12:00:00' },
    { lockedAt: '2026-11-29 12:00:00' }, { lockedAt: null }, { lockSource: '' }, { lockSource: ' '.repeat(2) },
    { lockSource: 'x'.repeat(81) }, { lockKind: 'revalued' },
  ])('invalid lock leaves real native PnL but foreign CNY unknown: %j', async patch => {
    const h = harness(result([foreignRow()]));
    h.state.closures = [closure({ quantity: '10', lotSymbol: 'AAPL', saleSymbol: 'AAPL', ...lock(patch) })];
    expect((await h.read()).rows[0]).toMatchObject({ realizedPnl: '40', realizedPnlCny: null, fxLockedAt: null });
  });
  it('USD lock does not verify USDT; actual zero is not CNY zero without foreign lock', async () => {
    const h = harness(result([cryptoRow({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25' })]));
    h.state.closures = [closure({ quantity: '10', salePrice: '23', lotSymbol: 'CRYPTO:BTC-USDT', saleSymbol: 'CRYPTO:BTC-USDT', ...lock() })];
    expect((await h.read()).rows[0]).toMatchObject({ realizedPnl: '0', realizedPnlCny: null });
    h.state.closures[0].lockCurrency = 'USDT';
    expect((await h.read()).rows[0]).toMatchObject({ realizedPnl: '0', realizedPnlCny: '0' });
  });
  it('valid existing-baseline lock is honored without pretending it is historical FX', async () => {
    const h = harness(result([foreignRow()]));
    h.state.closures = [closure({ quantity: '10', lotSymbol: 'AAPL', saleSymbol: 'AAPL', ...lock({ lockKind: 'existing_baseline' }) })];
    expect((await h.read()).rows[0].realizedPnlCny).toBe('284');
  });
});

describe('closure scope, id, canonical identity and reconciliation rejection', () => {
  it.each([
    { participationId: 502 }, { userId: 202 }, { lotId: 12 }, { scopedLotId: 12 }, { ledgerId: 38 },
    { lotLedgerId: 38 }, { categoryLedgerId: 38 }, { categoryId: 90251 }, { lotCategoryId: 90251 },
    { parentId: 1 }, { accountingMode: 'cash' }, { lotSymbol: '600519.sh' }, { saleSymbol: '600519' },
    { saleLedgerId: 38 }, { saleCategoryId: 90251 }, { saleEventId: 902 }, { saleType: 'buy' },
    { saleStatus: 'unknown' }, { openingStatus: 'voided' }, { quantity: '0' }, { quantity: null }, { quantity: 4 },
    { salePrice: '0' }, { salePrice: 19 }, { entryPrice: '24' }, { closedDate: '2026-02-30' },
    { closedDate: '2026-11-29' }, { closedDate: '2026-11-19', saleAsOf: '2026-11-19 12:00:00' },
    { saleAsOf: '2026-11-29 12:00:00' }, { saleAsOf: '2026-11-24 12:00:00' },
  ])('bad closure keeps basic row and floating PnL but rejects realized evidence: %j', async patch => {
    const h = harness(result([row({ remainingQuantity: '6', closedQuantity: '4', closedDate: '2026-11-25' })]));
    h.state.closures = [closure(patch)]; const value = (await h.read()).rows[0];
    expect(value).toMatchObject({ participationId: 501, remainingQuantity: '6', floatingPnl: '24', realizedPnl: null, realizedPnlCny: null });
  });
  it.each(['voided', 'closed'])('inactive %s closure is excluded and cannot create a realized amount', async saleStatus => {
    const h = harness(); h.state.closures = [closure({ saleStatus })];
    expect((await h.read()).rows[0].realizedPnl).toBe('0');
  });
  it.each(['duplicate closure', 'duplicate participation event'])('%s is rejected', async kind => {
    const h = harness(result([row({ remainingQuantity: '2', closedQuantity: '8', closedDate: '2026-11-25' })]));
    h.state.closures = [closure(), closure(kind === 'duplicate closure' ? { sellEventId: 902, saleEventId: 902 } : { closureId: 702 })];
    expect((await h.read()).rows[0].realizedPnl).toBeNull();
  });
  it('closed sum must equal exact authorized closedQuantity, and empty positive evidence is null', async () => {
    const h = harness(result([row({ remainingQuantity: '6', closedQuantity: '4', closedDate: '2026-11-25' })]));
    expect((await h.read()).rows[0].realizedPnl).toBeNull();
    h.state.closures = [closure({ quantity: '3.99999999' })]; expect((await h.read()).rows[0].realizedPnl).toBeNull();
    h.input.rows[0].closedQuantity = null; h.state.closures = []; expect((await h.read()).rows[0].realizedPnl).toBeNull();
  });
  it('empty closure evidence only supplies zero for the exact authorized closedQuantity zero text', async () => {
    const h = harness(result([row({ closedQuantity: '0.00000000' })]));
    expect((await h.read()).rows[0].realizedPnl).toBeNull();
    h.input.rows[0].closedQuantity = '0'; expect((await h.read()).rows[0].realizedPnl).toBe('0');
  });
  it('same symbol users closed amounts are never grouped together', async () => {
    const h = harness(result([row({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25' }),
      row({ userId: 202, participationId: 502, status: 'closed', remainingQuantity: '0', closedQuantity: '10', closedDate: '2026-11-25', buyPrice: '10' })]));
    h.state.closures = [closure({ quantity: '10' }), closure({ closureId: 702, participationId: 502, userId: 202, quantity: '10', entryPrice: '10' })];
    expect((await h.read()).rows.map(r => r.realizedPnl)).toEqual(['40', '-90']);
  });
  it.each(['quotes', 'table', 'closures'])('read failure %s is redacted, retains all original rows and quantities', async fail => {
    const h = harness(result([row({ remainingQuantity: '6', closedQuantity: '4', closedDate: '2026-11-25' })]));
    h.state.fail = fail; h.state.closures = [closure()]; const value = await h.read();
    expect(value.rows).toHaveLength(1); expect(value.rows[0]).toMatchObject({ participationId: 501, remainingQuantity: '6', closedQuantity: '4' });
    expect(JSON.stringify(value)).not.toMatch(/SECRET|password|SQL/);
    if (fail === 'quotes') expect(value.rows[0].floatingPnl).toBeNull(); else expect(value.rows[0].realizedPnl).toBeNull();
  });
});

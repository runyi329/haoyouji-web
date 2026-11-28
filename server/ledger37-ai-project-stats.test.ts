import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TRPCError } from '@trpc/server';
import { ledger37AiProjectStatsSchema, readLedger37AiProjectStats } from './ledger37-ai-project-stats';
import { sumLedger37AiProjectStats, type Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';

const OWNER = { user: { id: 1 } };
const INPUT = { ledgerId: 37 };
function lot(lotId = 11, extra: any = {}) {
  return {
    lotId, ledgerId: 37, categoryId: 301, categoryLedgerId: 37, projectName: 'AI项目',
    parentId: null, accountingMode: 'stock_portfolio', symbol: '600519.SH', stockName: '离线测试资产',
    openedEventId: lotId + 100, openingEventId: lotId + 100, openingLedgerId: 37, openingCategoryId: 301,
    openingSymbol: '600519.SH', openingStatus: 'active', openingType: 'buy',
    initialQuantity: '10.00000000', unitCost: '20.00000000', openingQuantity: '10.00000000', executionPrice: '20.00000000',
    openedDate: '2026-11-20', note: '原lot备注', ...extra,
  };
}
function sale(lotId = 11, extra: any = {}) {
  return { lotId, ledgerId: 37, categoryId: 301, categoryLedgerId: 37, parentId: null,
    accountingMode: 'stock_portfolio', soldQuantity: '0', invalidSaleCount: '0', ...extra };
}
/** Offline query adapter: only returns fixture rows; has no DB module, credentials or network. */
function fixture() {
  const f = {
    actor: { ledgerId: 37, ownerId: 1, memberUserId: 1, memberRole: 'owner', memberType: 'real' },
    actors: null as any[] | null,
    lots: [lot()] as any[], sales: [] as any[], orphans: [] as any[], crossSales: [] as any[],
  };
  const connection = { execute: vi.fn(async (sql: string, _values: unknown[]) => {
    if (!/^SELECT\b/.test(sql.trim()) || /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|BEGIN|COMMIT|ROLLBACK|REPLACE)\b/i.test(sql)) throw new Error('non SELECT rejected');
    if (sql.includes('FROM ledgers l')) return [f.actors ?? [f.actor]];
    if (sql.includes('FROM ledger_stock_lots l\n')) return [f.lots];
    if (sql.includes('FROM ledger_stock_events opening\n')) return [f.orphans];
    if (sql.includes('FROM ledger_stock_events sale\n')) return [f.crossSales];
    if (sql.includes('FROM ledger_stock_event_lot_allocations a\n')) return [f.sales];
    throw new Error('unrecognized offline query');
  }) };
  const read = (input: unknown = INPUT, ctx: any = OWNER) => readLedger37AiProjectStats(ctx, input, { connection });
  return { f, connection, read };
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('independent READ authorization and lazy strict input', () => {
  it('schema accepts only literal37 and performs no I/O at import/parse', () => {
    const h = fixture();
    expect(ledger37AiProjectStatsSchema.parse(INPUT)).toEqual(INPUT);
    expect(h.connection.execute).not.toHaveBeenCalled();
    const source = readFileSync(new URL('./ledger37-ai-project-stats.ts', import.meta.url), 'utf8');
    expect(source).toContain("import type { Ledger37Actor }");
    expect(source).not.toMatch(/import\s+(?!type)[^;]*['"]\.\/(?:db|routers|ledger-stock-portfolio|_core\/index)['"]/);
    expect(source).not.toMatch(/ensure\w*\s*\(|fetch\s*\(|getDbConnection|loadStockOverview|latestPrice|market_reference_price/);
  });
  it.each([undefined, null, {}, { ledgerId: 38 }, { ledgerId: '37' }, { ledgerId: 37, status: 'active' }, { ledgerId: 37, canEdit: true }])(
    'invalid input does not query: %j', async raw => {
      const h = fixture();
      // Explicit call keeps undefined distinct from fixture's default parameter.
      await expect(readLedger37AiProjectStats(OWNER, raw, { connection: h.connection })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      expect(h.connection.execute).not.toHaveBeenCalled();
    },
  );
  it('actual owner reads with a unique real membership before business SELECT; returns no edit/config fields', async () => {
    const h = fixture();
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-28T05:00:00.000Z'));
    const result = await h.read();
    expect(result).toMatchObject({ ledgerId: 37, checkedAt: '2026-11-28T05:00:00.000Z' });
    expect(result.rows[0]).toMatchObject({ lotId: 11, initialMarketValue: '200', status: 'active' });
    expect(Object.keys(result).sort()).toEqual(['checkedAt', 'ledgerId', 'rows']);
    expect(h.connection.execute.mock.calls[0][0]).toContain('FROM ledgers l');
    expect(h.connection.execute.mock.calls[0][1]).toEqual([1]);
    const sql = h.connection.execute.mock.calls.map(c => c[0]).join('\n');
    expect(sql).toContain('INNER JOIN ledger_members'); expect(sql).toContain('INNER JOIN users');
    expect(sql).toContain("m.member_type = 'real'"); expect(sql).not.toContain('SELECT *');
    for (const field of ['ownerId', 'memberRole', 'permissionView', 'initialBalances', 'canEdit']) expect(JSON.stringify(result)).not.toContain(field);
  });
  it('DB real admin reads regardless of ctx roles; real owner needs no owner role', async () => {
    const h = fixture(); h.f.actor = { ...h.f.actor, memberUserId: 2, memberRole: 'admin' };
    await expect(h.read(INPUT, { user: { id: 2, role: 'member' } })).resolves.toMatchObject({ ledgerId: 37 });
    h.f.actor = { ...h.f.actor, memberUserId: 1, memberRole: 'member' };
    await expect(h.read(INPUT, { user: { id: 1 }, realUser: { id: 1 } })).resolves.toMatchObject({ ledgerId: 37 });
  });
  it.each([
    ['fake member owner', { ownerId: 9 }, OWNER],
    ['ordinary', { ownerId: 9, memberRole: 'member' }, OWNER],
    ['system admin', { ownerId: 9, memberRole: 'member' }, { user: { id: 1, role: 'super_admin' } }],
    ['AI admin', { ownerId: 9, memberRole: 'admin', memberType: 'ai' }, OWNER],
    ['null real type', { memberType: null }, OWNER],
    ['wrong ledger', { ledgerId: 38 }, OWNER],
    ['wrong actor', { memberUserId: 3 }, OWNER],
    ['viewing as', {}, { user: { id: 1 }, isViewingAs: true }],
    ['different real user', {}, { user: { id: 1 }, realUser: { id: 9 } }],
    ['zero actor', {}, { user: { id: 0 } }],
    ['negative actor', {}, { user: { id: -1 } }],
    ['fraction actor', {}, { user: { id: 1.5 } }],
    ['string actor', {}, { user: { id: '1' } }],
    ['unsafe actor', {}, { user: { id: Number.MAX_SAFE_INTEGER + 1 } }],
    ['missing actor', {}, {}],
  ])('rejects %s before any business SELECT', async (_name, patch, ctx) => {
    const h = fixture(); Object.assign(h.f.actor, patch);
    await expect(h.read(INPUT, ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(h.connection.execute.mock.calls.length).toBeLessThanOrEqual(1);
    for (const [sql] of h.connection.execute.mock.calls) expect(sql).toContain('FROM ledgers l');
  });
  it.each([[[]], [[1, 2]]])('requires exactly one real membership (%j)', async list => {
    const h = fixture(); h.f.actors = list.map(() => h.f.actor);
    await expect(h.read()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(h.connection.execute).toHaveBeenCalledTimes(1);
  });
});

describe('original cost, lot granularity and no sale-join multiplication', () => {
  it('keeps separate same-symbol lots and historical add with distinct actual execution price', async () => {
    const h = fixture(); h.f.lots.push(lot(12, { openingType: 'add', unitCost: '30', executionPrice: '30',
      initialQuantity: '2', openingQuantity: '2', openedDate: '2020-01-01' }));
    h.f.sales = [sale(11, { soldQuantity: '7' }), sale(12, { soldQuantity: '2' })];
    const result = await h.read();
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ initialQuantity: '10', buyPrice: '20', remainingQuantity: '3', initialMarketValue: '200', status: 'active' });
    expect(result.rows[1]).toMatchObject({ initialQuantity: '2', buyPrice: '30', remainingQuantity: '0', initialMarketValue: '60', status: 'closed' });
    expect(sumLedger37AiProjectStats(result.rows, 'all').currencies.CNY.total).toBe('260');
    expect(sumLedger37AiProjectStats(result.rows, 'active').currencies.CNY.total).toBe('200');
    expect(sumLedger37AiProjectStats(result.rows, 'closed').currencies.CNY.total).toBe('60');
    const lotSQL = h.connection.execute.mock.calls.find(([sql]) => sql.includes('FROM ledger_stock_lots l\n'))![0];
    expect(lotSQL).not.toContain('allocations'); expect(lotSQL).not.toContain('SUM(');
    const saleSQL = h.connection.execute.mock.calls.find(([sql]) => sql.includes('FROM ledger_stock_event_lot_allocations a\n'))![0];
    expect(saleSQL).toContain('GROUP BY l.id'); expect(saleSQL).toContain("sale.status = 'active'");
    expect(saleSQL).toContain("sale.event_type IN ('reduce', 'sell')");
    for (const join of ['sale.ledger_id = l.ledger_id', 'sale.category_id = l.category_id', 'sale.symbol = l.symbol']) expect(saleSQL).toContain(join);
    expect(saleSQL).toContain("COUNT(DISTINCT CASE WHEN sale.status = 'active' THEN a.event_id END)");
    expect(saleSQL).toContain('sale.status IS NULL'); expect(saleSQL).toContain('sale.event_type IS NULL');
  });
  it('multiple partial sale totals change remaining only, not initial; full sell remains original', async () => {
    const h = fixture(); h.f.sales = [sale(11, { soldQuantity: '8.25000000' })];
    expect((await h.read()).rows[0]).toMatchObject({ remainingQuantity: '1.75', initialMarketValue: '200', status: 'active' });
    h.f.sales[0].soldQuantity = '10';
    expect((await h.read()).rows[0]).toMatchObject({ remainingQuantity: '0', initialMarketValue: '200', status: 'closed' });
  });
  it('excludes voided/closed opening events and does not deduct voided sale quantity', async () => {
    const h = fixture(); h.f.lots.push(lot(12, { openingStatus: 'voided' }), lot(13, { openingStatus: 'closed' }));
    // Fake grouped result of an allocation whose sale is voided: CASE yields zero.
    h.f.sales = [sale(11, { soldQuantity: '0', invalidSaleCount: '0' })];
    const result = await h.read();
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ remainingQuantity: '10', initialMarketValue: '200', status: 'active' });
    const sql = h.connection.execute.mock.calls[1][0];
    expect(sql).toContain("(opening.id IS NULL OR opening.status = 'active')");
  });
  it('does not use participation ratio, fee, latest/reference price or stored amount', async () => {
    const h = fixture(); Object.assign(h.f.lots[0], { fee: '9000', amount: '9200', latestPrice: '999', marketReferencePrice: '666', ratio: '0.01', participationQuantity: '1' });
    expect((await h.read()).rows[0].initialMarketValue).toBe('200');
    const sql = h.connection.execute.mock.calls.map(c => c[0]).join('\n');
    expect(sql).not.toMatch(/participation|fee|latest|reference|ratio|snapshot|exchange_rate/i);
  });
  it('duplicate lot/opening/aggregated-sale rows fail instead of multiplying values', async () => {
    const h = fixture(); h.f.lots.push(lot());
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    h.f.lots = [lot(), lot(12, { openedEventId: 111, openingEventId: 111 })];
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    h.f.lots = [lot()]; h.f.sales = [sale(), sale()];
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
  });
  it('empty records is a successful zero per currency, with no fabricated rows', async () => {
    const h = fixture(); h.f.lots = [];
    const result = await h.read(); expect(result.rows).toEqual([]);
    for (const scope of ['all', 'active', 'closed'] as const) {
      const total = sumLedger37AiProjectStats(result.rows, scope);
      expect(total.complete).toBe(true); expect(total.pendingCount).toBe(0);
      for (const currency of ['CNY', 'USD', 'USDT'] as const) expect(total.currencies[currency]).toEqual({ knownSubtotal: '0', total: '0', complete: true });
    }
  });
});

describe('pending and tenant/relationship evidence', () => {
  it.each([
    ['unknown symbol', { symbol: '???', openingSymbol: '???' }],
    ['missing price', { unitCost: null, executionPrice: null }],
    ['missing execution price', { executionPrice: null }],
    ['mismatched price', { executionPrice: '21' }],
    ['mismatched quantity', { openingQuantity: '11' }],
    ['missing quantity', { initialQuantity: null }],
    ['zero quantity', { initialQuantity: '0', openingQuantity: '0' }],
    ['zero price', { unitCost: '0', executionPrice: '0' }],
    ['negative quantity', { initialQuantity: '-1', openingQuantity: '-1' }],
    ['negative price', { unitCost: '-1', executionPrice: '-1' }],
    ['lossy driver numeric', { unitCost: 20, executionPrice: 20 }],
    ['quantity too precise', { initialQuantity: '1.000000001', openingQuantity: '1.000000001' }],
    ['price overflow', { unitCost: '1000000000000', executionPrice: '1000000000000' }],
    ['quantity overflow', { initialQuantity: '10000000000000000', openingQuantity: '10000000000000000' }],
    ['exponent quantity', { initialQuantity: '1e1', openingQuantity: '1e1' }],
    ['missing opening', { openingEventId: null, openingStatus: null, openingQuantity: null, executionPrice: null }],
    ['wrong opening type', { openingType: 'sell' }],
    ['cross opening ledger', { openingLedgerId: 52 }],
    ['cross opening category', { openingCategoryId: 302 }],
    ['cross opening symbol', { openingSymbol: 'AAPL' }],
    ['cross opening event', { openingEventId: 999 }],
  ])('%s is pending, never a fabricated zero', async (_name, patch) => {
    const h = fixture(); Object.assign(h.f.lots[0], patch);
    const row = (await h.read()).rows[0];
    expect(row.status).toBe('pending'); expect(row.initialMarketValue).toBeNull(); expect(row.notice).toBeTruthy();
    expect(sumLedger37AiProjectStats([row]).complete).toBe(false);
    if (row.symbol === '???') { expect(row.currency).toBeNull(); expect(row.quantityUnit).toBeNull(); }
  });
  it.each([
    { soldQuantity: '11' }, { soldQuantity: null }, { soldQuantity: '-1' },
    { soldQuantity: '1.000000001' }, { invalidSaleCount: '1' },
  ])('bad/cross sale evidence yields pending, not remaining zero: %j', async patch => {
    const h = fixture(); h.f.sales = [sale(11, patch)];
    const row = (await h.read()).rows[0];
    expect(row).toMatchObject({ initialQuantity: '10', buyPrice: '20', initialMarketValue: null, remainingQuantity: null, status: 'pending' });
  });
  it.each([{ ledgerId: 38 }, { categoryLedgerId: 38 }, { parentId: 99 }, { accountingMode: 'manual_balance' }])(
    'outside ledger/top-level portfolio evidence fails: %j', async patch => {
      const h = fixture(); Object.assign(h.f.lots[0], patch);
      await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
      h.f.lots = [lot()]; h.f.sales = [sale(11, patch)];
      await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    },
  );
  it('active orphaned buy/add fails generically instead of returning an empty zero', async () => {
    const h = fixture(); h.f.lots = []; h.f.orphans = [{ openingEventId: 991 }];
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'AI项目统计暂不可读取，请稍后重试' });
    const sql = h.connection.execute.mock.calls[2][0];
    expect(sql).toContain("opening.event_type IN ('buy', 'add')"); expect(sql).toContain('NOT EXISTS');
    for (const join of ['l.ledger_id = opening.ledger_id', 'l.category_id = opening.category_id', 'l.symbol = opening.symbol']) expect(sql).toContain(join);
  });
  it('active sale allocation pointing outside its real ledger/category/symbol fails generically', async () => {
    const h = fixture(); h.f.lots = []; h.f.crossSales = [{ saleEventId: 992 }];
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'AI项目统计暂不可读取，请稍后重试' });
    const sql = h.connection.execute.mock.calls[3][0];
    expect(sql).toContain('AND l.id IS NULL'); expect(sql).toContain("sale.status = 'active'");
    for (const join of ['l.ledger_id = sale.ledger_id', 'l.category_id = sale.category_id', 'l.symbol = sale.symbol']) expect(sql).toContain(join);
  });
  it('sale aggregate category mismatch cannot attach to a valid lot', async () => {
    const h = fixture(); h.f.sales = [sale(11, { categoryId: 302 })];
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
  });
});

describe('exact decimal and currency-separated shared summary', () => {
  it('preserves 16-place product, smallest quantity, no float epsilon and trimmed original decimals', async () => {
    const h = fixture(); h.f.lots = [lot(11, { symbol: 'CRYPTO:BTC-USDT', openingSymbol: 'CRYPTO:BTC-USDT',
      initialQuantity: '0.00000001', openingQuantity: '0.00000001', unitCost: '0.00000001', executionPrice: '0.00000001' })];
    const row = (await h.read()).rows[0];
    expect(row).toMatchObject({ initialQuantity: '0.00000001', buyPrice: '0.00000001', remainingQuantity: '0.00000001',
      initialMarketValue: '0.0000000000000001', currency: 'USDT', displaySymbol: 'BTC/USDT', quantityUnit: '币', status: 'active' });
    expect(sumLedger37AiProjectStats([row, row]).currencies.USDT.total).toBe('0.0000000000000002');
  });
  it('max DECIMAL(20,8) × DECIMAL(24,8) stays exact beyond Number safe range', async () => {
    const h = fixture(); h.f.lots[0] = lot(11, {
      initialQuantity: '9999999999999999.99999999', openingQuantity: '9999999999999999.99999999',
      unitCost: '999999999999.99999999', executionPrice: '999999999999.99999999',
    });
    const row = (await h.read()).rows[0];
    expect(row.initialMarketValue).toBe('9999999999999999999899990000.0000000000000001');
    expect(row.initialQuantity).toBe('9999999999999999.99999999');
    expect(sumLedger37AiProjectStats([row, row]).currencies.CNY.total).toBe('19999999999999999999799980000.0000000000000002');
  });
  it('CNY/USD/USDT never mix or convert; status scopes use exact original amounts', async () => {
    const h = fixture();
    h.f.lots = [lot(), lot(12, { symbol: 'AAPL', openingSymbol: 'AAPL', unitCost: '0.10', executionPrice: '0.10',
      initialQuantity: '3.0', openingQuantity: '3.0' }), lot(13, { symbol: 'CRYPTO:ETH-USDT', openingSymbol: 'CRYPTO:ETH-USDT',
      unitCost: '0.2', executionPrice: '0.2', initialQuantity: '0.25', openingQuantity: '0.25' })];
    h.f.sales = [sale(12, { soldQuantity: '3' })];
    const rows = (await h.read()).rows;
    const all = sumLedger37AiProjectStats(rows), active = sumLedger37AiProjectStats(rows, 'active'), closed = sumLedger37AiProjectStats(rows, 'closed');
    expect(all.currencies.CNY.total).toBe('200'); expect(all.currencies.USD.total).toBe('0.3'); expect(all.currencies.USDT.total).toBe('0.05');
    expect(active.currencies.USD.total).toBe('0'); expect(active.currencies.USDT.total).toBe('0.05');
    expect(closed.currencies.USD.total).toBe('0.3'); expect(closed.currencies.CNY.total).toBe('0');
  });
  it('known-currency pending invalidates that currency in all three scopes; subtotal stays explicit', async () => {
    const h = fixture(); h.f.lots.push(lot(12, { executionPrice: null }));
    const rows = (await h.read()).rows;
    for (const scope of ['all', 'active', 'closed'] as const) {
      const total = sumLedger37AiProjectStats(rows, scope);
      expect(total).toMatchObject({ complete: false, pendingCount: 1 });
      expect(total.currencies.CNY.total).toBeNull(); expect(total.currencies.USD.total).toBe('0');
      expect(total.currencies.CNY.knownSubtotal).toBe(scope === 'closed' ? '0' : '200');
    }
  });
  it('unknown-currency pending invalidates every currency, without default CNY', async () => {
    const h = fixture(); h.f.lots.push(lot(12, { symbol: '???', openingSymbol: '???' }));
    const rows = (await h.read()).rows;
    expect(rows[1].currency).toBeNull();
    for (const scope of ['all', 'active', 'closed'] as const) {
      const total = sumLedger37AiProjectStats(rows, scope);
      for (const value of Object.values(total.currencies)) { expect(value.complete).toBe(false); expect(value.total).toBeNull(); }
    }
  });
  it('shared helper rejects malformed amount strings rather than silently coercing to zero', async () => {
    const row = (await fixture().read()).rows[0];
    for (const value of [null, 'NaN', '-1', '1e2', '0.00000000000000001']) {
      const total = sumLedger37AiProjectStats([{ ...row, initialMarketValue: value } as Ledger37AiProjectStatsRow]);
      expect(total.complete).toBe(false); expect(total.currencies.CNY.total).toBeNull();
    }
  });
});

describe('SELECT-only integration and generic error privacy', () => {
  it('does not fetch or mutate injected connection; all business SELECTs scoped to 37 root portfolio', async () => {
    const fetch = vi.fn(() => { throw new Error('network forbidden'); }); vi.stubGlobal('fetch', fetch);
    const h = fixture(); await h.read();
    expect(fetch).not.toHaveBeenCalled(); expect(Object.keys(h.connection)).toEqual(['execute']);
    for (const [sql] of h.connection.execute.mock.calls.slice(1)) {
      expect(sql.trim()).toMatch(/^SELECT\b/); expect(sql).toContain('= 37');
      expect(sql).toContain('c.parentId IS NULL'); expect(sql).toContain("c.accounting_mode = 'stock_portfolio'");
      expect(sql).not.toMatch(/FOR UPDATE|START TRANSACTION|SET TRANSACTION|COMMIT|ROLLBACK|information_schema/i);
    }
  });
  it.each([0, 1, 2, 3, 4])('hides driver errors in each query phase (%i)', async phase => {
    const h = fixture(); const original = h.connection.execute.getMockImplementation()!;
    let index = 0;
    h.connection.execute.mockImplementation(async (sql, values) => {
      if (index++ === phase) throw new Error('PRIVATE_DRIVER_SQL_TEST_MARKER');
      return original(sql, values);
    });
    const error = await h.read().catch(e => e);
    expect(error).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'AI项目统计暂不可读取，请稍后重试' });
    expect(error.cause).toBeUndefined(); expect(JSON.stringify(error)).not.toContain('PRIVATE_DRIVER_SQL_TEST_MARKER');
  });
  it('driver cannot spoof an identical authorization message with a private cause', async () => {
    const h = fixture();
    h.connection.execute.mockRejectedValue(new TRPCError({ code: 'FORBIDDEN',
      message: '仅37号账本真实所有者或真实管理员可读取AI项目统计', cause: new Error('PRIVATE_DRIVER_SQL_TEST_MARKER') }));
    const error = await h.read().catch(e => e);
    expect(error).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'AI项目统计暂不可读取，请稍后重试' });
    expect(error.cause).toBeUndefined(); expect(JSON.stringify(error)).not.toContain('PRIVATE_DRIVER_SQL_TEST_MARKER');
  });
  it('does not pass through arbitrary driver FORBIDDEN errors or invalid query shapes', async () => {
    const h = fixture();
    h.connection.execute.mockRejectedValue(new TRPCError({ code: 'FORBIDDEN', message: 'PRIVATE_DRIVER_SQL_TEST_MARKER' }));
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'AI项目统计暂不可读取，请稍后重试' });
    h.connection.execute.mockResolvedValue([{}] as any);
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
  });
});

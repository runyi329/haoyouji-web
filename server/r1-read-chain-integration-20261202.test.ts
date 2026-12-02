import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Offline execution of selected production AST declarations, not a duplicate implementation.
 * Never imports the application, db, HTTP clients, migration code or schedulers.
 * Explicit selection also prevents unrelated top-level initializers from executing.
 */
const printer = ts.createPrinter({ removeComments: true });
function declarations(file: string, names: string[]): string {
  const source = ts.createSourceFile(file, readFileSync(new URL(file, import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  return names.map(name => {
    const matches = source.statements.filter(statement =>
      ts.isFunctionDeclaration(statement) ? statement.name?.text === name
        : ts.isVariableStatement(statement) && statement.declarationList.declarations.some(declaration =>
          ts.isIdentifier(declaration.name) && declaration.name.text === name));
    if (matches.length !== 1) throw new Error(`Expected one production declaration: ${file}:${name}`);
    const statement = matches[0];
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement)?.filter(modifier =>
      modifier.kind !== ts.SyntaxKind.ExportKeyword && modifier.kind !== ts.SyntaxKind.DefaultKeyword) : undefined;
    const selected = ts.isFunctionDeclaration(statement)
      ? ts.factory.updateFunctionDeclaration(statement, modifiers, statement.asteriskToken, statement.name,
        statement.typeParameters, statement.parameters, statement.type, statement.body)
      : ts.factory.updateVariableStatement(statement as ts.VariableStatement, modifiers,
        ts.factory.updateVariableDeclarationList((statement as ts.VariableStatement).declarationList,
          (statement as ts.VariableStatement).declarationList.declarations.filter(declaration =>
            ts.isIdentifier(declaration.name) && declaration.name.text === name)));
    return printer.printNode(ts.EmitHint.Unspecified, selected, source);
  }).join('\n');
}

type Runtime = Record<string, (...args: any[]) => any>;
function executeSelected(parts: string[], exports: string[], dependencies: Record<string, unknown> = {}): Runtime {
  const result = ts.transpileModule(`${parts.join('\n')}\nreturn { ${exports.join(', ')} };`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  });
  // Function receives only explicit, local mocks and the fake-timer globals.
  // No require/import/process/global object is passed to production declarations.
  return new Function(...Object.keys(dependencies), result.outputText)(...Object.values(dependencies));
}
const stock = (names: string[]) => declarations('./ledger-stock-portfolio.ts', names);
const instruments = (names: string[]) => declarations('../shared/portfolio-instruments.ts', names);
const cacheCode = stock(['MEMBER_STOCK_READ_CACHE_TTL_MS', 'readShortLivedCache']);
const accessCode = stock(['assertStockPresentationReadAccess']);
const guardCode = declarations('./r1-stock-presentation.ts', ['assertR1RawReadAllowed']);
const scopeCode = declarations('../shared/r1-stock-presentation.ts', ['R1_STOCK_CATEGORY_ID']);
const budgetCode = declarations('./read-only-display-budget.ts', ['readWithinDisplayBudget']);
const buildCode = stock(['STOCK_LEDGER_ID', 'EPSILON', 'stockCurrency', 'stockMarket',
  'readLiveUsdtCnyRate', 'readLiveUsdCnyRate', 'mergeLatestQuoteMaps', 'mergeLivePortfolioQuoteMaps',
  'summarizePositionsByCurrency', 'summarizePositionsInCny', 'buildPortfolio']);
const instrumentCode = instruments(['CRYPTO_SYMBOL', 'ASHARE_SYMBOL', 'US_SYMBOL', 'parsePortfolioInstrument',
  'isCryptoPortfolioSymbol', 'portfolioCurrency', 'portfolioMarket', 'portfolioQuantityIsEmpty', 'portfolioCashMultiplier']);
const dtoCode = declarations('./ledger37-return-dto.ts', ['INTERNAL_RULE_KEYS', 'INTERNAL_PENDING_REASONS',
  'projectValue', 'project', 'projectLedger37StockReturnDto']);
const routeCode = stock(['getStockTagPortfolio', 'getStockTagCurrentMarketValue']);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
// Flush only microtasks, without advancing display deadlines.
async function flush() { for (let i = 0; i < 30; i++) await Promise.resolve(); }
const input = (categoryId = 90250) => ({ ledgerId: 37, categoryId, userId: 28 });
const state = (categoryId = 90250, canManage = true, aiEnabled = false) => ({
  categoryName: categoryId === 90250 ? 'R1' : 'Other',
  context: { ledgerId: 37, categoryId, viewerUserId: 28, canManage, aiEnabled },
});
const lot = (id: number, symbol: string) => ({ id, symbol, stockName: symbol, openedEventId: id,
  openedAt: '2026-11-01T00:00:00+08:00', initialQuantity: 2, remainingQuantity: 2, unitCost: 10, note: '' });
const usdQuote = () => ({ pair: 'USD/CNY', rate: 7, stale: false });
const usdtQuote = () => ({ pair: 'USDT/CNY', rate: 7.1, stale: false });
const cryptoQuotes = () => ({ 'CRYPTO:BTC-USDT': { symbol: 'CRYPTO:BTC-USDT', price: 20,
  priceDate: '2026-12-02', updatedAt: '2026-12-02T03:00:00Z', source: 'intraday', providerSource: 'Gate.io' } });

/** The full real build/route/DTO chain; only I/O and the unrelated downside subsystem are fixtures.
 * This is deliberately a no-downside-rule, no-sale, no-crypto-activation fixture.
 */
function chain(options: { categoryId?: number; cryptoFresh?: boolean; fxFresh?: boolean } = {}) {
  const categoryId = options.categoryId ?? 90250;
  const crypto = deferred<Record<string, any>>();
  const usd = deferred<any>();
  const usdt = deferred<any>();
  const exchange = deferred<Record<string, string>>();
  const snapshots = [{ snapshotDate: '2026-12-01', totalPnl: 12, costValue: 100, capturedAt: 'snapshot' },
    { snapshotDate: '2026-11-30', totalPnl: 9, costValue: 100, capturedAt: 'prior' }];
  const execute = vi.fn(async (sql: string, params: number[]) => {
    // Only the real current-market entry point may execute this local SELECT fixture.
    if (!/^\s*SELECT id, accounting_mode\s+FROM ledger_categories/.test(sql)
      || params[0] !== categoryId || params[1] !== 37) throw new Error('Unexpected SQL in offline fixture');
    return [[{ id: categoryId, accounting_mode: 'stock_portfolio' }]];
  });
  const conn = { execute };
  const dependencies = {
    Date, setTimeout, clearTimeout,
    getDbConnection: vi.fn(async () => conn),
    readR1StockPresentationState: vi.fn(async () => state(categoryId)),
    assertStockTagAccess: vi.fn(async () => { throw new Error('Unexpected fallback access path'); }),
    getActiveLots: vi.fn(async () => [lot(1, 'CRYPTO:BTC-USDT'), lot(2, 'AAPL')]),
    readStockLotDownsideRules: vi.fn(async () => []),
    getLatestReferenceQuotes: vi.fn(async () => ({
      // Deliberately stale crypto entries must not substitute for the missing live quote.
      'CRYPTO:BTC-USDT': { price: 999, priceDate: '2026-11-01', updatedAt: '2026-11-01T00:00:00Z' },
      AAPL: { price: 15, priceDate: '2026-12-02', updatedAt: '2026-12-02T03:00:00Z' },
    })),
    getLatestQuotes: vi.fn(async () => ({})),
    getLatestIntradayQuotes: vi.fn(async () => ({})),
    getUsStockExchangeMap: vi.fn(() => exchange.promise),
    getLiveCryptoQuotes: vi.fn(() => options.cryptoFresh ? Promise.resolve(cryptoQuotes()) : crypto.promise),
    getCachedLiveCryptoQuotes: vi.fn((): Record<string, any> => ({})),
    getLiveUsdtCnyQuote: vi.fn(() => options.fxFresh ? Promise.resolve(usdtQuote()) : usdt.promise),
    getLiveStockUsdCnyQuote: vi.fn(() => options.fxFresh ? Promise.resolve(usdQuote()) : usd.promise),
    valueStockLotDownside: vi.fn(({ rawPrice, quantity, entryPrice }: any) => ({
      countedMarketValue: rawPrice === null ? null : rawPrice * quantity,
      countedFloatingPnl: rawPrice === null ? null : (rawPrice - entryPrice) * quantity,
      downsideRule: { privateFixture: true },
    })),
    getSoldLots: vi.fn(async () => []),
    getRealizedPnl: vi.fn(async () => 0), // Known empty sales, NOT a missing-live-PnL fallback.
    isR1StockSaleFxScope: vi.fn((ledgerId: number, id: number) => ledgerId === 37 && id === 90250),
    getLatestDailySnapshots: vi.fn(async () => snapshots),
    getCryptoPortfolioActivationDate: vi.fn(async () => null),
    readRevisionAwareStockCalendar: vi.fn(async () => { throw new Error('Unexpected downside calendar'); }),
    readCryptoPortfolioCalendar: vi.fn(async () => { throw new Error('Unexpected crypto calendar'); }),
    mergeCryptoPortfolioCalendarSnapshots: vi.fn(() => { throw new Error('Unexpected calendar merge'); }),
    getEventHistory: vi.fn(async (): Promise<unknown[]> => []),
  };
  const runtime = executeSelected([instrumentCode, scopeCode, budgetCode, guardCode, accessCode,
    buildCode, dtoCode, routeCode], ['buildPortfolio', 'getStockTagPortfolio', 'getStockTagCurrentMarketValue'], dependencies);
  return { runtime, dependencies, crypto, usd, usdt, exchange, snapshots, execute, categoryId };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T03:00:00Z'));
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('real readShortLivedCache: pending singleflight and completion-based TTL', () => {
  const read = () => executeSelected([cacheCode], ['readShortLivedCache'], { Date }).readShortLivedCache;

  it('keeps the same pending promise for the same key even after several 20s TTL intervals', async () => {
    const cachedRead = read(), cache = new Map(), flight = deferred<string>();
    const loader = vi.fn(() => flight.promise);
    const first = cachedRead(cache, '37:90250:28', loader);
    // Entry must already exist before the loader microtask runs.
    expect(loader).not.toHaveBeenCalled();
    expect(cachedRead(cache, '37:90250:28', loader)).toBe(first);
    await vi.advanceTimersByTimeAsync(60_001);
    expect(cachedRead(cache, '37:90250:28', loader)).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
    flight.resolve('completed');
    expect(await first).toBe('completed');
  });

  it('starts 20s retention after successful completion, with expiry at the exact boundary', async () => {
    const cachedRead = read(), cache = new Map(), flight = deferred<string>();
    const loader = vi.fn().mockImplementationOnce(() => flight.promise).mockResolvedValue('new');
    const first = cachedRead(cache, 'key', loader);
    await vi.advanceTimersByTimeAsync(45_000);
    flight.resolve('old');
    expect(await first).toBe('old');
    const completedAt = Date.now();
    expect(cache.get('key')).toMatchObject({ pending: false, expiresAt: completedAt + 20_000 });
    await vi.advanceTimersByTimeAsync(19_999);
    expect(cachedRead(cache, 'key', loader)).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    const next = cachedRead(cache, 'key', loader);
    expect(next).not.toBe(first);
    expect(await next).toBe('new');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('write-clear prevents old success from resurrecting an empty cache', async () => {
    const cachedRead = read(), cache = new Map(), old = deferred<string>();
    const first = cachedRead(cache, 'key', () => old.promise);
    await flush();
    cache.clear(); // Simulates the cache clear performed after a committed write.
    old.resolve('pre-write');
    expect(await first).toBe('pre-write');
    expect(cache.size).toBe(0);
    expect(await cachedRead(cache, 'key', async () => 'post-write')).toBe('post-write');
  });

  it('old success cannot mark a replacement pending entry ready or extend its expiry', async () => {
    const cachedRead = read(), cache = new Map(), old = deferred<string>(), fresh = deferred<string>();
    const first = cachedRead(cache, 'key', () => old.promise);
    await flush(); cache.clear();
    const second = cachedRead(cache, 'key', () => fresh.promise), replacement = cache.get('key');
    await vi.advanceTimersByTimeAsync(5_000);
    old.resolve('obsolete'); await first;
    expect(cache.get('key')).toBe(replacement);
    expect(replacement).toMatchObject({ pending: true, expiresAt: 0, promise: second });
    fresh.resolve('fresh'); await second;
    const expiresAt = replacement.expiresAt;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(cache.get('key').expiresAt).toBe(expiresAt);
  });

  it('late old success cannot extend the TTL of an already completed replacement', async () => {
    const cachedRead = read(), cache = new Map(), old = deferred<string>();
    const first = cachedRead(cache, 'key', () => old.promise);
    await flush(); cache.clear();
    const second = cachedRead(cache, 'key', async () => 'post-write'); await second;
    const replacement = cache.get('key'), expiresAt = replacement.expiresAt;
    await vi.advanceTimersByTimeAsync(10_000);
    old.resolve('pre-write'); await first;
    expect(cache.get('key')).toBe(replacement);
    expect(replacement.expiresAt).toBe(expiresAt);
    await vi.advanceTimersByTimeAsync(10_000);
    const third = cachedRead(cache, 'key', async () => 'next');
    expect(third).not.toBe(second);
    expect(await third).toBe('next');
  });

  it('a current rejection removes only that key and allows retry (including a synchronous loader throw)', async () => {
    const cachedRead = read(), cache = new Map(), failed = deferred<string>();
    const first = cachedRead(cache, 'failed', () => failed.promise);
    const assertion = expect(first).rejects.toThrow('unavailable');
    const neighbor = cachedRead(cache, 'neighbor', async () => 'untouched'); await neighbor;
    failed.reject(new Error('unavailable')); await assertion;
    expect(cache.has('failed')).toBe(false);
    expect(cache.get('neighbor').promise).toBe(neighbor);
    const sync = cachedRead(cache, 'failed', () => { throw new Error('sync loader failure'); });
    await expect(sync).rejects.toThrow('sync loader failure');
    expect(cache.has('failed')).toBe(false);
    expect(await cachedRead(cache, 'failed', async () => 'retried')).toBe('retried');
  });

  it('an obsolete rejection never deletes the replacement entry', async () => {
    const cachedRead = read(), cache = new Map(), old = deferred<string>(), fresh = deferred<string>();
    const first = cachedRead(cache, 'key', () => old.promise);
    const assertion = expect(first).rejects.toThrow('obsolete error');
    await flush(); cache.clear();
    const second = cachedRead(cache, 'key', () => fresh.promise), replacement = cache.get('key');
    old.reject(new Error('obsolete error')); await assertion;
    expect(cache.get('key')).toBe(replacement);
    expect(cache.get('key').promise).toBe(second);
    fresh.resolve('replacement'); expect(await second).toBe('replacement');
    expect(cache.get('key').pending).toBe(false);
  });
});

describe('real R1 portfolio display chain with isolated I/O', () => {
  it('starts quote, exchange, USD and USDT reads in parallel and returns unknowns exactly at 3s', async () => {
    const h = chain();
    let settled = false;
    const pending = h.runtime.getStockTagPortfolio(input()).then((value: any) => { settled = true; return value; });
    await flush();
    for (const mock of [h.dependencies.getUsStockExchangeMap, h.dependencies.getLiveCryptoQuotes,
      h.dependencies.getLiveUsdtCnyQuote, h.dependencies.getLiveStockUsdCnyQuote]) expect(mock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_999); expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    const result = await pending;
    expect(result.summary).toMatchObject({ positionCount: 2, usdCnyRate: null, usdtCnyRate: null,
      costValue: null, marketValue: null, floatingPnl: null, totalPnl: null, unpricedPositionCount: 1 });
    expect(result.rawSummary).toMatchObject({ costValue: null, marketValue: null, floatingPnl: null, totalPnl: null,
      fxUnavailable: true });
    expect(result.positions.find((position: any) => position.symbol === 'CRYPTO:BTC-USDT')).toMatchObject({
      marketPrice: null, marketValue: null, floatingPnl: null, countedMarketValue: null,
      countedFloatingPnl: null, quoteDate: null, quoteKind: null, hasPrice: false,
    });
    expect(result.positions.find((position: any) => position.symbol === 'AAPL').marketValue).toBe(30);
    expect(result.summary.latestSnapshot).toEqual(h.snapshots[0]);
    expect(vi.getTimerCount()).toBe(0);
    expect(h.execute).not.toHaveBeenCalled(); // The build uses mocked data readers, never SQL.
  });

  it('uses actual completed fresh cache at 3s while the original batch is still pending', async () => {
    const h = chain({ fxFresh: true }); h.exchange.resolve({});
    h.dependencies.getCachedLiveCryptoQuotes.mockReturnValue(cryptoQuotes());
    const pending = h.runtime.getStockTagPortfolio(input());
    await vi.advanceTimersByTimeAsync(3000);
    const result = await pending;
    expect(result.positions[0]).toMatchObject({ hasPrice: true, marketPrice: 20, quoteSource: 'Gate.io' });
    expect(result.summary).toMatchObject({ marketValue: 494, floatingPnl: 212, totalPnl: 212 });
    expect(h.dependencies.getCachedLiveCryptoQuotes).toHaveBeenCalledTimes(1);
    expect(h.dependencies.getCachedLiveCryptoQuotes).toHaveBeenCalledWith(['CRYPTO:BTC-USDT', 'AAPL']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('missing crypto quotes alone stay null, despite valid FX and a stale crypto reference', async () => {
    const h = chain({ fxFresh: true }); h.exchange.resolve({ AAPL: 'NASDAQ' });
    h.dependencies.readR1StockPresentationState.mockResolvedValue(state(90250, false, false));
    const pending = h.runtime.getStockTagPortfolio(input());
    await vi.advanceTimersByTimeAsync(3_000);
    const result = await pending;
    expect(result.summary).toMatchObject({ usdCnyRate: 7, usdtCnyRate: 7.1, costValue: 282,
      marketValue: null, floatingPnl: null, totalPnl: null, unpricedPositionCount: 1 });
    const cryptoSummary = result.summary.currencySummaries.find((row: any) => row.currency === 'USDT');
    expect(cryptoSummary).toMatchObject({ costValue: 20, marketValue: null, floatingPnl: null });
    expect(result.positions[0].lots[0]).not.toHaveProperty('downsideRule');
    expect(result.positions[0].lots[0].marketValue).toBeNull();
    expect(result.positions[0].lots[0].floatingPnl).toBeNull();
  });

  it('missing FX alone leaves original-currency prices known but CNY amounts and FX null', async () => {
    const h = chain({ cryptoFresh: true }); h.exchange.resolve({ AAPL: 'NASDAQ' });
    const pending = h.runtime.getStockTagPortfolio(input());
    await vi.advanceTimersByTimeAsync(3_000);
    const result = await pending;
    expect(result.positions.every((position: any) => position.marketValue !== null)).toBe(true);
    expect(result.summary).toMatchObject({ usdCnyRate: null, usdtCnyRate: null, costValue: null,
      marketValue: null, floatingPnl: null, totalPnl: null, unpricedPositionCount: 0 });
    expect(result.rawSummary.fxUnavailable).toBe(true);
  });

  it('display timeout does not cancel shared reads needed by an unbounded current-market caller', async () => {
    const h = chain();
    const display = h.runtime.getStockTagPortfolio(input());
    let marketSettled = false;
    const market = h.runtime.getStockTagCurrentMarketValue({ ledgerId: 37, categoryId: 90250 })
      .then((value: any) => { marketSettled = true; return value; });
    await vi.advanceTimersByTimeAsync(3_000);
    expect((await display).summary.marketValue).toBeNull();
    expect(marketSettled).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000); expect(marketSettled).toBe(false);
    h.crypto.resolve(cryptoQuotes()); h.usd.resolve(usdQuote()); h.usdt.resolve(usdtQuote());
    h.exchange.resolve({ AAPL: 'NASDAQ' });
    const result = await market;
    expect(result).toMatchObject({ value: 494, priceDate: '2026-12-02', updatedAt: '2026-12-02T03:00:00Z' });
    expect(h.execute).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('non-R1 portfolio reads have no short deadline and preserve late complete evidence', async () => {
    const h = chain({ categoryId: 90251 });
    let settled = false;
    const pending = h.runtime.getStockTagPortfolio(input(90251)).then((value: any) => { settled = true; return value; });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(settled).toBe(false); expect(vi.getTimerCount()).toBe(0);
    h.crypto.resolve(cryptoQuotes()); h.usd.resolve(usdQuote()); h.usdt.resolve(usdtQuote());
    h.exchange.resolve({ AAPL: 'NASDAQ' });
    const result = await pending;
    expect(result.summary).toMatchObject({ costValue: 282, marketValue: 494, floatingPnl: 212, totalPnl: 212 });
  });

  it('stored snapshot/history readers are not cut off or replaced by a display-live fallback', async () => {
    const h = chain({ cryptoFresh: true, fxFresh: true }); h.exchange.resolve({});
    const snapshots = deferred<any[]>(), history = deferred<any[]>();
    h.dependencies.getLatestDailySnapshots.mockImplementation(() => snapshots.promise);
    h.dependencies.getEventHistory.mockImplementation(() => history.promise);
    let settled = false;
    const pending = h.runtime.getStockTagPortfolio(input()).then((value: any) => { settled = true; return value; });
    await vi.advanceTimersByTimeAsync(10_000); expect(settled).toBe(false);
    expect(h.dependencies.getLatestDailySnapshots).toHaveBeenCalledTimes(1);
    snapshots.resolve(h.snapshots); await flush(); expect(settled).toBe(false);
    history.resolve([{ id: 77, type: 'note' }]);
    const result = await pending;
    expect(result.summary.latestSnapshot).toEqual(h.snapshots[0]);
    expect(result.history).toEqual([{ id: 77, type: 'note' }]);
    expect(result.summary.marketValue).toBe(494);
  });
});

describe('real getStockTagPortfolio invocation and permission order', () => {
  function routeHarness() {
    const gate = deferred<any>();
    const buildPortfolio = vi.fn(async () => ({ positions: [], realizedLots: [], summary: { marketValue: null } }));
    const getEventHistory = vi.fn(async () => []);
    const readR1StockPresentationState = vi.fn(() => gate.promise);
    const dependencies = { readR1StockPresentationState, buildPortfolio, getEventHistory,
      assertStockTagAccess: vi.fn(async () => { throw new Error('Unexpected fallback access'); }),
      projectLedger37StockReturnDto: vi.fn((value: any) => value) };
    const runtime = executeSelected([scopeCode, stock(['STOCK_LEDGER_ID']), guardCode, accessCode,
      stock(['getStockTagPortfolio'])], ['getStockTagPortfolio'], dependencies);
    return { gate, runtime, ...dependencies };
  }

  it('awaits authorization, then passes 3000 only for the authorized R1 category', async () => {
    const h = routeHarness(), request = input();
    const pending = h.runtime.getStockTagPortfolio(request);
    await flush();
    expect(h.buildPortfolio).not.toHaveBeenCalled(); expect(h.getEventHistory).not.toHaveBeenCalled();
    h.gate.resolve(state(90250)); await pending;
    expect(h.readR1StockPresentationState).toHaveBeenCalledWith(request);
    expect(h.buildPortfolio).toHaveBeenCalledTimes(1);
    expect(h.buildPortfolio).toHaveBeenCalledWith(90250, 3_000);
    expect(h.getEventHistory).toHaveBeenCalledTimes(1);
    expect(h.getEventHistory).toHaveBeenCalledWith(90250);
  });

  it('passes undefined rather than 3000 for a non-R1 authorized request', async () => {
    const h = routeHarness(), pending = h.runtime.getStockTagPortfolio(input(90251));
    h.gate.resolve(state(90251)); await pending;
    expect(h.buildPortfolio).toHaveBeenCalledTimes(1);
    expect(h.buildPortfolio).toHaveBeenCalledWith(90251, undefined);
    expect(h.getEventHistory).toHaveBeenCalledWith(90251);
  });

  it('a failed access check rejects before any portfolio, history, quote or database work', async () => {
    const h = chain();
    h.dependencies.readR1StockPresentationState.mockRejectedValue(new Error('您无权查看此标签'));
    await expect(h.runtime.getStockTagPortfolio(input())).rejects.toThrow('您无权查看此标签');
    for (const mock of [h.dependencies.getActiveLots, h.dependencies.getEventHistory, h.dependencies.getDbConnection,
      h.dependencies.getLiveCryptoQuotes, h.dependencies.getLiveStockUsdCnyQuote, h.dependencies.getLiveUsdtCnyQuote])
      expect(mock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the real AI raw-read guard blocks members before build/history even after state resolves', async () => {
    const h = routeHarness(), pending = h.runtime.getStockTagPortfolio(input());
    const assertion = expect(pending).rejects.toThrow('R1 AI展示已开启');
    h.gate.resolve(state(90250, false, true)); await assertion;
    expect(h.buildPortfolio).not.toHaveBeenCalled(); expect(h.getEventHistory).not.toHaveBeenCalled();
  });
});

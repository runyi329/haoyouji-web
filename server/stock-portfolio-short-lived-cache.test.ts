import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { isCryptoPortfolioSymbol, portfolioCashMultiplier, portfolioCurrency, portfolioMarket, portfolioQuantityIsEmpty } from '../shared/portfolio-instruments';
import { valueStockLotDownside } from '../shared/stock-lot-downside';
import { stockUserTagOverridesFingerprint } from './shared/stock-user-tag-downside';

// Extract and execute the actual production functions without importing DB, HTTP,
// price-scanner, settlement or scheduler modules. All I/O bindings below are mocks.
const source = readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('ledger-stock-portfolio.ts', source, ts.ScriptTarget.Latest, true);
function functionSource(name: string): string {
  const node = ast.statements.find((item): item is ts.FunctionDeclaration => ts.isFunctionDeclaration(item) && item.name?.text === name);
  if (!node) throw new Error(`Missing production function: ${name}`);
  return node.getText(ast).replace(/^export\s+/, '');
}
function evaluate<T>(names: string[], bindings: Record<string, unknown> = {}, prefix = ''): T {
  const { outputText, diagnostics } = ts.transpileModule(`${prefix}\n${names.map(functionSource).join('\n')}\n({ ${names.join(', ')} });`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None }, reportDiagnostics: true,
  });
  expect(diagnostics?.filter(item => item.category === ts.DiagnosticCategory.Error)).toEqual([]);
  // Bind host Date/Promise so fake clocks and promise identity work across the VM.
  return runInNewContext(outputText, { Date, Promise, Error, queueMicrotask,
    // 标签结果缓存的新增绑定：抽取源码时提供同形状的内存实现。
    tagPortfolioResultCache: new Map(), inflightTagPortfolio: new Map(), recentTagPortfolioLoaders: new Map(),
    ...bindings }, { timeout: 1_000 }) as T;
}

type CacheEntry<T> = { expiresAt: number; pending: boolean; promise: Promise<T> };
type CacheRead = <T>(cache: Map<string, CacheEntry<T>>, key: string, load: () => Promise<T>) => Promise<T>;
type CacheRuntime = {
  readShortLivedCache: CacheRead;
  invalidateMemberStockReadCaches: () => void;
  memberPortfolioReadCache: Map<string, CacheEntry<any>>;
  memberOverviewReadCache: Map<string, CacheEntry<any[]>>;
  [key: string]: any;
};
function cacheRuntime(extraNames: string[] = [], bindings: Record<string, unknown> = {}): CacheRuntime {
  const memberPortfolioReadCache = new Map<string, CacheEntry<any>>();
  const memberOverviewReadCache = new Map<string, CacheEntry<any[]>>();
  const ttl = ast.statements.find(item => ts.isVariableStatement(item)
    && item.declarationList.declarations.some(declaration => declaration.name.getText(ast) === 'MEMBER_STOCK_READ_CACHE_TTL_MS'));
  if (!ttl) throw new Error('Missing production short-cache TTL');
  const runtime = evaluate<{ readShortLivedCache: CacheRead; invalidateMemberStockReadCaches: () => void; [key: string]: any }>(
    ['readShortLivedCache', 'invalidateMemberStockReadCaches', ...extraNames], {
      memberPortfolioReadCache, memberOverviewReadCache,
      downsideEvidenceReadCache: { clear: vi.fn() }, downsideResolvedReadCache: { clear: vi.fn() },
      revisionAwareCalendarReadCache: { clear: vi.fn() }, invalidateCryptoPortfolioDerivedReadCaches: vi.fn(),
      STOCK_LEDGER_ID: 37, stockUserTagOverridesFingerprint, ...bindings,
    }, ttl.getText(ast),
  );
  return { ...runtime, memberPortfolioReadCache, memberOverviewReadCache };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

afterEach(() => vi.useRealTimers());
describe('member short-lived portfolio cache lifecycle (offline production extraction)', () => {
  it('28s pending request stays singleflight beyond 20s; successful completion gets a full 20s TTL', async () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const runtime = cacheRuntime(), cache = runtime.memberPortfolioReadCache, job = deferred<object>();
    const load = vi.fn(() => job.promise), value = { unpricedPositionCount: 8, marketValue: null };
    const first = runtime.readShortLivedCache(cache, '81:28:override-v1', load);
    await Promise.resolve();
    for (const at of [20_000, 20_001, 27_999, 28_000]) {
      vi.setSystemTime(at);
      for (let i = 0; i < 20; i++) expect(runtime.readShortLivedCache(cache, '81:28:override-v1', load)).toBe(first);
    }
    expect(load).toHaveBeenCalledTimes(1);
    job.resolve(value); expect(await first).toBe(value);
    expect(cache.get('81:28:override-v1')).toMatchObject({ pending: false, expiresAt: 28_000 + 20_000 });
    vi.setSystemTime(28_000 + 20_000 - 1);
    expect(runtime.readShortLivedCache(cache, '81:28:override-v1', load)).toBe(first);
    vi.setSystemTime(28_000 + 20_000);
    const refresh = vi.fn(async () => ({ unpricedPositionCount: 0 }));
    const next = runtime.readShortLivedCache(cache, '81:28:override-v1', refresh);
    expect(next).not.toBe(first); await next; expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('entry exists before loader starts, including synchronous reentry', async () => {
    const runtime = cacheRuntime(), cache = runtime.memberPortfolioReadCache;
    let reentered: Promise<number> | undefined;
    const load = vi.fn(() => {
      reentered = runtime.readShortLivedCache(cache, '81:28', load);
      return Promise.resolve(7);
    });
    const first = runtime.readShortLivedCache(cache, '81:28', load);
    expect(load).not.toHaveBeenCalled();
    expect(await first).toBe(7); expect(reentered).toBe(first); expect(load).toHaveBeenCalledTimes(1);
  });

  it.each(['async rejection', 'synchronous throw'])('%s evicts the failed entry and allows retry', async mode => {
    const runtime = cacheRuntime(), cache = runtime.memberPortfolioReadCache;
    const load = vi.fn(() => {
      if (mode === 'synchronous throw') throw new Error('retry');
      return Promise.reject(new Error('retry'));
    });
    await expect(runtime.readShortLivedCache(cache, '81:28', load)).rejects.toThrow('retry');
    expect(cache.has('81:28')).toBe(false);
    expect(await runtime.readShortLivedCache(cache, '81:28', async () => 9)).toBe(9);
  });

  it('write invalidation clears both maps; old success cannot repopulate cleared cache', async () => {
    const runtime = cacheRuntime(), job = deferred<number>();
    const old = runtime.readShortLivedCache(runtime.memberPortfolioReadCache, '81:28', () => job.promise);
    const overview = runtime.readShortLivedCache(runtime.memberOverviewReadCache, '37:28', async () => []);
    await overview;
    runtime.invalidateMemberStockReadCaches();
    expect(runtime.memberPortfolioReadCache.size).toBe(0); expect(runtime.memberOverviewReadCache.size).toBe(0);
    job.resolve(1); await old;
    expect(runtime.memberPortfolioReadCache.size).toBe(0); expect(runtime.memberOverviewReadCache.size).toBe(0);
  });

  it.each(['success', 'failure'])('obsolete %s cannot alter or delete a newer pending entry', async outcome => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const runtime = cacheRuntime(), cache = runtime.memberPortfolioReadCache, oldJob = deferred<number>(), newJob = deferred<number>();
    const old = runtime.readShortLivedCache(cache, '81:28', () => oldJob.promise);
    const oldEntry = cache.get('81:28');
    const oldOutcome = old.catch(() => undefined);
    await Promise.resolve(); runtime.invalidateMemberStockReadCaches();
    const next = runtime.readShortLivedCache(cache, '81:28', () => newJob.promise), newEntry = cache.get('81:28');
    await Promise.resolve(); vi.setSystemTime(28_000);
    if (outcome === 'success') oldJob.resolve(1); else oldJob.reject(new Error('obsolete'));
    await oldOutcome;
    expect(cache.get('81:28')).toBe(newEntry);
    expect(newEntry).toMatchObject({ pending: true, expiresAt: 0 });
    expect(oldEntry).toMatchObject({ pending: true, expiresAt: 0 });
    expect(runtime.readShortLivedCache(cache, '81:28', async () => 99)).toBe(next);
    newJob.resolve(2); expect(await next).toBe(2);
    expect(newEntry).toMatchObject({ pending: false, expiresAt: 28_000 + 20_000 });
  });

  it('old success after replacement completes cannot extend the replacement TTL', async () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const runtime = cacheRuntime(), cache = runtime.memberPortfolioReadCache, job = deferred<number>();
    const old = runtime.readShortLivedCache(cache, '81:28', () => job.promise);
    await Promise.resolve(); runtime.invalidateMemberStockReadCaches();
    vi.setSystemTime(1_000);
    const next = runtime.readShortLivedCache(cache, '81:28', async () => 2); await next;
    const nextEntry = cache.get('81:28');
    vi.setSystemTime(28_000); job.resolve(1); await old;
    expect(cache.get('81:28')).toBe(nextEntry); expect(nextEntry?.expiresAt).toBe(1_000 + 20_000);
    expect(runtime.readShortLivedCache(cache, '81:28', async () => 3)).not.toBe(next);
  });

  it('actual member wrapper preserves category/user/override fingerprints and reads overrides outside cache', async () => {
    const conn = {}, overrides = vi.fn(async () => []), build = vi.fn(async (...scope: unknown[]) => ({ scope }));
    const runtime = cacheRuntime(['getCachedMemberStockPortfolio'], {
      getDbConnection: vi.fn(async () => conn), readUserTagDownsideOverrides: overrides, buildMemberStockPortfolio: build,
    });
    const read = runtime.getCachedMemberStockPortfolio as (categoryId: number, userId: number, known?: any[]) => Promise<any>;
    const first = await read(81, 28);
    expect(await read(81, 28)).toBe(first); expect(overrides).toHaveBeenCalledTimes(2); expect(build).toHaveBeenCalledTimes(1);
    expect(await read(82, 28)).not.toBe(first); expect(await read(81, 29)).not.toBe(first);
    const changed = [{ ledgerId: 37, categoryId: 81, targetUserId: 28, version: 1, mode: 'exempt',
      createdAt: '2026-11-30T01:00:00.000Z', actorUserId: 28 }];
    expect(await read(81, 28, changed)).not.toBe(first); expect(build).toHaveBeenCalledTimes(4);
    expect(Array.from(runtime.memberPortfolioReadCache.keys())).toEqual([
      '81:28:[]', '82:28:[]', '81:29:[]', '81:28:[[37,81,28,1,"exempt"]]',
    ]);
    expect(build).toHaveBeenCalledWith(81, 28, changed, conn);
    const memberBuilder = functionSource('buildMemberStockPortfolio');
    expect(memberBuilder).toContain('readConnection ?? await getDbConnection()');
    expect(memberBuilder).not.toContain('readShortLivedCache');
    expect(memberBuilder).not.toContain('getCachedMemberStockPortfolio');
  });

  it('overview rechecks visibility on every cached read and isolates role/viewing scopes', async () => {
    let hidden = false;
    const build = vi.fn(async () => [{ categoryId: 81 }]), permissions = vi.fn(async () => {
      if (hidden) throw new Error('您无权查看此标签');
      return {};
    });
    const runtime = cacheRuntime(['getMyStockTagOverview'], {
      getDbConnection: vi.fn(async () => ({})), readUserTagDownsideOverrides: vi.fn(async () => []),
      getLedger37PresentationContext: vi.fn(async () => ({ aiEnabled: false, canManage: false })),
      buildMyStockTagOverview: build, readR1StockPresentationState: permissions,
      projectLedger37StockReturnDto: (value: unknown) => value,
    });
    const input = { ledgerId: 37, userId: 28 };
    expect(await runtime.getMyStockTagOverview(input)).toEqual([{ categoryId: 81 }]);
    hidden = true;
    expect(await runtime.getMyStockTagOverview(input)).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1); expect(permissions).toHaveBeenCalledTimes(2);
    hidden = false;
    await runtime.getMyStockTagOverview({ ...input, systemRole: 'admin' });
    await runtime.getMyStockTagOverview({ ...input, isViewingAs: true });
    expect(build).toHaveBeenCalledTimes(3);
    expect(Array.from(runtime.memberOverviewReadCache.keys())).toEqual(['37:28:::[]', '37:28:admin::[]', '37:28::viewing:[]']);
  });
});

function portfolioRuntime(usdQuote: unknown, usdFails = false) {
  const delay = <T>(value: T, ms: number) => new Promise<T>(resolve => setTimeout(() => resolve(value), ms));
  const cryptoSymbols = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'ADA', 'DOT', 'LTC'].map(asset => `CRYPTO:${asset}-USDT`);
  const allLots = ['600000.SH', 'AAPL', ...cryptoSymbols].map((symbol, i) => ({
    id: i + 1, symbol, stockName: symbol, remainingQuantity: 2, initialQuantity: 2, unitCost: 10,
    openedAt: '2026-11-20T10:00:00+08:00', openedEventId: i + 1, note: '',
  }));
  const quotes = Object.fromEntries(allLots.map(lot => [lot.symbol, {
    symbol: lot.symbol, price: 12, priceDate: '2026-11-30', updatedAt: '2026-11-30T10:00:00+08:00',
  }]));
  const usd = vi.fn(() => usdFails ? Promise.reject(new Error('offline FX failure')) : delay(usdQuote, 5_000));
  const usdt = vi.fn(() => delay({ pair: 'USDT/CNY', stale: false, rate: 6 }, 3_000));
  const crypto = vi.fn(() => delay({}, 28_000)), sold = vi.fn(() => delay([], 1_000));
  const realized = vi.fn(async () => 5);
  const runtime = evaluate<{ buildPortfolio: (categoryId: number) => Promise<any> }>([
    'buildPortfolio', 'readLiveUsdCnyRate', 'readLiveUsdtCnyRate', 'mergeLatestQuoteMaps',
    'mergeLivePortfolioQuoteMaps', 'summarizePositionsByCurrency', 'summarizePositionsInCny',
  ], {
    STOCK_LEDGER_ID: 37, EPSILON: 0.00000001,
    getActiveLots: vi.fn(async () => allLots), getDbConnection: vi.fn(async () => ({})),
    readStockLotDownsideRules: vi.fn(async () => []),
    getLatestReferenceQuotes: vi.fn(async () => quotes), getLatestQuotes: vi.fn(async () => ({})),
    getLatestIntradayQuotes: vi.fn(async () => ({})), getUsStockExchangeMap: vi.fn(async () => ({ AAPL: 'NASDAQ' })),
    getLiveCryptoQuotes: crypto, getLiveUsdtCnyQuote: usdt, getLiveStockUsdCnyQuote: usd,
    getSoldLots: sold, getRealizedPnl: realized, getLatestDailySnapshots: vi.fn(async () => []),
    getCryptoPortfolioActivationDate: vi.fn(async () => null),
    readRevisionAwareStockCalendar: vi.fn(() => { throw new Error('Unexpected calendar rebuild'); }),
    isCryptoPortfolioSymbol, portfolioCashMultiplier, portfolioQuantityIsEmpty,
    stockCurrency: portfolioCurrency, stockMarket: portfolioMarket, valueStockLotDownside,
    isR1StockSaleFxScope: () => true,
  });
  return { ...runtime, usd, usdt, crypto, sold, realized };
}

describe('buildPortfolio independent USD/CNY overlap (offline production extraction)', () => {
  it('starts USD with the 28s quote phase, fetches once and reuses the exact result in this build', async () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const runtime = portfolioRuntime({ pair: 'USD/CNY', stale: false, rate: 7 });
    const resultPromise = runtime.buildPortfolio(81);
    await vi.advanceTimersByTimeAsync(0);
    expect(runtime.crypto).toHaveBeenCalledTimes(1); expect(runtime.usd).toHaveBeenCalledTimes(1);
    expect(runtime.usdt).toHaveBeenCalledTimes(1); expect(runtime.sold).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(28_000);
    expect(runtime.sold).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_000);
    const result = await resultPromise;
    expect(Date.now()).toBe(28_000 + 1_000);
    expect(runtime.usd).toHaveBeenCalledTimes(1); expect(runtime.realized).toHaveBeenCalledWith(81, 7, 6);
    expect(result.summary).toMatchObject({ usdCnyRate: 7, usdtCnyRate: 6, positionCount: 10, unpricedPositionCount: 8,
      marketValue: null, floatingPnl: null, totalPnl: null, costValue: 20 + 20 * 7 + 8 * 20 * 6 });
    expect(result.positions.filter((position: any) => position.market === 'CRYPTO')).toHaveLength(8);
    for (const position of result.positions.filter((row: any) => row.market === 'CRYPTO')) {
      expect(position).toMatchObject({ marketPrice: null, marketValue: null, floatingPnl: null, hasPrice: false });
    }
    expect(result.positions.find((row: any) => row.symbol === 'AAPL')).toMatchObject({ marketPrice: 12, hasPrice: true });
  });

  it.each([
    ['stale', { pair: 'USD/CNY', stale: true, rate: 7 }, false],
    ['wrong pair', { pair: 'USDT/CNY', stale: false, rate: 7 }, false],
    ['failed', null, true],
  ])('%s USD quote stays unavailable and never borrows the valid USDT rate', async (_label, quote, fails) => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const runtime = portfolioRuntime(quote, fails), resultPromise = runtime.buildPortfolio(81);
    await vi.advanceTimersByTimeAsync(28_000 + 1_000);
    const result = await resultPromise;
    expect(runtime.usd).toHaveBeenCalledTimes(1); expect(runtime.realized).toHaveBeenCalledWith(81, 0, 6);
    expect(result.summary).toMatchObject({ usdCnyRate: null, usdtCnyRate: 6, costValue: null,
      marketValue: null, floatingPnl: null, totalPnl: null, unpricedPositionCount: 8 });
  });
});

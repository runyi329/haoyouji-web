import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Fail closed if a read accidentally reaches business storage or scheduled work.
vi.mock('./db', () => ({
  getDbConnection: () => { throw new Error('DB forbidden'); },
  getLedgerDb: () => { throw new Error('DB forbidden'); },
}));
const journal = vi.hoisted(() => ({ hasLedger52T0PendingOrders: vi.fn(() => false), scanLedger52T0PendingOrders: vi.fn() }));
vi.mock('./ledger52-t0-journal', () => journal);
vi.mock('./usdt-cny-rate', () => ({ getLiveUsdtCnyQuote: vi.fn(), peekUsdtCnyQuote: () => null }));

const NOW = Date.parse('2026-12-02T03:00:00Z');
const gatePair = (base: string) => ({ id: `${base}_USDT`, base, base_name: base,
  quote: 'USDT', type: 'normal', trade_status: 'tradable' });
const htxPair = (base: string) => ({ 'base-currency': base.toLowerCase(), 'quote-currency': 'usdt',
  symbol: `${base.toLowerCase()}usdt`, state: 'online', 'api-trading': 'enabled' });
const gateTick = (url: URL) => [{ currency_pair: url.searchParams.get('currency_pair'), last: '17' }];
const htxTick = (url: URL) => ({ status: 'ok', ch: `market.${url.searchParams.get('symbol')}.detail.merged`,
  ts: Date.now(), tick: { close: 19 } });
const hang = (signal: AbortSignal) => new Promise<never>((_, reject) => {
  if (signal.aborted) reject(signal.reason);
  else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
});
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
let provider: typeof import('./crypto-spot-quote-cache');
let portfolio: typeof import('./crypto-portfolio-quotes');
let scanner: typeof import('./price-scanner');
let network: ReturnType<typeof vi.fn>;
let handler: (url: URL, signal: AbortSignal) => unknown | Promise<unknown>;
let budgets: Array<{ at: number; ms: number }>;
let abortTimers: Map<AbortSignal, ReturnType<typeof setTimeout>>;
const priceCalls = () => network.mock.calls.filter(([url]) => /\/tickers\?|\/market\/detail\/merged\?/.test(String(url)));
const clearAbortTimer = (signal: AbortSignal) => {
  clearTimeout(abortTimers.get(signal));
  abortTimers.delete(signal);
};

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  journal.hasLedger52T0PendingOrders.mockClear();
  journal.scanLedger52T0PendingOrders.mockClear();
  budgets = [];
  abortTimers = new Map();
  // Native AbortSignal.timeout uses real time; this fixture models fetch + body
  // cancellation with deterministic virtual time and never accesses the network.
  vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
    budgets.push({ at: Date.now() - NOW, ms });
    const controller = new AbortController();
    abortTimers.set(controller.signal, setTimeout(() => controller.abort(new Error('fixture request timeout')), ms));
    return controller.signal;
  });
  handler = (url, signal) => {
    if (url.pathname.endsWith('/currency_pairs')) return [gatePair('FIL')];
    if (url.pathname === '/v1/common/symbols') return { status: 'ok', data: [] };
    if (url.pathname.endsWith('/tickers')) return gateTick(url);
    if (url.pathname === '/market/detail/merged') return htxTick(url);
    throw new Error(`unexpected fixture URL ${url}`);
  };
  network = vi.fn(async (input: string, options: { signal: AbortSignal }) => {
    const signal = options.signal;
    try {
      const data = await handler(new URL(input), signal);
      return { ok: true, status: 200, json: async () => { clearAbortTimer(signal); return data; } };
    } catch (error) { clearAbortTimer(signal); throw error; }
  });
  vi.stubGlobal('fetch', network);
  provider = await import('./crypto-spot-quote-cache');
  portfolio = await import('./crypto-portfolio-quotes');
  scanner = await import('./price-scanner');
  expect(network).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
afterEach(() => {
  expect(journal.scanLedger52T0PendingOrders).not.toHaveBeenCalled();
  vi.clearAllTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const expectDrained = () => {
  expect(provider.getUnifiedCryptoSpotQuoteCacheStatus()).toMatchObject({ activeRequests: 0, pendingRequests: 0, quoteFlights: 0 });
  expect(vi.getTimerCount()).toBe(0);
};

describe('shared quote read budgets restored from 56aa, 20261202', () => {
  it('37 + 52 ensure + shared callers return a verified Gate quote without waiting for a hung HTX catalogue', async () => {
    const previous = handler;
    handler = (url, signal) => url.pathname === '/v1/common/symbols' ? hang(signal) : previous(url, signal);
    let completed = false;
    const all = Promise.all([
      portfolio.fetchCryptoPortfolioQuotes(['CRYPTO:FIL-USDT']),
      scanner.ensureCryptoSpotPrices(['FIL', 'FIL']),
      provider.getUnifiedCryptoSpotQuotes(['FIL'], { force: true }),
    ]).then(results => { completed = true; return results; });
    await vi.advanceTimersByTimeAsync(1);
    expect(completed).toBe(true);
    const [r1, , shared] = await all;
    expect(r1['CRYPTO:FIL-USDT']).toMatchObject({ price: 17, source: 'Gate.io', updatedAt: new Date(NOW).toISOString() });
    expect(shared.FIL.updatedAt).toBe(r1['CRYPTO:FIL-USDT'].updatedAt);
    expect(scanner.getLatestPrice('FIL')).toBe(17);
    expect(scanner.getAllLatestPrices().FIL.updatedAt).toBe(shared.FIL.updatedAt);
    expect(provider.getUnifiedCryptoSpotQuoteCacheStatus().directory.htx.inFlight).toBe(true);
    await scanner.ensureCryptoSpotPrices(['FIL']);
    expect((await portfolio.fetchCryptoPortfolioQuotes(['CRYPTO:FIL-USDT']))['CRYPTO:FIL-USDT'].updatedAt).toBe(shared.FIL.updatedAt);
    expect(priceCalls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(12_000);
    expectDrained();
  });

  it('a verified HTX source returns to 37 and 52 while Gate catalogue is hung, preserving HTX ts', async () => {
    handler = (url, signal) => {
      if (url.pathname.endsWith('/currency_pairs')) return hang(signal);
      if (url.pathname === '/v1/common/symbols') return { status: 'ok', data: [htxPair('FIL')] };
      return { ...htxTick(url), ts: NOW - 1_000 };
    };
    let completed = false;
    const all = Promise.all([scanner.ensureCryptoSpotPrices(['FIL']), portfolio.fetchCryptoPortfolioQuotes(['CRYPTO:FIL-USDT'])])
      .then(results => { completed = true; return results; });
    await vi.advanceTimersByTimeAsync(1);
    expect(completed).toBe(true);
    const [, r1] = await all;
    expect(r1['CRYPTO:FIL-USDT']).toMatchObject({ source: 'HTX', price: 19, updatedAt: new Date(NOW - 1_000).toISOString() });
    expect(scanner.getAllLatestPrices().FIL.updatedAt).toBe(new Date(NOW - 1_000).toISOString());
    expect(priceCalls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(12_000);
    expectDrained();
  });

  it('queue residence reduces HTTP budget instead of giving an admitted ticker another three seconds', async () => {
    const bases = Array.from({ length: 9 }, (_, i) => `Q${i}`);
    const previous = handler;
    handler = (url, signal) => url.pathname.endsWith('/currency_pairs') ? bases.map(gatePair) : previous(url, signal);
    await provider.getUnifiedCryptoSpotDirectory();
    budgets.length = 0;
    handler = async (url, signal) => {
      const base = url.searchParams.get('currency_pair')!.split('_')[0];
      if (base === 'Q0') { await delay(2_000); return gateTick(url); }
      return hang(signal);
    };
    let completed = false;
    const pending = provider.getUnifiedCryptoSpotQuotes(bases).then(result => { completed = true; return result; });
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.getUnifiedCryptoSpotQuoteCacheStatus()).toMatchObject({ activeRequests: 8, pendingRequests: 1 });
    await vi.advanceTimersByTimeAsync(1_999);
    expect(budgets.at(-1)).toEqual({ at: 2_000, ms: 1_000 });
    expect(priceCalls()).toHaveLength(9);
    await vi.advanceTimersByTimeAsync(999);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ Q0: { price: 17 } });
    expect(completed).toBe(true);
    expectDrained();
  });

  it('217 warm-directory demands and overlapping force followers exhaust both source budgets in six seconds, not queue waves', async () => {
    const bases = Array.from({ length: 217 }, (_, i) => `Q${i}`);
    handler = url => url.pathname.endsWith('/currency_pairs') ? bases.map(gatePair) : { status: 'ok', data: bases.map(htxPair) };
    await provider.getUnifiedCryptoSpotDirectory();
    handler = (_url, signal) => hang(signal);
    let completed = false;
    const pending = Promise.all([
      provider.getUnifiedCryptoSpotQuotes(bases),
      provider.getUnifiedCryptoSpotQuotes(bases, { force: true }),
      portfolio.fetchCryptoPortfolioQuotes(bases.map(base => `CRYPTO:${base}-USDT`)),
    ]).then(result => { completed = true; return result; });
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.getUnifiedCryptoSpotQuoteCacheStatus()).toMatchObject({ activeRequests: 8, pendingRequests: 209, quoteFlights: 217 });
    await vi.advanceTimersByTimeAsync(5_998);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual([{}, {}, {}]);
    expect(priceCalls()).toHaveLength(16); // Eight active requests per source; expired waiters never start HTTP.
    expectDrained();
  });

  it('cold catalogue latency plus Gate-to-HTX fallback remains finite for 37 and 52 new-coin demand', async () => {
    handler = async (url, signal) => {
      if (url.pathname.endsWith('/currency_pairs')) { await delay(11_999); return [gatePair('FIL')]; }
      if (url.pathname === '/v1/common/symbols') { await delay(11_999); return { status: 'ok', data: [htxPair('FIL')] }; }
      return hang(signal);
    };
    let completed = false;
    const pending = Promise.all([
      scanner.ensureCryptoSpotPrices(['FIL']),
      portfolio.fetchCryptoPortfolioQuotes(['CRYPTO:FIL-USDT']),
      provider.getUnifiedCryptoSpotQuotes(['FIL'], { force: true }),
    ]).then(result => { completed = true; return result; });
    await vi.advanceTimersByTimeAsync(11_998);
    expect(priceCalls()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual([undefined, {}, {}]);
    expect(priceCalls()).toHaveLength(2);
    expect(scanner.getLatestPrice('FIL')).toBeNull();
    expect(provider.getUnifiedCryptoSpotQuoteHealth('FIL')).toMatchObject({ stale: true, consecutiveFailures: 1 });
    expectDrained();
  });

  it('timeout invalidates an earlier success instead of publishing it as fresh to 37 or 52', async () => {
    await scanner.ensureCryptoSpotPrices(['FIL']);
    const sampledAt = scanner.getAllLatestPrices().FIL.updatedAt;
    await vi.advanceTimersByTimeAsync(2_500);
    handler = (_url, signal) => hang(signal);
    const pending = Promise.all([scanner.ensureCryptoSpotPrices(['FIL']), portfolio.fetchCryptoPortfolioQuotes(['CRYPTO:FIL-USDT'])]);
    await vi.advanceTimersByTimeAsync(3_000);
    const [scanResult, portfolioResult] = await pending;
    expect(scanResult).toBeUndefined();
    expect(portfolioResult['CRYPTO:FIL-USDT']).toMatchObject({ price: 17, stale: true });
    expect(scanner.getLatestPrice('FIL')).toBe(17);
    expect(scanner.getAllLatestPrices().FIL.price).toBe(17);
    expect(provider.peekUnifiedCryptoSpotQuote('FIL')).toBeNull();
    expect(provider.getUnifiedCryptoSpotQuoteHealth('FIL')).toMatchObject({ stale: true, lastSuccessAt: sampledAt });
    expectDrained();
  });
});

describe('unchanged directory retry and legacy compatibility wait boundaries', () => {
  it('an early failed HTX directory can retry at fifteen seconds after cold Gate and ticker timeout, but still returns finite', async () => {
    let htxDirectories = 0;
    handler = async (url, signal) => {
      if (url.pathname.endsWith('/currency_pairs')) { await delay(12_000); return [gatePair('FIL')]; }
      if (url.pathname === '/v1/common/symbols') {
        htxDirectories += 1;
        if (htxDirectories === 1) throw new Error('early HTX directory failure');
        return hang(signal);
      }
      return hang(signal);
    };
    let completed = false;
    const pending = Promise.all([scanner.ensureCryptoSpotPrices(['FIL']), portfolio.fetchCryptoPortfolioQuotes(['CRYPTO:FIL-USDT'])])
      .then(result => { completed = true; return result; });
    await vi.advanceTimersByTimeAsync(14_999);
    expect(htxDirectories).toBe(1);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(htxDirectories).toBe(2);
    expect(budgets.at(-1)).toEqual({ at: 15_000, ms: 12_000 });
    expect(provider.getUnifiedCryptoSpotQuoteCacheStatus().directory.htx.inFlight).toBe(true);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await pending).toEqual([undefined, {}]);
    expect(priceCalls()).toHaveLength(1);
    expect(scanner.getLatestPrice('FIL')).toBeNull();
    expectDrained();
  });

  it('52 legacy BTC can additionally await its unchanged two-second OKX compatibility fallback after the shared six seconds', async () => {
    handler = url => url.pathname.endsWith('/currency_pairs') ? [gatePair('BTC')] : { status: 'ok', data: [htxPair('BTC')] };
    await provider.getUnifiedCryptoSpotDirectory();
    handler = (_url, signal) => hang(signal);
    let completed = false;
    const pending = scanner.ensureCryptoSpotPrices(['BTC']).then(() => { completed = true; });
    await vi.advanceTimersByTimeAsync(6_000);
    expect(completed).toBe(false);
    expect(network.mock.calls.filter(([url]) => String(url).includes('www.okx.com/api/v5/market/ticker'))).toHaveLength(1);
    expect(budgets.at(-1)).toEqual({ at: 6_000, ms: 2_000 });
    await vi.advanceTimersByTimeAsync(2_000);
    await pending;
    expect(completed).toBe(true);
    expect(scanner.getLatestPrice('BTC')).toBeNull();
    expect(scanner.getAllLatestPrices().BTC).toBeUndefined();
    expect(provider.peekUnifiedCryptoSpotQuote('BTC')).toBeNull();
    expectDrained();
  });
});

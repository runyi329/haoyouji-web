import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isCryptoPortfolioSymbol } from '../shared/portfolio-instruments';
import { readWithinDisplayBudget } from './read-only-display-budget';

// Execute selected actual production declarations only: no application imports,
// DB connections, HTTP, schedulers, financial writes or historical publications.
function selected(source: string, names: string[]) {
  const ast = ts.createSourceFile('actual.ts', source, ts.ScriptTarget.Latest, true);
  return names.map(name => {
    const node = ast.statements.find(node => ts.isFunctionDeclaration(node) ? node.name?.text === name
      : ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText(ast) === name));
    if (!node) throw new Error(`Missing actual declaration ${name}`);
    return node.getText(ast).replace(/^export\s+/, '');
  }).join('\n');
}
function runtime(source: string, names: string[], output: string[], dependencies: Record<string, unknown>) {
  const code = ts.transpileModule(`${selected(source, names)}; return {${output.join(',')}};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function(...Object.keys(dependencies), code)(...Object.values(dependencies));
}
function deferred<T>() { let resolve!: (v: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; }
const providerSource = readFileSync(new URL('./crypto-spot-quote-cache.ts', import.meta.url), 'utf8');
const stockSource = readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
const oldProviderSource = execFileSync('git', ['show', 'd7c9680caae3bc516ff5ac10c52cb280dfffefbb:server/crypto-spot-quote-cache.ts'], { encoding: 'utf8' });
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T06:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('actual bounded shared queue: regression vs deployed d7c9680ca', () => {
  async function waves(source: string, old: boolean) {
    let active = 0, peak = 0;
    const budgets: number[] = [];
    const fetch = vi.fn(async () => {
      active++; peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 2200)); active--;
      return { ok: true, json: async () => ({ price: 17 }) };
    });
    const names = ['REQUEST_TIMEOUT_MS', 'MAX_CONCURRENT_REQUESTS', 'MAX_PENDING_REQUESTS', 'activeRequests', 'requestWaiters', 'fetchJson'];
    if (!old) names.push('REQUEST_QUEUE_TIMEOUT_MS');
    const r = runtime(source, names, ['fetchJson'], { Date, setTimeout, clearTimeout, fetch,
      AbortSignal: { timeout: (ms: number) => { budgets.push(ms); return new AbortController().signal; } } });
    const all = Promise.allSettled(Array.from({ length: 24 }, (_, i) => r.fetchJson(`offline:${i}`)));
    await vi.advanceTimersByTimeAsync(7000);
    return { results: await all, peak, calls: fetch.mock.calls.length, budgets };
  }
  it('deployed version loses 16/24 healthy slow quotes solely to shared admission time', async () => {
    const r = await waves(oldProviderSource, true);
    expect(r.results.filter(x => x.status === 'fulfilled')).toHaveLength(8);
    expect(r.results.filter(x => x.status === 'rejected')).toHaveLength(16);
    expect(r.peak).toBe(8);
    expect(r.budgets).toContain(800); // wave 2 got only 0.8s HTTP time after 2.2s queue.
  });
  it('repair admits all 3 waves with independent full 3s HTTP budgets, still max 8 requests', async () => {
    const r = await waves(providerSource, false);
    expect(r.results.every(x => x.status === 'fulfilled')).toBe(true);
    expect(r.calls).toBe(24); expect(r.peak).toBe(8);
    expect(r.budgets).toEqual(Array(24).fill(3000));
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('actual per-symbol R1 crypto live read', () => {
  function harness() {
    const fast = deferred<Record<string, any>>(), slow = deferred<Record<string, any>>();
    const cache = new Map<string, any>();
    const fetchCryptoPortfolioQuotes = vi.fn((symbols: string[]) => symbols[0].includes('UNI') ? fast.promise : slow.promise);
    const r = runtime(stockSource, ['liveCryptoQuoteFlights', 'CRYPTO_LIVE_QUOTE_MAX_AGE_MS', 'CRYPTO_LIVE_QUOTE_TIMEOUT_MS',
      'toIso', 'toBeijingWallClockIso', 'freshCryptoQuote', 'getCachedLiveCryptoQuotes', 'getLiveCryptoQuotes'],
    ['getLiveCryptoQuotes', 'getCachedLiveCryptoQuotes'], { Date, isCryptoPortfolioSymbol, readWithinDisplayBudget,
      fetchCryptoPortfolioQuotes, getCachedCryptoPortfolioQuote: (symbol: string) => cache.get(symbol) ?? null,
      beijingDate: () => '2026-12-02' });
    const quote = (symbol: string, at = Date.now()) => ({ symbol, price: 17, currency: 'USDT', source: 'Gate.io',
      updatedAt: new Date(at).toISOString(), priceDate: '2026-12-02' });
    return { r, fast, slow, cache, quote, fetchCryptoPortfolioQuotes };
  }
  it('fresh symbol completes independently and overlapping readers join the same slow symbol', async () => {
    const h = harness(), uni = 'CRYPTO:UNI-USDT', fil = 'CRYPTO:FIL-USDT';
    const first = h.r.getLiveCryptoQuotes([uni, fil]);
    await vi.advanceTimersByTimeAsync(1000);
    h.cache.set(uni, h.quote(uni)); h.fast.resolve({ [uni]: h.cache.get(uni) });
    await vi.advanceTimersByTimeAsync(0);
    expect((await h.r.getLiveCryptoQuotes([uni]))[uni].price).toBe(17);
    const overlap = h.r.getLiveCryptoQuotes([fil]);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.fetchCryptoPortfolioQuotes).toHaveBeenCalledTimes(2);
    h.slow.resolve({ [fil]: h.quote(fil) });
    expect(Object.keys(await first).sort()).toEqual([fil, uni]);
    expect((await overlap)[fil].price).toBe(17); expect(vi.getTimerCount()).toBe(0);
  });
  it('deadline peeks fresh successes while preserving missing neighbor and rejecting stale/future/failure', async () => {
    const h = harness(), uni = 'CRYPTO:UNI-USDT', fil = 'CRYPTO:FIL-USDT';
    const flight = h.r.getLiveCryptoQuotes([uni, fil]);
    const display = readWithinDisplayBudget(flight, {}, 3000, () => h.r.getCachedLiveCryptoQuotes([uni, fil]));
    await vi.advanceTimersByTimeAsync(1000);
    h.cache.set(uni, h.quote(uni)); h.fast.resolve({ [uni]: h.cache.get(uni) });
    await vi.advanceTimersByTimeAsync(2000);
    expect(Object.keys(await display)).toEqual([uni]);
    await vi.advanceTimersByTimeAsync(17000);
    expect(h.r.getCachedLiveCryptoQuotes([uni])[uni].updatedAt).toBe(h.cache.get(uni).updatedAt);
    h.cache.set(uni, h.quote(uni, Date.now() - 120001)); expect(h.r.getCachedLiveCryptoQuotes([uni])).toEqual({});
    h.cache.set(uni, h.quote(uni, Date.now() + 10000)); expect(h.r.getCachedLiveCryptoQuotes([uni])).toEqual({});
    h.cache.delete(uni); expect(h.r.getCachedLiveCryptoQuotes([uni])).toEqual({});
    h.slow.resolve({}); await flight; expect(vi.getTimerCount()).toBe(0);
  });
});

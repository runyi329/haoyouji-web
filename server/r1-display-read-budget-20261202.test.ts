import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { readWithinDisplayBudget } from './read-only-display-budget';

afterEach(() => vi.useRealTimers());
describe('R1 display-only live quote wait budget', () => {
  it('returns already fresh data without waiting for the budget', async () => {
    vi.useFakeTimers();
    expect(await readWithinDisplayBudget<{ price?: number }>(Promise.resolve({ price: 10 }), {}, 3000)).toEqual({ price: 10 });
    expect(vi.getTimerCount()).toBe(0);
  });
  it('cold or unavailable quotes cannot hold the display for 28 seconds', async () => {
    vi.useFakeTimers();
    const pending = readWithinDisplayBudget(new Promise<Record<string, unknown>>(() => undefined), {}, 3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toEqual({});
    expect(vi.getTimerCount()).toBe(0);
  });
  it('returns unknown FX, not a fabricated rate or zero PnL', async () => {
    vi.useFakeTimers();
    const pending = readWithinDisplayBudget(new Promise<number | null>(() => undefined), null, 3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toBeNull();
  });
  it('reads already captured fresh symbols only at the deadline, without cancelling a slow neighbor', async () => {
    vi.useFakeTimers();
    let captured: Record<string, number> = {};
    const peek = vi.fn(() => ({ ...captured }));
    const pending = readWithinDisplayBudget(new Promise<Record<string, number>>(() => undefined), {}, 3000, peek);
    await vi.advanceTimersByTimeAsync(2000); captured = { BTC: 17 };
    expect(peek).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await pending).toEqual({ BTC: 17 });
    expect(peek).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
  });
  it('does not consult deadline evidence when the complete read is already ready', async () => {
    vi.useFakeTimers(); const peek = vi.fn(() => ({ BTC: 99 }));
    expect(await readWithinDisplayBudget(Promise.resolve({ BTC: 17 }), {}, 3000, peek)).toEqual({ BTC: 17 });
    expect(peek).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
  });
  it('late shared capture still completes for another reader', async () => {
    vi.useFakeTimers();
    let finish!: (value: number) => void;
    const capture = new Promise<number>(resolve => { finish = resolve; });
    const bounded = readWithinDisplayBudget(capture, -1, 3000);
    await vi.advanceTimersByTimeAsync(3000); expect(await bounded).toBe(-1);
    finish(17); expect(await capture).toBe(17);
  });
  it('preserves an early error and cleans up its timer', async () => {
    vi.useFakeTimers();
    await expect(readWithinDisplayBudget(Promise.reject(new Error('unavailable')), null, 3000)).rejects.toThrow('unavailable');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('validates only an internal fixed budget', () => {
    for (const value of [0, -1, NaN, Infinity]) expect(() => readWithinDisplayBudget(Promise.resolve(null), null, value)).toThrow('Invalid');
  });
  const source = () => readFileSync(new URL('./ledger-stock-portfolio.ts', import.meta.url), 'utf8');
  it('applies the short wait only to R1 portfolio display after existing access validation', () => {
    const s=source(), get=s.slice(s.indexOf('export async function getStockTagPortfolio'),s.indexOf('export async function getStockTagCurrentMarketValue'));
    expect(get).toContain('await assertStockPresentationReadAccess(input)');
    expect(get).toContain('access.categoryId === R1_STOCK_CATEGORY_ID ? 3_000 : undefined');
    expect(get.indexOf('assertStockPresentationReadAccess')).toBeLessThan(get.indexOf('buildPortfolio'));
    const market=s.slice(s.indexOf('export async function getStockTagCurrentMarketValue'),s.indexOf('export async function getStockTagPublicPortfolio'));
    expect(market).toContain('buildPortfolio(Number(category.id))');
    expect(market).not.toContain('3_000');
  });
  it('keeps unknowns and snapshot queries outside the display deadline', () => {
    const s=source(), build=s.slice(s.indexOf('async function buildPortfolio'),s.indexOf('type StockLotDownsideAccessInput'));
    expect(build).toContain('live(getLiveCryptoQuotes(symbols), {}, () => getCachedLiveCryptoQuotes(symbols))');
    expect(build).toContain('live(readLiveUsdtCnyRate(allLots.map((lot) => lot.symbol)), null)');
    expect(build).toContain('live(readLiveUsdCnyRate(), 0)');
    expect(build).toContain('await getLatestDailySnapshots(categoryId)');
    expect(build).toContain('marketValue: hasUnpricedPositions ? null : marketValue');
    expect(build).not.toContain('live(readCryptoPortfolioCalendar');
  });
});

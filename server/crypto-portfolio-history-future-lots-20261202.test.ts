import { describe, expect, it } from 'vitest';
import { buildCryptoPortfolioDailyPayload, cryptoPortfolioPublicationFailure, cryptoPortfolioStockAnchor, type CryptoCalendarInput } from './shared/crypto-portfolio-calendar';
import { CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';

/** Offline fixtures only; no DB, HTTP, publisher, scheduler or application bootstrap imports. */
function base(snapshotDate: string): CryptoCalendarInput {
  const anchor = cryptoPortfolioStockAnchor(snapshotDate)!.A;
  const usd = { snapshotDate: anchor, usdCnyRate: 7, asOf: `${anchor}T15:04:00+08:00`, source: 'yahoo_usdcny_5m', pair: 'USD/CNY' as const, lockedAt: `${anchor}T15:05:00+08:00` };
  return { categoryId: 90250, snapshotDate, activationDate: '2026-11-27', now: new Date('2026-12-02T06:09:00Z'),
    persistedActivation: { ledgerId: 37, categoryId: 90250, policyVersion: CRYPTO_PORTFOLIO_POLICY_VERSION, activationDate: '2026-11-27', snapshotDate: '2026-11-29' },
    lots: [{ id: 1, symbol: 'CRYPTO:BTC-USDT', initialQuantity: 1, unitCost: 100, openingFee: null, openedDate: '2026-11-27', actualTradedAt: '2026-11-27T14:00:00+08:00', registeredAt: '2026-11-27T14:01:00+08:00' }], sales: [], closures: [],
    participations: [{ id: 1, lotId: 1, userId: 28, allocatedQuantity: 1, remainingQuantity: 1, entryPrice: 100, startDate: '2026-11-27', pauseDate: null, assignedAt: '2026-11-27T14:01:00+08:00', updatedAt: '2026-11-27T14:01:00+08:00' }], observations: [],
    quotes: [{ symbol: 'CRYPTO:BTC-USDT', price: 110, currency: 'USDT', priceDate: snapshotDate, source: 'crypto_close_gate_1505', updatedAt: `${snapshotDate}T15:05:03+08:00`, cutoffAt: `${snapshotDate}T15:05:00+08:00` }], usdFx: usd,
    usdtFx: { snapshotDate, pair: 'USDT/CNY', usdtCnyRate: 7, asOf: usd.asOf, lockedAt: `${snapshotDate}T15:05:00+08:00`, carried: false, forexSnapshotDate: anchor, usdCnyRate: 7, usdCnyAsOf: usd.asOf, usdCnySource: usd.source, usdtUsdRate: 1, usdtUsdAsOf: `${snapshotDate}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE, conversionPolicy: USDT_USD_PARITY_POLICY, observedAt: `${snapshotDate}T15:05:03+08:00`, source: `${USDT_USD_PARITY_SOURCE}_x_${usd.source}` } };
}

describe.each(['2026-11-30', '2026-12-01'])('historical %s skips only proven future physical lots', date => {
  it.each(['A', 'US', 'CRYPTO'] as const)('a true 12/2 %s lot with later assignment/update does not block older member scope', market => {
    const input = base(date), before = buildCryptoPortfolioDailyPayload(input);
    const symbol = market === 'A' ? '301228.SZ' : market === 'US' ? 'AAOI' : 'CRYPTO:ETH-USDT';
    const actual = market === 'US' ? '2026-12-02T23:00:00+08:00' : '2026-12-02T14:03:00+08:00';
    input.lots = [...input.lots, { id: 2, symbol, initialQuantity: 1, unitCost: 100, openingFee: null, openedDate: '2026-12-02', actualTradedAt: actual, registeredAt: actual }];
    input.participations = [...input.participations, { id: 2, lotId: 2, userId: 28, allocatedQuantity: 1, remainingQuantity: 1, entryPrice: 100, startDate: '2026-11-01', pauseDate: null, assignedAt: actual, updatedAt: actual }];
    input.observations = [{ lotId: 2, userId: 28, quantity: 1, entryPrice: 100, startDate: '2026-11-01', pauseDate: null, assignedAt: actual, updatedAt: actual }];
    const out = buildCryptoPortfolioDailyPayload(input);
    expect(cryptoPortfolioPublicationFailure(out)).toBeNull();
    expect(out.total).toEqual(before.total); expect(out.members['28']).toEqual(before.members['28']);
    expect(out.observations['28']).toMatchObject({ ready: true, positionCount: 0, totalPnl: 0 });
  });
  it('an old physical lot moved to a future start remains unverifiable rather than silently omitted', () => {
    const input = base(date);
    input.participations = input.participations.map(p => ({ ...p, startDate: '2026-12-02', updatedAt: '2026-12-02T14:03:00+08:00' }));
    expect(() => buildCryptoPortfolioDailyPayload(input)).toThrow('unverifiable_allocation_history');
  });
  it('an old observation moved to future start still fails its mutable timestamp guard', () => {
    const input = base(date);
    input.observations = [{ lotId: 1, userId: 28, quantity: 1, entryPrice: 100, startDate: '2026-12-02', pauseDate: null, assignedAt: '2026-11-27T14:01:00+08:00', updatedAt: '2026-12-02T14:03:00+08:00' }];
    expect(() => buildCryptoPortfolioDailyPayload(input)).toThrow('unverifiable_observation_history');
  });
  it('identical economic fields with a later updatedAt do not prove historical absence of an ABA edit', () => {
    const input = base(date);
    input.participations = input.participations.map(p => ({ ...p, updatedAt: '2026-12-02T14:03:00+08:00' }));
    expect(() => buildCryptoPortfolioDailyPayload(input)).toThrow('unverifiable_allocation_history');
  });
});

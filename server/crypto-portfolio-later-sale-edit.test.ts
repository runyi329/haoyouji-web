import { describe, expect, it } from 'vitest';
import { buildCryptoPortfolioDailyPayload, type CryptoCalendarHistory, type CryptoCalendarInput } from './shared/crypto-portfolio-calendar';
import { buildLegacyCryptoPublicationHistory } from './shared/crypto-portfolio-publication-history';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';

// Synthetic reproduction of 37号账本 2026-12-14: the only later mutation of an old
// participation was registering a sale dated 2026-12-15 (after 12-14's 15:05 cutoff).
const categoryId = 73, activationDate = '2026-11-16';
const stock = '600001.SH', coin = 'CRYPTO:BTC-USDT';
const assignedAt = '2026-11-16T09:00:00+08:00';
const day = '2026-11-23', nextDay = '2026-11-24';
const laterEdit = '2026-11-24T12:58:00+08:00';

function base(): CryptoCalendarHistory {
  return {
    lots: [
      { id: 1, symbol: stock, initialQuantity: 10, unitCost: 20, openingFee: null,
        openedDate: activationDate, actualTradedAt: '2026-11-16T07:00:00+08:00', registeredAt: '2026-11-16T07:01:00+08:00' },
      { id: 2, symbol: coin, initialQuantity: 1, unitCost: 200, openingFee: null,
        openedDate: activationDate, actualTradedAt: '2026-11-16T07:00:00+08:00', registeredAt: '2026-11-16T07:01:00+08:00' },
    ],
    sales: [], closures: [], observations: [],
    participations: [201].map(userId => ({ id: 30, lotId: 1, userId,
      allocatedQuantity: 4, remainingQuantity: 4, entryPrice: 20, startDate: activationDate,
      pauseDate: null, assignedAt, updatedAt: assignedAt })),
  };
}
function soldHistory(closeDate: string): CryptoCalendarHistory {
  const h = base();
  h.participations = [{ ...h.participations[0], remainingQuantity: 0, updatedAt: laterEdit }];
  h.closures = [{ participationId: 30, quantity: 4, salePrice: 25, closeDate, eventId: 999 }];
  return h;
}
function input(h: CryptoCalendarHistory, date: string): CryptoCalendarInput {
  return { ...h, categoryId, snapshotDate: date, activationDate, now: new Date(`${date}T15:10:00+08:00`),
    quotes: [
      { symbol: stock, price: 22, currency: 'CNY', priceDate: date, source: 'unified_close_sina', updatedAt: `${date}T15:05:00+08:00` },
      { symbol: coin, price: 180, currency: 'USDT', priceDate: date, source: 'crypto_close_gate_1505', updatedAt: `${date}T15:05:03+08:00` },
    ], usdFx: null,
    usdtFx: { snapshotDate: date, usdtCnyRate: 7, pair: 'USDT/CNY', conversionPolicy: USDT_USD_PARITY_POLICY,
      source: `${USDT_USD_PARITY_SOURCE}_x_sina_usdcny`, asOf: `${date}T15:04:00+08:00`,
      lockedAt: `${date}T15:05:00+08:00`, carried: false, forexSnapshotDate: date,
      usdCnyRate: 7, usdCnyAsOf: `${date}T15:04:00+08:00`, usdCnySource: 'sina_usdcny', usdtUsdRate: 1,
      usdtUsdAsOf: `${date}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE,
      observedAt: `${date}T15:05:03+08:00` } };
}

describe('later sale registration keeps the earlier day verifiable', () => {
  it('publishes the day before the sale even though the row was edited afterwards', () => {
    const payload = buildCryptoPortfolioDailyPayload({ ...input(soldHistory(nextDay), day), captureHistoryEvidence: true });
    expect(payload.total.ready).toBe(true);
    // The day-before position still holds the shares: the sale closed on the next day.
    expect(payload.members['201']).toMatchObject({ ready: true });
  });

  it('still refuses when the sale itself is dated on (or before) that day', () => {
    expect(() => buildCryptoPortfolioDailyPayload(input(soldHistory(day), day)))
      .toThrow('unverifiable_allocation_history');
  });

  it('publication-history recovery trusts the member on the day before a later sale', () => {
    const originals = [day, nextDay].map(date => buildCryptoPortfolioDailyPayload(input(base(), date)));
    originals[0] = { ...originals[0], members: { 201: originals[0].members['201'] } };
    const recovered = buildLegacyCryptoPublicationHistory({ originalPayloads: originals,
      history: { ...soldHistory(nextDay), historicalQuotes: [] },
      proofs: { sales: [], closures: [{ eventId: 999, participationId: 30, registeredAt: laterEdit, recordedAt: laterEdit }] } });
    expect(recovered[day]?.verifiedMemberIds).toContain(201);
  });
});

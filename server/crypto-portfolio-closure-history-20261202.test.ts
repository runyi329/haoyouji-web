import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildCryptoPortfolioDailyPayload, cryptoPortfolioClosureOnlyHistoryVerified, cryptoPortfolioPublicationFailure, revalueCryptoPortfolioDailyPayloads, type CryptoCalendarInput } from './shared/crypto-portfolio-calendar';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';
import { CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';

function before(snapshotDate: string): CryptoCalendarInput {
  return { categoryId: 90250, snapshotDate, activationDate: '2026-11-27', now: new Date('2026-12-02T06:23:40Z'),
    persistedActivation: { ledgerId: 37, categoryId: 90250, policyVersion: CRYPTO_PORTFOLIO_POLICY_VERSION, activationDate: '2026-11-27', snapshotDate: '2026-11-27' },
    lots: [{ id: 1, symbol: 'CRYPTO:BTC-USDT', initialQuantity: 3, unitCost: 100, openingFee: null, openedDate: '2026-11-27', actualTradedAt: '2026-11-27T14:00:00+08:00', registeredAt: '2026-11-27T14:01:00+08:00' }], sales: [], closures: [],
    participations: [{ id: 1, lotId: 1, userId: 28, allocatedQuantity: 1, remainingQuantity: 1, entryPrice: 100, startDate: '2026-11-27', pauseDate: null, assignedAt: '2026-11-27T14:01:00+08:00', updatedAt: '2026-11-27T14:01:00+08:00' },
      { id: 2, lotId: 1, userId: 29, allocatedQuantity: 1, remainingQuantity: 1, entryPrice: 100, startDate: '2026-11-27', pauseDate: null, assignedAt: '2026-11-27T14:01:00+08:00', updatedAt: '2026-11-27T14:01:00+08:00' }], observations: [],
    quotes: [{ symbol: 'CRYPTO:BTC-USDT', price: 110, currency: 'USDT', priceDate: snapshotDate, source: 'crypto_close_gate_1505', updatedAt: `${snapshotDate}T15:05:03+08:00`, cutoffAt: `${snapshotDate}T15:05:00+08:00` }], usdFx: null,
    usdtFx: { snapshotDate, pair: 'USDT/CNY', usdtCnyRate: 7, asOf: `${snapshotDate}T15:04:00+08:00`, lockedAt: `${snapshotDate}T15:05:00+08:00`, carried: false, forexSnapshotDate: snapshotDate, usdCnyRate: 7, usdCnyAsOf: `${snapshotDate}T15:04:00+08:00`, usdCnySource: 'yahoo_usdcny_5m', usdtUsdRate: 1, usdtUsdAsOf: `${snapshotDate}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE, conversionPolicy: USDT_USD_PARITY_POLICY, observedAt: `${snapshotDate}T15:05:03+08:00`, source: `${USDT_USD_PARITY_SOURCE}_x_yahoo_usdcny_5m` }, captureHistoryEvidence: true };
}
function current(date: string): CryptoCalendarInput {
  // Friday is an A session; both targets are A sessions. Archive contains genuine original configuration.
  const original = before('2026-11-27'); original.now = new Date('2026-11-27T15:10:00+08:00');
  const input = before(date); input.allocationHistoryAnchor = buildCryptoPortfolioDailyPayload(original);
  const soldAt = '2026-12-01T22:41:00+08:00', registeredAt = '2026-12-01T22:41:51+08:00';
  input.sales = [{ lotId: 1, quantity: 2, salePrice: 120, eventQuantity: 2, transactionFee: null, eventId: 5, closeDate: '2026-12-02', soldAt, registeredAt, allocatedAt: registeredAt }];
  input.closures = input.participations.map(p => ({ participationId: p.id, quantity: 1, salePrice: 120, eventId: 5, closeDate: '2026-12-02', soldAt, registeredAt, recordedAt: registeredAt }));
  input.participations = input.participations.map(p => ({ ...p, remainingQuantity: 0, updatedAt: registeredAt }));
  return input;
}

describe.each(['2026-11-30', '2026-12-01'])('strict closure-only history proof for %s', date => {
  it('uses sealed economics and independent later sale evidence without modifying real timestamps/quantities/archive', () => {
    const input = current(date), bytes = JSON.stringify(input), archive = JSON.stringify(input.allocationHistoryAnchor);
    expect(input.participations.every(p => cryptoPortfolioClosureOnlyHistoryVerified(input, p))).toBe(true);
    const payload = buildCryptoPortfolioDailyPayload(input), expected = buildCryptoPortfolioDailyPayload(before(date));
    expect(cryptoPortfolioPublicationFailure(payload)).toBeNull(); expect(payload.members).toEqual(expected.members); expect(payload.total).toEqual(expected.total);
    expect(payload.historyEvidence?.participations[0]).toMatchObject({ remainingQuantity: 0, updatedAt: '2026-12-01T22:41:51+08:00' });
    expect(JSON.stringify(input)).toBe(bytes); expect(JSON.stringify(input.allocationHistoryAnchor)).toBe(archive);
  });
  it.each([
    ['entry price', (i: CryptoCalendarInput) => { i.participations[0].entryPrice = 101; }],
    ['allocated quantity', (i: CryptoCalendarInput) => { i.participations[0].allocatedQuantity = 2; }],
    ['remaining mismatch', (i: CryptoCalendarInput) => { i.participations[0].remainingQuantity = 0.1; }],
    ['start date', (i: CryptoCalendarInput) => { i.participations[0].startDate = '2026-11-26'; }],
    ['pause date', (i: CryptoCalendarInput) => { i.participations[0].pauseDate = '2026-11-29'; }],
    ['assignment timestamp', (i: CryptoCalendarInput) => { i.participations[0].assignedAt = '2026-11-27T14:01:01+08:00'; }],
    ['updated timestamp not closure', (i: CryptoCalendarInput) => { i.participations[0].updatedAt = '2026-12-02T14:01:00+08:00'; }],
    ['lot cost', (i: CryptoCalendarInput) => { i.lots[0].unitCost = 101; }],
    ['lot opening time', (i: CryptoCalendarInput) => { i.lots[0].actualTradedAt = '2026-11-27T13:59:59+08:00'; }],
    ['missing closure record', (i: CryptoCalendarInput) => { i.closures[0].recordedAt = null; }],
    ['missing sale allocation time', (i: CryptoCalendarInput) => { i.sales[0].allocatedAt = null; }],
    ['missing sale registration', (i: CryptoCalendarInput) => { i.sales[0].registeredAt = null; }],
    ['wrong sale price', (i: CryptoCalendarInput) => { i.sales[0].salePrice = 121; }],
    ['missing closure', (i: CryptoCalendarInput) => { i.closures = []; }],
    ['duplicate closure', (i: CryptoCalendarInput) => { i.closures = [...i.closures, i.closures[0]]; }],
    ['aggregate closures exceed sale', (i: CryptoCalendarInput) => { i.sales[0].quantity = 1.5; }],
    ['sale not after target', (i: CryptoCalendarInput) => { i.closures[0].soldAt = `${date}T14:00:00+08:00`; }],
    ['sale settled on target', (i: CryptoCalendarInput) => { i.sales[0].closeDate = date; i.closures[0].closeDate = date; }],
    ['future captured record', (i: CryptoCalendarInput) => { i.closures[0].recordedAt = '2026-12-03T00:00:00Z'; }],
    ['wrong scoped anchor', (i: CryptoCalendarInput) => { i.allocationHistoryAnchor!.categoryId = 1; }],
    ['unready sealed member', (i: CryptoCalendarInput) => { i.allocationHistoryAnchor!.members['28'].ready = false; }],
    ['absent sealed economic evidence', (i: CryptoCalendarInput) => { delete i.allocationHistoryAnchor!.historyEvidence; }],
    ['missing sealed participation', (i: CryptoCalendarInput) => { i.allocationHistoryAnchor!.historyEvidence!.participations = []; }],
  ] as const)('rejects %s instead of weakening timestamp/price/quantity guards', (_label, change) => {
    const input = current(date); change(input);
    expect(cryptoPortfolioClosureOnlyHistoryVerified(input, input.participations[0])).toBe(false);
    expect(() => buildCryptoPortfolioDailyPayload(input)).toThrow('unverifiable_allocation_history');
  });
  it('unchanged economic values and no real later closure cannot launder a late configuration/ABA update', () => {
    const input = current(date); input.participations = input.participations.map(p => ({ ...p, remainingQuantity: 1 })); input.sales = []; input.closures = [];
    expect(() => buildCryptoPortfolioDailyPayload(input)).toThrow('unverifiable_allocation_history');
  });
});

const artifact = process.env.R1_HISTORY_COMPLETE_ARTIFACT;
describe.skipIf(!artifact)('opt-in fresh genuine 20261202 complete export (no DB/HTTP)', () => {
  it('confirms precisely44 closure-caused late updates in five old lots, timestamps not new future-lot assignments', () => {
    const bytes = readFileSync(artifact!), raw = JSON.parse(bytes.toString());
    expect(raw).toMatchObject({ ledgerId: 37, categoryId: 90250, businessRowsWritten: 0 });
    const late = raw.participations.filter((p: any) => p.updated_at >= '2026-11-30 15:05:00');
    expect(late).toHaveLength(44); expect(new Set(late.map((p: any) => Number(p.lot_id)))).toEqual(new Set([22,43,45,46,47]));
    for (const p of late) expect(raw.closures.some((c: any) => c.participation_id === p.id && c.recorded_at === p.updated_at && c.actual_traded_at >= '2026-12-01 22:41:00')).toBe(true);
    expect(createHash('sha256').update(readFileSync(artifact!)).digest('hex')).toBe(createHash('sha256').update(bytes).digest('hex'));
  });
});

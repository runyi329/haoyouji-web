import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  buildCryptoPortfolioDailyPayload, cryptoPortfolioStockAnchor, revalueCryptoPortfolioDailyPayloads,
  type CryptoCalendarHistory, type CryptoCalendarInput, type CryptoCalendarParticipation,
  type CryptoPortfolioDailyPayload,
} from './shared/crypto-portfolio-calendar';
import { buildLegacyCryptoPublicationHistory, type CryptoPublicationHistoryProofs } from './shared/crypto-portfolio-publication-history';
import type { StockTransferClosure } from '../shared/stock-participation-transfer';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';

// Synthetic fixtures only. All scenarios call the actual pure calendar/extractor/revaluation builders.
const categoryId = 82, activation = '2026-11-24', symbol = 'CRYPTO:BTC-USDT';
const assignedAt = `${activation}T08:02:00+08:00`, now = new Date('2026-11-29T16:00:00+08:00');
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function history(): CryptoCalendarHistory {
  return { lots: [{ id: 1, symbol, initialQuantity: 120, unitCost: 100, openingFee: null,
    openedDate: activation, actualTradedAt: `${activation}T08:00:00+08:00`, registeredAt: `${activation}T08:01:00+08:00` }],
    sales: [], closures: [], observations: [], participations: [
      { id: 11, lotId: 1, userId: 101, allocatedQuantity: 100, remainingQuantity: 100,
        entryPrice: 100, startDate: activation, pauseDate: null, assignedAt, updatedAt: assignedAt },
      // A pre-existing receiver segment must not be coalesced with the transfer-created id.
      { id: 12, lotId: 1, userId: 102, allocatedQuantity: 20, remainingQuantity: 20,
        entryPrice: 110, startDate: activation, pauseDate: null, assignedAt, updatedAt: assignedAt },
    ] };
}
function day(h: CryptoCalendarHistory, date: string, captureHistoryEvidence = false, rate = 7): CryptoCalendarInput {
  const a = cryptoPortfolioStockAnchor(date)!.A;
  return { ...h, categoryId, snapshotDate: date, activationDate: activation, captureHistoryEvidence,
    now: new Date(`${date}T15:10:00+08:00`),
    quotes: [{ symbol, currency: 'USDT', price: 70, priceDate: date, source: 'crypto_close_gate_1505',
      updatedAt: `${date}T15:05:03+08:00`, cutoffAt: `${date}T15:05:00+08:00` }], usdFx: null,
    usdtFx: { snapshotDate: date, pair: 'USDT/CNY', usdtCnyRate: rate, conversionPolicy: USDT_USD_PARITY_POLICY,
      source: `${USDT_USD_PARITY_SOURCE}_x_sina_usdcny${a !== date ? `_carried_A_anchor_${a}` : ''}`,
      asOf: `${a}T15:04:00+08:00`, lockedAt: `${date}T15:05:00+08:00`, carried: a !== date,
      forexSnapshotDate: a, usdCnyRate: rate, usdCnyAsOf: `${a}T15:04:00+08:00`, usdCnySource: 'sina_usdcny',
      usdtUsdRate: 1, usdtUsdAsOf: `${date}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE,
      observedAt: `${date}T15:05:03+08:00` } };
}
function transfer(h: CryptoCalendarHistory, id: number, participationId: number, recipientParticipationId: number,
  toUserId: number, quantity: number, transferPrice: number, effectiveAt: string, settlementDate: string): CryptoCalendarHistory {
  const p = h.participations.find(p => p.id === participationId)!;
  const pnl = (p.entryPrice - transferPrice) * quantity;
  const c: StockTransferClosure = { id, transferId: 90 + id, participationId, recipientParticipationId,
    lotId: p.lotId, fromUserId: p.userId, toUserId, quantity, entryPrice: p.entryPrice, transferPrice,
    countedTransferPrice: transferPrice, entryCountedOffset: 0, rawRealizedPnl: pnl, countedRealizedPnl: pnl,
    rawRealizedPnlCny: pnl * 7, countedRealizedPnlCny: pnl * 7, currency: 'USDT', fxRate: 7,
    fxAsOf: new Date(Date.parse(effectiveAt) - 60_000).toISOString(), effectiveAt, settlementDate };
  return { ...h, participations: [
    ...h.participations.map(p => p.id === participationId ? { ...p, remainingQuantity: p.remainingQuantity - quantity } : p),
    { id: recipientParticipationId, lotId: p.lotId, userId: toUserId, allocatedQuantity: quantity,
      remainingQuantity: quantity, entryPrice: transferPrice,
      startDate: new Date(Date.parse(effectiveAt) + 8 * 60 * 60_000).toISOString().slice(0, 10),
      pauseDate: null, assignedAt: effectiveAt, updatedAt: effectiveAt },
  ], transferClosures: [...(h.transferClosures ?? []), c] };
}
function sold(h: CryptoCalendarHistory, ids: number[], date = '2026-11-28') {
  const recordedAt = `${date}T10:00:00+08:00`, registeredAt = `${date}T10:00:01+08:00`, eventId = 204;
  const ps = h.participations.filter(p => ids.includes(p.id));
  const quantity = ps.reduce((n, p) => n + p.remainingQuantity, 0);
  const current: CryptoCalendarHistory = { ...h,
    participations: h.participations.map(p => ids.includes(p.id) ? { ...p, remainingQuantity: 0, updatedAt: recordedAt } : p),
    sales: [{ lotId: 1, eventId, quantity, eventQuantity: quantity, salePrice: 60,
      transactionFee: null, closeDate: date, soldAt: recordedAt }],
    closures: ps.map(p => ({ participationId: p.id, eventId, quantity: p.remainingQuantity,
      salePrice: 60, closeDate: date, soldAt: recordedAt })),
  };
  const proofs: CryptoPublicationHistoryProofs = {
    sales: [{ eventId, lotId: 1, registeredAt, allocatedAt: recordedAt }],
    closures: ps.map(p => ({ eventId, participationId: p.id, registeredAt, recordedAt })),
  };
  return { current, proofs };
}
function first(h = history(), at = '2026-11-26T10:00:00+08:00', date = '2026-11-26') {
  return transfer(h, 1, 11, 13, 102, 40, 80, at, date);
}
function fixture() {
  const old = history(), t1 = first(old);
  const t2 = transfer(t1, 2, 11, 14, 103, 10, 85, '2026-11-27T10:00:00+08:00', '2026-11-27');
  const t3 = transfer(t2, 3, 13, 15, 101, 10, 75, '2026-11-27T12:00:00+08:00', '2026-11-27');
  const originals = [buildCryptoPortfolioDailyPayload(day(old, activation)),
    buildCryptoPortfolioDailyPayload(day(old, '2026-11-25')),
    buildCryptoPortfolioDailyPayload(day(t1, '2026-11-26')),
    buildCryptoPortfolioDailyPayload(day(t3, '2026-11-27', false, 9))];
  const sale = sold(t3, [11, 13, 14, 15]);
  originals.push(buildCryptoPortfolioDailyPayload(day(sale.current, '2026-11-28', true, 9)));
  return { ...sale, originals, old, t1, t3 };
}
function recover(current: CryptoCalendarHistory, originals: readonly CryptoPortfolioDailyPayload[],
  proofs: CryptoPublicationHistoryProofs = { sales: [], closures: [] }) {
  return buildLegacyCryptoPublicationHistory({ history: current, originalPayloads: originals, proofs, now });
}
function revalue(current: CryptoCalendarHistory, originals: readonly CryptoPortfolioDailyPayload[],
  proofs: CryptoPublicationHistoryProofs = { sales: [], closures: [] }) {
  // A disabled retroactive revision exercises every scope without changing the fixture's economics.
  const h: CryptoCalendarHistory = { ...current, downsideRules: [{ ledgerId: 37, categoryId, lotId: 1,
    userId: 7, version: 1, enabled: false, thresholdPrice: 100, downsidePercent: 20, startDate: activation,
    effectiveAt: `${activation}T00:00:00+08:00`, currency: 'USDT', baselineRawPrice: 100,
    baselineCountedPrice: 100, baselineStatus: 'ready', baselineSource: 'owner_threshold',
    createdAt: '2026-11-29T12:00:00+08:00' }] };
  return revalueCryptoPortfolioDailyPayloads({ categoryId, history: h, originalPayloads: originals,
    publicationHistoryByDate: recover(h, originals, proofs), now });
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); }
  return value;
}

describe('append-only transfers in legacy publication extraction (offline)', () => {
  it('restores a future transfer source remaining and removes only the new receiver id, without source timestamp changes', () => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const current = first(old), sourceBefore = hash(current.participations[0]);
    const result = recover(current, [original])['2026-11-25'];
    expect(result).toMatchObject({ verifiedTotal: true, verifiedMemberIds: [101, 102] });
    expect(result.history.participations).toEqual(old.participations);
    expect(result.history.transferClosures).toEqual([]);
    expect(result.history.participations[0].updatedAt).toBe(assignedAt);
    expect(hash(current.participations[0])).toBe(sourceBefore);
    expect(revalue(current, [original]).payloads[0].members['101']).toMatchObject({ ready: true, totalPnl: 21000 });
  });
  it('future transfer followed by a later real close restores both closure quantities, not only the sale quantity', () => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const f = sold(first(old), [11, 13]);
    const result = recover(f.current, [original], f.proofs)['2026-11-25'];
    expect(result).toMatchObject({ verifiedTotal: true, verifiedMemberIds: [101, 102] });
    expect(result.history.participations[0].remainingQuantity).toBe(100);
    expect(result.history.sales).toEqual([]); expect(result.history.closures).toEqual([]);
    expect(result.history.transferClosures).toEqual([]);
    expect(revalue(f.current, [original], f.proofs).payloads[0].members['101']).toMatchObject({ ready: true, totalPnl: 21000 });
  });
  it('multiple outgoing transfers and receiver re-transfer/sale preserve old and already-published quantities exactly', () => {
    const f = fixture(), result = recover(f.current, f.originals, f.proofs);
    for (const date of [activation, '2026-11-25', '2026-11-26'])
      expect(result[date]).toMatchObject({ verifiedTotal: true, verifiedMemberIds: [101, 102] });
    expect(result['2026-11-25'].history.participations).toEqual(f.old.participations);
    expect(result['2026-11-26'].history.participations).toEqual(f.t1.participations);
    expect(result['2026-11-26'].history.transferClosures).toEqual(f.t1.transferClosures);
    expect(result['2026-11-27'].verifiedMemberIds).toEqual([101, 102, 103]);
    expect(result['2026-11-27'].history.participations).toEqual(f.t3.participations);
    expect(result['2026-11-27'].history.transferClosures).toEqual(f.t3.transferClosures);
    const r = revalue(f.current, f.originals, f.proofs);
    expect(r.issues.filter(i => i.scope !== 'baseline')).toEqual([]);
    for (let i = 0; i < f.originals.length; i++) {
      for (const user of Object.keys(f.originals[i].members))
        expect(r.payloads[i].members[user]).toMatchObject({ ready: true, totalPnl: f.originals[i].members[user].totalPnl });
    }
    expect(r.payloads[1].members['101']).toMatchObject({ dailyPnlReady: true, dailyPnl: 0 });
    expect(r.payloads[2].members['101'].realizedPnl).toBe(5600);
    // The day27 FX rate is9, but these transfers were irreversibly closed at rate7.
    expect(r.payloads[3].members['101'].realizedPnl).toBe(6650);
    expect(r.payloads[3].members['102'].realizedPnl).toBe(350);
  });
  it('a published receiver sale later than publication is removed while its incoming transfer stays closed and conserved', () => {
    const t1 = first(), original = buildCryptoPortfolioDailyPayload(day(t1, '2026-11-26'));
    const f = sold(t1, [13]);
    const result = recover(f.current, [original], f.proofs)['2026-11-26'];
    expect(result.verifiedMemberIds).toEqual([101, 102]);
    expect(result.history.participations.find(p => p.id === 13)?.remainingQuantity).toBe(40);
    expect(result.history.transferClosures).toEqual(t1.transferClosures);
    expect(revalue(f.current, [original], f.proofs).payloads[0].members['102']).toMatchObject({ ready: true, totalPnl: 8400 });
  });
  it('a known after-cutoff transfer retains actual receiver start but delays it to settlement day', () => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-26'));
    const current = first(old, '2026-11-26T15:06:00+08:00', '2026-11-27');
    const result = recover(current, [original])['2026-11-26'];
    expect(result.verifiedMemberIds).toEqual([101, 102]);
    expect(result.history.transferClosures).toHaveLength(1);
    expect(result.history.participations.find(p => p.id === 13)?.startDate).toBe('2026-11-26');
    expect(revalue(current, [original]).payloads[0].members['102'].totalPnl).toBe(5600);
  });
  it('pure future transfers supply no updatedAt rewind authority, even when timestamp equals effectiveAt', () => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    let current = first(old);
    current = { ...current, participations: current.participations.map(p => p.id === 11
      ? { ...p, updatedAt: current.transferClosures![0].effectiveAt } : p) };
    const result = recover(current, [original])['2026-11-25'];
    expect(result.verifiedMemberIds).toEqual([102]);
    expect(result.history.participations[0].updatedAt).toBe(current.transferClosures![0].effectiveAt);
    expect(revalue(current, [original]).payloads[0].members['101']).toMatchObject({ ready: false, totalPnl: null });
  });
  it.each([
    { entryPrice: 101 }, { startDate: '2026-11-29' }, { allocatedQuantity: 110, remainingQuantity: 70 },
    { assignedAt: '2026-11-25T08:02:00+08:00', updatedAt: '2026-11-29T10:00:00+08:00' },
  ] satisfies Partial<CryptoCalendarParticipation>[])('a changed old source baseline stays pending: %j', edit => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const current = first(old);
    const changed = { ...current, participations: current.participations.map(p => p.id === 11 ? { ...p, ...edit } : p) };
    expect(recover(changed, [original])['2026-11-25'].verifiedMemberIds).not.toContain(101);
    expect(revalue(changed, [original]).payloads[0].members['101']).toMatchObject({ ready: false, totalPnl: null });
  });
  it.each([null, 'not-a-time', '2026-11-27T10:00:00+08:00'])('uncertain or mismatching transfer receiver assignment %s is not filtered by future start alone', assigned => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const t1 = first(old), current = { ...t1, participations: t1.participations.map(p => p.id === 13
      ? { ...p, assignedAt: assigned } : p) };
    const result = recover(current, [original])['2026-11-25'];
    expect(result.history.participations.some(p => p.id === 13)).toBe(true);
    expect(result.verifiedMemberIds).not.toContain(102);
  });
  it.each(['duplicate', 'invalid timestamp', 'invalid quantity', 'changed frozen CNY'] as const)('invalid future transfer evidence %s cannot authorize restoration', reason => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const t1 = first(old), c = t1.transferClosures![0];
    const transferClosures = reason === 'duplicate' ? [c, c] : [{ ...c,
      ...(reason === 'invalid timestamp' ? { effectiveAt: 'not-a-time' }
        : reason === 'invalid quantity' ? { quantity: 41 } : { countedRealizedPnlCny: 1 }) }];
    const current = { ...t1, transferClosures };
    const result = recover(current, [original])['2026-11-25'];
    expect(result.verifiedTotal).toBe(true); expect(result.verifiedMemberIds).not.toContain(101);
    expect(result.history.participations[0].remainingQuantity).toBe(60);
  });
  it('missing real-closure evidence still rejects source despite valid future transfer and conserved quantities', () => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const f = sold(first(old), [11, 13]);
    f.proofs.closures = [];
    expect(recover(f.current, [original], f.proofs)['2026-11-25'].verifiedMemberIds).toEqual([102]);
    expect(revalue(f.current, [original], f.proofs).payloads[0].members['101'].ready).toBe(false);
  });
  it('does not mutate frozen original/evidence JSON hashes or replace historyEvidence references during recovery and revaluation', () => {
    const f = freeze(fixture()), before = hash(f), oldJson = f.originals.map(p => JSON.stringify(p));
    const result = recover(f.current, f.originals, f.proofs), r = revalue(f.current, f.originals, f.proofs);
    expect(result['2026-11-28']).toBeUndefined();
    expect(r.payloads[4].historyEvidence).toBe(f.originals[4].historyEvidence);
    expect(hash(r.payloads[4].historyEvidence)).toBe(hash(f.originals[4].historyEvidence));
    expect(f.originals.map(p => JSON.stringify(p))).toEqual(oldJson); expect(hash(f)).toBe(before);
    result['2026-11-26'].history.transferClosures![0].countedRealizedPnlCny = 1;
    expect(hash(f)).toBe(before);
  });
  it('omitted and empty transfers leave ordinary real-closure recovery and economics unchanged', () => {
    const old = history(), original = buildCryptoPortfolioDailyPayload(day(old, '2026-11-25'));
    const f = sold(old, [11]);
    const plain = recover(f.current, [original], f.proofs);
    const empty = recover({ ...f.current, transferClosures: [] }, [original], f.proofs);
    expect(plain['2026-11-25'].history).not.toHaveProperty('transferClosures');
    expect({ ...empty['2026-11-25'].history, transferClosures: undefined }).toEqual(plain['2026-11-25'].history);
    expect(empty['2026-11-25'].verifiedMemberIds).toEqual(plain['2026-11-25'].verifiedMemberIds);
    expect(revalue(f.current, [original], f.proofs).payloads).toEqual(
      revalue({ ...f.current, transferClosures: [] }, [original], f.proofs).payloads);
  });
  it('runs without network/DB/routers or business entry points', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new Error('offline only'); });
    try {
      const f = fixture();
      expect(revalue(f.current, f.originals, f.proofs).payloads[1].members['101'].ready).toBe(true);
      expect(network).not.toHaveBeenCalled();
    } finally { network.mockRestore(); }
  });
});

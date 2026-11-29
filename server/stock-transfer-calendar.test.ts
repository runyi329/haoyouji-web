import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildCryptoPortfolioDailyPayload, cryptoPortfolioStockAnchor, revalueCryptoPortfolioDailyPayloads,
  type CryptoCalendarInput, type CryptoCalendarHistory } from './shared/crypto-portfolio-calendar';
import { buildMemberStockCalendar, type MemberCalendarParticipation } from './shared/stock-member-calendar';
import type { StockTransferClosure } from '../shared/stock-participation-transfer';
import type { StockLotDownsideRule } from '../shared/stock-lot-downside';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';
import { stockTransferRecipientEntryProof, type StockTransferSegment } from './shared/stock-transfer-history';
import { stockUserDownsideRules } from './shared/stock-user-tag-downside';

const symbol = 'CRYPTO:BTC-USDT', categoryId = 81, activation = '2026-11-24';
const hash = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const exemption = { ledgerId: 37 as const, categoryId, targetUserId: 101, actorUserId: 7, mode: 'exempt' as const,
  version: 1, createdAt: '2026-11-29T00:00:00.000Z' };
function day(date = '2026-11-26', price = 70, rate = 7): CryptoCalendarInput {
  const a = cryptoPortfolioStockAnchor(date)!.A;
  return { categoryId, snapshotDate: date, activationDate: activation, now: new Date(`${date}T16:00:00+08:00`),
    lots: [{ id: 1, symbol, initialQuantity: 120, unitCost: 100, openingFee: null, openedDate: activation,
      actualTradedAt: `${activation}T08:00:00+08:00`, registeredAt: `${activation}T08:01:00+08:00` }],
    participations: [{ id: 11, lotId: 1, userId: 101, allocatedQuantity: 100, remainingQuantity: 100, entryPrice: 100,
      startDate: activation, pauseDate: null, assignedAt: `${activation}T08:02:00+08:00`, updatedAt: `${activation}T08:02:00+08:00` }],
    sales: [], closures: [], observations: [], captureHistoryEvidence: true,
    quotes: [{ symbol, currency: 'USDT', price, priceDate: date, source: 'crypto_close_gate_1505',
      updatedAt: `${date}T15:05:03+08:00`, cutoffAt: `${date}T15:05:00+08:00` }], usdFx: null,
    usdtFx: { snapshotDate: date, pair: 'USDT/CNY', usdtCnyRate: rate, conversionPolicy: USDT_USD_PARITY_POLICY,
      source: `${USDT_USD_PARITY_SOURCE}_x_sina_usdcny${a !== date ? `_carried_A_anchor_${a}` : ''}`,
      asOf: `${a}T15:04:00+08:00`, lockedAt: `${date}T15:05:00+08:00`, carried: a !== date,
      forexSnapshotDate: a, usdCnyRate: rate, usdCnyAsOf: `${a}T15:04:00+08:00`, usdCnySource: 'sina_usdcny',
      usdtUsdRate: 1, usdtUsdAsOf: `${date}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE,
      observedAt: `${date}T15:05:03+08:00` } };
}
function closure(changes: Partial<StockTransferClosure> = {}): StockTransferClosure {
  return { id: 1, transferId: 91, participationId: 11, recipientParticipationId: 13, lotId: 1,
    fromUserId: 101, toUserId: 102, quantity: 40, entryPrice: 100, transferPrice: 80,
    countedTransferPrice: 80, entryCountedOffset: 0, rawRealizedPnl: 800, countedRealizedPnl: 800,
    rawRealizedPnlCny: 5600, countedRealizedPnlCny: 5600, currency: 'USDT', fxRate: 7,
    fxAsOf: '2026-11-26T09:59:00+08:00', effectiveAt: '2026-11-26T10:00:00+08:00',
    settlementDate: '2026-11-26', ...changes };
}
function transferred(d = day(), c = closure()): CryptoCalendarInput {
  return { ...d, participations: [
    ...d.participations.map(p => p.id === c.participationId ? { ...p, remainingQuantity: p.remainingQuantity - c.quantity } : p),
    { id: c.recipientParticipationId, lotId: c.lotId, userId: c.toUserId, allocatedQuantity: c.quantity,
      remainingQuantity: c.quantity, entryPrice: c.transferPrice,
      startDate: new Date(Date.parse(c.effectiveAt) + 8 * 60 * 60_000).toISOString().slice(0, 10), pauseDate: null,
      assignedAt: c.effectiveAt, updatedAt: c.effectiveAt }], transferClosures: [c] };
}
function history(d: CryptoCalendarInput): CryptoCalendarHistory {
  return { lots: d.lots, sales: d.sales, participations: d.participations, closures: d.closures,
    observations: d.observations ?? [], transferClosures: d.transferClosures, downsideRules: d.downsideRules,
    downsideMemberEpochs: d.downsideMemberEpochs, userTagDownsideOverrides: d.userTagDownsideOverrides };
}
function rule(percent = 20): StockLotDownsideRule {
  return { ledgerId: 37, categoryId, lotId: 1, userId: 7, version: 1, enabled: true, thresholdPrice: 100,
    downsidePercent: percent, baselineRawPrice: 100, baselineCountedPrice: 100, baselineStatus: 'ready',
    baselineSource: 'owner_threshold', startDate: activation, effectiveAt: `${activation}T00:00:00+08:00`,
    currency: 'USDT', createdAt: `${activation}T07:00:00+08:00` };
}
function stockInput(date = '2026-11-26', us = false) {
  const stock = us ? 'AAPL' : '600000.SH';
  const p: MemberCalendarParticipation = { id: 11, lotId: 1, userId: 101, symbol: stock, startDate: activation,
    historyStartDate: activation, participationEffectiveDate: activation, allocatedQuantity: 100,
    remainingQuantity: 60, entryPrice: 100, assignedAt: `${activation}T08:02:00+08:00` };
  const c = closure({ currency: us ? 'USD' : 'CNY', fxRate: us ? 7 : 1,
    rawRealizedPnlCny: us ? 5600 : 800, countedRealizedPnlCny: us ? 5600 : 800 });
  return { participations: [p], closures: [], transferClosures: [c],
    quotes: ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30'].map(priceDate => ({
      symbol: stock, priceDate, price: 70, source: us ? 'unified_close_yahoo' : 'price_snapshot',
      capturedAt: us ? `${priceDate}T21:00:03Z` : `${priceDate}T15:00:03+08:00` })),
    fx: ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30'].map(snapshotDate => ({ snapshotDate,
      usdCnyRate: snapshotDate >= '2026-11-27' ? 9 : 7 })),
    snapshotDates: [date], now: new Date('2026-11-30T16:00:00+08:00') };
}

describe('R1 append-only transfer calendar (pure offline)', () => {
  it('100 -> source60 + independent receiver40, no lots/sales/observation economics change', () => {
    const original = day(), d = transferred(original), before = hash(d);
    const p = buildCryptoPortfolioDailyPayload(d), base = buildCryptoPortfolioDailyPayload(original);
    expect(d.participations[0]).toMatchObject({ allocatedQuantity: 100, remainingQuantity: 60 });
    expect(p.members['101']).toMatchObject({ ready: true, costValue: 42000, realizedPnl: 5600, totalPnl: 18200 });
    expect(p.members['101'].nativePnl.USDT).toBe(2600);
    expect(p.members['102']).toMatchObject({ ready: true, costValue: 22400, totalPnl: 2800, realizedPnl: 0 });
    expect(p.members['102'].nativePnl.USDT).toBe(400);
    expect(p.total).toEqual(base.total); expect(p.observations).toEqual(base.observations);
    expect(p.historyEvidence!.transferClosures).toEqual(d.transferClosures); expect(hash(d)).toBe(before);
  });
  it('recipient existing same-lot segment stays immutable and aggregates with new id', () => {
    const d = day(), existing = { ...d.participations[0], id: 12, userId: 102,
      allocatedQuantity: 20, remainingQuantity: 20, entryPrice: 110 };
    const t = transferred({ ...d, participations: [...d.participations, existing] });
    const before = hash(existing), p = buildCryptoPortfolioDailyPayload(t);
    expect(t.participations.filter(p => p.userId === 102).map(p => p.id)).toEqual([12, 13]);
    expect(p.members['102'].nativePnl.USDT).toBe(1200); expect(p.members['102'].positionCount).toBe(1);
    expect(hash(existing)).toBe(before);
  });
  it('future closure counts for integrity but restores all100 before settlement, receiver excluded', () => {
    const d = transferred(day('2026-11-25'));
    const p = buildCryptoPortfolioDailyPayload(d);
    expect(p.members['101']).toMatchObject({ ready: true, realizedPnl: 0, costValue: 70000, totalPnl: 21000 });
    expect(p.members['102']).toMatchObject({ ready: true, positionCount: 0, totalPnl: 0 });
    expect(() => buildCryptoPortfolioDailyPayload({ ...d, transferClosures: [] })).toThrow('unverifiable_allocation_history');
  });
  it('weekend crypto 15:04:59 belongs today; exactly15:05 belongs next natural day', () => {
    const justBefore = closure({ effectiveAt: '2026-11-28T15:04:59+08:00', settlementDate: '2026-11-28',
      fxAsOf: '2026-11-27T15:04:00+08:00' });
    const atCutoff = { ...justBefore, effectiveAt: '2026-11-28T15:05:00+08:00', settlementDate: '2026-11-29' };
    const sat = buildCryptoPortfolioDailyPayload(transferred(day('2026-11-28'), atCutoff));
    const sun = buildCryptoPortfolioDailyPayload(transferred(day('2026-11-29'), atCutoff));
    expect(sat.members['101'].nativePnl.USDT).toBe(3000); expect(sat.members['102'].positionCount).toBe(0);
    expect(sun.members['101'].nativePnl.USDT).toBe(2600); expect(sun.members['102'].nativePnl.USDT).toBe(400);
    expect(buildCryptoPortfolioDailyPayload(transferred(day('2026-11-28'), justBefore)).members['102'].nativePnl.USDT).toBe(400);
    expect(() => buildCryptoPortfolioDailyPayload(transferred(day('2026-11-28'), {
      ...atCutoff, settlementDate: '2026-11-28' }))).toThrow('invalid_transfer_closure_history');
  });
  it('15:06 receiver actual-day start is immediate evidence, but only enters next snapshot', () => {
    const c = closure({ effectiveAt: '2026-11-26T15:06:00+08:00', settlementDate: '2026-11-27' });
    const current = transferred(day('2026-11-27'), c);
    current.participations = current.participations.map(p => p.id === 13 ? { ...p, startDate: '2026-11-26' } : p);
    const oldInput = day('2026-11-26'), saved = buildCryptoPortfolioDailyPayload(oldInput), before = hash(saved);
    const past = buildCryptoPortfolioDailyPayload({ ...oldInput, participations: current.participations, transferClosures: [c] });
    expect(past.members['101'].nativePnl.USDT).toBe(3000); expect(past.members['102'].positionCount).toBe(0);
    expect(buildCryptoPortfolioDailyPayload(current).members['102'].nativePnl.USDT).toBe(400);
    const r = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [saved],
      history: { ...history(current), userTagDownsideOverrides: [exemption] }, now: current.now });
    expect(r.payloads[0].members['101'].nativePnl.USDT).toBe(3000); expect(hash(saved)).toBe(before);
    const s = stockInput('2026-11-26'), stockClosure = { ...s.transferClosures[0], effectiveAt: c.effectiveAt, settlementDate: c.settlementDate };
    const receiver = { ...s.participations[0], id: 13, userId: 102, startDate: '2026-11-26',
      participationEffectiveDate: '2026-11-26', assignedAt: c.effectiveAt, allocatedQuantity: 40, remainingQuantity: 40, entryPrice: 80 };
    expect(buildMemberStockCalendar({ ...s, participations: [receiver], transferClosures: [stockClosure] })).toEqual([]);
    expect(buildMemberStockCalendar({ ...s, participations: [receiver], transferClosures: [stockClosure],
      snapshotDates: ['2026-11-27'] })[0]).toMatchObject({ ready: true, totalPnl: 400 });
  });
  it('receiver inclusive assignedAt cutoff only when valid new transfer segment', () => {
    const c = closure({ effectiveAt: '2026-11-26T15:04:59+08:00' }), d = transferred(day(), c);
    const ps = d.participations.map(p => p.id === 13 ? { ...p,
      updatedAt: '2026-11-26T15:05:00+08:00' } : p);
    expect(buildCryptoPortfolioDailyPayload({ ...d, participations: ps }).members['102'].ready).toBe(true);
    expect(() => buildCryptoPortfolioDailyPayload({ ...d, participations: ps.map(p => p.id === 13 ? { ...p,
      updatedAt: '2026-11-26T15:05:01+08:00' } : p) })).toThrow('unverifiable_allocation_history');
    expect(() => buildCryptoPortfolioDailyPayload({ ...d, participations: ps.map(p => p.id === 13 ? { ...p,
      assignedAt: '2026-11-26T15:05:00+08:00' } : p) })).toThrow('invalid_transfer_recipient_history');
  });
  it.each([false, true])('future transfer/new recipient does not corrupt earlier source history capture=%s', capture => {
    const oldInput = { ...day('2026-11-25'), captureHistoryEvidence: capture };
    const old = buildCryptoPortfolioDailyPayload(oldInput), before = hash(old);
    const current = transferred(day('2026-11-29'));
    const result = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [old],
      history: { ...history(current), userTagDownsideOverrides: [exemption] }, now: current.now });
    expect(result.payloads[0].members['101']).toMatchObject({ ready: true, costValue: 70000, totalPnl: 21000 });
    expect(result.payloads[0].members['102']).toBeUndefined();
    expect(result.payloads[0].historyEvidence).toBe(old.historyEvidence); expect(hash(old)).toBe(before);
  });
  it('unverified recovered publication proof can reconcile future transfer without blanket trust', () => {
    const old = buildCryptoPortfolioDailyPayload({ ...day('2026-11-25'), captureHistoryEvidence: false });
    const h = { ...history(transferred(day('2026-11-29'))), userTagDownsideOverrides: [exemption] };
    const r = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [old], history: h,
      publicationHistoryByDate: { '2026-11-25': { history: h, verifiedTotal: false,
        verifiedMemberIds: [], verifiedObservationIds: [] } }, now: new Date('2026-11-29T16:00:00+08:00') });
    expect(r.payloads[0].members['101']).toMatchObject({ ready: true, totalPnl: 21000 });
  });
  it('future transfer never launders ordinary allocation edits or deletion', () => {
    const old = buildCryptoPortfolioDailyPayload({ ...day('2026-11-25'), captureHistoryEvidence: false });
    const current = transferred(day('2026-11-29'));
    for (const edits of [ { updatedAt: '2026-11-29T09:00:00+08:00' },
      { allocatedQuantity: 110, remainingQuantity: 70 }, { startDate: '2026-11-29', updatedAt: '2026-11-29T09:00:00+08:00' } ]) {
      const h = { ...history(current), userTagDownsideOverrides: [exemption],
        participations: current.participations.map(p => p.id === 11 ? { ...p, ...edits } : p) };
      const r = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [old], history: h, now: current.now });
      expect(r.payloads[0].members['101']).toMatchObject({ ready: false, totalPnl: null });
    }
    const captured = buildCryptoPortfolioDailyPayload(day('2026-11-25'));
    const r = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [captured],
      history: { ...history(current), participations: current.participations.filter(p => p.id !== 11), userTagDownsideOverrides: [exemption] },
      now: current.now });
    expect(r.payloads[0].members['101'].ready).toBe(false);
  });
  it('already sold20 then transfers40: source retains allocated100, only remaining40 open', () => {
    const d = day();
    const sold = { ...d, participations: d.participations.map(p => ({ ...p, remainingQuantity: 80 })),
      sales: [{ lotId: 1, eventId: 7, quantity: 20, eventQuantity: 20, salePrice: 90, transactionFee: null, closeDate: '2026-11-25' }],
      closures: [{ participationId: 11, eventId: 7, quantity: 20, salePrice: 90, closeDate: '2026-11-25' }] };
    const t = transferred(sold), p = buildCryptoPortfolioDailyPayload(t);
    expect(t.participations[0]).toMatchObject({ allocatedQuantity: 100, remainingQuantity: 40 });
    expect(p.members['101'].nativePnl.USDT).toBe(2200); expect(p.members['101'].realizedPnl).toBe(7000);
    expect(p.total).toEqual(buildCryptoPortfolioDailyPayload(sold).total);
  });
  it('real sell after transfer closes source60/receiver40 exactly once, not a fake transfer sale', () => {
    const d = transferred(day('2026-11-27'));
    const sold = { ...d, participations: d.participations.map(p => ({ ...p, remainingQuantity: 0 })),
      sales: [{ lotId: 1, eventId: 8, quantity: 100, eventQuantity: 100, salePrice: 60, transactionFee: null, closeDate: '2026-11-27' }],
      closures: [{ participationId: 11, eventId: 8, quantity: 60, salePrice: 60, closeDate: '2026-11-27' },
        { participationId: 13, eventId: 8, quantity: 40, salePrice: 60, closeDate: '2026-11-27' }] };
    const p = buildCryptoPortfolioDailyPayload(sold);
    expect(p.members['101']).toMatchObject({ ready: true, positionCount: 0, realizedPnl: 22400 });
    expect(p.members['102']).toMatchObject({ ready: true, positionCount: 0, realizedPnl: 5600 });
    expect(p.total).toEqual(buildCryptoPortfolioDailyPayload({ ...sold, participations: [], closures: [], transferClosures: [] }).total);
    expect(() => buildCryptoPortfolioDailyPayload({ ...sold, closures: [...sold.closures,
      { participationId: 11, eventId: 99, quantity: 40, salePrice: 80, closeDate: '2026-11-26' }] })).toThrow('unverifiable_allocation_history');
  });
  it('frozen transfer native/CNY unaffected by current FX; daily stock+FX reconciles', () => {
    const prior = buildCryptoPortfolioDailyPayload(transferred(day('2026-11-26', 70, 7)));
    const d = transferred(day('2026-11-27', 70, 9));
    const p = buildCryptoPortfolioDailyPayload({ ...d, previous: prior });
    expect(p.members['101']).toMatchObject({ realizedPnl: 5600, floatingPnl: 16200, totalPnl: 21800,
      stockDailyPnl: 0, fxDailyPnl: 3600, dailyPnl: 3600 });
    expect(p.members['101'].nativePnl.USDT).toBe(2600);
    expect(buildCryptoPortfolioDailyPayload({ ...d, usdtFx: null }).members['101']).toMatchObject({
      ready: false, totalPnl: null, nativePnl: { USDT: null }, dailyPnlReason: 'missing_historical_fx' });
  });
  it('different user rules/new epochs; later exempt or retro revision never unlocks source transferred PnL', () => {
    const c = closure({ countedTransferPrice: 96, countedRealizedPnl: 160, countedRealizedPnlCny: 1120 });
    const before = { ...day('2026-11-25'), downsideRules: [rule()] };
    const d = { ...transferred(day('2026-11-26'), c), downsideRules: [rule()], downsideMemberEpochs: [{
      ledgerId: 37, categoryId, lotId: 1, participationId: 13, userId: 102, effectiveAt: c.effectiveAt,
      rawPrice: 80, countedPrice: 96, entryCountedOffset: 16, ruleVersion: 1 }] };
    const oldBefore = buildCryptoPortfolioDailyPayload(before), oldAfter = buildCryptoPortfolioDailyPayload(d);
    expect(oldAfter.members['101'].nativePnl.USDT).toBe(520);
    expect(oldAfter.members['102'].nativePnl.USDT).toBe(80);
    const r = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [oldBefore, oldAfter],
      history: { ...history(d), userTagDownsideOverrides: [exemption] }, now: new Date('2026-11-29T16:00:00+08:00') });
    expect(r.payloads[0].members['101'].nativePnl.USDT).toBe(3000);
    expect(r.payloads[1].members['101'].nativePnl.USDT).toBe(1960);
    expect(r.payloads[1].members['101'].realizedPnl).toBe(1120);
    expect(r.payloads[1].members['102'].nativePnl.USDT).toBe(80);
    const changed = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [oldAfter],
      history: { ...history(d), downsideRules: [rule(50)] }, now: new Date('2026-11-29T16:00:00+08:00') });
    expect(changed.payloads[0].members['101'].realizedPnl).toBe(1120);
    expect(changed.payloads[0].historyEvidence).toBe(oldAfter.historyEvidence);
  });
  it('ordinary legacy payload has byte-identical builder output with omitted/undefined/empty transfer input', () => {
    const d = day(), plain = buildCryptoPortfolioDailyPayload(d);
    expect(plain.historyEvidence).not.toHaveProperty('transferClosures');
    expect(hash(buildCryptoPortfolioDailyPayload({ ...d, transferClosures: undefined }))).toBe(hash(plain));
    expect(buildCryptoPortfolioDailyPayload({ ...d, transferClosures: [], captureHistoryEvidence: false })).toEqual(
      buildCryptoPortfolioDailyPayload({ ...d, captureHistoryEvidence: false }));
    const result = revalueCryptoPortfolioDailyPayloads({ categoryId, originalPayloads: [plain], history: history(d), now: d.now });
    expect(result.payloads[0]).toBe(plain); expect(hash(plain)).toBe(hash(buildCryptoPortfolioDailyPayload(d)));
  });
  it('duplicate, altered frozen FX, coalesced recipient and missing transfer ledger fail closed', () => {
    const d = transferred();
    expect(() => buildCryptoPortfolioDailyPayload({ ...d, transferClosures: [closure(), closure()] })).toThrow('duplicate_transfer_closure_history');
    expect(() => buildCryptoPortfolioDailyPayload({ ...d, transferClosures: [closure({ countedRealizedPnlCny: 1 })] })).toThrow('invalid_transfer_closure_history');
    expect(() => buildCryptoPortfolioDailyPayload({ ...d, participations: d.participations.map(p => p.id === 13 ? {
      ...p, allocatedQuantity: 60, remainingQuantity: 60 } : p) })).toThrow('invalid_transfer_recipient_history');
  });

  it.each([false, true])('original stock calendar uses settlement A-day even when US price is carried us=%s', us => {
    const before = buildMemberStockCalendar(stockInput('2026-11-25', us))[0];
    const after = buildMemberStockCalendar(stockInput('2026-11-26', us))[0];
    expect(before).toMatchObject({ ready: true, realizedPnl: 0 }); expect(before.nativePnl[us ? 'USD' : 'CNY']).toBe(3000);
    expect(after).toMatchObject({ ready: true, realizedPnl: us ? 5600 : 800 });
    expect(after.nativePnl[us ? 'USD' : 'CNY']).toBe(2600);
    expect(after.totalPnl).toBe(us ? 18200 : 2600);
  });
  it('original USD calendar freezes CNY and excludes frozen component from FX daily movement', () => {
    const p = buildMemberStockCalendar(stockInput('2026-11-27', true))[0];
    expect(p).toMatchObject({ ready: true, totalPnl: 21800, realizedPnl: 5600,
      stockDailyPnl: 0, fxDailyPnl: 3600, dailyPnl: 3600 });
    const noFx = buildMemberStockCalendar({ ...stockInput('2026-11-27', true), fx: [] })[0];
    expect(noFx).toMatchObject({ ready: false, totalPnl: null, dailyPnlReason: 'missing_historical_fx' });
  });
  it('stock existing receiver segment + new transfer segment aggregate without retroactive ownership', () => {
    const d = stockInput(), existing = { ...d.participations[0], id: 12, userId: 102, entryPrice: 110,
      allocatedQuantity: 20, remainingQuantity: 20 };
    const recipient = { ...existing, id: 13, entryPrice: 80, allocatedQuantity: 40, remainingQuantity: 40,
      startDate: '2026-11-26', participationEffectiveDate: '2026-11-26', assignedAt: closure().effectiveAt };
    const before = buildMemberStockCalendar({ ...d, participations: [existing, recipient], snapshotDates: ['2026-11-25'] })[0];
    const after = buildMemberStockCalendar({ ...d, participations: [existing, recipient] })[0];
    expect(before.nativePnl.CNY).toBe(800); expect(after.nativePnl.CNY).toBe(1200);
    expect(after.positionCount).toBe(1); expect(existing.remainingQuantity).toBe(20);
  });
  it('single-member source-only/receiver-only input ignores unrelated crypto closures', () => {
    const s = stockInput(), unrelated = closure({ id: 100, transferId: 100, participationId: 111,
      recipientParticipationId: 113, lotId: 2 });
    const receiver = { ...s.participations[0], id: 13, userId: 102, entryPrice: 80,
      allocatedQuantity: 40, remainingQuantity: 40, startDate: '2026-11-26',
      participationEffectiveDate: '2026-11-26', assignedAt: closure().effectiveAt };
    expect(buildMemberStockCalendar({ ...s, transferClosures: [...s.transferClosures, unrelated] })[0]).toMatchObject({ ready: true, totalPnl: 2600 });
    expect(buildMemberStockCalendar({ ...s, participations: [receiver],
      transferClosures: [...s.transferClosures, unrelated] })[0]).toMatchObject({ ready: true, totalPnl: 400 });
  });
  it('stock full sell after transfer and fullQuantity guards reject double close', () => {
    const d = stockInput('2026-11-27');
    const sold = { ...d, participations: d.participations.map(p => ({ ...p, remainingQuantity: 0 })),
      closures: [{ participationId: 11, quantity: 60, salePrice: 60, closeDate: '2026-11-27' }] };
    expect(buildMemberStockCalendar(sold)[0]).toMatchObject({ ready: true, realizedPnl: 3200, positionCount: 0 });
    expect(buildMemberStockCalendar({ ...sold, closures: [{ ...sold.closures[0], quantity: 100 }] })[0]).toMatchObject({ ready: false, totalPnl: null });
    expect(buildMemberStockCalendar({ ...d, participations: d.participations.map(p => ({ ...p, allocatedQuantity: undefined })) })[0]).toMatchObject({ ready: false });
  });
});

describe('R1 recipient real entry proof and legacy rule calendars (pure offline)', () => {
  const recipient = (): StockTransferSegment => ({ ...transferred().participations[1], symbol });
  const legacyRule = (currency: StockLotDownsideRule['currency'] = 'USDT'): StockLotDownsideRule => ({
    ...rule(), currency, startDate: undefined, baselineSource: 'verified_close',
  });
  const sourceEpoch = () => ({
    ledgerId: 37, categoryId, lotId: 1, participationId: 11, userId: 101,
    effectiveAt: `${activation}T08:02:00+08:00`, rawPrice: 100, countedPrice: 100, entryCountedOffset: 0,
  });
  it('no birth is undefined; unrelated damaged rows are outside the single participation scope', () => {
    const unrelated = closure({ id: -1, participationId: 111, recipientParticipationId: 113 });
    expect(stockTransferRecipientEntryProof([unrelated], recipient())).toBeUndefined();
    expect(stockTransferRecipientEntryProof([unrelated, closure()], recipient())).toBe(closure().effectiveAt);
    expect(stockTransferRecipientEntryProof([closure()], { ...recipient(), id: 11, userId: 101,
      allocatedQuantity: 100, entryPrice: 100 })).toBeUndefined();
  });
  it('valid multi-source birth sums allocations, is pure, and matches equivalent timestamp representations', () => {
    const half = closure({ quantity: 20, rawRealizedPnl: 400, countedRealizedPnl: 400,
      rawRealizedPnlCny: 2800, countedRealizedPnlCny: 2800 });
    const rows = [half, { ...half, id: 2, participationId: 12 }], p = recipient(), before = hash({ rows, p });
    expect(stockTransferRecipientEntryProof(rows, p)).toBe(half.effectiveAt);
    expect(stockTransferRecipientEntryProof(rows, { ...p, assignedAt: new Date(half.effectiveAt).toISOString() })).toBe(half.effectiveAt);
    expect(hash({ rows, p })).toBe(before);
  });
  it.each([
    { lotId: 2 }, { userId: 103 }, { lotId: undefined }, { userId: undefined },
    { allocatedQuantity: 41 }, { allocatedQuantity: undefined }, { entryPrice: 81 },
    { assignedAt: '2026-11-26T10:00:01+08:00' }, { assignedAt: '2026-11-26T09:59:59+08:00' },
    { assignedAt: null }, { startDate: '2026-11-27' }, { startDate: null },
  ])('damaged receiver identity/economic/time proof fails closed %j', edits => {
    expect(() => stockTransferRecipientEntryProof([closure()], { ...recipient(), ...edits })).toThrow('invalid_transfer_recipient_history');
  });
  it.each([
    { rawRealizedPnl: 1 }, { countedRealizedPnl: 1 }, { rawRealizedPnlCny: 1 },
    { countedRealizedPnlCny: 1 }, { fxAsOf: '2026-11-26T10:00:01+08:00' },
    { currency: 'CNY' as const }, { settlementDate: '2026-11-25' },
  ])('damaged frozen economics/FX/settlement fail closed %j', edits => {
    expect(() => stockTransferRecipientEntryProof([closure(edits)], recipient())).toThrow('invalid_transfer_closure_history');
  });
  it('duplicates and conflicting births fail closed; exact actual Beijing day is not settlement day', () => {
    expect(() => stockTransferRecipientEntryProof([closure(), closure()], recipient())).toThrow('duplicate_transfer_closure_history');
    const half = closure({ quantity: 20, rawRealizedPnl: 400, countedRealizedPnl: 400,
      rawRealizedPnlCny: 2800, countedRealizedPnlCny: 2800 });
    expect(() => stockTransferRecipientEntryProof([half, { ...half, id: 2, participationId: 12,
      transferId: 92 }], recipient())).toThrow('invalid_transfer_recipient_history');
    const outgoing = closure({ id: 2, transferId: 92, participationId: 13, recipientParticipationId: 14,
      fromUserId: 102, toUserId: 103, entryPrice: 80, transferPrice: 70, countedTransferPrice: 70,
      quantity: 20, rawRealizedPnl: 200, countedRealizedPnl: 200, rawRealizedPnlCny: 1400,
      countedRealizedPnlCny: 1400, effectiveAt: '2026-11-27T10:00:00+08:00', settlementDate: '2026-11-27' });
    expect(stockTransferRecipientEntryProof([closure(), outgoing], recipient())).toBe(closure().effectiveAt);
    expect(() => stockTransferRecipientEntryProof([closure(), { ...outgoing, countedRealizedPnlCny: 1 }], recipient()))
      .toThrow('invalid_transfer_closure_history');
    const c = closure({ effectiveAt: '2026-11-26T15:06:00+08:00', settlementDate: '2026-11-27' });
    expect(stockTransferRecipientEntryProof([c], { ...recipient(), assignedAt: c.effectiveAt })).toBe(c.effectiveAt);
    expect(() => stockTransferRecipientEntryProof([c], { ...recipient(), assignedAt: c.effectiveAt,
      startDate: c.settlementDate })).toThrow('invalid_transfer_recipient_history');
  });
  it('crypto receiver has zero entry PnL and later its own legacy-rule PnL without epoch/historical quote', () => {
    const c = closure({ countedTransferPrice: 96, countedRealizedPnl: 160, countedRealizedPnlCny: 1120 });
    const d = { ...transferred(day('2026-11-26', 80), c), downsideRules: [legacyRule()],
      downsideMemberEpochs: [sourceEpoch()], historicalQuotes: [] }, before = hash(d);
    const entry = buildCryptoPortfolioDailyPayload(d);
    expect(entry.members['102']).toMatchObject({ ready: true, totalPnl: 0, realizedPnl: 0, nativePnl: { USDT: 0 } });
    const next = buildCryptoPortfolioDailyPayload({ ...d, ...day('2026-11-27', 70), participations: d.participations,
      transferClosures: d.transferClosures, downsideRules: d.downsideRules, downsideMemberEpochs: d.downsideMemberEpochs,
      historicalQuotes: [], previous: entry });
    expect(next.members['102']).toMatchObject({ ready: true, totalPnl: 560, nativePnl: { USDT: 80 } });
    expect(next.members['101']).toMatchObject({ ready: true, realizedPnl: 1120, nativePnl: { USDT: 520 } });
    const revised = buildCryptoPortfolioDailyPayload({ ...d, ...day('2026-11-27', 70), participations: d.participations,
      transferClosures: d.transferClosures, downsideRules: [{ ...legacyRule(), downsidePercent: 50 }],
      downsideMemberEpochs: d.downsideMemberEpochs, historicalQuotes: [] });
    expect(revised.members['102'].nativePnl.USDT).toBe(200);
    const later = { ...d, ...day('2026-11-27', 70), participations: d.participations,
      transferClosures: d.transferClosures, downsideRules: d.downsideRules, downsideMemberEpochs: d.downsideMemberEpochs,
      historicalQuotes: [] };
    const exempt = buildCryptoPortfolioDailyPayload({ ...later, userTagDownsideOverrides: [{ ...exemption, targetUserId: 102 }] });
    expect(exempt.members['102']).toMatchObject({ ready: true, nativePnl: { USDT: 400 } });
    expect(exempt.members['101']).toEqual(buildCryptoPortfolioDailyPayload(later).members['101']);
    expect(d.downsideMemberEpochs.map(e => e.participationId)).toEqual([11]); expect(hash(d)).toBe(before);
  });
  it('stock receiver uses real entry under active legacy rule, not source offset or unavailable historical quote', () => {
    const d = stockInput(), c = { ...d.transferClosures[0], countedTransferPrice: 96,
      countedRealizedPnl: 160, countedRealizedPnlCny: 160 };
    const receiver = { ...d.participations[0], id: 13, userId: 102, entryPrice: 80,
      allocatedQuantity: 40, remainingQuantity: 40, startDate: '2026-11-26',
      participationEffectiveDate: '2026-11-26', assignedAt: c.effectiveAt };
    const r = legacyRule('CNY'), epochs = [sourceEpoch()], before = hash({ d, receiver, r, epochs });
    const base = { ...d, participations: [receiver], transferClosures: [c], downsideRules: [r], downsideMemberEpochs: epochs };
    const entry = buildMemberStockCalendar({ ...base, quotes: [{ ...d.quotes[2], price: 80 }] })[0];
    expect(entry).toMatchObject({ ready: true, totalPnl: 0, realizedPnl: 0 });
    const next = buildMemberStockCalendar({ ...base, snapshotDates: ['2026-11-27'], quotes: [d.quotes[3]] })[0];
    expect(next).toMatchObject({ ready: true, totalPnl: 80 });
    expect(buildMemberStockCalendar({ ...base, snapshotDates: ['2026-11-27'], quotes: [d.quotes[3]],
      downsideMemberEpochs: [...epochs, { ...epochs[0], participationId: 13, userId: 103,
        effectiveAt: c.effectiveAt, rawPrice: 100, countedPrice: 100, entryCountedOffset: 0 }] })[0])
      .toMatchObject({ ready: true, totalPnl: 80 });
    const revised = buildMemberStockCalendar({ ...base, snapshotDates: ['2026-11-27'], quotes: [d.quotes[3]],
      downsideRules: [{ ...r, downsidePercent: 50 }] })[0];
    expect(revised).toMatchObject({ ready: true, totalPnl: 200 });
    const selected = stockUserDownsideRules([r], [{ ...exemption, targetUserId: 102 }], 102, categoryId);
    expect(buildMemberStockCalendar({ ...base, snapshotDates: ['2026-11-27'], quotes: [d.quotes[3]],
      downsideRules: selected })[0]).toMatchObject({ ready: true, totalPnl: 400 });
    expect(buildMemberStockCalendar({ ...d, transferClosures: [c], downsideRules: [r], downsideMemberEpochs: epochs })[0])
      .toMatchObject({ ready: true, realizedPnl: 160, totalPnl: 520 });
    expect(epochs.map(e => e.participationId)).toEqual([11]); expect(hash({ d, receiver, r, epochs })).toBe(before);
  });
});

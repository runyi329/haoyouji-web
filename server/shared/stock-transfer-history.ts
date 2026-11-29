import type { StockTransferClosure } from '../../shared/stock-participation-transfer';
import { parsePortfolioInstrument, isValidCryptoPortfolioQuantity } from '../../shared/portfolio-instruments';
import { cryptoPortfolioCutoffAt, getCryptoPortfolioTradeSettlementDate } from '../../shared/crypto-portfolio-policy';
import { isStockMarketSession, isStockSessionDate, shiftStockSessionDate } from '../../shared/stock-market-session';

export type StockTransferSegment = {
  id: number; lotId?: number; userId?: number; symbol: string; entryPrice: number;
  startDate: string | null; assignedAt?: string | null; allocatedQuantity?: number;
};
const same = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b)
  && Math.abs(a - b) <= Math.max(1e-8, Math.abs(b) * 1e-10);

/** Pure append-only evidence validation. No quote/rule/FX is recomputed here. */
export function assertStockTransferClosure(row: StockTransferClosure, symbol: string): void {
  const instrument = parsePortfolioInstrument(symbol);
  const ids = [row.id, row.transferId, row.participationId, row.recipientParticipationId, row.lotId, row.fromUserId, row.toUserId];
  const at = Date.parse(row.effectiveAt), fxAt = Date.parse(row.fxAsOf);
  if (!instrument || ids.some(id => !Number.isSafeInteger(id) || id <= 0)
    || row.participationId === row.recipientParticipationId || row.fromUserId === row.toUserId
    || instrument.currency !== row.currency || !Number.isFinite(row.quantity) || row.quantity <= 0
    || instrument.market === 'CRYPTO' && !isValidCryptoPortfolioQuantity(row.quantity)
    || [row.entryPrice, row.transferPrice, row.countedTransferPrice, row.fxRate].some(n => !Number.isFinite(n) || n <= 0)
    || !Number.isFinite(row.entryCountedOffset) || !Number.isFinite(at) || !Number.isFinite(fxAt) || fxAt > at
    || !isStockSessionDate(row.settlementDate)
    || !same(row.rawRealizedPnl, (row.entryPrice - row.transferPrice) * row.quantity)
    || !same(row.countedRealizedPnl, (row.entryPrice - row.countedTransferPrice + row.entryCountedOffset) * row.quantity)
    || !same(row.rawRealizedPnlCny, row.rawRealizedPnl * row.fxRate)
    || !same(row.countedRealizedPnlCny, row.countedRealizedPnl * row.fxRate)
    || row.currency === 'CNY' && row.fxRate !== 1) throw new Error('invalid_transfer_closure_history');
  let earliest = getCryptoPortfolioTradeSettlementDate(row.effectiveAt);
  if (instrument.market !== 'CRYPTO') {
    let found = false;
    for (let i = 0; i < 40; i++, earliest = shiftStockSessionDate(earliest, 1)) {
      if (isStockMarketSession(earliest, 'A')) { found = true; break; }
    }
    if (!found || !isStockMarketSession(row.settlementDate, 'A')) throw new Error('invalid_transfer_closure_history');
  }
  if (row.settlementDate < earliest || at >= cryptoPortfolioCutoffAt(row.settlementDate).getTime())
    throw new Error('invalid_transfer_closure_history');
}

/** Isolated calendar scopes may contain only the source or only the receiver. */
export function stockTransferHistoryIndex(rows: readonly StockTransferClosure[], segments: readonly StockTransferSegment[]) {
  const byId = new Map(segments.map(p => [p.id, p]));
  const outgoing = new Map<number, StockTransferClosure[]>(), incoming = new Map<number, StockTransferClosure[]>();
  const seen = new Set<number>(), seenSource = new Set<string>();
  for (const row of rows) {
    const source = byId.get(row.participationId), recipient = byId.get(row.recipientParticipationId);
    if (!source && !recipient) continue;
    assertStockTransferClosure(row, (source ?? recipient)!.symbol);
    const key = `${row.transferId}:${row.participationId}`;
    if (seen.has(row.id) || seenSource.has(key)) throw new Error('duplicate_transfer_closure_history');
    seen.add(row.id); seenSource.add(key);
    if (source && (source.lotId !== undefined && source.lotId !== row.lotId
      || source.userId !== undefined && source.userId !== row.fromUserId || !same(source.entryPrice, row.entryPrice)
      || source.startDate && source.startDate > row.settlementDate
      || source.assignedAt && Date.parse(source.assignedAt) > Date.parse(row.effectiveAt)))
      throw new Error('invalid_transfer_source_history');
    if (recipient && (recipient.lotId !== undefined && recipient.lotId !== row.lotId
      || recipient.userId !== undefined && recipient.userId !== row.toUserId
      || !same(recipient.entryPrice, row.transferPrice) || !recipient.startDate
      || !isStockSessionDate(recipient.startDate)
      || recipient.startDate < new Date(Date.parse(row.effectiveAt) + 8 * 60 * 60_000).toISOString().slice(0, 10)
      || !recipient.assignedAt || !Number.isFinite(Date.parse(recipient.assignedAt))
      || Date.parse(recipient.assignedAt) < Date.parse(row.effectiveAt)))
      throw new Error('invalid_transfer_recipient_history');
    const out = outgoing.get(row.participationId) ?? []; out.push(row); outgoing.set(row.participationId, out);
    const into = incoming.get(row.recipientParticipationId) ?? []; into.push(row); incoming.set(row.recipientParticipationId, into);
  }
  for (const [id, closures] of incoming) {
    const p = byId.get(id);
    if (p?.allocatedQuantity !== undefined && !same(p.allocatedQuantity, closures.reduce((n, c) => n + c.quantity, 0)))
      throw new Error('invalid_transfer_recipient_history');
  }
  return { outgoing, incoming };
}

/** A receiver's immutable business entry, never a historical market quote or source rule carry. */
export function stockTransferRecipientEntryProof(
  rows: readonly StockTransferClosure[], segment: StockTransferSegment,
): string | undefined {
  if (!rows.some(row => row.recipientParticipationId === segment.id)) return undefined;
  // Validate only this participation scope, including any later outgoing closures.
  const births = stockTransferHistoryIndex(rows, [segment]).incoming.get(segment.id)!;
  const birth = births[0], effectiveAt = Date.parse(birth.effectiveAt);
  const actualDate = new Date(effectiveAt + 8 * 60 * 60_000).toISOString().slice(0, 10);
  if (!Number.isSafeInteger(segment.id) || segment.id <= 0
    || !Number.isSafeInteger(segment.lotId) || segment.lotId! <= 0
    || !Number.isSafeInteger(segment.userId) || segment.userId! <= 0
    || segment.allocatedQuantity === undefined || !Number.isFinite(segment.allocatedQuantity) || segment.allocatedQuantity <= 0
    || Date.parse(segment.assignedAt ?? '') !== effectiveAt || segment.startDate !== actualDate
    || births.some(row => row.transferId !== birth.transferId || Date.parse(row.effectiveAt) !== effectiveAt))
    throw new Error('invalid_transfer_recipient_history');
  return birth.effectiveAt;
}

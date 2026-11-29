import type { StockTransferClosure } from '../../shared/stock-participation-transfer';
import { aggregateFrozenStockSaleAmounts } from '../stock-sale-fx-locks';

type TransferAggregate = {
  quantity: number;
  rawRealizedPnl: number;
  countedRealizedPnl: number;
  rawRealizedPnlCny: number;
  countedRealizedPnlCny: number;
  buyValueCny: number;
  rawSellValueCny: number;
  countedSellValueCny: number;
  fxRate: number | null;
  fxLockedAt: string | null;
};
type FrozenAmounts = ReturnType<typeof aggregateFrozenStockSaleAmounts>;

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const positive = (n: unknown): n is number => finite(n) && n > 0;
// Match the precision tolerance of the persisted transfer-history contract.
const sameAmount = (a: number, b: number): boolean => finite(a) && finite(b)
  && Math.abs(a - b) <= Math.max(1e-8, Math.abs(b) * 1e-10);
const checkedSum = (a: number, b: number): number => {
  const sum = a + b;
  if (!finite(sum)) throw new Error('invalid_transfer_portfolio_amount');
  return sum;
};
const latestTimestamp = (a: string | null, b: string | null): string | null => {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
};

/** Only validate immutable economics here; ownership/calendar validation belongs to the backend. */
function assertClosureEconomics(c: StockTransferClosure): void {
  if (!positive(c.quantity) || !positive(c.fxRate)
    || ![c.entryPrice, c.transferPrice, c.countedTransferPrice].every(positive)
    || !finite(c.entryCountedOffset)
    || !['CNY', 'USD', 'USDT'].includes(c.currency)
    || c.currency === 'CNY' && c.fxRate !== 1
    || !Number.isFinite(Date.parse(c.effectiveAt))
    || !sameAmount(c.rawRealizedPnl, (c.entryPrice - c.transferPrice) * c.quantity)
    || !sameAmount(c.countedRealizedPnl,
      (c.entryPrice - c.countedTransferPrice + c.entryCountedOffset) * c.quantity)
    || !sameAmount(c.rawRealizedPnlCny, c.rawRealizedPnl * c.fxRate)
    || !sameAmount(c.countedRealizedPnlCny, c.countedRealizedPnl * c.fxRate)) {
    throw new Error('invalid_transfer_closure_economics');
  }
}

/** Source-only closure totals. A receiver starts at its own transfer price, never the source basis.
 * Stored CNY P&L is authoritative; derived values use each closure's SAVED rate only.
 * countedSellValueCny is the effective exit value after the frozen entry offset, so the shared
 * buyValueCny minus countedSellValueCny retains the counterparty counted-return identity.
 * effectiveAt is the transfer lock time; fxAsOf is merely the quote's observation time.
 */
export function aggregateTransferClosuresByParticipation(
  closures: readonly StockTransferClosure[],
): Map<number, TransferAggregate> {
  const result = new Map<number, TransferAggregate>();
  for (const c of closures) {
    assertClosureEconomics(c);
    const buyValueCny = c.entryPrice * c.quantity * c.fxRate;
    const rawSellValueCny = c.transferPrice * c.quantity * c.fxRate;
    const countedSellValueCny = buyValueCny - c.countedRealizedPnlCny;
    if (![buyValueCny, rawSellValueCny, countedSellValueCny].every(finite)) {
      throw new Error('invalid_transfer_portfolio_amount');
    }
    const previous = result.get(c.participationId);
    result.set(c.participationId, {
      quantity: checkedSum(previous?.quantity ?? 0, c.quantity),
      rawRealizedPnl: checkedSum(previous?.rawRealizedPnl ?? 0, c.rawRealizedPnl),
      countedRealizedPnl: checkedSum(previous?.countedRealizedPnl ?? 0, c.countedRealizedPnl),
      rawRealizedPnlCny: checkedSum(previous?.rawRealizedPnlCny ?? 0, c.rawRealizedPnlCny),
      countedRealizedPnlCny: checkedSum(previous?.countedRealizedPnlCny ?? 0, c.countedRealizedPnlCny),
      buyValueCny: checkedSum(previous?.buyValueCny ?? 0, buyValueCny),
      rawSellValueCny: checkedSum(previous?.rawSellValueCny ?? 0, rawSellValueCny),
      countedSellValueCny: checkedSum(previous?.countedSellValueCny ?? 0, countedSellValueCny),
      fxRate: previous ? previous.fxRate === c.fxRate ? c.fxRate : null : c.fxRate,
      fxLockedAt: latestTimestamp(previous?.fxLockedAt ?? null, c.effectiveAt),
    });
  }
  return result;
}

/** Compose virtual transfer closures with real sales, without creating a sale or wallet movement.
 * Null real-sale evidence propagates per field; a known transfer cannot erase an unknown baseline.
 */
export function frozenTransferredParticipationAmounts(
  base: FrozenAmounts | undefined,
  transferAggregate: TransferAggregate | undefined,
  counted = false,
): FrozenAmounts {
  const previous = base ?? aggregateFrozenStockSaleAmounts([]);
  if (!transferAggregate) return { ...previous };
  const transfer = transferAggregate;
  const sell = counted ? transfer.countedSellValueCny : transfer.rawSellValueCny;
  const pnl = counted ? transfer.countedRealizedPnlCny : transfer.rawRealizedPnlCny;
  if (!positive(transfer.quantity) || ![transfer.buyValueCny, sell, pnl].every(finite)
    || transfer.fxRate !== null && !positive(transfer.fxRate)) {
    throw new Error('invalid_transfer_portfolio_amount');
  }
  const sumOrNull = (a: number | null, b: number): number | null =>
    finite(a) && finite(a + b) ? a + b : null;
  const buyValueCny = sumOrNull(previous.buyValueCny, transfer.buyValueCny);
  const sellValueCny = sumOrNull(previous.sellValueCny, sell);
  const realizedPnlCny = sumOrNull(previous.realizedPnlCny, pnl);
  const fxLocked = previous.fxLocked
    && buyValueCny !== null && sellValueCny !== null && realizedPnlCny !== null;
  const emptyBase = previous.fxLocked && previous.buyValueCny === 0
    && previous.sellValueCny === 0 && previous.realizedPnlCny === 0
    && previous.fxRate === null && previous.fxLockedAt === null;
  return {
    buyValueCny, sellValueCny, realizedPnlCny, fxLocked,
    fxRate: !fxLocked ? null : emptyBase ? transfer.fxRate
      : previous.fxRate === transfer.fxRate ? previous.fxRate : null,
    fxLockedAt: fxLocked ? latestTimestamp(previous.fxLockedAt, transfer.fxLockedAt) : null,
  };
}

// These are already-valued participation fields, NOT prices, percentages or account-side P&L.
const ADDITIVE_FIELDS = [
  'closedQuantity', 'closedValue', 'rawClosedValue', 'countedClosedValue',
  'realizedPnl', 'rawRealizedPnl', 'countedRealizedPnl',
  'realizedPnlCny', 'rawRealizedPnlCny', 'countedRealizedPnlCny',
  'closedBuyValueCny', 'closedSellValueCny', 'rawClosedBuyValueCny', 'rawClosedSellValueCny',
  'countedClosedBuyValueCny', 'countedClosedSellValueCny',
  'buyValueCny', 'sellValueCny', 'rawSellValueCny', 'countedSellValueCny',
  'frozenBuyValueCny', 'frozenSellValueCny', 'frozenRealizedPnlCny',
  'frozenCountedSellValueCny', 'frozenCountedRealizedPnlCny',
  'floatingPnl', 'rawFloatingPnl', 'countedFloatingPnl',
  'floatingPnlCny', 'rawFloatingPnlCny', 'countedFloatingPnlCny',
  'totalPnl', 'rawTotalPnl', 'countedTotalPnl',
  'totalPnlCny', 'rawTotalPnlCny', 'countedTotalPnlCny',
  'marketValue', 'rawMarketValue', 'countMarketValue', 'countedMarketValue',
  'marketValueCny', 'rawMarketValueCny', 'countMarketValueCny', 'countedMarketValueCny',
] as const;

/** Group only for display, within the caller's lot scope. Segments remain full original rows.
 * Summation never revalues per-segment prices/downside rules/FX. The sole no-transfer row is
 * returned unchanged (including identity) to avoid changing legacy behavior.
 */
export function groupStockParticipationSegments<T extends {
  id: number; userId: number; allocatedQuantity: number; remainingQuantity: number; entryPrice: number;
}>(rows: readonly T[], transferClosures: readonly StockTransferClosure[]): any[] {
  const transfers = aggregateTransferClosuresByParticipation(transferClosures);
  const historyIds = new Set(transferClosures.flatMap(c => [c.participationId, c.recipientParticipationId]));
  const byUser = new Map<number, T[]>();
  for (const row of rows) {
    const segments = byUser.get(row.userId) ?? [];
    segments.push(row);
    byUser.set(row.userId, segments);
  }
  const result: any[] = [];
  for (const segments of byUser.values()) {
    const first = segments[0];
    const hasTransferHistory = segments.some(s => historyIds.has(s.id));
    if (segments.length === 1 && !hasTransferHistory) {
      result.push(first);
      continue;
    }
    const data = segments as Array<T & Record<string, unknown>>;
    let historicalAllocatedQuantity = 0, transferOutQuantity = 0, remainingQuantity = 0;
    let activeCost = 0, allocatedCost = 0;
    for (const segment of segments) {
      if (![segment.allocatedQuantity, segment.remainingQuantity, segment.entryPrice].every(finite)
        || segment.allocatedQuantity < 0 || segment.remainingQuantity < 0) {
        throw new Error('invalid_transfer_participation_segment');
      }
      const outgoing = transfers.get(segment.id)?.quantity ?? 0;
      if (outgoing > segment.allocatedQuantity
        && !sameAmount(outgoing, segment.allocatedQuantity)) {
        throw new Error('invalid_transfer_participation_quantity');
      }
      const allocated = Math.max(0, segment.allocatedQuantity - outgoing);
      historicalAllocatedQuantity = checkedSum(historicalAllocatedQuantity, segment.allocatedQuantity);
      transferOutQuantity = checkedSum(transferOutQuantity, outgoing);
      remainingQuantity = checkedSum(remainingQuantity, segment.remainingQuantity);
      activeCost = checkedSum(activeCost, segment.entryPrice * segment.remainingQuantity);
      allocatedCost = checkedSum(allocatedCost, segment.entryPrice * allocated);
    }
    const allocatedQuantity = Math.max(0, historicalAllocatedQuantity - transferOutQuantity);
    const merged: Record<string, any> = {
      ...first, segments: [...segments], hasTransferHistory,
      hasMultipleSegments: segments.length > 1, transferOutQuantity, historicalAllocatedQuantity,
      allocatedQuantity, remainingQuantity,
      entryPrice: remainingQuantity > 0 ? activeCost / remainingQuantity
        : allocatedQuantity > 0 ? allocatedCost / allocatedQuantity : first.entryPrice,
    };
    const sumField = (field: string) => {
      const values = data.map(s => s[field]).filter(v => v !== undefined);
      if (!values.length) return;
      merged[field] = values.every(finite) && finite(values.reduce<number>((sum, v) => sum + (v as number), 0))
        ? values.reduce<number>((sum, v) => sum + (v as number), 0) : null;
    };
    for (const field of ADDITIVE_FIELDS) sumField(field);
    // Use the most conservative supplied ratio, not a return recalculated from the merged basis.
    const ratios = new Set(data.flatMap(s => Object.keys(s).filter(k => /^(?:ratio)$|Ratio$/.test(k))));
    for (const field of ratios) {
      const values = data.map(s => s[field]).filter(v => v !== undefined);
      if (values.length) merged[field] = values.every(finite) ? Math.min(...values as number[]) : null;
    }
    for (const field of ['startDate', 'assignedAt']) {
      const values = data.map(s => s[field]).filter(v => v !== undefined);
      if (!values.length) continue;
      merged[field] = values.some(v => v === null || v === '') ? (values.includes(null) ? null : '')
        : values.every(v => typeof v === 'string' && finite(Date.parse(v)))
          ? [...values as string[]].sort((a, b) => Date.parse(a) - Date.parse(b))[0] : null;
    }
    const pauseDates = data.map(s => s.pauseDate);
    if (pauseDates.some(v => v !== undefined)) {
      const different = pauseDates.some(v => v !== pauseDates[0]);
      merged.pauseDate = different ? null : pauseDates[0];
      merged.hasSegmentedPauseDate = different;
    }
    for (const field of ['fxLocked', 'closedFxLocked', 'countedClosedFxLocked']) {
      const values = data.map(s => s[field]).filter(v => v !== undefined);
      if (values.length) merged[field] = values.every(v => v === true);
    }
    for (const field of ['fxRate', 'closedFxRate', 'countedClosedFxRate']) {
      const values = data.map(s => s[field]).filter(v => v !== undefined);
      if (values.length) merged[field] = values.every(v => positive(v) && v === values[0]) ? values[0] : null;
    }
    for (const field of ['fxLockedAt', 'closedFxLockedAt', 'countedClosedFxLockedAt']) {
      const values = data.map(s => s[field]).filter(v => v !== undefined);
      if (values.length) merged[field] = values.every(v => typeof v === 'string' && finite(Date.parse(v)))
        ? [...values as string[]].sort((a, b) => Date.parse(b) - Date.parse(a))[0] : null;
    }
    result.push(merged);
  }
  return result;
}

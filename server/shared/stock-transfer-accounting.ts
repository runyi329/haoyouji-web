import { getCryptoPortfolioEffectiveDate, cryptoPortfolioBeijingDate } from '../../shared/crypto-portfolio-policy';
import { isStockMarketSession, shiftStockSessionDate } from '../../shared/stock-market-session';
import { countedStockLotPrice, selectStockLotDownsideRule, stockLotDownsideMemberOffset,
  type StockLotDownsideRule, type StockLotDownsideMemberEpoch } from '../../shared/stock-lot-downside';
import { stockUserDownsideRules, isStockUserDownsideExemptSelection } from './stock-user-tag-downside';
import type { UserTagDownsideOverride } from '../../shared/user-tag-downside-override';

/** All existing quantities/prices are DECIMAL(...,8). Reject rounding on input. */
export function stockTransferQuantityUnits(value: unknown, allowZero = false): bigint {
  if ((typeof value !== 'number' && typeof value !== 'string') || !Number.isFinite(Number(value))) throw new Error('份额数量无效');
  const n = Number(value);
  if (n < 0 || (!allowZero && n < 1e-8) || n >= 1e16 || Number(n.toFixed(8)) !== n) throw new Error('份额数量最小0.00000001，最多8位小数');
  const [whole, decimals = ''] = n.toFixed(8).split('.');
  return BigInt(whole) * BigInt(100000000) + BigInt(decimals);
}
export function stockTransferUnitsNumber(units: bigint): number {
  return Number(`${units / BigInt(100000000)}.${String(units % BigInt(100000000)).padStart(8, '0')}`);
}
export const transferRound = (n: number): number => {
  if (!Number.isFinite(n) || Math.abs(n) >= 1e18) throw new Error('转让收益超出可保存范围');
  return Number(n.toFixed(12));
};

/** Internal transfers never infer settlement from the original NY trade timestamp. */
export function stockTransferSettlementDate(symbol: string, effectiveAt: string, openingEffectiveDate?: string | null): string {
  let date = symbol.startsWith('CRYPTO:') ? getCryptoPortfolioEffectiveDate(effectiveAt, effectiveAt)
    : cryptoPortfolioBeijingDate(new Date(effectiveAt));
  if (!symbol.startsWith('CRYPTO:')) {
    if (Date.parse(effectiveAt) >= Date.parse(`${date}T15:05:00+08:00`)) date = shiftStockSessionDate(date, 1);
    let found = false;
    for (let i = 0; i < 40; i++, date = shiftStockSessionDate(date, 1)) {
      if (isStockMarketSession(date, 'A')) { found = true; break; }
    }
    if (!found) throw new Error('未找到尚未截止的统一A股日结日');
  }
  if (openingEffectiveDate && openingEffectiveDate > date) date = openingEffectiveDate;
  return date;
}

/** Freeze the source member's own counterparty return; no fees or physical sale. */
export function valueStockTransferSlice(input: {
  lotId: number; participationId: number; userId: number; categoryId: number;
  entryPrice: number; quantity: number; transferPrice: number; assignedAt: string; startDate?: string;
  effectiveAt: string; fxRate: number; rules: StockLotDownsideRule[]; overrides: UserTagDownsideOverride[];
  epochs: StockLotDownsideMemberEpoch[]; frozenEntryOffset?: number; entryQuoteAsOf?: string; offsetRawPrice?: number;
}) {
  const rules = stockUserDownsideRules(input.rules, input.overrides, input.userId, input.categoryId);
  const rule = selectStockLotDownsideRule(rules, input.lotId, input.effectiveAt);
  const countedPrice = countedStockLotPrice(input.transferPrice, rule);
  const exempt = isStockUserDownsideExemptSelection(rules);
  const offset = exempt ? 0 : input.frozenEntryOffset ?? stockLotDownsideMemberOffset({
    lotId: input.lotId, participationId: input.participationId, assignedAt: input.assignedAt,
    startDate: input.startDate, rules, epochs: input.epochs, asOf: input.effectiveAt,
    entryRawPrice: input.offsetRawPrice ?? input.entryPrice, entryQuoteAsOf: input.entryQuoteAsOf,
  });
  if (countedPrice === null || offset === null || !Number.isFinite(offset)) throw new Error('源参与段缺少可核验计入基线，请先核验强平历史证据');
  const raw = transferRound((input.entryPrice - input.transferPrice) * input.quantity);
  const counted = transferRound((input.entryPrice - countedPrice + offset) * input.quantity);
  return { countedTransferPrice: countedPrice, entryCountedOffset: offset, rawRealizedPnl: raw,
    countedRealizedPnl: counted, rawRealizedPnlCny: transferRound(raw * input.fxRate),
    countedRealizedPnlCny: transferRound(counted * input.fxRate), sourceRuleVersion: rule?.version ?? 0 };
}

export function stockTransferRecipientBasis(rules: StockLotDownsideRule[], overrides: UserTagDownsideOverride[],
  userId: number, categoryId: number, lotId: number, price: number, effectiveAt: string) {
  const own = stockUserDownsideRules(rules, overrides, userId, categoryId);
  const rule = selectStockLotDownsideRule(own, lotId, effectiveAt);
  const counted = countedStockLotPrice(price, rule);
  if (counted === null) throw new Error('接收人缺少可核验计入基线');
  return { rawPrice: price, countedPrice: counted, entryCountedOffset: transferRound(counted - price), ruleVersion: rule?.version ?? 0 };
}

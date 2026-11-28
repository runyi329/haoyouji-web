import type { Ledger37AiProjectStatsRow } from '@shared/ledger37-ai-project-stats';
import { parsePortfolioInstrument } from '@shared/portfolio-instruments';

/** Format persisted decimal text directly; never round a large amount through Number. */
export function aiProjectDecimalText(value: string | null | undefined, digits: number, trim = false): string {
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) return '—';
  const [whole, fraction = ''] = value.split('.');
  const scale = BigInt(`1${'0'.repeat(digits)}`);
  let units = BigInt(whole) * scale + BigInt(fraction.slice(0, digits).padEnd(digits, '0') || '0');
  if (fraction.length > digits && fraction[digits] >= '5') units += BigInt(1);
  const integer = String(units / scale).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimal = digits ? String(units % scale).padStart(digits, '0') : '';
  const displayed = trim ? decimal.replace(/0+$/, '') : decimal;
  return displayed ? `${integer}.${displayed}` : integer;
}
export const aiProjectMoneyText = (value: string | null | undefined) => aiProjectDecimalText(value, 2);
export const aiProjectPreciseText = (value: string | null | undefined) => aiProjectDecimalText(value, 8, true);
export function aiProjectCurrencyText(currency: Ledger37AiProjectStatsRow['currency']): string {
  return currency === 'CNY' ? '元' : currency ?? '币种待核验';
}
export function aiProjectStockTitle(row: Ledger37AiProjectStatsRow): string {
  return row.currency === 'CNY' ? row.stockName || row.displaySymbol : row.displaySymbol;
}
export function aiProjectMarketLabel(row: Pick<Ledger37AiProjectStatsRow, 'symbol'>): 'A股' | '美股' | '数字币' | null {
  const market = parsePortfolioInstrument(row.symbol)?.market;
  return market === 'A' ? 'A股' : market === 'US' ? '美股' : market === 'CRYPTO' ? '数字币' : null;
}

const VALUE_BAR_SCALE = BigInt(`1${'0'.repeat(24)}`);
function valueBarUnits(value: string | null): bigint | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d+)(?:\.(\d{1,24}))?$/.exec(value);
  return match ? BigInt(match[1]) * VALUE_BAR_SCALE + BigInt((match[2] ?? '').padEnd(24, '0')) : null;
}
/** Compare the exact CNY amounts in this list, not the rounded strings printed on screen. */
export function aiProjectValueBarMax(values: readonly (string | null)[]): string | null {
  let maximum: string | null = null, maximumUnits: bigint | null = null;
  for (const value of values) {
    const units = valueBarUnits(value);
    if (units !== null && (maximumUnits === null || units > maximumUnits)) { maximum = value; maximumUnits = units; }
  }
  return maximum;
}
/** Only the bounded display ratio becomes Number; persisted amounts never lose precision. */
export function aiProjectValueBarPercent(value: string | null, maximum: string | null): number | null {
  const units = valueBarUnits(value), maximumUnits = valueBarUnits(maximum);
  if (units === null || maximumUnits === null) return null;
  if (maximumUnits === BigInt(0)) return units === BigInt(0) ? 0 : null;
  if (units >= maximumUnits) return 100;
  return Number(units * BigInt(10000) / maximumUnits) / 100;
}

import type { Ledger37AiProjectStatsRow } from '@shared/ledger37-ai-project-stats';
import { aiProjectInitialValueCny, type AiProjectCnyRates } from '@shared/ledger37-ai-project-cny';
import { parsePortfolioInstrument } from '@shared/portfolio-instruments';

export type AiProjectCalculationMode = 'merged' | 'split';
export type AiProjectDisplayGroup = {
  key: string;
  row: Ledger37AiProjectStatsRow;
  lots: Ledger37AiProjectStatsRow[];
  initialQuantity: string | null;
  remainingQuantity: string | null;
  buyPrice: string | null;
  initialMarketValue: string | null;
  initialValueCny: string | null;
};

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const QUANTITY_SCALE = BigInt('100000000');
const AMOUNT_SCALE = BigInt('10000000000000000');
const CNY_SCALE = BigInt('1000000000000000000000000');

/** The 100-character input guard applies to persisted values, not derived outputs. */
function decimalUnits(raw: unknown, digits: number, scale: bigint, original: boolean): bigint | null {
  if (typeof raw !== 'string' || (original && raw.length > 100)) return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match || (match[2]?.length ?? 0) > digits) return null;
  return BigInt(match[1]) * scale + BigInt((match[2] ?? '').padEnd(digits, '0'));
}

function decimalText(units: bigint, digits: number, scale: bigint): string {
  const whole = String(units / scale);
  const fraction = String(units % scale).padStart(digits, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/** Missing/invalid evidence invalidates this field, never just contributes zero. */
function sumUnits(
  lots: readonly Ledger37AiProjectStatsRow[],
  value: (lot: Ledger37AiProjectStatsRow) => string | null,
  digits: number,
  scale: bigint,
  original: boolean,
): bigint | null {
  let sum = ZERO;
  for (const lot of lots) {
    const units = decimalUnits(value(lot), digits, scale, original);
    if (units === null) return null;
    sum += units;
  }
  return sum;
}

function originalText(raw: string | null, digits: number, scale: bigint): string | null {
  return decimalUnits(raw, digits, scale, true) === null ? null : raw;
}

/** Identity comes only from the canonical parser, never names/categories/ticker guesses. */
function mergeKey(row: Ledger37AiProjectStatsRow): string | null {
  if (row.status !== 'active' && row.status !== 'closed') return null;
  const instrument = parsePortfolioInstrument(row.symbol);
  if (!instrument || row.currency !== instrument.currency || row.quantityUnit !== instrument.quantityUnit) return null;
  return `instrument:${instrument.symbol}:${row.currency}:${row.quantityUnit}:${row.status}`;
}

function calculateGroup(group: AiProjectDisplayGroup, rates: AiProjectCnyRates): void {
  const { lots, row } = group;
  // Preserve original lot strings, especially the actual opening price: no division/rounding.
  if (lots.length === 1) {
    group.initialQuantity = originalText(row.initialQuantity, 8, QUANTITY_SCALE);
    group.remainingQuantity = originalText(row.remainingQuantity, 8, QUANTITY_SCALE);
    group.buyPrice = originalText(row.buyPrice, 8, QUANTITY_SCALE);
    group.initialMarketValue = originalText(row.initialMarketValue, 16, AMOUNT_SCALE);
    group.initialValueCny = aiProjectInitialValueCny(row, rates);
    return;
  }

  const quantity = sumUnits(lots, lot => lot.initialQuantity, 8, QUANTITY_SCALE, true);
  const remaining = sumUnits(lots, lot => lot.remainingQuantity, 8, QUANTITY_SCALE, true);
  const amount = sumUnits(lots, lot => lot.initialMarketValue, 16, AMOUNT_SCALE, true);
  // Convert each original lot first. Converted strings and aggregate output may exceed 100 chars.
  const cny = sumUnits(lots, lot => aiProjectInitialValueCny(lot, rates), 24, CNY_SCALE, false);
  group.initialQuantity = quantity === null ? null : decimalText(quantity, 8, QUANTITY_SCALE);
  group.remainingQuantity = remaining === null ? null : decimalText(remaining, 8, QUANTITY_SCALE);
  group.initialMarketValue = amount === null ? null : decimalText(amount, 16, AMOUNT_SCALE);
  group.initialValueCny = cny === null ? null : decimalText(cny, 24, CNY_SCALE);

  const pricesValid = lots.every(lot => decimalUnits(lot.buyPrice, 8, QUANTITY_SCALE, true) !== null);
  if (quantity === null || quantity === ZERO || amount === null || !pricesValid) {
    group.buyPrice = null;
  } else {
    // amount(16dp) / quantity(8dp) is already price in 8dp units; exact half-up rounding.
    const priceUnits = amount / quantity + ((amount % quantity) * TWO >= quantity ? ONE : ZERO);
    group.buyPrice = decimalText(priceUnits, 8, QUANTITY_SCALE);
  }
}

/**
 * Filter/sort exactly like the existing UI. The first (latest) lot represents each group;
 * lots retain every original row in that same order, and inputs are never modified.
 */
export function groupAiProjectRows(
  rows: readonly Ledger37AiProjectStatsRow[],
  rates: AiProjectCnyRates,
  scope: 'active' | 'closed',
  mode: AiProjectCalculationMode,
): AiProjectDisplayGroup[] {
  const visible = rows.filter(row => row.status === scope || row.status === 'pending')
    .sort((a, b) => (b.openedDate ?? '').localeCompare(a.openedDate ?? '') || b.lotId - a.lotId);
  const groups: AiProjectDisplayGroup[] = [];
  const merged = new Map<string, AiProjectDisplayGroup>();
  for (const row of visible) {
    const identity = mode === 'merged' ? mergeKey(row) : null;
    const existing = identity === null ? undefined : merged.get(identity);
    if (existing) {
      existing.lots.push(row);
      continue;
    }
    const group: AiProjectDisplayGroup = {
      key: identity ?? `lot:${row.categoryId}:${row.lotId}`,
      row,
      lots: [row],
      initialQuantity: null,
      remainingQuantity: null,
      buyPrice: null,
      initialMarketValue: null,
      initialValueCny: null,
    };
    groups.push(group);
    if (identity !== null) merged.set(identity, group);
  }
  for (const group of groups) calculateGroup(group, rates);
  return groups;
}

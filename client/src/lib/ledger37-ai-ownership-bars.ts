import type { Ledger37AiProjectOwnershipRow } from '@shared/ledger37-ai-project-ownership';
import { readAiProjectCnyFxQuote, type AiProjectCnyRates } from '@shared/ledger37-ai-project-cny';

type OwnershipPnlRow = Pick<Ledger37AiProjectOwnershipRow, 'status' | 'currency'> & {
  floatingPnl?: string | null;
  realizedPnlCny?: string | null;
};

type Decimal = { units: bigint; digits: number };
const ZERO = BigInt(0);
const HUNDRED = BigInt(100);
const PERCENT_SCALE = BigInt(10000);

function scale(digits: number): bigint {
  return BigInt(`1${'0'.repeat(digits)}`);
}

/** Strict ordinary signed decimals; integer/floating/aggregate length is unbounded. */
function signedDecimal(raw: unknown, maximumDigits?: number): Decimal | null {
  if (typeof raw !== 'string') return null;
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match || match[0] !== raw) return null;
  const fraction = match[3] ?? '';
  if (maximumDigits !== undefined && fraction.length > maximumDigits) return null;
  const magnitude = BigInt(match[2] + fraction);
  return { units: match[1] ? -magnitude : magnitude, digits: fraction.length };
}

function absolute(units: bigint): bigint {
  return units < ZERO ? -units : units;
}

function decimalText(decimal: Decimal): string {
  const magnitude = absolute(decimal.units);
  const denominator = scale(decimal.digits);
  const whole = String(magnitude / denominator);
  const fraction = decimal.digits === 0 ? ''
    : String(magnitude % denominator).padStart(decimal.digits, '0').replace(/0+$/, '');
  return `${decimal.units < ZERO ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

function alignedUnits(decimal: Decimal, digits: number): bigint {
  return decimal.units * scale(digits - decimal.digits);
}

/**
 * Rates are already reduced by readAiProjectCnyFxQuote from actual service evidence.
 * Revalidate the retained currency/rate/source/asOf using that same validator, including
 * its future-clock rule. The envelope carries the guarantees of this reduced DTO; it
 * never fetches or substitutes another currency. Number is used ONLY for the bounded
 * eight-place FX API input, then the validator's exact rate must match our BigInt value.
 */
function validatedFx(currency: 'USD' | 'USDT', rates: AiProjectCnyRates): Decimal | null {
  const quote = rates[currency];
  if (!quote || quote.currency !== currency) return null;
  const rate = signedDecimal(quote.rate, 8);
  if (rate === null || rate.units <= ZERO || rate.units >= HUNDRED * scale(rate.digits)) return null;
  const canonicalRate = decimalText(rate);
  const validated = readAiProjectCnyFxQuote({
    success: true,
    stale: false,
    pair: `${quote.currency}/CNY`,
    fromcoin: quote.currency,
    tocoin: 'CNY',
    rate: Number(canonicalRate),
    source: quote.source,
    asOf: quote.asOf,
  }, currency);
  return validated?.rate === canonicalRate ? rate : null;
}

function ownershipPnlDecimalCny(row: OwnershipPnlRow, rates: AiProjectCnyRates): Decimal | null {
  // Historical event-time CNY is authoritative, including when today's FX is unknown.
  if (row.status === 'closed') return signedDecimal(row.realizedPnlCny, 24);
  if (row.status !== 'active') return null;
  // Preserve ALL verified quote precision (small crypto quotes can exceed eight places).
  // This is current floating P&L only; partial-sale realized P&L is never added here.
  const amount = signedDecimal(row.floatingPnl);
  if (amount === null) return null;
  if (row.currency === 'CNY') return amount;
  if (row.currency !== 'USD' && row.currency !== 'USDT') return null;
  const fx = validatedFx(row.currency, rates);
  return fx === null ? null : { units: amount.units * fx.units, digits: amount.digits + fx.digits };
}

/** Exact signed P&L, not initial cost, quantity or absolute bar magnitude. */
export function ownershipRowPnlCny(row: OwnershipPnlRow, rates: AiProjectCnyRates): string | null {
  const decimal = ownershipPnlDecimalCny(row, rates);
  return decimal === null ? null : decimalText(decimal);
}

/** Any unknown row propagates null; no per-row rounding or floating-point addition. */
export function sumOwnershipPnlCny(rows: readonly OwnershipPnlRow[], rates: AiProjectCnyRates): string | null {
  let sum: Decimal = { units: ZERO, digits: 0 };
  for (const row of rows) {
    const decimal = ownershipPnlDecimalCny(row, rates);
    if (decimal === null) return null;
    const digits = Math.max(sum.digits, decimal.digits);
    sum = { units: alignedUnits(sum, digits) + alignedUnits(decimal, digits), digits };
  }
  return decimalText(sum);
}

/** Compare magnitudes; keep null when no known value exists, unlike a verified zero. */
export function ownershipBarMaximum(values: readonly (string | null)[]): string | null {
  let maximum: Decimal | null = null;
  for (const value of values) {
    if (value === null) continue;
    const decimal = signedDecimal(value);
    if (decimal === null) return null;
    const magnitude = { units: absolute(decimal.units), digits: decimal.digits };
    if (maximum === null) maximum = magnitude;
    else {
      const digits = Math.max(maximum.digits, magnitude.digits);
      if (alignedUnits(magnitude, digits) > alignedUnits(maximum, digits)) maximum = magnitude;
    }
  }
  return maximum === null ? null : decimalText(maximum);
}

/** Absolute progress in [0, 100], floored to two decimal places using integer division. */
export function ownershipBarPercent(value: string | null, maximum: string | null): number | null {
  const numerator = signedDecimal(value);
  const denominator = signedDecimal(maximum);
  if (numerator === null || denominator === null) return null;
  const digits = Math.max(numerator.digits, denominator.digits);
  const magnitude = absolute(alignedUnits(numerator, digits));
  const maximumUnits = absolute(alignedUnits(denominator, digits));
  if (magnitude === ZERO) return 0;
  if (maximumUnits === ZERO || magnitude >= maximumUnits) return 100;
  const hundredths = magnitude * PERCENT_SCALE / maximumUnits;
  // Only the final, bounded and already-truncated percentage becomes a Number.
  return Number(decimalText({ units: hundredths, digits: 2 }));
}

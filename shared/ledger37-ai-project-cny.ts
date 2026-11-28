import type { Ledger37AiProjectStatsRow } from './ledger37-ai-project-stats';

export type AiProjectCnyFxQuote = {
  currency: 'USD' | 'USDT';
  rate: string;
  source: string;
  asOf: string;
};
export type AiProjectCnyRates = Partial<Record<'USD' | 'USDT', AiProjectCnyFxQuote | null>>;

const ZERO = BigInt(0);
const AMOUNT_SCALE = BigInt('10000000000000000');
const FX_SCALE = BigInt('100000000');
const CNY_SCALE = AMOUNT_SCALE * FX_SCALE;
const MAX_FX_UNITS = BigInt(100) * FX_SCALE;

/** Nonnegative ordinary decimal strings only; never coerce money through Number. */
function decimalUnits(raw: unknown, digits: number, scale: bigint): bigint | null {
  if (typeof raw !== 'string' || raw.length > 100) return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match || (match[2]?.length ?? 0) > digits) return null;
  return BigInt(match[1]) * scale + BigInt((match[2] ?? '').padEnd(digits, '0'));
}

function decimalText(units: bigint, digits: number, scale: bigint): string {
  const whole = String(units / scale);
  const fraction = String(units % scale).padStart(digits, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/** Expand String(number), including 1e-8, without rounding or inventing precision. */
function numberRateText(rate: number): string | null {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(rate));
  if (!match) return null;
  const fraction = match[2] ?? '';
  const digits = match[1] + fraction;
  const point = match[1].length + (match[3] ? Number(match[3]) : 0);
  const expanded = point <= 0
    ? `0.${'0'.repeat(-point)}${digits}`
    : point >= digits.length
      ? digits + '0'.repeat(point - digits.length)
      : `${digits.slice(0, point)}.${digits.slice(point)}`;
  const units = decimalUnits(expanded, 8, FX_SCALE);
  return units !== null && units > ZERO && units < MAX_FX_UNITS
    ? decimalText(units, 8, FX_SCALE) : null;
}

/**
 * Validate the actual exchange.getRate({ fromcoin: currency, tocoin: 'CNY', money: 1 })
 * response. The existing service owns age/weekend policy; stale=false is required,
 * but this adapter imposes no extra max-age. USDT policy quotes are accepted only
 * with their own USDT/CNY identity, never by substituting a USD response or money.
 */
export function readAiProjectCnyFxQuote(
  raw: unknown, currency: 'USD' | 'USDT', now: Date = new Date(),
): AiProjectCnyFxQuote | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)
    || (currency !== 'USD' && currency !== 'USDT')) return null;
  const quote = raw as Record<string, unknown>;
  if (quote.success !== true || quote.stale !== false
    || quote.pair !== `${currency}/CNY` || quote.fromcoin !== currency || quote.tocoin !== 'CNY'
    || typeof quote.rate !== 'number' || !Number.isFinite(quote.rate)
    || quote.rate <= 0 || quote.rate >= 100
    || typeof quote.source !== 'string' || !quote.source.trim()
    || typeof quote.asOf !== 'string' || !quote.asOf.trim()) return null;
  const asOf = Date.parse(quote.asOf);
  const nowTime = now.getTime();
  if (!Number.isFinite(asOf) || !Number.isFinite(nowTime) || asOf > nowTime + 5000) return null;
  const rate = numberRateText(quote.rate);
  return rate === null ? null : { currency, rate, source: quote.source, asOf: quote.asOf };
}

function initialValueUnitsCny(row: Ledger37AiProjectStatsRow, rates: AiProjectCnyRates): bigint | null {
  if (row.status !== 'active' && row.status !== 'closed') return null;
  const amount = decimalUnits(row.initialMarketValue, 16, AMOUNT_SCALE);
  if (amount === null) return null;
  if (row.currency === 'CNY') return amount * FX_SCALE;
  if (row.currency !== 'USD' && row.currency !== 'USDT') return null;
  const quote = rates[row.currency];
  if (!quote || quote.currency !== row.currency
    || typeof quote.source !== 'string' || !quote.source.trim()
    || typeof quote.asOf !== 'string' || !Number.isFinite(Date.parse(quote.asOf))) return null;
  const rate = decimalUnits(quote.rate, 8, FX_SCALE);
  return rate !== null && rate > ZERO && rate < MAX_FX_UNITS ? amount * rate : null;
}

/** Exact original market value in CNY, up to 24 fractional digits; no cent rounding. */
export function aiProjectInitialValueCny(
  row: Ledger37AiProjectStatsRow, rates: AiProjectCnyRates,
): string | null {
  const units = initialValueUnitsCny(row, rates);
  return units === null ? null : decimalText(units, 24, CNY_SCALE);
}

/**
 * Sum exact original CNY values, then let the display layer format the final sum.
 * Status-pending (or invalid status) cannot be assigned to either filtered scope.
 * Otherwise filter first: an excluded closed/active row cannot invalidate this sum.
 * knownSubtotal never includes unverified rows; empty selected scopes are zero.
 */
export function sumAiProjectInitialValuesCny(
  rows: readonly Ledger37AiProjectStatsRow[], rates: AiProjectCnyRates,
  scope: 'active' | 'closed' | 'all' = 'all',
): { knownSubtotal: string; total: string | null; complete: boolean; pendingCount: number } {
  let sum = ZERO;
  let pendingCount = 0;
  for (const row of rows) {
    if (row.status !== 'active' && row.status !== 'closed') {
      pendingCount++;
      continue;
    }
    if (scope !== 'all' && row.status !== scope) continue;
    const units = initialValueUnitsCny(row, rates);
    if (units === null) pendingCount++;
    else sum += units;
  }
  const knownSubtotal = decimalText(sum, 24, CNY_SCALE);
  const complete = pendingCount === 0;
  return { knownSubtotal, total: complete ? knownSubtotal : null, complete, pendingCount };
}

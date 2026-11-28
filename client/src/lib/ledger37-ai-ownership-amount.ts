import type { Ledger37AiProjectOwnershipRow } from '@shared/ledger37-ai-project-ownership';
import { readAiProjectCnyFxQuote, type AiProjectCnyRates } from '@shared/ledger37-ai-project-cny';

type OwnershipAmountRow = Pick<Ledger37AiProjectOwnershipRow,
  'status' | 'currency' | 'remainingQuantity' | 'marketPrice' | 'closedMarketValueCny'>;
type Decimal = { units: bigint; digits: number };
const ZERO = BigInt(0);
const HUNDRED = BigInt(100);

function scale(digits: number): bigint {
  return BigInt(`1${'0'.repeat(digits)}`);
}

/** Nonnegative ordinary decimal strings only, with unbounded verified amount precision. */
function nonnegativeDecimal(raw: unknown, maximumDigits?: number): Decimal | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
  // JavaScript's $ also accepts the position before a final newline; require a full match.
  if (!match || match[0] !== raw) return null;
  const fraction = match[2] ?? '';
  if (maximumDigits !== undefined && fraction.length > maximumDigits) return null;
  return { units: BigInt(match[1] + fraction), digits: fraction.length };
}

function decimalText(decimal: Decimal): string {
  const denominator = scale(decimal.digits);
  const whole = String(decimal.units / denominator);
  const fraction = decimal.digits === 0 ? ''
    : String(decimal.units % denominator).padStart(decimal.digits, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

function multiply(left: Decimal, right: Decimal): Decimal {
  return { units: left.units * right.units, digits: left.digits + right.digits };
}

/**
 * Revalidate the reduced quote with the shared service-response validator, including
 * currency identity, source, timestamp and its five-second future-clock allowance.
 * Number is used only for the bounded eight-place FX API input; the returned exact
 * rate must match our canonical BigInt decimal. Never borrow USD for USDT or fetch FX.
 */
function validatedFx(currency: 'USD' | 'USDT', rates: AiProjectCnyRates): Decimal | null {
  const quote = rates[currency];
  if (!quote || quote.currency !== currency) return null;
  const rate = nonnegativeDecimal(quote.rate, 8);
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

function ownershipAmountDecimalCny(row: OwnershipAmountRow, rates: AiProjectCnyRates): Decimal | null {
  // Actual sale proceeds, already translated using each sale event's locked FX.
  // Do not substitute sold quantity, original cost, realized P&L or today's FX.
  if (row.status === 'closed') return nonnegativeDecimal(row.closedMarketValueCny);
  if (row.status !== 'active') return null;
  const quantity = nonnegativeDecimal(row.remainingQuantity);
  const price = nonnegativeDecimal(row.marketPrice);
  if (quantity === null || price === null) return null;
  const amount = multiply(quantity, price);
  if (row.currency === 'CNY') return amount;
  if (row.currency !== 'USD' && row.currency !== 'USDT') return null;
  const fx = validatedFx(row.currency, rates);
  return fx === null ? null : multiply(amount, fx);
}

/** Active remaining market value or closed frozen sale proceeds, never share/coin count. */
export function ownershipRowAmountCny(row: OwnershipAmountRow, rates: AiProjectCnyRates): string | null {
  const decimal = ownershipAmountDecimalCny(row, rates);
  return decimal === null ? null : decimalText(decimal);
}

/** Sum all exact amounts before display rounding; any unknown row propagates null. */
export function sumOwnershipAmountCny(rows: readonly OwnershipAmountRow[], rates: AiProjectCnyRates): string | null {
  let sum: Decimal = { units: ZERO, digits: 0 };
  for (const row of rows) {
    const decimal = ownershipAmountDecimalCny(row, rates);
    if (decimal === null) return null;
    const digits = Math.max(sum.digits, decimal.digits);
    sum = {
      units: sum.units * scale(digits - sum.digits) + decimal.units * scale(digits - decimal.digits),
      digits,
    };
  }
  return decimalText(sum);
}

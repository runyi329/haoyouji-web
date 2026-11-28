import type { PortfolioCurrency } from './portfolio-instruments';

export type Ledger37AiProjectStatus = 'active' | 'closed' | 'pending';
export type Ledger37AiProjectStatsRow = {
  lotId: number;
  categoryId: number;
  projectName: string;
  symbol: string;
  stockName: string | null;
  displaySymbol: string;
  currency: PortfolioCurrency | null;
  quantityUnit: '股' | '币' | null;
  openedDate: string | null;
  note: string | null;
  /** Decimal strings, at most 8 fractional digits; null means unverified, never zero. */
  initialQuantity: string | null;
  buyPrice: string | null;
  remainingQuantity: string | null;
  /** Verified original quantity × actual opening price, up to 16 fractional digits. */
  initialMarketValue: string | null;
  status: Ledger37AiProjectStatus;
  notice: string | null;
};
export type Ledger37AiProjectStatsResult = {
  ledgerId: 37;
  checkedAt: string;
  rows: Ledger37AiProjectStatsRow[];
};
export type Ledger37AiProjectStatsScope = 'active' | 'closed' | 'all';
export type Ledger37AiProjectStatsTotals = {
  scope: Ledger37AiProjectStatsScope;
  complete: boolean;
  pendingCount: number;
  currencies: Record<PortfolioCurrency, {
    /** Only verified rows in this scope. Never combines different currencies. */
    knownSubtotal: string;
    /** null when evidence might be missing for this currency/scope. */
    total: string | null;
    complete: boolean;
  }>;
};
const CURRENCIES: PortfolioCurrency[] = ['CNY', 'USD', 'USDT'];
const ZERO = BigInt(0);
const AMOUNT_SCALE = BigInt('10000000000000000');
function amountUnits(raw: unknown): bigint | null {
  if (typeof raw !== 'string' || raw.length > 100) return null;
  const match = /^(\d+)(?:\.(\d{1,16}))?$/.exec(raw);
  return match ? BigInt(match[1]) * AMOUNT_SCALE + BigInt((match[2] ?? '').padEnd(16, '0')) : null;
}
function amountText(units: bigint): string {
  const whole = String(units / AMOUNT_SCALE);
  const fraction = String(units % AMOUNT_SCALE).padStart(16, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}
/**
 * Pending rows have an unknown active/closed classification. Include their uncertainty
 * in BOTH filtered scopes, rather than letting a UI filter manufacture a complete total.
 * An unknown currency makes all currency totals incomplete. Empty input is a normal zero.
 */
export function sumLedger37AiProjectStats(
  rows: readonly Ledger37AiProjectStatsRow[], scope: Ledger37AiProjectStatsScope = 'all',
): Ledger37AiProjectStatsTotals {
  const sums: Record<PortfolioCurrency, bigint> = { CNY: ZERO, USD: ZERO, USDT: ZERO };
  const incomplete = new Set<PortfolioCurrency>();
  let pendingCount = 0;
  for (const row of rows) {
    const currency = CURRENCIES.includes(row.currency as PortfolioCurrency) ? row.currency as PortfolioCurrency : null;
    const amount = amountUnits(row.initialMarketValue);
    const pending = row.status === 'pending' || !['active', 'closed'].includes(row.status) || currency === null || amount === null;
    if (pending) {
      pendingCount++;
      for (const key of currency ? [currency] : CURRENCIES) incomplete.add(key);
      continue;
    }
    if (scope === 'all' || row.status === scope) sums[currency!] += amount!;
  }
  const currencies = {} as Ledger37AiProjectStatsTotals['currencies'];
  for (const currency of CURRENCIES) {
    const knownSubtotal = amountText(sums[currency]);
    const complete = !incomplete.has(currency);
    currencies[currency] = { knownSubtotal, total: complete ? knownSubtotal : null, complete };
  }
  return { scope, complete: pendingCount === 0, pendingCount, currencies };
}

import type { Ledger37AiProjectOwnerMember, Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow, Ledger37AiProjectStockRow } from '@shared/ledger37-ai-project-ownership';
import { aiProjectInitialValueCny, sumAiProjectInitialValuesCny, type AiProjectCnyRates } from '@shared/ledger37-ai-project-cny';
import { parsePortfolioInstrument } from '@shared/portfolio-instruments';
import { groupAiProjectRows, type AiProjectCalculationMode } from './ledger37-ai-project-grouping';
import { sumOwnershipPnlCny } from './ledger37-ai-ownership-bars';
import { sumOwnershipAmountCny } from './ledger37-ai-ownership-amount';

export type OwnershipScope = 'active' | 'closed';
export type OwnershipTotals = ReturnType<typeof sumAiProjectInitialValuesCny>;
export type OwnershipEntry = {
  key: string;
  userId: number;
  symbol: string;
  row: Ledger37AiProjectOwnershipRow;
  rows: Ledger37AiProjectOwnershipRow[];
  quantity: string | null;
  initialValueCny: string | null;
  amountCny: string | null;
  pnlCny: string | null;
  quantitySharePercent: number | null;
  amountSharePercent: number | null;
};
export type OwnershipUserGroup = {
  member: Ledger37AiProjectOwnerMember;
  entries: OwnershipEntry[];
  totals: OwnershipTotals;
};
export type OwnershipStockGroup = {
  key: string;
  symbol: string;
  /** Full-lot representative when available; never fabricate a personal participation. */
  row: Ledger37AiProjectStockRow;
  entries: (OwnershipEntry & { member: Ledger37AiProjectOwnerMember })[];
  /** Original personal evidence and its original initial-value aggregate. */
  rows: Ledger37AiProjectOwnershipRow[];
  stockRows: Ledger37AiProjectStockRow[];
  holderCount: number;
  quantity: string | null;
  totals: OwnershipTotals;
  /** Full stock evidence only. All four are unknown under the legacy contract. */
  stockQuantity: string | null;
  stockInitialValueCny: string | null;
  amountCny: string | null;
  pnlCny: string | null;
};
const ZERO = BigInt(0);
const SCALE = BigInt('100000000');
function quantityUnits(value: string | null): bigint | null {
  if (typeof value !== 'string' || value.length > 100) return null;
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(value);
  return match ? BigInt(match[1]) * SCALE + BigInt((match[2] ?? '').padEnd(8, '0')) : null;
}
function quantityText(value: bigint): string {
  const fraction = String(value % SCALE).padStart(8, '0').replace(/0+$/, '');
  return `${value / SCALE}${fraction ? `.${fraction}` : ''}`;
}
/** Closed holdings use actual closing evidence, falling back ONLY to original allocation. */
export function ownershipDisplayQuantity(row: Ledger37AiProjectOwnershipRow): string | null {
  const value = row.status === 'active' ? row.remainingQuantity
    : row.status === 'closed' ? row.closedQuantity ?? row.initialQuantity : null;
  const units = quantityUnits(value);
  return units === null ? null : quantityText(units);
}
/** Same-instrument rows only. Missing evidence propagates; no Number quantity arithmetic. */
export function sumOwnershipDisplayQuantities(rows: readonly Ledger37AiProjectOwnershipRow[]): string | null {
  let sum = ZERO;
  for (const row of rows) {
    const units = quantityUnits(ownershipDisplayQuantity(row));
    if (units === null) return null;
    sum += units;
  }
  return quantityText(sum);
}
/** Stable full canonical identity, never ticker/name/currency/unit guesses. */
function instrumentKey(row: Ledger37AiProjectStockRow): string | null {
  const instrument = parsePortfolioInstrument(row.symbol);
  return instrument && instrument.currency === row.currency && instrument.quantityUnit === row.quantityUnit
    ? `instrument:${instrument.symbol}:${row.currency}:${row.quantityUnit}` : null;
}
function membersWithEvidence(data?: Ledger37AiProjectOwnershipResult): Ledger37AiProjectOwnerMember[] {
  const members = [...(data?.members ?? [])];
  const ids = new Set(members.map(member => member.userId));
  for (const row of data?.rows ?? []) {
    if (!ids.has(row.userId)) {
      // Preserve actual participation even when member metadata is temporarily missing.
      members.push({ userId: row.userId, username: '', displayName: `用户 #${row.userId}`, avatar: null });
      ids.add(row.userId);
    }
  }
  return members;
}
function entriesForUser(rows: readonly Ledger37AiProjectOwnershipRow[], rates: AiProjectCnyRates, scope: OwnershipScope, mode: AiProjectCalculationMode): OwnershipEntry[] {
  return groupAiProjectRows(rows, rates, scope, mode).map(group => {
    // groupAiProjectRows retains references to every original ownership row.
    const evidence = group.lots as Ledger37AiProjectOwnershipRow[];
    const row = evidence[0];
    return {
      key: mode === 'merged' && row.status !== 'pending' && instrumentKey(row)
        ? `user:${row.userId}:${instrumentKey(row)}` : `participation:${row.participationId}`,
      userId: row.userId,
      symbol: parsePortfolioInstrument(row.symbol)?.symbol ?? row.symbol,
      row,
      rows: evidence,
      quantity: sumOwnershipDisplayQuantities(evidence),
      initialValueCny: evidence.length === 1 ? aiProjectInitialValueCny(row, rates) : group.initialValueCny,
      amountCny: sumOwnershipAmountCny(evidence, rates),
      pnlCny: sumOwnershipPnlCny(evidence, rates),
      quantitySharePercent: null,
      amountSharePercent: null,
    };
  });
}
/** All actual members remain visible, even when this scope has no participation. */
export function buildOwnershipUserGroups(data: Ledger37AiProjectOwnershipResult | undefined, rates: AiProjectCnyRates = {}, scope: OwnershipScope = 'active', mode: AiProjectCalculationMode = 'merged'): OwnershipUserGroup[] {
  return membersWithEvidence(data).map(member => {
    const rows = (data?.rows ?? []).filter(row => row.userId === member.userId);
    return { member, entries: entriesForUser(rows, rates, scope, mode), totals: sumAiProjectInitialValuesCny(rows, rates, scope) };
  });
}
function emptyStock(key: string, row: Ledger37AiProjectStockRow, rates: AiProjectCnyRates): OwnershipStockGroup {
  return {
    key, symbol: parsePortfolioInstrument(row.symbol)?.symbol ?? row.symbol, row,
    entries: [], rows: [], stockRows: [], holderCount: 0, quantity: null,
    totals: sumAiProjectInitialValuesCny([], rates), stockQuantity: null,
    stockInitialValueCny: null, amountCny: null, pnlCny: null,
  };
}
function personalStockTotals(stock: OwnershipStockGroup, rates: AiProjectCnyRates, scope: OwnershipScope): void {
  stock.holderCount = new Set(stock.entries.filter(entry => entry.row.status === scope).map(entry => entry.userId)).size;
  stock.quantity = sumOwnershipDisplayQuantities(stock.rows);
  stock.totals = sumAiProjectInitialValuesCny(stock.rows, rates, scope);
}
function sortStocks(stocks: Iterable<OwnershipStockGroup>): OwnershipStockGroup[] {
  return Array.from(stocks).sort((a, b) => a.symbol.localeCompare(b.symbol) || a.key.localeCompare(b.key));
}
/** Full-lot status determines the stock scope; participation status remains personal. */
export function buildOwnershipStockGroups(data: Ledger37AiProjectOwnershipResult | undefined, rates: AiProjectCnyRates = {}, scope: OwnershipScope = 'active'): OwnershipStockGroup[] {
  // Explicit [] is authoritative: never invent stocks from personal rows in that case.
  if (data?.stockRows !== undefined) return fullEvidenceStockGroups(data, rates, scope);
  return legacyStockGroups(data, rates, scope);
}
/** Legacy personal-only grouping, quantities, shares and totals are intentionally unchanged. */
function legacyStockGroups(data: Ledger37AiProjectOwnershipResult | undefined, rates: AiProjectCnyRates, scope: OwnershipScope): OwnershipStockGroup[] {
  const stocks = new Map<string, OwnershipStockGroup>();
  for (const user of buildOwnershipUserGroups(data, rates, scope)) {
    for (const entry of user.entries) {
      const key = instrumentKey(entry.row) ?? `unverified:${entry.userId}:${entry.row.participationId}`;
      let stock = stocks.get(key);
      if (!stock) {
        stock = emptyStock(key, entry.row, rates);
        stocks.set(key, stock);
      }
      stock.entries.push({ ...entry, member: user.member });
      stock.rows.push(...entry.rows);
    }
  }
  for (const stock of Array.from(stocks.values())) {
    personalStockTotals(stock, rates, scope);
    // Parse derived sums without persisted-value length limits; only percent is Number.
    const denominator = stock.quantity === null ? null : derivedQuantityUnits(stock.quantity);
    for (const entry of stock.entries) {
      const numerator = entry.quantity === null ? null : derivedQuantityUnits(entry.quantity);
      entry.quantitySharePercent = instrumentKey(stock.row) && numerator !== null && denominator !== null && denominator > ZERO
        ? Number(numerator * BigInt(10000) / denominator) / 100 : null;
    }
  }
  return sortStocks(stocks.values());
}
function fullEvidenceStockGroups(data: Ledger37AiProjectOwnershipResult, rates: AiProjectCnyRates, scope: OwnershipScope): OwnershipStockGroup[] {
  const stocks = new Map<string, OwnershipStockGroup>();
  const visible = (data.stockRows ?? []).filter(row => row.status === scope)
    .sort((a, b) => (b.openedDate ?? '').localeCompare(a.openedDate ?? '') || b.lotId - a.lotId || b.categoryId - a.categoryId);
  for (const row of visible) {
    // Unverified identities stay separate by actual lot; never merge by display ticker.
    const key = instrumentKey(row) ?? `unverified:stock:${row.categoryId}:${row.lotId}`;
    let stock = stocks.get(key);
    if (!stock) {
      stock = emptyStock(key, row, rates);
      stocks.set(key, stock);
    }
    stock.stockRows.push(row);
  }
  const members = membersWithEvidence(data);
  for (const stock of Array.from(stocks.values())) {
    const selectedLotIds = new Set(stock.stockRows.map(row => row.lotId));
    const canonical = instrumentKey(stock.row);
    const personalRows = data.rows.filter(row => row.status === scope && selectedLotIds.has(row.lotId)
      && (canonical !== null ? instrumentKey(row) === canonical
        : row.symbol === stock.row.symbol && row.currency === stock.row.currency && row.quantityUnit === stock.row.quantityUnit));
    for (const member of members) {
      const entries = entriesForUser(personalRows.filter(row => row.userId === member.userId), rates, scope, 'merged');
      for (const entry of entries) {
        stock.entries.push({ ...entry, member });
        stock.rows.push(...entry.rows);
      }
    }
    personalStockTotals(stock, rates, scope);
    stock.stockQuantity = fullStockQuantity(stock.stockRows, scope);
    stock.stockInitialValueCny = sumAiProjectInitialValuesCny(stock.stockRows, rates, scope).total;
    stock.amountCny = sumOwnershipAmountCny(stock.stockRows, rates);
    // Stock DTO already carries market−entry / sale−entry P&L. Do not negate users.
    stock.pnlCny = sumOwnershipPnlCny(stock.stockRows, rates);
    for (const entry of stock.entries) {
      entry.quantitySharePercent = canonical === null ? null : exactSharePercent(entry.quantity, stock.stockQuantity);
      entry.amountSharePercent = canonical === null ? null : exactSharePercent(entry.amountCny, stock.amountCny);
    }
  }
  return sortStocks(stocks.values());
}
/** Physical remaining quantity when active; original whole-lot quantity when closed. */
function fullStockQuantity(rows: readonly Ledger37AiProjectStockRow[], scope: OwnershipScope): string | null {
  let sum = ZERO;
  for (const row of rows) {
    const raw = scope === 'active' ? row.remainingQuantity : row.initialQuantity;
    if (typeof raw !== 'string') return null;
    const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(raw);
    if (!match || match[0] !== raw) return null;
    sum += derivedQuantityUnits(raw);
  }
  return quantityText(sum);
}
/** Unbounded exact decimal division, floored to 2dp; never clamp >100 to hide bad evidence. */
function exactSharePercent(numerator: string | null, denominator: string | null): number | null {
  function decimal(raw: string | null): { units: bigint; digits: number } | null {
    if (typeof raw !== 'string') return null;
    const match = /^(\d+)(?:\.(\d+))?$/.exec(raw);
    if (!match || match[0] !== raw) return null;
    return { units: BigInt(match[1] + (match[2] ?? '')), digits: match[2]?.length ?? 0 };
  }
  const top = decimal(numerator);
  const bottom = decimal(denominator);
  if (top === null || bottom === null || bottom.units === ZERO) return null;
  const power = (digits: number) => BigInt(`1${'0'.repeat(digits)}`);
  const hundredths = top.units * power(bottom.digits) * BigInt(10000) / (bottom.units * power(top.digits));
  // Only the final display percentage is Number; no amount/quantity Number arithmetic.
  const percent = Number(`${hundredths / BigInt(100)}.${String(hundredths % BigInt(100)).padStart(2, '0')}`);
  return Number.isFinite(percent) ? percent : null;
}
function derivedQuantityUnits(value: string): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(8, '0'));
}

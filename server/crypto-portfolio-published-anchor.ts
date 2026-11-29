import { CRYPTO_PORTFOLIO_POLICY_VERSION, cryptoPortfolioCutoffAt, parsePortfolioTradeTime } from '../shared/crypto-portfolio-policy';
import { parsePortfolioInstrument } from '../shared/portfolio-instruments';
import { getOvernightUsSessionDate, isStockMarketSession, isStockSessionDate } from '../shared/stock-market-session';
import { validateCryptoUsdCnyClosePoint } from './crypto-portfolio-usd-anchor';
import { cryptoPortfolioStockAnchor, isCryptoCalendarCloseQuote, isCryptoCalendarFxValid, type CryptoCalendarFx, type CryptoCalendarQuote } from './shared/crypto-portfolio-calendar';
import type { StockUsdCnyClosePoint } from './stock-usd-cny-rate';

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
function timestamp(value: unknown): number {
  if (typeof value !== 'string') return Number.NaN;
  try { return parsePortfolioTradeTime(value).getTime(); } catch { return Number.NaN; }
}
/** SQL integer metadata can be numeric strings, but never booleans or coerced objects. */
function matchesId(value: unknown, expected: number): boolean {
  return (typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value))
    && Number(value) === expected;
}
const emptyEvidence = (): { usdCnyClose: StockUsdCnyClosePoint | null; stockQuotes: CryptoCalendarQuote[] } => ({
  usdCnyClose: null, stockQuotes: [],
});

/** Shared fail-closed publication validation; never infer stored metadata from scope. */
function validatedPublication(
  rows: readonly unknown[],
  scope: { ledgerId: number; categoryId: number; anchor: string },
  now: number,
  requireAMarketSession = true,
): { payload: Record<string, unknown>; publishedAt: number } | null {
  if (!Array.isArray(rows) || rows.length !== 1 || scope.ledgerId !== 37
    || !Number.isSafeInteger(scope.categoryId) || scope.categoryId <= 0
    || !(requireAMarketSession ? isStockMarketSession(scope.anchor, 'A') : isStockSessionDate(scope.anchor))
    || !Number.isFinite(now)) return null;
  const row = record(rows[0]);
  if (!row || 'ledger_id' in row && !matchesId(row.ledger_id, scope.ledgerId)
    || 'category_id' in row && !matchesId(row.category_id, scope.categoryId)
    || 'snapshot_date' in row && row.snapshot_date !== scope.anchor
    || 'policy_version' in row && row.policy_version !== CRYPTO_PORTFOLIO_POLICY_VERSION) return null;
  const payload = record(typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload);
  if (!payload || payload.ledgerId !== scope.ledgerId || payload.categoryId !== scope.categoryId
    || payload.snapshotDate !== scope.anchor || payload.policyVersion !== CRYPTO_PORTFOLIO_POLICY_VERSION
    || !isStockSessionDate(payload.activationDate) || payload.activationDate > scope.anchor) return null;
  const total = record(payload.total), publishedAt = timestamp(payload.publishedAt);
  if (!total || total.ready !== true || total.priced === false
    || total.status === 'pending' || total.status === 'missing' || total.status === 'pending_verification'
    || typeof total.totalPnl !== 'number' || !Number.isFinite(total.totalPnl)
    || !Number.isFinite(publishedAt) || publishedAt < cryptoPortfolioCutoffAt(scope.anchor).getTime()
    || publishedAt > now) return null;
  // Ready publications cannot carry a non-finite monetary total, including an explicit null.
  for (const key of ['marketValue', 'costValue', 'floatingPnl', 'realizedPnl']) {
    if (key in total && (typeof total[key] !== 'number' || !Number.isFinite(total[key]))) return null;
  }
  return { payload, publishedAt };
}

/**
 * Reuse one immutable, current-policy publication on the requested A-market anchor.
 * The payload's real scope/date/policy are mandatory, never filled from the request.
 * Accept scoped SELECT payload rows; additionally validate any returned row metadata.
 * No I/O, no reconstruction of missing prices/times/sources, and no input mutation.
 * Invalid publication metadata rejects the row; invalid individual legs/quotes do not
 * contaminate other valid evidence. Older payloads need not contain historyEvidence.
 */
export function readCryptoPublishedAnchorEvidence(
  rows: readonly unknown[],
  scope: { ledgerId: number; categoryId: number; anchor: string },
  now = Date.now(),
): { usdCnyClose: StockUsdCnyClosePoint | null; stockQuotes: CryptoCalendarQuote[] } {
  try {
    const publication = validatedPublication(rows, scope, now);
    if (!publication) return emptyEvidence();
    const { payload, publishedAt } = publication;
    const fx = record(payload.fx);
    let usdCnyClose = validateCryptoUsdCnyClosePoint(fx?.usd, scope.anchor, publishedAt);
    if (!usdCnyClose) {
      const bridge = record(fx?.usdt);
      if (bridge && isCryptoCalendarFxValid(bridge as CryptoCalendarFx, scope.anchor, 'USDT/CNY', publishedAt)) {
        // The pair describes the explicit real USD/CNY leg, NOT the USDT composite.
        // snapshotDate/source/asOf/rate all come from its stored forex evidence;
        // lockedAt is the publication's actual same-day bridge lock, never a weekend rewrite.
        usdCnyClose = validateCryptoUsdCnyClosePoint({
          pair: 'USD/CNY', snapshotDate: bridge.forexSnapshotDate, usdCnyRate: bridge.usdCnyRate,
          asOf: bridge.usdCnyAsOf, source: bridge.usdCnySource, lockedAt: bridge.lockedAt,
        }, scope.anchor, publishedAt);
      }
    }
    const usDate = getOvernightUsSessionDate(scope.anchor);
    const stockQuotes: CryptoCalendarQuote[] = [];
    if (Array.isArray(payload.quotes)) for (const value of payload.quotes) {
      try {
        const quote = record(value);
        if (!quote || typeof quote.symbol !== 'string' || typeof quote.source !== 'string') continue;
        const instrument = parsePortfolioInstrument(quote.symbol);
        if (!instrument || instrument.market === 'CRYPTO') continue;
        const expectedDate = instrument.market === 'A' ? scope.anchor : usDate;
        const captured = timestamp(quote.updatedAt);
        if (!expectedDate || !Number.isFinite(captured) || captured > now || captured > publishedAt
          || !isCryptoCalendarCloseQuote(quote as CryptoCalendarQuote, expectedDate)) continue;
        // Copy the evidence without normalizing or relabelling any original field.
        // Retain all valid same-symbol captures; the downstream builder selects them.
        stockQuotes.push({ ...quote } as CryptoCalendarQuote);
      } catch { /* A malformed quote must not discard another valid quote or USD leg. */ }
    }
    return { usdCnyClose, stockQuotes };
  } catch { return emptyEvidence(); }
}

/** Reuse stored closes only for explicit symbol/date pause requests, never current crypto prices. */
export function readCryptoPublishedPauseQuotes(
  rows: readonly unknown[],
  scope: { ledgerId: number; categoryId: number; anchor: string },
  requests: readonly { symbol: string; priceDate: string }[],
  now = Date.now(),
): CryptoCalendarQuote[] {
  try {
    if (!Array.isArray(requests) || requests.length === 0) return [];
    const publication = validatedPublication(rows, scope, now, false);
    if (!publication) return [];
    const { payload, publishedAt } = publication;
    const marketAnchors = cryptoPortfolioStockAnchor(scope.anchor);
    if (!marketAnchors) return [];
    const requested = new Set<string>();
    for (const value of requests) {
      try {
        const request = record(value);
        if (!request || typeof request.symbol !== 'string' || !isStockSessionDate(request.priceDate)
          || request.priceDate > scope.anchor) continue;
        const instrument = parsePortfolioInstrument(request.symbol);
        if (!instrument) continue;
        const marketAnchor = marketAnchors[instrument.market];
        if (!marketAnchor || request.priceDate > marketAnchor
          || instrument.market !== 'CRYPTO' && !isStockMarketSession(request.priceDate, instrument.market)) continue;
        requested.add(`${request.symbol}:${request.priceDate}`);
      } catch { /* Ignore malformed requests independently. */ }
    }
    const quotes: CryptoCalendarQuote[] = [];
    if (Array.isArray(payload.quotes)) for (const value of payload.quotes) {
      try {
        const quote = record(value);
        if (!quote || typeof quote.symbol !== 'string' || typeof quote.source !== 'string'
          || !isStockSessionDate(quote.priceDate) || !requested.has(`${quote.symbol}:${quote.priceDate}`)) continue;
        const captured = timestamp(quote.updatedAt);
        if (!Number.isFinite(captured) || captured > publishedAt || captured > now
          || !isCryptoCalendarCloseQuote(quote as CryptoCalendarQuote, quote.priceDate)) continue;
        quotes.push({ ...quote } as CryptoCalendarQuote);
      } catch { /* A bad stored quote cannot contaminate another valid pause close. */ }
    }
    return quotes;
  } catch { return []; }
}

import { parsePortfolioInstrument } from '../shared/portfolio-instruments';
import { fetchCryptoPortfolioQuotes } from './crypto-portfolio-quotes';
import type { Ledger37OwnershipQuote } from './ledger37-ai-ownership-pnl';

/** Preserve the provider's numeric value as decimal text, including sub-eight-digit crypto prices. */
function decimalPrice(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const raw = String(value);
  if (!/[eE]/.test(raw)) return raw;
  const match = /^(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(raw);
  if (!match) return null;
  const digits = match[1] + (match[2] ?? '');
  const point = match[1].length + Number(match[3]);
  if (!Number.isSafeInteger(point) || Math.abs(point) > 400) return null;
  return point <= 0 ? `0.${'0'.repeat(-point)}${digits}`
    : point >= digits.length ? digits + '0'.repeat(point - digits.length)
    : `${digits.slice(0, point)}.${digits.slice(point)}`;
}

/** Called only after the ownership reader has verified a real 37 administrator and real allocations. */
export async function getLedger37OwnershipCryptoQuotes(symbols: readonly string[]): Promise<Record<string, Ledger37OwnershipQuote>> {
  const pairs = symbols.map(symbol => parsePortfolioInstrument(symbol))
    .filter((instrument): instrument is NonNullable<typeof instrument> => instrument?.market === 'CRYPTO' && instrument.currency === 'USDT');
  const bases = Array.from(new Set(pairs.map(instrument => instrument.symbol.replace(/^CRYPTO:/, '').replace(/-USDT$/, ''))));
  if (!bases.length) return {};
  const quotes = await fetchCryptoPortfolioQuotes(Array.from(new Set(pairs.map(instrument => instrument.symbol))), { allowStale: true });
  const result: Record<string, Ledger37OwnershipQuote> = {};
  for (const instrument of pairs) {
    const quote = quotes[instrument.symbol];
    const price = quote ? decimalPrice(quote.price) : null;
    if (!quote || quote.symbol !== instrument.symbol || quote.currency !== 'USDT' || !price) continue;
    const timestamp = Date.parse(quote.updatedAt);
    if (!Number.isFinite(timestamp)) continue;
    result[instrument.symbol] = { symbol: instrument.symbol, price, asOf: quote.updatedAt,
      priceDate: new Date(timestamp + 8 * 60 * 60_000).toISOString().slice(0, 10), source: quote.source,
      ...(quote.stale ? { stale: true } : {}) };
  }
  return result;
}

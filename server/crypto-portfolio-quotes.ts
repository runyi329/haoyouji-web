/**
 * 37号数字币现货行情。只读公共市场数据；不启动扫描、定时器或数据库。
 * 标的身份由 Gate/HTX 活动 USDT spot 目录分别确认；Gate 优先，HTX 备用。
 * Gate 模型/分钟线契约：https://github.com/gateio/gateapi-python/blob/master/docs/SpotApi.md
 * HTX 目录/分钟线契约：https://huobiapi.github.io/docs/spot/v1/en/
 * Gate 返回 [timestamp, quoteVolume, close, high, low, open, baseVolume, closed]。
 */
import { parsePortfolioInstrument } from '../shared/portfolio-instruments';
import { getUnifiedCryptoSpotDirectory, getUnifiedCryptoSpotQuotes, peekUnifiedCryptoSpotInstrument,
  peekUnifiedCryptoSpotQuote, peekUnifiedCryptoSpotQuoteAllowStale } from './crypto-spot-quote-cache';
import { touchCryptoQuoteDemand } from './crypto-quote-demand';
import { AI_WALLET_ASSET_CATALOG, AI_WALLET_CRYPTO_MARKET_ASSETS } from '../shared/ai-wallet-assets';
import { CRYPTO_ASSET_CODES } from '../shared/crypto-asset-catalog';
import { VBT_ASSET_CODE, VBT_DEX_CLOSE_SOURCE, VBT_DEX_SOURCE } from '../shared/crypto-dex-assets';
import { getVbtDexCloseQuote, getVbtDexQuote, peekLastVbtDexQuote } from './bsc-vbt-quote';
import { getLatestPrice as getScannerLatestPrice, getMarketPriceHealth } from './price-scanner';

const walletCryptoNames = new Map(AI_WALLET_ASSET_CATALOG.filter(asset => (AI_WALLET_CRYPTO_MARKET_ASSETS as readonly string[]).includes(asset.code)).map(asset => [asset.code as string, asset.name]));

export type CryptoPortfolioQuote = {
  symbol: string;
  price: number;
  currency: 'USDT';
  source: string;
  /** 真实取数时刻；历史报价不伪装为15:05采样。 */
  updatedAt: string;
  /** 实时报价的北京采样日期；历史报价的目标北京快照日期。 */
  priceDate: string;
  /** 历史报价对应的分钟结束边界；不等同于取数时刻。 */
  cutoffAt?: string;
  /** 沿用最近一次成功价；只用于展示/估值，结算会另行校验时间。 */
  stale?: boolean;
};

export type CryptoPortfolioSearchResult = {
  symbol: string;
  name: string;
  market: 'CRYPTO';
  currency: 'USDT';
  latestPrice: number | null;
  updatedAt: string | null;
  source: string | null;
  displaySymbol?: string;
  available?: boolean;
};

type SpotInstrument = { symbol: string; base: string; pair: string; name: string; special?: 'vbt' | 'bty';
  gate?: { delistingAt: number | null }; htxPair?: string };
type CachedQuote = { quote: CryptoPortfolioQuote; expiresAt: number };
const GATE = 'https://api.gateio.ws/api/v4/spot';
const HTX = 'https://api.huobi.pro';
const RETRY_MS = 15_000;
const SCANNER_FRESH_MS = 120_000;
const REQUEST_TIMEOUT_MS = 6_000;
const MAX_SYMBOLS = CRYPTO_ASSET_CODES.length;
const MAX_SEARCH_RESULTS = 20;
const MAX_CACHE = 256;
const MAX_CONCURRENT_REQUESTS = 4;
const MAX_PENDING_REQUESTS = 256;
const DIRECT_QUOTE_TTL_MS = 10_000;
const DIRECT_QUOTE_TIMEOUT_MS = 2_200;
const MAX_DIRECT_QUOTE_FLIGHTS = 100;
const closeCache = new Map<string, CachedQuote>();
const closeMisses = new Map<string, number>();
const closeFlights = new Map<string, Promise<CryptoPortfolioQuote | null>>();
const directQuoteCache = new Map<string, CachedQuote>();
const directQuoteFlights = new Map<string, Promise<CryptoPortfolioQuote | null>>();
let activeRequests = 0;
const requestWaiters: Array<() => void> = [];

function boundedSet<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key);
  map.set(key, value);
  while (map.size > MAX_CACHE) map.delete(map.keys().next().value!);
}

/** 全模块共用并发上限；排队也有上限，不能靠多次调用扩大并发。 */
async function fetchJson(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<any> {
  if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
    if (requestWaiters.length >= MAX_PENDING_REQUESTS) throw new Error('quote request queue full');
    await new Promise<void>((resolve) => requestWaiters.push(resolve));
  } else {
    activeRequests += 1;
  }
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    // 直接将占用的槽交给下一请求，避免唤醒后被新请求抢占。
    const next = requestWaiters.shift();
    if (next) next();
    else activeRequests -= 1;
  }
}

function positive(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function beijingDate(milliseconds: number): string {
  return new Date(milliseconds + 8 * 60 * 60_000).toISOString().slice(0, 10);
}

function vbtPortfolioQuote(quote: { price: number; source: string; updatedAt: string; cutoffAt?: string; stale?: boolean } | null, symbol = `CRYPTO:${VBT_ASSET_CODE}-USDT`): CryptoPortfolioQuote | null {
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) return null;
  return { symbol, price: quote.price, currency: 'USDT', source: quote.source,
    updatedAt: quote.updatedAt, priceDate: beijingDate(Date.parse(quote.updatedAt)),
    ...(quote.cutoffAt ? { cutoffAt: quote.cutoffAt } : {}),
    ...(quote.stale ? { stale: true } : {}) };
}

/** BTY 不在 Gate/HTX；复用现有 Hotcoin/MEXC 扫描结果，失败时沿用最近成功价。 */
function btyPortfolioQuote(symbol = 'CRYPTO:BTY-USDT'): CryptoPortfolioQuote | null {
  try {
    const price = getScannerLatestPrice('BTY');
    if (price === null || !Number.isFinite(price) || price <= 0) return null;
    const health = getMarketPriceHealth().BTY;
    const updatedAt = health?.lastSuccessAt;
    if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) return null;
    const source = health?.source || '';
    if (!source.startsWith('Hotcoin BTY/USDT') && !source.startsWith('MEXC BTY/USDT')) return null;
    return { symbol, price, currency: 'USDT', source,
      updatedAt, priceDate: beijingDate(Date.parse(updatedAt)),
      ...(health?.stale ? { stale: true } : {}) };
  } catch { return null; }
}

function cryptoSymbol(raw: unknown): string | null {
  const instrument = parsePortfolioInstrument(raw);
  return instrument?.market === 'CRYPTO' ? instrument.symbol : null;
}

function eligibleSource(instrument: SpotInstrument, source: string): boolean {
  if (instrument.special === 'vbt') return source === VBT_DEX_SOURCE || source === VBT_DEX_CLOSE_SOURCE;
  if (instrument.special === 'bty') {
    return source.startsWith('Hotcoin BTY/USDT') || source.startsWith('MEXC BTY/USDT') || source === 'BTY';
  }
  if (source === 'Gate.io' || source === 'crypto_close_gate_1505') {
    return !!instrument.gate && (instrument.gate.delistingAt === null || instrument.gate.delistingAt > Date.now());
  }
  return (source === 'HTX' || source === 'crypto_close_htx_1505') && !!instrument.htxPair;
}

function verifiedQuote(symbol: string, quote: CryptoPortfolioQuote): boolean {
  const instrument = liveInstrument(symbol);
  return !!instrument && eligibleSource(instrument, quote.source);
}

function liveInstrument(symbol: string): SpotInstrument | null {
  const parsed = parsePortfolioInstrument(symbol);
  if (parsed?.market !== 'CRYPTO') return null;
  const base = symbol.replace(/^CRYPTO:/, '').replace(/-USDT$/, '');
  if (base === VBT_ASSET_CODE) {
    return { symbol, base, pair: `${base}_USDT`, name: '威比特', special: 'vbt' };
  }
  if (base === 'BTY') {
    return { symbol, base, pair: 'BTY_USDT', name: '比特元', special: 'bty' };
  }
  const instrument = peekUnifiedCryptoSpotInstrument(base);
  return instrument ? { symbol, base, pair: instrument.pair, name: instrument.name,
    ...(instrument.gatePair ? { gate: { delistingAt: instrument.gateDelistingAt ?? null } } : {}),
    ...(instrument.htxPair ? { htxPair: instrument.htxPair } : {}) } : null;
}

/** 目录暂时不可用时仍保留静态目录身份，让最近一次成功价可以继续展示。 */
function fallbackInstrument(symbol: string): SpotInstrument | null {
  const parsed = parsePortfolioInstrument(symbol);
  if (parsed?.market !== 'CRYPTO') return null;
  const base = symbol.replace(/^CRYPTO:/, '').replace(/-USDT$/, '');
  if (!(CRYPTO_ASSET_CODES as readonly string[]).includes(base)) return null;
  return { symbol, base, pair: `${base}_USDT`, name: walletCryptoNames.get(base) || base };
}

/** 共享活动现货目录，加载列表只获取身份，不取任何币价。 */
async function getDirectory(): Promise<Map<string, SpotInstrument> | null> {
  const rows = await getUnifiedCryptoSpotDirectory();
  const result = new Map<string, SpotInstrument>();
  for (const row of rows) {
    const symbol = `CRYPTO:${row.code}-USDT`;
    const instrument = liveInstrument(symbol);
    if (instrument) result.set(symbol, instrument);
  }
  return result.size ? result : null;
}

/** 同步只读共享缓存：优先新鲜价，失败时返回最近一次成功价并标记 stale。 */
export function getCachedCryptoPortfolioQuote(symbol: string): CryptoPortfolioQuote | null {
  const normalized = cryptoSymbol(symbol);
  if (!normalized) return null;
  const instrument = liveInstrument(normalized);
  if (instrument?.special === 'vbt') return vbtPortfolioQuote(peekLastVbtDexQuote(), normalized);
  if (instrument?.special === 'bty') return btyPortfolioQuote(normalized);
  const base = instrument?.base || normalized.replace(/^CRYPTO:/, '').replace(/-USDT$/, '');
  // 优先严格快照（未过 120 秒且来源仍有效），让展示路径在新鲜期内直接复用；
  // 过期后才标记 stale，交给 getLiveCryptoQuotes 发起刷新。
  const quote = peekUnifiedCryptoSpotQuote(base) ?? peekUnifiedCryptoSpotQuoteAllowStale(base);
  return quote ? { symbol: normalized, price: quote.price, currency: 'USDT', source: quote.source,
    updatedAt: quote.updatedAt, priceDate: beijingDate(Date.parse(quote.updatedAt)),
    ...(quote.stale ? { stale: true } : {}) } : null;
}

function makeQuote(instrument: SpotInstrument, price: number, source: string): CryptoPortfolioQuote {
  const sampledAt = Date.now();
  return { symbol: instrument.symbol, price, currency: 'USDT', source,
    updatedAt: new Date(sampledAt).toISOString(), priceDate: beijingDate(sampledAt) };
}

function freshHtxResponse(data: any, channel: string, notBefore = 0): boolean {
  const timestamp = positive(data?.ts);
  return data?.status === 'ok' && data.ch === channel && timestamp !== null
    && timestamp >= notBefore && timestamp <= Date.now() && Date.now() - timestamp <= SCANNER_FRESH_MS;
}

function normalizeSymbols(symbols: string[]): string[] {
  // 输入和输出均有界；裸ETH等仍是US证券，不接受其作为数字币。
  return Array.from(new Set(symbols.slice(0, MAX_SYMBOLS).map(cryptoSymbol).filter((s): s is string => s !== null)));
}

export async function fetchCryptoPortfolioQuotes(
  rawSymbols: string[], options?: { allowStale?: boolean },
): Promise<Record<string, CryptoPortfolioQuote>> {
  const symbols = normalizeSymbols(rawSymbols);
  if (!symbols.length) return {};
  const bases = symbols.map(symbol => parsePortfolioInstrument(symbol)!.baseAsset);
  touchCryptoQuoteDemand(bases);
  const allowStale = options?.allowStale !== false;
  // The shared provider verifies each source itself. Waiting for a full merged
  // directory here blocks a healthy source behind an unrelated backup timeout.
  const spotBases = bases.filter(base => base !== VBT_ASSET_CODE && base !== 'BTY');
  const quotes = spotBases.length ? await getUnifiedCryptoSpotQuotes(spotBases, { allowStale }) : {};
  const result: Record<string, CryptoPortfolioQuote> = {};
  for (const symbol of symbols) {
    const live = liveInstrument(symbol);
    const instrument = live ?? fallbackInstrument(symbol);
    if (!instrument) continue;
    if (instrument.special === 'vbt') {
      let quote: CryptoPortfolioQuote | null = null;
      try { quote = vbtPortfolioQuote(await getVbtDexQuote(), symbol); } catch { quote = null; }
      if (quote) result[symbol] = quote;
      continue;
    }
    if (instrument.special === 'bty') {
      const quote = btyPortfolioQuote(symbol);
      if (quote) result[symbol] = quote;
      continue;
    }
    const quote = quotes[instrument.base];
    // 持久化最近价在冷启动/目录暂不可用时没有 live 目录身份；它已经在保存时
    // 通过 Gate/HTX 活动目录校验，且带 stale 标记，只可用于展示/估值。
    const sourceAllowed = quote?.stale
      ? quote.source === 'Gate.io' || quote.source === 'HTX'
      : !!live && !!quote && eligibleSource(live, quote.source);
    if (quote && instrument && sourceAllowed) {
      result[symbol] = { symbol, price: quote.price, currency: 'USDT', source: quote.source,
        updatedAt: quote.updatedAt, priceDate: beijingDate(Date.parse(quote.updatedAt)),
        ...(quote.stale ? { stale: true } : {}) };
      continue;
    }
    if (allowStale) {
      const cached = getCachedCryptoPortfolioQuote(symbol);
      if (cached) result[symbol] = cached;
    }
  }
  return result;
}

/**
 * 展示层最后的 Gate 精确交易对兜底：不依赖共享目录/flight，避免目录刷新或单币请求
 * 悬挂时整页估值空白。只按 CRYPTO:BASE-USDT 的精确 pair 取公开 ticker，不用于保存、
 * 结算或历史价格；结果短缓存 10 秒，失败保留未知。
 */
function fetchDirectGateQuote(symbol: string): Promise<CryptoPortfolioQuote | null> {
  const normalized = cryptoSymbol(symbol);
  if (!normalized) return Promise.resolve(null);
  const cached = directQuoteCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.quote);
  const existing = directQuoteFlights.get(normalized);
  if (existing) return existing;
  if (directQuoteFlights.size >= MAX_DIRECT_QUOTE_FLIGHTS) return Promise.resolve(null);
  const instrument = parsePortfolioInstrument(normalized);
  if (!instrument) return Promise.resolve(null);
  const pair = `${instrument.baseAsset}_USDT`;
  const pending = (async () => {
    try {
      const response = await fetch(`${GATE}/tickers?currency_pair=${encodeURIComponent(pair)}`,
        { signal: AbortSignal.timeout(DIRECT_QUOTE_TIMEOUT_MS) });
      if (!response.ok) return null;
      const data = await response.json();
      const rows = Array.isArray(data) ? data.filter((row: any) => row?.currency_pair === pair) : [];
      if (rows.length !== 1) return null;
      const price = positive(rows[0]?.last);
      if (price === null) return null;
      const sampledAt = Date.now();
      const quote: CryptoPortfolioQuote = { symbol: normalized, price, currency: 'USDT', source: 'Gate.io',
        updatedAt: new Date(sampledAt).toISOString(), priceDate: beijingDate(sampledAt) };
      boundedSet(directQuoteCache, normalized, { quote, expiresAt: Date.now() + DIRECT_QUOTE_TTL_MS });
      return quote;
    } catch { return null; }
  })().finally(() => {
    if (directQuoteFlights.get(normalized) === pending) directQuoteFlights.delete(normalized);
  });
  directQuoteFlights.set(normalized, pending);
  return pending;
}

export async function fetchDirectCryptoPortfolioQuotes(
  rawSymbols: string[], options?: { allowStale?: boolean },
): Promise<Record<string, CryptoPortfolioQuote>> {
  const symbols = normalizeSymbols(rawSymbols);
  const result: Record<string, CryptoPortfolioQuote> = {};
  await Promise.all(symbols.map(async (symbol) => {
    const instrument = liveInstrument(symbol);
    let quote: CryptoPortfolioQuote | null = null;
    if (instrument?.special === 'vbt') quote = vbtPortfolioQuote(await getVbtDexQuote({ force: true }), symbol);
    else if (instrument?.special === 'bty') quote = btyPortfolioQuote(symbol);
    else quote = await fetchDirectGateQuote(symbol);
    if (!quote && options?.allowStale !== false) quote = getCachedCryptoPortfolioQuote(symbol);
    if (quote) result[symbol] = quote;
  }));
  return result;
}

export async function searchCryptoPortfolio(query: string): Promise<{ results: CryptoPortfolioSearchResult[] }> {
  const text = String(query ?? '').trim().toUpperCase();
  if (!text || text.length > 80) return { results: [] };
  // 可搜目录与可报价身份分离：静态目录不冒充活动现货，取价/保存仍核验共享provider。
  const catalog = new Map<string, SpotInstrument>((AI_WALLET_CRYPTO_MARKET_ASSETS as readonly string[]).map(base => {
    const symbol = `CRYPTO:${base}-USDT`;
    return [symbol, { symbol, base, pair: `${base}_USDT`, name: walletCryptoNames.get(base) || base }];
  }));
  if (text === '*') {
    // 下拉完全共用钱包/52号目录，零上游请求；没有价格时不可据此判定可交易。
    const bases: readonly string[] = AI_WALLET_CRYPTO_MARKET_ASSETS;
    return { results: bases.map(base => catalog.get(`CRYPTO:${base}-USDT`))
      .filter((instrument): instrument is SpotInstrument => !!instrument)
      .map(instrument => ({ symbol: instrument.symbol, name: instrument.name, market: 'CRYPTO' as const,
        currency: 'USDT' as const, latestPrice: null, updatedAt: null, source: null,
        displaySymbol: instrument.base, available: false })) };
  }
  const compact = text.replace(/^CRYPTO:/, '').replace(/[_/]/g, '-');
  const score = (i: SpotInstrument) => i.base === compact || `${i.base}-USDT` === compact ? 0
    : i.base.startsWith(compact) ? 1 : i.name.toUpperCase().startsWith(text) ? 2 : 3;
  const candidates = Array.from(catalog.values())
    .filter((i) => i.base.includes(text) || `${i.base}-USDT`.includes(compact) || i.name.toUpperCase().includes(text))
    .sort((a, b) => score(a) - score(b) || a.pair.localeCompare(b.pair))
    .slice(0, MAX_SEARCH_RESULTS);
  // 模糊搜索不激活全部命中；明确代码/pair只为该币取价，选中后前端续租。
  const exact = candidates.find(i => i.base === compact || `${i.base}-USDT` === compact);
  const quotes = exact ? await fetchCryptoPortfolioQuotes([exact.symbol]) : {};
  return { results: candidates.map((i) => {
    const quote = quotes[i.symbol] ?? getCachedCryptoPortfolioQuote(i.symbol);
    return { symbol: i.symbol, name: i.name, market: 'CRYPTO', currency: 'USDT',
      latestPrice: quote?.price ?? null, updatedAt: quote?.updatedAt ?? null, source: quote?.source ?? null,
      displaySymbol: `${i.base}/USDT`, available: !!quote };
  }) };
}

function snapshotCutoff(snapshotDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate)) return null;
  const cutoff = Date.parse(`${snapshotDate}T15:05:00+08:00`);
  return Number.isFinite(cutoff) && beijingDate(cutoff) === snapshotDate && cutoff <= Date.now() ? cutoff : null;
}

async function fetchClose(instrument: SpotInstrument, snapshotDate: string, cutoff: number): Promise<CryptoPortfolioQuote | null> {
  const openedAt = cutoff / 1_000 - 60;
  const makeClose = (price: number, source: string): CryptoPortfolioQuote => ({
    ...makeQuote(instrument, price, source), priceDate: snapshotDate, cutoffAt: new Date(cutoff).toISOString(),
  });
  if (instrument.special === 'vbt') {
    const quote = await getVbtDexCloseQuote(snapshotDate);
    const mapped = vbtPortfolioQuote(quote, instrument.symbol);
    return mapped ? { ...mapped, priceDate: snapshotDate, cutoffAt: new Date(cutoff).toISOString() } : null;
  }
  if (eligibleSource(instrument, 'Gate.io')) try {
    // 不指定limit，它与from/to互斥；请求截止15:04:59，仅接受15:04起点且明确已完成的行。
    const params = new URLSearchParams({ currency_pair: instrument.pair, interval: '1m', from: String(openedAt), to: String(cutoff / 1_000 - 1) });
    const rows = await fetchJson(`${GATE}/candlesticks?${params}`);
    const exact = Array.isArray(rows) ? rows.filter((row) => Array.isArray(row) && Number(row[0]) === openedAt) : [];
    if (exact.length === 1) {
      const row = exact[0];
      const price = positive(row[2]);
      if (price !== null && (row[7] === 'true' || row[7] === true)) return makeClose(price, 'crypto_close_gate_1505');
    }
  } catch { /* 同样精确校验HTX现货历史分钟 */ }
  if (eligibleSource(instrument, 'HTX')) try {
    // HTX REST没有from/to。仅在最近2000根覆盖目标时读取，不将参数猜测为历史支持。
    const size = Math.floor((Date.now() - openedAt * 1_000) / 60_000) + 2;
    if (size > 2_000) return null;
    const pair = instrument.htxPair!;
    const params = new URLSearchParams({ symbol: pair, period: '1min', size: String(Math.max(2, size)) });
    const data = await fetchJson(`${HTX}/market/history/kline?${params}`);
    if (!freshHtxResponse(data, `market.${pair}.kline.1min`, cutoff)) return null;
    const exact = Array.isArray(data.data) ? data.data.filter((row: any) => Number(row?.id) === openedAt) : [];
    if (exact.length !== 1) return null;
    const row = exact[0];
    const price = positive(row?.close);
    // HTX无closed字段：id+完整分钟 <= 回应生成时间与真实取数时间才是已完成证据。
    if (price !== null && openedAt * 1_000 + 60_000 <= Number(data.ts)
      && row.closed !== false && row.closed !== 'false') return makeClose(price, 'crypto_close_htx_1505');
  } catch { /* 不拿当前价/旧分钟补过去 */ }
  return null;
}

/** 15:05固定日结；实时缓存与历史缓存彻底分离。缺价/未来/无效日期返回缺项。 */
export async function fetchCryptoPortfolioCloseQuotes(symbols: string[], snapshotDate: string): Promise<Record<string, CryptoPortfolioQuote>> {
  const cutoff = snapshotCutoff(snapshotDate);
  const normalized = normalizeSymbols(symbols);
  if (cutoff === null || !normalized.length) return {};
  // VBT/BTY 不依赖 Gate/HTX 目录；只要请求中包含特殊资产，就不能因为目录失败整批返回空。
  // 但含普通币时必须等目录加载完成再逐个解析身份：提前返回会让普通币在本轮竞速中漏价
  // （37号含VBT时曾因此每日缺 ENA/LDO 等收盘价，日结连续失败）。纯特殊资产请求仍不拉目录。
  const hasSpecial = normalized.some(symbol => liveInstrument(symbol)?.special);
  const hasOrdinary = normalized.some(symbol => !liveInstrument(symbol)?.special);
  const directory = hasOrdinary ? await getDirectory() : null;
  if (hasOrdinary && !directory && !hasSpecial) return {};
  const result: Record<string, CryptoPortfolioQuote> = {};
  await Promise.all(normalized.map(async (symbol) => {
    const instrument = liveInstrument(symbol);
    if (!instrument) return;
    const key = `${snapshotDate}:${symbol}`;
    const cached = closeCache.get(key);
    if (cached && cached.expiresAt > Date.now() && verifiedQuote(symbol, cached.quote)) { result[symbol] = { ...cached.quote }; return; }
    let pending = closeFlights.get(key);
    if (!pending) {
      if ((closeMisses.get(key) ?? 0) > Date.now() || closeFlights.size >= MAX_CACHE) return;
      pending = (async () => {
        try {
          const quote = await fetchClose(instrument, snapshotDate, cutoff);
          if (!liveInstrument(symbol) || (quote && !verifiedQuote(symbol, quote))) return null;
          if (quote) {
            boundedSet(closeCache, key, { quote, expiresAt: Date.now() + 24 * 60 * 60_000 });
            closeMisses.delete(key);
          } else boundedSet(closeMisses, key, Date.now() + RETRY_MS);
          return quote;
        } finally { closeFlights.delete(key); }
      })();
      closeFlights.set(key, pending);
    }
    const quote = await pending;
    if (quote && verifiedQuote(symbol, quote)) result[symbol] = { ...quote };
  }));
  return result;
}

/**
 * ETH 时间认领：多源 ETH/USDT 现价聚合。
 * 规则书要求：至少 3 家行情源取中位数；单源价格偏离中位数超过阈值（默认 2%）暂停结算。
 * 服务器实测可达：Binance Vision（data-api.binance.vision）、Gate.io、LBank；
 * OKX、Coinbase 作为海外可达时的补充源，默认配置中一并启用，不可达时自动剔除。
 */
import {
  ETH_CLAIM_PRICE_SOURCE_LABEL,
  type EthClaimConfig,
  type EthClaimPriceSourceId,
  decimalToNumber,
} from "../shared/eth-claim";

export interface EthClaimPriceSourceResult {
  id: EthClaimPriceSourceId;
  label: string;
  ok: boolean;
  price: string | null;
  changePct: string | null;
  error: string | null;
}

export interface EthClaimPriceSnapshot {
  price: string | null;
  change24hPct: string | null;
  updatedAt: number;
  sources: EthClaimPriceSourceResult[];
  usableIds: EthClaimPriceSourceId[];
  usableCount: number;
  outliers: EthClaimPriceSourceId[];
  paused: boolean;
  pauseReason: string | null;
}

const REQUEST_TIMEOUT_MS = 6_000;
const CACHE_TTL_MS = 10_000;
// 服务器在国内，币安接口不可达。展示读取把每个源硬截断在 3 秒内，
// 币安两个域名并行竞速且单请求 2.5 秒封顶，避免每次刷新都卡 6 秒。
// 交易（购买/卖出）仍走原有的 6 秒完整等待，语义不变。
const DISPLAY_SOURCE_CAP_MS = 3_000;
const FAST_REQUEST_TIMEOUT_MS = 2_500;
// 展示读取允许沿用最近一次成功价：120 秒内立即返回旧价并在后台刷新。
const DISPLAY_MAX_STALE_MS = 120_000;

async function fetchJson(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'haoyouji-eth-claim/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function parsePositive(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function pctText(value: number | null): string | null {
  return value == null || !Number.isFinite(value) ? null : value.toFixed(4);
}

type PriceQuote = { price: number; changePct: number | null };

/** 多个地址同时请求，取第一个成功的；全部失败才报错（总耗时不超过单个超时）。 */
async function firstSuccessful(urls: string[], parse: (json: any) => PriceQuote, timeoutMs: number): Promise<PriceQuote> {
  let lastError: unknown = null;
  await new Promise<void>((resolve, reject) => {
    let pending = urls.length;
    for (const url of urls) {
      fetchJson(url, timeoutMs).then((json) => {
        try { resolve(parse(json)); } catch (error) { lastError = error; if (--pending === 0) reject(lastError); }
      }, (error) => {
        lastError = error;
        if (--pending === 0) reject(lastError);
      });
    }
  });
  throw lastError instanceof Error ? lastError : new Error('请求失败');
}

function parseBinanceTicker(json: any): PriceQuote {
  const price = parsePositive(json?.lastPrice);
  if (price == null) throw new Error('价格缺失');
  const change = Number(json?.priceChangePercent);
  return { price, changePct: Number.isFinite(change) ? change : null };
}

async function fetchBinance(timeoutMs = FAST_REQUEST_TIMEOUT_MS): Promise<PriceQuote> {
  return firstSuccessful([
    'https://data-api.binance.vision/api/v3/ticker/24hr?symbol=ETHUSDT',
    'https://api.binance.com/api/v3/ticker/24hr?symbol=ETHUSDT',
  ], parseBinanceTicker, timeoutMs);
}

async function fetchGate(): Promise<{ price: number; changePct: number | null }> {
  const json = await fetchJson('https://api.gateio.ws/api/v4/spot/tickers?currency_pair=ETH_USDT');
  const row = Array.isArray(json) ? json[0] : null;
  const price = parsePositive(row?.last);
  if (price == null) throw new Error('价格缺失');
  const change = Number(row?.change_percentage);
  return { price, changePct: Number.isFinite(change) ? change : null };
}

async function fetchLbank(): Promise<{ price: number; changePct: number | null }> {
  const json = await fetchJson('https://api.lbkex.com/v2/ticker.do?symbol=eth_usdt');
  const ticker = json?.data?.[0]?.ticker;
  const price = parsePositive(ticker?.latest);
  if (price == null) throw new Error('价格缺失');
  const change = Number(ticker?.change);
  return { price, changePct: Number.isFinite(change) ? change : null };
}

async function fetchOkx(): Promise<{ price: number; changePct: number | null }> {
  const json = await fetchJson('https://www.okx.com/api/v5/market/ticker?instId=ETH-USDT');
  const row = json?.data?.[0];
  const price = parsePositive(row?.last);
  if (price == null) throw new Error('价格缺失');
  const open = parsePositive(row?.open24h);
  return { price, changePct: open ? ((price - open) / open) * 100 : null };
}

async function fetchCoinbase(): Promise<{ price: number; changePct: number | null }> {
  const json = await fetchJson('https://api.exchange.coinbase.com/products/ETH-USD/stats');
  const price = parsePositive(json?.last);
  if (price == null) throw new Error('价格缺失');
  const open = parsePositive(json?.open);
  return { price, changePct: open ? ((price - open) / open) * 100 : null };
}

const FETCHERS: Record<EthClaimPriceSourceId, () => Promise<{ price: number; changePct: number | null }>> = {
  binance: fetchBinance,
  gate: fetchGate,
  lbank: fetchLbank,
  okx: fetchOkx,
  coinbase: fetchCoinbase,
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function toFixed8(value: number): string {
  return value.toFixed(8);
}

export async function aggregateEthClaimPrice(config: EthClaimConfig, sourceCapMs = REQUEST_TIMEOUT_MS): Promise<EthClaimPriceSnapshot> {
  const ids = config.price.sources.length > 0 ? config.price.sources : (['binance', 'gate', 'lbank'] as EthClaimPriceSourceId[]);
  const results = await Promise.all(ids.map(async (id): Promise<EthClaimPriceSourceResult> => {
    const fetcher = FETCHERS[id];
    const base = { id, label: ETH_CLAIM_PRICE_SOURCE_LABEL[id] };
    if (!fetcher) return { ...base, ok: false, price: null, changePct: null, error: '未知行情源' };
    const request = id === 'binance' ? fetchBinance(Math.min(sourceCapMs, FAST_REQUEST_TIMEOUT_MS)) : fetcher();
    let timer: ReturnType<typeof setTimeout>;
    try {
      const data = await Promise.race([
        request,
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('请求超时')), sourceCapMs); }),
      ]).finally(() => clearTimeout(timer));
      return { ...base, ok: true, price: toFixed8(data.price), changePct: pctText(data.changePct), error: null };
    } catch (error: any) {
      const message = error?.name === 'AbortError' || error?.name === 'TimeoutError' ? '请求超时' : (error?.message || '请求失败');
      return { ...base, ok: false, price: null, changePct: null, error: String(message).slice(0, 120) };
    }
  }));

  const okRows = results.filter(r => r.ok && r.price != null);
  const prices = okRows.map(r => decimalToNumber(r.price));
  const med = median(prices);
  const deviationLimit = decimalToNumber(config.price.pauseDeviationPct);
  const outliers: EthClaimPriceSourceId[] = [];
  const usable: EthClaimPriceSourceResult[] = [];
  if (med != null) {
    for (const row of okRows) {
      const p = decimalToNumber(row.price);
      if (deviationLimit > 0 && Math.abs(p - med) / med > deviationLimit) outliers.push(row.id);
      else usable.push(row);
    }
  }

  const minSources = Math.max(1, Math.min(config.price.minSources || 3, ids.length));
  let pauseReason: string | null = null;
  if (usable.length < minSources) {
    pauseReason = outliers.length > 0
      ? `单源价格偏离中位数超过 ${(deviationLimit * 100).toFixed(2)}%，结算暂停`
      : `可用行情源不足 ${minSources} 家，结算暂停`;
  }

  const usablePrices = usable.map(r => decimalToNumber(r.price));
  const usableChanges = usable.map(r => Number(r.changePct)).filter(n => Number.isFinite(n));
  const finalMedian = median(usablePrices);
  const changeMedian = median(usableChanges);

  return {
    price: finalMedian != null && finalMedian > 0 ? toFixed8(finalMedian) : (med != null && med > 0 ? toFixed8(med) : null),
    change24hPct: pctText(changeMedian),
    updatedAt: Date.now(),
    sources: results,
    usableIds: usable.map(r => r.id),
    usableCount: usable.length,
    outliers,
    paused: pauseReason != null,
    pauseReason,
  };
}

let cached: { snapshot: EthClaimPriceSnapshot; at: number } | null = null;
let inFlight: Promise<EthClaimPriceSnapshot> | null = null;

export async function getEthClaimPrice(config: EthClaimConfig, options: { force?: boolean } = {}): Promise<EthClaimPriceSnapshot> {
  const fresh = cached && Date.now() - cached.at <= CACHE_TTL_MS;
  if (options.force) {
    if (inFlight) return inFlight;
    inFlight = aggregateEthClaimPrice(config).then(snapshot => {
      cached = { snapshot, at: Date.now() };
      return snapshot;
    }).finally(() => { inFlight = null; });
    return inFlight;
  }
  if (fresh) return cached!.snapshot;
  if (inFlight) return inFlight;
  inFlight = aggregateEthClaimPrice(config).then(snapshot => {
    cached = { snapshot, at: Date.now() };
    return snapshot;
  }).finally(() => { inFlight = null; });
  return inFlight;
}

/** 只用于展示读取（认领首页/订单列表/订单详情）：有 120 秒内的成功价就立即返回，后台再刷新。
 *  交易路径继续使用 getEthClaimPrice 的严格语义，不读取过期价。 */
export async function getEthClaimPriceForDisplay(config: EthClaimConfig): Promise<EthClaimPriceSnapshot> {
  const age = cached ? Date.now() - cached.at : Number.POSITIVE_INFINITY;
  if (cached && age <= DISPLAY_MAX_STALE_MS) {
    if (age > CACHE_TTL_MS && !inFlight) {
      inFlight = aggregateEthClaimPrice(config, DISPLAY_SOURCE_CAP_MS).then(snapshot => {
        cached = { snapshot, at: Date.now() };
        return snapshot;
      }).catch(() => cached!.snapshot).finally(() => { inFlight = null; });
    }
    return cached.snapshot;
  }
  if (inFlight) return inFlight;
  inFlight = aggregateEthClaimPrice(config, DISPLAY_SOURCE_CAP_MS).then(snapshot => {
    cached = { snapshot, at: Date.now() };
    return snapshot;
  }).finally(() => { inFlight = null; });
  return inFlight;
}

// ── SOL 行情（仅首页展示，不参与 ETH 购买结算）────────────────────────────

export interface EthClaimSolSnapshot {
  price: string | null;
  change24hPct: string | null;
  updatedAt: number;
  paused: boolean;
  pauseReason: string | null;
}

const SOL_CACHE_TTL_MS = 30_000;
let solCache: { at: number; snap: EthClaimSolSnapshot } | null = null;
let solPending: Promise<EthClaimSolSnapshot> | null = null;

type SolQuote = { price: number; changePct: number | null };

async function solBinance(): Promise<SolQuote> {
  return firstSuccessful([
    'https://data-api.binance.vision/api/v3/ticker/24hr?symbol=SOLUSDT',
    'https://api.binance.com/api/v3/ticker/24hr?symbol=SOLUSDT',
  ], parseBinanceTicker, FAST_REQUEST_TIMEOUT_MS);
}

async function solOkx(): Promise<SolQuote> {
  const json = await fetchJson('https://www.okx.com/api/v5/market/ticker?instId=SOL-USDT', FAST_REQUEST_TIMEOUT_MS);
  const row = json?.data?.[0];
  const price = parsePositive(row?.last);
  if (price == null) throw new Error('价格缺失');
  const open = parsePositive(row?.open24h);
  return { price, changePct: open ? ((price - open) / open) * 100 : null };
}

async function solGate(): Promise<SolQuote> {
  const json = await fetchJson('https://api.gateio.ws/api/v4/spot/tickers?currency_pair=SOL_USDT', FAST_REQUEST_TIMEOUT_MS);
  const row = Array.isArray(json) ? json[0] : null;
  const price = parsePositive(row?.last);
  if (price == null) throw new Error('价格缺失');
  const change = Number(row?.change_percentage);
  return { price, changePct: Number.isFinite(change) ? change : null };
}

async function solLbank(): Promise<SolQuote> {
  const json = await fetchJson('https://api.lbkex.com/v2/ticker.do?symbol=sol_usdt', FAST_REQUEST_TIMEOUT_MS);
  const ticker = json?.data?.[0]?.ticker;
  const price = parsePositive(ticker?.latest);
  if (price == null) throw new Error('价格缺失');
  const change = Number(ticker?.change);
  return { price, changePct: Number.isFinite(change) ? change : null };
}

async function solCoinbase(): Promise<SolQuote> {
  const json = await fetchJson('https://api.exchange.coinbase.com/products/SOL-USD/stats', FAST_REQUEST_TIMEOUT_MS);
  const price = parsePositive(json?.last);
  if (price == null) throw new Error('价格缺失');
  const open = parsePositive(json?.open);
  return { price, changePct: open ? ((price - open) / open) * 100 : null };
}

/** SOL 现价：多源取中位数，30 秒缓存。仅展示用。 */
export async function getSolUsdtPrice(): Promise<EthClaimSolSnapshot> {
  const now = Date.now();
  if (solCache && now - solCache.at < SOL_CACHE_TTL_MS) return solCache.snap;
  if (solPending) return solPending;
  solPending = (async () => {
    const results = (await Promise.allSettled([solBinance(), solOkx(), solGate(), solLbank(), solCoinbase()]))
      .filter((r): r is PromiseFulfilledResult<SolQuote> => r.status === 'fulfilled' && r.value.price > 0)
      .map(r => r.value);
    let snap: EthClaimSolSnapshot;
    if (results.length === 0) {
      snap = solCache?.snap ?? { price: null, change24hPct: null, updatedAt: now, paused: true, pauseReason: 'SOL 行情暂时获取失败' };
    } else {
      const prices = results.map(r => r.price).sort((a, b) => a - b);
      const mid = prices[Math.floor(prices.length / 2)];
      const near = results.filter(r => Math.abs(r.price - mid) / mid <= 0.05);
      const changes = near.map(r => r.changePct).filter((v): v is number => v != null);
      const avgChange = changes.length ? changes.reduce((s, v) => s + v, 0) / changes.length : null;
      snap = {
        price: mid.toFixed(4).replace(/0+$/, '').replace(/\.$/, ''),
        change24hPct: avgChange == null ? null : avgChange.toFixed(4),
        updatedAt: now,
        paused: false,
        pauseReason: null,
      };
    }
    solCache = { at: now, snap };
    return snap;
  })().finally(() => { solPending = null; });
  return solPending;
}

/** 只用于认领首页展示：30 秒内直接复用；超过 30 秒但不足 180 秒先返回旧价、后台刷新。
 *  SOL 卖出结算仍使用 getSolUsdtPrice 的严格语义。 */
export async function getSolUsdtPriceForDisplay(): Promise<EthClaimSolSnapshot> {
  const age = solCache ? Date.now() - solCache.at : Number.POSITIVE_INFINITY;
  if (solCache && age <= 180_000) {
    if (age >= SOL_CACHE_TTL_MS && !solPending) void getSolUsdtPrice().catch(() => undefined);
    return solCache.snap;
  }
  return getSolUsdtPrice();
}

// ── 日最低价（北京时间 00:00–24:00 窗口内 1 小时 K 线的最低价） ─────────────

async function lowHtx(sym: string, startMs: number, endMs: number): Promise<number | null> {
  // 与 52 号账本统一行情同源：HTX（火币）。
  for (const host of ["https://api.huobi.pro", "https://api.htx.com"]) {
    try {
      const json = await fetchJson(`${host}/market/history/kline?symbol=${sym.toLowerCase()}usdt&period=1hour&size=100`);
      const rows = (json?.data ?? []).filter((k: any) => Number(k?.["id"]) * 1000 >= startMs && Number(k?.["id"]) * 1000 < endMs);
      if (rows.length >= 20) return Math.min(...rows.map((k: any) => Number(k["low"])).filter(Number.isFinite));
    } catch { /* 换下一个 */ }
  }
  return null;
}

async function lowOkx(sym: string, startMs: number, endMs: number): Promise<number | null> {
  try {
    const json = await fetchJson(`https://www.okx.com/api/v5/market/history-candles?instId=${sym}-USDT&bar=1H&after=${endMs}&before=${startMs}&limit=100`);
    const rows = (json?.data ?? []).filter((k: any) => Number(k?.[0]) >= startMs && Number(k?.[0]) < endMs);
    if (rows.length >= 20) return Math.min(...rows.map((k: any) => Number(k[4])).filter(Number.isFinite));
  } catch { /* ignore */ }
  return null;
}

async function lowGate(sym: string, startMs: number, endMs: number): Promise<number | null> {
  try {
    const json = await fetchJson(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${sym}_USDT&from=${Math.floor(startMs / 1000)}&to=${Math.floor(endMs / 1000)}&interval=1h`);
    const rows = (Array.isArray(json) ? json : []).filter((k: any) => Number(k?.[0]) * 1000 >= startMs && Number(k?.[0]) * 1000 < endMs);
    if (rows.length >= 20) return Math.min(...rows.map((k: any) => Number(k[5])).filter(Number.isFinite));
  } catch { /* ignore */ }
  return null;
}

/** 取一个时间窗口内各行情源的最低价（Gate / HTX / OKX，与 52 号账本统一行情同源），多源取中位数；全部失败返回 null。 */
export async function fetchWindowLow(symbol: string, startMs: number, endMs: number): Promise<{ low: number; sources: string[] } | null> {
  const sym = symbol === "SOL" ? "SOL" : "ETH";
  const results = await Promise.all([lowGate(sym, startMs, endMs), lowHtx(sym, startMs, endMs), lowOkx(sym, startMs, endMs)]);
  const names = ["gate", "htx", "okx"];
  const ok = results.map((v, i) => ({ v, n: names[i] })).filter(r => r.v != null && Number.isFinite(r.v) && r.v > 0) as { v: number; n: string }[];
  if (ok.length === 0) return null;
  ok.sort((a, b) => a.v - b.v);
  const mid = ok.length >= 3 ? ok[1].v : ok[0].v;
  return { low: mid, sources: ok.map(r => r.n) };
}

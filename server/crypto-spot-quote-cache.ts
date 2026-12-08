import fs from 'fs';
import path from 'path';
import { CRYPTO_ASSET_CODES } from '../shared/crypto-asset-catalog';

/**
 * Unified demand-only crypto USDT spot quotes. No DB/scanner/security parser imports,
 * startup I/O, interval, aliases, historical prices, swaps or mark prices.
 * This crypto-only boundary accepts BASE codes (including bare ETH as crypto), NOT
 * portfolio/security symbols. Callers must establish CRYPTO identity before calling.
 * A static catalogue is not trading evidence: each source needs a verified spot directory.
 * 目录刷新失败时仅允许上一份成功目录在有限宽限期内继续核验身份，超期必须失败关闭。
 */
export type UnifiedCryptoSpotQuote = {
  code: string;
  price: number;
  currency: 'USDT';
  source: 'Gate.io' | 'HTX';
  /** Gate: actual successful HTTP receipt; HTX: validated response ts, never restamped. */
  updatedAt: string;
  /** 刷新失败时沿用的最近一次成功价；仅供展示/估值，不能当作结算或成交证据。 */
  stale?: boolean;
  /** Ticker rolling-24h statistics; todayOpen is the ticker-implied 24h open, not day K. */
  patch?: { todayOpen?: number; changePercent?: number; high24h?: number; low24h?: number;
    volume24h?: number; quoteVolume24h?: number };
};
export type UnifiedCryptoSpotInstrument = {
  code: string;
  pair: string;
  name: string;
  gatePair?: string;
  htxPair?: string;
  gateDelistingAt?: number | null;
  sources: Array<UnifiedCryptoSpotQuote['source']>;
};
export type UnifiedCryptoSpotQuoteHealth = {
  code: string;
  stale: boolean;
  directoryVerified: boolean;
  inFlight: boolean;
  source: UnifiedCryptoSpotQuote['source'] | null;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  consecutiveFailures: number;
  lastError: string | null;
};

type JsonRow = Record<string, unknown>;
type Instrument = { code: string; pair: string; name: string; delistingAt?: number | null };
type SourceDirectory = {
  rows: Map<string, Instrument>;
  expiresAt: number;
  /** 最近一次成功目录在刷新失败后的有限宽限期；只用于身份核验，不冒充新目录。 */
  graceUntil: number;
  retryAt: number;
  updatedAt: string | null;
  lastError: string | null;
  flight: Promise<void> | null;
};
type CachedQuote = { quote: UnifiedCryptoSpotQuote; expiresAt: number };
type AttemptHealth = Pick<UnifiedCryptoSpotQuoteHealth,
  'source' | 'lastSuccessAt' | 'lastAttemptAt' | 'consecutiveFailures' | 'lastError'>;

const GATE = 'https://api.gateio.ws/api/v4/spot';
const HTX = 'https://api.huobi.pro';
const DIRECTORY_TTL_MS = 10 * 60_000;
// 目录刷新失败时保留上一份已验证身份的有限宽限期，避免一次瞬时失败清空全部持仓报价。
// 超过宽限期仍失败则必须重新核验，不能无限期沿用旧目录。
const DIRECTORY_STALE_GRACE_MS = 30 * 60_000;
const DIRECTORY_RETRY_MS = 15_000;
const QUOTE_TTL_MS = 2_500;
const QUOTE_RETRY_MS = 2_500;
const HTX_MAX_AGE_MS = 120_000;
const REQUEST_TIMEOUT_MS = 3_000;
// 全量身份目录实测约4.5秒，冷启动预算独立于单币行情；每源仍single-flight。
const DIRECTORY_TIMEOUT_MS = 12_000;
const MAX_CODES = CRYPTO_ASSET_CODES.length;
const MAX_CONCURRENT_REQUESTS = 8;
const MAX_PENDING_REQUESTS = CRYPTO_ASSET_CODES.length;
const newDirectory = (): SourceDirectory => ({ rows: new Map(), expiresAt: 0, graceUntil: 0,
  retryAt: 0, updatedAt: null, lastError: null, flight: null });
const gateDirectory = newDirectory();
const htxDirectory = newDirectory();
const quoteCache = new Map<string, CachedQuote>();
// 最近一次成功价的落盘副本只服务展示/估值兜底：进程重启或某个站点临时不可达时，
// 仍能返回上一次经过目录校验的真实报价，绝不在结算或成交核验中冒充新鲜价。
const PERSISTED_QUOTE_FILE = path.join(process.cwd(), 'crypto-spot-quote-cache.json');
const PERSISTED_QUOTES_ENABLED = process.env.NODE_ENV !== 'test' && !process.env.VITEST;
const catalogCodes = new Set<string>(CRYPTO_ASSET_CODES);
let persistedQuotes: Map<string, UnifiedCryptoSpotQuote> | null = null;
let persistedQuoteSaveTimer: ReturnType<typeof setTimeout> | null = null;

function loadPersistedQuotes(): Map<string, UnifiedCryptoSpotQuote> {
  if (persistedQuotes) return persistedQuotes;
  persistedQuotes = new Map();
  if (!PERSISTED_QUOTES_ENABLED) return persistedQuotes;
  try {
    const raw = JSON.parse(fs.readFileSync(PERSISTED_QUOTE_FILE, 'utf8')) as Record<string, unknown>;
    for (const [code, value] of Object.entries(raw)) {
      const quote = value as Partial<UnifiedCryptoSpotQuote>;
      if (!catalogCodes.has(code) || quote?.code !== code || quote?.currency !== 'USDT'
        || (quote?.source !== 'Gate.io' && quote?.source !== 'HTX')
        || !Number.isFinite(quote?.price) || Number(quote.price) <= 0
        || typeof quote?.updatedAt !== 'string' || !Number.isFinite(Date.parse(quote.updatedAt))
        || Date.parse(quote.updatedAt) > Date.now()) continue;
      persistedQuotes.set(code, { code, price: Number(quote.price), currency: 'USDT',
        source: quote.source, updatedAt: quote.updatedAt,
        ...(quote.patch && typeof quote.patch === 'object' ? { patch: { ...quote.patch } } : {}) });
    }
  } catch { /* 缺失或损坏的缓存按无缓存处理，下一次成功报价会重新落盘 */ }
  return persistedQuotes;
}

function schedulePersistedQuoteSave() {
  if (!PERSISTED_QUOTES_ENABLED || persistedQuoteSaveTimer) return;
  persistedQuoteSaveTimer = setTimeout(() => {
    persistedQuoteSaveTimer = null;
    try {
      const rows = Object.fromEntries(Array.from(loadPersistedQuotes().entries()));
      fs.writeFileSync(PERSISTED_QUOTE_FILE, JSON.stringify(rows, null, 2), 'utf8');
    } catch { /* 磁盘不可写时仅失去跨重启兜底，不影响当前内存报价 */ }
  }, 500);
}

function rememberPersistedQuote(quote: UnifiedCryptoSpotQuote) {
  if (!PERSISTED_QUOTES_ENABLED || !catalogCodes.has(quote.code)) return;
  loadPersistedQuotes().set(quote.code, { ...copyQuote(quote), stale: undefined });
  schedulePersistedQuoteSave();
}

function peekPersistedQuote(base: string): UnifiedCryptoSpotQuote | null {
  const code = baseCode(base);
  if (!code) return null;
  const quote = loadPersistedQuotes().get(code);
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) return null;
  const observedAt = Date.parse(quote.updatedAt);
  if (!Number.isFinite(observedAt) || observedAt > Date.now()) return null;
  return copyQuote({ ...quote, stale: true });
}

function staleQuoteOrPersisted(base: string): UnifiedCryptoSpotQuote | null {
  return peekUnifiedCryptoSpotQuoteAllowStale(base) ?? peekPersistedQuote(base);
}
const quoteMisses = new Map<string, number>();
const quoteFlights = new Map<string, Promise<UnifiedCryptoSpotQuote | null>>();
const health = new Map<string, AttemptHealth>();
let activeRequests = 0;
const requestWaiters: Array<() => void> = [];

function boundedSet<T>(map: Map<string, T>, key: string, value: T): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > MAX_CODES) map.delete(map.keys().next().value!);
}
function rowOf(value: unknown): JsonRow | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRow : null;
}
function numeric(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function positive(value: unknown): number | null {
  const number = numeric(value);
  return number !== null && number > 0 ? number : null;
}
function baseCode(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 32) return null;
  const code = raw.trim().toUpperCase();
  // BTY has separate, explicitly assigned Hotcoin/MEXC handling in the scanner.
  return /^[A-Z0-9][A-Z0-9_]{0,29}$/.test(code) && code !== 'USDT' && code !== 'BTY'
    ? code : null;
}
function isLeveraged(base: string, name: string, row: JsonRow): boolean {
  return /(?:[2-9]|10)(?:L|S|LONG|SHORT|BULL|BEAR|X)$/.test(base)
    || /\bleveraged\b|\bETF\b|\b[2-9](?:x|\s+times)\s+(?:long|short)\b|杠杆|倍做[多空]/i.test(name)
    || row.is_leveraged === true || row.leveraged === true;
}
function parseGateSpot(value: unknown): Instrument | null {
  const row = rowOf(value);
  if (!row || typeof row.base !== 'string') return null;
  const code = baseCode(row.base);
  const name = typeof row.base_name === 'string' && row.base_name.trim() ? row.base_name.trim() : row.base;
  if (!code || code !== row.base || row.quote !== 'USDT' || row.id !== `${code}_USDT`
    || row.type !== 'normal' || row.trade_status !== 'tradable' || isLeveraged(code, name, row)) return null;
  for (const start of [row.buy_start, row.sell_start]) {
    if (start == null) continue;
    const time = numeric(start);
    if (time === null || time < 0 || time * 1_000 > Date.now()) return null;
  }
  let delistingAt: number | null = null;
  if (row.delisting_time != null) {
    const time = numeric(row.delisting_time);
    if (time === null || time < 0) return null;
    if (time !== 0) delistingAt = time * 1_000;
    if (delistingAt !== null && delistingAt <= Date.now()) return null;
  }
  return { code, pair: `${code}_USDT`, name, delistingAt };
}
function parseHtxSpot(value: unknown): Instrument | null {
  const row = rowOf(value);
  const rawBase = row?.['base-currency'];
  if (!row || typeof rawBase !== 'string' || !/^[a-z0-9][a-z0-9_]{0,29}$/.test(rawBase)) return null;
  const code = baseCode(rawBase);
  if (!code || row['quote-currency'] !== 'usdt' || row.symbol !== `${rawBase}usdt`
    || row.state !== 'online' || row['api-trading'] !== 'enabled' || row['ca-state'] != null
    || isLeveraged(code, code, row)
    || /(?:^|,)\s*(?:etp|etf)\s*(?:,|$)/i.test(String(row.tags ?? ''))
    || ['underlying', 'mgmt-fee-rate', 'charge-time', 'rebal-time', 'rebal-threshold', 'init-nav']
      .some(key => row[key] != null)) return null;
  // Ordinary spot leverage-ratio describes margin eligibility, NOT an ETP flag.
  return { code, pair: row.symbol as string, name: code };
}

/** A slot is transferred to its waiter, so a new request cannot steal it. */
async function fetchJson(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  // Queue time is part of the request budget: an expired demand must not keep
  // draining the shared scanner queue after its portfolio caller has timed out.
  const deadline = Date.now() + timeoutMs;
  if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
    if (requestWaiters.length >= MAX_PENDING_REQUESTS) throw new Error('spot request queue full');
    await new Promise<void>((resolve, reject) => {
      const admit = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        const index = requestWaiters.indexOf(admit);
        if (index !== -1) requestWaiters.splice(index, 1);
        reject(new Error('spot request queue timeout'));
      }, timeoutMs);
      requestWaiters.push(admit);
    });
  } else activeRequests += 1;
  let hardTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const requestBudgetMs = deadline - Date.now();
    if (requestBudgetMs <= 0) throw new Error('spot request queue timeout');
    // AbortSignal covers connect/headers/body, but a stalled response.json() or a
    // runtime that ignores the signal must not leave this slot and its quote flight
    // pinned forever. The hard race releases the slot at the budget boundary.
    const work = (async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(requestBudgetMs) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (Date.now() > deadline) throw new Error('spot request timeout');
      return data;
    })();
    const hardTimeout = new Promise<never>((_, reject) => {
      hardTimer = setTimeout(() => reject(new Error('spot request hard timeout')), requestBudgetMs + 250);
    });
    return await Promise.race([work, hardTimeout]);
  } finally {
    if (hardTimer) clearTimeout(hardTimer);
    const next = requestWaiters.shift();
    if (next) next();
    else activeRequests -= 1;
  }
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'spot provider unavailable';
}
function refreshDirectory(state: SourceDirectory, source: UnifiedCryptoSpotQuote['source']): Promise<void> {
  if (state.flight) return state.flight;
  if (Date.now() < state.expiresAt || Date.now() < state.retryAt) return Promise.resolve();
  const pending = (async () => {
    try {
      const data = await fetchJson(source === 'Gate.io' ? `${GATE}/currency_pairs` : `${HTX}/v1/common/symbols`, DIRECTORY_TIMEOUT_MS);
      const wrapper = rowOf(data);
      const rows = source === 'Gate.io' ? data
        : wrapper?.status === 'ok' ? wrapper.data : null;
      if (!Array.isArray(rows)) throw new Error('invalid spot directory');
      const next = new Map<string, Instrument>();
      for (const row of rows) {
        const instrument = source === 'Gate.io' ? parseGateSpot(row) : parseHtxSpot(row);
        if (instrument) next.set(instrument.code, instrument);
      }
      state.rows = next; // Valid empty directory proves that no pair qualifies.
      state.updatedAt = new Date(Date.now()).toISOString();
      state.expiresAt = Date.now() + DIRECTORY_TTL_MS;
      state.graceUntil = 0;
      state.retryAt = 0;
      state.lastError = null;
    } catch (error) {
      // 刷新失败时，上一份已验证目录在有限宽限期内仍可作为身份证据；超过宽限期
      // 必须清空，避免已下架/已变更的交易对被无限期沿用。
      const updatedAtMs = state.updatedAt ? Date.parse(state.updatedAt) : Number.NaN;
      const graceUntil = Number.isFinite(updatedAtMs)
        ? updatedAtMs + DIRECTORY_TTL_MS + DIRECTORY_STALE_GRACE_MS : 0;
      if (state.rows.size === 0 || Date.now() >= graceUntil) {
        state.rows = new Map();
        state.expiresAt = 0;
        state.graceUntil = 0;
      } else {
        state.graceUntil = graceUntil;
      }
      state.retryAt = Date.now() + DIRECTORY_RETRY_MS;
      state.lastError = errorMessage(error);
    } finally { state.flight = null; }
  })();
  state.flight = pending;
  return pending;
}
async function ensureDirectories(): Promise<void> {
  // Separate TTL/retry/flight per source: one failure never invalidates the other.
  await Promise.all([refreshDirectory(gateDirectory, 'Gate.io'), refreshDirectory(htxDirectory, 'HTX')]);
  // 目录刷新失败时保留历史成功报价，展示/估值可继续沿用；身份核验仍由
  // eligibleInstrument 单独失败关闭，结算路径不会因为这份展示缓存而放行。
}
/** Live demands need one verified source, not completion of both full catalogues.
 * Directory enumeration/history still explicitly waits for the complete union.
 */
async function ensureQuoteDirectory(code: string): Promise<void> {
  const gate = refreshDirectory(gateDirectory, 'Gate.io');
  const htx = refreshDirectory(htxDirectory, 'HTX');
  if (peekUnifiedCryptoSpotInstrument(code)) return;
  await Promise.race([gate, htx]);
  // An empty/failed first directory is not proof the other source lacks this pair.
  if (!peekUnifiedCryptoSpotInstrument(code)) await Promise.all([gate, htx]);
}
function eligibleInstrument(code: string, source: UnifiedCryptoSpotQuote['source']): Instrument | null {
  const state = source === 'Gate.io' ? gateDirectory : htxDirectory;
  if (Date.now() >= state.expiresAt && Date.now() >= state.graceUntil) return null;
  const instrument = state.rows.get(code);
  if (!instrument || (instrument.delistingAt != null && instrument.delistingAt <= Date.now())) return null;
  return instrument;
}
/** Synchronous identity evidence; does not fetch or refresh anything. */
export function peekUnifiedCryptoSpotInstrument(base: string): UnifiedCryptoSpotInstrument | null {
  const code = baseCode(base);
  if (!code) return null;
  const gate = eligibleInstrument(code, 'Gate.io');
  const htx = eligibleInstrument(code, 'HTX');
  if (!gate && !htx) return null;
  const sources: UnifiedCryptoSpotQuote['source'][] = [];
  // 目录身份顺序必须与实际取价顺序一致：Gate 可用时始终排在 HTX 前，
  // 避免前端按“第一个来源”展示或调用时误把不可达的 HTX 当主源。
  if (gate) sources.push('Gate.io');
  if (htx) sources.push('HTX');
  return { code, pair: `${code}_USDT`, name: gate?.name ?? htx!.name, sources,
    ...(gate ? { gatePair: gate.pair, gateDelistingAt: gate.delistingAt ?? null } : {}),
    ...(htx ? { htxPair: htx.pair } : {}) };
}
/** Explicit directory-only call for CRYPTO search/identity integration; never pulls prices. */
export async function getUnifiedCryptoSpotDirectory(): Promise<UnifiedCryptoSpotInstrument[]> {
  await ensureDirectories();
  const codes = new Set([...Array.from(gateDirectory.rows.keys()), ...Array.from(htxDirectory.rows.keys())]);
  return Array.from(codes).map(peekUnifiedCryptoSpotInstrument)
    .filter((item): item is UnifiedCryptoSpotInstrument => item !== null);
}
function copyQuote(quote: UnifiedCryptoSpotQuote): UnifiedCryptoSpotQuote {
  return { ...quote, ...(quote.patch ? { patch: { ...quote.patch } } : {}) };
}
/** Synchronous display window is distinct from the 2.5s request TTL. No I/O.
 * 目录刷新失败后的有限宽限期内仍可读已验证身份；报价本身仍必须通过新鲜度检查。
 */
export function peekUnifiedCryptoSpotQuote(base: string, options?: { maxAgeMs?: number }): UnifiedCryptoSpotQuote | null {
  const code = baseCode(base);
  if (!code) return null;
  const cached = quoteCache.get(code);
  if (!cached || cached.quote.stale || !eligibleInstrument(code, cached.quote.source)) return null;
  const requestedAge = options?.maxAgeMs ?? HTX_MAX_AGE_MS;
  if (!Number.isFinite(requestedAge) || requestedAge < 0) return null;
  const maxAge = Math.min(requestedAge, HTX_MAX_AGE_MS);
  const timestamp = Date.parse(cached.quote.updatedAt);
  if (!Number.isFinite(timestamp) || timestamp > Date.now() || Date.now() - timestamp > maxAge) return null;
  return copyQuote(cached.quote);
}

/**
 * 展示/估值用的最近成功价：忽略报价年龄与目录宽限期，但仍只返回曾经通过
 * 来源校验的真实缓存。刷新失败时不会清空它，也不会伪造更新时间。
 */
export function peekUnifiedCryptoSpotQuoteAllowStale(base: string): UnifiedCryptoSpotQuote | null {
  const code = baseCode(base);
  if (!code) return null;
  const cached = quoteCache.get(code);
  if (!cached || !Number.isFinite(cached.quote.price) || cached.quote.price <= 0) return null;
  const observedAt = Date.parse(cached.quote.updatedAt);
  if (!Number.isFinite(observedAt) || observedAt > Date.now()) return null;
  return copyQuote({ ...cached.quote, stale: true });
}
function tickerPatch(row: JsonRow, source: UnifiedCryptoSpotQuote['source'], price: number): UnifiedCryptoSpotQuote['patch'] {
  const patch: NonNullable<UnifiedCryptoSpotQuote['patch']> = {};
  const fields = source === 'Gate.io'
    ? { high24h: 'high_24h', low24h: 'low_24h', volume24h: 'base_volume', quoteVolume24h: 'quote_volume' }
    : { high24h: 'high', low24h: 'low', volume24h: 'amount', quoteVolume24h: 'vol' };
  for (const [key, field] of Object.entries(fields)) {
    const value = numeric(row[field]);
    if (value !== null && (key === 'volume24h' || key === 'quoteVolume24h' ? value >= 0 : value > 0)) {
      patch[key as keyof typeof fields] = value;
    }
  }
  if (source === 'Gate.io') {
    const change = numeric(row.change_percentage);
    if (change !== null && change > -100) {
      const open = price / (1 + change / 100);
      if (Number.isFinite(open) && open > 0) { patch.changePercent = change; patch.todayOpen = open; }
    }
  } else {
    const open = positive(row.open);
    if (open !== null) {
      patch.todayOpen = open;
      const change = (price / open - 1) * 100;
      if (Number.isFinite(change)) patch.changePercent = change;
    }
  }
  return Object.keys(patch).length ? patch : undefined;
}
async function fetchSpotQuote(code: string): Promise<{ quote: UnifiedCryptoSpotQuote | null; error: string | null }> {
  await ensureQuoteDirectory(code);
  const errors: string[] = [];
  // Gate 始终是主源，目录处于宽限期时也一样；HTX 只作后备。
  // 不能因为 HTX 目录“更新鲜”就把宽限期内的 Gate 降为后备：HTX 一旦不可达，
  // 每个币都要先等满 3 秒，最终会拖垮整个共享请求队列并让全站现货断档。
  const gateEligible = !!eligibleInstrument(code, 'Gate.io');
  const sources: UnifiedCryptoSpotQuote['source'][] = gateEligible
    ? ['Gate.io', 'HTX'] : ['HTX', 'Gate.io'];
  for (const source of sources) {
    await refreshDirectory(source === 'Gate.io' ? gateDirectory : htxDirectory, source);
    const instrument = eligibleInstrument(code, source);
    if (!instrument) continue;
    try {
      if (source === 'Gate.io') {
        const data = await fetchJson(`${GATE}/tickers?currency_pair=${encodeURIComponent(instrument.pair)}`);
        const rows = Array.isArray(data) ? data.map(rowOf).filter(row => row?.currency_pair === instrument.pair) : [];
        const price = rows.length === 1 ? positive(rows[0]?.last) : null; // NOT mark_price.
        if (price !== null && eligibleInstrument(code, source)) {
          const patch = tickerPatch(rows[0]!, source, price);
          return { quote: { code, price, currency: 'USDT', source,
            updatedAt: new Date(Date.now()).toISOString(), ...(patch ? { patch } : {}) }, error: null };
        }
        errors.push('Gate.io invalid or unverified spot quote');
      } else {
        const data = rowOf(await fetchJson(`${HTX}/market/detail/merged?symbol=${encodeURIComponent(instrument.pair)}`));
        const price = positive(rowOf(data?.tick)?.close);
        const timestamp = positive(data?.ts);
        if (price !== null && timestamp !== null && data?.status === 'ok'
          && data.ch === `market.${instrument.pair}.detail.merged` && timestamp <= Date.now()
          && Date.now() - timestamp <= HTX_MAX_AGE_MS && eligibleInstrument(code, source)) {
          const patch = tickerPatch(rowOf(data.tick)!, source, price);
          return { quote: { code, price, currency: 'USDT', source,
            updatedAt: new Date(timestamp).toISOString(), ...(patch ? { patch } : {}) }, error: null };
        }
        errors.push('HTX invalid, stale or unverified spot quote');
      }
    } catch (error) { errors.push(`${source}: ${errorMessage(error)}`); }
  }
  return { quote: null, error: errors.join('; ') || 'no fresh active USDT spot directory evidence' };
}
function quoteFor(code: string, force: boolean, allowStale: boolean): Promise<UnifiedCryptoSpotQuote | null> {
  // Even force joins a prior attempt. Non-force also joins instead of serving an old
  // cached price while a forced refresh is pending.
  const flight = quoteFlights.get(code);
  if (flight) return flight;
  if (!force) {
    const cached = peekUnifiedCryptoSpotQuote(code);
    if (cached && (quoteCache.get(code)?.expiresAt ?? 0) > Date.now()) return Promise.resolve(cached);
    if ((quoteMisses.get(code) ?? 0) > Date.now()) {
      return Promise.resolve(allowStale ? staleQuoteOrPersisted(code) : null);
    }
  }
  if (quoteFlights.size >= MAX_CODES) {
    return Promise.resolve(allowStale ? staleQuoteOrPersisted(code) : null);
  }
  const prior = health.get(code);
  const attempt: AttemptHealth = { source: prior?.source ?? null, lastSuccessAt: prior?.lastSuccessAt ?? null,
    lastAttemptAt: new Date(Date.now()).toISOString(), consecutiveFailures: prior?.consecutiveFailures ?? 0,
    lastError: prior?.lastError ?? null };
  boundedSet(health, code, attempt);
  const pending = (async () => {
    try {
      const fetched = await fetchSpotQuote(code);
      const quote = fetched.quote;
      if (quote && eligibleInstrument(code, quote.source)) {
        boundedSet(quoteCache, code, { quote, expiresAt: Date.now() + QUOTE_TTL_MS });
        rememberPersistedQuote(quote);
        quoteMisses.delete(code);
        boundedSet(health, code, { ...attempt, source: quote.source, lastSuccessAt: quote.updatedAt,
          consecutiveFailures: 0, lastError: null });
        return quote;
      }
      // 保留上一次成功报价，供展示/估值兜底；刷新失败绝不返回 0 或伪造时间。
      const cached = quoteCache.get(code);
      if (cached) cached.quote.stale = true;
      boundedSet(quoteMisses, code, Date.now() + QUOTE_RETRY_MS);
      boundedSet(health, code, { ...attempt, consecutiveFailures: attempt.consecutiveFailures + 1,
        lastError: fetched.error ?? 'spot eligibility expired during request' });
      return allowStale ? staleQuoteOrPersisted(code) : null;
    } finally { quoteFlights.delete(code); }
  })();
  quoteFlights.set(code, pending);
  return pending;
}

/** At most one input per catalog asset and the same global quote-flight ceiling, regardless of overlapping callers.
 * force bypasses success/miss TTL only; never directory TTL/retry or request limits.
 */
export async function getUnifiedCryptoSpotQuotes(
  baseCodes: readonly string[], options?: { force?: boolean; allowStale?: boolean },
): Promise<Record<string, UnifiedCryptoSpotQuote>> {
  const codes = Array.from(new Set(baseCodes.slice(0, MAX_CODES).map(baseCode)
    .filter((code): code is string => code !== null)));
  if (!codes.length) return {};
  const result: Record<string, UnifiedCryptoSpotQuote> = {};
  await Promise.all(codes.map(async code => {
    const quote = await quoteFor(code, options?.force === true, options?.allowStale === true);
    if (quote && (quote.stale || eligibleInstrument(code, quote.source))) result[code] = copyQuote(quote);
  }));
  return result;
}
/** Health is computed at read time; a last successful source/time is diagnostic,
 * not permission to serve stale data. Never fetches, even for unknown codes.
 */
export function getUnifiedCryptoSpotQuoteHealth(base: string): UnifiedCryptoSpotQuoteHealth {
  const code = baseCode(base) ?? String(base);
  const previous = health.get(code);
  const directoryVerified = !!peekUnifiedCryptoSpotInstrument(code);
  return { code, stale: !peekUnifiedCryptoSpotQuote(code), directoryVerified,
    inFlight: quoteFlights.has(code), source: previous?.source ?? null,
    lastSuccessAt: previous?.lastSuccessAt ?? null, lastAttemptAt: previous?.lastAttemptAt ?? null,
    consecutiveFailures: previous?.consecutiveFailures ?? 0,
    lastError: directoryVerified ? previous?.lastError ?? null : 'no fresh active USDT spot directory evidence' };
}
/** Read-only diagnostics, including independent source directory status and hard limits. */
export function getUnifiedCryptoSpotQuoteCacheStatus() {
  const describe = (state: SourceDirectory) => ({ stale: Date.now() >= state.expiresAt,
    graceActive: Date.now() >= state.expiresAt && Date.now() < state.graceUntil,
    graceUntil: state.graceUntil,
    updatedAt: state.updatedAt, expiresAt: state.expiresAt, retryAt: state.retryAt,
    lastError: state.lastError, inFlight: !!state.flight, size: state.rows.size });
  return { activeRequests, pendingRequests: requestWaiters.length, quoteFlights: quoteFlights.size,
    cachedQuotes: quoteCache.size, directory: { gate: describe(gateDirectory), htx: describe(htxDirectory) },
    limits: { maxCodes: MAX_CODES, maxConcurrentRequests: MAX_CONCURRENT_REQUESTS,
      maxPendingRequests: MAX_PENDING_REQUESTS, quoteTtlMs: QUOTE_TTL_MS,
      directoryTtlMs: DIRECTORY_TTL_MS, directoryGraceMs: DIRECTORY_STALE_GRACE_MS } };
}

import { createHash } from 'node:crypto';
import { getAShareCompletedCutoff, isValidAShareTradeDate } from '../shared/a-share-completed-days';
import type { StockCheckupDataStatus } from '../shared/stock-checkup';
import { getTushareMarketToken } from './tushare-market-config';

/** No DB initialization, business imports, DDL or writes. The caller supplies a SELECT-only adapter. */
export type StockCheckupDb = { execute: (sql: string, params?: any[]) => Promise<any> };
export type StockCheckupRawNumber = number | string | null;
export interface StockCheckupProvenance { source: string; sourceUrl: string }
export interface StockCheckupBasic extends StockCheckupProvenance {
  ts_code: string; name: string | null; fullname: string | null; industry: string | null;
  list_status: string | null; list_date: string | null; delist_date: string | null;
}
export interface StockCheckupDaily extends StockCheckupProvenance {
  ts_code: string; trade_date: string; close: StockCheckupRawNumber;
  pct_chg: StockCheckupRawNumber; vol: StockCheckupRawNumber; amount: StockCheckupRawNumber;
}
export interface StockCheckupDailyBasic extends StockCheckupProvenance {
  ts_code: string; trade_date: string; pe_ttm: StockCheckupRawNumber; pb: StockCheckupRawNumber;
  total_mv: StockCheckupRawNumber; circ_mv: StockCheckupRawNumber; turnover_rate: StockCheckupRawNumber;
}
export interface StockCheckupAdjFactor extends StockCheckupProvenance {
  ts_code: string; trade_date: string; adj_factor: StockCheckupRawNumber;
}
export interface StockCheckupFinancial extends StockCheckupProvenance {
  ts_code: string; ann_date: string; end_date: string; roe: StockCheckupRawNumber;
  netprofit_yoy: StockCheckupRawNumber; tr_yoy: StockCheckupRawNumber; debt_to_assets: StockCheckupRawNumber;
  grossprofit_margin: StockCheckupRawNumber; netprofit_margin: StockCheckupRawNumber;
}
export interface StockCheckupNews extends StockCheckupProvenance {
  title: string; pub_time: string; src: string | null; content: string;
  /** Text supplied by the provider, not independently verified original article text. */
  matchBasis: 'name' | 'code-context';
}
export interface StockCheckupAnnouncement extends StockCheckupProvenance {
  title: string; ann_date: string; url: string | null;
}
export interface StockCheckupDatasetState { status: StockCheckupDataStatus; message: string }
export interface StockCheckupInputData {
  tsCode: string; fetchedAt: string; informationAsOf: string; completedCutoff: string;
  /** Latest observed completed market day (DB), or validated open day (trade_cal). Never the request date. */
  marketDate: string | null; marketDateSource: StockCheckupProvenance | null;
  basic: StockCheckupBasic | null; daily: StockCheckupDaily[];
  dailyBasic: StockCheckupDailyBasic | null; adjFactors: StockCheckupAdjFactor[];
  financial: StockCheckupFinancial[];
  states: Record<'basic' | 'daily' | 'dailyBasic' | 'adjFactor' | 'financial' | 'market', StockCheckupDatasetState>;
  news: StockCheckupDatasetState & {
    windowStart: string; windowEnd: string; scannedCount: number; truncated: boolean; items: StockCheckupNews[];
  };
  announcements: StockCheckupDatasetState & { items: StockCheckupAnnouncement[] };
  warnings: string[];
}

type Row = Record<string, unknown>;
type ApiResult = { rows: Row[]; ok: boolean; denied: boolean; message: string };
const API_URL = 'https://api.tushare.pro';
const CODE_RE = /^\d{6}\.(SH|SZ|BJ)$/;
const DAY = 86_400_000;
const DOCS: Record<string, number> = {
  stock_basic: 25, daily: 27, daily_basic: 32, adj_factor: 28,
  fina_indicator: 79, major_news: 195, anns_d: 176, trade_cal: 26,
};
const provenance = (api: string, local = false): StockCheckupProvenance => ({
  source: local ? `本地只读库 ts_${api}（Tushare同步）` : `Tushare ${api}`,
  sourceUrl: `https://tushare.pro/document/2?doc_id=${DOCS[api]}`,
});
const str = (v: unknown): string | null => typeof v === 'string' && v.trim() ? v.trim() : null;
const raw = (v: unknown): StockCheckupRawNumber => typeof v === 'number' || typeof v === 'string' ? v : null;
export function stockCheckupNumber(v: unknown): number | null {
  if (typeof v !== 'number' && (typeof v !== 'string' || !v.trim()
    || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
export function stockCheckupClock(now: Date) {
  if (!Number.isFinite(now.getTime())) throw new RangeError('Invalid current date');
  const beijing = new Date(now.getTime() + 8 * 3_600_000);
  return { today: beijing.toISOString().slice(0, 10).replace(/-/g, ''),
    informationAsOf: `${beijing.toISOString().slice(0, 19)}+08:00`,
    cutoff: getAShareCompletedCutoff(now) };
}
function displayDate(d: string): string { return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`; }

/** Bounded per-fetcher/per-authorization cache, including failures. No credentials in keys or results. */
type Cache = {
  values: Map<string, { result: ApiResult; expires: number }>;
  pending: Map<string, Promise<ApiResult>>; active: number; announcementDenied: { result: ApiResult; expires: number } | null;
  announcementProbe: Promise<ApiResult> | null;
};
const caches = new WeakMap<typeof fetch, Map<string, Cache>>();
function getCache(fetcher: typeof fetch, token: string): Cache {
  let scopes = caches.get(fetcher);
  if (!scopes) { scopes = new Map(); caches.set(fetcher, scopes); }
  const scope = createHash('sha256').update(token).digest('hex');
  let cache = scopes.get(scope);
  if (!cache) {
    if (scopes.size >= 4) scopes.delete(scopes.keys().next().value!);
    cache = { values: new Map(), pending: new Map(), active: 0, announcementDenied: null, announcementProbe: null }; scopes.set(scope, cache);
  }
  return cache;
}
async function tushare(api: string, params: Row, fields: string, ttl = 300_000): Promise<ApiResult> {
  const fetcher = globalThis.fetch;
  const token = getTushareMarketToken();
  if (!token) return { rows: [], ok: false, denied: false, message: `${api} 未配置访问权限` };
  const cache = getCache(fetcher, token);
  // Share denied permission briefly, but permit activation on the same token to recover.
  if (api === 'anns_d' && cache.announcementDenied && cache.announcementDenied.expires > Date.now()) return cache.announcementDenied.result;
  if (cache.announcementDenied && cache.announcementDenied.expires <= Date.now()) cache.announcementDenied = null;
  if (api === 'anns_d' && cache.announcementProbe) {
    const probe = await cache.announcementProbe;
    if (!probe.ok) return probe;
  }
  const key = JSON.stringify([api, params, fields]);
  const entry = cache.values.get(key);
  if (entry && entry.expires > Date.now()) return entry.result;
  if (cache.pending.has(key)) return cache.pending.get(key)!;
  if (cache.pending.size >= 64 || cache.active >= 12) {
    return { rows: [], ok: false, denied: false, message: `${api} 请求预算已满，稍后重试` };
  }
  cache.active++;
  const task = (async (): Promise<ApiResult> => {
    try {
      const response = await fetcher(API_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_name: api, token, params, fields }), signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return { rows: [], ok: false, denied: false, message: `${api} HTTP ${response.status}` };
      const json = await response.json() as { code?: number; data?: { fields?: unknown; items?: unknown } };
      if (Number(json.code) === 40203 && api === 'anns_d') {
        return { rows: [], ok: false, denied: true, message: '公告权限未开通' };
      }
      // Never forward provider error messages: they may echo credentials or request bodies.
      if (json.code !== 0 || !Array.isArray(json.data?.fields) || !Array.isArray(json.data?.items)) {
        return { rows: [], ok: false, denied: false, message: `${api} 数据未取得` };
      }
      const columns = json.data.fields as unknown[];
      if (!columns.every(c => typeof c === 'string')) return { rows: [], ok: false, denied: false, message: `${api} 字段异常` };
      const limit = Math.min(Number(params.limit) || 400, 400);
      const rows = (json.data.items as unknown[]).slice(0, limit).filter(Array.isArray)
        .map(item => Object.fromEntries(columns.map((field, i) => [field, item[i]])));
      return { rows, ok: true, denied: false, message: `${api} 已读取` };
    } catch { return { rows: [], ok: false, denied: false, message: `${api} 超时或网络不可用` }; }
  })();
  cache.pending.set(key, task);
  if (api === 'anns_d') cache.announcementProbe = task;
  try {
    const result = await task;
    for (const [k, v] of cache.values) if (v.expires < Date.now()) cache.values.delete(k);
    if (cache.values.size >= 256) cache.values.delete(cache.values.keys().next().value!);
    cache.values.set(key, { result, expires: Date.now() + (result.ok ? ttl : 60_000) });
    if (result.denied) cache.announcementDenied = { result, expires: Date.now() + 30 * 60_000 };
    return result;
  } finally {
    cache.pending.delete(key); cache.active--;
    if (cache.announcementProbe === task) cache.announcementProbe = null;
  }
}
async function select(db: StockCheckupDb | null, sql: string, params: any[] = []): Promise<Row[]> {
  if (!/^\s*SELECT\s/i.test(sql)) throw new TypeError('Stock checkup only permits SELECT');
  if (!db) return [];
  try {
    const result = await db.execute(sql, params);
    const rows = Array.isArray(result?.[0]) ? result[0] : result;
    return Array.isArray(rows) ? rows.filter((r): r is Row => !!r && typeof r === 'object' && !Array.isArray(r)) : [];
  } catch { return []; } // Missing table/history is a data gap, not a business initialization trigger.
}
function dates<T extends { trade_date: string }>(rows: T[], cutoff: string): T[] {
  const map = new Map<string, T>();
  for (const r of rows) if (isValidAShareTradeDate(r.trade_date) && r.trade_date <= cutoff && !map.has(r.trade_date)) map.set(r.trade_date, r);
  return [...map.values()].sort((a, b) => a.trade_date.localeCompare(b.trade_date)).slice(-130);
}
function dailyRows(rows: Row[], code: string, local: boolean, cutoff: string): StockCheckupDaily[] {
  return dates(rows.filter(r => r.ts_code === code).map(r => ({
    ...provenance('daily', local), ts_code: code, trade_date: String(r.trade_date ?? ''),
    close: raw(r.close), pct_chg: raw(r.pct_chg), vol: raw(r.vol), amount: raw(r.amount),
  })), cutoff);
}
function factorRows(rows: Row[], code: string, local: boolean, cutoff: string): StockCheckupAdjFactor[] {
  return dates(rows.filter(r => r.ts_code === code).map(r => ({ ...provenance('adj_factor', local),
    ts_code: code, trade_date: String(r.trade_date ?? ''), adj_factor: raw(r.adj_factor) })), cutoff);
}
function mergeDates<T extends { trade_date: string }>(local: T[], remote: T[], cutoff: string): T[] {
  // Local source has precedence for overlapping observations; missing dates only are supplemented.
  return dates([...local, ...remote], cutoff);
}
export function normalizeStockCheckupFinancial(rows: StockCheckupFinancial[], today: string): StockCheckupFinancial[] {
  const periods = new Map<string, StockCheckupFinancial>();
  for (const row of rows) {
    if (!isValidAShareTradeDate(row.ann_date) || !isValidAShareTradeDate(row.end_date)
      || row.ann_date > today || row.end_date > today || row.ann_date < row.end_date) continue;
    const old = periods.get(row.end_date);
    if (!old || row.ann_date > old.ann_date) periods.set(row.end_date, row);
  }
  return [...periods.values()].sort((a, b) => b.end_date.localeCompare(a.end_date)).slice(0, 8);
}
function financialRows(rows: Row[], code: string, local: boolean, today: string): StockCheckupFinancial[] {
  return normalizeStockCheckupFinancial(rows.filter(r => r.ts_code === code).map(r => ({
    ...provenance('fina_indicator', local), ts_code: code, ann_date: String(r.ann_date ?? ''), end_date: String(r.end_date ?? ''),
    roe: raw(r.roe), netprofit_yoy: raw(r.netprofit_yoy), tr_yoy: raw(r.tr_yoy), debt_to_assets: raw(r.debt_to_assets),
    grossprofit_margin: raw(r.grossprofit_margin), netprofit_margin: raw(r.netprofit_margin),
  })), today);
}
const plain = (value: unknown): string => (str(value) ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Two-character abbreviations alone never match. Exact code needs a nearby name/company context. */
export function matchStockCheckupNews(
  title: string, content: string, basic: Pick<StockCheckupBasic, 'name' | 'fullname'> | null, tsCode: string,
): { basis: 'name' | 'code-context'; index: number } | null {
  const text = `${title}\n${content}`;
  const names = [...new Set([basic?.fullname, basic?.name].filter((v): v is string => !!v))];
  for (const name of names.filter(n => (n.match(/[\u3400-\u9fff]/g) ?? []).length >= 4)) {
    const index = text.indexOf(name); if (index >= 0) return { basis: 'name', index };
  }
  const code = tsCode.slice(0, 6);
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(code)}(?:\\.${escapeRe(tsCode.slice(7))})?(?![A-Za-z0-9.])`, 'g');
  for (const m of text.matchAll(re)) {
    const nearby = text.slice(Math.max(0, m.index! - 60), m.index! + m[0].length + 60);
    if (names.some(n => nearby.includes(n)) || /公司|股份|证券代码|股票代码|上市|董事会/.test(nearby)) {
      return { basis: 'code-context', index: m.index! };
    }
  }
  return null;
}
function newsTime(v: unknown): { text: string; instant: number } | null {
  const text = str(v);
  if (!text || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(text)
    || !isValidAShareTradeDate(text.slice(0, 10).replace(/-/g, ''))) return null;
  const instant = Date.parse(text.replace(' ', 'T') + '+08:00');
  return Number.isFinite(instant) ? { text: text.replace('T', ' '), instant } : null;
}
export function selectStockCheckupNews(
  rows: Row[], basic: Pick<StockCheckupBasic, 'name' | 'fullname'> | null, code: string,
  start: string, now: Date, local = false,
): StockCheckupNews[] {
  const seen = new Set<string>();
  const result: StockCheckupNews[] = [];
  for (const row of [...rows].sort((a, b) => String(b.pub_time).localeCompare(String(a.pub_time)))) {
    const time = newsTime(row.pub_time);
    if (!time || time.text < start || time.instant > now.getTime()) continue;
    const title = plain(row.title), body = plain(row.content);
    if (!title) continue;
    const match = matchStockCheckupNews(title, body, basic, code);
    if (!match) continue;
    const key = title.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
    if (seen.has(key)) continue; seen.add(key);
    const bodyIndex = Math.max(0, match.index - title.length - 1);
    const begin = Math.max(0, bodyIndex - 60);
    result.push({ ...provenance('major_news', local), title: title.slice(0, 200), pub_time: time.text,
      src: str(row.src), content: body.slice(begin, begin + 240), matchBasis: match.basis });
    if (result.length === 5) break;
  }
  return result;
}
const state = (available: boolean, message: string, status: StockCheckupDataStatus = 'missing'): StockCheckupDatasetState => ({
  status: available ? 'ready' : status, message,
});

/** One bounded fetch per missing dataset; no pagination, retry loops, search engine or PDF parsing.
 * At most 9 external requests per invocation; financial/news/calendar use shared TTL + in-flight dedupe.
 */
export async function fetchStockCheckupData(tsCode: string, db: StockCheckupDb | null, now: Date = new Date()): Promise<StockCheckupInputData> {
  if (!CODE_RE.test(tsCode)) throw new TypeError('Invalid six-digit .SH/.SZ/.BJ stock code');
  const clock = stockCheckupClock(now), cutoff = clock.cutoff, warnings: string[] = [];
  const [localBasic, localDaily, localMarket, localFinancial] = await Promise.all([
    select(db, 'SELECT * FROM ts_stock_basic WHERE ts_code = ? LIMIT 1', [tsCode]),
    select(db, 'SELECT ts_code, trade_date, close, pct_chg, vol, amount FROM ts_daily WHERE ts_code = ? AND trade_date <= ? ORDER BY trade_date DESC LIMIT 130', [tsCode, cutoff]),
    select(db, 'SELECT MAX(trade_date) AS market_date FROM ts_daily WHERE trade_date <= ?', [cutoff]),
    select(db, 'SELECT * FROM ts_fina_indicator WHERE ts_code = ? AND ann_date <= ? AND end_date <= ? ORDER BY end_date DESC, ann_date DESC LIMIT 8', [tsCode, clock.today, clock.today]),
  ]);
  let basic: StockCheckupBasic | null = null;
  let basicRows = localBasic, basicLocal = true;
  if (!basicRows.some(r => r.ts_code === tsCode)) {
    const remote = await tushare('stock_basic', { ts_code: tsCode, limit: 1 }, 'ts_code,name,fullname,industry,list_status,list_date,delist_date');
    basicRows = remote.rows; basicLocal = false;
  }
  const b = basicRows.find(r => r.ts_code === tsCode);
  if (b) basic = { ...provenance('stock_basic', basicLocal), ts_code: tsCode, name: str(b.name), fullname: str(b.fullname),
    industry: str(b.industry), list_status: str(b.list_status), list_date: str(b.list_date), delist_date: str(b.delist_date) };
  let daily = dailyRows(localDaily, tsCode, true, cutoff);
  let marketDate = isValidAShareTradeDate(localMarket[0]?.market_date) && localMarket[0].market_date <= cutoff
    ? localMarket[0].market_date as string : null;
  let marketConfirmed = !!marketDate;
  let marketDateSource = marketDate ? provenance('daily', true) : null;
  // A weekday bound only decides whether to query the real calendar; it never manufactures a market date.
  const weekday = new Date(`${displayDate(cutoff)}T00:00:00Z`);
  while ([0, 6].includes(weekday.getUTCDay())) weekday.setUTCDate(weekday.getUTCDate() - 1);
  const weekdayBound = weekday.toISOString().slice(0, 10).replace(/-/g, '');
  if (!marketDate || marketDate < weekdayBound) {
    const start = new Date(weekday.getTime() - 14 * DAY).toISOString().slice(0, 10).replace(/-/g, '');
    const calendar = await tushare('trade_cal', { exchange: 'SSE', start_date: start, end_date: cutoff, limit: 30 }, 'cal_date,is_open', 3_600_000);
    const open = calendar.rows.filter(r => isValidAShareTradeDate(r.cal_date) && String(r.is_open) === '1' && r.cal_date <= cutoff)
      .map(r => String(r.cal_date)).sort().at(-1);
    if (open && (!marketDate || open > marketDate)) { marketDate = open; marketDateSource = provenance('trade_cal'); }
    marketConfirmed = calendar.ok && !!open;
    if (!calendar.ok) warnings.push('全市场交易日历未取得；市场日期仅为本地已观察行情日期。');
  }
  if (daily.length < 60 || (marketDate && daily.at(-1)?.trade_date !== marketDate)) {
    const remote = await tushare('daily', { ts_code: tsCode, end_date: cutoff, limit: 130 }, 'ts_code,trade_date,close,pct_chg,vol,amount');
    daily = mergeDates(daily, dailyRows(remote.rows, tsCode, false, cutoff), cutoff);
    if (!remote.ok) warnings.push(remote.message);
  }
  const latest = daily.at(-1)?.trade_date ?? null;
  // The target's row is a real market observation but cannot prove that a missing whole-market window is complete.
  if (latest && (!marketDate || latest > marketDate)) {
    marketDate = latest; marketDateSource = daily.at(-1)!; marketConfirmed = false;
    warnings.push('仅取得单股最新行情，不能据此确认全市场最新已完成日。');
  }
  const [localValuation, localFactors] = latest ? await Promise.all([
    select(db, 'SELECT ts_code, trade_date, pe_ttm, pb, total_mv, circ_mv, turnover_rate FROM ts_daily_basic WHERE ts_code = ? AND trade_date = ? LIMIT 1', [tsCode, latest]),
    select(db, 'SELECT ts_code, trade_date, adj_factor FROM ts_adj_factor WHERE ts_code = ? AND trade_date >= ? AND trade_date <= ? ORDER BY trade_date DESC LIMIT 130', [tsCode, daily[0].trade_date, latest]),
  ]) : [[], []];
  let valuationRows = localValuation, valuationLocal = true;
  if (latest && !valuationRows.some(r => r.ts_code === tsCode && r.trade_date === latest)) {
    const remote = await tushare('daily_basic', { ts_code: tsCode, trade_date: latest, limit: 1 }, 'ts_code,trade_date,pe_ttm,pb,total_mv,circ_mv,turnover_rate');
    valuationRows = remote.rows; valuationLocal = false;
  }
  const v = valuationRows.find(r => r.ts_code === tsCode && r.trade_date === latest);
  const dailyBasic: StockCheckupDailyBasic | null = v && latest ? { ...provenance('daily_basic', valuationLocal),
    ts_code: tsCode, trade_date: latest, pe_ttm: raw(v.pe_ttm), pb: raw(v.pb), total_mv: raw(v.total_mv),
    circ_mv: raw(v.circ_mv), turnover_rate: raw(v.turnover_rate) } : null;
  let adjFactors = factorRows(localFactors, tsCode, true, cutoff);
  const enoughFactors = () => daily.every(r => adjFactors.some(f => f.trade_date === r.trade_date && (stockCheckupNumber(f.adj_factor) ?? 0) > 0));
  if (latest && !enoughFactors()) {
    const remote = await tushare('adj_factor', { ts_code: tsCode, start_date: daily[0].trade_date, end_date: latest, limit: 130 }, 'ts_code,trade_date,adj_factor');
    // Invalid local factors are missing, not factors of 1, and can be supplemented by actual remote values.
    adjFactors = mergeDates(adjFactors.filter(f => (stockCheckupNumber(f.adj_factor) ?? 0) > 0), factorRows(remote.rows, tsCode, false, cutoff), cutoff);
  }
  let financial = financialRows(localFinancial, tsCode, true, clock.today);
  const remoteFinancial = await tushare('fina_indicator', { ts_code: tsCode, end_date: clock.today, limit: 8 },
    'ts_code,ann_date,end_date,roe,netprofit_yoy,tr_yoy,debt_to_assets,grossprofit_margin,netprofit_margin', 6 * 3_600_000);
  const fetchedFinancial = financialRows(remoteFinancial.rows, tsCode, false, clock.today);
  const financialRefreshConfirmed = remoteFinancial.ok && fetchedFinancial.length > 0;
  financial = normalizeStockCheckupFinancial([...fetchedFinancial, ...financial], clock.today);
  if (!financialRefreshConfirmed && financial.length) warnings.push(`${remoteFinancial.ok ? '财务刷新未取得有效记录' : remoteFinancial.message}；已有财务记录保留日期，最新披露期未核验。`);
  const windowStart = new Date(now.getTime() + 8 * 3_600_000 - 4 * DAY).toISOString().slice(0, 10) + ' 00:00:00';
  const windowEnd = clock.informationAsOf.slice(0, 19).replace('T', ' ');
  // Stable 5-minute upper bound shares the all-market cache across stocks requested
  // seconds apart. Actual publication times are still filtered to each caller's now.
  const newsQueryEnd = new Date(Math.ceil((now.getTime() + 8 * 3_600_000) / 300_000) * 300_000)
    .toISOString().slice(0, 19).replace('T', ' ');
  const localNews = await select(db, 'SELECT title, pub_time, src, content FROM ts_major_news WHERE pub_time >= ? AND pub_time <= ? ORDER BY pub_time DESC LIMIT 400', [windowStart, windowEnd]);
  const [newsResponse, annResponse] = await Promise.all([
    localNews.length ? Promise.resolve({ rows: localNews, ok: true, denied: false, message: '新闻窗口已读取' })
      : tushare('major_news', { start_date: windowStart, end_date: newsQueryEnd, limit: 400 }, 'title,pub_time,src,content'),
    tushare('anns_d', { ts_code: tsCode, start_date: windowStart.slice(0, 10).replace(/-/g, ''), end_date: clock.today, limit: 20 }, 'ts_code,ann_date,title,url', 30 * 60_000),
  ]);
  const newsItems = selectStockCheckupNews(newsResponse.rows, basic, tsCode, windowStart, now, localNews.length > 0);
  const truncated = newsResponse.rows.length >= 400;
  const annSeen = new Set<string>();
  const annItems = annResponse.rows.filter(r => r.ts_code === tsCode && isValidAShareTradeDate(r.ann_date)
    && r.ann_date <= clock.today && r.ann_date >= windowStart.slice(0, 10).replace(/-/g, ''))
    .sort((a, b) => String(b.ann_date).localeCompare(String(a.ann_date))).flatMap(r => {
      const title = plain(r.title), date = String(r.ann_date), key = `${date}:${title}`;
      if (!title || annSeen.has(key)) return []; annSeen.add(key);
      const url = str(r.url);
      return [{ ...provenance('anns_d'), title: title.slice(0, 200), ann_date: date,
        url: url && /^https:\/\//i.test(url) ? url : null }];
    }).slice(0, 5);
  const stale = !!(latest && marketDate && latest < marketDate);
  return { tsCode, fetchedAt: now.toISOString(), informationAsOf: clock.informationAsOf, completedCutoff: cutoff,
    marketDate, marketDateSource: marketDateSource ? { source: marketDateSource.source, sourceUrl: marketDateSource.sourceUrl } : null,
    basic, daily, dailyBasic, adjFactors, financial,
    states: {
      basic: state(!!basic, basic ? '股票身份来自实际记录' : '股票身份未取得；不推定上市状态'),
      daily: stale ? { status: 'stale', message: '个股最新行情落后于全市场最新已完成日；跨日判断暂停' }
        : state(!!latest, latest ? `实际日线最多130条，当前${daily.length}条` : '日线数据未取得'),
      dailyBasic: state(!!dailyBasic, dailyBasic ? '估值与个股最新行情同日' : '同日估值数据未取得'),
      adjFactor: state(!!latest && enoughFactors(), enoughFactors() && latest ? '所取日线的复权因子逐日齐全' : '复权因子不完整；不默认因子为1'),
      financial: financial.length > 0 && !financialRefreshConfirmed
        ? { status: 'partial', message: '保留本地已取得财务记录；最新披露期尚未核验，请注意报告期。' }
        : state(financial.length > 0, financial.length ? '已过滤未来日期并按报告期选择最近披露' : '财务指标未取得；不能据此判定财务差'),
      market: state(marketConfirmed, marketConfirmed ? '最新全市场已观察行情日或真实交易日历，非请求日期'
        : '全市场最新完成日未确认，仅保留已观察日期', marketDate ? 'partial' : 'missing'),
    },
    news: { ...state(newsResponse.ok, newsResponse.ok
      ? `新闻检索窗口${windowStart}至${windowEnd}（北京时间）；${truncated ? '达到400条上限，窗口不完整；' : ''}${newsItems.length ? '匹配仅为公司相关新闻线索，未经原文独立核验' : '没有公司命中不等于没有相关新闻'}`
      : newsResponse.message, 'unavailable'), windowStart, windowEnd, scannedCount: newsResponse.rows.length, truncated, items: newsItems },
    announcements: { ...state(annResponse.ok, annResponse.denied ? '公告权限未开通'
      : annResponse.ok ? `仅公告列表，未解析PDF正文；${annItems.length ? '标题不支持正文影响判断' : '窗口未取得匹配公告不等于没有公告'}` : annResponse.message, 'unavailable'), items: annItems },
    warnings,
  };
}

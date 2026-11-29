import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchStockCheckupData, matchStockCheckupNews, normalizeStockCheckupFinancial, selectStockCheckupNews,
  stockCheckupClock, type StockCheckupDb, type StockCheckupFinancial } from './stock-checkup-data';
import { buildStockCheckupReport } from './stock-checkup-analysis';

const now = new Date('2026-11-29T08:00:00Z');
const basic = { ts_code: '600000.SH', name: '浦发银行', fullname: '上海浦东发展银行股份有限公司', industry: '银行', list_status: 'L' };
const provenance = { source: 'Tushare fina_indicator', sourceUrl: 'https://tushare.pro/document/2?doc_id=79' };
function row(ann_date: string, end_date: string): StockCheckupFinancial {
  return { ...provenance, ts_code: '600000.SH', ann_date, end_date, roe: 8, netprofit_yoy: 10, tr_yoy: 3,
    debt_to_assets: 90, grossprofit_margin: null, netprofit_margin: null };
}
function fixtureDb(overrides: Partial<Record<string, unknown[]>> = {}): StockCheckupDb & { execute: ReturnType<typeof vi.fn> } {
  const daily = Array.from({ length: 60 }, (_, i) => ({ ts_code: '600000.SH',
    trade_date: new Date(Date.UTC(2026, 8, 29 + i)).toISOString().slice(0, 10).replace(/-/g, ''), close: 10, pct_chg: 1, vol: 100, amount: 1000 }));
  const tables: Record<string, unknown[]> = {
    ts_stock_basic: [basic], ts_daily: daily.reverse(),
    ts_daily_basic: [{ ts_code: basic.ts_code, trade_date: '20261127', pe_ttm: 5, pb: 0.6, total_mv: 100, circ_mv: 90, turnover_rate: 2 }],
    ts_adj_factor: daily.map(d => ({ ts_code: d.ts_code, trade_date: d.trade_date, adj_factor: 2 })),
    ts_fina_indicator: [row('20261030', '20260930')],
    ts_major_news: [{ title: '浦发银行披露季报', pub_time: '2026-11-27 10:00:00', src: '测试源', content: '正文摘要' }], ...overrides,
  };
  return { execute: vi.fn(async (sql: string) => {
    expect(sql.trim()).toMatch(/^SELECT /i); expect(sql).not.toMatch(/INSERT|UPDATE|DELETE|CREATE|ALTER|SHOW|DROP/i);
    if (sql.includes('MAX(trade_date)')) return [[{ market_date: '20261127' }], []];
    const table = sql.match(/FROM (ts_\w+)/)![1];
    return [tables[table] ?? [], []];
  }) };
}
function provider(data: Record<string, unknown[]> = {}, denied = true) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(String(url)).toBe('https://api.tushare.pro'); expect(init?.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init?.body)); const api = body.api_name;
    expect(body.params.limit).toBeLessThanOrEqual(400);
    if (api === 'anns_d' && denied) return new Response(JSON.stringify({ code: 40203, msg: 'sensitive provider error omitted' }));
    const rows = data[api] ?? [];
    const fields = rows.length ? Object.keys(rows[0] as object) : String(body.fields).split(',');
    return new Response(JSON.stringify({ code: 0, data: { fields, items: rows.map(r => fields.map(f => (r as Record<string, unknown>)[f])) } }));
  });
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('stock checkup matching and report time normalization', () => {
  it('does not match ambiguous two-character abbreviation', () => {
    const company = { name: '平安', fullname: '中国平安保险股份有限公司' };
    expect(matchStockCheckupNews('祝您平安', '平安健康生活', company, '601318.SH')).toBeNull();
    expect(matchStockCheckupNews('中国平安保险股份有限公司披露报告', '', company, '601318.SH')?.basis).toBe('name');
    expect(matchStockCheckupNews('浦发银行发布报告', '', basic, basic.ts_code)?.basis).toBe('name');
  });
  it('code needs exact boundary and nearby company context', () => {
    expect(matchStockCheckupNews('编号16000001', '公司', null, basic.ts_code)).toBeNull();
    expect(matchStockCheckupNews('值600000', '普通数字', null, basic.ts_code)).toBeNull();
    expect(matchStockCheckupNews('股票代码600000.SH 公司报告', '', null, basic.ts_code)?.basis).toBe('code-context');
    expect(matchStockCheckupNews('股票代码600000.SZ 公司报告', '', null, basic.ts_code)).toBeNull();
    expect(matchStockCheckupNews('600000', `${'a'.repeat(100)}公司`, null, basic.ts_code)).toBeNull();
  });
  it('filters future, dedupes reposts and keeps no more than five summaries', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ title: `浦发银行新闻${i}`, content: '<p>' + '摘要'.repeat(300) + '</p>', pub_time: '2026-11-27 10:00:00', src: '媒体' }));
    rows.unshift({ ...rows[0], pub_time: '2026-11-30 10:00:00' }); rows.push({ ...rows[1], src: '转载' });
    const result = selectStockCheckupNews(rows, basic, basic.ts_code, '2026-11-25 00:00:00', now);
    expect(result).toHaveLength(5); expect(new Set(result.map(n => n.title)).size).toBe(5);
    expect(result.every(n => n.content.length <= 240 && !n.content.includes('<p>'))).toBe(true);
  });
  it('keeps report period and latest past disclosure; refuses future/invalid dates', () => {
    const result = normalizeStockCheckupFinancial([row('20261020', '20260930'), row('20261030', '20260930'),
      row('20261130', '20260930'), row('20261131', '20260930'), row('20270101', '20261231'), row('20260901', '20260930')], '20261129');
    expect(result).toHaveLength(1); expect(result[0].ann_date).toBe('20261030'); expect(result[0].end_date).toBe('20260930');
  });
  it('uses Beijing cutoff rather than UTC date or server TZ', () => {
    expect(stockCheckupClock(new Date('2026-11-30T06:59:59Z')).cutoff).toBe('20261129');
    expect(stockCheckupClock(new Date('2026-11-30T07:00:00Z')).cutoff).toBe('20261130');
  });
});

describe('stock checkup read-only data retrieval', () => {
  it('uses supplied local rows, SELECT only, maps provenance and does not leak credentials', async () => {
    const fetcher = provider(); vi.stubGlobal('fetch', fetcher);
    const db = fixtureDb(), data = await fetchStockCheckupData(basic.ts_code, db, now);
    const apis = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).api_name);
    expect(apis).toEqual(['fina_indicator', 'anns_d']);
    expect(data.daily).toHaveLength(60); expect(data.daily[0].trade_date).toBe('20260929');
    expect(data.daily.at(-1)!.trade_date).toBe('20261127'); expect(data.marketDate).toBe('20261127');
    expect(data.daily[0].source).toContain('本地只读库'); expect(data.financial[0].end_date).toBe('20260930');
    expect(data.states.financial.status).toBe('partial');
    expect(buildStockCheckupReport(data, now).sections.find(s => s.id === 'financial')!.evidence.some(e => e.label === '最新披露期未核验')).toBe(true);
    expect(data.announcements.message).toBe('公告权限未开通');
    expect(JSON.stringify(data)).not.toMatch(/token|sensitive provider error/);
    expect(buildStockCheckupReport(data, now).sections[0].status).toBe('ready');
    expect(db.execute.mock.calls.every(([sql]) => sql.startsWith('SELECT'))).toBe(true);
  });
  it('denied announcement probe is not repeated across stocks or refreshes', async () => {
    const fetcher = provider(); vi.stubGlobal('fetch', fetcher);
    await fetchStockCheckupData(basic.ts_code, fixtureDb(), now);
    await fetchStockCheckupData(basic.ts_code, fixtureDb(), now);
    const apis = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).api_name);
    expect(apis.filter(api => api === 'anns_d')).toHaveLength(1);
    expect(apis.filter(api => api === 'fina_indicator')).toHaveLength(1);
  });
  it('nonempty old local financial rows still refresh to the latest valid provider period', async () => {
    const fetcher = provider({ fina_indicator: [row('20261020', '20260930'), row('20261030', '20260930')] });
    vi.stubGlobal('fetch', fetcher);
    const d = await fetchStockCheckupData(basic.ts_code, fixtureDb({ ts_fina_indicator: [row('20260730', '20260630')] }), now);
    expect(d.financial.map(f => f.end_date)).toEqual(['20260930', '20260630']);
    expect(d.financial[0].ann_date).toBe('20261030');
    expect(d.financial[0].source).toBe('Tushare fina_indicator');
    expect(d.financial[1].source).toContain('本地只读库');
    expect(d.states.financial.status).toBe('ready');
  });
  it('announcement permission activation on the same token recovers after thirty minutes', async () => {
    let permitted = false;
    const denied = provider(), allowed = provider({ anns_d: [{ ts_code: basic.ts_code, ann_date: '20261127', title: '公开公告', url: 'https://example.org/document.pdf' }] }, false);
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => (permitted ? allowed : denied)(url, init));
    vi.stubGlobal('fetch', fetcher);
    const realNow = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(realNow);
    const first = await fetchStockCheckupData(basic.ts_code, fixtureDb(), now);
    expect(first.announcements.message).toBe('公告权限未开通');
    permitted = true;
    const cached = await fetchStockCheckupData(basic.ts_code, fixtureDb(), now);
    expect(cached.announcements.status).toBe('unavailable');
    clock.mockReturnValue(realNow + 31 * 60_000);
    const recovered = await fetchStockCheckupData(basic.ts_code, fixtureDb(), now);
    expect(recovered.announcements.status).toBe('ready');
    expect(recovered.announcements.items[0].title).toBe('公开公告');
    expect(fetcher.mock.calls.filter(([, init]) => JSON.parse(String(init?.body)).api_name === 'anns_d')).toHaveLength(2);
  });
  it('shares first announcement permission probe across simultaneous different stocks', async () => {
    const fetcher = provider({ stock_basic: [{ ...basic, ts_code: '000001.SZ' }] }); vi.stubGlobal('fetch', fetcher);
    await Promise.all([fetchStockCheckupData(basic.ts_code, fixtureDb(), now), fetchStockCheckupData('000001.SZ', fixtureDb(), now)]);
    const apis = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).api_name);
    expect(apis.filter(api => api === 'anns_d')).toHaveLength(1);
  });
  it('empty financial table falls back once and dedupes simultaneous provider requests', async () => {
    const fetcher = provider({ fina_indicator: [row('20261020', '20260930'), row('20261030', '20260930'), row('20261130', '20260930')] });
    vi.stubGlobal('fetch', fetcher);
    const db = fixtureDb({ ts_fina_indicator: [], ts_major_news: [] });
    const [a, b] = await Promise.all([fetchStockCheckupData(basic.ts_code, db, now), fetchStockCheckupData(basic.ts_code, db, now)]);
    const apis = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).api_name);
    expect(apis.filter(api => api === 'fina_indicator')).toHaveLength(1);
    expect(apis.filter(api => api === 'major_news')).toHaveLength(1); expect(apis.filter(api => api === 'anns_d')).toHaveLength(1);
    expect(a.financial[0].ann_date).toBe('20261030'); expect(a.financial[0].source).toBe('Tushare fina_indicator');
    expect(b.financial).toEqual(a.financial); expect(a.news.message).toContain('不等于没有相关新闻');
  });
  it('shares all-market news query across stock requests seconds apart', async () => {
    const fetcher = provider(); vi.stubGlobal('fetch', fetcher);
    const db = fixtureDb({ ts_major_news: [] });
    await fetchStockCheckupData(basic.ts_code, db, new Date('2026-11-29T08:00:01Z'));
    await fetchStockCheckupData(basic.ts_code, db, new Date('2026-11-29T08:00:02Z'));
    const apis = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).api_name);
    expect(apis.filter(api => api === 'major_news')).toHaveLength(1);
  });
  it('truncated 400-row all-source window is explicitly incomplete, not no-news claim', async () => {
    const news = Array.from({ length: 400 }, (_, i) => ({ title: `其他公司${i}`, pub_time: '2026-11-27 10:00:00', src: i % 2 ? '来源一' : '来源二', content: '资讯' }));
    const fetcher = provider({ major_news: news }); vi.stubGlobal('fetch', fetcher);
    const d = await fetchStockCheckupData(basic.ts_code, fixtureDb({ ts_major_news: [] }), now);
    expect(d.news.truncated).toBe(true); expect(d.news.items).toEqual([]); expect(d.news.message).toContain('窗口不完整');
    const req = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body))).find(b => b.api_name === 'major_news');
    expect(req.params.src).toBeUndefined(); expect(req.params.limit).toBe(400);
  });
  it('missing DB uses bounded HTTPS provider fallback and actual calendar', async () => {
    const fetcher = provider({ stock_basic: [basic], daily: [{ ts_code: basic.ts_code, trade_date: '20261126', close: 10, pct_chg: 0, vol: 100, amount: 100 }],
      trade_cal: [{ cal_date: '20261127', is_open: 1 }], fina_indicator: [row('20261030', '20260930')] });
    vi.stubGlobal('fetch', fetcher);
    const d = await fetchStockCheckupData(basic.ts_code, null, now);
    expect(fetcher.mock.calls.length).toBeLessThanOrEqual(9); expect(d.marketDate).toBe('20261127'); expect(d.states.daily.status).toBe('stale');
    expect(d.adjFactors).toEqual([]); expect(d.states.adjFactor.status).toBe('missing');
    expect(buildStockCheckupReport(d, now).sections[0].evidence.some(e => e.label.startsWith('MA'))).toBe(false);
  });
  it('missing tables and network errors do not invent listings or zero metrics', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('do not return this confidential error'); }));
    const d = await fetchStockCheckupData(basic.ts_code, { execute: async () => { throw new Error('missing table'); } }, now);
    expect(d.basic).toBeNull(); expect(d.daily).toEqual([]); expect(d.dailyBasic).toBeNull(); expect(d.marketDate).toBeNull();
    expect(d.announcements.status).toBe('unavailable'); expect(d.news.status).toBe('unavailable');
    expect(JSON.stringify(d)).not.toContain('confidential');
  });
  it('reads announcements as title-only and preserves HTTPS document boundary', async () => {
    const fetcher = provider({ anns_d: [
      { ts_code: basic.ts_code, ann_date: '20261127', title: '季报', url: 'https://example.org/document.pdf' },
      { ts_code: basic.ts_code, ann_date: '20261127', title: '未解析', url: 'http://example.org/document.pdf' },
    ] }, false); vi.stubGlobal('fetch', fetcher);
    const d = await fetchStockCheckupData(basic.ts_code, fixtureDb(), now);
    expect(d.announcements.status).toBe('ready'); expect(d.announcements.items[1].url).toBeNull();
    expect(d.announcements.message).toContain('未解析PDF正文');
    expect(fetcher.mock.calls.filter(([, init]) => JSON.parse(String(init?.body)).api_name === 'anns_d')).toHaveLength(1);
  });
  it('rejects malformed stock code before any I/O', async () => {
    const fetcher = provider(); vi.stubGlobal('fetch', fetcher); const db = fixtureDb();
    await expect(fetchStockCheckupData("600000.SH' OR 1=1", db, now)).rejects.toThrow('Invalid');
    expect(db.execute).not.toHaveBeenCalled(); expect(fetcher).not.toHaveBeenCalled();
  });
});

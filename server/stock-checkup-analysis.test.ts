import { describe, expect, it } from 'vitest';
import { buildStockCheckupReport } from './stock-checkup-analysis';
import { stockCheckupNumber, type StockCheckupInputData, type StockCheckupFinancial } from './stock-checkup-data';

const now = new Date('2026-11-29T08:00:00Z');
const source = { source: '本地只读库 ts_daily（Tushare同步）', sourceUrl: 'https://tushare.pro/document/2?doc_id=27' };
function input(): StockCheckupInputData {
  const daily = Array.from({ length: 60 }, (_, i) => {
    // Synthetic fixture dates are test-only, not a production fallback.
    const trade_date = new Date(Date.UTC(2026, 8, 29 + i)).toISOString().slice(0, 10).replace(/-/g, '');
    return { ...source, ts_code: '600000.SH', trade_date, close: 10 + i, pct_chg: 1, vol: 100, amount: 200 };
  });
  return { tsCode: '600000.SH', fetchedAt: now.toISOString(), informationAsOf: '2026-11-29T16:00:00+08:00', completedCutoff: '20261129',
    marketDate: '20261127', marketDateSource: source,
    basic: { ...source, ts_code: '600000.SH', name: '浦发银行', fullname: '上海浦东发展银行股份有限公司', industry: '银行', list_status: 'L', list_date: '19991110', delist_date: null },
    daily, dailyBasic: { ...source, ts_code: '600000.SH', trade_date: '20261127', pe_ttm: 5, pb: 0.6, total_mv: 100_000, circ_mv: 90_000, turnover_rate: 1 },
    adjFactors: daily.map(d => ({ ...source, ts_code: d.ts_code, trade_date: d.trade_date, adj_factor: 2 })),
    financial: [], states: {
      basic: { status: 'ready', message: '身份可读' }, daily: { status: 'ready', message: '行情可读' },
      dailyBasic: { status: 'ready', message: '估值可读' }, adjFactor: { status: 'ready', message: '因子可读' },
      financial: { status: 'missing', message: '财务指标未取得' }, market: { status: 'ready', message: '市场日可读' },
    },
    news: { status: 'ready', message: '没有命中不等于没有相关新闻', windowStart: '2026-11-25 00:00:00', windowEnd: '2026-11-29 16:00:00', scannedCount: 3, truncated: false, items: [] },
    announcements: { status: 'unavailable', message: '公告权限未开通', items: [] }, warnings: [] };
}
function financial(override: Partial<StockCheckupFinancial> = {}): StockCheckupFinancial {
  return { ...source, ts_code: '600000.SH', ann_date: '20261030', end_date: '20260930', roe: 8, netprofit_yoy: 10,
    tr_yoy: 2, debt_to_assets: 92, grossprofit_margin: null, netprofit_margin: 30, ...override };
}
const evidence = (data: StockCheckupInputData, section: string) => buildStockCheckupReport(data, now).sections.find(s => s.id === section)!.evidence;
const find = (data: StockCheckupInputData, section: string, label: string) => evidence(data, section).find(e => e.label === label)!;

describe('stock checkup deterministic analysis', () => {
  it.each([null, undefined, '', ' ', 'NaN', NaN, Infinity, true, [], {}, '0x10'])('keeps invalid number %s missing', value => {
    expect(stockCheckupNumber(value)).toBeNull();
  });
  it('keeps actual zero/negative decimals instead of truthiness fallback', () => {
    expect(stockCheckupNumber('0')).toBe(0); expect(stockCheckupNumber('-2.5')).toBe(-2.5);
  });
  it.each([0, -10])('nonpositive PE/PB %s is inapplicable, not cheap', n => {
    const d = input(); d.dailyBasic!.pe_ttm = n; d.dailyBasic!.pb = n;
    for (const label of ['PE_TTM', 'PB']) {
      const e = find(d, 'valuation', label); expect(e.value).toBe('不适用'); expect(e.numericValue).toBe(n); expect(e.severity).toBe('pending');
    }
  });
  it('missing PE is not attributed to loss or replaced with zero', () => {
    const d = input(); d.dailyBasic!.pe_ttm = null;
    const e = find(d, 'valuation', 'PE_TTM'); expect(e.value).toBe('缺失'); expect(e.numericValue).toBeNull();
    expect(e.detail).toContain('缺失不能归因为亏损');
  });
  it('computes real arithmetic MA5/20/60 with current-factor anchor', () => {
    const d = input(); d.adjFactors.slice(0, 59).forEach(f => { f.adj_factor = 1; });
    const expected = d.daily.slice(-5).reduce((sum, r, i) => sum + Number(r.close) * (i === 4 ? 1 : 0.5), 0) / 5;
    const ma = find(d, 'trend', 'MA5（当前锚前复权）');
    expect(ma.numericValue).toBe(expected); expect(ma.detail).toContain('当前因子(2)');
    expect(evidence(d, 'trend').filter(e => e.label.startsWith('MA'))).toHaveLength(3);
  });
  it('never assumes factor=1 or uses raw cross-date MA when factors absent', () => {
    const d = input(); d.adjFactors = [];
    expect(evidence(d, 'trend').some(e => e.label.startsWith('MA'))).toBe(false);
    expect(find(d, 'trend', '原始收盘价').numericValue).toBe(69);
    expect(find(d, 'trend', '复权依据不足').severity).toBe('pending');
  });
  it('volume baseline excludes current day and preserves original units', () => {
    const d = input(); d.daily.at(-1)!.vol = 1000;
    expect(find(d, 'trend', '当日量/前5交易日均量').numericValue).toBe(10);
    expect(find(d, 'trend', '当日成交量').unit).toBe('手');
    expect(find(d, 'trend', '当日成交额').unit).toBe('千元');
    expect(find(d, 'valuation', '总市值').unit).toBe('万元');
  });
  it('missing/zero volume baseline never generates fabricated ratio', () => {
    const d = input(); d.daily.slice(-6, -1).forEach(r => { r.vol = 0; });
    expect(evidence(d, 'trend').some(e => e.label === '当日量/前5交易日均量')).toBe(false);
    d.daily[57].vol = null;
    expect(evidence(d, 'trend').some(e => e.label === '当日量/前5交易日均量')).toBe(false);
  });
  it('weekend uses completed market date, not natural-day stale heuristic', () => {
    const report = buildStockCheckupReport(input(), now);
    expect(report.marketDate).toBe('2026-11-27');
    expect(report.sections.find(s => s.id === 'trend')!.status).toBe('ready');
  });
  it('individual older quote marks stale and disables all cross-date conclusions', () => {
    const d = input(); d.daily.pop(); d.dailyBasic!.trade_date = '20261126';
    const report = buildStockCheckupReport(d, now), trend = report.sections.find(s => s.id === 'trend')!;
    expect(trend.status).toBe('stale'); expect(report.sections.find(s => s.id === 'valuation')!.status).toBe('stale');
    expect(trend.evidence.some(e => e.label.startsWith('MA') || e.label === '当日量/前5交易日均量')).toBe(false);
    expect(report.summary.pending.join(' ')).toContain('跨日判断暂停');
  });
  it('ignores future and incomplete same-day data before Beijing close', () => {
    const d = input(); d.daily.push({ ...d.daily.at(-1)!, trade_date: '20261130', close: 9999 });
    const report = buildStockCheckupReport(d, new Date('2026-11-30T02:00:00Z'));
    expect(report.sections[0].evidence.find(e => e.label === '原始收盘价')!.numericValue).toBe(69);
    d.dailyBasic!.trade_date = '20261130';
    expect(buildStockCheckupReport(d, now).sections[1].status).toBe('missing');
  });
  it('unknown market anchor prohibits cross-day trend', () => {
    const d = input(); d.marketDate = null; d.states.market.status = 'missing';
    expect(evidence(d, 'trend').some(e => e.label.startsWith('MA'))).toBe(false);
  });
  it('bank leverage has no ordinary enterprise threshold', () => {
    const d = input(); d.financial = [financial()];
    const e = find(d, 'financial', '资产负债率');
    expect(e.numericValue).toBe(92); expect(e.severity).toBe('neutral'); expect(e.detail).toContain('不采用普通企业');
    expect(evidence(d, 'risk').some(e => e.label === '资产负债率')).toBe(false);
  });
  it('non-bank confirmed industry threshold is only an attention item', () => {
    const d = input(); d.basic!.industry = '食品'; d.financial = [financial()];
    expect(find(d, 'financial', '资产负债率').severity).toBe('attention');
    d.basic!.industry = null; expect(find(d, 'financial', '资产负债率').severity).toBe('neutral');
  });
  it('deduplicates fiscal period using latest nonfuture announcement', () => {
    const d = input(); d.financial = [financial({ ann_date: '20261020', netprofit_yoy: 10 }),
      financial({ ann_date: '20261031', netprofit_yoy: -4 }), financial({ ann_date: '20261130', netprofit_yoy: 100 }),
      financial({ ann_date: '20270101', end_date: '20261231' })];
    const e = find(d, 'financial', '净利润同比');
    expect(e.numericValue).toBe(-4); expect(e.date).toBe('2026-10-31'); expect(e.period).toBe('2026-09-30');
    expect(e.severity).toBe('risk'); expect(buildStockCheckupReport(d, now).summary.risk.join(' ')).toContain('-4%');
  });
  it('empty finances keep missing and do not synthesize cash-flow judgments', () => {
    const d = input(); const r = buildStockCheckupReport(d, now);
    expect(r.sections[2].status).toBe('missing'); expect(r.summary.pending.join(' ')).toContain('现金流与完整三表未覆盖');
    expect(r.summary.risk).toEqual([]);
  });
  it('separates no news hits from denied announcements and retained gaps', () => {
    const d = input(); d.news.scannedCount = 400; d.news.truncated = true;
    const r = buildStockCheckupReport(d, now);
    expect(find(d, 'events', '新闻读取状态').detail).toContain('窗口不完整');
    expect(find(d, 'events', '公告读取状态').value).toBe('公告权限未开通');
    expect(r.summary.pending.join(' ')).toContain('公告读取状态'); expect(r.summary.pending.join(' ')).toContain('新闻读取状态');
    expect(r.analysis).toEqual({ state: 'rules', message: '真实数据摘要已生成，AI解读待接入。', model: null });
  });
  it('never infers ST from a name; actual known delisting is risk', () => {
    const d = input(); d.basic!.name = '*ST测试';
    expect(buildStockCheckupReport(d, now).summary.risk).toEqual([]);
    d.basic!.list_status = 'D'; expect(buildStockCheckupReport(d, now).summary.risk.join(' ')).toContain('退市');
  });
  it('has complete traceable evidence and stable id, does not mutate raw data', () => {
    const d = input(), before = JSON.stringify(d), r = buildStockCheckupReport(d, now);
    expect(JSON.stringify(d)).toBe(before); expect(r.id).toBe(buildStockCheckupReport(d, now).id);
    const ids = r.sections.flatMap(s => s.evidence.map(e => e.id)); expect(new Set(ids).size).toBe(ids.length);
    for (const s of r.sections) for (const e of s.evidence) {
      expect(e.section).toBe(s.id); expect(e.id).toBeTruthy(); expect(e.source).toBeTruthy(); expect(e.date).toBeTruthy();
      expect(e.unit).toBeTruthy(); expect(e.detail).toBeTruthy(); expect(e.severity).toBeTruthy();
      expect(e.numericValue === null || Number.isFinite(e.numericValue)).toBe(true);
    }
  });
});

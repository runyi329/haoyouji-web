import { createHash } from 'node:crypto';
import type {
  StockCheckupReport, StockCheckupSection, StockCheckupSectionId, StockCheckupSeverity,
  StockCheckupEvidence, StockCheckupDataStatus,
} from '../shared/stock-checkup';
import { isValidAShareTradeDate } from '../shared/a-share-completed-days';
import {
  normalizeStockCheckupFinancial, stockCheckupClock, stockCheckupNumber,
  type StockCheckupInputData, type StockCheckupProvenance,
} from './stock-checkup-data';

const METHOD = 'stock-checkup-rules-v1';
const NONE: StockCheckupProvenance = { source: '确定性检查（依赖数据未取得）', sourceUrl: '' };
const date = (v: string | null): string | null => v && isValidAShareTradeDate(v)
  ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : null;
const fmt = (v: number): string => v.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const hash = (v: unknown): string => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24);
const positive = (v: unknown): number | null => { const n = stockCheckupNumber(v); return n !== null && n > 0 ? n : null; };
const nonnegative = (v: unknown): number | null => { const n = stockCheckupNumber(v); return n !== null && n >= 0 ? n : null; };

/** Pure calculation: no DB, fetch, model, business initialization, scoring, target or trade recommendations. */
export function buildStockCheckupReport(data: StockCheckupInputData, now: Date = new Date()): StockCheckupReport {
  const clock = stockCheckupClock(now);
  const cutoff = data.completedCutoff < clock.cutoff ? data.completedCutoff : clock.cutoff;
  const asOf = data.informationAsOf <= clock.informationAsOf ? data.informationAsOf : clock.informationAsOf;
  const disclosureCutoff = asOf.slice(0, 10).replace(/-/g, '');
  const asOfInstant = Math.min(now.getTime(), Date.parse(asOf));
  const seen = new Set<string>();
  const daily = [...data.daily].filter(r => {
    if (r.ts_code !== data.tsCode || !isValidAShareTradeDate(r.trade_date) || r.trade_date > cutoff || seen.has(r.trade_date)) return false;
    seen.add(r.trade_date); return true;
  }).sort((a, b) => a.trade_date.localeCompare(b.trade_date)).slice(-130);
  const latest = daily.at(-1);
  const market = isValidAShareTradeDate(data.marketDate) && data.marketDate <= cutoff ? data.marketDate : null;
  const stale = !!(latest && market && latest.trade_date < market);
  const marketKnown = !!market && data.states.market.status === 'ready';
  const current = !!latest && !stale && marketKnown;
  const sections: StockCheckupSection[] = [
    { id: 'trend', title: '趋势与量价', status: 'partial', summary: '', evidence: [] },
    { id: 'valuation', title: '估值位置', status: 'partial', summary: '', evidence: [] },
    { id: 'financial', title: '财务指标', status: 'partial', summary: '', evidence: [] },
    { id: 'events', title: '公告与新闻', status: 'partial', summary: '', evidence: [] },
    { id: 'risk', title: '风险检查', status: 'partial', summary: '', evidence: [] },
  ];
  const get = (id: StockCheckupSectionId) => sections.find(s => s.id === id)!;
  function add(section: StockCheckupSectionId, key: string, label: string, value: string,
    numericValue: number | null, unit: string | null, when: string | null, period: string | null,
    source: StockCheckupProvenance, detail: string, severity: StockCheckupSeverity = 'neutral'): StockCheckupEvidence {
    const ev: StockCheckupEvidence = { id: `${section}-${key}-${hash([data.tsCode, when, period, value, source.source])}`,
      section, label, value, numericValue, unit, date: when, period, ...source, detail, severity };
    get(section).evidence.push(ev); return ev;
  }
  const pending = (section: StockCheckupSectionId, key: string, label: string, detail: string,
    source: StockCheckupProvenance = NONE) => add(section, key, label, '待核验', null, '数据状态',
      asOf.slice(0, 10), null, source, detail, 'pending');
  const riskCopy = (ev: StockCheckupEvidence) => {
    get('risk').evidence.push({ ...ev, id: `risk-${ev.id}`, section: 'risk' });
  };

  const trend = get('trend');
  if (!latest) {
    trend.status = 'missing'; pending('trend', 'daily', '行情未取得', data.states.daily.message);
  } else {
    const close = positive(latest.close), pct = stockCheckupNumber(latest.pct_chg);
    add('trend', 'close', '原始收盘价', close === null ? '缺失或无效' : fmt(close), close, '元/股', date(latest.trade_date), null,
      latest, '人民币；daily.close，未复权的实际收盘价，不是实时成交价。', close === null ? 'pending' : 'neutral');
    const pctEv = add('trend', 'pct', '当日涨跌幅', pct === null ? '缺失' : fmt(pct), pct, '%', date(latest.trade_date), null,
      latest, '供应商daily.pct_chg原字段；不据此猜测涨跌停或ST。',
      pct === null ? 'pending' : current && Math.abs(pct) >= 7 ? 'attention' : 'neutral');
    if (pctEv.severity === 'attention') riskCopy(pctEv);
    for (const [key, label, unit, n] of [
      ['vol', '当日成交量', '手', nonnegative(latest.vol)],
      ['amount', '当日成交额', '千元', nonnegative(latest.amount)],
    ] as const) {
      add('trend', key, label, n === null ? '缺失' : fmt(n), n, unit, date(latest.trade_date), null, latest,
        key === 'vol' ? 'Tushare日线原单位：手（通常1手=100股），未当作股数。' : 'Tushare日线原单位：千元人民币，未当作元或万元。', n === null ? 'pending' : 'neutral');
    }
    if (!current) {
      trend.status = stale ? 'stale' : 'partial';
      pending('trend', 'current', '跨日判断暂停', stale
        ? `个股日线截至${date(latest.trade_date)}，落后市场日${date(market)}；不判断当前均线或量能趋势。`
        : '全市场最新已完成交易日未确认；仅展示原始当日行情。', latest);
    } else {
      const window = daily.slice(-60);
      const factors = new Map(data.adjFactors.filter(f => f.ts_code === data.tsCode).map(f => [f.trade_date, f]));
      const anchor = positive(factors.get(latest.trade_date)?.adj_factor);
      const validAdjustment = anchor !== null && window.every(r => positive(r.close) !== null && positive(factors.get(r.trade_date)?.adj_factor) !== null);
      if (!validAdjustment) {
        pending('trend', 'adjustment', '复权依据不足', '复权因子缺失或无效：不默认1、不用未复权序列替代MA5/20/60与跨日价格趋势。', latest);
      } else {
        // Current-anchor forward-adjusted close = raw close[t] * factor[t] / factor[current].
        const adjusted = window.map(r => positive(r.close)! * positive(factors.get(r.trade_date)?.adj_factor)! / anchor!);
        for (const size of [5, 20, 60]) {
          if (adjusted.length < size) {
            pending('trend', `ma${size}`, `MA${size}样本不足`, `仅${daily.length}条实际日线，不能补足${size}个交易样本。`, latest);
            continue;
          }
          const ma = adjusted.slice(-size).reduce((a, b) => a + b, 0) / size;
          const first = window[window.length - size];
          const usedSources = [...new Set(window.slice(-size).flatMap(r => [r.source, factors.get(r.trade_date)!.source]))].join(' + ');
          add('trend', `ma${size}`, `MA${size}（当前锚前复权）`, fmt(ma), ma, '元/股', date(latest.trade_date),
            `${date(first.trade_date)}至${date(latest.trade_date)}`, { source: usedSources, sourceUrl: factors.get(latest.trade_date)!.sourceUrl },
            `算术均线；逐日close×adj_factor/当前因子(${anchor})，${size}个真实交易日；非VWAP，非未来价格预测。`);
        }
      }
      const previous = daily.slice(-6, -1), volume = nonnegative(latest.vol);
      if (!validAdjustment) {
        pending('trend', 'volume-adjustment', '跨日量能判断暂停', '复权依据不足时仅保留当日原始行情，不做跨日量价判断。', latest);
      } else if (previous.length === 5 && previous.every(r => nonnegative(r.vol) !== null) && volume !== null) {
        const baseline = previous.reduce((sum, r) => sum + nonnegative(r.vol)!, 0) / 5;
        if (baseline > 0) {
          const ratio = volume / baseline;
          const ev = add('trend', 'volume-ratio', '当日量/前5交易日均量', fmt(ratio), ratio, '倍', date(latest.trade_date),
            `${date(previous[0].trade_date)}至${date(previous[4].trade_date)}`,
            { source: [...new Set([...previous, latest].map(r => r.source))].join(' + '), sourceUrl: latest.sourceUrl },
            `当日${volume}手 ÷ 前5个真实交易日平均${baseline}手；基准不包含当日，未与daily_basic供应商量比混用。${!validAdjustment ? '仅量能统计，不构成跨日价格趋势判断。' : ''}`,
            ratio >= 2 || ratio <= 0.5 ? 'attention' : 'neutral');
          if (ev.severity === 'attention') riskCopy(ev);
        } else pending('trend', 'volume-zero', '量能基准不可用', '前5日平均成交量为0，不做除零计算。', latest);
      } else pending('trend', 'volume-window', '量能窗口不足', '需要当日及此前5个实际交易日的非空有效成交量；不填补停牌日。', latest);
      trend.status = trend.evidence.some(e => e.severity === 'pending') ? 'partial' : 'ready';
    }
  }

  const valuation = get('valuation');
  const v = data.dailyBasic;
  if (!latest || !v || v.ts_code !== data.tsCode || v.trade_date !== latest.trade_date || v.trade_date > cutoff) {
    valuation.status = 'missing'; pending('valuation', 'snapshot', '同日估值未取得', '估值必须与个股最新实际行情同日；不借用其他日期或补0。');
  } else {
    for (const [key, label, value] of [['pe_ttm', 'PE_TTM', v.pe_ttm], ['pb', 'PB', v.pb]] as const) {
      const n = stockCheckupNumber(value), applicable = n !== null && n > 0;
      add('valuation', key, label, n === null ? '缺失' : !applicable ? '不适用' : fmt(n), n, '倍', date(v.trade_date), null, v,
        n === null ? '供应商未提供有效值；缺失不能归因为亏损，不能补0。'
          : !applicable ? `${label}≤0不能用于普通估值倍数比较；不由此单独判定亏损或便宜。`
          : `${key === 'pe_ttm' ? '供应商滚动市盈率' : '供应商市净率'}单点数据；未建立同业、行业或历史可比基准，不作贵便宜结论。`, applicable ? 'neutral' : 'pending');
    }
    for (const [key, label, unit] of [['total_mv', '总市值', '万元'], ['circ_mv', '流通市值', '万元'], ['turnover_rate', '换手率', '%']] as const) {
      const n = key === 'turnover_rate' ? nonnegative(v[key]) : positive(v[key]);
      add('valuation', key, label, n === null ? '缺失或无效' : fmt(n), n, unit, date(v.trade_date), null, v,
        unit === '万元' ? `daily_basic.${key}，人民币万元；非亿元。` : 'daily_basic.turnover_rate原始日换手率；不是资金流入。', n === null ? 'pending' : 'neutral');
    }
    valuation.status = stale ? 'stale' : 'partial';
  }
  pending('valuation', 'percentile', '历史分位未计算', '首版只取同日估值快照，没有足够同口径历史与同业样本，不编造历史分位。', v ?? NONE);

  const financial = normalizeStockCheckupFinancial(data.financial.filter(f => f.ts_code === data.tsCode), disclosureCutoff);
  const f = financial[0], financialSection = get('financial');
  const bank = !!data.basic?.industry && /银行/.test(data.basic.industry);
  if (!f) {
    financialSection.status = 'missing'; pending('financial', 'report', '财务指标未取得', data.states.financial.message);
  } else {
    add('financial', 'period', '最近取得报告期 / 披露日', `${date(f.end_date)} / ${date(f.ann_date)}`, null, '日期', date(f.ann_date), date(f.end_date), f,
      `仅使用ann_date及end_date均不晚于${date(disclosureCutoff)}的披露；同报告期取最近ann_date；有效报告期共${financial.length}个（最多8个）。不是单季推算。`);
    for (const [key, label] of [
      ['roe', 'ROE'], ['tr_yoy', '营业总收入同比'], ['netprofit_yoy', '净利润同比'],
      ['grossprofit_margin', '销售毛利率'], ['netprofit_margin', '销售净利率'], ['debt_to_assets', '资产负债率'],
    ] as const) {
      const n = stockCheckupNumber(f[key]);
      let severity: StockCheckupSeverity = n === null ? 'pending' : 'neutral';
      let detail = `fina_indicator.${key}供应商报告期指标，非审计原文独立核验；${key.endsWith('_yoy') ? '报告期累计同比，不与单季增速混比。' : '仅报告期口径，不与当日行情时点混淆。'}`;
      if (n !== null && ['tr_yoy', 'netprofit_yoy'].includes(key) && n < 0) { severity = 'risk'; detail += '该真实同比为负，提示增长收缩；不外推未来。'; }
      if (key === 'debt_to_assets') {
        if (bank) detail += '银行资产负债结构特殊，不采用普通企业资产负债率风险阈值，不据此评价偿债安全。';
        else if (!data.basic?.industry) detail += '行业未确认，不应用普通企业负债率阈值。';
        else if (n !== null && n >= 70) { severity = 'attention'; detail += '普通非银行企业关注阈值为70%；不是完整偿债风险评级。'; }
      }
      const ev = add('financial', key, label, n === null ? '缺失' : fmt(n), n, '%', date(f.ann_date), date(f.end_date), f, detail, severity);
      if (severity === 'risk' || severity === 'attention') riskCopy(ev);
    }
    financialSection.status = 'partial';
    if (data.states.financial.status !== 'ready') pending('financial', 'latest-disclosure', '最新披露期未核验', data.states.financial.message, f);
  }
  pending('financial', 'cashflow', '现金流与完整三表未覆盖', '未接入现金流量表、资产负债表和利润表完整原始数据，不评价现金流质量、完整财务安全或偿债能力。', f ?? NONE);

  const events = get('events');
  const newsDoc = { source: 'Tushare major_news（近几日所有来源窗口）', sourceUrl: 'https://tushare.pro/document/2?doc_id=195' };
  add('events', 'news-state', '新闻读取状态', data.news.status === 'ready' ? `已检索${data.news.scannedCount}条，匹配${data.news.items.length}条` : '新闻未取得',
    data.news.scannedCount, '条', asOf.slice(0, 10), `${data.news.windowStart}至${data.news.windowEnd}`, newsDoc,
    `${data.news.message}；没有命中不等于无新闻。${data.news.truncated ? '达到400条上限，检索窗口不完整。' : ''}`, 'pending');
  for (const [i, n] of data.news.items.slice(0, 5).entries()) {
    const instant = Date.parse(n.pub_time.replace(' ', 'T') + '+08:00');
    if (!Number.isFinite(instant) || instant > asOfInstant) continue;
    add('events', `news-${i}`, '相关新闻线索', n.title, null, '标题', n.pub_time, null, n,
      `来源媒体：${n.src ?? '未提供'}；匹配口径：${n.matchBasis === 'name' ? '公司全名或至少4字简称' : '边界股票代码+附近公司语境'}；${n.content ? `供应商摘要：${n.content}` : '未取得正文摘要。'} 标题和摘要未经原文独立核验，不据此断定事件影响。`, 'attention');
  }
  const annDoc = { source: 'Tushare anns_d', sourceUrl: 'https://tushare.pro/document/2?doc_id=176' };
  add('events', 'announcement-state', '公告读取状态', data.announcements.status === 'ready' ? '仅列表可读' : data.announcements.message,
    null, '数据状态', asOf.slice(0, 10), null, annDoc,
    `${data.announcements.message}；未进行PDF全文解析，不判断公告正文或影响；未取得不等于无公告。`, 'pending');
  for (const [i, a] of data.announcements.items.slice(0, 5).entries()) {
    if (!isValidAShareTradeDate(a.ann_date) || a.ann_date > disclosureCutoff) continue;
    add('events', `announcement-${i}`, '公告标题线索', a.title, null, '标题', date(a.ann_date), null,
      { source: a.source, sourceUrl: a.url && /^https:\/\//i.test(a.url) ? a.url : a.sourceUrl }, '仅列表标题，未解析PDF，不推断正文内容与影响。', 'attention');
  }
  events.status = data.news.status === 'unavailable' && data.announcements.status === 'unavailable' ? 'unavailable' : 'partial';

  const risk = get('risk');
  if (data.basic?.list_status) {
    const status = data.basic.list_status;
    add('risk', 'listing', '已知上市状态', status === 'L' ? '上市' : status === 'D' ? '退市' : status === 'P' ? '暂停上市' : status,
      null, '状态', asOf.slice(0, 10), null, data.basic, '仅stock_basic.list_status实际字段；不根据股票名字猜测ST或停牌。',
      status === 'D' || status === 'P' ? 'risk' : status === 'L' ? 'neutral' : 'pending');
  } else pending('risk', 'listing', '上市状态未确认', '不默认上市，不根据名称猜ST、退市或停牌。');
  if (latest && market) {
    add('risk', 'market-date', '个股 / 市场行情日期', `${date(latest.trade_date)} / ${date(market)}`, null, '日期', date(market), null,
      { source: `${latest.source} + ${data.marketDateSource?.source ?? '市场日期来源未确认'}`, sourceUrl: data.marketDateSource?.sourceUrl ?? latest.sourceUrl },
      stale ? '个股行情落后于全市场最新已完成交易日；可能停牌或数据缺口，不能仅凭旧日期断定停牌。当前跨日量价判断暂停。'
        : '比较实际完成市场日，不拿自然日或周末日期误报过期；报告不是实时盘口。', stale ? 'pending' : 'neutral');
  } else pending('risk', 'market-date', '行情时点未确认', '个股或全市场最新完成日缺失，相关时点与跨日判断不足。');
  pending('risk', 'coverage', '未覆盖的风险项', 'ST、涨跌停、解禁减持、资金流和完整财务安全未取得可靠专门数据；不猜测、不以未发现异常替代证券安全评级。');
  risk.status = stale ? 'stale' : 'partial';

  // Section text and short summaries are derived only from typed evidence; gaps are always retained.
  for (const section of sections) {
    const facts = section.evidence.filter(e => e.severity !== 'pending').slice(0, 2).map(e => `${e.label}：${e.value}${e.unit && !['状态', '日期', '标题'].includes(e.unit) ? e.unit : ''}`);
    const gaps = section.evidence.filter(e => e.severity === 'pending').map(e => e.label);
    section.summary = `${facts.join('；') || '暂无足够有效事实'}${gaps.length ? `；待核验：${gaps.slice(0, 2).join('、')}` : ''}。`;
  }
  const all = sections.flatMap(s => s.evidence);
  const summarize = (severity: StockCheckupSeverity, limit: number) => [...new Set(all.filter(e => e.severity === severity)
    .map(e => `${e.label}：${e.value}${e.numericValue !== null && e.unit ? e.unit : ''}${e.period ? `（报告期${e.period}）` : ''}`))].slice(0, limit);
  const observedAttention = summarize('attention', 3);
  const basicAttention = ['MA20（当前锚前复权）', 'PE_TTM', '营业总收入同比', 'ROE', '当日涨跌幅']
    .map(label => all.find(item => item.label === label && item.severity !== 'pending' && item.numericValue !== null))
    .filter((item): item is StockCheckupEvidence => Boolean(item)).slice(0, 3)
    .map(item => `${item.label}：${item.value}${item.unit || ''}${item.period ? `（报告期${item.period}）` : ''}`);
  const pendingSummary = sections.flatMap(s => {
    const gaps = s.evidence.filter(e => e.severity === 'pending');
    return gaps.length ? [`${s.title}：${[...new Set(gaps.map(e => e.label))].join('、')}`] : [];
  });
  const dataVersion = hash({ data, cutoff, asOf });
  const warnings = [...new Set([...data.warnings,
    '本报告是已完成日线与披露数据的研究快照，不是实时行情、完整证券安全评级或交易建议。',
    '供应商单源数据及新闻摘要未逐项与原始披露独立交叉核验；首版不输出目标价或交易推荐。',
    ...(stale ? ['个股行情日期落后市场日，当前跨日判断已暂停。'] : []),
  ])];
  return { id: hash([data.tsCode, METHOD, dataVersion]), tsCode: data.tsCode, name: data.basic?.name ?? data.tsCode,
    industry: data.basic?.industry ?? null, generatedAt: now.toISOString(), marketDate: date(market),
    informationAsOf: asOf, methodVersion: METHOD, dataVersion, sections,
    summary: { attention: observedAttention.length ? observedAttention : basicAttention, risk: summarize('risk', 3), pending: pendingSummary },
    analysis: { state: 'rules', message: '真实数据摘要已生成，AI解读待接入。', model: null }, warnings };
}

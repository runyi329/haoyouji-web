export const BUSINESS_PERIOD_OPTIONS = [
  { value: 'last7days', label: '近7天' },
  { value: 'last30days', label: '近30天' },
  { value: 'today', label: '今天' },
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
  { value: 'quarter', label: '本季度' },
  { value: 'halfYear', label: '本半年' },
  { value: 'year', label: '本年' },
  { value: 'lastMonth', label: '上月' },
  { value: 'lastQuarter', label: '上季度' },
  { value: 'lastYear', label: '去年' },
  { value: 'custom', label: '自定义' },
] as const;
export type BusinessPeriod = typeof BUSINESS_PERIOD_OPTIONS[number]['value'];
export type AnalyticsDateRange = {
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  label: string;
  period: BusinessPeriod;
};
export type AnalyticsMetric = { operatingIncome: number; operatingExpense: number; operatingBalance: number; cashIncome: number; cashExpense: number; cashBalance: number; capitalInjection: number; operatingMargin: number | null };
export type AnalyticsCategory = { id: number; ledgerId: number; name: string; type: 'income' | 'expense'; amount: number; count: number; percentage: number; capital?: boolean };
export type AnalyticsMember = { userId: number; name: string; count: number; operatingIncome: number; operatingExpense: number; capitalInjection: number; voucherCoverage: number | null };
export type AnalyticsLedgerSummary = AnalyticsMetric & { id: number; name: string; recordCount: number; operatingRecordCount: number; capitalRecordCount: number; voucherCoverage: number | null };
export type AnalyticsDaily = { date: string; operatingIncome: number; operatingExpense: number; cashIncome: number; cashExpense: number; cumulativeBalance: number };
export type AnalyticsRecordInput = { id: number; ledgerId: number; date: string; type: 'income' | 'expense' | 'transfer'; amount: number; categoryId: number | null; categoryName: string; createdBy: number; creatorName: string; hasVoucher: boolean; pendingExcluded: boolean; description: string };
export type AnalyticsLedgerInput = { id: number; name: string };
export type AnalyticsAggregateInput = { startDate: string; endDate: string; previousStartDate: string; previousEndDate: string; records: AnalyticsRecordInput[]; ledgers: AnalyticsLedgerInput[] };
export type AnalyticsInsight = { key: string; title: string; detail: string; value?: string };
export type BusinessAnalytics = {
  summary: AnalyticsMetric;
  previousSummary: AnalyticsMetric;
  ledgers: AnalyticsLedgerSummary[];
  daily: AnalyticsDaily[];
  categories: AnalyticsCategory[];
  members: AnalyticsMember[];
  insights: AnalyticsInsight[];
  previousHasData: boolean;
  previousLedgerCount: number;
};

const CAPITAL_CATEGORIES = ['备用金', '资本金', '股东投入', '投资款'];
export function isCapitalCategory(name: string): boolean {
  const normalized = name.trim();
  return CAPITAL_CATEGORIES.some(category => new RegExp(`^${category}(?:$|[\\s（(【\\[\\-·:：]|补充|收入)`).test(normalized));
}
export const money = (value: number): number => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
export const ratio = (part: number, total: number): number | null => total > 0 ? money(part / total * 100) : null;
export function beijingToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
function utcDate(value: string): Date { return new Date(`${value}T00:00:00Z`); }
export function addDays(value: string, days: number): string { const d = utcDate(value); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export function validDate(value: string): boolean { return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(utcDate(value).getTime()) && utcDate(value).toISOString().slice(0, 10) === value; }
export function daysInclusive(start: string, end: string): number { return Math.floor((utcDate(end).getTime() - utcDate(start).getTime()) / 86400000) + 1; }
export function getAnalyticsDateRange(period: BusinessPeriod, today = beijingToday(), customStart?: string, customEnd?: string): AnalyticsDateRange {
  const y = Number(today.slice(0, 4)); const m = Number(today.slice(5, 7));
  let start = today; let end = today; let label = '今天';
  if (period === 'last7days' || period === 'last30days') { start = addDays(today, period === 'last7days' ? -6 : -29); label = period === 'last7days' ? '近7天' : '近30天'; }
  if (period === 'week') { const offset = (utcDate(today).getUTCDay() + 6) % 7; start = addDays(today, -offset); label = '本周'; }
  if (period === 'month') { start = `${y}-${String(m).padStart(2, '0')}-01`; label = `${y}年${m}月`; }
  if (period === 'quarter') { const qm = Math.floor((m - 1) / 3) * 3 + 1; start = `${y}-${String(qm).padStart(2, '0')}-01`; label = `${y}年第${Math.floor((m - 1) / 3) + 1}季度`; }
  if (period === 'halfYear') { start = `${y}-${m <= 6 ? '01' : '07'}-01`; label = `${y}年${m <= 6 ? '上半年' : '下半年'}`; }
  if (period === 'year') { start = `${y}-01-01`; label = `${y}年`; }
  if (period === 'lastMonth' || period === 'lastQuarter' || period === 'lastYear') {
    const offset = period === 'lastMonth' ? 1 : period === 'lastQuarter' ? 3 : 12;
    const previous = new Date(Date.UTC(y, m - 1 - offset, 1));
    const py = previous.getUTCFullYear(); const pm = previous.getUTCMonth() + 1;
    if (period === 'lastYear') { start = `${py}-01-01`; end = `${py}-12-31`; label = `${py}年`; }
    else {
      const span = period === 'lastQuarter' ? 3 : 1;
      const firstMonth = Math.floor((pm - 1) / span) * span + 1;
      start = `${py}-${String(firstMonth).padStart(2, '0')}-01`;
      end = addDays(`${firstMonth + span === 13 ? py + 1 : py}-${String(firstMonth + span === 13 ? 1 : firstMonth + span).padStart(2, '0')}-01`, -1);
      label = period === 'lastMonth' ? `${py}年${pm}月` : `${py}年第${Math.floor((pm - 1) / 3) + 1}季度`;
    }
  }
  if (period === 'custom') {
    if (!customStart || !customEnd || !validDate(customStart) || !validDate(customEnd) || customStart > customEnd) throw new Error('请选择有效的起止日期');
    start = customStart; end = customEnd; label = '自定义周期';
  }
  const length = daysInclusive(start, end);
  if (length < 1 || length > 366) throw new Error('统计周期最长一年');
  return { startDate: start, endDate: end, previousStartDate: addDays(start, -length), previousEndDate: addDays(start, -1), label, period };
}
export const emptyMetric = (): AnalyticsMetric => ({ operatingIncome: 0, operatingExpense: 0, operatingBalance: 0, cashIncome: 0, cashExpense: 0, cashBalance: 0, capitalInjection: 0, operatingMargin: null });
function metricFor(records: AnalyticsRecordInput[]): AnalyticsMetric {
  const result = emptyMetric();
  for (const r of records) {
    if (r.pendingExcluded || r.type === 'transfer') continue;
    if (r.type === 'income') { result.cashIncome += r.amount; if (isCapitalCategory(r.categoryName)) result.capitalInjection += r.amount; else result.operatingIncome += r.amount; }
    else result.cashExpense += r.amount, result.operatingExpense += r.amount;
  }
  for (const key of Object.keys(result) as (keyof AnalyticsMetric)[]) if (key !== 'operatingMargin') result[key] = money(result[key] as number);
  result.operatingBalance = money(result.operatingIncome - result.operatingExpense);
  result.cashBalance = money(result.cashIncome - result.cashExpense);
  result.operatingMargin = ratio(result.operatingBalance, result.operatingIncome);
  return result;
}
export function aggregateBusinessAnalytics(input: AnalyticsAggregateInput): BusinessAnalytics {
  const active = input.records.filter(r => !r.pendingExcluded && r.date >= input.startDate && r.date <= input.endDate);
  const previous = input.records.filter(r => !r.pendingExcluded && r.date >= input.previousStartDate && r.date <= input.previousEndDate);
  const summary = metricFor(active);
  const ledgers: AnalyticsLedgerSummary[] = input.ledgers.map(l => {
    const rows = active.filter(r => r.ledgerId === l.id);
    const voucherRows = rows.filter(r => r.type !== 'transfer');
    return { ...l, ...metricFor(rows), recordCount: rows.length, operatingRecordCount: rows.filter(r => !isCapitalCategory(r.categoryName)).length, capitalRecordCount: rows.filter(r => isCapitalCategory(r.categoryName)).length, voucherCoverage: ratio(voucherRows.filter(r => r.hasVoucher).length, voucherRows.length) };
  }).sort((a, b) => b.recordCount - a.recordCount || b.operatingExpense - a.operatingExpense);
  const groups = new Map<string, AnalyticsCategory>();
  for (const r of active) {
    if (r.type === 'transfer') continue;
    const capital = isCapitalCategory(r.categoryName);
    const key = `${r.ledgerId}:${r.categoryId || 0}:${r.type}`;
    const item = groups.get(key) || { id: r.categoryId || 0, ledgerId: r.ledgerId, name: r.categoryName || '未分类', type: r.type as 'income' | 'expense', amount: 0, count: 0, percentage: 0, capital };
    item.amount += r.amount; item.count++; groups.set(key, item);
  }
  const categories = Array.from(groups.values()).map(c => ({ ...c, amount: money(c.amount), percentage: ratio(c.amount, c.capital ? summary.cashIncome : c.type === 'income' ? summary.operatingIncome : summary.operatingExpense) || 0 })).sort((a, b) => a.type.localeCompare(b.type) || b.amount - a.amount);
  const memberGroups = new Map<number, AnalyticsMember & { vouchers: number }>();
  for (const r of active) {
    if (r.type === 'transfer') continue;
    const item = memberGroups.get(r.createdBy) || { userId: r.createdBy, name: r.creatorName || '未命名成员', count: 0, operatingIncome: 0, operatingExpense: 0, capitalInjection: 0, voucherCoverage: null, vouchers: 0 };
    item.count++; if (r.hasVoucher) item.vouchers++;
    if (r.type === 'expense') item.operatingExpense += r.amount;
    else if (isCapitalCategory(r.categoryName)) item.capitalInjection += r.amount;
    else item.operatingIncome += r.amount;
    memberGroups.set(r.createdBy, item);
  }
  const members: AnalyticsMember[] = Array.from(memberGroups.values()).map(m => ({ userId: m.userId, name: m.name, count: m.count, operatingIncome: money(m.operatingIncome), operatingExpense: money(m.operatingExpense), capitalInjection: money(m.capitalInjection), voucherCoverage: ratio(m.vouchers, m.count) })).sort((a, b) => b.count - a.count);
  const daily: AnalyticsDaily[] = [];
  const chartEnd = input.endDate < beijingToday() ? input.endDate : beijingToday();
  let cumulativeBalance = 0;
  for (let date = input.startDate; date <= chartEnd; date = addDays(date, 1)) {
    const rows = active.filter(r => r.date === date && r.type !== 'transfer');
    const operatingIncome = money(rows.filter(r => r.type === 'income' && !isCapitalCategory(r.categoryName)).reduce((s, r) => s + r.amount, 0));
    const operatingExpense = money(rows.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0));
    const cashIncome = money(rows.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0));
    const cashExpense = operatingExpense;
    cumulativeBalance = money(cumulativeBalance + cashIncome - cashExpense);
    daily.push({ date, operatingIncome, operatingExpense, cashIncome, cashExpense, cumulativeBalance });
  }
  const expenses = active.filter(r => r.type === 'expense');
  const largest = expenses.reduce<AnalyticsRecordInput | null>((best, r) => !best || r.amount > best.amount ? r : best, null);
  const largestCategory = categories.find(c => c.type === 'expense');
  const operatingRows = active.filter(r => r.type !== 'transfer' && !isCapitalCategory(r.categoryName));
  const coverage = ratio(operatingRows.filter(r => r.hasVoucher).length, operatingRows.length);
  const insights: AnalyticsInsight[] = [];
  if (largest) insights.push({ key: 'largest', title: '最大单笔支出', detail: `${largest.date} · ${largest.categoryName}`, value: `¥${largest.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` });
  if (largestCategory) insights.push({ key: 'structure', title: '主要成本类目', detail: `${largestCategory.name}占本期经营支出 ${largestCategory.percentage.toFixed(1)}%`, value: `${largestCategory.percentage.toFixed(1)}%` });
  insights.push({ key: 'voucher', title: '经营凭证覆盖', detail: `${operatingRows.filter(r => r.hasVoucher).length} / ${operatingRows.length} 笔经营流水附有凭证`, value: coverage === null ? '暂无流水' : `${coverage.toFixed(1)}%` });
  insights.push({ key: 'records', title: '本期经营流水', detail: `共 ${operatingRows.length} 笔经营记录，${active.length - operatingRows.length} 笔资金投入`, value: `${operatingRows.length} 笔` });
  if (summary.operatingIncome === 0 && summary.capitalInjection > 0) insights.push({ key: 'capital', title: '资金口径提示', detail: '本期只有启动资金，经营收支尚未形成收入，请继续记录营业流水。' });
  return { summary, previousSummary: metricFor(previous), previousHasData: previous.length > 0, previousLedgerCount: new Set(previous.map(r => r.ledgerId)).size, ledgers, daily, categories, members, insights };
}
export const compareMetric = (current: number, previous: number): number | null => previous === 0 ? null : money((current - previous) / Math.abs(previous) * 100);
export const formatAnalyticsMoney = (value: number): string => value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

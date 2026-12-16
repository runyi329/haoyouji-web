import { describe, expect, it } from 'vitest';
import { aggregateBusinessAnalytics, beijingToday, compareMetric, getAnalyticsDateRange, isCapitalCategory, money, validDate } from '../shared/ledger-business-analytics';
const base = { id: 1, ledgerId: 105, date: '2026-12-16', type: 'income' as const, amount: 1000, categoryId: 1, categoryName: '备用金', createdBy: 7, creatorName: '记账人', hasVoucher: true, pendingExcluded: false, description: '' };
describe('自然周期统一按北京时间', () => {
  it('跨时区取北京日期', () => expect(beijingToday(new Date('2026-12-15T17:00:00Z'))).toBe('2026-12-16'));
  it('本周从周一开始', () => { const r = getAnalyticsDateRange('week', '2026-12-16'); expect(r.startDate).toBe('2026-12-14'); expect(r.endDate).toBe('2026-12-16'); });
  it('周日归本周而不是下周', () => expect(getAnalyticsDateRange('week', '2026-12-20').startDate).toBe('2026-12-14'));
  it('本月首日和上期等长', () => { const r = getAnalyticsDateRange('month', '2026-12-16'); expect(r.startDate).toBe('2026-12-01'); expect(r.previousEndDate).toBe('2026-11-30'); expect(r.previousStartDate).toBe('2026-11-15'); });
  it('自然季度和年份边界', () => { expect(getAnalyticsDateRange('quarter', '2026-12-16').startDate).toBe('2026-10-01'); expect(getAnalyticsDateRange('year', '2026-12-16').startDate).toBe('2026-01-01'); });
  it('闰年跨年自定义', () => { const r = getAnalyticsDateRange('custom', '2026-12-16', '2024-02-29', '2024-03-01'); expect(r.previousEndDate).toBe('2024-02-28'); expect(r.previousStartDate).toBe('2024-02-27'); });
  it('拒绝无效日期、逆序和超长周期', () => { expect(validDate('2026-02-30')).toBe(false); expect(() => getAnalyticsDateRange('custom', '2026-12-16', '2026-12-20', '2026-12-10')).toThrow(); expect(() => getAnalyticsDateRange('custom', '2026-12-16', '2024-01-01', '2026-12-16')).toThrow(); });
  it('滚动周期包含今天且上期等长', () => { const r = getAnalyticsDateRange('last7days', '2026-12-16'); expect(r.startDate).toBe('2026-12-10'); expect(r.endDate).toBe('2026-12-16'); expect(r.previousStartDate).toBe('2026-12-03'); expect(r.previousEndDate).toBe('2026-12-09'); expect(getAnalyticsDateRange('last30days', '2026-12-16').startDate).toBe('2026-11-17'); });
  it('上月跨年与完整自然月', () => { const r = getAnalyticsDateRange('lastMonth', '2026-01-10'); expect(r.startDate).toBe('2025-12-01'); expect(r.endDate).toBe('2025-12-31'); });
  it('上季度跨年保持自然季度', () => { const r = getAnalyticsDateRange('lastQuarter', '2026-01-10'); expect(r.startDate).toBe('2025-10-01'); expect(r.endDate).toBe('2025-12-31'); expect(r.previousStartDate).toBe('2025-07-01'); });
  it('去年及上下半年按自然年份', () => { expect(getAnalyticsDateRange('lastYear', '2026-12-16').startDate).toBe('2025-01-01'); expect(getAnalyticsDateRange('lastYear', '2026-12-16').endDate).toBe('2025-12-31'); expect(getAnalyticsDateRange('halfYear', '2026-06-16').endDate).toBe('2026-06-16'); expect(getAnalyticsDateRange('halfYear', '2026-06-16').startDate).toBe('2026-01-01'); expect(getAnalyticsDateRange('halfYear', '2026-12-16').startDate).toBe('2026-07-01'); });
});
describe('经营与现金口径', () => {
  const input = { startDate: '2026-12-16', endDate: '2026-12-16', previousStartDate: '2026-12-15', previousEndDate: '2026-12-15', ledgers: [{ id: 105, name: '测试账本' }] };
  it('启动资金单列、不产生利润率', () => { const r = aggregateBusinessAnalytics({ ...input, records: [base, { ...base, id: 2, type: 'expense', categoryName: '房租', amount: 200 }] }); expect(r.summary.operatingIncome).toBe(0); expect(r.summary.capitalInjection).toBe(1000); expect(r.summary.operatingBalance).toBe(-200); expect(r.summary.cashBalance).toBe(800); expect(r.summary.operatingMargin).toBeNull(); });
  it('真实营业收入计算利润率，退款负数不丢精度', () => { const r = aggregateBusinessAnalytics({ ...input, records: [{ ...base, categoryName: '营业收入', amount: 100.1 }, { ...base, id: 2, type: 'expense', categoryName: '退款', amount: -0.1 }] }); expect(r.summary.operatingExpense).toBe(-0.1); expect(r.summary.operatingMargin).toBe(100.1); });
  it('待结不计统计、删除不在输入、转账不影响现金', () => { const r = aggregateBusinessAnalytics({ ...input, records: [base, { ...base, id: 2, pendingExcluded: true }, { ...base, id: 3, type: 'transfer', categoryName: '转账', amount: 500 }] }); expect(r.summary.capitalInjection).toBe(1000); expect(r.summary.cashIncome).toBe(1000); expect(r.daily[0].cashIncome).toBe(1000); });
  it('仅识别四类资金收入', () => { expect(isCapitalCategory('备用金')).toBe(true); expect(isCapitalCategory('股东投入')).toBe(true); expect(isCapitalCategory('营业收入')).toBe(false); expect(isCapitalCategory('借款')).toBe(false); });
  it('资金分类可带用途后缀，不误判普通收入', () => { expect(isCapitalCategory(' 股东投入（二期）')).toBe(true); expect(isCapitalCategory('备用金补充')).toBe(true); expect(isCapitalCategory('投资款收入')).toBe(true); expect(isCapitalCategory('备用金支出')).toBe(false); expect(isCapitalCategory('营业备用金')).toBe(false); });
  it('上期没有数据不伪造变化百分比', () => { expect(compareMetric(100, 0)).toBeNull(); expect(compareMetric(100, 50)).toBe(100); expect(compareMetric(0, 50)).toBe(-100); expect(money(0.1 + 0.2)).toBe(0.3); });
});

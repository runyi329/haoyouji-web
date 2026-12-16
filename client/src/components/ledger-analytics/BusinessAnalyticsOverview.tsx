import { useMemo, useState } from 'react';
import { AlertCircle, ChartNoAxesColumn, ReceiptText } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { beijingToday, daysInclusive, emptyMetric, getAnalyticsDateRange, BUSINESS_PERIOD_OPTIONS, type BusinessPeriod } from '@shared/ledger-business-analytics';
import { normalizeAnalyticsModules, type LedgerAnalyticsModules } from '@shared/ledger-analytics-modules';
import { AnalyticsPeriodBar, type AnalyticsPeriodValue } from './AnalyticsPeriodBar';
import { AnalyticsLoading, AnalyticsPanel, AnalyticsScopeNote, AnalyticsEmpty } from './AnalyticsPrimitives';
import { AnalyticsKpis, AnalyticsCashFlow } from './AnalyticsKpis';
import { AnalyticsTrend } from './AnalyticsTrend';
import { AnalyticsCategories, AnalyticsMembers } from './AnalyticsStructure';
type Props = { ledgerId: number; ledgerName?: string; modules: LedgerAnalyticsModules };
export function BusinessAnalyticsOverview({ ledgerId, modules: configuredModules }: Props) {
  const modules = normalizeAnalyticsModules(configuredModules);
  const today = beijingToday();
  const [value, setValue] = useState<AnalyticsPeriodValue>(() => {
    let period: BusinessPeriod = 'month';
    try { const stored = localStorage.getItem(`ledgerAnalyticsPeriod_${ledgerId}`); if (stored && BUSINESS_PERIOD_OPTIONS.some(option => option.value === stored)) period = stored as BusinessPeriod; } catch { /* storage may be unavailable */ }
    return { period, customStart: `${today.slice(0, 7)}-01`, customEnd: today };
  });
  const rangeState = useMemo(() => { try { return { range: getAnalyticsDateRange(value.period, today, value.customStart, value.customEnd), invalid: false }; } catch { return { range: getAnalyticsDateRange('month', today), invalid: true }; } }, [value, today]);
  const { range, invalid } = rangeState;
  const query = trpc.ledger.getBusinessAnalytics.useQuery({ ledgerId, startDate: range.startDate, endDate: range.endDate, previousStartDate: range.previousStartDate, previousEndDate: range.previousEndDate }, { enabled: ledgerId > 0, staleTime: 15000, retry: 1 });
  const data = query.data;
  const days = daysInclusive(range.startDate, range.endDate);
  const books = useMemo(() => data?.ledgers || [], [data]);
  const summary = data?.summary || emptyMetric();
  const changePeriod = (next: AnalyticsPeriodValue) => { setValue(next); try { localStorage.setItem(`ledgerAnalyticsPeriod_${ledgerId}`, next.period); } catch { /* storage may be unavailable */ } };
  return (
    <div className="ledger-analytics-dashboard space-y-3 px-4 pb-8 pt-3" aria-label="经营数据分析">
      {query.isLoading ? <AnalyticsLoading /> : query.error ? <QueryError message={query.error.message} retry={() => void query.refetch()} /> : !data ? <AnalyticsEmpty title="暂无可分析的数据" /> : !books.length ? <AnalyticsEmpty title="暂无账本分析数据" detail="未找到有查看权限的账本。" /> : (
        <>
          <AnalyticsKpis summary={summary} previous={data.previousSummary} previousHasData={data.previousHasData} periodPicker={<AnalyticsPeriodBar value={value} onChange={changePeriod} today={today} label={range.label} startDate={range.startDate} endDate={range.endDate} invalid={invalid} />} />
          {modules.trend && <AnalyticsTrend rows={data.daily} days={days} />}
          {modules.structure && <AnalyticsCategories rows={data.categories} summary={summary} />}
          {modules.insights && <AnalyticsPanel title="一眼看懂本期账目" subtitle="根据实际账目自动总结" action={<ChartNoAxesColumn className="h-4 w-4 text-brand-gold" />}>
            {data.insights.length ? <div className="divide-y divide-border-gray/60">{data.insights.map(insight => <div key={insight.key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><span className="analytics-soft-block flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-gray">{insight.key === 'largest' ? <ReceiptText className="h-4 w-4" /> : <ChartNoAxesColumn className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="text-sm font-medium text-foreground">{insight.key === 'largest' ? '最大的一笔支出' : insight.key === 'structure' ? '花得最多的一类' : insight.key === 'voucher' ? '有凭证的账目' : insight.key === 'records' ? '本期记录' : '记账提示'}</p><p className="mt-1 break-words text-xs leading-5 text-text-gray">{insight.detail}</p></div>{insight.value && <span className="max-w-24 shrink-0 pt-1 text-right text-xs font-medium text-brand-red">{insight.value}</span>}</div>)}</div> : <AnalyticsEmpty />}
          </AnalyticsPanel>}
          {modules.members && <AnalyticsMembers rows={data.members} />}
          {modules.cashFlow && <AnalyticsCashFlow summary={summary} />}
        </>
      )}
      <AnalyticsScopeNote ownOnly={Boolean(data?.scope.ownViewLedgerCount)} capitalCount={books.reduce((sum, book) => sum + book.capitalRecordCount, 0)} pendingCount={data?.scope.pendingExcludedCount || 0} ledgers={books} />
    </div>
  );
}
function QueryError({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="rounded-2xl border border-border-gray bg-bg-white p-6 text-center"><AlertCircle className="mx-auto h-7 w-7 text-destructive" /><p className="mt-3 text-sm font-medium text-foreground">数据分析暂时不可用</p><p className="mt-2 break-words text-xs leading-5 text-text-gray">{message}</p><button onClick={retry} className="mt-4 rounded-xl bg-brand-red px-4 py-2 text-sm text-white">重新加载</button></div>;
}

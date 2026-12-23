import { useMemo, useState } from 'react';
import { AlertCircle, ChartNoAxesColumn, ReceiptText } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { beijingToday, daysInclusive, emptyMetric, getAnalyticsDateRange, BUSINESS_PERIOD_OPTIONS, type BusinessPeriod } from '@shared/ledger-business-analytics';
import { normalizeAnalyticsModules, type LedgerAnalyticsModules } from '@shared/ledger-analytics-modules';
import { AnalyticsPeriodBar, type AnalyticsPeriodValue } from './AnalyticsPeriodBar';
import { AnalyticsLoading, AnalyticsPanel, AnalyticsScopeNote, AnalyticsEmpty } from './AnalyticsPrimitives';
import { AnalyticsKpis } from './AnalyticsKpis';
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
          {modules.structure && <AnalyticsCategories rows={data.categories} summary={summary} />}
        </>
      )}
    </div>
  );
}
function QueryError({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="rounded-2xl border border-border-gray bg-bg-white p-6 text-center"><AlertCircle className="mx-auto h-7 w-7 text-destructive" /><p className="mt-3 text-sm font-medium text-foreground">数据分析暂时不可用</p><p className="mt-2 break-words text-xs leading-5 text-text-gray">{message}</p><button onClick={retry} className="mt-4 rounded-xl bg-brand-red px-4 py-2 text-sm text-white">重新加载</button></div>;
}

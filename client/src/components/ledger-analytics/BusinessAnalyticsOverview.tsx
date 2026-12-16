import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, ChartNoAxesColumn, Globe2, Layers, ReceiptText, RefreshCw, Sparkles } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { beijingToday, daysInclusive, emptyMetric, getAnalyticsDateRange, type BusinessPeriod } from '@shared/ledger-business-analytics';
import { normalizeAnalyticsModules, type LedgerAnalyticsModules } from '@shared/ledger-analytics-modules';
import { AnalyticsPeriodBar, type AnalyticsPeriodValue } from './AnalyticsPeriodBar';
import { AnalyticsLoading, AnalyticsPanel, AnalyticsScopeNote, AnalyticsEmpty } from './AnalyticsPrimitives';
import { AnalyticsKpis, AnalyticsCashFlow, AnalyticsLedgerStrip } from './AnalyticsKpis';
import { AnalyticsTrend } from './AnalyticsTrend';
import { AnalyticsCategories, AnalyticsMembers } from './AnalyticsStructure';
import { AnalyticsComparisonView, AnalyticsScopeDialog } from './AnalyticsComparisonView';
import { AnalyticsConfigButton } from './AnalyticsConfigDialog';
type Props = { ledgerId: number; ledgerName?: string; modules: LedgerAnalyticsModules; canManage: boolean; onConfigure: () => void };
export function BusinessAnalyticsOverview({ ledgerId, modules: configuredModules, canManage, onConfigure }: Props) {
  const modules = normalizeAnalyticsModules(configuredModules);
  const today = beijingToday();
  const [value, setValue] = useState<AnalyticsPeriodValue>(() => {
    let period: BusinessPeriod = 'month';
    try { const stored = localStorage.getItem(`ledgerAnalyticsPeriod_${ledgerId}`); if (stored && ['today', 'week', 'month', 'quarter', 'year', 'custom'].includes(stored)) period = stored as BusinessPeriod; } catch { /* storage may be unavailable */ }
    return { period, customStart: `${today.slice(0, 7)}-01`, customEnd: today };
  });
  const [mode, setMode] = useState<'book' | 'global'>('book');
  const [selectedIds, setSelectedIds] = useState<number[]>([ledgerId]);
  const [scopeOpen, setScopeOpen] = useState(false);
  const rangeState = useMemo(() => { try { return { range: getAnalyticsDateRange(value.period, today, value.customStart, value.customEnd), invalid: false }; } catch { return { range: getAnalyticsDateRange('month', today), invalid: true }; } }, [value, today]);
  const { range, invalid } = rangeState;
  const globalEnabled = modules.globalComparison;
  const activeMode = globalEnabled ? mode : 'book';
  useEffect(() => { if (!globalEnabled) setMode('book'); }, [globalEnabled]);
  const utils = trpc.useUtils();
  const listQuery = trpc.ledger.list.useQuery({ isArchived: false }, { enabled: activeMode === 'global' && scopeOpen, staleTime: 60000 });
  const available = useMemo(() => (listQuery.data || []).filter((book: { type: string }) => book.type === 'business').map((book: { id: number; name: string; recordCount: number }) => ({ id: book.id, name: book.name, recordCount: book.recordCount || 0 })), [listQuery.data]);
  const queryInput = { startDate: range.startDate, endDate: range.endDate, previousStartDate: range.previousStartDate, previousEndDate: range.previousEndDate };
  const bookQuery = trpc.ledger.getBusinessAnalytics.useQuery({ ...queryInput, ledgerIds: [ledgerId] }, { enabled: ledgerId > 0 && activeMode === 'book', staleTime: 15000, retry: 1 });
  const globalQuery = trpc.ledger.getBusinessAnalytics.useQuery({ ...queryInput, ledgerIds: selectedIds }, { enabled: activeMode === 'global' && selectedIds.length > 0, staleTime: 15000, retry: 1 });
  const query = activeMode === 'book' ? bookQuery : globalQuery;
  const data = query.data;
  const days = daysInclusive(range.startDate, range.endDate);
  const selectedBooks = useMemo(() => data?.ledgers || [], [data]);
  const summary = data?.summary || emptyMetric();
  const changePeriod = (next: AnalyticsPeriodValue) => { setValue(next); try { localStorage.setItem(`ledgerAnalyticsPeriod_${ledgerId}`, next.period); } catch { /* storage may be unavailable */ } };
  const globalReady = activeMode === 'book' || selectedIds.length > 0;
  return (
    <div className="space-y-4 p-4 pb-8" aria-label="经营数据分析">
      {globalEnabled && <div className="flex rounded-xl border border-border-gray bg-bg-white p-1 text-xs" role="group" aria-label="分析范围">
        <button onClick={() => setMode('book')} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 transition-colors ${activeMode === 'book' ? 'bg-brand-red-light font-medium text-brand-red' : 'text-text-gray'}`}><BookOpen className="h-4 w-4" />账本分析</button>
        <button onClick={() => setMode('global')} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 transition-colors ${activeMode === 'global' ? 'bg-brand-red-light font-medium text-brand-red' : 'text-text-gray'}`}><Globe2 className="h-4 w-4" />全局对比</button>
      </div>}
      <AnalyticsPeriodBar value={value} onChange={changePeriod} today={today} label={range.label} invalid={invalid} />
      <div className="flex items-center justify-between gap-2 text-xs text-text-gray"><span className="shrink-0">{activeMode === 'book' ? '数据总览 · 真实账本数据' : '多账本经营总览 · 当前账户范围'}</span><div className="flex shrink-0 items-center"><button disabled={query.isFetching} onClick={() => { void query.refetch(); }} aria-label="刷新经营分析" className="flex items-center gap-1 rounded-lg p-2 text-text-gray disabled:opacity-40"><RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} /><span className="text-[11px]">刷新</span></button>{canManage && <AnalyticsConfigButton onOpen={onConfigure} />}</div></div>
      {activeMode === 'global' && globalReady && <AnalyticsComparisonView books={selectedBooks} summary={summary} onOpenScope={() => setScopeOpen(true)} />}
      {activeMode === 'global' && !globalReady ? <div className="space-y-3">{listQuery.error ? <QueryError message={listQuery.error.message} retry={() => void listQuery.refetch()} /> : <AnalyticsLoading />}</div> : !globalReady ? null : query.isLoading ? <AnalyticsLoading /> : query.error ? <QueryError message={query.error.message} retry={() => void query.refetch()} /> : !data ? <AnalyticsEmpty title="暂无可分析的数据" /> : !selectedBooks.length ? <AnalyticsEmpty title={activeMode === 'global' ? '请选择对比账本' : '暂无账本分析数据'} detail={activeMode === 'global' ? '点击选择账本，查看当前账户可访问的普通生意账本。' : '未找到有查看权限的账本。'} /> : (
        <>
          {activeMode === 'book' && <AnalyticsLedgerStrip books={selectedBooks} />}
          <AnalyticsKpis summary={summary} previous={data.previousSummary} previousHasData={data.previousHasData} label={range.label} bookCount={activeMode === 'global' ? selectedBooks.length : undefined} />
          {activeMode === 'global' && data.scope.isPartialView && <div className="flex items-start gap-2 rounded-xl border border-status-warning/20 bg-status-warning/5 px-3 py-2.5 text-xs leading-5 text-text-gray"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />部分账本仅查看自己的账目，比较结果已遵循该权限，不代表各账本全量。</div>}
          {modules.cashFlow && <AnalyticsCashFlow summary={summary} />}
          {modules.trend && <AnalyticsTrend rows={data.daily} days={days} />}
          {modules.structure && <AnalyticsCategories rows={data.categories} summary={summary} global={activeMode === 'global'} />}
          {modules.insights && <>
          <AnalyticsPanel title="经营观察" subtitle="来自本期实际账目，不生成虚构经营指标" action={<Sparkles className="h-4 w-4 text-brand-gold" />}>
            {data.insights.length ? <div className="divide-y divide-border-gray/60">{data.insights.map(insight => <div key={insight.key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-text-gray">{insight.key === 'largest' ? <ReceiptText className="h-4 w-4" /> : <ChartNoAxesColumn className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="text-sm font-medium text-foreground">{insight.title}</p><p className="mt-1 break-words text-xs leading-5 text-text-gray">{insight.detail}</p></div>{insight.value && <span className="max-w-24 shrink-0 pt-1 text-right text-xs font-medium text-brand-red">{insight.value}</span>}</div>)}</div> : <AnalyticsEmpty />}
          </AnalyticsPanel>
          </>}
          {modules.members && <AnalyticsMembers rows={data.members} />}
          {activeMode === 'global' && <div className="flex items-start gap-2 px-1 text-xs leading-5 text-text-gray"><Layers className="mt-0.5 h-3.5 w-3.5 shrink-0" />已汇总 {selectedBooks.length} 本账本、{data.scope.totalRecordCount} 笔账目；可更换周期与对比范围继续查看。</div>}
        </>
      )}
      <AnalyticsScopeNote isGlobal={activeMode === 'global'} ownOnly={Boolean(data?.scope.ownViewLedgerCount)} capitalCount={selectedBooks.reduce((sum, book) => sum + book.capitalRecordCount, 0)} pendingCount={data?.scope.pendingExcludedCount || 0} />
      <AnalyticsScopeDialog available={available} loading={listQuery.isLoading} selected={selectedIds} open={scopeOpen} onClose={() => setScopeOpen(false)} onApply={ids => setSelectedIds(ids)} />
    </div>
  );
}
function QueryError({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="rounded-2xl border border-border-gray bg-bg-white p-6 text-center"><AlertCircle className="mx-auto h-7 w-7 text-destructive" /><p className="mt-3 text-sm font-medium text-foreground">数据分析暂时不可用</p><p className="mt-2 break-words text-xs leading-5 text-text-gray">{message}</p><button onClick={retry} className="mt-4 rounded-xl bg-brand-red px-4 py-2 text-sm text-white">重新加载</button></div>;
}

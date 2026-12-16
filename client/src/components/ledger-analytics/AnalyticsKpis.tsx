import { ArrowDownLeft, ArrowUpRight, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { formatAnalyticsMoney, type AnalyticsMetric, type AnalyticsLedgerSummary } from '@shared/ledger-business-analytics';
import { formatMoney, AnalyticsComparison, AnalyticsPanel } from './AnalyticsPrimitives';
export function AnalyticsKpis({ summary, previous, previousHasData, label, bookCount }: { summary: AnalyticsMetric; previous: AnalyticsMetric; previousHasData: boolean; label: string; bookCount?: number }) {
  const hasRevenue = summary.operatingIncome > 0;
  const profitChangeAvailable = hasRevenue && previous.operatingIncome > 0 && previousHasData;
  return (
    <>
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-red to-brand-red-dark text-white shadow-sm">
        <div className="p-5">
          <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-xs text-white/80"><Wallet className="h-4 w-4" />{bookCount ? `${bookCount} 本账本经营结余` : '本期经营结余'}</span><span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] text-white/90">{label}</span></div>
          <div className="mt-3 flex items-baseline gap-1"><span className={`font-display font-semibold tracking-tight ${Math.abs(summary.operatingBalance) >= 1000000 ? 'text-[24px]' : 'text-[30px]'}`}>{formatMoney(summary.operatingBalance)}</span></div>
          <div className="mt-2 text-xs text-white/75">{hasRevenue ? `经营利润率 ${summary.operatingMargin?.toFixed(1) ?? '—'}% · 利润 = 经营收入 − 经营支出` : '本期尚无营业收入，启动资金不计入经营收入'}</div>
        </div>
        <div className="grid grid-cols-2 border-t border-white/15 bg-black/5">
          <div className="border-r border-white/15 px-5 py-3"><p className="flex items-center gap-1.5 text-xs text-white/75"><ArrowUpRight className="h-3.5 w-3.5" />经营收入</p><p className="mt-1.5 text-lg font-semibold tabular-nums">{formatMoney(summary.operatingIncome)}</p></div>
          <div className="px-5 py-3"><p className="flex items-center gap-1.5 text-xs text-white/75"><ArrowDownLeft className="h-3.5 w-3.5" />经营支出</p><p className="mt-1.5 text-lg font-semibold tabular-nums">{formatMoney(summary.operatingExpense)}</p></div>
        </div>
      </section>
      <div className="grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-xl border border-border-gray bg-bg-white p-3"><p className="text-[11px] text-text-gray">利润率</p><p className="mt-2 whitespace-nowrap text-[11px] font-semibold text-foreground">{hasRevenue && summary.operatingMargin !== null ? `${summary.operatingMargin.toFixed(1)}%` : '—'}</p><p className="mt-1 text-[10px] text-text-gray">{hasRevenue ? '经营收入口径' : '暂无收入基线'}</p></div>
        <div className="min-w-0 rounded-xl border border-border-gray bg-bg-white p-3"><p className="text-[11px] text-text-gray">经营现金结余</p><p className="mt-2 whitespace-nowrap text-[11px] font-semibold tabular-nums text-foreground">{formatAnalyticsMoney(summary.cashBalance)}<span className="ml-0.5 text-[10px] text-text-gray">元</span></p><p className="mt-1 text-[10px] text-text-gray">含本期资金投入</p></div>
        <div className="min-w-0 rounded-xl border border-border-gray bg-bg-white p-3"><p className="text-[11px] text-text-gray">资金投入</p><p className="mt-2 whitespace-nowrap text-[11px] font-semibold tabular-nums text-foreground">{formatAnalyticsMoney(summary.capitalInjection)}<span className="ml-0.5 text-[10px] text-text-gray">元</span></p><p className="mt-1 text-[10px] text-text-gray">不计营业收入</p></div>
      </div>
      <div className="rounded-2xl border border-border-gray bg-bg-white px-4 py-3 text-xs">
        <p className="mb-2 font-medium text-foreground">较上期 · 同长度周期</p>
        <div className="grid grid-cols-3 gap-2">
          <div><p className="mb-1.5 text-[11px] text-text-gray">经营收入</p>{previousHasData ? <AnalyticsComparison current={summary.operatingIncome} previous={previous.operatingIncome} /> : <span className="text-[11px] text-text-gray">暂无上期数据</span>}</div>
          <div><p className="mb-1.5 text-[11px] text-text-gray">经营支出</p>{previousHasData ? <AnalyticsComparison current={summary.operatingExpense} previous={previous.operatingExpense} lowerIsBetter /> : <span className="text-[11px] text-text-gray">暂无上期数据</span>}</div>
          <div><p className="mb-1.5 text-[11px] text-text-gray">经营结余</p>{profitChangeAvailable ? <AnalyticsComparison current={summary.operatingBalance} previous={previous.operatingBalance} /> : <span className="text-[11px] text-text-gray">缺少收入基线</span>}</div>
        </div>
      </div>
    </>
  );
}
export function AnalyticsCashFlow({ summary }: { summary: AnalyticsMetric }) {
  return (
    <AnalyticsPanel title="资金流水" subtitle="启动资金与实际收支分开查看" action={<Landmark className="h-4 w-4 text-text-gray" />}>
      <div className="grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-xl bg-muted/60 p-2.5"><p className="text-[11px] text-text-gray">现金流入</p><p className="mt-2 whitespace-nowrap text-[12px] font-semibold tabular-nums">{formatMoney(summary.cashIncome)}</p></div>
        <div className="min-w-0 rounded-xl bg-muted/60 p-2.5"><p className="text-[11px] text-text-gray">现金流出</p><p className="mt-2 whitespace-nowrap text-[12px] font-semibold tabular-nums">{formatMoney(summary.cashExpense)}</p></div>
        <div className="min-w-0 rounded-xl bg-brand-red-light p-2.5"><p className="text-[11px] text-text-gray">现金结余</p><p className="mt-2 whitespace-nowrap text-[12px] font-semibold tabular-nums text-brand-red">{formatMoney(summary.cashBalance)}</p></div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-text-gray"><TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />其中资金投入 {formatMoney(summary.capitalInjection)}，经营收入 {formatMoney(summary.operatingIncome)}。此结余只反映本账本已记账流水，不等于银行实时余额。</p>
    </AnalyticsPanel>
  );
}
export function AnalyticsLedgerStrip({ books }: { books: AnalyticsLedgerSummary[] }) {
  if (!books.length) return null;
  return <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{books.map(book => <div key={book.id} className="flex shrink-0 items-center gap-2 rounded-full border border-border-gray bg-bg-white px-3 py-1.5 text-xs"><span className={`h-1.5 w-1.5 rounded-full ${book.recordCount ? 'bg-brand-red' : 'bg-border-gray'}`} /><span className="max-w-32 truncate text-foreground">{book.name}</span><span className="text-text-gray">{book.recordCount}笔</span></div>)}</div>;
}

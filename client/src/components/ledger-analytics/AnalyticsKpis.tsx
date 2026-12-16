import type { ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { formatAnalyticsMoney, type AnalyticsMetric } from '@shared/ledger-business-analytics';
import { formatMoney, AnalyticsComparison, AnalyticsPanel } from './AnalyticsPrimitives';
export function AnalyticsKpis({ summary, previous, previousHasData, periodPicker }: { summary: AnalyticsMetric; previous: AnalyticsMetric; previousHasData: boolean; periodPicker: ReactNode }) {
  const hasRevenue = summary.operatingIncome > 0;
  const profitChangeAvailable = hasRevenue && previous.operatingIncome > 0 && previousHasData;
  const loss = summary.operatingBalance < 0;
  return (
    <>
      <section className="analytics-balance-card overflow-hidden rounded-2xl bg-gradient-to-br from-brand-red to-brand-red-dark text-white">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2"><span className="flex shrink-0 items-center gap-1.5 text-xs text-white/85"><Wallet className="h-4 w-4" />{loss ? '本期经营亏损' : '本期经营盈亏'}</span>{periodPicker}</div>
          <div className="mt-3 flex items-baseline gap-1"><span className={`font-display font-semibold tracking-tight tabular-nums ${Math.abs(summary.operatingBalance) >= 1000000 ? 'text-[24px]' : 'text-[30px]'}`}>{formatMoney(summary.operatingBalance)}</span></div>
          <p className="mt-2 text-xs leading-5 text-white/80">收入减去支出{hasRevenue ? `，本期利润率 ${summary.operatingMargin?.toFixed(1) ?? '—'}%` : '，老板投入不计入收入'}</p>
        </div>
        <div className="grid grid-cols-2 border-t border-white/15 bg-white/5">
          <div className="border-r border-white/15 px-4 py-3"><p className="flex items-center gap-1.5 text-xs text-white/80"><ArrowUpRight className="h-3.5 w-3.5" />收入</p><p className="mt-1.5 text-lg font-semibold tabular-nums">{formatMoney(summary.operatingIncome)}</p></div>
          <div className="px-4 py-3"><p className="flex items-center gap-1.5 text-xs text-white/80"><ArrowDownLeft className="h-3.5 w-3.5" />支出</p><p className="mt-1.5 text-lg font-semibold tabular-nums">{formatMoney(summary.operatingExpense)}</p></div>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="analytics-kpi-card min-w-0 rounded-xl p-3.5"><p className="text-xs text-text-gray">老板投入</p><p className="mt-2 text-sm font-semibold tabular-nums text-[var(--analytics-expense)]">{formatMoney(summary.capitalInjection)}</p><p className="mt-1 text-[11px] leading-5 text-text-gray">单独列示，不算收入</p></div>
        <div className="analytics-kpi-card min-w-0 rounded-xl p-3.5"><p className="text-xs text-text-gray">利润率</p><p className="mt-2 text-sm font-semibold text-brand-red">{hasRevenue && summary.operatingMargin !== null ? `${summary.operatingMargin.toFixed(1)}%` : '暂无收入'}</p><p className="mt-1 text-[11px] leading-5 text-text-gray">{hasRevenue ? '经营盈亏 ÷ 收入' : '有收入后再计算'}</p></div>
      </div>
      <div className="analytics-comparison-panel rounded-2xl px-4 py-3">
        <p className="mb-3 text-xs font-medium text-foreground">与上一段时间相比</p>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div><p className="mb-1.5 text-[11px] text-text-gray">收入</p>{previousHasData ? <AnalyticsComparison current={summary.operatingIncome} previous={previous.operatingIncome} /> : <span className="text-[11px] text-text-gray">暂无上期</span>}</div>
          <div><p className="mb-1.5 text-[11px] text-text-gray">支出</p>{previousHasData ? <AnalyticsComparison current={summary.operatingExpense} previous={previous.operatingExpense} lowerIsBetter /> : <span className="text-[11px] text-text-gray">暂无上期</span>}</div>
          <div><p className="mb-1.5 text-[11px] text-text-gray">盈亏</p>{profitChangeAvailable ? <AnalyticsComparison current={summary.operatingBalance} previous={previous.operatingBalance} /> : <span className="text-[11px] text-text-gray">暂无基线</span>}</div>
        </div>
      </div>
    </>
  );
}
export function AnalyticsCashFlow({ summary }: { summary: AnalyticsMetric }) {
  return (
    <AnalyticsPanel title="钱在账上还剩多少" subtitle="计入老板投入和实际收支" action={<Landmark className="h-4 w-4 text-text-gray" />}>
      <div className="grid grid-cols-3 gap-2">
        <div className="analytics-cash-card min-w-0 rounded-xl p-2.5"><p className="text-[11px] text-text-gray">流入</p><p className="mt-2 text-xs font-semibold tabular-nums text-foreground">{formatMoney(summary.cashIncome)}</p></div>
        <div className="analytics-cash-card min-w-0 rounded-xl p-2.5"><p className="text-[11px] text-text-gray">流出</p><p className="mt-2 text-xs font-semibold tabular-nums text-foreground">{formatMoney(summary.cashExpense)}</p></div>
        <div className="analytics-cash-balance-card min-w-0 rounded-xl p-2.5"><p className="text-[11px] text-text-gray">账上结余</p><p className="mt-2 text-xs font-semibold tabular-nums text-foreground">{formatMoney(summary.cashBalance)}</p></div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-text-gray"><TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />这是账本已记录的余额，不等于银行卡实时余额。</p>
    </AnalyticsPanel>
  );
}

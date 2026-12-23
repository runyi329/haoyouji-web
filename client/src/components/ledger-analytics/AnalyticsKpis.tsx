import type { ReactNode } from 'react';
import { Landmark, TrendingUp } from 'lucide-react';
import { formatAnalyticsMoney, type AnalyticsMetric } from '@shared/ledger-business-analytics';
import { formatMoney, AnalyticsPanel } from './AnalyticsPrimitives';
export function AnalyticsKpis(_props: { summary: AnalyticsMetric; previous: AnalyticsMetric; previousHasData: boolean; periodPicker: ReactNode }) {
  return (
    <>
    </>
  );
}
export function AnalyticsCashFlow({ summary }: { summary: AnalyticsMetric }) {
  return (
    <AnalyticsPanel title="钱在账上还剩多少" subtitle="按实际收支统计" action={<Landmark className="h-4 w-4 text-text-gray" />}>
      <div className="grid grid-cols-3 gap-2">
        <div className="analytics-cash-card min-w-0 rounded-xl p-2.5"><p className="text-[11px] text-text-gray">流入</p><p className="mt-2 text-xs font-semibold tabular-nums text-foreground">{formatMoney(summary.cashIncome)}</p></div>
        <div className="analytics-cash-card min-w-0 rounded-xl p-2.5"><p className="text-[11px] text-text-gray">流出</p><p className="mt-2 text-xs font-semibold tabular-nums text-foreground">{formatMoney(summary.cashExpense)}</p></div>
        <div className="analytics-cash-balance-card min-w-0 rounded-xl p-2.5"><p className="text-[11px] text-text-gray">账上结余</p><p className="mt-2 text-xs font-semibold tabular-nums text-foreground">{formatMoney(summary.cashBalance)}</p></div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-text-gray"><TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />这是账本已记录的余额，不等于银行卡实时余额。</p>
    </AnalyticsPanel>
  );
}

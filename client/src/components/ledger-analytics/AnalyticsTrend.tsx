import { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AnalyticsDaily } from '@shared/ledger-business-analytics';
import { AnalyticsPanel, AnalyticsEmpty, compactMoney, formatMoney } from './AnalyticsPrimitives';
type TrendPoint = { date: string; operatingIncome: number; operatingExpense: number; cashIncome: number; cashExpense: number; cashBalance: number };
export function buildTrendPoints(rows: AnalyticsDaily[], days: number): TrendPoint[] {
  const groups = new Map<string, TrendPoint>();
  for (const row of rows) {
    let key = row.date;
    if (days > 120) key = row.date.slice(0, 7);
    else if (days > 31) { const d = new Date(`${row.date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); key = d.toISOString().slice(0, 10); }
    const point = groups.get(key) || { date: key, operatingIncome: 0, operatingExpense: 0, cashIncome: 0, cashExpense: 0, cashBalance: 0 };
    point.operatingIncome += row.operatingIncome; point.operatingExpense += row.operatingExpense; point.cashIncome += row.cashIncome; point.cashExpense += row.cashExpense; groups.set(key, point);
  }
  let cashBalance = 0;
  return Array.from(groups.values()).map(point => { cashBalance += point.cashIncome - point.cashExpense; return { ...point, operatingIncome: Math.round(point.operatingIncome * 100) / 100, operatingExpense: Math.round(point.operatingExpense * 100) / 100, cashBalance: Math.round(cashBalance * 100) / 100 }; });
}
function TrendTooltip({ active, payload, label }: { active?: boolean; payload?: { dataKey: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-border-gray bg-white-pure p-3 text-xs shadow-md"><p className="mb-2 font-medium">{label}</p>{payload.map(item => <p key={item.dataKey} className="flex items-center gap-2 py-0.5"><span className="h-2 w-2 rounded-full" style={{ background: item.color }} /><span className="text-text-gray">{item.dataKey === 'operatingIncome' ? '收入' : '支出'}</span><span className="ml-auto pl-4 font-medium tabular-nums">{formatMoney(Number(item.value))}</span></p>)}</div>;
}
function periodLabel(date: string, days: number): string {
  if (days > 120) return `${Number(date.slice(5, 7))}月`;
  if (days > 31) return `${date.slice(5, 7)}/${date.slice(8, 10)}周`;
  return `${date.slice(5, 7)}/${date.slice(8, 10)}`;
}
export function AnalyticsTrend({ rows, days }: { rows: AnalyticsDaily[]; days: number }) {
  const points = useMemo(() => buildTrendPoints(rows, days), [rows, days]);
  const hasOperating = rows.some(row => row.operatingIncome > 0 || row.operatingExpense > 0);
  const interval = days > 120 ? 1 : days > 31 ? 3 : days > 7 ? 1 : 0;
  return (
    <AnalyticsPanel title="每天赚了多少，花了多少" subtitle={days > 120 ? '按月汇总实际收支' : days > 31 ? '按周汇总实际收支' : '按天汇总实际收支'} action={<BarChart3 className="h-4 w-4 text-brand-gold" />}>
      {!hasOperating ? <AnalyticsEmpty title="本期暂无收支" detail="记录收入和支出后，这里会显示每天的变化。" /> : <>
        <div className="mb-3 flex items-center gap-4 text-xs text-text-gray"><span className="flex items-center gap-1.5"><span className="analytics-legend-dot bg-brand-red" />收入</span><span className="flex items-center gap-1.5"><span className="analytics-legend-dot bg-[var(--analytics-expense)]" />支出</span><span className="ml-auto text-[11px]">点击柱子查看金额</span></div>
        <div className="analytics-chart-frame h-56 w-full rounded-xl pt-2" aria-label="本期每日收入与支出柱状图">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={points} margin={{ top: 8, right: 10, left: -18, bottom: 0 }} barCategoryGap="25%"><CartesianGrid stroke="var(--analytics-chart-grid)" vertical={false} strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={value => periodLabel(value, days)} tick={{ fill: 'var(--text-gray)', fontSize: 10 }} axisLine={false} tickLine={false} interval={interval} /><YAxis tickFormatter={value => compactMoney(Number(value))} tick={{ fill: 'var(--text-gray)', fontSize: 10 }} axisLine={false} tickLine={false} width={48} /><Tooltip content={<TrendTooltip />} cursor={{ fill: 'var(--brand-red-light)', opacity: 0.5 }} /><Bar dataKey="operatingIncome" fill="var(--analytics-income)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} /><Bar dataKey="operatingExpense" fill="var(--analytics-expense)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </div>
        <p className="mt-2 text-[11px] text-text-gray">老板投入不计入收入，只计入账上余额。</p>
      </>}
    </AnalyticsPanel>
  );
}

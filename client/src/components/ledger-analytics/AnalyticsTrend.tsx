import { useMemo, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
function TrendTooltip({ active, payload, label, cash }: { active?: boolean; payload?: { dataKey: string; value: number; color: string }[]; label?: string; cash: boolean }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-border-gray bg-bg-white p-3 text-xs shadow-md"><p className="mb-2 font-medium">{label}</p>{payload.map(item => <p key={item.dataKey} className="flex items-center gap-2 py-0.5"><span className="h-2 w-2 rounded-full" style={{ background: item.color }} /><span className="text-text-gray">{cash ? item.dataKey === 'cashIncome' ? '现金流入' : '现金流出' : item.dataKey === 'operatingIncome' ? '经营收入' : '经营支出'}</span><span className="ml-auto pl-4 font-medium tabular-nums">{formatMoney(Number(item.value))}</span></p>)}</div>;
}
export function AnalyticsTrend({ rows, days }: { rows: AnalyticsDaily[]; days: number }) {
  const [cash, setCash] = useState(false);
  const points = useMemo(() => buildTrendPoints(rows, days), [rows, days]);
  const hasOperating = rows.some(row => row.operatingIncome > 0 || row.operatingExpense > 0);
  const hasCash = rows.some(row => row.cashIncome > 0 || row.cashExpense > 0);
  const interval = days > 120 ? 1 : days > 31 ? 3 : days > 7 ? 1 : 0;
  return (
    <AnalyticsPanel title={cash ? '现金流水趋势' : '经营趋势'} subtitle={days > 120 ? '按自然月汇总' : days > 31 ? '按自然周汇总' : '按日汇总'} action={<div className="flex rounded-lg bg-muted p-0.5 text-xs"><button onClick={() => setCash(false)} className={`rounded-md px-2.5 py-1.5 ${!cash ? 'bg-bg-white font-medium text-brand-red shadow-sm' : 'text-text-gray'}`}>经营</button><button onClick={() => setCash(true)} className={`rounded-md px-2.5 py-1.5 ${cash ? 'bg-bg-white font-medium text-brand-red shadow-sm' : 'text-text-gray'}`}>现金</button></div>}>
      {(!cash && !hasOperating) || (cash && !hasCash) ? <AnalyticsEmpty title={cash ? '本期暂无资金流水' : '本期暂无经营流水'} detail={cash ? '本期未记入启动资金或实际收支。' : '备用金已单独列入资金流水，不计入营业收入。'} /> : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-gray">
            {cash ? <><span className="flex items-center gap-1.5"><span className="analytics-legend-dot bg-brand-red" />现金流入</span><span className="flex items-center gap-1.5"><span className="analytics-legend-dot bg-brand-gold" />现金流出</span></> : <><span className="flex items-center gap-1.5"><span className="analytics-legend-dot bg-brand-red" />经营收入</span><span className="flex items-center gap-1.5"><span className="analytics-legend-dot bg-analytics-expense" />经营支出</span></>}
            <span className="ml-auto text-[11px]">{rows.filter(row => row.cashIncome > 0 || row.cashExpense > 0).length} 天有流水</span>
          </div>
          <div className="analytics-chart-frame h-52 w-full rounded-xl pt-2" aria-label={cash ? '现金流入与流出趋势图' : '经营收入与支出趋势图'}>
            <ResponsiveContainer width="100%" height="100%">
              {cash ? <LineChart data={points} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}><CartesianGrid stroke="var(--analytics-chart-grid)" vertical={false} strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={v => days > 90 ? v.slice(5) : v.slice(5)} tick={{ fill: 'var(--text-gray)', fontSize: 10 }} axisLine={false} tickLine={false} interval={interval} /><YAxis tickFormatter={v => compactMoney(Number(v))} tick={{ fill: 'var(--text-gray)', fontSize: 10 }} axisLine={false} tickLine={false} width={48} /><Tooltip content={<TrendTooltip cash />} /><Line type="monotone" dataKey="cashIncome" stroke="var(--analytics-cash)" strokeWidth={2} dot={false} isAnimationActive={false} /><Line type="monotone" dataKey="cashExpense" stroke="var(--brand-gold)" strokeWidth={2} dot={false} isAnimationActive={false} /></LineChart> : <BarChart data={points} margin={{ top: 8, right: 10, left: -18, bottom: 0 }} barCategoryGap="25%"><CartesianGrid stroke="var(--analytics-chart-grid)" vertical={false} strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={v => days > 90 ? v.slice(5) : v.slice(5)} tick={{ fill: 'var(--text-gray)', fontSize: 10 }} axisLine={false} tickLine={false} interval={interval} /><YAxis tickFormatter={v => compactMoney(Number(v))} tick={{ fill: 'var(--text-gray)', fontSize: 10 }} axisLine={false} tickLine={false} width={48} /><Tooltip content={<TrendTooltip cash={false} />} cursor={{ fill: 'var(--brand-red-light)', opacity: 0.5 }} /><Bar dataKey="operatingIncome" fill="var(--analytics-income)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} /><Bar dataKey="operatingExpense" fill="var(--analytics-expense)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} /></BarChart>}
            </ResponsiveContainer>
          </div>
          <div className="analytics-soft-block mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-[11px] leading-5 text-text-gray">{cash ? <BarChart3 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />}{cash ? '现金口径包含资金投入；现金结余走势可在资金流水卡片核对。' : '趋势仅汇总经营收支，不把资金投入当作营业收入。'}</div>
        </>
      )}
    </AnalyticsPanel>
  );
}

import { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { ChevronDown, UserRound } from 'lucide-react';
import { ratio, type AnalyticsCategory, type AnalyticsMember } from '@shared/ledger-business-analytics';
import { AnalyticsPanel, AnalyticsEmpty, formatMoney } from './AnalyticsPrimitives';
const EXPENSE_COLORS = ['var(--analytics-expense)', 'color-mix(in srgb, var(--analytics-expense) 80%, white)', 'var(--brand-gold)', 'var(--analytics-muted)', 'var(--text-gray)', 'var(--analytics-tan)'];
const INCOME_COLORS = ['var(--analytics-income)', 'color-mix(in srgb, var(--analytics-income) 75%, white)', 'var(--brand-gold)', 'var(--analytics-muted)', 'var(--text-gray)', 'var(--analytics-tan)'];
function categoryColor(type: AnalyticsCategory['type'], index: number) {
  return (type === 'expense' ? EXPENSE_COLORS : INCOME_COLORS)[index] ?? 'var(--analytics-cash)';
}
function CategoryDonut({ title, rows, total }: { title: string; rows: AnalyticsCategory[]; total: number }) {
  const [expanded, setExpanded] = useState(false);
  const [activeName, setActiveName] = useState<string | null>(null);
  const sorted = useMemo(() => [...rows].sort((a, b) => b.amount - a.amount), [rows]);
  const visible = expanded ? sorted : sorted.slice(0, 5);
  const slices = useMemo(() => {
    const top = sorted.slice(0, 4).map((row, index) => ({ ...row, color: categoryColor(row.type, index) }));
    const rest = sorted.slice(4).reduce((sum, row) => sum + row.amount, 0);
    return rest > 0 ? [...top, { id: -1, ledgerId: 0, name: '其他', type: top[0]?.type || 'expense', amount: rest, count: sorted.slice(4).length, percentage: ratio(rest, total) || 0, color: 'var(--analytics-cash)' }] : top;
  }, [sorted, total]);
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-foreground">{title}</p>
      {!sorted.length ? <div className="rounded-xl bg-background px-3 py-4 text-center"><p className="text-xs font-medium text-foreground">{title === '花在哪里' ? '本期还没有经营支出' : '本期还没有经营收入'}</p><p className="mt-1 text-[11px] text-text-gray">记录相关账目后自动生成图表</p></div> : <>
        <div className="flex items-center gap-3">
          <div className="relative h-36 w-32 shrink-0" aria-label={`${title}，共${formatMoney(total)}`}>
            <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={slices} dataKey="amount" nameKey="name" cx="50%" cy="50%" innerRadius={43} outerRadius={60} paddingAngle={2} stroke="var(--bg-white)" strokeWidth={2} isAnimationActive={false}>{slices.map((item, index) => <Cell key={`${item.id}:${item.name}`} fill={item.color} opacity={activeName && activeName !== item.name ? 0.3 : 1} onClick={() => setActiveName(item.name === activeName ? null : item.name)} />)}</Pie></PieChart></ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[10px] text-text-gray">{activeName ? '分类占比' : '本期合计'}</span><span className="mt-1 text-sm font-semibold text-foreground">{activeName ? `${sorted.find(row => row.name === activeName)?.percentage.toFixed(1)}%` : formatMoney(total)}</span></div>
          </div>
          <div className="min-w-0 flex-1"><p className="text-xs leading-5 text-text-gray">{title === '花在哪里' ? '主要花在哪些地方' : '钱主要从哪里来'}</p><p className="mt-2 text-[11px] text-text-gray">共 {sorted.length} 个分类</p><div className="mt-3 flex items-center gap-1.5 text-[11px] text-brand-red"><UserRound className="h-3.5 w-3.5" />点击圆图查看占比</div></div>
        </div>
        <div className="divide-y divide-border-gray/60">{visible.map(row => { const index = sorted.indexOf(row); return <button key={`${row.id}:${row.name}`} type="button" onClick={() => setActiveName(row.name === activeName ? null : row.name)} className={`w-full space-y-2 py-3 text-left first:pt-2 last:pb-0 ${activeName === row.name ? 'rounded-lg bg-brand-red-light/50 px-2' : ''}`}><div className="flex items-center gap-2 text-xs"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: categoryColor(row.type, index) }} /><span className="min-w-0 flex-1 truncate font-medium text-foreground">{row.name}</span><span className="shrink-0 font-semibold tabular-nums text-foreground">{formatMoney(row.amount)}</span></div><div className="flex items-center gap-2 pl-4"><div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, row.percentage))}%`, background: categoryColor(row.type, index) }} /></div><span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-text-gray">{row.percentage.toFixed(1)}%</span></div></button>; })}</div>
        {sorted.length > 5 && <button type="button" onClick={() => setExpanded(!expanded)} className="analytics-soft-block flex w-full items-center justify-center gap-1 rounded-lg py-2.5 text-xs text-text-gray">{expanded ? '收起分类' : `查看全部 ${sorted.length} 项`}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} /></button>}
      </>}
    </div>
  );
}
export function AnalyticsCategories({ rows, summary }: { rows: AnalyticsCategory[]; summary: { operatingIncome: number; operatingExpense: number } }) {
  const grouped = useMemo(() => { const map = new Map<string, AnalyticsCategory>(); for (const row of rows) { const key = `${row.type}:${row.name}`; const item = map.get(key) || { ...row, amount: 0, count: 0, percentage: 0 }; item.amount += row.amount; item.count += row.count; item.percentage = ratio(item.amount, row.type === 'income' ? summary.operatingIncome : summary.operatingExpense) || 0; map.set(key, item); } return Array.from(map.values()); }, [rows, summary]);
  return <AnalyticsPanel title="钱花在哪里" subtitle="图形、金额、占比一起看"><div className="space-y-5"><CategoryDonut title="花在哪里" rows={grouped.filter(row => row.type === 'expense')} total={summary.operatingExpense} /><div className="border-t border-border-gray/60 pt-4"><CategoryDonut title="收入从哪里来" rows={grouped.filter(row => row.type === 'income')} total={summary.operatingIncome} /></div></div></AnalyticsPanel>;
}
export function AnalyticsMembers({ rows }: { rows: AnalyticsMember[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? rows : rows.slice(0, 3);
  const maxExpense = Math.max(1, ...rows.map(row => row.operatingExpense));
  return <AnalyticsPanel title="谁在帮忙记账" subtitle="仅统计账目创建人，不代表实际收入归属">
    {!rows.length ? <AnalyticsEmpty title="本期暂无成员记账" /> : <div className="space-y-4">{visible.map(row => <div key={row.userId} className="space-y-2"><div className="flex items-center gap-2"><UserRound className="h-4 w-4 shrink-0 text-text-gray" /><span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{row.name}</span><span className="text-[11px] text-text-gray">{row.count}笔</span></div><div className="flex items-center gap-2 pl-6"><div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--analytics-expense)]" style={{ width: `${row.operatingExpense > 0 ? Math.max(4, row.operatingExpense / maxExpense * 100) : 0}%` }} /></div><span className="shrink-0 text-xs font-medium tabular-nums text-foreground">{formatMoney(row.operatingExpense)}</span></div></div>)}</div>}
    {rows.length > 3 && <button type="button" onClick={() => setExpanded(!expanded)} className="analytics-soft-block mt-3 flex w-full items-center justify-center gap-1 rounded-lg py-2.5 text-xs text-text-gray">{expanded ? '收起成员' : `查看全部 ${rows.length} 人`}<ChevronDown className={`h-3.5 w-3.5 ${expanded ? 'rotate-180' : ''}`} /></button>}
  </AnalyticsPanel>;
}

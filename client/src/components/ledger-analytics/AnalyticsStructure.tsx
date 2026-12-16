import { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { ChevronDown, UserRound } from 'lucide-react';
import { ratio, type AnalyticsCategory, type AnalyticsMember } from '@shared/ledger-business-analytics';
import { AnalyticsPanel, AnalyticsEmpty, formatMoney } from './AnalyticsPrimitives';
const EXPENSE_COLORS = ['var(--analytics-expense)', 'var(--analytics-cash)', 'var(--brand-gold)', 'var(--brand-red-dark)', 'var(--text-gray)', 'var(--analytics-muted)'];
const INCOME_COLORS = ['var(--analytics-income)', 'var(--brand-red-dark)', 'var(--analytics-cash)', 'var(--analytics-expense)', 'var(--text-gray)', 'var(--analytics-muted)'];
function categoryColor(type: AnalyticsCategory['type'], index: number) {
  return (type === 'expense' ? EXPENSE_COLORS : INCOME_COLORS)[index] ?? 'var(--analytics-cash)';
}
function CategoryDonut({ title, rows, total }: { title: string; rows: AnalyticsCategory[]; total: number }) {
  const [expanded, setExpanded] = useState(false);
  const [activeName, setActiveName] = useState<string | null>(null);
  const sorted = useMemo(() => [...rows].sort((a, b) => b.amount - a.amount), [rows]);
  const visible = expanded ? sorted : sorted.slice(0, 5);
  const active = sorted.find(row => row.name === activeName);
  const slices = useMemo(() => {
    const top = sorted.slice(0, 4).map((row, index) => ({ ...row, color: categoryColor(row.type, index) }));
    const rest = sorted.slice(4).reduce((sum, row) => sum + row.amount, 0);
    return rest > 0 ? [...top, { id: -1, ledgerId: 0, name: '其他', type: top[0]?.type || 'expense', amount: rest, count: sorted.slice(4).length, percentage: 0, color: 'var(--analytics-cash)' }] : top;
  }, [sorted]);
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-foreground">{title}</p>
      {sorted.length === 0 ? <AnalyticsEmpty title={title === '支出结构' ? '本期暂无经营支出' : '本期暂无经营收入'} detail={title === '支出结构' ? '记录实际经营支出后生成成本结构。' : '启动资金不计入经营收入，暂无营业流水。'} /> : <>
        <div className="flex items-center gap-3">
          <div className="relative h-36 w-36 shrink-0" aria-label={`${title}，共 ${sorted.length} 项，${formatMoney(total)}`}>
            <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={slices} dataKey="amount" nameKey="name" cx="50%" cy="50%" innerRadius={43} outerRadius={60} paddingAngle={2} stroke="var(--bg-white)" strokeWidth={2} isAnimationActive={false}>{slices.map(item => <Cell key={item.id} fill={item.color} opacity={active && active.name !== item.name ? 0.32 : 1} onClick={() => setActiveName(item.name)} className="cursor-pointer" />)}</Pie></PieChart></ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"><span className="max-w-20 truncate text-xs font-medium text-foreground">{active ? active.name : '本期合计'}</span><span className="mt-1 text-lg font-semibold tabular-nums text-foreground">{active ? `${active.percentage.toFixed(1)}%` : sorted.length}</span><span className="text-[10px] text-text-gray">{active ? title === '支出结构' ? '占本类支出' : '占本类收入' : '个经营类目'}</span></div>
          </div>
          <div className="min-w-0 flex-1 space-y-2.5">
            {visible.map(row => <button key={`${row.id}:${row.name}`} onClick={() => setActiveName(row.name)} className={`flex w-full items-center gap-2 rounded-md text-left text-xs ${active?.name === row.name ? 'bg-brand-red-light/60 px-1.5 py-1' : 'py-0.5'}`}><span className="analytics-legend-dot" style={{ background: categoryColor(row.type, sorted.indexOf(row)) }} /><span className="min-w-0 flex-1 truncate text-text-gray">{row.name}</span><span className="shrink-0 font-medium tabular-nums text-foreground">{row.percentage.toFixed(1)}%</span></button>)}
          </div>
        </div>
        <div className="space-y-2 border-t border-border-gray/60 pt-3">{visible.map(row => <div key={`${row.id}:${row.name}:amount`} className="flex items-center justify-between gap-2 text-xs"><span className="min-w-0 truncate text-text-gray">{row.name} <span className="ml-1 text-[10px]">{row.count}笔</span></span><span className="shrink-0 font-medium tabular-nums text-foreground">{formatMoney(row.amount)}</span></div>)}</div>
        {sorted.length > 5 && <button onClick={() => setExpanded(!expanded)} className="analytics-soft-block flex w-full items-center justify-center gap-1 rounded-lg py-2 text-xs text-text-gray">{expanded ? '收起分类' : `查看全部 ${sorted.length} 项`}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} /></button>}
      </>}
    </div>
  );
}
export function AnalyticsCategories({ rows, summary }: { rows: AnalyticsCategory[]; summary: { operatingIncome: number; operatingExpense: number } }) {
  const grouped = useMemo(() => { const map = new Map<string, AnalyticsCategory>(); for (const row of rows) { const key = `${row.type}:${row.name}`; const item = map.get(key) || { ...row, amount: 0, count: 0, percentage: 0 }; item.amount += row.amount; item.count += row.count; item.percentage = ratio(item.amount, row.type === 'income' ? summary.operatingIncome : summary.operatingExpense) || 0; map.set(key, item); } return Array.from(map.values()); }, [rows, summary]);
  return <AnalyticsPanel title="收入与成本结构" subtitle="看清钱从哪里来，主要花在哪里"><div className="space-y-6"><CategoryDonut title="支出结构" rows={grouped.filter(row => row.type === 'expense')} total={summary.operatingExpense} /><div className="border-t border-border-gray/60 pt-4"><CategoryDonut title="收入结构" rows={grouped.filter(row => row.type === 'income')} total={summary.operatingIncome} /></div></div></AnalyticsPanel>;
}
export function AnalyticsMembers({ rows }: { rows: AnalyticsMember[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? rows : rows.slice(0, 5);
  return <AnalyticsPanel title="成员记账贡献" subtitle="按账目创建人汇总，不代表收款人或股东收益">
    {!rows.length ? <AnalyticsEmpty title="本期暂无成员记账" /> : <div className="divide-y divide-border-gray/60">{visible.map((row, index) => <div key={row.userId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"><div className="analytics-soft-block flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-text-gray">{index === 0 ? <UserRound className="h-4 w-4" /> : <span className="text-xs">{index + 1}</span>}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-foreground">{row.name}</p><p className="mt-1 text-[11px] text-text-gray">{row.count}笔 · 凭证覆盖 {row.voucherCoverage === null ? '—' : `${row.voucherCoverage.toFixed(0)}%`}{row.capitalInjection > 0 && <span className="ml-1">· 投入资金 {formatMoney(row.capitalInjection)}</span>}</p></div><div className="shrink-0 text-right"><p className="text-sm font-semibold tabular-nums text-foreground">{formatMoney(row.operatingExpense)}</p><p className="mt-1 text-[11px] text-text-gray">经营支出{row.operatingIncome > 0 ? ` / 收入 ${formatMoney(row.operatingIncome)}` : ''}</p></div></div>)}</div>}
    {rows.length > 5 && <button onClick={() => setExpanded(!expanded)} className="analytics-soft-block mt-3 flex w-full items-center justify-center gap-1 rounded-lg py-2 text-xs text-text-gray">{expanded ? '收起成员' : '查看全部成员'}<ChevronDown className={`h-3.5 w-3.5 ${expanded ? 'rotate-180' : ''}`} /></button>}
  </AnalyticsPanel>;
}

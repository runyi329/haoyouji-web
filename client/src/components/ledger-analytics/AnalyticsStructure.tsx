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
  const [side, setSide] = useState<'expense' | 'income'>('expense');
  const grouped = useMemo(() => { const map = new Map<string, AnalyticsCategory>(); for (const row of rows) { const key = `${row.type}:${row.name}`; const item = map.get(key) || { ...row, amount: 0, count: 0, percentage: 0 }; item.amount += row.amount; item.count += row.count; item.percentage = ratio(item.amount, row.type === 'income' ? summary.operatingIncome : summary.operatingExpense) || 0; map.set(key, item); } return Array.from(map.values()); }, [rows, summary]);
  const list = grouped.filter(row => row.type === side).sort((x, y) => Number(Boolean(x.capital)) - Number(Boolean(y.capital)) || y.amount - x.amount);
  const total = side === 'expense' ? summary.operatingExpense : summary.operatingIncome;
  const tone = side === 'expense' ? '#0A8F4C' : '#D32F2F';
  const max = Math.max(1, ...list.map(row => row.amount));
  const fmt = (v: number) => Math.round(v).toLocaleString('zh-CN');
  return (
    <section className="rounded-md border border-[#E7E1D8] bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE2] px-3 py-2.5">
        <div className="flex overflow-hidden rounded-[4px] border border-[#E2DCD2]">
          {([['expense', '支出分布'], ['income', '收入来源']] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setSide(k)} className={`px-3 py-1 text-xs ${side === k ? 'text-white' : 'bg-[#F7F4EF] text-[#6B5B4B]'}`} style={side === k ? { background: k === 'expense' ? '#0A8F4C' : '#D32F2F' } : undefined}>{label}</button>
          ))}
        </div>
        <span className="text-[11px] text-[#9A8C7C]">合计 <b className="tabular-nums text-[#3B3229]">{fmt(total)}</b></span>
      </div>
      {!list.length ? <p className="px-3 py-6 text-center text-xs text-[#9A8C7C]">{side === 'expense' ? '本期暂无支出' : '本期暂无收入'}</p> : (
        <div className="px-3 py-1">
          {list.map((row, i) => row.capital ? (
            <div key={`${row.id}:${row.name}`} className="flex h-[24px] items-center gap-2 border-t border-dashed border-[#E2DCD2] text-[12px] text-[#9A8C7C]">
              <span className="w-3 shrink-0" />
              <span className="w-[84px] shrink-0 truncate" title={row.name}>{row.name}</span>
              <span className="shrink-0 rounded-[2px] bg-[#EFEAE2] px-1 text-[10px] leading-[16px]">股东投入</span>
              <span className="min-w-0 flex-1 truncate text-[10px]">不计入收入来源</span>
              <span className="w-11 shrink-0 text-right text-[11px] tabular-nums">{row.count}笔</span>
              <span className="w-[66px] shrink-0 text-right font-semibold tabular-nums">{fmt(row.amount)}</span>
            </div>
          ) : (
            <div key={`${row.id}:${row.name}`} className="flex h-[24px] items-center gap-2 text-[12px]">
              <span className="w-3 shrink-0 text-right text-[10px] tabular-nums text-[#B0A496]">{i + 1}</span>
              <span className="w-[84px] shrink-0 truncate text-[#3B3229]" title={row.name}>{row.name}</span>
              <div className="h-[6px] min-w-0 flex-1 overflow-hidden rounded-[2px] bg-[#F1ECE4]"><div className="h-full rounded-[2px]" style={{ width: `${Math.max(2, row.amount / max * 100)}%`, background: tone, opacity: 1 - Math.min(i, 8) * 0.07 }} /></div>
              <span className="w-11 shrink-0 text-right text-[11px] tabular-nums text-[#9A8C7C]">{row.percentage.toFixed(1)}%</span>
              <span className="w-[66px] shrink-0 text-right font-semibold tabular-nums" style={{ color: tone }}>{fmt(row.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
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

import type { ReactNode } from 'react';
import { Info, ShieldCheck } from 'lucide-react';
import { formatAnalyticsMoney, compareMetric } from '@shared/ledger-business-analytics';
export const formatMoney = (value: number) => `¥${formatAnalyticsMoney(value)}`;
export const compactMoney = (value: number) => Math.abs(value) >= 10000 ? `${(value / 10000).toFixed(1)}万` : `${Math.round(value).toLocaleString('zh-CN')}`;
export function AnalyticsPanel({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`analytics-panel rounded-2xl p-4 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-2"><div className="min-w-0"><h2 className="text-sm font-semibold tracking-wide text-foreground">{title}</h2>{subtitle && <p className="mt-1 text-[11px] leading-5 text-text-gray">{subtitle}</p>}</div>{action}</div>
      {children}
    </section>
  );
}
export function AnalyticsEmpty({ title = '本期暂无经营流水', detail = '记录营业收入与经营支出后，这里会生成真实分析。' }: { title?: string; detail?: string }) {
  return <div className="analytics-soft-block rounded-xl px-4 py-7 text-center"><p className="text-sm font-medium text-foreground">{title}</p><p className="mt-2 text-xs leading-5 text-text-gray">{detail}</p></div>;
}
export function AnalyticsComparison({ current, previous, lowerIsBetter = false }: { current: number; previous: number; lowerIsBetter?: boolean }) {
  const change = compareMetric(current, previous);
  if (change === null) return <span className="text-xs text-text-gray">暂无上期基线</span>;
  const improving = lowerIsBetter ? change < 0 : change > 0;
  return <span className={`text-xs ${improving ? 'text-success' : change === 0 ? 'text-text-gray' : 'text-destructive'}`}>{change > 0 ? '+' : ''}{change.toFixed(1)}% 较上期</span>;
}
export function AnalyticsScopeNote({ ownOnly = false, capitalCount = 0, pendingCount = 0, ledgers = [] }: { ownOnly?: boolean; capitalCount?: number; pendingCount?: number; ledgers?: { id: number; name: string; recordCount: number }[] }) {
  return (
    <details className="analytics-scope-note rounded-2xl px-4 py-3 text-xs text-text-gray">
      <summary className="flex cursor-pointer items-center gap-2 font-medium text-foreground"><Info className="h-4 w-4 text-text-gray" />经营数据口径</summary>
      <div className="mt-3 space-y-2 leading-5">
        {ledgers.length > 0 && <div className="space-y-1.5 border-b border-border-gray/60 pb-2"><p className="text-[11px] font-medium text-foreground">本账本真实数据 · 北京时间</p>{ledgers.map(ledger => <p key={ledger.id} className="flex items-start justify-between gap-3"><span className="min-w-0 break-words">{ledger.name}</span><span className="shrink-0 tabular-nums">{ledger.recordCount}笔</span></p>)}</div>}
        <p>经营收入与经营支出决定经营结余和利润率；现金流入、现金流出另列。金额均以人民币展示。</p>
        <p>收入分类“备用金、资本金、股东投入、投资款”识别为资金投入，不计入营业收入；本期 {capitalCount} 笔资金投入已单列。未改任何历史账目。</p>
        <p>排除已删除、转账和“待结不计入统计”的账目；其余账目与首页统计同口径。凭证覆盖仅检查本期有凭证附件的经营记录。</p>
        {pendingCount > 0 && <p>有 {pendingCount} 笔待结账目未计入，可在明细中核对。</p>}
        <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />{ownOnly ? '当前权限为仅查看自己创建的账目，数据范围不是账本全量。' : '数据范围受账本成员查看权限控制。'}</p>
      </div>
    </details>
  );
}
export function AnalyticsLoading() {
  return <div className="space-y-4 p-4" aria-busy="true" aria-label="正在加载经营分析"><div className="h-11 animate-pulse rounded-xl bg-white-pure" /><div className="h-48 animate-pulse rounded-2xl bg-brand-red-light/60" /><div className="grid grid-cols-3 gap-2"><div className="h-20 animate-pulse rounded-xl bg-white-pure" /><div className="h-20 animate-pulse rounded-xl bg-white-pure" /><div className="h-20 animate-pulse rounded-xl bg-white-pure" /></div><div className="h-56 animate-pulse rounded-2xl bg-white-pure" /></div>;
}

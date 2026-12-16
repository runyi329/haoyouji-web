import { CalendarDays, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { BUSINESS_PERIOD_OPTIONS, type BusinessPeriod } from '@shared/ledger-business-analytics';
export type AnalyticsPeriodValue = { period: BusinessPeriod; customStart: string; customEnd: string };
type Props = { value: AnalyticsPeriodValue; onChange: (value: AnalyticsPeriodValue) => void; today: string; label: string; startDate: string; endDate: string; invalid?: boolean };
function compactRange(start: string, end: string): string {
  if (start === end) return `${start.slice(5, 7)}.${start.slice(8, 10)}`;
  if (start.endsWith('-01-01') && end.endsWith('-12-31')) return `${start.slice(0, 4)}全年`;
  return `${start.slice(5, 7)}.${start.slice(8, 10)}–${end.slice(5, 7)}.${end.slice(8, 10)}`;
}
export function AnalyticsPeriodBar({ value, onChange, today, label, startDate, endDate, invalid }: Props) {
  const monthStart = `${today.slice(0, 7)}-01`;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label="选择统计周期" className="analytics-period-trigger flex h-8 w-[9.75rem] shrink-0 flex-nowrap items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-2 text-[11px] font-medium text-white tabular-nums hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
            <CalendarDays className="h-3 w-3 shrink-0" /><span>{BUSINESS_PERIOD_OPTIONS.find(option => option.value === value.period)?.label}</span><span className="text-white/75">{compactRange(startDate, endDate)}</span><ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" style={{ backgroundColor: 'var(--bg-white)', width: 'min(280px, calc(100vw - 32px))' }} className="rounded-2xl border border-border-gray bg-white-pure p-3 text-foreground shadow-lg" aria-label="经营统计周期">
          <p className="mb-2.5 text-xs font-medium text-foreground">统计周期</p>
          <div className="grid grid-cols-3 gap-1.5">
            {BUSINESS_PERIOD_OPTIONS.map(option => <button key={option.value} type="button" aria-pressed={value.period === option.value} onClick={() => onChange({ ...value, period: option.value, customStart: value.customStart || monthStart, customEnd: value.customEnd || today })} className={`h-8 rounded-lg border px-2 text-xs transition-colors ${value.period === option.value ? 'border-brand-red bg-brand-red-light font-medium text-brand-red' : 'border-border-gray bg-background text-text-gray hover:text-foreground'}`}>{option.label}</button>)}
          </div>
          <p className="mt-2.5 border-t border-border-gray pt-2 text-[11px] leading-5 text-text-gray">{label} · 北京时间</p>
          {value.period === 'custom' && (
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0 space-y-1 text-[11px] text-text-gray">开始日期<input aria-label="开始日期" type="date" max={value.customEnd} value={value.customStart} onChange={e => onChange({ ...value, customStart: e.target.value })} className="analytics-control h-9 w-full min-w-0 rounded-lg px-1.5 text-[11px] text-foreground" /></label>
                <label className="min-w-0 space-y-1 text-[11px] text-text-gray">结束日期<input aria-label="结束日期" type="date" min={value.customStart} max={today} value={value.customEnd} onChange={e => onChange({ ...value, customEnd: e.target.value })} className="analytics-control h-9 w-full min-w-0 rounded-lg px-1.5 text-[11px] text-foreground" /></label>
              </div>
              {invalid && <p role="alert" className="text-xs text-destructive">请选择有效日期，周期最长一年</p>}
              <p className="text-[11px] text-text-gray">支持任选起止日期，最长366天</p>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

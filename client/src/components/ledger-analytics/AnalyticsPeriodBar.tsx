import { CalendarDays, ChevronDown } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BUSINESS_PERIOD_OPTIONS, type BusinessPeriod } from '@shared/ledger-business-analytics';
export type AnalyticsPeriodValue = { period: BusinessPeriod; customStart: string; customEnd: string };
type Props = { value: AnalyticsPeriodValue; onChange: (value: AnalyticsPeriodValue) => void; today: string; label: string; invalid?: boolean };
export function AnalyticsPeriodBar({ value, onChange, today, label, invalid }: Props) {
  const monthStart = `${today.slice(0, 7)}-01`;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-foreground">统计周期</span>
        <Select value={value.period} onValueChange={period => onChange({ ...value, period: period as BusinessPeriod, customStart: value.customStart || monthStart, customEnd: value.customEnd || today })}>
          <SelectTrigger aria-label="选择统计周期" className="ml-auto h-9 w-32 rounded-xl border-border-gray bg-bg-white text-sm shadow-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            {BUSINESS_PERIOD_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {value.period === 'custom' && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <input aria-label="开始日期" type="date" max={value.customEnd} value={value.customStart} onChange={e => onChange({ ...value, customStart: e.target.value })} className="h-10 min-w-0 flex-1 rounded-xl border border-border-gray bg-bg-white px-2 text-xs text-foreground outline-none focus:border-brand-red" />
            <span className="text-xs text-text-gray">至</span>
            <input aria-label="结束日期" type="date" min={value.customStart} max={today} value={value.customEnd} onChange={e => onChange({ ...value, customEnd: e.target.value })} className="h-10 min-w-0 flex-1 rounded-xl border border-border-gray bg-bg-white px-2 text-xs text-foreground outline-none focus:border-brand-red" />
          </div>
          {invalid && <p role="alert" className="text-xs text-destructive">请选择有效日期，周期最长一年</p>}
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs text-text-gray"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{label}<ChevronDown className="h-3 w-3 rotate-[-90deg] opacity-50" /><span className="ml-auto">北京时间</span></p>
    </section>
  );
}

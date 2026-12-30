import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Pause, Play } from 'lucide-react';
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
  return Array.from(groups.values()).map(point => { cashBalance += point.cashIncome - point.cashExpense; return { ...point, operatingIncome: Math.round(point.operatingIncome * 100) / 100, operatingExpense: Math.round(point.operatingExpense * 100) / 100, cashBalance: Math.round(cashBalance * 100) / 100 }; }).sort((a, b) => a.date.localeCompare(b.date));
}

function periodLabel(date: string, days: number): string {
  if (days > 120) return `${Number(date.slice(5, 7))}月`;
  if (days > 31) return `${date.slice(5, 7)}/${date.slice(8, 10)}周`;
  return `${date.slice(5, 7)}/${date.slice(8, 10)}`;
}

function fullLabel(date: string, days: number): string {
  if (days > 120) return `${Number(date.slice(5, 7))}月`;
  if (days > 31) return `${date.slice(5, 7)}/${date.slice(8, 10)} 这一周`;
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${date.slice(5, 7)}月${Number(date.slice(8, 10))}日 ${weekday}`;
}

const PEAK_COLOR = '#16a34a';
const TROUGH_COLOR = '#dc2626';
const PLAY_MS = 2200;

function useCountUp(value: number) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current; const start = performance.now(); let raf = 0;
    const step = (now: number) => { const p = Math.min(1, (now - start) / 650); const eased = 1 - Math.pow(1 - p, 3); setDisplay(from + (value - from) * eased); if (p < 1) raf = requestAnimationFrame(step); else fromRef.current = value; };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); fromRef.current = value; };
  }, [value]);
  return display;
}

export function AnalyticsTrend({ rows, days }: { rows: AnalyticsDaily[]; days: number }) {
  const points = useMemo(() => buildTrendPoints(rows, days), [rows, days]);
  const hasOperating = rows.some(row => row.operatingIncome > 0 || row.operatingExpense > 0);
  const stats = useMemo(() => {
    const n = points.length;
    if (!n) return { avg: 0, peak: 0, trough: 0, maxExpense: 0, incomeDays: 0 };
    let total = 0, peak = 0, trough = 0, maxExpense = 0, incomeDays = 0;
    points.forEach((p, i) => {
      total += p.operatingIncome;
      if (p.operatingIncome > points[peak].operatingIncome) peak = i;
      if (p.operatingIncome < points[trough].operatingIncome) trough = i;
      if (p.operatingExpense > points[maxExpense].operatingExpense) maxExpense = i;
      if (p.operatingIncome > 0) incomeDays += 1;
    });
    return { avg: total / n, peak, trough, maxExpense, incomeDays };
  }, [points]);
  const [active, setActive] = useState(stats.peak);
  const [playing, setPlaying] = useState(true);
  const [width, setWidth] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pauseUntilRef = useRef(0);
  const reducedMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);

  useLayoutEffect(() => { const el = wrapRef.current; if (!el) return; const update = () => setWidth(el.clientWidth); update(); const ro = new ResizeObserver(update); ro.observe(el); return () => ro.disconnect(); }, [hasOperating]);
  useEffect(() => { setActive(stats.peak); }, [points, stats.peak]);
  useEffect(() => {
    if (!playing || reducedMotion || points.length < 2) return;
    const id = window.setInterval(() => {
      if (document.hidden || Date.now() < pauseUntilRef.current) return;
      setActive(prev => (prev + 1) % points.length);
    }, PLAY_MS);
    return () => window.clearInterval(id);
  }, [playing, reducedMotion, points.length]);

  const select = (index: number) => { setActive(index); pauseUntilRef.current = Date.now() + PLAY_MS * 4; };
  const activePoint = points[active] || points[0];
  const animatedIncome = useCountUp(activePoint?.operatingIncome || 0);

  const visible = width >= 420 ? 9 : width >= 320 ? 7 : 6;
  const slot = width ? width / visible : 0;
  const startIndex = Math.min(Math.max(active - Math.floor(visible / 2), 0), Math.max(points.length - visible, 0));
  const maxValue = Math.max(1, ...points.map(p => Math.max(p.operatingIncome, p.operatingExpense)));
  const chartHeight = 128;
  const barWidth = Math.max(6, Math.min(18, slot * 0.46));
  const expenseWidth = Math.max(3, barWidth * 0.36);
  const peakValue = points[stats.peak]?.operatingIncome || 0;
  const troughValue = points[stats.trough]?.operatingIncome || 0;
  const ratio = stats.avg > 0 ? peakValue / stats.avg : 0;
  const unit = days > 120 ? '单月' : days > 31 ? '单周' : '单日';
  const noIncomeDays = points.length - stats.incomeDays;
  const activeExpensePeak = active === stats.maxExpense && (activePoint?.operatingExpense || 0) > 0;
  const activeNote = active === stats.peak ? '本期收入最高峰' : active === stats.trough ? (troughValue === 0 ? `${unit}没有收入` : '本期收入最低谷') : activeExpensePeak ? `${unit}支出最高` : `${unit}收入`;

  return (
    <AnalyticsPanel
      title="每天赚了多少，花了多少"
      subtitle={days > 120 ? '按月汇总实际收支 · 自动轮播' : days > 31 ? '按周汇总实际收支 · 自动轮播' : '按天汇总实际收支 · 自动轮播'}
      action={<BarChart3 className="h-4 w-4 text-brand-gold" />}
    >
      {!hasOperating ? <AnalyticsEmpty title="本期暂无收支" detail="记录收入和支出后，这里会显示每天的变化。" /> : points.length === 0 ? <AnalyticsEmpty title="本期暂无数据" /> : <>
        <div className="mb-3">
          <p className="text-[15px] font-semibold leading-6 text-foreground">{fullLabel(points[stats.peak].date, days)}收入最高，{formatMoney(peakValue)}</p>
          <p className="mt-0.5 text-[11px] leading-5 text-text-gray">
            {unit}平均 {formatMoney(stats.avg)} · 峰值是平均的 {ratio.toFixed(1)} 倍 · 低谷 {periodLabel(points[stats.trough].date, days)} {formatMoney(troughValue)}{noIncomeDays > 0 ? ` · ${noIncomeDays}${days > 120 ? '个月' : days > 31 ? '周' : '天'}零收入` : ''}
          </p>
        </div>
        <div className="mb-2.5 flex items-center gap-3.5 text-[11px] text-text-gray">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: PEAK_COLOR }} />峰值</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-b from-[#b8b8b8] to-[#e5e5e5]" />平常收入</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: TROUGH_COLOR }} />低谷</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-1 rounded-sm bg-[var(--analytics-expense)]" />支出</span>
          <button type="button" onClick={() => setPlaying(v => !v)} className="ml-auto flex h-6 items-center gap-1 rounded-full border border-border-gray px-2 text-[11px] text-text-gray active:opacity-70" aria-label={playing ? '暂停轮播' : '继续轮播'}>
            {playing && !reducedMotion ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}{playing && !reducedMotion ? '轮播中' : '已暂停'}
          </button>
        </div>
        <div ref={wrapRef} className="analytics-chart-frame relative w-full overflow-hidden rounded-xl" style={{ height: 46 + chartHeight + 20 }} aria-label="本期每日收入柱状图，自动轮播峰值、低谷与每日金额">
          {width > 0 && (
            <>
              <div className="absolute inset-x-0 transition-transform duration-[700ms] ease-out" style={{ top: 46, height: chartHeight + 20, transform: `translateX(${-startIndex * slot}px)` }}>
                <div className="absolute left-0 right-0 border-t border-dashed" style={{ bottom: 20 + (peakValue / maxValue) * chartHeight, borderColor: 'rgba(22,163,74,0.35)' }} />
                {points.map((p, i) => {
                  const incomeH = Math.max(p.operatingIncome > 0 ? 3 : 0, (p.operatingIncome / maxValue) * chartHeight);
                  const expenseH = Math.max(p.operatingExpense > 0 ? 2 : 0, (p.operatingExpense / maxValue) * chartHeight);
                  const isPeak = i === stats.peak; const isTrough = i === stats.trough; const isActive = i === active;
                  const barFill = isPeak ? `linear-gradient(180deg, ${PEAK_COLOR}, #4ade80)` : isTrough ? `linear-gradient(180deg, ${TROUGH_COLOR}, #f87171)` : 'linear-gradient(180deg, #a8a8a8, #e7e7e7)';
                  return (
                    <button key={p.date} type="button" onClick={() => select(i)} className="absolute bottom-0 flex flex-col items-center outline-none" style={{ left: i * slot, width: slot, height: chartHeight }} aria-label={`${fullLabel(p.date, days)} 收入${formatMoney(p.operatingIncome)} 支出${formatMoney(p.operatingExpense)}`}>
                      {isActive ? (
                        <div className="pointer-events-none absolute bottom-0 flex flex-col items-center" style={{ width: Math.max(slot, 88), left: (slot - Math.max(slot, 88)) / 2 }}>
                          <span className="whitespace-nowrap text-[19px] font-bold leading-6 tabular-nums" style={{ color: p.operatingIncome === 0 ? TROUGH_COLOR : '#111111' }}>{compactMoney(animatedIncome)}</span>
                          <span className="text-[10px] leading-3 text-text-gray">元 · {activeNote}</span>
                          <span className="mt-1 w-0 border-l border-dashed border-[#999]" style={{ height: Math.max(2, chartHeight - incomeH - 40) }} />
                          <span className="mt-0.5 w-2.5 border-t-2" style={{ borderColor: isPeak ? PEAK_COLOR : isTrough ? TROUGH_COLOR : 'var(--brand-red)' }} />
                        </div>
                      ) : isPeak ? (
                        <span className="pointer-events-none absolute whitespace-nowrap rounded-full px-1.5 py-px text-[10px] font-medium text-white" style={{ bottom: incomeH + 4, background: PEAK_COLOR }}>峰值 {compactMoney(p.operatingIncome)}</span>
                      ) : isTrough ? (
                        <span className="pointer-events-none absolute whitespace-nowrap rounded-full px-1.5 py-px text-[10px] font-medium text-white" style={{ bottom: incomeH + 4, background: TROUGH_COLOR }}>{p.operatingIncome === 0 ? '零收入' : `低谷 ${compactMoney(p.operatingIncome)}`}</span>
                      ) : null}
                      <div className="absolute bottom-[20px] flex items-end gap-[2px]" style={{ height: chartHeight }}>
                        <span className={`rounded-t-[3px] transition-all duration-500 ${isActive ? 'ring-2 ring-offset-1 ring-[var(--brand-red)]' : 'opacity-90'}`} style={{ width: barWidth, height: incomeH, background: barFill }} />
                        {p.operatingExpense > 0 && <span className="rounded-t-[2px] opacity-80" style={{ width: expenseWidth, height: expenseH, background: 'var(--analytics-expense)' }} />}
                      </div>
                      <span className={`absolute -bottom-5 text-[10px] tabular-nums ${isActive ? 'font-semibold text-foreground' : 'text-text-gray'}`}>{periodLabel(p.date, days)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-white to-transparent" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-white to-transparent" />
            </>
          )}
        </div>
        {activePoint && (
          <div className="mt-2.5 grid grid-cols-4 gap-2 rounded-xl border border-border-gray/70 px-3 py-2.5 text-center">
            <div><p className="text-[10px] text-text-gray">日期</p><p className="mt-0.5 truncate text-xs font-semibold text-foreground">{periodLabel(activePoint.date, days)}</p></div>
            <div><p className="text-[10px] text-text-gray">收入</p><p className="mt-0.5 truncate text-xs font-semibold tabular-nums text-foreground">{formatMoney(activePoint.operatingIncome)}</p></div>
            <div><p className="text-[10px] text-text-gray">支出</p><p className="mt-0.5 truncate text-xs font-semibold tabular-nums text-[var(--analytics-expense)]">{formatMoney(activePoint.operatingExpense)}</p></div>
            <div><p className="text-[10px] text-text-gray">净结余</p><p className={`mt-0.5 truncate text-xs font-semibold tabular-nums ${activePoint.operatingIncome - activePoint.operatingExpense >= 0 ? 'text-foreground' : 'text-destructive'}`}>{formatMoney(activePoint.operatingIncome - activePoint.operatingExpense)}</p></div>
          </div>
        )}
      </>}
    </AnalyticsPanel>
  );
}

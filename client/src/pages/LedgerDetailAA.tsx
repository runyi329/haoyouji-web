/**
 * LedgerDetailAA.tsx - 定制账本(AA) 专用 UI
 * 配色系统：红白金13色
 *   主色   #D32F2F  顶部/高亮
 *   浅红   #FFEBEE  日历有记录格背景
 *   杏白   #FAF3ED  页面背景
 *   白     #FFFFFF  卡片背景
 *   金     #CBA471  装饰
 *   黑     #222222  主文字
 *   灰     #757575  辅助文字
 *   分割   #E0E0E0  边框/网格
 *   绿     #4CAF50  正收益
 *   橙     #FFA000  警告
 *
 * 标签 = 被记录者（账本一级分类）
 * - 管理员通过账本设置创建/管理分类（标签）
 * - 普通用户在头像右侧通过下拉选择标签
 * - 选中标签后，日历和曲线只显示该标签下的账目
 *
 * transactionsData 格式（来自 ledger.getTransactions）：
 *   Array<{ date: string; records: any[]; income: number; expense: number; balance: number }>
 *   注意：balance 是当天 income - expense，不是累计余额
 */
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getQueryKey } from "@trpc/react-query";
import { buildOrdinaryDownsideScopes, buildOrdinaryRawDisplayScope, formatOverviewDailyReturn, nullableOrdinaryNumber, ordinaryCalendarBalanceColor, ordinaryDownsideChartPoints, ordinaryDownsideIdentityQueryKey, ordinaryOverviewDailyReturn, ordinaryOverviewRecordedBalance, sumOrdinaryDownsideDailyPnl, type OrdinaryDownsideResponse, type OrdinaryDownsideScope } from "@/lib/ordinary-tag-downside-valuation-display";
import { aggregateOverviewPnl, formatOverviewPnl, shortSettlementDate, stockOverviewSettlementDisplay } from "@/lib/stock-overview-settlement-display";
import { expectedStockSettlementDate, isCryptoPortfolioCalendarPoint, normalizeStockCalendarPoints, nullableStockNumber, stockCalendarScope, sumKnownStockDailyPnl } from "@/lib/ledger-stock-calendar";
import { millisecondsUntilStockCalendarWake, stockCalendarExpectedVersion, stockCalendarHasExpectedClose, stockCalendarPrefetchBlocked, stockCalendarQueryOptions, stockCalendarRetryWindowFor, stockCalendarUsesCryptoPolicy } from "@/lib/ledger-stock-calendar-cache";
import { latestCryptoPortfolioSnapshotDate } from "@shared/crypto-portfolio-policy";
import { isUnifiedStockCloseRetryWindow } from "@shared/stock-unified-close-policy";
import { previousStockMarketSession } from "@shared/stock-market-session";
import ReactECharts from "echarts-for-react";
import { useLocation, useSearch } from "wouter";
import { UserAvatar } from "@/components/UserAvatar";
import { ChevronLeft, ChevronRight, Settings, Search, BarChart3, Plus, ChevronDown, Users, X, RefreshCw, PauseCircle, AlertTriangle, HelpCircle, Pencil, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { readTagVisible } from "@shared/tag-visibility";
import { canRecordLedger37Calendar, isLedger37FullManager } from "@shared/ledger37-permissions";
import { getBeijingLedgerRecordToday } from "@shared/ledger-record-date";
import Ledger37CalendarNumberDialog from "@/components/Ledger37CalendarNumberDialog";
import StockTagPortfolio from "@/pages/StockTagPortfolio";
import Ledger37AiHome, { useLedger37PresentationContext, type Ledger37Presentation } from "@/components/Ledger37AiHome";
import Ledger37MarginWalletActions from "@/components/Ledger37MarginWalletActions";
import OrdinaryTagObservationPanel from "@/components/OrdinaryTagObservationPanel";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

// 数字币价格现已改为服务端缓存，通过 tRPC getCryptoPrices 接口获取。
type MarginNote = { id: string; content: string; createdAt: string };
export function hasCryptoCalendarPointForDate(points: readonly unknown[], date: string): boolean {
  return points.some((point: any) => point?.date === date && isCryptoPortfolioCalendarPoint(point));
}
export function cryptoCalendarPointStatusForDate(points: readonly unknown[], date: string): 'ready' | 'pending' | null {
  const matching = points.filter((point: any) => point?.date === date && isCryptoPortfolioCalendarPoint(point));
  if (matching.some((point: any) => point.ready === true || point.priced === true)) return 'ready';
  return matching.length > 0 ? 'pending' : null;
}
type WalletBalanceSnapshot = { assetCode: string; total: string; frozen: string; available: string; capturedAt?: string };
type MarginEntry = {
  id?: string;
  coin: string;
  amount: number;
  createdAt?: string;
  notes?: MarginNote[];
  source?: 'wallet_hold';
  walletBalanceSnapshot?: WalletBalanceSnapshot;
  entryKind?: 'freeze' | 'release' | 'reversal';
  reversalStatus?: 'reversed';
};
type ResolvedMarginEntry = MarginEntry & { cnyValue: number | null };
type MemoVisibility = 'private' | 'shared';
type PersonalMemo = { id: number; authorId: number; authorName: string; visibility: MemoVisibility; content: string; createdAt: string; updatedAt: string };
type OverviewFocusMetric = 'today' | 'pnl' | 'amount' | 'dividend' | 'annualized';
type OverviewSortColumn = OverviewFocusMetric | 'days' | 'ratio';
type CalendarDateDetail = {
  scope: 'tag' | 'summary';
  date: string;
  tagName?: string;
  isStockPortfolio?: boolean;
  summaryTags?: Array<{ name: string; val: number }>;
  summaryPending?: boolean;
};
type CalendarMonthPoint = { date: string; value: number };
type CalendarMonthSummary = {
  total: number;
  positiveDays: number;
  negativeDays: number;
  best: CalendarMonthPoint | null;
  worst: CalendarMonthPoint | null;
  recordDays: number;
};
const OVERVIEW_FOCUS_OPTIONS: Array<{ key: OverviewFocusMetric; label: string; scrollLeft: number }> = [
  { key: 'today', label: '今日', scrollLeft: 0 },
  { key: 'pnl', label: '回报', scrollLeft: 65 },
  { key: 'amount', label: '押金', scrollLeft: 138 },
  // 分红前的 1px 分隔线也需被固定名称列遮住，避免视觉上残留上一列。
  { key: 'dividend', label: '分红', scrollLeft: 212 },
  { key: 'annualized', label: '年化', scrollLeft: 280 },
];

const formatPersonalMemoTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '--';
  return date.toLocaleString('zh-CN', {
    year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  });
};

const buildCalendarMonthSummary = (points: CalendarMonthPoint[]): CalendarMonthSummary => {
  const valid = points.filter((point) => Number.isFinite(point.value));
  const positiveDays = valid.filter((point) => point.value > 0).length;
  const negativeDays = valid.filter((point) => point.value < 0).length;
  return {
    total: valid.reduce((sum, point) => sum + point.value, 0),
    positiveDays,
    negativeDays,
    best: valid.length > 0 ? valid.reduce((best, point) => point.value > best.value ? point : best) : null,
    worst: valid.length > 0 ? valid.reduce((worst, point) => point.value < worst.value ? point : worst) : null,
    recordDays: valid.length,
  };
};

function CalendarMonthSummaryStrip({ summary, previousSummary }: { summary: CalendarMonthSummary; previousSummary?: CalendarMonthSummary }) {
  const signedMoney = (value: number) => {
    const prefix = value > 0 ? '+' : value < 0 ? '−' : '';
    const abs = Math.abs(value);
    const amount = abs >= 10000
      ? `${(abs / 10000).toFixed(2)}万`
      : abs.toLocaleString('zh-CN', { maximumFractionDigits: 0 });
    return `${prefix}￥${amount}`;
  };
  const moneyColor = (value: number) => value > 0 ? '#D32F2F' : value < 0 ? '#388E3C' : '#757575';
  const dateLabel = (date: string) => date ? date.slice(5).replace('-', '/') : '--';
  const signedCount = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;

  if (summary.recordDays === 0) {
    return <div className="mb-3 rounded-lg px-3 py-2 text-xs" style={{ background: '#FAFAFA', border: '1px solid #EEEEEE', color: '#9E9E9E' }}>本月暂无已更新交易日</div>;
  }

  return (
    <div className="mb-3 overflow-hidden rounded-lg" style={{ border: '1px solid #EEEEEE', background: '#FCFCFC' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.04fr 0.9fr 1.46fr' }}>
        <div className="px-3 py-2.5" style={{ borderRight: '1px solid #EEEEEE' }}>
          <div className="text-[10px] font-medium" style={{ color: '#888888' }}>当月回报</div>
          <div className="mt-0.5 whitespace-nowrap font-mono text-sm font-bold" style={{ color: moneyColor(summary.total) }}>{signedMoney(summary.total)}</div>
        </div>
        <div className="px-3 py-2.5" style={{ borderRight: '1px solid #EEEEEE' }}>
          <div className="text-[10px] font-medium" style={{ color: '#888888' }}>正 / 负</div>
          <div className="mt-0.5 whitespace-nowrap font-mono text-sm font-bold"><span style={{ color: '#D32F2F' }}>{summary.positiveDays}</span><span style={{ color: '#BDBDBD' }}> / </span><span style={{ color: '#388E3C' }}>{summary.negativeDays}</span></div>
        </div>
        <div className="px-3 py-2" style={{ minWidth: 0 }}>
          <div className="text-[10px] font-medium" style={{ color: '#888888' }}>最佳 / 最弱交易日</div>
          <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] leading-4"><span className="shrink-0" style={{ color: '#888888' }}>{dateLabel(summary.best?.date || '')}</span><span className="truncate font-mono font-semibold" style={{ color: moneyColor(summary.best?.value ?? 0) }}>{summary.best ? signedMoney(summary.best.value) : '--'}</span></div>
          <div className="flex items-center justify-between gap-1 text-[11px] leading-4"><span className="shrink-0" style={{ color: '#888888' }}>{dateLabel(summary.worst?.date || '')}</span><span className="truncate font-mono font-semibold" style={{ color: moneyColor(summary.worst?.value ?? 0) }}>{summary.worst ? signedMoney(summary.worst.value) : '--'}</span></div>
        </div>
      </div>
      <div className="flex items-center gap-2 px-3 py-1.5 text-[10px]" style={{ borderTop: '1px solid #EEEEEE', background: '#F8F8F8' }}>
        <span className="shrink-0 font-medium" style={{ color: '#888888' }}>较上月</span>
        {previousSummary && previousSummary.recordDays > 0 ? (() => {
          const returnDelta = summary.total - previousSummary.total;
          const positiveDaysDelta = summary.positiveDays - previousSummary.positiveDays;
          const negativeDaysDelta = summary.negativeDays - previousSummary.negativeDays;
          return <>
            <span className="truncate" style={{ color: '#888888' }}>回报</span>
            <span className="shrink-0 font-mono font-semibold" style={{ color: moneyColor(returnDelta) }}>{signedMoney(returnDelta)}</span>
            <span className="ml-auto shrink-0 whitespace-nowrap" style={{ color: '#888888' }}>正日 <span style={{ color: positiveDaysDelta > 0 ? '#D32F2F' : positiveDaysDelta < 0 ? '#388E3C' : '#757575' }}>{signedCount(positiveDaysDelta)}</span> · 负日 <span style={{ color: negativeDaysDelta < 0 ? '#D32F2F' : negativeDaysDelta > 0 ? '#388E3C' : '#757575' }}>{signedCount(negativeDaysDelta)}</span></span>
          </>;
        })() : <span style={{ color: '#9E9E9E' }}>无可比已更新交易日</span>}
      </div>
    </div>
  );
}

const normalizeMarginCoin = (coin: unknown): string => {
  const value = String(coin ?? '').trim().toUpperCase();
  return value === '人民币' || value === 'RMB' || value === '' ? 'CNY' : value;
};

const readWalletBalanceSnapshot = (value: unknown): WalletBalanceSnapshot | undefined => {
  let snapshot: Record<string, unknown>;
  try {
    snapshot = typeof value === 'string' ? JSON.parse(value) : value as Record<string, unknown>;
  } catch {
    return undefined;
  }
  if (!snapshot || typeof snapshot !== 'object') return undefined;
  if (
    typeof snapshot.assetCode !== 'string'
    || typeof snapshot.total !== 'string'
    || typeof snapshot.frozen !== 'string'
    || typeof snapshot.available !== 'string'
  ) return undefined;
  return {
    assetCode: normalizeMarginCoin(snapshot.assetCode),
    total: snapshot.total,
    frozen: snapshot.frozen,
    available: snapshot.available,
    capturedAt: typeof snapshot.capturedAt === 'string' ? snapshot.capturedAt : undefined,
  };
};

const formatWalletSnapshotBalance = (value: string, assetCode: string) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return assetCode === 'CNY' ? '¥0.00' : `0 ${assetCode}`;
  if (assetCode === 'CNY') {
    return `¥${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${amount.toLocaleString('zh-CN', { maximumFractionDigits: 8 })} ${assetCode}`;
};

// 押金是可正可负的流水：正数为存入，负数为转出/平移。展示必须保留方向，不能用绝对值掩盖。
const formatSignedMarginNumber = (value: number, maximumFractionDigits = 2) => {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits })}`;
};

const formatSignedMarginCny = (value: number, maximumFractionDigits = 2) => {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}¥${Math.abs(value).toLocaleString('zh-CN', { minimumFractionDigits: Math.min(2, maximumFractionDigits), maximumFractionDigits })}`;
};

// 新格式优先读取 tagName__margins；未升级的历史单笔数据自动作为一笔押金处理。
const readMarginEntries = (balances: Record<string, any>, tagName: string, migratedAt?: string | null): MarginEntry[] => {
  const raw = balances[`${tagName}__margins`];
  if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && typeof item === 'object' && Number.isFinite(Number(item.amount)))
          .map((item, index) => ({
            id: typeof item.id === 'string' ? item.id : `legacy_${tagName}_${index}`,
            coin: normalizeMarginCoin(item.coin),
            amount: Number(item.amount),
            // 仅对已保存为新版JSON、却沿用 legacy ID 且缺失时间的迁移明细，
            // 使用成员配置真实 updatedAt 回填；真正旧单笔记录仍保持“历史押金”。
            createdAt: typeof item.createdAt === 'string' && item.createdAt
              ? item.createdAt
              : (typeof item.id === 'string' && item.id.startsWith('legacy_') && migratedAt ? migratedAt : ''),
            notes: Array.isArray(item.notes)
              ? item.notes
                .filter((note: any) => note && typeof note.content === 'string')
                .map((note: any, noteIndex: number) => ({
                  id: typeof note.id === 'string' ? note.id : `legacy_note_${tagName}_${index}_${noteIndex}`,
                  content: note.content,
                  createdAt: typeof note.createdAt === 'string' ? note.createdAt : '',
                }))
              : [],
            source: item.source === 'wallet_hold' ? 'wallet_hold' : undefined,
            walletBalanceSnapshot: readWalletBalanceSnapshot(item.walletBalanceSnapshot),
            entryKind: item.entryKind === 'freeze' || item.entryKind === 'release' || item.entryKind === 'reversal' ? item.entryKind : undefined,
            reversalStatus: item.reversalStatus === 'reversed' ? 'reversed' : undefined,
          }));
      }
    } catch {
      // 新字段损坏时回退旧字段，保证历史页面仍可读取。
    }
  }
  const legacyAmount = balances[`${tagName}__margin`];
  if (legacyAmount === undefined || legacyAmount === null || !Number.isFinite(Number(legacyAmount))) return [];
  return [{
    id: `legacy_${tagName}_0`,
    coin: normalizeMarginCoin(balances[`${tagName}__marginCoin`]),
    amount: Number(legacyAmount),
    createdAt: '',
    notes: [],
  }];
};

const resolveMarginEntries = (balances: Record<string, any>, tagName: string, prices: Record<string, number>, migratedAt?: string | null): ResolvedMarginEntry[] => {
  return readMarginEntries(balances, tagName, migratedAt).map((entry) => {
    const cnyValue = entry.coin === 'CNY'
      ? entry.amount
      : (Number.isFinite(prices[entry.coin]) && prices[entry.coin] > 0 ? entry.amount * prices[entry.coin] : null);
    return { ...entry, cnyValue };
  });
};

interface DayGroup {
  date: string;       // "YYYY-MM-DD"
  records: any[];
  income: number;
  expense: number;
  balance: number;    // 当天 income - expense（非累计）
}

interface Props {
  ledgerId: number;
  ledgerData: any;
  membersData: any[];
  transactionsData: DayGroup[];
  refetchTransactions: () => void;
  user: any;
  onBack: () => void;
  inheritedPresentation?: Ledger37Presentation;
}

// A股2026年法定节假日（不含周末）
const HOLIDAY_SET_2026 = new Set([
  '2026-01-01','2026-01-02','2026-01-03',
  '2026-02-15','2026-02-16','2026-02-17','2026-02-18','2026-02-19','2026-02-20','2026-02-21','2026-02-22','2026-02-23',
  '2026-04-04','2026-04-05','2026-04-06',
  '2026-05-01','2026-05-02','2026-05-03','2026-05-04','2026-05-05',
  '2026-06-19','2026-06-20','2026-06-21',
  '2026-09-25','2026-09-26','2026-09-27',
  '2026-10-01','2026-10-02','2026-10-03','2026-10-04','2026-10-05','2026-10-06','2026-10-07',
]);

/**
 * 从 dateStr（含）往前找第一个 A 股交易日（跳过周末和2026节假日）。
 * 例：startDate=2026-05-06（周三），返回 2026-04-30（上一个交易日）。
 */
function getPrevTradingDay(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() - 1); // 先退一天，从 startDate 的前一天开始找
  for (let i = 0; i < 30; i++) { // 最多往前找30天，避免死循环
    const s = d.toISOString().slice(0, 10);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6 && !HOLIDAY_SET_2026.has(s)) return s;
    d.setDate(d.getDate() - 1);
  }
  // 兜底：直接返回前一天
  const fallback = new Date(dateStr + 'T00:00:00');
  fallback.setDate(fallback.getDate() - 1);
  return fallback.toISOString().slice(0, 10);
}

// 股票日结的业务日期按 UTC 日期字符串计算，独立于普通标签既有日期算法。
function getPrevStockTradingDay(dateStr: string): string {
  return previousStockMarketSession(dateStr, 'A') ?? '';
}

function isR1Tag(name: unknown): boolean {
  return String(name ?? '').trim().toUpperCase() === 'R1';
}

type TagPausePeriod = { pauseDate: string; resumeDate?: string };

// 暂停记录属于“成员 × 标签”的结算区间。暂停日当天保留为最后结算点；
// 仅暂停日之后、重启日之前的数据不应出现在成员端。
function readTagPauseHistory(balances: Record<string, unknown> | null | undefined, tagName: string): TagPausePeriod[] {
  if (!balances || !tagName) return [];
  const rawHistory = balances[`${tagName}__pauseHistory`];
  if (rawHistory) {
    try {
      const parsed = typeof rawHistory === 'string' ? JSON.parse(rawHistory) : rawHistory;
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item): item is TagPausePeriod => Boolean(item && typeof item.pauseDate === 'string' && item.pauseDate))
          .map((item) => ({
            pauseDate: String(item.pauseDate).slice(0, 10),
            resumeDate: item.resumeDate ? String(item.resumeDate).slice(0, 10) : undefined,
          }));
      }
    } catch {
      // 暂停历史损坏时继续读取旧字段，确保历史标签不会意外露出暂停后数据。
    }
  }
  const legacyPauseDate = balances[`${tagName}__pauseDate`];
  return legacyPauseDate ? [{ pauseDate: String(legacyPauseDate).slice(0, 10) }] : [];
}

function isDateInTagPausePeriod(date: string, history: TagPausePeriod[]): boolean {
  const dateKey = String(date ?? '').slice(0, 10);
  if (!dateKey) return false;
  return history.some((period) => (
    dateKey > period.pauseDate
    && (!period.resumeDate || dateKey < period.resumeDate)
  ));
}

// 成员页面仅披露结算结果和真实资金流水，不展示内部计算口径。
function OrdinaryDownsideReturnDisclosure({ scope, date }: { scope: OrdinaryDownsideScope; date?: string }) {
  const point = date ? scope.pointByDate.get(date) : scope.latestPoint;
  const pnl = date ? nullableOrdinaryNumber(point?.pnl) : scope.totalPnl;
  const money = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? '待更新'
    : `${value > 0 ? '+' : value < 0 ? '−' : ''}¥${Math.abs(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const row = (label: string, value: number | null | undefined) => <div className="flex justify-between gap-3"><span>{label}</span><span className="font-mono">{money(value)}</span></div>;
  return <div className="space-y-2 text-xs" style={{ color: '#666666' }}>
    <div className="space-y-1 rounded-lg bg-gray-50 px-3 py-2">
      {row('累计回报', pnl)}
      {row('当日回报', date ? point?.dailyPnl : scope.todayPnl)}
      {row('账户余额', point?.balance)}
      {row('累计本金变动', point?.capitalChange)}
      {row('累计提现', point?.withdrawToDate)}
    </div>
    <div className="text-gray-400">截至 {point?.date ?? '待更新'}</div>
    {!date && <div className="overflow-x-auto rounded-lg border border-gray-100">
      <table className="w-full whitespace-nowrap text-[10px]"><thead><tr><th className="px-2 py-1 text-left">日期</th><th className="px-2 py-1">累计回报</th><th className="px-2 py-1">当日回报</th></tr></thead>
        <tbody>{scope.points.map(item => <tr key={item.date}><td className="px-2 py-1">{item.date}</td><td className="px-2 py-1">{money(item.pnl)}</td><td className="px-2 py-1">{money(item.dailyPnl)}</td></tr>)}</tbody></table>
    </div>}
  </div>;
}

function OrdinaryDownsideReturnDialog({ scope, onClose, rawWithdrawRecords }: { scope: OrdinaryDownsideScope; onClose: () => void; rawWithdrawRecords?: readonly { date: string; amount: number }[] }) {
  return <div className="fixed inset-0 z-[530] flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
    <section className="flex max-h-[84vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={event => event.stopPropagation()} aria-label="回报明细">
      <div className="flex items-center justify-between border-b px-4 py-3"><span className="text-sm font-bold">{scope.categoryName} · 回报明细</span><button type="button" aria-label="关闭回报明细" onClick={onClose}><X size={16} /></button></div>
      <div className="overflow-y-auto px-4 py-3"><OrdinaryDownsideReturnDisclosure scope={scope} />
        {rawWithdrawRecords && <div className="mt-3 text-xs text-gray-500"><div className="mb-1 font-semibold">提现记录</div>{rawWithdrawRecords.length ? rawWithdrawRecords.map((record, index) => <div key={`${record.date}:${index}`} className="flex justify-between py-1"><span>{record.date}</span><span className="font-mono">¥{record.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</span></div>) : <div>暂无已加载提现记录</div>}</div>}
      </div>
      <button type="button" className="border-t py-3 text-sm text-gray-500" onClick={onClose}>关闭</button>
    </section>
  </div>;
}

export default function LedgerDetailAA({
  ledgerId,
  ledgerData,
  transactionsData,
  user,
  membersData,
  refetchTransactions,
  onBack,
  inheritedPresentation,
}: Props) {
  const [, setLocation] = useLocation();
  const search = useSearch();
  // 37号账本的成员视角需要随钱包、明细和返回路径显式传递，避免账本页卸载后临时
  // sessionStorage 被清理，钱包回退成管理员本人账户。
  const viewAsUserIdFromUrl = useMemo(() => {
    const rawUserId = new URLSearchParams(search).get('viewAs');
    const parsedUserId = Number(rawUserId);
    return Number.isInteger(parsedUserId) && parsedUserId > 0 ? parsedUserId : null;
  }, [search]);

  // 快捷按钮配置：从数据库读取当前用户的快捷按钮开关状态
  const { data: myShortcuts } = (trpc as any).ledger.getMyShortcutButtons.useQuery(
    { ledgerId: Number(ledgerId) },
    { enabled: true }
  );

  // 数字币价格（走服务器tRPC，price-scanner缓存，3秒刷新）
  const { data: cryptoPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, { refetchInterval: 3000, staleTime: 2000 });
  const aaCryptoPrices: Record<string, number> = (cryptoPricesRaw as any)?.prices ?? {};

  // 日历当前月份
  const [calendarDate, setCalendarDate] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  // 37号委派管理员只可登记日历数字；所有展示/设置/资金维护使用独立全权判断。
  const userRole = (ledgerData as any)?.userRole;
  let storedViewAsUserId: string | null = null;
  try { storedViewAsUserId = sessionStorage.getItem('view-as-user-id'); } catch { /* 服务端仍核验代看 */ }
  const ledger37Permission = {
    ledgerId: Number(ledgerId), userId: Number(user?.id), ownerId: (ledgerData as any)?.ownerId,
    memberRole: userRole, isViewingAs: Boolean(viewAsUserIdFromUrl || storedViewAsUserId),
  };
  const canManageLedger37 = isLedger37FullManager(ledger37Permission);
  const canRecordCalendarNumber = canRecordLedger37Calendar(ledger37Permission);
  const canEdit = ledgerId === 37 ? canManageLedger37 : userRole === 'owner' || userRole === 'admin';
  // 37号账本的分红记录属于胡大叔专属管理功能；其他管理员和成员仅可查看概览金额。
  const canManageDividends = ledgerId === 37 ? canManageLedger37 : canEdit;
  // 视角切换仅账本创建者（owner）可用，管理员不可切换他人视角
  const canSwitchView = ledgerId === 37 ? canManageLedger37 : userRole === 'owner';
  // 隐藏悬浮+按钮：账本 ID=37（"2026 AA"私人定制账本）对所有人隐藏，仅保留点击日历格子添加记录
  const hideFloatingAddButton = ledgerId === 37;

  const [calendarMode, setCalendarMode] = useState<"balance" | "daily" | "monthly" | "yearly">("balance");
  // 37号普通标签：管理员单击登记；成员有照片时单击预览，无照片不响应。
  const [calendarDateDetail, setCalendarDateDetail] = useState<CalendarDateDetail | null>(null);
  const [calendarNumberEditor, setCalendarNumberEditor] = useState<{ categoryId: number; date: string } | null>(null);
  // 汇总日历（全部模式，概览下方）独立月份状态
  const [summaryCalendarDate, setSummaryCalendarDate] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [summaryCalendarMode, setSummaryCalendarMode] = useState<'daily' | 'monthly' | 'yearly'>('daily');
  // 标签（被记录者）选择。预览链接可带 categoryId，便于管理员直接打开指定标签的日历首页。
  // 用 sessionStorage 持久化选中的标签，返回时恢复；页面首次加载时清除
  const sessionKey = `ledger_${ledgerId}_selectedTagId`;
  const [selectedTagId, setSelectedTagId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const value = Number(new URLSearchParams(window.location.search).get('categoryId'));
    return Number.isInteger(value) && value > 0 ? value : null;
  });
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  // 股票标签默认保留日历首页；预览/分享链接可显式携带 openStockPortfolio=1，
  // 直接进入管理员或成员对应的持仓页面，不改变普通日历点击路径。
  const [showStockPortfolio, setShowStockPortfolio] = useState(() => (
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('openStockPortfolio') === '1'
  ));
  // 观察入口独立保存分类，不写入真实标签选择，避免无真实份额时被可见性过滤清除。
  const [selectedStockObservationTag, setSelectedStockObservationTag] = useState<{ categoryId: number; categoryName: string } | null>(null);

  // 图片预览（普通成员点击日历格子时弹出）
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [previewImageIndex, setPreviewImageIndex] = useState(0);
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [imgScale, setImgScale] = useState(1);
  const [imgTranslateX, setImgTranslateX] = useState(0);
  const [imgTranslateY, setImgTranslateY] = useState(0);
  const imgContainerRef = useRef<HTMLDivElement>(null);
  // 所有实时状态存入 ref，避免原生事件闭包问题
  const imgScaleRef = useRef(1);
  const imgTxRef = useRef(0);
  const imgTyRef = useRef(0);
  const imgPinchRef = useRef<{ dist: number } | null>(null);
  const imgLastTouchRef = useRef<{ x: number; y: number } | null>(null);
  const imgSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const previewIndexRef = useRef(0);
  const previewImagesRef = useRef<string[]>([]);

  // 日历横向滚动容器 ref（用于默认定位到周一）
  const calendarScrollRef = useRef<HTMLDivElement>(null);

  // 股票预览（普通成员点击有蓝点/紫点的日历格子时弹出）
  const [previewStocks, setPreviewStocks] = useState<Array<{code: string; name: string}>>([]);
  const [showStockPreview, setShowStockPreview] = useState(false);

  // ── 视角切换（管理员/创建者可切换到其他成员视角）──
  const [viewAsUserId, setViewAsUserId] = useState<number | null>(() => viewAsUserIdFromUrl);
  const viewAsMember = viewAsUserId ? (membersData || []).find((member: any) => member.userId === viewAsUserId) : null;
  // auth.me/user 是有效成员视角，不能用来判断真实资金操作者。目标只进入缓存键和资金操作。
  const marginTargetUserId = Number(viewAsUserId ?? user?.id ?? 0);
  const marginActorPermission = trpc.ledger.getLedger37MarginActor.useQuery(
    { ledgerId: 37, targetUserId: marginTargetUserId },
    {
      enabled: ledgerId === 37 && Number.isInteger(marginTargetUserId) && marginTargetUserId > 0,
      staleTime: 0, gcTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true,
    },
  );
  // 同一目标的后台刷新沿用已核验权限，不卸载/重建押金按钮；首次加载、失败或无权限仍隐藏。
  const canManageMargins = ledgerId === 37 && marginActorPermission.isFetchedAfterMount
    && !marginActorPermission.error
    && marginActorPermission.data?.canManageMargins === true
    && marginActorPermission.data.operator?.id === 870413 && canManageLedger37;
  // 管理员维护端仍需完整看到暂停后的后续录入，以便更正或重启；普通成员及管理员代看
  // 普通成员时，只能看到暂停日（最后结算日）及以前的数据。
  const isMemberFacingLedgerView = !canEdit || Boolean(viewAsMember && viewAsMember.role === 'member');
  // 普通成员及管理员代入普通成员时，日历不应暴露单日资金/维护快览；仅管理员自身或代入管理角色时保留它。
  const canOpenCalendarDayDetail = canEdit && (!viewAsMember || viewAsMember.role === 'owner' || viewAsMember.role === 'admin');
  // 胡大叔（JiamG）超级管理员专属：仅本人在37号账本首页可见利息与保证金快捷入口。
  const isJiamGSuperAdmin = canManageLedger37 && !viewAsUserId;
  const [showViewAsPicker, setShowViewAsPicker] = useState(false);
  const [viewAsSearch, setViewAsSearch] = useState('');
  const trpcUtils = trpc.useUtils();
  const queryClient = useQueryClient();

  const handleSwitchView = (userId: number | null) => {
    // 请求头决定有效身份；切换前取消旧请求，新身份使用独立缓存键，绝不沿用旧人数据。
    void queryClient.cancelQueries({ queryKey: ['ledger-aa-stock', ledgerId] });
    void queryClient.cancelQueries({ queryKey: getQueryKey(trpc.ledger.getMyOrdinaryTagReturnValuations, { ledgerId: 37 }, 'query') });
    setViewAsUserId(userId);
    setShowViewAsPicker(false);
    setViewAsSearch('');
    // 同步 sessionStorage，使后端身份代入（x-view-as-user-id 请求头）生效
    if (userId) {
      sessionStorage.setItem('view-as-user-id', String(userId));
    } else {
      sessionStorage.removeItem('view-as-user-id');
    }
    // 与52号账本一致，把当前成员视角写入URL。这样钱包及其明细页的刷新、返回均能
    // 恢复到同一个成员，而不会在组件卸载时丢失身份上下文。
    const nextParams = new URLSearchParams(window.location.search);
    if (userId) {
      nextParams.set('viewAs', String(userId));
    } else {
      nextParams.delete('viewAs');
    }
    const nextQuery = nextParams.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`);
    // 刷新所有查询，使视角切换立即生效（包括 transactionsData、initialBalancesData 等）
    trpcUtils.invalidate();
    // 同时触发父组件的 refetch，确保 transactionsData 切换到被观察用户的数据
    if (refetchTransactions) refetchTransactions();
  };

  // 同步 previewImages/previewImageIndex 到 ref（供原生事件闭包使用）
  previewImagesRef.current = previewImages;
  previewIndexRef.current = previewImageIndex;

  // 图片预览弹窗：用原生事件绑定，完全避开 React 合成事件的 passive 限制
  useEffect(() => {
    if (!showImagePreview) return;
    const el = imgContainerRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        imgPinchRef.current = { dist: Math.hypot(dx, dy) };
        imgLastTouchRef.current = null;
        imgSwipeStartRef.current = null;
      } else if (e.touches.length === 1) {
        const pt = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        if (imgScaleRef.current > 1) {
          imgLastTouchRef.current = pt;
          imgSwipeStartRef.current = null;
        } else {
          imgSwipeStartRef.current = pt;
          imgLastTouchRef.current = null;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length === 2 && imgPinchRef.current) {
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        const newDist = Math.hypot(dx, dy);
        const ratio = newDist / imgPinchRef.current.dist;
        const newScale = Math.min(5, Math.max(1, imgScaleRef.current * ratio));
        imgScaleRef.current = newScale;
        setImgScale(newScale);
        imgPinchRef.current.dist = newDist;
      } else if (e.touches.length === 1 && imgLastTouchRef.current && imgScaleRef.current > 1) {
        const dx = e.touches[0].clientX - imgLastTouchRef.current.x;
        const dy = e.touches[0].clientY - imgLastTouchRef.current.y;
        imgTxRef.current += dx;
        imgTyRef.current += dy;
        setImgTranslateX(imgTxRef.current);
        setImgTranslateY(imgTyRef.current);
        imgLastTouchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      imgPinchRef.current = null;
      imgLastTouchRef.current = null;
      if (imgScaleRef.current < 1) {
        imgScaleRef.current = 1; imgTxRef.current = 0; imgTyRef.current = 0;
        setImgScale(1); setImgTranslateX(0); setImgTranslateY(0);
      }
      if (imgScaleRef.current <= 1 && imgSwipeStartRef.current && e.changedTouches.length > 0) {
        const dx = e.changedTouches[0].clientX - imgSwipeStartRef.current.x;
        const dy = e.changedTouches[0].clientY - imgSwipeStartRef.current.y;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
          const imgs = previewImagesRef.current;
          const cur = previewIndexRef.current;
          if (dx < 0 && cur < imgs.length - 1) {
            previewIndexRef.current = cur + 1;
            setPreviewImageIndex(cur + 1);
            imgScaleRef.current = 1; imgTxRef.current = 0; imgTyRef.current = 0;
            setImgScale(1); setImgTranslateX(0); setImgTranslateY(0);
          } else if (dx > 0 && cur > 0) {
            previewIndexRef.current = cur - 1;
            setPreviewImageIndex(cur - 1);
            imgScaleRef.current = 1; imgTxRef.current = 0; imgTyRef.current = 0;
            setImgScale(1); setImgTranslateX(0); setImgTranslateY(0);
          }
        }
        imgSwipeStartRef.current = null;
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [showImagePreview]);

  // selectedTagId 变化时同步到 sessionStorage
  useEffect(() => {
    if (selectedTagId !== null) {
      sessionStorage.setItem(sessionKey, String(selectedTagId));
    }
  }, [selectedTagId, sessionKey]);

  // 获取分红汇总数据
  const { data: dividendSummaryData } = trpc.getDividendSummary.useQuery(
    { ledgerId, viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId }
  );
  const dividendByTag: Record<string, number> = dividendSummaryData?.byTag ?? {};

  // 获取账本一级分类（标签）
  const { data: rawCategories } = trpc.ledger.getCategories.useQuery(
    { ledgerId, parentId: null },
    { enabled: !!ledgerId }
  );
  // 获取初始金额（支持视角切换：管理员可查他人数据）
  const { data: initialBalancesData } = trpc.ledger.getMyInitialBalances.useQuery(
    { ledgerId, viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId, staleTime: 0, gcTime: 0, refetchOnMount: 'always', placeholderData: undefined }
  );
  // 三类暂停严格分层：利息与标签保证金为标签级状态；初始保证金暂停只属于当前用户。
  // 首页标签序号的红/蓝与分组只使用当前用户的初始保证金暂停，不受标签级状态影响。
  const getMemberInitialPauseState = (tagName: string) => {
    const balances = (initialBalancesData?.balances ?? {}) as Record<string, unknown>;
    const rawHistory = balances[`${tagName}__pauseHistory`];
    if (rawHistory) {
      try {
        const history = JSON.parse(String(rawHistory)) as Array<{ pauseDate?: string; resumeDate?: string }>;
        const last = history[history.length - 1];
        if (last?.pauseDate && !last.resumeDate) {
          return { isPaused: true, pauseDate: String(last.pauseDate) };
        }
      } catch { /* 保留旧 pauseDate 兼容路径 */ }
    }
    const legacyPauseDate = balances[`${tagName}__pauseDate`];
    return legacyPauseDate
      ? { isPaused: true, pauseDate: String(legacyPauseDate) }
      : { isPaused: false, pauseDate: null };
  };
  // 股票标签没有“初始金额”。普通成员（以及创建者切换到成员观察视角）
  // 仅在至少获得一笔股票份额且到达该份额开始日期后，才会在首页和标签下拉中看到它。
  // 概览、日历及走势统一隔离：仅胡大叔本人看总盘，其余按个人获配批次核算。
  const canViewLedger37StockTotal = canManageLedger37 && !viewAsUserId;
  const stockParticipantView = ledgerId === 37 && !canViewLedger37StockTotal;
  const r1PresentationScope = ledgerId === 37;
  const r1Presentation = useLedger37PresentationContext({ ledgerId, search, effectiveUserId: marginTargetUserId > 0 ? marginTargetUserId : undefined, authUserId: user?.id, inheritedPresentation });
  const r1PresentationQuery = r1Presentation.contextQuery;
  const r1ShowsAi = r1PresentationScope && Boolean(r1PresentationQuery.data?.aiEnabled) && !r1PresentationQuery.data?.canManage;
  // 此接口依赖 x-view-as-user-id 而非 input。独立身份键仅用于前端缓存，
  // 请求仍调用原有只读接口，不需要后端接受额外字段。
  const stockTagOverviewQuery = useQuery({
    queryKey: ['ledger-aa-stock', ledgerId, marginTargetUserId, viewAsUserId, 'overview'],
    queryFn: ({ signal }) => trpcUtils.client.ledger.getMyStockTagOverview.query({ ledgerId: 37 }, { signal }),
    enabled: ledgerId === 37 && marginTargetUserId > 0,
    staleTime: 0, gcTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true,
    placeholderData: undefined,
  });
  const stockTagOverview = (stockTagOverviewQuery.data || []) as any[];
  const stockTagOverviewById = useMemo(
    () => new Map(stockTagOverview.map((item: any) => [Number(item.categoryId), item])),
    [stockTagOverview],
  );
  // 观察账户与真实份额完全分离；viewAsUserId 同时进入查询键，避免代看切换复用他人缓存。
  const canShowStockObservationAccount = ledgerId === 37 && (!canEdit || Boolean(viewAsUserId));
  const stockTagObservationOverviewQuery = (trpc as any).ledger.getMyStockTagObservationOverview.useQuery(
    { ledgerId: 37, viewAsUserId: viewAsUserId ?? undefined },
    { enabled: canShowStockObservationAccount, staleTime: 60_000, refetchOnWindowFocus: false },
  );
  const stockObservationCategories = useMemo(() => {
    const data = stockTagObservationOverviewQuery.data as any;
    const items = data?.categories ?? data;
    if (!Array.isArray(items)) return [];
    return items.map((item: any) => ({
      categoryId: Number(item?.categoryId),
      categoryName: String(item?.categoryName ?? '').trim(),
      holdingCount: Number(item?.holdingCount ?? (Array.isArray(item?.holdings) ? item.holdings.length : 0)),
    })).filter((item) => Number.isInteger(item.categoryId) && item.categoryId > 0
      && item.categoryName && Number.isFinite(item.holdingCount) && item.holdingCount > 0);
  }, [stockTagObservationOverviewQuery.data]);
  // 过滤掉全局默认分类（如「购物」），只保留手动创建的标签
  const allCategories = useMemo(() => {
    if (!rawCategories) return [];
    return rawCategories.filter((c: any) => !c.isDefault);
  }, [rawCategories]);

  // 根据 initialBalancesData 中的 visible 字段，过滤掉对当前用户隐藏的标签
  // 注意：initialBalancesData 未加载完成时返回空数组，防止隐藏标签在加载期间闪现在下拉框中
  const categories = useMemo(() => {
    if (!initialBalancesData) return []; // 数据未加载完，先返回空，防止隐藏标签闪现
    const balances = initialBalancesData.balances ?? {};
    // 新成员使用默认关闭标记；旧成员仍保留原默认值，显式开关优先。
    return allCategories.filter((c: any) => {
      if (!readTagVisible(balances, c.name)) return false;
      if (stockParticipantView && c.accountingMode === 'stock_portfolio') {
        // 查询尚未返回时先不展示，避免未授权股票标签闪现。
        return stockTagOverviewQuery.data !== undefined && stockTagOverviewById.has(Number(c.id));
      }
      return true;
    });
  }, [allCategories, initialBalancesData, stockParticipantView, stockTagOverviewQuery.data, stockTagOverviewById]);

  // 单次批量查询：完整历史由服务端结算，不用 limit2000/limit200 的本地记录补算。
  // AI raw 页仍受原 presentation gate 控制；当前可见成员加载后才允许请求。
  const ordinaryDownsideQueryEnabled = ledgerId === 37 && Number(user?.id) > 0 && marginTargetUserId > 0
    && Boolean(initialBalancesData && rawCategories && r1PresentationQuery.data)
    && !r1PresentationQuery.isError && !r1ShowsAi
    && categories.some((category: any) => category.accountingMode !== 'stock_portfolio');
  const ordinaryDownsideIdentity = JSON.stringify([ledgerId, Number(user?.id ?? 0), marginTargetUserId, viewAsUserId]);
  const ordinaryDownsideIdentityRef = useRef(ordinaryDownsideIdentity);
  ordinaryDownsideIdentityRef.current = ordinaryDownsideIdentity;
  const ordinaryDownsideQuery = useQuery<OrdinaryDownsideResponse>({
    queryKey: ordinaryDownsideIdentityQueryKey(
      getQueryKey(trpc.ledger.getMyOrdinaryTagReturnValuations, { ledgerId: 37 }, 'query'),
      Number(user?.id ?? 0), marginTargetUserId, viewAsUserId,
    ),
    queryFn: ({ signal }) => {
      if (signal.aborted || ordinaryDownsideIdentityRef.current !== ordinaryDownsideIdentity) throw new Error('普通标签视角已切换');
      return trpcUtils.client.ledger.getMyOrdinaryTagReturnValuations.query({ ledgerId: 37 }, { signal });
    },
    enabled: ordinaryDownsideQueryEnabled,
    staleTime: 0, gcTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true, placeholderData: undefined,
  });
  const ordinaryDownsideById = useMemo(() => buildOrdinaryDownsideScopes(
    ledgerId, categories, ordinaryDownsideQueryEnabled ? ordinaryDownsideQuery.data : undefined,
    (tagName, date) => !isMemberFacingLedgerView || !isDateInTagPausePeriod(date,
      readTagPauseHistory(initialBalancesData?.balances as Record<string, unknown> | undefined, tagName)),
    ordinaryDownsideQueryEnabled && ordinaryDownsideQuery.data === undefined,
  ), [ledgerId, categories, ordinaryDownsideQueryEnabled, ordinaryDownsideQuery.data, initialBalancesData, isMemberFacingLedgerView]);
  // 明细与合计独立：普通标签展示原始回报，计入结果仍只来自完整服务端估值。
  const ordinaryRawDisplayById = useMemo(() => {
    const today = getBeijingLedgerRecordToday();
    return new Map(Array.from(ordinaryDownsideById, ([id, scope]) => [id, buildOrdinaryRawDisplayScope(scope, today)]));
  }, [ordinaryDownsideById]);

  // 首页最早预加载位置：只等分类 + 当前成员 visible，不等个人收益概览遍历，
  // 也不等选中 R1/打开日历。服务端继续核验 eligible；无权预取静默失败不重试。
  const stockCalendarPrefetchCategoryIds = useMemo(() => {
    if (ledgerId !== 37 || !canViewLedger37StockTotal || !initialBalancesData || r1ShowsAi || !r1PresentationQuery.data || r1PresentationQuery.isError) return [];
    return allCategories.filter((category: any) => category.accountingMode === 'stock_portfolio'
      && readTagVisible(initialBalancesData.balances ?? {}, category.name))
      .map((category: any) => Number(category.id));
  }, [ledgerId, canViewLedger37StockTotal, allCategories, initialBalancesData, r1ShowsAi, r1PresentationQuery.data, r1PresentationQuery.isError]);
  const stockCalendarIdentityKey = JSON.stringify([ledgerId, Number(user?.id ?? 0), marginTargetUserId, viewAsUserId]);
  const stockCalendarIdentityRef = useRef(stockCalendarIdentityKey);
  stockCalendarIdentityRef.current = stockCalendarIdentityKey;
  const stockCalendarOptionsFor = useCallback((categoryId: number) => stockCalendarQueryOptions(
    { ledgerId, userId: Number(user?.id ?? 0), targetUserId: marginTargetUserId, viewAsUserId },
    categoryId,
    (input, signal) => {
      // 请求头由全局当前视角决定，旧身份定时器/请求不能进入新视角的授权缓存。
      if (signal.aborted || stockCalendarIdentityRef.current !== stockCalendarIdentityKey) {
        throw new Error('股票日历视角已切换');
      }
      return ledgerId === 37
        ? trpcUtils.client.ledger.getStockTagCalendar.query(input, { signal })
        : trpcUtils.client.ledger.getStockTagDailySnapshots.query(input, { signal });
    },
  ), [ledgerId, user?.id, marginTargetUserId, viewAsUserId, stockCalendarIdentityKey, trpcUtils.client]);
  useEffect(() => {
    if (ledgerId !== 37 || !Number(user?.id) || marginTargetUserId <= 0 || !stockCalendarPrefetchCategoryIds.length) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let version = stockCalendarExpectedVersion();
    let cryptoVersion = stockCalendarExpectedVersion(new Date(), true);
    const hasCryptoCalendar = () => stockCalendarPrefetchCategoryIds.some((categoryId) =>
      stockCalendarUsesCryptoPolicy(queryClient.getQueryState(stockCalendarOptionsFor(categoryId).queryKey)?.data));
    let watchingCrypto = hasCryptoCalendar();
    const prefetch = (categoryId: number) => {
      const options = stockCalendarOptionsFor(categoryId);
      const state = queryClient.getQueryState(options.queryKey);
      // 不反复预取无权标签；选择页/手动刷新仍可以明确发起真实请求。
      if (stockCalendarPrefetchBlocked(state?.error)) return;
      void queryClient.prefetchQuery(options).then(() => {
        if (disposed || stockCalendarIdentityRef.current !== stockCalendarIdentityKey) return;
        if (!watchingCrypto && hasCryptoCalendar()) {
          watchingCrypto = true;
          clearTimeout(timer);
          schedule();
        }
      });
    };
    stockCalendarPrefetchCategoryIds.forEach(prefetch);
    const schedule = () => {
      timer = setTimeout(() => {
        if (disposed || stockCalendarIdentityRef.current !== stockCalendarIdentityKey) return;
        const now = new Date();
        const nextVersion = stockCalendarExpectedVersion(now);
        const nextCryptoVersion = stockCalendarExpectedVersion(now, true);
        const crossedBoundary = nextVersion !== version;
        const crossedCryptoBoundary = nextCryptoVersion !== cryptoVersion;
        version = nextVersion;
        cryptoVersion = nextCryptoVersion;
        let refreshCryptoOverview = false;
        for (const categoryId of stockCalendarPrefetchCategoryIds) {
          const options = stockCalendarOptionsFor(categoryId);
          const state = queryClient.getQueryState(options.queryKey);
          if (stockCalendarPrefetchBlocked(state?.error)) continue;
          const isCrypto = stockCalendarUsesCryptoPolicy(state?.data);
          if ((isCrypto ? crossedCryptoBoundary : crossedBoundary) || (stockCalendarRetryWindowFor(state?.data, now)
            && !stockCalendarHasExpectedClose(state?.data, now))) {
            // 保留历史数组，仅标记旧版本失效；预取和选中标签使用同 key/fn，自动去重。
            void queryClient.invalidateQueries({ queryKey: options.queryKey, exact: true, refetchType: 'none' });
            prefetch(categoryId);
            if (isCrypto) refreshCryptoOverview = true;
          }
        }
        if (refreshCryptoOverview) void stockTagOverviewQuery.refetch();
        schedule();
      }, millisecondsUntilStockCalendarWake(new Date(), watchingCrypto));
    };
    schedule();
    return () => { disposed = true; clearTimeout(timer); };
  }, [ledgerId, user?.id, marginTargetUserId, stockCalendarPrefetchCategoryIds, stockCalendarOptionsFor, stockCalendarIdentityKey, queryClient, stockTagOverviewQuery.refetch]);

  // 如果当前选中的标签已被隐藏，切换到全部模式
  useEffect(() => {
    if (!initialBalancesData || !rawCategories) return;
    // 分类尚未完成可见性计算时不要把深链接里的 categoryId 清空。
    if (!categories.length) return;
    if (ledgerId === 37 && (stockTagOverviewQuery.isPending || stockTagOverviewQuery.error)) return;
    if (selectedTagId !== null) {
      // 37 号账本的深链接以股票概览为准：分类可见性可能晚一拍才补齐，
      // 但概览已经返回的标签不应被提前清空。
      const stillVisible = categories.find((c: any) => c.id === selectedTagId)
        || (ledgerId === 37 && stockTagOverview.some((item: any) => Number(item.categoryId) === selectedTagId));
      if (!stillVisible) setSelectedTagId(null);
    }
  }, [categories, initialBalancesData, rawCategories, selectedTagId, ledgerId, stockTagOverview, stockTagOverviewQuery.isPending, stockTagOverviewQuery.error]);

  // 普通标签的日历由父层一次性交易记录筛选而来。切换标签时主动重拉，避免首屏
  // 仍短暂使用上一个标签加载期的记录，必须切换月份才触发下一次渲染的问题。
  useEffect(() => {
    if (selectedTagId === null) return;
    void refetchTransactions();
  }, [selectedTagId, refetchTransactions]);

  // 非37账本沿用管理员默认标签；37委派管理员与普通成员保持相同首页。
  useEffect(() => {
    if (ledgerId !== 37 && userRole === 'admin' && categories.length > 0 && selectedTagId === null) {
      const yhTag = categories.find((c: any) => c.name === 'YH');
      if (yhTag) setSelectedTagId(yhTag.id);
    }
  }, [ledgerId, userRole, categories]);

  // 当前选中的标签名
  const selectedTag = useMemo(() => {
    if (!selectedTagId || !categories) return null;
    return categories.find((c: any) => c.id === selectedTagId) || null;
  }, [selectedTagId, categories]);;
  const selectedOrdinaryDownside = ordinaryRawDisplayById.get(Number(selectedTagId));
  const [ordinaryPnlDetail, setOrdinaryPnlDetail] = useState<OrdinaryDownsideScope | null>(null);
  useEffect(() => { setOrdinaryPnlDetail(null); setDailyPnlDetail(null); }, [ordinaryDownsideIdentity]);
  // 日历独立识别已选股票标签，不让个人概览的加载/错误阻断总盘只读查询；
  // 下拉可见性和个人概览仍用原 categories，接口负责核验标签可见权限。
  const selectedStockCalendarTag = selectedTag ?? (ledgerId === 37
    ? allCategories.find((category: any) => category.id === selectedTagId) : null);
  const isSelectedStockPortfolio = selectedStockCalendarTag?.accountingMode === 'stock_portfolio';
  // 普通标签通常围绕固定本金看账户值；股票持仓会持续新增或减少份额，
  // 因此切换到这类标签时默认展示剔除份额变化后的“日”收益。
  useEffect(() => {
    setCalendarMode(isSelectedStockPortfolio ? 'daily' : 'balance');
  }, [selectedTagId, isSelectedStockPortfolio]);
  // 仅真实owner看总盘；成员、普通admin和代看复用个人日结，不按当前占比估算历史。
  const selectedStockOverview = stockTagOverviewById.get(Number(selectedTagId));
  const selectedStockCalendarScope = ledgerId === 37
    ? canViewLedger37StockTotal ? 'total' : stockCalendarScope(
      Boolean(selectedStockOverview), false, stockTagOverviewQuery.data !== undefined)
    : stockCalendarScope(Boolean(selectedStockOverview), !stockParticipantView, true);
  const stockCalendarScopeLabel = selectedStockCalendarScope === 'total' ? '标签总盘' : '个人日结';
  const stockCalendarSnapshotsQuery = useQuery({
    ...stockCalendarOptionsFor(selectedTagId || 0),
    enabled: Boolean(isSelectedStockPortfolio && selectedStockCalendarScope === 'total' && selectedTagId
      && (!r1PresentationScope || (r1PresentationQuery.data && !r1ShowsAi && !r1PresentationQuery.isError))),
  });
  const stockCalendarPoints = useMemo(() => {
    if (!isSelectedStockPortfolio || !selectedTagId) return [];
    // 仅总盘不受当前用户的获配开始日、暂停历史或结束日裁剪。
    if (ledgerId === 37 && selectedStockCalendarScope === 'total') return normalizeStockCalendarPoints(
      (stockCalendarSnapshotsQuery.data || []) as any[], 'total', getPrevStockTradingDay);
    const selectedStockPauseHistory = readTagPauseHistory(
      initialBalancesData?.balances as Record<string, unknown> | undefined,
      selectedTag?.name ?? '',
    );
    const isVisibleToMember = (date: string) => !isMemberFacingLedgerView
      || !isDateInTagPausePeriod(date, selectedStockPauseHistory);
    const points = selectedStockCalendarScope === 'member'
      ? normalizeStockCalendarPoints(selectedStockOverview?.points || [], 'member', getPrevStockTradingDay)
      : selectedStockCalendarScope === 'total'
        ? normalizeStockCalendarPoints((stockCalendarSnapshotsQuery.data || []) as any[], 'total', getPrevStockTradingDay)
        : [];
    return points.filter((point) => isVisibleToMember(point.date));
  }, [ledgerId, isSelectedStockPortfolio, selectedTagId, selectedStockCalendarScope, selectedStockOverview, stockCalendarSnapshotsQuery.data, initialBalancesData, selectedTag, isMemberFacingLedgerView]);
  const stockCalendarPointByDate = useMemo(
    () => new Map(stockCalendarPoints.map((point) => [point.date, point])),
    [stockCalendarPoints],
  );
  // 不因首次 showStockPortfolio=false 重拉。维护页没有 onSaved 回调，监听成功
  // mutation 标记实际保存；prev ref 仅在维护页 -> 首页的真实返回时重验。
  const stockPortfolioPreviousRef = useRef(showStockPortfolio);
  const stockPortfolioSavedRef = useRef(false);
  useEffect(() => {
    if (!showStockPortfolio || selectedStockObservationTag) return;
    stockPortfolioSavedRef.current = false;
    return queryClient.getMutationCache().subscribe((event) => {
      const mutation = event.mutation;
      const key = mutation?.options.mutationKey?.[0];
      const variables = mutation?.state.variables as { ledgerId?: number; categoryId?: number } | undefined;
      if (event.type === 'updated' && event.action.type === 'success' && Array.isArray(key)
        && key[0] === 'ledger' && ['correctStockTagEvent', 'updateStockTagLotNote'].includes(String(key[1]))
        && variables?.ledgerId === ledgerId && variables.categoryId === selectedTagId) {
        stockPortfolioSavedRef.current = true;
      }
    });
  }, [showStockPortfolio, selectedStockObservationTag, ledgerId, selectedTagId, queryClient]);
  useEffect(() => {
    const returnedFromMaintenance = stockPortfolioPreviousRef.current && !showStockPortfolio;
    stockPortfolioPreviousRef.current = showStockPortfolio;
    if (!returnedFromMaintenance || !stockPortfolioSavedRef.current) return;
    stockPortfolioSavedRef.current = false;
    if (isSelectedStockPortfolio && selectedTagId && selectedStockCalendarScope === 'total') {
      void stockCalendarSnapshotsQuery.refetch();
    }
  }, [isSelectedStockPortfolio, selectedTagId, selectedStockCalendarScope, showStockPortfolio, stockCalendarSnapshotsQuery.refetch]);
  const stockCalendarLoading = selectedStockCalendarScope === 'loading'
    ? stockTagOverviewQuery.isPending
    : selectedStockCalendarScope === 'total' && stockCalendarSnapshotsQuery.isPending;
  const stockCalendarFetching = selectedStockCalendarScope === 'member' || selectedStockCalendarScope === 'loading'
    ? stockTagOverviewQuery.isFetching : stockCalendarSnapshotsQuery.isFetching;
  const stockCalendarError = selectedStockCalendarScope === 'total'
    ? stockCalendarSnapshotsQuery.error : stockTagOverviewQuery.error;
  const refreshLedgerView = () => {
    void trpcUtils.invalidate();
    void refetchTransactions();
    if (ordinaryDownsideQueryEnabled) void ordinaryDownsideQuery.refetch();
    if (ledgerId === 37) void stockTagOverviewQuery.refetch();
    if (isSelectedStockPortfolio && selectedStockCalendarScope === 'total') void stockCalendarSnapshotsQuery.refetch();
  };
  // 获取当前选中标签的配置（暂停日期、结束日期等）——从 initialBalancesData 读取（用户×标签维度）
  const selectedTagName = selectedTag?.name ?? null;
  // 暂停日期和结束日期从当前用户的 initialBalancesData 中读取（tagName__pauseDate / tagName__endDate）
  const selectedTagPauseDate: string | null = useMemo(() => {
    if (!selectedTagName || !initialBalancesData?.balances) return null;
    return (initialBalancesData.balances as any)[`${selectedTagName}__pauseDate`] ?? null;
  }, [selectedTagName, initialBalancesData]);
  // 多次暂停/重启历史（兑容旧 pauseDate）
  const selectedTagPauseHistory = useMemo(
    () => readTagPauseHistory(initialBalancesData?.balances as Record<string, unknown> | undefined, selectedTagName ?? ''),
    [selectedTagName, initialBalancesData],
  );
  const selectedTagEndDate: string | null = useMemo(() => {
    if (!selectedTagName || !initialBalancesData?.balances) return null;
    return (initialBalancesData.balances as any)[`${selectedTagName}__endDate`] ?? null;
  }, [selectedTagName, initialBalancesData]);

  // ===== 本金变动历史查询（用于初始金额旁感叹号弹窗） =====
  const [showCapitalHistory, setShowCapitalHistory] = useState(false);
  const [showWithdrawHistory, setShowWithdrawHistory] = useState(false);
  const [showPnlExplain, setShowPnlExplain] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showPersonalMemos, setShowPersonalMemos] = useState(false);
  const [memoTab, setMemoTab] = useState<MemoVisibility>('private');
  const [memoComposerOpen, setMemoComposerOpen] = useState(false);
  const [memoEditingId, setMemoEditingId] = useState<number | null>(null);
  const [memoComposerVisibility, setMemoComposerVisibility] = useState<MemoVisibility>('private');
  const [memoDraft, setMemoDraft] = useState('');
  const [showAllModeHelp, setShowAllModeHelp] = useState<'value' | 'pnl' | 'margin' | null>(null);
  const [showActiveMarginSummary, setShowActiveMarginSummary] = useState(false);
  // 概览表格盘价总和：用 ref 存储，在概览渲染时赋值，弹窗直接读取
  const overviewTotalPnlRef = useRef<number | null>(null);

  const personalMemosQuery = (trpc as any).ledger.getPersonalMemos.useQuery(
    { ledgerId, visibility: memoTab },
    { enabled: Boolean(ledgerId && showPersonalMemos) },
  );
  const personalMemoCountsQuery = (trpc as any).ledger.getPersonalMemoCounts.useQuery(
    { ledgerId },
    { enabled: Boolean(ledgerId && showPersonalMemos) },
  );
  const personalMemos = (personalMemosQuery.data ?? []) as PersonalMemo[];
  const memoCounts = {
    private: Number(personalMemoCountsQuery.data?.private) || 0,
    shared: Number(personalMemoCountsQuery.data?.shared) || 0,
  } as Record<MemoVisibility, number>;
  const refreshPersonalMemos = () => Promise.all([
    (trpcUtils as any).ledger.getPersonalMemos.invalidate({ ledgerId, visibility: memoTab }),
    (trpcUtils as any).ledger.getPersonalMemoCounts.invalidate({ ledgerId }),
  ]);
  const createPersonalMemoMutation = (trpc as any).ledger.createPersonalMemo.useMutation({
    onSuccess: () => {
      setMemoDraft('');
      setMemoEditingId(null);
      setMemoComposerOpen(false);
      void refreshPersonalMemos();
    },
    onError: (error: any) => alert(error?.message || '保存备忘失败，请稍后重试'),
  });
  const updatePersonalMemoMutation = (trpc as any).ledger.updatePersonalMemo.useMutation({
    onSuccess: () => {
      setMemoDraft('');
      setMemoEditingId(null);
      setMemoComposerOpen(false);
      void refreshPersonalMemos();
    },
    onError: (error: any) => alert(error?.message || '更新备忘失败，请稍后重试'),
  });
  const deletePersonalMemoMutation = (trpc as any).ledger.deletePersonalMemo.useMutation({
    onSuccess: () => {
      setMemoDraft('');
      setMemoEditingId(null);
      setMemoComposerOpen(false);
      void refreshPersonalMemos();
    },
    onError: (error: any) => alert(error?.message || '删除备忘失败，请稍后重试'),
  });

  // 客户端查看备注
  // 分红备注按标签维度：记录当前查看的标签名
  const [dividendNoteTag, setDividendNoteTag] = useState<string | null>(null);
  const [marginNoteTag, setMarginNoteTag] = useState<string | null>(null);

  // 分红明细弹窗：使用 getDividendRecords 获取分红日志记录
  const { data: dividendRecordsData } = trpc.getDividendRecords.useQuery(
    { ledgerId, viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId && (!!dividendNoteTag || calendarDateDetail?.scope === 'tag') }
  );
  // 按标签过滤当前弹窗的分红记录
  const currentDividendRecords = (dividendRecordsData?.records ?? []).filter((r: any) => r.tag_name === dividendNoteTag);

  const { data: dividendNotesData } = trpc.getAdminNotes.useQuery(
    { ledgerId, type: 'dividend' as const, tagName: dividendNoteTag ?? '', viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId && !!dividendNoteTag }
  );
  const { data: marginNotesData } = trpc.getAdminNotes.useQuery(
    { ledgerId, type: 'margin' as const, tagName: marginNoteTag ?? '', viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId && !!marginNoteTag }
  );
  // 押金明细优先读取新版每笔 notes；旧版按标签备注在尚未管理员保存迁移前，
  // 只作为第一笔押金的历史备注显示，避免错配到后续新增押金。
  const currentMarginDetailEntries = useMemo<ResolvedMarginEntry[]>(() => {
    if (!marginNoteTag || !initialBalancesData?.balances) return [];
    const entries = resolveMarginEntries(
      initialBalancesData.balances as Record<string, any>,
      marginNoteTag,
      aaCryptoPrices,
      (initialBalancesData as any).updatedAt,
    );
    const legacyNotes: MarginNote[] = ((marginNotesData?.notes ?? []) as any[])
      .map((note) => ({
        id: `legacy_note_${note.id}`,
        content: String(note.content ?? ''),
        createdAt: String(note.created_at ?? ''),
      }))
      .filter((note) => note.content !== '')
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    if (legacyNotes.length === 0) return entries;
    const firstEntry = entries[0] ?? { id: `legacy_${marginNoteTag}_0`, coin: 'CNY', amount: 0, createdAt: '', notes: [], cnyValue: 0 };
    const knownNoteIds = new Set((firstEntry.notes ?? []).map((note) => note.id));
    return [{ ...firstEntry, notes: [...(firstEntry.notes ?? []), ...legacyNotes.filter((note) => !knownNoteIds.has(note.id))] }, ...entries.slice(1)];
  }, [marginNoteTag, initialBalancesData, aaCryptoPrices, marginNotesData]);
  // 各标签备注数量（用于在分红/押金旁显示条数）
  const { data: dividendNoteCountsData } = trpc.getAdminNoteCounts.useQuery(
    { ledgerId, type: 'dividend' as const, viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId }
  );
  const dividendNoteCounts = (dividendNoteCountsData?.counts ?? {}) as Record<string, number>;
  const { data: marginNoteCountsData } = trpc.getAdminNoteCounts.useQuery(
    { ledgerId, type: 'margin' as const, viewAsUserId: viewAsUserId ?? undefined },
    { enabled: !!ledgerId }
  );
  const marginNoteCounts = (marginNoteCountsData?.counts ?? {}) as Record<string, number>;
  const { data: capitalTransferData } = trpc.ledger.getTransactions.useQuery(
    { ledgerId, type: 'transfer' as any, categoryId: selectedTagId ?? undefined, limit: 200 },
    { enabled: !!ledgerId && !!selectedTagId }
  );
  // 筛选本金变动记录（description 以 capital_ 开头）
  const capitalHistory = useMemo(() => {
    const records: any[] = [];
    (capitalTransferData as any[] || []).forEach((group: any) => {
      group.records?.forEach((r: any) => {
        if (r.description?.startsWith('capital_')) {
          const recordDate = String(r.recordDate || group.date || '');
          if (isMemberFacingLedgerView && isDateInTagPausePeriod(recordDate, selectedTagPauseHistory)) return;
          // 如果记录本身没有 recordDate，从外层分组的 date 字段补充
          records.push({ ...r, recordDate });
        }
      });
    });
    return records.sort((a: any, b: any) => (a.recordDate || '').localeCompare(b.recordDate || ''));
  }, [capitalTransferData, isMemberFacingLedgerView, selectedTagPauseHistory]);

  // 筛选提现记录（非 capital_ 开头的 transfer 记录）—— 带日期列表
  const withdrawRecords = useMemo(() => {
    const records: { date: string; amount: number }[] = [];
    (capitalTransferData as any[] || []).forEach((group: any) => {
      group.records?.forEach((r: any) => {
        if (!r.description?.startsWith('capital_') && r.type === 'transfer') {
          const date = String(r.recordDate || group.date || '');
          if (isMemberFacingLedgerView && isDateInTagPausePeriod(date, selectedTagPauseHistory)) return;
          records.push({ date, amount: Number(r.amount) || 0 });
        }
      });
    });
    return records.sort((a, b) => a.date.localeCompare(b.date));
  }, [capitalTransferData, isMemberFacingLedgerView, selectedTagPauseHistory]);
  // 总提现金额（兼容旧引用）
  const totalWithdraw = useMemo(() => withdrawRecords.reduce((s, r) => s + r.amount, 0), [withdrawRecords]);

  // 当前用户的交易数据
  const activeMemberTransactions = useMemo(() => {
    const balances = initialBalancesData?.balances as Record<string, unknown> | undefined;
    // 过滤掉 income=0 且 expense=0 的无效记录，并排除 transfer 类型记录（提现/本金变动不显示在日历上）。
    // 普通成员还必须在数据源层剔除每个标签暂停区间后的记录，保证日历、走势、概览都不会露出。
    return (transactionsData || []).map((day) => {
      const visibleRecords = (day.records || []).filter((record: any) => {
        if (record.type === 'transfer') return false;
        if (!isMemberFacingLedgerView || !record.category) return true;
        return !isDateInTagPausePeriod(
          String(day.date || record.recordDate || ''),
          readTagPauseHistory(balances, String(record.category)),
        );
      });
      let income = 0;
      let expense = 0;
      visibleRecords.forEach((record: any) => {
        if (record.type === 'income') income += Number(record.amount) || 0;
        else if (record.type === 'expense') expense += Number(record.amount) || 0;
      });
      return { ...day, records: visibleRecords, income, expense, balance: income - expense };
    }).filter((d) => {
      const total = (d.income || 0) + (d.expense || 0);
      return total > 0;
    });
  }, [transactionsData, initialBalancesData, isMemberFacingLedgerView]);

  // ─── 按标签筛选 activeMemberTransactions ────────────────────────────────────────
  const filteredTransactions = useMemo(() => {
    if (!selectedTagId || !categories) return activeMemberTransactions;
    const tagName = selectedTag?.name;
    if (!tagName) return activeMemberTransactions;

    return (activeMemberTransactions || []).map((day) => {
      // 筛选该标签下的记录（category 字段包含标签名），排除 transfer 类型（提现/本金变动不显示在日历上）
      const filtered = day.records.filter((r: any) =>
        r.category && r.category === tagName && r.type !== 'transfer'
      );
      if (filtered.length === 0) return null;

      let income = 0, expense = 0;
      filtered.forEach((r: any) => {
        if (r.type === 'income') income += r.amount;
        else expense += r.amount;
      });

      // 过滤掉 income+expense=0 的无效天（误输入空值/0值导致）
      if (income === 0 && expense === 0) return null;

      return {
        ...day,
        records: filtered,
        income,
        expense,
        balance: income - expense,
      };
    }).filter(Boolean) as DayGroup[];
  }, [activeMemberTransactions, selectedTagId, selectedTag, categories]);

  // ─── 将分组数据转换为按日期索引的 Map ────────────────────────────────────
  const dayMap = useMemo(() => {
    const map = new Map<string, DayGroup>();
    filteredTransactions.forEach((d) => {
      if (d.date) map.set(d.date, d);
    });
    return map;
  }, [filteredTransactions]);

    // ─── 每天余额快照（联动：原始余额 + 截止当天累计提现）────────
  const cumulativeMap = useMemo(() => {
    const cum = new Map<string, number>();
    filteredTransactions.forEach((d) => {
      const dayBalance = d.income > 0 ? d.income : d.expense;
      // 截止当天的累计提现（提现日期 <= 当天）
      const withdrawToDate = withdrawRecords
        .filter(w => w.date <= d.date)
        .reduce((s, w) => s + w.amount, 0);
      // 客户前端看到的余额 = 原始余额 + 截止当天提现
      // 注意：本金变动不叠加，因为登记员录入的余额已经包含了本金变动后的实际账户数字
      cum.set(d.date, dayBalance + withdrawToDate);
    });
    return cum;
  }, [filteredTransactions, withdrawRecords]);

  // 单标签日回报：把同日追加/减少本金及提现视为资金流，而非收益或亏损。
  // 余额记录与本金调整不论先后录入，均按同一业务日期合并计算。
  const selectedDailyReturnMap = useMemo(() => {
    if (selectedOrdinaryDownside) return new Map(selectedOrdinaryDownside.points.map(point => [point.date, nullableOrdinaryNumber(point.dailyPnl)]));
    const returns = new Map<string, number | null>();
    const sorted = [...filteredTransactions].sort((left, right) => left.date.localeCompare(right.date));
    sorted.forEach((day, index) => {
      if (index === 0) {
        returns.set(day.date, null);
        return;
      }
      const previous = sorted[index - 1];
      const previousBalance = previous.income > 0 ? previous.income : previous.expense;
      const currentBalance = day.income > 0 ? day.income : day.expense;
      const capitalChangeToday = capitalHistory
        .filter((record: any) => record.recordDate === day.date)
        .reduce((sum: number, record: any) => sum + (record.description?.startsWith('capital_add') ? Number(record.amount) || 0 : -(Number(record.amount) || 0)), 0);
      const withdrawToday = withdrawRecords
        .filter((record) => record.date === day.date)
        .reduce((sum, record) => sum + record.amount, 0);
      returns.set(day.date, previousBalance + capitalChangeToday - withdrawToday - currentBalance);
    });
    return returns;
  }, [filteredTransactions, capitalHistory, withdrawRecords, selectedOrdinaryDownside]);

  // ─── 变动日期集合（用于日历格子上显示黄色感叹号标记）───────────
  const changeDates = useMemo(() => {
    const dates = new Set<string>();
    withdrawRecords.forEach(w => dates.add(w.date));
    capitalHistory.forEach((r: any) => { if (r.recordDate) dates.add(r.recordDate); });
    return dates;
  }, [withdrawRecords, capitalHistory]);

  // ─── 全部模式：图表模式切换 ────────────────────────────────────────────────
  const [allChartMode, setAllChartMode] = useState<'amount' | 'initial' | 'margin'>('amount');
  // 已隐藏的标签集合（点击标签名可切换显隐）
  const [hiddenTags, setHiddenTags] = useState<Set<string>>(new Set());
  // 走势图标签多选下拉框显隐
  const [showChartTagDropdown, setShowChartTagDropdown] = useState(false);
  // 走势图滑块区间（用户拖动后保持位置）
  const [chartZoom, setChartZoom] = useState<{ start: number; end: number } | null>(null);
  // 走势图当前激活的线（点击某条线时显示其最高/最低点）
  const [activeChartLine, setActiveChartLine] = useState<string | null>(null);
  // ECharts实例ref，用于datazoom时直接setOption更新markPoint（绕过React渲染延迟）
  const echartsRef = useRef<any>(null);
  const [tooltipTagName, setTooltipTagName] = useState<string | null>(null);
  const [tooltipRatioTag, setTooltipRatioTag] = useState<string | null>(null);
  const [dailyPnlDetail, setDailyPnlDetail] = useState<{
    tagName: string;
    isStockPortfolio: boolean;
    ordinaryDownside?: OrdinaryDownsideScope;
    isFirstSettlement: boolean;
    latestDate: string;
    previousDate: string;
    todayPnl: number;
    previousBalance: number | null;
    latestBalance: number | null;
    capitalChange: number;
    withdraw: number;
    ratio: number;
    previousPnl: number;
    latestPnl: number;
  } | null>(null);
  const [totalTodayPnlDetail, setTotalTodayPnlDetail] = useState<{
    total: number;
    updated: Array<{ tagName: string; amount: number; latestDate: string }>;
    pending: Array<{ tagName: string; latestDate: string }>;
  } | null>(null);
  // 名称列 tooltip 用 fixed 定位，记录点击坐标
  const [tooltipTagPos, setTooltipTagPos] = useState<{ x: number; y: number } | null>(null);

  // 自定义名称弹框
  const [aliasEditTag, setAliasEditTag] = useState<string | null>(null); // 正在编辑的 tag.name
  const [aliasEditValue, setAliasEditValue] = useState(''); // 输入框内容
  const [aliasSaving, setAliasSaving] = useState(false);
  const [aliasInfoTag, setAliasInfoTag] = useState<string | null>(null); // 单击查看信息的 tag.name
  // 个人标签备注：存储在当前成员自己的 initialBalances 中，不与其他成员共享。
  const [tagNoteEditTag, setTagNoteEditTag] = useState<string | null>(null);
  const [tagNoteEditValue, setTagNoteEditValue] = useState('');
  const [tagNoteSaving, setTagNoteSaving] = useState(false);
  // 回报分段详情弹框
  const [pnlDetailModal, setPnlDetailModal] = useState<{
    tagName: string;
    tagAlias: string;
    isStockPortfolio?: boolean;
    referenceDeposit?: number;
    ratio: number;
    initialBalance: number;
    capitalChange: number;
    capitalRecords: Array<{ date: string; amount: number; isAdd: boolean }>;
    tagWithdraw: number;
    segments: Array<{
      segNo: number;
      startDate: string;
      endDate: string;
      startBalance: number;
      endBalance: number;
      effectiveInitial: number;
      pnl: number;
      isPaused: boolean;
      resumeDate?: string;
    }>;
    totalPnl: number;
  } | null>(null);
  const updateMyInitialBalancesMutation = (trpc as any).ledger.updateMyInitialBalances.useMutation({
    onSuccess: () => {
      trpcUtils.ledger.getMyInitialBalances.invalidate({ ledgerId });
    },
  });

  // 全局点击关闭所有 tooltip
  useEffect(() => {
    const closeAll = () => {
      setTooltipTagName(null);
      setTooltipTagPos(null);
      setTooltipRatioTag(null);
    };
    document.addEventListener('click', closeAll);
    return () => document.removeEventListener('click', closeAll);
  }, []);

  const [overviewTab, setOverviewTab] = useState<'overview' | 'calendar' | 'chart'>('overview');
  // 概览页默认将当前暂停中的标签折叠为一条汇总；切换离开概览后回到默认折叠状态。
  const [showPausedTagDetails, setShowPausedTagDetails] = useState(false);
  useEffect(() => {
    if (overviewTab !== 'overview') setShowPausedTagDetails(false);
  }, [overviewTab]);
  const overviewNativeScrollRef = useRef<HTMLDivElement>(null);
  const overviewPageScrollRef = useRef<HTMLDivElement>(null);
  // 表格高度必须按它在当前手机视口中的真实顶部计算。固定减去常数会遗漏头像、筛选
  // 与焦点栏高度，使“已暂停”后的总汇总行落到实际屏幕外却无法继续上滑。
  const [overviewScrollMaxHeight, setOverviewScrollMaxHeight] = useState<number | null>(null);
  const [overviewSort, setOverviewSort] = useState<{ col: OverviewSortColumn; dir: 'asc' | 'desc' } | null>(null);
  // 概览首屏固定展示“名称 → 今日 → 回报”，不再默认横移到回报列。
  const [overviewFocusMetric, setOverviewFocusMetric] = useState<OverviewFocusMetric>('today');
  const focusOverviewMetric = useCallback((metric: OverviewFocusMetric, behavior: ScrollBehavior = 'smooth') => {
    setOverviewFocusMetric(metric);
    const scrollLeft = OVERVIEW_FOCUS_OPTIONS.find((option) => option.key === metric)?.scrollLeft ?? 0;
    requestAnimationFrame(() => overviewNativeScrollRef.current?.scrollTo({ left: scrollLeft, behavior }));
  }, []);
  const handleOverviewSort = (col: OverviewSortColumn) => {
    setOverviewSort(prev => prev && prev.col === col ? { col, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { col, dir: 'desc' });
  };

  // ─── 全部模式：按标签保留资金流日期 ───────────────────────────────────────────
  // 本金和提现都是资金流，必须仅从其登记日期起影响本金/回报。不能把当前累计本金
  // 倒灌到历史日期，否则会把“追加本金”错误显示成当天巨额盈亏。
  const tagCashFlows = useMemo(() => {
    const map: Record<string, {
      capitalEvents: Array<{ date: string; amount: number }>;
      withdrawEvents: Array<{ date: string; amount: number }>;
    }> = {};
    if (!categories || categories.length === 0) return map;

    categories.forEach((category: any) => {
      map[category.name] = { capitalEvents: [], withdrawEvents: [] };
    });
    (transactionsData || []).forEach((day: any) => {
      (day.records || []).forEach((record: any) => {
        if (record.type !== 'transfer') return;
        const tagName = record.category || '';
        const flow = map[tagName];
        if (!flow) return;
        const date = String(record.recordDate || day.date || '');
        if (isMemberFacingLedgerView && isDateInTagPausePeriod(
          date,
          readTagPauseHistory(initialBalancesData?.balances as Record<string, unknown> | undefined, tagName),
        )) return;
        const amount = Math.abs(Number(record.amount) || 0);
        if (!date || amount <= 0) return;
        if (record.description?.startsWith('capital_')) {
          flow.capitalEvents.push({
            date,
            amount: record.description.startsWith('capital_add') ? amount : -amount,
          });
        } else {
          flow.withdrawEvents.push({ date, amount });
        }
      });
    });
    Object.values(map).forEach((flow) => {
      flow.capitalEvents.sort((left, right) => left.date.localeCompare(right.date));
      flow.withdrawEvents.sort((left, right) => left.date.localeCompare(right.date));
    });
    return map;
  }, [transactionsData, categories, initialBalancesData, isMemberFacingLedgerView]);

  // 当前本金/累计提现仍使用完整累计额；历史点则在下方按日期从 tagCashFlows 取值。
  const withdrawByTag = useMemo(() => Object.fromEntries(
    Object.entries(tagCashFlows).map(([tagName, flow]) => [
      tagName,
      flow.withdrawEvents.reduce((sum, event) => sum + event.amount, 0),
    ])
  ) as Record<string, number>, [tagCashFlows]);
  const capitalByTag = useMemo(() => Object.fromEntries(
    Object.entries(tagCashFlows).map(([tagName, flow]) => [
      tagName,
      flow.capitalEvents.reduce((sum, event) => sum + event.amount, 0),
    ])
  ) as Record<string, number>, [tagCashFlows]);

  // 押金明细弹窗顶部汇总：手工余额标签沿用“当前本金 × 占比 × 20%”；
  // 股票标签则严格取当前成员每笔实际持仓市值之和 × 20%，绝不从标签级初始金额或比例反推。
  // 必须定义在 capitalByTag 之后，避免页面首次渲染时访问未初始化的本金变动映射。
  const currentMarginDetailSummary = useMemo(() => {
    if (!marginNoteTag || !initialBalancesData?.balances) return null;
    const balances = initialBalancesData.balances as Record<string, any>;
    const category = categories.find((item: any) => item.name === marginNoteTag);
    // 与标签列表、日历和回报区的暂停判断保持一致：仅最后一段尚未重启时，才属于当前暂停。
    // 此状态只追加“当前所需押金为零”的说明，绝不改写暂停前保留的参考押金或押金流水。
    let activePauseDate: string | null = null;
    const pauseHistoryRaw = balances[`${marginNoteTag}__pauseHistory`];
    if (pauseHistoryRaw) {
      try {
        const pauseHistory = JSON.parse(String(pauseHistoryRaw)) as Array<{ pauseDate?: string; resumeDate?: string }>;
        const lastPause = pauseHistory[pauseHistory.length - 1];
        if (lastPause?.pauseDate && !lastPause.resumeDate) activePauseDate = String(lastPause.pauseDate);
      } catch {
        // 保留既有弹窗计算；无有效暂停记录时不额外显示当前暂停状态。
      }
    } else if (balances[`${marginNoteTag}__pauseDate`]) {
      activePauseDate = String(balances[`${marginNoteTag}__pauseDate`]);
    }
    const stockOverview = category?.accountingMode === 'stock_portfolio'
      ? stockTagOverviewById.get(Number(category.id))
      : null;
    if (stockOverview) {
      const summary = (stockOverview as any).summary || {};
      const currentPrincipal = Number(summary.costValue || 0);
      const latestMarketValue = summary.marketValue === null || summary.marketValue === undefined
        ? null
        : Number(summary.marketValue);
      const referenceDeposit = latestMarketValue === null ? 0 : latestMarketValue * 0.2;
      // 实际押金只能来自管理员在「初始金额管理」中保存的逐笔存入/转出记录。
      // 股票持仓市值的 20% 仅为参考所需押金，绝不能替代实际已交金额。
      const actualDeposit = currentMarginDetailEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0);
      return {
        isStockPortfolio: true,
        currentPrincipal,
        latestMarketValue,
        ratioPercent: 100,
        referenceDeposit,
        actualDeposit,
        shortfall: referenceDeposit - actualDeposit,
        hasUnpricedEntry: latestMarketValue === null || currentMarginDetailEntries.some((entry) => entry.cnyValue === null),
        activePauseDate,
      };
    }
    const currentPrincipal = Number(balances[marginNoteTag] ?? 0) + (capitalByTag[marginNoteTag] || 0);
    const ratioPercent = Number(balances[`${marginNoteTag}__ratio`] ?? 100);
    const referenceDeposit = currentPrincipal * (ratioPercent / 100) * 0.2;
    const actualDeposit = currentMarginDetailEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0);
    return {
      isStockPortfolio: false,
      currentPrincipal,
      latestMarketValue: null,
      ratioPercent,
      referenceDeposit,
      actualDeposit,
      shortfall: referenceDeposit - actualDeposit,
      hasUnpricedEntry: currentMarginDetailEntries.some((entry) => entry.cnyValue === null),
      activePauseDate,
    };
  }, [marginNoteTag, initialBalancesData, categories, stockTagOverviewById, capitalByTag, currentMarginDetailEntries]);

  // ─── 全部模式：计算每个标签的每日盈亏数据（用于多线图表） ─────────────────
  const allTagsChartData = useMemo(() => {
    if (!initialBalancesData?.balances || !categories || categories.length === 0) return [];
    // 颜色列表（每个标签一个颜色）
    const COLORS = ['#D32F2F', '#1976D2', '#388E3C', '#F57C00', '#7B1FA2', '#00838F', '#C62828', '#283593', '#2E7D32'];
    return [...categories].sort((left: any, right: any) => {
      if (isR1Tag(left.name) && !isR1Tag(right.name)) return -1;
      if (!isR1Tag(left.name) && isR1Tag(right.name)) return 1;
      return 0;
    }).map((cat: any, idx: number) => {
      const tagName = cat.name;
      const color = COLORS[idx % COLORS.length];
      // 股票标签的成员视图严格按“成员 × 股票批次”的开始日、入场价与盘尾价计算，
      // 不使用历史手工余额、初始金额、提现或本金变动公式。
      const stockOverview = stockTagOverviewById.get(Number(cat.id));
      // 股票行只要当前有效用户对该标签有一笔已生效分层，就按“用户 × 批次”
      // 的对赌盈亏渲染。不能因为该用户恰好也是 owner/admin 而退回旧初始金额模型。
      if (cat.accountingMode === 'stock_portfolio' && stockOverview) {
        const tagPauseHistory = readTagPauseHistory(initialBalancesData.balances, tagName);
        const stockSummary = (stockOverview as any).summary || {};
        // 表格“押金”列只展示管理员实际登记的存入/转出净额；
        // 所需押金只在点击后的明细弹窗中作为参考提示。
        const marginEntries = resolveMarginEntries(initialBalancesData.balances, tagName, aaCryptoPrices);
        const marginCny = marginEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0);
        const initialBalance = Number(stockSummary.costValue || 0);
        return {
          name: tagName,
          color,
          isStockPortfolio: true,
          stockSettlementSummary: stockSummary,
          stockSettlementPoints: (stockOverview.points || [])
            .filter((point: any) => !isMemberFacingLedgerView || !isDateInTagPausePeriod(point.date, tagPauseHistory)),
          stockStartDate: stockOverview.startDate || null,
          stockSummaryPnl: nullableStockNumber(stockSummary.totalPnl),
          stockSummaryMarketValue: nullableStockNumber(stockSummary.marketValue),
          // 成员只看自己的批次：初始本金为每笔入场价 × 当前所持股数之和。
          initialBalance,
          marginCny,
          marginEntries,
          points: normalizeStockCalendarPoints(stockOverview.points || [], 'member', getPrevStockTradingDay)
            .filter((point) => !isMemberFacingLedgerView || !isDateInTagPausePeriod(point.date, tagPauseHistory))
            .map((point) => {
            const pnl = point.totalPnl;
            return {
              date: point.date,
              pnl,
              // 波动 = 累计回报 ÷ 入场成本；回报 = 累计回报 ÷ 实际押金。
              // 股票标签此前缺失这两个字段，导致“波动 / 回报”图表调用 toFixed 时崩溃。
              pctInitial: pnl === null ? null : initialBalance > 0 ? (pnl / initialBalance) * 100 : 0,
              pctMargin: pnl === null ? null : marginCny > 0 ? (pnl / marginCny) * 100 : 0,
              stockDailyPnl: point.dailyPnl,
              policyVersion: point.policyVersion,
              stockPreviousDate: point.previousDate,
              // 仅用于概览的只读显示；为空代表首个盘尾前不虚构市值。
              balance: point.marketValue,
              capitalChange: 0,
              withdrawToDate: 0,
              capitalChangeToday: 0,
              withdrawToday: 0,
            };
          }),
        };
      }
      // 无个人份额的股票标签不能落入普通余额算法；总盘仅在明确的标签日历视角展示。
      if (cat.accountingMode === 'stock_portfolio') {
        const marginEntries = resolveMarginEntries(initialBalancesData.balances, tagName, aaCryptoPrices);
        return { name: tagName, color, isStockPortfolio: true, points: [], initialBalance: 0,
          marginCny: marginEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0), marginEntries };
      }
      // 初始金额
      const initialBalance = Number(initialBalancesData.balances[tagName] ?? 0);
      // 押金：新格式可包含多笔不同币种，逐项按实时人民币价格折算后汇总。
      const marginEntries = resolveMarginEntries(initialBalancesData.balances, tagName, aaCryptoPrices);
      const marginCny = marginEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0);
      const ordinaryDownside = ordinaryRawDisplayById.get(Number(cat.id));
      if (ordinaryDownside) {
        return { name: tagName, color, points: ordinaryDownsideChartPoints(ordinaryDownside, initialBalance, marginCny),
          initialBalance, marginCny, marginEntries, ordinaryDownside };
      }
      // 权重比例
      const ratio = Number(initialBalancesData.balances[`${tagName}__ratio`] ?? 100) / 100;
      const cashFlows = tagCashFlows[tagName] || { capitalEvents: [], withdrawEvents: [] };
      // 该标签的所有每日余额记录（按日期升序）
      const tagDays = (activeMemberTransactions || []).map((day: any) => {
        const filtered = (day.records || []).filter((r: any) => r.category && r.category === tagName);
        if (filtered.length === 0) return null;
        let income = 0, expense = 0;
        filtered.forEach((r: any) => {
          if (r.type === 'income') income += r.amount;
          else expense += r.amount;
        });
        if (income === 0 && expense === 0) return null;
        const balance = income > 0 ? income : expense;
        return { date: day.date, balance, income, expense };
      }).filter(Boolean).sort((a: any, b: any) => a.date.localeCompare(b.date));
      // 计算每天的盈亏値（绝对金额、%初始、%押金）
      // 如果该标签配置了 startDate，则只显示 startDate 前一个交易日及之后的数据
      const tagStartDate = initialBalancesData.balances[`${tagName}__startDate`];
      let filteredTagDays = tagDays;
      if (tagStartDate) {
        const effectiveStartStr = getPrevTradingDay(String(tagStartDate));
        filteredTagDays = tagDays.filter((d: any) => d.date >= effectiveStartStr);
      }
      const points = filteredTagDays.map((d: any) => {
        // 只纳入截至该日发生的资金流。按日期（而非当天录入的先后时刻）结算，
        // 因此同一天“余额登记 + 追加本金”会被作为一个完整的当日净变动处理。
        const capitalChange = cashFlows.capitalEvents
          .filter((event) => event.date <= d.date)
          .reduce((sum, event) => sum + event.amount, 0);
        const withdrawToDate = cashFlows.withdrawEvents
          .filter((event) => event.date <= d.date)
          .reduce((sum, event) => sum + event.amount, 0);
        const capitalChangeToday = cashFlows.capitalEvents
          .filter((event) => event.date === d.date)
          .reduce((sum, event) => sum + event.amount, 0);
        const withdrawToday = cashFlows.withdrawEvents
          .filter((event) => event.date === d.date)
          .reduce((sum, event) => sum + event.amount, 0);
        const effectiveInitial = initialBalance + capitalChange;
        // 盈亏 = (截至当天的本金 - 当天余额 - 截至当天累计提现) × 占比
        const pnl = (effectiveInitial - d.balance - withdrawToDate) * ratio;
        const pctInitial = effectiveInitial > 0 ? ((effectiveInitial - d.balance - withdrawToDate) / effectiveInitial) * 100 * ratio : 0;
        const pctMargin = marginCny > 0 ? ((effectiveInitial - d.balance - withdrawToDate) * ratio / marginCny) * 100 : 0;
        return {
          date: d.date,
          pnl,
          pctInitial,
          pctMargin,
          balance: d.balance,
          capitalChange,
          withdrawToDate,
          capitalChangeToday,
          withdrawToday,
        };
      });
      return { name: tagName, color, points, initialBalance, marginCny, marginEntries };
    });
  }, [initialBalancesData, categories, activeMemberTransactions, aaCryptoPrices, tagCashFlows, stockParticipantView, stockTagOverviewById, isMemberFacingLedgerView, ordinaryRawDisplayById]);

  // 概览默认从“今日”开始；切换焦点仅移动当前表格视口，不改变表格的完整列结构或排序。
  useEffect(() => {
    if (selectedTagId !== null || overviewTab !== 'overview' || allTagsChartData.length === 0) return;
    const applyFocus = () => focusOverviewMetric(overviewFocusMetric, 'auto');
    const frame = requestAnimationFrame(applyFocus);
    // 数据、卡片及原生滚动层可能分批挂载；补一次定位确保手机首次进入即可看到“今日”列。
    const timer = window.setTimeout(applyFocus, 80);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [selectedTagId, overviewTab, allTagsChartData.length, overviewFocusMetric, focusOverviewMetric]);

  // 地址栏收起/展开、屏幕旋转及概览数据挂载后均重新取真实可视剩余高度。
  // 只限制当前表格的纵向滚动范围，不改变横向表格与“已暂停 → 合计”的原有行结构。
  useEffect(() => {
    if (overviewTab !== 'overview') return;

    let frame = 0;
    const updateOverviewScrollHeight = () => {
      frame = 0;
      const scrollLayer = overviewNativeScrollRef.current;
      if (!scrollLayer) return;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const availableHeight = Math.max(180, Math.floor(viewportHeight - scrollLayer.getBoundingClientRect().top - 8));
      setOverviewScrollMaxHeight((previous) => previous === availableHeight ? previous : availableHeight);
    };
    const scheduleUpdate = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateOverviewScrollHeight);
    };

    scheduleUpdate();
    const delayedUpdate = window.setTimeout(scheduleUpdate, 120);
    window.addEventListener('resize', scheduleUpdate);
    window.visualViewport?.addEventListener('resize', scheduleUpdate);
    window.visualViewport?.addEventListener('scroll', scheduleUpdate);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(delayedUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
      window.visualViewport?.removeEventListener('scroll', scheduleUpdate);
    };
  }, [overviewTab, selectedTagId, allTagsChartData.length, showPausedTagDetails]);

  // 下拉菜单首先按状态分组：运行中的红色标签在前，暂停中的蓝色标签连续置后。
  // 同一状态内再沿用概览顺序；没有任何概览数据的标签继续保留可选，并按原始顺序收尾。
  const dropdownOrderedCategories = useMemo(() => {
    if (!categories || categories.length === 0) return [];
    const getIsPaused = (name: string) => {
      return getMemberInitialPauseState(name).isPaused;
    };
    const overviewNames = [...allTagsChartData]
      .filter((tag: any) => tag.points.length > 0)
      .sort((left: any, right: any) => {
        if (isR1Tag(left.name) && !isR1Tag(right.name)) return -1;
        if (!isR1Tag(left.name) && isR1Tag(right.name)) return 1;
        const leftPaused = getIsPaused(left.name);
        const rightPaused = getIsPaused(right.name);
        if (leftPaused && !rightPaused) return 1;
        if (!leftPaused && rightPaused) return -1;
        return 0;
      })
      .map((tag: any) => tag.name);
    const overviewOrder = new Map(overviewNames.map((name, index) => [name, index]));

    return [...categories].sort((left: any, right: any) => {
      if (isR1Tag(left.name) && !isR1Tag(right.name)) return -1;
      if (!isR1Tag(left.name) && isR1Tag(right.name)) return 1;
      const leftPaused = getIsPaused(left.name);
      const rightPaused = getIsPaused(right.name);
      if (leftPaused && !rightPaused) return 1;
      if (!leftPaused && rightPaused) return -1;
      const leftOrder = overviewOrder.get(left.name);
      const rightOrder = overviewOrder.get(right.name);
      if (leftOrder !== undefined && rightOrder !== undefined) return leftOrder - rightOrder;
      if (leftOrder !== undefined) return -1;
      if (rightOrder !== undefined) return 1;
      return Number(left.sortOrder ?? left.id ?? 0) - Number(right.sortOrder ?? right.id ?? 0);
    });
  }, [categories, initialBalancesData, allTagsChartData]);

  // iOS 在滚动抵达边缘时仍会出现橡皮筋回弹，短暂露出容器外的白边。
  // 表格层锁定横纵两端；页面层只锁定纵向两端，避免影响表格的正常横向滑动。
  useEffect(() => {
    const starts = new WeakMap<HTMLElement, { x: number; y: number }>();
    const bindBoundaryLock = (scrollEl: HTMLDivElement | null, lockHorizontal: boolean) => {
      if (!scrollEl) return () => undefined;
      const rememberTouchStart = (event: TouchEvent) => {
        const touch = event.touches[0];
        if (touch) starts.set(scrollEl, { x: touch.clientX, y: touch.clientY });
      };
      const preventBoundaryBounce = (event: TouchEvent) => {
        // 表格手势由表格自己的边界锁定处理，页面容器不重复接管，避免阻塞表格正常上下移动。
        if (!lockHorizontal && overviewNativeScrollRef.current?.contains(event.target as Node)) return;
        const start = starts.get(scrollEl);
        const touch = event.touches[0];
        if (!start || !touch) return;
        const deltaX = start.x - touch.clientX;
        const deltaY = start.y - touch.clientY;
        const isHorizontalGesture = Math.abs(deltaX) > Math.abs(deltaY);
        if (isHorizontalGesture) {
          if (!lockHorizontal) return;
          const maxScrollLeft = scrollEl.scrollWidth - scrollEl.clientWidth;
          const atLeftEdge = scrollEl.scrollLeft <= 2;
          const atRightEdge = scrollEl.scrollLeft >= maxScrollLeft - 2;
          if ((atLeftEdge && deltaX < 0) || (atRightEdge && deltaX > 0)) event.preventDefault();
          return;
        }
        const maxScrollTop = scrollEl.scrollHeight - scrollEl.clientHeight;
        const atTopEdge = scrollEl.scrollTop <= 2;
        const atBottomEdge = scrollEl.scrollTop >= maxScrollTop - 2;
        if ((atTopEdge && deltaY < 0) || (atBottomEdge && deltaY > 0)) event.preventDefault();
      };
      const clearTouch = () => { starts.delete(scrollEl); };
      scrollEl.addEventListener('touchstart', rememberTouchStart, { passive: true });
      scrollEl.addEventListener('touchmove', preventBoundaryBounce, { passive: false });
      scrollEl.addEventListener('touchend', clearTouch, { passive: true });
      scrollEl.addEventListener('touchcancel', clearTouch, { passive: true });
      return () => {
        scrollEl.removeEventListener('touchstart', rememberTouchStart);
        scrollEl.removeEventListener('touchmove', preventBoundaryBounce);
        scrollEl.removeEventListener('touchend', clearTouch);
        scrollEl.removeEventListener('touchcancel', clearTouch);
      };
    };
    const unbindTable = bindBoundaryLock(overviewNativeScrollRef.current, true);
    const unbindPage = bindBoundaryLock(overviewPageScrollRef.current, false);
    return () => { unbindTable(); unbindPage(); };
  }, [allTagsChartData, selectedTagId, overviewTab]);

  // ─── 全部模式：计算所有标签的押金总和和盈亏总和 ────────────────────────
  const allTagsStats = useMemo(() => {
    if (!initialBalancesData?.balances || !categories || categories.length === 0) {
      return { totalMargin: 0, totalPnl: 0, diff: 0, hasCrypto: false, cryptoDetails: [] as {coin: string, amount: number, cnyValue: number}[] };
    }
    let totalMargin = 0;
    let totalPnl = 0;
    let hasCrypto = false;
    let ordinaryPending = false;
    const cryptoMap: Record<string, { amount: number, cnyValue: number }> = {};
    const perTagDetail: Array<{
      tagName: string;
      isStockPortfolio: boolean;
      marginEntries: ResolvedMarginEntry[]; marginCny: number;
      referenceDeposit?: number;
      initialBalance: number; capitalChange: number; effectiveInitial: number;
      latestBalance: number | null; latestDate: string;
      tagWithdraw: number;
      ratio: number;
      tagPnl: number | null;
      ordinaryDownside?: OrdinaryDownsideScope;
      hasData: boolean;
    }> = [];
    categories.forEach((cat: any) => {
      const tagName = cat.name;
      const stockOverview = cat.accountingMode === 'stock_portfolio'
        ? stockTagOverviewById.get(Number(cat.id))
        : null;
      // 股票标签不使用手工押金、比例或余额流水。必须直接采用当前成员每笔
      // 获配股票的成本、市值与对赌盈亏，和股票详情页保持同一计算口径。
      if (stockOverview) {
        const summary = (stockOverview as any).summary || {};
        const marketValue = summary.marketValue === null || summary.marketValue === undefined
          ? null
          : Number(summary.marketValue);
        const initialBalance = Number(summary.costValue || 0);
        const tagPnl = summary.totalPnl === null || summary.totalPnl === undefined
          ? 0
          : Number(summary.totalPnl);
        const referenceDeposit = marketValue === null ? 0 : marketValue * 0.2;
        // 总览“押金合计”与表格列只统计管理员手动保存的实际押金，
        // 不把个人持仓市值 × 20% 误报为已经存入的押金。
        const marginEntries = resolveMarginEntries(initialBalancesData.balances, tagName, aaCryptoPrices);
        const marginCny = marginEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0);
        const stockPoints = (stockOverview as any).points || [];
        const latestPoint = stockPoints[stockPoints.length - 1];
        totalMargin += marginCny;
        marginEntries.forEach((entry) => {
          if (entry.coin === 'CNY') return;
          hasCrypto = true;
          const cnyValue = entry.cnyValue ?? 0;
          if (cryptoMap[entry.coin]) {
            cryptoMap[entry.coin].amount += entry.amount;
            cryptoMap[entry.coin].cnyValue += cnyValue;
          } else {
            cryptoMap[entry.coin] = { amount: entry.amount, cnyValue };
          }
        });
        if (marketValue !== null) totalPnl += tagPnl;
        perTagDetail.push({
          tagName,
          isStockPortfolio: true,
          marginEntries,
          marginCny,
          referenceDeposit,
          initialBalance,
          capitalChange: 0,
          effectiveInitial: initialBalance,
          latestBalance: marketValue ?? 0,
          latestDate: String(latestPoint?.date || ''),
          tagWithdraw: 0,
          ratio: 1,
          tagPnl,
          hasData: marketValue !== null,
        });
        return;
      }
      // 押金：每笔按自身币种折算人民币后汇总；无可靠报价的数字币不虚构人民币值。
      const marginEntries = resolveMarginEntries(initialBalancesData.balances, tagName, aaCryptoPrices);
      const marginCny = marginEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0);
      totalMargin += marginCny;
      marginEntries.forEach((entry) => {
        if (entry.coin === 'CNY') return;
        hasCrypto = true;
        const cnyValue = entry.cnyValue ?? 0;
        if (cryptoMap[entry.coin]) {
          cryptoMap[entry.coin].amount += entry.amount;
          cryptoMap[entry.coin].cnyValue += cnyValue;
        } else {
          cryptoMap[entry.coin] = { amount: entry.amount, cnyValue };
        }
      });
      // 盈亏：需要计算每个标签的 (initialBalance - latestBalance - totalWithdraw) * ratio
      const initialBalance = Number(initialBalancesData.balances[tagName] ?? 0);
      const ratio = Number(initialBalancesData.balances[`${tagName}__ratio`] ?? 100) / 100;
      const tagWithdraw = withdrawByTag[tagName] || 0;
      const tagCapitalChange = capitalByTag[tagName] || 0;
      const ordinaryDownside = ordinaryDownsideById.get(Number(cat.id));
      if (ordinaryDownside) {
        const rawDisplay = buildOrdinaryRawDisplayScope(ordinaryDownside, getBeijingLedgerRecordToday());
        const last = rawDisplay.latestPoint;
        const tagPnl = rawDisplay.totalPnl;
        if (ordinaryDownside.totalPnl === null) ordinaryPending = true;
        else totalPnl += ordinaryDownside.totalPnl;
        perTagDetail.push({ tagName, isStockPortfolio: false, marginEntries, marginCny, initialBalance,
          capitalChange: last?.capitalChange ?? 0, effectiveInitial: initialBalance + (last?.capitalChange ?? 0),
          latestBalance: nullableOrdinaryNumber(last?.balance), latestDate: last?.date ?? '', tagWithdraw: last?.withdrawToDate ?? 0,
          ratio, tagPnl, hasData: Boolean(last), ordinaryDownside: rawDisplay });
        return;
      }
      // 找该标签最新的余额记录（与走势图逻辑一致：每日合计，跳过balance=0的天）
      const tagStartDate = initialBalancesData.balances[`${tagName}__startDate`];
      let effectiveStartStr: string | null = null;
      if (tagStartDate) {
        effectiveStartStr = getPrevTradingDay(String(tagStartDate));
      }
      // 暂停截止日：与概览逻辑一致，暂停标签只取暂停日当天或之前的余额
      const tagPauseHistoryRaw = initialBalancesData.balances[`${tagName}__pauseHistory`];
      let tagPauseCutoff: string | null = null;
      if (tagPauseHistoryRaw) {
        try {
          const ph = JSON.parse(String(tagPauseHistoryRaw));
          const lastPh = ph[ph.length - 1];
          if (lastPh && lastPh.pauseDate && !lastPh.resumeDate) {
            tagPauseCutoff = lastPh.pauseDate;
          }
        } catch { /* ignore */ }
      } else {
        const legacyPause = initialBalancesData.balances[`${tagName}__pauseDate`];
        if (legacyPause) tagPauseCutoff = String(legacyPause);
      }
      const tagDayMap: Record<string, { income: number; expense: number }> = {};
      (activeMemberTransactions || []).forEach((day: any) => {
        const filtered = (day.records || []).filter((r: any) => r.category && r.category === tagName);
        if (filtered.length === 0) return;
        if (!tagDayMap[day.date]) tagDayMap[day.date] = { income: 0, expense: 0 };
        filtered.forEach((r: any) => {
          if (r.type === 'income') tagDayMap[day.date].income += r.amount;
          else tagDayMap[day.date].expense += r.amount;
        });
      });
      const tagDays = Object.entries(tagDayMap)
        .map(([date, v]) => ({ date, balance: v.income > 0 ? v.income : v.expense }))
        .filter(d => d.balance > 0) // 跳过balance=0的天（防止误录入干扰）
        .sort((a, b) => a.date.localeCompare(b.date));
      const filteredTagDaysStats = effectiveStartStr ? tagDays.filter(d => d.date >= effectiveStartStr!) : tagDays;
      // 暂停截断：与概览一致，只取暂停日当天或之前的数据
      const pauseCutoffTagDays = tagPauseCutoff ? filteredTagDaysStats.filter(d => d.date <= tagPauseCutoff!) : filteredTagDaysStats;
      const effectiveDaysStats = pauseCutoffTagDays.length > 0 ? pauseCutoffTagDays : filteredTagDaysStats;
      if (effectiveDaysStats.length > 0) {
        const last = effectiveDaysStats[effectiveDaysStats.length - 1];
        // effectiveInitial = 当前本金（初始本金 + 中途追加/减少）
        const effectiveInitial = initialBalance + tagCapitalChange;
        // 盈亏 = (当前本金 - 填写余额 - 累计提现) × ratio
        const tagPnl = effectiveInitial > 0 ? (effectiveInitial - last.balance - tagWithdraw) * ratio : 0;
        if (effectiveInitial > 0) {
          totalPnl += tagPnl;
        }
        perTagDetail.push({
          tagName,
          isStockPortfolio: false,
          marginEntries,
          marginCny,
          initialBalance,
          capitalChange: tagCapitalChange,
          effectiveInitial: initialBalance + tagCapitalChange,
          latestBalance: last.balance,
          latestDate: last.date,
          tagWithdraw,
          ratio,
          tagPnl,
          hasData: true,
        });
      } else {
        perTagDetail.push({
          tagName,
          isStockPortfolio: false,
          marginEntries,
          marginCny,
          initialBalance,
          capitalChange: tagCapitalChange,
          effectiveInitial: initialBalance + tagCapitalChange,
          latestBalance: 0,
          latestDate: '',
          tagWithdraw,
          ratio,
          tagPnl: 0,
          hasData: false,
        });
      }
    });
    const cryptoDetails = Object.entries(cryptoMap).map(([coin, v]) => ({ coin, amount: v.amount, cnyValue: v.cnyValue }));
    return { totalMargin, totalPnl: ordinaryPending ? null : totalPnl, diff: ordinaryPending ? null : totalMargin + totalPnl, hasCrypto, cryptoDetails, perTagDetail };
  }, [initialBalancesData, categories, activeMemberTransactions, aaCryptoPrices, withdrawByTag, capitalByTag, stockTagOverviewById, ordinaryDownsideById]);


  // ─── 统计数据 ─────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    if (isSelectedStockPortfolio) {
      const latest = stockCalendarPoints[stockCalendarPoints.length - 1];
      return {
        latestBalance: latest?.marketValue ?? 0,
        latestDate: latest?.date || '',
        returnRate: 0,
        recordDays: stockCalendarPoints.length,
        totalPnl: latest?.totalPnl ?? 0,
        initialBalance: 0,
        currentCapital: 0,
        startDate: stockCalendarPoints[0]?.date || '',
        capitalNetChange: 0,
      };
    }
    if (selectedOrdinaryDownside) {
      const last = selectedOrdinaryDownside.latestPoint;
      const initialBalance = Number(initialBalancesData?.balances?.[selectedTag?.name ?? ''] ?? 0);
      const capitalNetChange = last?.capitalChange ?? 0;
      const currentCapital = initialBalance + capitalNetChange;
      const totalPnl = selectedOrdinaryDownside.totalPnl;
      return { latestBalance: nullableOrdinaryNumber(last?.balance), latestDate: last?.date ?? '',
        returnRate: totalPnl === null ? null : currentCapital > 0 ? totalPnl / currentCapital * 100 : 0,
        recordDays: selectedOrdinaryDownside.points.length, totalPnl, initialBalance, currentCapital,
        startDate: String(initialBalancesData?.balances?.[`${selectedTag?.name}__startDate`] ?? ''), capitalNetChange };
    }
    if (!filteredTransactions || filteredTransactions.length === 0) {
      return { latestBalance: 0, returnRate: 0, recordDays: 0, totalPnl: 0, initialBalance: 0 };
    }

    const sorted = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));
    const lastRecord = sorted[sorted.length - 1];
    // 最新余额 = 最后一天的原始余额快照（income 和 expense 只有一个有值）
    const latestBalance = lastRecord.income > 0 ? lastRecord.income : lastRecord.expense;
    const latestDate = lastRecord.date; // 最新余额登记日期
    const recordDays = filteredTransactions.length;
    // 初始金额：从 initialBalancesData 接口数据读取（当前选中标签对应的初始金额）
    let initialBalance = 0;
    if (selectedTag?.name && initialBalancesData?.balances) {
      const val = initialBalancesData.balances[selectedTag.name];
      if (val !== undefined && val !== null) {
        initialBalance = Number(val);
      }
    }
    // 初始比例权重（存在 balances[标签名__ratio]）
    let ratio = 1;
    if (selectedTag?.name && initialBalancesData?.balances) {
      const ratioVal = initialBalancesData.balances[`${selectedTag.name}__ratio`];
      if (ratioVal !== undefined && ratioVal !== null) {
        ratio = Number(ratioVal) / 100;
      }
    }
    // 开始日期（从 initialBalancesData 读取 tagName__startDate）
    let startDate = "";
    if (selectedTag?.name && initialBalancesData?.balances) {
      const sd = initialBalancesData.balances[`${selectedTag.name}__startDate`];
      if (sd) startDate = String(sd);
    }
        // 本金变动净额（从 capitalHistory 计算）
    const capitalNetChange = capitalHistory.reduce((sum: number, r: any) => {
      const amt = Number(r.amount) || 0;
      return r.description?.startsWith('capital_add') ? sum + amt : sum - amt;
    }, 0);
    // 当前本金 = 初始本金 + 增减本金净额
    const currentCapital = initialBalance + capitalNetChange;
    // 盈亏 = (当前本金 - 填写余额 - 累计提现) × ratio
    // 日历余额 = 填写余额 + 提现，所以盈亏公式需要减去 totalWithdraw
    const rawPnl = currentCapital - latestBalance - totalWithdraw;
    const totalPnl = rawPnl * ratio;
    const returnRate = currentCapital > 0 ? (rawPnl / currentCapital) * 100 : 0;
    return { latestBalance, latestDate, returnRate, recordDays, totalPnl, initialBalance, currentCapital, startDate, capitalNetChange };
  }, [filteredTransactions, cumulativeMap, ledgerData, initialBalancesData, selectedTag, capitalHistory, totalWithdraw, isSelectedStockPortfolio, stockCalendarPoints, selectedOrdinaryDownside]);

   // ─── 余额曲线数据（根据日历模式生成对应时间范围内所有日期点） ─────
  // 计算走势图的有效开始日期（startDate前一天），与日历同步
  const chartEffectiveStartDate = useMemo(() => {
    if (!stats.startDate) return null;
    return getPrevTradingDay(stats.startDate);
  }, [stats.startDate]);

  const chartData = useMemo(() => {
    const { year, month } = calendarDate;
    // 日历、快览和走势复用同scope盘尾点（owner总盘，其余个人获配），
    // 提前返回，不套普通标签或当前用户的开始/暂停/结束日期。
    if (isSelectedStockPortfolio) {
      const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
      const points = [...stockCalendarPoints].sort((left, right) => left.date.localeCompare(right.date));
      if (calendarMode === "monthly") {
        return Array.from({ length: 12 }, (_, index) => {
          const prefix = `${year}-${String(index + 1).padStart(2, "0")}`;
          const monthPoints = points.filter((point) => point.date.startsWith(prefix));
          const latest = monthPoints[monthPoints.length - 1];
          return {
            date: `${index + 1}月`,
            balance: sumKnownStockDailyPnl(monthPoints),
            pnl: sumKnownStockDailyPnl(monthPoints),
          };
        });
      }
      if (calendarMode === "yearly") {
        return points.map((point) => ({
          date: point.date.slice(5),
          balance: point.dailyPnl,
          balanceGap: point.dailyPnl,
          pnl: point.dailyPnl,
          isGap: false,
        }));
      }
      return points
        .filter((point) => point.date.startsWith(monthPrefix))
        .map((point) => ({
          date: point.date.slice(5),
          balance: calendarMode === 'balance' ? point.marketValue : point.dailyPnl,
          balanceGap: calendarMode === 'balance' ? point.marketValue : point.dailyPnl,
          pnl: point.dailyPnl,
          isGap: false,
        }));
    }
    if (selectedOrdinaryDownside) {
      const points = selectedOrdinaryDownside.points;
      if (calendarMode === 'monthly') return Array.from({ length: 12 }, (_, index) => {
        const value = sumOrdinaryDownsideDailyPnl(points.filter(point => point.date.startsWith(`${year}-${String(index + 1).padStart(2, '0')}`)));
        return { date: `${index + 1}月`, balance: value, pnl: value };
      });
      return points.filter(point => calendarMode === 'yearly' || point.date.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`))
        .map(point => ({ date: point.date.slice(5),
          balance: calendarMode === 'balance' ? point.balance : nullableOrdinaryNumber(point.dailyPnl),
          balanceGap: null, pnl: nullableOrdinaryNumber(point.dailyPnl), isGap: false }));
    }
    let sorted = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));
    // 过滤掉 startDate 前一天之前的数据
    if (chartEffectiveStartDate) {
      sorted = sorted.filter(d => d.date >= chartEffectiveStartDate);
    }
    if (calendarMode === "balance" || calendarMode === "daily") {
      // 余额/日模式：只显示第一条数据到最后一条数据之间的范围，去掉前后空白
      const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      // 建立当月有数据的日期映射
      const monthDataMap = new Map<string, { balance: number | null; pnl: number | null }>();
      sorted
        .filter((d) => d.date.startsWith(monthPrefix))
        .forEach((d) => {
          monthDataMap.set(d.date, {
            balance: cumulativeMap.get(d.date) ?? null,
            pnl: selectedDailyReturnMap.get(d.date) ?? null,
          });
        });
      // 找到当月有数据的第一天和最后一天
      let firstDataDay = -1;
      let lastDataDay = -1;
      for (let i = 1; i <= daysInMonth; i++) {
        const dateStr = `${monthPrefix}-${String(i).padStart(2, "0")}`;
        if (monthDataMap.has(dateStr)) {
          if (firstDataDay === -1) firstDataDay = i;
          lastDataDay = i;
        }
      }
      // 如果当月没有任何数据，返回空数组
      if (firstDataDay === -1) return [];
      // 只填充第一条数据到最后一条数据之间的日期
      return Array.from({ length: lastDataDay - firstDataDay + 1 }, (_, i) => {
        const day = firstDataDay + i;
        const dateStr = `${monthPrefix}-${String(day).padStart(2, "0")}`;
        const label = `${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const data = monthDataMap.get(dateStr);
        return {
          date: label,
          balance: data ? data.balance : null,
          balanceGap: null as number | null,
          pnl: data ? data.pnl : null,
          isGap: !data,
        };
      }).map((point, idx, arr) => {
        // balanceGap：对于无数据的点，用线性插値连接前后有数据的点
        if (point.balance !== null) {
          return { ...point, balanceGap: point.balance };
        }
        let prevIdx = idx - 1;
        while (prevIdx >= 0 && arr[prevIdx].balance === null) prevIdx--;
        let nextIdx = idx + 1;
        while (nextIdx < arr.length && arr[nextIdx].balance === null) nextIdx++;
        if (prevIdx < 0 || nextIdx >= arr.length) return { ...point, balanceGap: null };
        const prevVal = arr[prevIdx].balance!;
        const nextVal = arr[nextIdx].balance!;
        const ratio = (idx - prevIdx) / (nextIdx - prevIdx);
        return { ...point, balanceGap: prevVal + (nextVal - prevVal) * ratio };
      });
    } else if (calendarMode === "monthly") {
      // 月模式：取当月最后一天的联动余额作为该月余额
      return Array.from({ length: 12 }, (_, i) => {
        const m = i + 1;
        const prefix = `${year}-${String(m).padStart(2, "0")}`;
        const monthData = sorted.filter((d) => d.date.startsWith(prefix));
        if (monthData.length === 0) return { date: `${m}月`, balance: null, pnl: null };
        // 取当月最后一天的联动余额
        const lastDay = monthData[monthData.length - 1];
        const lastBalance = cumulativeMap.get(lastDay.date) ?? (lastDay.income > 0 ? lastDay.income : lastDay.expense);
        return {
          date: `${m}月`,
          balance: lastBalance,
          pnl: lastBalance,
        };
      });
    }
    // 年模式：显示全部数据，每天取联动余额
    return sorted.map((d) => ({
      date: d.date.slice(5),
      balance: cumulativeMap.get(d.date) ?? (d.income > 0 ? d.income : d.expense),
      pnl: d.income - d.expense,
    }));
  }, [filteredTransactions, cumulativeMap, selectedDailyReturnMap, calendarMode, calendarDate, dayMap, chartEffectiveStartDate, isSelectedStockPortfolio, stockCalendarPoints, selectedOrdinaryDownside]);

  // ─── 当前月日历格子（按周分组，周一为第一列）────────────────────────────────
  // calendarWeeks: 每个元素是一周7天（周一到周日），null表示空位
  const calendarWeeks = useMemo(() => {
    const { year, month } = calendarDate;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // 计算本月1日是周几（0=周日，1=周一，...，6=周六）
    // 转换为周一起始：周一=0，...，周日=6
    const firstDayRaw = new Date(year, month, 1).getDay(); // 0=Sun
    const firstDayMon = (firstDayRaw + 6) % 7; // 0=Mon,...,6=Sun
    // 构建一维数组（周一起始）
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDayMon; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    // 补齐末尾使总数为7的倍数
    while (cells.length % 7 !== 0) cells.push(null);
    // 按7个一组切分成周数组
    const weeks: (number | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [calendarDate]);

  // 兼容旧代码：calendarCells 保持为一维数组
  const calendarCells = useMemo(() => calendarWeeks.flat(), [calendarWeeks]);

  // 月份切换后自动滚动到周一（让周六周日在屏幕外）
  useEffect(() => {
    const el = calendarScrollRef.current;
    if (!el) return;
    // 每列宽度 = 总宽 / 7，周六在第6列（index=5），周日在第7列（index=6）
    // 周一在第1列（index=0），默认滚动到使周一在最左边
    // 即 scrollLeft = 0（周一已在最左），但容器宽度只显示5列
    // 所以设 scrollLeft = 0 即可让周一在左边，周六周日在右侧屏幕外
    el.scrollLeft = 0;
  }, [calendarDate, calendarMode]);

  // ─── 辅助函数 ──────────────────────────────────────────────────────────────
  // formatMoney: 日历格子金额格式化，prefix 为符号前缀（如 "+" "-"），总长度不超过 6 字符（含前缀）
  const formatMoney = (v: number, prefix = '') => {
    const abs = Math.abs(v);
    const maxLen = 6 - prefix.length; // 去掉前缀后剩余可用字符数
    const adaptDecimals = (str: string, suffix: string): string => {
      const full = str + suffix;
      if (full.length <= maxLen) return full;
      const dot = str.indexOf('.');
      if (dot !== -1) {
        const one = str.slice(0, dot + 2) + suffix;
        if (one.length <= maxLen) return one;
        return str.slice(0, dot) + suffix;
      }
      return full;
    };
    if (abs >= 100000000) return prefix + adaptDecimals((abs / 100000000).toFixed(2), '亿');
    if (abs >= 10000) return prefix + adaptDecimals((abs / 10000).toFixed(2), '万');
    const base = abs.toFixed(2);
    if (base.length <= maxLen) return prefix + base;
    const one = abs.toFixed(1);
    if (one.length <= maxLen) return prefix + one;
    return prefix + abs.toFixed(0);
  };

  const getDateStr = (day: number) => {
    const { year, month } = calendarDate;
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  // 获取某天剔除本金和提现资金流后的实际日回报
  const getDailyDiff = (dateStr: string): number | null => {
    return selectedDailyReturnMap.get(dateStr) ?? null;
  };

  // 计算当前标签的有效开始日期：初始日期的前一天
  const tagEffectiveStartDate = useMemo(() => {
    if (!stats.startDate) return null;
    return getPrevTradingDay(stats.startDate);
  }, [stats.startDate]);

  const getCellValue = (day: number): string | null => {
    const dateStr = getDateStr(day);
    if (isSelectedStockPortfolio) {
      const point = stockCalendarPointByDate.get(dateStr);
      if (calendarMode === "monthly") {
        const prefix = dateStr.slice(0, 7);
        const value = sumKnownStockDailyPnl(stockCalendarPoints.filter((item) => item.date.startsWith(prefix)));
        return value === null ? null : formatMoney(Math.abs(value), value > 0 ? "+" : value < 0 ? "-" : "");
      }
      if (calendarMode === "yearly") {
        const prefix = dateStr.slice(0, 4);
        const value = sumKnownStockDailyPnl(stockCalendarPoints.filter((item) => item.date.startsWith(prefix)));
        return value === null ? null : formatMoney(Math.abs(value), value > 0 ? "+" : value < 0 ? "-" : "");
      }
      if (!point) return null;
      // “值”来自同scope盘尾持仓市值，个人scope仅含实际获配份额。
      if (calendarMode === "balance") {
        return point.marketValue === null ? null : formatMoney(point.marketValue);
      }
      const value = calendarMode === "daily" ? point.dailyPnl : point.totalPnl;
      return value === null ? null : formatMoney(Math.abs(value), value > 0 ? "+" : value < 0 ? "-" : "");
    }
    if (selectedOrdinaryDownside) {
      const point = selectedOrdinaryDownside.pointByDate.get(dateStr);
      const value = calendarMode === 'monthly' || calendarMode === 'yearly'
        ? sumOrdinaryDownsideDailyPnl(selectedOrdinaryDownside.points.filter(item => item.date.startsWith(dateStr.slice(0, calendarMode === 'monthly' ? 7 : 4))))
        : calendarMode === 'balance' ? nullableOrdinaryNumber(point?.balance) : nullableOrdinaryNumber(point?.dailyPnl);
      return value === null ? null : calendarMode === 'balance' ? formatMoney(value)
        : formatMoney(Math.abs(value), value > 0 ? '+' : value < 0 ? '-' : '');
    }
    // 如果该日期在有效开始日期之前，不显示
    if (tagEffectiveStartDate && dateStr < tagEffectiveStartDate) return null;
    const data = dayMap.get(dateStr);
    if (!data) return null;

    if (calendarMode === "balance") {
      // 显示联动后的余额（原始余额 + 提现）
      const linkedBalance = cumulativeMap.get(dateStr);
      if (linkedBalance === undefined || linkedBalance <= 0) return null;
      return formatMoney(linkedBalance);
    }
    if (calendarMode === "daily") {
      // 日回报：剔除同日追加/减少本金及提现等资金流后，再展示实际账户变动。
      const todayLinked = cumulativeMap.get(dateStr);
      if (todayLinked === undefined) return null;
      // 找前一个有数据的日期
      const allDates = Array.from(cumulativeMap.keys()).sort();
      const idx = allDates.indexOf(dateStr);
      if (idx <= 0) return formatMoney(todayLinked); // 第一条数据直接显示联动余额
      const diff = getDailyDiff(dateStr);
      if (diff === null) return formatMoney(todayLinked);
      const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";
      return formatMoney(Math.abs(diff), sign);
    }
    if (calendarMode === "monthly") {
      const { year, month } = calendarDate;
      const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
      let total = 0;
      dayMap.forEach((v, k) => {
        if (k.startsWith(prefix)) total += v.income - v.expense;
      });
      return formatMoney(total);
    }
    if (calendarMode === "yearly") {
      const { year } = calendarDate;
      let total = 0;
      dayMap.forEach((v, k) => {
        if (k.startsWith(String(year))) total += v.income - v.expense;
      });
      return formatMoney(total);
    }
    return null;
  };

  const getCellPnl = (day: number): number | null => {
    const dateStr = getDateStr(day);
    if (isSelectedStockPortfolio) {
      const point = stockCalendarPointByDate.get(dateStr);
      return point ? point.dailyPnl : null;
    }
    if (selectedOrdinaryDownside) return nullableOrdinaryNumber(selectedOrdinaryDownside.pointByDate.get(dateStr)?.dailyPnl);
    // 如果该日期在有效开始日期之前，不显示
    if (tagEffectiveStartDate && dateStr < tagEffectiveStartDate) return null;
    const data = dayMap.get(dateStr);
    if (!data) return null;
    return data.income - data.expense;
  };

  const today = new Date();
  const isToday = (day: number) =>
    today.getFullYear() === calendarDate.year &&
    today.getMonth() === calendarDate.month &&
    today.getDate() === day;

  // ─── A股非交易日判断 ───────────────────────────────────────────────────────
  // 2026年法定节假日休市日（不含周末）
  const HOLIDAY_MAP_2026: Record<string, string> = {
    // 元旦 1/1-1/3
    '2026-01-01': '元旦', '2026-01-02': '元旦', '2026-01-03': '元旦',
    // 春节 2/15-2/23
    '2026-02-15': '春节', '2026-02-16': '春节', '2026-02-17': '春节',
    '2026-02-18': '春节', '2026-02-19': '春节', '2026-02-20': '春节',
    '2026-02-21': '春节', '2026-02-22': '春节', '2026-02-23': '春节',
    // 清明节 4/4-4/6
    '2026-04-04': '清明节', '2026-04-05': '清明节', '2026-04-06': '清明节',
    // 劳动节 5/1-5/5
    '2026-05-01': '劳动节', '2026-05-02': '劳动节', '2026-05-03': '劳动节',
    '2026-05-04': '劳动节', '2026-05-05': '劳动节',
    // 端午节 6/19-6/21
    '2026-06-19': '端午节', '2026-06-20': '端午节', '2026-06-21': '端午节',
    // 中秋节 9/25-9/27
    '2026-09-25': '中秋节', '2026-09-26': '中秋节', '2026-09-27': '中秋节',
    // 国庆节 10/1-10/7
    '2026-10-01': '国庆节', '2026-10-02': '国庆节', '2026-10-03': '国庆节',
    '2026-10-04': '国庆节', '2026-10-05': '国庆节', '2026-10-06': '国庆节',
    '2026-10-07': '国庆节',
  };
  // 上交所官方通知确认：A股周六、周日一律休市，无例外。
  // 调休上班日虽然居民要上班，但上交所均明确标注「周末休市」，不开盘。
  // 故此列表为空。
  const MAKEUP_WORKDAYS_2026 = new Set<string>([]);

  // 判断某天是否为A股非交易日，返回标注文字或null
  const getNonTradingLabel = (day: number): string | null => {
    const { year, month } = calendarDate;
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    // 先检查调休上班日（周末但开盘，不标注）
    if (MAKEUP_WORKDAYS_2026.has(dateStr)) return null;
    // 检查法定节假日
    if (HOLIDAY_MAP_2026[dateStr]) return HOLIDAY_MAP_2026[dateStr];
    // 检查周末
    const d = new Date(year, month, day);
    const dow = d.getDay();
    if (dow === 0) return '周日';
    if (dow === 6) return '周六';
    return null;
  };

  // 基于 YYYY-MM-DD 字符串判断是否为非交易日（节假日/周末，排除调休上班日），可跨月使用
  const isNonTradingDateStr = (dateStr: string): boolean => {
    if (MAKEUP_WORKDAYS_2026.has(dateStr)) return false;
    if (HOLIDAY_MAP_2026[dateStr]) return true;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    return dow === 0 || dow === 6;
  };

  // 暂停标志应显示的日期：暂停日期当天；若当天为非交易日（周末/节假日），则顺延到下一个交易日
  // 这样可保证暂停标志一定可见，不会被非交易日灰格覆盖
  const pauseMarkDateStr: string | null = useMemo(() => {
    if (!selectedTagPauseDate) return null;
    const [y, m, d] = selectedTagPauseDate.split('-').map(Number);
    if (!y || !m || !d) return null;
    let cur = new Date(y, m - 1, d);
    // 最多顺延 30 天，避免极端情况死循环
    for (let i = 0; i < 30; i++) {
      const ds = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
      if (!isNonTradingDateStr(ds)) return ds;
      cur.setDate(cur.getDate() + 1);
    }
    return selectedTagPauseDate;
  }, [selectedTagPauseDate]);
  // 所有暂停标记日期集合（支持多次暂停）
  const pauseMarkDatesSet: Set<string> = useMemo(() => {
    const s = new Set<string>();
    for (const item of selectedTagPauseHistory) {
      if (!item.pauseDate) continue;
      const [y, m, d] = item.pauseDate.split('-').map(Number);
      if (!y || !m || !d) continue;
      let cur = new Date(y, m - 1, d);
      for (let i = 0; i < 30; i++) {
        const ds = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        if (!isNonTradingDateStr(ds)) { s.add(ds); break; }
        cur.setDate(cur.getDate() + 1);
      }
    }
    return s;
  }, [selectedTagPauseHistory]);

  // IE 股票标签是例外：普通成员点击交易日进入自己的持仓界面；其他标签仅能通过照片标记查看附件。
  // 37号有登记权限的管理员直接进入窄登记页，不走照片或通用明细预览。
  const handleDayClick = (day: number) => {
    const date = getDateStr(day);
    if (ledgerId === 37 && date > getBeijingLedgerRecordToday()) return;
    if (ledgerId === 37 && canRecordCalendarNumber && !isSelectedStockPortfolio) return;
    if (!canOpenCalendarDayDetail) {
      if (isSelectedStockPortfolio && selectedTagId) {
        setShowStockPortfolio(true);
        return;
      }
      const hasImages = dayMap.get(date)?.records?.some((record: any) => (
        (Array.isArray(record.images) && record.images.length > 0) || Boolean(record.imageUrl)
      ));
      if (hasImages) openCalendarDayAttachments(date);
      return;
    }
    setCalendarDateDetail({
      scope: 'tag',
      date,
      tagName: isSelectedStockPortfolio ? selectedStockCalendarTag?.name : selectedTag?.name,
      isStockPortfolio: isSelectedStockPortfolio,
    });
  };

  const openCalendarNumberEditor = (day: number) => {
    const date = getDateStr(day);
    if (!canRecordCalendarNumber || !selectedTagId || isSelectedStockPortfolio
      || date > new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)) return;
    setCalendarDateDetail(null);
    setShowImagePreview(false);
    // 连续点击同一日期保持原state，不重复挂载/读取。
    setCalendarNumberEditor(current => current?.categoryId === selectedTagId && current.date === date
      ? current : { categoryId: selectedTagId, date });
  };

  const openCalendarRecordEditor = (dateStr: string) => {
    if (ledgerId === 37 && !canManageLedger37) return;
    setCalendarDateDetail(null);
    // 股票标签维持原有的统一持仓维护入口。
    if (isSelectedStockPortfolio && selectedTagId) {
      setShowStockPortfolio(true);
      return;
    }
    const existing = dayMap.get(dateStr);
    if (existing && existing.records.length > 0) {
      const recordId = existing.records[0].id;
      let editUrl = `/ledger/${ledgerId}/add?edit=${recordId}`;
      if (selectedTagId) editUrl += `&categoryId=${selectedTagId}`;
      setLocation(editUrl);
      return;
    }
    let url = `/ledger/${ledgerId}/add?date=${dateStr}`;
    if (selectedTagId) url += `&categoryId=${selectedTagId}`;
    setLocation(url);
  };

  const openCalendarDayAttachments = (dateStr: string) => {
    const existing = dayMap.get(dateStr);
    if (!existing?.records?.length) return;
    const allImages: string[] = [];
    const allStocks: Array<{ code: string; name: string }> = [];
    const seenCodes = new Set<string>();
    for (const record of existing.records) {
      if (record.images && Array.isArray(record.images) && record.images.length > 0) {
        allImages.push(...record.images);
      } else if (record.imageUrl) {
        allImages.push(record.imageUrl);
      }
      if (record.stockCodes && Array.isArray(record.stockCodes)) {
        for (const stock of record.stockCodes) {
          if (stock.code && !seenCodes.has(stock.code)) {
            seenCodes.add(stock.code);
            allStocks.push(stock);
          }
        }
      }
    }
    if (allImages.length > 0) {
      setPreviewImages(allImages);
      setPreviewImageIndex(0);
      setShowImagePreview(true);
    } else if (allStocks.length > 0) {
      setPreviewStocks(allStocks);
      setShowStockPreview(true);
    }
  };

  // ─── 渲染 ──────────────────────────────────────────────────────────────────
  // 37号账本全局模式未确认时不展示旧总盘/价格；不依赖选择哪个标签。
  if (r1PresentationScope && (!r1Presentation.context || r1PresentationQuery.isPending || r1PresentationQuery.isError)) {
    return <div className="space-y-4 p-4"><button type="button" onClick={() => { setShowStockPortfolio(false); setSelectedTagId(null); }} className="text-sm text-gray-500">返回</button><p className="text-sm text-gray-500">{r1PresentationQuery.isError ? '展示设置读取失败，请重试' : '正在读取展示设置…'}</p>{r1PresentationQuery.isError && <button type="button" onClick={() => { void r1PresentationQuery.refetch(); }} className="text-sm text-[#D32F2F]">重试</button>}</div>;
  }
  if (r1ShowsAi) {
    return <Ledger37AiHome key={`ledger37-ai-${marginTargetUserId}`} viewerUserId={marginTargetUserId} onBack={onBack} canRecordCalendar={r1PresentationQuery.data?.canRecordCalendar === true} />;
  }
  if (showStockPortfolio && selectedStockObservationTag && canShowStockObservationAccount) {
    return (
      <StockTagPortfolio
        key={`stock-observation-${selectedStockObservationTag.categoryId}-${marginTargetUserId}`}
        ledgerId={ledgerId}
        categoryId={selectedStockObservationTag.categoryId}
        categoryName={selectedStockObservationTag.categoryName}
        effectiveUserId={marginTargetUserId}
        participantView={true}
        inheritedPresentation={r1Presentation}
        onBack={() => {
          setShowStockPortfolio(false);
          setSelectedStockObservationTag(null);
          void stockTagObservationOverviewQuery.refetch();
        }}
      />
    );
  }
  // 股票持仓保留日历作为第一层入口；只有点击交易日后才打开统一维护/详情页。
  if (showStockPortfolio && selectedTagId && selectedTag?.accountingMode === 'stock_portfolio') {
    return (
      <StockTagPortfolio
        key={`stock-portfolio-${selectedTagId}-${marginTargetUserId}`}
        ledgerId={ledgerId}
        categoryId={selectedTagId}
        categoryName={selectedTag.name}
        effectiveUserId={marginTargetUserId}
        participantView={stockParticipantView}
        inheritedPresentation={r1Presentation}
        onBack={() => {
          setShowStockPortfolio(false);
        }}
      />
    );
  }

  return (
    <div className="h-screen flex flex-col" style={{ backgroundColor: "#FAF3ED" }}>
      {/* ── 顶部红色区域 ── */}
      <div style={{ backgroundColor: "#D32F2F", color: "#FFFFFF", borderRadius: 0 }}>
        {/* 用户信息行 + 标签下拉（直接顶部，无返回栏） */}
        <div className="px-4 pt-3 pb-1 flex items-center gap-3">
          {/* 头像（管理员可点击切换视角） */}
          <div
            className="flex-shrink-0 relative"
            onClick={() => { if (canSwitchView) { setViewAsSearch(''); setShowViewAsPicker(true); } }}
            style={{ cursor: canSwitchView ? 'pointer' : 'default' }}
          >
            {(() => {
              const viewTarget = viewAsUserId ? (membersData || []).find((m: any) => m.userId === viewAsUserId) : null;
              return viewTarget ? (
                <UserAvatar username={viewTarget.username} avatar={viewTarget.avatar} nickname={viewTarget.nickname} size="lg" />
              ) : user ? (
                <UserAvatar username={user.username} avatar={user.avatar} nickname={user.nickname} size="lg" />
              ) : (
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-white text-lg font-bold" style={{ backgroundColor: "rgba(255,255,255,0.3)" }}>?</div>
              );
            })()}
            {canSwitchView && !viewAsUserId && (
              <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white/90 flex items-center justify-center">
                <Users className="w-2.5 h-2.5" style={{ color: '#D32F2F' }} />
              </div>
            )}
          </div>

          {/* 用户名 + 操作按鈕 + 标签下拉（同行） */}
          <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
            <div className="flex flex-col min-w-0">
            <div className="text-base font-semibold truncate">
              {(() => {
                const viewTarget = viewAsUserId ? (membersData || []).find((m: any) => m.userId === viewAsUserId) : null;
                const displayUser = viewTarget || user;
                const username = String(displayUser?.username || '').trim();
                const nickname = String(displayUser?.nickname || '').trim();
                if (nickname && username && nickname !== username) return `${nickname} · ${username}`;
                return nickname || username || "用户";
              })()}
            </div>

            </div>

            {/* 右侧：胡大叔保留完整快捷入口；所有用户均可维护自己的备忘录 */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {isJiamGSuperAdmin ? (
                <>
              {/* 数字B快捷按钮（跳转52号账本）——最左边 */}
              {myShortcuts?.digitalB && (
                <div
                  className="w-8 h-8 rounded-full cursor-pointer overflow-hidden flex-shrink-0"
                  style={{ border: '1.5px solid rgba(255,255,255,0.5)', position: 'relative' }}
                  onClick={() => setLocation(`/ledger/52?fromLedger=${ledgerId}`)}
                  title="数字B"
                >
                  <img
                    src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/icons/btc-icon-trimmed.png"
                    alt="数字B"
                    style={{ width: '105%', height: '105%', objectFit: 'cover', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
                  />
                </div>
              )}
              {/* 59号账本快捷按钮（蓄水池股东）*/}
              {myShortcuts?.ledger59 && (
                <div
                  className="w-8 h-8 rounded-full cursor-pointer overflow-hidden flex-shrink-0"
                  style={{ border: '1.5px solid rgba(255,255,255,0.5)', position: 'relative' }}
                  onClick={() => setLocation(`/ledger/59?fromLedger=${ledgerId}`)}
                  title="蓄水池股东"
                >
                  <img
                    src="https://files.manuscdn.com/user_upload_by_module/session_file/310519663279996243/gZMsAzlHHuDFuUTJ.png"
                    alt="蓄水池"
                    style={{ width: '105%', height: '105%', objectFit: 'cover', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
                  />
                </div>
              )}
              {/* 搜索和数据按钮已隐藏 */}
              {/* 设置按钮仅账本创建者（owner）可见，管理员不显示 */}
              {canSwitchView && !viewAsUserId && (
                <button
                  onClick={() => setLocation(`/ledger/${ledgerId}/settings`)}
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: "rgba(255,255,255,0.15)" }}
                >
                  <Settings className="w-3.5 h-3.5 text-white" />
                </button>
              )}
                </>
              ) : (
                <>
                  <button
                    onClick={refreshLedgerView}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: "rgba(255,255,255,0.9)", color: "#D32F2F", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 8 }}
                  >
                    刷新
                  </button>
                  <button
                    onClick={() => { setShowPersonalMemos(true); setMemoComposerOpen(false); setMemoEditingId(null); setMemoDraft(''); }}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: "rgba(255,255,255,0.9)", color: "#D32F2F", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 8 }}
                  >
                    备忘
                  </button>
                  <button
                    onClick={() => {
                      const walletParams = new URLSearchParams({ fromLedger: '37', account: 'CNY' });
                      if (viewAsUserId) walletParams.set('viewAs', String(viewAsUserId));
                      setLocation(`/wallet?${walletParams.toString()}`);
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: "rgba(255,255,255,0.9)", color: "#D32F2F", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 8 }}
                  >
                    钱包
                  </button>
                  <button
                    onClick={onBack}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap"
                    style={{ backgroundColor: "rgba(255,255,255,0.9)", color: "#D32F2F", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 8 }}
                  >
                    返回
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
        {isJiamGSuperAdmin && (
          <>
          {/* 第二行：刷新、返回、AI数据、细则及JiamG专属利息/保证金快捷入口 */}
          <div className={`px-4 pb-2 flex items-center ${isJiamGSuperAdmin ? 'gap-1' : 'gap-1.5'}`}>
              {/* 刷新按钮 */}
              <button
                onClick={() => window.location.reload()}
                className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                style={{
                  backgroundColor: "rgba(255,255,255,0.9)",
                  color: "#D32F2F",
                  border: "1px solid rgba(255,255,255,0.4)",
                }}
              >
                刷新
              </button>
              <button
                onClick={() => { setShowPersonalMemos(true); setMemoComposerOpen(false); setMemoEditingId(null); setMemoDraft(''); }}
                className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                style={{
                  backgroundColor: "rgba(255,255,255,0.9)",
                  color: "#D32F2F",
                  border: "1px solid rgba(255,255,255,0.4)",
                }}
              >
                备忘
              </button>
              {/* 返回按钮 */}
              <button
                onClick={onBack}
                className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                style={{
                  backgroundColor: "rgba(255,255,255,0.9)",
                  color: "#D32F2F",
                  border: "1px solid rgba(255,255,255,0.4)",
                }}
              >
                返回
              </button>
              {/* AI数据按钮 */}
              <button
                onClick={() => setLocation(`/ledger/${ledgerId}/ai-database`)}
                className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                style={{
                  backgroundColor: "rgba(255,255,255,0.9)",
                  color: "#D32F2F",
                  border: "1px solid rgba(255,255,255,0.4)",
                }}
              >
                AI数据
              </button>
              {/* 细则按钮 */}
              <button
                onClick={() => setShowRules(true)}
                className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                style={{
                  backgroundColor: "rgba(255,255,255,0.9)",
                  color: "#D32F2F",
                  border: "1px solid rgba(255,255,255,0.4)",
                }}
              >
                细则
              </button>
              {isJiamGSuperAdmin && (
                <>
                  <button
                    onClick={() => setLocation(`/ledger/${ledgerId}/interest-manage?from=ledger-home`)}
                    className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                    style={{
                      backgroundColor: "rgba(255,255,255,0.9)",
                      color: "#D32F2F",
                      border: "1px solid rgba(255,255,255,0.4)",
                    }}
                  >
                    利息
                  </button>
                  <button
                    onClick={() => setLocation(`/ledger/${ledgerId}/deposit-manage?from=ledger-home`)}
                    className={`flex-1 flex items-center justify-center font-medium whitespace-nowrap ${isJiamGSuperAdmin ? 'h-8 rounded-lg text-xs' : 'h-9 rounded-full text-sm'}`}
                    style={{
                      backgroundColor: "rgba(255,255,255,0.9)",
                      color: "#D32F2F",
                      border: "1px solid rgba(255,255,255,0.4)",
                    }}
                  >
                    保证金
                  </button>
                </>
              )}
          </div>
          </>
        )}


      </div>

      {/* 标签下拉（白色区域顶部，整行，始终可见） */}
      {categories && categories.length > 0 && (
        <div className="px-3 pt-3">
          <div className="relative w-full">
            <button
              onClick={() => {
                setShowTagDropdown((showing) => !showing);
                setTagNoteEditTag(null);
              }}
              className="w-full flex items-center justify-center gap-1 h-10 rounded-lg text-sm font-semibold transition-all bg-white shadow-sm"
              style={{ color: selectedTag ? '#D32F2F' : '#888888', border: '1px solid #E0E0E0', borderRadius: 8 }}
            >
              <span>{selectedTagId === null ? '全部' : (() => {
                const balances = initialBalancesData?.balances as any;
                const label = balances?.[`${selectedTag?.name}__alias`] || selectedTag?.name || '全部';
                const note = String(balances?.[`${selectedTag?.name}__note`] ?? '').trim();
                return note ? `${label} · ${note}` : label;
              })()}</span>
              <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
            </button>
            {showTagDropdown && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => { setShowTagDropdown(false); setTagNoteEditTag(null); }} />
                <div
                  className={`${tagNoteEditTag ? 'fixed left-3 right-3 z-50' : 'absolute left-0 right-0 top-full mt-1 z-50'} rounded-lg shadow-lg bg-white`}
                  style={{
                    border: '1px solid #E0E0E0',
                    borderRadius: 8,
                    top: tagNoteEditTag ? '12px' : undefined,
                    maxHeight: tagNoteEditTag ? 'calc(100dvh - 24px)' : 'calc(5 * 41px)',
                    overflowY: 'auto',
                    WebkitOverflowScrolling: 'touch',
                  }}
                >
                  <button onClick={() => { setSelectedTagId(null); setShowTagDropdown(false); setTagNoteEditTag(null); }} className="w-full px-4 py-2.5 text-left text-sm hover:bg-[#FFEBEE]" style={{ color: selectedTagId === null ? '#D32F2F' : '#222222', fontWeight: selectedTagId === null ? 600 : 400, borderBottom: '1px solid #F5F5F5' }}>全部</button>
                  {dropdownOrderedCategories.map((cat: any, dropdownIndex: number) => {
                    // 优先读 pauseHistory，兑容旧 pauseDate
                    const catPauseHistoryRaw = initialBalancesData?.balances ? (initialBalancesData.balances as any)[`${cat.name}__pauseHistory`] : null;
                    let catPauseHistory: Array<{pauseDate: string; resumeDate?: string}> = [];
                    if (catPauseHistoryRaw) { try { catPauseHistory = JSON.parse(String(catPauseHistoryRaw)); } catch { /* ignore */ } }
                    const catPauseDate = initialBalancesData?.balances ? (initialBalancesData.balances as any)[`${cat.name}__pauseDate`] : null;
                    if (catPauseHistory.length === 0 && catPauseDate) catPauseHistory = [{ pauseDate: String(catPauseDate) }];
                    const lastCatItem = catPauseHistory[catPauseHistory.length - 1];
                    const isCatPaused = !!lastCatItem && !lastCatItem.resumeDate;
                    const isDisplayPaused = isCatPaused;
                    let pauseInfo = '';
                    if (isCatPaused && lastCatItem) {
                      const [, m, d] = lastCatItem.pauseDate.split('-');
                      const pauseD = new Date(lastCatItem.pauseDate);
                      const today = new Date();
                      const diffDays = Math.floor((today.getTime() - pauseD.getTime()) / 86400000);
                      pauseInfo = `(${Number(m)}月${Number(d)}日暂停，已${diffDays}天)`;
                    }
                    const tagAlias = (initialBalancesData?.balances as any)?.[`${cat.name}__alias`] || cat.name;
                    const tagNote = String((initialBalancesData?.balances as any)?.[`${cat.name}__note`] ?? '').trim();
                    return (
                      <div key={cat.id} style={{ borderBottom: '1px solid #F5F5F5' }}>
                        <div className="flex items-stretch">
                          <button type="button" onClick={() => { setSelectedTagId(cat.id); setShowTagDropdown(false); setTagNoteEditTag(null); }} className="flex-1 min-w-0 px-4 py-2.5 text-left text-sm hover:bg-[#FFEBEE] flex items-center gap-2" style={{ fontWeight: selectedTagId === cat.id ? 600 : 400 }}>
                            <span aria-label={`序号 ${dropdownIndex + 1}`} style={{ minWidth: 14, height: 14, padding: '0 2px', borderRadius: 3, backgroundColor: isDisplayPaused ? '#1565C0' : '#D32F2F', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, lineHeight: 1, flexShrink: 0 }}>
                              <span style={{ display: 'inline-block', transform: 'translateY(1px)' }}>{dropdownIndex + 1}</span>
                            </span>
                            <span style={{ color: selectedTagId === cat.id ? '#D32F2F' : '#222222', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {tagAlias}{tagNote && <span style={{ marginLeft: 4, fontSize: 12, fontWeight: 400, color: '#9E9E9E' }}>· {tagNote}</span>}
                            </span>
                            {isDisplayPaused && <span style={{ marginLeft: 4, fontSize: 11, color: '#1565C0' }}>{pauseInfo}</span>}
                          </button>
                          {!viewAsUserId && (
                            <button
                              type="button"
                              aria-label={`${tagNote ? '修改' : '添加'} ${tagAlias} 的个人备注`}
                              onClick={() => {
                                setTagNoteEditTag(cat.name);
                                setTagNoteEditValue(tagNote);
                              }}
                              className="px-3 text-xs font-medium whitespace-nowrap hover:bg-[#FFEBEE]"
                              style={{ color: '#1565C0' }}
                            >
                              {tagNote ? '修改备注' : '添加备注'}
                            </button>
                          )}
                        </div>
                        {!viewAsUserId && tagNoteEditTag === cat.name && (
                          <div className="flex items-center gap-2 px-3 pb-2">
                            <input
                              type="text"
                              value={tagNoteEditValue}
                              onChange={(event) => setTagNoteEditValue(event.target.value)}
                              placeholder="输入仅自己可见的备注"
                              maxLength={24}
                              className="flex-1 min-w-0 border rounded-lg px-2 py-1.5 text-xs"
                              style={{ borderColor: '#E0E0E0', color: '#222', outline: 'none' }}
                            />
                            <button
                              type="button"
                              onClick={() => { setTagNoteEditTag(null); setTagNoteEditValue(''); }}
                              className="text-xs whitespace-nowrap"
                              style={{ color: '#757575' }}
                            >取消</button>
                            <button
                              type="button"
                              disabled={tagNoteSaving}
                              onClick={async () => {
                                setTagNoteSaving(true);
                                try {
                                  await updateMyInitialBalancesMutation.mutateAsync({
                                    ledgerId,
                                    balances: { [`${cat.name}__note`]: tagNoteEditValue.trim() },
                                  });
                                  setTagNoteEditTag(null);
                                  setTagNoteEditValue('');
                                } finally {
                                  setTagNoteSaving(false);
                                }
                              }}
                              className="text-xs font-semibold whitespace-nowrap"
                              style={{ color: '#D32F2F', opacity: tagNoteSaving ? 0.65 : 1 }}
                            >{tagNoteSaving ? '保存中' : '保存'}</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 股票观察仍在股票详情内部；普通标签观察独立列出，不加入真实汇总。 */}
      {ledgerId === 37 && overviewTab === 'overview' && (!selectedTag || !isSelectedStockPortfolio) && (
        <OrdinaryTagObservationPanel
          key={`ordinary-observation:${marginTargetUserId}`}
          ledgerId={ledgerId}
          userId={marginTargetUserId}
          categoryId={selectedTagId}
        />
      )}
      {/* 全部与单标签共用的视图切换；更换标签时保留当前模式。 */}
      {categories && categories.length > 0 && (
        <div className="mx-3 mt-2 flex rounded-lg bg-white shadow-sm" style={{ border: '1px solid #F0F0F0', borderRadius: 8 }}>
          {(['overview', 'calendar', 'chart'] as const).map((tab) => {
            const labels = { overview: '概览', calendar: '日历图', chart: '走势图' };
            const active = overviewTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setOverviewTab(tab);
                  if (tab === 'overview') setShowPausedTagDetails(false);
                }}
                className="flex-1 mx-1 my-1 py-1.5 rounded-none text-sm font-medium transition-all"
                style={{ color: active ? '#FFFFFF' : '#9E9E9E', backgroundColor: active ? '#D32F2F' : 'transparent', borderRadius: 8 }}
              >{labels[tab]}</button>
            );
          })}
        </div>
      )}

      {/* ── 可滚动内容区域（全部模式下隐藏） ── */}
      <div className="flex-1 overflow-y-auto" style={{ WebkitOverflowScrolling: 'touch', display: selectedTagId === null ? 'none' : undefined }}>

      {/* ── 日历视图 ── */}
      {overviewTab !== 'chart' && (<div className="mx-3 mt-2 rounded-2xl overflow-hidden shadow-sm" style={{ backgroundColor: "#FFFFFF" }}>
        <div className="px-3 pt-3 pb-2">
          {/* 月份导航 + 视图切换 */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setCalendarDate((prev) => {
                    let m = prev.month - 1, y = prev.year;
                    if (m < 0) { m = 11; y--; }
                    return { year: y, month: m };
                  })
                }
                className="w-6 h-6 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "#FFEBEE" }}
              >
                <ChevronLeft className="w-3.5 h-3.5" style={{ color: "#D32F2F" }} />
              </button>
              <span
                className="text-sm font-semibold whitespace-nowrap"
                style={{ color: "#222222", minWidth: "72px", textAlign: "center" }}
              >
                {calendarDate.year}年{calendarDate.month + 1}月
              </span>
              <button
                onClick={() =>
                  setCalendarDate((prev) => {
                    let m = prev.month + 1, y = prev.year;
                    if (m > 11) { m = 0; y++; }
                    return { year: y, month: m };
                  })
                }
                className="w-6 h-6 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "#FFEBEE" }}
              >
                <ChevronRight className="w-3.5 h-3.5" style={{ color: "#D32F2F" }} />
              </button>
            </div>

            {/* 视图切换 */}
            <div className="flex items-center gap-1 flex-nowrap justify-end">
              {(["balance", "daily", "monthly", "yearly"] as const).map((mode) => {
                const active = calendarMode === mode;
                return (
                  <button
                    key={mode}
                    onClick={() => setCalendarMode(mode)}
                    className="px-2 py-1 rounded-none text-xs font-medium transition-all flex items-center justify-center"
                    style={{
                      backgroundColor: active ? "#D32F2F" : "#F5F5F5",
                      color: active ? "#FFFFFF" : "#757575",
                      borderRadius: 8,
                    }}
                  >
                    {mode === "balance" ? "值" : { daily: "日", monthly: "月", yearly: "年" }[mode]}
                  </button>
                );
              })}
            </div>
          </div>

          {isSelectedStockPortfolio && <div className="mb-2 text-[10px]" style={{ color: '#9E9E9E' }}>
            {ledgerId === 37 ? stockCalendarScopeLabel : selectedStockCalendarScope === 'member' ? '个人日结' : selectedStockCalendarScope === 'total' ? '总盘日结' : '日结'}
            {' · 15:05更新 · 当天A股＋隔夜美股'}
            {stockCalendarLoading ? ' · 加载中' : stockCalendarFetching ? ' · 更新中' : stockCalendarError ? ' · 加载失败，请刷新' : ''}
          </div>}
          {/* 日视图 / 月视图 / 年视图 */}
          {(calendarMode === "balance" || calendarMode === "daily") && (
            <>
              {/* 横向可滑动日历：默认显示周一到周五，周六周日在屏幕外 */}
              <div
                ref={calendarScrollRef}
                style={{
                  overflowX: 'auto',
                  WebkitOverflowScrolling: 'touch',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  touchAction: 'pan-x pan-y',
                }}
              >
                {/* 内容宽度 = 7/5 * 100% ≈ 140%，屏幕只显5列 */}
                <div style={{ width: 'calc(7 / 5 * 100%)' }}>
              {/* 星期标题 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: '2px' }}>
                {["一", "二", "三", "四", "五", "六", "日"].map((d, i) => (
                  <div key={d} className="text-center py-1" style={{ fontSize: '11px', fontWeight: 500, color: i >= 5 ? '#BDBDBD' : '#757575' }}>
                    {d}
                  </div>
                ))}
              </div>
              {/* 日历格子 - 按周行渲染 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {calendarWeeks.map((week, weekIdx) => (
                  <div key={weekIdx} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
                    {week.map((day, colIdx) => {
                      if (day === null) return <div key={`empty-${weekIdx}-${colIdx}`} style={{ height: '50px' }} />;
                      const nonTradingLabel = getNonTradingLabel(day);
                      const dayDateStr2 = getDateStr(day);
                      const hasCryptoPoint = isSelectedStockPortfolio && hasCryptoCalendarPointForDate(stockCalendarPoints, dayDateStr2);
                      const isNonTrading = nonTradingLabel !== null && !hasCryptoPoint;
                      const cellValue = getCellValue(day);
                      const hasRecord = cellValue !== null;
                      const todayMark = isToday(day);
                      // 字体颜色逻辑
                      let valueColor = "#D32F2F";
                      if (hasRecord) {
                        const dateStr = getDateStr(day);
                        if (isSelectedStockPortfolio) {
                          const point = stockCalendarPointByDate.get(dateStr);
                          if (calendarMode === "balance") {
                            // 市值是存量值，不以涨跌色表达，避免误读为收益。
                            valueColor = point?.marketValue === null || point?.marketValue === undefined ? "#9E9E9E" : "#222222";
                          } else {
                            const value = calendarMode === "daily" ? point?.dailyPnl : point?.totalPnl;
                            valueColor = value === undefined || value === null || value === 0
                              ? "#9E9E9E"
                              : value > 0 ? "#D32F2F" : "#4CAF50";
                          }
                        } else if (selectedOrdinaryDownside) {
                          const value = selectedOrdinaryDownside.pointByDate.get(dateStr)?.dailyPnl;
                          const tagStartDate = selectedTag?.name && initialBalancesData?.balances
                            ? String(initialBalancesData.balances[`${selectedTag.name}__startDate`] ?? '') : '';
                          valueColor = calendarMode === 'balance'
                            ? ordinaryCalendarBalanceColor(selectedOrdinaryDownside, dateStr, tagStartDate)
                            : value == null || value === 0 ? '#9E9E9E' : value > 0 ? '#D32F2F' : '#4CAF50';
                        } else if (calendarMode === "daily") {
                          const diff = getDailyDiff(dateStr);
                          valueColor = diff === null ? "#9E9E9E" : diff > 0 ? "#D32F2F" : diff < 0 ? "#4CAF50" : "#9E9E9E";
                        } else {
                          const allDates = Array.from(dayMap.keys()).sort();
                          const idx2 = allDates.indexOf(dateStr);
                          const tagStartDate = selectedTag?.name && initialBalancesData?.balances
                            ? String(initialBalancesData.balances[`${selectedTag.name}__startDate`] ?? '')
                            : '';
                          const isFirstRecord = idx2 === 0;
                          const isStartDate = tagStartDate && dateStr === tagStartDate;
                          if (isFirstRecord || isStartDate) {
                            valueColor = "#222222";
                          } else if (idx2 > 0) {
                            const todayData = dayMap.get(dateStr)!;
                            const prevData = dayMap.get(allDates[idx2 - 1])!;
                            const diff = (todayData.expense + todayData.income) - (prevData.expense + prevData.income);
                            valueColor = diff > 0 ? "#D32F2F" : diff < 0 ? "#4CAF50" : "#9E9E9E";
                          }
                        }
                      }
                      const pauseDateStr = selectedTagPauseDate;
                      const endDateStr = selectedTagEndDate;
                      const stockStartDate = selectedStockOverview?.startDate;
                      const beforeStockStart = Boolean(stockStartDate) && dayDateStr2 < stockStartDate!;
                      const stockFirstDay = Boolean(stockStartDate) && dayDateStr2 === stockStartDate;
                      const stockDayPlaceholder = isSelectedStockPortfolio && !isNonTrading && !hasRecord
                        && dayDateStr2 <= new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
                        && !beforeStockStart
                        ? stockCalendarLoading ? '加载中' : stockCalendarError ? '加载失败' : stockFirstDay ? '首日' : '待更新'
                        : null;
                      const ordinaryDayPlaceholder = selectedOrdinaryDownside && !hasRecord && !isNonTrading
                        && dayDateStr2 <= getBeijingLedgerRecordToday()
                        && (!isMemberFacingLedgerView || !isDateInTagPausePeriod(dayDateStr2, selectedTagPauseHistory))
                        && (!tagEffectiveStartDate || dayDateStr2 >= tagEffectiveStartDate) ? '待更新' : null;
                      // 暂停标志显示在「暂停标志日」(暂停日，非交易日则顺延到下一交易日)那一格，即使该格本身是非交易日也强制显示蓝标
                      const isPauseDay = !(ledgerId === 37 && isSelectedStockPortfolio) && pauseMarkDatesSet.has(dayDateStr2);
                      const isPausedAfter = false; // 暂停后不再灰色，管理员可继续登记
                      const cellBg = isPauseDay ? '#1565C0'
                        : isNonTrading ? '#F0F0F0'
                        : todayMark ? '#FFF3E0' : '#F9F9F9';
                      const cellBorder = isPauseDay ? '1.5px solid #1565C0'
                        : isNonTrading ? '1px solid #E0E0E0'
                        : todayMark ? '1.5px solid #D32F2F' : '1px solid #F0F0F0';
                      const dayNumColor = isNonTrading
                        ? '#BDBDBD'
                        : todayMark ? '#D32F2F' : '#222222';
                      const dayDateStr = getDateStr(day);
                      const dayData = dayMap.get(dayDateStr);
                      const hasImages = !isNonTrading && dayData?.records?.some((r: any) => {
                        if (r.images && Array.isArray(r.images) && r.images.length > 0) return true;
                        if (r.imageUrl) return true;
                        return false;
                      });
                      const hasStocks = !isNonTrading && dayData?.records?.some((r: any) => {
                        return r.stockCodes && Array.isArray(r.stockCodes) && r.stockCodes.length > 0;
                      });
                      const dotColor = (hasImages && hasStocks) ? '#7B1FA2' : hasImages ? '#D32F2F' : hasStocks ? '#1565C0' : null;
                      const isFutureCalendarDay = ledgerId === 37 && dayDateStr > getBeijingLedgerRecordToday();
                      const canOpenCalendarCell = !isFutureCalendarDay && !isNonTrading
                        && !(ledgerId === 37 && canRecordCalendarNumber && !isSelectedStockPortfolio)
                        && (canOpenCalendarDayDetail || Boolean(hasImages) || (isSelectedStockPortfolio && Boolean(selectedTagId)));
                      const canRecordCalendarCell = canRecordCalendarNumber && !isNonTrading
                        && !isSelectedStockPortfolio && Boolean(selectedTagId)
                        && dayDateStr <= new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                      return (
                        <button
                          key={day}
                          onClick={() => {
                            if (canRecordCalendarCell && selectedTagId) {
                              openCalendarNumberEditor(day);
                              return;
                            }
                            if (canOpenCalendarCell) handleDayClick(day);
                          }}
                          disabled={!canOpenCalendarCell && !canRecordCalendarCell}
                          className="rounded-none flex flex-col items-center justify-center transition-all active:scale-95"
                          style={{
                            height: '50px',
                            backgroundColor: cellBg,
                            border: cellBorder,
                            borderRadius: 8,
                            padding: '3px 2px',
                            cursor: canOpenCalendarCell || canRecordCalendarCell ? 'pointer' : 'default',
                            touchAction: canRecordCalendarCell ? 'manipulation' : undefined,
                            position: 'relative',
                          }}
                        >
                          {isPauseDay ? (
                            <>
                              <PauseCircle style={{ width: '16px', height: '16px', color: '#FFFFFF' }} />
                              {hasRecord && (
                                <span style={{ fontSize: '11px', fontWeight: 700, lineHeight: 1.1, color: '#FFFFFF', maxWidth: '100%', overflow: 'visible', whiteSpace: 'nowrap', display: 'block', textAlign: 'center', marginTop: '1px' }}>{cellValue}</span>
                              )}
                            </>
                          ) : (
                            <>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', marginBottom: '1px' }}>
                                <span style={{ fontSize: '12px', fontWeight: 500, lineHeight: 1, color: dayNumColor }}>{day}</span>
                                {dotColor && (
                                  <span style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: dotColor, flexShrink: 0, display: 'inline-block' }} />
                                )}
                                {changeDates.has(dayDateStr) && (
                                  <span style={{ width: '10px', height: '10px', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <svg width="10" height="10" viewBox="0 0 20 20">
                                      <polygon points="10,2 19,18 1,18" fill="#FBBF24" stroke="#222" strokeWidth="1.5" />
                                      <text x="10" y="16" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#222">!</text>
                                    </svg>
                                  </span>
                                )}
                              </span>
                              {isNonTrading ? (
                                <span style={{ fontSize: '9px', fontWeight: 400, lineHeight: 1.1, color: '#BDBDBD', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', textAlign: 'center' }}>
                                  {nonTradingLabel}
                                </span>
                              ) : hasRecord ? (
                                <span style={{ fontSize: '12px', fontWeight: 700, lineHeight: 1.1, color: (() => {
                                  // 判断当前日期是否在某个暂停段内（暂停后、重启前）
                                  const isInPausedSegment = selectedTagPauseHistory.some(item => {
                                    if (!item.pauseDate) return false;
                                    if (dayDateStr2 <= item.pauseDate) return false; // 暂停日当天不算在暂停段内
                                    if (item.resumeDate && dayDateStr2 >= item.resumeDate) return false; // 重启日及之后不算
                                    return true;
                                  });
                                  return isInPausedSegment ? '#222222' : valueColor;
                                })(), maxWidth: '100%', overflow: 'visible', whiteSpace: 'nowrap', display: 'block', textAlign: 'center' }}>
                                  {cellValue}
                                </span>
                              ) : (stockDayPlaceholder || ordinaryDayPlaceholder) ? <span style={{ fontSize: '9px', color: '#BDBDBD' }}>{stockDayPlaceholder || ordinaryDayPlaceholder}</span> : null}
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              </div>{/* end 内容宽度容器 */}
              </div>{/* end 横向滑动容器 */}
            </>
          )}

          {/* 月视图：12个月份格 - 显示该月最后一条与上一个有数据月的最后一条的差値 */}
          {calendarMode === "monthly" && (() => {
            const { year } = calendarDate;
            const months = Array.from({ length: 12 }, (_, i) => i + 1);
            // 按日期升序排列所有数据
            const sorted = [...filteredTransactions].sort((a, b) => a.date.localeCompare(b.date));
            // 整个账本只有一条数据时，所有月都不显示差値
            const totalCount = sorted.length;
            // 每个月的最后一条数据的累计余额
            const monthLastCum = new Map<string, number>();
            sorted.forEach((d) => {
              const ym = d.date.slice(0, 7);
              monthLastCum.set(ym, cumulativeMap.get(d.date) ?? 0);
            });
            // 所有有数据的月份（升序）
            const allMonths = Array.from(monthLastCum.keys()).sort();
            return (
              <div className="grid grid-cols-4 gap-1.5">
                {months.map((m) => {
                  const ym = `${year}-${String(m).padStart(2, "0")}`;
                  const stockMonthPoints = isSelectedStockPortfolio ? stockCalendarPoints.filter((point) => point.date.startsWith(ym)) : [];
                  const ordinaryMonthPoints = selectedOrdinaryDownside?.points.filter(point => point.date.startsWith(ym));
                  const hasData = ordinaryMonthPoints ? ordinaryMonthPoints.length > 0 : isSelectedStockPortfolio ? stockMonthPoints.length > 0 : monthLastCum.has(ym);
                  const nowM = new Date().getMonth() + 1;
                  const nowY = new Date().getFullYear();
                  const isCurrent = year === nowY && m === nowM;
                  // 计算差値：该月最后一条 - 上一个有数据月的最后一条
                  let diff: number | null = ordinaryMonthPoints ? sumOrdinaryDownsideDailyPnl(ordinaryMonthPoints) : isSelectedStockPortfolio ? sumKnownStockDailyPnl(stockMonthPoints) : null;
                  if (!selectedOrdinaryDownside && !isSelectedStockPortfolio && hasData && totalCount > 1) {
                    const idx = allMonths.indexOf(ym);
                    if (idx > 0) {
                      const prevYm = allMonths[idx - 1];
                      diff = (monthLastCum.get(ym) ?? 0) - (monthLastCum.get(prevYm) ?? 0);
                    }
                    // idx === 0 表示是第一个月，但如果还有后续月也不显示（无前序可比）
                  }
                  const sign = diff !== null ? (diff > 0 ? "+" : diff < 0 ? "-" : "") : "";
                  const color = diff !== null ? (diff > 0 ? (isSelectedStockPortfolio || selectedOrdinaryDownside ? "#D32F2F" : "#4CAF50")
                    : diff < 0 ? (isSelectedStockPortfolio || selectedOrdinaryDownside ? "#4CAF50" : "#F44336") : "#9E9E9E") : "#9E9E9E";
                  return (
                    <div
                      key={m}
                      className="rounded-none flex flex-col items-center justify-center py-2"
                      style={{
                        height: '58px',
                        backgroundColor: hasData ? "#FFEBEE" : "#F9F9F9",
                        border: isCurrent ? "1.5px solid #D32F2F" : "1px solid #F0F0F0",
                        borderRadius: 8,
                      }}
                    >
                      <span style={{ fontSize: '13px', fontWeight: 500, color: isCurrent ? "#D32F2F" : "#222222" }}>{m}月</span>
                      {diff !== null && (
                        <span className="font-semibold mt-0.5" style={{ fontSize: "12px", color }}>
                          {sign}{String(Math.floor(Math.abs(diff)))}
                        </span>
                      )}
                      {selectedOrdinaryDownside && diff === null && hasData && <span className="mt-0.5 text-[10px] text-gray-400">待更新</span>}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* 年视图：按年度首尾联动余额的净变化展示，不能累加每日余额快照。 */}
          {calendarMode === "yearly" && (() => {
            const sorted = (isSelectedStockPortfolio ? [] : [...filteredTransactions])
              .filter((d) => !chartEffectiveStartDate || d.date >= chartEffectiveStartDate)
              .sort((a, b) => a.date.localeCompare(b.date));
            const yearLastBalance = new Map<string, number>();
            sorted.forEach((d) => {
              const balance = cumulativeMap.get(d.date);
              if (balance !== undefined) yearLastBalance.set(d.date.slice(0, 4), balance);
            });
            const allYears = isSelectedStockPortfolio
              ? Array.from(new Set(stockCalendarPoints.map((point) => point.date.slice(0, 4)))).sort()
              : selectedOrdinaryDownside ? Array.from(new Set(selectedOrdinaryDownside.points.map(point => point.date.slice(0, 4)))).sort()
              : Array.from(yearLastBalance.keys()).sort();
            if (allYears.length === 0) return <div className="text-xs text-gray-400 py-4 text-center">暂无数据</div>;
            const nowY = String(new Date().getFullYear());
            return (
              <div className="grid grid-cols-3 gap-1.5">
                {allYears.map((y, index) => {
                  const yearRecords = sorted.filter((d) => d.date.startsWith(y));
                  const lastBalance = yearLastBalance.get(y) ?? 0;
                  let change: number | null = null;
                  if (selectedOrdinaryDownside) {
                    change = sumOrdinaryDownsideDailyPnl(selectedOrdinaryDownside.points.filter(point => point.date.startsWith(y)));
                  } else if (isSelectedStockPortfolio) {
                    change = sumKnownStockDailyPnl(stockCalendarPoints.filter((point) => point.date.startsWith(y)));
                  } else if (index > 0) {
                    change = lastBalance - (yearLastBalance.get(allYears[index - 1]) ?? lastBalance);
                  } else if (yearRecords.length > 1) {
                    const firstBalance = cumulativeMap.get(yearRecords[0].date);
                    if (firstBalance !== undefined) change = lastBalance - firstBalance;
                  }
                  const color = change === null ? "#9E9E9E" : change > 0 ? "#D32F2F" : change < 0 ? "#4CAF50" : "#9E9E9E";
                  const sign = change !== null && change > 0 ? "+" : change !== null && change < 0 ? "-" : "";
                  return (
                    <div
                      key={y}
                      className="rounded-none flex flex-col items-center justify-center py-2"
                      style={{
                        height: '58px',
                        backgroundColor: "#F9F9F9",
                        border: y === nowY ? "1.5px solid #D32F2F" : "1px solid #F0F0F0",
                        borderRadius: 8,
                      }}
                    >
                      <span style={{ fontSize: '13px', fontWeight: 500, color: y === nowY ? "#D32F2F" : "#222222" }}>{y}年</span>
                      {change !== null && <span className="font-semibold mt-0.5" style={{ fontSize: "12px", color }}>
                        {formatMoney(Math.abs(change), sign)}
                      </span>}
                      {selectedOrdinaryDownside && change === null && <span className="mt-0.5 text-[10px] text-gray-400">待更新</span>}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </div>)}

      {/* ── 余额变化曲线 ── */}
      {overviewTab !== 'calendar' && (<div
        className="mx-3 mt-2 rounded-2xl shadow-sm mb-4"
        style={{ backgroundColor: "#FFFFFF" }}
      >
        {/* 头部：标题 + 最新余额展示 */}
        <div className="px-4 pt-4 pb-2 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold" style={{ color: "#1A1A1A" }}>{isSelectedStockPortfolio
                ? calendarMode === 'balance' ? `${stockCalendarScopeLabel}市值走势` : `${stockCalendarScopeLabel}盈亏走势` : '余额走势'}</span>
              {selectedTag && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FFEBEE", color: "#D32F2F" }}>
                  {selectedTag.name}
                </span>
              )}
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: "#9E9E9E" }}>
              {calendarMode === 'balance'
                ? (isSelectedStockPortfolio ? '当月日度持仓市值' : '当月日度余额变化')
                : calendarMode === 'daily' ? '当月日盈亏走势' : calendarMode === 'monthly' ? '全年月度盈亏'
                : isSelectedStockPortfolio ? '全部记录日盈亏走势' : '全部记录余额走势'}
            </div>
          </div>
          {/* 日盈亏模式：显示当月所有交易日盈亏累加总和；月/年模式：显示区间变化；余额模式：不显示数字 */}
          {calendarMode === 'daily' && (() => {
            // 日盈亏模式：当月所有交易日的实际回报合计（已剔除本金/提现资金流）。
            const { year, month } = calendarDate;
            const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
            // 与日历同scope：成员仅汇总个人获配日结，owner汇总标签总盘。
            const totalPnl = isSelectedStockPortfolio
              ? sumKnownStockDailyPnl(stockCalendarPoints.filter((point) => point.date.startsWith(monthPrefix)))
              : selectedOrdinaryDownside ? sumOrdinaryDownsideDailyPnl(selectedOrdinaryDownside.points.filter(point => point.date.startsWith(monthPrefix)))
              : Array.from(selectedDailyReturnMap.entries())
                .filter(([date]) => date.startsWith(monthPrefix))
                .reduce((sum, [, dailyReturn]) => sum + (dailyReturn ?? 0), 0);
            const isUp = totalPnl !== null && totalPnl >= 0;
            return (
              <div className="text-right">
                <div className="text-base font-bold" style={{ color: totalPnl === null ? '#BDBDBD' : isUp ? "#D32F2F" : "#4CAF50" }}>
                  {totalPnl === null ? '--' : `${isUp ? '+' : ''}¥${totalPnl.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </div>
                <div className="text-[10px]" style={{ color: "#9E9E9E" }}>{isSelectedStockPortfolio ? '当月已更新日结合计' : '当月盈亏合计'}</div>
              </div>
            );
          })()}
          {(calendarMode === 'monthly' || calendarMode === 'yearly') && chartData.filter((d: any) => d.balance !== null).length > 0 && (() => {
            const validPoints = chartData.filter((d: any) => d.balance !== null);
            const latest = validPoints[validPoints.length - 1];
            const first = validPoints[0];
            const diff = selectedOrdinaryDownside ? sumOrdinaryDownsideDailyPnl(selectedOrdinaryDownside.points.filter(point => calendarMode === 'yearly' || point.date.startsWith(String(calendarDate.year))))
              : isSelectedStockPortfolio ? validPoints.reduce((sum, point) => sum + (point.pnl ?? 0), 0)
              : latest.balance - first.balance;
            const isUp = diff !== null && diff >= 0;
            return (
              <div className="text-right">
                <div className="text-base font-bold" style={{ color: diff === null ? '#BDBDBD' : isUp ? "#D32F2F" : "#4CAF50" }}>
                  {diff === null ? '待更新' : `${isUp ? '+' : ''}¥${diff.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </div>
                <div className="text-[10px]" style={{ color: "#9E9E9E" }}>{isSelectedStockPortfolio ? '区间总盘盈亏' : '区间变化'}</div>
              </div>
            );
          })()}
        </div>

        {chartData.filter((d: any) => d.balance !== null).length === 0 ? (
          <div
            className="flex items-center justify-center py-12 text-sm"
            style={{ color: "#BDBDBD" }}
          >
            {selectedTag ? `「${selectedTag.name}」暂无记录` : "暂无数据，点击日历格子添加记录"}
          </div>
        ) : (() => {
          // 计算Y轴自适应范围：取有效数据的最大最小值，上下各留约15%余量
          const validBalances = chartData
            .map((d: any) => d.balance)
            .filter((v: any) => v !== null && v !== undefined) as number[];
          const costLine = stats.initialBalance > 0 ? stats.initialBalance : undefined;
          let yMin: number | undefined = undefined;
          let yMax: number | undefined = undefined;
          if (validBalances.length > 0) {
            const allValues = costLine ? [...validBalances, costLine] : validBalances;
            const dataMin = Math.min(...allValues);
            const dataMax = Math.max(...allValues);
            const range = dataMax - dataMin;
            const padding = range > 0 ? range * 0.15 : dataMax * 0.02;
            yMin = dataMin - padding;
            yMax = dataMax + padding;
          }
          // 计算成本线在Y轴中的相对位置（用于渐变色分界点）
          // recharts的linearGradient y1=0是顶部，y1=1是底部
          const costLineOffset = (costLine !== undefined && yMin !== undefined && yMax !== undefined)
            ? Math.max(0, Math.min(1, (yMax - costLine) / (yMax - yMin)))
            : 0.5;
          return (
          <div className="px-1 pb-4" style={{ touchAction: 'pan-y' }} onTouchMove={(e) => { e.stopPropagation(); }}>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  {/* 成本线以上红色渐变，以下绿色渐变 */}
                  <linearGradient id="aaBalanceSplitGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D32F2F" stopOpacity={0.35} />
                    <stop offset={`${(costLineOffset * 100).toFixed(1)}%`} stopColor="#D32F2F" stopOpacity={0.12} />
                    <stop offset={`${(costLineOffset * 100).toFixed(1)}%`} stopColor="#4CAF50" stopOpacity={0.12} />
                    <stop offset="100%" stopColor="#4CAF50" stopOpacity={0.35} />
                  </linearGradient>
                  <filter id="chartGlow">
                    <feGaussianBlur stdDeviation="2" result="coloredBlur" />
                    <feMerge>
                      <feMergeNode in="coloredBlur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="2 4" stroke="#F0F0F0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 9, fill: "#BDBDBD", fontWeight: 400 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  padding={{ left: 8, right: 8 }}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: "#BDBDBD", fontWeight: 400 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}万` : String(v)
                  }
                  width={42}
                  domain={yMin !== undefined && yMax !== undefined ? [yMin, yMax] : ['auto', 'auto']}
                  tickCount={4}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1A1A1A",
                    border: "none",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "#FFFFFF",
                    padding: "8px 12px",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
                  }}
                  labelStyle={{ color: "#9E9E9E", fontSize: "10px", marginBottom: 2 }}
                  itemStyle={{ color: "#FFFFFF", fontWeight: 600 }}
                  formatter={(value: number) => [
                    `¥${value.toLocaleString("zh-CN", { minimumFractionDigits: 2 })}`,
                    isSelectedStockPortfolio ? calendarMode === 'balance' ? '总盘市值' : '总盘盈亏' : "余额",
                  ]}
                  cursor={{ stroke: "rgba(211,47,47,0.3)", strokeWidth: 1, strokeDasharray: "4 2" }}
                />
                {/* 成本线（初始金额水平基准线） */}
                {costLine !== undefined && (
                  <ReferenceLine
                    y={costLine}
                    stroke="#888888"
                    strokeWidth={1}
                    strokeDasharray="4 3"
                    label={{
                      value: `成本 ${Math.abs(costLine) >= 10000 ? (costLine / 10000).toFixed(0) + '万' : costLine}`,
                      position: 'insideTopRight',
                      fontSize: 9,
                      fill: '#888888',
                      dy: -4,
                    }}
                  />
                )}
                {/* 余额走势线：成本线以上红，以下绿 */}
                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke={validBalances.length > 0 && validBalances[validBalances.length - 1] >= (costLine ?? 0) ? "#D32F2F" : "#4CAF50"}
                  strokeWidth={2.5}
                  fill="url(#aaBalanceSplitGradient)"
                  connectNulls={true}
                  dot={false}
                  activeDot={{
                    r: 5,
                    fill: "#FFFFFF",
                    stroke: validBalances.length > 0 && validBalances[validBalances.length - 1] >= (costLine ?? 0) ? "#D32F2F" : "#4CAF50",
                    strokeWidth: 2.5,
                    filter: "url(#chartGlow)",
                  }}
                  baseValue={costLine ?? yMin}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          );
        })()}
      </div>)}

      </div>{/* end 可滚动内容区域 */}

      {/* ── 全部模式：多线盈亏增长图表 ── */}
      {selectedTagId === null && (
        <div ref={overviewPageScrollRef} className="flex-1 overflow-y-auto" style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'none', overscrollBehaviorY: 'none' }}>
          {/* ── 标签周期年化表格（在滚动容器内） ── */}
          {allTagsChartData.length > 0 && (
          <div className="mx-3 mt-3 rounded-lg shadow-sm mb-4" style={{ backgroundColor: '#FFFFFF', borderRadius: 8, overflow: overviewTab === 'overview' ? 'visible' : 'hidden' }}>
          {/* 概览表格数据行 */}
          {overviewTab === 'overview' && (() => {
            // 新建普通标签在首次录入日末数据前没有 points；它仍应出现在用户概览中，
            // 以“--”表示尚无回报，而不是被静默隐藏。走势图和日历仍只使用已有点位。
            const visibleTags = allTagsChartData;
            const validTags = visibleTags.filter(t => t.marginCny > 0);
            const stockFocusDate = expectedStockSettlementDate(isNonTradingDateStr);
            const hasStockRows = visibleTags.some((tag) => tag.isStockPortfolio);
            // 计算每个 tag 的数据
            const tagData = visibleTags.map((tag, idx) => {
              const configStartDate = initialBalancesData?.balances ? String(initialBalancesData.balances[`${tag.name}__startDate`] ?? '') : '';
              const firstDate = configStartDate || tag.points[0]?.date;
              const configPauseDate = initialBalancesData?.balances ? String(initialBalancesData.balances[`${tag.name}__pauseDate`] ?? '') : '';
              // 读取 pauseHistory，兼容旧 pauseDate
              const pauseHistoryRaw2 = initialBalancesData?.balances ? (initialBalancesData.balances as any)[`${tag.name}__pauseHistory`] : null;
              let tagPauseHistory2: Array<{ pauseDate: string; resumeDate?: string }> = [];
              if (pauseHistoryRaw2) {
                try { tagPauseHistory2 = JSON.parse(String(pauseHistoryRaw2)); } catch { /* ignore */ }
              } else if (configPauseDate) {
                tagPauseHistory2 = [{ pauseDate: configPauseDate }];
              }
              // 分段合计天数
              const today2 = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
              // 暂停状态与是否已录入首日余额无关。新标签可能尚无 points / startDate，
              // 但一旦已暂停，概览仍必须归入蓝色“已暂停”分组。
              const lastPauseItem2 = tagPauseHistory2[tagPauseHistory2.length - 1];
              let endDate = today2;
              let isPaused = Boolean(lastPauseItem2?.pauseDate && !lastPauseItem2.resumeDate);
              let days = 0;
              if (firstDate) {
                if (tagPauseHistory2.length === 0) {
                  days = Math.max(1, Math.round((new Date(today2).getTime() - new Date(firstDate).getTime()) / 86400000) + 1);
                } else {
                  let segStart = firstDate;
                  for (const item of tagPauseHistory2) {
                    if (!item.pauseDate || item.pauseDate <= segStart) continue;
                    const pauseD = new Date(item.pauseDate);
                    pauseD.setDate(pauseD.getDate() - 1);
                    const segEnd = pauseD.toISOString().slice(0, 10);
                    if (segEnd >= segStart) {
                      days += Math.round((new Date(segEnd).getTime() - new Date(segStart).getTime()) / 86400000) + 1;
                    }
                    segStart = item.resumeDate ?? '';
                  }
                  if (lastPauseItem2?.resumeDate && lastPauseItem2.resumeDate <= today2) {
                    days += Math.max(1, Math.round((new Date(today2).getTime() - new Date(lastPauseItem2.resumeDate).getTime()) / 86400000) + 1);
                    isPaused = false;
                  } else if (lastPauseItem2?.pauseDate && !lastPauseItem2.resumeDate) {
                    isPaused = true;
                  }
                  days = Math.max(1, days);
                }
              }
              if (isPaused && lastPauseItem2?.pauseDate) {
                const pauseD2 = new Date(lastPauseItem2.pauseDate);
                pauseD2.setDate(pauseD2.getDate() - 1);
                endDate = pauseD2.toISOString().slice(0, 10);
              }
              // 读取 pauseHistory 用于回报冻结
              const pnlPauseHistoryRaw = initialBalancesData?.balances ? (initialBalancesData.balances as any)[`${tag.name}__pauseHistory`] : null;
              let pnlPauseHistory: Array<{ pauseDate: string; resumeDate?: string }> = [];
              if (pnlPauseHistoryRaw) { try { pnlPauseHistory = JSON.parse(String(pnlPauseHistoryRaw)); } catch { /* ignore */ } }
              else if (configPauseDate) { pnlPauseHistory = [{ pauseDate: configPauseDate }]; }
              // 计算有效截止日期：若当前处于暂停段，取最近一次暂停日；若重启后则取今天
              const pnlLastItem = pnlPauseHistory[pnlPauseHistory.length - 1];
              const pnlIsPaused = !!pnlLastItem && !pnlLastItem.resumeDate;
              const pnlCutoffDate = pnlIsPaused && pnlLastItem.pauseDate ? pnlLastItem.pauseDate : null;
              // latestPnl：暂停时取暂停日当天或之前的最后一条，否则取最新一条
              const _effectivePoints = pnlCutoffDate
                ? tag.points.filter((p: any) => p.date <= pnlCutoffDate)
                : tag.points;
              const _latestPoint = _effectivePoints[_effectivePoints.length - 1];
              const _prevPoint = _effectivePoints.length >= 2 ? _effectivePoints[_effectivePoints.length - 2] : null;
              // 累计与当日日结分开：最近已确认累计可保留，pending 日收益不能用旧日冒充。
              const stockDisplay = tag.isStockPortfolio ? stockOverviewSettlementDisplay({
                summary: (tag as any).stockSettlementSummary,
                points: (tag as any).stockSettlementPoints ?? _effectivePoints,
                expectedStockDate: stockFocusDate,
                expectedCryptoDate: latestCryptoPortfolioSnapshotDate(),
                cutoffDate: pnlCutoffDate,
              }) : null;
              const ordinaryDownside = (tag as any).ordinaryDownside as OrdinaryDownsideScope | undefined;
              const latestPnl = stockDisplay ? stockDisplay.confirmedTotalPnl
                : ordinaryDownside ? ordinaryDownside.totalPnl : _latestPoint?.pnl ?? 0;
              const latestDate = _latestPoint?.date ?? null;
              // 原始账户金额（日历格子里填的数字）
              const latestBalance = tag.isStockPortfolio && !pnlCutoffDate
                ? ((tag as any).stockSummaryMarketValue ?? (_latestPoint as any)?.balance ?? null)
                : (_latestPoint as any)?.balance ?? null;
              const prevBalance = (_prevPoint as any)?.balance ?? null;
              // 占比（用于今日变动计算）
              const _tagRatio = initialBalancesData?.balances ? Number(initialBalancesData.balances[`${tag.name}__ratio`] ?? 0) : 0;
              // 今日回报 = (昨日余额 + 当日追加本金 − 当日减少本金 − 当日提现 − 今日余额) × 占比。
              // 本金和提现是资金流，不计作盈亏；用户与标签对赌，标签余额下降才是用户收益。
              const todayCapitalChange = Number((_latestPoint as any)?.capitalChangeToday ?? 0);
              const todayWithdraw = Number((_latestPoint as any)?.withdrawToday ?? 0);
              const prevPnl = tag.points.length >= 2 ? (tag.points[tag.points.length - 2]?.pnl ?? 0) : 0;
              // 股票标签已经在服务端按成员的每笔入场价与股票批次计算，绝不能再乘旧版标签比例。
              // 手工余额标签保留原有的资金流剔除公式。
              const tagSettlementDate = stockDisplay?.expectedDate ?? today2;
              const todayPnl = tag.isStockPortfolio
                ? stockDisplay!.dailyPnl
                : ordinaryDownside ? ordinaryDownside.todayPnl
                : (latestBalance !== null && prevBalance !== null)
                  ? (prevBalance + todayCapitalChange - todayWithdraw - latestBalance) * (_tagRatio / 100)
                  : (_tagRatio > 0 && tag.points.length > 0 ? ((latestPnl ?? 0) - prevPnl) * (_tagRatio / 100) : (_tagRatio === 0 ? 0 : (tag.points.length > 0 ? (latestPnl ?? 0) - prevPnl : null)));
              // 概览允许灰显最后有效日；真实今日收益仍保持原值，历史数字不进入今日合计。
              const ordinaryDailyDisplay = ordinaryDownside ? ordinaryOverviewDailyReturn(ordinaryDownside, today2) : null;
              const overviewDailyPnl = ordinaryDownside ? ordinaryDailyDisplay!.amount : todayPnl;
              const overviewDailyDate = ordinaryDownside ? ordinaryDailyDisplay!.date : stockDisplay?.dailyDate ?? latestDate;
              const countedScope = ordinaryDownside ? ordinaryDownsideById.get(ordinaryDownside.categoryId) : undefined;
              const countedLatestPnl = ordinaryDownside ? countedScope?.totalPnl ?? null : latestPnl;
              const countedTodayPnl = ordinaryDownside ? countedScope?.todayPnl ?? null : todayPnl;
              // 仅有效管理角色查看未参与收益的标签时展示已登记余额；不将余额纳入任何收益字段。
              const overviewRecordedBalance = ledgerId === 37 && ['owner', 'admin'].includes(String(ledgerData?.userRole)) && ordinaryDownside
                ? ordinaryOverviewRecordedBalance(ordinaryDownside, today2, initialBalancesData?.balances)
                : null;
              const annualized = latestPnl !== null && tag.marginCny > 0 && days > 0 ? (latestPnl / tag.marginCny / days) * 365 * 100 : null;
              const divAmt = dividendByTag[tag.name] ?? 0;
              return { tag, days, latestPnl, latestDate, todayPnl, countedLatestPnl, countedTodayPnl, overviewDailyPnl, overviewDailyDate, overviewRecordedBalance, stockDisplay, tagSettlementDate, prevPnl, latestBalance, prevBalance, todayCapitalChange, todayWithdraw, annualized, divAmt, isLast: idx === visibleTags.length - 1, isPaused, firstDate, endDate };
            });
            // 排序逻辑：默认（无手动排序）时暂停的排最下面；用户手动排序时参与全局排序
            const sortedTagData = overviewSort ? [...tagData].sort((a, b) => {
              let va = 0, vb = 0;
              // “今日”未更新的标签固定置后，避免升序时因空值排到最上面。
              if (overviewSort.col === 'today') {
                const aMissing = a.todayPnl === null;
                const bMissing = b.todayPnl === null;
                if (aMissing !== bMissing) return aMissing ? 1 : -1;
                va = a.todayPnl ?? 0;
                vb = b.todayPnl ?? 0;
              }
              else if (overviewSort.col === 'days') { va = a.days; vb = b.days; }
              else if (overviewSort.col === 'ratio') {
                const ra = initialBalancesData?.balances ? Number(initialBalancesData.balances[`${a.tag.name}__ratio`] ?? 0) : 0;
                const rb = initialBalancesData?.balances ? Number(initialBalancesData.balances[`${b.tag.name}__ratio`] ?? 0) : 0;
                va = ra; vb = rb;
              }
              else if (overviewSort.col === 'amount') { va = a.tag.marginCny; vb = b.tag.marginCny; }
              else if (overviewSort.col === 'pnl') {
                if ((a.latestPnl === null) !== (b.latestPnl === null)) return a.latestPnl === null ? 1 : -1;
                va = a.latestPnl ?? 0; vb = b.latestPnl ?? 0;
              }
              else if (overviewSort.col === 'annualized') { va = a.annualized ?? -Infinity; vb = b.annualized ?? -Infinity; }
              else if (overviewSort.col === 'dividend') { va = a.divAmt; vb = b.divAmt; }
              return overviewSort.dir === 'desc' ? vb - va : va - vb;
            }) : [...tagData].sort((a, b) => {
              // 默认排序：R1 固定首位，暂停(isPaused)的其余标签排最下面。
              if (isR1Tag(a.tag.name) && !isR1Tag(b.tag.name)) return -1;
              if (!isR1Tag(a.tag.name) && isR1Tag(b.tag.name)) return 1;
              if (a.isPaused && !b.isPaused) return 1;
              if (!a.isPaused && b.isPaused) return -1;
              return 0; // 同状态保持原始顺序
            });
            // 汇总行数据
            const totalMargin = validTags.reduce((s, t) => s + t.marginCny, 0);
            // 股票未知不得按0凑完整合计；旧已确认累计准确注明各行截止日期。
            const totalPnlDisplay = aggregateOverviewPnl(tagData.map(td => ({ ...td, latestPnl: td.countedLatestPnl })));
            const totalPnl = totalPnlDisplay.total;
            overviewTotalPnlRef.current = totalPnl;
            const weightedDenominator = validTags.reduce((s, t) => {
              const configSD = initialBalancesData?.balances ? String(initialBalancesData.balances[`${t.name}__startDate`] ?? '') : '';
              const firstDate = configSD || t.points[0]?.date;
              const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
              const days = firstDate ? Math.max(1, Math.round((new Date(today).getTime() - new Date(firstDate).getTime()) / 86400000) + 1) : 1;
              return s + t.marginCny * (days / 365);
            }, 0);
            const weightedAnnualized = totalPnl !== null && weightedDenominator > 0 ? (totalPnl / weightedDenominator) * 100 : null;
            const totalDividend = Object.values(dividendByTag).reduce((s, v) => s + v, 0);
            // 右侧表头和数据网格必须共用同一组绝对轨道宽度；不能按各自内容自适应，
            // 否则在横向滑动时会出现标题与数字列宽不同、错位的情况。
            // 年化焦点需要向右移动至 280px；窄屏下通过扩展末列而非留白，确保年化列可完全贴近名称列。
            const annualizedFocusTail = overviewFocusMetric === 'annualized' ? 12 : 0;
            const rightGridCols = `64px 1px 72px 1px 72px 1px 68px 1px 64px 1px 64px 1px ${52 + annualizedFocusTail}px`;
            // 所有轨道基础和为 462px；年化焦点时把额外空间并入末列“占比”，避免产生右侧白边。
            const rightGridWidth = `${462 + annualizedFocusTail}px`;
            const overviewTableWidth = `${566 + annualizedFocusTail}px`;
            // 日期只在列标题显示当天；各行用颜色区分当天与历史数据。
            const _nowBeijing = new Date(Date.now() + 8 * 3600 * 1000);
            const _latestDataDate = _nowBeijing.toISOString().slice(0, 10);
            const settlementDates = Array.from(new Set(tagData.map(td => td.tagSettlementDate)));
            const todayColTitle = shortSettlementDate(_latestDataDate);
            const todayColTooltip = tagData.map(td => `${td.tag.name}：${td.stockDisplay?.dailyTitle ?? `${_latestDataDate}当日回报`}`).join('；');
            const stockSettlementCaption = Array.from(new Set(tagData.filter(td => td.stockDisplay).map(td =>
              `${td.stockDisplay!.usesCryptoPolicy ? '混合组合自然日日结' : '股票最近交易日日结'} ${shortSettlementDate(td.tagSettlementDate)}`))).join(' · ');
            // 内容宽度：前4列占满屏幕，金额/年化/分红/占比全部溢出到右侧
            // 前4列占满屏幕：104px名称 + 3个1px分隔线 + 3个1fr内容列 = 100%
            // 溢出列：金额(70px)+分隔(1px)+年化(64px)+分隔(1px)+分红(64px)+分隔(1px)+占比(52px) = 253px
            // 表头行高与数据行一致：py-2
            const cellCls = 'px-1 font-medium text-center flex items-center justify-center';
            const dataCellCls = 'px-1 text-center flex items-center justify-center';
            const rowHeight = 36; // 左右两侧统一行高，保证对齐
            const dataCellStyle = { whiteSpace: 'nowrap' as const };
            const dividerStyle = { backgroundColor: '#F0F0F0', width: 1, alignSelf: 'stretch' as const };
            // 纵向滚动时，概览标题行固定在滚动容器顶部；横向滚动仍由右侧容器处理。
            const stickyOverviewHeaderStyle = { position: 'sticky' as const, top: 0, zIndex: 10, backgroundColor: '#FFFFFF', boxShadow: '0 1px 0 #F5F5F5' };
            // 排序箭头辅助
            const SortArrow = ({ col }: { col: OverviewSortColumn }) => {
              if (!overviewSort || overviewSort.col !== col) return <span style={{ color: '#D0D0D0', fontSize: 7, marginLeft: 1 }}>▼</span>;
              return <span style={{ color: '#1565C0', fontSize: 7, marginLeft: 1 }}>{overviewSort.dir === 'desc' ? '▼' : '▲'}</span>;
            };
            const sortHeaderCls = cellCls + ' cursor-pointer select-none';
            // 暂停标签默认合并为一条汇总行；展开后恢复逐标签行，汇总行随即隐藏。
            const pausedTagData = sortedTagData.filter((td) => td.isPaused);
            const showPausedSummary = !showPausedTagDetails && pausedTagData.length > 0;
            const displayedTagData = showPausedSummary
              ? sortedTagData.filter((td) => !td.isPaused)
              : sortedTagData;
            const pausedSummaryTodayItems = pausedTagData.filter((td) => td.todayPnl !== null);
            const pausedSummaryHasToday = pausedSummaryTodayItems.length > 0 && pausedSummaryTodayItems.length === pausedTagData.length;
            const pausedSummaryTodayPnl = pausedSummaryTodayItems.reduce((sum, td) => sum + (td.todayPnl ?? 0), 0);
            const pausedSummaryPnlDisplay = aggregateOverviewPnl(pausedTagData);
            const pausedSummaryPnl = pausedSummaryPnlDisplay.total;
            const pausedSummaryMargin = pausedTagData.reduce((sum, td) => sum + td.tag.marginCny, 0);
            const pausedSummaryDividend = pausedTagData.reduce((sum, td) => sum + td.divAmt, 0);
            const activeFocusOption = OVERVIEW_FOCUS_OPTIONS.find((option) => option.key === overviewFocusMetric)!;
            const focusSortActive = overviewSort?.col === overviewFocusMetric;
            // 押金汇总只统计当前仍在进行中的标签；暂停标签的历史押金保留在各自明细中，
            // 但不能混入用户当前应补缴的总额。
            const activeMarginItems = tagData
              .filter((item) => !item.isPaused)
              .map((item) => {
                const actualDeposit = Number(item.tag.marginCny || 0);
                const rawRequiredDeposit = item.tag.isStockPortfolio
                  ? (item.latestBalance === null ? 0 : Number(item.latestBalance) * 0.2)
                  : (Number(item.tag.initialBalance || 0) + Number(capitalByTag[item.tag.name] || 0))
                    * (Number(initialBalancesData?.balances?.[`${item.tag.name}__ratio`] ?? 100) / 100)
                    * 0.2;
                const requiredDeposit = Number.isFinite(rawRequiredDeposit) ? Math.max(0, rawRequiredDeposit) : 0;
                const tagAlias = String((initialBalancesData?.balances as any)?.[`${item.tag.name}__alias`] || item.tag.name);
                return {
                  tagName: item.tag.name,
                  tagAlias,
                  requiredDeposit,
                  actualDeposit,
                  shortfall: requiredDeposit - actualDeposit,
                };
              });
            const activeRequiredDeposit = activeMarginItems.reduce((sum, item) => sum + item.requiredDeposit, 0);
            const activeActualDeposit = activeMarginItems.reduce((sum, item) => sum + item.actualDeposit, 0);
            const activeMarginShortfall = activeRequiredDeposit - activeActualDeposit;
            const activeMarginProgress = activeRequiredDeposit > 0
              ? Math.min(100, Math.max(0, (activeActualDeposit / activeRequiredDeposit) * 100))
              : 0;
            const formatMarginTotal = (value: number) => `¥${Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
            const activeMarginShortfallText = activeMarginShortfall > 0
              ? formatMarginTotal(activeMarginShortfall)
              : activeMarginShortfall < 0
                ? `已超交 ${formatMarginTotal(activeMarginShortfall)}`
                : '¥0';
            const openActiveMarginSummary = () => {
              focusOverviewMetric('amount');
              if (overviewSort?.col === 'amount') setOverviewSort(null);
              setShowActiveMarginSummary(true);
            };
            return (
              <>
              <div className="flex items-center gap-1 overflow-x-auto px-2 py-2" style={{ borderBottom: '1px solid #F5F5F5', scrollbarWidth: 'none' }}>
                <span className="mr-1 shrink-0 text-[11px] font-medium" style={{ color: '#9E9E9E' }}>焦点</span>
                {OVERVIEW_FOCUS_OPTIONS.map((option) => {
                  const active = overviewFocusMetric === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => {
                        if (option.key === 'amount') {
                          openActiveMarginSummary();
                          return;
                        }
                        setShowActiveMarginSummary(false);
                        focusOverviewMetric(option.key);
                        // 切换观察指标时不沿用其他指标的旧排序，避免列表顺序造成误判。
                        if (overviewSort?.col !== option.key) setOverviewSort(null);
                      }}
                      className="shrink-0 px-2 py-1 text-xs font-medium"
                      style={{ borderRadius: 5, backgroundColor: active ? '#D32F2F' : '#FFFFFF', color: active ? '#FFFFFF' : '#757575', border: active ? '1px solid #D32F2F' : '1px solid #E8E8E8' }}
                      aria-pressed={active}
                      aria-label={option.key === 'amount' ? '查看进行中标签押金汇总' : `将${option.label}列置于名称列旁`}
                    >
                      {option.label}
                    </button>
                  );
                })}
                {overviewFocusMetric !== 'amount' && <button
                  type="button"
                  onClick={() => handleOverviewSort(overviewFocusMetric)}
                  className="ml-1 shrink-0 px-2 py-1 text-xs font-medium"
                  style={{ borderRadius: 5, backgroundColor: focusSortActive ? '#E3F2FD' : '#FFFFFF', color: focusSortActive ? '#1565C0' : '#757575', border: focusSortActive ? '1px solid #90CAF9' : '1px solid #E8E8E8' }}
                  aria-label={`按${activeFocusOption.label}排序`}
                >
                  {focusSortActive ? (overviewSort?.dir === 'desc' ? '降序↓' : '升序↑') : '排序'}
                </button>}
              </div>
              {hasStockRows && <div className="px-3 py-1 text-[10px]" style={{ color: '#9E9E9E' }}>
                {stockSettlementCaption} · 15:05更新 · 个人已确认累计按行注明截至日期
                {stockTagOverviewQuery.isPending ? ' · 加载中' : stockTagOverviewQuery.isFetching ? ' · 更新中' : ''}
              </div>}
              {showActiveMarginSummary && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 flex items-center justify-center px-5" style={{ zIndex: 10000 }} onClick={() => setShowActiveMarginSummary(false)}>
                  <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }} />
                  <section className="active-margin-summary-scroll relative w-full max-w-sm overflow-y-auto rounded-2xl bg-white shadow-xl" style={{ maxHeight: '90dvh', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', overscrollBehavior: 'contain', scrollbarWidth: 'auto', scrollbarColor: '#708797 #E8EEF2' }} aria-label="进行中标签押金汇总" onClick={(event) => event.stopPropagation()}>
                    <style>{`
                      .active-margin-summary-scroll::-webkit-scrollbar { width: 10px; }
                      .active-margin-summary-scroll::-webkit-scrollbar-track { background: #E8EEF2; border-radius: 10px; }
                      .active-margin-summary-scroll::-webkit-scrollbar-thumb { background: #708797; border: 2px solid #E8EEF2; border-radius: 10px; }
                    `}</style>
                    <div className="flex items-center justify-between gap-3 px-4 py-2" style={{ borderBottom: '1px solid #E7EDF3' }}>
                      <div className="flex min-w-0 items-baseline gap-2">
                        <div className="text-sm font-bold" style={{ color: '#263442' }}>进行中标签押金</div>
                        <div className="truncate text-[10px]" style={{ color: '#7A8794' }}>{activeMarginItems.length} 项，仅进行中</div>
                      </div>
                      <button type="button" onClick={() => setShowActiveMarginSummary(false)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: '#F3F5F7', color: '#6D7B88' }} aria-label="关闭进行中标签押金汇总"><X size={15} /></button>
                    </div>
                    <div className="px-4 py-1">
                      <div className="grid items-center border-b px-0.5 pb-1 text-[9px]" style={{ gridTemplateColumns: 'minmax(0, 1fr) 72px 72px 72px', color: '#8A99A8', borderColor: '#E7EDF3' }}>
                        <span>标签</span><span className="border-l pl-1.5 text-right" style={{ borderColor: '#E7EDF3' }}>需交</span><span className="border-l pl-1.5 text-right" style={{ borderColor: '#E7EDF3' }}>已交</span><span className="border-l pl-1.5 text-right" style={{ borderColor: '#E7EDF3' }}>缺口</span>
                      </div>
                      {activeMarginItems.map((item, index) => (
                        <div key={item.tagName} className="grid items-center border-b px-0.5 py-1 text-[10px]" style={{ gridTemplateColumns: 'minmax(0, 1fr) 72px 72px 72px', borderColor: '#EDF1F4' }}>
                          <span className="min-w-0 truncate font-medium" style={{ color: '#424242' }}><span className="mr-1 text-[9px]" style={{ color: '#8A99A8' }}>{index + 1}.</span>{item.tagAlias}</span>
                          <span className="whitespace-nowrap border-l pl-1.5 text-right font-mono" style={{ color: '#1F4E79', borderColor: '#EDF1F4' }}>{formatMarginTotal(item.requiredDeposit)}</span>
                          <span className="whitespace-nowrap border-l pl-1.5 text-right font-mono" style={{ color: '#424242', borderColor: '#EDF1F4' }}>{formatMarginTotal(item.actualDeposit)}</span>
                          <span className="whitespace-nowrap border-l pl-1.5 text-right font-mono" style={{ color: item.shortfall > 0 ? '#C62828' : item.shortfall < 0 ? '#2E7D32' : '#7A8794', borderColor: '#EDF1F4' }}>{item.shortfall > 0 ? formatMarginTotal(item.shortfall) : item.shortfall < 0 ? `超${formatMarginTotal(item.shortfall)}` : '¥0'}</span>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-dashed px-4 py-2" style={{ borderColor: '#C9D5E0', backgroundColor: '#FCFDFE' }}>
                      <div className="grid grid-cols-3 divide-x text-center text-[10px]" style={{ color: '#72808D' }}>
                        <div className="px-1"><div>总所需</div><div className="text-xs font-bold font-mono" style={{ color: '#1F4E79' }}>{formatMarginTotal(activeRequiredDeposit)}</div></div>
                        <div className="px-1"><div>总已交</div><div className="text-xs font-bold font-mono" style={{ color: '#424242' }}>{formatMarginTotal(activeActualDeposit)}</div></div>
                        <div className="px-1"><div>总缺口</div><div className="text-xs font-bold font-mono" style={{ color: activeMarginShortfall > 0 ? '#C62828' : activeMarginShortfall < 0 ? '#2E7D32' : '#757575' }}>{activeMarginShortfallText}</div></div>
                      </div>
                      <div className="mt-1.5 overflow-hidden rounded-full" role="progressbar" aria-label="进行中标签押金覆盖进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(activeMarginProgress)} style={{ height: 3, backgroundColor: '#F3B6B6' }}>
                        <div style={{ width: `${activeMarginProgress}%`, height: '100%', borderRadius: 999, backgroundColor: '#86C99A', transition: 'width 300ms ease' }} />
                      </div>
                      <div className="mt-0.5 text-center text-[10px]" style={{ color: '#7A8794' }}>进行中标签押金覆盖 {activeMarginProgress.toFixed(0)}%</div>
                    </div>
                  </section>
                </div>,
                document.body,
              )}
              {/* 单一原生滚动层：保留手机端横向、纵向手势滚动；表头和数据共同横向移动。 */}
              <div ref={overviewNativeScrollRef} style={{ position: 'relative', isolation: 'isolate', overflowX: 'auto', overflowY: 'auto', maxHeight: overviewScrollMaxHeight ? `${overviewScrollMaxHeight}px` : 'calc(100dvh - 260px)', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', msOverflowStyle: 'none', overscrollBehavior: 'none', overscrollBehaviorX: 'none', overscrollBehaviorY: 'none', touchAction: 'pan-x pan-y', backgroundColor: '#FFFFFF' }}>
                {/* 表头直接挂在原生滚动层：iOS 从第13项继续上滑时仍保持固定，不受名称列移动端合成层影响。 */}
                <div style={{ display: 'flex', width: overviewTableWidth, minWidth: overviewTableWidth, position: 'sticky', top: 0, zIndex: 50, backgroundColor: '#FFFFFF', boxShadow: '0 1px 0 #F5F5F5' }}>
                  <div className={cellCls} style={{ width: 104, minWidth: 104, maxWidth: 104, flexShrink: 0, position: 'sticky', left: 0, zIndex: 60, borderRight: '1px solid #F0F0F0', backgroundColor: '#FFFFFF', boxShadow: '2px 0 0 #FFFFFF, 3px 0 0 #F0F0F0', height: rowHeight }}>
                    <span style={{ color: '#9E9E9E', fontSize: 12 }}>名称</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: rightGridCols, backgroundColor: '#FFFFFF', width: rightGridWidth }}>
                    <div className={sortHeaderCls} title={todayColTooltip} style={{ borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => handleOverviewSort('today')}><span style={{ color: overviewSort?.col === 'today' ? '#1565C0' : '#9E9E9E' }}>{todayColTitle}</span><SortArrow col="today" /></div>
                    <div style={{ ...dividerStyle, borderBottom: '1px solid #F5F5F5' }} />
                    <div className={sortHeaderCls} style={{ borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => handleOverviewSort('pnl')}><span style={{ color: overviewSort?.col === 'pnl' ? '#1565C0' : '#9E9E9E' }}>回报￥</span><SortArrow col="pnl" /></div>
                    <div style={{ ...dividerStyle, borderBottom: '1px solid #F5F5F5' }} />
                    <div className={cellCls + ' cursor-pointer select-none'} style={{ position: 'relative', borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => { if (overviewSort?.col === 'amount') setOverviewSort(null); setShowActiveMarginSummary(true); }} aria-label="查看进行中标签押金汇总">
                      <span style={{ position: 'absolute', left: 4, right: 4, top: '50%', transform: 'translateY(-50%)', color: '#9E9E9E', lineHeight: 1, textAlign: 'center', textDecoration: 'underline', textDecorationStyle: 'dashed', textDecorationColor: '#9E9E9E', textUnderlineOffset: '2px' }}>押金￥</span>
                      <span className="block overflow-hidden rounded-full" role="progressbar" aria-label="进行中标签总押金覆盖进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(activeMarginProgress)} title={`进行中标签总押金覆盖 ${activeMarginProgress.toFixed(0)}%`} style={{ position: 'absolute', left: '50%', top: 28, transform: 'translateX(-50%)', width: 56, height: 2, backgroundColor: '#EF5350' }}>
                        <span className="block h-full rounded-full" style={{ width: `${activeMarginProgress}%`, backgroundColor: '#86EFAC', transition: 'width 300ms ease' }} />
                      </span>
                    </div>
                    <div style={{ ...dividerStyle, borderBottom: '1px solid #F5F5F5' }} />
                    <div className={sortHeaderCls} style={{ borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => handleOverviewSort('dividend')}>
                      <span
                        style={{ color: canManageDividends ? '#1565C0' : '#9E9E9E', textDecoration: canManageDividends ? 'underline' : 'none', textDecorationStyle: 'dashed', textUnderlineOffset: '2px', cursor: canManageDividends ? 'pointer' : 'default' }}
                        onClick={(e) => {
                          if (!canManageDividends) return;
                          e.stopPropagation();
                          setLocation(`/ledger/${ledgerId}/aa-dividend-manage${viewAsUserId ? `?viewAs=${viewAsUserId}` : ''}`);
                        }}
                      >分红￥</span><SortArrow col="dividend" />
                    </div>
                    <div style={{ ...dividerStyle, borderBottom: '1px solid #F5F5F5' }} />
                    <div className={sortHeaderCls} style={{ borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => handleOverviewSort('annualized')}><span style={{ color: overviewSort?.col === 'annualized' ? '#1565C0' : '#9E9E9E' }}>年化</span><SortArrow col="annualized" /></div>
                    <div style={{ ...dividerStyle, borderBottom: '1px solid #F5F5F5' }} />
                    <div className={sortHeaderCls} style={{ borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => handleOverviewSort('days')}><span style={{ color: overviewSort?.col === 'days' ? '#1565C0' : '#9E9E9E' }}>周期</span><SortArrow col="days" /></div>
                    <div style={{ ...dividerStyle, borderBottom: '1px solid #F5F5F5' }} />
                    <div className={sortHeaderCls} style={{ borderBottom: '1px solid #F5F5F5', fontSize: 12, height: rowHeight }} onClick={() => handleOverviewSort('ratio')}><span style={{ color: overviewSort?.col === 'ratio' ? '#1565C0' : '#9E9E9E' }}>占比</span><SortArrow col="ratio" /></div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'stretch', width: overviewTableWidth, minWidth: overviewTableWidth }}>
                {/* ── 左侧固定名称列 ── */}
                <div style={{ width: 104, minWidth: 104, maxWidth: 104, flexShrink: 0, borderRight: '1px solid #F0F0F0', position: 'sticky', left: 0, zIndex: 40, isolation: 'isolate', backgroundColor: '#FFFFFF', boxShadow: '2px 0 0 #FFFFFF, 3px 0 0 #F0F0F0', display: 'flex', flexDirection: 'column' }}>
                  {/* 数据行名称格 */}
                  {displayedTagData.map(({ tag, isPaused }, displayedIndex) => {
                    const rowBorder2 = displayedIndex === displayedTagData.length - 1 && !showPausedSummary ? 'none' : '1px solid #F9F9F9';
                    const tagAlias2 = (initialBalancesData?.balances as any)?.[`${tag.name}__alias`] ?? '';
                    const displayName2 = tagAlias2 || tag.name;
                    return (
                      <div key={`${tag.name}-name-left`} className="flex items-center justify-start gap-1" style={{ position: 'relative', zIndex: 1, borderBottom: rowBorder2, backgroundColor: '#FFFFFF', flex: '0 0 auto', height: 36, paddingLeft: 6, paddingRight: 2, overflow: 'hidden' }}>
                        <span style={{ minWidth: 14, height: 14, padding: '0 2px', borderRadius: 3, backgroundColor: isPaused ? '#1565C0' : '#D32F2F', color: '#FFFFFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, lineHeight: 1, flexShrink: 0 }}>
                          <span style={{ display: 'inline-block', transform: 'translateY(1px)' }}>{displayedIndex + 1}</span>
                        </span>
                        <span
                          style={{ fontSize: 13, fontWeight: 500, color: '#1A1A1A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, minWidth: 0, cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dashed', textDecorationColor: '#999', textUnderlineOffset: '2px' }}
                          onPointerDown={(e) => {
                            let fired = false;
                            const t = setTimeout(() => {
                              fired = true;
                              e.stopPropagation();
                              setAliasEditTag(tag.name);
                              setAliasEditValue(tagAlias2);
                            }, 500);
                            const cancel = () => {
                              clearTimeout(t);
                              if (!fired) setAliasInfoTag(tag.name);
                            };
                            (e.target as HTMLElement).addEventListener('pointerup', cancel, { once: true });
                            (e.target as HTMLElement).addEventListener('pointermove', () => clearTimeout(t), { once: true });
                          }}
                        >{displayName2}</span>
                      </div>
                    );
                  })}
                  {showPausedSummary && (
                    <button
                      type="button"
                      onClick={() => setShowPausedTagDetails(true)}
                      className="flex items-center justify-start gap-1 text-left"
                      style={{ border: 'none', borderBottom: '1px solid #F9F9F9', background: '#F3F7FF', flex: '0 0 auto', height: 36, paddingLeft: 6, paddingRight: 4, color: '#1565C0', cursor: 'pointer' }}
                      aria-label={`展开 ${pausedTagData.length} 位已暂停人员的详情`}
                    >
                      <ChevronRight size={13} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>已暂停 {pausedTagData.length} 人</span>
                    </button>
                  )}
                  {/* 合计名称格 */}
                  {visibleTags.length > 0 && (
                    <div className="px-1 flex items-center justify-center" style={{ position: 'relative', zIndex: 1, borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', borderRadius: '0 0 0 8px', flex: '0 0 auto', height: 36 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: '#9E9E9E' }}>合计</span>
                    </div>
                  )}
                </div>
                {/* ── 右侧：与数据共用同一原生横向滚动层 ── */}
                <div style={{ position: 'relative', zIndex: 0, flex: '0 0 auto', width: rightGridWidth, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: rightGridCols, backgroundColor: '#fff', width: rightGridWidth }}>
                    {/* 数据行右侧各列 */}
                {displayedTagData.map(({ tag, days, latestPnl, latestDate, todayPnl, overviewDailyPnl, overviewDailyDate, overviewRecordedBalance, stockDisplay, tagSettlementDate, prevPnl, latestBalance, prevBalance, todayCapitalChange, todayWithdraw, annualized, divAmt, isPaused, firstDate, endDate }, displayedIndex) => {
                      // 判断是否需要灰色：北京时间交易日 15:00后且最新数据不是今天
                      const _nowBJ = new Date(Date.now() + 8 * 3600 * 1000);
                      const _todayBJ = _nowBJ.toISOString().slice(0, 10);
                      const _hourBJ = _nowBJ.getUTCHours();
                      const _dowBJ = _nowBJ.getUTCDay(); // 0=周日,6=周六
                      const _isTradeDay = _dowBJ >= 1 && _dowBJ <= 5;
                      const _isStale = !tag.isStockPortfolio && _isTradeDay && _hourBJ >= 15 && latestDate !== _todayBJ;
                      // 是否当天已更新：该用户最新数据日期 = 全局最新日期
                      const _isTodayNonTradeDay = false; // 已废弃交易日判断
                      const _isTagUpdatedToday = overviewDailyDate === _latestDataDate;
                      const _showTodayPnl = overviewDailyPnl !== null;
                  const rowBorder = displayedIndex === displayedTagData.length - 1 && !showPausedSummary ? 'none' : '1px solid #F9F9F9';
                  return (
                    <>
                      {/* 今日变动：已更新彩色，未更新灰色显示数字；可点击展示计算过程 */}
                      {(() => {
                        const _todayPnlColor = !_showTodayPnl || overviewDailyPnl === null ? '#BDBDBD'
                          : !_isTagUpdatedToday ? '#BDBDBD'
                          : overviewDailyPnl === 0 ? '#1A1A1A'
                          : overviewDailyPnl > 0 ? '#D32F2F' : '#388E3C';
                        const _todayPnlText = formatOverviewDailyReturn(overviewDailyPnl);
                        const recordedBalance = nullableOrdinaryNumber(overviewRecordedBalance?.amount);
                        const recordedBalanceColor = recordedBalance !== null && overviewRecordedBalance && (tag as any).ordinaryDownside
                          ? overviewRecordedBalance.date === _latestDataDate
                            ? ordinaryCalendarBalanceColor((tag as any).ordinaryDownside, overviewRecordedBalance.date)
                            : '#BDBDBD'
                          : _todayPnlColor;
                        const _ratioNum = initialBalancesData?.balances ? Number(initialBalancesData.balances[`${tag.name}__ratio`] ?? ((tag as any).ordinaryDownside ? 100 : 0)) : 0;
                        const _prevDate = tag.isStockPortfolio
                          ? ((tag.points[tag.points.length - 1] as any)?.stockPreviousDate ?? '')
                          : tag.points.length >= 2 ? (tag.points[tag.points.length - 2]?.date ?? '') : '';
                        const _isFirstStockSettlement = !!tag.isStockPortfolio && tag.points.length === 1;
                        const _canShowDetail = recordedBalance === null && _showTodayPnl && overviewDailyPnl !== null;
                        return (
                          <div className={dataCellCls} style={{ borderBottom: rowBorder, height: rowHeight }}>
                            <span
                              title={overviewRecordedBalance ? `${overviewRecordedBalance.date}已登记余额` : (tag as any).ordinaryDownside && overviewDailyDate ? `${overviewDailyDate}日度回报` : stockDisplay?.dailyTitle}
                              style={{ fontSize: 13, color: recordedBalanceColor, cursor: _canShowDetail ? 'pointer' : 'default',
                                textDecoration: _canShowDetail ? 'underline' : 'none', textDecorationStyle: 'dashed',
                                textDecorationColor: _todayPnlColor, textUnderlineOffset: '2px', whiteSpace: 'normal', wordBreak: 'break-all', textAlign: 'center' }}
                              onClick={(e) => {
                                if (!_canShowDetail) return;
                                e.stopPropagation();
                                setDailyPnlDetail({
                                  tagName: tag.name,
                                  isStockPortfolio: !!tag.isStockPortfolio,
                                  ordinaryDownside: (tag as any).ordinaryDownside,
                                  isFirstSettlement: _isFirstStockSettlement,
                                  latestDate: overviewDailyDate ?? latestDate,
                                  previousDate: stockDisplay?.dailyPoint?.previousDate ?? _prevDate,
                                  todayPnl: Number(overviewDailyPnl),
                                  previousBalance: prevBalance ?? null,
                                  latestBalance: latestBalance ?? null,
                                  capitalChange: Number(todayCapitalChange ?? 0),
                                  withdraw: Number(todayWithdraw ?? 0),
                                  ratio: _ratioNum,
                                  previousPnl: Number(prevPnl ?? 0),
                                  latestPnl: Number(latestPnl ?? 0),
                                });
                              }}
                            >{recordedBalance !== null ? formatOverviewDailyReturn(recordedBalance) : _todayPnlText}{recordedBalance !== null
                              ? <span className="block text-[9px] font-normal" style={{ color: '#9E9E9E' }}>余额</span>
                              : overviewDailyPnl === null && <span className="block text-[9px] font-normal" style={{ color: '#9E9E9E' }}>待更新</span>}</span>
                          </div>
                        );
                      })()}
                      <div style={{ ...dividerStyle, borderBottom: rowBorder }} />
                      {/* 回报 */}
                      <div className={dataCellCls} style={{ borderBottom: rowBorder, whiteSpace: 'normal', wordBreak: 'break-all', fontSize: 13, height: rowHeight }}>
                        {(() => {
                          const pnlColor = _isStale || latestPnl === null ? '#BDBDBD' : latestPnl > 0 ? '#D32F2F' : latestPnl < 0 ? '#388E3C' : '#1A1A1A';
                          const pnlText = stockDisplay || (tag as any).ordinaryDownside ? formatOverviewPnl(latestPnl)
                            : latestPnl !== 0 && latestPnl !== null ? formatOverviewPnl(latestPnl) : '--';
                          const fmt = (d: string) => { const [, m, dd] = d.split('-'); return `${Number(m)}月${Number(dd)}日`; };
                          // 构建分段详情
                          const pnlHistoryForAlert = (() => {
                            const raw = initialBalancesData?.balances ? (initialBalancesData.balances as any)[`${tag.name}__pauseHistory`] : null;
                            if (raw) { try { return JSON.parse(String(raw)); } catch { /* ignore */ } }
                            const legacy = initialBalancesData?.balances ? String(initialBalancesData.balances[`${tag.name}__pauseDate`] ?? '') : '';
                            if (legacy) return [{ pauseDate: legacy }];
                            return [];
                          })() as Array<{ pauseDate: string; resumeDate?: string }>;
                          const canClick = !!firstDate && latestPnl !== null;
                          const handlePnlClick = () => {
                            if (!firstDate || latestPnl === null) return;
                            if (tag.isStockPortfolio) {
                              const stockSummary = (stockTagOverviewById.get(Number(categories.find((item: any) => item.name === tag.name)?.id)) as any)?.summary || {};
                              const latestMarketValue = stockSummary.marketValue === null || stockSummary.marketValue === undefined
                                ? Number(latestBalance || 0)
                                : Number(stockSummary.marketValue);
                              setPnlDetailModal({
                                tagName: tag.name,
                                tagAlias: (initialBalancesData?.balances as any)?.[`${tag.name}__alias`] ?? tag.name,
                                isStockPortfolio: true,
                                referenceDeposit: latestMarketValue * 0.2,
                                ratio: 100,
                                initialBalance: Number(stockSummary.costValue ?? tag.initialBalance ?? 0),
                                capitalChange: 0,
                                capitalRecords: [],
                                tagWithdraw: 0,
                                segments: [{
                                  segNo: 1,
                                  startDate: firstDate,
                                  endDate: stockDisplay?.confirmedAsOf || latestDate || firstDate,
                                  startBalance: 0,
                                  endBalance: latestMarketValue,
                                  effectiveInitial: Number(stockSummary.costValue ?? tag.initialBalance ?? 0),
                                  pnl: latestPnl,
                                  isPaused: false,
                                }],
                                totalPnl: latestPnl,
                              });
                              return;
                            }
                            const _ratio = initialBalancesData?.balances ? Number(initialBalancesData.balances[`${tag.name}__ratio`] ?? 100) : 100;
                            const _tagAlias = (initialBalancesData?.balances as any)?.[`${tag.name}__alias`] ?? tag.name;
                            const _rawLast = ((tag as any).ordinaryDownside as OrdinaryDownsideScope | undefined)?.latestPoint;
                            const _capitalChange = _rawLast ? _rawLast.capitalChange : capitalByTag[tag.name] || 0;
                            const _effectiveInitial = tag.initialBalance + _capitalChange;
                            const _tagWithdraw = _rawLast ? _rawLast.withdrawToDate : withdrawByTag[tag.name] || 0;
                            // 逐笔本金变动记录（从 transactionsData 中按标签名筛选）
                            const _capitalRecords: Array<{ date: string; amount: number; isAdd: boolean }> = [];
                            if (categories) {
                              (transactionsData || []).forEach((day: any) => {
                                (day.records || []).forEach((r: any) => {
                                  if (r.type === 'transfer' && r.description?.startsWith('capital_') && r.category === tag.name) {
                                    _capitalRecords.push({
                                      date: r.recordDate || day.date || '',
                                      amount: Math.abs(Number(r.amount) || 0),
                                      isAdd: r.description?.startsWith('capital_add'),
                                    });
                                  }
                                });
                              });
                              _capitalRecords.sort((a, b) => a.date.localeCompare(b.date));
                            }
                            const today3 = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                            const segments: typeof pnlDetailModal extends null ? never : NonNullable<typeof pnlDetailModal>['segments'] = [];
                            if (pnlHistoryForAlert.length === 0) {
                              // 无暂停：单段
                              const segStartPt = tag.points.find((p: any) => p.date >= firstDate);
                              const _localCutoff = (() => { const _h = pnlHistoryForAlert; const _last = _h[_h.length - 1]; return (_last && !_last.resumeDate && _last.pauseDate) ? _last.pauseDate : null; })();
                              const _localEffPts = _localCutoff ? tag.points.filter((p: any) => p.date <= _localCutoff) : tag.points;
                              const segEndPt = _localEffPts[_localEffPts.length - 1];
                              if (segStartPt && segEndPt) {
                                segments.push({
                                  segNo: 1,
                                  startDate: segStartPt.date,
                                  endDate: segEndPt.date,
                                  startBalance: (segStartPt as any).balance ?? 0,
                                  endBalance: (segEndPt as any).balance ?? 0,
                                  effectiveInitial: _effectiveInitial,
                                  pnl: latestPnl,
                                  isPaused: false,
                                });
                              }
                            } else {
                              let segStart = firstDate;
                              let segNo = 1;
                              for (const item of pnlHistoryForAlert) {
                                if (!item.pauseDate || item.pauseDate <= segStart) continue;
                                const segPts = tag.points.filter((p: any) => p.date >= segStart && p.date <= item.pauseDate);
                                const segStartPt = segPts[0];
                                const segEndPt = segPts[segPts.length - 1];
                                if (segStartPt && segEndPt) {
                                  const prevSegPts = tag.points.filter((p: any) => p.date < segStart);
                                  const prevSegPnl = prevSegPts.length > 0 ? prevSegPts[prevSegPts.length - 1].pnl : 0;
                                  // 第一段直接用 latestPnl（已按当前有效本金正确计算），避免 startDate 前的基准数据导致偏差
                                  const thisSegPnl = segNo === 1 ? latestPnl : (segEndPt.pnl - prevSegPnl);
                                  const rawSegmentEnd = nullableOrdinaryNumber(segEndPt.pnl);
                                  const rawSegmentPrevious = nullableOrdinaryNumber(prevSegPnl);
                                  const rawSegmentPnl = rawSegmentEnd !== null && rawSegmentPrevious !== null
                                    ? rawSegmentEnd - rawSegmentPrevious : null;
                                  if ((tag as any).ordinaryDownside && rawSegmentPnl === null) return;
                                  segments.push({
                                    segNo,
                                    startDate: segStartPt.date,
                                    endDate: segEndPt.date,
                                    startBalance: (segStartPt as any).balance ?? 0,
                                    endBalance: (segEndPt as any).balance ?? 0,
                                    effectiveInitial: _effectiveInitial,
                                    pnl: (tag as any).ordinaryDownside && rawSegmentPnl !== null ? rawSegmentPnl : thisSegPnl,
                                    isPaused: !item.resumeDate,
                                    resumeDate: item.resumeDate,
                                  });
                                  segNo++;
                                }
                                segStart = item.resumeDate ?? '';
                              }
                              // 最后一段（若已重启）
                              const lastItem = pnlHistoryForAlert[pnlHistoryForAlert.length - 1];
                              if (lastItem.resumeDate && lastItem.resumeDate <= today3 && segStart) {
                                const segPts = tag.points.filter((p: any) => p.date >= segStart);
                                const segStartPt = segPts[0];
                                const segEndPt = segPts[segPts.length - 1];
                                if (segStartPt && segEndPt) {
                                  const prevSegPts = tag.points.filter((p: any) => p.date < segStart);
                                  const prevSegPnl = prevSegPts.length > 0 ? prevSegPts[prevSegPts.length - 1].pnl : 0;
                                  const thisSegPnl = segEndPt.pnl - prevSegPnl;
                                  segments.push({
                                    segNo,
                                    startDate: segStartPt.date,
                                    endDate: segEndPt.date,
                                    startBalance: (segStartPt as any).balance ?? 0,
                                    endBalance: (segEndPt as any).balance ?? 0,
                                    effectiveInitial: _effectiveInitial,
                                    pnl: thisSegPnl,
                                    isPaused: false,
                                  });
                                }
                              }
                            }
                            setPnlDetailModal({ tagName: tag.name, tagAlias: _tagAlias, ratio: _ratio, initialBalance: tag.initialBalance, capitalChange: _capitalChange, capitalRecords: _capitalRecords, tagWithdraw: _tagWithdraw, segments, totalPnl: latestPnl });
                          };
                          return (
                            <span
                              title={stockDisplay?.cumulativeTitle}
                              style={{ color: pnlColor, cursor: canClick ? 'pointer' : 'default', textDecoration: canClick ? 'underline' : 'none', textDecorationStyle: 'dashed', textDecorationColor: pnlColor, textUnderlineOffset: '2px' }}
                              onClick={canClick ? handlePnlClick : undefined}
                            >{pnlText}{stockDisplay?.cumulativeNote && <span className="block text-[9px] font-normal" style={{ color: '#9E9E9E', lineHeight: '11px' }}>{stockDisplay.cumulativeNote}</span>}</span>
                          );
                        })()}
                      </div>
                      <div style={{ ...dividerStyle, borderBottom: rowBorder }} />
                      {/* 押金（回报后、分红前）：多笔明细按实时人民币价格汇总 */}
                      <div className="px-1 flex flex-col items-center justify-center" style={{ borderBottom: rowBorder, height: rowHeight }}>
                        {(() => {
                          const actualDeposit = Number(tag.marginCny || 0);
                          const rawReferenceDeposit = tag.isStockPortfolio
                            ? (latestBalance === null ? 0 : Number(latestBalance) * 0.2)
                            : (Number(tag.initialBalance || 0) + Number(capitalByTag[tag.name] || 0))
                              * (Number(initialBalancesData?.balances?.[`${tag.name}__ratio`] ?? 100) / 100)
                              * 0.2;
                          const referenceDeposit = Number.isFinite(rawReferenceDeposit) ? Math.max(0, rawReferenceDeposit) : 0;
                          const progressPercent = referenceDeposit > 0
                            ? Math.min(100, Math.max(0, (actualDeposit / referenceDeposit) * 100))
                            : 0;
                          const progressLabel = referenceDeposit > 0
                            ? `实际手动押金 ${formatSignedMarginCny(actualDeposit, 0)}，参考押金 ${formatSignedMarginCny(referenceDeposit, 0)}，完成 ${Math.max(0, (actualDeposit / referenceDeposit) * 100).toFixed(0)}%`
                            : '暂无参考押金，暂不计算完成比例';
                          return (
                            <div
                              onClick={(e) => { e.stopPropagation(); setMarginNoteTag(tag.name); }}
                              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' }}
                            >
                              <div style={{ fontSize: 13, lineHeight: 1, color: '#424242', textDecoration: 'underline', textDecorationStyle: 'dashed', textDecorationColor: '#999', textUnderlineOffset: '2px' }}>
                                {formatSignedMarginNumber(actualDeposit, 0)}{(() => {
                                  const embeddedNoteCount = tag.marginEntries.reduce((sum, entry) => sum + (entry.notes?.length ?? 0), 0);
                                  const totalNoteCount = embeddedNoteCount + (marginNoteCounts[tag.name] ?? 0);
                                  return totalNoteCount > 0 ? <sup style={{ fontSize: 9, color: '#1565C0', marginLeft: 1 }}>{totalNoteCount}</sup> : null;
                                })()}
                              </div>
                              {referenceDeposit > 0 && (
                                <div
                                  role="progressbar"
                                  aria-label={progressLabel}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-valuenow={Math.round(progressPercent)}
                                  title={progressLabel}
                                  style={{ width: 56, height: 2, marginTop: 3, overflow: 'hidden', borderRadius: 999, backgroundColor: '#EF5350' }}
                                >
                                  <div style={{ width: `${progressPercent}%`, height: '100%', borderRadius: 999, backgroundColor: '#86EFAC', transition: 'width 300ms ease' }} />
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div style={{ ...dividerStyle, borderBottom: rowBorder }} />
                      {/* 分红 */}
                      <div className="px-1 flex flex-col items-center justify-center" style={{ borderBottom: rowBorder, height: rowHeight }}>
                        {(() => {
                          const distributedDividend = Number(divAmt || 0);
                          const referenceReturn = Number(latestPnl || 0);
                          // 表格金额按整数展示；超额判断也按同一显示口径，避免 277 与 276.999... 被误标为超额。
                          const displayedDividend = Math.round(distributedDividend);
                          const displayedReturn = Math.round(referenceReturn);
                          const isOverDistributed = latestPnl !== null && displayedDividend > 0 && displayedDividend > displayedReturn;
                          const isDividendRecovery = distributedDividend < 0;
                          const dividendTextColor = isOverDistributed ? '#1565C0' : distributedDividend > 0 ? '#D32F2F' : isDividendRecovery ? '#388E3C' : '#BDBDBD';
                          const dividendProgressPercent = referenceReturn > 0
                            ? Math.min(100, Math.max(0, (distributedDividend / referenceReturn) * 100))
                            : isOverDistributed ? 100 : 0;
                          const dividendProgressLabel = isDividendRecovery
                            ? `累计分红回填 ${Math.abs(distributedDividend).toLocaleString('zh-CN', { maximumFractionDigits: 0 })}，当前回报 ${referenceReturn.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`
                            : referenceReturn > 0
                            ? `累计已分红 ${distributedDividend.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}，当前回报 ${referenceReturn.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}，${isOverDistributed ? '已超额分配' : `已分配 ${Math.max(0, (distributedDividend / referenceReturn) * 100).toFixed(0)}%`}`
                            : isOverDistributed
                              ? `累计已分红 ${distributedDividend.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}，当前回报 ${referenceReturn.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}，已超额分配`
                              : '当前回报未转正，暂不计算分红比例';
                          return (
                            <>
                              <div style={{ fontSize: 13, lineHeight: 1, color: dividendTextColor, whiteSpace: 'normal', wordBreak: 'break-all' }}>
                                {distributedDividend !== 0 ? (
                                  <span
                                    onClick={(e) => { e.stopPropagation(); setDividendNoteTag(tag.name); }}
                                    title={isDividendRecovery ? '已回填扣回，点击查看分红记录' : isOverDistributed ? '已超额分红，点击查看待补回金额' : '点击查看分红记录'}
                                    style={{ cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dashed', textDecorationColor: dividendTextColor, textUnderlineOffset: '2px' }}
                                  >{distributedDividend < 0 ? '-' : ''}{Math.abs(distributedDividend).toLocaleString('zh-CN', { maximumFractionDigits: 0 })}{(dividendNoteCounts[tag.name] ?? 0) > 0 && (<sup style={{ fontSize: 9, color: '#1565C0', marginLeft: 1 }}>{dividendNoteCounts[tag.name]}</sup>)}</span>
                                ) : '--'}
                              </div>
                              {!isDividendRecovery && (referenceReturn > 0 || isOverDistributed) && (
                                <div
                                  role="progressbar"
                                  aria-label={dividendProgressLabel}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-valuenow={Math.round(dividendProgressPercent)}
                                  title={dividendProgressLabel}
                                  style={{ width: 56, height: 2, marginTop: 3, overflow: 'hidden', borderRadius: 999, backgroundColor: isOverDistributed ? '#3B82F6' : '#EF5350' }}
                                >
                                  <div style={{ width: `${dividendProgressPercent}%`, height: '100%', borderRadius: 999, backgroundColor: isOverDistributed ? '#3B82F6' : '#86EFAC', transition: 'width 300ms ease' }} />
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      <div style={{ ...dividerStyle, borderBottom: rowBorder }} />
                      {/* 年化 */}
                      <div className={dataCellCls} style={{ borderBottom: rowBorder, whiteSpace: 'nowrap', fontSize: 13, color: _isStale || annualized === null ? '#BDBDBD' : annualized >= 0 ? '#D32F2F' : '#388E3C', height: rowHeight }}>
                        {annualized === null ? '--' : `${annualized >= 0 ? '+' : ''}${annualized.toFixed(1)}%`}
                      </div>
                      <div style={{ ...dividerStyle, borderBottom: rowBorder }} />
                      {/* 周期（移到年化后面） */}
                      <div className={dataCellCls} style={{ borderBottom: rowBorder, whiteSpace: 'nowrap', fontSize: 13, height: rowHeight }}>
                        {(() => {
                          const fmt = (d: string) => { const [y, m, dd] = d.split('-'); return `${Number(m)}月${Number(dd)}日`; };
                          const pauseHistoryForAlert = (() => {
                            const raw = initialBalancesData?.balances ? (initialBalancesData.balances as any)[`${tag.name}__pauseHistory`] : null;
                            if (raw) { try { return JSON.parse(String(raw)); } catch { /* ignore */ } }
                            const legacy = initialBalancesData?.balances ? String(initialBalancesData.balances[`${tag.name}__pauseDate`] ?? '') : '';
                            if (legacy) return [{ pauseDate: legacy }];
                            return [];
                          })();
                          const handleClick = () => {
                            if (!firstDate) return;
                            if (pauseHistoryForAlert.length === 0) {
                              alert(`${fmt(firstDate)} ~ 今天，共 ${days} 天`);
                            } else {
                              const today3 = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
                              let lines: string[] = [];
                              let segStart = firstDate;
                              for (const item of pauseHistoryForAlert) {
                                if (!item.pauseDate || item.pauseDate <= segStart) continue;
                                const pauseD = new Date(item.pauseDate); pauseD.setDate(pauseD.getDate() - 1);
                                const segEnd = pauseD.toISOString().slice(0, 10);
                                const segDays = segEnd >= segStart ? Math.round((new Date(segEnd).getTime() - new Date(segStart).getTime()) / 86400000) + 1 : 0;
                                lines.push(`${fmt(segStart)} ~ ${fmt(segEnd)}（${segDays}天）`);
                                lines.push(`  ⏸ 暂停 ${fmt(item.pauseDate)}${item.resumeDate ? ` → ▶ 重启 ${fmt(item.resumeDate)}` : '（暂停中）'}`);
                                segStart = item.resumeDate ?? '';
                              }
                              const lastItem = pauseHistoryForAlert[pauseHistoryForAlert.length - 1];
                              if (lastItem.resumeDate && lastItem.resumeDate <= today3) {
                                const segDays2 = Math.max(1, Math.round((new Date(today3).getTime() - new Date(lastItem.resumeDate).getTime()) / 86400000) + 1);
                                lines.push(`${fmt(lastItem.resumeDate)} ~ 今天（${segDays2}天）`);
                              }
                              lines.push(`合计 ${days} 天`);
                              alert(lines.join('\n'));
                            }
                          };
                          return isPaused ? (
                            <span
                              style={{ display: 'inline-block', backgroundColor: '#1565C0', color: '#FFFFFF', borderRadius: 3, padding: '1px 3px', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
                              onClick={handleClick}
                            >{days > 0 ? `${days}天` : '--'}</span>
                          ) : (
                            <span
                              style={{ color: '#424242', whiteSpace: 'nowrap', fontSize: 13, cursor: firstDate ? 'pointer' : 'default', textDecoration: firstDate ? 'underline' : 'none', textDecorationStyle: 'dashed', textDecorationColor: '#999', textUnderlineOffset: '2px' }}
                              onClick={handleClick}
                            >{days > 0 ? `${days}天` : '--'}</span>
                          );
                        })()}
                      </div>
                      <div style={{ ...dividerStyle, borderBottom: rowBorder }} />
                      {/* 占比（移到最右，默认屏幕外） */}
                      {(() => {
                        const ratioVal = initialBalancesData?.balances ? initialBalancesData.balances[`${tag.name}__ratio`] : undefined;
                        // 股票标签只展示当前用户已获配的个人仓位；该个人仓位即为其 100% 口径。
                        const ratioNum = tag.isStockPortfolio ? 100 : (ratioVal !== undefined && ratioVal !== null ? Number(ratioVal) : null);
                        const tagInitialBalance = tag.initialBalance ?? 0;
                        const actualAmt = ratioNum !== null && tagInitialBalance > 0 ? tagInitialBalance * (ratioNum / 100) : null;
                        return (
                          <div className={dataCellCls} style={{ borderBottom: rowBorder, position: 'relative', height: rowHeight }}>
                            <span
                              style={{ fontSize: 13, color: '#424242', cursor: ratioNum !== null ? 'pointer' : 'default', textDecoration: ratioNum !== null ? 'underline' : 'none', textDecorationStyle: 'dashed', textDecorationColor: '#999', textUnderlineOffset: '2px' }}
                              onClick={(e) => { if (ratioNum !== null) { e.stopPropagation(); setTooltipRatioTag(tooltipRatioTag === tag.name ? null : tag.name); } }}
                            >
                              {ratioNum !== null ? `${ratioNum.toFixed(0)}%` : '0%'}
                            </span>
                            {tooltipRatioTag === tag.name && ratioNum !== null && actualAmt !== null && (
                              <div style={{ position: 'absolute', bottom: '100%', right: 0, zIndex: 50, background: '#1A1A1A', color: '#FFF', borderRadius: 6, padding: '5px 8px', whiteSpace: 'nowrap', fontSize: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.25)', marginBottom: 4 }}>
                                {tagInitialBalance.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} × {ratioNum.toFixed(0)}% = {actualAmt.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </>
                  );
                })}
                  {showPausedSummary && (() => {
                    const pausedSummaryBorder = '1px solid #DCE8FA';
                    const pausedSummaryBackground = '#F3F7FF';
                    const todayColor = !pausedSummaryHasToday || pausedSummaryTodayPnl === 0
                      ? '#BDBDBD'
                      : pausedSummaryTodayPnl > 0 ? '#D32F2F' : '#388E3C';
                    const pnlColor = pausedSummaryPnl === null ? '#BDBDBD' : pausedSummaryPnl > 0 ? '#D32F2F' : pausedSummaryPnl < 0 ? '#388E3C' : '#1A1A1A';
                    const formatNumber = (value: number) => Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
                    return (
                      <>
                        {/* 已暂停人员折叠汇总：展开后整行与名称汇总一并隐藏，恢复逐人详情。 */}
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: todayColor, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
                          aria-label={`展开 ${pausedTagData.length} 位已暂停人员的详情`}
                        >
                          <span>{formatOverviewPnl(pausedSummaryHasToday ? pausedSummaryTodayPnl : null)}{!pausedSummaryHasToday && <span className="block text-[9px] font-normal">待更新</span>}</span>
                        </button>
                        <div style={{ backgroundColor: '#DCE8FA', width: 1, borderBottom: pausedSummaryBorder }} />
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: pnlColor, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
                          title={pausedSummaryPnlDisplay.title}
                        >
                          <span>{formatOverviewPnl(pausedSummaryPnl)}{pausedSummaryPnlDisplay.note && <span className="block text-[9px] font-normal" style={{ color: '#9E9E9E' }}>{pausedSummaryPnlDisplay.note}</span>}</span>
                        </button>
                        <div style={{ backgroundColor: '#DCE8FA', width: 1, borderBottom: pausedSummaryBorder }} />
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: '#424242', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
                        >
                          {formatNumber(pausedSummaryMargin)}
                        </button>
                        <div style={{ backgroundColor: '#DCE8FA', width: 1, borderBottom: pausedSummaryBorder }} />
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: pausedSummaryDividend > 0 ? '#D32F2F' : pausedSummaryDividend < 0 ? '#388E3C' : '#BDBDBD', cursor: 'pointer', fontSize: 13, fontWeight: pausedSummaryDividend !== 0 ? 600 : 400 }}
                        >
                          {pausedSummaryDividend !== 0 ? `${pausedSummaryDividend < 0 ? '-' : ''}${formatNumber(pausedSummaryDividend)}` : '--'}
                        </button>
                        <div style={{ backgroundColor: '#DCE8FA', width: 1, borderBottom: pausedSummaryBorder }} />
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: '#BDBDBD', cursor: 'pointer', fontSize: 13 }}
                        >--</button>
                        <div style={{ backgroundColor: '#DCE8FA', width: 1, borderBottom: pausedSummaryBorder }} />
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: '#1565C0', cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}
                        >
                          暂停中
                        </button>
                        <div style={{ backgroundColor: '#DCE8FA', width: 1, borderBottom: pausedSummaryBorder }} />
                        <button
                          type="button"
                          onClick={() => setShowPausedTagDetails(true)}
                          className="px-1 text-center flex items-center justify-center"
                          style={{ border: 'none', borderBottom: pausedSummaryBorder, background: pausedSummaryBackground, height: rowHeight, color: '#BDBDBD', cursor: 'pointer', fontSize: 13 }}
                        >--</button>
                      </>
                    );
                  })()}
                  {/* 汇总行右侧各列 */}
                {visibleTags.length > 0 && (
                  <>
                    {/* 今日变动合计（第1列，对应表头"当天X/X"）*/}
                    {(() => {
                      // 按行自己的目标日，零也是真实更新；任何未知行都不冒充完整合计。
                      const updatedTagsData = tagData.filter(td => td.countedTodayPnl !== null && (td.stockDisplay ? td.stockDisplay.dailyDate === td.tagSettlementDate : td.latestDate === _latestDataDate));
                      const staleTagsData = tagData.filter(td => !updatedTagsData.includes(td));
                      const totalTodayPnl = updatedTagsData.reduce((s, td) => s + (td.countedTodayPnl ?? 0), 0);
                      const hasAny = updatedTagsData.length > 0;
                      const complete = hasAny && staleTagsData.length === 0;
                      const totalTodayNote = !complete ? '待更新' : settlementDates.length > 1 ? '各日已结' : settlementDates[0] !== _latestDataDate ? `${shortSettlementDate(settlementDates[0])}日结` : '';
                      return (
                        <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', position: 'relative', height: rowHeight }}>
                          <span
                            title={`${todayColTooltip}；${complete ? '各行目标日日结合计，非同一自然日收益' : '合计待更新，未将未知收益按0计入完整合计'}`}
                            style={{ fontSize: 13, fontWeight: 600, color: !complete ? '#BDBDBD' : totalTodayPnl > 0 ? '#D32F2F' : totalTodayPnl < 0 ? '#388E3C' : '#1A1A1A', cursor: hasAny ? 'pointer' : 'default', textDecoration: hasAny ? 'underline' : 'none', textDecorationStyle: 'dashed', textDecorationColor: totalTodayPnl > 0 ? '#D32F2F' : '#388E3C', textUnderlineOffset: '2px' }}
                            onClick={(e) => {
                              if (!hasAny) return;
                              e.stopPropagation();
                              setTotalTodayPnlDetail({
                                total: totalTodayPnl,
                                updated: updatedTagsData.map((td) => ({ tagName: td.tag.name, amount: Number(td.countedTodayPnl ?? 0), latestDate: td.latestDate })),
                                pending: staleTagsData.map((td) => ({ tagName: td.tag.name, latestDate: td.latestDate })),
                              });
                            }}
                          >
                            {formatOverviewPnl(complete ? totalTodayPnl : null)}
                            {totalTodayNote && <span className="block text-[9px] font-normal" style={{ color: '#9E9E9E' }}>{totalTodayNote}</span>}
                          </span>
                        </div>
                      );
                    })()}
                    <div style={{ backgroundColor: '#E0E0E0', width: 1, borderTop: '1px solid #F0F0F0' }} />
                    {/* 回报 */}
                    <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', height: rowHeight }}>
                      <span title={totalPnlDisplay.title} style={{ fontSize: 13, fontWeight: 600, color: totalPnl === null ? '#BDBDBD' : totalPnl > 0 ? '#D32F2F' : totalPnl < 0 ? '#388E3C' : '#1A1A1A' }}>
                        {formatOverviewPnl(totalPnl)}
                        {totalPnlDisplay.note && <span className="block text-[9px] font-normal" style={{ color: '#9E9E9E' }}>{totalPnlDisplay.note}</span>}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#E0E0E0', width: 1, borderTop: '1px solid #F0F0F0' }} />
                    {/* 押金：人民币汇总 */}
                    <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', height: rowHeight }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#1A1A1A' }}>{totalMargin.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}</span>
                    </div>
                    <div style={{ backgroundColor: '#E0E0E0', width: 1, borderTop: '1px solid #F0F0F0' }} />
                    {/* 分红 */}
                    <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', height: rowHeight }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: totalDividend > 0 ? '#D32F2F' : totalDividend < 0 ? '#388E3C' : '#BDBDBD' }}>
                        {totalDividend !== 0 ? `${totalDividend < 0 ? '-' : ''}${Math.abs(totalDividend).toLocaleString('zh-CN', { maximumFractionDigits: 0 })}` : '--'}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#E0E0E0', width: 1, borderTop: '1px solid #F0F0F0' }} />
                    {/* 年化 */}
                    <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', height: rowHeight }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: weightedAnnualized === null ? '#BDBDBD' : weightedAnnualized >= 0 ? '#D32F2F' : '#388E3C' }}>
                        {weightedAnnualized === null ? '--' : `${weightedAnnualized >= 0 ? '+' : ''}${weightedAnnualized.toFixed(1)}%`}
                      </span>
                    </div>
                    <div style={{ backgroundColor: '#E0E0E0', width: 1, borderTop: '1px solid #F0F0F0' }} />
                    {/* 周期 -- */}
                    <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', height: rowHeight }}>
                      <span style={{ fontSize: 13, color: '#BDBDBD' }}>--</span>
                    </div>
                    <div style={{ backgroundColor: '#E0E0E0', width: 1, borderTop: '1px solid #F0F0F0' }} />
                    {/* 占比 -- */}
                    <div className="px-1 flex items-center justify-center" style={{ borderTop: '1px solid #F0F0F0', backgroundColor: '#FAFAFA', borderRadius: '0 0 8px 0', height: rowHeight }}>
                      <span style={{ fontSize: 13, color: '#BDBDBD' }}>--</span>
                    </div>
                  </>
                )}
                    </div>
                </div>
              </div>
              </div>
              </>
            );
          })()}

          {/* ── 汇总日历（日历图 Tab）── */}
          {overviewTab === 'calendar' && allTagsChartData.filter(t => t.points.length > 0).length > 0 && (() => {
            // 构建每日汇总数据：按日期聚合资金流剔除后的当日回报。
            // 只计入「该日有数据 且 前一日也有数据」的标签
            const summaryDayMap = new Map<string, { total: number; tags: { name: string; val: number }[] }>();
            const ordinarySummaryPendingDates = new Set<string>();
            const summaryCryptoDates = new Set<string>();
            allTagsChartData.filter(t => t.points.length > 0).forEach(tag => {
              tag.points.forEach((point: any) => {
                if (isCryptoPortfolioCalendarPoint(point)) summaryCryptoDates.add(point.date);
              });
              // 股票直接用已发布的成员日收益，不套用普通标签比例/市值差额。
              if (tag.isStockPortfolio) {
                tag.points.forEach((point: any) => {
                  const val = nullableStockNumber(point.stockDailyPnl);
                  if (val === null) return;
                  if (!summaryDayMap.has(point.date)) summaryDayMap.set(point.date, { total: 0, tags: [] });
                  const entry = summaryDayMap.get(point.date)!;
                  entry.total += val;
                  entry.tags.push({ name: tag.name, val });
                });
                return;
              }
              if ((tag as any).ordinaryDownside) {
                const countedScope = ordinaryDownsideById.get((tag as any).ordinaryDownside.categoryId);
                (countedScope?.points ?? []).forEach((point: any) => {
                  const val = nullableOrdinaryNumber(point.dailyPnl);
                  if (val === null) { ordinarySummaryPendingDates.add(point.date); return; }
                  if (!summaryDayMap.has(point.date)) summaryDayMap.set(point.date, { total: 0, tags: [] });
                  const entry = summaryDayMap.get(point.date)!;
                  entry.total += val;
                  entry.tags.push({ name: tag.name, val });
                });
                return;
              }
              const _ratio = initialBalancesData?.balances ? Number(initialBalancesData.balances[`${tag.name}__ratio`] ?? 0) : 0;
              if (_ratio <= 0) return;
              tag.points.forEach((pt: any, idx: number) => {
                if (idx === 0) return; // 第一个点没有前一天，跳过
                const prevPt = tag.points[idx - 1] as any;
                if (prevPt.balance == null || pt.balance == null) return;
                const capitalChangeToday = Number(pt.capitalChangeToday ?? 0);
                const withdrawToday = Number(pt.withdrawToday ?? 0);
                const val = (prevPt.balance + capitalChangeToday - withdrawToday - pt.balance) * (_ratio / 100);
                const dateStr = pt.date;
                if (!summaryDayMap.has(dateStr)) summaryDayMap.set(dateStr, { total: 0, tags: [] });
                const entry = summaryDayMap.get(dateStr)!;
                entry.total += val;
                entry.tags.push({ name: tag.name, val });
              });
            });
            // 普通configured本日缺点时不得显示其他标签部分和；暂停区间不暴露其点。
            summaryDayMap.forEach((_entry, date) => {
              for (const scope of Array.from(ordinaryDownsideById.values())) {
                const startDate = String(initialBalancesData?.balances?.[`${scope.categoryName}__startDate`] ?? '');
                const pauses = readTagPauseHistory(initialBalancesData?.balances, scope.categoryName);
                if ((!startDate || date >= startDate) && (!isMemberFacingLedgerView || !isDateInTagPausePeriod(date, pauses))
                  && nullableOrdinaryNumber(scope.pointByDate.get(date)?.dailyPnl) === null) ordinarySummaryPendingDates.add(date);
              }
            });
            const ordinarySummaryPendingMonths = new Set(Array.from(ordinarySummaryPendingDates, date => date.slice(0, 7)));
            const ordinarySummaryPendingYears = new Set(Array.from(ordinarySummaryPendingDates, date => date.slice(0, 4)));
            // 汇总日历的日 / 月 / 年汇总数据。
            const summaryMonthMap = new Map<string, number>();
            const summaryYearMap = new Map<string, number>();
            summaryDayMap.forEach(({ total }, date) => {
              const monthKey = date.slice(0, 7);
              const yearKey = date.slice(0, 4);
              summaryMonthMap.set(monthKey, (summaryMonthMap.get(monthKey) ?? 0) + total);
              summaryYearMap.set(yearKey, (summaryYearMap.get(yearKey) ?? 0) + total);
            });
            const { year: sy, month: sm } = summaryCalendarDate;
            const sDaysInMonth = new Date(sy, sm + 1, 0).getDate();
            const sFirstDayRaw = new Date(sy, sm, 1).getDay();
            const sFirstDayMon = (sFirstDayRaw + 6) % 7;
            const sCells: (number | null)[] = [];
            for (let i = 0; i < sFirstDayMon; i++) sCells.push(null);
            for (let d = 1; d <= sDaysInMonth; d++) sCells.push(d);
            while (sCells.length % 7 !== 0) sCells.push(null);
            const sWeeks: (number | null)[][] = [];
            for (let i = 0; i < sCells.length; i += 7) sWeeks.push(sCells.slice(i, i + 7));
            const sGetDateStr = (day: number) => `${sy}-${String(sm + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const summaryCalendarMonthSummary = buildCalendarMonthSummary(
              Array.from(summaryDayMap.entries())
                .filter(([date]) => date.startsWith(`${sy}-${String(sm + 1).padStart(2, '0')}`) && !ordinarySummaryPendingDates.has(date))
                .map(([date, entry]) => ({ date, value: entry.total })),
            );
            const summaryPreviousMonthDate = new Date(sy, sm - 1, 1);
            const summaryPreviousMonthPrefix = `${summaryPreviousMonthDate.getFullYear()}-${String(summaryPreviousMonthDate.getMonth() + 1).padStart(2, '0')}`;
            const summaryPreviousMonthSummary = buildCalendarMonthSummary(
              Array.from(summaryDayMap.entries())
                .filter(([date]) => date.startsWith(summaryPreviousMonthPrefix) && !ordinarySummaryPendingDates.has(date))
                .map(([date, entry]) => ({ date, value: entry.total })),
            );
            const sToday = new Date();
            const summaryValueColor = (value: number) => value > 0 ? '#D32F2F' : value < 0 ? '#4CAF50' : '#9E9E9E';
            const formatSummaryValue = (value: number) => formatMoney(Math.abs(value), value > 0 ? '+' : value < 0 ? '-' : '');
            const changeSummaryPeriod = (step: number) => {
              setSummaryCalendarDate(prev => {
                if (summaryCalendarMode === 'daily') {
                  let month = prev.month + step;
                  let year = prev.year;
                  if (month < 0) { month = 11; year--; }
                  if (month > 11) { month = 0; year++; }
                  return { year, month };
                }
                return { ...prev, year: prev.year + step };
              });
            };
            return (
              <div style={{ backgroundColor: '#FFFFFF' }}>
                <div className="px-3 pt-3 pb-2">
                  <div className="flex items-center justify-between mb-2">
                    {summaryCalendarMode === 'yearly' ? (
                      <span className="text-sm font-semibold whitespace-nowrap" style={{ color: '#222222', minWidth: '72px' }}>年度汇总</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button onClick={() => changeSummaryPeriod(-1)} className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: '#FFEBEE' }}>
                          <ChevronLeft className="w-3.5 h-3.5" style={{ color: '#D32F2F' }} />
                        </button>
                        <span className="text-sm font-semibold whitespace-nowrap" style={{ color: '#222222', minWidth: '72px', textAlign: 'center' }}>{sy}年{summaryCalendarMode === 'daily' ? `${sm + 1}月` : ''}</span>
                        <button onClick={() => changeSummaryPeriod(1)} className="w-6 h-6 rounded-full flex items-center justify-center" style={{ backgroundColor: '#FFEBEE' }}>
                          <ChevronRight className="w-3.5 h-3.5" style={{ color: '#D32F2F' }} />
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      {(['daily', 'monthly', 'yearly'] as const).map((mode) => {
                        const active = summaryCalendarMode === mode;
                        return <button key={mode} type="button" onClick={() => setSummaryCalendarMode(mode)} className="px-2 py-1 rounded-none text-xs font-medium transition-all" style={{ backgroundColor: active ? '#D32F2F' : '#F5F5F5', color: active ? '#FFFFFF' : '#757575', borderRadius: 8 }}>{mode === 'daily' ? '日' : mode === 'monthly' ? '月' : '年'}</button>;
                      })}
                    </div>
                  </div>

                  {summaryCalendarMode === 'daily' && (
                    ordinarySummaryPendingMonths.has(`${sy}-${String(sm + 1).padStart(2, '0')}`)
                      ? <div className="mb-3 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-400">本月计入收益待更新，不用部分日结冒充完整月合计</div>
                      : <CalendarMonthSummaryStrip summary={summaryCalendarMonthSummary} previousSummary={ordinarySummaryPendingMonths.has(summaryPreviousMonthPrefix) ? undefined : summaryPreviousMonthSummary} />
                  )}

                  {summaryCalendarMode === 'daily' && <>
                    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', msOverflowStyle: 'none', touchAction: 'pan-x pan-y' }}>
                      <div style={{ width: 'calc(7 / 5 * 100%)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: '2px' }}>
                          {['一','二','三','四','五','六','日'].map((d, i) => (
                            <div key={d} className="text-center py-1" style={{ fontSize: '11px', fontWeight: 500, color: i >= 5 ? '#BDBDBD' : '#757575' }}>{d}</div>
                          ))}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {sWeeks.map((week, wIdx) => (
                            <div key={wIdx} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
                              {week.map((day, cIdx) => {
                                if (day === null) return <div key={`se-${wIdx}-${cIdx}`} style={{ height: '50px' }} />;
                                const dateStr = sGetDateStr(day);
                                const entry = summaryDayMap.get(dateStr);
                                const val = ordinarySummaryPendingDates.has(dateStr) ? null : entry?.total ?? null;
                                const isTodayCell = sToday.getFullYear() === sy && sToday.getMonth() === sm && sToday.getDate() === day;
                                const sNonTradingLabel = (() => {
                                  if (MAKEUP_WORKDAYS_2026.has(dateStr)) return null;
                                  if (HOLIDAY_MAP_2026[dateStr]) return HOLIDAY_MAP_2026[dateStr];
                                  const dow2 = new Date(sy, sm, day).getDay();
                                  if (dow2 === 0) return '周日';
                                  if (dow2 === 6) return '周六';
                                  return null;
                                })();
                                const isCryptoDate = summaryCryptoDates.has(dateStr);
                                const isNonTrading = sNonTradingLabel !== null && !isCryptoDate;
                                const cellBg = isNonTrading ? '#F0F0F0' : isTodayCell ? '#FFF3E0' : '#F9F9F9';
                                const cellBorder = isNonTrading ? '1px solid #E0E0E0' : isTodayCell ? '1.5px solid #D32F2F' : '1px solid #F0F0F0';
                                const dayNumColor = isNonTrading ? '#BDBDBD' : isTodayCell ? '#D32F2F' : '#222222';
                                const canOpenSummaryDate = canOpenCalendarDayDetail && (ledgerId !== 37 || dateStr <= getBeijingLedgerRecordToday());
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    onClick={() => { if (canOpenSummaryDate) setCalendarDateDetail({ scope: 'summary', date: dateStr, summaryTags: entry?.tags ?? [], summaryPending: ordinarySummaryPendingDates.has(dateStr) }); }}
                                    disabled={!canOpenSummaryDate}
                                    className="rounded-none flex flex-col items-center justify-center transition-all active:scale-95"
                                    style={{ height: '50px', backgroundColor: cellBg, border: cellBorder, borderRadius: 8, padding: '3px 2px', cursor: canOpenSummaryDate ? 'pointer' : 'default' }}
                                  >
                                    <span style={{ fontSize: '12px', fontWeight: 500, lineHeight: 1, color: dayNumColor, marginBottom: '1px' }}>{day}</span>
                                    {isNonTrading ? (
                                      <span style={{ fontSize: '9px', fontWeight: 400, lineHeight: 1.1, color: '#BDBDBD', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block', textAlign: 'center' }}>{sNonTradingLabel}</span>
                                    ) : val !== null ? (
                                      <span style={{ fontSize: '12px', fontWeight: 700, lineHeight: 1.1, color: summaryValueColor(val), whiteSpace: 'nowrap' }}>{formatSummaryValue(val)}</span>
                                    ) : ordinarySummaryPendingDates.has(dateStr) ? <span className="text-[9px] text-gray-400">待更新</span> : null}
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>}

                  {summaryCalendarMode === 'monthly' && <div className="grid grid-cols-4 gap-1.5">
                    {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
                      const monthKey = `${sy}-${String(month).padStart(2, '0')}`;
                      const value = summaryMonthMap.get(monthKey);
                      const hasData = value !== undefined;
                      const isCurrent = sy === sToday.getFullYear() && month === sToday.getMonth() + 1;
                      return <div key={month} className="rounded-none flex flex-col items-center justify-center py-2" style={{ height: '58px', backgroundColor: hasData ? '#FFF3F3' : '#F9F9F9', border: isCurrent ? '1.5px solid #D32F2F' : '1px solid #F0F0F0', borderRadius: 8 }}>
                        <span style={{ fontSize: '13px', fontWeight: 500, color: isCurrent ? '#D32F2F' : '#222222' }}>{month}月</span>
                        {ordinarySummaryPendingMonths.has(monthKey) ? <span className="mt-0.5 text-[11px] text-gray-400">待更新</span> : hasData && <span className="font-semibold mt-0.5" style={{ fontSize: '12px', color: summaryValueColor(value ?? 0) }}>{formatSummaryValue(value ?? 0)}</span>}
                      </div>;
                    })}
                  </div>}

                  {summaryCalendarMode === 'yearly' && (() => {
                    const years = Array.from(summaryYearMap.keys()).sort();
                    if (years.length === 0) return <div className="text-xs text-gray-400 py-4 text-center">暂无数据</div>;
                    return <div className="grid grid-cols-3 gap-1.5">{years.map((year) => {
                      const value = summaryYearMap.get(year) ?? 0;
                      const isCurrent = Number(year) === sToday.getFullYear();
                      return <div key={year} className="rounded-none flex flex-col items-center justify-center py-2" style={{ height: '58px', backgroundColor: '#F9F9F9', border: isCurrent ? '1.5px solid #D32F2F' : '1px solid #F0F0F0', borderRadius: 8 }}>
                        <span style={{ fontSize: '13px', fontWeight: 500, color: isCurrent ? '#D32F2F' : '#222222' }}>{year}年</span>
                        {ordinarySummaryPendingYears.has(year) ? <span className="mt-0.5 text-[11px] text-gray-400">待更新</span> : <span className="font-semibold mt-0.5" style={{ fontSize: '12px', color: summaryValueColor(value) }}>{formatSummaryValue(value)}</span>}
                      </div>;
                    })}</div>;
                  })()}
                </div>
              </div>
            );
          })()}

          {(overviewTab === 'chart' || overviewTab === 'calendar') && <div style={{ backgroundColor: '#FFFFFF', borderTop: overviewTab === 'calendar' ? '8px solid #FAF3ED' : undefined }}>
            {/* 图表标题行 */}
            <div className="px-4 pt-4 pb-1 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold" style={{ color: '#1A1A1A' }}>走势</div>
              </div>
              {/* 标签多选下拉框 */}
              {allTagsChartData.filter(t => t.points.length > 0).length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => setShowChartTagDropdown(v => !v)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-all"
                    style={{
                      backgroundColor: 'rgba(211,47,47,0.08)',
                      color: '#D32F2F',
                      border: '1px solid rgba(211,47,47,0.25)',
                    }}
                  >
                    <span>
                      {hiddenTags.size === 0
                        ? '全部'
                        : `${allTagsChartData.filter(t => t.points.length > 0).length - hiddenTags.size}/${allTagsChartData.filter(t => t.points.length > 0).length}`
                      }
                    </span>
                    <ChevronDown className="w-3 h-3 flex-shrink-0" />
                  </button>

                  {showChartTagDropdown && (
                    <>
                      {/* 遇罩 */}
                      <div className="fixed inset-0 z-40" onClick={() => setShowChartTagDropdown(false)} />
                      {/* 下拉菜单 */}
                      <div
                        className="absolute right-0 top-full mt-1 rounded-xl shadow-lg z-50"
                        style={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E0E0E0',
                          minWidth: '140px',
                          maxHeight: 'calc(5 * 41px)',
                          overflowY: 'scroll',
                          overflowX: 'hidden',
                        }}
                      >
                        {/* 全选/反选 */}
                        <button
                          onClick={() => {
                            if (hiddenTags.size === 0) {
                              // 全选 → 全部隐藏
                              setHiddenTags(new Set(allTagsChartData.filter(t => t.points.length > 0).map(t => t.name)));
                            } else {
                              // 有隐藏 → 全部显示
                              setHiddenTags(new Set());
                            }
                          }}
                          className="w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-[#FFEBEE] flex items-center gap-2"
                          style={{
                            color: '#D32F2F',
                            fontWeight: 600,
                            borderBottom: '1px solid #F5F5F5',
                          }}
                        >
                          <span
                            className="flex-shrink-0 w-4 h-4 rounded border flex items-center justify-center"
                            style={{
                              borderColor: '#D32F2F',
                              backgroundColor: hiddenTags.size === 0 ? '#D32F2F' : '#FFFFFF',
                            }}
                          >
                            {hiddenTags.size === 0 && <span style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 1 }}>✓</span>}
                          </span>
                          全部
                        </button>
                        {allTagsChartData.filter(t => t.points.length > 0).map(tag => {
                          const isVisible = !hiddenTags.has(tag.name);
                          return (
                            <button
                              key={tag.name}
                              onClick={() => setHiddenTags(prev => {
                                const next = new Set(prev);
                                if (next.has(tag.name)) next.delete(tag.name);
                                else next.add(tag.name);
                                return next;
                              })}
                              className="w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-[#FFEBEE] flex items-center gap-2"
                              style={{
                                color: '#222222',
                                borderBottom: '1px solid #F5F5F5',
                              }}
                            >
                              <span
                                className="flex-shrink-0 w-4 h-4 rounded border flex items-center justify-center"
                                style={{
                                  borderColor: isVisible ? tag.color : '#E0E0E0',
                                  backgroundColor: isVisible ? tag.color : '#FFFFFF',
                                }}
                              >
                                {isVisible && <span style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 1 }}>✓</span>}
                              </span>
                              <span
                                className="flex-shrink-0 w-2 h-2 rounded-full"
                                style={{ backgroundColor: tag.color }}
                              />
                              {tag.name}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 图表主体 */}
            {allTagsChartData.length === 0 || allTagsChartData.every(t => t.points.length === 0) ? (
              <div className="flex items-center justify-center py-12 text-sm" style={{ color: '#BDBDBD' }}>暂无数据</div>
            ) : (() => {
              // 收集所有日期
              const allDates = Array.from(new Set(
                allTagsChartData.flatMap(t => t.points.map((p: any) => p.date))
              )).sort();

              // 默认显示最近3个月
              const now = new Date();
              const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
              const threeMonthsAgoStr = threeMonthsAgo.toISOString().slice(0, 10);
              const defaultStartIdx = allDates.findIndex(d => d >= threeMonthsAgoStr);
              const startPercent = allDates.length > 0 && defaultStartIdx > 0
                ? Math.max(0, Math.floor((defaultStartIdx / allDates.length) * 100) - 2)
                : 0;

              // 旧数据或新增标签可能暂未具备某个百分比指标；缺失点留空而非让整张图报错。
              const getMetricValue = (point: any, mode: typeof allChartMode): number | null => {
                const raw = mode === 'amount' ? point?.pnl : mode === 'initial' ? point?.pctInitial : point?.pctMargin;
                if (raw === null || raw === undefined || raw === '') return null;
                const value = Number(raw);
                return Number.isFinite(value) ? value : null;
              };

              // 辅助函数：根据可视区间计算每个标签的最高/最低点，返回 markPoint 配置
              const buildMarkPoints = (tagDataList: typeof allTagsChartData, dates: string[], startPct: number, endPct: number, mode: typeof allChartMode, hidden: Set<string>) => {
                const total = dates.length;
                const startIdx = Math.floor(total * startPct / 100);
                const endIdx = Math.min(total - 1, Math.ceil(total * endPct / 100));
                return tagDataList
                  .filter(t => t.points.length > 0 && !hidden.has(t.name))
                  .map(tag => {
                    const datePointMap = new Map(tag.points.map((p: any) => [p.date, p]));
                    let maxVal = -Infinity, maxIdx2 = -1;
                    let minVal = Infinity, minIdx2 = -1;
                    for (let i = startIdx; i <= endIdx; i++) {
                      const p = datePointMap.get(dates[i]) as any;
                      if (!p) continue;
                      const v = getMetricValue(p, mode);
                      if (v === null) continue;
                      if (v > maxVal) { maxVal = v; maxIdx2 = i; }
                      if (v < minVal) { minVal = v; minIdx2 = i; }
                    }
                    const fmt = (v: number) => mode === 'amount'
                      ? (Math.abs(v) >= 10000 ? (v / 10000).toFixed(1) + '万' : v.toFixed(0))
                      : v.toFixed(1) + '%';
                    const markData: any[] = [];
                    if (maxIdx2 >= 0) markData.push({
                      coord: [maxIdx2, parseFloat(maxVal.toFixed(2))],
                      value: fmt(maxVal),
                      symbol: 'circle', symbolSize: 6,
                      itemStyle: { color: tag.color, borderColor: '#fff', borderWidth: 1.5 },
                      label: { show: true, formatter: fmt(maxVal), position: 'top', fontSize: 9, fontWeight: 600, color: tag.color, distance: 4, backgroundColor: 'rgba(255,255,255,0.88)', padding: [1, 3], borderRadius: 3 },
                    });
                    if (minIdx2 >= 0 && minIdx2 !== maxIdx2) markData.push({
                      coord: [minIdx2, parseFloat(minVal.toFixed(2))],
                      value: fmt(minVal),
                      symbol: 'circle', symbolSize: 6,
                      itemStyle: { color: tag.color, borderColor: '#fff', borderWidth: 1.5 },
                      label: { show: true, formatter: fmt(minVal), position: 'bottom', fontSize: 9, fontWeight: 600, color: tag.color, distance: 4, backgroundColor: 'rgba(255,255,255,0.88)', padding: [1, 3], borderRadius: 3 },
                    });
                    return { name: tag.name, markData };
                  });
              };

              // 构建ECharts series
              const buildSeries = (startPct: number, endPct: number) => {
                // 计算当前可见线数量（未被隐藏且有数据的线）
                const visibleLines = allTagsChartData.filter(t => t.points.length > 0 && !hiddenTags.has(t.name));
                const singleLine = visibleLines.length === 1 ? visibleLines[0] : null;
                // 只有1条可见线时，自动显示其可视区间内最高/最低点
                const markPoints = singleLine
                  ? buildMarkPoints(
                      [singleLine],
                      allDates, startPct, endPct, allChartMode, hiddenTags
                    )
                  : [];
                const mpMap = new Map(markPoints.map(m => [m.name, m.markData]));
                const hasActive = false; // 不再使用长按激活逻辑
                return allTagsChartData
                  .filter(t => t.points.length > 0)
                  .map(tag => {
                    const isHidden = hiddenTags.has(tag.name);
                    const isActive = singleLine !== null && tag.name === singleLine.name;
                    // 单线时其他线不存在，多线时全部正常显示
                    const dimmed = hasActive && !isActive && !isHidden;
                    const datePointMap = new Map(tag.points.map((p: any) => [p.date, p]));
                    const data: (number | null)[] = allDates.map(date => {
                      const p = datePointMap.get(date) as any;
                      if (!p) return null;
                      const metricValue = getMetricValue(p, allChartMode);
                      return metricValue === null ? null : parseFloat(metricValue.toFixed(2));
                    });
                    return {
                      name: tag.name,
                      type: 'line',
                      data,
                      smooth: true,
                      symbol: 'circle',
                      symbolSize: isActive ? 5 : 4,
                      showSymbol: false,
                      lineStyle: {
                        color: isHidden ? 'transparent' : tag.color,
                        width: isActive ? 2.5 : dimmed ? 1 : 2,
                        opacity: isHidden ? 0 : dimmed ? 0.2 : 1,
                      },
                      itemStyle: { color: tag.color },
                      opacity: isHidden ? 0 : dimmed ? 0.2 : 1,
                      connectNulls: true,
                      label: { show: false },
                      // 只有1条可见线时，自动显示该线可视区间内最高/最低点；多线时不显示
                      markPoint: (isHidden || !isActive) ? { data: [] } : {
                        data: mpMap.get(tag.name) ?? [],
                        animation: true,
                        silent: true,
                      },
                    };
                  });
              };

              const initialSeries = buildSeries(startPercent, 100);

              const option = {
                backgroundColor: '#FFFFFF',
                grid: { top: 28, right: 16, bottom: 52, left: 52 },
                xAxis: {
                  type: 'category',
                  data: allDates,
                  axisLine: { show: false },
                  axisTick: { show: false },
                  axisLabel: {
                    fontSize: 9,
                    color: '#BDBDBD',
                    formatter: (val: string) => val.slice(5),
                    interval: Math.max(0, Math.floor(allDates.length / 5) - 1),
                    margin: 6,
                  },
                  splitLine: { show: false },
                },
                yAxis: {
                  type: 'value',
                  axisLine: { show: false },
                  axisTick: { show: false },
                  axisLabel: {
                    fontSize: 9,
                    color: '#BDBDBD',
                    formatter: (val: number) => {
                      if (allChartMode === 'amount') {
                        const abs = Math.abs(val);
                        if (abs >= 10000) return (val / 10000).toFixed(1) + '万';
                        return val.toFixed(0);
                      }
                      return val.toFixed(1) + '%';
                    },
                  },
                  splitLine: { lineStyle: { color: '#F5F5F5', type: 'dashed' } },
                },
                tooltip: {
                  trigger: 'axis',
                  backgroundColor: '#1A1A1A',
                  borderColor: 'transparent',
                  textStyle: { color: '#FFFFFF', fontSize: 11 },
                  formatter: (params: any[]) => {
                    if (!params || params.length === 0) return '';
                    const date = params[0].axisValue;
                    let html = `<div style="color:#9E9E9E;font-size:10px;margin-bottom:4px">${date}</div>`;
                    params.forEach((p: any) => {
                      const rawVal = typeof p.value === 'object' && p.value !== null ? p.value.value : p.value;
                      if (rawVal === null || rawVal === undefined) return;
                      if (hiddenTags.has(p.seriesName)) return;
                      const val = allChartMode === 'amount'
                        ? `¥${Number(rawVal).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`
                        : `${Number(rawVal).toFixed(2)}%`;
                      html += `<div style="display:flex;align-items:center;gap:6px;margin-top:2px">`;
                      html += `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color}"></span>`;
                      html += `<span style="color:#CCCCCC">${p.seriesName}</span>`;
                      html += `<span style="font-weight:600;margin-left:auto;padding-left:8px">${val}</span></div>`;
                    });
                    return html;
                  },
                  axisPointer: { lineStyle: { color: 'rgba(211,47,47,0.3)', type: 'dashed' } },
                },
                legend: { show: false },
                dataZoom: [
                  // slider滑块：保留缩放功能
                  {
                    type: 'slider',
                    start: chartZoom ? chartZoom.start : startPercent,
                    end: chartZoom ? chartZoom.end : 100,
                    height: 18,
                    bottom: 4,
                    borderColor: 'transparent',
                    backgroundColor: '#F5F5F5',
                    fillerColor: 'rgba(211,47,47,0.15)',
                    handleStyle: { color: '#D32F2F', borderColor: '#D32F2F' },
                    moveHandleStyle: { color: '#D32F2F' },
                    textStyle: { color: 'transparent', fontSize: 0 },
                    showDetail: false,
                    brushSelect: false,
                  },
                  // inside：禁用手指拖动移动，但保留缩放
                  {
                    type: 'inside',
                    moveOnMouseMove: false,
                    moveOnMouseWheel: false,
                    zoomOnMouseWheel: false,
                    preventDefaultMouseMove: false,
                  },
                ],
                series: initialSeries,
              };

              // 长按计时器引用
              let longPressTimer: ReturnType<typeof setTimeout> | null = null;
              let longPressTarget: string | null = null;

              return (
                <div
                  className="px-1 pb-1"
                  style={{ touchAction: 'pan-y', userSelect: 'none' }}
                  onTouchMove={(e) => {
                    // 滑动时取消长按
                    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
                    e.stopPropagation();
                  }}
                  onTouchEnd={() => {
                    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
                  }}
                >
                  <ReactECharts
                    ref={echartsRef}
                    option={option}
                    style={{ height: '260px', width: '100%', touchAction: 'pan-y' }}
                    opts={{ renderer: 'canvas' }}
                    onEvents={{
                      datazoom: (params: any) => {
                        // 监听滑块拖动，将区间保存到 state
                        const start = params.start ?? params.batch?.[0]?.start;
                        const end = params.end ?? params.batch?.[0]?.end;
                        if (start !== undefined && end !== undefined) {
                          setChartZoom({ start, end });
                          // 如果只有1条可见线，直接通过ECharts实例实时更新markPoint，绕过React渲染延迟
                          const visibleNow = allTagsChartData.filter(t => t.points.length > 0 && !hiddenTags.has(t.name));
                          if (visibleNow.length === 1 && echartsRef.current) {
                            const chartInstance = echartsRef.current.getEchartsInstance?.();
                            if (chartInstance) {
                              const mps = buildMarkPoints([visibleNow[0]], allDates, start, end, allChartMode, hiddenTags);
                              const mpData = mps[0]?.markData ?? [];
                              // 找到该线对应的series索引
                              const seriesIdx = allTagsChartData.filter(t => t.points.length > 0).findIndex(t => t.name === visibleNow[0].name);
                              if (seriesIdx >= 0) {
                                chartInstance.setOption({
                                  series: [{ dataIndex: seriesIdx, markPoint: { data: mpData, animation: false, silent: true } }]
                                }, { replaceMerge: [] });
                              }
                            }
                          }
                        }
                      },
                      // 长按开始：记录目标线并开始计时
                      mousedown: (params: any) => {
                        if (longPressTimer) clearTimeout(longPressTimer);
                        longPressTarget = params.componentType === 'series' ? params.seriesName : null;
                        longPressTimer = setTimeout(() => {
                          longPressTimer = null;
                          if (longPressTarget) {
                            setActiveChartLine(prev => prev === longPressTarget ? null : longPressTarget);
                          } else {
                            setActiveChartLine(null);
                          }
                        }, 500); // 500ms 为长按阈值
                      },
                      // 鼠标抖动/移动时取消长按
                      mousemove: () => {
                        if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
                      },
                      // 松开时取消长按（如果还没触发）
                      mouseup: () => {
                        if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
                      },
                    }}
                  />
                </div>
              );
            })()}

            {/* 底部3个Tab切换 */}
            <div className="px-4 pb-4 pt-1 flex items-center justify-center gap-2">
              {(['amount', 'initial', 'margin'] as const).map(mode => {
                const active = allChartMode === mode;
                const label = mode === 'amount' ? '金额' : mode === 'initial' ? '波动' : '回报';
                return (
                  <button
                    key={mode}
                    onClick={() => setAllChartMode(mode)}
                    className="px-4 py-1.5 rounded-full text-xs font-medium transition-all"
                    style={{
                      backgroundColor: active ? '#D32F2F' : '#F5F5F5',
                      color: active ? '#FFFFFF' : '#757575',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>}
          </div>
          )}
        </div>
      )}

      {/* ── 个人备忘录（按当前用户与账本隔离） ── */}
      {showPersonalMemos && (
        <div className="fixed inset-0 z-[250] flex flex-col" style={{ backgroundColor: '#F7F7F7' }}>
          <div className="flex items-center justify-between px-4 py-3" style={{ backgroundColor: '#D32F2F', color: '#FFFFFF' }}>
            <button
              type="button"
              onClick={() => { setShowPersonalMemos(false); setMemoComposerOpen(false); setMemoEditingId(null); setMemoDraft(''); }}
              className="w-8 h-8 flex items-center justify-center"
              aria-label="关闭备忘录"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="text-base font-semibold">备忘</span>
            <button
              type="button"
              onClick={() => { setMemoEditingId(null); setMemoComposerVisibility(memoTab); setMemoDraft(''); setMemoComposerOpen(true); }}
              className="h-8 px-2.5 rounded-lg flex items-center gap-1 text-xs font-semibold"
              style={{ backgroundColor: 'rgba(255,255,255,0.92)', color: '#D32F2F' }}
            >
              <Plus className="w-3.5 h-3.5" />
              新建
            </button>
          </div>
          <div className="px-3 pt-2" style={{ backgroundColor: '#F7F7F7' }}>
            <div className="grid grid-cols-2 rounded-xl p-1" style={{ backgroundColor: '#EDEDED' }}>
              {([
                ['private', '私人备忘', '仅自己可见'],
                ['shared', '共享备忘', '与管理员共同可见'],
              ] as Array<[MemoVisibility, string, string]>).map(([visibility, label, hint]) => (
                <button
                  key={visibility}
                  type="button"
                  disabled={memoEditingId !== null}
                  onClick={() => {
                    setMemoTab(visibility);
                    if (memoEditingId === null) setMemoComposerVisibility(visibility);
                  }}
                  className="rounded-lg py-1.5 text-center disabled:opacity-55"
                  style={{ backgroundColor: memoTab === visibility ? '#FFFFFF' : 'transparent', boxShadow: memoTab === visibility ? '0 1px 3px rgba(0,0,0,0.10)' : 'none' }}
                >
                  <span className="flex items-center justify-center gap-1 text-xs font-semibold" style={{ color: memoTab === visibility ? '#D32F2F' : '#757575' }}>
                    {label}
                    <span className="min-w-4 h-4 px-1 rounded-full inline-flex items-center justify-center text-[10px]" style={{ backgroundColor: memoTab === visibility ? '#FDE7E7' : '#DDDDDD', color: memoTab === visibility ? '#D32F2F' : '#757575' }}>{memoCounts[visibility]}</span>
                  </span>
                  <span className="block text-[10px] mt-0.5" style={{ color: '#9E9E9E' }}>{hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto" style={{ padding: '14px 14px 32px', WebkitOverflowScrolling: 'touch' }}>
            {memoComposerOpen && (
              <div className="rounded-2xl mb-3" style={{ backgroundColor: '#FFFFFF', padding: '14px', border: '1px solid #F0F0F0' }}>
                <div className="text-sm font-semibold" style={{ color: '#222222' }}>{memoEditingId === null ? `新建${memoComposerVisibility === 'private' ? '私人' : '共享'}备忘` : '编辑备忘'}</div>
                <div className="text-[11px] mb-2" style={{ color: memoComposerVisibility === 'private' ? '#9E9E9E' : '#C0853E' }}>{memoComposerVisibility === 'private' ? '仅自己可见' : '与账本管理员共同可见'}</div>
                <textarea
                  value={memoDraft}
                  onChange={(event) => setMemoDraft(event.target.value)}
                  placeholder="写下需要记住的事情…"
                  maxLength={2000}
                  rows={6}
                  className="w-full rounded-xl text-sm outline-none resize-none"
                  style={{ backgroundColor: '#FAF3ED', border: '1px solid #E8DED6', color: '#222222', padding: '11px 12px', lineHeight: 1.6 }}
                />
                <div className="flex items-center justify-between gap-2 mt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px]" style={{ color: '#9E9E9E' }}>{memoDraft.length}/2000</span>
                    {memoEditingId !== null && (
                      <button
                        type="button"
                        disabled={deletePersonalMemoMutation.isPending}
                        onClick={() => {
                          if (!window.confirm('确定删除这条备忘吗？删除后不可恢复。')) return;
                          deletePersonalMemoMutation.mutate({ id: memoEditingId, ledgerId });
                        }}
                        className="h-8 px-2.5 rounded-lg flex items-center gap-1 text-xs font-medium disabled:opacity-40"
                        style={{ backgroundColor: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {deletePersonalMemoMutation.isPending ? '删除中…' : '删除'}
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => { setMemoComposerOpen(false); setMemoEditingId(null); setMemoDraft(''); }}
                      className="h-8 px-3 rounded-lg text-xs font-medium"
                      style={{ backgroundColor: '#F5F5F5', color: '#757575' }}
                    >取消</button>
                    <button
                      type="button"
                      disabled={!memoDraft.trim() || createPersonalMemoMutation.isPending || updatePersonalMemoMutation.isPending || deletePersonalMemoMutation.isPending}
                      onClick={() => {
                        const content = memoDraft.trim();
                        if (!content) return;
                        if (memoEditingId === null) createPersonalMemoMutation.mutate({ ledgerId, visibility: memoComposerVisibility, content });
                        else updatePersonalMemoMutation.mutate({ id: memoEditingId, ledgerId, content });
                      }}
                      className="h-8 px-3 rounded-lg text-xs font-semibold disabled:opacity-40"
                      style={{ backgroundColor: '#D32F2F', color: '#FFFFFF' }}
                    >{createPersonalMemoMutation.isPending || updatePersonalMemoMutation.isPending ? '保存中…' : '保存'}</button>
                  </div>
                </div>
              </div>
            )}
            {personalMemosQuery.isLoading ? (
              <div className="text-center text-sm py-10" style={{ color: '#9E9E9E' }}>正在加载备忘…</div>
            ) : personalMemos.length === 0 ? (
              <div className="text-center text-sm py-12" style={{ color: '#9E9E9E' }}>还没有{memoTab === 'private' ? '私人' : '共享'}备忘，点击右上角“新建”记录第一条。</div>
            ) : (
              <div className="space-y-2">
                {personalMemos.map((memo) => (
                  <button
                    key={memo.id}
                    type="button"
                    onClick={() => { setMemoEditingId(memo.id); setMemoComposerVisibility(memo.visibility); setMemoDraft(memo.content); setMemoComposerOpen(true); }}
                    className="w-full text-left rounded-2xl"
                    style={{ backgroundColor: '#FFFFFF', padding: '14px', border: '1px solid #F0F0F0' }}
                  >
                    <div style={{ color: '#1F2937', fontSize: 17, fontWeight: 700, lineHeight: 1.7, whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{memo.content}</div>
                    <div className="flex items-center justify-between gap-3 mt-2">
                      <div className="text-[11px]" style={{ color: '#BDBDBD' }}>
                        创建 {formatPersonalMemoTime(memo.createdAt)}{memo.updatedAt && memo.updatedAt !== memo.createdAt ? ` · 修改 ${formatPersonalMemoTime(memo.updatedAt)}` : ''}
                      </div>
                      <span className="flex shrink-0 items-center gap-1 text-xs" style={{ color: '#D32F2F' }}><Pencil className="w-3 h-3" />编辑</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 视角切换弹窗（管理员/创建者点击头像弹出） ── */}
      {showViewAsPicker && canSwitchView && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setShowViewAsPicker(false)}>
          <div
            className="w-full rounded-t-2xl overflow-hidden"
            style={{ backgroundColor: '#FFFFFF', maxHeight: '70vh' }}
            onClick={e => e.stopPropagation()}
          >
            {/* 弹窗标题 */}
            <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: '#F0F0F0' }}>
              <span className="text-base font-semibold" style={{ color: '#222' }}>切换视角</span>
              <button onClick={() => setShowViewAsPicker(false)}><X className="w-5 h-5" style={{ color: '#757575' }} /></button>
            </div>
            {/* 搜索框 */}
            <div className="px-4 py-2">
              <input
                type="text"
                placeholder="搜索成员..."
                value={viewAsSearch}
                onChange={e => setViewAsSearch(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                style={{ backgroundColor: '#F5F5F5', color: '#222', border: '1px solid #E0E0E0' }}
              />
            </div>
            {/* 成员列表 */}
            <div className="overflow-y-auto px-4 pb-6" style={{ maxHeight: '50vh' }}>
              {/* 返回自己视角 */}
              <button
                onClick={() => handleSwitchView(null)}
                className="w-full flex items-center gap-3 py-3 border-b"
                style={{ borderColor: '#F5F5F5' }}
              >
                <UserAvatar username={user?.username} avatar={user?.avatar} nickname={user?.nickname} size="md" />
                <div className="flex-1 text-left">
                  <div className="text-sm font-medium" style={{ color: '#222' }}>{user?.nickname || user?.username || '我自己'}</div>
                  <div className="text-xs" style={{ color: '#757575' }}>自己的视角</div>
                </div>
                {!viewAsUserId && <div className="w-2 h-2 rounded-full" style={{ backgroundColor: '#D32F2F' }} />}
              </button>
              {/* 其他成员 */}
              {(membersData || [])
                .filter((m: any) => m.userId !== user?.id)
                .filter((m: any) => {
                  if (!viewAsSearch) return true;
                  const name = (m.nickname || m.username || '').toLowerCase();
                  return name.includes(viewAsSearch.toLowerCase());
                })
                .map((m: any) => (
                  <button
                    key={m.userId}
                    onClick={() => handleSwitchView(m.userId)}
                    className="w-full flex items-center gap-3 py-3 border-b"
                    style={{ borderColor: '#F5F5F5' }}
                  >
                    <UserAvatar username={m.username} avatar={m.avatar} nickname={m.nickname} size="md" />
                    <div className="flex-1 text-left">
                      <div className="text-sm font-medium" style={{ color: '#222' }}>{m.nickname || m.username}</div>
                      <div className="text-xs" style={{ color: '#757575' }}>{m.role === 'owner' ? '创建者' : m.role === 'admin' ? '管理员' : '成员'}</div>
                    </div>
                    {viewAsUserId === m.userId && <div className="w-2 h-2 rounded-full" style={{ backgroundColor: '#D32F2F' }} />}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ── 视角切换黄色横幅提示条（切换后底部显示） ── */}
      {viewAsUserId && canSwitchView && (
        <div
          className="fixed bottom-0 left-0 right-0 z-[60] flex items-center justify-between px-4 py-3"
          style={{ backgroundColor: '#F59E0B', color: '#1A2340' }}
        >
          <div className="flex items-center gap-2 text-sm font-medium">
            <Users className="w-4 h-4" />
            <span>正在以 {(() => {
              const t = (membersData || []).find((m: any) => m.userId === viewAsUserId);
              return t ? (t.nickname || t.username) : '未知用户';
            })()} 的视角查看</span>
          </div>
          <button
            onClick={() => handleSwitchView(null)}
            className="px-3 py-1 rounded-full text-xs font-medium"
            style={{ backgroundColor: 'rgba(255,255,255,0.9)', color: '#333' }}
          >
            切回我的视角
          </button>
        </div>
      )}

      {/* ── 自定义名称编辑弹框 ── */}
      {/* 单击标签名：信息提示弹框 */}
      {pnlDetailModal !== null && (() => {
        const { tagName, tagAlias, isStockPortfolio = false, referenceDeposit: stockReferenceDeposit, ratio, initialBalance, capitalChange, capitalRecords, tagWithdraw, segments, totalPnl } = pnlDetailModal;
        const fmtAbs = (n: number) => '￥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const fmt = (n: number) => (n >= 0 ? '+' : '') + '￥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const fmtDate = (d: string) => { const [, m, dd] = d.split('-'); return `${Number(m)}月${Number(dd)}日`; };
        const pnlColor = totalPnl > 0 ? '#D32F2F' : totalPnl < 0 ? '#388E3C' : '#BDBDBD';
        const currentCapital = initialBalance + capitalChange;
        // 股票标签直接按成员全部当前持仓价值的20%汇总；手工标签维持原本金比例口径。
        const referenceDeposit = isStockPortfolio
          ? Number(stockReferenceDeposit || 0)
          : currentCapital * (ratio / 100) * 0.2;
        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setPnlDetailModal(null)}>
            <div className="bg-white rounded-2xl shadow-xl mx-4 w-full max-w-sm" style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              {/* 标题栏 */}
              <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid #F0F0F0' }}>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-base font-bold" style={{ color: '#1A1A1A' }}>{tagAlias !== tagName ? tagAlias : tagName}</span>
                    {tagAlias !== tagName && <span className="text-xs ml-2" style={{ color: '#BDBDBD' }}>{tagName}</span>}
                  </div>
                </div>
              </div>
              {/* 分段列表（可滚动） */}
              <div style={{ overflowY: 'auto', flex: 1, padding: '12px 20px' }}>
                {segments.map((seg, idx) => (
                  <div key={idx}>
                    {/* 分段标题 */}
                    {(() => {
                      const days = seg.startDate && seg.endDate ? Math.round((new Date(seg.endDate).getTime() - new Date(seg.startDate).getTime()) / 86400000) + 1 : 0;
                      return (
                        <div className="flex items-center gap-2 mb-2" style={{ marginTop: idx > 0 ? 12 : 0 }}>
                          <div className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: '#EEF2FF', color: '#3949AB' }}>
                            第 {seg.segNo} 段
                          </div>
                          <div className="text-xs" style={{ color: '#888' }}>
                            {fmtDate(seg.startDate)} — {fmtDate(seg.endDate)}
                          </div>
                          {days > 0 && (
                            <div className="text-xs px-1.5 py-0.5 rounded-full" style={{ background: '#F5F5F5', color: '#BDBDBD' }}>共 {days} 天</div>
                          )}
                          {seg.isPaused && (
                            <div className="text-xs px-1.5 py-0.5 rounded-full" style={{ background: '#E3F2FD', color: '#1565C0' }}>暂停中</div>
                          )}
                        </div>
                      );
                    })()}
                    {/* 计算过程卡片 */}
                    <div className="rounded-xl space-y-1" style={{ background: '#FAFAFA', padding: '10px 14px' }}>
                      {/* 本段本金（第1段=初始本金，第2段及以后=开始本金） */}
                      {idx === 0 ? (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-xs" style={{ color: '#888' }}>初始本金</span>
                            <span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{fmtAbs(initialBalance)}</span>
                          </div>
                          {capitalRecords.length > 0 && segments.length === 1 && (
                            capitalRecords.map((rec, ri) => (
                              <div key={ri} className="flex items-center justify-between">
                                <span className="text-xs" style={{ color: '#888' }}>{rec.isAdd ? '追加本金' : '减少本金'} <span style={{ color: '#BDBDBD' }}>({fmtDate(rec.date)})</span></span>
                                <span className="text-sm font-medium font-mono" style={{ color: rec.isAdd ? '#1565C0' : '#E65100' }}>{fmtAbs(rec.amount)}</span>
                              </div>
                            ))
                          )}
                          {(capitalChange !== 0 && segments.length === 1) && (
                            <div className="flex items-center justify-between" style={{ borderTop: '1px solid #E0E0E0', paddingTop: 4, marginTop: 2 }}>
                              <span className="text-xs font-medium" style={{ color: '#555' }}>当前本金</span>
                              <span className="text-sm font-bold font-mono" style={{ color: '#1A1A1A' }}>{fmtAbs(currentCapital)}</span>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center justify-between">
                          <span className="text-xs" style={{ color: '#888' }}>开始本金 <span style={{ color: '#BDBDBD', fontSize: 10 }}>(待设置)</span></span>
                          <span className="text-sm font-medium font-mono" style={{ color: '#BDBDBD' }}>—</span>
                        </div>
                      )}
                      {/* 分割线 */}
                      <div style={{ borderTop: '1px solid #E0E0E0', margin: '4px 0' }} />
                      {/* 最新余额行 */}
                      <div className="flex items-center justify-between">
                        <span className="text-xs" style={{ color: '#888' }}>最新余额 <span style={{ color: '#BDBDBD' }}>({fmtDate(seg.endDate)})</span></span>
                        <span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{fmtAbs(seg.endBalance)}</span>
                      </div>
                      {/* 累计提现行（仅当有提现时显示） */}
                      {tagWithdraw > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs" style={{ color: '#888' }}>累计提现</span>
                          <span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{fmtAbs(tagWithdraw)}</span>
                        </div>
                      )}
                      {/* 盈亏统计（标签视角）= 余额 + 提现 − 本金（正数=标签赚了红色，负数=标签亏了绿色） */}
                      {idx === 0 && (() => {
                        const segCapital = segments.length === 1 ? currentCapital : initialBalance;
                        // 股票标签的盈亏已由成员每笔“入场价 × 股数 − 最新价 × 股数”直接汇总，
                        // 不可用旧手工余额的反向公式重算。
                        const tagPnl = isStockPortfolio ? seg.pnl : seg.endBalance + tagWithdraw - segCapital;
                        return (
                          <div className="flex items-center justify-between">
                            <span className="text-xs" style={{ color: '#888' }}>盈亏统计</span>
                            <span className="text-sm font-medium font-mono" style={{ color: tagPnl > 0 ? '#D32F2F' : tagPnl < 0 ? '#388E3C' : '#BDBDBD' }}>{tagPnl > 0 ? '+' : tagPnl < 0 ? '−' : ''}{fmtAbs(tagPnl)}</span>
                          </div>
                        );
                      })()}
                      {/* 占比行 */}
                      <div className="flex items-center justify-between">
                        <span className="text-xs" style={{ color: '#888' }}>占比</span>
                        <span className="text-sm font-medium" style={{ color: '#555' }}>× {ratio.toFixed(2)}%</span>
                      </div>
                      {/* 分割线 */}
                      <div style={{ borderTop: '1px dashed #E0E0E0', margin: '6px 0' }} />
                      {/* 本段回报 */}
                      {idx === 0 && (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold" style={{ color: '#555' }}>本段回报</span>
                            <span className="text-sm font-bold" style={{ color: seg.pnl > 0 ? '#D32F2F' : seg.pnl < 0 ? '#388E3C' : '#BDBDBD' }}>
                              {seg.pnl > 0 ? '+' : seg.pnl < 0 ? '−' : ''}￥{Math.abs(seg.pnl).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between" style={{ borderTop: '1px solid #E0E0E0', paddingTop: 5 }}>
                            <span className="text-xs font-semibold" style={{ color: '#1565C0' }}>参考押金 <span className="font-normal" style={{ color: '#90A4AE' }}>{isStockPortfolio ? '当前个人持仓价值 × 20%' : '当前本金 × 占比 × 20%'}</span></span>
                            <span className="text-sm font-bold font-mono" style={{ color: '#1565C0' }}>￥{Math.abs(referenceDeposit).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        </>
                      )}
                      {idx > 0 && (
                        <div className="flex items-center justify-between" style={{ paddingTop: 2 }}>
                          <span className="text-xs font-semibold" style={{ color: '#555' }}>本段回报</span>
                          <span className="text-sm font-bold" style={{ color: seg.pnl > 0 ? '#D32F2F' : seg.pnl < 0 ? '#388E3C' : '#BDBDBD' }}>
                            {seg.pnl > 0 ? '+' : seg.pnl < 0 ? '−' : ''}￥{Math.abs(seg.pnl).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      )}
                    </div>
                    {/* 暂停/重启节点 */}
                    {idx < segments.length - 1 && (
                      <div className="flex items-center gap-2 my-2 px-1">
                        <div style={{ flex: 1, height: 1, background: '#E0E0E0' }} />
                        <div className="text-xs px-2 py-0.5 rounded-full" style={{ background: seg.isPaused ? '#E3F2FD' : '#E8F5E9', color: seg.isPaused ? '#1565C0' : '#2E7D32', whiteSpace: 'nowrap' }}>
                          {seg.isPaused ? '⏸ 暂停' : `▶ 重启 ${seg.resumeDate ? fmtDate(seg.resumeDate) : ''}`}
                        </div>
                        <div style={{ flex: 1, height: 1, background: '#E0E0E0' }} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {/* 底部合计 */}
              {segments.length > 1 && (
                <div style={{ padding: '12px 20px', borderTop: '1px solid #F0F0F0', background: '#FAFAFA', borderRadius: '0 0 16px 16px' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold" style={{ color: '#555' }}>合计回报</span>
                    <span className="text-lg font-bold" style={{ color: pnlColor }}>{fmt(totalPnl)}</span>
                  </div>
                </div>
              )}
              {/* 关闭按钮 */}
              <div style={{ padding: '10px 20px 16px', background: segments.length > 1 ? '#FAFAFA' : '#FFF', borderRadius: '0 0 16px 16px' }}>
                <button
                  className="w-full py-2 rounded-xl text-sm font-semibold"
                  style={{ background: '#F5F5F5', color: '#666' }}
                  onClick={() => setPnlDetailModal(null)}
                >关闭</button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* 细则弹窗 */}
      {showRules && (
        <div className="fixed inset-0 z-[200] flex flex-col" style={{ backgroundColor: '#F5F5F5' }}>
          {/* 顶部导航 */}
          <div className="flex items-center gap-3 px-4 py-4" style={{ backgroundColor: '#C62828' }}>
            <button
              onClick={() => setShowRules(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
            >
              <span style={{ color: '#fff', fontSize: 18, lineHeight: 1 }}>←</span>
            </button>
            <span className="text-base font-bold" style={{ color: '#fff' }}>账本细则</span>
          </div>
          {/* 内容区域（可滚动） */}
          <div className="flex-1 overflow-y-auto" style={{ padding: '16px 16px 32px' }}>
            {/* 第一块：融资利率 */}
            <div className="flex items-center gap-2 mb-2" style={{ marginTop: 0 }}>
              <div className="flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold" style={{ backgroundColor: '#C62828', flexShrink: 0 }}>1</div>
              <span className="text-sm font-bold" style={{ color: '#1A1A1A' }}>融资利率</span>
            </div>
            <div className="rounded-2xl bg-white mb-4" style={{ padding: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1.5px solid #F0F0F0' }}>
                    <th style={{ fontSize: 11, color: '#9E9E9E', fontWeight: 500, padding: '0 8px 8px', textAlign: 'left' }}>借款时长</th>
                    <th style={{ fontSize: 11, color: '#9E9E9E', fontWeight: 500, padding: '0 8px 8px', textAlign: 'center' }}>月利率</th>
                    <th style={{ fontSize: 11, color: '#9E9E9E', fontWeight: 500, padding: '0 8px 8px', textAlign: 'center' }}>年化</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: '不满 3 个月', rate: '3%', annual: '36%' },
                    { label: '满 3 个月', rate: '2%', annual: '24%' },
                    { label: '满 6 个月', rate: '1.5%', annual: '18%' },
                    { label: '满 12 个月', rate: '1%', annual: '12%' },
                  ].map((row, i, arr) => (
                    <tr key={row.label} style={{ borderBottom: i < arr.length - 1 ? '1px solid #F8F8F8' : 'none' }}>
                      <td style={{ fontSize: 13, color: '#1A1A1A', fontWeight: 500, padding: '11px 8px', textAlign: 'left' }}>{row.label}</td>
                      <td style={{ fontSize: 13, color: '#D32F2F', fontWeight: 700, padding: '11px 8px', textAlign: 'center' }}>{row.rate}</td>
                      <td style={{ fontSize: 13, color: '#424242', padding: '11px 8px', textAlign: 'center' }}>{row.annual}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ fontSize: 11, color: '#BDBDBD', lineHeight: 1.8, marginTop: 12 }}>
                · 不满 1 个月，按 1 个月计算<br />
                · 达到更长档位后，前期利息自动追溯调整为更低利率
              </div>
            </div>

            {/* 第二块：押金 */}
            <div className="flex items-center gap-2 mb-2" style={{ marginTop: 4 }}>
              <div className="flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold" style={{ backgroundColor: '#C62828', flexShrink: 0 }}>2</div>
              <span className="text-sm font-bold" style={{ color: '#1A1A1A' }}>押金要求</span>
            </div>
            <div className="rounded-2xl bg-white mb-4" style={{ padding: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <div className="rounded-xl mb-3" style={{ background: '#F8F8F8', padding: '10px 12px' }}>
                <div style={{ fontSize: 10, color: '#9E9E9E', fontWeight: 600, marginBottom: 4 }}>核心原则</div>
                <div style={{ fontSize: 13, color: '#1A1A1A', fontWeight: 600 }}>当日买入满仓跌停金额 ≤ 押金</div>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1.5px solid #F0F0F0' }}>
                    <th style={{ fontSize: 11, color: '#9E9E9E', fontWeight: 500, padding: '0 8px 8px', textAlign: 'left' }}>涨跌幅限制</th>
                    <th style={{ fontSize: 11, color: '#9E9E9E', fontWeight: 500, padding: '0 8px 8px', textAlign: 'center' }}>押金比例</th>
                    <th style={{ fontSize: 11, color: '#9E9E9E', fontWeight: 500, padding: '0 8px 8px', textAlign: 'center' }}>100万账户</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #F8F8F8' }}>
                    <td style={{ fontSize: 12, color: '#1A1A1A', fontWeight: 500, padding: '11px 8px', textAlign: 'left' }}>±20%（科创/创业板）</td>
                    <td style={{ fontSize: 13, color: '#D32F2F', fontWeight: 700, padding: '11px 8px', textAlign: 'center' }}>20%</td>
                    <td style={{ fontSize: 13, color: '#424242', padding: '11px 8px', textAlign: 'center' }}>20 万</td>
                  </tr>
                  <tr>
                    <td style={{ fontSize: 12, color: '#1A1A1A', fontWeight: 500, padding: '11px 8px', textAlign: 'left' }}>±10%（主板）</td>
                    <td style={{ fontSize: 13, color: '#D32F2F', fontWeight: 700, padding: '11px 8px', textAlign: 'center' }}>10%</td>
                    <td style={{ fontSize: 13, color: '#424242', padding: '11px 8px', textAlign: 'center' }}>10 万</td>
                  </tr>
                </tbody>
              </table>
              <div className="rounded-xl mt-3" style={{ background: '#FFF8F8', padding: '12px' }}>
                <div style={{ fontSize: 11, color: '#C62828', fontWeight: 700, marginBottom: 8 }}>举例说明</div>
                {[
                  { label: '交 10 万押金，做 ±20% 股票', value: '最多买 50 万' },
                  { label: '50 万 × 20% 跌停', value: '= 10 万 ≤ 押金 ✓' },
                ].map((row, i, arr) => (
                  <div key={row.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 0', borderBottom: i < arr.length - 1 ? '1px solid #FFE0E0' : 'none' }}>
                    <span style={{ fontSize: 12, color: '#757575' }}>{row.label}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#D32F2F' }}>{row.value}</span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11, color: '#BDBDBD', lineHeight: 1.8, marginTop: 12 }}>
                · 押金不足时，可降低仓位至满足要求<br />
                · 满仓跌停损失 = 买入金额 × 涨跌幅限制
              </div>
            </div>

            {/* 第三块：结算方式 */}
            <div className="flex items-center gap-2 mb-2" style={{ marginTop: 4 }}>
              <div className="flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold" style={{ backgroundColor: '#C62828', flexShrink: 0 }}>3</div>
              <span className="text-sm font-bold" style={{ color: '#1A1A1A' }}>结算方式</span>
            </div>
            <div className="rounded-2xl bg-white" style={{ padding: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              {/* 每日结算 */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <div className="rounded-lg flex items-center justify-center" style={{ width: 32, height: 32, background: '#FFF3F3', flexShrink: 0, fontSize: 16 }}>📅</div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1A1A1A', marginBottom: 3 }}>每日结算</div>
                  <div style={{ fontSize: 12, color: '#757575', lineHeight: 1.6 }}>每天收盘后实时结算，不论当日盈亏金额大小，均按实际数字结算</div>
                </div>
              </div>
              <div style={{ height: 1, background: '#F5F5F5', margin: '10px 0' }} />
              {/* 到数结算 */}
              <div style={{ display: 'flex', gap: 10 }}>
                <div className="rounded-lg flex items-center justify-center" style={{ width: 32, height: 32, background: '#FFF3F3', flexShrink: 0, fontSize: 16 }}>🎯</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1A1A1A', marginBottom: 3 }}>到数结算</div>
                  <div style={{ fontSize: 12, color: '#757575', lineHeight: 1.6 }}>设定目标金额，盈利或亏损任意一方达到目标即触发结算，双向有效</div>
                  <div className="rounded-lg mt-2" style={{ background: '#FFF8F8', padding: '10px 12px' }}>
                    <div style={{ fontSize: 10, color: '#EF9A9A', fontWeight: 600, marginBottom: 3 }}>举例（目标金额 ¥5,000）</div>
                    <div style={{ fontSize: 11, color: '#BF360C', lineHeight: 1.8 }}>
                      · 当日盈利累计达到 +¥5,000 → 触发结算<br />
                      · 当日亏损累计达到 −¥5,000 → 触发结算
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {aliasInfoTag !== null && (() => {
        const _infoAlias = (initialBalancesData?.balances as any)?.[`${aliasInfoTag}__alias`] ?? '';
        const _infoAliasTime = (initialBalancesData?.balances as any)?.[`${aliasInfoTag}__aliasTime`] ?? '';
        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }} onClick={() => setAliasInfoTag(null)}>
            <div className="bg-white rounded-2xl shadow-xl mx-6 w-full max-w-sm" style={{ padding: '20px 20px 16px' }} onClick={(e) => e.stopPropagation()}>
              <div className="text-base font-semibold mb-3" style={{ color: '#222' }}>标签名称信息</div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs" style={{ color: '#888', flexShrink: 0 }}>原始标签</span>
                <span className="text-sm font-semibold" style={{ color: '#D32F2F' }}>{aliasInfoTag}</span>
              </div>
              {_infoAlias ? (
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs" style={{ color: '#888', flexShrink: 0 }}>自定义名称</span>
                  <span className="text-sm font-semibold" style={{ color: '#1565C0' }}>{_infoAlias}</span>
                </div>
              ) : (
                <div className="text-xs mb-2" style={{ color: '#BDBDBD' }}>尚未设置自定义名称</div>
              )}
              {_infoAliasTime && (
                <div className="text-xs mb-3" style={{ color: '#BDBDBD' }}>上次修改：{_infoAliasTime}</div>
              )}
              <div className="text-xs mb-4" style={{ color: '#BDBDBD' }}>长按标签名可修改自定义名称</div>
              <button
                className="w-full py-2 rounded-xl text-sm font-semibold"
                style={{ background: '#F5F5F5', color: '#666' }}
                onClick={() => setAliasInfoTag(null)}
              >关闭</button>
            </div>
          </div>
        );
      })()}

      {aliasEditTag !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setAliasEditTag(null)}>
          <div className="bg-white rounded-2xl shadow-xl mx-6 w-full max-w-sm" style={{ padding: '20px 20px 16px' }} onClick={(e) => e.stopPropagation()}>
            {/* 标题 */}
            <div className="text-base font-semibold mb-1" style={{ color: '#222' }}>自定义显示名称</div>
            {/* 原始标签名 */}
            <div className="text-xs mb-3" style={{ color: '#888' }}>原始标签：<span style={{ color: '#D32F2F', fontWeight: 600 }}>{aliasEditTag}</span></div>
            {/* 已设置的自定义名称和时间 */}
            {(initialBalancesData?.balances as any)?.[`${aliasEditTag}__alias`] && (
              <div className="text-xs mb-2" style={{ color: '#888' }}>
                当前自定义：<span style={{ color: '#1565C0', fontWeight: 600 }}>{(initialBalancesData?.balances as any)?.[`${aliasEditTag}__alias`]}</span>
                {(initialBalancesData?.balances as any)?.[`${aliasEditTag}__aliasTime`] && (
                  <span style={{ marginLeft: 6, color: '#BDBDBD' }}>上次修改：{(initialBalancesData?.balances as any)?.[`${aliasEditTag}__aliasTime`]}</span>
                )}
              </div>
            )}
            {/* 输入框 */}
            <input
              type="text"
              className="w-full border rounded-xl px-3 py-2 text-sm mb-4"
              style={{ borderColor: '#E0E0E0', outline: 'none', color: '#222' }}
              placeholder={`输入自定义名称（留空则恢复原始标签）`}
              value={aliasEditValue}
              onChange={(e) => setAliasEditValue(e.target.value)}
              autoFocus
              maxLength={20}
            />
            {/* 按鈕 */}
            <div className="flex gap-2">
              <button
                className="flex-1 py-2 rounded-xl text-sm"
                style={{ background: '#F5F5F5', color: '#666' }}
                onClick={() => setAliasEditTag(null)}
              >取消</button>
              <button
                className="flex-1 py-2 rounded-xl text-sm font-semibold"
                style={{ background: '#D32F2F', color: '#fff', opacity: aliasSaving ? 0.7 : 1 }}
                disabled={aliasSaving}
                onClick={async () => {
                  setAliasSaving(true);
                  try {
                    const now = new Date();
                    const timeStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')} ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
                    // 增量合并：先读取现有配置，再合并新的 alias 字段，避免全量覆盖
                    const existingBalances = (initialBalancesData?.balances as Record<string, number | string>) ?? {};
                    const mergedBalances = {
                      ...existingBalances,
                      [`${aliasEditTag}__alias`]: aliasEditValue.trim(),
                      [`${aliasEditTag}__aliasTime`]: aliasEditValue.trim() ? timeStr : '',
                    };
                    await updateMyInitialBalancesMutation.mutateAsync({
                      ledgerId,
                      balances: mergedBalances,
                    });
                    setAliasEditTag(null);
                  } finally {
                    setAliasSaving(false);
                  }
                }}
              >{aliasSaving ? '保存中...' : '保存'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── 图片预览弹窗（普通成员点击日历格子时弹出） */}
      {showImagePreview && previewImages.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex flex-col"
          style={{ backgroundColor: 'rgba(0,0,0,0.92)' }}
        >
          {/* 顶部：图片计数 + 关闭按钮（任何状态下均可点击） */}
          <div className="flex items-center justify-between px-4 pt-4 pb-2 flex-shrink-0">
            <span className="text-white text-sm">
              {previewImages.length > 1 ? `${previewImageIndex + 1} / ${previewImages.length}` : '凭证查看'}
            </span>
            <button
              className="w-9 h-9 flex items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
              onClick={() => {
                setShowImagePreview(false);
                imgScaleRef.current = 1; imgTxRef.current = 0; imgTyRef.current = 0;
                setImgScale(1); setImgTranslateX(0); setImgTranslateY(0);
              }}
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </div>

          {/* 图片区域：由 useEffect 绑定原生 touch 事件 */}
          <div
            ref={imgContainerRef}
            className="flex-1 relative overflow-hidden"
            style={{ touchAction: 'none' }}
          >
            {/* 左箭头 */}
            {imgScale <= 1 && previewImages.length > 1 && previewImageIndex > 0 && (
              <button
                className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full"
                style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                onClick={() => {
                  const idx = Math.max(0, previewImageIndex - 1);
                  previewIndexRef.current = idx;
                  setPreviewImageIndex(idx);
                  imgScaleRef.current = 1; imgTxRef.current = 0; imgTyRef.current = 0;
                  setImgScale(1); setImgTranslateX(0); setImgTranslateY(0);
                }}
              >
                <ChevronLeft className="w-5 h-5 text-white" />
              </button>
            )}
            {/* 右箭头 */}
            {imgScale <= 1 && previewImages.length > 1 && previewImageIndex < previewImages.length - 1 && (
              <button
                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full"
                style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                onClick={() => {
                  const idx = Math.min(previewImages.length - 1, previewImageIndex + 1);
                  previewIndexRef.current = idx;
                  setPreviewImageIndex(idx);
                  imgScaleRef.current = 1; imgTxRef.current = 0; imgTyRef.current = 0;
                  setImgScale(1); setImgTranslateX(0); setImgTranslateY(0);
                }}
              >
                <ChevronRight className="w-5 h-5 text-white" />
              </button>
            )}
            {/* 图片本体 */}
            <div className="w-full h-full flex items-center justify-center px-12">
              <img
                src={previewImages[previewImageIndex]}
                alt={`图片${previewImageIndex + 1}`}
                className="max-w-full max-h-full object-contain rounded-lg"
                style={{
                  maxHeight: 'calc(100vh - 130px)',
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                  pointerEvents: 'none',
                  transform: `scale(${imgScale}) translate(${imgTranslateX / imgScale}px, ${imgTranslateY / imgScale}px)`,
                  transformOrigin: 'center center',
                  transition: imgPinchRef.current ? 'none' : 'transform 0.15s ease',
                }}
                onContextMenu={e => e.preventDefault()}
                draggable={false}
              />
            </div>
          </div>

          {/* 底部提示 + 圆点指示器 */}
          <div className="flex-shrink-0 pb-4">
            <div className="text-center text-xs py-1" style={{ color: 'rgba(255,255,255,0.5)' }}>
              {imgScale > 1 ? '双指缩小还原 · 单指拖动' : '双指放大 · 左右滑动切换'}
            </div>
            {previewImages.length > 1 && (
              <div className="flex justify-center gap-1.5 py-2">
                {previewImages.map((_, i) => (
                  <div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full transition-all"
                    style={{ backgroundColor: i === previewImageIndex ? '#fff' : 'rgba(255,255,255,0.4)' }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 股票预览弹窗（普通成员点击有蓝点/紫点的日历格子时弹出） ── */}
      {showStockPreview && previewStocks.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-8"
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          onClick={() => setShowStockPreview(false)}
        >
          <div
            className="w-full rounded-2xl overflow-hidden"
            style={{ backgroundColor: '#fff', maxWidth: '320px' }}
            onClick={e => e.stopPropagation()}
          >
            {/* 关闭按鈕 */}
            <div className="flex justify-end px-4 pt-3 pb-1">
              <button
                className="w-7 h-7 flex items-center justify-center rounded-full"
                style={{ backgroundColor: '#F0F0F0' }}
                onClick={() => setShowStockPreview(false)}
              >
                <X className="w-4 h-4" style={{ color: '#888' }} />
              </button>
            </div>
            {/* 股票列表 */}
            <div className="px-5 pb-5">
              {previewStocks.map((stock, idx) => (
                <div
                  key={stock.code}
                  className="flex items-center gap-3 py-2.5"
                  style={{ borderBottom: idx < previewStocks.length - 1 ? '1px solid #F0F0F0' : 'none' }}
                >
                  <span className="text-sm font-medium" style={{ color: '#1565C0', minWidth: '60px' }}>{stock.code}</span>
                  <span className="text-sm" style={{ color: '#222' }}>{stock.name || '未知名称'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── 本金变动历史弹窗 ── */}
      {showCapitalHistory && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center" onClick={() => setShowCapitalHistory(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <div
            className="relative bg-white rounded-2xl w-[85%] max-w-sm max-h-[70vh] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部 */}
            <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid #F0F0F0' }}>
              <div className="text-base font-bold text-gray-800">本金变动记录</div>
              <button onClick={() => setShowCapitalHistory(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            {/* 内容 */}
            <div className="px-5 py-4 overflow-y-auto max-h-[55vh]">
              {capitalHistory.length === 0 ? (
                <div className="text-center text-sm text-gray-400 py-8">暂无本金变动记录</div>
              ) : (
                <div className="space-y-3">
                  {/* 初始本金 */}
                  {stats.startDate && (() => {
                    const tagName = selectedTag?.name;
                    const initialVal = tagName && initialBalancesData?.balances ? initialBalancesData.balances[tagName] : null;
                    if (!initialVal) return null;
                    // 计算当前本金 = 初始 + 所有 capital_add - 所有 capital_reduce
                    const netChange = capitalHistory.reduce((sum: number, r: any) => {
                      const amt = Number(r.amount) || 0;
                      return r.description?.startsWith('capital_add') ? sum + amt : sum - amt;
                    }, 0);
                    return (
                      <>
                        <div className="flex items-center gap-3 py-2" style={{ borderBottom: '1px solid #F8F8F8' }}>
                          <div className="w-2 h-2 rounded-full bg-gray-400 flex-shrink-0" />
                          <div className="flex-1">
                            <div className="text-xs text-gray-500">初始本金</div>
                            <div className="text-[11px] text-gray-400">{stats.startDate}</div>
                          </div>
                          <div className="text-sm font-semibold text-gray-700">
                            ¥{Number(initialVal).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                        {/* 变动记录 */}
                        {capitalHistory.map((record: any) => {
                          const isAdd = record.description?.startsWith('capital_add');
                          const noteText = record.description?.includes(':') ? record.description.split(':').slice(1).join(':') : '';
                          return (
                            <div key={record.id} className="flex items-center gap-3 py-2" style={{ borderBottom: '1px solid #F8F8F8' }}>
                              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isAdd ? 'bg-blue-500' : 'bg-orange-500'}`} />
                              <div className="flex-1">
                                <div className="text-xs text-gray-700">{isAdd ? '增加本金' : '减少本金'}{noteText ? ` - ${noteText}` : ''}</div>
                                <div className="text-[11px] text-gray-400">{record.recordDate || ''}</div>
                              </div>
                              <div className={`text-sm font-semibold ${isAdd ? 'text-blue-600' : 'text-orange-600'}`}>
                                {isAdd ? '+' : '-'}¥{Number(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                              </div>
                            </div>
                          );
                        })}
                        {/* 当前本金汇总 */}
                        <div className="mt-3 pt-3" style={{ borderTop: '2px solid #F0F0F0' }}>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-gray-600">当前本金</span>
                            <span className="text-base font-bold text-gray-800">
                              ¥{(Number(initialVal) + netChange).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 提现记录弹窗 ── */}
      {showWithdrawHistory && (() => {
        if (selectedOrdinaryDownside) return <OrdinaryDownsideReturnDialog scope={selectedOrdinaryDownside} rawWithdrawRecords={withdrawRecords} onClose={() => setShowWithdrawHistory(false)} />;
        // 不算比例，只算标签账户本身的盈亏
        const legacyLatestBalance = stats.latestBalance ?? 0; // only the unchanged no-rule branch
        const accountPnl = legacyLatestBalance - stats.currentCapital;
        const totalPnlRaw = accountPnl + totalWithdraw;
        return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center" onClick={() => setShowWithdrawHistory(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <div
            className="relative bg-white rounded-2xl w-[85%] max-w-sm max-h-[70vh] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部 */}
            <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid #F0F0F0' }}>
              <div className="text-base font-bold text-gray-800">累计盈亏详情</div>
              <button onClick={() => setShowWithdrawHistory(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            {/* 内容 */}
            <div className="px-5 py-4 overflow-y-auto max-h-[55vh]">
              {/* 1. 账面剩余盈亏 */}
              <div className="mb-4">
                <div className="text-sm font-bold text-gray-800 mb-1">1. 账面剩余盈亏</div>
                <div className="text-xs text-gray-500 ml-2 mb-1">当前余额 - 当前本金</div>
                <div className="text-xs text-gray-600 ml-2">= ¥{legacyLatestBalance.toLocaleString('zh-CN', { minimumFractionDigits: 2 })} - ¥{stats.currentCapital.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
                <div className="text-sm font-bold ml-2 mt-0.5" style={{ color: accountPnl >= 0 ? '#D32F2F' : '#388E3C' }}>= {accountPnl >= 0 ? '+' : '-'}¥{Math.abs(accountPnl).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
              </div>

              {/* 2. 已提现盈亏 */}
              <div className="mb-4">
                <div className="text-sm font-bold text-gray-800 mb-1">2. 已提现盈亏</div>
                {withdrawRecords.length === 0 ? (
                  <div className="text-xs text-gray-400 ml-2">暂无提现记录</div>
                ) : (
                  <>
                    <div className="text-xs text-gray-500 ml-2 mb-1">共 {withdrawRecords.length} 次提现</div>
                    <div className="ml-2 space-y-1">
                      {withdrawRecords.map((record: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-green-500 flex-shrink-0" />
                          <span className="text-[11px] text-gray-400">{record.date || ''}</span>
                          <span className="text-xs font-medium text-green-600 ml-auto">+¥{Number(record.amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                    </div>
                    <div className="text-sm font-bold ml-2 mt-1 text-green-700">累计提现 = +¥{totalWithdraw.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
                  </>
                )}
              </div>

              {/* 汇总 */}
              <div className="pt-3" style={{ borderTop: '2px solid #F0F0F0' }}>
                <div className="text-sm font-bold text-gray-800 mb-1">汇总</div>
                <div className="text-xs text-gray-500 ml-2 mb-1">= 账面剩余盈亏 + 已提现盈亏</div>
                <div className="text-xs text-gray-600 ml-2">= {accountPnl >= 0 ? '+' : '-'}¥{Math.abs(accountPnl).toLocaleString('zh-CN', { minimumFractionDigits: 2 })} + ¥{totalWithdraw.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
                <div className="text-base font-bold ml-2 mt-1" style={{ color: totalPnlRaw >= 0 ? '#D32F2F' : '#388E3C' }}>= {totalPnlRaw >= 0 ? '+' : '-'}¥{Math.abs(totalPnlRaw).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ── 当日盈亏明细弹窗 ── */}
      {ordinaryPnlDetail && <OrdinaryDownsideReturnDialog scope={ordinaryPnlDetail} onClose={() => setOrdinaryPnlDetail(null)} />}
      {dailyPnlDetail && (() => {
        const detail = dailyPnlDetail;
        const resultColor = detail.todayPnl > 0 ? '#D32F2F' : detail.todayPnl < 0 ? '#388E3C' : '#BDBDBD';
        const signedMoney = (amount: number) => `${amount > 0 ? '+' : amount < 0 ? '−' : ''}￥${Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const money = (amount: number) => `￥${Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const hasBalanceSteps = detail.previousBalance !== null && detail.latestBalance !== null;
        const accountPnl = hasBalanceSteps
          ? Number(detail.previousBalance) + detail.capitalChange - detail.withdraw - Number(detail.latestBalance)
          : detail.latestPnl - detail.previousPnl;
        const previousLabel = detail.previousDate ? detail.previousDate.slice(5).replace('-', '/') : '上一有效数据';
        const latestLabel = detail.latestDate ? detail.latestDate.slice(5).replace('-', '/') : '当前数据';
        return (
          <div className="fixed inset-0 z-[500] flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setDailyPnlDetail(null)}>
            <div className="bg-white rounded-2xl shadow-xl mx-4 w-full max-w-sm" style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid #F0F0F0' }}>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-base font-bold" style={{ color: '#1A1A1A' }}>{detail.tagName}</span>
                    <span className="text-xs ml-2 px-2 py-0.5 rounded-full" style={{ background: '#FFF3F3', color: '#D32F2F' }}>当日盈亏</span>
                  </div>
                  <button type="button" aria-label="关闭当日盈亏明细" onClick={() => setDailyPnlDetail(null)} className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: '#F5F5F5', color: '#757575' }}><X className="w-4 h-4" /></button>
                </div>
              </div>

              <div style={{ overflowY: 'auto', flex: 1, padding: '12px 20px' }}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: '#EEF2FF', color: '#3949AB' }}>{detail.isFirstSettlement ? '首次盘尾' : '日度结算'}</div>
                  <div className="text-xs" style={{ color: '#888888' }}>{detail.isFirstSettlement ? `${latestLabel} · 15:05盘尾` : `${previousLabel} → ${latestLabel}`}</div>
                </div>

                <div className="rounded-xl space-y-1" style={{ background: '#FAFAFA', padding: '10px 14px' }}>
                  {detail.isStockPortfolio ? (
                    detail.isFirstSettlement ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs" style={{ color: '#888888' }}>当前个人累计盈亏</span>
                          <span className="text-sm font-medium font-mono" style={{ color: resultColor }}>{signedMoney(detail.latestPnl)}</span>
                        </div>
                        <div className="text-xs" style={{ color: '#BDBDBD' }}>首次有效盘尾以 0 为比较基准</div>
                        <div style={{ borderTop: '1px dashed #E0E0E0', margin: '6px 0' }} />
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold" style={{ color: '#555555' }}>当日个人盈亏</span>
                          <span className="text-sm font-bold" style={{ color: resultColor }}>{signedMoney(detail.todayPnl)}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-xs" style={{ color: '#888888' }}>{previousLabel} 累计盈亏</span>
                          <span className="text-sm font-medium font-mono" style={{ color: detail.previousPnl > 0 ? '#D32F2F' : detail.previousPnl < 0 ? '#388E3C' : '#1A1A1A' }}>{signedMoney(detail.previousPnl)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs" style={{ color: '#888888' }}>{latestLabel} 累计盈亏</span>
                          <span className="text-sm font-medium font-mono" style={{ color: detail.latestPnl > 0 ? '#D32F2F' : detail.latestPnl < 0 ? '#388E3C' : '#1A1A1A' }}>{signedMoney(detail.latestPnl)}</span>
                        </div>
                        <div style={{ borderTop: '1px dashed #E0E0E0', margin: '6px 0' }} />
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold" style={{ color: '#555555' }}>当日个人盈亏 <span className="font-normal" style={{ color: '#BDBDBD' }}>当前 − 上一盘尾</span></span>
                          <span className="text-sm font-bold" style={{ color: resultColor }}>{signedMoney(detail.todayPnl)}</span>
                        </div>
                      </>
                    )
                  ) : hasBalanceSteps ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs" style={{ color: '#888888' }}>{previousLabel} 上一笔余额</span>
                        <span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{money(Number(detail.previousBalance))}</span>
                      </div>
                      {detail.capitalChange !== 0 && <div className="flex items-center justify-between"><span className="text-xs" style={{ color: '#888888' }}>{detail.capitalChange > 0 ? '追加本金' : '减少本金'}</span><span className="text-sm font-medium font-mono" style={{ color: detail.capitalChange > 0 ? '#1565C0' : '#E65100' }}>{detail.capitalChange > 0 ? '+' : '−'}{money(detail.capitalChange)}</span></div>}
                      {detail.withdraw > 0 && <div className="flex items-center justify-between"><span className="text-xs" style={{ color: '#888888' }}>当日提现</span><span className="text-sm font-medium font-mono" style={{ color: '#E65100' }}>−{money(detail.withdraw)}</span></div>}
                      <div style={{ borderTop: '1px solid #E0E0E0', margin: '4px 0' }} />
                      <div className="flex items-center justify-between">
                        <span className="text-xs" style={{ color: '#888888' }}>{latestLabel} 最新余额</span>
                        <span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{money(Number(detail.latestBalance))}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs" style={{ color: '#888888' }}>剔除资金流后的账户盈亏</span>
                        <span className="text-sm font-medium font-mono" style={{ color: accountPnl > 0 ? '#D32F2F' : accountPnl < 0 ? '#388E3C' : '#BDBDBD' }}>{signedMoney(accountPnl)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs" style={{ color: '#888888' }}>占比</span>
                        <span className="text-sm font-medium" style={{ color: '#555555' }}>× {detail.ratio.toFixed(2)}%</span>
                      </div>
                      <div style={{ borderTop: '1px dashed #E0E0E0', margin: '6px 0' }} />
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold" style={{ color: '#555555' }}>当日回报</span>
                        <span className="text-sm font-bold" style={{ color: resultColor }}>{signedMoney(detail.todayPnl)}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between"><span className="text-xs" style={{ color: '#888888' }}>上一笔累计回报</span><span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{signedMoney(detail.previousPnl)}</span></div>
                      <div className="flex items-center justify-between"><span className="text-xs" style={{ color: '#888888' }}>当前累计回报</span><span className="text-sm font-medium font-mono" style={{ color: '#1A1A1A' }}>{signedMoney(detail.latestPnl)}</span></div>
                      <div className="flex items-center justify-between"><span className="text-xs" style={{ color: '#888888' }}>占比</span><span className="text-sm font-medium" style={{ color: '#555555' }}>× {detail.ratio.toFixed(2)}%</span></div>
                      <div style={{ borderTop: '1px dashed #E0E0E0', margin: '6px 0' }} />
                      <div className="flex items-center justify-between"><span className="text-xs font-semibold" style={{ color: '#555555' }}>当日回报 {!detail.ordinaryDownside && <span className="font-normal" style={{ color: '#BDBDBD' }}>累计回报差额 × 占比</span>}</span><span className="text-sm font-bold" style={{ color: resultColor }}>{signedMoney(detail.todayPnl)}</span></div>
                    </>
                  )}
                </div>
              </div>

              <div style={{ padding: '10px 20px 16px', background: '#FFFFFF', borderRadius: '0 0 16px 16px' }}>
                <button type="button" onClick={() => setDailyPnlDetail(null)} className="w-full py-2 rounded-xl text-sm font-semibold" style={{ background: '#F5F5F5', color: '#666666' }}>关闭</button>
              </div>
            </div>
          </div>
        );
      })()}

      {totalTodayPnlDetail && (() => {
        const detail = totalTodayPnlDetail;
        const resultColor = detail.total > 0 ? '#D32F2F' : detail.total < 0 ? '#388E3C' : '#757575';
        const signedMoney = (amount: number) => `${amount > 0 ? '+' : amount < 0 ? '−' : ''}￥${Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        return (
          <div className="fixed inset-0 z-[500] flex items-center justify-center px-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setTotalTodayPnlDetail(null)}>
            <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-xl" style={{ maxHeight: '84vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between" style={{ padding: '18px 20px 14px', borderBottom: '1px solid #F0F0F0' }}>
                <div><div className="text-base font-bold" style={{ color: '#1A1A1A' }}>当日盈亏合计</div><div className="mt-1 text-xs" style={{ color: '#888888' }}>仅汇总已更新标签的当日盈亏</div></div>
                <button type="button" aria-label="关闭当日盈亏合计" onClick={() => setTotalTodayPnlDetail(null)} className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: '#F5F5F5', color: '#757575' }}><X className="w-4 h-4" /></button>
              </div>
              <div className="overflow-y-auto" style={{ padding: '14px 20px 16px' }}>
                <div className="rounded-xl" style={{ padding: '13px 14px', background: '#F7F7F7', border: '1px solid #EEEEEE' }}><div className="text-xs font-medium" style={{ color: '#757575' }}>已计入 {detail.updated.length} 个标签</div><div className="mt-1 text-2xl font-bold" style={{ color: resultColor }}>{signedMoney(detail.total)}</div><div className="mt-2 text-xs" style={{ color: '#888888' }}>合计 = 下列所有已更新标签的当日盈亏之和</div></div>
                <div className="mt-4 text-xs font-bold" style={{ color: '#555555' }}>已计入明细</div>
                <div className="mt-2 overflow-hidden rounded-xl" style={{ border: '1px solid #EEEEEE' }}>
                  {detail.updated.map((item, index) => <div key={item.tagName} className="flex items-center justify-between gap-3" style={{ padding: '11px 14px', borderBottom: index < detail.updated.length - 1 ? '1px solid #F2F2F2' : 'none' }}><div className="min-w-0"><div className="truncate text-sm font-medium" style={{ color: '#333333' }}>{item.tagName}</div><div className="mt-0.5 text-[11px]" style={{ color: '#9E9E9E' }}>更新至 {item.latestDate}</div></div><div className="shrink-0 text-sm font-bold font-mono" style={{ color: item.amount > 0 ? '#D32F2F' : item.amount < 0 ? '#388E3C' : '#757575' }}>{signedMoney(item.amount)}</div></div>)}
                </div>
                {detail.pending.length > 0 && <><div className="mt-4 text-xs font-bold" style={{ color: '#888888' }}>未更新（不计入合计）</div><div className="mt-2 overflow-hidden rounded-xl" style={{ border: '1px solid #EEEEEE', background: '#FAFAFA' }}>{detail.pending.map((item, index) => <div key={item.tagName} className="flex items-center justify-between gap-3" style={{ padding: '10px 14px', borderBottom: index < detail.pending.length - 1 ? '1px solid #F0F0F0' : 'none' }}><span className="truncate text-sm" style={{ color: '#888888' }}>{item.tagName}</span><span className="shrink-0 text-[11px]" style={{ color: '#BDBDBD' }}>最新 {item.latestDate || '暂无数据'}</span></div>)}</div></>}
              </div>
              <div style={{ padding: '10px 20px 16px', borderTop: '1px solid #F0F0F0' }}><button type="button" onClick={() => setTotalTodayPnlDetail(null)} className="w-full rounded-xl py-2 text-sm font-semibold" style={{ background: '#F5F5F5', color: '#666666' }}>关闭</button></div>
            </div>
          </div>
        );
      })()}

      {canRecordCalendarNumber && calendarNumberEditor && <Ledger37CalendarNumberDialog
        key={`${marginTargetUserId}:${calendarNumberEditor.categoryId}:${calendarNumberEditor.date}`}
        categoryId={calendarNumberEditor.categoryId}
        date={calendarNumberEditor.date}
        onClose={() => setCalendarNumberEditor(null)}
        onSaved={() => { void refetchTransactions(); }}
      />}

      {/* ── 日历单日明细快览：普通管理员不开放资金/管理详情 ── */}
      {calendarDateDetail && (() => {
        const detail = calendarDateDetail;
        const dateLabel = new Date(`${detail.date}T12:00:00+08:00`).toLocaleDateString('zh-CN', {
          year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
        });
        const signedMoney = (amount: number | null | undefined) => {
          if (amount === null || amount === undefined || !Number.isFinite(amount)) return '--';
          return `${amount > 0 ? '+' : amount < 0 ? '−' : ''}￥${Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        };
        const plainMoney = (amount: number | null | undefined) => {
          if (amount === null || amount === undefined || !Number.isFinite(amount)) return '--';
          return `￥${Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        };
        const moneyColor = (amount: number | null | undefined) => amount === null || amount === undefined || amount === 0
          ? '#757575'
          : amount > 0 ? '#D32F2F' : '#388E3C';
        const summaryTags = [...(detail.summaryTags ?? [])].sort((left, right) => Math.abs(right.val) - Math.abs(left.val));
        const summaryTotal = detail.summaryPending ? null : summaryTags.reduce((sum, item) => sum + Number(item.val || 0), 0);
        const dayData = detail.scope === 'tag' ? dayMap.get(detail.date) : undefined;
        const dayRecords = dayData?.records ?? [];
        const stockPoint = detail.isStockPortfolio ? stockCalendarPointByDate.get(detail.date) : undefined;
        const ordinaryPoint = selectedOrdinaryDownside?.pointByDate.get(detail.date);
        const dailyReturn = detail.isStockPortfolio
          ? (stockPoint?.dailyPnl ?? null)
          : (selectedDailyReturnMap.get(detail.date) ?? null);
        const endBalance = detail.isStockPortfolio
          ? (stockPoint?.marketValue ?? null)
          : selectedOrdinaryDownside ? (ordinaryPoint?.balance ?? null)
          : (cumulativeMap.get(detail.date) ?? null);
        const totalReturn = detail.isStockPortfolio ? (stockPoint?.totalPnl ?? null) : null;
        const capitalChange = selectedOrdinaryDownside ? ordinaryPoint?.capitalChangeToday : capitalHistory
          .filter((record: any) => record.recordDate === detail.date)
          .reduce((sum: number, record: any) => sum + (record.description?.startsWith('capital_add') ? Number(record.amount) || 0 : -(Number(record.amount) || 0)), 0);
        const withdrawal = selectedOrdinaryDownside ? ordinaryPoint?.withdrawToday : withdrawRecords
          .filter((record) => record.date === detail.date)
          .reduce((sum, record) => sum + Number(record.amount || 0), 0);
        const dayDividends = ((dividendRecordsData?.records ?? []) as any[]).filter((record: any) => {
          const recordDate = String(record.created_at ?? '').slice(0, 10);
          return recordDate === detail.date && (!detail.tagName || record.tag_name === detail.tagName);
        });
        const dividendTotal = dayDividends.reduce((sum: number, record: any) => sum + Number(record.amount || 0), 0);
        const hasAttachments = dayRecords.some((record: any) => (
          (Array.isArray(record.images) && record.images.length > 0)
          || Boolean(record.imageUrl)
          || (Array.isArray(record.stockCodes) && record.stockCodes.length > 0)
        ));
        const viewTargetMember = viewAsUserId ? (membersData || []).find((member: any) => member.userId === viewAsUserId) : null;
        const viewTargetCanEdit = viewTargetMember ? (viewTargetMember.role === 'owner' || viewTargetMember.role === 'admin') : true;
        const effectiveCanEdit = canEdit && (!viewAsUserId || viewTargetCanEdit);
        const primaryValue = detail.scope === 'summary' ? summaryTotal : dailyReturn;
        const primaryLabel = detail.scope === 'summary' ? '当日回报合计' : (detail.isStockPortfolio
          ? ledgerId === 37 ? `${stockCalendarScopeLabel}当日盈亏` : '当日日结回报' : '当日回报');

        return (
          <div className="fixed inset-0 z-[520] flex items-end justify-center bg-black/50" onClick={() => setCalendarDateDetail(null)}>
            <div className="w-full max-w-md overflow-hidden rounded-t-2xl bg-white shadow-2xl" style={{ maxHeight: '84vh', display: 'flex', flexDirection: 'column' }} onClick={(event) => event.stopPropagation()}>
              <div className="flex items-start justify-between px-5 pb-3 pt-5" style={{ borderBottom: '1px solid #F0F0F0' }}>
                <div className="min-w-0">
                  <div className="text-base font-bold" style={{ color: '#1A1A1A' }}>单日明细快览</div>
                  <div className="mt-1 truncate text-xs" style={{ color: '#757575' }}>
                    {dateLabel}{detail.scope === 'tag' && detail.tagName ? ` · ${detail.tagName}` : ' · 全部标签'}
                  </div>
                </div>
                <button type="button" aria-label="关闭单日明细快览" onClick={() => setCalendarDateDetail(null)} className="ml-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: '#F5F5F5', color: '#757575' }}>
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto px-5 py-4">
                <div className="rounded-xl px-4 py-3" style={{ background: '#FFF7F7', border: '1px solid #F4D7D7' }}>
                  <div className="text-xs font-medium" style={{ color: '#8A5A5A' }}>{primaryLabel}</div>
                  <div className="mt-1 text-2xl font-bold" style={{ color: moneyColor(primaryValue) }}>{signedMoney(primaryValue)}</div>
                  <div className="mt-1 text-[11px] leading-4" style={{ color: '#9E9E9E' }}>
                    {detail.scope === 'summary' ? '仅汇总当日已更新标签，已剔除本金与提现资金流。'
                      : detail.isStockPortfolio ? `${ledgerId === 37 ? selectedStockCalendarScope === 'total' ? '标签全部股票总盈亏。' : '个人获配份额日结盈亏。' : ''}当天A股＋隔夜美股，按该日15:05锁定汇率统计。`
                      : '当日回报已剔除本金变动与提现等资金流。'}
                  </div>
                </div>
                {detail.scope === 'tag' && selectedOrdinaryDownside && <div className="mt-3"><OrdinaryDownsideReturnDisclosure scope={selectedOrdinaryDownside} date={detail.date} /></div>}
                {detail.isStockPortfolio && stockPoint?.usdCnyRate != null && (
                  <details className="mt-3 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-[11px] leading-5 text-gray-500">
                    <summary className="cursor-pointer">折算依据 · 日结已固定</summary>
                    <div className="mt-1">1 USD＝{stockPoint.usdCnyRate.toFixed(6)} CNY · {detail.date} 15:05</div>
                    <div className="flex justify-between gap-2"><span>股票变化</span><span>{signedMoney(stockPoint.stockDailyPnl)}</span></div>
                    <div className="flex justify-between gap-2"><span>汇率变化</span><span>{signedMoney(stockPoint.fxDailyPnl)}</span></div>
                    <div>{stockPoint.fxSource === 'yahoo_usdcny_5m' ? '美元人民币历史分时报价' : '美元人民币报价'}，后续实时汇率不会改动此日金额。</div>
                  </details>
                )}

                {detail.scope === 'summary' ? (
                  <>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-xs font-bold" style={{ color: '#555555' }}>已更新标签</span>
                      <span className="text-xs" style={{ color: '#9E9E9E' }}>{summaryTags.length} 个</span>
                    </div>
                    {summaryTags.length > 0 ? (
                      <div className="mt-2 overflow-hidden rounded-xl" style={{ border: '1px solid #EEEEEE' }}>
                        {summaryTags.map((item, index) => (
                          <div key={item.name} className="flex items-center justify-between gap-3" style={{ padding: '11px 14px', borderBottom: index < summaryTags.length - 1 ? '1px solid #F2F2F2' : 'none' }}>
                            <span className="min-w-0 truncate text-sm font-medium" style={{ color: '#333333' }}>{item.name}</span>
                            <span className="shrink-0 font-mono text-sm font-bold" style={{ color: moneyColor(item.val) }}>{signedMoney(item.val)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2 rounded-xl py-7 text-center text-sm" style={{ background: '#FAFAFA', color: '#9E9E9E' }}>当天暂无已更新标签</div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl" style={{ border: '1px solid #EEEEEE' }}>
                      <div className="px-3 py-3" style={{ borderRight: '1px solid #EEEEEE', borderBottom: '1px solid #EEEEEE' }}>
                        <div className="text-[11px]" style={{ color: '#888888' }}>{detail.isStockPortfolio ? '盘尾市值' : '日末余额'}</div>
                        <div className="mt-1 font-mono text-sm font-bold" style={{ color: '#1A1A1A' }}>{plainMoney(endBalance)}</div>
                      </div>
                      <div className="px-3 py-3" style={{ borderBottom: '1px solid #EEEEEE' }}>
                        <div className="text-[11px]" style={{ color: '#888888' }}>{detail.isStockPortfolio
                          ? ledgerId === 37 ? `${stockCalendarScopeLabel}累计盈亏` : '累计日结回报' : '当日账目'}</div>
                        <div className="mt-1 font-mono text-sm font-bold" style={{ color: detail.isStockPortfolio ? moneyColor(totalReturn) : '#1A1A1A' }}>
                          {detail.isStockPortfolio ? signedMoney(totalReturn) : `${dayRecords.length} 笔`}
                        </div>
                      </div>
                      {!detail.isStockPortfolio && <>
                        <div className="px-3 py-3" style={{ borderRight: '1px solid #EEEEEE' }}>
                          <div className="text-[11px]" style={{ color: '#888888' }}>本金变动</div>
                          <div className="mt-1 font-mono text-sm font-bold" style={{ color: capitalChange == null || capitalChange === 0 ? '#757575' : capitalChange > 0 ? '#1565C0' : '#E65100' }}>{signedMoney(capitalChange)}</div>
                        </div>
                        <div className="px-3 py-3">
                          <div className="text-[11px]" style={{ color: '#888888' }}>提现 / 分红</div>
                          <div className="mt-1 font-mono text-sm font-bold" style={{ color: withdrawal != null && withdrawal + dividendTotal > 0 ? '#E65100' : '#757575' }}>
                            {withdrawal == null ? '待更新' : withdrawal > 0 || dividendTotal > 0 ? `−${plainMoney(withdrawal + dividendTotal)}` : '--'}
                          </div>
                        </div>
                      </>}
                    </div>

                    {dayRecords.length > 0 && (
                      <>
                        <div className="mt-4 text-xs font-bold" style={{ color: '#555555' }}>当日账目</div>
                        <div className="mt-2 overflow-hidden rounded-xl" style={{ border: '1px solid #EEEEEE' }}>
                          {dayRecords.map((record: any, index: number) => (
                            <div key={record.id ?? `${detail.date}-${index}`} className="flex items-center gap-3" style={{ padding: '10px 13px', borderBottom: index < dayRecords.length - 1 ? '1px solid #F2F2F2' : 'none' }}>
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: '#D32F2F' }} />
                              <span className="min-w-0 flex-1 truncate text-sm" style={{ color: '#444444' }}>{String(record.description || record.category || record.type || '账目记录')}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {dayDividends.length > 0 && (
                      <div className="mt-3 rounded-xl px-3 py-2.5" style={{ background: '#FFF8E8', border: '1px solid #F7E2A5' }}>
                        <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium" style={{ color: '#8A6500' }}>当日分红已入钱包</span><span className="font-mono text-sm font-bold" style={{ color: '#B26A00' }}>−{plainMoney(dividendTotal)}</span></div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="space-y-2 px-5 py-3" style={{ borderTop: '1px solid #F0F0F0' }}>
                {detail.scope === 'tag' && hasAttachments && (
                  <button type="button" onClick={() => { setCalendarDateDetail(null); openCalendarDayAttachments(detail.date); }} className="w-full rounded-xl border py-2.5 text-sm font-semibold" style={{ borderColor: '#E0E0E0', color: '#555555' }}>查看当日附件</button>
                )}
                {detail.scope === 'tag' && effectiveCanEdit && (
                  <button type="button" onClick={() => openCalendarRecordEditor(detail.date)} className="w-full rounded-xl py-2.5 text-sm font-semibold" style={{ background: '#D32F2F', color: '#FFFFFF' }}>
                    {detail.isStockPortfolio ? '查看持仓维护' : dayRecords.length > 0 ? '编辑当日记录' : '新增当日记录'}
                  </button>
                )}
                <button type="button" onClick={() => setCalendarDateDetail(null)} className="w-full rounded-xl py-2.5 text-sm font-semibold" style={{ background: '#F5F5F5', color: '#666666' }}>关闭</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── 盈亏计算详情弹窗 ── */}
      {showPnlExplain && (() => {
        if (selectedOrdinaryDownside) return <OrdinaryDownsideReturnDialog scope={selectedOrdinaryDownside} onClose={() => setShowPnlExplain(false)} />;
        // 计算弹窗内需要的数据
        const initialBalance = stats.initialBalance;
        const latestBalance = stats.latestBalance ?? 0; // only the unchanged no-rule branch
        const latestDate = stats.latestDate || '';
        const capitalNet = stats.capitalNetChange || 0;
        const ratioVal = selectedTag?.name && initialBalancesData?.balances
          ? Number(initialBalancesData.balances[`${selectedTag.name}__ratio`] ?? 100)
          : 100;
        const ratio = ratioVal / 100;
        const currentCapital = initialBalance + capitalNet;
        // 盈亏 = (当前本金 - 最新余额 - 累计提现) × ratio
        const rawPnl = currentCapital - latestBalance - totalWithdraw;
        const totalPnl = rawPnl * ratio;
        const fmtAbs = (n: number) => '￥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const fmt = (n: number) => (n >= 0 ? '+' : '') + '￥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return (
          <div className="fixed inset-0 z-[500] flex items-center justify-center" onClick={() => setShowPnlExplain(false)}>
            <div className="absolute inset-0 bg-black/50" />
            <div
              className="relative bg-white rounded-2xl w-[88%] max-w-sm max-h-[80vh] overflow-hidden shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 头部 */}
              <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid #F0F0F0' }}>
                <div className="text-base font-bold text-gray-800">回报计算明细</div>
                <button onClick={() => setShowPnlExplain(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center">
                  <X className="w-4 h-4 text-gray-500" />
                </button>
              </div>
              {/* 内容 */}
              <div className="px-5 py-4 overflow-y-auto max-h-[65vh] text-sm text-gray-700">
                <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2 mb-3">公式：回报 = (初始本金 + 增减本金 − 最新余额 − 累计提现) × 占比</div>
                <div className="bg-gray-50 rounded-lg px-3 py-2 space-y-1">
                  <div className="text-xs text-gray-600 flex justify-between">
                    <span>初始本金</span>
                    <span className="font-medium font-mono">{fmtAbs(initialBalance)}</span>
                  </div>
                  {capitalNet !== 0 && (
                    <div className="text-xs text-gray-600 flex justify-between">
                      <span>{capitalNet > 0 ? '追加本金' : '减少本金'}</span>
                      <span className={`font-medium font-mono ${capitalNet > 0 ? 'text-blue-600' : 'text-orange-600'}`}>{capitalNet > 0 ? '+' : ''}{fmtAbs(capitalNet)}</span>
                    </div>
                  )}
                  <div className="text-xs text-gray-800 flex justify-between border-t border-gray-200 pt-1">
                    <span className="font-medium">当前本金</span>
                    <span className="font-bold font-mono">{fmtAbs(currentCapital)}</span>
                  </div>
                  <div className="text-xs text-gray-600 flex justify-between">
                    <span>最新余额 <span className="text-gray-400">({latestDate})</span></span>
                    <span className="font-medium font-mono text-red-500">−{fmtAbs(latestBalance)}</span>
                  </div>
                  {totalWithdraw > 0 && (
                    <div className="text-xs text-gray-600 flex justify-between">
                      <span>累计提现</span>
                      <span className="font-medium font-mono text-red-500">−{fmtAbs(totalWithdraw)}</span>
                    </div>
                  )}
                  <div className="text-xs text-gray-600 flex justify-between">
                    <span>占比</span>
                    <span className="font-medium">× {ratioVal.toFixed(2)}%</span>
                  </div>
                  <div className="text-xs font-mono text-gray-400 bg-white rounded px-2 py-1">
                    ({fmtAbs(currentCapital)} − {fmtAbs(latestBalance)}{totalWithdraw > 0 ? ` − ${fmtAbs(totalWithdraw)}` : ''}) × {ratioVal.toFixed(2)}%
                  </div>
                  <div className={`text-sm font-bold flex justify-between pt-1 border-t border-gray-200 ${totalPnl >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                    <span>累计回报</span>
                    <span>{fmt(totalPnl)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 px-1">
                  <span className="text-xs text-gray-500">收益率</span>
                  <span className={`text-sm font-semibold ${stats.returnRate !== null && stats.returnRate >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {stats.returnRate === null ? '待更新' : `${stats.returnRate >= 0 ? '+' : ''}${stats.returnRate.toFixed(2)}%`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── 全部模式说明弹窗 ── */}
      {showAllModeHelp && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center" onClick={() => setShowAllModeHelp(null)}>
          <div className="absolute inset-0 bg-black/50" />
          <div className="relative bg-white rounded-2xl w-[88%] max-w-sm max-h-[80vh] overflow-hidden shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid #F0F0F0' }}>
              <div className="text-base font-bold text-gray-800">
                {showAllModeHelp === 'value' ? '「实时价値」计算说明' : showAllModeHelp === 'pnl' ? '「实时波动」计算说明' : '「押金合计」说明'}
              </div>
              <button onClick={() => setShowAllModeHelp(null)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <div className="px-5 py-4 overflow-y-auto max-h-[65vh] text-sm text-gray-700 space-y-3">
              {(() => {
                const totalDividend = Object.values(dividendByTag).reduce((s: number, v: any) => s + Number(v), 0);
                const perTag = allTagsStats.perTagDetail ?? [];
                const fmt = (n: number | null) => n !== null && Number.isFinite(n) ? (n > 0 ? '+' : n < 0 ? '-' : '') + '￥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '待更新';
                const fmtAbs = (n: number | null) => n === null ? '待更新' : '￥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

                if (showAllModeHelp === 'value') {
                  const value = overviewTotalPnlRef.current === null ? null : allTagsStats.totalMargin + overviewTotalPnlRef.current - totalDividend;
                  return (
                    <>
                      <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">公式：价値 = 押金总和 + 盈亏总和 − 分红净额</div>
                      <div className="font-semibold text-gray-900">① 押金净额
                        <span className="ml-2 font-mono text-red-600">{formatSignedMarginCny(allTagsStats.totalMargin)}</span>
                        <span className="ml-1 text-xs font-normal text-gray-400">(存入与转出平移后的净额)</span>
                      </div>
                      <div className="font-semibold text-gray-900">② 盈亏总和
                        <span className="ml-2 font-mono" style={{ color: overviewTotalPnlRef.current === null ? '#9E9E9E' : overviewTotalPnlRef.current >= 0 ? '#D32F2F' : '#388E3C' }}>{fmt(overviewTotalPnlRef.current)}</span>
                        <span className="ml-1 text-xs font-normal text-gray-400">(全部标签客户盈亏加总)</span>
                      </div>
                      <div className="font-semibold text-gray-900">③ 分红净额
                        <span className="ml-2 font-mono" style={{ color: totalDividend > 0 ? '#D32F2F' : totalDividend < 0 ? '#388E3C' : '#424242' }}>{fmt(totalDividend)}</span>
                        <span className="ml-1 text-xs font-normal text-gray-400">(正数为已付分红，负数为钱包回填扣回)</span>
                      </div>
                      <div className="pt-3" style={{ borderTop: '2px solid #F0F0F0' }}>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-gray-900">价値</span>
                          <span className={`text-lg font-bold ${value === null ? 'text-gray-400' : value >= 0 ? 'text-red-600' : 'text-green-600'}`}>{fmt(value)}</span>
                        </div>
                        <div className="text-xs text-gray-400 mt-1">{formatSignedMarginCny(allTagsStats.totalMargin)} + ({fmt(overviewTotalPnlRef.current)}) − ({fmt(totalDividend)}) = {fmt(value)}</div>
                      </div>
                    </>
                  );
                }

                if (showAllModeHelp === 'pnl') {
                  return (
                    <>
                      <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">手工余额标签：回报 = (初始本金 + 增减本金 − 最新余额 − 累计提现) × 占比；股票标签：回报 = 所有个人批次的买入成本 − 当前持仓价值。</div>
                      {perTag.map((t, i) => (
                        <div key={t.tagName} className="bg-gray-50 rounded-lg px-3 py-2 space-y-1">
                          <div className="font-semibold text-gray-900 text-xs">标签「{t.tagName}」</div>
                          {t.ordinaryDownside ? <OrdinaryDownsideReturnDisclosure scope={t.ordinaryDownside} date={t.latestDate || undefined} /> : !t.hasData ? (
                            <div className="text-xs text-gray-400">暂无余额记录，跳过</div>
                          ) : t.isStockPortfolio ? (
                            <>
                              <div className="text-xs text-gray-600 flex justify-between">
                                <span>个人买入成本</span>
                                <span className="font-medium font-mono">{fmtAbs(t.initialBalance)}</span>
                              </div>
                              <div className="text-xs text-gray-600 flex justify-between">
                                <span>当前个人持仓价值 <span className="text-gray-400">({t.latestDate})</span></span>
                                <span className="font-medium font-mono text-red-500">−{fmtAbs(t.latestBalance)}</span>
                              </div>
                              <div className="text-xs font-mono text-gray-400 bg-white rounded px-2 py-1">
                                {fmtAbs(t.initialBalance)} − {fmtAbs(t.latestBalance)}
                              </div>
                              <div className={`text-sm font-bold flex justify-between pt-1 border-t border-gray-200 ${t.tagPnl !== null && t.tagPnl >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                                <span>本标签回报</span>
                                <span>{fmt(t.tagPnl)}</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="text-xs text-gray-600 flex justify-between">
                                <span>初始本金</span>
                                <span className="font-medium font-mono">{fmtAbs(t.initialBalance)}</span>
                              </div>
                              {t.capitalChange !== 0 && (
                                <div className="text-xs text-gray-600 flex justify-between">
                                  <span>{t.capitalChange > 0 ? '追加本金' : '减少本金'}</span>
                                  <span className={`font-medium font-mono ${t.capitalChange > 0 ? 'text-blue-600' : 'text-orange-600'}`}>{t.capitalChange > 0 ? '+' : ''}{fmtAbs(t.capitalChange)}</span>
                                </div>
                              )}
                              <div className="text-xs text-gray-800 flex justify-between border-t border-gray-200 pt-1">
                                <span className="font-medium">当前本金</span>
                                <span className="font-bold font-mono">{fmtAbs(t.effectiveInitial)}</span>
                              </div>
                              <div className="text-xs text-gray-600 flex justify-between">
                                <span>最新余额 <span className="text-gray-400">({t.latestDate})</span></span>
                                <span className="font-medium font-mono text-red-500">−{fmtAbs(t.latestBalance)}</span>
                              </div>
                              {t.tagWithdraw > 0 && (
                                <div className="text-xs text-gray-600 flex justify-between">
                                  <span>累计提现</span>
                                  <span className="font-medium font-mono text-red-500">−{fmtAbs(t.tagWithdraw)}</span>
                                </div>
                              )}
                              <div className="text-xs text-gray-600 flex justify-between">
                                <span>占比</span>
                                <span className="font-medium">× {(t.ratio * 100).toFixed(2)}%</span>
                              </div>
                              <div className="text-xs font-mono text-gray-400 bg-white rounded px-2 py-1">
                                ({fmtAbs(t.effectiveInitial)} − {fmtAbs(t.latestBalance)}{t.tagWithdraw > 0 ? ` − ${fmtAbs(t.tagWithdraw)}` : ''}) × {(t.ratio*100).toFixed(2)}%
                              </div>
                              <div className={`text-sm font-bold flex justify-between pt-1 border-t border-gray-200 ${t.tagPnl !== null && t.tagPnl >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                                <span>本标签回报</span>
                                <span>{fmt(t.tagPnl)}</span>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                      <div className="pt-3" style={{ borderTop: '2px solid #F0F0F0' }}>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-gray-900">盈亏总和</span>
                          <span className={`text-lg font-bold ${overviewTotalPnlRef.current === null ? 'text-gray-400' : overviewTotalPnlRef.current >= 0 ? 'text-red-600' : 'text-green-600'}`}>{fmt(overviewTotalPnlRef.current)}</span>
                        </div>
                        <div className="text-xs text-gray-400 mt-1">{perTag.filter(t => t.hasData).map(t => fmt(t.tagPnl)).join(' + ')} = {fmt(overviewTotalPnlRef.current)}</div>
                      </div>
                    </>
                  );
                }

                if (showAllModeHelp === 'margin') {
                  return (
                    <>
                      <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">押金合计仅统计管理员实际登记的存入与转出净额。股票标签的“参考所需押金”按当前个人持仓市值 × 20% 另行提示，不计入已交押金。</div>
                      {perTag.map((t) => (
                        <div key={t.tagName} className="bg-gray-50 rounded-lg px-3 py-2">
                          <div className="flex items-start justify-between gap-3">
                            <span className="font-semibold text-gray-900 text-xs pt-0.5">标签「{t.tagName}」</span>
                            <div className="text-right font-mono text-sm font-bold text-gray-800">
                              {t.marginEntries.length === 0 ? (
                                <div>{formatSignedMarginCny(0)}</div>
                              ) : t.marginEntries.map((entry, index) => (
                                <div key={`${entry.coin}-${index}`}>
                                  {entry.coin === 'CNY' ? formatSignedMarginCny(entry.amount) : `${formatSignedMarginNumber(entry.amount, 8)} ${entry.coin}`}
                                </div>
                              ))}
                            </div>
                          </div>
                          {t.marginEntries.some((entry) => entry.coin !== 'CNY') && (
                            <div className="text-xs text-gray-400 mt-0.5">净额 ≈ {formatSignedMarginCny(t.marginCny)}（按实时价格折算）</div>
                          )}
                          {t.marginEntries.some((entry) => entry.cnyValue === null) && (
                            <div className="text-xs mt-0.5" style={{ color: '#B26A00' }}>部分币种暂无可靠报价，未计入合计</div>
                          )}
                          <div className="text-xs text-gray-400 mt-0.5">
                            {t.isStockPortfolio
                              ? `参考所需押金：当前个人持仓价值 ${fmtAbs(t.latestBalance)} × 20% = ${fmtAbs(t.referenceDeposit || 0)}`
                              : `有效本金：${fmtAbs(t.effectiveInitial)}`}
                          </div>
                        </div>
                      ))}
                      <div className="pt-3" style={{ borderTop: '2px solid #F0F0F0' }}>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-gray-900">押金净额</span>
                          <span className="text-lg font-bold text-gray-900">{formatSignedMarginCny(allTagsStats.totalMargin)}</span>
                        </div>
                        {allTagsStats.hasCrypto && <div className="text-xs text-gray-400 mt-1">数字币按实时价格折算为人民币后计入实际押金净额</div>}
                      </div>
                    </>
                  );
                }
                return null;
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── 悬浮加号按鈕（仅管理员/创建者可见，且「2026 AA」账本除外；观察非管理员视角时隐藏） ── */}
      {canEdit && !hideFloatingAddButton && (() => {
        const viewTargetMemberFAB = viewAsUserId ? (membersData || []).find((m: any) => m.userId === viewAsUserId) : null;
        const viewTargetCanEditFAB = viewTargetMemberFAB ? (viewTargetMemberFAB.role === 'owner' || viewTargetMemberFAB.role === 'admin') : true;
        const effectiveCanEditFAB = !viewAsUserId || viewTargetCanEditFAB;
        return effectiveCanEditFAB;
      })() && (
        <button
          onClick={() => {
            let url = `/ledger/${ledgerId}/add`;
            if (selectedTagId) url += `?categoryId=${selectedTagId}`;
            setLocation(url);
          }}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 h-14 w-14 rounded-full shadow-lg hover:shadow-xl transition-all inline-flex items-center justify-center"
          style={{ backgroundColor: "#D32F2F", color: "#FFFFFF" }}
        >
          <Plus className="w-6 h-6 text-white" />
        </button>
      )}

      {/* 分红备注弹窗（客户端查看，按标签） */}
      {dividendNoteTag && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={() => setDividendNoteTag(null)}
        >
          <div
            className="w-full rounded-2xl overflow-hidden"
            style={{ backgroundColor: '#FFFFFF', maxWidth: 400, maxHeight: '70vh' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: '#F0F0F0' }}>
              <span className="text-base font-semibold" style={{ color: '#1A1A1A' }}>分红记录 · {dividendNoteTag}</span>
              <button onClick={() => setDividendNoteTag(null)} className="text-sm" style={{ color: '#9E9E9E' }}>关闭</button>
            </div>
            <div className="px-4 py-4 overflow-y-auto" style={{ maxHeight: '55vh' }}>
              {currentDividendRecords.length === 0 ? (
                <div className="text-center py-6" style={{ color: '#BDBDBD' }}>暂无分红记录</div>
              ) : (
                <>
                  {(() => {
                    const paidDividend = Number(dividendByTag[dividendNoteTag] ?? 0);
                    const dividendTagDetail = (allTagsStats.perTagDetail ?? []).find((tag) => tag.tagName === dividendNoteTag);
                    if (dividendTagDetail?.ordinaryDownside && dividendTagDetail.tagPnl === null) return null;
                    const currentReturn = Number(dividendTagDetail?.tagPnl ?? 0);
                    const recoveryAmount = paidDividend - currentReturn;
                    if (paidDividend <= 0 || recoveryAmount <= 0) return null;
                    return (
                      <div className="mb-3 px-3 py-2.5 rounded-xl" style={{ backgroundColor: '#EEF6FF', border: '1px solid #BBD7F5' }}>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold" style={{ color: '#1565C0' }}>分红风险提示</span>
                          <span className="text-base font-bold tabular-nums" style={{ color: '#1565C0' }}>待补回 ¥{recoveryAmount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        <div className="mt-1 text-[11px] leading-5" style={{ color: '#4676A5' }}>
                          当前累计回报 ¥{currentReturn.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}，累计已分红 ¥{paidDividend.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}。该提示仅反映分红与回报的差额，不影响押金、保证金或钱包余额。
                        </div>
                      </div>
                    );
                  })()}
                  <div className="space-y-2">
                    {currentDividendRecords.map((r: any) => {
                      const assetCode = normalizeMarginCoin(r.asset_code || 'CNY');
                      const cnyAmount = Number(r.amount || 0);
                      const rawAssetAmount = Number(r.asset_amount);
                      const assetAmount = Number.isFinite(rawAssetAmount) && rawAssetAmount !== 0 ? rawAssetAmount : cnyAmount;
                      const isRecovery = r.reversal_mode === 'recovery';
                      const isReversal = r.reversal_mode === 'reverse' || cnyAmount < 0;
                      const isWalletEntry = Number(r.wallet_entry_id || 0) > 0;
                      const formattedAssetAmount = assetCode === 'CNY'
                        ? `¥${Math.abs(assetAmount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : `${Math.abs(assetAmount).toLocaleString('zh-CN', { maximumFractionDigits: 8 })} ${assetCode}`;
                      const destination = assetCode === 'CNY'
                        ? '智能钱包 · 人民币账户'
                        : `智能钱包 · 数字币账户（${assetCode}）`;
                      return (
                        <div key={r.id} className="rounded-xl px-3 py-3" style={{ backgroundColor: '#FAFAFA', border: '1px solid #F0F0F0' }}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs" style={{ color: '#9E9E9E' }}>
                                {(() => { const d = new Date(r.created_at); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; })()}
                              </div>
                              <div className="mt-1 text-sm font-semibold" style={{ color: '#424242' }}>{isRecovery ? '分红回填扣回' : isReversal ? '分红冲正' : '股票分红'}</div>
                              {r.note ? <div className="mt-1 text-xs leading-5" style={{ color: '#757575', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{r.note}</div> : null}
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-base font-bold tabular-nums" style={{ color: isRecovery ? '#C62828' : isReversal ? '#1565C0' : '#D32F2F' }}>
                                {isReversal ? '−' : '+'}{formattedAssetAmount}
                              </div>
                              {assetCode !== 'CNY' && <div className="mt-0.5 text-[11px]" style={{ color: '#9E9E9E' }}>≈ ¥{Math.abs(cnyAmount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>}
                            </div>
                          </div>
                          {isWalletEntry ? (
                            <div className="mt-1 text-xs leading-5" style={{ color: '#607D8B' }}>
                              {isRecovery ? '回填去向：已从' : isReversal ? '冲正去向：已从' : '分红去向：已入账至'} {destination}
                            </div>
                          ) : (
                            <div className="mt-2 text-[11px] leading-5" style={{ color: '#9E9E9E' }}>历史人工登记记录，未关联智能钱包入账。</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {/* 分红备注 */}
                  {(dividendNotesData?.notes ?? []).length > 0 && (
                    <div className="mt-3 px-3 py-2 rounded-xl" style={{ backgroundColor: '#FFF8E1' }}>
                      <div className="text-xs font-medium mb-1" style={{ color: '#F57F17' }}>备注</div>
                      {(dividendNotesData?.notes ?? []).map((note: any) => (
                        <div key={note.id} className="text-xs" style={{ color: '#5D4037', whiteSpace: 'pre-wrap' }}>{note.content}</div>
                      ))}
                    </div>
                  )}
                  {/* 累计汇总 */}
                  <div className="mt-3 px-3 py-2 rounded-xl flex items-center justify-between" style={{ backgroundColor: '#FFF3E0', borderTop: '1px solid #FFE0B2' }}>
                    <span className="text-sm font-medium" style={{ color: '#E65100' }}>累计分红</span>
                    <span className="text-base font-bold" style={{ color: '#D32F2F' }}>
                      {currentDividendRecords.reduce((s: number, r: any) => s + Number(r.amount), 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 押金明细弹窗：每笔金额、人民币折算、记录时间及该笔备注 */}
      {marginNoteTag && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-3"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={() => setMarginNoteTag(null)}
        >
          <div
            className="w-full rounded-2xl overflow-hidden flex flex-col"
            style={{ backgroundColor: '#FFFFFF', maxWidth: 420, maxHeight: '85vh' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-3 py-3 border-b" style={{ borderColor: '#F0F0F0' }}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5" style={{ color: '#1A1A1A' }}>
                  <span className="text-sm font-semibold">押金明细</span>
                  {currentMarginDetailSummary && <span className="text-[10px] font-normal leading-4" style={{ color: '#888888' }}>
                    {currentMarginDetailSummary.activePauseDate
                      ? <><PauseCircle aria-hidden="true" size={11} strokeWidth={1.8} style={{ display: 'inline-block', verticalAlign: '-2px', marginRight: 3, color: '#3B82F6' }} />{`暂停中 · 当前所需 ¥0.00 · ${currentMarginDetailSummary.activePauseDate.replace(/-/g, '/')} 暂停`}</>
                      : currentMarginDetailSummary.hasUnpricedEntry
                        ? '当前所需待核实'
                        : `当前所需 ${formatSignedMarginCny(currentMarginDetailSummary.referenceDeposit)}`}
                  </span>}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-1 text-sm font-medium leading-5" style={{ color: '#424242' }}>
                  <span className="break-words">{viewAsMember?.nickname || viewAsMember?.name || viewAsMember?.username || (viewAsUserId ? '当前代看成员' : user?.name || user?.username || '当前成员')}</span>
                  <span className="font-normal" style={{ color: '#9E9E9E' }}>→</span>
                  <span className="break-words">{marginNoteTag}</span>
                </div>
              </div>
              <button onClick={() => setMarginNoteTag(null)} className="shrink-0 text-sm" style={{ color: '#9E9E9E' }}>关闭</button>
            </div>
            <div className="min-h-0 flex-1 px-3 py-3 overflow-y-auto space-y-2.5">
              {currentMarginDetailEntries.length === 0 ? (
                <div className="text-center py-6" style={{ color: '#BDBDBD' }}>暂无押金记录</div>
              ) : (
                <div className="rounded-xl px-3 py-1" style={{ backgroundColor: '#FFFFFF', border: '1px solid #EEEEEE' }}>
                  <div className="py-2 text-sm font-semibold" style={{ color: '#424242' }}>资金明细</div>
                  {currentMarginDetailEntries.map((entry, index) => {
                    const targetName = viewAsMember?.nickname || viewAsMember?.name || viewAsMember?.username || (viewAsUserId ? '当前代看成员' : user?.nickname || user?.name || user?.username || '当前成员');
                    const formatRecordedAt = (value?: string) => {
                      if (!value) return '未记录时间';
                      const date = new Date(value);
                      return Number.isNaN(date.getTime()) ? '未记录时间' : date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
                    };
                    const isOutflow = entry.amount < 0;
                    const isReversal = entry.entryKind === 'reversal';
                    const hasWalletEvidence = entry.source === 'wallet_hold';
                    const isWalletFreeze = !isOutflow && entry.source === 'wallet_hold' && !isReversal && entry.entryKind !== 'release';
                    const isWalletRelease = isOutflow && entry.entryKind === 'release' && hasWalletEvidence;
                    const isWalletReversal = isReversal && hasWalletEvidence;
                    const isReversedRelease = entry.entryKind === 'release' && entry.reversalStatus === 'reversed';
                    const walletDestination = `${targetName}的全局钱包 · ${entry.coin}可用余额`;
                    const flowLabel = isReversal || isReversedRelease ? '冲正' : isWalletRelease ? '解冻' : isWalletFreeze ? '冻结' : isOutflow ? '转出' : '登记';
                    const fundPath = isWalletReversal
                      ? `${isOutflow ? `本标签押金 → ${walletDestination}` : `${targetName}的全局钱包 → 本标签押金`}（冲正方向）`
                      : isWalletRelease
                        ? `${isReversedRelease ? '原方向：' : ''}本标签押金 → ${walletDestination}${isReversedRelease ? '（已冲正）' : ''}`
                        : isWalletFreeze
                          ? '全局钱包 → 本标签押金（冻结）'
                          : isReversal
                            ? `本标签押金${isOutflow ? '减少' : '增加'} · 未记录关联钱包`
                            : isOutflow
                              ? `${entry.entryKind === 'release' ? '解冻转出' : '手动转出'} · 未记录资金去向`
                              : '手动登记至本标签押金 · 未关联钱包流水';
                    const amountLabel = entry.coin === 'CNY'
                      ? formatSignedMarginCny(entry.amount)
                      : `${formatSignedMarginNumber(entry.amount, 8)} ${entry.coin}`;
                    const remarkText = [fundPath, ...(entry.notes ?? []).map(note => note.content), ...(isReversedRelease || isReversal ? [isReversedRelease ? '该次解冻已冲正，不代表当前钱包仍有该笔入账。' : '冲正流水，不是新的解冻入账。'] : [])].join(' · ');
                    return (
                      <div key={entry.id || `${entry.coin}-${index}`} className="py-3 first:pt-2 last:pb-2" style={{ borderBottom: index < currentMarginDetailEntries.length - 1 ? '1px solid #EEEEEE' : undefined }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', alignItems: 'center', gap: 8 }}>
                          <div className="min-w-0 whitespace-nowrap text-xs font-semibold tabular-nums" style={{ color: '#424242' }}>{formatRecordedAt(entry.createdAt)}</div>
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium leading-4" style={{ color: isOutflow ? '#388E3C' : '#D32F2F', backgroundColor: isOutflow ? '#F0F8F1' : '#FFF1F2' }}>{flowLabel}</span>
                          <div className="min-w-0 text-right tabular-nums">
                            <div className="text-sm font-bold break-words" style={{ color: isOutflow ? '#388E3C' : '#D32F2F' }}>{amountLabel}</div>
                            {(entry.coin !== 'CNY' || entry.cnyValue === null) && <div className="text-[11px] mt-0.5" style={{ color: entry.cnyValue === null ? '#B26A00' : '#757575' }}>{entry.cnyValue === null ? '暂无可靠报价' : `≈ ${formatSignedMarginCny(entry.cnyValue)}`}</div>}
                          </div>
                        </div>
                        <details className="mt-1.5 text-[11px] leading-4" style={{ color: '#616161' }}>
                          <summary className="list-none cursor-pointer truncate" title={remarkText}>
                            <span className="font-medium" style={{ color: '#9E9E9E' }}>备注：</span>{remarkText}
                          </summary>
                          <div className="mt-1 whitespace-pre-wrap break-words">{remarkText}</div>
                        </details>
                      </div>
                    );
                  })}
                  {!currentMarginDetailSummary && <div className="flex items-center justify-between px-1 pt-1 text-sm" style={{ color: '#424242' }}>
                    <span>押金人民币净额</span>
                    <span className="font-bold">{formatSignedMarginCny(currentMarginDetailEntries.reduce((sum, entry) => sum + (entry.cnyValue ?? 0), 0))}</span>
                  </div>}
                  {currentMarginDetailEntries.some((entry) => entry.cnyValue === null) && (
                    <div className="text-xs px-1" style={{ color: '#B26A00' }}>无可靠报价的外币明细未计入人民币总额</div>
                  )}
                </div>
              )}
              {currentMarginDetailSummary && (() => {
                const summary = currentMarginDetailSummary;
                const formatCny = (value: number) => formatSignedMarginCny(value);
                const formatAbsoluteCny = (value: number) => `¥${Math.abs(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                const shortfallText = summary.shortfall > 0
                  ? formatAbsoluteCny(summary.shortfall)
                  : summary.shortfall < 0
                    ? `已超出 ${formatAbsoluteCny(summary.shortfall)}`
                    : '¥0.00（已达标）';
                return (
                  <div className="rounded-xl px-3 py-2.5 space-y-2" style={{ backgroundColor: '#FAFAFA', border: '1px solid #EAEAEA' }}>
                    <div className="border-b pb-1.5 text-[11px] font-semibold" style={{ color: '#757575', borderColor: '#EAEAEA' }}>{summary.activePauseDate ? '暂停前保留记录' : '押金汇总'}</div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold" style={{ color: '#616161' }}>{summary.isStockPortfolio ? '参考所需押金' : '参考押金'}</span>
                      <span className="text-sm font-bold font-mono" style={{ color: '#333333' }}>{formatCny(summary.referenceDeposit)}</span>
                    </div>
                    {summary.isStockPortfolio ? summary.latestMarketValue === null ? (
                      <div className="text-[11px]" style={{ color: '#888888' }}>当前个人持仓尚无完整价格，暂无法计算参考押金</div>
                    ) : (
                      <>
                        <div className="text-[11px]" style={{ color: '#888888' }}>当前个人持仓价值 {formatCny(summary.latestMarketValue)} × 20%</div>
                        <div className="text-[11px]" style={{ color: '#888888' }}>个人持仓成本 {formatCny(summary.currentPrincipal)}；已按所有当前获配股票逐笔市值相加</div>
                      </>
                    ) : <div className="text-[11px]" style={{ color: '#888888' }}>当前本金 {formatCny(summary.currentPrincipal)} × 占比 {summary.ratioPercent.toFixed(2)}% × 20%</div>}
                    <div className="flex items-center justify-between" style={{ borderTop: '1px solid #EAEAEA', paddingTop: 7 }}>
                      <span className="text-xs font-semibold" style={{ color: '#424242' }}>当前实际押金净额</span>
                      <span className="text-sm font-bold font-mono" style={{ color: '#333333' }}>{formatCny(summary.actualDeposit)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold" style={{ color: '#616161' }}>押金缺口</span>
                      <span className="text-sm font-bold font-mono" style={{ color: '#333333' }}>{shortfallText}</span>
                    </div>
                    {summary.hasUnpricedEntry && <div className="text-[11px]" style={{ color: '#888888' }}>{summary.isStockPortfolio ? '部分价格或实际押金币种暂无可靠报价，人民币净额未纳入该部分' : '无可靠报价的外币明细未计入当前实际押金'}</div>}
                  </div>
                );
              })()}
            </div>
            {canManageMargins && (
              <div className="shrink-0 border-t bg-white px-3 py-3" style={{ borderColor: '#EEEEEE' }}>
                <Ledger37MarginWalletActions
                  key={`${marginActorPermission.data?.operator?.id}|${marginTargetUserId}|${marginNoteTag}`}
                  footerLayout
                  targetUserId={marginTargetUserId}
                  targetName={viewAsMember?.name || viewAsMember?.nickname || viewAsMember?.username || user?.name || user?.username}
                  tagName={marginNoteTag}
                  paused={Boolean(currentMarginDetailSummary?.activePauseDate)}
                  requiredCny={currentMarginDetailSummary?.hasUnpricedEntry ? null : currentMarginDetailSummary?.referenceDeposit}
                  actualCny={currentMarginDetailSummary?.actualDeposit}
                  prices={aaCryptoPrices}
                  onChanged={async () => {
                    await Promise.all([
                      trpcUtils.ledger.getMyInitialBalances.invalidate({ ledgerId, viewAsUserId: viewAsUserId ?? undefined }),
                      trpcUtils.getAdminNotes.invalidate(),
                    ]);
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
// deploy trigger Tue May 26 10:56:28 UTC 2026

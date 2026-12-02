import { lazy, Suspense, useState, type ReactNode } from "react";
import { ArrowLeft, BadgeCheck, ChevronDown, ChevronUp, History, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getQueryKey } from "@trpc/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { useLedgerIdentityQuery, ledgerIdentityQueryKey, stockPortfolioRefreshInterval, isLedgerAccessError } from "@/hooks/useLedgerIdentityQuery";
import { mapStockTagDailySnapshots } from "@/lib/stock-tag-daily-snapshots";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StockTagTradeDialog } from "@/components/StockTagTradeDialog";
import { StockTagBuyEditDialog, type EditableStockBuyOrder } from "@/components/StockTagBuyEditDialog";
import { StockTagBuyCancelDialog } from "@/components/StockTagBuyCancelDialog";
import { summarizeStockCustomerPnl } from "@shared/stock-customer-pnl";
import { buildStockMemberRealizedLots, hasStockCustomerActivity, stockRealizedValueCny } from "@shared/stock-realized-portfolio";
import StockCustomerProfitSummary from "@/components/StockCustomerProfitSummary";
import StockNameProfitSummary from "@/components/StockNameProfitSummary";
import StockParticipantProfitChart from "@/components/StockParticipantProfitChart";
import StockQuoteUpdateIndicator from "@/components/StockQuoteUpdateIndicator";
import StockObservationPortfolio from "@/components/StockObservationPortfolio";
import StockObservationAccountSummary from "@/components/StockObservationAccountSummary";
import { beijingTradeInputTime, parseTradeInputTime } from "@/components/StockTagTradeDialog";
import { portfolioCurrency as instrumentCurrency, portfolioMarket, portfolioDisplaySymbol, portfolioQuantityUnit, portfolioQuotePrefix, portfolioCashMultiplier, isValidCryptoPortfolioQuantity, type PortfolioCurrency, type PortfolioMarket } from "@shared/portfolio-instruments";
import { useSearch } from "wouter";
import { isR1StockPresentationScope, type R1StockView } from "@shared/r1-stock-presentation";
import type { Ledger37PresentationContext } from "@shared/ledger37-ai-presentation";
import Ledger37AiHome, { Ledger37AiStockParticipationView, Ledger37PresentationPending, useLedger37PresentationContext } from "@/components/Ledger37AiHome";
import { stockTagCountedHistoricalPnl, stockTagCountedLotValues, stockTagCountedMemberFloatingPnl, stockTagCountedValue, stockTagServerAggregate } from "@/components/StockTagCountedSummary";
import type { StockTagDownsidePreview } from "@/components/StockTagDownsideRulePanel";
export type { StockTagDownsidePreview } from "@/components/StockTagDownsideRulePanel";

const StockAllocationPanel = lazy(() => import("./LedgerAAInitialBalance").then((module) => ({ default: module.LedgerAAInitialBalanceContent })));

type AccountFilter = "all" | "observation" | "actual";
type EventType = "buy" | "add" | "reduce" | "sell" | "note";
type Props = {
  ledgerId: number;
  categoryId: number;
  categoryName: string;
  onBack: () => void;
  /** Member/observed view: only show this member's allocated lots and P&L baseline. */
  participantView?: boolean;
  /** 当前展示目标，不是实际操作者；R1 权限由独立 context 校验。 */
  effectiveUserId?: number;
  /** 仅37全局门控确认后传入，隔离旧组合查询的目标身份缓存。 */
  identityScoped?: boolean;
  /** 仅正在挂载且已核验的账本父门控传入；独立入口仍重新核验。 */
  verifiedPresentationContext?: Ledger37PresentationContext;
  /** 显式本地热预览接入；不会让DEV调用正式规则或订单mutation。 */
  downsidePreview?: StockTagDownsidePreview;
};

const eventLabels: Record<EventType, string> = {
  buy: "买入",
  add: "加仓",
  reduce: "减仓",
  sell: "卖出",
  note: "备注",
};

const eventTone: Record<EventType, string> = {
  buy: "bg-[#E3F2FD] text-[#1565C0]",
  add: "bg-[#E8F5E9] text-[#2E7D32]",
  reduce: "bg-[#FFF3E0] text-[#E65100]",
  sell: "bg-[#FFEBEE] text-[#C62828]",
  note: "bg-gray-100 text-gray-600",
};

type StockCurrency = PortfolioCurrency;

const normalizeCurrency = (value: unknown): StockCurrency => String(value || '').toUpperCase() === 'USDT' ? 'USDT' : String(value || '').toUpperCase() === 'USD' ? 'USD' : 'CNY';

function memberHoldingOrbVisual(pnl: number | null, cost: number | null) {
  // 只映射个人原币盈亏幅度；固定50%达到最深色，不以本页排名或金额大小重排颜色。
  const valid = pnl !== null && cost !== null && Number.isFinite(pnl) && Number.isFinite(cost) && cost > 0;
  const ratio = valid ? pnl / cost : null;
  const percent = ratio !== null && Number.isFinite(ratio) ? ratio : null;
  const state = percent === null ? 'unknown' : pnl === 0 ? 'flat' : Number(pnl) > 0 ? 'profit' : 'loss';
  const intensity = percent === null ? 0 : Math.min(1, Math.abs(percent) / 0.5);
  const palette = state === 'profit' ? [[255, 225, 225], [153, 20, 20]] : state === 'loss' ? [[220, 249, 229], [14, 95, 48]] : [[228, 232, 237], [228, 232, 237]];
  const rgb = palette[0].map((start, index) => Math.round(start + (palette[1][index] - start) * intensity));
  const linear = rgb.map(channel => { const s = channel / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const edge = rgb.map(channel => Math.round(channel * 0.78));
  return { state, percent, intensity, style: {
    background: `radial-gradient(circle at 30% 22%, #FFFFFF 0%, #FFFFFF 8%, rgb(${rgb.join(' ')}) 36%, rgb(${rgb.join(' ')}) 65%, rgb(${edge.join(' ')}) 100%)`,
    color: luminance > 0.179 ? '#000000' : '#FFFFFF',
    boxShadow: 'inset 1px 1px 2px rgba(255,255,255,.95), inset -2px -2px 3px rgba(0,0,0,.24), 0 2px 3px rgba(77,12,12,.24)',
  } };
}

const money = (value: number | null | undefined, digits = 2, currency: StockCurrency = 'CNY') => {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${portfolioQuotePrefix(currency)}${value.toLocaleString("zh-CN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

const signedMoney = (value: number | null | undefined, currency: StockCurrency = 'CNY') => {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${money(Math.abs(value), 2, currency)}`;
};

const formatQuantity = (value: number) => value.toLocaleString("zh-CN", { maximumFractionDigits: 8 });

const formatDateTime = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date).replaceAll("/", "-");
};

const daysSinceBeijingDate = (value?: string | null) => {
  if (!value) return null;
  const start = new Date(value);
  if (Number.isNaN(start.getTime())) return null;
  const dayStamp = (date: Date) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value || 0);
    return Date.UTC(part("year"), part("month") - 1, part("day"));
  };
  return Math.max(0, Math.round((dayStamp(new Date()) - dayStamp(start)) / 86_400_000));
};

function memberClosedHoldingDays(startDate?: string | null, soldAt?: string | null): number | null {
  const dayStamp = (value?: string | null): number | null => {
    if (typeof value !== 'string' || !value.trim()) return null;
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (dateOnly) {
      const year = Number(dateOnly[1]), month = Number(dateOnly[2]), day = Number(dateOnly[3]);
      const stamp = Date.UTC(year, month - 1, day);
      const parsed = new Date(stamp);
      return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? stamp : null;
    }
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const part = (type: string) => Number(parts.find(item => item.type === type)?.value);
    const stamp = Date.UTC(part('year'), part('month') - 1, part('day'));
    return Number.isFinite(stamp) ? stamp : null;
  };
  const start = dayStamp(startDate), end = dayStamp(soldAt);
  return start === null || end === null || end < start ? null : Math.round((end - start) / 86_400_000) + 1;
}

const formatMonthDay = (value?: string | null) => {
  if (!value) return "—";
  const match = String(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  return `${Number(match[2])}月${Number(match[3])}日`;
};

const formatQuoteUpdate = (value?: string | null) => {
  if (!value) return "更新待获取";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "更新待获取";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  const month = part("month");
  const day = part("day");
  const hour = part("hour");
  const minute = part("minute");
  if (!month || !day || !hour || !minute) return "更新待获取";
  return `更新于${Number(month)}月${Number(day)}日 ${hour}:${minute}`;
};

const formatCompactQuoteUpdate = (value?: string | null) => {
  if (!value || Number.isNaN(new Date(value).getTime())) return '待更新';
  return formatDateTime(value).replace(/^\d{4}-/, '');
};

function localInputTime(now = new Date()) {
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

// 旧证券helper的 >1e-8 门槛会漏掉一聪现货平仓；仅适配显式数字币记录。
const buildCryptoAwareMemberRealizedLots = (participations: any[], today: string) => [
  ...buildStockMemberRealizedLots(participations.filter(row => portfolioMarket(row.symbol) !== 'CRYPTO'), today),
  ...participations.filter(row => portfolioMarket(row.symbol) === 'CRYPTO' && row.startDate <= today && Number.isFinite(row.closedQuantity) && row.closedQuantity >= 1e-8).map(row => {
    const soldQuantity = Number(row.closedQuantity);
    const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
    const unitCost = finite(row.entryPrice);
    const sellValue = finite(row.closedValue);
    return { lotId: row.lotId, participationId: row.id, symbol: row.symbol, stockName: row.stockName, currency: 'USDT' as const,
      openedAt: row.openedAt, startDate: row.startDate, soldAt: row.closedAt ?? null, initialQuantity: finite(row.allocatedQuantity), soldQuantity,
      unitCost, buyValue: unitCost === null ? null : finite(soldQuantity * unitCost), sellValue, realizedPnl: finite(row.realizedPnl), sellPrice: sellValue === null ? null : finite(sellValue / soldQuantity),
      buyValueCny: finite(row.closedBuyValueCny), sellValueCny: finite(row.closedSellValueCny), realizedPnlCny: finite(row.realizedPnlCny), fxLocked: row.closedFxLocked === true };
  }),
];

// 旧观察组件仅认识CNY/USD；只在明确CRYPTO持仓出现时适配，股票界面保持原样。
function useCryptoObservation(categoryId: number) {
  let viewAsUserId: number | undefined;
  try {
    const raw = new URLSearchParams(window.location.search).get('viewAs') || sessionStorage.getItem('view-as-user-id');
    const target = raw && /^\d+$/.test(raw) ? Number(raw) : 0;
    if (Number.isSafeInteger(target) && target > 0) viewAsUserId = target;
  } catch { /* 服务端仍校验本人/授权观察视角 */ }
  return trpc.ledger.getMyStockTagObservationPortfolio.useQuery(
    { ledgerId: 37, categoryId, viewAsUserId },
    { staleTime: 10_000, refetchInterval: (query) => ((query.state.data as any)?.holdings || []).some((row: any) => portfolioMarket(row.symbol) === 'CRYPTO') ? 10_000 : 60_000, refetchIntervalInBackground: false, refetchOnWindowFocus: true },
  );
}

function CryptoAwareObservationPortfolio({ categoryId, usdCnyRate, usdtCnyRate, publicPositions }: { categoryId: number; usdCnyRate: number; usdtCnyRate: number | null; publicPositions: any[] }) {
  const query = useCryptoObservation(categoryId);
  const holdings = ((query.data as any)?.holdings || []) as any[];
  if (!holdings.some(row => portfolioMarket(row.symbol) === 'CRYPTO')) return <StockObservationPortfolio categoryId={categoryId} usdCnyRate={usdCnyRate} publicPositions={publicPositions} />;
  const cny = (value: number | null | undefined, symbol: string) => {
    const rate = portfolioCashMultiplier(instrumentCurrency(symbol), usdCnyRate, usdtCnyRate);
    return value == null || !Number.isFinite(value) || rate === null ? null : value * rate;
  };
  return <section aria-label="观察账户" className="space-y-2">{holdings.map(row => {
    const currency = instrumentCurrency(row.symbol);
    const price = row.marketPrice == null ? null : Number(row.marketPrice);
    const currentValue = row.currentQuantity === 0 ? 0 : price === null ? null : Number(row.currentQuantity) * price;
    return <div key={`${row.symbol}:${row.lotId}`} className="rounded-md border border-purple-100 bg-[#FAF6FF] p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-1"><b>{row.stockName} · {portfolioDisplaySymbol(row.symbol)}</b><span className="text-[10px] text-purple-600">观察 · 不结算</span></div>
      <div className="mt-1 text-[10px] text-gray-500">{row.status === 'pending' ? '待开始' : row.status === 'paused' ? '已暂停 · 冻结估值' : row.status === 'closed' ? '已结束 · 冻结估值' : '观察中'} · {formatDateTime(row.marketQuoteUpdatedAt)}</div>
      <div className="mt-2 grid grid-cols-2 gap-2">{[
        { label: '观察买入价', value: row.entryPrice }, { label: '观察当前价', value: price },
        { label: '当前价值', value: currentValue }, { label: '观察浮动盈亏', value: row.floatingPnl, signed: true },
      ].map(item => <div key={item.label}><span className="text-[10px] text-gray-500">{item.label}</span><div>{item.signed ? signedMoney(cny(item.value, row.symbol)) : money(cny(item.value, row.symbol))}</div><div className="text-[10px] text-gray-400">{item.signed ? signedMoney(item.value, currency) : money(item.value, 2, currency)}</div></div>)}</div>
      <div className="mt-2">当前 {formatQuantity(Number(row.currentQuantity || 0))} {portfolioQuantityUnit(row.symbol)} · 已结束 {formatQuantity(Number(row.closedQuantity || 0))} {portfolioQuantityUnit(row.symbol)}</div>
      <div className="mt-1 text-[10px] text-gray-500">已结束观察盈亏 {signedMoney(cny(row.closedPnl, row.symbol))} / {signedMoney(row.closedPnl, currency)}</div>
      {currency === 'USDT' && usdtCnyRate === null && <div className="mt-1 text-[10px] text-amber-700">USDT汇率暂不可用，参考人民币/保证金显示—</div>}
    </div>;
  })}<p className="text-[10px] text-gray-500">观察盈亏 =（观察买入价 − 冻结或最新观察价）× 数量；观察不产生真实资金结算。</p></section>;
}

function CryptoAwareObservationAccountSummary(props: { categoryId: number; usdCnyRate: number; usdtCnyRate: number | null; combined?: boolean; actual?: any }) {
  const query = useCryptoObservation(props.categoryId);
  const holdings = ((query.data as any)?.holdings || []) as any[];
  if (!holdings.some(row => portfolioMarket(row.symbol) === 'CRYPTO')) return <StockObservationAccountSummary categoryId={props.categoryId} usdCnyRate={props.usdCnyRate} combined={props.combined} actual={props.actual} />;
  const effective = holdings.filter(row => row.status !== 'pending');
  const sum = (field: string, quantityField?: string) => {
    const values = effective.map(row => {
      const rate = portfolioCashMultiplier(instrumentCurrency(row.symbol), props.usdCnyRate, props.usdtCnyRate);
      const quantity = quantityField ? Number(row[quantityField]) : 1;
      const value = quantity === 0 ? 0 : row[field] == null ? null : Number(row[field]) * quantity;
      return value === null || !Number.isFinite(value) || rate === null ? null : value * rate;
    });
    return values.some(value => value === null) ? null : values.reduce<number>((total, value) => total + Number(value), 0);
  };
  const merged = (value: number | null, field: string) => {
    if (!props.combined) return value;
    const actual = props.actual === undefined ? 0 : props.actual[field];
    return value === null || actual == null || !Number.isFinite(actual) ? null : value + actual;
  };
  const totalPnl = merged(sum('totalPnl'), 'totalPnl');
  return <div aria-label="数字币观察汇总" className="mt-2 rounded-lg bg-white/95 p-3 text-xs text-[#644484]">
    <div className="font-semibold">{props.combined ? '实际与观察展示合计' : '观察账户汇总（不结算）'}</div>
    <div className="mt-2 grid grid-cols-2 gap-2">{[
      { label: '当前初始市值', value: merged(sum('entryPrice', 'currentQuantity'), 'currentCost') },
      { label: '当前价值', value: merged(sum('marketPrice', 'currentQuantity'), 'currentValue') },
      { label: '已结束初始市值', value: merged(sum('entryPrice', 'closedQuantity'), 'closedCost') },
      { label: '已结束价值', value: merged(sum('frozenSalePrice', 'closedQuantity'), 'closedValue') },
    ].map(item => <div key={item.label}><span className="text-[10px] text-gray-500">{item.label}</span><div>{money(item.value)}</div></div>)}</div>
    <div className="mt-2 font-semibold">总盈亏 {signedMoney(totalPnl)}</div>
    {props.usdtCnyRate === null && <p className="mt-1 text-[10px] text-amber-700">USDT汇率暂不可用，人民币合计保留未知态。</p>}
  </div>;
}

export default function StockTagPortfolio(props: Props) {
  if (props.ledgerId !== 37) return <LegacyStockTagPortfolio {...props} />;
  return <R1StockPresentation {...props} />;
}

function R1StockPresentation(props: Props) {
  const context = props.verifiedPresentationContext;
  if (context && props.effectiveUserId !== undefined && context.viewerUserId === props.effectiveUserId) {
    return <VerifiedStockPresentation props={props} context={context} />;
  }
  return <StandaloneStockPresentation props={props} />;
}

function StandaloneStockPresentation({ props }: { props: Props }) {
  const { user } = useAuth();
  const search = useSearch();
  const presentation = useLedger37PresentationContext({ ledgerId: props.ledgerId, search, effectiveUserId: props.effectiveUserId, authUserId: user?.id });
  const { context, viewerUserId } = presentation;
  if (!context || viewerUserId === undefined) return <Ledger37PresentationPending presentation={presentation} onBack={props.onBack} />;
  return <VerifiedStockPresentation props={props} context={context} />;
}

function VerifiedStockPresentation({ props, context }: { props: Props; context: Ledger37PresentationContext }) {
  const viewerUserId = context.viewerUserId;
  const knownSelfAIgate = context.aiEnabled && !context.canManage;
  const modeKey = `${props.ledgerId}:${props.categoryId}:${viewerUserId}:${context.canManage}:${context.aiEnabled}`;
  // 所有37股票标签的普通AI身份只挂安全hook树；不能先查询行情再隐藏。
  if (knownSelfAIgate) return <Ledger37AiStockParticipationView key={modeKey} ledgerId={37} categoryId={props.categoryId} viewerUserId={viewerUserId} onBack={props.onBack} />;
  if (isR1StockPresentationScope(props.ledgerId, props.categoryId)) return <R1StockPresentationTabs key={modeKey} props={props} context={context} />;
  // 非R1也只接受服务端真实owner的canManage；委派admin不能借父级props进入全账户或分配查询。
  return <LegacyStockTagPortfolio key={modeKey} {...props} effectiveUserId={viewerUserId} participantView={context.canManage ? props.participantView : true} identityScoped />;
}

function R1StockPresentationTabs({ props, context }: { props: Props; context: Ledger37PresentationContext }) {
  // 仅实际可管理 context 获得三视图。父页面 participantView 不决定真实权限。
  const [selectedView, setSelectedView] = useState<R1StockView>(context.canManage ? "admin" : context.aiEnabled ? "ai" : "user");
  const view = context.canManage ? selectedView : context.aiEnabled ? "ai" : "user";
  return <div className={`min-h-screen ${view === "ai" ? "bg-[#F2F6FA]" : "bg-[#FAF3ED]"}`}>
    {context.canManage && <div role="tablist" aria-label="展示视图" className={`grid grid-cols-3 gap-1 border-b p-2 ${view === "ai" ? "border-[#DCE7F0] bg-white" : "border-[#E8DFEF] bg-white"}`}>{([
      { id: "user", label: "用户" }, { id: "admin", label: "管理员" }, { id: "ai", label: "AI" },
    ] as const).map(tab => <button key={tab.id} type="button" role="tab" aria-selected={view === tab.id} onClick={() => setSelectedView(tab.id)} className={`rounded-md py-2 text-sm font-medium ${view === tab.id ? tab.id === "ai" ? "bg-[#087987] text-white shadow-sm" : "bg-[#644484] text-white" : view === "ai" ? "text-[#61758A]" : "text-gray-500"}`}>{tab.label}</button>)}</div>}
    <div key={`${props.ledgerId}:${props.categoryId}:${context.viewerUserId}:${view}`}>
      {view === "ai" ? <Ledger37AiHome viewerUserId={context.viewerUserId} adminPreview={context.canManage} onBack={props.onBack} /> : <LegacyStockTagPortfolio {...props} effectiveUserId={context.viewerUserId} participantView={view === "user"} presentationMode={view} />}
    </div>
  </div>;
}

export function LegacyStockTagPortfolio({ ledgerId, categoryId, categoryName, onBack, participantView = false, effectiveUserId, identityScoped = false, presentationMode = "legacy", downsidePreview }: Props & { presentationMode?: "legacy" | "user" | "admin" }) {
  function renderHoldingDerivationDetail(detail: any, participantView: boolean, usdtCnyRate: number | null) {
    const isUsdt = detail.nativeCurrency === 'USDT';
    const useNativeMain = isUsdt && [detail.entryPrice, detail.purchaseValue, detail.currentPrice, detail.currentValue, detail.floatingPnl].some(value => value == null || !Number.isFinite(value));
    const currency: StockCurrency = useNativeMain ? 'USDT' : 'CNY';
    const floatingPnl = useNativeMain ? detail.nativeFloatingPnl : detail.floatingPnl;
    const hasNativeQuote = detail.nativeCurrentPrice != null && Number.isFinite(detail.nativeCurrentPrice);
    const pnlText = isUsdt && (floatingPnl == null || !Number.isFinite(floatingPnl))
      ? hasNativeQuote ? '—' : '待报价'
      : floatingPnl === null ? '待报价' : signedMoney(floatingPnl, currency);
    const pnlUnknown = isUsdt ? floatingPnl == null || !Number.isFinite(floatingPnl) : floatingPnl === null;
    const renderCalculation = (native: boolean) => {
      const calculationCurrency: StockCurrency = native ? 'USDT' : 'CNY';
      const entryPrice = native ? detail.nativeEntryPrice : detail.entryPrice;
      const purchaseValue = native ? detail.nativePurchaseValue : detail.purchaseValue;
      const currentPrice = native ? detail.nativeCurrentPrice : detail.currentPrice;
      const currentValue = native ? detail.nativeCurrentValue : detail.currentValue;
      const pnl = native ? detail.nativeFloatingPnl : detail.floatingPnl;
      const currentPriceUnknown = native ? currentPrice == null || !Number.isFinite(currentPrice) : currentPrice === null;
      const currentValueText = currentValue === null
        ? native && !currentPriceUnknown ? '—' : '当前持仓价值（待更新）'
        : money(currentValue, 2, calculationCurrency);
      return <>
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-[#FAFAFA] px-2 py-1.5 text-gray-600"><div>买入：{formatQuantity(detail.quantity)} {portfolioQuantityUnit(detail.symbol)} × {money(entryPrice, 2, calculationCurrency)} = <b className="font-medium text-[#222222]">{money(purchaseValue, 2, calculationCurrency)}</b></div><div>当前：{currentPriceUnknown ? "待更新" : `${formatQuantity(detail.quantity)} ${portfolioQuantityUnit(detail.symbol)} × ${money(currentPrice, 2, calculationCurrency)} = ${money(currentValue, 2, calculationCurrency)}`}</div></div>
        <div className="mt-1.5 text-gray-500">本批浮动盈亏 = {participantView ? <>{money(purchaseValue, 2, calculationCurrency)} − {currentValueText}</> : <>{currentValueText} − {money(purchaseValue, 2, calculationCurrency)}</>}{pnl === null ? "" : ` = ${signedMoney(pnl, calculationCurrency)}`}</div>
      </>;
    };
    return <div key={detail.positionNumber} className="rounded-xl border border-[#E8E8E8] bg-white p-3 text-[11px]">
      <div className="flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-1.5"><span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#EDB6B6] bg-[#FFF5F5] text-[9px] font-bold text-[#A42222]">{detail.positionNumber}</span><span className="truncate font-semibold text-[#222222]">{detail.stockName}</span><span className="shrink-0 text-gray-400">{portfolioDisplaySymbol(detail.symbol)}</span>{detail.exchange && <span className="shrink-0 rounded bg-[#EAF2FF] px-1 py-0.5 text-[9px] font-medium text-[#1565C0]">{detail.exchange}</span>}</div><span className={`shrink-0 font-semibold ${pnlUnknown ? "text-gray-400" : floatingPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`}>{pnlText}</span></div>
      {renderCalculation(useNativeMain)}
      {isUsdt && !useNativeMain && <div className="mt-2 border-t border-gray-100 pt-1 text-[10px] text-gray-500"><div>原币明细 · USDT</div>{renderCalculation(true)}</div>}
      {isUsdt && (useNativeMain || usdtCnyRate === null) && <div className="mt-1.5 text-[10px] text-amber-700">{usdtCnyRate === null ? '人民币汇率暂不可用' : '人民币参考暂不可用'}</div>}
    </div>;
  }

  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isR1Presentation = presentationMode !== "legacy";
  const useCountedSummary = isR1StockPresentationScope(ledgerId, categoryId);
  const hideAdminPersonal = presentationMode === "admin";
  const identityInput = isR1Presentation || (ledgerId === 37 && identityScoped) ? { viewAsUserId: effectiveUserId } : {};
  // 股票原始成交与行情仍按交易所币种保存；账户与成员展示统一折算为人民币。
  const { data: usdCnyRateData } = trpc.stock.getUsdCnyRate.useQuery(
    undefined,
    { staleTime: 30_000, refetchInterval: 30_000, refetchIntervalInBackground: false },
  );
  const quotedUsdCnyRate = Number(usdCnyRateData?.rate);
  const usdCnyRate = usdCnyRateData?.success && Number.isFinite(quotedUsdCnyRate) && quotedUsdCnyRate > 0 ? quotedUsdCnyRate : 0;
  const toCny = (value: number | null | undefined, currency: StockCurrency) => {
    const rate = portfolioCashMultiplier(currency, usdCnyRate, usdtCnyRate);
    return value === null || value === undefined || !Number.isFinite(value) || rate === null ? null : value * rate;
  };
  /**
   * R1 的主账务口径统一用人民币；美股同时保留原始美元值，方便核对实际成交价。
   * `usdValue` 有值时优先展示原始金额，避免用四舍五入后的人民币金额反推美元。
   */
  const CnyUsdValue = ({
    value,
    nativeCurrency = 'CNY',
    usdValue,
    signed = false,
    mainClassName = '',
    subClassName = '',
    smallDecimals = false,
    hideCurrency = false,
    currencyAfter = false,
    frozenHistory = false,
  }: {
    value: number | null | undefined;
    nativeCurrency?: StockCurrency;
    usdValue?: number | null;
    signed?: boolean;
    mainClassName?: string;
    subClassName?: string;
    smallDecimals?: boolean;
    hideCurrency?: boolean;
    currencyAfter?: boolean;
    frozenHistory?: boolean;
  }) => {
    const cnyValue = value === null || value === undefined || !Number.isFinite(value) ? null : Number(value);
    const nativeRate = portfolioCashMultiplier(nativeCurrency, usdCnyRate, usdtCnyRate);
    const hasExactUsdValue = usdValue !== null && usdValue !== undefined && Number.isFinite(usdValue);
    const displayUsdValue = hasExactUsdValue
      ? Number(usdValue)
      : cnyValue === null || nativeRate === null
        ? null
        : cnyValue / nativeRate;
    const showUsd = nativeCurrency !== 'CNY' && displayUsdValue !== null;
    const renderAmount = (amountValue: number | null, currency: StockCurrency, secondary = false, forceCurrency = false) => {
      const formatted = signed ? signedMoney(amountValue, currency) : money(amountValue, 2, currency);
      const unit = portfolioQuotePrefix(currency);
      const displayAmount = currencyAfter || (hideCurrency && !forceCurrency) ? formatted.replace(unit, '') : formatted;
      const decimalIndex = displayAmount.lastIndexOf('.');
      const amount = smallDecimals && !secondary && decimalIndex >= 0 ? <>{displayAmount.slice(0, decimalIndex)}<span className="text-[9px] font-normal opacity-80">{displayAmount.slice(decimalIndex)}</span></> : displayAmount;
      return currencyAfter ? <><span data-amount-value>{amount}</span>{formatted !== '—' && <span data-amount-currency={currency} className="ml-0.5 align-baseline text-[8px] font-normal leading-none" title={currency === 'CNY' ? '人民币' : currency === 'USD' ? '美元' : 'USDT'}>{currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : 'USDT'}</span>}</> : <>{amount}</>;
    };
    if (!frozenHistory && nativeCurrency === 'USDT' && cnyValue === null && hasExactUsdValue) {
      const wrapFallback = (className: string) => `${className.replace(/\bwhitespace-nowrap\b/g, '')} whitespace-normal break-words`;
      return <>
        <div className={wrapFallback(mainClassName)}>{renderAmount(displayUsdValue, 'USDT', false, true)}</div>
        <div className={wrapFallback(subClassName)}>{nativeRate === null ? '人民币汇率暂不可用' : '人民币参考暂不可用'}</div>
      </>;
    }
    return <>
      <div className={mainClassName}>{renderAmount(cnyValue, 'CNY')}</div>
      {showUsd && <div className={subClassName}>{hasExactUsdValue ? '' : '≈ '}{renderAmount(displayUsdValue, nativeCurrency, true)}</div>}
    </>;
  };
  // A display-budget miss is a successful unknown-valued response, not a query
  // error. Keep reading foreground evidence even for stock-only/FX-only misses.
  const livePortfolioInterval = (query: { state: { data?: unknown; error?: unknown; dataUpdateCount?: number } }, idle: number | false) =>
    stockPortfolioRefreshInterval(query, useCountedSummary, idle);
  const globalPortfolioQuery = trpc.ledger.getStockTagPortfolio.useQuery(
    { ledgerId, categoryId, ...identityInput },
    { enabled: !participantView, placeholderData: undefined, refetchOnWindowFocus: useCountedSummary, refetchOnMount: useCountedSummary, staleTime: useCountedSummary ? 15_000 : 60_000, refetchInterval: (query) => livePortfolioInterval(query, false), refetchIntervalInBackground: false },
  );
  const dailySnapshotsQuery = trpc.ledger.getStockTagDailySnapshots.useQuery(
    { ledgerId, categoryId, ...identityInput },
    { enabled: !participantView && Boolean(categoryId), placeholderData: undefined, refetchOnWindowFocus: false, refetchOnMount: false, staleTime: 60_000 },
  );
  const publicPortfolioQuery = trpc.ledger.getStockTagPublicPortfolio.useQuery(
    { ledgerId: 37, categoryId, ...identityInput },
    { enabled: participantView && ledgerId === 37, placeholderData: undefined, refetchOnWindowFocus: useCountedSummary, refetchOnMount: useCountedSummary, staleTime: useCountedSummary ? 15_000 : 60_000, refetchInterval: (query) => livePortfolioInterval(query, participantView ? 60_000 : false), refetchIntervalInBackground: false },
  );
  const memberPortfolioQuery = trpc.ledger.getMyStockTagParticipantPortfolio.useQuery(
    { ledgerId: 37, categoryId, ...identityInput },
    // 管理员同时是成员时，也需要读取自己的已平仓份额。总账户接口仍只负责
    // 维护用的全量数据；个人部分严格复用成员端同一份只读口径。
    { enabled: ledgerId === 37 && (participantView || (!hideAdminPersonal && Boolean((globalPortfolioQuery.data as any)?.canEdit))), placeholderData: undefined, refetchOnWindowFocus: useCountedSummary, refetchOnMount: useCountedSummary, staleTime: useCountedSummary ? 15_000 : 60_000, refetchInterval: (query) => livePortfolioInterval(query, participantView ? 60_000 : false), refetchIntervalInBackground: false },
  );

  const usdtCnyRate = portfolioCashMultiplier('USDT', null, (participantView ? (publicPortfolioQuery.data as any)?.summary?.usdtCnyRate : (globalPortfolioQuery.data as any)?.summary?.usdtCnyRate) ?? (memberPortfolioQuery.data as any)?.summary?.usdtCnyRate);
  const isLocalHotPreview = import.meta.env.DEV;
  const data = participantView ? memberPortfolioQuery.data : globalPortfolioQuery.data;
  const isLoading = participantView ? memberPortfolioQuery.isLoading : globalPortfolioQuery.isLoading;
  const error = participantView ? memberPortfolioQuery.error : globalPortfolioQuery.error;
  const canEdit = !participantView && !isLedgerAccessError(error) && Boolean((data as any)?.canEdit);
  const ruleViewingAs = effectiveUserId !== undefined && currentUser?.id !== undefined && effectiveUserId !== currentUser.id;
  // 已卖出批次由服务端按成交记录冻结；不混入当前报价、当前市值或持仓编号。
  // 不依赖数据库默认返回顺序，管理员和用户端均以最新卖出日期排在最上面。
  const rawSoldLots = participantView
    ? (((data as any)?.closedLots || []) as any[])
    : canEdit ? (((data as any)?.soldLots || []) as any[]) : [];
  const soldLots = [...rawSoldLots].sort((left: any, right: any) => {
    const leftTime = Date.parse(String(left?.soldAt || ''));
    const rightTime = Date.parse(String(right?.soldAt || ''));
    return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
  });
  // 金额汇总统计每笔已售份额（含仍有余仓的历史减仓），完整订单卡仍使用 soldLots。
  const participationToday = formatDateTime(new Date().toISOString()).split(' ')[0];
  const memberRealizedLots = participantView
    ? buildCryptoAwareMemberRealizedLots((((data as any)?.participations || []) as any[]), participationToday)
    : [];
  const accountRealizedLots = !participantView && canEdit
    ? (((data as any)?.realizedLots ?? (data as any)?.soldLots ?? []) as any[])
    : [];
  // R1历史折算只读平仓锁汇；其他标签保留既有口径。缺锁外币不拿今天的汇率补历史。
  const historicalValueCny = (lot: any, field: 'buyValue' | 'sellValue' | 'realizedPnl' | 'accountNetProfit') => (
    ledgerId === 37 && categoryId === 90250
      ? stockRealizedValueCny(lot, field)
      : toCny(lot[field] == null ? null : Number(lot[field]), instrumentCurrency(lot.symbol))
  );
  const countedHistoricalPnlCny = (lot: any, field: 'realizedPnl' | 'accountNetProfit') => {
    const raw = historicalValueCny(lot, field);
    if (!useCountedSummary) return raw;
    // The immutable detail projection intentionally drops policy metadata. Resolve the member's
    // own participation by ID rather than substituting an account-wide realized amount.
    const source = field === 'realizedPnl' && participantView
      ? (((data as any)?.participations || []) as any[]).find(row => Number(row.id) === Number(lot.participationId)) ?? lot
      : lot;
    return stockTagCountedHistoricalPnl(source, field, instrumentCurrency(lot.symbol), raw);
  };
  // 管理员维护全账户的同时，也可能是获配成员。已平仓个人数据必须沿用成员端
  // 的入场价、平仓价和冻结收益，不能用总账户盈亏按比例反推。
  const adminOwnClosedLots = !participantView && canEdit && !hideAdminPersonal
    ? (((memberPortfolioQuery.data as any)?.closedLots || []) as any[])
    : [];
  const adminOwnClosedLotsByLotId = new Map<number, any[]>();
  for (const closedLot of adminOwnClosedLots) {
    const lotId = Number(closedLot?.lotId || 0);
    if (!Number.isInteger(lotId) || lotId <= 0) continue;
    const rows = adminOwnClosedLotsByLotId.get(lotId) || [];
    rows.push(closedLot);
    adminOwnClosedLotsByLotId.set(lotId, rows);
  }
  const adminOwnClosedLotsSummary = !participantView && canEdit && adminOwnClosedLots.length > 0
    ? (() => {
      const pnlValues = adminOwnClosedLots.map((lot: any) => historicalValueCny(lot, 'realizedPnl'));
      const realizedPnl = pnlValues.some((value: number | null) => value === null) ? null : pnlValues.reduce((total: number, value: number | null) => total + Number(value), 0);
      return { count: adminOwnClosedLots.length, realizedPnl };
    })()
    : null;
  // Only administrators receive the named, all-member allocation matrix.  The
  // ordinary member route deliberately stays limited to its own allocation.
  const allocationReadIdentity = { ledgerId, userId: Number(currentUser?.id ?? 0), targetUserId: Number(effectiveUserId ?? currentUser?.id ?? 0), viewAsUserId: effectiveUserId ?? null };
  const allocationMatrixQuery = useLedgerIdentityQuery({
    identity: allocationReadIdentity,
    queryKey: getQueryKey(trpc.ledger.getStockLotParticipationMatrix, { ledgerId: 37, categoryId }, 'query'),
    read: signal => utils.client.ledger.getStockLotParticipationMatrix.query({ ledgerId: 37, categoryId }, { signal }),
    enabled: canEdit,
    staleTime: 10_000,
  });
  const tagData = (participantView ? publicPortfolioQuery.data : globalPortfolioQuery.data) as any;
  const tagSummary = tagData?.summary;
  const tagPositions = tagData?.positions || [];
  // 只有当前展示报价已被15:05盘尾任务固化为同日快照时，才显示日结印章。
  // 盘中报价会覆盖当前市值，但不应被昨日盘尾水印误标为“已结算”。
  const settledSnapshot = participantView ? (memberPortfolioQuery.data as any)?.summary?.latestSnapshot : tagSummary?.latestSnapshot;
  const latestQuoteDate = tagPositions
    .map((position: any) => String(position?.quoteDate || ""))
    .filter((value: string) => value.length > 0)
    .sort()
    .at(-1) || null;
  const tagCurrencies = Array.from(new Set<StockCurrency>(tagPositions.map((position: any) => normalizeCurrency(position?.currency))));
  const hasUsStocks = tagCurrencies.includes('USD');
  const hasMixedCurrencies = tagCurrencies.length > 1;
  const hasCrypto = tagPositions.some((position: any) => portfolioMarket(position.symbol) === 'CRYPTO');
  const portfolioCurrency: StockCurrency = 'CNY';
  // 仅当整个标签都为美股时，顶部汇总才可以安全换算出唯一的美元辅助金额。
  const tagDisplayNativeCurrency: StockCurrency = !hasMixedCurrencies && tagCurrencies[0] === 'USDT' ? 'USDT' : hasUsStocks && !hasMixedCurrencies ? 'USD' : 'CNY';
  const snapshotDate = settledSnapshot?.snapshotDate ? String(settledSnapshot.snapshotDate) : null;
  const snapshotStamp = !hasCrypto && snapshotDate && snapshotDate === latestQuoteDate
    ? `${snapshotDate} · ${hasUsStocks ? '美股盘后快照' : '15:05 盘尾快照'}`
    : null;

  // 仅控制本人页面的显示，不改变接口权限、配额或各自独立的盈亏口径。
  const [accountFilter, setAccountFilter] = useState<AccountFilter>("actual");
  const showActualAccount = !participantView || accountFilter !== "observation";
  const showObservationAccount = participantView && accountFilter !== "actual";
  const [showHistory, setShowHistory] = useState(false);
  const [memberDetailScope, setMemberDetailScope] = useState<'active' | 'closed'>('active');
  const [memberClosedPage, setMemberClosedPage] = useState(1);
  const [showPnlFormula, setShowPnlFormula] = useState(false);
  const [showDailyPnlHistory, setShowDailyPnlHistory] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<any | null>(null);
  const [selectedMemberHoldingLotId, setSelectedMemberHoldingLotId] = useState<number | null>(null);
  const [showActionDialog, setShowActionDialog] = useState(false);
  const [showTradeDialog, setShowTradeDialog] = useState(false);
  const [tradeType, setTradeType] = useState<"buy" | "sell">("buy");
  const [preselectedSellLotId, setPreselectedSellLotId] = useState<number | null>(null);
  const [editingSale, setEditingSale] = useState<any | null>(null);
  const [editingBuy, setEditingBuy] = useState<EditableStockBuyOrder | null>(null);
  const [cancelingBuy, setCancelingBuy] = useState<EditableStockBuyOrder | null>(null);
  const [eventType, setEventType] = useState<EventType>("buy");
  const [symbolQuery, setSymbolQuery] = useState("");
  const [selectedStock, setSelectedStock] = useState<any | null>(null);
  const [correctionStockMarket, setCorrectionStockMarket] = useState<PortfolioMarket>('A');
  const [quantity, setQuantity] = useState("");
  const [executionPrice, setExecutionPrice] = useState("");
  const [actualTradedAt, setActualTradedAt] = useState(localInputTime());
  const [note, setNote] = useState("");
  const [correctingEvent, setCorrectingEvent] = useState<any | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const [editingLotNoteId, setEditingLotNoteId] = useState<number | null>(null);
  const [lotNoteDraft, setLotNoteDraft] = useState("");
  const [expandedAdminLotIds, setExpandedAdminLotIds] = useState<Set<number>>(new Set());
  const [adminHoldingPerspective, setAdminHoldingPerspective] = useState<"position" | "member">("position");
  const [expandedAdminMemberId, setExpandedAdminMemberId] = useState<number | null>(null);
  const [stockAllocationTarget, setStockAllocationTarget] = useState<{ ledgerId: number; categoryId: number; lotId: number } | null>(null);
  const openStockAllocation = (lotId: number) => {
    if (!canEdit || participantView || ledgerId !== 37 || !Number.isInteger(lotId) || lotId <= 0) return;
    setStockAllocationTarget({ ledgerId, categoryId, lotId });
  };
  const refreshStockAllocation = async () => {
    // 保存已被服务端确认，成员矩阵也已由编辑器重新读取；行情更新不应延长保存锁。
    // 只刷新当前标签/身份。保持已核验旧数据，网络错误不伪装为保存失败。
    void Promise.all([
      utils.ledger.getStockTagPortfolio.invalidate({ ledgerId, categoryId, ...identityInput }),
      queryClient.invalidateQueries({ queryKey: ledgerIdentityQueryKey(
        getQueryKey(trpc.ledger.getStockLotParticipationMatrix, { ledgerId: 37, categoryId }, 'query'), allocationReadIdentity), exact: true }),
      utils.ledger.getMyStockTagParticipantPortfolio.invalidate({ ledgerId: 37, categoryId, ...identityInput }),
      utils.ledger.getStockTagPublicPortfolio.invalidate({ ledgerId: 37, categoryId, ...identityInput }),
      queryClient.invalidateQueries({ queryKey: ['ledger-aa-stock', ledgerId], predicate: query => query.queryKey[2] === Number(currentUser?.id ?? 0) && query.queryKey[3] === Number(effectiveUserId ?? currentUser?.id ?? 0) && (query.queryKey.includes('overview') || query.queryKey.includes(categoryId)) }),
    ]).catch(() => toast.info('分配已保存，行情暂未更新，请稍后刷新'));
  };

  const shouldSearchStock = showActionDialog && !!correctingEvent && eventType !== "note" && symbolQuery.trim().length >= (correctionStockMarket === 'A' ? 2 : 1) && !selectedStock;
  const { data: suggestionsData, isFetching: isSearchingStock } = trpc.searchManualStocks.useQuery(
    { query: symbolQuery.trim() || 'A', market: correctionStockMarket },
    { enabled: shouldSearchStock, staleTime: 3_000 },
  );
  const suggestions = ((suggestionsData as any)?.results || []).filter((stock: any) => correctionStockMarket !== 'CRYPTO' || (stock.market === 'CRYPTO' && stock.currency === 'USDT' && portfolioMarket(stock.symbol) === 'CRYPTO'));
  const changeCorrectionMarket = (market: PortfolioMarket) => { setCorrectionStockMarket(market); setSelectedStock(null); setSymbolQuery(''); setExecutionPrice(''); setQuantity(''); setActualTradedAt(market === 'CRYPTO' ? beijingTradeInputTime() : localInputTime()); };

  const correctEventMutation = trpc.ledger.correctStockTagEvent.useMutation({
    onSuccess: () => {
      toast.success("更正已追加；原始操作已保留为作废审计记录");
      closeActionDialog();
      void utils.ledger.getStockTagPortfolio.invalidate({ ledgerId, categoryId });
      void utils.ledger.getMyStockTagParticipantPortfolio.invalidate({ ledgerId: 37, categoryId });
      void utils.ledger.getStockLotParticipationMatrix.invalidate({ ledgerId: 37, categoryId });
    },
    onError: (error) => toast.error(`更正失败：${error.message}`),
  });

  const updateLotNoteMutation = trpc.ledger.updateStockTagLotNote.useMutation({
    onSuccess: () => {
      toast.success("开仓备注已保存");
      setEditingLotNoteId(null);
      setLotNoteDraft("");
      void utils.ledger.getStockTagPortfolio.invalidate({ ledgerId, categoryId });
      void utils.ledger.getStockLotParticipationMatrix.invalidate({ ledgerId: 37, categoryId });
    },
    onError: (error) => toast.error(`备注保存失败：${error.message}`),
  });

  const historyRows = ((data as any)?.history || []) as any[];

  const openBuyEdit = (holding: any) => {
    if (!canEdit || participantView || ledgerId !== 37) return;
    const lotId = Number(holding?.lot?.id);
    if (!Number.isInteger(lotId) || lotId <= 0) return;
    const matrixLot = ((allocationMatrixQuery.data as any)?.lots || []).find((lot: any) => Number(lot.id) === lotId);
    const eventId = Number(holding.lot.openedEventId || matrixLot?.openedEventId);
    const original = historyRows.find(event => Number(event.id) === eventId && event.status === "active"
      && (event.type === "buy" || event.type === "add") && event.symbol === holding.symbol);
    // The displayed lot quantity is remaining shares and its cost may have been converted to CNY.
    // Never silently use either one as the original trade; old histories may exceed the history limit.
    const originalQuantity = Number(original?.quantity ?? holding.lot.initialQuantity ?? matrixLot?.initialQuantity);
    const originalPrice = Number(original?.executionPrice ?? holding.nativeUnitCost);
    const originalTime = String(original?.actualTradedAt || holding.lot.openedAt || "");
    if (!Number.isInteger(eventId) || eventId <= 0 || !Number.isFinite(originalQuantity) || originalQuantity <= 0
      || !Number.isFinite(originalPrice) || originalPrice <= 0 || !Number.isFinite(Date.parse(originalTime))) {
      return toast.error("原买入信息尚未加载完整，请刷新后再修改");
    }
    const participations = (matrixLot?.participations || []) as any[];
    const minimumQuantity = participations.reduce((sum, row) => sum + Number(row.remainingQuantity || 0), 0);
    const hasSales = originalQuantity - Number(holding.lot.quantity || 0) > 0.000000001
      || (((data as any)?.realizedLots || (data as any)?.soldLots || []) as any[]).some(row => Number(row.lotId) === lotId);
    setEditingBuy({ lotId, eventId, stockName: holding.stockName, symbol: holding.symbol,
      quantity: originalQuantity, executionPrice: originalPrice, actualTradedAt: originalTime,
      note: resolveLotNote(holding.lot, holding.symbol, holding.nativeUnitCost), minimumQuantity, hasSales,
      marketPrice: holding.nativeMarketPrice,
      countedMarketValue: holding.lot.countedMarketValue,
      countedFloatingPnl: holding.lot.countedFloatingPnl,
      currentCountedPrice: holding.lot.countedMarketPrice ?? holding.lot.countedPrice ?? (holding.lot.countedMarketValue == null || Number(holding.lot.quantity) <= 0 ? null : Number(holding.lot.countedMarketValue) / Number(holding.lot.quantity)),
      currentDownsideRule: holding.lot.downsideRule ?? holding.lot.currentDownsideRule ?? null });
  };

  const closeActionDialog = () => {
    setShowActionDialog(false);
    setEventType("buy");
    setSymbolQuery("");
    setSelectedStock(null);
    setCorrectionStockMarket('A');
    setQuantity("");
    setExecutionPrice("");
    setActualTradedAt(localInputTime());
    setNote("");
    setCorrectingEvent(null);
    setCorrectionReason("");
  };

  const openTrade = (type: "buy" | "sell", lotId?: number) => {
    if (!canEdit) return;
    setEditingSale(null);
    setTradeType(type);
    setPreselectedSellLotId(type === "sell" && Number(lotId) > 0 ? Number(lotId) : null);
    setShowTradeDialog(true);
  };

  const openSoldSaleEdit = (soldLot: any) => {
    if (!canEdit) return;
    // 已卖出列表字段名为 sellEventId；卖出编辑接口使用 eventId。
    setEditingSale({ ...soldLot, eventId: Number(soldLot.sellEventId) });
    setTradeType('sell');
    setPreselectedSellLotId(null);
    setShowTradeDialog(true);
  };

  const openCorrection = (event: any) => {
    if (!canEdit) return;
    setCorrectingEvent(event);
    setEventType(event.type as EventType);
    setSelectedStock(event.symbol ? { symbol: event.symbol, name: event.stockName || event.symbol } : null);
    setCorrectionStockMarket(portfolioMarket(event.symbol));
    setSymbolQuery("");
    setQuantity(event.quantity === null ? "" : String(event.quantity));
    setExecutionPrice(event.executionPrice === null ? "" : String(event.executionPrice));
    setActualTradedAt((portfolioMarket(event.symbol) === 'CRYPTO' ? beijingTradeInputTime : localInputTime)(event.actualTradedAt ? new Date(event.actualTradedAt) : new Date()));
    setNote(event.note || "");
    setCorrectionReason("");
    setShowActionDialog(true);
  };

  const submitEvent = () => {
    if (!canEdit || isLocalHotPreview) return toast.info('仅管理员可登记；热预览不可写入');
    const correctionPayload = correctingEvent ? { eventId: correctingEvent.id, reason: correctionReason.trim() } : null;
    if (!correctionPayload) return;
    if (correctionPayload && !correctionPayload.reason) return toast.error("请填写更正原因");
    if (eventType === "note") {
      if (!note.trim()) return toast.error("请填写备注内容");
      const payload = { ledgerId: 37 as const, categoryId, eventType, note: note.trim(), actualTradedAt: new Date(actualTradedAt).toISOString() };
      correctEventMutation.mutate({ ...payload, ...correctionPayload });
      return;
    }
    if (!selectedStock) return toast.error("请从检索结果中选择已核验的买卖标的");
    const parsedQuantity = Number(quantity);
    const parsedPrice = Number(executionPrice);
    const isCrypto = portfolioMarket(selectedStock.symbol) === 'CRYPTO';
    if (correctionStockMarket === 'CRYPTO' && !isCrypto) return toast.error('请选择已核验的数字币现货');
    if (isCrypto && !isValidCryptoPortfolioQuantity(quantity)) return toast.error('币数量最小0.00000001，最多8位小数');
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) return toast.error("请输入正确的成交数量");
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) return toast.error("请输入正确的成交价格");
    const actualDate = isCrypto ? parseTradeInputTime(actualTradedAt, 'buy', true) : new Date(actualTradedAt);
    if (Number.isNaN(actualDate.getTime())) return toast.error("请选择实际成交/接单时间");
    const payload = {
      ledgerId: 37 as const,
      categoryId,
      eventType,
      symbol: selectedStock.symbol,
      quantity: parsedQuantity,
      executionPrice: parsedPrice,
      actualTradedAt: actualDate.toISOString(),
      note: note.trim() || undefined,
    };
    correctEventMutation.mutate({ ...payload, ...correctionPayload });
  };

  const beginLotNoteEdit = (lotId: number, currentNote: string) => {
    if (!canEdit || participantView || updateLotNoteMutation.isPending || !Number.isInteger(lotId) || lotId <= 0) return;
    setEditingLotNoteId(lotId);
    setLotNoteDraft(currentNote);
  };

  const cancelLotNoteEdit = () => {
    if (updateLotNoteMutation.isPending) return;
    setEditingLotNoteId(null);
    setLotNoteDraft("");
  };

  const saveLotNote = (lotId: number) => {
    if (!canEdit || participantView || updateLotNoteMutation.isPending || editingLotNoteId !== lotId || !Number.isInteger(lotId) || lotId <= 0) return;
    if (isLocalHotPreview) return toast.info("热预览仅展示备注编辑，不会保存到正式账目");
    updateLotNoteMutation.mutate({ ledgerId: 37, categoryId, lotId, note: lotNoteDraft });
  };

  const resolveLotNote = (lot: any, symbol: string, nativeUnitCost?: number) => {
    // An explicit empty display note stays cleared; immutable opening/audit notes are not edited.
    if (Object.prototype.hasOwnProperty.call(lot, "note")) return String(lot.note ?? "");
    const openingEventId = Number(lot.openedEventId || 0);
    return String(historyRows.find((event: any) => (
      (event.type === "buy" || event.type === "add") && event.status === "active" && event.symbol === symbol
      && (openingEventId > 0 ? Number(event.id) === openingEventId : (
        Math.abs(Number(event.executionPrice || 0) - Number(nativeUnitCost ?? lot.unitCost ?? 0)) < 0.00000001
        && new Date(event.actualTradedAt || 0).getTime() === new Date(lot.openedAt || 0).getTime()
      ))
    ))?.note ?? "");
  };

  const renderAdminLotNote = (lotId: number, currentNote: string) => {
    if (!canEdit || participantView || !Number.isInteger(lotId) || lotId <= 0) return null;
    const isEditing = editingLotNoteId === lotId;
    return <div data-stock-lot-note-id={lotId} className="relative z-10 border-t border-[#E6E6E6] bg-[#FFFDFC] px-2.5 py-2">
      {isEditing ? <div className="space-y-1.5">
        <label htmlFor={`stock-lot-note-${lotId}`} className="text-[11px] font-medium text-gray-600">开仓备注</label>
        <textarea id={`stock-lot-note-${lotId}`} value={lotNoteDraft}
          onChange={event => setLotNoteDraft(event.target.value.slice(0, 3000))}
          maxLength={3000} rows={3} placeholder="填写本批次的开仓备注" disabled={updateLotNoteMutation.isPending}
          className="w-full resize-y rounded-md border border-[#E4D8D0] bg-white px-2 py-1.5 text-xs text-[#333333] outline-none placeholder:text-gray-400 focus:border-[#C62828] disabled:opacity-60" />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={cancelLotNoteEdit} disabled={updateLotNoteMutation.isPending} className="min-h-9 rounded-md px-3 text-[11px] text-gray-500 disabled:opacity-50">取消</button>
          <button type="button" onClick={() => saveLotNote(lotId)} disabled={updateLotNoteMutation.isPending} className="min-h-9 rounded-md bg-[#C62828] px-3 text-[11px] font-medium text-white disabled:opacity-60">{updateLotNoteMutation.isPending ? "保存中" : "保存备注"}</button>
        </div>
      </div> : <div className="flex items-start gap-2">
        <span className="shrink-0 pt-1 text-[11px] text-gray-400">开仓备注</span>
        <span className={`min-w-0 flex-1 whitespace-pre-wrap break-words pt-1 text-xs leading-5 ${currentNote ? "text-[#333333]" : "text-gray-400"}`}>{currentNote || "未填写"}</span>
        <button type="button" aria-label={`编辑批次 ${lotId} 开仓备注`} onClick={() => beginLotNoteEdit(lotId, currentNote)} disabled={updateLotNoteMutation.isPending} className="min-h-8 shrink-0 px-1 text-[11px] text-[#C62828] underline underline-offset-2 disabled:opacity-50">编辑</button>
      </div>}
    </div>;
  };

  const summary = (data as any)?.summary;
  const currencySummaryRows = Array.isArray(summary?.currencySummaries) ? summary.currencySummaries as any[] : [];
  // 本页将美元持仓按实时 USD/CNY 汇率合并为人民币展示，不再拆成两套金额。
  const hasMixedViewCurrencies = false;
  // 优先使用两个盘尾快照的累计盈亏差额。这样本地热预览即使仍在读取尚未部署的
  // 服务端摘要字段，也不会把当天新增的持仓本金误显示为当日盈亏。
  const dailyPnlFromSnapshots = (() => {
    if (useCountedSummary && summary?.dailyChange !== undefined) return summary.dailyChange;
    const latestTotalPnl = summary?.latestSnapshot?.totalPnl;
    const priorTotalPnl = summary?.priorSnapshot?.totalPnl;
    if (latestTotalPnl !== null && latestTotalPnl !== undefined && priorTotalPnl !== null && priorTotalPnl !== undefined) {
      const latest = Number(latestTotalPnl);
      const prior = Number(priorTotalPnl);
      if (Number.isFinite(latest) && Number.isFinite(prior)) return latest - prior;
    }
    return summary?.dailyChange ?? null;
  })();
  const dailyPnlCutoffLabel = (() => {
    if (dailyPnlFromSnapshots === null) return '数据时间待获取';
    const snapshot = summary?.latestSnapshot;
    const capturedAt = snapshot?.capturedAt;
    if (capturedAt && Number.isFinite(Date.parse(String(capturedAt)))) {
      return formatQuoteUpdate(String(capturedAt)).replace('更新于', '截至');
    }
    return snapshot?.snapshotDate ? `截至${formatMonthDay(String(snapshot.snapshotDate))}（时间待获取）` : '数据时间待获取';
  })();
  const dailyPnlRecords = !participantView
    ? mapStockTagDailySnapshots((dailySnapshotsQuery.data || []) as any[])
    : [];
  const dailyPnlHistoryRecords = dailyPnlRecords.slice().reverse();
  const openDailyPnlHistory = () => setShowDailyPnlHistory(true);
  // 观察成员与普通成员始终只读；后端亦不会接受其写请求。
  // 标签名称即账户名称来源；已含“账户”时避免重复拼接。
  const accountName = categoryName.trim().endsWith("账户") ? categoryName.trim() : `${categoryName.trim() || "股票"}账户`;
  const renderAccountFilter = (light = false) => (
    <label className={`relative inline-flex h-8 shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] font-medium focus-within:ring-2 focus-within:ring-offset-1 ${light ? 'border-[#DED3E9] bg-[#F8F5FB] text-[#644484] focus-within:ring-[#644484]' : 'border-white/40 bg-white/15 text-white focus-within:ring-white'}`}>
      <span aria-hidden="true">{accountFilter === "observation" ? "观察" : accountFilter === "actual" ? "实际" : "全部"}</span>
      <ChevronDown size={13} aria-hidden="true" />
      <select aria-label="筛选账户" value={accountFilter} onChange={(event) => setAccountFilter(event.target.value as AccountFilter)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        <option value="all">全部</option>
        <option value="observation">只看观察账户</option>
        <option value="actual">只看实际账户</option>
      </select>
    </label>
  );
  const selectedHistory = selectedPosition
    ? ((data as any)?.history || []).filter((event: any) => event.symbol === selectedPosition.symbol)
    : [];

  if (isLoading) {
    return <div className="min-h-screen bg-[#FAF3ED] flex items-center justify-center text-gray-500"><Loader2 className="w-5 h-5 animate-spin mr-2" />正在加载股票持仓…</div>;
  }
  if (participantView && ledgerId === 37 && error?.message === '该股票标签尚未对您开放') {
    // 没有真实份额不代表没有观察配额：另走本人观察接口，仍保留标签可见性权限校验。
    return (
      <div className="min-h-screen bg-[#FAF3ED] pb-8">
        <header className="flex items-center gap-2 bg-white px-4 py-3 shadow-sm">
          <button onClick={onBack} aria-label="返回" className="inline-flex h-8 w-8 shrink-0 items-center justify-center"><ArrowLeft size={20} /></button>
          <Avatar className="h-8 w-8 shrink-0"><AvatarImage src={currentUser?.avatar || undefined} /><AvatarFallback>{(currentUser?.name || currentUser?.username || '我').slice(0, 1)}</AvatarFallback></Avatar>
          <span className="min-w-0 flex-1 break-words text-sm font-semibold text-[#644484]">{accountName}</span>
          {renderAccountFilter(true)}
        </header>
        <main className="mx-auto max-w-2xl space-y-3 px-3 pt-3">
          {accountFilter === "actual" ? <div className="rounded-lg bg-white px-3 py-5 text-center text-sm text-gray-500">暂无实际配额</div> : <>
            {accountFilter === "all" && <div className="rounded-lg bg-white px-3 py-2 text-[11px] leading-5 text-gray-500">您当前只有观察配额。观察盈亏仅供查看，不参与真实盈利或资金结算。</div>}
            {accountFilter === "observation" && <div className="rounded-2xl bg-[#8462A8] px-4 py-3"><CryptoAwareObservationAccountSummary usdtCnyRate={usdtCnyRate} categoryId={categoryId} usdCnyRate={usdCnyRate} /></div>}
            {accountFilter === "all" && <div className="rounded-2xl bg-[#426A8C] px-4 py-3"><CryptoAwareObservationAccountSummary usdtCnyRate={usdtCnyRate} categoryId={categoryId} usdCnyRate={usdCnyRate} combined /></div>}
            <CryptoAwareObservationPortfolio usdtCnyRate={usdtCnyRate} categoryId={categoryId} usdCnyRate={usdCnyRate} publicPositions={tagPositions} />
          </>}
        </main>
      </div>
    );
  }
  if (isLedgerAccessError(error) || !data) {
    return <div className="min-h-screen bg-[#FAF3ED] p-5"><button onClick={onBack} className="flex items-center text-sm text-gray-600"><ArrowLeft className="w-4 h-4 mr-1" />返回</button><div className="mt-10 text-center text-gray-500">股票标签无法加载：{error?.message || "请稍后重试"}</div></div>;
  }

  if (canEdit && ledgerId === 37 && stockAllocationTarget?.ledgerId === ledgerId && stockAllocationTarget.categoryId === categoryId) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#FAF3ED] p-4"><button type="button" onClick={() => setStockAllocationTarget(null)} className="flex items-center gap-1 text-sm text-gray-600"><ArrowLeft size={16} />返回股票维护</button><div className="mt-10 flex justify-center gap-2 text-sm text-gray-500"><Loader2 size={18} className="animate-spin" />正在加载原成员分配界面…</div></div>}>
        <StockAllocationPanel
          key={`${ledgerId}:${categoryId}:${stockAllocationTarget.lotId}`}
          ledgerIdOverride={ledgerId}
          stockAllocationFocus={{ categoryId, lotId: stockAllocationTarget.lotId }}
          onCloseStockAllocation={() => setStockAllocationTarget(null)}
          onStockAllocationSaved={refreshStockAllocation}
        />
      </Suspense>
    );
  }

  // A 股惯例：红涨绿跌。标签总账与“我的参与”必须各自使用独立口径。
  // 成员页的整体行情仍可读取标签的公开市场数据，但“持仓编号”必须只列出
  // 当前成员已经分配、已到开始日期且仍有持仓的批次。不能用标签全量 lots 直接渲染。
  const visibleMemberLots = participantView
    ? (((data as any)?.positions || []) as any[]).flatMap((position: any) => position.lots || [])
    : [];
  const myHoldingByLotId = new Map<number, { quantity: number; costValue: number }>();
  for (const participation of visibleMemberLots) {
    const lotId = Number(participation.lotId ?? participation.id);
    const quantity = Number(participation.remainingQuantity ?? participation.quantity ?? 0);
    if (!lotId || quantity <= 0) continue;
    const current = myHoldingByLotId.get(lotId) || { quantity: 0, costValue: 0 };
    current.quantity += quantity;
    current.costValue += quantity * Number(participation.entryPrice ?? participation.unitCost ?? 0);
    myHoldingByLotId.set(lotId, current);
  }
  // 成员只能查看标签有哪些当前股票和各批次成交信息；标签总市值、总股数、成本及总盈亏不对成员公开。
  const allTagHoldingLots = tagPositions.flatMap((position: any) => (position.lots || []).map((lot: any) => {
    const nativeCurrency = instrumentCurrency(position.symbol);
    const myHolding = myHoldingByLotId.get(Number(lot.id));
    const nativeMarketPrice = position.marketPrice === null || position.marketPrice === undefined ? null : Number(position.marketPrice);
    const nativeUnitCost = Number(lot.unitCost || 0);
    const marketPrice = toCny(nativeMarketPrice, nativeCurrency);
    const displayLot = { ...lot, unitCost: nativeCurrency === 'USDT' ? toCny(nativeUnitCost, nativeCurrency) : toCny(nativeUnitCost, nativeCurrency) ?? 0 };
    const myNativeCostValue = myHolding ? myHolding.costValue : null;
    const myNativeMarketValue = !myHolding || nativeMarketPrice === null ? null : myHolding.quantity * nativeMarketPrice;
    const myCostValue = toCny(myNativeCostValue, nativeCurrency);
    const myMarketValue = toCny(myNativeMarketValue, nativeCurrency);
    const quotedAccountCostValue = toCny(Number(lot.quantity || 0) * Number(lot.unitCost || 0), nativeCurrency);
    const accountCostValue = nativeCurrency === 'USDT' ? quotedAccountCostValue : quotedAccountCostValue ?? 0;
    const accountMarketValue = nativeMarketPrice === null ? null : toCny(Number(lot.quantity || 0) * nativeMarketPrice, nativeCurrency);
    // 每lot独立计入；不能把position的同股合计重复分配给每个lot。
    const countedAccount = stockTagCountedLotValues(lot,
      nativeMarketPrice === null ? null : Number(lot.quantity || 0) * nativeMarketPrice,
      nativeMarketPrice === null ? null : Number(lot.quantity || 0) * (nativeMarketPrice - nativeUnitCost));
    return {
      position,
      symbol: position.symbol,
      stockName: position.stockName,
      exchange: position.exchange || null,
      // 展示口径统一人民币；原始交易币种保留给管理员审计/交易设置使用。
      currency: 'CNY' as StockCurrency,
      nativeCurrency,
      nativeUnitCost,
      nativeMarketPrice,
      marketPrice,
      quoteDate: position.quoteDate,
      quoteUpdatedAt: position.quoteUpdatedAt,
      lot: displayLot,
      priceChange: marketPrice === null ? null : Number(marketPrice) - Number(displayLot.unitCost || 0),
      nativePriceChange: nativeMarketPrice === null ? null : nativeMarketPrice - nativeUnitCost,
      priceChangePercent: marketPrice === null || !Number(displayLot.unitCost) ? null : (Number(marketPrice) - Number(displayLot.unitCost)) / Number(displayLot.unitCost),
      myHolding: myHolding ? {
        quantity: myHolding.quantity,
        entryPrice: myHolding.quantity > 0 && myCostValue !== null ? myCostValue / myHolding.quantity : null,
        nativeEntryPrice: myHolding.quantity > 0 && myNativeCostValue !== null ? myNativeCostValue / myHolding.quantity : null,
        nativeCostValue: myNativeCostValue,
        marketValue: myMarketValue,
        nativeMarketValue: myNativeMarketValue,
        requiredMargin: myMarketValue === null ? null : myMarketValue * 0.2,
        floatingPnl: myMarketValue === null || myCostValue === null ? null : myCostValue - myMarketValue,
        nativeFloatingPnl: myNativeMarketValue === null || myNativeCostValue === null ? null : myNativeCostValue - myNativeMarketValue,
      } : null,
      accountHolding: {
        quantity: Number(lot.quantity || 0),
        costValue: accountCostValue,
        nativeCostValue: Number(lot.quantity || 0) * nativeUnitCost,
        marketValue: accountMarketValue,
        nativeMarketValue: nativeMarketPrice === null ? null : Number(lot.quantity || 0) * nativeMarketPrice,
        // “账户整体持仓”反映股票本身的表现：股价上涨即整体持仓浮盈。
        // 管理员本人获配部分仍在 myHolding 中按对手盘方向单独计算。
        floatingPnl: accountMarketValue === null || accountCostValue === null ? null : accountMarketValue - accountCostValue,
        nativeFloatingPnl: nativeMarketPrice === null ? null : Number(lot.quantity || 0) * nativeMarketPrice - Number(lot.quantity || 0) * nativeUnitCost,
        countedMarketValue: toCny(countedAccount.marketValue, nativeCurrency),
        countedFloatingPnl: toCny(countedAccount.floatingPnl, nativeCurrency),
      },
    };
  })).map((holding: any, index: number) => ({ ...holding, positionNumber: index + 1 }));
  const tagHoldingLots = allTagHoldingLots.filter((holding: any) => !participantView || Number(holding.myHolding?.quantity || 0) > 0);
  const memberHoldingSummary = participantView ? (() => {
    const hasUnpricedHolding = tagHoldingLots.some((holding: any) => holding.myHolding?.marketValue === null || holding.myHolding?.marketValue === undefined);
    const rawPurchaseValue = hasCrypto ? (summary?.costValue ?? null) : tagHoldingLots.reduce((total: number, holding: any) => (
      total + Number(holding.myHolding?.quantity || 0) * Number(holding.myHolding?.entryPrice || 0)
    ), 0);
    const rawMarketValue = hasCrypto ? (summary?.marketValue ?? null) : hasUnpricedHolding
      ? null
      : tagHoldingLots.reduce((total: number, holding: any) => total + Number(holding.myHolding?.marketValue || 0), 0);
    const purchaseValue = useCountedSummary ? stockTagServerAggregate(summary, 'costValue', rawPurchaseValue) : rawPurchaseValue;
    const marketValue = useCountedSummary ? stockTagServerAggregate(summary, 'marketValue', rawMarketValue) : rawMarketValue;
    const rawFloatingPnl = rawMarketValue === null || rawPurchaseValue === null ? null : hasCrypto ? (summary?.floatingPnl ?? null) : rawPurchaseValue - rawMarketValue;
    const floatingPnl = useCountedSummary ? stockTagServerAggregate(summary, 'floatingPnl', rawFloatingPnl) : rawFloatingPnl;
    const floatingPnlPercent = floatingPnl === null || purchaseValue === null || purchaseValue <= 0 ? null : floatingPnl / purchaseValue;
    return {
      positionNumbers: tagHoldingLots.map((holding: any) => String(holding.positionNumber).padStart(2, "0")),
      purchaseValue,
      marketValue,
      requiredMargin: marketValue === null ? null : marketValue * 0.2,
      floatingPnl,
      floatingPnlPercent,
      details: tagHoldingLots.map((holding: any) => {
        const quantity = Number(holding.myHolding?.quantity || 0);
        const entryPrice = holding.nativeCurrency === 'USDT' && holding.myHolding?.entryPrice == null ? null : Number(holding.myHolding?.entryPrice || 0);
        const purchaseValue = entryPrice === null ? null : quantity * entryPrice;
        const currentPrice = holding.marketPrice === null || holding.marketPrice === undefined ? null : Number(holding.marketPrice);
        const currentValue = holding.myHolding?.marketValue === null || holding.myHolding?.marketValue === undefined
          ? null
          : Number(holding.myHolding.marketValue);
        // 普通客户只从本人接口取计入浮盈，公开行情接口不暴露owner规则。
        const memberRows = visibleMemberLots.filter(row => Number(row.lotId ?? row.id) === Number(holding.lot.id));
        const countedPnls = memberRows.map(row => stockTagCountedMemberFloatingPnl(row, holding.nativeMarketPrice));
        const countedFloatingPnl = !memberRows.length || countedPnls.some(value => value === null) ? null : countedPnls.reduce<number>((total, value) => total + Number(value), 0);
        const nativeEntryPrice = holding.myHolding?.nativeEntryPrice == null || !Number.isFinite(holding.myHolding.nativeEntryPrice) ? null : Number(holding.myHolding.nativeEntryPrice);
        return {
          lotId: Number(holding.lot.id),
          positionNumber: String(holding.positionNumber).padStart(2, "0"),
          stockName: String(holding.stockName || "股票"),
          symbol: String(holding.symbol || ""),
          exchange: holding.exchange || null,
          nativeCurrency: holding.nativeCurrency,
          nativeEntryPrice,
          nativeCurrentPrice: holding.nativeMarketPrice == null || !Number.isFinite(holding.nativeMarketPrice) ? null : Number(holding.nativeMarketPrice),
          nativePurchaseValue: nativeEntryPrice === null ? null : quantity * nativeEntryPrice,
          nativeCurrentValue: holding.myHolding?.nativeMarketValue == null || !Number.isFinite(holding.myHolding.nativeMarketValue) ? null : Number(holding.myHolding.nativeMarketValue),
          nativeFloatingPnl: holding.myHolding?.nativeFloatingPnl == null || !Number.isFinite(holding.myHolding.nativeFloatingPnl) ? null : Number(holding.myHolding.nativeFloatingPnl),
          quantity,
          entryPrice,
          purchaseValue,
          currentPrice,
          currentValue,
          requiredMargin: currentValue === null ? null : currentValue * 0.2,
          floatingPnl: currentValue === null || purchaseValue === null ? null : purchaseValue - currentValue,
          countedFloatingPnl: toCny(countedFloatingPnl, holding.nativeCurrency),
        };
      }),
    };
  })() : null;
  const selectedMemberHoldingDetail = participantView && showActualAccount
    ? memberHoldingSummary?.details.find((detail: any) => detail.lotId === selectedMemberHoldingLotId) ?? null
    : null;
  const selectedMemberHoldingVisual = selectedMemberHoldingDetail
    ? memberHoldingOrbVisual(selectedMemberHoldingDetail.nativeFloatingPnl, selectedMemberHoldingDetail.nativePurchaseValue)
    : null;
  // 顶部按仓位编号统计总持有、当前持有和已平数量；不把不同股票的股数混在这一层。
  // 用户视角取个人批次，管理员视角取账户全部批次，已平均取冻结的平仓记录。
  const positionStatusSummary = {
    holdingPositionCount: tagHoldingLots.length,
    completedPositionCount: soldLots.length,
    totalPositionCount: tagHoldingLots.length + soldLots.length,
  };
  // 收起“已平仓”时用人民币统一展示个人所有结束单的累计盈亏；单笔卡片仍保留
  // 原交易币种，避免把不同币种的成交细节混在一起。
  const memberClosedLotsSummary = participantView ? (() => {
    const sumClosedMemberValue = (field: 'realizedPnl' | 'buyValue' | 'sellValue') => {
      const values = memberRealizedLots.map(lot => field === 'realizedPnl' ? countedHistoricalPnlCny(lot, field) : historicalValueCny(lot, field));
      return values.some(value => value === null) ? null : values.reduce<number>((total, value) => total + Number(value), 0);
    };
    const rawOrCountedRealizedPnl = sumClosedMemberValue('realizedPnl');
    const realizedPnl = useCountedSummary ? stockTagServerAggregate(summary, 'realizedPnl', rawOrCountedRealizedPnl) : rawOrCountedRealizedPnl;
    const closedCostValue = sumClosedMemberValue('buyValue');
    const closedMarketValue = sumClosedMemberValue('sellValue');
    const currencies = Array.from(new Set(memberRealizedLots.map(lot => instrumentCurrency(lot.symbol))));
    const nativeCurrency: StockCurrency = currencies.length === 1 ? currencies[0] : 'CNY';
    const nativeTotal = (field: 'buyValue' | 'sellValue') => {
      if (currencies.length !== 1) return undefined;
      const values = memberRealizedLots.map(lot => lot[field]);
      return values.some(value => value === null) ? undefined : values.reduce<number>((total, value) => total + Number(value), 0);
    };
    return { count: soldLots.length, realizedPnl, closedCostValue, closedMarketValue, nativeCurrency, nativeCostValue: nativeTotal('buyValue'), nativeSaleValue: nativeTotal('sellValue') };
  })() : null;
  // 用户顶部的总盈亏必须包含两部分：当前持仓的浮动盈亏，以及已平仓订单在
  // 卖出当天冻结的实际收益。只显示浮动盈亏会遗漏已经结束的订单。
  const memberTotalPnlSummary = participantView && memberHoldingSummary && memberClosedLotsSummary ? (() => {
    const floatingPnl = memberHoldingSummary.floatingPnl;
    const realizedPnl = memberClosedLotsSummary.realizedPnl;
    const totalCostValue = memberClosedLotsSummary.closedCostValue === null || memberHoldingSummary.purchaseValue === null ? null : memberHoldingSummary.purchaseValue + memberClosedLotsSummary.closedCostValue;
    const fallbackTotalPnl = floatingPnl === null || realizedPnl === null ? null : floatingPnl + realizedPnl;
    const totalPnl = useCountedSummary ? stockTagServerAggregate(summary, 'totalPnl', fallbackTotalPnl) : fallbackTotalPnl;
    return {
      floatingPnl,
      realizedPnl,
      totalPnl,
      totalPnlPercent: totalPnl === null || totalCostValue === null || totalCostValue <= 0 ? null : totalPnl / totalCostValue,
    };
  })() : null;
  const memberStockProfitRows = participantView ? [
    ...(memberHoldingSummary?.details || []).map((holding: any) => ({
      stockName: String(holding.stockName || holding.symbol), pnl: (useCountedSummary ? holding.countedFloatingPnl : holding.floatingPnl) as number | null, status: 'active' as const,
    })),
    ...memberRealizedLots.map(lot => ({
      stockName: String(lot.stockName || lot.symbol),
      pnl: countedHistoricalPnlCny(lot, 'realizedPnl'),
      status: 'closed' as const,
    })),
  ] : [];
  // 只向“全部”总览传入真实人民币汇总，不改写任何真实组合、钱包或结算数据。
  const actualAccountDisplaySummary = {
    holdingCount: tagHoldingLots.length,
    closedCount: memberRealizedLots.length,
    currentCost: memberHoldingSummary?.purchaseValue ?? null,
    currentValue: memberHoldingSummary?.marketValue ?? null,
    closedCost: memberClosedLotsSummary?.closedCostValue ?? null,
    closedValue: memberClosedLotsSummary?.closedMarketValue ?? null,
    totalPnl: memberTotalPnlSummary?.totalPnl ?? null,
    positionNumbers: memberHoldingSummary?.positionNumbers || [],
    profitRows: memberStockProfitRows,
  };
  // 账户整体持仓按股票本身的实际市值变化计算；成员（含管理员本人）的获配份额
  // 作为对手盘，仍按“成本减当前价值”计算，二者在同一份额上严格相反。
  const accountHoldingSummary = !participantView ? (() => {
    const hasUnpricedHolding = tagHoldingLots.some((holding: any) => holding.accountHolding?.marketValue === null || holding.accountHolding?.marketValue === undefined);
    const rawPurchaseValue = hasCrypto ? (summary?.costValue ?? null) : tagHoldingLots.reduce((total: number, holding: any) => total + Number(holding.accountHolding?.costValue || 0), 0);
    const rawMarketValue = hasCrypto ? (summary?.marketValue ?? null) : hasUnpricedHolding
      ? null
      : tagHoldingLots.reduce((total: number, holding: any) => total + Number(holding.accountHolding?.marketValue || 0), 0);
    const purchaseValue = useCountedSummary ? stockTagServerAggregate(summary, 'costValue', rawPurchaseValue) : rawPurchaseValue;
    const marketValue = useCountedSummary ? stockTagServerAggregate(summary, 'marketValue', rawMarketValue) : rawMarketValue;
    const rawFloatingPnl = rawMarketValue === null || rawPurchaseValue === null ? null : hasCrypto ? (summary?.floatingPnl ?? null) : rawMarketValue - rawPurchaseValue;
    const floatingPnl = useCountedSummary ? stockTagServerAggregate(summary, 'floatingPnl', rawFloatingPnl) : rawFloatingPnl;
    const floatingPnlPercent = floatingPnl === null || purchaseValue === null || purchaseValue <= 0 ? null : floatingPnl / purchaseValue;
    return {
      positionNumbers: tagHoldingLots.map((holding: any) => String(holding.positionNumber).padStart(2, "0")),
      purchaseValue,
      marketValue,
      requiredMargin: marketValue === null ? null : marketValue * 0.2,
      floatingPnl,
      floatingPnlPercent,
      details: tagHoldingLots.map((holding: any) => {
        const quantity = Number(holding.accountHolding?.quantity || 0);
        const entryPrice = holding.nativeCurrency === 'USDT' ? holding.lot?.unitCost ?? null : Number(holding.lot?.unitCost || 0);
        const purchaseValue = holding.nativeCurrency === 'USDT' ? holding.accountHolding?.costValue ?? null : Number(holding.accountHolding?.costValue || 0);
        const currentPrice = holding.marketPrice === null || holding.marketPrice === undefined ? null : Number(holding.marketPrice);
        const currentValue = holding.accountHolding?.marketValue === null || holding.accountHolding?.marketValue === undefined
          ? null
          : Number(holding.accountHolding.marketValue);
        return {
          positionNumber: String(holding.positionNumber).padStart(2, "0"),
          stockName: String(holding.stockName || "股票"),
          symbol: String(holding.symbol || ""),
          exchange: holding.exchange || null,
          nativeCurrency: holding.nativeCurrency,
          nativeEntryPrice: holding.nativeUnitCost == null || !Number.isFinite(holding.nativeUnitCost) ? null : Number(holding.nativeUnitCost),
          nativeCurrentPrice: holding.nativeMarketPrice == null || !Number.isFinite(holding.nativeMarketPrice) ? null : Number(holding.nativeMarketPrice),
          nativePurchaseValue: holding.accountHolding?.nativeCostValue == null || !Number.isFinite(holding.accountHolding.nativeCostValue) ? null : Number(holding.accountHolding.nativeCostValue),
          nativeCurrentValue: holding.accountHolding?.nativeMarketValue == null || !Number.isFinite(holding.accountHolding.nativeMarketValue) ? null : Number(holding.accountHolding.nativeMarketValue),
          nativeFloatingPnl: holding.accountHolding?.nativeFloatingPnl == null || !Number.isFinite(holding.accountHolding.nativeFloatingPnl) ? null : Number(holding.accountHolding.nativeFloatingPnl),
          quantity,
          entryPrice,
          purchaseValue,
          currentPrice,
          currentValue,
          floatingPnl: currentValue === null || purchaseValue === null ? null : currentValue - purchaseValue,
        };
      }),
    };
  })() : null;
  // 混合人民币/美元的标签只展示分币种汇总与逐笔数据，绝不构造一个错误的“总额”。
  const holdingSummary = hasMixedViewCurrencies ? null : (participantView ? memberHoldingSummary : accountHoldingSummary);
  const holdingSummaryPnlLabel = participantView ? "总盈亏" : "账户浮动盈亏";
  const holdingSummaryCostLabel = participantView ? "当前参与买入市值" : "账户持仓成本";
  const displayedTopPnl = participantView ? memberTotalPnlSummary?.totalPnl ?? null : holdingSummary?.floatingPnl ?? null;
  const displayedTopPnlPercent = participantView ? memberTotalPnlSummary?.totalPnlPercent ?? null : holdingSummary?.floatingPnlPercent ?? null;
  // 账户平仓采用实际成交记录的净盈亏（含双边手续费），与客户对手盘收益区分。
  // 当前浮盈仍实时折算；已平仓只读取各次卖出的固定人民币金额。
  const accountClosedPnls = !participantView ? accountRealizedLots.map((lot: any) => (
    countedHistoricalPnlCny(lot, 'accountNetProfit')
  )) : [];
  const accountRealizedPnl = accountClosedPnls.some((value) => value === null)
    ? null : accountClosedPnls.reduce<number>((total, value) => total + Number(value), 0);
  const fallbackAccountTotalPnl = displayedTopPnl === null || accountRealizedPnl === null ? null : displayedTopPnl + accountRealizedPnl;
  const accountTotalPnl = useCountedSummary ? stockTagServerAggregate(summary, 'totalPnl', fallbackAccountTotalPnl) : fallbackAccountTotalPnl;
  const sumClosedValue = (field: 'buyValue' | 'sellValue') => {
    const values = accountRealizedLots.map((lot: any) => historicalValueCny(lot, field));
    return values.some((value) => value === null) ? null : values.reduce<number>((total, value) => total + Number(value), 0);
  };
  // 进行中的开仓市值按剩余股数计算，已平部分按实际卖出股数的买入金额计算；部分卖出不重复累计。
  const accountClosedOpeningValue = !participantView ? sumClosedValue('buyValue') : null;
  const accountClosedSaleValue = !participantView ? sumClosedValue('sellValue') : null;
  const accountAllOpeningValue = holdingSummary?.purchaseValue === null || holdingSummary?.purchaseValue === undefined || accountClosedOpeningValue === null
    ? null : holdingSummary.purchaseValue + accountClosedOpeningValue;
  const pnlPercent = (pnl: number | null, openingValue: number | null) => (
    pnl === null || openingValue === null || !Number.isFinite(pnl) || !Number.isFinite(openingValue) || openingValue <= 0
      ? null : pnl / openingValue
  );
  const accountClosedPnlPercent = pnlPercent(accountRealizedPnl, accountClosedOpeningValue);
  const accountTotalPnlPercent = pnlPercent(accountTotalPnl, accountAllOpeningValue);
  const percentText = (value: number | null) => value === null ? '—' : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(2)}%`;
  const stockNameProfitRows = !participantView && canEdit ? [
    ...tagHoldingLots.map((holding: any) => ({
      stockName: String(holding.stockName || holding.symbol), symbol: String(holding.symbol),
      lotId: Number(holding.lot.id), state: 'holding' as const,
      openingValue: holding.accountHolding.costValue as number | null,
      quantity: typeof holding.accountHolding.quantity === 'number' ? holding.accountHolding.quantity : null,
      pnl: (useCountedSummary ? holding.accountHolding.countedFloatingPnl : holding.accountHolding.floatingPnl) as number | null,
    })),
    ...accountRealizedLots.map((lot: any) => ({
      stockName: String(lot.stockName || lot.symbol), symbol: String(lot.symbol),
      lotId: Number(lot.lotId), state: 'closed' as const,
      openingValue: historicalValueCny(lot, 'buyValue'),
      quantity: typeof lot.soldQuantity === 'number' ? lot.soldQuantity : null,
      pnl: countedHistoricalPnlCny(lot, 'accountNetProfit'),
    })),
  ] : [];
  const allocationMembersById = new Map<number, any>(
    (((allocationMatrixQuery.data as any)?.members || []) as any[]).map((member) => [Number(member.userId), member]),
  );
  const allocationLotById = new Map<number, any>(
    (((allocationMatrixQuery.data as any)?.lots || []) as any[]).map((lot) => [Number(lot.id), lot]),
  );
  // Preview is proxied to production while this page is still unshipped, so use
  // the authenticated browser identity as the immediate fallback for “我”.
  const viewerUserId = Number((data as any)?.viewerUserId || currentUser?.id || 0);
  // 管理员也是成员时，顶部汇总必须按本人每笔真实获配数量和入场价计算，
  // 不能从账户总额按比例倒推；美股同样沿用页面的实时 USD/CNY 换算口径。
  const adminOwnHoldingSummary = !participantView && canEdit && !hideAdminPersonal ? (() => {
    const details = tagHoldingLots.flatMap((holding: any) => {
      const participation = ((allocationLotById.get(Number(holding.lot.id))?.participations || []) as any[])
        .find((item: any) => Number(item.userId) === viewerUserId && Number(item.remainingQuantity || 0) > 0);
      if (!participation) return [];
      const quantity = Number(participation.remainingQuantity || 0);
      const nativeCurrency = normalizeCurrency(holding.nativeCurrency);
      const nativeEntryPrice = Number(participation.entryPrice || 0);
      const entryPrice = toCny(nativeEntryPrice, nativeCurrency);
      const purchaseValue = entryPrice === null ? null : quantity * entryPrice;
      const currentValue = holding.marketPrice === null || holding.marketPrice === undefined
        ? null
        : quantity * Number(holding.marketPrice);
      return [{
        positionNumber: String(holding.positionNumber).padStart(2, "0"),
        quantity,
        purchaseValue,
        currentValue,
      }];
    });
    if (details.length === 0) return null;
    const hasUnpricedHolding = details.some((detail: any) => detail.purchaseValue === null || detail.currentValue === null);
    const purchaseValue = details.some((detail: any) => detail.purchaseValue === null) ? null : details.reduce((total: number, detail: any) => total + Number(detail.purchaseValue || 0), 0);
    const marketValue = hasUnpricedHolding
      ? null
      : details.reduce((total: number, detail: any) => total + Number(detail.currentValue || 0), 0);
    const rawFloatingPnl = marketValue === null || purchaseValue === null ? null : purchaseValue - marketValue;
    const floatingPnl = useCountedSummary ? stockTagServerAggregate(memberPortfolioQuery.data?.summary, 'floatingPnl', rawFloatingPnl) : rawFloatingPnl;
    return {
      positionNumbers: details.map((detail: any) => detail.positionNumber),
      purchaseValue,
      marketValue,
      requiredMargin: marketValue === null ? null : marketValue * 0.2,
      floatingPnl,
      floatingPnlPercent: floatingPnl === null || purchaseValue === null || purchaseValue <= 0 ? null : floatingPnl / purchaseValue,
    };
  })() : null;
  // 管理员用户视角严格复用同一份全员分配矩阵：只展示仍有剩余股数的成员—编号关联，
  // 不引入额外接口，也不会把全员持仓数据暴露给普通用户。
  const adminMemberPositionGroups = !participantView && canEdit
    ? (((allocationMatrixQuery.data as any)?.members || []) as any[]).map((member) => {
      const userId = Number(member.userId);
      const positions = (((allocationMatrixQuery.data as any)?.lots || []) as any[]).flatMap((lot) => {
        const holding = tagHoldingLots.find((item: any) => Number(item.lot?.id) === Number(lot.id));
        const participation = (lot.participations || []).find((item: any) => (
          Number(item.userId) === userId && Number(item.remainingQuantity || 0) > 0
        ));
        if (!holding || !participation) return [];
        const quantity = Number(participation.remainingQuantity || 0);
        const nativeCurrency = normalizeCurrency(holding.nativeCurrency);
        const nativeEntryPrice = Number(participation.entryPrice || 0);
        const nativeMarketPrice = holding.nativeMarketPrice === null || holding.nativeMarketPrice === undefined ? null : Number(holding.nativeMarketPrice);
        const entryPrice = toCny(
          nativeEntryPrice,
          nativeCurrency,
        );
        const marketPrice = holding.marketPrice === null || holding.marketPrice === undefined ? null : Number(holding.marketPrice);
        return [{
          lotId: Number(lot.id),
          positionNumber: Number(holding.positionNumber || 0),
          stockName: String(holding.stockName || lot.stockName || "股票"),
          symbol: String(holding.symbol || lot.symbol || ""),
          exchange: holding.exchange || null,
          note: resolveLotNote(holding.lot, holding.symbol, holding.nativeUnitCost),
          currency: 'CNY' as StockCurrency,
          nativeCurrency,
          quantity,
          entryPrice,
          nativeEntryPrice,
          openingValue: entryPrice === null ? null : entryPrice * quantity,
          nativeOpeningValue: nativeEntryPrice * quantity,
          marketPrice,
          nativeMarketPrice,
          marketValue: marketPrice === null ? null : marketPrice * quantity,
          nativeMarketValue: nativeMarketPrice === null ? null : nativeMarketPrice * quantity,
          floatingPnl: participation.floatingPnl === null || participation.floatingPnl === undefined
            ? null
            : toCny(Number(participation.floatingPnl), nativeCurrency),
          nativeFloatingPnl: participation.floatingPnl === null || participation.floatingPnl === undefined
            ? null
            : Number(participation.floatingPnl),
          countedFloatingPnl: toCny(stockTagCountedValue(participation.countedFloatingPnl,
            participation.floatingPnl == null ? null : Number(participation.floatingPnl)), nativeCurrency),
          startDate: String(participation.startDate || ""),
          pauseDate: String(participation.pauseDate || ""),
        }];
      }).sort((left: any, right: any) => left.positionNumber - right.positionNumber);
      const hasUnpricedPosition = positions.some((position: any) => position.marketValue === null || position.floatingPnl === null);
      // 总盈利包括本标签全部参与记录的已实现收益（含部分平仓），不从账户总盈亏反推。
      const realizedPnls = (((allocationMatrixQuery.data as any)?.lots || []) as any[]).flatMap((lot) => (
        (lot.participations || [])
          .filter((item: any) => Number(item.userId) === userId && Number(item.allocatedQuantity || 0) > 0)
          .map((item: any) => historicalValueCny({ ...item, symbol: lot.symbol, fxLocked: item.closedFxLocked }, 'realizedPnl'))
      ));
      const customerPnl = summarizeStockCustomerPnl(
        positions.map((position: any) => useCountedSummary ? position.countedFloatingPnl : position.floatingPnl),
        realizedPnls,
      );
      const closedQuantities = (((allocationMatrixQuery.data as any)?.lots || []) as any[]).flatMap(lot => (lot.participations || [])
        .filter((item: any) => Number(item.userId) === userId && Number(item.allocatedQuantity || 0) > 0)
        .map((item: any) => Number(item.closedQuantity || 0)));
      return {
        userId,
        name: String(member.name || member.username || `用户${userId}`),
        positions,
        hasActivity: hasStockCustomerActivity(positions.length, closedQuantities) || (((allocationMatrixQuery.data as any)?.lots || []) as any[]).some(lot => portfolioMarket(lot.symbol) === 'CRYPTO' && (lot.participations || []).some((row: any) => Number(row.userId) === userId && Number(row.closedQuantity) >= 1e-8)),
        totalOpeningMarketValue: positions.some((position: any) => position.openingValue === null) ? null : positions.reduce((total: number, position: any) => total + Number(position.openingValue || 0), 0),
        totalFloatingPnl: customerPnl.floatingPnl,
        totalRealizedPnl: customerPnl.realizedPnl,
        totalCustomerPnl: customerPnl.totalPnl,
        totalRequiredMargin: hasUnpricedPosition ? null : positions.reduce((total: number, position: any) => total + Number(position.marketValue || 0) * 0.2, 0),
      };
    }).filter((group) => group.hasActivity)
    : [];

  const renderMemberTables = () => {
    if (allocationMatrixQuery.isLoading) {
      return <div className="px-4 py-8 text-center text-xs text-gray-400"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />正在载入用户关联编号…</div>;
    }
    if (adminMemberPositionGroups.length === 0) {
      return <div className="px-4 py-8 text-center text-xs text-gray-400">当前没有成员参与本标签的持仓或平仓记录</div>;
    }
    // 展开某位用户后只保留该用户的关联编号明细；收起后恢复全员摘要列表。
    const visibleMemberGroups = expandedAdminMemberId === null
      ? adminMemberPositionGroups
      : adminMemberPositionGroups.filter((group) => group.userId === expandedAdminMemberId);
    return <div className="space-y-3 px-3 py-3"><StockCustomerProfitSummary customers={adminMemberPositionGroups} />{visibleMemberGroups.map((group) => {
      const isExpanded = expandedAdminMemberId === group.userId;
      const groupCurrencies = new Set(group.positions.map((position: any) => normalizeCurrency(position.nativeCurrency)));
      const groupHasMixedCurrencies = groupCurrencies.size > 1;
      const groupCurrency: StockCurrency = groupCurrencies.size === 1 ? Array.from(groupCurrencies)[0] : 'CNY';
      const memberPnlTone = Number(group.totalFloatingPnl || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
      const customerPnlTone = group.totalCustomerPnl === null ? "text-gray-400" : group.totalCustomerPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
      return <div key={group.userId} className={`overflow-hidden rounded-xl border border-[#E4EAF0] shadow-sm ${isExpanded ? "bg-[#FFFDFC]" : "bg-white"}`}>
        <button type="button" aria-expanded={isExpanded} onClick={() => setExpandedAdminMemberId((current) => current === group.userId ? null : group.userId)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left">
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 flex-wrap items-center gap-1.5"><span className="truncate text-sm font-semibold text-[#222222]">{group.name}</span><span aria-label={`关联持仓编号 ${group.positions.map((position: any) => position.positionNumber).join("、")}`} className="flex flex-wrap items-center gap-1">{group.positions.map((position: any) => <span key={position.lotId} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/80 text-[9px] font-bold leading-none text-[#9F1D1D]" style={{ background: "radial-gradient(circle at 31% 24%, #FFFFFF 0%, #FFFFFF 12%, #FFF7F7 13%, #FFD8D8 48%, #F09D9D 74%, #B71C1C 100%)", boxShadow: "inset 1px 1px 2px rgba(255,255,255,.95), inset -2px -2px 3px rgba(125,20,20,.42), 0 2px 3px rgba(77,12,12,.30)" }}>{position.positionNumber}</span>)}</span></span>
            <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5"><span className="text-[11px] text-gray-500">客户总盈利</span><span className={`break-all text-sm font-semibold tabular-nums ${customerPnlTone}`}>{group.totalCustomerPnl === null ? "暂未估值" : signedMoney(group.totalCustomerPnl, 'CNY')}</span></span>
          </span>
          <ChevronDown size={16} className="shrink-0 text-gray-400 transition-transform" style={{ transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)" }} />
        </button>
        {groupHasMixedCurrencies ? <div className="border-t border-[#E6E6E6] px-3 py-2 text-center text-[11px] text-amber-700">该成员同时持有不同币种标的，请展开查看各持仓的原币种金额</div> : <div className="grid grid-cols-3 border-t border-[#E6E6E6] text-center">
          <div className="min-w-0 border-r border-[#E6E6E6] px-1.5 py-2"><div className="text-[11px] text-gray-400">开仓总市值</div><CnyUsdValue value={group.totalOpeningMarketValue} nativeCurrency={groupCurrency} mainClassName="mt-0.5 whitespace-nowrap text-xs font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[10px] text-gray-400" /></div>
          <div className="min-w-0 border-r border-[#E6E6E6] px-1.5 py-2"><div className="text-[11px] text-gray-400">总浮动盈亏</div><CnyUsdValue value={group.totalFloatingPnl} nativeCurrency={groupCurrency} signed mainClassName={`mt-0.5 whitespace-nowrap text-xs font-medium ${group.totalFloatingPnl === null ? "text-gray-400" : memberPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[10px] ${group.totalFloatingPnl === null ? "text-gray-400" : memberPnlTone}`} /></div>
          <div className="min-w-0 px-1.5 py-2"><div className="text-[11px] text-gray-400">所需保证金</div><CnyUsdValue value={group.totalRequiredMargin} nativeCurrency={groupCurrency} mainClassName="mt-0.5 whitespace-nowrap text-xs font-medium text-[#C62828]" subClassName="mt-0.5 whitespace-nowrap text-[10px] text-gray-400" /></div>
        </div>}
        {isExpanded && <div className="border-t border-[#E6E6E6] px-3 py-2 text-[10px] leading-4 text-gray-500">客户总盈利 = 当前总浮动盈亏 {signedMoney(group.totalFloatingPnl, 'CNY')} + 已实现收益 {signedMoney(group.totalRealizedPnl, 'CNY')}。客户盈亏按买入价值减当前价值计算，已平仓部分按实际平仓价固定。</div>}
        {isExpanded && <div className="border-t border-[#E6E6E6] bg-white">{group.positions.map((position: any) => {
          const positionCurrency = normalizeCurrency(position.nativeCurrency);
          const positionPnlTone = Number(position.floatingPnl || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
          return (
            <div key={position.lotId} className="border-t border-[#EEE8E4] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5"><span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#EDB6B6] bg-[#FFF5F5] text-[9px] font-bold text-[#9F1D1D]">{String(position.positionNumber).padStart(2, "0")}</span><span className="min-w-0 truncate font-semibold text-[#222222]">{position.stockName}</span><span className="shrink-0 text-[11px] text-gray-400">{portfolioDisplaySymbol(position.symbol)}</span>{position.exchange && <span className="shrink-0 rounded bg-[#EAF2FF] px-1 py-0.5 text-[9px] font-medium text-[#1565C0]">{position.exchange}</span>}</span>
                <span className="shrink-0 whitespace-nowrap text-[10px] text-gray-400">开始于 {formatMonthDay(position.startDate)} · {position.pauseDate ? `暂停于 ${formatMonthDay(position.pauseDate)}` : "进行中"}</span>
              </div>
              <div className="mt-2 overflow-hidden border border-[#E6E6E6] text-center">
                <div className="grid grid-cols-3">
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-1.5"><div className="text-[10px] text-gray-400">买入价</div><CnyUsdValue value={position.entryPrice} nativeCurrency={positionCurrency} usdValue={position.nativeEntryPrice} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-1.5"><div className="text-[10px] text-gray-400">买入数量</div><div className="mt-0.5 break-all text-[10px] font-medium text-[#222222]">{formatQuantity(position.quantity)} {portfolioQuantityUnit(position.symbol)}</div></div>
                  <div className="min-w-0 px-1 py-1.5"><div className="text-[10px] text-gray-400">买入市值</div><CnyUsdValue value={position.openingValue} nativeCurrency={positionCurrency} usdValue={position.nativeOpeningValue} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                </div>
                <div className="grid grid-cols-3 border-t border-[#E6E6E6]">
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-1.5"><div className="text-[10px] text-gray-400">当前价</div><CnyUsdValue value={position.marketPrice} nativeCurrency={positionCurrency} usdValue={position.nativeMarketPrice} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-1.5"><div className="text-[10px] text-gray-400">当前市值</div><CnyUsdValue value={position.marketValue} nativeCurrency={positionCurrency} usdValue={position.nativeMarketValue} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                  <div className="min-w-0 px-1 py-1.5"><div className="text-[10px] text-gray-400">浮动盈亏</div><CnyUsdValue value={position.floatingPnl} nativeCurrency={positionCurrency} usdValue={position.nativeFloatingPnl} signed mainClassName={`mt-0.5 whitespace-nowrap text-[10px] font-medium ${position.floatingPnl === null ? "text-gray-400" : positionPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${position.floatingPnl === null ? "text-gray-400" : positionPnlTone}`} /></div>
                </div>
              </div>
              {renderAdminLotNote(Number(position.lotId), String(position.note ?? ""))}
            </div>
          );
        })}</div>}
      </div>;
    })}</div>;
  };

  const renderHoldingTables = (memberDetailHolding?: any): ReactNode => {
    if (tagHoldingLots.length === 0) {
      return <div className="py-8 text-center text-sm text-gray-400">标签暂无有效持仓</div>;
    }
    // 成员先看连续摘要表；点开一笔时复用下方原有完整只读详情，不额外请求数据。
    if (participantView && !memberDetailHolding) {
      const activeTableGrid = 'grid grid-cols-[44px_minmax(0,1fr)_88px_52px_12px] items-center gap-1 px-2';
      const currentPnl = memberHoldingSummary?.floatingPnl ?? null;
      return <section className="overflow-hidden rounded-xl border border-[#F2D6D6] bg-white shadow-sm">
        <div data-member-holding-title className="flex items-center justify-between gap-2 bg-[#FFF8F8] px-3 py-2">
          <span className="whitespace-nowrap text-sm font-semibold text-[#8F1D1D]">进行中<span className="text-[10px] font-normal tabular-nums text-[#A8968B]">（{tagHoldingLots.length}笔）</span></span>
          <span className={`whitespace-nowrap text-[10px] font-semibold ${currentPnl === null ? 'text-gray-400' : currentPnl >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]'}`}>{signedMoney(currentPnl, 'CNY')}</span>
        </div>
        <div data-member-holding-header className={`${activeTableGrid} border-t border-[#F3E2E2] bg-[#FFF9F5] py-1 text-[9px] leading-4 text-[#A8968B]`}>
          <span className="whitespace-nowrap">开仓日期</span><span>股票</span><span className="text-right">涨跌金额</span><span className="text-right">涨跌幅</span><span aria-hidden="true" />
        </div>
        <div className="divide-y divide-[#F0E3E3] border-t border-[#F3E2E2]">
          {tagHoldingLots.map((holding: any) => {
            const personalHolding = holding.myHolding;
            const nativePnl = personalHolding?.nativeFloatingPnl == null || !Number.isFinite(personalHolding.nativeFloatingPnl) ? null : Number(personalHolding.nativeFloatingPnl);
            const nativeCost = personalHolding?.nativeCostValue == null || !Number.isFinite(personalHolding.nativeCostValue) ? null : Number(personalHolding.nativeCostValue);
            const personalPnlPercent = nativePnl === null || nativeCost === null || nativeCost <= 0 ? null : nativePnl / nativeCost * 100;
            const profitTone = nativePnl === null ? 'text-gray-400' : nativePnl >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]';
            return <details key={`member-holding-${holding.symbol}-${holding.lot.id}`} data-member-holding className="group/member-holding overflow-hidden bg-white text-xs">
              <summary aria-label={`${holding.stockName} 进行中详情`} className={`${activeTableGrid} min-h-7 cursor-pointer list-none py-1 [&::-webkit-details-marker]:hidden`}>
                <span data-active-date className="whitespace-nowrap text-[9px] leading-4 tabular-nums text-gray-400" title={`开仓于 ${formatDateTime(holding.lot.openedAt)}`}>{formatDateTime(holding.lot.openedAt).split(' ')[0].replace(/^\d{4}-/, '')}</span>
                <span data-active-stock className="min-w-0 truncate text-[10px] leading-4 font-semibold text-[#222222]" title={`${holding.stockName} · ${portfolioDisplaySymbol(holding.symbol)}`}>{portfolioMarket(holding.symbol) === 'US' ? portfolioDisplaySymbol(holding.symbol) : holding.stockName}</span>
                <span data-active-pnl className={`whitespace-nowrap text-right text-[10px] leading-4 font-semibold tabular-nums ${profitTone}`}>{signedMoney(nativePnl, holding.nativeCurrency)}</span>
                <span data-active-percent className={`whitespace-nowrap text-right text-[9px] leading-4 tabular-nums ${personalPnlPercent === null ? 'text-gray-400' : profitTone}`} title="个人浮动盈亏 ÷ 当前个人持仓成本">{personalPnlPercent === null ? '—' : `${personalPnlPercent > 0 ? '+' : ''}${personalPnlPercent.toFixed(2)}%`}</span>
                <ChevronDown size={12} className="text-[#B59A90] transition-transform group-open/member-holding:rotate-180" />
              </summary>
              <div className="border-t border-[#F2E1E1] bg-[#FFFCFA]">{renderHoldingTables(holding)}</div>
            </details>;
          })}
        </div>
      </section>;
    }
    // 管理员展开某一编号后进入单笔聚焦，只保留该笔内容；收起后恢复全部编号摘要。
    const focusedAdminLotId = !participantView && canEdit && expandedAdminLotIds.size > 0
      ? Array.from(expandedAdminLotIds)[0]
      : null;
    // 编号是持仓的固定识别顺序；内容更新不重排编号，始终按 1、2、3…自上而下显示。
    const orderedHoldingLots = !participantView && canEdit
      ? [...tagHoldingLots].sort((left: any, right: any) => Number(left.positionNumber || 0) - Number(right.positionNumber || 0))
      : tagHoldingLots;
    const visibleHoldingLots = memberDetailHolding ? [memberDetailHolding] : focusedAdminLotId === null
      ? orderedHoldingLots
      : orderedHoldingLots.filter((holding: any) => Number(holding.lot.id) === Number(focusedAdminLotId));
    return <div className={!participantView && canEdit ? "" : "space-y-3"}>{visibleHoldingLots.map((holding: any, holdingIndex: number) => {
      const changeTone = Number(holding.priceChange || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
      const ownerHolding = holding.accountHolding;
      const personalHolding = holding.myHolding;
      const currentLotAllocations = ((allocationLotById.get(Number(holding.lot.id))?.participations || []) as any[])
        .filter((allocation) => Number(allocation.remainingQuantity || 0) > 0)
        .map((allocation) => ({
          ...allocation,
          userId: Number(allocation.userId),
          quantity: Number(allocation.remainingQuantity || 0),
          memberName: String(allocationMembersById.get(Number(allocation.userId))?.name || `用户${allocation.userId}`),
        }));
      const myAllocation = currentLotAllocations.find((allocation) => allocation.userId === viewerUserId) || null;
      // The administrator's view is a single allocation ledger: every active member
      // appears in descending share order, with the current administrator marked “我”.
      const sortedAllocations = [...currentLotAllocations].sort((left, right) =>
        right.quantity - left.quantity || left.memberName.localeCompare(right.memberName, "zh-CN"),
      );
      const allocatedQuantity = sortedAllocations.reduce((total, allocation) => total + allocation.quantity, 0);
      const allocationPercent = (quantity: number) => ownerHolding.quantity > 0 ? (quantity / ownerHolding.quantity) * 100 : 0;
      const remainingForAllocation = Math.max(0, ownerHolding.quantity - allocatedQuantity);
      const holdingPnl = participantView ? personalHolding?.floatingPnl : ownerHolding?.floatingPnl;
      const holdingPnlTone = Number(holdingPnl || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
      const positionNumber = String(holding.positionNumber).padStart(2, "0");
      const lotId = Number(holding.lot.id);
      const positionElapsedDays = daysSinceBeijingDate(holding.lot.openedAt);
      const hasRemainingLotQuantity = Number(holding.lot.quantity || 0) > 0;
      const exchangeLabel = holding.nativeCurrency === 'USD' ? holding.exchange : null;
      const lotNote = resolveLotNote(holding.lot, holding.symbol, holding.nativeUnitCost);
      // 管理员默认只看每个持仓编号的核心行情；成员保持原有完整只读页。
      const isAdminLotExpanded = !canEdit || expandedAdminLotIds.has(lotId);
      // 普通成员的行情与“我的持仓”均固定四列一行；管理员仍保留小屏两列的响应式排列。
      const responsiveMetricGridClass = participantView ? 'grid grid-cols-4' : 'grid grid-cols-2 sm:grid-cols-4';
      // 成员端把四项市场行情压成一行，避免每张持仓卡被两行指标拉长；
      // 管理员展开单笔持仓时也固定四列，买入价、当前价、当前涨跌与涨跌幅同一行展示。
      const quoteMetricGridClass = 'grid grid-cols-4';
      const quoteMetricCellClass = participantView ? 'flex min-w-0 flex-col items-center justify-center px-0.5 py-2.5 text-center' : 'min-w-0 px-1.5 py-2.5 text-center';
      const quoteMetricLabelClass = participantView ? 'order-last mt-1 whitespace-nowrap text-[9px] leading-4 text-gray-400' : 'whitespace-nowrap text-[11px] text-gray-400';
      const quoteMetricValueClass = participantView ? 'whitespace-nowrap text-[13px] leading-5 font-semibold tracking-tight tabular-nums' : 'mt-0.5 whitespace-nowrap text-[11px] leading-4 font-medium';
      const toggleAdminLotExpanded = () => setExpandedAdminLotIds((previous) => {
        return previous.has(lotId) ? new Set<number>() : new Set<number>([lotId]);
      });
      // 管理员也是成员时，当前持仓同样要同时展示“账户整体”和“我的份额”。
      // 个人部分直接使用该持仓编号的真实获配记录，不能按账户金额反推。
      const myHoldingQuantity = Number(myAllocation?.quantity || 0);
      const myNativeEntryPrice = Number(myAllocation?.entryPrice || 0);
      const myHoldingEntryPrice = holding.nativeCurrency === 'USDT' ? toCny(myNativeEntryPrice, holding.nativeCurrency) : toCny(myNativeEntryPrice, holding.nativeCurrency) ?? 0;
      const myNativeMarketValue = holding.nativeMarketPrice === null || holding.nativeMarketPrice === undefined
        ? null
        : myHoldingQuantity * Number(holding.nativeMarketPrice);
      const myHoldingMarketValue = toCny(myNativeMarketValue, holding.nativeCurrency);
      const myNativeFloatingPnl = myAllocation?.floatingPnl === null || myAllocation?.floatingPnl === undefined
        ? (holding.nativeMarketPrice === null || holding.nativeMarketPrice === undefined
          ? null
          : (myNativeEntryPrice - Number(holding.nativeMarketPrice)) * myHoldingQuantity)
        : Number(myAllocation.floatingPnl);
      const myHoldingFloatingPnl = toCny(myNativeFloatingPnl, holding.nativeCurrency);
      const myHoldingPnlTone = Number(myHoldingFloatingPnl || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
      const myHoldingSharePercent = allocationPercent(myHoldingQuantity);
      const adminPersonalHoldingBlock = !participantView && canEdit && !hideAdminPersonal && myAllocation ? (
        <div className="border-t border-[#E6E6E6] bg-[#FFF9F7]">
          <div className="flex items-center justify-between gap-2 border-b border-[#E6E6E6] px-2.5 py-1.5">
            <span className="font-semibold text-[#8F1D1D]">我的持仓</span>
            <span className="whitespace-nowrap text-[10px] text-gray-500">{formatQuantity(myHoldingQuantity)} {portfolioQuantityUnit(holding.symbol)} · 占本批 {myHoldingSharePercent.toFixed(2)}%</span>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-[#E6E6E6] px-2.5 py-1.5">
            <span className="whitespace-nowrap text-[10px] text-gray-400">{formatQuoteUpdate(holding.quoteUpdatedAt)}</span>
            <div className="shrink-0 text-right text-[10px] text-gray-500">
              <span>所需保证金</span>
              <CnyUsdValue
                value={myHoldingMarketValue === null ? null : myHoldingMarketValue * 0.2}
                nativeCurrency={holding.nativeCurrency}
                usdValue={myNativeMarketValue === null ? null : myNativeMarketValue * 0.2}
                mainClassName="font-semibold text-gray-500"
                subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400"
              />
            </div>
          </div>
          <div className="grid grid-cols-4">
            <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-2 text-center">
              <div className="whitespace-nowrap text-[10px] text-gray-400">我的买入价</div>
              <CnyUsdValue value={myHoldingEntryPrice} nativeCurrency={holding.nativeCurrency} usdValue={myNativeEntryPrice} mainClassName="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" />
            </div>
            <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-2 text-center">
              <div className="whitespace-nowrap text-[10px] text-gray-400">持仓数量</div>
              <div className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]">{formatQuantity(myHoldingQuantity)} {portfolioQuantityUnit(holding.symbol)}</div>
            </div>
            <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-2 text-center">
              <div className="whitespace-nowrap text-[10px] text-gray-400">持仓价值</div>
              <CnyUsdValue value={myHoldingMarketValue} nativeCurrency={holding.nativeCurrency} usdValue={myNativeMarketValue} mainClassName="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" />
            </div>
            <div className="min-w-0 px-1 py-2 text-center">
              <div className="whitespace-nowrap text-[10px] text-gray-400">浮动盈亏</div>
              <CnyUsdValue value={myHoldingFloatingPnl} nativeCurrency={holding.nativeCurrency} usdValue={myNativeFloatingPnl} signed mainClassName={`mt-0.5 whitespace-nowrap text-[11px] font-medium ${myHoldingPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${myHoldingPnlTone}`} />
            </div>
          </div>
        </div>
      ) : null;
      return <div key={`${holding.symbol}-${holding.lot.id}`} className={!participantView && canEdit ? `relative overflow-hidden text-xs ${holdingIndex > 0 ? 'border-t-[8px] border-[#F2F2F2]' : ''}` : "relative overflow-hidden rounded-[3px] border border-[#D9D9D9] bg-white text-xs"}>
          <div className={`border-b border-[#E6E6E6] px-2.5 py-2 ${participantView ? 'bg-[#F0F5F9]' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span aria-label={`持仓编号 ${positionNumber}`} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#EDB6B6] text-[9px] font-bold leading-none text-[#9F1D1D]" style={{ background: "radial-gradient(circle at 31% 24%, #FFFFFF 0%, #FFFFFF 12%, #FFF7F7 13%, #FFD8D8 48%, #F09D9D 74%, #B71C1C 100%)", boxShadow: "inset 1px 1px 2px rgba(255,255,255,.95), inset -2px -2px 3px rgba(125,20,20,.42), 0 2px 3px rgba(77,12,12,.30)" }}>{positionNumber}</span>
                <div className={participantView ? 'min-w-0 flex-1' : 'min-w-0'}>
                  <div className={`flex min-w-0 items-baseline gap-x-1.5 ${participantView ? 'flex-nowrap' : 'flex-wrap'}`}><span className={`font-semibold leading-5 text-[#222222] ${participantView ? 'min-w-0 truncate' : ''}`} title={holding.stockName}>{holding.stockName}</span><span className="shrink-0 whitespace-nowrap font-normal text-gray-400">{participantView ? portfolioDisplaySymbol(holding.symbol).replace(/\.(SH|SZ|BJ)$/i, '') : portfolioDisplaySymbol(holding.symbol)}</span>{participantView && <span className="ml-auto shrink-0 whitespace-nowrap text-[9px] leading-4 text-gray-400" title={`开仓于 ${formatDateTime(holding.lot.openedAt)}`}>{formatDateTime(holding.lot.openedAt).split(' ')[0].replace(/^\d{4}-/, '')}{positionElapsedDays === null ? '' : ` · ${positionElapsedDays}天`}</span>}{!participantView && exchangeLabel && <span className="shrink-0 rounded bg-[#EAF2FF] px-1 py-0.5 text-[9px] font-medium leading-4 text-[#1565C0]">{exchangeLabel}</span>}</div>
                  {!participantView && <div className="mt-0.5 whitespace-nowrap text-[10px] leading-4 text-gray-400">仓位开始 {formatDateTime(holding.lot.openedAt).split(" ")[0]}{positionElapsedDays === null ? "" : ` · 至今 ${positionElapsedDays} 天`}</div>}
                </div>
              </div>
              {canEdit && !participantView && <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-1">{ledgerId === 37 && <button type="button" onClick={() => openBuyEdit(holding)} aria-label={`修改买入持仓编号 ${positionNumber} ${holding.stockName}`} className="min-h-7 text-[#C62828]">修改</button>}{ledgerId === 37 && hasRemainingLotQuantity && <button type="button" onClick={() => openStockAllocation(lotId)} aria-label={`分配持仓编号 ${positionNumber} ${holding.stockName}`} className="rounded border border-[#C62828] px-1.5 py-0.5 font-medium text-[#C62828]">分配</button>}<button type="button" onClick={() => setSelectedPosition(holding.position)} className="text-[#C62828]">审计</button>{hasRemainingLotQuantity && <button type="button" onClick={() => openTrade("sell", lotId)} className="text-[#C62828]">卖出</button>}{isAdminLotExpanded && <button type="button" aria-label={`收起持仓编号 ${positionNumber}`} title="收起详情" onClick={toggleAdminLotExpanded} className="flex h-6 w-6 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100"><ChevronUp size={15} /></button>}</div>}
            </div>
          </div>
          {!participantView && canEdit && !isAdminLotExpanded && (
            <>
              <div className="border-t border-[#E8EEF1] bg-[#F8FAFB] px-2.5 py-1 text-[10px] font-medium text-gray-500">账户整体持仓</div>
              <div className="grid grid-cols-3 border-t border-[#E8EEF1] bg-[#F8FAFB] text-center text-[9px] tabular-nums">
                <div className="min-w-0 border-b border-r border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>持仓</div><div className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700">{formatQuantity(ownerHolding.quantity)} {portfolioQuantityUnit(holding.symbol)}</div></div>
                <div className="min-w-0 border-b border-r border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>开仓价</div><CnyUsdValue value={holding.lot.unitCost} nativeCurrency={holding.nativeCurrency} usdValue={holding.nativeUnitCost} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                <div className="min-w-0 border-b border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>持仓成本</div><CnyUsdValue value={ownerHolding.costValue} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeCostValue} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                <div className="min-w-0 border-b border-r border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>当前市值</div><CnyUsdValue value={ownerHolding.marketValue} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeMarketValue} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                <div className="min-w-0 border-b border-r border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>当前价格</div><CnyUsdValue value={holding.marketPrice} nativeCurrency={holding.nativeCurrency} usdValue={holding.nativeMarketPrice} mainClassName="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                <div className="min-w-0 border-b border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>盈亏</div><CnyUsdValue value={ownerHolding.floatingPnl} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeFloatingPnl} signed mainClassName={`mt-0.5 whitespace-nowrap text-[10px] font-semibold ${holdingPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${holdingPnlTone}`} /></div>
                <div className="min-w-0 border-r border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>已分配</div><div className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700">{formatQuantity(allocatedQuantity)} {portfolioQuantityUnit(holding.symbol)}</div></div>
                <div className="min-w-0 border-r border-[#E8EEF1] px-1 py-1.5 text-gray-500"><div>剩余可分配</div><div className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700">{formatQuantity(remainingForAllocation)} {portfolioQuantityUnit(holding.symbol)}</div></div>
                <div className="min-w-0 px-1 py-1.5 text-gray-500"><div>成员</div><div className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-gray-700">{sortedAllocations.length} 人</div></div>
              </div>
              {adminPersonalHoldingBlock}
            </>
          )}
          {(participantView || isAdminLotExpanded) && <>
          <div className={`${quoteMetricGridClass} ${participantView ? 'bg-[#F0F5F9]' : ''}`}>
            <div className={`${quoteMetricCellClass} border-r border-[#E6E6E6]`}><div className={quoteMetricLabelClass}>买入价</div><CnyUsdValue value={holding.lot.unitCost} nativeCurrency={holding.nativeCurrency} usdValue={holding.nativeUnitCost} currencyAfter={participantView} mainClassName={`${quoteMetricValueClass} text-[#222222]`} subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
            <div className={`${quoteMetricCellClass} border-r border-[#E6E6E6]`}><div className={quoteMetricLabelClass}>当前价</div><CnyUsdValue value={holding.marketPrice} nativeCurrency={holding.nativeCurrency} usdValue={holding.nativeMarketPrice} currencyAfter={participantView} mainClassName={`${quoteMetricValueClass} text-[#222222]`} subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
            <div className={`${quoteMetricCellClass} border-r border-[#E6E6E6]`}><div className={quoteMetricLabelClass}>当前涨跌</div><CnyUsdValue value={holding.priceChange} nativeCurrency={holding.nativeCurrency} usdValue={holding.nativePriceChange} signed currencyAfter={participantView} mainClassName={`${quoteMetricValueClass} ${changeTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${changeTone}`} /></div>
            <div className={quoteMetricCellClass}><div className={quoteMetricLabelClass}>涨跌幅{participantView && <span className="ml-0.5 text-[8px] font-normal">%</span>}</div><div className={`${quoteMetricValueClass} ${changeTone}`}>{holding.priceChangePercent === null ? "—" : `${holding.priceChangePercent >= 0 ? "+" : ""}${(holding.priceChangePercent * 100).toFixed(2)}${participantView ? '' : '%'}`}</div></div>
          </div>
          {participantView ? (
            personalHolding && <div className="border-t border-[#D9D9D9] bg-[#FFF6EF]">
              <div className="flex items-center justify-between gap-3 border-b border-[#E6E6E6] px-2.5 py-2">
                <span className="font-semibold text-[#222222]">我的配额</span><StockQuoteUpdateIndicator updatedAt={holding.quoteUpdatedAt} currency={holding.nativeCurrency} text={formatCompactQuoteUpdate(holding.quoteUpdatedAt)} title={formatQuoteUpdate(holding.quoteUpdatedAt)} />
              </div>
              <div className={responsiveMetricGridClass}>
                <div className={`${quoteMetricCellClass} border-r border-[#E6E6E6]`}><CnyUsdValue value={personalHolding.entryPrice} nativeCurrency={holding.nativeCurrency} usdValue={personalHolding.nativeEntryPrice} currencyAfter mainClassName={`${quoteMetricValueClass} text-[#222222]`} subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /><div className={quoteMetricLabelClass}>我的买入价</div></div>
                <div className={`${quoteMetricCellClass} border-r border-[#E6E6E6]`}><div className={`${quoteMetricValueClass} text-[#222222]`}>{formatQuantity(personalHolding.quantity)} <span className="text-[9px] font-normal text-gray-400">股</span></div><div className={quoteMetricLabelClass}>持仓数量</div></div>
                <div className={`${quoteMetricCellClass} border-r border-[#E6E6E6]`}><CnyUsdValue value={personalHolding.marketValue} nativeCurrency={holding.nativeCurrency} usdValue={personalHolding.nativeMarketValue} smallDecimals currencyAfter mainClassName={`${quoteMetricValueClass} text-[#222222]`} subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /><div className={quoteMetricLabelClass}>持仓价值</div></div>
                <div className={quoteMetricCellClass}><CnyUsdValue value={personalHolding.floatingPnl} nativeCurrency={holding.nativeCurrency} usdValue={personalHolding.nativeFloatingPnl} signed smallDecimals currencyAfter mainClassName={`${quoteMetricValueClass} ${holdingPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${holdingPnlTone}`} /><button type="button" onClick={() => setShowPnlFormula(true)} className={`${quoteMetricLabelClass} border-b border-dashed border-gray-400 pb-px hover:border-[#C62828] hover:text-[#C62828]`} aria-label={`查看持仓编号 ${positionNumber} 的浮动盈亏计算公式`}>浮动盈亏</button></div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 border-t border-[#E6E6E6]">
                <div className="min-w-0 border-r border-[#E6E6E6] px-1.5 py-2.5 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">持仓数量</div><div className="mt-0.5 whitespace-nowrap text-[11px] leading-4 font-medium text-[#222222]">{formatQuantity(ownerHolding.quantity)} {portfolioQuantityUnit(holding.symbol)}</div></div>
                <div className="min-w-0 border-r border-[#E6E6E6] px-1.5 py-2.5 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">持仓成本</div><CnyUsdValue value={ownerHolding.costValue} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeCostValue} mainClassName="mt-0.5 whitespace-nowrap text-[11px] leading-4 font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                <div className="min-w-0 border-r border-[#E6E6E6] px-1.5 py-2.5 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">持仓价值</div><CnyUsdValue value={ownerHolding.marketValue} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeMarketValue} mainClassName="mt-0.5 whitespace-nowrap text-[11px] leading-4 font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                <div className="min-w-0 px-1.5 py-2.5 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">浮动盈亏</div><CnyUsdValue value={ownerHolding.floatingPnl} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeFloatingPnl} signed mainClassName={`mt-0.5 whitespace-nowrap text-[11px] leading-4 font-medium ${holdingPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${holdingPnlTone}`} /></div>
              </div>
              {canEdit && <div className="border-t border-[#D9D9D9] bg-[#FFFDFC]">
                <div className="grid grid-cols-4 border-b border-[#E6E6E6]">
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-2 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">已分配</div><div className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]">{formatQuantity(allocatedQuantity)} {portfolioQuantityUnit(holding.symbol)}</div></div>
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-2 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">剩余可分配</div><div className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]">{formatQuantity(remainingForAllocation)} {portfolioQuantityUnit(holding.symbol)}</div></div>
                  <div className="min-w-0 border-r border-[#E6E6E6] px-1 py-2 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">所需保证金</div><CnyUsdValue value={ownerHolding.marketValue === null ? null : ownerHolding.marketValue * 0.2} nativeCurrency={holding.nativeCurrency} usdValue={ownerHolding.nativeMarketValue === null ? null : ownerHolding.nativeMarketValue * 0.2} mainClassName="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#C62828]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div>
                  <div className="min-w-0 px-1 py-2 text-center"><div className="whitespace-nowrap text-[11px] text-gray-400">分配人数</div><div className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]">{sortedAllocations.length} 人</div></div>
                </div>
                {allocationMatrixQuery.isLoading ? <div className="px-2.5 py-3 text-[11px] text-gray-400">正在载入成员份额…</div> : <div className="divide-y divide-[#EEE8E4]">
                  <div className="bg-[#FFF9F7] px-2.5 py-1.5 text-[11px] text-gray-500">成员份额（按当前数量由多到少）</div>
                  {sortedAllocations.map((allocation) => {
                    const isMine = !hideAdminPersonal && allocation.userId === viewerUserId;
                    const allocationNativeCost = allocation.quantity * Number(allocation.entryPrice || 0);
                    const allocationCost = toCny(allocationNativeCost, holding.nativeCurrency);
                    const allocationNativePnl = allocation.floatingPnl === null || allocation.floatingPnl === undefined ? null : Number(allocation.floatingPnl);
                    const allocationPnl = toCny(allocationNativePnl, holding.nativeCurrency);
                    const allocationPnlTone = Number(allocationPnl || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]";
                    return <div key={allocation.id} className={`flex items-start justify-between gap-3 px-2.5 py-2 ${isMine ? "bg-[#FFF6F4]" : ""}`}>
                      <span className={`min-w-0 truncate pt-0.5 ${isMine ? "font-medium text-[#C62828]" : "text-[#333333]"}`}>{allocation.memberName}{isMine && <span className="ml-1 text-[10px]">（我）</span>}</span>
                      <div className="shrink-0 text-right"><div className="whitespace-nowrap text-[11px]"><b className="font-medium text-[#222222]">{formatQuantity(allocation.quantity)} {portfolioQuantityUnit(holding.symbol)}</b><span className="mx-1 text-gray-500">·</span><span className="text-gray-500">{allocationPercent(allocation.quantity).toFixed(0)}%</span></div><div className="mt-0.5 text-[10px] text-gray-500">持仓成本<CnyUsdValue value={allocationCost} nativeCurrency={holding.nativeCurrency} usdValue={allocationNativeCost} mainClassName="mt-0.5 whitespace-nowrap text-[11px] font-medium text-[#222222]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-gray-400" /></div><div className="mt-1 text-[10px] text-gray-500">本批浮动盈亏<CnyUsdValue value={allocationPnl} nativeCurrency={holding.nativeCurrency} usdValue={allocationNativePnl} signed mainClassName={`mt-0.5 whitespace-nowrap text-[11px] font-medium ${allocationPnlTone}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${allocationPnlTone}`} /></div></div>
                    </div>;
                  })}
                  {sortedAllocations.length === 0 && <div className="px-2.5 py-2 text-[11px] text-gray-400">当前尚未给任何成员分配本批次</div>}
                  {!hideAdminPersonal && !myAllocation && <div className="px-2.5 py-2 text-[11px] text-gray-400">我的份额：0 {portfolioQuantityUnit(holding.symbol)}（0%）</div>}
                </div>}
              </div>}
            </>
          )}

          </>}
          {!participantView && canEdit && <div className="border-t border-[#E6E6E6] bg-white">
            {renderAdminLotNote(lotId, lotNote)}
            <div className="flex items-center justify-between gap-3 border-t border-[#E6E6E6] px-2.5 py-1.5"><div className="min-w-0 text-[11px] leading-4 text-gray-400"><span>买入</span><span className="ml-1 font-medium text-[#555555]">{formatDateTime(holding.lot.openedAt)}</span></div><button type="button" aria-label={isAdminLotExpanded ? `收起持仓编号 ${positionNumber}` : `展开持仓编号 ${positionNumber}`} title={isAdminLotExpanded ? '收起详情' : '展开详情'} onClick={toggleAdminLotExpanded} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100"><ChevronDown size={15} className="transition-transform" style={{ transform: isAdminLotExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }} /></button></div>
          </div>}
          {snapshotStamp && <div aria-label={snapshotStamp} className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"><div className="flex -rotate-12 flex-col items-center justify-center rounded-xl border-2 border-[#2586B8]/20 bg-[#E8F6FC]/5 px-4 py-2 text-center text-[#2378A7]/20 opacity-[0.55]"><BadgeCheck className="h-6 w-6" strokeWidth={1.8} /><span className="mt-0.5 text-xs font-bold tracking-[0.14em]">盘尾已结算</span><span className="mt-0.5 text-[9px] font-medium tracking-wide">{snapshotStamp}</span></div></div>}
      </div>;
    })}</div>;
  };

  const renderSoldLots = () => {
    if (soldLots.length === 0) return null;
    if (participantView) {
      const pageSize = 10;
      const pageCount = Math.max(1, Math.ceil(soldLots.length / pageSize));
      const currentPage = Math.min(pageCount, Math.max(1, memberClosedPage));
      const visibleSoldLots = soldLots.slice((currentPage - 1) * pageSize, currentPage * pageSize);
      const closedTableGrid = 'grid grid-cols-[64px_minmax(0,1fr)_110px] items-center gap-2 px-2';
      return <section className="overflow-hidden rounded-xl border border-[#F2D6D6] bg-white shadow-sm">
        <div data-member-sold-title className="flex w-full items-center justify-between gap-2 bg-[#FFF8F8] px-3 py-2 text-left">
          <span className="whitespace-nowrap text-sm font-semibold text-[#8F1D1D]">已结束<span className="text-[10px] font-normal tabular-nums text-[#A8968B]">（{soldLots.length}笔）</span></span>
          <span className={`whitespace-nowrap text-[10px] font-semibold ${(memberClosedLotsSummary?.realizedPnl || 0) >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]'}`}>{signedMoney(memberClosedLotsSummary?.realizedPnl ?? null, 'CNY')}</span>
        </div>
        <div data-member-sold-header className={`${closedTableGrid} border-t border-[#F3E2E2] bg-[#FFF9F5] py-1 text-[9px] leading-4 text-[#A8968B]`}>
          <span className="whitespace-nowrap">平仓日期</span><span>股票</span><span className="pr-4 text-right">涨跌</span>
        </div>
        <div className="divide-y divide-[#F0E3E3] border-t border-[#F3E2E2]">
          {visibleSoldLots.map((lot: any, index: number) => {
            const currency = instrumentCurrency(lot.symbol);
            const realizedPnl = Number(lot.realizedPnl || 0);
            const profitTone = realizedPnl >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]';
            const unit = portfolioQuotePrefix(currency);
            // 百分比只由这笔冻结的个人收益与对应买入市值计算，不取当前价或标签总盘。
            const closedCostValue = lot.buyValue == null ? null : Number(lot.buyValue);
            const closedRealizedPnl = lot.realizedPnl == null ? null : Number(lot.realizedPnl);
            const closedPnlPercent = closedRealizedPnl === null || !Number.isFinite(closedRealizedPnl) || closedCostValue === null || !Number.isFinite(closedCostValue) || closedCostValue <= 0 ? null : closedRealizedPnl / closedCostValue * 100;
            const personalBuyDate = lot.startDate || lot.openedAt;
            const holdingDays = memberClosedHoldingDays(personalBuyDate, lot.soldAt);
            const soldDate = formatDateTime(lot.soldAt).split(' ')[0];
            return <details key={`member-sold-${currentPage}-${lot.participationId || lot.lotId || index}-${lot.symbol}-${lot.soldAt || 'unknown'}-${index}`} data-member-sold className="group/member-sold overflow-hidden bg-white text-xs">
              <summary aria-label={`${lot.stockName} 已平仓详情`} className={`${closedTableGrid} min-h-9 cursor-pointer list-none py-0.5 [&::-webkit-details-marker]:hidden`}>
                <span data-closed-cell="date" className="flex min-w-0 flex-col leading-4">
                  <span data-closed-date className="whitespace-nowrap text-[9px] tabular-nums text-gray-500" title={`平仓于 ${formatDateTime(lot.soldAt)}`}>{formatMonthDay(soldDate)}</span>
                  <span data-closed-days className="whitespace-nowrap text-[9px] tabular-nums text-gray-400" title="持有自然日，含本人买入日与平仓日">{holdingDays === null ? '—' : `${holdingDays}天`}</span>
                </span>
                <span data-closed-cell="stock" className="flex min-w-0 flex-col leading-4">
                  <span data-closed-stock className="min-w-0 truncate text-[10px] font-semibold text-[#222222]" title={lot.stockName}>{lot.stockName}</span>
                  <span data-closed-code className="min-w-0 truncate text-[9px] tabular-nums text-gray-400" title={portfolioDisplaySymbol(lot.symbol)}>{portfolioDisplaySymbol(lot.symbol)}</span>
                </span>
                <span data-closed-cell="pnl" className="flex min-w-0 items-center justify-end gap-1">
                  <span className="flex min-w-0 flex-col text-right leading-4">
                    <span data-closed-pnl className={`whitespace-nowrap text-[10px] font-semibold tabular-nums ${profitTone}`}>{signedMoney(realizedPnl, currency)}</span>
                    <span data-closed-percent className={`whitespace-nowrap text-[9px] tabular-nums ${closedPnlPercent === null ? 'text-gray-400' : profitTone}`} title="个人已实现收益 ÷ 本笔买入市值">{closedPnlPercent === null ? '—' : `${closedPnlPercent > 0 ? '+' : ''}${closedPnlPercent.toFixed(2)}%`}</span>
                  </span>
                  <ChevronDown size={12} className="shrink-0 text-[#B59A90] transition-transform group-open/member-sold:rotate-180" />
                </span>
              </summary>
              <div className="border-t border-[#F2E1E1] bg-[#FFFCFA]">
              <div className="min-w-0 break-words px-2.5 py-1.5 text-[10px] text-gray-500">{lot.stockName} · {portfolioDisplaySymbol(lot.symbol)}</div>
              <div data-closed-detail-grid className="grid grid-cols-3 border-t border-[#F2E1E1] text-center">{[
                { id: 'buy-price', label: '买入价', date: memberClosedHoldingDays(personalBuyDate, personalBuyDate) === null ? '—' : formatMonthDay(formatDateTime(personalBuyDate).split(' ')[0]), text: money(Number(lot.unitCost || 0), 2, currency).replace(unit, ''), unit, tone: 'text-[#222222]' },
                { id: 'buy-value', label: '买入市值', text: money(Number(lot.buyValue || 0), 2, currency).replace(unit, ''), unit, tone: 'text-[#222222]' },
                { id: 'buy-quantity', label: '股数', text: formatQuantity(Number(lot.soldQuantity || 0)), unit: portfolioQuantityUnit(lot.symbol), tone: 'text-[#222222]' },
                { id: 'sell-price', label: '平仓价', date: memberClosedHoldingDays(lot.soldAt, lot.soldAt) === null ? '—' : formatMonthDay(soldDate), text: money(lot.sellPrice === null ? null : Number(lot.sellPrice), 2, currency).replace(unit, ''), unit, tone: 'text-[#222222]' },
                { id: 'sell-value', label: '平仓市值', text: money(Number(lot.sellValue || 0), 2, currency).replace(unit, ''), unit, tone: 'text-[#222222]' },
                { id: 'realized-pnl', label: '收益', text: signedMoney(realizedPnl, currency).replace(unit, ''), unit, tone: profitTone },
              ].map((metric, index) => <div key={metric.id} data-closed-detail-cell={metric.id} className={`min-w-0 px-1 py-1.5 ${index % 3 !== 2 ? 'border-r border-[#F2E1E1]' : ''} ${index < 3 ? 'border-b border-[#F2E1E1]' : ''}`}><div className={`break-words text-[12px] font-semibold tracking-tight tabular-nums ${metric.tone}`}>{metric.text}</div><div className="mt-0.5 whitespace-nowrap text-[9px] text-gray-400">{metric.label}<span className="ml-0.5 text-[8px]">{metric.unit}</span>{metric.date && <span data-closed-detail-date={metric.id} className="ml-1 text-[8px] tabular-nums">{metric.date}</span>}</div></div>)}</div>
              </div>
            </details>;
          })}
        </div>
        {pageCount > 1 && <nav aria-label="已结束分页" className="flex items-center justify-between gap-2 border-t border-[#F3E2E2] bg-[#FFF9F5] px-2 py-1.5 text-[10px]">
          <span aria-live="polite" className="whitespace-nowrap tabular-nums text-[#A8968B]">{currentPage} / {pageCount} 页 · 共 {soldLots.length} 笔</span>
          <span className="flex gap-1.5"><button type="button" aria-label="已结束上一页" disabled={currentPage <= 1} onClick={() => setMemberClosedPage(Math.max(1, currentPage - 1))} className="min-h-8 rounded-md border border-[#ECD7CC] bg-white px-2.5 text-[#8F3028] disabled:opacity-35">上一页</button><button type="button" aria-label="已结束下一页" disabled={currentPage >= pageCount} onClick={() => setMemberClosedPage(Math.min(pageCount, currentPage + 1))} className="min-h-8 rounded-md border border-[#ECD7CC] bg-white px-2.5 text-[#8F3028] disabled:opacity-35">下一页</button></span>
        </nav>}
      </section>;
    }
    return <section className="overflow-hidden rounded-xl border border-[#F2D6D6] bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-[#F3E2E2] bg-[#FFF8F8] px-3 py-2.5">
        <div><div className="text-sm font-semibold text-[#8F1D1D]">已卖出</div><div className="mt-0.5 text-[10px] text-[#A06B6B]">成交价格、时间和净盈亏均固定为卖出当时的记录</div></div>
        <span className="rounded-full border border-[#EDC5C5] bg-white px-2 py-0.5 text-[10px] font-medium text-[#9F1D1D]">{soldLots.length} 笔</span>
      </div>
      {adminOwnClosedLotsSummary && <div className="flex items-center justify-between gap-2 border-b border-[#F3E2E2] bg-[#FFFDFC] px-3 py-2 text-[11px]"><span className="font-semibold text-[#8F1D1D]">我的已平仓</span><span className="min-w-0 truncate text-right text-gray-500">{adminOwnClosedLotsSummary.count} 笔 · 累计平仓收益 <b className={adminOwnClosedLotsSummary.realizedPnl === null ? 'font-semibold text-gray-400' : adminOwnClosedLotsSummary.realizedPnl >= 0 ? 'font-semibold text-[#C62828]' : 'font-semibold text-[#2E7D32]'}>{signedMoney(adminOwnClosedLotsSummary.realizedPnl, 'CNY')}</b></span></div>}
      <div className="divide-y divide-[#F0E3E3]">
        {soldLots.map((lot: any) => {
          const currency = instrumentCurrency(lot.symbol);
          const accountNetProfit = Number(lot.accountNetProfit || 0);
          const profitTone = accountNetProfit >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]';
          const myClosedRows = adminOwnClosedLotsByLotId.get(Number(lot.lotId)) || [];
          const mySoldQuantity = myClosedRows.reduce((total, row) => total + Number(row.soldQuantity || 0), 0);
          const mySharePercent = Number(lot.soldQuantity || 0) > 0 ? (mySoldQuantity / Number(lot.soldQuantity || 0)) * 100 : 0;
          return <div key={`sold-${lot.lotId}-${lot.sellEventId}`} className="relative overflow-hidden bg-[#FFFDFD] text-xs">
            <div className="relative z-10 border-b border-[#F2E1E1] px-3 py-2.5">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="min-w-0"><div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5"><span className="font-semibold text-[#222222]">{lot.stockName}</span><span className="text-[11px] text-gray-400">{portfolioDisplaySymbol(lot.symbol)}</span><span className="rounded border border-[#F0C9C9] bg-[#FFF4F4] px-1 py-0.5 text-[9px] font-medium text-[#B42323]">已卖出</span></div><div className="mt-1 text-[10px] text-gray-500">卖出于 {formatDateTime(lot.soldAt)}</div></div>
                {canEdit && <button type="button" onClick={() => openSoldSaleEdit(lot)} className="shrink-0 text-[11px] text-[#1565C0] underline underline-offset-2">修改</button>}
              </div>
            </div>
            <div className="relative z-10 grid grid-cols-3 border-b border-[#F2E1E1] text-center">
              <div className="min-w-0 border-r border-[#F2E1E1] px-1 py-2"><div className="text-[10px] text-gray-400">卖出数量</div><div className="mt-0.5 break-all text-[11px] font-medium text-[#222222]">{formatQuantity(Number(lot.soldQuantity || 0))} {portfolioQuantityUnit(lot.symbol)}</div></div>
              <div className="min-w-0 border-r border-[#F2E1E1] px-1 py-2"><div className="text-[10px] text-gray-400">买入价</div><div className="mt-0.5 break-all text-[11px] font-medium text-[#222222]">{money(Number(lot.unitCost || 0), 2, currency)}</div></div>
              <div className="min-w-0 px-1 py-2"><div className="text-[10px] text-gray-400">卖出价</div><div className="mt-0.5 break-all text-[11px] font-medium text-[#222222]">{money(Number(lot.sellPrice || 0), 2, currency)}</div></div>
            </div>
            <div className="relative z-10 grid grid-cols-3 border-b border-[#F2E1E1] text-center">
              <div className="min-w-0 border-r border-[#F2E1E1] px-1 py-2"><div className="text-[10px] text-gray-400">买入金额</div><div className="mt-0.5 break-all text-[11px] font-medium text-[#222222]">{money(Number(lot.buyValue || 0), 2, currency)}</div></div>
              <div className="min-w-0 border-r border-[#F2E1E1] px-1 py-2"><div className="text-[10px] text-gray-400">卖出金额</div><div className="mt-0.5 break-all text-[11px] font-medium text-[#222222]">{money(Number(lot.sellValue || 0), 2, currency)}</div></div>
              <div className="min-w-0 px-1 py-2"><div className="text-[10px] text-gray-400">双边手续费</div><div className="mt-0.5 break-all text-[11px] font-medium text-[#222222]">{money(Number(lot.buyFee || 0) + Number(lot.sellFee || 0), 2, currency)}</div></div>
            </div>
            <div className="relative z-10 flex items-center justify-between gap-2 px-3 py-2"><span className="text-[11px] text-gray-500">账户净盈亏</span><b className={`text-sm ${profitTone}`}>{signedMoney(accountNetProfit, currency)}</b></div>
            {myClosedRows.length > 0 && <div className="relative z-10 border-t border-[#F2E1E1] bg-[#FFF9F7]">
              <div className="flex items-center justify-between gap-2 border-b border-[#F2E1E1] px-3 py-1.5"><span className="font-semibold text-[#8F1D1D]">我的平仓</span><span className="whitespace-nowrap text-[10px] text-gray-500">{formatQuantity(mySoldQuantity)} {portfolioQuantityUnit(lot.symbol)} · 占本笔 {mySharePercent.toFixed(2)}%</span></div>
              {myClosedRows.map((myLot: any, index: number) => {
                const myRealizedPnl = Number(myLot.realizedPnl || 0);
                const myProfitTone = myRealizedPnl >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]';
                return <div key={`admin-own-sold-${lot.lotId}-${myLot.participationId || index}`} className={index > 0 ? 'border-t border-[#F2E1E1]' : ''}>
                  <div className="grid grid-cols-3 border-b border-[#F2E1E1] text-center"><div className="flex min-w-0 items-center justify-center gap-1 border-r border-[#F2E1E1] px-1 py-1.5"><span className="shrink-0 text-[10px] text-gray-400">我的买入价</span><span className="truncate text-[11px] font-medium text-[#222222]">{money(Number(myLot.unitCost || 0), 2, currency)}</span></div><div className="flex min-w-0 items-center justify-center gap-1 border-r border-[#F2E1E1] px-1 py-1.5"><span className="shrink-0 text-[10px] text-gray-400">平仓价</span><span className="truncate text-[11px] font-medium text-[#222222]">{money(myLot.sellPrice === null ? null : Number(myLot.sellPrice), 2, currency)}</span></div><div className="flex min-w-0 items-center justify-center gap-1 px-1 py-1.5"><span className="shrink-0 text-[10px] text-gray-400">已实现</span><span className={`truncate text-[11px] font-semibold ${myProfitTone}`}>{signedMoney(myRealizedPnl, currency)}</span></div></div>
                  <div className="grid grid-cols-2 text-center"><div className="flex min-w-0 items-center justify-center gap-1 border-r border-[#F2E1E1] px-1 py-1.5"><span className="shrink-0 text-[10px] text-gray-400">我的买入市值</span><span className="truncate text-[11px] font-medium text-[#222222]">{money(Number(myLot.buyValue || 0), 2, currency)}</span></div><div className="flex min-w-0 items-center justify-center gap-1 px-1 py-1.5"><span className="shrink-0 text-[10px] text-gray-400">我的平仓市值</span><span className="truncate text-[11px] font-medium text-[#222222]">{money(Number(myLot.sellValue || 0), 2, currency)}</span></div></div>
                </div>;
              })}
            </div>}
            {renderAdminLotNote(Number(lot.lotId), resolveLotNote(lot, lot.symbol))}
            {lot.sellNote && <div className="relative z-10 border-t border-[#F2E1E1] px-3 py-2 text-[11px] text-gray-500">卖出备注：{lot.sellNote}</div>}
            <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"><span className="-rotate-12 rounded-lg border-2 border-[#C62828]/15 px-3 py-1 text-xl font-bold tracking-[0.22em] text-[#C62828]/10">已卖出</span></div>
          </div>;
        })}
      </div>
    </section>;
  };

  return (
    <div className="min-h-screen bg-[#FAF3ED] pb-8">
      <header className={`sticky top-0 z-20 px-4 py-3 shadow-sm ${participantView ? 'bg-white text-[#333333]' : 'bg-[#D32F2F] text-white'}`}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} aria-label="返回" className="inline-flex h-8 w-8 items-center justify-center"><ArrowLeft className="w-5 h-5" /></button>
          {!participantView && <div className="min-w-0 flex-1"><div className="text-base font-semibold truncate">{categoryName}</div><div className="text-[11px] text-white/75">现货账户 · 支持 A 股、美股与数字币·USDT · {canEdit ? "管理员维护" : "只读查看"}</div></div>}
          {canEdit && <button onClick={() => openTrade("buy")} className="rounded-full bg-white text-[#D32F2F] p-2 shadow-sm" aria-label="买入"><Plus className="w-5 h-5" /></button>}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-3 pt-3 space-y-3">
        <section className="overflow-hidden rounded-2xl border border-[#F1E6DE] bg-white shadow-sm">
          <div className={`px-4 py-3 ${participantView && accountFilter === 'observation' ? 'bg-[#8462A8]' : participantView && accountFilter === 'all' ? 'bg-[#426A8C]' : 'bg-[#D32F2F]'}`}>
            <div className="flex items-center justify-between gap-3">
              <div className={`flex min-w-0 items-center gap-2.5 ${participantView ? 'flex-1' : ''}`}>
                {participantView && <Avatar className="h-10 w-10 shrink-0 border-2 border-white/65 shadow-sm"><AvatarImage src={currentUser?.avatar || undefined} alt={currentUser?.name || currentUser?.username || '用户头像'} className="object-cover" /><AvatarFallback className="bg-white/20 text-sm font-semibold text-white">{(currentUser?.name || currentUser?.username || '我').slice(0, 1)}</AvatarFallback></Avatar>}
                <div className="min-w-0"><div className={`${participantView ? 'break-words' : 'truncate'} text-sm font-semibold text-white`}>{accountName}{participantView && accountFilter === 'observation' ? ' · 观察' : <span className={participantView ? 'hidden min-[400px]:inline' : ''}>整体持仓</span>}</div>{!participantView && <div className="mt-0.5 text-[11px] text-white/75">{accountName}全部标的持仓 · 管理员维护视图</div>}</div>
              </div>
              {participantView && renderAccountFilter()}
              {!participantView && <span className="shrink-0 rounded-full bg-white/15 px-2 py-1 text-[10px] text-white">账户总览</span>}
            </div>
            {participantView && accountFilter === 'observation' && <CryptoAwareObservationAccountSummary usdtCnyRate={usdtCnyRate} categoryId={categoryId} usdCnyRate={usdCnyRate} />}
            {participantView && accountFilter === 'all' && <CryptoAwareObservationAccountSummary usdtCnyRate={usdtCnyRate} categoryId={categoryId} usdCnyRate={usdCnyRate} combined actual={actualAccountDisplaySummary} />}
            {showActualAccount && <>
            {(!participantView || accountFilter !== 'all') && <>
            {hasMixedViewCurrencies ? (<div className="mt-2 border-t border-white/20 pt-2">
              <div className="mb-1.5 text-[11px] text-white/70">混合币种持仓按原币种分别汇总，不直接相加</div>
              <div className="grid grid-cols-2 gap-1.5">
                {currencySummaryRows.map((row: any) => {
                  const currency = normalizeCurrency(row.currency);
                  const pnl = row.floatingPnl === null || row.floatingPnl === undefined ? null : Number(row.floatingPnl);
                  return <div key={currency} className="rounded-md bg-black/10 px-2 py-1.5 text-[10px] text-white"><div className="flex items-center justify-between"><span className="font-semibold">{currency === 'USDT' ? 'USDT现货持仓' : currency === 'USD' ? '美元持仓' : '人民币持仓'}</span><span>{row.positionCount || 0} 只</span></div><div className="mt-1 flex justify-between gap-1"><span className="text-white/65">成本</span><b className="truncate">{money(Number(row.costValue || 0), 2, currency)}</b></div><div className="mt-0.5 flex justify-between gap-1"><span className="text-white/65">市值</span><b className="truncate">{money(row.marketValue === null || row.marketValue === undefined ? null : Number(row.marketValue), 2, currency)}</b></div><div className="mt-0.5 flex justify-between gap-1"><span className="text-white/65">浮盈</span><b className={pnl === null ? 'text-white/70' : pnl >= 0 ? 'text-[#FFD6D6]' : 'text-[#BDEDC6]'}>{pnl === null ? '待报价' : signedMoney(pnl, currency)}</b></div></div>;
                })}
              </div>
            </div>) : holdingSummary && <div className="mt-2 border-t border-white/20 pt-2">
              {participantView ? <details data-member-holding-numbers className="group/member-holding-numbers text-[11px]">
                <summary aria-label="当前持仓编号" className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-2 text-white/70 [&::-webkit-details-marker]:hidden"><span>当前持仓编号</span><ChevronDown size={13} className="shrink-0 transition-transform group-open/member-holding-numbers:rotate-180" /></summary>
                <div className="flex flex-wrap justify-start gap-2 pt-2">
                {holdingSummary.positionNumbers.length > 0 ? holdingSummary.positionNumbers.map((positionNumber: string) => {
                  const detail = memberHoldingSummary?.details.find((row: any) => row.positionNumber === positionNumber);
                  const visual = memberHoldingOrbVisual(detail?.nativeFloatingPnl ?? null, detail?.nativePurchaseValue ?? null);
                  const stateLabel = visual.state === 'profit' ? '盈利' : visual.state === 'loss' ? '亏损' : visual.state === 'flat' ? '持平' : '待估值';
                  const stockLabel = detail && portfolioMarket(detail.symbol) === 'US' ? portfolioDisplaySymbol(detail.symbol) : detail?.stockName || '持仓';
                  return <button key={positionNumber} type="button" data-member-holding-orb={positionNumber} data-orb-state={visual.state} data-orb-intensity={visual.intensity.toFixed(4)} aria-label={`持仓编号 ${positionNumber} ${stockLabel} ${stateLabel}，查看详情`} aria-haspopup="dialog" aria-expanded={selectedMemberHoldingLotId === detail?.lotId} disabled={!detail} onClick={() => detail && setSelectedMemberHoldingLotId(detail.lotId)} title={`${stockLabel} · ${stateLabel} · ${percentText(visual.percent)}`} className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/80 text-[10px] font-bold leading-none transition-[background,box-shadow] duration-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#D32F2F]" style={visual.style}>{positionNumber}</button>;
                }) : <span className="font-semibold text-white">—</span>}
                </div>
              </details> : <div className="flex items-center justify-between gap-3 text-[11px]"><span className="shrink-0 text-white/70">当前账户持仓编号</span><div className="flex flex-wrap justify-end gap-1.5">{holdingSummary.positionNumbers.length > 0 ? holdingSummary.positionNumbers.map((positionNumber: string) => <span key={positionNumber} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/80 text-[10px] font-bold leading-none text-[#9F1D1D]" style={{ background: "radial-gradient(circle at 31% 24%, #FFFFFF 0%, #FFFFFF 12%, #FFF7F7 13%, #FFD8D8 48%, #F09D9D 74%, #B71C1C 100%)", boxShadow: "inset 1px 1px 2px rgba(255,255,255,.95), inset -2px -2px 3px rgba(125,20,20,.42), 0 2px 3px rgba(77,12,12,.30)" }}>{positionNumber}</span>) : <span className="font-semibold text-white">—</span>}</div></div>}
              {participantView && <div className="mt-3 overflow-hidden rounded-xl border border-white/70 bg-white/95 text-[10px] shadow-[0_2px_8px_rgba(100,20,20,0.06)]">
                <table className="w-full table-fixed border-collapse text-center">
                  <colgroup><col className="w-[28%]" /><col className="w-[36%]" /><col className="w-[36%]" /></colgroup>
                  <thead className="bg-[#FFF5F1] text-[#9A8980]"><tr className="divide-x divide-[#F2E8E2]"><th className="px-1 py-2 font-normal">状态</th><th className="px-2 py-2 font-normal">初始市值</th><th className="px-2 py-2 font-normal">最新价值</th></tr></thead>
                  <tbody>{[
                  { title: '进行中', count: positionStatusSummary.holdingPositionCount, initialValue: holdingSummary.purchaseValue, latestValue: holdingSummary.marketValue },
                  { title: '已结束', count: positionStatusSummary.completedPositionCount, initialValue: memberClosedLotsSummary?.closedCostValue ?? null, latestValue: memberClosedLotsSummary?.closedMarketValue ?? null, nativeCurrency: memberClosedLotsSummary?.nativeCurrency ?? 'CNY', nativeInitialValue: memberClosedLotsSummary?.nativeCostValue, nativeLatestValue: memberClosedLotsSummary?.nativeSaleValue },
                  ].map(group => <tr key={group.title} className="divide-x divide-[#F2E8E2] border-t border-[#F2E8E2]">
                    <th scope="row" className="whitespace-nowrap bg-[#FFFAF7] px-1 py-2.5 font-semibold text-[#8F3028]">{group.title}<span className="text-[9px] font-normal tabular-nums text-[#A8968B]" aria-label={`${group.count} 笔`}>（{group.count}）</span></th>
                    <td className="px-2 py-2.5"><CnyUsdValue value={group.initialValue} nativeCurrency={group.title === '已结束' ? group.nativeCurrency : tagDisplayNativeCurrency} usdValue={group.title === '已结束' ? group.nativeInitialValue : undefined} frozenHistory={group.title === '已结束'} mainClassName="whitespace-nowrap text-[12px] leading-5 font-semibold tracking-tight tabular-nums text-[#44342E]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-[#A8968B]" /></td>
                    <td className="px-2 py-2.5"><CnyUsdValue value={group.latestValue} nativeCurrency={group.title === '已结束' ? group.nativeCurrency : tagDisplayNativeCurrency} usdValue={group.title === '已结束' ? group.nativeLatestValue : undefined} frozenHistory={group.title === '已结束'} mainClassName="whitespace-nowrap text-[12px] leading-5 font-semibold tracking-tight tabular-nums text-[#44342E]" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-[#A8968B]" /></td>
                  </tr>)}</tbody>
                </table>
                <div className="grid grid-cols-2 divide-x divide-[#F2E8E2] border-t border-[#F2E8E2] bg-[#FFF9F5] text-center">
                  <div className="min-w-0 px-2 py-2.5"><button type="button" onClick={() => setShowPnlFormula(true)} className="border-b border-dashed border-[#C7B5AA] pb-px text-[#9A8980] hover:border-[#C62828] hover:text-[#C62828]" aria-label="查看总计计算公式">总计</button><CnyUsdValue value={displayedTopPnl} nativeCurrency={tagDisplayNativeCurrency} signed mainClassName={`mt-1 whitespace-nowrap text-[12px] leading-5 font-semibold tracking-tight tabular-nums ${displayedTopPnl === null ? "text-gray-500" : displayedTopPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${displayedTopPnl === null ? "text-gray-400" : displayedTopPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`} /></div>
                  <div className="min-w-0 px-2 py-2.5"><div className="text-[#9A8980]">幅度</div><div className={`mt-1 whitespace-nowrap text-[12px] leading-5 font-semibold tracking-tight tabular-nums ${displayedTopPnlPercent === null ? "text-gray-500" : displayedTopPnlPercent >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`}>{displayedTopPnlPercent === null ? "—" : `${displayedTopPnlPercent >= 0 ? "+" : ""}${(displayedTopPnlPercent * 100).toFixed(2)}%`}</div></div>
                </div>
              </div>}
              {!participantView && <div className="mt-2 overflow-hidden rounded-lg border border-white/60 bg-white shadow-sm">
                {[
                  { title: '持仓中', count: positionStatusSummary.holdingPositionCount, percent: displayedTopPnlPercent, metrics: [
                    { label: '开仓市值', value: holdingSummary.purchaseValue, signed: false },
                    { label: '当前市值', value: holdingSummary.marketValue, signed: false },
                    { label: '浮动盈亏', value: displayedTopPnl, signed: true },
                  ] },
                  { title: '已平仓', count: positionStatusSummary.completedPositionCount, percent: accountClosedPnlPercent, metrics: [
                    { label: '开仓市值', value: accountClosedOpeningValue, signed: false },
                    { label: '平仓市值', value: accountClosedSaleValue, signed: false },
                    { label: '净盈亏', value: accountRealizedPnl, signed: true },
                  ] },
                ].map((part) => <div key={part.title}>
                  <div className="flex items-center justify-between border-b border-[#F2E1DB] bg-[#FFF5F1] px-2.5 py-1.5 text-[11px]"><span className="font-semibold text-[#8F3028]">{part.title}</span><span className="text-[10px] text-[#B18E80]">{part.count} 笔</span></div>
                  <div className="grid grid-cols-3 divide-x divide-[#F2D0D0] text-center">{part.metrics.map((metric) => <div key={metric.label} className="min-w-0 px-1.5 py-2.5">
                    <div className="flex items-baseline justify-center gap-1 whitespace-nowrap text-[10px] text-gray-500">{part.title === '持仓中' && metric.signed ? <button type="button" onClick={() => setShowPnlFormula(true)} className="border-b border-dashed border-gray-400 pb-px hover:text-[#C62828]">{metric.label}</button> : <span>{metric.label}</span>}{metric.signed && <span title="盈亏幅度" className={`text-[9px] font-semibold tabular-nums ${part.percent === null ? 'text-gray-400' : part.percent >= 0 ? 'text-[#D32F2F]' : 'text-[#2E7D32]'}`}>{percentText(part.percent)}</span>}</div>
                    <div className={`mt-1 break-all text-[11px] leading-5 font-semibold tabular-nums ${metric.value === null ? 'text-gray-400' : metric.signed ? metric.value >= 0 ? 'text-[#D32F2F]' : 'text-[#2E7D32]' : 'text-[#333333]'}`}>{metric.value === null ? '暂未估值' : metric.signed ? signedMoney(metric.value, 'CNY') : money(metric.value, 2, 'CNY')}</div>
                  </div>)}</div>
                </div>)}
                <div className="grid grid-cols-2 divide-x divide-[#F2D0D0] border-t border-[#F2E1DB] bg-[#FFF7F5] text-center">
                  <div className="min-w-0 px-2 py-2.5"><div className="text-[10px] text-gray-500">合计开仓市值</div><div className="mt-1 break-all text-[12px] font-bold tabular-nums text-[#333333]">{money(accountAllOpeningValue, 2, 'CNY')}</div></div>
                  <div className="min-w-0 px-2 py-2.5"><div className="flex items-baseline justify-center gap-1 whitespace-nowrap text-[10px] text-gray-500"><span>账户总盈亏</span><span title="合计盈亏幅度" className={`text-[9px] font-semibold tabular-nums ${accountTotalPnlPercent === null ? 'text-gray-400' : accountTotalPnlPercent >= 0 ? 'text-[#D32F2F]' : 'text-[#2E7D32]'}`}>{percentText(accountTotalPnlPercent)}</span></div><div className={`mt-1 break-all text-[12px] font-bold tabular-nums ${accountTotalPnl === null ? 'text-gray-400' : accountTotalPnl >= 0 ? 'text-[#D32F2F]' : 'text-[#2E7D32]'}`}>{signedMoney(accountTotalPnl, 'CNY')}</div></div>
                </div>
                <div className="border-t border-[#F6E8E3] px-2 py-1.5 text-center text-[9px] leading-4 text-[#A78D81]">幅度 = 对应盈亏 ÷ 对应开仓市值；已平仓净盈亏已扣双边手续费</div>
              </div>}
              {!participantView && <div className="mt-1.5 flex items-center justify-between px-1 text-[10px]"><span className="text-white/70">持仓中所需保证金</span><span className="font-semibold text-white">{money(holdingSummary.requiredMargin, 2, 'CNY')}</span></div>}
              {!participantView && <div className="mt-1 grid grid-cols-1 divide-x divide-[#F2D0D0] rounded-md border border-white/60 bg-white text-center text-[11px] shadow-sm">
                <div className="px-2 py-1.5"><div className="flex flex-wrap items-baseline justify-center gap-x-1.5"><button type="button" onClick={openDailyPnlHistory} className="border-b border-dashed border-gray-400 pb-px text-gray-500 hover:border-[#C62828] hover:text-[#C62828]" aria-label="查看每日盈亏记录">当日盈亏</button><span className="text-[9px] text-gray-400">（{dailyPnlCutoffLabel}）</span></div><CnyUsdValue value={dailyPnlFromSnapshots} nativeCurrency={tagDisplayNativeCurrency} signed mainClassName={`mt-0.5 whitespace-nowrap font-semibold ${dailyPnlFromSnapshots === null ? "text-gray-500" : dailyPnlFromSnapshots >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${dailyPnlFromSnapshots === null ? "text-gray-400" : dailyPnlFromSnapshots >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`} /></div>
              </div>}
              {!participantView && adminOwnHoldingSummary && (
                <div className="mt-2 border-t border-white/30 pt-2">
                  <div className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="shrink-0 font-semibold text-white">我的当前持仓</span>
                    <div className="flex flex-wrap justify-end gap-1.5">{adminOwnHoldingSummary.positionNumbers.map((positionNumber: string) => <span key={`own-${positionNumber}`} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/70 bg-white/15 text-[9px] font-bold leading-none text-white">{positionNumber}</span>)}</div>
                  </div>
                  <div className="mt-1.5 grid grid-cols-3 divide-x divide-white/20 rounded-md bg-black/10 text-center text-[10px]">
                    <div className="min-w-0 px-1 py-1.5"><div className="whitespace-nowrap text-white/65">我的买入市值</div><CnyUsdValue value={adminOwnHoldingSummary.purchaseValue} nativeCurrency={tagDisplayNativeCurrency} mainClassName="mt-0.5 whitespace-nowrap font-semibold text-white" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-white/70" /></div>
                    <div className="min-w-0 px-1 py-1.5"><div className="whitespace-nowrap text-white/65">我的当前价值</div><CnyUsdValue value={adminOwnHoldingSummary.marketValue} nativeCurrency={tagDisplayNativeCurrency} mainClassName="mt-0.5 whitespace-nowrap font-semibold text-white" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-white/70" /></div>
                    <div className="min-w-0 px-1 py-1.5"><div className="whitespace-nowrap text-white/65">我的所需保证金</div><CnyUsdValue value={adminOwnHoldingSummary.requiredMargin} nativeCurrency={tagDisplayNativeCurrency} mainClassName="mt-0.5 whitespace-nowrap font-semibold text-white" subClassName="mt-0.5 whitespace-nowrap text-[9px] text-white/70" /></div>
                  </div>
                  <div className="mt-1 grid grid-cols-2 divide-x divide-[#F2D0D0] rounded-md border border-white/60 bg-white text-center text-[11px] shadow-sm">
                    <div className="min-w-0 px-2 py-1.5"><div className="text-gray-500">我的浮动盈亏</div><CnyUsdValue value={adminOwnHoldingSummary.floatingPnl} nativeCurrency={tagDisplayNativeCurrency} signed mainClassName={`mt-0.5 whitespace-nowrap font-bold tracking-tight ${adminOwnHoldingSummary.floatingPnl === null ? "text-gray-500" : adminOwnHoldingSummary.floatingPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`} subClassName={`mt-0.5 whitespace-nowrap text-[9px] ${adminOwnHoldingSummary.floatingPnl === null ? "text-gray-400" : adminOwnHoldingSummary.floatingPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`} /></div>
                    <div className="min-w-0 px-2 py-1.5"><div className="text-gray-500">我的盈亏幅度</div><div className={`mt-0.5 whitespace-nowrap font-bold tracking-tight ${adminOwnHoldingSummary.floatingPnlPercent === null ? "text-gray-500" : adminOwnHoldingSummary.floatingPnlPercent >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`}>{adminOwnHoldingSummary.floatingPnlPercent === null ? "—" : `${adminOwnHoldingSummary.floatingPnlPercent >= 0 ? "+" : ""}${(adminOwnHoldingSummary.floatingPnlPercent * 100).toFixed(2)}%`}</div></div>
                  </div>
                </div>
              )}
            </div>}
            {participantView && <StockParticipantProfitChart rows={memberStockProfitRows} />}
            </>}
            <div className={`mt-2 border text-center text-[10px] ${participantView ? 'overflow-hidden rounded-xl border-white/70 bg-white/95 shadow-[0_2px_8px_rgba(100,20,20,0.06)]' : 'rounded-md border-white/60 bg-white shadow-sm'}`}>
              {!participantView && <div className="grid grid-cols-3 divide-x divide-[#F2D0D0]">
              {[
                { label: '总持有', count: positionStatusSummary.totalPositionCount },
                { label: '持有中', count: positionStatusSummary.holdingPositionCount },
                { label: '已平', count: positionStatusSummary.completedPositionCount },
              ].map(item => <div key={item.label} className={`min-w-0 px-1.5 ${participantView ? 'py-2.5' : 'py-1.5'}`}><div className={`whitespace-nowrap ${participantView ? 'text-[#9A8980]' : 'text-gray-500'}`}>{item.label}</div><div className={`whitespace-nowrap ${participantView ? 'mt-1 text-[12px] leading-5 font-semibold tabular-nums text-[#44342E]' : `mt-0.5 font-bold ${item.label === '已平' ? 'text-[#8F1D1D]' : 'text-[#333333]'}`}`}>{item.count} <span className={participantView ? 'text-[9px] font-normal text-[#A8968B]' : ''}>笔</span></div></div>)}
              </div>}
              {participantView && <details className="group/participant-margin text-left">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden"><span className="text-[#9A8980]">所需保证金{accountFilter === 'all' ? '（实际）' : ''}</span><span className="flex items-center gap-2"><span className="text-[12px] font-semibold tabular-nums text-[#44342E]">{money(holdingSummary?.requiredMargin, 2, 'CNY')}</span><ChevronDown size={14} className="shrink-0 text-[#A8968B] transition-transform group-open/participant-margin:rotate-180" /></span></summary>
                <div className="divide-y divide-[#F2E8E2] border-t border-[#F2E8E2]">
                  {(memberHoldingSummary?.details || []).map((holding: any) => <div key={holding.positionNumber} className="flex items-center justify-between gap-2 px-3 py-2"><span className="flex min-w-0 items-center gap-2"><span className="shrink-0 font-semibold tabular-nums text-[#8F3028]">{holding.positionNumber}</span><span className="min-w-0 truncate text-[#756258]" title={holding.stockName}>{holding.stockName}</span></span><span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#44342E]">{money(holding.requiredMargin, 2, 'CNY')}</span></div>)}
                  {memberHoldingSummary?.details.length === 0 && <div className="px-3 py-2 text-[#A8968B]">暂无进行中持仓</div>}
                </div>
                <div className="border-t border-[#F2E8E2] bg-[#FFF9F5] px-3 py-2 text-[9px] leading-4 text-[#A8968B]">参考保证金 = 各笔最新持仓价值 × 20% 之和，不代表已缴押金。</div>
              </details>}
            </div>
            </>}
          </div>
          {participantView && showActualAccount && <div role="tablist" aria-label="股票明细状态" className="grid grid-cols-2 gap-1 border-t border-[#F1E6DE] bg-[#FFF9F5] px-3 py-2">
            {([
              { id: 'active', label: '进行中' }, { id: 'closed', label: '历史记录' },
            ] as const).map(tab => <button key={tab.id} type="button" role="tab" aria-selected={memberDetailScope === tab.id} onClick={() => { setMemberDetailScope(tab.id); if (tab.id === 'closed') setMemberClosedPage(1); }} className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${memberDetailScope === tab.id ? 'bg-[#C62828] text-white shadow-sm' : 'bg-white text-[#9A8980]'}`}>{tab.label}</button>)}
          </div>}
          {showActualAccount && (participantView && memberDetailScope === 'closed' ? (
            <div role="tabpanel" aria-label="已结束股票明细" className="px-3 py-2.5">
              {memberPortfolioQuery.isLoading ? <div className="py-6 text-center text-xs text-gray-400">正在载入已结束股票…</div> : memberPortfolioQuery.error ? <div className="py-6 text-center text-xs text-gray-400">已结束记录暂不可用</div> : soldLots.length > 0 ? renderSoldLots() : <div className="py-6 text-center text-xs text-gray-400">暂无已结束股票</div>}
            </div>
          ) : !tagData ? (
            <div className="px-4 py-7 text-center text-xs text-gray-400"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />正在载入标签整体持仓…</div>
          ) : (
            <>
              {canEdit && <><div className="grid grid-cols-2 gap-px border-b border-[#F1E6DE] bg-[#F1E6DE]"><button type="button" onClick={() => openTrade("buy")} className="bg-white px-1 py-2 text-xs font-medium text-[#C62828] hover:bg-[#FFF6F4]">买入</button><button type="button" onClick={() => openTrade("sell")} className="bg-white px-1 py-2 text-xs font-medium text-[#C62828] hover:bg-[#FFF6F4]">卖出</button></div><div className="grid grid-cols-2 gap-px border-b border-[#E6E6E6] bg-[#E6E6E6] p-1"><button type="button" onClick={() => setAdminHoldingPerspective("position")} className={`rounded px-2 py-1.5 text-xs font-medium ${adminHoldingPerspective === "position" ? "bg-[#C62828] text-white" : "bg-white text-gray-500"}`}>编号视角</button><button type="button" onClick={() => setAdminHoldingPerspective("member")} className={`rounded px-2 py-1.5 text-xs font-medium ${adminHoldingPerspective === "member" ? "bg-[#C62828] text-white" : "bg-white text-gray-500"}`}>用户视角</button></div></>}
              <div role={participantView ? 'tabpanel' : undefined} aria-label={participantView ? '进行中股票明细' : undefined} className={participantView ? "relative px-3 py-2.5" : !canEdit ? "relative px-4 py-2.5" : "relative"}>
                {canEdit && adminHoldingPerspective === "member" ? renderMemberTables() : <>
                  {canEdit && !participantView && <div className="px-3 py-3"><StockNameProfitSummary rows={stockNameProfitRows} /></div>}
                  {renderHoldingTables()}
                </>}
              </div>
            </>
          ))}
          {showObservationAccount && ledgerId === 37 && <div className="border-t border-[#F1E6DE] px-3 py-3"><CryptoAwareObservationPortfolio usdtCnyRate={usdtCnyRate} categoryId={categoryId} usdCnyRate={usdCnyRate} publicPositions={tagPositions} /></div>}
        </section>

        {showActualAccount && !participantView && renderSoldLots()}
        <div className="space-y-3">








        {!participantView && <section className="overflow-hidden rounded-xl border border-[#E4EAF0] bg-white shadow-sm">
          <button onClick={() => setShowHistory((value) => !value)} className="w-full px-3 py-3 flex items-center justify-between text-sm font-semibold text-[#222222]"><span className="flex items-center gap-1.5"><History className="w-4 h-4 text-gray-500" />{participantView ? "标签完整操作历史" : "完整操作历史"} ({historyRows.length})</span>{showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</button>
          {showHistory && <div className="border-t divide-y divide-gray-100">{historyRows.map((event: any) => <div key={event.id} className={`px-3 py-3 ${event.status === "voided" ? "bg-gray-50 opacity-75" : ""}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-1.5"><span className={`rounded px-1.5 py-0.5 text-[10px] ${eventTone[event.type as EventType]}`}>{eventLabels[event.type as EventType]}</span>{event.status === "voided" && <span className="text-[10px] text-gray-500">历史撤销</span>}<span className="text-xs font-medium text-[#222222] truncate">{event.stockName || "运营备注"}{event.symbol ? ` ${portfolioDisplaySymbol(event.symbol)}` : ""}</span></div><div className="mt-1 text-[11px] text-gray-500">实际：{formatDateTime(event.actualTradedAt)} · 登记：{formatDateTime(event.serverRegisteredAt)}</div>{event.note && <div className="mt-1 text-[11px] text-gray-600 break-words">{event.note}</div>}{event.status === "voided" && event.voidReason && <div className="mt-1 text-[11px] text-[#C62828]">历史撤销说明：{event.voidReason}</div>}</div><div className="shrink-0 text-right text-xs text-gray-600">{event.quantity !== null ? <>{!participantView && <div>{formatQuantity(event.quantity)} {portfolioQuantityUnit(event.symbol)}</div>}<div className={participantView ? "font-medium text-[#222222]" : "mt-1"}>{money(event.executionPrice, 2, instrumentCurrency(event.symbol))}</div></> : null}</div></div></div>)}</div>}
        </section>}
        </div>
      </main>

      {showActualAccount && <>
      <Dialog open={participantView && !!selectedMemberHoldingDetail} onOpenChange={(open) => !open && setSelectedMemberHoldingLotId(null)}>
        {participantView && selectedMemberHoldingDetail && <DialogContent data-member-holding-popup aria-label="个人持仓简要详情" aria-describedby={undefined} showCloseButton={false} className="w-[calc(100%-2rem)] max-w-[320px] gap-3 rounded-2xl border-[#EAD7CD] bg-[#FFFCFA] p-4 sm:max-w-[320px]">
          <button type="button" aria-label="关闭持仓简要详情" onClick={() => setSelectedMemberHoldingLotId(null)} className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-[#A8968B] hover:bg-[#F6EDE7]"><X size={15} /></button>
          <DialogHeader className="pr-7 text-left">
            <DialogTitle className="flex items-center gap-2 text-sm text-[#44342E]"><span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white text-[10px]" style={selectedMemberHoldingVisual?.style}>{selectedMemberHoldingDetail.positionNumber}</span><span>{portfolioMarket(selectedMemberHoldingDetail.symbol) === 'US' ? portfolioDisplaySymbol(selectedMemberHoldingDetail.symbol) : selectedMemberHoldingDetail.stockName}</span></DialogTitle>
            <div className="break-words text-[10px] leading-4 text-[#A8968B]">{selectedMemberHoldingDetail.stockName} · {portfolioDisplaySymbol(selectedMemberHoldingDetail.symbol)}</div>
          </DialogHeader>
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[#F0E2DA] bg-white px-3 py-2.5">
            <div className="min-w-0"><div className="text-[10px] text-[#A8968B]">个人盈亏</div><CnyUsdValue value={selectedMemberHoldingDetail.floatingPnl} usdValue={selectedMemberHoldingDetail.nativeFloatingPnl} nativeCurrency={selectedMemberHoldingDetail.nativeCurrency} signed mainClassName={`mt-1 break-words text-base font-semibold tabular-nums ${selectedMemberHoldingDetail.nativeFloatingPnl === null ? 'text-gray-400' : selectedMemberHoldingDetail.nativeFloatingPnl >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]'}`} subClassName="mt-0.5 text-[10px] tabular-nums text-[#A8968B]" /></div>
            <div className="shrink-0 text-right"><div className="text-[10px] text-[#A8968B]">幅度</div><div className={`mt-1 text-sm font-semibold tabular-nums ${selectedMemberHoldingVisual?.percent == null ? 'text-gray-400' : selectedMemberHoldingVisual.percent >= 0 ? 'text-[#C62828]' : 'text-[#2E7D32]'}`}>{percentText(selectedMemberHoldingVisual?.percent ?? null)}</div></div>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3 px-1 text-[10px]">
            <div className="min-w-0"><div className="text-[#A8968B]">持仓数量</div><div className="mt-0.5 break-words font-semibold tabular-nums text-[#44342E]">{formatQuantity(selectedMemberHoldingDetail.quantity)} {portfolioQuantityUnit(selectedMemberHoldingDetail.symbol)}</div></div>
            <div className="min-w-0"><div className="text-[#A8968B]">持仓价值</div><CnyUsdValue value={selectedMemberHoldingDetail.currentValue} usdValue={selectedMemberHoldingDetail.nativeCurrentValue} nativeCurrency={selectedMemberHoldingDetail.nativeCurrency} mainClassName="mt-0.5 break-words font-semibold tabular-nums text-[#44342E]" subClassName="mt-0.5 text-[9px] tabular-nums text-[#A8968B]" /></div>
            <div className="min-w-0"><div className="text-[#A8968B]">我的买入价</div><CnyUsdValue value={selectedMemberHoldingDetail.entryPrice} usdValue={selectedMemberHoldingDetail.nativeEntryPrice} nativeCurrency={selectedMemberHoldingDetail.nativeCurrency} mainClassName="mt-0.5 break-words font-semibold tabular-nums text-[#44342E]" subClassName="mt-0.5 text-[9px] tabular-nums text-[#A8968B]" /></div>
            <div className="min-w-0"><div className="text-[#A8968B]">当前价</div><CnyUsdValue value={selectedMemberHoldingDetail.currentPrice} usdValue={selectedMemberHoldingDetail.nativeCurrentPrice} nativeCurrency={selectedMemberHoldingDetail.nativeCurrency} mainClassName="mt-0.5 break-words font-semibold tabular-nums text-[#44342E]" subClassName="mt-0.5 text-[9px] tabular-nums text-[#A8968B]" /></div>
          </div>
        </DialogContent>}
      </Dialog>

      <Dialog open={showDailyPnlHistory} onOpenChange={setShowDailyPnlHistory}>
        <DialogContent className="max-h-[86vh] max-w-md overflow-y-auto px-4 pb-6">
          <DialogHeader><DialogTitle className="text-left">每日盈亏记录</DialogTitle></DialogHeader>
          <div className="space-y-3 pt-1">
            <div className="rounded-xl border border-[#F1D8D8] bg-[#FFF8F8] px-3 py-2.5 text-[11px] leading-5 text-gray-600">
              <p>当日盈亏优先使用服务端已核验的日结金额；本金变动不作为当日盈亏。累计金额待核验、或前日基准缺失时，显示待核验，不按 0 计算，也不跳过缺口借用更早记录。首日仅在服务端已核实基准并返回有效日结金额时展示收益。</p>
              <p className="mt-1">混合组合按北京时间自然日归属（含周末），15:05 为日结截点，并非全市场同时收盘；股票使用各市场对应的收盘依据。旧股票快照仅在相邻交易日两条累计金额均有限有效时兼容差分。</p>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs"><span className="font-semibold text-[#333333]">日结快照记录</span><span className="text-[10px] text-gray-400">最新在上 · 保留待核验记录</span></div>
              {dailySnapshotsQuery.isLoading ? <div className="rounded-lg bg-[#F7F7F7] px-3 py-3 text-center text-xs text-gray-400"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />正在载入日结记录…</div> : dailySnapshotsQuery.error ? <div className="rounded-lg bg-[#F7F7F7] px-3 py-3 text-center text-xs text-gray-400">日结记录暂不可用，请稍后重试</div> : dailyPnlHistoryRecords.length > 0 ? <div className="divide-y overflow-hidden rounded-xl border border-[#ECE6E2] bg-white">{dailyPnlHistoryRecords.map((record) => <div key={record.date} data-daily-snapshot-status={record.status ?? undefined} className="px-3 py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#333333]">{record.date}<span className="ml-1.5 text-[10px] font-normal text-gray-400">{record.mixedNaturalDay ? "自然日日结" : "股票日结"}</span></div>
                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-gray-400">
                      <span>累计盈亏 {record.totalPnlReady ? signedMoney(record.totalPnl, portfolioCurrency) : "待核验"}</span>
                      <span>持仓市值 {money(record.marketValue, 2, portfolioCurrency)}</span>
                      <span>持仓成本 {money(record.costValue, 2, portfolioCurrency)}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] text-gray-400">当日盈亏</div>
                    <div className={`mt-0.5 text-sm font-bold ${!record.dailyPnlReady || record.dailyPnl === null ? "text-gray-400" : record.dailyPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`}>{record.dailyPnlReady ? signedMoney(record.dailyPnl, portfolioCurrency) : "待核验"}</div>
                  </div>
                </div>
              </div>)}</div> : <div className="rounded-lg bg-[#F7F7F7] px-3 py-3 text-center text-xs text-gray-400">暂无日结快照记录</div>}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPnlFormula} onOpenChange={setShowPnlFormula}>
        <DialogContent className="max-h-[82vh] max-w-md overflow-y-auto px-4 pb-6">
          <DialogHeader><DialogTitle className="text-left">{participantView ? '总盈亏推导' : '浮动盈亏推导'}</DialogTitle></DialogHeader>
          {hasMixedViewCurrencies ? <div className="space-y-3 pt-1"><div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">当前标签同时含人民币与美元持仓。为避免把不同币种直接相加，系统只在顶部按币种分别展示成本、市值和浮动盈亏；请在下方逐笔查看每只股票的原币种计算。</div></div> : holdingSummary && <div className="space-y-3 pt-1">
            <div className="rounded-xl border border-[#F1D8D8] bg-[#FFF8F8] px-3 py-2.5">
              <div className="text-xs font-semibold text-[#742020]">总公式</div>
              <div className="mt-1 text-[11px] leading-5 text-gray-600">{participantView ? "总盈亏 = 当前持有仓位的浮动盈亏 + 已平仓累计收益" : "账户整体浮动盈亏 = 全部当前持仓价值 − 全部持仓成本"}</div>
              <div className="mt-2 grid grid-cols-3 divide-x divide-[#F2DDDD] rounded-lg border border-[#F2DDDD] bg-white text-center text-[10px]">
                <div className="px-1.5 py-1.5"><div className="text-gray-500">{participantView ? "买入市值" : "持仓成本"}</div><div className="mt-0.5 font-semibold text-[#222222]">{money(holdingSummary.purchaseValue, 2, portfolioCurrency)}</div></div>
                <div className="px-1.5 py-1.5"><div className="text-gray-500">当前价值</div><div className="mt-0.5 font-semibold text-[#222222]">{money(holdingSummary.marketValue, 2, portfolioCurrency)}</div></div>
                <div className="px-1.5 py-1.5"><div className="text-gray-500">{holdingSummaryPnlLabel}</div><div className={`mt-0.5 font-semibold ${displayedTopPnl === null ? "text-gray-500" : displayedTopPnl >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`}>{displayedTopPnl === null ? "—" : signedMoney(displayedTopPnl, portfolioCurrency)}</div></div>
              </div>
              {participantView && memberTotalPnlSummary && <div className="mt-2 grid grid-cols-2 divide-x divide-[#F2DDDD] rounded-lg border border-[#F2DDDD] bg-white text-center text-[10px]"><div className="px-2 py-1.5"><div className="text-gray-500">当前持仓浮动盈亏</div><div className={`mt-0.5 font-semibold ${memberTotalPnlSummary.floatingPnl === null ? 'text-gray-500' : memberTotalPnlSummary.floatingPnl >= 0 ? 'text-[#D32F2F]' : 'text-[#2E7D32]'}`}>{memberTotalPnlSummary.floatingPnl === null ? '—' : signedMoney(memberTotalPnlSummary.floatingPnl, portfolioCurrency)}</div></div><div className="px-2 py-1.5"><div className="text-gray-500">已平仓累计收益</div><div className={`mt-0.5 font-semibold ${memberTotalPnlSummary.realizedPnl === null ? 'text-gray-500' : memberTotalPnlSummary.realizedPnl >= 0 ? 'text-[#D32F2F]' : 'text-[#2E7D32]'}`}>{signedMoney(memberTotalPnlSummary.realizedPnl, portfolioCurrency)}</div></div></div>}
              <div className="mt-2 text-center text-[11px] text-gray-500">盈亏幅度：{displayedTopPnlPercent === null ? "—" : `${displayedTopPnlPercent >= 0 ? "+" : ""}${(displayedTopPnlPercent * 100).toFixed(2)}%`}</div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-[#333333]">按{participantView ? "参与" : "账户"}持仓编号逐笔推导</div>
              <div className="space-y-2">
                {holdingSummary.details.map((detail: any) => renderHoldingDerivationDetail(detail, participantView, usdtCnyRate))}
              </div>
            </div>
            <div className="rounded-lg bg-[#F5F7FA] px-3 py-2 text-[10px] leading-4 text-gray-500">{participantView ? "按个人对应批次的买入价与当前报价计算；盘中报价每五分钟更新，15:05 固化盘尾快照。当前价格未更新的批次不会纳入总浮动盈亏。" : "按各股票批次的实际持仓成本与当前报价计算；盘中报价每五分钟更新，15:05 固化盘尾快照。当前价格未更新的批次不会纳入账户浮动盈亏。"}</div>
          </div>}
        </DialogContent>
      </Dialog>

      <Sheet open={!!selectedPosition} onOpenChange={(open) => !open && setSelectedPosition(null)}>
        <SheetContent side="bottom" className="max-h-[82vh] rounded-t-2xl overflow-y-auto px-4 pb-6">
          <SheetHeader><SheetTitle className="text-left">{selectedPosition?.stockName} <span className="ml-1 text-sm font-normal text-gray-500">{portfolioDisplaySymbol(selectedPosition?.symbol)}</span></SheetTitle></SheetHeader>
          {selectedPosition && <div className="mt-4 space-y-4"><div className="grid grid-cols-2 gap-2 text-sm"><div className="rounded-lg bg-[#FAF3ED] p-3"><div className="text-xs text-gray-500">当前市值</div><div className="mt-1 font-semibold">{money(selectedPosition.marketValue, 2, instrumentCurrency(selectedPosition.symbol))}</div></div><div className="rounded-lg bg-[#FAF3ED] p-3"><div className="text-xs text-gray-500">浮动盈亏</div><div className={`mt-1 font-semibold ${Number(selectedPosition.floatingPnl || 0) >= 0 ? "text-[#D32F2F]" : "text-[#2E7D32]"}`}>{signedMoney(selectedPosition.floatingPnl, instrumentCurrency(selectedPosition.symbol))}</div></div></div><div><div className="mb-2 text-sm font-semibold">持仓批次</div><div className="space-y-2">{selectedPosition.lots.map((lot: any) => <div key={lot.id} className="rounded-lg border border-gray-100 px-3 py-2 text-xs"><div className="flex justify-between"><span>{formatQuantity(lot.quantity)} {portfolioQuantityUnit(selectedPosition.symbol)} · 成本 {money(lot.unitCost, 2, instrumentCurrency(selectedPosition.symbol))}</span><span className="text-gray-500">{formatDateTime(lot.openedAt)}</span></div></div>)}</div></div>{!participantView && <div><div className="mb-2 text-sm font-semibold">审计证据</div><div className="space-y-2">{selectedHistory.map((event: any) => <div key={event.id} className="rounded-lg border border-gray-100 px-3 py-2 text-xs"><div className="flex justify-between gap-3"><span>{eventLabels[event.type as EventType]} · {event.quantity === null ? "备注" : `${formatQuantity(event.quantity)} ${portfolioQuantityUnit(event.symbol)} @ ${money(event.executionPrice, 2, instrumentCurrency(event.symbol))}`}</span><span className={event.status === "voided" ? "text-[#C62828]" : "text-gray-500"}>{event.status === "voided" ? "已作废" : "有效"}</span></div><div className="mt-1 text-gray-500">实际成交/接单：{formatDateTime(event.actualTradedAt)}</div><div className="text-gray-500">服务器登记：{formatDateTime(event.serverRegisteredAt)} · 管理员：{event.adminName}</div>{event.marketReferencePrice !== null && <div className="text-gray-500">登记时参考：{money(event.marketReferencePrice, 2, instrumentCurrency(event.symbol))} · {formatDateTime(event.marketReferenceAt)}</div>}</div>)}</div></div>}</div>}
          {selectedPosition && !participantView && selectedHistory.some((event: any) => String(event.note || "").startsWith("[买入订单修改]")) && <div className="mt-4 space-y-2">
            <div className="text-sm font-semibold">买入修改记录</div>
            {selectedHistory.filter((event: any) => String(event.note || "").startsWith("[买入订单修改]")).map((event: any) => <div key={`buy-audit-${event.id}`} className="rounded-lg border border-gray-100 px-3 py-2 text-[10px]">
              <div className="mb-1 text-gray-500">{formatDateTime(event.serverRegisteredAt)} · {event.adminName}</div>
              <div className="whitespace-pre-wrap break-all leading-5 text-gray-600">{event.note}</div>
            </div>)}
          </div>}
        </SheetContent>
      </Sheet>

      <StockTagTradeDialog
        readOnlyPreview={isLocalHotPreview || !canEdit}
        categoryId={categoryId}
        categoryName={categoryName}
        open={showTradeDialog}
        type={tradeType}
        initialLotId={tradeType === "sell" ? preselectedSellLotId : null}
        editingSale={editingSale}
        onOpenChange={(open) => {
          setShowTradeDialog(open);
          if (!open) {
            setPreselectedSellLotId(null);
            setEditingSale(null);
          }
        }}
      />

      {canEdit && !participantView && ledgerId === 37 && <StockTagBuyEditDialog
        categoryId={categoryId} order={editingBuy} canEdit={canEdit}
        readOnlyPreview={isLocalHotPreview} onClose={() => setEditingBuy(null)}
        allowDownside={useCountedSummary} isViewingAs={ruleViewingAs}
        currentMarketPrice={editingBuy ? tagHoldingLots.find((holding: any) => Number(holding.lot.id) === editingBuy.lotId)?.nativeMarketPrice : undefined}
        currentCountedPrice={editingBuy ? tagHoldingLots.find((holding: any) => Number(holding.lot.id) === editingBuy.lotId)?.lot.countedMarketPrice : undefined}
        previewDownsideRule={editingBuy ? downsidePreview?.rules[editingBuy.lotId] ?? null : null}
        onPreviewDownsideChange={isLocalHotPreview && downsidePreview && !ruleViewingAs ? async (lotId, values) => {
          await downsidePreview.save(lotId, values);
          await utils.invalidate();
        } : undefined}
        onRequestCancel={order => {
          if (!canEdit || participantView || ledgerId !== 37 || isLocalHotPreview) return;
          setEditingBuy(null);
          setCancelingBuy(order);
        }}
      />}
      {canEdit && !participantView && ledgerId === 37 && <StockTagBuyCancelDialog
        categoryId={categoryId} order={cancelingBuy} canEdit={canEdit}
        readOnlyPreview={isLocalHotPreview} onClose={() => setCancelingBuy(null)}
      />}

      <Dialog open={showActionDialog && !!correctingEvent} onOpenChange={(open) => !open && closeActionDialog()}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{correctingEvent ? "更正股票操作" : "登记股票操作"}</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-1"><div className="rounded-md bg-[#FAF3ED] px-3 py-2 text-xs text-gray-600">原始记录类型：<b className="text-[#333333]">{eventLabels[eventType]}</b>。此处只用于更正既有审计记录，不能新建加仓、减仓或独立备注。</div>
            {eventType !== "note" && <><div className="grid grid-cols-3 overflow-hidden rounded-md border text-xs">{(['A', 'US', 'CRYPTO'] as const).map((market) => <button key={market} type="button" onClick={() => changeCorrectionMarket(market)} className={`px-1 py-2 ${correctionStockMarket === market ? 'bg-[#C62828] text-white' : 'text-gray-500'}`}>{market === 'A' ? 'A 股 · 人民币' : market === 'US' ? '美股 · 美元' : '数字币·USDT'}</button>)}</div><div><Label>买卖标的代码或名称</Label><div className="relative mt-1"><Input value={selectedStock ? `${selectedStock.name} ${portfolioDisplaySymbol(selectedStock.symbol)}` : symbolQuery} onChange={(event) => { setSelectedStock(null); setExecutionPrice(''); setSymbolQuery(event.target.value); }} placeholder={correctionStockMarket === "CRYPTO" ? "如 BTC、ETH（USDT现货）" : correctionStockMarket === "US" ? "如 AAPL、ETH（美股）" : "如 600519、贵州茅台或 gzm"} />{isSearchingStock && <Loader2 className="absolute right-3 top-2.5 w-4 h-4 animate-spin text-gray-400" />}</div>{!selectedStock && suggestions.length > 0 && <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-gray-200 bg-white">{suggestions.map((stock: any) => <button key={stock.symbol} onClick={() => { setSelectedStock(stock); setSymbolQuery(""); setExecutionPrice(stock.latestPrice == null ? '' : String(stock.latestPrice)); }} className="w-full px-3 py-2.5 text-left border-b last:border-0 hover:bg-[#F4F8FF]"><span className="text-sm font-medium">{stock.name}</span><span className="ml-2 text-xs text-gray-500">{portfolioDisplaySymbol(stock.symbol)}</span>{stock.latestPrice ? <span className="float-right text-xs text-[#1565C0]">参考 {money(stock.latestPrice, 2, instrumentCurrency(stock.symbol))}</span> : null}</button>)}</div>}{selectedStock && <div className="mt-1 text-[11px] text-[#1565C0]">已核验：{selectedStock.name} · {portfolioDisplaySymbol(selectedStock.symbol)}；登记时参考价由服务器留档。{correctionStockMarket === 'CRYPTO' && selectedStock.latestPrice == null ? '参考价暂不可用，请填写实际成交价。' : ''}</div>}</div><div className="grid grid-cols-2 gap-3"><div><Label>实际成交价格</Label><Input inputMode="decimal" value={executionPrice} onChange={(event) => setExecutionPrice(event.target.value)} placeholder="0.00" className="mt-1" /></div><div><Label>实际成交数量</Label><Input inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} min={correctionStockMarket === "CRYPTO" ? 0.00000001 : undefined} step={correctionStockMarket === "CRYPTO" ? 0.00000001 : undefined} placeholder={correctionStockMarket === "CRYPTO" ? "币数量（最多8位小数）" : "股数"} className="mt-1" /></div></div></>}
            <div><Label>实际成交 / 接单时间</Label><Input type="datetime-local" value={actualTradedAt} onChange={(event) => setActualTradedAt(event.target.value)} className="mt-1" /></div><div><Label>{eventType === "note" ? "备注内容" : "备注（可选）"}</Label><textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="mt-1 flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm" placeholder={eventType === "note" ? "记录说明、补录原因等" : "可填写成交说明或补录原因"} /></div>{correctingEvent && <div><Label>更正原因</Label><Input value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} placeholder="例如：实际成交价更正" className="mt-1" /></div>}<div className="rounded-lg bg-[#FAF3ED] px-3 py-2 text-[11px] text-gray-600">服务器会自动记录登记时间与当时参考价；后续更正或作废只追加审计记录，不会覆盖原成交。</div><div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={closeActionDialog}>取消</Button><Button className="flex-1 bg-[#D32F2F] hover:bg-[#B71C1C]" onClick={submitEvent} disabled={correctEventMutation.isPending || !canEdit || isLocalHotPreview}>{correctEventMutation.isPending ? "保存中…" : "确认更正"}</Button></div></div>
        </DialogContent>
      </Dialog>
      </>}
    </div>
  );
}

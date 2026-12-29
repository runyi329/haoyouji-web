import { finitePositive, getUsdtCnyRate, formatFxEstimate } from '@shared/usdt-cny-display';
import { resolveSavedFunderNote, selectFunderNotesForScope } from "@/lib/funder-note-scope";
import { useState, useMemo, useEffect, useCallback } from "react";
import { useRoute, useLocation } from "wouter";
import { FunderOrderCard, COIN_OPTIONS, COIN_COLORS as FUNDER_COIN_COLORS, type CoinType } from "@/components/FunderOrderCard";
import { trpc } from "@/lib/trpc";
import { formatFunderPendingInterest, resolveFunderInterestEndDate, usesFunderContractInterestPrepayment } from "@shared/funder-interest-period";
import { ChevronLeft, ChevronDown, Plus, Pencil, Trash2, TrendingUp, ChevronLeft as CalLeft, ChevronRight as CalRight } from "lucide-react";
import { toast } from "sonner";

// 展示计算独立于资金提交。未知跨币值必须保留未知，同币值不依赖 FX。
export function financeCardCurrency(value: unknown): string {
  const currency = String(value || 'USDT').toUpperCase();
  return currency === 'U' ? 'USDT' : currency;
}

export function financeCardFxRate(order: any, liveRate: unknown): number | null {
  if (order.status !== 'settled' && order.status !== 'completed') return finitePositive(liveRate);
  let snapshot: any = order.settlement_snapshot;
  try { if (typeof snapshot === 'string') snapshot = JSON.parse(snapshot); } catch { snapshot = null; }
  return finitePositive(snapshot?.usdtCnyRate);
}

export function financeCardConvert(amount: number | null, from: string, to: string, rate: unknown): number | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  const source = financeCardCurrency(from), target = financeCardCurrency(to);
  if (source === target) return amount;
  const fx = finitePositive(rate);
  if (fx === null) return null;
  const converted = source === 'CNY' && target === 'USDT' ? amount / fx
    : source === 'USDT' && target === 'CNY' ? amount * fx : Number.NaN;
  return Number.isFinite(converted) ? converted : null;
}

export function financeCardPaid(summary: any, orderId: number, target: string): number | null {
  // 兼容旧数字映射（U）和新原币分组；登记记录只使用其自身历史汇率。
  if (!Array.isArray(summary)) { const amount = Number(summary?.[orderId] ?? 0); return amount === 0 ? 0 : financeCardConvert(amount, 'USDT', target, null); }
  let total = 0;
  for (const payment of summary.filter((row: any) => Number(row.orderId) === orderId)) {
    const value = financeCardConvert(Number(payment.total), payment.currency, target, payment.exchangeRate);
    if (value === null) return null;
    total += value;
  }
  return total;
}

export function financeCardPaidNative(summary: any, orderId: number): string {
  if (!Array.isArray(summary)) return `${formatFxEstimate(Number(summary?.[orderId] ?? 0), 'toFixed', 2)} U`;
  const totals = new Map<string, number>();
  for (const payment of summary.filter((row: any) => Number(row.orderId) === orderId)) {
    const currency = financeCardCurrency(payment.currency);
    totals.set(currency, (totals.get(currency) ?? 0) + Number(payment.total));
  }
  return Array.from(totals.entries()).map(([currency, amount]) => `${formatFxEstimate(amount, 'toFixed', 2)} ${currency === 'CNY' ? '元' : currency === 'USDT' ? 'U' : currency}`).join(' + ') || '0.00';
}

export function financeCardAssetValue(asset: { coin: string; qty: string }, prices: Record<string, number>, rate: unknown): number | null {
  const qty = Number(asset.qty);
  if (!Number.isFinite(qty) || !asset.coin) return null;
  if (qty === 0) return 0;
  const coin = financeCardCurrency(asset.coin);
  if (coin === 'USDT' || coin === 'CNY') return financeCardConvert(qty, coin, 'USDT', rate);
  const price = finitePositive(prices[coin]);
  return price === null ? null : qty * price;
}

export function financeCardExposure(values: { collateral: number | null; floatPnl: number | null; accrued: number | null; paid: number | null; lentOut: number | null; principal: number | null }): number | null {
  if (Object.values(values).some((value) => value === null || !Number.isFinite(value))) return null;
  return values.collateral! + values.floatPnl! - values.accrued! + values.paid! - values.lentOut! - values.principal!;
}

// 与 FunderOrderCard 共用严格币单及类型，旧入口不再维护另一个数字币目录。
// 整数型币种（单价较低，通常以整数计量）
const INTEGER_COINS = new Set(['SUI', 'ONDO', 'LDO', 'ENA', 'ARKM', 'AAVE']);

// 根据币种格式化数量：整数型去掉小数，BTC/ETH/SOL 保留最多6位有效小数
function formatCoinQty(qty: string | number | null | undefined, coin: string): string {
  if (qty === null || qty === undefined || qty === '') return '0';
  const num = typeof qty === 'string' ? parseFloat(qty) : qty;
  if (num === 0) return '0';
  if (isNaN(num)) return String(qty);
  if (INTEGER_COINS.has(coin)) return Math.round(num).toLocaleString('en-US');
  // 去掉末尾多余的0，最多6位小数
  return parseFloat(num.toFixed(6)).toString();
}

function isPrincipalLentOutForDisplay(order: any): boolean {
  const rawPrincipalLentOut = order?.principal_lent_out === 1 || order?.principal_lent_out === true;
  if (!rawPrincipalLentOut) return false;
  try {
    const rawConfig = order?.display_config;
    const displayConfig = rawConfig ? (typeof rawConfig === 'string' ? JSON.parse(rawConfig) : rawConfig) : {};
    const isSelfFunded = displayConfig?.assetFundingType === 'self'
      || displayConfig?.selfFundedAsset === true
      || displayConfig?.selfFundedAsset === 'true';
    return !isSelfFunded;
  } catch {
    return rawPrincipalLentOut;
  }
}

// 担保价值实时显示小组件
function CollateralValueDisplay({ coin, qty, ledgerId }: { coin: string; qty: string; ledgerId: number }) {
  const { data: summary } = trpc.ledger.financeGetAssetSummary.useQuery(
    { ledgerId },
    { enabled: !!ledgerId && !!qty && parseFloat(qty) > 0, staleTime: 60000, refetchInterval: 60000 }
  );
  const livePrices: Record<string, number> = (summary as any)?.livePrices ?? {};
  const price = livePrices[coin];
  const qtyNum = parseFloat(qty);
  if (!qty || isNaN(qtyNum) || qtyNum <= 0) return null;
  return (
    <div className="px-4 py-3 border-t border-gray-100 bg-blue-50">
      <div className="flex items-center justify-between">
        <span className="text-xs text-blue-500">实时担保价值</span>
        {price ? (
          <span className="text-sm font-bold text-blue-700">
            ≈ ${(price * qtyNum).toLocaleString('en-US', { maximumFractionDigits: 0 })} USDT
          </span>
        ) : (
          <span className="text-xs text-gray-400">获取中...</span>
        )}
      </div>
      {price && (
        <div className="text-xs text-blue-400 mt-0.5">
          {coin} 单价 ${price.toLocaleString('en-US', { maximumFractionDigits: 2 })} × {qtyNum}
        </div>
      )}
    </div>
  );
}

function CollateralMarginRateDisplay({ assets, interestBase, ledgerId }: {
  assets: { coin: string; qty: string }[];
  interestBase: string | number;
  ledgerId: number;
}) {
  const { data: summary } = trpc.ledger.financeGetAssetSummary.useQuery(
    { ledgerId },
    { enabled: !!ledgerId && assets.length > 0, staleTime: 30000, refetchInterval: 30000 }
  );
  const livePrices: Record<string, number> = (summary as any)?.livePrices ?? {};

  const base = parseFloat(String(interestBase));
  if (!base || base <= 0 || assets.length === 0) return null;

  let totalCollateral = 0;
  let allPricesAvailable = true;
  for (const a of assets) {
    const p = livePrices[a.coin];
    const q = parseFloat(a.qty);
    if (!p || !q) { allPricesAvailable = false; break; }
    totalCollateral += p * q;
  }

  if (!allPricesAvailable) return null;

  const ratio = totalCollateral / base;
  const color = ratio >= 1 ? '#16A34A' : ratio >= 0.5 ? '#D97706' : '#DC2626';

  return (
    <div className="flex items-center justify-between px-4 py-2 border-t border-gray-100">
      <span className="text-xs text-gray-500">保证金率</span>
      <span className="text-xs font-bold" style={{ color }}>
        {formatFxEstimate((ratio * 100), 'toFixed', 1)}%
      </span>
    </div>
  );
}

// 精确到秒的利息计数器 Hook——已结清订单使用 settledAt 作为截止时间
function useAccruedInterest(interestBase: string | null, interestRateAnnual: string | null, interestStartDate: string | null, settledAt?: string | null) {
  const [accrued, setAccrued] = useState<number>(0);
  const computeAccrued = useCallback(() => {
    const base = parseFloat(interestBase || '0');
    const rate = Math.abs(parseFloat(interestRateAnnual || '0'));
    if (!base || !rate || !interestStartDate) return 0;
    const startTs = new Date(interestStartDate + 'T00:00:00').getTime();
    if (isNaN(startTs)) return 0;
    const endTs = settledAt ? new Date(settledAt).getTime() : Date.now();
    const elapsedSeconds = Math.max(0, (endTs - startTs) / 1000);
    const perSecond = (base * rate / 100) / (365 * 24 * 3600);
    return perSecond * elapsedSeconds;
  }, [interestBase, interestRateAnnual, interestStartDate, settledAt]);
  useEffect(() => {
    setAccrued(computeAccrued());
    // 已结清的订单不需要实时更新
    if (settledAt) return;
    const timer = setInterval(() => setAccrued(computeAccrued()), 1000);
    return () => clearInterval(timer);
  }, [computeAccrued, settledAt]);
  return accrued;
}

const STATUS_OPTIONS = [
  { value: 'active', label: '持有中' },
  { value: 'settled', label: '已结算' },
  { value: 'cancelled', label: '已取消' },
];

const COIN_COLORS: Record<CoinType, string> = {
  ...FUNDER_COIN_COLORS,
  BTC: '#F7931A',
  ETH: '#627EEA',
  SOL: '#9945FF',
  AAVE: '#B6509E',
  SUI: '#4DA2FF',
  ONDO: '#1A1A2E',
  ASTER: '#E84142',
  LDO: '#00C896',
  ENA: '#1A1A1A',
  ARKM: '#FF6B35',
  UNI: '#FF007A',
  ADA: '#0033AD',
  ZRO: '#111111',
  WLD: '#111111',
  LINK: '#2A5ADA',
  POL: '#8247E5',
  CRV: '#406C9A',
  PLUME: '#7B5EA7',
  PEPE: '#479F53',
  B2: '#F59E0B',
  USDT: '#26A17B',
  CNY: '#DE2910',
  MSTR: '#F7931A',
  TSLA: '#CC0000',
  NVDA: '#76B900',
  AAPL: '#555555',
  MSFT: '#00A4EF',
  SKHYNIX: '#EB1C24',
  GOOGL: '#4285F4',
  META: '#0866FF',
  AMZN: '#FF9900',
  SPY: '#1A56DB',
  QQQ: '#7C3AED',
  NFLX: '#E50914',
  ORCL: '#F80000',
  TSM: '#0070C0',
  AMD: '#ED1C24',
  CL: '#8B4513',
  NG: '#4A90D9',
  CRCL: '#1E88D6',
  DRAM: '#E040FB',
  MU: '#0097A7',
  BZ: '#8B4513',
  TAO: '#111827',
  PENDLE: '#2563EB',
  NEAR: '#00A67D',
  INJ: '#0096FF',
  STRK: '#EC796B',
  DOGE: '#C2A633',
};

// ===== FinanceOrderCard 子组件（左右两栏布局，与 LedgerDetail FunderOrderCard 一致）=====
interface FinanceOrderCardProps {
  order: any;
  livePrices: Record<string, number>;
  cnyRate: number;
  totalPaid: number;
  nativePaidLabel?: string;
  openedPaymentList: any[];
  currentUser: any;
  isAdmin: boolean;
  realMembers: any[];
  ledgerId: number;
  showPaymentPanel: number | null;
  setShowPaymentPanel: (v: number | null) => void;
  paymentForm: { amount: string; payDate: string; note: string };
  setPaymentForm: (fn: (f: any) => any) => void;
  showPaymentDatePicker: boolean;
  setShowPaymentDatePicker: (v: boolean | ((v: boolean) => boolean)) => void;
  handleAddPayment: (orderId: number) => void;
  deletePaymentMutation: any;
  addPaymentMutation: any;
  updateMutation: any;
  openEdit: (order: any) => void;
  setConfirmDeleteId: (id: number | null) => void;
  setConfirmSettleId: (id: number | null) => void;
  getPaymentLabel: (val: string) => string;
  // 参与方相关
  showParticipantsPanel: number | null;
  handleOpenParticipants: (orderId: number) => void;
  handleAddParticipant: (role: 'funder' | 'borrower' | 'broker') => void;
  handleSaveParticipants: (orderId: number) => void;
  handleRemoveSaved: (orderId: number, userId: number) => void;
  savedParticipants: { userId: number; displayName: string; role: 'funder' | 'borrower' | 'broker'; sortOrder: number }[];
  participantsList: { userId: number; displayName: string; role: 'funder' | 'borrower' | 'broker'; sortOrder: number }[];
  setParticipantsList: (fn: (list: any[]) => any[]) => void;
  ledgerMembers: { userId: number; displayName: string; memberRole: string }[];
  participantsLoading: boolean;
  saveParticipantsMutation: any;
  ROLE_OPTIONS: { value: 'funder' | 'borrower' | 'broker'; label: string; color: string }[];
  activeUserTab: number | 'all';
  // 弹窗状态（提升到父组件，防止子组件重渲染时 state 被重置）
  showCollateralInfo: boolean;
  setShowCollateralInfo: (v: boolean) => void;
  showMarginInfo: boolean;
  setShowMarginInfo: (v: boolean) => void;
}

function FinanceOrderCard({
  order,
  livePrices,
  cnyRate: liveCnyRate,
  totalPaid,
  nativePaidLabel,
  openedPaymentList,
  currentUser,
  isAdmin,
  realMembers,
  ledgerId,
  showPaymentPanel,
  setShowPaymentPanel,
  paymentForm,
  setPaymentForm,
  showPaymentDatePicker,
  setShowPaymentDatePicker,
  handleAddPayment,
  deletePaymentMutation,
  addPaymentMutation,
  updateMutation,
  openEdit,
  setConfirmDeleteId,
  setConfirmSettleId,
  getPaymentLabel,
  showParticipantsPanel,
  handleOpenParticipants,
  handleAddParticipant,
  handleSaveParticipants,
  handleRemoveSaved,
  savedParticipants,
  activeUserTab,
  participantsList,
  setParticipantsList,
  ledgerMembers,
  participantsLoading,
  saveParticipantsMutation,
  ROLE_OPTIONS,
  showCollateralInfo,
  setShowCollateralInfo,
  showMarginInfo,
  setShowMarginInfo,
}: FinanceOrderCardProps) {
  const orderCnyRate = financeCardFxRate(order, liveCnyRate) ?? Number.NaN;
  const [showStatusSheet, setShowStatusSheet] = useState(false);
  const [showPaymentHistory, setShowPaymentHistory] = useState(false);
  const paymentHistoryQuery = trpc.ledger.financeGetInterestPayments.useQuery(
    { ledgerId, orderId: order.id as number },
    { enabled: showPaymentHistory && !!ledgerId, staleTime: 0 }
  );
  // showCollateralInfo 和 showMarginInfo 已提升到父组件，通过 props 传入
  // 共享订单（参与者视角）用参与者各自的利率/计息基数/起息日；自己的订单用订单本身参数
  const _isGreen = !!(order._fromFunder || order._isParticipant);
  const _accBase = _isGreen ? (order.participantInfo?.commissionBase ?? order.interest_base) : order.interest_base;
  const _accRate = _isGreen ? (order.participantInfo?.commissionRate ?? order.interest_rate_annual) : order.interest_rate_annual;
  const _accStart = _isGreen ? (order.participantInfo?.commissionStartDate ?? order.interest_start_date) : order.interest_start_date;
  const interestEndAt = resolveFunderInterestEndDate(order);
  // 每张卡片独立调用 useAccruedInterest（Hook 必须在组件顶层）
  const accrued = useAccruedInterest(
    (order.status === 'active' || interestEndAt) ? _accBase : null,
    (order.status === 'active' || interestEndAt) ? _accRate : null,
    (order.status === 'active' || interestEndAt) ? _accStart : null,
    interestEndAt
  );

  const rateStr = String((_isGreen ? (order.participantInfo?.commissionRate ?? order.interest_rate_annual) : order.interest_rate_annual) || '');
  const isNegRate = rateStr.startsWith('-');
  const rateAbs = isNegRate ? parseFloat(rateStr.slice(1)).toFixed(0) : (rateStr ? parseFloat(rateStr).toFixed(0) : '');
  const rateSign = isNegRate ? '-' : '+';
  const isSettled = order.status === 'settled';
  const coinColor = COIN_COLORS[order.coin as CoinType] || '#6B7280';

  // 解析 display_config
  const orderDc: Record<string, boolean | number> = (() => {
    try {
      if (!order.display_config) return {};
      return typeof order.display_config === 'string' ? JSON.parse(order.display_config) : order.display_config;
    } catch(e) { return {}; }
  })();

  // 计算担保物数组
  let collateralAssets: { coin: string; qty: string }[] = [];
  try {
    const rawCA = order.collateral_assets;
    if (rawCA) {
      const parsed = typeof rawCA === 'string' ? JSON.parse(rawCA) : rawCA;
      if (Array.isArray(parsed)) collateralAssets = parsed;
    }
  } catch {}
  if (collateralAssets.length === 0 && order.collateral_coin && order.collateral_qty) {
    collateralAssets = [{ coin: order.collateral_coin, qty: String(parseFloat(order.collateral_qty)) }];
  }

  // 左栏数值计算
  const qty = parseFloat(order.buy_quantity || '0');
  const price = parseFloat(order.buy_price || '0');
  const totalU = qty > 0 && price > 0 ? qty * price : parseFloat(order.amount || '0');
  const isGreenOrder = !!(order._fromFunder || order._isParticipant);
  const baseCur = financeCardCurrency(order.interest_base_currency);
  // 绿色订单使用 interest_rate_currency（与 FunderManagement 一致）
  const rateCur = isGreenOrder ? financeCardCurrency(order.interest_rate_currency) : baseCur;
  const interestUnit = rateCur === 'CNY' ? '元' : 'U';
  const altUnit = rateCur === 'CNY' ? 'U' : '元';
  // 折算逻辑：绿色订单支持跨货币折算
  const convertAccrued = (val: number): number => financeCardConvert(val, baseCur, rateCur, orderCnyRate) ?? Number.NaN;
  const convertAlt = (val: number): number => financeCardConvert(val, rateCur, rateCur === 'CNY' ? 'USDT' : 'CNY', orderCnyRate) ?? Number.NaN;
  const displayAccrued = convertAccrued(accrued);
  const displayPaid = convertAccrued(totalPaid);
  const altAccrued = convertAlt(displayAccrued);
  const altPaid = convertAlt(displayPaid);
  const usesContractInterestPrepayment = !_isGreen && usesFunderContractInterestPrepayment(order);

  // 持有时长——已结清订单冻结在 settled_at 时刻
  const holdDurationLabel = (() => {
    if (!order.buy_date) return null;
    if (order.status !== 'active' && !order.settled_at) return null;
    const endTs = order.settled_at ? new Date(order.settled_at).getTime() : Date.now();
    const elapsed = endTs - new Date(order.buy_date + 'T00:00:00').getTime();
    if (elapsed < 0) return null;
    const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
  })();

  // 担保价值计算（使用 livePrices）
  let collateralValue = 0;
  let collateralValueKnown = true;
  const collateralItemValues: (number | null)[] = [];
  for (const item of collateralAssets) {
    const value = financeCardAssetValue(item, livePrices, orderCnyRate);
    collateralItemValues.push(value);
    if (value === null) collateralValueKnown = false;
    else collateralValue += value;
  }

  // 解析外借资金
  let lentOutAssets: { coin: string; qty: string }[] = [];
  try {
    const rawLA = order.lent_out_assets;
    if (rawLA) {
      const parsed = typeof rawLA === 'string' ? JSON.parse(rawLA) : rawLA;
      if (Array.isArray(parsed)) lentOutAssets = parsed;
    }
  } catch {}

  // 计算外借资金折算U值
  let lentOutValueU = 0;
  for (const la of lentOutAssets) {
    const value = financeCardAssetValue(la, livePrices, orderCnyRate);
    lentOutValueU += value ?? Number.NaN;
  }

  // 风险敞口计算（计息基数统一折算为U）
  const interestBaseRaw = order.interest_base ? Number(order.interest_base) : totalU;
  const interestBaseNum = financeCardConvert(interestBaseRaw, baseCur, 'USDT', orderCnyRate) ?? Number.NaN;
  const liveP = livePrices[order.coin] ?? null;
  const currentValue = financeCardAssetValue({ coin: order.coin, qty: String(qty) }, livePrices, orderCnyRate);
  const isShort = (order as any).trade_direction === 'short';
  // 浮动盈亏 = 当前持仓市値(U) - 计息基数(U)；做空时取反（跌了是盈，涨了是亏）
  const floatPnl = currentValue !== null
    ? (isShort ? interestBaseNum - currentValue : currentValue - interestBaseNum)
    : null;
  // 将利息统一折算为U（accrued单位跟interest_base一致，totalPaid单位也interest_base一致）
  const accruedInU = financeCardConvert(accrued, baseCur, 'USDT', orderCnyRate) ?? Number.NaN;
  const totalPaidInU = financeCardConvert(totalPaid, baseCur, 'USDT', orderCnyRate) ?? Number.NaN;
  const principalLentOut = isPrincipalLentOutForDisplay(order);
  const exposure = financeCardExposure({
    collateral: collateralValueKnown ? collateralValue : null, floatPnl,
    accrued: accruedInU, paid: totalPaidInU, lentOut: lentOutValueU,
    principal: principalLentOut ? interestBaseNum : 0,
  }) ?? Number.NaN;
  const isSufficient = exposure >= 0;

  return (
    <div
      className="bg-white rounded-2xl overflow-hidden relative"
      style={(order._fromFunder || order._isParticipant)
        ? { border: '1px solid #86EFAC', boxShadow: '0 1px 6px rgba(34,197,94,0.08)' }
        : { border: '1px solid #E8EDFF', boxShadow: '0 1px 4px rgba(26,35,64,0.05)' }}
    >
      {!Number.isFinite(exposure) && <p className="px-4 py-2 text-xs text-amber-700">报价/换汇估值待更新；原币数量和金额保留，风险合计暂不确定。</p>}
      {isSettled && (
        <div className="absolute inset-0 pointer-events-none select-none flex items-center justify-center" style={{ backgroundColor: 'rgba(220,38,38,0.06)', zIndex: 10 }}>
          <div style={{ border: '3px solid rgba(220,38,38,0.35)', color: 'rgba(220,38,38,0.35)', borderRadius: '8px', padding: '8px 24px', fontSize: '28px', fontWeight: 800, letterSpacing: '6px', lineHeight: '1.4', whiteSpace: 'nowrap', transform: 'rotate(-15deg)' }}>
            已结清
          </div>
        </div>
      )}

      {/* 卡片顶部：标签行 + 操作按钮 */}
      <div className="flex items-center justify-between px-4 py-2.5" style={{ borderBottom: '1px solid #F3F4F6', backgroundColor: (order._fromFunder || order._isParticipant) ? '#F0FDF4' : '#FAFBFF' }}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: coinColor }}>
            {order.coin}
          </span>
          {isAdmin ? (
            <button
              onClick={() => setShowStatusSheet(true)}
              className="text-xs px-1.5 py-0.5 rounded-full font-medium transition-opacity hover:opacity-70"
              style={
                order.status === 'active'
                  ? { backgroundColor: '#EEF4FF', color: '#1A56DB' }
                  : order.status === 'settled'
                  ? { backgroundColor: '#F0FDF4', color: '#16A34A' }
                  : { backgroundColor: '#F9FAFB', color: '#9CA3AF' }
              }
            >
              {STATUS_OPTIONS.find(s => s.value === order.status)?.label || order.status}
            </button>
          ) : (
            <span
              className="text-xs px-1.5 py-0.5 rounded-full font-medium"
              style={
                order.status === 'active'
                  ? { backgroundColor: '#EEF4FF', color: '#1A56DB' }
                  : order.status === 'settled'
                  ? { backgroundColor: '#F0FDF4', color: '#16A34A' }
                  : { backgroundColor: '#F9FAFB', color: '#9CA3AF' }
              }
            >
              {STATUS_OPTIONS.find(s => s.value === order.status)?.label || order.status}
            </span>
          )}
          {(() => {
            const m = (realMembers as any[])?.find((m: any) => m.userId === order.user_id);
            const name = m ? (m.username + (m.realName && m.realName !== m.username ? ` (${m.realName})` : '')) : null;
            if (!name) return null;
            return (
              <span className="text-xs font-medium px-1.5 py-0.5 rounded-full" style={{ backgroundColor: '#F3F4F6', color: '#374151' }}>
                {name}
              </span>
            );
          })()}
          {order.asset_type && (
            <span className="text-[10px] px-1.5 py-0.5 font-medium" style={{ border: '1px solid #D1D5DB', borderRadius: '3px', color: '#1A1A1A', backgroundColor: 'transparent' }}>
              {order.asset_type === 'stock' ? '股票' : '数字币'}
            </span>
          )}
          {/* 方向标签已移至左栏持币量下方 */}
          {order.owner_label && (
            <span className="text-[10px] px-1.5 py-0.5 font-medium" style={{ border: '1px solid #D1D5DB', borderRadius: '3px', color: '#1A1A1A', backgroundColor: 'transparent' }}>
              {order.owner_label}
            </span>
          )}
          {(() => {
            try {
              const t = (order as any).tags;
              const tags: string[] = Array.isArray(t) ? t : (typeof t === 'string' && t ? JSON.parse(t) : []);
              return tags.map((tag, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 font-medium" style={{ border: '1px solid #D1D5DB', borderRadius: '3px', color: '#1A1A1A', backgroundColor: 'transparent' }}>
                  {tag}
                </span>
              ));
            } catch { return null; }
          })()}
        </div>
        <div className="flex items-center gap-0.5">
          {isAdmin && !order._isParticipant && !order._fromFunder && (
            <button
              onClick={() => handleOpenParticipants(order.id)}
              className="flex items-center gap-0.5 px-1.5 py-1 ml-0.5 rounded-full transition-colors"
              style={{
                background: showParticipantsPanel === order.id ? '#1A56DB' : (order._participantCount > 0 ? '#DCFCE7' : '#E0E7FF'),
                color: showParticipantsPanel === order.id ? '#fff' : (order._participantCount > 0 ? '#16A34A' : '#1A56DB'),
              }}
              title="参与方设置"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              {(order._participantCount ?? 0) > 0 && (
                <span className="text-[10px] font-bold leading-none">×{order._participantCount}</span>
              )}
            </button>
          )}
          {isAdmin && !order._isParticipant && !order._fromFunder && (activeUserTab === 'all' || Number(order.user_id) === Number(activeUserTab)) && (
            <button
              onClick={() => openEdit(order)}
              className="p-1.5 ml-1 text-gray-300 hover:text-blue-500 rounded-lg hover:bg-blue-50 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {isAdmin && !order._isParticipant && !order._fromFunder && !isSettled && (
            <button
              onClick={() => setConfirmSettleId(order.id)}
              className="px-2 py-1 text-xs rounded-lg font-medium transition-colors"
              style={{ backgroundColor: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA' }}
              title="标记为已结清"
            >
              结清
            </button>
          )}
          {isAdmin && !order._isParticipant && !order._fromFunder && (
            <button
              onClick={() => setConfirmDeleteId(order.id)}
              className="p-1.5 text-gray-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
              title="删除订单"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 主体：左右两栏布局 */}
      <div className="flex">

        {/* 左栏：持有资产 */}
        <div className="flex-1 p-4 pr-3">
          <div className="flex items-center gap-0.5 mb-0.5">
            <span className="text-[10px] font-medium" style={{ color: isGreenOrder ? '#16A34A' : '#3B82F6' }}>
              {principalLentOut
                ? (() => {
                    const optInfo = (() => { try { const oi = order.option_info; return typeof oi === 'string' ? JSON.parse(oi) : oi; } catch { return null; } })();
                    const unit = order.asset_type === 'crypto_option' ? (optInfo?.coin || 'ETH') : order.asset_type === 'stock' ? (baseCur === 'CNY' ? '元' : 'U') : order.coin;
                    return `借出资产 (${unit})`;
                  })()
                : (isGreenOrder ? '持有资产' : '融资资产')}
            </span>
            {!isGreenOrder && !principalLentOut && <span className="text-[10px] text-gray-400">({order.finance_type === '自负盈亏' ? '自负盈亏 100%部分' : '保本分成 50%部分'})</span>}
            {order.asset_type === 'crypto' && order.trade_direction && (
              <span className="ml-1 text-[10px] font-bold px-1.5 py-0" style={{ borderRadius: '4px', color: '#fff', backgroundColor: order.trade_direction === 'long' ? '#DC2626' : '#16A34A' }}>
                {order.trade_direction === 'long' ? '多' : '空'}
              </span>
            )}
            {order.order_fill_status === 'pending' && (
              <span className="ml-1 text-[10px] font-bold px-1.5 py-0.5" style={{ borderRadius: '4px', color: '#fff', backgroundColor: '#F97316' }}>挂单中</span>
            )}
          </div>
          {/* 持币量大数字 */}
          <div className="min-h-9 flex flex-col justify-center">
            <div className="flex items-baseline gap-1 flex-wrap">
              <span className="text-2xl font-bold tabular-nums leading-tight" style={{ color: '#1A2340' }}>
                {isGreenOrder && order.asset_type === 'stock'
                  ? (order.amount !== null && order.amount !== undefined && order.amount !== '' ? totalU.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '0')
                  : (order.buy_quantity !== null && order.buy_quantity !== undefined && order.buy_quantity !== '' ? formatCoinQty(qty, order.coin) : '0')}
              </span>
              <span className="text-xs font-semibold" style={{ color: '#1A2340' }}>{order.coin}</span>

            </div>
            {isGreenOrder && order.asset_type === 'stock' ? (
              totalU > 0 && order.coin === 'CNY' && (
                <div className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate((totalU / orderCnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} U</div>
              )
            ) : (
              liveP && qty > 0 && (
                <div className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate((order.coin === 'CNY' ? (qty / orderCnyRate) : (qty * liveP)), 'toLocaleString', undefined, { maximumFractionDigits: order.coin === 'CNY' ? 0 : 2 })} U</div>
              )
            )}
          </div>

          {/* 订单信息列表 */}
          <div className="space-y-0.5 text-xs">
            {orderDc.buyPrice !== false && price > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">买入币价</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{price.toLocaleString()} U</span>
              </div>
            )}
            {orderDc.buyValue !== false && totalU > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">买入价值</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{totalU.toLocaleString(undefined, { maximumFractionDigits: 2 })} {order.coin === 'CNY' ? '元' : 'U'}</span>
              </div>
            )}
            {orderDc.interestBase !== false && order.interest_base && parseFloat(order.interest_base) > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">计息基数</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>
                  {parseFloat(order.interest_base).toLocaleString(undefined, { maximumFractionDigits: 2 })} {baseCur === 'CNY' ? '元' : 'U'}
                </span>
              </div>
            )}
            {orderDc.todayPrice !== false && order.coin !== 'CNY' && order.coin !== 'USDT' && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">当前币价</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{liveP != null ? liveP.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' U' : '---'}</span>
              </div>
            )}
            {orderDc.floatPnl && floatPnl !== null && order.order_fill_status !== 'pending' && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">浮动盈亏</span>
                <span className="font-medium tabular-nums" style={{ color: floatPnl >= 0 ? '#DC2626' : '#16A34A' }}>
                  {floatPnl >= 0 ? '+' : ''}{formatFxEstimate(floatPnl, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U
                </span>
              </div>
            )}
            {orderDc.buyDate !== false && order.buy_date && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">开仓时间</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{order.buy_date}</span>
              </div>
            )}
            {orderDc.holdDuration !== false && holdDurationLabel && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">持有时长</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{holdDurationLabel}</span>
              </div>
            )}
            {orderDc.orderNo !== false && order.order_no && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">订单编号</span>
                <span className="font-mono" style={{ color: '#9CA3AF', letterSpacing: '0.05em' }}>{order.order_no}</span>
              </div>
            )}
            {orderDc.interestPaymentType !== false && order.interest_payment_type && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">付息方式</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{getPaymentLabel(order.interest_payment_type)}</span>
              </div>
            )}
            {order.storage_account && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">存放账号</span>
                <span className="font-medium truncate ml-2" style={{ color: '#4B5563' }}>{order.storage_account}</span>
              </div>
            )}
          </div>
        </div>

        {/* 中间分隔线 */}
        <div className="w-px my-3" style={{ backgroundColor: '#E8EFFF' }} />

        {/* 右栏：待结利息 */}
        <div className="p-4 pl-3 flex flex-col shrink-0" style={{ width: 'auto', minWidth: '160px', maxWidth: '200px' }}>
          {/* 标题 */}
          {orderDc.accruedInterest !== false ? (
            <>
              <div className="flex items-center gap-1 mb-0.5" style={{ height: '16px' }}>
                <span className="text-[10px]" style={{ color: '#3B82F6' }}>{isGreenOrder ? '待结利息' : '待付利息'}</span>
                {rateAbs && <span className="text-[10px] text-gray-400">(年化 {isNegRate ? '-' : ''}{rateAbs}%)</span>}
              </div>
              {!Number.isFinite(displayAccrued) && <div className="text-[10px] text-gray-500">原币利息 {formatFxEstimate(accrued, 'toFixed', 2)} {baseCur === 'CNY' ? '元' : 'U'}；换汇待更新</div>}
              {/* 待结利息大数字 */}
              <div className="min-h-9 flex flex-col justify-center">
                <div className="flex items-baseline gap-0.5">
                  <span className="text-2xl font-bold tabular-nums leading-tight" style={{ color: displayAccrued === 0 ? '#1A2340' : '#059669', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                    {isGreenOrder
                      ? (displayAccrued === 0 ? '' : (isNegRate ? '-' : '+'))
                      : (displayAccrued > 0 ? '-' : '')}{Number.isFinite(displayAccrued) ? formatFunderPendingInterest(displayAccrued, usesContractInterestPrepayment) : formatFxEstimate(displayAccrued, 'toFixed', 2)}
                  </span>
                  <span className="text-xs font-semibold" style={{ color: '#1A2340' }}>{interestUnit}</span>
                </div>
                <div className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{isGreenOrder ? (displayAccrued === 0 ? '' : (isNegRate ? '-' : '+')) : (altAccrued > 0 ? '-' : '')}{Number.isFinite(altAccrued) ? formatFunderPendingInterest(altAccrued, usesContractInterestPrepayment) : formatFxEstimate(altAccrued, 'toFixed', 2)} {altUnit}</div>
              </div>
            </>
          ) : <div style={{ height: '16px' }} />}
          {/* 明细行 */}
          <div className="space-y-0.5 text-xs">
            {orderDc.paidInterest !== false && (
              <>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-gray-400 whitespace-nowrap">
                    {isGreenOrder ? '已结利息' : '已付利息'}
                    {(totalPaid > 0 || !Number.isFinite(totalPaid)) && (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); setShowPaymentHistory(true); }}
                        className="w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold leading-none"
                        style={{ background: 'rgba(60,35,0,0.75)', color: '#F5C842', border: 'none', cursor: 'pointer', lineHeight: 1, boxShadow: '0 1px 2px rgba(0,0,0,0.15)' }}
                      >!</button>
                    )}
                  </span>
                  <span className="font-medium" style={{ color: '#4B5563' }}>
                    {Number.isFinite(displayPaid) ? <>{formatFxEstimate(displayPaid, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {interestUnit}</> : <>{Number.isFinite(totalPaid) ? `${totalPaid.toFixed(2)} ${baseCur === 'CNY' ? '元' : 'U'}` : nativePaidLabel || '原币记录可查看'}（换汇待更新）</>}
                  </span>
                </div>
                {/* 已付利息只读弹窗 */}
                {showPaymentHistory && (
                  <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowPaymentHistory(false)}>
                    <div className="rounded-2xl p-4 w-80 max-h-[70vh] overflow-y-auto" style={{ background: '#F9FAFB', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-bold" style={{ color: '#1A2340' }}>{isGreenOrder ? '已结利息记录' : '已付利息记录'}</span>
                        <button onClick={() => setShowPaymentHistory(false)} className="text-gray-400 text-lg leading-none">×</button>
                      </div>
                      {paymentHistoryQuery.isLoading && <div className="text-xs text-gray-400 text-center py-4">加载中...</div>}
                      {paymentHistoryQuery.data && (paymentHistoryQuery.data as any[]).length === 0 && (
                        <div className="text-xs text-gray-400 text-center py-4">暂无结息记录</div>
                      )}
                      {paymentHistoryQuery.data && (paymentHistoryQuery.data as any[]).length > 0 && (
                        <div className="space-y-1.5">
                          {(paymentHistoryQuery.data as any[]).map((p: any) => (
                            <div key={p.id} className="flex items-center justify-between text-xs bg-white rounded-lg px-3 py-2 shadow-sm">
                              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                <span className="font-medium" style={{ color: '#16A34A' }}>+{parseFloat(p.amount).toFixed(2)} {financeCardCurrency(p.currency) === 'CNY' ? '元' : 'U'}</span>
                                {p.note && <span className="text-gray-400 ml-1 truncate">{p.note}</span>}
                              </div>
                              <span className="text-gray-400 ml-2 flex-shrink-0">{(p.pay_date || p.payment_date || '').slice(0, 10)}</span>
                            </div>
                          ))}
                          <div className="pt-2 flex items-center justify-between border-t border-gray-100">
                            <span className="text-xs text-gray-400">共 {(paymentHistoryQuery.data as any[]).length} 笔</span>
                            <span className="text-xs font-bold" style={{ color: '#16A34A' }}>
                              原币合计 {financeCardPaidNative((paymentHistoryQuery.data as any[]).map((payment: any) => ({ orderId: order.id, currency: payment.currency, total: payment.amount })), Number(order.id))}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {(totalPaid > 0 || !Number.isFinite(totalPaid)) && (
                  <div className="flex justify-end">
                    <span className="text-gray-400">≈{formatFxEstimate(altPaid, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {altUnit}</span>
                  </div>
                )}
              </>
            )}
            {orderDc.interestStartDate !== false && order.interest_start_date && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400">计息日期</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>
                  {String(order.interest_start_date).slice(0, 10).replace(/^\d{4}-(\d{2})-(\d{2})$/, (_: string, m: string, d: string) => `${parseInt(m)}月${parseInt(d)}日`)}
                </span>
              </div>
            )}
            {/* 计息时长（绿色订单显示，与 FunderManagement 一致） */}
            {isGreenOrder && order.interest_start_date && (order.status === 'active' || interestEndAt) && (() => {
              const endTs = interestEndAt ? new Date(interestEndAt).getTime() : Date.now();
              const elapsed = endTs - new Date(String(order.interest_start_date).slice(0, 10) + 'T00:00:00').getTime();
              if (elapsed < 0) return null;
              const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
              const days = Math.floor(totalHours / 24);
              const hours = totalHours % 24;
              const label = days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
              return (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">计息时长</span>
                  <span className="font-medium" style={{ color: '#4B5563' }}>{label}</span>
                </div>
              );
            })()}
            {/* 担保货币 */}
            {orderDc.collateralCoin !== false && collateralAssets.map((a, idx) => (
              <div key={idx}>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="text-gray-400">{collateralAssets.length > 1 ? `担保货币${idx + 1}` : '担保货币'}</span>
                  <span className="font-medium" style={{ color: '#4B5563' }}>{a.qty} {a.coin}</span>
                </div>
                {collateralItemValues[idx] !== null && collateralItemValues[idx] !== undefined && (
                  <div className="flex items-center justify-between mt-0.5">
                    <span></span>
                    <span className="font-medium" style={{ color: '#4B5563' }}>≈ {(collateralItemValues[idx] as number).toLocaleString(undefined, { maximumFractionDigits: 2 })} U</span>
                  </div>
                )}
              </div>
            ))}
            {orderDc.collateralValue !== false && collateralAssets.length > 0 && collateralValueKnown && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400">{collateralAssets.length > 1 ? '担保总值' : '担保价值'}</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{collateralValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} U</span>
              </div>
            )}
            {/* 担保缺口 */}
            {orderDc.collateral !== false && collateralAssets.length > 0 && order.status === 'active' && (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">担保缺口</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowCollateralInfo(true);
                      }}
                      className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-white text-[9px] font-bold flex-shrink-0"
                      style={{ background: '#9CA3AF', lineHeight: 1 }}
                    >
                      ?
                    </button>
                  </div>
                  <span className="font-medium" style={{ color: isSufficient ? '#4B5563' : '#EF4444' }}>
                    {!Number.isFinite(exposure) ? '估值待更新' : isSufficient ? '超过100%' : `${formatFxEstimate(exposure, 'toLocaleString', undefined, { maximumFractionDigits: 0 })} U`}
                  </span>
                </div>
                {/* 担保缺口计算弹窗（与资方担保缺口弹窗居中弹窗风格一致） */}
                {/* 保证金率：担保物当前价値 ÷ 计息基数 x 100% */}
                {orderDc.marginRate !== false && collateralValueKnown && collateralAssets.length > 0 && interestBaseNum > 0 && Number.isFinite(exposure) && (() => {
                   // 新公式：(担保物市值 + 浮动盈亏 - 应付利息 + 已付利息 - 外借资金) ÷ 计息基数（全部折算为U）
                   const effectiveCollateral = floatPnl !== null
                     ? collateralValue + floatPnl - accruedInU + totalPaidInU - lentOutValueU
                     : collateralValue - accruedInU + totalPaidInU - lentOutValueU;
                   const marginRatio = effectiveCollateral / interestBaseNum;
                  const marginColor = marginRatio >= 1 ? '#16A34A' : marginRatio >= 0.5 ? '#D97706' : '#DC2626';
                  // 预警阈值判断
                  const alertThreshold = typeof orderDc.marginAlertThreshold === 'number' ? orderDc.marginAlertThreshold : null;
                  const isAlerting = alertThreshold !== null && (marginRatio * 100) < alertThreshold;
                  return (
                    <>
                      <div className="flex items-center justify-between mt-0.5">
                        <div className="flex items-center gap-1">
                          <span className="text-gray-400">保证金率</span>
                          {isAlerting && (
                            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-white text-[8px] font-bold flex-shrink-0 animate-pulse" style={{ background: '#EF4444', lineHeight: 1 }}>❗</span>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); setShowMarginInfo(true); }}
                            className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-white text-[9px] font-bold flex-shrink-0"
                            style={{ background: '#9CA3AF', lineHeight: 1 }}
                          >?</button>
                        </div>
                        <span className="font-bold" style={{ color: isAlerting ? '#EF4444' : marginColor }}>{formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%{isAlerting ? ' ⚠' : ''}</span>
                      </div>
                      {showMarginInfo && (
                        <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowMarginInfo(false)}>
                          <div className="rounded-2xl p-5 mx-4 w-full max-w-xs" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-sm font-bold" style={{ color: '#1A2340' }}>保证金率计算说明</span>
                              <button onClick={() => setShowMarginInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                            </div>
                            <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                              {/* 公式说明 */}
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                              <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>① 公式</div>
                                <div>保证金率 = (担保物市值 + 浮动盈亏 - 应付利息 + 已付利息{lentOutValueU > 0 ? ' - 外借资金' : ''}) ÷ 计息基数 × 100%</div>
                                <div className="mt-1 font-mono text-[10px]">
                                   <span style={{ color: '#3B82F6' }}>= ({formatFxEstimate(collateralValueKnown ? collateralValue : Number.NaN, 'toFixed', 2)}{floatPnl !== null ? ` + (${floatPnl >= 0 ? '+' : ''}${formatFxEstimate(floatPnl, 'toFixed', 2)})` : ''} − {formatFxEstimate(accruedInU, 'toFixed', 2)} + {formatFxEstimate(totalPaidInU, 'toFixed', 2)}{lentOutValueU > 0 ? ` − ${lentOutValueU.toFixed(2)}` : ''}) ÷ {formatFxEstimate(interestBaseNum, 'toFixed', 2)} × 100% = </span>
                                   <strong style={{ color: marginColor }}>{formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%</strong>
                                </div>
                              </div>
                              {/* 担保物明细 */}
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 担保物当前市值</div>
                                {collateralAssets.map((a, idx) => {
                                  const itemVal = collateralItemValues[idx];
                                  return (
                                    <div key={idx} className="mt-1 flex justify-between">
                                      <span className="font-mono" style={{ color: '#6B7280' }}>{a.qty} {a.coin}</span>
                                      {itemVal !== null
                                        ? <span className="font-mono font-semibold" style={{ color: '#3B82F6' }}>{(itemVal as number).toFixed(2)} U</span>
                                        : <span className="font-mono" style={{ color: '#D1D5DB' }}>暂无实时价</span>
                                      }
                                    </div>
                                  );
                                })}
                                {collateralAssets.length > 1 && (
                                  <div className="font-mono mt-1 pt-1 font-semibold" style={{ borderTop: '1px solid #D1D5DB', color: '#1A2340' }}>
                                    合计 {formatFxEstimate(collateralValueKnown ? collateralValue : Number.NaN, 'toFixed', 2)} U
                                  </div>
                                )}
                              </div>
                              {/* 评估标准 */}
                              <div className="p-2.5 rounded-lg" style={{ background: marginRatio >= 1 ? '#F0FDF4' : marginRatio >= 0.5 ? '#FFFBEB' : '#FFF1F1' }}>
                                <div className="font-semibold mb-1" style={{ color: marginRatio >= 1 ? '#16A34A' : marginRatio >= 0.5 ? '#D97706' : '#DC2626' }}>③ 风险评估</div>
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <span style={{ color: '#16A34A' }}>≥ 100%</span>
                                    <span>担保充足，风险可控</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span style={{ color: '#D97706' }}>50% ~ 100%</span>
                                    <span>担保偏低，建议补充</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span style={{ color: '#DC2626' }}>&lt; 50%</span>
                                    <span>担保严重不足，高风险</span>
                                  </div>
                                </div>
                                <div className="mt-2 font-semibold" style={{ color: marginRatio >= 1 ? '#16A34A' : marginRatio >= 0.5 ? '#D97706' : '#DC2626' }}>
                                  当前状态：{marginRatio >= 1 ? '担保充足' : marginRatio >= 0.5 ? '担保偏低，建议补充' : '担保严重不足，高风险'}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
                {showCollateralInfo && (
                  <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowCollateralInfo(false)}>
                    <div className="rounded-2xl p-5 mx-4 w-full max-w-xs" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-bold" style={{ color: '#1A2340' }}>担保缺口计算说明</span>
                        <button onClick={() => setShowCollateralInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                      </div>
                      <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                        {/* ① 浮动盈亏 */}
                        <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                          <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>① 浮动盈亏</div>
                          <div>= 当前市値 - 计息基数（正数为浮盈，负数为亏损）</div>
                          <div className="mt-1 font-mono">
                            {floatPnl !== null
                              ? <><span style={{ color: '#3B82F6' }}>= {formatFxEstimate(currentValue!, 'toFixed', 2)} - {formatFxEstimate(interestBaseNum, 'toFixed', 2)} = </span><strong style={{ color: floatPnl >= 0 ? '#DC2626' : '#16A34A' }}>{floatPnl >= 0 ? '+' : ''}{formatFxEstimate(floatPnl, 'toFixed', 2)} U{floatPnl >= 0 ? '（浮盈）' : '（亏损）'}</strong></>
                              : <span className="text-gray-400">当前市値暂无实时价格，暂无法计算浮动盈亏</span>
                            }
                          </div>
                        </div>
                        {/* ② 担保价値 */}
                        <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                          <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 担保价値</div>
                          {collateralAssets.length === 0
                            ? <div className="font-mono mt-1" style={{ color: '#9CA3AF' }}>0.00 U（无担保物）</div>
                            : <>
                                {collateralAssets.map((a, idx) => {
                                  const itemVal = collateralItemValues[idx];
                                  return (
                                    <div key={idx} className="mt-1 flex justify-between">
                                      <span className="font-mono" style={{ color: '#6B7280' }}>{a.qty} {a.coin}</span>
                                      {itemVal !== null
                                        ? <span className="font-mono font-semibold" style={{ color: '#3B82F6' }}>{itemVal.toFixed(2)} U</span>
                                        : <span className="font-mono" style={{ color: '#D1D5DB' }}>暂无实时价</span>
                                      }
                                    </div>
                                  );
                                })}
                                {collateralAssets.length > 1 && (
                                  <div className="font-mono mt-1 pt-1 font-semibold" style={{ borderTop: '1px solid #D1D5DB', color: '#1A2340' }}>
                                    合计 {formatFxEstimate(collateralValueKnown ? collateralValue : Number.NaN, 'toFixed', 2)} U
                                  </div>
                                )}
                              </>
                          }
                        </div>
                        {/* ③ 外借资金 */}
                        {lentOutValueU > 0 && (
                          <div className="p-2.5 rounded-lg" style={{ background: '#FFF7ED' }}>
                            <div className="font-semibold mb-1" style={{ color: '#EA580C' }}>③ 外借资金</div>
                            {lentOutAssets.map((la, idx) => {
                              const lq = parseFloat(la.qty);
                              const laVal = financeCardAssetValue(la, livePrices, orderCnyRate);
                              return (
                                <div key={idx} className="mt-1 flex justify-between">
                                  <span className="font-mono" style={{ color: '#6B7280' }}>{la.qty} {la.coin}</span>
                                  <span className="font-mono font-semibold" style={{ color: '#EA580C' }}>{formatFxEstimate(laVal, 'toFixed', 2)} U</span>
                                </div>
                              );
                            })}
                            {lentOutAssets.length > 1 && (
                              <div className="font-mono mt-1 pt-1 font-semibold" style={{ borderTop: '1px solid #FED7AA', color: '#EA580C' }}>
                                合计 {formatFxEstimate(lentOutValueU, 'toFixed', 2)} U
                              </div>
                            )}
                          </div>
                        )}
                        {/* ④ 风险敞口 */}
                        <div className="p-2.5 rounded-lg" style={{ background: isSufficient ? '#FFF1F1' : '#F0FDF4' }}>
                          <div className="font-semibold mb-1" style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{(lentOutValueU > 0 || principalLentOut) ? '④' : '③'} 风险敞口</div>
                          <div>担保物 + 浮动盈亏 − 待付利息 + 已付利息{lentOutValueU > 0 ? ' − 外借资金' : ''}{principalLentOut ? ' − 本金（已借出）' : ''}（正数充足，负数缺口）</div>
                          <div className="mt-1 font-mono">
                            {floatPnl !== null
                              ? <span style={{ color: '#3B82F6' }}>= {formatFxEstimate(collateralValueKnown ? collateralValue : Number.NaN, 'toFixed', 2)} + ({floatPnl >= 0 ? '+' : ''}{formatFxEstimate(floatPnl, 'toFixed', 2)}) − {formatFxEstimate(accruedInU, 'toFixed', 2)} + {formatFxEstimate(totalPaidInU, 'toFixed', 2)}{lentOutValueU > 0 ? ` − ${lentOutValueU.toFixed(2)}` : ''}{principalLentOut ? ` − ${formatFxEstimate(interestBaseNum, 'toFixed', 2)}（本金）` : ''} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(exposure, 'toFixed', 2)} U</strong></span>
                              : <span style={{ color: '#3B82F6' }}>= {formatFxEstimate(collateralValueKnown ? collateralValue : Number.NaN, 'toFixed', 2)} + ---（暂无实时价） − {formatFxEstimate(accruedInU, 'toFixed', 2)} + {formatFxEstimate(totalPaidInU, 'toFixed', 2)}{lentOutValueU > 0 ? ` − ${lentOutValueU.toFixed(2)}` : ''}{principalLentOut ? ` − ${formatFxEstimate(interestBaseNum, 'toFixed', 2)}（本金）` : ''} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(exposure, 'toFixed', 2)} U</strong></span>
                            }
                          </div>
                          <div className="mt-1.5" style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>
                            {!Number.isFinite(exposure) ? '报价/换汇估值待更新，担保风险暂不确定' : isSufficient
                              ? `担保物充足，还有 ${formatFxEstimate(exposure, 'toFixed', 2)} U 的余量空间`
                              : `担保物不足，还需补充 ${formatFxEstimate(Math.abs(exposure), 'toFixed', 2)} U 才能覆盖风险`
                            }
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
            {/* 收益分成（右栏下半） */}
            {orderDc.profitShare !== false && order.show_profit_share !== 0 && order.show_profit_share !== false && order.show_profit_share !== null && (
              <>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="text-gray-400">收益分成</span>
                  <span className="font-medium" style={{ color: '#3B82F6' }}>已开启</span>
                </div>
                {order.commission_share && orderDc.commissionShare !== false && (
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-gray-400">佣金分成</span>
                    <span className="font-medium" style={{ color: '#4B5563' }}>{order.commission_share}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>



      {/* 内部备注 */}
      {order.admin_note && (
        <div className="px-4 pb-2 text-xs text-gray-400 border-t border-gray-100 pt-2">
          内部备注：{order.admin_note}
        </div>
      )}

      {/* 结息面板 + 备注区 */}
      <div className="px-4 pt-3 pb-3 border-t border-blue-100">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium" style={{ color: '#1A2340' }}>
            {isGreenOrder ? '已结利息' : '已付利息'}：<span style={{ color: '#16A34A' }}>{formatFxEstimate(displayPaid, 'toFixed', 2)} {interestUnit}</span>
          </span>
          {isAdmin && (
          <button
            onClick={() => { setShowPaymentPanel(showPaymentPanel === order.id ? null : order.id); setPaymentForm(() => ({ amount: '', payDate: new Date().toISOString().slice(0, 10), note: '' })); }}
            className="text-xs px-3 py-1 rounded-full font-medium"
            style={{ backgroundColor: '#EEF4FF', color: '#1A56DB' }}
          >
            {showPaymentPanel === order.id ? '收起' : '+ 记录结息'}
          </button>
          )}
        </div>

        {showPaymentPanel === order.id && (
          <div className="bg-blue-50 rounded-xl p-3 mb-3 space-y-2">
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结息金额 ({interestUnit})</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={paymentForm.amount}
                  onChange={e => setPaymentForm((f: any) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                  placeholder="如：500"
                  style={{ display: 'block', boxSizing: 'border-box' }}
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结息日期</label>
                <div className="relative">
                  <button
                    onClick={() => setShowPaymentDatePicker((v: boolean) => !v)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-left focus:outline-none"
                    style={{ backgroundColor: '#fff', color: paymentForm.payDate ? '#1A2340' : '#9CA3AF', display: 'block', boxSizing: 'border-box' }}
                  >
                    {paymentForm.payDate || '选择日期'}
                  </button>
                  {showPaymentDatePicker && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => setShowPaymentDatePicker(false)}>
                      <div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}>
                        <DatePicker value={paymentForm.payDate} onChange={v => { setPaymentForm((f: any) => ({ ...f, payDate: v })); setShowPaymentDatePicker(false); }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">备注（可选）</label>
              <input
                type="text"
                value={paymentForm.note}
                onChange={e => setPaymentForm((f: any) => ({ ...f, note: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                placeholder="结息说明"
                style={{ display: 'block', boxSizing: 'border-box' }}
              />
            </div>
            <button
              onClick={() => handleAddPayment(order.id)}
              disabled={addPaymentMutation.isPending}
              className="w-full py-2 rounded-lg text-white text-sm font-medium disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
            >
              {addPaymentMutation.isPending ? '提交中...' : '确认记录'}
            </button>
          </div>
        )}

        {showPaymentPanel === order.id && openedPaymentList.length > 0 && (
          <div className="space-y-1.5">
            {openedPaymentList.map((p: any) => (
              <div key={p.id} className="flex items-center justify-between text-xs bg-gray-50 rounded-lg px-3 py-2">
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <span className="font-medium" style={{ color: '#16A34A' }}>+{parseFloat(p.amount).toFixed(2)} {financeCardCurrency(p.currency) === 'CNY' ? '元' : 'U'}</span>
                  {p.note && <span className="text-gray-400 ml-1 truncate">{p.note}</span>}
                </div>
                <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                  <span className="text-gray-400">{p.pay_date || p.payment_date}</span>
                  {(p.operatorName || p.username) && <span className="text-gray-300">·</span>}
                  {(p.operatorName || p.username) && <span className="text-gray-400">{p.operatorName || p.username}</span>}
                  <button
                    onClick={() => {
                      if (window.confirm('确认删除这条结息记录？')) {
                        deletePaymentMutation.mutate({ ledgerId, paymentId: p.id });
                      }
                    }}
                    className="p-1 rounded hover:bg-red-50 text-red-400 hover:text-red-600 transition-colors"
                    title="删除"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 公开备注区域 */}
        <FinanceNoteRow
          orderId={order.id}
          ledgerId={ledgerId}
          initialNote={order.public_note || ''}
          onSaved={(raw) => { order.public_note = raw; }}
          currentUser={currentUser ? { id: (currentUser as any).id, name: (currentUser as any).name, username: (currentUser as any).username, avatar: (currentUser as any).avatar || (realMembers as any[])?.find((m: any) => m.userId === (currentUser as any).id)?.avatar || undefined } : undefined}
          isAdmin={isAdmin}
          membersData={realMembers as any[]}
        />
      </div>

      {/* 参与方配置面板 */}
      {showParticipantsPanel === order.id && (
        <div className="mx-4 mb-3 rounded-2xl border border-blue-100 bg-blue-50 p-3">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold" style={{ color: '#1A56DB' }}>参与方设置</span>
            <button onClick={() => handleOpenParticipants(order.id)} className="text-gray-400 hover:text-gray-600 text-xs">关闭</button>
          </div>
          {participantsLoading ? (
            <div className="text-xs text-gray-400 py-2 text-center">加载中...</div>
          ) : (
            <>
              {/* 已保存的参与方列表（只读展示） */}
              {savedParticipants.length > 0 && (
                <div className="mb-3">
                  <div className="text-[10px] text-gray-400 mb-1.5">已添加</div>
                  <div className="space-y-1.5">
                    {savedParticipants.map((p) => {
                      const roleOpt = ROLE_OPTIONS.find(r => r.value === p.role);
                      return (
                        <div key={p.userId} className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white border border-gray-100">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-gray-700">{p.displayName}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium" style={{ backgroundColor: `${roleOpt?.color}18`, color: roleOpt?.color }}>{roleOpt?.label}</span>
                          </div>
                          <button
                            onClick={() => handleRemoveSaved(order.id, p.userId)}
                            disabled={saveParticipantsMutation.isPending}
                            className="text-gray-300 hover:text-red-400 transition-colors text-sm leading-none px-1"
                          >×</button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* 新增行（空白输入框） */}
              {participantsList.length > 0 && (
                <div className="mb-2">
                  <div className="text-[10px] text-gray-400 mb-1.5">新增</div>
                  <div className="space-y-1.5">
                    {participantsList.map((p, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <select
                          value={p.userId || ''}
                          onChange={e => setParticipantsList(list => list.map((item, i) => i === idx ? { ...item, userId: parseInt(e.target.value), displayName: ledgerMembers.find(m => m.userId === parseInt(e.target.value))?.displayName || '' } : item))}
                          className="flex-1 text-xs px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        >
                          <option value="">选择成员...</option>
                          {ledgerMembers
                            .filter(m => !savedParticipants.some(s => s.userId === m.userId) && !participantsList.some((q, qi) => qi !== idx && q.userId === m.userId))
                            .map(m => (
                              <option key={m.userId} value={m.userId}>{m.displayName}</option>
                            ))}
                        </select>
                        <select
                          value={p.role}
                          onChange={e => setParticipantsList(list => list.map((item, i) => i === idx ? { ...item, role: e.target.value as any } : item))}
                          className="text-xs px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                        >
                          {ROLE_OPTIONS.map(r => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                        <button onClick={() => setParticipantsList(list => list.filter((_, i) => i !== idx))} className="text-gray-300 hover:text-red-400 text-sm px-1">×</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* 添加按鈕 */}
              <div className="flex gap-1.5 mb-2.5">
                {ROLE_OPTIONS.map(r => (
                  <button
                    key={r.value}
                    onClick={() => handleAddParticipant(r.value)}
                    className="text-xs px-2.5 py-1 rounded-lg border font-medium"
                    style={{ borderColor: r.color, color: r.color, backgroundColor: `${r.color}10` }}
                  >
                    + {r.label}
                  </button>
                ))}
              </div>
              {/* 仅有新增行时才显示保存按鈕 */}
              {participantsList.length > 0 && (
                <button
                  onClick={() => handleSaveParticipants(order.id)}
                  disabled={saveParticipantsMutation.isPending}
                  className="w-full py-2 rounded-xl text-xs font-semibold text-white"
                  style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
                >
                  {saveParticipantsMutation.isPending ? '保存中...' : '保存参与方'}
                </button>
              )}
              {savedParticipants.length === 0 && participantsList.length === 0 && (
                <div className="text-xs text-gray-400 py-1 text-center">暂无参与方，点击上方按鈕添加</div>
              )}
            </>
          )}
        </div>
      )}

      {/* 状态操作底部弹窗 */}
      {showStatusSheet && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => setShowStatusSheet(false)}>
          <div className="bg-white rounded-t-2xl w-full max-w-md px-5 pt-5 pb-8" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
            <div className="text-sm font-semibold text-gray-700 mb-4 text-center">订单操作</div>
            <div className="space-y-2">
              <button
                onClick={() => {
                  updateMutation.mutate({ id: order.id, ledgerId, status: 'active' });
                  setShowStatusSheet(false);
                }}
                className="w-full py-3 rounded-xl text-sm font-medium transition-colors"
                style={{ backgroundColor: order.status === 'active' ? '#DBEAFE' : '#F3F4F6', color: order.status === 'active' ? '#1D4ED8' : '#374151' }}
              >
                持有中{order.status === 'active' ? '（当前）' : ''}
              </button>
              <button
                onClick={() => {
                  updateMutation.mutate({ id: order.id, ledgerId, status: 'settled' });
                  setShowStatusSheet(false);
                }}
                className="w-full py-3 rounded-xl text-sm font-medium transition-colors"
                style={{ backgroundColor: order.status === 'settled' ? '#DCFCE7' : '#F3F4F6', color: order.status === 'settled' ? '#16A34A' : '#374151' }}
              >
                已结清{order.status === 'settled' ? '（当前）' : ''}（利息停止计算）
              </button>
              <button
                onClick={() => {
                  if (window.confirm('确认永久删除这张订单？此操作不可恢复。')) {
                    setConfirmDeleteId(order.id);
                    setShowStatusSheet(false);
                  }
                }}
                className="w-full py-3 rounded-xl text-sm font-medium"
                style={{ backgroundColor: '#FEF2F2', color: '#DC2626' }}
              >
                删除订单（不可恢复）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
// ===== END FinanceOrderCard =====

const INTEREST_PAYMENT_OPTIONS = [
  { value: 'profit_post', label: '盈利后付' },
  { value: 'monthly_pre', label: '月付先付' },
  { value: 'monthly_post', label: '月付后付' },
  { value: 'semi_pre', label: '半年付先付' },
  { value: 'semi_post', label: '半年付后付' },
  { value: 'annual_pre', label: '年付先付' },
  { value: 'annual_post', label: '年付后付' },
  { value: 'end_post', label: '结束后付' },
];


function DatePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const selected = value ? new Date(value + 'T00:00:00') : null;
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthNames = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const prevMonth = () => { if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); } else setViewMonth(m => m - 1); };
  const nextMonth = () => { if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); } else setViewMonth(m => m + 1); };
  const handleDay = (d: number) => { const mm = String(viewMonth + 1).padStart(2, '0'); const dd = String(d).padStart(2, '0'); onChange(`${viewYear}-${mm}-${dd}`); };
  const isSelected = (d: number) => selected && selected.getFullYear() === viewYear && selected.getMonth() === viewMonth && selected.getDate() === d;
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden" style={{ backgroundColor: '#FAFBFF' }}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
        <button onClick={prevMonth} className="p-1 rounded-lg hover:bg-gray-100">
          <CalLeft className="w-4 h-4 text-gray-400" />
        </button>
        <span className="text-sm font-semibold" style={{ color: '#1A2340' }}>{viewYear}年 {monthNames[viewMonth]}</span>
        <button onClick={nextMonth} className="p-1 rounded-lg hover:bg-gray-100">
          <CalRight className="w-4 h-4 text-gray-400" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center py-1">
        {['日','一','二','三','四','五','六'].map(d => (
          <div key={d} className="text-[10px] text-gray-400 py-0.5">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 text-center pb-2 px-1">
        {cells.map((d, i) => (
          <div key={i} className="py-0.5">
            {d !== null ? (
              <button
                onClick={() => handleDay(d)}
                className="w-7 h-7 mx-auto flex items-center justify-center rounded-full text-xs font-medium"
                style={isSelected(d) ? { background: 'linear-gradient(135deg, #1A56DB, #3B82F6)', color: '#fff' } : { color: '#374151' }}
              >
                {d}
              </button>
            ) : <div className="w-7 h-7" />}
          </div>
        ))}
      </div>
      {value && (
        <div className="px-3 pb-2 text-center text-xs text-blue-500 font-medium">已选：{value}</div>
      )}
    </div>
  );
}

const emptyForm = {
  coin: 'BTC' as CoinType,
  amount: '',
  amountCurrency: 'USDT' as CoinType,
  buyPrice: '',
  buyDate: '',
  buyQuantity: '',
  storageAccount: '',
  counterparty: '',
  interestBase: '',
  interestBaseCurrency: 'USDT' as 'USDT' | 'CNY',
  interestStartDate: '',
  interestRateAnnual: '',
  interestRateSign: '+' as '+' | '-',
  interestPaymentType: '',
  publicNote: '',
  adminNote: '',
  status: 'active',
  collateralCoin: 'BTC' as CoinType,
  collateralQty: '',
  collateralAssets: [] as { coin: string; qty: string; note?: string; source?: string }[],
  lentOutAssets: [] as { coin: string; qty: string }[],
  financeType: '保本分成' as '保本分成' | '自负盈亏',
  showProfitShare: true,
  commissionShare: '',
  commissionRate: '',
  commissionBase: '',
  commissionStartDate: '',
  assetType: '' as '' | 'stock' | 'crypto',
  tradeDirection: null as null | 'long' | 'short',
  ownerLabel: '',
  interestRateCurrency: 'USDT' as 'USDT' | 'CNY',
  tags: [] as string[],
  principalLentOut: false,
  orderFillStatus: 'filled' as 'pending' | 'filled',
};

// ===== 订单公开备注组件 =====
interface FNoteItem { text: string; time: string; userId?: number; userName?: string; userAvatar?: string;  _scope?: string;}
function parseFNotes(raw: string): FNoteItem[] {
  if (!raw) return [];
  try { const p = JSON.parse(raw); if (Array.isArray(p)) return p as FNoteItem[]; } catch {}
  return [{ text: raw, time: '' }];
}
function formatFNoteTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth()+1}月${d.getDate()}日 ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
function FNoteAvatar({ name, avatar }: { name?: string; avatar?: string }) {
  if (avatar) return <img src={avatar} alt={name || ''} className="w-5 h-5 rounded-full object-cover shrink-0" style={{ border: '1px solid #E0E7FF' }} />;
  if (!name) return <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center" style={{ backgroundColor: '#E5E7EB' }}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>;
  const initials = name.slice(0, 1).toUpperCase();
  const colors = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'];
  const color = colors[name.charCodeAt(0) % colors.length] || '#6366F1';
  return <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: color }}>{initials}</div>;
}
function FinanceNoteRow({ orderId, ledgerId, initialNote, onSaved, currentUser, isAdmin, membersData }: { orderId: number; ledgerId: number; initialNote: string; onSaved: (note: string) => void; currentUser?: { id: number; name?: string; username?: string; avatar?: string }; isAdmin?: boolean; membersData?: any[] }) {
  const [notes, setNotes] = useState<FNoteItem[]>(() => parseFNotes(initialNote));
  const [expanded, setExpanded] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const updateNote = trpc.ledger.financeUpdatePublicNote.useMutation();
  const updateFunderNote = trpc.ledger.funderUpdatePublicNote.useMutation();
  const canEdit = (note: FNoteItem) => isAdmin || (currentUser && note.userId && note.userId === currentUser.id);
  const saveNotes = async (newNotes: FNoteItem[]) => {
    setSaving(true);
    try {
      const raw = JSON.stringify(newNotes);
      const canonical = ledgerId === 52
        ? resolveSavedFunderNote(await updateFunderNote.mutateAsync({ id: orderId, ledgerId, publicNote: JSON.stringify(selectFunderNotesForScope(newNotes, 'main')) }))
        : (await updateNote.mutateAsync({ id: orderId, ledgerId, publicNote: raw }), raw);
      setNotes(parseFNotes(canonical));
      onSaved(canonical);
    } finally { setSaving(false); }
  };
  const handleSaveEdit = async (idx: number) => {
    if (!editValue.trim()) return;
    await saveNotes(notes.map((n, i) => i === idx ? { ...n, text: editValue.trim(), time: new Date().toISOString() } : n));
    setEditingIdx(null);
  };
  const handleAddNote = () => {
    const newNotes = [...notes, { text: '', time: new Date().toISOString(), userId: currentUser?.id, userName: currentUser?.name || currentUser?.username, userAvatar: currentUser?.avatar || undefined }];
    setNotes(newNotes); setEditingIdx(newNotes.length - 1); setEditValue(''); setExpanded(true);
  };
  const handleSaveNew = async (idx: number) => {
    if (!editValue.trim()) { setNotes(notes.filter((_, i) => i !== idx)); setEditingIdx(null); return; }
    await saveNotes(notes.map((n, i) => i === idx ? { ...n, text: editValue.trim(), time: new Date().toISOString() } : n));
    setEditingIdx(null);
  };
  const handleDelete = async (idx: number) => {
    await saveNotes(notes.filter((_, i) => i !== idx));
  };
  return (
    <div className="px-3 py-2 text-xs mt-2 rounded-xl" style={{ backgroundColor: '#F8FBFF', border: '1px solid #DBEAFE' }} onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between cursor-pointer select-none" onClick={() => setExpanded(v => !v)}>
        <div className="flex items-center gap-1.5">
          <span className="shrink-0 text-xs font-bold" style={{ color: '#6B7280' }}>公开备注</span>
          {notes.length > 0 && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full" style={{ backgroundColor: '#EEF2FF', color: '#6366F1' }}>{notes.length}</span>}
        </div>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}><polyline points="6 9 12 15 18 9" /></svg>
      </div>
      {expanded && (
        <div className="mt-1.5">
          {notes.length === 0 && <div style={{ color: '#C0C8D8' }} className="py-1">暂无备注</div>}
          {notes.map((note, idx) => (
            <div key={idx}>
              {idx > 0 && <div style={{ borderTop: '1px solid #E8EFFF' }} className="my-1" />}
              {editingIdx === idx ? (
                <div className="flex items-center gap-1 py-0.5">
                  <input autoFocus className="flex-1 text-xs border rounded px-1.5 py-0.5 outline-none" style={{ borderColor: '#C7D7FF', color: '#1A2340', minWidth: 0 }} value={editValue} onChange={e => setEditValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { note.text ? handleSaveEdit(idx) : handleSaveNew(idx); } if (e.key === 'Escape') { setEditingIdx(null); if (!note.text) setNotes(notes.filter((_, i) => i !== idx)); } }} placeholder="输入备注..." maxLength={200} />
                  <button onClick={() => note.text ? handleSaveEdit(idx) : handleSaveNew(idx)} disabled={saving} className="shrink-0 text-xs px-2 py-0.5 rounded" style={{ background: '#3B82F6', color: '#fff' }}>{saving ? '...' : '保存'}</button>
                  <button onClick={() => { setEditingIdx(null); if (!note.text) setNotes(notes.filter((_, i) => i !== idx)); }} className="shrink-0 text-xs px-1.5 py-0.5 rounded" style={{ background: '#F3F4F6', color: '#6B7280' }}>取消</button>
                </div>
              ) : (
                <div className="py-0.5">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <FNoteAvatar name={note.userName || (!note.userId ? ((membersData as any[])?.find((m: any) => m.role === 'owner')?.nickname || (membersData as any[])?.find((m: any) => m.role === 'owner')?.username || '') : '')} avatar={note.userAvatar || (note.userId ? (membersData as any[])?.find((m: any) => m.userId === note.userId)?.avatar || undefined : ((membersData as any[])?.find((m: any) => m.role === 'owner')?.avatar || currentUser?.avatar || undefined))} />
                    {note.userName && <span className="text-[10px] font-medium" style={{ color: '#6B7280' }}>{note.userName}</span>}
                    {note.time && <span className="text-[10px]" style={{ color: '#C0C8D8' }}>{formatFNoteTime(note.time)}</span>}
                    {canEdit(note) && (
                      <div className="ml-auto flex items-center gap-1">
                        <button onClick={() => { setEditingIdx(idx); setEditValue(note.text); }} className="p-0.5" title="编辑">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button onClick={() => handleDelete(idx)} className="p-0.5" title="删除">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="pl-6 break-all" style={{ color: '#4B5563' }}>{note.text}</div>
                </div>
              )}
            </div>
          ))}
          <div style={{ borderTop: notes.length > 0 ? '1px solid #E8EFFF' : 'none' }} className="mt-1 pt-1">
            <button type="button" onClick={handleAddNote} className="flex items-center gap-1" style={{ color: '#9CA3AF' }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
              <span style={{ fontSize: '11px' }}>添加备注</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
// ===== END FinanceNoteRow =====

interface FinanceManagementProps {
  ledgerIdProp?: number;
  hideHeader?: boolean;
}

export default function FinanceManagement({ ledgerIdProp, hideHeader }: FinanceManagementProps = {}) {
  const [, params] = useRoute("/ledger/:id/finance-management");
  const [, routeParams2] = useRoute("/ledger/:id/finance-unified");
  const [, setLocation] = useLocation();
  const ledgerId = ledgerIdProp || (params?.id ? parseInt(params.id) : (routeParams2?.id ? parseInt(routeParams2.id) : 0));
  // 观察视角：从 URL ?viewAs=xxx 读取
  const urlSearchParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const viewAsUserId = urlSearchParams.get('viewAs') ? parseInt(urlSearchParams.get('viewAs')!) : undefined;

  const DEFAULT_DISPLAY_CONFIG: Record<string, boolean | number> = {
    buyPrice: true,
    buyValue: true,
    interestBase: true,
    buyDate: true,
    todayPrice: true,
    holdDuration: true,
    orderNo: true,
    accruedInterest: true,
    paidInterest: true,
    interestStartDate: true,
    collateralCoin: true,
    collateralValue: true,
    collateral: true,
    marginRate: true,
    profitShare: true,
    commissionShare: true,
    aiIcon: false,
    assetType: true,
    showOwnerName: true,
    interestPaymentType: true,
    floatPnl: false,
  };
  const [displayConfig, setDisplayConfig] = useState<Record<string, boolean | number>>(DEFAULT_DISPLAY_CONFIG);
  const [marginAlertThreshold, setMarginAlertThreshold] = useState<string>(''); // 保证金率预警阈值（%）

  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<any>(null);
  const [formData, setFormData] = useState({ ...emptyForm });

  // 用户选择
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [userSearchText, setUserSearchText] = useState('');
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  // 用户选择历史记忆（localStorage，按最近使用排序）
  const USER_HISTORY_KEY = `finance_order_user_history_${ledgerId}`;
  const getUserHistory = (): number[] => { try { return JSON.parse(localStorage.getItem(USER_HISTORY_KEY) || '[]'); } catch { return []; } };
  const recordUserHistory = (userId: number) => { const h = getUserHistory().filter(id => id !== userId); localStorage.setItem(USER_HISTORY_KEY, JSON.stringify([userId, ...h].slice(0, 20))); };
  const [tagInput, setTagInput] = useState('');
  // 列表筛选下拉框
  const [showListDropdown, setShowListDropdown] = useState(false);

  // 日期选择器
  const [showBuyDatePicker, setShowBuyDatePicker] = useState(false);
  const [showInterestDatePicker, setShowInterestDatePicker] = useState(false);

  // 结息记录
  const [showPaymentPanel, setShowPaymentPanel] = useState<number | null>(null);
  // 用户 Tab 筛选（管理员可切换，普通成员固定看自己）
  const [activeUserTab, setActiveUserTab] = useState<number | 'all'>('all');
  // 多空方向筛选（仅数字币）
  const [filterDirection, setFilterDirection] = useState<'' | 'long' | 'short'>();
  const [paymentForm, setPaymentForm] = useState({ amount: '', payDate: new Date().toISOString().slice(0, 10), note: '' });
  const [showPaymentDatePicker, setShowPaymentDatePicker] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmSettleId, setConfirmSettleId] = useState<number | null>(null);
  // 弹窗状态提升：存储当前打开弹窗的 orderId，null 表示关闭（防止子组件因数据刷新重渲染导致弹窗自动关闭）
  const [collateralInfoOrderId, setCollateralInfoOrderId] = useState<number | null>(null);
  const [marginInfoOrderId, setMarginInfoOrderId] = useState<number | null>(null);

  const trpcUtils = trpc.useUtils();

  // 参与方相关 state
  const [showParticipantsPanel, setShowParticipantsPanel] = useState<number | null>(null);
  type ParticipantRole = 'funder' | 'borrower' | 'broker';
  type ParticipantItem = { userId: number; displayName: string; role: ParticipantRole; sortOrder: number };
  type LedgerMember = { userId: number; displayName: string; memberRole: string };
  // savedParticipants: 从数据库加载的已保存参与方（只读展示）
  const [savedParticipants, setSavedParticipants] = useState<ParticipantItem[]>([]);
  // participantsList: 当前编辑中的新增行（空白输入框）
  const [participantsList, setParticipantsList] = useState<ParticipantItem[]>([]);
  const [ledgerMembers, setLedgerMembers] = useState<LedgerMember[]>([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const ROLE_OPTIONS: { value: ParticipantRole; label: string; color: string }[] = [
    { value: 'funder', label: '资金方', color: '#1A56DB' },
    { value: 'borrower', label: '借款人', color: '#D97706' },
    { value: 'broker', label: '中间人', color: '#059669' },
  ];
  const saveParticipantsMutation = trpc.ledger.financeSaveOrderParticipants.useMutation({
    onSuccess: async (_, variables) => {
      toast.success('参与方配置已保存');
      setShowParticipantsPanel(null);
      setSavedParticipants([]);
      setParticipantsList([]);
      trpcUtils.ledger.financeGetOrderParticipants.invalidate({ orderId: variables.orderId, ledgerId });
      trpcUtils.ledger.financeGetOrders.invalidate({ ledgerId });
    },
    onError: (err) => toast.error(err.message),
  });
  const handleOpenParticipants = async (orderId: number) => {
    if (showParticipantsPanel === orderId) { setShowParticipantsPanel(null); return; }
    setShowParticipantsPanel(orderId);
    setSavedParticipants([]);
    setParticipantsList([]); // 新增行清空
    setParticipantsLoading(true);
    try {
      await trpcUtils.ledger.financeGetOrderParticipants.invalidate({ orderId, ledgerId });
      const result = await trpcUtils.ledger.financeGetOrderParticipants.fetch({ orderId, ledgerId });
      const mapped = (result.participants || []).map((p: any) => ({
        userId: p.user_id,
        displayName: (p.username || p.userName || '') + (p.realName && p.realName !== (p.username || p.userName) ? ` (${p.realName})` : '') || `用户${p.user_id}`,
        role: p.role as ParticipantRole,
        sortOrder: p.sort_order || 0,
      }));
      setSavedParticipants(mapped); // 已保存的只读展示
      setParticipantsList([]);      // 新增行始终保持空白
      const mappedMembers = (result.members || []).map((m: any) => ({
        userId: m.userId,
        displayName: (m.username || m.userName || '') + (m.realName && m.realName !== (m.username || m.userName) ? ` (${m.realName})` : '') || `用户${m.userId}`,
        memberRole: m.memberRole,
      }));
      setLedgerMembers(mappedMembers);
    } catch (e) {
      toast.error('加载参与方失败');
      setSavedParticipants([]);
      setParticipantsList([]);
    } finally {
      setParticipantsLoading(false);
    }
  };
  const handleAddParticipant = (role: ParticipantRole) => {
    setParticipantsList(list => {
      const usedIds = [...savedParticipants.map(p => p.userId), ...list.map(p => p.userId)];
      const firstAvail = ledgerMembers.find(m => !usedIds.includes(m.userId));
      return [...list, { userId: firstAvail?.userId ?? 0, displayName: firstAvail?.displayName ?? '', role, sortOrder: list.length }];
    });
  };
  const handleRemoveSaved = (orderId: number, userId: number) => {
    // 从已保存列表中删除一个，立即保存剩余的
    const remaining = savedParticipants.filter(p => p.userId !== userId);
    saveParticipantsMutation.mutate({
      orderId,
      ledgerId,
      participants: remaining.map((p, i) => ({ userId: p.userId, role: p.role, sortOrder: i })),
    });
  };
  const handleSaveParticipants = (orderId: number) => {
    // 已保存的 + 新增的，合并保存
    const newValid = participantsList.filter(p => p.userId > 0);
    const all = [
      ...savedParticipants.map((p, i) => ({ userId: p.userId, role: p.role, sortOrder: i })),
      ...newValid.map((p, i) => ({ userId: p.userId, role: p.role, sortOrder: savedParticipants.length + i })),
    ];
    saveParticipantsMutation.mutate({ orderId, ledgerId, participants: all });
  };

  // 当前登录用户信息（用于备注权限控制）
  const { data: currentUser } = trpc.auth.me.useQuery();
  const { data: ledgerData } = trpc.ledger.getLedger.useQuery({ id: ledgerId }, { enabled: !!ledgerId });
  const isAdminUser = (ledgerData as any)?.userRole === 'owner' || (ledgerData as any)?.userRole === 'admin';

  // 查询
  const { data: ordersData, isLoading: ordersLoading, refetch: refetchOrders } = trpc.ledger.financeGetOrders.useQuery(
    { ledgerId, ...(viewAsUserId ? { viewAsUserId } : {}) },
    { enabled: !!ledgerId, placeholderData: (prev: any) => prev }
  );
  const orders = Array.isArray((ordersData as any)?.orders) ? (ordersData as any).orders : (Array.isArray(ordersData) ? ordersData : []);
  const { data: members } = trpc.ledger.getMembers.useQuery(
    { ledgerId },
    { enabled: !!ledgerId }
  );
  const orderIds = orders.map((o: any) => o.id).filter(Boolean);
  const { data: interestPaymentSummary } = trpc.ledger.financeGetInterestPaymentSummary.useQuery(
    { ledgerId, orderIds },
    { enabled: !!ledgerId && orderIds.length > 0 }
  );
  // 实时 USDT/CNY 汇率（3秒刷新，用于 CNY 订单折算 U 值）
  const { data: cnyRateData } = trpc.exchange.getRate.useQuery(
    { fromcoin: 'USDT', tocoin: 'CNY', money: 1 },
    { staleTime: 1000, refetchInterval: 3000 }
  );
  // 汇率未加载时用 null，避免用默认値 7.2 先渲染错误数字
  const cnyRate = getUsdtCnyRate(cnyRateData) ?? Number.NaN;

  const createMutation = trpc.ledger.financeCreateOrder.useMutation({
    onSuccess: () => { toast.success('订单已创建'); refetchOrders(); closeForm(); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.ledger.financeUpdateOrder.useMutation({
    onSuccess: (result, vars) => {
      const syncedCount = Number((result as any)?.participantCount || 0);
      if (vars.status === 'settled') {
        toast.success(syncedCount > 0 ? `主订单及 ${syncedCount} 位参与者已同步结清` : '订单已结清');
      } else if (vars.status === 'active') {
        toast.success(syncedCount > 0 ? `主订单及 ${syncedCount} 位参与者已同步恢复` : '订单已恢复为持有中');
      } else {
        toast.success('订单已更新');
      }
      refetchOrders();
      closeForm();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateParticipantConfigMutation = trpc.ledger.funderUpdateParticipantConfig.useMutation({
    onSuccess: () => { toast.success('佣金配置已保存'); refetchOrders(); closeForm(); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = trpc.ledger.financeDeleteOrder.useMutation({
    onSuccess: () => { toast.success('订单已删除'); refetchOrders(); },
    onError: (e) => toast.error(e.message),
  });
  const addPaymentMutation = trpc.ledger.financeAddInterestPayment.useMutation({
    onSuccess: () => {
      toast.success('结息记录已添加');
      refetchOrders();
      trpcUtils.ledger.financeGetInterestPaymentSummary.invalidate();
      trpcUtils.ledger.financeGetInterestPayments.invalidate();
      setShowPaymentPanel(null);
    },
    onError: (e) => toast.error(e.message),
  });
  const deletePaymentMutation = trpc.ledger.financeDeleteInterestPayment.useMutation({
    onSuccess: () => {
      toast.success('结息记录已删除');
      refetchOrders();
      trpcUtils.ledger.financeGetInterestPaymentSummary.invalidate();
      trpcUtils.ledger.financeGetInterestPayments.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  // 实时价格（常驻，用于订单列表卡片和表单预览）
  const { data: assetSummaryData } = trpc.ledger.financeGetAssetSummary.useQuery(
    { ledgerId },
    { enabled: !!ledgerId, staleTime: 10000, refetchInterval: 10000 }
  );
  const livePrices: Record<string, number> = (assetSummaryData as any)?.livePrices ?? {};
  // 表单预览复用同一份 livePrices
  const { data: assetSummaryForm } = trpc.ledger.financeGetAssetSummary.useQuery(
    { ledgerId },
    { enabled: !!ledgerId && showForm, staleTime: 10000, refetchInterval: 10000 }
  );
  const formLivePrices: Record<string, number> = (assetSummaryForm as any)?.livePrices ?? livePrices;
  // 融资金额单位折算：以 USDT 为内部基准（买入价单位为 USDT/枚）
  // 把某币种计价的金额折算成 USDT 基准值
  const amtToUsdt = (val: number, cur: string): number => {
    if (!isFinite(val)) return NaN;
    if (cur === 'USDT' || cur === 'USD') return val;
    if (cur === 'CNY') return val / cnyRate;
    const p = formLivePrices[cur];
    return p && p > 0 ? val * p : NaN; // 其它币种：金额×该币USDT价
  };
  // 把 USDT 基准值折算成某币种计价的显示金额
  const usdtToAmt = (usdt: number, cur: string): number => {
    if (!isFinite(usdt)) return NaN;
    if (cur === 'USDT' || cur === 'USD') return usdt;
    if (cur === 'CNY') return usdt * cnyRate;
    const p = formLivePrices[cur];
    return p && p > 0 ? usdt / p : NaN;
  };

  // 表单中担保物的实时总价值
  const formComputedCollateralValue = useMemo(() => {
    const validAssets = formData.collateralAssets.filter(a => a.coin && a.qty !== '' && parseFloat(a.qty) > 0);
    if (validAssets.length === 0) return null;
    let total = 0;
    for (const a of validAssets) {
      const p = formLivePrices[a.coin];
      if (!p) return null;
      total += p * parseFloat(a.qty);
    }
    return total;
  }, [formData.collateralAssets, formLivePrices]);

  // 表单中外借资金的实时总价值（折算U）
  const formComputedLentOutValue = useMemo(() => {
    const validAssets = formData.lentOutAssets.filter(a => a.coin && a.qty !== '' && parseFloat(a.qty) > 0);
    if (validAssets.length === 0) return 0;
    let total = 0;
    for (const a of validAssets) {
      if (a.coin === 'USDT') { total += parseFloat(a.qty); }
      else if (a.coin === 'CNY') { if (finitePositive(cnyRate) === null) return null; total += parseFloat(a.qty) / cnyRate; }
      else {
        const p = formLivePrices[a.coin];
        if (p) { total += p * parseFloat(a.qty); }
      }
    }
    return total;
  }, [formData.lentOutAssets, formLivePrices, cnyRate]);

  // 表单中融资本金（计息基数）
  const formComputedAmount = formData.interestBase ? parseFloat(formData.interestBase) : null;

  const realMembers = (members as any[] || []).filter((m: any) => !m.isAiClone);
  // 当前登录用户在账本中的角色（通过 orders 返回的 user_id 推断：管理员能看到多个用户的订单）
  // 更可靠的方式：检查 members 列表中是否有多于一个用户的订单
  const uniqueOrderUserIds = Array.from(new Set(orders.map((o: any) => o.user_id)));
  // 如果 orders 中有多个不同 user_id，说明当前用户是管理员
  const amIManager = uniqueOrderUserIds.length > 1 || (realMembers.length > 0 && (() => {
    // 备用：通过 members 中找到当前用户的 role
    // 由于前端没有直接的 currentUserId，通过 orders 中自己的 user_id 来判断
    // 如果 orders 为空但有成员列表，无法判断，默认显示全部
    return false;
  })());
  // 按 activeUserTab 筛选订单
  const displayOrders = activeUserTab === 'all'
    ? orders
    : orders.filter((o: any) => {
        const isOwner = Number(o.user_id) === Number(activeUserTab);
        const isParticipant = o._participantUserIds && o._participantUserIds.map(Number).includes(Number(activeUserTab));
        // 跨角色订单（资方订单在借方页面）：只在参与方的Tab下显示，不在订单所有者的Tab下显示
        if (o._isParticipant && o.order_role && o.order_role !== 'finance') {
          return isParticipant;
        }
        return isOwner || isParticipant;
      })
      .map((o: any) => {
        if (Number(o.user_id) !== Number(activeUserTab) && o._participantUserIds && o._participantUserIds.map(Number).includes(Number(activeUserTab))) {
          return { ...o, _isParticipant: true };
        }
        return o;
      });
  // 多空方向筛选
  const directionFilteredOrders = !filterDirection
    ? displayOrders
    : displayOrders.filter((o: any) => o.asset_type === 'crypto' && o.trade_direction === filterDirection);
  // 是否存在数字币订单（决定是否显示多空筛选按钮）
  const hasCryptoOrders = displayOrders.some((o: any) => o.asset_type === 'crypto');

  // 获取有订单的用户列表（用于 Tab 展示）
  // 跨角色订单（_isParticipant 且 order_role != 'finance'）只让参与方出现在Tab，不让订单所有者出现
  const usersWithOrders = realMembers.filter((m: any) =>
    orders.some((o: any) => {
      // 如果是跨角色订单（资方订单出现在借方页面），只通过参与方关系匹配
      if (o._isParticipant && o.order_role && o.order_role !== 'finance') {
        return o._participantUserIds && o._participantUserIds.map(Number).includes(Number(m.userId));
      }
      // 普通 finance 订单：订单所有者或参与方都可以出现
      return Number(o.user_id) === Number(m.userId) || (o._participantUserIds && o._participantUserIds.map(Number).includes(Number(m.userId)));
    })
  );

  const filteredMembers = (() => {
    const history = getUserHistory();
    return realMembers
      .filter((m: any) => {
        if (m.role === 'funder') return false;
        const searchStr = ((m.username || '') + ' ' + (m.realName || '') + ' ' + (m.nickname || '')).toLowerCase();
        return searchStr.includes(userSearchText.toLowerCase());
      })
      .sort((a: any, b: any) => {
        const ai = history.indexOf(a.userId);
        const bi = history.indexOf(b.userId);
        if (ai === -1 && bi === -1) return 0;
        if (ai === -1) return 1;
        if (bi === -1) return -1;
        return ai - bi;
      });
  })();

  const selectedUser = realMembers.find((m: any) => m.userId === selectedUserId);

  function closeForm() {
    setShowForm(false);
    setEditingOrder(null);
    setFormData({ ...emptyForm });
    setSelectedUserId(null);
    setUserSearchText('');
    setShowBuyDatePicker(false);
    setShowInterestDatePicker(false);
  }

  function openCreate() {
    setEditingOrder(null);
    setFormData({ ...emptyForm });
    setSelectedUserId(null);
    setUserSearchText('');
    setShowForm(true);
  }

  function openEdit(order: any) {
    const rateStr = String(order.interest_rate_annual || '');
    const isNeg = rateStr.startsWith('-');
    setFormData({
      coin: order.coin || 'BTC',
      amount: order.amount || '',
      amountCurrency: (order.amount_currency || 'USDT') as CoinType,
      buyPrice: order.buy_price || '',
      buyDate: order.buy_date || '',
      buyQuantity: order.buy_quantity || '',
      storageAccount: order.storage_account || '',
      counterparty: order.counterparty || '',
      interestBase: order.interest_base || '',
      interestBaseCurrency: (order.interest_base_currency || 'USDT') as 'USDT' | 'CNY',
      interestStartDate: order.interest_start_date || '',
      interestRateAnnual: isNeg ? (rateStr.slice(1) === '0' ? '' : rateStr.slice(1)) : (rateStr === '0' ? '' : rateStr),
      interestRateSign: isNeg ? '-' : '+',
      interestPaymentType: order.interest_payment_type || '',
      publicNote: order.public_note || '',
      adminNote: order.admin_note || '',
      status: order.status || 'active',
      collateralCoin: (order.collateral_coin || 'BTC') as CoinType,
      collateralQty: order.collateral_qty ? String(parseFloat(order.collateral_qty)) : '',
      collateralAssets: (() => {
        try {
          const rawCA = order.collateral_assets;
          if (rawCA) {
            const parsed = typeof rawCA === 'string' ? JSON.parse(rawCA) : rawCA;
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
          }
        } catch {}
        // 兼容旧数据：将单笔 collateral_coin/qty 转为数组
        if (order.collateral_coin && order.collateral_qty) {
          return [{ coin: order.collateral_coin, qty: String(parseFloat(order.collateral_qty)) }];
        }
        return [];
      })(),
      lentOutAssets: (() => {
        try {
          const rawLA = order.lent_out_assets;
          if (rawLA) {
            const parsed = typeof rawLA === 'string' ? JSON.parse(rawLA) : rawLA;
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
          }
        } catch {}
        return [];
      })(),
      financeType: (order.finance_type || '保本分成') as '保本分成' | '自负盈亏',
      showProfitShare: order.show_profit_share !== 0 && order.show_profit_share !== false,
      commissionShare: order.commission_share || '',
      assetType: (order.asset_type || '') as '' | 'stock' | 'crypto',
      tradeDirection: (order.trade_direction as null | 'long' | 'short') || null,
      ownerLabel: '',
      interestRateCurrency: (order.interest_rate_currency || 'USDT') as 'USDT' | 'CNY',
      commissionRate: order.participantInfo?.commissionRate != null ? String(order.participantInfo.commissionRate) : '',
      commissionBase: order.participantInfo?.commissionBase != null ? String(order.participantInfo.commissionBase) : '',
      commissionStartDate: order.participantInfo?.commissionStartDate || '',
      tags: (() => {
        try {
          const t = order.tags;
          const parsed: string[] = Array.isArray(t) ? t : (typeof t === 'string' && t ? JSON.parse(t) : []);
          // 兼容旧数据：如果有owner_label且不在tags中，将其加入tags
          if (order.owner_label && !parsed.includes(order.owner_label)) {
            return [order.owner_label, ...parsed];
          }
          return parsed;
        } catch { return order.owner_label ? [order.owner_label] : []; }
      })(),
      principalLentOut: isPrincipalLentOutForDisplay(order),
      orderFillStatus: (order.order_fill_status === 'pending' ? 'pending' : 'filled') as 'pending' | 'filled',
    });
    // 加载字段展示配置
    if (order.display_config) {
      try {
        const dc = typeof order.display_config === 'string' ? JSON.parse(order.display_config) : order.display_config;
        setDisplayConfig(prev => ({ ...prev, ...dc }));
        // 加载保证金率预警阈值
        if (dc.marginAlertThreshold !== undefined && dc.marginAlertThreshold !== null) {
          setMarginAlertThreshold(String(dc.marginAlertThreshold));
        } else {
          setMarginAlertThreshold('');
        }
      } catch(e) { setMarginAlertThreshold(''); }
    } else {
      setMarginAlertThreshold('');
    }
    setSelectedUserId(order.user_id || null);
    const u = realMembers.find((m: any) => m.userId === order.user_id);
    setUserSearchText(u ? (u.username || '') : '');
    setEditingOrder(order);
    setShowForm(true);
  }

  function handleSubmit() {
    // 受邀订单：仅保存佣金配置
    if (editingOrder?.participantInfo) {
      const participantUserId = editingOrder.participantInfo.userId ?? editingOrder.participantInfo.user_id;
      if (!participantUserId) { toast.error('无法确定参与方用户ID'); return; }
      updateParticipantConfigMutation.mutate({
        orderId: editingOrder.id,
        ledgerId,
        userId: participantUserId,
        commissionRate: formData.commissionRate || undefined,
        commissionBase: formData.commissionBase || undefined,
        commissionStartDate: formData.commissionStartDate || undefined,
      });
      return;
    }
    if (!selectedUserId) { toast.error('请先选择要为哪位用户添加订单'); return; }
    if (!formData.coin) { toast.error('请选择币种'); return; }
    if (finitePositive(cnyRate) === null && (formData.amountCurrency === 'CNY' || formData.interestBaseCurrency !== formData.interestRateCurrency)) { toast.error('汇率待更新，不能保存需要换汇的金额'); return; }
    if (!formData.amount) { toast.error('请填写融资金额'); return; }
    const rateVal = formData.interestRateAnnual
      ? (formData.interestRateSign === '-' ? '-' : '') + formData.interestRateAnnual
      : '';
    if (editingOrder) {
      // 所有订单统一使用 financeUpdateOrder 路由
      updateMutation.mutate({
        id: editingOrder.id,
        ledgerId,
        userId: selectedUserId,
        coin: formData.coin,
        amount: formData.amount,
        amountCurrency: formData.amountCurrency,
        buyPrice: formData.buyPrice,
        buyDate: formData.buyDate,
        buyQuantity: formData.buyQuantity,
        storageAccount: formData.storageAccount,
        interestBase: formData.interestBase,
        interestBaseCurrency: formData.interestBaseCurrency,
        interestStartDate: formData.interestStartDate,
        interestRateAnnual: rateVal,
        interestPaymentType: formData.interestPaymentType,
        publicNote: formData.publicNote,
        adminNote: formData.adminNote,
        status: formData.status,
        collateralCoin: formData.collateralCoin || undefined,
        collateralQty: formData.collateralQty || undefined,
        collateralAssets: formData.collateralAssets,
        lentOutAssets: formData.lentOutAssets.length > 0 ? formData.lentOutAssets : [],
        financeType: formData.financeType,
        showProfitShare: formData.showProfitShare,
        commissionShare: formData.commissionShare || undefined,
        assetType: formData.assetType || undefined,
        tradeDirection: (['long', 'short'] as const).includes(formData.tradeDirection as any) ? (formData.tradeDirection as 'long' | 'short') : null,
        ownerLabel: '',
        interestRateCurrency: formData.interestRateCurrency,
        tags: formData.tags.length > 0 ? formData.tags : [],
        counterparty: formData.counterparty,
        principalLentOut: formData.principalLentOut,
        orderFillStatus: formData.orderFillStatus,
        displayConfig: {
          ...Object.fromEntries(Object.entries(displayConfig).filter(([, v]) => typeof v === 'boolean')),
          ...(marginAlertThreshold && parseFloat(marginAlertThreshold) > 0 ? { marginAlertThreshold: parseFloat(marginAlertThreshold) } : {}),
        } as Record<string, boolean>,
      } as any);
    } else {
      createMutation.mutate({
        ledgerId,
        userId: selectedUserId,
        coin: formData.coin,
        amount: formData.amount,
        amountCurrency: formData.amountCurrency,
        buyPrice: formData.buyPrice,
        buyDate: formData.buyDate,
        buyQuantity: formData.buyQuantity,
        storageAccount: formData.storageAccount,
        counterparty: formData.counterparty,
        interestBase: formData.interestBase,
        interestBaseCurrency: formData.interestBaseCurrency,
        interestStartDate: formData.interestStartDate,
        interestRateAnnual: rateVal,
        interestPaymentType: formData.interestPaymentType,
        publicNote: formData.publicNote,
        adminNote: formData.adminNote,
        collateralCoin: formData.collateralCoin || undefined,
        collateralQty: formData.collateralQty || undefined,
        collateralAssets: formData.collateralAssets.length > 0 ? formData.collateralAssets : undefined,
        lentOutAssets: formData.lentOutAssets.length > 0 ? formData.lentOutAssets : undefined,
        financeType: formData.financeType,
        showProfitShare: formData.showProfitShare,
        commissionShare: formData.commissionShare || undefined,
        assetType: formData.assetType || undefined,
        tradeDirection: (['long', 'short'] as const).includes(formData.tradeDirection as any) ? (formData.tradeDirection as 'long' | 'short') : null,
        ownerLabel: undefined,
        interestRateCurrency: formData.interestRateCurrency,
        tags: formData.tags.length > 0 ? formData.tags : undefined,
        principalLentOut: formData.principalLentOut,
        orderFillStatus: formData.orderFillStatus,
        displayConfig: {
          ...Object.fromEntries(Object.entries(displayConfig).filter(([, v]) => typeof v === 'boolean')),
          ...(marginAlertThreshold && parseFloat(marginAlertThreshold) > 0 ? { marginAlertThreshold: parseFloat(marginAlertThreshold) } : {}),
        } as Record<string, boolean>,
      });
    }
  }

  function handleAddPayment(orderId: number) {
    if (!paymentForm.amount) { toast.error('请填写结息金额'); return; }
    addPaymentMutation.mutate({
      orderId,
      ledgerId,
      amount: parseFloat(paymentForm.amount),
      payDate: paymentForm.payDate,
      note: paymentForm.note,
    });
  }

  // 展开结息记录时，按orderId单独查询
  const { data: openedPayments } = trpc.ledger.financeGetInterestPayments.useQuery(
    { ledgerId, orderId: showPaymentPanel! },
    { enabled: !!showPaymentPanel && !!ledgerId }
  );
  const openedPaymentList = Array.isArray(openedPayments) ? openedPayments : [];
  if (openedPaymentList.length > 0) console.log('[DEBUG] payment record:', JSON.stringify(openedPaymentList[0]));

  const getPaymentLabel = (val: string) => INTEREST_PAYMENT_OPTIONS.find(o => o.value === val)?.label || val;

  return (
    <div className={hideHeader ? '' : 'min-h-screen'} style={{ backgroundColor: '#F0F4FF' }}>
      {!hideHeader && (
      <div
        className="sticky top-0 z-10 px-4 py-3 flex items-center gap-3"
        style={{ background: 'linear-gradient(135deg, #1A56DB 0%, #3B82F6 100%)' }}
      >
        <button onClick={() => setLocation(`/ledger/${ledgerId}/settings${viewAsUserId ? `?viewAs=${viewAsUserId}` : ''}`)} className="p-1 -ml-2">
          <ChevronLeft className="w-6 h-6 text-white" />
        </button>
        <h1 className="text-lg font-semibold text-white">融资付息订单管理</h1>
      </div>
      )}

      <div className="px-4 py-4">
        {/* 用户选择下拉框 + 添加订单按钮（同一行） */}
        <div className="flex items-center gap-2 mb-4">
          {/* 下拉框 */}
          <div className="relative flex-1">
            <button
              onClick={() => setShowListDropdown(!showListDropdown)}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-full text-sm font-medium bg-white border border-gray-200 shadow-sm"
              style={{ color: '#374151' }}
            >
              <span>
                {activeUserTab === 'all'
                  ? `全部借方${orders.length > 0 ? ` (${orders.length})` : ''}`
                  : (() => {
                      const m = realMembers.find((m: any) => m.userId === activeUserTab);
                      const name = m ? (m.username + (m.realName && m.realName !== m.username ? ` (${m.realName})` : '')) || `用户${activeUserTab}` : `用户${activeUserTab}`;
                      return `${name} (${displayOrders.length})`;
                    })()}
              </span>
              <ChevronDown className="w-4 h-4 text-gray-400 ml-1 shrink-0" />
            </button>
            {showListDropdown && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-2xl shadow-lg border border-gray-100 z-50 overflow-hidden">
                <div className="max-h-52 overflow-y-auto">
                  <button
                    onClick={() => { setActiveUserTab('all'); setShowListDropdown(false); }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 transition-colors"
                    style={{ color: activeUserTab === 'all' ? '#1A56DB' : '#374151', fontWeight: activeUserTab === 'all' ? 600 : 400 }}
                  >全部借方 {orders.length > 0 ? `(${orders.length})` : ''}</button>
                  {usersWithOrders.map((m: any) => {
                    const name = (m.username + (m.realName && m.realName !== m.username ? ` (${m.realName})` : '')) || `用户${m.userId}`;
                    const count = orders.filter((o: any) => o.user_id === m.userId).length;
                    return (
                      <button
                        key={m.userId}
                        onClick={() => { setActiveUserTab(m.userId); setShowListDropdown(false); }}
                        className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 transition-colors"
                        style={{ color: activeUserTab === m.userId ? '#1A56DB' : '#374151', fontWeight: activeUserTab === m.userId ? 600 : 400 }}
                      >{name} ({count})</button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {/* 添加订单按钮已移除：所有订单统一从左侧（资方）弹窗创建，按所选用户角色自动归属左右两侧 */}
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-medium uppercase tracking-wide" style={{color:'#000'}}>
              {(() => {
                const activeCount = directionFilteredOrders.filter((o: any) => o.status === 'active').length;
                const settledCount = directionFilteredOrders.filter((o: any) => o.status === 'settled').length;
                const parts = [];
                if (activeCount > 0) parts.push(`进行中 ${activeCount} 笔`);
                if (settledCount > 0) parts.push(`已结束 ${settledCount} 笔`);
                return `订单列表${parts.length > 0 ? ' · ' + parts.join(' · ') : ''}`;
              })()}
            </h2>
            {hasCryptoOrders && (
              <div className="flex items-center gap-1">
                {(['', 'long', 'short'] as const).map(dir => (
                  <button
                    key={dir}
                    onClick={() => setFilterDirection(dir === filterDirection ? '' : dir)}
                    className="text-[11px] px-2 py-0.5 rounded-full font-medium transition-colors"
                    style={{
                      backgroundColor: filterDirection === dir && dir !== ''
                        ? (dir === 'long' ? '#16A34A' : '#DC2626')
                        : (filterDirection === '' && dir === '' ? '#E0E7FF' : '#F3F4F6'),
                      color: filterDirection === dir && dir !== ''
                        ? '#fff'
                        : (filterDirection === '' && dir === '' ? '#1A56DB' : '#6B7280'),
                    }}
                  >
                    {dir === '' ? '全部' : dir === 'long' ? '多 ↑' : '空 ↓'}
                  </button>
                ))}
              </div>
            )}
          </div>
          {ordersLoading ? (
            <div className="text-center py-4 text-gray-400 text-sm">加载中...</div>
          ) : directionFilteredOrders.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-2xl shadow-sm">
              <TrendingUp className="w-10 h-10 text-gray-200 mx-auto mb-2" />
              <div className="text-gray-400 text-sm">暂无融资订单</div>
            </div>
          ) : (
            <div className="space-y-3">
              {directionFilteredOrders.map((order: any) => {
                const totalPaid = financeCardPaid(interestPaymentSummary, Number(order.id), financeCardCurrency(order.interest_base_currency)) ?? Number.NaN;
                return (
                  <FinanceOrderCard
                    key={order.id}
                    order={order}
                    livePrices={livePrices}
                cnyRate={cnyRate}
                    totalPaid={totalPaid}
                    nativePaidLabel={financeCardPaidNative(interestPaymentSummary, Number(order.id))}
                    openedPaymentList={showPaymentPanel === order.id ? openedPaymentList : []}
                    currentUser={currentUser}
                    isAdmin={false}
                    realMembers={realMembers}
                    ledgerId={ledgerId}
                    activeUserTab={activeUserTab}
                    showPaymentPanel={showPaymentPanel}
                    setShowPaymentPanel={setShowPaymentPanel}
                    paymentForm={paymentForm}
                    setPaymentForm={setPaymentForm}
                    showPaymentDatePicker={showPaymentDatePicker}
                    setShowPaymentDatePicker={setShowPaymentDatePicker}
                    handleAddPayment={handleAddPayment}
                    deletePaymentMutation={deletePaymentMutation}
                    addPaymentMutation={addPaymentMutation}
                    updateMutation={updateMutation}
                    openEdit={openEdit}
                    setConfirmDeleteId={setConfirmDeleteId}
                    setConfirmSettleId={setConfirmSettleId}
                    getPaymentLabel={getPaymentLabel}
                    showParticipantsPanel={showParticipantsPanel}
                    handleOpenParticipants={handleOpenParticipants}
                    handleAddParticipant={handleAddParticipant}
                    handleSaveParticipants={handleSaveParticipants}
                    handleRemoveSaved={handleRemoveSaved}
                    savedParticipants={savedParticipants}
                    participantsList={participantsList}
                    setParticipantsList={setParticipantsList}
                    ledgerMembers={ledgerMembers}
                    participantsLoading={participantsLoading}
                    saveParticipantsMutation={saveParticipantsMutation}
                    ROLE_OPTIONS={ROLE_OPTIONS}
                    showCollateralInfo={collateralInfoOrderId === order.id}
                    setShowCollateralInfo={(v) => setCollateralInfoOrderId(v ? order.id : null)}
                    showMarginInfo={marginInfoOrderId === order.id}
                    setShowMarginInfo={(v) => setMarginInfoOrderId(v ? order.id : null)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
        >
          <div className="bg-white w-full max-w-lg rounded-t-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex-shrink-0 bg-white px-5 py-4 border-b border-gray-100 flex items-center justify-between rounded-t-3xl">
              <h3 className="text-base font-semibold" style={{ color: '#1A2340' }}>
                {editingOrder?.participantInfo ? '受邀订单配置' : editingOrder ? '编辑订单' : '添加订单'}
              </h3>
              <button
                onClick={closeForm}
                className="p-2 rounded-full hover:bg-gray-100 text-gray-400 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <div className="px-5 py-4 space-y-5 overflow-y-auto overflow-x-hidden flex-1">

              {/* 受邀订单：只读提示 */}
              {editingOrder?.participantInfo && (
                <div className="rounded-xl px-4 py-3 flex items-start gap-2" style={{ backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0' }}>
                  <span className="text-green-600 mt-0.5">\u2713</span>
                  <div>
                    <div className="text-sm font-medium text-green-800">受邀订单</div>
                    <div className="text-xs text-green-600 mt-0.5">订单基础信息为只读，仅可配置佣金相关参数</div>
                  </div>
                </div>
              )}

              {/* 受邀订单专属：佣金配置区 */}
              {editingOrder?.participantInfo && (
                <div className="rounded-2xl p-4 space-y-4" style={{ backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                  <div className="text-sm font-semibold text-green-800 mb-1">佣金配置</div>
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">佣金率（%/年）</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        value={formData.commissionRate ?? ''}
                        onChange={e => setFormData(d => ({ ...d, commissionRate: e.target.value }))}
                        className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-gray-200 text-base focus:outline-none focus:ring-2 focus:ring-green-200"
                        placeholder="如：1"
                      />
                      <span className="text-base font-medium text-gray-500 shrink-0">% / 年</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">计佣基数（USDT）<span className="text-xs text-gray-400 ml-1">默认=计息基数</span></label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={formData.commissionBase ?? ''}
                      onChange={e => setFormData(d => ({ ...d, commissionBase: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-gray-200 text-base focus:outline-none focus:ring-2 focus:ring-green-200"
                      placeholder={formData.interestBase ? `默认：${formData.interestBase}` : '默认=计息基数'}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-2">计佣开始日期<span className="text-xs text-gray-400 ml-1">默认=计息开始日</span></label>
                    <input
                      type="date"
                      value={formData.commissionStartDate ?? ''}
                      onChange={e => setFormData(d => ({ ...d, commissionStartDate: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-gray-200 text-base focus:outline-none focus:ring-2 focus:ring-green-200"
                    />
                  </div>
                </div>
              )}

              {/* 资产类型 */}
              {!editingOrder?.participantInfo && (<div>
                <label className="block text-sm font-medium text-gray-600 mb-2">类型<span className="ml-1.5 text-xs text-gray-400 font-normal">可选，单选</span></label>
                <div className="flex gap-2">
                  {([{ value: 'stock', label: '股票' }, { value: 'crypto', label: '数字币' }] as const).map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFormData(d => ({ ...d, assetType: d.assetType === opt.value ? '' : opt.value, tradeDirection: d.assetType === opt.value ? null : d.tradeDirection }))}
                      className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-all"
                      style={
                        formData.assetType === opt.value
                          ? { background: 'linear-gradient(135deg, #1A56DB, #3B82F6)', color: '#fff' }
                          : { backgroundColor: '#F3F4F6', color: '#6B7280' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>)}

              {/* 做多/做空 — 仅数字币时显示 */}
              {!editingOrder?.participantInfo && formData.assetType === 'crypto' && (
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-2">方向<span className="ml-1.5 text-xs text-gray-400 font-normal">可选，单选</span></label>
                  <div className="flex gap-2">
                    {([{ value: 'long', label: '做多 ↑', activeColor: '#16A34A' }, { value: 'short', label: '做空 ↓', activeColor: '#DC2626' }] as const).map(opt => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFormData(d => ({ ...d, tradeDirection: d.tradeDirection === opt.value ? null : opt.value }))}
                        className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-all"
                        style={
                          formData.tradeDirection === opt.value
                            ? { backgroundColor: opt.activeColor, color: '#fff' }
                            : { backgroundColor: '#F3F4F6', color: '#6B7280' }
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 标签（可添加多个） */}
              {!editingOrder?.participantInfo && (<div>
                <label className="block text-sm font-medium text-gray-600 mb-2">标签<span className="ml-1.5 text-xs text-gray-400 font-normal">可选，可添加多个</span></label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {formData.tags.map((tag, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium" style={{ backgroundColor: '#E8F0FE', color: '#1A56DB' }}>
                      {tag}
                      <button type="button" onClick={() => setFormData(d => ({ ...d, tags: d.tags.filter((_, i) => i !== idx) }))} className="text-blue-400 hover:text-red-500 text-sm leading-none">&times;</button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && tagInput.trim()) {
                        e.preventDefault();
                        if (!formData.tags.includes(tagInput.trim())) {
                          setFormData(d => ({ ...d, tags: [...d.tags, tagInput.trim()] }));
                        }
                        setTagInput('');
                      }
                    }}
                    placeholder="输入标签名称，按回车添加"
                    className="flex-1 px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (tagInput.trim() && !formData.tags.includes(tagInput.trim())) {
                        setFormData(d => ({ ...d, tags: [...d.tags, tagInput.trim()] }));
                      }
                      setTagInput('');
                    }}
                    className="px-4 py-2.5 rounded-xl text-sm font-medium text-white"
                    style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
                  >
                    添加
                  </button>
                </div>
              </div>)}

              {/* 用户 + 币种 同一行 */}
              {!editingOrder?.participantInfo && (<div className="flex gap-3 items-start">
              {/* 选择用户 */}
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-600 mb-2">
                  用户 <span className="text-red-400 ml-0.5">*</span>
                </label>
                <div className="relative">
                  {selectedUser ? (
                    <div
                      className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-blue-300 bg-blue-50 cursor-pointer"
                      onClick={() => { setSelectedUserId(null); setUserSearchText(''); setShowUserDropdown(true); }}
                    >
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                        style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
                      >
                        {(selectedUser.nickname || selectedUser.username || '?')[0].toUpperCase()}
                      </div>
                      <span className="text-sm font-medium flex-1" style={{ color: '#1A2340' }}>
                        {selectedUser.username}{selectedUser.realName && selectedUser.realName !== selectedUser.username ? ` (${selectedUser.realName})` : ''}
                      </span>
                      <button
                        onClick={e => { e.stopPropagation(); setSelectedUserId(null); setUserSearchText(''); }}
                        className="text-gray-400 hover:text-gray-600 text-base leading-none px-1"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={userSearchText}
                      onChange={e => { setUserSearchText(e.target.value); setShowUserDropdown(true); }}
                      onFocus={() => setShowUserDropdown(true)}
                      className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                      placeholder="搜索或选择用户..."
                      style={{ display: 'block', boxSizing: 'border-box' }}
                    />
                  )}
                  {showUserDropdown && !selectedUser && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowUserDropdown(false)}
                      />
                      <div
                        className="absolute top-full left-0 right-0 z-20 mt-1 bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden"
                        style={{ maxHeight: 200, overflowY: 'auto' }}
                      >
                        {filteredMembers.length === 0 ? (
                          <div className="px-4 py-3 text-sm text-gray-400 text-center">无匹配用户</div>
                        ) : filteredMembers.map((m: any) => (
                          <button
                            key={m.userId}
                            onClick={() => { setSelectedUserId(m.userId); setUserSearchText(m.username || ''); setShowUserDropdown(false); recordUserHistory(m.userId); }}
                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50 text-left"
                          >
                            <div
                              className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                              style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
                            >
                              {(m.nickname || m.username || '?')[0].toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium truncate" style={{ color: '#1A2340' }}>
                                {m.username}{m.realName && m.realName !== m.username ? ` (${m.realName})` : ''}
                              </div>
                              <div className="text-xs text-gray-400">{m.role}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* 币种下拉 */}
              <div style={{ width: '120px' }}>
                <label className="block text-sm font-medium text-gray-600 mb-2">币种 <span className="text-red-400 ml-0.5">*</span></label>
                <select
                  value={formData.coin}
                  onChange={e => setFormData(d => ({ ...d, coin: e.target.value as typeof d.coin }))}
                  className="w-full px-3 py-3 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-200 appearance-none"
                  style={{ backgroundColor: '#fff', color: COIN_COLORS[formData.coin as keyof typeof COIN_COLORS] || '#1A2340' }}
                >
                  {['CNY', ...COIN_OPTIONS.filter(c => c !== 'CNY')].map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              </div>)}

              {/* 以下字段受邀订单时不显示 */}
              {!editingOrder?.participantInfo && (<>
              {/* 融资金额 / 买入价格 / 买入数量 三字段联动 */}
              <div className="rounded-2xl border border-gray-200" style={{ overflow: 'visible' }}>
                <div className="px-4 pt-3 pb-1">
                  <span className="text-xs text-gray-400">输入任意两个，第三个自动计算 · 融资金额可选出资币种，系统按实时报价自动折算</span>
                </div>
                {/* 融资金额 */}
                <div className="px-4 py-3 border-b border-gray-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-gray-500">融资金额</label>
                    <select
                      value={formData.amountCurrency}
                      onChange={e => {
                        const cur = e.target.value as CoinType;
                        if ([formData.amountCurrency, cur].includes('CNY') && finitePositive(cnyRate) === null) { toast.error('汇率待更新，暂不能转换金额币种'); return; }
                        setFormData(d => {
                          // 切换出资币种时，把已填的融资金额按新币种重新折算（先折回USDT基准，再换算到新币种）
                          const amt = parseFloat(d.amount);
                          if (isNaN(amt) || amt <= 0 || d.amountCurrency === cur) return { ...d, amountCurrency: cur };
                          const base = amtToUsdt(amt, d.amountCurrency);
                          const toNew = usdtToAmt(base, cur);
                          if (!isFinite(toNew)) return { ...d, amountCurrency: cur };
                          return { ...d, amountCurrency: cur, amount: parseFloat(toNew.toFixed(2)).toString() };
                        });
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-gray-200 appearance-none focus:outline-none focus:ring-2 focus:ring-blue-200"
                      style={{ backgroundColor: '#fff', color: COIN_COLORS[formData.amountCurrency as keyof typeof COIN_COLORS] || '#1A2340' }}
                    >
                      {['USDT', 'CNY', ...COIN_OPTIONS.filter(c => c !== 'USDT' && c !== 'CNY')].map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={formData.amount}
                    onChange={e => setFormData(d => ({ ...d, amount: e.target.value }))}
                    onBlur={e => {
                      const amount = e.target.value;
                      setFormData(d => {
                        const price = parseFloat(d.buyPrice);
                        const qty = parseFloat(d.buyQuantity);
                        const amt = parseFloat(amount);
                        if (!amount || isNaN(amt) || amt <= 0) return d;
                        // 先把融资金额按所选出资币种折回 USDT 基准（买入价单位为 USDT/枚）
                        const amtUsdt = amtToUsdt(amt, d.amountCurrency);
                        if (!isFinite(amtUsdt)) return d;
                        // 如果买入价已有，自动计算币数
                        if (!isNaN(price) && price > 0 && !d.buyQuantity) {
                          const calcQty = amtUsdt / price;
                          return { ...d, buyQuantity: INTEGER_COINS.has(d.coin) ? String(Math.round(calcQty)) : parseFloat(calcQty.toFixed(6)).toString() };
                        }
                        // 如果币数已有，自动计算买入价（USDT/枚）
                        if (!isNaN(qty) && qty > 0 && !d.buyPrice) {
                          return { ...d, buyPrice: (amtUsdt / qty).toFixed(2) };
                        }
                        return d;
                      });
                    }}
                    className="w-full bg-transparent text-base focus:outline-none"
                    placeholder="如：100000"
                  />
                </div>
                {/* 买入价格 */}
                <div className="px-4 py-3 border-b border-gray-100">
                  <label className="block text-xs font-medium text-gray-500 mb-1.5">买入价格 (USDT/枚)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={formData.buyPrice}
                    onChange={e => setFormData(d => ({ ...d, buyPrice: e.target.value }))}
                    onBlur={e => {
                      const price = e.target.value;
                      setFormData(d => {
                        const qty = parseFloat(d.buyQuantity);
                        const amt = parseFloat(d.amount);
                        const p = parseFloat(price);
                        if (!price || isNaN(p) || p <= 0) return d;
                        // 如果币数已有，自动计算融资金额（USDT基准 → 按所选单位折算）
                        if (!isNaN(qty) && qty > 0 && !d.amount) {
                          const amtUsdt = p * qty;
                          const shown = usdtToAmt(amtUsdt, d.amountCurrency);
                          if (!isFinite(shown)) return d;
                          return { ...d, amount: shown.toFixed(2) };
                        }
                        // 如果融资金额已有，自动计算币数（先把金额按出资币种折回USDT）
                        if (!isNaN(amt) && amt > 0 && !d.buyQuantity) {
                          const amtUsdt = amtToUsdt(amt, d.amountCurrency);
                          if (!isFinite(amtUsdt)) return d;
                          const calcQty = amtUsdt / p;
                          return { ...d, buyQuantity: INTEGER_COINS.has(d.coin) ? String(Math.round(calcQty)) : parseFloat(calcQty.toFixed(6)).toString() };
                        }
                        return d;
                      });
                    }}
                    className="w-full bg-transparent text-base focus:outline-none"
                    placeholder="如：95000"
                    step="any"
                  />
                </div>

                {/* 币数 */}
                <div className="px-4 py-3">
                  <label className="block text-xs font-medium text-gray-500 mb-1.5">币数 ({formData.coin})</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={formData.buyQuantity}
                    onChange={e => setFormData(d => ({ ...d, buyQuantity: e.target.value }))}
                    onBlur={e => {
                      const qty = e.target.value;
                      setFormData(d => {
                        const price = parseFloat(d.buyPrice);
                        const amt = parseFloat(d.amount);
                        const q = parseFloat(qty);
                        if (!qty || isNaN(q) || q <= 0) return d;
                        // 如果买入价已有，自动计算融资金额（USDT基准 → 按所选单位折算）
                        if (!isNaN(price) && price > 0 && !d.amount) {
                          const amtUsdt = price * q;
                          const shown = usdtToAmt(amtUsdt, d.amountCurrency);
                          if (!isFinite(shown)) return d;
                          return { ...d, amount: shown.toFixed(2) };
                        }
                        // 如果融资金额已有，自动计算买入价（先把金额按出资币种折回USDT，再除以币数）
                        if (!isNaN(amt) && amt > 0 && !d.buyPrice) {
                          const amtUsdt = amtToUsdt(amt, d.amountCurrency);
                          if (!isFinite(amtUsdt)) return d;
                          return { ...d, buyPrice: (amtUsdt / q).toFixed(6) };
                        }
                        return d;
                      });
                    }}
                    className="w-full bg-transparent text-base focus:outline-none"
                    placeholder="如：1.05"
                  />
                </div>
              </div>

              {/* 买入日期 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">买入日期</label>
                <button
                  onClick={() => setShowBuyDatePicker(v => !v)}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 text-base text-left focus:outline-none"
                  style={{ backgroundColor: '#fff', color: formData.buyDate ? '#1A2340' : '#9CA3AF', display: 'block', boxSizing: 'border-box' }}
                >
                  {formData.buyDate || '点击选择买入日期'}
                </button>
                {showBuyDatePicker && (
                  <div className="mt-2">
                    <DatePicker value={formData.buyDate} onChange={v => { setFormData(d => ({ ...d, buyDate: v })); setShowBuyDatePicker(false); }} />
                  </div>
                )}
              </div>



              {/* 存放账号 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">存放账号</label>
                <input
                  type="text"
                  value={formData.storageAccount}
                  onChange={e => setFormData(d => ({ ...d, storageAccount: e.target.value }))}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 text-base focus:outline-none focus:ring-2 focus:ring-blue-200"
                  placeholder="填写存放的交易所或钱包账号"
                  style={{ display: 'block', boxSizing: 'border-box' }}
                />
              </div>

              {/* 融资类型 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">融资类型</label>
                <div className="flex gap-3">
                  {(['保本分成', '自负盈亏'] as const).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setFormData(d => ({ ...d, financeType: type }))}
                      className={`flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-colors ${
                        formData.financeType === type
                          ? type === '保本分成'
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-orange-500 border-orange-500 text-white'
                          : 'bg-white border-gray-200 text-gray-500'
                      }`}
                    >
                      {type === '保本分成' ? '保本分成（50%）' : '自负盈亏（100%）'}
                    </button>
                  ))}
                </div>
              </div>

              {/* 成交状态 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">成交状态</label>
                <div className="flex gap-3">
                  {(['已成交', '挂单中'] as const).map(label => {
                    const val = label === '已成交' ? 'filled' : 'pending';
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFormData(d => ({ ...d, orderFillStatus: val as 'filled' | 'pending' }))}
                        className={`flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-colors ${
                          formData.orderFillStatus === val
                            ? val === 'filled'
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-orange-500 border-orange-500 text-white'
                            : 'bg-white border-gray-200 text-gray-500'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 担保物（多笔） */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-600">担保物</label>
                  <button
                    type="button"
                    onClick={() => setFormData(d => ({ ...d, collateralAssets: [...d.collateralAssets, { coin: 'BTC', qty: '' }] }))}
                    className="flex items-center gap-1 text-xs text-blue-600 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加担保物
                  </button>
                </div>
                {ledgerId === 52 && (
                  <div className="text-[11px] text-amber-600 mb-2">
                    带“钱包冻结”标记的条目，保存时会同步冻结/解冻对应钱包资产；新增的普通担保物不会动用钱包。
                  </div>
                )}
                {formData.collateralAssets.length === 0 && (
                  <div className="text-xs text-gray-400 py-2 text-center border border-dashed border-gray-200 rounded-xl">暂无担保物，点击上方添加</div>
                )}
                <div className="space-y-2">
                  {formData.collateralAssets.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-gray-200 overflow-hidden">
                      <div className="px-4 pt-3 pb-2">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-400">担保币种 #{idx + 1}</span>
                            {(item.source === 'wallet' || item.note?.startsWith('钱包担保冻结')) && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-medium border border-amber-200">
                                钱包冻结
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setFormData(d => ({ ...d, collateralAssets: d.collateralAssets.filter((_, i) => i !== idx) }))}
                            className="text-red-400 text-xs"
                          >删除</button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {COIN_OPTIONS.map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setFormData(d => {
                                const arr = [...d.collateralAssets];
                                arr[idx] = { ...arr[idx], coin: c };
                                return { ...d, collateralAssets: arr };
                              })}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                item.coin === c ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'
                              }`}
                            >{c}</button>
                          ))}
                        </div>
                      </div>
                      <div className="px-4 py-3 border-t border-gray-100">
                        <span className="text-xs text-gray-400 block mb-1.5">担保数量 ({item.coin})</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={item.qty}
                          onChange={e => setFormData(d => {
                            const arr = [...d.collateralAssets];
                            arr[idx] = { ...arr[idx], qty: e.target.value };
                            return { ...d, collateralAssets: arr };
                          })}
                          className="w-full bg-transparent text-base focus:outline-none"
                          placeholder="如：12"
                        />
                      </div>
                      <CollateralValueDisplay coin={item.coin} qty={item.qty} ledgerId={ledgerId} />
                    </div>
                  ))}
                </div>
              </div>

              {/* 外借资金 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-600">外借资金</label>
                  {formData.lentOutAssets.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setFormData(d => ({ ...d, lentOutAssets: [{ coin: 'USDT', qty: '' }] }))}
                      className="flex items-center gap-1 text-xs text-orange-600 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" /> 添加外借资金
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFormData(d => ({ ...d, lentOutAssets: [...d.lentOutAssets, { coin: 'USDT', qty: '' }] }))}
                      className="flex items-center gap-1 text-xs text-orange-600 font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" /> 添加
                    </button>
                  )}
                </div>
                {formData.lentOutAssets.length === 0 && (
                  <div className="text-xs text-gray-400 py-2 text-center border border-dashed border-orange-200 rounded-xl">无外借资金（如有借出资金请添加）</div>
                )}
                <div className="space-y-2">
                  {formData.lentOutAssets.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-orange-200 overflow-hidden">
                      <div className="px-4 pt-3 pb-2">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs text-orange-500">外借币种 #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setFormData(d => ({ ...d, lentOutAssets: d.lentOutAssets.filter((_, i) => i !== idx) }))}
                            className="text-red-400 text-xs"
                          >删除</button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {COIN_OPTIONS.map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setFormData(d => {
                                const arr = [...d.lentOutAssets];
                                arr[idx] = { ...arr[idx], coin: c };
                                return { ...d, lentOutAssets: arr };
                              })}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                item.coin === c ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600'
                              }`}
                            >{c}</button>
                          ))}
                        </div>
                      </div>
                      <div className="px-4 py-3 border-t border-orange-100">
                        <span className="text-xs text-orange-400 block mb-1.5">外借金额 ({item.coin})</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={item.qty}
                          onChange={e => setFormData(d => {
                            const arr = [...d.lentOutAssets];
                            arr[idx] = { ...arr[idx], qty: e.target.value };
                            return { ...d, lentOutAssets: arr };
                          })}
                          className="w-full bg-transparent text-base focus:outline-none"
                          placeholder="如：50000"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-gray-100" />
                <span className="text-xs text-gray-400 shrink-0">利息约定</span>
                <div className="flex-1 h-px bg-gray-100" />
              </div>

              {/* 计息基数 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">
                  计息基数
                  <span className="ml-1.5 text-xs text-gray-400 font-normal">利息计算的本金基数</span>
                </label>
                <div className="flex gap-2">
                  <div className="flex rounded-xl border border-gray-200 overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => setFormData(d => ({ ...d, interestBaseCurrency: 'USDT' }))}
                      className={`px-3 py-3 text-sm font-medium transition-colors ${
                        formData.interestBaseCurrency === 'USDT'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-gray-500'
                      }`}
                    >USDT</button>
                    <button
                      type="button"
                      onClick={() => setFormData(d => ({ ...d, interestBaseCurrency: 'CNY' }))}
                      className={`px-3 py-3 text-sm font-medium transition-colors ${
                        formData.interestBaseCurrency === 'CNY'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-gray-500'
                      }`}
                    >人民币</button>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={formData.interestBase}
                    onChange={e => setFormData(d => ({ ...d, interestBase: e.target.value }))}
                    className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-base focus:outline-none focus:ring-2 focus:ring-blue-200"
                    placeholder={formData.interestBaseCurrency === 'CNY' ? '如：800000' : '如：120000'}
                    style={{ display: 'block', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* 计息开始日期 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">
                  计息开始日期
                  <span className="ml-1.5 text-xs text-gray-400 font-normal">利息从此日开始累计</span>
                </label>
                <button
                  onClick={() => setShowInterestDatePicker(v => !v)}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 text-base text-left focus:outline-none"
                  style={{ backgroundColor: '#fff', color: formData.interestStartDate ? '#1A2340' : '#9CA3AF', display: 'block', boxSizing: 'border-box' }}
                >
                  {formData.interestStartDate || '点击选择开始日期'}
                </button>
                {showInterestDatePicker && (
                  <div className="mt-2">
                    <DatePicker value={formData.interestStartDate} onChange={v => { setFormData(d => ({ ...d, interestStartDate: v })); setShowInterestDatePicker(false); }} />
                  </div>
                )}
              </div>

              {/* 约定年化利息 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">约定年化利息（%）</label>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setFormData(d => ({ ...d, interestRateSign: d.interestRateSign === '+' ? '-' : '+' }))}
                    className="w-12 h-12 rounded-xl flex items-center justify-center text-xl font-bold flex-shrink-0 transition-all"
                    style={
                      formData.interestRateSign === '-'
                        ? { backgroundColor: '#FEE2E2', color: '#EF4444', border: '2px solid #EF4444' }
                        : { backgroundColor: '#DCFCE7', color: '#16A34A', border: '2px solid #16A34A' }
                    }
                  >
                    {formData.interestRateSign}
                  </button>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.interestRateAnnual}
                    onChange={e => setFormData(d => ({ ...d, interestRateAnnual: e.target.value }))}
                    className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-base focus:outline-none focus:ring-2 focus:ring-blue-200"
                    placeholder="如：8.5"
                    style={{ display: 'block', boxSizing: 'border-box' }}
                  />
                </div>
                <div
                  className="mt-1.5 text-xs"
                  style={{ color: formData.interestRateSign === '-' ? '#EF4444' : '#16A34A' }}
                >
                  {formData.interestRateSign === '-' ? '负值：用户需付出利息（融资成本）' : '正值：用户可收取利息（融资收益）'}
                </div>
              </div>

              {/* 利息支付方式 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">利息支付方式</label>
                <div className="grid grid-cols-2 gap-2">
                  {INTEREST_PAYMENT_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => setFormData(d => ({ ...d, interestPaymentType: d.interestPaymentType === opt.value ? '' : opt.value }))}
                      className="py-2.5 rounded-xl text-sm font-medium transition-all"
                      style={
                        formData.interestPaymentType === opt.value
                          ? { background: 'linear-gradient(135deg, #1A56DB, #3B82F6)', color: '#fff' }
                          : { backgroundColor: '#F3F4F6', color: '#6B7280' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 借出本金开关 */}
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-600">借出本金</label>
                    <p className="text-xs text-gray-400 mt-0.5">开启后担保缺口计算将扣除计息基数（本金）</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormData(d => ({ ...d, principalLentOut: !d.principalLentOut }))}
                    className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none ${
                      formData.principalLentOut ? 'bg-orange-500' : 'bg-gray-200'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      formData.principalLentOut ? 'translate-x-5' : 'translate-x-1'
                    }`} />
                  </button>
                </div>
              </div>

              {/* 收益分成开关 */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-gray-600">收益分成</label>
                  <button
                    type="button"
                    onClick={() => setFormData(d => ({ ...d, showProfitShare: !d.showProfitShare }))}
                    className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none ${
                      formData.showProfitShare ? 'bg-blue-500' : 'bg-gray-200'
                    }`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      formData.showProfitShare ? 'translate-x-5' : 'translate-x-1'
                    }`} />
                  </button>
                </div>
                {formData.showProfitShare && (
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-gray-600 mb-1">佣金分成说明</label>
                    <input
                      type="text"
                      value={formData.commissionShare}
                      onChange={e => setFormData(d => ({ ...d, commissionShare: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                      placeholder="例如：年化收益的20%"
                      style={{ display: 'block', boxSizing: 'border-box' }}
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-gray-100" />
                <span className="text-xs text-gray-400 shrink-0">备注</span>
                <div className="flex-1 h-px bg-gray-100" />
              </div>

              {/* 公开备注 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">
                  公开备注
                  <span className="ml-1.5 text-xs text-green-500 font-normal">对外可见</span>
                </label>
                <textarea
                  value={formData.publicNote}
                  onChange={e => setFormData(d => ({ ...d, publicNote: e.target.value }))}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                  rows={2}
                  placeholder="填写对外可见的说明或备注"
                  style={{ display: 'block', boxSizing: 'border-box', resize: 'none' }}
                />
              </div>

              {/* 内部备注 */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">
                  内部备注
                  <span className="ml-1.5 text-xs text-gray-400 font-normal">仅管理员可见</span>
                </label>
                <textarea
                  value={formData.adminNote}
                  onChange={e => setFormData(d => ({ ...d, adminNote: e.target.value }))}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                  rows={2}
                  placeholder="内部管理备注"
                  style={{ display: 'block', boxSizing: 'border-box', resize: 'none' }}
                />
              </div>

              {/* 字段开关面板 */}
              {showForm && (
                <div className="px-5 pt-4">
                  <div className="rounded-xl border border-gray-100 overflow-hidden" style={{ backgroundColor: '#FAFBFF' }}>
                    {/* 左栏字段 */}
                    <div className="px-4 pt-3 pb-1">
                      <div className="text-xs font-medium text-blue-500 mb-2">左栏：融资资产</div>
                      <div className="space-y-2">
                        {[
                          { key: 'buyPrice', label: '买入币价' },
                          { key: 'buyValue', label: '买入价值' },
                          { key: 'interestBase', label: '计息基数' },
                          { key: 'buyDate', label: '开仓时间' },
                          { key: 'todayPrice', label: '当前币价' },
                          { key: 'floatPnl', label: '浮动盈亏' },
                          { key: 'holdDuration', label: '持有时长' },
                          { key: 'orderNo', label: '订单编号' },
                          { key: 'interestPaymentType', label: '付息方式' },
                          { key: 'aiIcon', label: 'AI图标（融资资产右上角）' },
                          { key: 'assetType', label: '资产类型（股票/数字币）' },
                          { key: 'showOwnerName', label: '显示标签' },
                        ].map(({ key, label }) => (
                          <div key={key} className="flex items-center justify-between">
                            <span className="text-sm text-gray-600">{label}</span>
                            <button
                              type="button"
                              onClick={() => setDisplayConfig(c => ({ ...c, [key]: !c[key] }))}
                              className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none ${
                                displayConfig[key] ? 'bg-blue-500' : 'bg-gray-200'
                              }`}
                            >
                              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                                displayConfig[key] ? 'translate-x-5' : 'translate-x-1'
                              }`} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mx-4 h-px bg-gray-100 my-2" />
                    {/* 右栏上半：待付利息区 */}
                    <div className="px-4 pb-2">
                      <div className="text-xs font-medium text-blue-500 mb-2">右栏：待付利息区</div>
                      <div className="space-y-2">
                        {[
                          { key: 'accruedInterest', label: '待付利息（标题+大数字）' },
                          { key: 'paidInterest', label: '已付利息' },
                          { key: 'interestStartDate', label: '计息日期' },
                          { key: 'collateralCoin', label: '担保货币' },
                          { key: 'collateralValue', label: '担保价值' },
                          { key: 'collateral', label: '担保缺口' },
                          { key: 'marginRate', label: '保证金率' },
                        ].map(({ key, label }) => (
                          <div key={key}>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-600">{label}</span>
                              <button
                                type="button"
                                onClick={() => setDisplayConfig(c => ({ ...c, [key]: !c[key] }))}
                                className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none ${
                                  displayConfig[key] ? 'bg-blue-500' : 'bg-gray-200'
                                }`}
                              >
                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                                  displayConfig[key] ? 'translate-x-5' : 'translate-x-1'
                                }`} />
                              </button>
                            </div>
                            {/* 保证金率预警阈值输入框（仅在保证金率开关打开时显示） */}
                            {key === 'marginRate' && displayConfig.marginRate && (
                              <div className="mt-1.5 flex items-center gap-2 pl-1">
                                <span className="text-xs text-gray-400 shrink-0">低于</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="200"
                                  step="1"
                                  value={marginAlertThreshold}
                                  onChange={e => setMarginAlertThreshold(e.target.value)}
                                  placeholder="如：80"
                                  className="w-16 text-xs text-center border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:border-orange-400"
                                  style={{ color: '#D97706' }}
                                />
                                <span className="text-xs text-gray-400 shrink-0">% 时预警</span>
                                {marginAlertThreshold && parseFloat(marginAlertThreshold) > 0 && (
                                  <span className="text-xs text-orange-500 font-medium">已设置</span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="mx-4 h-px bg-gray-100 my-2" />
                  {/* 右栏下半：收益分成区 */}
                  <div className="px-4 pb-3">
                    <div className="text-xs font-medium text-blue-500 mb-2">右栏下半：收益分成区</div>
                    <div className="space-y-2">
                      {[
                        { key: 'profitShare', label: '收益分成（开启后显示下半区）' },
                        { key: 'commissionShare', label: '佣金分成' },
                      ].map(({ key, label }) => (
                        <div key={key} className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">{label}</span>
                          <button
                            type="button"
                            onClick={() => setDisplayConfig(c => ({ ...c, [key]: !c[key] }))}
                            className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors duration-200 focus:outline-none ${
                              displayConfig[key] ? 'bg-blue-500' : 'bg-gray-200'
                            }`}
                          >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                              displayConfig[key] ? 'translate-x-5' : 'translate-x-1'
                            }`} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 实时预览卡片 - 复用 FunderOrderCard，与订单列表完全一致 */}
              {showForm && (() => {
                const ownerLabel = (() => {
                  if (selectedUserId) {
                    const m = (realMembers as any[])?.find((mm: any) => mm.userId === selectedUserId);
                    return m?.username || m?.nickname || m?.name || editingOrder?.userName || null;
                  }
                  return editingOrder?.userName || null;
                })();
                const previewOrder: any = {
                  id: editingOrder?.id ?? -1,
                  order_no: editingOrder?.order_no ?? null,
                  user_id: selectedUserId,
                  owner_label: ownerLabel,
                  coin: formData.coin,
                  asset_type: formData.assetType || null,
                  buy_price: formData.buyPrice || null,
                  buy_quantity: formData.assetType === 'stock' ? null : (formData.buyQuantity || null),
                  amount: formData.assetType === 'stock' ? (formData.amount || null) : null,
                  buy_date: formData.buyDate || null,
                  status: formData.status || 'active',
                  storage_account: formData.storageAccount || null,
                  broker_name: (formData as any).brokerName || null,
                  broker_account: (formData as any).brokerAccount || null,
                  interest_rate_annual: formData.interestRateAnnual
                    ? ((formData as any).interestRateSign === '-' ? '-' : '') + formData.interestRateAnnual
                    : null,
                  interest_payment_type: formData.interestPaymentType || null,
                  interest_base: formData.interestBase || null,
                  interest_base_currency: formData.interestBaseCurrency || 'USDT',
                  interest_rate_currency: formData.interestRateCurrency || 'USDT',
                  interest_start_date: formData.interestStartDate || null,
                  show_profit_share: formData.showProfitShare ? 1 : 0,
                  commission_share: formData.commissionShare || null,
                  profit_share_ratio: null,
                  profit_share_type: 'interest',
                  principal_lent_out: 0,
                  collateral_assets: formData.collateralAssets && formData.collateralAssets.length > 0 ? JSON.stringify(formData.collateralAssets) : null,
                  collateral_share_mode: 'none',
                  display_config: JSON.stringify({ ...displayConfig }),
                  tags: formData.tags && formData.tags.length > 0 ? JSON.stringify(formData.tags) : null,
                  public_note: null,
                  admin_note: null,
                  settled_at: null,
                  participantCount: 0,
                  participantInfo: null,
                  paidTotal: null,
                };
                return (
                  <div>
                    <div className="text-xs font-medium text-gray-400 mb-2">实时预览</div>
                    <FunderOrderCard
                      order={previewOrder}
                      livePrices={formLivePrices}
                      priceDirection={{}}
                      currentUser={currentUser}
                      isAdmin={isAdminUser}
                      membersData={realMembers as any[]}
                      ledgerId={ledgerId}
                      previewMode={true}
                    />
                  </div>
                );
              })()}
              </>)}

                        <div className="sticky bottom-0 bg-white px-5 py-4 border-t border-gray-100">
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending || updateParticipantConfigMutation.isPending}
                className="w-full py-3.5 rounded-xl text-white font-semibold text-base disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
              >
                {(createMutation.isPending || updateMutation.isPending || updateParticipantConfigMutation.isPending) ? '提交中...' : (editingOrder?.participantInfo ? '保存佣金配置' : editingOrder ? '保存修改' : '确认添加')}
              </button>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* 删除二次确认弹窗 */}
      {/* 结清确认：有关联参与者时必须随主订单统一结清 */}
      {confirmSettleId !== null && (() => {
        const targetOrder = (orders as any[]).find((o: any) => Number(o.id) === Number(confirmSettleId));
        const participantCount = Number(targetOrder?.participantCount ?? targetOrder?._participantCount ?? targetOrder?._participantUserIds?.length ?? 0);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setConfirmSettleId(null)}>
            <div className="bg-white rounded-2xl p-5 w-full max-w-sm shadow-xl" onClick={e => e.stopPropagation()}>
              <div className="text-base font-semibold text-gray-800 mb-2">确认统一结清</div>
              {participantCount > 0 ? (
                <div className="text-sm text-indigo-600 mb-2">该主订单关联 <span className="font-semibold">{participantCount}</span> 位参与者。确认后，订单拥有者与全部参与者子订单将使用同一时间一起结清。</div>
              ) : (
                <div className="text-sm text-gray-600 mb-2">结清后该订单利息将停止计算，状态变为「已结清」。</div>
              )}
              <div className="text-sm text-gray-600 mb-2">本功能只改变融资付息的记账状态和页面显示，<span className="font-semibold text-gray-800">不会产生任何钱包流水</span>。</div>
              <div className="text-sm font-medium text-red-500 mb-5">统一结清后不能单独保留某位参与者为持有中，确定继续？</div>
              <div className="flex gap-3">
                <button onClick={() => setConfirmSettleId(null)} className="flex-1 py-3 rounded-xl text-sm font-medium" style={{ backgroundColor: '#F3F4F6', color: '#374151' }}>取消</button>
                <button
                  onClick={() => { updateMutation.mutate({ id: confirmSettleId, ledgerId, status: 'settled' }); setConfirmSettleId(null); }}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold text-white"
                  style={{ backgroundColor: '#EF4444' }}
                >{participantCount > 0 ? '全部结清' : '确认结清'}</button>
              </div>
            </div>
          </div>
        );
      })()}

      {confirmDeleteId !== null && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => setConfirmDeleteId(null)}>
          <div className="bg-white rounded-t-2xl w-full max-w-md px-5 pt-5 pb-8" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
            <div className="text-center mb-5">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-6 h-6 text-red-400" />
              </div>
              <div className="text-base font-semibold text-gray-800 mb-1">确认删除订单？</div>
              <div className="text-sm text-gray-400">删除后无法恢复，请谨慎操作</div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 py-3 rounded-xl text-sm font-medium"
                style={{ backgroundColor: '#F3F4F6', color: '#374151' }}
              >
                取消
              </button>
              <button
                onClick={() => { deleteMutation.mutate({ id: confirmDeleteId, ledgerId }); setConfirmDeleteId(null); }}
                disabled={deleteMutation.isPending}
                className="flex-1 py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: '#EF4444' }}
              >
                {deleteMutation.isPending ? '删除中...' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

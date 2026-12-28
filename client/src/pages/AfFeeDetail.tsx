import { finitePositive, getUsdtCnyRate, formatFxEstimate } from '@shared/usdt-cny-display';
import React, { useState, useMemo, useRef } from 'react';
import { useLocation, useParams } from "wouter";
import { ArrowLeft, ChevronDown, ChevronRight, DollarSign, X } from "lucide-react";
import Tooltip from "@/components/Tooltip";
import { trpc } from "@/lib/trpc";
import { FunderOrderCard } from "@/components/FunderOrderCard";
import { buildFinanceInterestSummaryInputs, mergeFinanceInterestSummaryResults } from "@/lib/finance-interest-summary";
import { OrderDetail as GdOrderDetail } from "@/pages/CryptoPrediction";
import { getAfManagementFeeStartAt } from "@shared/af-management-fee-start";
import { AF_5X_MULTIPLIER, AF_5X_MANAGEMENT_ANNUAL_RATE, isFiveXOrderType } from "@shared/af-five-x";

// 只读展示口径：同币字段无需 FX；历史结清只能使用原快照，不能拿今天补历史。
export function financeDisplayCurrency(value: unknown): string {
  const currency = String(value || 'USDT').toUpperCase();
  return currency === 'U' ? 'USDT' : currency;
}

export function financeDisplayFxRate(order: any, liveRate: unknown): number | null {
  if (order.status !== 'settled' && order.status !== 'completed') return finitePositive(liveRate);
  let snapshot: any = order.settlement_snapshot;
  try { if (typeof snapshot === 'string') snapshot = JSON.parse(snapshot); } catch { snapshot = null; }
  return finitePositive(snapshot?.usdtCnyRate);
}

export function convertFinanceDisplayAmount(amount: number | null, from: string, to: string, rate: unknown): number | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  const source = financeDisplayCurrency(from), target = financeDisplayCurrency(to);
  if (source === target) return amount;
  const fx = finitePositive(rate);
  if (fx === null) return null;
  const converted = source === 'CNY' && target === 'USDT' ? amount / fx
    : source === 'USDT' && target === 'CNY' ? amount * fx : Number.NaN;
  return Number.isFinite(converted) ? converted : null;
}

export function getFinanceFeeDisplay(order: any, liveRate: unknown) {
  const baseCurrency = financeDisplayCurrency(order.interest_base_currency);
  const interestCurrency = financeDisplayCurrency(order.interest_rate_currency || baseCurrency);
  const base = Number(order.interest_base ?? order.amount ?? 0);
  const annual = Number(order.interest_rate_annual ?? 0);
  const dailyOriginal = Number.isFinite(base) && Number.isFinite(annual) ? Math.abs(base * annual / 100 / 365) : null;
  const fx = financeDisplayFxRate(order, liveRate);
  return { base, baseCurrency, interestCurrency, dailyOriginal,
    daily: convertFinanceDisplayAmount(dailyOriginal, baseCurrency, interestCurrency, fx),
    baseU: convertFinanceDisplayAmount(base, baseCurrency, 'USDT', fx),
    dailyU: convertFinanceDisplayAmount(dailyOriginal, baseCurrency, 'USDT', fx) };
}

// 新接口按原始币种/登记汇率分组；旧数字映射保留其 U 口径。未知绝不当 0。
export function getFinancePaidDisplay(summary: any, orderId: number, targetCurrency: string): number | null {
  if (summary == null) return null;
  if (!Array.isArray(summary)) { const amount = Number(summary?.[orderId] ?? 0); return amount === 0 ? 0 : convertFinanceDisplayAmount(amount, 'USDT', targetCurrency, null); }
  const payments = summary.filter((row: any) => Number(row.orderId) === orderId);
  let total = 0;
  for (const payment of payments) {
    const value = convertFinanceDisplayAmount(Number(payment.total), payment.currency, targetCurrency, payment.exchangeRate);
    if (value === null) return null;
    total += value;
  }
  return total;
}

export function getFinancePaidNativeDisplay(summary: any, orderId: number): string {
  if (summary == null) return '已付待加载';
  if (!Array.isArray(summary)) return `${formatFxEstimate(Number(summary?.[orderId] ?? 0), 'toFixed', 2)} U`;
  const totals = new Map<string, number>();
  for (const payment of summary.filter((row: any) => Number(row.orderId) === orderId)) {
    const currency = financeDisplayCurrency(payment.currency);
    totals.set(currency, (totals.get(currency) ?? 0) + Number(payment.total));
  }
  return Array.from(totals.entries()).map(([currency, amount]) => `${formatFxEstimate(amount, 'toFixed', 2)} ${currency === 'CNY' ? '元' : currency === 'USDT' ? 'U' : currency}`).join(' + ') || '0.00';
}

export function sumFinanceDisplayAmounts(values: (number | null)[]): number | null {
  return values.every((value) => value !== null && Number.isFinite(value))
    ? values.reduce<number>((sum, value) => sum + (value as number), 0) : null;
}

function financeFeeUnit(order: any): string {
  return financeDisplayCurrency(order.interest_rate_currency || order.interest_base_currency) === 'CNY' ? '元' : 'U';
}

function formatFinanceDaily(order: any, liveRate: unknown): string {
  const display = getFinanceFeeDisplay(order, liveRate);
  if (display.daily !== null) return `${display.daily.toFixed(2)} ${financeFeeUnit(order)}`;
  const originalUnit = display.baseCurrency === 'CNY' ? '元' : 'U';
  return `${formatFxEstimate(display.dailyOriginal, 'toFixed', 2)} ${originalUnit}（换汇待更新）`;
}

// 持币量格式化：整数位数 + 小数位数 = 5位，不足补0
function formatQty(val: string | number, coin?: string): string {
  const n = parseFloat(String(val) || '0');
  if (isNaN(n)) return coin === 'ETH' ? '0.00' : '0.0000';
  if (coin === 'ETH') return n.toFixed(2);
  const intPart = Math.floor(Math.abs(n)).toString();
  const intLen = intPart === '0' ? 1 : intPart.length;
  const decLen = Math.max(0, 5 - intLen);
  return n.toFixed(decLen);
}

function formatWalletAssetAmount(value: string | number, assetCode: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  const normalizedCode = String(assetCode || '').toUpperCase();
  if (normalizedCode === 'USDT' || normalizedCode === 'CNY') {
    return amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const absolute = Math.abs(amount);
  const maximumFractionDigits = absolute >= 1000 ? 2 : absolute >= 1 ? 4 : 8;
  return amount.toLocaleString('zh-CN', { maximumFractionDigits });
}

function formatWalletUsdtValue(value: number | null | undefined): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '估值待报价';
  return `≈ ${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} U`;
}

const now = new Date();
const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

// 权益折扣档位 → 用户实际仍拥有的资金比例
const EQUITY_DISCOUNT_RATES: Record<number, number> = {
  0: 1.0, 1: 0.6667, 2: 0.4444, 3: 0.3333, 4: 0.2667,
  5: 0.2222, 6: 0.1905, 7: 0.1667, 8: 0.1481, 9: 0.1333,
};

function calcFeeItem(o: any, orderMultiplier: number) {
  const amount = parseFloat(o.amount || '0');
  // 5X订单：价值 = 投入 × 5，管理费年化 12%（不除 0.75），不降档；与谷底增筹管理费同页汇总，参与按成员缺口统计。
  const is5X = !o.isGift && isFiveXOrderType(o.orderType || o.order_type || '');
  const tradeValue = o.isGift ? amount : (is5X ? amount * AF_5X_MULTIPLIER : amount * orderMultiplier);
  const feeStartAt = getAfManagementFeeStartAt(o);
  const dailyFee = feeStartAt ? (is5X ? tradeValue * AF_5X_MANAGEMENT_ANNUAL_RATE / 365 : tradeValue / 0.75 * 0.12 / 365) : 0;
  const confirmedDate = feeStartAt ? new Date(feeStartAt) : null;
  const confirmedDay = confirmedDate ? new Date(confirmedDate.getFullYear(), confirmedDate.getMonth(), confirmedDate.getDate()) : null;
  let holdDays: number;
  let feeType: 'ongoing' | 'settled';
  if (o.sellStatus === 'sold' && o.sellConfirmedAt) {
    const sellDate = new Date(o.sellConfirmedAt);
    const sellDay = new Date(sellDate.getFullYear(), sellDate.getMonth(), sellDate.getDate());
    holdDays = confirmedDay ? Math.max(1, Math.floor((sellDay.getTime() - confirmedDay.getTime()) / (1000 * 60 * 60 * 24)) + 1) : 0;
    feeType = 'settled';
  } else {
    holdDays = confirmedDay ? Math.max(1, Math.floor((todayStart.getTime() - confirmedDay.getTime()) / (1000 * 60 * 60 * 24)) + 1) : 0;
    feeType = 'ongoing';
  }
  const totalFee = dailyFee * holdDays;
  // 按年化 12% 口径：日费率 = 订单价值 × 0.12 ÷ 365，累计 = × 持有天数
  const dailyFee12 = feeStartAt ? tradeValue * 0.12 / 365 : 0;
  const totalFee12 = dailyFee12 * holdDays;
  // 名义年化费率 与 实际年化费率（按档位折扣率折算）
  const nominalApr = tradeValue > 0 ? (dailyFee * 365 / tradeValue) : 0;
  const equityTier = o.equityTier || 0;
  let discountRate: number;
  if (is5X) {
    discountRate = 1.0;
  } else if (o.tierMode === 'linear') {
    const buyP = parseFloat(o.limitPrice || '0');
    const allLow = o.allTimeLowPrice ? parseFloat(String(o.allTimeLowPrice)) : 0;
    discountRate = (buyP > 0 && allLow > 0) ? Math.max(0, 1 - (buyP - allLow) / buyP) : 1.0;
  } else {
    discountRate = EQUITY_DISCOUNT_RATES[equityTier] ?? 1.0;
  }
  const actualApr = discountRate > 0 ? (nominalApr / discountRate) : nominalApr;
  const orderDate = new Date(o.createdAt);
  const yy = String(orderDate.getFullYear()).slice(2);
  const mm = String(orderDate.getMonth() + 1).padStart(2, '0');
  const dd = String(orderDate.getDate()).padStart(2, '0');
  const orderNo = `AF${yy}${mm}${dd}${String(o.id).padStart(6, '0')}`;
  return { ...o, orderNo, holdDays, dailyFee, totalFee, dailyFee12, totalFee12, feeType, tradeValue, nominalApr, actualApr, equityTier, discountRate, is5X };
}

export default function AfFeeDetail() {
  const params = useParams();
  const [, setLocation] = useLocation();
  const ledgerId = params?.id ? parseInt(params.id) : 0;

  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set());
  const [feeFilter, setFeeFilter] = useState<'all' | 'ongoing' | 'settled' | 'byDate' | 'byPerson' | 'byCoin'>('all');
  const [expandedCoins, setExpandedCoins] = useState<Set<string>>(new Set());
  const toggleCoin = (c: string) => setExpandedCoins(prev => { const n = new Set(prev); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  const toggleDate = (d: string) => setExpandedDates(prev => { const n = new Set(prev); n.has(d) ? n.delete(d) : n.add(d); return n; });
  type DateSortKey = 'nickname' | 'id' | 'tier' | 'coin' | 'quantity' | 'amount' | 'dailyFee';
  const [dateSortConfig, setDateSortConfig] = useState<Record<string, { key: DateSortKey; asc: boolean }>>({});
  const handleDateSort = (dateKey: string, key: DateSortKey) => {
    setDateSortConfig(prev => {
      const cur = prev[dateKey];
      if (cur && cur.key === key) return { ...prev, [dateKey]: { key, asc: !cur.asc } };
      return { ...prev, [dateKey]: { key, asc: false } };
    });
  };
  const [expandedPersons, setExpandedPersons] = useState<Set<string>>(new Set());
  const togglePerson = (uid: string) => setExpandedPersons(prev => { const n = new Set(prev); n.has(uid) ? n.delete(uid) : n.add(uid); return n; });
  const [walletAssetDetail, setWalletAssetDetail] = useState<{ userId: number; name: string; focus: 'total' | 'available' } | null>(null);
  const [aprInfo, setAprInfo] = useState<any | null>(null);
  const [detailOrder, setDetailOrder] = useState<any | null>(null);
  const [finDetailOrder, setFinDetailOrder] = useState<any | null>(null);
  // 谷底增稠管理费弹窗
  const [collectModal, setCollectModal] = useState<{ order: any; totalFee: number; prepaidFee: number } | null>(null);
  // 谷底增稠订单详情弹窗
  const [gjDetailOrder, setGjDetailOrder] = useState<any | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectNote, setCollectNote] = useState('');
  const [collectLoading, setCollectLoading] = useState(false);
  const collectMutation = trpc.ledger.afAdminCollectPrepaidFee.useMutation();
  // 查询历史扣除记录
  const { data: prepaidLogsData, refetch: refetchPrepaidLogs } = trpc.ledger.afGetPrepaidFeeLogs.useQuery(
    { ledgerId, orderId: collectModal?.order?.id ?? 0 },
    { enabled: !!collectModal?.order?.id }
  );
  const utils = trpc.useUtils();
  // 表格排序：点表头切换字段与正/倒序
  const [sortKey, setSortKey] = useState<'holdDays' | 'totalFee' | 'nominalApr' | 'actualApr' | null>(null);
  const [sortAsc, setSortAsc] = useState(false);
  const toggleSort = (key: 'holdDays' | 'totalFee' | 'nominalApr' | 'actualApr') => {
    if (sortKey === key) {
      setSortAsc(prev => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  // 顶部主 Tab：谷底增筹（当前 af_orders）/ 融资付息（ledger_orders, finance）
  // 谷底增筹搜索关键词
  const [gujianSearch, setGujianSearch] = useState('');
  // 融资付息订单表格排序
  const [finSortKey, setFinSortKey] = useState<string | null>(null);
  const [finSortAsc, setFinSortAsc] = useState(true);
  // 融资付息订单搜索关键词
  const [finSearch, setFinSearch] = useState('');
  // 融资付息分组筛选：列表/按日期/按人员/按币种
  const [finGroupFilter, setFinGroupFilter] = useState<'byDate' | 'byPerson' | 'byDirection' | 'byType'>('byDate');
  // 按人员视图订单排序
  const [finPersonOrderSort, setFinPersonOrderSort] = useState<'date' | 'rate' | 'daily' | 'coin'>('daily');
  const [finPersonOrderSortAsc, setFinPersonOrderSortAsc] = useState(true);
  // 谷底增稠人员视图订单排序
  const [gjPersonOrderSort, setGjPersonOrderSort] = useState<'days' | 'acc' | 'paid' | 'pending' | 'amount' | 'coin'>('days');
  const [gjPersonOrderSortAsc, setGjPersonOrderSortAsc] = useState(true);
  // 按人员视图人员列表排序：default=付息在前+日息, payable=应付从高到低
  const [finPersonListSort, setFinPersonListSort] = useState<'default' | 'payable'>('default');
  const [gujianPersonSort, setGujianPersonSort] = useState<'daily' | 'amount' | 'days'>('daily');
  // 融资付息收/付方向筛选：全部/我方收息/我方付息
  const [finDirectionFilter, setFinDirectionFilter] = useState<'all' | 'collect' | 'pay'>('all');
  // 融资付息天数Tooltip
  const [finDaysTooltip, setFinDaysTooltip] = useState<{ orderId: number; start: string; days: number } | null>(null);
  const finDaysTriggerRef = useRef<HTMLButtonElement | null>(null);
  // 计息本金折算详情Tooltip
  const [finBaseTooltip, setFinBaseTooltip] = useState<{ orderId: number; coin: string; baseRaw: number; baseU: number; rate: number } | null>(null);
  const finBaseTriggerRef = useRef<HTMLElement | null>(null);
  // 融资付息收费弹窗
  const [finChargeModal, setFinChargeModal] = useState<{ order: any } | null>(null);
  // 已付利息记录弹窗
  const [finPaidDetailOrderId, setFinPaidDetailOrderId] = useState<number | null>(null);
  const [finChargeAmount, setFinChargeAmount] = useState('');
  const [finChargeCurrency, setFinChargeCurrency] = useState<'U' | 'CNY'>('U');
  const [finChargeDate, setFinChargeDate] = useState(new Date().toISOString().slice(0, 10));
  const [finChargeNote, setFinChargeNote] = useState('');
  const [finChargeLoading, setFinChargeLoading] = useState(false);
  const addFinPaymentMutation = trpc.ledger.financeAddInterestPayment.useMutation({
    onSuccess: () => {
      setFinChargeModal(null);
      setFinChargeAmount('');
      setFinChargeNote('');
      utils.ledger.financeGetInterestPaymentSummary.invalidate();
      utils.ledger.financeGetInterestPayments.invalidate();
    },
    onError: (e: any) => alert('收费失败：' + e.message),
  });
  const toggleFinSort = (key: string) => {
    if (finSortKey === key) {
      setFinSortAsc(prev => !prev);
    } else {
      setFinSortKey(key);
      setFinSortAsc(true);
    }
  };
  // 收息判断：年利率 > 0（正数）= 收息
  //           年利率 = 0 或 < 0（零或负数）= 付息
  //           年利率为 null 时默认付息
  // 不依赖 principal_lent_out 字段，统一以年利率为准
  const isCollect = (o: any) => {
    const rate = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
    return rate != null && rate > 0;
  };

  // 读取 URL ?tab= 参数初始化 mainTab
  const [mainTab, setMainTab] = useState<'gujian' | 'finance'>(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    return tab === 'finance' ? 'finance' : 'gujian';
  });

  const { data: orders, isLoading } = trpc.ledger.afAdminGetOrders.useQuery(
    { ledgerId },
    { enabled: !!ledgerId }
  );
  const { data: switch525Data } = trpc.ledger.af525GetSwitch.useQuery(
    { ledgerId },
    { enabled: ledgerId === 52, staleTime: 30_000, refetchOnWindowFocus: true }
  );
  const orderMultiplier = ledgerId === 52 && (switch525Data as any)?.enabled ? 5 : 5.25;

  // 融资付息订单（仅切到该 Tab 时加载）
  const { data: financeOrdersData, isLoading: financeLoading } = trpc.ledger.financeGetOrders.useQuery(
    { ledgerId },
    { enabled: !!ledgerId && mainTab === 'finance' }
  );
  const financeOrdersRaw: any[] = Array.isArray((financeOrdersData as any)?.orders)
    ? (financeOrdersData as any).orders
    : (Array.isArray(financeOrdersData) ? (financeOrdersData as any) : []);
  // 保留 finance 和 funder 主订单（均为管理员在 ledger_orders 表开的单），不过滤 _isParticipant
  // 谷底增筹是 af_orders 表，与此处完全不同的数据源，不会重叠
  const financeOrders: any[] = financeOrdersRaw
    .filter((o: any) => (o.order_role == null || o.order_role === 'finance' || o.order_role === 'funder'))
    .map((o: any) => {
      // 期权订单： coin 字段存的是 BTC（历史遗留），实际币种应读取 option_info.coin
      if (o.asset_type === 'crypto_option' && o.option_info) {
        try {
          const optInfo = typeof o.option_info === 'string' ? JSON.parse(o.option_info) : o.option_info;
          if (optInfo?.coin) return { ...o, coin: optInfo.coin };
        } catch {}
      }
      return o;
    });
  // 人员范围必须独立：谷底增筹为 YJH 推荐体系中属于 52 号账本的成员；融资付息为 52 号账本全体真实成员。
  const { data: ledgerMembersData } = trpc.ledger.getMembers.useQuery(
    { ledgerId },
    { enabled: !!ledgerId }
  );
  const ledgerMembers: any[] = Array.isArray(ledgerMembersData)
    ? (ledgerMembersData as any[]).filter((member: any) => Number(member.userId) > 0)
    : [];
  const financeLedgerMembers = ledgerMembers;
  const { data: yjhInviteTreeData } = trpc.ledger.afGetInviteTree.useQuery(
    { ledgerId },
    { enabled: !!ledgerId && mainTab === 'gujian' }
  );
  const ledgerMemberIdSet = new Set(ledgerMembers.map((member: any) => Number(member.userId)));
  const gujianEligibleMembers: any[] = Array.isArray((yjhInviteTreeData as any)?.users)
    ? ((yjhInviteTreeData as any).users as any[]).filter((member: any) => ledgerMemberIdSet.has(Number(member.id)))
    : [];
  // 实时 CNY/USDT 汇率 — 走服务器tRPC，3秒刷新（与订单卡片、FinanceManagement 保持一致）
  const { data: cnyRateData } = trpc.exchange.getRate.useQuery({ fromcoin: 'USDT', tocoin: 'CNY', money: 1 }, { refetchInterval: 3000, staleTime: 1000 });
  const cnyRate = getUsdtCnyRate(cnyRateData) ?? Number.NaN;

  // 已付利息汇总（按订单聚合）
  const finOrderIds = useMemo(
    () => financeOrders.map((o: any) => Number(o.id)),
    [financeOrders]
  );
  const finPaidInputs = buildFinanceInterestSummaryInputs(ledgerId, finOrderIds);
  const finPaidEnabled = !!ledgerId && mainTab === 'finance';
  // 每批最多200单，全量覆盖；原procedure缓存键保留ledger/订单隔离及付款后的invalidate。
  const finPaidQueries = trpc.useQueries(t => finPaidInputs.map(input =>
    t.ledger.financeGetInterestPaymentSummary(input, { enabled: finPaidEnabled })
  ));
  const finPaidSummary = mergeFinanceInterestSummaryResults(
    finPaidQueries, finPaidInputs.length, finPaidEnabled
  );
  const finPaidSummaryError = finPaidQueries.some(query => query.isError);
  const finPaidMap: Record<number, number> = Object.fromEntries(financeOrders.map((order: any) => [Number(order.id), getFinancePaidDisplay(finPaidSummary, Number(order.id), 'USDT') ?? Number.NaN]));
  // 已付利息记录弹窗查询
  const { data: finPaidDetailPayments } = trpc.ledger.financeGetInterestPayments.useQuery(
    { ledgerId, orderId: finPaidDetailOrderId! },
    { enabled: !!finPaidDetailOrderId && !!ledgerId }
  );
  const finPaidDetailList = Array.isArray(finPaidDetailPayments) ? finPaidDetailPayments : [];

  const feeItems = ((orders as any[]) ?? [])
    .filter((o: any) => o.side === 'buy' && o.status === 'completed')
    .map((order: any) => calcFeeItem(order, orderMultiplier));

  const userMap = new Map<string, { userId: string; nickname: string; username: string; orders: ReturnType<typeof calcFeeItem>[] }>();
  for (const item of feeItems) {
    const uid = String(item.userId || item.username || 'unknown');
    const nickname = item.nickname || item.username || uid;
    const username = item.username || '';
    if (!userMap.has(uid)) {
      userMap.set(uid, { userId: uid, nickname, username, orders: [] });
    }
    userMap.get(uid)!.orders.push(item);
  }

  const userGroups = Array.from(userMap.values()).map(u => {
    const ongoingFee = u.orders.filter(o => o.feeType === 'ongoing').reduce((s, o) => s + o.totalFee, 0);
    const settledFee = u.orders.filter(o => o.feeType === 'settled').reduce((s, o) => s + o.totalFee, 0);
    const totalFee = ongoingFee + settledFee;
    const ongoingCount = u.orders.filter(o => o.feeType === 'ongoing').length;
    const settledCount = u.orders.filter(o => o.feeType === 'settled').length;
    return { ...u, ongoingFee, settledFee, totalFee, ongoingCount, settledCount };
  }).sort((a, b) => b.totalFee - a.totalFee);

  const gujianKw = gujianSearch.trim().toLowerCase();
  const filteredGroups = userGroups.map(g => ({
    ...g,
    orders: g.orders.filter(o => {
      // 状态筛选
      if (feeFilter !== 'all' && o.feeType !== feeFilter) return false;
      // 搜索关键词过滤
      if (gujianKw) {
        const nick = (o.nickname || o.username || '').toLowerCase();
        const orderNo = (o.orderNo || '').toLowerCase();
        const coin = (o.coin || '').toLowerCase();
        if (!nick.includes(gujianKw) && !orderNo.includes(gujianKw) && !coin.includes(gujianKw)) return false;
      }
      return true;
    }),
  })).filter(g => g.orders.length > 0);

  // 批量查询当前模块统计范围内成员的【全局】钱包余额（口径与钱包页一致）。
  // 谷底增筹：YJH 推荐体系与 52 号账本成员的交集；融资付息：52 号账本全体真实成员。
  const memberUserIds = Array.from(
    new Set(
      (mainTab === 'gujian'
        ? gujianEligibleMembers.map((member: any) => Number(member.id))
        : financeLedgerMembers.map((member: any) => Number(member.userId)))
        .filter((id: number) => Number.isFinite(id) && id > 0)
    )
  );
  const { data: memberBalances } = trpc.recharge.getMembersBalance.useQuery(
    { ledgerId: 52, userIds: memberUserIds },
    { enabled: ledgerId === 52 && mainTab === 'finance' && memberUserIds.length > 0 }
  );
  // 谷底增筹管理费：缺口抵扣必须使用钱包未冻结的可用余额，不能把其他订单的冻结资金再计入。
  const { data: gujianMemberWallets } = trpc.recharge.getMembersBalanceSummary.useQuery(
    { ledgerId: 52, userIds: memberUserIds },
    {
      enabled: ledgerId === 52 && mainTab === 'gujian' && memberUserIds.length > 0,
      // 钱包总额、冻结和可用估值统一跟随服务器价格缓存的30秒刷新节拍。
      refetchInterval: 30_000,
      staleTime: 25_000,
    }
  );
  const { data: walletAssetSummary, isLoading: walletAssetSummaryLoading } = trpc.recharge.getMemberWalletAssetSummary.useQuery(
    { ledgerId: 52, userId: walletAssetDetail?.userId ?? 0 },
    {
      enabled: ledgerId === 52 && mainTab === 'gujian' && !!walletAssetDetail?.userId,
      refetchInterval: 30_000,
      staleTime: 25_000,
    }
  );

  const totalOngoing = feeItems.filter(f => f.feeType === 'ongoing').reduce((s, f) => s + f.totalFee, 0);
  const totalSettled = feeItems.filter(f => f.feeType === 'settled').reduce((s, f) => s + f.totalFee, 0);
  const totalAll = totalOngoing + totalSettled;

  const toggleUser = (uid: string) => {
    setExpandedUsers(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
  };

  return (
    <div className="min-h-screen pb-10" style={{ background: '#f5f7fa' }}>

      {/* ── 顶部蓝色区域 ── */}
      <div style={{ background: 'linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%)' }}>
        {/* 导航栏 */}
        <div className="flex items-center px-4 pt-5 pb-1">
          <button
            onClick={() => setLocation(`/ledger/${ledgerId}`)}
            className="w-8 h-8 flex items-center justify-center rounded-full mr-3"
            style={{ background: 'rgba(255,255,255,0.18)' }}
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <span className="text-white font-semibold text-base">管理费明细</span>
          {/* 右上角主 Tab：谷底增筹 / 融资付息 */}
          <div className="ml-auto flex rounded-full p-0.5" style={{ background: 'rgba(255,255,255,0.14)' }}>
            {([
              { key: 'gujian' as const, label: '谷底增筹' },
              { key: 'finance' as const, label: '融资付息' },
            ]).map(t => (
              <button
                key={t.key}
                onClick={() => setMainTab(t.key)}
                className="px-3 py-1 rounded-full text-xs font-medium transition-all"
                style={mainTab === t.key
                  ? { background: '#fff', color: '#1e3a8a' }
                  : { background: 'transparent', color: 'rgba(255,255,255,0.75)' }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 蓝色汇总区域：按 tab 分别显示 */}
        {mainTab === 'gujian' ? (() => {
          // 谷底增筹：管理费进行中/已结清/累计 + 今日 + 预测
          const nowBJ = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
          const todayStartBJ = new Date(nowBJ.getFullYear(), nowBJ.getMonth(), nowBJ.getDate());
          const todayKey2 = `${nowBJ.getFullYear()}-${String(nowBJ.getMonth()+1).padStart(2,'0')}-${String(nowBJ.getDate()).padStart(2,'0')}`;
          let todayFee = 0;
          let todayOrderCount = 0;
          for (const item of feeItems) {
            if (!getAfManagementFeeStartAt(item)) continue;
            if (item.feeType === 'settled') {
              const sellDate = item.sellConfirmedAt ? new Date(item.sellConfirmedAt) : null;
              if (sellDate) {
                const sellBJ = new Date(sellDate.toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
                const sellDay = new Date(sellBJ.getFullYear(), sellBJ.getMonth(), sellBJ.getDate());
                if (sellDay.getTime() >= todayStartBJ.getTime()) { todayFee += item.dailyFee; todayOrderCount += 1; }
              }
            } else {
              todayFee += item.dailyFee;
              todayOrderCount += 1;
            }
          }
          // 预测计算：当前活跃订单的日费合计
          const todayActive = feeItems.filter((item: any) => {
            const feeStartAt = getAfManagementFeeStartAt(item);
            if (!feeStartAt) return false;
            const startBJ = new Date(new Date(feeStartAt).toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
            const startKey = `${startBJ.getFullYear()}-${String(startBJ.getMonth()+1).padStart(2,'0')}-${String(startBJ.getDate()).padStart(2,'0')}`;
            if (startKey > todayKey2) return false;
            if (item.feeType === 'settled' && item.sellConfirmedAt) {
              const sellBJ = new Date(new Date(item.sellConfirmedAt).toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
              const sellKey = `${sellBJ.getFullYear()}-${String(sellBJ.getMonth()+1).padStart(2,'0')}-${String(sellBJ.getDate()).padStart(2,'0')}`;
              return sellKey >= todayKey2;
            }
            return true;
          });
          const dailyTotal2 = todayActive.reduce((s: number, i: any) => s + i.dailyFee, 0);
          const monthlyForecast2 = dailyTotal2 * 30;
          const yearlyForecast2 = dailyTotal2 * 365;

          // 资金概况：与下方「人员」视图严格采用同一成员范围与缺口口径。
          const gjPersonOrders = new Map<string, { userId: number; orders: any[] }>();
          // 先放入 YJH 推荐体系中属于 52 号账本的全部成员；无订单但有余额的成员同样计入谷底增筹钱包汇总。
          for (const member of gujianEligibleMembers) {
            const userId = Number(member.id);
            if (userId > 0) gjPersonOrders.set(String(userId), { userId, orders: [] });
          }
          for (const item of feeItems) {
            if (item.feeType === 'settled') continue;
            const userKey = String(item.userId || item.username || 'unknown');
            // 不属于 YJH 推荐体系的订单，不纳入谷底增筹的人员、余额或缺口统计。
            if (!gjPersonOrders.has(userKey)) continue;
            gjPersonOrders.get(userKey)!.orders.push(item);
          }
          let gjWalletBalanceTotal = 0;
          let gjWalletFrozenTotal = 0;
          let gjWalletAvailableTotal = 0;
          let gjShortfallTotal = 0;
          let gjShortfallUserCount = 0;
          for (const person of Array.from(gjPersonOrders.values())) {
            const wallet = person.userId > 0 ? gujianMemberWallets?.[person.userId] : undefined;
            const walletTotal = Number(wallet?.total ?? 0);
            const walletFrozen = Number(wallet?.frozen ?? 0);
            const walletAvailable = Math.max(0, Number(wallet?.available ?? 0));
            gjWalletBalanceTotal += walletTotal;
            gjWalletFrozenTotal += walletFrozen;
            gjWalletAvailableTotal += walletAvailable;
            const pendingFee = person.orders.reduce((sum: number, order: any) => {
              const prepaid = parseFloat(order.prepaidFee || '0');
              return sum + (-Number(order.totalFee || 0) + prepaid);
            }, 0);
            const pendingAbs = Math.abs(pendingFee);
            if (pendingFee < 0 && walletAvailable < pendingAbs) {
              gjShortfallTotal += pendingAbs - walletAvailable;
              gjShortfallUserCount += 1;
            }
          }
          return (
            <div className="px-4 pb-4 pt-3 space-y-2">
              {/* 管理费汇总 — 横向 4 列表格 */}
              {(() => {
                const ongoingCnt2 = feeItems.filter((f: any) => f.feeType === 'ongoing').length;
                const settledCnt2 = feeItems.filter((f: any) => f.feeType === 'settled').length;
                const allCnt2 = feeItems.length;
                const todayStr2 = new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }).replace('/', '/');
                return (
                  <div className="rounded overflow-hidden" style={{ border: '1px solid #d1d5db', background: '#fff' }}>
                    {/* 表头 */}
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', borderBottom: '1px solid #e5e7eb', background: '#f8fafc' }}>
                      {[`管理费 ${todayStr2}`, '进行中(U)', '已结清(U)', '累计(U)'].map((h, i) => (
                        <div key={i} className="py-1.5 px-2 text-[10px] text-gray-400 text-center" style={{ borderRight: i < 3 ? '1px solid #e5e7eb' : 'none' }}>{h}</div>
                      ))}
                    </div>
                    {/* 订单数行 */}
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', borderBottom: '1px solid #e5e7eb' }}>
                      <div className="py-1.5 px-2 text-[10px] text-gray-400 text-center" style={{ borderRight: '1px solid #e5e7eb' }}>订单数</div>
                      <div className="py-1.5 px-2 text-xs text-center tabular-nums font-medium" style={{ color: '#d97706', borderRight: '1px solid #e5e7eb' }}>{ongoingCnt2}单</div>
                      <div className="py-1.5 px-2 text-xs text-center tabular-nums font-medium" style={{ color: '#16a34a', borderRight: '1px solid #e5e7eb' }}>{settledCnt2}单</div>
                      <div className="py-1.5 px-2 text-xs text-center tabular-nums font-bold" style={{ color: '#1e3a8a' }}>{allCnt2}单</div>
                    </div>
                    {/* 金额行 */}
                    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
                      <div className="py-1.5 px-2 text-[10px] text-gray-400 text-center" style={{ borderRight: '1px solid #e5e7eb' }}>应收(U)</div>
                      <div className="py-1.5 px-2 text-xs text-center tabular-nums font-medium" style={{ color: '#d97706', borderRight: '1px solid #e5e7eb' }}>{formatFxEstimate(totalOngoing, 'toFixed', 2)}</div>
                      <div className="py-1.5 px-2 text-xs text-center tabular-nums font-medium" style={{ color: '#16a34a', borderRight: '1px solid #e5e7eb' }}>{formatFxEstimate(totalSettled, 'toFixed', 2)}</div>
                      <div className="py-1.5 px-2 text-xs text-center tabular-nums font-bold" style={{ color: '#1e3a8a' }}>{formatFxEstimate(totalAll, 'toFixed', 2)}</div>
                    </div>
                  </div>
                );
              })()}
              {/* 预测行：日/月/年 — 横向 4 列表格 */}
              <div className="rounded overflow-hidden" style={{ border: '1px solid #d1d5db', background: '#fff' }}>
                {/* 表头行 */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', borderBottom: '1px solid #e5e7eb', background: '#f8fafc' }}>
                  {['管理费预测', '日费(U)', '月预测(U)', '年预测(U)'].map((h, i) => (
                    <div key={i} className="py-1.5 px-2 text-[10px] text-gray-400 text-center" style={{ borderRight: i < 3 ? '1px solid #e5e7eb' : 'none' }}>{h}</div>
                  ))}
                </div>
                {/* 数据行 */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
                  <div className="py-2 px-2 text-xs text-gray-500 text-center" style={{ borderRight: '1px solid #e5e7eb' }}>
                    {new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }).replace('/', '/')}
                  </div>
                  <div className="py-2 px-2 text-xs text-center tabular-nums font-medium" style={{ color: '#334155', borderRight: '1px solid #e5e7eb' }}>{formatFxEstimate(dailyTotal2, 'toFixed', 2)}</div>
                  <div className="py-2 px-2 text-xs text-center tabular-nums font-medium" style={{ color: '#0369a1', borderRight: '1px solid #e5e7eb' }}>{Math.round(monthlyForecast2)}</div>
                  <div className="py-2 px-2 text-xs text-center tabular-nums font-bold" style={{ color: '#16a34a' }}>{Math.round(yearlyForecast2)}</div>
                </div>
              </div>

              {/* 资金概况：缺口仅以钱包未冻结的可用余额抵扣 */}
              <div className="grid grid-cols-3 overflow-hidden rounded" style={{ border: '1px solid #d1d5db', background: '#fff' }}>
                {[
                  { label: '钱包总额(U)', value: gjWalletBalanceTotal.toFixed(2), color: gjWalletBalanceTotal > 0 ? '#dc2626' : '#94a3b8', hint: `${gjPersonOrders.size} 人` },
                  { label: '钱包可用(U)', value: gjWalletAvailableTotal.toFixed(2), color: gjWalletAvailableTotal > 0 ? '#dc2626' : '#94a3b8', hint: `冻结 ${gjWalletFrozenTotal.toFixed(2)} U` },
                  { label: '缺口总额(U)', value: gjShortfallTotal > 0 ? `-${gjShortfallTotal.toFixed(2)}` : '0.00', color: gjShortfallTotal > 0 ? '#16a34a' : '#94a3b8', hint: gjShortfallUserCount > 0 ? `${gjShortfallUserCount} 人存在缺口` : '暂无缺口' },
                ].map((item, index) => (
                  <div key={item.label} className="flex flex-col items-center justify-center gap-0.5 px-1 py-2" style={{ background: index === 2 && gjShortfallTotal > 0 ? '#fff7f7' : '#fff', borderRight: index < 2 ? '1px solid #e5e7eb' : 'none' }}>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-gray-500 whitespace-nowrap">{item.label}</div>
                    </div>
                    <div className="text-[12px] font-bold tabular-nums whitespace-nowrap" style={{ color: item.color }}>{item.value}</div>
                    <div className="text-[9px] text-gray-400 whitespace-nowrap">{item.hint}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })() : (() => {
          // 缺 FX 只影响依赖换汇的合计，不隐藏订单数、原币日息或付款入口。
          // 融资付息：收息/付息/日息汇总
          const ongoingOrders = financeOrders.filter((o: any) => o.status === 'active');
          const getBase = (o: any) => {
            const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
            return getFinanceFeeDisplay(o, cnyRate).baseU ?? Number.NaN;
          };
          const getDailyAbs = (o: any) => {
            const b = getBase(o);
            if (!Number.isFinite(b)) return Number.NaN;
            const r = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
            return (b && r != null) ? Math.abs(b * (r / 100) / 365) : 0;
          };
          const collectOrders = ongoingOrders.filter((o: any) => isCollect(o));
          const payOrders = ongoingOrders.filter((o: any) => !isCollect(o));
          const collectDailyTotal = sumFinanceDisplayAmounts(collectOrders.map((o: any) => getDailyAbs(o))) ?? Number.NaN;
          const payDailyTotal = sumFinanceDisplayAmounts(payOrders.map((o: any) => getDailyAbs(o))) ?? Number.NaN;
          const netDaily = collectDailyTotal - payDailyTotal;
          const collectBaseTotal = collectOrders.reduce((s: number, o: any) => s + getBase(o), 0);
          const payBaseTotal = payOrders.reduce((s: number, o: any) => s + getBase(o), 0);

          // 资金概况：与下方「按人员」列表保持完全相同的成员范围及缺口口径。
          // 缺口仅针对付息订单：累计待付利息绝对值超过该成员当前钱包余额的部分。
          const getPersonDaily = (order: any) => {
            const rawBase = order.interest_base != null ? Number(order.interest_base) : (order.amount != null ? Number(order.amount) : 0);
            const baseInU = getFinanceFeeDisplay(order, cnyRate).baseU ?? Number.NaN;
            const annualRate = order.interest_rate_annual != null ? Number(order.interest_rate_annual) : null;
            return !Number.isFinite(baseInU) ? Number.NaN : baseInU && annualRate != null ? baseInU * (Math.abs(annualRate) / 100) / 365 : 0;
          };
          const financePersonOrders = new Map<string, { userId: number; orders: any[] }>();
          // 融资付息固定覆盖 52 号账本全体真实成员；无订单但有余额的成员也参与钱包余额汇总。
          for (const member of financeLedgerMembers) {
            const userId = Number(member.userId);
            if (userId > 0) financePersonOrders.set(String(userId), { userId, orders: [] });
          }
          for (const order of ongoingOrders) {
            const userKey = String(order.user_id || order.userId || order.username || 'unknown');
            const numericUserId = parseInt(order.user_id || order.userId || '0');
            if (!financePersonOrders.has(userKey)) {
              financePersonOrders.set(userKey, {
                userId: Number.isFinite(numericUserId) ? numericUserId : 0,
                orders: [],
              });
            }
            financePersonOrders.get(userKey)!.orders.push(order);
          }
          const todayForWalletSummary = new Date();
          const todayWalletSummaryStr = `${todayForWalletSummary.getFullYear()}-${String(todayForWalletSummary.getMonth() + 1).padStart(2, '0')}-${String(todayForWalletSummary.getDate()).padStart(2, '0')}`;
          let walletBalanceTotal = 0;
          let shortfallTotal = 0;
          let shortfallUserCount = 0;
          let shortfallKnown = true;
          for (const person of Array.from(financePersonOrders.values())) {
            const walletBalance = person.userId > 0 && memberBalances ? Number(memberBalances[person.userId] ?? 0) : 0;
            walletBalanceTotal += walletBalance;
            const pendingPayable = person.orders
              .filter((order: any) => !isCollect(order))
              .reduce((sum: number, order: any) => {
                const paidAmount = finPaidMap[Number(order.id)] != null ? Number(finPaidMap[Number(order.id)]) : 0;
                const startDate = order.interest_start_date || order.buy_date || '';
                if (!startDate) return sum;
                const accumulatedDays = Math.max(0, Math.round((new Date(todayWalletSummaryStr).getTime() - new Date(startDate.slice(0, 10)).getTime()) / 86400000) + 1);
                return sum + (-getPersonDaily(order) * accumulatedDays + paidAmount);
              }, 0);
            if (!Number.isFinite(pendingPayable)) shortfallKnown = false;
            const pendingAbs = Math.abs(pendingPayable);
            if (pendingPayable < 0 && walletBalance < pendingAbs) {
              shortfallTotal += pendingAbs - walletBalance;
              shortfallUserCount += 1;
            }
          }
          return (
            <div className="px-4 pb-4 pt-3 space-y-2">
              {/* 本金规模（左）+ 订单概况（右） */}
{(() => {
                const todayStr = new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }).replace('/', '/');
                const BORDER = '1px solid rgba(0,0,0,0.09)';
                const CELL_BG = 'rgba(255,255,255,0.80)';
                const HEADER_BG = 'rgba(255,255,255,0.92)';
                return (
                <>
                <div className="grid grid-cols-2 gap-2">
                  {/* 本金规模线框表格 */}
                  <div className="overflow-hidden rounded" style={{ border: BORDER }}>
                    <div className="flex" style={{ borderBottom: BORDER }}>
                      <div className="flex items-center px-2 py-1.5" style={{ width: '80px', flexShrink: 0, background: HEADER_BG }}>
                        <span className="text-[10px] font-medium text-gray-500">本金规模</span>
                      </div>
                      <div className="flex-1 flex items-center justify-end px-2 py-1.5" style={{ background: HEADER_BG }}>
                        <span className="text-[10px] font-medium text-gray-400">{todayStr}</span>
                      </div>
                    </div>
                    {[
                      { label: '收息本金(U)', value: '+' + formatFxEstimate(collectBaseTotal, 'toFixed', 0), color: '#dc2626' },
                      { label: '付息本金(U)', value: '-' + formatFxEstimate(payBaseTotal, 'toFixed', 0), color: '#16a34a' },
                      { label: '净本金(U)', value: (collectBaseTotal - payBaseTotal >= 0 ? '+' : '') + formatFxEstimate((collectBaseTotal - payBaseTotal), 'toFixed', 0), color: collectBaseTotal >= payBaseTotal ? '#dc2626' : '#16a34a', bold: true },
                    ].map((row, i, arr) => (
                      <div key={i} className="flex" style={{ borderBottom: i < arr.length - 1 ? BORDER : 'none' }}>
                        <div className="flex items-center px-2 py-1.5" style={{ width: '80px', flexShrink: 0, borderRight: BORDER, background: CELL_BG }}>
                          <span className="text-[10px] text-gray-500 whitespace-nowrap">{row.label}</span>
                        </div>
                        <div className="flex-1 flex items-center justify-end px-2 py-1.5" style={{ background: CELL_BG }}>
                          <span className={`text-xs tabular-nums ${row.bold ? 'font-bold' : 'font-semibold'}`} style={{ color: row.color }}>{row.value}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* 订单概况线框表格 */}
                  <div className="overflow-hidden rounded" style={{ border: BORDER }}>
                    <div className="flex" style={{ borderBottom: BORDER }}>
                      <div className="flex items-center px-2 py-1.5" style={{ width: '80px', flexShrink: 0, background: HEADER_BG }}>
                        <span className="text-[10px] font-medium text-gray-500">订单概况</span>
                      </div>
                      <div className="flex-1 flex items-center justify-end px-2 py-1.5" style={{ background: HEADER_BG }}>
                        <span className="text-[10px] font-medium text-gray-400">{todayStr}</span>
                      </div>
                    </div>
                    {[
                      { label: '收息单', value: `${collectOrders.length} 单`, color: '#16a34a' },
                      { label: '付息单', value: `${payOrders.length} 单`, color: '#dc2626' },
                      { label: '共', value: `${ongoingOrders.length} 单`, color: '#111827', bold: true },
                    ].map((row, i, arr) => (
                      <div key={i} className="flex" style={{ borderBottom: i < arr.length - 1 ? BORDER : 'none' }}>
                        <div className="flex items-center px-2 py-1.5" style={{ width: '80px', flexShrink: 0, borderRight: BORDER, background: CELL_BG }}>
                          <span className="text-[10px] text-gray-500 whitespace-nowrap">{row.label}</span>
                        </div>
                        <div className="flex-1 flex items-center justify-end px-2 py-1.5" style={{ background: CELL_BG }}>
                          <span className={`text-xs tabular-nums ${row.bold ? 'font-bold' : 'font-semibold'}`} style={{ color: row.color }}>{row.value}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 资金概况：成员钱包余额总额与缺口总额 */}
                <div className="grid grid-cols-2 overflow-hidden rounded" style={{ border: BORDER }}>
                  {[
                    { label: '钱包余额总额(U)', value: walletBalanceTotal.toFixed(2), color: walletBalanceTotal > 0 ? '#dc2626' : walletBalanceTotal < 0 ? '#16a34a' : '#94a3b8', hint: `${financePersonOrders.size} 人` },
                    { label: '缺口总额(U)', value: !shortfallKnown ? '汇率/估值待更新' : shortfallTotal > 0 ? `-${shortfallTotal.toFixed(2)}` : '0.00', color: shortfallTotal > 0 ? '#16a34a' : '#94a3b8', hint: !shortfallKnown ? '合计不完整' : shortfallUserCount > 0 ? `${shortfallUserCount} 人存在缺口` : '暂无缺口' },
                  ].map((item, index) => (
                    <div key={item.label} className="flex items-center justify-between gap-2 px-3 py-2" style={{ background: index === 1 && shortfallTotal > 0 ? '#fff7f7' : HEADER_BG, borderRight: index === 0 ? BORDER : 'none' }}>
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium text-gray-500 whitespace-nowrap">{item.label}</div>
                        <div className="text-[9px] text-gray-400 mt-0.5 whitespace-nowrap">{item.hint}</div>
                      </div>
                      <div className="text-sm font-bold tabular-nums whitespace-nowrap" style={{ color: item.color }}>{item.value}</div>
                    </div>
                  ))}
                </div>
                </>
                );
              })()}
              {/* 利息预测（收息 + 付息 + 汇总） */}
              {/* 利息预测线框表格：4列（利息预测标题 / 日息 / 月预测 / 年预测），3行（收息 / 付息 / 汇总） */}
              <div className="overflow-hidden rounded" style={{ border: '1px solid rgba(255,255,255,0.30)' }}>
                {/* 表头行 */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', borderBottom: '1px solid rgba(0,0,0,0.10)' }}>
                  {['利息预测', '日息(U)', '月预测(U)', '年预测(U)'].map((h, i) => (
                    <div key={i} className="flex items-center justify-center py-1.5 px-1" style={{ borderRight: i < 3 ? '1px solid rgba(0,0,0,0.08)' : 'none', background: 'rgba(255,255,255,0.85)' }}>
                      <span className="text-[10px] font-medium text-gray-500">{h}</span>
                    </div>
                  ))}
                </div>
                {/* 收息行 */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', borderBottom: '1px solid rgba(0,0,0,0.07)' }}>
                  {[
                    { v: '收息(应收)', color: '#374151', bold: false },
                    { v: `+${formatFxEstimate(collectDailyTotal, 'toFixed', 2)}`, color: '#dc2626', bold: true },
                    { v: `+${formatFxEstimate(Math.round(collectDailyTotal * 30), 'toFixed', 0)}`, color: '#dc2626', bold: true },
                    { v: `+${formatFxEstimate(Math.round(collectDailyTotal * 365), 'toFixed', 0)}`, color: '#dc2626', bold: true },
                  ].map((col, i) => (
                    <div key={i} className="flex items-center justify-center py-1.5 px-1" style={{ borderRight: i < 3 ? '1px solid rgba(0,0,0,0.07)' : 'none', background: 'rgba(255,255,255,0.75)' }}>
                      <span className={`text-xs tabular-nums ${col.bold ? 'font-semibold' : ''}`} style={{ color: col.color }}>{col.v}</span>
                    </div>
                  ))}
                </div>
                {/* 付息行 */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', borderBottom: '1px solid rgba(0,0,0,0.10)' }}>
                  {[
                    { v: '付息(应付)', color: '#374151', bold: false },
                    { v: `-${formatFxEstimate(payDailyTotal, 'toFixed', 2)}`, color: '#16a34a', bold: true },
                    { v: `-${formatFxEstimate(Math.round(payDailyTotal * 30), 'toFixed', 0)}`, color: '#16a34a', bold: true },
                    { v: `-${formatFxEstimate(Math.round(payDailyTotal * 365), 'toFixed', 0)}`, color: '#16a34a', bold: true },
                  ].map((col, i) => (
                    <div key={i} className="flex items-center justify-center py-1.5 px-1" style={{ borderRight: i < 3 ? '1px solid rgba(0,0,0,0.07)' : 'none', background: 'rgba(255,255,255,0.75)' }}>
                      <span className={`text-xs tabular-nums ${col.bold ? 'font-semibold' : ''}`} style={{ color: col.color }}>{col.v}</span>
                    </div>
                  ))}
                </div>
                {/* 汇总行 */}
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
                  {[
                    { v: '汇总', color: '#111827', bold: true },
                    { v: `${netDaily >= 0 ? '+' : ''}${formatFxEstimate(netDaily, 'toFixed', 2)}`, color: netDaily > 0 ? '#dc2626' : netDaily < 0 ? '#16a34a' : '#94a3b8', bold: true },
                    { v: `${netDaily >= 0 ? '+' : ''}${formatFxEstimate(Math.round(netDaily * 30), 'toFixed', 0)}`, color: netDaily > 0 ? '#dc2626' : netDaily < 0 ? '#16a34a' : '#94a3b8', bold: true },
                    { v: `${netDaily >= 0 ? '+' : ''}${formatFxEstimate(Math.round(netDaily * 365), 'toFixed', 0)}`, color: netDaily > 0 ? '#dc2626' : netDaily < 0 ? '#16a34a' : '#94a3b8', bold: true },
                  ].map((col, i) => (
                    <div key={i} className="flex items-center justify-center py-2 px-1" style={{ borderRight: i < 3 ? '1px solid rgba(0,0,0,0.07)' : 'none', background: 'rgba(255,255,255,0.90)' }}>
                      <span className={`text-xs tabular-nums ${col.bold ? 'font-bold' : ''}`} style={{ color: col.color }}>{col.v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── 筛选 Tab（仅谷底增筹） ── */}
      {mainTab === 'gujian' && (
      <div className="bg-white border-b border-gray-100 px-3 py-2 sticky top-0 z-10">
        {/* 搜索框 */}
        <div className="flex items-center gap-2 mb-2">
        <div className="flex-1 flex items-center gap-2 bg-gray-50 rounded px-3 py-2 border border-gray-100">
          <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" /></svg>
          <input
            type="text"
            value={gujianSearch}
            onChange={e => setGujianSearch(e.target.value)}
            placeholder="搜索用户名、订单号、币种…"
            className="flex-1 text-sm outline-none bg-transparent text-gray-700 placeholder-gray-400"
          />
          {gujianSearch && (
            <button type="button" onClick={() => setGujianSearch('')} className="text-gray-400 hover:text-gray-600 flex-shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          )}
        </div>
        </div>
        {/* 分组筛选按钮（单行合并） */}
        {(() => {
          const ongoingCnt = feeItems.filter((f: any) => f.feeType === 'ongoing').length;
          const settledCnt = feeItems.filter((f: any) => f.feeType === 'settled').length;
          const allCnt = feeItems.length;
          const ACTIVE = { background: '#2563eb', color: '#fff' };
          const INACTIVE = { background: '#eff2f9', color: '#6b7280' };
          return (
            <div className="flex gap-1.5">
              {([
                { key: 'all' as const, label: `全部(${allCnt})`, flex: false },
                { key: 'ongoing' as const, label: `进行(${ongoingCnt})`, flex: false },
                { key: 'settled' as const, label: `结清(${settledCnt})`, flex: false },
                { key: 'byDate' as const, label: '日期', flex: true },
                { key: 'byPerson' as const, label: '人员', flex: true },
                { key: 'byCoin' as const, label: '币种', flex: true },
              ]).map(t => (
                <button key={t.key} onClick={() => setFeeFilter(t.key)}
                  className={`${t.flex ? 'flex-1' : ''} py-1.5 rounded text-xs font-medium transition-all whitespace-nowrap px-2`}
                  style={feeFilter === t.key ? ACTIVE : INACTIVE}>
                  {t.label}
                </button>
              ))}
            </div>
          );
        })()}
      </div>
      )}

      {/* ── 谷底增筹：按日期视图 ── */}
      {mainTab === 'gujian' && feeFilter === 'byDate' && (
      <div className="px-3 pt-3 pb-10">
        {isLoading ? (
          <div className="text-center py-16 text-gray-400 text-sm">加载中…</div>
        ) : (() => {
          // 按天展开：每个订单在其持仓区间内的每天都产生日费
          // dateMap: 日期字符串 -> 当天活跃的订单列表
          const dateMap = new Map<string, typeof feeItems>();
          const todayBJ = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
          const todayKey = `${todayBJ.getFullYear()}-${String(todayBJ.getMonth()+1).padStart(2,'0')}-${String(todayBJ.getDate()).padStart(2,'0')}`;
          for (const item of feeItems) {
            // 普通订单为开仓日，高级委托为成交日（北京时间）。
            const feeStartAt = getAfManagementFeeStartAt(item);
            if (!feeStartAt) continue;
            const startBJ = new Date(new Date(feeStartAt).toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
            const startDay = new Date(startBJ.getFullYear(), startBJ.getMonth(), startBJ.getDate());
            // 结束日：已卖出用卖出日，否则用今天
            let endDay: Date;
            if (item.feeType === 'settled' && item.sellConfirmedAt) {
              const sellBJ = new Date(new Date(item.sellConfirmedAt).toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }));
              endDay = new Date(sellBJ.getFullYear(), sellBJ.getMonth(), sellBJ.getDate());
            } else {
              endDay = new Date(todayBJ.getFullYear(), todayBJ.getMonth(), todayBJ.getDate());
            }
            // 按天展开
            const cur = new Date(startDay);
            while (cur <= endDay) {
              const key = `${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}-${String(cur.getDate()).padStart(2,'0')}`;
              if (!dateMap.has(key)) dateMap.set(key, []);
              // 避免同一天同一订单重复添加
              const existing = dateMap.get(key)!;
              if (!existing.find((x: any) => x.id === item.id)) existing.push(item);
              cur.setDate(cur.getDate() + 1);
            }
          }
          const sortedDates = Array.from(dateMap.keys()).sort((a, b) => b.localeCompare(a));
          if (sortedDates.length === 0) return <div className="text-center py-16 text-gray-400 text-sm">暂无记录</div>;
          // 当前每日总费率 = 今天所有活跃订单的日费率之和
          const todayItems = dateMap.get(todayKey) || [];
          const currentDailyTotal = todayItems.reduce((s: number, i: any) => s + i.dailyFee, 0);
          const monthlyForecast = currentDailyTotal * 30;
          const yearlyForecast = currentDailyTotal * 365;
          return (
            <div className="space-y-2">
              {/* 预测卡片 */}
              <div className="rounded shadow-sm px-4 py-3 flex gap-3" style={{background:'linear-gradient(135deg,#eff6ff 0%,#e0f2fe 100%)',border:'1px solid #bfdbfe'}}>
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-gray-400 mb-1">每日（当前）</p>
                  <p className="text-sm font-bold text-gray-700">{formatFxEstimate(currentDailyTotal, 'toFixed', 2)} <span className="text-[10px] font-normal text-gray-400">U/天</span></p>
                </div>
                <div className="w-px bg-gray-100" />
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-gray-400 mb-1">月预测（×30）</p>
                  <p className="text-sm font-bold text-blue-600">{Math.round(monthlyForecast)} <span className="text-[10px] font-normal text-gray-400">U</span></p>
                </div>
                <div className="w-px bg-gray-100" />
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-gray-400 mb-1">年预测（×365）</p>
                  <p className="text-sm font-bold text-emerald-600">{Math.round(yearlyForecast)} <span className="text-[10px] font-normal text-gray-400">U</span></p>
                </div>
              </div>
              {sortedDates.map(dateKey => {
                const items = dateMap.get(dateKey)!;
                const totalFee = items.reduce((s, i) => s + i.dailyFee, 0);
                const totalOrders = items.length;
                const isOpen = expandedDates.has(dateKey);
                const _dsc = dateSortConfig[dateKey] || { key: 'dailyFee' as DateSortKey, asc: false };
                const _sortKey = _dsc.key;
                const _sortAsc = _dsc.asc;
                const sortedItems = [...items].sort((a, b) => {
                  let av: any, bv: any;
                  if (_sortKey === 'nickname') { av = (a.nickname || a.username || '').toLowerCase(); bv = (b.nickname || b.username || '').toLowerCase(); return _sortAsc ? av.localeCompare(bv) : bv.localeCompare(av); }
                  if (_sortKey === 'id') { av = String(a.id).padStart(4,'0').slice(-4); bv = String(b.id).padStart(4,'0').slice(-4); return _sortAsc ? av.localeCompare(bv) : bv.localeCompare(av); }
                  if (_sortKey === 'tier') { av = (a as any).tierMode === 'linear' ? 'L' : `D${a.equityTier}`; bv = (b as any).tierMode === 'linear' ? 'L' : `D${b.equityTier}`; return _sortAsc ? av.localeCompare(bv) : bv.localeCompare(av); }
                  if (_sortKey === 'coin') { av = (a.coin||'').toLowerCase(); bv = (b.coin||'').toLowerCase(); return _sortAsc ? av.localeCompare(bv) : bv.localeCompare(av); }
                  if (_sortKey === 'quantity') { av = parseFloat((a as any).quantity||'0'); bv = parseFloat((b as any).quantity||'0'); }
                  else if (_sortKey === 'amount') { av = parseFloat(a.amount||'0'); bv = parseFloat(b.amount||'0'); }
                  else { av = a.dailyFee; bv = b.dailyFee; }
                  return _sortAsc ? av - bv : bv - av;
                });
                const sortIcon = (key: DateSortKey) => _sortKey === key ? (_sortAsc ? ' ↑' : ' ↓') : '';
                const parts = dateKey.split('-');
                const shortDate = `${parseInt(parts[1])}月${parseInt(parts[2])}日`;
                return (
                  <div key={dateKey} className="bg-white rounded shadow-sm overflow-hidden">
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleDate(dateKey); }}
                      className="w-full flex items-center justify-between px-4 py-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-800">{shortDate}</span>
                        <span className="text-xs text-gray-400">{totalOrders}单</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-blue-600">{formatFxEstimate(totalFee, 'toFixed', 4)} U</span>
                        {isOpen ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                      </div>
                    </button>
                    {isOpen && (
                      <div className="border-t border-gray-100">
                        {/* 表格 */}
                        <table className="w-full" style={{ borderCollapse: 'collapse' }}>
                          <thead>
                            <tr className="bg-gray-50">
                              <th onClick={() => handleDateSort(dateKey, 'nickname')} className="text-[9px] font-normal text-gray-400 text-left px-3 py-1 border-r border-b border-gray-200 cursor-pointer select-none">用户{sortIcon('nickname')}</th>
                              <th onClick={() => handleDateSort(dateKey, 'id')} className="text-[9px] font-normal text-gray-400 text-center px-2 py-1 border-r border-b border-gray-200 w-10 cursor-pointer select-none">尾号{sortIcon('id')}</th>
                              <th onClick={() => handleDateSort(dateKey, 'tier')} className="text-[9px] font-normal text-gray-400 text-center px-2 py-1 border-r border-b border-gray-200 w-10 cursor-pointer select-none">档位{sortIcon('tier')}</th>
                              <th onClick={() => handleDateSort(dateKey, 'coin')} className="text-[9px] font-normal text-gray-400 text-center px-2 py-1 border-r border-b border-gray-200 w-12 cursor-pointer select-none">币种{sortIcon('coin')}</th>
                              <th onClick={() => handleDateSort(dateKey, 'quantity')} className="text-[9px] font-normal text-gray-400 text-right px-2 py-1 border-r border-b border-gray-200 w-14 cursor-pointer select-none">持币量{sortIcon('quantity')}</th>
                              <th onClick={() => handleDateSort(dateKey, 'amount')} className="text-[9px] font-normal text-gray-400 text-right px-2 py-1 border-r border-b border-gray-200 w-16 cursor-pointer select-none">持仓金额{sortIcon('amount')}</th>
                              <th onClick={() => handleDateSort(dateKey, 'dailyFee')} className="text-[9px] font-normal text-gray-400 text-right px-3 py-1 border-b border-gray-200 w-18 cursor-pointer select-none">当日费用{sortIcon('dailyFee')}</th>
                            </tr>
                          </thead>
                          <tbody>
                          {sortedItems.map((item, idx) => (
                            <tr key={item.id} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                              <td className="text-[11px] font-medium text-gray-700 truncate px-3 py-1.5 border-r border-gray-200 max-w-0" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.username && item.nickname && item.username !== item.nickname ? `${item.username}/${item.nickname}` : item.nickname || item.username}</td>
                              <td className="text-[10px] text-gray-400 text-center px-2 py-1.5 border-r border-gray-200 font-mono">{String(item.id).padStart(4, '0').slice(-4)}</td>
                              <td className="text-[10px] text-center px-2 py-1.5 border-r border-gray-200 font-semibold" style={{ color: (item as any).tierMode === 'linear' ? '#3B82F6' : '#0d9488' }}>{(item as any).tierMode === 'linear' ? 'L' : `D${item.equityTier}`}</td>
                              <td className="text-[10px] text-gray-400 text-center px-2 py-1.5 border-r border-gray-200">{item.coin}</td>
                              <td className="text-[10px] text-gray-400 text-right px-2 py-1.5 border-r border-gray-200">{formatQty((item as any).quantity||'0', item.coin)}</td>
                              <td className="text-[10px] text-gray-400 text-right px-2 py-1.5 border-r border-gray-200">{Math.round(parseFloat(item.amount||'0'))}u</td>
                              <td className="text-[11px] font-bold text-gray-800 text-right px-3 py-1.5">{formatFxEstimate(item.dailyFee, 'toFixed', 2)}</td>
                            </tr>
                          ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-gray-50">
                              <td className="text-[10px] text-gray-500 font-semibold px-3 py-1.5 border-t border-gray-200" colSpan={6}>当日合计</td>
                              <td className="text-xs font-bold text-blue-600 text-right px-3 py-1.5 border-t border-gray-200">{formatFxEstimate(totalFee, 'toFixed', 2)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
      )}

      {/* ── 谷底增筹：按人员视图 ── */}
      {mainTab === 'gujian' && feeFilter === 'byPerson' && (
      <div className="px-3 pt-3 pb-10">
        {isLoading ? (
          <div className="text-center py-16 text-gray-400 text-sm">加载中…</div>
        ) : (() => {
          const personMap = new Map<string, { nickname: string; username: string; userId: number; dailyTotal: number; orders: typeof feeItems }>();
          // 人员视图固定为 YJH 推荐体系中属于 52 号账本的成员，不再只显示有谷底增筹订单的成员。
          for (const member of gujianEligibleMembers) {
            const userId = Number(member.id);
            if (userId <= 0) continue;
            const nickname = member.name || member.username || `成员${userId}`;
            personMap.set(String(userId), { nickname, username: member.username || '', userId, dailyTotal: 0, orders: [] });
          }
          for (const item of feeItems) {
            if (item.feeType === 'settled') continue;
            const uid = String(item.userId || item.username || 'unknown');
            if (!personMap.has(uid)) continue;
            const p = personMap.get(uid)!;
            p.dailyTotal += item.dailyFee;
            p.orders.push(item);
          }
          const persons = Array.from(personMap.values()).sort((a, b) => b.dailyTotal - a.dailyTotal);
          if (persons.length === 0) return <div className="text-center py-16 text-gray-400 text-sm">暂无进行中订单</div>;
          return (
            <div className="space-y-2">
              {persons.map((person) => {
                const personKey = `gj_${person.userId}`;
                const isOpen = expandedPersons.has(personKey);
                // 应收待收之和：负数=还没收，正数=多收（与展开订单口径一致）
                const gjPendingFee = person.orders.reduce((s, o) => {
                  const prepaid = parseFloat((o as any).prepaidFee || '0');
                  // accInterestSigned = -totalFee， remainingFee = -totalFee + prepaid
                  return s + (-o.totalFee + prepaid);
                }, 0);
                const walletSummary = person.userId > 0 ? gujianMemberWallets?.[person.userId] : undefined;
                const walletTotal = Number(walletSummary?.total ?? 0);
                const walletAvailable = Math.max(0, Number(walletSummary?.available ?? 0));
                const walletKnown = Boolean(walletSummary);
                // 还没收时（负数），仅用未被冻结的可用余额比较缺口。
                const isShortfall = walletKnown && gjPendingFee < 0 && walletAvailable < Math.abs(gjPendingFee);
                const shortfall = isShortfall ? (Math.abs(gjPendingFee) - walletAvailable) : 0;
                return (
                  <div key={personKey} className="bg-white rounded shadow-sm overflow-hidden">
                    {/* 收缩行：两行4格表格 */}
                    {(() => {
                      const gjRow1 = [
                        { label: '姓名', value: <><span>{person.nickname}</span><span className="ml-0.5 text-[9px] font-normal text-gray-400">（{person.orders.length}单）</span></>, color: '#0f172a', bold: true, bg: undefined, action: 'orders' as const },
                        { label: '日费(U)', value: person.dailyTotal.toFixed(2), color: '#334155', bg: undefined, action: 'orders' as const },
                        { label: '月费(U)', value: Math.round(person.dailyTotal * 30).toString(), color: '#475569', bg: undefined, action: 'orders' as const },
                        { label: '年费(U)', value: Math.round(person.dailyTotal * 365).toString(), color: '#475569', bg: undefined, action: 'orders' as const },
                      ];
                      const gjRow2 = [
                        { label: '钱包(U)', value: walletKnown ? walletTotal.toFixed(2) : '--', color: walletTotal > 0 ? '#dc2626' : '#94a3b8', bg: '#f8fbff', action: 'wallet' as const },
                        { label: '可用(U)', value: walletKnown ? walletAvailable.toFixed(2) : '--', color: walletAvailable > 0 ? '#dc2626' : '#94a3b8', bg: '#f8fbff', action: 'available' as const },
                        { label: '应收(U)', value: (gjPendingFee === 0 ? '0.00' : (gjPendingFee > 0 ? '+' : '') + formatFxEstimate(gjPendingFee, 'toFixed', 2)), color: gjPendingFee > 0 ? '#dc2626' : gjPendingFee < 0 ? '#16a34a' : '#94a3b8', bg: undefined, action: 'orders' as const },
                        { label: '缺口(U)', value: walletKnown ? (isShortfall ? '-' + formatFxEstimate(shortfall, 'toFixed', 2) : '0.00') : '--', color: isShortfall ? '#16a34a' : '#94a3b8', bg: isShortfall ? '#fee2e2' : undefined, action: 'orders' as const },
                      ];
                      const handleCellClick = (action: 'orders' | 'wallet' | 'available') => {
                        if (action === 'wallet' || action === 'available') {
                          setWalletAssetDetail({ userId: person.userId, name: person.nickname, focus: action === 'available' ? 'available' : 'total' });
                          return;
                        }
                        togglePerson(personKey);
                      };
                      return (
                        <div>
                          <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: '1px solid #e2e8f0' }}>
                            {gjRow1.map((col, ci) => (
                              <button
                                type="button"
                                key={ci}
                                onClick={() => handleCellClick(col.action)}
                                aria-expanded={isOpen}
                                className="flex flex-col items-center px-1 py-1.5 active:opacity-70"
                                style={{ borderRight: ci < 3 ? '1px solid #e2e8f0' : 'none', background: (col as any).bg || '#fff' }}
                              >
                                <span className="text-[9px] leading-tight mb-0.5" style={{ color: '#94a3b8' }}>{col.label}</span>
                                <span className={`text-[11px] leading-tight w-full text-center truncate ${(col as any).bold ? 'font-bold' : 'font-semibold'} tabular-nums`} style={{ color: col.color }}>{col.value}</span>
                              </button>
                            ))}
                          </div>
                          <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                            {gjRow2.map((col, ci) => (
                              <button
                                type="button"
                                key={ci}
                                onClick={() => handleCellClick(col.action)}
                                aria-label={col.action === 'wallet' || col.action === 'available' ? `查看${person.nickname}的钱包资产明细` : undefined}
                                aria-expanded={col.action === 'orders' ? isOpen : undefined}
                                className="flex flex-col items-center px-1 py-1.5 active:opacity-70"
                                style={{ borderRight: ci < 3 ? '1px solid #e2e8f0' : 'none', background: (col as any).bg || '#fff' }}
                              >
                                <span className="text-[9px] leading-tight mb-0.5" style={{ color: '#94a3b8' }}>{col.label}</span>
                                <span className="text-[11px] font-semibold tabular-nums leading-tight w-full text-center" style={{ color: col.color }}>{col.value}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    {/* 展开：每条订单 8格网格布局 */}
                    {isOpen && (
                      <div className="border-t border-gray-100" style={{ background: '#dce6f0' }}>
                        {/* 排序按鈕栏 */}
                        <div className="flex items-center gap-1.5 px-4 py-2" style={{ borderBottom: '1px solid #c8d6e5', background: '#cfdcea' }}>
                          <span className="text-[11px]" style={{ color: '#94a3b8' }}>排序：</span>
                          {(['days', 'amount', 'acc', 'paid', 'pending', 'coin'] as const).map(k => {
                            const isKActive = gjPersonOrderSort === k;
                            const arrow = isKActive ? (gjPersonOrderSortAsc ? '↑' : '↓') : '';
                            const label = k === 'days' ? '持有' : k === 'amount' ? '本金' : k === 'acc' ? '应收' : k === 'paid' ? '已收' : k === 'pending' ? '待收' : '币种';
                            return (
                              <button key={k} onClick={() => {
                                if (gjPersonOrderSort === k) { setGjPersonOrderSortAsc(v => !v); }
                                else { setGjPersonOrderSort(k); setGjPersonOrderSortAsc(true); }
                              }}
                                className="text-[11px] px-2 py-0.5 rounded"
                                style={{ background: isKActive ? '#1e293b' : '#e2e8f0', color: isKActive ? '#fff' : '#475569', fontWeight: isKActive ? 600 : 400 }}>
                                {label + arrow}
                              </button>
                            );
                          })}
                        </div>
                        {[...person.orders].sort((a: any, b: any) => {
                          const dir = gjPersonOrderSortAsc ? 1 : -1;
                          if (gjPersonOrderSort === 'days') return ((a.holdDays || 0) - (b.holdDays || 0)) * dir;
                          if (gjPersonOrderSort === 'amount') return ((a.tradeValue || parseFloat(a.amount||'0')*orderMultiplier) - (b.tradeValue || parseFloat(b.amount||'0')*orderMultiplier)) * dir;
                          if (gjPersonOrderSort === 'acc') return (a.totalFee - b.totalFee) * dir;
                          if (gjPersonOrderSort === 'paid') return ((parseFloat(a.prepaidFee||'0')) - (parseFloat(b.prepaidFee||'0'))) * dir;
                          if (gjPersonOrderSort === 'pending') return ((-a.totalFee + parseFloat(a.prepaidFee||'0')) - (-b.totalFee + parseFloat(b.prepaidFee||'0'))) * dir;
                          return (a.coin || '').localeCompare(b.coin || '') * dir;
                        }).map((item, i) => {
                          const prepaidFee = parseFloat(item.prepaidFee || '0');
                          const accInterestSigned = -item.totalFee; // 负数：客户要付出去的（绿色）
                          const remainingFee = accInterestSigned + prepaidFee; // 待收：负数=还没收，正数=多收
                          const createdAtStr = item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }) : '';
                          const stShort = createdAtStr ? (() => { const p2 = createdAtStr.split('-'); return p2.length===3 ? `${parseInt(p2[1])}/${parseInt(p2[2])}` : createdAtStr.slice(5,10); })() : '-';
                          const coinColor = item.coin === 'BTC' ? '#d97706' : item.coin === 'ETH' ? '#2563eb' : item.coin === 'SOL' ? '#7c3aed' : '#334155';
                          const orderNo = String(item.id).padStart(4, '0');
                          const dailyDisplay = item.dailyFee > 0 ? '-' + formatFxEstimate(item.dailyFee, 'toFixed', 2) + '/天' : '-';
                          const startLabel = '开仓' + (stShort !== '-' ? ' ' + stShort : '');
                          const feeStartAt = getAfManagementFeeStartAt(item);
                          const numColor = (v: number) => v > 0 ? '#dc2626' : v < 0 ? '#16a34a' : '#94a3b8';
                          const numDisplay = (v: number) => v === 0 ? '0.00' : (v > 0 ? '+' : '') + v.toFixed(2);
                          const qty = parseFloat((item as any).quantity || '0');
                          const discountRate = (item as any).discountRate ?? 1.0;
                          const qtyDiscounted = qty * discountRate;
                          const fmtQty = (v: number) => item.coin === 'ETH' ? v.toFixed(2) : v.toFixed(2);
                          const qtyDisplay = qty > 0 ? (fmtQty(qty) + '→' + fmtQty(qtyDiscounted)) : '-';
                          const gjOrdRow1 = [
                            { label: '币种 ' + (item.coin || '-'), value: qtyDisplay, color: coinColor, bold: false },
                            { label: '订单号', value: orderNo, color: '#2563eb', isDetail: true, isGift: !!(item as any).isGift },
                            { label: startLabel, value: dailyDisplay, color: '#16a34a' },
                            { label: '持有', value: (item.holdDays || 0) + '天', color: '#475569' },
                          ];
                          const gjOrdRow2 = [
                            { label: '本金(U)', value: Math.round((item as any).isGift || (item as any).is5X ? parseFloat(item.amount||'0') : (item as any).tradeValue || parseFloat(item.amount||'0') * orderMultiplier).toString(), color: '#334155' },
                            { label: '累计应收', value: numDisplay(accInterestSigned), color: numColor(accInterestSigned) },
                            { label: '已收(U)', value: prepaidFee > 0 ? prepaidFee.toFixed(2) : '0.00', color: prepaidFee > 0 ? '#dc2626' : '#94a3b8' }, // 已收是正数红色（收进来的）
                            { label: '待收(U)', value: numDisplay(remainingFee), color: numColor(remainingFee), isCharge: true },
                          ];
                          return (
                            <div key={item.id ?? i} className="px-2 py-2" style={{ borderBottom: '1px solid #b8cfe8' }}>
                              {(item.isAdvanced || item.advancedOrderId || !feeStartAt) && <div className="flex justify-between pb-1 text-[10px] text-gray-500"><span>成交日起计费</span><span>{feeStartAt ? new Date(feeStartAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '成交时间待核对 · 0天 / 0管理费'}</span></div>}
                              <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', borderLeft: '1px solid #b8cfe8', borderRight: '1px solid #b8cfe8', borderTop: '1px solid #b8cfe8', borderBottom: 'none', borderRadius: '3px 3px 0 0', overflow: 'hidden' }}>
                                {gjOrdRow1.map((col, ci) => (
                                  <div key={ci}
                                    className={`flex flex-col items-center px-1 py-1${ci === 1 ? ' cursor-pointer active:opacity-70' : ''}`}
                                    style={{ borderRight: ci < 3 ? '1px solid #b8cfe8' : 'none', background: '#eaf1f8' }}
                                    onClick={ci === 1 ? (e) => { e.stopPropagation(); setGjDetailOrder(item); } : undefined}
                                  >
                                    <span className="text-[9px] leading-tight mb-0.5 flex items-center gap-0.5" style={{ color: ci === 1 ? '#2563eb' : '#7a9ab8' }}>
                                      {col.label}{ci === 1 && (col as any).isGift && <span style={{ color: '#dc2626' }}>赠</span>}
                                    </span>
                                    <span className={`text-[11px] leading-tight w-full text-center truncate ${col.bold ? 'font-bold' : 'font-medium'}${ci === 1 ? ' underline decoration-dotted underline-offset-1' : ''}`} style={{ color: col.color }}>{col.value}</span>
                                  </div>
                                ))}
                              </div>
                              <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', border: '1px solid #b8cfe8', borderRadius: '0 0 3px 3px', overflow: 'hidden' }}>
                                {gjOrdRow2.map((col, ci) => (
                                  <div key={ci} className="flex flex-col items-center px-1 py-1" style={{ borderRight: ci < 3 ? '1px solid #b8cfe8' : 'none', background: '#eaf1f8' }}>
                                    {ci === 3 ? (
                                      <div className="flex items-center gap-0.5 mb-0.5">
                                        <span className="text-[9px] leading-tight" style={{ color: '#7a9ab8' }}>{col.label}</span>
                                        <button
                                          onClick={e => { e.stopPropagation(); setCollectModal({ order: item, totalFee: item.totalFee, prepaidFee }); setCollectAmount(Math.max(0, remainingFee).toFixed(4)); setCollectNote(''); }}
                                          className="text-[8px] font-semibold px-0.5 rounded leading-tight"
                                          style={{ background: '#1e3a8a', color: '#fff' }}
                                        >收</button>
                                      </div>
                                    ) : (
                                      <span className="text-[9px] leading-tight mb-0.5" style={{ color: '#7a9ab8' }}>{col.label}</span>
                                    )}
                                    <span className="text-[11px] font-semibold tabular-nums leading-tight w-full text-center" style={{ color: col.color }}>{col.value}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
      )}

      {/* ── 谷底增筹：按币种视图 ── */}
      {mainTab === 'gujian' && feeFilter === 'byCoin' && (
      <div className="px-3 pt-3 pb-10">
        {isLoading ? (
          <div className="text-center py-16 text-gray-400 text-sm">加载中…</div>
        ) : (() => {
          // 按币种聚合（只统计进行中订单）
          type CoinGroup = { coin: string; dailyTotal: number; totalHolding: number; totalQty: number; orderCount: number; userCount: number; orders: ReturnType<typeof calcFeeItem>[] };
          const coinMap = new Map<string, CoinGroup>();
          for (const item of feeItems) {
            if (item.feeType === 'settled') continue;
            const coin = item.coin || 'OTHER';
            if (!coinMap.has(coin)) coinMap.set(coin, { coin, dailyTotal: 0, totalHolding: 0, totalQty: 0, orderCount: 0, userCount: 0, orders: [] });
            const g = coinMap.get(coin)!;
            g.dailyTotal += item.dailyFee;
            g.totalHolding += parseFloat(item.amount || '0');
            g.totalQty += parseFloat((item as any).quantity || '0');
            g.orderCount += 1;
            g.orders.push(item);
          }
          // 每个币种的独立用户数
          Array.from(coinMap.values()).forEach(g => {
            g.userCount = new Set(g.orders.map((o: any) => String(o.userId || o.username))).size;
          });
          const coins = Array.from(coinMap.values()).sort((a, b) => b.dailyTotal - a.dailyTotal);
          if (coins.length === 0) return <div className="text-center py-16 text-gray-400 text-sm">暂无进行中订单</div>;
          // 全局汇总
          const grandDaily = coins.reduce((s, c) => s + c.dailyTotal, 0);
          const grandHolding = coins.reduce((s, c) => s + c.totalHolding, 0);
          return (
            <div className="space-y-2">
              {/* 汇总卡片 */}
              <div className="rounded shadow-sm px-4 py-3 flex gap-3" style={{background:'linear-gradient(135deg,#f0fdf4 0%,#dcfce7 100%)',border:'1px solid #bbf7d0'}}>
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-gray-400 mb-1">共{coins.length}种币</p>
                  <p className="text-[11px] font-bold text-gray-700 leading-snug">{coins.map(c=>c.coin).join('  ')}</p>
                </div>
                <div className="w-px bg-gray-100" />
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-gray-400 mb-1">每日合计</p>
                  <p className="text-sm font-bold text-blue-600">{formatFxEstimate(grandDaily, 'toFixed', 2)} <span className="text-[10px] font-normal text-gray-400">U/天</span></p>
                </div>
                <div className="w-px bg-gray-100" />
                <div className="flex-1 text-center">
                  <p className="text-[10px] text-gray-400 mb-1">持仓总金额</p>
                  <p className="text-sm font-bold text-emerald-600">{Math.round(grandHolding)} <span className="text-[10px] font-normal text-gray-400">U</span></p>
                </div>
              </div>
              {coins.map(cg => {
                const isOpen = expandedCoins.has(cg.coin);
                return (
                  <div key={cg.coin} className="bg-white rounded shadow-sm overflow-hidden">
                    <button
                      onClick={() => toggleCoin(cg.coin)}
                      className="w-full px-4 py-3 text-left"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-800">{cg.coin}</span>
                          <span className="text-xs text-gray-400">{cg.orderCount}单 / {cg.userCount}人</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-blue-600">{cg.dailyTotal.toFixed(2)}</span>
                          <span className="text-[10px] text-gray-400">U/天</span>
                          {isOpen ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                        </div>
                      </div>
                      <div className="flex gap-4 mt-1">
                        <span className="text-[10px] text-gray-400 whitespace-nowrap">持仓金额 <span className="text-orange-500 font-semibold">{Math.round(cg.totalHolding)}</span> u</span>
                        <span className="text-[10px] text-gray-400 whitespace-nowrap">持币量 <span className="text-purple-500 font-semibold">{formatQty(cg.totalQty, cg.coin)}</span></span>
                      </div>
                      <div className="flex gap-4 mt-1">
                        <span className="text-[10px] text-gray-400 whitespace-nowrap">月化 <span className="text-blue-500 font-semibold">{Math.round(cg.dailyTotal*30)}</span> u</span>
                        <span className="text-[10px] text-gray-400 whitespace-nowrap">季化 <span className="text-purple-500 font-semibold">{Math.round(cg.dailyTotal*90)}</span> u</span>
                        <span className="text-[10px] text-gray-400 whitespace-nowrap">年化 <span className="text-emerald-500 font-semibold">{Math.round(cg.dailyTotal*365)}</span> u</span>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="border-t border-gray-100">
                        <table className="w-full" style={{ borderCollapse: 'collapse' }}>
                          <thead>
                            <tr className="bg-gray-50">
                              <th className="text-[9px] font-normal text-gray-400 text-left px-3 py-1 border-r border-b border-gray-200">用户</th>
                              <th className="text-[9px] font-normal text-gray-400 text-center px-2 py-1 border-r border-b border-gray-200 w-10">尾号</th>
                              <th className="text-[9px] font-normal text-gray-400 text-center px-2 py-1 border-r border-b border-gray-200 w-10">档位</th>
                              <th className="text-[9px] font-normal text-gray-400 text-right px-2 py-1 border-r border-b border-gray-200 w-14">持币量</th>
                              <th className="text-[9px] font-normal text-gray-400 text-right px-2 py-1 border-r border-b border-gray-200 w-16">持仓金额</th>
                              <th className="text-[9px] font-normal text-gray-400 text-right px-2 py-1 border-r border-b border-gray-200 w-14">持仓天</th>
                              <th className="text-[9px] font-normal text-gray-400 text-right px-3 py-1 border-b border-gray-200 w-18">日费用</th>
                            </tr>
                          </thead>
                          <tbody>
                          {cg.orders.sort((a,b) => b.dailyFee - a.dailyFee).map((item, idx) => (
                            <tr key={item.id} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                              <td className="text-[11px] font-medium text-gray-700 truncate px-3 py-1.5 border-r border-gray-200 max-w-0" style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                {item.username && item.nickname && item.username !== item.nickname ? `${item.username}/${item.nickname}` : item.nickname || item.username}
                              </td>
                              <td className="text-[10px] text-gray-400 text-center px-2 py-1.5 border-r border-gray-200 font-mono">{String(item.id).padStart(4,'0').slice(-4)}</td>
                              <td className="text-[10px] text-center px-2 py-1.5 border-r border-gray-200 font-semibold" style={{ color: (item as any).is5X ? '#B45309' : (item as any).tierMode === 'linear' ? '#3B82F6' : '#0d9488' }}>{(item as any).is5X ? '5X' : (item as any).tierMode === 'linear' ? 'L' : `D${item.equityTier}`}</td>
                              <td className="text-[10px] text-gray-400 text-right px-2 py-1.5 border-r border-gray-200">{formatQty((item as any).quantity||'0', item.coin)}</td>
                              <td className="text-[10px] text-gray-400 text-right px-2 py-1.5 border-r border-gray-200">{Math.round((item as any).is5X ? ((item as any).tradeValue || 0) : parseFloat(item.amount||'0'))}u</td>
                              <td className="text-[10px] text-gray-400 text-right px-2 py-1.5 border-r border-gray-200">{item.holdDays}天</td>
                              <td className="text-[11px] font-bold text-gray-800 text-right px-3 py-1.5">{formatFxEstimate(item.dailyFee, 'toFixed', 2)}</td>
                            </tr>
                          ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-gray-50">
                              <td className="text-[10px] text-gray-500 font-semibold px-3 py-1.5 border-t border-gray-200" colSpan={2}>合计</td>
                              <td className="text-[10px] text-gray-500 px-2 py-1.5 border-t border-gray-200"></td>
                              <td className="text-[10px] font-bold text-purple-600 text-right px-2 py-1.5 border-t border-gray-200">{formatQty(cg.totalQty, cg.coin)}</td>
                              <td className="text-[10px] font-bold text-orange-500 text-right px-2 py-1.5 border-t border-gray-200">{Math.round(cg.totalHolding)}u</td>
                              <td className="text-[10px] text-gray-500 px-2 py-1.5 border-t border-gray-200"></td>
                              <td className="text-xs font-bold text-blue-600 text-right px-3 py-1.5 border-t border-gray-200">{cg.dailyTotal.toFixed(2)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
      )}

      {/* ── 谷底增筹：用户列表（表格） ── */}
      {mainTab === 'gujian' && feeFilter !== 'byDate' && feeFilter !== 'byPerson' && feeFilter !== 'byCoin' && (
      <div className="px-3 pt-3">
        {isLoading ? (
          <div className="text-center py-16 text-gray-400 text-sm">加载中…</div>
        ) : filteredGroups.length === 0 ? (
          <div className="text-center py-16 text-gray-400 text-sm">暂无记录</div>
        ) : (() => {
          // 平铺所有订单（保留用户分组排序：按用户总费高→低，组内按单笔费用高→低）
          let allRows: any[] = [];
          filteredGroups.forEach(group => {
            const sorted = [...group.orders].sort((a, b) => b.totalFee - a.totalFee);
            sorted.forEach((o, i) => allRows.push({ ...o, _nickname: group.nickname, _username: group.username, _isFirstOfUser: i === 0, _userOrderCount: sorted.length }));
          });
          // 点表头后：按选中字段对全部订单排序（打破用户分组）
          if (sortKey) {
            allRows = [...allRows].sort((a, b) => {
              const av = a[sortKey] || 0;
              const bv = b[sortKey] || 0;
              return sortAsc ? av - bv : bv - av;
            });
          }
          const ongoingRows = allRows.filter(r => r.feeType !== 'settled');
          const settledRows = allRows.filter(r => r.feeType === 'settled');
          const renderTable = (rows: any[], title: string) => {
            if (rows.length === 0) return null;
            return (
            <div className="bg-white rounded shadow-sm overflow-hidden">
              <div className="px-3 py-2 text-xs font-semibold text-gray-600 border-b border-gray-100">{title}（{rows.length}）</div>
              <div className="overflow-x-auto">
                <table className="border-collapse text-xs" style={{ width: 'auto', tableLayout: 'auto' }}>
                  <thead>
                    <tr style={{ background: '#f8faff' }} className="text-gray-500">
                      <th className="sticky left-0 z-10 px-1.5 py-2 text-left font-semibold border border-gray-200 whitespace-nowrap" style={{ background: '#f8faff', width: 32, minWidth: 32, maxWidth: 32 }}>用户</th>
                      <th className="px-2 py-2 text-left font-semibold border border-gray-200 whitespace-nowrap" style={{ minWidth: 110 }}>订单</th>
                      <th className="px-1 py-2 text-center font-semibold border border-gray-200 whitespace-nowrap" style={{ width: 28, minWidth: 28, maxWidth: 28 }}>币</th>
                      <th onClick={() => toggleSort('holdDays')} className="px-1.5 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none">天数</th>
                      <th onClick={() => toggleSort('totalFee')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none">费用(U)</th>
                      <th className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap">12%</th>
                      <th onClick={() => toggleSort('nominalApr')} className="px-1.5 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none">名义</th>
                      <th onClick={() => toggleSort('actualApr')} className="px-1.5 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none">实际</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item: any) => (
                      <tr key={item.id} className={item.feeType === 'settled' ? 'bg-gray-100' : 'bg-white'}>
                        <td className="sticky left-0 z-10 px-1 py-2 border border-gray-200" style={{ width: 32, minWidth: 32, maxWidth: 32, background: item.feeType === 'settled' ? '#f3f4f6' : '#fff' }}>
                          <span className="text-gray-800 font-medium text-[11px] leading-tight block break-all" title={item._nickname}>{item._nickname}</span>
                        </td>
                        <td className="px-2 py-2 border border-gray-200">
                          <button type="button" onClick={() => setDetailOrder(item)} className="font-mono text-blue-600 underline decoration-dotted underline-offset-2">AF…{item.orderNo.slice(-4)}</button>
                          {item.isGift && <span className="ml-1 text-[10px]" style={{ color: '#f59e0b' }}>赠</span>}
                          {item.is5X && <span className="ml-1 text-[10px] font-semibold" style={{ color: '#B45309' }}>5X</span>}
                          {item.feeType === 'settled' ? (
                            <span title="已结清" className="ml-1.5 inline-block w-2 h-2 rounded-full align-middle" style={{ background: '#ef4444' }} />
                          ) : item.sellStatus === 'selling' ? (
                            <span title="委卖中" className="ml-1.5 inline-block w-2 h-2 rounded-full align-middle" style={{ background: '#f59e0b' }} />
                          ) : (
                            <span title="进行中" className="ml-1.5 inline-block w-2 h-2 rounded-full align-middle" style={{ background: '#22c55e' }} />
                          )}
                          <span className="block text-[10px] text-gray-400 mt-0.5">{Math.round(parseFloat(item.amount || '0'))} U · <span className="font-semibold" style={{ color: (item as any).is5X ? '#B45309' : (item as any).tierMode === 'linear' ? '#3B82F6' : '#0d9488' }}>{(item as any).is5X ? '5X' : (item as any).tierMode === 'linear' ? 'L' : `D${item.equityTier}`}</span></span>
                        </td>
                        <td className="px-1 py-2 text-center border border-gray-200 whitespace-nowrap" style={{ width: 28, minWidth: 28, maxWidth: 28 }}>
                          {(() => {
                            const C: Record<string, { s: string; c: string }> = {
                              BTC: { s: 'B', c: '#f59e0b' },
                              ETH: { s: 'E', c: '#3b82f6' },
                              SOL: { s: 'S', c: '#a855f7' },
                            };
                            const cfg = C[item.coin];
                            return cfg
                              ? <span className="font-bold" style={{ color: cfg.c }}>{cfg.s}</span>
                              : <span className="text-gray-700">{item.coin || '-'}</span>;
                          })()}
                        </td>
                        <td className="px-1.5 py-2 text-right border border-gray-200 whitespace-nowrap text-gray-600">{item.holdDays}</td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap">
                          <span className="block font-bold text-gray-900">{formatFxEstimate(item.totalFee, 'toFixed', 2)}</span>
                          <span className="block text-[10px] text-gray-400">{formatFxEstimate(item.dailyFee, 'toFixed', 2)}/天</span>
                        </td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap">
                          {item.holdDays > 30 ? (
                            <span className="text-gray-300">—</span>
                          ) : (
                            <>
                              <span className="block font-bold text-gray-900">{formatFxEstimate(item.totalFee12, 'toFixed', 2)}</span>
                              <span className="block text-[10px] text-gray-400">{formatFxEstimate(item.dailyFee12, 'toFixed', 2)}/天</span>
                            </>
                          )}
                        </td>
                        <td className="px-1.5 py-2 text-right border border-gray-200 whitespace-nowrap">
                          {item.feeType === 'settled' ? (
                            <span className="text-gray-300">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setAprInfo(item)}
                              className="font-bold underline decoration-dotted underline-offset-2"
                              style={{ color: '#2563eb' }}
                            >
                              {Math.round(item.nominalApr * 100)}%
                            </button>
                          )}
                        </td>
                        <td className="px-1.5 py-2 text-right border border-gray-200 whitespace-nowrap">
                          {item.feeType === 'settled' ? (
                            <span className="text-gray-300">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setAprInfo(item)}
                              className="font-bold underline decoration-dotted underline-offset-2"
                              style={{ color: (() => {
                                // 实际=名义 同色；实际越高于名义颜色越深（按倍率分档）
                                const ratio = item.nominalApr > 0 ? item.actualApr / item.nominalApr : 1;
                                if (ratio <= 1.05) return '#2563eb';      // 与名义相同
                                if (ratio <= 1.5) return '#1e40af';       // 稍深
                                if (ratio <= 2.2) return '#1e3a8a';       // 更深
                                if (ratio <= 3.5) return '#172554';       // 很深
                                return '#0f172a';                          // 最深
                              })() }}
                            >
                              {Math.round(item.actualApr * 100)}%
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {/* 汇总行 */}
                    {(() => {
                      const sumAmount = rows.reduce((s, r) => s + parseFloat(r.amount || '0'), 0);
                      const sumDaily = rows.reduce((s, r) => s + (r.dailyFee || 0), 0);
                      const sumFee = rows.reduce((s, r) => s + (r.totalFee || 0), 0);
                      const sumDaily12 = rows.reduce((s, r) => s + (r.holdDays > 30 ? 0 : (r.dailyFee12 || 0)), 0);
                      const sumFee12 = rows.reduce((s, r) => s + (r.holdDays > 30 ? 0 : (r.totalFee12 || 0)), 0);
                      return (
                        <tr style={{ background: '#f8faff' }} className="font-semibold text-gray-700">
                          <td className="sticky left-0 z-10 px-1 py-2 border border-gray-200 text-[11px]" style={{ background: '#f8faff', width: 32, minWidth: 32, maxWidth: 32 }}>合计</td>
                          <td className="px-2 py-2 border border-gray-200">
                            <span className="block text-[10px] text-gray-600">{Math.round(sumAmount)} U</span>
                          </td>
                          <td className="px-1 py-2 border border-gray-200" />
                          <td className="px-1.5 py-2 border border-gray-200" />
                          <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap">
                            <span className="block font-bold text-gray-900">{formatFxEstimate(sumFee, 'toFixed', 2)}</span>
                            <span className="block text-[10px] text-gray-600">{formatFxEstimate(sumDaily, 'toFixed', 2)}/天</span>
                          </td>
                          <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap">
                            <span className="block font-bold text-gray-900">{formatFxEstimate(sumFee12, 'toFixed', 2)}</span>
                            <span className="block text-[10px] text-gray-600">{formatFxEstimate(sumDaily12, 'toFixed', 2)}/天</span>
                          </td>
                          <td className="px-1.5 py-2 border border-gray-200" />
                          <td className="px-1.5 py-2 border border-gray-200" />
                        </tr>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
            );
          };
          return (
            <div className="space-y-4">
              {renderTable(ongoingRows, '进行中 / 委卖中')}
              {renderTable(settledRows, '已结清')}
            </div>
          );
        })()}
      </div>
      )}

      {/* ── 融资付息：临时基础表格 ── */}
      {mainTab === 'finance' && (
      <div className="px-3 pt-3">
        {financeLoading ? (
          <div className="text-center py-16 text-gray-400 text-sm">加载中…</div>
        ) : financeOrders.length === 0 ? (
          <div className="text-center py-16 text-gray-400 text-sm">暂无融资付息订单</div>
        ) : (() => {
          const statusMap: Record<string, string> = { active: '进行中', settled: '已结清', completed: '已结清', cancelled: '已取消' };
          const isFinSettled = (o: any) => o.status === 'settled' || o.status === 'completed';
          // 只显示进行中的订单，已结清完全排除
          const onlyOngoing = financeOrders.filter((o: any) => !isFinSettled(o));
          const dirFiltered = onlyOngoing.filter((o: any) => {
            if (finDirectionFilter === 'collect') return isCollect(o);
            if (finDirectionFilter === 'pay') return !isCollect(o);
            return true;
          });
          // 搜索过滤
          const kw = finSearch.trim().toLowerCase();
          const finFiltered = kw ? dirFiltered.filter((o: any) => {
            const user = (o.username || o.userName || '').toLowerCase();
            const orderNo = (o.order_no || '').toLowerCase();
            const start = (o.interest_start_date || o.buy_date || '').toLowerCase();
            const coin = (o.coin || '').toLowerCase();
            return user.includes(kw) || orderNo.includes(kw) || start.includes(kw) || coin.includes(kw);
          }) : dirFiltered;
          const filteredFxPending = finFiltered.some((o: any) => { const display = getFinanceFeeDisplay(o, cnyRate); return display.baseU === null || display.daily === null || display.dailyU === null || (finPaidSummary !== undefined && getFinancePaidDisplay(finPaidSummary, Number(o.id), 'USDT') === null); });
          const finOngoing = finFiltered.filter((o: any) => !isFinSettled(o));
          const finSettled = finFiltered.filter((o: any) => isFinSettled(o));
          // 收息汇总（我方出借）
          const collectTotal = finFiltered.filter((o: any) => o.principal_lent_out == 1).reduce((s: number, o: any) => {
            const b = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
            const r = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
            const st = o.interest_start_date || o.buy_date || '';
            if (!b || r == null || !st) return s;
            const sd = new Date(st); if (isNaN(sd.getTime())) return s;
            const startDay = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
            const todayDay = new Date(); todayDay.setHours(0,0,0,0);
            const d = Math.max(1, Math.floor((todayDay.getTime() - startDay.getTime()) / 86400000) + 1);
            return s + b * (r / 100) / 365 * d;
          }, 0);
          // 付息汇总（我方借入）
          const payTotal = finFiltered.filter((o: any) => o.principal_lent_out != 1).reduce((s: number, o: any) => {
            const b = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
            const r = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
            const st = o.interest_start_date || o.buy_date || '';
            if (!b || r == null || !st) return s;
            const sd = new Date(st); if (isNaN(sd.getTime())) return s;
            const startDay = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
            const todayDay = new Date(); todayDay.setHours(0,0,0,0);
            const d = Math.max(1, Math.floor((todayDay.getTime() - startDay.getTime()) / 86400000) + 1);
            return s + b * (r / 100) / 365 * d;
          }, 0);
          // 日息计算（只统计进行中订单）
          const collectOngoing = finOngoing.filter((o: any) => isCollect(o));
          const payOngoing = finOngoing.filter((o: any) => !isCollect(o));
          const getBase2 = (o: any) => {
            const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
            return getFinanceFeeDisplay(o, cnyRate).baseU ?? Number.NaN;
          };
          const collectDailySum = collectOngoing.reduce((s: number, o: any) => {
            const b = getBase2(o);
            const r = o.interest_rate_annual != null ? Math.abs(Number(o.interest_rate_annual)) : 0;
            return s + b * (r / 100) / 365;
          }, 0);
          const payDailySum = payOngoing.reduce((s: number, o: any) => {
            const b = getBase2(o);
            const r = o.interest_rate_annual != null ? Math.abs(Number(o.interest_rate_annual)) : 0;
            return s + b * (r / 100) / 365;
          }, 0);
          const renderFinTable = (rows: any[], title: string) => {
            if (rows.length === 0) return null;
            // 排序处理
            const sortedRows = [...rows].sort((a, b) => {
              if (!finSortKey) return 0;
              let av: any, bv: any;
              const getBase = (o: any) => o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
              const getStart = (o: any) => o.interest_start_date || o.buy_date || '';
              const getDays = (o: any) => {
                const st = getStart(o);
                if (!st) return 0;
                const sd = new Date(st);
                if (isNaN(sd.getTime())) return 0;
                const startDay = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
                const now = new Date();
                const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                return Math.max(1, Math.floor((todayDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24)) + 1);
              };
              const getAccrued = (o: any) => {
                const b = getBase(o);
            if (!Number.isFinite(b)) return Number.NaN; const r = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
                const d = getDays(o);
                return (b && r != null && d) ? b * (r / 100) / 365 * d : 0;
              };
              if (finSortKey === 'username') { av = (a.username || a.userName || '').toLowerCase(); bv = (b.username || b.userName || '').toLowerCase(); }
              else if (finSortKey === 'start') { av = getStart(a); bv = getStart(b); }
              else if (finSortKey === 'coin') { av = (a.coin || '').toUpperCase(); bv = (b.coin || '').toUpperCase(); }
              else if (finSortKey === 'days') { av = getDays(a); bv = getDays(b); }
              else if (finSortKey === 'base') { av = getBase(a); bv = getBase(b); }
              else if (finSortKey === 'rate') { av = a.interest_rate_annual != null ? Number(a.interest_rate_annual) : 0; bv = b.interest_rate_annual != null ? Number(b.interest_rate_annual) : 0; }
              else if (finSortKey === 'accrued') { av = getAccrued(a); bv = getAccrued(b); }
              else if (finSortKey === 'paid') { av = finPaidMap[Number(a.id)] != null ? Number(finPaidMap[Number(a.id)]) : 0; bv = finPaidMap[Number(b.id)] != null ? Number(finPaidMap[Number(b.id)]) : 0; }
              else if (finSortKey === 'order_no') { av = (a.order_no || '').toLowerCase(); bv = (b.order_no || '').toLowerCase(); }
              else if (finSortKey === 'daily' || finSortKey === 'monthly') {
                const getDaily = (o: any) => { const b2 = getBase(o); const r2 = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null; return (b2 && r2 != null) ? Math.abs(b2 * (r2 / 100) / 365) : 0; };
                av = getDaily(a) * (finSortKey === 'monthly' ? 30 : 1);
                bv = getDaily(b) * (finSortKey === 'monthly' ? 30 : 1);
              }
              else if (finSortKey === 'status') { av = (a.status || ''); bv = (b.status || ''); }
              else return 0;
              if (av < bv) return finSortAsc ? -1 : 1;
              if (av > bv) return finSortAsc ? 1 : -1;
              return 0;
            });
            const baseSum = rows.reduce((s, o) => {
              const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
              const b = getFinanceFeeDisplay(o, cnyRate).baseU ?? Number.NaN;
              return s + b;
            }, 0);
            const dailySum = rows.reduce((s, o) => {
              const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
              const b = getFinanceFeeDisplay(o, cnyRate).baseU ?? Number.NaN;
              const r = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
              return !Number.isFinite(b) ? Number.NaN : (b && r != null) ? s + Math.abs(b * (r / 100) / 365) : s;
            }, 0);
            const monthlySum = dailySum * 30;
            const accruedSum = rows.reduce((s, o) => {
              const b = getFinanceFeeDisplay(o, cnyRate).baseU ?? Number.NaN;
              if (!Number.isFinite(b)) return Number.NaN;
              const r = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
              const st = o.interest_start_date || o.buy_date || '';
              if (!b || r == null || !st) return s;
              const sd = new Date(st);
              if (isNaN(sd.getTime())) return s;
              const startDay = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
              const now = new Date();
              const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
              const d = Math.max(1, Math.floor((todayDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24)) + 1);
              return s + b * (r / 100) / 365 * d;
            }, 0);
            const paidSum = rows.reduce((s, o) => s + (finPaidMap[Number(o.id)] != null ? Number(finPaidMap[Number(o.id)]) : 0), 0);
            return (
              <div className="bg-white rounded shadow-sm overflow-hidden">
                <div className="px-3 py-2 text-xs font-semibold text-gray-600 border-b border-gray-100">{title}（{rows.length}）</div>
                <div className="overflow-x-auto">
                  <table className="border-collapse text-xs" style={{ width: 'auto', tableLayout: 'auto' }}>
                    <thead>
                      <tr style={{ background: '#f8faff' }} className="text-gray-500">
                        <th onClick={() => toggleFinSort('username')} className="px-2 py-2 text-left font-semibold border border-gray-200 cursor-pointer select-none" style={{ width: '4em', minWidth: '4em', maxWidth: '4em', color: finSortKey === 'username' ? '#2563eb' : undefined }}>用户</th>
                        <th onClick={() => toggleFinSort('coin')} className="px-2 py-2 text-center font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'coin' ? '#2563eb' : undefined }}>币</th>
                        <th onClick={() => toggleFinSort('days')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'days' ? '#2563eb' : undefined }}>天数</th>
                        <th onClick={() => toggleFinSort('order_no')} className="px-2 py-2 text-left font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'order_no' ? '#2563eb' : undefined }}>订单</th>
                        <th onClick={() => toggleFinSort('base')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'base' ? '#2563eb' : undefined }}>计息本金</th>
                        <th onClick={() => toggleFinSort('rate')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'rate' ? '#2563eb' : undefined }}>年利率</th>
                        <th onClick={() => toggleFinSort('daily')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'daily' ? '#2563eb' : undefined }}>日息</th>
                        <th onClick={() => toggleFinSort('monthly')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'monthly' ? '#2563eb' : undefined }}>月息</th>
                        <th onClick={() => toggleFinSort('accrued')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'accrued' ? '#2563eb' : undefined }}>待付利息</th>
                        <th onClick={() => toggleFinSort('paid')} className="px-2 py-2 text-right font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'paid' ? '#2563eb' : undefined }}>已付利息</th>
                        <th onClick={() => toggleFinSort('status')} className="px-2 py-2 text-center font-semibold border border-gray-200 whitespace-nowrap cursor-pointer select-none" style={{ color: finSortKey === 'status' ? '#2563eb' : undefined }}>状态</th>
                        <th className="px-2 py-2 text-center font-semibold border border-gray-200 whitespace-nowrap"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRows.map((o: any, i: number) => {
                        const baseRaw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
                        // 本金保持原币；日息仅在合同币种不同的字段上换汇
                        const isCNY = (o.interest_base_currency || 'USDT').toUpperCase() === 'CNY';
                        const base = baseRaw;
                        const rate = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
                        const start = o.interest_start_date || o.buy_date || '';
                        // 距今天数：起息日当天算第1天
                        let elapsedDays: number | null = null;
                        if (start) {
                          const sd = new Date(start);
                          if (!isNaN(sd.getTime())) {
                            const startDay = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
                            const now = new Date();
                            const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                            elapsedDays = Math.max(1, Math.floor((todayDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24)) + 1);
                          }
                        }
                        const orderNoRaw = String(o.order_no || '');
                        const orderNoShort = orderNoRaw ? 'AF…' + orderNoRaw.slice(-4) : '-';
                        // 待付利息：计息本金 × 年利率% ÷ 365 × 天数（与订单详情口径一致，按累计定格显示）
                        const daily = getFinanceFeeDisplay(o, cnyRate).daily;
                        const accrued = daily !== null && rate != null && elapsedDays != null ? daily * (rate < 0 ? -1 : 1) * elapsedDays : null;
                        const paid = getFinancePaidDisplay(finPaidSummary, Number(o.id), financeDisplayCurrency(o.interest_rate_currency || o.interest_base_currency)) ?? Number.NaN;
                        return (
                          <tr key={o.id ?? i} className="text-gray-700">
                            <td className="px-2 py-2 border border-gray-100 overflow-hidden" style={{ width: '4em', minWidth: '4em', maxWidth: '4em' }}>
                              <div className="overflow-hidden" style={{ width: '4em', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{o.username && o.nickname && o.username !== o.nickname ? `${o.username}/${o.nickname}` : o.nickname || o.username || o.userName || '-'}</div>
                            </td>
                            <td className="px-2 py-2 text-center border border-gray-100 whitespace-nowrap">
                              {(() => {
                                const C: Record<string, { s: string; c: string }> = {
                                  BTC: { s: 'B', c: '#f59e0b' },
                                  ETH: { s: 'E', c: '#3b82f6' },
                                  SOL: { s: 'S', c: '#a855f7' },
                                };
                                const cfg = C[o.coin];
                                return cfg
                                  ? <span className="font-bold" style={{ color: cfg.c }}>{cfg.s}</span>
                                  : <span className="text-gray-700">{o.coin || '-'}</span>;
                              })()}
                            </td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap">
                              {elapsedDays != null ? (
                                <button
                                  type="button"
                                  ref={finDaysTooltip?.orderId === o.id ? (el => { if (el) (finDaysTriggerRef as any).current = el; }) : undefined}
                                  onClick={e => {
                                    (finDaysTriggerRef as any).current = e.currentTarget;
                                    setFinDaysTooltip(finDaysTooltip?.orderId === o.id ? null : { orderId: o.id, start, days: elapsedDays });
                                  }}
                                  className="underline decoration-dotted underline-offset-2 font-medium"
                                  style={{ color: '#374151' }}
                                >{elapsedDays}</button>
                              ) : '-'}
                            </td>
                            <td className="px-2 py-2 border border-gray-100 whitespace-nowrap">
                              <button type="button" onClick={() => setFinDetailOrder({ ...o, _elapsedDays: elapsedDays })} className="font-mono underline decoration-dotted underline-offset-2" style={{ color: '#2563eb' }}>{orderNoShort}</button>
                            </td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap">
                              {formatFxEstimate(base, 'toFixed', 2)} {isCNY ? '元' : 'U'}
                            </td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap">{rate != null ? rate + '%' : '-'}</td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap" style={{ color: '#6b7280' }}>
                              {formatFinanceDaily(o, cnyRate)}
                            </td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap" style={{ color: '#6b7280' }}>
                              {formatFxEstimate(daily === null ? null : daily * 30, 'toFixed', 0)} {financeFeeUnit(o)}
                            </td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap" style={{ color: '#2563eb' }}>{formatFxEstimate(accrued, 'toFixed', 2)} {financeFeeUnit(o)}</td>
                            <td className="px-2 py-2 text-right border border-gray-100 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setFinPaidDetailOrderId(Number(o.id))}
                                className="font-medium underline decoration-dotted underline-offset-2"
                                style={{ color: '#16a34a' }}
                              >{Number.isFinite(paid) ? `${paid.toFixed(2)} ${financeFeeUnit(o)}` : getFinancePaidNativeDisplay(finPaidSummary, Number(o.id)) + (finPaidSummary === undefined ? '' : '（换汇待更新）')}</button>
                            </td>
                            <td className="px-2 py-2 text-center border border-gray-100 whitespace-nowrap">{statusMap[o.status] || o.status || '-'}</td>
                            <td className="px-2 py-2 text-center border border-gray-100 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => { setFinChargeModal({ order: o }); setFinChargeAmount(''); setFinChargeDate(new Date().toISOString().slice(0, 10)); setFinChargeNote(''); }}
                                className="text-xs px-2 py-1 rounded-full font-medium"
                                style={{ backgroundColor: '#EEF4FF', color: '#1A56DB' }}
                              >收费</button>
                            </td>
                          </tr>
                        );
                      })}
                      <tr style={{ background: '#f8faff' }} className="font-semibold text-gray-700">
                        <td className="px-2 py-2 border border-gray-200 whitespace-nowrap">合计</td>
                        <td className="px-2 py-2 border border-gray-200"></td>
                        <td className="px-2 py-2 border border-gray-200"></td>
                        <td className="px-2 py-2 border border-gray-200"></td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap">{formatFxEstimate(baseSum, 'toFixed', 2)}</td>
                        <td className="px-2 py-2 border border-gray-200"></td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap" style={{ color: '#6b7280' }}>{formatFxEstimate(dailySum, 'toFixed', 2)}</td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap" style={{ color: '#6b7280' }}>{formatFxEstimate(monthlySum, 'toFixed', 0)}</td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap" style={{ color: '#2563eb' }}>{formatFxEstimate(accruedSum, 'toFixed', 2)}</td>
                        <td className="px-2 py-2 text-right border border-gray-200 whitespace-nowrap" style={{ color: '#16a34a' }}>{formatFxEstimate(paidSum, 'toFixed', 2)} U</td>
                        <td className="px-2 py-2 border border-gray-200"></td>
                        <td className="px-2 py-2 border border-gray-200"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          };
          // 天数Tooltip内容生成
          const daysTooltipContent = finDaysTooltip ? (() => {
            const s = finDaysTooltip.start ? finDaysTooltip.start.slice(0, 10) : null;
            const todayStr = (() => { const t = new Date(); return `${t.getFullYear()}.${String(t.getMonth()+1).padStart(2,'0')}.${String(t.getDate()).padStart(2,'0')}`; })();
            const startStr = s ? (() => { const p = s.split('-'); return p.length===3 ? `${p[0]}.${p[1]}.${p[2]}` : s; })() : '-';
            return (
              <div className="text-xs text-gray-700 flex items-center gap-1 pr-4 whitespace-nowrap">
                <span className="text-gray-400">起息日</span>
                <span className="font-medium">{startStr}</span>
                <span className="text-gray-300 mx-0.5">→</span>
                <span className="text-gray-400">今天</span>
                <span className="font-medium">{todayStr}</span>
                <span className="text-gray-300 mx-0.5">，共</span>
                <span className="font-bold text-blue-600">{finDaysTooltip.days}天</span>
              </div>
            );
          })() : null;

          // 计息本金折算Tooltip内容
          const baseTooltipContent = finBaseTooltip ? (
            <div className="text-xs text-gray-700 flex items-center gap-1 pr-4 whitespace-nowrap">
              <span className="font-medium">{formatFxEstimate(finBaseTooltip.baseRaw, 'toLocaleString')}</span>
              <span className="text-gray-400">{finBaseTooltip.coin}</span>
              <span className="text-gray-300 mx-0.5">÷</span>
              <span className="text-gray-400">汇率</span>
              <span className="font-medium">{finBaseTooltip.rate.toFixed(4)}</span>
              <span className="text-gray-300 mx-0.5">=</span>
              <span className="font-bold text-blue-600">{finBaseTooltip.baseU.toFixed(2)} U</span>
            </div>
          ) : null;

          return (
            <div className="space-y-3">
              {finPaidSummary === undefined && (
                <div role="status" className="text-xs text-amber-700 bg-amber-50 rounded px-3 py-2">
                  {finPaidSummaryError ? '已付利息加载失败，请重试；待付及缺口暂不确定。' : '已付利息加载中；全部批次完成前，待付及缺口暂不确定。'}
                </div>
              )}
              {/* 天数Tooltip */}
              {finDaysTooltip && daysTooltipContent && (
                <Tooltip
                  content={daysTooltipContent}
                  isOpen={true}
                  onClose={() => setFinDaysTooltip(null)}
                  triggerRef={finDaysTriggerRef as any}
                />
              )}
              {/* 计息本金折算Tooltip */}
              {finBaseTooltip && baseTooltipContent && (
                <Tooltip
                  content={baseTooltipContent}
                  isOpen={true}
                  onClose={() => setFinBaseTooltip(null)}
                  triggerRef={finBaseTriggerRef as any}
                />
              )}
              {filteredFxPending && <p className="text-xs text-amber-700">当前筛选含待换汇字段；原币本金、日息和结息记录保留，U 合计/缺口待更新，不代表完整金额。</p>}
              {/* 搜索框 */}
              <div className="flex items-center gap-2 bg-white rounded px-3 py-2 shadow-sm border border-gray-100">
                <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" /></svg>
                <input
                  type="text"
                  value={finSearch}
                  onChange={e => setFinSearch(e.target.value)}
                  placeholder="搜索用户名、订单号、起息日、币种…"
                  className="flex-1 text-sm outline-none bg-transparent text-gray-700 placeholder-gray-400"
                />
                {finSearch && (
                  <button type="button" onClick={() => setFinSearch('')} className="text-gray-400 hover:text-gray-600 flex-shrink-0">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                )}
              </div>

              {/* 分组筛选按钮（方案C） */}
              {(() => {
                const totalOngoing = financeOrders.filter((o: any) => !isFinSettled(o)).length;
                const collectCnt = financeOrders.filter((o: any) => isCollect(o) && !isFinSettled(o)).length;
                const payCnt = financeOrders.filter((o: any) => !isCollect(o) && !isFinSettled(o)).length;
                const ACTIVE = { background: '#2563eb', color: '#fff' };
                const INACTIVE = { background: '#eff2f9', color: '#6b7280' };
                return (
                  <div className="flex gap-1.5">
                    {([
                      { dir: 'all' as const, grp: null, label: `全部(${totalOngoing})` },
                      { dir: 'collect' as const, grp: null, label: `收息(${collectCnt})` },
                      { dir: 'pay' as const, grp: null, label: `付息(${payCnt})` },
                      { dir: null, grp: 'byDate' as const, label: '日期' },
      { dir: null, grp: 'byPerson' as const, label: '人员' },
      { dir: null, grp: 'byDirection' as const, label: '方向' },
      { dir: null, grp: 'byType' as const, label: '类型' },
    ]).map((t, i) => {
      const isActive = t.dir ? finDirectionFilter === t.dir : finGroupFilter === t.grp;
      const isPersonTab = t.grp === 'byPerson';
      return (
        <button
          key={i}
          onClick={() => {
            if (isPersonTab) {
              if (isActive) {
                // 已在人员视图，再次单击切换排序
                setFinPersonListSort(s => s === 'default' ? 'payable' : 'default');
              } else {
                setFinGroupFilter('byPerson');
              }
            } else if (t.dir) {
              setFinDirectionFilter(t.dir);
            } else if (t.grp) {
              setFinGroupFilter(t.grp);
            }
          }}
          className="flex-1 py-1.5 rounded text-xs font-medium transition-all"
          style={isActive ? ACTIVE : INACTIVE}>{t.label}</button>
      );
    })}
                  </div>
                );
              })()}

              {kw && finOngoing.length === 0 && (
                <div className="text-center py-8 text-gray-400 text-sm">未找到匹配「{finSearch}」的订单</div>
              )}



              {/* 按日期视图 */}
              {finGroupFilter === 'byDate' && (() => {
                const calcDailyFn = (o: any) => getFinanceFeeDisplay(o, cnyRate).dailyU ?? Number.NaN;
                // 按自然日统计：每天显示当天所有起息日 ≤ 该日的订单累计单数和日息
                const today = new Date();
                const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
                // 找出最早起息日
                const startDates = finFiltered
                  .map((o: any) => (o.interest_start_date || o.buy_date || '').slice(0, 10))
                  .filter((d: string) => d && d <= todayStr)
                  .sort();
                if (startDates.length === 0) return <div className="text-center py-8 text-gray-400 text-sm">暂无记录</div>;
                const earliest = startDates[0];
                // 生成从最早起息日到今天的所有日期
                const allDates: string[] = [];
                const cur = new Date(earliest);
                const end = new Date(todayStr);
                while (cur <= end) {
                  allDates.push(`${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}-${String(cur.getDate()).padStart(2,'0')}`);
                  cur.setDate(cur.getDate() + 1);
                }
                // 倒序（最新日期在上）
                allDates.reverse();
                return (
                  <div className="space-y-2">
                    {allDates.map(dk => {
                      // 当天所有起息日 ≤ dk 的订单
                      const items = finFiltered.filter((o: any) => {
                        const st = (o.interest_start_date || o.buy_date || '').slice(0, 10);
                        return st && st <= dk;
                      });
                      if (items.length === 0) return null;
                      const isOpen = expandedDates.has('fin_' + dk);
                      const collectDaily = sumFinanceDisplayAmounts(items.filter((o: any) => isCollect(o)).map((o: any) => calcDailyFn(o))) ?? Number.NaN;
                      const payDaily = sumFinanceDisplayAmounts(items.filter((o: any) => !isCollect(o)).map((o: any) => calcDailyFn(o))) ?? Number.NaN;
                      const parts = dk.split('-');
                      const isToday = dk === todayStr;
                      const shortDate = parts.length === 3
                        ? (isToday ? `今天 ${parseInt(parts[1])}/${parseInt(parts[2])}` : `${parseInt(parts[1])}/${parseInt(parts[2])}`)
                        : dk;
                      return (
                        <div key={dk} className="bg-white rounded shadow-sm overflow-hidden">
                          <button onClick={() => toggleDate('fin_' + dk)} className="w-full flex items-center justify-between px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-bold ${isToday ? 'text-blue-600' : 'text-gray-800'}`}>{shortDate}</span>
                              <span className="text-xs text-gray-400">{items.length}单</span>
                            </div>
                            <div className="flex items-center gap-3">
                              {(collectDaily > 0 || !Number.isFinite(collectDaily)) && <span className="text-sm font-bold" style={{ color: '#dc2626' }}>+{formatFxEstimate(collectDaily, 'toFixed', 2)}/天</span>}
                              {(payDaily > 0 || !Number.isFinite(payDaily)) && <span className="text-sm font-bold" style={{ color: '#16a34a' }}>-{formatFxEstimate(payDaily, 'toFixed', 2)}/天</span>}
                              {isOpen ? <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg> : <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>}
                            </div>
                          </button>
                          {isOpen && (
                            <div className="border-t border-gray-100">
                              {[...items].sort((a, b) => (isCollect(b) ? 1 : 0) - (isCollect(a) ? 1 : 0)).map((o: any, i: number) => {
                                const daily = getFinanceFeeDisplay(o, cnyRate).daily ?? Number.NaN;
                                const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
                                const base2 = raw;
                                const rate = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
                                const collect = isCollect(o);
                                const st = (o.interest_start_date || o.buy_date || '').slice(0, 10);
                                const stParts = st.split('-');
                                const stShort = stParts.length === 3 ? `起息 ${parseInt(stParts[1])}/${parseInt(stParts[2])}` : '';
                                // 累计利息：日息 × (当前日期 dk − 起息日 st) 天数
                                const accDays = st ? Math.max(0, Math.round((new Date(dk).getTime() - new Date(st).getTime()) / 86400000) + 1) : 0;
                                const accInterest = daily * accDays;
                                return (
                                <div key={o.id ?? i} className="px-4 py-2.5 border-b border-gray-50 last:border-0">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-medium text-gray-800">{o.username && o.nickname && o.username !== o.nickname ? `${o.username}/${o.nickname}` : o.nickname || o.username || o.userName || '-'}</span>
                                      <span className="text-[10px] font-semibold" style={{ color: o.coin === 'BTC' ? '#f59e0b' : o.coin === 'ETH' ? '#3b82f6' : o.coin === 'SOL' ? '#a855f7' : '#374151' }}>{o.coin || '-'}</span>
                                      {collect
                                        ? <span className="text-[10px] px-1 rounded" style={{ background: '#fee2e2', color: '#dc2626' }}>收息</span>
                                        : <span className="text-[10px] px-1 rounded" style={{ background: '#dcfce7', color: '#16a34a' }}>付息</span>
                                      }
                                       {o.asset_type === 'stock' && <span className="text-[10px] px-1 rounded" style={{ background: '#fef3c7', color: '#d97706' }}>股票</span>}
                                       {o.asset_type === 'crypto' && <span className="text-[10px] px-1 rounded" style={{ background: '#ede9fe', color: '#7c3aed' }}>数字币</span>}
                                       {o.asset_type === 'crypto_option' && <span className="text-[10px] px-1 rounded" style={{ background: '#f0fdf4', color: '#15803d' }}>数字币期权</span>}
                                     </div>
                                    <div className="flex flex-col items-end gap-0.5">
                                      <span className="text-sm font-bold" style={{ color: collect ? '#dc2626' : '#16a34a' }}>
                                        {collect ? '+' : '-'}{formatFinanceDaily(o, cnyRate)}/天
                                      </span>
                                      {(accInterest > 0 || !Number.isFinite(accInterest)) && (
                                        <span className="text-[10px] font-semibold" style={{ color: collect ? '#dc2626' : '#16a34a', opacity: 0.75 }}>
                                          累计 {collect ? '+' : '-'}{formatFxEstimate(accInterest, 'toFixed', 2)} {financeFeeUnit(o)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-[10px] text-gray-400 font-mono">{o.order_no || `#${o.id}`}</span>
                                    {stShort && <span className="text-[10px] text-gray-400">{stShort}</span>}
                                    {rate != null && <span className="text-[10px]" style={{ color: '#2563eb' }}>年利率 {rate}%</span>}
                                    <span className="text-[10px] text-gray-400">本金 {formatFxEstimate(base2, 'toFixed', 0)} {financeDisplayCurrency(o.interest_base_currency) === 'CNY' ? '元' : 'U'}</span>
                                  </div>
                                </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* 按人员视图 */}
              {finGroupFilter === 'byPerson' && (() => {
                const calcDaily2 = (o: any) => getFinanceFeeDisplay(o, cnyRate).dailyU ?? Number.NaN;
                const personMap = new Map<string, { name: string; userId: number; orders: any[]; collectDaily: number; payDaily: number }>();
                // 融资付息人员视图固定为 52 号账本全体真实成员，不再只显示有订单的成员。
                for (const member of financeLedgerMembers) {
                  const userId = Number(member.userId);
                  if (userId <= 0) continue;
                  const name = member.nickname || member.username || member.realName || `成员${userId}`;
                  personMap.set(String(userId), { name, userId, orders: [], collectDaily: 0, payDaily: 0 });
                }
                for (const o of finFiltered) {
                  const uid = String(o.user_id || o.userId || o.username || 'unknown');
                  const name = o.username || o.userName || uid;
                  const numericUid = parseInt(o.user_id || o.userId || '0');
                  if (!personMap.has(uid)) personMap.set(uid, { name, userId: Number.isFinite(numericUid) ? numericUid : 0, orders: [], collectDaily: 0, payDaily: 0 });
                  const p = personMap.get(uid)!;
                  const d = calcDaily2(o);
                  p.orders.push(o);
                  if (isCollect(o)) p.collectDaily += d; else p.payDaily += d;
                }
                // 计算每个人的应付金额（用于排序）
                const calcPersonPendingFee = (pOrders: any[]) => pOrders
                  .filter((o: any) => !isCollect(o))
                  .reduce((s: number, o: any) => {
                    const paidAmt2 = finPaidMap[Number(o.id)] != null ? Number(finPaidMap[Number(o.id)]) : 0;
                    const st2 = o.interest_start_date || o.buy_date || '';
                    if (!st2) return s;
                    const todayNow2 = new Date();
                    const todayStr2 = `${todayNow2.getFullYear()}-${String(todayNow2.getMonth()+1).padStart(2,'0')}-${String(todayNow2.getDate()).padStart(2,'0')}`;
                    const accD2 = Math.max(0, Math.round((new Date(todayStr2).getTime() - new Date(st2.slice(0,10)).getTime()) / 86400000) + 1);
                    return s + Math.max(0, calcDaily2(o) * accD2 - paidAmt2);
                  }, 0);
                const persons = Array.from(personMap.values()).sort((a, b) => {
                  if (finPersonListSort === 'payable') {
                    // 按应付从高到低排序
                    return calcPersonPendingFee(b.orders) - calcPersonPendingFee(a.orders);
                  }
                  // 默认：付息在前，同类内日息从小到大
                  const aIsPay = a.payDaily > 0 && a.collectDaily === 0;
                  const bIsPay = b.payDaily > 0 && b.collectDaily === 0;
                  if (aIsPay !== bIsPay) return aIsPay ? -1 : 1;
                  return (a.collectDaily + a.payDaily) - (b.collectDaily + b.payDaily);
                });
                if (persons.length === 0) return <div className="text-center py-8 text-gray-400 text-sm">暂无记录</div>;
                return (
                  <div className="space-y-2">
                    {persons.map(p => {
                      const isOpen = expandedPersons.has('fin_' + p.name);
                      return (
                        <div key={p.name} className="bg-white rounded shadow-sm overflow-hidden">
                          {(() => {
                            const netD = p.collectDaily - p.payDaily;
                            // 应付：所有付息订单的待付之和
                            // 与展开订单“待付”保持相同口径：负数=还欠，正数=多付
                            // remainingPayable = signedAcc - (-paidAmt) = -accInterest + paidAmt
                            const finPendingFee = p.orders
                              .filter((o: any) => !isCollect(o))
                              .reduce((s: number, o: any) => {
                                const paidAmt = finPaidMap[Number(o.id)] != null ? Number(finPaidMap[Number(o.id)]) : 0;
                                const accD = (() => {
                                  const st2 = o.interest_start_date || o.buy_date || '';
                                  if (!st2) return 0;
                                  const todayNow2 = new Date();
                                  const todayStr2 = `${todayNow2.getFullYear()}-${String(todayNow2.getMonth()+1).padStart(2,'0')}-${String(todayNow2.getDate()).padStart(2,'0')}`;
                                  return Math.max(0, Math.round((new Date(todayStr2).getTime() - new Date(st2.slice(0,10)).getTime()) / 86400000) + 1);
                                })();
                                // 付息订单： signedAcc = -daily*accD， remainingPayable = signedAcc - (-paidAmt) = -daily*accD + paidAmt
                                return s + (-calcDaily2(o) * accD + paidAmt);
                              }, 0);
                            const finWalletBal = (p.userId > 0 && memberBalances) ? (memberBalances[p.userId] ?? null) : null;
                            // finPendingFee 负数=还欠，正数=多付；缺口在还欠时触发
                            const walBal = finWalletBal !== null ? finWalletBal : 0;
                            const pendingAbs = Math.abs(finPendingFee);
                            const finShortfall = finPendingFee < 0 && (finWalletBal === null || walBal < pendingAbs);
                            const shortfallAmt = finShortfall ? (pendingAbs - walBal) : 0;
                            const row1 = [
                              { label: '姓名', value: p.name, color: '#0f172a', bold: true, bg: undefined },
                              { label: '錢包(U)', value: formatFxEstimate(walBal, 'toFixed', 2), color: finShortfall ? '#dc2626' : '#16a34a', bg: undefined },
                              { label: '应付(U)', value: (finPendingFee === 0 ? '0.00' : (finPendingFee > 0 ? '+' : '') + formatFxEstimate(finPendingFee, 'toFixed', 2)), color: finPendingFee > 0 ? '#dc2626' : finPendingFee < 0 ? '#16a34a' : '#94a3b8', bg: undefined },
                              { label: '缺口(U)', value: !Number.isFinite(finPendingFee) ? '汇率/估值待更新' : finShortfall ? '-' + formatFxEstimate(shortfallAmt, 'toFixed', 2) : '0.00', color: finShortfall ? '#16a34a' : '#94a3b8', bg: finShortfall ? '#fee2e2' : undefined },
                            ];
                            const row2 = [
                              { label: '单数', value: p.orders.length + '单', color: '#475569', bg: undefined },
                              { label: '收息/天(U)', value: (p.collectDaily > 0 ? '+' : '') + formatFxEstimate(p.collectDaily, 'toFixed', 2), color: p.collectDaily > 0 ? '#dc2626' : '#94a3b8', bg: undefined },
                              { label: '付息/天(U)', value: (p.payDaily > 0 ? '-' : '') + formatFxEstimate(p.payDaily, 'toFixed', 2), color: p.payDaily > 0 ? '#16a34a' : '#94a3b8', bg: undefined },
                              { label: '净日息(U)', value: (netD >= 0 ? '+' : '') + formatFxEstimate(netD, 'toFixed', 2), color: netD >= 0 ? '#dc2626' : '#16a34a', bg: undefined },
                            ];
                            return (
                              <button onClick={() => togglePerson('fin_' + p.name)} className="w-full">
                                {/* 第一行表格：姓名 / 钱包 / 应付 / 缺口 */}
                                <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: '1px solid #e2e8f0' }}>
                                  {row1.map((col, ci) => (
                                    <div key={ci} className="flex flex-col items-center px-1 py-1.5" style={{ borderRight: ci < 3 ? '1px solid #e2e8f0' : 'none', background: (col as any).bg || '#fff' }}>
                                      <span className="text-[9px] leading-tight mb-0.5" style={{ color: '#94a3b8' }}>{col.label}</span>
                                      <span className={`text-[11px] leading-tight w-full text-center truncate ${(col as any).bold ? 'font-bold' : 'font-semibold'} tabular-nums`} style={{ color: col.color }}>{col.value}</span>
                                    </div>
                                  ))}
                                </div>
                                {/* 第二行表格：单数 / 收息/天 / 付息/天 / 净日息 */}
                                <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                                  {row2.map((col, ci) => (
                                    <div key={ci} className="flex flex-col items-center px-1 py-1.5" style={{ borderRight: ci < 3 ? '1px solid #e2e8f0' : 'none', background: (col as any).bg || '#fff' }}>
                                      <span className="text-[9px] leading-tight mb-0.5" style={{ color: '#94a3b8' }}>{col.label}</span>
                                      <span className="text-[11px] font-semibold tabular-nums leading-tight w-full text-center" style={{ color: col.color }}>{col.value}</span>
                                    </div>
                                  ))}
                                </div>
                              </button>
                            );
                          })()}
                          {isOpen && (
                            <div className="border-t border-gray-100" style={{ background: '#dce6f0' }}>
                              {/* 排序按鈕栏 */}
                              <div className="flex items-center gap-1.5 px-4 py-2" style={{ borderBottom: '1px solid #c8d6e5', background: '#cfdcea' }}>
                                <span className="text-[11px]" style={{ color: '#94a3b8' }}>排序：</span>
                                {(['date', 'rate', 'daily', 'coin'] as const).map(k => {
                                  const isKActive = finPersonOrderSort === k;
                                  const arrow = isKActive ? (finPersonOrderSortAsc ? '↑' : '↓') : '';
                                  return (
                                    <button key={k} onClick={e => {
                                      e.stopPropagation();
                                      if (isKActive) {
                                        setFinPersonOrderSortAsc(v => !v);
                                      } else {
                                        setFinPersonOrderSort(k);
                                        setFinPersonOrderSortAsc(true);
                                      }
                                    }}
                                      className="text-[11px] px-2 py-0.5 rounded"
                                      style={{ background: isKActive ? '#1e293b' : '#e2e8f0', color: isKActive ? '#fff' : '#475569', fontWeight: isKActive ? 600 : 400 }}>
                                      {(k === 'date' ? '日期' : k === 'rate' ? '利率' : k === 'daily' ? '日息' : '币种') + arrow}
                                    </button>
                                  );
                                })}
                              </div>
                              {[...p.orders].sort((a: any, b: any) => {
                                const dir = finPersonOrderSortAsc ? 1 : -1;
                                if (finPersonOrderSort === 'date') {
                                  const da = a.interest_start_date || a.buy_date || '';
                                  const db = b.interest_start_date || b.buy_date || '';
                                  return da.localeCompare(db) * dir;
                                } else if (finPersonOrderSort === 'rate') {
                                  return ((Math.abs(Number(a.interest_rate_annual) || 0)) - (Math.abs(Number(b.interest_rate_annual) || 0))) * dir;
                                } else if (finPersonOrderSort === 'coin') {
                                  return (a.coin || '').localeCompare(b.coin || '') * dir;
                                } else {
                                  return (calcDaily2(a) - calcDaily2(b)) * dir;
                                }
                              }).map((o, i) => {
                                const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
                                const base2 = raw;
                                const rate = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
                                const st = o.interest_start_date || o.buy_date || '';
                                const stShort = st ? (() => { const p2 = st.slice(0,10).split('-'); return p2.length===3 ? `${parseInt(p2[1])}/${parseInt(p2[2])}` : st.slice(5,10); })() : '-';
                                const daily = getFinanceFeeDisplay(o, cnyRate).daily ?? Number.NaN;
                                const collect = isCollect(o);
                                const todayNow = new Date(); const todayStrNow = `${todayNow.getFullYear()}-${String(todayNow.getMonth()+1).padStart(2,'0')}-${String(todayNow.getDate()).padStart(2,'0')}`;
                                const accDaysP = st ? Math.max(0, Math.round((new Date(todayStrNow).getTime() - new Date(st.slice(0,10)).getTime()) / 86400000) + 1) : 0;
                                const accInterestP = daily * accDaysP;
                                const accentColor = collect ? '#dc2626' : '#16a34a';
                                const typeLabel = o.asset_type === 'stock' ? '股' : o.asset_type === 'crypto_option' ? '权' : '币';
                                const orderNo = o.order_no || String(o.id || '').padStart(4, '0');
                                const paidForOrder = getFinancePaidDisplay(finPaidSummary, Number(o.id), financeDisplayCurrency(o.interest_rate_currency || o.interest_base_currency)) ?? Number.NaN;
                                // 待付 = 累计应付 - 已付
                                // 付息订单：累计应付是负数（要付出去），待付也是负数（还没付的部分）
                                // 收息订单：累计应付是正数（要收进来），待付也是正数
                                // 累计应付已带符号（collect ? + : -），待付同理
                                const signedAcc = collect ? accInterestP : -accInterestP;
                                const remainingPayable = signedAcc - (collect ? paidForOrder : -paidForOrder);
                                const dirLabel = collect ? '(收)' : '(付)';
                                // 起息格：标签显示“起息 MM/DD”，值显示“X.XX/天”
                                const dailyVal = formatFxEstimate(daily, 'toFixed', 2);
                                const startLabel = '起息' + (stShort !== '-' ? ' ' + stShort : '');
                                const dailyDisplay = (collect ? '+' : '-') + formatFinanceDaily(o, cnyRate) + '/天';
                                const accVal = formatFxEstimate(accInterestP, 'toFixed', 2);
                                const finOrdRow1 = [
                                  { label: '币种' + dirLabel, value: o.coin || '-', color: collect ? '#dc2626' : '#16a34a', bold: true },
                                  { label: '订单号(' + typeLabel + ')', value: orderNo, color: '#334155' },
                                  { label: startLabel, value: dailyDisplay, color: accentColor },
                                  { label: '持有', value: accDaysP + '天', color: '#475569' },
                                ];
                                // 统一颜色规则：负数绿色，正数红色，零灰色
                                const numColor = (v: number) => v > 0 ? '#dc2626' : v < 0 ? '#16a34a' : '#94a3b8';
                                const numDisplay = (v: number) => (v > 0 ? '+' : '') + formatFxEstimate(v, 'toFixed', 2);
                                const remainingDisplay = numDisplay(remainingPayable);
                                const finOrdRow2 = [
                                  { label: `本金(${financeDisplayCurrency(o.interest_base_currency) === 'CNY' ? '元' : 'U'})`, value: formatFxEstimate(base2, 'toFixed', 2), color: '#334155' },
                                  { label: `累计应付(${financeFeeUnit(o)})`, value: numDisplay(signedAcc), color: numColor(signedAcc) },
                                  { label: `已付(${financeFeeUnit(o)})`, value: Number.isFinite(paidForOrder) ? formatFxEstimate(paidForOrder, 'toFixed', 2) : getFinancePaidNativeDisplay(finPaidSummary, Number(o.id)) + (finPaidSummary === undefined ? '' : '（换汇待更新）'), color: paidForOrder > 0 ? '#dc2626' : '#94a3b8' },
                                  { label: `待付(${financeFeeUnit(o)})`, value: remainingDisplay, color: numColor(remainingPayable) },
                                ];
                                return (
                                <div key={o.id ?? i} className="px-2 py-2" style={{ borderBottom: '1px solid #b8cfe8', background: '#dce6f0' }}>
                                  <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', borderLeft: '1px solid #b8cfe8', borderRight: '1px solid #b8cfe8', borderTop: '1px solid #b8cfe8', borderBottom: 'none', borderRadius: '3px 3px 0 0', overflow: 'hidden' }}>
                                    {finOrdRow1.map((col, ci) => (
                                      <div key={ci}
                                        className={`flex flex-col items-center px-1 py-1${ci === 1 ? ' cursor-pointer active:opacity-70' : ''}`}
                                        style={{ borderRight: ci < 3 ? '1px solid #b8cfe8' : 'none', background: '#eaf1f8' }}
                                        onClick={ci === 1 ? (e) => { e.stopPropagation(); setFinDetailOrder({ ...o, _elapsedDays: accDaysP }); } : undefined}
                                      >
                                        <span className="text-[9px] leading-tight mb-0.5" style={{ color: ci === 1 ? '#2563eb' : '#7a9ab8' }}>{col.label}</span>
                                        <span className={`text-[11px] leading-tight w-full text-center truncate ${(col as any).bold ? 'font-bold' : 'font-medium'}${ci === 1 ? ' underline decoration-dotted underline-offset-1' : ''}`} style={{ color: ci === 1 ? '#2563eb' : col.color }}>{col.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', border: '1px solid #b8cfe8', borderRadius: '0 0 3px 3px', overflow: 'hidden' }}>
                                    {finOrdRow2.map((col, ci) => (
                                      <div key={ci} className={`flex flex-col items-center px-1 py-1${ci === 2 ? ' cursor-pointer underline decoration-dotted' : ''}`} onClick={ci === 2 ? () => setFinPaidDetailOrderId(Number(o.id)) : undefined} style={{ borderRight: ci < 3 ? '1px solid #b8cfe8' : 'none', background: '#eaf1f8' }}>
                                        <span className="text-[9px] leading-tight mb-0.5" style={{ color: '#7a9ab8' }}>{col.label}</span>
                                        <span className="text-[11px] font-semibold tabular-nums leading-tight w-full text-center" style={{ color: col.color }}>{col.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* 按方向视图 */}
              {finGroupFilter === 'byDirection' && (() => {
                const calcDailyD = (o: any) => getFinanceFeeDisplay(o, cnyRate).dailyU ?? Number.NaN;
                const collectOrders = finFiltered.filter((o: any) => isCollect(o));
                const payOrders = finFiltered.filter((o: any) => !isCollect(o));
                const collectDailyTotal = sumFinanceDisplayAmounts(collectOrders.map((o: any) => calcDailyD(o))) ?? Number.NaN;
                const payDailyTotal = sumFinanceDisplayAmounts(payOrders.map((o: any) => calcDailyD(o))) ?? Number.NaN;
                if (finFiltered.length === 0) return <div className="text-center py-8 text-gray-400 text-sm">暂无记录</div>;
                const renderDirectionGroup = (orders: any[], label: string, collect: boolean, dailyTotal: number) => {
                  if (orders.length === 0) return null;
                  const key = collect ? 'direction_collect' : 'direction_pay';
                  const isOpen = expandedCoins.has('fin_' + key);
                  const color = collect ? '#dc2626' : '#16a34a';
                  return (
                    <div className="bg-white rounded shadow-sm overflow-hidden">
                      <button onClick={() => toggleCoin('fin_' + key)} className="w-full flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold" style={{ color }}>{label}</span>
                          <span className="text-xs text-gray-400">{orders.length}单</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold" style={{ color }}>{collect ? '+' : '-'}{formatFxEstimate(dailyTotal, 'toFixed', 2)} U/天</span>
                          {isOpen ? <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg> : <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>}
                        </div>
                      </button>
                      {isOpen && (
                        <div className="border-t border-gray-100">
                          {orders.map((o: any, i: number) => {
                            const daily = getFinanceFeeDisplay(o, cnyRate).daily ?? Number.NaN;
                            const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
                            const base2 = raw;
                            const rate = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
                            const st = o.interest_start_date || o.buy_date || '';
                            const stShort = st ? (() => { const p2 = st.slice(0,10).split('-'); return p2.length===3 ? `${parseInt(p2[1])}/${parseInt(p2[2])}` : st.slice(5,10); })() : '-';
                            const todayD = new Date(); const todayStrD = `${todayD.getFullYear()}-${String(todayD.getMonth()+1).padStart(2,'0')}-${String(todayD.getDate()).padStart(2,'0')}`;
                            const accDaysD = st ? Math.max(0, Math.round((new Date(todayStrD).getTime() - new Date(st.slice(0,10)).getTime()) / 86400000) + 1) : 0;
                            const accInterestD = daily * accDaysD;
                            return (
                              <div key={o.id ?? i} className="px-4 py-2.5 border-b border-gray-50 last:border-0">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-medium text-gray-800">{o.username && o.nickname && o.username !== o.nickname ? `${o.username}/${o.nickname}` : o.nickname || o.username || o.userName || '-'}</span>
                                    <span className="text-[10px] font-semibold" style={{ color: o.coin === 'BTC' ? '#f59e0b' : o.coin === 'ETH' ? '#3b82f6' : o.coin === 'SOL' ? '#a855f7' : '#374151' }}>{o.coin || '-'}</span>
                                     {o.asset_type === 'stock' && <span className="text-[10px] px-1 rounded" style={{ background: '#fef3c7', color: '#d97706' }}>股票</span>}
                                     {o.asset_type === 'crypto' && <span className="text-[10px] px-1 rounded" style={{ background: '#ede9fe', color: '#7c3aed' }}>数字币</span>}
                                     {o.asset_type === 'crypto_option' && <span className="text-[10px] px-1 rounded" style={{ background: '#f0fdf4', color: '#15803d' }}>数字币期权</span>}
                                   </div>
                                  <div className="flex flex-col items-end gap-0.5">
                                    <span className="text-sm font-bold" style={{ color }}>
                                      {collect ? '+' : '-'}{formatFinanceDaily(o, cnyRate)}/天
                                    </span>
                                    {(accInterestD > 0 || !Number.isFinite(accInterestD)) && (
                                      <span className="text-[10px] font-semibold" style={{ color, opacity: 0.75 }}>
                                        累计 {collect ? '+' : '-'}{formatFxEstimate(accInterestD, 'toFixed', 2)} {financeFeeUnit(o)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[10px] text-gray-400 font-mono">{o.order_no || `#${o.id}`}</span>
                                  <span className="text-[10px] text-gray-400">起息 {stShort}</span>
                                  {rate != null && <span className="text-[10px]" style={{ color: '#2563eb' }}>年利率 {rate}%</span>}
                                  <span className="text-[10px] text-gray-400">本金 {formatFxEstimate(base2, 'toFixed', 0)} {financeDisplayCurrency(o.interest_base_currency) === 'CNY' ? '元' : 'U'}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                };
                return (
                  <div className="space-y-2">
                    {renderDirectionGroup(collectOrders, '收息', true, collectDailyTotal)}
                    {renderDirectionGroup(payOrders, '付息', false, payDailyTotal)}
                  </div>
                );
              })()}

              {/* 按类型视图 */}
              {finGroupFilter === 'byType' && (() => {
                const calcDailyT = (o: any) => getFinanceFeeDisplay(o, cnyRate).dailyU ?? Number.NaN;
                const stockOrders = finFiltered.filter((o: any) => o.asset_type === 'stock');
                const cryptoOrders = finFiltered.filter((o: any) => o.asset_type === 'crypto' || !o.asset_type);
                const cryptoOptionOrders = finFiltered.filter((o: any) => o.asset_type === 'crypto_option');
                if (finFiltered.length === 0) return <div className="text-center py-8 text-gray-400 text-sm">暂无记录</div>;
                const renderTypeGroup = (orders: any[], label: string, typeKey: string, bgColor: string, textColor: string) => {
                  if (orders.length === 0) return null;
                  const isOpen = expandedCoins.has('fin_type_' + typeKey);
                  const collectDaily = sumFinanceDisplayAmounts(orders.filter((o: any) => isCollect(o)).map((o: any) => calcDailyT(o))) ?? Number.NaN;
                  const payDaily = sumFinanceDisplayAmounts(orders.filter((o: any) => !isCollect(o)).map((o: any) => calcDailyT(o))) ?? Number.NaN;
                  return (
                    <div className="bg-white rounded shadow-sm overflow-hidden">
                      <button onClick={() => { const next = new Set(expandedCoins); next.has('fin_type_' + typeKey) ? next.delete('fin_type_' + typeKey) : next.add('fin_type_' + typeKey); setExpandedCoins(next); }} className="w-full flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold px-2 py-0.5 rounded" style={{ background: bgColor, color: textColor }}>{label}</span>
                          <span className="text-xs text-gray-400">{orders.length}单</span>
                        </div>
                        <div className="flex items-center gap-3">
                          {(collectDaily > 0 || !Number.isFinite(collectDaily)) && <span className="text-sm font-bold" style={{ color: '#dc2626' }}>+{formatFxEstimate(collectDaily, 'toFixed', 2)}/天</span>}
                          {(payDaily > 0 || !Number.isFinite(payDaily)) && <span className="text-sm font-bold" style={{ color: '#16a34a' }}>-{formatFxEstimate(payDaily, 'toFixed', 2)}/天</span>}
                          {isOpen ? <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg> : <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>}
                        </div>
                      </button>
                      {isOpen && (
                        <div className="border-t border-gray-100">
                          {[...orders].sort((a, b) => (isCollect(b) ? 1 : 0) - (isCollect(a) ? 1 : 0)).map((o: any, i: number) => {
                            const daily = getFinanceFeeDisplay(o, cnyRate).daily ?? Number.NaN;
                            const raw = o.interest_base != null ? Number(o.interest_base) : (o.amount != null ? Number(o.amount) : 0);
                            const base2 = raw;
                            const rate = o.interest_rate_annual != null ? Number(o.interest_rate_annual) : null;
                            const collect = isCollect(o);
                            const st = o.interest_start_date || o.buy_date || '';
                            const stShort = st ? (() => { const p2 = st.slice(0,10).split('-'); return p2.length===3 ? `${parseInt(p2[1])}/${parseInt(p2[2])}` : st.slice(5,10); })() : '-';
                            const todayT = new Date(); const todayStrT = `${todayT.getFullYear()}-${String(todayT.getMonth()+1).padStart(2,'0')}-${String(todayT.getDate()).padStart(2,'0')}`;
                            const accDaysT = st ? Math.max(0, Math.round((new Date(todayStrT).getTime() - new Date(st.slice(0,10)).getTime()) / 86400000) + 1) : 0;
                            const accInterestT = daily * accDaysT;
                            return (
                              <div key={o.id ?? i} className="px-4 py-2.5 border-b border-gray-50 last:border-0">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-medium text-gray-800">{o.username && o.nickname && o.username !== o.nickname ? `${o.username}/${o.nickname}` : o.nickname || o.username || o.userName || '-'}</span>
                                    <span className="text-[10px] font-semibold" style={{ color: o.coin === 'BTC' ? '#f59e0b' : o.coin === 'ETH' ? '#3b82f6' : o.coin === 'SOL' ? '#a855f7' : '#374151' }}>{o.coin || '-'}</span>
                                    {collect
                                      ? <span className="text-[10px] px-1 rounded" style={{ background: '#fee2e2', color: '#dc2626' }}>收息</span>
                                      : <span className="text-[10px] px-1 rounded" style={{ background: '#dcfce7', color: '#16a34a' }}>付息</span>
                                    }
                                  </div>
                                  <div className="flex flex-col items-end gap-0.5">
                                    <span className="text-sm font-bold" style={{ color: collect ? '#dc2626' : '#16a34a' }}>
                                      {collect ? '+' : '-'}{formatFinanceDaily(o, cnyRate)}/天
                                    </span>
                                    {(accInterestT > 0 || !Number.isFinite(accInterestT)) && (
                                      <span className="text-[10px] font-semibold" style={{ color: collect ? '#dc2626' : '#16a34a', opacity: 0.75 }}>
                                        累计 {collect ? '+' : '-'}{formatFxEstimate(accInterestT, 'toFixed', 2)} {financeFeeUnit(o)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[10px] text-gray-400 font-mono">{o.order_no || `#${o.id}`}</span>
                                  <span className="text-[10px] text-gray-400">起息 {stShort}</span>
                                  {rate != null && <span className="text-[10px]" style={{ color: '#2563eb' }}>年利率 {rate}%</span>}
                                  <span className="text-[10px] text-gray-400">本金 {formatFxEstimate(base2, 'toFixed', 0)} {financeDisplayCurrency(o.interest_base_currency) === 'CNY' ? '元' : 'U'}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                };
                return (
                  <div className="space-y-2">
                    {renderTypeGroup(stockOrders, '股票', 'stock', '#fef3c7', '#d97706')}
                    {renderTypeGroup(cryptoOrders, '数字币', 'crypto', '#ede9fe', '#7c3aed')}
                    {renderTypeGroup(cryptoOptionOrders, '数字币期权', 'crypto_option', '#f0fdf4', '#15803d')}
                  </div>
                );
              })()}
            </div>
          );
        })()}
      </div>
      )}

      {/* 谷底增筹人员钱包明细：仅查看余额分层和统一行情估值，不展示或操作流水。 */}
      {walletAssetDetail && (() => {
        const loadedSummary = Number((walletAssetSummary as any)?.userId) === walletAssetDetail.userId
          ? walletAssetSummary as any
          : null;
        const assets: any[] = Array.isArray(loadedSummary?.assets) ? loadedSummary.assets : [];
        const unpricedAssets: string[] = Array.isArray(loadedSummary?.unpricedAssetCodes) ? loadedSummary.unpricedAssetCodes : [];
        const isAvailableFocus = walletAssetDetail.focus === 'available';
        const summaryRows = [
          { label: '钱包', value: loadedSummary?.total, color: '#0f172a' },
          { label: '冻结', value: loadedSummary?.frozen, color: '#d97706' },
          { label: '可用', value: loadedSummary?.available, color: '#2563eb' },
        ];
        return (
          <div className="fixed inset-0 z-[60] flex items-end justify-center" style={{ background: 'rgba(15,23,42,0.48)' }} onClick={() => setWalletAssetDetail(null)}>
            <div className="w-full rounded-t-2xl bg-white shadow-2xl" style={{ maxWidth: 480, maxHeight: '82vh', overflowY: 'auto' }} onClick={(event) => event.stopPropagation()}>
              <div className="sticky top-0 z-10 bg-white px-4 pt-3 pb-3" style={{ borderBottom: '1px solid #e2e8f0' }}>
                <div className="mx-auto mb-3 h-1 w-9 rounded-full" style={{ background: '#cbd5e1' }} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-slate-800">{walletAssetDetail.name} · {isAvailableFocus ? '可用资产' : '钱包资产'}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">按统一实时行情折算 USDT；冻结资产不计入可用</div>
                  </div>
                  <button type="button" onClick={() => setWalletAssetDetail(null)} aria-label="关闭资产明细" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 active:bg-slate-100">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 overflow-hidden rounded-lg" style={{ border: '1px solid #e2e8f0' }}>
                  {summaryRows.map((item, index) => (
                    <div key={item.label} className="px-1 py-2 text-center" style={{ background: isAvailableFocus && item.label === '可用' ? '#eff6ff' : '#fff', borderRight: index < 2 ? '1px solid #e2e8f0' : 'none' }}>
                      <div className="text-[10px] text-slate-400">{item.label}(U)</div>
                      <div className="mt-0.5 text-xs font-bold tabular-nums" style={{ color: item.color }}>
                        {loadedSummary ? Number(item.value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '--'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 px-3 py-3">
                {walletAssetSummaryLoading || !loadedSummary ? (
                  <div className="py-10 text-center text-sm text-slate-400">正在读取资产明细…</div>
                ) : assets.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">暂无钱包资产</div>
                ) : assets.map((asset: any) => {
                  const assetCode = String(asset.assetCode || '').toUpperCase();
                  const fields = [
                    { label: '总额', amount: asset.total, value: asset.totalValueUsdt, color: '#0f172a' },
                    { label: '冻结', amount: asset.frozen, value: asset.frozenValueUsdt, color: '#d97706' },
                    { label: '可用', amount: asset.available, value: asset.availableValueUsdt, color: '#2563eb' },
                  ];
                  return (
                    <div key={assetCode} className="overflow-hidden rounded-xl" style={{ border: '1px solid #e2e8f0', background: isAvailableFocus && Number(asset.available || 0) > 0 ? '#fbfdff' : '#fff' }}>
                      <div className="flex items-center justify-between gap-3 px-3 py-2.5" style={{ borderBottom: '1px solid #edf2f7' }}>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-sm font-bold text-slate-800">{assetCode}</span>
                            <span className="truncate text-[10px] text-slate-400">{asset.assetName || assetCode}</span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">{asset.source === 'funding' ? '资金账户' : '资产账户'}</div>
                        </div>
                        <div className="shrink-0 text-right text-xs font-semibold tabular-nums" style={{ color: '#475569' }}>{formatWalletUsdtValue(asset.totalValueUsdt)}</div>
                      </div>
                      <div className="grid grid-cols-3">
                        {fields.map((field, index) => (
                          <div key={field.label} className="px-1.5 py-2 text-center" style={{ background: isAvailableFocus && field.label === '可用' ? '#eff6ff' : 'transparent', borderRight: index < 2 ? '1px solid #edf2f7' : 'none' }}>
                            <div className="text-[10px] text-slate-400">{field.label}</div>
                            <div className="mt-0.5 truncate text-[11px] font-semibold tabular-nums" style={{ color: field.color }}>{formatWalletAssetAmount(field.amount, assetCode)}</div>
                            <div className="mt-0.5 truncate text-[9px] tabular-nums text-slate-400">{formatWalletUsdtValue(field.value)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {unpricedAssets.length > 0 && (
                  <div className="rounded-lg px-3 py-2 text-[11px] leading-5" style={{ background: '#fff7ed', color: '#9a3412' }}>
                    {unpricedAssets.join('、')} 暂无统一行情，数量仍已展示，但未计入钱包与可用的 USDT 估值。
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 已付利息历史记录弹窗 */}
      {finPaidDetailOrderId && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => setFinPaidDetailOrderId(null)}>
          <div className="bg-white rounded-t-2xl w-full shadow-2xl p-5" style={{ maxWidth: 480, maxHeight: '70vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-gray-800 text-base">结息记录</div>
              <button type="button" onClick={() => setFinPaidDetailOrderId(null)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            {finPaidDetailList.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm">暂无结息记录</div>
            ) : (
              <div className="space-y-2">
                {finPaidDetailList.map((p: any) => (
                  <div key={p.id} className="bg-gray-50 rounded px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm" style={{ color: '#dc2626' }}>+{formatFxEstimate(parseFloat(p.amount), 'toFixed', 2)} {financeDisplayCurrency(p.currency) === 'CNY' ? '元' : 'U'}</span>
                      <span className="text-xs text-gray-400">{p.pay_date || p.payment_date || '-'}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      {(p.operatorName || p.username) && <span className="text-xs text-gray-400">记录人：{p.operatorName || p.username}</span>}
                      {p.note && <span className="text-xs text-gray-300">|</span>}
                      {p.note && <span className="text-xs text-gray-400">{p.note}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 融资付息收费弹窗 */}
      {finChargeModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => setFinChargeModal(null)}>
          <div className="bg-white rounded-t-2xl w-full shadow-2xl p-5 space-y-4" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-gray-800 text-base">记录结息</div>
                <div className="text-xs text-gray-400 mt-0.5">{finChargeModal.order.username && finChargeModal.order.nickname && finChargeModal.order.username !== finChargeModal.order.nickname ? `${finChargeModal.order.username}/${finChargeModal.order.nickname}` : finChargeModal.order.nickname || finChargeModal.order.username || finChargeModal.order.userName || '-'} · {finChargeModal.order.coin || '-'}</div>
              </div>
              <button type="button" onClick={() => setFinChargeModal(null)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结息金额 (U)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={finChargeAmount}
                  onChange={e => setFinChargeAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                  placeholder="如：500"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结息日期</label>
                <input
                  type="date"
                  value={finChargeDate}
                  onChange={e => setFinChargeDate(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">备注（可选）</label>
              <input
                type="text"
                value={finChargeNote}
                onChange={e => setFinChargeNote(e.target.value)}
                className="w-full px-3 py-2 rounded border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                placeholder="结息说明"
              />
            </div>
            <button
              type="button"
              disabled={addFinPaymentMutation.isPending || !finChargeAmount}
              onClick={() => {
                if (!finChargeAmount) return;
                addFinPaymentMutation.mutate({
                  orderId: finChargeModal.order.id,
                  ledgerId,
                  amount: parseFloat(finChargeAmount),
                  payDate: finChargeDate,
                  note: finChargeNote,
                });
              }}
              className="w-full py-3 rounded text-white text-sm font-semibold disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
            >
              {addFinPaymentMutation.isPending ? '提交中...' : '确认记录'}
            </button>
          </div>
        </div>
      )}

      {/* 年化说明弹窗 */}
      {aprInfo && (() => {
        const tradeValue = aprInfo.tradeValue || 0;
        const dailyFee = aprInfo.dailyFee || 0;
        const annualFee = dailyFee * 365;
        const apr = tradeValue > 0 ? (annualFee / tradeValue * 100) : 0;
        const amount = parseFloat(aprInfo.amount || '0');
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center px-6"
            style={{ background: 'rgba(0,0,0,0.45)' }}
            onClick={() => setAprInfo(null)}
          >
            <div
              className="bg-white rounded w-full max-w-sm p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900">年化费率说明</h3>
                <button onClick={() => setAprInfo(null)} className="text-gray-400 text-xl leading-none">×</button>
              </div>
              <p className="text-xs text-gray-500 mb-3">
                订单 <span className="font-mono">{aprInfo.orderNo}</span>（{aprInfo.coin}）的年化费率计算过程：
              </p>
              <div className="space-y-2 text-xs text-gray-700">
                <div className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span className="text-gray-500">下单金额</span>
                  <span className="font-medium">{formatFxEstimate(amount, 'toFixed', 2)} U</span>
                </div>
                <div className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span className="text-gray-500">订单价值{aprInfo.isGift ? '（赠单）' : aprInfo.is5X ? `（5X·×${AF_5X_MULTIPLIER}）` : `（×${orderMultiplier}）`}</span>
                  <span className="font-medium">{formatFxEstimate(tradeValue, 'toFixed', 2)} U</span>
                </div>
                <div className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span className="text-gray-500">{aprInfo.is5X ? '日费率 = 订单价值 × 0.12 ÷ 365' : '日费率 = 订单价值 ÷ 0.75 × 0.12 ÷ 365'}</span>
                  <span className="font-medium">{formatFxEstimate(dailyFee, 'toFixed', 4)} U</span>
                </div>
                <div className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span className="text-gray-500">年化费用 = 日费率 × 365</span>
                  <span className="font-medium">{formatFxEstimate(annualFee, 'toFixed', 2)} U</span>
                </div>
                <div className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span className="text-gray-500">名义年化费率 = 年化费用 ÷ 订单价值</span>
                  <span className="font-bold text-blue-600">{formatFxEstimate(apr, 'toFixed', 2)}%</span>
                </div>
                {aprInfo.is5X ? (
                  <div className="flex justify-between pt-1">
                    <span className="text-gray-700 font-semibold">5X订单不降档 · 权益 100%</span>
                    <span className="font-bold" style={{ color: '#1e40af' }}>{formatFxEstimate((aprInfo.actualApr * 100), 'toFixed', 2)}%</span>
                  </div>
                ) : (
                  <>
                <div className="flex justify-between border-b border-gray-100 pb-1.5">
                  <span className="text-gray-500">权益档位（用户实际拥有资金比例）</span>
                  <span className="font-medium">第{aprInfo.equityTier}档 · {(aprInfo.discountRate * 100).toFixed(2)}%</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-gray-700 font-semibold">实际年化费率 = 名义年化 ÷ 档位比例</span>
                  <span className="font-bold" style={{ color: '#1e40af' }}>{formatFxEstimate((aprInfo.actualApr * 100), 'toFixed', 2)}%</span>
                </div>
                  </>
                )}
              </div>
              <button
                onClick={() => setAprInfo(null)}
                className="mt-4 w-full py-2 rounded text-sm font-medium text-white"
                style={{ background: '#2563eb' }}
              >
                知道了
              </button>
            </div>
          </div>
        );
      })()}

      {/* 只读订单详情弹窗 */}
      {detailOrder && (() => {
        const d = detailOrder;
        const amount = parseFloat(d.amount || '0');
        const statusText = d.feeType === 'settled' ? '已结清' : (d.sellStatus === 'selling' ? '委卖中' : '进行中');
        const feeStartAt = getAfManagementFeeStartAt(d);
        const Row = ({ k, v, color }: { k: string; v: any; color?: string }) => (
          <div className="flex justify-between border-b border-gray-100 py-2 text-xs">
            <span className="text-gray-500">{k}</span>
            <span className="font-medium" style={color ? { color } : undefined}>{v}</span>
          </div>
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setDetailOrder(null)}>
            <div className="bg-white rounded w-full max-w-sm p-5 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-gray-900">订单详情</h3>
                <button onClick={() => setDetailOrder(null)} className="text-gray-400 text-xl leading-none">×</button>
              </div>
              <div className="space-y-0">
                <Row k="订单编号" v={<span className="font-mono">{d.orderNo}</span>} />
                <Row k="用户" v={d._nickname} />
                <Row k="类型" v={d.isGift ? '赠单' : d.is5X ? '5X' : '正单'} />
                <Row k="状态" v={statusText} />
                <Row k="币种" v={d.coin || '-'} />
                <Row k="下单金额" v={`${formatFxEstimate(amount, 'toFixed', 2)} U`} />
                <Row k="订单价值" v={`${formatFxEstimate((d.tradeValue || 0), 'toFixed', 2)} U`} />
                <Row k="权益档位" v={d.is5X ? '不降档 · 100%' : `第${d.equityTier}档 · ${formatFxEstimate((d.discountRate * 100), 'toFixed', 2)}%`} />
                {(d.isAdvanced || d.advancedOrderId || !feeStartAt) && <Row k="成交日起计费" v={feeStartAt ? new Date(feeStartAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '成交时间待核对'} />}
                <Row k="持有天数" v={`${d.holdDays} 天`} />
                <Row k="日费率" v={`${formatFxEstimate(d.dailyFee, 'toFixed', 4)} U`} />
                <Row k="累计管理费" v={`${formatFxEstimate(d.totalFee, 'toFixed', 2)} U`} />
                <Row k="名义年化" v={`${formatFxEstimate((d.nominalApr * 100), 'toFixed', 2)}%`} color="#2563eb" />
                <Row k="实际年化" v={`${formatFxEstimate((d.actualApr * 100), 'toFixed', 2)}%`} color="#1e40af" />
              </div>
              <button onClick={() => setDetailOrder(null)} className="mt-4 w-full py-2 rounded text-sm font-medium text-white" style={{ background: '#2563eb' }}>关闭</button>
            </div>
          </div>
        );
      })()}

      {/* 融资付息订单详情弹窗 —— 复用 FunderOrderCardV2Silver 快照 */}
      {finDetailOrder && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto py-8 px-3" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={() => setFinDetailOrder(null)}>
          <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end mb-2">
              <button onClick={() => setFinDetailOrder(null)} className="text-white text-2xl leading-none opacity-70">×</button>
            </div>
            <FunderOrderCard
              order={finDetailOrder}
              livePrices={{}}
              priceDirection={{}}
              currentUser={null}
              membersData={[]}
              ledgerId={ledgerId}
              isAdmin={false}
              previewMode={true}
            />
          </div>
        </div>
      )}

      {/* 谷底增稠订单详情弹窗 */}
      {gjDetailOrder && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto py-8 px-3" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={() => setGjDetailOrder(null)}>
          <div className="bg-white rounded-2xl w-full shadow-2xl overflow-hidden" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3" style={{ background: '#FFF7ED', borderBottom: '1px solid #FED7AA' }}>
              <div className="font-semibold text-gray-800 text-base">谷底增笹订单详情</div>
              <button type="button" onClick={() => setGjDetailOrder(null)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <GdOrderDetail order={gjDetailOrder} timeStr={gjDetailOrder?.createdAt ? new Date(gjDetailOrder.createdAt).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''} ledgerId={ledgerId} viewAsUserId={gjDetailOrder?.userId || undefined} orderMultiplier={orderMultiplier} />
          </div>
        </div>
      )}

      {/* 谷底增稠管理费弹窗 */}
      {collectModal && (() => {
        const { order, totalFee, prepaidFee } = collectModal;
        const remaining = Math.max(0, totalFee - prepaidFee);
        // 计费说明数据
        const feeStartAt = getAfManagementFeeStartAt(order);
        const startDateStr = feeStartAt ? new Date(feeStartAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-') : '成交时间待核对';
        const todayStr = new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
        const holdDays = feeStartAt ? (order.holdDays ?? 1) : 0;
        const dailyFee = order.dailyFee || 0;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={() => setCollectModal(null)}>
            <div className="bg-white rounded w-full max-w-sm p-5" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-gray-900">谷底增稠管理费</h3>
                <button onClick={() => setCollectModal(null)} className="text-gray-400 text-xl">×</button>
              </div>
              <div className="mb-4 bg-gray-50 rounded p-3 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">订单</span>
                  <span className="font-medium font-mono">{order.orderNo || `${order.coin} #${order.id}`}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">累计管理费</span>
                  <span className="font-bold text-gray-800">{formatFxEstimate(totalFee, 'toFixed', 2)} U</span>
                </div>
                <div className="text-[10px] text-gray-400 leading-relaxed">
                  {(order.isAdvanced || order.advancedOrderId) && '成交日起计费：'}
                  {startDateStr} → {todayStr}，共 {holdDays} 天，{formatFxEstimate(dailyFee, 'toFixed', 2)} U/天
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">已付管理费</span>
                  <span className="font-bold text-green-600">{prepaidFee.toFixed(2)} U</span>
                </div>
                <div className="flex justify-between text-xs border-t border-gray-200 pt-1.5">
                  <span className="text-gray-500">待付管理费</span>
                  <span className="font-bold text-orange-500">{formatFxEstimate(remaining, 'toFixed', 2)} U</span>
                </div>
              </div>
              {/* 历史扣除记录 */}
              {prepaidLogsData?.logs && prepaidLogsData.logs.length > 0 && (
                <div className="mb-4">
                  <div className="text-xs font-semibold text-gray-500 mb-1.5">历史扣除记录</div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {prepaidLogsData.logs.map((log: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-xs bg-gray-50 rounded px-2.5 py-1.5">
                        <div className="flex flex-col">
                          <span className="text-gray-400 text-[10px]">{log.createdAt?.slice(0, 16) || '-'}</span>
                          {log.note && <span className="text-gray-500">{log.note}</span>}
                        </div>
                        <span className="font-bold text-green-600">-{formatFxEstimate(log.amount, 'toFixed', 2)} U</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="mb-3">
                <label className="text-xs text-gray-500 mb-1 block">本次收取金额 (U)</label>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  max={remaining}
                  value={collectAmount}
                  onChange={e => setCollectAmount(e.target.value)}
                  className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:border-orange-400"
                  placeholder="输入金额"
                />
              </div>
              <div className="mb-4">
                <label className="text-xs text-gray-500 mb-1 block">备注（可选）</label>
                <input
                  type="text"
                  value={collectNote}
                  onChange={e => setCollectNote(e.target.value)}
                  className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:border-orange-400"
                  placeholder="如：6月份管理费"
                />
              </div>
              <div className="flex gap-2">
                <button onClick={() => setCollectModal(null)} className="flex-1 py-2.5 rounded text-sm text-gray-500 bg-gray-100">取消</button>
                <button
                  disabled={collectLoading || !collectAmount || parseFloat(collectAmount) <= 0}
                  onClick={async () => {
                    const amt = parseFloat(collectAmount);
                    if (isNaN(amt) || amt <= 0) return;
                    setCollectLoading(true);
                    try {
                      await collectMutation.mutateAsync({
                        ledgerId,
                        orderId: order.id,
                        amount: amt,
                        note: collectNote || undefined,
                      });
                      await utils.ledger.afAdminGetOrders.invalidate({ ledgerId });
                      await refetchPrepaidLogs();
                      setCollectAmount('');
                      setCollectNote('');
                      alert(`征收成功！已从用户余额扣除 ${amt.toFixed(2)} U`);
                    } catch (e: any) {
                      alert('征收失败：' + (e.message || '未知错误'));
                    } finally {
                      setCollectLoading(false);
                    }
                  }}
                  className="flex-1 py-2.5 rounded text-sm font-bold text-white bg-orange-500 disabled:opacity-50"
                >{collectLoading ? '处理中...' : '确认征收'}</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

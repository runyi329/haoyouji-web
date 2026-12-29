import { finitePositive, getUsdtCnyRate, getUsdCnyRate, getUsdtCnyRateFromPrices, getOrderUsdtCnyRate, resolveUsdtCnyPaymentRate, formatFxEstimate } from '@shared/usdt-cny-display';
import { funderNoteScope, resolveSavedFunderNote, selectFunderNotesForScope } from "@/lib/funder-note-scope";
import { createFunderDisplayFormatter, getFunderUnknownEstimateText, selectFunderHistoricalDisplay, isFunderSettledStatus, readFunderHistoricalNumber, readFunderHistoricalOptionQuote, hasValidFunderHistoricalGreeks, getFunderRegisteredPaidDisplay, getFunderRegisteredCommissionDisplay, getFunderRegisteredCurrencyUnit } from '@shared/funder-settled-display';
import { getFunderSettlementDraftError, readFunderSettlementOptionMarkInput } from '@shared/funder-settlement-input';
import { readLedgerTagHoldingValue } from '@/lib/ledgerTagHoldingValue';
import { selectFunderWalletCollateralDisplay } from '@shared/funder-wallet-collateral-display';
import { CRYPTO_ASSET_CODES } from '@shared/crypto-asset-catalog';
import { AI_WALLET_ASSET_COLORS, AI_WALLET_SECURITIES_AND_COMMODITIES_ASSETS } from '@shared/ai-wallet-assets';
import { getWalletCollateralDraftError, getWalletCollateralMaximum } from '@shared/funder-wallet-collateral-input';
import { FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS, resolveFunderProfitShareCommissionShare } from '@shared/funder-joint-segments';
import type { Ledger37OrderReferenceScope } from '@shared/ledger37-order-reference';
import type { FunderOnchainProofDraft } from '@shared/funder-onchain-proof';
// ===== FunderOrderCard 共享组件 =====
// @refresh reset
// 此文件由 FunderManagement.tsx 抽取，前后端统一使用此组件
// 禁止在此文件外重复定义 FunderOrderCard 组件
// @since FV0245（2026-06-25）之后的新订单使用此组件
import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";

// ===== 两栏排版：管理员开单时决定每个字段在左栏还是右栏、排第几；用户端只按结果展示。 =====
export type FunderFieldLayoutKey = string;
export const FUNDER_DEFAULT_LAYOUT: { left: FunderFieldLayoutKey[]; right: FunderFieldLayoutKey[] } = {
  left: ['optDirection', 'optExpiry', 'optRemaining', 'optStrike', 'buyPrice', 'buyValue', 'openPrice', 'todayPrice', 'floatPnl', 'buyDate', 'holdDuration', 'orderNo', 'tradingAccount', 'brokerName', 'brokerAccount'],
  right: ['accruedInterest', 'paidInterest', 'interestBase', 'interestStartDate', 'interestDuration', 'interestPaymentType', 'collateralCoin', 'collateralValue', 'collateral', 'registeredCommission'],
};
// 各资产类型可参与排版的字段及标签（编辑器展示用）。
export const FUNDER_LAYOUT_FIELDS: Record<'crypto' | 'crypto_option' | 'stock', Record<string, string>> = {
  crypto_option: { optDirection: '方向', optExpiry: '到期日', optRemaining: '剩余时间', optStrike: '行权价', buyPrice: '权利金', buyValue: '买入价值', todayPrice: '期权价格', floatPnl: '浮动盈亏', registeredCommission: '已登记分成', buyDate: '开仓时间', holdDuration: '持有时长', orderNo: '订单编号', tradingAccount: '交易账户', accruedInterest: '待结利息', paidInterest: '已结利息', interestBase: '计息基数', interestStartDate: '计息日期', interestDuration: '计息时长', interestPaymentType: '付息方式', collateralCoin: '担保货币', collateralValue: '担保价值', collateral: '担保缺口' },
  stock: { floatPnl: '浮动盈亏', registeredCommission: '已登记分成', buyDate: '开仓时间', holdDuration: '持有时长', orderNo: '订单编号', tradingAccount: '交易账户', brokerName: '证券公司', brokerAccount: '证券账号', accruedInterest: '待结利息', paidInterest: '已结利息', interestBase: '计息基数', interestStartDate: '计息日期', interestDuration: '计息时长', interestPaymentType: '付息方式', collateralCoin: '担保货币', collateralValue: '担保价值', collateral: '担保缺口' },
  crypto: { buyPrice: '买入币价', buyValue: '买入价值', openPrice: '开仓币价', todayPrice: '当前币价', floatPnl: '浮动盈亏', registeredCommission: '已登记分成', buyDate: '开仓时间', holdDuration: '持有时长', orderNo: '订单编号', tradingAccount: '交易账户', accruedInterest: '待结利息', paidInterest: '已结利息', interestBase: '计息基数', interestStartDate: '计息日期', interestDuration: '计息时长', interestPaymentType: '付息方式', collateralCoin: '担保货币', collateralValue: '担保价值', collateral: '担保缺口' },
};
export function parseFunderFieldOrder(raw: unknown): string[] | null {
  if (typeof raw !== 'string') return null;
  try { const arr = JSON.parse(raw); return Array.isArray(arr) ? arr.map(String) : null; } catch { return null; }
}
export type FunderFieldZone = 'left' | 'right' | 'lower';
export function resolveFunderFieldLayout(dc: Record<string, any> | null | undefined, assetType?: string): { left: string[]; right: string[]; lower: string[] } {
  const lower = parseFunderFieldOrder(dc?.rightLowerOrder) ?? [];
  const left = (parseFunderFieldOrder(dc?.leftOrder) ?? FUNDER_DEFAULT_LAYOUT.left).filter(k => !lower.includes(k));
  const right = (parseFunderFieldOrder(dc?.rightOrder) ?? FUNDER_DEFAULT_LAYOUT.right).filter(k => !left.includes(k) && !lower.includes(k));
  const resolvedLeft = left.filter(k => !right.includes(k) && !lower.includes(k));
  // 旧单已保存的排版不含后来新增的字段：按默认左栏位置自动补入，管理员仍可再调整。
  const labels = assetType ? FUNDER_LAYOUT_FIELDS[assetType as 'crypto' | 'crypto_option' | 'stock'] : null;
  if (labels) {
    const present = new Set([...resolvedLeft, ...right, ...lower]);
    const missing = FUNDER_DEFAULT_LAYOUT.left.filter(k => !present.has(k) && Object.prototype.hasOwnProperty.call(labels, k));
    for (const k of missing) {
      const prevIdx = FUNDER_DEFAULT_LAYOUT.left.indexOf(k) - 1;
      let insertAt = resolvedLeft.length;
      for (let i = prevIdx; i >= 0; i--) {
        const j = resolvedLeft.indexOf(FUNDER_DEFAULT_LAYOUT.left[i]);
        if (j >= 0) { insertAt = j + 1; break; }
      }
      resolvedLeft.splice(insertAt, 0, k);
    }
  }
  return { left: resolvedLeft, right, lower };
}
type FunderFieldSlotContextValue = { left: HTMLElement | null; right: HTMLElement | null; lower: HTMLElement | null; colOf: (k: string) => FunderFieldZone; orderOf: (k: string) => number };
const FunderFieldSlotContext = React.createContext<FunderFieldSlotContextValue | null>(null);
function FunderFieldSlot({ fieldKey, from, children }: { fieldKey: string; from: 'left' | 'right'; children: React.ReactNode }) {
  const ctx = React.useContext(FunderFieldSlotContext);
  if (children === false || children === null || children === undefined || children === '') return null;
  if (!ctx) return <>{children}</>;
  const col = ctx.colOf(fieldKey);
  const order = ctx.orderOf(fieldKey);
  // 统一 text-xs：字段从左栏移到右栏（或反向）后字号保持一致。
  if (col === from) return <div className="text-xs" style={{ order }}>{children}</div>;
  const target = col === 'left' ? ctx.left : col === 'right' ? ctx.right : ctx.lower;
  if (!target) return null;
  return createPortal(<div className="text-xs" style={{ order }}>{children}</div>, target);
}
import { useOptionGreeks } from "@/hooks/useOptionGreeks";
import { QuoteRefreshDot } from "@/components/QuoteRefreshDot";
import { FunderOnchainProofView } from "@/components/FunderOnchainProof";
import { trpc } from "@/lib/trpc";
import { ChevronLeft, ChevronDown, Plus, Pencil, Trash2, User, TrendingUp, ChevronLeft as CalLeft, ChevronRight as CalRight, Users2, X, Copy, Link2 } from "lucide-react";
import { toast } from "sonner";
import { formatFunderAnnualRate } from "@/lib/funderAnnualRate";
import { calculateFunderInterestDays, formatFunderPendingInterest as formatOriginalFunderPendingInterest, getFunderJointSegmentDisplayOrder, resolveFunderInterestEndDate, usesFunderContractInterestPrepayment, type FunderJointSegmentDisplayOrderMode } from "@shared/funder-interest-period";
import { FinancedOptionPnlDisclosure } from "@/components/FinancedOptionPnlDisclosure";
import {
  getTagMarginStockMarketValue,
  getTagMarginStockRecords,
  getTagMarginStockSymbols,
  parseTagMarginRecords,
} from "@shared/tag-margin-assets";

// 这些组件只在用户主动下载图片或打开37号明细时才需要，不能拖慢整张订单列表的首次解析。
const OrderCardImageDownload = React.lazy(async () => {
  const module = await import("@/components/OrderCardImageDownload");
  return { default: module.OrderCardImageDownload };
});
const RightMarginDetail = React.lazy(async () => {
  const module = await import("@/components/RightMarginDetail");
  return { default: module.RightMarginDetail };
});
const RightInterestDetail = React.lazy(async () => {
  const module = await import("@/components/RightInterestDetail");
  return { default: module.RightInterestDetail };
});

// 以 SVG viewBox 的中心放置文本；无论父圆标缩放到何种尺寸，37 都保持几何居中。
function Linked37BadgeText() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="pointer-events-none absolute inset-0 h-full w-full">
      <text x="12" y="12" textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="700" letterSpacing="-0.65" fill="currentColor">37</text>
    </svg>
  );
}

// 所有说明类 ! / ? 与 37 标记使用同一套可缩放的中心定位，避免字体基线造成偏移。
function HelpMarkerText({ symbol }: { symbol: '!' | '?' }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="pointer-events-none absolute inset-0 h-full w-full">
      <text x="12" y="12" textAnchor="middle" dominantBaseline="central" fontSize="14" fontWeight="700" fill="currentColor">{symbol}</text>
    </svg>
  );
}

// 说明标记保持可辨识的蓝色字形，但使用很浅的底色，避免在订单数值之间抢占视觉焦点。
const SOFT_BLUE_INDICATOR_STYLE = {
  backgroundColor: '#EFF6FF',
  color: '#2563EB',
  border: '1px solid #DBEAFE',
} as const;

// 复用 AfRechargeManage 的只读刷新约定：保存结果与缓存刷新结果分离，绝不重放资金 mutation。
// 钱包是全局口径，失效真实 query family，覆盖本人/viewAs、分页及37/52入口的缓存。
export async function refreshFunderSettlementQueries(utils: any, ledgerId: number, orderId: number): Promise<void> {
  const options = { cancelRefetch: true, throwOnError: true };
  const ledgerReads = ['funderGetAssetOrders', 'funderAdminGetOrderViews', 'financeGetOrders', 'funderGetSharedCollateralPool'];
  const walletReads = [
    'getMultiAssetBalances', 'getMultiAssetHistory', 'getBalance', 'getUsdtBalanceSummary',
    'getCnyBalance', 'getCnyBalanceSummary', 'getCnyHistory', 'getCnyHistoryPage',
    'getMyManualBalances', 'getBalanceHistory', 'getMyOrders', 'getMyWithdrawHistory',
    'getMembersBalance', 'getMembersBalanceSummary', 'adminGetAllUsersCnyBalance', 'adminGetUserCnyHistory',
  ];
  const adminReads = ['walletSnapshot', 'walletHistory', 'walletGlobalHistory', 'walletBalanceTrend',
    'multiAssetWalletHistory', 'multiAssetWalletHistoryPage', 'walletManualFreezeState', 'list'];
  const reads: Array<() => Promise<unknown>> = [
    ...ledgerReads.map(key => () => utils.ledger[key].invalidate({ ledgerId }, undefined, options)),
    () => utils.ledger.funderGetOrderParticipants.invalidate({ ledgerId, orderId }, undefined, options),
    () => utils.ledger.financeGetOrderLogs.invalidate({ ledgerId, orderId }, undefined, options),
  ];
  if (ledgerId === 52) reads.push(
    () => utils.ledger.funderGetOrderWalletCollateralContributors.invalidate({ ledgerId, orderId }, undefined, options),
    () => utils.ledger.funderGetWalletCollateralBalances.invalidate({ ledgerId }, undefined, options),
    () => utils.ledger.afGetMyRechargeHistory.invalidate(undefined, undefined, options),
    ...walletReads.map(key => () => utils.recharge[key].invalidate(undefined, undefined, options)),
    ...adminReads.map(key => () => utils.adminUser[key].invalidate(undefined, undefined, options)),
  );
  const results = await Promise.allSettled(reads.map(read => Promise.resolve().then(read)));
  if (results.some(result => result.status === 'rejected')) {
    toast.warning('结清记录已保存，部分订单、冻结余额或流水刷新失败；请更新页面核对，不要重复结清');
  }
}

// 统一静态币种选项；BTC/ETH 优先。目录可选不等于已取得行情，报价仅按实际需求获取。
export const COIN_OPTIONS = [...CRYPTO_ASSET_CODES, 'USDT', 'CNY', ...AI_WALLET_SECURITIES_AND_COMMODITIES_ASSETS] as const;
export type CoinType = typeof COIN_OPTIONS[number];

// 期权权利金显示精度：U / 人民币本位保留两位小数，BTC、ETH 等币本位保留四位小数。
// 仅影响前端显示，不改变保存值与任何计算。
export function getOptionPremiumDisplayDecimals(denomination: unknown): 2 | 4 {
  const code = String(denomination ?? '').trim().toUpperCase();
  if (['USDT', 'U', 'USD', 'CNY', 'RMB', 'YUAN', '元', '¥'].includes(code)) return 2;
  return 4;
}

export function formatOptionPremium(value: unknown, denomination: unknown): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(getOptionPremiumDisplayDecimals(denomination)) : '--';
}

// 担保说明中的币种数量与全局钱包保持同一显示规则：USDT/人民币两位，
// 但绝对值达到五位数时不显示小数，避免移动端拥挤或换行；其余数字资产
// 按数量级保留 2/4/6/8 位。仅影响显示，绝不改变担保数量或估值。
function formatWalletStyleAssetAmount(assetCode: unknown, value: unknown): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value ?? '');
  const code = String(assetCode || '').trim().toUpperCase();
  const absoluteAmount = Math.abs(amount);
  const hideFraction = absoluteAmount >= 10_000;
  const maximumFractionDigits = hideFraction
    ? 0
    : ['USDT', 'CNY'].includes(code)
      ? 2
    : absoluteAmount >= 1_000
      ? 2
      : absoluteAmount >= 1
        ? 4
        : absoluteAmount >= 0.01
          ? 6
          : 8;
  return amount.toLocaleString('zh-CN', {
    minimumFractionDigits: hideFraction ? 0 : ['USDT', 'CNY'].includes(code) ? 2 : 0,
    maximumFractionDigits,
  });
}

// 仅担保说明弹窗使用：金额四舍五入显示整数，不将展示值回写或参与计算。
export function formatFunderCollateralPopupAmount(value: unknown): string {
  if (value === null || value === undefined || String(value).trim() === '' || typeof value === 'boolean') return '--';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '--';
  const roundedAbsolute = Math.abs(amount).toFixed(0);
  return amount < 0 && roundedAbsolute !== '0' ? `-${roundedAbsolute}` : roundedAbsolute;
}

export function formatFunderCollateralPopupQuantity(coin: unknown, quantity: unknown): string {
  return String(coin || '').trim().toUpperCase() === 'USDT'
    ? formatFunderCollateralPopupAmount(quantity)
    : formatWalletStyleAssetAmount(coin, quantity);
}

export function FunderCollateralAssetTypeBadge({ assetType }: { assetType: unknown }) {
  const label = assetType === 'crypto_option' ? '期' : assetType === 'stock' ? '股' : '币';
  const backgroundColor = assetType === 'crypto_option' ? '#7C3AED' : assetType === 'stock' ? '#D97706' : '#059669';
  return <span className="ml-1.5 inline-flex items-center rounded-sm px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" style={{ backgroundColor }}>{label}</span>;
}

const funderPopupClockFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export function FunderCollateralPopupLiveClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return <time dateTime={new Date(now).toISOString()} title="北京时间，非行情或担保数据更新时间" className="ml-auto shrink-0 whitespace-nowrap font-mono text-[10px] font-normal tabular-nums text-slate-400">{funderPopupClockFormatter.format(now)}</time>;
}

export function FunderSharedCollateralSectionHeading() {
  return <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-semibold" style={{ color: '#374151' }}>
    <span>④ 共享担保物汇总</span>
    <FunderCollateralPopupLiveClock />
  </div>;
}

export function FunderSharedHoldingSectionHeading() {
  const [open, setOpen] = useState(false);
  return <>
    <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-semibold" style={{ color: '#374151' }}>
      <span>③ 各共享成员持仓差额</span>
      <button type="button" onClick={() => setOpen(value => !value)} aria-label="查看持仓差额计算口径" aria-expanded={open} className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[10px] font-bold leading-none text-blue-600">?</button>
      <FunderCollateralPopupLiveClock />
    </div>
    {open && <div className="mb-2 space-y-1 rounded-md bg-blue-50/60 px-2 py-1.5 text-[10px] leading-4 text-slate-500">
      <div>担保差值：−买入价值 − 待结利息 + 已结利息。</div>
      <div>担保＋浮盈：浮动盈亏 − 待结利息 + 已结利息。</div>
      <div>除息：本项固定为0，利息不计入；真实担保物在第④项汇总。</div>
      <div>以各订单保存的口径和最终缺口为准；本项不含担保物。</div>
    </div>}
  </>;
}

export function FunderSharedCollateralCalculationNotes() {
  return <div className="mt-3 space-y-1.5 rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-[10px] leading-4 text-gray-500">
    <div className="text-[11px] font-semibold text-gray-700">计算说明</div>
    <div><strong>① 总计担保缺口</strong> = ③ 共享成员持仓差额合计 + ④ 共享担保物合计；正数表示有余量，负数表示需补充担保。</div>
    <div><strong>② 保证金比例</strong> = 总计担保缺口 ÷ 上方列出的风险基准 × 100%；基准依各订单保存口径确定。</div>
    <div><strong>③ 持仓差额</strong>：担保差值按“−买入价值 − 待结利息 + 已结利息”；担保＋浮盈按“浮盈亏 − 待结利息 + 已结利息”。此项不重复加入担保物。</div>
    <div><strong>④ 担保物</strong>：仅汇总参加共享的真实担保物，每笔只计一次。</div>
    <div><strong>⑤ 非共享订单</strong>独立计算，列表及其合计均不计入①共享总额。“持仓全额”和“初始本金”也按各自口径独立计算，不加入共享合计。</div>
    <div><strong>除息</strong>表示币本位担保：订单盈亏与正负利息在③中均为0；真实担保物仍计入④。不是删除或扣款记录。</div>
    <div><strong>标签与数量</strong>：期＝期权、币＝数字币、股＝股票；期权数量取实际张数，币种取对应标的。USDT／u显示为四舍五入整数，计算与比例仍使用原始精度。</div>
  </div>;
}

export function findFunderCollateralPopupSourceOrder(poolInfo: any, summary: any): any {
  const memberKey = String(summary?.memberKey || `${Number(summary?.orderId ?? summary?.id)}:${String(summary?.jointSegmentId || '__primary__')}`);
  const sources = [
    ...(Array.isArray(poolInfo?.sharedOrderCardSources) ? poolInfo.sharedOrderCardSources : []),
    ...(Array.isArray(poolInfo?.nonSharedOrderCardSources) ? poolInfo.nonSharedOrderCardSources : []),
  ];
  return sources.find((source: any) => String(source._sharedPoolMemberKey || `${Number(source.id)}:${String(source._sharedPoolSegmentId || '__primary__')}`) === memberKey);
}

// 仅展示订单/该段实际数量。期权优先用 buyQty 张数，绝不以权利金或买入价推算。
export function getFunderOrderAssetQuantityLabel(order: any, sourceOrder?: any): string {
  const source = sourceOrder ?? order?.sourceOrder ?? order;
  const parseOptionInfo = (value: unknown): any => {
    try {
      const parsed = typeof value === 'string' ? JSON.parse(value) : value;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch { return null; }
  };
  const isOption = (order?.assetType ?? order?.asset_type ?? source?.asset_type) === 'crypto_option';
  const optionInfo = isOption ? (parseOptionInfo(source?.option_info) ?? parseOptionInfo(order?.option_info)) : null;
  const coin = String(optionInfo?.coin || order?.coin || source?.coin || '').trim().toUpperCase();
  const candidates = isOption
    ? [optionInfo?.buyQty, source?.buy_quantity, order?.quantity, order?.buy_quantity]
    : [order?.quantity, order?.buy_quantity, order?.buyQuantity, source?.buy_quantity];
  const quantity = candidates.find(value => value !== null && value !== undefined
    && String(value).trim() !== '' && Number.isFinite(Number(value)));
  const quantityLabel = quantity !== undefined ? formatFunderCollateralPopupQuantity(coin, quantity) : '--';
  return coin ? `${coin} × ${quantityLabel}` : '--';
}

/**
 * 左栏主卡的浮动盈亏：六位数及以上不显示小数，避免移动端数值拥挤或换行。
 * 仅改变可见文本；担保、风险敞口和所有内部计算继续使用完整精度。
 */
function formatFunderFloatingPnlForDisplay(
  value: number,
  keepTwoDecimalsBelowThreshold = false
): string {
  const hideFraction = Math.abs(value) >= 100_000;
  return formatFxEstimate(value, 'toLocaleString', undefined, {
    minimumFractionDigits: hideFraction
      ? 0
      : keepTwoDecimalsBelowThreshold
        ? 2
        : 0,
    maximumFractionDigits: hideFraction ? 0 : 2,
  });
}

/**
 * 担保缺口显示专用：绝对值达到六位数时不再显示小数，避免手机端长数字挤压或换行。
 * 只影响 UI 文案，不改变任何金额、计算或保存值；人民币沿用原先整数显示。
 */
export function formatFunderCollateralGap(value: unknown, currency: 'U' | 'CNY' = 'U'): string {
  if (value === null || value === undefined || String(value).trim() === '' || typeof value === 'boolean') return '--';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '--';
  const fractionDigits = currency === 'CNY' || Math.abs(amount) >= 100_000 ? 0 : 2;
  return amount.toLocaleString('zh-CN', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/**
 * 本金状态只影响标题；担保缺口先读取单独保存的公式。
 * 未保存该字段的历史订单，继续以原“本金已借出”状态作为回退，避免历史数据跳变。
 */
export function getFunderCollateralRiskFormulaForDisplay(order: any): 'principal_coverage' | 'floating_pnl' | 'full_value' | 'initial_principal' | 'coin_native_collateral' {
  const rawPrincipalLentOut = order?.principal_lent_out === 1 || order?.principal_lent_out === true;
  try {
    const rawConfig = order?.display_config;
    const config = rawConfig ? (typeof rawConfig === 'string' ? JSON.parse(rawConfig) : rawConfig) : {};
    const selected = String(config?.collateralRiskFormula || '').trim().toLowerCase();
    const assetType = String(order?.asset_type || order?.assetType || 'crypto').trim().toLowerCase();
    const sourceLedgerId = Number(order?.ledger_id ?? order?.ledgerId ?? 52);
    if (selected === 'coin_native_collateral' && sourceLedgerId === 52 && assetType === 'crypto') return selected;
    return selected === 'principal_coverage'
      || selected === 'floating_pnl'
      || selected === 'full_value'
      || selected === 'initial_principal'
      ? selected
      : rawPrincipalLentOut
        ? 'principal_coverage'
        : 'floating_pnl';
  } catch {
    return rawPrincipalLentOut ? 'principal_coverage' : 'floating_pnl';
  }
}
export const STATUS_OPTIONS = [
  { value: 'active', label: '持有中' },
  { value: 'settled', label: '已结算' },
  { value: 'cancelled', label: '已取消' },
];

export const INTEREST_PAYMENT_OPTIONS = [
  { value: 'profit_post', label: '盈利后付' },
  { value: 'daily_post', label: '日付' },
  { value: 'monthly_pre', label: '月付先付' },
  { value: 'monthly_post', label: '月付后付' },
  { value: 'semi_pre', label: '半年付先付' },
  { value: 'semi_post', label: '半年付后付' },
  { value: 'annual_pre', label: '年付先付' },
  { value: 'annual_post', label: '年付后付' },
  { value: 'end_post', label: '结束后付' },
];

export const COIN_COLORS: Record<CoinType, string> = {
  ...AI_WALLET_ASSET_COLORS,
  BTC: '#F7931A',
  ETH: '#627EEA',
  SOL: '#9945FF',
  BNB: '#F3BA2F',
  HYPE: '#5C6BC0',
  TRUMP: '#D71920',
  PENGU: '#66C5E0',
  XPL: '#6B5CFF',
  WLFI: '#1F2937',
  AVAX: '#E84142',
  DOGE: '#C2A633',
  XLM: '#14B8A6',
  TIA: '#7C3AED',
  EIGEN: '#8B5CF6',
  FET: '#1A73E8',
  ADA: '#0033AD',
  ZRO: '#111111',
  WLD: '#111111',
  LINK: '#2A5ADA',
  POL: '#8247E5',
  CRV: '#406C9A',
  PEPE: '#479F53',
  B2: '#F59E0B',
  USDT: '#26A17B',
  CNY: '#DE2910',
  MSTR: '#F7931A',
  COIN: '#1652F0',
  AAOI: '#6D28D9',
  HOOD: '#00C805',
  SLV: '#8B95A5',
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
  PLUME: '#7B5EA7',
  SEI: '#9C1FFF',
  ASTER: '#00D4AA',
  SUI: '#4DA2FF',
  AAVE: '#B6509E',
  ONDO: '#1A1A2E',
  LDO: '#F68B1E',
  ENA: '#00C4B4',
  ARKM: '#FF6B00',
  UNI: '#FF007A',
  BZ: '#8B4513',
  TAO: '#111827',
  PENDLE: '#2563EB',
  NEAR: '#00A67D',
  INJ: '#0096FF',
  STRK: '#EC796B',
};

// 获取北京时间（UTC+8）今天，返回 YYYY-MM-DD
export function getBeijingToday(): string {
  const now = new Date();
  // 当前 UTC 毫秒 + 8小时，取 UTC 各部件即为北京时间
  const beijing = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const y = beijing.getUTCFullYear();
  const m = String(beijing.getUTCMonth() + 1).padStart(2, '0');
  const d = String(beijing.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 日期格式化：YYYY-MM-DD → YY.MM.DD（如 2026-07-06 → 26.07.06）
export function fmtDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '--';
  const s = String(dateStr).slice(0, 10); // 取 YYYY-MM-DD 部分
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  return `${parts[0].slice(2)}.${parts[1]}.${parts[2]}`;
}

// 股票盘尾价的业务日期是交易日，不应以浏览器时区重新解析；直接转成中文年月日显示。
function formatChineseStockPriceDate(dateStr: string | null | undefined): string {
  const text = String(dateStr || '').trim();
  const matched = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return matched ? `${matched[1]}年${Number(matched[2])}月${Number(matched[3])}日` : (text || '选股时');
}

function formatChineseStockQuoteTimestamp(value: string | null | undefined): string {
  if (!value) return '待首次报价';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '待首次报价';
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(date).reduce<Record<string, string>>((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute}:${parts.second}`;
}

function getAshareMarketStatus(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).reduce<Record<string, string>>((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return '休盘中';
  const minutes = Number(parts.hour || 0) * 60 + Number(parts.minute || 0);
  const isOpen = (minutes >= 9 * 60 + 30 && minutes <= 11 * 60 + 30)
    || (minutes >= 13 * 60 && minutes <= 15 * 60);
  return isOpen ? '开盘中' : '休盘中';
}

// 已结订单统一按北京时间显示结清时分秒，供卡片模式和订单模式共用。
export function formatSettledTimestamp(settledAt?: string | Date | null): string {
  if (!settledAt) return '';
  const date = new Date(settledAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).replace(/\//g, '.');
}

// 简单日历选择器组件
export function DatePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // 初始视图月份：优先跟随已选值，否则定位北京时间当月
  const initBase = value ? value : getBeijingToday();
  const [initY, initM] = initBase.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState((initM || 1) - 1); // 0-indexed

  const selected = value ? new Date(value + 'T00:00:00') : null;

  const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const monthNames = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const handleDay = (d: number) => {
    const mm = String(viewMonth + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    onChange(`${viewYear}-${mm}-${dd}`);
  };

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isSelected = (d: number) => {
    if (!selected) return false;
    return selected.getFullYear() === viewYear && selected.getMonth() === viewMonth && selected.getDate() === d;
  };

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden" style={{ backgroundColor: '#FAFBFF' }}>
      {/* 月份导航 */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
        <button onClick={prevMonth} className="p-1 rounded-lg hover:bg-gray-100">
          <CalLeft className="w-4 h-4 text-gray-400" />
        </button>
        <span className="text-sm font-semibold" style={{ color: '#1A2340' }}>
          {viewYear}年 {monthNames[viewMonth]}
        </span>
        <button onClick={nextMonth} className="p-1 rounded-lg hover:bg-gray-100">
          <CalRight className="w-4 h-4 text-gray-400" />
        </button>
      </div>
      {/* 星期头 */}
      <div className="grid grid-cols-7 text-center py-1">
        {['日', '一', '二', '三', '四', '五', '六'].map(d => (
          <div key={d} className="text-[10px] text-gray-400 py-0.5">{d}</div>
        ))}
      </div>
      {/* 日期格子 */}
      <div className="grid grid-cols-7 text-center pb-2 px-1">
        {cells.map((d, i) => (
          <div key={i} className="py-0.5">
            {d !== null ? (
              <button
                onClick={() => handleDay(d)}
                className="w-7 h-7 mx-auto flex items-center justify-center rounded-full text-xs font-medium"
                style={isSelected(d)
                  ? { background: 'linear-gradient(135deg, #1A56DB, #3B82F6)', color: '#fff' }
                  : { color: '#374151' }}
              >
                {d}
              </button>
            ) : <div className="w-7 h-7" />}
          </div>
        ))}
      </div>
      {/* 已选日期显示 */}
      {value && (
        <div className="px-3 pb-2 text-center text-xs text-blue-500 font-medium">
          已选：{value}
        </div>
      )}
    </div>
  );
}

// ===== 订单共享备注组件 =====
interface NoteItem { id?: string; text: string; time: string; userId?: number; userName?: string; userAvatar?: string; version?: number; _scope?: string; }
export function parseNotes(raw: string): NoteItem[] {
  if (!raw) return [];
  try { const p = JSON.parse(raw); if (Array.isArray(p)) return p as NoteItem[]; } catch {}
  return [{ text: raw, time: '' }];
}
export function formatNoteTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth()+1}月${d.getDate()}日 ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
export async function copyFunderNoteText(text: string) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (!copied) throw new Error('复制失败');
    }
    toast.success('备注已复制');
  } catch {
    toast.error('复制失败，请长按备注复制');
  }
}
export function NoteAvatar({ name, avatar }: { name?: string; avatar?: string }) {
  if (avatar) return <img src={avatar} alt={name || ''} className="w-5 h-5 rounded-full object-cover shrink-0" style={{ border: '1px solid #E0E7FF' }} />;
  if (!name) return <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center" style={{ backgroundColor: '#E5E7EB' }}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>;
  const initials = name.slice(0, 1).toUpperCase();
  const colors = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'];
  const color = colors[name.charCodeAt(0) % colors.length] || '#6366F1';
  return <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: color }}>{initials}</div>;
}
export function FunderNoteRow({ orderId, ledgerId, initialNote, onSaved, currentUser, isAdmin, membersData, participantUserId, isSettled = false }: { orderId: number; ledgerId: number; initialNote: string; onSaved: (note: string) => void; currentUser?: { id: number; name?: string; username?: string; avatar?: string }; isAdmin?: boolean; membersData?: any[]; participantUserId?: number; isSettled?: boolean }) {
  const [notes, setNotes] = useState<NoteItem[]>(() => parseNotes(initialNote));
  const [expanded, setExpanded] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  useEffect(() => {
    setNotes(parseNotes(initialNote));
    setEditingIdx(null);
    setEditValue('');
  }, [initialNote, participantUserId]);
  const updateNote = trpc.ledger.funderUpdatePublicNote.useMutation();
  const noteAuditQuery = trpc.ledger.funderGetSharedNoteAudit.useQuery(
    { orderId, ledgerId, participantUserId },
    { enabled: Boolean(isAdmin && showAudit), staleTime: 0 },
  );
  // 管理员可以管理所有共享备注；普通成员仅可管理自己写入且带有作者标识的备注。
  // 无作者标识的历史备注保守视为他人内容，避免普通成员误删。
  const canManageNote = (note: NoteItem) => isAdmin || (currentUser && note.userId && note.userId === currentUser.id);
  const canModifyNote = (note: NoteItem) => Boolean(canManageNote(note) && (!isSettled || isAdmin));
  const getDraftValue = () => String(editInputRef.current?.value ?? editValue).trim();
  const saveNotes = async (newNotes: NoteItem[]): Promise<boolean> => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      const raw = JSON.stringify(selectFunderNotesForScope(newNotes, funderNoteScope(participantUserId)));
      const saved = await updateNote.mutateAsync({ id: orderId, ledgerId, publicNote: raw, participantUserId });
      const canonical = resolveSavedFunderNote(saved);
      setNotes(parseNotes(canonical));
      onSaved(canonical);
      if (isAdmin) void noteAuditQuery.refetch();
      return true;
    } catch (error: any) {
      toast.error(error?.message || '备注保存失败，请重试');
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const handleSaveEdit = async (idx: number) => {
    if (!canModifyNote(notes[idx])) return;
    const text = getDraftValue();
    if (!text) { toast.error('请输入备注'); return; }
    const saved = await saveNotes(notes.map((n, i) => i === idx ? { ...n, text } : n));
    if (saved) setEditingIdx(null);
  };
  const handleAddNote = () => {
    if (savingRef.current || editingIdx !== null) return;
    const newNotes = [...notes, { text: '', time: new Date().toISOString(), userId: currentUser?.id, userName: currentUser?.username || currentUser?.name, userAvatar: currentUser?.avatar || undefined }];
    setNotes(newNotes); setEditingIdx(newNotes.length - 1); setEditValue(''); setExpanded(true);
  };
  const handleSaveNew = async (idx: number) => {
    const text = getDraftValue();
    if (!text) { toast.error('请输入备注'); return; }
    const saved = await saveNotes(notes.map((n, i) => i === idx ? { ...n, text } : n));
    if (saved) setEditingIdx(null);
  };
  const handleDelete = async (idx: number) => {
    if (!canModifyNote(notes[idx])) return;
    await saveNotes(notes.filter((_, i) => i !== idx));
  };
  return (
    <div className="text-xs" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between cursor-pointer select-none" onClick={() => setExpanded(v => !v)}>
        <div className="flex items-center gap-1.5">
          <span className="shrink-0 text-xs font-bold" style={{ color: '#6B7280' }}>共享备注</span>
          {notes.length > 0 && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full" style={{ backgroundColor: '#EEF2FF', color: '#6366F1' }}>{notes.length}</span>}
        </div>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}><polyline points="6 9 12 15 18 9" /></svg>
      </div>
      {expanded && (
        <div className="mt-1.5">
          {notes.length === 0 && <div style={{ color: '#C0C8D8' }} className="py-1">暂无共享备注</div>}
          {notes.map((note, idx) => (
            <div key={note.id || idx}>
              {idx > 0 && <div style={{ borderTop: '1px solid #E8EFFF' }} className="my-1" />}
              {editingIdx === idx ? (
                <div className="flex items-center gap-1 py-0.5">
                  <input ref={editInputRef} autoFocus className="flex-1 text-xs border rounded px-1.5 py-0.5 outline-none" style={{ borderColor: '#C7D7FF', color: '#1A2340', minWidth: 0 }} value={editValue} onChange={e => setEditValue(e.target.value)} onCompositionStart={() => { composingRef.current = true; }} onCompositionEnd={e => { composingRef.current = false; setEditValue(e.currentTarget.value); }} onKeyDown={e => { if (e.key === 'Enter' && !composingRef.current && !(e.nativeEvent as any).isComposing) { note.text ? handleSaveEdit(idx) : handleSaveNew(idx); } if (e.key === 'Escape') { setEditingIdx(null); if (!note.text) setNotes(notes.filter((_, i) => i !== idx)); } }} placeholder="输入备注..." maxLength={200} />
                  <button type="button" onClick={() => note.text ? handleSaveEdit(idx) : handleSaveNew(idx)} disabled={saving} className="shrink-0 text-xs px-2 py-0.5 rounded disabled:opacity-60" style={{ background: '#3B82F6', color: '#fff' }}>{saving ? '...' : '保存'}</button>
                  <button type="button" onClick={() => { setEditingIdx(null); if (!note.text) setNotes(notes.filter((_, i) => i !== idx)); }} className="shrink-0 text-xs px-1.5 py-0.5 rounded" style={{ background: '#F3F4F6', color: '#6B7280' }}>取消</button>
                </div>
              ) : (
                <div className="flex gap-2 py-0.5">
                  {/* 左侧头像，占两行高度 */}
                  <div className="shrink-0 self-start mt-0.5">
                    {(() => {
                      const avatarUrl = note.userAvatar || (note.userId ? (membersData as any[])?.find((m: any) => m.userId === note.userId)?.avatar : null);
                      // 旧备注（无 userId）：使用 owner 头像
                      const ownerMember = !note.userId ? (membersData as any[])?.find((m: any) => m.role === 'owner') : null;
                      const fallbackAvatar = ownerMember?.avatar || currentUser?.avatar;
                      const finalAvatar = avatarUrl || (!note.userId ? fallbackAvatar : null);
                      if (finalAvatar) return <img src={finalAvatar} alt="" className="w-7 h-7 rounded-full object-cover" style={{ border: '1px solid #E0E7FF' }} />;
                      const name = note.userName || (!note.userId ? (ownerMember?.username || ownerMember?.nickname || currentUser?.username || currentUser?.name || '') : '');
                      if (!name) return <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E5E7EB' }}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>;
                      const initials = name.slice(0, 1).toUpperCase();
                      const colors = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6'];
                      const color = colors[name.charCodeAt(0) % colors.length] || '#6366F1';
                      return <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ backgroundColor: color }}>{initials}</div>;
                    })()}
                  </div>
                  {/* 右侧内容 */}
                  <div className="flex-1 min-w-0">
                    {/* 第一行：日期 + 编辑/删除按钮 */}
                    <div className="flex items-center gap-1">
                      {note.time && <span className="text-[10px]" style={{ color: '#C0C8D8' }}>{formatNoteTime(note.time)}</span>}
                      <div className="ml-auto flex items-center gap-1">
                        <button type="button" onClick={() => copyFunderNoteText(note.text)} className="p-0.5" title="复制备注">
                          <Copy className="w-[11px] h-[11px]" style={{ color: '#9CA3AF' }} />
                        </button>
                        {canModifyNote(note) && (
                          <>
                            <button onClick={() => { setEditingIdx(idx); setEditValue(note.text); }} className="p-0.5" title="编辑">
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                            </button>
                            <button onClick={() => handleDelete(idx)} className="p-0.5" title="删除">
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {/* 第二行：备注内容 */}
                    <div className="text-xs break-all mt-0.5" style={{ color: '#4B5563' }}>{note.text}</div>
                  </div>
                </div>
              )}
            </div>
          ))}
          <div style={{ borderTop: notes.length > 0 ? '1px solid #E8EFFF' : 'none' }} className="mt-1 pt-1">
            <button type="button" onClick={handleAddNote} disabled={saving || editingIdx !== null} className="flex items-center gap-1 disabled:opacity-50" style={{ color: '#9CA3AF' }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
              <span style={{ fontSize: '11px' }}>添加共享备注</span>
            </button>
          </div>
          {isAdmin && (
            <div className="mt-1.5 pt-1.5" style={{ borderTop: '1px solid #E8EFFF' }}>
              <button type="button" onClick={() => setShowAudit(v => !v)} className="flex items-center gap-1 text-[11px]" style={{ color: '#64748B' }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                {showAudit ? '收起备注审计' : '查看备注审计'}
              </button>
              {showAudit && (
                <div className="mt-1.5 space-y-1.5 rounded-lg px-2 py-1.5" style={{ background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  {noteAuditQuery.isLoading && <div className="py-1 text-center text-[11px] text-slate-400">加载中...</div>}
                  {!noteAuditQuery.isLoading && (!noteAuditQuery.data?.events || noteAuditQuery.data.events.length === 0) && <div className="py-1 text-center text-[11px] text-slate-400">此功能启用后的新增、编辑和删除会记录在这里。</div>}
                  {noteAuditQuery.data?.events?.map((event: any) => {
                    const labels: Record<string, string> = { legacy_import: '导入历史备注', create: '新增备注', update: '编辑备注', soft_delete: '删除备注' };
                    const actor = event.isViewingAs && event.actorUserId !== event.effectiveUserId
                      ? `实际操作：${event.actorName}（代入 ${event.effectiveName}）`
                      : `操作人：${event.actorName}`;
                    return <div key={event.id} className="border-b pb-1.5 last:border-0 last:pb-0" style={{ borderColor: '#E2E8F0' }}>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium" style={{ color: '#334155' }}>{labels[event.action] || event.action}</span>
                        <span className="shrink-0 text-slate-400">{formatNoteTime(String(event.occurredAt || ''))}</span>
                      </div>
                      <div className="mt-0.5 break-all text-[11px] text-slate-500">{event.action === 'soft_delete' ? event.beforeBody : (event.afterBody || event.beforeBody || '')}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400">{actor}</div>
                      {event.deviceSummary && <div className="mt-0.5 text-[10px] text-slate-400">设备：{event.deviceSummary}</div>}
                      {event.observedIp && <div className="mt-0.5 text-[10px] text-amber-600">请求地址（未验证）：{event.observedIp}</div>}
                    </div>;
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ===== END FunderNoteRow =====

// ===== Helper: formatCoinQty =====
export const INTEGER_COINS_FUNDER = new Set(['SUI', 'ONDO', 'LDO', 'ENA', 'ARKM', 'AAVE']);
export function formatCoinQtyFunder(qty: string | number | null | undefined, coin: string): string {
  if (qty === null || qty === undefined || qty === '') return '0';
  const num = typeof qty === 'string' ? parseFloat(qty) : qty;
  if (num === 0) return '0';
  if (isNaN(num)) return String(qty);
  if (INTEGER_COINS_FUNDER.has(coin)) return Math.round(num).toLocaleString('en-US');
  return parseFloat(num.toFixed(6)).toString();
}

// ===== Helper: useAccruedInterest =====
export function useAccruedInterestFunder(interestBase: string | null, interestRateAnnual: string | null, interestStartDate: string | null, settledAt?: string | null) {
  const [accrued, setAccrued] = useState<number>(0);
  const computeAccrued = useCallback(() => {
    const base = parseFloat(interestBase || '0');
    const rate = Math.abs(parseFloat(interestRateAnnual || '0'));
    if (!base || !rate || !interestStartDate) return 0;
    // 统一使用北京时间（+08:00），避免服务器时区差异
    const startDay = new Date(interestStartDate + 'T00:00:00+08:00').getTime();
    if (isNaN(startDay)) return 0;
    const endTs = settledAt ? new Date(settledAt).getTime() : Date.now();
    // 按北京时间自然日计天：开始日期当天算1天，每过零点+1天
    const endDateStr = new Date(endTs + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const endDay = new Date(endDateStr + 'T00:00:00+08:00').getTime();
    const elapsedDays = Math.max(0, Math.floor((endDay - startDay) / (1000 * 60 * 60 * 24)) + 1);
    const perDay = (base * rate / 100) / 365;
    return perDay * elapsedDays;
  }, [interestBase, interestRateAnnual, interestStartDate, settledAt]);
  useEffect(() => {
    setAccrued(computeAccrued());
    if (settledAt) return;
    // 每分钟检查一次（天数变化时才会更新，不再每秒跳动）
    const timer = setInterval(() => setAccrued(computeAccrued()), 60000);
    return () => clearInterval(timer);
  }, [computeAccrued, settledAt]);
  return accrued;
}

/** 共同拥有者才会看到的协作信息入口；详情严格由服务端按该拥有者的可见范围裁剪。 */
export function OwnerCollaborationInfoButton({ order, ledgerId }: { order: any; ledgerId: number }) {
  const [open, setOpen] = useState(false);
  const ownerView = (order as any)?.participantInfo?.role === 'owner';
  const viewerUserId = Number((order as any)?.participantInfo?.userId || (order as any)?.participantInfo?.user_id || 0);
  const orderId = Number(order?.id || 0);
  const infoQuery = trpc.ledger.funderGetOwnerCollaborationInfo.useQuery(
    { orderId, ledgerId, ...(viewerUserId > 0 ? { viewerUserId } : {}) },
    { enabled: open && ownerView && orderId > 0 && ledgerId > 0, staleTime: 0 }
  );
  if (!ownerView || orderId <= 0) return null;
  const data: any = infoQuery.data;
  const modeLabel: Record<string, string> = {
    self: '仅本人金额', total: '订单总额', breakdown: '总额及拥有者明细', partners: '指定合作人',
  };
  return <>
    <button type="button" onClick={(event) => { event.stopPropagation(); setOpen(true); }} aria-label="查看订单其他信息"
      className="relative inline-flex h-3.5 w-3.5 items-center justify-center rounded-full font-bold"
      style={{ color: '#fff', background: '#3B82F6' }}><HelpMarkerText symbol="!" /></button>
    {open && (
      <div className="fixed inset-0 z-[650] flex items-end justify-center bg-black/45 sm:items-center" onClick={() => setOpen(false)}>
        <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl" onClick={event => event.stopPropagation()}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div><h3 className="text-base font-semibold text-gray-900">订单其他信息</h3><p className="mt-0.5 text-xs text-gray-400">仅按当前拥有者的授权范围显示</p></div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-gray-100 p-2 text-gray-500" aria-label="关闭"><X className="h-4 w-4" /></button>
          </div>
          {infoQuery.isLoading ? <div className="py-10 text-center text-sm text-gray-400">加载中…</div>
            : !data?.configured ? <div className="rounded-xl bg-gray-50 px-3 py-5 text-center text-sm text-gray-500">暂未配置共同拥有者视图。</div>
            : <div className="space-y-3">
              <div className="rounded-xl border border-violet-100 bg-violet-50/60 px-3 py-2.5">
                <div className="flex items-center justify-between gap-3 text-xs"><span className="text-violet-700">可见范围</span><span className="font-medium text-violet-800">{modeLabel[data.mode] || '仅本人金额'}</span></div>
                <div className="mt-1 flex items-center justify-between gap-3 text-xs"><span className="text-violet-700">共同拥有者</span><span className="font-medium text-violet-800">{data.ownerCount} 人</span></div>
              </div>
              {(data.totalByCurrency || []).length > 0 && data.mode !== 'self' && <div className="rounded-xl border border-gray-100 px-3 py-2.5"><div className="mb-1.5 text-xs font-medium text-gray-500">订单总体本金</div><div className="flex flex-wrap gap-x-4 gap-y-1">{data.totalByCurrency.map((total: any) => <span key={total.currency} className="text-sm font-semibold tabular-nums text-gray-800">{formatFxEstimate(Number(total.amount), 'toLocaleString', undefined, { maximumFractionDigits: 2 })} {total.currency === 'CNY' ? '元' : 'U'}</span>)}</div></div>}
              {data.mode === 'self' && <div className="rounded-xl border border-gray-100 px-3 py-3 text-sm text-gray-500">当前设置仅显示本人独立订单数据；其他拥有者的金额不会显示。</div>}
              {(data.visibleOwners || []).length > 0 && <div className="rounded-xl border border-gray-100 px-3 py-2.5"><div className="mb-2 text-xs font-medium text-gray-500">获授权可见的拥有者</div><div className="space-y-2">{data.visibleOwners.map((owner: any) => <div key={owner.userId} className="flex items-center justify-between gap-3 text-sm"><span className="truncate text-gray-700">{owner.name}{owner.userId === viewerUserId ? '（本人）' : ''}</span><span className="shrink-0 font-semibold tabular-nums text-gray-800">{formatFxEstimate(Number(owner.amount || 0), 'toLocaleString', undefined, { maximumFractionDigits: 2 })} {owner.amountCurrency === 'CNY' ? '元' : 'U'}</span></div>)}</div></div>}
              <p className="px-1 text-[11px] leading-5 text-gray-400">不展示其他拥有者的备注、担保物、钱包及结息流水。结算后，本订单仍保留完整历史记录。</p>
            </div>}
        </div>
      </div>
    )}
  </>;
}

// ===== FunderOrderCard 子组件（左右两栏布局，与 FinanceOrderCard 一致）=====
export type FunderCollateralFormulaPreview = {
  collateralValueU: number | null;
  baseValueU: number | null;
  /** 第四种口径：订单已保存的初始融资金额（统一U）。 */
  initialPrincipalU: number | null;
  /** 第三种口径：本段可实时平仓的市值；空头按平仓成本记为负值。 */
  marketValueU: number | null;
  floatingPnlU: number | null;
  pendingInterestU: number | null;
  paidInterestU: number | null;
  principalCoverageGapU: number | null;
  floatingPnlGapU: number | null;
  fullValueGapU: number | null;
  initialPrincipalGapU: number | null;
  /** 第五种口径：只计真实担保物；订单盈亏与正负利息暂不计入，固定为0。 */
  coinNativeCollateralGapU: number | null;
};

export interface FunderOrderCardProps {
  order: any;
  livePrices: Record<string, number>;
  priceDirection: Record<string, 'up' | 'down' | 'same'>;
  currentUser: any;
  isAdmin: boolean;
  membersData: any[];
  ledgerId: number;
  showPaymentPanel?: number | null;
  setShowPaymentPanel?: (v: number | null) => void;
  paymentForm?: { amount: string; currency: 'CNY' | 'U'; exchangeRate: string; payDate: string; note: string };
  setPaymentForm?: (fn: (f: any) => any) => void;
  editingPaymentId?: number | null;
  setEditingPaymentId?: (v: number | null) => void;
  showPaymentDatePicker?: boolean;
  setShowPaymentDatePicker?: (v: boolean | ((v: boolean) => boolean)) => void;
  addPaymentMutation?: any;
  updatePaymentMutation?: any;
  deletePaymentMutation?: any;
  interestPayments?: any[] | undefined;
  updateMutation?: any;
  handleOpenEdit?: (order: any, scrollTo?: string) => void;
  handleDelete?: (orderId: number) => void;
  handleOpenParticipants?: (orderId: number, interestBase: string) => void;
  showParticipantsPanel?: number | null;
  getPaymentLabel?: (val: string) => string;
  isInvited?: boolean;
  participantsList?: { userId: number; displayName: string; role: string; sortOrder: number; rate: string }[];
  setParticipantsList?: (fn: (list: any[]) => any[]) => void;
  ledgerMembers?: { userId: number; displayName: string; memberRole?: string }[];
  participantsLoading?: boolean;
  roleOptions?: { value: string; label: string; color: string; defaultRateLabel: string }[];
  handleAddParticipant?: (role: any) => void;
  handleSaveParticipants?: (orderId: number) => void;
  saveParticipantsMutation?: any;
  participantsEditMode?: boolean;
  setParticipantsEditMode?: (v: boolean) => void;
  onConfirmSettle?: (order: any) => void;
  viewMode?: 'default' | 'large' | 'small';
  onExposureGapChange?: (orderId: number, gap: number, collateralValueU?: number | null) => void;
  /** 编辑页用：回传三种担保口径的同源实时试算，避免编辑器与订单卡片各算一套。 */
  onCollateralFormulaPreviewChange?: (orderId: number, values: FunderCollateralFormulaPreview) => void;
  sharedGapMap?: Record<number, number>;
  // 弹窗状态（提升到父组件，防止子组件重渲染时 state 被重置）
  showCollateralInfo?: boolean;
  setShowCollateralInfo?: (v: boolean) => void;
  showInterestTip?: boolean;
  setShowInterestTip?: (v: boolean) => void;
  showMarginInfo?: boolean;
  setShowMarginInfo?: (v: boolean) => void;
  /** 预览模式：隐藏底部操作栏、公开备注区、状态操作弹窗 */
  previewMode?: boolean;
  /** 编辑窗口实时地址和币种，不与正式证明混用。 */
  onchainProofDraft?: FunderOnchainProofDraft | null;
  /** 编辑页浮动预览专用：多段订单仅展开当前指定段。 */
  previewSegmentFocusId?: string;
  /** 编辑页浮动预览专用：在浮窗内切换要展开的订单段。 */
  onPreviewSegmentFocusChange?: (segmentId: string) => void;
  /** 管理端选择的纯展示排序；不写入订单、钱包、结息或结清记录。 */
  jointSegmentDisplayOrderMode?: FunderJointSegmentDisplayOrderMode;
  /** 共享担保弹窗点击订单号时，用于查找完整订单数据 */
  allOrders?: any[];
  /** 联合订单的子段卡片：只展示本段，禁止再递归读取下一层子段。 */
  jointSegmentMode?: boolean;
  /** 联合订单内部共享池：子段只回传不含担保物的风险项，由父卡统一把池资产加一次。 */
  onJointInternalRiskContributionChange?: (segmentId: string, contribution: number | null) => void;
  jointInternalRiskSegmentId?: string;
}

// `Number(null) === 0` 会把尚未到齐的订单缺口错误伪装成 +0.00 U。
// 第⑤项需要严格区分真实零值和未加载值，未确认前只显示“加载中”。
function readConfirmedExposureGap(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '' || typeof value === 'boolean') return null;
  const gap = Number(value);
  return Number.isFinite(gap) ? gap : null;
}

function readConfirmedHoldingGap(finalGap: unknown, collateralValueU: unknown): number | null {
  const gap = readConfirmedExposureGap(finalGap);
  const collateral = readConfirmedExposureGap(collateralValueU);
  return gap === null || collateral === null ? null : gap - collateral;
}

/** 期权剩余时间：按北京时间（UTC+8），到期日当天 16:00（合约 08:00 UTC）为准。 */
function formatOptionRemaining(expiry: any): { text: string; expired: boolean } | null {
  const m = String(expiry || '').trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 8, 0, 0);
  const diff = target - Date.now();
  if (diff <= 0) return { text: '已到期', expired: true };
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  return { text: days > 0 ? `${days}天${hours > 0 ? ` ${hours}小时` : ''}` : `${Math.max(1, hours)}小时`, expired: false };
}

export function FunderOrderCard({
  order,
  livePrices: sourceLivePrices,
  priceDirection,
  currentUser,
  isAdmin,
  membersData,
  ledgerId,
  showPaymentPanel,
  setShowPaymentPanel,
  paymentForm,
  setPaymentForm,
  editingPaymentId,
  setEditingPaymentId,
  showPaymentDatePicker,
  setShowPaymentDatePicker,
  addPaymentMutation,
  updatePaymentMutation,
  deletePaymentMutation,
  interestPayments,
  updateMutation,
  handleOpenEdit,
  handleDelete,
  handleOpenParticipants,
  showParticipantsPanel,
  getPaymentLabel,
  isInvited,
  participantsList,
  setParticipantsList,
  ledgerMembers,
  participantsLoading,
  roleOptions,
  handleAddParticipant,
  handleSaveParticipants,
  saveParticipantsMutation,
  participantsEditMode,
  setParticipantsEditMode,
  onConfirmSettle,
  viewMode = 'default',
  onExposureGapChange,
  onCollateralFormulaPreviewChange,
  sharedGapMap,
  showCollateralInfo: _propShowCollateralInfo,
  setShowCollateralInfo: _propSetShowCollateralInfo,
  showInterestTip: _propShowInterestTip,
  setShowInterestTip: _propSetShowInterestTip,
  showMarginInfo: _propShowMarginInfo,
  setShowMarginInfo: _propSetShowMarginInfo,
  previewMode = false,
  previewSegmentFocusId = '__primary__',
  onPreviewSegmentFocusChange,
  jointSegmentDisplayOrderMode = 'ascending',
  allOrders,
  jointSegmentMode = false,
  onJointInternalRiskContributionChange,
  jointInternalRiskSegmentId,
  onchainProofDraft = null,
}: FunderOrderCardProps) {
  const cardExportRef = useRef<HTMLDivElement>(null);
  const manualStockPnlDetailExportRef = useRef<HTMLDivElement>(null);
  const historicalDisplay = selectFunderHistoricalDisplay(order, jointSegmentMode);
  const isPhysicalOrderSettled = isFunderSettledStatus(order.status);
  const primaryJointSettlement = historicalDisplay.primary;
  const isPrimaryJointSegmentSettled = historicalDisplay.primarySettled;
  const settlementSnapshot = historicalDisplay.snapshot;
  // 已结清即进入历史只读模式：旧订单即使没有快照，也绝不能退回当前实时行情。
  // hasSettlementSnapshot 只决定是否能展示冻结数值，不决定是否继续请求外部数据。
  const isSettlementFinal = isPhysicalOrderSettled || isPrimaryJointSegmentSettled;
  const hasSettlementSnapshot = isSettlementFinal && !!settlementSnapshot;
  const isPricingFrozen = isSettlementFinal;
  const unknownEstimateText = getFunderUnknownEstimateText(isSettlementFinal, settlementSnapshot?.usdtCnyRate);
  const formatFxEstimate = createFunderDisplayFormatter(isSettlementFinal, settlementSnapshot?.usdtCnyRate);
  const formatFunderPendingInterest = (value: number, contract: boolean): string => Number.isFinite(value)
    ? formatOriginalFunderPendingInterest(value, contract) : unknownEstimateText;
  const frozenPrices: Record<string, number> = {};
  if (isPricingFrozen) {
    for (const [symbol, price] of Object.entries(settlementSnapshot?.priceBySymbol || {})) {
      const numericPrice = Number(price);
      if (Number.isFinite(numericPrice) && numericPrice > 0) frozenPrices[String(symbol).toUpperCase()] = numericPrice;
    }
    const primaryPrice = Number(settlementSnapshot?.primaryPriceUsdt);
    if (Number.isFinite(primaryPrice) && primaryPrice > 0) frozenPrices[String(order.coin || '').toUpperCase()] = primaryPrice;
  }
  // 已结清的段绝不再回退到实时行情；缺少历史报价时显示为空，比持续跳动更安全。
  const livePrices: Record<string, number> = isSettlementFinal
    ? (isPricingFrozen ? frozenPrices : {})
    : sourceLivePrices;
  // 长列表中不让每张卡片同时请求37号标签、股票盘尾价与期权 Greeks。
  // 卡片进入视窗（提前 600px 预取）后才读详情；编辑预览仍保持即时联动。
  const [cardNearViewport, setCardNearViewport] = useState(previewMode || jointSegmentMode);
  useEffect(() => {
    if (previewMode || jointSegmentMode || cardNearViewport) return;
    const node = cardExportRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setCardNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setCardNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: '600px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [previewMode, jointSegmentMode, cardNearViewport]);
  const shouldLoadRemoteDetails = !isSettlementFinal && (previewMode || jointSegmentMode || cardNearViewport);
  // 共享担保弹窗：点击订单号弹出第二层订单详情
  const [clickedOrderNo, setClickedOrderNo] = useState<string | null>(null);
  const [collateralDetail, setCollateralDetail] = useState<{
    orderNo: string;
    assets: Array<{ coin: string; qty: string; valueU: number | null }>;
  } | null>(null);
  // ⑤的数字只保存在当前共享担保弹窗内：每张候选订单都由其原订单卡直接回传
  // 最终“担保缺口”。不经父页面映射、不读取服务端摘要，也不以浮动盈亏作回退。
  const [popupFinalGapByOrderId, setPopupFinalGapByOrderId] = useState<Record<string, { finalGap: number; collateralValueU: number | null }>>({});
  const handlePopupFinalGapChange = useCallback((memberKey: string | number, gap: number, collateralValueU?: number | null) => {
    const normalizedMemberKey = String(memberKey || '').trim();
    if (!normalizedMemberKey || !Number.isFinite(gap)) return;
    const confirmedCollateral = readConfirmedExposureGap(collateralValueU);
    setPopupFinalGapByOrderId(previous => (
      previous[normalizedMemberKey]?.finalGap === gap && previous[normalizedMemberKey]?.collateralValueU === confirmedCollateral
        ? previous
        : { ...previous, [normalizedMemberKey]: { finalGap: gap, collateralValueU: confirmedCollateral } }
    ));
  }, []);
  // 担保说明状态前置：共享担保完整池只在用户打开说明时读取，避免长列表逐卡轮询。
  const [_intShowInterestTip, _intSetShowInterestTip] = useState(false);
  const [_intShowCollateralInfo, _intSetShowCollateralInfo] = useState(false);
  // 37号担保货币详情与52订单担保缺口公式是两份不同内容，不能共用同一个弹窗状态。
  const [showCollateralGapFormulaInfo, setShowCollateralGapFormulaInfo] = useState(false);
  const [_intShowMarginInfo, _intSetShowMarginInfo] = useState(false);
  const showInterestTip = _propShowInterestTip !== undefined ? _propShowInterestTip : _intShowInterestTip;
  const setShowInterestTip = _propSetShowInterestTip ?? _intSetShowInterestTip;
  const showCollateralInfo = _propShowCollateralInfo !== undefined ? _propShowCollateralInfo : _intShowCollateralInfo;
  const setShowCollateralInfo = _propSetShowCollateralInfo ?? _intSetShowCollateralInfo;
  const closeCollateralInfoDialog = () => {
    setShowCollateralGapFormulaInfo(false);
    setShowCollateralInfo(false);
  };
  const showMarginInfo = _propShowMarginInfo !== undefined ? _propShowMarginInfo : _intShowMarginInfo;
  const setShowMarginInfo = _propSetShowMarginInfo ?? _intSetShowMarginInfo;
  // clickedOrder: 延迟计算，在 sharedPoolInfo 声明之后（见下方 clickedOrderResolved）
  // ===== 内部 fallback：当父组件未传入对应 props 时，组件自己管理 state 和 mutation =====
  const trpcUtils = trpc.useUtils();
  // 结息面板
  const [_intShowPayment, _intSetShowPayment] = useState<number | null>(null);
  const [_intPaymentForm, _intSetPaymentForm] = useState({ amount: '', currency: 'U' as 'CNY' | 'U', exchangeRate: '', payDate: new Date().toISOString().slice(0, 10), note: '' });
  const [_intEditingPaymentId, _intSetEditingPaymentId] = useState<number | null>(null);
  const [_intShowPaymentDatePicker, _intSetShowPaymentDatePicker] = useState(false);
  const [showPeriodStartPicker, setShowPeriodStartPicker] = useState(false);
  const [showPeriodEndPicker, setShowPeriodEndPicker] = useState(false);
  // 联合订单的结息可明确归属第一段或某一个第二段；默认仍为第一段，兼容历史结息记录。
  const [selectedJointPaymentSegmentId, setSelectedJointPaymentSegmentId] = useState<string>('');
  // 担保快捷编辑同样由一套共用操作栏控制，可明确作用于第一段或任一后续段。
  const [selectedJointCollateralSegmentId, setSelectedJointCollateralSegmentId] = useState<string>('');
  // 参与方面板
  const [_intShowParticipants, _intSetShowParticipants] = useState<number | null>(null);
  const [_intParticipantsList, _intSetParticipantsList] = useState<{ userId: number; displayName: string; role: string; sortOrder: number; rate: string }[]>([]);
  const [_intLedgerMembers, _intSetLedgerMembers] = useState<{ userId: number; displayName: string; memberRole?: string }[]>([]);
  const [_intParticipantsLoading, _intSetParticipantsLoading] = useState(false);
  const [_intParticipantsEditMode, _intSetParticipantsEditMode] = useState(false);
  // 结清确认
  const [_intConfirmSettleId, _intSetConfirmSettleId] = useState<number | null>(null);
  const [_intSettleInterestEndDate, _intSetSettleInterestEndDate] = useState('');
  const [_intSettlePrice, _intSetSettlePrice] = useState('');
  const [_intSettleExchangeRate, _intSetSettleExchangeRate] = useState('');
  const [_intSettleOptionMarkPrice, _intSetSettleOptionMarkPrice] = useState('');
  const clearInternalSettlePrices = () => { _intSetSettlePrice(''); _intSetSettleExchangeRate(''); _intSetSettleOptionMarkPrice(''); };
  const closeInternalSettleConfirm = () => { _intSetConfirmSettleId(null); _intSetSettleInterestEndDate(''); clearInternalSettlePrices(); };
  // 结息面板：利息约等于快捷配置
  const [interestApproxConfig, setInterestApproxConfig] = useState<{ approxInterest: string; approxPaid: string }>({ approxInterest: 'U', approxPaid: 'U' });
  const _intSaveInterestApproxMutation = trpc.ledger.financeUpdateOrder.useMutation({
    onSuccess: () => {
      toast.success('显示设置已保存');
      void trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId });
      void trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
    },
    onError: (err) => toast.error(err.message),
  });
  const _intSaveParticipantDisplayMutation = trpc.ledger.funderUpdateParticipantOrder.useMutation({
    onSuccess: (result, variables) => {
      const savedSnapshot = (result as any)?.snapshot;
      if (savedSnapshot && typeof savedSnapshot === 'object') {
        trpcUtils.ledger.funderAdminGetOrderViews.setData(
          { ledgerId: variables.ledgerId },
          (current: any) => {
            if (!current) return current;
            const patchOrder = (item: any) => {
              const userId = Number(item?.participantInfo?.userId ?? item?.participantInfo?.user_id ?? 0);
              return Number(item?.id) === Number(variables.orderId) && userId === Number(variables.userId)
                ? { ...item, ...savedSnapshot }
                : item;
            };
            if (Array.isArray(current)) return current.map(patchOrder);
            return Array.isArray(current.orders) ? { ...current, orders: current.orders.map(patchOrder) } : current;
          },
        );
      }
      toast.success('参与者显示设置已保存');
      void trpcUtils.ledger.funderGetOrderParticipants.invalidate({ orderId: variables.orderId, ledgerId: variables.ledgerId });
      void trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId: variables.ledgerId });
      void trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId: variables.ledgerId });
    },
    onError: (err) => toast.error(err.message),
  });
  // 已结利息历史浮层
  const [showInterestHistory, setShowInterestHistory] = useState(false);
  const [linkedInterestDetailKind, setLinkedInterestDetailKind] = useState<'pending' | 'paid' | null>(null);
  const [showManualStockPnlDetail, setShowManualStockPnlDetail] = useState(false);
  // 共同拥有者会带 participantInfo 以支持独立快照，但主订单拥有者仍是主单的管理视角。
  // 结息与担保保存的参与者作用域只用于“非主拥有者”的协作视角：共同拥有者、历史参与者都独立；
  // 主拥有者自动补齐的 owner 关系仍沿用主订单流水，避免保存后被查到另一个空作用域。
  const _collaboratorRole = String((order as any).participantInfo?.role || '');
  const _collaboratorUserId = Number((order as any).participantInfo?.userId || (order as any).participantInfo?.user_id || 0);
  const _parentOwnerUserId = Number((order as any).user_id || 0);
  const _hasCollaboratorView = !!(order as any).participantInfo || !!(order as any)._isParticipant || !!(order as any)._fromFunder;
  const _isParticipantOrder = _hasCollaboratorView
    && _collaboratorUserId > 0
    && (_collaboratorUserId !== _parentOwnerUserId || _collaboratorRole !== 'owner');
  const _participantUserId = _isParticipantOrder ? _collaboratorUserId : undefined;
  // 联合订单的主拥有者也有自己的个人快照，因此不能只以“非主拥有者”作为筛选条件。
  // 以当前卡片的协作身份优先；普通主单则回落到订单拥有者，保证第二段会进入实时预览。
  // 管理员默认主订单卡只附带关联分段元数据时，使用其快照所属拥有者，不能错误按物理主单拥有者过滤。
  const _jointSnapshotUserId = Number((order as any)._jointSnapshotUserId || 0);
  const _jointSegmentScopeUserId = _jointSnapshotUserId > 0
    ? _jointSnapshotUserId
    : (_collaboratorUserId > 0 ? _collaboratorUserId : _parentOwnerUserId);
  const jointOrderSegments = useMemo(() => {
    if (jointSegmentMode || !_jointSegmentScopeUserId) return [] as Array<Record<string, any>>;
    let raw: unknown = (order as any).joint_order_segments;
    try { if (typeof raw === 'string') raw = JSON.parse(raw); } catch { return []; }
    if (!Array.isArray(raw)) return [];
    return raw.filter((segment: any) => segment && typeof segment === 'object' && Number(segment.owner_user_id) === Number(_jointSegmentScopeUserId)).slice(0, FUNDER_JOINT_ORDER_MAX_FOLLOWUP_SEGMENTS);
  }, [jointSegmentMode, _jointSegmentScopeUserId, (order as any).joint_order_segments]);
  // 历史数组偶有缺失 id 的段：回退键只使用物理原序，绝不使用会随展示排序变化的 displayIndex。
  const getJointSegmentStableId = (segment: Record<string, any>, sourceIndex: number) => String(segment.id || `segment-${sourceIndex + 2}`);
  const findJointOrderSegmentByStableId = (segmentId: string) => jointOrderSegments.find(
    (segment, sourceIndex) => getJointSegmentStableId(segment, sourceIndex) === segmentId,
  ) || null;
  // 这里只生成显示包装对象；jointOrderSegments 继续保持数据库的原数组顺序，供保存和资金操作使用。
  const jointSegmentDisplayEntries = useMemo(() => getFunderJointSegmentDisplayOrder(
    (order as any).interest_start_date,
    jointOrderSegments,
    getJointSegmentStableId,
    (segment) => segment.interest_start_date,
    jointSegmentDisplayOrderMode,
  ), [jointOrderSegments, jointSegmentDisplayOrderMode, (order as any).interest_start_date]);
  // 联合订单的每段都是跨订单共享池的独立成员，不能再把同一订单的多个段合并为内部池。
  const primaryJointCrossOrderShareSelected = !jointSegmentMode
    && (order as any).joint_order_primary_collateral_share_mode === 'self';
  // 保留以下旧变量仅为兼容已存在的卡片结构；内部合并池永久关闭。
  const primaryJointInternalShareSelected = false;
  const primaryJointInternalShareEnabled = false;
  const getManualJointCollateralAssets = (value: unknown) => {
    let assets: any[] = [];
    try { assets = typeof value === 'string' ? JSON.parse(value) : (Array.isArray(value) ? value : []); } catch {}
    // 钱包冻结属于订单级且可能由多位拥有者共同贡献，37号引用也没有段级归属；
    // 在明确建模前都不能混入某一位用户的联合内部池。
    return (Array.isArray(assets) ? assets : [])
      .filter((asset: any) => asset?.source !== 'wallet' && !String(asset?.note || '').startsWith('钱包担保冻结'))
      .filter((asset: any) => String(asset?.coin || '').trim() && Number(asset?.qty) > 0);
  };
  const getJointSegmentWalletCollateralAssets = (segmentId: string) => {
    const contributors = Array.isArray((order as any).wallet_collateral_contributors)
      ? (order as any).wallet_collateral_contributors
      : [];
    return contributors
      .filter((contributor: any) => Number(contributor?.userId) === Number(_jointSegmentScopeUserId))
      .flatMap((contributor: any) => Array.isArray(contributor?.assets) ? contributor.assets : [])
      .filter((asset: any) => String(asset?.jointSegmentId || '__primary__') === segmentId)
      .filter((asset: any) => String(asset?.coin || '').trim() && Number(asset?.qty) > 0)
      .map((asset: any) => ({ ...asset, source: 'wallet' as const, note: '钱包担保冻结' }));
  };
  // 旧版订单内部合并池已废弃；担保物仅由各段自身参与当前用户的跨订单共享池。
  const jointSharedCollateralAssets = useMemo(() => {
    if (jointSegmentMode) return [] as any[];
    const primaryAssets = primaryJointInternalShareEnabled
      ? [...getManualJointCollateralAssets((order as any).collateral_assets), ...getJointSegmentWalletCollateralAssets('__primary__')]
      : [];
    const segmentAssets = jointOrderSegments
      .filter((segment: any) => segment?.collateral_share_mode === 'self'
        && !['full_value', 'initial_principal'].includes(getFunderCollateralRiskFormulaForDisplay(segment)))
      .flatMap((segment: any, sourceIndex: number) => [
        ...getManualJointCollateralAssets(segment?.collateral_assets),
        ...getJointSegmentWalletCollateralAssets(getJointSegmentStableId(segment, sourceIndex)),
      ]);
    return [...primaryAssets, ...segmentAssets];
  }, [jointSegmentMode, primaryJointInternalShareEnabled, (order as any).collateral_assets, (order as any).wallet_collateral_contributors, _jointSegmentScopeUserId, jointOrderSegments]);
  // 已废弃“本订单内部共享池”：任何段的 self 都只代表加入该用户的跨订单共享池。
  const jointInternalSharedMemberIds = useMemo(() => [] as string[], []);
  const jointInternalSelectedMemberIds = useMemo(() => [] as string[], []);
  const [jointInternalRiskContributions, setJointInternalRiskContributions] = useState<Record<string, number | null>>({});
  const handleJointInternalRiskContributionChange = useCallback((segmentId: string, contribution: number | null) => {
    setJointInternalRiskContributions(current => current[segmentId] === contribution
      ? current
      : { ...current, [segmentId]: contribution });
  }, []);
  // 只有编辑器的浮动预览才折叠多段；正式订单卡仍完整显示，避免改变用户端展示。
  const isPreviewSegmentAccordion = previewMode
    && !jointSegmentMode
    && jointOrderSegments.length > 0
    && typeof onPreviewSegmentFocusChange === 'function';
  const previewFocusedSegmentId = jointSegmentDisplayEntries.some((entry) => entry.id === previewSegmentFocusId)
    ? previewSegmentFocusId
    : '__primary__';
  const isPrimaryPreviewSegmentExpanded = !isPreviewSegmentAccordion || previewFocusedSegmentId === '__primary__';
  const primaryJointSegmentDisplayNumber = (jointSegmentDisplayEntries.find((entry) => entry.isPrimary)?.displayIndex ?? 0) + 1;
  // 「他人」只是一张可查看的订单，不属于当前订单拥有者的任何担保池。
  // 即使历史数据仍保存了“本人订单共享”，也不能从该卡片打开本人共享担保弹窗。
  const _isOtherPerspective = String((order as any).order_perspective || 'self') === 'other';
  const interestHistoryJointSegmentId = String((order as any).joint_segment_id || '');
  const interestHistoryParticipantUserId = interestHistoryJointSegmentId
    ? Number((order as any).joint_segment_owner_user_id || 0) || undefined
    : _participantUserId;
  const interestHistoryQuery = trpc.ledger.funderGetInterestPayments.useQuery(
    {
      ledgerId,
      orderId: order.id as number,
      participantUserId: interestHistoryParticipantUserId,
      jointSegmentId: interestHistoryJointSegmentId || undefined,
    },
    { enabled: showInterestHistory && (!interestHistoryJointSegmentId || !!interestHistoryParticipantUserId), staleTime: 0 }
  );
  // 内部 mutations
  const _intUpdateMutation = trpc.ledger.financeUpdateOrder.useMutation({
    onSuccess: (result, vars) => {
      const syncedCount = Number((result as any)?.participantCount || 0);
      if (vars.status === 'settled') {
        toast.success(syncedCount > 0 ? `订单及 ${syncedCount} 位关联成员的结清记录已保存` : '订单结清记录已保存');
        void refreshFunderSettlementQueries(trpcUtils, vars.ledgerId, Number(vars.id));
        return;
      } else if (vars.status === 'active') {
        toast.success(syncedCount > 0 ? `订单及 ${syncedCount} 位关联成员已同步恢复` : '订单已恢复为持有中');
      } else {
        toast.success('更新成功');
      }
      trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
    },
    onError: (err) => toast.error(err.message),
  });
  const _intDeleteMutation = trpc.ledger.funderDeleteAssetOrder.useMutation({
    onSuccess: () => { toast.success('已移入回收站'); trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId }); },
    onError: (err) => toast.error(err.message),
  });
  const _intSaveParticipantsMutation = trpc.ledger.funderSaveOrderParticipants.useMutation({
    onSuccess: () => {
      toast.success('参与方配置已保存');
      _intSetShowParticipants(null);
      void trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId });
      void trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
    },
    onError: (err) => toast.error(err.message),
  });
  // 内部结息查询（仅当未传入 interestPayments 时启用）
  const _activeShowPaymentPanelForQuery = showPaymentPanel !== undefined ? showPaymentPanel : _intShowPayment;
  const { data: _intInterestPayments, refetch: _intRefetchPayments } = trpc.ledger.funderGetInterestPayments.useQuery(
    { ledgerId, orderId: _activeShowPaymentPanelForQuery!, participantUserId: _participantUserId },
    { enabled: _activeShowPaymentPanelForQuery === order.id && (_participantUserId !== undefined || interestPayments === undefined) && !selectedJointPaymentSegmentId }
  );
  const selectedJointPaymentSegment = findJointOrderSegmentByStableId(selectedJointPaymentSegmentId);
  const selectedJointPaymentUserId = selectedJointPaymentSegment ? Number(selectedJointPaymentSegment.owner_user_id || _jointSegmentScopeUserId || 0) : _participantUserId;
  const { data: _jointSegmentInterestPayments, refetch: refetchJointSegmentInterestPayments } = trpc.ledger.funderGetInterestPayments.useQuery(
    { ledgerId, orderId: _activeShowPaymentPanelForQuery!, participantUserId: selectedJointPaymentUserId, jointSegmentId: selectedJointPaymentSegmentId || undefined },
    { enabled: _activeShowPaymentPanelForQuery === order.id && Boolean(selectedJointPaymentSegmentId && selectedJointPaymentUserId) }
  );
  const _intAddPaymentMutation = trpc.ledger.funderAddInterestPayment.useMutation({
    onSuccess: () => { toast.success('结息记录已添加'); _intSetPaymentForm({ amount: '', currency: 'U', exchangeRate: (finitePositive(cnyRate) !== null ? String(cnyRate) : ''), payDate: new Date().toISOString().slice(0, 10), note: '' }); _intRefetchPayments(); refetchJointSegmentInterestPayments(); trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId }); trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId }); },
    onError: (err) => toast.error(err.message),
  });
  const _intDeletePaymentMutation = trpc.ledger.funderDeleteInterestPayment.useMutation({
    onSuccess: () => { toast.success('结息记录已删除'); _intRefetchPayments(); refetchJointSegmentInterestPayments(); trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId }); trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId }); },
    onError: (err) => toast.error(err.message),
  });
  const _intUpdatePaymentMutation = trpc.ledger.funderUpdateInterestPayment.useMutation({
    onSuccess: () => { toast.success('结息记录已更新'); setEditPaymentId(null); _intRefetchPayments(); refetchJointSegmentInterestPayments(); trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId }); trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId }); },
    onError: (err) => toast.error(err.message),
  });
  // 编辑结息记录的内联表单状态
  const [editPaymentId, setEditPaymentId] = useState<number | null>(null);
  const [editPaymentForm, setEditPaymentForm] = useState<{ amount: string; currency: 'CNY' | 'U'; exchangeRate: string; payDate: string; note: string; periodStart: string; periodEnd: string }>({ amount: '', currency: 'U', exchangeRate: '', payDate: '', note: '', periodStart: '', periodEnd: '' });
  const [showEditStartPicker, setShowEditStartPicker] = useState(false);
  const [showEditEndPicker, setShowEditEndPicker] = useState(false);
  const [showEditDatePicker, setShowEditDatePicker] = useState(false);
  // 结息操作日志
  const [showInterestLog, setShowInterestLog] = useState(false);
  const interestLogQuery = trpc.ledger.financeGetOrderLogs.useQuery(
    { ledgerId, orderId: order.id, actionTypes: ['interest_update', 'interest_delete', 'interest_add'] },
    { enabled: showInterestLog }
  );
  // 内部 handleOpenParticipants
  const _intHandleOpenParticipants = async (orderId: number, _orderInterestBase: string) => {
    if (_intShowParticipants === orderId) { _intSetShowParticipants(null); return; }
    _intSetShowParticipants(orderId);
    _intSetParticipantsLoading(true);
    try {
      const result = await trpcUtils.ledger.funderGetOrderParticipants.fetch({ orderId, ledgerId });
      const mapped = (result.participants || []).map((p: any) => ({ userId: p.user_id, displayName: p.nickname || p.user_nickname || p.name || p.username || p.userName || `成员 #${p.user_id}`, role: p.role, sortOrder: p.sort_order || 0, rate: (p.commission_rate != null && p.commission_rate !== '') ? String(p.commission_rate) : (p.rate != null ? String(p.rate) : '') }));
      _intSetParticipantsList(mapped);
      _intSetParticipantsEditMode(mapped.length === 0);
      const mappedMembers = (result.members || []).map((m: any) => ({ userId: m.userId, displayName: m.nickname || m.user_nickname || m.name || m.username || m.userName || `成员 #${m.userId}`, memberRole: m.memberRole }));
      _intSetLedgerMembers(mappedMembers);
    } catch { toast.error('加载参与方失败'); _intSetParticipantsList([]); _intSetParticipantsEditMode(true); }
    finally { _intSetParticipantsLoading(false); }
  };
  // 内部 handleAddParticipant
  const _intHandleAddParticipant = (role: any) => {
    _intSetParticipantsList(list => { const usedIds = list.map(p => p.userId); const firstAvail = _intLedgerMembers.find(m => !usedIds.includes(m.userId)); return [...list, { userId: firstAvail?.userId ?? 0, displayName: firstAvail?.displayName ?? '', role, sortOrder: list.length, rate: '' }]; });
  };
  // 内部 handleSaveParticipants
  const _intHandleSaveParticipants = (orderId: number) => {
    const valid = _intParticipantsList.filter(p => p.userId > 0);
    _intSaveParticipantsMutation.mutate({ orderId, ledgerId, participants: valid.map((p, i) => ({
      userId: p.userId,
      role: (['owner', 'funder', 'borrower', 'broker'].includes(p.role) ? p.role : 'funder') as 'owner' | 'funder' | 'borrower' | 'broker',
      sortOrder: i,
      rate: (p.rate ?? '').toString().trim() || undefined,
    })) });
  };
  // 合并后的活跃值（父组件传入优先，否则用内部 fallback）
  const $showPaymentPanel = showPaymentPanel !== undefined ? showPaymentPanel : _intShowPayment;
  const $setShowPaymentPanel = setShowPaymentPanel !== undefined ? setShowPaymentPanel : _intSetShowPayment;
  const $paymentForm = paymentForm !== undefined ? paymentForm : _intPaymentForm;
  const $setPaymentForm = setPaymentForm !== undefined ? setPaymentForm : _intSetPaymentForm;
  const $editingPaymentId = editingPaymentId !== undefined ? editingPaymentId : _intEditingPaymentId;
  const $setEditingPaymentId = setEditingPaymentId !== undefined ? setEditingPaymentId : _intSetEditingPaymentId;
  const $showPaymentDatePicker = showPaymentDatePicker !== undefined ? showPaymentDatePicker : _intShowPaymentDatePicker;
  const $setShowPaymentDatePicker = setShowPaymentDatePicker !== undefined ? setShowPaymentDatePicker : _intSetShowPaymentDatePicker;
  const $addPaymentMutation = addPaymentMutation !== undefined ? addPaymentMutation : _intAddPaymentMutation;
  const $deletePaymentMutation = deletePaymentMutation !== undefined ? deletePaymentMutation : _intDeletePaymentMutation;
  const $interestPayments = selectedJointPaymentSegmentId
    ? (_jointSegmentInterestPayments as any[] | undefined)
    : (interestPayments !== undefined ? interestPayments : (_intInterestPayments as any[] | undefined));
  const $updateMutation = updateMutation !== undefined ? updateMutation : _intUpdateMutation;
  const $showParticipantsPanel = showParticipantsPanel !== undefined ? showParticipantsPanel : _intShowParticipants;
  const $participantsList = participantsList !== undefined ? participantsList : _intParticipantsList;
  const $setParticipantsList = setParticipantsList !== undefined ? setParticipantsList : _intSetParticipantsList;
  const $ledgerMembers = ledgerMembers !== undefined ? ledgerMembers : _intLedgerMembers;
  const $participantsLoading = participantsLoading !== undefined ? participantsLoading : _intParticipantsLoading;
  const $participantsEditMode = participantsEditMode !== undefined ? participantsEditMode : _intParticipantsEditMode;
  const $setParticipantsEditMode = setParticipantsEditMode !== undefined ? setParticipantsEditMode : _intSetParticipantsEditMode;
  const $saveParticipantsMutation = saveParticipantsMutation !== undefined ? saveParticipantsMutation : _intSaveParticipantsMutation;
  const $handleOpenParticipants = handleOpenParticipants !== undefined ? handleOpenParticipants : _intHandleOpenParticipants;
  const $handleAddParticipant = handleAddParticipant !== undefined ? handleAddParticipant : _intHandleAddParticipant;
  const $handleSaveParticipants = handleSaveParticipants !== undefined ? handleSaveParticipants : _intHandleSaveParticipants;
  const $handleDelete = handleDelete !== undefined ? handleDelete : (orderId: number) => _intDeleteMutation.mutate({ id: orderId, ledgerId });
  const $handleOpenEdit = handleOpenEdit !== undefined ? handleOpenEdit : (_order: any) => {};
  const requestSettleConfirmation = () => {
    if (onConfirmSettle !== undefined) {
      onConfirmSettle(order);
      return;
    }
    clearInternalSettlePrices();
    _intSetSettleInterestEndDate('');
    _intSetConfirmSettleId(Number(order.id));
  };
  const $getPaymentLabel = getPaymentLabel !== undefined ? getPaymentLabel : (val: string) => INTEREST_PAYMENT_OPTIONS.find(o => o.value === val)?.label || val;
  const $roleOptions = roleOptions !== undefined ? roleOptions : [
    { value: 'funder', label: '资方', color: '#3B82F6', defaultRateLabel: '利率' },
    { value: 'broker', label: '中间方', color: '#8B5CF6', defaultRateLabel: '佣金率' },
    { value: 'borrower', label: '借方', color: '#F59E0B', defaultRateLabel: '利率' },
  ];
  // ===== END 内部 fallback =====
  const { data: _cnyRateData } = trpc.exchange.getRate.useQuery(
    { fromcoin: "USDT", tocoin: "CNY", money: 1 },
    { enabled: !isSettlementFinal, staleTime: 30000, refetchInterval: 30000, refetchIntervalInBackground: false }
  );
  const cnyRate = getOrderUsdtCnyRate(isPricingFrozen, settlementSnapshot?.usdtCnyRate, _cnyRateData) ?? Number.NaN;
  // 当前个人视角的第一段和后续段均可独立加入该用户全部跨订单共享订单。
  // 参与者自己的快照同样只进入参与者自己的池；“他人”视角则永不加入。
  const isSharedPoolSegmentView = String((order as any)._sharedPoolSegmentId || (order as any).joint_segment_id || '__primary__') !== '__primary__';
  const orderShareMode = _isOtherPerspective
    ? 'none'
    : (jointSegmentMode || isSharedPoolSegmentView
      ? ((order as any).collateral_share_mode || 'none')
      : (primaryJointCrossOrderShareSelected ? 'self' : ((order as any).collateral_share_mode || 'none')));
  const usesJointSegmentSharedCollateral = false;
  const hasJointSegmentSharedCollateralSelection = false;
  const usesJointInternalSharedCollateral = false;
  const showsJointInternalSharedCollateral = false;
  const sharedCollateralViewUserId = Number(_jointSegmentScopeUserId || order.user_id);
  const { data: sharedPoolInfo } = trpc.ledger.funderGetSharedCollateralPool.useQuery(
    { ledgerId, userId: sharedCollateralViewUserId },
    {
      // 共享池汇总仅供担保缺口说明弹窗使用；长列表不再逐卡请求/轮询完整池。
      // 初始本金口径同样要读取共享选择的成员与担保物；仅用于展示，
      // 其最终缺口仍由本订单的本金与利息独立计算。
      enabled: !isSettlementFinal && ledgerId > 0 && orderShareMode === 'self' && (showCollateralInfo || showCollateralGapFormulaInfo),
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );
  // 联合订单可在共享池中出现多段，因此弹窗映射使用“订单ID:段ID”。
  const nonSharedOrderSourcesByMemberKey = new Map<string, any>(
    (Array.isArray((sharedPoolInfo as any)?.nonSharedOrderCardSources)
      ? (sharedPoolInfo as any).nonSharedOrderCardSources
      : []
    ).map((sourceOrder: any) => [String(sourceOrder._sharedPoolMemberKey || `${Number(sourceOrder.id)}:${String(sourceOrder._sharedPoolSegmentId || '__primary__')}`), sourceOrder])
  );
  const sharedOrderSourcesByMemberKey = new Map<string, any>(
    (Array.isArray((sharedPoolInfo as any)?.sharedOrderCardSources)
      ? (sharedPoolInfo as any).sharedOrderCardSources
      : []
    ).map((sourceOrder: any) => [String(sourceOrder._sharedPoolMemberKey || `${Number(sourceOrder.id)}:${String(sourceOrder._sharedPoolSegmentId || '__primary__')}`), sourceOrder])
  );
  // 第③项的每笔持仓差额由同一张订单卡回传：订单卡最终缺口中已包含该笔担保物，
  // 因此扣除同次计算的担保物，不能用共享池稍早的担保价；第④项统一加回池资产。
  const sharedOwnerOrders = (Array.isArray((sharedPoolInfo as any)?.orders)
    ? (sharedPoolInfo as any).orders
    : []
  ).map((summaryOrder: any) => {
    const orderId = Number(summaryOrder.orderId ?? summaryOrder.id);
    const memberKey = String(summaryOrder.memberKey || `${orderId}:${String(summaryOrder.jointSegmentId || '__primary__')}`);
    const sourceOrder = sharedOrderSourcesByMemberKey.get(memberKey) ?? null;
    const finalGap = readConfirmedExposureGap(popupFinalGapByOrderId[memberKey]?.finalGap);
    return {
      ...summaryOrder,
      orderId,
      memberKey,
      sourceOrder,
      finalGap,
      holdingGap: readConfirmedHoldingGap(finalGap, popupFinalGapByOrderId[memberKey]?.collateralValueU),
    };
  }).filter((candidate: any) => Number.isFinite(candidate.orderId));
  const sharedHoldingGapReady = sharedOwnerOrders.length > 0
    && sharedOwnerOrders.every((candidate: any) => readConfirmedExposureGap(candidate.holdingGap) !== null);
  const sharedHoldingGapTotal = sharedOwnerOrders.reduce((sum: number, candidate: any) => {
    const gap = readConfirmedExposureGap(candidate.holdingGap);
    return gap === null ? sum : sum + gap;
  }, 0);
  const nonSharedOwnerOrders = (Array.isArray((sharedPoolInfo as any)?.nonSharedOrders)
    ? (sharedPoolInfo as any).nonSharedOrders
    : []
  ).map((summaryOrder: any) => {
    const orderId = Number(summaryOrder.orderId ?? summaryOrder.id);
    const memberKey = String(summaryOrder.memberKey || `${orderId}:${String(summaryOrder.jointSegmentId || '__primary__')}`);
    return {
      ...summaryOrder,
      orderId,
      memberKey,
      sourceOrder: nonSharedOrderSourcesByMemberKey.get(memberKey) ?? null,
      collateralGap: readConfirmedExposureGap(popupFinalGapByOrderId[memberKey]?.finalGap),
    };
  }).filter((candidate: any) => Number.isFinite(candidate.orderId));
  const nonSharedGapReady = nonSharedOwnerOrders.every((candidate: any) => readConfirmedExposureGap(candidate.collateralGap) !== null);
  const nonSharedGapTotal = nonSharedOwnerOrders.reduce((sum: number, candidate: any) => {
    const gap = readConfirmedExposureGap(candidate.collateralGap);
    return gap !== null ? sum + gap : sum;
  }, 0);
  // 订单模式共享担保弹窗：⑤优先打开自身用于最终缺口的同一份原订单输入，
  // 防止当前列表中的参与者快照或简化对象替换掉用户正在核对的订单卡。
  const clickedOrder = clickedOrderNo ? (
    nonSharedOwnerOrders.find((candidate: any) => (candidate.orderNo ?? candidate.order_no) === clickedOrderNo)?.sourceOrder
    || sharedOwnerOrders.find((candidate: any) => (candidate.orderNo ?? candidate.order_no) === clickedOrderNo)?.sourceOrder
    || (allOrders ?? []).find((o: any) => o.order_no === clickedOrderNo)
    || (() => {
      const poolOrder = ((sharedPoolInfo as any)?.orders ?? []).find((o: any) => o.orderNo === clickedOrderNo);
      if (!poolOrder) return null;
      return {
        id: poolOrder.orderId,
        order_no: poolOrder.orderNo,
        coin: poolOrder.coin,
        amount: poolOrder.principal,
        buy_price: poolOrder.buyPrice,
        buy_quantity: poolOrder.quantity,
        interest_base: poolOrder.principal,
        interest_rate_annual: 0,
        collateral_assets: JSON.stringify(poolOrder.collateralAssets ?? []),
        collateral_share_mode: poolOrder.shareMode || 'self',
        principal_lent_out: poolOrder.principalLentOut ? 1 : 0,
        display_config: JSON.stringify({ collateralRiskFormula: poolOrder.collateralRiskFormula }),
        asset_type: poolOrder.assetType || 'crypto',
        status: 'active',
        user_id: sharedCollateralViewUserId,
        ledger_id: ledgerId,
      };
    })()
  ) : null;
  // 解析37号数据来源。盈亏、担保、待结利息、已结利息标签均可分别选择；旧订单只存tagName时兼容回退。
  const _parsedCollateralSource = useMemo(() => {
    try {
      const cs = (order as any).collateral_source;
      if (!cs) return null;
      const parsed = typeof cs === 'string' ? JSON.parse(cs) : cs;
      if (parsed && parsed.tagName && (parsed.ledgerId || parsed.stockPnlSource === 'manual_positions')) return parsed as {
        ledgerId: number; tagName: string; floatingPnlTagName?: string;
        floatingPnlCalculationMode?: 'raw_net_pnl' | 'initial_minus_latest' | 'leveraged_net_pnl'; collateralTagName?: string; marginRateTagName?: string;
        pendingInterestTagName?: string; paidInterestTagName?: string; interestTagName?: string;
        useFloatingPnl?: boolean; useCollateral?: boolean; useMarginRate?: boolean; usePendingInterest?: boolean; usePaidInterest?: boolean; useInterest?: boolean;
        stockPnlSource?: 'manual_positions'; stockPnlCalculationMode?: 'position_cost' | 'total_capital'; stockTotalCapital?: string | number; stockCapitalCurrency?: 'CNY' | 'USD'; stockPnlCoefficient?: number; stockPositions?: Array<{ name?: string; symbol?: string; buyPrice?: string; sellPrice?: string; quantity?: string; latestPrice?: string; latestPriceDate?: string; latestPriceUpdatedAt?: string; initialPrice?: string; initialPriceDate?: string }>;
      };
    } catch {}
    return null;
  }, [(order as any).collateral_source]);
  const sourceIsLedger37 = Number(_parsedCollateralSource?.ledgerId) === 37;
  // 始终引用保存的52订单及当前个人卡scope，不切换为37拥有者身份。
  // 未保存预览（无正整数id）和非52订单沿用原请求，不伪造订单引用。
  const reference52UserId = Number((order as any).joint_segment_owner_user_id || _jointSegmentScopeUserId || 0);
  const reference52: Ledger37OrderReferenceScope | undefined = Number(ledgerId) === 52
    && sourceIsLedger37 && Number.isInteger(Number(order.id)) && Number(order.id) > 0
    && Number.isInteger(reference52UserId) && reference52UserId > 0
    ? { orderId: Number(order.id), userId: reference52UserId }
    : undefined;
  const reference52Input = reference52 ? { reference52 } : {};
  const linkedPnlTagName = _parsedCollateralSource?.floatingPnlTagName
    || (sourceIsLedger37 && _parsedCollateralSource?.useFloatingPnl !== false ? _parsedCollateralSource?.tagName : '');
  // 未配置时按新版默认的“今日余额 − 初始金额”处理；倍数后的净值盈亏仅在管理员显式选择后使用。
  const floatingPnlCalculationMode = _parsedCollateralSource?.floatingPnlCalculationMode === 'leveraged_net_pnl'
    ? 'leveraged_net_pnl'
    : 'raw_net_pnl';
  const linkedCollateralTagName = _parsedCollateralSource?.collateralTagName
    || (sourceIsLedger37 && _parsedCollateralSource?.useCollateral !== false ? _parsedCollateralSource?.tagName : '');
  // 保证金率仅在管理员显式选择37号标签后才引用；未选择时继续沿用52号订单自身的计算口径。
  const linkedMarginRateTagName = sourceIsLedger37 && _parsedCollateralSource?.useMarginRate === true
    ? String(_parsedCollateralSource?.marginRateTagName || '').trim()
    : '';
  const hasExternalMarginRateReference = !!linkedMarginRateTagName;
  // 待结、已结利息必须显式选择。旧 interestTagName/useInterest 仅兼容为“已结引用”，
  // 不会在升级后被误解为待结利息来源。
  const linkedPendingInterestTagName = _parsedCollateralSource?.pendingInterestTagName
    || (sourceIsLedger37 && _parsedCollateralSource?.usePendingInterest === true ? _parsedCollateralSource?.tagName : '');
  const linkedPaidInterestTagName = _parsedCollateralSource?.paidInterestTagName
    || _parsedCollateralSource?.interestTagName
    || (sourceIsLedger37 && (_parsedCollateralSource?.usePaidInterest === true || _parsedCollateralSource?.useInterest === true) ? _parsedCollateralSource?.tagName : '');
  const hasExternalPendingInterest = Number(_parsedCollateralSource?.ledgerId) === 37 && !!linkedPendingInterestTagName;
  const hasExternalPaidInterest = Number(_parsedCollateralSource?.ledgerId) === 37 && !!linkedPaidInterestTagName;
  const hasExternalInterest = hasExternalPendingInterest || hasExternalPaidInterest;
  const hasExternalDataSource = !!(linkedPnlTagName || linkedCollateralTagName || linkedMarginRateTagName || linkedPendingInterestTagName || linkedPaidInterestTagName);
  const hasExternalCollateral = !!linkedCollateralTagName;
  const manualStockPnlCalculationMode = _parsedCollateralSource?.stockPnlCalculationMode === 'total_capital'
    ? 'total_capital'
    : 'position_cost';
  const manualStockTotalCapital = Number(_parsedCollateralSource?.stockTotalCapital);
  const manualStockCapitalCurrency = String(_parsedCollateralSource?.stockCapitalCurrency || '').toUpperCase() === 'USD' ? 'USD' : 'CNY';
  const hasManualStockTotalCapital = Number.isFinite(manualStockTotalCapital) && manualStockTotalCapital > 0;
  const manualStockPositions = useMemo(() => Array.isArray(_parsedCollateralSource?.stockPositions)
    ? _parsedCollateralSource.stockPositions
      .map((position) => ({
        name: String(position?.name || '').trim().slice(0, 48),
        symbol: String(position?.symbol || '').trim().toUpperCase(),
        buyPrice: Number(position?.buyPrice),
        sellPrice: position?.sellPrice === '' || position?.sellPrice === null || position?.sellPrice === undefined ? null : Number(position.sellPrice),
        quantity: Number(position?.quantity),
        // 兼容刚上线阶段已存的 initialPrice：仅作为没有盘尾快照前的首笔最新价兜底。
        latestPrice: Number(position?.latestPrice ?? position?.initialPrice),
        latestPriceDate: String(position?.latestPriceDate || position?.initialPriceDate || ''),
        latestPriceUpdatedAt: String(position?.latestPriceUpdatedAt || ''),
      }))
      .filter((position) => /^[A-Z][A-Z0-9.\-]{0,14}$|^\d{6}\.(?:SH|SZ|BJ)$/.test(position.symbol))
      .filter((position) => (manualStockPnlCalculationMode === 'total_capital' || (Number.isFinite(position.buyPrice) && position.buyPrice > 0)) && (position.sellPrice === null || (Number.isFinite(position.sellPrice) && position.sellPrice > 0)) && Number.isFinite(position.quantity) && position.quantity > 0)
    : [], [_parsedCollateralSource, manualStockPnlCalculationMode]);
  const isManualStockPnlSource = (order as any).asset_type === 'stock'
    && _parsedCollateralSource?.stockPnlSource === 'manual_positions'
    && manualStockPositions.length > 0
    && (manualStockPnlCalculationMode !== 'total_capital' || hasManualStockTotalCapital);
  // 系数作用于组合的原始盈亏合计，而非逐只股票；缺省/历史订单始终按 1 倍兼容。
  const manualStockPnlCoefficient = useMemo(() => {
    const coefficient = Number(_parsedCollateralSource?.stockPnlCoefficient);
    return Number.isFinite(coefficient) && coefficient > 0 && coefficient <= 100000 ? coefficient : 1;
  }, [_parsedCollateralSource]);
  // 美股报价/账户初始美元额度是真实USD，不得使用USDT/CNY当作USD/CNY。
  const { data: usdCnyRateData } = trpc.exchange.getRate.useQuery(
    { fromcoin: 'USD', tocoin: 'CNY', money: 1 },
    { enabled: !isPricingFrozen && isManualStockPnlSource, staleTime: 30000, refetchInterval: 30000 },
  );
  const usdCnyRate = isPricingFrozen
    ? (finitePositive((settlementSnapshot as any)?.usdCnyRate) ?? Number.NaN)
    : (getUsdCnyRate(usdCnyRateData) ?? Number.NaN);
  const manualStockSymbols = useMemo(() => manualStockPositions.map((position) => position.symbol), [manualStockPositions]);
  const manualStockCloseQuery = (trpc as any).getManualStockCloseSnapshots.useQuery(
    { symbols: manualStockSymbols },
    { enabled: shouldLoadRemoteDetails && isManualStockPnlSource && manualStockSymbols.length > 0, staleTime: 60_000, refetchInterval: 60_000, refetchIntervalInBackground: false },
  );

  // 两个标签独立查询：盈亏只读净值，担保只读逐笔保证金；若选了同一标签，数据口径仍相同。
  const { data: _pnlTagConfig, error: pnlConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedPnlTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && !!linkedPnlTagName, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _pnlTagSummary, error: pnlSummaryError } = (trpc.ledger as any).getTagSummary.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedPnlTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && !!linkedPnlTagName, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _collateralTagConfig, error: collateralConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedCollateralTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && !!linkedCollateralTagName, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _collateralTagSummary, error: collateralSummaryError } = (trpc.ledger as any).getTagSummary.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedCollateralTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && !!linkedCollateralTagName, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _marginRateTagConfig, error: marginRateConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedMarginRateTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalMarginRateReference, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _marginRateTagSummary, error: marginRateSummaryError } = (trpc.ledger as any).getTagSummary.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedMarginRateTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalMarginRateReference, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  // 37号原页面与52引用页共享同一个服务端估值快照，禁止两边各自用不同时间点的ETH价格重算。
  const { data: _canonicalCollateralValuation, error: collateralValuationError } = (trpc.ledger as any).getTagMarginValuation.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedCollateralTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalCollateral && !!linkedCollateralTagName, staleTime: 60_000, refetchInterval: 60_000, refetchIntervalInBackground: false, refetchOnWindowFocus: false }
  );
  const { data: _canonicalMarginRateValuation, error: marginRateValuationError } = (trpc.ledger as any).getTagMarginValuation.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedMarginRateTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalMarginRateReference, staleTime: 60_000, refetchInterval: 60_000, refetchIntervalInBackground: false, refetchOnWindowFocus: false }
  );
  // 结清时37引用全部改读快照，不能由当前账本数据重建历史余额、担保或利息。
  const frozenExternal37Tags = isPricingFrozen && settlementSnapshot?.external37?.tags && typeof settlementSnapshot.external37.tags === 'object'
    ? settlementSnapshot.external37.tags as Record<string, any>
    : null;
  const frozenExternal37Tag = (tagName: string) => frozenExternal37Tags?.[tagName] ?? null;
  const effectivePnlTagConfig = isPricingFrozen ? frozenExternal37Tag(linkedPnlTagName)?.config : _pnlTagConfig;
  const effectivePnlTagSummary = isPricingFrozen ? frozenExternal37Tag(linkedPnlTagName)?.summary : _pnlTagSummary;
  const effectiveCollateralTagConfig = isPricingFrozen ? frozenExternal37Tag(linkedCollateralTagName)?.config : _collateralTagConfig;
  const effectiveCollateralTagSummary = isPricingFrozen ? frozenExternal37Tag(linkedCollateralTagName)?.summary : _collateralTagSummary;
  const effectiveCollateralValuation = isPricingFrozen ? frozenExternal37Tag(linkedCollateralTagName)?.marginValuation : _canonicalCollateralValuation;
  const effectiveMarginRateTagConfig = isPricingFrozen ? frozenExternal37Tag(linkedMarginRateTagName)?.config : _marginRateTagConfig;
  const effectiveMarginRateTagSummary = isPricingFrozen ? frozenExternal37Tag(linkedMarginRateTagName)?.summary : _marginRateTagSummary;
  const effectiveMarginRateValuation = isPricingFrozen ? frozenExternal37Tag(linkedMarginRateTagName)?.marginValuation : _canonicalMarginRateValuation;
  // 与37号右侧“剩余保证金占基数比”完全一致：
  // (最新余额 − 初始金额) × 账号倍率 + 已付保证金，再除以37号保证金基数；
  // 未设置基数时，沿用37号页的“占余额”降级口径。
  const referencedMarginRate = useMemo(() => {
    if (!hasExternalMarginRateReference) return { percent: null as number | null, denominator: 'base' as 'base' | 'balance' | null };
    const canonicalTotalCny = readConfirmedExposureGap((effectiveMarginRateValuation as any)?.totalCny) ?? Number.NaN;
    const valuationReady = effectiveMarginRateValuation !== undefined;
    const latestBalance = readLedgerTagHoldingValue(effectiveMarginRateTagSummary) ?? Number.NaN;
    if (!valuationReady || !Number.isFinite(canonicalTotalCny) || !Number.isFinite(latestBalance)) {
      return { percent: null as number | null, denominator: null as 'base' | 'balance' | null };
    }
    const initialAmount = Number((effectiveMarginRateTagConfig as any)?.initial_amount ?? 0) || 0;
    const accountMultiplier = Number((effectiveMarginRateTagConfig as any)?.account_multiplier ?? 1) || 1;
    const remainingMarginCny = (latestBalance - initialAmount) * accountMultiplier + canonicalTotalCny;
    const marginBase = Number((effectiveMarginRateTagConfig as any)?.margin_base ?? 0) || 0;
    if (marginBase > 0) return { percent: remainingMarginCny / marginBase * 100, denominator: 'base' as const };
    if (latestBalance > 0) return { percent: canonicalTotalCny / latestBalance * 100, denominator: 'balance' as const };
    return { percent: null as number | null, denominator: null as 'base' | 'balance' | null };
  }, [hasExternalMarginRateReference, effectiveMarginRateValuation, effectiveMarginRateTagConfig, effectiveMarginRateTagSummary]);
  // 与 RightInterestDetail 共用同一份标签分段；待结、已结分别拉取，允许引用不同标签。
  const { data: _linkedPendingInterestPeriods, error: pendingInterestPeriodsError } = (trpc.ledger as any).getTagInterestPeriods.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedPendingInterestTagName, ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalPendingInterest, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _linkedPaidInterestPeriods, error: paidInterestPeriodsError } = (trpc.ledger as any).getTagInterestPeriods.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedPaidInterestTagName, ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalPaidInterest, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const { data: _pendingInterestTagConfig, error: pendingInterestConfigError } = trpc.ledger.getTagConfig.useQuery(
    { ledgerId: _parsedCollateralSource?.ledgerId ?? 0, tagName: linkedPendingInterestTagName || '', ...reference52Input },
    { enabled: shouldLoadRemoteDetails && hasExternalPendingInterest, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  const externalPnlReadError = !isSettlementFinal && sourceIsLedger37 && !!linkedPnlTagName && !!(pnlConfigError || pnlSummaryError);
  const externalCollateralReadError = !isSettlementFinal && sourceIsLedger37 && hasExternalCollateral && !!(collateralConfigError || collateralSummaryError || collateralValuationError);
  const externalMarginRateReadError = !isSettlementFinal && sourceIsLedger37 && hasExternalMarginRateReference && !!(marginRateConfigError || marginRateSummaryError || marginRateValuationError);
  const externalPendingInterestReadError = !isSettlementFinal && hasExternalPendingInterest && !!(pendingInterestPeriodsError || pendingInterestConfigError);
  const externalPaidInterestReadError = !isSettlementFinal && hasExternalPaidInterest && !!paidInterestPeriodsError;
  const externalInterestReadError = externalPendingInterestReadError || externalPaidInterestReadError;
  const external37ReadError = externalPnlReadError || externalCollateralReadError || externalMarginRateReadError || externalInterestReadError;
  const effectivePendingInterestPeriods = isPricingFrozen ? frozenExternal37Tag(linkedPendingInterestTagName)?.interestPeriods : _linkedPendingInterestPeriods;
  const effectivePaidInterestPeriods = isPricingFrozen ? frozenExternal37Tag(linkedPaidInterestTagName)?.interestPeriods : _linkedPaidInterestPeriods;
  const effectivePendingInterestTagConfig = isPricingFrozen ? frozenExternal37Tag(linkedPendingInterestTagName)?.config : _pendingInterestTagConfig;
  const linkedCollateralMarginRecords = useMemo(() => {
    const configured = parseTagMarginRecords((effectiveCollateralTagConfig as any)?.margin_by_coin);
    if (configured.length > 0) return configured;
    return parseTagMarginRecords((effectiveCollateralTagSummary as any)?.marginByCoin);
  }, [effectiveCollateralTagConfig, effectiveCollateralTagSummary]);
  const linkedCollateralMarginStockSymbols = useMemo(
    () => getTagMarginStockSymbols(linkedCollateralMarginRecords),
    [linkedCollateralMarginRecords],
  );
  const linkedCollateralStockCloseQuery = (trpc as any).getManualStockCloseSnapshots.useQuery(
    { symbols: linkedCollateralMarginStockSymbols },
    { enabled: shouldLoadRemoteDetails && hasExternalCollateral && linkedCollateralMarginStockSymbols.length > 0, staleTime: 60_000, refetchInterval: 60_000, refetchIntervalInBackground: false },
  );
  const linkedCollateralStockQuotes = ((linkedCollateralStockCloseQuery.data as any)?.quotes ?? {}) as Record<string, { price?: number; currency?: string; priceDate?: string; updatedAt?: string }>;
  const { data: _extCryptoPricesRaw } = trpc.getCryptoPrices.useQuery(undefined, {
    enabled: shouldLoadRemoteDetails && hasExternalDataSource, refetchInterval: 30_000, staleTime: 25_000, refetchIntervalInBackground: false,
  });
  // 读取三份独立数据：担保标签的逐笔保证金总值、按管理员口径显示的浮盈、
  // 以及37标签自己的真实当前持仓值。最后一项不能由倍率后浮盈反推。
  // 52订单的利息和借出本金不属于37号标签，仍在风险公式中另行处理。
  const { extValuationCnyRate: extTagValuationCnyRate, extCollateralValueU: extTagCollateralValueU, extCollateralValueCny: extTagCollateralValueCny, extFloatingPnlU: extTagFloatingPnlU, extHoldingValueU: extTagHoldingValueU, extHoldingValueCny: extTagHoldingValueCny, extHoldingValueDate: extTagHoldingValueDate } = useMemo(() => {
    const _canonicalCnyRate = Number((effectiveCollateralValuation as any)?.usdtCnyRate || 0);
    const _cnyR = isPricingFrozen
      ? (finitePositive(_canonicalCnyRate) ?? finitePositive(cnyRate) ?? Number.NaN)
      : (getUsdtCnyRateFromPrices(_extCryptoPricesRaw) ?? finitePositive(cnyRate) ?? Number.NaN);
    const _pricesMap = (_extCryptoPricesRaw as any)?.prices ?? {};
    const _prices: Record<string, number> = {};
    for (const [k, v] of Object.entries(_pricesMap)) { _prices[k] = Number(v) * _cnyR; }
    _prices['USDT'] = _cnyR;
    _prices['CNY'] = 1;
    const _toCNY = (m: string | number, coin: string) => {
      const n = typeof m === 'number' ? m : parseFloat(m as string);
      if (isNaN(n) || n === 0) return 0;
      const normalizedCoin = String(coin || 'CNY').trim().toUpperCase();
      if (['CNY', 'RMB', '人民币', '元'].includes(normalizedCoin)) return n;
      return n * (_prices[normalizedCoin] ?? Number.NaN);
    };
    const canonicalMarginTotalCny = readConfirmedExposureGap((effectiveCollateralValuation as any)?.totalCny) ?? Number.NaN;
    const canonicalMarginValuationReady = effectiveCollateralValuation !== undefined;
    const locallyComputedMarginTotalCny = (() => {
      if (!linkedCollateralTagName || !effectiveCollateralTagConfig || _cnyR <= 0) return null;
      let allKnown = true;
      const total = linkedCollateralMarginRecords.reduce((sum, item) => {
        if (item.assetType === 'stock') {
          const value = getTagMarginStockMarketValue(item, linkedCollateralStockQuotes);
          if (value === null) { allKnown = false; return sum; }
          return sum + value;
        }
        return sum + _toCNY(item.amount, item.coin);
      }, 0);
      return allKnown && Number.isFinite(total) ? total : null;
    })();
    // 外部37号担保一律等待同一份权威快照，不能先闪现一组由52前端自行估出的数。
    const marginTotalCny = hasExternalCollateral && linkedCollateralTagName
      ? (canonicalMarginValuationReady && Number.isFinite(canonicalMarginTotalCny) ? canonicalMarginTotalCny : null)
      : Number.isFinite(canonicalMarginTotalCny)
      ? canonicalMarginTotalCny
      : locallyComputedMarginTotalCny;
    const floatingPnlCny = (() => {
      if (!linkedPnlTagName || !effectivePnlTagConfig) return null;
      const balanceNum = readLedgerTagHoldingValue(effectivePnlTagSummary);
      if (balanceNum === null || !Number.isFinite(balanceNum)) return null;
      const initialNum = Number((effectivePnlTagConfig as any).initial_amount || 0) || 0;
      const multiplierNum = Number((effectivePnlTagConfig as any).account_multiplier || 1) || 1;
      return floatingPnlCalculationMode === 'leveraged_net_pnl'
        ? (balanceNum - initialNum) * multiplierNum
        : balanceNum - initialNum;
    })();
    const holdingValueCny = (() => {
      if (!linkedPnlTagName) return null;
      return readLedgerTagHoldingValue(effectivePnlTagSummary);
    })();
    return {
      extValuationCnyRate: _cnyR,
      extCollateralValueU: marginTotalCny === null || finitePositive(_cnyR) === null ? null : marginTotalCny / _cnyR,
      // 37号保证金的人民币总值必须作为原值传递。52只展示同一次行情估值的
      // CNY/U双值，不能先折成U后再用另一条USD/CNY接口反推人民币。
      extCollateralValueCny: marginTotalCny,
      extFloatingPnlU: floatingPnlCny === null || finitePositive(_cnyR) === null ? null : floatingPnlCny / _cnyR,
      extHoldingValueU: holdingValueCny === null || finitePositive(_cnyR) === null ? null : holdingValueCny / _cnyR,
      // 人民币视图必须直接展示37返回的原始市值，不能经不同汇率源往返折算。
      extHoldingValueCny: holdingValueCny,
      extHoldingValueDate: String((effectivePnlTagSummary as any)?.currentHoldingValue?.updatedDate ?? (effectivePnlTagSummary as any)?.latestBalance?.recordDate ?? '').slice(0, 10) || null,
    };
  }, [linkedPnlTagName, linkedCollateralTagName, floatingPnlCalculationMode, effectivePnlTagConfig, effectivePnlTagSummary, effectiveCollateralTagConfig, effectiveCollateralTagSummary, effectiveCollateralValuation, isPricingFrozen, cnyRate, _extCryptoPricesRaw, linkedCollateralMarginRecords, linkedCollateralStockQuotes]);

  // 37号标签同时记录“应收”和“已付”：普通自动分段与手工加息都属于待结，
  // 只有负数手工分段（37页的“计入已付”）才是52号订单可引用的已结利息。
  // 两者均不读取37号页面的净欠息/上欠，避免把已付后的余额错显示成任一独立字段。
  const linked37PendingInterestCny = useMemo(() => {
    if (!hasExternalPendingInterest) return null;
    if (!Array.isArray(effectivePendingInterestPeriods)) return null;
    const pauseDate = (effectivePendingInterestTagConfig as any)?.pause_date || null;
    const settlementInterestEndDate = isPricingFrozen ? String(settlementSnapshot?.interestEndDate || '').slice(0, 10) : null;
    const calcPeriodDays = (startDate: unknown, endDate: unknown) => {
      const startText = String(startDate || '').slice(0, 10);
      const beijingToday = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const endText = String(endDate || pauseDate || settlementInterestEndDate || beijingToday).slice(0, 10);
      const [sy, sm, sd] = startText.split('-').map(Number);
      const [ey, em, ed] = endText.split('-').map(Number);
      const start = new Date(sy, sm - 1, sd).getTime();
      const end = new Date(ey, em - 1, ed).getTime();
      return Number.isFinite(start) && Number.isFinite(end) && end >= start ? Math.floor((end - start) / 86_400_000) + 1 : 0;
    };
    return (effectivePendingInterestPeriods as any[])
      .filter((period: any) => period?.tag_name === linkedPendingInterestTagName)
      .reduce((sum: number, period: any) => {
        const principal = Number(period?.principal || 0);
        const isManual = period?.is_manual === 1 || period?.is_manual === '1' || period?.is_manual === true;
        if (isManual) return principal > 0 ? sum + principal : sum;
        const annualRate = Number(period?.annual_rate || 0);
        const days = calcPeriodDays(period?.start_date, period?.end_date || null);
        return principal > 0 && annualRate > 0 && days > 0 ? sum + principal * (annualRate / 100 / 365) * days : sum;
      }, 0);
  }, [hasExternalPendingInterest, effectivePendingInterestPeriods, effectivePendingInterestTagConfig, linkedPendingInterestTagName, isPricingFrozen, settlementSnapshot]);
  const linked37PaidInterestCny = useMemo(() => {
    if (!hasExternalPaidInterest) return null;
    if (!Array.isArray(effectivePaidInterestPeriods)) return null;
    return (effectivePaidInterestPeriods as any[])
      .filter((period: any) => {
        const isManual = period?.is_manual === 1 || period?.is_manual === '1' || period?.is_manual === true;
        return period?.tag_name === linkedPaidInterestTagName && isManual && Number(period?.principal || 0) < 0;
      })
      .reduce((sum: number, period: any) => {
        const principal = Number(period?.principal || 0);
        return sum + Math.abs(principal);
      }, 0);
  }, [hasExternalPaidInterest, effectivePaidInterestPeriods, linkedPaidInterestTagName]);

  // ===== 担保物快捷编辑面板 =====
  type QuickCollateralItem = { coin: string; qty: string; note?: string; source?: 'wallet' };
  const isQuickWalletCollateral = (asset: Partial<QuickCollateralItem> | null | undefined) =>
    asset?.source === 'wallet' || asset?.note === '钱包担保冻结';
  const [showCollateralPanel, setShowCollateralPanel] = useState(false);
  // 手工与钱包担保分别编辑、分别保存。仅在展示/通用保存时合并，避免手工删除误解除钱包冻结。
  const [collateralEditItems, setCollateralEditItems] = useState<QuickCollateralItem[]>([]);
  const [walletCollateralEditItems, setWalletCollateralEditItems] = useState<QuickCollateralItem[]>([]);
  const [initialCollateralSignature, setInitialCollateralSignature] = useState('[]');
  // 每条担保物独立的约等于显示配置：{ "0": "U", "1": "hidden", ... }
  const [collateralItemApprox, setCollateralItemApprox] = useState<Record<string, string>>({});
  // 多笔担保总值的独立约等于显示配置
  const [collateralTotalApprox, setCollateralTotalApprox] = useState<string>('U');
  // 快捷面板须与完整订单编辑保持相同的担保显示开关，不能只保存估值单位而遗漏字段可见性。
  const [collateralVisibility, setCollateralVisibility] = useState({
    collateralCoin: true,
    collateralValue: true,
    collateral: true,
    marginRate: true,
  });
  const [quickStockManualCollateralValueDisplay, setQuickStockManualCollateralValueDisplay] = useState<'U' | 'CNY'>('CNY');
  const [quickExternalCollateralValueDisplay, setQuickExternalCollateralValueDisplay] = useState<'CRYPTO' | 'U' | 'CNY'>('CNY');
  // 主缺口值固定随资产类型显示；该状态只控制下方“≈”折算行。
  const [quickCollateralGapApprox, setQuickCollateralGapApprox] = useState<'hidden' | 'U' | 'CNY'>('hidden');
  const [collateralMarginAlertThreshold, setCollateralMarginAlertThreshold] = useState('');
  const _intSaveCollateralMutation = trpc.ledger.financeUpdateOrder.useMutation({
    onSuccess: () => {
      toast.success('担保已保存');
      void trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId });
      void trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
    },
    onError: (err) => toast.error(err.message),
  });
  // 有 participantInfo 表示当前卡片已经是某位共同拥有者或参与者的独立订单视图。
  // 快捷保存必须写入该人的快照，不能回写主订单后再被个人快照覆盖。
  const quickViewParticipantUserId = Number((order as any).participantInfo?.userId ?? (order as any).participantInfo?.user_id ?? 0) || null;
  const quickWalletCollateralUserId = quickViewParticipantUserId || Number((order as any).user_id || 0);
  const quickWalletCollateralBalancesQuery = trpc.ledger.funderGetWalletCollateralBalances.useQuery(
    { ledgerId: 52, userId: Math.max(1, quickWalletCollateralUserId) },
    {
      enabled: showCollateralPanel && ledgerId === 52 && quickWalletCollateralUserId > 0,
      staleTime: 0,
    },
  );
  const quickWalletCollateralAmountsReady = quickWalletCollateralBalancesQuery.isSuccess && !quickWalletCollateralBalancesQuery.isError
    && !isSettlementFinal && selectFunderWalletCollateralDisplay(order, []).state === 'loaded';
  const _intSaveWalletCollateralMutation = trpc.ledger.funderSaveWalletCollateral.useMutation({
    onSuccess: () => {
      toast.success('钱包担保已冻结保存');
      void trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId });
      void trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
      quickWalletCollateralBalancesQuery.refetch();
    },
    onError: (err) => toast.error(err.message),
  });
  const normalizeQuickCollateralAssets = (assets: QuickCollateralItem[]) => assets
    .filter(asset => asset.coin && asset.qty !== '' && !isNaN(parseFloat(asset.qty)))
    .map(asset => ({
      coin: String(asset.coin),
      qty: String(asset.qty),
      note: asset.note || '',
      ...(asset.source === 'wallet' ? { source: 'wallet' as const } : {}),
    }));
  const selectedJointCollateralSegment = findJointOrderSegmentByStableId(selectedJointCollateralSegmentId);
  const getSegmentWalletCollateralItems = (segmentId: string, sourceOwnerUserId?: unknown): QuickCollateralItem[] => {
    const ownerId = Number(sourceOwnerUserId || selectedJointCollateralSegment?.owner_user_id || quickWalletCollateralUserId || 0);
    const contributors = Array.isArray((order as any).wallet_collateral_contributors) ? (order as any).wallet_collateral_contributors : [];
    return contributors
      .filter((contributor: any) => !ownerId || Number(contributor?.userId) === ownerId)
      .flatMap((contributor: any) => Array.isArray(contributor?.assets) ? contributor.assets : [])
      .filter((asset: any) => String(asset?.jointSegmentId || '__primary__') === segmentId)
      .map((asset: any) => ({ coin: String(asset.coin || '').toUpperCase(), qty: String(asset.qty ?? ''), source: 'wallet' as const, note: '钱包担保冻结' }));
  };
  const loadQuickCollateralEditor = (source: Record<string, any>, segmentId = '__primary__') => {
    // 手工担保与钱包冻结担保必须分开加载，两个区域各自只操作自己的条目。
    let allItems: QuickCollateralItem[] = [];
    try {
      const raw = source.collateral_assets;
      if (raw) {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed)) {
          allItems = parsed.map((a: any) => ({
            coin: a.coin || 'BTC',
            qty: String(a.qty ?? ''),
            note: a.note || '',
            ...(isQuickWalletCollateral(a) ? { source: 'wallet' as const } : {}),
          }));
        }
      }
    } catch {}
    const initialManualItems = allItems.filter((item) => !isQuickWalletCollateral(item));
    const mirrorWalletItems = allItems.filter(isQuickWalletCollateral)
      .map((item) => ({ ...item, source: 'wallet' as const, note: '钱包担保冻结' }));
    // 成功加载的空台账不得复活历史镜像；未知时也不把原登记当作当前冻结草稿。
    const lockedWalletItems = getSegmentWalletCollateralItems(segmentId, source?.owner_user_id);
    // 历史显示配置保存仍携带原登记证据；下方禁止已结清卡重新冻结，不把它当成活跃冻结。
    const initialWalletItems = isSettlementFinal ? mirrorWalletItems : selectFunderWalletCollateralDisplay(order, mirrorWalletItems).state === 'loaded' ? lockedWalletItems : [];
    setCollateralEditItems(initialManualItems);
    setWalletCollateralEditItems(initialWalletItems);
    setInitialCollateralSignature(JSON.stringify(normalizeQuickCollateralAssets(initialManualItems)));
    try {
      const rawDC = source.display_config;
      const parsedDC = rawDC ? (typeof rawDC === 'string' ? JSON.parse(rawDC) : rawDC) : {};
      const aci = parsedDC.approxCollateralItem;
      if (aci && typeof aci === 'object' && !Array.isArray(aci)) {
        setCollateralItemApprox(aci);
      } else if (typeof aci === 'string') {
        const initMap: Record<string, string> = {};
        initialManualItems.forEach((_, i) => { initMap[String(i)] = aci; });
        setCollateralItemApprox(initMap);
      } else {
        setCollateralItemApprox({});
      }
      const savedTotalApprox = parsedDC.approxCollateralTotal;
      setCollateralTotalApprox(['hidden', 'U', 'CNY'].includes(savedTotalApprox)
        ? savedTotalApprox
        : parsedDC.approxCollateralValue === 'CNY' ? 'CNY' : 'U');
      setCollateralVisibility({
        collateralCoin: parsedDC.collateralCoin !== false,
        collateralValue: parsedDC.collateralValue !== false,
        collateral: parsedDC.collateral !== false,
        marginRate: parsedDC.marginRate === true,
      });
      setQuickStockManualCollateralValueDisplay(parsedDC.stockManualCollateralValueDisplay === 'U' ? 'U' : 'CNY');
      setQuickExternalCollateralValueDisplay(
        parsedDC.externalCollateralValueDisplay === 'CRYPTO'
          ? 'CRYPTO'
          : parsedDC.externalCollateralValueDisplay === 'U' ? 'U' : 'CNY',
      );
      setQuickCollateralGapApprox(['hidden', 'U', 'CNY'].includes(parsedDC.approxCollateralGap)
        ? parsedDC.approxCollateralGap
        : 'hidden');
      setCollateralMarginAlertThreshold(
        parsedDC.marginAlertThreshold === null || parsedDC.marginAlertThreshold === undefined
          ? ''
          : String(parsedDC.marginAlertThreshold),
      );
    } catch {
      setCollateralItemApprox({});
      setCollateralTotalApprox('U');
      setCollateralVisibility({ collateralCoin: true, collateralValue: true, collateral: true, marginRate: true });
      setQuickStockManualCollateralValueDisplay('CNY');
      setQuickExternalCollateralValueDisplay('CNY');
      setQuickCollateralGapApprox('hidden');
      setCollateralMarginAlertThreshold('');
    }
  };
  const selectJointCollateralSegment = (segmentId: string) => {
    setSelectedJointCollateralSegmentId(segmentId);
    const segment = findJointOrderSegmentByStableId(segmentId);
    loadQuickCollateralEditor(segment || order, segmentId || '__primary__');
  };
  const handleOpenCollateralPanel = () => {
    if (showCollateralPanel) { setShowCollateralPanel(false); return; }
    setSelectedJointCollateralSegmentId('');
    loadQuickCollateralEditor(order, '__primary__');
    setShowCollateralPanel(true);
  };
  const handleSaveCollateral = () => {
    const validManual = normalizeQuickCollateralAssets(collateralEditItems);
    const validWallet = normalizeQuickCollateralAssets(walletCollateralEditItems)
      .map((asset) => ({ ...asset, source: 'wallet' as const, note: '钱包担保冻结' }));
    // 通用订单更新需携带两类担保，才能保证手工保存不覆盖已冻结的钱包条目；
    // 钱包余额本身只由下方“保存并冻结钱包担保”原子接口变更。
    const valid = [...validManual, ...validWallet];
    // 构建新的 display_config：在现有基础上只更新担保相关字段
    let newDC: Record<string, any> = {};
    try {
      // 选择第二段时，展示配置只从该段读取并回写，不能覆盖第一段的担保显示设置。
      const rawDC = selectedJointCollateralSegment?.display_config ?? order.display_config;
      newDC = rawDC ? (typeof rawDC === 'string' ? JSON.parse(rawDC) : { ...rawDC }) : {};
    } catch {}
    newDC.approxCollateralItem = collateralItemApprox;
    newDC.approxCollateralTotal = collateralTotalApprox;
    newDC.collateralCoin = collateralVisibility.collateralCoin;
    newDC.collateralValue = collateralVisibility.collateralValue;
    newDC.collateral = collateralVisibility.collateral;
    newDC.marginRate = collateralVisibility.marginRate;
    newDC.stockManualCollateralValueDisplay = quickStockManualCollateralValueDisplay;
    newDC.externalCollateralValueDisplay = quickExternalCollateralValueDisplay;
    newDC.approxCollateralGap = quickCollateralGapApprox;
    const alertThreshold = Number(collateralMarginAlertThreshold);
    if (collateralMarginAlertThreshold.trim() && (!Number.isFinite(alertThreshold) || alertThreshold < 0 || alertThreshold > 200)) {
      toast.error('保证金率预警阈值应为 0–200');
      return;
    }
    if (collateralMarginAlertThreshold.trim()) {
      newDC.marginAlertThreshold = alertThreshold;
    } else {
      delete newDC.marginAlertThreshold;
    }
    const collateralAssetsChanged = JSON.stringify(validManual) !== initialCollateralSignature;
    if (selectedJointCollateralSegment) {
      const selectedSegmentId = selectedJointCollateralSegmentId;
      const nextSegments = jointOrderSegments.map((segment, sourceIndex) => {
        if (getJointSegmentStableId(segment, sourceIndex) !== selectedSegmentId) return segment;
        return {
          ...segment,
          display_config: newDC,
          ...(collateralAssetsChanged ? { collateral_assets: valid } : {}),
        };
      });
      const targetUserId = Number(selectedJointCollateralSegment.owner_user_id || quickViewParticipantUserId || _jointSegmentScopeUserId || 0);
      if (targetUserId <= 0) {
        toast.error('未识别该段所属用户，暂不能保存担保');
        return;
      }
      _intSaveParticipantDisplayMutation.mutate({
        orderId: Number(order.id),
        ledgerId,
        userId: targetUserId,
        snapshot: { joint_order_segments: nextSegments },
      });
      return;
    }
    if (quickViewParticipantUserId) {
      // 显示控制永远属于当前个人视图；只有实际改动担保物时才将其标记为个人担保覆盖。
      const snapshot: Record<string, any> = { display_config: newDC };
      if (collateralAssetsChanged) {
        snapshot.collateral_assets = valid;
        snapshot.participant_collateral_override = true;
      }
      _intSaveParticipantDisplayMutation.mutate({
        orderId: Number(order.id),
        ledgerId,
        userId: quickViewParticipantUserId,
        snapshot,
      });
      return;
    }
    _intSaveCollateralMutation.mutate({ id: Number(order.id), ledgerId, collateralAssets: valid, displayConfig: newDC });
  };
  const handleSaveWalletCollateral = () => {
    if (isSettlementFinal || selectFunderWalletCollateralDisplay(order, []).state !== 'loaded') {
      toast.error(isSettlementFinal ? '已结清订单不能重新冻结钱包担保' : '当前冻结尚未确认，请更新后再保存钱包担保');
      return;
    }
    if (ledgerId !== 52 || quickWalletCollateralUserId <= 0) {
      toast.error('未找到该订单拥有者，无法读取钱包担保资产');
      return;
    }
    const assets = walletCollateralEditItems
      .filter((asset) => asset.coin && asset.qty.trim() !== '')
      .map((asset) => ({ coin: asset.coin, qty: asset.qty.trim() }));
    const draftError = getWalletCollateralDraftError(walletCollateralEditItems, quickWalletCollateralBalancesQuery.data ?? [],
      getSegmentWalletCollateralItems(selectedJointCollateralSegmentId || '__primary__', quickWalletCollateralUserId),
      quickWalletCollateralAmountsReady);
    if (draftError) {
      toast.error(draftError);
      return;
    }
    _intSaveWalletCollateralMutation.mutate({
      ledgerId: 52,
      orderId: Number(order.id),
      jointSegmentId: selectedJointCollateralSegmentId || '__primary__',
      userId: quickWalletCollateralUserId,
      assets: assets as any,
      autoRegisterOwner: true,
    });
  };
  // ===== END 担保物快捷编辑面板 =====
  const [showStatusSheet, setShowStatusSheet] = useState(false);
  const tipBtnRef = useRef<HTMLButtonElement>(null);
  const [tipPos, setTipPos] = useState<{ bottom: number; right: number }>({ bottom: 0, right: 0 });
  // 已结订单优先使用冻结的实际结清日期；未结订单填写合同截止日后按完整期限固定。
  const settlementState = isPrimaryJointSegmentSettled ? primaryJointSettlement : null;
  const interestEndAt = resolveFunderInterestEndDate(order, settlementSnapshot?.interestEndDate || settlementState?.interest_end_date);
  const holdingEndAt = settlementSnapshot?.holdingEndAt || settlementState?.interest_end_date || order.settled_at || null;
  const isInterestFrozen = isPricingFrozen || isPhysicalOrderSettled;
  const accrued = useAccruedInterestFunder(
    (!isInterestFrozen || interestEndAt) ? order.interest_base : null,
    (!isInterestFrozen || interestEndAt) ? order.interest_rate_annual : null,
    (!isInterestFrozen || interestEndAt) ? order.interest_start_date : null,
    interestEndAt
  );

  const statusLabel = STATUS_OPTIONS.find(s => s.value === order.status)?.label || order.status;
  const statusColor = order.status === 'active' ? '#22C55E' : order.status === 'settled' ? '#3B82F6' : '#9CA3AF';
  const coinColor = COIN_COLORS[order.coin as CoinType] || '#6B7280';
  const isSettled = isPhysicalOrderSettled;
  const settledTimestamp = formatSettledTimestamp(settlementSnapshot?.effectiveDate || settlementState?.interest_end_date || order.settled_at);
  // “本人 / 他人”只决定列表归属；绿色主题只由真实参与关系决定。
  // order_perspective 不能作为颜色条件，避免“他人订单”被误标为参与订单。
  const collaboratorUserId = Number((order as any).participantInfo?.userId || (order as any).participantInfo?.user_id || 0);
  const isPrimaryOwnerProjection = _collaboratorRole === 'owner'
    && collaboratorUserId > 0
    && collaboratorUserId === Number(order.user_id || 0);
  // 主拥有者自动加入协作组只是为了统一保存成员配置，不应显示为“其他拥有者”视图。
  // 从“完整个人订单视图”打开原始存储拥有者时，user_id 仍等于主订单锚点；
  // 但它已经明确携带个人拥有者快照，必须沿用拥有者组的同级名称显示规则。
  const isOwnerView = _collaboratorRole === 'owner'
    && (!isPrimaryOwnerProjection || Boolean((order as any).participantInfo?.isPersonalOwnerView));
  const isParticipantVisual = _isParticipantOrder && !isOwnerView;
  // 管理员列表接口返回 _participantCount，旧接口可能返回 participantCount，统一兼容。
  const participantCount = Number((order as any).participantCount ?? (order as any)._participantCount ?? 0);
  const rateStr = String(order.interest_rate_annual || '');
  const isNegRate = rateStr.startsWith('-');
  const rateAbs = formatFunderAnnualRate(rateStr);
  const rateSign = isNegRate ? '-' : '+';

  // 左栏数值
  const qty = parseFloat(order.buy_quantity || '0');
  const price = parseFloat(order.buy_price || '0');
  // 股票类型：大数字直接用 amount（融资金额，单位 CNY），不走 qty×price 折算
  const isStockOrder = order.asset_type === 'stock';
  const isOptionOrder = order.asset_type === 'crypto_option';
  // 股票没有可用的第三方行情报价时，已绑定的37号标签承担实时盈亏数据源。
  // 默认显示今日余额 − 初始金额；余额低于初始金额时应为负数，表示亏损。
  // 管理员也可显式切换为37号倍率后的净值盈亏。
  const isExternalStockPnlSource = isStockOrder
    && Number(_parsedCollateralSource?.ledgerId) === 37
    && !!linkedPnlTagName;
  const externalStockFloatPnlCny = useMemo(() => {
    if (!isExternalStockPnlSource || !effectivePnlTagConfig) return null;
    const latestBalance = readLedgerTagHoldingValue(effectivePnlTagSummary);
    if (latestBalance === null) return null;
    const initialAmount = Number((effectivePnlTagConfig as any).initial_amount ?? 0) || 0;
    const accountMultiplier = Number((effectivePnlTagConfig as any).account_multiplier ?? 1) || 1;
    return floatingPnlCalculationMode === 'leveraged_net_pnl'
      ? (latestBalance - initialAmount) * accountMultiplier
      : latestBalance - initialAmount;
  }, [isExternalStockPnlSource, floatingPnlCalculationMode, effectivePnlTagConfig, effectivePnlTagSummary]);
  const manualStockPnlDetail = useMemo(() => {
    const frozenQuotes = isPricingFrozen && settlementSnapshot?.manualStockQuotes && typeof settlementSnapshot.manualStockQuotes === 'object'
      ? settlementSnapshot.manualStockQuotes as Record<string, any>
      : null;
    // v1快照没有逐只股票结算价；历史卡片宁可标为缺失，不能偷用开仓时保存的参考价。
    const quotes = isSettlementFinal ? (frozenQuotes ?? {}) : ((manualStockCloseQuery.data as any)?.quotes ?? {});
    return manualStockPositions.map((position) => {
      const quote = quotes[position.symbol];
      const snapshotPrice = Number(quote?.price);
      const storedLatestPrice = Number(position.latestPrice);
      const quoteSource = String(quote?.source || '');
      const isIntradayQuote = quoteSource.startsWith('盘中·');
      // 新增当日先用选股时带入的最新价；后续优先使用服务端保存的盘中参考价或盘尾收盘价。
      const currentPrice = Number.isFinite(snapshotPrice) && snapshotPrice > 0
        ? snapshotPrice
        : (!isSettlementFinal && Number.isFinite(storedLatestPrice) && storedLatestPrice > 0 ? storedLatestPrice : null);
      const currency = String(quote?.currency || 'CNY').toUpperCase() === 'CNY' ? 'CNY' : 'USD';
      // “账户初始总额度”模式只使用第三方盘尾价和持股数量，不允许单只卖出价改变整体市值口径。
      const valuationPrice = manualStockPnlCalculationMode === 'total_capital'
        ? currentPrice
        : position.sellPrice ?? currentPrice;
      const marketValueCny = valuationPrice !== null
        ? valuationPrice * position.quantity * (currency === 'CNY' ? 1 : usdCnyRate)
        : null;
      const pnlCny = manualStockPnlCalculationMode === 'position_cost' && valuationPrice !== null
        ? (valuationPrice - position.buyPrice) * position.quantity * (currency === 'CNY' ? 1 : usdCnyRate)
        : null;
      return {
        ...position,
        currentPrice,
        valuationPrice,
        currency,
        marketValueCny,
        pnlCny,
        priceDate: String(quote?.priceDate || position.latestPriceDate || ''),
        updatedAt: String(quote?.updatedAt || position.latestPriceUpdatedAt || ''),
        isCloseSnapshot: Number.isFinite(snapshotPrice) && snapshotPrice > 0,
        isIntradayQuote: !isPricingFrozen && isIntradayQuote,
        quoteLabel: isPricingFrozen ? '结算快照价' : (isIntradayQuote ? '盘中参考价' : '盘尾收盘价'),
      };
    });
  }, [manualStockPositions, manualStockCloseQuery.data, usdCnyRate, manualStockPnlCalculationMode, isPricingFrozen, isSettlementFinal, settlementSnapshot]);
  const manualStockLastUpdatedAt = manualStockPnlDetail.reduce((latest, position) => {
    const updatedAt = position.updatedAt;
    return updatedAt && (!latest || new Date(updatedAt).getTime() > new Date(latest).getTime()) ? updatedAt : latest;
  }, '');
  const manualStockMarketStatus = isSettlementFinal ? '已结清' : getAshareMarketStatus();
  const manualStockMarketValueCny = manualStockPnlDetail.every((position) => position.marketValueCny !== null)
    ? manualStockPnlDetail.reduce((sum, position) => sum + (position.marketValueCny ?? 0), 0)
    : null;
  const manualStockTotalCapitalCny = hasManualStockTotalCapital
    ? manualStockTotalCapital * (manualStockCapitalCurrency === 'CNY' ? 1 : usdCnyRate)
    : null;
  const manualStockRawFloatPnlCny = manualStockPnlCalculationMode === 'total_capital'
    ? (manualStockMarketValueCny !== null && manualStockTotalCapitalCny !== null
      ? manualStockMarketValueCny - manualStockTotalCapitalCny
      : null)
    : (manualStockPnlDetail.every((position) => position.pnlCny !== null)
      ? manualStockPnlDetail.reduce((sum, position) => sum + (position.pnlCny ?? 0), 0)
      : null);
  const manualStockFloatPnlCny = manualStockRawFloatPnlCny === null
    ? null
    // 账户总额度模式：先清楚展示「市值合计 − 初始总额度」的差值，
    // 再将该差值乘以管理员配置的计算系数。
    // 逐只买入价模式同样保持“原始盈亏合计 × 系数”的既有口径。
    : manualStockPnlCalculationMode === 'total_capital'
      ? manualStockRawFloatPnlCny * manualStockPnlCoefficient
      : manualStockRawFloatPnlCny * manualStockPnlCoefficient;
  const manualStockDifferenceColor = manualStockRawFloatPnlCny === null
    ? '#6B7280'
    : manualStockRawFloatPnlCny < 0 ? '#16A34A' : manualStockRawFloatPnlCny > 0 ? '#DC2626' : '#374151';
  const manualStockAccountPnlColor = manualStockFloatPnlCny === null
    ? '#6B7280'
    : manualStockFloatPnlCny < 0 ? '#16A34A' : manualStockFloatPnlCny > 0 ? '#DC2626' : '#374151';
  const configuredStockFloatPnlCny = isManualStockPnlSource ? manualStockFloatPnlCny : externalStockFloatPnlCny;
  const isConfiguredStockPnlSource = isExternalStockPnlSource || isManualStockPnlSource;
  // 此值仅用于订单模式“浮动盈亏”一行及担保缺口；手工组合使用已保存的盘中/盘尾报价。
  // 解析期权信息
  const optionInfo = (() => {
    try {
      const oi = (order as any).option_info;
      if (!oi) return null;
      return typeof oi === 'string' ? JSON.parse(oi) : oi;
    } catch { return null; }
  })();
  // Greeks 仅支持 Deribit 的 BTC/ETH；其他期权标的保留手动参数，不发起无效查询。
  const optionGreeksSupported = optionInfo?.coin === 'BTC' || optionInfo?.coin === 'ETH';
  // 期权数量单位直接显示所选标的（以太坊/比特币），不再单独显示“标的”一行。
  const optionQtyUnit = optionInfo?.coin === 'ETH' ? 'ETH' : optionInfo?.coin === 'BTC' ? 'BTC' : (optionInfo?.coin || 'BTC');
  // 期权买入价值 = 权利金 × 张数，单位与权利金计价单位一致（u 或 ETH/BTC）。
  const optionBuyValue = (() => {
    const premium = Number(optionInfo?.premium);
    const qty = Number(optionInfo?.buyQty);
    return Number.isFinite(premium) && Number.isFinite(qty) && premium > 0 && qty > 0 ? premium * qty : null;
  })();
  const optionGreeksCurrency = (optionInfo?.coin === 'ETH' ? 'ETH' : 'BTC') as 'BTC' | 'ETH';
  const optionPremiumUnit = optionInfo?.denomination === 'B'
    ? (optionInfo?.coin || 'BTC')
    : optionInfo?.denomination === 'U'
      ? 'USDT'
      : (optionInfo?.denomination || 'USDT');
  // 期权报价以USDT显示时统一采用项目内的小写u；其他实际计价币种保持原样。
  const optionPremiumDisplayUnit = optionPremiumUnit === 'USDT' ? 'u' : optionPremiumUnit;
  const greeksResult = useOptionGreeks({
    currency: optionGreeksCurrency,
    exerciseDate: optionInfo?.exerciseDate || '',
    strikePrice: optionInfo?.strikePrice ? Number(optionInfo.strikePrice) : 0,
    direction: (optionInfo?.direction || 'long_call') as 'long_call' | 'long_put' | 'short_call' | 'short_put',
    enabled: shouldLoadRemoteDetails && isOptionOrder && optionGreeksSupported && !!optionInfo?.exerciseDate && !!optionInfo?.strikePrice,
  });
  // 结算快照优先级高于任何浏览器缓存。期权到期/下架后不再向 Gate.io 或 Deribit 请求。
  const optionGreeksData = isPricingFrozen
    ? readFunderHistoricalOptionQuote(settlementSnapshot)
    : greeksResult.data;
  const historicalGreeksMissing = isSettlementFinal && !hasValidFunderHistoricalGreeks(optionGreeksData);
  const hasOptionSettlementQuote = isPricingFrozen && optionGreeksData?.markPrice !== null && optionGreeksData?.markPrice !== undefined;
  const isOptionSettlementQuoteMissing = isSettlementFinal && isOptionOrder && !hasOptionSettlementQuote;
  // 融资金额统一以 order.amount 的 USDT 基准值保存；amount_currency 表示买入价格和融资金额的计价币种。
  const storedAmount = parseFloat(order.amount || '0');
  const rawAmountCurrency = String(order.amount_currency || (isStockOrder ? 'CNY' : 'USDT')).toUpperCase();
  const amountCurrency = rawAmountCurrency === 'U' ? 'USDT' : rawAmountCurrency;
  const amountCurrencyPrice = livePrices[amountCurrency];
  const quotedPriceUsdt = amountCurrency === 'CNY'
    ? price / cnyRate
    : amountCurrency === 'USDT'
      ? price
      : (amountCurrencyPrice && amountCurrencyPrice > 0 ? price * amountCurrencyPrice : price);
  const stockAmountUsdt = isStockOrder && storedAmount > 0
    ? amountCurrency === 'CNY'
      ? storedAmount / cnyRate
      : amountCurrency === 'USDT'
        ? storedAmount
        : (amountCurrencyPrice && amountCurrencyPrice > 0 ? storedAmount * amountCurrencyPrice : storedAmount)
    : 0;
  const totalU = isStockOrder
    ? stockAmountUsdt
    : (storedAmount > 0 ? storedAmount : (qty > 0 && quotedPriceUsdt > 0 ? qty * quotedPriceUsdt : 0));
  // 借出资产必须显示融资金额/融资币种，不能误用购买币种和 buy_quantity。
  const financingAmountUsdt = totalU;
  const financingDisplayConfig: Record<string, boolean | string | number> | null = (() => {
    try {
      const raw = order.display_config;
      if (!raw) return null;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch { return null; }
  })();
  // 52号账本的资金属性只用于展示标签与主金额默认显示，不参与担保缺口。
  // 是否扣除融资本金由下方独立的 principal_lent_out 开关唯一决定；
  // 旧订单的 selfFundedAsset 继续视为“自有资产”。
  const assetFundingType = financingDisplayConfig?.assetFundingType === 'financing'
    ? 'financing'
    : financingDisplayConfig?.assetFundingType === 'self' || financingDisplayConfig?.selfFundedAsset === true || financingDisplayConfig?.selfFundedAsset === 'true'
      ? 'self'
      // 编辑器默认选择“融资金额”。历史订单虽未保存该字段，也须按同一口径展示，
      // 避免订单模式和实时预览的资金属性标识不一致。
      : 'financing';
  const hasExplicitPrincipalLentOut = (order.principal_lent_out === 1 || order.principal_lent_out === true)
    && assetFundingType !== 'self';
  const primaryAmountLabel = hasExplicitPrincipalLentOut ? '借出本金' : assetFundingType === 'self' ? '自有资金' : '融资金额';
  const calculatedFinancingDisplayAmount = amountCurrency === 'USDT'
    ? financingAmountUsdt
    : amountCurrency === 'CNY'
      ? financingAmountUsdt * cnyRate
      : (amountCurrencyPrice && amountCurrencyPrice > 0 ? financingAmountUsdt / amountCurrencyPrice : financingAmountUsdt);
  const savedFinancingInputAmount = Number(financingDisplayConfig?.financingInputAmount);
  const savedFinancingInputCurrencyRaw = String(financingDisplayConfig?.financingInputCurrency || '').toUpperCase();
  const savedFinancingInputCurrency = savedFinancingInputCurrencyRaw === 'U' ? 'USDT' : savedFinancingInputCurrencyRaw === 'RMB' ? 'CNY' : savedFinancingInputCurrencyRaw;
  const linkedFinancingAmount = qty > 0 && price > 0 ? qty * price : 0;
  const legacyInterestBase = Number(order.interest_base || 0);
  const legacyInterestBaseCurrencyRaw = String(order.interest_base_currency || '').toUpperCase();
  const legacyInterestBaseCurrency = legacyInterestBaseCurrencyRaw === 'U' ? 'USDT' : legacyInterestBaseCurrencyRaw === 'RMB' ? 'CNY' : legacyInterestBaseCurrencyRaw;
  const financingDisplayAmount = savedFinancingInputAmount > 0 && savedFinancingInputCurrency === amountCurrency
    ? savedFinancingInputAmount
    : isStockOrder && storedAmount > 0
      ? storedAmount
      : linkedFinancingAmount > 0
      ? linkedFinancingAmount
      : legacyInterestBase > 0 && legacyInterestBaseCurrency === amountCurrency
        ? legacyInterestBase
        : calculatedFinancingDisplayAmount;
  const financingDisplayUnit = amountCurrency === 'USDT' ? 'u' : amountCurrency === 'CNY' ? '元' : amountCurrency;
  // “融”及本金状态仅用于展示；担保缺口独立读取管理员选择的公式。
  const principalLentOut = hasExplicitPrincipalLentOut;
  const [jointSegmentsCollapsed, setJointSegmentsCollapsed] = useState(false);
  // 多段订单折叠时只汇总明确标为“借出”的合同本金。优先使用保存时的原始输入快照，
  // 不用实时汇率换算，更不混入待结利息、担保物或浮盈亏。
  const jointLentPrincipalSummary = useMemo(() => {
    const normalizeCurrency = (value: unknown) => {
      const raw = String(value || '').trim().toUpperCase();
      if (['CNY', 'RMB', '人民币', '元'].includes(raw)) return 'CNY';
      if (['USDT', 'U'].includes(raw)) return 'USDT';
      return raw || 'USDT';
    };
    const parseConfig = (entry: any): Record<string, any> => {
      try {
        return typeof entry?.display_config === 'string'
          ? JSON.parse(entry.display_config)
          : (entry?.display_config || {});
      } catch {
        return {};
      }
    };
    const entries = [order, ...jointOrderSegments];
    const totals = new Map<string, number>();
    let settledSegmentCount = 0;
    entries.forEach((entry, index) => {
      const settled = index === 0
        ? isPrimaryJointSegmentSettled
        : String(entry?.status || '').toLowerCase() === 'settled';
      if (settled) settledSegmentCount += 1;
      const config = parseConfig(entry);
      const isLentPrincipal = (entry?.principal_lent_out === true || Number(entry?.principal_lent_out) === 1)
        && config.assetFundingType !== 'self'
        && config.selfFundedAsset !== true
        && config.selfFundedAsset !== 'true';
      if (!isLentPrincipal) return;
      const snapshotAmount = Number(config.financingInputAmount);
      const storedAmount = Number(entry?.amount);
      const amount = Number.isFinite(snapshotAmount) && snapshotAmount > 0 ? snapshotAmount : storedAmount;
      if (!Number.isFinite(amount) || amount <= 0) return;
      const currency = normalizeCurrency(
        Number.isFinite(snapshotAmount) && snapshotAmount > 0
          ? (config.financingInputCurrency || entry?.amount_currency)
          : entry?.amount_currency,
      );
      totals.set(currency, (totals.get(currency) || 0) + amount);
    });
    const currencyOrder = (currency: string) => currency === 'CNY' ? 0 : currency === 'USDT' ? 1 : 2;
    return {
      segmentCount: entries.length,
      settledSegmentCount,
      totals: Array.from(totals.entries())
        .sort(([left], [right]) => currencyOrder(left) - currencyOrder(right) || left.localeCompare(right))
        .map(([currency, amount]) => ({ currency, amount })),
    };
  }, [order, jointOrderSegments, isPrimaryJointSegmentSettled]);
  const formatJointLentPrincipal = (amount: number, currency: string) => {
    const precision = currency === 'CNY' || currency === 'USDT' ? 2 : 8;
    return `${amount.toLocaleString(undefined, { maximumFractionDigits: precision })} ${currency === 'CNY' ? '元' : currency === 'USDT' ? 'U' : currency}`;
  };
  const hasJointSegments = !jointSegmentMode && jointOrderSegments.length > 0;
  const shouldRenderJointSegmentDetails = !hasJointSegments || !jointSegmentsCollapsed;
  const collateralRiskFormula = getFunderCollateralRiskFormulaForDisplay(order);
  const usesPrincipalCoverageFormula = collateralRiskFormula === 'principal_coverage';
  const usesFloatingPnlFormula = collateralRiskFormula === 'floating_pnl';
  const usesInitialPrincipalFormula = collateralRiskFormula === 'initial_principal';
  const usesCoinNativeCollateralFormula = collateralRiskFormula === 'coin_native_collateral';
  // 初始本金直接读取订单已保存的融资金额，不复制到 display_config；它不是实时市价、
  // 浮盈或担保物，所有订单类型均沿用左侧融资金额的统一U值。
  const initialFinancingPrincipalU = Number.isFinite(financingAmountUsdt) && financingAmountUsdt > 0
    ? financingAmountUsdt
    : null;
  // 左上角主展示独立于“借出本金”风险开关：可按订单显示融资金额或标的数量。
  // 新字段优先；未设置的新旧订单则严格保留过去的默认展示，且不参与任何资金计算。
  const configuredPrimaryAssetDisplay = financingDisplayConfig?.primaryAssetDisplay === 'financing' || financingDisplayConfig?.primaryAssetDisplay === 'quantity'
    ? financingDisplayConfig.primaryAssetDisplay
    : null;
  const legacyPrimaryAssetDisplay = financingDisplayConfig?.principalLentOutPrimary === 'quantity'
    ? 'quantity'
    : financingDisplayConfig?.principalLentOutPrimary === 'principal'
      ? 'financing'
      : (hasExplicitPrincipalLentOut || assetFundingType === 'financing' || isStockOrder || amountCurrency === 'CNY' ? 'financing' : 'quantity');
  const displayFinancingAsPrimary = (configuredPrimaryAssetDisplay ?? legacyPrimaryAssetDisplay) === 'financing';
  const buyQuoteUnit = amountCurrency === 'CNY' ? '元' : amountCurrency === 'USDT' ? 'u' : amountCurrency;
  const quotedBuyValue = qty > 0 && price > 0 ? qty * price : financingDisplayAmount;
  // 利息货币逻辑与 LedgerDetail FunderOrderCardRight 完全一致。
  // 计息基数和利息展示币种可以不同，必须分别标准化后再计算和标注单位。
  const normalizeFunderCurrency = (value: unknown): 'CNY' | 'USDT' => {
    const currency = String(value || '').trim().toUpperCase();
    return ['CNY', 'RMB', '人民币'].includes(currency) ? 'CNY' : 'USDT';
  };
  const baseCur = normalizeFunderCurrency(order.interest_base_currency); // 计息基数货币
  const rateCur = normalizeFunderCurrency(order.interest_rate_currency); // 约定利息货币（决定主显示单位）
  const baseUnit = baseCur === 'CNY' ? '元' : 'u';
  const interestUnit = rateCur === 'CNY' ? '元' : 'u';
  const altUnit = rateCur === 'CNY' ? 'u' : '元';
  // 折算：计息基数和利息货币不一致时按实时汇率折算
  const convertAccrued = (val: number): number => {
    if (baseCur === rateCur) return val;
    if (baseCur === 'USDT' && rateCur === 'CNY') return val * cnyRate; // U计息基数，元显示
    if (baseCur === 'CNY' && rateCur === 'USDT') return val / cnyRate; // 元计息基数，U显示
    return val;
  };
  const convertAlt = (val: number): number => {
    if (rateCur === 'CNY') return val / cnyRate; // 主显示元，副显示U
    return val * cnyRate; // 主显示U，副显示元
  };

  // 已结利息
  const totalPaid = (order as any).paidTotal ? parseFloat((order as any).paidTotal.amount || '0') : 0;
  const displayAccrued = convertAccrued(accrued);
  const displayPaid = convertAccrued(totalPaid);
  const altAccrued = convertAlt(displayAccrued);
  const altPaid = convertAlt(displayPaid);
  // 仅改变未结整期预收的可见精度；担保缺口、公式及账务计算仍使用 displayAccrued 原值。
  const usesContractInterestPrepaymentForDisplay = !hasExternalPendingInterest
    && usesFunderContractInterestPrepayment(order);
  // 37号待结/已结是两个可独立启用的人民币口径来源；未启用的一边继续沿用52号订单自身计算。
  const displayedAccruedValue = hasExternalPendingInterest ? linked37PendingInterestCny : displayAccrued;
  const displayedAccruedUnit = hasExternalPendingInterest ? '元' : interestUnit;
  const displayedAccruedAltValue = hasExternalPendingInterest && linked37PendingInterestCny !== null
    ? linked37PendingInterestCny / cnyRate
    : altAccrued;
  // 调用37号利息时，只以37号“计入已付”的手工调息累计作为本订单已结利息，固定人民币口径。
  // 37号待结/欠息不进入这里；待结引用是否启用由另一条独立配置决定。
  const displayedPaidValue = hasExternalPaidInterest ? linked37PaidInterestCny : displayPaid;
  const displayedPaidUnit = hasExternalPaidInterest ? '元' : interestUnit;
  const displayedPaidAltValue = hasExternalPaidInterest && linked37PaidInterestCny !== null
    ? linked37PaidInterestCny / cnyRate
    : altPaid;
  // Only the visible row can fall back to the original registered currency. Risk still uses displayPaid.
  const registeredPaidDisplay = getFunderRegisteredPaidDisplay(order.paidTotal, baseCur, displayPaid, rateCur);
  const paidRowValue = hasExternalPaidInterest ? displayedPaidValue : registeredPaidDisplay.value;
  const paidRowUnit = hasExternalPaidInterest ? displayedPaidUnit : getFunderRegisteredCurrencyUnit(registeredPaidDisplay.currency);

  // 周期总息是订单约定利率的展示预测，不参与待结、已结或担保缺口计算。
  // 默认关闭，必须在“右栏·利息担保”中明确启用才显示。
  const periodInterestTotal = (() => {
    if (financingDisplayConfig?.periodInterestTotal !== true) return null;
    const base = Number(order.interest_base);
    const annualRate = Number(order.interest_rate_annual);
    if (!(base > 0) || !Number.isFinite(annualRate)) return null;
    const period = String(financingDisplayConfig?.periodInterestTotalPeriod || 'month');
    const definitions: Record<string, { label: string; fractionOfYear: number }> = {
      week: { label: '一周总息', fractionOfYear: 7 / 365 },
      month: { label: '整月总息', fractionOfYear: 1 / 12 },
      quarter: { label: '整季总息', fractionOfYear: 1 / 4 },
      halfYear: { label: '半年总息', fractionOfYear: 1 / 2 },
      year: { label: '整年总息', fractionOfYear: 1 },
    };
    const selected = definitions[period] || definitions.month;
    return {
      label: selected.label,
      value: convertAccrued(base * (annualRate / 100) * selected.fractionOfYear),
    };
  })();

  // 持有时长——已结清订单冻结在 settled_at 时刻；无数据或未到开仓日均显示 0小时
  const holdDurationLabel = (() => {
    if (!order.buy_date) return '0小时';
    if (isInterestFrozen && !holdingEndAt) return '0小时';
    const endTs = holdingEndAt ? new Date(holdingEndAt).getTime() : Date.now();
    const elapsed = endTs - new Date(order.buy_date + 'T00:00:00').getTime();
    if (elapsed <= 0) return '0小时';
    const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
  })();

  // 读取 display_config：保证金率默认隐藏，其他字段默认显示，除非明确设为 false。
  const dc = financingDisplayConfig;
  const show = (key: string) => key === 'marginRate'
    ? dc?.marginRate === true
    : dc ? (dc[key] !== false) : true;
  // 已登记分成：与收益分成联动，只有打开了收益分成且开关开启时显示。
  const registeredCommissionDisplay = jointSegmentMode || !(show('profitShare') && Boolean(order.show_profit_share)) || !show('registeredCommission')
    ? null
    : getFunderRegisteredCommissionDisplay(order);
  // 两栏排版（管理员开单时设定）：left/right 决定字段所在栏与顺序；未保存时沿用默认。
  const [layoutLeftEl, setLayoutLeftEl] = useState<HTMLDivElement | null>(null);
  const [layoutRightEl, setLayoutRightEl] = useState<HTMLDivElement | null>(null);
  const [layoutLowerEl, setLayoutLowerEl] = useState<HTMLDivElement | null>(null);
  const fieldLayout = useMemo(() => resolveFunderFieldLayout(dc as any, String(order.asset_type || "crypto")), [dc?.leftOrder, dc?.rightOrder, dc?.rightLowerOrder]);
  const fieldSlotCtx = useMemo<FunderFieldSlotContextValue>(() => ({
    left: layoutLeftEl,
    right: layoutRightEl,
    lower: layoutLowerEl,
    colOf: (k: string): FunderFieldZone => (fieldLayout.lower.includes(k) ? 'lower' : fieldLayout.right.includes(k) ? 'right' : 'left'),
    orderOf: (k: string) => {
      const arr = fieldLayout.lower.includes(k) ? fieldLayout.lower : fieldLayout.right.includes(k) ? fieldLayout.right : fieldLayout.left;
      const i = arr.indexOf(k);
      return i < 0 ? 999 : i;
    },
  }), [layoutLeftEl, layoutRightEl, layoutLowerEl, fieldLayout]);
  // 担保总值独立于逐笔担保货币的约等于配置。历史订单未保存新字段时，
  // 保留旧配置为“元”的明确选择；其他历史情形默认显示 USD，避免总值被隐藏。
  const approxCollateralTotal = dc?.approxCollateralTotal === 'hidden'
    || dc?.approxCollateralTotal === 'U'
    || dc?.approxCollateralTotal === 'CNY'
    ? dc.approxCollateralTotal
    : dc?.approxCollateralValue === 'CNY' ? 'CNY' : 'U';
  // 37号担保汇总可在“原始明细 / U 汇总 / 人民币汇总”之间切换。
  // 历史订单未保存该字段时，维持原有默认的人民币汇总展示。
  const externalCollateralDisplayMode: 'CRYPTO' | 'U' | 'CNY' = dc?.externalCollateralValueDisplay === 'CRYPTO'
    || dc?.externalCollateralValueDisplay === 'U'
    || dc?.externalCollateralValueDisplay === 'CNY'
    ? dc.externalCollateralValueDisplay
    : 'CNY';
  const externalCollateralDetailRows = linkedCollateralMarginRecords
    .map((item: any) => {
      const quantity = Number(item.assetType === 'stock' ? (item.quantity ?? item.amount) : item.amount);
      if (!Number.isFinite(quantity) || quantity === 0) return null;
      const formattedQuantity = quantity.toLocaleString(undefined, { maximumFractionDigits: 4 });
      if (item.assetType === 'stock') {
        const stockName = String(item.name || item.code || item.symbol || item.coin || '股票').trim();
        return `${stockName} ${formattedQuantity}股`;
      }
      const coin = String(item.coin || 'CNY').trim().toUpperCase();
      return `${formattedQuantity} ${['CNY', 'RMB', '人民币', '元'].includes(coin) ? '元' : coin}`;
    })
    .filter((row): row is string => Boolean(row));
  // 缺口基准是订单级配置：历史订单未存时按“买入价值”处理。
  const collateralGapBaseLabel = '买入价值';
  // 担保缺口的主值跟随订单的资金计价币种：人民币订单应整笔显示人民币，
  // 不能把当前 CNY 市值直接当成 U，再与已经折为 U 的买入价值混算。
  // 管理员仍可通过 approxCollateralGap 决定是否在下一行额外显示折算值。
  const collateralGapPrimaryDisplay: 'U' | 'CNY' = isStockOrder || amountCurrency === 'CNY' ? 'CNY' : 'U';
  const rawApproxCollateralGap = dc?.approxCollateralGap;
  const approxCollateralGap: 'hidden' | 'U' | 'CNY' = rawApproxCollateralGap === 'hidden'
    || rawApproxCollateralGap === 'U'
    || rawApproxCollateralGap === 'CNY'
    ? rawApproxCollateralGap
    : 'hidden';
  // 股票手工担保的多笔合计默认按人民币显示，且可独立切换为U；
  // 不读取历史订单的通用 approxCollateralTotal 默认值，避免旧默认U覆盖股票人民币默认。
  const stockManualCollateralValueDisplay = isStockOrder && !hasExternalCollateral
    && (dc?.stockManualCollateralValueDisplay === 'U' || dc?.stockManualCollateralValueDisplay === 'CNY')
    ? dc.stockManualCollateralValueDisplay
    : 'CNY';
  // 资金属性仅用于展示标签。对未明确手动关闭的旧期权订单，保持其既有Greeks可见，避免标签保存误触配置默认值。
  const shouldShowOptionGreeks = isOptionOrder && optionInfo && (
    show('showGreeks')
    || (assetFundingType !== null && financingDisplayConfig?.showGreeksManualOverride !== true)
  );
  const allowImageDownload = isAdmin || dc?.allowUserImageDownload !== false;
  const [headerTagsExpanded, setHeaderTagsExpanded] = useState(false);
  const headerMember = (membersData as any[])?.find((m: any) => Number(m.userId) === Number(order.user_id));
  // 订单页眉优先显示可读的中文显示名；不能因为登录用户名恰好是手机号就优先展示手机号。
  // owner_display_name 来自订单接口的 users.name，成员昵称与用户名仅作为后备。
  const normalHeaderOwner = (order as any).owner_display_name
    || headerMember?.nickname
    || headerMember?.name
    || headerMember?.user_nickname
    || (order as any).nickname
    || (order as any).owner_label
    || headerMember?.username
    || (order as any).username
    || null;
  const headerOwnerLabel = isParticipantVisual
    ? ((order as any).order_owner_name || (order as any).owner_display_name || (order as any).nickname || (order as any).username || normalHeaderOwner)
    : normalHeaderOwner;
  const headerCollaboratorLabel = (isParticipantVisual || isOwnerView)
    ? ((order as any).participant_name || (order as any).owner_label || null)
    : null;
  // 个人拥有者视图固定只显示本人；同组其他拥有者的可见性由独立的可见范围设置控制。
  const ownerNameDisplayMode = 'self';
  const ownerDisplayNames = (() => {
    const rows = Array.isArray((order as any).owner_display_names) ? (order as any).owner_display_names : [];
    const names = rows
      .map((item: any) => typeof item === 'string' ? item : item?.name)
      .filter((name: unknown): name is string => typeof name === 'string' && name.trim().length > 0)
      .map((name: string) => name.trim());
    const fallback = [headerOwnerLabel, headerCollaboratorLabel]
      .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
      .map(name => name.trim());
    return Array.from(new Set(names.length > 0 ? names : fallback));
  })();
  const ownerGroupHeaderLabel = isOwnerView
    ? (ownerNameDisplayMode === 'self'
      ? (headerCollaboratorLabel || headerOwnerLabel || ownerDisplayNames[0] || null)
      : (ownerDisplayNames.join(' · ') || headerCollaboratorLabel || headerOwnerLabel || null))
    : null;
  const manualHeaderTags: string[] = (() => {
    try {
      const raw = (order as any).tags;
      const parsed = Array.isArray(raw) ? raw : (typeof raw === 'string' && raw ? JSON.parse(raw) : []);
      return Array.isArray(parsed) ? parsed.filter((tag: unknown) => typeof tag === 'string' && tag.trim().length > 0) : [];
    } catch {
      return [];
    }
  })();
  // 多段订单共用同一个页眉：第一段和全部可见子段的类型并列展示，同类只保留一个标签。
  // 历史子段未记录类型时维持原兼容逻辑，按第一段的类型展示。
  const headerAssetTypes = useMemo(() => {
    const resolveType = (value: unknown, fallback: unknown) => {
      const normalized = String(value || '').trim();
      if (normalized === 'stock' || normalized === 'crypto' || normalized === 'crypto_option') return normalized;
      const fallbackNormalized = String(fallback || '').trim();
      return fallbackNormalized === 'stock' || fallbackNormalized === 'crypto' || fallbackNormalized === 'crypto_option'
        ? fallbackNormalized
        : '';
    };
    const primaryType = resolveType(order.asset_type, '');
    return Array.from(new Set([
      primaryType,
      ...jointOrderSegments.map(segment => resolveType(segment.asset_type, primaryType)),
    ].filter(Boolean)));
  }, [order.asset_type, jointOrderSegments]);
  const headerTagCount = (show('showOwnerName')
    ? (isOwnerView ? Number(Boolean(ownerGroupHeaderLabel)) : Number(Boolean(headerOwnerLabel)) + Number(Boolean(headerCollaboratorLabel)))
    : 0)
    + (show('assetType') ? headerAssetTypes.length : 0)
    + manualHeaderTags.length;
  const headerTagsRef = useRef<HTMLDivElement>(null);
  const [hasHeaderTagOverflow, setHasHeaderTagOverflow] = useState(false);
  useEffect(() => {
    const node = headerTagsRef.current;
    if (!node || headerTagsExpanded) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const childClipped = Array.from(node.querySelectorAll<HTMLElement>('[data-header-tag]'))
          .some(tag => tag.scrollWidth > tag.clientWidth + 1);
        setHasHeaderTagOverflow(node.scrollWidth > node.clientWidth + 1 || childClipped);
      });
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [headerTagsExpanded, headerTagCount, headerOwnerLabel, headerCollaboratorLabel, ownerGroupHeaderLabel, headerAssetTypes.join('|'), manualHeaderTags.join('\u0001')]);
  // 52号账本：手续费仅在订单控制区明确开启后，才在订单模式向前端展示。
  const isLedger52 = Number(ledgerId ?? (order as any).ledger_id) === 52;
  const showTradingFee = isLedger52 && dc?.tradingFee === true;
  const tradingFeeRatePerMille = (() => {
    const value = Number((order as any).trading_fee_rate_per_mille ?? 2);
    return Number.isFinite(value) && value >= 0 ? value : 2;
  })();
  const tradingFeeStatus = (['unpaid', 'half_paid', 'paid'].includes((order as any).trading_fee_status)
    ? (order as any).trading_fee_status
    : 'unpaid') as 'unpaid' | 'half_paid' | 'paid';
  const tradingFeeStatusLabel = ({ unpaid: '已付0%', half_paid: '已付50%', paid: '已付100%' } as const)[tradingFeeStatus];

  // 当前冻结与原登记分开：已加载 [] 是没有冻结，不是历史钱包18 ETH的回退信号。
function mergeOrderWalletCollateralAssets(order: any, assets: Array<{ coin: string; qty: string; note?: string; source?: string }>) {
  if (Number(order?.ledger_id ?? ledgerId) !== 52) return assets;
  const selected = selectFunderWalletCollateralDisplay(order, assets);
  // 历史估值只基于原登记和结清快照，不混用其他用户今天仍冻结的资产，不改登记证据。
  return isSettlementFinal ? assets : selected.currentAssets;
}

// 担保物
  let collateralAssets: { coin: string; qty: string; note?: string }[] = [];
  let registeredWalletCollateralAssets: { coin: string; qty: string; note?: string }[] = [];
  if (primaryJointInternalShareEnabled) {
    // 父卡为内部池唯一的资产估值点；所有显式参加段的手工担保物只加一次。
    collateralAssets = jointSharedCollateralAssets;
  } else {
    try {
      const rawCA = order.collateral_assets;
      if (rawCA) {
        const parsed = typeof rawCA === 'string' ? JSON.parse(rawCA) : rawCA;
        if (Array.isArray(parsed)) collateralAssets = parsed;
      }
    } catch {}
    registeredWalletCollateralAssets = selectFunderWalletCollateralDisplay(order, collateralAssets).registeredWalletAssets;
    collateralAssets = mergeOrderWalletCollateralAssets(order, collateralAssets);
  }
  const walletCollateralDisplay = selectFunderWalletCollateralDisplay(order, collateralAssets);
  let collateralValue = 0;
  let collateralValueKnown = isSettlementFinal || Number(ledgerId) !== 52 || walletCollateralDisplay.state === 'loaded';
  const collateralItemValues: (number | null)[] = [];
  const collateralItemPrices: (number | null)[] = [];
  for (const item of collateralAssets) {
    const iq = parseFloat(item.qty);
    if (!item.coin || !Number.isFinite(iq)) { collateralItemValues.push(null); collateralItemPrices.push(null); collateralValueKnown = false; continue; }
    if (item.coin === 'USDT') { collateralValue += iq; collateralItemValues.push(iq); collateralItemPrices.push(1); }
    else if (item.coin === 'CNY') { if (finitePositive(cnyRate) === null) { collateralItemValues.push(null); collateralItemPrices.push(null); collateralValueKnown = false; continue; } const cv = iq / cnyRate; collateralValue += cv; collateralItemValues.push(cv); collateralItemPrices.push(1 / cnyRate); }
    else {
      const p = livePrices[item.coin];
      if (Number.isFinite(p) && p > 0) { collateralValue += iq * p; collateralItemValues.push(iq * p); collateralItemPrices.push(p); }
      else { collateralItemValues.push(null); collateralItemPrices.push(null); collateralValueKnown = false; }
    }
  }

  // 本地手工担保与所有拥有者的钱包冻结担保已在 collateralAssets 内合并；37号担保
  // 是独立来源。三类可同时启用，任何一类尚未完成估值时均不能把总额伪装成 0。
  const localWalletCollateralValueU = collateralValueKnown ? collateralValue : null;
  const externalOnlyCollateralValueU = hasExternalCollateral ? extTagCollateralValueU : 0;
  const combinedCollateralValueU = localWalletCollateralValueU === null || externalOnlyCollateralValueU === null
    ? null
    : localWalletCollateralValueU + externalOnlyCollateralValueU;

  // 风险敞口
  // 期权的行权价只服务于到期行权与 Greeks，不能作为当前担保缺口的风险基准。
  // 当前担保缺口只认两类资金属性：
  // - 自有资金：期权实时价值本身即为该笔可用担保价值；
  // - 融资付息：实时价值 − 初始权利金总成本，再扣待结、加已结并加担保物。
  const interestBaseNum = order.interest_base ? Number(order.interest_base) : totalU;
  // 与卡片模式一致：按计息基数优先、订单金额兜底，展示参考手续费全额及支付进度。
  const feeBase = Number(order.interest_base || totalU || 0);
  const referenceTradingFee = showTradingFee ? feeBase * tradingFeeRatePerMille / 1000 : 0;
  const liveP = order.coin === 'USDT' ? 1 : (livePrices[order.coin] ?? null);
  // 期权成本以权利金×张数为准，优先用订单保存的总投入（USDT基准）兼容历史记录。
  const optionContractQty = isOptionOrder ? Number(optionInfo?.buyQty || 0) : qty;
  const optionPremiumRaw = optionInfo?.premium != null ? Number(optionInfo.premium) : null;
  const optionPremiumUnitPrice = livePrices[optionPremiumUnit as CoinType];
  const optionPremiumUsdt = optionPremiumRaw === null || !Number.isFinite(optionPremiumRaw)
    ? null
    : optionPremiumUnit === 'CNY'
      ? optionPremiumRaw / cnyRate
      : optionPremiumUnit === 'USDT'
        ? optionPremiumRaw
        : (optionPremiumUnitPrice && optionPremiumUnitPrice > 0 ? optionPremiumRaw * optionPremiumUnitPrice : null);
  const optionPremiumTotalFromUnit = optionPremiumUsdt !== null && optionContractQty > 0
    ? optionPremiumUsdt * optionContractQty
    : null;
  const optionPremiumTotal = isOptionOrder
    ? (storedAmount > 0 ? storedAmount : optionPremiumTotalFromUnit)
    : null;
  // deribitGetGreeks 已将主备来源的合约 markPrice 统一折算为 USDT/张。
  const optionMarkPrice = optionGreeksData?.markPrice ?? null;
  // 比较同一份期权合约的上一次标记价；不能使用 ETH/BTC 标的现货的涨跌方向。
  const optionMarkPriceDirection = greeksResult.markPriceDirection;
  const optionMarkPriceTone = optionMarkPriceDirection === 'up'
    ? '#DC2626'
    : optionMarkPriceDirection === 'down'
      ? '#16A34A'
      : '#1A2340';
  const optionCurrentValue = optionMarkPrice !== null && optionContractQty > 0
    ? optionMarkPrice * optionContractQty
    : null;
  const isShortOption = optionInfo?.direction === 'short_call' || optionInfo?.direction === 'short_put';
  // 融资付息期权的浮盈使用“合约标记价 × 张数”与“权利金总成本”的差额；
  // 自有资产期权则只显示当前合约价值，不能重复扣除自有权利金。
  // 行权价仅用于到期收益和风险敞口，标的现货价只用于非期权订单。
  const optionFloatPnl = isOptionOrder && optionCurrentValue !== null && optionPremiumTotal !== null && optionPremiumTotal > 0
    ? (isShortOption ? optionPremiumTotal - optionCurrentValue : optionCurrentValue - optionPremiumTotal)
    : null;
  // 统一行情中的 CNY=1 表示“1 元”，不是“1 U”。因此 CNY 标的的当前市值先
  // 折为 U，才能与内部保存的 U 基准（amount）进行担保、浮盈与分成计算。
  const isCnyDenominatedAsset = ['CNY', 'RMB', '人民币', '元'].includes(String(order.coin || '').trim().toUpperCase());
  const currentValue = isOptionOrder
    ? optionCurrentValue
    : isCnyDenominatedAsset && qty > 0
      ? qty
      : (liveP !== null ? liveP * qty : null);
  const currentValueForRisk = currentValue !== null && !isOptionOrder && isCnyDenominatedAsset
    ? currentValue / cnyRate
    : currentValue;
  const riskValueInOrderCurrency = (value: number) => {
    if (amountCurrency === 'CNY') return value * cnyRate;
    if (amountCurrency === 'USDT') return value;
    return amountCurrencyPrice && amountCurrencyPrice > 0 ? value / amountCurrencyPrice : value;
  };
  const riskDisplayUnit = amountCurrency === 'CNY' ? '元' : amountCurrency === 'USDT' ? 'u' : amountCurrency;
  const isShort = isOptionOrder ? isShortOption : (order as any).trade_direction === 'short';
  // 现货、股票均用资产市值与真实买入价值比较；期权使用独立的合约标记价差额。
  const spotBuyValueUsdt = qty > 0 && price > 0 ? qty * quotedPriceUsdt : totalU;
  const floatPnlBase = isOptionOrder ? optionPremiumTotal : spotBuyValueUsdt;
  const floatPnl = isOptionOrder
    ? optionFloatPnl
    : (currentValueForRisk !== null && floatPnlBase !== null && floatPnlBase > 0
      ? (isShort ? floatPnlBase - currentValueForRisk : currentValueForRisk - floatPnlBase)
      : null);
  // 内部担保和风险敞口统一以 U 计算。是否需要把利息折为 U，只取决于订单保存的
  // 计息/结息币种，绝不能根据资产类型判断：例如 FG9975 的标的分类为“币”，但
  // 计息基数和利息都明确是人民币，若按“币”处理会把 13,808.22 元误当成 13,808.22 U。
  const interestRiskUsesCny = rateCur === 'CNY';
  const interestBaseRiskUsesCny = baseCur === 'CNY';
  const automaticAccruedForRisk = interestRiskUsesCny ? displayAccrued / cnyRate : displayAccrued;
  const linkedPendingInterestForRisk = hasExternalPendingInterest
    ? (linked37PendingInterestCny === null ? null : linked37PendingInterestCny / cnyRate)
    : automaticAccruedForRisk;
  const accruedForRisk = readConfirmedExposureGap(linkedPendingInterestForRisk) ?? Number.NaN;
  const totalPaidForRisk = interestRiskUsesCny ? displayPaid / cnyRate : displayPaid;
  // 37号利息分段全部以人民币存储。风险敞口内部统一为U，避免把人民币直接当成U。
  // null 表示查询尚未返回，前端此时显示“加载中”而不是用0错误替代。
  const linkedPaidInterestForRisk = hasExternalPaidInterest
    ? (linked37PaidInterestCny === null ? null : linked37PaidInterestCny / cnyRate)
    : totalPaidForRisk;
  const paidInterestForRisk = readConfirmedExposureGap(linkedPaidInterestForRisk) ?? Number.NaN;
  const interestBaseForRisk = interestBaseRiskUsesCny ? interestBaseNum / cnyRate : interestBaseNum;
  // 买入价值必须使用真实的买入价 × 数量，并统一折为 U；缺少买入价时安全回退订单保存金额。
  const buyValueForRisk = isOptionOrder
    ? (optionPremiumTotal ?? totalU)
    : (spotBuyValueUsdt > 0 ? spotBuyValueUsdt : totalU);
  const collateralGapBaseForRisk = buyValueForRisk;
  const floatPnlForRisk = isStockOrder && floatPnl !== null ? floatPnl / cnyRate : floatPnl;
  // 四种口径：担保差值、担保物+浮盈、持仓全额、初始本金。
  // 外部37号与手工股票的浮盈优先用各自已配置的数据源，普通订单用实时标的浮盈。
  const formulaFloatingPnlU = isExternalStockPnlSource
    ? extTagFloatingPnlU
    : isManualStockPnlSource
      ? (manualStockFloatPnlCny === null ? null : manualStockFloatPnlCny / cnyRate)
      : floatPnlForRisk;
  const currentHoldingValueForRisk = isExternalStockPnlSource
    ? extTagHoldingValueU
    : currentValueForRisk !== null
    ? (isStockOrder ? currentValueForRisk / cnyRate : currentValueForRisk)
    : (floatPnlForRisk !== null ? buyValueForRisk + floatPnlForRisk : null);
  const holdingGapForRisk = currentHoldingValueForRisk !== null
    ? currentHoldingValueForRisk - collateralGapBaseForRisk
    : null;
  // 第三种口径只衡量本段此刻的可变现市值，不把原始买入成本再次当作负债扣除。
  // 多头按市值计正值，空头按当前平仓成本计负值；股票手工/37号来源优先用其已配置的实际市值。
  const marketValueForFullValueRisk = isExternalStockPnlSource
    ? extTagHoldingValueU
    : isManualStockPnlSource
      ? (formulaFloatingPnlU === null ? null : buyValueForRisk + formulaFloatingPnlU)
      : currentValueForRisk;
  const signedMarketValueForFullValueRisk = marketValueForFullValueRisk === null
    ? null
    : (isShort ? -marketValueForFullValueRisk : marketValueForFullValueRisk);
  const fullValueExposure = signedMarketValueForFullValueRisk === null
    ? null
    : signedMarketValueForFullValueRisk - accruedForRisk + paidInterestForRisk;
  // 第四种口径不读取任何担保物、37号引用、市价或浮动盈亏；融资金额是已借出负债，
  // 因此从零减去订单原始融资金额，再扣待结、加已结利息。
  const initialPrincipalExposure = initialFinancingPrincipalU === null
    ? null
    : -initialFinancingPrincipalU - accruedForRisk + paidInterestForRisk;
  // 币本位担保暂只计真实担保物：本金、标的币价盈亏与正负利息均固定不计入。
  // 因而共享弹框第③项固定为0，真实担保物仅在第④项统一汇总。
  const coinNativeCollateralExposure = combinedCollateralValueU;
  // “担保−买入价值”始终扣真实买入价值，不能将计息/融资本金误作买入成本。
  const principalLentOutValueForRisk = collateralGapBaseForRisk;
  const optionExposure = isOptionOrder
    ? (usesCoinNativeCollateralFormula
      ? coinNativeCollateralExposure
      : usesInitialPrincipalFormula
      ? initialPrincipalExposure
      : usesPrincipalCoverageFormula
      ? (combinedCollateralValueU === null ? null : combinedCollateralValueU - principalLentOutValueForRisk - accruedForRisk + paidInterestForRisk)
      : usesFloatingPnlFormula
        ? (combinedCollateralValueU === null || formulaFloatingPnlU === null ? null : combinedCollateralValueU + formulaFloatingPnlU - accruedForRisk + paidInterestForRisk)
        : fullValueExposure)
    : null;
  const exposure = readConfirmedExposureGap(isOptionOrder
    ? optionExposure
    : usesCoinNativeCollateralFormula
      ? coinNativeCollateralExposure
    : usesInitialPrincipalFormula
      ? initialPrincipalExposure
    : usesPrincipalCoverageFormula
      ? (combinedCollateralValueU === null ? null : combinedCollateralValueU - principalLentOutValueForRisk - accruedForRisk + paidInterestForRisk)
    : usesFloatingPnlFormula
      ? (combinedCollateralValueU === null || formulaFloatingPnlU === null ? null : combinedCollateralValueU + formulaFloatingPnlU - accruedForRisk + paidInterestForRisk)
      : fullValueExposure);
  // 37号盈亏标签、担保标签均可独立使用；担保物也可完全手工录入。
  // 利息和借出本金属于52订单本身，始终按普通订单的风险公式处理。
  const linkedCollateralValueU = combinedCollateralValueU;
  const linkedFloatingPnlU = isExternalStockPnlSource
    ? extTagFloatingPnlU
    : isManualStockPnlSource
      ? (manualStockFloatPnlCny === null ? null : manualStockFloatPnlCny / cnyRate)
      : 0;
  const usesConfiguredStockRiskData = hasExternalCollateral || isConfiguredStockPnlSource;
  // 对37引用，实际持仓价值独立保留给“账户余额”展示；担保缺口股票项则严格
  // 采用管理员选择的净值盈亏口径，不能再用实际余额减52买入基准反推。
  // 其他既有手工股票路径继续保持原有「买入价值 + 浮盈」兼容计算。
  const linkedHoldingValueU = isExternalStockPnlSource
    ? extTagHoldingValueU
    : (linkedFloatingPnlU === null ? null : buyValueForRisk + linkedFloatingPnlU);
  const linkedStockContributionU = usesFloatingPnlFormula ? linkedFloatingPnlU : -principalLentOutValueForRisk;
  const externalNonSharedGapU = readConfirmedExposureGap(usesConfiguredStockRiskData
    && (usesCoinNativeCollateralFormula || (linkedPendingInterestForRisk !== null
      && linkedPaidInterestForRisk !== null))
    ? usesCoinNativeCollateralFormula
      ? linkedCollateralValueU
      : usesInitialPrincipalFormula
      ? initialPrincipalExposure
      : usesPrincipalCoverageFormula
      ? (linkedCollateralValueU === null ? null : linkedCollateralValueU - principalLentOutValueForRisk - accruedForRisk + paidInterestForRisk)
      : usesFloatingPnlFormula
        ? (linkedCollateralValueU === null || linkedFloatingPnlU === null
          ? null
          : linkedCollateralValueU + linkedFloatingPnlU - accruedForRisk + paidInterestForRisk)
        : fullValueExposure
    : null);
  // 共享担保模式分为两层口径：
  // 1) 卡片行内的「本订单担保缺口/余量」必须计入本订单实际选定的担保物；
  // 2) 共享池弹窗才把同一人的全部订单、担保物统一汇总。
  // 过去第 1 层只计算了持仓盈亏与利息，漏掉本订单的手工/37号担保物，
  // 会让已有充足担保物的订单错误显示为大额缺口。
  // 「已选择共享」是卡片上的状态标识；初始本金口径也必须继续显示红色“共享担保”，
  // 方便管理员确认该段的选择没有丢失。
  const hasCrossOrderSharedSelection = orderShareMode === 'self';
  // 但初始本金从不接收或贡献共享担保物，故实际参与共享池合计的经济口径仍须排除它。
  const isSharedMode = hasCrossOrderSharedSelection && !usesInitialPrincipalFormula;
  // 已选择共享的订单一律打开同一套标准共享担保说明版式。初始本金仅在该版式
  // 中单列展示为独立公式，不参与实际共享池合计，也不改变本订单缺口公式。
  const useUnifiedSharedDialog = hasCrossOrderSharedSelection;
  const selectedButExcludedSharedOrders = Array.isArray((sharedPoolInfo as any)?.selectedButExcludedOrders)
    ? (sharedPoolInfo as any).selectedButExcludedOrders
    : [];
  const sharedPoolLoading = useUnifiedSharedDialog && !sharedPoolInfo;
  // 本金浮动亏损：亏损时取绝对值，盈利时为 0（保留给风险提示扩展使用）。
  const principalLoss = floatPnl !== null ? Math.max(0, -floatPnl) : 0;
  // 当前卡片始终以自身订单数据计算本段缺口。共享池接口只服务于问号弹窗的“跨订单汇总”，
  // 绝不能在打开弹窗后把个人快照里的旧公式、旧利息或旧担保物反向覆盖列表卡片。
  const sharedOrderCollateralValueU = combinedCollateralValueU;
  const sharedOrderFloatingPnlU = formulaFloatingPnlU;
  const sharedOrderPendingInterestU = accruedForRisk;
  const sharedOrderPaidInterestU = paidInterestForRisk;
  const sharedOrderGapBaseU = collateralGapBaseForRisk;
  const sharedOrderBuyValueU = buyValueForRisk;
  const sharedOrderHoldingValueU = (() => {
    return sharedOrderFloatingPnlU === null ? null : sharedOrderBuyValueU + sharedOrderFloatingPnlU;
  })();
  const sharedOrderStockContributionU = (() => {
    return sharedOrderHoldingValueU === null ? null : sharedOrderHoldingValueU - sharedOrderGapBaseU;
  })();
  // 行内「担保缺口/余量」与非共享订单使用完全相同的单订单公式。
  // 共享只改变担保物可以在池内共同覆盖的总计判断，不能抹掉该订单本身的担保物。
  const sharedOrderRiskFormula = collateralRiskFormula;
  const sharedOrderUsesPrincipalCoverage = sharedOrderRiskFormula === 'principal_coverage';
  const sharedOrderUsesFloatingPnl = sharedOrderRiskFormula === 'floating_pnl';
  const sharedOrderUsesCoinNativeCollateral = sharedOrderRiskFormula === 'coin_native_collateral';
  const sharedOrderBorrowedValueU = (() => {
    // 两种口径均以真实买入价值为本金额度，不能改用标的实时市值。
    return sharedOrderGapBaseU > 0 ? sharedOrderGapBaseU : principalLentOutValueForRisk;
  })();
  const sharedOrderExposure = readConfirmedExposureGap(sharedOrderUsesCoinNativeCollateral
    ? sharedOrderCollateralValueU
    : usesInitialPrincipalFormula
    ? initialPrincipalExposure
    : isOptionOrder
    // 期权共享担保复用同一单订单口径。
    ? optionExposure
    : sharedOrderUsesPrincipalCoverage
      ? (sharedOrderCollateralValueU !== null
        ? sharedOrderCollateralValueU - sharedOrderBorrowedValueU - sharedOrderPendingInterestU + sharedOrderPaidInterestU
        : null)
      : sharedOrderUsesFloatingPnl
        ? (sharedOrderCollateralValueU === null || sharedOrderStockContributionU === null
          ? null
          : sharedOrderCollateralValueU + sharedOrderStockContributionU - sharedOrderPendingInterestU + sharedOrderPaidInterestU)
        : -sharedOrderBorrowedValueU - sharedOrderPendingInterestU + sharedOrderPaidInterestU);
  // 共享池中的37标签订单使用服务端回传的标签净值盈亏，不能再按股票行情价推算。
  // 同一标签的担保物与净值盈亏都只计一次；各订单的待结利息/借出本金仍分别计入。
  const sharedPoolRemainingU = (() => {
    if (!isSharedMode || !sharedPoolInfo) return null;
    const poolOrders = (sharedPoolInfo as any).orders;
    const totalCollateral = readConfirmedExposureGap((sharedPoolInfo as any).totalCollateralValue) ?? Number.NaN;
    if (!Array.isArray(poolOrders) || !Number.isFinite(totalCollateral)) return null;
    const counted37Tags = new Set<string>();
    const counted37PendingInterestTags = new Set<string>();
    const counted37PaidInterestTags = new Set<string>();
    // 先汇总所有订单“未计担保物”的余量，调用端再一次性加上共享担保物，避免重复计入。
    let remaining = 0;
    for (const poolOrder of poolOrders) {
      const interestCurrency = String(poolOrder.interestBaseCurrency || 'USDT').trim().toUpperCase();
      const isInterestCny = ['CNY', 'RMB', '人民币'].includes(interestCurrency);
      const principalU = isInterestCny ? Number(poolOrder.principal ?? 0) / cnyRate : Number(poolOrder.principal ?? 0);
      const accruedInterestRaw = Number(poolOrder.accruedInterest ?? ((Number(poolOrder.pendingInterest ?? 0)) + (Number(poolOrder.paidInterest ?? 0))));
      const paidInterestRaw = Number(poolOrder.paidInterest ?? 0);
      const linkedPendingInterestCny = poolOrder.linked37PendingInterestCny;
      const linkedPaidInterestCny = poolOrder.linked37PaidInterestCny;
      const linkedPendingInterestTag = typeof poolOrder.linked37PendingInterestTagName === 'string' ? poolOrder.linked37PendingInterestTagName : '';
      const linkedPaidInterestTag = typeof poolOrder.linked37PaidInterestTagName === 'string'
        ? poolOrder.linked37PaidInterestTagName
        : (typeof poolOrder.linked37InterestTagName === 'string' ? poolOrder.linked37InterestTagName : '');
      let accruedInterestU = isInterestCny ? accruedInterestRaw / cnyRate : accruedInterestRaw;
      if (linkedPendingInterestCny !== null && linkedPendingInterestCny !== undefined) {
        if (linkedPendingInterestTag && counted37PendingInterestTags.has(linkedPendingInterestTag)) {
          accruedInterestU = 0;
        } else {
          if (linkedPendingInterestTag) counted37PendingInterestTags.add(linkedPendingInterestTag);
          accruedInterestU = Number(linkedPendingInterestCny) / cnyRate;
        }
      }
      let paidInterestU = isInterestCny ? paidInterestRaw / cnyRate : paidInterestRaw;
      if (linkedPaidInterestCny !== null && linkedPaidInterestCny !== undefined) {
        if (linkedPaidInterestTag && counted37PaidInterestTags.has(linkedPaidInterestTag)) {
          paidInterestU = 0;
        } else {
          if (linkedPaidInterestTag) counted37PaidInterestTags.add(linkedPaidInterestTag);
          paidInterestU = Number(linkedPaidInterestCny) / cnyRate;
        }
      }
      // 币本位担保的第③项固定为0；本金、标的行情和正负利息均暂不参与。
      // 真实担保物仅在第④项统一加回，不能在这里重复计值。
      if (poolOrder.collateralRiskFormula === 'coin_native_collateral') {
        continue;
      }
      const serverGapBaseU = Number(poolOrder.collateralGapBaseU);
      const gapBaseU = Number.isFinite(serverGapBaseU) && serverGapBaseU > 0
        ? serverGapBaseU
        : (poolOrder.collateralRiskFormula === 'principal_coverage'
          || (poolOrder.collateralRiskFormula !== 'floating_pnl' && (poolOrder.principalLentOut === true || poolOrder.principalLentOut === 1))
          ? principalU
          : 0);
      // 新订单把37号担保物、37号浮盈来源分开返回；旧接口仍回退原字段。
      const linkedTag = typeof poolOrder.linked37PnlTagName === 'string'
        ? poolOrder.linked37PnlTagName
        : (typeof poolOrder.linked37TagName === 'string' ? poolOrder.linked37TagName : '');
      let holdingValueU: number | null = null;
      let stockContributionU: number | null = null;
      if (linkedTag) {
        if (!counted37Tags.has(linkedTag)) {
          counted37Tags.add(linkedTag);
          const holdingValue = readConfirmedExposureGap(poolOrder.linked37HoldingValue) ?? Number.NaN;
          const floatingPnl = readConfirmedExposureGap(poolOrder.linked37FloatingPnl) ?? Number.NaN;
          if (!Number.isFinite(holdingValue) || !Number.isFinite(floatingPnl)) return null;
          holdingValueU = holdingValue;
          // 37引用的担保风险项只取标签自身的净值盈亏，已由服务端按raw/leveraged
          // 配置计算；不得改用账户余额减52订单基准重建。
          stockContributionU = floatingPnl;
        } else {
          holdingValueU = 0;
          stockContributionU = 0;
        }
      } else if (poolOrder.assetType === 'crypto_option') {
        holdingValueU = 0;
        stockContributionU = -gapBaseU;
      } else {
        const coin = String(poolOrder.coin || '').toUpperCase();
        const quantity = Number(poolOrder.quantity ?? 0);
        const price = livePrices[coin] ?? (poolOrder.currentPrice !== null && poolOrder.currentPrice !== undefined ? Number(poolOrder.currentPrice) : null);
        const currentValue = coin === 'CNY' ? quantity / cnyRate : (price !== null ? Number(price) * quantity : null);
        if (currentValue === null || !Number.isFinite(currentValue)) return null;
        const buyValue = Number(poolOrder.buyValue ?? 0);
        const buyCurrency = String(poolOrder.buyValueCurrency || 'USDT').trim().toUpperCase();
        const buyValueU = ['CNY', 'RMB', '人民币'].includes(buyCurrency) ? buyValue / cnyRate : buyValue;
        holdingValueU = currentValue;
        stockContributionU = currentValue - (gapBaseU > 0 ? gapBaseU : buyValueU);
      }
      const poolFormula = ['principal_coverage', 'floating_pnl', 'full_value', 'coin_native_collateral'].includes(String(poolOrder.collateralRiskFormula))
        ? String(poolOrder.collateralRiskFormula)
        : ((poolOrder.principalLentOut === true || poolOrder.principalLentOut === 1) ? 'principal_coverage' : 'floating_pnl');
      // 共享担保物会在循环外统一加一次：差值／全额先扣买入价值，浮盈口径先计浮动盈亏。
      const borrowedValueU = gapBaseU > 0 ? gapBaseU : (holdingValueU ?? principalU);
      const holdingContributionU = poolFormula === 'floating_pnl' ? stockContributionU : -borrowedValueU;
      if (holdingContributionU === null || !Number.isFinite(holdingContributionU)) return null;
      remaining += holdingContributionU - accruedInterestU + paidInterestU;
    }
    return readConfirmedExposureGap(remaining);
  })();
  // 列表卡只展示本段担保物；共享池总担保仅在问号弹窗中汇总，避免打开弹窗后卡片跳数。
  const externalCollateralValueU = isSharedMode ? sharedOrderCollateralValueU : combinedCollateralValueU;
  const externalCollateralValueCny = externalCollateralValueU !== null && Number.isFinite(externalCollateralValueU)
      ? externalCollateralValueU * cnyRate
      : null;
  // 共享模式：优先显示本订单含担保物的余量/缺口；担保物价格未就绪时保持加载状态，
  // 不再退回成漏算担保物的数值。
  // 非共享的37号标签订单用含利息的外部担保公式，其他订单沿用原有 exposure 逻辑。
  const effectiveExposure = isSharedMode ? sharedOrderExposure : (externalNonSharedGapU ?? exposure);
  // 联合内部共享池的每段只贡献“未计担保物”的风险项；父订单在下面把该池的
  // 手工担保物总值统一加一次。这样不会因每张子卡渲染而把同一资产重复相加。
  // 37号标签（担保、浮盈和利息）保持第一段的独立来源，绝不作为本订单各段共用的池资产。
  const jointInternalFloatingPnlU = isExternalStockPnlSource ? floatPnlForRisk : formulaFloatingPnlU;
  const jointInternalAccruedForRisk = hasExternalPendingInterest ? automaticAccruedForRisk : accruedForRisk;
  const jointInternalPaidForRisk = hasExternalPaidInterest ? totalPaidForRisk : paidInterestForRisk;
  const jointInternalRiskContribution = usesJointInternalSharedCollateral && collateralRiskFormula !== 'full_value' && !usesInitialPrincipalFormula
    ? (usesCoinNativeCollateralFormula
      ? 0
      : usesPrincipalCoverageFormula
      ? -principalLentOutValueForRisk - jointInternalAccruedForRisk + jointInternalPaidForRisk
      : jointInternalFloatingPnlU === null
        ? null
        : jointInternalFloatingPnlU - jointInternalAccruedForRisk + jointInternalPaidForRisk)
    : null;
  useEffect(() => {
    const callback = jointSegmentMode
      ? onJointInternalRiskContributionChange
      : (primaryJointInternalShareEnabled ? handleJointInternalRiskContributionChange : undefined);
    const segmentId = jointSegmentMode ? String(jointInternalRiskSegmentId || '') : '__primary__';
    if (!callback || !segmentId) return;
    callback(segmentId, Number.isFinite(jointInternalRiskContribution) ? jointInternalRiskContribution : null);
    return () => callback(segmentId, null);
  }, [jointSegmentMode, onJointInternalRiskContributionChange, jointInternalRiskSegmentId, primaryJointInternalShareEnabled, handleJointInternalRiskContributionChange, jointInternalRiskContribution]);
  const jointInternalPoolCollateralValueU = useMemo(() => {
    if (jointSegmentMode || jointInternalSharedMemberIds.length === 0) return null;
    let total = 0;
    for (const asset of jointSharedCollateralAssets) {
      const quantity = Number(asset?.qty);
      const coin = String(asset?.coin || '').trim().toUpperCase();
      if (!coin || !Number.isFinite(quantity) || quantity <= 0) continue;
      const unitPrice = coin === 'CNY' ? 1 / cnyRate : (coin === 'USDT' ? 1 : Number(livePrices[coin]));
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
      total += quantity * unitPrice;
    }
    return total;
  }, [jointSegmentMode, jointInternalSharedMemberIds, jointSharedCollateralAssets, cnyRate, livePrices]);
  const jointInternalPoolRemainingU = useMemo(() => {
    if (jointSegmentMode || jointInternalSharedMemberIds.length === 0 || jointInternalPoolCollateralValueU === null) return null;
    let riskTotal = 0;
    for (const memberId of jointInternalSharedMemberIds) {
      const contribution = jointInternalRiskContributions[memberId];
      if (!Number.isFinite(contribution)) return null;
      riskTotal += Number(contribution);
    }
    return jointInternalPoolCollateralValueU + riskTotal;
  }, [jointSegmentMode, jointInternalSharedMemberIds, jointInternalPoolCollateralValueU, jointInternalRiskContributions]);
  // 担保余量：正数表示担保充足，负数表示仍需补足。
  const isSufficient = effectiveExposure !== null && effectiveExposure >= 0;
  // 共享模式下缺口计算不再依赖 sharedPoolInfo，不需要显示「计算中...」
  // sharedPoolLoading 仅用于弹窗内共享池汇总区域的加载状态
  const showExposureLoading = readConfirmedExposureGap(effectiveExposure) === null;
  // 编辑页口径对比直接复用订单卡已经完成的实时行情、37号引用与共享担保计算，
  // 不能在父级再用简化公式重算，否则股票、期权和人民币利息会与卡片显示不一致。
  const collateralFormulaPreview = useMemo<FunderCollateralFormulaPreview>(() => {
    const previewCollateralValueU = isSharedMode
      ? sharedOrderCollateralValueU
      : usesConfiguredStockRiskData
        ? linkedCollateralValueU
        : combinedCollateralValueU;
    const previewBaseValueU = isSharedMode
      ? sharedOrderBorrowedValueU
      : principalLentOutValueForRisk;
    const previewFloatingPnlU = isSharedMode
      ? sharedOrderFloatingPnlU
      : usesConfiguredStockRiskData
        ? linkedFloatingPnlU
        : formulaFloatingPnlU;
    const previewMarketValueU = signedMarketValueForFullValueRisk;
    const previewPendingInterestU = isSharedMode
      ? sharedOrderPendingInterestU
      : (hasExternalPendingInterest ? linkedPendingInterestForRisk : accruedForRisk);
    const previewPaidInterestU = isSharedMode
      ? sharedOrderPaidInterestU
      : (hasExternalPaidInterest ? linkedPaidInterestForRisk : paidInterestForRisk);
    const hasBase = previewBaseValueU !== null && Number.isFinite(previewBaseValueU) && previewBaseValueU > 0;
    const hasInterest = previewPendingInterestU !== null
      && Number.isFinite(previewPendingInterestU)
      && previewPaidInterestU !== null
      && Number.isFinite(previewPaidInterestU);
    const principalCoverageGapU = hasBase && hasInterest && previewCollateralValueU !== null && Number.isFinite(previewCollateralValueU)
      ? previewCollateralValueU - previewBaseValueU - previewPendingInterestU + previewPaidInterestU
      : null;
    const floatingPnlGapU = hasBase && hasInterest && previewCollateralValueU !== null && Number.isFinite(previewCollateralValueU)
      && previewFloatingPnlU !== null && Number.isFinite(previewFloatingPnlU)
      ? previewCollateralValueU + previewFloatingPnlU - previewPendingInterestU + previewPaidInterestU
      : null;
    const fullValueGapU = hasInterest && previewMarketValueU !== null && Number.isFinite(previewMarketValueU)
      ? previewMarketValueU - previewPendingInterestU + previewPaidInterestU
      : null;
    const initialPrincipalGapU = hasInterest && initialFinancingPrincipalU !== null && Number.isFinite(initialFinancingPrincipalU)
      ? -initialFinancingPrincipalU - previewPendingInterestU + previewPaidInterestU
      : null;
    const coinNativeCollateralGapU = previewCollateralValueU !== null && Number.isFinite(previewCollateralValueU)
      ? previewCollateralValueU
      : null;
    return {
      collateralValueU: previewCollateralValueU,
      baseValueU: hasBase ? previewBaseValueU : null,
      initialPrincipalU: initialFinancingPrincipalU,
      marketValueU: previewMarketValueU,
      floatingPnlU: previewFloatingPnlU,
      pendingInterestU: previewPendingInterestU,
      paidInterestU: previewPaidInterestU,
      principalCoverageGapU,
      floatingPnlGapU,
      fullValueGapU,
      initialPrincipalGapU,
      coinNativeCollateralGapU,
    };
  }, [
    cnyRate,
    isSharedMode,
    sharedOrderCollateralValueU,
    sharedOrderBorrowedValueU,
    sharedOrderFloatingPnlU,
    sharedOrderPendingInterestU,
    sharedOrderPaidInterestU,
    usesConfiguredStockRiskData,
    linkedCollateralValueU,
    principalLentOutValueForRisk,
    linkedFloatingPnlU,
    formulaFloatingPnlU,
    signedMarketValueForFullValueRisk,
    initialFinancingPrincipalU,
    hasExternalPendingInterest,
    linkedPendingInterestForRisk,
    accruedForRisk,
    hasExternalPaidInterest,
    linkedPaidInterestForRisk,
    paidInterestForRisk,
  ]);
  useEffect(() => {
    // 多段预览里所有段卡片都会挂载并计算结果；只有当前选中的段可以回传试算，
    // 否则隐藏的主段会在子段之后覆盖，出现“卡片是第2段、试算却是主段”的串段。
    const previewSegmentId = String((order as any).joint_segment_id || '__primary__');
    const isActiveFormulaPreviewSegment = !isPreviewSegmentAccordion || previewFocusedSegmentId === previewSegmentId;
    if (!onCollateralFormulaPreviewChange || !isActiveFormulaPreviewSegment) return;
    const canonicalOrderId = Number(order.id);
    if (Number.isFinite(canonicalOrderId)) onCollateralFormulaPreviewChange(canonicalOrderId, collateralFormulaPreview);
  }, [onCollateralFormulaPreviewChange, order.id, collateralFormulaPreview, isPreviewSegmentAccordion, previewFocusedSegmentId, (order as any).joint_segment_id]);
  // 每张订单卡都上报最终担保缺口。共享弹窗直接读取此结果，避免手工组合、37号标签
  // 或人民币利息在服务端摘要中被再次简化或重复计算。
  useEffect(() => {
    if (!onExposureGapChange) return;
    // 外部担保数据未到齐时，exposure 只剩浮盈/利息的简化值。绝不能用它覆盖
    // 已有的最终缺口；待完整 externalNonSharedGapU 产生后再发布。
    const canonicalOrderId = Number(order.id);
    if (hasExternalCollateral && !isSharedMode && externalNonSharedGapU === null) return;
    const finalGap = isSharedMode ? sharedOrderExposure : (externalNonSharedGapU ?? exposure);
    if (finalGap !== null && Number.isFinite(finalGap) && Number.isFinite(canonicalOrderId)) {
      onExposureGapChange(canonicalOrderId, finalGap, combinedCollateralValueU);
    }
  }, [sharedOrderExposure, externalNonSharedGapU, exposure, combinedCollateralValueU, hasExternalCollateral, isSharedMode, onExposureGapChange, order.id]);

  const renderCollateralGapValue = (gapU: number) => {
    const color = gapU < 0 ? '#16A34A' : '#DC2626';
    const primaryIsCny = collateralGapPrimaryDisplay === 'CNY';
    const primaryValue = primaryIsCny ? gapU * cnyRate : gapU;
    const approxValue = approxCollateralGap === 'hidden'
      ? null
      : approxCollateralGap === 'CNY'
        ? gapU * cnyRate
        : gapU;
    const primaryUnit = primaryIsCny ? '元' : 'u';
    const approxUnit = approxCollateralGap === 'CNY' ? '元' : 'u';
    const format = (value: number, isCny: boolean) => `${value >= 0 ? '+' : ''}${formatFunderCollateralGap(value, isCny ? 'CNY' : 'U')}`;
    return (
      <span className="inline-block text-right leading-tight tabular-nums" style={{ color }}>
        <span className="block font-medium">{format(primaryValue, primaryIsCny)} {primaryUnit}</span>
        {approxValue !== null && (
          <span className="block mt-0.5 text-[10px] font-medium" style={{ color: '#9CA3AF' }}>≈ {format(approxValue, approxCollateralGap === 'CNY')} {approxUnit}</span>
        )}
      </span>
    );
  };

  return (
    <>
    <div
      ref={jointSegmentMode ? undefined : cardExportRef}
      className={jointSegmentMode ? 'w-full relative overflow-hidden' : 'rounded-lg overflow-hidden relative'}
      style={jointSegmentMode
        ? { background: isSettled ? '#FFF7F7' : (isParticipantVisual ? '#F0FDF4' : '#ffffff') }
        : {
            background: isPrimaryJointSegmentSettled ? '#FFF7F7' : (isParticipantVisual ? '#F0FDF4' : '#ffffff'),
            border: isPrimaryJointSegmentSettled ? '1px solid #FECACA' : (isParticipantVisual ? '1px solid #86EFAC' : '1px solid #E8EDFF'),
            boxShadow: isPrimaryJointSegmentSettled ? '0 1px 5px rgba(220,38,38,0.10)' : (isParticipantVisual ? '0 1px 5px rgba(5,150,105,0.12)' : '0 1px 4px rgba(26,35,64,0.05)'),
          }}
    >
      {external37ReadError && <div role="alert" className="px-4 py-2 text-xs text-red-600 bg-red-50">37号数据读取失败，请稍后重试</div>}
      {isSettled && (
        <div className="absolute inset-0 pointer-events-none select-none flex items-center justify-center" style={{ backgroundColor: 'rgba(220,38,38,0.06)', zIndex: 10 }}>
          <div style={{ border: '3px solid rgba(220,38,38,0.35)', color: 'rgba(220,38,38,0.35)', borderRadius: '8px', padding: '8px 24px', fontSize: '28px', fontWeight: 800, letterSpacing: '6px', lineHeight: '1.4', whiteSpace: 'nowrap', transform: 'rotate(-15deg)', textAlign: 'center' }}>
            <div>已结清</div>
            {settledTimestamp && <div style={{ marginTop: '2px', fontSize: '9px', fontWeight: 700, letterSpacing: '0.6px', lineHeight: 1.25 }}>结清 {settledTimestamp}</div>}
          </div>
        </div>
      )}

      {!jointSegmentMode && !isSettled && isPrimaryJointSegmentSettled && (
        <div className="border-b px-4 py-1.5 text-center text-xs font-semibold" style={{ borderColor: '#FECACA', color: '#B91C1C', backgroundColor: '#FFF1F2' }}>
          订单主体段已结清{settledTimestamp ? ` · 结算日 ${settledTimestamp}` : ''}，其余关联分段继续持有
        </div>
      )}
      {Number(ledgerId) === 52 && (isSettlementFinal || walletCollateralDisplay.state !== 'loaded') && (
        <div data-wallet-collateral-state className="relative z-20 border-b border-slate-100 bg-slate-50 px-3 py-2 text-[11px] leading-4 break-words">
          <p className={walletCollateralDisplay.state === 'loaded' && walletCollateralDisplay.currentWalletAssets.length === 0 ? 'text-emerald-700' : 'text-amber-700'}>
            {walletCollateralDisplay.state !== 'loaded' ? '当前钱包冻结尚未确认，请更新后核对' : walletCollateralDisplay.currentWalletAssets.length === 0 ? '当前钱包冻结已解除（本段无冻结）' : '当前仍有钱包冻结，请核对关联用户/分段'}
          </p>
          {isSettlementFinal ? <p className="mt-1 text-slate-500">下方担保为历史原登记及结清时估值，不代表当前冻结，也不代表现金已支付。</p> : registeredWalletCollateralAssets.length > 0 && <p className="mt-1 text-slate-500">原登记钱包担保：{registeredWalletCollateralAssets.map(asset => `${formatWalletStyleAssetAmount(asset.coin, asset.qty)} ${asset.coin}`).join('、')}；当前冻结待确认。</p>}
        </div>
      )}
      {!jointSegmentMode && <>
      {/* 帽子：标签行 + 操作按钮 */}
      <div
        className="flex items-start gap-2 px-4 py-2"
        style={{
          borderBottom: isParticipantVisual ? '1px solid #BBF7D0' : '1px solid #E4E8F5',
          backgroundColor: isParticipantVisual ? '#DCFCE7' : '#D0D6EE',
        }}
      >

        {/* 状态：仅非持有中时显示（圆点 + 文字） */}
        {order.status !== 'active' && (
          isAdmin && !isInvited ? (
            <button
              onClick={() => setShowStatusSheet(true)}
              className="flex items-center gap-1 transition-opacity hover:opacity-60 shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: statusColor }} />
              <span className="text-[11px] font-medium" style={{ color: statusColor }}>{statusLabel}</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: statusColor }} />
              <span className="text-[11px] font-medium" style={{ color: statusColor }}>{statusLabel}</span>
            </span>
          )
        )}
        {/* 标签区：默认仅显示一行，展开后显示全部；自动标签与手动标签均计数 */}
        <div ref={headerTagsRef} className={`relative flex items-center gap-1 flex-1 min-w-0 ${headerTagsExpanded ? 'flex-wrap' : 'flex-nowrap overflow-hidden h-6'}`}>
          {show('showOwnerName') && isOwnerView && ownerGroupHeaderLabel && (
            <span data-header-tag className="text-[11px] font-medium px-1.5 py-0.5 rounded truncate max-w-[190px] shrink-0" style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }} title={ownerGroupHeaderLabel}>
              {ownerGroupHeaderLabel}
            </span>
          )}
          {show('showOwnerName') && !isOwnerView && headerOwnerLabel && (
            <span data-header-tag className="text-[11px] font-medium px-1.5 py-0.5 rounded truncate max-w-[130px] shrink-0" style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }}>
              {isParticipantVisual ? `拥有者 ${headerOwnerLabel}` : headerOwnerLabel}
            </span>
          )}
          {show('showOwnerName') && !isOwnerView && isParticipantVisual && headerCollaboratorLabel && (
            <span data-header-tag className="text-[11px] font-medium px-1.5 py-0.5 rounded truncate max-w-[130px] shrink-0" style={{ backgroundColor: '#DCFCE7', color: '#15803D' }}>
              参与者 {headerCollaboratorLabel}
            </span>
          )}
          {show('assetType') && headerAssetTypes.map(assetType => (
            <span
              key={assetType}
              data-header-tag
              className="text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0"
              style={assetType === 'crypto_option'
                ? { backgroundColor: '#F3E8FF', color: '#7C3AED' }
                : assetType === 'stock'
                  ? { backgroundColor: '#FEF3C7', color: '#B45309' }
                  : { backgroundColor: '#EDEEF5', color: '#4B5563' }
              }
            >
              {assetType === 'stock' ? '股票' : assetType === 'crypto_option' ? '期权' : '数字币'}
            </span>
          ))}
          {manualHeaderTags.map((tag, i) => (
            <span
              key={`${tag}-${i}`}
              data-header-tag
              className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${headerTagsExpanded ? 'shrink-0 max-w-full whitespace-normal break-all' : 'shrink min-w-[54px] max-w-[220px] truncate'}`}
              style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }}
            >
              {tag}
            </span>
          ))}
          {!headerTagsExpanded && hasHeaderTagOverflow && (
            <span
              className="absolute right-0 top-0 h-6 w-8 pointer-events-none flex items-center justify-end pr-0.5 text-[12px]"
              style={{
                color: '#9CA3AF',
                background: isParticipantVisual
                  ? 'linear-gradient(90deg, rgba(220,252,231,0), #DCFCE7 58%)'
                  : 'linear-gradient(90deg, rgba(208,214,238,0), #D0D6EE 58%)',
              }}
            >
              …
            </span>
          )}
        </div>
        {hasHeaderTagOverflow && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); setHeaderTagsExpanded(v => !v); }}
            className="flex items-center gap-0.5 shrink-0 h-6 px-1 rounded-md"
            style={{ color: '#9CA3AF' }}
            aria-label={headerTagsExpanded ? `收起${headerTagCount}个标签` : `展开${headerTagCount}个标签`}
          >
            <span className="text-[11px] font-semibold tabular-nums">{headerTagCount}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${headerTagsExpanded ? 'rotate-180' : ''}`} />
          </button>
        )}
        {hasJointSegments && (
          <button
            type="button"
            onClick={(event) => { event.stopPropagation(); setJointSegmentsCollapsed((collapsed) => !collapsed); }}
            className="flex h-6 shrink-0 items-center gap-0.5 rounded-md px-1 text-[11px] font-semibold"
            style={{ color: '#526A9D' }}
            aria-expanded={!jointSegmentsCollapsed}
            aria-label={jointSegmentsCollapsed ? `展开${jointLentPrincipalSummary.segmentCount}段订单明细` : `收起${jointLentPrincipalSummary.segmentCount}段订单明细`}
          >
            <span>{jointSegmentsCollapsed ? '展开' : '收起'}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${jointSegmentsCollapsed ? '-rotate-90' : 'rotate-90'}`} />
          </button>
        )}
        {allowImageDownload && (
          <React.Suspense fallback={null}>
            <OrderCardImageDownload
              targetRef={cardExportRef}
              currentUser={currentUser}
              orderNo={order.order_no || order.id}
              color="#64748B"
              variant="icon"
            />
          </React.Suspense>
        )}
      </div>
      </>}

      {hasJointSegments && jointSegmentsCollapsed && (
        <div className="border-b px-4 py-2.5" style={{ borderColor: '#E4E8F5', backgroundColor: '#F8FAFC' }}>
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-xs font-medium text-slate-500">{jointLentPrincipalSummary.segmentCount} 段 · 借出本金合计</span>
            <span className="min-w-0 text-right text-sm font-semibold tabular-nums text-slate-800">
              {jointLentPrincipalSummary.totals.length > 0
                ? jointLentPrincipalSummary.totals.map(({ currency, amount }) => formatJointLentPrincipal(amount, currency)).join(' · ')
                : '暂无借出本金'}
            </span>
          </div>
          {jointLentPrincipalSummary.settledSegmentCount > 0 && (
            <p className="mt-1 text-[10px] text-slate-400">含已结清 {jointLentPrincipalSummary.settledSegmentCount} 段；仅合计各段保存的借出本金，不含利息、担保和浮盈亏。</p>
          )}
        </div>
      )}

      {shouldRenderJointSegmentDetails && isPreviewSegmentAccordion && (
        <div className="flex items-center gap-1 overflow-x-auto border-b px-3 py-1.5" style={{ borderColor: '#E4E8F5', backgroundColor: '#F8FAFC' }}>
          {jointSegmentDisplayEntries.map((entry) => {
            const active = previewFocusedSegmentId === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={(event) => { event.stopPropagation(); onPreviewSegmentFocusChange?.(entry.id); }}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${active ? (entry.isPrimary ? 'border-blue-500 bg-blue-500 text-white' : 'border-indigo-500 bg-indigo-500 text-white') : 'border-slate-200 bg-white text-slate-600'}`}
                aria-pressed={active}
              >
                第 {entry.displayIndex + 1} 段{entry.isPrimary ? '（订单主体）' : ''}
              </button>
            );
          })}
        </div>
      )}

      <div className={!jointSegmentMode && jointOrderSegments.length > 0 ? 'flex flex-col' : undefined}>
      {shouldRenderJointSegmentDetails && isPrimaryPreviewSegmentExpanded && <div style={!jointSegmentMode && jointOrderSegments.length > 0 ? { order: primaryJointSegmentDisplayNumber } : undefined}>
      {finitePositive(cnyRate) === null && <p className="px-4 py-2 text-xs text-amber-700">{isSettlementFinal ? '未保存结算汇率；原币金额和数量保留，历史换汇估值未知。' : '人民币估值/汇率待更新；原币金额和数量保留，换汇风险估值暂不确定。'}</p>}
      {/* 主体：左右两栏布局 */}
      <FunderFieldSlotContext.Provider value={fieldSlotCtx}>
      <div className="flex">

        {/* 左栏：持有资产 */}
        <div className="w-1/2 p-4 pr-3">
          <div className="flex items-center gap-0.5 mb-0.5">
            <span className="text-[10px] font-medium" style={{ color: '#3B82F6' }}>
              {displayFinancingAsPrimary
                ? `${primaryAmountLabel} (${amountCurrency})`
                : `币种数量 (${isOptionOrder ? optionQtyUnit : order.coin})`}
            </span>
            {(order as any).order_fill_status === 'pending' && (
              <span className="ml-1 text-[10px] font-bold px-1.5 py-0.5" style={{ borderRadius: '4px', color: '#fff', backgroundColor: '#F97316' }}>挂单中</span>
            )}
            {isParticipantVisual && (
              <span className="ml-1 text-[10px] font-bold px-1.5 py-0" style={{ borderRadius: '4px', color: '#16A34A', backgroundColor: '#fff', border: '1px solid #16A34A' }}>参与</span>
            )}
            {assetFundingType && (
              <span
                className="ml-1 text-[10px] font-bold px-1.5 py-0"
                style={assetFundingType === 'self'
                  ? { borderRadius: '4px', color: '#047857', backgroundColor: '#ECFDF5', border: '1px solid #6EE7B7' }
                  : hasExplicitPrincipalLentOut
                    ? { borderRadius: '4px', color: '#B45309', backgroundColor: '#FFFBEB', border: '1px solid #FCD34D' }
                    : { borderRadius: '4px', color: '#1D4ED8', backgroundColor: '#EFF6FF', border: '1px solid #93C5FD' }}
              >
                {assetFundingType === 'self' ? '自' : hasExplicitPrincipalLentOut ? '借' : '融'}
              </span>
            )}
            {order.asset_type === 'crypto' && show('showTradeDirection') && (order as any).trade_direction === 'long' && (
              <span className="ml-1 text-[10px] font-bold px-1.5 py-0" style={{ borderRadius: '4px', color: '#fff', backgroundColor: '#DC2626', border: '1px solid #DC2626' }}>多</span>
            )}
            {order.asset_type === 'crypto' && show('showTradeDirection') && (order as any).trade_direction === 'short' && (
              <span className="ml-1 text-[10px] font-bold px-1.5 py-0" style={{ borderRadius: '4px', color: '#fff', backgroundColor: '#16A34A', border: '1px solid #16A34A' }}>空</span>
            )}
          </div>
          <div className="min-h-9 flex flex-col justify-center">
            <div className="flex items-baseline gap-1 flex-wrap">
              <span className="text-2xl font-bold tabular-nums leading-tight" style={{ color: '#1A2340' }}>
                {displayFinancingAsPrimary
                  ? formatFxEstimate(financingDisplayAmount, 'toLocaleString', undefined, { maximumFractionDigits: 2 })
                  : order.asset_type === 'stock'
                    ? (order.amount !== null && order.amount !== undefined && order.amount !== '' ? formatFxEstimate(storedAmount, 'toLocaleString', undefined, { maximumFractionDigits: 0 }) : '0')
                    : isOptionOrder
                      ? (optionInfo?.buyQty ? String(optionInfo.buyQty) : '---')
                      : (order.buy_quantity !== null && order.buy_quantity !== undefined && order.buy_quantity !== '' ? formatCoinQtyFunder(qty, order.coin) : '0')}
              </span>
              <span className="text-xs font-semibold" style={{ color: '#1A2340' }}>
                {displayFinancingAsPrimary ? financingDisplayUnit : isOptionOrder ? optionQtyUnit : (order.coin === 'CNY' ? '元' : order.coin)}
              </span>
{(() => {
                const approxHolding = dc?.approxHolding ?? 'U';
                if (approxHolding === 'hidden') return null;
                if (displayFinancingAsPrimary) {
                  if (!(financingAmountUsdt > 0)) return null;
                  if (amountCurrency === 'CNY') return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate(financingAmountUsdt, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u</span>;
                  if (amountCurrency === 'USDT') return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate((financingAmountUsdt * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</span>;
                  if (approxHolding === 'U') return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate(financingAmountUsdt, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u</span>;
                  return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate((financingAmountUsdt * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</span>;
                }
                if (order.asset_type === 'stock') {
                  if (!(totalU > 0 && order.coin === 'CNY')) return null;
                  if (approxHolding === 'U') return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate((totalU / cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} u</span>;
                  return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate(totalU, 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</span>;
                }
                // 期权持仓的近似价值只能使用实时合约标记价 × 张数，不能使用标的现货价或行权价。
                if (isOptionOrder) {
                  if (optionCurrentValue === null) return null;
                  if (approxHolding === 'U') return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate(optionCurrentValue, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u</span>;
                  return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFxEstimate((optionCurrentValue * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</span>;
                }
                if (!liveP || !(qty > 0)) return null;
                const valU = qty * liveP;
                // 持有资产“约等于”由管理员单选控制：选 U 或元时只显示对应一项。
                const holdingApproximation = approxHolding === 'U'
                  ? `≈${formatFxEstimate(valU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u`
                  : `≈${formatFxEstimate((valU * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`;
                return <span className="text-xs font-medium leading-tight" style={{ color: '#3B82F6' }}>{holdingApproximation}</span>;
              })()}
            </div>
          </div>

          <div ref={setLayoutLeftEl} className="flex flex-col gap-0.5 text-xs">
            {/* 期权专属：方向/到期/行权价/权利金；标的以数量单位（ETH/BTC）体现 */}
            {isOptionOrder && optionInfo && (
              <>
                <FunderFieldSlot fieldKey="optDirection" from="left">{show('optDirection') && optionInfo.direction && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 shrink-0">方向</span>
                    <span className="font-medium" style={{ color: '#1A2340' }}>{
                      optionInfo.direction === 'long_call' ? '买入看涨' :
                      optionInfo.direction === 'long_put' ? '买入看跌' :
                      optionInfo.direction === 'short_call' ? '卖出看涨' :
                      optionInfo.direction === 'short_put' ? '卖出看跌' : optionInfo.direction
                    }</span>
                  </div>
                )}</FunderFieldSlot>
                <FunderFieldSlot fieldKey="optExpiry" from="left">{show('optExpiry') && optionInfo.exerciseDate && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 shrink-0">到期日</span>
                    <span className="font-medium" style={{ color: '#1A2340' }}>{optionInfo.exerciseDate}</span>
                  </div>
                )}</FunderFieldSlot>
                <FunderFieldSlot fieldKey="optRemaining" from="left">{show('optRemaining') && formatOptionRemaining(optionInfo.exerciseDate) && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 shrink-0">剩余时间</span>
                    <span className="font-medium" style={{ color: formatOptionRemaining(optionInfo.exerciseDate)!.expired ? '#DC2626' : '#1A2340' }}>{formatOptionRemaining(optionInfo.exerciseDate)!.text}</span>
                  </div>
                )}</FunderFieldSlot>
                <FunderFieldSlot fieldKey="optStrike" from="left">{show('optStrike') && optionInfo.strikePrice && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 shrink-0">行权价</span>
                    <span className="font-medium" style={{ color: '#1A2340' }}>{formatFxEstimate(Number(optionInfo.strikePrice), 'toLocaleString')} u</span>
                  </div>
                )}</FunderFieldSlot>
                <FunderFieldSlot fieldKey="buyPrice" from="left">{show('buyPrice') && optionInfo.premium && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 shrink-0">权利金</span>
                    <span className="font-medium" style={{ color: '#1A2340' }}>{formatOptionPremium(optionInfo.premium, optionPremiumUnit)} {optionPremiumDisplayUnit}</span>
                  </div>
                )}</FunderFieldSlot>
                <FunderFieldSlot fieldKey="buyValue" from="left">{show('buyValue') && optionBuyValue !== null && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400 shrink-0">买入价值</span>
                    <span className="font-medium" style={{ color: '#1A2340' }}>{formatOptionPremium(optionBuyValue, optionPremiumUnit)} {optionPremiumDisplayUnit}</span>
                  </div>
                )}</FunderFieldSlot>
                <FunderFieldSlot fieldKey="todayPrice" from="left">{show('todayPrice') && <div className="flex items-center justify-between">
                  <span className="text-gray-400 shrink-0">{isSettlementFinal ? '结算期权价' : '期权价格'}</span>
                  <span className="font-medium flex items-center gap-0.5" style={{ color: optionMarkPriceTone }}>
                    {optionMarkPriceDirection === 'up' && <span className="text-[10px] inline-flex items-center self-center" style={{ color: '#DC2626', animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▲</span>}
                    {optionMarkPriceDirection === 'down' && <span className="text-[10px] inline-flex items-center self-center" style={{ color: '#16A34A', animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▼</span>}
                    {greeksResult.loading && optionMarkPrice === null ? '加载中...' : optionMarkPrice !== null ? `${formatFxEstimate(optionMarkPrice, 'toFixed', 2)} u` : (isOptionSettlementQuoteMissing ? '未保存结算合约价' : '--')}
                  </span>
                </div>}</FunderFieldSlot>
              </>
            )}
            <FunderFieldSlot fieldKey="buyPrice" from="left">{show('buyPrice') && price > 0 && !isStockOrder && !isOptionOrder && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">买入币价</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{formatFxEstimate(price, 'toLocaleString')} {buyQuoteUnit}</span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="buyValue" from="left">{show('buyValue') && quotedBuyValue > 0 && !isStockOrder && !isOptionOrder && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">买入价值</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{formatFxEstimate(quotedBuyValue, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} {buyQuoteUnit}</span>
              </div>
            )}</FunderFieldSlot>
            {/* 计息基数已移至右侧（已结利息与计息日期之间） */}
            <FunderFieldSlot fieldKey="openPrice" from="left">{show('openPrice') && order.buy_price && parseFloat(order.buy_price) > 0 && order.coin !== 'CNY' && order.coin !== 'USDT' && !isStockOrder && !isOptionOrder && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">开仓币价</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{parseFloat(order.buy_price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {buyQuoteUnit}</span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="todayPrice" from="left">{show('todayPrice') && order.coin !== 'CNY' && order.coin !== 'USDT' && !isOptionOrder && liveP != null && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">{isPricingFrozen ? '结算币价' : '当前币价'}</span>
                {(() => {
                  const buyPrice = order.buy_price ? quotedPriceUsdt : null;
                  let priceColor = '#4B5563';
                  if (liveP != null && buyPrice != null) {
                    if (liveP > buyPrice) priceColor = '#DC2626';
                    else if (liveP < buyPrice) priceColor = '#16A34A';
                  }
                  const dir = isPricingFrozen ? 'same' : (priceDirection?.[order.coin] ?? 'same');
                  return (
                    <span className="font-medium flex items-center gap-0.5" style={{ color: priceColor }}>
                      {dir === 'up' && <span className="text-[10px] inline-flex items-center self-center" style={{ color: '#DC2626', animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▲</span>}
                      {dir === 'down' && <span className="text-[10px] inline-flex items-center self-center" style={{ color: '#16A34A', animation: 'price-blink 1.5s ease-in-out infinite', lineHeight: 1 }}>▼</span>}
                      {liveP != null ? formatFxEstimate(liveP, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' u' : '---'}
                    </span>
                  );
                })()}
              </div>
            )}</FunderFieldSlot>
            {!isPricingFrozen && show('todayPrice') && order.coin !== 'CNY' && order.coin !== 'USDT' && !isOptionOrder && ((order as any).currentPriceUpdatedAt || (order as any).currentPriceStale) && (
              <div className="flex items-center justify-between text-[10px] -mt-1">
                <span className="text-gray-400 shrink-0">行情状态</span>
                <span style={{ color: (order as any).currentPriceStale ? '#D97706' : '#9CA3AF' }}>
                  {(order as any).currentPriceStale
                    ? '更新延迟，请以行情源为准'
                    : `${(order as any).currentPriceSource || '行情源'} · ${new Date((order as any).currentPriceUpdatedAt).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`}
                </span>
              </div>
            )}
            <FunderFieldSlot fieldKey="floatPnl" from="left">{show('floatPnl') && (usesCoinNativeCollateralFormula || isOptionOrder || isConfiguredStockPnlSource || floatPnl !== null) && (order as any).order_fill_status !== 'pending' && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0 inline-flex items-center gap-1">浮动盈亏
                  {isManualStockPnlSource && <button type="button" onClick={() => setShowManualStockPnlDetail(true)} className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center flex-shrink-0 font-bold leading-none" style={SOFT_BLUE_INDICATOR_STYLE} title="查看股票组合盘中参考价、盘尾价与浮动盈亏"><HelpMarkerText symbol="!" /></button>}
                </span>
                {usesCoinNativeCollateralFormula ? (
                  <span className="font-medium tabular-nums whitespace-nowrap" style={{ color: '#6B7280' }}>0.00 u</span>
                ) : isConfiguredStockPnlSource ? (
                  externalPnlReadError ? <span className="text-xs text-red-600">37号数据读取失败</span> : configuredStockFloatPnlCny !== null ? (
                    <span className="font-medium tabular-nums whitespace-nowrap" style={{ color: configuredStockFloatPnlCny >= 0 ? '#DC2626' : '#16A34A' }}>
                      {configuredStockFloatPnlCny >= 0 ? '+' : ''}{formatFunderFloatingPnlForDisplay(configuredStockFloatPnlCny, true)} 元
                    </span>
                  ) : (
                    <span className="font-medium text-gray-400">{isManualStockPnlSource ? (manualStockCloseQuery.isLoading ? '读取股票报价...' : '等待股票报价') : (effectivePnlTagSummary ? '暂无37号数据' : (isSettlementFinal ? '结算快照未保留37号数据' : '加载37号数据...'))}</span>
                  )
                ) : floatPnl !== null ? (
                  isOptionOrder && optionCurrentValue !== null && optionPremiumTotal !== null && optionFloatPnl !== null ? (
                    <FinancedOptionPnlDisclosure
                      optionMarkPrice={optionMarkPrice}
                      quantity={optionContractQty}
                      currentValue={optionCurrentValue}
                      premiumTotal={optionPremiumTotal}
                      floatPnl={optionFloatPnl}
                      isShort={isShortOption}
                      collateralValue={collateralValueKnown ? collateralValue : null}
                      accruedInterest={accruedForRisk}
                      settledInterest={paidInterestForRisk}
                      color={floatPnl >= 0 ? "#DC2626" : "#16A34A"}
                    />
                  ) : (
                  <span className="font-medium tabular-nums whitespace-nowrap" style={{ color: floatPnl >= 0 ? '#DC2626' : '#16A34A' }}>
                    {floatPnl >= 0 ? '+' : ''}{formatFunderFloatingPnlForDisplay(riskValueInOrderCurrency(floatPnl))} {riskDisplayUnit}
                  </span>
                  )
                ) : (
                  <span className="font-medium text-gray-400">{greeksResult.loading ? '加载中...' : (isOptionSettlementQuoteMissing ? '未保存结算合约价' : '暂无合约报价')}</span>
                )}
              </div>
            )}</FunderFieldSlot>
            {showManualStockPnlDetail && isManualStockPnlSource && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowManualStockPnlDetail(false)}>
                <div ref={manualStockPnlDetailExportRef} className="mx-3 w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white" style={{ boxShadow: '0 16px 42px rgba(15,23,42,0.24)', maxHeight: '85vh' }} onClick={event => event.stopPropagation()}>
	                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
	                    <div className="text-sm font-bold" style={{ color: '#1A2340' }}>股票浮动盈亏明细</div>
	                    <div className="flex items-center gap-1">
	                      <React.Suspense fallback={null}>
	                        <OrderCardImageDownload
	                          targetRef={manualStockPnlDetailExportRef}
	                          currentUser={currentUser}
	                          orderNo={order.order_no || order.id}
	                          color="#64748B"
	                          outerPadding={12}
	                          captureFullContent
	                          exportBackground="#FFFFFF"
	                          filenamePrefix="股票浮盈明细"
	                          previewTitle="股票浮盈明细图片预览"
	                          previewHint="预览与当前股票浮盈明细使用同一张图片"
	                        />
	                      </React.Suspense>
                      <button type="button" onClick={() => setShowManualStockPnlDetail(false)} aria-label="关闭股票浮动盈亏明细" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"><X size={18} strokeWidth={2.25} /></button>
                    </div>
                  </div>
                  <div className="px-3.5 pb-3">
                    {manualStockPnlCalculationMode === 'total_capital' && (
                      <div className="mt-2 flex items-baseline justify-between gap-3 border-b border-slate-200 pb-2">
                        <span className="text-xs font-medium text-slate-600">账户初始本金</span>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                          {manualStockCapitalCurrency === 'CNY' ? `¥ ${formatFxEstimate(manualStockTotalCapital, 'toLocaleString', undefined, { maximumFractionDigits: 2 })}` : `${formatFxEstimate(manualStockTotalCapital, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} USD`}
                          {manualStockCapitalCurrency === 'USD' && manualStockTotalCapitalCny !== null ? <span className="ml-1 text-[10px] font-normal text-slate-400">（¥ {formatFxEstimate(manualStockTotalCapitalCny, 'toLocaleString', undefined, { maximumFractionDigits: 2 })}）</span> : null}
                        </span>
                      </div>
                    )}
                    {manualStockPnlCalculationMode === 'total_capital' && (
                      <>
                        <div className="mt-2 grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1fr)] items-end gap-0 text-[10px] text-slate-400">
                          <span className="pr-2 font-semibold text-slate-600">当前持仓 · {manualStockPnlDetail.length} 只</span>
                          <span className="border-l border-slate-200 px-2 text-center">参考价 / 股数</span>
                          <span className="border-l border-slate-200 pl-2 text-right">最新市值</span>
                        </div>
                        <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1fr)] gap-0 text-[9px] leading-4 text-slate-400">
                          <span />
                          <span className="border-l border-slate-100 px-2 text-center whitespace-nowrap">参考价更新 {manualStockLastUpdatedAt ? formatChineseStockQuoteTimestamp(manualStockLastUpdatedAt).replace(/^\d+月\d+日\s*/, '') : '待报价'}</span>
                          <span className="border-l border-slate-100" />
                        </div>
                      </>
                    )}
                    {manualStockPnlDetail.map((position) => (
                      <div key={position.symbol} className={manualStockPnlCalculationMode === 'total_capital' ? 'border-b border-slate-100 py-1.5 last:border-0' : 'border-b border-gray-100 py-3 last:border-0'}>
                        {manualStockPnlCalculationMode === 'total_capital' ? (
                          <div className="grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1fr)] items-center gap-0">
                            <div className="min-w-0 pr-2 leading-tight">
                              <div className="truncate text-xs font-semibold" style={{ color: '#1A2340' }}>{position.name || '未命名股票'}</div>
                              <div className="mt-0.5 text-[9px] font-medium tracking-wide text-slate-400">{position.symbol}</div>
                            </div>
                            <div className="border-l border-slate-100 px-2 text-center leading-tight">
                              <div className="text-xs font-semibold tabular-nums text-slate-700">{position.currentPrice === null ? '--' : `¥ ${formatFxEstimate(position.currentPrice, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</div>
                              <div className="mt-0.5 text-[10px] tabular-nums text-slate-400">{formatFxEstimate(position.quantity, 'toLocaleString')} 股</div>
                            </div>
                            <div className="border-l border-slate-100 pl-2 text-right leading-tight">
                              <div className="text-xs font-bold tabular-nums" style={{ color: '#1A2340' }}>{position.marketValueCny === null ? '--' : `¥ ${formatFxEstimate(position.marketValueCny, 'toLocaleString', undefined, { maximumFractionDigits: 0 })}`}</div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold" style={{ color: '#1A2340' }}>
                              <span>{position.name || '未命名股票'}</span>
                              <span>{position.symbol}</span>
                              <span>股数 <span className="tabular-nums" style={{ color: '#2563EB' }}>{formatFxEstimate(position.quantity, 'toLocaleString')}</span> 股</span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                              <span>买入价：{formatFxEstimate(position.buyPrice, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {position.currency === 'CNY' ? '元' : 'USD'}</span>
                              <span>最新价：{position.currentPrice === null ? '暂未取得' : `${formatFxEstimate(position.currentPrice, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${position.currency === 'CNY' ? '元' : 'USD'}`}{`（${position.updatedAt ? new Date(position.updatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '待首次盘尾更新'} · ${manualStockMarketStatus}）`}</span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1 rounded-md bg-gray-50 px-2.5 py-1.5 text-[11px] text-gray-500">
                              <span>（{formatFxEstimate((position.valuationPrice ?? position.currentPrice ?? 0), 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} − {formatFxEstimate(position.buyPrice, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}）× {formatFxEstimate(position.quantity, 'toLocaleString')} 股 =</span>
                              <span className="font-bold tabular-nums" style={{ color: position.pnlCny === null || position.pnlCny === 0 ? '#374151' : position.pnlCny > 0 ? '#DC2626' : '#16A34A' }}>{position.pnlCny === null ? '等待股票报价' : `${position.pnlCny >= 0 ? '+' : ''}${formatFxEstimate(position.pnlCny, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`}</span>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                    {manualStockPnlCalculationMode === 'total_capital' ? (
                      <div className="mt-2 border-t border-slate-200 pt-2 text-xs">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="font-semibold text-slate-700">计算口径 <span className="font-medium text-indigo-600">（系数 × {manualStockPnlCoefficient}）</span></span>
                          <span className="text-[9px] text-slate-400">人民币</span>
                        </div>
                        <div className="flex items-center justify-between py-1">
                          <span className="text-slate-500">当前持仓价值</span>
                          <span className="font-semibold tabular-nums text-slate-800">{manualStockMarketValueCny === null ? '暂未取得最新价' : `¥ ${formatFxEstimate(manualStockMarketValueCny, 'toLocaleString', undefined, { maximumFractionDigits: 2 })}`}</span>
                        </div>
                        <div className="flex items-center justify-between py-1">
                          <span className="shrink-0 text-slate-500">差额 <span className="text-[9px] text-slate-400">（市值 − 本金）</span></span>
                          <span className="ml-2 whitespace-nowrap text-[10px] font-semibold tabular-nums">
                            {manualStockRawFloatPnlCny === null || manualStockMarketValueCny === null || manualStockTotalCapitalCny === null
                              ? '暂未取得'
                              : <>
                                  <span className="text-slate-800">¥ {formatFxEstimate(manualStockMarketValueCny, 'toLocaleString', undefined, { maximumFractionDigits: 2 })}</span>
                                  <span className="px-1 text-slate-400">−</span>
                                  <span className="text-slate-800">¥ {formatFxEstimate(manualStockTotalCapitalCny, 'toLocaleString', undefined, { maximumFractionDigits: 2 })}</span>
                                  <span className="px-1 text-slate-400">=</span>
                                  <span style={{ color: manualStockDifferenceColor }}>{manualStockRawFloatPnlCny >= 0 ? '+' : '−'}¥ {formatFxEstimate(Math.abs(manualStockRawFloatPnlCny), 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                </>}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between border-t border-slate-200 pt-2">
                          <span className="font-bold text-slate-800">账户浮动盈亏</span>
                          <span className="text-base font-bold tabular-nums" style={{ color: manualStockAccountPnlColor }}>
                            {manualStockFloatPnlCny === null ? '暂未取得' : `${manualStockFloatPnlCny >= 0 ? '+' : '−'}¥ ${formatFxEstimate(Math.abs(manualStockFloatPnlCny), 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 space-y-2 border-t border-gray-100 pt-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-gray-400">原始盈亏合计</span>
                          <span className="font-semibold tabular-nums" style={{ color: (manualStockRawFloatPnlCny ?? 0) >= 0 ? '#DC2626' : '#16A34A' }}>
                            {manualStockRawFloatPnlCny === null ? '等待股票报价' : `${manualStockRawFloatPnlCny >= 0 ? '+' : ''}${formatFxEstimate(manualStockRawFloatPnlCny, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-violet-600">
                          <span>计算系数</span>
                          <span className="font-semibold tabular-nums">× {manualStockPnlCoefficient}</span>
                        </div>
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="font-semibold text-gray-600">股票组合浮动盈亏</span>
                          <span className="font-bold tabular-nums" style={{ color: (manualStockFloatPnlCny ?? 0) >= 0 ? '#DC2626' : '#16A34A' }}>
                            {manualStockFloatPnlCny === null ? '等待股票报价' : `${manualStockFloatPnlCny >= 0 ? '+' : ''}${formatFxEstimate(manualStockFloatPnlCny, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mx-3.5 mb-3 border-t border-slate-100 pt-1.5 text-[9px] leading-3.5 text-slate-400">
                    {manualStockPnlCalculationMode === 'total_capital'
                      ? `参考价最近更新 ${formatChineseStockQuoteTimestamp(manualStockLastUpdatedAt)} · 交易时段每 5 分钟更新，15:05 固化盘尾价。`
                      : `${manualStockMarketStatus}；开盘交易时段（09:30–11:30、13:00–15:00）每 5 分钟更新；每日 15:05 固化盘尾价。上次更新：${manualStockLastUpdatedAt ? new Date(manualStockLastUpdatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '待获取'}。未填卖出价：原始盈亏 =（盘中参考价／盘尾价 − 买入价）× 股数；填写卖出价后按卖出价锁定计算。所有股票原始盈亏先合计，再乘计算系数 ${manualStockPnlCoefficient}。美元股票按当日系统汇率折算为人民币。`}
                  </div>
                </div>
              </div>
            )}
            <FunderFieldSlot fieldKey="buyDate" from="left">{show('buyDate') && order.buy_date && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">开仓时间</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{fmtDate(order.buy_date)}</span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="holdDuration" from="left">{show('holdDuration') && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">持有时长</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{holdDurationLabel}</span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="orderNo" from="left">{show('orderNo') && order.order_no && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">订单编号</span>
                <span className="font-mono" style={{ color: '#9CA3AF', letterSpacing: '0.05em' }}>{order.order_no}</span>
              </div>
            )}</FunderFieldSlot>
            {/* 付息方式已移至右侧（计息时长下面） */}
            <FunderFieldSlot fieldKey="tradingAccount" from="left">{show('tradingAccount') && order.storage_account && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">交易账户</span>
                <span className="font-medium truncate ml-2" style={{ color: '#4B5563' }}>{order.storage_account}</span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="brokerName" from="left">{order.asset_type === 'stock' && show('brokerName') && order.broker_name && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">证券公司</span>
                <span className="font-medium truncate ml-2" style={{ color: '#4B5563' }}>{order.broker_name}</span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="brokerAccount" from="left">{order.asset_type === 'stock' && show('brokerAccount') && order.broker_account && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 shrink-0">证券账号</span>
                <span className="font-mono truncate ml-2" style={{ color: '#4B5563' }}>{order.broker_account}</span>
              </div>
            )}</FunderFieldSlot>
          </div>
        </div>

        {/* 中间分隔线：右栏分配了任何字段时才显示（含管理员从右栏移走的字段） */}
        {(fieldLayout.right.length > 0 || fieldLayout.lower.length > 0) && (
          <div className="w-px my-3" style={{ backgroundColor: '#E8EFFF' }} />
        )}

        {/* 右栏：待结利息 */}
        <div className="w-1/2 p-4 pl-3 flex flex-col">
          <FunderFieldSlot fieldKey="accruedInterest" from="right">{show('accruedInterest') && <div className="flex items-center gap-1 mb-0.5 relative" style={{ height: '16px' }}>
            <span className="text-[10px]" style={{ color: '#3B82F6' }}>待结利息</span>
            {rateAbs && <span className="text-[10px] text-gray-400">(年化 {rateAbs}%)</span>}
            <button
              ref={tipBtnRef}
              type="button"
              onClick={() => {
                if (hasExternalPendingInterest) {
                  setLinkedInterestDetailKind('pending');
                  return;
                }
                if (!showInterestTip && tipBtnRef.current) {
                  const rect = tipBtnRef.current.getBoundingClientRect();
                  setTipPos({ bottom: window.innerHeight - rect.top + 6, right: window.innerWidth - rect.right });
                }
                setShowInterestTip(v => !v);
              }}
              className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center font-bold leading-none flex-shrink-0"
              style={SOFT_BLUE_INDICATOR_STYLE}
              title={hasExternalPendingInterest ? '查看37号账本待结利息明细' : '查看52号账本待结利息计算说明'}
            >{hasExternalPendingInterest ? <Linked37BadgeText /> : <HelpMarkerText symbol="?" />}</button>
            {/* 已结利息历史浮层 */}
            {showInterestHistory && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowInterestHistory(false)}>
                <div className="rounded-2xl p-5 mx-4 w-full max-w-xs" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold" style={{ color: '#1A2340' }}>已结利息记录</span>
                    <button onClick={() => setShowInterestHistory(false)} className="text-gray-400 text-lg leading-none">×</button>
                  </div>
                  {interestHistoryQuery.isLoading && <div className="text-xs text-gray-400 text-center py-4">加载中…</div>}
                  {interestHistoryQuery.data && (interestHistoryQuery.data as any[]).length === 0 && (
                    <div className="text-xs text-gray-400 text-center py-4">暂无结息记录</div>
                  )}
                  {interestHistoryQuery.data && (interestHistoryQuery.data as any[]).length > 0 && (
                    <div>
                      {(interestHistoryQuery.data as any[]).map((p: any, i: number) => {
                        const cur = (p.currency || 'U') === 'CNY' ? '元' : 'u';
                        const fmtD = (s: string) => { const d = s ? String(s).slice(0, 10) : ''; return d ? `${d.slice(2,4)}.${d.slice(5,7)}.${d.slice(8,10)}` : ''; };
                        const payDateFmt = fmtD(p.pay_date);
                        const ps = p.period_start ? fmtD(p.period_start) : '';
                        const pe = p.period_end ? fmtD(p.period_end) : '';
                        const periodLabel = ps && pe ? `${ps} → ${pe}` : ps ? `${ps} 起` : pe ? `至 ${pe}` : '';
                        const amtStr = `${formatFxEstimate(parseFloat(p.amount || '0'), 'toLocaleString', undefined, { maximumFractionDigits: 4 })} ${cur}`;
                        // 尝试一行：结算周期 + 金额；若无周期则结息日期 + 金额
                        const mainLeft = periodLabel ? `结算周期 ${periodLabel}` : `${payDateFmt} 结息`;
                        // 是否需要第二行（有周期时还需显示结息日期，或有备注）
                        const needSecondLine = !!(periodLabel && payDateFmt) || !!p.note;
                        return (
                          <div key={p.id || i} className="py-2.5" style={{ borderBottom: '1px solid #F0F0F5' }}>
                            {/* 第一行：左侧主信息 + 右侧金额 */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs" style={{ color: '#4B5563' }}>{mainLeft}</span>
                              <span className="text-xs font-semibold shrink-0" style={{ color: '#1A2340' }}>{amtStr}</span>
                            </div>
                            {/* 第二行（如有）：结息日期 + 备注 */}
                            {needSecondLine && (
                              <div className="flex items-center gap-2 mt-0.5">
                                {periodLabel && payDateFmt && <span className="text-[11px]" style={{ color: '#9CA3AF' }}>{payDateFmt} 结息</span>}
                                {p.note && <span className="text-[11px] text-gray-400 truncate">{p.note}</span>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <div className="pt-2 flex items-center justify-between">
                        <span className="text-xs text-gray-400">共结息 {(interestHistoryQuery.data as any[]).length} 笔</span>
                        <span className="text-xs font-bold" style={{ color: '#3B82F6' }}>
                          {(() => {
                            const rows = interestHistoryQuery.data as any[];
                            const uTotal = rows.filter(r => (r.currency || 'U') !== 'CNY').reduce((s, r) => s + parseFloat(r.amount || '0'), 0);
                            const cnyTotal = rows.filter(r => (r.currency || 'U') === 'CNY').reduce((s, r) => s + parseFloat(r.amount || '0'), 0);
                            const parts = [];
                            if (uTotal > 0) parts.push(`${formatFxEstimate(uTotal, 'toLocaleString', undefined, { maximumFractionDigits: 4 })} u`);
                            if (cnyTotal > 0) parts.push(`${formatFxEstimate(cnyTotal, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} 元`);
                            return parts.join(' + ') || '0 u';
                          })()}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
            {linkedInterestDetailKind && _parsedCollateralSource && (
              <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setLinkedInterestDetailKind(null)}>
                <div className="rounded-2xl mx-4 w-full max-w-sm overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '85vh' }} onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between px-5 pt-4 pb-2">
                    <span className="text-sm font-bold" style={{ color: '#1A2340' }}>37号账本{linkedInterestDetailKind === 'pending' ? '待结' : '已结'}利息明细</span>
                    <button onClick={() => setLinkedInterestDetailKind(null)} className="text-gray-400 text-lg leading-none">×</button>
                  </div>
                  <div className="mx-4 mb-2 rounded-lg bg-blue-50 px-3 py-2 text-[11px] leading-4 text-blue-700">
                    {linkedInterestDetailKind === 'pending'
                      ? '本订单只引用自动计息与手工加息；“计入已付”的手工减息不从待结中扣除。'
                      : '本订单只引用“计入已付”的手工减息绝对值；自动计息、手工加息与欠息/上欠均不计入已结。'}
                  </div>
                  <div className="px-2 pb-4">
                    {isSettlementFinal ? (
                      <div className="mx-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-4 text-center text-xs leading-5 text-amber-800">订单已结清，37号标签利息不再按今天重新计算；历史订单未保存逐期明细。</div>
                    ) : (
                      <React.Suspense fallback={<div className="py-6 text-center text-sm text-gray-400">加载利息明细...</div>}>
                        <RightInterestDetail
                          ledgerId={_parsedCollateralSource.ledgerId}
                          tagName={linkedInterestDetailKind === 'pending' ? linkedPendingInterestTagName : linkedPaidInterestTagName}
                          reference52={reference52}
                        />
                      </React.Suspense>
                    )}
                  </div>
                </div>
              </div>
            )}
            {showInterestTip && (() => {
              const startDate = (isInvited ? order.participantInfo?.commissionStartDate : order.interest_start_date) ? String(isInvited ? order.participantInfo.commissionStartDate : order.interest_start_date).slice(0, 10) : null;
              // 已结订单显示冻结的结息日期；普通进行中订单填写合同期后按完整期间预收。
              const todayStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
              const interestEndDate = resolveFunderInterestEndDate(order, settlementSnapshot?.interestEndDate || settlementState?.interest_end_date);
              const usesContractInterestPrepayment = !isInvited
                && order.status === 'active'
                && Boolean((order as any).contract_interest_end_date)
                && Boolean(interestEndDate);
              const _tipEndTs = interestEndDate ? new Date(interestEndDate).getTime() : Date.now();
              // 按北京时间自然日计算天数：开始日期当天算1天，每过零点+1天
              const _endDateStr = new Date(_tipEndTs + 8 * 3600 * 1000).toISOString().slice(0, 10);
              const _startD = startDate ? new Date(startDate + 'T00:00:00+08:00').getTime() : 0;
              const _endD = startDate ? new Date(_endDateStr + 'T00:00:00+08:00').getTime() : 0;
              const elapsedDays = startDate ? Math.floor((_endD - _startD) / (1000 * 60 * 60 * 24)) + 1 : 0;
              const elapsedSecs = Math.floor((_tipEndTs - (startDate ? new Date(startDate + 'T00:00:00').getTime() : _tipEndTs)) / 1000);
              const elapsedLabel = `${elapsedDays}天`;
              const base = order.interest_base ? parseFloat(order.interest_base) : 0;
              const rate = order.interest_rate_annual ? Math.abs(parseFloat(order.interest_rate_annual)) : 0;
              const altAccruedTip = convertAlt(displayAccrued);
              const baseCurLabel = baseCur === 'CNY' ? '元' : 'u';
              return (
                <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowInterestTip(false)}>
                  <div className="rounded-2xl p-5 mx-4 w-full max-w-xs" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-bold" style={{ color: '#1A2340' }}>计息说明</span>
                      <button onClick={() => setShowInterestTip(false)} className="text-gray-400 text-lg leading-none">×</button>
                    </div>
                    <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                      <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                        <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>① 计息时间</div>
                        <div className="space-y-1">
                          <div className="flex justify-between"><span>开始日期</span><span className="font-mono font-medium">{fmtDate(startDate)}</span></div>
                          <div className="flex justify-between"><span>{usesContractInterestPrepayment ? '约定结束日（约定不可提前结束）' : interestEndDate ? '结息截止日' : '当前日期'}</span><span className="font-mono font-medium">{fmtDate(interestEndDate ? String(interestEndDate).slice(0, 10) : todayStr)}</span></div>
                          <div className="flex justify-between"><span>{usesContractInterestPrepayment ? '合同整期天数' : '累计计息天数'}</span><span className="font-mono font-medium">{elapsedLabel}</span></div>
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                        <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 计算公式</div>
                        <div>计息基数 × 年化利率 ÷ 365天 × {usesContractInterestPrepayment ? '合同整期天数' : '累计至今日天数'}</div>
                        <div className="mt-1 font-mono">
                          <span style={{ color: '#3B82F6' }}>{base.toLocaleString()}{baseCurLabel} × {formatFunderAnnualRate(rate)}% ÷ 365天 × {elapsedDays}天</span>
                        </div>
                      </div>
                      {!usesContractInterestPrepayment && (
                        <div className="rounded-lg px-2.5 py-2 text-[11px] leading-4" style={{ background: '#F8FAFC', color: '#64748B' }}>
                          未设置约定结束日，待结利息按开始日至当前日期的自然日累计；担保缺口及担保公式同步采用当前累计金额。
                        </div>
                      )}
                      <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                        <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>③ 计息结果</div>
                        <div className="font-mono flex items-baseline gap-1">
                          <span style={{ color: '#DC2626', fontSize: '1.5em', fontWeight: 700 }}>= {formatFunderPendingInterest(displayAccrued, usesContractInterestPrepayment)} {interestUnit}</span>
                        </div>
                        <div className="mt-1 font-mono" style={{ color: '#DC2626', fontSize: '1.5em', fontWeight: 700 }}>≈ {formatFunderPendingInterest(altAccruedTip, usesContractInterestPrepayment)} {altUnit}</div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>}</FunderFieldSlot>
          <FunderFieldSlot fieldKey="accruedInterest" from="right">{show('accruedInterest') && (
              <div className="flex items-baseline gap-0.5 flex-wrap mb-1">
                <span className="text-2xl font-bold tabular-nums leading-tight" style={{ color: displayedAccruedValue === 0 ? '#1A2340' : (isNegRate ? '#059669' : '#DC2626'), fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                  {externalPendingInterestReadError ? <span className="text-xs text-red-600">37号利息数据读取失败</span> : displayedAccruedValue === null ? '加载中' : <>{displayedAccruedValue === 0 ? '' : (isNegRate ? '-' : '+')}{formatFunderPendingInterest(displayedAccruedValue, usesContractInterestPrepaymentForDisplay)}</>}
                </span>
                <span className="text-xs font-semibold" style={{ color: '#1A2340' }}>{displayedAccruedUnit}</span>
                {(() => {
                  const approxInterest = dc?.approxInterest ?? 'U';
                  if (approxInterest === 'hidden' || displayedAccruedValue === null) return null;
                  const showU = approxInterest === 'U';
                  const val = hasExternalPendingInterest
                    ? (showU ? displayedAccruedAltValue : displayedAccruedValue)
                    : (showU ? (rateCur === 'CNY' ? displayAccrued / cnyRate : displayAccrued) : (rateCur === 'CNY' ? displayAccrued : displayAccrued * cnyRate));
                  const unit = showU ? 'u' : '元';
                  return <span className="text-xs font-medium leading-tight" style={{ color: '#4B5563' }}>≈{formatFunderPendingInterest(val, usesContractInterestPrepaymentForDisplay)} {unit}</span>;
                })()}
          </div>
          )}</FunderFieldSlot>
          <div ref={setLayoutRightEl} className="flex flex-col gap-0.5 text-xs">
            <FunderFieldSlot fieldKey="paidInterest" from="right">{show('paidInterest') && (
            <>
            <div className="flex items-center justify-between">
              <span className="grid grid-cols-[3rem_0.875rem] items-center gap-1">
                <span className="whitespace-nowrap">已结利息</span>
                <button
                  type="button"
                  onClick={() => hasExternalPaidInterest ? setLinkedInterestDetailKind('paid') : setShowInterestHistory(v => !v)}
                  className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center font-bold leading-none flex-shrink-0"
                  style={SOFT_BLUE_INDICATOR_STYLE}
                  title={hasExternalPaidInterest ? '查看37号账本已结利息明细' : '已结利息记录'}
                >{hasExternalPaidInterest ? <Linked37BadgeText /> : <HelpMarkerText symbol="!" />}</button>
              </span>
              <span className="font-medium" style={{ color: '#4B5563' }}>
                {externalPaidInterestReadError ? <span className="text-xs text-red-600">37号利息数据读取失败</span> : paidRowValue === null
                  ? <span className="text-xs text-gray-400">{isSettlementFinal ? '未保存历史已付利息' : '加载37号利息...'}</span>
                  : <>{formatFxEstimate(paidRowValue, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {paidRowUnit}</>}
              </span>
            </div>
            {(() => {
              const approxPaid = (dc as any)?.approxPaid ?? 'U';
              if (approxPaid === 'hidden' || displayedPaidValue === null) return null;
              const showU = approxPaid === 'U';
              const approxPaidVal = hasExternalPaidInterest
                ? (showU ? displayedPaidAltValue : displayedPaidValue)
                : (showU
                  ? (interestUnit === 'u' ? displayPaid : (displayPaid / cnyRate))
                  : (interestUnit === 'u' ? (displayPaid * cnyRate) : displayPaid));
              const approxPaidUnit = showU ? 'u' : '元';
              return (
                <div className="flex justify-end">
                  <span className="text-gray-400">≈{formatFxEstimate(approxPaidVal, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {approxPaidUnit}</span>
                </div>
              );
            })()}
            </>
            )}</FunderFieldSlot>
            {registeredCommissionDisplay && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-400">已登记分成</span>
                <span className="font-medium tabular-nums" style={{ color: '#4B5563' }}>{formatFxEstimate(registeredCommissionDisplay.value, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} {getFunderRegisteredCurrencyUnit(registeredCommissionDisplay.currency)}</span>
              </div>
            )}
            {/* 收益分成使用与订单卡其余字段一致的扁平明细行。 */}
            {(() => {
              const cs = resolveFunderProfitShareCommissionShare(
                order.commission_share,
                order.show_profit_share,
                order.profit_share_type,
                order.profit_share_ratio,
              );
              if (!(show('profitShare') || Boolean(order.show_profit_share)) || !order.show_profit_share || !cs) return null;
              const isCoin = cs.includes('币种收益') || cs.includes('利润分成');
              const typeLabel = isCoin ? '利润分成' : '利息分成';
              const ratioMatch = cs.match(/(\d+(?:\.\d+)?)/);
              const ratioNum = ratioMatch ? parseFloat(ratioMatch[1]) : 0;
              const ratio = ratioNum / 100;
              let shareAmt: number | null = null;
              if (!isCoin) {
                if (interestBaseNum > 0 && ratio > 0) shareAmt = interestBaseNum * ratio;
              } else if (floatPnl !== null && ratio > 0) {
                // 利润分成只从正向浮盈中计提，亏损或持平时不产生待分金额。
                shareAmt = Math.max(0, floatPnl) * ratio;
              }
              const shareAmountLabel = isCoin ? '待分利润' : '待分金额';
              return (
                <div className="mt-0.5 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between gap-2"><span className="text-gray-400">收益分成</span><span className="font-medium" style={{ color: '#4B5563' }}>{typeLabel}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-gray-400">分成比例</span><span className="font-medium" style={{ color: '#4B5563' }}>{ratioNum > 0 ? `${ratioNum}%` : '---'}</span></div>
                  <div className="flex items-center justify-between gap-2"><span className="text-gray-400">{shareAmountLabel}</span><span className="font-medium tabular-nums" style={{ color: isCoin ? '#DC2626' : '#4B5563' }}>{shareAmt != null ? `≈ ${formatFxEstimate(shareAmt, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u` : (isCoin && isOptionSettlementQuoteMissing ? '未保存结算合约价' : '---')}</span></div>
                </div>
              );
            })()}
            {/* 周期总息是订单常态展示项：预览、进行中和已结清卡片均按同一配置显示。 */}
            {periodInterestTotal && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 whitespace-nowrap">{periodInterestTotal.label}</span>
                <span className="font-medium" style={{ color: '#3B82F6' }}>
                  {periodInterestTotal.value >= 0 ? '+' : ''}{formatFxEstimate(periodInterestTotal.value, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {interestUnit}
                </span>
              </div>
            )}
            {showTradingFee && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-gray-400 whitespace-nowrap">
                  <span>手续费</span>
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap" style={{
                    background: tradingFeeStatus === 'paid' ? '#DCFCE7' : tradingFeeStatus === 'half_paid' ? '#FEF3C7' : '#FEE2E2',
                    color: tradingFeeStatus === 'paid' ? '#15803D' : tradingFeeStatus === 'half_paid' ? '#B45309' : '#B91C1C',
                  }}>{tradingFeeStatusLabel}</span>
                </span>
                <span className="font-medium whitespace-nowrap text-right" style={{ color: '#4B5563' }}>
                  {formatFxEstimate(referenceTradingFee, 'toLocaleString', undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {interestUnit}
                </span>
              </div>
            )}
            <FunderFieldSlot fieldKey="interestBase" from="right">{show('interestBase') && order.interest_base && parseFloat(order.interest_base) > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 whitespace-nowrap">计息基数</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>
                  {parseFloat(order.interest_base).toLocaleString(undefined, { maximumFractionDigits: 2 })} {baseUnit}
                </span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="interestStartDate" from="right">{show('interestStartDate') && order.interest_start_date && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400">计息日期</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>
                  {fmtDate(String(order.interest_start_date))}
                </span>
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="interestDuration" from="right">{show('interestDuration') && (() => {
              if (!order.interest_start_date || (order.status !== 'active' && !interestEndAt)) {
                return (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">计息时长</span>
                    <span className="font-medium" style={{ color: '#4B5563' }}>0小时</span>
                  </div>
                );
              }
              const usesContractPrepaymentDuration = usesFunderContractInterestPrepayment(order) && Boolean(interestEndAt);
              const endTs = interestEndAt ? new Date(interestEndAt).getTime() : Date.now();
              const elapsed = endTs - new Date(String(order.interest_start_date).slice(0, 10) + 'T00:00:00+08:00').getTime();
              const label = usesContractPrepaymentDuration
                ? `${calculateFunderInterestDays(order.interest_start_date, interestEndAt)}天`
                : (elapsed <= 0 ? '0小时' : (() => {
                    const totalHours = Math.floor(elapsed / (1000 * 60 * 60));
                    const days = Math.floor(totalHours / 24);
                    const hours = totalHours % 24;
                    return days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
                  })());
              return (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">计息时长</span>
                  <span className="font-medium" style={{ color: '#4B5563' }}>{label}</span>
                </div>
              );
            })()}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="interestPaymentType" from="right">{order.interest_payment_type && show('interestPaymentType') && (
              <div className="flex items-center justify-between">
                <span className="text-gray-400 whitespace-nowrap">付息方式</span>
                <span className="font-medium" style={{ color: '#4B5563' }}>{$getPaymentLabel(order.interest_payment_type)}</span>
              </div>
            )}</FunderFieldSlot>
            {/* 担保货币（与 LedgerDetail 前端完全一致：受 display_config 开关控制） */}
            <FunderFieldSlot fieldKey="collateralCoin" from="right">{show('collateralCoin') && hasExternalCollateral && (
              <div className="flex items-start justify-between gap-1 text-xs mt-0.5">
                <span className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                  <span className="text-gray-400 whitespace-nowrap">{getTagMarginStockRecords(linkedCollateralMarginRecords).length > 0 ? '担保资产' : '担保货币'}</span>
                  <button
                    type="button"
                    className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center font-bold leading-none flex-shrink-0"
                    style={SOFT_BLUE_INDICATOR_STYLE}
                    onClick={e => { e.stopPropagation(); setShowCollateralInfo(true); }}
                  ><Linked37BadgeText /></button>
                </span>
                {externalCollateralReadError ? <span className="text-xs text-red-600">37号担保数据读取失败</span> : (externalCollateralDisplayMode === 'CRYPTO' || readConfirmedExposureGap(externalCollateralDisplayMode === 'U' ? externalOnlyCollateralValueU : extTagCollateralValueCny) !== null) ? (
                  <span className="min-w-0 max-w-[68%] font-medium tabular-nums text-right" style={{ color: '#1A2340' }}>
                    {externalCollateralDisplayMode === 'CRYPTO' ? (
                      externalCollateralDetailRows.length > 0 ? (
                        <span className="block break-words text-gray-500">
                          {externalCollateralDetailRows.map((row, index) => (
                            <span key={`${row}-${index}`} className="block whitespace-nowrap">{row}</span>
                          ))}
                        </span>
                      ) : <span className="block whitespace-nowrap text-gray-400">暂无担保明细</span>
                    ) : externalCollateralDisplayMode === 'U' ? (
                      <span className="block whitespace-nowrap text-gray-500">≈{formatFxEstimate(externalOnlyCollateralValueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u</span>
                    ) : (
                      <span className="block whitespace-nowrap text-gray-500">≈{formatFxEstimate((extTagCollateralValueCny ?? (externalOnlyCollateralValueU === null ? Number.NaN : externalOnlyCollateralValueU * cnyRate)), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</span>
                    )}
                  </span>
                ) : <span style={{ color: '#9CA3AF' }}>{isSharedMode ? '共享担保加载中...' : '加载中...'}</span>}
              </div>
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="collateralCoin" from="right">{show('collateralCoin') && hasExternalCollateral && collateralAssets.map((asset, index) => {
              const isWalletAsset = (asset as any).source === 'wallet' || String((asset as any).note || '').startsWith('钱包担保冻结');
              const itemValue = collateralItemValues[index];
              return (
                <div key={`local-collateral-${index}`} className="flex items-start justify-between gap-2 text-xs mt-0.5">
                  <span className="text-gray-400 shrink-0">{isSettlementFinal ? '原登记担保' : isWalletAsset ? '钱包冻结担保' : '手工担保'}</span>
                  <span className="min-w-0 text-right font-medium tabular-nums" style={{ color: '#4B5563' }}>
                    {formatWalletStyleAssetAmount(asset.coin, asset.qty)} {asset.coin === 'CNY' ? '元' : asset.coin}
                    {itemValue !== null && itemValue !== undefined && <span className="ml-1 text-gray-400">（≈{itemValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} u）</span>}
                  </span>
                </div>
              );
            })}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="collateralCoin" from="right">{show('collateralCoin') && !hasExternalCollateral && (
              (hasCrossOrderSharedSelection || showsJointInternalSharedCollateral)
                ? (
                  // 开启了共享担保：标题改为红色“共享担保”
                  collateralAssets.length === 0
                    ? (
                      <div className="flex items-center justify-between text-xs mt-0.5">
                        <span className="font-semibold" style={{ color: '#DC2626' }}>共享担保</span>
                        <span className="text-xs" style={{ color: '#DC2626' }}>共享担保物</span>
                      </div>
                    )
                    : collateralAssets.map((a, idx) => (
                      <div key={idx}>
                        <div className="flex items-center justify-between mt-0.5">
                          <span className="font-semibold" style={{ color: '#DC2626' }}>{isSettlementFinal ? '原登记共享担保' : collateralAssets.length > 1 ? `共享担保${idx + 1}` : '共享担保'}</span>
                          <span className="font-medium" style={{ color: '#4B5563' }}>{formatWalletStyleAssetAmount(a.coin, a.qty)} {a.coin === 'CNY' ? '元' : a.coin}</span>
                        </div>
                        {collateralItemValues[idx] !== null && collateralItemValues[idx] !== undefined && (() => {
                          // 支持对象格式（每条独立）和字符串格式（全局兼容）
                          const aciRaw = dc?.approxCollateralItem;
                          const approxCI = aciRaw && typeof aciRaw === 'object' && !Array.isArray(aciRaw)
                            ? ((aciRaw as Record<string,string>)[String(idx)] ?? 'U')
                            : (typeof aciRaw === 'string' ? aciRaw : 'U');
                          if (approxCI === 'hidden') return null;
                          const ciVal = collateralItemValues[idx] as number;
                          const ciDisplay = approxCI === 'U' ? `${ciVal.toLocaleString(undefined, { maximumFractionDigits: 2 })} u` : `${formatFxEstimate((ciVal * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`;
                          return <div className="flex items-center justify-between mt-0.5"><span></span><span className="font-medium" style={{ color: '#4B5563' }}>≈ {ciDisplay}</span></div>;
                        })()}
                      </div>
                    ))
                )
                : (
                  // 未开启共享：原有逻辑
                  collateralAssets.length === 0
                    ? (
                      <div className="flex items-center justify-between text-xs mt-0.5">
                        <span className="text-gray-400">{isSettlementFinal ? '原登记担保' : '担保货币'}</span>
                        <span className="font-medium" style={{ color: '#4B5563' }}>{Number(ledgerId) === 52 && walletCollateralDisplay.state !== 'loaded' && !isSettlementFinal ? '待确认' : '0'}</span>
                      </div>
                    )
                    : collateralAssets.map((a, idx) => (
                      <div key={idx}>
                        <div className="flex items-center justify-between mt-0.5">
                          <span className="flex items-center gap-1">
                            <span className="text-gray-400">{isSettlementFinal ? `原登记担保${collateralAssets.length > 1 ? idx + 1 : ''}` : collateralAssets.length > 1 ? `担保货币${idx + 1}` : '担保货币'}</span>
                            {hasExternalCollateral && idx === 0 && (
                              <button
                                type="button"
                                className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center font-bold leading-none flex-shrink-0"
                                style={SOFT_BLUE_INDICATOR_STYLE}
                                onClick={e => { e.stopPropagation(); setShowCollateralInfo(true); }}
                              ><HelpMarkerText symbol="!" /></button>
                            )}
                          </span>
                          <span className="font-medium" style={{ color: '#4B5563' }}>{formatWalletStyleAssetAmount(a.coin, a.qty)} {a.coin === 'CNY' ? '元' : a.coin}</span>
                        </div>
                        {collateralItemValues[idx] !== null && collateralItemValues[idx] !== undefined && (() => {
                          const aciRaw = dc?.approxCollateralItem;
                          const approxCI = aciRaw && typeof aciRaw === 'object' && !Array.isArray(aciRaw)
                            ? ((aciRaw as Record<string,string>)[String(idx)] ?? 'U')
                            : (typeof aciRaw === 'string' ? aciRaw : 'U');
                          if (approxCI === 'hidden') return null;
                          const ciVal = collateralItemValues[idx] as number;
                          const ciDisplay = approxCI === 'U' ? `${ciVal.toLocaleString(undefined, { maximumFractionDigits: 2 })} u` : `${formatFxEstimate((ciVal * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`;
                          return <div className="flex items-center justify-between mt-0.5"><span></span><span className="font-medium" style={{ color: '#4B5563' }}>≈ {ciDisplay}</span></div>;
                        })()}
                      </div>
                    ))
                )
            )}</FunderFieldSlot>
            <FunderFieldSlot fieldKey="collateralValue" from="right">{(hasExternalCollateral
              ? show('collateralValue')
              : (isSharedMode && !hasExternalCollateral
              // 共享池只影响担保缺口统算；本订单的担保价值始终展示本订单实际录入的担保物。
              // 即使本订单未录入担保物，也应明确显示 0，而不能把共享池合计代入此处。
              ? show('collateralValue')
              : (isStockOrder && !hasExternalCollateral
                ? (collateralAssets.length > 0 && show('collateralValue'))
                : (collateralAssets.length > 1 ? approxCollateralTotal !== 'hidden' : show('collateralValue'))))) && (() => {
              const approxCV = dc?.approxCollateralValue ?? 'U';
              const isManualSharedCollateral = isSharedMode && !hasExternalCollateral;
              const orderCollateralValueU = hasExternalCollateral ? combinedCollateralValueU : (collateralValueKnown ? collateralValue : null);
              const localValueDisplay = isStockOrder
                ? stockManualCollateralValueDisplay
                : (approxCollateralTotal === 'CNY' ? 'CNY' : 'U');
              const cvDisplay = hasExternalCollateral || isStockOrder || isManualSharedCollateral
                ? (orderCollateralValueU !== null && Number.isFinite(orderCollateralValueU)
                  ? (localValueDisplay === 'CNY'
                    ? `≈ ${formatFxEstimate((orderCollateralValueU * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`
                    : `≈ ${formatFxEstimate(orderCollateralValueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u`)
                  : '实时价加载中...')
                : collateralAssets.length > 1
                ? (collateralValueKnown
                  ? (approxCollateralTotal === 'CNY'
                    ? `≈ ${formatFxEstimate((collateralValue * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`
                    : `≈ ${collateralValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} u`)
                  : '实时价加载中...')
                : approxCV === 'hidden' ? null
                  : approxCV === 'U' ? `${collateralValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} u`
                  : `${formatFxEstimate((collateralValue * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`;
              return (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">{hasExternalCollateral ? '担保总值（合并）' : ((isStockOrder || isManualSharedCollateral) ? '担保价值' : (collateralAssets.length > 1 ? '担保总值' : '担保价值'))}</span>
                  <span className="font-medium" style={{ color: '#4B5563' }}>{externalCollateralReadError ? '37号担保数据读取失败' : cvDisplay ?? '---'}</span>
                </div>
              );
            })()}</FunderFieldSlot>
            {/* 外部37号数据只影响缺口数值来源，不能绕过“担保缺口”字段展示开关。 */}
            <FunderFieldSlot fieldKey="collateral" from="right">{show('collateral') && (
              <>
              {(showCollateralInfo || showCollateralGapFormulaInfo) && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={closeCollateralInfoDialog}>
                  <div className="rounded-2xl mx-4 w-full max-w-sm overflow-y-auto" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)', maxHeight: '85vh' }} onClick={e => e.stopPropagation()}>
                    {jointInternalSelectedMemberIds.length > 0 && !jointSegmentMode ? (
                      <div className="p-5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-bold" style={{ color: '#312E81' }}>联合内部共享担保</div>
                            <div className="mt-0.5 text-[11px]" style={{ color: '#6366F1' }}>每段独立选择参加；持仓全额段保留参加状态，但不进入担保物合并池</div>
                          </div>
                          <button onClick={closeCollateralInfoDialog} className="text-gray-400 text-lg leading-none">×</button>
                        </div>
                        <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2.5 text-xs">
                          {jointInternalSharedMemberIds.length > 0 ? <>
                            <div className="flex justify-between gap-3"><span className="text-indigo-600">共享池担保总额</span><strong className="tabular-nums text-indigo-900">{jointInternalPoolCollateralValueU === null ? '计算中…' : `${formatFxEstimate(jointInternalPoolCollateralValueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U`}</strong></div>
                            <div className="mt-1 flex justify-between gap-3"><span className="text-indigo-600">合并担保余量</span><strong className="tabular-nums" style={{ color: jointInternalPoolRemainingU === null ? '#6B7280' : jointInternalPoolRemainingU >= 0 ? '#15803D' : '#DC2626' }}>{jointInternalPoolRemainingU === null ? '计算中…' : `${jointInternalPoolRemainingU >= 0 ? '+' : ''}${formatFxEstimate(jointInternalPoolRemainingU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U`}</strong></div>
                          </> : <div className="leading-5 text-indigo-700">已选择参加的段均为“持仓全额”，各段按自身市值和利息独立计算，不建立合并担保池。</div>}
                        </div>
                        <div className="mt-3 space-y-2.5">
                          {[
                            ...(primaryJointInternalShareSelected
                              ? [{ id: '__primary__', label: `第${(jointSegmentDisplayEntries.find((entry) => entry.isPrimary)?.displayIndex ?? 0) + 1}段（订单主体）`, source: order, poolEligible: primaryJointInternalShareEnabled }]
                              : []),
                            ...jointSegmentDisplayEntries
                              .filter((entry) => !entry.isPrimary && entry.segment?.collateral_share_mode === 'self')
                              .map((entry) => ({ id: entry.id, label: `第${entry.displayIndex + 1}段`, source: entry.segment, poolEligible: !['full_value', 'initial_principal'].includes(getFunderCollateralRiskFormulaForDisplay(entry.segment)) })),
                          ].map((member: any) => {
                            const manualAssets = member.poolEligible ? getManualJointCollateralAssets(member.source?.collateral_assets) : [];
                            const walletAssets = member.poolEligible ? getJointSegmentWalletCollateralAssets(member.id) : [];
                            const assets = [...manualAssets, ...walletAssets];
                            const valueU = assets.reduce<number | null>((total, asset: any) => {
                              if (total === null) return null;
                              const qty = Number(asset?.qty || 0);
                              const coin = String(asset?.coin || '').toUpperCase();
                              const price = coin === 'CNY' ? 1 / cnyRate : coin === 'USDT' ? 1 : Number(livePrices[coin]);
                              return qty > 0 && Number.isFinite(price) && price > 0 ? total + qty * price : null;
                            }, 0);
                            const risk = jointInternalRiskContributions[member.id];
                            return <div key={member.id} className="rounded-xl border border-gray-200 bg-white p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-gray-800">{order.order_no} · {member.label}</span>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${member.poolEligible ? 'bg-indigo-50 text-indigo-600' : 'bg-amber-50 text-amber-700'}`}>{member.poolEligible ? '参加共享' : '已参加 · 独立公式'}</span>
                              </div>
                              {member.poolEligible ? <>
                                <div className="mt-2 flex justify-between gap-3 text-xs"><span className="text-gray-500">本段担保前盈亏 / 风险差额</span><strong className="tabular-nums" style={{ color: risk === null || risk === undefined ? '#9CA3AF' : risk >= 0 ? '#15803D' : '#DC2626' }}>{risk === null || risk === undefined ? '计算中…' : `${risk >= 0 ? '+' : ''}${formatFxEstimate(Number(risk), 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U`}</strong></div>
                                <div className="mt-2 border-t border-gray-100 pt-2 text-xs"><div className="mb-1 text-gray-500">计入共享池的本段担保物</div><div className="flex flex-wrap gap-1">{assets.length > 0 ? assets.map((asset: any, index: number) => <span key={`${member.id}-${asset.coin}-${index}`} className={`rounded px-1.5 py-0.5 ${asset.source === 'wallet' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>{asset.source === 'wallet' ? '钱包 ' : '手工 '}{asset.qty} {asset.coin}</span>) : <span className="text-gray-400">暂无担保物</span>}</div><div className="mt-1 text-right font-semibold tabular-nums" style={{ color: '#374151' }}>{valueU === null ? '实时价加载中…' : `本段担保 ≈ ${formatFxEstimate(valueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U`}</div></div>
                              </> : <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs leading-4 text-amber-800">持仓全额：本段只按实时可变现市值与利息独立计算；本段手工和钱包担保不计入共享池，也不向其他段重复分摊。</div>}
                            </div>;
                          })}
                        </div>
                        <p className="mt-3 text-[11px] leading-4 text-gray-500">共享池总额只将符合担保口径的各段担保物计一次；持仓全额段保留参加状态但不入池，37号引用担保也不进入本联合池。</p>
                      </div>
                    ) : hasExternalCollateral && _parsedCollateralSource && !showCollateralGapFormulaInfo ? (
                      <>
                        <div className="flex items-center justify-between px-5 pt-4 pb-2">
                          <span className="text-sm font-bold" style={{ color: '#1A2340' }}>担保资产详情</span>
                          <button onClick={closeCollateralInfoDialog} className="text-gray-400 text-lg leading-none">×</button>
                        </div>
                        <div className="px-2 pb-4">
                          {isSettlementFinal ? (
                            <div className="mx-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-4 text-center text-xs leading-5 text-amber-800">订单已结清，37号担保不再读取当前币价或股票报价；历史订单未保存逐项担保快照。</div>
                          ) : (
                            <React.Suspense fallback={<div className="py-6 text-center text-sm text-gray-400">加载担保明细...</div>}>
                              <RightMarginDetail
                                ledgerId={_parsedCollateralSource.ledgerId}
                                tagName={linkedCollateralTagName}
                                reference52={reference52}
                                linkedInterestReadError={externalInterestReadError}
                                linkedPendingInterestCny={hasExternalPendingInterest ? linked37PendingInterestCny : undefined}
                                linkedPaidInterestCny={hasExternalPaidInterest ? linked37PaidInterestCny : undefined}
                              />
                            </React.Suspense>
                          )}
                        </div>
                      </>
                    ) : (
                    <div className="p-5">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-bold" style={{ color: '#1A2340' }}>担保缺口计算说明</span>
                      <button onClick={closeCollateralInfoDialog} className="text-gray-400 text-lg leading-none">×</button>
                    </div>
                    <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                      {/* 共享担保订单：新版三段式汇总版式 */}
                      {isConfiguredStockPnlSource && !useUnifiedSharedDialog ? (
                        (() => {
                          const showCny = collateralGapPrimaryDisplay === 'CNY';
                          const factor = showCny ? cnyRate : 1;
                          const unit = showCny ? '元' : 'u';
                          const formatValue = (value: number) => `${value >= 0 ? '+' : ''}${formatFxEstimate((value * factor), 'toLocaleString', undefined, { maximumFractionDigits: 2 })} ${unit}`;
                          const collateralU = linkedCollateralValueU;
                          const floatingPnlU = linkedFloatingPnlU;
                          const pendingInterestU = accruedForRisk;
                          const paidInterestU = paidInterestForRisk;
                          const gapBaseU = collateralGapBaseForRisk;
                          const interestDifferenceU = paidInterestU - pendingInterestU;
                          const pnlInitialAmountCny = Number((effectivePnlTagConfig as any)?.initial_amount ?? 0) || 0;
                          const pnlMultiplier = Number((effectivePnlTagConfig as any)?.account_multiplier ?? 1) || 1;
                          const pnlInitialAmountDisplay = showCny
                            ? pnlInitialAmountCny
                            : pnlInitialAmountCny / (extTagValuationCnyRate || cnyRate);
                          const floatingPnlCny = isExternalStockPnlSource && externalStockFloatPnlCny !== null
                            ? externalStockFloatPnlCny
                            : null;
                          const collateralCny = collateralU === null ? null : collateralU * cnyRate;
                          const pendingInterestCny = hasExternalPendingInterest && linked37PendingInterestCny !== null
                            ? linked37PendingInterestCny
                            : pendingInterestU * cnyRate;
                          const paidInterestCny = hasExternalPaidInterest && linked37PaidInterestCny !== null
                            ? linked37PaidInterestCny
                            : paidInterestU * cnyRate;
                          const interestDifferenceCny = paidInterestCny - pendingInterestCny;
                          const holdingValueU = isExternalStockPnlSource
                            ? extTagHoldingValueU
                            : (floatingPnlU === null ? null : buyValueForRisk + floatingPnlU);
                          const holdingValueDisplay = showCny && isExternalStockPnlSource && extTagHoldingValueCny !== null
                            ? extTagHoldingValueCny
                            : (holdingValueU === null ? null : holdingValueU * factor);
                          const holdingValueDateBadge = (() => {
                            const matched = String(extTagHoldingValueDate || '').match(/^\d{4}-(\d{1,2})-(\d{1,2})/);
                            return matched ? `${matched[1].padStart(2, '0')}/${matched[2].padStart(2, '0')}` : '待更新';
                          })();
                          // 担保缺口按“股票差额 + 担保货币 + 利息差值”三项汇总。
                          const stockContributionU = usesPrincipalCoverageFormula
                            ? -principalLentOutValueForRisk
                            : isExternalStockPnlSource
                              ? floatingPnlU
                              : (holdingValueU === null ? null : holdingValueU - gapBaseU);
                          const stockContributionCny = isExternalStockPnlSource && floatingPnlCny !== null
                            ? floatingPnlCny
                            : (stockContributionU === null ? null : stockContributionU * cnyRate);
                          const gapCny = stockContributionCny === null || collateralCny === null
                            ? null
                            : stockContributionCny + collateralCny + interestDifferenceCny;
                          const formatDirectValue = (valueU: number, directCny: number | null) => showCny && directCny !== null
                            ? `${directCny >= 0 ? '+' : ''}${directCny.toLocaleString(undefined, { maximumFractionDigits: 2 })} 元`
                            : formatValue(valueU);
                          // 手工逐只股票模式需要把每支股票的“最新价 − 买入价”× 股数完整列出，
                          // 不得只给出组合结果。末尾再按管理员设置的系数及缺口基准做必要调整。
                          const manualStockFloatingPnlU = isManualStockPnlSource && manualStockFloatPnlCny !== null
                            ? manualStockFloatPnlCny / cnyRate
                            : null;
                          const manualStockRawPnlU = isManualStockPnlSource && manualStockRawFloatPnlCny !== null
                            ? manualStockRawFloatPnlCny / cnyRate
                            : null;
                          const manualStockRows = isManualStockPnlSource && manualStockPnlCalculationMode === 'position_cost'
                            ? manualStockPnlDetail.map((position) => {
                                const rawPnlCny = position.currentPrice === null
                                  ? null
                                  : (position.currentPrice - position.buyPrice) * position.quantity * (position.currency === 'CNY' ? 1 : usdCnyRate);
                                return {
                                  name: position.name || position.symbol,
                                  symbol: position.symbol,
                                  buyPrice: position.buyPrice,
                                  latestPrice: position.currentPrice,
                                  quantity: position.quantity,
                                  currency: position.currency,
                                  currentValue: position.currentPrice === null ? null : position.currentPrice * position.quantity,
                                  buyValue: position.buyPrice * position.quantity,
                                  updatedAt: position.updatedAt,
                                  pnlU: rawPnlCny === null ? null : rawPnlCny / cnyRate,
                                };
                              })
                            : [];
                          const manualStockBaseAdjustmentU = manualStockFloatingPnlU !== null && stockContributionU !== null
                            ? stockContributionU - manualStockFloatingPnlU
                            : null;
                          const hasManualStockBaseAdjustment = manualStockBaseAdjustmentU !== null
                            && Math.abs(manualStockBaseAdjustmentU) > 0.000001;
                          const collateralBreakdownEntries = collateralAssets.flatMap((item, index) => item.coin && Number.isFinite(Number(item.qty))
                                ? [{
                                    label: `${formatFxEstimate(Number(item.qty), 'toLocaleString', undefined, { maximumFractionDigits: 4 })} ${item.coin === 'CNY' ? '元' : item.coin}`,
                                    valueU: collateralItemValues[index] ?? null,
                                    valueCny: collateralItemValues[index] === null || collateralItemValues[index] === undefined ? null : Number(collateralItemValues[index]) * cnyRate,
                                  }]
                                : []);
                          const gapU = externalNonSharedGapU;
                          const valueColor = (value: number) => value < 0 ? '#16A34A' : '#DC2626';
                          return (
                            <>
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>① {isManualStockPnlSource ? '股票组合浮动盈亏' : isExternalStockPnlSource ? '37号账户余额与盈亏净值' : '股票浮动盈亏'}</div>
                                {isManualStockPnlSource && manualStockPnlCalculationMode === 'position_cost' ? (
                                  <>
                                    <div className="mt-1 space-y-1 font-mono">
                                      {manualStockRows.map((stock, index) => (
                                        <div key={`${stock.symbol}-${index}`} className="border-b border-blue-50 pb-1 last:border-b-0 last:pb-0">
                                          <div className="flex flex-wrap items-baseline gap-x-1 font-sans text-xs font-medium" style={{ color: '#4B5563' }}>
                                            <span>{stock.name} · {stock.symbol}</span>
                                            <span className="text-[10px] font-normal text-slate-400">（{formatChineseStockQuoteTimestamp(stock.updatedAt)}）</span>
                                          </div>
                                          <div className="mt-1 grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-1 text-xs">
                                            <span className="font-medium" style={{ color: '#4B5563' }}>当前价值</span>
                                            <span className="min-w-0 text-right text-[10px] text-slate-400">{stock.latestPrice === null ? '最新价加载中' : `${stock.latestPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${stock.currency === 'CNY' ? '元' : 'USD'}`} × {formatFxEstimate(stock.quantity, 'toLocaleString')} 股</span>
                                            <span className="shrink-0 font-medium leading-tight" style={{ color: stock.currentValue === null ? '#9CA3AF' : '#3B82F6' }}>= {stock.currentValue === null ? '加载中...' : `${formatFxEstimate(stock.currentValue, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} ${stock.currency === 'CNY' ? '元' : 'USD'}`}</span>
                                          </div>
                                          <div className="mt-0.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-1 text-xs">
                                            <span className="font-medium" style={{ color: '#4B5563' }}>买入价值</span>
                                            <span className="min-w-0 text-right text-[10px] text-slate-400">{formatFxEstimate(stock.buyPrice, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} {stock.currency === 'CNY' ? '元' : 'USD'} × {formatFxEstimate(stock.quantity, 'toLocaleString')} 股</span>
                                            <span className="shrink-0 font-medium leading-tight" style={{ color: '#3B82F6' }}>= {stock.buyValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} {stock.currency === 'CNY' ? '元' : 'USD'}</span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                    {manualStockPnlCoefficient !== 1 && manualStockRawPnlU !== null && (
                                      <div className="mt-1 flex justify-between font-mono"><span>计算系数 × {manualStockPnlCoefficient}</span><span style={{ color: valueColor(manualStockFloatingPnlU ?? 0) }}>{manualStockFloatingPnlU === null ? '加载中...' : formatValue(manualStockFloatingPnlU)}</span></div>
                                    )}
                                    {hasManualStockBaseAdjustment && manualStockBaseAdjustmentU !== null && (
                                      <div className="mt-1 flex justify-between font-mono"><span>缺口基准调整</span><span style={{ color: valueColor(manualStockBaseAdjustmentU) }}>{formatValue(manualStockBaseAdjustmentU)}</span></div>
                                    )}
                                    <div className="mt-1.5 border-t border-blue-100 pt-1.5 font-mono">
                                      <span className="text-slate-500">{hasManualStockBaseAdjustment ? '用于担保缺口的股票项' : '浮动盈亏合计'}</span>{' '}
                                      {stockContributionU !== null
                                        ? <strong style={{ color: valueColor(stockContributionU) }}>{formatValue(stockContributionU)}</strong>
                                        : <span className="text-gray-400">股票报价数据加载中...</span>}
                                    </div>
                                  </>
                                ) : isExternalStockPnlSource && !usesPrincipalCoverageFormula ? (
                                  <>
                                    <div className="mt-1 flex items-baseline justify-between gap-2 font-mono">
                                      <span>账户余额 <span className="ml-1 text-[10px] font-sans font-medium" style={{ color: '#2563EB' }}>{holdingValueDateBadge}</span></span>
                                      <span style={{ color: '#DC2626' }}>{holdingValueDisplay === null ? '加载中...' : `${formatFxEstimate(holdingValueDisplay, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} ${unit}`}</span>
                                    </div>
                                    <div className="mt-1 flex justify-between font-mono"><span>倍数（净值口径）</span><span className="font-semibold" style={{ color: '#1A2340' }}>{formatFxEstimate(pnlMultiplier, 'toLocaleString', undefined, { maximumFractionDigits: 4 })}倍</span></div>
                                    <div className="mt-1 border-t border-blue-100 pt-1.5 font-mono">
                                      <div className="flex justify-between gap-2">
                                        <span className="text-slate-500">盈亏净值</span>
                                        <strong style={{ color: valueColor(floatingPnlU ?? 0) }}>{floatingPnlU === null ? '加载中...' : formatDirectValue(floatingPnlU, floatingPnlCny)}</strong>
                                      </div>
                                      <div className="mt-0.5 text-[10px] text-slate-400">（余额 {holdingValueDisplay === null ? '—' : formatFxEstimate(holdingValueDisplay, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} − 初始 {formatFxEstimate(pnlInitialAmountDisplay, 'toLocaleString', undefined, { maximumFractionDigits: 2 })}）× {formatFxEstimate(pnlMultiplier, 'toLocaleString', undefined, { maximumFractionDigits: 4 })}倍</div>
                                    </div>
                                  </>
                                ) : usesPrincipalCoverageFormula ? (
                                  <div className="mt-1 flex justify-between font-mono"><span>买入价值（扣除）</span><span style={{ color: '#16A34A' }}>−{formatFxEstimate((principalLentOutValueForRisk * factor), 'toLocaleString', undefined, { maximumFractionDigits: showCny ? 0 : 2 })} {unit}</span></div>
                                ) : (
                                  <>
                                    <div className="mt-1 flex justify-between font-mono"><span>当前持仓价值</span><span style={{ color: '#DC2626' }}>{holdingValueU === null ? '加载中...' : `${formatFxEstimate((holdingValueU * factor), 'toLocaleString', undefined, { maximumFractionDigits: showCny ? 0 : 2 })} ${unit}`}</span></div>
                                    <div className="mt-1 flex justify-between font-mono"><span>{collateralGapBaseLabel}（扣除）</span><span style={{ color: '#16A34A' }}>−{formatFxEstimate((gapBaseU * factor), 'toLocaleString', undefined, { maximumFractionDigits: showCny ? 0 : 2 })} {unit}</span></div>
                                  </>
                                )}
                                {!(isManualStockPnlSource && manualStockPnlCalculationMode === 'position_cost') && !isExternalStockPnlSource && (
                                  <div className="mt-1.5 border-t border-blue-100 pt-1.5 font-mono">
                                    <span className="text-slate-500">{usesPrincipalCoverageFormula ? '本金差值' : isExternalStockPnlSource ? '用于担保缺口的股票项' : '浮动盈亏合计'}</span>{' '}
                                    {stockContributionU !== null
                                      ? <strong style={{ color: valueColor(stockContributionU) }}>{formatDirectValue(stockContributionU, stockContributionCny)}</strong>
                                      : <span className="text-gray-400">股票报价数据加载中...</span>}
                                  </div>
                                )}
                              </div>
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② {hasExternalCollateral ? '担保物（手工/钱包 + 37号）' : '担保货币'}</div>
                                <div className="mt-1 space-y-1 font-mono">
                                  {collateralBreakdownEntries.length > 0 ? collateralBreakdownEntries.map((entry, index) => (
                                    <div key={`${entry.label}-${index}`} className="flex justify-between gap-3">
                                      <span className="min-w-0 truncate">{entry.label}{entry.valueU !== null && <span className="text-slate-400">（≈{formatFxEstimate(entry.valueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u）</span>}</span>
                                      {entry.valueU === null
                                        ? <span className="shrink-0 text-gray-400">加载中...</span>
                                        : <span className="shrink-0" style={{ color: valueColor(entry.valueU) }}>= {formatFxEstimate((entry.valueCny ?? entry.valueU * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</span>}
                                    </div>
                                  )) : <span className="text-gray-400">暂无手工或钱包担保</span>}
                                  {hasExternalCollateral && <div className="flex justify-between gap-3"><span>37号引用担保{externalOnlyCollateralValueU !== null && <span className="text-slate-400">（≈{formatFxEstimate(externalOnlyCollateralValueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u）</span>}</span><span className="shrink-0" style={{ color: '#DC2626' }}>{readConfirmedExposureGap(extTagCollateralValueCny) === null ? unknownEstimateText : `= ${formatFxEstimate((extTagCollateralValueCny ?? (externalOnlyCollateralValueU === null ? Number.NaN : externalOnlyCollateralValueU * cnyRate)), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元`}</span></div>}
                                </div>
                                <div className="mt-1.5 border-t border-blue-100 pt-1.5 font-mono">
                                  <span className="text-slate-500">担保货币合计</span>{' '}
                                  {collateralU !== null
                                    ? <><span className="text-slate-400">（≈{formatFxEstimate(collateralU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} u）</span>{' '}<strong style={{ color: valueColor(collateralU) }}>= {formatFxEstimate((collateralCny ?? collateralU * cnyRate), 'toLocaleString', undefined, { maximumFractionDigits: 0 })} 元</strong></>
                                    : <span className="text-gray-400">担保物实时价加载中...</span>}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>③ 订单利息</div>
                                <div className="mt-1 flex justify-between font-mono"><span>待结利息（扣除）</span><span style={{ color: '#16A34A' }}>−{formatFxEstimate((pendingInterestU * factor), 'toLocaleString', undefined, { maximumFractionDigits: showCny ? 0 : 2 })} {unit}</span></div>
                                <div className="mt-1 flex justify-between font-mono"><span>已结利息（加回）</span><span style={{ color: '#DC2626' }}>+{formatFxEstimate((paidInterestU * factor), 'toLocaleString', undefined, { maximumFractionDigits: showCny ? 0 : 2 })} {unit}</span></div>
                                <div className="mt-1.5 border-t border-blue-100 pt-1.5 font-mono">
                                  <span className="text-slate-500">利息差值</span>{' '}
                                  <strong style={{ color: valueColor(interestDifferenceU) }}>{formatValue(interestDifferenceU)}</strong>
                                </div>
                              </div>
                              <div className="p-2.5 rounded-lg" style={{ background: gapU !== null && gapU < 0 ? '#F0FDF4' : '#FFF1F1' }}>
                                <div className="font-semibold mb-1" style={{ color: gapU !== null && gapU < 0 ? '#16A34A' : '#DC2626' }}>④ 担保缺口</div>
                                <div>① {usesPrincipalCoverageFormula ? '本金差值' : isExternalStockPnlSource ? '37号盈亏净值' : '股票浮动盈亏合计'} + ② 担保货币合计 + ③ 利息差值</div>
                                <div className="mt-1 font-mono">
                                  {gapU !== null && collateralU !== null && stockContributionU !== null
                                    ? <span style={{ color: '#3B82F6' }}>= ① {formatDirectValue(stockContributionU, stockContributionCny)} + ② {formatDirectValue(collateralU, collateralCny)} + ③ {formatDirectValue(interestDifferenceU, interestDifferenceCny)} = <strong style={{ color: valueColor(gapU) }}>{formatDirectValue(gapU, gapCny)}</strong></span>
                                    : <span className="text-gray-400">{isManualStockPnlSource ? '股票报价数据加载中...' : '37号标签数据加载中...'}</span>}
                                </div>
                                {gapU !== null && <div className="mt-1.5" style={{ color: valueColor(gapU) }}>{gapU >= 0 ? `担保充足，尚有 ${formatValue(gapU)} 的余量` : `担保不足，还需补充 ${formatValue(Math.abs(gapU))}`}</div>}
                              </div>
                            </>
                          );
                        })()
                      ) : isSettlementFinal && useUnifiedSharedDialog ? (
                        <div className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-4 text-center leading-5 text-amber-800">
                          订单已结清，跨订单共享担保不再读取当前共享池或其他订单的实时数据。该历史订单未保存池级结算明细，无法可靠回溯。
                        </div>
                      ) : useUnifiedSharedDialog ? (
                        <>
                          {/* ①② 总计风险敎口 + 保证金比例（移到最上面） */}
                          {sharedPoolInfo && (() => {
                            const orders = (sharedPoolInfo as any).orders ?? [];
                            const totalColl = readConfirmedExposureGap((sharedPoolInfo as any).totalCollateralValue) ?? Number.NaN;
                            // ①②③共用原订单卡的最终缺口。报价未到齐时等待，绝不把期权张数
                            // 乘ETH/BTC现货价的服务端简化摘要当作合约持仓差额。
                            const allHaveGap = sharedHoldingGapReady && Number.isFinite(totalColl);
                            const holdingBalance = sharedHoldingGapTotal;
                            const diff = holdingBalance + totalColl;
                            // 浮盈亏口径与担保减买入价值口径均以订单真实买入价值为基准。
                            const totalGapBase = orders.reduce((sum: number, o: any) => {
                              // 币本位订单的本金和标的市价均不构成风险基准，分母不能重新混入其买入价值。
                              if (o.collateralRiskFormula === 'coin_native_collateral') return sum;
                              const usesPrincipalCoverage = o.collateralRiskFormula === 'principal_coverage'
                                || (o.collateralRiskFormula !== 'floating_pnl' && (o.principalLentOut === true || o.principalLentOut === 1));
                              if (usesPrincipalCoverage) {
                                const principal = Number(o.principal ?? o.interestBase ?? 0);
                                const principalCurrency = String(o.interestBaseCurrency || 'USDT').trim().toUpperCase();
                                const fixedPrincipalU = ['CNY', 'RMB', '人民币'].includes(principalCurrency) ? principal / cnyRate : principal;
                                if (Number.isFinite(fixedPrincipalU) && fixedPrincipalU > 0) return sum + fixedPrincipalU;
                              }
                              const base = Number(o.collateralGapBaseU);
                              if (Number.isFinite(base) && base > 0) return sum + base;
                              const buyValue = Number(o.buyValue ?? 0);
                              const buyValueCurrency = String(o.buyValueCurrency || 'USDT').trim().toUpperCase();
                              return sum + (['CNY', 'RMB', '人民币'].includes(buyValueCurrency) ? buyValue / cnyRate : buyValue);
                            }, 0);
                            const marginRatio = totalGapBase > 0 ? (diff / totalGapBase) * 100 : null;
                            const diffColor = diff < 0 ? '#16A34A' : '#DC2626';
                            const ratioColor = marginRatio === null ? '#9CA3AF' : (marginRatio < 0 ? '#16A34A' : '#DC2626');
                            return (
                              <>
                                <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                  <div className="font-semibold mb-1" style={{ color: '#374151' }}>① 总计担保缺口</div>
                                  <div className="font-mono text-xs mb-1.5" style={{ color: '#6B7280' }}>各订单持有资产差额合计 + 共享担保物</div>
                                  <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>
                                    {allHaveGap
                                      ? <>{formatFunderCollateralPopupAmount(holdingBalance)} + {formatFunderCollateralPopupAmount(totalColl)} = <span className="font-bold text-sm" style={{ color: diffColor }}>{diff >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(diff)} u</span></>
                                      : <span style={{ color: '#9CA3AF' }}>订单余额加载中...</span>}
                                  </div>
                                </div>
                                <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                                  <div className="font-semibold mb-1" style={{ color: '#374151' }}>② 保证金比例</div>
                                  <div className="font-mono text-xs mb-1.5" style={{ color: '#6B7280' }}>总担保缺口 ÷ 总风险基准</div>
                                  <div className="font-mono text-xs mb-1" style={{ color: '#6B7280' }}>
                                    {allHaveGap
                                      ? <>{diff >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(diff)} ÷ {formatFunderCollateralPopupAmount(totalGapBase)} = <span className="font-bold text-sm" style={{ color: ratioColor }}>{marginRatio !== null ? (Number.isFinite(marginRatio) ? `${marginRatio >= 0 ? '+' : ''}${marginRatio.toFixed(2)}%` : unknownEstimateText) : '--'}</span></>
                                      : <span style={{ color: '#9CA3AF' }}>订单余额加载中...</span>}
                                  </div>
                                  <div className="text-xs" style={{ color: '#9CA3AF' }}>总风险基准 {formatFunderCollateralPopupAmount(totalGapBase)} u（担保减买入价值按真实买入价值；其余按保存口径）</div>
                                </div>
                              </>
                            );
                          })()}

                          {/* ③ 所有共享订单的持仓差额（不含担保物；担保物在第④项一次性汇总） */}
                          <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                            <FunderSharedHoldingSectionHeading />
                                    {sharedPoolInfo ? (
                                      <>
                                        <div className="space-y-1.5">
                                  {(() => {
                                    const economicSharedOrders = (sharedPoolInfo as any).orders ?? [];
                                    const displayedSharedOrders = [
                                      ...selectedButExcludedSharedOrders.map((sharedOrder: any) => ({
                                        ...sharedOrder,
                                        initialPrincipalDisplayOnly: true,
                                      })),
                                      ...economicSharedOrders,
                                    ];
                                    return displayedSharedOrders.map((o: any, index: number) => {
                                    // balance = 当前持有资产市值 − 所选基准 − 待结利息 + 已结利息。
                                    // 此处不含担保物，担保物统一在第④项只加一次。
                                    const memberKey = String(o.memberKey || `${Number(o.orderId)}:${String(o.jointSegmentId || '__primary__')}`);
                                    const canonicalOrder = sharedOwnerOrders.find((candidate: any) => String(candidate.memberKey) === memberKey);
                                    const canonicalHoldingGap = readConfirmedExposureGap(canonicalOrder?.holdingGap);
                                    const isInitialPrincipalDisplayOnly = o.initialPrincipalDisplayOnly === true || o.collateralRiskFormula === 'initial_principal';
                                    const isCoinNativeCollateral = o.collateralRiskFormula === 'coin_native_collateral';
                                    // 初始本金订单不挂载到经济共享池的隐藏订单卡；服务端已按同一公式
                                    // 返回 collateralRequired，仅用于第③项展示，绝不参与底部合计。
                                    const displayedHoldingGap = isInitialPrincipalDisplayOnly
                                      ? readConfirmedExposureGap(o.collateralRequired)
                                      : canonicalHoldingGap;
                                    const oQty = Number(o.quantity ?? 0);
                                    const oPrincipal = Number(o.principal ?? 0);
                                    const oCoin = (o.coin || '').toUpperCase();
                                    const oLiveP = livePrices[oCoin] ?? (o.currentPrice !== null && o.currentPrice !== undefined ? Number(o.currentPrice) : null);
                                    // 标的为CNY仅影响市值；计息基数和待结利息必须按各自币种换算为U。
                                    const isCNY = oCoin === 'CNY';
                                    const oInterestBaseCurrency = String(o.interestBaseCurrency || 'USDT').trim().toUpperCase();
                                    const oInterestBaseIsCNY = ['CNY', 'RMB', '人民币'].includes(oInterestBaseCurrency);
                                    const oAutoAccruedInterestRaw = Number(o.accruedInterest ?? ((Number(o.pendingInterest ?? 0)) + (Number(o.paidInterest ?? 0))));
                                    const oLinkedPendingInterestCny = o.linked37PendingInterestCny;
                                    const oAccruedInterestRaw = oLinkedPendingInterestCny !== null && oLinkedPendingInterestCny !== undefined
                                      ? Number(oLinkedPendingInterestCny)
                                      : oAutoAccruedInterestRaw;
                                    const oPaidInterestRaw = Number(o.paidInterest ?? 0);
                                    const oAccruedInterest = oLinkedPendingInterestCny !== null && oLinkedPendingInterestCny !== undefined
                                      ? oAccruedInterestRaw / cnyRate
                                      : (oInterestBaseIsCNY ? oAccruedInterestRaw / cnyRate : oAccruedInterestRaw);
                                    const oLinkedPaidInterestCny = o.linked37PaidInterestCny;
                                    const oPaidInterest = oLinkedPaidInterestCny !== null && oLinkedPaidInterestCny !== undefined
                                      ? Number(oLinkedPaidInterestCny) / cnyRate
                                      : (oInterestBaseIsCNY ? oPaidInterestRaw / cnyRate : oPaidInterestRaw);
                                    // 期权行显示真实张数；担保金额仍使用原订单卡已确认的最终缺口。
                                    const isOptionHoldingRow = o.assetType === 'crypto_option';
                                    if (isOptionHoldingRow) {
                                      const oPrincipalUOpt = isCNY ? oPrincipal / cnyRate : oPrincipal;
                                      const oServerGapBase = Number(o.collateralGapBaseU);
                                      const oGapBase = Number.isFinite(oServerGapBase) && oServerGapBase > 0 ? oServerGapBase : oPrincipalUOpt;
                                      const gap = displayedHoldingGap;
                                      return (
                                        <div key={memberKey} className="flex justify-between items-center">
                                          <div>
                                            <span className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{index + 1}</span>
                                            <button type="button" onClick={() => setClickedOrderNo(o.orderNo)} className="font-mono font-medium underline underline-offset-2 cursor-pointer" style={{ color: '#1A56DB', background: 'none', border: 'none', padding: 0 }}>{o.orderNo}</button>
                                            <FunderCollateralAssetTypeBadge assetType={o.assetType} />
                                            {isCoinNativeCollateral && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                            <span className="ml-1.5 text-xs" style={{ color: '#9CA3AF' }}>{getFunderOrderAssetQuantityLabel(o, findFunderCollateralPopupSourceOrder(sharedPoolInfo, o))}</span>
                                          </div>
                                          <div className="text-right">
                                            {gap !== null
                                              ? <span className="font-mono font-semibold" style={{ color: gap < 0 ? '#16A34A' : '#DC2626' }}>{gap >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(gap)} u</span>
                                              : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                          </div>
                                        </div>
                                      );
                                    }
                                    const oCurrentValue = isCNY ? oQty / cnyRate : (oLiveP !== null ? oLiveP * oQty : null);
                                    const oPrincipalU = oInterestBaseIsCNY ? oPrincipal / cnyRate : oPrincipal;
                                    // 37引用会直接读取服务端的实际持仓市值，不能用倍率后浮盈反推。
                                    const oBuyValue = Number(o.buyValue ?? 0);
                                    const oBuyValueCurrency = String(o.buyValueCurrency || 'USDT').trim().toUpperCase();
                                    const oBuyValueU = ['CNY', 'RMB', '人民币'].includes(oBuyValueCurrency) ? oBuyValue / cnyRate : oBuyValue;
                                    const oFloatBaseU = oBuyValueU > 0 ? oBuyValueU : oPrincipalU;
                                    // 绑定37标签的股票订单以标签净值盈亏为准，不使用股票行情推算。
                                    const linked37PnlTag = o.linked37PnlTagName ?? o.linked37TagName;
                                    const linked37Pnl = linked37PnlTag ? Number(o.linked37FloatingPnl) : null;
                                    const oFloatPnl = linked37Pnl !== null && Number.isFinite(linked37Pnl)
                                      ? linked37Pnl
                                      : (oCurrentValue !== null ? oCurrentValue - oFloatBaseU : null);
                                    const oGapBase = Number(o.collateralGapBaseU);
                                    const oRiskBaseU = Number.isFinite(oGapBase) && oGapBase > 0 ? oGapBase : oPrincipalU;
                                    const oLinkedHoldingValue = linked37PnlTag ? Number(o.linked37HoldingValue) : null;
                                    const oHoldingValueU = linked37PnlTag
                                      ? (Number.isFinite(oLinkedHoldingValue) ? oLinkedHoldingValue : null)
                                      : (oFloatPnl === null ? null : oFloatBaseU + oFloatPnl);
                                    const usesPrincipalCoverage = o.collateralRiskFormula === 'principal_coverage'
                                      || (o.collateralRiskFormula !== 'floating_pnl' && (o.principalLentOut === true || o.principalLentOut === 1));
                                    const borrowedValueU = oPrincipalU > 0 ? oPrincipalU : oRiskBaseU;
                                    const simplifiedGap = usesPrincipalCoverage
                                      ? -borrowedValueU - oAccruedInterest + oPaidInterest
                                      : oHoldingValueU !== null ? oHoldingValueU - oRiskBaseU - oAccruedInterest + oPaidInterest : null;
                                    // 仅保留旧变量作为调试对照；实际展示固定使用原订单卡的最终缺口
                                    // 去除本笔担保物后的结果，避免期权被行权价或现货价格错误替代。
                                    void simplifiedGap;
                                    const gap = displayedHoldingGap;
                                    return (
                                      <div key={memberKey} className="flex justify-between items-center">
                                        <div>
                                          <span className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{index + 1}</span>
                                          <button type="button" onClick={() => setClickedOrderNo(o.orderNo)} className="font-mono font-medium underline underline-offset-2 cursor-pointer" style={{ color: '#1A56DB', background: 'none', border: 'none', padding: 0 }}>{o.orderNo}</button>
                                          <FunderCollateralAssetTypeBadge assetType={o.assetType} />
                                          {isCoinNativeCollateral && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                          <span className="ml-1.5 text-xs" style={{ color: '#9CA3AF' }}>{getFunderOrderAssetQuantityLabel(o, findFunderCollateralPopupSourceOrder(sharedPoolInfo, o))}</span>
                                        </div>
                                        <div className="text-right">
                                          {gap !== null
                                            ? <span className="font-mono font-semibold" style={{ color: gap < 0 ? '#16A34A' : '#DC2626' }}>{gap >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(gap)} u</span>
                                            : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                          </div>
                                        </div>
                                      );
                                    });
                                  })()}
                                </div>
                                {(() => {
                                  // 第③项只汇总各订单持仓差额；共享担保物已在第④项单列，不能在此重复加入。
                                  const allKnown = sharedHoldingGapReady;
                                  const totalHoldingGap = sharedHoldingGapTotal;
                                  return (
                                    <div className="mt-2 pt-1.5 flex justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                                  <span style={{ color: '#374151' }}>合计共享成员持仓差额</span>
                                      {allKnown
                                        ? <span className="font-mono" style={{ color: totalHoldingGap < 0 ? '#16A34A' : '#DC2626' }}>{totalHoldingGap >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(totalHoldingGap)} u</span>
                                        : <span className="font-mono" style={{ color: '#9CA3AF' }}>计算中...</span>}
                                    </div>
                                  );
                                })()}
                              </>
                            ) : (
                              <div className="text-gray-400">加载中...</div>
                            )}
                          </div>

                          {/* ④ 所有担保物汇总 */}
                          <div className="p-2.5 rounded-lg" style={{ background: '#fff', border: '1px solid #E5E7EB' }}>
                            <FunderSharedCollateralSectionHeading />
                            {sharedPoolInfo ? (
                              <>
                                <div className="space-y-1.5">
                                  {((sharedPoolInfo as any).orders ?? []).map((o: any, index: number) => {
                                    const collateralAssets = Array.isArray(o.collateralAssets) ? o.collateralAssets : [];
                                    const memberKey = String(o.memberKey || `${Number(o.orderId)}:${String(o.jointSegmentId || '__primary__')}`);
                                    const collateralItems = collateralAssets.map((asset: any) => {
                                      const coin = String(asset?.coin || '').trim().toUpperCase();
                                      const qty = String(asset?.qty ?? asset?.amount ?? '').trim();
                                      const quantity = Number(qty);
                                      const priceU = ['CNY', 'RMB', '人民币'].includes(coin)
                                        ? 1 / cnyRate
                                        : ['USDT', 'USDC', 'USDE', 'USD', 'DAI'].includes(coin)
                                          ? 1
                                          : Number(livePrices[coin] ?? NaN);
                                      const valueU = Number.isFinite(quantity) && Number.isFinite(priceU) && priceU > 0
                                        ? quantity * priceU
                                        : null;
                                      return { coin, qty, valueU };
                                    });
                                    const primaryCollateral = collateralItems.slice().sort((a: { valueU: number | null }, b: { valueU: number | null }) => (b.valueU ?? -Infinity) - (a.valueU ?? -Infinity))[0];
                                    const primaryCollateralQuantity = primaryCollateral?.qty
                                      ? formatFunderCollateralPopupQuantity(primaryCollateral.coin, primaryCollateral.qty)
                                      : '';
                                    return (
                                      <div key={memberKey} className="flex justify-between items-center gap-2">
                                        <div className="min-w-0 flex flex-wrap items-baseline">
                                          <span className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{index + 1}</span>
                                          <button type="button" onClick={() => setClickedOrderNo(o.orderNo)} className="font-mono underline underline-offset-2 cursor-pointer shrink-0" style={{ color: '#1A56DB', background: 'none', border: 'none', padding: 0 }}>{o.orderNo}</button>
                                          <FunderCollateralAssetTypeBadge assetType={o.assetType} />
                                          {o.collateralRiskFormula === 'coin_native_collateral' && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                          {collateralItems.length > 1 ? (
                                            <button
                                              type="button"
                                              onClick={() => setCollateralDetail({ orderNo: String(o.orderNo), assets: collateralItems })}
                                              className="ml-1.5 text-xs cursor-pointer"
                                              style={{ color: '#9CA3AF', background: 'none', border: 'none', borderBottom: '1px dashed #9CA3AF', padding: 0 }}
                                              title="查看全部担保物"
                                            >
                                              {primaryCollateral?.coin || '担保物'}{primaryCollateralQuantity ? ` × ${primaryCollateralQuantity}` : ''} ···
                                            </button>
                                          ) : collateralItems.length === 1
                                            ? <span className="ml-1.5 text-xs" style={{ color: '#9CA3AF' }}>{primaryCollateral?.coin || '担保物'}{primaryCollateralQuantity ? ` × ${primaryCollateralQuantity}` : ''}</span>
                                            : null}
                                        </div>
                                        <span className="font-mono font-semibold shrink-0" style={{ color: '#DC2626' }}>
                                          {o.collateralValue == null ? '待确认' : o.collateralValue > 0 ? `+${formatFunderCollateralPopupAmount(o.collateralValue)} u` : '0 u'}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                                <div className="mt-2 pt-1.5 flex justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                                  <span style={{ color: '#374151' }}>合计担保物价值</span>
                                  <span className="font-mono" style={{ color: '#DC2626' }}>{(sharedPoolInfo as any).totalCollateralValue == null ? '待确认' : `+${formatFunderCollateralPopupAmount((sharedPoolInfo as any).totalCollateralValue)} u`}</span>
                                </div>
                              </>
                            ) : (
                              <div className="text-gray-400">加载中...</div>
                            )}
                          </div>

                          {/* 共享第③项与⑤均由隐藏的原订单卡回传最终缺口；服务端摘要只负责
                              枚举已授权订单；隐藏卡需显式启用预览加载，结清快照限制仍保留。 */}
                          {(sharedOwnerOrders.length > 0 || nonSharedOwnerOrders.length > 0) && (
                            <div aria-hidden="true" style={{ display: 'none' }}>
                              {[...sharedOwnerOrders, ...nonSharedOwnerOrders].map((sourceCandidate: any) => sourceCandidate.sourceOrder ? (
                                <FunderOrderCard
                                  key={`popup-final-gap-${order.id}-${sourceCandidate.memberKey || sourceCandidate.orderId}`}
                                  order={sourceCandidate.sourceOrder}
                                  previewMode={true}
                                  ledgerId={ledgerId}
                                  livePrices={livePrices}
                                  priceDirection={priceDirection}
                                  currentUser={currentUser}
                                  isAdmin={false}
                                  membersData={membersData}
                                  allOrders={[]}
                                  onExposureGapChange={(_orderId, gap, collateralValueU) => handlePopupFinalGapChange(sourceCandidate.memberKey || `${sourceCandidate.orderId}:__primary__`, gap, collateralValueU)}
                                />
                              ) : null)}
                            </div>
                          )}
                          {nonSharedOwnerOrders.length > 0 && (
                            <div className="mt-2 p-2.5 rounded-lg" style={{ background: '#F7F7F8', border: '1px solid #E5E7EB' }}>
                              <div className="font-semibold mb-1" style={{ color: '#374151' }}>⑤ 非共享担保订单</div>
                              <div className="mb-2 text-xs" style={{ color: '#9CA3AF' }}>以下订单独立计算，不计入共享担保合计</div>
                              <div className="space-y-1.5">
                                {nonSharedOwnerOrders.map((nonSharedOrder: any, index: number) => {
                                  const assetType = nonSharedOrder.assetType ?? nonSharedOrder.asset_type;
                                  const orderNo = nonSharedOrder.orderNo ?? nonSharedOrder.order_no;
                                  const assetQuantityLabel = getFunderOrderAssetQuantityLabel(nonSharedOrder, findFunderCollateralPopupSourceOrder(sharedPoolInfo, nonSharedOrder));
                                  const gap = readConfirmedExposureGap(nonSharedOrder.collateralGap);
                                  const gapLabel = gap !== null ? `${gap >= 0 ? '+' : ''}${formatFunderCollateralPopupAmount(gap)} u` : '加载中...';
                                  return <div key={nonSharedOrder.memberKey ?? nonSharedOrder.orderId ?? nonSharedOrder.id} className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none" style={{ backgroundColor: '#E5E7EB', color: '#4B5563' }}>{index + 1}</span>
                                      <button type="button" onClick={() => setClickedOrderNo(orderNo)} className="font-mono underline underline-offset-2 cursor-pointer truncate" style={{ color: '#1A56DB', background: 'none', border: 'none', padding: 0 }}>{orderNo}</button>
                                      <FunderCollateralAssetTypeBadge assetType={assetType} />
                                      {nonSharedOrder.collateralRiskFormula === 'coin_native_collateral' && <span className="ml-1.5 inline-flex items-center rounded-sm bg-blue-600 px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-white whitespace-nowrap" title="币本位担保：利息与订单盈亏不计入本项">除息</span>}
                                      <span className="text-xs shrink-0" style={{ color: '#9CA3AF' }}>{assetQuantityLabel}</span>
                                    </div>
                                    <span className="font-mono font-semibold shrink-0" style={{ color: gap === null ? '#9CA3AF' : gap < 0 ? '#16A34A' : '#DC2626' }}>{gapLabel}</span>
                                  </div>;
                                })}
                              </div>
                              <div className="mt-2 pt-1.5 flex justify-between gap-3 font-semibold text-xs" style={{ borderTop: '1px dashed #D1D5DB' }}>
                                <span style={{ color: '#6B7280' }}>非共享订单担保缺口合计（不计入共享担保）</span>
                                {nonSharedGapReady
                                  ? <span className="font-mono shrink-0" style={{ color: nonSharedGapTotal < 0 ? '#16A34A' : '#DC2626' }}>{nonSharedGapTotal >= 0 ? '+' : ''}{formatFunderCollateralPopupAmount(nonSharedGapTotal)} u</span>
                                  : <span className="font-mono shrink-0" style={{ color: '#9CA3AF' }}>加载中...</span>}
                              </div>
                            </div>
                          )}

                        </>
                      ) : (
                        /* 非共享订单：保留原有三段式计算说明 */
                        <>
                          <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                            <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>
                              {usesCoinNativeCollateralFormula ? '① 订单盈亏' : usesInitialPrincipalFormula ? '① 初始融资本金' : usesPrincipalCoverageFormula ? '① 买入价值' : usesFloatingPnlFormula ? '① 浮动盈亏' : '① 当前持仓市值'}
                            </div>
                            <div>{usesCoinNativeCollateralFormula
                              ? '币本位担保：订单本金与标的币价盈亏均固定为0'
                              : usesInitialPrincipalFormula
                              ? '初始本金：从零减订单保存的初始融资金额，再减待结、加已结利息；不计担保物、市价或浮动盈亏'
                              : usesPrincipalCoverageFormula
                              ? '担保差值：担保物可抵扣买入价值及利息'
                              : usesFloatingPnlFormula
                                ? '担保＋浮盈：担保物与浮动盈亏共同覆盖利息'
                                : '持仓全额：本段仓位按实时可平仓市值计入，扣除利息，不计额外担保物'}</div>
                            <div className="mt-1 font-mono">
                              {usesCoinNativeCollateralFormula
                                ? <span style={{ color: '#3B82F6' }}>= 0.00 {riskDisplayUnit}（订单盈亏）</span>
                                : usesInitialPrincipalFormula
                                ? <span style={{ color: '#3B82F6' }}>{initialFinancingPrincipalU === null ? '初始融资金额待填写...' : `= 0 − ${formatFxEstimate(riskValueInOrderCurrency(initialFinancingPrincipalU), 'toFixed', 2)} ${riskDisplayUnit}（初始融资金额）`}</span>
                                : usesPrincipalCoverageFormula
                                ? <span style={{ color: '#3B82F6' }}>= −{formatFxEstimate(riskValueInOrderCurrency(principalLentOutValueForRisk), 'toFixed', 2)} {riskDisplayUnit}（买入价值）</span>
                                : usesFloatingPnlFormula
                                  ? <span style={{ color: '#3B82F6' }}>{formulaFloatingPnlU === null ? '浮盈加载中...' : `= ${formulaFloatingPnlU >= 0 ? '+' : ''}${formatFxEstimate(riskValueInOrderCurrency(formulaFloatingPnlU), 'toFixed', 2)} ${riskDisplayUnit}`}</span>
                                  : <span style={{ color: '#3B82F6' }}>{signedMarketValueForFullValueRisk === null ? '实时市值加载中...' : `= ${signedMarketValueForFullValueRisk >= 0 ? '+' : ''}${formatFxEstimate(riskValueInOrderCurrency(signedMarketValueForFullValueRisk), 'toFixed', 2)} ${riskDisplayUnit}（当前持仓市值）`}</span>
                              }
                            </div>
                          </div>
                          <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                            <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 担保价值</div>
                            {collateralAssets.length === 0
                              ? <div className="font-mono mt-1" style={{ color: '#9CA3AF' }}>0.00 u（无担保物）</div>
                              : <>
                                  {collateralAssets.map((a: any, idx: number) => {
                                    const itemVal = collateralItemValues[idx];
                                    return (
                                      <div key={idx} className="mt-1 flex justify-between">
                                        <span className="font-mono" style={{ color: '#6B7280' }}>{formatWalletStyleAssetAmount(a.coin, a.qty)} {a.coin}</span>
                                        {itemVal !== null
                                          ? <span className="font-mono font-semibold" style={{ color: '#3B82F6' }}>{itemVal.toFixed(2)} u</span>
                                          : <span className="font-mono" style={{ color: '#D1D5DB' }}>暂无实时价</span>
                                        }
                                      </div>
                                    );
                                  })}
                                  {collateralAssets.length > 1 && (
                                    <div className="font-mono mt-1 pt-1 font-semibold" style={{ borderTop: '1px solid #D1D5DB', color: '#1A2340' }}>
                                      合计 {collateralValue.toFixed(2)} u
                                    </div>
                                  )}
                                </>
                            }
                          </div>
                          <div className="p-2.5 rounded-lg" style={{ background: isSufficient ? '#FFF1F1' : '#F0FDF4' }}>
                            <div className="font-semibold mb-1" style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>③ 担保缺口</div>
                            <div>{usesCoinNativeCollateralFormula
                              ? '担保物市值 + 订单盈亏 0（利息暂不计入）'
                              : usesInitialPrincipalFormula
                              ? '0 − 初始融资金额 − 待结利息 + 已结利息（不计担保物、市价或浮动盈亏）'
                              : isOptionOrder
                              ? (usesPrincipalCoverageFormula
                                ? '担保差值：担保物市值 − 买入价值 − 待结利息 + 已结利息'
                                : usesFloatingPnlFormula
                                  ? '担保＋浮盈：担保物市值 + 期权浮动盈亏 − 待结利息 + 已结利息'
                                  : '持仓全额：当前可变现市值 − 待结利息 + 已结利息（不计额外担保物）')
                              : usesPrincipalCoverageFormula
                                ? '担保物市值 − 买入价值 − 待结利息 + 已结利息（正数有余量，负数需补足）'
                                : usesFloatingPnlFormula
                                  ? '担保物市值 + 浮动盈亏 − 待结利息 + 已结利息（正数有余量，负数需补足）'
                                  : '当前可变现市值 − 待结利息 + 已结利息（不计额外担保物）'}</div>
                            <div className="mt-1 font-mono">
                              {exposure === null
                                ? <span className="text-gray-400">期权标记价加载中...</span>
                                : usesCoinNativeCollateralFormula
                                ? <span style={{ color: '#3B82F6' }}>= {formatFxEstimate(riskValueInOrderCurrency(collateralValue), 'toFixed', 2)} {riskDisplayUnit}（担保物） + 0.00 {riskDisplayUnit}（订单盈亏；利息暂不计入） = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(riskValueInOrderCurrency(exposure), 'toFixed', 2)} {riskDisplayUnit}</strong></span>
                                : usesInitialPrincipalFormula
                                ? <span style={{ color: '#3B82F6' }}>{initialFinancingPrincipalU === null ? '初始融资金额待填写...' : <> = 0 − {formatFxEstimate(riskValueInOrderCurrency(initialFinancingPrincipalU), 'toFixed', 2)} {riskDisplayUnit}（初始融资金额） − {formatFxEstimate(riskValueInOrderCurrency(accruedForRisk), 'toFixed', 2)} {riskDisplayUnit} + {formatFxEstimate(riskValueInOrderCurrency(paidInterestForRisk), 'toFixed', 2)} {riskDisplayUnit} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(riskValueInOrderCurrency(exposure), 'toFixed', 2)} {riskDisplayUnit}</strong></>}</span>
                                : isOptionOrder
                                ? (usesPrincipalCoverageFormula
                                  ? <span style={{ color: '#3B82F6' }}>= {collateralValue.toFixed(2)}（担保物） − {formatFxEstimate(principalLentOutValueForRisk, 'toFixed', 2)}（买入价值） − {formatFxEstimate(accruedForRisk, 'toFixed', 2)} + {formatFxEstimate(paidInterestForRisk, 'toFixed', 2)} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(exposure, 'toFixed', 2)} u</strong></span>
                                  : usesFloatingPnlFormula
                                    ? <span style={{ color: '#3B82F6' }}>= {collateralValue.toFixed(2)}（担保物） + {formatFxEstimate((formulaFloatingPnlU ?? 0), 'toFixed', 2)}（期权浮盈） − {formatFxEstimate(accruedForRisk, 'toFixed', 2)} + {formatFxEstimate(paidInterestForRisk, 'toFixed', 2)} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(exposure, 'toFixed', 2)} u</strong></span>
                                    : <span style={{ color: '#3B82F6' }}>{signedMarketValueForFullValueRisk === null ? '实时市值加载中...' : <> = {signedMarketValueForFullValueRisk >= 0 ? '+' : ''}{formatFxEstimate(signedMarketValueForFullValueRisk, 'toFixed', 2)}（当前可变现市值） − {formatFxEstimate(accruedForRisk, 'toFixed', 2)} + {formatFxEstimate(paidInterestForRisk, 'toFixed', 2)} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(exposure, 'toFixed', 2)} u</strong></>}</span>)
                                : usesPrincipalCoverageFormula
                                ? <span style={{ color: '#3B82F6' }}>= {formatFxEstimate(riskValueInOrderCurrency(collateralValue), 'toFixed', 2)} {riskDisplayUnit}（担保物） − {formatFxEstimate(riskValueInOrderCurrency(principalLentOutValueForRisk), 'toFixed', 2)} {riskDisplayUnit}（买入价值） − {formatFxEstimate(riskValueInOrderCurrency(accruedForRisk), 'toFixed', 2)} {riskDisplayUnit} + {formatFxEstimate(riskValueInOrderCurrency(paidInterestForRisk), 'toFixed', 2)} {riskDisplayUnit} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(riskValueInOrderCurrency(exposure), 'toFixed', 2)} {riskDisplayUnit}</strong></span>
                                : usesFloatingPnlFormula
                                  ? <span style={{ color: '#3B82F6' }}>= {formatFxEstimate(riskValueInOrderCurrency(collateralValue), 'toFixed', 2)} {riskDisplayUnit}（担保物） + {formulaFloatingPnlU === null ? '浮盈加载中' : `${formulaFloatingPnlU >= 0 ? '+' : ''}${formatFxEstimate(riskValueInOrderCurrency(formulaFloatingPnlU), 'toFixed', 2)} ${riskDisplayUnit}`} − {formatFxEstimate(riskValueInOrderCurrency(accruedForRisk), 'toFixed', 2)} {riskDisplayUnit} + {formatFxEstimate(riskValueInOrderCurrency(paidInterestForRisk), 'toFixed', 2)} {riskDisplayUnit} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(riskValueInOrderCurrency(exposure), 'toFixed', 2)} {riskDisplayUnit}</strong></span>
                                  : <span style={{ color: '#3B82F6' }}>{signedMarketValueForFullValueRisk === null ? '实时市值加载中...' : <> = {signedMarketValueForFullValueRisk >= 0 ? '+' : ''}{formatFxEstimate(riskValueInOrderCurrency(signedMarketValueForFullValueRisk), 'toFixed', 2)} {riskDisplayUnit}（当前可变现市值） − {formatFxEstimate(riskValueInOrderCurrency(accruedForRisk), 'toFixed', 2)} {riskDisplayUnit} + {formatFxEstimate(riskValueInOrderCurrency(paidInterestForRisk), 'toFixed', 2)} {riskDisplayUnit} = <strong style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>{exposure >= 0 ? '+' : ''}{formatFxEstimate(riskValueInOrderCurrency(exposure), 'toFixed', 2)} {riskDisplayUnit}</strong></>}</span>
                              }
                            </div>
                            <div className="mt-1.5" style={{ color: isSufficient ? '#DC2626' : '#16A34A' }}>
                              {exposure === null
                                ? (finitePositive(cnyRate) === null ? (isSettlementFinal ? '未保存结算汇率，历史风险估值未知' : '人民币估值/汇率待更新，风险暂不确定') : '期权标记价加载中…')
                                : isSufficient
                                ? `担保充足，尚有 ${formatFxEstimate(exposure, 'toFixed', 2)} u 的余量空间`
                                : `担保不足，还需补充 ${formatFxEstimate(Math.abs(exposure), 'toFixed', 2)} u 才能覆盖风险`
                              }
                            </div>
                          </div>
                        </>
                      )}
                      {/* 计算说明注释 */}
                      {useUnifiedSharedDialog ? <FunderSharedCollateralCalculationNotes /> : (
                      <div className="mt-3 p-2.5 rounded-lg text-[10px] space-y-1.5" style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', color: '#6B7280' }}>
                        <div className="font-semibold text-[11px]" style={{ color: '#374151' }}>计算说明</div>
                        {usesCoinNativeCollateralFormula ? (
                          <div>• <strong>币本位担保</strong> = 担保物市值 + 订单盈亏 0。标的本金、币价涨跌及正负利息暂不参与；若参加共享，第③项固定为0，真实担保物仍进入第④项共享担保物汇总。</div>
                        ) : usesInitialPrincipalFormula ? (
                          <div>• <strong>初始本金</strong> = 0 − 订单保存的初始融资金额 − 待结利息 + 已结利息；不计担保物、实时市价或浮动盈亏。选择共享时会列示共享状态，但不参与共享担保合计。</div>
                        ) : isOptionOrder ? (
                          <>
                            <div>• <strong>担保差值</strong> = 担保物市值 − 买入价值 − 待结利息 + 已结利息。</div>
                            <div>• <strong>担保＋浮盈</strong> = 担保物市值 + 期权浮动盈亏 − 待结利息 + 已结利息。</div>
                            <div>• <strong>持仓全额</strong> = 当前期权标记价 × 张数 − 待结利息 + 已结利息；不计额外担保物。</div>
                            <div>• <strong>行权价</strong>只用于到期行权及 Greeks，不参与当前担保缺口。</div>
                          </>
                        ) : usesPrincipalCoverageFormula ? (
                          <div>• <strong>担保差值</strong> = 担保物市值 − 买入价值 − 待结利息 + 已结利息。</div>
                        ) : (
                          <div>• <strong>持仓全额</strong> = 当前可变现市值 − 待结利息 + 已结利息；不计额外担保物。</div>
                        )}
                        <div>• <strong>正数表示担保充足</strong>（担保物覆盖了所有风险），负数表示担保不足（需要补充担保物）</div>
                      </div>
                      )}
                    </div>
                    </div>
                    )}
                  </div>
                </div>
              )}
              {/* 第二层弹窗：点击订单号弹出订单详情 */}
              {clickedOrderNo && clickedOrder && (
                <div className="fixed inset-0 z-[220] flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setClickedOrderNo(null)}>
                  <div className="w-full max-w-lg bg-white rounded-t-2xl overflow-y-auto" style={{ maxHeight: '85vh' }} onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-between px-4 pt-4 pb-2">
                      <span className="text-sm font-bold" style={{ color: '#1A2340' }}>{clickedOrderNo} 订单详情</span>
                      <button onClick={() => setClickedOrderNo(null)} className="text-gray-400 text-xl leading-none">×</button>
                    </div>
                    <div className="pb-4">
                      <FunderOrderCard
                        order={clickedOrder}
                        livePrices={livePrices}
                        priceDirection={priceDirection}
                        currentUser={currentUser}
                        isAdmin={isAdmin}
                        membersData={membersData}
                        ledgerId={ledgerId}
                        previewMode={true}
                      />
                    </div>
                  </div>
                </div>
              )}
              {collateralDetail && (
                <div className="fixed inset-0 z-[230] flex items-center justify-center px-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setCollateralDetail(null)}>
                  <div className="w-full max-w-md max-h-[80vh] overflow-y-auto bg-white rounded-2xl px-4 pt-4 pb-6" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-between pb-3" style={{ borderBottom: '1px solid #E5E7EB' }}>
                      <div>
                        <div className="text-sm font-bold" style={{ color: '#1A2340' }}>{collateralDetail.orderNo} 担保物详情</div>
                        <div className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>按实时市值从高到低展示</div>
                      </div>
                      <button type="button" onClick={() => setCollateralDetail(null)} className="text-gray-400 text-xl leading-none">×</button>
                    </div>
                    <div className="py-2 space-y-1.5">
                      {collateralDetail.assets.slice().sort((a, b) => (b.valueU ?? -Infinity) - (a.valueU ?? -Infinity)).map((asset, index) => (
                        <div key={`${asset.coin}-${index}`} className="flex items-center justify-between py-1.5">
                          <span className="font-mono text-sm" style={{ color: '#374151' }}>{asset.coin || '未知资产'}{asset.qty ? ` × ${formatFunderCollateralPopupQuantity(asset.coin, asset.qty)}` : ''}</span>
                          <span className="font-mono text-sm font-semibold" style={{ color: '#DC2626' }}>{asset.valueU === null ? '实时价加载中' : `≈ ${formatFunderCollateralPopupAmount(asset.valueU)} u`}</span>
                        </div>
                      ))}
                    </div>
                    {(() => {
                      const allKnown = collateralDetail.assets.every(asset => asset.valueU !== null);
                      const totalValue = collateralDetail.assets.reduce((sum, asset) => sum + (asset.valueU ?? 0), 0);
                      return <div className="pt-3 flex items-center justify-between font-semibold" style={{ borderTop: '1px solid #E5E7EB' }}>
                        <span style={{ color: '#374151' }}>担保物合计</span>
                        <span className="font-mono" style={{ color: '#DC2626' }}>{allKnown ? `≈ ${formatFunderCollateralPopupAmount(totalValue)} u` : '实时价加载中'}</span>
                      </div>;
                    })()}
                  </div>
                </div>
              )}
              <div className="flex items-start justify-between">
                <div className="grid grid-cols-[3rem_0.875rem] items-center gap-1 pt-px">
                  <span className="text-gray-400">担保缺口</span>
                  <button
                    onClick={e => { e.stopPropagation(); setShowCollateralGapFormulaInfo(true); }}
                    className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center flex-shrink-0 font-bold leading-none"
                    style={{ ...SOFT_BLUE_INDICATOR_STYLE, cursor: 'pointer' }}
                  ><HelpMarkerText symbol="!" /></button>
                </div>
                {external37ReadError ? <span className="text-xs text-red-600">37号数据读取失败</span> : isConfiguredStockPnlSource ? (
                  (isSharedMode ? (showExposureLoading ? null : effectiveExposure) : externalNonSharedGapU) !== null
                      ? (() => {
                        // 卡片行始终显示本订单的担保缺口/余量；共享池总计仅在说明弹窗中展示。
                        const remainingU = isSharedMode ? effectiveExposure : externalNonSharedGapU!;
                        return remainingU === null
                          ? <span className="text-xs" style={{ color: '#9CA3AF' }}>计算中...</span>
                          : renderCollateralGapValue(remainingU);
                      })()
                    : <span className="text-xs" style={{ color: '#9CA3AF' }}>{isSharedMode ? '担保物估值中...' : '加载中...'}</span>
                ) : (
                  showExposureLoading
                    ? <span className="text-xs" style={{ color: '#9CA3AF' }}>计算中...</span>
                    : (() => {
                        return effectiveExposure === null
                          ? <span className="text-xs" style={{ color: '#9CA3AF' }}>计算中...</span>
                          : renderCollateralGapValue(effectiveExposure);
                      })()
                )}
              </div>
              {/* 保证金率：默认按52号订单风险口径计算；可显式改为引用37号原始比例。 */}
              {show('marginRate') && (() => {
                const usesExternalMarginRate = hasExternalMarginRateReference;
                const uses52ExternalInputs = hasExternalCollateral;
                const effectiveCollateral = usesCoinNativeCollateralFormula
                  ? collateralValue
                  : floatPnlForRisk !== null
                    ? collateralValue + floatPnlForRisk - accruedForRisk + paidInterestForRisk
                    : Number.NaN;
                // 手动基数与“担保缺口”采用相同主展示单位；内部仅为运算而换回 U，
                // 避免人民币、U 或其他订单计价币种出现卡片数字和百分比口径不一致。
                const rawManualMarginRateBase = dc ? (dc as any).marginRateBase : null;
                const manualMarginRateBaseDisplay = Number(rawManualMarginRateBase);
                const hasManualMarginRateBase = !usesExternalMarginRate
                  && Number.isFinite(manualMarginRateBaseDisplay)
                  && manualMarginRateBaseDisplay > 0;
                const displayedCollateralGapU = isConfiguredStockPnlSource
                  ? (isSharedMode ? effectiveExposure : externalNonSharedGapU)
                  : effectiveExposure;
                const manualMarginRateBaseU = hasManualMarginRateBase
                  ? (collateralGapPrimaryDisplay === 'CNY'
                    ? (cnyRate > 0 ? manualMarginRateBaseDisplay / cnyRate : Number.NaN)
                    : amountCurrency === 'USDT'
                      ? manualMarginRateBaseDisplay
                      : (amountCurrencyPrice && amountCurrencyPrice > 0
                        ? manualMarginRateBaseDisplay * amountCurrencyPrice
                        : 0))
                  : 0;
                const marginRateNumerator = hasManualMarginRateBase
                  ? displayedCollateralGapU
                  : (uses52ExternalInputs ? externalNonSharedGapU : effectiveCollateral);
                const marginRateBaseU = hasManualMarginRateBase
                  ? manualMarginRateBaseU
                  : (uses52ExternalInputs ? collateralGapBaseForRisk : interestBaseForRisk);
                const canShowMarginRate = usesExternalMarginRate
                  ? true
                  : hasManualMarginRateBase
                    ? marginRateNumerator !== null && Number.isFinite(marginRateNumerator) && marginRateBaseU > 0
                  : uses52ExternalInputs
                    ? marginRateNumerator !== null && Number.isFinite(marginRateNumerator) && marginRateBaseU > 0
                    : collateralValueKnown && collateralAssets.length > 0 && interestBaseNum > 0;
                if (!canShowMarginRate || (!usesExternalMarginRate && (readConfirmedExposureGap(marginRateNumerator) === null || !Number.isFinite(marginRateBaseU) || marginRateBaseU <= 0))) return null;
                const resolvedMarginRateNumerator = marginRateNumerator ?? 0;
                const marginRatio = usesExternalMarginRate
                  ? (referencedMarginRate.percent === null ? null : referencedMarginRate.percent / 100)
                  : (marginRateBaseU > 0 ? resolvedMarginRateNumerator / marginRateBaseU : Number.NaN);
                const marginColor = marginRatio === null ? '#9CA3AF' : marginRatio >= 1 ? '#16A34A' : marginRatio >= 0.5 ? '#D97706' : '#DC2626';
                const marginRiskRatio = marginRatio ?? Number.NaN;
                // 旧订单和编辑器实时预览可能把阈值保存为字符串（例如 "10"）。
                // 统一按可解析数值读取，避免比例已经低于预警线却不显示红色告警。
                const parsedAlertThreshold = Number(dc ? (dc as any).marginAlertThreshold : NaN);
                const alertThreshold = Number.isFinite(parsedAlertThreshold) && parsedAlertThreshold >= 0
                  ? parsedAlertThreshold
                  : null;
                const isAlerting = marginRatio !== null && alertThreshold !== null && (marginRatio * 100) < alertThreshold;
                return (
                  <>
                    <div className="flex items-center justify-between mt-0.5">
                      <div className="grid grid-cols-[3rem_0.875rem] items-center gap-1">
                        <span className="text-gray-400">保证金率</span>
                        <button
                          onClick={(e) => { e.stopPropagation(); setShowMarginInfo(true); }}
                          className="relative w-3.5 h-3.5 rounded-full inline-flex items-center justify-center flex-shrink-0 font-bold leading-none"
                          style={{ ...SOFT_BLUE_INDICATOR_STYLE, cursor: 'pointer' }}
                        ><HelpMarkerText symbol="?" /></button>
                      </div>
                      <span className="font-bold" style={{ color: isAlerting ? '#EF4444' : marginColor }}>{externalMarginRateReadError ? '37号担保数据读取失败' : marginRatio === null ? '加载中...' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%${isAlerting ? ' ⚠' : ''}`}</span>
                    </div>
                    {showMarginInfo && (
                      <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.45)' }} onClick={() => setShowMarginInfo(false)}>
                        <div className="rounded-2xl p-5 mx-4 w-full max-w-xs" style={{ background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }} onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-bold" style={{ color: '#1A2340' }}>保证金率计算说明</span>
                            <button onClick={() => setShowMarginInfo(false)} className="text-gray-400 text-lg leading-none">×</button>
                          </div>
                          <div className="text-xs space-y-2.5" style={{ color: '#4B5563' }}>
                            <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                              <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>① 公式</div>
                              {usesExternalMarginRate ? (
                                <>
                                  <div>保证金率 = 37号账本“剩余保证金占基数比”</div>
                                  <div className="mt-1 font-mono text-[10px]">
                                    <span style={{ color: '#3B82F6' }}>标签「{linkedMarginRateTagName}」原始比例 = </span>
                                    <strong style={{ color: marginColor }}>{marginRatio === null ? '加载中...' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%`}</strong>
                                  </div>
                                  <div className="mt-1 text-[10px] text-gray-400">{referencedMarginRate.denominator === 'balance' ? '37号未设置保证金基数，已按其原页面的“占余额”备用口径显示。' : '直接引用37号原始比例，不混入52号订单的本金、利息或担保缺口。'}</div>
                                </>
                              ) : hasManualMarginRateBase ? (
                                <>
                                  <div>保证金率 = 担保缺口 ÷ 保证金率计算基数 × 100%</div>
                                  <div className="mt-1 font-mono text-[10px]">
                                    <span style={{ color: '#3B82F6' }}>
                                      = {marginRateNumerator === null ? '担保缺口加载中' : `${formatFxEstimate(riskValueInOrderCurrency(marginRateNumerator), 'toFixed', 2)} ${riskDisplayUnit}`} ÷ {formatFxEstimate(manualMarginRateBaseDisplay, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} {riskDisplayUnit} × 100% =
                                    </span>
                                    <strong style={{ color: marginColor }}>{marginRatio === null ? '--' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%`}</strong>
                                  </div>
                                  <div className="mt-1 text-[10px] text-gray-400">计算基数由管理员录入，单位自动与本订单担保缺口保持一致。</div>
                                </>
                              ) : uses52ExternalInputs ? (
                                <>
                                  <div>{usesPrincipalCoverageFormula
                                    ? '保证金率 = (37号担保物 − 买入价值 − 待结利息 + 已结利息) ÷ 买入价值 × 100%'
                                    : `保证金率 = (37号净值盈亏 + 37号担保物 − 待结利息 + 已结利息) ÷ ${collateralGapBaseLabel} × 100%`}</div>
                                  <div className="mt-1 font-mono text-[10px]">
                                    <span style={{ color: '#3B82F6' }}>
                                      {usesPrincipalCoverageFormula
                                        ? `= (${formatFxEstimate(Number(linkedCollateralValueU ?? 0), 'toFixed', 2)} − ${formatFxEstimate(principalLentOutValueForRisk, 'toFixed', 2)} − ${formatFxEstimate(accruedForRisk, 'toFixed', 2)} + ${formatFxEstimate(paidInterestForRisk, 'toFixed', 2)}) ÷ ${formatFxEstimate(marginRateBaseU, 'toFixed', 2)} × 100% = `
                                        : `= (${formatFxEstimate(Number(linkedStockContributionU ?? 0), 'toFixed', 2)} + ${formatFxEstimate(Number(linkedCollateralValueU ?? 0), 'toFixed', 2)} − ${formatFxEstimate(accruedForRisk, 'toFixed', 2)} + ${formatFxEstimate(paidInterestForRisk, 'toFixed', 2)}) ÷ ${formatFxEstimate(marginRateBaseU, 'toFixed', 2)} × 100% = `}
                                    </span>
                                    <strong style={{ color: marginColor }}>{marginRatio === null ? '--' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%`}</strong>
                                  </div>
                                  <div className="mt-1 text-[10px] text-gray-400">当前未引用37号原始比例，按52号订单自身担保缺口口径计算。</div>
                                </>
                              ) : usesCoinNativeCollateralFormula ? (
                                <>
                                  <div>保证金率 = 担保物市值 ÷ 计息基数 × 100%（订单盈亏与利息暂不计入）</div>
                                  <div className="mt-1 font-mono text-[10px]">
                                    <span style={{ color: '#3B82F6' }}>= ({collateralValue.toFixed(2)} + 0.00 − {formatFxEstimate(accrued, 'toFixed', 2)} + {formatFxEstimate(totalPaid, 'toFixed', 2)}) ÷ {formatFxEstimate(interestBaseNum, 'toFixed', 2)} × 100% = </span>
                                    <strong style={{ color: marginColor }}>{marginRatio === null ? '--' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%`}</strong>
                                  </div>
                                </>
                              ) : usesPrincipalCoverageFormula ? (
                                <>
                                  <div>保证金率 = (担保物市值 − 买入价值 − 应付利息 + 已付利息) ÷ 买入价值 × 100%</div>
                                  <div className="mt-1 font-mono text-[10px]">
                                    <span style={{ color: '#3B82F6' }}>= ({collateralValue.toFixed(2)} − {formatFxEstimate(principalLentOutValueForRisk, 'toFixed', 2)} − {formatFxEstimate(accrued, 'toFixed', 2)} + {formatFxEstimate(totalPaid, 'toFixed', 2)}) ÷ {formatFxEstimate(principalLentOutValueForRisk, 'toFixed', 2)} × 100% = </span>
                                    <strong style={{ color: marginColor }}>{marginRatio === null ? '--' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%`}</strong>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div>保证金率 = (担保物市值 + 浮动盈亏 - 应付利息 + 已付利息) ÷ 计息基数 × 100%</div>
                                  <div className="mt-1 font-mono text-[10px]">
                                    <span style={{ color: '#3B82F6' }}>= ({collateralValue.toFixed(2)}{floatPnl !== null ? ` + (${floatPnl >= 0 ? '+' : ''}${formatFxEstimate(floatPnl, 'toFixed', 2)})` : ''} − {formatFxEstimate(accrued, 'toFixed', 2)} + {formatFxEstimate(totalPaid, 'toFixed', 2)}) ÷ {formatFxEstimate(interestBaseNum, 'toFixed', 2)} × 100% = </span>
                                    <strong style={{ color: marginColor }}>{marginRatio === null ? '--' : `${formatFxEstimate((marginRatio * 100), 'toFixed', 1)}%`}</strong>
                                  </div>
                                </>
                              )}
                            </div>
                            {usesExternalMarginRate ? (
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 引用范围</div>
                                <div className="font-mono text-[10px] text-gray-600">37号标签：{linkedMarginRateTagName}</div>
                                <div className="mt-1 text-[10px] text-gray-400">仅影响本行“保证金率”的展示，不改变52号订单的担保缺口或结算数据。</div>
                              </div>
                            ) : (
                              <div className="p-2.5 rounded-lg" style={{ background: '#F0F4FF' }}>
                                <div className="font-semibold mb-1" style={{ color: '#1A2340' }}>② 担保物当前市值</div>
                                {collateralAssets.map((a, idx) => {
                                  const itemVal = collateralItemValues[idx];
                                  return (
                                    <div key={idx} className="mt-1 flex justify-between">
                                      <span className="font-mono" style={{ color: '#6B7280' }}>{formatWalletStyleAssetAmount(a.coin, a.qty)} {a.coin}</span>
                                      {itemVal !== null
                                        ? <span className="font-mono font-semibold" style={{ color: '#3B82F6' }}>{(itemVal as number).toFixed(2)} u</span>
                                        : <span className="font-mono" style={{ color: '#D1D5DB' }}>暂无实时价</span>
                                      }
                                    </div>
                                  );
                                })}
                                {collateralAssets.length > 1 && (
                                  <div className="font-mono mt-1 pt-1 font-semibold" style={{ borderTop: '1px solid #D1D5DB', color: '#1A2340' }}>
                                    合计 {collateralValue.toFixed(2)} u
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="p-2.5 rounded-lg" style={{ background: marginRatio === null ? '#F3F4F6' : marginRiskRatio >= 1 ? '#F0FDF4' : marginRiskRatio >= 0.5 ? '#FFFBEB' : '#FFF1F1' }}>
                              <div className="font-semibold mb-1" style={{ color: marginRatio === null ? '#9CA3AF' : marginRiskRatio >= 1 ? '#16A34A' : marginRiskRatio >= 0.5 ? '#D97706' : '#DC2626' }}>③ 风险评估</div>
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5"><span style={{ color: '#16A34A' }}>≥ 100%</span><span>担保充足，风险可控</span></div>
                                <div className="flex items-center gap-1.5"><span style={{ color: '#D97706' }}>50% ~ 100%</span><span>担保偏低，建议补充</span></div>
                                <div className="flex items-center gap-1.5"><span style={{ color: '#DC2626' }}>&lt; 50%</span><span>担保严重不足，高风险</span></div>
                              </div>
                              <div className="mt-2 font-semibold" style={{ color: marginRatio === null ? '#9CA3AF' : marginRiskRatio >= 1 ? '#16A34A' : marginRiskRatio >= 0.5 ? '#D97706' : '#DC2626' }}>
                                当前状态：{marginRatio === null ? '等待37号比例数据' : marginRiskRatio >= 1 ? '担保充足' : marginRiskRatio >= 0.5 ? '担保偏低，建议补充' : '担保严重不足，高风险'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
              </>
            )}</FunderFieldSlot>
          </div>

            {/* 右栏下半段：管理员可把字段移到 Greeks 上方，与上半段之间固定一条分隔线 */}
            {(shouldShowOptionGreeks || fieldLayout.lower.length > 0) && (
              <div className="mt-2 mb-1 h-px shrink-0" style={{ backgroundColor: '#E8EFFF' }} />
            )}
            <div ref={setLayoutLowerEl} className="flex flex-col gap-0.5 text-xs" />
            {/* 期权 Greeks 面板 */}
            {shouldShowOptionGreeks && historicalGreeksMissing && (
              <details className="text-xs text-gray-400">
                <summary className="cursor-pointer">历史 Greeks 未保存</summary>
                <p className="mt-1 leading-5">结算时未保存有效 Greeks；不使用当前行情补历史。合约价与原币登记金额分别保留。</p>
              </details>
            )}
            {shouldShowOptionGreeks && !historicalGreeksMissing && (
              <div className="pt-1 text-xs">
                <div className="h-4 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: '#7C3AED' }}>
                    Greeks
                    <QuoteRefreshDot refreshKey={greeksResult.refreshKey} enabled={!isSettlementFinal} />
                  </span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {greeksResult.loading && !greeksResult.data && <div className="text-xs text-gray-400">加载中...</div>}
                  {greeksResult.error && !greeksResult.data && <div className="text-xs" style={{ color: '#DC2626' }}>获取失败: {greeksResult.error}</div>}
                  {(() => {
                    const d = optionGreeksData;
                    if (!d) return null;
                    const hasData = hasValidFunderHistoricalGreeks(d) || readFunderHistoricalNumber(d.markPrice) !== null;
                    const fmtN = (v: any, dp = 4) => { const number = readFunderHistoricalNumber(v); return number !== null ? number.toFixed(dp) : '---'; };
                    if (!hasData) return (
                      <div className="text-xs" style={{ color: '#9CA3AF' }}>
                        {d.instrumentName ? `合约 ${d.instrumentName} 暂无行情数据` : '暂无数据'}
                        {d.error && <span className="ml-1" style={{ color: '#DC2626' }}>({d.error})</span>}
                      </div>
                    );
                    return (
                      <>
                        {d.instrumentName && (
                          <div className="text-[10px] mb-0.5" style={{ color: '#9CA3AF' }}>
                            {d.instrumentName}
                          </div>
                        )}
                        <div className="flex items-center justify-between"><span className="text-gray-400">Delta</span><span className="font-medium" style={{ color: '#4B5563' }}>{fmtN(d.delta)}</span></div>
                        <div className="flex items-center justify-between"><span className="text-gray-400">Gamma</span><span className="font-medium" style={{ color: '#4B5563' }}>{fmtN(d.gamma)}</span></div>
                        <div className="flex items-center justify-between"><span className="text-gray-400">Vega</span><span className="font-medium" style={{ color: '#4B5563' }}>{fmtN(d.vega)}</span></div>
                        <div className="flex items-center justify-between"><span className="text-gray-400">Theta</span><span className="font-medium" style={{ color: '#4B5563' }}>{fmtN(d.theta)}</span></div>
                        {readFunderHistoricalNumber(d.iv) !== null && <div className="flex items-center justify-between"><span className="text-gray-400">IV</span><span className="font-medium" style={{ color: '#4B5563' }}>{formatFxEstimate((Number(d.iv) * 100), 'toFixed', 1)}%</span></div>}
                      </>
                    );
                  })()}
                </div>
              </div>
            )}
        </div>
      </div></FunderFieldSlotContext.Provider>
      {Number(ledgerId) === 52 && order.asset_type === 'crypto' && (previewMode || jointSegmentMode || cardNearViewport) && (
        <div className="border-t border-gray-100 px-4 py-2.5">
          <FunderOnchainProofView
            ledgerId={52}
            orderId={Number(order.id)}
            segmentId={order.joint_segment_id || '__primary__'}
            compact
            wide
            draftConfig={onchainProofDraft}
          />
        </div>
      )}

      {/* 内部备注 */}
      {order.admin_note && (
        <div className="px-4 pb-2 text-xs text-gray-400 border-t border-gray-100 pt-2">
          内部备注：{order.admin_note}
        </div>
      )}

      {/* 参与方面板 */}
      {$showParticipantsPanel === order.id && (
        <div className="px-4 pt-3 pb-3 border-t border-green-100">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-semibold text-green-700 flex items-center gap-1">
              <Users2 className="w-3.5 h-3.5" />
              多视角订单参与方
            </div>
            {$participantsEditMode ? (
              <div className="flex gap-1">
                {$roleOptions.map(r => (
                  <button
                    key={r.value}
                    onClick={() => $handleAddParticipant(r.value)}
                    className="px-2 py-0.5 text-xs rounded-full font-medium border"
                    style={{ borderColor: r.color, color: r.color, backgroundColor: `${r.color}10` }}
                  >
                    +{r.label}
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => $setParticipantsEditMode(true)}
                className="px-2.5 py-0.5 text-xs rounded-full font-medium border flex items-center gap-1"
                style={{ borderColor: '#059669', color: '#059669', backgroundColor: '#ECFDF5' }}
              >
                <Pencil className="w-3 h-3" />编辑
              </button>
            )}
          </div>
          {$participantsLoading ? (
            <div className="text-center py-3 text-xs text-gray-400">加载中...</div>
          ) : !$participantsEditMode ? (
            /* 只读态：展示已保存的参与方（成员、角色、利率%、收/付） */
            $participantsList.length === 0 ? (
              <div className="text-center py-3 text-xs text-gray-400 bg-gray-50 rounded-xl">暂无参与方配置</div>
            ) : (
              <div className="space-y-2">
                {$participantsList.map((p, idx) => {
                  const roleOpt = $roleOptions.find(r => r.value === p.role);
                  const rateNum = parseFloat(p.rate || '');
                  const hasRate = isFinite(rateNum);
                  const isNeg = hasRate && rateNum < 0;
                  const absVal = hasRate ? Math.abs(rateNum) : null;
                  return (
                    <div key={idx} className="bg-white border border-gray-100 rounded-xl px-3 py-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: roleOpt?.color || '#6B7280' }} />
                        <span className="text-xs font-medium text-gray-700 truncate">{p.displayName || `用户${p.userId}`}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0" style={{ backgroundColor: `${roleOpt?.color}18`, color: roleOpt?.color }}>{roleOpt?.label || p.role}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasRate ? (
                          <>
                            <span className="text-xs font-semibold tabular-nums" style={{ color: isNeg ? '#059669' : '#DC2626' }}>{absVal}%</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold" style={isNeg ? { backgroundColor: '#ECFDF5', color: '#059669' } : { backgroundColor: '#FEF2F2', color: '#DC2626' }}>{isNeg ? '付' : '收'}</span>
                          </>
                        ) : (
                          <span className="text-[10px] text-gray-400">未设利率</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : $participantsList.length === 0 ? (
            <div className="text-center py-3 text-xs text-gray-400 bg-gray-50 rounded-xl">
              暂无参与方配置，点击上方按钮添加
            </div>
          ) : (
            <div className="space-y-2">
              {$participantsList.map((p, idx) => {
                const roleOpt = $roleOptions.find(r => r.value === p.role)!;
                const rateNum = parseFloat(p.rate || '');
                const isNeg = isFinite(rateNum) && rateNum < 0;
                const absVal = isFinite(rateNum) ? Math.abs(rateNum) : '';
                const setRate = (nextAbs: string, neg: boolean) => {
                  const v = nextAbs.toString().trim();
                  if (v === '') {
                    $setParticipantsList(list => list.map((item, i) => i === idx ? { ...item, rate: '' } : item));
                    return;
                  }
                  const num = Math.abs(parseFloat(v) || 0);
                  const signed = neg ? -num : num;
                  $setParticipantsList(list => list.map((item, i) => i === idx ? { ...item, rate: String(signed) } : item));
                };
                return (
                  <div key={idx} className="bg-gray-50 rounded-xl px-2 py-1.5 flex items-center gap-1.5">
                    {/* 角色小点 */}
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: roleOpt?.color || '#6B7280' }} title={roleOpt?.label || p.role} />
                    {/* 成员选择 */}
                    <select
                      value={p.userId}
                      onChange={e => {
                        const uid = Number(e.target.value);
                        const member = $ledgerMembers.find(m => m.userId === uid);
                        $setParticipantsList(list => list.map((item, i) => i === idx ? { ...item, userId: uid, displayName: member?.displayName || '' } : item));
                      }}
                      className="min-w-0 flex-1 px-1.5 py-1 text-xs border border-gray-200 rounded-md bg-white"
                    >
                      <option value={0}>选成员</option>
                      {$ledgerMembers.map(m => (
                        <option key={m.userId} value={m.userId}>{m.displayName}</option>
                      ))}
                    </select>
                    {/* 利率输入 */}
                    <div className="flex items-center w-16 shrink-0 px-1.5 py-1 border border-gray-200 rounded-md bg-white">
                      <input
                        type="number"
                        step="0.01"
                        value={absVal}
                        onChange={e => setRate(e.target.value, isNeg)}
                        placeholder="利率"
                        className="w-full min-w-0 text-xs outline-none bg-transparent"
                      />
                      <span className="text-[10px] text-gray-400 shrink-0">%</span>
                    </div>
                    {/* 收/付息切换 */}
                    <button
                      type="button"
                      onClick={() => setRate(String(absVal || ''), false)}
                      className="px-1.5 py-1 rounded-md text-[11px] font-semibold border shrink-0"
                      style={!isNeg ? { backgroundColor: '#FEF2F2', color: '#DC2626', borderColor: '#FCA5A5' } : { backgroundColor: '#fff', color: '#9CA3AF', borderColor: '#E5E7EB' }}
                    >收</button>
                    <button
                      type="button"
                      onClick={() => setRate(String(absVal || ''), true)}
                      className="px-1.5 py-1 rounded-md text-[11px] font-semibold border shrink-0"
                      style={isNeg ? { backgroundColor: '#ECFDF5', color: '#059669', borderColor: '#6EE7B7' } : { backgroundColor: '#fff', color: '#9CA3AF', borderColor: '#E5E7EB' }}
                    >付</button>
                    {/* 删除 */}
                    <button
                      onClick={() => $setParticipantsList(list => list.filter((_, i) => i !== idx))}
                      className="p-0.5 text-gray-300 hover:text-red-400 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {$participantsEditMode && (
            <button
              onClick={() => $handleSaveParticipants(order.id)}
              disabled={$saveParticipantsMutation.isPending}
              className="mt-3 w-full py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #059669, #10B981)' }}
            >
              {$saveParticipantsMutation.isPending ? '保存中...' : '保存参与方配置'}
            </button>
          )}
        </div>
      )}

      </div>}

      {shouldRenderJointSegmentDetails && !jointSegmentMode && jointInternalSelectedMemberIds.length > 0 && (
        <div className="mx-4 mt-3 rounded-xl border px-3 py-2.5" style={{ borderColor: '#C7D2FE', background: '#EEF2FF' }}>
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold" style={{ color: '#4338CA' }}>联合内部共享担保</div>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold" style={{ color: '#6366F1' }}>{jointInternalSelectedMemberIds.length} 段参加</span>
          </div>
          {jointInternalSharedMemberIds.length > 0 ? <>
            <div className="mt-1.5 flex items-baseline justify-between gap-3 text-xs">
              <span style={{ color: '#6366F1' }}>手工担保池（仅计一次）</span>
              <span className="font-semibold tabular-nums" style={{ color: '#312E81' }}>{jointInternalPoolCollateralValueU === null ? '计算中…' : `${formatFxEstimate(jointInternalPoolCollateralValueU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U`}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-3 text-xs">
              <span style={{ color: '#6366F1' }}>合并担保余量</span>
              <span className="font-semibold tabular-nums" style={{ color: jointInternalPoolRemainingU === null ? '#6B7280' : jointInternalPoolRemainingU >= 0 ? '#15803D' : '#DC2626' }}>{jointInternalPoolRemainingU === null ? '计算中…' : `${jointInternalPoolRemainingU >= 0 ? '+' : ''}${formatFxEstimate(jointInternalPoolRemainingU, 'toLocaleString', undefined, { maximumFractionDigits: 2 })} U`}</span>
            </div>
            <p className="mt-1.5 text-[10px] leading-4" style={{ color: '#6366F1' }}>仅合并本订单、当前拥有者明确勾选且非持仓全额的段；手工与已归属的钱包冻结均只计一次，37号引用不进入本池。</p>
          </> : <p className="mt-1.5 text-[10px] leading-4" style={{ color: '#6366F1' }}>已参加的段均为“持仓全额”，每段仅按自身市值与利息独立计算，不建立合并担保池。</p>}
        </div>
      )}

        {/* 第二段嵌入同一张订单卡片：共用页眉、结清状态与页尾备注，仅主体数据分段展示。 */}
    {shouldRenderJointSegmentDetails && jointSegmentDisplayEntries.filter((entry) => !entry.isPrimary).map((entry) => {
      const segment = entry.segment;
      if (!segment) return null;
      const segmentId = entry.id;
      const displaySegmentNumber = entry.displayIndex + 1;
      // 浮动预览中只完整展示当前编辑段；其他段由上方小切换条代表，避免多段订单撑满手机屏幕。
      if (isPreviewSegmentAccordion && previewFocusedSegmentId !== segmentId) return null;
      // 历史子段没有 asset_type 时才兼容展示第一段；显式的新子段绝不再继承其类型或期权参数。
      const segmentHasExplicitAssetType = ['stock', 'crypto', 'crypto_option'].includes(String(segment.asset_type));
      const segmentAssetType = segmentHasExplicitAssetType ? segment.asset_type : order.asset_type;
      const segmentCoin = segmentHasExplicitAssetType
        ? (segment.asset_type === 'stock' ? 'CNY' : (segment.coin || order.coin))
        : order.coin;
      let parentDisplayConfig: Record<string, any> = {};
      let segmentDisplayConfig: Record<string, any> = {};
      try { parentDisplayConfig = typeof (order as any).display_config === 'string' ? JSON.parse((order as any).display_config) : ((order as any).display_config || {}); } catch {}
      try { segmentDisplayConfig = typeof segment.display_config === 'string' ? JSON.parse(segment.display_config) : (segment.display_config || {}); } catch {}
      const segmentSelectedCrossOrderCollateral = segment.collateral_share_mode === 'self';
      const segmentWalletContributors = (Array.isArray((order as any).wallet_collateral_contributors)
        ? (order as any).wallet_collateral_contributors
        : [])
        .filter((contributor: any) => Number(contributor?.userId) === Number(_jointSegmentScopeUserId))
        .map((contributor: any) => ({
          ...contributor,
          assets: (Array.isArray(contributor?.assets) ? contributor.assets : [])
            .filter((asset: any) => String(asset?.jointSegmentId || '__primary__') === segmentId),
        }))
        .filter((contributor: any) => contributor.assets.length > 0);
      const segmentOrder = {
        ...order,
        ...segment,
        // 每一段仍属于同一张订单，但有自己的结清状态、结算日和冻结行情。
        id: order.id,
        status: segment.status || order.status,
        settled_at: segment.settled_at || order.settled_at,
        interest_end_date: segment.interest_end_date || order.interest_end_date,
        settlement_snapshot: segment.settlement_snapshot || null,
        asset_type: segmentAssetType,
        coin: segmentCoin,
        option_info: segmentAssetType === 'crypto_option'
          ? (segmentHasExplicitAssetType ? (segment.option_info || null) : order.option_info)
          : null,
        trade_direction: segmentAssetType === 'crypto'
          ? (segmentHasExplicitAssetType ? (segment.trade_direction || null) : order.trade_direction)
          : null,
        // 后续段是关联组内的独立订单，优先显示并参与共享池匹配其自身的订单号。
        order_no: String(segment.order_no || '').trim() || order.order_no,
        // 每个联合子段只显示自己的结息记录，不能继承主段或其它段的已结利息。
        paidTotal: (order as any).joint_segment_paid_totals?.[segmentId] || null,
        joint_order_segments: [],
        // 每段担保物始终独立，参加共享后由跨订单共享池统一汇总，绝不在当前联合订单内合并。
        collateral_assets: (Array.isArray(segment.collateral_assets) ? segment.collateral_assets : []).length > 0
          ? JSON.stringify(segment.collateral_assets)
          : null,
        // 仅附加当前拥有者在本段实际冻结的资产，绝不继承其他段或其他拥有者的钱包冻结。
        wallet_collateral_contributors: Array.isArray(order.wallet_collateral_contributors) ? segmentWalletContributors : undefined,
        collateral_source: null,
        collateral_share_mode: segmentSelectedCrossOrderCollateral ? 'self' : 'none',
        principal_lent_out: segment.principal_lent_out ? 1 : 0,
        joint_segment_id: segmentId,
        joint_segment_owner_user_id: Number(segment.owner_user_id || _jointSegmentScopeUserId || 0),
        public_note: null,
        admin_note: null,
        personal_header_label: String((order as any).participant_name || (order as any).owner_label || '个人订单'),
        display_config: JSON.stringify({
          ...parentDisplayConfig,
          ...segmentDisplayConfig,
          // 子段不重复引用主订单的37号数据；段级共享担保已经在上方局部汇总。
          marginRate: false,
        }),
      };
      return (
        <div
          key={`joint-segment-${order.id}-${segmentId}`}
          className="w-full"
          style={{ order: displaySegmentNumber, background: String(segment.status || '').toLowerCase() === 'settled' ? '#FFF7F7' : (isParticipantVisual ? '#F0FDF4' : '#ffffff') }}
        >
          <div className="relative mx-4 flex h-6 items-center justify-center">
            <div className="absolute inset-x-0 border-t border-dashed" style={{ borderColor: '#C7D2E6' }} />
            <span
              className="relative z-10 inline-flex h-5 w-5 items-center justify-center rounded-full border"
              style={{ backgroundColor: isParticipantVisual ? '#F0FDF4' : '#ffffff', borderColor: '#9FB0D8', color: '#526A9D' }}
              title="订单分段连接"
            >
              <Link2 size={12} strokeWidth={2.2} aria-hidden="true" />
            </span>
          </div>
          <FunderOrderCard
            order={segmentOrder}
            // 子段自行判断是否已结清；第一段已冻结时，其他仍持有的段必须继续读取实时行情。
            livePrices={sourceLivePrices}
            priceDirection={priceDirection}
            currentUser={currentUser}
            isAdmin={isAdmin}
            membersData={membersData}
            ledgerId={ledgerId}
            previewMode={previewMode}
            jointSegmentMode={true}
            jointInternalRiskSegmentId={segmentId}
          />
        </div>
      );
    })}
      </div>

      {/* 底部操作栏：仅管理员可见 */}
      {!previewMode && !jointSegmentMode && isAdmin && (
        <div data-card-export-hide="true" className="flex items-center gap-1.5 px-4 py-2.5 border-t overflow-x-auto" style={{ borderColor: '#F3F4F6', backgroundColor: '#FAFBFF', flexWrap: 'nowrap' }}>
          {!isInvited && <button
            onClick={() => handleOpenEdit && handleOpenEdit(order, 'participants')}
            className="px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }}
          >
            {participantCount > 0 ? `拥有者/参与者 ${participantCount}` : '添加拥有者/参与者'}
          </button>}
          <button
            type="button"
            disabled={hasExternalPaidInterest}
            onClick={() => {
              const isOpening = $showPaymentPanel !== order.id;
              $setShowPaymentPanel(isOpening ? order.id : null);
              $setPaymentForm(() => ({ amount: '', currency: rateCur === 'CNY' ? 'CNY' : 'U', exchangeRate: (finitePositive(cnyRate) !== null ? String(cnyRate) : ''), payDate: new Date().toISOString().slice(0, 10), note: '' }));
              if (isOpening) {
                // 初始化利息约等于配置
                try {
                  const rawDC = order.display_config;
                  const parsedDC = rawDC ? (typeof rawDC === 'string' ? JSON.parse(rawDC) : rawDC) : {};
                  setInterestApproxConfig({ approxInterest: parsedDC.approxInterest ?? 'U', approxPaid: parsedDC.approxPaid ?? 'U' });
                } catch { setInterestApproxConfig({ approxInterest: 'U', approxPaid: 'U' }); }
              }
            }}
            title={hasExternalPaidInterest ? '已引用37号账本已结利息，不能手工记录结息' : '记录手工结息'}
            className="px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed"
            style={hasExternalPaidInterest ? { backgroundColor: '#E5E7EB', color: '#9CA3AF' } : { backgroundColor: $showPaymentPanel === order.id ? '#1A2340' : '#EDEEF5', color: $showPaymentPanel === order.id ? '#fff' : '#4B5563' }}
          >
            {hasExternalPaidInterest ? '37号已结已引用' : ($showPaymentPanel === order.id ? '收起' : '记录结息')}
          </button>
          {!isInvited && <button
            onClick={handleOpenCollateralPanel}
            className="px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            style={{ backgroundColor: showCollateralPanel ? '#1A2340' : '#EDEEF5', color: showCollateralPanel ? '#fff' : '#4B5563' }}
          >
            {showCollateralPanel ? '收起' : '担保'}
          </button>}
          <div className="flex-1" />
          <button
            onClick={() => $handleOpenEdit(order)}
            className="px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }}
          >
            编辑
          </button>
          {!isSettled && (
            <button
              onClick={requestSettleConfirmation}
              className="px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
              style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }}
            >
              结清
            </button>
          )}
          {!isInvited && <button
            onClick={() => {
              if (handleDelete !== undefined) {
                $handleDelete(order.id);
                return;
              }
              if (!window.confirm('确认删除这张订单？')) return;
              if (!window.confirm('再次确认：订单将移入回收站，可随时恢复。确定删除？')) return;
              $handleDelete(order.id);
            }}
            className="px-2.5 py-1.5 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            style={{ backgroundColor: '#EDEEF5', color: '#4B5563' }}
          >
            删除
          </button>}
        </div>
      )}


      {/* 担保物快捷编辑面板 */}
      {!previewMode && !jointSegmentMode && !isInvited && isAdmin && showCollateralPanel && (
        <div className="px-4 pt-3 pb-4 border-t space-y-2" style={{ borderColor: '#E5E7EB', backgroundColor: '#FAFBFF' }}>
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="text-xs font-medium" style={{ color: '#1A2340' }}>担保编辑</div>
            <div className="text-[10px] text-gray-400">保存后与完整订单编辑同步</div>
          </div>
          {jointOrderSegments.length > 0 && (
            <div className="mb-2 rounded-lg border border-blue-100 bg-white px-2.5 py-2">
              <div className="mb-1.5 text-[11px] text-gray-500">担保归属</div>
              <div className="flex flex-wrap gap-1.5">
                {jointSegmentDisplayEntries.map((entry) => {
                  const active = entry.isPrimary ? !selectedJointCollateralSegmentId : selectedJointCollateralSegmentId === entry.id;
                  return <button key={entry.id} type="button" onClick={() => selectJointCollateralSegment(entry.isPrimary ? '' : entry.id)} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${active ? (entry.isPrimary ? 'border-blue-500 bg-blue-500 text-white' : 'border-indigo-500 bg-indigo-500 text-white') : 'border-gray-200 bg-white text-gray-600'}`}>第 {entry.displayIndex + 1} 段{entry.isPrimary ? '（订单主体）' : ''}</button>;
                })}
              </div>
            </div>
          )}
          {/* 与完整订单编辑相同的担保字段可见性。历史订单未配置时默认显示，避免快捷保存误隐藏。 */}
          <div className="rounded-xl border border-blue-100 bg-white px-3 py-2.5 space-y-2">
            <div className="text-xs font-medium text-blue-600">担保项目显示</div>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                { key: 'collateralCoin', label: '担保货币' },
                { key: 'collateralValue', label: isStockOrder && !hasExternalCollateral ? '担保价值' : '担保总值' },
                { key: 'collateral', label: '担保缺口' },
                { key: 'marginRate', label: '保证金率' },
              ] as { key: keyof typeof collateralVisibility; label: string }[]).map(({ key, label }) => {
                const active = collateralVisibility[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCollateralVisibility(prev => ({ ...prev, [key]: !prev[key] }))}
                    className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-xs transition-colors ${active ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-gray-200 bg-gray-50 text-gray-400'}`}
                  >
                    <span>{label}</span><span className="text-[10px] font-semibold">{active ? '显示' : '隐藏'}</span>
                  </button>
                );
              })}
            </div>
            {collateralVisibility.marginRate && (
              <div className="flex items-center gap-2 border-t border-gray-100 pt-2">
                <span className="shrink-0 text-[11px] text-gray-500">保证金率低于</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="200"
                  value={collateralMarginAlertThreshold}
                  onChange={e => setCollateralMarginAlertThreshold(e.target.value)}
                  placeholder="不预警"
                  className="min-w-0 flex-1 rounded-lg border border-gray-200 px-2 py-1.5 text-xs outline-none focus:border-blue-400"
                />
                <span className="shrink-0 text-[11px] text-gray-500">% 时预警</span>
              </div>
            )}
          </div>
          {ledgerId === 52 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="text-xs font-semibold text-slate-600">当前担保汇总（两类担保均计入总值）</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {collateralEditItems.filter((asset) => asset.coin && asset.qty !== '').map((asset, index) => (
                  <span key={`quick-manual-${index}`} className="rounded-md bg-blue-100 px-2 py-1 text-[11px] font-medium text-blue-700">手工 · {asset.qty} {asset.coin}</span>
                ))}
                {walletCollateralEditItems.filter((asset) => asset.coin && asset.qty !== '').map((asset, index) => (
                  <span key={`quick-wallet-${index}`} className="rounded-md bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-800">{isSettlementFinal ? '原登记钱包担保' : '钱包冻结'} · {asset.qty} {asset.coin}</span>
                ))}
                {collateralEditItems.filter((asset) => asset.coin && asset.qty !== '').length === 0 && walletCollateralEditItems.filter((asset) => asset.coin && asset.qty !== '').length === 0 && (
                  <span className="text-[11px] text-slate-400">暂无担保物</span>
                )}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 px-0.5">
            <div className="h-px flex-1 bg-blue-100" />
            <span className="text-[11px] font-semibold text-blue-700">手工担保物</span>
            <div className="h-px flex-1 bg-blue-100" />
          </div>
          {ledgerId === 52 && <div className="rounded-lg bg-blue-50 px-2.5 py-2 text-[11px] leading-4 text-blue-700">本区仅管理手工条目；删除或保存不会解除下方的钱包冻结资产。</div>}
          {collateralEditItems.map((item, idx) => (
            <div key={idx} className="rounded-xl border border-gray-200 bg-white p-2.5 space-y-1.5">
              <div className="flex gap-2 items-center">
                <select
                  value={item.coin}
                  onChange={e => setCollateralEditItems(prev => prev.map((a, i) => i === idx ? { ...a, coin: e.target.value } : a))}
                  className="px-2 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-200 appearance-none"
                  style={{ width: '44%', backgroundColor: '#fff', color: (COIN_COLORS as any)[item.coin] || '#1A2340' }}
                >
                  {['CNY', ...COIN_OPTIONS.filter(c => c !== 'CNY')].map(c => (
                    <option key={c} value={c}>{c === 'CNY' ? '元(CNY)' : c}</option>
                  ))}
                </select>
                <input
                  type="number"
                  inputMode="decimal"
                  value={item.qty}
                  onChange={e => setCollateralEditItems(prev => prev.map((a, i) => i === idx ? { ...a, qty: e.target.value } : a))}
                  className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-blue-200"
                  placeholder="数量"
                />
                <button
                  type="button"
                  onClick={() => setCollateralEditItems(prev => prev.filter((_, i) => i !== idx))}
                  className="w-6 h-6 flex items-center justify-center rounded-full bg-red-50 text-red-400 text-sm shrink-0"
                >×</button>
              </div>
              <input
                type="text"
                value={item.note || ''}
                onChange={e => setCollateralEditItems(prev => prev.map((a, i) => i === idx ? { ...a, note: e.target.value } : a))}
                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-blue-200"
                placeholder="备注（选填）"
              />
              {/* 每条担保独立的约等于显示控制 */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-400 shrink-0">约等于：</span>
                {(['hidden', 'U', 'CNY'] as const).map(opt => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setCollateralItemApprox(prev => ({ ...prev, [String(idx)]: opt }));
                      if (opt !== 'hidden') setCollateralVisibility(prev => ({ ...prev, collateralCoin: true }));
                    }}
                    className="flex-1 py-1 text-xs rounded-lg border transition-colors"
                    style={{
                      backgroundColor: (collateralItemApprox[String(idx)] ?? 'U') === opt ? '#3B82F6' : '#fff',
                      color: (collateralItemApprox[String(idx)] ?? 'U') === opt ? '#fff' : '#6B7280',
                      borderColor: (collateralItemApprox[String(idx)] ?? 'U') === opt ? '#3B82F6' : '#E5E7EB'
                    }}
                  >{opt === 'hidden' ? '不显示' : opt === 'U' ? '≈ u' : '≈ 元'}</button>
                ))}
              </div>
            </div>
          ))}
          {/* 担保价值 / 担保总值显示控制：与完整编辑中的不同资产类型规则一致。 */}
          <div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 space-y-2">
            {isStockOrder && hasExternalCollateral ? (
              <>
                <div className="text-xs text-gray-500">37号担保展示</div>
                <div className="flex gap-2">
                  {(['CRYPTO', 'U', 'CNY'] as const).map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setQuickExternalCollateralValueDisplay(opt)}
                      className="flex-1 py-1 text-xs rounded-lg border transition-colors"
                      style={{
                        backgroundColor: quickExternalCollateralValueDisplay === opt ? '#3B82F6' : '#fff',
                        color: quickExternalCollateralValueDisplay === opt ? '#fff' : '#6B7280',
                        borderColor: quickExternalCollateralValueDisplay === opt ? '#3B82F6' : '#E5E7EB',
                      }}
                    >{opt === 'CRYPTO' ? '明细' : opt === 'U' ? '≈ u' : '≈ 元'}</button>
                  ))}
                </div>
                <div className="text-[10px] leading-4 text-gray-400">明细按37号担保物的原始币种或资产逐项列出。</div>
              </>
            ) : isStockOrder ? (
              <>
                <div className="text-xs text-gray-500">担保价值约等于</div>
                <div className="flex gap-2">
                  {(['hidden', 'U', 'CNY'] as const).map(opt => {
                    const selected = !collateralVisibility.collateralValue ? 'hidden' : quickStockManualCollateralValueDisplay;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          if (opt === 'hidden') setCollateralVisibility(prev => ({ ...prev, collateralValue: false }));
                          else {
                            setQuickStockManualCollateralValueDisplay(opt);
                            setCollateralVisibility(prev => ({ ...prev, collateralValue: true }));
                          }
                        }}
                        className="flex-1 py-1 text-xs rounded-lg border transition-colors"
                        style={{
                          backgroundColor: selected === opt ? '#3B82F6' : '#fff',
                          color: selected === opt ? '#fff' : '#6B7280',
                          borderColor: selected === opt ? '#3B82F6' : '#E5E7EB',
                        }}
                      >{opt === 'hidden' ? '不显示' : opt === 'U' ? '≈ u' : '≈ 元'}</button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="text-xs text-gray-500">担保总值约等于</div>
                <div className="flex gap-2">
                  {(['hidden', 'U', 'CNY'] as const).map(opt => {
                    const selected = !collateralVisibility.collateralValue ? 'hidden' : collateralTotalApprox;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setCollateralTotalApprox(opt);
                          setCollateralVisibility(prev => ({ ...prev, collateralValue: opt !== 'hidden' }));
                        }}
                        className="flex-1 py-1 text-xs rounded-lg border transition-colors"
                        style={{
                          backgroundColor: selected === opt ? '#3B82F6' : '#fff',
                          color: selected === opt ? '#fff' : '#6B7280',
                          borderColor: selected === opt ? '#3B82F6' : '#E5E7EB',
                        }}
                      >{opt === 'hidden' ? '不显示' : opt === 'U' ? '≈ u' : '≈ 元'}</button>
                    );
                  })}
                </div>
              </>
            )}
            <>
              <div className="border-t border-gray-100 pt-2 text-xs text-gray-500">担保缺口约等于</div>
              <div className="flex gap-2">
                {(['hidden', 'U', 'CNY'] as const).map(opt => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setQuickCollateralGapApprox(opt);
                      setCollateralVisibility(prev => ({ ...prev, collateral: true }));
                    }}
                    className="flex-1 py-1 text-xs rounded-lg border transition-colors"
                    style={{
                      backgroundColor: quickCollateralGapApprox === opt ? '#3B82F6' : '#fff',
                      color: quickCollateralGapApprox === opt ? '#fff' : '#6B7280',
                      borderColor: quickCollateralGapApprox === opt ? '#3B82F6' : '#E5E7EB',
                    }}
                  >{opt === 'hidden' ? '不显示' : opt === 'U' ? '≈ u' : '≈ 元'}</button>
                ))}
              </div>
              <div className="text-[10px] text-gray-400">主值固定：股票为元，数字币与期权为 U。</div>
            </>
          </div>
          <button
            type="button"
            onClick={() => setCollateralEditItems(prev => [...prev, { coin: 'BTC', qty: '', note: '' }])}
            className="w-full py-2 rounded-xl border border-dashed border-blue-300 text-xs text-blue-500 font-medium flex items-center justify-center gap-1"
          ><span className="text-sm leading-none">+</span> 添加担保</button>
          {ledgerId === 52 && (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div>
                <div className="text-sm font-semibold text-amber-800">钱包担保物（可与手工担保并行）</div>
                <p className="mt-1 text-[11px] leading-4 text-amber-700">从订单拥有者的钱包冻结数字资产作为担保。总持币不变，但冻结部分不能提现、转账或再次担保；订单结清或移入回收站时自动恢复。此处移除只会解除钱包冻结，不影响上方手工担保。</p>
              </div>
              {quickWalletCollateralUserId <= 0 ? (
                <div className="rounded-lg border border-amber-200 bg-white px-3 py-3 text-center text-xs text-amber-700">未识别订单拥有者，暂不能读取钱包资产。</div>
              ) : quickWalletCollateralBalancesQuery.isLoading ? (
                <div className="rounded-lg bg-white px-3 py-4 text-center text-xs text-gray-400">正在读取钱包可用余额…</div>
              ) : quickWalletCollateralBalancesQuery.isError ? (
                <div className="rounded-lg border border-red-200 bg-white px-3 py-3 text-center text-xs text-red-500">钱包资产读取失败，请刷新后重试。</div>
              ) : selectFunderWalletCollateralDisplay(order, []).state !== 'loaded' ? (
                <div className="rounded-lg border border-amber-200 bg-white px-3 py-3 text-center text-xs text-amber-700">当前订单钱包冻结尚未确认，请更新后再保存。</div>
              ) : (quickWalletCollateralBalancesQuery.data ?? []).length === 0 ? (
                <div className="rounded-lg border border-dashed border-amber-300 bg-white px-3 py-4 text-center text-xs text-amber-700">该用户暂无可用于担保的数字资产。</div>
              ) : (
                <div className="space-y-2">
                  {(quickWalletCollateralBalancesQuery.data ?? []).map((asset: any) => {
                    const assetCode = String(asset.assetCode || '').toUpperCase();
                    const selected = walletCollateralEditItems.find((item) => item.coin === assetCode);
                    const available = Number(asset.availableBalance ?? 0);
                    const frozen = Number(asset.frozenBalance ?? 0);
                    // 仅复用本用户当前段真实已冻结量；输入草稿和其他段不能扩大上限。
                    const maximum = getWalletCollateralMaximum(asset.availableBalance, assetCode,
                      getSegmentWalletCollateralItems(selectedJointCollateralSegmentId || '__primary__', quickWalletCollateralUserId));
                    return (
                      <div key={assetCode} className="rounded-lg border border-amber-100 bg-white px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-gray-800">{assetCode}</div>
                            <div className="mt-0.5 text-[11px] text-gray-500">可用 {available.toLocaleString('zh-CN', { maximumFractionDigits: 8 })} · 已冻结 {frozen.toLocaleString('zh-CN', { maximumFractionDigits: 8 })}</div>
                          </div>
                          {selected ? (
                            <button
                              type="button"
                              onClick={() => setWalletCollateralEditItems((previous) => previous.filter((item) => item.coin !== assetCode))}
                              className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-500"
                            >移除</button>
                          ) : (
                            <button
                              type="button"
                              disabled={!quickWalletCollateralAmountsReady || maximum === null || Number(maximum) <= 0}
                              onClick={() => setWalletCollateralEditItems((previous) => [...previous, { coin: assetCode, qty: '', note: '钱包担保冻结', source: 'wallet' }])}
                              className="shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 disabled:opacity-50"
                            >选择</button>
                          )}
                        </div>
                        {selected && (
                          <div className="mt-2 flex items-center gap-2">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max={maximum ?? undefined}
                              step="0.00000001"
                              value={selected.qty}
                              onChange={(event) => setWalletCollateralEditItems((previous) => previous.map((item) => item.coin === assetCode ? { ...item, qty: event.target.value, note: '钱包担保冻结', source: 'wallet' } : item))}
                              placeholder={`最多 ${formatFxEstimate(maximum, 'toLocaleString', 'zh-CN', { maximumFractionDigits: 8 })}`}
                              className="min-w-0 flex-1 rounded-lg border border-amber-200 px-3 py-2 text-sm font-semibold outline-none focus:border-amber-500"
                            />
                            <span className="text-xs font-semibold text-amber-700">{assetCode}</span>
                            <button type="button" disabled={!quickWalletCollateralAmountsReady || maximum === null || Number(maximum) <= 0}
                              onClick={() => {
                                if (!quickWalletCollateralAmountsReady || maximum === null) return;
                                setWalletCollateralEditItems((previous) => previous.map((item) => item.coin === assetCode ? { ...item, qty: maximum, note: '钱包担保冻结', source: 'wallet' } : item));
                              }} className="text-xs font-semibold text-amber-700 disabled:opacity-50">全部</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={handleSaveWalletCollateral}
                disabled={_intSaveWalletCollateralMutation.isPending || quickWalletCollateralUserId <= 0 || !quickWalletCollateralAmountsReady}
                className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >{_intSaveWalletCollateralMutation.isPending ? '冻结保存中…' : '保存并冻结钱包担保'}</button>
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveCollateral}
            disabled={_intSaveCollateralMutation.isPending || _intSaveParticipantDisplayMutation.isPending}
            className="w-full py-2 rounded-xl text-xs font-semibold text-white transition-all disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
          >{(_intSaveCollateralMutation.isPending || _intSaveParticipantDisplayMutation.isPending) ? '保存中…' : ledgerId === 52 ? '保存手工担保与显示设置' : '保存担保'}</button>
          {/* 操作日志区 */}
          <CollateralLogSection orderId={Number(order.id)} ledgerId={ledgerId} refreshKey={_intSaveCollateralMutation.isSuccess || _intSaveParticipantDisplayMutation.isSuccess} />
        </div>
      )}


      {/* 结息面板与备注是整张订单共用的页尾；第二段不重复渲染。 */}
      {!jointSegmentMode && <div
        className={`px-4 pt-3 pb-3 border-t ${isParticipantVisual ? 'border-green-200' : 'border-blue-100'}`}
        style={{ backgroundColor: isParticipantVisual ? '#DCFCE7' : '#D0D6EE' }}
      >

        {$showPaymentPanel === order.id && !hasExternalPaidInterest && (
          <div className="bg-blue-50 rounded-xl p-3 mb-3 space-y-2">
            {jointOrderSegments.length > 0 && (
              <div>
                <div className="mb-1 text-xs text-gray-500">结息归属</div>
                <div className="flex flex-wrap gap-1.5">
                  {jointSegmentDisplayEntries.map((entry) => {
                    const active = entry.isPrimary ? !selectedJointPaymentSegmentId : selectedJointPaymentSegmentId === entry.id;
                    return <button key={entry.id} type="button" onClick={() => setSelectedJointPaymentSegmentId(entry.isPrimary ? '' : entry.id)} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${active ? (entry.isPrimary ? 'border-blue-500 bg-blue-500 text-white' : 'border-indigo-500 bg-indigo-500 text-white') : 'border-gray-200 bg-white text-gray-600'}`}>第 {entry.displayIndex + 1} 段{entry.isPrimary ? '（订单主体）' : ''}</button>;
                  })}
                </div>
              </div>
            )}
            <div className="flex gap-2 mb-1">
              <span className="text-xs text-gray-500 self-center">结息币种：</span>
              <button
                onClick={() => $setPaymentForm((f: any) => ({ ...f, currency: 'U', exchangeRate: (finitePositive(cnyRate) !== null ? String(cnyRate) : '') }))}
                className="px-3 py-1 rounded-full text-xs font-medium border transition-all"
                style={{ backgroundColor: $paymentForm.currency === 'U' ? '#1A2340' : '#fff', color: $paymentForm.currency === 'U' ? '#fff' : '#6B7280', borderColor: $paymentForm.currency === 'U' ? '#1A2340' : '#D1D5DB' }}
              >U</button>
              <button
                onClick={() => $setPaymentForm((f: any) => ({ ...f, currency: 'CNY', exchangeRate: (finitePositive(cnyRate) !== null ? String(cnyRate) : '') }))}
                className="px-3 py-1 rounded-full text-xs font-medium border transition-all"
                style={{ backgroundColor: $paymentForm.currency === 'CNY' ? '#1A2340' : '#fff', color: $paymentForm.currency === 'CNY' ? '#fff' : '#6B7280', borderColor: $paymentForm.currency === 'CNY' ? '#1A2340' : '#D1D5DB' }}
              >元</button>
              {$paymentForm.currency === 'CNY' && cnyRate && (
                <span className="text-[10px] self-center" style={{ color: '#94a3b8' }}>汇率 {formatFxEstimate(cnyRate, 'toFixed', 4)}</span>
              )}
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结息金额 ({$paymentForm.currency === 'CNY' ? '元' : 'u'})</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={$paymentForm.amount}
                  onChange={e => $setPaymentForm((f: any) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                  placeholder="如：500"
                  style={{ display: 'block', boxSizing: 'border-box' }}
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">结息日期</label>
                <div className="relative">
                  <button
                    onClick={() => $setShowPaymentDatePicker((v: boolean) => !v)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-left focus:outline-none"
                    style={{ backgroundColor: '#fff', color: $paymentForm.payDate ? '#1A2340' : '#9CA3AF', display: 'block', boxSizing: 'border-box' }}
                  >
                    {$paymentForm.payDate || '选择日期'}
                  </button>
                  {$showPaymentDatePicker && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => $setShowPaymentDatePicker(false)}>
                      <div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}>
                        <DatePicker value={$paymentForm.payDate} onChange={v => { $setPaymentForm((f: any) => ({ ...f, payDate: v })); $setShowPaymentDatePicker(false); }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {/* 结算起止日期 */}
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <label className="block text-xs text-gray-500 mb-1">起算日（可选）</label>
                <div className="relative">
                  <button
                    onClick={() => setShowPeriodStartPicker(v => !v)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-left focus:outline-none"
                    style={{ backgroundColor: '#fff', color: ($paymentForm as any).periodStart ? '#1A2340' : '#9CA3AF', display: 'block', boxSizing: 'border-box' }}
                  >
                    {($paymentForm as any).periodStart || '起算日'}
                  </button>
                  {showPeriodStartPicker && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => setShowPeriodStartPicker(false)}>
                      <div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}>
                        <DatePicker value={($paymentForm as any).periodStart || ''} onChange={v => { $setPaymentForm((f: any) => ({ ...f, periodStart: v })); setShowPeriodStartPicker(false); }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <label className="block text-xs text-gray-500 mb-1">截止日（可选）</label>
                <div className="relative">
                  <button
                    onClick={() => setShowPeriodEndPicker(v => !v)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-left focus:outline-none"
                    style={{ backgroundColor: '#fff', color: ($paymentForm as any).periodEnd ? '#1A2340' : '#9CA3AF', display: 'block', boxSizing: 'border-box' }}
                  >
                    {($paymentForm as any).periodEnd || '截止日'}
                  </button>
                  {showPeriodEndPicker && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => setShowPeriodEndPicker(false)}>
                      <div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}>
                        <DatePicker value={($paymentForm as any).periodEnd || ''} onChange={v => { $setPaymentForm((f: any) => ({ ...f, periodEnd: v })); setShowPeriodEndPicker(false); }} />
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
                value={$paymentForm.note}
                onChange={e => $setPaymentForm((f: any) => ({ ...f, note: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                placeholder="结息说明"
                style={{ display: 'block', boxSizing: 'border-box' }}
              />
            </div>
            <button
              onClick={() => {
                if (!$paymentForm.amount || parseFloat($paymentForm.amount) <= 0) { toast.error('请填写结息金额'); return; }
                if (resolveUsdtCnyPaymentRate($paymentForm.exchangeRate, cnyRate) === null) { toast.error('汇率待更新，请输入有效的 USDT/CNY 汇率后付款'); return; }
                $addPaymentMutation.mutate({ ledgerId, orderId: order.id, amount: parseFloat($paymentForm.amount), currency: $paymentForm.currency || 'U', exchangeRate: resolveUsdtCnyPaymentRate($paymentForm.exchangeRate, cnyRate)!, payDate: $paymentForm.payDate || new Date().toISOString().slice(0, 10), note: $paymentForm.note || undefined, periodStart: ($paymentForm as any).periodStart || undefined, periodEnd: ($paymentForm as any).periodEnd || undefined, participantUserId: selectedJointPaymentSegmentId ? selectedJointPaymentUserId : _participantUserId, jointSegmentId: selectedJointPaymentSegmentId || undefined });
              }}
              disabled={$addPaymentMutation.isPending}
              className="w-full py-2 rounded-lg text-white text-sm font-medium disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
            >
              {$addPaymentMutation.isPending ? '提交中...' : '确认记录'}
            </button>
          </div>
        )}

        {/* 利息约等于快捷配置（结息面板展开时显示） */}
        {$showPaymentPanel === order.id && !hasExternalPaidInterest && (
          <div className="mt-2 mb-2 rounded-xl p-3 space-y-2" style={{ background: '#F0F4FF' }}>
            <div className="text-xs font-medium mb-1" style={{ color: '#3B82F6' }}>利息约等于显示</div>
            {([
              { key: 'approxInterest' as const, label: '待结利息约等于' },
              { key: 'approxPaid' as const, label: '已结利息约等于' },
            ]).map(({ key, label }) => (
              <div key={key}>
                <div className="text-xs text-gray-500 mb-1">{label}</div>
                <div className="flex gap-1.5">
                  {(['hidden', 'U', 'CNY'] as const).map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setInterestApproxConfig(c => ({ ...c, [key]: opt }))}
                      className="flex-1 py-1 text-xs rounded-lg border transition-colors"
                      style={{
                        background: interestApproxConfig[key] === opt ? '#3B82F6' : '#fff',
                        color: interestApproxConfig[key] === opt ? '#fff' : '#6B7280',
                        borderColor: interestApproxConfig[key] === opt ? '#3B82F6' : '#E5E7EB',
                      }}
                    >
                      {opt === 'hidden' ? '不显示' : opt === 'U' ? '≈ u' : '≈ 元'}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                let newDC: Record<string, any> = {};
                try { const rawDC = order.display_config; newDC = rawDC ? (typeof rawDC === 'string' ? JSON.parse(rawDC) : { ...rawDC }) : {}; } catch {}
                newDC.approxInterest = interestApproxConfig.approxInterest;
                newDC.approxPaid = interestApproxConfig.approxPaid;
                // 首位拥有者同样带有个人快照；只要当前卡片明确了 participantInfo，
                // 显示设置就只能写回该人，不能意外写到物理主订单。
                if (quickViewParticipantUserId) {
                  _intSaveParticipantDisplayMutation.mutate({
                    orderId: Number(order.id), ledgerId, userId: Number(quickViewParticipantUserId),
                    snapshot: { display_config: JSON.stringify(newDC) },
                  });
                } else {
                  _intSaveInterestApproxMutation.mutate({ id: Number(order.id), ledgerId, displayConfig: newDC });
                }
              }}
              disabled={_intSaveInterestApproxMutation.isPending || _intSaveParticipantDisplayMutation.isPending}
              className="w-full py-1.5 rounded-lg text-white text-xs font-medium disabled:opacity-50"
              style={{ background: '#3B82F6' }}
            >
              {(_intSaveInterestApproxMutation.isPending || _intSaveParticipantDisplayMutation.isPending) ? '保存中...' : '保存显示设置'}
            </button>
          </div>
        )}

        {$showPaymentPanel === order.id && !hasExternalPaidInterest && Array.isArray($interestPayments) && $interestPayments.length > 0 && (
          <div className="space-y-1.5">
            {$interestPayments.map((p: any) => (
              <div key={p.id}>
                {editPaymentId === p.id ? (
                  /* 内联编辑表单 */
                  <div className="bg-blue-50 rounded-xl p-3 space-y-2 border border-blue-100">
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="block text-xs text-gray-500 mb-1">金额</label>
                        <input type="number" value={editPaymentForm.amount} onChange={e => setEditPaymentForm(f => ({ ...f, amount: e.target.value }))} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm focus:outline-none" style={{ boxSizing: 'border-box' }} />
                      </div>
                      <div className="flex-1">
                        <label className="block text-xs text-gray-500 mb-1">币种</label>
                        <select value={editPaymentForm.currency} onChange={e => setEditPaymentForm(f => ({ ...f, currency: e.target.value as 'CNY'|'U' }))} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm focus:outline-none" style={{ boxSizing: 'border-box' }}>
                          <option value="U">u (USDT)</option>
                          <option value="CNY">元 (CNY)</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1 min-w-0">
                        <label className="block text-xs text-gray-500 mb-1">结息日期</label>
                        <div className="relative">
                          <button onClick={() => setShowEditDatePicker(v => !v)} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm text-left focus:outline-none" style={{ backgroundColor: '#fff', color: editPaymentForm.payDate ? '#1A2340' : '#9CA3AF', boxSizing: 'border-box' }}>{editPaymentForm.payDate || '选择日期'}</button>
                          {showEditDatePicker && (<div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => setShowEditDatePicker(false)}><div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}><DatePicker value={editPaymentForm.payDate} onChange={v => { setEditPaymentForm(f => ({ ...f, payDate: v })); setShowEditDatePicker(false); }} /></div></div>)}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1 min-w-0">
                        <label className="block text-xs text-gray-500 mb-1">起算日</label>
                        <div className="relative">
                          <button onClick={() => setShowEditStartPicker(v => !v)} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm text-left focus:outline-none" style={{ backgroundColor: '#fff', color: editPaymentForm.periodStart ? '#1A2340' : '#9CA3AF', boxSizing: 'border-box' }}>{editPaymentForm.periodStart || '起算日'}</button>
                          {showEditStartPicker && (<div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => setShowEditStartPicker(false)}><div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}><DatePicker value={editPaymentForm.periodStart} onChange={v => { setEditPaymentForm(f => ({ ...f, periodStart: v })); setShowEditStartPicker(false); }} /></div></div>)}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className="block text-xs text-gray-500 mb-1">截止日</label>
                        <div className="relative">
                          <button onClick={() => setShowEditEndPicker(v => !v)} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm text-left focus:outline-none" style={{ backgroundColor: '#fff', color: editPaymentForm.periodEnd ? '#1A2340' : '#9CA3AF', boxSizing: 'border-box' }}>{editPaymentForm.periodEnd || '截止日'}</button>
                          {showEditEndPicker && (<div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.3)' }} onClick={() => setShowEditEndPicker(false)}><div className="bg-white rounded-xl shadow-2xl mx-4 w-full" style={{ maxWidth: 320 }} onClick={e => e.stopPropagation()}><DatePicker value={editPaymentForm.periodEnd} onChange={v => { setEditPaymentForm(f => ({ ...f, periodEnd: v })); setShowEditEndPicker(false); }} /></div></div>)}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">备注</label>
                      <input type="text" value={editPaymentForm.note} onChange={e => setEditPaymentForm(f => ({ ...f, note: e.target.value }))} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-sm focus:outline-none" placeholder="结息说明" style={{ boxSizing: 'border-box' }} />
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setEditPaymentId(null)} className="flex-1 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-500">取消</button>
                      <button
                        onClick={() => {
                          if (!editPaymentForm.amount || parseFloat(editPaymentForm.amount) <= 0) { toast.error('请填写金额'); return; }
                          if (resolveUsdtCnyPaymentRate(editPaymentForm.exchangeRate, cnyRate) === null) { toast.error('汇率待更新，请输入有效的 USDT/CNY 汇率后保存'); return; }
                          _intUpdatePaymentMutation.mutate({ ledgerId, paymentId: p.id, orderId: order.id, amount: parseFloat(editPaymentForm.amount), currency: editPaymentForm.currency, exchangeRate: resolveUsdtCnyPaymentRate(editPaymentForm.exchangeRate, cnyRate)!, payDate: editPaymentForm.payDate, note: editPaymentForm.note || undefined, periodStart: editPaymentForm.periodStart || undefined, periodEnd: editPaymentForm.periodEnd || undefined });
                        }}
                        disabled={_intUpdatePaymentMutation.isPending}
                        className="flex-1 py-1.5 rounded-lg text-white text-xs font-medium disabled:opacity-50"
                        style={{ background: 'linear-gradient(135deg, #1A56DB, #3B82F6)' }}
                      >{_intUpdatePaymentMutation.isPending ? '保存中...' : '保存'}</button>
                    </div>
                  </div>
                ) : (
                  /* 展示行 */
                  <div className="flex items-center justify-between text-xs bg-gray-50 rounded-lg px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium" style={{ color: '#16A34A' }}>+{formatFxEstimate(parseFloat(p.amount), 'toFixed', 2)} {(p.currency || 'U') === 'CNY' ? '元' : 'u'}</span>
                        {(p.pay_date || p.payment_date) && <span className="text-gray-400">{fmtDate(p.pay_date || p.payment_date)}</span>}
                      </div>
                      {(p.period_start || p.period_end) && <div className="text-[10px] text-gray-400 mt-0.5">{p.period_start ? fmtDate(p.period_start) : ''}{p.period_start && p.period_end ? ' → ' : ''}{p.period_end ? fmtDate(p.period_end) : ''}</div>}
                      {p.note && <div className="text-[10px] text-gray-400 mt-0.5 truncate">{p.note}</div>}
                    </div>
                    <div className="flex items-center gap-1 ml-2 flex-shrink-0">
                      <button
                        onClick={() => { setEditPaymentId(p.id); setEditPaymentForm({ amount: String(p.amount), currency: (p.currency || 'U') as 'CNY'|'U', exchangeRate: (finitePositive(p.exchange_rate) !== null ? String(p.exchange_rate) : ''), payDate: p.pay_date ? String(p.pay_date).slice(0,10) : '', note: p.note || '', periodStart: p.period_start ? String(p.period_start).slice(0,10) : '', periodEnd: p.period_end ? String(p.period_end).slice(0,10) : '' }); }}
                        className="p-1 rounded hover:bg-blue-50 text-blue-400 hover:text-blue-600 transition-colors"
                        title="编辑"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                      <button
                        onClick={() => { if (window.confirm('确认删除这条结息记录？')) { $deletePaymentMutation.mutate({ ledgerId, paymentId: p.id, orderId: order.id }); } }}
                        className="p-1 rounded hover:bg-red-50 text-red-400 hover:text-red-600 transition-colors"
                        title="删除"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 结息操作日志 */}
        {$showPaymentPanel === order.id && isAdmin && (
          <div className="mt-1">
            <button
              onClick={() => { setShowInterestLog(v => !v); }}
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 transition-colors py-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              操作日志
              <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: showInterestLog ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            {showInterestLog && (
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-1.5">
                {interestLogQuery.isLoading && <div className="text-xs text-gray-400 text-center py-2">加载中...</div>}
                {!interestLogQuery.isLoading && (!interestLogQuery.data?.logs || interestLogQuery.data.logs.length === 0) && (
                  <div className="text-xs text-gray-400 text-center py-2">暂无操作记录</div>
                )}
                {interestLogQuery.data?.logs?.map((log: any) => {
                  const actionLabel: Record<string, string> = { interest_add: '新增结息', interest_update: '编辑结息', interest_delete: '删除结息', collateral_update: '编辑担保' };
                  const dt = log.createdAt ? new Date(log.createdAt) : null;
                  const dtStr = dt ? `${String(dt.getFullYear()).slice(2)}.${String(dt.getMonth()+1).padStart(2,'0')}.${String(dt.getDate()).padStart(2,'0')} ${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}` : '';
                  return (
                    <div key={log.id} className="text-xs border-b border-gray-100 last:border-0 pb-1.5 last:pb-0">
                      <div className="flex items-center justify-between">
                        <span className="font-medium" style={{ color: '#1A2340' }}>{actionLabel[log.action] || log.action}</span>
                        <span className="text-gray-400">{dtStr}</span>
                      </div>
                      {log.summary && <div className="text-gray-500 mt-0.5 leading-relaxed">{log.summary}</div>}
                      {log.operatorName && <div className="text-gray-400 mt-0.5">操作人：{log.operatorName}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}


        {/* 共享备注区域 */}
        {!previewMode && !jointSegmentMode && <FunderNoteRow
          orderId={order.id}
          ledgerId={ledgerId}
          initialNote={order.public_note || ''}
          onSaved={(raw) => {
            order.public_note = raw;
            void trpcUtils.ledger.funderAdminGetOrderViews.invalidate({ ledgerId });
            void trpcUtils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
          }}
          currentUser={currentUser ? { id: (currentUser as any).id, name: (currentUser as any).name, username: (currentUser as any).username, avatar: (currentUser as any).avatar || (membersData as any[])?.find((u: any) => u.userId === (currentUser as any).id)?.avatar || undefined } : undefined}
          isAdmin={isAdmin}
          membersData={membersData as any[]}
          participantUserId={quickViewParticipantUserId || undefined}
          isSettled={isSettled}
        />}
      </div>}

      {/* 状态操作底部弹窗 */}
      {!previewMode && !jointSegmentMode && showStatusSheet && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }} onClick={() => setShowStatusSheet(false)}>
          <div className="bg-white rounded-t-2xl w-full max-w-md px-5 pt-5 pb-8" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />
            <div className="text-sm font-semibold text-gray-700 mb-4 text-center">订单操作</div>
            <div className="space-y-2">
              <button
                onClick={() => {
                  $updateMutation.mutate({ id: order.id, ledgerId, status: 'active' });
                  setShowStatusSheet(false);
                }}
                className="w-full py-3 rounded-xl text-sm font-medium transition-colors"
                style={{ backgroundColor: order.status === 'active' ? '#DCFCE7' : '#F3F4F6', color: order.status === 'active' ? '#16A34A' : '#374151' }}
              >
                持有中{order.status === 'active' ? '（当前）' : ''}
              </button>
              <button
                onClick={() => {
                  requestSettleConfirmation();
                  setShowStatusSheet(false);
                }}
                className="w-full py-3 rounded-xl text-sm font-medium transition-colors"
                style={{ backgroundColor: order.status === 'settled' ? '#DBEAFE' : '#F3F4F6', color: order.status === 'settled' ? '#1D4ED8' : '#374151' }}
              >
                已结清{order.status === 'settled' ? '（当前）' : ''}（利息停止计算）
              </button>
              <button
                onClick={() => {
                  if (handleDelete !== undefined) {
                    $handleDelete(order.id);
                    setShowStatusSheet(false);
                    return;
                  }
                  if (window.confirm('确认删除这张订单？订单将移入回收站，可随时恢复。')) {
                    $handleDelete(order.id);
                    setShowStatusSheet(false);
                  }
                }}
                className="w-full py-3 rounded-xl text-sm font-medium"
                style={{ backgroundColor: '#FEF2F2', color: '#DC2626' }}
              >
                删除订单（移入回收站）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    {/* 内部结清确认弹窗（仅当父组件未传入 onConfirmSettle 时使用） */}
    {onConfirmSettle === undefined && _intConfirmSettleId !== null && (() => {
      const participantCount = Number((order as any).participantCount ?? (order as any)._participantCount ?? (order as any)._participantUserIds?.length ?? 0);
      const historicalDate = (_intSettleInterestEndDate || getBeijingToday()) !== getBeijingToday();
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={closeInternalSettleConfirm}>
          <div className="absolute inset-0 bg-black/50" />
          <div className="relative bg-white rounded-2xl p-5 w-full max-w-sm max-h-[85vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-gray-900 mb-2">确认统一结清</h3>
            {participantCount > 0 ? (
              <p className="text-sm text-indigo-600 mb-2">该订单关联 <span className="font-semibold">{participantCount}</span> 位共同拥有者或参与者。确认后，所有关联订单视图将使用同一时间结清，并影响其各自的利息结算。</p>
            ) : (
              <p className="text-sm text-gray-600 mb-2">结清后该订单利息将停止计算，状态变为「已结清」。</p>
            )}
            <p className="mb-3 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-4 text-slate-500">{ledgerId === 52 ? '结清将解除对应钱包担保冻结，解除记录以真实流水为准，总持币数量不因解冻减少；结清记录不代表本金或利息现金已支付。' : '本功能只改变记账状态，不代表本金或利息现金已支付。'}</p>
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 mb-3">
              <div className="text-sm font-semibold text-amber-900">利息结算截止日</div>
              <p className="text-xs text-amber-800 mt-1">按北京时间自然日计息至该日；默认当天，可按实际约定日期修改。</p>
              <input
                type="date"
                value={_intSettleInterestEndDate || getBeijingToday()}
                min={order.interest_start_date ? String(order.interest_start_date).slice(0, 10) : undefined}
                max={getBeijingToday()}
                onChange={(e) => { _intSetSettleInterestEndDate(e.target.value); clearInternalSettlePrices(); }}
                className="mt-2 block w-full max-w-full min-w-0 appearance-none rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-gray-800 outline-none focus:border-amber-500"
              />
            </div>
            {historicalDate && (
              <div className="space-y-2 mb-3 text-xs text-amber-900">
                <p>价格、汇率留空均按确认时的实时值；填写则按填写值结算。</p>
                <label className="block">标的最终结算价（u/{order.coin || '单位'}）
                  <input type="text" inputMode="decimal" value={_intSettlePrice} onChange={e => _intSetSettlePrice(e.target.value)} placeholder="填写当日正数标的价" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                </label>
                <label className="block">USDT 兑人民币结算汇率
                  <input type="text" inputMode="decimal" value={_intSettleExchangeRate} onChange={e => _intSetSettleExchangeRate(e.target.value)} placeholder="填写当日正数汇率" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                </label>
              </div>
            )}
            {isOptionOrder && (
              <label className="block mb-3 text-xs text-amber-900">真实合约结算价（u/张）{historicalDate ? '（必填）' : '（可选）'}
                <input type="text" inputMode="decimal" value={_intSettleOptionMarkPrice} onChange={e => _intSetSettleOptionMarkPrice(e.target.value)} placeholder={historicalDate ? '留空按 0（到期归零）' : '留空用服务器报价；归零可填0'} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                <span className="block mt-1 leading-5">标的价不等于合约价；空值不视为0。当天报价缺失时可填写真实合约价。</span>
              </label>
            )}
            <p className="text-sm font-medium text-red-600 mb-5">统一结清后不能单独保留某位共同拥有者或参与者为持有中，确定继续？</p>
            <div className="flex gap-3">
              <button onClick={closeInternalSettleConfirm} className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-gray-100 text-gray-600">取消</button>
              <button
                onClick={() => {
                  const draft = {
                    interestEndDate: _intSettleInterestEndDate || getBeijingToday(),
                    settlementPrice: _intSettlePrice.trim() || undefined,
                    settlementExchangeRate: _intSettleExchangeRate.trim() || undefined,
                    settlementOptionMarkPrice: isOptionOrder ? (readFunderSettlementOptionMarkInput(_intSettleOptionMarkPrice) ?? undefined) : undefined,
                  };
                  const error = getFunderSettlementDraftError({ ...draft, settlementOptionMarkPrice: isOptionOrder ? _intSettleOptionMarkPrice : undefined }, getBeijingToday(), order.asset_type);
                  if (error) { toast.error(error); return; }
                  if (historicalDate && (![draft.settlementPrice, draft.settlementExchangeRate].every(value => value && /^\d+(?:\.\d+)?$/.test(value)))) { toast.error('标的价和汇率须使用有效的十进制数字'); return; }
                  $updateMutation.mutate({ id: _intConfirmSettleId, ledgerId, status: 'settled', ...draft });
                  closeInternalSettleConfirm();
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-red-500 text-white"
              >{participantCount > 0 ? '全部结清' : '确认结清'}</button>
            </div>
          </div>
        </div>
      );
    })()}
  </>);
}
// ===== END FunderOrderCard =====

// 担保操作日志子组件
function CollateralLogSection({ orderId, ledgerId, refreshKey }: { orderId: number; ledgerId: number; refreshKey: boolean }) {
  const [open, setOpen] = useState(false);
  const logsQuery = trpc.ledger.financeGetOrderLogs.useQuery(
    { orderId, ledgerId },
    { enabled: open, staleTime: 0 }
  );
  // refreshKey 变化时重新获取
  React.useEffect(() => {
    if (open) logsQuery.refetch();
  }, [refreshKey]);

  const actionLabel = (action: string) => {
    if (action === 'collateral_update') return '担保变更';
    return action;
  };

  const fmtTime = (dt: any) => {
    if (!dt) return '';
    const d = new Date(dt);
    const yy = String(d.getFullYear()).slice(2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${yy}.${mm}.${dd} ${hh}:${mi}`;
  };

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between py-1.5 text-xs text-gray-400 hover:text-gray-600 transition-colors"
      >
        <span>操作日志{logsQuery.data ? ` (${logsQuery.data.logs.length})` : ''}</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="space-y-1.5 mt-1">
          {logsQuery.isLoading && <div className="text-xs text-gray-400 text-center py-2">加载中…</div>}
          {logsQuery.data?.logs.length === 0 && <div className="text-xs text-gray-400 text-center py-2">暂无日志</div>}
          {logsQuery.data?.logs.map(log => (
            <div key={log.id} className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-2 space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{ color: '#1A2340' }}>{actionLabel(log.action)}</span>
                <span className="text-[10px] text-gray-400">{fmtTime(log.createdAt)}</span>
              </div>
              <div className="text-[11px] text-gray-500">{log.summary}</div>
              <div className="text-[10px] text-gray-400">操作人: {log.operatorName}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

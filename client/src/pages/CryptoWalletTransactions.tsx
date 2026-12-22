import { useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { restoreLedgerViewAsState } from "@/lib/authIdentity";
import { getCryptoAssetIconSrc } from "@/lib/cryptoAssetIcons";
import { getInternalTransferPresentation } from "@/lib/walletTransferPresentation";
import { walletPageThemeForSearch } from "@/lib/walletPageTheme";
import { AI_WALLET_SETTLEMENT_ASSETS } from "@shared/ai-wallet-assets";
import { isWalletFlowCurrency } from "@shared/wallet-flow-currency";

type PeriodFilter = "7d" | "30d" | "90d" | "custom" | "all";
type TypeFilter = "all" | "recharge" | "transfer" | "order" | "reward" | "withdraw" | "expense" | "adjustment" | "frozen";

type HistoryEntry = {
  id: string;
  assetCode: string;
  amount: number;
  balanceAfter: number | null;
  createdAt: string;
  primary: string;
  secondary: string;
  status: string;
  type: Exclude<TypeFilter, "all">;
  isFrozen?: boolean;
  isRelease?: boolean;
};

const periodOptions: Array<{ value: PeriodFilter; label: string }> = [
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
  { value: "90d", label: "近 90 天" },
  { value: "custom", label: "自定义" },
  { value: "all", label: "全部时间" },
];

const typeOptions: Array<{ value: TypeFilter; label: string }> = [
  { value: "all", label: "全部类型" },
  { value: "recharge", label: "充值" },
  { value: "transfer", label: "转账" },
  { value: "order", label: "订单" },
  { value: "reward", label: "奖励/入账" },
  { value: "withdraw", label: "提现" },
  { value: "expense", label: "支出" },
  { value: "frozen", label: "冻结" },
  { value: "adjustment", label: "调整" },
];

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "时间未知";
  const pad = (entry: number) => String(entry).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dateStart(value: string): number | null {
  if (!value) return null;
  const timestamp = new Date(`${value}T00:00:00`).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function dateEnd(value: string): number | null {
  if (!value) return null;
  const timestamp = new Date(`${value}T23:59:59.999`).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function cleanNote(value: unknown) {
  const note = String(value || "")
    .replace(/^\[CNY\]\s*/i, "")
    .replace(/\[站内转账\]\s*/g, "")
    .trim();
  return /^(?:管理员)?手动调账[（(]未填写备注[）)]$/.test(note) ? "" : note;
}

function hasOrderContext(note: string) {
  return /(订单|谷底|征筹|增筹|净收益|卖出|成交|结算|委托|融资)/.test(note);
}

function getUsdtEntry(item: any): HistoryEntry | null {
  // 统一接口也返回人民币流水，必须在清理 [CNY] 备注和套用 USDT 单位之前按原币种分流。
  if (!isWalletFlowCurrency(item, "USDT")) return null;
  const amount = Number(item.amount ?? 0);
  const incoming = amount >= 0;
  const rawNote = String(item.note || item.description || "");
  const note = cleanNote(rawNote);
  const isExpense = item.type === "expense";
  const isPrincipalHold = item.sourceType === "wallet_hold" && item.type === "principal_hold";
  const isPrincipalRelease = item.sourceType === "wallet_hold" && item.type === "principal_hold_release";
  const isManualHold = item.sourceType === "wallet_hold" && item.type === "manual_freeze";
  const isManualRelease = item.sourceType === "wallet_hold" && item.type === "manual_release";
  const isWithdrawalRequestFreeze = /^提现申请冻结\s+#\d+\b/.test(rawNote);
  const transfer = getInternalTransferPresentation(rawNote, incoming ? "in" : "out", item.counterpartyName);
  let type: Exclude<TypeFilter, "all"> = "adjustment";
  let primary = incoming ? "入账" : "扣除";
  let secondary = note || "USDT 资金流水";
  let status = incoming ? "已入账" : "已扣除";

  if (isManualHold || isManualRelease) {
    type = "frozen";
    primary = isManualRelease ? "手动解冻" : "手动冻结";
    secondary = note || "只改变可用与冻结余额，总资产不变";
    status = isManualRelease ? "已恢复可用" : "已冻结";
  } else if (isPrincipalHold || isPrincipalRelease) {
    type = "frozen";
    primary = isPrincipalRelease ? "谷底征筹本金解冻" : "谷底征筹本金冻结";
    secondary = note || (isPrincipalRelease ? "订单本金已回到可用余额" : "订单本金已从可用余额转入冻结");
    status = isPrincipalRelease ? "本金已解冻" : "本金已冻结";
  } else if (isExpense) {
    type = "expense";
    primary = "支出";
    secondary = note || "钱包支出";
    status = "已支出";
  } else if (isWithdrawalRequestFreeze) {
    type = "withdraw";
    primary = "提现申请冻结";
    secondary = note || "提现申请余额冻结";
    status = "余额已冻结";
  } else if (transfer) {
    type = "transfer";
    primary = transfer.primary;
    secondary = transfer.secondary;
  } else if (item.sourceType === "recharge") {
    type = "recharge";
    primary = "充值到账";
    secondary = "链上充值已完成";
    status = item.status === "completed" ? "已完成" : String(item.status || "处理中");
  } else if (hasOrderContext(note)) {
    type = "order";
    primary = incoming ? "订单入账" : "订单扣除";
  } else if (item.sourceType === "balance_history" && item.type === "reward") {
    type = "reward";
    primary = "奖励入账";
    secondary = note || "奖励已入账";
  } else if (item.sourceType === "balance_history" && item.type === "withdraw") {
    type = "withdraw";
    primary = "提现";
    secondary = note || "提现已扣除";
    status = "已完成";
  } else if (incoming && /(奖励|返利|收益|入账)/.test(note)) {
    type = "reward";
    primary = "入账";
  } else if (item.sourceType === "manual") {
    primary = incoming ? "收入" : "支出";
    status = incoming ? "已收入" : "已支出";
  }

  return {
    id: `usdt-${item.id}`,
    assetCode: "USDT",
    amount,
    balanceAfter: item.balanceAfter == null ? null : Number(item.balanceAfter),
    createdAt: String(item.createdAt || ""),
    primary,
    secondary,
    status,
    type,
    isFrozen: isPrincipalHold || isPrincipalRelease || isManualHold || isManualRelease,
    isRelease: isPrincipalRelease || isManualRelease,
  };
}

function getAssetEntry(item: any): HistoryEntry {
  const amount = Number(item.amount ?? 0);
  const incoming = amount >= 0;
  const assetCode = String(item.assetCode || "").toUpperCase();
  const isTransfer = item.eventType === "transfer_in" || item.eventType === "transfer_out";
  const transfer = isTransfer
    ? getInternalTransferPresentation(item.note, item.eventType === "transfer_in" ? "in" : "out", item.counterpartyName)
    : null;
  return {
    id: `asset-${item.id}`,
    assetCode,
    amount,
    balanceAfter: item.balanceAfter == null ? null : Number(item.balanceAfter),
    createdAt: String(item.createdAt || ""),
    primary: transfer?.primary || (incoming ? "收入" : "支出"),
    secondary: transfer?.secondary || cleanNote(item.note) || "数字资产调整",
    status: isTransfer ? (incoming ? "已入账" : "已扣除") : (incoming ? "已收入" : "已支出"),
    type: isTransfer ? "transfer" : "adjustment",
  };
}

function amountDigits(assetCode: string) {
  return assetCode === "USDT" ? 2 : 8;
}

export default function CryptoWalletTransactions() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const query = new URLSearchParams(search);
  const isMiban = query.get("from") === "miban";
  const isWangka = query.get("from") === "wangka";
  const isAmway = query.get("from") === "amway";
  const isBeauty = query.get("from") === "beauty";
  const T = walletPageThemeForSearch(search);
  const theme = {
    bg: T.bg,
    panel: T.card,
    border: T.border,
    divider: T.divider,
    gold: T.accent,
    goldLight: T.accentLight,
    muted: T.textMuted,
    green: T.income,
    red: T.expense,
    text: T.text,
    subtle: T.subtle,
    accentSoft: T.accentSoft,
    primaryGradient: T.primaryGradient,
    buttonText: T.buttonText,
  };
  const viewAsUserId = isMiban || isWangka || isAmway || isBeauty ? undefined : restoreLedgerViewAsState(query.get("viewAs"));
  const sourceLedgerId = isMiban || isWangka || isAmway || isBeauty ? undefined : query.get("fromLedger") === "37" ? "37" : "52";
  const walletQuery = isMiban
    ? `?from=miban&account=${query.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : isWangka
    ? `?from=wangka&account=${query.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : isAmway
    ? `?from=amway&account=${query.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : isBeauty
    ? `?from=beauty&account=${query.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : viewAsUserId
    ? `?fromLedger=${sourceLedgerId}&account=CRYPTO&viewAs=${viewAsUserId}`
    : `?fromLedger=${sourceLedgerId}&account=CRYPTO`;
  const backTo = isWangka
    ? `/p/proj_cg22u3/wallet${walletQuery}`
    : isAmway
    ? `/p/proj_6nbd4c/wallet${walletQuery}`
    : isBeauty
    ? `/beauty/wallet${walletQuery}`
    : `${isMiban ? "/p/proj_hzxm2t/wallet" : "/wallet"}${walletQuery}`;
  const queryInput = viewAsUserId ? { viewAsUserId } : undefined;
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [assetFilter, setAssetFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  const usdtHistoryQuery = trpc.ledger.afGetMyRechargeHistory.useQuery(
    sourceLedgerId === "52" && viewAsUserId
      ? { ledgerId: 52, viewAsUserId }
      : {},
    { staleTime: 30_000, retry: 1 },
  );
  const assetHistoryQuery = trpc.recharge.getMultiAssetHistory.useQuery(
    // 完整明细页读取更长的只读窗口；总览仍保留最近 10 笔，避免首页加载膨胀。
    { limit: 500, ...(queryInput || {}) },
    { staleTime: 30_000, retry: 1 },
  );

  const allEntries = useMemo<HistoryEntry[]>(() => {
    const usdt = (usdtHistoryQuery.data ?? [])
      .map((item: any) => getUsdtEntry(item))
      .filter((entry): entry is HistoryEntry => entry !== null);
    const assets = (assetHistoryQuery.data ?? [])
      // 担保冻结/解冻只改变可用与冻结分层，不是对外资金收支，不放入完整资金流水。
      .filter((item: any) => item.eventType !== "collateral_lock" && item.eventType !== "collateral_release")
      .map((item: any) => getAssetEntry(item));
    return [...usdt, ...assets]
      .filter((item) => item.assetCode === "USDT" || (AI_WALLET_SETTLEMENT_ASSETS as readonly string[]).includes(item.assetCode))
      .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  }, [assetHistoryQuery.data, usdtHistoryQuery.data]);

  const availableAssetCodes = useMemo(() => Array.from(new Set([
    "USDT",
    ...allEntries.map((entry) => entry.assetCode),
  ])), [allEntries]);

  const entries = useMemo(() => {
    const now = Date.now();
    const periodDays: Partial<Record<PeriodFilter, number>> = { "7d": 7, "30d": 30, "90d": 90 };
    const cutoff = periodDays[period] ? now - periodDays[period]! * 24 * 60 * 60 * 1000 : null;
    const customStart = period === "custom" ? dateStart(customStartDate) : null;
    const customEnd = period === "custom" ? dateEnd(customEndDate) : null;
    const isCompleteCustomRange = period !== "custom" || (customStart != null && customEnd != null);
    const isValidCustomRange = customStart == null || customEnd == null || customStart <= customEnd;
    return allEntries.filter((entry) => {
      if (!isCompleteCustomRange || !isValidCustomRange) return false;
      if (assetFilter !== "ALL" && entry.assetCode !== assetFilter) return false;
      if (typeFilter !== "all" && entry.type !== typeFilter) return false;
      if (cutoff != null) {
        const timestamp = new Date(entry.createdAt).getTime();
        if (Number.isNaN(timestamp) || timestamp < cutoff) return false;
      }
      if (customStart != null || customEnd != null) {
        const timestamp = new Date(entry.createdAt).getTime();
        if (Number.isNaN(timestamp) || (customStart != null && timestamp < customStart) || (customEnd != null && timestamp > customEnd)) return false;
      }
      return true;
    });
  }, [allEntries, assetFilter, customEndDate, customStartDate, period, typeFilter]);

  const customRangeError = period === "custom" && customStartDate && customEndDate && dateStart(customStartDate)! > dateEnd(customEndDate)!;

  const isLoading = usdtHistoryQuery.isLoading || assetHistoryQuery.isLoading;
  const historyError = usdtHistoryQuery.error || assetHistoryQuery.error;
  const refresh = () => {
    void usdtHistoryQuery.refetch();
    void assetHistoryQuery.refetch();
  };

  return (
    <div className="min-h-screen pb-12" data-amway-wallet-page={isAmway ? "true" : undefined} data-beauty-wallet-page={isBeauty ? "true" : undefined} style={{ background: theme.bg }}>
      <header className="sticky top-0 z-20 border-b px-4 py-3" style={{ background: theme.panel, borderColor: theme.border }}>
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => setLocation(backTo)} className="rounded-full p-1.5" aria-label="返回数字币账户">
            <ArrowLeft className="h-6 w-6" style={{ color: theme.goldLight }} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="flex items-center justify-center gap-1.5 text-base font-semibold tracking-wide" style={{ color: theme.goldLight }}>
              {isAmway ? <img src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-official-logo.png" alt="链上安利" className="h-4 w-4 rounded-full" /> : null}
              资金明细
            </p>
            <p className="mt-0.5 text-[10px]" style={{ color: theme.muted }}>数字币账户 · 全部真实资金流水</p>
          </div>
          <button onClick={refresh} className="rounded-full p-2" aria-label="刷新资金明细">
            <RefreshCw className="h-4 w-4" style={{ color: theme.gold }} />
          </button>
        </div>
      </header>

      <main className="space-y-3 px-4 pt-4">
        <section className="rounded-2xl p-3.5" style={{ background: theme.panel, border: `1px solid ${theme.border}` }}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold" style={{ color: theme.text }}>筛选明细</p>
              <p className="mt-0.5 text-[10px]" style={{ color: theme.muted }}>时段、币种和资金类型可组合筛选</p>
            </div>
            <span className="rounded-full px-2 py-1 text-[10px]" style={{ background: theme.accentSoft, color: theme.goldLight }}>{entries.length} 笔</span>
          </div>

          <div className="mt-3">
            <p className="mb-1.5 text-[10px] font-medium" style={{ color: theme.muted }}>时段</p>
            <div className={`-mx-0.5 flex gap-1 px-0.5 pb-1 ${isAmway ? "flex-wrap" : "overflow-x-auto"}`}>
              {periodOptions.map((option) => {
                const selected = period === option.value;
                return <button key={option.value} type="button" onClick={() => setPeriod(option.value)} className="h-7 shrink-0 rounded-full px-2 text-[11px] font-semibold" style={{ background: selected ? theme.primaryGradient : theme.subtle, color: selected ? theme.buttonText : theme.muted, border: selected ? "1px solid transparent" : `1px solid ${theme.border}` }}>{option.label}</button>;
              })}
            </div>
            {period === "custom" && (
              <div className="mt-2.5 rounded-xl p-2.5" style={{ background: theme.subtle, border: `1px solid ${theme.border}` }}>
                <div className="grid grid-cols-2 gap-2">
                  <label className="min-w-0">
                    <span className="mb-1 block text-[10px]" style={{ color: theme.muted }}>开始日期</span>
                    <input
                      type="date"
                      value={customStartDate}
                      max={customEndDate || undefined}
                      onChange={(event) => setCustomStartDate(event.target.value)}
                      className="h-8 w-full min-w-0 rounded-lg border px-2 text-[11px] outline-none"
                      style={{ background: theme.bg, color: theme.text, borderColor: theme.border, colorScheme: "light" }}
                      aria-label="自定义开始日期"
                    />
                  </label>
                  <label className="min-w-0">
                    <span className="mb-1 block text-[10px]" style={{ color: theme.muted }}>结束日期</span>
                    <input
                      type="date"
                      value={customEndDate}
                      min={customStartDate || undefined}
                      onChange={(event) => setCustomEndDate(event.target.value)}
                      className="h-8 w-full min-w-0 rounded-lg border px-2 text-[11px] outline-none"
                      style={{ background: theme.bg, color: theme.text, borderColor: theme.border, colorScheme: "light" }}
                      aria-label="自定义结束日期"
                    />
                  </label>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[10px]" style={{ color: customRangeError ? theme.red : theme.muted }}>{customRangeError ? "结束日期不能早于开始日期" : customStartDate && customEndDate ? "按完整自然日筛选" : "请选择开始和结束日期"}</span>
                  {(customStartDate || customEndDate) && <button type="button" onClick={() => { setCustomStartDate(""); setCustomEndDate(""); }} className="shrink-0 text-[10px] font-medium" style={{ color: theme.goldLight }}>清除</button>}
                </div>
              </div>
            )}
          </div>

          <div className="mt-2">
            <p className="mb-1.5 text-[10px] font-medium" style={{ color: theme.muted }}>币种</p>
            <div className="-mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 pb-1">
              {["ALL", ...availableAssetCodes].map((assetCode) => {
                const selected = assetFilter === assetCode;
                const iconSrc = assetCode === "ALL" ? null : getCryptoAssetIconSrc(assetCode);
                return <button key={assetCode} type="button" onClick={() => setAssetFilter(assetCode)} className="flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold" style={{ background: selected ? theme.primaryGradient : theme.subtle, color: selected ? theme.buttonText : theme.muted, border: selected ? "1px solid transparent" : `1px solid ${theme.border}` }}>
                  {iconSrc && <img src={iconSrc} alt="" aria-hidden="true" className="h-3.5 w-3.5 rounded-full object-contain" />}
                  {assetCode === "ALL" ? "全部币种" : assetCode}
                </button>;
              })}
            </div>
          </div>

          <div className="mt-2">
            <p className="mb-1.5 text-[10px] font-medium" style={{ color: theme.muted }}>类型</p>
            <div className={`-mx-0.5 flex gap-1.5 px-0.5 pb-1 ${isAmway ? "flex-wrap" : "overflow-x-auto"}`}>
              {typeOptions.map((option) => {
                const selected = typeFilter === option.value;
                return <button key={option.value} type="button" onClick={() => setTypeFilter(option.value)} className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold" style={{ background: selected ? theme.accentSoft : theme.subtle, color: selected ? theme.goldLight : theme.muted, border: `1px solid ${selected ? theme.gold : theme.border}` }}>{option.label}</button>;
              })}
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl" style={{ background: theme.panel, border: `1px solid ${theme.border}` }}>
          {isLoading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="h-7 w-7 animate-spin" style={{ color: theme.gold }} /></div>
          ) : historyError ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm font-medium" style={{ color: theme.text }}>资金明细加载失败</p>
              <p className="mt-1 text-xs" style={{ color: theme.muted }}>请点击右上角“刷新”重试；余额与流水不会因此被更改。</p>
            </div>
          ) : entries.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm font-medium" style={{ color: theme.text }}>此筛选条件下暂无资金明细</p>
              <p className="mt-1 text-xs" style={{ color: theme.muted }}>可调整时段、币种或类型后再查看</p>
            </div>
          ) : (
            <div>
              {entries.map((entry, index) => {
                const iconSrc = getCryptoAssetIconSrc(entry.assetCode);
                const frozen = entry.isFrozen === true;
                const incoming = frozen ? entry.isRelease === true : entry.amount >= 0;
                const amountColor = frozen ? (entry.isRelease ? theme.green : theme.goldLight) : (incoming ? theme.green : theme.red);
                const markerColor = frozen ? (entry.isRelease ? theme.green : theme.gold) : (incoming ? theme.green : theme.red);
                return <div key={entry.id} className="flex items-start justify-between gap-3 px-4 py-3.5" style={{ borderBottom: index < entries.length - 1 ? `1px solid ${theme.divider}` : "none" }}>
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ background: theme.subtle, border: `1px solid ${theme.border}` }}>
                      {iconSrc ? <img src={iconSrc} alt={`${entry.assetCode} 币种图标`} className="h-full w-full object-contain" /> : <span className="text-xs font-bold" style={{ color: theme.goldLight }}>{entry.assetCode.slice(0, 1)}</span>}
                      <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full border-2" style={{ background: markerColor, borderColor: theme.panel }} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium" style={{ color: theme.text }}>{entry.primary} <span className="font-normal" style={{ color: theme.muted }}>· {entry.assetCode}</span></p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px]" style={{ color: theme.muted }}>{formatTime(entry.createdAt)}</p>
                      <p className="mt-1 break-words text-[10px] leading-4" style={{ color: theme.muted }}>{entry.secondary}</p>
                      <p className="mt-1 text-[10px]" style={{ color: theme.muted }}>{entry.status}{entry.balanceAfter != null ? ` · 该笔后余额 ${entry.balanceAfter.toLocaleString("zh-CN", { maximumFractionDigits: amountDigits(entry.assetCode) })} ${entry.assetCode}` : ""}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold tabular-nums" style={{ color: amountColor }}>{frozen ? `${entry.isRelease ? "解冻 " : "冻结 "}` : (incoming ? "+" : "-")}{Math.abs(entry.amount).toLocaleString("zh-CN", { minimumFractionDigits: entry.assetCode === "USDT" ? 2 : 0, maximumFractionDigits: amountDigits(entry.assetCode) })}</p>
                    <p className="mt-0.5 text-[10px] font-medium" style={{ color: theme.muted }}>{entry.assetCode}</p>
                  </div>
                </div>;
              })}
            </div>
          )}
        </section>

        <p className="px-1 text-center text-[10px] leading-4" style={{ color: theme.muted }}>订单本金冻结仅在可用额与冻结额之间划转，不会减少总资产；其余资金流水按实际收支展示。</p>
      </main>
    </div>
  );
}

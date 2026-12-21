/**
 * ETH 时间认领（52 号账本）：认领首页、我的购买、认领详情、卖出确认、提现、资金记录。
 * 规则依据：《ETH 时间认领：规则书与前端开发规格》v1.0。
 * 所有业务参数来自后端 eth_claim_config，前端不做硬编码。
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, AlertTriangle, ArrowRight, ChevronRight, Minus, Plus, Receipt, Settings2, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import {
  ETH_CLAIM_ENTRY_TYPE_LABEL,
  ETH_CLAIM_STATUS_LABEL,
  ETH_CLAIM_TIER_LABEL,
  resolveEntryBps,
  type EthClaimStatus,
  type EthClaimTier,
} from "@shared/eth-claim";
import EthClaimAdmin from "./EthClaimAdmin";
import {
  BottomSheet,
  ErrorPanel,
  FullScreenSheet,
  LoadingPanel,
  ProgressBar,
  RowItem,
  StatusBadge,
  STATUS_ORDER,
  fmtAmount,
  fmtDateTime,
  fmtDays,
  fmtLeverage,
  fmtPctRatio,
  fmtSignedAmount,
  fmtSmart,
  fmtUtcTime,
  isAmountDraft,
  isIntDraft,
  type ClaimDetailData,
  type ClaimView,
  type EntryRow,
  type ListClaimsData,
  type OverviewData,
} from "./EthClaimShared";

const ETH_CLAIM_LEDGER = 52;

type ClaimConfigSlice = OverviewData["config"];

function entryBpsOf(config: ClaimConfigSlice, tier: EthClaimTier, qty: number): number {
  return resolveEntryBps({ tiers: config.tiers, qtyTiers: config.qtyTiers }, tier, qty);
}

function maxQtyOf(config: ClaimConfigSlice, tier: EthClaimTier, limits?: OverviewData["limits"]): number {
  const base = Math.max(1, config.tiers[tier].maxQty);
  if (tier === "experience" && limits && config.access.experienceMaxPerUser > 0) {
    const remain = config.access.experienceMaxPerUser - limits.experienceUsedQty;
    return Math.max(0, Math.min(base, remain));
  }
  return base;
}

function pctText(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

function changeColor(pct: string | number | null | undefined): string {
  const n = Number(pct);
  if (!Number.isFinite(n) || n === 0) return "var(--ec-muted)";
  return n > 0 ? "var(--ec-up)" : "var(--ec-down)";
}

function changeText(pct: string | number | null | undefined): string {
  const n = Number(pct);
  if (pct == null || !Number.isFinite(n)) return "--";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

// ── 页面外壳 ──────────────────────────────────────────────────────────────

export default function EthClaimPage() {
  const params = useParams<{ id?: string }>();
  const [location, setLocation] = useLocation();
  const ledgerId = Number(params.id);
  const base = `/ledger/${ledgerId}/eth-claim`;
  const pathname = location.split("?")[0];
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : "";
  const segment = rest.split("/").filter(Boolean)[0] ?? "";
  const isDetail = /^\d+$/.test(segment);
  const isConfig = segment === "config";
  const isRecords = segment === "records";
  const goHome = () => setLocation(base);
  const goLedger = () => setLocation(`/ledger/${ledgerId}`);

  const title = isConfig ? "参数设置" : isRecords ? "资金记录" : isDetail ? `购买详情 #${segment}` : "ETH 时间购买";
  const back = isDetail || isRecords || isConfig ? goHome : goLedger;

  if (!Number.isFinite(ledgerId) || ledgerId !== ETH_CLAIM_LEDGER) {
    return (
      <div className="eth-claim-theme">
        <ErrorPanel message="ETH 时间购买仅在 52 号账本开放" onRetry={goLedger} />
      </div>
    );
  }

  return (
    <div className="eth-claim-theme">
      <header
        className="sticky top-0 z-30"
        style={{ backgroundColor: "var(--ec-bg)", borderBottom: "1px solid var(--ec-border)" }}
      >
        <div className="mx-auto flex h-12 max-w-[480px] items-center justify-between px-3">
          <button type="button" onClick={back} aria-label="返回" className="p-1" style={{ color: "var(--ec-text)" }}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 text-center">
            <div className="truncate text-[15px] font-semibold">{title}</div>
            <div className="text-[10px]" style={{ color: "var(--ec-muted)" }}>52 号账本 · 时间费用时间抵扣</div>
          </div>
          <div className="flex items-center gap-1">
            {!isRecords && !isConfig && (
              <button
                type="button"
                aria-label="资金记录"
                onClick={() => setLocation(`${base}/records`)}
                className="p-1"
                style={{ color: "var(--ec-gold)" }}
              >
                <Receipt className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[480px] px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-3">
        {isConfig ? (
          <EthClaimAdmin ledgerId={ledgerId} onBack={goHome} />
        ) : isRecords ? (
          <ClaimRecords />
        ) : isDetail ? (
          <ClaimDetail
            claimId={Number(segment)}
            autoPay={typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pay") === "1"}
            onOpenRecords={() => setLocation(`${base}/records?claimId=${segment}`)}
          />
        ) : (
          <ClaimHome
            onOpenClaim={(id, pay) => setLocation(`${base}/${id}${pay ? "?pay=1" : ""}`)}
            onOpenConfig={() => setLocation(`${base}/config`)}
            onOpenRecords={() => setLocation(`${base}/records`)}
          />
        )}
      </main>
    </div>
  );
}

// ── 登录守卫 ──────────────────────────────────────────────────────────────

function LoginRequired() {
  const [, setLocation] = useLocation();
  return (
    <div className="ec-panel p-6 text-center">
      <p className="text-sm">请先登录后购买 ETH</p>
      <button type="button" className="ec-btn-primary mt-4 px-6 py-2.5 text-sm" onClick={() => setLocation(getLoginUrl())}>
        去登录
      </button>
    </div>
  );
}

// ── 首页产品说明 ──────────────────────────────────────────────────────────

function examplePlan(price: number, entryPct: number, days: number, gain: number) {
  const qty = 1;
  const target = price * qty;
  const entry = target * entryPct;
  const daily = (target - entry) / days;
  const ct = target * days;
  const ut = days * entry + (daily * days * (days - 1)) / 2;
  const gap = Math.max(0, ct - ut);
  const sellPrice = price + gain;
  const proceeds = sellPrice * qty;
  const m = target + proceeds;
  const settleDays = m > 0 ? gap / m : 0;
  const safety = price - entry / qty;
  return { qty, target, entry, daily, days, ct, ut, gap, sellPrice, proceeds, m, settleDays, gain: proceeds - target, safety };
}

function ClaimIntro({ data, price, onStart, onPay, payCount, payTotal, payLoaded }: {
  data: OverviewData;
  price: number;
  onStart: () => void;
  onPay: () => void;
  payCount: number;
  payTotal: number;
  payLoaded: boolean;
}) {
  const entryBps = entryBpsOf(data.config, "standard", 1);
  const entryPct = entryBps / 10_000;
  const safetyEnabled = data.config.safetyLine.enabled;
  const change = data.price.change24hPct;
  const plan = price > 0 ? examplePlan(price, entryPct, 30, 500) : null;

  return (
    <section className="ec-panel-top px-4 pb-4 pt-3.5">
      <div className="flex items-start justify-between">
        <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>ETH 现价</div>
        <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>
          {fmtUtcTime(data.price.updatedAt)} UTC
        </div>
      </div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className="ec-num min-w-0 truncate text-[30px] font-bold leading-none" style={{ color: "var(--ec-text)" }}>
          {price > 0 ? fmtAmount(price) : "--"}
          <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
        </div>
        <div className="ec-num pb-0.5 text-base font-bold" style={{ color: changeColor(change) }}>{changeText(change)}</div>
      </div>
      <div className="mt-2.5 text-[20px] font-bold leading-tight">时间费用时间抵扣</div>
      <p className="mt-1 text-[12px]" style={{ color: "var(--ec-muted)" }}>按购买价锁定 ETH，涨多少赚多少</p>

      {data.price.paused && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]" style={{ color: "var(--ec-warn)", backgroundColor: "rgba(245, 165, 36, 0.1)" }}>
          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
          <span>{data.price.pauseReason || "行情异常，暂停购买与结算"}</span>
        </div>
      )}

      {/* 两个入口 */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onStart}
          disabled={!data.price.price || data.price.paused}
          className="ec-btn-primary h-12 text-base"
        >
          新买一批
        </button>
        <button
          type="button"
          onClick={onPay}
          disabled={payLoaded && payCount === 0}
          className="ec-btn-ghost flex h-12 flex-col items-center justify-center leading-tight"
        >
          <span className="text-[15px]">支付尾款</span>
          <span className="ec-num text-[10px] font-normal" style={{ color: "var(--ec-muted)" }}>
            {!payLoaded ? " " : payCount > 0 ? `${payCount} 笔 · ${fmtAmount(payTotal)} U` : "暂无尾款"}
          </span>
        </button>
      </div>

      {/* 举例 */}
      <div className="mt-3 rounded-2xl p-3" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)" }}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-[13px] font-semibold" style={{ color: "var(--ec-gold)" }}>举个例子</div>
          <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>1 时元 = 1 U × 1 天</div>
        </div>
        {!plan ? (
          <p className="mt-2 text-[12px]" style={{ color: "var(--ec-muted)" }}>行情加载中</p>
        ) : (
          <>
            <ol className="mt-2.5 space-y-2">
              <ExampleStep n={1} label="入场" text={<>付 <b>{fmtAmount(plan.entry)} U</b>，锁定 {plan.qty} 个 ETH，价格 <b>{fmtAmount(plan.target)} U</b></>} />
              <ExampleStep n={2} label="尾款" text={<>每天付 <b>{fmtAmount(plan.daily)} U</b>，{plan.days} 天付满</>} />
              <ExampleStep n={3} label="卖出" text={<>涨到 <b>{fmtAmount(plan.sellPrice)} U</b> 卖出，卖款抵扣时间</>} />
            </ol>

            <div className="mt-2.5 space-y-0.5 text-[12px] leading-snug">
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--ec-muted)" }}>公司时间</span>
                <span className="ec-num">{fmtAmount(plan.ct)} 时元</span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: "var(--ec-muted)" }}>客户时间</span>
                <span className="ec-num" style={{ color: "var(--ec-gold-strong)" }}>− {fmtAmount(plan.ut)} 时元</span>
              </div>
              <div className="flex items-center justify-between font-semibold">
                <span>还差</span>
                <span className="ec-num" style={{ color: "var(--ec-gold-strong)" }}>
                  {fmtAmount(plan.gap)} 时元 <span className="font-normal" style={{ color: "var(--ec-muted)" }}>≈ {fmtDays(plan.settleDays)} 天还清</span>
                </span>
              </div>
            </div>

            <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: "var(--ec-surface-3)" }}>
              <div style={{ width: `${(plan.days / (plan.days + plan.settleDays)) * 100}%`, backgroundColor: "var(--ec-gold)" }} />
              <div style={{ width: `${(plan.settleDays / (plan.days + plan.settleDays)) * 100}%`, backgroundColor: "var(--ec-gold-strong)", opacity: 0.55 }} />
            </div>

            <div className="ec-divider my-2.5 border-t" />
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>时间还清后提现</div>
                <div className="ec-num mt-0.5 text-[26px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
                  {fmtAmount(plan.proceeds)}
                  <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>净赚</div>
                <div className="ec-num mt-0.5 text-[18px] font-bold leading-none" style={{ color: "var(--ec-up)" }}>+{fmtAmount(plan.gain)} U</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 优点 */}
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {["不收利息", "随时付尾款", "没有截止日"].map((t) => (
          <div key={t} className="rounded-xl py-2 text-center text-[13px] font-semibold" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)", color: "var(--ec-gold)" }}>
            {t}
          </div>
        ))}
      </div>

      {/* 风险 */}
      {plan && safetyEnabled && (
        <p className="mt-2.5 text-[12px]" style={{ color: "var(--ec-muted)" }}>
          跌破 <b className="ec-num" style={{ color: "var(--ec-warn)" }}>{fmtAmount(plan.safety)} U</b> 自动结束，<b style={{ color: "var(--ec-danger)" }}>已付不退</b>
        </p>
      )}
    </section>
  );
}

function ExampleStep({ n, label, text }: { n: number; label: string; text: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        className="ec-num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
        style={{ backgroundColor: "var(--ec-gold)", color: "var(--ec-bg)" }}
      >
        {n}
      </span>
      <div className="min-w-0 text-[13px] leading-relaxed">
        <span className="mr-1.5 font-semibold">{label}</span>
        <span style={{ color: "var(--ec-muted)" }}>{text}</span>
      </div>
    </li>
  );
}

// ── 首页：认领 + 我的购买 ──────────────────────────────────────────────────

function ClaimHome({ onOpenClaim, onOpenConfig, onOpenRecords }: {
  onOpenClaim: (id: number, pay?: boolean) => void;
  onOpenConfig: () => void;
  onOpenRecords: () => void;
}) {
  const { user } = useAuth();
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    retry: 1,
  });
  const [view, setView] = useState<"intro" | "claim">("intro");
  const [tier, setTier] = useState<EthClaimTier>("standard");
  const [qty, setQty] = useState(1);
  const [statusFilter, setStatusFilter] = useState<EthClaimStatus | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [payPickOpen, setPayPickOpen] = useState(false);
  const utils = trpc.useUtils();
  const claimsQ = trpc.ethClaim.listClaims.useQuery({ status: statusFilter }, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    retry: 1,
  });
  const createMut = trpc.ethClaim.create.useMutation({
    onSuccess: (res) => {
      setConfirmOpen(false);
      toast.success(`购买成功，入场 ${fmtSmart(res.entryAmount)} U`);
      utils.ethClaim.overview.invalidate();
      utils.ethClaim.listClaims.invalidate();
      onOpenClaim(res.claimId);
    },
    onError: (error) => toast.error(error.message),
  });

  const data = overviewQ.data as OverviewData | undefined;
  const list = claimsQ.data as ListClaimsData | undefined;
  const price = Number(data?.price.price ?? 0);
  const payList = (list?.claims ?? []).filter((c) => c.status === "active" && c.progress < 1 - 1e-9);
  const payTotal = payList.reduce((sum, c) => sum + Math.max(0, c.p0 * c.qty - c.totalPaid), 0);
  const tierMax = data ? maxQtyOf(data.config, tier, data.limits) : 100;
  const currentQty = Math.max(1, Math.min(qty, Math.max(1, tierMax)));
  const entryBps = data ? entryBpsOf(data.config, tier, currentQty) : 1000;
  const entryPct = entryBps / 10_000;
  const leverage = entryBps > 0 ? 10_000 / entryBps : 0;
  const entryAmount = price > 0 ? price * currentQty * entryPct : 0;
  const safetyPrice = price * (1 - entryPct);
  const safetyEnabled = data?.config.safetyLine.enabled ?? true;

  const blockReason = useMemo(() => {
    if (!data) return null;
    if (data.price.paused) return data.price.pauseReason || "行情异常，暂停购买";
    if (data.config.risk.kycRequired && !data.realNameVerified) return "请先完成实名认证（KYC）";
    if (tier === "experience" && tierMax < 1) return `体验档每人最多购买 ${data.config.access.experienceMaxPerUser} 个`;
    if (tier === "standard" && data.config.risk.singleStandardMaxQty > 0
      && data.limits.standardUsedQty + currentQty > data.config.risk.singleStandardMaxQty) return "已超出单客户标准档上限";
    if (tier === "standard" && data.config.risk.platformMaxClaims > 0
      && data.limits.platformUsedQty + currentQty > data.config.risk.platformMaxClaims) return "平台购买总量已达上限";
    return null;
  }, [data, tier, tierMax, currentQty]);

  const changeTier = (next: EthClaimTier) => {
    setTier(next);
    if (data) {
      const max = maxQtyOf(data.config, next, data.limits);
      setQty(Math.max(1, Math.min(currentQty, Math.max(1, max))));
    }
  };

  const setQtyDraft = (text: string) => {
    if (!isIntDraft(text)) return;
    const n = text === "" ? 1 : Number(text);
    setQty(Math.max(1, Math.min(n, Math.max(1, tierMax))));
  };

  const handleClaimClick = () => {
    if (!user) return;
    if (!data) return;
    if (blockReason) { toast.error(blockReason); return; }
    if (data.wallet.available + 1e-9 < entryAmount) {
      toast.error(`钱包余额不足，可用 ${fmtAmount(data.wallet.available)} U`);
      return;
    }
    setConfirmOpen(true);
  };

  if (!user) return <LoginRequired />;
  if (overviewQ.isLoading) return <LoadingPanel />;
  if (overviewQ.error) return <ErrorPanel message={overviewQ.error.message} onRetry={() => overviewQ.refetch()} />;
  if (!data) return <ErrorPanel message="数据加载失败" onRetry={() => overviewQ.refetch()} />;

  const change = data.price.change24hPct;

  return (
    <div className="space-y-4">
      {view === "intro" ? (
        <ClaimIntro
          data={data}
          price={price}
          onStart={() => setView("claim")}
          onPay={() => setPayPickOpen(true)}
          payCount={payList.length}
          payTotal={payTotal}
          payLoaded={Boolean(list)}
        />
      ) : (
      <section className="ec-panel-top px-4 pb-4 pt-4">
        <button type="button" onClick={() => setView("intro")} className="mb-3 flex items-center gap-1 text-[12px]" style={{ color: "var(--ec-gold)" }}>
          <ArrowLeft className="h-3.5 w-3.5" />
          返回说明
        </button>
        <div className="flex items-start justify-between">
          <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>ETH 现价</div>
          <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>
            {fmtUtcTime(data.price.updatedAt)} UTC
          </div>
        </div>
        <div className="mt-1.5 flex items-end justify-between gap-3">
          <div className="ec-num min-w-0 truncate text-[34px] font-bold leading-none" style={{ color: "var(--ec-text)" }}>
            {price > 0 ? fmtAmount(price) : "--"}
            <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
          </div>
          <div className="ec-num pb-0.5 text-base font-bold" style={{ color: changeColor(change) }}>{changeText(change)}</div>
        </div>
        {data.price.paused && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]" style={{ color: "var(--ec-warn)", backgroundColor: "rgba(245, 165, 36, 0.1)" }}>
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
            <span>{data.price.pauseReason || "行情异常，暂停购买与结算"}</span>
          </div>
        )}

        <div className="ec-divider my-3.5 border-t" />

        {/* 档位 */}
        <div className="flex items-center justify-between">
          <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>档位</span>
          <div className="flex rounded-full p-0.5" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)" }}>
            {(["standard", "experience"] as EthClaimTier[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => changeTier(t)}
                className="rounded-full px-3.5 py-1 text-[12px] font-semibold transition-colors"
                style={tier === t ? { backgroundColor: "var(--ec-gold)", color: "#1A1408" } : { color: "var(--ec-muted)" }}
              >
                {ETH_CLAIM_TIER_LABEL[t]}
              </button>
            ))}
          </div>
        </div>

        {/* 数量 */}
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>购买数量</span>
          <div className="flex items-center gap-3">
            <span className="text-[11px] ec-num" style={{ color: "var(--ec-muted)" }}>1–{Math.max(1, tierMax)}</span>
            <button
              type="button"
              aria-label="减少数量"
              onClick={() => setQty(Math.max(1, currentQty - 1))}
              disabled={currentQty <= 1}
              className="flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-30"
              style={{ border: "1px solid var(--ec-border-strong)", color: "var(--ec-gold)" }}
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              aria-label="购买数量"
              inputMode="numeric"
              value={String(currentQty)}
              onChange={(e) => setQtyDraft(e.target.value)}
              className="ec-input ec-num h-9 w-16 text-center text-lg font-bold"
            />
            <button
              type="button"
              aria-label="增加数量"
              onClick={() => setQty(Math.min(Math.max(1, tierMax), currentQty + 1))}
              disabled={currentQty >= tierMax}
              className="flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-30"
              style={{ border: "1px solid var(--ec-border-strong)", color: "var(--ec-gold)" }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="ec-divider my-3.5 border-t" />

        {/* 入场金额 */}
        <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>入场金额 · {pctText(entryBps)}</div>
        <div className="ec-num mt-0.5 text-[30px] font-bold leading-tight" style={{ color: "var(--ec-gold-strong)" }}>
          {price > 0 ? fmtAmount(entryAmount) : "--"}
          <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-2 text-[12px]">
          <div className="ec-num">
            <span style={{ color: "var(--ec-muted)" }}>杠杆 </span>
            <span className="font-bold" style={{ color: "var(--ec-text)" }}>{fmtLeverage(leverage)} 倍</span>
          </div>
          {safetyEnabled && (
            <div className="ec-num text-right">
              <span style={{ color: "var(--ec-muted)" }}>安全线 </span>
              <span className="font-bold" style={{ color: "var(--ec-warn)" }}>{fmtSmart(safetyPrice)} U</span>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-1" style={{ color: "var(--ec-muted)" }}>
            <Wallet className="h-3.5 w-3.5" />
            钱包可用
          </span>
          <span className="ec-num font-semibold" style={{ color: "var(--ec-text)" }}>{fmtAmount(data.wallet.available)} U</span>
        </div>

        <button
          type="button"
          onClick={handleClaimClick}
          disabled={createMut.isPending || !data.price.price}
          className="ec-btn-primary mt-4 h-12 w-full text-base"
        >
          {createMut.isPending ? "购买中" : "立即购买"}
        </button>
        {blockReason && (
          <p className="mt-2 text-center text-[12px]" style={{ color: "var(--ec-warn)" }}>{blockReason}</p>
        )}
      </section>
      )}

      {/* 管理员入口 */}
      {data.isAdmin && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onOpenConfig} className="ec-btn-ghost flex h-10 items-center justify-center gap-1.5 text-[13px]">
            <Settings2 className="h-4 w-4" />
            参数设置
          </button>
          <button type="button" onClick={onOpenRecords} className="ec-btn-ghost flex h-10 items-center justify-center gap-1.5 text-[13px]">
            <Receipt className="h-4 w-4" />
            资金记录
          </button>
        </div>
      )}

      {/* 我的购买 */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-[15px] font-semibold">我的购买</h2>
          <span className="ec-num text-[12px]" style={{ color: "var(--ec-muted)" }}>
            {list ? `${list.claims.length} 个` : ""}
          </span>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2" style={{ scrollbarWidth: "none" }}>
          <button
            type="button"
            onClick={() => setStatusFilter(null)}
            className={`ec-chip flex-shrink-0 px-3 py-1 text-[12px] ${statusFilter == null ? "ec-chip-active" : ""}`}
          >
            全部
          </button>
          {STATUS_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`ec-chip flex-shrink-0 px-3 py-1 text-[12px] ${statusFilter === s ? "ec-chip-active" : ""}`}
            >
              {ETH_CLAIM_STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        {claimsQ.isLoading ? (
          <LoadingPanel text="加载购买" />
        ) : claimsQ.error ? (
          <ErrorPanel message={claimsQ.error.message} onRetry={() => claimsQ.refetch()} />
        ) : !list || list.claims.length === 0 ? (
          <div className="ec-panel px-4 py-8 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>
            {statusFilter ? "没有该状态的购买" : "还没有购买"}
          </div>
        ) : (
          <div className="space-y-2">
            {list.claims.map((c) => (
              <ClaimCard key={c.id} claim={c} onClick={() => onOpenClaim(c.id)} />
            ))}
          </div>
        )}
      </section>

      {/* 认领确认弹窗：风险提示必须在确认前完整展示 */}
      {confirmOpen && (
        <ClaimConfirmDialog
          qty={currentQty}
          tier={tier}
          price={price}
          entryAmount={entryAmount}
          entryBps={entryBps}
          safetyEnabled={safetyEnabled}
          walletAvailable={data.wallet.available}
          pending={createMut.isPending}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => createMut.mutate({ qty: currentQty, tier })}
        />
      )}

      {payPickOpen && (
        <PayPickSheet
          claims={payList}
          loading={claimsQ.isLoading}
          onClose={() => setPayPickOpen(false)}
          onPick={(id) => { setPayPickOpen(false); onOpenClaim(id, true); }}
        />
      )}
    </div>
  );
}

function ClaimCard({ claim, onClick }: { claim: ClaimView; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="ec-panel block w-full p-4 text-left active:opacity-90">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="ec-num text-[15px] font-bold">ETH × {claim.qty}</span>
          <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ color: "var(--ec-gold)", backgroundColor: "var(--ec-gold-soft)" }}>
            {ETH_CLAIM_TIER_LABEL[claim.tier]}
          </span>
          {claim.displayName && <span className="truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>{claim.displayName}</span>}
        </div>
        <StatusBadge status={claim.status} label={claim.statusLabel} />
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <RowItem label="购买价" value={`${fmtAmount(claim.p0)} U`} />
        <RowItem label="当前权益" value={`${fmtAmount(claim.equity)} U`} tone="var(--ec-gold-strong)" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <ProgressBar value={claim.progress} />
        <span className="ec-num w-12 text-right text-[12px] font-semibold" style={{ color: "var(--ec-gold)" }}>
          {fmtPctRatio(claim.progress, 1)}
        </span>
      </div>
    </button>
  );
}

function PayPickSheet({ claims, loading, onClose, onPick }: {
  claims: ClaimView[];
  loading: boolean;
  onClose: () => void;
  onPick: (id: number) => void;
}) {
  return (
    <BottomSheet open onClose={onClose} title="支付尾款">
      {loading ? (
        <LoadingPanel text="加载尾款" />
      ) : claims.length === 0 ? (
        <p className="py-8 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>暂无待付尾款</p>
      ) : (
        <div className="space-y-2">
          {claims.map((c) => {
            const due = Math.max(0, c.p0 * c.qty - c.totalPaid);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onPick(c.id)}
                className="ec-panel flex w-full items-center gap-3 p-3.5 text-left active:opacity-90"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="ec-num text-[15px] font-bold">ETH × {c.qty}</span>
                    <span className="ec-num text-[11px]" style={{ color: "var(--ec-muted)" }}>已付 {fmtPctRatio(c.progress, 1)}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <ProgressBar value={c.progress} />
                    <span className="shrink-0 text-[11px]" style={{ color: "var(--ec-muted)" }}>尾款</span>
                    <span className="ec-num shrink-0 text-[15px] font-bold" style={{ color: "var(--ec-gold-strong)" }}>{fmtAmount(due)} U</span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "var(--ec-muted)" }} />
              </button>
            );
          })}
        </div>
      )}
    </BottomSheet>
  );
}

function ClaimConfirmDialog({ qty, tier, price, entryAmount, entryBps, safetyEnabled, walletAvailable, pending, onCancel, onConfirm }: {
  qty: number;
  tier: EthClaimTier;
  price: number;
  entryAmount: number;
  entryBps: number;
  safetyEnabled: boolean;
  walletAvailable: number;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const leverage = entryBps > 0 ? 10_000 / entryBps : 0;
  const safetyPrice = price * (1 - entryBps / 10_000);
  const remain = walletAvailable - entryAmount;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-4" style={{ backgroundColor: "var(--ec-overlay)" }}>
      <div className="w-full max-w-[420px] rounded-3xl p-5" style={{ backgroundColor: "var(--ec-surface)", border: "1px solid var(--ec-border-strong)" }}>
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" style={{ color: "var(--ec-warn)" }} />
          <h3 className="text-base font-bold">购买确认</h3>
        </div>
        <div className="mt-3 flex items-center justify-between text-[12px]">
          <span style={{ color: "var(--ec-muted)" }}>{ETH_CLAIM_TIER_LABEL[tier]}</span>
          <span className="ec-num" style={{ color: "var(--ec-muted)" }}>入场后余额 {fmtAmount(remain)} U</span>
        </div>
        <div className="mt-3 space-y-3 rounded-2xl p-4 text-[14px] leading-relaxed" style={{ backgroundColor: "var(--ec-surface-2)" }}>
          <p>入场 <b className="ec-num" style={{ color: "var(--ec-gold-strong)" }}>{fmtSmart(entryAmount)} U</b>，购买 <b className="ec-num">{qty} 个 ETH</b>，价格 <b className="ec-num">{fmtSmart(price)} U</b>。</p>
          <p><b className="ec-num" style={{ color: "var(--ec-up)" }}>{fmtLeverage(leverage)} 倍杠杆</b>，涨了归你。</p>
          {safetyEnabled && (
            <p>跌破 <b className="ec-num" style={{ color: "var(--ec-warn)" }}>{fmtSmart(safetyPrice)} U</b> 自动结束，<b style={{ color: "var(--ec-danger)" }}>已付不退</b>。</p>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} disabled={pending} className="ec-btn-ghost h-11 text-[14px]">取消</button>
          <button type="button" onClick={onConfirm} disabled={pending} className="ec-btn-primary h-11 text-[14px]">
            {pending ? "购买中" : "确认购买"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 详情 ──────────────────────────────────────────────────────────────────

function ClaimDetail({ claimId, autoPay, onOpenRecords }: { claimId: number; autoPay: boolean; onOpenRecords: () => void }) {
  const { user } = useAuth();
  const detailQ = trpc.ethClaim.getClaim.useQuery({ claimId }, {
    enabled: Boolean(user) && Number.isFinite(claimId) && claimId > 0,
    refetchInterval: 15_000,
    retry: 1,
  });
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, { enabled: Boolean(user), staleTime: 15_000 });
  const [payOpen, setPayOpen] = useState(autoPay);
  // 从“支付尾款”列表进入时自动打开支付面板；打开后去掉 URL 参数，刷新不再弹出。
  useEffect(() => {
    if (!autoPay) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [autoPay]);
  const [sellOpen, setSellOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const utils = trpc.useUtils();

  const refresh = () => {
    utils.ethClaim.getClaim.invalidate({ claimId });
    utils.ethClaim.listClaims.invalidate();
    utils.ethClaim.overview.invalidate();
    utils.ethClaim.entries.invalidate();
  };
  const payMut = trpc.ethClaim.pay.useMutation({
    onSuccess: () => { toast.success("追加成功，已从钱包余额扣除"); setPayOpen(false); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const sellMut = trpc.ethClaim.sell.useMutation({
    onSuccess: (res) => { toast.success(`卖出成功，卖出款 ${fmtSmart(res.proceeds)} U`); setSellOpen(false); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const withdrawMut = trpc.ethClaim.withdraw.useMutation({
    onSuccess: (res) => {
      toast.success(res.status === "closed" ? "已全额提现，购买关闭" : "提现成功，已退回钱包余额");
      setWithdrawOpen(false);
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  if (!user) return <LoginRequired />;
  if (!Number.isFinite(claimId) || claimId <= 0) return <ErrorPanel message="购买编号无效" />;
  if (detailQ.isLoading) return <LoadingPanel text="加载购买详情" />;
  if (detailQ.error) return <ErrorPanel message={detailQ.error.message} onRetry={() => detailQ.refetch()} />;
  const data = detailQ.data as ClaimDetailData | undefined;
  if (!data) return <ErrorPanel message="数据加载失败" onRetry={() => detailQ.refetch()} />;

  const c = data.claim;
  const price = Number(data.price ?? c.price ?? 0);
  const change = data.change24hPct;
  const safetyEnabled = data.config.safetyLine.enabled;
  const canPay = c.status === "active" || c.status === "full_paid";
  const canSell = c.status === "active" || c.status === "full_paid";
  const canWithdraw = (c.status === "settled" || c.status === "terminated") && c.withdrawable > 0.000000005;
  const walletAvailable = overviewQ.data?.wallet.available ?? null;
  const target = c.p0 * c.qty;
  const dropToSafetyPct = c.safetyPrice != null && c.safetyPrice > 0 && price > 0
    ? Math.max(0, 1 - c.safetyPrice / price)
    : null;

  return (
    <div className="space-y-4">
      {!data.isOwnerView && c.displayName && (
        <div className="rounded-xl px-3 py-2 text-[12px]" style={{ color: "var(--ec-warn)", backgroundColor: "rgba(245,165,36,0.1)" }}>
          管理员查看 {c.displayName} 的购买
        </div>
      )}

      <section className="ec-panel-top px-4 pb-4 pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[12px]" style={{ color: "var(--ec-muted)" }}>
            {ETH_CLAIM_TIER_LABEL[c.tier]} · ETH × {c.qty}
          </span>
          <StatusBadge status={c.status} label={c.statusLabel} size="lg" />
        </div>

        <div className="mt-4 text-[12px]" style={{ color: "var(--ec-muted)" }}>
          {c.status === "terminated" ? "剩余可提现" : "当前权益"}
        </div>
        <div className="ec-num text-[38px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
          {fmtAmount(c.status === "terminated" ? c.withdrawable : c.equity)}
          <span className="ml-1 text-base font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <ProgressBar value={c.progress} />
          <span className="ec-num w-14 text-right text-[13px] font-bold" style={{ color: "var(--ec-gold)" }}>{fmtPctRatio(c.progress, 1)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px]" style={{ color: "var(--ec-muted)" }}>
          <span>已付 ÷ {fmtAmount(target)} U</span>
          {c.status === "active" && c.progress < 1 - 1e-9 && (
            <span className="ec-num">尾款 {fmtAmount(target - c.totalPaid)} U</span>
          )}
        </div>

        <div className="ec-divider my-4 border-t" />
        <div className="grid grid-cols-2 gap-y-3.5">
          <RowItem label="客户资金" value={`${fmtAmount(c.balance)} U`} large />
          <RowItem label="累计付款" value={`${fmtAmount(c.totalPaid)} U`} />
          <RowItem label="购买价" value={`${fmtAmount(c.p0)} U`} />
          <RowItem label="数量" value={`${c.qty} 个`} />
        </div>

        <div className="ec-divider my-4 border-t" />
        <div className="grid grid-cols-3 gap-2">
          <RowItem label="公司时间" value={`${fmtAmount(c.companyTime, 0)} 时元`} />
          <RowItem label="客户时间" value={`${fmtAmount(c.clientTime, 0)} 时元`} />
          <RowItem
            label="剩余时间费"
            value={c.settleDays != null ? `${fmtDays(c.settleDays)} 天` : c.status === "active" && !c.ctFrozen ? "对拼中" : c.gap <= 0 ? "0 天" : "--"}
            tone="var(--ec-gold)"
          />
        </div>

        {c.status === "active" && safetyEnabled && c.safetyPrice != null && (
          <>
            <div className="ec-divider my-4 border-t" />
            <div className="flex items-center justify-between text-[12px]">
              <span style={{ color: "var(--ec-muted)" }}>安全线 · 跌破结束</span>
              <span className="ec-num font-bold" style={{ color: "var(--ec-warn)" }}>
                {c.safetyPrice > 0 ? fmtAmount(c.safetyPrice) : "--"} U
                {dropToSafetyPct != null && <span className="ml-1.5 font-normal">−{fmtPctRatio(dropToSafetyPct, 1)}</span>}
              </span>
            </div>
          </>
        )}

        {c.status === "sold" && c.soldAt && (
          <>
            <div className="ec-divider my-4 border-t" />
            <div className="space-y-1.5 text-[12px]">
              <div className="flex justify-between"><span style={{ color: "var(--ec-muted)" }}>卖出时间</span><span className="ec-num">{fmtDateTime(c.soldAt)}</span></div>
              <div className="flex justify-between"><span style={{ color: "var(--ec-muted)" }}>卖出款（已计入 M）</span><span className="ec-num">{fmtAmount(c.saleProceeds ?? 0)} U</span></div>
            </div>
          </>
        )}

        {c.status === "terminated" && c.terminatedAt && (
          <>
            <div className="ec-divider my-4 border-t" />
            <div className="space-y-1.5 text-[12px]">
              <div className="flex justify-between"><span style={{ color: "var(--ec-muted)" }}>终止时间</span><span className="ec-num">{fmtDateTime(c.terminatedAt)}</span></div>
              <div className="flex justify-between"><span style={{ color: "var(--ec-muted)" }}>终止结算价</span><span className="ec-num">{fmtAmount(c.terminatedPrice ?? 0)} U</span></div>
            </div>
          </>
        )}

        {(c.status === "settled" || c.status === "closed") && (
          <>
            <div className="ec-divider my-4 border-t" />
            <div className="flex justify-between text-[12px]">
              <span style={{ color: "var(--ec-muted)" }}>{c.status === "closed" ? "已提现" : "可提现金额"}</span>
              <span className="ec-num font-bold" style={{ color: "var(--ec-success)" }}>
                {fmtAmount(c.status === "closed" ? c.withdrawnTotal : c.withdrawable)} U
              </span>
            </div>
          </>
        )}

        <div className="ec-divider my-4 border-t" />
        <div className="flex items-center justify-between text-[12px]">
          <span style={{ color: "var(--ec-muted)" }}>当前市价</span>
          <span className="ec-num font-bold" style={{ color: "var(--ec-text)" }}>
            {price > 0 ? fmtAmount(price) : "--"} U
            <span className="ml-1.5" style={{ color: changeColor(change) }}>{changeText(change)}</span>
          </span>
        </div>
        <div className="mt-1 text-[10px]" style={{ color: "var(--ec-muted)" }}>
          最近结算 {c.lastSettleDate}（UTC）{data.pricePaused ? ` · ${data.pricePauseReason ?? "行情异常"}` : ""}
        </div>

        {(canPay || canSell || canWithdraw) && (
          <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${[canPay, canSell, canWithdraw].filter(Boolean).length}, minmax(0, 1fr))` }}>
            {canPay && (
              <button type="button" onClick={() => setPayOpen(true)} className="ec-btn-primary h-11 text-[15px]">
                {c.progress < 1 - 1e-9 ? "支付尾款" : "追加资金"}
              </button>
            )}
            {canSell && (
              <button type="button" onClick={() => setSellOpen(true)} disabled={!data.price} className="ec-btn-ghost h-11 text-[15px]">卖出</button>
            )}
            {canWithdraw && (
              <button type="button" onClick={() => setWithdrawOpen(true)} className="ec-btn-primary h-11 text-[15px]">提现</button>
            )}
          </div>
        )}
        {(c.status === "settled" || c.status === "terminated") && !canWithdraw && (
          <p className="mt-4 text-center text-[12px]" style={{ color: "var(--ec-muted)" }}>暂无可提现</p>
        )}
      </section>

      {/* 最近结算 */}
      <section>
        <h2 className="mb-2 px-1 text-[15px] font-semibold">最近结算</h2>
        <div className="ec-panel overflow-hidden">
          {data.snapshots.length === 0 ? (
            <div className="px-4 py-5 text-center text-[12px]" style={{ color: "var(--ec-muted)" }}>
              {c.status === "active" ? "次日 00:00 UTC 开始结算" : "暂无结算记录"}
            </div>
          ) : (
            <table className="w-full text-[12px]">
              <thead>
                <tr style={{ color: "var(--ec-muted)" }}>
                  <th className="px-3 py-2 text-left font-normal">日期</th>
                  <th className="px-2 py-2 text-right font-normal">价格</th>
                  <th className="px-2 py-2 text-right font-normal">CT</th>
                  <th className="px-2 py-2 text-right font-normal">UT</th>
                  <th className="px-2 py-2 text-right font-normal">差额</th>
                  <th className="px-3 py-2 text-right font-normal">状态</th>
                </tr>
              </thead>
              <tbody>
                {data.snapshots.map((s) => (
                  <tr key={s.date} className="ec-divider border-t">
                    <td className="ec-num px-3 py-2">{s.date.slice(5)}</td>
                    <td className="ec-num px-2 py-2 text-right">{fmtSmart(s.price)}</td>
                    <td className="ec-num px-2 py-2 text-right">{fmtAmount(s.companyTime, 0)}</td>
                    <td className="ec-num px-2 py-2 text-right">{fmtAmount(s.clientTime, 0)}</td>
                    <td className="ec-num px-2 py-2 text-right">{fmtAmount(s.gap, 0)}</td>
                    <td className="px-3 py-2 text-right">{ETH_CLAIM_STATUS_LABEL[s.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.snapshots.length > 0 && (
            <p className="px-3 pb-2 text-[11px]" style={{ color: "var(--ec-muted)" }}>单位：时元</p>
          )}
        </div>
      </section>

      {/* 本认领资金记录 */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-[15px] font-semibold">购买资金记录</h2>
          <button type="button" onClick={onOpenRecords} className="text-[12px]" style={{ color: "var(--ec-gold)" }}>全部记录</button>
        </div>
        <div className="ec-panel divide-y" style={{ borderColor: "var(--ec-border)" }}>
          {data.entries.length === 0 ? (
            <div className="px-4 py-5 text-center text-[12px]" style={{ color: "var(--ec-muted)" }}>暂无记录</div>
          ) : data.entries.map((e) => (
            <EntryLine key={e.id} entry={e as EntryRow} showClaim={false} />
          ))}
        </div>
      </section>

      {payOpen && (
        <PaySheet
          claim={c}
          minPay={data.config.product.minPay}
          maxPay={data.config.product.maxPay}
          walletAvailable={walletAvailable}
          pending={payMut.isPending}
          onClose={() => setPayOpen(false)}
          onSubmit={(amount) => payMut.mutate({ claimId: c.id, amount })}
        />
      )}

      {sellOpen && (
        <SellConfirm
          claim={c}
          price={price}
          pending={sellMut.isPending}
          onClose={() => setSellOpen(false)}
          onConfirm={() => sellMut.mutate({ claimId: c.id })}
        />
      )}

      {withdrawOpen && (
        <WithdrawSheet
          claim={c}
          withdrawMin={data.config.product.withdrawMin}
          pending={withdrawMut.isPending}
          onClose={() => setWithdrawOpen(false)}
          onSubmit={(amount) => withdrawMut.mutate({ claimId: c.id, amount })}
        />
      )}
    </div>
  );
}

// ── 追加资金 ──────────────────────────────────────────────────────────────

function PaySheet({ claim, minPay, maxPay, walletAvailable, pending, onClose, onSubmit }: {
  claim: ClaimView;
  minPay: string;
  maxPay: string | null;
  walletAvailable: number | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (amount: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const target = claim.p0 * claim.qty;
  const remaining = Math.max(0, target - claim.totalPaid);
  const fullPaid = remaining <= 1e-9;
  const min = Number(minPay);
  const max = maxPay ? Number(maxPay) : null;
  const amount = draft ? Number(draft) : 0;
  const hasAmount = Boolean(draft) && Number.isFinite(amount) && amount > 0;

  const progressBefore = target > 0 ? Math.min(1, claim.totalPaid / target) : 0;
  const progressAfter = target > 0 ? Math.min(1, (claim.totalPaid + (hasAmount ? amount : 0)) / target) : 0;
  const gain = progressAfter - progressBefore;
  const mAfter = claim.balance + (hasAmount ? amount : 0);
  const remainAfter = Math.max(0, remaining - (hasAmount ? amount : 0));
  const daysBefore = claim.gap > 0 && claim.balance > 0 ? claim.gap / claim.balance : 0;
  const daysAfter = claim.gap > 0 && mAfter > 0 ? claim.gap / mAfter : 0;
  const daysSaved = daysBefore - daysAfter;

  const payWord = fullPaid ? "追加" : "支付";
  let error: string | null = null;
  if (draft && (!Number.isFinite(amount) || amount <= 0)) error = "请输入正确金额";
  else if (draft && Number.isFinite(min) && amount < min) error = `单笔最低 ${fmtSmart(min)} U`;
  else if (draft && max != null && amount > max) error = `单笔不超过 ${fmtSmart(max)} U`;
  else if (draft && walletAvailable != null && amount > walletAvailable + 1e-9) error = "钱包余额不足";

  const quick: { label: string; value: string }[] = [];
  if (remaining > 0) quick.push({ label: "付清尾款", value: String(Number(remaining.toFixed(8))) });
  if (Number.isFinite(min) && min > 0) quick.push({ label: "最低金额", value: String(Number(min.toFixed(8))) });
  if (walletAvailable != null && walletAvailable > 0) quick.push({ label: "全部余额", value: String(Number(walletAvailable.toFixed(8))) });

  const submit = () => {
    if (remaining > 0 && Math.abs(amount - remaining) <= 1e-6) return onSubmit(remaining.toFixed(8));
    if (walletAvailable != null && walletAvailable > 0 && Math.abs(amount - walletAvailable) <= 1e-6) return onSubmit(walletAvailable.toFixed(8));
    onSubmit(draft);
  };

  const beforePct = progressBefore * 100;
  const gainPct = Math.max(0, Math.min(1 - progressBefore, gain)) * 100;

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={fullPaid ? "追加资金" : "支付尾款"}
      footer={
        <>
          <div className="mb-2.5 flex items-center justify-between text-[12px]">
            <span className="flex items-center gap-1" style={{ color: "var(--ec-muted)" }}>
              <Wallet className="h-3.5 w-3.5" />
              钱包可用
            </span>
            <span className="ec-num font-semibold" style={{ color: "var(--ec-text)" }}>{walletAvailable == null ? "--" : `${fmtAmount(walletAvailable)} U`}</span>
          </div>
          {error && <p className="mb-2 text-center text-[12px]" style={{ color: "var(--ec-danger)" }}>{error}</p>}
          <button
            type="button"
            disabled={pending || !hasAmount || Boolean(error)}
            onClick={submit}
            className="ec-btn-primary h-12 w-full text-base"
          >
            {pending ? `${payWord}中` : hasAmount ? `确认${payWord} ${fmtAmount(amount)} U` : `确认${payWord}`}
          </button>
        </>
      }
    >
      {/* 当前状态与追加后结果 */}
      <div className="ec-panel-top p-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px]" style={{ color: "var(--ec-muted)" }}>{fullPaid ? "剩余时间费" : "已付进度"}</div>
            <div className="ec-num mt-1 text-[28px] font-bold leading-none">
              {fullPaid ? `${fmtDays(daysBefore)} 天` : fmtPctRatio(progressBefore, 1)}
            </div>
          </div>
          <ArrowRight className="mb-1.5 h-4 w-4 shrink-0" style={{ color: "var(--ec-muted)" }} />
          <div className="min-w-0 text-right">
            <div className="text-[12px]" style={{ color: "var(--ec-gold)" }}>{fullPaid ? "追加后" : "支付后"}</div>
            <div className="ec-num mt-1 text-[28px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
              {!hasAmount ? "--" : fullPaid ? `${fmtDays(daysAfter)} 天` : fmtPctRatio(progressAfter, 1)}
            </div>
          </div>
        </div>
        {!fullPaid && (
          <div className="ec-progress-track relative mt-3 h-2 w-full">
            <div className="absolute inset-y-0 left-0" style={{ width: `${beforePct}%`, backgroundColor: "var(--ec-gold)", opacity: 0.45 }} />
            {hasAmount && (
              <div className="absolute inset-y-0" style={{ left: `${beforePct}%`, width: `${gainPct}%`, backgroundColor: "var(--ec-gold-strong)" }} />
            )}
          </div>
        )}
        {hasAmount && (fullPaid ? daysSaved > 0.05 : gain > 0.0005) && (
          <div className="mt-2.5 flex justify-end">
            <span className="ec-num rounded-full px-2 py-0.5 text-[12px] font-bold" style={{ color: "var(--ec-gold-strong)", backgroundColor: "var(--ec-gold-soft)" }}>
              {fullPaid ? `缩短 ${fmtDays(daysSaved)} 天` : `提升 ${fmtPctRatio(gain, 1)}`}
            </span>
          </div>
        )}
      </div>

      {/* 金额输入 */}
      <div className="mt-4 text-[13px] font-semibold">{fullPaid ? "追加金额" : "尾款金额"}</div>
      <div className="ec-input mt-2 flex h-16 items-center px-3.5">
        <input
          autoFocus
          aria-label="尾款金额"
          inputMode="decimal"
          placeholder="0"
          value={draft}
          onChange={(e) => { if (isAmountDraft(e.target.value)) setDraft(e.target.value); }}
          className="ec-num h-full min-w-0 flex-1 bg-transparent text-[34px] font-bold outline-none"
          style={{ color: "var(--ec-text)" }}
        />
        <span className="mr-1 text-base font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
        {draft && (
          <button type="button" aria-label="清空金额" onClick={() => setDraft("")} className="p-1" style={{ color: "var(--ec-muted)" }}>
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {quick.map((q) => (
          <button key={q.label} type="button" onClick={() => setDraft(q.value)} className={`ec-chip px-3 py-1 text-[12px] ${draft === q.value ? "ec-chip-active" : ""}`}>{q.label}</button>
        ))}
      </div>

      {/* 追加前 → 追加后 */}
      <div className="mt-4 space-y-3 rounded-2xl p-3.5" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)" }}>
        <CompareLine
          label={fullPaid ? "剩余时间费" : "尾款"}
          before={fullPaid ? `${fmtDays(daysBefore)} 天` : `${fmtAmount(remaining)} U`}
          after={hasAmount ? (fullPaid ? `${fmtDays(daysAfter)} 天` : `${fmtAmount(remainAfter)} U`) : "--"}
          badge={hasAmount && !fullPaid && amount >= remaining - 1e-9 ? "付满" : undefined}
        />
        <CompareLine
          label="每日抵扣"
          before={`${fmtAmount(claim.balance)} 时元`}
          after={hasAmount ? `${fmtAmount(mAfter)} 时元` : "--"}
          badge={hasAmount ? `+${fmtAmount(amount)}` : undefined}
        />
      </div>
    </BottomSheet>
  );
}

function CompareLine({ label, before, after, badge }: { label: string; before: string; after: string; badge?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[13px]">
      <span className="shrink-0" style={{ color: "var(--ec-muted)" }}>{label}</span>
      <span className="flex min-w-0 items-center justify-end gap-1.5">
        <span className="ec-num truncate" style={{ color: "var(--ec-muted)" }}>{before}</span>
        <ArrowRight className="h-3 w-3 shrink-0" style={{ color: "var(--ec-muted)" }} />
        <span className="ec-num truncate font-bold" style={{ color: "var(--ec-gold-strong)" }}>{after}</span>
        {badge && (
          <span className="ec-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ color: "var(--ec-gold-strong)", backgroundColor: "var(--ec-gold-line)" }}>
            {badge}
          </span>
        )}
      </span>
    </div>
  );
}

// ── 卖出确认（全屏） ──────────────────────────────────────────────────────

function SellConfirm({ claim, price, pending, onClose, onConfirm }: {
  claim: ClaimView;
  price: number;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const saleAmount = price * claim.qty;
  const mAfter = claim.balance + saleAmount;
  const days = claim.gap > 0 && mAfter > 0 ? claim.gap / mAfter : 0;
  const withdrawableAfter = mAfter - claim.p0 * claim.qty;
  return (
    <FullScreenSheet
      open
      onClose={onClose}
      title="卖出确认"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} disabled={pending} className="ec-btn-ghost h-12 text-base">暂不卖出</button>
          <button type="button" onClick={onConfirm} disabled={pending} className="ec-btn-primary h-12 text-base">
            {pending ? "卖出中" : "确认卖出"}
          </button>
        </div>
      }
    >
      <div className="ec-panel-top p-4">
        <div className="ec-num text-3xl font-bold">{claim.qty} <span className="text-base font-semibold" style={{ color: "var(--ec-muted)" }}>个 ETH</span></div>
        <div className="ec-num mt-1 text-[12px]" style={{ color: "var(--ec-muted)" }}>按市价 {fmtAmount(price)} U</div>

        <div className="ec-divider my-4 border-t" />
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>卖出金额</span>
            <span className="ec-num text-lg font-bold" style={{ color: "var(--ec-up)" }}>{fmtAmount(saleAmount)} U</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>时间费余额</span>
            <span className="ec-num text-lg font-bold">{fmtAmount(claim.gap, 0)} 时元</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>卖出后每日抵扣</span>
            <span className="ec-num text-lg font-bold">{fmtAmount(mAfter)} 时元</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>预计还清</span>
            <span className="ec-num text-lg font-bold" style={{ color: "var(--ec-gold)" }}>{fmtDays(days)} 天</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>预计可提现</span>
            <span className="ec-num text-lg font-bold" style={{ color: withdrawableAfter > 0 ? "var(--ec-success)" : "var(--ec-muted)" }}>
              {withdrawableAfter > 0 ? `${fmtAmount(withdrawableAfter)} U` : "暂无"}
            </span>
          </div>
        </div>
      </div>

      <p className="mt-4 rounded-2xl p-4 text-[13px]" style={{ backgroundColor: "var(--ec-surface)", border: "1px solid var(--ec-border)", color: "var(--ec-warn)" }}>
        卖出款留在公司抵扣时间，卖出后不再享受涨跌收益。
      </p>
    </FullScreenSheet>
  );
}

// ── 提现 ──────────────────────────────────────────────────────────────────

function WithdrawSheet({ claim, withdrawMin, pending, onClose, onSubmit }: {
  claim: ClaimView;
  withdrawMin: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (amount: string) => void;
}) {
  const withdrawableText = claim.withdrawable.toFixed(8);
  const withdrawableShort = String(Number(withdrawableText));
  const [draft, setDraft] = useState(withdrawableShort);
  const amount = Number(draft || 0);
  const min = Number(withdrawMin);
  const remain = claim.withdrawable - amount;
  let error: string | null = null;
  if (!draft || !Number.isFinite(amount) || amount <= 0) error = "请输入提现金额";
  else if (amount > claim.withdrawable + 1e-9) error = `可提现余额不足，最多 ${fmtAmount(claim.withdrawable)} U`;
  else if (remain > 1e-9 && remain < min - 1e-9) error = `剩余金额低于最低提现 ${fmtSmart(min)} U，请全额提现`;

  return (
    <BottomSheet open onClose={onClose} title="提现">
      <div className="text-[12px]" style={{ color: "var(--ec-muted)" }}>可提现金额</div>
      <div className="ec-num mt-0.5 text-2xl font-bold" style={{ color: "var(--ec-success)" }}>{fmtAmount(claim.withdrawable)} U</div>
      <div className="ec-input mt-3 flex h-12 items-center px-3">
        <input
          aria-label="提现金额"
          inputMode="decimal"
          value={draft}
          onChange={(e) => { if (isAmountDraft(e.target.value)) setDraft(e.target.value); }}
          className="ec-num h-full min-w-0 flex-1 bg-transparent text-xl font-bold outline-none"
          style={{ color: "var(--ec-text)" }}
        />
        <span className="text-sm" style={{ color: "var(--ec-muted)" }}>U</span>
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => setDraft(withdrawableShort)} className="ec-chip ec-chip-active px-3 py-1 text-[12px]">全部提现</button>
        <button type="button" onClick={() => setDraft(String(Math.floor(claim.withdrawable / 2 * 100) / 100))} className="ec-chip px-3 py-1 text-[12px]">一半</button>
      </div>
      <p className="mt-3 text-[12px]" style={{ color: "var(--ec-muted)" }}>
        退回钱包余额，最低 {fmtSmart(min)} U
      </p>
      {error && <p className="mt-2 text-[12px]" style={{ color: "var(--ec-danger)" }}>{error}</p>}
      <button
        type="button"
        disabled={pending || Boolean(error)}
        onClick={() => onSubmit(Math.abs(amount - claim.withdrawable) <= 1e-6 ? withdrawableText : draft)}
        className="ec-btn-primary mt-4 h-12 w-full text-base"
      >
        {pending ? "提现中" : "确认提现"}
      </button>
    </BottomSheet>
  );
}

// ── 资金记录 ──────────────────────────────────────────────────────────────

function ClaimRecords() {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const claimIdParam = new URLSearchParams(location.split("?")[1] ?? "").get("claimId");
  const claimId = claimIdParam && /^\d+$/.test(claimIdParam) ? Number(claimIdParam) : null;
  const entriesQ = trpc.ethClaim.entries.useQuery({ claimId }, { enabled: Boolean(user), retry: 1 });

  if (!user) return <LoginRequired />;
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button type="button" onClick={() => setLocation(location.split("?")[0])} className={`ec-chip px-3 py-1 text-[12px] ${!claimId ? "ec-chip-active" : ""}`}>全部</button>
        {claimId && <span className="ec-chip ec-chip-active px-3 py-1 text-[12px]">购买 #{claimId}</span>}
      </div>
      <div className="ec-panel divide-y" style={{ borderColor: "var(--ec-border)" }}>
        {entriesQ.isLoading ? (
          <LoadingPanel />
        ) : entriesQ.error ? (
          <ErrorPanel message={entriesQ.error.message} onRetry={() => entriesQ.refetch()} />
        ) : !entriesQ.data || entriesQ.data.entries.length === 0 ? (
          <div className="px-4 py-8 text-center text-[12px]" style={{ color: "var(--ec-muted)" }}>暂无资金记录</div>
        ) : (
          entriesQ.data.entries.map((e) => <EntryLine key={e.id} entry={e as EntryRow} showClaim />)
        )}
      </div>
    </div>
  );
}

function EntryLine({ entry, showClaim }: { entry: EntryRow; showClaim: boolean }) {
  const amount = Number(entry.amount);
  const tone = amount > 0 ? "var(--ec-gold-strong)" : amount < 0 ? "var(--ec-text)" : "var(--ec-muted)";
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold">{ETH_CLAIM_ENTRY_TYPE_LABEL[entry.type] ?? entry.type}</span>
          {showClaim && <span className="ec-num text-[11px]" style={{ color: "var(--ec-muted)" }}>购买 #{entry.claimId}</span>}
          {entry.price != null && <span className="ec-num text-[11px]" style={{ color: "var(--ec-muted)" }}>{fmtSmart(entry.price)} U</span>}
        </div>
        <div className="ec-num mt-0.5 text-[11px]" style={{ color: "var(--ec-muted)" }}>{fmtDateTime(entry.at)}</div>
        {entry.note && <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>{entry.note}</div>}
      </div>
      <div className="flex-shrink-0 text-right">
        <div className="ec-num text-[14px] font-bold" style={{ color: tone }}>{fmtSignedAmount(amount)} U</div>
        <div className="ec-num text-[11px]" style={{ color: "var(--ec-muted)" }}>余额 {fmtAmount(entry.balanceAfter)}</div>
      </div>
    </div>
  );
}

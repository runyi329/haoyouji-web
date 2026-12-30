/**
 * ETH 时间购买（52 号账本）：购买首页、我的资产、购买详情、支付尾款、卖出、提现。
 * 规则依据：《ETH 时间认领：规则书与前端开发规格》v1.0。
 * 所有业务参数来自后端 eth_claim_config，前端不做硬编码。
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, AlertTriangle, ArrowRight, CircleCheck, CircleHelp, CircleAlert, Coins, Hourglass, Lock, Minus, Plus, ReceiptText, Settings2, Unlock, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { UserAvatar } from "@/components/UserAvatar";
import {
  ETH_CLAIM_STATUS_LABEL,
  ETH_CLAIM_TIER_LABEL,
  resolveEntryBps,
  type EthClaimTier,
} from "@shared/eth-claim";
import {
  BottomSheet,
  ErrorPanel,
  FullScreenSheet,
  LoadingPanel,
  ProgressBar,
  RowItem,
  StatusBadge,
  fmtAmount,
  fmtDateTime,
  fmtDays,
  fmtPctRatio,
  fmtSmart,
  fmtUtcTime,
  isAmountDraft,
  isIntDraft,
  type ClaimDetailData,
  type ClaimView,
  type ListClaimsData,
  type OverviewData,
} from "./EthClaimShared";
import { TimeDailySheet } from "./EthClaimTimeDaily";
import EthClaimManage from "./EthClaimManage";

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
  // 点任意订单打开“时间元明细”全屏弹出框（带返回）。
  const [dailyId, setDailyId] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const seg = window.location.pathname.split("/").filter(Boolean).pop() ?? "";
    return params.get("daily") === "1" && /^\d+$/.test(seg) ? Number(seg) : null;
  });
  const [adminOpen, setAdminOpen] = useState(false);
  const ledgerId = Number(params.id);
  const base = `/ledger/${ledgerId}/eth-claim`;
  const pathname = location.split("?")[0];
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : "";
  const segment = rest.split("/").filter(Boolean)[0] ?? "";
  const isDetail = /^\d+$/.test(segment);
  const subPage = segment === "assets" || segment === "pay" ? segment : null;
  const fromParam = new URLSearchParams(window.location.search).get("from");
  const goHome = () => setLocation(base);
  const goLedger = () => setLocation(`/ledger/${ledgerId}`);

  const title = isDetail ? `购买详情 #${segment}` : subPage === "assets" ? "我的资产" : subPage === "pay" ? "支付尾款" : "";
  // 详情页返回来源页（支付尾款页 / 我的资产页 / 首页）。
  const detailBackPath = fromParam === "pay" ? `${base}/pay` : fromParam === "assets" ? `${base}/assets` : base;
  // 管理员从“账本”入口代入客户查看时，返回账本前清除代入身份。
  const { user: viewer } = useAuth();
  const clearViewAsIfAdmin = () => {
    const role = (viewer as any)?.role;
    if (role === 'super_admin' || role === 'admin' || role === 'parent') {
      try { sessionStorage.removeItem('view-as-user-id'); } catch { /* 禁用存储时只依赖 URL */ }
    }
  };
  const back = isDetail
    ? () => setLocation(detailBackPath)
    : subPage ? goHome : () => { clearViewAsIfAdmin(); goLedger(); };
  const openFrom = (origin: string) => (id: number, pay?: boolean) =>
    setLocation(`${base}/${id}?${pay ? "pay=1&" : ""}from=${origin}`);

  if (!Number.isFinite(ledgerId) || ledgerId !== ETH_CLAIM_LEDGER) {
    return (
      <div className="eth-claim-theme">
        <ErrorPanel message="ETH 时间元仅在 52 号账本开放" onRetry={goLedger} />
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
          <button type="button" onClick={back} aria-label="返回" className="shrink-0 p-1" style={{ color: "var(--ec-text)" }}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 text-center">
            {title && <div className="truncate text-[15px] font-semibold">{title}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <EthClaimAdminButton onOpen={() => setAdminOpen(true)} />
            <EthClaimWalletButton returnPath={pathname} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[480px] px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-3">
        {isDetail ? (
          <ClaimDetail
            claimId={Number(segment)}
            autoPay={typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pay") === "1"}
            backPath={detailBackPath}
          />
        ) : subPage === "assets" ? (
          <ClaimAssetsPage onOpenClaim={openFrom("assets")} onShowDaily={setDailyId} />
        ) : subPage === "pay" ? (
          <ClaimPayPage onOpenClaim={openFrom("pay")} onShowDaily={setDailyId} />
        ) : (
          <ClaimHome
            onOpenClaim={(id, pay) => setLocation(`${base}/${id}${pay ? "?pay=1" : ""}`)}
            onOpenPay={() => setLocation(`${base}/pay`)}
            onOpenAssets={() => setLocation(`${base}/assets`)}
          />
        )}
      </main>
      <TimeDailySheet claimId={dailyId} onClose={() => setDailyId(null)} />
      {adminOpen && <EthClaimManage ledgerId={ledgerId} onBack={() => setAdminOpen(false)} />}
    </div>
  );
}

/**
 * 右上角：头像 + 钱包 USDT 可用余额（参考 37 号身份头的“头像 + 钱包”格式）。
 * 购买、支付尾款、追加资金只从钱包扣 USDT，出入都体现在钱包明细里，页面不再单设资金记录。
 * 管理员与普通用户看到的完全相同。
 */
function EthClaimWalletButton({ returnPath }: { returnPath: string }) {
  const { user } = useAuth();
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, {
    enabled: Boolean(user),
    staleTime: 10_000,
    refetchInterval: 30_000,
    retry: 1,
  });
  const available = (overviewQ.data as OverviewData | undefined)?.wallet.available;

  // 账本内的身份代入只跟随当前会话；钱包子页面需从 URL 恢复，且请求头优先取 URL 的 viewAs。
  const viewAsId = useMemo(() => {
    if (typeof window === "undefined") return "";
    const fromUrl = new URLSearchParams(window.location.search).get("viewAs");
    let saved: string | null = null;
    try { saved = sessionStorage.getItem("view-as-user-id"); } catch { /* 禁用存储时只依赖 URL */ }
    const id = fromUrl && /^\d+$/.test(fromUrl) ? fromUrl : saved && /^\d+$/.test(saved) ? saved : "";
    return id && user && Number(id) === user.id ? "" : id;
  }, [user]);

  const href = `/wallet?fromLedger=52&returnTo=${encodeURIComponent(returnPath)}${viewAsId ? `&viewAs=${viewAsId}` : ""}`;
  const name = user?.name || user?.nickname || user?.username || "";
  const amount = typeof available === "number" && Number.isFinite(available)
    ? `${fmtAmount(available)} U`
    : overviewQ.isLoading ? "…" : "--";

  if (!user) {
    return (
      <a
        href={href}
        aria-label="打开钱包"
        className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 active:opacity-80"
        style={{ border: "1px solid var(--ec-border-strong)", backgroundColor: "var(--ec-surface-2)", color: "var(--ec-gold-strong)" }}
      >
        <Wallet className="h-4 w-4" />
        <span className="text-[13px] font-semibold">钱包</span>
      </a>
    );
  }

  return (
    <a
      href={href}
      aria-label={`打开${name}的钱包`}
      title="钱包：购买只从钱包扣 USDT"
      className="flex shrink-0 items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2.5 active:opacity-80"
      style={{ border: "1px solid var(--ec-border-strong)", backgroundColor: "var(--ec-surface-2)" }}
    >
      <UserAvatar
        size="sm"
        username={user?.username}
        nickname={user?.nickname}
        avatar={user?.avatar}
        className="shrink-0"
        style={{ border: "1.5px solid var(--ec-gold)" }}
      />
      <div className="grid min-w-0 leading-tight">
        <span className="max-w-[72px] truncate text-[10px]" style={{ color: "var(--ec-muted)" }}>{name || "钱包"}</span>
        <span className="ec-num whitespace-nowrap text-[12px] font-bold" style={{ color: "var(--ec-gold-strong)" }}>{amount}</span>
      </div>
    </a>
  );
}

/** 管理员入口：仅 isAdmin 显示，放在头像左侧。 */
function EthClaimAdminButton({ onOpen }: { onOpen: () => void }) {
  const { user } = useAuth();
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, { enabled: Boolean(user), staleTime: 30_000, retry: 1 });
  if (!user || !(overviewQ.data as OverviewData | undefined)?.isAdmin) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="时间元管理"
      className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 active:opacity-80"
      style={{ border: "1px solid var(--ec-gold)", backgroundColor: "var(--ec-gold-soft)", color: "var(--ec-gold-strong)" }}
    >
      <Settings2 className="h-4 w-4" />
      <span className="text-[13px] font-semibold">管理</span>
    </button>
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

function fmtPrice(value: string | number | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "--";
  return n.toFixed(2);
}

function CoinPriceCell({ icon, name, symbol, value, change, divider }: {
  icon: ReactNode;
  name: string;
  symbol: string;
  value: string | number | null | undefined;
  change: string | null | undefined;
  divider?: boolean;
}) {
  return (
    <div className={divider ? "border-l pl-3.5" : "pr-3.5"} style={divider ? { borderColor: "var(--ec-line-thin)" } : undefined}>
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="text-[13px] font-semibold" style={{ color: "var(--ec-text)" }}>{name}</span>
        <span className="text-[11px] font-medium" style={{ color: "var(--ec-muted)" }}>{symbol}</span>
      </div>
      <div className="mt-1.5 flex items-end gap-1">
        <span className="ec-num min-w-0 truncate text-[24px] font-bold leading-none" style={{ color: "var(--ec-text)" }}>{fmtPrice(value)}</span>
        <span className="pb-px text-[12px] font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
      </div>
      <div className="mt-1.5 flex items-center gap-1 text-[12px]">
        <span style={{ color: "var(--ec-muted)" }}>24h</span>
        <span className="ec-num font-bold" style={{ color: changeColor(change) }}>{changeText(change)}</span>
      </div>
    </div>
  );
}

/** Solana 圆形图标。 */
function SolIcon({ size = 18 }: { size?: number }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full"
      style={{ width: size, height: size, border: "1px solid rgba(255, 255, 255, 0.32)" }}
    >
      <img
        src="/sol-circle-icon.webp"
        alt=""
        aria-hidden="true"
        className="h-full w-full rounded-full object-cover"
        style={{ transform: "scale(1.14)" }}
      />
    </span>
  );
}

function CoinIcon({ symbol, size = 28 }: { symbol?: "ETH" | "SOL" | null; size?: number }) {
  return symbol === "SOL" ? <SolIcon size={size} /> : <EthIcon size={size} />;
}

const COIN_TABS: Array<{ s: "ETH" | "SOL"; name: string }> = [
  { s: "ETH", name: "以太坊" },
  { s: "SOL", name: "Solana" },
];

function ClaimIntro({ data, price, totalOwed, onHelp }: { data: OverviewData; price: number; totalOwed: number; onHelp: () => void }) {
  const sol = data.sol;
  return (
    <section className="ec-panel-top px-4 pb-4 pt-3.5">
      <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--ec-muted)" }}>
        <span>市场现价</span>
        <span>{fmtUtcTime(data.price.updatedAt)} UTC</span>
      </div>
      <div className="mt-2 grid grid-cols-2">
        <CoinPriceCell
          icon={<EthIcon size={18} />}
          name="以太坊"
          symbol="ETH"
          value={price}
          change={data.price.change24hPct}
        />
        <CoinPriceCell
          divider
          icon={<SolIcon size={18} />}
          name="Solana"
          symbol="SOL"
          value={sol?.price}
          change={sol?.change24hPct}
        />
      </div>
      <div className="mt-3.5 flex items-center gap-1.5" style={{ borderTop: "1px solid var(--ec-line-thin)", paddingTop: 12 }}>
        <span className="whitespace-nowrap text-[20px] font-bold leading-tight">时间元</span>
        {/* 时间元贷款：以太坊 + Solana 每一张订单的尚欠相加（已还的已扣除，含当天）。 */}
        <span className="ml-1.5 flex items-baseline gap-1">
          <span className="text-[12px] font-medium" style={{ color: "var(--ec-muted)" }}>贷款</span>
          <span className="ec-num text-[15px] font-bold leading-none" style={{ color: totalOwed > 0 ? "var(--ec-up)" : "var(--ec-text)" }}>{fmtAmount(totalOwed, 2)}</span>
          <span className="text-[11px]" style={{ color: "var(--ec-muted)" }}>时元</span>
        </span>
        <button type="button" aria-label="时间元规则" onClick={onHelp} className="ml-auto p-0.5 active:opacity-70" style={{ color: "var(--ec-gold)" }}>
          <CircleHelp className="h-[18px] w-[18px]" />
        </button>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {[
          { lead: "0", label: "利息" },
          { lead: "0", label: "资金费" },
          { lead: "0", label: "爆仓" },
        ].map(tag => (
          <span
            key={tag.label}
            className="flex items-center justify-center gap-1 rounded-md py-1.5 text-[12px] font-semibold"
            style={{
              color: "var(--ec-gold-strong)",
              backgroundColor: "rgba(212, 168, 83, 0.10)",
              border: "1px solid rgba(212, 168, 83, 0.35)",
            }}
          >
            {tag.lead && <span className="ec-num text-[18px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>{tag.lead}</span>}
            <span>{tag.label}</span>
          </span>
        ))}
      </div>

      {data.price.paused && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]" style={{ color: "var(--ec-warn)", backgroundColor: "rgba(245, 165, 36, 0.1)" }}>
          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
          <span>{data.price.pauseReason || "行情异常，暂停购买与结算"}</span>
        </div>
      )}
    </section>
  );
}

function RuleBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[13px] font-bold" style={{ color: "var(--ec-gold)" }}>{title}</div>
      <div className="mt-1.5 space-y-1 text-[12.5px] leading-relaxed" style={{ color: "var(--ec-muted)" }}>{children}</div>
    </div>
  );
}

/** 首页问号：时间元整套规则说明 + 举例。 */
function TimeRuleSheet({ plan, entryBps, safetyEnabled, onClose }: {
  plan: ReturnType<typeof examplePlan> | null;
  entryBps: number;
  safetyEnabled: boolean;
  onClose: () => void;
}) {
  const hl = { color: "var(--ec-text)", fontWeight: 600 } as const;
  const num = { color: "var(--ec-gold-strong)", fontWeight: 600 } as const;
  return (
    <FullScreenSheet open onClose={onClose} title="时间元规则">
      <style>{`.eth-rule-grid{display:grid;grid-template-columns:0.55fr 1fr 1.2fr;align-items:center}.eth-rule-grid>*+*{border-left:0.5px solid var(--ec-border)}`}</style>
      <div className="space-y-3 pb-10">
        <section className="ec-panel space-y-4 px-4 py-4">
          <RuleBlock title="时间元">
            <p>平台只负责撮合资金方和你，按规则记账，不代表任何一方。</p>
            <p><b style={num}>1 时元 = 1 U × 1 天</b>。资金方借给你的钱，每 1 U 放 1 天算 1 时元；你放在平台的钱，每 1 U 放 1 天抵 1 时元。</p>
            <p>每天 00:00（北京时间）记一天账，当天买入当天就记。当天买当天卖算 1 天，隔天卖算 2 天。</p>
          </RuleBlock>
          <RuleBlock title="借款与利润">
            <p>你首付 10% 买下你要的资产，其余由资金方贷款（<b style={hl}>零利息</b>），记在你名下。</p>
            <p><b style={hl}>涨了，本金是你的，利润也是你的</b>，这是你的权利。</p>
            <p>你的义务是要归还资金方的贷款。</p>
          </RuleBlock>
          <RuleBlock title="持仓期间怎么记">
            <p>资金方借给你的钱，每天按 1 时元 = 1 U × 1 天 累计时间元。</p>
            <p>你自己付的首付和补进来的钱，每天按 1 时元 = 1 U × 1 天 抵扣。</p>
            <p>持仓期间的未实现浮动盈利，<b style={hl}>不计入抵扣</b>。</p>
          </RuleBlock>
          <RuleBlock title="MRA 实时保证金重估">
            <p>你的币是用贷款买的，和贷款买房一样：房价跌了，银行会重新评估抵押物，要求你补保证金。平台每天对你的资产做 <b style={hl}>MRA（Margin Revaluation）实时保证金重估</b>。</p>
            <p>评估价取前一天（北京时间 00:00–24:00）的<b style={hl}>最低价</b>，每天 00:00 评估一次。高于开仓价，资产足值，按 <b style={num}>1 时元 = 1 U × 1 天</b> 计算。</p>
            <p><b style={hl}>仓位跌破</b>，指前一天最低价<b style={hl}>低于你买入时的价格</b>。跌多少按买入价算。</p>
            <p>当天的时间元：补了保证金，每 1 U 记 1 时元（1 时元 = 1 U × 1 天）；没补，每 1 U 在 1 时元基础上再乘补偿天数。</p>
                        <div className="overflow-hidden rounded-xl text-[11px]" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)" }}>
              <div className="eth-rule-grid py-2 [&>*]:px-2">
                <span className="font-semibold">仓位跌破</span>
                <span className="font-semibold">方案 A 补了保证金</span>
                <span className="font-semibold">方案 B 没补</span>
              </div>
              <div className="grid eth-rule-grid py-1.5 [&>*]:px-2 text-[11px]" style={{ borderTop: "0.5px solid var(--ec-border)" }}><span>1%</span><span className="whitespace-nowrap">1 U × 1 天 = 1 时元</span><span className="whitespace-nowrap">1 U × 1 天 × <b style={{ color: "var(--ec-gold-strong)" }}>2</b> = <b style={{ color: "var(--ec-gold-strong)" }}>2</b> 时元</span></div>
              <div className="grid eth-rule-grid py-1.5 [&>*]:px-2 text-[11px]" style={{ borderTop: "0.5px solid var(--ec-border)" }}><span>2%</span><span className="whitespace-nowrap">1 U × 1 天 = 1 时元</span><span className="whitespace-nowrap">1 U × 1 天 × <b style={{ color: "var(--ec-gold-strong)" }}>3</b> = <b style={{ color: "var(--ec-gold-strong)" }}>3</b> 时元</span></div>
              <div className="grid eth-rule-grid py-1.5 [&>*]:px-2 text-[11px]" style={{ borderTop: "0.5px solid var(--ec-border)" }}><span>3%</span><span className="whitespace-nowrap">1 U × 1 天 = 1 时元</span><span className="whitespace-nowrap">1 U × 1 天 × <b style={{ color: "var(--ec-gold-strong)" }}>4</b> = <b style={{ color: "var(--ec-gold-strong)" }}>4</b> 时元</span></div>
              <div className="grid eth-rule-grid py-1.5 [&>*]:px-2 text-[11px]" style={{ borderTop: "0.5px solid var(--ec-border)" }}><span>5%</span><span className="whitespace-nowrap">1 U × 1 天 = 1 时元</span><span className="whitespace-nowrap">1 U × 1 天 × <b style={{ color: "var(--ec-gold-strong)" }}>6</b> = <b style={{ color: "var(--ec-gold-strong)" }}>6</b> 时元</span></div>
              <div className="grid eth-rule-grid py-1.5 [&>*]:px-2 text-[11px]" style={{ borderTop: "0.5px solid var(--ec-border)" }}><span style={{ color: "var(--ec-muted)" }}>以此类推</span><span style={{ color: "var(--ec-muted)" }}>—</span><span style={{ color: "var(--ec-muted)" }}>1 U × 1 天 × <b>天数</b></span></div>
            </div>
            <p>方案 B 的补偿天数：每多跌 1%，多 1 天（金色数字）。方案 A 在“支付尾款”里补钱，把保证金比例补回首付比例即可，补进来的钱也直接参与抵扣。保证金只影响后面的账，前面已经结束的账无法调整。</p>
            <p>例：你在 2000 U 买入，欠资金方 20 万 U。前一天最低价跌到 1900 U，比买入价低 5%：补了保证金，当天 20 万 U 记 20 万时元；没补，当天 20 万 U 记 20 万 × 6 = 120 万时元。</p>
          </RuleBlock>
          <RuleBlock title="平仓与归还">
            <p>扣双边手续费后仍有利润，才能平仓。</p>
            <p>平仓后，卖出款先归还资金方的借款；你的本金和利润（已扣手续费）留在平台进入时间元归还期，每天抵扣，还清后退回钱包。</p>
          </RuleBlock>
          <RuleBlock title="手续费">
            <p>平台撮合成交，下单时一次扣买卖双边千分之二（0.2%）。</p>
          </RuleBlock>
        </section>

        <section className="ec-panel px-4 py-4">
          <div className="text-[13px] font-bold" style={{ color: "var(--ec-gold)" }}>举个例子</div>
      {!plan ? (
        <p className="py-6 text-center text-[12px]" style={{ color: "var(--ec-muted)" }}>行情加载中</p>
      ) : (
        <>
          <div className="mt-1.5 flex items-center justify-end text-[11px]" style={{ color: "var(--ec-muted)" }}>按现价 {fmtAmount(plan.target)} U 测算</div>
          <ol className="mt-1.5 space-y-2">
            <ExampleStep n={1} label="购买" text={<>首付 <b>{fmtAmount(plan.entry)} U</b>，锁定 {plan.qty} 个 ETH，价格 <b>{fmtAmount(plan.target)} U</b></>} />
            <ExampleStep n={2} label="尾款" text={<>每天付 <b>{fmtAmount(plan.daily)} U</b>，{plan.days} 天付满</>} />
            <ExampleStep n={3} label="卖出" text={<>涨到 <b>{fmtAmount(plan.sellPrice)} U</b> 卖出，卖款抵扣时间</>} />
          </ol>

          <div className="mt-2.5 space-y-0.5 text-[12px] leading-snug">
            <div className="flex items-center justify-between">
              <span style={{ color: "var(--ec-muted)" }}>资金方时间</span>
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

          <div className="mt-3 grid grid-cols-2 gap-2">
            {["不收利息", "随时付尾款", "没有截止日"].map((t) => (
              <div key={t} className="rounded-xl py-2 text-center text-[13px] font-semibold" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)", color: "var(--ec-gold)" }}>
                {t}
              </div>
            ))}
          </div>

          {safetyEnabled && (
            <p className="mt-2.5 text-[12px]" style={{ color: "var(--ec-muted)" }}>
              跌破 <b className="ec-num" style={{ color: "var(--ec-warn)" }}>{fmtAmount(plan.safety)} U</b> 自动结束，<b style={{ color: "var(--ec-danger)" }}>已付不退</b>
              <span className="ml-1">（购买金额 {pctText(entryBps)}）</span>
            </p>
          )}
        </>
      )}
        </section>
      </div>
    </FullScreenSheet>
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

// ── 首页：认领 + 我的资产 ──────────────────────────────────────────────────

function ClaimHome({ onOpenClaim, onOpenPay, onOpenAssets }: {
  onOpenClaim: (id: number, pay?: boolean) => void;
  onOpenPay: () => void;
  onOpenAssets: () => void;
}) {
  const { user } = useAuth();
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    retry: 1,
  });
  // 只有一种购买方式，不再分档位；数量至少 1 个。
  const tier: EthClaimTier = "standard";
  const [qty, setQty] = useState(1);
  const [buySymbol, setBuySymbol] = useState<"ETH" | "SOL">("ETH");
  // 客户自选首付比例（bps），null 表示按档位最低比例。
  const [entryBpsChoice, setEntryBpsChoice] = useState<number | null>(null);
  const [closeSymbol, setCloseSymbol] = useState<"ETH" | "SOL" | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const utils = trpc.useUtils();
  const [buyOpen, setBuyOpen] = useState(false);
  const claimsQ = trpc.ethClaim.listClaims.useQuery({ status: null }, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    retry: 1,
  });
  const createMut = trpc.ethClaim.create.useMutation({
    onSuccess: (res) => {
      setConfirmOpen(false);
      toast.success(`购买成功，已付 ${fmtSmart(res.entryAmount)} U`);
      utils.ethClaim.overview.invalidate();
      utils.ethClaim.listClaims.invalidate();
      utils.ethClaim.getClaim.invalidate({ claimId: res.claimId });
    },
    onError: (error) => toast.error(error.message),
  });
  const closeAllMut = trpc.ethClaim.sellAll.useMutation({
    onSuccess: (res) => {
      setCloseSymbol(null);
      const skipText = res.skipped > 0 ? `，${res.skipped} 笔扣手续费后未盈利，未平仓` : "";
      toast.success(`平仓成功，共 ${res.count} 笔，卖出款 ${fmtSmart(res.totalProceeds)} U${skipText}`);
      utils.ethClaim.overview.invalidate();
      utils.ethClaim.listClaims.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const data = overviewQ.data as OverviewData | undefined;
  const list = claimsQ.data as ListClaimsData | undefined;
  const price = Number(data?.price.price ?? 0);
  const holding = (list?.claims ?? []).filter((c) => c.status === "active" || c.status === "full_paid" || c.status === "sold");
  const holdingQty = holding.reduce((sum, c) => sum + c.qty, 0);
  // 单笔上限：以太坊 100 个，Solana 1000 个。
  const perOrderMax = buySymbol === "SOL" ? 1000 : 100;
  const tierMax = perOrderMax;
  const currentQty = Math.max(1, Math.min(qty, Math.max(1, tierMax)));
  const minEntryBps = data ? (data.minEntryBpsOverride ?? entryBpsOf(data.config, tier, currentQty)) : 1000;
  const entryBpsRaw = entryBpsChoice == null
    ? minEntryBps
    : Math.max(minEntryBps, Math.min(10_000, Math.round(entryBpsChoice / 100) * 100));

  const solPrice = Number(data?.sol?.price ?? 0);
  const solUsable = solPrice > 0 && !data?.sol?.paused;
  const ethUsable = price > 0 && !data?.price.paused;
  const buyPrice = buySymbol === "SOL" ? solPrice : price;
  const buyChange = buySymbol === "SOL" ? data?.sol?.change24hPct : data?.price.change24hPct;
  const buyUpdatedAt = buySymbol === "SOL" ? data?.sol?.updatedAt : data?.price.updatedAt;
  const buyPaused = buySymbol === "SOL" ? !solUsable : Boolean(data?.price.paused);
  const buyPauseReason = buySymbol === "SOL"
    ? (data?.sol?.pauseReason || "SOL 行情暂时不可用，暂停购买")
    : (data?.price.pauseReason || "行情异常，暂停购买与结算");
  // 钱包余额最多能付到的首付比例（按 1% 向下取整，上限 100%）；低于最低首付时按最低首付显示。
  const orderValue = buyPrice > 0 ? buyPrice * currentQty : 0;
  const walletAvailable = Number(data?.wallet.available ?? 0);
  const affordableBps = orderValue > 0
    ? Math.min(10_000, Math.floor((walletAvailable / orderValue) * 100 + 1e-9) * 100)
    : 10_000;
  const sliderMaxBps = Math.max(minEntryBps, affordableBps);
  // 余额变化后自动挡在余额能付到的位置。
  const entryBps = Math.min(entryBpsRaw, sliderMaxBps);
  const entryPct = entryBps / 10_000;
  const entryAmount = buyPrice > 0 ? buyPrice * currentQty * entryPct : 0;
  const insufficient = entryBps > affordableBps + 1e-6;
  const rangePct = (bps: number) => `${((Math.min(10_000, Math.max(minEntryBps, bps)) - minEntryBps) / Math.max(1, 10_000 - minEntryBps)) * 100}%`;

  const blockReason = useMemo(() => {
    if (!data) return null;
    if (buyPaused) return buyPauseReason;
    if (data.config.risk.kycRequired && !data.realNameVerified) return "请先完成实名认证（KYC）";
    if (data.config.risk.singleStandardMaxQty > 0
      && data.limits.standardUsedQty + currentQty > data.config.risk.singleStandardMaxQty) return "已超出单人购买上限";
    if (data.config.risk.platformMaxClaims > 0
      && data.limits.platformUsedQty + currentQty > data.config.risk.platformMaxClaims) return "平台购买总量已达上限";
    return null;
  }, [data, currentQty, buyPaused, buyPauseReason]);

  const setQtyDraft = (text: string) => {
    if (!isIntDraft(text)) return;
    const n = text === "" ? 1 : Number(text);
    setQty(Math.max(1, Math.min(n, Math.max(1, tierMax))));
  };

  const handleClaimClick = () => {
    if (!user) return;
    if (!data) return;
    if (blockReason) { toast.error(blockReason); return; }
    if (!(buyPrice > 0)) { toast.error("行情加载中，稍后再试"); return; }
    if (insufficient || data.wallet.available + 1e-9 < entryAmount) {
      toast.error(`钱包余额不足：可用 ${fmtAmount(data.wallet.available)} U，最多付到 ${pctText(affordableBps)} 首付`);
      return;
    }
    setConfirmOpen(true);
  };

  if (!user) return <LoginRequired />;
  if (overviewQ.isLoading) return <LoadingPanel />;
  if (overviewQ.error) return <ErrorPanel message={overviewQ.error.message} onRetry={() => overviewQ.refetch()} />;
  if (!data) return <ErrorPanel message="数据加载失败" onRetry={() => overviewQ.refetch()} />;

  const change = data.price.change24hPct;
  // 以太坊 + Solana 每一张订单的尚欠相加。
  const homeOwed = ((list?.claims ?? []) as ClaimView[]).reduce((sum, c) => sum + Math.max(0, c.timeOwed ?? 0), 0);

  return (
    <div className="space-y-4">
      <ClaimIntro data={data} price={price} totalOwed={homeOwed} onHelp={() => setHelpOpen(true)} />

      {/* 新买一笔：点按钮展开操作框，再点一次收拢；框内“确认购买”下单 */}
      {buyOpen && (
      <section className="ec-panel px-4 py-3.5">
        <div className="grid grid-cols-2 gap-1 rounded-xl p-1" style={{ backgroundColor: "var(--ec-surface-2)" }}>
          {COIN_TABS.map((o) => {
            const on = buySymbol === o.s;
            const off = o.s === "SOL" ? !solUsable : !ethUsable;
            return (
              <button
                key={o.s}
                type="button"
                onClick={() => { setBuySymbol(o.s); setQty(1); setEntryBpsChoice(null); }}
                className="flex h-8 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold active:opacity-85"
                style={on
                  ? { background: "linear-gradient(180deg, var(--ec-gold-strong) 0%, var(--ec-gold) 100%)", color: "#1A1408" }
                  : { color: off ? "var(--ec-muted)" : "var(--ec-text)" }}
              >
                <CoinIcon symbol={o.s} size={16} />
                {o.name}
              </button>
            );
          })}
        </div>

        {buyPaused && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]" style={{ color: "var(--ec-warn)", backgroundColor: "rgba(245, 165, 36, 0.1)" }}>
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
            <span>{buyPauseReason}</span>
          </div>
        )}

        <div className="ec-divider mb-3 mt-3.5 border-t" />

        <div className="flex items-center justify-between">
          <div className="min-w-0 shrink-0 leading-tight">
            <div className="text-[13px]" style={{ color: "var(--ec-muted)" }}>购买数量</div>
            <div className="ec-num mt-0.5 text-[10px]" style={{ color: "var(--ec-muted)" }}>单笔上限 {perOrderMax} 个</div>
          </div>
          <div className="flex items-center gap-3">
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

        <div className="ec-divider my-3 border-t" />

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 leading-tight">
            <div className="text-[13px]" style={{ color: "var(--ec-muted)" }}>购买金额</div>
            <div className="mt-0.5 text-[10px]" style={{ color: "var(--ec-muted)" }}>首付 {pctText(entryBps)}，剩下的付尾款</div>
          </div>
          <div className="ec-num shrink-0 text-[26px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
            {buyPrice > 0 ? fmtAmount(entryAmount) : "--"}
            <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
          </div>
        </div>

        {/* 首付比例：最低为档位要求，可按 1% 上调到 100%（全款） */}
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>首付比例</span>
              <span className="ec-num text-[10px]" style={{ color: "var(--ec-muted)" }}>最低 {pctText(minEntryBps)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="减少首付比例"
                disabled={entryBps <= minEntryBps}
                onClick={() => setEntryBpsChoice(Math.max(minEntryBps, entryBps - 100))}
                className="flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-30"
                style={{ border: "1px solid var(--ec-border-strong)", color: "var(--ec-gold)" }}
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="ec-num w-12 text-center text-[15px] font-bold" style={{ color: "var(--ec-gold-strong)" }}>{pctText(entryBps)}</span>
              <button
                type="button"
                aria-label="增加首付比例"
                disabled={entryBps >= sliderMaxBps}
                onClick={() => setEntryBpsChoice(Math.min(sliderMaxBps, entryBps + 100))}
                className="flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-30"
                style={{ border: "1px solid var(--ec-border-strong)", color: "var(--ec-gold)" }}
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
          <input
            type="range"
            aria-label="首付比例"
            min={minEntryBps / 100}
            max={sliderMaxBps / 100}
            step={1}
            value={Math.min(entryBps, sliderMaxBps) / 100}
            onChange={(e) => setEntryBpsChoice(Math.round(Number(e.target.value)) * 100)}
            className="ec-range mt-2 w-full"
            style={{
              ["--ec-range-pct" as any]: rangePct(entryBps),
              ["--ec-afford-pct" as any]: rangePct(affordableBps),
            }}
          />
          <div className="mt-1 flex justify-between text-[10px]" style={{ color: "var(--ec-muted)" }}>
            <span>最低首付 {pctText(minEntryBps)}</span>
            <span>100% 全款</span>
          </div>
          {affordableBps < 10_000 && (
            <div className="mt-1 flex items-center gap-1.5 text-[11px]" style={{ color: "#E5484D" }}>
              <span className="inline-block h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: "#E5484D", opacity: 0.6 }} />
              <span>
                {affordableBps < minEntryBps
                  ? `钱包余额不足：连最低首付 ${pctText(minEntryBps)} 都不够`
                  : `红色为钱包余额不够的部分：余额最多付到 ${pctText(affordableBps)} 首付`}
              </span>
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-1" style={{ color: "var(--ec-muted)" }}>
            <Wallet className="h-3.5 w-3.5" />
            钱包可用
          </span>
          <span className="ec-num font-semibold" style={{ color: "var(--ec-text)" }}>{fmtAmount(data.wallet.available)} U</span>
        </div>

        <button
          type="button"
          onClick={handleClaimClick}
          disabled={createMut.isPending || !(ethUsable || solUsable)}
          className="ec-btn-primary mt-3.5 h-11 w-full text-[15px]"
        >
          {createMut.isPending ? "购买中" : "确认购买"}
        </button>
      </section>
      )}

      {/* 两个入口：新买一笔（展开/收起操作框）/ 支付尾款 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => { if (createMut.isPending) return; if (buyOpen) setBuyOpen(false); else setBuyOpen(true); }}
          aria-expanded={buyOpen}
          className="ec-btn-primary h-12 text-base"
        >
          {buyOpen ? "收起" : "新买一笔"}
        </button>
        <button
          type="button"
          onClick={onOpenPay}
          className="ec-btn-primary h-12 text-base"
        >
          支付尾款
        </button>
      </div>
      {blockReason && (
        <p className="text-center text-[12px]" style={{ color: "var(--ec-warn)" }}>{blockReason}</p>
      )}

      {/* 我的资产 */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-[15px] font-semibold">我的资产</h2>
          <div className="flex items-center gap-2.5">
            <span className="ec-num text-[12px]" style={{ color: "var(--ec-muted)" }}>
              {list ? (holdingQty > 0 ? `共 ${holding.length} 笔` : "暂无持有") : ""}
            </span>
            {list && list.claims.length > 0 && (
              <button
                type="button"
                onClick={onOpenAssets}
                className="flex items-center gap-0.5 text-[12px] active:opacity-70"
                style={{ color: "var(--ec-gold)" }}
              >
                <ReceiptText className="h-3.5 w-3.5" />
                明细
              </button>
            )}
          </div>
        </div>
        {claimsQ.isLoading ? (
          <LoadingPanel text="加载购买" />
        ) : claimsQ.error ? (
          <ErrorPanel message={claimsQ.error.message} onRetry={() => claimsQ.refetch()} />
        ) : !list || list.claims.length === 0 ? (
          <div className="ec-panel px-4 py-8 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>
            还没有购买
          </div>
        ) : (
          <ClaimSummaryCard
            claims={holding.length > 0 ? holding : list.claims}
            price={price}
            solPrice={solPrice}
            onClick={onOpenAssets}
            onClose={(sym) => setCloseSymbol(sym)}
          />
        )}
      </section>

      {/* 购买确认：现价、数量、购买时间、付款比例与首付金额 */}
      {confirmOpen && (
        <ClaimConfirmDialog
          symbol={buySymbol}
          qty={currentQty}
          price={buyPrice}
          entryAmount={entryAmount}
          entryBps={entryBps}
          pending={createMut.isPending}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => createMut.mutate({ qty: currentQty, tier, symbol: buySymbol, entryBps })}
        />
      )}

      {closeSymbol && (() => {
        const sym = closeSymbol;
        // 只对未平仓订单（持仓中）计算平仓。
        const coin = holding.filter((c) => (c.symbol ?? "ETH") === sym && (c.status === "active" || c.status === "full_paid"));
        const qty = coin.reduce((sum, c) => sum + c.qty, 0);
        const coinPrice = sym === "SOL" ? solPrice : price;
        const estValue = coinPrice > 0 ? coinPrice * qty : 0;
        const coinName = sym === "SOL" ? "Solana" : "以太坊";
        // 每笔订单的平仓获利 =（市价 − 开仓价）× 数量 − 买卖双边手续费（下单时已扣）。
        const tradeProfits = coin.map((c) => {
          const cost = c.p0 * c.qty;
          const fee = cost * 2 / 1000;
          // 扣双边手续费后仍盈利才可平仓。
          const sellable = coinPrice > 0 && (coinPrice - c.p0) * c.qty - fee > 1e-9;
          // 平仓后进入时间元归还期：卖出款先收回公司垫付的尾款，只有客户自有资金（已付本金 + 毛利润）按天抵扣时间元。
          const net = coinPrice > 0 ? coinPrice * c.qty : 0;
          const target = c.p0 * c.qty;
          const owedAfter = Math.max(0, c.timeOwed ?? 0);
          const frozen = Math.max(0, c.balance + net - target);
          const repayDays = owedAfter <= 1e-9 ? 0 : frozen > 0 ? Math.ceil(owedAfter / frozen - 1e-9) : 999;
          return { c, fee, sellable, owedAfter, frozen, repayDays, profit: coinPrice > 0 ? (coinPrice - c.p0) * c.qty - fee : 0 };
        });
        const maxRepayDays = tradeProfits.filter((t) => t.sellable).reduce((m, t) => Math.max(m, t.repayDays), 0);
        const totalProfit = tradeProfits.reduce((sum, t) => sum + (t.sellable ? t.profit : 0), 0);
        return (
          <BottomSheet
            open
            onClose={() => { if (!closeAllMut.isPending) setCloseSymbol(null); }}
            title={`${coinName}平仓`}
            footer={
              <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={() => setCloseSymbol(null)} disabled={closeAllMut.isPending} className="ec-btn-ghost h-12 text-base">暂不平仓</button>
                <button
                  type="button"
                  onClick={() => closeAllMut.mutate({ symbol: sym })}
                  disabled={closeAllMut.isPending || !tradeProfits.some((t) => t.sellable)}
                  className="ec-btn-primary h-12 text-base disabled:opacity-40"
                >
                  {closeAllMut.isPending ? "平仓中" : tradeProfits.some((t) => t.sellable) ? "确认平仓" : "暂无可平仓订单"}
                </button>
              </div>
            }
          >
            <p className="text-[12px]" style={{ color: "var(--ec-muted)" }}>只支持一键平仓，按市价卖出全部 {coinName} 持仓；扣手续费后未盈利的订单不能平仓。平仓后卖出款先归还资金方借款，客户已付本金和利润留在平台按天抵扣时间元，还清后退回钱包</p>
            <div className="mt-3 rounded-2xl px-4" style={{ backgroundColor: "var(--ec-surface-2)" }}>
              <div className="flex items-center justify-between py-3 text-[14px]">
                <span className="flex items-center gap-2"><CoinIcon symbol={sym} size={22} /><span style={{ color: "var(--ec-muted)" }}>{coinName}</span></span>
                <span className="ec-num font-semibold">{qty} 个</span>
              </div>
              <div className="flex items-center justify-between py-3 text-[14px]" style={{ borderTop: "1px solid var(--ec-border)" }}>
                <span style={{ color: "var(--ec-muted)" }}>市价</span>
                <span className="ec-num font-semibold">{coinPrice > 0 ? `${fmtAmount(coinPrice)} U` : "--"}</span>
              </div>
            </div>
            {tradeProfits.length > 0 && (
              <div className="mt-3 rounded-2xl px-4" style={{ backgroundColor: "var(--ec-surface-2)" }}>
                {tradeProfits.map(({ c, profit, sellable, repayDays, frozen }, i) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-2.5" style={{ borderTop: i === 0 ? "none" : "1px solid var(--ec-border)" }}>
                    <div className="min-w-0 leading-tight">
                      <div className="ec-num text-[13px] font-semibold">{c.orderNo}</div>
                      <div className="ec-num mt-0.5 text-[11px]" style={{ color: "var(--ec-muted)" }}>
                        {fmtAmount(c.qty, 4)} 个 · 开仓 {fmtAmount(c.p0)} U{sellable ? "" : " · 未盈利，不可平仓"}
                      </div>
                      {sellable && (
                        <div className="mt-0.5 text-[11px]" style={{ color: "var(--ec-gold-strong)" }}>
                          {repayDays === 0 ? "平仓当天即还清，本金和利润立即退回钱包" : `客户资金 ${fmtAmount(frozen)} U 按天抵扣，约需归还 ${repayDays} 天时间元`}
                        </div>
                      )}
                    </div>
                    <span className="ec-num shrink-0 text-[15px] font-bold" style={{ color: sellable && profit >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>
                      {sellable && profit >= 0 ? "+" : ""}{sellable ? fmtAmount(profit) : "--"} U
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-[11px]" style={{ color: "var(--ec-muted)" }}>获利已包含买卖双边千分之二手续费（下单时已扣）</p>
            <div className="mt-4 flex items-end justify-between px-1">
              <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>按市价估算</span>
              <span className="ec-num text-[24px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
                {fmtSmart(estValue)}
                <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
              </span>
            </div>
            {tradeProfits.some((t) => t.sellable) && (
              <div className="mt-2.5 flex items-center justify-between px-1">
                <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>平仓获利合计</span>
                <span className="ec-num text-[15px] font-bold" style={{ color: totalProfit >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>
                  {totalProfit >= 0 ? "+" : ""}{fmtAmount(totalProfit)} U
                </span>
              </div>
            )}
            {tradeProfits.some((t) => t.sellable) && (
              <div className="mt-2 flex items-center justify-between px-1">
                <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>时间元归还期</span>
                <span className="text-[15px] font-bold" style={{ color: "var(--ec-gold-strong)" }}>
                  {maxRepayDays === 0 ? "当天还清" : `约 ${maxRepayDays} 天`}
                </span>
              </div>
            )}
          </BottomSheet>
        );
      })()}

      {helpOpen && (
        <TimeRuleSheet
          plan={price > 0 ? examplePlan(price, entryBpsOf(data.config, "standard", 1) / 10_000, 30, 500) : null}
          entryBps={entryBpsOf(data.config, "standard", 1)}
          safetyEnabled={data.config.safetyLine.enabled}
          onClose={() => setHelpOpen(false)}
        />
      )}

    </div>
  );
}

/** 多笔购买合并为一张汇总卡：钱包式资产行（数量、价值）+ 下方已付款与剩余尾款。 */
function ClaimSummaryCard({ claims, price, solPrice, onClick, onClose }: { claims: ClaimView[]; price: number; solPrice: number; onClick: () => void; onClose?: (symbol: "ETH" | "SOL") => void }) {
  const groups = COIN_TABS
    .map(({ s }) => ({ symbol: s, list: claims.filter((c) => (c.symbol ?? "ETH") === s) }))
    .filter((g) => g.list.length > 0);
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <ClaimSummaryGroup
          key={g.symbol}
          symbol={g.symbol}
          claims={g.list}
          price={g.symbol === "SOL" ? solPrice : price}
          onClick={onClick}
          onClose={onClose}
        />
      ))}
    </div>
  );
}

function ClaimSummaryGroup({ symbol, claims, price, onClick, onClose }: { symbol: "ETH" | "SOL"; claims: ClaimView[]; price: number; onClick: () => void; onClose?: (symbol: "ETH" | "SOL") => void }) {
  const qty = claims.reduce((sum, c) => sum + c.qty, 0);
  const avg = qty > 0 ? claims.reduce((sum, c) => sum + c.p0 * c.qty, 0) / qty : 0;
  const paid = claims.reduce((sum, c) => sum + c.totalPaid, 0);
  const due = claims.reduce((sum, c) => sum + Math.max(0, c.p0 * c.qty - c.totalPaid), 0);
  const value = price > 0 ? price * qty : null;
  const total = claims.reduce((sum, c) => sum + c.p0 * c.qty, 0);
  const progress = total > 0 ? Math.min(1, paid / total) : 0;
  return (
    <button type="button" onClick={onClick} className="ec-panel block w-full p-4 text-left active:opacity-90">
      <div className="flex items-center gap-3">
        <CoinIcon symbol={symbol} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-sm font-semibold">{symbol === "SOL" ? "SOL" : "ETH"}</span>
              {onClose && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); onClose(symbol); }}
                  className="ec-chip ec-chip-active px-2.5 py-0.5 text-[11px] font-semibold active:opacity-80"
                >
                  平仓
                </span>
              )}
            </span>
            <span className="ec-num text-right text-xl font-bold leading-6">{value !== null ? `${fmtAmount(value)} U` : "--"}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] leading-4" style={{ color: "var(--ec-muted)" }}>
            <span className="ec-num text-[13px]">{qty.toFixed(4)}</span>
            <span className="ec-num shrink-0 text-right">均价 {fmtAmount(avg)} U</span>
          </div>
        </div>
      </div>
      <div className="ec-divider my-3 border-t" />
      <div className="grid grid-cols-2 gap-2">
        <RowItem label="已付款" value={`${fmtAmount(paid)} U`} tone="var(--ec-gold-strong)" />
        <div className="min-w-0 text-right">
          <RowItem label="剩余尾款" value={`${fmtAmount(due)} U`} />
        </div>
      </div>
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[11px]" style={{ color: "var(--ec-muted)" }}>
          <span>已付款比例</span>
          <span className="ec-num font-semibold" style={{ color: "var(--ec-gold-strong)" }}>{fmtPctRatio(progress, 2)}</span>
        </div>
        <ProgressBar value={progress} />
      </div>
    </button>
  );
}

/** 以太坊圆形图标（本地资源，加载快）。 */
function EthIcon({ size = 28 }: { size?: number }) {
  return (
    <img
      src="/eth-circle-icon.webp"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className="shrink-0 rounded-full"
      style={{ width: size, height: size }}
    />
  );
}

/** 共用：首页、我的资产、支付尾款页的订单列表查询。 */
function useClaimsList() {
  const { user } = useAuth();
  return trpc.ethClaim.listClaims.useQuery({ status: null }, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    retry: 1,
  });
}

function useOverview() {
  const { user } = useAuth();
  return trpc.ethClaim.overview.useQuery(undefined, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    retry: 1,
  });
}

/**
 * 时间是否已还清：settled，或公司时间已还完；
 * 公司时间为 0 且已付满（付满当天不计公司时间）也视为不欠公司时间。
 */
function isTimeCleared(c: ClaimView): boolean {
  return c.status === "settled"
    || (c.companyTime > 0 ? c.gap <= 1e-9 : c.fullPaidAt != null);
}

/**
 * 时间归还状态：文字靠右（与“已付清全款”上下对齐），文字前面一根进度条。
 * 未还清显示沙漏“时间归还中”，还清后显示解锁“时间已还清”。
 */
function TimeRepayBar({ claim: c }: { claim: ClaimView }) {
  const ratio = c.companyTime > 0 ? Math.max(0, Math.min(1, c.clientTime / c.companyTime)) : 0;
  // 未平仓：币仍在客户手里，显示“持仓中”；平仓后才显示时间元归还状态。
  if (c.saleProceeds == null) {
    // 持仓市值不计入时间元归还，未平仓不显示进度，只标“持仓中”。
    return (
      <div className="flex w-full items-center justify-end">
        <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold" style={{ color: "var(--ec-gold-strong)" }}>
          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          持仓中
        </span>
      </div>
    );
  }
  const cleared = isTimeCleared(c);
  const pct = cleared ? 1 : ratio;
  const color = cleared ? "var(--ec-success)" : "var(--ec-gold)";
  // 没还清显示锁，已还清显示绿色打钩。
  const Icon = cleared ? CircleCheck : Lock;
  return (
    <div className="flex w-full items-center gap-2">
      <div className="ec-progress-track h-1.5 min-w-0 flex-1">
        <div className="h-1.5 rounded-full" style={{ width: `${pct * 100}%`, backgroundColor: color }} />
      </div>
      <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold" style={{ color }}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {cleared ? "时间已还清" : "时间归还中"}
      </span>
    </div>
  );
}

/** 独立页面：支付尾款。只做逐笔支付：点某一笔直接在本页打开支付表单，付完留在本页继续付下一笔。 */
function ClaimPayPage({ onShowDaily }: { onOpenClaim: (id: number, pay?: boolean) => void; onShowDaily: (id: number) => void }) {
  const { user } = useAuth();
  const overviewQ = useOverview();
  const claimsQ = useClaimsList();
  const utils = trpc.useUtils();
  const [active, setActive] = useState<ClaimView | null>(null);
  const [unitHelpOpen, setUnitHelpOpen] = useState(false);
  // 本次进入页面后付清的订单，留在列表里显示“已付清尾款”。
  const [doneIds, setDoneIds] = useState<number[]>([]);
  const payMut = trpc.ethClaim.pay.useMutation({
    onSuccess: (_res, vars) => {
      toast.success("尾款支付成功，已从钱包余额扣除");
      setActive(null);
      setDoneIds((prev) => [vars.claimId, ...prev.filter((x) => x !== vars.claimId)]);
      utils.ethClaim.listClaims.invalidate();
      utils.ethClaim.overview.invalidate();
      utils.ethClaim.entries.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  if (!user) return <LoginRequired />;
  const data = overviewQ.data as OverviewData | undefined;
  const list = claimsQ.data as ListClaimsData | undefined;
  const all = list?.claims ?? [];
  const claims = all.filter((c) => c.status === "active" && c.progress < 1 - 1e-9);
  const doneIdSet = new Set(doneIds);
  const doneList = all
    .filter((c) => doneIdSet.has(c.id)
      || c.status === "full_paid"
      || c.status === "sold"
      || c.status === "settled"
      || (c.status === "active" && c.progress >= 1 - 1e-9 && c.fullPaidAt != null))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 10)
    // “时间归还中”的排在上面，“时间已还清”的自动往下排（稳定排序，同组保持时间倒序）。
    .sort((a, b) => Number(isTimeCleared(a)) - Number(isTimeCleared(b)));
  const totalDue = claims.reduce((sum, c) => sum + Math.max(0, c.p0 * c.qty - c.totalPaid), 0);
  const totalOwed = claims.reduce((sum, c) => sum + Math.max(0, c.timeOwed ?? 0), 0);
  const canPay = Boolean(data) && !overviewQ.isLoading;
  return (
    <div className="space-y-4">
      {!claimsQ.isLoading && !claimsQ.error && (
        <section className="ec-panel px-4 py-3.5">
          <div className="grid grid-cols-2">
            <div className="min-w-0 pr-3">
              <div className="text-[12px]" style={{ color: "var(--ec-muted)" }}>待付尾款 · <span className="ec-num">{claims.length}</span> 笔</div>
              <div className="ec-num mt-1 min-w-0 truncate text-[24px] font-bold leading-tight" style={{ color: "var(--ec-gold-strong)" }}>
                {fmtAmount(totalDue)}
                <span className="ml-1 text-[13px] font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
              </div>
            </div>
            <div className="min-w-0 border-l pl-3.5" style={{ borderColor: "var(--ec-line-thin)" }}>
              <div className="flex items-center gap-1 text-[12px]" style={{ color: "var(--ec-muted)" }}>
                待付时元
                <button
                  type="button"
                  aria-label="时元说明"
                  onClick={() => setUnitHelpOpen(true)}
                  className="p-0.5 active:opacity-70"
                  style={{ color: "var(--ec-gold)" }}
                >
                  <CircleAlert className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="ec-num mt-1 min-w-0 truncate text-[24px] font-bold leading-tight" style={{ color: "var(--ec-gold-strong)" }}>
                −{fmtAmount(totalOwed)}
              </div>
            </div>
          </div>
        </section>
      )}
      {claimsQ.isLoading ? (
        <LoadingPanel text="加载尾款" />
      ) : claimsQ.error ? (
        <ErrorPanel message={claimsQ.error.message} onRetry={() => claimsQ.refetch()} />
      ) : claims.length === 0 ? null : (
        <div className="space-y-3">
          {claims.map((c) => {
            const due = Math.max(0, c.p0 * c.qty - c.totalPaid);
            const open = active?.id === c.id;
            return (
              <div key={c.id} className="ec-panel overflow-hidden">
                <div className="flex items-center gap-3 p-3.5">
                  <CoinIcon symbol={c.symbol} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="ec-num shrink-0 text-[15px] font-bold">{c.symbol ?? "ETH"} × {c.qty}</span>
                      <span className="ec-num min-w-0 flex-1 truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>{c.orderNo}</span>
                      <button
                        type="button"
                        onClick={() => onShowDaily(c.id)}
                        className="ec-chip ec-chip-active shrink-0 px-3 py-1 text-[12px] font-semibold active:opacity-80"
                      >
                        明细
                      </button>
                      <button
                        type="button"
                        onClick={() => setActive(open ? null : c)}
                        className="ec-chip ec-chip-active shrink-0 px-3 py-1 text-[12px] font-semibold active:opacity-80"
                      >
                        还款
                      </button>
                    </div>
                    {/* 全款未付清的订单不显示时间归还（款结清后才开始还时间）。 */}
                    {/* 已付金额与剩余尾款同一行：标签和金额各自靠在一起，两端对齐。 */}
                    <div className="mt-2.5 flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap">
                        <span style={{ color: "var(--ec-muted)" }}>已付</span>
                        <span className="ec-num font-semibold" style={{ color: "var(--ec-gold-strong)" }}>{fmtAmount(c.totalPaid)} U</span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap">
                        <span style={{ color: "var(--ec-muted)" }}>剩余尾款</span>
                        <span className="ec-num font-semibold">{fmtAmount(due)} U</span>
                      </span>
                    </div>
                  </div>
                </div>
                {open && canPay && (
                  <div className="px-4 pb-4">
                    <div className="ec-divider mb-4 border-t" />
                    <PaySheet
                      inline
                      claim={c}
                      minPay={data!.config.product.minPay}
                      maxPay={data!.config.product.maxPay}
                      walletAvailable={overviewQ.data?.wallet.available ?? null}
                      pending={payMut.isPending && active?.id === c.id}
                      onClose={() => setActive(null)}
                      onSubmit={(amount) => payMut.mutate({ claimId: c.id, amount })}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 已付清尾款：保留显示，绿色标记 */}
      {doneList.length > 0 && (
        <div className="space-y-2">
          {doneList.map((c) => (
            <div
              key={c.id}
              className="ec-panel flex items-center gap-3 p-3.5"
              style={{ borderColor: "var(--ec-success-line)", backgroundColor: "var(--ec-success-soft)" }}
            >
              <CoinIcon symbol={c.symbol} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="ec-num shrink-0 text-[15px] font-bold">{c.symbol ?? "ETH"} × {c.qty}</span>
                  <span className="ec-num min-w-0 flex-1 truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>{c.orderNo}</span>
                  <button
                    type="button"
                    onClick={() => onShowDaily(c.id)}
                    className="ec-chip ec-chip-active shrink-0 px-3 py-1 text-[12px] font-semibold active:opacity-80"
                  >
                    明细
                  </button>
                  <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold" style={{ color: "var(--ec-success)" }}>
                    <CircleCheck className="h-4 w-4" />
                    已付清全款
                  </span>
                </div>
                <div className="mt-2">
                  <TimeRepayBar claim={c} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {unitHelpOpen && (
        <BottomSheet open onClose={() => setUnitHelpOpen(false)} title="时元说明">
          <div className="flex flex-col items-center py-4">
            <div className="ec-num text-[22px] font-bold" style={{ color: "var(--ec-gold-strong)" }}>1 时元 = 1 U × 1 天</div>
            <p className="mt-2 text-[12px]" style={{ color: "var(--ec-muted)" }}>每天 00:00（北京时间）结算一次，欠资金方的时元为负数显示</p>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}

/** 独立页面：我的资产。左右切换以太坊 / Solana，上方基本信息（持仓数量、盈亏、现价），下方逐笔明细。 */
function ClaimAssetsPage({ onOpenClaim: _onOpenClaim, onShowDaily }: { onOpenClaim: (id: number, pay?: boolean) => void; onShowDaily: (id: number) => void }) {
  const { user } = useAuth();
  const overviewQ = useOverview();
  const claimsQ = useClaimsList();
  const all = ((claimsQ.data as ListClaimsData | undefined)?.claims ?? []);
  const [tab, setTab] = useState<"ETH" | "SOL">("ETH");
  const ethCount = all.filter((c) => (c.symbol ?? "ETH") === "ETH").length;
  useEffect(() => {
    if (ethCount === 0 && all.some((c) => c.symbol === "SOL")) setTab("SOL");
  }, [ethCount, all.length]);
  if (!user) return <LoginRequired />;
  if (overviewQ.isLoading || claimsQ.isLoading) return <LoadingPanel text="加载资产" />;
  if (overviewQ.error) return <ErrorPanel message={overviewQ.error.message} onRetry={() => overviewQ.refetch()} />;
  if (claimsQ.error) return <ErrorPanel message={claimsQ.error.message} onRetry={() => claimsQ.refetch()} />;
  if (all.length === 0) {
    return <div className="ec-panel px-4 py-10 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>还没有购买</div>;
  }
  const price = Number((overviewQ.data as OverviewData | undefined)?.price.price ?? 0);
  const solPrice = Number((overviewQ.data as OverviewData | undefined)?.sol?.price ?? 0);
  const priceOf = (sym: "ETH" | "SOL") => (sym === "SOL" ? solPrice : price);
  const list = all.filter((c) => (c.symbol ?? "ETH") === tab).sort((x, y) => y.createdAt - x.createdAt);
  // 持仓只算未平仓（持仓中、已付清全款）；盈亏 = 现价市值 − 开仓成本，已平仓的算已实现。
  const held = list.filter((c) => c.status === "active" || c.status === "full_paid");
  const heldQty = held.reduce((sum, c) => sum + c.qty, 0);
  const heldCost = held.reduce((sum, c) => sum + c.p0 * c.qty, 0);
  const heldValue = priceOf(tab) > 0 ? priceOf(tab) * heldQty : heldCost;
  const floatPnl = heldValue - heldCost;
  const soldList = list.filter((c) => c.status === "sold" && c.saleProceeds != null);
  const realizedPnl = soldList.reduce((sum, c) => sum + ((c.saleProceeds ?? 0) - c.p0 * c.qty), 0);
  const pnlTotal = floatPnl + realizedPnl;
  const pnlColor = (v: number) => (v > 1e-9 ? "var(--ec-up)" : v < -1e-9 ? "var(--ec-down)" : "var(--ec-text)");
  const signed = (v: number) => `${v > 1e-9 ? "+" : ""}${fmtAmount(v)}`;
  return (
    <div className="space-y-3">
      {/* 当前币种汇总：数量、现价、浮盈浮亏 */}
      <section className="ec-panel px-4 pb-3 pt-3">
        {/* 币种开关：滑块就是币种图标，左以太坊、右 Solana */}
        <div className="flex items-center gap-2">
          <CoinSwitch value={tab} onChange={setTab} />
          <div className="min-w-0 flex-1 text-center">
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>持仓数量<span className="ec-num">（{held.length} 笔）</span></div>
            <div className="ec-num mt-0.5 truncate text-[16px] font-bold">{fmtAmount(heldQty, 4)}</div>
          </div>
          <div className="min-w-0 flex-1 border-l text-center" style={{ borderColor: "var(--ec-line-thin)" }}>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>持仓市值</div>
            <div className="ec-num mt-0.5 truncate text-[16px] font-bold">{fmtAmount(heldValue)} <span className="text-[12px] font-medium" style={{ color: "var(--ec-muted)" }}>U</span></div>
          </div>
        </div>
      </section>

      {/* 逐笔明细：沿用原样式 */}
      <section>
        <h2 className="mb-2 px-1 text-[15px] font-semibold">购买明细</h2>
        {list.length === 0 ? (
          <div className="ec-panel px-4 py-8 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>暂无 {tab} 订单</div>
        ) : (
          <div className="space-y-2">
            {list.map((c) => (
              <ClaimListRow key={c.id} claim={c} onClick={() => onShowDaily(c.id)} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** 币种开关：外框容器，里面的圆滑到左（以太坊）或右（Solana），当前币种亮、另一个暗。 */
function CoinSwitch({ value, onChange }: { value: "ETH" | "SOL"; onChange: (v: "ETH" | "SOL") => void }) {
  const onSol = value === "SOL";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={onSol}
      aria-label={onSol ? "当前 Solana，点击切换以太坊" : "当前以太坊，点击切换 Solana"}
      onClick={() => onChange(onSol ? "ETH" : "SOL")}
      className="relative block h-10 w-[84px] shrink-0 overflow-hidden rounded-full active:opacity-90"
      style={{ background: "var(--ec-surface-2)", boxShadow: "inset 0 0 0 1px var(--ec-gold-line)" }}
    >
      {/* 左右两个暗位提示 */}
      <span aria-hidden className="absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full" style={{ left: 7, opacity: 0.3 }}>
        <CoinIcon symbol="ETH" size={26} />
      </span>
      <span aria-hidden className="absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full" style={{ left: 51, opacity: 0.3 }}>
        <CoinIcon symbol="SOL" size={26} />
      </span>
      {/* 滑块圆：从左边滑到右边，里面的图标同步切换 */}
      <span
        aria-hidden
        className="absolute top-[5px] h-[30px] w-[30px] rounded-full transition-transform duration-300 ease-out"
        style={{
          left: 5,
          transform: `translateX(${onSol ? 44 : 0}px)`,
          background: "var(--ec-surface)",
          boxShadow: "inset 0 0 0 2px var(--ec-gold-strong), 0 0 8px rgba(230,194,140,.3)",
        }}
      >
        <span className="absolute inset-0 flex items-center justify-center rounded-full transition-opacity duration-200" style={{ opacity: onSol ? 0 : 1 }}>
          <CoinIcon symbol="ETH" size={26} />
        </span>
        <span className="absolute inset-0 flex items-center justify-center rounded-full transition-opacity duration-200" style={{ opacity: onSol ? 1 : 0 }}>
          <CoinIcon symbol="SOL" size={26} />
        </span>
      </span>
    </button>
  );
}

/** 单笔购买明细行：购买时间、购买价格、已付款、剩余尾款。 */
function ClaimListRow({ claim: c, onClick }: { claim: ClaimView; onClick: () => void }) {
  const due = Math.max(0, c.p0 * c.qty - c.totalPaid);
  const closedText = c.status === "sold" ? "已卖出" : c.status === "terminated" ? "已终止" : null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="ec-panel block w-full p-3.5 text-left active:opacity-90"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <CoinIcon symbol={c.symbol} />
          <span className="ec-num text-[15px] font-bold">{c.symbol ?? "ETH"} × {c.qty}</span>
          <span className="ec-num truncate text-[10px]" style={{ color: "var(--ec-muted)" }}>{c.orderNo}</span>
        </span>
        <span className="ec-num text-[11px]" style={{ color: "var(--ec-muted)" }}>{fmtDateTime(c.createdAt)}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <RowItem label="购买价格" value={`${fmtAmount(c.p0)} U`} />
        <RowItem label="已付款" value={`${fmtAmount(c.totalPaid)} U`} tone="var(--ec-gold-strong)" />
        {closedText ? (
          <div className="min-w-0 text-right">
            <RowItem label="状态" value={closedText} />
          </div>
        ) : (
          <div className="min-w-0 text-right">
            <RowItem label="剩余尾款" value={`${fmtAmount(due)} U`} />
          </div>
        )}
      </div>
    </button>
  );
}

function ClaimConfirmDialog({ symbol, qty, price, entryAmount, entryBps, pending, onCancel, onConfirm }: {
  symbol: "ETH" | "SOL";
  qty: number;
  price: number;
  entryAmount: number;
  entryBps: number;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // 确认框打开时刻即本次购买的记录时间。
  const [at] = useState(() => Date.now());
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  const timeText = `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const rows: Array<[string, string]> = [
    [symbol === "SOL" ? "Solana 现价" : "以太坊现价", `${fmtAmount(price)} U`],
    ["购买数量", `${qty} 个 ${symbol}`],
    ["购买时间", timeText],
    ["付款比例", pctText(entryBps)],
  ];
  return (
    <div data-dev-hold="" className="fixed inset-0 z-[80] flex items-center justify-center px-4" style={{ backgroundColor: "var(--ec-overlay)" }}>
      <div className="w-full max-w-[420px] rounded-3xl p-5" style={{ backgroundColor: "var(--ec-surface)", border: "1px solid var(--ec-border-strong)" }}>
        <h3 className="text-center text-base font-bold">购买确认</h3>
        <div className="mt-4 rounded-2xl px-4" style={{ backgroundColor: "var(--ec-surface-2)" }}>
          {rows.map(([label, value], i) => (
            <div
              key={label}
              className="flex items-center justify-between py-3 text-[14px]"
              style={i > 0 ? { borderTop: "1px solid var(--ec-border)" } : undefined}
            >
              <span style={{ color: "var(--ec-muted)" }}>{label}</span>
              <span className="ec-num font-semibold">{value}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-end justify-between px-1">
          <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>首付</span>
          <span className="ec-num text-[26px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
            {fmtSmart(entryAmount)}
            <span className="ml-1 text-sm font-semibold" style={{ color: "var(--ec-muted)" }}>U</span>
          </span>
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

function ClaimDetail({ claimId, autoPay, backPath }: { claimId: number; autoPay: boolean; backPath: string }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const detailQ = trpc.ethClaim.getClaim.useQuery({ claimId }, {
    enabled: Boolean(user) && Number.isFinite(claimId) && claimId > 0,
    refetchInterval: 15_000,
    retry: 1,
  });
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, { enabled: Boolean(user), staleTime: 15_000 });
  const [payOpen, setPayOpen] = useState(autoPay);
  // 从“支付尾款”列表进入时自动打开支付面板；打开后去掉 pay 参数（保留 from），刷新不再弹出。
  useEffect(() => {
    if (!autoPay) return;
    const from = new URLSearchParams(window.location.search).get("from");
    window.history.replaceState(window.history.state, "", window.location.pathname + (from ? `?from=${from}` : ""));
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
    onSuccess: () => {
      toast.success("追加成功，已从钱包余额扣除");
      setPayOpen(false);
      refresh();
      // 从支付尾款页进入的，支付完成后回到支付尾款页。
      if (/\/pay$/.test(backPath)) setLocation(backPath);
    },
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
            {c.tier === "experience" ? `${ETH_CLAIM_TIER_LABEL.experience} · ` : ""}ETH × {c.qty}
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
          <RowItem label="资金方时间" value={`${fmtAmount(c.companyTime, 0)} 时元`} />
          <RowItem label="客户时间" value={`${fmtAmount(c.clientTime, 0)} 时元`} />
          <RowItem
            label="剩余时间费"
            value={c.settleDays != null ? `${fmtDays(c.settleDays)} 天` : c.status === "active" && !c.ctFrozen ? "持仓中" : c.gap <= 0 ? "0 天" : "--"}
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
          最近结算 {c.lastSettleDate}（北京时间）{data.pricePaused ? ` · ${data.pricePauseReason ?? "行情异常"}` : ""}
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
              {c.status === "active" ? "次日 00:00 北京时间开始结算" : "暂无结算记录"}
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

function PaySheet({ claim, minPay, maxPay, walletAvailable, pending, onClose, onSubmit, inline }: {
  claim: ClaimView;
  minPay: string;
  maxPay: string | null;
  walletAvailable: number | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (amount: string) => void;
  inline?: boolean;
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
  else if (draft && !fullPaid && amount > remaining + 1e-9) error = `超过剩余尾款，最多 ${fmtAmount(remaining)} U`;
  else if (draft && walletAvailable != null && amount > walletAvailable + 1e-9) error = "钱包余额不足";

  const quick: { label: string; value: string }[] = [];
  if (remaining > 0) quick.push({ label: "付清尾款", value: String(Number(remaining.toFixed(8))) });
  if (Number.isFinite(min) && min > 0) quick.push({ label: "最低金额", value: String(Number(min.toFixed(8))) });
  // 未付清时，全部余额只有在不超过剩余尾款时才提供，避免超付。
  if (walletAvailable != null && walletAvailable > 0 && (fullPaid || walletAvailable <= remaining + 1e-9)) {
    quick.push({ label: "全部余额", value: String(Number(walletAvailable.toFixed(8))) });
  }

  const submit = () => {
    if (remaining > 0 && Math.abs(amount - remaining) <= 1e-6) return onSubmit(remaining.toFixed(8));
    if (walletAvailable != null && walletAvailable > 0 && Math.abs(amount - walletAvailable) <= 1e-6) return onSubmit(walletAvailable.toFixed(8));
    onSubmit(draft);
  };

  const beforePct = progressBefore * 100;
  const gainPct = Math.max(0, Math.min(1 - progressBefore, gain)) * 100;

  const footerContent = (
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
  );

  const body = (
    <>
      {/* 当前状态与追加后结果 */}
      <div className={inline ? "" : "ec-panel-top p-4"}>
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
    </>
  );

  // 内嵌模式：直接展开在支付尾款页的卡片下方，不弹窗、不跳页。
  if (inline) {
    return (
      <div>
        {body}
        <div className="mt-4">
          {footerContent}
          <button
            type="button"
            onClick={onClose}
            className="mt-2 h-11 w-full rounded-xl text-[14px]"
            style={{ border: "1px solid var(--ec-border-strong)", color: "var(--ec-muted)" }}
          >
            取消
          </button>
        </div>
      </div>
    );
  }

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={fullPaid ? "追加资金" : "支付尾款"}
      footer={footerContent}
    >
      {body}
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
        <div className="ec-num text-3xl font-bold">{claim.qty} <span className="text-base font-semibold" style={{ color: "var(--ec-muted)" }}>个 {claim.symbol ?? "ETH"}</span></div>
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
        卖出款留在平台抵扣时间元，卖出后不再享受涨跌收益。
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

// 资金记录不再单设页面：购买扣款、卖出、提现均直接写入钱包 USDT 明细。

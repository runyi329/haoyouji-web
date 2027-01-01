/**
 * ETH 时间元 · 管理员（52 号账本 owner/admin）。
 * 客户管理：按客户设置最低首付（1% 步进，恢复默认后按系统档位）、查看客户订单、
 * 代客户卖出，以及撤回自己代卖的操作（卖错可恢复）。
 */
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { ChevronDown, ChevronRight, ChevronUp, CircleHelp, Search, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { ETH_CLAIM_TIER_LABEL } from "@shared/eth-claim";
import { UserAvatar } from "@/components/UserAvatar";
import {
  BottomSheet,
  ErrorPanel,
  FullScreenSheet,
  LoadingPanel,
  StatusBadge,
  fmtAmount,
  fmtDateTime,
  fmtPctRatio,
  isIntDraft,
  type ClaimView,
  type ListClaimsData,
} from "./EthClaimShared";
import EthClaimAdmin from "./EthClaimAdmin";
import { TimeDailySheet } from "./EthClaimTimeDaily";

type AdminClaim = ClaimView & {
  lastSale?: {
    id: number;
    byAdmin: boolean;
    credited: number;
    at: number;
    revertedAt: number | null;
    revertedByName: string | null;
  } | null;
};

type AdminUser = {
  userId: number;
  name: string;
  username: string | null;
  avatar: string | null;
  ledgerRole: string | null;
  minEntryBps: number | null;
  updatedAtMs: number | null;
  activeCount: number;
  activeQty: number;
  activeBalance: number;
  orderCount: number;
  coins: Record<"ETH" | "SOL", { qty: number; avgPrice: number; owed: number; value?: number; paid?: number }> | null;
  totalOwed: number;
  entryTotal?: number;
};


const COINS = [
  { s: "ETH" as const, name: "以太坊" },
  { s: "SOL" as const, name: "Solana" },
];

/** 时间元欠款：过万用“万”显示，避免手机端折行。 */
/** 按“万”显示（≥1万保留 2 位，否则 3 位）。 */
function wanText(n: number): string {
  const a = Math.abs(Number(n) || 0);
  const w = a / 10000;
  return `${a >= 10000 ? w.toFixed(2) : w.toFixed(3)}万`;
}

/** 盈亏（列表）：整数 U，带正负号。 */
function fmtPnlInt(v: number): string {
  const n = Math.round(Math.abs(v) || 0).toLocaleString("zh-CN");
  if (!Math.round(Math.abs(v) || 0)) return "0";
  return `${v > 0 ? "+" : "-"}${n}`;
}

/** 盈亏：带正负号的万位。 */
function fmtPnl(n: number): string {
  const v = Number(n) || 0;
  return (v > 0 ? "+" : v < 0 ? "-" : "") + wanText(v);
}

/** 每天抵扣 = 首付 + 当前盈亏；还清天数 = 实时欠时元 ÷ 每日抵扣。 */
function repayDaysText(owed: number, daily: number): string {
  if (!(owed > 0)) return "已还清";
  if (!(daily > 0)) return "--";
  const d = owed / daily;
  return d < 1 ? "1天内" : d >= 3650 ? ">10年" : `${Math.ceil(d).toLocaleString("en-US")}天`;
}

/** 还清明细：持有订单的首付、当前盈亏、实时欠时元。 */
function repayBreakdown(claims: ClaimView[], priceOf: (c: ClaimView) => number) {
  const rows = claims
    .filter(c => HOLDING.has(c.status))
    .map(c => {
      const live = priceOf(c);
      const entry = Math.max(0, c.entryAmount ?? 0);
      const pnl = live > 0 ? (live - c.p0) * c.qty : 0;
      return { c, live, entry, pnl, owed: Math.max(0, c.timeOwed ?? 0) };
    });
  const entryTotal = rows.reduce((s, r) => s + r.entry, 0);
  const pnlTotal = rows.reduce((s, r) => s + r.pnl, 0);
  const owedTotal = rows.reduce((s, r) => s + r.owed, 0);
  return { rows, entryTotal, pnlTotal, owedTotal, daily: entryTotal + pnlTotal };
}

/** 还清天数明细弹层：列出每笔订单与计算公式。 */
function RepayDetailSheet({ open, onClose, userId, userName, priceOf }: {
  open: boolean;
  onClose: () => void;
  userId: number;
  userName: string;
  priceOf: (c: ClaimView) => number;
}) {
  const q = trpc.ethClaim.adminUserClaims.useQuery({ userId, status: null }, { enabled: open, retry: 1, staleTime: 10_000 });
  const claims = (q.data?.claims ?? []) as ClaimView[];
  const ready = Boolean(q.data) && !q.isLoading && !q.error;
  const b = repayBreakdown(claims, priceOf);
  const owedAll = b.owedTotal;
  return (
    <BottomSheet open={open} onClose={onClose} title={`${userName} · 还清明细`}>
      {!ready ? <LoadingPanel text="计算中" /> : (
        <div className="space-y-3">
          <div className="ec-panel overflow-hidden">
            <div className="ec-num grid grid-cols-[1fr_58px_58px_1fr] gap-x-2 px-3 py-1.5 text-[11px] font-semibold" style={{ color: "var(--ec-muted)", backgroundColor: "var(--ec-surface-2)" }}>
              <span>订单</span><span className="text-right">首付</span><span className="text-right">盈亏</span><span className="text-right">欠时元</span>
            </div>
            {b.rows.length === 0 && <div className="px-3 py-3 text-[12px]" style={{ color: "var(--ec-muted)" }}>没有持有中的订单</div>}
            {b.rows.map(r => (
              <div key={r.c.id} className="ec-num grid grid-cols-[1fr_58px_58px_1fr] gap-x-2 px-3 py-1.5 text-[12px]" style={{ borderTop: "1px solid var(--ec-border)" }}>
                <span className="truncate" style={{ color: "var(--ec-text)" }}>#{r.c.orderNo ?? r.c.id} {r.c.symbol ?? "ETH"}×{fmtAmount(r.c.qty, r.c.qty % 1 === 0 ? 0 : 4)}</span>
                <span className="truncate text-right">{fmtAmount(r.entry)}</span>
                <span className="truncate text-right" style={{ color: r.pnl >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>{fmtPnl(r.pnl)}</span>
                <span className="truncate text-right" style={{ color: "var(--ec-down)" }}>-{fmtOwed(r.owed)}</span>
              </div>
            ))}
          </div>
          <div className="ec-panel space-y-2 p-3 text-[13px]">
            <Line label="持有订单" value={`${b.rows.length} 笔`} />
            <Line label="首付合计" value={`${fmtAmount(b.entryTotal)} U`} />
            <Line label="当前盈亏合计" value={<span style={{ color: b.pnlTotal >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>{fmtPnl(b.pnlTotal)}</span>} />
            <Line label="每天抵扣（首付 + 盈亏）" value={`${fmtAmount(b.daily)} U`} />
            <Line label="实时欠时元" value={<span style={{ color: "var(--ec-down)" }}>-{fmtOwed(owedAll)}</span>} />
            <div className="ec-divider border-t pt-2">
              <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>计算公式</div>
              <div className="ec-num mt-1 text-[13px] font-semibold" style={{ color: "var(--ec-gold-strong)" }}>
                还清天数 = 欠时元 ÷（首付 + 盈亏）= {fmtOwed(owedAll)} ÷ ({fmtAmount(b.entryTotal)} + {fmtAmount(b.pnlTotal)}) = {repayDaysText(owedAll, b.daily)}
              </div>
            </div>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

function fmtOwed(n: number): string {
  return wanText(n);
}

/** 金额紧凑显示：过万用“万”保留 2 位，否则整数加千分位，适合手机小表格。 */
function fmtCompactU(n: number): string {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(2)}万`;
  return Math.round(v).toLocaleString("zh-CN");
}

/** 首付/借款金额直接显示整数（四舍五入，千分位）。 */
function fmtIntU(n: number): string {
  return Math.round(Number(n) || 0).toLocaleString("zh-CN");
}

/** 客户持仓汇总表列宽：币种(E/S) / 数量 / 首付(U) / 借款(U) / 盈亏 / 时间元，全部居中。 */
const USER_TABLE_COLS = "grid-cols-[24px_44px_1fr_1fr_1fr_1fr] text-center";

const DEFAULT_ENTRY_BPS = 1000;

function bpsText(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

const STATUS_FILTERS: Array<{ id: string | null; label: string }> = [
  { id: null, label: "全部" },
  { id: "holding", label: "持有中" },
  { id: "sold", label: "已卖出" },
];

const HOLDING = new Set(["active", "full_paid"]);

function filterClaims(claims: AdminClaim[], filter: string | null) {
  if (filter === "holding") return claims.filter(c => HOLDING.has(c.status));
  if (filter === "sold") return claims.filter(c => c.status === "sold" || c.status === "settled");
  return claims;
}

export default function EthClaimManage({ ledgerId, onBack }: { ledgerId: number; onBack: () => void }) {
  const [tab, setTab] = useState<"users" | "params">("users");
  return (
    <FullScreenSheet open onClose={onBack} title="时间元管理">
      <div className="ec-segment mx-auto mb-4 grid max-w-[480px] grid-cols-2">
        {([["users", "客户管理"], ["params", "系统参数"]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`ec-segment-item h-8 text-[13px] ${tab === id ? "ec-segment-item-active" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "users" ? <AdminUsersTab /> : <EthClaimAdmin ledgerId={ledgerId} onBack={onBack} />}
    </FullScreenSheet>
  );
}

/** 列表小头像（24px），无头像时显示首字。 */
function SmallAvatar({ src, name }: { src?: string | null; name: string }) {
  const ch = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold"
      style={{ border: "1px solid var(--ec-gold)", backgroundColor: "var(--ec-surface-3)", color: "var(--ec-gold-strong)" }}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" /> : ch}
    </span>
  );
}

function AdminUsersTab() {
  const usersQ = trpc.ethClaim.adminUsers.useQuery(undefined, { retry: 1 });
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, { staleTime: 30_000, refetchInterval: 60_000, retry: 1 });
  const priceOf = (sym: "ETH" | "SOL") => Number((sym === "SOL" ? overviewQ.data?.sol?.price : overviewQ.data?.price?.price) ?? 0);
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [repayUser, setRepayUser] = useState<AdminUser | null>(null);

  const users = (usersQ.data?.users ?? []) as AdminUser[];
  const shown = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    if (!k) return users;
    return users.filter(u => u.name.toLowerCase().includes(k) || (u.username ?? "").toLowerCase().includes(k) || String(u.userId) === k);
  }, [users, keyword]);

  if (usersQ.isLoading) return <LoadingPanel text="加载客户" />;
  if (usersQ.error) return <ErrorPanel message={usersQ.error.message} onRetry={() => usersQ.refetch()} />;

  const customCount = users.filter(u => u.minEntryBps != null).length;

  return (
    <div className="mx-auto max-w-[480px] space-y-3">
      <div className="ec-input flex h-9 items-center gap-2 px-2.5">
        <Search className="h-4 w-4 shrink-0" style={{ color: "var(--ec-muted)" }} />
        <input
          aria-label="搜索客户"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索姓名或账号"
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none"
          style={{ color: "var(--ec-text)" }}
        />
        {keyword && (
          <button type="button" aria-label="清空搜索" onClick={() => setKeyword("")} className="p-0.5" style={{ color: "var(--ec-muted)" }}>
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <p className="px-1 text-[11px]" style={{ color: "var(--ec-muted)" }}>
        共 {users.length} 位有订单的客户{customCount > 0 ? `，其中 ${customCount} 位单独设置了首付` : ""}。点客户可设置首付、查看订单、代客卖出或撤回卖出。
      </p>

      <div className="ec-panel overflow-hidden" style={{ borderColor: "var(--ec-border)" }}>
        <div className="divide-y" style={{ borderColor: "var(--ec-border)" }}>
        {shown.length === 0 && <p className="px-3 py-6 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>没有匹配的客户订单</p>}
        {shown.map(u => (
          <button
            key={u.userId}
            type="button"
            onClick={() => setSelected(u)}
            className="w-full px-3 py-2.5 text-left active:opacity-80"
            style={{ borderColor: "var(--ec-border)" }}
          >
            <div className="flex items-center gap-2">
              <SmallAvatar src={u.avatar} name={u.name} />
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{u.name}</span>
              {u.ledgerRole === "owner" && (
                <span className="shrink-0 rounded px-1 text-[10px]" style={{ color: "var(--ec-gold-strong)", backgroundColor: "var(--ec-gold-soft)" }}>创建者</span>
              )}
              <span
                className="ec-num shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold"
                style={u.minEntryBps != null
                  ? { color: "var(--ec-gold-strong)", backgroundColor: "var(--ec-gold-soft)", border: "1px solid var(--ec-gold)" }
                  : { color: "var(--ec-muted)", border: "1px solid var(--ec-border)" }}
              >
                {u.minEntryBps != null ? `首付 ${bpsText(u.minEntryBps)}` : "首付默认"}
              </span>
              <span className="ec-num shrink-0 text-[11px]" style={{ color: "var(--ec-muted)" }}>{u.orderCount ?? 0} 单</span>
              <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "var(--ec-muted)" }} />
            </div>
            {(() => { let totalPnl = 0; let closeProceeds = 0; let totalValue = 0; let totalPaid = 0; return u.coins && u.activeCount > 0 ? (
              <div className="ec-num mt-2 overflow-hidden rounded-lg text-[11px]" style={{ border: "1px solid var(--ec-border)" }}>
                <div className={`grid ${USER_TABLE_COLS} text-[10px] font-semibold leading-none`} style={{ color: "var(--ec-muted)", backgroundColor: "var(--ec-surface-2)" }}>
                  {["币", "数量", "首付U", "借款U", "盈亏", "时元"].map((h, i) => (
                    <span key={h} className="truncate px-0.5 py-1.5 text-center" style={i > 0 ? { borderLeft: "1px solid var(--ec-border)" } : undefined}>{h}</span>
                  ))}
                </div>
                {COINS.map(({ s: sym }) => {
                  const c = u.coins![sym];
                  if (sym === "SOL" && c.qty <= 0) return null;
                  const live = priceOf(sym);
                  const pnl = c.qty > 0 && live > 0 ? (live - c.avgPrice) * c.qty : 0;
                  const positionValue = c.value ?? c.avgPrice * c.qty;
                  const paid = c.paid ?? 0;
                  totalPnl += pnl ?? 0;
                  closeProceeds += live > 0 ? live * c.qty : 0;
                  totalValue += positionValue;
                  totalPaid += paid;
                  const cells = [
                    <span key="s" className="truncate px-0.5 py-1.5 text-center font-semibold" style={{ color: "var(--ec-text)" }}>{sym === "SOL" ? "S" : "E"}</span>,
                    <span key="q" className="truncate px-0.5 py-1.5 text-center font-semibold" style={{ color: "var(--ec-text)", borderLeft: "1px solid var(--ec-border)" }}>{fmtAmount(c.qty, c.qty % 1 === 0 ? 0 : 4)}</span>,
                    <span key="d" className="truncate px-0.5 py-1.5 text-center font-semibold" style={{ color: "var(--ec-text)", borderLeft: "1px solid var(--ec-border)" }} title={`已付首付 ${fmtAmount(paid)} U（均价 ${fmtAmount(c.avgPrice, 2)}）`}>{fmtIntU(paid)}</span>,
                    <span key="v" className="truncate px-0.5 py-1.5 text-center font-semibold" style={{ color: "var(--ec-text)", borderLeft: "1px solid var(--ec-border)" }} title={`借款总额 ${fmtAmount(positionValue)} U（均价 ${fmtAmount(c.avgPrice, 2)}）`}>{fmtIntU(positionValue)}</span>,
                    <span key="p" className="truncate px-0.5 py-1.5 text-center font-semibold" style={{ color: pnl > 0 ? "var(--ec-up)" : pnl < 0 ? "var(--ec-down)" : "var(--ec-muted)", borderLeft: "1px solid var(--ec-border)" }}>{fmtPnlInt(pnl)}</span>,
                    <span key="o" className="truncate px-0.5 py-1.5 text-center font-semibold" style={{ color: c.owed > 0 ? "var(--ec-down)" : "var(--ec-muted)", borderLeft: "1px solid var(--ec-border)" }}>{c.owed > 0 ? `-${fmtOwed(c.owed)}` : fmtOwed(0)}</span>,
                  ];
                  return (
                    <div key={sym} className={`grid ${USER_TABLE_COLS}`} style={{ borderTop: "1px solid var(--ec-border)" }}>
                      {cells}
                    </div>
                  );
                })}
                <div className={`grid ${USER_TABLE_COLS}`} style={{ borderTop: "1px solid var(--ec-border)", backgroundColor: "var(--ec-gold-soft)" }}>
                  <span aria-hidden="true" className="col-span-2" />
                  <span className="truncate px-0.5 py-1.5 text-center font-bold" style={{ color: "var(--ec-text)", borderLeft: "1px solid var(--ec-border)" }} title={`已付首付合计 ${fmtAmount(totalPaid)} U`}>{fmtIntU(totalPaid)}</span>
                  <span className="truncate px-0.5 py-1.5 text-center font-bold" style={{ color: "var(--ec-text)", borderLeft: "1px solid var(--ec-border)" }} title={`借款总额合计 ${fmtAmount(totalValue)} U`}>{fmtIntU(totalValue)}</span>
                  <span className="truncate px-0.5 py-1.5 text-center font-bold" style={{ color: totalPnl > 0 ? "var(--ec-up)" : totalPnl < 0 ? "var(--ec-down)" : "var(--ec-muted)", borderLeft: "1px solid var(--ec-border)" }}>{fmtPnlInt(totalPnl)}</span>
                  <span className="truncate px-0.5 py-1.5 text-center font-bold" style={{ color: "var(--ec-down)", borderLeft: "1px solid var(--ec-border)" }}>{u.totalOwed > 0 ? `-${fmtOwed(u.totalOwed)}` : fmtOwed(0)}</span>
                </div>
                <div className="flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold leading-none" style={{ borderTop: "1px solid var(--ec-border)", backgroundColor: "var(--ec-gold-soft)", color: "var(--ec-gold-strong)" }}>
                  <span className="whitespace-nowrap">还清时元约 <span className="text-[13px]">{repayDaysText(u.totalOwed, (u.entryTotal ?? 0) + totalPnl)}</span></span>
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label="还清明细"
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); setRepayUser(u); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); setRepayUser(u); } }}
                    className="inline-flex shrink-0 items-center justify-center leading-none active:opacity-70"
                    style={{ color: "var(--ec-muted)" }}
                  >
                    <CircleHelp className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            ) : (
<div className="mt-1 text-[11px]" style={{ color: "var(--ec-muted)" }}>暂无持有订单</div>
            ); })()}
          </button>
        ))}
        </div>
      </div>

      {repayUser && (
        <RepayDetailSheet
          open
          onClose={() => setRepayUser(null)}
          userId={repayUser.userId}
          userName={repayUser.name}
          priceOf={(c) => (c.symbol === "SOL" ? Number(overviewQ.data?.sol?.price ?? 0) : Number(c.price ?? 0))}
        />
      )}
      {selected && <UserDetail user={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function UserDetail({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [entryDraft, setEntryDraft] = useState<string>(user.minEntryBps != null ? String(user.minEntryBps / 100) : String(DEFAULT_ENTRY_BPS / 100));
  const [status, setStatus] = useState<string | null>(null);
  const [sellTarget, setSellTarget] = useState<AdminClaim | null>(null);
  const [revertTarget, setRevertTarget] = useState<AdminClaim | null>(null);
  const [repayOpen, setRepayOpen] = useState(false);
  const [ledgerClaimId, setLedgerClaimId] = useState<number | null>(null);
  const [, setLocation] = useLocation();

  const current = usersCacheLookup(user);

  const claimsQ = trpc.ethClaim.adminUserClaims.useQuery({ userId: user.userId, status: null }, { retry: 1 });
  const overviewQ = trpc.ethClaim.overview.useQuery(undefined, { staleTime: 30_000, retry: 1 });
  const solPrice = Number(overviewQ.data?.sol?.price ?? 0);
  const priceOf = (c: ClaimView) => (c.symbol === "SOL" ? solPrice : Number(c.price ?? 0));
  const setMut = trpc.ethClaim.adminSetUserMinEntry.useMutation({
    onSuccess: (res) => {
      toast.success(res.minEntryBps == null ? "已恢复系统默认首付" : `最低首付已设为 ${bpsText(res.minEntryBps)}`);
      utils.ethClaim.adminUsers.invalidate();
      utils.ethClaim.overview.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const sellMut = trpc.ethClaim.adminSell.useMutation({
    onSuccess: (res: any) => {
      setSellTarget(null);
      toast.success(`代卖成功，卖出款 ${fmtAmount(Number(res?.proceeds ?? res?.credited ?? 0))} U 已退回客户钱包`);
      utils.ethClaim.adminUserClaims.invalidate({ userId: user.userId });
      utils.ethClaim.adminUsers.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const revertMut = trpc.ethClaim.adminRevertSale.useMutation({
    onSuccess: (res) => {
      setRevertTarget(null);
      toast.success(`已撤回卖出，订单恢复为「${HOLDING.has(res.restoredStatus) ? "持有中" : res.restoredStatus}」，并从客户钱包扣回 ${fmtAmount(res.walletDeducted)} U`);
      utils.ethClaim.adminUserClaims.invalidate({ userId: user.userId });
      utils.ethClaim.adminUsers.invalidate();
      utils.ethClaim.overview.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const [manualTarget, setManualTarget] = useState<AdminClaim | null>(null);
  const [manualAmount, setManualAmount] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [manualDate, setManualDate] = useState("");
  const addManualMut = trpc.ethClaim.adminAddManual.useMutation({
    onSuccess: (res) => {
      toast.success(`${manualTarget?.orderNo ?? ""} ${res.date} 已增加手工时间元 ${fmtAmount(Number(res.amount))}`);
      setManualTarget(null);
      setManualAmount("");
      setManualNote("");
      utils.ethClaim.adminUserClaims.invalidate({ userId: user.userId });
      utils.ethClaim.adminUsers.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const openManual = (c: AdminClaim) => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setManualDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    setManualAmount("");
    setManualNote("");
    setManualTarget(c);
  };
  const manualListQ = trpc.ethClaim.timeDaily.useQuery(
    { claimId: manualTarget?.id ?? 1 },
    { enabled: Boolean(manualTarget), staleTime: 0 },
  );
  const revertManualMut = trpc.ethClaim.adminRevertManual.useMutation({
    onSuccess: () => {
      toast.success("手工时间元已撤回");
      manualListQ.refetch();
      utils.ethClaim.adminUserClaims.invalidate({ userId: user.userId });
      utils.ethClaim.adminUsers.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const submitManual = () => {
    const n = Number(manualAmount.replace(/,/g, ""));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error("请输入大于 0 的时间元");
      return;
    }
    if (!manualTarget) return;
    addManualMut.mutate({ claimId: manualTarget.id, date: manualDate || null, amount: n, note: manualNote.trim() || null });
  };

  const data = claimsQ.data as ListClaimsData | undefined;
  const claims = (data?.claims ?? []) as AdminClaim[];
  const shown = filterClaims(claims, status);
  // 按当前市价平仓：卖出款回客户钱包，M = 当前客户资金 + 全部持有订单卖出款；平仓后公司时间冻结，每天按 M 抵扣。
  const holdings = claims.filter(c => HOLDING.has(c.status));
  const entryTotal = holdings.reduce((sum, c) => sum + Math.max(0, c.entryAmount ?? 0), 0);
  const holdingPnl = holdings.reduce((sum, c) => {
    const live = priceOf(c);
    return sum + (live > 0 ? (live - c.p0) * c.qty : 0);
  }, 0);
  const owedTotal = holdings.reduce((sum, c) => sum + Math.max(0, c.timeOwed ?? 0), 0);
  const dueTotal = holdings.reduce((sum, c) => sum + Math.max(0, c.p0 * c.qty - c.totalPaid), 0);
  const claimsReady = Boolean(data) && !claimsQ.isLoading && !claimsQ.error;

  const saveEntry = (bps: number | null) => setMut.mutate({ userId: user.userId, minEntryBps: bps });
  const submitDraft = () => {
    const n = Number(entryDraft);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      toast.error("请输入 1 到 100 的整数百分比");
      return;
    }
    saveEntry(n * 100);
  };

  return (
    <FullScreenSheet open onClose={onClose} title={user.name}>
      <div className="mx-auto max-w-[480px] space-y-3">
        {/* 客户信息 */}
        <section className="ec-panel-top px-4 py-3">
          <div className="flex items-center gap-3">
            <UserAvatar size="md" username={user.username ?? undefined} nickname={user.name} avatar={user.avatar ?? undefined} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] font-semibold">{user.name}</div>
              <div className="ec-num truncate text-[11px]" style={{ color: "var(--ec-muted)" }}>
                {user.username ? `@${user.username}` : ""} {user.username ? "·" : ""} ID {user.userId}
              </div>
            </div>
          </div>
          <div className="ec-divider my-3 border-t" />
          <div className="ec-num rounded-xl px-3 py-2.5" style={{ backgroundColor: "var(--ec-surface-2)", border: "1px solid var(--ec-border)" }}>
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>首付 + 当前盈亏，还清实时时元约</div>
                <div className="mt-1 flex items-center gap-1 whitespace-nowrap text-[20px] font-bold leading-none" style={{ color: "var(--ec-gold-strong)" }}>
                  {claimsReady ? repayDaysText(owedTotal, entryTotal + holdingPnl) : "--"}
                  <button type="button" onClick={() => setRepayOpen(true)} aria-label="还清明细" className="p-0.5 active:opacity-70" style={{ color: "var(--ec-muted)" }}>
                    <CircleHelp className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>实时欠时元</div>
                <div className="mt-1 text-[15px] font-bold" style={{ color: "var(--ec-down)" }}>-{fmtOwed(owedTotal)}</div>
              </div>
            </div>
            <div className="ec-divider my-2 border-t" />
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-[11px]" style={{ color: "var(--ec-muted)" }}>
              <span>首付 <span style={{ color: "var(--ec-text)" }}>{claimsReady ? fmtAmount(entryTotal) : "--"}</span></span>
              <span>盈亏 <span style={{ color: holdingPnl >= 0 ? "var(--ec-up)" : "var(--ec-down)" }}>{claimsReady ? fmtPnl(holdingPnl) : "--"}</span></span>
              <span>尾款 <span style={{ color: "var(--ec-text)" }}>{claimsReady ? fmtAmount(dueTotal) : "--"}</span> U</span>
            </div>
          </div>
        </section>

        {/* 最低首付：一行输入，1% 步进 */}
        <section className="ec-panel p-4">
          <div className="flex items-center gap-2">
            <div className="min-w-0 shrink-0">
              <div className="text-[14px] font-semibold" style={{ color: "var(--ec-gold)" }}>最低首付</div>
              <div className="ec-num mt-0.5 whitespace-nowrap text-[11px]" style={{ color: "var(--ec-muted)" }}>
                {current.minEntryBps != null ? `已设 ${bpsText(current.minEntryBps)}` : "系统默认"}
              </div>
            </div>
            <div className="ec-input flex h-10 min-w-0 flex-1 items-center px-3">
              <input
                aria-label="最低首付百分比"
                inputMode="numeric"
                placeholder="如 10"
                value={entryDraft}
                onChange={(e) => { if (isIntDraft(e.target.value)) setEntryDraft(e.target.value); }}
                className="ec-num h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none"
                style={{ color: "var(--ec-text)" }}
              />
              <span className="text-[13px]" style={{ color: "var(--ec-muted)" }}>%</span>
            </div>
            <button type="button" onClick={submitDraft} disabled={setMut.isPending} className="ec-btn-primary h-10 shrink-0 px-4 text-[14px]">
              {setMut.isPending ? "保存中" : "保存"}
            </button>
            {current.minEntryBps != null && (
              <button
                type="button"
                onClick={() => saveEntry(null)}
                disabled={setMut.isPending}
                className="shrink-0 whitespace-nowrap px-1 text-[12px] font-semibold active:opacity-70"
                style={{ color: "var(--ec-gold-strong)" }}
              >
                恢复默认
              </button>
            )}
          </div>
        </section>

        {/* 订单 */}
        <section className="ec-panel p-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <h3 className="text-[14px] font-semibold" style={{ color: "var(--ec-gold)" }}>订单</h3>
            <div className="flex items-center gap-1.5">
              {STATUS_FILTERS.map(f => (
                <button
                  key={String(f.id)}
                  type="button"
                  onClick={() => setStatus(f.id)}
                  className={`ec-num h-7 whitespace-nowrap rounded-full px-2.5 text-[12px] ${status === f.id ? "ec-chip-active" : "ec-chip"}`}
                >
                  {f.label} <span className="font-bold">{filterClaims(claims, f.id).length}</span>
                </button>
              ))}
              {/* 以客户身份打开其时间元首页，看到与客户本人完全相同的账本 */}
              <button
                type="button"
                onClick={() => {
                  try { sessionStorage.setItem("view-as-user-id", String(user.userId)); } catch { /* 存储不可用时仍带 URL 参数 */ }
                  setLocation(`/ledger/52/eth-claim?viewAs=${user.userId}`);
                }}
                className="ec-num h-7 whitespace-nowrap rounded-full px-2.5 text-[12px] font-semibold ec-chip"
                style={{ color: "var(--ec-gold-strong)" }}
              >
                账本
              </button>
            </div>
          </div>
          {claimsQ.isLoading && <LoadingPanel text="加载订单" />}
          {claimsQ.error && <ErrorPanel message={claimsQ.error.message} onRetry={() => claimsQ.refetch()} />}
          {data && shown.length === 0 && (
            <p className="py-6 text-center text-[13px]" style={{ color: "var(--ec-muted)" }}>暂无订单</p>
          )}
          <div className="space-y-2">
            {shown.map(c => (
              <AdminClaimRow
                key={c.id}
                claim={c}
                onSell={() => setSellTarget(c)}
                onRevert={() => setRevertTarget(c)}
                onManual={() => openManual(c)}
                onLedger={() => setLedgerClaimId(c.id)}
                livePrice={priceOf(c)}
              />
            ))}
          </div>
        </section>
      </div>

      {ledgerClaimId != null && <TimeDailySheet claimId={ledgerClaimId} onClose={() => setLedgerClaimId(null)} />}
      <RepayDetailSheet open={repayOpen} onClose={() => setRepayOpen(false)} userId={user.userId} userName={user.name} priceOf={priceOf} />

      <BottomSheet open={Boolean(manualTarget)} onClose={() => setManualTarget(null)} title={`${manualTarget?.orderNo ?? ""} · 加时间元`} footer={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setManualTarget(null)} className="ec-btn-ghost h-11 text-[14px]">取消</button>
          <button type="button" disabled={addManualMut.isPending} onClick={submitManual} className="ec-btn-primary h-11 text-[14px]">
            {addManualMut.isPending ? "添加中" : "确认添加"}
          </button>
        </div>
      }>
        <div className="space-y-3 text-[13px]">
          <p style={{ color: "var(--ec-muted)" }}>
            在这张订单这一天的「当日贷出」里增加时间元，计入欠时元。客户的时间元账本上这一天会显示「手工」标签，点开可看备注。
          </p>
          <div className="flex flex-wrap gap-2">
            {[10000, 20000, 50000, 100000].map(v => (
              <button
                key={v}
                type="button"
                onClick={() => setManualAmount(String(v))}
                className={`ec-num h-8 rounded-lg px-3 text-[13px] ${Number(manualAmount) === v ? "ec-chip-active" : "ec-chip"}`}
              >
                {fmtAmount(v / 10000, 0)}万
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="ec-input flex h-10 items-center px-3">
              <input
                aria-label="手工时间元"
                inputMode="decimal"
                placeholder="时间元"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value.replace(/[^\d.]/g, ""))}
                className="ec-num h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none"
                style={{ color: "var(--ec-text)" }}
              />
              <span className="text-[12px]" style={{ color: "var(--ec-muted)" }}>时元</span>
            </div>
            <div className="ec-input flex h-10 items-center px-3">
              <input
                aria-label="日期"
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="ec-num h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none"
                style={{ color: "var(--ec-text)", colorScheme: "dark" }}
              />
            </div>
          </div>
          <div className="ec-input flex min-h-10 items-center px-3 py-2">
            <input
              aria-label="手工备注"
              maxLength={500}
              placeholder="原因 / 备注：如 1000 SOL @60 U"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
              style={{ color: "var(--ec-text)" }}
            />
          </div>
          {(() => {
            const rows = (((manualListQ.data as any)?.manualTimes ?? []) as { id: number; date: string; amount: number; note: string; createdByName: string | null; revertedAt: number | null }[]);
            const active = rows.filter(r => r.revertedAt == null);
            if (active.length === 0) return null;
            return (
              <div className="overflow-hidden rounded-lg" style={{ border: "1px solid var(--ec-border)" }}>
                <div className="px-3 py-1.5 text-[11px] font-semibold" style={{ color: "var(--ec-muted)", backgroundColor: "var(--ec-surface-2)" }}>已加手工时间元</div>
                {active.map(r => (
                  <div key={r.id} className="flex items-start justify-between gap-2 px-3 py-2" style={{ borderTop: "1px solid var(--ec-border)" }}>
                    <div className="min-w-0 flex-1">
                      <div className="ec-num text-[13px] font-semibold">{r.date} · +{fmtAmount(r.amount)} 时元</div>
                      {r.note && <div className="mt-0.5 break-words text-[11px]" style={{ color: "var(--ec-muted)" }}>{r.note}</div>}
                    </div>
                    <button
                      type="button"
                      disabled={revertManualMut.isPending}
                      onClick={() => revertManualMut.mutate({ id: r.id })}
                      className="ec-btn-ghost h-7 shrink-0 px-2.5 text-[12px] font-semibold"
                      style={{ color: "var(--ec-gold-strong)" }}
                    >
                      撤回
                    </button>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </BottomSheet>

      <BottomSheet open={Boolean(sellTarget)} onClose={() => setSellTarget(null)} title="代客户卖出" footer={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setSellTarget(null)} className="ec-btn-ghost h-11 text-[14px]">取消</button>
          <button
            type="button"
            disabled={sellMut.isPending}
            onClick={() => sellTarget && sellMut.mutate({ claimId: sellTarget.id })}
            className="ec-btn-primary h-11 text-[14px]"
          >
            {sellMut.isPending ? "卖出中" : "确认卖出"}
          </button>
        </div>
      }>
        {sellTarget && <SellPreview claim={sellTarget} price={priceOf(sellTarget)} />}
      </BottomSheet>

      <BottomSheet open={Boolean(revertTarget)} onClose={() => setRevertTarget(null)} title="撤回卖出" footer={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setRevertTarget(null)} className="ec-btn-ghost h-11 text-[14px]">取消</button>
          <button
            type="button"
            disabled={revertMut.isPending}
            onClick={() => revertTarget && revertMut.mutate({ claimId: revertTarget.id })}
            className="ec-btn-primary h-11 text-[14px]"
          >
            {revertMut.isPending ? "撤回中" : "确认撤回"}
          </button>
        </div>
      }>
        {revertTarget?.lastSale && (
          <div className="space-y-2 text-[13px]">
            <p style={{ color: "var(--ec-warn)" }}>
              撤回后，订单恢复到卖出前的状态，并从客户钱包扣回卖出时退回的 {fmtAmount(revertTarget.lastSale.credited)} U。仅限卖出后没有新流水或结算时操作。
            </p>
            <Line label="卖出时间" value={fmtDateTime(revertTarget.lastSale.at)} />
            <Line label="卖出款（退回钱包）" value={`${fmtAmount(revertTarget.lastSale.credited)} U`} />
            <Line label="操作人" value={revertTarget.lastSale.byAdmin ? "管理员代卖" : "客户自行卖出"} />
          </div>
        )}
      </BottomSheet>
    </FullScreenSheet>
  );
}

/** 从 adminUsers 缓存读取最新设置（保存后立即刷新展示）。 */
function usersCacheLookup(user: AdminUser): AdminUser {
  const utils = trpc.useUtils();
  const cached = utils.ethClaim.adminUsers.getData()?.users as AdminUser[] | undefined;
  return cached?.find(u => u.userId === user.userId) ?? user;
}

function Line({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span style={{ color: "var(--ec-muted)" }}>{label}</span>
      <span className="ec-num font-semibold">{value}</span>
    </div>
  );
}

function AdminClaimRow({ claim: c, livePrice, onSell, onRevert, onManual, onLedger }: { claim: AdminClaim; livePrice: number; onSell: () => void; onRevert: () => void; onManual: () => void; onLedger: () => void }) {
  // 平时只展示订单内容；点订单标题进入编辑状态，才显示状态与“账本 / 加时元 / 卖出”等操作。
  const [editing, setEditing] = useState(false);
  const holding = HOLDING.has(c.status);
  const sale = c.lastSale;
  const canRevert = c.status === "sold" && sale && sale.byAdmin && !sale.revertedAt;
  const price = livePrice;
  const target = c.p0 * c.qty;
  return (
    <div
      className="rounded-lg p-3"
      style={{ border: `1px solid ${editing ? "var(--ec-gold)" : "var(--ec-border)"}`, backgroundColor: "var(--ec-surface-2)" }}
    >
      <button
        type="button"
        onClick={() => setEditing(v => !v)}
        aria-expanded={editing}
        className="flex w-full items-center gap-1.5 whitespace-nowrap text-left active:opacity-80"
      >
        <span className="ec-num min-w-0 flex-1 truncate text-[13px] font-semibold">
          {c.orderNo ?? c.id} · {c.symbol ?? "ETH"} × {fmtAmount(c.qty, 4)}
        </span>
        {editing
          ? <ChevronUp className="h-4 w-4 shrink-0" style={{ color: "var(--ec-muted)" }} />
          : <ChevronDown className="h-4 w-4 shrink-0" style={{ color: "var(--ec-muted)" }} />}
      </button>
      {editing && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 whitespace-nowrap">
          <StatusBadge status={c.status} label={c.statusLabel} />
          <button type="button" onClick={onLedger} className="ec-btn-ghost h-7 shrink-0 px-2 text-[12px] font-semibold" style={{ color: "var(--ec-gold-strong)" }}>
            账本
          </button>
          {holding && (
            <button type="button" onClick={onManual} className="ec-btn-ghost h-7 shrink-0 px-2 text-[12px] font-semibold" style={{ color: "var(--ec-gold-strong)" }}>
              加时元
            </button>
          )}
          {holding && (
            <button type="button" onClick={onSell} className="ec-btn-ghost h-7 shrink-0 px-2 text-[12px] font-semibold" style={{ color: "var(--ec-warn)" }}>
              卖出
            </button>
          )}
          {canRevert && (
            <button type="button" onClick={onRevert} className="ec-btn-ghost h-7 shrink-0 px-2 text-[12px] font-semibold" style={{ color: "var(--ec-gold-strong)" }}>
              撤回卖出
            </button>
          )}
        </div>
      )}
      {(() => {
        const pnl = price > 0 ? (price - c.p0) * c.qty : 0;
        const owed = Math.max(0, Number(c.timeOwed ?? 0));
        const pnlColor = !holding || price <= 0 ? "var(--ec-text)" : pnl > 0 ? "var(--ec-up)" : pnl < 0 ? "var(--ec-down)" : "var(--ec-muted)";
        const cells: { label: string; value: string; unit?: string; color?: string; bold?: boolean }[] = [
          { label: "购买价", value: fmtAmount(c.p0), unit: "U" },
          { label: `已付 ${fmtPctRatio(c.progress, 1)}`, value: fmtAmount(c.totalPaid), unit: "U" },
          holding
            ? { label: "欠时元", value: owed > 0 ? `-${fmtOwed(owed)}` : "0", color: owed > 0 ? "var(--ec-down)" : "var(--ec-muted)" }
            : { label: "进度", value: fmtPctRatio(c.progress, 1) },
          ...(holding ? [
            { label: "现价", value: price > 0 ? fmtAmount(price) : "--", unit: "U" },
            { label: "盈亏", value: price > 0 ? `${pnl >= 0 ? "+" : "-"}${fmtAmount(Math.abs(pnl))}` : "--", unit: "U", color: pnlColor, bold: true },
            { label: "预计还清", value: price > 0 ? repayDaysText(owed, Math.max(0, c.entryAmount ?? 0) + pnl) : "--", color: "var(--ec-gold-strong)", bold: true },
          ] : []),
        ];
        return (
          <div className="ec-num mt-2.5 grid grid-cols-3 text-[13px] leading-[18px]">
            {cells.map((cell, i) => (
              <div
                key={cell.label}
                className={`flex min-w-0 flex-col items-center justify-start py-1.5 text-center ${i % 3 !== 0 ? "border-l" : ""} ${i >= 3 ? "border-t" : ""}`}
                style={{ borderColor: "var(--ec-border)" }}
              >
                <div className="h-[16px] w-full truncate text-[11px] leading-[16px]" style={{ color: "var(--ec-muted)" }}>{cell.label}</div>
                <div className={`mt-1 h-[20px] w-full truncate ${cell.bold ? "font-bold" : "font-semibold"}`} style={{ color: cell.color }}>
                  {cell.value}
                  {cell.unit ? <span className="ml-0.5 text-[11px] font-normal" style={{ color: "var(--ec-muted)" }}>{cell.unit}</span> : null}
                </div>
              </div>
            ))}
          </div>
        );
      })()}
      {c.status === "sold" && sale && (
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="ec-num text-[11px]" style={{ color: "var(--ec-muted)" }}>
            {sale.byAdmin ? "管理员代卖" : "客户自行卖出"} · {fmtDateTime(sale.at)} · {fmtAmount(sale.credited)} U
          </span>
          <span className="shrink-0 text-[11px]" style={{ color: "var(--ec-muted)" }}>
            {sale.revertedAt ? `已于 ${fmtDateTime(sale.revertedAt)} 撤回` : ""}
          </span>
        </div>
      )}
    </div>
  );
}

function SellPreview({ claim: c, price }: { claim: AdminClaim; price: number }) {
  const proceeds = price * c.qty;
  const target = c.p0 * c.qty;
  return (
    <div className="space-y-2 text-[13px]">
      <p style={{ color: "var(--ec-warn)" }}>
        将按当前市价替客户卖出 #{c.orderNo ?? c.id}（{c.symbol ?? "ETH"} × {fmtAmount(c.qty, 4)}），卖出款直接退回客户钱包。如卖错，可在卖出后撤回。
      </p>
      <Line label="购买价" value={`${fmtAmount(c.p0)} U`} />
      <Line label="当前市价" value={price > 0 ? `${fmtAmount(price)} U` : "--"} />
      <Line label="卖出款（退回钱包）" value={`${fmtAmount(proceeds)} U`} />
      <Line label="与购买价值相比" value={`${proceeds - target >= 0 ? "+" : ""}${fmtAmount(proceeds - target)} U`} />
      <Line label="客户资金 M" value={`${fmtAmount(c.balance)} U`} />
    </div>
  );
}

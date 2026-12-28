import type { ReactNode } from "react";
import { ArrowLeft, Loader2, X } from "lucide-react";
import type { EthClaimConfig, EthClaimStatus, EthClaimTier } from "@shared/eth-claim";

export interface ClaimView {
  orderNo: string;
  id: number;
  symbol?: "ETH" | "SOL";
  timeOwed?: number;
  tier: EthClaimTier;
  status: EthClaimStatus;
  statusLabel: string;
  statusMessage: string;
  createdAt: number;
  updatedAt: number;
  p0: number;
  qty: number;
  entryPct: number;
  leverage: number;
  entryAmount: number;
  totalPaid: number;
  balance: number;
  companyTime: number;
  clientTime: number;
  ctFrozen: boolean;
  lastSettleDate: string;
  fullPaidAt: number | null;
  soldAt: number | null;
  saleProceeds: number | null;
  terminatedAt: number | null;
  terminatedPrice: number | null;
  withdrawnTotal: number;
  target: number;
  gap: number;
  equity: number;
  progress: number;
  settleDays: number | null;
  canWithdraw: boolean;
  withdrawable: number;
  safetyPrice: number | null;
  safetyDropPct: number | null;
  holding: boolean;
  price: number | null;
  priceUpdatedAt: number;
  displayName?: string | null;
}

export interface PriceInfo {
  price: string | null;
  change24hPct: string | null;
  updatedAt: number;
  paused: boolean;
  pauseReason: string | null;
  usableCount: number;
}

export interface SolPriceInfo {
  price: string | null;
  change24hPct: string | null;
  updatedAt: number;
  paused: boolean;
  pauseReason: string | null;
}

export interface OverviewData {
  isAdmin: boolean;
  /** 管理员为该用户单独设置的最低首付（bps），null 表示按系统档位。 */
  minEntryBpsOverride?: number | null;
  ledgerRole: string | null;
  realNameVerified: boolean;
  price: PriceInfo;
  sol?: SolPriceInfo | null;
  config: {
    product: EthClaimConfig["product"];
    tiers: EthClaimConfig["tiers"];
    qtyTiers: EthClaimConfig["qtyTiers"];
    safetyLine: EthClaimConfig["safetyLine"];
    price: { minSources: number; pauseDeviationPct: string; sourceCount: number };
    risk: { kycRequired: boolean };
    access: EthClaimConfig["access"];
  };
  wallet: { total: number; frozen: number; available: number };
  mine: { activeCount: number; byStatus: Record<string, number> };
  limits: { experienceUsedQty: number; standardUsedQty: number; platformUsedQty: number };
}

export interface SnapshotRow {
  date: string;
  price: number;
  balance: number;
  companyTime: number;
  clientTime: number;
  gap: number;
  status: EthClaimStatus;
}

export interface EntryRow {
  id: number;
  claimId: number;
  type: "entry" | "pay" | "sale" | "withdraw" | "terminate";
  amount: number;
  price: number | null;
  at: number;
  balanceAfter: number;
  walletBalanceAfter: number | null;
  note: string | null;
}

export interface ClaimDetailData {
  price: string | null;
  change24hPct: string | null;
  priceUpdatedAt: number;
  pricePaused: boolean;
  pricePauseReason: string | null;
  claim: ClaimView;
  isAdmin: boolean;
  isOwnerView: boolean;
  config: Pick<EthClaimConfig, "product" | "safetyLine">;
  snapshots: SnapshotRow[];
  entries: Omit<EntryRow, "claimId" | "walletBalanceAfter">[];
}

export interface ListClaimsData {
  price: string | null;
  change24hPct: string | null;
  priceUpdatedAt: number;
  claims: ClaimView[];
}

export interface AdminPriceSource {
  id: string;
  label: string;
  ok: boolean;
  price: string | null;
  changePct: string | null;
  error: string | null;
}

export interface AdminStateData {
  isAdmin: boolean;
  config: EthClaimConfig;
  price: {
    price: string | null;
    change24hPct: string | null;
    updatedAt: number;
    sources: AdminPriceSource[];
    usableCount: number;
    outliers: string[];
    paused: boolean;
    pauseReason: string | null;
  };
  settlementRuns: {
    settleDate: string;
    status: string;
    price: number | null;
    changePct: number | null;
    reason: string | null;
    processed: number;
    failed: number;
    attempts: number;
    lastAttemptAt: number;
    finishedAt: number | null;
  }[];
  stats: {
    openClaims: { status: string; tier: string; cnt: number; qty: number; balance: number }[];
    todayNewClaims: number;
    totalUsers: number;
  };
}

const AMOUNT_FMT = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** 千分位，最多 2 位小数（去掉无意义的 .00）。 */
export function fmtSmart(value: number | null | undefined, digits = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "--";
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(n);
}

export function fmtAmount(value: number | null | undefined, digits = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "--";
  return AMOUNT_FMT.format(digits === 2 ? n : Number(n.toFixed(digits)));
}

export function fmtLeverage(value: number | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "--";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function fmtSignedAmount(value: number, digits = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "--";
  const text = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(Math.abs(n));
  if (Math.abs(n) < 1e-9) return text;
  return n > 0 ? `+${text}` : `-${text}`;
}

export function fmtPctRatio(value: number | null | undefined, digits = 2, signed = false): string {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return "--";
  const pct = n * 100;
  const sign = signed && pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(digits)}%`;
}

export function fmtDays(value: number | null | undefined): string {
  const n = Number(value);
  if (value == null || !Number.isFinite(n) || n <= 0) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function fmtDateTime(ms: number | null | undefined): string {
  if (!ms) return "--";
  const d = new Date(Number(ms));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtUtcTime(ms: number | null | undefined): string {
  if (!ms) return "--";
  const d = new Date(Number(ms));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export const STATUS_ORDER: EthClaimStatus[] = ["active", "full_paid", "sold", "settled", "terminated", "closed"];

export function StatusBadge({ status, label, size = "sm" }: { status: EthClaimStatus; label?: string; size?: "sm" | "lg" }) {
  const tone: Record<EthClaimStatus, { color: string; bg: string; border: string }> = {
    active: { color: "var(--ec-gold-strong)", bg: "var(--ec-gold-soft)", border: "var(--ec-gold)" },
    full_paid: { color: "var(--ec-up)", bg: "rgba(255, 92, 92, 0.12)", border: "var(--ec-up)" },
    sold: { color: "var(--ec-text)", bg: "var(--ec-surface-3)", border: "var(--ec-border-strong)" },
    settled: { color: "var(--ec-success)", bg: "rgba(47, 191, 113, 0.12)", border: "var(--ec-success)" },
    terminated: { color: "var(--ec-danger)", bg: "rgba(255, 92, 92, 0.12)", border: "var(--ec-danger)" },
    closed: { color: "var(--ec-muted)", bg: "var(--ec-surface-3)", border: "var(--ec-border)" },
  };
  const t = tone[status] ?? tone.closed;
  return (
    <span
      className={`ec-num inline-flex items-center justify-center rounded-full font-semibold ${size === "lg" ? "px-3.5 py-1 text-sm" : "px-2.5 py-0.5 text-[11px]"}`}
      style={{ color: t.color, backgroundColor: t.bg, border: `1px solid ${t.border}` }}
    >
      {label}
    </span>
  );
}

export function LoadingPanel({ text = "加载中" }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm" style={{ color: "var(--ec-muted)" }}>
      <Loader2 className="h-4 w-4 animate-spin" />
      <span>{text}</span>
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="ec-panel mx-4 mt-4 p-6 text-center">
      <p className="text-sm" style={{ color: "var(--ec-text)" }}>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="ec-btn-ghost mt-4 px-5 py-2 text-sm">重试</button>
      )}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(1, Number(value) || 0)) * 100;
  return (
    <div className="ec-progress-track h-2 w-full">
      <div className="ec-progress-fill h-2" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-6 w-11 flex-shrink-0 rounded-full transition-colors"
      style={{ backgroundColor: checked ? "var(--ec-gold)" : "var(--ec-surface-3)", border: "1px solid var(--ec-border)" }}
    >
      <span
        className="absolute top-0.5 h-4.5 w-4.5 rounded-full transition-all"
        style={{
          width: 18,
          height: 18,
          left: checked ? 22 : 3,
          top: 2,
          backgroundColor: checked ? "#1A1408" : "var(--ec-muted)",
        }}
      />
    </button>
  );
}

export function BottomSheet({ open, onClose, title, children, footer }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ backgroundColor: "var(--ec-overlay)" }} onClick={onClose}>
      <div
        className="w-full max-w-[480px] rounded-t-3xl px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3"
        style={{ backgroundColor: "var(--ec-surface)", borderTop: "1px solid var(--ec-border-strong)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ backgroundColor: "var(--ec-border-strong)" }} />
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold">{title}</h3>
          <button type="button" onClick={onClose} aria-label="关闭" className="p-1" style={{ color: "var(--ec-muted)" }}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[66vh] overflow-y-auto">{children}</div>
        {footer && <div className="pt-3">{footer}</div>}
      </div>
    </div>
  );
}

export function FullScreenSheet({ open, onClose, title, children, footer, headerExtra }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  headerExtra?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex flex-col" style={{ backgroundColor: "var(--ec-bg)" }}>
      <div className="flex h-12 flex-shrink-0 items-center justify-between px-4" style={{ borderBottom: "1px solid var(--ec-border)" }}>
        <button type="button" onClick={onClose} aria-label="返回" className="p-1" style={{ color: "var(--ec-text)" }}>
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="text-base font-semibold">{title}</span>
        <span className="flex min-w-7 items-center justify-end">{headerExtra}</span>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
      {footer && (
        <div className="flex-shrink-0 px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3" style={{ borderTop: "1px solid var(--ec-border)", backgroundColor: "var(--ec-surface)" }}>
          {footer}
        </div>
      )}
    </div>
  );
}

export function RowItem({ label, value, tone, large }: { label: string; value: ReactNode; tone?: string; large?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>{label}</div>
      <div className={`ec-num mt-0.5 truncate font-bold ${large ? "text-lg" : "text-[15px]"}`} style={{ color: tone ?? "var(--ec-text)" }}>{value}</div>
    </div>
  );
}

export function isAmountDraft(text: string): boolean {
  return /^\d{0,12}(?:\.\d{0,8})?$/.test(text);
}

export function isIntDraft(text: string): boolean {
  return /^\d{0,6}$/.test(text);
}

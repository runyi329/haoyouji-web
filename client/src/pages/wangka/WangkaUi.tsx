import React from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Home, Loader2, PawPrint, ReceiptText, ShoppingBag, UserRound, Wallet } from "lucide-react";
import { WK, wkPath } from "./wangka-theme";

export function PageShell({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-h-screen ${className}`} style={{ background: WK.canvas, color: WK.text }}>
      <div className="mx-auto min-h-screen max-w-md">{children}</div>
    </div>
  );
}

export function TopBar({
  title,
  back,
  right,
  transparent = false,
  hideBack = false,
}: {
  title: string;
  back?: () => void;
  right?: React.ReactNode;
  transparent?: boolean;
  hideBack?: boolean;
}) {
  const [, navigate] = useLocation();
  const goBack = back || (() => window.history.length > 1 ? window.history.back() : navigate(wkPath()));
  return (
    <header
      className="sticky top-0 z-30 flex h-14 items-center gap-2 px-3"
      style={{
        background: transparent ? "transparent" : "rgba(255,249,243,0.94)",
        borderBottom: transparent ? "none" : `1px solid ${WK.line}`,
        backdropFilter: transparent ? undefined : "blur(14px)",
      }}
    >
      {!hideBack && (back !== undefined || !transparent) ? (
        <button
          type="button"
          onClick={goBack}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full active:scale-95"
          style={{ background: transparent ? "rgba(255,255,255,0.7)" : "transparent" }}
          aria-label="返回"
        >
          <ArrowLeft size={20} style={{ color: WK.ink }} />
        </button>
      ) : null}
      <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold" style={{ color: WK.ink }}>
        {title}
      </h1>
      {right}
    </header>
  );
}

export function Card({
  children,
  className = "",
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const Component: any = onClick ? "button" : "div";
  return (
    <Component
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`w-full rounded-[22px] text-left ${className}`}
      style={{ background: WK.paper, boxShadow: "0 8px 26px rgba(101,58,73,0.06)" }}
    >
      {children}
    </Component>
  );
}

export function Button({
  children,
  onClick,
  kind = "primary",
  disabled,
  loading,
  className = "",
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  kind?: "primary" | "ghost" | "quiet" | "danger";
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  const styles: Record<string, React.CSSProperties> = {
    primary: { background: WK.primary, color: "#FFFFFF" },
    ghost: { background: WK.primarySoft, color: WK.primaryDark },
    quiet: { background: "#FFFFFF", color: WK.text, border: `1px solid ${WK.line}` },
    danger: { background: WK.dangerSoft, color: WK.danger },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-5 text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 ${className}`}
      style={styles[kind]}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[12px] font-semibold" style={{ color: WK.muted }}>
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11px]" style={{ color: WK.subtle }}>{hint}</span> : null}
    </label>
  );
}

export const inputStyle: React.CSSProperties = {
  width: "100%",
  minWidth: 0,
  maxWidth: "100%",
  boxSizing: "border-box",
  height: 44,
  borderRadius: 14,
  border: `1px solid ${WK.line}`,
  background: "#FFFFFF",
  padding: "0 13px",
  fontSize: 14,
  color: WK.ink,
  outline: "none",
};

export function Loading({ text = "加载中…" }: { text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-20 text-xs" style={{ color: WK.muted }}>
      <Loader2 size={22} className="animate-spin" style={{ color: WK.primary }} />
      {text}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-full" style={{ background: WK.primarySoft }}>
        <PawPrint size={26} style={{ color: WK.primary }} />
      </div>
      <div className="text-sm font-semibold" style={{ color: WK.ink }}>{title}</div>
      {description ? <p className="mt-1.5 text-xs leading-5" style={{ color: WK.muted }}>{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function BottomNav({ active }: { active: "home" | "pets" | "ledger" | "orders" | "me" }) {
  const [, navigate] = useLocation();
  const items = [
    { key: "home", label: "首页", icon: Home, href: wkPath() },
    { key: "pets", label: "档案", icon: PawPrint, href: wkPath("/pets") },
    { key: "ledger", label: "账本", icon: Wallet, href: wkPath("/ledger") },
    { key: "orders", label: "订单", icon: ReceiptText, href: wkPath("/orders") },
    { key: "me", label: "我的", icon: UserRound, href: wkPath("/me") },
  ] as const;
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40"
      style={{ background: "rgba(255,249,243,0.97)", borderTop: `1px solid ${WK.line}`, backdropFilter: "blur(16px)" }}
    >
      <div className="mx-auto flex h-[64px] max-w-md items-center justify-around px-4">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.href)}
              className="flex min-w-14 flex-col items-center gap-1 text-[10px] font-medium"
              style={{ color: isActive ? WK.primary : WK.muted }}
            >
              <Icon size={20} strokeWidth={isActive ? 2.4 : 1.8} />
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function CartFab({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-[78px] right-4 z-40 grid h-12 w-12 place-items-center rounded-full shadow-lg active:scale-95"
      style={{ background: WK.primary, color: "#FFFFFF" }}
      aria-label="购物车"
    >
      <ShoppingBag size={20} />
      {count > 0 ? (
        <span
          className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold"
          style={{ background: WK.ink, color: "#FFFFFF" }}
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}

export function SectionTitle({ title, extra }: { title: string; extra?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-end justify-between">
      <h2 className="text-[15px] font-bold" style={{ color: WK.ink }}>{title}</h2>
      {extra}
    </div>
  );
}

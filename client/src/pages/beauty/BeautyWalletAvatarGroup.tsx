/**
 * 奢贝美容院 - 顶部「钱包 + 头像」组合（沿用米伴做法）
 * 左侧可用余额（点击进入奢贝钱包），右侧头像（点击展开个人菜单），同处一个容器，视觉上是一个整体。
 * 暖白底、直角、细线，金额沿用全局金色，不使用 emoji。
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Heart, LogOut, ShoppingBag, User } from "lucide-react";
import AnimatedWalletLogo from "@/components/AnimatedWalletLogo";
import { useAuth } from "@/_core/hooks/useAuth";
import { useMibanWalletValue } from "../miban/useMibanWalletValue";
import { BEAUTY_UI } from "./beauty-shop-ui";

export default function BeautyWalletAvatarGroup() {
  const { user, isAuthenticated, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { value, isLoading, error } = useMibanWalletValue();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const amount = !isAuthenticated
    ? "登录查看"
    : error
      ? "暂不可用"
      : isLoading || !value
        ? "加载中…"
        : value.availableCny == null
          ? "估值待更新"
          : `¥${value.availableCny.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const go = (href: string) => {
    setOpen(false);
    setLocation(href);
  };

  const initial = (user?.username || "我").charAt(0).toUpperCase();
  const displayName = user?.name || user?.username || "用户";

  return (
    <div
      ref={ref}
      className="relative flex h-9 shrink-0 items-center border"
      style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}
    >
      <Link
        href={isAuthenticated ? "/beauty/wallet?from=beauty" : "/login"}
        className="flex h-full min-w-0 items-center gap-1 pl-1 pr-2 active:opacity-70"
        aria-label="钱包可用余额"
        title="全部资产剔除冻结后的可用余额"
      >
        <span className="h-6 w-5 shrink-0"><AnimatedWalletLogo /></span>
        <span className="min-w-0 leading-none">
          <span className="block whitespace-nowrap text-[9px] leading-3" style={{ color: BEAUTY_UI.faint }}>可用余额</span>
          <span className="mt-[3px] block whitespace-nowrap text-[12px] font-bold leading-[13px] tabular-nums" style={{ color: BEAUTY_UI.gold }}>
            {amount}
          </span>
        </span>
      </Link>
      <span aria-hidden="true" className="h-5 w-px shrink-0" style={{ background: BEAUTY_UI.line }} />
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-label="账户菜单"
        aria-expanded={open}
        className="mx-1 flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border active:opacity-70"
        style={{ borderColor: BEAUTY_UI.rose, background: BEAUTY_UI.accentSoft }}
      >
        {user?.avatar ? (
          <img src={user.avatar} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="text-[12px] font-semibold" style={{ color: BEAUTY_UI.accent }}>{initial}</span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full z-50 mt-1.5 w-40 overflow-hidden border"
          style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, boxShadow: "0 16px 40px rgba(23,19,15,0.10)" }}
        >
          <div className="border-b px-4 py-2.5" style={{ borderColor: BEAUTY_UI.line }}>
            <p className="truncate text-[13px] font-semibold" style={{ color: BEAUTY_UI.ink }}>{displayName}</p>
            <p className="mt-0.5 text-[10px]" style={{ color: BEAUTY_UI.faint }}>奢贝美容院 · 会员</p>
          </div>
          <button type="button" onClick={() => go("/beauty/profile")} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[13px] font-medium active:bg-black/5" style={{ color: BEAUTY_UI.ink }}>
            <User className="h-4 w-4" strokeWidth={1.4} />个人中心
          </button>
          <button type="button" onClick={() => go("/beauty/favorites")} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[13px] font-medium active:bg-black/5" style={{ color: BEAUTY_UI.ink }}>
            <Heart className="h-4 w-4" strokeWidth={1.4} />我的收藏
          </button>
          <button type="button" onClick={() => go("/beauty/cart")} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[13px] font-medium active:bg-black/5" style={{ color: BEAUTY_UI.ink }}>
            <ShoppingBag className="h-4 w-4" strokeWidth={1.4} />购物车
          </button>
          <button
            type="button"
            onClick={async () => { setOpen(false); await logout(); setLocation("/login"); }}
            className="flex w-full items-center gap-2.5 border-t px-4 py-2.5 text-[13px] font-medium active:bg-black/5"
            style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
          >
            <LogOut className="h-4 w-4" strokeWidth={1.4} />退出登录
          </button>
        </div>
      )}
    </div>
  );
}

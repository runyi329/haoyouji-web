import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  ChevronRight,
  Heart,
  LogOut,
  MapPin,
  MoreHorizontal,
  PencilLine,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { clearToken } from "@/lib/tokenStorage";
import { AmwayAvatarUploader } from "./AmwayAvatarUploader";
import { AmwayBottomNav } from "./AmwayBottomNav";
import "./amway-account.css";

function maskedPhone(phone?: string | null) {
  if (!phone) return "未绑定手机号";
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function money(value: number) {
  return value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function AmwayMe() {
  const [, navigate] = useLocation();
  const me = trpc.auth.me.useQuery(undefined, { retry: 1, staleTime: 0 });
  const cnyBalance = trpc.recharge.getCnyBalance.useQuery(undefined, { retry: 1 });
  const usdtBalance = trpc.recharge.getUsdtBalanceSummary.useQuery(undefined, { retry: 1 });
  const multiAssetBalances = trpc.recharge.getMultiAssetBalances.useQuery(undefined, { retry: 1, staleTime: 60_000 });
  const rate = trpc.exchange.getRate.useQuery(
    { fromcoin: "USDT", tocoin: "CNY", money: 1 },
    { enabled: Number(usdtBalance.data?.total || 0) > 0, retry: 1, staleTime: 60_000 },
  );
  const orders = trpc.amway.orders.my.useQuery(undefined, { enabled: Boolean(me.data), retry: 1 });
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const logout = trpc.auth.logout.useMutation({
    onSettled: () => {
      clearToken();
      try { localStorage.removeItem("manus-runtime-user-info"); } catch { /* ignore */ }
      window.location.replace("/login?switch=1");
    },
  });

  const user = me.data as any;
  const cnyAmount = Number(cnyBalance.data || 0);
  const usdtAmount = Number(usdtBalance.data?.total || 0);
  const cryptoAssets = multiAssetBalances.data ?? [];
  const cryptoCny = cryptoAssets.reduce((sum, asset) => sum + Number(asset.totalBalance || 0) * Number(asset.priceCny || 0), 0);
  const cryptoPriced = cryptoAssets.every((asset) => Number(asset.priceCny) > 0 && !asset.priceStale);
  const usdtCnyRate = Number((rate.data as any)?.rate || 0);
  const balanceLoading = cnyBalance.isLoading || usdtBalance.isLoading || multiAssetBalances.isLoading;
  // 历史负债或异常负余额不冲减安利门面的正向资产展示；明细仍可在钱包中核对。
  const hasNegativeDigital = usdtAmount < 0 || cryptoCny < 0;
  const totalCny = cnyAmount + Math.max(0, usdtAmount) * usdtCnyRate + Math.max(0, cryptoCny);
  const totalKnown = multiAssetBalances.isSuccess && !hasNegativeDigital && (!usdtAmount || usdtCnyRate > 0) && cryptoPriced;
  const activeOrders = (orders.data || []).filter((order) => order.status === "paid").length;

  useEffect(() => {
    if (!moreOpen) return;
    const closeOnOutsideTap = (event: PointerEvent) => {
      if (!moreRef.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideTap);
    return () => document.removeEventListener("pointerdown", closeOnOutsideTap);
  }, [moreOpen]);

  const handleLogout = () => {
    setLogoutLoading(true);
    logout.mutate(undefined, { onError: () => { setLogoutLoading(false); toast.error("退出登录失败，请稍后再试"); } });
  };

  return (
    <div className="amway-account-page amway-me-page">
      <main className="amway-account-main amway-me-main">
        <section className="amway-me-hero">
          <div className="amway-me-orbit amway-me-orbit-a" />
          <div className="amway-me-orbit amway-me-orbit-b" />
          <div className="amway-me-profile">
            <AmwayAvatarUploader avatarUrl={user?.avatar} name={user?.name} size={66} className="amway-me-avatar" />
            <div className="amway-me-name">
              <strong>{user?.name || "安利会员"}</strong>
              <span>{maskedPhone(user?.phone)}</span>
            </div>
            <div className="amway-me-more" ref={moreRef}>
              <button
                type="button"
                className="amway-me-more-button"
                aria-label="更多操作"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((open) => !open)}
              >
                <MoreHorizontal />
              </button>
              {moreOpen ? (
                <div className="amway-me-more-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      navigate("/p/proj_6nbd4c/me/edit");
                    }}
                  >
                    <PencilLine /> 去编辑
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          <div className="amway-me-stats">
            <button type="button" onClick={() => navigate("/p/proj_6nbd4c/wallet")}>
              <span>钱包总资产</span>
              <strong>{balanceLoading ? "¥ --" : totalKnown ? `¥${money(totalCny)}` : `¥${money(cnyAmount)}`}</strong>
              <small>{balanceLoading ? "正在同步账户余额" : totalKnown ? "含人民币、USDT 与数字资产" : hasNegativeDigital ? "数字币账户待核对" : "部分数字资产待估值"}</small>
            </button>
            <button type="button" onClick={() => navigate("/p/proj_6nbd4c/orders")}>
              <span>安利订单</span>
              <strong>{activeOrders}</strong>
              <small>已支付订单</small>
            </button>
          </div>
        </section>

        <section className="amway-card amway-menu-card">
          <MenuRow icon={<MapPin />} label="收货地址" hint="管理常用地址，下单时自动带入" onClick={() => navigate("/p/proj_6nbd4c/address")} />
          <MenuRow icon={<Heart />} label="我的收藏" hint="收藏的安利生活好物" onClick={() => navigate("/p/proj_6nbd4c/favorites")} />
        </section>

        <button type="button" className="amway-logout" onClick={handleLogout} disabled={logoutLoading}>
          <LogOut /> {logoutLoading ? "正在退出…" : "退出登录"}
        </button>
      </main>
      <AmwayBottomNav active="me" />
    </div>
  );
}

function MenuRow({
  icon,
  label,
  hint,
  onClick,
  highlight = false,
  action,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  onClick?: () => void;
  highlight?: boolean;
  action?: ReactNode;
}) {
  const content = (
    <>
      <span className="amway-menu-icon">{icon}</span>
      <span className="amway-menu-copy">
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      {action ? <span className="amway-menu-action">{action}</span> : <ChevronRight />}
    </>
  );
  if (action) {
    return <div className={`amway-menu-row ${highlight ? "is-highlight" : ""}`}>{content}</div>;
  }
  return (
    <button type="button" className={`amway-menu-row ${highlight ? "is-highlight" : ""}`} onClick={onClick}>
      {content}
    </button>
  );
}

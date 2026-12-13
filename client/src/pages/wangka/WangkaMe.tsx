import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  ChevronRight,
  Heart,
  Images,
  LogOut,
  MapPin,
  PencilLine,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { clearToken } from "@/lib/tokenStorage";
import { BottomNav, Button, Loading, PageShell, TopBar } from "./WangkaUi";
import { WK, WK_BRAND, WK_BRAND_LOGO, wkPath } from "./wangka-theme";
import { useWangkaPreviewMode } from "./wangka-preview";
import { WangkaAvatarUploader } from "./WangkaAvatarUploader";

function maskedPhone(phone: string) {
  if (!phone) return "未绑定手机号";
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

export function WangkaMePage() {
  const [, navigate] = useLocation();
  const context = trpc.wangka.myContext.useQuery(undefined, { retry: 1 });
  const me = trpc.auth.me.useQuery(undefined, { retry: 1, staleTime: 0 });
  const cnyBalance = trpc.recharge.getCnyBalance.useQuery(undefined, { retry: 1 });
  const usdtBalance = trpc.recharge.getUsdtBalanceSummary.useQuery(undefined, { retry: 1 });
  const multiAssetBalances = trpc.recharge.getMultiAssetBalances.useQuery(undefined, { retry: 1, staleTime: 60_000 });
  const usdtCnyRateQuery = trpc.exchange.getRate.useQuery(
    { fromcoin: "USDT", tocoin: "CNY", money: 1 },
    { enabled: Number(usdtBalance.data?.total || 0) > 0, retry: 1, staleTime: 60_000 },
  );
  const homeAlbum = trpc.wangka.homeAlbum.list.useQuery(undefined, { retry: 1 });
  const { preview, setPreview } = useWangkaPreviewMode();
  const [logoutLoading, setLogoutLoading] = useState(false);
  const logout = trpc.auth.logout.useMutation({
    onSettled: () => {
      clearToken();
      try {
        localStorage.removeItem("manus-runtime-user-info");
      } catch {}
      // 用整页跳转并带 switch=1，避免登录页按旧身份缓存或残留 Cookie 自动跳回。
      window.location.replace("/login?switch=1");
    },
  });

  useEffect(() => {
    if (context.data?.member.isAdmin && !preview) setPreview(true);
  }, [context.data?.member.isAdmin, preview, setPreview]);

  if (context.isLoading) {
    return (
      <PageShell>
        <TopBar title="我的" back={() => navigate(wkPath())} />
        <Loading text="正在加载会员信息…" />
      </PageShell>
    );
  }

  const data = context.data;
  const isAdmin = Boolean(data?.member.isAdmin);
  const displayAvatar = me.data?.avatar || data?.user.avatar || "";
  const displayName = me.data?.name || data?.user.name || "旺咔会员";
  const displayPhone = me.data?.phone || data?.user.phone || "";
  const cnyAmount = Number(cnyBalance.data || 0);
  const usdtAmount = Number(usdtBalance.data?.total || 0);
  const cryptoAssets = multiAssetBalances.data ?? [];
  const cryptoCny = cryptoAssets.reduce(
    (total, asset) => total + Number(asset.totalBalance || 0) * Number(asset.priceCny || 0),
    0,
  );
  const cryptoPriced = cryptoAssets.every((asset) => Number(asset.priceCny) > 0 && !asset.priceStale);
  const usdtCnyRate = Number(usdtCnyRateQuery.data?.rate || 0);
  const totalCny = cnyAmount + usdtAmount * usdtCnyRate + cryptoCny;
  const totalKnown = multiAssetBalances.isSuccess && (!usdtAmount || usdtCnyRate > 0) && cryptoPriced;
  const usdtOnly = !totalKnown && Math.abs(cnyAmount) < 0.005 && usdtAmount > 0;
  const hasUnpricedAssets = multiAssetBalances.isSuccess
    && ((usdtAmount > 0 && usdtCnyRate <= 0) || (cryptoAssets.length > 0 && !cryptoPriced));
  const formatAmount = (value: number) => value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const handleLogout = () => {
    setLogoutLoading(true);
    logout.mutate(undefined, {
      onError: () => {
        setLogoutLoading(false);
        toast.error("退出登录失败，请稍后再试");
      },
    });
  };

  return (
    <PageShell className="pb-[86px]">
      <TopBar title="我的" back={() => navigate(wkPath())} />
      <main className="px-4 pt-2">
        <section
          className="relative overflow-hidden rounded-[26px] p-5 text-white"
          style={{ background: `linear-gradient(135deg, ${WK.primary} 0%, #8E2B57 100%)` }}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-14 left-10 h-32 w-32 rounded-full bg-white/5" />
          <div className="relative flex items-center gap-3">
            <WangkaAvatarUploader
              avatarUrl={displayAvatar}
              name={displayName}
              size={56}
              className="border-2 border-white/70"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[17px] font-bold">{displayName}</span>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[9px] font-semibold max-[360px]:hidden">
                    <ShieldCheck size={10} /> 管理员
                  </span>
                ) : null}
              </div>
              <div className="mt-1 text-[11px] tracking-wide text-white/70">{maskedPhone(displayPhone)}</div>
            </div>
          </div>
          <div className="relative mt-4 grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 pt-3.5">
            <button type="button" onClick={() => navigate(wkPath("/wallet"))} className="min-w-0 text-center active:opacity-80">
              <div className="truncate px-1 text-[20px] font-semibold leading-none tracking-tight text-[#F7E3BF]">
                {totalKnown ? `¥${formatAmount(totalCny)}` : usdtOnly ? formatAmount(usdtAmount) : `¥${formatAmount(cnyAmount)}`}
                {!totalKnown && usdtOnly ? <span className="ml-1 text-[10px] font-medium text-white/70">USDT</span> : null}
              </div>
              <div className="mt-1.5 truncate text-[10px] text-white/55">
                {totalKnown ? "旺咔钱包 · 总资产估值" : `旺咔钱包${hasUnpricedAssets ? " · 数字资产待估值" : ""}`}
              </div>
            </button>
            <button type="button" onClick={() => navigate(wkPath("/orders"))} className="text-center">
              <div className="text-[20px] font-semibold leading-none text-white/95">{data?.activeOrderCount ?? 0}</div>
              <div className="mt-1.5 text-[10px] text-white/55">进行中订单</div>
            </button>
          </div>
        </section>

        <section className="mt-3 overflow-hidden rounded-[22px]" style={{ background: WK.paper }}>
          <MenuRow
            icon={<PencilLine size={17} />}
            label="编辑个人信息"
            hint={displayPhone ? `已绑定 ${maskedPhone(displayPhone)} · 头像、昵称与手机号` : "绑定手机号、头像和昵称"}
            onClick={() => navigate(wkPath("/me/edit"))}
          />
          <MenuRow
            icon={<Wallet size={17} />}
            label="旺卡账本"
            hint="按狗狗记录收支，商城订单自动入账"
            onClick={() => navigate(wkPath("/ledger"))}
            highlight
          />
          <MenuRow icon={<MapPin size={17} />} label="收货地址" hint="新增、编辑或删除常用地址" onClick={() => navigate(wkPath("/addresses"))} />
          <MenuRow
            icon={<Images size={17} />}
            label="首页相册设置"
            hint={
              homeAlbum.data?.photos?.length
                ? `已设置 ${homeAlbum.data.photos.length} 张 · ${homeAlbum.data.slideshowEnabled ? "首页轮播中" : "单张展示"}`
                : "上传宠物照片，定制首页封面"
            }
            onClick={() => navigate(wkPath("/home-album"))}
          />
          <MenuRow icon={<Heart size={17} />} label="会员权益" hint="会员专属价筹备中" onClick={() => toast("会员积分与专属权益正在筹备，敬请期待")} />
        </section>

        <section className="mt-3 rounded-[22px] px-4 py-4" style={{ background: WK.paper }}>
          <div className="flex items-center gap-2">
            <img src={WK_BRAND_LOGO} alt="" className="h-6 w-6 rounded-full object-contain" />
            <span className="text-[13px] font-bold" style={{ color: WK.ink }}>关于{WK_BRAND}</span>
          </div>
          <p className="mt-2 text-[11px] leading-5" style={{ color: WK.muted }}>
            {WK_BRAND}是米伴「旺咔限时」的官方宠物食品商城，商品与库存和米伴实时同步。每一罐都从正规渠道发出，给家里的猫咪狗狗吃得安心。
          </p>
        </section>

        <Button kind="quiet" className="mt-3 w-full" onClick={handleLogout} loading={logoutLoading}>
          <LogOut size={15} /> 退出登录
        </Button>
        <div className="mt-4 text-center text-[10px]" style={{ color: WK.subtle }}>
          {WK_BRAND}宠物 · 由米伴提供支持
        </div>
      </main>
      <BottomNav active="me" />
    </PageShell>
  );
}

function MenuRow({
  icon,
  label,
  hint,
  onClick,
  trailing,
  highlight = false,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onClick?: () => void;
  trailing?: ReactNode;
  highlight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b px-4 py-3.5 text-left last:border-b-0 active:bg-black/[0.02]"
      style={{ borderColor: WK.line }}
    >
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ background: highlight ? WK.primarySoft : "#F8F2F4", color: highlight ? WK.primary : WK.text }}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold" style={{ color: WK.ink }}>{label}</span>
        {hint ? <span className="mt-0.5 block truncate text-[10px]" style={{ color: WK.muted }}>{hint}</span> : null}
      </span>
      {trailing}
      <ChevronRight size={16} style={{ color: WK.subtle }} />
    </button>
  );
}

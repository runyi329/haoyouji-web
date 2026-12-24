/**
 * 奢贝美容院 - 首页
 * 路径: /beauty
 * 首页即商城：医美项目 + 全部养护商品；右上角为「可用余额 + 头像」（米伴做法），不再有底部导航。
 * 视觉与医美长页、钱包、我的页面同一体系：暖白底、近黑文字、细线分隔，
 * 酒红只用于价格与关键操作，金色用于小标签；移动端优先，容器直角，不使用 emoji。
 */
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useState, useRef, useEffect, useMemo } from "react";
import SplashScreen from "@/components/SplashScreen";
import { VersionIcon } from "@/components/VersionIcon";
import { useMerchantOG } from "@/hooks/useMerchantOG";
import {
  BrainCircuit,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  HeartPulse,
  Images,
  MapPin,
  Plus,
  Share2,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { FALLBACK_PRODUCTS } from "./beauty-fallback-data";
import { THERMAGE_IMAGES } from "./thermage-assets";
import { ULTRA_IMAGES } from "./ultra-assets";
import { BEAUTY_UI, beautyCny, beautyProductCardImage } from "./beauty-shop-ui";
import BeautyWalletAvatarGroup from "./BeautyWalletAvatarGroup";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";

const STORE_INFO = {
  name: "奢贝美容院",
  subtitle: "SHEBEI BEAUTY",
  address: "曹安公路1877号曹安国际商城936室",
  addressShort: "曹安公路1877号 · 936室",
  hours: "11:00–20:00",
  subway: "14号线定边路站3号口出站左前方过马路进入曹安国际商城再左拐一百米右手1877门洞里电梯上9楼936室",
  parking: "预约客户2小时免费停车",
};

function openMapNavigation() {
  const addr = encodeURIComponent(STORE_INFO.address);
  const url = `https://uri.amap.com/search?keyword=${addr}&src=shebei`;
  // 微信内置浏览器会拦截 window.open，直接跳转更稳
  if (/micromessenger/i.test(navigator.userAgent)) {
    window.location.href = url;
    return;
  }
  const w = window.open(url, "_blank");
  if (!w) window.location.href = url;
}

type ShopProduct = {
  id: number;
  productKey?: string;
  name: string;
  subtitle?: string;
  category?: string;
  badge?: string;
  imageUrl: string;
  price: number | string;
  stock?: number;
  skus?: Array<{ skuId: string; isActive: boolean; stockQty: number }>;
  fallback?: boolean;
};

/** 栏目标题：中文主标题 + 金色英文小字 */
function SectionTitle({ title, en, href, action }: { title: string; en: string; href?: string; action?: string }) {
  return (
    <div className="mb-2.5 flex items-end justify-between px-4">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[14px] font-semibold tracking-wide" style={{ color: BEAUTY_UI.ink }}>{title}</h2>
        <span className="text-[9px] tracking-[0.2em]" style={{ color: BEAUTY_UI.gold }}>{en}</span>
      </div>
      {href ? (
        <Link href={href} className="flex items-center text-[11px]" style={{ color: BEAUTY_UI.sub }}>
          {action || "全部"}<ChevronRight className="h-3 w-3" strokeWidth={1.5} />
        </Link>
      ) : null}
    </div>
  );
}

/** 医美项目卡：图片铺满整卡，无价格 */
function ProjectCard({ href, src, alt }: { href: string; src: string; alt: string }) {
  return (
    <Link href={href} className="block h-full">
      <div className="relative h-full min-h-[160px] overflow-hidden bg-[#E9E5E0]">
        <img src={src} alt={alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-center" />
      </div>
    </Link>
  );
}

export default function BeautyHome() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [switchMenuOpen, setSwitchMenuOpen] = useState(false);
  const switchMenuRef = useRef<HTMLDivElement>(null);

  // 版本切换：获取版本列表
  const { data: versions } = trpc.version.listVersions.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const versionInfo = (user as any)?.version as { versionKey?: string; switchableVersionKeys?: string[] } | undefined;
  const isSuperAdmin = (user as any)?.role === 'super_admin';
  const switchableKeys = new Set<string>(
    isSuperAdmin && versions?.length
      ? versions.map((v: any) => v.versionKey)
      : versionInfo?.switchableVersionKeys || []
  );
  if (versionInfo?.versionKey) switchableKeys.add(versionInfo.versionKey);
  switchableKeys.add('shebei');
  // 可切换到的其他版本（排除当前 shebei）
  const switchableVersions = (versions || []).filter(
    (v: any) => switchableKeys.has(v.versionKey) && v.versionKey !== 'shebei'
  );
  const currentVersionName =
    (versions || []).find((v: any) => v.versionKey === 'shebei')?.name || '奢贝版';

  // 点击外部关闭版本切换菜单
  useEffect(() => {
    if (!switchMenuOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (switchMenuRef.current && !switchMenuRef.current.contains(e.target as Node)) {
        setSwitchMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [switchMenuOpen]);

  function handleSwitchVersion(v: any) {
    setSwitchMenuOpen(false);
    try { sessionStorage.setItem('_viewing_version', v.versionKey); } catch {}
    setLocation(v.landingPath || '/');
  }

  // 开机画面状态
  const SPLASH_KEY = '_beauty_splash_shown';
  const [showSplash, setShowSplash] = useState(() => {
    return !sessionStorage.getItem(SPLASH_KEY);
  });
  const settingsQuery = trpc.merchant.getMerchantPublicSettings.useQuery(
    { merchantCode: 'liulifan' },
    { enabled: showSplash }
  );
  const splashImageUrl = settingsQuery.data?.splashImage;

  // 动态注入商家 OG Meta 标签，微信分享显示商家设置的标题/图片
  useMerchantOG('liulifan', { url: `${window.location.origin}/beauty` });

  const utils = trpc.useUtils();
  const promotionsQuery = trpc.beauty.promotion.list.useQuery();
  const productsQuery = trpc.beauty.shop.products.useQuery({});
  const cartQuery = trpc.beauty.shop.getCart.useQuery();

  const promotions = promotionsQuery.data ?? [];
  // 商品数据：优先用数据库数据，查询失败或为空时用兜底数据
  const dbProducts = (productsQuery.data ?? []) as ShopProduct[];
  const isFallback = dbProducts.length === 0;
  const products: ShopProduct[] = isFallback
    ? (FALLBACK_PRODUCTS as ShopProduct[]).map((item) => ({ ...item, fallback: true }))
    : dbProducts;
  const cartItems = cartQuery.data ?? [];
  const cartCount = cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  const categories = useMemo(() => {
    if (isFallback) return [];
    return [...new Set(dbProducts.map((item) => item.category).filter(Boolean))] as string[];
  }, [dbProducts, isFallback]);
  const [activeCategory, setActiveCategory] = useState<string>("全部");
  const filtered = activeCategory === "全部" ? products : products.filter((item) => item.category === activeCategory);

  const addToCart = trpc.beauty.shop.addToCart.useMutation({
    onSuccess: (result: any) => {
      utils.beauty.shop.getCart.invalidate();
      toast.success(result?.capped ? "已达单次购买上限" : "已加入购物车");
    },
    onError: (err) => toast.error(err.message || "加入购物车失败"),
  });

  const quickAdd = (product: ShopProduct) => {
    if (product.fallback || !product.productKey) {
      setLocation(`/beauty/product/fallback-${product.id}`);
      return;
    }
    const skus = (product.skus || []).filter((sku) => sku.isActive && sku.stockQty > 0);
    if (!skus.length) {
      toast.message("该商品暂时缺货");
      return;
    }
    if (skus.length > 1) {
      setLocation(`/beauty/product/${product.id}`);
      return;
    }
    addToCart.mutate({ productKey: product.productKey, skuId: skus[0].skuId, quantity: 1 });
  };

  const productHref = (product: ShopProduct) =>
    product.fallback || !product.productKey ? `/beauty/product/fallback-${product.id}` : `/beauty/product/${product.id}`;

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/beauty?ref=liulifan`;
    const shareTitle = '奢贝美容院';
    const shareText = '高端美容、健康管理一站式服务，为您定制专属美丽方案';
    if (navigator.share) {
      navigator.share({ title: shareTitle, text: shareText, url: shareUrl }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl).then(() => {
        toast.success('分享链接已复制');
      }).catch(() => {
        toast.info('分享链接', { description: shareUrl });
      });
    }
  };

  const QUICK_SERVICES = [
    { label: "健康资讯", icon: HeartPulse, href: "/beauty/health" },
    { label: "AI 减肥", icon: BrainCircuit, href: "/beauty/ai-diet" },
    { label: "品牌素材", icon: Images, href: "/beauty/showcase" },
    { label: "分享门店", icon: Share2, onClick: handleShare },
  ];

  return (
    <div className="min-h-screen pb-16" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      {showSplash && splashImageUrl && (
        <SplashScreen
          imageUrl={splashImageUrl}
          duration={2500}
          storageKey={SPLASH_KEY}
          onFinish={() => setShowSplash(false)}
        />
      )}

      {/* 顶部栏 */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ background: "rgba(247,245,242,0.94)", borderColor: BEAUTY_UI.line, backdropFilter: "blur(14px)" }}
      >
        <div className="mx-auto flex h-12 max-w-lg items-center gap-2 px-3">
          <div className="relative flex min-w-0 flex-1 items-center gap-2" ref={switchMenuRef}>
            <button
              type="button"
              onClick={() => switchableVersions.length > 0 && setSwitchMenuOpen(o => !o)}
              aria-label="切换版本"
              className="flex shrink-0 items-center"
            >
              <VersionIcon versionKey="shebei" name={currentVersionName} size={26} />
            </button>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold leading-tight" style={{ color: BEAUTY_UI.ink }}>{STORE_INFO.name}</div>
              <div className="truncate text-[9px] leading-tight tracking-[0.22em]" style={{ color: BEAUTY_UI.faint }}>{STORE_INFO.subtitle}</div>
            </div>
            {switchMenuOpen && switchableVersions.length > 0 && (
              <div
                className="absolute left-0 top-full z-50 mt-1.5 max-h-[70vh] w-52 max-w-[calc(100vw-2rem)] overflow-y-auto border"
                style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, boxShadow: "0 16px 40px rgba(23,19,15,0.10)" }}
              >
                <div className="flex items-center gap-1 border-b px-3.5 py-2.5 text-[10px]" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.faint }}>
                  <ChevronsUpDown size={11} />
                  切换版本
                </div>
                <div className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12px] font-semibold" style={{ background: BEAUTY_UI.accentSoft, color: BEAUTY_UI.accent }}>
                  <VersionIcon versionKey="shebei" name={currentVersionName} size={22} />
                  <span className="min-w-0 flex-1 truncate">{currentVersionName}</span>
                  <Check size={13} className="shrink-0" />
                </div>
                {switchableVersions.map((v: any) => (
                  <button
                    key={v.versionKey}
                    type="button"
                    onClick={() => handleSwitchVersion(v)}
                    className="flex w-full items-center gap-2.5 border-t px-3.5 py-2.5 text-left text-[12px] font-medium active:bg-black/5"
                    style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                  >
                    <VersionIcon versionKey={v.versionKey} name={v.name} size={22} />
                    <span className="min-w-0 flex-1 truncate">{v.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <BeautyWalletAvatarGroup />
        </div>
      </header>

      {/* 主视觉：深色顶盖，底部单向渐变融入暖白页面 */}
      <section className="relative overflow-hidden" style={{ height: 336, background: "#14100D" }}>
        <img
          src={THERMAGE_IMAGES.heroPro}
          alt="奢贝美容院护理设备"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: "50% 60%", transform: "translateX(10%)" }}
        />
        {/* 左侧文字可读性遮罩 */}
        <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(20,16,13,0.96) 0%, rgba(20,16,13,0.88) 40%, rgba(20,16,13,0.35) 62%, rgba(20,16,13,0) 82%)" }} />
        {/* 底部单向渐变：上方深色 → 下方暖白，页面底色不向上渗透 */}
        <div className="absolute inset-x-0 bottom-0 h-24" style={{ background: `linear-gradient(180deg, rgba(247,245,242,0) 0%, ${BEAUTY_UI.bg} 100%)` }} />

        <div className="relative mx-auto flex h-full max-w-lg flex-col justify-center px-5 pb-12">
          <span className="text-[10px] font-medium tracking-[0.3em]" style={{ color: BEAUTY_UI.roseOnDark }}>SEBEI BEAUTY</span>
          <h1 className="mt-2.5 text-[26px] font-semibold leading-[1.3] tracking-wide text-white">
            专业肌肤管理<br />
            一对一护理方案
          </h1>
          <p className="mt-2.5 text-[12px] leading-relaxed" style={{ color: "rgba(255,255,255,0.62)" }}>
            医美级设备 · 院线护理 · 到店面诊
          </p>
          <div className="mt-5 h-px w-10" style={{ background: BEAUTY_UI.roseOnDark }} />
          <Link href="/beauty/booking">
            <span className="mt-4 inline-flex h-9 w-fit items-center px-5 text-[13px] font-medium" style={{ background: BEAUTY_UI.accent, color: "#FFFFFF" }}>
              预约到店
            </span>
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-lg">
        {/* 门店信息条 */}
        <div className="-mt-6 flex items-center justify-between gap-3 border-x border-t px-4 py-2.5" style={{ position: "relative", background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}>
          <button
            type="button"
            onClick={openMapNavigation}
            aria-label="打开地图导航"
            className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium active:opacity-60"
            style={{ color: BEAUTY_UI.accent }}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.4} />
            <span className="truncate underline decoration-[0.5px] underline-offset-[3px]">{STORE_INFO.addressShort}</span>
            <ChevronRight className="h-3 w-3 shrink-0" strokeWidth={1.6} />
          </button>
          <span className="flex shrink-0 items-center gap-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
            <Clock className="h-3 w-3" strokeWidth={1.4} />
            {STORE_INFO.hours}
          </span>
        </div>

        {/* 快捷服务 */}
        <div className="grid grid-cols-4 border" style={{ borderColor: BEAUTY_UI.line, background: BEAUTY_UI.line, gap: 1 }}>
          {QUICK_SERVICES.map((item) => {
            const Icon = item.icon;
            const inner = (
              <div className="flex h-[54px] w-full flex-col items-center justify-center gap-1 transition-colors active:opacity-70" style={{ background: BEAUTY_UI.surface }}>
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.3} style={{ color: BEAUTY_UI.rose }} />
                <span className="text-[11px] leading-none" style={{ color: BEAUTY_UI.sub }}>{item.label}</span>
              </div>
            );
            return item.href ? (
              <Link key={item.label} href={item.href}>{inner}</Link>
            ) : (
              <button key={item.label} type="button" onClick={item.onClick}>{inner}</button>
            );
          })}
        </div>

        {/* 活动 */}
        {promotions.length > 0 && (
          <section className="mt-4">
            <SectionTitle title="门店活动" en="EVENTS" />
            <div className="scrollbar-hide flex gap-2 overflow-x-auto px-4 pb-1">
              {promotions.map((p) => (
                <div key={p.id} className="w-60 shrink-0 border p-3.5" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
                  <span className="border px-1.5 py-0.5 text-[10px]" style={{ borderColor: BEAUTY_UI.gold, color: BEAUTY_UI.gold }}>
                    {p.type === 'opening' ? '开业活动' : p.type === 'points' ? '积分活动' : '优惠活动'}
                  </span>
                  <h3 className="mt-2 text-[13px] font-semibold" style={{ color: BEAUTY_UI.ink }}>{p.title}</h3>
                  {p.description && <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.faint }}>{p.description}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 医美项目（仅在“全部”分类下显示） */}
        {activeCategory === "全部" && (
          <section className="mt-4">
            <SectionTitle title="医美项目" en="TREATMENT GUIDE" />
            <div className="grid grid-cols-2 gap-2 px-3">
              {/* 五代热玛吉：整卡铺满图片 */}
              <ProjectCard href="/beauty/thermage" src={THERMAGE_IMAGES.probeCardV} alt="超玛吉 FLX" />
              {/* 半岛大超炮 / 超声刀 */}
              <div className="grid gap-2">
                <div className="aspect-square">
                  <ProjectCard href="/beauty/ultrasound-cannon" src={ULTRA_IMAGES.cannonCardV} alt="半岛大超炮" />
                </div>
                <div className="aspect-square">
                  <ProjectCard href="/beauty/ultrasound-knife" src={ULTRA_IMAGES.knifeCardV} alt="超声刀" />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 养护商品：全部分类 */}
        <section className="mt-4">
          <SectionTitle title="养护商品" en={`${filtered.length} ITEMS`} />
          {categories.length > 1 && (
            <div className="scrollbar-hide -mx-0 mb-2.5 flex gap-2 overflow-x-auto px-4">
              {["全部", ...categories].map((category) => {
                const active = category === activeCategory;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategory(category)}
                    className="shrink-0 border px-3 py-1.5 text-[12px] font-medium transition-colors"
                    style={{
                      borderColor: active ? BEAUTY_UI.ink : BEAUTY_UI.line,
                      background: active ? BEAUTY_UI.ink : BEAUTY_UI.surface,
                      color: active ? "#FFFFFF" : BEAUTY_UI.sub,
                    }}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          )}
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无商品</div>
          ) : (
            <div className="grid grid-cols-2 gap-2 px-3">
              {filtered.map((product) => {
                const href = productHref(product);
                const soldOut = !product.fallback && !(product.skus || []).some((sku) => sku.isActive && sku.stockQty > 0);
                return (
                  <div key={`${product.id}-${product.productKey || ""}`} className="relative overflow-hidden" style={{ background: BEAUTY_UI.surface }}>
                    <Link href={href}>
                      <div className="relative aspect-[3/4] w-full" style={{ background: "#F1EEE9" }}>
                        {product.imageUrl ? (
                          <img src={beautyProductCardImage(product.imageUrl)} alt={product.name} loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
                        ) : null}
                        {product.badge ? (
                          <span
                            className="absolute bottom-2 left-2 px-1.5 py-0.5 text-[10px] font-medium"
                            style={{ background: "rgba(23,19,15,0.72)", color: "#F3EBDD" }}
                          >
                            {product.badge}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                    <MibanFavoriteButton
                      productKey={`beauty:${product.id}`}
                      productName={product.name}
                      productImage={product.imageUrl}
                      productUrl={href}
                      size={14}
                      className="absolute right-1.5 top-1.5 z-10 h-8 w-8"
                    />
                    <div className="px-2.5 pb-2.5 pt-2">
                      <Link href={href}>
                        <p className="line-clamp-2 min-h-[34px] text-[13px] font-medium leading-[17px]" style={{ color: BEAUTY_UI.ink }}>{product.name}</p>
                      </Link>
                      {product.subtitle ? (
                        <p className="mt-0.5 truncate text-[11px]" style={{ color: BEAUTY_UI.faint }}>{product.subtitle}</p>
                      ) : null}
                      <div className="mt-2 flex items-end justify-between">
                        <span className="text-[15px] font-semibold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(product.price)}</span>
                        {soldOut ? (
                          <span className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>缺货</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => quickAdd(product)}
                            aria-label={`加入购物车 ${product.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full active:scale-95"
                            style={{ background: BEAUTY_UI.ink }}
                          >
                            <Plus className="h-4 w-4 text-white" strokeWidth={1.6} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <p className="mt-5 pb-2 text-center text-[10px] tracking-[0.24em]" style={{ color: BEAUTY_UI.faint }}>SEBEI BEAUTY · SHANGHAI</p>
      </div>

      {/* 悬浮购物车 */}
      <button
        type="button"
        onClick={() => setLocation("/beauty/cart")}
        aria-label={`购物车${cartCount > 0 ? `，${cartCount} 件` : ""}`}
        className="fixed right-4 z-40 flex h-11 w-11 items-center justify-center active:scale-95"
        style={{
          bottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)",
          background: BEAUTY_UI.ink,
          boxShadow: "0 10px 24px rgba(23,19,15,0.22)",
        }}
      >
        <ShoppingBag className="h-[19px] w-[19px] text-white" strokeWidth={1.5} />
        {cartCount > 0 ? (
          <span
            className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums text-white"
            style={{ background: BEAUTY_UI.accent }}
          >
            {cartCount > 99 ? "99+" : cartCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}

import { useEffect, useRef, useState, type TouchEvent as ReactTouchEvent } from "react";
import { useLocation } from "wouter";
import {
  Camera,
  ClipboardList,
  Heart,
  Images,
  PawPrint,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UserRound,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BottomNav,
  Card,
  Loading,
  PageShell,
  SectionTitle,
} from "./WangkaUi";
import { useWangkaCart } from "./WangkaCart";
import { useWangkaPreviewMode } from "./wangka-preview";
import { WangkaVersionSwitcher } from "./WangkaVersionSwitcher";
import { WangkaFavoriteButton } from "./WangkaFavoriteButton";
import {
  money,
  WK,
  WK_BANNER_ASPECT,
  wkPath,
} from "./wangka-theme";

async function forceRefreshApp() {
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));
    }
  } catch {
    // 清理失败也继续强制重新加载，避免菜单点了没反应。
  }
  const url = new URL(window.location.href);
  url.searchParams.set("_r", String(Date.now()));
  window.location.replace(url.toString());
}

export default function WangkaHome() {
  const [, navigate] = useLocation();
  const context = trpc.wangka.myContext.useQuery(undefined, { retry: 1, refetchOnWindowFocus: true });
  const products = trpc.wangka.products.list.useQuery(undefined, { retry: 1 });
  const homeAlbum = trpc.wangka.homeAlbum.list.useQuery(undefined, { retry: 1 });
  const cart = useWangkaCart();
  const { setPreview } = useWangkaPreviewMode();

  const member = context.data?.member;
  const isAdminAccount = Boolean(member?.isAdmin);
  const productList = products.data || [];
  const albumPhotos = homeAlbum.data?.photos ?? [];
  const slideshowEnabled = homeAlbum.data?.slideshowEnabled ?? true;
  const selectedPhoto =
    albumPhotos.find((photo) => photo.id === homeAlbum.data?.selectedPhotoId) ?? albumPhotos[0];
  const heroPhotos = slideshowEnabled
    ? albumPhotos.map((photo) => photo.photoUrl).filter(Boolean)
    : selectedPhoto
      ? [selectedPhoto.photoUrl]
      : [];

  const avatar = context.data?.user.avatar ? (
    <img src={context.data.user.avatar} alt="" className="h-full w-full object-cover" />
  ) : (
    <span className="grid h-full w-full place-items-center text-xs font-bold" style={{ color: WK.primary }}>
      {(context.data?.user.name || "旺").slice(0, 1)}
    </span>
  );

  return (
    <PageShell className="pb-[86px]">
      <header className="flex items-center gap-2.5 px-4 pb-2 pt-4">
        <WangkaVersionSwitcher />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h1 className="truncate text-[19px] font-black" style={{ color: WK.ink }}>旺咔宠物</h1>
            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: WK.primarySoft, color: WK.primary }}>
              官方商城
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px]" style={{ color: WK.muted }}>甄选海外口粮，守护猫狗的每一餐</p>
        </div>
        {isAdminAccount ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="h-9 w-9 overflow-hidden rounded-full active:scale-95"
                style={{ background: WK.primarySoft }}
                aria-label="账户菜单"
              >
                {avatar}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-52 rounded-2xl border-0 p-1.5 shadow-[0_14px_38px_rgba(101,58,73,0.16)]"
              style={{ background: WK.paper }}
            >
              <DropdownMenuItem
                onSelect={() => {
                  setPreview(true);
                  navigate(wkPath("/me"));
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 focus:bg-[#FFF4F7]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}>
                  <UserRound size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold" style={{ color: WK.ink }}>个人中心</span>
                  <span className="mt-0.5 block text-[10px]" style={{ color: WK.muted }}>以客户身份查看</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setPreview(false);
                  navigate(wkPath("/admin"));
                }}
                className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 focus:bg-[#FFF4F7]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.ink, color: "#FFFFFF" }}>
                  <ShieldCheck size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold" style={{ color: WK.ink }}>管理后台</span>
                  <span className="mt-0.5 block text-[10px]" style={{ color: WK.muted }}>商品、库存、订单与会员</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => { void forceRefreshApp(); }}
                className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl border-t border-[#F0E2E8] px-3 py-2.5 focus:bg-[#FFF4F7]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.successSoft, color: WK.success }}>
                  <RefreshCw size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold" style={{ color: WK.ink }}>刷新</span>
                  <span className="mt-0.5 block text-[10px]" style={{ color: WK.muted }}>清除缓存并重新加载</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <button
            type="button"
            onClick={() => navigate(wkPath("/me"))}
            className="h-9 w-9 overflow-hidden rounded-full active:scale-95"
            style={{ background: WK.primarySoft }}
            aria-label="个人中心"
          >
            {avatar}
          </button>
        )}
      </header>

      <main className="space-y-4 px-4 pt-2">
        {heroPhotos.length > 0 ? (
          <WangkaPetPhotoBanner
            photos={heroPhotos}
            petName="我的毛孩子"
          />
        ) : (
          <section
            className="relative flex w-full flex-col items-center justify-center overflow-hidden rounded-[26px] px-6 text-center"
            style={{
              aspectRatio: `${WK_BANNER_ASPECT}`,
              background: "linear-gradient(135deg, #FFF3F7 0%, #FFF9F3 52%, #FCEEF3 100%)",
              border: "1px dashed rgba(184,51,103,0.28)",
            }}
          >
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/85 shadow-sm" style={{ color: WK.primary }}>
              <Images size={18} />
            </span>
            <p className="mt-2.5 text-[13px] font-bold" style={{ color: WK.ink }}>首页相册还是空的</p>
            <p className="mt-1 text-[10.5px]" style={{ color: WK.muted }}>上传毛孩子的照片，让这里变成它的专属封面</p>
            <button
              type="button"
              onClick={() => navigate(wkPath("/home-album"))}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-bold text-white shadow-sm active:scale-95"
              style={{ background: WK.primary }}
            >
              <Camera size={13} /> 设置首页相册
            </button>
          </section>
        )}

        <section id="wangka-products" className="scroll-mt-4">
          <SectionTitle
            title="旺咔精选"
            extra={
              <button
                type="button"
                onClick={() => navigate(wkPath("/favorites"))}
                className="inline-flex items-center gap-1 pb-0.5 text-[11px] font-semibold active:opacity-70"
                style={{ color: WK.muted }}
              >
                <Heart size={13} />
                我的收藏
              </button>
            }
          />
          {products.isLoading ? (
            <Card className="py-10"><Loading text="正在读取商品…" /></Card>
          ) : productList.length === 0 ? (
            <Card className="py-10 text-center text-xs" style={{ color: WK.muted }}>商品正在准备中</Card>
          ) : (
            <div className="space-y-2.5">
              {productList.map((product) => {
                const firstSku = product.skus.find((sku) => sku.isActive) || product.skus[0];
                const stock = product.totalStock;
                return (
                  <div key={product.key} className="relative">
                    <Card onClick={() => navigate(wkPath(`/product/${encodeURIComponent(product.key)}`))} className="overflow-hidden">
                      <div className="flex gap-3 p-3">
                        <div className="h-[96px] w-[96px] shrink-0 overflow-hidden rounded-2xl" style={{ background: WK.primarySoft }}>
                          <img src={product.image} alt={product.title} className="h-full w-full object-cover" loading="lazy" />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                          <div className="pr-7">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: WK.primarySoft, color: WK.primary }}>
                                {product.badge}
                              </span>
                              <span className="text-[10px]" style={{ color: WK.muted }}>{product.category}</span>
                            </div>
                            <h3 className="mt-1 truncate text-[14px] font-bold" style={{ color: WK.ink }}>{product.title}</h3>
                            <p className="mt-0.5 truncate text-[11px]" style={{ color: WK.muted }}>{product.subtitle}</p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {product.highlights.slice(0, 3).map((tag) => (
                                <span key={tag} className="rounded px-1.5 py-0.5 text-[9px]" style={{ background: "#F8F3F5", color: WK.muted }}>{tag}</span>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-end justify-between">
                            <div>
                              <span className="text-[17px] font-black" style={{ color: WK.primary }}>{money(product.minPrice)}</span>
                              <span className="ml-1 text-[10px]" style={{ color: WK.muted }}>/ {firstSku?.unitLabel || "件"}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {product.purchaseCount > 0 ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: WK.successSoft, color: WK.success }}>
                                  <ShoppingBag size={9} />
                                  已购 {product.purchaseCount} 次
                                </span>
                              ) : null}
                              <span className="text-[10px]" style={{ color: stock > 0 ? WK.success : WK.danger }}>
                                {stock > 0 ? `库存 ${stock}` : "暂时无货"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Card>
                    <WangkaFavoriteButton
                      productKey={product.key}
                      isFavorite={product.isFavorite}
                      size={14}
                      className="absolute right-2.5 top-2.5 z-10 h-7 w-7"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="pb-4" />
      </main>

      <BottomNav active="home" />
      {cart.count > 0 ? (
        <button
          type="button"
          onClick={() => navigate(wkPath("/cart"))}
          className="fixed bottom-[78px] right-4 z-40 flex h-12 items-center gap-2 rounded-full px-4 text-xs font-bold text-white shadow-lg active:scale-95"
          style={{ background: WK.primary }}
        >
          <ClipboardList size={17} />
          购物车 {cart.count}
        </button>
      ) : null}
    </PageShell>
  );
}

function WangkaPetPhotoBanner({
  photos,
  petName,
}: {
  photos: string[];
  petName: string;
}) {
  const [index, setIndex] = useState(0);
  const touchStartRef = useRef<number | null>(null);
  const photoKey = photos.join("|");

  useEffect(() => {
    setIndex(0);
  }, [photoKey]);

  const safeIndex = Math.min(index, Math.max(0, photos.length - 1));

  useEffect(() => {
    if (photos.length < 2) return;
    const timer = window.setTimeout(() => {
      setIndex((current) => (current + 1) % photos.length);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [photos.length, safeIndex]);

  const move = (delta: number) => {
    setIndex((current) => (current + delta + photos.length) % photos.length);
  };

  const onTouchStart = (event: ReactTouchEvent<HTMLElement>) => {
    touchStartRef.current = event.touches[0]?.clientX ?? null;
  };

  const onTouchEnd = (event: ReactTouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (start == null) return;
    const end = event.changedTouches[0]?.clientX ?? start;
    const delta = end - start;
    if (Math.abs(delta) >= 36) move(delta < 0 ? 1 : -1);
  };

  return (
    <section
      className="relative w-full overflow-hidden rounded-[26px]"
      style={{ background: WK.primarySoft, aspectRatio: `${WK_BANNER_ASPECT}`, touchAction: "pan-y" }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div
        className="flex h-full transition-transform duration-700 ease-out"
        style={{ transform: `translateX(-${safeIndex * 100}%)` }}
      >
        {photos.map((photo, photoIndex) => (
          <div key={`${photo}-${photoIndex}`} className="h-full w-full shrink-0">
            <img
              src={photo}
              alt={petName}
              className="h-full w-full object-cover"
              loading={photoIndex === 0 ? "eager" : "lazy"}
              draggable={false}
            />
          </div>
        ))}
      </div>

      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(180deg, rgba(35,18,24,0) 38%, rgba(35,18,24,0.62) 100%)" }}
      />

      <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/20 px-2 py-1 text-[9px] font-semibold text-white backdrop-blur">
            <PawPrint size={10} />
            <span className="truncate">{petName}</span>
          </span>
          <p className="mt-1 truncate text-[12px] font-semibold text-white drop-shadow">今天也要好好吃饭</p>
        </div>
        {photos.length > 1 ? (
          <div className="flex shrink-0 items-center gap-1 pb-1">
            {photos.map((_, dotIndex) => (
              <button
                key={dotIndex}
                type="button"
                onClick={() => setIndex(dotIndex)}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: dotIndex === safeIndex ? 14 : 6,
                  background: dotIndex === safeIndex ? "#FFFFFF" : "rgba(255,255,255,0.5)",
                }}
                aria-label={`查看第 ${dotIndex + 1} 张照片`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

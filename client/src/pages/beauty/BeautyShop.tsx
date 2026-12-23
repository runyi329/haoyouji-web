/**
 * 奢贝美容院 - 商城（统一商品主档）
 * 路径: /beauty/shop
 * 商品与米伴、旺咖共用统一商品库；下单使用全局钱包并进入统一订单中心。
 */
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Link, useLocation } from "wouter";
import { Heart, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import BeautyBottomTab from "./BeautyBottomTab";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { FALLBACK_PRODUCTS } from "./beauty-fallback-data";
import { THERMAGE_IMAGES } from "./thermage-assets";
import { ULTRA_IMAGES } from "./ultra-assets";
import { BEAUTY_UI, BeautyIconButton, BeautyShopTopBar, beautyCny, beautyProductCardImage } from "./beauty-shop-ui";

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

/** 医美项目介绍卡：图片铺满整卡（无价格、不可购买） */
function ProjectCard({ href, src, alt }: { href: string; src: string; alt: string }) {
  return (
    <Link href={href} className="block h-full">
      <div className="relative h-full min-h-[200px] overflow-hidden bg-[#efece8]">
        <img src={src} alt={alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-center" />
      </div>
    </Link>
  );
}

export default function BeautyShop() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const productsQuery = trpc.beauty.shop.products.useQuery({});
  const cartQuery = trpc.beauty.shop.getCart.useQuery();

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
      navigate(`/beauty/product/fallback-${product.id}`);
      return;
    }
    const skus = (product.skus || []).filter((sku) => sku.isActive && sku.stockQty > 0);
    if (!skus.length) {
      toast.message("该商品暂时缺货");
      return;
    }
    if (skus.length > 1) {
      navigate(`/beauty/product/${product.id}`);
      return;
    }
    addToCart.mutate({ productKey: product.productKey, skuId: skus[0].skuId, quantity: 1 });
  };

  const productHref = (product: ShopProduct) =>
    product.fallback || !product.productKey ? `/beauty/product/fallback-${product.id}` : `/beauty/product/${product.id}`;

  return (
    <div className="min-h-screen pb-28" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar
        title="奢贝甄选"
        subtitle="SEBEI SELECT"
        onBack={() => navigate("/beauty")}
        right={
          <>
            <BeautyIconButton label="我的收藏" onClick={() => navigate("/beauty/favorites")}>
              <Heart className="h-[18px] w-[18px]" strokeWidth={1.4} />
            </BeautyIconButton>
            <BeautyIconButton label="购物车" badge={cartCount} onClick={() => navigate("/beauty/cart")}>
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.4} />
            </BeautyIconButton>
          </>
        }
      />

      <div className="mx-auto max-w-lg">
        {/* 分类 */}
        {categories.length > 1 && (
          <div className="scrollbar-hide flex gap-2 overflow-x-auto px-4 pb-1 pt-3">
            {["全部", ...categories].map((category) => {
              const active = category === activeCategory;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className="shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors"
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

        <div className="space-y-3 px-3 pt-3">
          {/* 医美项目 */}
          {activeCategory === "全部" && (
            <div>
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[12px] font-semibold tracking-wide" style={{ color: BEAUTY_UI.ink }}>医美项目</span>
                <span className="text-[10px] tracking-[0.18em]" style={{ color: BEAUTY_UI.gold }}>TREATMENT GUIDE</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ProjectCard href="/beauty/thermage" src={THERMAGE_IMAGES.probeCardV} alt="超玛吉 FLX" />
                <div className="grid gap-2">
                  <div className="aspect-square">
                    <ProjectCard href="/beauty/ultrasound-cannon" src={ULTRA_IMAGES.cannonCardV} alt="半岛大超炮" />
                  </div>
                  <div className="aspect-square">
                    <ProjectCard href="/beauty/ultrasound-knife" src={ULTRA_IMAGES.knifeCardV} alt="超声刀" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 商品 */}
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[12px] font-semibold tracking-wide" style={{ color: BEAUTY_UI.ink }}>养护商品</span>
              <span className="text-[10px] tracking-[0.18em]" style={{ color: BEAUTY_UI.gold }}>{filtered.length} ITEMS</span>
            </div>
            {filtered.length === 0 ? (
              <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无商品</div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filtered.map((product) => {
                  const href = productHref(product);
                  const soldOut = !product.fallback && !(product.skus || []).some((sku) => sku.isActive && sku.stockQty > 0);
                  return (
                    <div key={`${product.id}-${product.productKey || ""}`} className="relative overflow-hidden bg-white">
                      <Link href={href}>
                        <div className="relative aspect-[3/4] w-full bg-[#F1EEE9]">
                          {product.imageUrl ? (
                            <img src={beautyProductCardImage(product.imageUrl)} alt={product.name} loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
                          ) : null}
                          {product.badge ? (
                            <span
                              className="absolute bottom-2 left-2 rounded-sm px-1.5 py-0.5 text-[10px] font-medium"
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
                      <div className="p-2.5">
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
                              className="flex h-7 w-7 items-center justify-center rounded-full"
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
          </div>
        </div>
      </div>
      <BeautyBottomTab />
    </div>
  );
}

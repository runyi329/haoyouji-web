/**
 * 奢贝美容院 - 品牌商城
 * 路径: /beauty/shop
 */
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Link, useLocation } from "wouter";
import { ChevronLeft, ShoppingCart, Gift, Plus, Heart } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useState } from "react";
import { toast } from "sonner";
import BeautyTabBar from "./BeautyTabBar";
import BottomNav from "@/components/BottomNav";
import { FALLBACK_PRODUCTS, FALLBACK_BRANDS } from "./beauty-fallback-data";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { THERMAGE_IMAGES } from "./thermage-assets";
import { ULTRA_IMAGES } from "./ultra-assets";

/** 自绘细线箭头（不使用通用图标） */
function ThinChevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

/** 医美项目介绍卡：图片铺满整卡（无价格、不可购买） */
function ProjectCard({ href, src, alt }: { href: string; src: string; alt: string }) {
  return (
    <Link href={href} className="block h-full">
      <Card className="relative h-full min-h-[220px] border-0 shadow-sm overflow-hidden bg-[#f2f2f4]">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-left"
        />
      </Card>
    </Link>
  );
}

export default function BeautyShop() {
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const brandsQuery = trpc.beauty.shop.brands.useQuery();
  const productsQuery = trpc.beauty.shop.products.useQuery({});
  const cartQuery = trpc.beauty.shop.getCart.useQuery();

  // 底逃逻辑：立即显示底逃数据，API数据到达后再替换（不等待加载）
  const dbBrands = brandsQuery.data ?? [];
  const brands = dbBrands.length > 0 ? dbBrands : FALLBACK_BRANDS;
  const dbProducts = productsQuery.data ?? [];
  const products = dbProducts.length > 0 ? dbProducts : FALLBACK_PRODUCTS;
  const cartItems = cartQuery.data ?? [];
  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  // 是否使用底逃数据（底逃时禁用购物车功能）
  const isFallback = dbProducts.length === 0;

  const [selectedBrand, setSelectedBrand] = useState<number | null>(null);
  const filteredProducts = selectedBrand
    ? products.filter((p) => p.brandId === selectedBrand)
    : products;

  const addToCart = trpc.beauty.shop.addToCart.useMutation({
    onSuccess: () => {
      utils.beauty.shop.getCart.invalidate();
      toast.success("已加入购物车");
    },
    onError: (err) => toast.error("操作失败", { description: err.message }),
  });

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      {/* 顶部 */}
      <div className="sticky top-0 z-10">
        <div className="bg-white border-b border-gray-100">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <Link href="/beauty">
                <button className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
                  <ChevronLeft className="w-5 h-5 text-gray-600" />
                </button>
              </Link>
              <h1 className="font-semibold text-gray-800">品牌商城</h1>
              {user?.username && (
                <span className="text-xs text-gray-300 select-none">{user.username}</span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => navigate("/beauty/favorites")}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100"
                aria-label="我的收藏"
              >
                <Heart className="w-5 h-5 text-gray-600" />
              </button>
              <Link href="/beauty/cart">
                <button className="relative w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
                  <ShoppingCart className="w-5 h-5 text-gray-600" />
                  {cartCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-xs rounded-full flex items-center justify-center">
                      {cartCount}
                    </span>
                  )}
                </button>
              </Link>
            </div>
          </div>
        </div>
        <BeautyTabBar />
      </div>

      <div className="px-4 py-4 space-y-4 max-w-lg mx-auto">
        {/* 品牌筛选 */}
        {brands.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            <button
              onClick={() => setSelectedBrand(null)}
              className={`flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-medium border transition-all ${
                !selectedBrand ? "bg-rose-500 text-white border-rose-500" : "bg-white text-gray-600 border-gray-200"
              }`}
            >
              全部
            </button>
            {brands.map((b) => (
              <button
                key={b.id}
                onClick={() => setSelectedBrand(b.id)}
                className={`flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  selectedBrand === b.id ? "bg-rose-500 text-white border-rose-500" : "bg-white text-gray-600 border-gray-200"
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        )}

        {/* 商品列表 - 立即显示底逃数据，无需等待API */}
        {filteredProducts.length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm">暂无商品</div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {selectedBrand === null && (
              <>
                <ProjectCard href="/beauty/thermage" src={THERMAGE_IMAGES.probeCardV} alt="超玛吉 FLX" />
                <ProjectCard href="/beauty/ultrasound-cannon" src={ULTRA_IMAGES.cannonCardV} alt="超声炮" />
                <ProjectCard href="/beauty/ultrasound-knife" src={ULTRA_IMAGES.knifeCardV} alt="超声刀" />
              </>
            )}
            {filteredProducts.map((p) => (
              <Card key={p.id} className="relative border-0 shadow-sm overflow-hidden">
                <Link href={isFallback ? `/beauty/product/fallback-${p.id}` : `/beauty/product/${p.id}`}>
                  <div className="h-36 bg-gradient-to-br from-rose-50 to-pink-50 flex items-center justify-center cursor-pointer">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
                    ) : (
                      <Gift className="w-10 h-10 text-rose-200" />
                    )}
                  </div>
                </Link>
                <MibanFavoriteButton
                  productKey={`beauty:${p.id}`}
                  productName={p.name}
                  productImage={p.imageUrl}
                  productUrl={`/beauty/product/${isFallback ? `fallback-${p.id}` : p.id}`}
                  size={14}
                  className="absolute right-2 top-2 z-10 h-7 w-7"
                />
                <CardContent className="p-3">
                  <p className="text-sm font-medium text-gray-800 line-clamp-2">{p.name}</p>
                  <div className="flex items-center justify-between mt-2">
                    <div>
                      <span className="text-rose-500 font-bold text-sm">¥{Number(p.price).toLocaleString()}</span>
                    </div>
                    {!isFallback && (
                      <button
                        onClick={() => addToCart.mutate({ productId: p.id, quantity: 1 })}
                        className="w-7 h-7 bg-rose-500 rounded-full flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4 text-white" />
                      </button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  );
}

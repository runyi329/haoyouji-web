import { useMemo } from "react";
import { useLocation } from "wouter";
import { ChevronLeft, Heart } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import BottomNav from "@/components/BottomNav";
import BeautyTabBar from "./BeautyTabBar";
import { FALLBACK_PRODUCTS } from "./beauty-fallback-data";
import { MibanImage } from "../miban/MibanImage";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { mtrpc } from "../miban/mibanTrpc";

/**
 * 美丽商城“我的收藏”。
 *
 * 与米伴共用收藏表，只读取 beauty: 前缀，避免和其他商城混在一起。
 */
export default function BeautyFavorites() {
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const [, navigate] = useLocation();
  const favoritesQuery = mtrpc.favorite.myList.useQuery(undefined, {
    enabled: Boolean(user),
    retry: 1,
  });
  const productsQuery = trpc.beauty.shop.products.useQuery({});
  const products = useMemo(() => {
    const rows = productsQuery.data ?? [];
    return rows.length > 0 ? rows : FALLBACK_PRODUCTS;
  }, [productsQuery.data]);
  const productMap = useMemo(
    () => new Map(products.map((product: any) => [String(product.id), product])),
    [products]
  );
  const items = useMemo(
    () =>
      (favoritesQuery.data ?? []).filter((item: any) =>
        String(item.productKey || "").startsWith("beauty:")
      ),
    [favoritesQuery.data]
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      <div className="sticky top-0 z-10">
        <div className="border-b border-gray-100 bg-white">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/beauty/shop")}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-gray-100"
                aria-label="返回商城"
              >
                <ChevronLeft className="h-5 w-5 text-gray-600" />
              </button>
              <h1 className="font-semibold text-gray-800">我的收藏</h1>
            </div>
            <span className="text-xs text-gray-400">
              {items.length > 0 ? `${items.length} 件` : ""}
            </span>
          </div>
        </div>
        <BeautyTabBar />
      </div>

      <main className="mx-auto max-w-lg px-4 py-4">
        {favoritesQuery.isLoading ? (
          <p className="py-16 text-center text-sm text-gray-400">正在读取收藏…</p>
        ) : favoritesQuery.isError ? (
          <div className="rounded-2xl bg-white px-5 py-12 text-center shadow-sm">
            <p className="text-sm font-medium text-gray-700">收藏暂时读不出来</p>
            <button
              type="button"
              onClick={() => favoritesQuery.refetch()}
              className="mt-3 text-sm font-semibold text-rose-500"
            >
              重新加载
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-rose-50">
              <Heart className="h-7 w-7 text-rose-400" strokeWidth={1.8} />
            </div>
            <p className="mt-4 text-sm font-bold text-gray-700">还没有收藏商品</p>
            <p className="mt-1.5 text-xs leading-5 text-gray-400">
              在商品列表或详情页点一下右上角的小爱心，喜欢的商品就会出现在这里。
            </p>
            <button
              type="button"
              onClick={() => navigate("/beauty/shop")}
              className="mt-5 rounded-full bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white"
            >
              去逛品牌商城
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item: any) => {
              const productId = String(item.productKey || "").slice("beauty:".length);
              const product = productMap.get(productId);
              const offShelf = !product;
              const productUrl =
                typeof item.productUrl === "string" && item.productUrl.startsWith("/beauty/product/")
                  ? item.productUrl
                  : `/beauty/product/${encodeURIComponent(productId)}`;
              return (
                <div key={item.id} className="relative rounded-2xl bg-white p-3 shadow-sm">
                  <div className="flex gap-3">
                    <div className="h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-rose-50">
                      {item.productImg ? (
                        <MibanImage
                          variant="thumbnail"
                          src={item.productImg}
                          alt={item.productName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center">
                          <Heart className="h-7 w-7 text-rose-200" />
                        </div>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5 pr-8">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              offShelf
                                ? "bg-red-50 text-red-500"
                                : "bg-rose-50 text-rose-500"
                            }`}
                          >
                            {offShelf ? "已下架" : "在售"}
                          </span>
                        </div>
                        <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-5 text-gray-800">
                          {item.productName}
                        </h3>
                        {product?.description ? (
                          <p className="mt-0.5 truncate text-[11px] text-gray-400">
                            {String(product.description).slice(0, 42)}
                          </p>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex items-end justify-between gap-2">
                        <span className="text-base font-bold text-rose-500">
                          {product ? `¥${Number(product.price).toLocaleString()}` : "—"}
                        </span>
                        <button
                          type="button"
                          disabled={offShelf}
                          onClick={() =>
                            product &&
                            navigate(productUrl)
                          }
                          className="rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
                        >
                          {offShelf ? "已下架" : "查看"}
                        </button>
                      </div>
                    </div>
                  </div>
                  <MibanFavoriteButton
                    productKey={item.productKey}
                    productName={item.productName}
                    productImage={item.productImg}
                    productUrl={item.productUrl}
                    size={14}
                    className="absolute right-2.5 top-2.5 z-10 h-7 w-7"
                    onChanged={(favorited) => {
                      if (!favorited) void favoritesQuery.refetch();
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}

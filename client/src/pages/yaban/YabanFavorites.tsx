import { useMemo } from "react";
import { useLocation } from "wouter";
import { ChevronLeft, Heart } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { MibanImage } from "../miban/MibanImage";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { mtrpc } from "../miban/mibanTrpc";
import { useShopProducts } from "./useShopProducts";
import YabanTabBar from "./YabanTabBar";

/**
 * 牙伴商城“我的收藏”。
 *
 * 复用米伴收藏表，只展示 productKey 以 yaban: 开头的商品，
 * 避免和米伴、旺咔等其他商城的收藏混在一起。
 */
export default function YabanFavorites() {
  const [, navigate] = useLocation();
  const { isAuthenticated } = useAuth();
  const favoritesQuery = mtrpc.favorite.myList.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: 1,
  });
  const { products } = useShopProducts();
  const productMap = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );
  const items = useMemo(
    () =>
      (favoritesQuery.data ?? []).filter((item: any) =>
        String(item.productKey || "").startsWith("yaban:")
      ),
    [favoritesQuery.data]
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-24">
      <div className="sticky top-0 z-40 bg-gradient-to-r from-[#2196C8] to-[#3BA9E0] text-white">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => navigate("/yaban/shop")}
            aria-label="返回商城"
            className="flex items-center gap-1 text-sm"
          >
            <ChevronLeft className="h-5 w-5" />
            商城
          </button>
          <span className="text-base font-bold">我的收藏</span>
          <span className="min-w-10 text-right text-xs text-white/80">
            {items.length > 0 ? `${items.length} 件` : ""}
          </span>
        </div>
      </div>

      <main className="mx-auto max-w-lg px-3 pt-3">
        {favoritesQuery.isLoading ? (
          <p className="py-16 text-center text-sm text-gray-400">正在读取收藏…</p>
        ) : favoritesQuery.isError ? (
          <div className="rounded-2xl bg-white px-5 py-12 text-center shadow-sm">
            <p className="text-sm font-medium text-gray-700">收藏暂时读不出来</p>
            <button
              type="button"
              onClick={() => favoritesQuery.refetch()}
              className="mt-3 text-sm font-semibold text-[#2196C8]"
            >
              重新加载
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#EAF6FC]">
              <Heart className="h-7 w-7 text-[#2196C8]" strokeWidth={1.8} />
            </div>
            <p className="mt-4 text-sm font-bold text-gray-700">还没有收藏商品</p>
            <p className="mt-1.5 text-xs leading-5 text-gray-400">
              在商品列表或详情页点一下右上角的小爱心，喜欢的商品就会出现在这里。
            </p>
            <button
              type="button"
              onClick={() => navigate("/yaban/shop")}
              className="mt-5 rounded-full bg-[#2196C8] px-5 py-2.5 text-sm font-semibold text-white"
            >
              去逛齿科商城
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item: any) => {
              const productId = String(item.productKey || "").slice("yaban:".length);
              const product = productMap.get(productId);
              const offShelf = !product;
              return (
                <div
                  key={item.id}
                  className="relative rounded-2xl bg-white p-3 shadow-sm"
                >
                  <div className="flex gap-3">
                    <div className="h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl bg-[#EAF6FC]">
                      {item.productImg ? (
                        <MibanImage
                          variant="thumbnail"
                          src={item.productImg}
                          alt={item.productName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center">
                          <Heart className="h-7 w-7 text-[#9DCCE6]" />
                        </div>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5 pr-8">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {offShelf ? (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-500">
                              已下架
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#EAF6FC] px-2 py-0.5 text-[10px] font-bold text-[#2196C8]">
                              在售
                            </span>
                          )}
                          {product?.kind === "service" ? (
                            <span className="text-[10px] text-gray-400">诊疗项目</span>
                          ) : null}
                        </div>
                        <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-5 text-gray-800">
                          {item.productName}
                        </h3>
                        {product?.subtitle ? (
                          <p className="mt-0.5 truncate text-[11px] text-gray-400">
                            {product.subtitle}
                          </p>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex items-end justify-between gap-2">
                        <span className="text-base font-bold text-[#FF5A5A]">
                          {product ? `¥${product.price}` : "—"}
                        </span>
                        <button
                          type="button"
                          disabled={offShelf}
                          onClick={() =>
                            product &&
                            navigate(`/yaban/shop/product/${encodeURIComponent(productId)}`)
                          }
                          className="rounded-lg bg-[#2196C8] px-3 py-1.5 text-[11px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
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

      <YabanTabBar />
    </div>
  );
}

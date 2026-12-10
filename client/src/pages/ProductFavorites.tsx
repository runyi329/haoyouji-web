import { useMemo } from "react";
import { useLocation } from "wouter";
import { ChevronLeft, Heart } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useSmartBack } from "@/hooks/useSmartBack";
import { MibanImage } from "./miban/MibanImage";
import { MibanFavoriteButton } from "./miban/MibanFavoriteButton";
import { mtrpc } from "./miban/mibanTrpc";
import { PRODUCT_DB } from "./ProductDetail";

/**
 * 通用商品“我的收藏”。
 *
 * 江商城和会员产品页共用同一套静态商品，因此统一使用 product: 前缀，
 * 在哪个入口收藏，都能在这个页面看到并取消。
 */
export default function ProductFavorites() {
  const [, navigate] = useLocation();
  const goBack = useSmartBack("/products");
  const { isAuthenticated } = useAuth();
  const favoritesQuery = mtrpc.favorite.myList.useQuery(undefined, {
    enabled: isAuthenticated,
    retry: 1,
  });
  const items = useMemo(
    () =>
      (favoritesQuery.data ?? []).filter((item: any) =>
        String(item.productKey || "").startsWith("product:")
      ),
    [favoritesQuery.data]
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      <div className="sticky top-0 z-10 bg-[#D32F2F] text-white">
        <div className="flex items-center px-4 py-3">
          <button onClick={goBack} className="mr-3 p-1" aria-label="返回">
            <ChevronLeft size={22} />
          </button>
          <h1 className="flex-1 text-base font-semibold">我的收藏</h1>
          <span className="text-xs text-white/70">
            {items.length > 0 ? `${items.length} 件` : ""}
          </span>
        </div>
      </div>

      <main className="mx-auto max-w-lg px-4 py-4">
        {favoritesQuery.isLoading ? (
          <p className="py-16 text-center text-sm text-gray-400">正在读取收藏…</p>
        ) : favoritesQuery.isError ? (
          <div className="rounded-xl bg-white px-5 py-12 text-center shadow-sm">
            <p className="text-sm font-medium text-gray-700">收藏暂时读不出来</p>
            <button
              type="button"
              onClick={() => favoritesQuery.refetch()}
              className="mt-3 text-sm font-semibold text-[#D32F2F]"
            >
              重新加载
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-50">
              <Heart className="h-7 w-7 text-[#D32F2F]" strokeWidth={1.8} />
            </div>
            <p className="mt-4 text-sm font-bold text-gray-700">还没有收藏商品</p>
            <p className="mt-1.5 text-xs leading-5 text-gray-400">
              在商品列表或详情页点一下小爱心，喜欢的商品就会出现在这里。
            </p>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="mt-5 rounded-full bg-[#D32F2F] px-5 py-2.5 text-sm font-semibold text-white"
            >
              去逛会员产品
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item: any) => {
              const productId = String(item.productKey || "").slice("product:".length);
              const product = PRODUCT_DB[productId];
              const offShelf = !product;
              return (
                <div key={item.id} className="relative rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex gap-3">
                    <div className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-lg bg-gray-100">
                      {item.productImg ? (
                        <MibanImage
                          variant="thumbnail"
                          src={item.productImg}
                          alt={item.productName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center">
                          <Heart className="h-7 w-7 text-gray-200" />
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
                                : "bg-gray-100 text-gray-500"
                            }`}
                          >
                            {offShelf ? "已下架" : "在售"}
                          </span>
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
                        <span className="text-base font-bold text-[#D32F2F]">
                          {product ? `¥${product.price}` : "—"}
                        </span>
                        <button
                          type="button"
                          disabled={offShelf}
                          onClick={() =>
                            product && navigate(`/products/${encodeURIComponent(productId)}`)
                          }
                          className="rounded-lg bg-[#D32F2F] px-3 py-1.5 text-[11px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-400"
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
    </div>
  );
}

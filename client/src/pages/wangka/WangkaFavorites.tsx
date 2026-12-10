import { useLocation } from "wouter";
import { Heart, PawPrint } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { BottomNav, Card, Loading, PageShell, TopBar } from "./WangkaUi";
import { WangkaFavoriteButton } from "./WangkaFavoriteButton";
import { money, WK, wkPath } from "./wangka-theme";

export function WangkaFavoritesPage() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const favorites = trpc.wangka.favorites.list.useQuery(undefined, { retry: 1 });
  const items = favorites.data || [];

  const removeFromCache = (productKey: string) => {
    utils.wangka.favorites.list.setData(undefined, (current) =>
      current?.filter((item) => item.productKey !== productKey)
    );
  };

  return (
    <PageShell className="pb-[86px]">
      <TopBar
        title="我的收藏"
        right={
          items.length > 0 ? (
            <span className="text-[11px]" style={{ color: WK.muted }}>共 {items.length} 件</span>
          ) : null
        }
      />
      <main className="px-4 pt-3">
        {favorites.isLoading ? (
          <Loading text="正在读取收藏…" />
        ) : favorites.isError ? (
          <Card className="py-12 text-center">
            <p className="text-[13px] font-semibold" style={{ color: WK.ink }}>收藏暂时读不出来</p>
            <button
              type="button"
              onClick={() => favorites.refetch()}
              className="mt-3 text-[11px] font-semibold"
              style={{ color: WK.primary }}
            >
              重新加载
            </button>
          </Card>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full" style={{ background: WK.primarySoft }}>
              <Heart size={28} strokeWidth={1.8} style={{ color: WK.primary }} />
            </div>
            <p className="mt-4 text-[14px] font-bold" style={{ color: WK.ink }}>还没有收藏商品</p>
            <p className="mt-1.5 text-[11px] leading-5" style={{ color: WK.muted }}>
              在商品列表或详情页点一下右上角的小爱心，喜欢的商品就会出现在这里。
            </p>
            <button
              type="button"
              onClick={() => navigate(wkPath())}
              className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-[12px] font-bold text-white"
              style={{ background: WK.primary }}
            >
              <PawPrint size={14} />
              去逛旺咔精选
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const product = item.product;
              const firstSku = product?.skus.find((sku) => sku.isActive) || product?.skus[0];
              const unavailable = item.availability === "off_sale";
              const outOfStock = item.availability === "out_of_stock";
              return (
                <div key={item.productKey} className="relative">
                  <Card
                    onClick={item.exists ? () => navigate(wkPath(`/product/${encodeURIComponent(item.productKey)}`)) : undefined}
                    className="overflow-hidden"
                  >
                    <div className="flex gap-3 p-3">
                      <div className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-2xl" style={{ background: WK.primarySoft }}>
                        {item.productImage ? (
                          <img src={item.productImage} alt={item.productName} className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="grid h-full w-full place-items-center">
                            <PawPrint size={26} style={{ color: WK.primary }} />
                          </div>
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                        <div className="pr-7">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {unavailable ? (
                              <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: WK.dangerSoft, color: WK.danger }}>
                                已下架
                              </span>
                            ) : outOfStock ? (
                              <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: WK.warningSoft, color: WK.warning }}>
                                库存为零
                              </span>
                            ) : (
                              <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: WK.successSoft, color: WK.success }}>
                                在售
                              </span>
                            )}
                            {product?.category ? (
                              <span className="text-[10px]" style={{ color: WK.muted }}>{product.category}</span>
                            ) : null}
                          </div>
                          <h3 className="mt-1 line-clamp-2 text-[13px] font-bold leading-5" style={{ color: WK.ink }}>
                            {item.productName}
                          </h3>
                          {product?.subtitle ? (
                            <p className="mt-0.5 truncate text-[10.5px]" style={{ color: WK.muted }}>{product.subtitle}</p>
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex items-end justify-between gap-2">
                          <div>
                            {product ? (
                              <>
                                <span className="text-[16px] font-black" style={{ color: unavailable ? WK.muted : WK.primary }}>
                                  {money(product.minPrice)}
                                </span>
                                <span className="ml-1 text-[10px]" style={{ color: WK.muted }}>/ {firstSku?.unitLabel || "件"}</span>
                              </>
                            ) : (
                              <span className="text-[11px]" style={{ color: WK.muted }}>商品资料已移除</span>
                            )}
                          </div>
                          <span className="shrink-0 text-[10px]" style={{ color: outOfStock ? WK.warning : unavailable ? WK.danger : WK.success }}>
                            {unavailable ? "已下架" : outOfStock ? "库存为零" : `库存 ${item.totalStock}`}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Card>
                  <WangkaFavoriteButton
                    productKey={item.productKey}
                    isFavorite
                    size={14}
                    className="absolute right-2.5 top-2.5 z-10 h-7 w-7"
                    onChanged={(favorited) => {
                      if (!favorited) removeFromCache(item.productKey);
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </main>
      <BottomNav active="home" />
    </PageShell>
  );
}

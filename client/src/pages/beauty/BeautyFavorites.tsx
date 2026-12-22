import { useMemo } from "react";
import { Link, useLocation } from "wouter";
import { Heart } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { FALLBACK_PRODUCTS } from "./beauty-fallback-data";
import { MibanImage } from "../miban/MibanImage";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { mtrpc } from "../miban/mibanTrpc";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar, beautyCny, beautyProductCardImage } from "./beauty-shop-ui";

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
    <div className="min-h-screen pb-10" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar
        title="我的收藏"
        subtitle="FAVORITES"
        onBack={() => navigate("/beauty/profile")}
        right={items.length > 0 ? (
          <span className="px-2 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{items.length} 件</span>
        ) : undefined}
      />

      <main className="mx-auto max-w-lg">
        {favoritesQuery.isLoading ? (
          <p className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>正在读取收藏…</p>
        ) : favoritesQuery.isError ? (
          <div className="m-3 bg-white px-5 py-12 text-center" style={{ border: `1px solid ${BEAUTY_UI.line}` }}>
            <p className="text-[14px] font-semibold">收藏暂时读不出来</p>
            <div className="mx-auto mt-4 w-40">
              <BeautyPrimaryButton variant="ghost" onClick={() => favoritesQuery.refetch()}>重新加载</BeautyPrimaryButton>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="m-3 bg-white px-6 py-16 text-center" style={{ border: `1px solid ${BEAUTY_UI.line}` }}>
            <div className="mx-auto grid h-14 w-14 place-items-center" style={{ background: BEAUTY_UI.roseSoft }}>
              <Heart className="h-7 w-7" strokeWidth={1.4} style={{ color: BEAUTY_UI.rose }} />
            </div>
            <p className="mt-4 text-[15px] font-semibold">还没有收藏商品</p>
            <p className="mx-auto mt-2 max-w-xs text-[12px] leading-5" style={{ color: BEAUTY_UI.sub }}>
              在商品列表或详情页点一下右上角的小爱心，喜欢的商品就会出现在这里。
            </p>
            <div className="mx-auto mt-5 w-44">
              <BeautyPrimaryButton onClick={() => navigate("/beauty/shop")}>去逛品牌商城</BeautyPrimaryButton>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 p-3">
            {items.map((item: any) => {
              const productId = String(item.productKey || "").slice("beauty:".length);
              const product = productMap.get(productId);
              const offShelf = !product;
              const productUrl =
                typeof item.productUrl === "string" && item.productUrl.startsWith("/beauty/product/")
                  ? item.productUrl
                  : `/beauty/product/${encodeURIComponent(productId)}`;
              const imageSrc = item.productImg || product?.imageUrl;
              return (
                <div
                  key={item.id}
                  className="relative overflow-hidden bg-white"
                  style={{ border: `1px solid ${BEAUTY_UI.line}` }}
                >
                  <Link href={productUrl} aria-label={`查看 ${item.productName}`}>
                    <div className="relative aspect-[3/4] w-full" style={{ background: "#F1EEE9" }}>
                      {imageSrc ? (
                        <MibanImage
                          variant="thumbnail"
                          src={beautyProductCardImage(imageSrc)}
                          alt={item.productName}
                          loading="lazy"
                          className="absolute inset-0 h-full w-full object-contain"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center">
                          <Heart className="h-7 w-7" strokeWidth={1.4} style={{ color: BEAUTY_UI.faint }} />
                        </div>
                      )}
                    </div>
                  </Link>
                  <MibanFavoriteButton
                    productKey={item.productKey}
                    productName={item.productName}
                    productImage={item.productImg}
                    productUrl={item.productUrl}
                    size={14}
                    emptyColor={BEAUTY_UI.faint}
                    className="absolute right-1.5 top-1.5 z-10 h-8 w-8"
                    onChanged={(favorited) => {
                      if (!favorited) void favoritesQuery.refetch();
                    }}
                  />
                  <div className="p-2.5">
                    <span
                      className="inline-block px-1.5 py-0.5 text-[10px]"
                      style={{
                        background: offShelf ? BEAUTY_UI.accentSoft : BEAUTY_UI.roseSoft,
                        color: offShelf ? BEAUTY_UI.faint : BEAUTY_UI.rose,
                      }}
                    >
                      {offShelf ? "已下架" : "在售"}
                    </span>
                    <Link href={productUrl}>
                      <p className="mt-1 line-clamp-2 min-h-[34px] text-[13px] font-medium leading-[17px]">{item.productName}</p>
                    </Link>
                    {product?.description ? (
                      <p className="mt-0.5 truncate text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                        {String(product.description).slice(0, 42)}
                      </p>
                    ) : null}
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-[15px] font-bold" style={{ color: BEAUTY_UI.accent }}>
                        {product ? beautyCny(product.price) : "—"}
                      </span>
                      <button
                        type="button"
                        disabled={offShelf}
                        onClick={() => product && navigate(productUrl)}
                        className="h-8 shrink-0 px-2 text-[12px] disabled:opacity-50"
                        style={{
                          background: offShelf ? "transparent" : BEAUTY_UI.ink,
                          color: offShelf ? BEAUTY_UI.faint : BEAUTY_UI.surface,
                          border: `1px solid ${offShelf ? BEAUTY_UI.line : BEAUTY_UI.ink}`,
                        }}
                      >
                        {offShelf ? "已下架" : "查看"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

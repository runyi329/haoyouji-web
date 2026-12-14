import { useEffect, useMemo } from "react";
import { ArrowLeft, ChevronRight, Heart } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { getOfficialReferencePrice, useOfficialUsdtCnyRate } from "../miban/OfficialReferencePrice";
import { MibanFavoriteButton } from "../miban/MibanFavoriteButton";
import { mtrpc } from "../miban/mibanTrpc";
import { AmwayBottomNav } from "./AmwayBottomNav";
import {
  categoryLabel,
  productUrlForFavorite,
  products,
  type Product,
} from "./amway-home-catalog";
import "./amway-account.css";
import "./amway-favorites.css";

export default function AmwayFavorites() {
  const [, navigate] = useLocation();
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const usdtRate = useOfficialUsdtCnyRate();
  const favoritesQuery = mtrpc.favorite.myList.useQuery(undefined, {
    enabled: Boolean(user),
    retry: 1,
    staleTime: 30_000,
  });

  const productMap = useMemo(
    () => new Map(products.map(product => [product.key, product])),
    []
  );

  const items = useMemo(
    () =>
      (favoritesQuery.data || []).filter((item: any) =>
        String(item.productKey || "").startsWith("amway:")
      ),
    [favoritesQuery.data]
  );

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "我的收藏 · 链上安利";
    toast.dismiss();
    return () => {
      document.title = previousTitle;
    };
  }, []);

  const openProduct = (product: Product | undefined) => {
    if (!product) return;
    navigate(productUrlForFavorite(product));
  };

  return (
    <div className="amway-account-page amway-favorites-page">
      <header className="amway-account-topbar">
        <button type="button" onClick={() => navigate("/p/proj_6nbd4c#products")} aria-label="返回链上安利首页">
          <ArrowLeft />
        </button>
        <span>我的收藏</span>
        <span className="amway-fav-top-count">{items.length > 0 ? `${items.length} 件` : ""}</span>
      </header>

      <main className="amway-account-main amway-fav-main">
        {favoritesQuery.isLoading ? (
          <p className="amway-muted">正在读取收藏…</p>
        ) : null}

        {favoritesQuery.isError ? (
          <section className="amway-card amway-fav-empty">
            <Heart />
            <p>收藏暂时读不出来</p>
            <button type="button" onClick={() => favoritesQuery.refetch()}>重新加载</button>
          </section>
        ) : null}

        {!favoritesQuery.isLoading && !favoritesQuery.isError && items.length === 0 ? (
          <section className="amway-card amway-fav-empty">
            <Heart />
            <p>还没有收藏商品</p>
            <span>在商品卡右上角点一下爱心，喜欢的商品就会出现在这里。</span>
            <button type="button" onClick={() => navigate("/p/proj_6nbd4c#products")}>
              去逛逛
            </button>
          </section>
        ) : null}

        {items.length > 0 ? (
          <div className="amway-fav-list">
            {items.map((item: any) => {
              const key = String(item.productKey || "").slice("amway:".length);
              const product = productMap.get(key);
              const price = product
                ? getOfficialReferencePrice(product.price, usdtRate)?.toFixed(2) ?? "--"
                : null;
              return (
                <article
                  className="amway-fav-card"
                  key={item.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`查看${product?.name || item.productName}`}
                  onClick={() => openProduct(product)}
                  onKeyDown={event => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openProduct(product);
                    }
                  }}
                >
                  <div className="amway-fav-image">
                    {product?.listThumb || item.productImg ? (
                      <img src={product?.listThumb || item.productImg} alt={product?.name || item.productName} />
                    ) : (
                      <Heart />
                    )}
                  </div>
                  <div className="amway-fav-body">
                    <span className="amway-fav-category">
                      {product ? categoryLabel(product.category) : "商品已下架"}
                    </span>
                    <h2>{product?.name || item.productName}</h2>
                    <p>{product?.desc || "这件商品暂时不在售，可以先保留收藏。"}</p>
                    <div className="amway-fav-foot">
                      {product && price ? (
                        <span className="amway-fav-price">
                          <strong>{price}</strong>
                          <small>U</small>
                          <em>≈¥{product.price}</em>
                        </span>
                      ) : (
                        <span className="amway-fav-off">已下架</span>
                      )}
                      <ChevronRight />
                    </div>
                  </div>
                  <MibanFavoriteButton
                    productKey={String(item.productKey)}
                    productName={product?.name || item.productName}
                    productImage={product?.listThumb || item.productImg}
                    productUrl={product ? productUrlForFavorite(product) : item.productUrl || ""}
                    size={14}
                    className="amway-fav-heart"
                    onChanged={(favorited: boolean) => {
                      if (!favorited) void favoritesQuery.refetch();
                    }}
                  />
                </article>
              );
            })}
          </div>
        ) : null}
      </main>

      <AmwayBottomNav active="home" />
    </div>
  );
}

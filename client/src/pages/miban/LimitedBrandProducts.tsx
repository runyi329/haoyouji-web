import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { useMibanChannelD09 } from "./useMibanChannel-d09";
import { MIBAN_D09_OPERATING_SPACE_ID } from "@shared/miban-architecture-d09-channels";
import { MibanImage } from "./MibanImage";
import { useMemo } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, PackageOpen } from "lucide-react";
import {
  type LimitedProduct,
} from "../../../../shared/miban-limited-products";
import { HERBALIFE_THEME } from "../../../../shared/herbalife-theme";
import { getMibanLimitedBrandBySlug, getMibanLimitedChannelTheme } from "../../../../shared/miban-limited-brand-config";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { mtrpc } from "./mibanTrpc";
import { LimitedCartButton } from "./LimitedProductCart";
import ChongbanSectionTabs from "@/components/ChongbanSectionTabs";
import { getMibanLimitedCollection, isMibanLimitedProductInCollection } from "../../../../shared/miban-limited-collections";
import { LimitedOffShelfBadge, LimitedOffShelfGradient, useMibanLimitedCollections } from "./useMibanLimitedCollections";
import { getMibanCountryCollection } from "../../../../shared/miban-country-collections";
import { HerbalifeListCard, HERBALIFE_LIST_CARD_CSS } from "./HerbalifeListCard";
import { HERBALIFE_NEXT_LIST_CARD_CSS } from "../../../../shared/miban-herbalife-next";
import { prioritizeHerbalifeSkinProducts } from "../../../../shared/miban-herbalife-skin";
import { useMibanProductAttention } from "./useMibanProductAttention";
import { useMibanAfGiftBadge } from "./useMibanAfGiftBadge";
import { MibanStandardProductCard } from "./MibanStandardProductCard";
import { MibanFavoriteButton } from "./MibanFavoriteButton";

function getActiveSku(
  product: LimitedProduct,
  availability: Map<string, any>,
  useStaticFallback: boolean
) {
  return product.skus.find(sku => {
    if (!sku.active) return false;
    const runtime = availability.get(`${product.key}:${sku.id}`);
    // 资料预览仅使用目录中的有效SKU展示价格，不代表实际上架或可购买。
    return useStaticFallback || (product.status === "draft" && product.publicPreview === true) || runtime?.isOnSale === true;
  });
}

export default function LimitedBrandProducts() {
  const catalog = useMibanProductCatalog();
  const [location] = useLocation();
  const usdtCnyRate = useMibanUsdtCnyRate();
  const path = location.split("?")[0];
  const localPreviewMode = import.meta.env.DEV;
  const brandSlug = path.split("/").filter(Boolean).pop() ?? "";
  const brand = getMibanLimitedBrandBySlug(brandSlug);
  const channel = useMibanChannelD09(`${MIBAN_D09_OPERATING_SPACE_ID}:brand:${brandSlug}`);
  const collection = getMibanLimitedCollection(brandSlug);
  const country = getMibanCountryCollection(brandSlug);
  const collectionsQuery = useMibanLimitedCollections();
  const productAttention = useMibanProductAttention();
  const afGiftBadge = useMibanAfGiftBadge();
  const { canPreviewInactive, viewerUserId } = collectionsQuery;
  const categoryOffShelf = collectionsQuery.inactiveSlugs.has(brandSlug);
  const { data: availability, isLoading: availabilityLoading } =
    mtrpc.limitedProduct.publicAvailability.useQuery({ viewerUserId }, {
      // 本地热预览不触发真实数据库的SKU初始化；生产始终读取运营库存状态。
      enabled: (!localPreviewMode || canPreviewInactive) && catalog.products.some(product => isMibanLimitedProductInCollection(product, brandSlug)),
      staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 15_000,
    });
  const availabilityBySku = useMemo(
    () =>
      new Map<string, any>(
        (availability ?? []).map((item: any) => [
          `${item.productKey}:${item.skuId}`,
          item,
        ])
      ),
    [availability]
  );

  const theme = brand?.theme ?? (collection
    ? getMibanLimitedChannelTheme(brandSlug)
    : country
    ? { ...HERBALIFE_THEME, primary: country.accent, navy: country.accent, canvas: country.background }
    : HERBALIFE_THEME);
  const brandProducts = useMemo(() => {
    const ordered = prioritizeHerbalifeSkinProducts(catalog.products.filter(
        product =>
          !product.hiddenFromStorefront &&
          isMibanLimitedProductInCollection(product, brandSlug) &&
          (canPreviewInactive || product.status === "on_sale" || (product.status === "draft" && product.publicPreview === true)) &&
          Boolean(
            canPreviewInactive ? (!availabilityLoading && product.skus[0]) : getActiveSku(
              product,
              availabilityBySku,
              localPreviewMode
            )
          )
      ));
    return [...ordered].sort(
      (left, right) =>
        (productAttention.counts.get(right.key) ?? 0) -
        (productAttention.counts.get(left.key) ?? 0)
    );
  }, [catalog.products, availabilityBySku, availabilityLoading, brandSlug, localPreviewMode, canPreviewInactive, productAttention.counts]);

  if ((!brand && !collection) || (brand && brand.status !== "on_sale" && !localPreviewMode && !canPreviewInactive)) {
    return (
      <div className="min-h-screen bg-white px-5 pt-10 text-center text-sm text-gray-400">
        品牌资料暂不可用
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-8" style={{ background: theme.canvas }}>
      {brandSlug === "herbalife" && <style>{HERBALIFE_LIST_CARD_CSS + HERBALIFE_NEXT_LIST_CARD_CSS}</style>}
      <header
        className="grid h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b bg-white px-4"
        style={{ borderColor: theme.border }}
      >
        <Link
          href="/p/proj_hzxm2t/limited"
          className="inline-flex h-8 items-center gap-1 text-[12px] font-medium active:opacity-65"
          style={{ color: theme.muted }}
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
          返回
        </Link>
        <h1
          className="min-w-0 truncate text-center text-[17px] font-extrabold tracking-tight"
          style={{ color: theme.navy }}
        >
          {brand?.title ?? collection?.title}
        </h1>
        {country ? <span aria-hidden="true" className="w-8" /> : <LimitedCartButton compact accent={theme.primary} />}
      </header>

      {brandSlug === "wangka" && <ChongbanSectionTabs active="shop" />}

      <section
        className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-[480px]"
        aria-label={`${brand?.title ?? collection?.title}商品`}
      >
        {!channel.ready ? (
          <p role="status" className="px-2 py-6 text-center text-sm" style={{ color: theme.muted }}>
            {channel.message || "展示频道校验未完成，暂不可按此频道购买"}
          </p>
        ) : brandProducts.length > 0 ? (
          <div className="space-y-3">
            {brandProducts.map((product, imageIndex) => {
              const sku = getActiveSku(
                product,
                availabilityBySku,
                localPreviewMode
              ) ?? (canPreviewInactive ? product.skus.find(sku => sku.featured) ?? product.skus[0] : undefined);
              const isDraftPreview = product.status === "draft";
              const isOffShelf = canPreviewInactive && (categoryOffShelf || product.status !== "on_sale" || product.skus.every(item => !item.active || availabilityBySku.get(`${product.key}:${item.id}`)?.isOffShelf === true));
              const hasInactiveSku = canPreviewInactive && !isOffShelf && product.skus.some(item => !item.active || availabilityBySku.get(`${product.key}:${item.id}`)?.isOffShelf === true);
              const showEthBadge = afGiftBadge.enabled && afGiftBadge.hasAnyProductSku(product.key);
              const priceU = sku ? cnyToU(sku.priceCny, usdtCnyRate) : null;
              const image = product.card.image || sku?.image || product.detail.productImage;
              const activePrices = Array.from(new Set(
                product.skus.filter(item => item.active).map(item => item.priceCny),
              ));
              const priceSuffix = activePrices.length > 1 ? "起" : undefined;
              const priceSecondary = sku
                ? `≈ ¥${sku.priceCny.toFixed(2)} / ${sku.unitLabel}`
                : undefined;
              const statusAside = isOffShelf
                ? <LimitedOffShelfBadge />
                : hasInactiveSku
                  ? "部分规格已下架"
                  : undefined;

              if (brandSlug === "herbalife") {
                const showActivityBadge = !isOffShelf && afGiftBadge.enabled && afGiftBadge.hasProduct(product.key);
                return (
                  <div key={product.key} className="relative">
                    <Link
                      data-product-key={product.key}
                      href={`/p/proj_hzxm2t/limited/${product.key}${localPreviewMode ? "?preview=1" : ""}`}
                      onClick={() => productAttention.record(product.key)}
                      className="hfl-link active:scale-[0.99]"
                    >
                      <HerbalifeListCard
                        product={product}
                        sku={sku}
                        priceU={priceU}
                        priority={imageIndex === 0}
                        compact
                        isOffShelf={isOffShelf}
                        isDraftPreview={isDraftPreview}
                        activityBadge={showActivityBadge}
                        availabilityNotice={isOffShelf ? <LimitedOffShelfBadge /> : hasInactiveSku ? "部分规格已下架" : undefined}
                        favoriteSlot={
                          <MibanFavoriteButton
                            productKey={product.key}
                            productName={product.card.title}
                            productImage={product.card.image}
                            productUrl={`/p/proj_hzxm2t/limited/${product.key}${localPreviewMode ? "?preview=1" : ""}`}
                            size={14}
                            className="hfl-favorite"
                          />
                        }
                        renderImage={props => <MibanImage {...props} variant="thumbnail" priority={imageIndex === 0} />}
                      />
                      {isOffShelf && <LimitedOffShelfGradient grayscaleSide="right" />}
                    </Link>
                  </div>
                );
              }
              return (
                <Link
                  key={product.key}
                  data-product-key={product.key}
                  href={`/p/proj_hzxm2t/limited/${product.key}${localPreviewMode ? "?preview=1" : ""}`}
                  onClick={() => productAttention.record(product.key)}
                  className="block active:scale-[0.99]"
                >
                  <MibanStandardProductCard
                    title={product.card.title}
                    subtitle={product.card.subtitle}
                    badge={product.card.badge || product.category}
                    image={image}
                    imageAlt={product.card.title}
                    priority={imageIndex === 0}
                    imageFit={brandSlug === "spain" ? "cover" : "contain"}
                    theme={{
                      background: theme.surfaceMuted,
                      border: theme.border,
                      accent: theme.primary,
                      title: theme.navy,
                      muted: theme.muted,
                      price: theme.price,
                    }}
                    pricePrimary={priceU === null ? "--" : priceU.toFixed(2)}
                    priceSuffix={priceSuffix}
                    priceSecondary={priceSecondary}
                    topAside={statusAside}
                    ctaLabel={isOffShelf ? undefined : isDraftPreview ? "预览" : "购买"}
                    activityProductKey={product.key}
                    activitySkuId={sku?.id}
                    showActivityBadge={showEthBadge}
                    favoriteProductUrl={`/p/proj_hzxm2t/limited/${product.key}${localPreviewMode ? "?preview=1" : ""}`}
                    overlay={isOffShelf ? <LimitedOffShelfGradient grayscaleSide="right" /> : undefined}
                    blendTestId={brandSlug === "spain" ? "spain-list-image-blend" : undefined}
                  />
                </Link>
              );
            })}
          </div>
        ) : (
          <div
            className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border bg-white text-center"
            style={{ borderColor: theme.border }}
          >
            <PackageOpen
              className="h-7 w-7"
              style={{ color: theme.subtle }}
              strokeWidth={1.6}
            />
            <p className="mt-2 text-[12px]" style={{ color: theme.subtle }}>
              {country ? "该专区暂未添加商品" : brandSlug === "midaniang"
                ? "首批两款大米资料整理中"
                : "该系列商品正在上新"}
            </p>
            {country && <p className="mt-2 px-5 text-[11px] leading-5" style={{ color: theme.muted }}>
              商品、规格和价格确认后再添加。
            </p>}
            {brandSlug === "midaniang" && (
              <p className="mt-2 px-5 text-[11px] leading-5" style={{ color: theme.muted }}>
                先看品牌新形象，商品与规格确认后再开放购买。
              </p>
            )}
            {brandSlug === "wangka" && (
              <p className="mt-2 px-5 text-[11px] leading-5" style={{ color: theme.muted }}>
                图片为精选陈列展示，具体商品与规格确认后开放购买。
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

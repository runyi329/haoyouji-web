import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { useMibanChannelD09 } from "./useMibanChannel-d09";
import { MIBAN_D09_OPERATING_SPACE_ID } from "@shared/miban-architecture-d09-channels";
import { MibanImage } from "./MibanImage";
import { useMemo } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ChevronRight, PackageOpen } from "lucide-react";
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
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { MibanDetailLink } from "./MibanDetailLink";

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
  const useFreshChannelCard = brandSlug === "jianghai" || brandSlug === "guangxi";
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
              const priceU = sku ? cnyToU(sku.priceCny, usdtCnyRate) : null;
              // 图片按钮自适应融合方案：佗鹊堂商品使用为4:5图槽制作的静物图；
              // 右侧文字、金额与按钮采用独立栅格，不在不同手机宽度下争抢同一行。
              const useAdaptiveProductCard =
                brandSlug === "tuoquetang" || brandSlug === "lingchuang";
              const useBlendedWineCard = brandSlug === "spain";
              if (useFreshChannelCard) {
                const freshPrices = Array.from(new Set(
                  product.skus.filter(item => item.active).map(item => item.priceCny),
                ));
                const freshSamePrice = freshPrices.length === 1;
                const freshNet = sku?.netContentText.split("/")[0]?.trim() || sku?.unitLabel || "";
                const detailHref = product.detailPath
                  ?? `/p/proj_hzxm2t/limited/${product.key}${localPreviewMode ? "?preview=1" : ""}`;
                return (
                  <MibanDetailLink
                    key={product.key}
                    data-product-key={product.key}
                    href={detailHref}
                    onClick={() => productAttention.record(product.key)}
                    className="relative isolate block overflow-hidden rounded-[20px] border bg-white shadow-[0_6px_16px_rgba(0,0,0,0.05)] active:scale-[0.99]"
                    style={{ borderColor: theme.border }}
                  >
                    {isOffShelf && <LimitedOffShelfGradient grayscaleSide="left" />}
                    <article className="grid h-[165px] grid-cols-[132px_minmax(0,1fr)] max-[360px]:grid-cols-[118px_minmax(0,1fr)]">
                      <div
                        className="relative min-w-0 overflow-hidden"
                        style={{ background: product.card.theme.background }}
                      >
                        <MibanImage
                          variant="thumbnail"
                          priority={imageIndex === 0}
                          src={product.card.image || sku?.image || product.detail.productImage}
                          alt={product.card.title}
                          className="h-full w-full object-cover object-center"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-0 w-10"
                          style={{ background: "linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.62) 58%,#FFFFFF 100%)" }}
                        />
                        <span
                          className="absolute left-0 top-3 z-10 rounded-r-full px-2.5 py-1 text-[9px] font-bold text-white"
                          style={{ background: product.card.theme.accent }}
                        >
                          {product.card.badge}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-col justify-between px-3.5 py-3 max-[360px]:px-2.5">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold" style={{ color: theme.primary }}>
                            {product.category}
                          </span>
                          <h2
                            className="mt-1 truncate text-[16px] font-extrabold leading-5"
                            style={{ color: theme.navy }}
                          >
                            {product.card.title}
                          </h2>
                          <p
                            className="mt-1 line-clamp-2 text-[11px] leading-4"
                            style={{ color: theme.muted }}
                          >
                            {product.card.subtitle}
                          </p>
                          <span
                            className="mt-2 inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[9px] font-medium"
                            style={{ color: theme.primary, background: theme.surfaceMuted }}
                          >
                            {product.card.highlights[0]}
                          </span>
                        </div>

                        <div className="mt-2 flex items-end justify-between gap-2">
                          <div className="min-w-0 tabular-nums leading-none" style={{ color: theme.price }}>
                            <div className="flex items-baseline gap-0.5 whitespace-nowrap">
                              <span className="text-[12px] font-bold">¥</span>
                              <span className="text-[23px] font-extrabold tracking-[-0.04em]">
                                {sku ? sku.priceCny.toFixed(0) : "--"}
                              </span>
                              <span className="text-[9px] font-medium opacity-70">/{freshNet}</span>
                            </div>
                            <div className="mt-1 text-[9px] text-gray-500">
                              {freshSamePrice ? "三种规格同价" : "不同规格不同价"}
                            </div>
                          </div>
                          <span
                            aria-hidden="true"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                            style={{ background: "#C6A15B" }}
                          >
                            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                          </span>
                        </div>
                      </div>
                    </article>
                  </MibanDetailLink>
                );
              }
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
                        isOffShelf={isOffShelf}
                        isDraftPreview={isDraftPreview}
                        activityBadge={showActivityBadge}
                        availabilityNotice={isOffShelf ? <LimitedOffShelfBadge /> : hasInactiveSku ? "部分规格已下架" : undefined}
                        renderImage={props => <MibanImage {...props} variant="thumbnail" priority={imageIndex === 0} />}
                      />
                      {isOffShelf && <LimitedOffShelfGradient grayscaleSide="left" />}
                    </Link>
                  </div>
                );
              }
              // 火腿使用专用竖构图，完整居中显示；不能沿用横向红酒的裁切。
              const useCenteredHamCard = product.brand === "西班牙" && product.checkoutGroupKey === "spain-ham";
              return (
                <Link
                  key={product.key}
                  data-product-key={product.key}
                  href={`/p/proj_hzxm2t/limited/${product.key}${localPreviewMode ? "?preview=1" : ""}`}
                  onClick={() => productAttention.record(product.key)}
                  className="relative isolate block overflow-hidden rounded-[20px] border bg-white shadow-[0_6px_16px_rgba(0,0,0,0.05)] active:scale-[0.99]"
                  style={{ borderColor: theme.border }}
                >
                  {isOffShelf && <LimitedOffShelfGradient grayscaleSide="left" />}
                  <article className="grid h-[165px] grid-cols-[132px_minmax(0,1fr)] max-[360px]:grid-cols-[118px_minmax(0,1fr)]">
                    <div
                      className="relative flex min-w-0 items-center justify-center overflow-hidden"
                      style={{ background: useCenteredHamCard ? "#F4EAD8" : useBlendedWineCard ? "#FFFFFF" : product.card.theme.background }}
                    >
                      {!useBlendedWineCard && <div
                        className="absolute left-0 top-3 z-10 rounded-r-full px-2.5 py-1 text-[9px] font-bold text-white"
                        style={{ background: product.card.theme.accent }}
                      >
                        {product.card.badge}
                      </div>}
                      <MibanProductActivityBadge
                        productKey={product.key}
                        skuId={sku?.id}
                        imageUrl={product.card.image || sku?.image || product.detail.productImage}
                        size={64}
                        reservedCorners={!useBlendedWineCard && product.card.badge ? ["top-left"] : []}
                      />
                      <MibanImage variant="thumbnail" priority={imageIndex === 0}
                        src={product.card.image || sku?.image || product.detail.productImage}
                        alt={product.card.title}
                        className={`h-full w-full ${useCenteredHamCard ? "object-contain object-center" : useAdaptiveProductCard || useBlendedWineCard ? "object-cover object-center" : "object-contain p-3"}`}
                      />
                      {useBlendedWineCard && (
                        <div
                          aria-hidden="true"
                          data-testid="spain-list-image-blend"
                          className="pointer-events-none absolute inset-0"
                          style={{ background: useCenteredHamCard
                            ? "linear-gradient(90deg,rgba(255,255,255,0) 92%,#FFFFFF 100%)"
                            : product.key === "spain-marthu"
                            ? "linear-gradient(180deg,#FFFFFF 0%,rgba(255,255,255,0) 18%,rgba(255,255,255,0) 80%,#FFFFFF 100%),linear-gradient(90deg,rgba(255,255,255,0) 76%,#FFFFFF 100%)"
                            : "linear-gradient(180deg,rgba(255,255,255,0.35) 0%,rgba(255,255,255,0) 6%,rgba(255,255,255,0) 94%,rgba(255,255,255,0.35) 100%),linear-gradient(90deg,rgba(255,255,255,0) 76%,#FFFFFF 100%)" }}
                        />
                      )}
                      {useAdaptiveProductCard && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/20 to-transparent" />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col justify-between px-3.5 py-3 max-[360px]:px-2.5">
                      <div>
                        <span
                          className="text-[10px] font-bold"
                          style={{ color: theme.primary }}
                        >
                          {product.category}
                        </span>
                        {isOffShelf && <LimitedOffShelfBadge className="ml-2" />}
                        {hasInactiveSku && <span className="ml-2 text-[10px] text-gray-500">部分规格已下架</span>}
                        <h2
                          className="mt-1 line-clamp-1 text-[16px] font-extrabold leading-5"
                          style={{ color: theme.navy }}
                        >
                          {product.card.title}
                        </h2>
                        <p
                          className="mt-1 line-clamp-2 text-[11px] leading-4"
                          style={{ color: theme.muted }}
                        >
                          {product.card.subtitle}
                        </p>
                        <span
                          className="mt-2 inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[9px] font-medium"
                          style={{
                            color: theme.primary,
                            background: theme.surfaceMuted,
                          }}
                        >
                          {product.card.highlights[0]}
                        </span>
                      </div>

                      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                        <div
                          className="min-w-0 tabular-nums leading-none"
                          style={{ color: theme.price }}
                        >
                          <div className="flex items-baseline gap-0.5 whitespace-nowrap">
                            <span className="text-[20px] font-extrabold tracking-[-0.04em]">
                              {priceU === null ? "--" : priceU.toFixed(2)}
                            </span>
                            <span className="text-[9px] font-bold tracking-normal">
                              USDT
                            </span>
                            {sku && (
                              <span className="ml-0.5 text-[9px] font-medium opacity-70">
                                /{sku.unitLabel}
                              </span>
                            )}
                          </div>
                          {sku && (
                            <div className="mt-1 text-[10px] text-gray-400">
                              ≈ ¥{sku.priceCny.toFixed(2)}
                            </div>
                          )}
                        </div>
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-bold max-[360px]:px-2"
                          style={{
                            color: theme.primary,
                            background: theme.surfaceMuted,
                          }}
                        >
                          {isOffShelf ? "查看" : isDraftPreview ? "资料预览" : "购买"}
                          <ChevronRight
                            className="h-3.5 w-3.5"
                            strokeWidth={2.4}
                          />
                        </span>
                      </div>
                    </div>
                  </article>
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

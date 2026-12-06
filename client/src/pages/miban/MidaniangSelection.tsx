import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { resolveMidaniangDisplay } from "./mibanProductCatalogView";
import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { midaniangSelectionCatalog } from "@shared/midaniang-selection-catalog";
import { midaniangSelectionAssets } from "@shared/midaniang-selection-assets";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import MidaniangOrganicMark from "./MidaniangOrganicMark";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { MibanImage, getMibanImageSource } from "./MibanImage";
import { mtrpc } from "./mibanTrpc";
import { LimitedOffShelfBadge, LimitedOffShelfGradient, useMibanLimitedCollections } from "./useMibanLimitedCollections";

export const MIDANIANG_SELECTION_PATH = "/p/proj_hzxm2t/limited/midaniang";

export default function MidaniangSelection() {
  const [merchantIntroductionOpen, setMerchantIntroductionOpen] =
    useState(false);
  const usdtCnyRate = useMibanUsdtCnyRate();
  const catalog = useMibanProductCatalog();
  const collectionsQuery = useMibanLimitedCollections();
  const { canPreviewInactive, viewerUserId, activeSlugs, inactiveSlugs, visibleSlugs } = collectionsQuery;
  const categoryVisible = visibleSlugs.has("midaniang");
  const categoryOffShelf = inactiveSlugs.has("midaniang");
  const availabilityQuery = mtrpc.limitedProduct.publicAvailability.useQuery({ viewerUserId }, {
    enabled: !collectionsQuery.isLoading && categoryVisible,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });
  const availabilityReady = availabilityQuery.data !== undefined && !availabilityQuery.isError && availabilityQuery.isFetchedAfterMount !== false;
  const isItemOffShelf = (item: Pick<(typeof midaniangSelectionCatalog)[number], "productKey" | "skuId">) => {
    const product = catalog.getProduct(item.productKey);
    const sku = product?.skus.find(sku => sku.id === item.skuId);
    const runtime = availabilityQuery.data?.find((row: { productKey: string; skuId: string; isOffShelf: boolean }) => row.productKey === item.productKey && row.skuId === item.skuId);
    return categoryOffShelf || product?.status !== "on_sale" || !sku?.active || runtime?.isOffShelf !== false;
  };
  // 不把加载中、接口失败或缺少SKU行当成上架；缺货但未下架的商品仍可展示。
  const visibleItems = categoryVisible && availabilityReady ? midaniangSelectionCatalog.filter(item =>
    canPreviewInactive || (activeSlugs.has("midaniang") && !isItemOffShelf(item))
  ) : [];

  return (
    <main
      className="mx-auto min-h-screen w-full max-w-[480px] bg-[#f7f4ee] pb-10 text-[#343a31]"
      data-testid="midaniang-selection"
    >
      <header className="grid min-h-14 grid-cols-[64px_minmax(0,1fr)_64px] items-center border-b border-[#e5e0d5] px-4">
        <Link
          href="/p/proj_hzxm2t/limited"
          aria-label="返回品牌列表"
          className="inline-flex min-h-11 items-center gap-1 text-[12px] text-[#8d292c]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          返回
        </Link>
        <h1 className="min-w-0 text-center text-[18px] font-semibold tracking-[0.06em]">
          米大娘精选
        </h1>
        <span aria-hidden="true" />
      </header>

      <section aria-label="米大娘品牌介绍" className="px-4 pb-4 pt-6">
        <div className="flex items-center gap-4">
          <MibanImage
            variant="icon"
            src={midaniangSelectionAssets.logo}
            alt="米大娘品牌Logo"
            width={72}
            height={72}
            className="h-[72px] w-[72px] shrink-0 object-contain"
          />
          <div className="min-w-0 flex-1">
            <div
              className="flex items-center justify-between gap-2"
              data-testid="midaniang-brand-title-row"
            >
              <p className="shrink-0 text-[20px] font-medium tracking-[0.12em] text-[#8d292c]">
                米大娘
              </p>
              <button
                type="button"
                aria-expanded={merchantIntroductionOpen}
                aria-controls="midaniang-merchant-introduction"
                data-testid="midaniang-merchant-introduction-toggle"
                onClick={() => setMerchantIntroductionOpen(open => !open)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg text-[12px] text-[#8d292c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8d292c]"
              >
                商家介绍
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${merchantIntroductionOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </div>
            <p className="mt-1 text-[12px] leading-6 text-[#676b60]">
              一份米粮，一份日常心意
            </p>
            <p className="text-[11px] text-[#676b60]">
              商家产地介绍 · 五常龙凤山镇
            </p>
          </div>
        </div>
        <div
          id="midaniang-merchant-introduction"
          data-testid="midaniang-merchant-introduction"
          hidden={!merchantIntroductionOpen}
        >
          {merchantIntroductionOpen && (
            <p className="mt-3 border-t border-[#e5e0d5] pt-3 text-[12px] leading-6 text-[#676b60]">
              米大娘关注有机稻田与日常餐桌，商家确认产品已获有机认证。一年一季，包装设有编号；实际批次、认证范围与信息以认证证书和实物标签为准。
            </p>
          )}
        </div>
      </section>

      <section aria-label="米大娘精选资料列表" className="px-4">
        <div className="space-y-3" data-testid="midaniang-product-list">
          {visibleItems.map((template, index) => {
            const item = resolveMidaniangDisplay(template, catalog.getProduct(template.productKey));
            const unitLabel = catalog.getProduct(template.productKey)?.skus.find(sku => sku.id === template.skuId)?.unitLabel ?? "盒";
            const priceU = cnyToU(item.priceCny, usdtCnyRate);
            const isOffShelf = canPreviewInactive && isItemOffShelf(item);
            return (
              <div
                key={item.key}
                className="relative isolate overflow-hidden rounded-[20px]"
                style={{ clipPath: "inset(0 round 20px)" }}
                data-testid="midaniang-product-card"
              >
                <Link
                  href={`${MIDANIANG_SELECTION_PATH}/${item.key}`}
                  aria-label={`查看${item.title}详情`}
                  className="relative isolate block overflow-hidden rounded-[20px] border border-[#efe4d5] bg-[#fbf6ee] shadow-[0_7px_22px_rgba(94,72,49,0.05)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8d292c]"
                  data-selection-key={item.key}
                  data-product-key={item.productKey}
                >
                  {isOffShelf && <LimitedOffShelfGradient grayscaleSide="right" />}
                  <article
                    dir="rtl"
                    className="grid min-h-[165px] grid-cols-[132px_minmax(0,1fr)_24px] max-[360px]:grid-cols-[106px_minmax(0,1fr)_20px]"
                    data-testid="midaniang-product-row"
                  >
                    <div
                      dir="ltr"
                      className="relative isolate min-w-0 overflow-hidden rounded-r-[19px] bg-[#fbf6ee]"
                      style={{ clipPath: "inset(0 round 0 19px 19px 0)" }}
                      data-testid="midaniang-product-media"
                    >
                      <MibanProductActivityBadge
                        productKey={item.productKey}
                        skuId={item.skuId}
                        imageUrl={midaniangSelectionAssets.grid[item.key]}
                        size={64}
                        corner="top-right"
                        matchAnySku
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-70 blur-[12px]"
                        style={{
                          backgroundImage: `url("${getMibanImageSource(midaniangSelectionAssets.grid[item.key], "thumbnail")}")`,
                        }}
                      />
                      {/* 渐变作用于商品图自身的方形边缘，不作用于含上下留白的整块区域。 */}
                      <div className="absolute inset-0 flex items-center justify-center">
                        <MibanImage
                          variant="thumbnail"
                          priority={index === 0}
                          src={midaniangSelectionAssets.grid[item.key]}
                          alt={`米大娘${item.title}包装示意`}
                          width={1024}
                          height={1024}
                          loading={index === 0 ? "eager" : "lazy"}
                          className="block aspect-square h-auto w-full object-contain"
                          style={{
                            maskImage:
                              "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.35) 8%, #000 20%, #000 80%, rgba(0,0,0,0.35) 92%, transparent 100%)",
                            WebkitMaskImage:
                              "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.35) 8%, #000 20%, #000 80%, rgba(0,0,0,0.35) 92%, transparent 100%)",
                          }}
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        data-testid="midaniang-product-media-gradient"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            "linear-gradient(270deg, rgba(251,246,238,0) 58%, rgba(251,246,238,0.55) 82%, #fbf6ee 100%)",
                        }}
                      />
                      <div
                        aria-hidden="true"
                        data-testid="midaniang-product-media-vertical-gradient"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            "linear-gradient(180deg, #fbf6ee 0%, rgba(251,246,238,0.82) 8%, rgba(251,246,238,0.28) 20%, rgba(251,246,238,0) 35%, rgba(251,246,238,0) 65%, rgba(251,246,238,0.28) 80%, rgba(251,246,238,0.82) 92%, #fbf6ee 100%)",
                        }}
                      />
                    </div>
                    <div dir="ltr" className="relative flex min-w-0 flex-col justify-between px-3 py-3 max-[360px]:px-2.5">
                      <MidaniangOrganicMark
                        variant="compact"
                        className="absolute right-2 top-3 z-10"
                        data-testid={`midaniang-list-organic-mark-${item.key}`}
                      />
                      <div className="min-w-0 pr-12">
                        <h2
                          className="min-h-11 line-clamp-2 break-words text-[15px] font-medium leading-[22px]"
                          data-testid="midaniang-product-name"
                        >
                          {item.title}
                        </h2>
                        {isOffShelf && <LimitedOffShelfBadge className="mt-1" />}
                        <p
                          className="mt-1 text-[10px] leading-[14px] text-[#7d7164]"
                          data-testid="midaniang-product-specification"
                        >
                          {item.specification
                            .split(" · ")
                            .flatMap(part => part.split(/(?=（)/))
                            .map((line, lineIndex) => (
                              <span
                                key={lineIndex}
                                data-testid="midaniang-product-specification-line"
                                className="block whitespace-nowrap"
                              >
                                {line}
                              </span>
                            ))}
                        </p>
                      </div>
                      <div className="mt-3 min-w-0">
                        <p
                          className="flex flex-wrap items-baseline gap-x-1 tabular-nums text-[#8d292c]"
                          data-testid="midaniang-list-price-u"
                        >
                          <span className="text-[19px] font-semibold leading-6">
                            {priceU.toFixed(2)}
                          </span>
                          <span className="text-[9px] font-normal">USDT /{unitLabel}</span>
                        </p>
                        <p
                          className="mt-1 text-[10px] leading-4 text-[#777b70]"
                          data-testid="midaniang-list-price-cny"
                        >
                          ≈ ¥{item.priceCny.toFixed(2)}
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      dir="ltr"
                      data-testid="midaniang-product-entry-arrow"
                      className="flex items-center justify-center text-[#8d292c]/70"
                    >
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#e8d9c7] bg-white/75 text-[13px] font-medium text-[#8d292c]">
                        ›
                      </span>
                    </span>
                  </article>
                </Link>
              </div>
            );
          })}
        </div>
      </section>
      <footer className="mt-8 border-t border-[#e5e0d5] px-4 pt-5 text-[11px] leading-6 text-[#777b70]">
        商品信息由商家提供，包装图片为设计展示，实际规格、批次与日期以实物标签为准。人民币为商家推荐零售价，USDT价格按实时汇率折算。
      </footer>
    </main>
  );
}

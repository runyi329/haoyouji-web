import { Link, useLocation } from "wouter";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { MibanImage } from "./MibanImage";
import { getOfficialReferencePrice, useOfficialUsdtCnyRate } from "./OfficialReferencePrice";
import { MibanStandardProductCard } from "./MibanStandardProductCard";
import { getMibanOfficialBrand, mibanOfficialProducts, mibanOfficialProductPath } from "@shared/miban-official-selection";
import { getMibanOfficialCardVisual } from "@shared/miban-official-card-visuals";
import { amwayProducts } from "@shared/amway-products";

const AMWAY_ENTRY_BADGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-a-badge-192.webp";

export default function OfficialBrandSelection() {
  const [location] = useLocation();
  const slug = location.split("?")[0].split("/").filter(Boolean).pop() ?? "";
  const brand = getMibanOfficialBrand(slug);
  if (!brand) return <div className="px-5 py-10 text-center text-sm text-gray-400">该精选系列暂不可用</div>;
  const products = mibanOfficialProducts.filter(product => product.brandSlug === brand.slug);
  const sharedAmwayProducts = brand.slug === "amway" ? amwayProducts : [];
  const sharedAmwaySkus = sharedAmwayProducts.map(product => product.skuCode);
  const officialProducts = brand.slug === "amway"
    ? products.filter(product => !sharedAmwaySkus.some(sku => product.officialUrl.includes(sku)))
    : products;
  const { theme } = brand;
  const usdtCnyRate = useOfficialUsdtCnyRate();

  return (
    <div className="min-h-screen pb-8" style={{ background: theme.canvas }}>
      <header className="border-b bg-white px-4" style={{ borderColor: theme.border }}>
        <div className="mx-auto grid h-12 max-w-[480px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <Link href="/p/proj_hzxm2t/limited" className="inline-flex min-h-10 items-center gap-1 text-xs" style={{ color: theme.muted }}>
            <ArrowLeft className="h-3.5 w-3.5" />返回
          </Link>
          <h1 className="min-w-0 text-center text-[17px] font-extrabold" style={{ color: theme.navy }}>{brand.title}</h1>
          <MibanImage src={brand.logo} variant="icon" alt={brand.brand} className="h-7 w-10 object-contain" priority />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[512px] px-4 pt-4" data-official-brand={brand.slug}>
        {sharedAmwayProducts.length > 0 && (
          <section className="mb-6" data-amway-shared-products>
            <div className="mb-3 px-1">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-semibold tracking-[0.16em]" style={{ color: theme.primary }}>
                  AMWAY · 精编详情
                </p>
                <Link
                  href="/p/proj_6nbd4c"
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full pl-1.5 pr-2.5 text-white shadow-[0_8px_20px_rgba(20,53,92,0.24)] transition-transform active:scale-[0.97]"
                  style={{
                    background: "linear-gradient(135deg, #14355c 0%, #2b6097 100%)",
                    border: "1px solid rgba(255,255,255,0.18)",
                  }}
                  aria-label="进入链上安利独立门面"
                >
                  <span className="relative grid h-7 w-7 place-items-center rounded-full bg-white shadow-[inset_0_0_0_1px_rgba(201,162,39,0.45)]">
                    <span className="absolute inset-0 grid place-items-center text-[13px] font-bold leading-none text-[#003da5]">A</span>
                    <img
                      src={AMWAY_ENTRY_BADGE}
                      alt=""
                      width={22}
                      height={22}
                      loading="eager"
                      fetchPriority="high"
                      className="relative z-[1] h-[22px] w-[22px] rounded-full object-contain"
                    />
                  </span>
                  <span className="flex flex-col text-left leading-none">
                    <span className="text-[11px] font-extrabold tracking-[0.02em]">进入链上安利</span>
                    <span className="mt-1 text-[8px] font-medium tracking-[0.12em] text-white/60">独立门面</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#E8C979]" />
                </Link>
              </div>
              <h2 className="mt-1 text-[16px] font-extrabold" style={{ color: theme.navy }}>
                米伴精选与链上安利共用
              </h2>
              <p className="mt-1 text-[11px] leading-5" style={{ color: theme.muted }}>
                已接入 {sharedAmwayProducts.length} 款完整商品页，共用同一套主图与详情长图，点开即可查看。
              </p>
            </div>
            <div className="space-y-3">
              {sharedAmwayProducts.map((product, index) => {
                const href = `/p/proj_6nbd4c/product/${product.skuCode}`;
                return (
                  <Link
                    key={product.skuCode}
                    href={href}
                    className="block active:scale-[0.99]"
                    data-amway-shared-product={product.skuCode}
                  >
                    <MibanStandardProductCard
                      title={product.name}
                      subtitle={`${product.skus[0]?.name ?? ""} · ${product.subtitle}`}
                      badge={product.category}
                      image={product.listImage ?? product.cardImage}
                      imageAlt={product.name}
                      priority={index === 0}
                      imageFit="cover"
                      theme={{
                        background: theme.surfaceMuted,
                        border: theme.border,
                        accent: theme.primary,
                        title: theme.navy,
                        muted: theme.muted,
                        price: theme.primary,
                      }}
                      pricePrimary={getOfficialReferencePrice(product.priceCny, usdtCnyRate)?.toFixed(2) ?? "--"}
                      priceUnit="U"
                      priceSecondary={`≈ ¥${product.priceCny.toLocaleString("zh-CN")}`}
                      ctaLabel="查看详情"
                      favoriteProductKey={product.key}
                      favoriteProductName={product.name}
                      favoriteProductImage={product.listImage ?? product.cardImage}
                      favoriteProductUrl={href}
                      showActivityBadge={false}
                      testId={`amway-shared-card-${product.skuCode}`}
                    />
                  </Link>
                );
              })}
            </div>
          </section>
        )}
        <div className="mb-4 px-1">
          <p className="text-[10px] font-semibold tracking-[0.16em]" style={{ color: theme.primary }}>{brand.eyebrow}</p>
          <p className="mt-1 text-[13px]" style={{ color: theme.navy }}>{brand.description}</p>
          <p className="mt-2 text-[11px] leading-5" style={{ color: theme.muted }}>
            {sharedAmwayProducts.length > 0
              ? "其余安利官网产品资料精选，零售价按当前汇率折算为 U。"
              : "中国官网产品资料精选，零售价按当前汇率折算为 U。"}
          </p>
        </div>
        <div className="space-y-3">
          {officialProducts.map((product, index) => {
            const visual = getMibanOfficialCardVisual(product.key);
            const shortSpecification = product.specification.split(/[；;]/)[0];
            const priceU = getOfficialReferencePrice(product.officialPriceCny, usdtCnyRate);
            const priceCny = product.officialPriceCny === null
              ? null
              : product.officialPriceCny.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return (
              <Link key={product.key} href={mibanOfficialProductPath(product.key)} className="block active:scale-[0.99]" data-official-product={product.key}>
                <div data-official-card-price data-official-card-visual={visual ? "full-bleed" : "original"}>
                  <MibanStandardProductCard
                    title={product.name}
                    subtitle={`${shortSpecification} · ${product.summary}`}
                    badge={product.category}
                    image={visual?.image || product.cardImageUrl || product.heroImageUrl}
                    imageAlt={product.name}
                    priority={index === 0}
                    imageFit={visual ? "cover" : "contain"}
                    theme={{
                      background: theme.surfaceMuted,
                      border: theme.border,
                      accent: theme.primary,
                      title: theme.navy,
                      muted: theme.muted,
                      price: theme.primary,
                    }}
                    pricePrimary={priceU === null ? "--" : priceU.toFixed(2)}
                    priceSecondary={priceCny === null ? undefined : `≈ ¥${priceCny}`}
                    topAside={product.detailStatus === "pending_materials" ? "资料待补" : undefined}
                    ctaLabel="查看"
                    activityProductKey={product.key}
                    favoriteProductUrl={mibanOfficialProductPath(product.key)}
                    showActivityBadge
                  />
                </div>
              </Link>
            );
          })}
        </div>
        {officialProducts.length === 0 && <p className="py-16 text-center text-sm text-gray-400">官网商品资料正在整理</p>}
      </main>
    </div>
  );
}

import { Link, useLocation } from "wouter";
import { ArrowLeft } from "lucide-react";
import { MibanImage } from "./MibanImage";
import { getOfficialReferencePrice, useOfficialUsdtCnyRate } from "./OfficialReferencePrice";
import { MibanStandardProductCard } from "./MibanStandardProductCard";
import { getMibanOfficialBrand, mibanOfficialProducts, mibanOfficialProductPath } from "@shared/miban-official-selection";
import { getMibanOfficialCardVisual } from "@shared/miban-official-card-visuals";

export default function OfficialBrandSelection() {
  const [location] = useLocation();
  const slug = location.split("?")[0].split("/").filter(Boolean).pop() ?? "";
  const brand = getMibanOfficialBrand(slug);
  if (!brand) return <div className="px-5 py-10 text-center text-sm text-gray-400">该精选系列暂不可用</div>;
  const products = mibanOfficialProducts.filter(product => product.brandSlug === brand.slug);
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
        <div className="mb-4 px-1">
          <p className="text-[10px] font-semibold tracking-[0.16em]" style={{ color: theme.primary }}>{brand.eyebrow}</p>
          <p className="mt-1 text-[13px]" style={{ color: theme.navy }}>{brand.description}</p>
          <p className="mt-2 text-[11px] leading-5" style={{ color: theme.muted }}>中国官网产品资料精选，零售价按当前汇率折算为 U。</p>
        </div>
        <div className="space-y-3">
          {products.map((product, index) => {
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
                      price: theme.price,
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
        {products.length === 0 && <p className="py-16 text-center text-sm text-gray-400">官网商品资料正在整理</p>}
      </main>
    </div>
  );
}

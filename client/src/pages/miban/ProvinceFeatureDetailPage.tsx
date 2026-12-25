import { ArrowLeft, ArrowUpRight, ExternalLink, ShieldCheck } from "lucide-react";
import MibanShareButton from "./MibanShare";
import { Link, useParams } from "wouter";
import { getMibanProvinceCollection } from "../../../../shared/miban-province-collections";
import { getMibanProvinceFirstBatch } from "../../../../shared/miban-province-first-batch";
import "@/components/MoutaiDetail.css";

const BASE = "/p/proj_hzxm2t";

export default function ProvinceFeatureDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const feature = getMibanProvinceFirstBatch(slug);
  const province = getMibanProvinceCollection(slug);

  if (!feature || !province) {
    return (
      <main className="moutai-page mx-auto min-h-screen w-full max-w-[480px] px-6 py-12 text-[var(--mt-ink)]">
        <p className="text-[13px]">该商品页还在整理。</p>
        <Link href={`${BASE}/limited/provinces`} className="mt-4 inline-flex items-center gap-1 text-[12px] text-[var(--mt-red)]">
          <ArrowLeft className="h-4 w-4" /> 返回全国省份精选
        </Link>
      </main>
    );
  }

  const hasPrice = feature.priceLabel !== "待核价";

  return (
    <main className="moutai-page relative mx-auto min-h-screen w-full max-w-[480px] pb-[112px] text-[var(--mt-ink)]">
      <header className="sticky top-[52px] z-30 flex h-[52px] items-center justify-between border-b border-[var(--mt-line)] bg-[var(--mt-paper)]/95 px-4 backdrop-blur-md">
        <Link href={`${BASE}/limited/${feature.slug}`} aria-label={`返回${province.name}`} className="flex h-9 items-center gap-1.5 text-[12px] text-[var(--mt-muted)]">
          <ArrowLeft className="h-4 w-4" />
          {province.name}
        </Link>
        <span className="text-[13px] font-medium tracking-[0.18em]">{feature.productName}</span>
        <span className="w-9" />
      </header>
      <MibanShareButton title={feature.productName} accent="var(--mt-red)" />

      <div className="flex w-full items-center justify-between border-b border-[var(--mt-line)] px-5 py-2">
        <span className="inline-flex min-w-0 items-center gap-2.5">
          <strong className="truncate text-[16px] font-semibold text-[var(--mt-red)]">{feature.productName}</strong>
          <span className="h-3.5 w-px shrink-0 bg-[var(--mt-line)]" />
          <span className="truncate text-[11px] text-[var(--mt-muted)]">{feature.productCategory} · {feature.city}</span>
        </span>
      </div>

      <section aria-label={`${feature.productName}产品主图`} data-testid="product-hero">
        <img
          src={feature.image}
          alt={feature.imageAlt}
          width={1400}
          height={1050}
          fetchPriority="high"
          className="block h-auto w-full"
        />
      </section>

      <section className="px-5 pb-5 pt-4" aria-label="商品选购区" data-testid="purchase-section">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-serif text-[21px] tracking-[0.04em]">{feature.productName}</h1>
          <span className="shrink-0 text-[10px] text-[var(--mt-gold)]">{feature.city}</span>
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <strong className={`text-[30px] font-semibold tabular-nums ${hasPrice ? "text-[var(--mt-red)]" : "text-[var(--mt-red)]"}`}>
            {feature.priceLabel}
          </strong>
          {hasPrice && <span className="text-[13px] text-[var(--mt-red)]">/ 份</span>}
          <span className="ml-auto text-[10px] text-[var(--mt-muted)]">{hasPrice ? "首批演示价" : "首批选品"}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[11px] text-[var(--mt-muted)]">
          <span>{feature.priceNote}</span>
          <span className="inline-flex items-center gap-1 border-b border-dashed border-current">价格说明</span>
        </div>

        <div className="mt-3 border-y border-[var(--mt-line)] py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="shrink-0 text-[12px] text-[var(--mt-muted)]">规格</span>
            <span className="text-right text-[11px] text-[var(--mt-muted)]">首批先定包装规格，正式上架时选择</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {feature.specs.map(spec => (
              <span key={spec} className="rounded-full border border-[var(--mt-line)] px-2.5 py-1 text-[10px] text-[var(--mt-ink)]">
                {spec}
              </span>
            ))}
          </div>
        </div>

        {feature.existingDetailPath ? (
          <a
            href={feature.existingDetailPath}
            className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-[4px] bg-[var(--mt-red)] text-[13px] text-white active:opacity-90"
          >
            查看完整商品页
            <ArrowUpRight className="h-4 w-4" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            className="mt-3 h-11 w-full rounded-[4px] bg-[var(--mt-red)] text-[13px] text-white disabled:bg-[var(--mt-muted)]"
          >
            首批选品审核中
          </button>
        )}
        <p className="mt-1.5 text-center text-[11px] text-[var(--mt-muted)]">
          {feature.existingDetailPath ? "干贝瑶柱已在江海鲜选与广西精选上架" : "确认货源、规格与价格后开放购买"}
        </p>
        <p className="mt-2 text-center text-[10px] leading-relaxed text-[var(--mt-muted)]">
          图片为原料与吃法示意，包装以实际发货为准；本品为食品，不作功效宣传。
        </p>
      </section>

      <section className="border-t border-[var(--mt-line)] px-5 pb-6 pt-6" aria-label="产地、工艺与吃法">
        <p className="text-center text-[10px] tracking-[0.22em] text-[var(--mt-gold)]">ORIGIN & CRAFT</p>
        <h2 className="mb-4 mt-2 text-center font-serif text-[23px] tracking-[0.08em]">
          {feature.story[0]?.title}
        </h2>
        <div className="space-y-3">
          {feature.story[0]?.paragraphs.map(paragraph => (
            <p key={paragraph} className="text-[12px] leading-6 text-[var(--mt-muted)]">
              {paragraph}
            </p>
          ))}
        </div>
      </section>

      <section className="border-t border-[var(--mt-line)] px-5 pb-6 pt-6" aria-label="产品特点">
        <h2 className="font-serif text-[23px] tracking-[0.08em]">{feature.story[1]?.title}</h2>
        <div className="mt-3 space-y-3">
          {feature.story[1]?.paragraphs.map(paragraph => (
            <p key={paragraph} className="text-[12px] leading-6 text-[var(--mt-muted)]">
              {paragraph}
            </p>
          ))}
        </div>
        <div className="mt-5 border-t border-[var(--mt-line)]">
          {feature.highlights.map((item, index) => (
            <div key={item.label} className="grid grid-cols-[26px_minmax(0,1fr)] gap-3 border-b border-[var(--mt-line)] py-3.5 last:border-b-0">
              <span className="pt-0.5 text-[10px] tabular-nums tracking-[0.08em] text-[var(--mt-gold)]">0{index + 1}</span>
              <div>
                <h3 className="font-serif text-[16px]">{item.label}</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--mt-muted)]">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-[var(--mt-line)] px-5 pb-8 pt-5 text-[11px] leading-relaxed text-[var(--mt-muted)]" aria-label="产品规格与出处">
        <h2 className="mb-3 text-[14px] font-semibold text-[var(--mt-ink)]">产品规格与出处</h2>
        <dl className="grid grid-cols-[72px_1fr] gap-y-2">
          {feature.detailRows.map(row => (
            <div key={row.label} className="contents">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex items-center justify-between gap-3">
          <a
            href={feature.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 border-b border-dashed border-current"
          >
            {feature.source.title}
            <ExternalLink className="h-3 w-3" />
          </a>
          <span className="inline-flex items-center gap-1 text-[10px]">
            <ShieldCheck className="h-3 w-3" />
            产地资料
          </span>
        </div>
        <p className="mt-4 text-[10px] leading-4">
          本页为全国省份精选首批商品介绍，不代表品牌官方直营或授权。产地、工艺与价格资料来自公开信息及供货沟通，正式售卖前需再次核验批次、标签与资质。
        </p>
      </section>

      <footer className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-[var(--mt-line)] bg-[var(--mt-paper)]/98 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-left">
            <div className="flex items-baseline gap-1.5">
              <span className="break-all text-[23px] font-semibold leading-tight tabular-nums text-[var(--mt-red)]">
                {feature.priceLabel}
              </span>
              <span className="shrink-0 text-[10px] text-[var(--mt-muted)]">{hasPrice ? "/ 份" : ""}</span>
            </div>
            <p className="mt-1 truncate text-[10px] text-[var(--mt-muted)]">{feature.priceNote}</p>
          </div>
          {feature.existingDetailPath ? (
            <a
              href={feature.existingDetailPath}
              className="flex h-11 shrink-0 items-center rounded-[4px] bg-[var(--mt-red)] px-5 text-[13px] text-white active:opacity-90"
            >
              查看商品
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="h-11 shrink-0 rounded-[4px] bg-[var(--mt-red)] px-5 text-[13px] text-white disabled:bg-[var(--mt-muted)]"
            >
              待上架
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}

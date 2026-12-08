import { ArrowLeft, ArrowUpRight, ChevronRight, ShieldCheck } from "lucide-react";
import { Link, useLocation } from "wouter";
import { getMibanProvinceCollection } from "../../../../shared/miban-province-collections";
import { getMibanProvinceFirstBatch } from "../../../../shared/miban-province-first-batch";
import { MibanDetailLink } from "./MibanDetailLink";
import "@/components/MoutaiDetail.css";

const BASE = "/p/proj_hzxm2t";

export default function ProvinceFeaturePage() {
  const [location] = useLocation();
  const slug = location.split("?")[0].split("/").filter(Boolean).pop() ?? "";
  const feature = getMibanProvinceFirstBatch(slug);
  const province = getMibanProvinceCollection(slug);

  if (!feature || !province) {
    return (
      <main className="moutai-page mx-auto min-h-screen w-full max-w-[480px] px-6 py-12 text-[var(--mt-ink)]">
        <p className="text-[13px]">该省份首批选品还在整理。</p>
        <Link href={`${BASE}/limited/provinces`} className="mt-4 inline-flex items-center gap-1 text-[12px] text-[var(--mt-red)]">
          <ArrowLeft className="h-4 w-4" /> 返回全国省份精选
        </Link>
      </main>
    );
  }

  const detailHref = feature.existingDetailPath ?? `${BASE}/limited/${feature.slug}/feature`;

  return (
    <main className="moutai-page mx-auto min-h-screen w-full max-w-[480px] pb-10 text-[var(--mt-ink)]">
      <header className="sticky top-[52px] z-30 flex h-[52px] items-center justify-between border-b border-[var(--mt-line)] bg-[var(--mt-paper)]/95 px-5 backdrop-blur-md">
        <Link href={`${BASE}/limited/provinces`} className="flex items-center gap-1.5 text-[12px] text-[var(--mt-muted)]">
          <ArrowLeft className="h-4 w-4" />
          省份精选
        </Link>
        <span className="text-[14px] font-medium tracking-[0.15em]">{province.name}</span>
        <span className="w-14" />
      </header>

      <section className="px-6 pb-6 pt-10">
        <p className="text-[10px] tracking-[0.25em] text-[var(--mt-gold)]">{feature.eyebrow}</p>
        <h1 className="mb-3 mt-3 font-serif text-[32px] tracking-[0.12em]">
          {feature.heroTitle[0]}
          <br />
          {feature.heroTitle[1]}
        </h1>
        <p className="text-[12px] leading-relaxed text-[var(--mt-muted)]">{feature.heroIntro}</p>
      </section>

      <p className="mx-5 mb-2 text-[10px] tracking-[0.2em] text-[var(--mt-gold)]">本批主打</p>
      <MibanDetailLink
        href={detailHref}
        className="mx-4 block overflow-hidden rounded-[12px] border border-[var(--mt-line)] bg-[var(--mt-paper)]"
      >
        <img
          src={feature.image}
          alt={feature.imageAlt}
          width={1400}
          height={1050}
          className="block aspect-[4/3] w-full object-cover object-center"
          loading="eager"
        />
        <div className="flex items-center justify-between border-t border-[var(--mt-line)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[9px] tracking-[0.18em] text-[var(--mt-gold)]">{feature.productCategory}</p>
            <h2 className="mt-1 font-serif text-[21px]">{feature.productName}</h2>
            <p className="mt-1 line-clamp-1 text-[11px] text-[var(--mt-muted)]">{feature.productSubtitle}</p>
          </div>
          <ArrowUpRight className="h-5 w-5 shrink-0 text-[var(--mt-red)]" />
        </div>
      </MibanDetailLink>

      <section className="mx-4 mt-8 border-t border-[var(--mt-line)] pt-5">
        <div className="flex items-end justify-between">
          <h2 className="font-serif text-[20px] tracking-[0.08em]">本批同看</h2>
          <span className="text-[10px] text-[var(--mt-muted)]">先定特色，再定规格</span>
        </div>
        <div className="mt-2">
          {feature.secondary.map(item => (
            <div key={item.name} className="border-b border-[var(--mt-line)] py-3.5 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-[17px]">{item.name}</h3>
                <span className="shrink-0 text-[10px] text-[var(--mt-gold)]">{item.city}</span>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-[var(--mt-muted)]">{item.line}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-4 mt-4 border-t border-[var(--mt-line)] pt-5">
        <div className="flex items-end justify-between">
          <h2 className="font-serif text-[20px] tracking-[0.08em]">为什么是这一款</h2>
          <span className="text-[10px] text-[var(--mt-muted)]">{feature.city}</span>
        </div>
        <div className="mt-3 space-y-4">
          {feature.highlights.map((item, index) => (
            <div key={item.label} className="grid grid-cols-[26px_minmax(0,1fr)] gap-3">
              <span className="pt-0.5 text-[10px] tabular-nums tracking-[0.08em] text-[var(--mt-gold)]">
                0{index + 1}
              </span>
              <div>
                <h3 className="font-serif text-[16px]">{item.label}</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--mt-muted)]">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-4 mt-7 border-t border-[var(--mt-line)] pt-5">
        <h2 className="font-serif text-[20px] tracking-[0.08em]">这一省，还看这些地方</h2>
        <p className="mt-2 text-[11px] leading-5 text-[var(--mt-muted)]">
          {province.cities.join(" · ")}
        </p>
        <p className="mt-3 text-[10px] leading-4 text-[var(--mt-muted)]">
          首批先把省会与核心产区跑通；同一省份的其他城市，按货源成熟度逐批加入，不为了凑数一次铺满。
        </p>
      </section>

      <div className="mx-4 mt-7 border-t border-[var(--mt-line)] pt-4">
        <Link href={`${BASE}/limited/provinces`} className="flex items-center justify-between text-[12px]">
          <span>看全国省份精选</span>
          <ChevronRight className="h-4 w-4 text-[var(--mt-muted)]" />
        </Link>
      </div>

      <p className="flex items-center justify-center gap-1.5 px-5 py-7 text-[10px] text-[var(--mt-muted)]">
        <ShieldCheck className="h-3 w-3" />
        图片为选品与陈列示意，包装、规格与售价以实际商品为准
      </p>
    </main>
  );
}

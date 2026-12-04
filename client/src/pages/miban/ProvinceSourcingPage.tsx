import { ArrowLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { Link, useLocation } from "wouter";
import { getMibanProvinceCollection } from "../../../../shared/miban-province-collections";
import "@/components/MoutaiDetail.css";

const BASE = "/p/proj_hzxm2t";

export default function ProvinceSourcingPage() {
  const [location] = useLocation();
  const slug = location.split("?")[0].split("/").filter(Boolean).pop() ?? "";
  const province = getMibanProvinceCollection(slug);

  if (!province) {
    return (
      <main className="moutai-page mx-auto min-h-screen w-full max-w-[480px] px-6 py-12 text-[var(--mt-ink)]">
        <p className="text-[13px]">该省份频道还在整理。</p>
        <Link href={`${BASE}/limited/provinces`} className="mt-4 inline-flex items-center gap-1 text-[12px] text-[var(--mt-red)]">
          <ArrowLeft className="h-4 w-4" /> 返回全国省份精选
        </Link>
      </main>
    );
  }

  return (
    <main className="moutai-page mx-auto min-h-screen w-full max-w-[480px] pb-10 text-[var(--mt-ink)]">
      <header className="flex h-[52px] items-center justify-between border-b border-[var(--mt-line)] px-5">
        <Link href={`${BASE}/limited/provinces`} className="flex items-center gap-1.5 text-[12px] text-[var(--mt-muted)]">
          <ArrowLeft className="h-4 w-4" />
          省份精选
        </Link>
        <span className="text-[14px] font-medium tracking-[0.15em]">{province.name}</span>
        <span className="w-14" />
      </header>

      <section className="px-6 pb-6 pt-10">
        <p className="text-[10px] tracking-[0.25em] text-[var(--mt-gold)]">{province.eyebrow}</p>
        <h1 className="mb-3 mt-3 font-serif text-[32px] tracking-[0.12em]">
          {province.shortName}的风物
          <br />
          正在整理
        </h1>
        <p className="text-[12px] leading-relaxed text-[var(--mt-muted)]">{province.tagline}</p>
      </section>

      <section className="mx-4 rounded-[12px] border border-[var(--mt-line)] bg-[var(--mt-paper)] px-5 py-5">
        <p className="text-[10px] tracking-[0.2em] text-[var(--mt-gold)]">SOURCING NOTE</p>
        <h2 className="mt-1 font-serif text-[20px]">先看新疆精选怎么定</h2>
        <p className="mt-2 text-[11px] leading-5 text-[var(--mt-muted)]">
          全国省份精选按省推进：先把一省的代表性商品、产地故事和商品页做完整，再补同省其他品类。
          本省还在核对货源、规格和价格，暂不堆商品卡。
        </p>
        <div className="mt-3 border-t border-[var(--mt-line)] pt-3">
          <p className="text-[10px] text-[var(--mt-muted)]">本省候选城市与产区</p>
          <p className="mt-1 text-[11px] leading-5">{province.cities.join(" · ")}</p>
        </div>
        <div className="mt-3 border-t border-[var(--mt-line)] pt-3">
          <p className="text-[10px] text-[var(--mt-muted)]">候选特色</p>
          <p className="mt-1 text-[11px] leading-5">{province.featured.join(" · ")}</p>
        </div>
      </section>

      <Link
        href={`${BASE}/limited/provinces`}
        className="mx-4 mt-6 flex items-center justify-between rounded-[12px] border border-[var(--mt-line)] px-5 py-4 text-[12px]"
      >
        <span>先看新疆精选 15 味</span>
        <ChevronRight className="h-4 w-4 text-[var(--mt-muted)]" />
      </Link>

      <p className="flex items-center justify-center gap-1.5 px-5 py-7 text-[10px] text-[var(--mt-muted)]">
        <ShieldCheck className="h-3 w-3" />
        选品中 · 确认货源、规格与售价后再开商品页
      </p>
    </main>
  );
}

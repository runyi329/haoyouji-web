/**
 * 奢贝美容院 - 半岛大超炮（MicroUltra，国械注准20253092193）项目介绍页
 * 路由：/beauty/ultrasound-cannon ，分享模式：?share=1
 * 与超玛吉 FLX 长页同一设计体系：石墨黑 + 象牙白 + 浅灰，香槟金点缀
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { TIP_BASE, ULTRA_IMAGES as IMG } from "./ultra-assets";
import { Compare, Eyebrow, FaqItem, Reveal, ThinChevron, useAppleFont } from "./beauty-apple-kit";

/** 聚焦超声皮肤截面示意：表皮 / 真皮 / 皮下脂肪 / SMAS / 肌肉 */
function LayerSvg({ step, depth = "4.5" }: { step: 1 | 2 | 3; depth?: string }) {
  const smasY = 100;
  return (
    <svg viewBox="0 0 260 156" className="h-auto w-full" aria-hidden="true">
      <rect x="6" y="14" width="196" height="12" rx="3" className="fill-stone-100 stroke-stone-200" />
      <rect x="6" y="26" width="196" height="32" rx="3" className="fill-stone-200/70 stroke-stone-200" />
      <rect x="6" y="58" width="196" height="38" rx="3" className="fill-amber-100/50 stroke-stone-200" />
      <rect x={6} y={smasY - 4} width="196" height="8" rx="2" className="fill-sky-200/70 stroke-sky-300/60" />
      <rect x="6" y="104" width="196" height="44" rx="3" className="fill-stone-100 stroke-stone-200" />
      <text x="210" y="23" className="fill-stone-400 text-[9px]">表皮</text>
      <text x="210" y="45" className="fill-stone-500 text-[9px]">真皮</text>
      <text x="210" y="80" className="fill-stone-500 text-[9px]">皮下脂肪</text>
      <text x="210" y="103" className="fill-sky-600 text-[9px]">SMAS</text>
      <text x="210" y="128" className="fill-stone-400 text-[9px]">肌肉</text>

      {/* 治疗头贴近皮肤 */}
      <rect x="92" y="0" width="36" height="12" rx="2" className="fill-stone-800" />

      {step === 1 && (
        <g className="stroke-amber-600/70" strokeWidth="1" fill="none" strokeLinecap="round">
          <path d="M110 12 L100 94" />
          <path d="M110 12 L120 94" />
          <path d="M110 12 L106 94" />
          <path d="M110 12 L114 94" />
          <circle cx="110" cy={smasY} r="6" className="fill-amber-500/50" stroke="none" />
        </g>
      )}

      {step === 2 && (
        <>
          <circle cx="104" cy={smasY} r="5" className="fill-amber-600" />
          <circle cx="116" cy={smasY} r="5" className="fill-amber-600" />
          <path d={`M84 ${smasY} H95 M74 ${smasY} l6 -3 v6 z`} className="stroke-stone-900" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M136 ${smasY} H125 M146 ${smasY} l-6 -3 v6 z`} className="stroke-stone-900" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {step === 3 &&
        [34, 42, 50, 68, 76, 84].map(y => (
          <path
            key={y}
            d={`M14 ${y} q 11 -3 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0`}
            className="stroke-amber-700"
            strokeWidth="0.9"
            fill="none"
          />
        ))}

      {step === 3 && <path d="M14 136 q 16 4 32 0 t 32 0 t 32 0 t 32 0 t 32 0 t 32 0" className="stroke-stone-400" strokeWidth="1" fill="none" />}

      <text x="196" y="12" textAnchor="end" className="fill-stone-400 text-[8px]">{depth} mm</text>
    </svg>
  );
}

const CONCERNS = [
  { t: "中下面部松弛", d: "面中部组织逐渐下移，轮廓不如以往" },
  { t: "口角囊袋", d: "口角外侧皮肤堆积，轮廓线不够清晰" },
  { t: "下颌缘模糊", d: "下颌线逐渐失去清晰度" },
  { t: "颏下与颈部", d: "颈颏角不明显，颈部皮肤松弛" },
];

const STEPS: { n: number; en: string; title: string; text: string }[] = [
  { n: 1, en: "FOCUS", title: "精准聚焦", text: "换能器将超声波聚焦于皮下特定深度，周围组织不受影响。" },
  { n: 2, en: "CONTRACT", title: "热凝固点", text: "焦点处形成约 65°C 的热凝固点，胶原纤维即刻收缩。" },
  { n: 3, en: "REGENERATE", title: "胶原新生", text: "热效应激活成纤维细胞，促进 I 型与 III 型胶原持续新生。" },
];

const RESULTS = [
  { t: "更清晰", d: "下颌缘线条逐步显现" },
  { t: "更紧实", d: "SMAS 筋膜层得到加固" },
  { t: "更匀称", d: "面颈部轮廓趋于流畅" },
];

/** 五大治疗头轮播（官方产品图抠图，顺序与官网一致：D2.0 · D3.0 · D4.5 · M3.0 · M4.5） */
const TIP_ITEMS = [
  { name: "炮头 D2.0", en: "DOT 2.0", depth: "2.0 mm", layer: "真皮层", use: "胶原新生", src: `${TIP_BASE}/tip-d20-c.webp` },
  { name: "炮头 D3.0", en: "DOT 3.0", depth: "3.0 mm", layer: "浅脂肪层", use: "改善肿泡感", src: `${TIP_BASE}/tip-d30-c.webp` },
  { name: "炮头 D4.5", en: "DOT 4.5", depth: "4.5 mm", layer: "SMAS 筋膜层", use: "大面积加固", src: `${TIP_BASE}/tip-d45-c.webp` },
  { name: "刀头 M3.0", en: "BLADE 3.0", depth: "3.0 mm", layer: "浅脂肪层", use: "轮廓压实", src: `${TIP_BASE}/tip-m30-c.webp` },
  { name: "刀头 M4.5", en: "BLADE 4.5", depth: "4.5 mm", layer: "SMAS 筋膜层", use: "深层提拉", src: `${TIP_BASE}/tip-m45-c.webp` },
];
const TIP_CARD_W = 220;
const TIP_GAP = 10;

/** 齿轮式排布：中心放大，相邻两侧缩小并向中心收拢，露出完整的小号产品 */
function tipGearStyle(d: number) {
  const a = Math.abs(d);
  if (a === 0) return { transform: "translateX(0px) scale(1)", opacity: 1, transformOrigin: "center center", zIndex: 2 };
  const s = a === 1 ? 0.55 : 0.42;
  const tx = (a === 1 ? 20 : 44) * (d > 0 ? -1 : 1);
  return {
    transform: `translateX(${tx}px) scale(${s})`,
    opacity: a === 1 ? 0.58 : 0.2,
    transformOrigin: d > 0 ? "left center" : "right center",
    zIndex: 1,
  };
}

function TipCarousel() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const step = TIP_CARD_W + TIP_GAP;

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const i = Math.round(el.scrollLeft / step);
        setActive(Math.max(0, Math.min(TIP_ITEMS.length - 1, i)));
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [step]);

  const goTo = (i: number) => trackRef.current?.scrollTo({ left: i * step, behavior: "smooth" });

  return (
    <div className="mt-2">
      <div
        ref={trackRef}
        className="flex snap-x snap-mandatory gap-[10px] overflow-x-auto px-[calc((100vw-220px)/2)] py-8 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TIP_ITEMS.map((t, i) => (
          <figure
            key={t.name}
            onClick={() => i !== active && goTo(i)}
            className="w-[220px] shrink-0 snap-center text-center"
          >
            <div
              className="relative flex aspect-square items-center justify-center transition-[transform,opacity] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={tipGearStyle(i - active)}
            >
              <img
                src={t.src}
                alt={t.name}
                loading="lazy"
                draggable={false}
                className="h-full w-full select-none object-contain drop-shadow-[0_22px_26px_rgba(23,19,15,0.14)]"
              />
            </div>
            <figcaption className={`mt-2 transition-opacity duration-[480ms] ${i === active ? "opacity-100" : "opacity-0"}`}>
              <p className="text-[10px] tracking-[0.26em] text-amber-700/90">{t.en}</p>
              <p className="mt-1 text-[19px] font-semibold tracking-[-0.01em] text-stone-900">{t.name}</p>
              <p className="mt-1.5 text-[12px] text-stone-500">
                {t.depth} · {t.layer}
              </p>
              <p className="mt-0.5 text-[12px] text-stone-400">{t.use}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="flex justify-center gap-1.5">
        {TIP_ITEMS.map((t, i) => (
          <button
            key={t.name}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`查看${t.name}`}
            className={`h-1 rounded-full transition-all duration-300 ${i === active ? "w-5 bg-stone-800" : "w-1 bg-stone-300"}`}
          />
        ))}
      </div>
    </div>
  );
}

const WHY = [
  { big: "三类", t: "医疗器械", d: "国械注准 20253092193，国内首台械三非减脂用途聚焦超声皮肤治疗仪" },
  { big: "可见", t: "超声影像", d: "智能超声影像系统，治疗深度直观可见" },
  { big: "82%", t: "有效率", d: "改善面颈部松弛，临床有效率超过 82%（半岛临床数据）" },
  { big: "150+", t: "授权专利", d: "TEET 双点共振 · AI 能控 · 舒感超微脉冲" },
];

const AREAS = [
  { name: "下颌缘", detail: "下颌线 · 面颈交界", dot: "#4338CA", tip: "刀头 M4.5 · 炮头 D4.5" },
  { name: "口角 · 面颊", detail: "口角囊袋 · 面中部松弛", dot: "#3B82F6", tip: "刀头 M3.0 · 炮头 D3.0" },
  { name: "颏下", detail: "颏下皮肤松弛 · 双下巴轮廓", dot: "#4338CA", tip: "刀头 M4.5 · 炮头 D4.5" },
  { name: "颈部", detail: "颈部松弛 · 颈部轮廓", dot: "#3B82F6", tip: "炮头 D3.0 · 刀头 M3.0" },
  { name: "真皮层", detail: "皮肤弹性 · 细纹", dot: "#38BDF8", tip: "炮头 D2.0" },
];

const DEPTH = [
  { depth: "4.5", name: "深层提拉", layer: "SMAS 筋膜层", tip: "刀头 M4.5 · 炮头 D4.5", fit: "松弛下垂 · 轮廓下移", tag: "核心" },
  { depth: "3.0", name: "轮廓压实", layer: "浅脂肪层", tip: "刀头 M3.0 · 炮头 D3.0", fit: "口角囊袋 · 肿泡感", tag: "塑形" },
  { depth: "2.0", name: "浅层紧致", layer: "真皮层", tip: "炮头 D2.0", fit: "细纹 · 皮肤弹性下降", tag: "紧致" },
];

const TIMELINE = [
  { time: "治疗当天", t: "无需敷麻药", d: "单发输出约 0.9 秒，治疗结束后即可恢复日常。" },
  { time: "1 个月", t: "轮廓变化", d: "深层组织收紧，下颌缘与口角轮廓逐步显现。" },
  { time: "2–3 个月", t: "效果稳定", d: "新胶原持续生成，效果趋于稳定。" },
  { time: "定期", t: "保养间隔", d: "复治间隔由医生根据皮肤状态评估。" },
];

const GUARANTEE = [
  { t: "机构", d: "在医疗机构内使用" },
  { t: "医师", d: "由具备资质的专业医师操作" },
  { t: "设备", d: "注册证号国械注准 20253092193，可在国家药监局官网查询" },
  { t: "治疗前测量", d: "以皮肤超声测量皮下组织，确定适合的治疗深度" },
];

const FAQ = [
  { q: "治疗过程是否会感到疼痛？", a: "通常无需敷麻药。治疗时有轻微酸胀与温热感，贴近骨骼的部位可能略明显，医生会按耐受度调整能量。" },
  { q: "治疗是否影响日常工作？", a: "不影响。治疗当日即可恢复日常作息，个别部位可能有轻微泛红，通常数日内消退。" },
  { q: "多久能看到效果？", a: "1 个月起轮廓变化逐步显现，2 至 3 个月效果趋于稳定。" },
  { q: "治疗头是否一次性使用？", a: "半岛大超炮治疗头非一次性。出厂设定额定总发数，发数耗尽即失效；机构执行一客一消毒。" },
  { q: "治疗后需要怎样护理？", a: "加强保湿与防晒；一周内避免汗蒸、泡温泉等高温环境。" },
  { q: "与超玛吉 FLX 如何选择？", a: "两者作用于不同层次：超玛吉 FLX 侧重真皮深层收紧，半岛大超炮侧重 SMAS 筋膜层提拉。是否联合、间隔多久，由医生面诊评估。" },
];

function SectionTitle({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <Reveal>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">{title}</h2>
      {sub && <p className="mt-1.5 text-[12px] leading-relaxed text-stone-500">{sub}</p>}
    </Reveal>
  );
}

function Wrap({ children }: { children: ReactNode }) {
  return (
    <section className="relative z-10 mt-16 pt-12">
      <div className="mx-6 border-t border-stone-200 pt-12">{children}</div>
    </section>
  );
}

export default function BeautyUltrasoundCannon() {
  const isShare = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("share") === "1";
  useAppleFont();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  async function handleShare() {
    const url = `${window.location.origin}/beauty/ultrasound-cannon?share=1`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "半岛大超炮｜项目介绍", url });
        return;
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("链接已复制，可发送给好友");
    } catch {
      window.prompt("复制链接发送给好友", url);
    }
  }

  return (
    <div className="font-apple relative min-h-screen overflow-x-hidden bg-stone-50 text-stone-900">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[142vh] bg-gradient-to-b from-stone-950 via-stone-950 via-[70%] to-stone-50" />

      {!isShare && (
        <button
          onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/beauty"))}
          className="fixed left-4 top-4 z-40 flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-md active:scale-90 transition-transform"
          aria-label="返回"
        >
          <ThinChevron dir="left" className="h-5 w-5" />
        </button>
      )}

      {/* 首屏 */}
      {/* 高度用 svh：iPhone Safari 地址栏展开时整机轮子不被遮挡；不支持时回退 100vh */}
      <section className="relative z-10 flex h-[100vh] flex-col overflow-hidden" style={{ height: "100svh" }}>
        <div className="relative z-10 px-6 pt-16">
          <Reveal>
            <div className="inline-flex items-center gap-2 text-[10px] tracking-wider text-stone-400">
              <span className="h-px w-4 bg-amber-500/80" />
              国家三类医疗器械 · 国械注准20253092193
            </div>
            <p className="mt-6 text-[10px] font-medium tracking-[0.32em] text-amber-500">MICROULTRA · 聚焦超声提拉</p>
            <h1 className="mt-2.5 text-[34px] font-semibold leading-tight tracking-[-0.01em] text-white">半岛大超炮</h1>
            <p className="mt-3 text-[14px] text-stone-300">聚焦超声作用于皮下组织，直达 SMAS 筋膜层。</p>
          </Reveal>
          <Reveal delay={160}>
            <div className="mt-8 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-4">
              {[
                { n: "4.5 mm", l: "作用深度" },
                { n: "65°C", l: "焦点温度" },
                { n: "0.9 秒", l: "单发输出" },
              ].map(it => (
                <div key={it.l} className="px-3 text-center first:pl-0 last:pr-0">
                  <p className="text-[19px] font-semibold tracking-wide text-white">{it.n}</p>
                  <p className="mt-1 text-[11px] text-stone-500">{it.l}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
        <div className="relative flex-1">
          <img
            src={IMG.cannonHero}
            alt="半岛大超炮"
            className="absolute inset-0 h-full w-full object-cover object-[50%_42%]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-[112px] flex justify-center text-white/70">
            <ThinChevron dir="down" className="h-4 w-4 animate-bounce" />
          </div>
        </div>
      </section>

      <section className="relative z-10 flex h-[42vh] flex-col items-center justify-end pb-16 text-center">
        <span className="h-px w-8 bg-amber-500" />
        <p className="mt-5 text-[11px] tracking-[0.35em] text-stone-500">由深至浅，重塑面部轮廓</p>
      </section>

      {/* 01 常见困扰 */}
      <section className="relative z-10 px-6 pt-4">
        <SectionTitle eyebrow="CONCERNS · 01" title="中下面部的松弛与下垂" />
        <Reveal delay={100}>
          <div className="mt-6 grid grid-cols-2 border-l border-t border-stone-200">
            {CONCERNS.map((it, i) => (
              <div key={it.t} className="border-b border-r border-stone-200 p-4">
                <span className="block text-right text-[24px] font-light leading-none tracking-tight text-stone-300">0{i + 1}</span>
                <p className="mt-5 text-[14px] font-semibold text-stone-900">{it.t}</p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-stone-500">{it.d}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-[13px] text-stone-500">由深至浅，改善面颈部皮肤松弛</p>
        </Reveal>
      </section>

      {/* 02 效果 */}
      <section className="relative z-10 mt-14 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <SectionTitle eyebrow="RESULTS · 02" title="更清晰的下颌线，更紧致的轮廓。" sub="左右拖动查看治疗前后对比" />
        </div>
        <div className="mt-5 space-y-3">
          <Reveal>
            <Compare before={IMG.cannonBefore} after={IMG.cannonAfter} imgClassName="scale-[1.25] origin-[50%_78%]" className="aspect-[3/4] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">下颌缘线条更清晰，颈颏轮廓更分明</p>
          </Reveal>
          <Reveal>
            <Compare before={IMG.cannonBefore} after={IMG.cannonAfter} imgClassName="scale-[1.6] origin-[50%_66%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">口角与面颊更紧实，轮廓趋于流畅</p>
          </Reveal>
        </div>
        <p className="mt-1 px-6 text-center text-[10px] tracking-wide text-stone-400">示意图 · 效果因人而异，具体以医生面诊评估为准</p>

        <Reveal>
          <div className="mx-6 mt-8 grid grid-cols-3 divide-x divide-stone-300/70 border-t border-stone-300/70 pt-6">
            {RESULTS.map(it => (
              <div key={it.t} className="px-2 text-center first:pl-0 last:pr-0">
                <p className="text-[14px] font-semibold text-stone-900">{it.t}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">{it.d}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* 03 原理 */}
      <section className="relative z-10 px-6 pt-14">
        <SectionTitle eyebrow="PRINCIPLE · 03" title="三步，了解工作原理" sub="超声能量聚焦于皮下特定深度，由深至浅作用于组织。" />
        <div className="relative mt-8">
          <div className="absolute bottom-8 left-[17px] top-8 w-px bg-stone-300" />
          <div className="space-y-10">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 120}>
                <div className="flex items-start gap-4">
                  <div className="relative z-10 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-stone-300 bg-stone-50 text-[13px] font-semibold text-stone-700">
                    {s.n}
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-medium tracking-[0.28em] text-amber-700">STEP {s.n} · {s.en}</p>
                    <p className="mt-1 text-[17px] font-semibold text-stone-900">{s.title}</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-stone-500">{s.text}</p>
                    <div className="mt-4 rounded-xl bg-white p-4 shadow-[0_1px_0_rgba(0,0,0,0.04)] ring-1 ring-stone-200/70">
                      <LayerSvg step={s.n as 1 | 2 | 3} />
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
        <Reveal>
          <div className="mt-10 grid grid-cols-2 divide-x divide-stone-200 border-y border-stone-200 py-5">
            <div className="pr-4">
              <p className="text-[17px] font-semibold tracking-wide text-stone-900">10 W</p>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">超能输出矩阵，最高输出功率</p>
            </div>
            <div className="pl-4">
              <p className="text-[17px] font-semibold tracking-wide text-stone-900">35 发/秒</p>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">TEET 双点共振，能量覆盖更均匀细密</p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 04 设备 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>DEVICE · 04</Eyebrow>
          </Reveal>
        </div>

        <div className="mt-8 bg-gradient-to-b from-stone-50 via-[#f2f2f4] via-18% to-[#f2f2f4] pb-4">
          <Reveal delay={60}>
            <div className="pt-4">
              <img src={IMG.cannonSystem} alt="半岛大超炮 MicroUltra" loading="lazy" className="h-[340px] w-full object-contain" />
            </div>
            <div className="mx-6">
              <h2 className="text-[30px] font-semibold tracking-[-0.02em] text-stone-900">MICROULTRA</h2>
              <p className="mt-1.5 text-[11px] tracking-[0.3em] text-amber-700/90">聚焦超声皮肤治疗仪 · 半岛大超炮</p>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <div className="mx-6 mt-6 grid grid-cols-3 divide-x divide-stone-200 border-y border-stone-200 py-4 text-center">
              {[
                ["智能超声影像", "深度可视"],
                ["AI 能控", "能量稳定"],
                ["舒感超微脉冲", "提升舒适度"],
              ].map(([k, v]) => (
                <div key={k} className="px-1">
                  <p className="text-[13px] font-semibold tracking-wide text-stone-900">{k}</p>
                  <p className="mt-1 text-[11px] text-stone-500">{v}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delay={140}>
            <div className="mx-6 mt-8 flex items-baseline justify-between">
              <div>
                <p className="text-[10px] tracking-[0.24em] text-stone-400">TREATMENT TIPS</p>
                <p className="mt-1 text-[16px] font-semibold text-stone-900">五大治疗头</p>
              </div>
              <p className="text-[10px] tracking-wide text-stone-400">左右滑动</p>
            </div>
          </Reveal>
          <Reveal delay={170}>
            <TipCarousel />
          </Reveal>
          <p className="mx-6 text-right text-[10px] text-stone-300">图片为半岛医疗官方产品图</p>
        </div>
        <div className="h-20 bg-gradient-to-b from-[#f2f2f4] to-stone-50" />
      </section>

      {/* 05 为什么选 */}
      <Wrap>
        <SectionTitle eyebrow="WHY MICROULTRA · 05" title="更清晰，更深层。" />
        <Reveal delay={80}>
          <div className="mt-8 grid grid-cols-2 border-l border-t border-stone-200">
            {WHY.map(it => (
              <div key={it.t} className="border-b border-r border-stone-200 p-4">
                <p className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-stone-900">{it.big}</p>
                <p className="mt-2.5 text-[13px] font-medium text-stone-800">{it.t}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{it.d}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </Wrap>

      {/* 06 部位 */}
      <Wrap>
        <SectionTitle eyebrow="AREAS · 06" title="适用的治疗部位" />
        <Reveal delay={80}>
          <div className="mt-6 border-t border-stone-200">
            {AREAS.map(a => (
              <div key={a.name} className="flex items-end justify-between gap-4 border-b border-stone-200 py-4">
                <div>
                  <p className="text-[16px] font-semibold tracking-[-0.01em] text-stone-900">{a.name}</p>
                  <p className="mt-1 text-[12px] text-stone-500">{a.detail}</p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-1.5 pb-0.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: a.dot }} />
                  <span className="text-[11px] text-stone-500">{a.tip}</span>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </Wrap>

      {/* 07 分层方案 */}
      <Wrap>
        <SectionTitle eyebrow="DEPTH · 07" title="分层方案" sub="治疗前以皮肤超声测量皮下组织，确定适合的治疗深度" />
        <Reveal delay={80}>
          <div className="mt-6">
            <div className="grid grid-cols-[76px_1fr_88px] border-b border-stone-300 pb-2.5 text-[10px] tracking-[0.18em] text-stone-400">
              <span>深度</span>
              <span>方案</span>
              <span className="text-right">类型</span>
            </div>
            {DEPTH.map(it => (
              <div key={it.depth} className="grid grid-cols-[76px_1fr_88px] items-start border-b border-stone-200 py-4">
                <div>
                  <p className="text-[22px] font-semibold leading-none tracking-[-0.02em] text-stone-900">
                    {it.depth}
                    <span className="ml-0.5 text-[11px] font-normal text-stone-400">mm</span>
                  </p>
                  <p className="mt-1 text-[10px] text-stone-400">{it.tag}</p>
                </div>
                <div>
                  <p className="text-[14px] font-medium text-stone-900">{it.name}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-stone-500">{it.layer} · {it.fit}</p>
                </div>
                <p className="pt-0.5 text-right text-[11px] leading-relaxed text-stone-500">{it.tip}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </Wrap>

      {/* 08 时间线 */}
      <section className="relative z-10 mt-16 bg-gradient-to-b from-stone-50 via-stone-950 via-30% to-stone-950 pb-20 pt-20 text-white">
        <div className="px-6">
          <Reveal>
            <Eyebrow>TIMELINE · 08</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em]">效果，随时间显现</h2>
          </Reveal>
          <div className="mt-10">
            {TIMELINE.map((t, i) => (
              <Reveal key={t.time} delay={i * 60}>
                <div className="grid grid-cols-[92px_1fr] gap-5 border-t border-white/10 py-6">
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-amber-500">{t.time}</p>
                  <div>
                    <p className="text-[15px] font-medium">{t.t}</p>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-stone-400">{t.d}</p>
                  </div>
                </div>
              </Reveal>
            ))}
            <div className="border-t border-white/10" />
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-b from-transparent to-stone-50" />
      </section>

      {/* 09 可查证 */}
      <Wrap>
        <SectionTitle eyebrow="GUARANTEE · 09" title="每一步，都可查证" />
        <Reveal delay={80}>
          <div className="mt-6 border-t border-stone-200">
            {GUARANTEE.map((g, i) => (
              <div key={g.t} className="grid grid-cols-[72px_1fr] items-baseline gap-4 border-b border-stone-200 py-4">
                <span className="text-[10px] tracking-[0.18em] text-stone-400">0{i + 1}</span>
                <div>
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-stone-900">{g.t}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-stone-500">{g.d}</p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </Wrap>

      {/* 10 对比 */}
      <Wrap>
        <SectionTitle eyebrow="COMPARE · 10" title="肤质紧致，还是结构提拉" />
        <Reveal delay={80}>
          <div className="mt-8 grid grid-cols-2 gap-px bg-stone-200">
            <div className="bg-white p-4">
              <p className="text-[10px] tracking-[0.2em] text-amber-700/90">THERMAGE</p>
              <p className="mt-1.5 text-[16px] font-semibold tracking-[-0.01em] text-stone-900">超玛吉 FLX</p>
              <div className="mt-4 border-t border-stone-200 pt-3">
                <p className="text-[11px] text-stone-400">作用层次</p>
                <p className="mt-0.5 text-[12px] text-stone-700">真皮深层</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">主打</p>
                <p className="mt-0.5 text-[12px] text-stone-700">收紧 · 肤质紧致</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">适合</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-900">皮肤松弛、有细纹</p>
              </div>
            </div>
            <div className="bg-white p-4">
              <p className="text-[10px] tracking-[0.2em] text-stone-400">MICROULTRA</p>
              <p className="mt-1.5 text-[16px] font-semibold tracking-[-0.01em] text-stone-900">半岛大超炮</p>
              <div className="mt-4 border-t border-stone-200 pt-3">
                <p className="text-[11px] text-stone-400">作用层次</p>
                <p className="mt-0.5 text-[12px] text-stone-700">SMAS 筋膜层</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">主打</p>
                <p className="mt-0.5 text-[12px] text-stone-700">提拉 · 轮廓重塑</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">适合</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-900">组织下垂、轮廓下移</p>
              </div>
            </div>
          </div>
          <p className="mt-4 text-center text-[12px] leading-relaxed text-stone-500">联合应用，由浅至深实现全层抗衰。具体方案由医生面诊后确定</p>
        </Reveal>
      </Wrap>

      {/* 11 FAQ */}
      <Wrap>
        <SectionTitle eyebrow="FAQ · 11" title="常见问题" />
        <Reveal delay={80}>
          <div className="mt-4 border-t border-stone-200">
            {FAQ.map(f => (
              <FaqItem key={f.q} q={f.q} a={f.a} />
            ))}
          </div>
        </Reveal>
      </Wrap>

      {/* 收尾 */}
      <section className="relative z-10 mt-16 bg-gradient-to-b from-stone-50 via-stone-950 via-45% to-stone-950 px-6 pb-32 pt-28 text-center text-white">
        <Reveal>
          <span className="mx-auto block h-px w-8 bg-amber-500" />
          <h2 className="mt-6 text-[26px] font-semibold tracking-[-0.01em]">从一次面诊开始。</h2>
          <p className="mt-3 text-[13px] text-stone-400">治疗深度与方案，由医生面诊评估确定</p>
          <p className="mt-20 text-[10px] tracking-wide text-stone-600">本页面内容仅供产品介绍，具体治疗方案及效果因人而异</p>
        </Reveal>
      </section>

      {/* 底部操作条：仅分享 */}
      <div className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-stone-950 via-stone-950/85 to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-8">
        <div className="flex justify-center">
          <button
            onClick={handleShare}
            className="flex h-11 w-full max-w-[200px] items-center justify-center gap-1.5 rounded-full border border-white/30 bg-white/5 text-[14px] tracking-wider text-white backdrop-blur-sm active:scale-[0.98] transition-transform"
          >
            分享
          </button>
        </div>
      </div>
    </div>
  );
}

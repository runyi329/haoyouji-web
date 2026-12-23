/**
 * 奢贝美容院 - 超玛吉 FLX（Thermage FLX）项目介绍页（移动端无缝长页，医疗机构产品介绍风格）
 * 路由：/beauty/thermage ，分享模式：?share=1（隐藏返回按钮）
 * 配色：石墨黑 + 象牙白 + 浅灰，香槟金点缀
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { THERMAGE_IMAGES as IMG } from "./thermage-assets";

/** 滚动进入视口后淡入上移 */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      entries => {
        entries.forEach(e => {
          if (e.isIntersecting) {
            setShown(true);
            io.disconnect();
          }
        });
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, shown };
}

function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const { ref, shown } = useReveal<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${shown ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"} ${className}`}
    >
      {children}
    </div>
  );
}

/** 章节小标签：金色细字 */
function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="h-px w-6 bg-amber-600/70" />
      <span className="text-[10px] font-medium tracking-[0.28em] text-amber-700">{children}</span>
    </div>
  );
}

/** 可拖动的治疗前后对比图，上下边缘渐隐融入页面 */
function Compare({
  before,
  after,
  imgClassName = "",
  className = "",
}: {
  before: string;
  after: string;
  imgClassName?: string;
  className?: string;
}) {
  const [x, setX] = useState(50);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const update = (clientX: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const p = ((clientX - r.left) / r.width) * 100;
    setX(Math.min(97, Math.max(3, p)));
  };

  return (
    <div
      ref={boxRef}
      className={`relative overflow-hidden select-none touch-pan-y rounded-xl bg-stone-200 [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)] ${className}`}
      onPointerDown={e => {
        dragging.current = true;
        update(e.clientX);
      }}
      onPointerMove={e => {
        if (dragging.current) update(e.clientX);
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <img src={after} alt="治疗后 3 个月" draggable={false} loading="lazy" className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`} />
      <img
        src={before}
        alt="治疗前"
        draggable={false}
        loading="lazy"
        className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`}
        style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}
      />
      <div className="absolute inset-y-0 w-[1.5px] -translate-x-1/2 bg-white shadow-[0_0_10px_rgba(0,0,0,0.35)]" style={{ left: `${x}%` }} />
      <div
        className="absolute top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-md"
        style={{ left: `${x}%` }}
      >
        <ThinCompareHandle className="h-2.5 w-4 text-stone-800" />
      </div>
      <span className="absolute left-3 top-3 rounded-[4px] bg-stone-950/75 px-2 py-1 text-[10px] tracking-wider text-white backdrop-blur-sm">BEFORE · 治疗前</span>
      <span className="absolute right-3 top-3 rounded-[4px] bg-white/90 px-2 py-1 text-[10px] tracking-wider text-stone-900 backdrop-blur-sm">AFTER · 治疗后 3 个月</span>
    </div>
  );
}

/** 原理三步的皮肤截面示意图：表皮 / 真皮 / 皮下 */
function SkinLayerSvg({ step }: { step: 1 | 2 | 3 }) {
  const fiberY = [60, 74, 88, 102];
  return (
    <svg viewBox="0 0 260 156" className="h-auto w-full" aria-hidden="true">
      <rect x="6" y="18" width="210" height="26" rx="4" className="fill-stone-100 stroke-stone-200" />
      <rect x="6" y="44" width="210" height="66" rx="4" className="fill-stone-200/70 stroke-stone-200" />
      <rect x="6" y="110" width="210" height="30" rx="4" className="fill-stone-100 stroke-stone-200" />
      <text x="220" y="35" className="fill-stone-400 text-[9px]">表皮</text>
      <text x="220" y="80" className="fill-stone-500 text-[9px]">真皮</text>
      <text x="220" y="128" className="fill-stone-400 text-[9px]">皮下</text>

      {step !== 3 &&
        fiberY.map(y => (
          <path
            key={y}
            d={`M14 ${y} q 11 ${step === 2 ? -3 : -6} 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0 t 22 0`}
            className={step === 2 ? "stroke-stone-600" : "stroke-stone-400"}
            strokeWidth="1.3"
            fill="none"
          />
        ))}

      {step === 1 && (
        <>
          <circle cx="110" cy="78" r="42" className="fill-amber-500/15" />
          <circle cx="110" cy="78" r="26" className="fill-amber-500/25" />
          <circle cx="110" cy="78" r="10" className="fill-amber-600/60" />
        </>
      )}

      {step === 2 && (
        <g className="stroke-stone-900" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M88 77 H101 M98 72 l 5 5 -5 5" />
          <path d="M132 77 H119 M122 72 l -5 5 5 5" />
        </g>
      )}

      {step === 3 &&
        [50, 59, 68, 77, 86, 95, 104].map(y => (
          <path
            key={y}
            d={`M18 ${y} q 14 -5 28 0 t 28 0 t 28 0 t 28 0 t 28 0 t 28 0 t 28 0`}
            className="stroke-amber-700"
            strokeWidth="1"
            fill="none"
          />
        ))}
    </svg>
  );
}

/** 自绘细线线性图标：与苹果宣传排版一致的简洁线条，不使用通用图标库 */
function ThinChevron({ dir = "left", className = "" }: { dir?: "left" | "down"; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" className={className} aria-hidden="true">
      {dir === "left" ? (
        <path d="M7.5 1.5L3 6l4.5 4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M1.5 4.5L6 9l4.5-4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function ThinCompareHandle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 10" fill="none" className={className} aria-hidden="true">
      <path d="M5.5 1L1.5 5l4 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.5 1l4 4-4 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const CONCERNS = [
  { t: "皮肤松弛", d: "面部轮廓不如以往紧实" },
  { t: "细纹", d: "眼周、口角等部位的细纹逐渐明显" },
  { t: "轮廓模糊", d: "下颌线逐渐变得不够清晰" },
  { t: "恢复期顾虑", d: "希望改善紧致度，同时不影响日常作息" },
];

const STEPS: { n: number; en: string; title: string; text: string }[] = [
  { n: 1, en: "HEAT", title: "精准加热", text: "单极射频作用于真皮深层，表皮同步冷却。" },
  { n: 2, en: "CONTRACT", title: "胶原收紧", text: "受热的胶原纤维即刻收缩，带来即时的紧致感。" },
  { n: 3, en: "REGENERATE", title: "持续新生", text: "皮肤随之启动修复，2 至 3 个月内生成新的胶原。" },
];

const RESULTS = [
  { t: "更紧致", d: "胶原纤维即刻收缩，治疗后即有收紧感" },
  { t: "更饱满", d: "治疗后 2 至 3 个月，新胶原持续生成" },
  { t: "更平滑", d: "细纹逐渐减淡，肤质更显细腻" },
];

const TIPS = [
  { name: "面部治疗头", en: "TOTAL TIP 4.0", dot: "#EC4899", area: "4.0 cm²", shots: "600 / 900 发", use: "全脸、下颌、颈部" },
  { name: "精细治疗头", en: "TOTAL TIP 3.0", dot: "#3B82F6", area: "3.0 cm²", shots: "900 / 1200 发", use: "局部精细部位" },
  { name: "眼部治疗头", en: "EYE TIP 0.25", dot: "#22C55E", area: "0.25 cm²", shots: "450 发", use: "上下眼睑、眼周" },
  { name: "身体治疗头", en: "BODY TIP 16.0", dot: "#F59E0B", area: "16.0 cm²", shots: "1200 发", use: "腹部、手臂、大腿" },
];

const WHY = [
  { big: "+33%", t: "治疗面积", d: "相较上一代，单次可覆盖更大面积" },
  { big: "−25%", t: "治疗时间", d: "全脸治疗约 1 小时，可在午休时间完成" },
  { big: "AccuREP", t: "智能能量校准", d: "每一发均根据皮肤状态实时调节能量" },
  { big: "三类", t: "医疗器械", d: "国械注进 20243090033" },
];

const AREAS = [
  { name: "眼周", detail: "眼周细纹 · 上眼睑松弛", dot: "#22C55E", tip: "眼部治疗头" },
  { name: "额头 · 法令纹", detail: "抬头纹 · 法令纹 · 口角纹", dot: "#EC4899", tip: "面部治疗头" },
  { name: "下颌 · 颈部", detail: "下颌缘 · 颈部横纹", dot: "#EC4899", tip: "面部治疗头" },
  { name: "手臂", detail: "上臂皮肤松弛", dot: "#F59E0B", tip: "身体治疗头" },
  { name: "腹部", detail: "腹部皮肤松弛 · 妊娠纹", dot: "#F59E0B", tip: "身体治疗头" },
];

const PROTOCOL = [
  { shots: "600", name: "面部", tip: "面部", fit: "首次治疗，整体改善面部紧致度", tag: "基础" },
  { shots: "900", name: "面部及颈部", tip: "面部", fit: "面部与颈部同步治疗", tag: "推荐" },
  { shots: "450", name: "眼周专项", tip: "眼部", fit: "眼周细纹、上眼睑松弛", tag: "可叠加" },
  { shots: "1200", name: "身体部位", tip: "身体", fit: "腹部、手臂等大面积部位", tag: "身体" },
];

const TIMELINE = [
  { time: "当天", t: "治疗", d: "当面拆封治疗头，本人扫码激活。治疗约 1 小时。" },
  { time: "当晚", t: "恢复日常", d: "可正常护肤与作息，少数人会有轻微泛红。" },
  { time: "2–3 个月", t: "效果显现", d: "新胶原持续生成，紧致感逐渐明显。" },
  { time: "每年 1 次", t: "常规保养", d: "单次效果通常可维持约一年。" },
];

const GUARANTEE = [
  { t: "机构", d: "索塔官方授权的医疗机构" },
  { t: "医师", d: "由索塔认证医师操作" },
  { t: "设备", d: "机身信息可在现场核对" },
  { t: "治疗头", d: "当面拆封 · 本人扫码激活 · 一次性使用" },
];

const FAQ = [
  { q: "治疗过程是否会感到疼痛？", a: "治疗时会感到温热。第五代配备冷媒降温与振动舒缓，医生会根据你的反馈调节能量。" },
  { q: "治疗是否影响日常工作？", a: "不会。当天即可正常护肤与工作。少数人会有轻微泛红，通常在一两天内消退。" },
  { q: "多久能看到效果？", a: "治疗后即有收紧感；2 至 3 个月后，新胶原持续生成，效果逐渐明显。" },
  { q: "效果能维持多久？", a: "单次效果通常可维持约一年，可作为每年的常规保养。" },
  { q: "哪些人适合？", a: "面部皮肤松弛、有细纹的人群，可先经医生面诊评估。体内有心脏起搏器等电子植入物的人群不适用。" },
  { q: "为什么治疗头必须一次性使用？", a: "正品治疗头内置发数芯片，激活后仅限本次治疗使用，发数用尽即锁定。" },
];


/** 常见疑问：自绘 + 号展开，无通用图标 */
function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-stone-200">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center justify-between gap-4 py-4 text-left"
        aria-expanded={open}
      >
        <span className="text-[14px] font-medium text-stone-900">{q}</span>
        <svg
          viewBox="0 0 12 12"
          className={`h-3 w-3 flex-shrink-0 text-stone-400 transition-transform duration-300 ${open ? "rotate-45" : ""}`}
          fill="none"
          aria-hidden="true"
        >
          <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <p className={`pb-4 text-[13px] leading-relaxed text-stone-500 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}>{a}</p>
        </div>
      </div>
    </div>
  );
}

export default function BeautyThermage() {
  const isShare = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("share") === "1";

  useEffect(() => {
    window.scrollTo(0, 0);
    // 加载 MiSans（小米官方字体 CDN，按 unicode-range 分片按需下载）
    const href = "https://font.sec.miui.com/font/css?family=MiSans:400,500,600,700:Chinese_Simplify,Latin&display=swap";
    if (!document.querySelector(`link[data-misans]`)) {
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = href;
      l.setAttribute("data-misans", "1");
      document.head.appendChild(l);
    }
  }, []);

  async function handleShare() {
    const url = `${window.location.origin}/beauty/thermage?share=1`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "超玛吉 FLX｜项目介绍", url });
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
      {/* 全页连续背景：石墨黑 → 象牙白 → 石墨黑 */}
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
      <section className="relative z-10 flex h-screen flex-col overflow-hidden">
        <div className="relative z-10 px-6 pt-16">
          <Reveal>
            <div className="inline-flex items-center gap-2 text-[10px] tracking-wider text-stone-400">
              <span className="h-px w-4 bg-amber-500/80" />
              国家三类医疗器械 · 国械注进20243090033
            </div>
            <p className="mt-6 text-[10px] font-medium tracking-[0.32em] text-amber-500">THERMAGE FLX · 射频紧肤</p>
            <h1 className="mt-2.5 text-[34px] font-semibold leading-tight tracking-[-0.01em] text-white">超玛吉 FLX</h1>
            <p className="mt-3 text-[14px] text-stone-300">单极射频作用于真皮深层。一次治疗，约 1 小时。</p>
          </Reveal>
          <Reveal delay={160}>
            <div className="mt-8 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-4">
              {[
                { n: "+33%", l: "治疗面积" },
                { n: "−25%", l: "治疗时间" },
                { n: "约 1 小时", l: "单次时长" },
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
            src={IMG.heroPro}
            alt="Thermage FLX 治疗手柄"
            className="absolute inset-0 h-full w-full object-cover object-[50%_45%] [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_100%)]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-[112px] flex justify-center text-white/70">
            <ThinChevron dir="down" className="h-4 w-4 animate-bounce" />
          </div>
        </div>
      </section>

      {/* 由暗转亮的过渡区 */}
      <section className="relative z-10 flex h-[42vh] flex-col items-center justify-end pb-16 text-center">
        <span className="h-px w-8 bg-amber-500" />
        <p className="mt-5 text-[11px] tracking-[0.35em] text-stone-500">精准的热，抵达真皮深层</p>
      </section>

      {/* 常见困扰 */}
      <section className="relative z-10 px-6 pt-4">
        <Reveal>
          <Eyebrow>CONCERNS · 01</Eyebrow>
          <h2 className="mt-3 text-[22px] font-semibold leading-snug text-stone-900">细纹、松弛与轮廓模糊</h2>
        </Reveal>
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
          <p className="mt-6 text-center text-[13px] text-stone-500">改善紧致度，不一定需要手术</p>
        </Reveal>
      </section>

      {/* 效果对比 */}
      <section className="relative z-10 mt-14 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>RESULTS · 02</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug text-stone-900">更紧致的轮廓，更饱满的状态。</h2>
            <p className="mt-1.5 text-[12px] text-stone-400">左右拖动查看治疗前后对比</p>
          </Reveal>
        </div>
        <div className="mt-5 space-y-3">
          <Reveal>
            <Compare before={IMG.faceBefore} after={IMG.faceAfter} imgClassName="scale-[1.85] origin-[44%_30%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">眼周细纹变浅，眼周线条更柔和</p>
          </Reveal>
          <Reveal>
            <Compare before={IMG.faceBefore} after={IMG.faceAfter} imgClassName="scale-[1.6] origin-[48%_64%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">口角与法令纹区域更平滑</p>
          </Reveal>
          <Reveal>
            <Compare before={IMG.profileBefore} after={IMG.profileAfter} imgClassName="scale-[1.5] origin-[30%_55%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">下颌线更清晰，侧面轮廓更分明</p>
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

      {/* 作用原理 */}
      <section className="relative z-10 px-6 pt-14">
        <Reveal>
          <Eyebrow>PRINCIPLE · 03</Eyebrow>
          <h2 className="mt-3 text-[22px] font-semibold leading-snug text-stone-900">三步，了解工作原理</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-stone-500">热量作用于真皮深层，表皮同步冷却。</p>
        </Reveal>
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
                      <SkinLayerSvg step={s.n as 1 | 2 | 3} />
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
              <p className="text-[17px] font-semibold tracking-wide text-stone-900">6.78 MHz</p>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">单极射频频率，作用于真皮深层</p>
            </div>
            <div className="pl-4">
              <p className="text-[17px] font-semibold tracking-wide text-stone-900">AccuREP</p>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">智能能量校准，每一发按皮肤状态调节</p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 设备与治疗头（品牌陈列式呈现） */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>DEVICE · 04</Eyebrow>
          </Reveal>
        </div>

        <div className="mt-8 bg-gradient-to-b from-stone-50 via-[#f2f2f4] via-18% to-[#f2f2f4] pb-4">
        <Reveal delay={60}>
          <div className="pt-4">
            <img src={IMG.systemPro} alt="Thermage FLX" loading="lazy" className="h-[340px] w-full object-contain" />
          </div>
          <div className="mx-6">
            <h2 className="text-[30px] font-semibold tracking-[-0.02em] text-stone-900">THERMAGE FLX</h2>
            <p className="mt-1.5 text-[11px] tracking-[0.3em] text-amber-700/90">第五代 · 单极射频紧肤系统</p>
          </div>
        </Reveal>

        <Reveal delay={100}>
          <div className="mx-6 mt-6 grid grid-cols-3 divide-x divide-stone-200 border-y border-stone-200 py-4 text-center">
            {[
              ["AccuREP", "智能校准"],
              ["冷媒降温", "保护表皮"],
              ["振动舒缓", "提升舒适度"],
            ].map(([k, v]) => (
              <div key={k} className="px-1">
                <p className="text-[13px] font-semibold tracking-wide text-stone-900">{k}</p>
                <p className="mt-1 text-[11px] text-stone-500">{v}</p>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal delay={140}>
          <div className="mt-8 grid grid-cols-2 gap-px bg-stone-200">
            <figure className="bg-[#f2f2f4]">
              <img src={IMG.screenPro} alt="触控屏" loading="lazy" className="aspect-[4/3] w-full object-cover object-top" />
              <figcaption className="px-3 py-2.5">
                <p className="text-[10px] tracking-[0.24em] text-stone-400">TOUCH SCREEN</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-800">智能触控屏</p>
              </figcaption>
            </figure>
            <figure className="bg-[#f2f2f4]">
              <img src={IMG.tipPro} alt="治疗头" loading="lazy" className="aspect-[4/3] w-full object-cover object-center" />
              <figcaption className="px-3 py-2.5">
                <p className="text-[10px] tracking-[0.24em] text-stone-400">TREATMENT TIP</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-800">一次性治疗头</p>
              </figcaption>
            </figure>
          </div>
        </Reveal>

        <Reveal delay={180}>
          <div className="mx-6 mt-10">
            <p className="text-[10px] tracking-[0.24em] text-stone-400">TREATMENT TIPS</p>
            <p className="mt-1 text-[16px] font-semibold text-stone-900">治疗头</p>
          </div>
          <div className="mt-4 overflow-hidden bg-white">
            <img src={IMG.tipsSet} alt="治疗头" loading="lazy" className="aspect-[16/9] w-full object-cover" />
          </div>
          <div className="mx-6 border-t border-stone-200">
            {TIPS.map(t => (
              <div key={t.name} className="flex items-center gap-3 border-b border-stone-200 py-3">
                <span className="h-3 w-3 flex-shrink-0 rounded-full" style={{ backgroundColor: t.dot }} />
                <div className="w-[96px] flex-shrink-0">
                  <p className="text-[13px] font-semibold text-stone-900">{t.name}</p>
                  <p className="text-[9px] tracking-wider text-stone-400">{t.en}</p>
                </div>
                <div className="flex-1 text-right">
                  <p className="text-[12px] text-stone-700">{t.area} · {t.shots}</p>
                  <p className="mt-0.5 text-[11px] text-stone-400">{t.use}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mx-6 mt-1.5 text-right text-[10px] text-stone-300">图片为产品示意</p>
        </Reveal>
        </div>
        <div className="h-20 bg-gradient-to-b from-[#f2f2f4] to-stone-50" />
      </section>


      {/* 为什么选五代 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>WHY FLX · 05</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">第五代，更进一步。</h2>
          </Reveal>
        </div>
        <Reveal delay={80}>
          <div className="mx-6 mt-8 grid grid-cols-2 border-l border-t border-stone-200">
            {WHY.map(it => (
              <div key={it.t} className="border-b border-r border-stone-200 p-4">
                <p className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-stone-900">{it.big}</p>
                <p className="mt-2.5 text-[13px] font-medium text-stone-800">{it.t}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{it.d}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* 适合部位 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>AREAS · 06</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">适用的治疗部位</h2>
          </Reveal>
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
        </div>
      </section>

      {/* 发数方案 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>PROTOCOL · 07</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">发数方案</h2>
            <p className="mt-1.5 text-[12px] text-stone-500">发数决定治疗覆盖范围，能量由医生根据皮肤状态调节</p>
          </Reveal>
        </div>
        <Reveal delay={80}>
          <div className="mt-6">
            <div className="grid grid-cols-[76px_1fr_60px] border-b border-stone-300 pb-2.5 text-[10px] tracking-[0.18em] text-stone-400 mx-6">
              <span>发数</span>
              <span>方案</span>
              <span className="text-right">类型</span>
            </div>
            {PROTOCOL.map(it => (
              <div key={it.shots} className="mx-6 grid grid-cols-[76px_1fr_60px] items-start border-b border-stone-200 py-4">
                <div>
                  <p className="text-[22px] font-semibold leading-none tracking-[-0.02em] text-stone-900">{it.shots}</p>
                  <p className="mt-1 text-[10px] text-stone-400">{it.tag}</p>
                </div>
                <div>
                  <p className="text-[14px] font-medium text-stone-900">{it.name}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-stone-500">{it.fit}</p>
                </div>
                <p className="pt-0.5 text-right text-[11px] text-stone-500">{it.tip}头</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* 时间线（深色区） */}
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

      {/* 每一步都可查证 */}
      <section className="relative z-10 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>GUARANTEE · 09</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">每一步，都可查证</h2>
            <p className="mt-1.5 text-[12px] text-stone-500">治疗开始前，屏幕显示本次治疗头初始发数</p>
          </Reveal>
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
        </div>
      </section>

      {/* 热玛吉与半岛大超炮 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>COMPARE · 10</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">松弛，还是下垂</h2>
          </Reveal>
        </div>
        <Reveal delay={80}>
          <div className="mx-6 mt-8 grid grid-cols-2 gap-px bg-stone-200">
            <div className="bg-white p-4">
              <p className="text-[10px] tracking-[0.2em] text-amber-700/90">THERMAGE</p>
              <p className="mt-1.5 text-[16px] font-semibold tracking-[-0.01em] text-stone-900">超玛吉</p>
              <div className="mt-4 border-t border-stone-200 pt-3">
                <p className="text-[11px] text-stone-400">作用层次</p>
                <p className="mt-0.5 text-[12px] text-stone-700">真皮深层</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">主打</p>
                <p className="mt-0.5 text-[12px] text-stone-700">收紧 · 改善皮肤松弛</p>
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
                <p className="mt-0.5 text-[12px] text-stone-700">更深层 · 筋膜层</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">主打</p>
                <p className="mt-0.5 text-[12px] text-stone-700">提拉 · 改善组织下垂</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">适合</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-900">组织下垂、轮廓下移</p>
              </div>
            </div>
          </div>
          <p className="mx-6 mt-4 text-center text-[12px] text-stone-500">具体选择，由医生面诊后确定</p>
        </Reveal>
      </section>

      {/* 常见疑问 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>FAQ · 11</Eyebrow>
            <h2 className="mt-3 text-[22px] font-semibold leading-snug tracking-[-0.01em] text-stone-900">常见问题</h2>
          </Reveal>
          <Reveal delay={80}>
            <div className="mt-4 border-t border-stone-200">
              {FAQ.map(f => (
                <FaqItem key={f.q} q={f.q} a={f.a} />
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 收尾 */}
      <section className="relative z-10 mt-16 bg-gradient-to-b from-stone-50 via-stone-950 via-45% to-stone-950 px-6 pb-32 pt-28 text-center text-white">
        <Reveal>
          <span className="mx-auto block h-px w-8 bg-amber-500" />
          <h2 className="mt-6 text-[26px] font-semibold tracking-[-0.01em]">从一次面诊开始。</h2>
          <p className="mt-3 text-[13px] text-stone-400">是否适合、所需发数，由医生面诊评估确定</p>
          <p className="mt-20 text-[10px] tracking-wide text-stone-600">本页面内容仅供产品介绍，具体治疗方案及效果因人而异</p>
        </Reveal>
      </section>

      {/* 底部固定操作条 */}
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

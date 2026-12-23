/**
 * 奢贝美容院 - 项目介绍长页共享组件（超玛吉 FLX / 半岛大超炮 / 超声刀）
 * 统一：滚动淡入、金色章节标签、可拖动前后对比、自绘细线图标、FAQ 折叠
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

/** 加载 MiSans（小米官方字体 CDN），与 Inter 组成苹果式字体栈 */
export function useAppleFont() {
  useEffect(() => {
    const href = "https://font.sec.miui.com/font/css?family=MiSans:400,500,600,700:Chinese_Simplify,Latin&display=swap";
    if (!document.querySelector(`link[data-misans]`)) {
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = href;
      l.setAttribute("data-misans", "1");
      document.head.appendChild(l);
    }
  }, []);
}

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

export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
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
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="h-px w-6 bg-amber-600/70" />
      <span className="text-[10px] font-medium tracking-[0.28em] text-amber-700">{children}</span>
    </div>
  );
}

/** 可拖动的治疗前后对比图，上下边缘渐隐融入页面 */
export function Compare({
  before,
  after,
  imgClassName = "",
  className = "",
  afterLabel = "AFTER · 治疗后 3 个月",
}: {
  before: string;
  after: string;
  imgClassName?: string;
  className?: string;
  afterLabel?: string;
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
      <img src={after} alt={afterLabel} draggable={false} loading="lazy" className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`} />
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
      <span className="absolute right-3 top-3 rounded-[4px] bg-white/90 px-2 py-1 text-[10px] tracking-wider text-stone-900 backdrop-blur-sm">{afterLabel}</span>
    </div>
  );
}

/** 自绘细线线性图标：不使用通用图标库 */
export function ThinChevron({ dir = "left", className = "" }: { dir?: "left" | "down"; className?: string }) {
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

/** 常见疑问：自绘 + 号展开 */
export function FaqItem({ q, a }: { q: string; a: string }) {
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

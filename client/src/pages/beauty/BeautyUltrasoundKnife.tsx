/**
 * 奢贝美容院 - 超声刀（聚焦超声刀头 M4.5 / M3.0）项目介绍页
 * 路由：/beauty/ultrasound-knife ，分享模式：?share=1
 * 与超玛吉 FLX、半岛大超炮长页同一设计体系
 */
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { ULTRA_IMAGES as IMG } from "./ultra-assets";
import { Compare, Eyebrow, FaqItem, Reveal, ThinChevron, useAppleFont } from "./beauty-apple-kit";

/** 线性聚焦皮肤截面示意：刀头逐行定点，焦点落在 SMAS */
function LayerSvg({ step }: { step: 1 | 2 | 3 }) {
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

      {/* 线性刀头贴合皮肤 */}
      <rect x="78" y="0" width="64" height="10" rx="2" className="fill-stone-800" />

      {step === 1 && (
        <g className="stroke-amber-600/70" strokeWidth="0.9" fill="none" strokeLinecap="round">
          {[88, 96, 104, 112, 120, 128].map((x, i) => (
            <g key={x}>
              <path d={`M${x} 10 L${106 + i * 4} 96`} />
              <path d={`M${x} 10 L${116 + i * 4} 96`} />
            </g>
          ))}
        </g>
      )}

      {step === 2 && (
        <>
          <ellipse cx="110" cy={smasY} rx="34" ry="5" className="fill-amber-600/70" />
          <path d={`M62 ${smasY} H76 M56 ${smasY} l6 -3 v6 z`} className="stroke-stone-900" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M158 ${smasY} H144 M164 ${smasY} l-6 -3 v6 z`} className="stroke-stone-900" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {step === 3 && (
        <>
          {[60, 64, 68, 72, 76].map(y => (
            <path
              key={y}
              d={`M84 ${y} q 8 -2 13 0 t 13 0 t 13 0 t 13 0 t 13 0 t 13 0`}
              className="stroke-amber-700"
              strokeWidth="0.9"
              fill="none"
            />
          ))}
          <path d="M14 136 q 16 4 32 0 t 32 0 t 32 0 t 32 0 t 32 0 t 32 0" className="stroke-stone-400" strokeWidth="1" fill="none" />
        </>
      )}

      <text x="196" y="12" textAnchor="end" className="fill-stone-400 text-[8px]">4.5 mm</text>
    </svg>
  );
}

const CONCERNS = [
  { t: "轮廓下移", d: "面中部与下面部组织逐渐下移" },
  { t: "下颌线模糊", d: "下颌缘逐渐失去清晰线条" },
  { t: "颈颏角不清晰", d: "颏下与颈部交界线不够分明" },
  { t: "法令纹与木偶纹", d: "深层组织松弛带来的纹路加深" },
];

const STEPS: { n: number; en: string; title: string; text: string }[] = [
  { n: 1, en: "LINEAR FOCUS", title: "线性聚焦", text: "刀头发射聚焦超声，能量垂直汇聚于皮下 4.5 mm 处的 SMAS 筋膜层。" },
  { n: 2, en: "TIGHTEN", title: "筋膜收紧", text: "焦点处形成约 65°C 的热凝固点，筋膜层收紧，带动深层组织上提。" },
  { n: 3, en: "REGENERATE", title: "胶原新生", text: "热效应激活成纤维细胞，新胶原在筋膜层与真皮层持续生成。" },
];

const RESULTS = [
  { t: "更清晰", d: "下颌线回归，侧面轮廓更分明" },
  { t: "更紧致", d: "法令纹与口角纹逐渐减淡" },
  { t: "更立体", d: "面中部与颏颈轮廓更协调" },
];

const TIPS = [
  { name: "刀头 M4.5", en: "BLADE 4.5", dot: "#4338CA", depth: "4.5 mm", layer: "SMAS 筋膜层", use: "深层提拉" },
  { name: "刀头 M3.0", en: "BLADE 3.0", dot: "#3B82F6", depth: "3.0 mm", layer: "浅脂肪层", use: "轮廓压实" },
];

const WHY = [
  { big: "4.5 mm", t: "SMAS 深度", d: "聚焦超声可到达面部支撑结构的深层" },
  { big: "SMAS", t: "筋膜层", d: "面部提拉手术所处理的层次，超声刀以无创方式作用于该层" },
  { big: "0.9 秒", t: "单发输出", d: "一体式手柄，逐行定点，能量稳定" },
  { big: "三类", t: "配套设备", d: "国械注准 20253092193" },
];

const AREAS = [
  { name: "下颌缘", detail: "下颌线 · 面颈交界", dot: "#4338CA", tip: "刀头 M4.5" },
  { name: "颏下", detail: "颏下松弛 · 颈颏角", dot: "#4338CA", tip: "刀头 M4.5" },
  { name: "颈侧", detail: "颈部轮廓", dot: "#4338CA", tip: "刀头 M4.5" },
  { name: "面颊轮廓", detail: "口角外侧 · 面中部", dot: "#3B82F6", tip: "刀头 M3.0" },
  { name: "苹果肌下方", detail: "面中部轮廓", dot: "#3B82F6", tip: "刀头 M3.0" },
];

const DEPTH = [
  { depth: "4.5", name: "深层提拉", layer: "SMAS 筋膜层", tip: "刀头 M4.5", fit: "轮廓下移 · 颈颏松弛", tag: "核心" },
  { depth: "3.0", name: "轮廓压实", layer: "浅脂肪层", tip: "刀头 M3.0", fit: "面颊饱满感下降 · 轮廓模糊", tag: "塑形" },
  { depth: "联合", name: "刀炮联合", layer: "4.5 → 2.0 mm", tip: "刀头 + 炮头", fit: "深层提拉与浅层紧致同步", tag: "进阶" },
];

const TIMELINE = [
  { time: "治疗当天", t: "恢复日常", d: "治疗结束后即可正常护肤与工作，个别部位轻微泛红。" },
  { time: "1 个月", t: "轮廓变化", d: "下颌缘与颏颈轮廓逐步清晰。" },
  { time: "2–3 个月", t: "效果稳定", d: "胶原持续新生，提拉效果趋于稳定。" },
  { time: "定期", t: "保养间隔", d: "复治间隔由医生根据皮肤状态评估。" },
];

const GUARANTEE = [
  { t: "机构", d: "在医疗机构内使用" },
  { t: "医师", d: "由具备资质的专业医师操作" },
  { t: "设备", d: "配套设备注册证号国械注准 20253092193，可在国家药监局官网查询" },
  { t: "治疗前测量", d: "以皮肤超声测量皮下组织，确定适合的治疗深度" },
];

const FAQ = [
  { q: "治疗过程是否会感到疼痛？", a: "贴近骨骼、神经较丰富的部位如颌缘会有一定酸胀感，其余部位多为轻微温热感。医生会按耐受度调整能量。" },
  { q: "治疗是否影响日常工作？", a: "不影响。治疗当日即可恢复日常作息，个别部位可能有轻微泛红或触痛，通常数日内消退。" },
  { q: "多久能看到效果？", a: "1 个月起轮廓变化逐步显现，2 至 3 个月效果趋于稳定。" },
  { q: "超声刀与半岛大超炮有何区别？", a: "超声刀的刀头以线性聚焦、逐行定点的方式作用，适合需要重点提拉的部位；半岛大超炮的炮头以大面积覆盖方式治疗，适合整体轮廓。两者常联合使用。" },
  { q: "治疗后需要怎样护理？", a: "加强保湿与防晒；一周内避免汗蒸、泡温泉等高温环境。" },
  { q: "哪些人不适合？", a: "面部填充物注射时间较短、皮肤存在破损或感染、妊娠期等情况需提前告知医生，由医生评估。" },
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

export default function BeautyUltrasoundKnife() {
  const isShare = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("share") === "1";
  useAppleFont();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  async function handleShare() {
    const url = `${window.location.origin}/beauty/ultrasound-knife?share=1`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "超声刀｜项目介绍", url });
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
      <section className="relative z-10 flex h-screen flex-col overflow-hidden">
        <div className="relative z-10 px-6 pt-16">
          <Reveal>
            <div className="inline-flex items-center gap-2 text-[10px] tracking-wider text-stone-400">
              <span className="h-px w-4 bg-amber-500/80" />
              聚焦超声 · SMAS 筋膜层提拉
            </div>
            <p className="mt-6 text-[10px] font-medium tracking-[0.32em] text-amber-500">ULTRASOUND KNIFE · 聚焦超声提拉</p>
            <h1 className="mt-2.5 text-[34px] font-semibold leading-tight tracking-[-0.01em] text-white">超声刀</h1>
            <p className="mt-3 text-[14px] text-stone-300">定点作用于 SMAS 筋膜层，由深层重塑面部轮廓。</p>
          </Reveal>
          <Reveal delay={160}>
            <div className="mt-8 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-4">
              {[
                { n: "4.5 mm", l: "作用深度" },
                { n: "线性聚焦", l: "逐行定点" },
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
            src={IMG.knifeHero}
            alt="超声刀治疗头"
            className="absolute inset-0 h-full w-full object-cover object-[50%_45%] [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_100%)]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-[112px] flex justify-center text-white/70">
            <ThinChevron dir="down" className="h-4 w-4 animate-bounce" />
          </div>
        </div>
      </section>

      <section className="relative z-10 flex h-[42vh] flex-col items-center justify-end pb-16 text-center">
        <span className="h-px w-8 bg-amber-500" />
        <p className="mt-5 text-[11px] tracking-[0.35em] text-stone-500">提拉，从 SMAS 筋膜层开始</p>
      </section>

      {/* 01 常见困扰 */}
      <section className="relative z-10 px-6 pt-4">
        <SectionTitle eyebrow="CONCERNS · 01" title="轮廓下移与下颌线模糊" />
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
          <p className="mt-6 text-center text-[13px] text-stone-500">作用于深层支撑结构，由内而外提拉轮廓</p>
        </Reveal>
      </section>

      {/* 02 效果 */}
      <section className="relative z-10 mt-14 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <SectionTitle eyebrow="RESULTS · 02" title="更清晰的下颌线，更立体的轮廓。" sub="左右拖动查看治疗前后对比" />
        </div>
        <div className="mt-5 space-y-3">
          <Reveal>
            <Compare before={IMG.knifeBefore} after={IMG.knifeAfter} imgClassName="scale-[1.5] origin-[46%_70%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">下颌缘更清晰，侧面轮廓更分明</p>
          </Reveal>
          <Reveal>
            <Compare before={IMG.knifeBefore} after={IMG.knifeAfter} imgClassName="scale-[1.4] origin-[52%_82%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">颈颏角更明显，颏下轮廓更紧致</p>
          </Reveal>
          <Reveal>
            <Compare before={IMG.knifeBefore} after={IMG.knifeAfter} imgClassName="scale-[1.7] origin-[38%_56%]" className="aspect-[4/3] w-full" />
            <p className="px-6 text-center text-[13px] text-stone-600">法令纹与木偶纹区域更平滑</p>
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
        <SectionTitle eyebrow="PRINCIPLE · 03" title="三步，了解工作原理" sub="聚焦超声定点作用于 SMAS 筋膜层。" />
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
              <p className="text-[17px] font-semibold tracking-wide text-stone-900">SMAS</p>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">浅表肌肉腱膜系统，面部的支撑结构</p>
            </div>
            <div className="pl-4">
              <p className="text-[17px] font-semibold tracking-wide text-stone-900">65°C</p>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500">焦点处热凝固温度，周围组织不受影响</p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 04 刀头 */}
      <section className="relative z-10 mt-16 pt-12">
        <div className="mx-6 border-t border-stone-200 pt-12">
          <Reveal>
            <Eyebrow>DEVICE · 04</Eyebrow>
          </Reveal>
        </div>

        <div className="mt-8 bg-gradient-to-b from-stone-50 via-[#f2f2f4] via-18% to-[#f2f2f4] pb-4">
          <Reveal delay={60}>
            <div className="pt-4">
              <img src={IMG.knifeTip} alt="超声刀头" loading="lazy" className="h-[340px] w-full object-contain" />
            </div>
            <div className="mx-6">
              <h2 className="text-[30px] font-semibold tracking-[-0.02em] text-stone-900">ULTRASOUND KNIFE</h2>
              <p className="mt-1.5 text-[11px] tracking-[0.3em] text-amber-700/90">聚焦超声刀头 · M4.5 / M3.0</p>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <div className="mx-6 mt-6 grid grid-cols-3 divide-x divide-stone-200 border-y border-stone-200 py-4 text-center">
              {[
                ["线性聚焦", "逐行定点"],
                ["单发 0.9 秒", "输出稳定"],
                ["一体式手柄", "操作高效"],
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
                <img src={IMG.knifeTip} alt="刀头" loading="lazy" className="aspect-[4/3] w-full object-cover object-[50%_35%]" />
                <figcaption className="px-3 py-2.5">
                  <p className="text-[10px] tracking-[0.24em] text-stone-400">BLADE TIP</p>
                  <p className="mt-0.5 text-[12px] font-medium text-stone-800">线性刀头</p>
                </figcaption>
              </figure>
              <figure className="bg-[#f2f2f4]">
                <img src={IMG.knifeHero} alt="手柄" loading="lazy" className="aspect-[4/3] w-full object-cover object-[45%_70%]" />
                <figcaption className="px-3 py-2.5">
                  <p className="text-[10px] tracking-[0.24em] text-stone-400">HANDLE</p>
                  <p className="mt-0.5 text-[12px] font-medium text-stone-800">一体式手柄</p>
                </figcaption>
              </figure>
            </div>
          </Reveal>

          <Reveal delay={180}>
            <div className="mx-6 mt-10">
              <p className="text-[10px] tracking-[0.24em] text-stone-400">BLADE TIPS</p>
              <p className="mt-1 text-[16px] font-semibold text-stone-900">治疗头</p>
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
                    <p className="text-[12px] text-stone-700">{t.depth} · {t.layer}</p>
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

      {/* 05 为什么选 */}
      <Wrap>
        <SectionTitle eyebrow="WHY · 05" title="作用于支撑结构。" />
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

      {/* 07 深度方案 */}
      <Wrap>
        <SectionTitle eyebrow="DEPTH · 07" title="深度方案" sub="治疗前以皮肤超声测量皮下组织，确定适合的治疗深度" />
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
                    {it.depth !== "联合" && <span className="ml-0.5 text-[11px] font-normal text-stone-400">mm</span>}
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
        <SectionTitle eyebrow="COMPARE · 10" title="定点提拉，还是全面覆盖" />
        <Reveal delay={80}>
          <div className="mt-8 grid grid-cols-2 gap-px bg-stone-200">
            <div className="bg-white p-4">
              <p className="text-[10px] tracking-[0.2em] text-amber-700/90">BLADE</p>
              <p className="mt-1.5 text-[16px] font-semibold tracking-[-0.01em] text-stone-900">超声刀</p>
              <div className="mt-4 border-t border-stone-200 pt-3">
                <p className="text-[11px] text-stone-400">治疗方式</p>
                <p className="mt-0.5 text-[12px] text-stone-700">线性聚焦 · 逐行定点</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">作用层次</p>
                <p className="mt-0.5 text-[12px] text-stone-700">4.5 mm · SMAS 筋膜层</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">适合</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-900">需要重点提拉的部位</p>
              </div>
            </div>
            <div className="bg-white p-4">
              <p className="text-[10px] tracking-[0.2em] text-stone-400">MICROULTRA</p>
              <p className="mt-1.5 text-[16px] font-semibold tracking-[-0.01em] text-stone-900">半岛大超炮</p>
              <div className="mt-4 border-t border-stone-200 pt-3">
                <p className="text-[11px] text-stone-400">治疗方式</p>
                <p className="mt-0.5 text-[12px] text-stone-700">聚焦超声 · 分层覆盖</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">作用层次</p>
                <p className="mt-0.5 text-[12px] text-stone-700">4.5 / 3.0 / 2.0 mm 分层</p>
              </div>
              <div className="mt-3">
                <p className="text-[11px] text-stone-400">适合</p>
                <p className="mt-0.5 text-[12px] font-medium text-stone-900">整体轮廓与面颈覆盖</p>
              </div>
            </div>
          </div>
          <p className="mt-4 text-center text-[12px] leading-relaxed text-stone-500">刀头与炮头常联合使用，具体方案由医生面诊后确定</p>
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

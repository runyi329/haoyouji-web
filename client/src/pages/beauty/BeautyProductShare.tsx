/**
 * 奢贝美容院 - 商品分享页（独立分享落地页）
 * 路径: /share/beauty/product/:id
 * 保留免登录浏览、邀请码存储、轮播、分享和购买跳转逻辑。
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { trpc } from "@/lib/trpc";
import { Link, useParams, useLocation } from "wouter";
import { useMerchantOG } from "@/hooks/useMerchantOG";
import { ChevronDown, ChevronUp, ImageIcon, Loader2, Share2, Shield } from "lucide-react";
import { toast } from "sonner";
import { FALLBACK_PRODUCTS } from "./beauty-fallback-data";
import { BEAUTY_UI, beautyCny, BeautyPrimaryButton } from "./beauty-shop-ui";

/* ─── 图片资源 ─── */
const IMG = {
  interiorGlow: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/compressed_interior-glow_85c7e788.webp",
  scienceDiagram: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/compressed_science-diagram_74b6138b.webp",
  lifestyleWoman: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/compressed_lifestyle-woman_6ce2894a.webp",
  benefitsIcons: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/compressed_benefits-icons_c59852e6.webp",
  heroOld: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/compressed_hero-old_0b3dfbfe.webp",
  lifestyle: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/assets/compressed_lifestyle_acf1f032.webp",
};

const BENEFITS = [
  { num: "01", title: "给身体充电，让生命活力拉满", desc: "唤醒生命的能量，保持旺盛精力、活力满满。" },
  { num: "02", title: "构筑身体防护网，抵御外邪侵入", desc: "升级身体的防御能力，对付流感、感冒的外敌更省力。" },
  { num: "03", title: "打通气血通路，温和驱除寒湿", desc: "温经通络，气血运行通畅，告别寒湿体质。" },
  { num: "04", title: "给肌肤焕新颜，让年轻看得见", desc: "让胶原蛋白充分释放，让肤色更透亮、肤质更细腻。" },
  { num: "05", title: "舒缓身心，优化睡眠质量", desc: "放松身心，减轻焦虑，助推深度睡眠，晨起更有活力。" },
  { num: "06", title: "燃烧多余的脂肪，重塑曼妙身材", desc: "减少脂肪囤积，懒人、美食家也能管理身材。" },
];

const SPECS_BASIC = [
  { label: "型号规格", value: "RQ-22" },
  { label: "品牌商标", value: "IDEALIGHT 爱达光" },
  { label: "生产单位", value: "上海佰时特健康科技有限公司" },
  { label: "光谱范围", value: "630–680nm 生物活性光" },
  { label: "穿透深度", value: "皮下 8–10mm" },
];

function ShareBrandBar({ detailPath }: { detailPath: string }) {
  return (
    <header className="sticky top-0 z-40 border-b" style={{ background: BEAUTY_UI.bg, borderColor: BEAUTY_UI.line }}>
      <div className="mx-auto flex min-h-14 max-w-lg items-center justify-between gap-3 px-4 py-2">
        <div className="min-w-0">
          <p className="text-[9px] leading-tight" style={{ color: BEAUTY_UI.faint }}>奢贝美容院</p>
          <p className="mt-1 text-[10px] leading-tight tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>SHEBEI BEAUTY</p>
        </div>
        <Link
          href={detailPath}
          className="flex min-h-9 shrink-0 items-center border px-3 text-[12px]"
          style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
        >
          立即查看
        </Link>
      </div>
    </header>
  );
}

/* ─── Hero 图片轮播 ─── */
function HeroCarousel() {
  const images = [IMG.interiorGlow, IMG.heroOld, IMG.lifestyle];
  const [idx, setIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval>>(undefined);

  const resetTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setIdx(p => (p + 1) % images.length), 4000);
  }, [images.length]);

  useEffect(() => {
    resetTimer();
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [resetTimer]);

  return (
    <div style={{ background: BEAUTY_UI.surface }}>
      <div className="relative w-full overflow-hidden" style={{ height: "72vw", maxHeight: 420 }}>
        {images.map((src, i) => (
          <img
            key={i}
            src={src}
            alt={`红立方产品图${i + 1}`}
            className="absolute inset-0 h-full w-full rounded-none object-cover transition-opacity duration-700"
            style={{ opacity: i === idx ? 1 : 0 }}
          />
        ))}
      </div>
      <div className="flex items-center justify-center gap-2 border-b px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
        {images.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`查看第 ${i + 1} 张图片`}
            aria-current={i === idx ? "true" : undefined}
            onClick={() => { setIdx(i); resetTimer(); }}
            className="h-1.5 w-5 rounded-none transition-colors"
            style={{ background: i === idx ? BEAUTY_UI.accent : BEAUTY_UI.line }}
          />
        ))}
      </div>
    </div>
  );
}

function SectionTitle({ title, en }: { title: string; en: string }) {
  return (
    <div className="mb-4 flex items-baseline gap-2 border-b pb-3" style={{ borderColor: BEAUTY_UI.line }}>
      <h2 className="text-[14px] font-semibold">{title}</h2>
      <span className="text-[9px] tracking-[0.2em]" style={{ color: BEAUTY_UI.gold }}>{en}</span>
    </div>
  );
}

/* ─── 主组件 ─── */
export default function BeautyProductShare() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const [showAllSpecs, setShowAllSpecs] = useState(false);

  // 读取当前用户（不强制登录）
  const { data: currentUser } = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  // 存储 ref 邀请码到 localStorage（有效期7天）
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get("ref");
    if (ref) {
      const expiry = Date.now() + 7 * 24 * 60 * 60 * 1000;
      localStorage.setItem("invite_ref", JSON.stringify({ code: ref, expiry }));
    }
  }, []);

  // 判断是否使用兜底数据
  const isFallbackRoute = id.startsWith("fallback-");
  const fallbackId = isFallbackRoute ? parseInt(id.replace("fallback-", "")) : null;
  const fallbackProduct = FALLBACK_PRODUCTS.find(p =>
    isFallbackRoute ? p.id === fallbackId : p.name === "placeholder"
  ) ?? null;

  const numericId = !isFallbackRoute && /^\d+$/.test(id) ? parseInt(id) : -1;
  const { data: dbProduct, isLoading } = trpc.beauty.shop.getProduct.useQuery(
    { id: numericId },
    { enabled: !isFallbackRoute && numericId > 0 }
  );

  const product = dbProduct ?? (isFallbackRoute ? fallbackProduct : (
    FALLBACK_PRODUCTS.find(p => p.id === numericId) ?? null
  ));
  const detailPath = isFallbackRoute ? `/beauty/product/fallback-${fallbackId}` : `/beauty/product/${id}`;

  // 动态注入商家 OG Meta 标签，微信分享显示商家设置的标题/图片
  useMerchantOG('liulifan', {
    title: product?.name ? `${product.name} · 奢贝美容院` : '奢贝美容院',
    desc: product ? `${product.name} ${beautyCny(product.price)}` : '',
    image: product?.imageUrl || undefined,
    url: `${window.location.origin}/share/beauty/product/${id}`,
  });

  // 点击购买按钮
  const handleBuy = () => {
    if (currentUser) {
      // 已登录，直接跳转到详情页
      navigate(detailPath);
    } else {
      // 未登录，跳转登录页，登录后回到详情页
      navigate(`/login?redirect=${encodeURIComponent(detailPath)}`);
    }
  };

  // 继续分享
  const handleShare = () => {
    const shareUrl = `${window.location.origin}/share/beauty/product/${id}?ref=liulifan`;
    if (navigator.share) {
      navigator.share({
        title: product?.name ?? "奢贝美容院 · 商品分享",
        text: `${product?.name ?? "精选商品"} ${beautyCny(product?.price ?? 0)}`,
        url: shareUrl,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl).then(() => {
        toast.success("分享链接已复制", { description: "可粘贴到微信、朋友圈分享" });
      }).catch(() => {
        toast.info("分享链接", { description: shareUrl });
      });
    }
  };

  if (isLoading && !product) {
    return (
      <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
        <ShareBrandBar detailPath={detailPath} />
        <div className="flex min-h-[480px] flex-col items-center justify-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
          <p className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>商品加载中...</p>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen pb-24" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
        <ShareBrandBar detailPath={detailPath} />
        <div className="flex min-h-[480px] flex-col items-center justify-center gap-3 px-6 text-center">
          <ImageIcon className="h-9 w-9" strokeWidth={1.3} style={{ color: BEAUTY_UI.faint }} />
          <p className="text-[15px] font-semibold">商品不存在</p>
          <p className="text-[12px]" style={{ color: BEAUTY_UI.faint }}>请打开门店查看其他精选商品</p>
          <Link
            href="/beauty"
            className="mt-2 flex min-h-10 items-center border px-5 text-[13px]"
            style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
          >
            打开门店
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-28" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <ShareBrandBar detailPath={detailPath} />
      <main className="mx-auto max-w-lg">
        {/* Hero 轮播 */}
        <HeroCarousel />

        {/* 产品标题 + 价格 */}
        <section className="border-b px-4 py-4" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-[9px] tracking-[0.2em]" style={{ color: BEAUTY_UI.gold }}>
            <span>IDEALIGHT 爱达光</span>
            <span style={{ color: BEAUTY_UI.faint }}>{product.specification || "红光养护"}</span>
          </div>
          <h1 className="text-[15px] font-bold leading-snug">{product.name}</h1>
          <p className="mt-1 text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.faint }}>
            {product.name.includes("红立方") ? "RQ-22 · 给身体充能 · 促循环 · 排浊 · 提活力 · 助好眠" : "细胞焕能红光养护 · 全身360°环绕照射"}
          </p>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="text-[15px] font-bold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(product.price)}</span>
            <span className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>{product.specification || "养护套餐"}</span>
          </div>
          {/* 未登录提示 */}
          {!currentUser ? (
            <div className="mt-3 border-t pt-3 text-[11px] leading-relaxed" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.faint }}>
              点击「立即购买」登录后即可下单，首次注册自动绑定专属顾问
            </div>
          ) : null}
        </section>

        {/* 品牌理念 */}
        <section className="mt-3 border-y px-4 py-5" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <SectionTitle title="品牌理念" en="PHILOSOPHY" />
          <h3 className="mb-3 text-[15px] font-semibold">红光舱 = 给身体充能</h3>
          <p className="text-[13px] leading-[1.9]" style={{ color: BEAUTY_UI.sub }}>
            红光是波长为 <span style={{ color: BEAUTY_UI.ink }}>630–680nm</span> 的红色可见光，属于生物活性光。
            它可安全穿透皮下 8–10mm，在细胞层面产生生物效应和光化学效应。
            诺贝尔奖级别的光疗科技，经过半个世纪的临床验证，如今以「红立方」的形态，
            将专业级红光疗法带入您的私人空间。
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {["诺奖科技", "百年传承", "医疗级光源", "安全认证", "智能操控"].map(tag => (
              <span key={tag} className="border px-2.5 py-1 text-[11px]" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.faint }}>
                {tag}
              </span>
            ))}
          </div>
        </section>

        {/* 产品实拍 */}
        <section className="mt-3 border-y py-5" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <div className="px-4">
            <SectionTitle title="产品实拍" en="GALLERY" />
            <h3 className="mb-4 text-[14px] font-semibold">IDEALIGHT 爱达光 · 实机展示</h3>
          </div>
          <div className="w-full overflow-hidden rounded-none" style={{ height: "56vw", maxHeight: 320, background: BEAUTY_UI.surface }}>
            <img src={IMG.interiorGlow} alt="舱内红光效果" loading="lazy" className="h-full w-full rounded-none object-cover" />
          </div>
          <div className="mt-1 flex gap-1">
            <div className="flex-1 overflow-hidden rounded-none" style={{ height: "40vw", maxHeight: 220 }}>
              <img src={IMG.heroOld} alt="产品展示" loading="lazy" className="h-full w-full rounded-none object-cover" />
            </div>
            <div className="flex-1 overflow-hidden rounded-none" style={{ height: "40vw", maxHeight: 220 }}>
              <img src={IMG.lifestyle} alt="使用场景" loading="lazy" className="h-full w-full rounded-none object-cover" />
            </div>
          </div>
        </section>

        {/* 六大核心功效 */}
        <section className="mt-3 border-y py-5" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <div className="px-4">
            <SectionTitle title="六大核心功效" en="BENEFITS" />
            <h3 className="mb-4 text-[14px] font-semibold">悉心守护您的健康</h3>
          </div>
          <div className="w-full overflow-hidden rounded-none" style={{ height: "42vw", maxHeight: 240 }}>
            <img src={IMG.benefitsIcons} alt="六大功效" loading="lazy" className="h-full w-full rounded-none object-cover" />
          </div>
          <div className="px-4">
            {BENEFITS.map((b, i) => (
              <div
                key={b.num}
                className="flex items-start gap-3 py-4"
                style={{ borderTop: i === 0 ? undefined : `1px solid ${BEAUTY_UI.line}` }}
              >
                <span className="mt-0.5 w-5 shrink-0 text-[12px] font-semibold tabular-nums" style={{ color: BEAUTY_UI.gold }}>{b.num}</span>
                <div>
                  <h4 className="text-[13px] font-semibold leading-relaxed">{b.title}</h4>
                  <p className="mt-1 text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.faint }}>{b.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 生活方式大图 */}
        <section className="mt-3 border-y" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <div className="relative w-full overflow-hidden rounded-none" style={{ height: "90vw", maxHeight: 500 }}>
            <img src={IMG.lifestyleWoman} alt="生活方式" loading="lazy" className="h-full w-full rounded-none object-cover" />
          </div>
          <div className="px-4 py-5">
            <p className="mb-1 text-[9px] tracking-[0.2em]" style={{ color: BEAUTY_UI.gold }}>每一次光浴</p>
            <h3 className="text-[15px] font-semibold">都是给身体的充能仪式</h3>
            <p className="mt-2 text-[13px] leading-[1.9]" style={{ color: BEAUTY_UI.sub }}>
              在温暖的红光中放松身心，让细胞重获活力。<br />
              这不仅是一次理疗，更是一种高品质的生活方式。
            </p>
          </div>
        </section>

        {/* 规格参数 */}
        <section className="mt-3 border-y px-4 py-5" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <SectionTitle title="产品规格" en="SPECIFICATIONS" />
          <h3 className="mb-4 text-[14px] font-semibold">技术参数</h3>
          {SPECS_BASIC.map((s, i) => (
            <div key={s.label} className="flex items-center py-3" style={{ borderTop: i === 0 ? undefined : `1px solid ${BEAUTY_UI.line}` }}>
              <span className="w-24 shrink-0 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{s.label}</span>
              <span className="flex-1 text-[12px]" style={{ color: BEAUTY_UI.sub }}>{s.value}</span>
            </div>
          ))}
          <button
            type="button"
            aria-expanded={showAllSpecs}
            onClick={() => setShowAllSpecs(v => !v)}
            className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-none border text-[12px]"
            style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
          >
            {showAllSpecs ? <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.4} /> : <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.4} />}
            {showAllSpecs ? "收起规格" : "查看完整规格"}
          </button>
        </section>

        {/* 检测认证 */}
        <section className="mt-3 border-y px-4 py-5" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <SectionTitle title="权威认证" en="CERTIFICATION" />
          <div className="border p-4" style={{ borderColor: BEAUTY_UI.line }}>
            <div className="flex items-start gap-3">
              <Shield className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.3} style={{ color: BEAUTY_UI.gold }} />
              <div>
                <p className="text-[13px] font-semibold">质量检测报告</p>
                <p className="mt-1 text-[12px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>
                  经<span style={{ color: BEAUTY_UI.ink }}>上海市质量监督检验技术研究院</span>委托检测，
                  依据 GB 4706.1-2005 标准，检测结论：<span style={{ color: BEAUTY_UI.ink }}>合格品</span>。
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["CMA计量认证", "CNAS实验室认证", "国际互认资质"].map(tag => (
                    <span key={tag} className="border px-2 py-1 text-[11px]" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.faint }}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 购买引导 */}
        <section className="mt-3 border-y px-4 py-6 text-center" style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line }}>
          <SectionTitle title="开启您的光浴之旅" en="YOUR JOURNEY" />
          <h3 className="mb-3 text-[15px] font-semibold">元气焕活 · 年度私定养护</h3>
          <p className="mb-3 text-[15px] font-bold" style={{ color: BEAUTY_UI.accent }}>{beautyCny(product.price)}</p>
          <p className="mb-4 text-[11px]" style={{ color: BEAUTY_UI.faint }}>专业顾问一对一服务 · 到店免费体验</p>
          <div className="mx-auto max-w-sm">
            <BeautyPrimaryButton onClick={handleBuy}>立即预约体验</BeautyPrimaryButton>
          </div>
        </section>

        {/* 页脚 */}
        <footer className="px-4 py-5 text-center">
          <p className="text-[10px] tracking-[0.2em]" style={{ color: BEAUTY_UI.faint }}>SHEBEI BEAUTY · IDEALIGHT</p>
          <p className="mt-2 text-[10px]" style={{ color: BEAUTY_UI.faint }}>上海佰时特健康科技有限公司</p>
        </footer>
      </main>

      {/* 底部固定操作栏 */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t px-3 pt-2.5"
        style={{ background: BEAUTY_UI.surface, borderColor: BEAUTY_UI.line, paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex max-w-lg items-center gap-3 pb-2.5">
          <button
            type="button"
            onClick={handleShare}
            aria-label="分享商品"
            title="分享商品"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-none border"
            style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
          >
            <Share2 className="h-5 w-5" strokeWidth={1.4} />
          </button>
          <div className="min-w-0 flex-1">
            <BeautyPrimaryButton onClick={handleBuy}>
              {currentUser ? "立即预约体验" : "登录后立即购买"}
            </BeautyPrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
}

import { Link, useLocation } from "wouter";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { toast } from "sonner";
import { mtrpc } from "./mibanTrpc";
import { MibanImage } from "./MibanImage";
import {
  LimitedCollectionCard,
  isMibanCategoryPreview,
  useMibanLimitedCollections,
} from "./useMibanLimitedCollections";
import { WangkaBrandCard } from "./WangkaBrandCard";
import { MIBAN_D38_ATTENTION_EXPLANATION } from "../../../../shared/miban-architecture-d38-discovery";
import { useMibanProductAttention } from "./useMibanProductAttention";
import { useMibanClassification } from "./useMibanClassification";
import { HerbalifeListCard, HERBALIFE_LIST_CARD_CSS } from "./HerbalifeListCard";
import { MibanProductActivityBadge } from "./MibanEthActivityBadge";
import { useMibanAfGiftBadge } from "./useMibanAfGiftBadge";
import { HERBALIFE_NEXT_LIST_CARD_CSS } from "../../../../shared/miban-herbalife-next";
import { cnyToU, useMibanUsdtCnyRate } from "./useMibanUsdtCnyRate";
import { mibanLimitedProducts } from "../../../../shared/miban-limited-products";
import { mibanNutrientCollections } from "../../../../shared/miban-nutrition-collections";
import { HERBALIFE_THEME } from "../../../../shared/herbalife-theme";
import { mibanCountryCollections, getMibanCountryCardImage, type MibanCountryCollection } from "../../../../shared/miban-country-collections";
import { mibanProvinceCollections } from "../../../../shared/miban-province-collections";
import {
  BEIJING_THEME,
  FUJIAN_THEME,
  GUANGDONG_THEME,
  GUANGXI_THEME,
  HAINAN_THEME,
  HEILONGJIANG_THEME,
  LINGCHUANG_THEME,
  MIBAN_EXTRA_PROVINCE_THEMES,
  MIDANIANG_THEME,
  SHAANXI_THEME,
  TIBET_THEME,
  TUOQUETANG_THEME,
  XINJIANG_THEME,
  YUNNAN_THEME,
  ZHEJIANG_THEME,
  mibanLimitedBrands,
  type MibanLimitedAttentionSlug,
} from "../../../../shared/miban-limited-brand-config";
import {
  MIBAN_LIMITED_FILTER_GROUPS,
  matchesMibanLimitedBrand,
  type MibanLimitedFilterGroupKey,
} from "../../../../shared/miban-limited-category-meta";
import {
  filterMibanProductSearch,
  getMibanProductBrandSlugs,
  type MibanProductSearchItem,
} from "../../../../shared/miban-limited-product-search";
import { NutrientIcon } from "./NutritionIcon";
import { MibanDetailLink } from "./MibanDetailLink";

const BRAND_CARD_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/brand-cards/v2";
const HERBALIFE_NUTRITION_CARD =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/brand-cards/v4/herbalife-nutrition-card-stage.webp";
const HERBALIFE_WORDMARK_LOGO = "/miban-herbalife/herbalife-wordmark-2023.png";
const SEASONAL_FRUITS_CARD =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/brand-cards/v5/seasonal-fruits-card-rich-stage.webp";
const LINGCHUANG_DUO_CARD =
  "/miban-lingchuang-preview/v6/brand-card-red-white-duo.webp";

const MIDANIANG_BRAND_CARD =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/midaniang/v1/brand-card-rice-pantry-2e8d06304b9e.webp";
const MIDANIANG_APPROVED_LOGO =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/midaniang/v1/logo-red-gold-integrated-r1-36e01e489757.webp";

const AMWAY_DAILY_PRODUCTS_STAGE = "/miban-amway/amway-daily-products-stage-v3-home.webp";
const AMWAY_OFFICIAL_LOGO = "/miban-amway/amway-official-logo.png";

const MARYKAY_BEAUTY_PRODUCTS_STAGE = "/miban-marykay/marykay-products-stage-v2-satin.webp";
const MARYKAY_OFFICIAL_LOGO = "/miban-marykay/marykay-official-logo.png";
const NUSKIN_BEAUTY_PRODUCTS_STAGE = "/miban-nuskin/nuskin-products-stage-v2-clear.webp";
const NUSKIN_OFFICIAL_LOGO = "/miban-nuskin/nuskin-official-logo.png";

const JIANGHAI_FRESH_SELECTION_STAGE = "/miban-jianghai/jianghai-fresh-selection-stage-v13.webp";
const GUANGXI_SELECTION_STAGE = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/guangxi/v1/brand-hero-v1.webp";

const SPAIN_SELECTION_STAGE = "/miban-spain/spain-bodega-stage-v1.webp";
const SPAIN_SELECTION_FLAG = "/miban-spain/spain-flag-r1.webp";

const BRAND_CARD_FRAME_CLASS =
  "relative w-full min-w-0 min-h-[224px] overflow-hidden rounded-[22px] md:aspect-[16/9]";
const BRAND_CARD_CONTENT_CLASS =
  "relative z-10 flex h-full min-h-[224px] max-w-[58%] flex-col justify-between px-4 py-4 min-[400px]:px-5";
const BRAND_CARD_TITLE_CLASS = "whitespace-nowrap text-[clamp(18px,5.8vw,23px)] font-extrabold leading-tight";
const BRAND_CARD_CTA_CLASS =
  "inline-flex min-h-[32px] w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[11px] font-bold cursor-pointer active:scale-[0.985]";
const BRAND_CARD_CTA_ICON_CLASS = "h-3.5 w-3.5";

const WINE_TASTING_PREVIEW = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guizhou/brand-card/v1/guizhou-original-stage-bd73885a1d59.webp";
const XINJIANG_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/xinjiang/v3/brand-hero-v1.webp";
const TIBET_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/tibet/v2/brand-hero-v1.webp";
const HEILONGJIANG_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/heilongjiang/v5/brand-hero-v1.webp";
const BEIJING_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/beijing/v1/brand-hero-v1.webp";
const ZHEJIANG_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/zhejiang/v1/brand-hero-v1.webp";
const YUNNAN_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/yunnan/v1/brand-hero-v1.webp";
const HAINAN_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/hainan/v1/brand-hero-v1.webp";
const FUJIAN_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/fujian/v1/brand-hero-v1.webp";
const SHAANXI_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/shaanxi/v1/brand-hero-v1.webp";
const GUANGDONG_BRAND_HERO = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/guangdong/v1/brand-hero-v1.webp";

// 西班牙沿用已确认的国别卡片，固定在贵州后；不再进入常规品牌排序重复渲染。
const BRAND_ORDER = mibanLimitedBrands.filter(brand => brand.slug !== "spain").map(brand => brand.slug);
type RegionScope = "china" | "overseas";
const REGION_BRAND_SLUGS = new Set([
  "spain",
  ...mibanProvinceCollections.map(province => province.slug),
  ...mibanCountryCollections.map(country => country.slug),
]);
type BrandSlug = MibanLimitedAttentionSlug;
type BrandAttention = { brandSlug: string; viewCount: number };

type PreviewCardProps = {
  onClick: () => void;
  viewCount: number | undefined;
};

function WineTastingPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-guizhou"
      data-brand-slug="guizhou"
      style={{
        background: "#F6ECDB",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(132,77,39,0.14)",
      }}
      aria-label="贵州精选，AI茅台飞天与生肖系列陈列预览"
    >
      <MibanImage
        variant="card"
        src={WINE_TASTING_PREVIEW}
        alt="AI茅台飞天与生肖系列陈列"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,rgba(250,241,225,0.99) 0%,rgba(250,241,225,0.96) 27%,rgba(250,241,225,0.84) 40%,rgba(250,241,225,0.44) 53%,rgba(250,241,225,0.10) 67%,rgba(250,241,225,0) 78%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px] text-[#8C6B50]">
              赤水河谷 · 酱香精选
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS} text-[#5A331B]`}>
            贵州精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px] text-[#8C6B50]">
            酱香突出，<br />幽雅细腻。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/moutai-feitian"
          onClick={onClick}
          data-testid="brand-cta-guizhou"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-[#8A5835] text-[#FFF9F0] transition-colors hover:bg-[#794A2B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8A5835] active:scale-[0.985]`}
        >
          查看贵州精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="guizhou" viewCount={viewCount} />
    </article>
  );
}

function XinjiangSelectionPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-xinjiang"
      data-brand-slug="xinjiang"
      style={{
        background: "#F5F1E7",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(47,93,58,0.18)",
      }}
      aria-label="新疆精选，乌苏啤酒与沉浸式主视觉，烤串、馕、葡萄干、哈密瓜、蜜枣与马奶环绕"
    >
      <MibanImage
        variant="card"
        src={XINJIANG_BRAND_HERO}
        alt="乌苏啤酒居中立于新疆庭院餐桌，烤串、馕、葡萄干、哈密瓜、蜜枣与马奶环绕，前后景深"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[64%_center]"
        loading="eager"
        priority
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,rgba(245,241,231,0.99) 0%,rgba(245,241,231,0.97) 27%,rgba(245,241,231,0.86) 40%,rgba(245,241,231,0.46) 53%,rgba(245,241,231,0.12) 67%,rgba(245,241,231,0) 78%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px]" style={{ color: XINJIANG_THEME.muted }}>
              天山南北 · 西域风物
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`} style={{ color: XINJIANG_THEME.navy }}>
            新疆精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px]" style={{ color: XINJIANG_THEME.muted }}>
            乌苏麦香，<br />草原牛羊与火洲瓜果。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/xinjiang"
          onClick={onClick}
          data-testid="brand-cta-xinjiang"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} text-[#FFF9F0] transition-colors hover:bg-[#264B2F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F5D3A] active:scale-[0.985]`}
          style={{ background: XINJIANG_THEME.primary }}
        >
          查看新疆精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="xinjiang" viewCount={viewCount} />
    </article>
  );
}

function TibetSelectionPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-tibet"
      data-brand-slug="tibet"
      style={{
        background: "#F1F7F8",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(61,127,150,0.18)",
      }}
      aria-label="西藏精选，5100 冰川矿泉水与沉浸式主视觉，牦牛肉干、青稞饼、酥油茶、奶渣与核桃环绕"
    >
      <MibanImage
        variant="card"
        src={TIBET_BRAND_HERO}
        alt="5100 冰川矿泉水居中立于高原石台，牦牛肉干、青稞饼、酥油茶、奶渣与核桃环绕，前后景深"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[45%_center]"
        loading="eager"
        priority
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,rgba(241,247,248,0.99) 0%,rgba(241,247,248,0.97) 27%,rgba(241,247,248,0.86) 40%,rgba(241,247,248,0.46) 53%,rgba(241,247,248,0.12) 67%,rgba(241,247,248,0) 78%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px]" style={{ color: TIBET_THEME.muted }}>
              雪域高原 · 冰川风物
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`} style={{ color: TIBET_THEME.navy }}>
            西藏精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px]" style={{ color: TIBET_THEME.muted }}>
            冰川好水，<br />牦牛与青稞的高原风味。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/tibet"
          onClick={onClick}
          data-testid="brand-cta-tibet"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} text-white transition-colors hover:bg-[#326B80] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3D7F96] active:scale-[0.985]`}
          style={{ background: TIBET_THEME.primary }}
        >
          查看西藏精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="tibet" viewCount={viewCount} />
    </article>
  );
}

function HeilongjiangSelectionPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-heilongjiang"
      data-brand-slug="heilongjiang"
      style={{
        background: "#F7F1E8",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(142,47,42,0.16)",
      }}
      aria-label="黑龙江精选，秋林里道斯哈尔滨红肠与五常大米、冰糖葫芦、大列巴、俄式奶酪、木耳、蜂蜜、蓝莓、松子、玉米、土豆和麦穗组成五谷丰登桌面"
    >
      <MibanImage
        variant="card"
        src={HEILONGJIANG_BRAND_HERO}
        alt="秋林里道斯哈尔滨红肠与红肠切片、五常大米袋与米饭、冰糖葫芦、大列巴、俄式奶酪、东宁黑木耳、饶河蜂蜜、蓝莓、松子、玉米、土豆和麦穗组成五谷丰登桌面，窗外雪松木屋"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[100%_center]"
        loading="eager"
        priority
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,rgba(247,241,232,0.99) 0%,rgba(247,241,232,0.985) 18%,rgba(247,241,232,0.95) 30%,rgba(247,241,232,0.86) 40%,rgba(247,241,232,0.66) 50%,rgba(247,241,232,0.38) 60%,rgba(247,241,232,0.14) 70%,rgba(247,241,232,0.03) 78%,rgba(247,241,232,0) 85%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px]" style={{ color: HEILONGJIANG_THEME.muted }}>
              黑土雪原 · 五谷丰登
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`} style={{ color: HEILONGJIANG_THEME.navy }}>
            黑龙江精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px]" style={{ color: HEILONGJIANG_THEME.muted }}>
            百年秋林，<br />红肠五常米香。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/heilongjiang"
          onClick={onClick}
          data-testid="brand-cta-heilongjiang"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} text-[#FFF9F0] transition-colors hover:bg-[#74231F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8E2F2A] active:scale-[0.985]`}
          style={{ background: HEILONGJIANG_THEME.primary }}
        >
          查看黑龙江精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="heilongjiang" viewCount={viewCount} />
    </article>
  );
}

type ProvinceTextCardConfig = {
  slug:
    | "beijing"
    | "zhejiang"
    | "yunnan"
    | "hainan"
    | "fujian"
    | "shaanxi"
    | "guangdong"
    | "tianjin"
    | "hebei"
    | "shanxi"
    | "inner-mongolia"
    | "liaoning"
    | "jilin"
    | "shanghai"
    | "jiangsu"
    | "anhui"
    | "jiangxi"
    | "shandong"
    | "henan"
    | "hubei"
    | "hunan"
    | "chongqing"
    | "sichuan"
    | "gansu"
    | "qinghai"
    | "ningxia"
    | "taiwan"
    | "hong-kong"
    | "macau";
  title: string;
  eyebrow: string;
  lines: readonly [string, string];
  cta: string;
  image: string;
  imageAlt: string;
  ariaLabel: string;
  background: string;
  overlay: string;
  shadow: string;
  theme: { primary: string; navy: string; muted: string };
};

const provinceHero = (slug: string) =>
  `https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/provinces/${slug}/v1/brand-hero-v1.webp`;

const provinceCardOverlay = (hex: string) => {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16));
  return `linear-gradient(90deg,rgba(${r},${g},${b},0.99) 0%,rgba(${r},${g},${b},0.985) 18%,rgba(${r},${g},${b},0.95) 30%,rgba(${r},${g},${b},0.86) 40%,rgba(${r},${g},${b},0.66) 50%,rgba(${r},${g},${b},0.38) 60%,rgba(${r},${g},${b},0.14) 70%,rgba(${r},${g},${b},0.03) 78%,rgba(${r},${g},${b},0) 85%)`;
};

const provinceCardShadow = (hex: string) => {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16));
  return `0 14px 32px rgba(${r},${g},${b},0.16)`;
};

const PROVINCE_TEXT_CARDS: readonly ProvinceTextCardConfig[] = [
  {
    slug: "beijing",
    title: "北京精选",
    eyebrow: "京畿风物 · 炉火百年",
    lines: ["百年炉火，", "皮酥肉嫩香。"],
    cta: "查看北京精选",
    image: BEIJING_BRAND_HERO,
    imageAlt: "全聚德烤鸭与荷叶饼、甜面酱、京八件、密云甘栗、柿子和冰糖葫芦置于暖木桌，背景是砖墙与挂炉",
    ariaLabel: "北京精选，全聚德炉火烤鸭与荷叶饼、京八件、密云甘栗、柿子、冰糖葫芦组成京味桌面",
    background: "#F8F1E6",
    overlay:
      "linear-gradient(90deg,rgba(248,241,230,0.99) 0%,rgba(248,241,230,0.985) 18%,rgba(248,241,230,0.95) 30%,rgba(248,241,230,0.86) 40%,rgba(248,241,230,0.66) 50%,rgba(248,241,230,0.38) 60%,rgba(248,241,230,0.14) 70%,rgba(248,241,230,0.03) 78%,rgba(248,241,230,0) 85%)",
    shadow: "0 14px 32px rgba(154,59,38,0.16)",
    theme: BEIJING_THEME,
  },
  {
    slug: "zhejiang",
    title: "浙江精选",
    eyebrow: "越地鉴湖 · 黄酒陈香",
    lines: ["一坛陈香，", "温润江南味。"],
    cta: "查看浙江精选",
    image: ZHEJIANG_BRAND_HERO,
    imageAlt: "古越龙山绍兴黄酒酒坛与青瓷酒盏、大闸蟹、龙井茶、金华火腿、粽子置于江南木桌，窗外是鉴湖茶山与梅花",
    ariaLabel: "浙江精选，古越龙山绍兴黄酒与青瓷酒盏、大闸蟹、龙井、金华火腿、粽子组成江南桌面",
    background: "#F4F1E6",
    overlay:
      "linear-gradient(90deg,rgba(244,241,230,0.99) 0%,rgba(244,241,230,0.985) 18%,rgba(244,241,230,0.95) 30%,rgba(244,241,230,0.86) 40%,rgba(244,241,230,0.66) 50%,rgba(244,241,230,0.38) 60%,rgba(244,241,230,0.14) 70%,rgba(244,241,230,0.03) 78%,rgba(244,241,230,0) 85%)",
    shadow: "0 14px 32px rgba(63,107,90,0.16)",
    theme: ZHEJIANG_THEME,
  },
  {
    slug: "yunnan",
    title: "云南精选",
    eyebrow: "云岭茶山 · 陈香醇厚",
    lines: ["一饼陈香，", "山野气韵长。"],
    cta: "查看云南精选",
    image: YUNNAN_BRAND_HERO,
    imageAlt: "大益普洱熟茶饼与咖啡豆、宣威火腿、鲜花、野生菌、石榴置于高原木桌，窗外是云岭茶山",
    ariaLabel: "云南精选，大益普洱熟茶饼与咖啡豆、宣威火腿、鲜花、野生菌、石榴组成云岭桌面",
    background: "#F5EEE2",
    overlay:
      "linear-gradient(90deg,rgba(245,238,226,0.99) 0%,rgba(245,238,226,0.985) 18%,rgba(245,238,226,0.95) 30%,rgba(245,238,226,0.86) 40%,rgba(245,238,226,0.66) 50%,rgba(245,238,226,0.38) 60%,rgba(245,238,226,0.14) 70%,rgba(245,238,226,0.03) 78%,rgba(245,238,226,0) 85%)",
    shadow: "0 14px 32px rgba(95,53,38,0.18)",
    theme: YUNNAN_THEME,
  },
  {
    slug: "hainan",
    title: "海南精选",
    eyebrow: "椰岛海风 · 清甜椰香",
    lines: ["一颗椰糖，", "海风清甜香。"],
    cta: "查看海南精选",
    image: HAINAN_BRAND_HERO,
    imageAlt: "春光椰子糖与新鲜椰子、兴隆咖啡、文昌鸡、儋州粽子、芒果置于椰林木桌，窗外是海岛椰林与海面",
    ariaLabel: "海南精选，春光椰子糖与新鲜椰子、兴隆咖啡、文昌鸡、儋州粽子、芒果组成椰岛桌面",
    background: "#F7F3E8",
    overlay:
      "linear-gradient(90deg,rgba(247,243,232,0.99) 0%,rgba(247,243,232,0.985) 18%,rgba(247,243,232,0.95) 30%,rgba(247,243,232,0.86) 40%,rgba(247,243,232,0.66) 50%,rgba(247,243,232,0.38) 60%,rgba(247,243,232,0.14) 70%,rgba(247,243,232,0.03) 78%,rgba(247,243,232,0) 85%)",
    shadow: "0 14px 32px rgba(28,110,90,0.16)",
    theme: HAINAN_THEME,
  },
  {
    slug: "fujian",
    title: "福建精选",
    eyebrow: "闽山闽水 · 茶香海味",
    lines: ["一盏兰香，", "山海入席来。"],
    cta: "查看福建精选",
    image: FUJIAN_BRAND_HERO,
    imageAlt: "八马安溪铁观音素面茶罐与青瓷茶盏、佛跳墙、福州鱼丸、肉燕、荔枝置于闽南红砖窗前",
    ariaLabel: "福建精选，八马安溪铁观音与佛跳墙、福州鱼丸、肉燕、荔枝组成闽南山海桌面",
    background: "#F5F1E4",
    overlay:
      "linear-gradient(90deg,rgba(245,241,228,0.99) 0%,rgba(245,241,228,0.985) 18%,rgba(245,241,228,0.95) 30%,rgba(245,241,228,0.86) 40%,rgba(245,241,228,0.66) 50%,rgba(245,241,228,0.38) 60%,rgba(245,241,228,0.14) 70%,rgba(245,241,228,0.03) 78%,rgba(245,241,228,0) 85%)",
    shadow: "0 14px 32px rgba(111,123,69,0.16)",
    theme: FUJIAN_THEME,
  },
  {
    slug: "shaanxi",
    title: "陕西精选",
    eyebrow: "秦川厚土 · 凤香长安",
    lines: ["一坛凤香，", "长安烟火长。"],
    cta: "查看陕西精选",
    image: SHAANXI_BRAND_HERO,
    imageAlt: "西凤酒与瓷杯、肉夹馍、羊肉泡馍、凉皮、甑糕、洛川苹果、狗头枣置于长安城墙前的暖木桌",
    ariaLabel: "陕西精选，西凤酒与肉夹馍、羊肉泡馍、凉皮、甑糕、洛川苹果、狗头枣组成长安桌面",
    background: "#F7F0E2",
    overlay:
      "linear-gradient(90deg,rgba(247,240,226,0.99) 0%,rgba(247,240,226,0.985) 18%,rgba(247,240,226,0.95) 30%,rgba(247,240,226,0.86) 40%,rgba(247,240,226,0.66) 50%,rgba(247,240,226,0.38) 60%,rgba(247,240,226,0.14) 70%,rgba(247,240,226,0.03) 78%,rgba(247,240,226,0) 85%)",
    shadow: "0 14px 32px rgba(165,106,47,0.18)",
    theme: SHAANXI_THEME,
  },
  {
    slug: "guangdong",
    title: "广东精选",
    eyebrow: "岭南骑楼 · 广式烟火",
    lines: ["一煲腊味，", "老广家常香。"],
    cta: "查看广东精选",
    image: GUANGDONG_BRAND_HERO,
    imageAlt: "皇上皇广式腊肠煲仔饭与虾饺、烧卖、叉烧包、烧鹅、荔枝、陈皮置于岭南骑楼窗前",
    ariaLabel: "广东精选，皇上皇广式腊肠煲仔饭与虾饺、烧卖、叉烧包、烧鹅、荔枝、陈皮组成岭南桌面",
    background: "#F8F0E8",
    overlay:
      "linear-gradient(90deg,rgba(248,240,232,0.99) 0%,rgba(248,240,232,0.985) 18%,rgba(248,240,232,0.95) 30%,rgba(248,240,232,0.86) 40%,rgba(248,240,232,0.66) 50%,rgba(248,240,232,0.38) 60%,rgba(248,240,232,0.14) 70%,rgba(248,240,232,0.03) 78%,rgba(248,240,232,0) 85%)",
    shadow: "0 14px 32px rgba(178,58,74,0.16)",
    theme: GUANGDONG_THEME,
  },
  {
    slug: "tianjin",
    title: "天津精选",
    eyebrow: "津门故里 · 麻花酥香",
    lines: ["一根麻花，", "津味酥脆香。"],
    cta: "查看天津精选",
    image: provinceHero("tianjin"),
    imageAlt: "桂发祥十八街麻花与狗不理包子、耳朵眼炸糕、煎饼馃子、板栗置于海河边暖木桌，背景是天津意式风情区与解放桥",
    ariaLabel: "天津精选，桂发祥十八街麻花与狗不理包子、耳朵眼炸糕、煎饼馃子、板栗组成津门桌面",
    background: "#F8F1E4",
    overlay: provinceCardOverlay("#F8F1E4"),
    shadow: provinceCardShadow("#C08A45"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.tianjin,
  },
  {
    slug: "hebei",
    title: "河北精选",
    eyebrow: "燕赵厚土 · 太行风物",
    lines: ["一捧核桃，", "太行醇香长。"],
    cta: "查看河北精选",
    image: provinceHero("hebei"),
    imageAlt: "六个核桃核桃乳与整颗核桃、核桃仁、驴肉火烧、赵州雪花梨、唐山麻糖、承德板栗置于赵州桥前暖木桌",
    ariaLabel: "河北精选，六个核桃核桃乳与核桃、驴肉火烧、赵州雪花梨、唐山麻糖、承德板栗组成燕赵桌面",
    background: "#F3F1E7",
    overlay: provinceCardOverlay("#F3F1E7"),
    shadow: provinceCardShadow("#4F6B52"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.hebei,
  },
  {
    slug: "shanxi",
    title: "山西精选",
    eyebrow: "晋地山河 · 汾酒清香",
    lines: ["一坛汾香，", "晋味千年长。"],
    cta: "查看山西精选",
    image: provinceHero("shanxi"),
    imageAlt: "汾酒青花瓷瓶与平遥牛肉、刀削面、太谷饼、老陈醋、沁州黄小米置于平遥古城窗前",
    ariaLabel: "山西精选，汾酒与平遥牛肉、刀削面、太谷饼、老陈醋、沁州黄小米组成晋地桌面",
    background: "#F2F4EE",
    overlay: provinceCardOverlay("#F2F4EE"),
    shadow: provinceCardShadow("#4F7F7A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.shanxi,
  },
  {
    slug: "inner-mongolia",
    title: "内蒙古精选",
    eyebrow: "草原辽阔 · 乳香飘远",
    lines: ["一碗奶香，", "草原风味长。"],
    cta: "查看内蒙古精选",
    image: provinceHero("inner-mongolia"),
    imageAlt: "伊利草原牛奶与奶豆腐、奶皮子、风干牛肉、炒米、奶茶、手把肉置于草原蒙古包前",
    ariaLabel: "内蒙古精选，伊利牛奶与奶豆腐、奶皮子、风干牛肉、炒米、奶茶、手把肉组成草原桌面",
    background: "#F6F2E6",
    overlay: provinceCardOverlay("#F6F2E6"),
    shadow: provinceCardShadow("#4F7A3A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES["inner-mongolia"],
  },
  {
    slug: "liaoning",
    title: "辽宁精选",
    eyebrow: "辽海之滨 · 山海鲜味",
    lines: ["一只海参，", "辽海深鲜味。"],
    cta: "查看辽宁精选",
    image: provinceHero("liaoning"),
    imageAlt: "獐子岛海参菜品与沟帮子熏鸡、盘锦大米、丹东草莓、大连鲍鱼、老龙口白酒置于大连海岸礁石旁",
    ariaLabel: "辽宁精选，獐子岛海参与沟帮子熏鸡、盘锦大米、丹东草莓、大连鲍鱼、老龙口白酒组成辽海桌面",
    background: "#F1F4F5",
    overlay: provinceCardOverlay("#F1F4F5"),
    shadow: provinceCardShadow("#2F6B8A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.liaoning,
  },
  {
    slug: "jilin",
    title: "吉林精选",
    eyebrow: "长白林海 · 人参故乡",
    lines: ["一支山参，", "长白草木香。"],
    cta: "查看吉林精选",
    image: provinceHero("jilin"),
    imageAlt: "长白山人参放在木托盘上，配延边辣白菜、吉林大米、松子、蓝莓、鹿茸片，背景是长白山雪林木屋",
    ariaLabel: "吉林精选，长白山人参与延边辣白菜、吉林大米、松子、蓝莓、鹿茸片组成长白桌面",
    background: "#F3F1E6",
    overlay: provinceCardOverlay("#F3F1E6"),
    shadow: provinceCardShadow("#2F5D4A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.jilin,
  },
  {
    slug: "shanghai",
    title: "上海精选",
    eyebrow: "海上繁华 · 弄堂甜香",
    lines: ["一颗奶糖，", "海派童年甜。"],
    cta: "查看上海精选",
    image: provinceHero("shanghai"),
    imageAlt: "大白兔奶糖般的白色牛轧糖块与梨膏糖、五香豆、南翔小笼、生煎、蟹壳黄置于石库门弄堂窗前",
    ariaLabel: "上海精选，大白兔奶糖与梨膏糖、五香豆、南翔小笼、生煎、蟹壳黄组成海派桌面",
    background: "#F4F1EA",
    overlay: provinceCardOverlay("#F4F1EA"),
    shadow: provinceCardShadow("#5B6B7A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.shanghai,
  },
  {
    slug: "jiangsu",
    title: "江苏精选",
    eyebrow: "江南水乡 · 运河风物",
    lines: ["一坛洋河，", "江南绵柔香。"],
    cta: "查看江苏精选",
    image: `${provinceHero("jiangsu")}?v=2`,
    imageAlt: "洋河蓝色经典风格的青花酒瓶与阳澄湖大闸蟹、南京盐水鸭、扬州炒饭、无锡酱排骨、苏州糕团、碧螺春置于江南水乡窗前",
    ariaLabel: "江苏精选，洋河酒与阳澄湖大闸蟹、南京盐水鸭、扬州炒饭、无锡酱排骨、苏州糕团、碧螺春组成江南桌面",
    background: "#F2F4F7",
    overlay: provinceCardOverlay("#F2F4F7"),
    shadow: provinceCardShadow("#3F6B9F"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.jiangsu,
  },
  {
    slug: "anhui",
    title: "安徽精选",
    eyebrow: "徽州山水 · 古井陈香",
    lines: ["一坛古井，", "徽州岁月长。"],
    cta: "查看安徽精选",
    image: provinceHero("anhui"),
    imageAlt: "古井贡酒红金酒瓶与徽州臭鳜鱼、毛豆腐、黄山毛峰、符离集烧鸡、砀山梨置于徽派白墙黑瓦前",
    ariaLabel: "安徽精选，古井贡酒与徽州臭鳜鱼、毛豆腐、黄山毛峰、符离集烧鸡、砀山梨组成徽州桌面",
    background: "#F4F1E8",
    overlay: provinceCardOverlay("#F4F1E8"),
    shadow: provinceCardShadow("#4B4A45"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.anhui,
  },
  {
    slug: "jiangxi",
    title: "江西精选",
    eyebrow: "赣鄱大地 · 瓷都茶香",
    lines: ["一块猴姑，", "赣鄱米香长。"],
    cta: "查看江西精选",
    image: provinceHero("jiangxi"),
    imageAlt: "江中猴姑饼干般的金黄圆饼与赣南脐橙、南昌拌粉、瓦罐汤、庐山云雾茶、南丰蜜桔置于景德镇瓷窑窗前",
    ariaLabel: "江西精选，江中猴姑饼干与赣南脐橙、南昌拌粉、瓦罐汤、庐山云雾茶、南丰蜜桔组成赣鄱桌面",
    background: "#F2F3EC",
    overlay: provinceCardOverlay("#F2F3EC"),
    shadow: provinceCardShadow("#5B8A8A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.jiangxi,
  },
  {
    slug: "shandong",
    title: "山东精选",
    eyebrow: "齐鲁大地 · 山海麦香",
    lines: ["一杯青啤，", "齐鲁麦香长。"],
    cta: "查看山东精选",
    image: provinceHero("shandong"),
    imageAlt: "青岛啤酒风格的绿色玻璃瓶与啤酒杯、德州扒鸡、烟台苹果、章丘大葱、周村烧饼、潍坊萝卜置于青岛海岸红瓦屋顶前",
    ariaLabel: "山东精选，青岛啤酒与德州扒鸡、烟台苹果、章丘大葱、周村烧饼、潍坊萝卜组成齐鲁桌面",
    background: "#F4F1E5",
    overlay: provinceCardOverlay("#F4F1E5"),
    shadow: provinceCardShadow("#1F6B4F"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.shandong,
  },
  {
    slug: "henan",
    title: "河南精选",
    eyebrow: "中原厚土 · 麦香万里",
    lines: ["一根火腿，", "中原家常香。"],
    cta: "查看河南精选",
    image: provinceHero("henan"),
    imageAlt: "双汇火腿肠切片与烩面、胡辣汤、道口烧鸡、开封灌汤包、铁棍山药、新郑红枣置于古城墙与麦田前",
    ariaLabel: "河南精选，双汇火腿肠与烩面、胡辣汤、道口烧鸡、开封灌汤包、铁棍山药、新郑红枣组成中原桌面",
    background: "#F7F0E2",
    overlay: provinceCardOverlay("#F7F0E2"),
    shadow: provinceCardShadow("#8E5A2B"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.henan,
  },
  {
    slug: "hubei",
    title: "湖北精选",
    eyebrow: "荆楚大地 · 江湖鲜香",
    lines: ["一盒鸭脖，", "荆楚麻辣香。"],
    cta: "查看湖北精选",
    image: provinceHero("hubei"),
    imageAlt: "周黑鸭卤鸭脖与热干面、武昌鱼、莲藕排骨汤、孝感麻糖、秭归脐橙置于黄鹤楼与长江窗前",
    ariaLabel: "湖北精选，周黑鸭卤鸭脖与热干面、武昌鱼、莲藕排骨汤、孝感麻糖、秭归脐橙组成荆楚桌面",
    background: "#F3F1E6",
    overlay: provinceCardOverlay("#F3F1E6"),
    shadow: provinceCardShadow("#5B7A5A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.hubei,
  },
  {
    slug: "hunan",
    title: "湖南精选",
    eyebrow: "潇湘大地 · 辣椒鲜香",
    lines: ["一口鸭脖，", "潇湘热辣香。"],
    cta: "查看湖南精选",
    image: provinceHero("hunan"),
    imageAlt: "绝味鸭脖与臭豆腐、剁椒鱼头、湘西腊肉、糖油粑粑、米粉、君山银针置于张家界山峰窗前",
    ariaLabel: "湖南精选，绝味鸭脖与臭豆腐、剁椒鱼头、湘西腊肉、糖油粑粑、米粉、君山银针组成潇湘桌面",
    background: "#F8F0E6",
    overlay: provinceCardOverlay("#F8F0E6"),
    shadow: provinceCardShadow("#B23A2B"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.hunan,
  },
  {
    slug: "chongqing",
    title: "重庆精选",
    eyebrow: "山城雾都 · 火锅江湖",
    lines: ["一包榨菜，", "山城麻辣香。"],
    cta: "查看重庆精选",
    image: provinceHero("chongqing"),
    imageAlt: "乌江榨菜般的金黄榨菜丝与重庆火锅、小面、毛血旺、酸辣粉、陈麻花置于山城夜景前",
    ariaLabel: "重庆精选，乌江榨菜与重庆火锅、小面、毛血旺、酸辣粉、陈麻花组成山城桌面",
    background: "#F8EFE4",
    overlay: provinceCardOverlay("#F8EFE4"),
    shadow: provinceCardShadow("#C04A2F"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.chongqing,
  },
  {
    slug: "sichuan",
    title: "四川精选",
    eyebrow: "天府之国 · 蜀味悠长",
    lines: ["一杯五粮，", "天府浓香长。"],
    cta: "查看四川精选",
    image: provinceHero("sichuan"),
    imageAlt: "五粮液风格的透明水晶酒瓶与四川火锅、担担面、麻辣兔头、腊肉、郫县豆瓣置于成都竹椅茶馆前",
    ariaLabel: "四川精选，五粮液与四川火锅、担担面、麻辣兔头、腊肉、郫县豆瓣组成天府桌面",
    background: "#F8EFE6",
    overlay: provinceCardOverlay("#F8EFE6"),
    shadow: provinceCardShadow("#A6322A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.sichuan,
  },
  {
    slug: "gansu",
    title: "甘肃精选",
    eyebrow: "丝路古道 · 敦煌风物",
    lines: ["一碗牛肉面，", "丝路麦香长。"],
    cta: "查看甘肃精选",
    image: provinceHero("gansu"),
    imageAlt: "马子禄兰州牛肉面与手抓羊肉、兰州百合、白兰瓜、杏皮水、枸杞置于敦煌沙漠与烽燧前",
    ariaLabel: "甘肃精选，马子禄兰州牛肉面与手抓羊肉、兰州百合、白兰瓜、杏皮水、枸杞组成丝路桌面",
    background: "#F7F1E3",
    overlay: provinceCardOverlay("#F7F1E3"),
    shadow: provinceCardShadow("#C09A5A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.gansu,
  },
  {
    slug: "qinghai",
    title: "青海精选",
    eyebrow: "青海湖畔 · 高原牧歌",
    lines: ["一杯青稞，", "高原青草香。"],
    cta: "查看青海精选",
    image: provinceHero("qinghai"),
    imageAlt: "天佑德青稞酒与牦牛肉、青海湖酸奶、酿皮、甜醅、枸杞、冬虫夏草置于青海湖与经幡前",
    ariaLabel: "青海精选，天佑德青稞酒与牦牛肉、青海湖酸奶、酿皮、甜醅、枸杞、冬虫夏草组成高原桌面",
    background: "#F1F6F7",
    overlay: provinceCardOverlay("#F1F6F7"),
    shadow: provinceCardShadow("#2F7F9E"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.qinghai,
  },
  {
    slug: "ningxia",
    title: "宁夏精选",
    eyebrow: "贺兰山下 · 塞上江南",
    lines: ["一把枸杞，", "塞上红宝香。"],
    cta: "查看宁夏精选",
    image: provinceHero("ningxia"),
    imageAlt: "百瑞源枸杞与盐池滩羊、贺兰山葡萄酒、沙湖大鱼头、硒砂瓜置于贺兰山与长城前",
    ariaLabel: "宁夏精选，百瑞源枸杞与盐池滩羊、贺兰山葡萄酒、沙湖大鱼头、硒砂瓜组成塞上桌面",
    background: "#F6F0E7",
    overlay: provinceCardOverlay("#F6F0E7"),
    shadow: provinceCardShadow("#6B3A5E"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.ningxia,
  },
  {
    slug: "taiwan",
    title: "台湾精选",
    eyebrow: "宝岛风情 · 山海滋味",
    lines: ["一块凤梨酥，", "宝岛甜香长。"],
    cta: "查看台湾精选",
    image: provinceHero("taiwan"),
    imageAlt: "微热山丘凤梨酥与珍珠奶茶、牛肉面、卤肉饭、太阳饼、高山茶、凤梨置于阿里山茶园与台北天际线前",
    ariaLabel: "台湾精选，微热山丘凤梨酥与珍珠奶茶、牛肉面、卤肉饭、太阳饼、高山茶、凤梨组成宝岛桌面",
    background: "#F7F1E5",
    overlay: provinceCardOverlay("#F7F1E5"),
    shadow: provinceCardShadow("#8A5A3A"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.taiwan,
  },
  {
    slug: "hong-kong",
    title: "香港精选",
    eyebrow: "维港两岸 · 港式烟火",
    lines: ["一盒美心，", "港式团圆香。"],
    cta: "查看香港精选",
    image: provinceHero("hong-kong"),
    imageAlt: "美心月饼般的广式月饼与虾饺、烧鹅、蛋挞、菠萝包、丝袜奶茶、老婆饼置于维多利亚港与叮叮车前",
    ariaLabel: "香港精选，美心月饼与虾饺、烧鹅、蛋挞、菠萝包、丝袜奶茶、老婆饼组成维港桌面",
    background: "#F1F4F6",
    overlay: provinceCardOverlay("#F1F4F6"),
    shadow: provinceCardShadow("#2F5F8F"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES["hong-kong"],
  },
  {
    slug: "macau",
    title: "澳门精选",
    eyebrow: "濠江小城 · 葡韵手信",
    lines: ["一块杏仁饼，", "澳门街巷香。"],
    cta: "查看澳门精选",
    image: provinceHero("macau"),
    imageAlt: "钜记饼家杏仁饼与葡挞、猪肉干、花生糖、水蟹粥、非洲鸡置于澳门议事亭前地与葡式碎石路前",
    ariaLabel: "澳门精选，钜记饼家杏仁饼与葡挞、猪肉干、花生糖、水蟹粥、非洲鸡组成濠江桌面",
    background: "#F8F0E6",
    overlay: provinceCardOverlay("#F8F0E6"),
    shadow: provinceCardShadow("#A63A2F"),
    theme: MIBAN_EXTRA_PROVINCE_THEMES.macau,
  },
];

function ProvinceTextPreviewCard({
  config,
  onClick,
  viewCount,
}: PreviewCardProps & { config: ProvinceTextCardConfig }) {
  const { slug, theme } = config;
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid={`brand-card-${slug}`}
      data-brand-slug={slug}
      style={{
        background: config.background,
        clipPath: "inset(0 round 22px)",
        boxShadow: config.shadow,
      }}
      aria-label={config.ariaLabel}
    >
      <MibanImage
        variant="card"
        src={config.image}
        alt={config.imageAlt}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        loading="eager"
        priority
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: config.overlay }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px]" style={{ color: theme.muted }}>
              {config.eyebrow}
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`} style={{ color: theme.navy }}>
            {config.title}
          </h3>
          <p className="mt-2 text-[11px] leading-[18px]" style={{ color: theme.muted }}>
            {config.lines[0]}<br />{config.lines[1]}
          </p>
        </div>
        <Link
          href={`/p/proj_hzxm2t/limited/${slug}`}
          onClick={onClick}
          data-testid={`brand-cta-${slug}`}
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} text-[#FFF9F0] transition-[filter] hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.985]`}
          style={{ background: theme.primary, outlineColor: theme.primary }}
        >
          {config.cta}
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug={slug} viewCount={viewCount} />
    </article>
  );
}

function SpainSelectionPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      id="brand-spain"
      className={`${BRAND_CARD_FRAME_CLASS} isolate scroll-mt-[68px]`}
      data-testid="brand-card-spain"
      data-brand-slug="spain"
      style={{
        background: "#F7EFE3",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(111,31,36,0.14)",
      }}
      aria-label="西班牙精选，红酒与伊比利亚火腿酒窖品鉴场景"
    >
      <MibanImage
        variant="card"
        src={SPAIN_SELECTION_STAGE}
        alt="西班牙红酒、整条伊比利亚火腿与ALJOMAR包装错落置于暖阳酒窖品鉴台"
        data-testid="spain-selection-stage"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,rgba(250,244,233,0.99) 0%,rgba(250,244,233,0.96) 26%,rgba(250,244,233,0.84) 39%,rgba(250,244,233,0.32) 52%,rgba(250,244,233,0) 65%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex items-center gap-2">
            <MibanImage
              variant="icon"
              src={SPAIN_SELECTION_FLAG}
              alt="圆形西班牙国旗，右上角红金R1标记"
              data-testid="spain-selection-flag"
              className="h-[68px] w-[68px] shrink-0 object-contain"
              loading="lazy"
            />
            <p className="text-[11px] font-medium leading-[18px] tracking-[0.04em] text-[#806858]">
              伊比利亚风味<br />地中海好物
            </p>
          </div>
          <h3 className={`mt-1.5 ${BRAND_CARD_TITLE_CLASS} text-[#831C25]`}>
            西班牙精选
          </h3>
          <p className="mt-1.5 text-[11px] leading-[18px] text-[#806858]">
            火腿与红酒为主，<br />甄选西班牙风味好物。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/spain"
          onClick={onClick}
          data-testid="brand-cta-spain"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-[#831C25] text-white transition-colors hover:bg-[#701720] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#831C25]`}
        >
          查看西班牙精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="spain" viewCount={viewCount} />
    </article>
  );
}

/** 完整的已批准3:2国别卡片不裁切；只有图中胶囊入口对应的真实Link能导航和计数。 */
function CountrySelectionCard({
  country,
  onClick,
  viewCount,
  isPreparing = false,
}: PreviewCardProps & { country: MibanCountryCollection; isPreparing?: boolean }) {
  return <article
    id={`brand-${country.slug}`}
    data-testid={`brand-card-${country.slug}`}
    data-brand-slug={country.slug}
    aria-label={`${country.title}，${country.description}`}
    className="relative isolate aspect-[3/2] w-full min-w-0 scroll-mt-[68px] overflow-hidden rounded-[22px]"
    style={{ background: country.background, boxShadow: "0 14px 32px rgba(80,60,40,0.12)" }}
  >
    <MibanImage variant="card" src={getMibanCountryCardImage(country.slug)} alt={`${country.title}，圆形国旗右上角红金R1标记；${country.description}`}
      className="pointer-events-none absolute inset-0 h-full w-full object-contain" loading="lazy" />
    <h3 className="sr-only">{country.title}</h3>
    {isPreparing ? (
      <button
        type="button"
        onClick={() => toast.info(`${country.title}正在筹备中，敬请期待`)}
        data-testid={`brand-cta-${country.slug}`}
        aria-label={`${country.title}筹备中，敬请期待`}
        className="absolute z-10 flex cursor-default items-center justify-center rounded-full border border-[#D9C9B6] bg-[#FBF7F1] text-[11px] font-semibold tracking-wide text-[#7A5B3E] shadow-sm"
        style={{ left: "4.8%", top: "77%", width: country.ctaWidth, height: "15.5%" }}
      >
        筹备中
      </button>
    ) : (
      <Link href={`/p/proj_hzxm2t/limited/${country.slug}`}
        onClick={onClick} data-testid={`brand-cta-${country.slug}`} aria-label={`查看${country.title}`}
        className="absolute z-10 cursor-pointer rounded-full active:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ left: "4.8%", top: "77%", width: country.ctaWidth, height: "15.5%", outlineColor: country.accent }}
      ><span className="sr-only">查看{country.title}</span></Link>
    )}
    <AttentionCount brandSlug={country.slug} viewCount={viewCount} />
  </article>;
}

function AmwayDailyPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-amway"
      data-brand-slug="amway"
      style={{
        background: "#243B72",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(36,59,114,0.20)",
      }}
      aria-label="安利日用精选，AI产品场景预览"
    >
      <MibanImage
        variant="card"
        src={AMWAY_DAILY_PRODUCTS_STAGE}
        alt="安利牙膏横放，丝婷、雅蜜与优生活日用品错落陈列于窗边浅木层架"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,#243B72 0%,rgba(36,59,114,0.98) 26%,rgba(56,83,154,0.90) 41%,rgba(56,83,154,0.48) 55%,rgba(56,83,154,0.10) 69%,rgba(56,83,154,0) 80%)",
        }}
      />
      <div className={`${BRAND_CARD_CONTENT_CLASS} text-white`}>
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-[34px] w-[64px] shrink-0 items-center justify-center rounded-[3px] bg-white px-1.5 py-1">
              <MibanImage
                variant="icon"
                src={AMWAY_OFFICIAL_LOGO}
                alt="安利官网原始品牌标识"
                className="h-full w-full object-contain"
                loading="lazy"
              />
            </div>
            <p className="min-w-0 text-[11px] font-medium leading-[17px] text-white/80">
              个人护理 ·<br />家居清洁
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`}>
            安利日用精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px] text-white/80">
            洁净日常，<br />舒适相伴。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/amway"
          onClick={onClick}
          data-testid="brand-cta-amway"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-white text-[#243B72] transition-colors hover:bg-[#EDF2FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.985]`}
        >
          查看日用精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="amway" viewCount={viewCount} />
    </article>
  );
}

function MaryKayBeautyPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-marykay"
      data-brand-slug="marykay"
      style={{
        background: "#F6E6E5",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(152,83,97,0.14)",
      }}
      aria-label="玫琳凯美肤精选，AI产品场景预览"
    >
      <MibanImage
        variant="card"
        src={MARYKAY_BEAUTY_PRODUCTS_STAGE}
        alt="玫琳凯幻时5X精华水、精华乳与眼霜斜向平铺于香槟柔粉丝缎"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: "linear-gradient(90deg,rgba(247,232,232,0.98) 0%,rgba(247,232,232,0.93) 28%,rgba(247,232,232,0.75) 41%,rgba(247,232,232,0.25) 55%,rgba(247,232,232,0) 69%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex items-center gap-2">
            <MibanImage
              variant="icon"
              src={MARYKAY_OFFICIAL_LOGO}
              alt="玫琳凯官网原始品牌标识"
              className="h-[34px] w-[64px] shrink-0 object-contain"
              loading="lazy"
            />
            <p className="min-w-0 text-[11px] font-medium leading-[17px] text-[#79575E]">
              幻时5X<br />护肤系列
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS} text-[#21201F]`}>
            玫琳凯美肤精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px] text-[#845561]">
            细致呵护，<br />绽放光采。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/marykay"
          onClick={onClick}
          data-testid="brand-cta-marykay"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-[#9C5867] text-white transition-colors hover:bg-[#874A58] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9C5867] active:scale-[0.985]`}
        >
          查看美肤精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="marykay" viewCount={viewCount} />
    </article>
  );
}

function NuSkinBeautyPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-nuskin"
      data-brand-slug="nuskin"
      style={{
        background: "#EDF5F6",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(24,116,132,0.14)",
      }}
      aria-label="如新美肤精选，AI产品场景预览"
    >
      <MibanImage
        variant="card"
        src={NUSKIN_BEAUTY_PRODUCTS_STAGE}
        alt="如新新动机iO、平衡净肤露、斜卧眼霜与眼部护理导头置于透明玻璃和弧线光影中"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: "linear-gradient(90deg,rgba(239,246,247,0.98) 0%,rgba(239,246,247,0.94) 28%,rgba(239,246,247,0.79) 41%,rgba(239,246,247,0.30) 55%,rgba(239,246,247,0) 69%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex items-center gap-2">
            <MibanImage
              variant="icon"
              src={NUSKIN_OFFICIAL_LOGO}
              alt="如新官网原始品牌标识"
              className="h-[34px] w-[34px] shrink-0 object-contain"
              loading="lazy"
            />
            <p className="min-w-0 text-[11px] font-medium leading-[17px] text-[#425A67]">
              科技美肤 ·<br />净肤护理
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS} text-[#243D4A]`}>
            如新美肤精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px] text-[#425A67]">
            洁净养护，<br />细致每一天。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/nuskin"
          onClick={onClick}
          data-testid="brand-cta-nuskin"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-[#198E9E] text-white transition-colors hover:bg-[#137D8C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#198E9E] active:scale-[0.985]`}
        >
          查看美肤精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="nuskin" viewCount={viewCount} />
    </article>
  );
}

function JianghaiFreshPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-jianghai"
      data-brand-slug="jianghai"
      style={{
        background: "#2A555A",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(22,63,72,0.16)",
      }}
      aria-label="江海鲜选，江海鲜货与日料刺身场景预览"
    >
      <MibanImage
        variant="card"
        src={JIANGHAI_FRESH_SELECTION_STAGE}
        alt="上层澳洲岩龙虾、帝王蟹、东星斑与虾贝鲜货，下层整鱼日料、海胆和黑鱼子酱错落陈列"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0 md:hidden"
        style={{
          background:
            "linear-gradient(90deg,rgba(42,85,90,0.98) 0%,rgba(42,85,90,0.96) 26%,rgba(42,85,90,0.86) 43%,rgba(42,85,90,0.42) 58%,rgba(42,85,90,0.04) 76%,rgba(42,85,90,0) 86%)",
        }}
      />
      <div className={`${BRAND_CARD_CONTENT_CLASS} text-white`}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px] text-white/80">
              鱼虾蟹贝 · 江海风味
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`}>江海鲜选</h3>
          <p className="mt-2 text-[11px] leading-[18px] text-white/80">
            甄选江海好味，<br />丰富日常餐桌。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/jianghai"
          onClick={onClick}
          data-testid="brand-cta-jianghai"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-[#163F48] text-white transition-colors hover:bg-[#12363E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.985]`}
        >
          查看江海鲜选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="jianghai" viewCount={viewCount} />
    </article>
  );
}

function GuangxiSelectionPreviewCard({ onClick, viewCount }: PreviewCardProps) {
  return (
    <article
      className={`${BRAND_CARD_FRAME_CLASS} isolate`}
      data-testid="brand-card-guangxi"
      data-brand-slug="guangxi"
      style={{
        background: "#F4E9D8",
        clipPath: "inset(0 round 22px)",
        boxShadow: "0 14px 32px rgba(122,75,42,0.14)",
      }}
      aria-label="广西精选，六堡茶、柿饼、罗汉果、海鸭蛋与北部湾干贝陈列预览"
    >
      <MibanImage
        variant="card"
        src={GUANGXI_SELECTION_STAGE}
        alt="暖木桌上陈列六堡茶、恭城柿饼、永福罗汉果、北部湾海鸭蛋与干贝"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        loading="lazy"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg,rgba(250,245,236,0.99) 0%,rgba(250,245,236,0.97) 28%,rgba(250,245,236,0.88) 42%,rgba(250,245,236,0.42) 56%,rgba(250,245,236,0.04) 72%,rgba(250,245,236,0) 82%)",
        }}
      />
      <div className={BRAND_CARD_CONTENT_CLASS}>
        <div>
          <div className="flex min-h-[34px] items-center">
            <p className="min-w-0 text-[11px] font-medium leading-[17px]" style={{ color: GUANGXI_THEME.muted }}>
              山海之间 · 桂味精选
            </p>
          </div>
          <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`} style={{ color: GUANGXI_THEME.navy }}>
            广西精选
          </h3>
          <p className="mt-2 text-[11px] leading-[18px]" style={{ color: GUANGXI_THEME.muted }}>
            北部湾海味，<br />八桂茶果香。
          </p>
        </div>
        <Link
          href="/p/proj_hzxm2t/limited/guangxi"
          onClick={onClick}
          data-testid="brand-cta-guangxi"
          className={`mt-3 ${BRAND_CARD_CTA_CLASS} text-white transition-colors hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.985]`}
          style={{ background: GUANGXI_THEME.primary }}
        >
          查看广西精选
          <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
        </Link>
      </div>
      <AttentionCount brandSlug="guangxi" viewCount={viewCount} />
    </article>
  );
}

function AttentionCount({
  brandSlug,
  viewCount,
}: {
  brandSlug: BrandSlug;
  viewCount: number | undefined;
}) {
  return (
    <span
      data-testid={`${brandSlug}-attention`}
      title={MIBAN_D38_ATTENTION_EXPLANATION}
      data-view-count={
        viewCount === undefined ? "unavailable" : String(viewCount)
      }
      className="pointer-events-none absolute bottom-4 right-4 z-20 rounded-md bg-black/35 px-2 py-1 text-right text-[10px] font-normal leading-[14px] text-white/90 [overflow-wrap:anywhere]"
      style={{ maxWidth: "calc(41% - 16px)" }}
    >
      关注 {viewCount === undefined ? "--" : `+${viewCount}`}
    </span>
  );
}

function LimitedProductResultRow({
  item,
  eager = false,
  onAttention,
}: {
  item: MibanProductSearchItem;
  eager?: boolean;
  onAttention: (productKey: string) => void;
}) {
  const isHerbalife = item.collectionSlug === "herbalife";
  const afGiftBadge = useMibanAfGiftBadge();
  const usdtCnyRate = useMibanUsdtCnyRate();
  const herbalifeProduct = isHerbalife
    ? mibanLimitedProducts.find(product => product.key === item.key)
    : undefined;
  const herbalifeSku =
    herbalifeProduct?.skus.find(sku => sku.active) ?? herbalifeProduct?.skus[0];
  const priceU = herbalifeSku ? cnyToU(herbalifeSku.priceCny, usdtCnyRate) : null;
  const isCenteredHam =
    item.collectionSlug === "spain" && item.categoryLabel.includes("火腿");

  if (isHerbalife && herbalifeProduct) {
    return (
      <article className="relative isolate min-w-0">
        <MibanDetailLink
          href={item.href}
          data-product-key={item.key}
          onClick={() => onAttention(item.key)}
          className="hfl-link active:scale-[0.99]"
          style={{ position: "relative" }}
        >
          <HerbalifeListCard
            product={herbalifeProduct}
            sku={herbalifeSku}
            priceU={priceU}
            priority={eager}
            compact
            activityBadge={afGiftBadge.enabled && afGiftBadge.eligible && afGiftBadge.hasProduct(herbalifeProduct.key)}
            renderImage={props => <MibanImage {...props} variant="thumbnail" priority={eager} />}
          />
        </MibanDetailLink>
      </article>
    );
  }

  return (
    <article
      className="relative isolate min-w-0 overflow-hidden rounded-[20px] border shadow-[0_6px_16px_rgba(47,62,62,0.05)]"
      style={{
        borderColor: item.theme.border,
        background: isHerbalife ? "#F4F7EC" : "#FFFFFF",
      }}
    >
      <MibanDetailLink
        href={item.href}
        data-product-key={item.key}
        onClick={() => onAttention(item.key)}
        className={`grid active:scale-[0.99] ${
          isHerbalife
            ? "h-[204px] grid-cols-[minmax(0,1fr)_132px]"
            : "h-[165px] grid-cols-[132px_minmax(0,1fr)]"
        }`}
      >
        <div
          className={`relative min-w-0 overflow-hidden ${isHerbalife ? "order-2" : ""}`}
          style={{ background: isHerbalife ? "#F4F7EC" : item.theme.imageBackground }}
        >
          {!isHerbalife && item.badge && item.collectionSlug !== "spain" && (
            <div
              className="absolute left-0 top-3 z-10 max-w-[calc(100%-8px)] truncate rounded-r-full px-2.5 py-1 text-[9px] font-bold text-white"
              style={{ background: item.theme.accent }}
            >
              {item.badge}
            </div>
          )}
          {!isHerbalife && (
            <MibanProductActivityBadge
              productKey={item.key}
              imageUrl={item.image}
              size={64}
              reservedCorners={item.badge && item.collectionSlug !== "spain" ? ["top-left"] : []}
            />
          )}
          <MibanImage
            variant="thumbnail"
            src={item.image}
            alt={item.title}
            className={`h-full w-full ${
              isCenteredHam
                ? "object-contain object-center"
                : item.imageFit === "contain"
                  ? "object-contain p-3"
                  : "object-cover"
            }`}
            style={{ objectPosition: item.imagePosition ?? "center" }}
            loading={eager ? "eager" : "lazy"}
          />
        </div>
        <div className={`flex min-w-0 flex-col justify-between px-3.5 py-3 ${isHerbalife ? "order-1" : ""}`}>
          <div>
            <p className="truncate text-[10px] font-bold" style={{ color: item.theme.primary }}>{item.categoryLabel}</p>
            <h3 className="mt-1 line-clamp-1 text-[15px] font-extrabold leading-5" style={{ color: item.theme.navy }}>
              {item.title}
            </h3>
            <p className="mt-1 line-clamp-2 text-[11px] leading-4" style={{ color: item.theme.muted }}>{item.subtitle}</p>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <p className="min-w-0 truncate text-[18px] font-extrabold leading-6" style={{ color: item.theme.price }}>
              {item.priceLabel}
            </p>
            <span
              className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-bold"
              style={{ color: item.theme.primary, background: item.theme.surfaceMuted }}
            >
              查看
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.4} />
            </span>
          </div>
        </div>
      </MibanDetailLink>
    </article>
  );
}

function NutritionCategoryCard({
  nutrient,
  active,
  onSelect,
}: {
  nutrient: (typeof mibanNutrientCollections)[number];
  active: boolean;
  onSelect: () => void;
}) {
  const label = nutrient.title.replace("精选", "");
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`relative h-[224px] w-full shrink-0 overflow-hidden rounded-[22px] border text-left transition-shadow ${
        active ? "border-[#2F4F4F]" : "border-[#E8DFD2]"
      }`}
      style={{
        boxShadow: active
          ? "0 0 0 2px rgba(47,79,79,0.16)"
          : "0 6px 16px rgba(47,62,62,0.06)",
      }}
    >
      {nutrient.cardImage && (
        <img
          src={nutrient.cardImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-right"
          loading="lazy"
        />
      )}
      <span
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, rgba(251,247,239,0.99) 0%, rgba(251,247,239,0.96) 34%, rgba(251,247,239,0.78) 52%, rgba(251,247,239,0.12) 72%, rgba(251,247,239,0) 82%)",
        }}
        aria-hidden="true"
      />
      <span className="relative z-10 flex h-full max-w-[58%] flex-col justify-between px-4 py-4">
        <span>
          <span className="flex items-center gap-2.5">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border bg-white/80"
              style={{ color: nutrient.accent, borderColor: `${nutrient.accent}2e` }}
            >
              <NutrientIcon icon={nutrient.icon} size={22} />
            </span>
            <span className="text-[10px] font-semibold tracking-[0.14em] text-[#8D7D6C]">
              {nutrient.index} / 07
            </span>
          </span>
          <span className="mt-3 block text-[10px] tracking-[0.16em] text-[#9A8D7E]">
            {nutrient.english}
          </span>
          <span className="mt-1 block font-serif text-[24px] font-semibold leading-tight text-[#2F3A36]">
            {label}
          </span>
          <span className="mt-1.5 block text-[11px] leading-[18px] text-[#8C6B50]">
            {nutrient.short}
          </span>
        </span>
        <span
          className="inline-flex min-h-8 w-fit items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-bold text-white"
          style={{ backgroundColor: nutrient.accent }}
        >
          查看{label}
          <ChevronRight size={14} strokeWidth={2.4} aria-hidden="true" />
        </span>
      </span>
      {active && (
        <span
          className="absolute right-2.5 top-2.5 z-20 flex h-6 w-6 items-center justify-center rounded-full text-white shadow-sm"
          style={{ backgroundColor: nutrient.accent }}
        >
          <Check size={13} strokeWidth={2.6} aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

function NutritionFilterList({
  selected,
  onSelect,
  availableKeys,
}: {
  selected: Partial<Record<MibanLimitedFilterGroupKey, string[]>>;
  onSelect: (value: string) => void;
  availableKeys?: ReadonlySet<string>;
}) {
  const nutrients = availableKeys
    ? mibanNutrientCollections.filter(nutrient => availableKeys.has(nutrient.key))
    : mibanNutrientCollections;
  return (
    <div className="mt-2 flex flex-col gap-2">
      {nutrients.map(nutrient => (
        <NutritionCategoryCard
          key={nutrient.key}
          nutrient={nutrient}
          active={selected.nutrition?.includes(nutrient.key) ?? false}
          onSelect={() => onSelect(nutrient.key)}
        />
      ))}
    </div>
  );
}

function ActiveFilterBar({
  group,
  selectedValues,
  onSelect,
}: {
  group: (typeof MIBAN_LIMITED_FILTER_GROUPS)[number];
  selectedValues: string[];
  onSelect: (value: string) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    const active = bar?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!bar || !active) return;
    bar.scrollTo({
      left: active.offsetLeft - (bar.clientWidth - active.clientWidth) / 2,
      behavior: "smooth",
    });
  }, [selectedValues]);
  const options = group.key === "nutrition"
    ? mibanNutrientCollections.map(nutrient => ({
        value: nutrient.key,
        label: nutrient.title.replace("精选", ""),
        icon: nutrient.icon,
      }))
    : group.options.map(option => ({
        value: option.value,
        label: option.label,
        icon: null,
      }));
  return (
    <div className="relative mt-2">
      <div
        ref={barRef}
        data-testid="active-filter-bar"
        className="flex gap-1.5 overflow-x-auto pb-0.5 pr-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map(option => {
          const active = selectedValues.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onSelect(option.value)}
              aria-pressed={active}
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] transition-colors ${
                active
                  ? "border-[#2F4F4F] bg-[#2F4F4F] text-white"
                  : "border-[#E4DCD1] bg-white text-[#4B5B5B]"
              }`}
            >
              {option.icon && <NutrientIcon icon={option.icon} size={13} />}
              {option.label}
            </button>
          );
        })}
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#F8F6F3] to-transparent"
      />
    </div>
  );
}

type LimitedCategoryToolsProps = {
  query: string;
  onQueryChange: (value: string) => void;
  selected: Partial<Record<MibanLimitedFilterGroupKey, string[]>>;
  onToggle: (group: MibanLimitedFilterGroupKey, value: string) => void;
  onSelectFilter: (group: MibanLimitedFilterGroupKey, value: string) => void;
  onClear: () => void;
  resultCount: number;
  productMode: boolean;
  availableBrandSlugs: ReadonlySet<string>;
  nutritionDirectoryOpen: boolean;
  onOpenNutritionDirectory: () => void;
  onCloseNutritionDirectory: () => void;
  regionScope: RegionScope | null;
  onOpenRegionDirectory: (scope: RegionScope) => void;
  onCloseRegionDirectory: () => void;
  groups: typeof MIBAN_LIMITED_FILTER_GROUPS;
};

function LimitedCategoryTools({
  query,
  onQueryChange,
  selected,
  onToggle,
  onSelectFilter,
  onClear,
  resultCount,
  productMode,
  availableBrandSlugs,
  nutritionDirectoryOpen,
  onOpenNutritionDirectory,
  onCloseNutritionDirectory,
  regionScope,
  onOpenRegionDirectory,
  onCloseRegionDirectory,
  groups,
}: LimitedCategoryToolsProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetGroup, setSheetGroup] = useState<MibanLimitedFilterGroupKey | "all">("brand");
  const [activeFacet, setActiveFacet] = useState<MibanLimitedFilterGroupKey | null>(null);
  const activeChips = groups.flatMap(group =>
    (selected[group.key] ?? []).map(value => ({
      group: group.key,
      value,
      label: group.options.find(option => option.value === value)?.label ?? value,
    }))
  );
  const activeCount = activeChips.length;
  const groupCount = (key: MibanLimitedFilterGroupKey) => selected[key]?.length ?? 0;
  const fallbackFacet =
    groups.find(group => groupCount(group.key) > 0) ?? null;
  const visibleFacet =
    activeFacet && groupCount(activeFacet) > 0
      ? groups.find(group => group.key === activeFacet) ?? fallbackFacet
      : fallbackFacet;
  const openSheet = (group: MibanLimitedFilterGroupKey | "all" = activeFacet ?? "brand") => {
    setSheetGroup(group);
    setSheetOpen(true);
  };
  const toggleAndTrack = (group: MibanLimitedFilterGroupKey, value: string) => {
    if (group !== "nutrition" && nutritionDirectoryOpen) onCloseNutritionDirectory();
    setActiveFacet(group);
    onToggle(group, value);
  };
  const selectAndTrack = (group: MibanLimitedFilterGroupKey, value: string) => {
    if (group !== "nutrition" && nutritionDirectoryOpen) onCloseNutritionDirectory();
    setActiveFacet(group);
    onSelectFilter(group, value);
  };

  const originSection = (
    <section key="origin">
      <h3 className="text-[13px] font-semibold text-[#2F3E3E]">产地</h3>
      <p className="mt-1 text-[11px] leading-5 text-[#8B9794]">
        先选中国或海外，再看具体地区
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {([
          ["china", "中国", "34 个省级地区"],
          ["overseas", "海外", "海外精选"],
        ] as const).map(([scope, label, hint]) => (
          <button
            key={scope}
            type="button"
            onClick={() => {
              onOpenRegionDirectory(scope);
              setSheetOpen(false);
            }}
            aria-pressed={regionScope === scope}
            className={`flex min-h-[72px] flex-col items-start justify-center rounded-[14px] border px-4 text-left transition-colors ${
              regionScope === scope
                ? "border-[#2F4F4F] bg-[#E9F0EC] text-[#2F4F4F]"
                : "border-[#E4DCD1] bg-white text-[#2F4F4F]"
            }`}
          >
            <span className="text-[14px] font-semibold">{label}</span>
            <span className="mt-0.5 text-[10px] text-[#8B9794]">{hint}</span>
          </button>
        ))}
      </div>
    </section>
  );

  const renderGroup = (group: (typeof groups)[number]) => {
    if (group.key === "origin") return originSection;
    if (group.key === "nutrition") {
      return (
        <section key={group.key}>
          <h3 className="text-[13px] font-semibold text-[#2F3E3E]">{group.label}</h3>
          <p className="mt-1 text-[11px] leading-5 text-[#8B9794]">按人体七大营养素查看商品</p>
          <button
            type="button"
            onClick={() => {
              onOpenNutritionDirectory();
              setSheetOpen(false);
            }}
            className="mt-3 inline-flex h-10 w-full items-center justify-between rounded-[14px] border border-[#E4DCD1] bg-white px-4 text-[12px] font-medium text-[#2F4F4F]"
          >
            查看七类营养
            <ChevronRight size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </section>
      );
    }
    const baseOptions = group.key === "brand"
      ? group.options.filter(option =>
          !REGION_BRAND_SLUGS.has(option.value) &&
          (!productMode ||
            availableBrandSlugs.has(option.value) ||
            (selected.brand?.includes(option.value) ?? false))
        )
      : group.options;
    const optionMap = new Map(baseOptions.map(option => [option.value, option] as const));
    (selected[group.key] ?? []).forEach(value => {
      if (!optionMap.has(value)) optionMap.set(value, { value, label: value });
    });
    const options = Array.from(optionMap.values());
    return (
    <section key={group.key}>
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-[#2F3E3E]">{group.label}</h3>
        {groupCount(group.key) > 0 && (
          <button
            type="button"
            onClick={() => (selected[group.key] ?? []).forEach(value => toggleAndTrack(group.key, value))}
            className="text-[10px] text-[#9A8B75] underline underline-offset-2"
          >
            清除本组
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map(option => {
          const active = selected[group.key]?.includes(option.value) ?? false;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => toggleAndTrack(group.key, option.value)}
              aria-pressed={active}
              className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-[12px] transition-colors ${
                active
                  ? "border-[#2F4F4F] bg-[#2F4F4F] text-white"
                  : "border-[#E4DCD1] bg-white text-[#4B5B5B]"
              }`}
            >
              {active && <Check size={12} strokeWidth={2.4} />}
              {option.label}
            </button>
          );
        })}
      </div>
    </section>
    );
  };

  return (
    <>
      <div
        data-testid="limited-category-tools"
        className="sticky top-0 z-30 -mx-5 border-b border-[#EDE7DD] bg-[#F8F6F3]/95 px-5 pb-2 pt-2 backdrop-blur"
      >
        <div className="flex items-center gap-2">
          <label className="relative flex h-10 min-w-0 flex-1 items-center">
            <Search
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#8B9794]"
              strokeWidth={2}
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              value={query}
              onChange={event => onQueryChange(event.target.value)}
              enterKeyHint="search"
              placeholder="搜索商品，如茅台、红酒、蛋白质"
              aria-label="搜索商品，如茅台、红酒、蛋白质"
              className="h-10 w-full rounded-full border border-[#E5DDD2] bg-white pl-9 pr-8 text-[12px] text-[#2F3E3E] outline-none placeholder:text-[#A7AEAA] focus:border-[#9BB0AB]"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="清除搜索"
                className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-full text-[#8B9794]"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => openSheet()}
            aria-label="筛选"
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-[#2F4F4F] px-4 text-[12px] font-medium text-white active:scale-[0.98]"
          >
            筛选
          </button>
        </div>

        {!nutritionDirectoryOpen && visibleFacet && visibleFacet.key !== "nutrition" && (
          <ActiveFilterBar
            group={visibleFacet}
            selectedValues={selected[visibleFacet.key] ?? []}
            onSelect={value => selectAndTrack(visibleFacet.key, value)}
          />
        )}

        {regionScope && (
          <div
            data-testid="region-mode-bar"
            className="mt-2 flex items-center justify-between rounded-full bg-[#E9F0EC] px-3 py-1.5 text-[11px] text-[#2F4F4F]"
          >
            <span>
              按产地 · {regionScope === "china" ? "中国 34 个省级地区" : "海外精选"}
            </span>
            <button
              type="button"
              onClick={onCloseRegionDirectory}
              className="shrink-0 text-[11px] font-medium underline underline-offset-2"
            >
              返回全部
            </button>
          </div>
        )}

        {(query || activeCount > 0) && resultCount > 0 && (
          <p className="mt-1.5 text-[10px] text-[#8B9794]" role="status">
            找到 {resultCount} {productMode ? "件商品" : "个精选"}
          </p>
        )}
      </div>

      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35"
          role="dialog"
          aria-modal="true"
          aria-label="分类筛选"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[24px] bg-[#FFFDF9] px-5 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-18px_50px_rgba(47,62,62,0.18)]"
            onClick={event => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-[#D9D2C7]" />
            <div className="flex shrink-0 items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-[#2F3E3E]">分类筛选</h2>
                <p className="mt-0.5 text-[10px] text-[#9A8B75]">可多选，结果会立即更新</p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="关闭筛选"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3EEE6] text-[#6D7C7C]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 flex shrink-0 gap-1 overflow-x-auto border-b border-[#EEE7DD] pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {groups.map(group => (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => {
                    if (group.key === "nutrition") {
                      onOpenNutritionDirectory();
                      setSheetOpen(false);
                      return;
                    }
                    setSheetGroup(group.key);
                  }}
                  className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] ${
                    sheetGroup === group.key ? "bg-[#2F4F4F] text-white" : "text-[#6D7C7C]"
                  }`}
                >
                  {group.shortLabel}
                  {groupCount(group.key) > 0 && (
                    <span
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] ${
                        sheetGroup === group.key
                          ? "bg-white/20"
                          : "bg-[#EFE8DC] text-[#6B5430]"
                      }`}
                    >
                      {groupCount(group.key)}
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSheetGroup("all")}
                className={`inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[11px] ${
                  sheetGroup === "all" ? "bg-[#2F4F4F] text-white" : "text-[#6D7C7C]"
                }`}
              >
                全部
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-5 overflow-y-auto pb-2">
              {sheetGroup === "all"
                ? groups.map(renderGroup)
                : renderGroup(
                    groups.find(group => group.key === sheetGroup) ??
                      groups[0]
                  )}
            </div>

            <div className="mt-3 flex shrink-0 gap-2 border-t border-[#EEE7DD] bg-[#FFFDF9] pt-3">
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onQueryChange("");
                }}
                className="inline-flex h-10 w-[92px] items-center justify-center rounded-full border border-[#E4DCD1] text-[12px] text-[#6D7C7C]"
              >
                重置
              </button>
              {sheetGroup === "origin" ? (
                <p className="flex h-10 flex-1 items-center justify-center rounded-full bg-[#F3EEE6] text-[11px] text-[#8B9794]">
                  点上方中国或海外查看地区
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-[#2F4F4F] text-[12px] font-medium text-white"
                >
                  {nutritionDirectoryOpen && !productMode
                    ? "查看七类营养"
                    : `查看 ${resultCount} ${productMode ? "件商品" : "个精选"}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function LimitedSale() {
  const utils = mtrpc.useUtils();
  const collectionsQuery = useMibanLimitedCollections();
  const { visibleSlugs, inactiveSlugs, activeSlugs, canPreviewInactive } = collectionsQuery;
  const [, navigate] = useLocation();
  const categoryPreview = isMibanCategoryPreview();
  const [searchQuery, setSearchQuery] = useState("");
  const [nutritionDirectoryOpen, setNutritionDirectoryOpen] = useState(false);
  const [regionScope, setRegionScope] = useState<RegionScope | null>(null);
  const [selectedFilters, setSelectedFilters] = useState<
    Partial<Record<MibanLimitedFilterGroupKey, string[]>>
  >({});
  const collectionCard = (slug: string, card: ReactNode) => visibleSlugs.has(slug)
    ? <LimitedCollectionCard key={slug} slug={slug} isInactive={inactiveSlugs.has(slug)}>{card}</LimitedCollectionCard> : null;
  const regionCollectionCard = (slug: string, card: ReactNode, includeInactive = false) =>
    visibleSlugs.has(slug) || includeInactive
      ? <LimitedCollectionCard key={slug} slug={slug} isInactive={inactiveSlugs.has(slug)}>{card}</LimitedCollectionCard>
      : null;
  const emptyCollectionClick = (slug: BrandSlug, message: string) => {
    recordBrandClick(slug);
    if (inactiveSlugs.has(slug)) navigate(`/p/proj_hzxm2t/limited/${slug}`);
    else toast.info(message);
  };
  const { data: attentionData } = mtrpc.limitedProduct.brandAttention.useQuery(
    undefined,
    {
      enabled: !categoryPreview,
      staleTime: 0,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
      refetchInterval: 30000,
    }
  );
  const brandAttention = categoryPreview
    ? []
    : (attentionData as BrandAttention[] | undefined);
  const recordAttention = mtrpc.limitedProduct.recordBrandAttention.useMutation(
    {
      // TanStack retries the same input, including its eventId, after navigation.
      retry: 2,
    }
  );

  function recordBrandClick(brandSlug: BrandSlug) {
    if (categoryPreview) return;
    // Only entry CTA clicks create events; never count the card body, mounts or refetches.
    // A Promise callback survives unmount, unlike mutate(input, { onSuccess }).
    try {
      const eventId = crypto.randomUUID();
      void recordAttention
        .mutateAsync({ brandSlug, eventId })
        .then((result: BrandAttention & { counted: boolean }) => {
          utils.limitedProduct.brandAttention.setData(
            undefined,
            (previous: BrandAttention[] | undefined) => {
              // Without a completed GET, other brands' counts are still unknown.
              if (previous === undefined) return previous;
              const existing = previous.find(
                item => item.brandSlug === result.brandSlug
              );
              const updated = {
                brandSlug: result.brandSlug,
                // Concurrent click responses can arrive out of order.
                viewCount: Math.max(existing?.viewCount ?? 0, result.viewCount),
              };
              return existing
                ? previous.map(item =>
                    item.brandSlug === result.brandSlug ? updated : item
                  )
                : [...previous, updated];
            }
          );
          return utils.limitedProduct.brandAttention.invalidate();
        })
        .catch(() => {
          // Statistics failures must never interrupt normal Link navigation.
        });
    } catch {
      // Even unavailable browser crypto must not block entering a brand.
    }
  }

  const viewCountFor = (brandSlug: BrandSlug) =>
    brandAttention === undefined
      ? undefined
      : brandAttention.find(item => item.brandSlug === brandSlug)?.viewCount;
  const sortedBrands = [...BRAND_ORDER].sort(
    (a, b) =>
      (viewCountFor(b) ?? 0) - (viewCountFor(a) ?? 0) ||
      BRAND_ORDER.indexOf(a) - BRAND_ORDER.indexOf(b)
  );

  const brandCards = {
    herbalife: (
      <article
        key="herbalife"
        data-brand-slug="herbalife"
        data-testid="brand-card-herbalife"
        className={BRAND_CARD_FRAME_CLASS}
        style={{
          background: "#F6F8F4",
          boxShadow: "0 14px 32px rgba(59,128,37,0.22)",
        }}
      >
        <MibanImage
          variant="card"
          priority={sortedBrands[0] === "herbalife"}
          src={HERBALIFE_NUTRITION_CARD}
          alt="康宝莱精选产品与饮品场景"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg,rgba(8,79,36,0.96) 0%,rgba(18,111,46,0.91) 43%,rgba(30,130,50,0.46) 61%,rgba(40,141,50,0.06) 79%,rgba(40,141,50,0) 100%)",
          }}
        />
        <div className={`${BRAND_CARD_CONTENT_CLASS} text-white`}>
          <div>
            <div className="flex h-[68px] items-center">
              <MibanImage
                variant="icon"
                src={HERBALIFE_WORDMARK_LOGO}
                alt="康宝莱新版Herbalife英文标识，右上角三片叶子"
                data-testid="herbalife-brand-logo"
                width={640}
                height={177}
                className="h-auto w-[136px] max-w-full shrink-0 object-contain brightness-0 invert"
              />
            </div>
            <h3 className={`mt-1.5 ${BRAND_CARD_TITLE_CLASS}`}>
              康宝莱精选
            </h3>
            <p className="mt-1.5 text-[11px] leading-[18px] text-white/80">
              甄选品牌好物，<br />陪伴日常生活。
            </p>
          </div>
          <Link
            href="/p/proj_hzxm2t/limited/herbalife"
            onClick={() => recordBrandClick("herbalife")}
            data-testid="brand-cta-herbalife"
            className={`mt-3 ${BRAND_CARD_CTA_CLASS} bg-white`}
            style={{ color: HERBALIFE_THEME.primary }}
          >
            查看康宝莱精选
            <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
          </Link>
        </div>
        <AttentionCount
          brandSlug="herbalife"
          viewCount={viewCountFor("herbalife")}
        />
      </article>
    ),
    tuoquetang: (
      <article
        key="tuoquetang"
        data-brand-slug="tuoquetang"
        data-testid="brand-card-tuoquetang"
        className={BRAND_CARD_FRAME_CLASS}
        style={{
          background: TUOQUETANG_THEME.primary,
          boxShadow: "0 14px 32px rgba(14,90,80,0.24)",
        }}
      >
        <MibanImage
          variant="card"
          priority={sortedBrands[0] === "tuoquetang"}
          src={`${BRAND_CARD_COS_BASE}/tuoquetang-product-stage.webp`}
          alt="佗鹊堂蓝布正植物牙膏与复生1号产品静物图"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(5,61,56,0.98)_0%,rgba(8,76,68,0.91)_47%,rgba(8,76,68,0.22)_77%,rgba(8,76,68,0.04)_100%)]" />
        <div className={`${BRAND_CARD_CONTENT_CLASS} text-white`}>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.11em] text-[#E9D5A5]">
              草本日用
            </div>
            <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`}>
              佗鹊堂精选
            </h3>
            <p className="mt-2 text-[11px] leading-5 text-white/78">
              蓝布正植物牙膏与复生1号，进入专区查看在售商品。
            </p>
          </div>
          <Link
            href="/p/proj_hzxm2t/limited/tuoquetang"
            onClick={() => recordBrandClick("tuoquetang")}
            data-testid="brand-cta-tuoquetang"
            className={BRAND_CARD_CTA_CLASS}
            style={{
              background: "#FFF8E8",
              color: TUOQUETANG_THEME.primary,
            }}
          >
            查看佗鹊堂精选
            <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
          </Link>
        </div>
        <AttentionCount
          brandSlug="tuoquetang"
          viewCount={viewCountFor("tuoquetang")}
        />
      </article>
    ),
    lingchuang: (
      <article
        key="lingchuang"
        data-brand-slug="lingchuang"
        data-testid="brand-card-lingchuang"
        className={BRAND_CARD_FRAME_CLASS}
        style={{
          background: "#8D2D3A",
          boxShadow: "0 14px 32px rgba(106,45,51,0.18)",
        }}
      >
        <MibanImage
          variant="card"
          priority={sortedBrands[0] === "lingchuang"}
          src={LINGCHUANG_DUO_CARD}
          alt="凌创PQQ透明质酸钠与氨糖透明质酸钠营养固体饮料"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(101,34,43,0.96)_0%,rgba(126,48,57,0.89)_43%,rgba(143,55,64,0.39)_63%,rgba(143,55,64,0.06)_80%,rgba(143,55,64,0)_100%)]" />
        <div className={`${BRAND_CARD_CONTENT_CLASS} text-white`}>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.11em] text-white/80">
              营养固体饮料
            </div>
            <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`}>
              凌创生物精选
            </h3>
            <p className="mt-2 text-[11px] leading-5 text-white/78">
              两款独立条包，进入专区查看在售商品。
            </p>
          </div>
          <Link
            href="/p/proj_hzxm2t/limited/lingchuang"
            onClick={() => recordBrandClick("lingchuang")}
            data-testid="brand-cta-lingchuang"
            className={BRAND_CARD_CTA_CLASS}
            style={{
              background: "#FFFDF9",
              color: "#8D2D3A",
            }}
          >
            查看凌创精选
            <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
          </Link>
        </div>
        <AttentionCount
          brandSlug="lingchuang"
          viewCount={viewCountFor("lingchuang")}
        />
      </article>
    ),
    fruits: (
      <article
        key="fruits"
        data-brand-slug="fruits"
        data-testid="brand-card-fruits"
        className={BRAND_CARD_FRAME_CLASS}
        style={{
          background: "#F8F6EE",
          boxShadow: "0 14px 32px rgba(131,111,61,0.16)",
        }}
      >
        <MibanImage
          variant="card"
          priority={sortedBrands[0] === "fruits"}
          src={SEASONAL_FRUITS_CARD}
          alt="四季水果精选组合"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg,rgba(83,91,52,0.95) 0%,rgba(114,121,69,0.86) 44%,rgba(145,148,91,0.43) 63%,rgba(150,151,94,0.06) 82%,rgba(150,151,94,0) 100%)",
          }}
        />
        <div className={`${BRAND_CARD_CONTENT_CLASS} text-white`}>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.11em] text-white/80">
              随季更新
            </div>
            <h3 className={`mt-2 ${BRAND_CARD_TITLE_CLASS}`}>
              四季水果精选
            </h3>
            <p className="mt-2 text-[11px] leading-5 text-white/80">
              汇集各地应季鲜果，进入专区查看当前精选。
            </p>
          </div>
          <Link
            href="/p/proj_hzxm2t/limited/fruits"
            onClick={() => recordBrandClick("fruits")}
            data-testid="brand-cta-fruits"
            className={`${BRAND_CARD_CTA_CLASS} bg-[#FFFDF7] text-[#6A6B3C]`}>
            查看水果精选
            <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
          </Link>
        </div>
        <AttentionCount
          brandSlug="fruits"
          viewCount={viewCountFor("fruits")}
        />
      </article>
    ),
    midaniang: (
      <article
        key="midaniang"
        data-brand-slug="midaniang"
        data-testid="brand-card-midaniang"
        className={BRAND_CARD_FRAME_CLASS}
        style={{
          background: "#FFFDF9",
          boxShadow: "0 14px 32px rgba(144,104,55,0.16)",
        }}
      >
        <MibanImage
          variant="card"
          priority={sortedBrands[0] === "midaniang"}
          src={MIDANIANG_BRAND_CARD}
          alt="米大娘五常大米礼盒为主，搭配亚麻籽油与大米年糕的米粮系列陈列"
          data-testid="midaniang-stage"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg,#FFFFFF 0%,rgba(255,255,255,0.98) 29%,rgba(255,255,255,0.88) 43%,rgba(255,255,255,0.28) 58%,rgba(255,255,255,0) 72%)",
          }}
        />
        <div className={BRAND_CARD_CONTENT_CLASS}>
          <div>
            <div className="flex items-center gap-2">
              <MibanImage
                variant="icon"
                src={MIDANIANG_APPROVED_LOGO}
                alt="米大娘红金交织Logo，右上角R1标签"
                data-testid="midaniang-approved-logo"
                className="h-[68px] w-[68px] shrink-0 object-contain"
              />
              <p className="text-[11px] font-medium leading-[18px] tracking-[0.04em]" style={{ color: MIDANIANG_THEME.muted }}>
                东北五常<br />龙凤山镇
              </p>
            </div>
            <h3 className={`mt-1.5 whitespace-nowrap ${BRAND_CARD_TITLE_CLASS}`} style={{ color: MIDANIANG_THEME.primary }}>
              米大娘精选
            </h3>
            <p className="mt-1.5 text-[11px] leading-[18px]" style={{ color: MIDANIANG_THEME.muted }}>
              五常大米为主，<br />甄选米粮与食用油好物。
            </p>
          </div>
          <Link
            href="/p/proj_hzxm2t/limited/midaniang"
            onClick={() => recordBrandClick("midaniang")}
            data-testid="brand-cta-midaniang"
            className={`mt-3 ${BRAND_CARD_CTA_CLASS} text-white`}
            style={{ background: MIDANIANG_THEME.primary }}
          >
            查看米大娘精选
            <ChevronRight className={BRAND_CARD_CTA_ICON_CLASS} strokeWidth={2.5} />
          </Link>
        </div>
        <AttentionCount brandSlug="midaniang" viewCount={viewCountFor("midaniang")} />
      </article>
    ),
    wangka: (
      <WangkaBrandCard
        key="wangka"
        priority={sortedBrands[0] === "wangka"}
        onClick={() => recordBrandClick("wangka")}
        viewCount={viewCountFor("wangka")}
      />
    ),
  };

  // 地域频道单独成组，默认精选只展示品牌与专题，不再把 34 个地域铺在第一屏。
  const provinceCards: Array<{ slug: string; card: ReactNode }> = [
    { slug: "guizhou", card: <WineTastingPreviewCard
      onClick={() => recordBrandClick("guizhou")}
      viewCount={viewCountFor("guizhou")}
    /> },
    { slug: "xinjiang", card: <XinjiangSelectionPreviewCard
      onClick={() => recordBrandClick("xinjiang")}
      viewCount={viewCountFor("xinjiang")}
    /> },
    { slug: "tibet", card: <TibetSelectionPreviewCard
      onClick={() => recordBrandClick("tibet")}
      viewCount={viewCountFor("tibet")}
    /> },
    { slug: "guangxi", card: <GuangxiSelectionPreviewCard
      onClick={() => recordBrandClick("guangxi")}
      viewCount={viewCountFor("guangxi")}
    /> },
    { slug: "heilongjiang", card: <HeilongjiangSelectionPreviewCard
      onClick={() => recordBrandClick("heilongjiang")}
      viewCount={viewCountFor("heilongjiang")}
    /> },
    ...PROVINCE_TEXT_CARDS.map(config => ({
      slug: config.slug,
      card: <ProvinceTextPreviewCard
        key={config.slug}
        config={config}
        onClick={() => recordBrandClick(config.slug)}
        viewCount={viewCountFor(config.slug)}
      />,
    })),
  ];
  const overseasCards: Array<{ slug: string; card: ReactNode }> = [
    { slug: "spain", card: <SpainSelectionPreviewCard
      onClick={() => recordBrandClick("spain")}
      viewCount={viewCountFor("spain")}
    /> },
    ...mibanCountryCollections.map(country => ({ slug: country.slug, card:
      <CountrySelectionCard
        country={country}
        onClick={() => recordBrandClick(country.slug)}
        viewCount={viewCountFor(country.slug)}
        isPreparing={!canPreviewInactive && !activeSlugs.has(country.slug)}
      />
    })),
  ];
  // 默认列表保留品牌专题：上架在前、下架置底，组内保留原有顺序与关注度排序。
  const orderedCards: Array<{ slug: string; card: ReactNode }> = [
    ...sortedBrands.map(slug => ({ slug, card: brandCards[slug] })),
    { slug: "amway", card: <AmwayDailyPreviewCard
      onClick={() => recordBrandClick("amway")}
      viewCount={viewCountFor("amway")}
    /> },
    { slug: "marykay", card: <MaryKayBeautyPreviewCard
      onClick={() => recordBrandClick("marykay")}
      viewCount={viewCountFor("marykay")}
    /> },
    { slug: "nuskin", card: <NuSkinBeautyPreviewCard
      onClick={() => recordBrandClick("nuskin")}
      viewCount={viewCountFor("nuskin")}
    /> },
    { slug: "jianghai", card: <JianghaiFreshPreviewCard
      onClick={() => recordBrandClick("jianghai")}
      viewCount={viewCountFor("jianghai")}
    /> },
  ];
  orderedCards.sort((a, b) => Number(inactiveSlugs.has(a.slug)) - Number(inactiveSlugs.has(b.slug)));
  const visibleProvinceCards = provinceCards.filter(({ slug }) => visibleSlugs.has(slug));
  const visibleOverseasCards = overseasCards.filter(({ slug }) => visibleSlugs.has(slug));
  const visibleRegionCards = [...visibleProvinceCards, ...visibleOverseasCards];
  const visibleCards = orderedCards.filter(({ slug }) => visibleSlugs.has(slug));
  const filteredCards = useMemo(
    () =>
      visibleCards.filter(({ slug }) =>
        matchesMibanLimitedBrand(slug, searchQuery, selectedFilters)
      ),
    [visibleCards, searchQuery, selectedFilters]
  );
  const nutritionDirectoryLevel1 =
    nutritionDirectoryOpen && !(selectedFilters.nutrition?.length);
  const filtersActive =
    nutritionDirectoryOpen ||
    regionScope !== null ||
    searchQuery.trim().length > 0 ||
    Object.keys(selectedFilters).length > 0;
  const productMode = filtersActive && !nutritionDirectoryLevel1 && regionScope === null;
  const productAttention = useMibanProductAttention();
  const classification = useMibanClassification();
  const nutritionDirectoryKeys = useMemo(() => {
    const group = classification.groups.find(item => item.key === "nutrition");
    const options = group?.options ?? mibanNutrientCollections.map(nutrient => ({
      value: nutrient.key,
      label: nutrient.title,
    }));
    return new Set(options.map(option => option.value));
  }, [classification.groups]);
  const filteredProducts = useMemo(
    () =>
      productMode
        ? filterMibanProductSearch(
            searchQuery,
            selectedFilters,
            visibleSlugs,
            productAttention.counts,
            classification.index
          )
        : [],
    [productMode, searchQuery, selectedFilters, visibleSlugs, productAttention.counts, classification.index]
  );
  const availableBrandSlugs = useMemo(
    () => getMibanProductBrandSlugs(searchQuery, visibleSlugs, classification.index),
    [searchQuery, visibleSlugs, classification.index]
  );
  const resultCount = regionScope
    ? regionScope === "china"
      ? visibleProvinceCards.length
      : overseasCards.length
    : productMode
      ? filteredProducts.length
      : filteredCards.length;
  const selectedNutrition =
    selectedFilters.nutrition?.length === 1
      ? mibanNutrientCollections.find(nutrient => nutrient.key === selectedFilters.nutrition?.[0])
      : undefined;
  const toggleFilter = (group: MibanLimitedFilterGroupKey, value: string) => {
    setRegionScope(null);
    setSelectedFilters(previous => {
      const current = previous[group] ?? [];
      const next = current.includes(value)
        ? current.filter(item => item !== value)
        : [...current, value];
      const updated = { ...previous };
      if (next.length > 0) updated[group] = next;
      else delete updated[group];
      return updated;
    });
  };
  const selectFilterValue = (group: MibanLimitedFilterGroupKey, value: string) => {
    setRegionScope(null);
    setSelectedFilters(previous => {
      const current = previous[group] ?? [];
      const isSame = current.length === 1 && current[0] === value;
      const updated = { ...previous };
      if (isSame) delete updated[group];
      else updated[group] = [value];
      return updated;
    });
  };
  const clearAll = () => {
    setSelectedFilters({});
    setSearchQuery("");
    setNutritionDirectoryOpen(false);
    setRegionScope(null);
  };
  const openNutritionDirectory = () => {
    setRegionScope(null);
    setNutritionDirectoryOpen(true);
    setSelectedFilters({});
    setSearchQuery("");
  };
  const closeNutritionDirectory = () => {
    setNutritionDirectoryOpen(false);
  };
  const openRegionDirectory = (scope: RegionScope) => {
    setNutritionDirectoryOpen(false);
    setRegionScope(scope);
    setSelectedFilters({});
    setSearchQuery("");
  };
  const closeRegionDirectory = () => {
    setRegionScope(null);
  };
  const backToNutritionDirectory = () => {
    setSelectedFilters({});
    setSearchQuery("");
  };
  const selectNutritionFromDirectory = (value: string) => {
    setNutritionDirectoryOpen(true);
    selectFilterValue("nutrition", value);
  };
  const handleQueryChange = (value: string) => {
    setSearchQuery(value);
    if (value.trim()) setRegionScope(null);
    if (
      value.trim() &&
      nutritionDirectoryOpen &&
      !(selectedFilters.nutrition?.length)
    ) {
      setNutritionDirectoryOpen(false);
    }
  };

  return (
    <div
      className="min-h-screen pb-8"
      style={{ background: HERBALIFE_THEME.canvas }}
    >
      {productMode && <style>{HERBALIFE_LIST_CARD_CSS + HERBALIFE_NEXT_LIST_CARD_CSS}</style>}
      <div className="mx-auto max-w-[480px] px-5 pt-3">
        <LimitedCategoryTools
          query={searchQuery}
          onQueryChange={handleQueryChange}
          selected={selectedFilters}
          onToggle={toggleFilter}
          onSelectFilter={selectFilterValue}
          onClear={clearAll}
          resultCount={resultCount}
          productMode={productMode}
          availableBrandSlugs={availableBrandSlugs}
          nutritionDirectoryOpen={nutritionDirectoryOpen}
          onOpenNutritionDirectory={openNutritionDirectory}
          onCloseNutritionDirectory={closeNutritionDirectory}
          regionScope={regionScope}
          onOpenRegionDirectory={openRegionDirectory}
          onCloseRegionDirectory={closeRegionDirectory}
          groups={classification.groups}
        />
      </div>
      <section
        className="mx-auto grid w-full max-w-[1040px] grid-cols-1 gap-4 px-5 pt-6 md:grid-cols-2"
        aria-label={
          regionScope
            ? "按产地精选"
            : nutritionDirectoryOpen
            ? "营养成分分类"
            : productMode
              ? "商品搜索结果"
              : "精选系列"
        }
        data-testid="limited-brand-list"
      >
        {regionScope ? (
          <div
            className="col-span-full mx-auto w-full max-w-[1040px]"
            data-testid="region-directory"
          >
            <div className="rounded-[22px] border border-[#E7E0D7] bg-[#FBF7F1] px-5 py-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] tracking-[0.18em] text-[#A1834F]">BY ORIGIN</p>
                  <h2 className="mt-1 font-serif text-[24px] font-semibold leading-tight text-[#4D2E1B]">
                    {regionScope === "china" ? "中国省级地区" : "海外精选"}
                  </h2>
                </div>
                <span className="shrink-0 pt-1 text-[11px] text-[#8B9794]">
                  {regionScope === "china"
                    ? `${visibleProvinceCards.length} 个省级地区`
                    : `${overseasCards.length} 个海外地区`}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-5 text-[#8C6B50]">
                {regionScope === "china"
                  ? "先选地区，再看这一地区的精选商品。"
                  : "海外产地与风味，按地区查看精选商品。"}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {regionScope === "china"
                ? visibleProvinceCards.map(({ slug, card }) => regionCollectionCard(slug, card))
                : overseasCards.map(({ slug, card }) => regionCollectionCard(slug, card, true))}
            </div>
          </div>
        ) : nutritionDirectoryOpen ? (
          nutritionDirectoryLevel1 ? (
            <div
              className="col-span-full mx-auto w-full max-w-[480px] pt-1"
              data-testid="nutrition-directory"
            >
              <NutritionFilterList
                selected={selectedFilters}
                onSelect={selectNutritionFromDirectory}
                availableKeys={nutritionDirectoryKeys}
              />
            </div>
          ) : (
            <div
              className="col-span-full mx-auto w-full max-w-[480px]"
              data-testid="nutrition-directory-products"
            >
              <button
                type="button"
                onClick={backToNutritionDirectory}
                className="inline-flex h-8 items-center gap-1 text-[12px] font-medium text-[#5A6B63]"
              >
                <ChevronLeft size={16} strokeWidth={2.2} aria-hidden="true" />
                七类营养
              </button>
              <div className="mt-2 flex items-end justify-between gap-3">
                <div>
                  {selectedNutrition?.english && (
                    <p className="text-[10px] tracking-[0.16em] text-[#9A8D7E]">
                      {selectedNutrition.english}
                    </p>
                  )}
                  <h2 className="mt-0.5 font-serif text-[24px] font-semibold leading-tight text-[#2F3A36]">
                    {selectedNutrition?.title ?? "营养精选"}
                  </h2>
                </div>
                <span className="pb-0.5 text-[11px] text-[#8B9794]">
                  {filteredProducts.length} 件
                </span>
              </div>
              {filteredProducts.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {filteredProducts.map((item, index) => (
                    <LimitedProductResultRow
                      key={item.key}
                      item={item}
                      eager={index < 3}
                      onAttention={productAttention.record}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-4 rounded-[18px] border border-dashed border-[#DED6CA] bg-white/70 px-5 py-10 text-center">
                  <p className="text-[14px] font-medium text-[#4B5B5B]">
                    该营养分类暂时没有匹配商品
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-[#8B9794]">
                    换个关键词，或返回七类营养重新选择。
                  </p>
                  <button
                    type="button"
                    onClick={backToNutritionDirectory}
                    className="mt-4 inline-flex h-9 items-center justify-center rounded-full bg-[#2F4F4F] px-4 text-[12px] font-medium text-white"
                  >
                    返回七类营养
                  </button>
                </div>
              )}
            </div>
          )
        ) : (
          <>
            <div hidden data-testid="region-directory-source" aria-hidden="true">
              {visibleRegionCards.map(({ slug, card }) => collectionCard(slug, card))}
            </div>
            {collectionsQuery.isLoading && <p role="status" className="py-8 text-center text-sm text-gray-400">正在加载精选…</p>}
            {collectionsQuery.isError && <button type="button" onClick={() => collectionsQuery.refetch()} className="py-8 text-center text-sm text-gray-400">精选暂时无法读取，点击重试</button>}
            {!collectionsQuery.isLoading && !collectionsQuery.isError && resultCount === 0 && (
              <div className="col-span-full rounded-[18px] border border-dashed border-[#DED6CA] bg-white/70 px-5 py-10 text-center">
                <p className="text-[14px] font-medium text-[#4B5B5B]">
                  {productMode ? "没有找到匹配的商品" : "没有找到匹配的精选"}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-[#8B9794]">换个关键词，或减少筛选条件试试。</p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-4 inline-flex h-9 items-center justify-center rounded-full bg-[#2F4F4F] px-4 text-[12px] font-medium text-white"
                >
                  清除筛选
                </button>
              </div>
            )}
            {productMode ? (
              filteredProducts.length > 0 && (
                <div className="col-span-full mx-auto w-full max-w-[480px] space-y-3">
                  {filteredProducts.map((item, index) => (
                    <LimitedProductResultRow
                      key={item.key}
                      item={item}
                      eager={index < 3}
                      onAttention={productAttention.record}
                    />
                  ))}
                </div>
              )
            ) : (
              filteredCards.map(({ slug, card }) => collectionCard(slug, card))
            )}
          </>
        )}
      </section>

      {!filtersActive && (
        <>
          <p className="px-5 pt-4 text-[10px] leading-5 text-gray-400">{MIBAN_D38_ATTENTION_EXPLANATION}</p>
          <p className="px-5 pt-7 text-center text-[11px] text-[#C6C0BE]">
            更多健康美丽品牌正在甄选中
          </p>
        </>
      )}
    </div>
  );
}

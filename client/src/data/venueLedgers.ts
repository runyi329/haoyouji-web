import card105 from "@/assets/ledger-cover/card-105.jpg";
import header105 from "@/assets/ledger-cover/header-105.jpg";
import card108 from "@/assets/ledger-cover/card-108.jpg";
import header108 from "@/assets/ledger-cover/header-108.jpg";
import card109 from "@/assets/ledger-cover/card-109.jpg";
import header109 from "@/assets/ledger-cover/header-109.jpg";
import header110 from "@/assets/ledger-cover/header-110.jpg";
import card110 from "@/assets/ledger-cover/card-110.jpg";
import card111 from "@/assets/ledger-cover/card-111.jpg";
import header111 from "@/assets/ledger-cover/header-111.jpg";
import card112 from "@/assets/ledger-cover/card-112.jpg";
import header112 from "@/assets/ledger-cover/header-112.jpg";

/**
 * 门店账本（列表卡片 + 详情页头图 + 相册）配置。
 *
 * - 105、108、109、110 有内置封面图；其余 111-128 新门店未上传封面时，显示默认的深色占位卡片，
 *   商家上传封面（ledgers.venue_card_url / venue_header_url）后自动替换。
 * - 所有门店账本共用同一套页面结构，菜单作为相册里的「菜单」分类。
 * - 仅影响展示样式，不改变记账、成员与分类逻辑（分类由商家自己建）。
 */
export type VenueLedgerConfig = {
  ledgerId: number;
  name: string;
  subtitle: string;
  cardImage: string | null;
  headerImage: string | null;
  /** 是否显示菜单入口（饭店菜单，仅餐饮门店需要；相册里的「菜单」分类沿用）。 */
  hasMenu: boolean;
  /** 详情页头图背景定位，默认 "center 45%"。 */
  headerPosition?: string;
};

/** 门店账本编号：105、108 及 109-128。 */
export const VENUE_LEDGER_IDS: number[] = [105, 108, ...Array.from({ length: 20 }, (_, i) => 109 + i)];

const CUSTOM_CONFIG: Record<number, VenueLedgerConfig> = {
  105: { ledgerId: 105, name: "羊肉炉", subtitle: "药膳羊肉炉 · 东北烧烤", cardImage: card105, headerImage: header105, hasMenu: true },
  108: { ledgerId: 108, name: "沐颜", subtitle: "皮肤管理 · SPA · 美肌", cardImage: card108, headerImage: header108, hasMenu: false, headerPosition: "center 0%" },
  109: { ledgerId: 109, name: "恒愿齿科", subtitle: "博雅口腔门诊部 · 24h门诊", cardImage: card109, headerImage: header109, hasMenu: false, headerPosition: "center 30%" },
  110: { ledgerId: 110, name: "恒愿口腔", subtitle: "口腔诊所 · 种植修复", cardImage: card110, headerImage: header110, hasMenu: false },
  111: { ledgerId: 111, name: "一起汤咖喱", subtitle: "日式汤咖喱 · 饮品 · 甜点", cardImage: card111, headerImage: header111, hasMenu: false },
  112: { ledgerId: 112, name: "海上映像旅拍摄影中心", subtitle: "民族服饰旅拍 · 写真 · 化妆造型", cardImage: card112, headerImage: header112, hasMenu: false, headerPosition: "center 45%" },
};

export function getVenueLedger(id: unknown): VenueLedgerConfig | null {
  const num = Number(id);
  if (!VENUE_LEDGER_IDS.includes(num)) return null;
  return CUSTOM_CONFIG[num] ?? {
    ledgerId: num,
    name: "",
    subtitle: "",
    cardImage: null,
    headerImage: null,
    hasMenu: false,
  };
}

export function isVenueLedger(id: unknown): boolean {
  return getVenueLedger(id) !== null;
}

/** 账本记录里带的门店封面（商家上传后由 ledger.list 返回）。 */
export type VenueLedgerCoverFields = {
  venueCardUrl?: string | null;
  venueHeaderUrl?: string | null;
  venueSubtitle?: string | null;
  /** ledger.list 的 SELECT * 返回的是数据库原始列名，这里一并兼容。 */
  venue_card_url?: string | null;
  venue_header_url?: string | null;
  venue_subtitle?: string | null;
};

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** 取门店账本最终使用的封面图与副标题：上传的封面优先，其次内置配置。 */
export function resolveVenueCover(id: unknown, ledger?: VenueLedgerCoverFields | null) {
  const config = getVenueLedger(id);
  const cardUrl = cleanText(ledger?.venueCardUrl) || cleanText(ledger?.venue_card_url);
  const headerUrl = cleanText(ledger?.venueHeaderUrl) || cleanText(ledger?.venue_header_url);
  const subtitle = cleanText(ledger?.venueSubtitle) || cleanText(ledger?.venue_subtitle);
  return {
    config,
    cardImage: cardUrl || config?.cardImage || null,
    headerImage: headerUrl || config?.headerImage || null,
    subtitle: subtitle || config?.subtitle || "",
  };
}

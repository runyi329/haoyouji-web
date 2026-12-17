import card105 from "@/assets/ledger-cover/card-105.jpg";
import header105 from "@/assets/ledger-cover/header-105.jpg";
import card108 from "@/assets/ledger-cover/card-108.jpg";
import header108 from "@/assets/ledger-cover/header-108.jpg";

/**
 * 定制门店账本（列表卡片 + 详情页头图）配置。
 * 105 号羊肉炉、108 号沐颜；新增门店只需在这里加一项。
 * 仅影响展示样式，不改变账本内记账、成员与分类逻辑（分类由商家自己建）。
 */
export type VenueLedgerConfig = {
  ledgerId: number;
  name: string;
  subtitle: string;
  cardImage: string;
  headerImage: string;
  /** 是否显示「菜单」入口（饭店菜单，仅餐饮门店需要）。 */
  hasMenu: boolean;
  /** 详情页头图背景定位，默认 "center 45%"。 */
  headerPosition?: string;
};

export const VENUE_LEDGER_CONFIG: Record<number, VenueLedgerConfig> = {
  105: { ledgerId: 105, name: "羊肉炉", subtitle: "药膳羊肉炉 · 东北烧烤", cardImage: card105, headerImage: header105, hasMenu: true },
  108: { ledgerId: 108, name: "沐颜", subtitle: "皮肤管理 · SPA · 美肌", cardImage: card108, headerImage: header108, hasMenu: false, headerPosition: "center 0%" },
};

export function getVenueLedger(id: unknown): VenueLedgerConfig | null {
  const num = Number(id);
  return Number.isFinite(num) ? VENUE_LEDGER_CONFIG[num] ?? null : null;
}
export function isVenueLedger(id: unknown): boolean {
  return getVenueLedger(id) !== null;
}

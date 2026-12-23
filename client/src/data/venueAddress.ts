import { VENUE_105 } from "@/data/venue105";
import { VENUE_108 } from "@/data/venue108";
import { VENUE_109 } from "@/data/venue109";
import { VENUE_110 } from "@/data/venue110";
import { VENUE_111 } from "@/data/venue111";
import { VENUE_112 } from "@/data/venue112";

/**
 * 门店地址页的通用数据与配色。
 * 105 羊肉炉、108 沐颜共用同一套页面结构，只是文案与主色不同。
 */
export type VenueAddressTheme = {
  /** 主色：按钮、圆点、徽标、地图定位点。 */
  accent: string;
  /** 主色浅底：图标底、徽标底。 */
  accentSoft: string;
  /** 页面底色。 */
  bg: string;
  /** 定位点脉冲光圈。 */
  pinPulse: string;
  /** 定位点内圈。 */
  pinDot: string;
  /** 头图底部渐变色（底、过渡）。 */
  coverGradient: string;
  coverGradientMid: string;
  /** 头图上“门店标签”胶囊底色与文字色。 */
  badgeBg: string;
  badgeFg: string;
  /** 头图显示比例（默认 16 / 9）。 */
  coverAspect?: string;
};

export type VenueAddressData = {
  ledgerId: number;
  name: string;
  subtitle: string;
  address: string;
  headerAddress: string;
  badge: string;
  navHint: string;
  footerNote: string;
  phone?: string;
  phoneDisplay?: string;
  phoneLabel?: string;
  latitude: number;
  longitude: number;
  coverImage: string;
  mapZoom: number;
  amapMarkerUrl: string;
  amapNavigationUrl: string;
  theme: VenueAddressTheme;
};

const THEME_DENTAL: VenueAddressTheme = {
  accent: "#2F8F86",
  accentSoft: "#E6F4F2",
  bg: "#F4F7F5",
  pinPulse: "rgba(47, 143, 134, 0.26)",
  pinDot: "#D9B26A",
  coverGradient: "rgba(10, 42, 40, 0.9)",
  coverGradientMid: "rgba(10, 42, 40, 0.08)",
  badgeBg: "rgba(47, 143, 134, 0.82)",
  badgeFg: "#FFF6E6",
  coverAspect: "780 / 380",
};

const THEME_105: VenueAddressTheme = {
  accent: "#B71C1C",
  accentSoft: "#FFEBEE",
  bg: "#F6F1E8",
  pinPulse: "rgba(183, 28, 28, 0.24)",
  pinDot: "#B98952",
  coverGradient: "rgba(31, 15, 8, 0.9)",
  coverGradientMid: "rgba(31, 15, 8, 0.1)",
  badgeBg: "rgba(183, 28, 28, 0.75)",
  badgeFg: "#FFF3D8",
};

const THEME_108: VenueAddressTheme = {
  accent: "#A8556A",
  accentSoft: "#FBE9EE",
  bg: "#F7F1EC",
  pinPulse: "rgba(168, 85, 106, 0.26)",
  pinDot: "#C9A46C",
  coverGradient: "rgba(40, 16, 22, 0.9)",
  coverGradientMid: "rgba(40, 16, 22, 0.08)",
  badgeBg: "rgba(168, 85, 106, 0.8)",
  badgeFg: "#FFF1E4",
  coverAspect: "780 / 380",
};

const VENUE_ADDRESS: Record<number, VenueAddressData> = {
  105: {
    ...VENUE_105,
    headerAddress: VENUE_105.headerAddress,
    badge: "炭火现炖",
    navHint: "导航搜索“祥盈羊肉炉”或“石镜街128号”",
    footerNote: "到店前建议先电话确认营业时间",
    phoneLabel: "订餐热线",
    theme: THEME_105,
  },
  108: {
    ...VENUE_108,
    badge: "美肌护理",
    navHint: "导航搜索“沐颜”或“共康路538号”",
    footerNote: "到店前建议先在高德地图查看营业信息",
    theme: THEME_108,
  },
  109: {
    ...VENUE_109,
    headerAddress: VENUE_109.headerAddress,
    badge: "24h门诊",
    navHint: "导航搜索“博雅口腔”或“清峪路242号”",
    footerNote: "到店前建议先在高德地图查看营业信息",
    theme: THEME_DENTAL,
  },
  110: {
    ...VENUE_110,
    headerAddress: VENUE_110.headerAddress,
    badge: "种植修复",
    navHint: "导航搜索“恒愿口腔”或“秦皇岛路56号”",
    footerNote: "门店在三楼，到店前建议先在高德地图查看营业信息",
    theme: THEME_DENTAL,
  },
  111: {
    ...VENUE_111,
    headerAddress: VENUE_111.headerAddress,
    badge: "汤咖喱",
    navHint: "导航搜索“一起汤咖喱”或“南坛路2-2号”",
    footerNote: "到店前建议先在高德地图查看营业信息",
    theme: THEME_105,
  },
  112: {
    ...VENUE_112,
    headerAddress: VENUE_112.headerAddress,
    badge: "民族服饰旅拍",
    navHint: "导航搜索“赤岭小学”或“赤岭西堤路”",
    footerNote: "到店前建议先在高德地图查看营业信息",
    theme: THEME_105,
  },
};

export function getVenueAddress(id: unknown): VenueAddressData | null {
  const num = Number(id);
  return Number.isFinite(num) ? VENUE_ADDRESS[num] ?? null : null;
}

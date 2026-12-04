import { HERBALIFE_THEME } from "./herbalife-theme";
import { mibanCountryCollections } from "./miban-country-collections";
import { getMibanProvinceTheme } from "./miban-province-collections";

export const TUOQUETANG_THEME = {
  primary: "#0E5A50",
  price: "#0F8A73",
  navy: "#123B37",
  canvas: "#F7F6F0",
  surface: "#FFFFFF",
  surfaceMuted: "#EDF5F1",
  border: "#DCEBE5",
  text: "#163B36",
  muted: "#58736D",
  subtle: "#8BA19A",
} as const;

export const MAJIAYOU_THEME = {
  primary: "#566C2D",
  price: "#C65A42",
  navy: "#33461F",
  canvas: "#FAF9F5",
  surface: "#FFFFFF",
  surfaceMuted: "#F2F4E8",
  border: "#DCE5C7",
  text: "#33461F",
  muted: "#707B5C",
  subtle: "#A2AB91",
} as const;

export const LINGCHUANG_THEME = {
  primary: "#3E52B8",
  price: "#4055C7",
  navy: "#1F2E72",
  canvas: "#F4F7FF",
  surface: "#FFFFFF",
  surfaceMuted: "#EDF2FF",
  border: "#D9E3FF",
  text: "#1B2B69",
  muted: "#5E6D9A",
  subtle: "#96A2C3",
} as const;

export const MIDANIANG_THEME = {
  primary: "#B51E29",
  price: "#B51E29",
  navy: "#4D382A",
  canvas: "#FAF7F0",
  surface: "#FFFFFF",
  surfaceMuted: "#F4EDE1",
  border: "#E8DFD1",
  text: "#4D382A",
  muted: "#897664",
  subtle: "#B3A391",
} as const;

export const WANGKA_THEME = {
  primary: "#B83367",
  price: "#B83367",
  navy: "#653A49",
  canvas: "#FFF9F3",
  surface: "#FFFFFF",
  surfaceMuted: "#F9EDF0",
  border: "#EEDCE0",
  text: "#653A49",
  muted: "#9C6A74",
  subtle: "#B4969E",
} as const;

export const SPAIN_THEME = {
  primary: "#831C25",
  price: "#A12432",
  navy: "#522A25",
  canvas: "#FAF7F0",
  surface: "#FFFFFF",
  surfaceMuted: "#F7EFE3",
  border: "#EADDD0",
  text: "#522A25",
  muted: "#806858",
  subtle: "#B39B88",
} as const;

/** 江海鲜选沿用老海味铺的深青与金色，列表和结算页保持同一套色。 */
export const JIANGHAI_THEME = {
  primary: "#1F5A5E",
  price: "#9A6B2F",
  navy: "#173F42",
  canvas: "#F7F3EA",
  surface: "#FFFFFF",
  surfaceMuted: "#EAF1ED",
  border: "#D9E3DC",
  text: "#173F42",
  muted: "#62746D",
  subtle: "#9BA9A2",
} as const;

/** 广西精选用六堡茶与柿饼的暖褐色，区别于江海的深青。 */
export const GUANGXI_THEME = {
  primary: "#7A4B2A",
  price: "#A66A2C",
  navy: "#4D2E1B",
  canvas: "#FAF5EC",
  surface: "#FFFFFF",
  surfaceMuted: "#F4E9D8",
  border: "#E7D8C4",
  text: "#4D2E1B",
  muted: "#826B56",
  subtle: "#B4A08A",
} as const;

/** 新疆精选以乌苏啤酒的瓶身绿和麦芽金为主，区别于贵州酱香红。 */
export const XINJIANG_THEME = {
  primary: "#2F5D3A",
  price: "#2F5D3A",
  navy: "#1F3A28",
  canvas: "#F5F1E7",
  surface: "#FFFFFF",
  surfaceMuted: "#E8EFE1",
  border: "#D3DFC8",
  text: "#1F3A28",
  muted: "#62745F",
  subtle: "#A5B49D",
} as const;

/** 西藏精选以 5100 冰川蓝、雪白和藏红为主。 */
export const TIBET_THEME = {
  primary: "#3D7F96",
  price: "#2F6F86",
  navy: "#173F4A",
  canvas: "#F1F7F8",
  surface: "#FFFFFF",
  surfaceMuted: "#E2F0F3",
  border: "#CFE4E8",
  text: "#173F4A",
  muted: "#5E7D86",
  subtle: "#A5C0C6",
} as const;

/** 黑龙江精选以烟熏砖红、雪原米白和松林绿为主，突出秋林里道斯哈尔滨红肠。 */
export const HEILONGJIANG_THEME = {
  primary: "#8E2F2A",
  price: "#8E2F2A",
  navy: "#3B211D",
  canvas: "#F7F1E8",
  surface: "#FFFFFF",
  surfaceMuted: "#F1E5D9",
  border: "#E3CDBD",
  text: "#3B211D",
  muted: "#7B5B51",
  subtle: "#C2A596",
} as const;

export const TUOQUETANG_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/tuoquetang/v1";

export const MAJIAYOU_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangfeng-majiayou/v1";

export const tuoquetangImage = (product: string, file: string) =>
  `${TUOQUETANG_COS_BASE}/${product}/${file}`;

export const majiayouImage = (file: string) => `${MAJIAYOU_COS_BASE}/${file}`;

export const mibanLimitedBrands = [
  {
    slug: "herbalife",
    brand: "康宝莱",
    eyebrow: "HERBALIFE",
    title: "康宝莱精选",
    description: "甄选康宝莱品牌好物，陪伴日常生活",
    status: "on_sale" as const,
    theme: HERBALIFE_THEME,
  },
  {
    slug: "tuoquetang",
    brand: "佗鹊堂",
    eyebrow: "草本日用",
    title: "佗鹊堂精选",
    description: "蓝布正植物牙膏与复生1号",
    status: "on_sale" as const,
    theme: TUOQUETANG_THEME,
  },
  {
    slug: "lingchuang",
    brand: "凌创生物",
    eyebrow: "LINGCHUANG BIO",
    title: "凌创生物精选",
    description: "营养固体饮料精选",
    status: "on_sale" as const,
    theme: LINGCHUANG_THEME,
  },
  {
    slug: "fruits",
    brand: "四季水果精选",
    eyebrow: "江西上饶广丰",
    title: "四季水果精选",
    description: "随季更新，从产地到餐桌的好水果",
    status: "on_sale" as const,
    theme: MAJIAYOU_THEME,
  },
  {
    slug: "midaniang",
    brand: "米大娘",
    eyebrow: "东北五常 · 龙凤山镇",
    title: "米大娘精选",
    description: "以五常大米为主，延伸米粮与食用油系列",
    // This opens the brand entrance only; there are no new sellable SKUs.
    status: "on_sale" as const,
    theme: MIDANIANG_THEME,
  },
  {
    slug: "wangka",
    brand: "旺咔",
    eyebrow: "全球采购 · 专注进口",
    title: "旺咔宠物口粮精选",
    description: "甄选海外优质口粮，关注营养与健康，守护猫狗的每一餐。",
    // Public brand entrance only; reference packaging does not create sellable SKUs.
    status: "on_sale" as const,
    theme: WANGKA_THEME,
  },
  {
    slug: "spain",
    brand: "西班牙",
    eyebrow: "西班牙原产 · 伊比利亚风味",
    title: "西班牙精选",
    description: "甄选西班牙红酒与伊比利亚火腿，品味从产地到餐桌的风味。",
    status: "on_sale" as const,
    theme: SPAIN_THEME,
  },
] as const;

export type MibanLimitedBrand = (typeof mibanLimitedBrands)[number];

export function getMibanLimitedBrandBySlug(
  slug: string
): MibanLimitedBrand | undefined {
  return mibanLimitedBrands.find(brand => brand.slug === slug);
}

export function getMibanLimitedBrandByName(
  name: string
): MibanLimitedBrand | undefined {
  return mibanLimitedBrands.find(brand => brand.brand === name);
}

/** 非品牌型精选频道也复用商品列表与结算页，需要各自稳定的展示主题。 */
export function getMibanLimitedChannelTheme(slug: string) {
  if (slug === "jianghai") return JIANGHAI_THEME;
  if (slug === "guangxi") return GUANGXI_THEME;
  if (slug === "xinjiang") return XINJIANG_THEME;
  if (slug === "tibet") return TIBET_THEME;
  if (slug === "heilongjiang") return HEILONGJIANG_THEME;
  const provinceTheme = getMibanProvinceTheme(slug);
  if (provinceTheme) return provinceTheme;
  return HERBALIFE_THEME;
}

export const mibanLimitedAttentionSlugs = [
  ...mibanLimitedBrands.map(brand => brand.slug),
  'guizhou', 'guangxi', 'xinjiang', 'tibet', 'heilongjiang', 'amway', 'marykay', 'nuskin', 'jianghai', 'provinces',
  ...mibanCountryCollections.map(collection => collection.slug),
] as const;
export type MibanLimitedAttentionSlug = (typeof mibanLimitedAttentionSlugs)[number];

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

/** 北京精选以宫墙朱红、琉璃金和奶油米白为主，突出全聚德炉火烤鸭。 */
export const BEIJING_THEME = {
  primary: "#9A3B26",
  price: "#A9472E",
  navy: "#4A1E16",
  canvas: "#F8F1E6",
  surface: "#FFFBF4",
  surfaceMuted: "#F3E7D9",
  border: "#E8D6C5",
  text: "#4A1E16",
  muted: "#806056",
  subtle: "#B39A8B",
} as const;

/** 浙江精选用越窑青瓷与鉴湖米白，突出古越龙山绍兴黄酒。 */
export const ZHEJIANG_THEME = {
  primary: "#3F6B5A",
  price: "#8F6A36",
  navy: "#223D34",
  canvas: "#F4F1E6",
  surface: "#FFFDF8",
  surfaceMuted: "#E9EFE7",
  border: "#D5E2D9",
  text: "#223D34",
  muted: "#66796F",
  subtle: "#9DADA4",
} as const;

/** 云南精选用普洱熟茶的深褐与高原暖沙，突出大益普洱。 */
export const YUNNAN_THEME = {
  primary: "#5F3526",
  price: "#8A5435",
  navy: "#382016",
  canvas: "#F5EEE2",
  surface: "#FFFBF5",
  surfaceMuted: "#F0E5D6",
  border: "#E5D4C1",
  text: "#382016",
  muted: "#7A6253",
  subtle: "#AE9785",
} as const;

/** 海南精选用椰林青与椰白，突出春光椰子糖的清甜海风。 */
export const HAINAN_THEME = {
  primary: "#1C6E5A",
  price: "#A9793D",
  navy: "#103D36",
  canvas: "#F7F3E8",
  surface: "#FFFDF8",
  surfaceMuted: "#EAF1E9",
  border: "#D6E4DC",
  text: "#103D36",
  muted: "#60786F",
  subtle: "#9AB0A6",
} as const;

/** 福建精选用闽茶青与红砖暖光，突出八马安溪铁观音与山海物产。 */
export const FUJIAN_THEME = {
  primary: "#6F7B45",
  price: "#8A6A36",
  navy: "#3F4A2A",
  canvas: "#F5F1E4",
  surface: "#FFFDF8",
  surfaceMuted: "#ECEFE2",
  border: "#DCE2CE",
  text: "#3F4A2A",
  muted: "#6F7A5E",
  subtle: "#A8B096",
} as const;

/** 陕西精选用黄土赭色与秦川暖光，突出西凤酒与长安面食。 */
export const SHAANXI_THEME = {
  primary: "#A56A2F",
  price: "#B07836",
  navy: "#4A2E1B",
  canvas: "#F7F0E2",
  surface: "#FFFBF4",
  surfaceMuted: "#F1E3CE",
  border: "#E4D1B8",
  text: "#4A2E1B",
  muted: "#80654D",
  subtle: "#B49A7C",
} as const;

/** 广东精选用荔枝红与骑楼暖光，突出皇上皇广式腊味与早茶点心。 */
export const GUANGDONG_THEME = {
  primary: "#B23A4A",
  price: "#B84955",
  navy: "#4A1F28",
  canvas: "#F8F0E8",
  surface: "#FFFBF7",
  surfaceMuted: "#F4E3E4",
  border: "#E8D2D3",
  text: "#4A1F28",
  muted: "#85626A",
  subtle: "#B99AA0",
} as const;

function mixHex(base: string, overlay: string, ratio: number) {
  const parse = (hex: string) => {
    const value = hex.replace("#", "");
    return [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16));
  };
  const [br, bg, bb] = parse(base);
  const [or, og, ob] = parse(overlay);
  const blend = (a: number, b: number) =>
    Math.round(a * (1 - ratio) + b * ratio)
      .toString(16)
      .padStart(2, "0");
  return `#${blend(br, or)}${blend(bg, og)}${blend(bb, ob)}`.toUpperCase();
}

/** 用各省主色从米白画布推导浅底、描边与次级文字，保证频道主题成套且互不雷同。 */
function makeProvinceTheme(primary: string, navy: string, canvas: string, muted: string) {
  return {
    primary,
    price: primary,
    navy,
    canvas,
    surface: "#FFFCF7",
    surfaceMuted: mixHex(canvas, primary, 0.08),
    border: mixHex(canvas, primary, 0.18),
    text: navy,
    muted,
    subtle: mixHex(muted, canvas, 0.42),
  } as const;
}

/** 第三批省份精选频道主题，按地理与物产各取一套独立色系。 */
export const MIBAN_EXTRA_PROVINCE_THEMES = {
  tianjin: makeProvinceTheme("#C08A45", "#4A2E1B", "#F8F1E4", "#80654D"),
  hebei: makeProvinceTheme("#4F6B52", "#2F3F31", "#F3F1E7", "#66745F"),
  shanxi: makeProvinceTheme("#4F7F7A", "#23403C", "#F2F4EE", "#647A75"),
  "inner-mongolia": makeProvinceTheme("#4F7A3A", "#2F4525", "#F6F2E6", "#6D7A5A"),
  liaoning: makeProvinceTheme("#2F6B8A", "#1D3F52", "#F1F4F5", "#5E7580"),
  jilin: makeProvinceTheme("#2F5D4A", "#1F3A2F", "#F3F1E6", "#62746A"),
  shanghai: makeProvinceTheme("#5B6B7A", "#33404A", "#F4F1EA", "#6F7A82"),
  jiangsu: makeProvinceTheme("#3F6B9F", "#223F63", "#F2F4F7", "#637A96"),
  anhui: makeProvinceTheme("#4B4A45", "#2F2E2A", "#F4F1E8", "#716E66"),
  jiangxi: makeProvinceTheme("#5B8A8A", "#2F4A4A", "#F2F3EC", "#6E8583"),
  shandong: makeProvinceTheme("#1F6B4F", "#123F2F", "#F4F1E5", "#5F7568"),
  henan: makeProvinceTheme("#8E5A2B", "#42281A", "#F7F0E2", "#7B624D"),
  hubei: makeProvinceTheme("#5B7A5A", "#334A33", "#F3F1E6", "#6E7D68"),
  hunan: makeProvinceTheme("#B23A2B", "#4A1F18", "#F8F0E6", "#856257"),
  chongqing: makeProvinceTheme("#C04A2F", "#4A2418", "#F8EFE4", "#856657"),
  sichuan: makeProvinceTheme("#A6322A", "#4A1A17", "#F8EFE6", "#85605A"),
  gansu: makeProvinceTheme("#C09A5A", "#4A3822", "#F7F1E3", "#806E52"),
  qinghai: makeProvinceTheme("#2F7F9E", "#1D4A5C", "#F1F6F7", "#5E7D88"),
  ningxia: makeProvinceTheme("#6B3A5E", "#3F1F36", "#F6F0E7", "#7D5E72"),
  taiwan: makeProvinceTheme("#8A5A3A", "#4A2E1D", "#F7F1E5", "#7D6654"),
  "hong-kong": makeProvinceTheme("#2F5F8F", "#1D3A57", "#F1F4F6", "#5E7388"),
  macau: makeProvinceTheme("#A63A2F", "#4A241D", "#F8F0E6", "#85645A"),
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
  if (slug === "beijing") return BEIJING_THEME;
  if (slug === "zhejiang") return ZHEJIANG_THEME;
  if (slug === "yunnan") return YUNNAN_THEME;
  if (slug === "hainan") return HAINAN_THEME;
  if (slug === "fujian") return FUJIAN_THEME;
  if (slug === "shaanxi") return SHAANXI_THEME;
  if (slug === "guangdong") return GUANGDONG_THEME;
  const extraTheme = MIBAN_EXTRA_PROVINCE_THEMES[slug as keyof typeof MIBAN_EXTRA_PROVINCE_THEMES];
  if (extraTheme) return extraTheme;
  const provinceTheme = getMibanProvinceTheme(slug);
  if (provinceTheme) return provinceTheme;
  return HERBALIFE_THEME;
}

export const mibanLimitedAttentionSlugs = [
  ...mibanLimitedBrands.map(brand => brand.slug),
  'guizhou', 'guangxi', 'xinjiang', 'tibet', 'heilongjiang', 'beijing', 'zhejiang', 'yunnan', 'hainan', 'fujian', 'shaanxi', 'guangdong',
  'tianjin', 'hebei', 'shanxi', 'inner-mongolia', 'liaoning', 'jilin', 'shanghai', 'jiangsu', 'anhui', 'jiangxi', 'shandong', 'henan',
  'hubei', 'hunan', 'chongqing', 'sichuan', 'gansu', 'qinghai', 'ningxia', 'taiwan', 'hong-kong', 'macau',
  'amway', 'marykay', 'nuskin', 'jianghai', 'provinces',
  ...mibanCountryCollections.map(collection => collection.slug),
] as const;
export type MibanLimitedAttentionSlug = (typeof mibanLimitedAttentionSlugs)[number];

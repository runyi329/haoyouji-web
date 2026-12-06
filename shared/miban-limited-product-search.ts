/**
 * 限时商品列表的商品级搜索索引。
 *
 * 品牌精选只负责“逛”；一旦用户输入关键词或选择分类，结果应直接落到商品。
 * 当前索引覆盖可售的静态商品目录，并补入贵州精选的飞天茅台入口。
 * 后台分类管理上线后，只需要把这里换成接口返回的商品归类即可。
 */
import { mibanLimitedProducts, type LimitedProduct } from "./miban-limited-products";
import { getMibanLimitedBrandByName, getMibanLimitedChannelTheme } from "./miban-limited-brand-config";
import { getMibanLimitedCollection } from "./miban-limited-collections";
import {
  getMibanLimitedBrandMeta,
  type MibanLimitedFilterGroupKey,
} from "./miban-limited-category-meta";
import {
  getMibanProductNutritionTags,
  MIBAN_PRODUCT_NUTRITION_ALIASES,
  MIBAN_PRODUCT_NUTRITION_LABELS,
  type MibanProductNutritionKey,
} from "./miban-product-nutrition";

export type MibanProductSearchFilters = Partial<
  Record<MibanLimitedFilterGroupKey, string[]>
>;

export type MibanProductSearchItem = {
  key: string;
  title: string;
  subtitle: string;
  brandName: string;
  collectionSlug: string;
  /** 品牌维度可多选；默认等于商品原归属，后台可补充其他品牌归类。 */
  brandKeys: string[];
  /** 任意后台维度的生效标签；内置五维也在这里同步一份。 */
  tags: Record<string, string[]>;
  collectionTitle: string;
  categoryLabel: string;
  categoryKeys: string[];
  nutritionKeys: MibanProductNutritionKey[];
  originKeys: string[];
  useKeys: string[];
  priceKeys: string[];
  priceCny: number | null;
  priceLabel: string;
  /** 与价格同一行展示的销售单位，例如“盒”“罐”“瓶”。 */
  unitLabel?: string;
  /** 商品列表角标（活动/上新/产地等）；搜索列表沿用原精选卡片的位置与样式。 */
  badge: string;
  image: string;
  imageFit?: "contain" | "cover";
  imagePosition?: string;
  theme: {
    accent: string;
    imageBackground: string;
    primary: string;
    navy: string;
    price: string;
    muted: string;
    border: string;
    surfaceMuted: string;
  };
  href: string;
  searchText: string;
  sortOrder: number;
};

const MOUTAI_SEARCH_IMAGE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guizhou/feitian/v1/feitian-card-crop-20261204.webp";

function normalize(value: string) {
  return value.toLowerCase().replace(/\s+/g, "");
}

function formatPrice(value: number) {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function classifyMibanProductCategories(product: Pick<LimitedProduct, "category" | "card">): string[] {
  const text = `${product.category} ${product.card.title}`;
  if (/葡萄酒|白酒|香槟|茅台/.test(text)) return ["酒水"];
  if (/猫|犬|宠物/.test(text)) return ["宠物"];
  if (/牙膏|漱口|洗洁精|口腔|家居清洁/.test(text)) return ["日用清洁"];
  if (/护肤|美肤|精华|面霜|眼霜|洁面|爽肤|唇膏|身体乳|沐浴/.test(text)) return ["美妆护肤"];
  if (/海味|海鲜|水产|干货/.test(text)) return ["食品"];
  if (/水果|鲜果|柚/.test(text)) return ["生鲜"];
  if (/大米|火腿|茶饮/.test(text)) return ["食品"];
  return ["营养保健"];
}

function getProductKeywords(categoryKeys: string[], category: string) {
  const keywords = new Set<string>();
  if (categoryKeys.includes("酒水")) {
    keywords.add("酒");
    if (/葡萄酒|香槟/.test(category)) {
      ["红酒", "葡萄酒", "干红", "洋酒"].forEach(value => keywords.add(value));
    }
    if (/白酒|茅台/.test(category)) {
      ["白酒", "酱香", "烈酒"].forEach(value => keywords.add(value));
    }
  }
  if (categoryKeys.includes("食品")) {
    ["食品", "食材", "吃"].forEach(value => keywords.add(value));
  }
  if (/火腿/.test(category)) {
    ["火腿", "伊比利亚", "佐餐"].forEach(value => keywords.add(value));
  }
  if (/大米/.test(category)) {
    ["大米", "米", "粮油"].forEach(value => keywords.add(value));
  }
  if (/茶饮/.test(category)) {
    ["茶", "茶饮", "饮料"].forEach(value => keywords.add(value));
  }
  if (categoryKeys.includes("营养保健")) {
    ["营养", "保健", "健康", "补充"].forEach(value => keywords.add(value));
  }
  if (categoryKeys.includes("美妆护肤")) {
    ["护肤", "美肤", "化妆品", "美容"].forEach(value => keywords.add(value));
  }
  if (categoryKeys.includes("日用清洁")) {
    ["日用", "清洁", "口腔护理"].forEach(value => keywords.add(value));
  }
  if (categoryKeys.includes("宠物")) {
    ["宠物", "猫", "狗", "猫粮", "主食罐"].forEach(value => keywords.add(value));
  }
  if (categoryKeys.includes("生鲜")) {
    ["生鲜", "水果", "鲜果"].forEach(value => keywords.add(value));
  }
  return Array.from(keywords);
}

function priceKeysFor(price: number | null) {
  if (price === null) return [];
  if (price < 100) return ["100元以下"];
  if (price < 300) return ["100-300元"];
  if (price < 1000) return ["300-1000元"];
  return ["1000元以上"];
}

export type MibanProductAutoTags = Record<string, string[]>;

/** 未手动归类时的系统底稿：品牌、品类、产地、用途、价格五个维度。 */
export function getMibanProductAutoTags(product: LimitedProduct): MibanProductAutoTags {
  const brand = getMibanLimitedBrandByName(product.brand);
  const meta = brand ? getMibanLimitedBrandMeta(brand.slug) : undefined;
  const prices = activePrices(product);
  const priceCny = prices.length > 0 ? Math.min(...prices) : null;
  return {
    brand: brand ? [brand.slug] : [],
    category: classifyMibanProductCategories(product),
    nutrition: getMibanProductNutritionTags(product),
    origin: meta?.origins ?? [],
    use: meta?.uses ?? [],
    price: priceKeysFor(priceCny),
  };
}

function activePrices(product: LimitedProduct) {
  return product.skus
    .filter(sku => sku.active)
    .map(sku => sku.priceCny)
    .filter((price): price is number => Number.isFinite(price));
}

function buildSellableItem(product: LimitedProduct, sortOrder: number, collectionSlug?: string): MibanProductSearchItem | null {
  if (product.status !== "on_sale" || product.hiddenFromStorefront) return null;
  const brand = getMibanLimitedBrandByName(product.brand);
  const primarySlug = product.collectionSlug ?? brand?.slug;
  if (!primarySlug) return null;
  const slug = collectionSlug ?? primarySlug;
  const collection = getMibanLimitedCollection(slug);
  if (!collection) return null;
  const collectionTitle = collection.title;
  const theme = brand && slug === brand.slug
    ? brand.theme
    : getMibanLimitedChannelTheme(slug);
  const meta = getMibanLimitedBrandMeta(slug);
  const categoryKeys = classifyMibanProductCategories(product);
  const nutritionKeys = getMibanProductNutritionTags(product);
  const prices = activePrices(product);
  const priceCny = prices.length > 0 ? Math.min(...prices) : null;
  const priceMax = prices.length > 0 ? Math.max(...prices) : null;
  const keywords = getProductKeywords(categoryKeys, product.category);
  if (slug === "spain" && /火腿/.test(product.category)) keywords.push("西班牙火腿");
  if (slug === "spain" && /葡萄酒/.test(product.category)) keywords.push("西班牙红酒");
  const skuNames = product.skus.map(sku => `${sku.name} ${sku.subtitle}`).join(" ");
  const nutritionText = nutritionKeys
    .map(key => `${MIBAN_PRODUCT_NUTRITION_LABELS[key]} ${MIBAN_PRODUCT_NUTRITION_ALIASES[key].join(" ")}`)
    .join(" ");
  const priceKeys = priceKeysFor(priceCny);
  const tags = {
    // 跨精选商品会按频道生成副本，品牌筛选要跟随当前频道而不是原始品牌。
    brand: [slug],
    category: categoryKeys,
    nutrition: nutritionKeys,
    origin: meta.origins,
    use: meta.uses,
    price: priceKeys,
  };
  const searchText = normalize(
    [
      product.card.title,
      product.card.subtitle,
      product.card.badge,
      product.category,
      product.brand,
      brand?.title ?? product.brand,
      collectionTitle,
      ...categoryKeys,
      ...keywords,
      ...nutritionKeys,
      nutritionText,
      ...product.card.highlights,
      ...product.detail.tags,
      skuNames,
    ].join(" ")
  );
  return {
    key: product.key,
    title: product.card.title,
    subtitle: product.card.subtitle,
    brandName: brand?.brand ?? product.brand,
    collectionSlug: slug,
    brandKeys: [slug],
    tags,
    collectionTitle,
    categoryLabel: product.category,
    categoryKeys,
    nutritionKeys,
    originKeys: meta.origins,
    useKeys: meta.uses,
    priceKeys,
    priceCny,
    priceLabel:
      priceCny === null
        ? "价格待定"
        : `¥${formatPrice(priceCny)}${priceMax !== null && priceMax > priceCny ? " 起" : ""}`,
    unitLabel: product.skus.find(sku => sku.active)?.unitLabel ?? product.skus[0]?.unitLabel,
    badge: product.card.badge,
    image: product.card.image || product.detail.productImage || product.skus[0]?.image || "",
    imageFit: "cover",
    theme: {
      accent: product.card.theme.accent,
      imageBackground: product.card.theme.background,
      primary: theme.primary,
      navy: theme.navy,
      price: theme.price,
      muted: theme.muted,
      border: theme.border,
      surfaceMuted: theme.surfaceMuted,
    },
    href: product.detailPath ?? `/p/proj_hzxm2t/limited/${product.key}`,
    searchText,
    sortOrder,
  };
}

function buildMoutaiItem(): MibanProductSearchItem {
  const title = "飞天茅台";
  const category = "白酒";
  const keywords = ["茅台", "飞天", "生肖", "酱香", "白酒", "贵州", "仁怀", "酒", "53度", "500ml"];
  const tags = {
    brand: ["guizhou"],
    category: ["酒水"],
    nutrition: [],
    origin: ["中国"],
    use: ["送礼", "自用"],
    price: priceKeysFor(1850),
  };
  return {
    key: "moutai-feitian",
    title,
    subtitle: "53%vol · 500mL · 生产年份可选",
    brandName: "贵州茅台",
    collectionSlug: "guizhou",
    brandKeys: ["guizhou"],
    tags,
    collectionTitle: "贵州精选",
    categoryLabel: category,
    categoryKeys: ["酒水"],
    nutritionKeys: [],
    originKeys: ["中国"],
    useKeys: ["送礼", "自用"],
    priceKeys: priceKeysFor(1850),
    priceCny: 1850,
    priceLabel: "参考价 ¥1,850 起",
    unitLabel: "瓶",
    badge: "",
    image: MOUTAI_SEARCH_IMAGE,
    imageFit: "cover",
    imagePosition: "center",
    theme: {
      accent: "#8A5835",
      imageBackground: "#F7F3ED",
      primary: "#8A5835",
      navy: "#5A331B",
      price: "#B08B32",
      muted: "#8C6B50",
      border: "#E8DCCB",
      surfaceMuted: "#F4EBD8",
    },
    href: "/p/proj_hzxm2t/limited/moutai-feitian",
    searchText: normalize(
      [title, category, "贵州精选", "贵州茅台", ...keywords, "送礼", "自用", "1000元以上"].join(" ")
    ),
    sortOrder: -1,
  };
}

export const MIBAN_PRODUCT_SEARCH_INDEX: MibanProductSearchItem[] = [
  buildMoutaiItem(),
  ...mibanLimitedProducts
    .flatMap((product, index) => [
      buildSellableItem(product, index),
      ...(product.collections ?? []).map(slug => buildSellableItem(product, index, slug)),
    ])
    .filter((item): item is MibanProductSearchItem => item !== null),
];

function tokenize(query: string) {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map(normalize);
}

function matchesQuery(item: MibanProductSearchItem, tokens: string[]) {
  return tokens.every(token => item.searchText.includes(token));
}

function matchesFilters(item: MibanProductSearchItem, selected: MibanProductSearchFilters) {
  for (const [dimension, values] of Object.entries(selected)) {
    if (!values?.length) continue;
    const itemValues = item.tags[dimension] ?? [];
    if (!values.some(value => itemValues.includes(value))) return false;
  }
  return true;
}

function relevance(item: MibanProductSearchItem, tokens: string[]) {
  const title = normalize(item.title);
  return tokens.reduce((score, token) => {
    if (title.startsWith(token)) return score + 6;
    if (title.includes(token)) return score + 3;
    if (normalize(item.categoryLabel).includes(token)) return score + 1;
    return score;
  }, 0);
}

export function filterMibanProductSearch(
  query: string,
  selected: MibanProductSearchFilters,
  visibleSlugs: ReadonlySet<string>,
  attention?: ReadonlyMap<string, number>,
  index: readonly MibanProductSearchItem[] = MIBAN_PRODUCT_SEARCH_INDEX
): MibanProductSearchItem[] {
  const tokens = tokenize(query);
  const seen = new Set<string>();
  return index
    .filter(item => visibleSlugs.has(item.collectionSlug))
    .filter(item => matchesQuery(item, tokens))
    .filter(item => matchesFilters(item, selected))
    .sort((left, right) => {
      const views =
        (attention?.get(right.key) ?? 0) - (attention?.get(left.key) ?? 0);
      if (views !== 0) return views;
      const score = relevance(right, tokens) - relevance(left, tokens);
      return score !== 0 ? score : left.sortOrder - right.sortOrder;
    })
    // 同一商品可同时出现在江海和广西；没有品牌筛选时只展示一次，选了品牌则保留对应归属。
    .filter(item => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    });
}

export function getMibanProductBrandSlugs(
  query: string,
  visibleSlugs: ReadonlySet<string>,
  index: readonly MibanProductSearchItem[] = MIBAN_PRODUCT_SEARCH_INDEX
): Set<string> {
  const tokens = tokenize(query);
  return new Set(
    index
      .filter(item => visibleSlugs.has(item.collectionSlug))
      .filter(item => matchesQuery(item, tokens))
      .flatMap(item => item.brandKeys)
  );
}

/** 把后台生效的分类标签覆盖到商品索引上；未配置的商品保持系统自动底稿。 */
export function applyMibanClassificationTags(
  index: readonly MibanProductSearchItem[],
  tagsByProduct: ReadonlyMap<string, Partial<MibanProductAutoTags>>,
  optionLabels?: ReadonlyMap<string, string>
): MibanProductSearchItem[] {
  return index.map(item => {
    const tags = tagsByProduct.get(item.key);
    if (!tags) return item;
    const nextTags: Record<string, string[]> = { ...item.tags };
    for (const [dimension, values] of Object.entries(tags)) {
      if (Array.isArray(values)) nextTags[dimension] = [...values];
    }
    const brandKeys = nextTags.brand?.length ? nextTags.brand : item.brandKeys;
    const labelText = Object.entries(nextTags)
      .flatMap(([dimension, values]) =>
        values.map(value => optionLabels?.get(`${dimension}:${value}`) ?? "")
      )
      .filter(Boolean)
      .join(" ");
    const extraText = normalize([Object.values(nextTags).flat().join(" "), labelText].join(" "));
    return {
      ...item,
      // 品牌维度是商品进入哪个精选的归类事实；重新归类后可见性随新品牌。
      collectionSlug: brandKeys[0] ?? item.collectionSlug,
      brandKeys,
      tags: nextTags,
      categoryKeys: nextTags.category ?? item.categoryKeys,
      nutritionKeys: (nextTags.nutrition ?? []) as MibanProductNutritionKey[],
      originKeys: nextTags.origin ?? item.originKeys,
      useKeys: nextTags.use ?? item.useKeys,
      priceKeys: nextTags.price ?? item.priceKeys,
      searchText: extraText ? `${item.searchText} ${extraText}` : item.searchText,
    };
  });
}

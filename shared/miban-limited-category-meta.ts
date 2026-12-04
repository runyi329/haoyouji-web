/**
 * 限时商品列表的分类筛选元数据（MVP）。
 *
 * 现在先用静态配置跑通前台交互；后台分类管理上线后，这一层会改成
 * 接口返回的分类组、选项和商品归类，组件本身不需要重写。
 */
import { mibanProvinceCollections } from "./miban-province-collections";

/** 后台可新增任意维度；品牌、品类、营养成分、产地、用途、价格是内置底稿。 */
export type MibanLimitedFilterGroupKey = string;

export type MibanLimitedFilterGroup = {
  key: MibanLimitedFilterGroupKey;
  label: string;
  shortLabel: string;
  options: Array<{ value: string; label: string }>;
};

export const MIBAN_LIMITED_FILTER_GROUPS: MibanLimitedFilterGroup[] = [
  {
    key: "brand",
    label: "品牌",
    shortLabel: "品牌",
    options: [
      { value: "guizhou", label: "贵州精选" },
      { value: "spain", label: "西班牙精选" },
      { value: "france", label: "法国精选" },
      { value: "germany", label: "德国精选" },
      { value: "belgium", label: "比利时精选" },
      { value: "netherlands", label: "荷兰精选" },
      { value: "italy", label: "意大利精选" },
      { value: "switzerland", label: "瑞士精选" },
      { value: "norway", label: "挪威精选" },
      { value: "herbalife", label: "康宝莱精选" },
      { value: "tuoquetang", label: "佗鹊堂精选" },
      { value: "lingchuang", label: "凌创生物精选" },
      { value: "fruits", label: "四季水果精选" },
      { value: "midaniang", label: "米大娘精选" },
      { value: "wangka", label: "旺咔宠物口粮精选" },
      { value: "amway", label: "安利日用精选" },
      { value: "marykay", label: "玫琳凯美肤精选" },
      { value: "nuskin", label: "如新美肤精选" },
      { value: "jianghai", label: "江海鲜选" },
      { value: "guangxi", label: "广西精选" },
      { value: "xinjiang", label: "新疆精选" },
      { value: "tibet", label: "西藏精选" },
      { value: "heilongjiang", label: "黑龙江精选" },
    ],
  },
  {
    key: "category",
    label: "品类",
    shortLabel: "品类",
    options: [
      { value: "酒水", label: "酒水" },
      { value: "食品", label: "食品" },
      { value: "营养保健", label: "营养保健" },
      { value: "美妆护肤", label: "美妆护肤" },
      { value: "日用清洁", label: "日用清洁" },
      { value: "宠物", label: "宠物" },
      { value: "生鲜", label: "生鲜" },
    ],
  },
  {
    key: "nutrition",
    label: "营养成分",
    shortLabel: "营养",
    options: [
      { value: "protein", label: "蛋白质" },
      { value: "fat", label: "脂肪" },
      { value: "carbs", label: "碳水" },
      { value: "vitamins", label: "维生素" },
      { value: "minerals", label: "矿物质" },
      { value: "water", label: "水" },
      { value: "fiber", label: "膳食纤维" },
    ],
  },
  {
    key: "origin",
    label: "产地",
    shortLabel: "产地",
    options: [
      { value: "中国", label: "中国" },
      { value: "西班牙", label: "西班牙" },
      { value: "法国", label: "法国" },
      { value: "德国", label: "德国" },
      { value: "比利时", label: "比利时" },
      { value: "荷兰", label: "荷兰" },
      { value: "意大利", label: "意大利" },
      { value: "瑞士", label: "瑞士" },
      { value: "挪威", label: "挪威" },
      { value: "美国", label: "美国" },
      { value: "全球", label: "全球采购" },
    ],
  },
  {
    key: "use",
    label: "用途",
    shortLabel: "用途",
    options: [
      { value: "自用", label: "自用" },
      { value: "送礼", label: "送礼" },
      { value: "家庭", label: "家庭" },
      { value: "日常", label: "日常" },
    ],
  },
  {
    key: "price",
    label: "价格",
    shortLabel: "价格",
    options: [
      { value: "100元以下", label: "100元以下" },
      { value: "100-300元", label: "100-300元" },
      { value: "300-1000元", label: "300-1000元" },
      { value: "1000元以上", label: "1000元以上" },
    ],
  },
];

export type MibanLimitedBrandMeta = {
  brand: string;
  categories: string[];
  origins: string[];
  uses: string[];
  price: string;
  keywords: string[];
};

export const MIBAN_LIMITED_BRAND_META: Record<string, MibanLimitedBrandMeta> = {
  guizhou: {
    brand: "贵州精选",
    categories: ["酒水"],
    origins: ["中国"],
    uses: ["送礼", "自用"],
    price: "1000元以上",
    keywords: ["茅台", "飞天", "生肖", "酱香", "白酒", "贵州", "仁怀", "酒"],
  },
  spain: {
    brand: "西班牙精选",
    categories: ["酒水", "食品"],
    origins: ["西班牙"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["红酒", "葡萄酒", "火腿", "伊比利亚", "酒窖", "西班牙"],
  },
  france: {
    brand: "法国精选",
    categories: ["酒水", "食品"],
    origins: ["法国"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["红酒", "葡萄酒", "奶酪", "香槟", "法国"],
  },
  germany: {
    brand: "德国精选",
    categories: ["酒水", "食品"],
    origins: ["德国"],
    uses: ["家庭", "自用"],
    price: "100-300元",
    keywords: ["啤酒", "巧克力", "牛奶", "德国"],
  },
  belgium: {
    brand: "比利时精选",
    categories: ["酒水", "食品"],
    origins: ["比利时"],
    uses: ["送礼", "家庭"],
    price: "100-300元",
    keywords: ["巧克力", "啤酒", "焦糖饼干", "比利时"],
  },
  netherlands: {
    brand: "荷兰精选",
    categories: ["食品"],
    origins: ["荷兰"],
    uses: ["家庭", "自用"],
    price: "100-300元",
    keywords: ["牛奶", "奶粉", "奶酪", "豪达", "荷兰"],
  },
  italy: {
    brand: "意大利精选",
    categories: ["酒水", "食品"],
    origins: ["意大利"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["咖啡", "意面", "意大利面", "榛果巧克力", "意大利"],
  },
  switzerland: {
    brand: "瑞士精选",
    categories: ["食品"],
    origins: ["瑞士"],
    uses: ["送礼", "家庭"],
    price: "300-1000元",
    keywords: ["巧克力", "黄油薄脆", "饼干", "瑞士"],
  },
  norway: {
    brand: "挪威精选",
    categories: ["食品", "生鲜"],
    origins: ["挪威"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["三文鱼", "棕奶酪", "海鲜", "挪威"],
  },
  herbalife: {
    brand: "康宝莱精选",
    categories: ["营养保健"],
    origins: ["美国"],
    uses: ["自用", "送礼", "日常"],
    price: "300-1000元",
    keywords: ["康宝莱", "营养", "代餐", "奶昔", "蛋白", "体重管理"],
  },
  tuoquetang: {
    brand: "佗鹊堂精选",
    categories: ["日用清洁"],
    origins: ["中国"],
    uses: ["自用", "日常", "家庭"],
    price: "100元以下",
    keywords: ["佗鹊堂", "牙膏", "草本", "口腔", "蓝布正", "复生1号"],
  },
  lingchuang: {
    brand: "凌创生物精选",
    categories: ["营养保健"],
    origins: ["中国"],
    uses: ["自用", "日常"],
    price: "300-1000元",
    keywords: ["凌创", "营养", "固体饮料", "PQQ", "氨糖", "透明质酸钠"],
  },
  fruits: {
    brand: "四季水果精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["水果", "生鲜", "应季", "江西", "上饶", "广丰"],
  },
  midaniang: {
    brand: "米大娘精选",
    categories: ["食品"],
    origins: ["中国"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["米大娘", "大米", "五常", "龙凤山", "粮油", "食用油", "年糕"],
  },
  wangka: {
    brand: "旺咔宠物口粮精选",
    categories: ["宠物"],
    origins: ["全球"],
    uses: ["家庭", "日常"],
    price: "100-300元",
    keywords: ["旺咔", "宠物", "猫粮", "狗粮", "猫罐头", "主食罐", "辅食"],
  },
  amway: {
    brand: "安利日用精选",
    categories: ["日用清洁"],
    origins: ["美国"],
    uses: ["家庭", "日常", "自用"],
    price: "100元以下",
    keywords: ["安利", "日用", "清洁", "牙膏", "个人护理", "家居"],
  },
  marykay: {
    brand: "玫琳凯美肤精选",
    categories: ["美妆护肤"],
    origins: ["美国"],
    uses: ["送礼", "自用"],
    price: "300-1000元",
    keywords: ["玫琳凯", "护肤", "美妆", "精华", "眼霜", "幻时5X"],
  },
  nuskin: {
    brand: "如新美肤精选",
    categories: ["美妆护肤"],
    origins: ["美国"],
    uses: ["送礼", "自用"],
    price: "300-1000元",
    keywords: ["如新", "护肤", "美妆", "净肤", "眼霜", "iO"],
  },
  jianghai: {
    brand: "江海鲜选",
    categories: ["生鲜", "食品"],
    origins: ["中国"],
    uses: ["家庭", "送礼"],
    price: "100-300元",
    keywords: ["江海", "海鲜", "水产", "干贝", "瑶柱", "北海", "北部湾", "海味干货"],
  },
  guangxi: {
    brand: "广西精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: ["广西", "北海", "北部湾", "干贝", "瑶柱", "六堡茶", "罗汉果", "柿饼", "海鸭蛋", "牛巴"],
  },
  xinjiang: {
    brand: "新疆精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "新疆", "天山", "草原", "绿洲", "牛羊肉", "葡萄干", "哈密瓜", "香梨",
      "冰糖心苹果", "红枣", "核桃", "巴旦木", "枸杞", "烤馕", "切糕", "奶疙瘩",
      "吐鲁番", "库尔勒", "阿克苏", "喀什", "和田", "伊犁", "阿勒泰",
    ],
  },
  tibet: {
    brand: "西藏精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "西藏", "雪域", "高原", "冰川", "5100", "冰川矿泉水", "牦牛", "牦牛奶",
      "青稞", "糌粑", "酥油茶", "藏红花", "松茸", "灵芝", "牦牛肉干",
      "拉萨", "林芝", "日喀则", "山南", "当雄", "尼木",
    ],
  },
  heilongjiang: {
    brand: "黑龙江精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "黑龙江", "黑土", "五常", "五常大米", "米大娘", "龙凤山", "哈尔滨", "红肠",
      "秋林里道斯", "秋林", "哈尔滨红肠", "百年秋林",
      "克东腐乳", "东宁黑木耳", "饶河", "东北黑蜂", "蜂蜜", "林口滑子蘑",
      "蓝莓", "松子", "雪原", "东北",
    ],
  },
  provinces: {
    brand: "全国省份精选",
    categories: ["食品", "生鲜"],
    origins: ["中国"],
    uses: ["家庭", "送礼", "自用"],
    price: "100-300元",
    keywords: [
      "全国", "省份", "省级", "地方", "特产", "精选", "34", "城市",
      ...mibanProvinceCollections.flatMap(province => [
        province.name,
        province.shortName,
        province.region,
        province.eyebrow,
        ...province.featured,
      ]),
    ],
  },
};

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

export function getMibanLimitedBrandMeta(slug: string): MibanLimitedBrandMeta {
  return (
    MIBAN_LIMITED_BRAND_META[slug] ?? {
      brand: slug,
      categories: [],
      origins: [],
      uses: [],
      price: "",
      keywords: [],
    }
  );
}

export function getMibanLimitedBrandSearchText(slug: string): string {
  const meta = getMibanLimitedBrandMeta(slug);
  return normalize(
    [
      slug,
      meta.brand,
      meta.price,
      ...meta.keywords,
      ...meta.categories,
      ...meta.origins,
      ...meta.uses,
    ].join(" ")
  );
}

export function matchesMibanLimitedBrand(
  slug: string,
  query: string,
  selected: Partial<Record<MibanLimitedFilterGroupKey, string[]>>
): boolean {
  const meta = getMibanLimitedBrandMeta(slug);
  const needle = normalize(query);
  if (needle && !getMibanLimitedBrandSearchText(slug).includes(needle)) {
    return false;
  }
  if (selected.brand?.length && !selected.brand.includes(slug)) return false;
  if (selected.category?.length && !selected.category.some(value => meta.categories.includes(value))) {
    return false;
  }
  if (selected.origin?.length && !selected.origin.some(value => meta.origins.includes(value))) {
    return false;
  }
  if (selected.use?.length && !selected.use.some(value => meta.uses.includes(value))) {
    return false;
  }
  if (selected.price?.length && !selected.price.includes(meta.price)) return false;
  return true;
}

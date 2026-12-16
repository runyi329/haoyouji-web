import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_98450_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/98450";

export const amwayProduct98450: AmwayProduct = {
  key: "amway-product-98450",
  skuCode: "98450",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱汉本萃破壁灵芝孢子粉",
  shortName: "灵芝孢子粉",
  subtitle: "赤芝原料，独立条包",
  description:
    "原料为破壁灵芝孢子粉，辅料为二氧化硅，独立条包装载，每包 2 克、每盒 30 包。每日 1 包，可加入 150–200 毫升 40–60℃温水，搅拌均匀后饮用。",
  priceCny: 999,
  officialPriceCny: 999,
  salesText: "已售 577",
  collectionCount: 2697,
  badges: ["汉本萃", "低温物理破壁", "独立条包"],
  galleryMode: "poster",
  theme: {
    forest: "#5b3d2d",
    forestDeep: "#39241b",
    green: "#876a4c",
    greenSoft: "#f2edf5",
    heroBg: "#faf7f3",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_98450_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_98450_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_98450_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_98450_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "CORE INGREDIENTS",
    title: "赤芝原料，分装成一条条",
    description:
      "从原料选择到低温物理破壁，把产品资料里的关键信息，整理成清楚的日常使用参考。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "武夷山道地赤灵芝",
      description:
        "官方详情图介绍，原料选用武夷山道地赤灵芝，采用一木一芝的种植模式。",
    },
    {
      icon: "flask",
      title: "低温物理破壁",
      description:
        "采用低温物理破壁技术，官方图示孢子粉破壁率不低于 99%；产品净含量为 2 克/包 × 30 包。",
    },
    {
      icon: "shield",
      title: "有机认证信息",
      description:
        "官方图示原料获得中、美、日、欧四地有机认证，产品获得中国产品有机认证；具体证书与有效期限以包装标示为准。",
    },
  ],
  story: {
    kicker: "A SIMPLE DAILY STEP",
    title: "打开一条，把步骤做得简单些",
    description:
      "将 1 包 2 克孢子粉倒入杯中，加入 150–200 毫升温水，轻轻搅拌，完成一次日常冲调。",
    note: "汉本萃破壁灵芝孢子粉以独立条包分装，便于按包取用。产品为保健食品，不能代替药物；具体原料、规格与食用方式以实物包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "规格与产品信息",
    unit: "每包 2 克",
    note: "规格、成分及用量整理自官方详情图；包装版本与实物标示请以到货包装为准。",
    items: [
      { label: "产品原料", value: "破壁灵芝孢子粉", note: "原料与辅料分列标示" },
      { label: "净含量", value: "2 克/包 × 30 包", note: "独立条包分装" },
      { label: "每日用量", value: "1 次 1 包", note: "每日 1 次，口服" },
      { label: "孢子粉破壁率", value: "≥99%", note: "官方图示标注，具体以包装标示为准" },
      { label: "原料产地", value: "武夷山道地赤灵芝", note: "官方详情图产品介绍" },
      { label: "保质期", value: "24 个月", note: "以实物包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "冲调用量、贮存条件与不适宜人群，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "KEEP IT SIMPLE",
    title: "每天一条，简单安排。",
    description: "独立条包分装，按包装标示食用，把日常补充留出清楚的步骤。",
  },
  specs: [
    { label: "商品编号", value: "98450" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃破壁灵芝孢子粉" },
    { label: "净含量", value: "2 克/包 × 30 包" },
    { label: "产品类型", value: "保健食品" },
    { label: "原料", value: "破壁灵芝孢子粉" },
    { label: "辅料", value: "二氧化硅" },
    {
      label: "标志性成分",
      value: "每 100g 含多糖 1300mg、总三萜 3050mg",
    },
    { label: "食用方法", value: "每日 1 次，每次 1 包，口服" },
    { label: "冲调方式", value: "每包加入 150–200 毫升 40–60℃温水，搅拌均匀即可饮用" },
    { label: "保存方法", value: "贮存于 30℃以下阴凉干燥处" },
    { label: "保质期", value: "24 个月" },
    { label: "适宜人群", value: "免疫力低下者" },
    { label: "不适宜人群", value: "少年儿童、孕妇、乳母" },
    { label: "原料产地", value: "武夷山道地赤灵芝" },
    {
      label: "有机认证信息",
      value: "原料获中、美、日、欧四地有机认证；产品获中国产品有机认证，具体以包装及证书标示为准",
    },
    { label: "官方定价", value: "¥999.00" },
  ],
  usage:
    "每日 1 次，每次 1 包，口服。可倒入 1 包 2 克孢子粉，加入 150–200 毫升 40–60℃温水，搅拌均匀后饮用。",
  storage: "贮存于 30℃以下阴凉干燥处，请置于儿童触及不到的地方。",
  warning:
    "本品为保健食品，不能代替药物，也不能代替特殊医学用途配方食品。适宜人群以外的人群不推荐食用；请放置于儿童触及不到的地方，并按包装标示食用。",
  suitableFor: "官方标示适宜人群为免疫力低下者。",
  notSuitableFor: "官方标示不适宜人群为少年儿童、孕妇、乳母。",
  skus: [
    {
      id: "amway-product-98450-2g-30",
      name: "纽崔莱汉本萃破壁灵芝孢子粉（30 条）",
      subtitle: "2 克/包 × 30 包 · 每日 1 包",
      priceCny: 999,
      netContentText: "2 克/包 × 30 包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=98450",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

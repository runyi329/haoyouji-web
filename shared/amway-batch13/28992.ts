import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_28992_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/28992";

export const amwayProduct28992: AmwayProduct = {
  key: "amway-product-28992",
  skuCode: "28992",
  status: "preview",
  brand: "小n",
  brandEn: "n",
  category: "健康零食",
  name: "维生素C软糖",
  shortName: "维C软糖",
  subtitle: "三重搭配，软萌Q弹",
  description:
    "维生素C软糖以酵母β-葡聚糖、维生素C与野樱莓汁组成三重搭配，采用黑加仑风味与独立小包装。净含量120克（30粒），每粒含12mg维生素C，适合日常咀嚼补充维生素C。",
  priceCny: 49.9,
  officialPriceCny: 49.9,
  salesText: "已售 4807",
  collectionCount: 2207,
  badges: ["维C补充", "独立包装", "黑加仑味"],
  galleryMode: "poster",
  theme: {
    forest: "#733125",
    forestDeep: "#542219",
    green: "#dc5b2b",
    greenSoft: "#ffe9de",
    heroBg: "#fff5ee",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_28992_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_28992_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_28992_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_28992_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY n GUMMY",
    title: "三重搭配，嚼出果香",
    description:
      "酵母β-葡聚糖、维生素C与野樱莓汁组成三重搭配；Q弹口感和独立小包装，适合日常轻松补充。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三重搭配",
      description:
        "酵母β-葡聚糖、维生素C与野樱莓汁组成配方搭配；每粒标示含12mg维生素C。",
    },
    {
      icon: "sparkles",
      title: "Q弹果香",
      description:
        "软糖呈现Q弹口感，采用黑加仑风味；每日1–2粒，咀嚼食用。",
    },
    {
      icon: "package",
      title: "独立包装",
      description:
        "每粒独立包装，方便随手取食与分享；不添加人造香料、合成色素或防腐剂。",
    },
  ],
  story: {
    kicker: "DAILY GUMMY",
    title: "给日常补充，添一份零食时光",
    description:
      "小零食时刻，拆开一包，慢慢咀嚼；Q弹口感和黑加仑果香，适合日常轻松补充维生素C。",
    note: "官方将酵母β-葡聚糖、维生素C与野樱莓汁称为三重搭配，配合独立小包装，定位为零食化营养补充食品。0添加食糖不等于无糖，食用仍请以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE INGREDIENTS",
    title: "核心成分与包装规格",
    unit: "每粒 / 包装信息",
    note: "成分与食用信息整理自官方详情图及包装标签；具体配料、含量与包装版本以实物标示为准。",
    items: [
      { label: "维生素C", value: "12mg/粒", note: "官方详情图标示量" },
      { label: "酵母β-葡聚糖", value: "118mg/粒", note: "官方常见问题标示；推荐食用量<250mg/天" },
      { label: "野樱莓汁添加量", value: "1%", note: "配料表标示，完整配料以包装标示为准" },
      { label: "净含量", value: "120克（30粒）", note: "独立包装，黑加仑味" },
      { label: "每日食用", value: "1–2粒", note: "咀嚼食用，请按包装标示食用" },
      { label: "每100克维生素C", value: "300mg", note: "官方营养成分表，NRV 300%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用用量、贮存方式和不适宜人群，下单前请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A GUMMY MOMENT",
    title: "小n一下，食刻为你加分。",
    description: "好吃、好玩、好分享，给日常补充维生素C添一份零食时光。",
  },
  specs: [
    { label: "商品编号", value: "28992" },
    { label: "品牌", value: "小n n" },
    { label: "产品名称", value: "维生素C软糖" },
    { label: "净含量", value: "120克（30粒）" },
    { label: "产品类型", value: "凝胶糖果（零食化营养补充食品）" },
    {
      label: "主要成分",
      value: "酵母β-葡聚糖、维生素C、野樱莓浓缩汁；完整配料以包装标示为准",
    },
    {
      label: "配料参考",
      value:
        "麦芽糖醇液、麦芽糖醇、酵母β-葡聚糖、维生素C、接骨木莓浓缩汁、菊粉、野樱莓浓缩汁、柠檬酸钠、柠檬酸、DL-苹果酸、卡拉胶、木糖醇、果胶等；完整配料以包装标示为准",
    },
    { label: "每粒维生素C", value: "12mg" },
    { label: "酵母β-葡聚糖添加量", value: "118mg/粒" },
    { label: "口味", value: "黑加仑味" },
    { label: "使用方法", value: "每日1–2粒，咀嚼食用" },
    {
      label: "保存方法",
      value: "置于阴凉干燥处；每包开封后请立即食用，无需放入冰箱",
    },
    { label: "保质期", value: "18个月" },
    { label: "不适宜人群", value: "婴幼儿、孕妇及哺乳期妇女" },
    {
      label: "注意事项",
      value: "请置于儿童触及不到的地方；酵母β-葡聚糖推荐食用量<250mg/天",
    },
    { label: "官方定价", value: "¥49.90" },
  ],
  usage:
    "每日1–2粒，咀嚼食用。每粒添加酵母β-葡聚糖118mg，官方推荐食用量<250mg/天；请按包装标示食用，每包开封后请立即食用。",
  storage:
    "置于阴凉干燥处，每包开封后请立即食用；官方说明无需放入冰箱储存，冷藏口感更佳。",
  warning:
    "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。婴幼儿、孕妇及哺乳期妇女不宜食用；请置于儿童触及不到的地方。酵母β-葡聚糖推荐食用量<250mg/天，每日食用1–2粒，请按包装标示食用。",
  suitableFor: "希望以独立包装的软糖形式日常咀嚼补充维生素C的人群，具体食用要求以包装标示为准。",
  notSuitableFor: "婴幼儿、孕妇及哺乳期妇女不宜食用。",
  skus: [
    {
      id: "amway-product-28992-120g-30",
      name: "120克（30粒）",
      subtitle: "凝胶糖果 · 独立包装 · 黑加仑味",
      priceCny: 49.9,
      netContentText: "120克（30粒）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=28992",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

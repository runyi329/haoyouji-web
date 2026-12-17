import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40991_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40991";

export const amwayProduct40991: AmwayProduct = {
  key: "amway-product-40991",
  skuCode: "40991",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱多种植物蛋白粉独立包装",
  shortName: "纽崔莱®多种植物蛋白粉独立包",
  subtitle: "三重植物蛋白，独立条装",
  description:
    "以大豆分离蛋白、小麦蛋白和豌豆蛋白为主要原料，每袋10克含蛋白质8克，蛋白质含量达80%。独立包装便于冲调，可加入牛奶、果汁及谷物、蔬菜等食品中食用。",
  priceCny: 159,
  officialPriceCny: 159,
  salesText: "已售 16354",
  collectionCount: 4588,
  badges: ["三重植物蛋白", "蛋白含量80%", "独立包装"],
  galleryMode: "poster",
  theme: {
    forest: "#245d45",
    forestDeep: "#173f31",
    green: "#4c8b5a",
    greenSoft: "#e8f2df",
    heroBg: "#f8faf3",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_40991_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_40991_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40991_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40991_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PLANT PROTEIN",
    title: "把三重植物蛋白，装进独立小袋",
    description:
      "大豆分离蛋白、小麦蛋白与豌豆蛋白组合；每袋约10克，标注蛋白质含量为8克，方便日常冲调。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三重植物蛋白",
      description:
        "精选大豆分离蛋白、小麦蛋白和豌豆蛋白为主要原料，呈现多种植物蛋白组合。",
    },
    {
      icon: "flask",
      title: "蛋白质含量80%",
      description:
        "官方标示每100克产品含80克蛋白质，每袋约10克含蛋白质8克。",
    },
    {
      icon: "package",
      title: "独立包装，方便冲调",
      description:
        "18袋独立包装，每次取1袋；可加入牛奶、果汁及谷物、蔬菜等食品中食用。",
    },
  ],
  story: {
    kicker: "A DAILY PROTEIN MOMENT",
    title: "早餐桌旁，给日常加一份植物蛋白",
    description:
      "取出一袋植物蛋白粉，加入一杯牛奶中冲调；搭配谷物与水果，让日常饮食多一种方便的选择。",
    note: "这款独立包装蛋白粉以大豆分离蛋白、小麦蛋白和豌豆蛋白为主要原料。每袋约10克，标注蛋白质含量8克；按包装说明食用，方便融入日常饮食安排。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "包装规格与蛋白质含量",
    unit: "每袋约10克",
    note: "数据整理自官方包装与详情长图；每袋约10克，标注蛋白质含量8克，具体以到货包装标示为准。",
    items: [
      { label: "主要植物蛋白", value: "3种", note: "大豆分离蛋白、小麦蛋白、豌豆蛋白" },
      { label: "每袋蛋白质", value: "8克", note: "每袋约10克" },
      { label: "每100克蛋白质", value: "80克", note: "蛋白质含量80%" },
      { label: "必需氨基酸", value: "9种", note: "官方产品资料说明" },
      { label: "独立包装", value: "18袋", note: "10克/袋" },
      { label: "保质期", value: "24个月", note: "生产日期及保质期以包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "确认食用方法、适用人群及食品边界；具体保存条件以包装标示为准。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "注意事项",
  },
  closing: {
    kicker: "PLANT PROTEIN, IN A STICK PACK",
    title: "独立一袋，融入每天的饮食安排。",
    description: "大豆、小麦与豌豆三种植物蛋白，方便加入牛奶、果汁及谷物、蔬菜等食品中。",
  },
  specs: [
    { label: "商品编号", value: "40991" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱多种植物蛋白粉独立包装" },
    { label: "净含量", value: "18袋×10克/袋" },
    { label: "产品类型", value: "保健食品" },
    {
      label: "主要原料",
      value: "大豆分离蛋白、小麦蛋白、豌豆蛋白",
    },
    { label: "辅料", value: "二氧化硅" },
    { label: "蛋白质含量", value: "每袋约10克含8克；每100克含80克" },
    { label: "必需氨基酸", value: "官方产品资料说明含9种必需氨基酸" },
    {
      label: "食用方法",
      value: "每日1次，每次10克；可加入牛奶、果汁及谷物、蔬菜等食品中食用",
    },
    { label: "保存方法", value: "以包装标示为准" },
    { label: "保质期", value: "24个月；生产日期及保质期至见包装盒" },
    { label: "适宜人群", value: "免疫力低下者、易疲劳者" },
    { label: "不适宜人群", value: "少年儿童" },
    { label: "批准文号", value: "国食健注G20120130" },
    { label: "官方定价", value: "¥159.00" },
  ],
  usage:
    "每日1次，每次10克（1袋）。可加入牛奶、果汁及谷物、蔬菜等食品中食用；建议搭配摇摇杯冲调。具体食用量请按包装标示执行。",
  storage: "请按到货包装标示的贮存条件保存。",
  warning:
    "本品为保健食品，不是药物，不能代替药物治疗疾病，也不能代替特殊医学用途配方食品等特殊食品。少年儿童不适宜食用；肾功能异常者慎用。不推荐非因蛋白质摄入不足而导致免疫力低下的孕妇、乳母食用本产品，具体请遵循包装标示。",
  suitableFor:
    "按官方包装标示，适宜人群为免疫力低下者、易疲劳者；可在符合适用人群条件时作日常蛋白质补充。",
  notSuitableFor:
    "少年儿童不适宜食用。肾功能异常者慎用；不推荐非因蛋白质摄入不足而导致免疫力低下的孕妇、乳母食用本产品。",
  skus: [
    {
      id: "amway-product-40991-18",
      name: "纽崔莱多种植物蛋白粉独立包装",
      subtitle: "18袋×10克/袋 · 三重植物蛋白",
      priceCny: 159,
      netContentText: "18袋×10克/袋",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40991",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

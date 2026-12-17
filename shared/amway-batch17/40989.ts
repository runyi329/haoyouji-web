import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40989_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40989";

export const amwayProduct40989: AmwayProduct = {
  key: "amway-product-40989",
  skuCode: "40989",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱多种植物蛋白粉（770克）",
  shortName: "纽崔莱®多种植物蛋白粉770",
  subtitle: "三重植物蛋白，每日10克",
  description:
    "以大豆分离蛋白、小麦蛋白和豌豆蛋白为主要原料，搭配二氧化硅辅料，制成植物蛋白粉。每日1次、每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中食用。",
  priceCny: 560,
  officialPriceCny: 560,
  salesText: "已售 136117",
  collectionCount: 23284,
  badges: ["三重植物蛋白", "约八成蛋白", "每日10克"],
  galleryMode: "poster",
  theme: {
    forest: "#17613c",
    forestDeep: "#124b31",
    green: "#3f8b4e",
    greenSoft: "#edf5e6",
    heroBg: "#f7faf5",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_40989_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40989_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40989_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40989_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PLANT PROTEIN",
    title: "三重植物蛋白，搭配日常饮食",
    description:
      "从大豆、小麦与豌豆出发，每日10克，可加入牛奶、果汁或谷物、蔬菜等食品中。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三种植物蛋白",
      description:
        "主要原料为大豆分离蛋白、小麦蛋白和豌豆蛋白，植物蛋白配方来源于官方产品资料。",
    },
    {
      icon: "flask",
      title: "蛋白质约八成",
      description:
        "官方标志性成分表标示：每100克产品含蛋白质80克，每勺（约10克）含8克。",
    },
    {
      icon: "heart",
      title: "每日10克，搭配食用",
      description:
        "每日1次、每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中；食用建议配合摇摇杯。",
    },
  ],
  story: {
    kicker: "PLANT PROTEIN, EVERYDAY",
    title: "把植物蛋白，搭配进日常一餐",
    description:
      "一杯牛奶饮品，或一碗谷物，加入10克植物蛋白粉。摇摇杯摇匀，日常餐食多一种搭配方式。",
    note: "这款770克植物蛋白粉以大豆、小麦、豌豆为主要原料，可搭配牛奶、果汁或谷物、蔬菜；实际食用请按包装说明安排。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "OFFICIAL PRODUCT DATA",
    title: "配方与标志性成分",
    unit: "每100克产品",
    note: "原料、蛋白质数据与食用信息整理自官方详情图；具体产品标示以到货包装为准。",
    items: [
      {
        label: "主要原料",
        value: "三重植物蛋白",
        note: "大豆分离蛋白、小麦蛋白、豌豆蛋白",
      },
      {
        label: "标志性成分",
        value: "蛋白质",
        note: "官方标志性成分表标示",
      },
      {
        label: "每100克产品",
        value: "80克蛋白质",
        note: "官方标志性成分表标示",
      },
      {
        label: "每勺约10克",
        value: "8克蛋白质",
        note: "官方标志性成分表标示",
      },
      {
        label: "大豆原料",
        value: "非转基因大豆分离蛋白",
        note: "官方产品信息",
      },
      {
        label: "净含量",
        value: "770克",
        note: "多种植物蛋白粉",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用量、保存要求与适宜人群，请先核对包装标示。",
    usageTitle: "每日10克",
    storageTitle: "按包装保存",
    warningTitle: "食用边界",
  },
  closing: {
    kicker: "PLANT PROTEIN FOR EVERYDAY",
    title: "给日常餐食，多一种植物蛋白搭配。",
    description: "每日1次，每次10克；按包装标示食用。",
  },
  specs: [
    { label: "商品编号", value: "40989" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱多种植物蛋白粉（770克）" },
    { label: "净含量", value: "770克" },
    { label: "产品类型", value: "保健食品（多种植物蛋白粉）" },
    {
      label: "原料",
      value: "大豆分离蛋白（大豆分离蛋白、磷脂）、小麦蛋白、豌豆蛋白",
    },
    { label: "辅料", value: "二氧化硅" },
    {
      label: "标志性成分",
      value: "蛋白质：每100克产品含80克；每勺（约10克）含8克",
    },
    {
      label: "使用方法",
      value: "每日1次，每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中食用",
    },
    { label: "保存方法", value: "具体保存条件以包装标示为准" },
    { label: "保质期", value: "24个月，生产日期和保质期至见罐底" },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    { label: "非转基因信息", value: "非转基因大豆分离蛋白" },
    { label: "官方定价", value: "¥560.00" },
  ],
  usage:
    "每日1次，每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中食用；食用建议配合摇摇杯。",
  storage: "请按到货包装标示的保存条件保存。",
  warning:
    "本品为保健食品，不是药物，不能代替药物治疗疾病。少年儿童不适宜食用；不推荐非因蛋白质摄入不足而导致免疫力低下的孕妇、乳母食用，肾功能异常者慎用。食用请按包装标示。",
  suitableFor: "免疫力低下者、易疲劳者；具体适宜人群请以包装标示为准。",
  notSuitableFor:
    "少年儿童不适宜食用。孕妇、乳母与肾功能异常者，请先核对包装标示的食用提示。",
  skus: [
    {
      id: "amway-product-40989-770g",
      name: "770克",
      subtitle: "多重植物蛋白粉 · 每日10克",
      priceCny: 560,
      netContentText: "770克",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40989",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

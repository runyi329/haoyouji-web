import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41761_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41761";

export const amwayProduct41761: AmwayProduct = {
  key: "amway-product-41761",
  skuCode: "41761",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱益源蛋白粉",
  shortName: "纽崔莱益源蛋白粉",
  subtitle: "三重植物蛋白，浓郁麦香",
  description:
    "以大豆分离蛋白、小麦蛋白与豌豆蛋白组成三重植物蛋白配方，特别添加低聚果糖，采用赤藓糖醇与甜菊糖苷作为甜味剂。每日1次，每次2勺（约18g），可加入牛奶、果汁及谷物、蔬菜等食品中食用。",
  priceCny: 468,
  officialPriceCny: 468,
  salesText: "已售 13882",
  collectionCount: 1100,
  badges: ["三重植物蛋白", "添加低聚果糖", "甜味剂升级"],
  galleryMode: "poster",
  theme: {
    forest: "#285d40",
    forestDeep: "#1a412b",
    green: "#4d8e48",
    greenSoft: "#edf4e6",
    heroBg: "#f9f9f1",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41761_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41761_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41761_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41761_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PROTEIN",
    title: "把三重植物蛋白，放进日常冲调",
    description: "大豆、小麦与豌豆三种植物蛋白，特别添加低聚果糖；甜味剂配方也已升级。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三重植物蛋白",
      description: "以大豆分离蛋白为基础，协同小麦蛋白与豌豆蛋白，组成三重植物蛋白配方。",
    },
    {
      icon: "flask",
      title: "特别添加低聚果糖",
      description: "官方产品信息特别标注添加低聚果糖；营养表列示每2勺（约18g）含3g。",
    },
    {
      icon: "sparkles",
      title: "甜味剂配方升级",
      description: "新配方将辅料中的果糖、白砂糖替换为赤藓糖醇与甜菊糖苷。",
    },
  ],
  story: {
    kicker: "A DAILY PROTEIN MOMENT",
    title: "清晨的一杯，加入植物蛋白",
    description: "把牛奶与两勺蛋白粉加入摇摇杯，配上一份日常谷物，将冲调变成清晨的简单准备。",
    note: "益源蛋白粉将大豆分离蛋白、小麦蛋白与豌豆蛋白组合，特别添加低聚果糖，并采用新的甜味剂配方；为日常冲调蛋白粉提供一种选择。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & NUTRITION",
    title: "核心配方与营养标示",
    unit: "每2勺（约18g）/每100g",
    note: "配方与标志性成分整理自官方产品信息；实际营养成分及标示以到货包装为准。",
    items: [
      { label: "植物蛋白", value: "3种", note: "大豆分离蛋白、小麦蛋白、豌豆蛋白" },
      { label: "蛋白质", value: "8g", note: "每2勺（约18g）；每100g含44.45g" },
      { label: "低聚果糖", value: "3g", note: "每2勺（约18g）；每100g含16.67g" },
      { label: "甜味剂升级", value: "2种", note: "赤藓糖醇、甜菊糖苷" },
      { label: "净含量", value: "540g/罐", note: "规格信息来自官方商品页" },
      { label: "保质期", value: "24个月", note: "生产日期和保质期见罐底" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用量、冲调方式与食品边界，请先确认；保存及不适宜人群以包装标示为准。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "PROTEIN, EVERYDAY",
    title: "把植物蛋白，放进每天一杯。",
    description: "按包装用量加入牛奶、果汁或谷物中，为日常冲调留一份简单选择。",
  },
  specs: [
    { label: "商品编号", value: "41761" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱益源蛋白粉" },
    { label: "净含量", value: "540g/罐" },
    { label: "产品类型", value: "保健食品" },
    {
      label: "主要原料",
      value: "大豆分离蛋白（大豆分离蛋白、磷脂）、低聚果糖、小麦蛋白、豌豆蛋白",
    },
    {
      label: "辅料",
      value: "赤藓糖醇、阿拉伯胶、甜菊糖苷、食品用香精（香草味、麦芽味、牛油果味）",
    },
    {
      label: "标志性成分",
      value: "每2勺（约18g）含蛋白质8g、低聚果糖3g；每100g含蛋白质44.45g、低聚果糖16.67g",
    },
    {
      label: "食用方法",
      value: "每日1次，每次2勺（约18g），可加入牛奶、果汁及谷物、蔬菜等食品中食用",
    },
    { label: "保存方法", value: "具体保存方法以包装标示为准" },
    { label: "保质期", value: "24个月，生产日期和保质期见罐底" },
    { label: "适宜人群", value: "以包装标示为准" },
    { label: "不适宜人群", value: "少年儿童；其他不适宜人群以包装标示为准" },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    {
      label: "注意事项",
      value: "本品为保健食品，不是药物，不能代替药物治疗疾病；请按包装标示食用",
    },
    { label: "官方定价", value: "¥468.00" },
  ],
  usage:
    "每日1次，每次2勺（约18g），可加入牛奶、果汁及谷物、蔬菜等食品中食用。官方食用建议配以摇摇杯，使用体验更佳。",
  storage: "具体保存方法以包装标示为准。",
  warning:
    "本品为保健食品，不是药物，不能代替药物治疗疾病。适宜人群、食用量及注意事项请以包装标示为准；如有不适，请停止食用并咨询专业人士。",
  suitableFor: "具体适宜人群以包装标示为准。",
  notSuitableFor: "少年儿童不宜食用；其他不适宜人群请以包装标示为准。",
  skus: [
    {
      id: "amway-product-41761-540g",
      name: "540g/罐",
      subtitle: "三重植物蛋白 · 甜味剂配方升级",
      priceCny: 468,
      netContentText: "540g/罐",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41761",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

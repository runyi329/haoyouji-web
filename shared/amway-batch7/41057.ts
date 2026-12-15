import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41057_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41057";

export const amwayMouthSpray41057: AmwayProduct = {
  key: "amway-mouth-spray-41057",
  skuCode: "41057",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健薄荷口腔清新喷雾剂",
  shortName: "薄荷口腔喷雾",
  subtitle: "薄荷一喷，清新随行",
  description:
    "以纽崔莱认证薄荷精油搭配薄荷醇，细密薄雾一喷覆盖口腔，带来清凉的薄荷气息。11g 便携瓶身，餐后、会面或出行途中都可随时取用。",
  priceCny: 36,
  officialPriceCny: 36,
  salesText: "已售 12.1 万",
  collectionCount: 4279,
  badges: ["清新闪电侠", "认证薄荷精油", "11g 便携"],
  galleryMode: "poster",
  theme: {
    forest: "#1b4a5a",
    forestDeep: "#113542",
    green: "#3f8fa0",
    greenSoft: "#e2f1f4",
    heroBg: "#f5fafb",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41057_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41057_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41057_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41057_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "一泵薄荷，清新随身",
    description: "从配方到喷头，把随时清新口气这件事做得更轻巧。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "纽崔莱认证薄荷精油",
      description:
        "薄荷精油来自纽崔莱自有及经权威认证的有机农场，搭配薄荷醇，带来清凉的薄荷气息。",
    },
    {
      icon: "sparkles",
      title: "细密薄雾，一泵清新",
      description:
        "细腻喷头设计，雾状细腻，360° 覆盖口腔；特添甘油，喷后舒爽不干口。",
    },
    {
      icon: "shield",
      title: "配方温和，随身一喷",
      description:
        "不含色素、尼泊金酯类防腐剂、SLS 类表活、蔗糖与过氧化物漂白剂；11g 小巧瓶身，随身携带方便。",
    },
  ],
  story: {
    kicker: "FRESH ON THE GO",
    title: "把清新，装进口袋",
    description:
      "餐后、会面前、会议间隙，取出 11g 的小瓶，垂直瓶身对准口腔轻按一泵，薄荷气息在口中散开。",
    note: "口气的变化常常来得突然。丽齿健把纽崔莱认证薄荷精油与细密喷雾装进随身小瓶，让清新不必等到下一次刷牙。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE DETAILS",
    title: "产品要点",
    unit: "关键信息",
    note: "规格、成分与测试数据整理自官方详情长图；测试结果来自官方标注的实验室或消费者测试，实际效果因人而异。",
    items: [
      { label: "净含量", value: "11g", note: "小巧瓶装，随身携带" },
      {
        label: "认证薄荷精油",
        value: "纽崔莱",
        note: "自有及经权威认证的有机农场",
      },
      {
        label: "减菌测试",
        value: ">99.99%",
        note: "30 秒内，体外实验（变异链球菌）",
      },
      {
        label: "清新感受",
        value: "86%",
        note: "实验室测试中受试者认为保持口气清新",
      },
      {
        label: "每瓶喷次",
        value: "约 223 次",
        note: "最长大概可使用 50 天",
      },
      {
        label: "配方特点",
        value: "5 项不添加",
        note: "不含色素、尼泊金酯类防腐剂、SLS 类表活、蔗糖、过氧化物漂白剂",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、保存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FRESHER MOMENT",
    title: "清新，随时都在。",
    description: "从餐后的一泵开始，把从容与自在留给每一次开口。",
  },
  specs: [
    { label: "商品编号", value: "41057" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健薄荷口腔清新喷雾剂" },
    { label: "净含量", value: "11g" },
    { label: "产品类型", value: "口腔清新喷雾剂" },
    { label: "香型", value: "薄荷味" },
    {
      label: "主要成分",
      value: "乙醇、甘油、香精、水、薄荷醇、糖精钠",
    },
    {
      label: "使用方法",
      value: "垂直瓶身，对准口腔喷射；有口腔异味时随时使用",
    },
    { label: "每瓶喷次", value: "最多约 223 次（最长大概可使用 50 天）" },
    {
      label: "保存方法",
      value: "使用后盖紧瓶盖，置于阴凉干燥处，远离明火、火星与高温",
    },
    {
      label: "注意事项",
      value:
        "本品含乙醇、易燃，不得接触明火或火星，不得在抽烟时使用；避免喷向眼睛",
    },
    { label: "官方定价", value: "¥36.00" },
  ],
  usage:
    "遇到口腔异味时随时使用。使用时垂直瓶身，对准口腔喷射；每瓶最多可喷约 223 次，最长大概可使用 50 天。",
  storage:
    "使用后盖紧瓶盖，置于阴凉干燥处，远离明火、火星与高温；具体保存期限以包装标示为准。",
  warning:
    "本品含乙醇，易燃，不得接触明火或火星，也不得在抽烟时使用。避免喷向眼睛，若不慎喷入眼睛，请及时用清水清洗。含酒精成分，不建议儿童及孕妇使用；建议开车前 20 分钟不要使用。",
  suitableFor: "有口腔异味困扰、希望餐后、会面前后或出行途中随时清新口气的成年人。",
  notSuitableFor: "儿童及孕妇不建议使用；对本品成分过敏者慎用。",
  skus: [
    {
      id: "amway-mouth-spray-41057-11g",
      name: "11g 便携装",
      subtitle: "薄荷味 · 每瓶最多约 223 喷",
      priceCny: 36,
      netContentText: "11g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41057",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

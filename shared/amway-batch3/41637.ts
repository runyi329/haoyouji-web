import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41637_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41637";

export const amwayMouthwash41637: AmwayProduct = {
  key: "amway-mouthwash-41637",
  skuCode: "41637",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健即用漱口水500ML",
  shortName: "丽齿健即用漱口水",
  subtitle: "开盖即漱，30 秒清新口气",
  description:
    "以 CPC 减菌因子（西吡氯铵）为核心，搭配薄荷精油、天然芦荟精华与赤藓糖醇，0 酒精配方；经体外实验，含漱 30 秒可减少 99.9% 的口腔细菌。开盖即用、无需稀释，倒出 15mL 含漱 30 秒后吐出即可，早晚各一次，适合居家与办公室的日常口腔清洁。",
  priceCny: 99,
  officialPriceCny: 99,
  salesText: "已售 4,909",
  collectionCount: 443,
  badges: ["CPC 减菌因子", "0 酒精", "500mL 大瓶"],
  galleryMode: "poster",
  theme: {
    forest: "#1f4f52",
    forestDeep: "#133a3d",
    green: "#63bfa9",
    greenSoft: "#e3f4ef",
    heroBg: "#f3faf8",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41637_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41637_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41637_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41637_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "开盖即漱，30 秒清新",
    description:
      "早晚刷牙之后，或餐后、会客之前，倒一盖漱一漱，把清新留给每一次开口。",
  },
  highlights: [
    {
      icon: "shield",
      title: "CPC 减菌因子",
      description:
        "以 CPC 减菌因子（西吡氯铵）帮助减少口腔细菌，官方体外实验显示 30 秒可减少 99.9%；与不含 CPC 的漱口水相比，牙菌斑堆积最多减少 29%。",
    },
    {
      icon: "droplets",
      title: "0 酒精，温和不刺激",
      description:
        "配方不含酒精、蔗糖、色素、过氧化物、SLS 类表活与尼泊金酯类防腐剂；赤藓糖醇带来淡淡甜感，漱口后无需再用清水漱口。",
    },
    {
      icon: "leaf",
      title: "薄荷精油与芦荟精华",
      description:
        "采用纽崔莱认证薄荷精油，带来清凉薄荷香；天然芦荟精华帮助滋润口腔，漱后口腔保持清爽舒适。",
    },
  ],
  story: {
    kicker: "ORAL CARE RITUAL",
    title: "把漱口，放进每天的节奏里",
    description:
      "清晨起床、午餐之后、见客户之前、睡前刷完牙，倒出 15mL，含漱 30 秒后吐出，不需要再用清水漱口。",
    note: "刷牙能清洁牙齿表面，而牙齿表面积只占口腔表面积约 25%。丽齿健即用漱口水以 CPC 减菌因子配合薄荷精油与芦荟精华，开盖即用、无需稀释，让餐后与外出时的口腔清洁更顺手。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FEATURES",
    title: "核心特点与用法",
    unit: "官方标示",
    note: "数据整理自官方详情页所引用的体外实验与临床研究，效果因人而异；成分、含量与包装版本以实物标示为准。",
    items: [
      {
        label: "减菌因子",
        value: "CPC 西吡氯铵",
        note: "官方体外实验：30 秒减少 99.9% 口腔细菌",
      },
      { label: "酒精", value: "0 酒精", note: "配方不含酒精，更温和" },
      { label: "牙菌斑", value: "最多减少 29%", note: "与不含 CPC 的漱口水相比" },
      { label: "香型", value: "薄荷香", note: "采用纽崔莱认证薄荷精油" },
      { label: "甜味来源", value: "赤藓糖醇", note: "不含蔗糖" },
      { label: "用量", value: "每次 15mL", note: "500mL 一瓶最多约 33 次" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "用量、漱口时间与适用人群，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "FRESH, ANYTIME",
    title: "开盖即漱，把清新带在身边。",
    description: "500mL 大瓶放在家里或办公室，早晚各一次，餐后随时补一漱。",
  },
  specs: [
    { label: "商品编号", value: "41637" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健即用漱口水500ML" },
    { label: "净含量", value: "500mL" },
    { label: "规格", value: "500mL/瓶（居家常规装）" },
    { label: "产品类型", value: "即用型漱口水（无需稀释）" },
    { label: "香型", value: "薄荷香" },
    {
      label: "主要成分",
      value:
        "水、甘油、赤藓醇、木糖醇、泊洛沙姆407、苯甲酸钠、香精、十六烷基氯化吡啶鎓（西吡氯铵）、柠檬酸、库拉索芦荟叶汁；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "使用前摇一摇，倒入配套量杯 15mL 至刻度线，含漱约 30 秒后吐出，无需再用清水漱口，早晚各一次",
    },
    { label: "保存方法", value: "阴凉干燥处密封保存，避免阳光直射" },
    { label: "保质期", value: "3 年（以包装标示为准）" },
    {
      label: "适用人群",
      value: "6 岁及以上人群的日常口腔清洁；6 岁以下儿童不建议使用",
    },
    { label: "官方定价", value: "¥99.00" },
  ],
  usage:
    "使用前摇一摇；轻压瓶盖两侧，逆时针旋转打开；将漱口水倒入瓶盖量杯至 15mL 刻度线，含漱约 30 秒后吐出，无需再用清水漱口。早晚各一次，餐后或会客前也可按需使用。",
  storage:
    "使用后拧紧瓶盖，置于阴凉干燥处，避免阳光直射与高温；请置于儿童不易触及的地方。",
  warning:
    "请勿吞服；如不慎入眼，请立即用大量清水冲洗。不建议 6 岁以下儿童使用；孕妇、哺乳期女性、有口腔问题或正在服药、术后人群，建议使用前咨询医生；对本品成分过敏者禁用或慎用。",
  suitableFor:
    "希望在日常刷牙之外补充口腔清洁的 6 岁及以上人群；500mL 大瓶适合居家、办公室等固定场景使用。",
  notSuitableFor:
    "6 岁以下儿童不建议使用；对本品任何成分过敏者禁用或慎用；口腔有明显不适时，请先咨询医生。",
  skus: [
    {
      id: "amway-mouthwash-41637-500ml",
      name: "500mL 大瓶装",
      subtitle: "薄荷香 · 每次 15mL 约 33 次",
      priceCny: 99,
      netContentText: "500mL",
      unitLabel: "瓶",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41637",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

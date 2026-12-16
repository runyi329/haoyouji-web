import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_28991_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/28991";

export const amwayProduct28991: AmwayProduct = {
  key: "amway-product-28991",
  skuCode: "28991",
  status: "preview",
  brand: "小n",
  brandEn: "n",
  category: "健康零食",
  name: "叶黄素酯软糖",
  shortName: "护眼软糖",
  subtitle: "叶黄素酯与蓝莓配方",
  description:
    "以叶黄素酯微囊粉、蓝莓浓缩果汁粉与接骨木莓浓缩汁等成分组成混合莓果味配方，0添加食糖，采用独立小包装。软糖口感Q弹，适合作为日常零食；每天嚼1–2粒，开袋后请立即食用。",
  priceCny: 49.9,
  officialPriceCny: 49.9,
  salesText: "已售 11125",
  collectionCount: 4190,
  badges: ["叶黄素酯", "0添加食糖", "独立包装"],
  galleryMode: "poster",
  theme: {
    forest: "#8a5316",
    forestDeep: "#4b3319",
    green: "#e5a20d",
    greenSoft: "#fff0c9",
    heroBg: "#fff9e9",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_28991_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_28991_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_28991_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_28991_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "BERRY GUMMY",
    title: "小小一粒，莓果香与Q弹",
    description:
      "叶黄素酯微囊粉搭配莓果风味，0添加食糖；单粒独立小袋，咀嚼食用更方便。",
  },
  highlights: [
    {
      icon: "flask",
      title: "每粒含叶黄素酯5mg",
      description:
        "官方详情图标示每粒添加叶黄素酯5mg；建议每日食用1–2粒，每日叶黄素酯食用量不大于12mg。",
    },
    {
      icon: "leaf",
      title: "0添加食糖，果香Q弹",
      description:
        "混合莓果味，甜味主要来自木糖醇、麦芽糖醇与麦芽糖醇液，软糖口感Q弹。",
    },
    {
      icon: "package",
      title: "独立小袋，随身分享",
      description:
        "每盒120克、30粒，单粒独立包装；咀嚼食用，开袋后请立即食用。",
    },
  ],
  story: {
    kicker: "A LITTLE BERRY BREAK",
    title: "书桌旁的一小袋果香",
    description:
      "学习、工作或休息时，打开一粒独立小袋，嚼一嚼软糖的Q弹口感，莓果风味落在日常里。",
    note: "叶黄素酯软糖以每盒30粒的小包装设计，把叶黄素酯微囊粉与莓果风味做成日常零食；每天按包装建议食用1–2粒，不能代替特殊食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "GUMMY NOTES",
    title: "规格、成分与食用提示",
    unit: "每盒规格",
    note: "规格、营养成分及食用提示整理自官方详情长图；实际包装以到货实物为准。",
    items: [
      { label: "净含量", value: "120克（30粒）", note: "一盒30粒" },
      { label: "每粒添加量", value: "叶黄素酯5mg", note: "官方详情图标示" },
      { label: "风味", value: "混合莓果味", note: "包装标示口味" },
      { label: "口感", value: "Q弹", note: "凝胶糖果，咀嚼食用" },
      { label: "添加食糖", value: "0", note: "甜味主要来自糖醇" },
      { label: "保质期", value: "12个月", note: "30°C以下阴凉干燥处贮存" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "咀嚼食用、贮存条件与食用上限，请按官方包装标示。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LITTLE GUMMY BREAK",
    title: "把Q弹果香，留进日常。",
    description: "每天1–2粒，独立小袋随手分享；按包装建议食用，让零食时光简单一点。",
  },
  specs: [
    { label: "商品编号", value: "28991" },
    { label: "品牌", value: "小n n" },
    { label: "产品名称", value: "叶黄素酯软糖" },
    { label: "净含量", value: "120克（30粒）" },
    { label: "产品类型", value: "凝胶糖果（健康零食）" },
    {
      label: "主要成分",
      value: "叶黄素酯微囊粉、蓝莓浓缩果汁粉、接骨木莓浓缩汁、浓缩苹果汁等",
    },
    { label: "配料", value: "完整配料以包装标示为准" },
    { label: "口味", value: "混合莓果味" },
    { label: "食用方法", value: "每天1–2粒，咀嚼食用" },
    { label: "保存方法", value: "30°C以下阴凉干燥处贮存" },
    { label: "保质期", value: "12个月" },
    { label: "包装", value: "每盒30粒，单粒独立包装" },
    {
      label: "不添加",
      value: "人造香料、合成色素、防腐剂；0添加食糖",
    },
    {
      label: "食用上限",
      value: "每日叶黄素酯食用量不大于12mg；建议每天食用1–2粒",
    },
    {
      label: "注意事项",
      value: "三岁以下婴幼儿不宜食用；请置于儿童触及不到的地方",
    },
    { label: "官方定价", value: "¥49.90" },
  ],
  usage:
    "每天1–2粒，咀嚼食用。开袋后请立即食用，并按包装标示控制每日食用量。",
  storage:
    "贮存于30°C以下的阴凉干燥处。每包开封后请立即食用。",
  warning:
    "本品为凝胶糖果，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。三岁以下婴幼儿不宜食用；请置于儿童触及不到的地方。每日叶黄素酯食用量不大于12mg，请按包装建议食用。",
  suitableFor:
    "希望将叶黄素酯与莓果风味软糖纳入日常零食选择的人群，请按包装建议食用。",
  notSuitableFor:
    "三岁以下婴幼儿不宜食用。请按包装建议食用，勿超过每日推荐食用量。",
  skus: [
    {
      id: "amway-lutein-gummy-28991-30",
      name: "120克（30粒）",
      subtitle: "混合莓果味 · 每日1–2粒",
      priceCny: 49.9,
      netContentText: "120克（30粒）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=28991",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

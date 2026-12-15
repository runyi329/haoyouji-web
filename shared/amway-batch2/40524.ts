import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40524_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40524";

export const amwayEyeCream40524: AmwayProduct = {
  key: "amway-eye-cream-40524",
  skuCode: "40524",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "眼部护理",
  name: "雅姿焕活眼霜",
  shortName: "焕活眼霜",
  subtitle: "紧致眼周，淡化细纹",
  description:
    "以抗氧肌活酵素、三重年轻因子与二胜肽、四胜肽组合，搭配宏邦奇亚白奇亚籽，帮助紧致眼周、淡化细纹。绵密冰淇淋质地，上眼带有独特冰冷肤感，早晚取黄豆大小点涂即可。",
  priceCny: 468,
  officialPriceCny: 468,
  salesText: "已售 9,169",
  collectionCount: 3431,
  badges: ["紧致眼周", "淡化细纹", "冰淇淋质地"],
  galleryMode: "poster",
  theme: {
    forest: "#17424c",
    forestDeep: "#0e2f38",
    green: "#3a8f96",
    greenSoft: "#e2f1f0",
    heroBg: "#f4faf9",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40524_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_40524_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40524_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40524_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "把紧致与淡纹，留在眼周",
    description: "从抵御、修护到焕活，三段式思路照顾脆弱的眼周肌肤。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "三段式御龄思路",
      description:
        "抵御、修护、焕活三步协同：三重浆果发酵的抗氧肌活酵素、姜黄桂花菠菜三重年轻因子，以及二胜肽、四胜肽与小球藻组合。",
    },
    {
      icon: "leaf",
      title: "奇亚籽屏障养护",
      description:
        "宏邦奇亚白奇亚籽提取物与奇亚籽油，富含 Omega-3 与 Omega-6，帮助改善肌肤屏障功能，减少外部环境侵袭。",
    },
    {
      icon: "droplets",
      title: "冰淇淋质地",
      description:
        "绵密冰淇淋质地，上眼带有独特冰冷肤感；取黄豆大小点涂眼周，由眼尾向眼头打圈预热，帮助吸收。",
    },
  ],
  story: {
    kicker: "EYE CARE RITUAL",
    title: "眼周的第一道细纹，值得被认真对待",
    description:
      "眼周肌肤薄而脆弱，熬夜、屏幕与干燥，往往先在这里留下痕迹。每天早晚两分钟，取黄豆大小点涂，由眼尾向眼头轻轻打圈。",
    note: "雅姿焕活眼霜把抗氧肌活酵素、三重年轻因子、胜肽组合与宏邦奇亚白奇亚籽收进一瓶 15g 眼霜，以抵御、修护、焕活的三段式思路，照顾眼周的紧致、细纹与润泽。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方",
    unit: "关键成分",
    note: "配方与测试信息整理自官方产品页；相关数据在实验条件下产生，实际使用效果因人而异。",
    items: [
      { label: "抗氧肌活酵素", value: "枸杞、蓝莓、越桔", note: "三重浆果发酵" },
      { label: "三重年轻因子", value: "姜黄、桂花、菠菜", note: "提升肌肤活力状态" },
      { label: "二胜肽 + 四胜肽", value: "紧致配方", note: "协同小球藻提取物" },
      {
        label: "宏邦奇亚白奇亚籽",
        value: "屏障养护",
        note: "奇亚籽油富含 Omega-3 与 Omega-6",
      },
      { label: "冰淇淋质地", value: "冰冷肤感", note: "绵密易延展" },
      { label: "4 周", value: "实力淡纹", note: "官方测试条件下，效果因人而异" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件和注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A YOUNGER LOOK",
    title: "让眼周，从容一点。",
    description: "从每天早晚的一次点涂开始，把紧致与润泽留给眼周。",
  },
  specs: [
    { label: "商品编号", value: "40524" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿焕活眼霜" },
    { label: "净含量", value: "15g" },
    { label: "产品类型", value: "眼霜" },
    { label: "备案号", value: "粤G妆网备字2021040337" },
    {
      label: "使用方法",
      value: "早晚清洁后取黄豆大小，点涂眼周，由眼尾向眼头打圈",
    },
    { label: "保存方法", value: "阴凉干燥处，避免阳光直射与高温" },
    { label: "包装说明", value: "新旧包装随机发货，品质如一" },
    { label: "官方定价", value: "¥468.00" },
  ],
  usage:
    "早晚均可使用。清洁面部后，取黄豆大小，轻柔点涂眼周，并按逆时针由眼尾到眼头打圈预热，促进吸收。",
  storage: "置于阴凉干燥处，避免阳光直射与高温；使用后请旋紧瓶盖。",
  warning:
    "仅限外用，避免接触眼睛。眼周肌肤有伤口、红肿或不适时请暂停使用；如出现过敏反应，请停止使用并咨询专业人士。请置于儿童无法触及处。",
  suitableFor: "关注眼周细纹、松弛、暗沉与眼袋，希望日常紧致淡纹护理的成年人。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；眼周有伤口或急性不适时请勿使用；敏感肌建议先在小范围试用。",
  skus: [
    {
      id: "amway-eye-cream-40524-15g",
      name: "15g 正装",
      subtitle: "紧致眼周 · 淡化细纹",
      priceCny: 468,
      netContentText: "15g",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40524",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

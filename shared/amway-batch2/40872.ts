import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40872_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40872";

export const amwayHanbenDrink40872: AmwayProduct = {
  key: "amway-hanben-drink-40872",
  skuCode: "40872",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱汉本萃清润饮品 30 条装",
  shortName: "汉本萃清润饮品",
  subtitle: "日常清润，一撕即饮",
  description:
    "以人参、百合、茯苓、雪梨与罗汉果五味植萃科学配比，灵感来自传统汉方《人参百合汤》；10g 独立条装，开袋即饮，口感清爽，适合日常随身清润。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "已售 1.9 万",
  collectionCount: 3574,
  badges: ["五重植萃", "道地本草", "一撕即饮"],
  galleryMode: "poster",
  theme: {
    forest: "#6a1f26",
    forestDeep: "#481217",
    green: "#a67c33",
    greenSoft: "#f6ece1",
    heroBg: "#fbf6ef",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40872_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40872_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40872_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40872_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY HANBEN",
    title: "五味本草，收进一条小袋",
    description: "以传统汉方为灵感，把人参、百合、茯苓、雪梨与罗汉果做成随手可饮的日常清润。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "五重植萃，科学配比",
      description:
        "人参、百合、茯苓、雪梨与罗汉果，按官方配方比例调配，灵感来自传统汉方《人参百合汤》。",
    },
    {
      icon: "flask",
      title: "道地本草原料",
      description:
        "长白山人参、湖南龙山百合、四川广元茯苓；原料产地信息整理自官方详情图。",
    },
    {
      icon: "package",
      title: "一撕即饮",
      description:
        "每条 10g，独立包装，开袋直接饮用；不用冲泡，放在通勤包或办公桌都方便。",
    },
  ],
  story: {
    kicker: "HANBEN RITUAL",
    title: "把清润，装进随身的小袋",
    description:
      "换季干燥、久居室内，或一场长谈之后，撕开一袋，清爽的口感让日常多一点舒展。",
    note: "汉本萃清润饮品以传统汉方为灵感，把人参、百合、茯苓、雪梨与罗汉果收进一条 10g 的小袋；不占杯子、不用冲泡，开袋就是一口清润。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FIVE HERBS",
    title: "五味植萃与规格",
    unit: "原料与规格",
    note: "原料产地、配料与规格整理自官方详情图；具体成分与含量以包装标示为准。",
    items: [
      { label: "人参", value: "长白山产区", note: "5 年培育，参体紧实饱满" },
      { label: "百合", value: "湖南龙山", note: "国家地理标志产品" },
      { label: "茯苓", value: "四川广元", note: "国家地理标志产品" },
      { label: "雪梨", value: "梨汁粉", note: "清透口感" },
      { label: "罗汉果", value: "罗汉果浓缩汁", note: "清甜来源" },
      { label: "规格", value: "10g × 30 包", note: "独立条装，开袋即饮" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、保存条件与不适宜人群，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY RITUAL",
    title: "每天一小袋，给自己一点清润。",
    description: "不必特意准备，撕开就能喝；把清润放进通勤包、办公室抽屉或家里的茶几。",
  },
  specs: [
    { label: "商品编号", value: "40872" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃清润饮品 30 条装" },
    { label: "净含量", value: "10g/包 × 30 包（共 300g）" },
    { label: "产品类型", value: "植物饮料" },
    {
      label: "配料",
      value:
        "水、抗性糊精、梨汁粉、人参（人工种植）提取物、百合提取物、茯苓提取物、罗汉果浓缩汁等；完整配料以包装标示为准",
    },
    { label: "保质期", value: "18 个月" },
    { label: "使用方法", value: "开袋直接饮用" },
    { label: "保存方法", value: "阴凉干燥处保存，每包开封后立即饮用" },
    { label: "执行标准", value: "Q/JTXN 0403S" },
    { label: "食品生产许可证编号", value: "SC1064212000028" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "官方定价", value: "¥368.00" },
  ],
  usage:
    "开袋直接饮用；具体食用量以包装标示为准。人参每日食用量不超过 3g，本品每包折合人参约 0.3g。",
  storage:
    "置于阴凉干燥处保存，避免阳光直射；每包开封后请立即饮用。沉淀物属自然现象，如遇包装破损或胀包请勿饮用。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品，不具有疾病预防、治疗或保健功能。孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用；人参每日食用量不超过 3g，本品每包折合人参约 0.3g。请置于儿童无法触及处。",
  suitableFor: "日常有清润饮用需求、希望以便携方式安排植物饮品的成年人。",
  notSuitableFor: "孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用；对本品任一配料过敏者慎用。",
  skus: [
    {
      id: "amway-hanben-drink-40872-30pack",
      name: "10g × 30 包",
      subtitle: "独立条装 · 开袋即饮",
      priceCny: 368,
      netContentText: "10g × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40872",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

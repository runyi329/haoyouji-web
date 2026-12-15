import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41058_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41058";

export const amwayToothpaste41058: AmwayProduct = {
  key: "amway-toothpaste-41058",
  skuCode: "41058",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健多效含氟牙膏200G",
  shortName: "多效含氟牙膏",
  subtitle: "含氟配方，五重口腔守护",
  description:
    "以独家 REMINACT™ 含氟配方（氟化钠）为核心，搭配天然矿石来源的水合硅石与纽崔莱认证薄荷精油，把防蛀、清洁、减少软垢、亮白与清新口气收进每天两次的刷牙里。配方 0 酒精、0 蔗糖、0 漂白剂、0 尼泊金酯，200g 常规装配升级翻盖，早晚各一次即可完成日常口腔清洁。",
  priceCny: 52,
  officialPriceCny: 52,
  salesText: "已售 14.5 万",
  collectionCount: 5392,
  badges: ["REMINACT™ 含氟配方", "五重保护", "纽崔莱薄荷精油"],
  galleryMode: "poster",
  theme: {
    forest: "#1d4c60",
    forestDeep: "#123845",
    green: "#4f9ec4",
    greenSoft: "#e2f1f8",
    heroBg: "#f4fafd",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41058_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41058_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41058_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41058_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "含氟多效，一支照顾五件事",
    description:
      "从防蛀、清洁到亮白与清新口气，把每天两次的刷牙，做成一次完整的口腔护理。",
  },
  highlights: [
    {
      icon: "shield",
      title: "REMINACT™ 含氟配方",
      description:
        "以氟化钠为核心的含氟配方，帮助促进牙齿再矿化、保护牙釉质；官方体外再矿化研究显示，牙齿表面硬度提升 40.7%。",
    },
    {
      icon: "sparkles",
      title: "微米级摩擦因子",
      description:
        "选用天然矿石来源的水合硅石作抛光剂，轻研磨、温和去渍，不伤牙釉质；实验室测试中牙齿亮白度提升 42.42%，表面抛光程度提升 75.84%。",
    },
    {
      icon: "leaf",
      title: "纽崔莱认证薄荷精油",
      description:
        "薄荷叶取自纽崔莱自有及经权威认证的有机农场，带来清凉薄荷香；官方测试中，94% 的受试者使用 4 周后认为有助清新口气。",
    },
  ],
  story: {
    kicker: "ORAL CARE RITUAL",
    title: "早晚两次，把牙齿照顾好",
    description:
      "清晨的第一刷、睡前的最后一次清洁，薄荷的清凉留在齿间，也留在每一次开口里。",
    note: "牙齿每天都在经历食物、饮品与时间的磨砺。丽齿健多效含氟牙膏以 REMINACT™ 含氟配方配合水合硅石抛光粒子与薄荷精油，把防蛀、清洁、亮白与清新口气放进同一支牙膏里，200g 常规装适合居家早晚使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与数据",
    unit: "官方标示",
    note: "数据整理自官方详情页所引用的实验室与消费者测试，效果因人而异；成分、含氟量与包装版本以实物标示为准。",
    items: [
      {
        label: "含氟成分",
        value: "氟化钠",
        note: "具体含氟量以包装标示为准",
      },
      {
        label: "牙齿硬度",
        value: "提升 40.7%",
        note: "官方体外再矿化研究结果",
      },
      {
        label: "亮白度",
        value: "提升 42.42%",
        note: "实验室测试，具 COSMOS 与 ISO16128 认证",
      },
      {
        label: "抛光程度",
        value: "提升 75.84%",
        note: "与去离子水刷牙基线相比",
      },
      {
        label: "清新口气",
        value: "94% 受试者认可",
        note: "官方测试：使用 4 周后认为有助清新口气",
      },
      {
        label: "0 添加",
        value: "4 项",
        note: "0 酒精、0 蔗糖、0 漂白剂、0 尼泊金酯",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "用量、使用方式与儿童使用边界，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "FRESH EVERY DAY",
    title: "每一次开口，都清清爽爽。",
    description: "200g 常规装放在洗漱台上，早晚各一次，把清新与洁净留在日常里。",
  },
  specs: [
    { label: "商品编号", value: "41058" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健多效含氟牙膏200G" },
    { label: "净含量", value: "200g" },
    { label: "规格", value: "200g/支（常规装，另有 50g 旅行装）" },
    { label: "产品类型", value: "含氟牙膏" },
    {
      label: "主要成分",
      value:
        "水、山梨（糖）醇、水合硅石、甘油、丙二醇、月桂醇硫酸酯钠、木糖醇、聚乙二醇-8、纤维素胶、香精、CI 77891、黄原胶、苯甲酸钠、氟化钠、糖精钠、CI 42090；完整成分以包装标示为准",
    },
    { label: "香型", value: "薄荷香（纽崔莱认证薄荷精油）" },
    {
      label: "使用方法",
      value:
        "每天早晚使用，建议每次 1–2g；3–12 岁儿童每次约一粒豌豆大小，需在成人陪同下刷牙",
    },
    { label: "保存方法", value: "阴凉干燥处密封保存，避免阳光直射" },
    { label: "包装", value: "升级翻盖设计，包装用纸通过 FSC 认证" },
    { label: "官方定价", value: "¥52.00" },
  ],
  usage:
    "每天早晚使用，建议每次取用 1–2g；刷牙时让膏体充分接触牙面与牙缝，刷后用清水漱口即可。3–12 岁儿童每次用量约一粒豌豆大小，需在成人陪同下刷牙，谨防吞食。",
  storage:
    "使用后盖紧翻盖，置于阴凉干燥处，避免阳光直射与高温；请置于儿童不易触及的地方。",
  warning:
    "本品为日常口腔清洁用品，不能代替药物治疗。3–12 岁儿童需在成人陪同下使用，谨防吞食；3 岁以下婴幼儿使用前请咨询医生。若口腔持续不适，请及时就医；对本品成分过敏者慎用。",
  suitableFor:
    "有日常刷牙习惯、希望兼顾防蛀与清新口气的成年人；常喝咖啡、茶饮，关注牙齿亮白度的人群。",
  notSuitableFor:
    "3 岁以下婴幼儿不建议直接使用；对本品任何成分过敏者禁用或慎用；口腔有明显不适时，请先咨询医生。",
  skus: [
    {
      id: "amway-toothpaste-41058-200g",
      name: "200g 正装",
      subtitle: "多效含氟牙膏 · 薄荷香",
      priceCny: 52,
      netContentText: "200g",
      unitLabel: "支",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41058",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

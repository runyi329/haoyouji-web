import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_20510_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/20510";

export const amwayProduct20510: AmwayProduct = {
  key: "amway-product-20510",
  skuCode: "20510",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "脑力健康",
  name: "纽崔莱银杏叶苁蓉片",
  shortName: "纽崔莱银杏叶苁蓉片",
  subtitle: "肉苁蓉与银杏叶植萃",
  description:
    "以肉苁蓉提取物和银杏叶提取物组成双重植物配方，每片480mg，每瓶60片。官方标注保健功能为辅助改善记忆，每日2次、每次1片，随餐食用。",
  priceCny: 402,
  officialPriceCny: 402,
  salesText: "已售 41258",
  collectionCount: 9419,
  badges: ["双重植物成分", "60片装", "辅助改善记忆"],
  galleryMode: "poster",
  theme: {
    forest: "#53624b",
    forestDeep: "#364332",
    green: "#5f8058",
    greenSoft: "#eaf0e3",
    heroBg: "#faf4e9",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_20510_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_20510_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_20510_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_20510_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE BOTANICALS",
    title: "肉苁蓉与银杏叶，组成双重植物配方",
    description:
      "从肉苁蓉提取物到银杏叶提取物，把两种植物原料整理成每片480mg的日常补充。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "双重植物成分",
      description:
        "原料为肉苁蓉提取物、银杏叶提取物；官方产品图以“双重成分”概括两种植物原料。",
    },
    {
      icon: "flask",
      title: "两种标志性成分",
      description:
        "官方基础信息标示每100g含松果菊苷7.55g、总黄酮醇苷2.85g，标示以包装为准。",
    },
    {
      icon: "shield",
      title: "保健食品，明确食用提醒",
      description:
        "官方标注保健功能为辅助改善记忆，并注明少年儿童、孕妇、乳母不适宜。",
    },
  ],
  story: {
    kicker: "A BOTANICAL DAILY MOMENT",
    title: "从植物图案，读懂两种原料",
    description:
      "白色瓶身上点缀粉色花穗与绿色银杏叶图案，包装将肉苁蓉与银杏叶的植物意象放在一起。",
    note:
      "每瓶60片，每日2次、每次1片，随餐食用。产品有明确的适宜人群与用药提醒，保健食品不是药物，不能代替药物治疗疾病。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "规格与标志性成分",
    unit: "每100g标示含量",
    note: "标志性成分按官方每100g含量整理，非每片含量；具体标示以到货包装为准。",
    items: [
      { label: "松果菊苷", value: "7.55g", note: "每100g含量" },
      { label: "总黄酮醇苷", value: "2.85g", note: "每100g含量" },
      { label: "每片净含量", value: "480mg", note: "官方产品规格" },
      { label: "每瓶片数", value: "60片", note: "480mg/片×60片" },
      { label: "食用方法", value: "每日2次", note: "每次1片，随餐食用" },
      { label: "保质期", value: "24个月", note: "以到货包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "食用方法、不适宜人群和用药边界请先确认；新旧包装将陆续更替，以实际收货为准。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "DAILY BOTANICAL CARE",
    title: "把双重植物成分，放进每日餐食。",
    description: "每日2次、每次1片，随餐食用；按官方标示的人群与用量安排。",
  },
  specs: [
    { label: "商品编号", value: "20510" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱银杏叶苁蓉片" },
    { label: "净含量", value: "480mg/片×60片" },
    { label: "产品类型", value: "保健食品（片剂）" },
    { label: "保健功能", value: "辅助改善记忆（官方标示）" },
    {
      label: "标志性成分",
      value: "每100g含松果菊苷7.55g、总黄酮醇苷2.85g",
    },
    { label: "原料", value: "肉苁蓉提取物、银杏叶提取物" },
    {
      label: "辅料",
      value:
        "微晶纤维素粉（微晶纤维素、二氧化硅）、葡萄糖（葡萄糖、麦芽糊精）、玉米淀粉、交联羧甲基纤维素钠、二氧化硅、硬脂酸镁、包衣剂（羟丙基甲基纤维素、甘油、巴西棕榈蜡）",
    },
    { label: "使用方法", value: "每日2次，每次1片，随餐食用" },
    { label: "保存方法", value: "具体贮存条件以到货包装标示为准" },
    { label: "批准文号", value: "国食健注G20120670" },
    { label: "适宜人群", value: "需要改善记忆者（官方标示）" },
    { label: "不适宜人群", value: "少年儿童、孕妇、乳母" },
    { label: "保质期", value: "24个月（以到货包装标示为准）" },
    { label: "官方定价", value: "¥402.00" },
  ],
  usage: "每日2次，每次1片，随餐食用。",
  storage:
    "具体贮存条件以到货包装标示为准。请放置于儿童触及不到的地方。",
  warning:
    "本品不能代替药物。服用治疗药物的人士以及所有疾病患者在食用前请咨询医生；请放置于儿童触及不到的地方；适宜人群外的人群不推荐使用本产品。保健食品不是药物，不能代替药物治疗疾病。",
  suitableFor: "官方标注适宜人群：需要改善记忆者。",
  notSuitableFor:
    "少年儿童、孕妇、乳母；适宜人群外的人群不推荐使用本产品。服用治疗药物的人士以及所有疾病患者在食用前请咨询医生。",
  skus: [
    {
      id: "amway-product-20510-480mg-60",
      name: "480mg/片×60片",
      subtitle: "肉苁蓉与银杏叶提取物 · 随餐食用",
      priceCny: 402,
      netContentText: "480mg/片×60片",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=20510",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

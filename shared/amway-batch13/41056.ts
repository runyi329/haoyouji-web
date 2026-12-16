import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41056_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41056";

export const amwayProduct41056: AmwayProduct = {
  key: "amway-product-41056",
  skuCode: "41056",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健浓缩漱口水72ML",
  shortName: "浓缩漱口水",
  subtitle: "浓缩配方，量杯盖一体",
  description:
    "以 CPC（西吡氯铵）为活性成分，采用不含酒精的浓缩配方，定位日常口腔清洁与清新口气护理。外盖量杯一体化，按压喷头取用，按标示加水稀释后漱口，适合早晚口腔清洁时使用。",
  priceCny: 150,
  officialPriceCny: 150,
  salesText: "已售 6891",
  collectionCount: 874,
  badges: ["0酒精", "CPC配方", "量杯盖一体"],
  galleryMode: "poster",
  theme: {
    forest: "#315f6d",
    forestDeep: "#254c58",
    green: "#79a865",
    greenSoft: "#edf6f3",
    heroBg: "#f6fbfa",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41056_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41056_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41056_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41056_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "浓缩取用，给口腔清洁留30秒",
    description:
      "CPC 活性成分与按压式浓缩瓶装搭配，配合外盖量杯，按标示稀释后漱口。",
  },
  highlights: [
    {
      icon: "flask",
      title: "CPC（西吡氯铵）",
      description:
        "详情长图标示活性成分为西吡氯铵，即 CPC；使用时请按照包装标示的配比取用。",
    },
    {
      icon: "shield",
      title: "0酒精，不含蔗糖",
      description:
        "详情长图标示配方不含酒精、蔗糖，并说明不添加色素、过氧化物及 SLS 类表面活性剂。",
    },
    {
      icon: "package",
      title: "外盖量杯一体化",
      description:
        "绿色外盖兼作量杯，配合按压喷头取用；官方说明为喷 4 下，再加水至第二条刻度线 20mL。",
    },
  ],
  story: {
    kicker: "ORAL CARE ROUTINE",
    title: "早晚一漱，把清爽留在日常",
    description:
      "早晚刷牙后，将浓缩漱口水按标示稀释，给口腔清洁留出 30 秒；餐后也可按包装指引使用。",
    note:
      "72mL 浓缩漱口水把按压取用与外盖量杯结合，按喷 4 下、加水至 20mL、漱洗 30 秒的官方说明使用，让口腔清洁步骤更简洁。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "瓶装规格与使用要点",
    unit: "关键信息",
    note:
      "整理自官方产品长图；实验数据未展开，实际配方、包装与用量请以实物标示为准。",
    items: [
      { label: "净含量", value: "72mL", note: "瓶装浓缩漱口水" },
      { label: "活性成分", value: "西吡氯铵（CPC）", note: "按官方产品信息标示" },
      { label: "酒精", value: "0酒精", note: "配方不含酒精" },
      { label: "蔗糖", value: "不含蔗糖", note: "配方不添加蔗糖" },
      { label: "稀释配比", value: "20mL", note: "浓缩液喷 4 下，加水至第二条刻度线" },
      { label: "漱洗时间", value: "30 秒", note: "按官方说明使用，早晚各一次" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU USE",
    title: "使用须知",
    description:
      "先核对刻度与用量，使用时避免吞咽；保存方法请以实物包装标示为准。",
    usageTitle: "怎么稀释与使用",
    storageTitle: "怎么保存",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "A FRESH DAILY ROUTINE",
    title: "把清爽，留在早晚的日常。",
    description:
      "丽齿健浓缩漱口水以 72mL 瓶装搭配量杯盖，按标示稀释后漱口，给日常口腔清洁多一步。",
  },
  specs: [
    { label: "商品编号", value: "41056" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健浓缩漱口水72ML" },
    { label: "净含量", value: "72mL" },
    { label: "产品类型", value: "浓缩漱口水" },
    { label: "活性成分", value: "西吡氯铵（CPC）" },
    { label: "包装结构", value: "外盖量杯一体化，按压喷头取用" },
    {
      label: "使用方法",
      value: "按下喷头，往量杯喷 4 下，加水至第二条刻度线，漱洗 30 秒；早晚各一次",
    },
    { label: "推荐稀释量", value: "浓缩液喷 4 下，加水至 20mL 刻度线" },
    {
      label: "保存方法",
      value: "官方商品页及详情长图未列明专门保存条件；使用后旋紧瓶盖，具体保存要求以包装标示为准",
    },
    {
      label: "注意事项",
      value: "避免入眼，不慎入眼请立即用大量清水冲洗；请勿吞服，请置于儿童不易触及的地方",
    },
    {
      label: "不适宜人群",
      value: "6 岁以下儿童不建议使用；孕妇、乳母、有口腔问题、正在服药或手术人群，建议使用前咨询医生；对该类产品或成分过敏者禁用或慎用",
    },
    { label: "官方定价", value: "¥150.00" },
  ],
  usage:
    "取下外盖量杯，按下喷头向量杯喷 4 下，加水至第二条刻度线（20mL），漱洗 30 秒；早晚各一次，餐后可按包装指引使用。",
  storage:
    "官方商品页及详情长图未列明专门保存条件。使用后请旋紧瓶盖，具体保存方法以包装标示为准。",
  warning:
    "避免接触眼睛，如不慎入眼，请立即用大量清水冲洗。请勿吞服，请置于儿童不易触及的地方。6 岁以下儿童不建议使用；孕妇、乳母、有口腔问题、正在服用药物或手术人群，建议使用前咨询医生。对该类产品或成分过敏者禁用或慎用。",
  suitableFor: "有日常口腔清洁与清新口气护理需求的用户；6 岁以下儿童不建议使用。",
  notSuitableFor:
    "6 岁以下儿童不建议使用；孕妇、乳母、有口腔问题、正在服药或手术人群建议使用前咨询医生；对该类产品或成分过敏者禁用或慎用。",
  skus: [
    {
      id: "amway-product-41056-72ml",
      name: "72mL",
      subtitle: "浓缩漱口水 · 外盖量杯一体化",
      priceCny: 150,
      netContentText: "72mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41056",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

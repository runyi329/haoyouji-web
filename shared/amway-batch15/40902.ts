import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40902_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40902";

export const amwayProduct40902: AmwayProduct = {
  key: "amway-product-40902",
  skuCode: "40902",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿深层保湿面膜（5片）",
  shortName: "雅姿®深层保湿面膜",
  subtitle: "植萃保湿，天丝轻薄贴肤",
  description:
    "以金钗石斛茎提取物与细齿樱桃花提取物为植物精萃，搭配天丝膜布，面向肌肤干燥时的日常保湿护理。5片装，每片净含量22mL，适合妆前、熬夜加班后或换季时使用。",
  priceCny: 79,
  officialPriceCny: 79,
  salesText: "已售 5207",
  collectionCount: 3405,
  badges: ["深层保湿", "天丝膜布", "植物精萃"],
  galleryMode: "poster",
  theme: {
    forest: "#355b65",
    forestDeep: "#233f4c",
    green: "#467b84",
    greenSoft: "#edf2f4",
    heroBg: "#f7fafb",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_40902_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40902_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40902_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40902_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "给干燥肌肤，留一片水润",
    description:
      "金钗石斛与樱花植物精萃，搭配轻、透、薄的天丝膜布，把日常保湿护理收进一片面膜。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "金钗石斛与樱花精萃",
      description:
        "官方详情图标注金钗石斛茎提取物与细齿樱桃花提取物。具体成分及含量以包装标示为准。",
    },
    {
      icon: "package",
      title: "天丝膜布轻、透、薄",
      description:
        "官方详情图强调膜布的轻、透、薄体验，并标注为天然植物纤维。具体敷用感受以实际使用为准。",
    },
    {
      icon: "sparkles",
      title: "日常保湿护理",
      description:
        "妆前、熬夜加班后或换季时，都可以放进日常护肤流程。具体使用方法以包装标示为准。",
    },
  ],
  story: {
    kicker: "DAILY HYDRATING MOMENT",
    title: "妆前或加班后，敷一片",
    description:
      "整理好妆容前的片刻，或结束加班后的休息时间，为日常护肤留出一段安静的水润时光。",
    note: "每片22mL，5片装。金钗石斛与樱花植物精萃搭配天丝膜布，适合作为肌肤干燥时的日常保湿护理；官方商品页提示新旧包装随机发货。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "净含量与产品要点",
    unit: "每片22mL",
    note: "规格整理自官方商品页与主图；成分、使用及保存细节以包装标示为准。",
    items: [
      { label: "净含量", value: "22mL × 5片", note: "每片22mL，一盒5片" },
      { label: "膜布材质", value: "天丝膜布", note: "官方详情图标注为天然植物纤维" },
      {
        label: "核心植物精萃",
        value: "金钗石斛茎提取物",
        note: "官方详情图注明，具体成分及含量以包装标示为准",
      },
      {
        label: "樱花植物精萃",
        value: "细齿樱桃花提取物",
        note: "官方详情图与全文注释所列，具体成分及含量以包装标示为准",
      },
      {
        label: "保湿标注",
        value: "24小时长效保湿",
        note: "官方详情图标注为第三方测试数据，实际效果因人而异",
      },
      {
        label: "包装版本",
        value: "新旧包装随机发货",
        note: "官方详情图注明包装换新、品质如一，以到货实物为准",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "敷用时长、保存方式与使用注意请先确认；新旧包装随机发货，以到货标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A HYDRATING MOMENT",
    title: "把保湿，放进日常。",
    description: "一片面膜的片刻护理，为妆前、加班后或换季时的护肤流程留一点水润。",
  },
  specs: [
    { label: "商品编号", value: "40902" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿深层保湿面膜（5片）" },
    { label: "净含量", value: "22mL × 5片" },
    { label: "产品类型", value: "面膜（面部护肤用品）" },
    { label: "膜布材质", value: "天丝膜布（天然植物纤维）" },
    {
      label: "植物精萃",
      value: "金钗石斛茎提取物、细齿樱桃花提取物；完整成分及含量以包装标示为准",
    },
    {
      label: "使用方法",
      value: "按包装标示，将面膜敷于清洁后的面部；具体敷用时长与后续护理步骤以包装标示为准",
    },
    { label: "保存方法", value: "以包装标示为准" },
    { label: "包装说明", value: "新旧包装随机发货，包装换新、品质如一" },
    { label: "官方定价", value: "¥79.00" },
  ],
  usage:
    "按包装标示，将面膜敷于清洁后的面部；具体敷用时长、后续护理步骤以包装标示为准。",
  storage: "保存方法以包装标示为准。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。新旧包装随机发货，实际包装及具体使用注意以到货标示为准。",
  suitableFor:
    "关注肌肤干燥状态，希望进行妆前、熬夜加班后或换季日常保湿护理的人群；具体肤质适用性以包装标示及实际使用为准。",
  notSuitableFor:
    "肌肤有破损、红肿或明显不适时请暂停使用；具体不适用人群以包装标示为准。",
  skus: [
    {
      id: "amway-product-40902-22ml-5",
      name: "雅姿深层保湿面膜（5片）",
      subtitle: "每片22mL · 天丝膜布",
      priceCny: 79,
      netContentText: "22mL × 5片",
      unitLabel: "片",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40902",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

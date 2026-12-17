import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40976_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40976";

export const amwayProduct40976: AmwayProduct = {
  key: "amway-product-40976",
  skuCode: "40976",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿深层保湿面膜（30片）",
  shortName: "雅姿®深层保湿面膜",
  subtitle: "深层保湿，膜布轻透服帖",
  description:
    "以金钗石斛茎提取物与细齿樱花精粹为植物成分，搭配轻透天丝膜布。每片净含量22mL，30片家庭装，适合妆前、熬夜加班后或换季时的日常基础保湿护理。",
  priceCny: 399,
  officialPriceCny: 399,
  salesText: "已售 7879",
  collectionCount: 3410,
  badges: ["深层保湿", "24小时保湿", "天丝膜布"],
  galleryMode: "poster",
  theme: {
    forest: "#315c67",
    forestDeep: "#234751",
    green: "#508d9d",
    greenSoft: "#e4f2f4",
    heroBg: "#f6fafb",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40976_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40976_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40976_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40976_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "把基础保湿，放进日常护肤",
    description:
      "金钗石斛茎提取物与细齿樱花精粹搭配天丝膜布，适合妆前、加班后或换季时的日常基础保湿护理。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "金钗石斛与樱花精粹",
      description:
        "官方详情图列出金钗石斛茎提取物及细齿樱花精粹，并搭配植物精粹标识。",
    },
    {
      icon: "droplets",
      title: "官方标注24小时保湿",
      description:
        "官方包装背面说明24小时长效保湿数据来自第三方评估，实际效果因人而异。",
    },
    {
      icon: "package",
      title: "轻透天丝膜布",
      description:
        "官方详情图标示天丝膜布轻、透、薄，并说明天然植物纤维膜布；实际贴合与肤感因人而异。",
    },
  ],
  story: {
    kicker: "SKIN CARE ROUTINE",
    title: "给日常护肤，留一刻水润",
    description:
      "妆前留出片刻，加班后回到基础护肤，换季时从一片面膜开始；把保湿放进日常护肤流程。",
    note: "30片家庭装，每片净含量22mL，适合作为日常基础保湿护理中的一步。搭配与后续护肤步骤请按包装标示及个人护肤习惯使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "净含量与使用要点",
    unit: "每片 22mL",
    note: "规格、植物成分名称及使用场景整理自官方详情图；实际包装及成分信息以到货标示为准。",
    items: [
      { label: "每片净含量", value: "22mL", note: "每盒30片，家庭装" },
      { label: "膜布材质", value: "天丝膜布", note: "官方详情图标示为天然植物纤维" },
      { label: "植物成分", value: "金钗石斛茎提取物", note: "官方详情图及包装成分表列示" },
      { label: "樱花精粹", value: "细齿樱花精粹", note: "包装成分表列有细齿樱花花提取物" },
      { label: "敷用时长", value: "约15分钟", note: "取下后用指腹轻柔按摩，再继续护肤" },
      { label: "包装说明", value: "新旧包装随机发货", note: "包装及标签以到货实物为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "敷用时长、储存条件与使用边界，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A HYDRATING MOMENT",
    title: "给日常基础保湿，留出一点时间。",
    description: "展开一片面膜，留待约十五分钟，完成日常护肤流程中的一小步。",
  },
  specs: [
    { label: "商品编号", value: "40976" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿深层保湿面膜（30片）" },
    { label: "官方商品名称", value: "雅姿®深层保湿面膜[仙草面膜]" },
    { label: "净含量", value: "22mL × 30片" },
    { label: "产品类型", value: "面膜（面部护肤用品）" },
    { label: "膜布材质", value: "天丝膜布" },
    {
      label: "使用方法",
      value: "洁面后，将面膜展开并轻敷于面部，调整至与肌肤轮廓贴合；待约15分钟后取下，用指腹轻柔按摩，再继续后续护肤。",
    },
    {
      label: "保存方法",
      value: "请避免阳光直射，存放于阴凉处；生产批号及限期使用日期见包装标注。",
    },
    {
      label: "注意事项",
      value: "三岁以下儿童勿用，避免直接接触眼睛；如有不适，请暂停使用。",
    },
    { label: "包装说明", value: "新旧包装随机发货，包装及标签以到货实物为准。" },
    { label: "官方定价", value: "¥399.00" },
  ],
  usage:
    "洁面后，将面膜展开并轻敷于面部，稍作调整使其与肌肤轮廓贴合；待约15分钟后取下，用指腹轻柔按摩，再继续后续护肤流程。",
  storage:
    "请避免阳光直射，存放于阴凉处；生产批号及限期使用日期见包装标注。",
  warning:
    "仅限外用，三岁以下儿童勿用，避免直接接触眼睛。如出现不适，请暂停使用。新旧包装可能随机发货，具体包装及标签信息以到货实物为准。",
  suitableFor:
    "希望进行日常基础保湿护理的人群，可于妆前、熬夜加班后或换季时使用。",
  notSuitableFor:
    "三岁以下儿童勿用；肌肤出现不适时，请暂停使用。",
  skus: [
    {
      id: "amway-product-40976-22ml-30",
      name: "22mL × 30片",
      subtitle: "雅姿深层保湿面膜 · 天丝膜布",
      priceCny: 399,
      netContentText: "22mL × 30片",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40976",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

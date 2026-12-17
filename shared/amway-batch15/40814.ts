import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40814_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40814";

export const amwayProduct40814: AmwayProduct = {
  key: "amway-product-40814",
  skuCode: "40814",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿光透焕亮面膜（5片）",
  shortName: "雅姿光透焕亮面膜",
  subtitle: "植萃补水，膜布柔贴透气",
  description:
    "以金钗石斛茎提取物、突厥蔷薇花水与维生素C衍生物组成护肤配方，搭配黑茶天丝膜布。适合妆前、加班后或日常护肤时使用，为肌肤提供水润护理。",
  priceCny: 79,
  officialPriceCny: 79,
  salesText: "已售 5676",
  collectionCount: 3405,
  badges: ["金钗石斛", "黑茶天丝膜布", "维生素C衍生物"],
  galleryMode: "poster",
  theme: {
    forest: "#514168",
    forestDeep: "#3b3051",
    green: "#8062b1",
    greenSoft: "#eee9fa",
    heroBg: "#f8f5fd",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40814_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_40814_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40814_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40814_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "把植萃与花水，带进日常护肤",
    description:
      "金钗石斛茎提取物、突厥蔷薇花水与维生素C衍生物，搭配黑茶天丝膜布，为日常补水护理留出一片面膜的时间。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "金钗石斛茎提取物",
      description:
        "官方详情图将金钗石斛茎提取物作为护肤成分介绍，并标注其含植物多糖；具体成分含量以包装标示为准。",
    },
    {
      icon: "package",
      title: "黑茶天丝膜布",
      description:
        "官方详情图标注为天然植物纤维膜布，强调柔软、贴合、透气的膜布体验。",
    },
    {
      icon: "droplets",
      title: "维生素C衍生物与花水",
      description:
        "旧包装背面标示维生素C衍生物为抗坏血酸磷酸酯镁，搭配突厥蔷薇花水；具体配方以到货包装标示为准。",
    },
  ],
  story: {
    kicker: "SKIN CARE ROUTINE",
    title: "给日常护肤，留一刻水润",
    description:
      "妆前整理妆容，加班后舒缓片刻，把植物精粹与花水放进日常护肤流程，为肌肤留一片面膜的时间。",
    note: "每片精华液净含量25mL，黑茶天丝膜布搭配金钗石斛茎提取物等成分；每盒5片，敷用后轻柔按摩，再继续后续护肤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "净含量与使用要点",
    unit: "每片 25mL",
    note: "规格与成分信息整理自官方详情长图及包装标示；具体配方与使用条件以到货包装为准。",
    items: [
      { label: "每片精华液", value: "25mL", note: "每盒5片" },
      { label: "膜布材质", value: "黑茶天丝膜布", note: "官方标注为天然植物纤维" },
      { label: "护肤成分", value: "金钗石斛茎提取物", note: "官方详情图介绍其含植物多糖" },
      { label: "花水成分", value: "突厥蔷薇花水", note: "包装标示为ROSE DAMASCENA花水" },
      { label: "维生素C衍生物", value: "抗坏血酸磷酸酯镁", note: "旧包装背面标示，具体配方以包装为准" },
      { label: "敷用时长", value: "约15分钟", note: "取下后轻柔按摩，再继续后续护肤" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "敷用时长、保存方式与使用边界，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A GENTLE MOMENT",
    title: "把水润，留给今天的肌肤。",
    description: "一片面膜，十五分钟，完成日常补水护理的一小步。",
  },
  specs: [
    { label: "商品编号", value: "40814" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿光透焕亮面膜（5片）" },
    { label: "净含量", value: "25mL × 5片" },
    { label: "产品类型", value: "面膜（面部护肤用品）" },
    { label: "护肤成分", value: "金钗石斛茎提取物、突厥蔷薇花水、维生素C衍生物；完整配方以包装标示为准" },
    { label: "膜布材质", value: "黑茶天丝膜布" },
    {
      label: "使用方法",
      value: "洁面后，展开面膜，轻敷于面部并调整至贴合；待约15分钟后取下，用指腹轻柔按摩，再继续后续护肤流程",
    },
    { label: "保存方法", value: "避免阳光直射，存放于阴凉处；生产批号及限期使用日期见包装标注" },
    { label: "注意事项", value: "仅限外用；三岁以下儿童勿用；避免直接接触眼睛，如有不适请暂停使用" },
    { label: "官方定价", value: "¥79.00" },
  ],
  usage:
    "洁面后，展开面膜并轻敷于面部，稍作调整使其与肌肤轮廓贴合；待约15分钟后取下，用指腹轻柔按摩，再继续后续护肤流程。",
  storage:
    "避免阳光直射，存放于阴凉处。生产批号及限期使用日期见包装标注。",
  warning:
    "仅限外用，三岁以下儿童勿用，避免直接接触眼睛。如出现不适，请暂停使用。请按包装标示使用；具体配方及使用条件以到货实物为准。",
  suitableFor:
    "需要日常补水护理的人群，可用于妆前、加班后或日常护肤场景。",
  notSuitableFor:
    "三岁以下儿童勿用；肌肤或眼部出现不适时，请暂停使用。",
  skus: [
    {
      id: "amway-product-40814-25ml-5",
      name: "25mL × 5片",
      subtitle: "雅姿光透焕亮面膜 · 黑茶天丝膜布",
      priceCny: 79,
      netContentText: "25mL × 5片",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40814",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

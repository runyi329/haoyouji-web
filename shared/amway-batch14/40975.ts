import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40975_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40975";

export const amwayProduct40975: AmwayProduct = {
  key: "amway-product-40975",
  skuCode: "40975",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿深层保湿面膜30片装",
  shortName: "清润面膜30",
  subtitle: "水润清透，无惧油光肌",
  description:
    "以金钗石斛提取物、突厥蔷薇花水与泛醇成分为核心，采用黑茶天丝膜布，每片含25mL精华，30片独立包装。官方展示可用于妆前保湿、加班、干燥机舱及换季等日常护理场景。",
  priceCny: 399,
  officialPriceCny: 399,
  salesText: "已售 849",
  collectionCount: 3405,
  badges: ["清润保湿", "植物精萃", "30片家庭装"],
  galleryMode: "poster",
  theme: {
    forest: "#486b64",
    forestDeep: "#2d4a45",
    green: "#6db494",
    greenSoft: "#e6f3eb",
    heroBg: "#f3f8f4",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40975_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_40975_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40975_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40975_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一片面膜，清润保湿",
    description:
      "围绕植物成分、膜布质感与日常护理场景整理，让每次敷面膜更清楚。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "植物成分搭配",
      description:
        "官方详情标注金钗石斛提取物、突厥蔷薇花水与泛醇成分；具体成分及含量以包装标示为准。",
    },
    {
      icon: "droplets",
      title: "黑茶天丝膜布",
      description:
        "采用天然植物纤维膜布，官方说明为独特S纹网状织法，立体剪裁，贴合不同脸型。",
    },
    {
      icon: "package",
      title: "30片独立包装",
      description:
        "每片含25mL精华，30片家庭装；官方展示妆前、加班及换季等日常保湿护理场景。",
    },
  ],
  story: {
    kicker: "DAILY HYDRATION",
    title: "把清润保湿，放进日常护理",
    description:
      "面膜展开，轻敷于面部，稍作调整与肌肤轮廓贴合；静敷片刻，取下面膜后接续后续肌肤保养流程。",
    note: "独立片装便于按次取用。官方产品资料围绕清润保湿、植物成分与贴合膜布展开，适合妆前、加班或差旅中的日常护理安排。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "MASK ESSENTIALS",
    title: "面膜规格与使用信息",
    unit: "包装信息",
    note: "配方与规格整理自官方详情长图及商品页；完整成分、批次及使用期限以包装标示为准。",
    items: [
      { label: "规格", value: "25mL × 30片", note: "每片面膜精华液25mL，30片装" },
      { label: "植物成分", value: "金钗石斛茎提取物", note: "官方详情标注为金钗石斛" },
      { label: "玫瑰成分", value: "突厥蔷薇花水", note: "官方详情称大马士革玫瑰" },
      { label: "配方成分", value: "泛醇", note: "官方详情标注为维原B5泛醇" },
      { label: "膜布", value: "黑茶天丝膜布", note: "天然植物纤维，S纹网状织法，立体剪裁" },
      { label: "敷面时间", value: "15分钟", note: "轻敷并调整贴合，取下后接续后续保养流程" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU USE",
    title: "使用须知",
    description: "使用时间、保存条件与注意事项，请按包装标示确认。",
    usageTitle: "怎么敷",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A QUIET MASK MOMENT",
    title: "给日常，留一片清润时刻。",
    description: "展开、轻敷、调整贴合；15分钟后取下，接续后续肌肤保养流程。",
  },
  specs: [
    { label: "商品编号", value: "40975" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿深层保湿面膜30片装" },
    { label: "净含量", value: "25mL × 30片" },
    { label: "产品类型", value: "面膜" },
    {
      label: "主要成分",
      value: "金钗石斛茎提取物、突厥蔷薇花水、泛醇等；完整成分以包装标示为准",
    },
    {
      label: "膜布材质",
      value: "黑茶天丝膜布（天然植物纤维，S纹网状织法，立体剪裁）",
    },
    {
      label: "使用方法",
      value: "展开面膜，轻敷于面部，调整至与肌肤轮廓贴合；敷15分钟后取下，接续后续肌肤保养流程",
    },
    { label: "保存方法", value: "请避免阳光直射，存放于阴凉处；使用期限以包装标示为准" },
    { label: "执行标准", value: "粤G妆网备字2021686842（以包装标示为准）" },
    { label: "注意事项", value: "三岁以下儿童勿用，避免直接触及眼睛；如有不适，请暂停使用" },
    { label: "官方定价", value: "¥399.00" },
  ],
  usage:
    "将面膜展开，轻敷于面部，稍作调整使其与肌肤轮廓贴合。敷15分钟后取下面膜，接续后续肌肤保养流程；使用顺序以包装标示为准。",
  storage:
    "请避免阳光直射，存放于阴凉处。使用期限、批次及具体包装版本以实物标示为准。",
  warning:
    "仅限外用，避免入口及直接触及眼睛。三岁以下儿童勿用；如有不适，请暂停使用；肌肤有异常情况时请勿使用。",
  suitableFor:
    "官方展示用于妆前保湿、加班、干燥机舱及换季等日常护理场景，具体使用安排请按包装标示确认。",
  notSuitableFor:
    "三岁以下儿童勿用；对本品成分过敏者请勿使用。避免直接触及眼睛，如有不适请暂停使用。",
  skus: [
    {
      id: "amway-product-40975-30",
      name: "30片/盒",
      subtitle: "每片25mL · 清润保湿",
      priceCny: 399,
      netContentText: "25mL × 30片",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40975",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

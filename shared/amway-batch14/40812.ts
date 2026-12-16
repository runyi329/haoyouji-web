import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40812_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40812";

export const amwayProduct40812: AmwayProduct = {
  key: "amway-product-40812",
  skuCode: "40812",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿深层保湿面膜5片装",
  shortName: "清润面膜5",
  subtitle: "清润保湿，膜布软贴透",
  description:
    "以突厥蔷薇花水、金钗石斛茎提取物与维B5泛醇为核心成分，搭配黑茶天丝膜布。清爽保湿的日常护理，适合妆前、熬夜加班或换季时使用。",
  priceCny: 79,
  officialPriceCny: 79,
  salesText: "已售 822",
  collectionCount: 3405,
  badges: ["清润保湿", "黑茶天丝膜布", "维B5泛醇"],
  galleryMode: "poster",
  theme: {
    forest: "#426359",
    forestDeep: "#314b44",
    green: "#6ba986",
    greenSoft: "#e4f3e7",
    heroBg: "#f4faf5",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_40812_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_40812_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40812_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40812_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "清润保湿，从一片面膜开始",
    description:
      "黑茶天丝膜布搭配植物精粹与维B5泛醇，为妆前、加班后和换季时的日常护理留出一点清润。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "植物精粹与维B5泛醇",
      description:
        "添加突厥蔷薇花水、金钗石斛茎提取物等植物成分，微量成分中包含维B5泛醇。",
    },
    {
      icon: "droplets",
      title: "清爽保湿的护肤体验",
      description:
        "官方详情图标注“清爽不油腻”；具体肤感与适用范围以实际使用及包装标示为准。",
    },
    {
      icon: "package",
      title: "黑茶天丝膜布",
      description:
        "官方详情图标注为天然植物纤维膜布，强调软、贴、透的膜布体验。",
    },
  ],
  story: {
    kicker: "SKIN CARE ROUTINE",
    title: "给日常护肤，留一刻清润",
    description:
      "妆前整理妆容，加班后舒展片刻，换季时回到基础保湿；把一片面膜放进日常护肤流程。",
    note: "这款产品包装标示名称为雅姿清润保湿面膜，每片精华液净含量25mL。搭配黑茶天丝膜布与植物精粹，使用时静待15分钟，再进入后续护肤步骤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "净含量与使用要点",
    unit: "每片 25mL",
    note: "规格与成分信息整理自官方详情长图包装背面；微量成分及实际包装版本以到货标示为准。",
    items: [
      { label: "每片精华液", value: "25mL", note: "每盒5片，共125mL" },
      { label: "膜布材质", value: "黑茶天丝膜布", note: "官方详情图标示为天然植物纤维" },
      { label: "植物成分", value: "金钗石斛茎提取物", note: "包装成分表列于其他微量成分" },
      { label: "花水成分", value: "突厥蔷薇花水", note: "包装标示为 ROSA DAMASCENA 花水" },
      { label: "微量成分", value: "泛醇（维B5）", note: "完整成分及含量以包装标示为准" },
      { label: "敷用时长", value: "约15分钟", note: "取下面膜后轻柔按摩，再继续护肤" },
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
    kicker: "A FRESH MOMENT",
    title: "把清润，留给今天的肌肤。",
    description: "一片面膜，十五分钟，完成日常基础保湿护理的一小步。",
  },
  specs: [
    { label: "商品编号", value: "40812" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿深层保湿面膜5片装" },
    { label: "包装标示名称", value: "雅姿清润保湿面膜" },
    { label: "净含量", value: "25mL × 5片" },
    { label: "产品类型", value: "面膜（面部护肤用品）" },
    {
      label: "主要成分",
      value: "水、丁二醇、甘油聚醚-26、甘油、双-PEG-18 甲基醚二甲基硅烷、突厥蔷薇花水、PEG-40 氢化蓖麻油、丙二醇、出芽短梗酶多糖、黄原胶",
    },
    {
      label: "其他微量成分",
      value: "泛醇、金钗石斛茎提取物、吴茱萸果提取物、梅果提取物等；完整成分以包装标示为准",
    },
    { label: "膜布材质", value: "黑茶天丝膜布" },
    {
      label: "使用方法",
      value: "将面膜展开，轻敷于面部，稍作调整使其与肌肤轮廓贴合，待15分钟后取下面膜，用指腹轻柔按摩，继续后续肌肤保养流程",
    },
    { label: "保存方法", value: "避免阳光直射，存放于阴凉处；生产批号及限期使用日期见包装标注" },
    { label: "注意事项", value: "三岁以下儿童勿用；避免直接接触眼睛；如有不适，请暂停使用" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2021686842" },
    { label: "产品标准号", value: "Q/ALZG 26" },
    { label: "官方定价", value: "¥79.00" },
  ],
  usage:
    "洁面后，将面膜展开并轻敷于面部，稍作调整使其与肌肤轮廓贴合；待15分钟后取下，用指腹轻柔按摩，帮助肌肤吸收，接着进行后续肌肤保养流程。",
  storage:
    "避免阳光直射，存放于阴凉处。生产批号及限期使用日期见包装标注。",
  warning:
    "仅限外用，三岁以下儿童勿用，避免直接接触眼睛。如出现不适，请暂停使用。请按包装标示使用；具体成分及限期使用日期以到货实物为准。",
  suitableFor:
    "希望进行日常清润保湿护理的人群，可在妆前、熬夜加班后或换季时使用。",
  notSuitableFor:
    "三岁以下儿童勿用；肌肤或眼部出现不适时，请暂停使用。",
  skus: [
    {
      id: "amway-product-40812-25ml-5",
      name: "25mL × 5片",
      subtitle: "雅姿清润保湿面膜 · 黑茶天丝膜布",
      priceCny: 79,
      netContentText: "25mL × 5片",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40812",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40517_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40517";

export const amwayProduct40517: AmwayProduct = {
  key: "amway-product-40517",
  skuCode: "40517",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿保湿柔肤水",
  shortName: "雅姿®保湿柔肤水",
  subtitle: "玻尿酸钠益生元，柔润肌肤",
  description:
    "以透明质酸钠、益生元组合与甘草酸二钾为核心，结合白奇亚籽植萃，官方标注帮助保湿、柔韧与调理肌肤屏障。清润柔肤水适合洁面后取适量，轻拍于面部及颈部，作为日常补水护理步骤使用。",
  priceCny: 270,
  officialPriceCny: 270,
  salesText: "已售 5010",
  collectionCount: 1500,
  badges: ["玻尿酸钠", "益生元", "三重浆果"],
  galleryMode: "poster",
  theme: {
    forest: "#2d5663",
    forestDeep: "#1c3c47",
    green: "#388b9a",
    greenSoft: "#e2f1f4",
    heroBg: "#f4fafb",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40517_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40517_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40517_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40517_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "为日常护肤，补上一抹清润",
    description:
      "透明质酸钠、益生元组合与甘草成分，搭配三重浆果发酵成分；把补水与柔润护理放进每天洁面后的步骤。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "玻尿酸钠，柔润肌肤",
      description:
        "官方图示的玻尿酸钠成分为透明质酸钠，卖点侧重形成保湿屏障，为日常补水护理提供清润体验。",
    },
    {
      icon: "leaf",
      title: "益生元与甘草成分",
      description:
        "官方包装标示乳酸杆菌发酵产物与西班牙鼠尾草籽提取物，搭配甘草酸二钾；卖点侧重柔韧与调理肌肤屏障。",
    },
    {
      icon: "sparkles",
      title: "三重浆果发酵成分",
      description:
        "枸杞、蓝莓与越桔三种浆果成分，对应包装所列枸杞果、狭叶越桔果与大果越桔果提取物，搭配日常抗氧化护肤步骤。",
    },
  ],
  story: {
    kicker: "DAILY SKIN ROUTINE",
    title: "洁面之后，留下一抹清润",
    description:
      "取适量于化妆棉或手上，轻柔拍打面部与颈部，把补水护理放进每天的护肤流程。",
    note:
      "雅姿保湿柔肤水以透明质酸钠、益生元组合及甘草酸二钾搭配白奇亚籽植萃，结合三重浆果发酵成分；官方卖点侧重补水、柔润与肌肤屏障调理，实际肤感及配方版本以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE INGREDIENTS",
    title: "成分与使用要点",
    unit: "200ml",
    note:
      "信息整理自官方详情长图及包装背面；新旧包装成分表存在版式差异，完整成分与实际包装版本以到货实物标示为准。",
    items: [
      {
        label: "保湿成分",
        value: "透明质酸钠",
        note: "官方图示为玻尿酸钠，卖点侧重形成保湿屏障",
      },
      {
        label: "益生元组合",
        value: "两种成分",
        note: "乳酸杆菌发酵产物、西班牙鼠尾草籽提取物",
      },
      {
        label: "甘草成分",
        value: "甘草酸二钾",
        note: "官方图示为甘草，卖点侧重舒缓与调理肌肤",
      },
      {
        label: "三重浆果",
        value: "枸杞、蓝莓、越桔",
        note: "分别对应枸杞果、狭叶越桔果、大果越桔果提取物",
      },
      {
        label: "植物精粹",
        value: "白奇亚籽",
        note: "雅姿臻萃美肌系列采用宏邦奇亚白奇亚籽植萃",
      },
      {
        label: "包装版本",
        value: "新旧包装",
        note: "官方图展示两种包装，成分表与产品标示以到货实物为准",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、保存条件和注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A FRESH SKIN ROUTINE",
    title: "把清润，留在今天的护肤里。",
    description: "洁面后轻拍面部与颈部，让日常补水护理成为顺手的一步。",
  },
  specs: [
    { label: "商品编号", value: "40517" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿保湿柔肤水" },
    { label: "净含量", value: "200ml" },
    { label: "产品类型", value: "柔肤水（面部护肤用品）" },
    {
      label: "使用方法",
      value: "洁面后，取适量倒于化妆棉或手上，轻柔拍打于面部及颈部；避开眼周区域",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "英文名称", value: "HYDRATING SMOOTHING TONER" },
    {
      label: "成分标示",
      value: "保湿、益生元与甘草成分；完整成分及实际包装版本以到货实物为准",
    },
    { label: "官方定价", value: "¥270.00" },
  ],
  usage:
    "洁面后，取适量本品倒于化妆棉上或手上，轻柔拍打于面部及颈部。避开眼周区域；可参照官方护肤步骤，在肌底液、精华等护理之前使用。",
  storage: "于干燥阴凉处储存，避免阳光直射；具体生产批号及限期使用日期以包装标示为准。",
  warning:
    "仅限外用，避免直接触及眼睛。如有不适，请暂停使用。请置于儿童不易触及的地方；使用前请先阅读包装说明。",
  suitableFor:
    "适合洁面后需要补水、希望进行日常柔润护理的成年人群；具体肤质适配与实际使用感受以个人肤况及包装标示为准。",
  notSuitableFor:
    "对本品成分过敏者慎用；请避开眼周区域，使用后出现不适时暂停使用。",
  skus: [
    {
      id: "amway-product-40517-200ml",
      name: "200ml 正装",
      subtitle: "雅姿保湿柔肤水 · 清润补水护理",
      priceCny: 270,
      netContentText: "200ml",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40517",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_999786_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/999786";

export const amwayProduct999786: AmwayProduct = {
  key: "amway-product-999786",
  skuCode: "999786",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "身体护理",
  name: "个护家护明星组合",
  shortName: "个护家护明星组合",
  subtitle: "四件日常，洗护清洁",
  description:
    "个护家护明星组合包含雅蜜滋润沐浴乳、丽齿健多效白茶牙膏，以及安利优生活浓缩洗洁精和多效倍洁洗衣液，分别用于沐浴、口腔清洁、餐具清洁与衣物洗涤。四件组合覆盖日常个人护理与家居清洁，各单品请按其包装说明使用。",
  priceCny: 361,
  officialPriceCny: 361,
  salesText: "已售 7194",
  collectionCount: 588,
  badges: ["滋润沐浴乳", "白茶牙膏", "浓缩家清"],
  galleryMode: "poster",
  theme: {
    forest: "#425f67",
    forestDeep: "#29464f",
    green: "#5a8a78",
    greenSoft: "#edf5f0",
    heroBg: "#f5f7f8",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_999786_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_999786_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_999786_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_999786_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "DAILY PERSONAL & HOME CARE",
    title: "四件组合，照顾日常洗护",
    description: "从沐浴、刷牙到餐具清洁与洗衣，将日常用品按用途组合选购。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "雅蜜滋润沐浴乳",
      description:
        "套装含雅蜜滋润沐浴乳「净润养肤大橘瓶」1000ml，用于日常沐浴清洁。",
    },
    {
      icon: "shield",
      title: "丽齿健多效白茶牙膏",
      description:
        "套装含丽齿健「多效白茶牙膏」200g，用于日常口腔清洁与刷牙护理。",
    },
    {
      icon: "package",
      title: "浓缩家清两件",
      description:
        "搭配安利优生活浓缩洗洁精与多效倍洁洗衣液，各1000ml，分别用于餐具清洁和衣物洗涤。",
    },
  ],
  story: {
    kicker: "EVERYDAY ESSENTIALS",
    title: "把常用洗护，收进一份组合",
    description:
      "沐浴乳、牙膏、洗洁精与洗衣液，对应日常生活中的四种清洁需求。官方详情以四件套的形式，将个人清洁与家居护理用品放在同一份清单里。",
    note: "这套商品的价值在于用途清晰的日常用品组合。各单品有独立的使用场景，不共用同一种用法，请按各自包装说明操作。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "SET CONTENTS",
    title: "组合包含四件商品",
    unit: "4 件",
    note: "净含量与商品名称整理自官方详情规格表；各单品的用法与保存条件以包装标示为准。",
    items: [
      { label: "沐浴乳", value: "1000ml", note: "雅蜜滋润沐浴乳「净润养肤大橘瓶」" },
      { label: "牙膏", value: "200g", note: "丽齿健「多效白茶牙膏」" },
      { label: "洗洁精", value: "1000ml", note: "安利优生活浓缩洗洁精" },
      { label: "洗衣液", value: "1000ml", note: "安利优生活多效倍洁洗衣液" },
      { label: "组合用途", value: "个人护理 · 家居清洁", note: "沐浴、口腔清洁、餐具清洁与衣物洗涤" },
      { label: "官方定价", value: "¥361/套", note: "商品编号999786" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本套装包含四件独立商品，使用与保存要求请分别查看各单品包装。",
    usageTitle: "按单品用途使用",
    storageTitle: "分开妥善保存",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "ONE SET FOR DAILY CARE",
    title: "日常用品，各有各的用途。",
    description: "四件组合对应沐浴、口腔清洁、餐具清洁与衣物洗涤；使用前请核对包装说明。",
  },
  specs: [
    { label: "商品编号", value: "999786" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "个护家护明星组合" },
    {
      label: "净含量",
      value: "沐浴乳1000ml + 牙膏200g + 洗洁精1000ml + 洗衣液1000ml",
    },
    { label: "产品类型", value: "个护与家护组合套装" },
    {
      label: "套装内容",
      value: "雅蜜滋润沐浴乳、丽齿健多效白茶牙膏、安利优生活浓缩洗洁精、安利优生活多效倍洁洗衣液，共4件",
    },
    {
      label: "使用方法",
      value: "各单品分别用于沐浴、口腔清洁、餐具清洁和衣物洗涤，具体用量与操作以各单品包装标示为准",
    },
    {
      label: "保存方法",
      value: "官方PDP与详情长图未展示统一保存条件，各单品请按其包装标示妥善保存",
    },
    { label: "销售单位", value: "件（每件含1套四件组合）" },
    { label: "官方定价", value: "¥361.00/套" },
  ],
  usage:
    "套装中的沐浴乳、牙膏、洗洁精和洗衣液用途不同，请分别按各单品包装说明使用；官方PDP与详情长图未展示完整用量及操作步骤，不将单品的用法用于其他单品。",
  storage:
    "各单品请按包装标示的要求分开保存；官方PDP与详情长图未展示统一保存条件、开封后使用期限或保质期，具体以包装标示为准。",
  warning:
    "沐浴乳仅限外用，牙膏仅用于刷牙；洗洁精与洗衣液应按对应用途使用，不可互换。请避免接触眼睛，如不慎入眼请用清水充分冲洗；如有不适请停止使用。牙膏、洗洁精及洗衣液请勿吞食，并置于儿童无法触及处。各单品不适宜使用的情况以包装标示为准。",
  suitableFor:
    "需要选购沐浴乳、牙膏、洗洁精和洗衣液的家庭或个人；各单品的具体适用人群与适用材质以包装标示为准。",
  notSuitableFor:
    "对相关单品成分过敏或使用后出现不适者，请停止使用并咨询专业人士；不确定是否适用的场景，请先核对对应单品的包装说明。",
  skus: [
    {
      id: "amway-product-999786-combo",
      name: "个护家护明星组合",
      subtitle: "四件组合 · 沐浴乳、牙膏、洗洁精、洗衣液各1件",
      priceCny: 361,
      netContentText: "沐浴乳1000ml + 牙膏200g + 洗洁精1000ml + 洗衣液1000ml",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=999786",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

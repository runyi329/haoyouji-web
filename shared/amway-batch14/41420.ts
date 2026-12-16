import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41420_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41420";

export const amwayProduct41420: AmwayProduct = {
  key: "amway-product-41420",
  skuCode: "41420",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷头皮焕活梳",
  shortName: "头皮焕活梳",
  subtitle: "按摩顺发，日常护理",
  description:
    "采用尼龙细齿与硅胶粗齿梳头，尼龙细齿面可梳理发丝、抚平毛躁，硅胶粗齿面用于轻柔按摩头皮。适合居家、办公小憩及洗护时使用，也可在擦干头发后配合丝婷头皮焕活精华液进行护理。",
  priceCny: 39,
  officialPriceCny: 39,
  salesText: "已售 101",
  collectionCount: 302,
  badges: ["按摩顺发", "尼龙细齿", "硅胶粗齿"],
  galleryMode: "poster",
  theme: {
    forest: "#286659",
    forestDeep: "#19483e",
    green: "#76b3a5",
    greenSoft: "#e4f1ec",
    heroBg: "#f5faf7",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41420_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41420_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41420_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41420_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "DAILY SCALP CARE",
    title: "一梳双效，梳理与按摩兼顾",
    description:
      "从梳顺发丝到轻柔按摩头皮，把日常梳理与居家、办公时的放松护理结合起来。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "尼龙细齿梳头",
      description:
        "高、中、低三层梳齿设计，用于梳理发丝、抚平毛躁，让发丝呈现柔顺质感。",
    },
    {
      icon: "heart",
      title: "硅胶粗齿梳头",
      description:
        "梳齿采用硅胶材质，以轻柔力度按摩头皮；干发、湿发均可使用，洗头时也可辅助清洁。",
    },
    {
      icon: "package",
      title: "顶部握环设计",
      description:
        "产品带握环，方便手持使用；小巧造型适合日常梳理、居家放松、办公小憩及洗护时使用。",
    },
  ],
  story: {
    kicker: "A MOMENT OF RELAXATION",
    title: "把梳理，变成一段放松时光",
    description:
      "居家休息或工作间隙，拿起焕活梳，先用尼龙细齿梳顺发丝，再用硅胶粗齿轻柔按摩头皮。",
    note:
      "官方资料建议在擦干头发后配合丝婷头皮焕活精华液进行护理。本品按单件商品展示，配件与组合内容以实物包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "梳头结构与产品规格",
    unit: "日常护理工具",
    note: "结构与规格整理自官方详情长图；产品配件、组合内容及实际材质以包装标示为准。",
    items: [
      {
        label: "梳头类型",
        value: "尼龙细齿 / 硅胶粗齿",
        note: "官方图示分别用于梳理发丝与轻柔按摩头皮",
      },
      {
        label: "尼龙梳齿",
        value: "高、中、低三层",
        note: "梳理发丝、抚平毛躁",
      },
      {
        label: "硅胶梳齿",
        value: "科学梳齿长度",
        note: "以轻柔力度按摩头皮",
      },
      {
        label: "产品规格",
        value: "直径 80mm",
        note: "官方产品参数标示",
      },
      {
        label: "颜色",
        value: "松石绿",
        note: "实际颜色以实物包装标示为准",
      },
      {
        label: "材质",
        value: "ABS / PP / TPR / 硅橡胶",
        note: "官方产品参数标示",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU USE",
    title: "使用与保养须知",
    description:
      "干发、湿发均可使用；配合精华护理时，先擦干头发，再用硅胶粗齿梳头轻柔按摩。",
    usageTitle: "怎么梳理与按摩",
    storageTitle: "怎么清洁与存放",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "CARE IN EVERYDAY",
    title: "日常梳理，也留一点放松时光。",
    description: "梳理发丝与轻柔按摩头皮，让焕活梳成为居家、办公及洗护时的日常陪伴。",
  },
  specs: [
    { label: "商品编号", value: "41420" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷头皮焕活梳" },
    { label: "净含量", value: "1件（官方商品单位；产品直径80mm）" },
    { label: "产品类型", value: "日常头皮按摩与梳理工具" },
    {
      label: "使用方法",
      value: "用尼龙细齿梳头梳理发丝；用硅胶粗齿梳头轻柔按摩头皮。干发、湿发均可使用，洗头时也可辅助清洁。",
    },
    {
      label: "保存方法",
      value: "使用后及时用清水冲洗，置于通风处自然风干；避免暴晒或长时间浸泡。",
    },
    { label: "官方定价", value: "¥39.00" },
    { label: "颜色", value: "松石绿" },
    { label: "材质", value: "ABS / PP / TPR / 硅橡胶（以包装标示为准）" },
    { label: "梳头类型", value: "尼龙细齿梳头、硅胶粗齿梳头" },
    { label: "尼龙梳齿结构", value: "高、中、低三层" },
    {
      label: "适配场景",
      value: "日常梳理、居家放松、办公小憩及洗护时使用",
    },
    {
      label: "搭配护理",
      value: "擦干头发后，可配合丝婷头皮焕活精华液使用",
    },
    {
      label: "配件说明",
      value: "本品按单件商品展示；配件与组合内容以实物包装标示为准",
    },
  ],
  usage:
    "先用尼龙细齿梳头梳理发丝、抚平毛躁；需配合丝婷头皮焕活精华液护理时，可先擦干头发，向发根喷适量精华液，再用硅胶粗齿梳头轻柔按摩头皮约 2–3 分钟。干发、湿发均可使用，洗头时也可用硅胶粗齿梳头辅助清洁，按摩力度以舒适为宜。",
  storage:
    "使用后及时用清水冲洗，置于通风处自然风干；避免暴晒或长时间浸泡。",
  warning:
    "使用时应轻柔用力，避免强力拉扯发丝或按压头皮；头皮出现破损、红肿、疼痛或其他不适时，请暂停使用。本产品为日常梳理与按摩工具，不能替代医疗护理。",
  suitableFor:
    "适合希望在日常梳理、居家放松、办公小憩及洗护时，使用梳头进行轻柔按摩的成年人。",
  notSuitableFor:
    "头皮有破损、红肿、疼痛或其他不适时，请暂停使用；使用后如出现明显不适，请停止使用。",
  skus: [
    {
      id: "amway-product-41420-80mm",
      name: "头皮焕活梳",
      subtitle: "单件商品 · 直径 80mm",
      priceCny: 39,
      netContentText: "1件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41420",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

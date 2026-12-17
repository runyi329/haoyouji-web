import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42260_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42260";

export const amwayProduct42260: AmwayProduct = {
  key: "amway-product-42260",
  skuCode: "42260",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷双养蒸发帽",
  shortName: "丝婷双养蒸发帽",
  subtitle: "双层锁热，居家护发体验",
  description:
    "外层采用铝箔、内层采用 TPU，利用铝箔反射人体自身热量，结合 TPU 锁住湿发蒸汽，形成居家护发温感体验。使用后可清水清洁并自然晾干，重复用于居家沙龙、日常养护等场景。",
  priceCny: 52,
  officialPriceCny: 52,
  salesText: "已售 133",
  collectionCount: 125,
  badges: ["双层锁热", "加厚耐用", "便携免插电"],
  galleryMode: "poster",
  theme: {
    forest: "#594b3f",
    forestDeep: "#382f28",
    green: "#a58a66",
    greenSoft: "#f0e8dc",
    heroBg: "#fcfaf6",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42260_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42260_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42260_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42260_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "SATINIQUE HAIR CARE",
    title: "双层材质，居家护发",
    description:
      "外层铝箔反射人体自身热量，内层 TPU 锁住湿发蒸汽；免插电设计，把护发步骤留在居家日常。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "双层锁热",
      description:
        "外层铝箔反射人体自身热量，内层 TPU 帮助锁住湿发蒸汽，佩戴前请确认铝箔朝外、TPU 朝内。",
    },
    {
      icon: "package",
      title: "加厚耐用，便于清洁",
      description:
        "官方详情图标注双层加固、柔软亲肤；用后可用清水擦拭或冲洗，在阴凉通风处自然晾干，支持循环使用。",
    },
    {
      icon: "shield",
      title: "便携免插电",
      description:
        "无需连接电源。洗后擦干发丝，将发膜或护发素由发中涂抹至发尾，再戴上蒸发帽等待 10–15 分钟，随后冲洗。",
    },
  ],
  story: {
    kicker: "HOME HAIR CARE ROUTINE",
    title: "居家护发，留一段温感时光",
    description:
      "洗护之后，将头发擦干，把发膜或护发素由发中涂抹至发尾；戴上蒸发帽等待 10–15 分钟，再冲洗头发与蒸发帽，自然晾干。",
    note: "外层铝箔与内层 TPU 分别用于反射人体自身热量与锁住湿发蒸汽，免插电设计让居家护发步骤更简便。使用后清水清洁、自然晾干，可循环使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "规格材质与护理要点",
    unit: "主要规格",
    note: "产品规格、材质与护理步骤整理自官方详情图；随附配件与包装版本以包装标示为准。",
    items: [
      { label: "产品规格", value: "直径 35cm", note: "官方产品参数图标示" },
      { label: "外层材质", value: "铝箔", note: "高能锁温聚热" },
      { label: "内层材质", value: "TPU", note: "柔软亲肤，锁住养分与蒸汽" },
      { label: "推荐佩戴时长", value: "10–15 分钟", note: "涂抹发膜或护发素后佩戴" },
      { label: "循环使用", value: "支持", note: "用后清水擦拭或冲洗，阴凉通风处自然晾干" },
      { label: "日常场景", value: "居家沙龙 / 日常养护", note: "也可用于居家完成护发护理步骤" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "请先确认佩戴方向、护理步骤与清洁保存方式，使用及收纳时远离高温与明火。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A GENTLE HAIR CARE MOMENT",
    title: "把居家护发，放进日常。",
    description: "从洗护后的 10–15 分钟开始，按步骤完成一次居家护发护理。",
  },
  specs: [
    { label: "商品编号", value: "42260" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷双养蒸发帽" },
    { label: "净含量", value: "1 件（官方产品规格：直径 35cm）" },
    { label: "产品类型", value: "蒸发帽（护发配件）" },
    {
      label: "使用方法",
      value: "洗后擦干发丝，将发膜或护发素由发中涂抹至发尾，戴蒸发帽等待 10–15 分钟，随后冲洗",
    },
    { label: "保存方法", value: "清洁后置于阴凉通风处自然晾干，避免高温烘烤或暴晒" },
    { label: "官方定价", value: "¥52.00" },
    { label: "产品规格", value: "直径 35cm" },
    { label: "主要材质", value: "外层铝箔、内层 TPU" },
    { label: "佩戴方式", value: "铝箔层朝外，TPU 层朝内" },
    { label: "清洁方法", value: "用后清水擦拭或冲洗，避免洗刷或使用酒精/强碱清洁剂" },
    { label: "注意事项", value: "破损、掉渣、脱层等问题出现时立即停用；远离明火、电热工具及高温" },
  ],
  usage:
    "洗后擦干发丝，将发膜或护发素由发中涂抹至发尾。确认铝箔层朝外、TPU 层朝内后戴上蒸发帽，等待 10–15 分钟，再取下冲洗头发与蒸发帽。具体发膜或护发素用量以其产品说明为准。",
  storage:
    "使用后及时用清水擦拭或冲洗，放置于阴凉通风处自然晾干。避免洗刷或使用酒精/强碱清洁剂，禁止高温烘烤或暴晒。",
  warning:
    "请正确佩戴：铝箔层朝外，TPU 层朝内。请勿用力拉扯、暴力弯折、揉搓帽体，远离尖锐物品；请勿搭配电热工具使用，远离明火，禁止高温烘烤或暴晒。出现破损、掉渣、脱层等问题时请立即停用；避免在头皮破损、过敏发炎时使用。儿童请在成人监护下使用。",
  suitableFor: "各种发质，更适合长期染烫、发质受损干枯或易分叉的人群，建议搭配发膜或护发素使用。",
  notSuitableFor:
    "头皮破损、过敏发炎时避免使用；儿童须在成人监护下使用。帽体出现破损、掉渣、脱层等问题时请立即停用。",
  skus: [
    {
      id: "amway-product-42260-main",
      name: "丝婷双养蒸发帽 · 1 件",
      subtitle: "双层锁热 · 便携免插电",
      priceCny: 52,
      netContentText: "1 件（官方产品规格：直径 35cm）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42260",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

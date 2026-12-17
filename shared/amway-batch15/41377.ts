import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41377_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41377";

export const amwayProduct41377: AmwayProduct = {
  key: "amway-product-41377",
  skuCode: "41377",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱多种维生素矿物质粉",
  shortName: "纽崔莱多种维生素矿物质粉",
  subtitle: "一冲即饮，19种维矿",
  description:
    "纽崔莱多种维生素矿物质粉采用独立条包装，官方标示含19种维生素和矿物质，搭配香蕉牛油果风味。每日1次，每次1包，加入150–200毫升温水充分搅拌即可饮用。",
  priceCny: 359,
  officialPriceCny: 359,
  salesText: "已售 9857",
  collectionCount: 1080,
  badges: ["19种维矿", "独立条包", "香蕉牛油果味"],
  galleryMode: "poster",
  theme: {
    forest: "#394229",
    forestDeep: "#26321f",
    green: "#718343",
    greenSoft: "#eef1db",
    heroBg: "#f9f7ee",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41377_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41377_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41377_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41377_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE DAILY POWDER",
    title: "把19种维矿，冲进日常一杯",
    description:
      "独立条包与香蕉牛油果风味，适合营养早餐或随身冲调场景；按包装标示食用。",
  },
  highlights: [
    {
      icon: "flask",
      title: "补充19种维矿",
      description:
        "官方产品资料标示富含19种维生素和矿物质，每包4克，每盒30包。",
    },
    {
      icon: "leaf",
      title: "独立条包，温水冲调",
      description:
        "产品采用独立条包装；每次取1包，加入150–200毫升温水，充分搅拌后饮用。",
    },
    {
      icon: "droplets",
      title: "香蕉牛油果风味",
      description:
        "官方产品图展示香蕉牛油果味，可在营养早餐或随身冲调场景中安排饮用。",
    },
  ],
  story: {
    kicker: "A DAILY NUTRITION MOMENT",
    title: "早餐桌边，取出一条小金粉",
    description:
      "把独立条包放在随身杯旁，按建议加入温水，充分搅拌，为早餐或外出冲调准备一杯饮品。",
    note: "小金粉为这款多种维生素矿物质粉的产品昵称。它以4克独立条包提供19种维生素和矿物质，官方标示保健功能为补充多种维生素矿物质；食用频次、用量和保存要求请按包装标示执行。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PER SACHET",
    title: "每包营养与食用规格",
    unit: "每包4克",
    note: "营养成分数据整理自官方功效成分及含量表，均为每包含量；具体标示以到货包装为准。",
    items: [
      { label: "钙", value: "340mg", note: "每包含量" },
      { label: "镁", value: "132mg", note: "每包含量" },
      { label: "铁", value: "12mg", note: "每包含量" },
      { label: "锌", value: "12.5mg", note: "每包含量" },
      { label: "维生素A", value: "550μg", note: "每包含量" },
      { label: "维生素C", value: "100mg", note: "每包含量" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品为保健食品，请按建议冲调与食用，并确认保存条件、适宜人群和不适宜人群。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用边界",
  },
  closing: {
    kicker: "A DAILY NUTRITION MOMENT",
    title: "把多种维矿，融进日常一杯",
    description:
      "早餐或随身冲调，按建议加入温水，让独立条包的日常食用更清晰、简单。",
  },
  specs: [
    { label: "商品编号", value: "41377" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱多种维生素矿物质粉" },
    { label: "净含量", value: "4克/包 × 30包" },
    { label: "产品类型", value: "保健食品（粉剂）" },
    { label: "保健功能", value: "补充多种维生素矿物质" },
    {
      label: "食用方法",
      value: "每日1次，每次1包，每包加150–200毫升温水，充分搅拌，即可饮用",
    },
    { label: "保存方法", value: "贮存于30℃以下阴凉干燥处，每包开包后请立即食用" },
    { label: "保质期", value: "24个月" },
    { label: "适宜人群", value: "需要补充多种维生素矿物质的成人" },
    { label: "不适宜人群", value: "17岁以下人群及孕妇、乳母" },
    { label: "产品标准代号", value: "Q/JTXN 1206S" },
    { label: "食品生产许可证编号", value: "SC106421200000028" },
    { label: "官方定价", value: "¥359.00" },
  ],
  usage: "每日1次，每次1包。每包加150–200毫升温水，充分搅拌，即可饮用。",
  storage: "贮存于30℃以下阴凉干燥处。每包开包后请立即食用。",
  warning:
    "本品为保健食品，不是药物，不能代替药物治疗疾病。适宜人群外的人群不推荐食用；不宜超过推荐量或与同类营养素同时食用。高硒地区人群不宜食用。请置于儿童触及不到的地方。",
  suitableFor: "需要补充多种维生素矿物质的成人。",
  notSuitableFor:
    "17岁以下人群、孕妇及乳母不适宜食用；高硒地区人群不宜食用。",
  skus: [
    {
      id: "amway-product-41377-4g-30",
      name: "4克/包 × 30包",
      subtitle: "香蕉牛油果味 · 独立条包",
      priceCny: 359,
      netContentText: "4克/包 × 30包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41377",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

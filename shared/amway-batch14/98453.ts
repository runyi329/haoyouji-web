import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_98453_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/98453";

export const amwayProduct98453: AmwayProduct = {
  key: "amway-product-98453",
  skuCode: "98453",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健牙线棒50支*3盒（含便携盒）",
  shortName: "牙线棒",
  subtitle: "纤韧顺滑，深入清洁齿缝",
  description:
    "采用高分子聚乙烯纤维线体与聚乙烯手柄，纤细顺滑，适合日常齿缝清洁。一组含3盒、每盒50支，共150支，并附赠便携盒一个。",
  priceCny: 25,
  officialPriceCny: 25,
  salesText: "已售 5524",
  collectionCount: 528,
  badges: ["齿缝清洁", "高分子PE线材", "便携盒"],
  galleryMode: "poster",
  theme: {
    forest: "#386b88",
    forestDeep: "#28556f",
    green: "#78943d",
    greenSoft: "#edf4e8",
    heroBg: "#f3f9fb",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_98453_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_98453_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_98453_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_98453_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "GLISTER DAILY CARE",
    title: "刷牙之外，照顾齿缝清洁",
    description: "从高分子线体到弯钩尾部，把日常齿缝清洁做得更顺手。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "高分子PE线材",
      description: "纤维线体纤细顺滑，易于进入齿缝，使用时不易起毛。",
    },
    {
      icon: "shield",
      title: "尾部弯钩设计",
      description: "尾部弯钩可作牙签，辅助清除口腔内较大残渣。",
    },
    {
      icon: "package",
      title: "附赠便携盒",
      description: "一组3盒共150支，另附赠便携盒一个，方便外出携带。",
    },
  ],
  story: {
    kicker: "SMALL TOOL, EVERYDAY CARE",
    title: "把齿缝清洁，放进日常",
    description: "刷牙之后，拿出一支牙线棒，轻轻滑入齿缝；日常餐后，也可以配合使用。",
    note: "牙刷不易清洁的齿缝，可通过牙线棒辅助处理。一组多盒搭配便携盒，方便居家使用与外出携带。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "结构与套装",
    unit: "50支/盒",
    note: "规格、材质与配件整理自官方详情图；实际包装以到货实物为准。",
    items: [
      { label: "线材", value: "高分子聚乙烯纤维", note: "官方称为高分子PE线材" },
      { label: "手柄", value: "聚乙烯", note: "产品信息标示材质" },
      { label: "套装内容", value: "3盒 × 50支", note: "共150支牙线棒" },
      { label: "便携配件", value: "便携盒1个", note: "随套装附赠" },
      { label: "原料标示", value: "食品级原料", note: "官方详情图标示FDA认证" },
      { label: "尾部设计", value: "弯钩可作牙签", note: "辅助清除较大残渣" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用前请确认套装内容、使用方法与保存要求。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "CARE FOR THE SPACES BETWEEN",
    title: "从小处开始，照顾口腔清洁。",
    description: "一支牙线棒，搭配日常刷牙，让齿缝清洁成为习惯。",
  },
  specs: [
    { label: "商品编号", value: "98453" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健牙线棒50支*3盒（含便携盒）" },
    { label: "净含量", value: "50支/盒 × 3盒（共150支）" },
    { label: "产品类型", value: "牙线棒" },
    { label: "套装内容", value: "牙线棒150支、便携盒1个" },
    { label: "材质", value: "线：高分子聚乙烯纤维；柄：聚乙烯" },
    { label: "手柄设计", value: "立体纹路、人体工学着力点" },
    { label: "尾部设计", value: "弯钩可作牙签，辅助清洁较大残渣" },
    { label: "使用方法", value: "沿齿缝轻轻前后滑入，贴合牙面上下拉动" },
    { label: "保存方法", value: "阴凉干燥处，避免阳光直射" },
    { label: "官方定价", value: "¥25.00" },
  ],
  usage:
    "紧握牙线棒柄部，将牙线放入齿缝间轻轻前后滑入；紧贴牙齿邻面上下拉动，摩擦以清除齿垢及食物残渣。尾部弯钩可作牙签使用。",
  storage: "存放于阴凉干燥处，避免阳光直射。",
  warning: "使用时请勿用力拉扯，以免伤到牙龈；儿童请在成人指导下使用；本品不可吞食。",
  suitableFor: "希望在日常刷牙之外辅助清洁齿缝及食物残渣的人群。",
  notSuitableFor: "本品不可吞食；儿童须在成人指导下使用。",
  skus: [
    {
      id: "amway-product-98453-box-150",
      name: "50支 × 3盒（含便携盒）",
      subtitle: "共150支 · 附赠便携盒1个",
      priceCny: 25,
      netContentText: "50支/盒 × 3盒（共150支）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=98453",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

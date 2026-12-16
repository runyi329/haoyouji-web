import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_87282_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/87282";

export const amwayProduct87282: AmwayProduct = {
  key: "amway-product-87282",
  skuCode: "87282",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健多效白茶牙膏50G*3",
  shortName: "白茶牙膏小",
  subtitle: "双效配方，白茶清香",
  description:
    "以灭活益生菌 ADP-1、护龈因子与含氟配方，搭配白茶清香，构成官方介绍的多效口腔清洁护理。50g旅行装，单组3支，适合日常早晚刷牙使用。",
  priceCny: 63,
  officialPriceCny: 63,
  salesText: "已售 7987",
  collectionCount: 1299,
  badges: ["益生菌 ADP-1", "护龈因子", "白茶清香"],
  galleryMode: "poster",
  theme: {
    forest: "#48666b",
    forestDeep: "#2f4b50",
    green: "#7b9a46",
    greenSoft: "#e9f1e4",
    heroBg: "#f2f9fc",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_87282_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_87282_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_87282_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_87282_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "小支旅行装，日常口腔清洁",
    description:
      "灭活益生菌 ADP-1、护龈因子与含氟配方，搭配白茶清香，关注牙齿、牙龈与口气的日常清洁护理。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "灭活益生菌 ADP-1",
      description:
        "官方详情页说明，ADP-1 为副干酪乳杆菌 GMNL-33 的灭活益生菌，以共凝集方式介绍减少牙菌斑的护理方向。",
    },
    {
      icon: "shield",
      title: "护龈因子与含氟配方",
      description:
        "护龈因子与 REMINACT 含氟配方是官方介绍的重点，搭配日常刷牙，关注牙龈、牙菌斑与牙釉质护理。",
    },
    {
      icon: "sparkles",
      title: "白茶清香，旅行装",
      description:
        "单支净含量 50g，白茶清香，单组3支；小规格适合日常使用与分放携带。",
    },
  ],
  story: {
    kicker: "DAILY ORAL CARE",
    title: "早晚刷牙，留一份茶韵清新",
    description:
      "晨起与睡前，按日常刷牙习惯使用这支白茶牙膏，让口腔清洁多一份清新的茶香。",
    note: "三支旅行装便于日常分放与替换，把口腔清洁安排在每天早晚；具体配方与用量以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "规格与护理信息",
    unit: "关键规格",
    note: "规格与用法整理自官方详情图；实际包装与保存要求以包装标示为准。",
    items: [
      { label: "单支净含量", value: "50g", note: "旅行装规格，包装标示为准" },
      { label: "包装组成", value: "3支", note: "官方商品名称标示50G*3" },
      { label: "核心配方", value: "益生菌 ADP-1", note: "副干酪乳杆菌 GMNL-33，灭活益生菌" },
      { label: "牙龈护理", value: "护龈因子", note: "官方配方介绍中的重点成分" },
      { label: "牙齿护理", value: "含氟配方", note: "REMINACT 含氟配方" },
      { label: "使用频率", value: "每天早晚", note: "按日常刷牙习惯使用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本组为3支50g旅行装；使用、保存与成分限制，请以包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "注意事项",
  },
  closing: {
    kicker: "A FRESH SMILE",
    title: "把清新的茶香，留给日常。",
    description: "每天早晚认真刷牙，让一份小小的口腔清洁习惯，成为日常的一部分。",
  },
  specs: [
    { label: "商品编号", value: "87282" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健多效白茶牙膏50G*3" },
    { label: "净含量", value: "50g × 3支" },
    { label: "产品类型", value: "牙膏（50g旅行装）" },
    { label: "包装组成", value: "50g牙膏 × 3支；不含官方详情图中展示的其他口腔护理产品" },
    { label: "核心配方", value: "益生菌 ADP-1（灭活益生菌）、护龈因子、含氟配方" },
    { label: "主要成分", value: "水、山梨（糖）醇、水合硅石、甘油、丙二醇、氟化钠等；完整成分以包装标示为准" },
    { label: "护理方向", value: "官方详情页列出：养护牙龈、抑制牙菌斑、保护牙釉质、美白牙齿、清新口气" },
    { label: "使用说明", value: "每天早晚使用，按日常刷牙方式取用适量牙膏" },
    { label: "保存方法", value: "使用后盖紧，置于阴凉干燥处；具体保存要求以包装标示为准" },
    { label: "官方定价", value: "¥63.00" },
  ],
  usage:
    "每天早晚使用。取适量牙膏于牙刷上，按日常刷牙方式清洁牙齿后漱口；具体用量与使用方式以包装标示为准。",
  storage:
    "使用后盖紧，置于阴凉干燥处，避免高温或阳光直射；请置于儿童不易触及处。具体保存要求以包装标示为准。",
  warning:
    "请勿吞服，避免接触眼睛；如出现不适，请暂停使用。儿童使用时需由成人指导，请置于儿童不易触及处。口腔出现持续不适时，请咨询牙科专业人士。",
  suitableFor:
    "适合希望进行日常早晚口腔清洁、关注牙龈与牙菌斑护理，并偏好白茶清香的人群。",
  notSuitableFor:
    "对本品成分过敏者慎用；具体适用人群与使用限制请以包装标示为准。",
  skus: [
    {
      id: "amway-product-87282-50g-3",
      name: "50g × 3支",
      subtitle: "多效白茶牙膏 · 旅行装",
      priceCny: 63,
      netContentText: "50g × 3支",
      unitLabel: "支",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=87282",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

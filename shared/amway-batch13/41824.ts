import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41824_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41824";

export const amwayProduct41824: AmwayProduct = {
  key: "amway-product-41824",
  skuCode: "41824",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿时光胶囊便携盒",
  shortName: "胶囊便携盒",
  subtitle: "精致收纳，轻便随行",
  description:
    "雅姿时光胶囊便携盒官方标注采用 ABS/玻璃材质，内置透明分格内盒，中格可拆卸，方便整理收纳并调整空间。盒盖内侧设有小镜子，小巧盒身适合日常与出行携带；本款为空盒，不含雅姿胶囊精华产品。",
  priceCny: 68,
  officialPriceCny: 68,
  salesText: "已售 4",
  collectionCount: 82,
  badges: ["精致收纳", "分格储存", "高清镜面"],
  galleryMode: "poster",
  theme: {
    forest: "#804e43",
    forestDeep: "#54332b",
    green: "#bd7b66",
    greenSoft: "#f4e2db",
    heroBg: "#fff8f4",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41824_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41824_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41824_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41824_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ACCESSORY DETAILS",
    title: "分格内盒，镜面盒盖",
    description:
      "从整理胶囊到随身携带，这款空盒围绕分格收纳、镜面设计与创意贴纸展开。",
  },
  highlights: [
    {
      icon: "package",
      title: "透明分格，可拆卸中格",
      description:
        "透明分格设计，内盒中格可拆卸，便于清洁，也能按需要调整收纳空间。",
    },
    {
      icon: "shield",
      title: "盒盖内侧小镜子",
      description:
        "官方资料称内含小镜子；小巧盒身可与雅姿时光胶囊同系列搭配。",
    },
    {
      icon: "heart",
      title: "随盒附创意贴纸套装",
      description:
        "官方详情图注明随盒附赠创意贴纸套装，可自由拼贴；贴纸样式及数量以到货实物为准。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把收纳，放进日常行程",
    description:
      "将雅姿时光胶囊放入分格内盒，合上盒盖，再放进随身化妆包；出差、旅行时，也能把收纳整理带走。",
    note:
      "这是一款用于胶囊收纳的便携空盒。ABS/玻璃材质、分格内盒与小镜子构成日常收纳的细节；本款不包含胶囊精华产品，尺寸及容量以官方标示为准，具体包装以到货实物为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CASE DETAILS",
    title: "材质与收纳参数",
    unit: "官方产品资料",
    note:
      "尺寸为人工测量，因测量手法不同可能存在些许误差；可收纳约16–20粒雅姿时光胶囊。",
    items: [
      { label: "产品材质", value: "ABS/玻璃", note: "具体部件以包装标示为准" },
      { label: "收纳容量", value: "约16–20粒", note: "雅姿时光胶囊" },
      { label: "内盒尺寸", value: "68×68×22mm", note: "官方详情图标注，人工测量" },
      { label: "外盒尺寸", value: "72×72×27mm", note: "官方详情图标注" },
      { label: "分格设计", value: "可拆卸中格", note: "透明分格，便于清洁和调整空间" },
      { label: "随盒附件", value: "创意贴纸套装", note: "可自由拼贴，样式及数量以到货实物为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本款为空盒收纳配件；内含物、清洁方式与产品边界，请先确认。",
    usageTitle: "怎么使用",
    storageTitle: "怎么保存",
    warningTitle: "请先注意",
  },
  closing: {
    kicker: "A TIDY EVERYDAY",
    title: "给胶囊，留一个随身的位置。",
    description: "分格内盒、盒盖小镜子与创意贴纸，让日常收纳多一份有序的细节。",
  },
  specs: [
    { label: "商品编号", value: "41824" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿时光胶囊便携盒" },
    { label: "净含量", value: "空盒 1 件（不含雅姿胶囊精华；官方未标净重）" },
    { label: "产品类型", value: "化妆品收纳配件（便携空盒）" },
    { label: "产品材质", value: "ABS/玻璃（具体部件以包装标示为准）" },
    { label: "收纳容量", value: "可收纳约16–20粒雅姿时光胶囊" },
    { label: "内盒尺寸", value: "68×68×22mm（人工测量，可能有误差）" },
    { label: "外盒尺寸", value: "72×72×27mm（官方详情图标注）" },
    { label: "分格结构", value: "透明分格内盒，中格可拆卸" },
    { label: "镜面设计", value: "盒盖内侧设有小镜子" },
    { label: "内含配件", value: "雅姿时光胶囊便携盒；随盒附赠创意贴纸套装" },
    { label: "使用方法", value: "打开盒盖，将雅姿时光胶囊放入内盒；中格可按需要拆卸" },
    { label: "清洁方法", value: "内盒可拆卸，表面可用干净的湿纸巾轻轻擦拭" },
    { label: "保存方法", value: "详情未说明特殊储存要求，以包装标示及使用说明为准" },
    { label: "官方定价", value: "¥68.00" },
  ],
  usage:
    "打开盒盖，将雅姿时光胶囊放入内盒；透明中格可按需要拆卸，调整分格收纳空间。盒盖内侧设有小镜子，便于日常取用。",
  storage:
    "官方详情未说明特殊储存要求。日常保养、存放方式及具体注意事项，请以包装标示及使用说明为准。",
  warning:
    "本产品为空盒，不包含雅姿三维御时粉金胶囊精华产品；本页仅介绍收纳配件的材质、结构与使用场景，不延伸胶囊精华产品的护肤功效。具体包装与使用注意事项以到货实物及包装标示为准。",
  suitableFor:
    "希望整理收纳雅姿时光胶囊，或需要随身携带胶囊收纳盒的用户。",
  notSuitableFor:
    "需要购买含胶囊精华正装者，请单独确认对应产品；官方详情未列明特殊不适用人群，本款不包含胶囊精华产品。",
  skus: [
    {
      id: "amway-product-41824-empty-case",
      name: "雅姿时光胶囊便携盒",
      subtitle: "空盒 1 件 · 随盒附创意贴纸套装",
      priceCny: 68,
      netContentText: "空盒 1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41824",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

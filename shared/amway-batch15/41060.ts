import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41060_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41060";

export const amwayProduct41060: AmwayProduct = {
  key: "amway-product-41060",
  skuCode: "41060",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健全护型牙刷（软毛）",
  shortName: "丽齿健全护型牙刷（软毛）",
  subtitle: "小刷头设计，双面清洁口腔",
  description: "丽齿健全护型牙刷（软毛）采用软毛刷头、高弹刷颈与多边形背舌苔刷设计，兼顾牙齿与舌苔的日常清洁。每盒4支装，包含绿色、蓝色、黑色与白色四种刷柄颜色。",
  priceCny: 125,
  officialPriceCny: 125,
  salesText: "已售 14968",
  collectionCount: 1195,
  badges: ["软毛刷头", "背刷舌苔", "高弹刷颈"],
  galleryMode: "poster",
  theme: {
    forest: "#285d72",
    forestDeep: "#174354",
    green: "#65ad5a",
    greenSoft: "#e5f2df",
    heroBg: "#f2f9fb",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41060_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41060_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41060_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41060_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "正面清洁牙齿，背面照顾舌苔",
    description: "软毛刷头、多边形舌苔刷与高弹刷颈，把牙齿与舌面的日常清洁放进同一支牙刷。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "软毛刷头",
      description: "官方产品信息标注刷毛种类为软毛，透明刷毛与彩色刷毛公称丝径均为0.15mm。",
    },
    {
      icon: "shield",
      title: "多边形舌苔刷",
      description: "刷头背面采用多边形舌苔刷设计，可用于日常清洁口腔内壁与舌面。",
    },
    {
      icon: "sparkles",
      title: "高弹刷颈与舒适刷柄",
      description: "高弹刷颈可随刷牙动作产生弹性变化，官方资料标注有助于减少对牙齿与牙龈的过度压力；舒适防滑刷柄便于日常握持。",
    },
  ],
  story: {
    kicker: "DAILY ORAL CARE",
    title: "早晚的清洁，从刷头到刷柄",
    description: "清晨与睡前，把牙膏挤在软毛刷头上，沿牙齿表面分段清洁，再轻柔清洁舌面。刷完后漱口，为下一次刷牙留出清爽的开始。",
    note: "这款牙刷将软毛刷头、背面舌苔刷与高弹刷颈组合在一起，官方建议每三个月更换一支；刷毛外翻或倒毛时，应及时更换牙刷。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "刷毛、结构与包装配置",
    unit: "每盒 4 支",
    note: "产品信息整理自官方详情长图；保存方法与未标示规格以到货包装为准。",
    items: [
      { label: "刷毛种类", value: "软毛", note: "官方产品信息标注" },
      { label: "公称丝径", value: "0.15mm", note: "透明刷毛与彩色刷毛均为0.15mm" },
      { label: "正面刷头", value: "软毛清洁刷", note: "用于日常牙齿表面清洁" },
      { label: "背面设计", value: "多边形舌苔刷", note: "可用于清洁口腔内壁与舌面" },
      { label: "刷颈", value: "高弹刷颈", note: "刷头可随刷牙动作产生弹性变化" },
      { label: "包装配置", value: "4支装", note: "含绿色、蓝色、黑色与白色" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "确认4支装的颜色配置，并留意刷牙方法、轻柔操作与更换周期。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A DAILY BRUSHING ROUTINE",
    title: "把牙齿与舌面的清洁，放进早晚日常。",
    description: "软毛刷头、背面舌苔刷与高弹刷颈，让日常刷牙多一步舌面清洁，也多一点从容。",
  },
  specs: [
    { label: "商品编号", value: "41060" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健全护型牙刷（软毛）" },
    { label: "净含量", value: "4支装" },
    { label: "产品类型", value: "软毛牙刷（日常口腔清洁用品）" },
    { label: "刷毛种类", value: "软毛" },
    { label: "公称丝径", value: "透明刷毛/彩色刷毛0.15mm" },
    { label: "包装配置", value: "4支装，含绿色、蓝色、黑色、白色" },
    { label: "刷头结构", value: "正面软毛刷头；背面多边形舌苔刷" },
    { label: "刷颈", value: "高弹刷颈" },
    { label: "刷柄", value: "舒适防滑刷柄" },
    { label: "使用方法", value: "每日早晚各一次，按产品图示轻柔刷牙，背面舌苔刷可用于清洁舌面，刷后漱口" },
    { label: "保存方法", value: "官方资料未列具体保存条件，以包装标示为准" },
    { label: "更换建议", value: "建议使用时间不超过3个月；刷毛外翻或倒毛时应及时更换牙刷" },
    { label: "官方定价", value: "¥125.00" },
  ],
  usage: "每日早晚各一次，建议配合丽齿健多效含氟牙膏或白茶牙膏使用。按产品图示，可将刷毛对准牙龈与牙冠交界处上下刷动；也可将刷毛与牙齿成45度角，在齿缝间来回颤动。背面舌苔刷可用于清洁口腔内壁与舌面，使用时动作轻柔，刷完后漱口。",
  storage: "官方资料未列具体保存条件，请以包装标示为准。刷毛外翻或倒毛时，应及时更换牙刷。",
  warning: "本品为日常口腔清洁用品，不能代替牙科诊疗。刷牙与清洁舌面时请避免过度用力，刷毛外翻或倒毛时应及时更换牙刷。如使用后出现口腔不适，请停止使用并咨询专业人士。",
  suitableFor: "希望使用软毛刷头进行日常牙齿与舌面清洁，并关注刷牙时压力的人群。",
  notSuitableFor: "官方资料未列不适宜人群；刷毛外翻、倒毛或使用后出现口腔不适时，不建议继续使用。",
  skus: [
    {
      id: "amway-product-41060-main",
      name: "丽齿健全护型牙刷（软毛） · 4支装",
      subtitle: "软毛刷头 · 背刷舌苔 · 高弹刷颈",
      priceCny: 125,
      netContentText: "4支装",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41060",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

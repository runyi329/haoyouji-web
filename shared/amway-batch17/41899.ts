import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41899_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41899";

export const amwayProduct41899: AmwayProduct = {
  key: "amway-product-41899",
  skuCode: "41899",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "净水器/配件",
  name: "益之源活性炭滤芯前置滤网",
  shortName: "益之源活性炭滤芯前置滤网",
  subtitle: "前置拦截，精准滤除颗粒物",
  description: "益之源活性炭滤芯前置滤网采用皱褶结构与无纺布材质，用于拦截较大颗粒污染物。适配益之源净水器 Pro 使用，安装与维护请按官方说明操作。",
  priceCny: 320,
  officialPriceCny: 320,
  salesText: "已售 25",
  collectionCount: 50,
  badges: ["皱褶前置滤网", "无纺布材质", "前置拦截"],
  galleryMode: "poster",
  theme: {
    forest: "#173e57",
    forestDeep: "#102f43",
    green: "#187f9e",
    greenSoft: "#e7f3f7",
    heroBg: "#f5fafc",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41899_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_41899_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41899_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41899_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "PRE-FILTER",
    title: "前置拦截，从第一层开始",
    description: "皱褶结构与无纺布材质，用于净滤流程第一层的前置颗粒物拦截。",
  },
  highlights: [
    {
      icon: "package",
      title: "皱褶结构与无纺布材质",
      description: "官方资料标注为皱褶状前置滤网，采用无纺布材质。",
    },
    {
      icon: "shield",
      title: "第一层拦截颗粒物",
      description: "作为三层净滤流程的第一层，前置滤网用于拦截较大颗粒污染物。",
    },
    {
      icon: "droplets",
      title: "适配益之源净水器 Pro",
      description: "官方图示标注适配益之源净水器 Pro 使用，安装与更换请按官方说明操作。",
    },
  ],
  story: {
    kicker: "PRE-FILTER IN THE SYSTEM",
    title: "为净滤流程，守住第一层",
    description: "在净水器的滤净流程中，前置滤网承担首层颗粒物拦截。熟悉它的结构与位置，有助于按官方要求维护、更换。",
    note: "本品为前置滤网，不是整台净水器，也不是活性炭滤芯。包装内容、更换周期及设备维护要求，请以包装标示和官方说明为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FEATURES",
    title: "产品材质与配置",
    unit: "1 件",
    note: "材质、结构与适配信息整理自官方详情图及商品参数；更换周期未在所核对资料中明确标注，以包装标示及官方说明为准。",
    items: [
      { label: "材质", value: "无纺布", note: "官方详情图标注采用无纺布材质" },
      { label: "结构", value: "皱褶状", note: "细微丝线相互重叠成网" },
      { label: "净滤层级", value: "第一层", note: "三层净滤流程中的前置滤网" },
      { label: "拦截对象", value: "较大颗粒污染物", note: "官方图示列举水垢、铁锈、藻类等" },
      { label: "适配设备", value: "益之源净水器 Pro", note: "适配及安装要求以官方说明为准" },
      { label: "包装内容", value: "以包装标示为准", note: "商品参数单位为件，具体数量以实物包装为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本品为益之源净水器 Pro 的前置滤网配件。下单前请确认设备型号、包装内容、更换周期及安装条件。",
    usageTitle: "怎么安装与更换",
    storageTitle: "怎么保存",
    warningTitle: "购买与安装前确认",
  },
  closing: {
    kicker: "FILTER MAINTENANCE",
    title: "按适配要求维护，按官方说明更换。",
    description: "先确认设备型号与滤网配置，再依照官方步骤完成安装和维护。",
  },
  specs: [
    { label: "商品编号", value: "41899" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "益之源活性炭滤芯前置滤网" },
    { label: "净含量", value: "1 件；具体包装内容以包装标示为准" },
    { label: "产品类型", value: "净水器前置滤网配件" },
    { label: "使用方法", value: "适配益之源净水器 Pro；安装、更换及维护请按官方说明操作" },
    { label: "保存方法", value: "保持清洁、干燥，避免受潮或挤压；具体储存条件以包装标示为准" },
    { label: "官方定价", value: "¥320.00" },
    { label: "材质", value: "无纺布" },
    { label: "结构", value: "皱褶状前置滤网" },
    { label: "净滤层级", value: "第一层：前置滤网" },
    { label: "适配设备", value: "益之源净水器 Pro" },
    { label: "拦截对象", value: "较大颗粒污染物，官方图示列举水垢、铁锈、藻类等" },
    { label: "更换周期", value: "未明确标注；以设备提示、包装标示及官方说明为准" },
    { label: "配件内容", value: "具体数量、随附配件及包装版本以包装标示为准" },
  ],
  usage: "本品适配益之源净水器 Pro 使用。首次安装、滤网维护及更换时，请按官方安装、使用说明及包装标示操作；未确认步骤前请勿自行安装。更换周期请以设备提示及官方说明为准。",
  storage: "保持清洁、干燥，避免受潮、挤压或外力损伤。具体储存条件及有效期以包装标示为准。",
  warning: "仅用于官方确认适配的益之源净水器 Pro 及对应安装位置，勿用作其他设备或其他过滤用途。购买前请确认设备型号、安装方式和滤网配置；安装、更换及维护前请按说明书确认相关操作要求。更换周期未明确标注，以设备提示、包装标示及官方说明为准；有疑问时请咨询安利家居科技产品服务。",
  suitableFor: "使用益之源净水器 Pro，并需要按官方要求维护、更换前置滤网的用户。",
  notSuitableFor: "设备型号不匹配、安装条件不明确，或无法按官方要求完成安装与维护的场景，请先咨询确认。",
  skus: [
    {
      id: "amway-product-41899-main",
      name: "益之源活性炭滤芯前置滤网 · 1 件",
      subtitle: "无纺布材质 · 适配益之源净水器 Pro",
      priceCny: 320,
      netContentText: "1 件；具体包装内容以包装标示为准",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41899",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

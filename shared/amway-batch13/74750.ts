import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_74750_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/74750";

export const amwayProduct74750: AmwayProduct = {
  key: "amway-product-74750",
  skuCode: "74750",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷植萃护发染霜-6DB深棕",
  shortName: "丝婷染霜深棕",
  subtitle: "8大植萃无氨染护",
  description:
    "丝婷植萃护发染霜采用无氨配方，官方资料标示含8大植萃；本次色号为6DB深棕。盒装含1剂染色剂60g与2剂显色剂60g，按说明混合后染发，深棕色静置7–8分钟。",
  priceCny: 99,
  officialPriceCny: 99,
  salesText: "已售 77843",
  collectionCount: 12657,
  badges: ["8大植萃", "无氨配方", "深棕6DB"],
  galleryMode: "poster",
  theme: {
    forest: "#4a342c",
    forestDeep: "#30241e",
    green: "#987154",
    greenSoft: "#f3e9e0",
    heroBg: "#fbf5ef",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_74750_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_74750_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_74750_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_74750_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SATINIQUE",
    title: "深棕日常色，染发兼顾植萃护理",
    description: "官方资料标示含8大植萃与无氨配方；6DB深棕呈现低调有质感的棕色。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "8大植萃",
      description: "官方资料标示含植物萃取成分，用于修护发丝；完整成分与含量以包装标示为准。",
    },
    {
      icon: "flask",
      title: "无氨配方",
      description: "产品采用无氨配方；染发前仍需按说明书进行皮肤测试。",
    },
    {
      icon: "sparkles",
      title: "6DB深棕",
      description: "深棕色定位为低调有质感、稳重得体的日常色；染后效果受发质、白发数量和染发条件影响。",
    },
  ],
  story: {
    kicker: "PRODUCT NOTES",
    title: "把深棕色，留在日常里",
    description: "盒装两支剂型分开取用，按说明混合、涂抹与冲洗，让日常染发多一份植萃护理的考虑。",
    note: "官方资料将8大植萃用于发丝修护，并标示为无氨配方；产品说明与染后效果请以实际包装及说明书为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY DETAILS",
    title: "色号、套装与用量",
    unit: "每盒60g+60g",
    note: "套装内容与用量整理自官方PDP和详情长图；具体成分、生产信息及使用条件以包装标示为准。",
    items: [
      { label: "色号", value: "6DB深棕", note: "本次商品为单一色号" },
      { label: "配方标示", value: "无氨配方", note: "官方商品页与详情图均标示" },
      { label: "植萃标示", value: "8大植萃", note: "植物萃取成分用于修护发丝，完整成分以包装为准" },
      { label: "盒装内容", value: "染色剂60g×1 + 显色剂60g×1", note: "不含图示中的其他染后护理产品" },
      { label: "深棕色静置", value: "7–8分钟", note: "混合涂抹后静置，再以温水冲洗至水变清" },
      { label: "用量建议", value: "1盒或2盒", note: "短发/局部染发、中发各1盒；长发/发量较多2盒" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "盒装仅含染色剂与显色剂各60g；图示其他护理产品不作为随盒配件。染前测试、显色时间与保存要求请先确认。",
    usageTitle: "怎么混与用",
    storageTitle: "怎么保存",
    warningTitle: "染前与染中注意",
  },
  closing: {
    kicker: "OFFICIAL PRODUCT NOTES",
    title: "6DB深棕，按说明完成染发。",
    description: "先核对盒内两支剂型，再按用量建议准备；显色与冲洗步骤以包装和说明书为准。",
  },
  specs: [
    { label: "商品编号", value: "74750" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷植萃护发染霜-6DB深棕" },
    { label: "净含量", value: "染色剂60g×1 + 显色剂60g×1" },
    { label: "产品类型", value: "染发霜套装（1剂染色剂 + 2剂显色剂）" },
    { label: "色号", value: "6DB深棕" },
    { label: "使用方法", value: "干发使用；取相同量的1剂、2剂混合均匀后涂抹，深棕色静置7–8分钟，再以温水冲洗至水变清" },
    { label: "保存方法", value: "未开封按包装标示保存；开管后立即使用，余量请确保密封，建议两个月内用完" },
    { label: "产地", value: "韩国（官方PDP标示）" },
    { label: "销售方式", value: "安利海外购" },
    { label: "官方定价", value: "¥99.00" },
  ],
  usage:
    "在干燥头发上使用。取相同量的1剂染色剂与2剂显色剂混合均匀，立即涂抹于干燥头发，并用染发梳梳理至均匀；深棕色静置7–8分钟，再用温水冲洗干净，直至水变清。其他步骤以包装及说明书为准。",
  storage:
    "未开封时按包装标示保存。已打开的染发剂应立即使用；余量请确保密封，官方详情图建议在两个月内用完，具体保存条件以说明书及包装标示为准。",
  warning:
    "染发霜可能引起过敏，请在染发前2天（48小时）按照说明书规定的顺序进行皮肤测试。仅限外用，避免接触眼睛；如出现过敏或明显不适，请立即停止使用。已打开的染发剂需密封保存。",
  suitableFor:
    "希望使用6DB深棕色、进行日常染发或白发遮盖的人群。",
  notSuitableFor:
    "皮肤测试出现过敏反应者请停止使用；具体禁忌人群与使用限制以包装及说明书标示为准。",
  skus: [
    {
      id: "amway-product-74750",
      name: "6DB深棕 一盒装",
      subtitle: "染色剂60g + 显色剂60g",
      priceCny: 99,
      netContentText: "染色剂60g×1 + 显色剂60g×1",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=74750",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

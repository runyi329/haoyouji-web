import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_30537_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/30537";

export const amwayProduct30537: AmwayProduct = {
  key: "amway-product-30537",
  skuCode: "30537",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健儿童牙膏",
  shortName: "丽齿健®儿童牙膏",
  subtitle: "草莓味儿童含氟牙膏",
  description:
    "丽齿健儿童牙膏专为2岁及以上儿童设计，采用0.06%含氟量与Reminact™含氟配方。香草莓味，凝胶状膏体，搭配水合硅石微米级摩擦因子，日常刷牙可在成人监护下使用。",
  priceCny: 36,
  officialPriceCny: 36,
  salesText: "已售 17013",
  collectionCount: 4324,
  badges: ["科学含氟", "木糖醇", "草莓味"],
  galleryMode: "poster",
  theme: {
    forest: "#27677b",
    forestDeep: "#1b4959",
    green: "#1b91a7",
    greenSoft: "#e6f4fa",
    heroBg: "#f4fbff",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_30537_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_30537_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_30537_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_30537_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "GLISTER KIDS CARE",
    title: "草莓味，陪日常刷牙",
    description:
      "科学含氟配方与特别添加的木糖醇，搭配草莓味、凝胶状膏体和水合硅石摩擦因子，适合2岁及以上儿童的日常洁护。",
  },
  highlights: [
    {
      icon: "shield",
      title: "科学含氟配方",
      description:
        "官方标注0.06%含氟量，采用Reminact™含氟配方；适用于2岁及以上儿童。",
    },
    {
      icon: "leaf",
      title: "木糖醇与草莓味",
      description:
        "官方标注特别添加木糖醇，草莓味搭配凝胶状膏体。使用时应当在成人监护下进行。",
    },
    {
      icon: "sparkles",
      title: "水合硅石摩擦因子",
      description:
        "官方标注采用水合硅石微米级摩擦因子，强调软性磨料；具体配方以包装标示为准。",
    },
  ],
  story: {
    kicker: "A DAILY BRUSHING MOMENT",
    title: "从草莓味开始，完成今天的刷牙",
    description:
      "牙刷上挤出豌豆大小的牙膏，按官方建议完成每次两分钟的刷牙。蓝色包装上的小熊猫，陪伴孩子的日常洁护时刻。",
    note: "丽齿健儿童牙膏净含量为85克，适用年龄为2岁及以上儿童。草莓味与凝胶状膏体为官方标注的产品特点，使用与保存要求以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "规格与配方信息",
    unit: "每支 85克",
    note: "规格、配方名称与使用要点整理自官方主图及详情长图；完整成分与保存条件以包装标示为准。",
    items: [
      { label: "净含量", value: "85克", note: "每支85克，官方单位为一支" },
      { label: "适用年龄", value: "2岁及以上儿童", note: "应当在成人监护下使用" },
      { label: "含氟量", value: "0.06%", note: "官方主图与详情图标注" },
      { label: "香型", value: "草莓味", note: "官方详情图标注" },
      { label: "特别添加", value: "木糖醇", note: "完整成分与含量以包装标示为准" },
      { label: "摩擦因子", value: "水合硅石", note: "官方标注为微米级摩擦因子" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "适用年龄、刷牙方法与成人监护要求，请先确认。新旧包装随机发货，保存条件以包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A DAILY HABIT",
    title: "把刷牙，放进每天的习惯里。",
    description:
      "草莓味与凝胶状膏体，按官方刷牙方法，在成人陪伴下完成日常洁护。",
  },
  specs: [
    { label: "商品编号", value: "30537" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健儿童牙膏" },
    { label: "净含量", value: "85克" },
    { label: "产品类型", value: "儿童牙膏" },
    { label: "适用年龄", value: "2岁及以上儿童" },
    { label: "含氟量", value: "0.06%" },
    { label: "配方名称", value: "Reminact™ 含氟配方（官方详情图标注）" },
    { label: "香型", value: "草莓味" },
    { label: "特别添加", value: "木糖醇；具体添加量以包装标示为准" },
    { label: "摩擦因子", value: "水合硅石微米级摩擦因子；具体配方以包装标示为准" },
    { label: "膏体", value: "凝胶状膏体" },
    {
      label: "使用方法",
      value:
        "挤豌豆大小牙膏于牙刷上；餐后使用或每天至少刷牙2次，亦可在医生指导下使用；每次刷牙时长两分钟，应当在成人监护下使用",
    },
    { label: "保存方法", value: "具体保存条件以包装标示为准" },
    { label: "包装说明", value: "新旧包装随机发货，以到货实物为准" },
    { label: "官方定价", value: "¥36.00" },
  ],
  usage:
    "挤豌豆大小牙膏于牙刷上；餐后使用或每天至少刷牙2次，亦可在医生指导下使用。每次刷牙时长两分钟，应当在成人监护下使用。",
  storage:
    "请按到货包装标示的条件保存，具体保存要求以包装标示为准。",
  warning:
    "应当在成人监护下使用，不能食用，谨防吞咽。使用前请核对包装标示。",
  suitableFor:
    "2岁及以上儿童，在成人监护下使用。",
  notSuitableFor:
    "2岁以下儿童勿用；不能食用，谨防吞咽。",
  skus: [
    {
      id: "amway-product-30537-85g",
      name: "85克 · 1支",
      subtitle: "草莓味 · 0.06%含氟量 · 新旧包装随机发货",
      priceCny: 36,
      netContentText: "85克",
      unitLabel: "支",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=30537",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

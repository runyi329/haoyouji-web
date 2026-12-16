import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_87283_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/87283";

export const amwayProduct87283: AmwayProduct = {
  key: "amway-product-87283",
  skuCode: "87283",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健多效含氟牙膏50G*3",
  shortName: "含氟牙膏小",
  subtitle: "含氟配方，五重护理",
  description:
    "这款50g旅行装多效含氟牙膏以REMINACT™含氟配方为核心，成分表标示含氟化钠，并添加纽崔莱认证薄荷精油。官方资料列出防蛀、减少软垢、清新口气、美白牙齿与清洁口腔五项护理，适合放入日常早晚刷牙流程。",
  priceCny: 60,
  officialPriceCny: 60,
  salesText: "已售 4483",
  collectionCount: 1039,
  badges: ["REMINACT™", "薄荷精油", "五重护理"],
  galleryMode: "poster",
  theme: {
    forest: "#244c67",
    forestDeep: "#17374f",
    green: "#65a869",
    greenSoft: "#e6f3e9",
    heroBg: "#eff8fc",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_87283_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_87283_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_87283_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_87283_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GLISTER",
    title: "含氟配方，照顾早晚刷牙",
    description:
      "50g旅行装，结合官方列出的五重日常口腔护理；从含氟配方到薄荷精油，资料信息按产品说明整理。",
  },
  highlights: [
    {
      icon: "shield",
      title: "REMINACT™含氟配方",
      description:
        "官方以REMINACT™命名其含氟配方，产品信息表列有氟化钠；结合防蛀护理，用于日常早晚刷牙。",
    },
    {
      icon: "leaf",
      title: "纽崔莱认证薄荷精油",
      description:
        "添加纽崔莱认证薄荷精油，官方图以优选品种、可持续种植与可溯源介绍原料。",
    },
    {
      icon: "sparkles",
      title: "多效合一，五重护理",
      description:
        "官方列明防蛀、减少软垢、清新口气、美白牙齿与清洁口腔五项日常护理，不含酒精、蔗糖、过氧化物及尼泊金酯类防腐剂。",
    },
  ],
  story: {
    kicker: "DAILY ORAL CARE",
    title: "早晚刷牙，给日常留一段清爽",
    description:
      "清晨洗漱、夜晚睡前，把50g旅行装牙膏放进日常刷牙流程；三支规格由官方商品名确认。",
    note: "多效含氟牙膏将REMINACT™含氟配方、薄荷精油与五项官方护理卖点放进旅行装，适合作为日常口腔清洁用品；实际使用按包装说明进行。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT NOTES",
    title: "规格与使用要点",
    unit: "关键资料",
    note: "信息整理自官方商品名、产品信息表与问答图；未引用实验百分比，实际规格、成分及保存方式以包装标示为准。",
    items: [
      {
        label: "套装规格",
        value: "50g × 3支",
        note: "官方商品名标示，为50g旅行装牙膏三支装",
      },
      {
        label: "含氟配方",
        value: "REMINACT™",
        note: "官方命名配方，产品信息表列有氟化钠",
      },
      {
        label: "薄荷精油",
        value: "纽崔莱认证",
        note: "官方图明确标示，未推算添加量",
      },
      {
        label: "四项不添加",
        value: "4 项",
        note: "不含酒精、蔗糖、过氧化物、尼泊金酯类防腐剂",
      },
      {
        label: "五项日常护理",
        value: "多效合一",
        note: "防蛀、减少软垢、清新口气、美白牙齿与清洁口腔",
      },
      {
        label: "使用建议",
        value: "每天早晚使用",
        note: "成人建议每次1-2g；3-12岁儿童约一粒豌豆大小，成人陪同，避免吞食",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本页为50g旅行装牙膏三支装；使用用量、儿童看护与保存要求，请先核对包装说明。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A FRESH DAILY ROUTINE",
    title: "让早晚刷牙，成为清爽的日常。",
    description:
      "50g旅行装，三支日常备着，把口腔清洁安排进早晚的生活节奏。",
  },
  specs: [
    { label: "商品编号", value: "87283" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健多效含氟牙膏50G*3" },
    { label: "净含量", value: "50g × 3支" },
    { label: "产品类型", value: "含氟牙膏（旅行装）" },
    { label: "套装内容", value: "50g旅行装牙膏 × 3支" },
    { label: "核心配方", value: "REMINACT™含氟配方，产品信息表列有氟化钠" },
    { label: "植物成分", value: "纽崔莱认证薄荷精油" },
    { label: "不添加", value: "不含酒精、蔗糖、过氧化物及尼泊金酯类防腐剂" },
    {
      label: "使用方法",
      value: "每天早晚使用；成人建议每次1-2g，3-12岁儿童约一粒豌豆大小，须在成人陪同下刷牙",
    },
    { label: "保存方法", value: "具体保存条件以包装标示为准" },
    { label: "官方定价", value: "¥60.00" },
  ],
  usage:
    "官方建议每天早晚使用。成人建议每次约1-2g；3-12岁儿童每次约一粒豌豆大小，需在成人陪同下刷牙，避免吞食，刷后用清水漱口。",
  storage:
    "已核对官方商品资料未明确列出保存条件，具体保存方法以包装标示为准，请按管身及包装说明存放。",
  warning:
    "避免吞食。3-12岁儿童使用约一粒豌豆大小用量，并须在成人陪同下刷牙，刷后用清水漱口。如对本品成分过敏，请停止使用；具体适用年龄与使用限制以包装标示为准。",
  suitableFor:
    "适合按官方说明进行日常早晚口腔清洁的人群；3-12岁儿童须在成人陪同下使用。",
  notSuitableFor:
    "对本品成分过敏者请停止使用；具体适用年龄与使用限制以包装标示为准。",
  skus: [
    {
      id: "amway-product-87283-50g-3",
      name: "50g旅行装 × 3支",
      subtitle: "REMINACT™含氟配方 · 五重护理",
      priceCny: 60,
      netContentText: "50g × 3支",
      unitLabel: "件",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=87283",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41097_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41097";

export const amwayProduct41097: AmwayProduct = {
  key: "amway-product-41097",
  skuCode: "41097",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健口腔护理体验装",
  shortName: "丽齿健口腔护理体验装",
  subtitle: "1刷2剔3漱，三步洁净",
  description:
    "组合包含多效白茶牙膏50g、牙线棒50支和即用漱口水便携装13mL×14条。按刷牙、剔牙缝、漱口三个步骤，为出差与日常旅行准备一套口腔清洁用品。",
  priceCny: 88,
  officialPriceCny: 88,
  salesText: "已售 431",
  collectionCount: 505,
  badges: ["多效白茶", "三步洁净", "便携组合"],
  galleryMode: "poster",
  theme: {
    forest: "#1e5578",
    forestDeep: "#153d59",
    green: "#78a896",
    greenSoft: "#e9f4f4",
    heroBg: "#f3f9fb",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41097_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41097_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41097_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41097_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "GLISTER ORAL CARE",
    title: "刷、剔、漱，三步护理各有用处",
    description:
      "从牙齿表面到牙缝，再到口腔清洁，把三种便携用品放进同一个体验组合。",
  },
  highlights: [
    {
      icon: "flask",
      title: "多效白茶牙膏50g",
      description:
        "详情图标注益生菌ADP-1与护龈因子，同时标示含植萃精华；具体配方比例以包装标示为准。",
    },
    {
      icon: "shield",
      title: "牙线棒50支",
      description:
        "官方图示突出线材柔韧与深入齿缝的清洁用途；具体线材及使用感受以包装标示为准。",
    },
    {
      icon: "package",
      title: "即用漱口水便携装",
      description:
        "13mL×14条的便携装，详情图标注CPC减菌因子与纽崔莱薄荷精油。",
    },
  ],
  story: {
    kicker: "A PORTABLE ORAL CARE ROUTINE",
    title: "把三步口腔护理，装进旅行箱",
    description:
      "牙膏、牙线棒与条装漱口水组成一套体验装；出差或旅行时，把日常口腔清洁用品集中带上。",
    note:
      "这款组合按“1刷2剔3漱”的顺序使用，牙膏为50g，牙线棒为50支，漱口水为13mL×14条。体积较小的单品组合，让三步护理更方便随行。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KIT CONTENTS",
    title: "一份体验装，三种口腔护理用品",
    unit: "3类用品",
    note:
      "组合内容整理自官方详情图；各项成分、用量及实际包装版本以到货标示为准。",
    items: [
      { label: "多效白茶牙膏", value: "50g", note: "丽齿健多效白茶牙膏" },
      { label: "牙线棒", value: "50支", note: "一盒50支" },
      {
        label: "即用漱口水便携装",
        value: "13mL×14条",
        note: "每条13mL，共14条",
      },
      {
        label: "牙膏核心标示",
        value: "ADP-1 + 护龈因子",
        note: "详情图同时标示含植萃精华",
      },
      {
        label: "漱口水核心标示",
        value: "CPC + 薄荷精油",
        note: "CPC为西吡氯铵，精油标示为纽崔莱薄荷精油",
      },
      { label: "组合形式", value: "三步洁净体验装", note: "刷牙、剔牙缝、漱口" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "请先确认组合内容与使用顺序；保存方法及各项具体用量以包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "儿童与使用注意",
  },
  closing: {
    kicker: "ORAL CARE ON THE GO",
    title: "带上三步护理，照顾旅途中的口腔清洁。",
    description:
      "一支50g牙膏、50支牙线棒和14条便携漱口水，按包装标示使用，适合体验与随行。",
  },
  specs: [
    { label: "商品编号", value: "41097" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健口腔护理体验装" },
    {
      label: "净含量",
      value: "多效白茶牙膏50g + 牙线棒50支 + 即用漱口水13mL×14条",
    },
    {
      label: "产品类型",
      value: "口腔清洁用品组合（多效白茶牙膏、牙线棒、即用漱口水便携装）",
    },
    {
      label: "套装内容",
      value: "丽齿健多效白茶牙膏50g；丽齿健牙线棒50支；丽齿健即用漱口水便携装13mL×14条",
    },
    {
      label: "核心成分与标示",
      value:
        "多效白茶牙膏：益生菌ADP-1、护龈因子、植萃精华；即用漱口水：CPC减菌因子（西吡氯铵）、纽崔莱薄荷精油。完整成分以包装标示为准。",
    },
    {
      label: "使用方法",
      value: "先刷牙，刷牙后使用牙线棒清洁牙缝，再使用即用漱口水；各项用量与使用频次以包装标示为准",
    },
    { label: "牙线棒结构", value: "官方图示为多功能设计，尾部弹性弯钩可辅助清除较大残渣" },
    { label: "保存方法", value: "以包装标示为准" },
    {
      label: "使用注意",
      value: "即用漱口水不建议6岁以下儿童使用；孕妇、哺乳期女性、有口腔问题者及服用药物或手术人群，使用前建议咨询医生",
    },
    { label: "过敏人群", value: "对该类产品和成分过敏的人群禁用或慎用" },
    { label: "包装形式", value: "口腔护理体验装组合" },
    { label: "官方单位", value: "件" },
    { label: "官方定价", value: "¥88.00" },
  ],
  usage:
    "按“1刷2剔3漱”的顺序使用：先以多效白茶牙膏清洁牙齿，刷牙后使用牙线棒清洁牙缝，最后使用即用漱口水。请按包装标示取用，各项用量、使用频次及具体操作以包装标示为准。",
  storage: "保存方法以包装标示为准。",
  warning:
    "由于即用漱口水的主要成分是CPC减菌因子（西吡氯铵），不建议6岁以下儿童使用。对于孕妇、哺乳期女性、有口腔问题的人群，以及服用药物或手术人群，建议使用前咨询医生。对该类产品和成分过敏的人群禁用或慎用。本品为日常口腔清洁用品，不能代替药物治疗；使用请以包装标示为准。",
  suitableFor:
    "适合有出差、旅行需求的人群，也适合希望体验刷牙、剔牙缝、漱口三步口腔清洁过程的人群。",
  notSuitableFor:
    "6岁以下儿童不建议使用即用漱口水；对该类产品和成分过敏的人群禁用或慎用。孕妇、哺乳期女性、有口腔问题者及服用药物或手术人群，建议使用前咨询医生。",
  skus: [
    {
      id: "amway-product-41097-bundle",
      name: "丽齿健口腔护理体验装",
      subtitle: "牙膏50g + 牙线棒50支 + 漱口水13mL×14条",
      priceCny: 88,
      netContentText: "多效白茶牙膏50g + 牙线棒50支 + 即用漱口水13mL×14条",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41097",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

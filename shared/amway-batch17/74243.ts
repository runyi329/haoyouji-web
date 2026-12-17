import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_74243_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/74243";

export const amwayProduct74243: AmwayProduct = {
  key: "amway-product-74243",
  skuCode: "74243",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "心血管健康",
  name: "纽崔莱卵磷脂维他命E片",
  shortName: "纽崔莱卵磷脂维他命E片",
  subtitle: "卵磷脂维E双效科技",
  description:
    "纽崔莱卵磷脂维他命E片为咀嚼片剂，每片含卵磷脂 290mg 和维他命E 45 IU。官方详情图标示每日 1–4 片，可随餐咀嚼服用。",
  priceCny: 239,
  officialPriceCny: 239,
  salesText: "已售 24275",
  collectionCount: 14626,
  badges: ["卵磷脂+维E", "大豆卵磷脂", "200片/瓶"],
  galleryMode: "poster",
  theme: {
    forest: "#2d6b48",
    forestDeep: "#1c4d34",
    green: "#6da93e",
    greenSoft: "#e7f2d9",
    heroBg: "#f6faee",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_74243_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_74243_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_74243_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_74243_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "一片咀嚼，卵磷脂与维E",
    description:
      "官方资料标示每片含卵磷脂 290mg、维他命E 45 IU；每日 1–4 片，可随餐咀嚼服用。",
  },
  highlights: [
    {
      icon: "flask",
      title: "每片明确含量",
      description:
        "官方产品信息标示每片含卵磷脂 290mg 和维他命E 45 IU，具体以包装标示为准。",
    },
    {
      icon: "leaf",
      title: "甄选大豆卵磷脂",
      description:
        "官方详情图标示甄选天然非转基因大豆；完整配料与过敏原信息请以包装标示为准。",
    },
    {
      icon: "package",
      title: "咀嚼片剂 200片",
      description:
        "每瓶 200 片。官方建议每日 1–4 片，可随餐咀嚼服用。",
    },
  ],
  story: {
    kicker: "A DAILY CHEWABLE",
    title: "把咀嚼片，放进随餐日常",
    description:
      "一瓶 200 片，按官方建议每日 1–4 片，随餐咀嚼服用，让日常食用步骤保持简单。",
    note:
      "纽崔莱卵磷脂维他命E片每片含卵磷脂 290mg 和维他命E 45 IU，包装为咀嚼片剂。食用、贮存与注意事项请以产品包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "规格与食用信息",
    unit: "每片 / 每瓶",
    note:
      "关键信息整理自官方详情图及商品页；配料、营养信息与适用情况以到货包装标示为准。",
    items: [
      { label: "每片卵磷脂", value: "290mg", note: "官方产品信息" },
      {
        label: "每片维他命E",
        value: "45 IU",
        note: "官方产品信息",
      },
      { label: "每瓶片数", value: "200片", note: "官方规格标示" },
      { label: "剂型", value: "咀嚼片", note: "官方包装标示" },
      { label: "建议用量", value: "每日1–4片", note: "可随餐咀嚼服用" },
      { label: "原产地", value: "美国", note: "官方产品信息" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品为海外购商品；食用方法、贮存条件与注意事项，请在下单前先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SIMPLE ROUTINE",
    title: "按包装建议，安排每日咀嚼。",
    description:
      "每日 1–4 片，可随餐咀嚼服用；具体食用与贮存要求以产品包装标示为准。",
  },
  specs: [
    { label: "商品编号", value: "74243" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱卵磷脂维他命E片" },
    { label: "净含量", value: "200片/瓶" },
    { label: "产品类型", value: "咀嚼片剂" },
    { label: "原产地", value: "美国" },
    {
      label: "每片关键含量",
      value: "卵磷脂 290mg、维他命E 45 IU",
    },
    { label: "食用方法", value: "每日 1–4 片，可随餐咀嚼服用" },
    {
      label: "保存方法",
      value: "保持瓶盖封闭，冷藏或贮存于30℃以下阴凉干燥处",
    },
    {
      label: "注意事项",
      value: "12岁以下儿童、孕妇及哺乳期妇女、治疗期间人士食用前请先咨询医生",
    },
    { label: "官方定价", value: "¥239.00" },
  ],
  usage: "每日 1–4 片，可随餐咀嚼服用。具体食用量及食用方式请以产品包装标示为准。",
  storage: "保持瓶盖封闭，冷藏或贮存于30℃以下阴凉干燥处。",
  warning:
    "12岁以下儿童、孕妇及哺乳期妇女、治疗期间人士在食用前应先咨询医生。请放置于儿童触及不到的地方。本品为食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，请按包装标示食用。",
  suitableFor:
    "适合可按包装标示食用、选择咀嚼片剂型的成年人；具体是否适合本人请结合个人情况确认。",
  notSuitableFor:
    "12岁以下儿童、孕妇及哺乳期妇女、治疗期间人士食用前应先咨询医生；不能确认个人情况者不建议自行食用。",
  skus: [
    {
      id: "amway-product-74243-200-tablets",
      name: "200片/瓶",
      subtitle: "咀嚼片剂 · 每日 1–4 片",
      priceCny: 239,
      netContentText: "200片/瓶",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=74243",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

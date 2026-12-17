import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_20502_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/20502";

export const amwayProduct20502: AmwayProduct = {
  key: "amway-product-20502",
  skuCode: "20502",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱天然B族维生素片",
  shortName: "纽崔莱®天然Ｂ族维生素片30",
  subtitle: "每天1粒，补充B族维生素",
  description:
    "每片含7种B族维生素，其中6种源自特别培植酵母；配料为碳酸钙、酵母、淀粉和维生素B12。每日食用1粒，为需要补充B族维生素的人群提供日常营养补充选择。",
  priceCny: 360,
  officialPriceCny: 360,
  salesText: "已售 101743",
  collectionCount: 20349,
  badges: ["7种B族维生素", "特别培植酵母", "300片装"],
  galleryMode: "poster",
  theme: {
    forest: "#245c39",
    forestDeep: "#173e27",
    green: "#689542",
    greenSoft: "#eef5e5",
    heroBg: "#f3f8ef",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_20502_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_20502_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_20502_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_20502_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE B COMPLEX",
    title: "B族维生素，收进每日一粒",
    description:
      "一片含7种B族维生素，其中6种来自特别培植酵母；把日常营养补充安排得更具体。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "一片补充7种B族维生素",
      description:
        "每片含维生素B1、B2、B6、烟酸、泛酸、叶酸和维生素B12。产品定位为需要补充B族维生素的人群。",
    },
    {
      icon: "flask",
      title: "6种源自特别培植酵母",
      description:
        "维生素B1、B2、B6、烟酸、泛酸和叶酸来自特别培植酵母。官方资料说明，酵母培植时加入可溶解的植物汁液。",
    },
    {
      icon: "package",
      title: "155克，一瓶300片",
      description:
        "每日食用1粒，净含量155克（300片）。产品执行包装焕新，新旧包装随机发货。",
    },
  ],
  story: {
    kicker: "DAILY NUTRITION",
    title: "给每日营养补充，留一个位置",
    description:
      "把补充B族维生素放进每日的餐桌安排，按产品说明食用1粒，也留意饮食搭配与规律作息。",
    note:
      "天然B族维生素片将7种B族维生素放进一片，其中6种来自特别培植酵母。它是保健食品，不是药物，不能替代药物治疗疾病；请按包装标示食用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRIENT FACTS",
    title: "每片B族维生素含量",
    unit: "每片含量",
    note:
      "数据整理自官方详情图，本品还标示维生素B12 2.0μg、钙95mg；具体成分与含量以包装标示为准。",
    items: [
      { label: "维生素B1", value: "1.2mg", note: "每片含量" },
      { label: "维生素B2", value: "1.2mg", note: "每片含量" },
      { label: "烟酸", value: "6.6mg", note: "维生素B3" },
      { label: "泛酸", value: "5.0mg", note: "维生素B5" },
      { label: "维生素B6", value: "1.2mg", note: "每片含量" },
      { label: "叶酸", value: "150μg", note: "维生素B9" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "食用方法、保存条件与注意事项请按包装标示；包装焕新期间，新旧包装随机发货。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用注意",
  },
  closing: {
    kicker: "A DAILY NUTRITION CHOICE",
    title: "每日一粒，为营养补充留个位置。",
    description: "按产品说明食用，留意饮食搭配与规律作息。",
  },
  specs: [
    { label: "商品编号", value: "20502" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱天然B族维生素片" },
    { label: "净含量", value: "155克（300片）" },
    { label: "产品类型", value: "保健食品" },
    { label: "使用方法", value: "每日食用1粒" },
    { label: "保存方法", value: "旋紧瓶盖，置于30℃以下阴凉干燥处" },
    { label: "官方定价", value: "¥360.00" },
    { label: "主要配料", value: "碳酸钙、酵母、淀粉、维生素B12" },
    {
      label: "B族维生素",
      value: "维生素B1、B2、B6、烟酸、泛酸、叶酸、维生素B12，共7种",
    },
    {
      label: "每片含量",
      value:
        "维生素B1 1.2mg、B2 1.2mg、B6 1.2mg、烟酸6.6mg、泛酸5.0mg、叶酸150μg、维生素B12 2.0μg；钙95mg",
    },
    {
      label: "天然来源说明",
      value: "6种B族维生素源自特别培植酵母；维生素B12为配料标示成分",
    },
    { label: "保健功能", value: "补充B族维生素" },
    { label: "适宜人群", value: "需要补充B族维生素的人群" },
    { label: "批准文号", value: "卫进食健字（1997）第031号" },
    { label: "保质期", value: "36个月" },
    { label: "包装说明", value: "包装焕新，新旧包装随机发货" },
  ],
  usage: "每日食用1粒。",
  storage: "旋紧瓶盖，置于30℃以下阴凉干燥处。",
  warning:
    "本品为保健食品，不能代替药物，不能替代药物治疗疾病。请按产品说明每日食用1粒，请勿由儿童自行取食；具体注意事项以包装标示为准。",
  suitableFor: "需要补充B族维生素的人群。",
  notSuitableFor: "具体不适宜人群请以包装标示为准。",
  skus: [
    {
      id: "amway-product-20502-300",
      name: "纽崔莱天然B族维生素片",
      subtitle: "300片 · 每日食用1粒",
      priceCny: 360,
      netContentText: "155克（300片）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=20502",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

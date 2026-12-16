import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41736_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41736";

export const amwayProduct41736: AmwayProduct = {
  key: "amway-product-41736",
  skuCode: "41736",
  status: "preview",
  brand: "丝婷 / SATINIQUE",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "个人护理旅行装",
  shortName: "个护旅行装",
  subtitle: "四件旅行装，洗沐护随身带",
  description:
    "套装包含雅蜜滋润沐浴乳、雅蜜滋润身体乳各 50mL，以及丝婷柔顺保湿洗发露、丝婷柔顺保湿护发素各 40mL，搭配便携拉链收纳包。官方资料介绍身体护理组合采用天然乳木果油成分，并搭配神经酰胺 NP 与透明质酸钠；具体配方、使用及保存以包装标示为准。",
  priceCny: 61,
  officialPriceCny: 61,
  salesText: "已售 5823",
  collectionCount: 328,
  badges: ["四件套装", "雅蜜 + 丝婷", "便携收纳包"],
  galleryMode: "poster",
  theme: {
    forest: "#704b43",
    forestDeep: "#4f342f",
    green: "#b87860",
    greenSoft: "#f4e9e3",
    heroBg: "#fcf8f3",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41736_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41736_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41736_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41736_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SATINIQUE",
    title: "四款旅行装，洗沐护一次配齐",
    description:
      "将雅蜜身体护理与丝婷头发洗护收入便携收纳包，为短期出行备好一组洗护用品。",
  },
  highlights: [
    {
      icon: "package",
      title: "雅蜜与丝婷组合",
      description:
        "雅蜜滋润沐浴乳、身体乳各 50mL，丝婷柔顺保湿洗发露、护发素各 40mL，四件产品组成旅行套装。",
    },
    {
      icon: "leaf",
      title: "身体护理组合",
      description:
        "官方资料介绍天然乳木果油成分，并搭配神经酰胺 NP、透明质酸钠等护理成分；完整配方以包装标示为准。",
    },
    {
      icon: "droplets",
      title: "便携收纳，随身洗护",
      description:
        "四款产品均小于 100mL，搭配便携拉链收纳包；官方标示收纳包尺寸为 18.5 × 16 × 3.5 cm。",
    },
  ],
  story: {
    kicker: "TRAVEL ROUTINE",
    title: "小收纳包，装下旅行洗沐护",
    description:
      "四件小容量产品收进一只便携包，出发时带好洗沐护用品，让行李更简洁。",
    note:
      "个人护理旅行装把身体清洁、身体护理与头发洗护组合在一起。雅蜜滋润沐浴乳与身体乳各 50mL，丝婷柔顺保湿洗发露与护发素各 40mL，官方说明可用于短期旅行、运动健身及商务出差等日常场景。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "SET CONTENTS",
    title: "套装内容",
    unit: "4 件产品",
    note: "产品名称与容量整理自官方详情图；完整配方、使用及保存以包装标示为准。",
    items: [
      { label: "沐浴乳", value: "雅蜜滋润沐浴乳", note: "50mL" },
      { label: "身体乳", value: "雅蜜滋润身体乳", note: "50mL" },
      { label: "洗发露", value: "丝婷柔顺保湿洗发露", note: "40mL" },
      { label: "护发素", value: "丝婷柔顺保湿护发素", note: "40mL" },
      { label: "随身收纳", value: "便携拉链收纳包", note: "官方套装图片可见" },
      { label: "收纳包尺寸", value: "18.5 × 16 × 3.5 cm", note: "官方图尺寸，实物为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "套装内容、使用方法及保存要求，请以包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "READY FOR THE JOURNEY",
    title: "轻装启程，把日常洗护带上。",
    description: "一套收好洗沐护，出发时更从容；实际携带请遵守承运人和安检规定。",
  },
  specs: [
    { label: "商品编号", value: "41736" },
    { label: "品牌", value: "丝婷 / SATINIQUE（套装含雅蜜 g&h）" },
    { label: "产品名称", value: "个人护理旅行装" },
    { label: "净含量", value: "50mL × 2 + 40mL × 2" },
    { label: "产品类型", value: "身体清洁、身体护理及头发洗护旅行套装" },
    {
      label: "套装内容",
      value:
        "雅蜜滋润沐浴乳 50mL、雅蜜滋润身体乳 50mL、丝婷柔顺保湿洗发露 40mL、丝婷柔顺保湿护发素 40mL",
    },
    { label: "便携收纳包", value: "尺寸 18.5 × 16 × 3.5 cm（以包装标示为准）" },
    {
      label: "使用方法",
      value: "各产品按包装标示分别用于身体清洁、头发洗护与身体肌肤护理，仅限外用",
    },
    { label: "保存方法", value: "建议置于阴凉干燥处，避免阳光直射，开封后盖紧瓶盖；具体以包装标示为准" },
    { label: "沐浴乳备案号", value: "粤G妆网备字2023112048" },
    { label: "身体乳备案号", value: "粤G妆网备字2023112050" },
    { label: "洗发露备案号", value: "粤G妆网备字2024201913" },
    { label: "护发素备案号", value: "粤G妆网备字2024201912" },
    { label: "官方定价", value: "¥61.00" },
  ],
  usage:
    "各产品仅限外用。洗发露与护发素按包装说明用于头发洗护，沐浴乳用于身体清洁，身体乳用于身体肌肤护理；具体用量与使用顺序以包装标示为准，避免接触眼睛。",
  storage:
    "建议置于阴凉干燥处，避免阳光直射；开封后请盖紧瓶盖，具体保存方法以包装标示为准。",
  warning:
    "仅限外用，避免接触眼睛；若不慎入眼，请用清水充分冲洗。如出现不适或过敏反应，请停止使用。请置于儿童不易触及处；携带时请遵守承运人和安检规定。",
  suitableFor: "需要随身携带身体清洁、身体护理与头发洗护用品的成年旅行者。",
  notSuitableFor: "对本品成分过敏者慎用；儿童须在成人监护下使用，具体适用及禁忌以包装标示为准。",
  skus: [
    {
      id: "amway-product-41736-travel-set",
      name: "个人护理旅行装[丝婷旅行装]",
      subtitle: "四件旅行装 · 搭配便携收纳包",
      priceCny: 61,
      netContentText: "50mL × 2 + 40mL × 2",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41736",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

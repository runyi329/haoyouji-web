import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41462_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41462";

export const amwayProduct41462: AmwayProduct = {
  key: "amway-product-41462",
  skuCode: "41462",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精油",
  name: "雅姿单方精油体验套装",
  shortName: "雅姿单方精油体验套装",
  subtitle: "三重香息，随心切换",
  description:
    "套装包含茶树、薰衣草和甜橙三款单方精油，每瓶净含量3.5mL。搭配适配基础油使用，每10mL基础油建议加入1–2滴单方精油，充分混合后轻柔按摩。",
  priceCny: 298,
  officialPriceCny: 298,
  salesText: "已售 2391",
  collectionCount: 55,
  badges: ["三重香型", "单方精油", "基础油调配"],
  galleryMode: "poster",
  theme: {
    forest: "#5a332d",
    forestDeep: "#3f241f",
    green: "#9f6f3c",
    greenSoft: "#f3e7dc",
    heroBg: "#fbf6ee",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41462_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41462_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41462_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41462_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "三重香息，随心切换",
    description:
      "从茶树、薰衣草到甜橙，先确认香型，再按适配比例与基础油调配。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "茶树精油",
      description:
        "包装标示成分为互生叶白千层提取物。需搭配基础油充分稀释后使用，不直接涂抹肌肤。",
    },
    {
      icon: "sparkles",
      title: "薰衣草精油",
      description:
        "官方详情图描述为草本花香。与适配基础油调配后，可轻柔按摩使用。",
    },
    {
      icon: "droplets",
      title: "甜橙精油",
      description:
        "包装标示为甜橙果皮油。柑橘类精油具有光敏性，使用后请避免日晒或紫外线照射。",
    },
  ],
  story: {
    kicker: "AROMA ROUTINE",
    title: "三瓶精油，三种植物香气",
    description:
      "茶树、薰衣草与甜橙香气，装进三瓶琥珀色精油。准备适配基础油，按建议比例加入精油，充分混合后轻柔按摩。",
    note: "这款体验套装把三种单方精油放进一个礼盒。使用重点是稀释比例与取用方式：搭配基础油充分混合，才能把香气融入日常护肤步骤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "净含量与使用要点",
    unit: "3.5mL × 3瓶",
    note: "信息整理自官方详情问答及包装背面。精油不可直接涂于皮肤；完整成分、禁忌及包装版本以实物标示为准。",
    items: [
      { label: "套装内容", value: "三种单方精油", note: "茶树、薰衣草、甜橙" },
      { label: "套装净含量", value: "3.5ml × 3瓶", note: "官方规格标示" },
      { label: "单瓶净含量", value: "3.5mL", note: "三款精油各3.5mL" },
      { label: "建议调配比例", value: "每10mL加入1–2滴", note: "搭配适配基础油，充分混合" },
      { label: "取用方式", value: "瓶身约45°倾斜", note: "竖直滴取可能使滴速过快" },
      { label: "使用边界", value: "仅限外用，不可直接涂抹", note: "不可口服，避免接触眼睛及开放性伤口" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本套装为精油而非基础油。调配比例、保存条件与使用禁忌，请先确认。",
    usageTitle: "怎么调配与使用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "THREE AROMAS",
    title: "选一款香气，完成今天的调香步骤。",
    description:
      "茶树、薰衣草、甜橙，三款精油分别使用。按适配比例稀释，充分混合后再轻柔按摩。",
  },
  specs: [
    { label: "商品编号", value: "41462" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿单方精油体验套装" },
    { label: "净含量", value: "3.5ml × 3瓶（茶树、薰衣草、甜橙精油）" },
    { label: "产品类型", value: "单方精油体验套装" },
    {
      label: "主要成分",
      value: "茶树精油（MELALEUCA ALTERNIFOLIA）、薰衣草油（LAVANDULA ANGUSTIFOLIA）、甜橙果皮油（CITRUS AURANTIUM DULCIS）；完整成分名称及包装版本以实物标示为准",
    },
    {
      label: "使用方法",
      value: "单方精油不得直接用于皮肤，需与基础油调配使用；每10mL适配基础油建议加入1–2滴单方精油，充分混合后轻柔按摩",
    },
    { label: "取用说明", value: "将精油瓶身约45°倾斜，缓慢滴入调配容器；竖直滴取可能导致滴速过快" },
    { label: "保存方法", value: "置于阴凉、干燥处，避免高温和阳光直射" },
    {
      label: "注意事项",
      value: "仅限外用，不可口服；避免接触眼睛及开放性伤口；首次使用或敏感肌肤建议先进行皮肤敏感测试；甜橙精油具光敏性，使用后请避免日晒或紫外线照射",
    },
    { label: "官方定价", value: "¥298.00" },
  ],
  usage:
    "不得将单方精油直接涂于肌肤。与适配基础油调配，每10mL基础油建议加入1–2滴单方精油，充分混合后取适量轻柔按摩。精油用量过多可能引起不良反应；首次使用或敏感肌肤，建议先进行皮肤敏感测试。具体取用及按摩方式以包装标示为准。",
  storage:
    "置于阴凉、干燥处，避免高温和阳光直射。使用后盖紧瓶盖，具体保存期限与条件以包装标示为准。",
  warning:
    "雅姿精油系列产品仅供外用，不可内服。不得直接涂抹皮肤，避免入眼及接触开放性伤口，须与基础油调配使用。首次使用或敏感肌肤建议先进行皮肤敏感测试；如出现不适，请暂停使用。甜橙精油具有光敏性，使用后请避免日晒或紫外线照射。请远离火源、避免阳光直射，并置于儿童不易取得之处。完整使用禁忌以包装标示为准。",
  suitableFor:
    "希望尝试茶树、薰衣草、甜橙三种香型，并愿意搭配适配基础油按建议比例使用的成年人。",
  notSuitableFor:
    "6岁以下儿童、孕妇及哺乳期妇女不使用；对精油敏感或出现皮肤不适者请暂停使用。包装标示的其他禁忌与具体适用范围以实物为准。",
  skus: [
    {
      id: "amway-product-41462-3.5ml-3",
      name: "3.5ml × 3瓶",
      subtitle: "茶树、薰衣草、甜橙单方精油",
      priceCny: 298,
      netContentText: "3.5ml × 3瓶",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41462",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

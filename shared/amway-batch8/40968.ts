import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40968_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40968";

export const amwayProduct40968: AmwayProduct = {
  key: "amway-product-40968",
  skuCode: "40968",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱®植物双肽蛋白粉450克",
  shortName: "植物双肽蛋白粉",
  subtitle: "蛋白加双肽，肌活能量态",
  description:
    "以大豆分离蛋白、小麦蛋白与豌豆蛋白组成三重植物蛋白（添加量约 58.9%），另添大豆肽、豌豆肽（植物双肽添加量约 8.87%）与透明质酸钠。每罐 450g，每日一次、每次两勺约 15g，温水调匀即可饮用，也可拌入牛奶、果汁或谷物。",
  priceCny: 468,
  officialPriceCny: 468,
  salesText: "已售 1.3 万",
  collectionCount: 9342,
  badges: ["三重植物蛋白", "双效活性肽", "透明质酸钠"],
  galleryMode: "poster",
  theme: {
    forest: "#1e4a2b",
    forestDeep: "#12301b",
    green: "#5c9e3b",
    greenSoft: "#eaf3e1",
    heroBg: "#f6faf1",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40968_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40968_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40968_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40968_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "蛋白加双肽，一勺有讲究",
    description:
      "三重植物蛋白打底，大豆肽与豌豆肽补上小分子，再加透明质酸钠；一罐 450g，把蛋白质补进每天的饮水习惯里。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三重植物蛋白",
      description:
        "大豆分离蛋白、小麦蛋白与豌豆蛋白复配，三重植物蛋白添加量约 58.9%；官方资料称可提供 9 种人体必需氨基酸。",
    },
    {
      icon: "flask",
      title: "双效活性肽",
      description:
        "特别添加大豆肽与豌豆肽，植物双肽添加量约 8.87%；官方页面介绍，大豆肽与豌豆肽按 3:1 配比。",
    },
    {
      icon: "droplets",
      title: "透明质酸钠",
      description:
        "配方中另添透明质酸钠。官方资料介绍，它是人体关节滑液的成分之一，配方以此呵护关节。",
    },
  ],
  story: {
    kicker: "DAILY PROTEIN",
    title: "把蛋白质，放进每天的第一杯水",
    description:
      "早晨倒 200 毫升温水，舀两勺粉，沿着杯壁慢慢搅开；豆香淡淡，配一片面包或一碗燕麦，就是一天的开场。",
    note: "植物双肽蛋白粉以三重植物蛋白打底，特别添加大豆肽、豌豆肽与透明质酸钠；每份约两勺（15 克）提供 8.0 克蛋白质。每日一次，冲调不费事，早餐旁、运动后都合适。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份营养",
    unit: "每份（15 克）",
    note: "数据整理自官方营养成分表；每份约两勺，实际以包装标示为准。",
    items: [
      { label: "蛋白质", value: "8.0 g", note: "NRV 13%" },
      { label: "能量", value: "230 kJ", note: "NRV 3%" },
      { label: "脂肪", value: "0.6 g", note: "NRV 1%" },
      { label: "碳水化合物", value: "4.2 g", note: "NRV 1%，其中糖 0 g" },
      { label: "钠", value: "150 mg", note: "NRV 8%" },
      { label: "胆固醇", value: "0 mg", note: "NRV 0%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "冲调方法、保存方式与食用边界，下单前请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "PROTEIN, EVERY DAY",
    title: "每天两勺，给身体一点底气。",
    description: "温水一冲，豆香淡淡；早餐旁、运动后，都是合适的时候。",
  },
  specs: [
    { label: "商品编号", value: "40968" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱®植物双肽蛋白粉450克" },
    { label: "净含量", value: "450g/罐" },
    { label: "产品类型", value: "固体饮料（普通食品）" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、麦芽糖醇、大豆肽、小麦蛋白、豌豆蛋白、豌豆肽、透明质酸钠、二氧化硅、瓜尔胶、阿拉伯胶",
    },
    {
      label: "营养成分",
      value:
        "每份（15 克）：能量 230kJ、蛋白质 8.0g、脂肪 0.6g、碳水化合物 4.2g、钠 150mg、胆固醇 0mg",
    },
    {
      label: "使用方法",
      value: "每日 1 次，每次两勺（约 15 克），用 200 毫升温水调匀后饮用",
    },
    {
      label: "保存方法",
      value: "置于阴凉干燥处，开罐后盖紧罐盖；具体以包装标示为准",
    },
    { label: "保质期", value: "24 个月" },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    { label: "官方定价", value: "¥468.00" },
  ],
  usage:
    "每日 1 次，每次两勺（约 15 克），加入 200 毫升温水调匀后饮用；也可加入牛奶、果汁及谷物、蔬菜等配合食用。罐内附勺，勺面半月型平台可刮平，便于控制每勺分量。",
  storage:
    "置于阴凉干燥处，开罐后请盖紧罐盖，避免受潮；生产日期和保质期至见罐底。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备疾病预防或治疗作用。对大豆、小麦等成分过敏者不宜食用；请按包装标示食用，并置于儿童触及不到的地方。",
  suitableFor:
    "希望在日常饮食中补充蛋白质的成年人，如早餐时间紧张、运动后需要补充，或日常蛋白摄入不足者。",
  notSuitableFor:
    "对大豆、小麦等本品成分过敏者不宜食用；婴幼儿不宜以本品替代母乳或配方食品，特殊医学状况人群请先咨询专业人士。",
  skus: [
    {
      id: "amway-product-40968-450g",
      name: "450g/罐",
      subtitle: "固体饮料 · 每日两勺",
      priceCny: 468,
      netContentText: "450g/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40968",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

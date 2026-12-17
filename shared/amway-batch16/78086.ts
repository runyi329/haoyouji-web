import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_78086_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/78086";

export const amwayProduct78086: AmwayProduct = {
  key: "amway-product-78086",
  skuCode: "78086",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "骨关节健康",
  name: "纽崔莱健络精华",
  shortName: "纽崔莱健络精华",
  subtitle: "焕新包装，每日补充",
  description:
    "以盐酸葡萄糖胺为核心，配合乳香粉、菠萝蛋白酶及针叶樱桃浓缩素，装于胶囊中。成人建议每日食用两次、每次两粒，宜随饭餐进食；每日食用分量可提供 1500mg 葡萄糖胺。",
  priceCny: 239,
  officialPriceCny: 239,
  salesText: "已售 35060",
  collectionCount: 10709,
  badges: ["焕新包装", "盐酸葡萄糖胺", "每日 1500mg"],
  galleryMode: "poster",
  theme: {
    forest: "#365f32",
    forestDeep: "#244522",
    green: "#609340",
    greenSoft: "#edf4e4",
    heroBg: "#f8fbf3",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_78086_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_78086_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_78086_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_78086_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "盐酸葡萄糖胺，搭配植萃成分",
    description:
      "以盐酸葡萄糖胺为核心，配合乳香粉、菠萝蛋白酶及针叶樱桃浓缩素，为日常营养补充提供清晰配方。",
  },
  highlights: [
    {
      icon: "flask",
      title: "盐酸葡萄糖胺配方",
      description:
        "成人每日食用两次、每次两粒，宜随饭餐进食；每日食用分量可提供 1500mg 葡萄糖胺。",
    },
    {
      icon: "leaf",
      title: "多种成分配合",
      description:
        "配方配合乳香粉、菠萝蛋白酶及针叶樱桃浓缩素，按包装标示食用，用于成人日常营养补充。",
    },
    {
      icon: "package",
      title: "焕新包装，新老包装随机发货",
      description:
        "官方详情图展示新老包装；每瓶 120 粒。实际收到的包装版本以商品页发货说明及实物标示为准。",
    },
  ],
  story: {
    kicker: "A DAILY SUPPLEMENT",
    title: "把营养补充，放进每日餐饭",
    description:
      "成人每日食用两次，每次两粒，宜随饭餐进食。日常补充不必复杂，把每次用量记录在日常安排里。",
    note: "健络精华以盐酸葡萄糖胺为核心，配合乳香粉、菠萝蛋白酶及针叶樱桃浓缩素。每瓶 120 粒，官方建议每日食用两次、每次两粒；具体食用安排请按包装标示执行。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "用量、配方与规格",
    unit: "每 2 粒",
    note: "信息整理自官方详情图的产品信息与营养资料；每食用分量 2 粒，净重 1.390 克，完整配料及标签以到货包装为准。",
    items: [
      { label: "盐酸葡萄糖胺", value: "750mg", note: "每 2 粒食用分量" },
      { label: "每日食用分量", value: "4 粒", note: "每日两次，每次两粒" },
      { label: "每日葡萄糖胺", value: "1500mg", note: "两份食用分量合计" },
      { label: "配合成分", value: "乳香粉、菠萝蛋白酶、针叶樱桃浓缩素", note: "官方核心配方说明" },
      { label: "每瓶规格", value: "120 粒 / 瓶", note: "官方标注共 60 份食用分量" },
      { label: "原产地", value: "美国", note: "官方产品信息标示" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "请先确认建议用量、过敏原信息与保存要求；本品为安利海外购商品，新老包装随机发货。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "DAILY NUTRITION",
    title: "每日补充，从清晰的用量开始。",
    description:
      "成人每日食用两次、每次两粒，宜随饭餐进食；储存时旋紧瓶盖，留意瓶身标示。",
  },
  specs: [
    { label: "商品编号", value: "78086" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱健络精华" },
    { label: "净含量", value: "120粒/瓶" },
    { label: "产品类型", value: "营养补充产品（胶囊）" },
    {
      label: "核心配方",
      value: "盐酸葡萄糖胺、乳香粉、菠萝蛋白酶及针叶樱桃浓缩素；完整配料以包装标示为准",
    },
    {
      label: "营养标示",
      value: "每 2 粒含盐酸葡萄糖胺 750mg；每日食用分量可提供 1500mg 葡萄糖胺",
    },
    { label: "食用分量", value: "2 粒，净重 1.390 克；每瓶共 60 份食用分量" },
    { label: "使用方法", value: "成人每日食用两次，每次两粒，宜随饭餐进食" },
    {
      label: "保存方法",
      value: "旋紧瓶盖，置于 30℃ 以下的阴凉干燥处，并放在儿童触及不到的地方",
    },
    { label: "过敏原信息", value: "含有麸质之谷类制品、牛奶、甲壳类动物、坚果及大豆制品" },
    { label: "原产地", value: "美国" },
    { label: "包装说明", value: "新包装焕新上市，新老包装随机发货" },
    { label: "最佳食用日期", value: "请参照瓶底标示" },
    { label: "官方定价", value: "¥239.00" },
  ],
  usage:
    "成人每日食用两次，每次两粒，宜随饭餐进食。请按瓶身及中文电子标签标示食用。",
  storage:
    "旋紧瓶盖，存放于 30℃ 以下的阴凉干燥处，并放在儿童触及不到的地方。最佳食用日期请参照瓶底标示。",
  warning:
    "本品含有麸质之谷类制品、牛奶、甲壳类动物、坚果及大豆制品，对相关成分过敏者不应食用。请旋紧瓶盖，置于 30℃ 以下的阴凉干燥处，并放在儿童触及不到的地方。本品为安利海外购商品，新老包装随机发货。",
  suitableFor: "按包装标示，适用于成人日常营养补充。",
  notSuitableFor:
    "对本品所含成分过敏者不应食用。儿童、孕妇、哺乳期女性及其他特殊人群的食用条件以包装及中文电子标签标示为准。",
  skus: [
    {
      id: "amway-product-78086-120",
      name: "120粒/瓶",
      subtitle: "每日两次，每次两粒 · 宜随饭餐进食",
      priceCny: 239,
      netContentText: "120粒/瓶",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=78086",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

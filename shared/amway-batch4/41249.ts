import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41249_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41249";

export const amwayPhytoMix41249: AmwayProduct = {
  key: "amway-phyto-mix-41249",
  skuCode: "41249",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱每日臻果蔬植物营养饮品",
  shortName: "每日臻果蔬",
  subtitle: "每日臻果蔬，鲜活营养力",
  description:
    "甄选接骨木莓、血橙、刺梨 3 种水果，搭配芦笋、朝鲜蓟、马齿苋 3 种蔬菜，以高倍浓缩的植物提取物制成莓果口味固体饮料。每盒 30 条独立条包，每条 5 克，用 150–200 毫升温水冲泡即可。",
  priceCny: 299,
  officialPriceCny: 299,
  salesText: "已售 1.2 万",
  collectionCount: 3193,
  badges: ["3 果 3 蔬", "高倍浓缩", "条包便携"],
  galleryMode: "poster",
  theme: {
    forest: "#4a2340",
    forestDeep: "#2c1226",
    green: "#a04472",
    greenSoft: "#f7edf2",
    heroBg: "#fdf7fa",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41249_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41249_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41249_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41249_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "3 果 3 蔬，一杯鲜活",
    description:
      "六种植物提取物，浓缩进一条 5 克的条包；温水一冲，就是每天的一杯果蔬。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "甄选 3 果 3 蔬",
      description:
        "接骨木莓、血橙、刺梨，搭配芦笋、朝鲜蓟、马齿苋，六种植物的提取物复配成一条。",
    },
    {
      icon: "flask",
      title: "植萃高倍浓缩",
      description:
        "按鲜原料计算，接骨木莓提取比例约 70:1、芦笋约 50:1、刺梨约 40:1、朝鲜蓟约 30:1、马齿苋约 30:1、血橙约 12:1。",
    },
    {
      icon: "package",
      title: "条包随身，冲泡即饮",
      description:
        "每条 5 克，每包用 150–200 毫升温水冲泡；莓果口味，酸甜可口，也可搭配蛋白粉、纤维粉、益生菌。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把果蔬，装进口袋",
    description:
      "早晨出门前撕开一条，倒进杯子，150–200 毫升温水冲开；也可以带去办公室，午后随时冲一杯。",
    note: "果蔬要吃够，难在每天都坚持。每日臻果蔬把六种植物的提取物做成一条 5 克的条包，让补充植物营养素这件事，变得像喝水一样顺手。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & NUTRITION",
    title: "配方与营养",
    unit: "每 100 克",
    note: "数据整理自官方产品信息页的营养成分表；每条 5 克，具体以实际包装标示为准。",
    items: [
      { label: "能量", value: "569 kJ", note: "NRV 7%，每 100 克" },
      { label: "蛋白质", value: "0.6 g", note: "NRV 1%，每 100 克" },
      { label: "脂肪", value: "0 g", note: "NRV 0%，每 100 克" },
      { label: "碳水化合物", value: "56.4 g", note: "NRV 19%，每 100 克" },
      { label: "钠", value: "20 mg", note: "NRV 1%，每 100 克" },
      { label: "植物提取物", value: "6 种", note: "3 果 3 蔬复配" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、贮存条件与注意事项，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY FRUIT & VEG RITUAL",
    title: "每天一条，把果蔬喝进日常。",
    description: "从早餐的一杯开始，让植物营养成为顺手的一件事。",
  },
  specs: [
    { label: "商品编号", value: "41249" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱每日臻果蔬植物营养饮品" },
    { label: "净含量", value: "5g/包 × 30 包" },
    { label: "产品类型", value: "果蔬固体饮料" },
    {
      label: "配料",
      value:
        "赤藓糖醇、抗性糊精、刺梨提取粉、接骨木莓提取粉、血橙果汁粉、食品用香精、马齿苋提取粉、朝鲜蓟提取粉、芦笋提取粉、甜菊糖苷、柠檬酸",
    },
    {
      label: "营养成分",
      value:
        "每 100 克：能量 569kJ、蛋白质 0.6g、脂肪 0g、碳水化合物 56.4g、钠 20mg",
    },
    {
      label: "食用方法",
      value: "每天 1–2 包，每包用 150–200 毫升温水冲泡饮用",
    },
    {
      label: "保存方法",
      value: "贮存于 30℃ 以下阴凉干燥处；每包开封后请立即食用",
    },
    { label: "保质期", value: "15 个月" },
    { label: "执行标准", value: "Q/JTXN 1203S" },
    { label: "食品生产许可证编号", value: "SC10642120000028" },
    {
      label: "生产企业",
      value: "捷通（咸宁）食品科技有限公司（安利（中国）日用品有限公司全资子公司）",
    },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "注意事项", value: "请放置于儿童触及不到的地方" },
    { label: "官方定价", value: "¥299.00" },
  ],
  usage:
    "每天 1–2 包。每包倒入杯中，加 150–200 毫升温水冲泡饮用；也可以搭配蛋白粉、纤维粉、益生菌等混合饮用。",
  storage:
    "贮存于 30℃ 以下阴凉干燥处，避免阳光直射。每包开封后请立即食用，取用后及时盖好外盒。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备疾病预防或治疗功能。请放置于儿童触及不到的地方；如处于特殊身体状况，建议食用前咨询专业医生意见。",
  suitableFor:
    "希望在日常饮食之外补充植物营养素的成年人，适合早餐、办公间隙或外出时冲泡。",
  notSuitableFor:
    "官方产品资料未列明具体不适宜人群，称适用于大多数人群；如处于特殊身体状况，建议食用前咨询专业医生意见。",
  skus: [
    {
      id: "amway-phyto-mix-41249-5g-30",
      name: "5g × 30 包",
      subtitle: "果蔬固体饮料 · 莓果口味条包",
      priceCny: 299,
      netContentText: "5g/包 × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41249",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

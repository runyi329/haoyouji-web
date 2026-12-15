import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_20475_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/20475";

export const amwayLicoriceVC20475: AmwayProduct = {
  key: "amway-licorice-vc-20475",
  skuCode: "20475",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱甘草姜黄维生素C饮品",
  shortName: "甘草姜黄维C饮",
  subtitle: "维C邂逅草本，每日好活力",
  description:
    "以针叶樱桃提取物、甘草提取物与姜黄三种植物成分为基底，每条提供 100mg 源自针叶樱桃的天然维生素 C。独立条包，每包加 100–150 毫升常温水搅匀即可，忙碌日常也能随手冲一杯。",
  priceCny: 259,
  officialPriceCny: 259,
  salesText: "已售 2.7 万",
  collectionCount: 8536,
  badges: ["3重守护", "天然维C", "独立条包"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5a33",
    forestDeep: "#1c3a20",
    green: "#4c8b3a",
    greenSoft: "#f2ecd9",
    heroBg: "#fbf8ee",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_20475_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_20475_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_20475_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_20475_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY TRIPLE PROTECTOR",
    title: "三重植物力，冲进一杯里",
    description:
      "针叶樱桃的天然维生素 C，遇上甘草与姜黄，三种植萃成分装进一条随身包。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "针叶樱桃维C",
      description:
        "每条提供 100mg 源自针叶樱桃的天然维生素 C；维生素 C 有抗氧化作用。",
    },
    {
      icon: "flask",
      title: "甘草提取",
      description:
        "甘草以传统煎煮工艺与标准化提取相结合，保留活性成分；提取物添加量 5.4%。",
    },
    {
      icon: "sparkles",
      title: "姜黄微胶囊",
      description:
        "姜黄采用高稳态微胶囊技术，也是饮品中的天然色素；添加量 0.6%。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把一杯植物饮品，放进忙碌日常",
    description:
      "撕开一条，倒进 100–150 毫升常温水，搅一搅就是一杯橙香饮品；早餐旁、下午茶、出门前都能随手冲。",
    note: "甘草姜黄维生素 C 饮品把针叶樱桃、甘草、姜黄三种植物成分做成独立条包，配以橙味与酸橙味香精，入口是清爽果香；每天 1–2 包，冲调不费事。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "营养成分",
    unit: "每 100g",
    note: "数据整理自官方营养成分表；每包约 5g，折合维生素 C 约 100mg，实际以包装标示为准。",
    items: [
      { label: "能量", value: "600 kJ", note: "每 100g，NRV 7%" },
      { label: "蛋白质", value: "0.6 g", note: "每 100g，NRV 1%" },
      { label: "脂肪", value: "1.0 g", note: "每 100g，NRV 2%" },
      { label: "碳水化合物", value: "95.5 g", note: "每 100g，NRV 32%" },
      { label: "钠", value: "110 mg", note: "每 100g，NRV 6%" },
      { label: "维生素C", value: "2000 mg", note: "每 100g，NRV 2000%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "冲调水量、贮存条件与不适宜人群，建议先确认再下单。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁不适合",
  },
  closing: {
    kicker: "A BRIGHTER EVERYDAY",
    title: "每天一条，给日常添一点植物力。",
    description: "常温水一冲，橙香先到；忙碌的间隙，也能有一杯从容。",
  },
  specs: [
    { label: "商品编号", value: "20475" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱®甘草姜黄维生素C饮品" },
    { label: "净含量", value: "150克（30包）" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "赤藓糖醇、麦芽糊精、针叶樱桃提取物（添加量7.65%）、甘草提取物（添加量5.4%）、姜黄（添加量0.6%）、维生素C、柠檬酸、甜菊糖苷、食品用香精（橙味、酸橙味）",
    },
    {
      label: "每包规格",
      value: "约5克（按150克30包折算），每条提供维生素C 100mg",
    },
    {
      label: "使用方法",
      value: "每天1–2包，每包加100–150毫升常温水，充分搅拌后饮用",
    },
    {
      label: "保存方法",
      value: "冷藏或30°C以下阴凉干燥处贮存；每包开封后请立即食用",
    },
    { label: "保质期", value: "18个月" },
    {
      label: "注意事项",
      value: "三岁以下婴幼儿、孕妇及哺乳期妇女不宜食用；请置于儿童触及不到的地方",
    },
    { label: "执行标准", value: "Q/ALZG 0234S" },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    { label: "生产企业", value: "安利（中国）日用品有限公司" },
    { label: "产地", value: "广东省广州市" },
    { label: "官方定价", value: "¥259.00" },
  ],
  usage:
    "每天 1–2 包。每包加入 100–150 毫升常温水，充分搅拌后饮用；独立条包便于随身携带，开包后请立即冲调。",
  storage:
    "冷藏或 30°C 以下阴凉干燥处贮存；每包开封后请立即食用，避免受潮。",
  warning:
    "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。三岁以下婴幼儿、孕妇及哺乳期妇女不宜食用；请置于儿童触及不到的地方，并按包装标示食用。",
  suitableFor:
    "工作忙碌、三餐外卖蔬果摄入不足的成年人，以及希望以冲调饮品补充维生素 C 的人群。",
  notSuitableFor: "三岁以下婴幼儿、孕妇及哺乳期妇女不宜食用。",
  skus: [
    {
      id: "amway-licorice-vc-20475-150g-30",
      name: "150克（30包）",
      subtitle: "固体饮料 · 独立条包",
      priceCny: 259,
      netContentText: "150克（30包）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=20475",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

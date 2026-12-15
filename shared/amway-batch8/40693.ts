import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40693_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40693";

export const amwayProduct40693: AmwayProduct = {
  key: "amway-product-40693",
  skuCode: "40693",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤植物营养蛋白代餐奶昔（芝士草莓味）",
  shortName: "乐纤草莓奶昔",
  subtitle: "芝士草莓，一瓶 132 千卡",
  description:
    "小纤瓶里装 45g 粉末：大豆分离蛋白提供每瓶 12.2g 蛋白质，抗性糊精与燕麦纤维组成 6.8g 双重膳食纤维，另配 7 种维生素与 4 种矿物质，一瓶热量约 132 千卡。开瓶前摇匀、注入常温水再横摇，香浓芝士与清新草莓化在一瓶里，适合早餐之外想吃得均衡又控量的时刻。",
  priceCny: 159,
  officialPriceCny: 159,
  salesText: "已售 492",
  collectionCount: 3535,
  badges: ["低GI低GL", "15种营养", "0合成香料"],
  galleryMode: "poster",
  theme: {
    forest: "#2e4f33",
    forestDeep: "#1d3521",
    green: "#b8435f",
    greenSoft: "#fbe9ee",
    heroBg: "#fdf5f1",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40693_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40693_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40693_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40693_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "45 克粉末，15 种营养",
    description:
      "12.2g 植物蛋白、6.8g 双重膳食纤维，加上 7 种维生素与 4 种矿物质；芝士草莓味，一瓶约 132 千卡。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "每瓶 12.2g 植物蛋白",
      description:
        "以非转基因大豆分离蛋白为主，每瓶 45g 提供 12.2g 蛋白质，约占营养素参考值的 20%。",
    },
    {
      icon: "sparkles",
      title: "芝士草莓，一瓶约 132 千卡",
      description:
        "香浓芝士遇上清新草莓；每瓶能量 551kJ，官方标注约合 132 千卡，热量比一个苹果还低一些。",
    },
    {
      icon: "shield",
      title: "低负担配方",
      description:
        "0 合成香料、0 合成色素、0 防腐剂；符合中国营养学会发布的《代餐食品》团体标准，并取得 CTI 低 GI、低 GL 认证。",
    },
  ],
  story: {
    kicker: "A SHAKE BEFORE YOU GO",
    title: "摇一摇，芝士草莓就化开了",
    description:
      "下午三点，从抽屉里摸出一小瓶。开瓶前先摇匀粉末，注入常温水，拧紧瓶盖横着摇几下；粉末化开，芝士的香浓和草莓的清甜就在瓶里散开。",
    note: "一瓶 45g，冲好后约 132 千卡，蛋白质、膳食纤维和 11 种维生素矿物质都在里面。它被设计成早餐之外的一餐替代选择：忙起来没空好好吃饭时，至少先把这一瓶摇匀喝掉。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "一瓶 45 克的营养明细",
    unit: "每瓶（45g）",
    note: "数据整理自官方营养成分表（芝士草莓味），NRV% 为营养素参考值百分比；钠 360mg、钙 177mg、铁 6.2mg、锌 3.87mg，具体以包装标示为准。",
    items: [
      { label: "蛋白质", value: "12.2g", note: "NRV 20%，来自大豆分离蛋白" },
      { label: "膳食纤维", value: "6.8g", note: "NRV 27%，抗性糊精与燕麦纤维" },
      { label: "能量", value: "551kJ", note: "NRV 7%，官方标注约 132 千卡" },
      { label: "维生素", value: "7 种", note: "A、B1、B2、C、E、叶酸、泛酸" },
      { label: "矿物质", value: "4 种", note: "钙、铁、锌、钠" },
      { label: "每盒规格", value: "6 瓶", note: "芝士草莓味，每瓶 45g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "固体饮料装在小纤瓶里：怎么冲、怎么存、谁要注意，下单前请先看一眼。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHTER MEAL",
    title: "忙的时候，也别随便对付一餐。",
    description:
      "一盒 6 瓶，芝士草莓一个口味；摇匀、注水、再摇一摇，把这一餐交给小纤瓶。",
  },
  specs: [
    { label: "商品编号", value: "40693" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤植物营养蛋白代餐奶昔（芝士草莓味）" },
    { label: "净含量", value: "270克（45克×6瓶）" },
    { label: "产品类型", value: "固体饮料（代餐奶昔·部分代餐）" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（含磷脂）、麦芽糊精、抗性糊精、赤藓糖醇、食品用香精、矿物质预混物（麦芽糊精、碳酸钙、硫酸锌、富马酸亚铁）、维生素预混物（L-抗坏血酸、dl-α-醋酸生育酚、麦芽糊精、醋酸维生素A、D-泛酸钙、叶酸、硝酸硫胺素、核黄素）、混合果粉、姜黄、燕麦纤维、瓜尔胶、黄原胶",
    },
    {
      label: "每瓶营养",
      value: "蛋白质 12.2g、膳食纤维 6.8g、能量 551kJ（约 132 千卡）",
    },
    {
      label: "使用方法",
      value:
        "开瓶前先摇匀粉末，注入温水或常温水，横摇或倒摇至溶解；开盖后建议在 1 小时内饮用完",
    },
    { label: "保质期", value: "12 个月" },
    {
      label: "保存方法",
      value: "置于阴凉干燥处，避免阳光直射；具体以包装标示为准",
    },
    {
      label: "口味与包装",
      value: "芝士草莓味，单盒六瓶装；同系列另有香蕉牛油果味、芒果桃桃味",
    },
    { label: "官方定价", value: "¥159.00" },
  ],
  usage:
    "每次 1 瓶。开瓶前先摇匀瓶内粉末，注入温水或常温水，拧紧瓶盖后横着或倒着摇匀，待粉末充分溶解后饮用；开盖后建议在 1 小时内饮用完。",
  storage:
    "置于阴凉干燥处，避免阳光直射；具体保存条件以包装标示为准。",
  warning:
    "本品是普通食品，不是特殊医学用途配方食品、婴幼儿配方食品或保健食品，也不具备保健功能或疾病预防、治疗作用。配料含大豆分离蛋白，对大豆过敏者请勿食用；开盖后建议在 1 小时内喝完。孕期、哺乳期女性、慢性疾病患者或正在接受饮食治疗者，食用前请先咨询医生或营养师；不适宜人群以包装标示为准。",
  suitableFor:
    "希望在早餐之外用一瓶解决一餐、又不想摄入太多热量的成年人；运动后或加班时想垫一垫，也可以随身带一瓶。",
  notSuitableFor:
    "婴幼儿及对大豆过敏者不宜食用；孕期、哺乳期女性、慢性疾病患者或正在接受饮食治疗者，食用前请咨询医生或营养师。",
  skus: [
    {
      id: "amway-40693-6",
      name: "270克（45克×6瓶）",
      subtitle: "固体饮料 · 芝士草莓味 6 瓶",
      priceCny: 159,
      netContentText: "270克（45克×6瓶）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40693",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

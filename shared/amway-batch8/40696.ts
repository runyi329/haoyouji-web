import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40696_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40696";

export const amwayProduct40696: AmwayProduct = {
  key: "amway-product-40696",
  skuCode: "40696",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤®植物营养蛋白代餐奶昔",
  shortName: "乐纤代餐奶昔",
  subtitle: "三种果味，一瓶 132 千卡",
  description:
    "以小纤瓶装 45g 粉末：大豆分离蛋白提供每瓶 12.2g 蛋白质，抗性糊精与燕麦纤维组成 6.8g 双重膳食纤维，另有 7 种维生素、4 种矿物质，一瓶热量约 132 千卡。一盒 6 瓶，芒果桃桃、香蕉牛油果、芝士草莓三种口味各 2 瓶，开瓶前摇匀粉末、注入常温水再横摇即可。",
  priceCny: 159,
  officialPriceCny: 159,
  salesText: "已售 2,718",
  collectionCount: 30,
  badges: ["低GI低GL", "15种营养", "0合成香料"],
  galleryMode: "poster",
  theme: {
    forest: "#2c6a3a",
    forestDeep: "#193f22",
    green: "#86b23f",
    greenSoft: "#eef4e2",
    heroBg: "#f5faf2",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_40696_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_40696_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40696_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40696_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "一小瓶，装下 15 种营养",
    description:
      "12.2g 植物蛋白、6.8g 双重膳食纤维，加上 7 种维生素与 4 种矿物质；一瓶约 132 千卡，比一个苹果的热量还低一些。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "每瓶 12.2g 植物蛋白",
      description:
        "以大豆分离蛋白为主，每瓶 45g 提供 12.2g 蛋白质，约占营养素参考值的 20%。",
    },
    {
      icon: "sparkles",
      title: "15 种营养，一瓶约 132 千卡",
      description:
        "纯植物蛋白、双重膳食纤维、7 种维生素与 4 种矿物质；每瓶能量 551kJ，官方标注约合 132 千卡。",
    },
    {
      icon: "shield",
      title: "低负担配方",
      description:
        "0 合成香料、0 合成色素、0 防腐剂；符合《代餐食品》团体标准，并取得 CTI 低 GI、低 GL 认证。",
    },
  ],
  story: {
    kicker: "A BOTTLE, A MEAL",
    title: "拧开瓶盖，摇一摇就是一顿",
    description:
      "早上赶地铁，包里塞一瓶；午休后嘴馋，抽屉里摸一瓶。开瓶前先摇匀瓶内粉末，注入常温水，拧紧盖子横着或倒着摇几下，等粉末化开再慢慢喝。",
    note: "小纤瓶把一餐的营养装进 45g 粉末：12.2g 植物蛋白、6.8g 膳食纤维、7 种维生素和 4 种矿物质，热量约 132 千卡。它面向希望吃得均衡、又想控制热量的人；代餐是日常饮食的一部分，不能替代正常饮食结构，也不代替特殊医学用途配方食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "每瓶 45g 的营养账",
    unit: "每瓶（45g）",
    note: "数据整理自官方营养成分表（芒果桃桃味）；芝士草莓味钠为 360mg，其余数值一致。NRV% 为营养素参考值百分比。",
    items: [
      { label: "蛋白质", value: "12.2g", note: "NRV 20%" },
      { label: "膳食纤维", value: "6.8g", note: "NRV 27%" },
      { label: "能量", value: "551kJ", note: "NRV 7%，官方标注约 132 千卡" },
      { label: "维生素", value: "7 种", note: "A、B1、B2、C、E、叶酸、泛酸" },
      { label: "矿物质", value: "4 种", note: "钙、铁、锌、钠" },
      { label: "每盒规格", value: "6 瓶", note: "3 种口味各 2 瓶，每瓶 45g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款按《代餐食品》团体标准设计的固体饮料：怎么冲、怎么存、谁要注意，下单前请先确认。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "BALANCE, ONE BOTTLE AT A TIME",
    title: "吃得刚刚好，才走得远。",
    description:
      "一盒 6 瓶，三种口味轮着喝；摇匀、注水、再摇一摇，把一餐交给这一小瓶。",
  },
  specs: [
    { label: "商品编号", value: "40696" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤®植物营养蛋白代餐奶昔" },
    {
      label: "净含量",
      value:
        "270g/盒（45g×6 瓶：芝士草莓味 45g×2、芒果桃桃味 45g×2、香蕉牛油果味 45g×2）",
    },
    { label: "产品类型", value: "固体饮料（代餐食品）" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（含磷脂）、麦芽糊精、抗性糊精、赤藓糖醇、食品用香精、矿物质预混物（麦芽糊精、碳酸钙、硫酸锌、富马酸亚铁）、维生素预混物（L-抗坏血酸、dl-α-醋酸生育酚、麦芽糊精、醋酸维生素A、D-泛酸钙、叶酸、硝酸硫胺素、核黄素）、混合果粉、姜黄、燕麦纤维、瓜尔胶、黄原胶",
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
    { label: "官方定价", value: "¥159.00" },
  ],
  usage:
    "每次 1 瓶。开瓶前先摇匀瓶内粉末，注入温水或常温水，拧紧瓶盖后横着或倒着摇匀，待粉末充分溶解后饮用；开盖后建议在 1 小时内饮用完。",
  storage:
    "置于阴凉干燥处，避免阳光直射；具体保存条件以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防、治疗作用。配料含大豆分离蛋白，对大豆过敏者请勿食用。开盖后建议在 1 小时内饮用完。孕期、哺乳期女性、慢性疾病患者或正在接受饮食治疗者，食用前请咨询医生或营养师；不适宜人群以包装标示为准。",
  suitableFor:
    "希望在早餐之外补充一餐、运动后或加班时想吃点营养又控制热量的成年人。",
  notSuitableFor:
    "婴幼儿及对大豆过敏者不宜食用；孕期、哺乳期女性、慢性疾病患者或正在接受饮食治疗者，食用前请咨询医生或营养师。",
  skus: [
    {
      id: "amway-40696-6",
      name: "6 瓶混合装",
      subtitle: "45g×6 · 三种口味各 2 瓶",
      priceCny: 159,
      netContentText: "270g/盒（45g×6）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40696",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

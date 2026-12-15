import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40875_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40875";

export const amwayHanbenMen40875: AmwayProduct = {
  key: "amway-hanben-men-40875",
  skuCode: "40875",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "充沛精力",
  name: "纽崔莱汉本萃葆原饮品30条装",
  shortName: "汉本萃葆原",
  subtitle: "一撕即饮，轻养精气神",
  description:
    "以黄精、覆盆子、黑果枸杞、桑葚、人参、肉桂与杜仲雄花配伍，灵感来源于经典汉方《保元汤》，并添加葡萄糖酸锌。每条 10g 独立包装，开袋直接食用，30 条装适合放在办公室或随身携带。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "已售 9,348",
  collectionCount: 2742,
  badges: ["道地本草", "科学配方", "一撕即饮"],
  galleryMode: "poster",
  theme: {
    forest: "#4a3320",
    forestDeep: "#2e2013",
    green: "#a8753c",
    greenSoft: "#f4ead9",
    heroBg: "#faf6ee",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40875_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40875_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40875_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40875_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY HANBEN",
    title: "根基扎得稳，底气自然足",
    description:
      "以经典汉方《保元汤》为灵感，把道地本草与葡萄糖酸锌装进一条 10g 的独立包装里。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "道地本草",
      description:
        "人参取自长白山核心产区，肉桂源自广东罗定；黄精原料获中国有机产品认证。",
    },
    {
      icon: "flask",
      title: "科学配方",
      description:
        "灵感来源于经典汉方《保元汤》，黄精、覆盆子、黑果枸杞、桑葚、人参、肉桂与杜仲雄花按比例配伍，并添加葡萄糖酸锌。",
    },
    {
      icon: "package",
      title: "一撕即饮",
      description:
        "每条 10g 独立包装，开袋直接食用，不用冲泡；30 条装，通勤包和办公桌抽屉都放得下。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把汉方，装进一条随身饮",
    description:
      "早晨出门前撕开一条，午后需要提一提状态时再来一条；10g 的小条包不占地方，也不需要杯子和热水。",
    note: "葆原饮品沿用汉本萃的食养思路，以《保元汤》为配方灵感，选取长白山人参、罗定肉桂与有机黄精等本草原料，经科学配比与萃取浓缩，做成开袋即饮的日常饮品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "营养成分",
    unit: "每 100g",
    note: "数据整理自官方包装营养成分表；每条 10g，约含能量 63kJ、锌 0.18mg，具体以实际包装标示为准。",
    items: [
      { label: "能量", value: "631 kJ", note: "NRV 8%" },
      { label: "蛋白质", value: "0 g", note: "NRV 0%" },
      { label: "碳水化合物", value: "37.1 g", note: "NRV 12%" },
      { label: "糖", value: "6.6 g", note: "每 100g" },
      { label: "钠", value: "17 mg", note: "NRV 1%" },
      { label: "锌", value: "1.76 mg", note: "NRV 16%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、贮存条件和不适宜人群，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁不适合",
  },
  closing: {
    kicker: "A STEADIER EVERYDAY",
    title: "根基稳一点，底气足一点。",
    description: "从每天一条开始，把补养精气神做成一件随手就能完成的小事。",
  },
  specs: [
    { label: "商品编号", value: "40875" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃葆原饮品30条装" },
    { label: "净含量", value: "10g/包 × 30 包（共 300g）" },
    { label: "产品类型", value: "植物饮料" },
    {
      label: "配料",
      value:
        "水、抗性糊精、草本植物浓缩液（水、黄精、覆盆子、黑果枸杞、桑葚、人参（人工种植）、肉桂）（添加量约 14.1%）、杜仲雄花浓缩液（水、杜仲雄花）（添加量约 3.8%）、番茄红、葡萄糖酸锌、蜂蜜、黑糖粉、甜菊糖苷、结晶果糖、柠檬酸、食用香精",
    },
    {
      label: "营养成分",
      value:
        "每 100g：能量 631kJ、蛋白质 0g、脂肪 0g、碳水化合物 37.1g、糖 6.6g、钠 17mg、锌 1.76mg",
    },
    { label: "食用方法", value: "开袋直接食用，无需冲泡" },
    { label: "保存方法", value: "阴凉干燥处保存，每包开封后立即食用" },
    { label: "保质期", value: "18 个月" },
    { label: "不适宜人群", value: "孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "执行标准", value: "Q/JTXN 0405S" },
    { label: "官方定价", value: "¥368.00" },
  ],
  usage:
    "开袋直接食用，无需冲泡；每日食用量以包装标示为准。人参每日食用量不超过 3g，本品每包添加人参折合约 148mg；杜仲雄花每日食用量不超过 6g，本品每包添加杜仲雄花折合约 238mg。",
  storage:
    "置于阴凉干燥处保存。每包开封后请立即食用；出现少量沉淀属自然现象，摇匀后饮用即可。如遇包装破损或胀包，请勿饮用。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具有疾病治疗、预防或保健功能。请放置于儿童触及不到的地方。孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用。",
  suitableFor:
    "希望以开袋即饮的方式日常补充本草饮品的成年人；根据产品配方组成，更适合对补养精气神有需求的人群。",
  notSuitableFor: "孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用；对本品任一配料过敏者慎用。",
  skus: [
    {
      id: "amway-hanben-men-40875-30pack",
      name: "10g × 30 包",
      subtitle: "植物饮料 · 独立条包",
      priceCny: 368,
      netContentText: "10g/包 × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40875",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

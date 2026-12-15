import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40871_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40871";

export const amwayHanbenWomen40871: AmwayProduct = {
  key: "amway-hanben-women-40871",
  skuCode: "40871",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱汉本萃活妍饮品30条装",
  shortName: "汉本萃活妍",
  subtitle: "四草两花，一撕即饮",
  description:
    "以重瓣红玫瑰、丹凤牡丹花、黄精、玉竹、枸杞子与人参（人工种植）组成草本植物浓缩液，添加量约 16.65%，再配以黑糖粉、结晶果糖与蜂蜜调味。每包 10g、一盒 30 包，开袋直接饮用，口感醇厚温润，适合随身携带。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "已售 9,156",
  collectionCount: 3237,
  badges: ["四草两花", "道地本草", "10g×30包"],
  galleryMode: "poster",
  theme: {
    forest: "#8c3b4e",
    forestDeep: "#5b2233",
    green: "#c08a55",
    greenSoft: "#f8e9ec",
    heroBg: "#fdf6f4",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40871_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40871_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40871_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40871_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY HANBEN CUI",
    title: "四草两花，一撕即饮",
    description:
      "以传统食养汉方为灵感，六味本草浓缩于一包，开袋直接饮用，随身携带不占地方。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "四草两花配伍",
      description:
        "重瓣红玫瑰、丹凤牡丹花、黄精、玉竹、枸杞子与人参（人工种植）六味本草，组成草本植物浓缩液，添加量约 16.65%。",
    },
    {
      icon: "flask",
      title: "道地本草原料",
      description:
        "选用长白山人参、宁夏中宁枸杞与山东平阴重瓣玫瑰，按传统食养思路配伍，再经萃取浓缩制成。",
    },
    {
      icon: "package",
      title: "10g 独立条装",
      description:
        "每包 10g，一盒 30 包；开袋直接饮用，口感醇厚温润，在办公室、出差途中都能随手撕开一包。",
    },
  ],
  story: {
    kicker: "A HERBAL RITUAL",
    title: "把本草，装进随身的一包",
    description:
      "撕开一包，直接饮用；口感醇厚温润，在办公室、出差途中或饭后，都能随手补充一包。",
    note: "汉本萃活妍以重瓣红玫瑰、丹凤牡丹花、黄精、玉竹、枸杞子与人参（人工种植）组成草本植物浓缩液，搭配黑糖粉、结晶果糖与蜂蜜调味；10g 独立包装，一盒 30 包，适合作为日常食养饮品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & NUTRITION",
    title: "配方与营养",
    unit: "每 100g",
    note: "配料与营养成分整理自官方包装标示；每包 10g，单包数据可按比例换算，具体以实际包装标示为准。",
    items: [
      { label: "草本植物浓缩液", value: "约 16.65%", note: "配料表标示添加量" },
      { label: "人参（折合）", value: "约 0.3g/包", note: "以人参提取物折算" },
      { label: "规格", value: "10g × 30 包", note: "独立条装，开袋即饮" },
      { label: "能量", value: "675kJ", note: "每 100g，NRV 8%" },
      { label: "碳水化合物", value: "39.0g", note: "每 100g，NRV 13%" },
      { label: "糖", value: "9.3g", note: "每 100g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、贮存条件和不适宜人群，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A POCKET-SIZED HERBAL DRINK",
    title: "每天一包，随身轻养。",
    description: "从撕开包装的那一刻开始，让本草饮品成为日常里顺手的一件事。",
  },
  specs: [
    { label: "商品编号", value: "40871" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃活妍饮品30条装" },
    { label: "净含量", value: "10g/包 × 30包（300g）" },
    { label: "产品类型", value: "植物饮料" },
    {
      label: "配料",
      value:
        "水、抗性糊精、草本植物浓缩液（水、重瓣红玫瑰、丹凤牡丹花、黄精、玉竹、枸杞子、人参（人工种植））（添加量约16.65%）、黑糖粉、结晶果糖、人参（人工种植）提取物（人参（人工种植）提取物、麦芽糊精）、蜂蜜、甜菊糖苷、柠檬酸、食品用香精",
    },
    {
      label: "营养成分",
      value:
        "每100g：能量675kJ、蛋白质0.7g、脂肪0g、碳水化合物39.0g、糖9.3g、钠18mg",
    },
    { label: "使用方法", value: "开袋直接饮用；每日饮用包数以包装标示为准" },
    { label: "保存方法", value: "贮存于阴凉干燥处，每包开封后立即食用" },
    { label: "保质期", value: "18个月（生产日期和保质期至见包装盒底部）" },
    { label: "执行标准", value: "Q/JTXN 0401S" },
    { label: "食品生产许可证编号", value: "SC10642120000028" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "不适宜人群", value: "孕妇、哺乳期妇女及14周岁以下儿童不宜食用" },
    { label: "官方定价", value: "¥368.00" },
  ],
  usage:
    "开袋直接饮用，每包 10g；每日饮用包数以包装标示为准。本品含人参提取物，折合人参每包约 0.3g。",
  storage:
    "贮存于阴凉干燥处。每包开封后立即食用；沉淀物的产生属于自然现象；如遇包装破损或胀包，请勿饮用。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具有疾病治疗、预防或保健功能。请放置于儿童触及不到的地方。孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用。人参每日食用量不超过 3g，本品折合人参每包约 0.3g。",
  suitableFor:
    "除不适宜人群外的成年人，尤其是日常关注传统食养、希望以方便方式补充本草饮品的人群。",
  notSuitableFor:
    "孕妇、哺乳期妇女及 14 周岁以下儿童不宜食用；对本品配料过敏者慎用。",
  skus: [
    {
      id: "amway-hanben-women-40871-30",
      name: "10g × 30 包",
      subtitle: "植物饮料 · 四草两花配方",
      priceCny: 368,
      netContentText: "10g/包 × 30包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40871",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

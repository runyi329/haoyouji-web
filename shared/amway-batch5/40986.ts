import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40986_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40986";

export const amwayHanbenMenopause40986: AmwayProduct = {
  key: "amway-hanben-menopause-40986",
  skuCode: "40986",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "爱美女士",
  name: "纽崔莱汉本萃安妍饮品30条装",
  shortName: "汉本萃安妍",
  subtitle: "六重植萃，一撕即饮",
  description:
    "以葛根提取物、草本植物浓缩液与酒花浸膏复配，汇集山药、短梗五加、桑葚、黑芝麻等六重植萃。每盒 30 条、每条约 10g，开袋直接食用，风味清雅，适合随身携带、随时饮用。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "已售 6,146",
  collectionCount: 2335,
  badges: ["六重植萃", "道地本草", "一撕即饮"],
  galleryMode: "poster",
  theme: {
    forest: "#4a2d66",
    forestDeep: "#301b45",
    green: "#8a5aa8",
    greenSoft: "#f1e9f8",
    heroBg: "#fbf7fd",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40986_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 19 },
    (_, index) =>
      `${AMWAY_40986_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40986_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40986_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY HANBENCUI",
    title: "六重本草，装进一条里",
    description:
      "把葛根、山药、短梗五加、桑葚、黑芝麻与啤酒花收进一条 10g 的饮品，日常食养不必再费心搭配。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "六重植萃复配",
      description:
        "葛根提取物、草本植物浓缩液（山药、短梗五加、桑葚、黑芝麻）与酒花浸膏，按科学配比复配，草本植物浓缩液添加量约 14%。",
    },
    {
      icon: "flask",
      title: "道地本草选材",
      description:
        "甄选优质野生葛根、河南温县铁棍山药、新疆啤酒花与辽宁本溪短梗五加，从原料产地开始把关。",
    },
    {
      icon: "package",
      title: "一撕即饮的条装",
      description:
        "每包 10g，独立条包，开袋直接食用；一盒 30 条，放在包里、办公桌上都不占地方。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把本草，放进口袋里",
    description:
      "早上出门前拿一条放进包里，午后在办公室撕开，或者出差途中随手拆一包；不用冲泡，也不用洗杯子。",
    note: "汉本萃安妍饮品传承食养汉方，以现代工艺把药食同源原料萃取浓缩。一盒 30 条，放在家里或办公室，随手就能拿到，让食养变成顺手的一件事。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & HERBS",
    title: "配方与本草",
    unit: "每包 10g",
    note: "配比与营养成分整理自官方包装标签；具体以实际包装标示为准。",
    items: [
      {
        label: "草本植物浓缩液",
        value: "约 14%",
        note: "水、山药、短梗五加、桑葚、黑芝麻",
      },
      { label: "葛根提取物", value: "约 2.6%", note: "添加量" },
      {
        label: "酒花浸膏",
        value: "约 0.5%",
        note: "来源于啤酒花，天然香料",
      },
      {
        label: "短梗五加",
        value: "约 0.5g/包",
        note: "每日食用量不超过 4.5g",
      },
      { label: "净含量", value: "10g × 30 包", note: "每盒约 300g" },
      { label: "能量", value: "695 kJ/100g", note: "每包 10g 约 69.5 kJ" },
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
    kicker: "A DAILY HERBAL RITUAL",
    title: "随手一条，把食养放进口袋。",
    description: "从清晨出门到午后小憩，撕开即饮，让本草的温润跟着一天的节奏走。",
  },
  specs: [
    { label: "商品编号", value: "40986" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃安妍饮品30条装" },
    { label: "净含量", value: "10g/包 × 30包（约300g）" },
    { label: "产品类型", value: "植物饮料" },
    {
      label: "配料",
      value:
        "水，抗性糊精，草本植物浓缩液（水、山药、短梗五加、桑葚、黑芝麻）（添加量约14%），赤藓糖醇，葛根提取物（添加量约2.6%），γ-环状糊精，酒花浸膏（天然香料）（添加量约0.5%），柠檬酸，磷酸，食品用香精",
    },
    {
      label: "营养成分",
      value:
        "每100g：能量695kJ、蛋白质0g、脂肪0g、碳水化合物40.9g、糖3.4g、钠13mg",
    },
    { label: "食用方法", value: "开袋直接食用" },
    { label: "保存方法", value: "阴凉干燥处，每包开封后请立即食用" },
    { label: "保质期", value: "18个月（生产日期和保质期至见包装盒底部）" },
    { label: "执行标准", value: "Q/JTXN 0407S" },
    { label: "食品生产许可证编号", value: "SC10642120000028" },
    { label: "产地", value: "湖北省咸宁市" },
    {
      label: "不适宜人群",
      value: "哺乳期妇女、孕妇、婴幼儿及儿童不宜食用",
    },
    {
      label: "短梗五加食用量",
      value: "每日不超过4.5g，本品每包约0.5g",
    },
    { label: "官方定价", value: "¥368.00" },
  ],
  usage:
    "开袋直接食用。每包 10g，撕开即饮，无需冲泡；饮用前请检查包装是否完好，如有破损或胀包请勿饮用。",
  storage:
    "置于阴凉干燥处保存。每包开封后请立即食用；沉淀物的产生属于自然现象，敬请安心饮用。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备疾病预防、治疗或保健功能。请放置于儿童触及不到的地方；哺乳期妇女、孕妇、婴幼儿及儿童不宜食用。短梗五加每日食用量不超过 4.5g，本品每包添加约 0.5g。",
  suitableFor:
    "不适宜人群以外、关注内在调养的成年人，适合日常随身饮用。",
  notSuitableFor: "哺乳期妇女、孕妇、婴幼儿及儿童不宜食用。",
  skus: [
    {
      id: "amway-hanben-menopause-40986-10g-30",
      name: "10g × 30 条",
      subtitle: "植物饮料 · 六重植萃",
      priceCny: 368,
      netContentText: "10g/包 × 30包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40986",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

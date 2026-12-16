import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41505_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41505";

export const amwayProduct41505: AmwayProduct = {
  key: "amway-product-41505",
  skuCode: "41505",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤®混合营养代餐大罐装（香草口味）",
  shortName: "乐纤大罐香草",
  subtitle: "香草口味，植物蛋白代餐",
  description:
    "由大豆分离蛋白、膳食纤维及多种维生素、矿物质组成香草口味营养代餐，每份 28.5g，含蛋白质 8.0g与膳食纤维 3.1g。按照图示加入 150 毫升热水，用摇摇杯摇匀后饮用，可随餐食用，也可两餐间隔食用。",
  priceCny: 439,
  officialPriceCny: 439,
  salesText: "已售 2417",
  collectionCount: 6,
  badges: ["植物蛋白", "低GI低GL", "0反式脂肪酸"],
  galleryMode: "poster",
  theme: {
    forest: "#28543b",
    forestDeep: "#183927",
    green: "#4f8548",
    greenSoft: "#eaf2df",
    heroBg: "#f5f7ef",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41505_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41505_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41505_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41505_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "把一份营养，冲进日常",
    description:
      "植物蛋白、膳食纤维与多种维生素、矿物质，配成香草口味；用热水冲调，随餐或两餐间隔都能安排。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "植物蛋白配方",
      description:
        "每 28.5g 含蛋白质 8.0g，采用大豆分离蛋白；产品含大豆及牛奶成分。",
    },
    {
      icon: "shield",
      title: "低GI低GL食品",
      description:
        "官方详情图标示产品属于低GI、低GL食品。GI与GL用于描述膳食血糖相关指标，不代表疾病预防或治疗作用。",
    },
    {
      icon: "package",
      title: "香草口味大罐装",
      description:
        "净含量 798g/罐，图示每份 28.5g（2勺）；按照图示用 150 毫升热水冲调，适合日常代餐安排。",
    },
  ],
  story: {
    kicker: "DAILY MEAL ROUTINE",
    title: "摇一杯香草冲饮，安排一份代餐",
    description:
      "把营养粉倒入杯中，加入 150 毫升热水，用摇摇杯摇匀；一杯香草口味冲饮，为忙碌日常提供一种用餐选择。",
    note: "本款为 798g罐装固体饮料，官方图示可随餐或两餐间隔食用。冲调量与个人食用安排请结合包装标示；本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份营养数据",
    unit: "每 28.5g",
    note: "营养数据整理自官方香草口味详情图；每份为图示 2勺。不同包装版本的具体配方与含量以包装标示为准。",
    items: [
      { label: "能量", value: "442kJ", note: "每 28.5g，NRV 5%" },
      { label: "蛋白质", value: "8.0g", note: "每 28.5g，NRV 13%" },
      { label: "膳食纤维", value: "3.1g", note: "每 28.5g，NRV 12%" },
      { label: "维生素B2", value: "0.31mg", note: "每 28.5g，NRV 22%" },
      { label: "铁", value: "3.0mg", note: "每 28.5g，NRV 20%" },
      { label: "锌", value: "1.71mg", note: "每 28.5g，NRV 16%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本款为香草口味 798g罐装固体饮料；冲调方式、保存方法与食用边界，请先确认。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "食用前注意",
  },
  closing: {
    kicker: "A SIMPLE MEAL ROUTINE",
    title: "一杯香草冲饮，安排用餐。",
    description:
      "按图示冲调，结合均衡饮食与适量运动，给日常用餐多一种选择。",
  },
  specs: [
    { label: "商品编号", value: "41505" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤®混合营养代餐大罐装（香草口味）" },
    { label: "净含量", value: "798g/罐" },
    { label: "产品类型", value: "固体饮料" },
    { label: "口味", value: "香草口味" },
    { label: "每份规格", value: "28.5g（2勺）" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、麦芽糊精、麦芽糖醇、植物脂肪粉（麦芽糊精、食用植物调和油、大豆分离蛋白、阿拉伯胶、柠檬酸钾、磷脂）、抗性糊精、菊粉、燕麦纤维、矿物质预混物（碳酸钙、麦芽糊精、碳酸镁、富马酸亚铁、硫酸锌）、维生素预混物（L-抗坏血酸、麦芽糊精、烟酰胺、醋酸维生素A、叶酸、盐酸硫胺素、核黄素）、磷脂、阿拉伯胶、食品用香精、甜菊糖苷。含牛奶成分。",
    },
    {
      label: "使用方法",
      value: "每份 28.5g，加入 150 毫升热水，使用摇摇杯摇匀后饮用",
    },
    { label: "食用场景", value: "可随餐食用，也可两餐间隔食用" },
    {
      label: "保存方法",
      value: "密封并置于阴凉干燥处；开封后请密封保存并尽快食用，具体储存条件与期限以包装标示为准",
    },
    { label: "官方定价", value: "¥439.00" },
  ],
  usage:
    "按照图示，每份取 28.5g营养粉倒入杯中，加入 150 毫升热水，使用摇摇杯摇匀后饮用。可随餐食用，也可两餐间隔食用；具体食用安排请结合包装标示。",
  storage:
    "密封并置于阴凉干燥处保存；开封后请密封并尽快食用，具体储存条件与开封后食用期限以包装标示为准。",
  warning:
    "本品为固体饮料，含大豆及牛奶成分，对相关成分过敏者不宜食用。本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品；每日食用量请按包装标示执行。",
  suitableFor:
    "希望按照图示冲调方式安排代餐或两餐间隔饮食的人群；具体适用人群与食用量请以包装标示为准。",
  notSuitableFor:
    "对本品所含大豆或牛奶等成分过敏者不宜食用；需要特殊医学用途营养支持者，请按专业人士建议选择，不能将本品作为特殊医学用途配方食品。",
  skus: [
    {
      id: "amway-product-41505-798g",
      name: "798g/罐",
      subtitle: "香草口味 · 固体饮料",
      priceCny: 439,
      netContentText: "798g/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41505",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

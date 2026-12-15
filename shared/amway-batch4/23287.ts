import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_23287_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/23287";

export const amwayXsBurn23287: AmwayProduct = {
  key: "amway-xs-burn-23287",
  skuCode: "23287",
  status: "preview",
  brand: "XS",
  brandEn: "XS",
  category: "运动营养",
  name: "XS加燃营养饮料草莓口味",
  shortName: "XS 加燃草莓",
  subtitle: "草莓气泡，0糖0脂0卡",
  description:
    "以绿咖啡豆、辣木叶、多种B族维生素与牛磺酸搭配，二氧化碳带来入口气泡，草莓口味清新爽口。每罐250ml，0糖0脂0卡，一包6罐；冷藏后开罐，适合运动或相聚时随手饮用。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "已售 4.9 万",
  collectionCount: 4085,
  badges: ["0糖0脂0卡", "草莓气泡", "250ml × 6罐"],
  galleryMode: "poster",
  theme: {
    forest: "#8f1246",
    forestDeep: "#4d0a26",
    green: "#d92b63",
    greenSoft: "#fbe3ed",
    heroBg: "#fff6f9",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_23287_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_23287_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_23287_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_23287_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY XS",
    title: "一罐里的配方搭配",
    description:
      "绿咖啡豆、辣木叶、多种B族维生素与牛磺酸，装进250ml的气泡饮料；0糖0脂0卡，是运动与相聚时随手的一罐。",
  },
  highlights: [
    {
      icon: "flask",
      title: "四种成分配合",
      description:
        "绿咖啡豆、辣木叶、多种B族维生素（B1、B3、B6、B12）与牛磺酸，组成这罐饮料的配方搭配。",
    },
    {
      icon: "droplets",
      title: "0糖0脂0卡",
      description:
        "每罐250ml能量0kJ，糖0g、脂肪0g、碳水化合物0g；营养成分表标示值均为0，日常饮用更轻。",
    },
    {
      icon: "sparkles",
      title: "草莓气泡，冷藏更佳",
      description:
        "二氧化碳带来入口气泡，草莓口味清新爽口；官方建议冷藏后饮用，风味更佳。",
    },
  ],
  story: {
    kicker: "XS MOMENT",
    title: "一开罐，草莓气泡先到场",
    description:
      "瑜伽垫铺开前、匹克球开场前，或周末朋友相聚的桌边，拉开拉环，气泡和草莓香气先一步到场。",
    note: "XS加燃营养饮料属于营养素风味饮料，一罐250ml、一包6罐。绿咖啡豆与辣木叶是包装上标注的特色成分，配合B族维生素与牛磺酸，成为运动与相聚场景里的随身饮品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每罐营养与规格",
    unit: "每罐 250ml",
    note: "数据整理自官方详情图营养成分表；不同批次包装标示可能略有差异，以实物为准。",
    items: [
      { label: "能量", value: "0 kJ", note: "每罐250ml，NRV 0%" },
      { label: "糖", value: "0 g", note: "每罐250ml，碳水化合物 0g" },
      { label: "脂肪", value: "0 g", note: "每罐250ml，NRV 0%" },
      { label: "牛磺酸", value: "100 mg", note: "每罐250ml" },
      {
        label: "B族维生素",
        value: "4 种",
        note: "B1 0.46mg、B6 0.27mg、B12 0.19μg、烟酸 3.08mg（每罐）",
      },
      { label: "规格", value: "250ml × 6 罐", note: "一包6罐，共1.5L" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、保存条件与不适宜人群，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "OPEN & GATHER",
    title: "一开罐，聚能成势。",
    description:
      "6罐一包，提前放进冰箱；运动前、聚会时或社群活动间隙，拉开一罐。",
  },
  specs: [
    { label: "商品编号", value: "23287" },
    { label: "品牌", value: "XS" },
    { label: "产品名称", value: "XS加燃营养饮料草莓口味" },
    { label: "净含量", value: "250ml × 6 罐（1.5L/包）" },
    { label: "产品类型", value: "营养素风味饮料" },
    {
      label: "特色成分",
      value:
        "绿咖啡豆、辣木叶、牛磺酸、多种B族维生素（B1、B3、B6、B12）；完整配料表以包装标示为准",
    },
    {
      label: "营养成分",
      value:
        "每罐（250ml）：能量0kJ、蛋白质0g、脂肪0g、碳水化合物0g、糖0g、钠0mg、维生素B1 0.46mg、维生素B6 0.27mg、维生素B12 0.19μg、烟酸3.08mg、牛磺酸100mg",
    },
    {
      label: "使用方法",
      value: "每日1罐（250ml），冷藏后饮用风味更佳；开罐后请尽快饮用",
    },
    {
      label: "保存方法",
      value: "冷藏或贮存于阴凉干燥处，禁止0℃以下冰冻",
    },
    { label: "保质期", value: "12个月" },
    { label: "产地", value: "湖北省咸宁市" },
    {
      label: "不适宜人群",
      value: "孕妇、哺乳期妇女及14周岁以下儿童不宜食用；咖啡因敏感者慎用",
    },
    { label: "官方定价", value: "¥75.00" },
  ],
  usage:
    "每日1罐（250ml）。冷藏后饮用，风味更佳；开罐后请尽快饮用。",
  storage:
    "冷藏或贮存于阴凉干燥处，禁止0℃以下冰冻。天然香料与浓缩果汁可能使不同批次的风味、外观略有差别，属正常现象。",
  warning:
    "本品为营养素风味饮料，不能代替特殊医学用途配方食品。孕妇、哺乳期妇女及14周岁以下儿童不宜食用，咖啡因敏感者慎用；请放置于儿童触及不到的地方，并按包装标示的食用量饮用。",
  suitableFor:
    "有运动习惯、希望在日常运动中搭配一罐气泡饮品的成年人，也适合聚会、社群活动等场景。",
  notSuitableFor:
    "孕妇、哺乳期妇女及14周岁以下儿童不宜食用；咖啡因敏感者慎用。",
  skus: [
    {
      id: "amway-xs-burn-23287-250ml-6",
      name: "250ml × 6 罐",
      subtitle: "0糖0脂0卡 · 草莓口味",
      priceCny: 75,
      netContentText: "250ml × 6 罐",
      unitLabel: "包",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=23287",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

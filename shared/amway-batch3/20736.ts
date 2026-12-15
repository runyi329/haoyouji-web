import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_20736_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/20736";

export const amwayXsDrink20736: AmwayProduct = {
  key: "amway-xs-drink-20736",
  skuCode: "20736",
  status: "preview",
  brand: "XS",
  brandEn: "XS",
  category: "运动营养",
  name: "XS运动营养饮料蔓越莓葡萄口味",
  shortName: "XS 蔓越莓葡萄饮料",
  subtitle: "0食糖低热量，气泡酸甜沁爽",
  description:
    "以牛磺酸、人参（人工种植）提取物与多种B族维生素搭配，二氧化碳带来入口气泡，蔓越莓葡萄口味酸甜沁爽。每罐250ml，不添加食糖、低卡路里；冷藏后开罐，适合运动前或聚会时随手饮用。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "已售 6.6 万",
  collectionCount: 3919,
  badges: ["0食糖", "5千卡/罐", "多种B族维生素"],
  galleryMode: "poster",
  theme: {
    forest: "#45103a",
    forestDeep: "#2a0723",
    green: "#a81c7e",
    greenSoft: "#fbe7f2",
    heroBg: "#fdf3f8",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_20736_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_20736_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_20736_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_20736_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY XS",
    title: "三效配方，装进一罐气泡饮",
    description:
      "牛磺酸、人参（人工种植）提取物与多种B族维生素，是这罐饮料的配方骨架；0食糖、5千卡，让日常饮用更轻。",
  },
  highlights: [
    {
      icon: "flask",
      title: "三效配合",
      description:
        "每罐含牛磺酸380mg，搭配人参（人工种植）提取物与多种B族维生素，组成三效配合配方。",
    },
    {
      icon: "droplets",
      title: "0食糖，约5千卡/罐",
      description:
        "不添加食糖，食糖含量为零；每罐250ml能量18kJ，脂肪0g，官方标注热量约等于1颗圣女果。",
    },
    {
      icon: "sparkles",
      title: "气泡果香，冷藏更佳",
      description:
        "二氧化碳带来入口气泡，蔓越莓葡萄口味酸甜沁爽；冷藏后饮用，风味更佳。",
    },
  ],
  story: {
    kicker: "XS MOMENT",
    title: "一开罐，聚能成势",
    description:
      "跑步前的操场边、读书会的长桌旁，或周末露台的一场聚会，拉开拉环，气泡和果香先一步到场。",
    note: "XS运动营养饮料属于运动营养食品（耐力类），一罐250ml、一包6罐。它是运动与相聚场景里的随身饮品：提前放进冰箱，开罐就是一口带气泡的酸甜。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每罐营养与规格",
    unit: "每罐 250ml",
    note: "数据整理自官方详情图与罐身营养成分表；不同批次包装标示可能略有差异，以实物为准。",
    items: [
      { label: "能量", value: "18 kJ", note: "每罐250ml，约5千卡" },
      { label: "糖", value: "0 g", note: "不添加食糖，食糖含量为零" },
      { label: "脂肪", value: "0 g", note: "每罐250ml" },
      { label: "牛磺酸", value: "380 mg", note: "每罐250ml" },
      { label: "咖啡因", value: "80 mg", note: "每罐250ml，咖啡因敏感者慎用" },
      { label: "规格", value: "250ml × 6 罐", note: "1.5L/包" },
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
      "6罐一包，放进冰箱随取随饮；运动前、聚会时或读书会间隙，都能拉开一罐。",
  },
  specs: [
    { label: "商品编号", value: "20736" },
    { label: "品牌", value: "XS" },
    { label: "产品名称", value: "XS运动营养饮料蔓越莓葡萄口味" },
    { label: "净含量", value: "250ml × 6 罐（1.5L/包）" },
    { label: "产品类型", value: "运动营养食品（耐力类）" },
    {
      label: "配料",
      value:
        "水、二氧化碳、牛磺酸、柠檬酸、食品用香精、紫胡萝卜浓缩汁、麦芽糊精、咖啡因、乙酰磺胺酸钾、三氯蔗糖、蔓越莓浓缩汁、烟酸（烟酰胺）、泛酸（D-泛酸钙）、人参（人工种植）、维生素B1、维生素B6、维生素B2、维生素B12；完整配料以包装标示为准",
    },
    {
      label: "营养成分",
      value:
        "每罐（250ml）：能量18kJ、糖0g、脂肪0g、碳水化合物0.3g、牛磺酸380mg、咖啡因80mg",
    },
    {
      label: "使用方法",
      value: "每日1罐（250ml），冷藏后饮用风味更佳，开封后请尽快饮用",
    },
    {
      label: "保存方法",
      value: "冷藏或贮存于阴凉干燥处，禁止0℃以下冰冻",
    },
    { label: "保质期", value: "12个月" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "执行标准", value: "GB 24154" },
    { label: "生产许可证号", value: "SC10642120000028" },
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
    "本品为运动营养食品，不能代替特殊医学用途配方食品。孕妇、哺乳期妇女及14周岁以下儿童不宜食用，咖啡因敏感者慎用；每罐含咖啡因80mg，请按包装标示的食用量饮用。请放置于儿童触及不到的地方。",
  suitableFor:
    "有运动营养需求的成年人，如跑步、健身人群，以及聚会、读书会等需要随身饮品的场景。",
  notSuitableFor:
    "孕妇、哺乳期妇女及14周岁以下儿童不宜食用；咖啡因敏感者慎用。",
  skus: [
    {
      id: "amway-xs-drink-20736-250ml-6",
      name: "250ml × 6 罐",
      subtitle: "0食糖 · 5千卡/罐 · 蔓越莓葡萄",
      priceCny: 75,
      netContentText: "250ml × 6 罐",
      unitLabel: "包",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=20736",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

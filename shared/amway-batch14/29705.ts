import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_29705_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/29705";

export const amwayProduct29705: AmwayProduct = {
  key: "amway-product-29705",
  skuCode: "29705",
  status: "preview",
  brand: "XS",
  brandEn: "XS",
  category: "运动营养",
  name: "XS水平衡饮料",
  shortName: "XS水平衡",
  subtitle: "水平衡口味，6罐装",
  description:
    "以水、抗性糊精和电解质成分为基础，含钙、钾、镁及维生素B6、维生素B12和烟酸，0糖、0脂肪。采用250ml罐装、6罐/包规格，无气配方，适合运动后或日常聚会场景饮用。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "已售 1350",
  collectionCount: 1606,
  badges: ["水平衡口味", "0糖 0脂肪", "6罐/包"],
  galleryMode: "poster",
  theme: {
    forest: "#155582",
    forestDeep: "#123c64",
    green: "#248bc0",
    greenSoft: "#e3f1fb",
    heroBg: "#f5faff",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_29705_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_29705_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_29705_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_29705_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY XS",
    title: "水平衡口味，电解质随享",
    description:
      "250ml一罐，钙、钾、镁与多种B族维生素，做成清爽无气饮品；运动后的休息间隙和日常聚会，都能一起分享。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "电解质成分",
      description:
        "每罐250ml，配方含钙、钾、镁及钠；作为运动后或日常场景的饮品，按包装标示饮用。",
    },
    {
      icon: "flask",
      title: "多种B族维生素",
      description:
        "配方含维生素B6、维生素B12与烟酸；每份250ml分别标示0.28mg、0.16μg与3.27mg。",
    },
    {
      icon: "shield",
      title: "0糖、0脂肪",
      description:
        "每份250ml标示糖0g、脂肪0g，能量51kJ；水平衡口味采用无气配方，冷藏后饮用风味更佳。",
    },
  ],
  story: {
    kicker: "SHARE A REFRESHING MOMENT",
    title: "把水平衡口味，留在一罐里",
    description:
      "把一包六罐放在桌上，在运动后的休息间隙或朋友聚会的举杯时刻，打开一罐，接住清爽的一口。",
    note: "XS水平衡饮料采用250ml罐装、6罐/包规格，水平衡口味配以蓝白罐身。配方以电解质成分和多种B族维生素为特点，0糖、0脂肪，无气配方，不添加咖啡因。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份营养标示",
    unit: "每份 250ml",
    note: "数值整理自官方详情营养表及包装标示；不标示NRV的项目仅列含量，实际以包装标示为准。",
    items: [
      { label: "能量", value: "51kJ", note: "每份250ml，NRV 1%" },
      { label: "糖", value: "0g", note: "每份250ml，NRV 0%" },
      { label: "钠", value: "76mg", note: "每份250ml，NRV 4%" },
      { label: "膳食纤维", value: "4.3g", note: "每份250ml，NRV 17%" },
      { label: "钙", value: "40mg", note: "每份250ml，NRV 5%" },
      { label: "左旋肉碱", value: "55mg", note: "官方营养表标示每份含量" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "每日饮用量、冷藏或阴凉贮存条件，以及儿童接触提醒，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "SHARE A REFRESHING MOMENT",
    title: "把水平衡口味，留在一罐里。",
    description: "250ml罐装，6罐一包；在运动后的休息间隙或朋友相聚时，冷藏后一起分享。",
  },
  specs: [
    { label: "商品编号", value: "29705" },
    { label: "品牌", value: "XS XS" },
    { label: "产品名称", value: "XS水平衡饮料" },
    { label: "净含量", value: "250ml×6罐（1包）" },
    { label: "产品类型", value: "电解质风味饮料" },
    { label: "主要成分", value: "钙、钾、镁；维生素B6、维生素B12、烟酸；左旋肉碱" },
    {
      label: "配料",
      value:
        "水、抗性糊精、柠檬酸、食用盐、柠檬酸钠、DL-苹果酸、乙酰磺胺酸钾、三氯蔗糖、红葡萄柚浓缩汁、麦芽糊精、食品用香精、抗坏血酸、烟酸、维生素B6、维生素B12、钙（乳酸钙）、氯化钾、镁（硫酸镁）、左旋肉碱；完整配料以包装标示为准",
    },
    {
      label: "每罐含量",
      value:
        "钙40mg、镁9mg、钠76mg；左旋肉碱55mg；维生素B6 0.28mg、维生素B12 0.16μg、烟酸3.27mg",
    },
    { label: "使用方法", value: "每日一罐（250ml），开封后请尽快饮用，冷藏后饮用风味更佳" },
    { label: "保存方法", value: "冷藏或贮存于阴凉干燥处，禁止0℃以下冰冻" },
    { label: "注意事项", value: "置于儿童触及不到的地方；浓缩果汁可能带来风味及外观的轻微差别，属正常现象" },
    { label: "包装规格", value: "250ml/罐，6罐/包" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "保质期", value: "12个月" },
    { label: "产品标准代号", value: "GB7101" },
    { label: "官方定价", value: "¥75.00" },
  ],
  usage: "每日一罐（250ml），开封后请尽快饮用；冷藏后饮用，风味更佳。",
  storage: "冷藏或贮存于阴凉干燥处，禁止0℃以下冰冻。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请置于儿童触及不到的地方，并按包装标示饮用。产品中的浓缩果汁可能带来风味及外观的轻微差异，属正常现象。",
  suitableFor: "运动后或日常聚会等场景，可冷藏后作为饮品饮用。",
  notSuitableFor: "官方包装未标示明确不适宜人群，请按包装标示饮用，并置于儿童触及不到的地方。",
  skus: [
    {
      id: "amway-ionic-drink-29705-250ml-6",
      name: "250ml × 6罐（1包）",
      subtitle: "水平衡口味 · 0糖0脂肪",
      priceCny: 75,
      netContentText: "250ml×6罐",
      unitLabel: "包",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=29705",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

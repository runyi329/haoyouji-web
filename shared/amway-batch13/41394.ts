import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41394_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41394";

export const amwayProduct41394: AmwayProduct = {
  key: "amway-product-41394",
  skuCode: "41394",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "肠胃健康",
  name: "纽崔莱清幽植萃益生菌",
  shortName: "清幽植萃益生",
  subtitle: "双维植萃，日常补充",
  description: "以罗伊氏粘液乳杆菌 DSM 17648、B94 益生菌，搭配陈皮与猴头菇提取物，结合菊粉和低聚果糖，形成益生菌、后生元、益生元组合。每盒 30 条，每包 2 克，可用 37°C 以下水、牛奶或果汁等冲调食用。",
  priceCny: 449,
  officialPriceCny: 449,
  salesText: "已售 14379",
  collectionCount: 1527,
  badges: ["双维植萃", "陈皮猴头菇", "易撕膜"],
  galleryMode: "poster",
  theme: {
    forest: "#28452e",
    forestDeep: "#193320",
    green: "#527448",
    greenSoft: "#f7eadb",
    heroBg: "#fff8eb",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41394_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41394_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41394_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41394_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "DUAL BOTANICAL",
    title: "菌株与植萃，双维搭配",
    description: "将两款益生菌、陈皮与猴头菇提取物，以及益生元组合收进独立条包。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "双维植萃搭配",
      description: "采用罗伊氏粘液乳杆菌 DSM 17648 与 B94 益生菌，搭配陈皮和猴头菇提取物。",
    },
    {
      icon: "flask",
      title: "菌株与益生元组合",
      description: "配料含罗伊氏粘液乳杆菌粉、灭活菌粉，以及菊粉和低聚果糖；每包净含量 2 克。",
    },
    {
      icon: "package",
      title: "易撕膜条包设计",
      description: "清晰激光标线配合宽口设计，方便撕开和倒出；加入 37°C 以下水、牛奶或果汁等冲调。",
    },
  ],
  story: {
    kicker: "DAILY BOTANICAL",
    title: "把植萃搭配，放进日常一条",
    description: "清晨的牛奶、午餐后的果汁，或旅途中的一杯水，撕开一条加入饮品，让日常补充多一个简单的选择。",
    note: "清幽植萃益生菌以菌株与植萃原料搭配，结合独立条包，提供日常冲调补充的选择。食用方法及食用量请参考包装标示。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "INGREDIENT DETAILS",
    title: "每包原料与规格",
    unit: "每包 2 克",
    note: "信息整理自官方产品展示标签；不同批次产品包装可能不同，具体以包装标示为准。",
    items: [
      { label: "净含量", value: "2 克/包", note: "每盒 30 包" },
      { label: "罗伊氏粘液乳杆菌粉", value: "不少于 200mg/包", note: "含罗伊氏粘液乳杆菌 DSM 17648（灭活型）及辅料" },
      { label: "B94 益生菌", value: "动物双歧杆菌乳亚种 LAFTI B94", note: "来自官方配料表" },
      { label: "菌体量", value: "不少于 10 亿 CFU/包", note: "官方标签标示为活性型；具体以包装标示为准" },
      { label: "陈皮提取物", value: "添加量约 1.2%", note: "与罗伊氏粘液乳杆菌搭配" },
      { label: "猴头菇提取物", value: "添加量约 0.5%", note: "与 B94 益生菌搭配" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本品为普通食品。食用方法、食用分量、保存方式与注意事项，请先确认包装标示。",
    usageTitle: "怎么食用",
    storageTitle: "怎么保存",
    warningTitle: "注意事项",
  },
  closing: {
    kicker: "A DAILY MOMENT",
    title: "日常一条，按包装说明食用。",
    description: "将植萃与菌株原料搭配放进日常饮品，食用分量请参考产品标签。",
  },
  specs: [
    { label: "商品编号", value: "41394" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱清幽植萃益生菌" },
    { label: "净含量", value: "2 克/包 × 30 包" },
    { label: "产品类型", value: "固体饮料（普通食品）" },
    { label: "使用方法", value: "用 37°C 以下水或牛奶、果汁等冲调食用；每日食用量以包装标示为准" },
    { label: "保存方法", value: "阴凉干燥处贮存；每包开封后请立即食用" },
    { label: "官方定价", value: "¥449.00" },

    {
      label: "主要配料",
      value:
        "罗伊氏粘液乳杆菌粉（含 DSM 17648 灭活型）、动物双歧杆菌乳亚种 LAFTI B94、陈皮提取物、猴头菇提取物、菊粉、低聚果糖等；完整配料以包装标示为准",
    },
    {
      label: "每包添加量",
      value: "罗伊氏粘液乳杆菌粉不少于 200mg；菌体量不少于 10 亿 CFU",
    },
    {
      label: "每份营养（2 克）",
      value: "能量 33kJ、蛋白质 0.02g、碳水化合物 1.9g、糖 0.2g、钠 0.6mg",
    },
    { label: "保质期", value: "18 个月" },
    { label: "产地", value: "广东省广州市" },
    { label: "生产商", value: "安利（中国）日用品有限公司" },
    { label: "执行标准", value: "Q/ALZG 0236S" },
  ],

  usage: "用 37°C 以下水或牛奶、果汁等冲调食用。官方页面建议可撒在沙拉、涂抹在面包果酱上，或倒入冷咖啡；每日食用量请参考包装标示。",
  storage: "存放于阴凉干燥处。每包开封后请立即食用。",
  warning: "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按包装标示食用，并置于儿童触及不到的地方；菊粉每日食用量不超过 15 克，每包含菊粉约 0.7 克。",
  suitableFor: "具体适用人群以包装标示为准；有食物过敏或饮食限制者，食用前请核对配料。",
  notSuitableFor: "官方产品标签未标示具体不适宜人群；对本品配料过敏者请勿食用，具体请以包装标示为准。",
  skus: [
    {
      id: "amway-product-41394-2g-30",
      name: "2 克/包 × 30 包",
      subtitle: "固体饮料 · 独立条包",
      priceCny: 449,
      netContentText: "2 克/包 × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41394",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

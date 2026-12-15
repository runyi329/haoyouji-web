import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40736_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40736";

export const amwayFiberPowder40736: AmwayProduct = {
  key: "amway-fiber-powder-40736",
  skuCode: "40736",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "肠胃健康",
  name: "纽崔莱®纤维粉固体饮料",
  shortName: "纤维粉",
  subtitle: "三大膳食纤维，随餐一包",
  description:
    "以菊粉、抗性糊精、半乳甘露聚糖三种膳食纤维复配，每条约含 4.1g 可溶性膳食纤维；无色无味，可溶于水或果汁，也可直接洒在食物上随餐食用。",
  priceCny: 265,
  officialPriceCny: 265,
  salesText: "已售 2.1 万",
  collectionCount: 4531,
  badges: ["三大膳食纤维", "特别添加益生元", "独立条包"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5c2a",
    forestDeep: "#1f3f1c",
    green: "#6b9e3f",
    greenSoft: "#e9f2dc",
    heroBg: "#f7faf1",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40736_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_40736_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40736_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40736_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "把每日纤维，补得简单一点",
    description: "独立条包，随身带着；一杯水、一杯果汁，或直接洒进餐食里。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三大植物来源纤维",
      description: "菊粉、抗性糊精、半乳甘露聚糖复配，三者都是膳食纤维，也都是益生元。",
    },
    {
      icon: "droplets",
      title: "每条约 4.1g 膳食纤维",
      description: "每份 4.5g 含膳食纤维 4.1g，约占营养素参考值的 16%，随餐补充更省心。",
    },
    {
      icon: "package",
      title: "独立条包，无色无味",
      description: "一包可加入 240–360ml 水或果汁溶解饮用，也可洒在食物上，不影响餐食口感。",
    },
  ],
  story: {
    kicker: "FIBER, EVERY DAY",
    title: "餐桌上，多一份纤维的从容",
    description: "外卖应付、聚餐油腻、蔬果吃得少的时候，膳食纤维的缺口往往被忽略。把一条纤维粉倒进手边的水杯，随餐喝完，是容易坚持的补充方式。",
    note: "纽崔莱纤维粉以菊粉、抗性糊精、半乳甘露聚糖三种膳食纤维复配，每条约含 4.1g 可溶性膳食纤维；无色无味，适合放进日常饮水与餐食里。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "成分与食用",
    unit: "每份 4.5g",
    note: "营养成分与食用建议整理自官方产品页；具体以包装标示为准。",
    items: [
      { label: "菊粉", value: "1.5g/包", note: "每日食用量不超过 15g" },
      { label: "抗性糊精", value: "膳食纤维", note: "三大成分之一" },
      { label: "半乳甘露聚糖", value: "膳食纤维", note: "三大成分之一" },
      { label: "膳食纤维", value: "4.1g/份", note: "约占营养素参考值 16%" },
      { label: "能量", value: "37kJ/份", note: "每份 4.5g" },
      { label: "建议食用量", value: "1–2 包/天", note: "每天不超过 10 包" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、储存条件与人群提示，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FIBER HABIT",
    title: "每天一条，把纤维放进日常。",
    description: "不必改变三餐，只需在喝水或吃饭时，多加一包。",
  },
  specs: [
    { label: "商品编号", value: "40736" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱®纤维粉固体饮料" },
    { label: "净含量", value: "4.5g × 30 包（独立条包）" },
    { label: "产品类型", value: "固体饮料" },
    { label: "配料", value: "菊粉、抗性糊精、半乳甘露聚糖" },
    { label: "保质期", value: "24 个月" },
    {
      label: "使用方法",
      value: "每天 1–2 包，加入 240–360ml 水或果汁溶解后饮用，或洒于食物上随餐食用",
    },
    { label: "食用限量", value: "每天不超过 10 包" },
    {
      label: "保存方法",
      value: "24℃以下阴凉干爽处，避免阳光照射和高温；开袋后请即食用",
    },
    { label: "执行标准", value: "Q/ALZG 0224S" },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    { label: "产地", value: "广东省广州市（安利（中国）日用品有限公司）" },
    { label: "官方定价", value: "¥265.00" },
  ],
  usage:
    "每天 1–2 包，可逐渐增加食用量；将一包加入 240–360ml 水或果汁中溶解后饮用，或直接洒在食物上，随餐食用更佳；每天食用不超过 10 包。",
  storage:
    "避免阳光照射和高温，贮存于 24℃以下阴凉干爽处；本品易吸潮，开袋后请即食用。",
  warning:
    "婴幼儿人群不宜食用；请放置于儿童触及不到的地方；菊粉每日食用量不超过 15 克。本产品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。",
  suitableFor: "日常饮食油腻、蔬果摄入较少，希望补充膳食纤维的成年人。",
  notSuitableFor: "婴幼儿人群不宜食用；对本品任一配料过敏者慎用。",
  skus: [
    {
      id: "amway-fiber-powder-40736-30pack",
      name: "4.5g × 30 包",
      subtitle: "独立条包 · 三大膳食纤维",
      priceCny: 265,
      netContentText: "4.5g × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40736",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

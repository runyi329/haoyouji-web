import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41305_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41305";

export const amwayPrimer41305: AmwayProduct = {
  key: "amway-primer-41305",
  skuCode: "41305",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面部彩妆",
  name: "雅姿调色妆前乳",
  shortName: "调色妆前乳",
  subtitle: "修色打底，水润贴妆",
  description:
    "柔紫色调帮助修饰暗黄、提亮肤色，慕斯乳霜质地水润不粘腻，妆前薄涂让后续底妆更服帖。配方含 92% 天然来源成分，搭配金钗石斛、库拉索芦荟等植萃，日常可单独使用，也可作为底妆第一步。",
  priceCny: 305,
  officialPriceCny: 305,
  salesText: "已售 494",
  collectionCount: 424,
  badges: ["薰衣草紫调", "92% 天然来源", "30mL"],
  galleryMode: "poster",
  theme: {
    forest: "#4b3a72",
    forestDeep: "#2e2348",
    green: "#8c6fb8",
    greenSoft: "#eee8f8",
    heroBg: "#f8f4fc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41305_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41305_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41305_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41305_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "FUTURE GLOW",
    title: "妆前一步，底妆更服帖",
    description:
      "在护肤之后、粉底之前，用柔紫色妆前乳先修色、再打底，让后续上妆更顺滑。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "薰衣草紫调，修饰暗黄",
      description:
        "柔紫色乳液帮助中和暗黄气色，提亮不假白；官方对比图仅供参考，实际效果因人而异。",
    },
    {
      icon: "droplets",
      title: "慕斯乳霜，水润不粘腻",
      description:
        "慕斯乳霜质地，推开顺滑、薄涂贴肤，干皮油皮均可使用，润而不油。",
    },
    {
      icon: "leaf",
      title: "92% 天然来源，多重植萃",
      description:
        "配方含 92% 天然来源成分；林兰润露原料含金钗石斛、库拉索芦荟、苦参、宁夏枸杞、紫松果菊等植萃，搭配海藻糖帮助保湿。",
    },
  ],
  story: {
    kicker: "THE FIRST STEP",
    title: "先调气色，再上底妆",
    description:
      "晨间护肤结束，取黄豆大小在掌心推开，从面中向外薄薄涂一层；毛孔明显的鼻翼两侧再点涂一点，稍等片刻再上粉底。",
    note: "调色妆前乳把“修色”和“打底”放在同一步：柔紫色调中和暗黄，慕斯质地帮助柔焦毛孔，让后续底妆更均匀、更贴肤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY DETAILS",
    title: "色号、质地与用法",
    unit: "关键信息",
    note: "信息整理自官方详情长图与包装标示；具体成分、色号名称及包装版本以实物为准。",
    items: [
      { label: "色号", value: "柔紫色", note: "薰衣草紫调，修饰暗黄" },
      { label: "净含量", value: "30mL", note: "管装，尖嘴取用" },
      { label: "天然来源", value: "92%", note: "配方含 92% 天然来源成分" },
      { label: "质地", value: "慕斯乳霜", note: "水润不粘腻" },
      { label: "使用顺序", value: "护肤后、底妆前", note: "亦可单独使用" },
      { label: "持妆", value: "官方标注 8h", note: "详情图标注，实际效果因人而异" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "色号、用法、保存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A GOOD COMPLEXION",
    title: "先把气色调好，底妆自然从容。",
    description: "从妆前这一步开始，让柔紫色调与慕斯质地为每天的底妆留出更服帖的起点。",
  },
  specs: [
    { label: "商品编号", value: "41305" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿调色妆前乳（柔紫色）" },
    { label: "色号", value: "柔紫色" },
    { label: "净含量", value: "30mL" },
    { label: "产品类型", value: "妆前乳（面部彩妆）" },
    {
      label: "主要成分",
      value:
        "水、辛酸/癸酸甘油三酯、聚二甲基硅氧烷、甘油、海藻糖、CI 77891、金钗石斛茎提取物、库拉索芦荟叶提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "护肤步骤后取适量均匀涂抹于面部，可作妆前打底，亦可单独使用",
    },
    { label: "保存方法", value: "通风阴凉处保存，避免冷冻或阳光直射" },
    { label: "备案编号", value: "粤G妆网备字2023305848" },
    { label: "产品标准号", value: "GB/T 29665（O/W）" },
    { label: "产地", value: "江苏" },
    { label: "官方定价", value: "¥305.00" },
  ],
  usage:
    "于个人保养步骤后，取黄豆大小均匀薄涂于面部；毛孔较明显的位置可少量重点补涂，待吸收后再上底妆，也可单独使用。",
  storage: "请于通风阴凉处保存，避免冷冻或阳光直射。",
  warning:
    "仅限外用。避免直接接触眼睛；如有不适请暂停使用。请置于儿童不易触及的地方，三岁以下儿童勿用。本品不具备防晒效果，如有防晒需求，建议搭配相关防晒产品使用。",
  suitableFor:
    "干皮、油皮均可使用；适合希望修饰暗黄、平滑毛孔，让后续底妆更服帖的人群。",
  notSuitableFor:
    "三岁以下儿童勿用；对本品任何成分过敏者慎用，肌肤有破损或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-primer-41305-30ml",
      name: "30mL 正装",
      subtitle: "柔紫色 · 修色打底",
      priceCny: 305,
      netContentText: "30mL",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41305",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

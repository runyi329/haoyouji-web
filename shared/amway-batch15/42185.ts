import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42185_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42185";

export const amwayProduct42185: AmwayProduct = {
  key: "amway-product-42185",
  skuCode: "42185",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿时光雕刻礼盒",
  shortName: "雅姿时光雕刻礼盒",
  subtitle: "纸雕植萃，礼赠由您",
  description:
    "雅姿时光雕刻礼盒以白金色方形外盒呈现纸雕植萃设计，内置缓冲材料，可用于包装节日赠礼。礼盒不含任何雅姿产品与雅姿光华随身镜，礼赠内容可由使用者自行搭配。",
  priceCny: 78,
  officialPriceCny: 78,
  salesText: "官网暂无销量数据",
  collectionCount: 9,
  badges: ["纸雕植萃", "方形外盒", "礼赠自选"],
  galleryMode: "poster",
  theme: {
    forest: "#725437",
    forestDeep: "#49331e",
    green: "#a37a43",
    greenSoft: "#f0e5d4",
    heroBg: "#faf6ef",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42185_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42185_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42185_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42185_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "把心意，装进一份礼盒",
    description:
      "白色与金色纸雕植萃图案，搭配方形外盒与内置缓冲材料；不含护肤品，礼赠内容由您自选。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "纸雕植萃设计",
      description:
        "盒面以白色与金色搭配植物图案，呈现纸雕植萃的外观设计；具体材质与工艺以包装标示为准。",
    },
    {
      icon: "shield",
      title: "内置缓冲材料",
      description:
        "礼盒内置缓冲材料，官方资料说明其便于包装与后期收纳，适合用于节日礼物包装。",
    },
    {
      icon: "package",
      title: "礼赠内容自选",
      description:
        "不含任何雅姿产品及雅姿光华随身镜；官方建议搭配雅姿系列产品，内容物需另行准备。",
    },
  ],
  story: {
    kicker: "GIFTING MOMENT",
    title: "为「她」留一份自选心意",
    description:
      "白色与金色的方形外盒，搭配纸雕植萃图案与内置缓冲材料，让礼物从包装开始多一份仪式感。打开上盖，把自选的礼物放进去，留下属于这份心意的空间。",
    note: "官方建议搭配雅姿系列产品，但礼盒本身不含任何雅姿产品，也不含雅姿光华随身镜。具体赠礼内容与使用方式，请按实际选购安排。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "礼盒内容与搭配要点",
    unit: "外盒 1 个",
    note: "外观、结构与购买提示整理自官方主图及详情长图；具体材质、尺寸和包装版本以实物标示为准。",
    items: [
      { label: "套装内容", value: "外盒 1 个", note: "不含任何雅姿产品" },
      { label: "盒面设计", value: "纸雕植萃", note: "白色与金色的植物图案外观" },
      { label: "内衬结构", value: "内置缓冲材料", note: "官方说明便于包装与后期收纳" },
      { label: "搭配建议", value: "雅姿系列产品", note: "礼赠内容需自行准备" },
      { label: "购买提示", value: "不含随身镜", note: "不含雅姿光华随身镜" },
      { label: "官方定价", value: "¥78.00", note: "图片中的换购活动与下单条件以官方页面为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "这是礼盒外盒，不含护肤品与随身镜；内容物、保存和使用前检查，请先确认。",
    usageTitle: "怎么使用",
    storageTitle: "怎么存放",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "A THOUGHTFUL GIFT",
    title: "把礼物装好，也把心意留给对方。",
    description: "一款外盒，一份自选心意；具体礼赠内容与搭配，请按实际选购安排。",
  },
  specs: [
    { label: "商品编号", value: "42185" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿时光雕刻礼盒" },
    { label: "净含量", value: "外盒 1 个（不含任何雅姿产品）" },
    { label: "产品类型", value: "礼盒外盒（赠礼包装用品）" },
    { label: "套装内容", value: "雅姿时光雕刻礼盒外盒 1 个，不含任何雅姿产品" },
    { label: "外观设计", value: "方形外盒，纸雕植萃图案；具体材质与工艺以包装标示为准" },
    { label: "内衬结构", value: "内置缓冲材料" },
    { label: "产品尺寸", value: "官方未提供具体尺寸；以包装标示为准" },
    { label: "搭配建议", value: "可自行搭配礼物，官方建议搭配雅姿系列产品；内容物需另行准备" },
    { label: "购买提示", value: "礼盒不含雅姿光华随身镜；图片中的换购价格与条件以官方页面为准" },
    { label: "使用方法", value: "轻抬打开上盖，放入自选礼物，整理缓冲材料后合上上盖" },
    { label: "保存方法", value: "请按包装标示保存；合上盒盖，避免受潮、挤压及尖锐物划伤" },
    { label: "官方定价", value: "¥78.00" },
  ],
  usage:
    "轻抬打开上盖，将自选礼物放入盒内，整理缓冲材料后合上上盖。搭配雅姿产品时，请另行选购并按各产品说明使用。",
  storage:
    "请按包装标示保存。合上盒盖，避免受潮、挤压及尖锐物划伤。",
  warning:
    "礼盒为包装用品，不含任何雅姿产品及雅姿光华随身镜。请确认自选内容物的规格与尺寸是否适合放入；使用前请检查外盒与内衬状态。具体结构与材质以包装标示为准。",
  suitableFor:
    "需要为家人或朋友包装礼物、希望自行搭配内容物的人群，可用于节日或日常赠礼场景。",
  notSuitableFor:
    "希望礼盒直接包含护肤品或雅姿光华随身镜的用户；需要附带护肤品的组合礼赠，请另行选购。",
  skus: [
    {
      id: "amway-product-42185-box-1",
      name: "礼盒外盒 1 个",
      subtitle: "不含任何雅姿产品 · 内容物自选",
      priceCny: 78,
      netContentText: "外盒 1 个（不含任何雅姿产品）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42185",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40695_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40695";

export const amwayProduct40695: AmwayProduct = {
  key: "amway-product-40695",
  skuCode: "40695",
  status: "preview",
  brand: "乐纤",
  brandEn: "NUTRILITE",
  category: "体重管理",
  name: "乐纤®植物营养蛋白代餐奶昔（芒果桃桃味）[小纤瓶]",
  shortName: "小纤瓶芒果桃桃奶昔",
  subtitle: "芒果桃桃风味，小瓶装代一餐",
  description:
    "大豆分离蛋白搭配膳食纤维，每瓶45g含蛋白质12.2g、膳食纤维6.8g；芒果桃桃风味小纤瓶，单盒6瓶、共270g。拧盖饮用，无需冲调摇匀，适合需要补充一餐营养的时刻。",
  priceCny: 159,
  officialPriceCny: 159,
  salesText: "官网参考销量 726",
  collectionCount: 0,
  badges: ["植物蛋白", "每瓶45g", "芒果桃桃味"],
  galleryMode: "product",
  theme: {
    forest: "#23613a",
    forestDeep: "#15452b",
    green: "#3c8b42",
    greenSoft: "#fff4c7",
    heroBg: "#fffdf4",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40695_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40695_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40695_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "产品特点",
    title: "一瓶，一餐的便捷选择",
    description: "从实际营养表与包装规格出发，了解这瓶芒果桃桃奶昔。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "植物来源蛋白",
      description:
        "配料表标示大豆分离蛋白，产品详情页注明为非转基因大豆分离蛋白；营养表标示每瓶含蛋白质12.2g。",
    },
    {
      icon: "droplets",
      title: "双重膳食纤维",
      description:
        "营养表标示每瓶含膳食纤维6.8g；产品详情页介绍配方包含可溶性与不可溶性膳食纤维。",
    },
    {
      icon: "package",
      title: "小纤瓶，六瓶装",
      description:
        "单瓶净含量45g，芒果桃桃风味，一盒6瓶。拧盖饮用，无需冲调摇匀；开盖后建议1小时内饮用完。",
    },
  ],
  story: {
    kicker: "关于这瓶奶昔",
    title: "把一餐的选择，装进小瓶里",
    description:
      "忙碌或运动后，为需要补充一餐营养的时刻，准备一份芒果桃桃风味的小纤瓶。",
    note: "产品详情页标示，配方提供15种营养成分，包括植物蛋白、膳食纤维及11种矿维成分，设计参考中国营养学会《代餐食品》团体标准。本品属于普通食品，不能替代特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页；营养、食用及储存信息以实际包装标示为准。",
  },
  facts: {
    kicker: "营养表标示",
    title: "每瓶45g的主要营养",
    unit: "每瓶45g",
    note: "数据整理自产品详情中的营养成分表；不同批次包装标示可能不同，以到货实物为准。",
    items: [
      { label: "蛋白质", value: "12.2g", note: "每瓶45g，NRV 20%" },
      { label: "膳食纤维", value: "6.8g", note: "每瓶45g，NRV 27%" },
      { label: "能量", value: "551kJ", note: "每瓶45g，NRV 7%" },
      { label: "脂肪", value: "1.1g", note: "每瓶45g，NRV 2%" },
      { label: "碳水化合物", value: "20.5g", note: "每瓶45g，NRV 7%" },
      { label: "钠", value: "311mg", note: "每瓶45g，NRV 16%" },
    ],
  },
  notice: {
    kicker: "购买前须知",
    title: "购买须知",
    description: "请先核对规格、食用量、保存方式与产品性质。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "芒果桃桃，小瓶一餐",
    title: "一盒六瓶，选好每一餐。",
    description: "关注真实营养与每日吃动平衡，让便捷代餐成为生活方式的一部分。",
  },
  specs: [
    { label: "商品编号", value: "40695" },
    { label: "品牌", value: "乐纤 NUTRILITE" },
    { label: "产品名称", value: "乐纤®植物营养蛋白代餐奶昔（芒果桃桃味）[小纤瓶]" },
    { label: "香型", value: "芒果桃桃味" },
    { label: "净含量", value: "270g（45g × 6瓶）" },
    { label: "单瓶净含量", value: "45g" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（含磷脂）、麦芽糊精、抗性糊精、赤藓糖醇、食品用香精、矿物质预混物（麦芽糊精、碳酸钙、硫酸锌、富马酸亚铁）、维生素预混物（L-抗坏血酸、dl-α-醋酸生育酚、麦芽糊精、醋酸维生素A、D-泛酸钙、叶酸、硝酸硫胺素、核黄素）、混合果粉、姜黄、燕麦纤维、瓜尔胶、黄原胶",
    },
    {
      label: "营养成分",
      value:
        "每瓶45g：能量551kJ、蛋白质12.2g、脂肪1.1g、胆固醇0mg、碳水化合物20.5g、膳食纤维6.8g、钠311mg、维生素A 159μg RE、维生素E 2.78mg α-TE、维生素B1 0.29mg、维生素B2 0.29mg、维生素C 39.5mg、叶酸116μg DFE、泛酸1.14mg、钙177mg、铁6.2mg、锌3.87mg",
    },
    {
      label: "食用方式",
      value: "拧盖饮用，无需冲调摇匀；具体食用量及频次以包装标示为准",
    },
    { label: "开盖提示", value: "开盖后建议1小时内饮用完" },
    {
      label: "贮存条件",
      value: "包装可见区域未展示明确贮存条件，请以实物包装标示为准",
    },
    { label: "保质期", value: "12个月" },
    {
      label: "营养设计",
      value:
        "产品详情页标示15种营养成分，含植物蛋白、膳食纤维及11种矿维成分；设计参考中国营养学会《代餐食品》团体标准",
    },
    { label: "大豆原料说明", value: "产品详情页标示使用非转基因大豆分离蛋白" },
    {
      label: "不适宜人群",
      value: "所提供商品及详情图片未标示明确限制，具体以包装标示为准",
    },
    {
      label: "产品性质",
      value: "普通食品；不能替代特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品",
    },
    { label: "官方定价", value: "¥159.00" },
  ],
  usage:
    "拧盖饮用，无需冲调摇匀。每瓶净含量45g，可作为营养早餐之外需要补充一餐营养的时刻的代餐选择；具体食用量及频次以包装标示为准。开盖后建议1小时内饮用完。",
  storage:
    "包装可见区域未展示明确贮存条件，请按实际包装标示存放；开盖后建议1小时内饮用完。",
  warning:
    "本品为固体饮料、普通食品，不能替代特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。低GI、低GL为官方详情页标示的血糖生成指数与血糖负荷认证信息，不代表医疗功效；特殊营养需求或疾病人群请先咨询专业人士，并遵循包装标示。",
  suitableFor:
    "需要便捷补充一餐营养、关注每日能量摄入的成年人，可用于营养早餐之外需要代一餐的时刻；具体适用人群以包装标示为准。",
  notSuitableFor:
    "所提供包装及详情图片未标示明确不适宜人群，不能据此理解为无禁忌，具体请以包装标示为准。",
  skus: [
    {
      id: "amway-product-40695-45g-6",
      name: "45g × 6瓶",
      subtitle: "芒果桃桃味 · 小纤瓶 · 固体饮料",
      priceCny: 159,
      netContentText: "270g（45g × 6瓶）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40695",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41067_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41067";

export const amwayICell41067: AmwayProduct = {
  key: "amway-icell-41067",
  skuCode: "41067",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱基源欣活饮品",
  shortName: "基源欣活饮",
  subtitle: "五种植物原料，根源焕活",
  description:
    "以槐花、余甘子、铁皮石斛花、野樱莓与红石榴五种植物原料，带来芦丁、槲皮素、鞣花酸、没食子酸与矢车菊素-3-半乳糖苷五种植物小分子，组成纽崔莱专研的 bATmm-5 配方。每盒 30 包独立条装，每包 5 克，每日 1–2 包，用约 50–100ml 温水冲开，莓果风味酸甜回甘。",
  priceCny: 849,
  officialPriceCny: 849,
  salesText: "已售 9,498",
  collectionCount: 14125,
  badges: ["五种植物原料", "bATmm-5 配方", "莓果风味"],
  galleryMode: "poster",
  theme: {
    forest: "#1b4c52",
    forestDeep: "#0e2f34",
    green: "#4a8f7e",
    greenSoft: "#e4f2ed",
    heroBg: "#f6faf8",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41067_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41067_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41067_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41067_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "五种植物原料，五种植物小分子",
    description:
      "把槐花、余甘子、铁皮石斛花、野樱莓与红石榴收进一条 5 克的固体饮料，按官方资料的三个维度复配。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "五种植物原料",
      description:
        "槐花、余甘子、铁皮石斛花、野樱莓与红石榴，分别带来芦丁、槲皮素、鞣花酸、没食子酸与矢车菊素-3-半乳糖苷。",
    },
    {
      icon: "flask",
      title: "bATmm-5 小分子联盟",
      description:
        "从 5 万余种天然植萃分子中优选 5 种植物小分子，组成黄金焕活矩阵；官方资料将其分为「改善环境、稳固、御护」三个维度。",
    },
    {
      icon: "droplets",
      title: "温水一冲，莓果风味",
      description:
        "每包 5 克，用约 50–100ml 温水冲泡；莓果风味酸甜略带回甘，可单独饮用，也可搭配纽崔莱其他产品。",
    },
  ],
  story: {
    kicker: "A DAILY CUP",
    title: "撕开一条，冲开一杯莓果",
    description:
      "早晨出门前，或午后回到桌前，撕开一条倒进杯子，50–100 毫升温水下去，粉体很快化开，杯里浮起淡淡的莓果色。搅拌几下，酸甜里带一点回甘。",
    note: "基源欣活把五种植物原料与五种植物小分子收进一条 5 克的固体饮料；一天 1–2 包，冲泡不过一分钟，适合放进忙碌的日常。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PLANT & FORMULA",
    title: "植萃与配方",
    unit: "每盒 30 包",
    note: "信息整理自官方产品信息页与详情长图；配料、营养成分及贮存条件以实际包装标示为准。",
    items: [
      { label: "净含量", value: "5 克 × 30 包", note: "独立条装" },
      {
        label: "植物原料",
        value: "5 种",
        note: "槐花、余甘子、铁皮石斛花、野樱莓、红石榴",
      },
      {
        label: "植物小分子",
        value: "5 种",
        note: "芦丁、槲皮素、鞣花酸、没食子酸、矢车菊素-3-半乳糖苷",
      },
      {
        label: "食用量",
        value: "每日 1 次，每次 1–2 包",
        note: "约 50–100ml 温水冲泡",
      },
      { label: "保质期", value: "18 个月", note: "生产日期与保质期至见包装" },
      { label: "风味", value: "莓果风味", note: "酸甜略带回甘，可单独或搭配饮用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "冲泡方法、保存方式与不适宜人群，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CUP OF PLANT CARE",
    title: "每天一条，给自己一杯植物的耐心。",
    description:
      "从温水冲开的那一刻起，把五种植物原料的日常补充，做成一件顺手的小事。",
  },
  specs: [
    { label: "商品编号", value: "41067" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱基源欣活饮品" },
    { label: "净含量", value: "5 克/包 × 30 包" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "赤藓糖醇、抗性糊精、槐花提取物、γ-环状糊精、余甘子提取物、食品用香精、铁皮石斛花提取物、野樱莓（黑果腺肋花楸果）浓缩果汁粉、石榴粉、甜菊糖苷、柠檬酸",
    },
    {
      label: "植物原料",
      value: "槐花、余甘子、铁皮石斛花、野樱莓（黑果腺肋花楸果）、红石榴",
    },
    {
      label: "使用方法",
      value: "每日 1 次，每次 1–2 包；用约 50–100ml 温水冲泡饮用",
    },
    {
      label: "保存方法",
      value: "密封，置于阴凉干燥处，避免阳光直射（具体以包装标示为准）",
    },
    { label: "保质期", value: "18 个月" },
    { label: "执行标准", value: "Q/JTXN 1202S" },
    { label: "不适宜人群", value: "婴幼儿、孕妇和哺乳期妇女不宜食用" },
    {
      label: "注意事项",
      value:
        "请置于儿童触及不到的地方；野樱莓推荐食用量≤10g/天（以鲜品计），本品每包含约 3g；铁皮石斛花推荐食用量≤3g/天（以干制品计），本品每包含约 28mg",
    },
    { label: "官方定价", value: "¥849.00" },
  ],
  usage:
    "每日 1 次，每次 1–2 包。将一包倒入杯中，加入约 50–100ml 温水，搅拌或摇匀后饮用；也可搭配纽崔莱其他产品混合饮用。",
  storage:
    "未开封请密封保存于阴凉干燥处，避免阳光直射；具体贮存条件以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防治疗功能。请置于儿童触及不到的地方。婴幼儿、孕妇和哺乳期妇女不宜食用。野樱莓（黑果腺肋花楸果）推荐食用量≤10g/天（以鲜品计），本品每包含约 3g；铁皮石斛花推荐食用量≤3g/天（以干制品计），本品每包含约 28mg，请按每日 1–2 包的推荐量食用。",
  suitableFor:
    "希望在日常饮食之外补充多种植物营养、注重由内养护的成年人；官方资料显示适用于大多数人群。",
  notSuitableFor:
    "婴幼儿、孕妇和哺乳期妇女不宜食用；对本品配料过敏者慎用。",
  skus: [
    {
      id: "amway-icell-41067-5g-30",
      name: "5 克/包 × 30 包",
      subtitle: "固体饮料 · 莓果风味",
      priceCny: 849,
      netContentText: "5 克/包 × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41067",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

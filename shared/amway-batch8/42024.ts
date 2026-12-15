import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42024_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42024";

export const amwayProduct42024: AmwayProduct = {
  key: "amway-product-42024",
  skuCode: "42024",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱基源欣活饮品60包畅享装",
  shortName: "基源欣活60包",
  subtitle: "五种植萃，莓果回甘",
  description:
    "以槐花、余甘子、铁皮石斛花、野樱莓与红石榴五种植物原料复配，含芦丁、槲皮素、鞣花酸、没食子酸与矢车菊素-3-半乳糖苷五种植物营养素，组成纽崔莱 bATmm-5™ 配方。5 克独立小包，60 包畅享装，每日 1–2 包，用约 50–100 毫升温水冲开，是酸甜略带回甘的莓果风味日常饮品。",
  priceCny: 1559,
  officialPriceCny: 1559,
  salesText: "已售 2.2 万",
  collectionCount: 1248,
  badges: ["五种植物原料", "bATmm-5™ 配方", "60 包畅享装"],
  galleryMode: "poster",
  theme: {
    forest: "#1f4a63",
    forestDeep: "#123246",
    green: "#3f8f9e",
    greenSoft: "#e6f2f7",
    heroBg: "#f5fafd",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42024_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_42024_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42024_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42024_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BATMM-5",
    title: "五种植物，装进一小包",
    description:
      "槐花、余甘子、铁皮石斛花、野樱莓、红石榴，五种植物原料带来五种植物营养素，组成纽崔莱 bATmm-5™ 配方。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "五种植物原料",
      description:
        "配方选用槐花、余甘子、铁皮石斛花、野樱莓（黑果腺肋花楸果）与红石榴，分别带来芦丁、槲皮素、鞣花酸、没食子酸和矢车菊素-3-半乳糖苷。",
    },
    {
      icon: "flask",
      title: "bATmm-5™ 配方",
      description:
        "官方称以安利神农智慧系统从大量植物化合物数据中筛选，将五种植物营养素复配成植物小分子矩阵；具体表述以包装标示为准。",
    },
    {
      icon: "package",
      title: "60 包畅享装",
      description:
        "5 克/包 × 60 包，独立小包轻巧一撕；每日 1–2 包，用约 50–100 毫升温水冲泡，莓果风味，酸甜略带回甘。",
    },
  ],
  story: {
    kicker: "DAILY RITUAL",
    title: "撕开一包，冲一杯莓果水",
    description:
      "撕开一条倒进杯里，加约 50–100 毫升温水，轻轻一搅，水色慢慢转成莓果的红；酸甜里带一点回甘，早餐后或下午的间隙都能喝。",
    note: "60 包是一整盒的量：5 克 × 60 包，按每日 1–2 包，可以喝上一段时间。bATmm-5™ 配方把五种植物原料与五种植物营养素放在一起；它是一款普通食品，不是药品，日常饮用之外，规律作息与均衡饮食仍是基础。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "营养成分",
    unit: "每 100g",
    note: "数据整理自官方营养成分表；每包 5 克，折算值以包装标示为准。",
    items: [
      { label: "能量", value: "578 kJ", note: "每 100g，NRV 7%" },
      { label: "蛋白质", value: "0.6 g", note: "每 100g，NRV 1%" },
      { label: "脂肪", value: "0.6 g", note: "每 100g，NRV 1%" },
      { label: "碳水化合物", value: "67.8 g", note: "每 100g，NRV 23%" },
      { label: "钠", value: "15 mg", note: "每 100g，NRV 1%" },
      { label: "每包净含量", value: "5 g", note: "每盒 60 包" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冲调水量、每日用量与不适宜人群，建议先确认再下单；贮存条件以包装标示为准。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CUP OF BERRY",
    title: "每天一包，给日常添一点莓果味。",
    description: "温水冲开，酸甜回甘；忙碌的间隙，也能停下来喝一杯。",
  },
  specs: [
    { label: "商品编号", value: "42024" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱基源欣活饮品（60包畅享装）" },
    { label: "净含量", value: "5克/包 × 60包" },
    { label: "产品类型", value: "固体饮料（普通食品）" },
    {
      label: "配料",
      value:
        "赤藓糖醇、抗性糊精、槐花提取物、γ-环状糊精、余甘子提取物、食品用香精、铁皮石斛花提取物、野樱莓（黑果腺肋花楸果）浓缩果汁粉、石榴粉、甜菊糖苷、柠檬酸",
    },
    {
      label: "五种植物原料",
      value: "槐花、余甘子、铁皮石斛花、野樱莓（黑果腺肋花楸果）、红石榴",
    },
    {
      label: "食用方法",
      value: "每日1次，每次1–2包；每包用约50–100毫升温水冲泡饮用",
    },
    {
      label: "保存方法",
      value: "请置于阴凉干燥处保存，开封后密封并尽快食用；具体以包装标示为准",
    },
    { label: "保质期", value: "18个月" },
    {
      label: "注意事项",
      value:
        "婴幼儿、孕妇和哺乳期妇女不宜食用；请置于儿童触及不到的地方；按推荐量食用",
    },
    { label: "执行标准", value: "Q/JTXN 1202S" },
    { label: "官方定价", value: "¥1559.00" },
  ],
  usage:
    "每日 1 次，每次 1–2 包。每包用约 50–100 毫升温水冲泡，搅拌后饮用；也可与其他纽崔莱产品搭配冲饮。独立小包便于随身携带，开包后请尽快冲调。",
  storage:
    "请置于阴凉干燥处保存，避免阳光直射；开封后请密封并尽快食用。具体贮存条件以包装标示为准。",
  warning:
    "本品为普通食品（固体饮料），不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防、治疗作用。婴幼儿、孕妇和哺乳期妇女不宜食用；请置于儿童触及不到的地方。野樱莓（黑果腺肋花楸果）推荐食用量为≤10g/天（以鲜品计），本品每包含约3g；铁皮石斛推荐食用量≤3g/天（以干制品计），本品每包含约28mg，请按推荐量食用。",
  suitableFor:
    "希望在每日饮食之外补充多种植物成分的成年人；作息忙碌、蔬果摄入不固定，想用一杯莓果风味饮品开启或结束一天的人群。",
  notSuitableFor: "婴幼儿、孕妇和哺乳期妇女不宜食用。",
  skus: [
    {
      id: "amway-product-42024-60",
      name: "60包畅享装",
      subtitle: "固体饮料 · 5克/包×60包",
      priceCny: 1559,
      netContentText: "5克/包×60包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42024",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_20017_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/20017";

export const amwayProduct20017: AmwayProduct = {
  key: "amway-product-20017",
  skuCode: "20017",
  status: "preview",
  brand: "植物因子",
  brandEn: "PLANT FACTOR",
  category: "健康谷物",
  name: "植物因子全粒快煮纯燕麦片",
  shortName: "快煮燕麦片",
  subtitle: "全粒压片，快煮 2–3 分钟",
  description:
    "配料只有澳洲燕麦，整粒压片保留麸壳、胚乳、胚芽三层，片厚控制在 0.6–0.7mm，煮后滑爽有嚼劲。每盒 28 包、每包 35 克，沸水冲泡 5 分钟、微波炉加热 1–2 分钟或下锅煮 2–3 分钟即可，早餐与加餐都省事。",
  priceCny: 69,
  officialPriceCny: 69,
  salesText: "已售 2,722",
  collectionCount: 1744,
  badges: ["全粒压片", "澳洲燕麦", "独立小包装"],
  galleryMode: "poster",
  theme: {
    forest: "#2b251d",
    forestDeep: "#17120d",
    green: "#a8823f",
    greenSoft: "#f2ead9",
    heroBg: "#faf6ec",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_20017_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_20017_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_20017_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_20017_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY PLANT FACTOR",
    title: "把一整粒燕麦，压成一片",
    description:
      "麸壳、胚乳、胚芽三层都留在片里；一包 35 克，冲泡、微波或下锅，几分钟就是一碗。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "整粒压片，保留三层",
      description:
        "只用 AQ060 全粒燕麦，片厚控制在 0.6–0.7mm；麸壳、胚乳、胚芽三层一起压片，片型完整，煮后有嚼劲。",
    },
    {
      icon: "sparkles",
      title: "配料只有澳洲燕麦",
      description:
        "原料来自澳洲，经原料验收、厚度分级、去杂、4 段温控烘干、整粒压片与金属检测等工序，配料表上只有燕麦。",
    },
    {
      icon: "package",
      title: "35 克独立小包",
      description:
        "一盒 28 包，每包 35 克；独立包装便于放进包里，办公室、家里或出门在外都能随时冲一碗。",
    },
  ],
  story: {
    kicker: "A BOWL OF OATS",
    title: "一碗燕麦，从澳洲的日光开始",
    description:
      "清晨烧一壶水，撕开一包倒进碗里，搅一搅，等五分钟；燕麦慢慢涨开，麦香也跟着起来。",
    note: "植物因子选用澳洲全粒燕麦，整粒压片，保留麸壳、胚乳、胚芽三层，配料表上只有燕麦。35 克一包的分量，让早餐、下午茶和出门在外的加餐，都能简单凑成一顿。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每 100 克营养",
    unit: "每 100 克",
    note: "数据整理自官方营养成分表；每包 35 克，热量约 143 大卡，实际以包装标示为准。",
    items: [
      { label: "能量", value: "1717 kJ", note: "每 100 克，NRV 20%" },
      { label: "蛋白质", value: "11.5 g", note: "每 100 克，NRV 19%" },
      { label: "膳食纤维", value: "9.1 g", note: "每 100 克，NRV 36%" },
      { label: "镁", value: "108 mg", note: "每 100 克，NRV 36%" },
      { label: "铁", value: "2.3 mg", note: "每 100 克，NRV 15%" },
      { label: "锌", value: "1.78 mg", note: "每 100 克，NRV 12%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款配料只有燕麦的普通食品：食用方法、保存方式与不适宜人群，下单前请先确认。",
    usageTitle: "怎么煮",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SIMPLE BOWL",
    title: "把早餐，交还给一碗燕麦。",
    description: "烧一壶水，撕开一包，等五分钟；忙碌的早晨，也能有一碗热腾腾的踏实。",
  },
  specs: [
    { label: "商品编号", value: "20017" },
    { label: "品牌", value: "植物因子 PLANT FACTOR" },
    { label: "产品名称", value: "植物因子全粒快煮纯燕麦片" },
    { label: "英文名称", value: "QUICK COOKING OATMEAL" },
    { label: "净含量", value: "980 克（35 克 × 28 包）/盒" },
    { label: "产品类型", value: "燕麦片（纯燕麦片）" },
    { label: "配料", value: "澳洲燕麦" },
    { label: "原料产地", value: "澳大利亚" },
    { label: "每包规格", value: "35 克，热量约 143 大卡" },
    {
      label: "营养成分",
      value:
        "每 100 克含能量 1717kJ、蛋白质 11.5g、脂肪 9.3g、碳水化合物 65.0g、膳食纤维 9.1g、钠 8mg、维生素 B1 0.19mg、镁 108mg、铁 2.3mg、锌 1.78mg",
    },
    {
      label: "使用方法",
      value:
        "沸水或热牛奶冲泡 5 分钟；微波炉加热 1–2 分钟；或水/牛奶煮沸后下麦片煮 2–3 分钟",
    },
    {
      label: "保存方法",
      value: "阴凉干燥处密封保存，避免阳光直射；开封后请尽快食用",
    },
    { label: "官方定价", value: "¥69.00" },
  ],
  usage:
    "三种做法：一、把沸水或热牛奶直接倒入燕麦片，搅匀后等 5 分钟；二、杯中放入麦片，加水或牛奶，微波炉高温加热 1–2 分钟，取出搅匀；三、水或牛奶煮沸后倒入麦片，煮 2–3 分钟。也可按口味搭配水果、坚果或酸奶。",
  storage:
    "置于阴凉干燥处密封保存，避免阳光直射与受潮；开封后请尽快食用，具体以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。对燕麦过敏者不宜食用；请按包装标示食用，并置于儿童触及不到的地方。",
  suitableFor:
    "希望用一碗燕麦解决早餐或加餐的成年人，以及关注膳食纤维摄入、偏好简单配料的人群。",
  notSuitableFor: "对燕麦过敏者不宜食用。",
  skus: [
    {
      id: "amway-oatmeal-20017-980g-28",
      name: "980 克（35 克 × 28 包）",
      subtitle: "纯燕麦片 · 独立小包装",
      priceCny: 69,
      netContentText: "980克（35克×28包）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=20017",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

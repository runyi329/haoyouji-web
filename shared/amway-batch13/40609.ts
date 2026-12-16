import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40609_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40609";

export const amwayProduct40609: AmwayProduct = {
  key: "amway-product-40609",
  skuCode: "40609",
  status: "preview",
  brand: "植物因子",
  brandEn: "PLANTFACTOR",
  category: "健康谷物",
  name: "植物因子全粒快煮纯燕麦片家庭装",
  shortName: "燕麦片家庭装",
  subtitle: "全粒快煮，日常轻松搭配",
  description:
    "采用澳洲燕麦，以整粒压片工艺制成 1.5kg 家庭装，配料标示为澳洲燕麦。可冲泡、微波加热或煮食，作为早餐与日常餐食的谷物搭配。",
  priceCny: 85,
  officialPriceCny: 85,
  salesText: "已售 10018",
  collectionCount: 2320,
  badges: ["全粒燕麦", "快煮易搭配", "源自澳洲"],
  galleryMode: "poster",
  theme: {
    forest: "#514019",
    forestDeep: "#35270c",
    green: "#987128",
    greenSoft: "#f6ebcb",
    heroBg: "#fff9e9",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_40609_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40609_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40609_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40609_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHOLE GRAIN OATS",
    title: "全粒压片，日常谷物搭配",
    description:
      "从澳洲燕麦到一碗热燕麦，冲泡、微波与煮食三种方式，按自己的早餐节奏选择。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "整粒压片工艺",
      description:
        "官方资料标示保留麦壳、胚乳与胚芽，制成片型完整的全粒燕麦片。",
    },
    {
      icon: "package",
      title: "澳洲燕麦原料",
      description:
        "原料来自澳大利亚；配料表标示为澳洲燕麦，适合家庭日常谷物搭配。",
    },
    {
      icon: "flask",
      title: "三种加热方式",
      description:
        "可用沸水或热牛奶冲泡，也可微波加热、煮食；冲泡即食建议等待 5 分钟。",
    },
  ],
  story: {
    kicker: "GRAIN IN EVERYDAY",
    title: "把全粒燕麦，放进日常餐桌",
    description:
      "燕麦片可搭配牛奶、水果或坚果；早餐、加餐与日常餐食，都能安排一份谷物搭配。",
    note: "整粒压片与扎实口感，让燕麦片不只适合热煮。冲泡、微波与煮食三种方式，为家庭餐桌留出简单的搭配空间。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每 100g 营养成分",
    unit: "每 100g / 配料",
    note: "营养数据整理自官方详情长图；实际营养成分以到货包装标示为准。",
    items: [
      { label: "配料", value: "澳洲燕麦", note: "官方配料表标示" },
      { label: "能量", value: "1717 kJ", note: "每 100g" },
      { label: "蛋白质", value: "11.5 g", note: "每 100g" },
      { label: "脂肪", value: "9.3 g", note: "每 100g" },
      { label: "碳水化合物", value: "65.0 g", note: "每 100g" },
      { label: "膳食纤维", value: "9.1 g", note: "每 100g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、包装规格和保存注意事项，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用边界",
  },
  closing: {
    kicker: "A GRAIN FOR EVERYDAY",
    title: "把全粒燕麦，放进日常餐桌。",
    description: "从早餐到加餐，用一份简单的谷物搭配，留一点时间给自己。",
  },
  specs: [
    { label: "商品编号", value: "40609" },
    { label: "品牌", value: "植物因子 PLANTFACTOR" },
    { label: "产品名称", value: "植物因子全粒快煮纯燕麦片家庭装" },
    { label: "净含量", value: "1.5kg/包" },
    { label: "产品类型", value: "纯燕麦片" },
    { label: "配料", value: "澳洲燕麦" },
    { label: "燕麦原料来源", value: "澳大利亚" },
    { label: "加工工艺", value: "整粒压片，片厚度 0.6–0.7mm" },
    {
      label: "每 100g 营养",
      value: "能量 1717kJ，蛋白质 11.5g，脂肪 9.3g，碳水化合物 65.0g，膳食纤维 9.1g",
    },
    {
      label: "页面包装规格",
      value: "官方页面标示 2 包；单包净含量 1.5kg，实际组合以包装标示为准",
    },
    {
      label: "食用方法",
      value: "沸水或热牛奶冲泡 5 分钟；微波加热 1–2 分钟；煮食 2–3 分钟",
    },
    {
      label: "保存方法",
      value: "密封、避潮；具体保存条件与保质期以包装标示为准",
    },
    { label: "官方定价", value: "¥85.00" },
  ],
  usage:
    "冲泡：加入沸水或热牛奶，搅拌均匀，等待 5 分钟后食用。微波：加入水或牛奶后，放入微波炉高温加热 1–2 分钟，取出搅拌均匀。煮食：将适量水或牛奶煮沸，加入麦片煮 2–3 分钟即可食用。加热时请注意防烫。",
  storage:
    "密封保存，避免受潮，存放于阴凉干燥处；开袋后请及时密封。具体保存条件与保质期以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品或保健食品。配料含燕麦，对燕麦过敏者不宜食用；其他特殊人群食用前请咨询专业人士。",
  suitableFor: "希望把全粒燕麦片纳入早餐、加餐或日常家庭餐食的人群。",
  notSuitableFor:
    "对燕麦过敏者不宜食用；其他特殊人群食用前请咨询专业人士，具体适用人群以包装标示为准。",
  skus: [
    {
      id: "amway-product-40609-1-5kg",
      name: "家庭装 · 1.5kg/包",
      subtitle: "澳洲燕麦 · 全粒快煮",
      priceCny: 85,
      netContentText: "1.5kg/包",
      unitLabel: "包",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40609",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

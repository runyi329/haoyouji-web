import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42173_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42173";

export const amwayProduct42173: AmwayProduct = {
  key: "amway-product-42173",
  skuCode: "42173",
  status: "preview",
  brand: "CHO",
  brandEn: "CHO",
  category: "营养早餐",
  name: "CHO厨房套装",
  shortName: "CHO厨房套装",
  subtitle: "把厨房小装备收进一盒",
  description:
    "CHO厨房套装将隔热手套、围裙、磁吸留言板、PVC桌垫、贴纸和双面砧板收进一套厨房礼盒。官方资料聚焦备餐、家庭用餐与亲子互动场景，也适合作为厨房实用礼盒。",
  priceCny: 159,
  officialPriceCny: 159,
  salesText: "已售 36",
  collectionCount: 271,
  badges: ["厨房礼盒", "双面砧板", "可拆擦手巾"],
  galleryMode: "poster",
  theme: {
    forest: "#24592f",
    forestDeep: "#183f22",
    green: "#5e9c32",
    greenSoft: "#e7f1d9",
    heroBg: "#f4f8ee",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42173_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_42173_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42173_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42173_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "CHO KITCHEN SET",
    title: "六类配件，陪伴厨房日常",
    description: "从备餐到用餐，把防护、菜单记录与餐桌配件收进同一个礼盒。",
  },
  highlights: [
    {
      icon: "shield",
      title: "手套与围裙组合",
      description:
        "隔热手套为 1 对，含棉外层、聚酯纤维内里和硅胶隔热层；围裙为 1 条，带可拆卸擦手巾及双插袋。",
    },
    {
      icon: "package",
      title: "留言板与贴纸",
      description:
        "磁吸留言板为 1 块覆膜软磁材质，可擦写；另含 1 张 20 个关键期贴纸，适合记录菜单或作日常装饰。",
    },
    {
      icon: "droplets",
      title: "砧板与防水桌垫",
      description:
        "双面砧板为食品级 PP 材质，官方标示重量 183g，边缘带挂孔；桌垫为 PVC 材质，官方说明具有隔水隔油特性。",
    },
  ],
  story: {
    kicker: "KITCHEN EVERYDAY",
    title: "让厨房里的准备，更从容一点",
    description:
      "把今日菜单写在留言板上，系上围裙、戴好手套准备食材；用餐时铺上桌垫，亲子时间也可一起用砧板准备水果。",
    note: "这套厨房礼盒包含 6 类核心配件，既照顾备餐与用餐时的日常需要，也可作为送给爱下厨家人的实用礼物。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "SIX ESSENTIALS",
    title: "六类核心配件",
    unit: "套装清单",
    note: "数量与材质整理自官方产品信息图；礼盒内另有装饰性信纸，不计入核心产品。",
    items: [
      { label: "磁吸留言板", value: "1 块", note: "覆膜软磁材质，可擦写" },
      { label: "隔热手套", value: "1 对", note: "棉外层、聚酯纤维内里、硅胶隔热层" },
      { label: "围裙", value: "1 条", note: "棉＋聚酯纤维，可拆擦手巾、双插袋" },
      { label: "PVC 桌垫", value: "1 张", note: "官方说明：隔水隔油、耐磨耐刮" },
      { label: "关键期贴纸", value: "1 张", note: "20 个关键期图案" },
      { label: "双面砧板", value: "1 块", note: "食品级 PP 材质，官方标示重量 183g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一套厨房配件礼盒，请按各配件用途使用，并注意砧板、桌垫与贴纸的清洁和粘贴提示。",
    usageTitle: "怎么使用",
    storageTitle: "怎么保存",
    warningTitle: "清洁与粘贴注意",
  },
  closing: {
    kicker: "A THOUGHTFUL KITCHEN GIFT",
    title: "把厨房里的心意，收进一份礼物。",
    description: "六类小装备，陪伴备餐、家庭用餐与亲子互动，也为日常菜单记录添一处位置。",
  },
  specs: [
    { label: "商品编号", value: "42173" },
    { label: "品牌", value: "CHO" },
    { label: "产品名称", value: "CHO厨房套装" },
    { label: "净含量", value: "1 件（套装含 6 类核心配件）" },
    { label: "产品类型", value: "厨房配件套装（礼盒）" },
    {
      label: "使用方法",
      value: "按配件用途分别使用；砧板建议生熟分开，用后及时清洗并悬挂晾干",
    },
    { label: "保存方法", value: "使用后清洗并晾干，保持干燥；具体保存方法以包装标示为准" },
    { label: "官方定价", value: "¥159.00" },
    { label: "礼盒尺寸", value: "32 × 23 × 8 cm" },
    {
      label: "套装内容",
      value: "磁吸留言板 1 块、隔热手套 1 对、围裙 1 条、PVC桌垫 1 张、20个关键期贴纸 1 张、双面砧板 1 块",
    },
    { label: "隔热手套材质", value: "棉外层、聚酯纤维内里、硅胶隔热层" },
    { label: "围裙设计", value: "棉＋聚酯纤维；可拆卸擦手巾、双插袋" },
    { label: "砧板材质与重量", value: "食品级 PP 材质；官方标示重量 183g；双面设计，带挂孔" },
    { label: "桌垫材质", value: "PVC" },
    { label: "其他包装配件", value: "装饰性信纸 1 张，不计入核心产品" },
  ],
  usage:
    "磁吸留言板可用于书写菜单与备忘；围裙可配合可拆卸擦手巾使用。双面砧板建议按生熟用途分开，用后及时清洗并悬挂晾干；桌垫按用途铺放，清洁时避免使用酒精或挥发性溶剂。",
  storage: "使用后清洗并晾干，保持干燥；具体保存方法以包装标示为准。",
  warning:
    "砧板建议生熟分开使用，用后请及时清洗并悬挂晾干，保持干燥。桌垫避免用酒精或任何挥发性溶剂擦拭清洁。围裙擦手巾可拆卸，建议定期清洗，保持卫生清爽。贴纸粘贴前请确保表面干燥平整，粘贴后不宜反复撕贴。",
  suitableFor: "需要厨房防护、菜单记录与餐桌配件，或希望准备实用厨房礼盒的家庭。",
  notSuitableFor: "桌垫不宜使用酒精或挥发性溶剂擦拭清洁；贴纸粘贴后不宜反复撕贴，具体不适用场景以包装标示为准。",
  skus: [
    {
      id: "amway-product-42173-kit",
      name: "CHO厨房套装",
      subtitle: "礼盒含 6 类核心配件",
      priceCny: 159,
      netContentText: "1 件（6 类配件）",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42173",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

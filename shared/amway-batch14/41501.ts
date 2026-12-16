import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41501_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41501";

export const amwayProduct41501: AmwayProduct = {
  key: "amway-product-41501",
  skuCode: "41501",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤混合营养代餐（玉米口味）",
  shortName: "营养代餐玉米",
  subtitle: "15种营养，清香玉米",
  description:
    "以大豆蛋白为蛋白质来源，搭配燕麦片、燕麦纤维与菊粉，含15种优质营养成分，包装标示每包能量113千卡。清香玉米口味的即食谷物，每包净含量30克，可冲调饮用，也可在两餐间隔食用。",
  priceCny: 290,
  officialPriceCny: 290,
  salesText: "已售 1176",
  collectionCount: 0,
  badges: ["3优营养", "15种优质营养", "0反式脂肪酸"],
  galleryMode: "poster",
  theme: {
    forest: "#285f40",
    forestDeep: "#174b32",
    green: "#65a34b",
    greenSoft: "#e9f3df",
    heroBg: "#f6faf5",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41501_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41501_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41501_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41501_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "把营养代餐，做得更清晰",
    description:
      "从营养组成到冲调用量，官方产品资料逐一说明，让日常膳食选择有更具体的参考。",
  },
  highlights: [
    {
      icon: "flask",
      title: "15种优质营养",
      description:
        "官方资料标示含15种优质营养成分，涵盖蛋白质、维生素、矿物质与膳食纤维。",
    },
    {
      icon: "leaf",
      title: "清香玉米，植物蛋白",
      description:
        "以大豆分离蛋白为蛋白质来源，搭配燕麦片、燕麦纤维与菊粉，口味为清香玉米味。",
    },
    {
      icon: "package",
      title: "30克小包，热水冲调",
      description:
        "每包30克，加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐食用，也可在两餐间隔食用。",
    },
  ],
  story: {
    kicker: "EVERYDAY NUTRITION",
    title: "忙到两餐之间，也能准备一杯",
    description:
      "把一包营养粉倒入杯中，加入150毫升热水，摇匀后就是一杯清香玉米口味饮品。",
    note: "乐纤混合营养代餐以冲调谷物食品的形式，为随餐或两餐间隔补充食品提供一种选择。官方页面建议关注吃动平衡；产品为普通食品，仍需保持均衡饮食，不能替代特殊医学用途配方食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "官方营养标示",
    unit: "每28.5克（详情标示）",
    note: "数据来自官方详情营养表，标示食用量为28.5克；本商品规格为30克/包×18包，不将两种标示数值直接换算，实际营养值以包装标示为准。",
    items: [
      { label: "蛋白质", value: "8.0克", note: "每28.5克；NRV 13%" },
      { label: "脂肪", value: "2.4克", note: "每28.5克；NRV 4%" },
      { label: "碳水化合物", value: "12.0克", note: "每28.5克；NRV 4%" },
      { label: "膳食纤维", value: "3.0克", note: "每28.5克；NRV 12%" },
      { label: "钠", value: "240毫克", note: "每28.5克；NRV 12%" },
      { label: "反式脂肪酸", value: "0克", note: "每28.5克；以官方营养表标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冲调方法、贮存条件与致敏信息，请先核对；本商品规格为30克/包×18包。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "食用前注意",
  },
  closing: {
    kicker: "A BALANCED EVERYDAY",
    title: "一杯冲调谷物，安排在两餐之间。",
    description: "按包装标示准备热水与用量，配合均衡饮食与规律运动。",
  },
  specs: [
    { label: "商品编号", value: "41501" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤混合营养代餐（玉米口味）" },
    { label: "净含量", value: "30克/包×18包" },
    { label: "产品类型", value: "即食谷物（其他冲调谷物制品）" },
    { label: "口味", value: "清香玉米味" },
    { label: "营养特点", value: "包装标示含15种优质营养成分，每包能量113千卡" },
    {
      label: "主要原料",
      value: "大豆分离蛋白、燕麦片、燕麦纤维、菊粉等；完整配料以包装标示为准",
    },
    { label: "食用方法", value: "每包加入150毫升热水，使用摇摇杯摇匀后饮用" },
    { label: "食用场景", value: "可随餐食用，也可在两餐间隔食用" },
    { label: "致敏信息", value: "含牛奶成分" },
    { label: "保存方法", value: "密封存放于阴凉干燥处，避免受潮；具体条件以包装标示为准" },
    { label: "官方定价", value: "¥290.00" },
  ],
  usage:
    "将一包营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用。可随餐食用，也可在两餐间隔食用；请按包装标示食用。",
  storage:
    "密封存放于阴凉干燥处，避免受潮。开袋后请尽快食用，具体保存条件以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品，不能代替药物或均衡饮食。本品含牛奶成分，对相关成分过敏者请勿食用；如食用后出现不适，请停止食用并咨询专业人士。请置于儿童触及不到的地方，按包装标示食用。",
  suitableFor:
    "适合作为日常膳食中随餐或两餐间隔食用的冲调谷物食品。",
  notSuitableFor:
    "对本品成分过敏者不宜食用；本品含牛奶成分。需要特殊营养管理的人群请先咨询专业人士。",
  skus: [
    {
      id: "amway-product-41501-30g-18",
      name: "30克/包×18包",
      subtitle: "清香玉米味 · 冲调谷物食品",
      priceCny: 290,
      netContentText: "30克/包×18包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41501",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

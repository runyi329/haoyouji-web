import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41500_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41500";

export const amwayProduct41500: AmwayProduct = {
  key: "amway-product-41500",
  skuCode: "41500",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤混合营养代餐（香草口味）",
  shortName: "营养代餐香草",
  subtitle: "香草口味，冲调代餐",
  description:
    "乐纤混合营养代餐（香草口味）为固体饮料，每盒含18包，每包净含量28.5克，包装标注15种优质营养成分。配料包含大豆分离蛋白、植物脂肪粉、膳食纤维及维生素、矿物质预混物，取1包加入150毫升热水，摇匀后饮用，可随餐食用，也可在两餐间隔食用。",
  priceCny: 290,
  officialPriceCny: 290,
  salesText: "已售 1440",
  collectionCount: 2,
  badges: ["15种营养", "双重膳食纤维", "150毫升热水冲调"],
  galleryMode: "poster",
  theme: {
    forest: "#245c3c",
    forestDeep: "#183c2b",
    green: "#3c8c50",
    greenSoft: "#edf6e5",
    heroBg: "#f2faf7",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41500_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41500_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41500_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41500_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "BODYKEY NUTRITION",
    title: "一包冲调，搭配日常膳食",
    description:
      "香草口味固体饮料，包装标注15种优质营养成分；按包装标示冲调，随餐或两餐间隔食用。",
  },
  highlights: [
    {
      icon: "flask",
      title: "15种优质营养成分",
      description:
        "包装标注含15种优质营养成分，涵盖蛋白质、膳食纤维、维生素与矿物质，每包净含量28.5克。",
    },
    {
      icon: "leaf",
      title: "双重膳食纤维",
      description:
        "配料包含抗性糊精、菊粉与燕麦纤维；官方说明双重膳食纤维指可溶性和不溶性膳食纤维，每包标注膳食纤维3.1克。",
    },
    {
      icon: "package",
      title: "150毫升热水冲调",
      description:
        "取1包倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐食用，也可在两餐间隔食用。",
    },
  ],
  story: {
    kicker: "SHAKE & PAIR",
    title: "冲调一包，搭配日常饮食",
    description:
      "取一包营养代餐粉，加入150毫升热水，用摇摇杯摇匀；香草口味，可随餐食用，也可在两餐间隔冲调。",
    note: "产品将蛋白质、膳食纤维与维生素、矿物质预混物装进独立小包，每包净含量28.5克。食用时应与其他日常膳食搭配，不宜单独替代一餐食用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每包规格与营养标示",
    unit: "每包（28.5克）",
    note: "净含量与每盒包数来自官方商品页；能量、蛋白质、膳食纤维和反式脂肪酸数值整理自官方营养标签，具体以包装标示为准。",
    items: [
      { label: "每包净含量", value: "28.5 g", note: "每包28.5克，每盒18包" },
      { label: "优质营养成分", value: "15 种", note: "包装正面标示" },
      { label: "能量", value: "105 千卡", note: "包装正面标示，每包" },
      { label: "蛋白质", value: "8.0 g", note: "每28.5克包，以包装标示为准" },
      { label: "膳食纤维", value: "3.1 g", note: "每28.5克包，以包装标示为准" },
      { label: "反式脂肪酸", value: "0 g", note: "每28.5克包，以包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冲调水量、贮存方法与食用边界，请按包装标示确认。请与其他日常膳食搭配食用，不宜单独替代一餐食用。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "食用边界与致敏原",
  },
  closing: {
    kicker: "PAIR YOUR DAILY MEALS",
    title: "把冲调放进日常，也把其他膳食安排好。",
    description: "一包28.5克，加入150毫升热水摇匀；香草口味，随餐或两餐间隔食用。",
  },
  specs: [
    { label: "商品编号", value: "41500" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤混合营养代餐（香草口味）" },
    { label: "净含量", value: "28.5克/包 × 18包" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "主要原料",
      value: "大豆分离蛋白、植物脂肪粉、抗性糊精、菊粉、燕麦纤维；完整配料见下一条",
    },
    {
      label: "配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、麦芽糊精、麦芽糖醇、植物脂肪粉（麦芽糊精、食用植物调和油、大豆分离蛋白、阿拉伯胶、柠檬酸钾、磷脂）、抗性糊精、菊粉、燕麦纤维、矿物质预混物（碳酸钙、麦芽糊精、碳酸镁、富马酸亚铁、硫酸锌）、维生素预混物（L-抗坏血酸、麦芽糊精、烟酰胺、醋酸维生素A、叶酸、盐酸硫胺素、核黄素）、磷脂、阿拉伯胶、食品用香精、甜菊糖苷",
    },
    { label: "营养成分", value: "每包：蛋白质8.0克、膳食纤维3.1克、反式脂肪酸0克，以包装标示为准" },
    { label: "使用方法", value: "取1包加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐食用，也可在两餐间隔食用" },
    { label: "保存方法", value: "具体贮存条件以包装标示为准" },
    { label: "致敏原信息", value: "含牛奶成分；完整致敏原信息以包装标示为准" },
    { label: "食用边界", value: "与其他日常膳食搭配，不宜单独替代一餐食用" },
    { label: "官方定价", value: "¥290.00" },
  ],
  usage:
    "取1包乐纤混合营养代餐（香草口味）倒入杯中，加入150毫升热水，使用摇摇杯充分摇匀后饮用。可随餐食用，也可在两餐间隔食用；请与其他日常膳食搭配，不宜单独替代一餐食用。",
  storage:
    "具体贮存条件、保质期与开封后食用要求，请以包装标示为准。",
  warning:
    "本品为固体饮料，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请与其他日常膳食搭配，不宜单独替代一餐食用；本品含牛奶成分，具体致敏原及不适宜人群信息以包装标示为准。",
  suitableFor:
    "按自身膳食安排选择冲调固体饮料的人群；具体适用人群与食用安排以包装标示为准。",
  notSuitableFor:
    "具体不适宜人群以包装标示为准；本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。",
  skus: [
    {
      id: "amway-product-41500-28.5g-18",
      name: "28.5克/包 × 18包",
      subtitle: "香草口味 · 固体饮料",
      priceCny: 290,
      netContentText: "28.5克/包x18包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41500",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42118_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42118";

export const amwayProduct42118: AmwayProduct = {
  key: "amway-product-42118",
  skuCode: "42118",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤混合营养代餐（羽衣甘蓝奇异果口味）",
  shortName: "乐纤混合营养代餐 羽衣甘蓝奇",
  subtitle: "植物蛋白与双重膳食纤维",
  description:
    "乐纤混合营养代餐羽衣甘蓝奇异果口味每包28.5克，配方含植物蛋白、双重膳食纤维及维生素、矿物质。独立条包装，使用150毫升热水和摇摇杯冲调，适合作为日常代餐或加餐，具体食用安排以包装标示为准。",
  priceCny: 290,
  officialPriceCny: 290,
  salesText: "官网暂无销量数据",
  collectionCount: 804,
  badges: ["15种营养", "105千卡/包", "羽衣甘蓝奇异果"],
  galleryMode: "poster",
  theme: {
    forest: "#35664d",
    forestDeep: "#244c3c",
    green: "#639c42",
    greenSoft: "#edf4de",
    heroBg: "#f6f9ef",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42118_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_42118_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42118_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42118_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "BODYKEY NUTRITION",
    title: "把多种营养，冲进一杯代餐",
    description:
      "植物蛋白、双重膳食纤维，搭配维生素与矿物质；独立条包装，用150毫升热水和摇摇杯冲调。",
  },
  highlights: [
    {
      icon: "flask",
      title: "15种优质营养成分",
      description:
        "配方含植物蛋白、双重膳食纤维、维生素与矿物质，官方标注共15种优质营养成分；具体成分以包装标示为准。",
    },
    {
      icon: "droplets",
      title: "独立条包，热水冲调",
      description:
        "将一包营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用。",
    },
    {
      icon: "leaf",
      title: "植物蛋白与双重膳食纤维",
      description:
        "官方营养资料标注每包28.5克含蛋白质8.0克、膳食纤维3.1克。",
    },
  ],
  story: {
    kicker: "A DAILY MEAL MOMENT",
    title: "把一杯代餐，放进忙碌日常",
    description:
      "在办公桌旁，取出独立条包，倒入摇摇杯，加入150毫升热水，摇匀后即可饮用。",
    note: "羽衣甘蓝奇异果口味每包28.5克，独立小包装便于随身携带。用于代餐或加餐场景时，请按包装标示安排食用；本品不是特殊医学用途配方食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUTRITION",
    title: "每包营养与冲调量",
    unit: "每28.5克/包",
    note: "营养数据整理自官方营养表；具体成分与标示以到货包装为准。",
    items: [
      { label: "净含量", value: "28.5克/包", note: "每盒18包" },
      { label: "优质营养成分", value: "15种", note: "官方产品标注" },
      { label: "蛋白质", value: "8.0克", note: "每包28.5克" },
      { label: "膳食纤维", value: "3.1克", note: "每包28.5克" },
      { label: "能量", value: "105千卡", note: "每包28.5克" },
      { label: "维生素与矿物质", value: "共11种", note: "6种维生素、5种矿物质" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "冲调量、食用安排、保存条件与食品边界，请先确认。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "KALE, KIWI, EVERYDAY",
    title: "让羽衣甘蓝奇异果味，陪伴日常。",
    description: "独立条包装，150毫升热水冲调；按包装标示安排代餐或加餐。",
  },
  specs: [
    { label: "商品编号", value: "42118" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤混合营养代餐（羽衣甘蓝奇异果口味）" },
    { label: "净含量", value: "28.5克/包×18包" },
    { label: "产品类型", value: "固体饮料" },
    { label: "口味", value: "羽衣甘蓝奇异果口味" },
    { label: "优质营养成分", value: "15种（以包装标示为准）" },
    {
      label: "食用方法",
      value: "取一包营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐或两餐间隔食用，具体频次以包装标示为准",
    },
    {
      label: "保存方法",
      value: "密封，置于30℃以下的阴凉干燥处，避免阳光直射；开封后请尽快食用",
    },
    { label: "保质期", value: "18个月（以包装标示为准）" },
    { label: "生产日期", value: "见包装盒底" },
    {
      label: "注意事项",
      value: "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品",
    },
    { label: "官方定价", value: "¥290.00" },
  ],
  usage:
    "取一包营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用。可随餐食用，也可两餐间隔食用，具体频次与食用安排以包装标示为准。",
  storage:
    "密封，存放于30℃以下的阴凉干燥处，避免阳光直射。开封后请尽快食用，生产日期及保质期见包装标示。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按包装标示食用，具体成分与标示以到货包装为准。",
  suitableFor:
    "适合作为日常代餐或加餐冲调食用的人群；具体食用安排请结合自身日常饮食并遵循包装标示。",
  notSuitableFor:
    "需要特殊医学用途配方食品、婴幼儿配方食品或保健食品的人群，不能以本品替代上述特殊食品。",
  skus: [
    {
      id: "amway-product-42118-28.5g-18",
      name: "羽衣甘蓝奇异果口味 · 18包",
      subtitle: "独立条包装 · 每包28.5克 · 固体饮料",
      priceCny: 290,
      netContentText: "28.5克/包×18包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42118",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

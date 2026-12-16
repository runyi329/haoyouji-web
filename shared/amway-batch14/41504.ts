import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41504_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41504";

export const amwayProduct41504: AmwayProduct = {
  key: "amway-product-41504",
  skuCode: "41504",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤®混合营养代餐大罐装（黄桃口味）",
  shortName: "乐纤大罐黄桃",
  subtitle: "黄桃口味的混合营养代餐",
  description:
    "以大豆分离蛋白为基础，搭配麦芽糊精、燕麦纤维与维生素、矿物质预混物，提供蛋白质和膳食纤维。黄桃口味固体饮料，每罐净含量798g，按说明冲调即可食用。",
  priceCny: 439,
  officialPriceCny: 439,
  salesText: "已售 2057",
  collectionCount: 13,
  badges: ["植物蛋白", "双重膳食纤维", "黄桃口味"],
  galleryMode: "poster",
  theme: {
    forest: "#31503f",
    forestDeep: "#24372d",
    green: "#bc762f",
    greenSoft: "#f4e5d2",
    heroBg: "#f5fbfc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41504_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41504_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41504_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41504_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "混合营养，日常代餐",
    description:
      "以植物蛋白与膳食纤维为配料基础，搭配维生素和矿物质，黄桃口味按说明冲调。",
  },
  highlights: [
    {
      icon: "flask",
      title: "纯植物蛋白",
      description:
        "大豆分离蛋白是本品的主要蛋白来源。官方营养表标示每28.5g含蛋白质8.0g，具体以包装标示为准。",
    },
    {
      icon: "leaf",
      title: "双重膳食纤维",
      description:
        "配料搭配抗性糊精、菊粉与燕麦纤维。官方营养表标示每28.5g含膳食纤维3.1g，具体以包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "黄桃口味，冲调食用",
      description:
        "将营养粉倒入杯中，加入150毫升热水冲调，使用摇摇杯摇匀后饮用。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把一份代餐，冲进日常里",
    description:
      "取营养粉加入杯中，注入150毫升热水，用摇摇杯摇匀；按需要随餐食用，或安排在两餐间隔。",
    note: "乐纤混合营养代餐以大豆分离蛋白、膳食纤维及维生素、矿物质预混物为基础，采用黄桃口味。它是一般固体饮料，日常食用请结合实际饮食安排，不能代替特殊医学用途配方食品等特殊食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份营养参考",
    unit: "每28.5g",
    note: "数据整理自官方黄桃口味营养表；每份28.5g，即2勺，具体以包装标示为准。",
    items: [
      { label: "蛋白质", value: "8.0g", note: "每28.5g" },
      { label: "膳食纤维", value: "3.1g", note: "每28.5g" },
      { label: "能量", value: "442kJ", note: "每28.5g" },
      { label: "脂肪", value: "2.3g", note: "每28.5g" },
      { label: "碳水化合物", value: "9.7g", note: "每28.5g" },
      { label: "糖", value: "0.9g", note: "每28.5g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本品为普通固体饮料；食用方法、保存方式与特殊人群食用边界，请先确认。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "食用边界",
  },
  closing: {
    kicker: "AN EVERYDAY MEAL",
    title: "黄桃口味，按说明冲一杯。",
    description: "在需要安排一份代餐的时候，按包装标示冲调食用。",
  },
  specs: [
    { label: "商品编号", value: "41504" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤®混合营养代餐大罐装（黄桃口味）" },
    { label: "净含量", value: "798g/罐" },
    { label: "产品类型", value: "固体饮料" },
    { label: "口味", value: "黄桃口味" },
    { label: "每份规格", value: "28.5g（2勺）" },
    {
      label: "使用方法",
      value: "每份加入150毫升热水冲调，使用摇摇杯摇匀后饮用；可随餐或两餐间隔食用",
    },
    {
      label: "保存方法",
      value: "请按包装标示贮存；具体贮存条件及开封后的食用期限以包装标示为准",
    },
    { label: "官方定价", value: "¥439.00" },
  ],
  usage:
    "取2勺（28.5g）营养粉倒入杯中，加入150毫升热水冲调，使用摇摇杯摇匀后饮用。可随餐食用，也可在两餐间隔食用。",
  storage: "保存条件与开封后的食用期限，请以包装标示为准。",
  warning:
    "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按包装标示的食用方法食用，特殊人群食用前请咨询专业人士。",
  suitableFor: "希望按说明冲调固体饮料、安排日常代餐的人群，具体适用人群以包装标示为准。",
  notSuitableFor: "具体不适宜人群及食用限制以包装标示为准；特殊人群食用前请咨询专业人士。",
  skus: [
    {
      id: "amway-product-41504-798g",
      name: "798g/罐 黄桃口味",
      subtitle: "固体饮料 · 每份28.5g",
      priceCny: 439,
      netContentText: "798g/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41504",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

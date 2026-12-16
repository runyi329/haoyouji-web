import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41503_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41503";

export const amwayProduct41503: AmwayProduct = {
  key: "amway-product-41503",
  skuCode: "41503",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤®混合营养代餐大罐装（巧克力口味）",
  shortName: "乐纤罐巧克力",
  subtitle: "巧克力口味，2勺冲调",
  description:
    "以大豆分离蛋白、麦芽糊精与燕麦纤维等为原料，加入菊粉、可可粉及维生素、矿物质预混物，提供巧克力口味营养粉。每份28.5g，加入150毫升热水，用摇摇杯摇匀，可随餐或两餐间隔食用。",
  priceCny: 439,
  officialPriceCny: 439,
  salesText: "已售 1313",
  collectionCount: 34,
  badges: ["巧克力口味", "15种优质营养", "低GI认证"],
  galleryMode: "poster",
  theme: {
    forest: "#5a3927",
    forestDeep: "#372317",
    green: "#a36b3e",
    greenSoft: "#f3e8dc",
    heroBg: "#fcf7f0",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41503_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41503_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41503_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41503_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "PRODUCT HIGHLIGHTS",
    title: "把营养粉，冲进日常里",
    description:
      "蛋白质、膳食纤维与多种维生素、矿物质，搭配巧克力口味，冲调方式简单明确。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "每份含蛋白质8.0g",
      description: "以大豆分离蛋白为蛋白来源；官方营养表标注每份28.5g含蛋白质8.0g。",
    },
    {
      icon: "flask",
      title: "每份含膳食纤维3.1g",
      description: "配方加入燕麦纤维与菊粉，官方营养表标注每份28.5g含膳食纤维3.1g。",
    },
    {
      icon: "shield",
      title: "官方提供低GI认证信息",
      description: "官方详情展示低GI、低GL认证标识，并列有相关检测资料；食用安排以包装标示为准。",
    },
  ],
  story: {
    kicker: "DAILY NUTRITION",
    title: "热水一冲，摇匀饮用",
    description:
      "将营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀，即可饮用；可随餐食用，也可在两餐间隔食用。",
    note:
      "乐纤混合营养代餐大罐装净含量为798g/罐，官方标注每份28.5g（2勺），提供巧克力口味。适合有反复冲调需求的日常营养粉使用场景，具体食用安排与保存要求请以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION FACTS",
    title: "每份营养资料",
    unit: "每28.5g",
    note:
      "营养数据整理自官方详情长图的每28.5g营养表；完整配方、净含量及食用要求以包装标示为准。",
    items: [
      { label: "每份规格", value: "28.5g", note: "官方标注为2勺" },
      { label: "蛋白质", value: "8.0g", note: "每份28.5g" },
      { label: "膳食纤维", value: "3.1g", note: "每份28.5g" },
      { label: "能量", value: "442kJ", note: "每份28.5g" },
      { label: "反式脂肪酸", value: "0g", note: "每份28.5g" },
      { label: "营养组合", value: "15种优质营养", note: "官方详情列示蛋白质、脂肪、膳食纤维、维生素和矿物质" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "核对冲调用量、保存要求与食用边界，再安排日常冲调。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "食用前注意",
  },
  closing: {
    kicker: "A SIMPLE NUTRITION ROUTINE",
    title: "把日常营养，冲成一杯。",
    description: "按包装标示用量与食用安排，选择随餐或两餐间隔饮用。",
  },
  specs: [
    { label: "商品编号", value: "41503" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤®混合营养代餐大罐装（巧克力口味）" },
    { label: "净含量", value: "798g/罐" },
    { label: "产品类型", value: "固体饮料" },
    { label: "口味", value: "巧克力口味" },
    {
      label: "配料概要",
      value:
        "大豆分离蛋白、麦芽糊精、燕麦纤维、菊粉、可可粉及维生素、矿物质预混物等；完整配料以包装标示为准",
    },
    { label: "每份规格", value: "28.5g（2勺）" },
    {
      label: "使用方法",
      value: "每份28.5g（2勺），加入150毫升热水，摇匀后饮用；可随餐或两餐间隔食用",
    },
    { label: "保存方法", value: "按包装标示的贮存条件保存，具体以包装标示为准" },
    { label: "保质期", value: "18个月" },
    { label: "过敏原信息", value: "含牛奶、乳糖成分" },
    { label: "官方定价", value: "¥439.00" },
  ],
  usage:
    "每份28.5g（2勺）。将营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐食用，也可在两餐间隔食用。",
  storage: "请按包装标示的贮存条件保存；保质期为18个月。",
  warning:
    "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。含牛奶、乳糖成分；完整配料及食用注意事项以包装标示为准。",
  suitableFor:
    "需要便捷冲调营养粉、关注日常蛋白质与膳食纤维补充的人群；实际食用安排以包装标示为准。",
  notSuitableFor:
    "对本品任一成分过敏者不宜食用；有特殊营养需求的人群，食用前请先咨询专业人士。",
  skus: [
    {
      id: "amway-product-41503-798g",
      name: "798g/罐",
      subtitle: "巧克力口味 · 15种优质营养",
      priceCny: 439,
      netContentText: "798g/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41503",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

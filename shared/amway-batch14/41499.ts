import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41499_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41499";

export const amwayProduct41499: AmwayProduct = {
  key: "amway-product-41499",
  skuCode: "41499",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤混合营养代餐（黄桃口味）",
  shortName: "营养代餐黄桃",
  subtitle: "15种营养，黄桃好冲调",
  description:
    "乐纤混合营养代餐（黄桃口味）为固体饮料，每包净含量28.5克，每盒18包，每包能量约105千卡。以大豆分离蛋白、植物脂肪粉与膳食纤维等配料组成，加入150毫升热水、摇匀后饮用。",
  priceCny: 290,
  officialPriceCny: 290,
  salesText: "已售 1364",
  collectionCount: 2,
  badges: ["3优营养", "低负担配方", "黄桃口味"],
  galleryMode: "poster",
  theme: {
    forest: "#7a5421",
    forestDeep: "#503512",
    green: "#b7812d",
    greenSoft: "#f6eed9",
    heroBg: "#fdf9ef",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41499_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41499_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41499_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41499_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "把营养搭配，放进一杯冲调日常",
    description:
      "黄桃口味营养粉装入独立条包，冲调前先确认规格与用量，按包装标示搭配日常饮食。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "15种优质营养成分",
      description:
        "官方资料列出蛋白质、膳食纤维、多种维生素与矿物质，营养组成包括纯植物蛋白和双重膳食纤维。",
    },
    {
      icon: "package",
      title: "每包约105千卡",
      description:
        "每包净含量28.5克，每盒18包；每28.5克能量为442kJ，按官方资料标示，每包约105千卡。",
    },
    {
      icon: "flask",
      title: "黄桃口味，摇匀饮用",
      description:
        "将营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐食用，也可在两餐间隔食用。",
    },
  ],
  story: {
    kicker: "A SIMPLE MEAL MOMENT",
    title: "一杯黄桃口味，两餐之间的选择",
    description:
      "把营养粉倒入杯中，加入150毫升热水，摇匀后慢慢喝；让冲调饮品成为日常饮食的一种搭配。",
    note: "独立条包装载营养粉，配合摇摇杯即可完成冲调。官方资料将本品定位为乐纤混合营养代餐，不把一杯饮品当作日常膳食的全部。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION FACTS",
    title: "每包营养参考",
    unit: "每28.5g（每包）",
    note: "营养数据整理自官方营养成分表；单位按官方表换算标示，实际信息请以包装标示为准。",
    items: [
      { label: "蛋白质", value: "8.0 g", note: "每28.5g，NRV 13%" },
      { label: "膳食纤维", value: "3.1 g", note: "每28.5g，NRV 12%" },
      { label: "脂肪", value: "2.3 g", note: "每28.5g，NRV 4%" },
      { label: "反式脂肪酸", value: "0 g", note: "每28.5g" },
      { label: "钠", value: "171 mg", note: "每28.5g，NRV 9%" },
      { label: "维生素C", value: "22.8 mg", note: "每28.5g，NRV 23%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "请核对规格、冲调方法与特殊食品边界，并按包装标示食用。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么存",
    warningTitle: "食用前注意",
  },
  closing: {
    kicker: "KEEP THE EVERYDAY BALANCE",
    title: "冲一杯，给饮食搭配多一点选择。",
    description:
      "乐纤混合营养代餐（黄桃口味）以黄桃口味与独立条包，为两餐之间的饮食安排提供一种冲调方式。",
  },
  specs: [
    { label: "商品编号", value: "41499" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤混合营养代餐（黄桃口味）" },
    { label: "净含量", value: "28.5克/包 × 18包" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "主要配料",
      value: "大豆分离蛋白、磷脂、麦芽糊精、麦芽糖醇、植物脂肪粉、抗性糊精、菊粉、燕麦纤维等",
    },
    {
      label: "完整配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、麦芽糊精、麦芽糖醇、植物脂肪粉（麦芽糊精、食用植物调和油、大豆分离蛋白、阿拉伯胶、柠檬酸钾、磷脂）、抗性糊精、菊粉、燕麦纤维、矿物质预混物（碳酸钙、麦芽糊精、碳酸镁、富马酸亚铁、硫酸锌）、维生素预混物（L-抗坏血酸、麦芽糊精、烟酰胺、醋酸维生素A、叶酸、盐酸硫胺素、核黄素）、磷脂、阿拉伯胶、食品用香精、甜菊糖苷；完整配料以包装标示为准",
    },
    {
      label: "使用方法",
      value: "加入150毫升热水冲调，使用摇摇杯摇匀后饮用；可随餐或两餐间隔食用",
    },
    { label: "保存方法", value: "请按包装标示的条件贮存，避免受潮" },
    { label: "营养标示单位", value: "每28.5g（每包）" },
    { label: "特殊食品说明", value: "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品" },
    { label: "官方定价", value: "¥290.00" },
  ],
  usage:
    "将营养粉倒入杯中，加入150毫升热水，使用摇摇杯摇匀后饮用；可随餐食用，也可在两餐间隔食用。具体冲调方法与食用量请按包装标示。",
  storage:
    "请按包装标示的贮存条件保存，避免受潮；具体贮存温度、保质期及开封后的保存要求，请以包装标示为准。",
  warning:
    "本品为固体饮料，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按包装及页面标示食用；不适宜人群、每日食用量与注意事项请以包装标示为准。",
  suitableFor:
    "可作为两餐间隔的冲调饮品，或按包装建议与日常饮食搭配食用；具体适用人群请结合包装标示。",
  notSuitableFor:
    "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品；具体不适宜人群请以包装标示为准。",
  skus: [
    {
      id: "amway-product-41499-28-5g-18",
      name: "28.5克/包 × 18包",
      subtitle: "黄桃口味 · 固体饮料",
      priceCny: 290,
      netContentText: "28.5克/包 × 18包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41499",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

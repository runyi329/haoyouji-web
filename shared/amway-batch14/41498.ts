import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41498_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41498";

export const amwayProduct41498: AmwayProduct = {
  key: "amway-product-41498",
  skuCode: "41498",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤混合营养代餐（椰子口味）",
  shortName: "营养代餐椰子",
  subtitle: "椰子口味，营养代餐",
  description:
    "乐纤混合营养代餐椰子口味以植物蛋白、膳食纤维和维生素、矿物质为配方组成，每包28.5克含15种优质营养成分。独立小包装便于冲调，可取两勺营养粉加入150毫升热水，用摇摇杯摇匀后饮用。",
  priceCny: 290,
  officialPriceCny: 290,
  salesText: "已售 4418",
  collectionCount: 646,
  badges: ["15种营养", "105千卡/包", "椰子口味"],
  galleryMode: "poster",
  theme: {
    forest: "#285d46",
    forestDeep: "#174333",
    green: "#4a9158",
    greenSoft: "#e8f1de",
    heroBg: "#f7f8ed",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41498_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41498_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41498_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41498_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "BODYKEY NUTRITION",
    title: "把15种营养，冲进一杯代餐",
    description:
      "植物蛋白、膳食纤维、维生素与矿物质，搭配椰子口味；两勺营养粉，用150毫升热水冲调。",
  },
  highlights: [
    {
      icon: "flask",
      title: "15种优质营养成分",
      description:
        "配方含植物蛋白、膳食纤维、维生素和矿物质，官方标注每包含15种优质营养成分。",
    },
    {
      icon: "droplets",
      title: "椰子口味，热水冲调",
      description:
        "取两勺营养粉倒入杯中，加入150毫升热水，用摇摇杯摇匀后饮用。",
    },
    {
      icon: "leaf",
      title: "105千卡，0g反式脂肪",
      description:
        "椰子口味每包能量105千卡，官方营养表标注反式脂肪酸0g/包。",
    },
  ],
  story: {
    kicker: "A DAILY MEAL MOMENT",
    title: "忙碌日常，冲一杯营养代餐",
    description:
      "在办公室的午间，取出小包装，把营养粉倒进摇摇杯，加入热水，摇匀后就是一杯椰子口味代餐。",
    note: "这款代餐的椰子口味每包为28.5克，官方标注每包105千卡和15种优质营养成分；定位是日常营养代餐，不是特殊医学用途配方食品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "每包营养与冲调量",
    unit: "每28.5克/包",
    note: "每包28.5克，营养数据整理自官方椰子口味营养表；实际标示以到货包装为准。",
    items: [
      { label: "优质营养成分", value: "15种", note: "官方产品标注" },
      { label: "能量", value: "105千卡", note: "椰子口味，每包28.5克" },
      { label: "蛋白质", value: "8.0g", note: "每包28.5克" },
      { label: "膳食纤维", value: "3.1g", note: "每包28.5克" },
      { label: "反式脂肪酸", value: "0g", note: "每包28.5克" },
      { label: "净含量", value: "28.5克/包×18包", note: "每盒18包" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冲调方式、代餐食用场景和食品边界，请先确认；保存方法以到货包装标示为准。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "COCONUT, EVERYDAY",
    title: "把营养代餐，放进忙碌日常。",
    description:
      "椰子口味，热水冲调；可随餐食用，也可两餐间隔食用，按包装标示安排。",
  },
  specs: [
    { label: "商品编号", value: "41498" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤混合营养代餐（椰子口味）" },
    { label: "净含量", value: "28.5克/包×18包" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "主要配料",
      value:
        "大豆分离蛋白、麦芽糊精、植物脂肪粉、麦芽糖醇、抗性糊精、菊粉、燕麦纤维及维生素、矿物质预混物等；完整配料以包装标示为准",
    },
    { label: "营养成分", value: "每包28.5克含15种优质营养成分" },
    {
      label: "食用方法",
      value:
        "取两勺营养粉倒入杯中，加入150毫升热水，用摇摇杯摇匀后饮用；可随餐食用，也可两餐间隔食用",
    },
    { label: "保存方法", value: "以到货包装标示为准" },
    {
      label: "注意事项",
      value:
        "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品",
    },
    { label: "官方定价", value: "¥290.00" },
  ],
  usage:
    "取两勺营养粉倒入杯中，加入150毫升热水，用摇摇杯摇匀后饮用；可随餐食用，也可两餐间隔食用。食用频次请以包装标示为准。",
  storage:
    "请按到货包装标示的贮存条件保存，具体保存要求以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防、治疗功能。产品图文中的营养科普不代表产品功效，请按包装标示食用。",
  suitableFor: "需要冲调营养代餐或加餐场景的人群。",
  notSuitableFor:
    "需要特殊医学用途配方食品、婴幼儿配方食品或保健食品的人群，不能将本品作为上述特殊食品的替代品。",
  skus: [
    {
      id: "amway-multi-nutrients-shake-coconut-41498-28.5g-18",
      name: "28.5克/包 × 18包",
      subtitle: "椰子口味 · 每包105千卡",
      priceCny: 290,
      netContentText: "28.5克/包×18包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41498",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

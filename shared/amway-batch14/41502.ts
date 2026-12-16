import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41502_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41502";

export const amwayProduct41502: AmwayProduct = {
  key: "amway-product-41502",
  skuCode: "41502",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤营养代餐罐装（椰子口味）",
  shortName: "乐纤大罐椰子",
  subtitle: "椰子清香，营养搭配",
  description:
    "以植物蛋白与膳食纤维为核心，每份28.5g提供8.0g蛋白质、3.1g膳食纤维及多种维生素和矿物质，椰子口味适合搭配日常饮食。作为一餐中部分膳食的补充，不宜单独替代一餐食用。",
  priceCny: 439,
  officialPriceCny: 439,
  salesText: "已售 7002",
  collectionCount: 1447,
  badges: ["低GI低GL", "8g蛋白", "双重纤维"],
  galleryMode: "poster",
  theme: {
    forest: "#275f3c",
    forestDeep: "#173f2b",
    green: "#448631",
    greenSoft: "#edf5e6",
    heroBg: "#f2f8f7",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41502_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41502_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41502_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41502_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY BODYKEY",
    title: "把植物营养，放进日常饮食",
    description:
      "椰子口味搭配植物蛋白与膳食纤维，为日常饮食补充营养选择。",
  },
  highlights: [
    {
      icon: "flask",
      title: "植物蛋白与双重纤维",
      description:
        "以大豆分离蛋白、植物脂肪粉等配料为基础，搭配抗性糊精、菊粉与燕麦纤维；每份28.5g含8.0g蛋白质和3.1g膳食纤维。",
    },
    {
      icon: "leaf",
      title: "15种优质营养成分",
      description:
        "官方资料标示提供15种优质营养成分，涵盖蛋白质、膳食纤维及多种维生素和矿物质。",
    },
    {
      icon: "shield",
      title: "低GI与低GL",
      description:
        "官方检测说明显示属于低GI、低GL食物；测试面向健康人群，不作为特殊人群的医疗或营养建议。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "给日常饮食，多一种搭配",
    description:
      "椰子口味的混合营养代餐，搭配一餐中的部分膳食，给忙碌日常留一份不同的饮食选择。",
    note: "每份28.5g，冲调方法请按包装说明。本品作为一餐中部分膳食的补充，不宜单独替代一餐食用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份营养标示",
    unit: "每份 28.5g",
    note: "数据整理自官方营养表；GI、GL测试仅面向健康人群，不作为医疗或营养建议，实际营养成分以包装标示为准。",
    items: [
      { label: "每份用量", value: "28.5g", note: "官方营养标示基准" },
      { label: "蛋白质", value: "8.0g", note: "每份，NRV 13%" },
      { label: "膳食纤维", value: "3.1g", note: "每份，NRV 12%" },
      { label: "能量", value: "442kJ", note: "每份，NRV 5%" },
      { label: "锌", value: "1.71mg", note: "每份，NRV 16%" },
      { label: "GI / GL", value: "低GI、低GL", note: "官方检测说明面向健康人群" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "作为一餐中部分膳食的补充，不宜单独替代一餐食用；冲调、保存及不适宜人群请按包装标示。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用边界",
  },
  closing: {
    kicker: "A BALANCED EVERYDAY",
    title: "给日常饮食，多一点选择。",
    description: "椰子口味搭配每份营养标示，从合理的膳食安排开始。",
  },
  specs: [
    { label: "商品编号", value: "41502" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤营养代餐罐装（椰子口味）" },
    { label: "净含量", value: "798g/罐" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、麦芽糊精、植物脂肪粉（麦芽糊精、食用植物调和油、大豆分离蛋白、阿拉伯胶、柠檬酸钾、磷脂）、麦芽糖醇、抗性糊精、菊粉、燕麦纤维、矿物质预混物（碳酸钙、麦芽糊精、碳酸镁、富马酸亚铁、硫酸锌）、维生素预混物（L-抗坏血酸、麦芽糊精、烟酰胺、醋酸维生素A、叶酸、盐酸硫胺素、核黄素）、磷脂、阿拉伯胶、食品用香精、甜菊糖苷",
    },
    { label: "每份用量", value: "28.5g（营养成分标示基准）" },
    {
      label: "使用方法",
      value: "作为一餐中部分膳食的补充，不宜单独替代一餐食用；冲调方法及食用量以包装标示为准",
    },
    { label: "保存方法", value: "保存条件及开封后保存要求以包装标示为准" },
    { label: "官方定价", value: "¥439.00" },
  ],
  usage:
    "作为一餐中部分膳食的补充，不宜单独替代一餐食用。具体冲调水量、食用量及频率请以包装标示为准。",
  storage: "保存条件及开封后保存要求以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请作为一餐中部分膳食的补充，不宜单独替代一餐食用；婴幼儿及特殊人群食用前请咨询专业人士，不适宜人群以包装标示为准。GI、GL测试说明仅面向健康人群，不作为医疗或营养建议。",
  suitableFor:
    "希望将植物蛋白、膳食纤维及多种维生素和矿物质纳入日常饮食安排的成年人；具体食用安排以包装标示为准。",
  notSuitableFor:
    "不适宜人群以包装标示为准；特殊人群食用前请先咨询专业人士。",
  skus: [
    {
      id: "amway-product-41502-798g",
      name: "椰子口味 · 798g/罐",
      subtitle: "固体饮料 · 椰子口味",
      priceCny: 439,
      netContentText: "798g/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41502",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

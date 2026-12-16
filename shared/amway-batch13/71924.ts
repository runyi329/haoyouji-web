import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_71924_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/71924";

export const amwayProduct71924: AmwayProduct = {
  key: "amway-product-71924",
  skuCode: "71924",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "健康零食",
  name: "纽崔莱植物营养纤维棒",
  shortName: "纽崔莱纤维棒",
  subtitle: "植物营养，随手解馋",
  description:
    "以大豆、坚果、谷物和果干为原料，搭配植物果蔬粉与果汁粉，经烘焙制成独立条装纤维棒。每条 30g，开袋即食，适合日常解馋与加餐场景。",
  priceCny: 90,
  officialPriceCny: 90,
  salesText: "已售 1981",
  collectionCount: 4093,
  badges: ["38种植物营养", "123千卡/条", "5.5g优质蛋白"],
  galleryMode: "poster",
  theme: {
    forest: "#2f4516",
    forestDeep: "#1c2c0b",
    green: "#79b817",
    greenSoft: "#f0f8df",
    heroBg: "#f8fbf1",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_71924_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_71924_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_71924_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_71924_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE FOOD BAR",
    title: "一条零食，多种植物原料",
    description:
      "把坚果、谷物、大豆蛋白和果干做成随手可带的独立条装，让日常加餐更省心。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "38种植物营养",
      description:
        "官方资料以 38 种植物营养概述配方中的植物原料组合，包含坚果、谷物、大豆蛋白、水果与蔬菜原料。",
    },
    {
      icon: "package",
      title: "30g独立条装",
      description:
        "每条 30g，每盒 7 条独立包装，开袋即食；可用于办公室间隙、下午茶或出门时加餐。",
    },
    {
      icon: "sparkles",
      title: "能量与营养标示",
      description:
        "官方包装标示每条能量 123 千卡、蛋白质 5.5g、膳食纤维 1.5g，方便按个人需要安排日常零食。",
    },
  ],
  story: {
    kicker: "A SIMPLE DAILY SNACK",
    title: "把加餐，装进一条随身包装里",
    description:
      "工作间隙撕开一条，或是出门前放进包里；坚果、谷物与果干的组合，让随手加餐也有一份明确的营养参考。",
    note: "植物营养纤维棒以烘焙食品棒的形式呈现多种植物原料，独立条装便于携带和取用。具体食用安排仍应结合日常饮食需要，并参考实际包装标示。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT AT A GLANCE",
    title: "规格与营养标示",
    unit: "每条 30g",
    note: "营养数值整理自官方主图；完整配料、过敏原与包装版本请以到货实物标示为准。",
    items: [
      { label: "每条净含量", value: "30g", note: "每盒 7 条" },
      { label: "能量", value: "123 千卡", note: "官方包装标示，每条含量" },
      { label: "蛋白质", value: "5.5g", note: "官方包装标示，每条含量" },
      { label: "膳食纤维", value: "1.5g", note: "官方包装标示，每条含量" },
      { label: "植物营养", value: "38 种", note: "官方资料概述的植物原料组合" },
      { label: "过敏原", value: "牛奶、花生", note: "官方标示：本产品含有牛奶、花生或其制品" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "核对规格、配料和过敏原信息；每日食用量及保存条件请以实际包装标示为准。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用前注意",
  },
  closing: {
    kicker: "A POCKET-SIZE SNACK",
    title: "日常加餐，留一份从容。",
    description: "独立条装随手携带，按包装标示食用，把方便留给日常的每一次解馋。",
  },
  specs: [
    { label: "商品编号", value: "71924" },
    { label: "品牌", value: "纽崔莱 NUTRITILE" },
    { label: "产品名称", value: "纽崔莱植物营养纤维棒" },
    { label: "净含量", value: "210g（30g × 7 条）" },
    { label: "产品类型", value: "营养食品棒（植物营养纤维棒）" },
    {
      label: "核心配料",
      value:
        "大豆蛋白块、糙米脆片、蔓越莓干、花生、杏仁、葡萄干、综合谷片及多种植物果蔬粉；完整配料以包装标示为准",
    },
    {
      label: "过敏原信息",
      value: "本产品含有牛奶、花生或其制品；请结合完整配料核对过敏原",
    },
    { label: "使用方法", value: "撕开独立包装，开袋即食；每日食用量以包装标示为准" },
    { label: "保存方法", value: "请按包装标示的贮存条件保存，避免受潮；开封后请及时食用" },
    { label: "产地", value: "韩国" },
    { label: "官方定价", value: "¥90.00" },
  ],
  usage:
    "撕开独立包装，开袋即食。可作为日常解馋零食或加餐；每日食用量及具体食用建议请按包装标示为准。",
  storage:
    "请按包装标示的贮存条件保存，避免受潮；开封后请及时食用，具体保存方法以实际包装为准。",
  warning:
    "本品为食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。本品含有牛奶、花生或其制品，对相关成分过敏者不宜食用；请按包装标示食用，并核对实际包装的配料、过敏原、保存条件与食用提示。",
  suitableFor:
    "希望用独立包装零食作为日常解馋或加餐的人群；请结合个人饮食需要与包装标示选择。",
  notSuitableFor:
    "对本品成分过敏者不宜食用。本品含有牛奶、花生或其制品，相关过敏人群请先核对完整配料与过敏原信息。",
  skus: [
    {
      id: "amway-product-71924-30g-7",
      name: "210g（30g × 7 条）",
      subtitle: "植物营养纤维棒 · 独立条装",
      priceCny: 90,
      netContentText: "210g（30g × 7 条）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=71924",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

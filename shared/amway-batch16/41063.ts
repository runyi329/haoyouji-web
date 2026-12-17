import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41063_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41063";

export const amwayProduct41063: AmwayProduct = {
  key: "amway-product-41063",
  skuCode: "41063",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "成长营养",
  name: "纽崔莱高蛋白饮品（草莓口味）",
  shortName: "纽崔莱®高蛋白饮品（草莓口味",
  subtitle: "每份10克蛋白质，草莓味",
  description:
    "这是一款草莓口味的高蛋白固体饮料，官方标示每份为21.2克（2勺），含蛋白质10.0克、钙165毫克。配料含大豆分离蛋白、结晶果糖、异麦芽酮糖等，可加入约200毫升40℃温水或凉水中搅拌饮用。",
  priceCny: 350,
  officialPriceCny: 350,
  salesText: "已售 17122",
  collectionCount: 5401,
  badges: ["每份10克蛋白质", "每份165毫克钙", "草莓口味"],
  galleryMode: "poster",
  theme: {
    forest: "#2d6540",
    forestDeep: "#1c4a30",
    green: "#78b82a",
    greenSoft: "#eaf5d8",
    heroBg: "#f7fbef",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41063_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41063_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41063_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41063_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE JUNIOR",
    title: "一杯草莓味，补充蛋白质与钙",
    description:
      "官方产品信息标示每份为21.2克（2勺），含蛋白质10.0克和钙165毫克；可用约200毫升40℃温水或凉水冲调。",
  },
  highlights: [
    {
      icon: "flask",
      title: "每份蛋白质10.0克",
      description:
        "官方营养成分表标示，每份21.2克（2勺）含蛋白质10.0克，营养成分以包装标示为准。",
    },
    {
      icon: "shield",
      title: "每份钙165毫克",
      description:
        "官方营养成分表标示，每份含钙165毫克，占营养素参考值的21%。",
    },
    {
      icon: "droplets",
      title: "草莓口味，40℃水冲调",
      description:
        "取约2勺产品加入约200毫升40℃温水或凉水，充分搅拌至完全溶解后饮用。",
    },
  ],
  story: {
    kicker: "DAILY NUTRITION",
    title: "把一杯草莓味，放进日常冲调时刻",
    description:
      "取约2勺粉加入杯中，倒入约200毫升温水或凉水，搅拌至溶解即可饮用；官方图示也提供了与酸奶燕麦或温奶搭配的食用灵感。",
    note: "本品为固体饮料，官方标示净含量为940克/罐，每份为21.2克（2勺）。本页仅整理官方公开产品资料，实际包装信息以到货实物为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION FACTS",
    title: "每份营养成分",
    unit: "每份21.2克（2勺）",
    note: "数值整理自官方草莓口味营养成分表；实际营养成分和配料以到货包装标示为准。",
    items: [
      { label: "能量", value: "342kJ", note: "每份21.2克" },
      { label: "蛋白质", value: "10.0g", note: "每份21.2克" },
      { label: "脂肪", value: "0.5g", note: "每份21.2克" },
      { label: "反式脂肪酸", value: "0g", note: "每份21.2克" },
      { label: "钙", value: "165mg", note: "每份21.2克，NRV 21%" },
      { label: "净含量", value: "940克/罐", note: "官方PDP规格" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "请先确认冲调方法与食品属性；具体贮存条件和其他信息以到货包装标示为准。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "食品提示",
  },
  closing: {
    kicker: "STRAWBERRY FLAVOR",
    title: "草莓口味，按需冲调。",
    description:
      "每份约21.2克，加入约200毫升40℃温水或凉水搅拌饮用；请按包装标示合理食用。",
  },
  specs: [
    { label: "商品编号", value: "41063" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱高蛋白饮品（草莓口味）" },
    { label: "净含量", value: "940克/罐" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、结晶果糖、异麦芽酮糖、麦芽糊精、碳酸钙、食品用香精、阿拉伯胶、瓜尔胶、甜菜红、食用盐",
    },
    { label: "每份规格", value: "21.2克（2勺）" },
    { label: "每份蛋白质", value: "10.0克" },
    { label: "每份钙", value: "165毫克" },
    {
      label: "使用方法",
      value:
        "取约2勺产品（约21.2克）加入约200毫升40℃温水或凉水中，充分搅拌至完全溶解后饮用",
    },
    { label: "保存方法", value: "请按到货包装标示的贮存条件保存" },
    { label: "官方定价", value: "¥350.00" },
  ],
  usage:
    "取约2勺产品（约21.2克）加入杯中，倒入约200毫升40℃温水或凉水，充分搅拌至完全溶解后饮用。具体食用频次以包装标示为准。",
  storage: "请按到货包装标示的贮存条件保存。",
  warning:
    "本品为普通食品，不具备保健功能或疾病预防、治疗功能。不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，请按包装标示食用。",
  suitableFor: "需要日常冲调蛋白饮品、能够食用本品配料的人群。",
  notSuitableFor:
    "需要特殊医学用途配方食品、婴幼儿配方食品或保健食品的人群，不能将本品作为上述特殊食品的替代品。",
  skus: [
    {
      id: "amway-high-protein-drink-strawberry-41063-940g",
      name: "940克/罐",
      subtitle: "草莓口味 · 每份约21.2克",
      priceCny: 350,
      netContentText: "940克/罐",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41063",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

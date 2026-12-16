import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42023_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42023";

export const amwayProduct42023: AmwayProduct = {
  key: "amway-product-42023",
  skuCode: "42023",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "爱美女士",
  name: "纽崔莱燕窝酸玻尿酸樱花饮",
  shortName: "玻尿酸口服液",
  subtitle: "清甜花香，轻巧随身",
  description:
    "围绕N-乙酰神经氨酸（燕窝酸）、MatrixHA™玻尿酸与关山樱花植萃进行配方设计，采用25mL独立小瓶包装。每天食用1–2瓶，官方描述为清甜甘润、带有清新花香，适合作为日常植物饮品。",
  priceCny: 639,
  officialPriceCny: 639,
  salesText: "官网暂无销量数据",
  collectionCount: 2484,
  badges: ["补·撑·护", "燕窝酸", "独立小瓶"],
  galleryMode: "poster",
  theme: {
    forest: "#745436",
    forestDeep: "#49331f",
    green: "#a98442",
    greenSoft: "#f4eadb",
    heroBg: "#fff9ef",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42023_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_42023_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42023_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42023_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "清甜花香，装进小瓶",
    description:
      "以燕窝酸、MatrixHA™玻尿酸与关山樱花植萃为核心，采用25mL独立小瓶包装。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "补·撑·护配方",
      description:
        "官方资料以补·撑·护展示N-乙酰神经氨酸、MatrixHA™玻尿酸与关山樱花植萃三类核心成分；成分及添加量以包装标示为准。",
    },
    {
      icon: "flask",
      title: "独立小瓶",
      description:
        "每瓶25mL，盒装14瓶；官方描述为清甜甘润、带有清新花香，独立小瓶便于随身取用。",
    },
    {
      icon: "droplets",
      title: "每天1–2瓶",
      description:
        "本品为普通植物饮料，按包装标示食用；不能代替特殊医学用途配方食品。",
    },
  ],
  story: {
    kicker: "DAILY BEAUTY DRINK",
    title: "小瓶在手，留一份清甜",
    description:
      "晨起、工作间隙或晚间休息，取出一瓶；25mL独立小瓶让日常更轻巧，清甜甘润，伴一点清新花香。",
    note: "燕窝酸玻尿酸樱花饮以N-乙酰神经氨酸、MatrixHA™玻尿酸与关山樱花植萃为核心，定位为普通植物饮料。官方资料中的配方及原料说明仅供参考，不代表产品功效；实际成分与食用要求以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "成分与食用信息",
    unit: "每瓶 / 每日",
    note: "规格与用量来自官方详情图，成分说明来自官方包装标签；配方及原料科普不代表产品功效，以实物包装标示为准。",
    items: [
      { label: "净含量", value: "25mL/瓶", note: "14瓶/盒" },
      { label: "每日食用量", value: "1–2瓶", note: "按包装标示食用" },
      { label: "燕窝酸", value: "72.5mg", note: "每瓶添加量，官方详情图标注" },
      { label: "玻尿酸", value: "MatrixHA™", note: "官方页面所用原料名称；具体成分及含量以包装标示为准" },
      { label: "樱花植萃", value: "关山樱花提取物", note: "官方资料标注的核心植萃成分" },
      { label: "口感", value: "清甜甘润", note: "官方描述，带有清新花香" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本款为普通食品植物饮料。食用量、保存条件和不适宜人群，请以包装标示为准。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHT DAILY MOMENT",
    title: "把小瓶装进日常，清甜随行。",
    description: "每天1–2瓶，独立小瓶，给日常留一点清甜花香。",
  },
  specs: [
    { label: "商品编号", value: "42023" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱燕窝酸玻尿酸樱花饮" },
    { label: "净含量", value: "25mL/瓶，14瓶/盒" },
    { label: "产品类型", value: "普通食品（植物饮料）" },
    {
      label: "核心成分",
      value: "N-乙酰神经氨酸（燕窝酸）、透明质酸钠（MatrixHA™玻尿酸）、关山樱花提取物",
    },
    {
      label: "配料",
      value:
        "水、赤藓糖醇、N-乙酰神经氨酸、透明质酸钠、关山樱花提取物、维生素C、β-胡萝卜素、柠檬酸、乳酸、甜菊糖苷、食品用香精；完整配料及添加量以包装标示为准",
    },
    { label: "燕窝酸添加量", value: "72.5mg/瓶（官方详情图标注）" },
    { label: "使用方法", value: "每天1–2瓶，开瓶后立即饮用" },
    { label: "保存方法", value: "阴凉干燥处贮存，每瓶开封后立即食用" },
    { label: "不适宜人群", value: "婴幼儿、孕妇和哺乳期妇女" },
    { label: "保质期", value: "18个月（生产日期及保质期至见包装盒底）" },
    { label: "产品别名", value: "流金瓶" },
    { label: "官方定价", value: "¥639.00" },
  ],
  usage:
    "每天食用1–2瓶；开瓶后请立即饮用。实际食用要求以包装标示为准。",
  storage:
    "贮存于阴凉干燥处，每瓶开封后请立即食用，请置于儿童触及不到的地方。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品。婴幼儿、孕妇及哺乳期妇女不宜食用；因个人体质、健康状况等因素不同，如出现不适，建议暂停使用。完整配料及食用要求以包装标示为准。",
  suitableFor:
    "希望在日常饮食中选择小瓶装植物饮料的成年人；具体是否适合请结合包装标示及自身情况确认。",
  notSuitableFor: "婴幼儿、孕妇和哺乳期妇女不宜食用。",
  skus: [
    {
      id: "amway-beauty-drink-42023-14",
      name: "25mL/瓶，14瓶/盒",
      subtitle: "流金瓶 · 每日1–2瓶",
      priceCny: 639,
      netContentText: "25mL/瓶，14瓶/盒",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42023",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

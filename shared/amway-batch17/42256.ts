import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42256_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42256";

export const amwayProduct42256: AmwayProduct = {
  key: "amway-product-42256",
  skuCode: "42256",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "其他",
  name: "安利皇后健康油品量勺",
  shortName: "安利皇后健康油品量勺",
  subtitle: "双规格量勺，用油心中有数",
  description:
    "安利皇后油品系列专用量勺，提供 2.5ml 与 7.5ml 两种规格，适合日常油品计量。采用不锈钢材质，长柄带有挂孔，使用后便于清洁与挂置收纳。",
  priceCny: 29,
  officialPriceCny: 29,
  salesText: "已售 68",
  collectionCount: 40,
  badges: ["双规格", "不锈钢", "挂孔收纳"],
  galleryMode: "poster",
  theme: {
    forest: "#155333",
    forestDeep: "#0e3c24",
    green: "#36734d",
    greenSoft: "#edf1e5",
    heroBg: "#fbf4e4",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42256_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42256_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42256_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42256_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "OIL MEASURE IN EVERYDAY",
    title: "两种规格，计量按需选择",
    description:
      "2.5ml 与 7.5ml 两种容量，适合单人及多人使用时的日常油量计量；不锈钢长柄与挂孔设计，方便清洁和收纳。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "2.5ml + 7.5ml",
      description:
        "双规格设计，小量勺适合单人使用时计量，大量勺可用于多人用餐场景。",
    },
    {
      icon: "flask",
      title: "食品级不锈钢",
      description:
        "官方标注食品级不锈钢材质，不锈钢牌号为 30408（06Cr19Ni10），耐用且便于清洁。",
    },
    {
      icon: "package",
      title: "手柄带挂孔",
      description:
        "量勺手柄带有挂孔，易于挂置存放；清洁后充分擦干，保持干燥收纳。",
    },
  ],
  story: {
    kicker: "A MEASURE FOR THE KITCHEN",
    title: "让每一餐，用油更有数",
    description:
      "早餐的一小勺，正餐的计量，从熟悉的厨房工具开始。将量勺放在手边，为日常油品用量留一个清楚的参照。",
    note: "本品为油品系列专用量勺，提供 2.5ml 与 7.5ml 双规格，让单人及多人用餐时的计量更方便。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FEATURES",
    title: "产品配置与规格",
    unit: "2.5ml + 7.5ml",
    note: "双规格、尺寸、材质及执行标准整理自官方详情长图；具体包装内容以到货实物及包装标示为准。",
    items: [
      { label: "产品配置", value: "量勺 2 把", note: "2.5ml 与 7.5ml 双规格" },
      { label: "小量勺", value: "2.5ml", note: "长度 114mm，勺头直径 23mm" },
      { label: "大量勺", value: "7.5ml", note: "长度 120mm，勺头直径 32mm" },
      { label: "材质", value: "不锈钢 30408", note: "牌号 06Cr19Ni10" },
      { label: "收纳设计", value: "手柄挂孔", note: "易于挂置存放" },
      {
        label: "执行标准",
        value: "GB 4806.9",
        note: "《食品安全国家标准 食品接触用金属材料及制品》",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用前请核对包装标示，初次使用先以清水洗净，清洁后保持干燥收纳。",
    usageTitle: "怎么用",
    storageTitle: "怎么收纳",
    warningTitle: "使用提醒",
  },
  closing: {
    kicker: "A SIMPLE KITCHEN TOOL",
    title: "把清楚的计量，放在手边。",
    description: "双规格量勺与挂孔长柄，让日常油品计量更方便，清洁收纳更顺手。",
  },
  specs: [
    { label: "商品编号", value: "42256" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "安利皇后健康油品量勺" },
    { label: "净含量", value: "2.5ml + 7.5ml（量勺两把装）" },
    { label: "产品类型", value: "厨房计量工具" },
    { label: "使用方法", value: "初次使用，请用清水洗净；按需选用双规格量勺进行日常油品计量" },
    { label: "保存方法", value: "清洁后充分擦干，置于干燥处；手柄挂孔可用于挂置存放" },
    { label: "官方定价", value: "¥29.00" },
    { label: "小量勺规格", value: "2.5ml；长度 114mm，勺头直径 23mm" },
    { label: "大量勺规格", value: "7.5ml；长度 120mm，勺头直径 32mm" },
    { label: "材质", value: "食品级不锈钢；不锈钢牌号 30408（06Cr19Ni10）" },
    {
      label: "执行标准",
      value: "GB 4806.9《食品安全国家标准 食品接触用金属材料及制品》",
    },
    { label: "产品系列", value: "安利皇后油品系列专用量勺" },
  ],
  usage:
    "初次使用，请用清水洗净。日常按需选用 2.5ml 或 7.5ml 量勺进行油品计量；使用后及时清洗，并充分擦干。请按包装标示和产品说明使用。",
  storage: "清洁后充分擦干，置于干燥处。手柄带有挂孔，可用于挂置存放。",
  warning:
    "本品为厨房计量工具，请按官方说明用于日常计量。初次使用前请用清水洗净，使用后及时清洗并充分擦干。",
  suitableFor: "希望在厨房选用不同容量量勺，进行日常油品计量的使用者。",
  notSuitableFor: "官方图未标示禁用场景；未在包装标示或产品说明中确认的使用方式，请勿自行扩大用途。",
  skus: [
    {
      id: "amway-product-42256-main",
      name: "双规格量勺",
      subtitle: "2.5ml + 7.5ml · 不锈钢长柄",
      priceCny: 29,
      netContentText: "2.5ml + 7.5ml（量勺两把装）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42256",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

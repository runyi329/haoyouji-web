import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_568_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/568";

export const amwayLaundryPowder568: AmwayProduct = {
  key: "amway-laundry-powder-568",
  skuCode: "568",
  status: "preview",
  brand: "安利优生活",
  brandEn: "AMWAY HOME",
  category: "衣物清洁",
  name: "安利优生活®高效洁白洗衣粉",
  shortName: "高效洁白洗衣粉",
  subtitle: "白衣亮白，去渍省心",
  description:
    "面向白色衣物的高效洗衣粉，含活能亮白晶体与源自玉米糖分及天然矿物的强效去渍因子，深入纤维去除顽渍。速溶配方遇水迅速溶解、不易残留；1 千克约可机洗 5 千克衣物 83 次。",
  priceCny: 59,
  officialPriceCny: 59,
  salesText: "已售 3.5 万",
  collectionCount: 5411,
  badges: ["活能亮白晶体", "强效去渍因子", "安全环保配方"],
  galleryMode: "poster",
  theme: {
    forest: "#1d5b78",
    forestDeep: "#123f55",
    green: "#2f8fae",
    greenSoft: "#e4f2f7",
    heroBg: "#f5fafc",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_568_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_568_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_568_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_568_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY HOME",
    title: "白衣的日常，交给一勺洗衣粉",
    description: "从领口汗渍到餐桌油点，一勺洗衣粉，兼顾去渍、亮白与漂洗。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "活效去渍，持久洁白",
      description:
        "活能亮白晶体配合源自玉米糖分及天然矿物的强效去渍因子，深入纤维分解顽渍，多次洗涤仍保持衣物亮白。",
    },
    {
      icon: "shield",
      title: "防锈护衣，减少再附着",
      description:
        "帮助减少衣物纽扣、拉链与洗衣机内壁的锈蚀机会，并避免污渍在洗涤过程中重新沾染衣物。",
    },
    {
      icon: "droplets",
      title: "速溶省量，漂洗轻松",
      description:
        "特有速溶技术，遇水迅速溶解、不易残留；1 千克约可机洗 5 千克衣物 83 次。",
    },
  ],
  story: {
    kicker: "LAUNDRY RITUAL",
    title: "把白衬衫，洗回刚买时的样子",
    description:
      "周五晚上，把一周的白衬衫、T 恤和毛巾放进洗衣机；一勺洗衣粉，30 升水，等一个洗涤程序结束。",
    note: "白色衣物的问题往往不在穿，而在洗：汗渍、油点、纽扣锈色，一次次积累成泛黄。安利优生活高效洁白洗衣粉以活能亮白晶体与强效去渍因子应对这些日常污渍，让白衣多穿几年。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "使用参考",
    note: "参数与用法整理自官方详情长图；实际用量可按衣物脏污程度与包装说明调整。",
    items: [
      { label: "净含量", value: "1 千克", note: "包装内附量勺" },
      { label: "机洗用量", value: "12 克/次", note: "每 30 升水，约 5 千克衣物（1 勺）" },
      { label: "手洗用量", value: "4–12 克", note: "10 升水，约 1/3–1 勺" },
      { label: "参考次数", value: "约 83 次", note: "1 千克机洗 5 千克衣物" },
      { label: "环保配方", value: "不含磷", note: "可快速生物降解" },
      { label: "认证", value: "EPA Safer Choice", note: "符合「安心之选」认证" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "用量、适用衣物与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "BRIGHT, EVERYDAY",
    title: "白衣干净，日子也清爽。",
    description: "从一件白衬衫开始，把去渍与亮白交给一勺洗衣粉。",
  },
  specs: [
    { label: "商品编号", value: "568" },
    { label: "品牌", value: "安利优生活 AMWAY HOME" },
    { label: "产品名称", value: "安利优生活®高效洁白洗衣粉" },
    { label: "净含量", value: "1 千克" },
    { label: "产品类型", value: "洗衣粉（可机洗、手洗）" },
    {
      label: "适用衣物",
      value: "各类可水洗衣物；真丝、羊毛等纤细衣物建议使用安利优生活®多效纤细衣物洗涤剂",
    },
    {
      label: "使用方法",
      value: "机洗：每 30 升水（约 5 千克衣物）加入 12 克（1 勺）；手洗：10 升水加入 4–12 克（1/3–1 勺）",
    },
    { label: "香型", value: "柑橘清香" },
    { label: "保质期", value: "二年" },
    {
      label: "环保配方",
      value: "不含磷，可快速生物降解；符合美国环保署 Safer Choice「安心之选」认证",
    },
    { label: "保存方法", value: "置于阴凉干燥处，避免阳光直射与受潮；开封后密封保存" },
    { label: "官方定价", value: "¥59.00" },
  ],
  usage:
    "机洗：每 30 升水（洗涤约 5 千克衣物）加入本品 12 克，即包装内量勺 1 勺；手洗：10 升水中加入 4–12 克，即量勺 1/3–1 勺。可根据衣物脏污程度适当调整用量，具体以包装说明为准。",
  storage:
    "置于阴凉干燥处，避免阳光直射与受潮；开封后请密封保存，并置于儿童无法触及处。",
  warning:
    "请勿用于清洗真丝、羊毛等纤细衣物，此类衣物建议使用安利优生活®多效纤细衣物洗涤剂；不建议用于深色及大面积彩色衣物。避免接触眼睛，如不慎入眼，请用大量清水冲洗；请置于儿童无法触及处。",
  suitableFor: "棉、麻、化纤等各类可水洗的白色衣物与浅色衣物；日常机洗、手洗衣物均可。",
  notSuitableFor: "真丝、羊毛等纤细衣物；深色及大面积彩色衣物；对本品成分敏感者请慎用。",
  skus: [
    {
      id: "amway-laundry-powder-568-1kg",
      name: "1 千克装",
      subtitle: "含量勺 · 约 83 次机洗",
      priceCny: 59,
      netContentText: "1 千克",
      unitLabel: "盒",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=568",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

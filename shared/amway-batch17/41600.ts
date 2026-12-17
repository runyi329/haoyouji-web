import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41600_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41600";

export const amwayProduct41600: AmwayProduct = {
  key: "amway-product-41600",
  skuCode: "41600",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱片剂密封袋",
  shortName: "纽崔莱片剂密封袋",
  subtitle: "轻巧随行，按需分装",
  description:
    "甄选食品级 PE 材料，采用透明袋体与一体拉链封口条，可用于营养片剂的短期分装。每只袋体尺寸 102×77mm，每盒 90 个，方便将片剂营养品按需装入后随身携带。",
  priceCny: 23,
  officialPriceCny: 23,
  salesText: "已售 215",
  collectionCount: 175,
  badges: ["食品级材质", "易携小身材", "耐用大容量"],
  galleryMode: "poster",
  theme: {
    forest: "#36583b",
    forestDeep: "#25462c",
    green: "#4f7d46",
    greenSoft: "#e9efdf",
    heroBg: "#fbf4e8",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41600_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41600_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41600_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41600_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ACCESSORY DETAILS",
    title: "轻巧分装，随身更清楚",
    description: "食品级 PE 材质与一体拉链封口条，为片剂营养品的短期分装提供一种简单的收纳方式。",
  },
  highlights: [
    {
      icon: "shield",
      title: "食品级 PE 材质",
      description: "官方详情图标注为食品级 PE 材料，可直接接触食品；具体材质与包装信息以包装标示为准。",
    },
    {
      icon: "package",
      title: "轻巧小袋，按需分装",
      description: "袋体尺寸 102×77mm，小袋装入片剂营养品后，便于按需取用与随身携带。",
    },
    {
      icon: "sparkles",
      title: "一体拉链封口条",
      description: "用完后合上袋口，配合透明袋体查看内容，让片剂的分装与取用更直观。",
    },
  ],
  story: {
    kicker: "PACK & TAKE ALONG",
    title: "给随身取用，留一个小袋",
    description: "准备出门时，把需要随身取用的营养片剂装进一只小袋，合上袋口后放进随身包内，需要时按需取出。",
    note: "这是一款片剂营养品分装袋，以食品级 PE 材质、透明袋体与一体拉链封口条，配合短期分装和随身携带的使用场景。它不是营养品原装长期储存容器，实际储存请参考营养品说明书。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "规格与使用细节",
    unit: "每盒 90 个",
    note: "材质、规格与注意事项整理自官方详情图；密封袋仅供短期存放营养品，储存条件与时间请参考营养品说明书及包装标示。",
    items: [
      { label: "袋体材质", value: "聚乙烯（PE）", note: "官方标注食品级材质" },
      { label: "袋体尺寸", value: "102 × 77mm", note: "按官方图示，具体以包装标示为准" },
      { label: "每盒数量", value: "90 个", note: "一盒密封袋的数量" },
      { label: "封口结构", value: "一体拉链封口条", note: "使用后合上袋口" },
      { label: "袋体外观", value: "可视化透明袋体", note: "可查看袋内片剂" },
      { label: "存放时间", value: "仅供短期存放", note: "超过 3 天可能受潮，请参考营养品说明书" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "这是一款片剂营养品分装袋，使用前请确认材质、规格及原产品储存条件；需要长期存放的营养品，请按原包装及说明书保存。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A SMALL BAG, ON THE GO",
    title: "小袋随行，取用从容。",
    description: "分装、封口、按需取出，让随身携带的片剂收纳更直观。",
  },
  specs: [
    { label: "商品编号", value: "41600" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱片剂密封袋" },
    { label: "净含量", value: "90 个/盒" },
    { label: "产品类型", value: "片剂密封袋（食品接触用塑料制品）" },
    { label: "使用方法", value: "按需将营养品放入密封袋，合上袋口后密封贮存，按需取出使用" },
    { label: "保存方法", value: "避免阳光直射、高温及潮湿环境，按营养品说明书的储存条件保存" },
    { label: "官方定价", value: "¥23.00" },
    { label: "袋体尺寸", value: "102 × 77mm" },
    { label: "材质", value: "聚乙烯（PE）；官方标注食品级材质" },
    { label: "封口结构", value: "一体拉链封口条" },
    { label: "包装产品编号", value: "325362CH（与电商 SKU 41600 不同）" },
    { label: "产品执行标准", value: "GB 4806.7-2023《食品安全国家标准 食品接触用塑料材料及制品》" },
    { label: "生产许可证号", value: "粤XK16-204-06893" },
    { label: "存放限制", value: "仅供短期存放营养品；超过 3 天可能受潮，请参考营养品说明书" },
  ],
  usage:
    "根据实际需要，将营养品放入密封袋，并保持袋口密封贮存，按需取出使用。请参考营养品说明书的储存条件，合理安排分装与存放时间。",
  storage:
    "避免在阳光直射、高温及潮湿的环境下储存，并参考营养品说明书的储存条件进行保存。此密封袋仅供短期存放营养品，超过 3 天可能受潮，请勿将其当作营养品的长期原装储存容器。",
  warning:
    "尖锐的物品可能会破坏密封袋，请勿与尖锐物品混放。此密封袋仅供短期存放营养品，超过 3 天可能导致产品受潮，建议参考营养品说明书进行保存。请置于儿童触及不到的地方，不建议儿童单独取用。",
  suitableFor:
    "需要用小袋分装片剂营养品、按需取出并随身携带的用户。食品级 PE 材质可直接接触食品，具体适配与储存条件请参考原产品说明书及包装标示。",
  notSuitableFor:
    "需要超过 3 天存放、无法保持阴凉干燥，或需要与尖锐物品混放的场景不建议使用；请勿将密封袋当作营养品原装长期储存容器。",
  skus: [
    {
      id: "amway-product-41600-main",
      name: "纽崔莱片剂密封袋 · 90 个/盒",
      subtitle: "102 × 77mm · 食品级 PE 材质 · 一体拉链封口条",
      priceCny: 23,
      netContentText: "90 个/盒",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41600",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

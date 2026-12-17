import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_24837_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/24837";

export const amwayProduct24837: AmwayProduct = {
  key: "amway-product-24837",
  skuCode: "24837",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "骨关节健康",
  name: "纽崔莱钙镁锰锌铜维生素D片",
  shortName: "纽崔莱钙镁锰锌铜维生素D片2",
  subtitle: "多重矿物质，搭配维生素D3",
  description:
    "配方含钙、镁、锰、锌、铜与维生素D，每3片补充600mg钙，添加维生素D3。每瓶250片，每日3次、每次1片口服，供需要补充上述营养素的人群选择。",
  priceCny: 239,
  officialPriceCny: 239,
  salesText: "已售 150435",
  collectionCount: 26347,
  badges: ["每3片补充600mg钙", "添加维生素D3", "250片"],
  galleryMode: "poster",
  theme: {
    forest: "#356b43",
    forestDeep: "#234c31",
    green: "#4f8240",
    greenSoft: "#edf5e8",
    heroBg: "#f5f9f0",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_24837_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_24837_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_24837_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_24837_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "多种营养，装进一瓶",
    description: "钙、镁、锰、锌、铜与维生素D组合，搭配清楚的每日食用量，方便安排日常补充。",
  },
  highlights: [
    {
      icon: "flask",
      title: "多重矿物质组合",
      description: "配方含钙、镁、锰、锌、铜，并添加维生素D3，提供多种营养素补充。",
    },
    {
      icon: "shield",
      title: "每3片补充600mg钙",
      description: "每片含200.2mg钙；按照每日3次、每次1片食用，每日共3片。",
    },
    {
      icon: "package",
      title: "包装焕新",
      description: "新旧包装随机发货，请按到手包装标示核对产品信息与食用方法。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把多种营养，装进日常",
    description: "白色瓶身配绿色纽崔莱标识，一瓶250片，为需要补充多种矿物质与维生素D的人群提供选择。",
    note: "钙、镁、锰、锌、铜与维生素D组合在一瓶之中，每3片补充600mg钙。按包装标示安排每日食用量，把补充过程做得简单而有条理。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRIENT COMPOSITION",
    title: "每片营养含量",
    unit: "每片含量",
    note: "数据整理自官方产品信息图；维生素D标示为3.33µg，实际包装以到货实物为准。",
    items: [
      { label: "钙", value: "200.2mg", note: "每片含量" },
      { label: "镁", value: "80.1mg", note: "每片含量" },
      { label: "锰", value: "0.84mg", note: "每片含量" },
      { label: "锌", value: "2mg", note: "每片含量" },
      { label: "铜", value: "0.13mg", note: "每片含量" },
      { label: "维生素D", value: "3.33µg", note: "每片含量" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、保存方式和适宜人群，请先确认。包装焕新期间，新旧包装随机发货。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SIMPLE DAILY ROUTINE",
    title: "把日常补充，安排得简单一点。",
    description: "按包装标示安排每日食用量，留意适宜人群与食用提示。",
  },
  specs: [
    { label: "商品编号", value: "24837" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱钙镁锰锌铜维生素D片" },
    { label: "净含量", value: "889毫克/片 × 250片" },
    { label: "产品类型", value: "保健食品（片剂）" },
    { label: "食用方法", value: "每日3次，每次1片，口服" },
    { label: "保存方法", value: "以包装标示为准" },
    { label: "批准文号", value: "食健备G202044000492" },
    { label: "保质期", value: "24个月" },
    { label: "官方定价", value: "¥239.00" },
  ],
  usage: "每日3次，每次1片，口服。请按照推荐食用量安排，不额外加量。",
  storage: "保存方法以产品包装标示为准。",
  warning:
    "保健食品不是药物，不能代替药物治疗疾病。适宜人群以外的人群不推荐食用；不宜超过推荐量或与同类营养素同时食用。",
  suitableFor: "需要补充钙、镁、锰、锌、铜、维生素D的11–17岁人群及成人、孕妇、乳母。",
  notSuitableFor: "10岁以下人群不适宜食用。",
  skus: [
    {
      id: "amway-product-24837-250",
      name: "250片/瓶",
      subtitle: "片剂 · 每日3次，每次1片",
      priceCny: 239,
      netContentText: "889毫克/片 × 250片",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=24837",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

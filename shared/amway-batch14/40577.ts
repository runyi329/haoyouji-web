import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40577_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40577";

export const amwayProduct40577: AmwayProduct = {
  key: "amway-product-40577",
  skuCode: "40577",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿®按摩霜",
  shortName: "雅姿按摩霜",
  subtitle: "柔润锁水，居家面部按摩",
  description:
    "以维生素原B5、乳木果油及西班牙鼠尾草籽油等为核心成分，呈现柔润顺滑的按摩霜质地，规格为100ml。洁面后取适量进行面部按摩，避开眼周，按摩结束后擦净或用清水洗净，适合日常居家护肤。",
  priceCny: 325,
  officialPriceCny: 325,
  salesText: "已售 5767",
  collectionCount: 1129,
  badges: ["柔润锁水", "维生素原B5", "乳木果油"],
  galleryMode: "poster",
  theme: {
    forest: "#46574f",
    forestDeep: "#263c33",
    green: "#7c9c84",
    greenSoft: "#e6ece5",
    heroBg: "#f6f7f3",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40577_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_40577_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40577_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40577_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY SKIN NUTRITION",
    title: "洁面之后，给面部一次柔润按摩",
    description:
      "维生素原B5、乳木果油与奇亚籽油等成分配合，按洁面、按摩、洗净的顺序完成护理。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "维生素原B5与乳木果油",
      description:
        "维生素原B5有助肌肤锁水保湿；乳木果油有助润养肌肤，保持柔滑水润。",
    },
    {
      icon: "leaf",
      title: "西班牙鼠尾草籽油",
      description:
        "官方配方标示为西班牙鼠尾草籽油，详情资料亦称奇亚籽油，介绍其富含Omega-3与Omega-6。",
    },
    {
      icon: "sparkles",
      title: "轻柔面部按摩",
      description:
        "洁面后以指尖轻柔打圈按摩5–6分钟，避开眼周；按摩结束后擦净或用清水冲洗。",
    },
  ],
  story: {
    kicker: "A GENTLE FACIAL RITUAL",
    title: "把洁面后的几分钟，留给轻柔按摩",
    description:
      "完成洁面，取适量按摩霜，用指尖在面部轻柔打圈；按摩结束后擦净或用清水洗净，再继续后续护肤。",
    note:
      "这款100ml按摩霜以维生素原B5与乳木果油为核心保湿、润养成分，结合面部按摩的使用方式。官方建议油性肌肤每周使用1次，干性肌肤每周使用2次，实际以产品说明及肌肤状态为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA & ROUTINE",
    title: "核心成分与使用信息",
    unit: "产品资料",
    note: "整理自官方商品页、详情长图及新旧包装图；未标示的含量及完整成分以包装为准。",
    items: [
      {
        label: "保湿成分",
        value: "维生素原B5",
        note: "配方标示为泛醇，有助肌肤锁水保湿。",
      },
      {
        label: "柔润成分",
        value: "乳木果油",
        note: "配方标示为牛油果树果脂，有助润养肌肤。",
      },
      {
        label: "植物籽油",
        value: "西班牙鼠尾草籽油",
        note: "官方详情资料称奇亚籽油，具体成分名称以包装标示为准。",
      },
      {
        label: "净含量",
        value: "100ml",
        note: "官方商品页规格为100ml，单支装。",
      },
      {
        label: "按摩时长",
        value: "5–6分钟",
        note: "洁面后使用，轻柔打圈，避开眼周，结束后擦净或冲洗。",
      },
      {
        label: "包装版本",
        value: "新旧包装随机发货",
        note: "官方详情图注明包装换新，实物以到货包装标示为准。",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品为面部按摩霜，使用后需擦净或清洗；使用频率、保存条件与眼部避让请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "注意事项",
  },
  closing: {
    kicker: "A SOFT MOMENT",
    title: "洁面之后，轻柔按摩，柔润洗净。",
    description:
      "用指尖完成几分钟的面部按摩，再擦净或用清水冲洗，把柔润留在日常护肤里。",
  },
  specs: [
    { label: "商品编号", value: "40577" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®按摩霜" },
    { label: "净含量", value: "100ml" },
    { label: "产品类型", value: "面部按摩霜" },
    {
      label: "核心成分",
      value:
        "维生素原B5（泛醇）、乳木果油（牛油果树果脂）、西班牙鼠尾草籽油；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "洁面后，用指尖将按摩霜涂于面部，轻柔打圈按摩5–6分钟，避开眼周；按摩结束后擦净或用清水洗净",
    },
    {
      label: "建议使用频率",
      value: "油性肌肤每周1次；干性肌肤每周2次，以肌肤状态及产品说明为准",
    },
    { label: "保存方法", value: "干燥阴凉处储存，避免阳光直射" },
    {
      label: "注意事项",
      value: "仅限外用，避免接触眼睛；如有不适请暂停使用；置于儿童不易触及处",
    },
    { label: "官方定价", value: "¥325.00" },
  ],
  usage:
    "洁面后，用指尖将按摩霜涂于清洁后的面部，以轻柔的打圈方式按摩5–6分钟，避开眼周。按摩结束后，用纸巾或洁面巾轻轻擦净，或用清水冲洗干净。官方建议油性肌肤每周使用1次，干性肌肤每周使用2次。",
  storage: "干燥阴凉处储存，避免阳光直射；使用后请保持包装清洁，具体以包装标示为准。",
  warning:
    "本品仅限外用，避免直接接触眼睛及眼周区域；如有不适，请暂停使用。请置于儿童不易触及的地方，新旧包装随机发货，实际规格及使用说明以到货包装标示为准。",
  suitableFor: "需要洁面后进行面部按摩护理，并关注肌肤水润、柔滑状态的人群。",
  notSuitableFor: "眼周区域请避开；肌肤不适或对本品成分过敏者请暂停使用，必要时咨询专业人士。",
  skus: [
    {
      id: "amway-massage-cream-40577-100ml",
      name: "100ml 单支装",
      subtitle: "面部按摩霜 · 维生素原B5与乳木果油",
      priceCny: 325,
      netContentText: "100ml",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40577",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

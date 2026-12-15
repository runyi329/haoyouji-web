import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40514_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40514";

export const amwayProduct40514: AmwayProduct = {
  key: "amway-product-40514",
  skuCode: "40514",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "平衡",
  name: "雅姿®平衡洁面啫喱",
  shortName: "平衡洁面啫喱",
  subtitle: "深层清洁毛孔，打造哑光肌",
  description:
    "以氨基酸衍生物（椰油酰谷氨酸二钠）为清洁基底，搭配 PCA 锌与库拉索芦荟叶汁，清凉啫喱质地加水揉出绵密泡沫，洗去毛孔污垢与多余油脂。定位油性与偏油性肌肤的日常洁面，洗后干净舒爽，帮助平衡肌肤水油。",
  priceCny: 248,
  officialPriceCny: 248,
  salesText: "已售 395",
  collectionCount: 499,
  badges: ["氨基酸洁净", "PCA锌控油", "绵密泡沫"],
  galleryMode: "poster",
  theme: {
    forest: "#2c5f47",
    forestDeep: "#183b2b",
    green: "#5c9f7b",
    greenSoft: "#e7f3ec",
    heroBg: "#f6fbf7",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40514_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40514_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40514_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40514_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一支啫喱，洗出清爽哑光",
    description:
      "氨基酸衍生物负责洁净，PCA 锌与芦荟负责舒润平衡；每天早晚的洁面，也能洗得干净而不潦草。",
  },
  highlights: [
    {
      icon: "flask",
      title: "氨基酸衍生物洁净",
      description:
        "以椰油酰谷氨酸二钠为氨基酸表面活性剂，兼具清洁力与温和度，深入洗去毛孔污垢与多余油脂，敏感肌也适用。",
    },
    {
      icon: "leaf",
      title: "PCA 锌 + 芦荟",
      description:
        "PCA 锌帮助减少皮脂分泌、平衡肌肤水油；库拉索芦荟叶汁帮助舒润肌肤，洗后干净舒爽。",
    },
    {
      icon: "droplets",
      title: "清凉啫喱，绵密泡沫",
      description:
        "啫喱质地清爽不厚重，加水揉搓即起绵密泡沫，轻轻按摩全脸后冲净，肌肤呈现清爽哑光状态。",
    },
  ],
  story: {
    kicker: "CLEANSE & BALANCE",
    title: "把油光洗掉，把清爽留下",
    description:
      "温水打湿脸颊，挤一段啫喱在手心，加水揉开，泡沫轻轻推过额头、鼻翼与下巴；冲净后，皮肤是干净的、哑光的，也是舒展的。",
    note: "平衡洁面啫喱把清洁与舒润放在同一步：氨基酸衍生物洗去毛孔污垢与多余油脂，PCA 锌帮助平衡水油，芦荟叶汁带来柔润；它是雅姿臻萃美肌系列里负责“净化屏障”的那一步。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心成分与质地",
    unit: "关键信息",
    note: "成分与用法整理自官方详情页及包装标示；完整成分、含量以实物包装为准。",
    items: [
      {
        label: "净含量",
        value: "125g",
        note: "软管装，新旧包装随机发货",
      },
      {
        label: "清洁基底",
        value: "椰油酰谷氨酸二钠",
        note: "氨基酸衍生物，官方称有助于洁净肌肤",
      },
      {
        label: "控油成分",
        value: "PCA 锌",
        note: "帮助减少皮脂分泌、平衡肌肤水油",
      },
      {
        label: "舒润成分",
        value: "库拉索芦荟叶汁",
        note: "官方称有助于舒润肌肤",
      },
      {
        label: "植萃成分",
        value: "西班牙鼠尾草籽油",
        note: "即“宏邦奇亚”白奇亚籽植粹，采用奇亚籽微脂囊技术",
      },
      {
        label: "质地",
        value: "清凉啫喱",
        note: "绵密泡沫，洁净控油",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "使用方式、保存条件与注意事项，下单前请先确认；新旧包装随机发货，包装焕新、品质如一。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "CLEAN, BALANCED",
    title: "把清爽，留在每天的早晚。",
    description:
      "从一次认真的洁面开始，让油光退场，让肌肤回到干净舒展的状态。",
  },
  specs: [
    { label: "商品编号", value: "40514" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®平衡洁面啫喱" },
    { label: "净含量", value: "125g" },
    { label: "产品类型", value: "洁面啫喱（面部清洁类化妆品）" },
    {
      label: "主要成分",
      value:
        "水、椰油酰胺丙基甜菜碱、椰油酰谷氨酸二钠、甘油、丙烯酸（酯）类共聚物、PEG-120 甲基葡糖二油酸酯等；微量成分含 PCA 锌、库拉索芦荟叶汁、西班牙鼠尾草籽油、生育酚（维生素E）等，完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "用温水湿润肌肤后，取适量本品于掌心，加适量水揉搓出泡沫，轻轻按摩整个面部，然后清洗干净",
    },
    { label: "使用顺序", value: "卸妆之后、柔肤水之前" },
    { label: "适用肤质", value: "油性与偏油性肌肤；官方问答说明敏感肌也适用" },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2021119578" },
    { label: "产品标准号", value: "Q/ALZG 23" },
    { label: "产地", value: "广东" },
    { label: "包装说明", value: "新旧包装随机发货" },
    { label: "官方定价", value: "¥248.00" },
  ],
  usage:
    "用温水湿润肌肤后，取适量本品于掌心，加适量水揉搓出泡沫，轻轻按摩整个面部，然后清洗干净。官方推荐护肤步骤为卸妆、洁面、柔肤水、肌底液、精华、眼霜、面霜/乳液、防晒。",
  storage:
    "于干燥阴凉处储存，避免阳光直射；请于包装标注限期使用日期前使用。",
  warning:
    "仅限外用，避免直接接触眼睛。如有不适，请暂停使用；如不慎入眼，请立即用清水冲洗。请置于儿童不易触及的地方。",
  suitableFor:
    "油性与偏油性肌肤的日常洁面；官方问答说明其选用氨基酸表面活性剂，敏感肌也适用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40514-125g",
      name: "125g 正装",
      subtitle: "氨基酸洁净 · 净澈控油",
      priceCny: 248,
      netContentText: "125g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40514",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

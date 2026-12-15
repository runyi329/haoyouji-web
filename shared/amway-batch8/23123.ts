import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_23123_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/23123";

export const amwayProduct23123: AmwayProduct = {
  key: "amway-product-23123",
  skuCode: "23123",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "健康组合",
  name: "纽崔莱女士元气组合",
  shortName: "女士元气组合",
  subtitle: "早晚各一袋，随身好元气",
  description:
    "把倍立健片、深海鱼油胶囊与月见草油胶囊分装进随身小袋：每袋 4.12 克，含 14 种维生素、10 种矿物质与 20 种植物提取物，以及含 EPA、DHA 的鱼油和 γ-亚麻酸。一盒 60 袋，早晚各一袋，通勤、出差都能装进口袋。",
  priceCny: 880,
  officialPriceCny: 880,
  salesText: "已售 2,572",
  collectionCount: 4163,
  badges: ["早晚各一袋", "14 种维生素", "独立口袋装"],
  galleryMode: "poster",
  theme: {
    forest: "#7a1f3d",
    forestDeep: "#4c1027",
    green: "#c23a63",
    greenSoft: "#fbe8ee",
    heroBg: "#fdf5f7",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_23123_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_23123_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_23123_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_23123_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WOMEN'S VITAL PACK",
    title: "一只小袋，装下早晚的营养",
    description:
      "倍立健、深海鱼油、月见草油装进一只小袋，按早、晚分装；一袋 10 粒，配一杯温水送服。",
  },
  highlights: [
    {
      icon: "package",
      title: "早晚分装，一袋即食",
      description:
        "每盒 60 袋，日用与夜用分开包装；撕开一袋，配一杯温水即可，不必逐个瓶罐数粒。",
    },
    {
      icon: "leaf",
      title: "倍立健打底",
      description:
        "每袋含维生素片、矿物质片、植物营养素片各两片，汇集 14 种维生素、10 种矿物质与 20 种植物提取物。",
    },
    {
      icon: "droplets",
      title: "鱼油与月见草油",
      description:
        "深海鱼油胶囊提供 EPA 与 DHA 共 0.34 克；月见草油胶囊搭配琉璃苣籽油，提供 125 毫克 γ-亚麻酸。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把营养，分装进每天的两个时刻",
    description:
      "早晨出门前撕开一袋日用装，晚上回家再拆一袋夜用装，温水随餐送服；不用在几个瓶罐之间数粒，包里也不占地方。",
    note: "女士元气组合把三款纽崔莱产品按早、晚分装：倍立健片提供多种维生素与矿物质，深海鱼油带来 EPA、DHA，月见草油带来 γ-亚麻酸。它不用于预防或治疗疾病，日常饮食均衡仍是第一位，组合只是让补充更省心。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "每袋里有什么",
    unit: "每袋（4.12 克）",
    note: "数据整理自官方详情页营养成分表；每盒 60 袋，共 247.2 克，具体以包装标示为准。",
    items: [
      {
        label: "倍立健片",
        value: "6 片",
        note: "维生素片、矿物质片、植物营养素片各 2 片",
      },
      {
        label: "深海鱼油胶囊",
        value: "2 粒（736mg）",
        note: "EPA 与 DHA 合计 0.34g",
      },
      {
        label: "月见草油胶囊",
        value: "2 粒（814mg）",
        note: "γ-亚麻酸 125mg",
      },
      {
        label: "维生素与矿物质",
        value: "14 种 + 10 种",
        note: "倍立健片配方",
      },
      {
        label: "植物提取物",
        value: "20 种",
        note: "绿、橘黄、红、紫、黑五色植物",
      },
      {
        label: "每盒袋数",
        value: "60 袋",
        note: "每天 2 袋，约 30 天",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款安利海外购的组合装：食用方法、保存方式与注意事项，下单前请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "DAILY RITUAL",
    title: "早晚各一袋，把元气装进口袋。",
    description: "不用数瓶罐，撕开一袋，配一杯温水就好。",
  },
  specs: [
    { label: "商品编号", value: "23123" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱女士元气组合" },
    { label: "净含量", value: "247.2 克（4.12 克 × 60 袋）" },
    {
      label: "产品类型",
      value: "健康组合（倍立健片、深海鱼油胶囊、月见草油胶囊）",
    },
    {
      label: "组合内容",
      value: "倍立健片（维生素片、矿物质片、植物营养素片）、深海鱼油胶囊、月见草油胶囊",
    },
    {
      label: "每袋规格",
      value: "4.12 克：倍立健片 6 片、深海鱼油胶囊 2 粒、月见草油胶囊 2 粒",
    },
    {
      label: "主要营养",
      value:
        "14 种维生素、10 种矿物质、20 种植物提取物；每袋含 EPA 与 DHA 共 0.34 克、γ-亚麻酸 125 毫克",
    },
    { label: "使用方法", value: "每天两次，每次一袋，用水随餐服用" },
    {
      label: "保存方法",
      value: "存放于干燥阴凉处，避免高温、潮湿与阳光直射",
    },
    { label: "保质期", value: "见产品底部单独注明的日期" },
    { label: "产地", value: "美国" },
    { label: "官方定价", value: "¥880.00" },
  ],
  usage:
    "每天两次，每次一袋，用水随餐服用；早晚各一袋，撕开包装后直接取出片剂与胶囊吞服。",
  storage:
    "存放于干燥阴凉处，避免高温、潮湿与阳光直射；请置于儿童触及不到的地方。",
  warning:
    "本品为安利海外购的健康组合食品，不用于预防或治疗疾病，不能代替药物。请按包装标示的食用量食用；正在服药、孕期或哺乳期，以及对鱼类或相关成分过敏者，食用前请咨询医生。",
  suitableFor:
    "希望把多种维生素、矿物质与鱼油、月见草油补充简化成早晚各一袋的成年女性；经常出差、通勤或三餐不规律的上班族。",
  notSuitableFor:
    "未成年人、孕期及哺乳期女性不宜自行食用；对鱼类、琉璃苣籽油、月见草籽油等成分过敏者不宜食用。",
  skus: [
    {
      id: "amway-product-23123-60",
      name: "60 袋/盒（247.2 克）",
      subtitle: "早晚各一袋 · 独立口袋装",
      priceCny: 880,
      netContentText: "247.2 克（4.12 克 × 60 袋）",
      unitLabel: "盒",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=23123",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

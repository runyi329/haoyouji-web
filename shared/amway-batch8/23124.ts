import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_23124_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/23124";

export const amwayProduct23124: AmwayProduct = {
  key: "amway-product-23124",
  skuCode: "23124",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "健康组合",
  name: "纽崔莱黄金营养组合",
  shortName: "黄金营养组合",
  subtitle: "早晚各一袋，金质好状态",
  description:
    "把倍立健片、深海鱼油胶囊与健络精华分装进随身小袋：每袋 5.75 克，含 14 种维生素、10 种矿物质与 20 种植物提取物，以及 DHA 与 EPA 合计 0.5 克、葡萄糖胺硫酸盐与 MSM 各 750 毫克。一盒 60 袋，早晚各一袋，撕开配温水随餐服用。",
  priceCny: 880,
  officialPriceCny: 880,
  salesText: "已售 1,667",
  collectionCount: 2207,
  badges: ["早晚各一袋", "14 种维生素", "葡萄糖胺 + MSM"],
  galleryMode: "poster",
  theme: {
    forest: "#4f2a6b",
    forestDeep: "#331a46",
    green: "#b08a45",
    greenSoft: "#f2ecf6",
    heroBg: "#fbf8f3",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_23124_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_23124_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_23124_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_23124_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "GOLDEN PACK",
    title: "一只小袋，装下五类营养",
    description:
      "倍立健、深海鱼油、健络精华装进一只小袋，按早、晚分装；一袋 5.75 克，配一杯温水随餐送服。",
  },
  highlights: [
    {
      icon: "package",
      title: "早晚各一袋，60 袋装",
      description:
        "每盒 60 袋，日用与夜用分开包装；撕开一袋，片剂与胶囊一次取齐，不必逐个瓶罐数粒。",
    },
    {
      icon: "leaf",
      title: "倍立健打底",
      description:
        "每袋含维生素片、矿物质片、植物营养素片各两片，汇集 14 种维生素、10 种矿物质与 20 种植物提取物。",
    },
    {
      icon: "droplets",
      title: "鱼油与健络精华",
      description:
        "深海鱼油胶囊 2 粒，提供 DHA 与 EPA 合计 0.5 克，并添加有机奇亚籽油；健络精华 3 片，葡萄糖胺硫酸盐与 MSM 各 750 毫克。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把营养，分装进早晚两只小袋",
    description:
      "早晨出门前撕开一袋日用装，晚饭后再拆一袋夜用装，温水随餐送服；不用在几个瓶罐之间数粒，口袋里也不占地方。",
    note: "黄金营养组合面向希望在中老年保持积极生活状态的人：倍立健片提供多种维生素与矿物质，深海鱼油带来 DHA、EPA，健络精华带来葡萄糖胺与 MSM。它不用于预防或治疗疾病，均衡饮食与规律生活仍是第一位，组合只是让补充更省心。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "每袋里有什么",
    unit: "每袋（5.75 克）",
    note: "数据整理自官方详情页营养成分表；每盒 60 袋，共 345 克，具体以包装标示为准。",
    items: [
      {
        label: "倍立健片",
        value: "6 片",
        note: "维生素片、矿物质片、植物营养素片各 2 片",
      },
      {
        label: "深海鱼油胶囊",
        value: "2 粒（972mg）",
        note: "DHA 与 EPA 合计 0.5g，维生素 E 24mg",
      },
      {
        label: "健络精华",
        value: "3 片（2,207mg）",
        note: "葡萄糖胺硫酸盐 750mg、MSM 750mg",
      },
      {
        label: "维生素与矿物质",
        value: "14 种 + 10 种",
        note: "倍立健片配方",
      },
      {
        label: "植物提取物",
        value: "20 种",
        note: "含五色植物提取物",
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
    kicker: "GOLDEN YEARS",
    title: "早晚各一袋，把好状态装进口袋。",
    description: "不用数瓶罐，撕开一袋，配一杯温水就好。",
  },
  specs: [
    { label: "商品编号", value: "23124" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱黄金营养组合" },
    { label: "净含量", value: "345 克（5.75 克 × 60 袋）" },
    {
      label: "产品类型",
      value: "健康组合食品（倍立健片、深海鱼油胶囊、健络精华）",
    },
    {
      label: "组合内容",
      value: "倍立健片（维生素片、矿物质片、植物营养素片）、深海鱼油胶囊、健络精华",
    },
    {
      label: "每袋规格",
      value: "5.75 克：倍立健片 6 片、深海鱼油胶囊 2 粒、健络精华 3 片",
    },
    {
      label: "主要营养",
      value:
        "14 种维生素、10 种矿物质、20 种植物提取物；DHA 与 EPA 合计 0.5 克；葡萄糖胺硫酸盐与 MSM 各 750 毫克",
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
    "每天两次，每次一袋，用水随餐服用；早晚各一袋，撕开包装后取出片剂与胶囊，以温水送服。",
  storage:
    "请存放于干燥阴凉处，避免高温、潮湿与阳光直射；请置于儿童触及不到的地方。",
  warning:
    "本品为安利海外购的健康组合食品，不用于预防或治疗疾病，不能代替药物。孕妇和哺乳期妇女避免食用；对虾、蟹、鱼类或大豆等成分过敏者请谨慎。高血压、糖尿病、哮喘、肝或心脏病、高钙血症患者，以及手术前后服用抗凝剂、抗血小板药、镇静剂者，服用前请咨询专业人士。本品可能引起皮肤过敏反应，如有不适请停止食用并咨询专业人士；请置于儿童触及不到的地方，不要给还不能吞咽药片的儿童食用，6 岁以下儿童应避免过量摄入铁。跨境商品可能无中文标签，可通过安利海外购网页查看中文电子标签。",
  suitableFor:
    "希望把多种维生素、矿物质、鱼油与关节营养补充简化为早晚各一袋的中年与老年人群；日常饮食不均衡、经常外出或不方便同时服用多个瓶罐的人。",
  notSuitableFor:
    "孕妇和哺乳期妇女避免食用；对虾、蟹、鱼类或大豆等成分过敏者不宜食用；还不能吞咽药片的儿童不宜食用。",
  skus: [
    {
      id: "amway-product-23124-60",
      name: "60 袋/盒（345 克）",
      subtitle: "早晚各一袋 · 独立口袋装",
      priceCny: 880,
      netContentText: "345 克（5.75 克 × 60 袋）",
      unitLabel: "盒",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=23124",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

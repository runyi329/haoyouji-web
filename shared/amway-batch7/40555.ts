import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40555_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40555";

export const amwayYouthSerum40555: AmwayProduct = {
  key: "amway-youth-serum-40555",
  skuCode: "40555",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿青春精华露",
  shortName: "青春精华露",
  subtitle: "强韧屏障，维稳肌肤",
  description:
    "以巴尔干苣苔叶提取物与笼形补水因子为核心，搭配神经酰胺3、西班牙鼠尾草籽油，以及越桔、蓝莓、枸杞三重浆果发酵成分，帮助修护、锁水并稳固肌肤屏障。轻盈油露质地，滴管取用，用于柔肤水与肌底液之后，早晚皆可使用。",
  priceCny: 545,
  officialPriceCny: 545,
  salesText: "已售 5,461",
  collectionCount: 1894,
  badges: ["强韧屏障", "以油养肤", "30ml"],
  galleryMode: "poster",
  theme: {
    forest: "#5a4a33",
    forestDeep: "#3a2f22",
    green: "#b8934a",
    greenSoft: "#f6eedf",
    heroBg: "#fcf8ef",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40555_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 17 },
    (_, index) =>
      `${AMWAY_40555_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40555_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40555_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "先稳住屏障，再谈润养",
    description:
      "从柔肤水与肌底液之后开始，用一瓶油精华露，把修护、锁水与油分补进日常护肤。",
  },
  highlights: [
    {
      icon: "shield",
      title: "修护屏障",
      description:
        "巴尔干苣苔叶提取物帮助修护肌肤、焕新活力；神经酰胺3通过模拟健康的皮肤屏障结构补充所需油脂，帮助天然保护层更新。",
    },
    {
      icon: "droplets",
      title: "24 小时长效保湿",
      description:
        "笼形补水因子有助于肌肤锁水；官方第三方测试显示，单次使用后 24 小时内均见显著保湿效果，实际效果因人而异。",
    },
    {
      icon: "leaf",
      title: "植萃油分，质地不厚重",
      description:
        "来自纽崔莱农场的西班牙鼠尾草籽油，配合奇亚籽微脂囊技术与三重浆果发酵成分，润养肌肤而不显厚重。",
    },
  ],
  story: {
    kicker: "OIL SERUM RITUAL",
    title: "以油养肤，把水分留在屏障里",
    description:
      "洁面、柔肤水与肌底液之后，取适量精华露滴于掌心，用指尖点涂下巴、脸颊与额头，再由指腹轻柔推抹至吸收。想做得更完整，可按官方油敷法：取 2–3 滴管涂满面部，敷上雅姿片状面膜 15 分钟后取下洗净，再继续日常护肤。",
    note: "雅姿臻萃美肌系列以来自纽崔莱农场的白奇亚籽植粹为核心，对应「5 大屏障」中的润养屏障需求。青春精华露把修护、锁水与油分放进同一瓶：屏障稳了，水分才留得住，后续面霜也更好发挥。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "成分矩阵与用法",
    unit: "关键信息",
    note: "成分、用法与测试信息整理自官方包装及详情页；配方版本与包装标示以实物为准。",
    items: [
      {
        label: "修护成分",
        value: "巴尔干苣苔",
        note: "叶提取物，帮助修护肌肤、焕新活力",
      },
      {
        label: "屏障成分",
        value: "神经酰胺3",
        note: "补充屏障所需油脂，帮助保护层更新",
      },
      {
        label: "补水成分",
        value: "笼形补水因子",
        note: "指甘油丙烯酸酯/丙烯酸共聚物，帮助锁水",
      },
      {
        label: "油分来源",
        value: "白奇亚籽油",
        note: "西班牙鼠尾草籽油，源自纽崔莱农场",
      },
      {
        label: "使用顺序",
        value: "肌底液之后",
        note: "精华步骤，后续接眼霜、面霜与防晒",
      },
      {
        label: "净含量",
        value: "30ml",
        note: "滴管瓶装，新旧包装随机发货",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、油敷法与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "STEADY, THEN GLOW",
    title: "屏障稳了，肌肤才有底气。",
    description: "把修护、锁水与油分，留在每天的精华步骤里。",
  },
  specs: [
    { label: "商品编号", value: "40555" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿青春精华露" },
    { label: "净含量", value: "30ml" },
    { label: "产品类型", value: "精华露（油精华，OIL SERUM）" },
    {
      label: "主要成分",
      value:
        "巴尔干苣苔叶提取物、西班牙鼠尾草籽油、神经酰胺3、透明质酸钠、越桔与枸杞果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "取适量滴于掌心，用指尖涂抹于下巴、脸颊和额头，再由指腹轻柔推抹至吸收",
    },
    {
      label: "使用顺序",
      value: "卸妆、洁面 → 柔肤水 → 肌底液 → 本品 → 眼霜 → 面霜/乳液 → 防晒",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "包装说明", value: "新旧包装随机发货，包装焕新、品质如一" },
    { label: "官方定价", value: "¥545.00" },
  ],
  usage:
    "早晚皆可使用。洁面、柔肤水与肌底液之后，取适量滴于掌心，用指尖点涂下巴、脸颊与额头，再由指腹轻柔推抹至吸收。油敷法：清洁并涂好保湿柔肤水与肌底精华液后，取 2–3 滴管涂抹面部，干燥区域可多涂一点，敷上雅姿片状面膜 15 分钟后取下洗净，再继续后续护肤步骤。",
  storage: "于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适请暂停使用。请置于儿童不易触及的地方。新旧包装随机发货，以收到实物为准。",
  suitableFor:
    "适合各种肤质使用；也适合因睡眠不足、工作压力、都市污染与换季温差而感觉肌肤干燥、状态不稳的人。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-youth-serum-40555-30ml",
      name: "30ml 正装",
      subtitle: "强韧屏障 · 维稳肌肤",
      priceCny: 545,
      netContentText: "30ml",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40555",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

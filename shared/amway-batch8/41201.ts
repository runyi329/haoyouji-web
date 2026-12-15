import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41201_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41201";

export const amwayProduct41201: AmwayProduct = {
  key: "amway-product-41201",
  skuCode: "41201",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜®滋润沐浴乳 1L",
  shortName: "滋润沐浴1L",
  subtitle: "一瓶多效，浴见原生肌",
  description:
    "以橄榄神经酰胺、乳木果油与纽崔莱白奇亚籽植萃为核心，配合洁面级氨基酸表活，洗去油腻、灰尘与汗味，浴后补水不拔干。1L 按压泵瓶装，取用顺手，适合浴室常备与家庭共用。",
  priceCny: 186,
  officialPriceCny: 186,
  salesText: "已售 1.8 万",
  collectionCount: 1986,
  badges: ["多效合一", "净润养肤", "1L 大容量"],
  galleryMode: "poster",
  theme: {
    forest: "#4a3a22",
    forestDeep: "#2f2415",
    green: "#c97c3c",
    greenSoft: "#f8ecd9",
    heroBg: "#fbf5eb",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41201_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 17 },
    (_, index) =>
      `${AMWAY_41201_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41201_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41201_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY YAMEI",
    title: "一瓶多效，净润锁养",
    description:
      "洁净、补水、修护与抗氧化，收在同一瓶 1L 沐浴乳里；洗完不干不涩，也不必再添一道步骤。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "1 补 2 锁 3 养",
      description:
        "乳木果油与天然保湿因子密集补水，橄榄神经酰胺与透明质酸钠帮助强韧屏障，纽崔莱白奇亚籽协同抗氧化护理。",
    },
    {
      icon: "leaf",
      title: "富含植萃精华",
      description:
        "神经酰胺源自橄榄油，白奇亚籽来自纽崔莱；搭配甘油与牛油果树果脂，滋润但不厚重，浴后肌肤不拔干。",
    },
    {
      icon: "shield",
      title: "温和洁净，四项不添加",
      description:
        "含洁面级氨基酸表活月桂酰肌氨酸钠；配方不含动物来源成分、硫酸盐表活、人工色素与卡松防腐剂，洗后不干涩紧绷。",
    },
  ],
  story: {
    kicker: "BATH RITUAL",
    title: "1L 的大橘瓶，放在浴室顺手的位置",
    description:
      "按压一泵，乳液质地遇水就起泡，温水冲净后留下一层柔润；空气里是桃香、柑橘与百合的清甜，像把一小片果园搬进了浴室。",
    note: "雅蜜滋润沐浴乳把「洗」与「养」放在同一步：清洁交给氨基酸表活，滋润交给橄榄神经酰胺、乳木果油与玻尿酸，抗氧化护理交给白奇亚籽。1L 按压泵瓶装是它最实在的地方——不用频繁补货，全家共用也从容。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与规格",
    unit: "关键信息",
    note: "整理自官方详情页与包装标示；百分比数据来自 150 位 18–50 岁受访者为期 2 周的消费者自测，实际效果因人而异。",
    items: [
      { label: "净含量", value: "1L", note: "按压泵瓶装" },
      { label: "氨基酸表活", value: "月桂酰肌氨酸钠", note: "洁面级表活，温和净透" },
      { label: "橄榄神经酰胺", value: "神经酰胺 NP", note: "源自橄榄油，帮助强韧屏障" },
      { label: "白奇亚籽", value: "西班牙鼠尾草籽油", note: "纽崔莱来源，协同抗氧化" },
      { label: "乳木果油", value: "添加量 ×50", note: "与自身旧款产品相比" },
      {
        label: "纯净配方",
        value: "4 项不添加",
        note: "动物来源成分、硫酸盐表活、人工色素、卡松防腐剂",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件与注意事项，下单前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SOFTER EVERYDAY",
    title: "每天十分钟，洗回柔软。",
    description: "把沐浴当成一天里最不必赶时间的那一段，让肌肤记住被照顾的感觉。",
  },
  specs: [
    { label: "商品编号", value: "41201" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜®滋润沐浴乳 1L" },
    { label: "净含量", value: "1L" },
    { label: "产品类型", value: "沐浴乳（身体清洁类化妆品）" },
    {
      label: "香型",
      value: "清新花果调：前调多汁桃香、清新柑橘；中调百合、茉莉、玫瑰、橙花；后调日光菊、雪松、香草",
    },
    {
      label: "主要成分",
      value:
        "水、C14-16 烯烃磺酸钠、月桂酰肌氨酸钠、甘油、牛油果树果脂、西班牙鼠尾草籽油、透明质酸钠、神经酰胺 NP 等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "湿润肌肤后，取适量涂于浴球或手中，涂抹于身体并轻揉按摩至起泡后冲洗干净",
    },
    { label: "保存方法", value: "储存在阴凉干燥处，避免阳光直射" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2023112048" },
    { label: "产品标准号", value: "Q/ALZG 114" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥186.00" },
  ],
  usage:
    "湿润肌肤后，取适量本品涂于浴球或手中，涂抹于身体，轻揉按摩至起泡后冲洗干净。",
  storage:
    "储存在阴凉干燥处，避免阳光直射；请于包装标注日期前使用。携带外出时，将泵嘴按压至初始位置并旋紧，用纸巾包好泵头后装袋，避免撒漏。",
  warning:
    "仅限外用。如有不适，请暂停使用；如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。请置于儿童不易触及的地方。",
  suitableFor:
    "日常沐浴后容易干燥、紧绷，希望清洁与滋润兼顾的成年人；1L 按压泵瓶装也适合家庭共用。",
  notSuitableFor:
    "对本品任何成分过敏者不宜使用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-body-wash-41201-1l",
      name: "1L 泵瓶装",
      subtitle: "净润养肤大橘瓶",
      priceCny: 186,
      netContentText: "1L",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41201",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41202_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41202";

export const amwayProduct41202: AmwayProduct = {
  key: "amway-product-41202",
  skuCode: "41202",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜清爽去角质沐浴露400mL",
  shortName: "清爽沐浴400",
  subtitle: "磨砂沐浴一步到位",
  description:
    "以胡桃壳粉、甜扁桃壳粉与杏籽粉三种天然磨砂粒子，搭配萃取自橄榄油的神经酰胺与玻尿酸钠，在沐浴中同时完成去角质、清洁与保湿。弱酸性表活配方，泡沫细腻、一冲即净，带有清新花果香，400mL 按压瓶适合日常沐浴使用。",
  priceCny: 98,
  officialPriceCny: 98,
  salesText: "已售 3,406",
  collectionCount: 1156,
  badges: ["天然磨砂粒子", "橄榄油神经酰胺", "6 大不添加"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5e52",
    forestDeep: "#1f4038",
    green: "#6aa88e",
    greenSoft: "#eaf4ee",
    heroBg: "#f6fbf8",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_41202_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41202_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41202_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41202_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY YAMEI",
    title: "磨砂、清洁、保湿，一次完成",
    description:
      "把去角质做进每天的沐浴里：细小的天然磨砂粒子负责抛光，神经酰胺与玻尿酸钠留下水润，洗完不干涩。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "天然细滑磨砂粒子",
      description:
        "胡桃壳粉、甜扁桃壳粉与杏籽粉三种天然来源颗粒，圆滑细腻，在打圈按摩中轻柔带走老废角质。",
    },
    {
      icon: "droplets",
      title: "边洗边补水",
      description:
        "萃取自橄榄油的神经酰胺与玻尿酸钠搭配，帮助肌肤锁住水分；细腻泡沫一冲即净，洗后不紧绷。",
    },
    {
      icon: "shield",
      title: "温和弱酸配方",
      description:
        "6 大不添加：硫酸盐表面活性剂、邻苯二甲酸盐、尼泊金酯类防腐剂、动物来源成分、卡松类防腐剂与人工色素；pH 值 5.3–6.7。",
    },
  ],
  story: {
    kicker: "BATH ROUTINE",
    title: "把磨砂，放进每天的沐浴里",
    description:
      "淋浴间的水汽升起来，按压两下，浅绿色的膏体里藏着细小的棕色颗粒。在手肘、膝盖和手臂上轻轻打圈，冲水之后皮肤摸起来更细滑，空气里还留着淡淡的柑橘与花香。",
    note: "传统磨砂膏颗粒偏粗，用完往往还要再洗一遍沐浴露。这款把磨砂粒子做进沐浴露，一步完成去角质与清洁；神经酰胺与玻尿酸钠负责保湿，针叶樱桃提取物帮助肌肤抗氧化。官方资料称每日磨砂洗浴不伤肤，仍建议按自己的肤况调整使用频率。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与数据",
    unit: "关键信息",
    note: "配方与试验数据整理自官方产品详情页；具体成分、含量与包装版本以实物标示为准。",
    items: [
      {
        label: "磨砂粒子",
        value: "3 种天然来源",
        note: "胡桃壳粉、甜扁桃壳粉、杏籽粉",
      },
      {
        label: "保湿组合",
        value: "神经酰胺 NP + 玻尿酸钠",
        note: "神经酰胺萃取自橄榄油",
      },
      {
        label: "植萃成分",
        value: "针叶樱桃果提取物",
        note: "成分表标示为凹缘金虎尾果提取物",
      },
      {
        label: "pH 值",
        value: "5.3–6.7",
        note: "弱酸性表活配方",
      },
      {
        label: "即刻粗糙度",
        value: "-45.38%",
        note: "官方第三方评估：33 位受试者使用 30 分钟后",
      },
      {
        label: "净含量",
        value: "400 mL",
        note: "按压泵瓶，1L 为同系列另一规格",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用步骤、保存方式与注意事项，下单前建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SMOOTHER SHOWER",
    title: "每天几分钟，洗出细腻触感。",
    description: "按压、打圈、冲净，三步之后，让肌肤回到光滑水润的状态。",
  },
  specs: [
    { label: "商品编号", value: "41202" },
    { label: "品牌", value: "雅蜜 g&h BODY CARE" },
    { label: "产品名称", value: "雅蜜®清爽去角质沐浴露" },
    { label: "净含量", value: "400 mL" },
    { label: "产品类型", value: "沐浴露（去角质/磨砂沐浴露）" },
    {
      label: "主要成分",
      value:
        "水、C14-16 烯烃磺酸钠、椰油酰胺丙基羟基磺基甜菜碱、甘油、凹缘金虎尾果提取物、聚季铵盐-7 等；完整成分以包装标示为准",
    },
    {
      label: "去角质成分",
      value: "胡桃壳粉、甜扁桃壳粉、杏籽粉（物理去角质）",
    },
    {
      label: "香型",
      value:
        "清新花果调：前调混合柑橘、橙子、薰衣草；中调洋甘菊、天竺葵、葡萄柚；后调檀香、香根草、广藿香",
    },
    {
      label: "使用方法",
      value: "取适量于掌心，在身体肌肤上轻柔打圈按摩，再以清水洗净",
    },
    { label: "保存方法", value: "储存在阴凉干燥处，避免阳光直射" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2023113418" },
    { label: "产品标准号", value: "Q/ALZG 114" },
    { label: "生产企业", value: "广州捷通日化制造有限公司" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥98.00" },
  ],
  usage:
    "取适量产品于掌心，加水揉搓后在身体肌肤上轻柔打圈按摩，手肘、膝盖、脚踝等角质易堆积处可多停留片刻，再以清水冲洗干净。官方资料称温和配方每日磨砂洗浴不伤肤，仍建议按自身肤况调整使用频率。",
  storage:
    "储存在阴凉干燥处，避免阳光直射。外出携带前，将泵嘴压到底并顺时针旋紧至无法旋转，擦净瓶身与泵头后用纸巾包好泵嘴，装入塑料袋密封，避免运输中受压撒漏。",
  warning:
    "仅限外用，避免接触眼睛；如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。如有不适，请暂停使用。本品仅物理作用去角质，请勿用于有伤口或破损的肌肤。请置于儿童不易触及的地方。",
  suitableFor:
    "希望在日常沐浴中温和去角质、改善肌肤粗糙与暗沉，同时兼顾清洁与保湿的成年人。",
  notSuitableFor:
    "肌肤有伤口、破损或正处于红肿不适状态者请暂不使用；对本品任何成分过敏者慎用；儿童不建议使用。",
  skus: [
    {
      id: "amway-refresh-bodywash-41202-400ml",
      name: "400mL 正装",
      subtitle: "天然磨砂粒子 · 清新花果调",
      priceCny: 98,
      netContentText: "400mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41202",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

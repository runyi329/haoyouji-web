import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41203_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41203";

export const amwayProduct41203: AmwayProduct = {
  key: "amway-product-41203",
  skuCode: "41203",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜清爽去角质沐浴露 1L",
  shortName: "清爽沐浴露1L",
  subtitle: "磨砂沐浴一步到位",
  description:
    "以胡桃壳粉、甜扁桃壳粉与杏籽粉三种天然磨砂粒子，搭配橄榄油神经酰胺与玻尿酸钠，把去角质、清洁与补水放进同一次沐浴。细腻泡沫一冲即净，每日使用也能温和去角质。",
  priceCny: 198,
  officialPriceCny: 198,
  salesText: "已售 2,779",
  collectionCount: 722,
  badges: ["天然磨砂粒子", "弱酸性表活", "6 大不添加"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5b47",
    forestDeep: "#1f3f31",
    green: "#6aa385",
    greenSoft: "#e7f2ea",
    heroBg: "#f6faf6",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_41203_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41203_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41203_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41203_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY YAMEI",
    title: "磨砂、清洁、补水，一步完成",
    description:
      "把去角质放回每天的沐浴里：颗粒细腻，泡沫好冲，洗后不干。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "三种天然磨砂粒子",
      description:
        "胡桃壳粉、甜扁桃壳粉与杏籽粉，颗粒圆滑细腻，揉搓无痛感，轻柔带走老废角质而不伤肌肤屏障。",
    },
    {
      icon: "droplets",
      title: "双重保湿因子",
      description:
        "橄榄油神经酰胺帮助锁水，玻尿酸钠为肌肤补充水分；边磨砂边补水，洗后水润不拔干。",
    },
    {
      icon: "leaf",
      title: "绿色针叶樱桃植萃",
      description:
        "添加纽崔莱绿色针叶樱桃提取物，帮助抵御环境氧化压力、中和自由基，肌肤舒缓轻盈。",
    },
  ],
  story: {
    kicker: "BATH RITUAL",
    title: "把去角质，放回每天的沐浴里",
    description:
      "温水打湿身体，取适量于掌心，轻柔打圈按摩，再用水冲净。颗粒随水带走，留下细腻与清爽。",
    note: "传统磨砂颗粒往往粗大、带尖锐边角，不适合天天用。这款沐浴露把天然磨砂粒子做细做圆，配合弱酸性表活，官方问答称可每日使用；磨砂、清洁、补水在同一步完成，浴后不必再额外去角质。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY DETAILS",
    title: "配方与使用要点",
    unit: "关键信息",
    note: "信息整理自官方详情长图与包装标示；具体成分与含量以实物包装为准。",
    items: [
      {
        label: "磨砂粒子",
        value: "3 种",
        note: "胡桃壳粉、甜扁桃壳粉、杏籽粉",
      },
      {
        label: "保湿因子",
        value: "2 重",
        note: "橄榄油神经酰胺、玻尿酸钠",
      },
      {
        label: "植萃精华",
        value: "绿色针叶樱桃",
        note: "纽崔莱绿色针叶樱桃提取物",
      },
      {
        label: "pH 值",
        value: "5.3–6.7",
        note: "官方标注的弱酸性范围",
      },
      {
        label: "6 大不添加",
        value: "温和亲肤",
        note: "不含硫酸盐表活、邻苯二甲酸盐、尼泊金酯类防腐剂、动物来源成分、卡松类防腐剂、人工色素",
      },
      {
        label: "净含量",
        value: "1L",
        note: "按压泵瓶装",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FRESHER EVERYDAY",
    title: "洗去粗糙，留下清爽。",
    description: "从今天的沐浴开始，把磨砂、清洁与补水放在同一步。",
  },
  specs: [
    { label: "商品编号", value: "41203" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜清爽去角质沐浴露 1L" },
    { label: "净含量", value: "1L" },
    { label: "产品类型", value: "沐浴露（去角质型）" },
    {
      label: "主要成分",
      value:
        "水、C14-16 烯烃磺酸钠、椰油酰胺丙基羟基磺基甜菜碱、丙二醇、甘油、凹缘金虎尾果提取物等；完整成分以包装标示为准",
    },
    {
      label: "磨砂粒子",
      value: "胡桃壳粉、甜扁桃壳粉、杏籽粉",
    },
    {
      label: "使用方法",
      value: "取适量于掌心，轻柔打圈按摩全身，再用清水洗净",
    },
    {
      label: "保存方法",
      value: "储存在阴凉干燥处，避免阳光直射",
    },
    { label: "产品标准号", value: "Q/ALZG 114" },
    { label: "备案编号", value: "粤G妆网备字2023118418" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥198.00" },
  ],
  usage:
    "沐浴时取适量于掌心，加水揉出泡沫后轻柔打圈按摩全身，肘部、膝盖等角质较厚的部位可多停留片刻，再用清水洗净。官方问答称可每日使用，也可用于卸除身体防晒。",
  storage:
    "储存在阴凉干燥处，避免阳光直射，并于包装标注的限期使用日期前用完。携带外出时，将泵嘴按压到底并顺时针旋紧，擦净泵头后用纸巾包好、装入塑料袋密封，避免受压撒漏。",
  warning:
    "仅限外用，避免接触眼睛；如不慎入眼，请立即用大量清水冲洗。如有不适，请暂停使用；症状持续或严重时，请咨询医生。本品仅物理作用去角质，请置于儿童不易触及的地方。",
  suitableFor:
    "关注身体肌肤粗糙、角质堆积，希望在日常沐浴中温和去角质的成年人。",
  notSuitableFor:
    "肌肤有破损、红肿或明显不适时请暂停使用；对本品任何成分过敏者慎用；儿童应在成人陪同下使用。",
  skus: [
    {
      id: "amway-refresh-body-wash-41203-1l",
      name: "1L 正装",
      subtitle: "磨砂 · 清洁 · 补水",
      priceCny: 198,
      netContentText: "1L",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41203",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

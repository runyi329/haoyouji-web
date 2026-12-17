import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42194_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42194";

export const amwayProduct42194: AmwayProduct = {
  key: "amway-product-42194",
  skuCode: "42194",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "工具",
  name: "雅姿美肌小冰锤",
  shortName: "雅姿美肌小冰锤",
  subtitle: "冰感双头，轻柔按摩",
  description:
    "外壳采用 ABS 材质，搭配铝片金属件，内含冷凝液，采用弧面冰敷头与曲面点按头双头设计。物理降温，无需插电充电，放入冰箱冷冻层 30 分钟后取出，可用于日常面部与细节部位按摩。",
  priceCny: 88,
  officialPriceCny: 88,
  salesText: "已售 14",
  collectionCount: 14,
  badges: ["冰感贴合", "双头设计", "物理降温"],
  galleryMode: "poster",
  theme: {
    forest: "#35588f",
    forestDeep: "#223f70",
    green: "#7692cf",
    greenSoft: "#eaf2ff",
    heroBg: "#f3f8ff",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42194_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_42194_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42194_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42194_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "冰感贴合，双头细致按摩",
    description:
      "从脸颊、额头到眼周与唇周细节，在日常护肤中，留一段轻柔点按与打圈按摩的时间。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "双头设计，分区使用",
      description:
        "弧面冰敷头适用于脸颊、额头与下颌线；曲面点按头可用于眼周、唇周等细节部位，眼周请避开眼皮。",
    },
    {
      icon: "flask",
      title: "物理降温，无需插电充电",
      description:
        "内置冷凝液，外壳为 ABS，金属件为铝片。放入冰箱冷冻层冷冻 30 分钟后取出，使用前先测试温度。",
    },
    {
      icon: "heart",
      title: "三步使用，搭配日常护肤",
      description:
        "先冷冻，再确认体感温度，最后在肌肤上轻轻按压或打圈按摩，也可搭配日常护肤品使用。",
    },
  ],
  story: {
    kicker: "A GENTLE TOUCH",
    title: "把轻柔的按摩，放进日常护肤",
    description:
      "浅蓝色小冰锤握在手中，用弧面头轻贴面颊，再用点按头照顾细节；无需插电，按步骤开启一次居家按摩。",
    note: "这款工具的价值在于双头设计带来的分区按摩体验，以及物理降温带来的冰感触感。官方资料注明，透亮舒缓等相关表述指配合护肤产品所达到的效果，并非小冰锤独立功效。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装与使用请以到货实物及说明书为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、规格与使用要点",
    unit: "工具规格",
    note: "材质与尺寸整理自官方详情长图；产品尺寸为手工测量，存在少许误差。未标注净含量，以包装标示为准。",
    items: [
      { label: "外壳材质", value: "ABS", note: "丙烯腈-丁二烯-苯乙烯均聚物，以包装标示为准" },
      { label: "金属件", value: "铝片", note: "官方主图参数页标示为金属件-铝片" },
      { label: "内容物", value: "冷凝液", note: "请勿跌落、碰撞或自行拆解" },
      { label: "产品重量", value: "150g", note: "以包装标示为准" },
      { label: "产品尺寸", value: "8.3 × 4.5 × 4.5cm", note: "手工测量，存在少许误差" },
      { label: "冷冻时间", value: "30 分钟", note: "放入冰箱冷冻层，取出后先测试温度" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用前请测试温度、检查外观，避开眼部及其他禁用于按摩的部位。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A GENTLE ROUTINE",
    title: "每天一点轻柔，照顾日常护肤细节。",
    description:
      "从冷冻 30 分钟开始，轻触、点按、打圈，按说明使用你的雅姿美肌小冰锤。",
  },
  specs: [
    { label: "商品编号", value: "42194" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿美肌小冰锤" },
    { label: "净含量", value: "未标注净含量（以包装标示为准）" },
    { label: "产品类型", value: "美肌按摩工具（辅销产品）" },
    { label: "外壳材质", value: "ABS（以包装标示为准）" },
    { label: "金属件与内容物", value: "铝片金属件；内含冷凝液" },
    { label: "产品重量", value: "150g（以包装标示为准）" },
    { label: "产品规格", value: "8.3 × 4.5 × 4.5cm（手工测量，存在少许误差）" },
    {
      label: "使用方法",
      value: "放入冰箱冷冻层 30 分钟后取出，先轻触手腕测试温度；体感舒适后，在肌肤上轻柔点按或打圈按摩，可搭配护肤品使用，避免在同一部位长期停留",
    },
    {
      label: "保存方法",
      value: "使用后擦拭干净，在阴凉干燥处存放，避免暴晒或长时间置于冷藏室中",
    },
    { label: "冷却方式", value: "物理降温，无需插电充电" },
    { label: "官方定价", value: "¥88.00" },
  ],
  usage:
    "先将小冰锤放入冰箱冷冻层冷冻 30 分钟后取出；用手指或手腕轻触按摩头确认冷却程度，体感舒适后再接触肌肤。可在使用部位轻轻按压或打圈按摩，也可搭配护肤品使用。眼周用曲面点按头轻柔点按并避开眼皮，勿在眼睛、眼球、伤口处、整形部位、颈部或喉部、心脏上方等部位使用。",
  storage:
    "使用后建议用湿巾或毛巾蘸水擦拭并晾干，也可用干燥的柔软抹布清除污渍，保持表面与按摩头干净卫生。不使用时应放在阴凉干燥处，避免暴晒或长时间置于冷藏室中。",
  warning:
    "产品内含冷凝液，请勿跌落或碰撞，受损后请勿再使用。避免与尖锐物或硬物表面刮擦；每次使用前检查外观及各部件是否有破损、裂痕、变形等异常，表面应光滑。受损皮肤或炎症区域请勿使用，以免加重症状或引起不适。请勿在眼睛、眼球、伤口处、整形部位、颈部或喉部、心脏上方等部位使用。避免在同一部位长期停留，使用前务必测试温度。清洁时请勿使用稀释剂、含苯或其他溶剂擦拭，请勿自行拆解、改造或修理。本产品非玩具，请置于儿童不易触及处；儿童须在成人监护下使用。",
  suitableFor: "需要日常面部按摩与细节部位轻柔点按体验的成年人，可搭配日常护肤品使用。",
  notSuitableFor:
    "皮肤受损或有炎症的区域、眼部及上述其他禁用按摩部位不适用；产品出现破损、裂痕、变形等异常时请勿使用。",
  skus: [
    {
      id: "amway-product-42194",
      name: "雅姿美肌小冰锤",
      subtitle: "冰感双头按摩工具 · 物理降温",
      priceCny: 88,
      netContentText: "未标注净含量（以包装标示为准）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42194",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

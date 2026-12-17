import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42398_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42398";

export const amwayProduct42398: AmwayProduct = {
  key: "amway-product-42398",
  skuCode: "42398",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿舒心琉璃拓香器",
  shortName: "雅姿舒心琉璃拓香器",
  subtitle: "晶石释香，琉璃雅置",
  description:
    "采用通透黑灰琉璃高脚底座与独立玻璃杯，搭配天然晶石，以晶石孔隙吸附香氛并缓慢释放。可另搭配雅姿超萃菁纯精华油，为居家、面部按摩或晚间护肤场景留一处香氛陈列。",
  priceCny: 158,
  officialPriceCny: 158,
  salesText: "已售 38",
  collectionCount: 16,
  badges: ["天然晶石", "琉璃雅置", "晶石释香"],
  galleryMode: "poster",
  theme: {
    forest: "#50413c",
    forestDeep: "#302b2a",
    green: "#9b8061",
    greenSoft: "#efe6dc",
    heroBg: "#faf6ef",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42398_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42398_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42398_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42398_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "AROMA & CRYSTAL",
    title: "让晶石，盛一杯芬芳",
    description:
      "天然晶石的微孔与黑灰琉璃高脚器型，把香氛吸附、缓慢释放与桌面陈列放在同一件日常摆件里。",
  },
  highlights: [
    {
      icon: "flask",
      title: "天然晶石与微孔吸附",
      description:
        "扩香石本身无味，表面和内部有大量微孔；滴上精油后吸附香气，再缓慢释放。",
    },
    {
      icon: "package",
      title: "通透黑灰琉璃高脚底座",
      description:
        "通透黑灰琉璃高脚器型，精致高脚底座兼具支撑与陈列美感；搭配独立玻璃杯，分层式设计可自由取放。",
    },
    {
      icon: "leaf",
      title: "原生态植物干饰",
      description:
        "官方图示搭配原生态植物干饰，并标示桂皮、干层金、血藤片、鱼鳞松；图示搭配与随附配件情况以包装标示为准。",
    },
  ],
  story: {
    kicker: "A FRAGRANT MOMENT",
    title: "给日常桌面，留一处香氛",
    description:
      "在居家、面部按摩或晚间护肤时，把黑灰琉璃拓香器放在身旁；天然晶石与植物干饰构成一处香氛陈列，使用时另搭配官方图示的雅姿超萃菁纯精华油。",
    note: "天然晶石通过微孔吸附香氛并缓慢释放，通透黑灰琉璃底座与独立玻璃杯提供陈列与取放的结构。图示香氛油与植物干饰的实际随附情况，请按包装标示与官方说明确认。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、使用与保养",
    unit: "晶石微孔扩香",
    note: "参数整理自官方详情图及商品页。净含量、尺寸与随附配件以包装标示为准；图示香氛油、植物干饰请分别确认搭配与随附情况。",
    items: [
      { label: "扩香载体", value: "天然晶石", note: "官方标注甄选天然原石，晶石本身无味" },
      { label: "扩香方式", value: "微孔吸附", note: "滴上精油后吸附香气，再缓慢释放" },
      { label: "琉璃器型", value: "通透黑灰高脚", note: "精致高脚底座兼具支撑与陈列美感" },
      { label: "杯体结构", value: "独立玻璃杯", note: "分层式设计，自由取放" },
      { label: "植物干饰", value: "桂皮 / 干层金 / 血藤片 / 鱼鳞松", note: "官方图示搭配；实际随附与配件清单以包装标示为准" },
      { label: "清洁建议", value: "2–4 周清洗一次", note: "软毛刷扫去灰尘，或清水轻冲后通风晾干、避免暴晒" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "下单前请确认配件、香氛油与清洁方式；本品为香氛摆件，搭配物请按官方销售说明确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与摆放",
    warningTitle: "摆放与安全",
  },
  closing: {
    kicker: "AROMA, IN YOUR SPACE",
    title: "把晶石与芬芳，留在日常桌面。",
    description: "搭配官方图示香氛油，让香气在晶石中停留；琉璃器型与植物干饰，为日常留一处陈列。",
  },
  specs: [
    { label: "商品编号", value: "42398" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿舒心琉璃拓香器" },
    { label: "净含量", value: "官方商品页未提供净含量，以包装标示为准" },
    { label: "产品类型", value: "香氛摆件（琉璃拓香器）" },
    { label: "使用方法", value: "官方图示将香氛油滴于天然晶石，待其吸附后缓慢释放；用量与操作以产品说明及包装标示为准" },
    { label: "保存方法", value: "放置于平稳、干燥处，避免阳光直射；清洁时轻拿轻放，避免跌落与碰撞" },
    { label: "官方定价", value: "¥158.00" },
    { label: "琉璃材质", value: "官方标注通透黑灰琉璃高脚器型" },
    { label: "杯体结构", value: "独立玻璃杯，分层式设计" },
    { label: "扩香载体", value: "天然晶石；本身无味，表面和内部有大量微孔" },
    { label: "香氛搭配", value: "官方图示搭配雅姿超萃菁纯精华油（千金贵妇油）；实际购买、搭配与随附情况以包装标示为准" },
    { label: "植物干饰", value: "官方图示标示桂皮、干层金、血藤片、鱼鳞松；实际随附与配件清单以包装标示为准" },
    { label: "清洁建议", value: "晶石建议2–4周清洗一次，用软毛刷扫去表面灰尘，或清水轻冲表面灰尘与旧油迹；洗净后通风处晾干，避免暴晒" },
    { label: "配件与套装", value: "官方销售单位为1件；图示香氛油、植物干饰与具体随附件以包装标示为准" },
  ],
  usage:
    "官方图示将天然晶石与雅姿超萃菁纯精华油搭配使用。可将香氛油滴于晶石，待其吸附后缓慢释放；香氛油用量、补充间隔、晶石摆放及植物干饰的搭配方式，请按产品说明操作。",
  storage:
    "晶石建议2–4周清洗一次，可用干净软毛刷扫去表面灰尘，或用清水轻轻冲洗表面灰尘与旧油迹。洗净后放在通风处晾干，避免暴晒；清洗与摆放时请轻拿轻放，避免玻璃、晶石跌落与碰撞。",
  warning:
    "请将本品轻拿轻放，避免跌落与碰撞。晶石清洁后置于通风处晾干，避免暴晒；其他摆放与使用注意事项以产品说明及包装标示为准。本品为香氛摆件，请勿作为其他用途使用。",
  suitableFor: "希望用天然晶石、黑灰琉璃高脚器型与植物干饰搭配香氛的日常陈列场景；配件与香氛油请按官方说明确认。",
  notSuitableFor: "未确认适配的香氛油、配件与摆放条件时，不建议使用；具体不适宜情况以包装标示与产品说明为准。",
  skus: [
    {
      id: "amway-product-42398-main",
      name: "雅姿舒心琉璃拓香器",
      subtitle: "天然晶石扩香 · 独立玻璃杯",
      priceCny: 158,
      netContentText: "官方商品页未提供净含量；销售单位1件，以包装标示为准",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42398",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

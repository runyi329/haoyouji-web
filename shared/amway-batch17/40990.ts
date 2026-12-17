import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40990_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40990";

export const amwayProduct40990: AmwayProduct = {
  key: "amway-product-40990",
  skuCode: "40990",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱多种植物蛋白粉（400克）",
  shortName: "纽崔莱®多种植物蛋白粉400",
  subtitle: "三种植物蛋白，每日一勺",
  description:
    "以非转基因大豆分离蛋白、小麦蛋白和豌豆蛋白为主要原料，搭配多种植物蛋白。每罐净含量400克并附量勺，每日1次，每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中食用。",
  priceCny: 310,
  officialPriceCny: 310,
  salesText: "已售 21565",
  collectionCount: 6328,
  badges: ["3种植物蛋白", "蛋白质80%", "附量勺"],
  galleryMode: "poster",
  theme: {
    forest: "#326b4c",
    forestDeep: "#264d38",
    green: "#6d9a45",
    greenSoft: "#edf4e4",
    heroBg: "#f8faf4",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_40990_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40990_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40990_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40990_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PLANT PROTEIN",
    title: "三种植物蛋白，搭配每日饮食",
    description:
      "以大豆为基础，协同豌豆与小麦；每勺约10克，可加入牛奶、果汁及谷物、蔬菜等食品中食用。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三种植物蛋白搭配",
      description:
        "官方配料标示大豆分离蛋白、小麦蛋白和豌豆蛋白，其中大豆分离蛋白为非转基因原料。",
    },
    {
      icon: "flask",
      title: "蛋白质含量80%",
      description:
        "官方标志性成分表标示，每100克产品含蛋白质80克；每勺约10克，含蛋白质8克。",
    },
    {
      icon: "package",
      title: "400克罐装，附量勺",
      description:
        "每日1次，每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中；食用建议搭配摇摇杯。",
    },
  ],
  story: {
    kicker: "A DAILY PLANT PROTEIN MOMENT",
    title: "把植物蛋白，加入熟悉的饮食",
    description:
      "早餐的牛奶里，一份谷物中，或一杯果汁旁，加入约一勺植物蛋白粉，让日常饮食多一种搭配。",
    note: "这款400克罐装产品以大豆、小麦、豌豆三种植物蛋白为主要原料，附量勺便于按每次10克取用。产品官方标示保健功能为增强免疫力、缓解体力疲劳；保健食品不是药物，不能代替药物治疗疾病，详情中的营养科普不代表产品功效。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PLANT PROTEIN, KEY NUMBERS",
    title: "配方与每日用量",
    unit: "每勺约10克",
    note: "配方、蛋白质含量与保质期整理自官方产品信息图；实际包装标示以到货实物为准。",
    items: [
      { label: "植物蛋白", value: "3种", note: "大豆分离蛋白、小麦蛋白、豌豆蛋白" },
      { label: "每勺蛋白质", value: "8克", note: "每勺约10克产品" },
      { label: "每100克蛋白质", value: "80克", note: "官方标志性成分表" },
      { label: "大豆原料", value: "非转基因", note: "官方产品信息图标注" },
      { label: "每日用量", value: "1次 / 10克", note: "每次10克，可搭配日常食品食用" },
      { label: "保质期", value: "24个月", note: "生产日期和保质期至见罐底" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "每日用量、保存方式与不适宜人群，请先确认；保存方法以包装标示为准。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用注意",
  },
  closing: {
    kicker: "A FAMILIAR DAILY MEAL",
    title: "让每日饮食，多一种蛋白搭配。",
    description:
      "每日1次，每次10克；从牛奶、果汁或一份谷物开始，按包装标示安排食用。",
  },
  specs: [
    { label: "商品编号", value: "40990" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱多种植物蛋白粉（400克）" },
    { label: "净含量", value: "400克（附量勺）" },
    { label: "产品类型", value: "保健食品" },
    {
      label: "主要原料",
      value: "大豆分离蛋白（大豆分离蛋白、磷脂）、小麦蛋白、豌豆蛋白；其中大豆分离蛋白为非转基因原料",
    },
    { label: "辅料", value: "二氧化硅" },
    { label: "标志性成分", value: "蛋白质：每勺约10克含8克，每100克含80克" },
    {
      label: "食用方法",
      value: "每日1次，每次10克，可加入牛奶、果汁及谷物、蔬菜等食品中食用；建议搭配摇摇杯",
    },
    { label: "保存方法", value: "以包装标示为准；生产日期和保质期至见罐底" },
    {
      label: "注意事项",
      value: "少年儿童不宜；保健食品不是药物，不能代替药物治疗疾病；肾功能异常者慎用",
    },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    { label: "官方定价", value: "¥310.00" },
  ],
  usage:
    "每日1次，每次10克，使用产品附带的量勺取用，可加入牛奶、果汁及谷物、蔬菜等食品中食用；官方食用建议搭配摇摇杯。请按包装标示的食用方法和用量使用。",
  storage:
    "具体保存要求以包装标示为准，生产日期和保质期至见罐底；开封后的保存方式以包装标示为准。",
  warning:
    "少年儿童不宜食用。不推荐因蛋白质摄入不足而导致免疫力低下的孕妇、乳母食用本品；肾功能异常者慎用。保健食品不是药物，不能代替药物治疗疾病，也不能代替特殊医学用途配方食品、婴幼儿配方食品等特殊食品。详情中的营养科普仅供消费者参考学习，不代表产品功效。",
  suitableFor: "官方产品标示适宜人群：免疫力低下者、易疲劳者。",
  notSuitableFor:
    "少年儿童不宜食用；不推荐因蛋白质摄入不足而导致免疫力低下的孕妇、乳母食用。肾功能异常者慎用。",
  skus: [
    {
      id: "amway-all-plant-protein-powder-40990-400g",
      name: "400克（附量勺）",
      subtitle: "三种植物蛋白 · 每日1次，每次10克",
      priceCny: 310,
      netContentText: "400克（附量勺）",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40990",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

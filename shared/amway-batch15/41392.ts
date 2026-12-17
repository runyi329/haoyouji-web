import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41392_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41392";

export const amwayProduct41392: AmwayProduct = {
  key: "amway-product-41392",
  skuCode: "41392",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱时光摇摇杯",
  shortName: "纽崔莱时光摇摇杯",
  subtitle: "材质焕新，冲调摇匀",
  description:
    "杯身采用高硼硅玻璃，搭配不锈钢杯盖与 PP 材质部件，硅橡胶密封圈加厚设计。200mL 规格容量，杯身自带 50mL、100mL、150mL 刻度，适合冲调水、牛奶等日常饮品时摇匀。",
  priceCny: 59,
  officialPriceCny: 59,
  salesText: "已售 185",
  collectionCount: 1371,
  badges: ["材质焕新", "200mL容量", "杯套随行"],
  galleryMode: "poster",
  theme: {
    forest: "#31596b",
    forestDeep: "#244554",
    green: "#4f8199",
    greenSoft: "#e7f2f6",
    heroBg: "#f4fafc",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41392_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41392_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41392_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41392_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE SHAKY CUP",
    title: "玻璃杯身，日常冲调",
    description:
      "透明杯身、自带刻度与不锈钢杯盖，搭配加厚密封圈和杯套；200mL 规格容量，为水、牛奶等日常饮品留一个摇匀容器。",
  },
  highlights: [
    {
      icon: "package",
      title: "杯盖与密封圈焕新",
      description:
        "官方详情图介绍，杯盖采用不锈钢材质并配 PP 材质部件；硅橡胶密封圈加厚，杯盖顺时针拧紧后开启摇匀使用。",
    },
    {
      icon: "droplets",
      title: "透明杯身，自带刻度",
      description:
        "高硼硅玻璃杯身配有不锈钢与 PP 杯盖，杯身标示 50mL、100mL、150mL 刻度，方便按需要控制冲调液体量。",
    },
    {
      icon: "sparkles",
      title: "杯套随行",
      description:
        "聚氨酯（Polyurethane）杯套使用加厚复合材料，触感舒适；官方图示将杯套与杯身一同展示，方便日常取用与携带。",
    },
  ],
  story: {
    kicker: "A CUP FOR EVERYDAY",
    title: "一杯在手，摇匀日常饮品",
    description:
      "把水或牛奶倒进透明杯身，按刻度控制液体量，旋紧杯盖后摇匀；杯套与杯身一同放入日常携带清单。",
    note:
      "时光摇摇杯以 200mL 规格容量、透明玻璃杯身和自带刻度组成冲调容器。图中饮品仅作使用场景展示，不包含在本商品内；杯套与随附配件以到货包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "容量与材质",
    unit: "200mL 规格容量",
    note: "材质与规格整理自官方产品信息图；随附配件、包装版本及包装标示编号以到货实物为准。",
    items: [
      { label: "规格容量", value: "200mL", note: "日常冲调液体建议控制在 150mL 以内" },
      { label: "杯身材质", value: "高硼硅玻璃", note: "官方产品信息图标示" },
      { label: "杯盖材质", value: "不锈钢 304S（30408）、PP", note: "不锈钢杯盖搭配聚丙烯（PP）部件" },
      { label: "密封圈", value: "硅橡胶", note: "官方升级说明强调胶圈加厚" },
      { label: "杯套材质", value: "聚氨酯（Polyurethane）", note: "官方产品信息图标示" },
      { label: "杯身刻度", value: "50mL、100mL、150mL", note: "液体用量仍建议控制在 150mL 以内" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本商品为摇摇杯容器，图中饮品不包含在内。请留意液体温度、建议液体量及杯盖操作；2026 年 9 月起陆续焕新，升级期间新旧版本交替发货。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A GLASS DAILY MOMENT",
    title: "把日常冲调，放进透明一杯。",
    description:
      "按刻度加入常温液体，旋紧杯盖后摇匀；玻璃杯身、加厚密封圈与杯套，让日常冲调更从容。",
  },
  specs: [
    { label: "商品编号", value: "41392" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱时光摇摇杯" },
    { label: "净含量", value: "200mL（规格容量）" },
    { label: "产品类型", value: "玻璃摇摇杯（容器）" },
    { label: "使用方法", value: "加入常温液体不超过 45°C、建议液体量 150mL 以内；顺时针拧紧杯盖，摇匀后逆时针开启" },
    { label: "保存方法", value: "按包装说明清洁、保存，保持干燥；请勿放入冷冻库，勿高温蒸煮" },
    { label: "官方定价", value: "¥59.00" },
    { label: "包装标示产品编号", value: "321814CH" },
    { label: "杯身材质", value: "高硼硅玻璃" },
    { label: "杯盖材质", value: "不锈钢 304S（30408）、聚丙烯（PP）" },
    { label: "密封圈材质", value: "硅橡胶" },
    { label: "杯套材质", value: "聚氨酯（Polyurethane）" },
    { label: "液体温度", value: "不超过 45°C" },
    { label: "建议液体量", value: "150mL 以内" },
    { label: "杯身刻度", value: "50mL、100mL、150mL" },
    { label: "本页商品与图示内容", value: "摇摇杯；图中冲调饮品不包含在内；杯套及随附配件以包装标示为准" },
    { label: "包装版本", value: "2026 年 9 月起陆续焕新上市；升级期间新旧版本交替发货" },
    { label: "执行标准", value: "QB/T 4162-2021《玻璃器皿 玻璃杯》" },
    { label: "产品等级", value: "合格品" },
    { label: "官方产品信息图所列标准", value: "GB 4806.5-2016（玻璃）、GB 4806.7-2023（食品接触用塑料）、GB 4806.16-2025（食品接触用硅橡胶）" },
  ],
  usage:
    "在摇摇杯中放入饮品原料，加入适量常温液体，如水、牛奶等；液体温度不超过 45°C，液体量建议控制在 150mL 以内。将杯盖顺时针拧紧后摇匀，再逆时针旋转打开杯盖饮用。建议儿童在成人陪同下使用。",
  storage:
    "请按包装说明清洁与保存，保持干燥。请勿放入冷冻库储存，亦不可放入洗碗机、蒸汽消毒机、烘干机、微波炉或进行高温蒸煮。具体清洁及保存要求以包装标示为准。",
  warning:
    "请勿加入超过 45°C 的液体，液体量建议控制在 150mL 以内。请勿让产品接近火源或高温金属，勿放入冷冻库，避免产品变形或破裂。请勿放入洗碗机、蒸汽消毒机、烘干机、微波炉等设备，本产品不能高温蒸煮，否则有变形风险。建议儿童在成人陪同下使用。",
  suitableFor:
    "需要将水、牛奶等日常饮品摇匀，并按常温液体与建议液体量使用的消费者；儿童请在成人陪同下使用。",
  notSuitableFor:
    "需要高温蒸煮、加热或进行洗碗机、蒸汽消毒、烘干处理的使用场景；请勿放入微波炉、冷冻库，或置于火源及高温金属附近。",
  skus: [
    {
      id: "amway-product-41392-main",
      name: "纽崔莱时光摇摇杯",
      subtitle: "200mL 规格容量 · 透明玻璃杯身 · 杯套",
      priceCny: 59,
      netContentText: "200mL（规格容量）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41392",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

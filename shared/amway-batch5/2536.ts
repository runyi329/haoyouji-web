import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_2536_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/2536";

export const amwayKitchenCleaner2536: AmwayProduct = {
  key: "amway-kitchen-cleaner-2536",
  skuCode: "2536",
  status: "preview",
  brand: "安利优生活",
  brandEn: "AMWAY HOME",
  category: "家用清洁",
  name: "安利优生活®浓缩厨房去渍剂",
  shortName: "浓缩厨房去渍剂",
  subtitle: "高效除渍，免冲洗更省心",
  description:
    "浓缩型厨房清洁剂，配合安利优生活®喷雾瓶按 1:3 或 1:1 稀释，喷于油垢处，用湿布或海绵一抹即净，无需冲洗。配方不含研磨剂，适用于抽油烟机、炉具、灶台，以及瓷砖、不锈钢、密胺漆面等可水洗的无孔硬质表面。",
  priceCny: 43,
  officialPriceCny: 43,
  salesText: "已售 2.2 万",
  collectionCount: 4491,
  badges: ["强劲除垢力", "免冲洗", "环保可降解"],
  galleryMode: "poster",
  theme: {
    forest: "#2f6b34",
    forestDeep: "#1d4a22",
    green: "#5aa544",
    greenSoft: "#eaf5e4",
    heroBg: "#f7fbf4",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_2536_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_2536_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_2536_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_2536_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY HOME",
    title: "厨房的油垢，不必大动干戈",
    description:
      "稀释、喷洒、擦拭，三步完成日常清洁；从灶台到瓷砖，把费力的部分交给配方。",
  },
  highlights: [
    {
      icon: "flask",
      title: "浓缩配方，按比例稀释",
      description:
        "配合安利优生活®喷雾瓶使用：一般清洁按 1:3 稀释，清除顽渍按 1:1 稀释，用量清楚，不必凭感觉倒。",
    },
    {
      icon: "droplets",
      title: "免冲洗，一抹即净",
      description:
        "喷洒后用湿布或海绵擦拭即可，无需反复冲洗；配方不含研磨剂，擦拭后不损伤器具表面、不留划痕。",
    },
    {
      icon: "leaf",
      title: "环保配方，温和洁净",
      description:
        "采用百优特洁净科技，蕴含来自椰子油、海盐、柑桔的天然成分；经皮肤测试，性质温和，配方可生物降解。",
    },
  ],
  story: {
    kicker: "KITCHEN ROUTINE",
    title: "做完一顿饭，顺手擦一遍灶台",
    description:
      "炒完最后一道菜，灶台上还留着油点和溅出的汤汁。按 1:3 稀释一瓶喷雾，喷在油垢处，用湿布一抹，台面就恢复了原来的样子；抽油烟机和瓷砖缝，也能用同样的方式顺手带过。",
    note: "厨房清洁的难，多半难在油垢黏、面积大、还要反复冲洗。浓缩厨房去渍剂把稀释比例写清楚，把免冲洗做进配方里：日常轻油污用 1:3，顽固污渍用 1:1，喷完静置数分钟再擦，省下的是反复冲水的功夫。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "使用参考",
    note: "参数与用法整理自官方详情长图；实际用量、适用表面与保存条件以包装标示为准。",
    items: [
      { label: "净含量", value: "1 升", note: "瓶装，浓缩配方" },
      { label: "保质期", value: "3 年", note: "以包装标示为准" },
      {
        label: "一般清洁",
        value: "1:3 稀释",
        note: "配合安利优生活®喷雾瓶",
      },
      {
        label: "清除顽渍",
        value: "1:1 稀释",
        note: "喷后静置数分钟再擦拭",
      },
      {
        label: "适用表面",
        value: "可水洗无孔硬质表面",
        note: "瓷砖、不锈钢、密胺漆面、木制品等",
      },
      {
        label: "环保认证",
        value: "Safer Choice",
        note: "美国环保署「安心之选」认证",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "稀释比例、适用表面和注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "要注意",
  },
  closing: {
    kicker: "A FRESHER KITCHEN",
    title: "灶台清爽了，厨房就轻快了。",
    description: "把每天的油垢留在擦拭这一步，不必反复冲洗。",
  },
  specs: [
    { label: "商品编号", value: "2536" },
    { label: "品牌", value: "安利优生活 AMWAY HOME" },
    { label: "产品名称", value: "安利优生活®浓缩厨房去渍剂" },
    { label: "净含量", value: "1 升" },
    { label: "产品类型", value: "厨房清洁剂（浓缩型，需稀释使用）" },
    {
      label: "适用表面",
      value:
        "抽油烟机、炉具、灶台等厨房设备，以及瓷砖、不锈钢、铬制品、密胺漆面、木制品、器具、墙壁等可水洗的无孔硬质表面",
    },
    {
      label: "使用方法",
      value:
        "配合安利优生活®喷雾瓶，一般清洁按 1:3、清除顽渍按 1:1 稀释，喷后以湿布或海绵擦拭",
    },
    { label: "保质期", value: "3 年" },
    {
      label: "保存方法",
      value: "密封置于阴凉干燥处，避免阳光直射；置于儿童不易触及处，具体以包装标示为准",
    },
    {
      label: "注意事项",
      value:
        "避免接触眼睛；如不慎入眼，立即用大量清水冲洗；用于木制品前请先在不显眼处测试",
    },
    { label: "包装说明", value: "新旧包装随机发货，包装换新、品质如一" },
    { label: "官方定价", value: "¥43.00" },
  ],
  usage:
    "配合安利优生活®喷雾瓶使用。一般清洁：按 1:3 的比例稀释本品，喷洒于污垢处，用湿布或海绵一抹即净。清除顽渍：按 1:1 的比例稀释本品，喷洒于污渍表面，静置数分钟后用湿布或海绵一抹即净。用于木制品前，请先在不显眼处测试。",
  storage:
    "使用后请密封保存，置于阴凉干燥处，避免阳光直射与高温；请置于儿童不易触及的地方。具体保存条件以包装标示为准。",
  warning:
    "避免接触眼睛；如不慎入眼，请立即用大量清水冲洗，并尽快就医。请置于儿童不易触及的地方，不可饮用。用于木制品等敏感表面前，请先在不显眼处测试；具体注意事项以包装标示为准。",
  suitableFor:
    "抽油烟机、炉具、灶台等厨房设备，以及瓷砖、不锈钢、铬制品、密胺漆面、木制品、器具、墙壁等可水洗的无孔硬质表面；也适合清理蜡笔迹等顽固污渍。",
  notSuitableFor:
    "多孔或不可水洗的表面不建议使用；木制品、深色或特殊涂层表面请先在不显眼处测试。对本品成分敏感者请慎用。",
  skus: [
    {
      id: "amway-kitchen-cleaner-2536-1l",
      name: "1 升 正装",
      subtitle: "浓缩配方 · 需稀释使用",
      priceCny: 43,
      netContentText: "1 升",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=2536",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

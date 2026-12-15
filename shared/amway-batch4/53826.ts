import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_53826_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/53826";

export const amwayQueenFryPan53826: AmwayProduct = {
  key: "amway-queen-fry-pan-53826",
  skuCode: "53826",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "高档锅具/配件",
  name: "安利皇后®煎炒锅连盖",
  shortName: "皇后煎炒锅",
  subtitle: "七层式结构，蒸汽锁鲜",
  description:
    "安利皇后煎炒锅连盖以 18/8 不锈钢、纯铝与铝合金七层复合锅身，锅身直径 28cm、锅深 6cm、容量 3L，煎炒煮炸烤都能应对。烹饪时锅盖与锅身紧密结合形成紧密的蒸汽锁，配合 VITALOK™ 煮食法，以中火或小火保留食物本味。",
  priceCny: 1828,
  officialPriceCny: 1828,
  salesText: "已售 471",
  collectionCount: 2883,
  badges: ["七层式结构", "VITALOK™ 蒸汽锁", "NSF 国际认证"],
  galleryMode: "poster",
  theme: {
    forest: "#3a3b3d",
    forestDeep: "#232426",
    green: "#a23a30",
    greenSoft: "#f2e7e3",
    heroBg: "#f7f6f4",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_53826_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_53826_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_53826_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_53826_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "七层锅身，锁住一锅鲜",
    description: "从锅身到锅盖，七层结构与蒸汽锁各司其职；中火或小火，煎炒煮炸都能从容。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "VITALOK™ 蒸汽锁",
      description:
        "烹饪时锅盖与锅身紧密结合，形成紧密的蒸汽锁，让蒸汽在锅内循环，更好保留食物本味与营养成分。",
    },
    {
      icon: "shield",
      title: "七层式结构",
      description:
        "18/8 不锈钢、纯铝、铝合金与 400 系列不锈钢七层复合，兼顾导热、防锈与锅身强度，坚固防凹陷。",
    },
    {
      icon: "sparkles",
      title: "28cm 一锅多用",
      description:
        "28cm 锅身直径、6cm 锅深，煮、煎、炸、烤都能安排；加长锅柄、悬挂孔与耐 204°C 的锅柄锅耳，端拿收纳更从容。",
    },
  ],
  story: {
    kicker: "COOKWARE CRAFT",
    title: "一口锅，把家常菜的花样铺开",
    description:
      "早餐的煎蛋、午后的小炒、周末的一锅部队锅，火候在中火与小火之间慢慢铺开，锅盖合拢，蒸汽在锅里转一圈。",
    note: "安利皇后煎炒锅连盖以七层复合锅身与 VITALOK™ 蒸汽锁承托日常烹饪：28cm 锅身直径、6cm 锅深、3L 容量，连盖设计，煎、炒、煮、炸、烤都能用一口锅完成。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "锅具规格",
    note: "参数整理自官方产品参数图；净重等未标注项目以包装标示为准。",
    items: [
      { label: "锅身直径", value: "28cm", note: "锅具应与炉具口径相匹配" },
      { label: "锅深", value: "6cm", note: "含盖深度 13cm" },
      { label: "容量", value: "3L", note: "官方英文品名标注 3L" },
      {
        label: "锅体结构",
        value: "七层复合",
        note: "18/8 不锈钢 / 纯铝 / 铝合金 / 纯铝 / 铝合金 / 纯铝 / 400 系列不锈钢",
      },
      { label: "耐温", value: "204°C", note: "锅蒂、锅柄、锅耳可耐 204°C 高温" },
      {
        label: "适用炉具",
        value: "燃气灶、电磁炉、电陶炉等",
        note: "适用于大多数炉面，官方建议使用电磁炉",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "首次使用、火候控制与日常清洁，都会影响不锈钢锅的表现，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么保养",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A BETTER EVERYDAY COOK",
    title: "一口好锅，把家常菜的花样铺开。",
    description: "从煎蛋到一锅部队锅，把火候交给锅，把心思留给味道。",
  },
  specs: [
    { label: "商品编号", value: "53826" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "安利皇后®煎炒锅连盖" },
    { label: "净含量", value: "1 组（1 个）" },
    { label: "产品类型", value: "不锈钢煎炒锅（连盖）" },
    { label: "尺寸", value: "锅身直径 28cm、锅深 6cm；含盖深度 13cm" },
    { label: "容量", value: "3L（官方英文品名 AMWAY QUEEN 3L FRY PAN & LID）" },
    { label: "净重", value: "官方参数图未标注，以包装标示为准" },
    {
      label: "材质",
      value: "18/8 不锈钢、纯铝、铝合金、400 系列不锈钢七层复合；完整材质以包装标示为准",
    },
    {
      label: "适用炉具",
      value: "燃气灶、电磁炉、电陶炉等，适用于大多数炉面，官方建议使用电磁炉",
    },
    {
      label: "使用方法",
      value:
        "首次使用前用温水加安利优生活®浓缩洗洁精清洗擦干，并确认锅具可平稳置于炉具上；烹调以中火或小火，火焰不宜蔓延过锅底边缘",
    },
    { label: "保存方法", value: "清洗擦干后置于通风干燥处；锅柄悬挂孔便于悬挂收纳" },
    { label: "官方定价", value: "¥1,828.00" },
  ],
  usage:
    "首次使用前，用温水加入安利优生活®浓缩洗洁精彻底清洗锅具，去除生产过程中可能残留的油渍和金属抛光剂，冲洗干净后擦干；同时确认锅具可平稳置于炉具上，锅具应与炉具口径相匹配。烹调以中火或小火进行，中火用于烹调开始或预热；使用燃气炉时，炉火不宜蔓延过锅底边缘。官方建议使用电磁炉，以更好地控制火候与温度，形成蒸汽锁，利用 VITALOK™ 煮食法烹饪。",
  storage:
    "每次使用后及时用安利优生活®浓缩洗洁精及温水清洗，并用布擦干，置于通风干燥处；锅柄悬挂孔便于悬挂收纳。",
  warning:
    "切勿空烧，勿在锅内切割食物，勿直接往锅面撒盐；勿用锅具长时间存放食物，勿让锅具长时间接触碱性或酸性食物；勿将锅具放入超过 204°C 的烤箱。热锅盖勿直接平放在灶台或玻璃炉面上，如粘连可顺时针轻旋锅盖，或用热的湿毛巾捂住约 1 分钟后再拿起。勿用自动洗碗机清洗，勿用冷水冲洗热锅，应待冷却后再清洗。",
  suitableFor:
    "使用燃气灶、电磁炉或电陶炉，日常以煎、炒、煮、炸为主，关注锅具材质与受热表现的家庭。",
  notSuitableFor:
    "需要放入超过 204°C 烤箱的场景；习惯用自动洗碗机清洗锅具的家庭；锅具与炉具口径不匹配、无法平稳放置时不宜使用。",
  skus: [
    {
      id: "amway-queen-fry-pan-53826",
      name: "煎炒锅连盖 1 组",
      subtitle: "28cm 锅身 · 含盖深度 13cm",
      priceCny: 1828,
      netContentText: "1 组（1 个）",
      unitLabel: "组",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=53826",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_59317_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/59317";

export const amwayQueenWok59317: AmwayProduct = {
  key: "amway-queen-wok-59317",
  skuCode: "59317",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "高档锅具/配件",
  name: "安利皇后®中式不锈钢炒锅",
  shortName: "皇后中式不锈钢炒锅",
  subtitle: "五层结构，蒸汽锁鲜",
  description:
    "安利皇后中式不锈钢炒锅采用 18/8 不锈钢、纯铝与铝合金五层复合结构，传统圆底设计，受热均匀。36cm 大直径、10cm 锅深，配锅盖、蒸架与炸架，炒、焖、蒸、炸都能应对。",
  priceCny: 2500,
  officialPriceCny: 2500,
  salesText: "已售 3,107",
  collectionCount: 9177,
  badges: ["五层结构", "18/8 不锈钢", "NSF 认证"],
  galleryMode: "poster",
  theme: {
    forest: "#34302b",
    forestDeep: "#221e1a",
    green: "#a56b36",
    greenSoft: "#f1e7db",
    heroBg: "#fbf7f1",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_59317_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_59317_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_59317_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_59317_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "五层锅身，圆底快炒",
    description: "从预热到翻炒，不锈钢与铝层配合导热；锅盖合拢，蒸汽在锅内循环。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "VITALOK™ 蒸汽锁鲜",
      description:
        "烹饪时锅盖与锅身紧密结合，形成紧密的蒸汽锁，让蒸汽在锅内循环，更好保留食物本味与营养成分。",
    },
    {
      icon: "shield",
      title: "五层复合结构",
      description:
        "18/8 不锈钢、纯铝、铝合金、纯铝、18/8 不锈钢五层复合，坚固防凹陷，兼顾导热与耐用。",
    },
    {
      icon: "package",
      title: "36cm 圆底，一锅多用",
      description:
        "36cm 大直径、10cm 锅深，传统圆底贴合燃气火焰；随附蒸架与炸架，蒸、焖、炸都能派上用场。",
    },
  ],
  story: {
    kicker: "COOKWARE CRAFT",
    title: "从一口好锅开始，把家常菜做好",
    description:
      "预热、下油、翻炒、合盖，火候在圆底上慢慢铺开；一桌菜，从厨房里的声响开始。",
    note: "安利皇后中式不锈钢炒锅以五层复合锅身承托中式烹饪：36cm 圆底适合快速翻炒，VITALOK™ 蒸汽锁在合盖焖煮时留住本味，配蒸架、炸架，让一口锅应付更多做法。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "锅具规格",
    note: "参数整理自官方产品参数图；容量等未标注项目以包装标示为准。",
    items: [
      { label: "锅身直径", value: "36cm", note: "大直径，便于快速翻炒" },
      { label: "锅深", value: "10cm", note: "传统圆底，受热均匀" },
      { label: "锅身净重", value: "1953g", note: "不含锅盖，锅盖另计 931g" },
      { label: "锅盖", value: "内高 5.5cm", note: "净重 931g，锅蒂可手动调节压力" },
      {
        label: "锅体结构",
        value: "五层复合",
        note: "18/8 不锈钢 / 纯铝 / 铝合金 / 纯铝 / 18/8 不锈钢",
      },
      { label: "适用炉具", value: "燃气灶", note: "仅适用于燃气灶" },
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
    title: "一口好锅，从第一道家常菜开始。",
    description: "把预热与火候交给锅，把心思留给味道。",
  },
  specs: [
    { label: "商品编号", value: "59317" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "安利皇后®中式不锈钢炒锅" },
    { label: "净含量", value: "1 件（锅身、锅盖、蒸架、炸架）" },
    { label: "产品类型", value: "中式不锈钢炒锅（连盖）" },
    { label: "尺寸", value: "锅身直径 36cm、深 10cm；锅盖内高 5.5cm" },
    { label: "容量", value: "官方标注大容量煮食，具体容量以包装标示为准" },
    { label: "净重", value: "锅身 1953g，锅盖 931g" },
    {
      label: "材质",
      value: "18/8 不锈钢、纯铝、铝合金五层复合结构；完整材质以包装标示为准",
    },
    { label: "适用炉具", value: "燃气灶（仅适用于燃气灶）" },
    {
      label: "使用方法",
      value:
        "首次使用前用温水加洗洁精清洗擦干，并试放炉架确认平稳；预热与烹调使用中火或小火，火焰不宜蔓延过锅底边缘",
    },
    {
      label: "保存方法",
      value: "清洗擦干后置于通风干燥处；圆底锅勿直接放在台面上",
    },
    { label: "官方定价", value: "¥2,500.00" },
  ],
  usage:
    "首次使用前，用温水加入安利优生活®浓缩洗洁精彻底清洗锅身、锅盖与配件，去除生产过程中可能残留的油渍和金属抛光剂，冲洗干净后擦干，并先试放炉架确认平稳。烹调时先用中火预热，再按需使用中火或小火，火焰不宜蔓延过锅底边缘。合盖焖煮可采用 VITALOK™ 煮食法，移动锅具前先打开锅盖上的蒸汽活门。",
  storage:
    "清洗后擦干水渍，置于通风干燥处；圆底锅切勿直接放在台面上，以免无法平稳放置。",
  warning:
    "仅适用于燃气灶，不适用于电磁炉、电陶炉等炉具。切勿在锅内切割食物，勿直接往锅内撒盐，勿用锅具长时间存放食物，避免长时间接触碱性或酸性食物；非正常预热时勿将锅具置于炉面空烧；勿放入超过 204°C 的烤箱；热锅盖勿直接平放在灶台或玻璃炉面上，热锅勿用冷水冲洗；勿使用自动洗碗机清洗。",
  suitableFor: "使用燃气灶、以中式炒、焖、蒸为主，关注锅具材质与导热表现的家庭。",
  notSuitableFor:
    "使用电磁炉、电陶炉等非燃气炉具的厨房；锅具与炉架口径不匹配、无法平稳放置时不宜使用。",
  skus: [
    {
      id: "amway-queen-wok-59317-36cm",
      name: "36cm 中式炒锅",
      subtitle: "含锅盖、蒸架、炸架",
      priceCny: 2500,
      netContentText: "1 件（锅身、锅盖、蒸架、炸架）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=59317",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

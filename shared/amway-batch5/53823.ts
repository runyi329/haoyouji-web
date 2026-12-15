import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_53823_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/53823";

export const amwayQueenSaucePan53823: AmwayProduct = {
  key: "amway-queen-sauce-pan-53823",
  skuCode: "53823",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "高档锅具/配件",
  name: "安利皇后3升钢锅连盖",
  shortName: "皇后3升钢锅",
  subtitle: "3升小锅，蒸汽锁鲜",
  description:
    "安利皇后3升钢锅连盖采用 18/8 不锈钢多层复合锅身，直径 22cm、锅深 10cm，3L 容量适合小家庭的汤、粥与焖煮。锅盖与锅身合拢形成 VITALOK™ 蒸汽锁，以中火或小火烹饪，更好保留食物本味与营养成分。",
  priceCny: 1168,
  officialPriceCny: 1168,
  salesText: "已售 357",
  collectionCount: 2042,
  badges: ["3L 容量", "18/8 不锈钢", "NSF 国际认证"],
  galleryMode: "poster",
  theme: {
    forest: "#3a3430",
    forestDeep: "#231f1c",
    green: "#9d3b2d",
    greenSoft: "#f4eae4",
    heroBg: "#faf7f3",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_53823_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_53823_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_53823_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_53823_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "小锅身，也有讲究",
    description:
      "从 18/8 不锈钢锅身到贴合锅盖，煮汤、焖菜、煮面，一口 22cm 小锅应付得来。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "VITALOK™ 蒸汽锁",
      description:
        "烹饪时锅盖与锅身紧密结合，形成紧密的蒸汽锁；以中火或小火合盖烹煮，更好保留食物本味与营养成分。",
    },
    {
      icon: "shield",
      title: "18/8 不锈钢多层锅身",
      description:
        "18/8 不锈钢结合多种金属多层复合，防锈、耐高温、耐腐蚀，镜面外观耐锈易洁，日常打理省心。",
    },
    {
      icon: "package",
      title: "22cm 小锅，3L 容量",
      description:
        "直径 22cm、锅深 10cm，含盖深度 15cm；煮一锅汤、焖一锅菜，锅柄悬挂孔便于收纳。",
    },
  ],
  story: {
    kicker: "COOKWARE CRAFT",
    title: "一口小锅，煮出本味",
    description:
      "清晨煮一锅粥，傍晚焖一锅汤；锅盖合拢，蒸汽在锅里慢慢转，火候不必开得很大。",
    note: "安利皇后3升钢锅连盖以 22cm 直径、10cm 锅深的小锅身，承托两三人的日常煮食；18/8 不锈钢多层锅身耐锈易洁，连盖设计让 VITALOK™ 蒸汽锁在合盖时发挥作用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "锅具规格",
    note: "参数整理自官方产品参数图；净重等未标注项目以包装标示为准。",
    items: [
      { label: "锅身直径", value: "22cm", note: "锅具应与炉具口径相匹配" },
      { label: "锅深", value: "10cm", note: "含盖深度 15cm" },
      { label: "容量", value: "3L", note: "小家庭煮汤、焖煮的量" },
      {
        label: "锅体结构",
        value: "多层复合",
        note: "18/8 不锈钢结合多种金属，具体层数以包装标示为准",
      },
      { label: "耐温", value: "204°C", note: "锅蒂、锅柄、锅耳可耐 204°C 高温" },
      {
        label: "适用炉具",
        value: "燃气灶、电磁炉、电炉等",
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
    title: "一口小锅，煮好一日三餐。",
    description: "从一碗粥到一锅汤，把火候交给锅，把心思留给味道。",
  },
  specs: [
    { label: "商品编号", value: "53823" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "安利皇后3升钢锅连盖" },
    { label: "净含量", value: "1 组（1 个）" },
    { label: "产品类型", value: "不锈钢锅具（连盖）" },
    { label: "尺寸", value: "直径 22cm、锅深 10cm；含盖深度 15cm" },
    { label: "容量", value: "3L" },
    { label: "净重", value: "官方参数图未标注，以包装标示为准" },
    {
      label: "材质",
      value: "18/8 不锈钢结合多种金属多层复合；具体层数以包装标示为准",
    },
    {
      label: "适用炉具",
      value: "燃气灶、电磁炉、电炉等，适用于大多数炉面，官方建议使用电磁炉",
    },
    {
      label: "使用方法",
      value:
        "首次使用前用温水加安利优生活®浓缩洗洁精清洗擦干，并确认锅具可平稳置于炉具上；烹调以中火或小火，火焰不宜蔓延过锅底边缘",
    },
    { label: "保存方法", value: "清洗擦干后置于通风干燥处；锅柄悬挂孔便于悬挂收纳" },
    { label: "官方定价", value: "¥1,168.00" },
  ],
  usage:
    "首次使用前，用温水加入安利优生活®浓缩洗洁精彻底清洗锅身与锅盖，去除生产过程中可能残留的油渍和金属抛光剂，冲洗干净后擦干；同时确认锅具可平稳置于炉具上，锅具应与炉具口径相匹配。烹调以中火或小火进行，中火用于烹调开始或预热；使用燃气炉时，炉火不宜蔓延过锅底边缘。合盖烹煮时留意食材情况，避免长时间无人看管或过度加热导致烧焦。",
  storage:
    "每次使用后及时用安利优生活®浓缩洗洁精及温水清洗，并用布擦干，置于通风干燥处；锅柄悬挂孔便于悬挂收纳。",
  warning:
    "切勿将热锅盖直接平放在灶台或玻璃炉面上，如粘连可顺时针轻旋锅盖，或用热的湿毛巾捂住约 1 分钟后再拿起；切勿在锅内切割食物，勿直接往锅面撒盐，勿用锅具长时间存放食物，勿让锅具长时间接触碱性或酸性食物；非正常预热时勿将锅具置于炉面空烧；勿将锅具放入超过 204°C 的烤箱。清洁时勿用钢丝刷、百洁布刷洗锅具外部抛光镜面；勿用自动洗碗机清洗；勿用冷水冲洗热锅，应待冷却后再清洗。",
  suitableFor:
    "使用燃气灶、电磁炉或电炉，日常以煮汤、煮粥、焖煮、煮面为主的两三人小家庭。",
  notSuitableFor:
    "需要放入超过 204°C 烤箱的场景；习惯用自动洗碗机清洗锅具的家庭；锅具与炉具口径不匹配、无法平稳放置时不宜使用。",
  skus: [
    {
      id: "amway-queen-sauce-pan-53823",
      name: "3 升钢锅连盖 1 组",
      subtitle: "直径 22cm · 含盖深度 15cm",
      priceCny: 1168,
      netContentText: "1 组（1 个）",
      unitLabel: "组",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=53823",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

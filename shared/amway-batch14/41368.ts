import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41368_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41368";

export const amwayProduct41368: AmwayProduct = {
  key: "amway-product-41368",
  skuCode: "41368",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精油",
  name: "ARTISTRY基础护理油",
  shortName: "基础护理油",
  subtitle: "轻盈润护，悦享芳香",
  description:
    "雅姿基础护理油以白奇亚籽等植物成分为基础，搭配角鲨烷，呈现轻薄易吸收的使用感受。100ml 泵瓶设计，可用于全身肌肤护理，也可与单方精油搭配使用。",
  priceCny: 298,
  officialPriceCny: 298,
  salesText: "已售 1615",
  collectionCount: 808,
  badges: ["轻盈易吸收", "角鲨烷", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#6f4b32",
    forestDeep: "#3b2d22",
    green: "#ad7836",
    greenSoft: "#f3ecdd",
    heroBg: "#fbf8ef",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41368_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41368_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41368_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41368_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "基础油，也是润护的好搭档",
    description: "从日常肌肤润护到单方精油搭配，把基础油的用法做得清楚、从容。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "轻盈润护肌肤",
      description: "官方资料描述为改善干燥、滋润肌肤；质地轻薄易吸收，可用于全身肌肤护理。",
    },
    {
      icon: "leaf",
      title: "角鲨烷与植萃搭配",
      description: "以白奇亚籽等植物成分为基础，搭配角鲨烷；完整成分以包装标示为准。",
    },
    {
      icon: "shield",
      title: "不含色素、酒精、防腐剂",
      description: "官方详情图标示产品不含色素、酒精及防腐剂，适合日常润肤与精油搭配使用。",
    },
  ],
  story: {
    kicker: "AN ESSENTIAL OIL RITUAL",
    title: "把润肤与芳香，放进日常",
    description: "取少量护理油于掌心，在肌肤上轻轻按摩；也可以作为基础油，搭配雅姿单方精油使用。",
    note: "基础油又称媒介油或基底油。本品可单独用于肌肤润护，也可与雅姿单方精油搭配使用；单方精油应先稀释，不直接涂抹肌肤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE INGREDIENTS",
    title: "成分与搭配",
    unit: "官方资料",
    note: "成分与用法整理自官方详情长图及包装标签；完整成分、含量以实物包装为准。",
    items: [
      { label: "净含量", value: "100ml", note: "官方包装标示" },
      { label: "植萃成分", value: "白奇亚籽", note: "官方详情图标示的植物成分之一" },
      { label: "搭配成分", value: "角鲨烷", note: "官方详情长图提及" },
      { label: "使用形式", value: "单独使用或搭配精油", note: "单方精油请先稀释" },
      { label: "添加说明", value: "不含色素、酒精、防腐剂", note: "官方详情图标示" },
      { label: "使用感受", value: "轻盈易吸收", note: "官方详情资料描述" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "购买前请核对基础油用法、保存条件及注意事项。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "A SIMPLE OIL RITUAL",
    title: "让基础油，成为护肤的一步。",
    description: "单独润护或按建议稀释精油，按肌肤状态取量，把使用做得更从容。",
  },
  specs: [
    { label: "商品编号", value: "41368" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "ARTISTRY基础护理油" },
    { label: "净含量", value: "100ml" },
    { label: "产品类型", value: "基础护理油（媒介油／基底油）" },
    {
      label: "主要成分",
      value: "白奇亚籽、角鲨烷、生育酚等；完整成分及含量以包装标示为准",
    },
    {
      label: "使用方法",
      value: "可单独涂抹于肌肤，也可与单方精油混合稀释后使用；单方精油不可直接涂抹肌肤",
    },
    {
      label: "面部用法",
      value: "纯露等保湿步骤后，夏季取 2–3 滴、天气干冷时取 3–4 滴，手指轻轻打圈按摩 1–2 分钟",
    },
    {
      label: "精油搭配比例",
      value: "面部每 10ml 基础护理油搭配 1–2 滴精油，建议浓度不超过 1%；身体每 10ml 搭配 6–10 滴，建议浓度 3%–5%",
    },
    { label: "保存方法", value: "避光保存，并置于儿童不易取得处" },
    { label: "官方定价", value: "¥298.00" },
  ],
  usage:
    "可单独用于肌肤润护或按摩。面部护肤时，建议在纯露等肌肤充分润湿后使用，夏季取 2–3 滴、天气干冷时取 3–4 滴，手指轻轻打圈按摩 1–2 分钟。官方说明使用后无需清洗，可继续使用乳液、面霜进行保湿。若与单方精油搭配，请按官方建议稀释后再用。",
  storage: "避光保存，并置于儿童不易取得处。",
  warning:
    "本品仅限外用，不可内服；皮肤破损部位请勿使用。使用后如出现红斑、浮肿、瘙痒等异常症状或不良反应，请立即咨询医生；如有过敏或刺激，请停止使用。请置于儿童不易取得处。",
  suitableFor: "希望进行日常肌肤润护、按摩，或按官方建议稀释精油的人群。",
  notSuitableFor:
    "皮肤破损部位勿用；对本品成分过敏者慎用。使用中如出现红斑、浮肿或瘙痒等异常症状，请立即咨询医生。",
  skus: [
    {
      id: "amway-product-41368-100ml",
      name: "基础护理油 100ml",
      subtitle: "轻盈润护 · 可搭配精油",
      priceCny: 298,
      netContentText: "100ml",
      unitLabel: "套",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41368",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

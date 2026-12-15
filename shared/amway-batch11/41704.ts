import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41704_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41704";

export const amwayProduct41704: AmwayProduct = {
  key: "amway-product-41704",
  skuCode: "41704",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "眼妆",
  name: "雅姿臻萃四色眼影（暖棕大地）",
  shortName: "臻萃四色眼影·暖棕大地",
  subtitle: "四格暖棕配色，哑光与珠光质地搭配",
  description:
    "雅姿臻萃四色眼影暖棕大地色（Golden Harvest），一盒四色组合：米裸棕、金棕、浅香槟闪片与深棕，包含哑光、缎光及珠光质地。可由浅至深叠涂，也可用浅色提亮眼皮中央与眼头；净含量8.8g，单盒装。商品页参考价380元。妆效与持妆表现因人而异。",
  priceCny: 380,
  officialPriceCny: 380,
  salesText: "官网参考销量 182（商品目录记录）",
  collectionCount: 0,
  badges: ["暖棕大地色", "四色眼影", "哑光·缎光·珠光", "净含量 8.8g"],
  galleryMode: "product",
  theme: {
    forest: "#805b45",
    forestDeep: "#4b352a",
    green: "#a57555",
    greenSoft: "#f5ede5",
    heroBg: "#fbf6ef",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41704_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_41704_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41704_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "暖棕四色",
    title: "一盒四色，日常眼妆有层次",
    description:
      "暖棕大地配色由浅到深，四格结合哑光与闪耀质地。适合用作日常眼妆配色参考，具体显色以实际肤色、用量和光线为准。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "暖棕大地四色",
      description:
        "官方图示配色包括米裸棕、金棕、浅香槟色珠光与深棕，层次由浅到深，呈现温暖的大地色调。",
    },
    {
      icon: "package",
      title: "三种妆面质地",
      description:
        "官方详情图标注哑光、缎光和珠光质地，可按需要分别用于铺色、晕染与局部提亮。",
    },
    {
      icon: "leaf",
      title: "小巧单盒规格",
      description:
        "产品包装图标注净含量8.8g；本款为暖棕大地色单盒，不含详情图中展示的其他彩妆商品。",
    },
  ],
  story: {
    kicker: "四色上妆思路",
    title: "从铺色到眼尾加深，慢慢叠出层次",
    description:
      "官方教程示范先用1号色均匀铺于眼皮，再以2号色小范围晕染；用4号色分段加深眼尾并依次过渡，最后用3号色点涂眼皮中央及眼头。轻取少量、少量多次叠加，更便于调整妆面深浅。",
    note:
      "本页介绍的是SKU 41704暖棕大地色；官方图中另有温柔粉桃色作为另一配色展示，不属于本款。图中模特妆效、眼影刷及其他彩妆仅用于展示或教程，不代表随商品附送。产品仅供外用，实际色泽与妆效可能因肤色、手法、光线及显示设备而不同。",
    captionLabel: "官方产品资料",
    captionNote:
      "商品信息根据安利云购商品页、包装展示及详情图整理，官方核验日期为2026年12月16日。规格、成分及其他标签信息以收到的实际包装标示为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "色号与产品信息",
    unit: "单盒 8.8g",
    note:
      "以下规格与色号来自官方商品资料和详情包装图；本品为彩妆，不适用营养成分表。实际配方及标签以包装标示为准。",
    items: [
      {
        label: "色号",
        value: "暖棕大地（Golden Harvest）",
        note: "SKU 41704；不含温柔粉桃色",
      },
      {
        label: "净含量",
        value: "8.8g",
        note: "官方包装图标注8.8 g / 0.31 oz",
      },
      {
        label: "色数与质地",
        value: "四色；哑光、缎光、珠光",
        note: "官方详情图展示四格组合，含两种哑光色及两种带光泽色",
      },
      {
        label: "颜色印象",
        value: "米裸棕、金棕、浅香槟闪片、深棕",
        note: "根据本款官方色盘图视觉描述，实际上妆效果因人而异",
      },
      {
        label: "产品类别",
        value: "眼影",
        note: "雅姿臻萃四色眼影系列",
      },
      {
        label: "原产地",
        value: "韩国",
        note: "官方商品资料所列；具体以包装标示为准",
      },
    ],
  },
  specs: [
    { label: "商品编号", value: "41704" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿臻萃四色眼影（暖棕大地）" },
    { label: "英文色名", value: "Golden Harvest" },
    { label: "净含量", value: "8.8g / 0.31 oz（官方包装图标注）" },
    { label: "规格", value: "1件，暖棕大地色单盒" },
    { label: "妆效质地", value: "四色组合；哑光、缎光与珠光" },
    { label: "产品类别", value: "眼影" },
    { label: "原产地", value: "韩国（以包装标示为准）" },
    { label: "参考价格", value: "人民币380元" },
    {
      label: "产品包装",
      value: "单盒眼影盘；其他配色、画面中的眼影刷及搭配彩妆不包含在本SKU内",
    },
    {
      label: "配方与标签",
      value: "请以到货产品包装上的完整成分表及标签说明为准",
    },
  ],
  notice: {
    kicker: "购买与使用须知",
    title: "先核对色号，再按需取用",
    description:
      "本条目对应SKU 41704暖棕大地色四色眼影，规格为一件单盒，商品页参考人民币价格380元。详情图中的温柔粉桃色是另一色号，不在本商品内。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用提醒",
  },
  closing: {
    kicker: "暖棕大地色",
    title: "四色叠搭，日常眼妆自有层次",
    description:
      "米裸棕打底，金棕与浅香槟色增加光泽，深棕用于眼尾加深；8.8g单盒规格，参考官方价380元。",
  },
  usage:
    "使用前确保眼周清洁干燥。用干净的眼影刷或指腹少量取粉：1号浅色均匀铺在眼皮；2号色在眼褶附近小范围晕染；4号深棕沿眼尾分段加深并向外过渡；3号珠光色轻点眼皮中央及眼头提亮。每次少量叠加，按喜好调整浓淡；避免粉末进入眼睛。",
  storage:
    "使用后盖紧眼影盘，保持粉体与工具清洁干燥；置于阴凉干燥处，避免阳光直射、高温、潮湿及儿童可触及处。若包装另有储存要求，以包装标示为准。",
  warning:
    "仅供外用，避免入眼；如不慎入眼，请用清水充分冲洗。若使用中出现不适或刺激，立即停止使用；症状持续时咨询专业人士。不要与他人共用眼部彩妆工具。官方资料未标示专门的不适宜人群；对眼周彩妆或其成分敏感者请谨慎使用，具体成分以包装标示为准。",
  suitableFor:
    "偏好暖棕大地色、希望以一盒四色搭配日常眼妆的消费者。是否适合个人肤质及使用感受请以实际体验为准。",
  notSuitableFor:
    "官方资料未列明专门的不适宜人群。眼周有不适、对相关彩妆成分已知敏感或使用后出现刺激者，应避免或停止使用；完整成分表请以包装标示为准。",
  skus: [
    {
      id: "amway-product-41704-golden-harvest-8-8g",
      name: "暖棕大地色 8.8g",
      subtitle: "雅姿臻萃四色眼影·单盒",
      priceCny: 380,
      netContentText: "8.8g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41704",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41205_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41205";

export const amwayDeodorant41205: AmwayProduct = {
  key: "amway-deodorant-41205",
  skuCode: "41205",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜舒护止汗香体走珠露 100mL",
  shortName: "舒护止汗走珠露",
  subtitle: "24 小时止汗，48 小时净味留香",
  description:
    "以氯化羟铝在腋下形成透气隐形止汗膜，减少分泌到皮肤表面的汗液量；专利除异味技术结合益生元，从识别、分解到中和异味分子，带走异味而不带走肌肤水分。滚珠质地速干不留痕，也可在手腕、耳后补香。",
  priceCny: 76,
  officialPriceCny: 76,
  salesText: "已售 4.2 万",
  collectionCount: 7310,
  badges: ["24H 止汗", "48H 净味", "速干不留痕"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5a74",
    forestDeep: "#1e3f54",
    green: "#6fa8c4",
    greenSoft: "#dceff7",
    heroBg: "#f0f8fc",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_41205_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 17 },
    (_, index) =>
      `${AMWAY_41205_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41205_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41205_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "G&H BODY CARE",
    title: "一抹干爽，清新随行",
    description: "从腋下到手腕、耳后，一支走珠兼顾止汗、净味与补香，让夏日出门少一点顾虑。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "24 小时止汗清爽",
      description:
        "氯化羟铝在腋下形成透气隐形止汗膜，减少分泌到皮肤表面的汗液量，保持肌肤整日清爽。",
    },
    {
      icon: "leaf",
      title: "48 小时净味留香",
      description:
        "专利除异味技术与益生元结合，搜索、分解、中和异味分子，带走异味不带走肌肤水分。",
    },
    {
      icon: "sparkles",
      title: "可以当香水的走珠",
      description:
        "清冷植物调，前调佛手柑与柠檬，中调花香与白茶，后调雪松；手腕、耳后随时优雅补香。",
    },
  ],
  story: {
    kicker: "DAILY FRESHNESS",
    title: "抬手之间，留住清爽与体面",
    description:
      "夏日的尴尬往往来得很突然：通勤路上、会议室里、约会途中。走珠轻轻滚过，几秒干透，留下的是干净的肌肤和一点不张扬的植物香。",
    note: "雅蜜舒护止汗香体走珠露把止汗、净味与香氛收进 100mL 的一支走珠里。氯化羟铝形成透气止汗膜，专利除异味技术配合益生元，让清爽不只停留在刚涂上的那一刻。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FEATURES",
    title: "核心卖点",
    unit: "官方标示",
    note: "信息整理自官方产品页与详情图；成分、含量与实际效果以包装标示及官方说明为准。",
    items: [
      { label: "止汗时长", value: "24 小时", note: "官方标示 24H 止汗清爽" },
      { label: "净味时长", value: "48 小时", note: "官方标示 48H 净味留香" },
      { label: "止汗成分", value: "氯化羟铝", note: "形成透气隐形止汗膜" },
      { label: "净味技术", value: "专利除异味技术 + 益生元", note: "识别、分解、中和异味分子" },
      {
        label: "纯净配方",
        value: "6 大不添加",
        note: "硫酸盐表面活性剂、人工色素、矿物油、邻苯二甲酸盐、苯甲酸酯类防腐剂、酒精",
      },
      { label: "香调", value: "清冷植物调", note: "佛手柑、柠檬、白茶、雪松" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件和注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FRESHER EVERYDAY",
    title: "把清爽，留在每一次抬手之间。",
    description: "一支走珠，止汗、净味，也留一点淡淡的植物香。",
  },
  specs: [
    { label: "商品编号", value: "41205" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜舒护止汗香体走珠露 100mL" },
    { label: "净含量", value: "100mL" },
    { label: "产品类型", value: "止汗香体走珠露" },
    { label: "香型", value: "清冷植物调（佛手柑、柠檬、白茶、雪松）" },
    { label: "适用部位", value: "腋下、手腕、耳后、后颈" },
    { label: "使用方法", value: "清洁肌肤后倒置瓶身贴合肌肤，均匀涂抹，等待干透" },
    { label: "保存方法", value: "阴凉干燥处，避免阳光直射与高温" },
    { label: "备案号", value: "粤G妆网备字2023142755" },
    { label: "官方定价", value: "¥76.00" },
  ],
  usage:
    "清洁并擦干肌肤后，将瓶身倒置，使滚珠贴合腋下、手腕、耳后或后颈，均匀滚动涂抹，等待干透即可；需要时可在手腕、耳后补涂。",
  storage: "使用后旋紧瓶盖，置于阴凉干燥处，避免阳光直射与高温；请置于儿童不易触及处。",
  warning:
    "仅限外用，避开眼部及破损肌肤；如出现红肿、瘙痒等不适，请停止使用并咨询医生。实际使用请以包装标示为准。",
  suitableFor:
    "容易出汗、关注腋下异味，希望日常保持清爽并带一点淡香的成年人；通勤、运动、约会等场景均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有伤口、红肿或明显不适时请暂停使用；儿童使用前请咨询专业人士。",
  skus: [
    {
      id: "amway-deodorant-41205-100ml",
      name: "100mL 正装",
      subtitle: "24H 止汗 · 48H 净味",
      priceCny: 76,
      netContentText: "100mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41205",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

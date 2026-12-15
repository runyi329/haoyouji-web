import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40656_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40656";

export const amwaySerum40656: AmwayProduct = {
  key: "amway-serum-40656",
  skuCode: "40656",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "雅姿®肌底精华液",
  shortName: "肌底精华液",
  subtitle: "强韧肌底，还原细腻肤质",
  description:
    "以二裂酵母发酵产物溶胞产物与皱波角叉菜为核心，搭配白奇亚籽油、神经酰胺等成分，帮助修护肌肤、强韧肌底。半透明蛋清质地，水润不黏腻，在调肤后、功效型精华前使用，帮助提升后续产品的渗透。",
  priceCny: 550,
  officialPriceCny: 550,
  salesText: "已售 5,189",
  collectionCount: 2309,
  badges: ["二裂酵母", "皱波角叉菜", "120ml"],
  galleryMode: "poster",
  theme: {
    forest: "#33424c",
    forestDeep: "#22303a",
    green: "#8aa4b2",
    greenSoft: "#eef4f7",
    heroBg: "#f7fafc",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40656_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 24 },
    (_, index) =>
      `${AMWAY_40656_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40656_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40656_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "先修护肌底，再谈吸收",
    description:
      "在洁面与调肤之后、功效型精华之前，为肌肤补上一步强韧与渗透的准备。",
  },
  highlights: [
    {
      icon: "flask",
      title: "二裂酵母 + 皱波角叉菜",
      description:
        "二裂酵母发酵产物溶胞产物帮助修护肌肤，皱波角叉菜帮助保持肌肤水润，两者协同强韧肌底。",
    },
    {
      icon: "droplets",
      title: "液晶乳化质地",
      description:
        "半透明淡白色蛋清质地，水润不黏腻；液晶乳化技术带来与肌肤更好的亲和性，帮助后续产品渗透。",
    },
    {
      icon: "leaf",
      title: "白奇亚籽油",
      description:
        "宏邦奇亚白奇亚籽油富含 omega-3、omega-6 脂肪酸，为肌肤补充脂质滋养。",
    },
  ],
  story: {
    kicker: "SKIN NUTRITION",
    title: "护肤第一步，从肌底开始",
    description:
      "洁面、调肤之后，取一泵肌底精华液，由下向上轻轻按压面部与颈部，再叠加日常功效精华。",
    note: "肌底精华液重在强韧修护肌底、促进渗透吸收，同时持续保湿，被称为“精华前的精华”。搭配功效型精华使用，让日常护理更有层次。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分与用法信息整理自官方详情页；具体成分、含量及包装版本以实物标示为准。",
    items: [
      { label: "核心成分", value: "二裂酵母", note: "发酵产物溶胞产物" },
      { label: "协同成分", value: "皱波角叉菜", note: "帮助保持肌肤水润" },
      { label: "植萃成分", value: "白奇亚籽油", note: "富含 omega-3、omega-6" },
      { label: "质地", value: "蛋清质地", note: "半透明淡白色，水润不黏腻" },
      { label: "使用顺序", value: "调肤后", note: "功效型精华之前" },
      { label: "净含量", value: "120ml", note: "瓶装，按压取用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A STRONGER BASE",
    title: "肌底稳了，后续护理才更从容。",
    description: "从调肤后的第一步开始，把修护与渗透留给每天的护肤流程。",
  },
  specs: [
    { label: "商品编号", value: "40656" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®肌底精华液" },
    { label: "净含量", value: "120ml" },
    { label: "产品类型", value: "肌底精华液（精华）" },
    {
      label: "主要成分",
      value:
        "二裂酵母发酵产物溶胞产物、皱波角叉菜、白奇亚籽油、神经酰胺等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "使用前摇匀，倒于手掌或化妆棉，轻轻向上按压脸部及颈部肌肤",
    },
    { label: "使用顺序", value: "调肤后、功效型精华之前" },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "官方定价", value: "¥550.00" },
  ],
  usage:
    "使用前先将本品摇匀，倒在手掌或化妆棉上，轻轻向上按压脸部及颈部肌肤；用于调肤后、功效型精华之前。",
  storage: "于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "适合各种肤质和年龄，尤其推荐给角质层偏厚、熟龄肌、代谢较慢或吸收不佳的肌肤。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-serum-40656-120ml",
      name: "120ml 正装",
      subtitle: "强韧肌底 · 帮助后续吸收",
      priceCny: 550,
      netContentText: "120ml",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40656",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

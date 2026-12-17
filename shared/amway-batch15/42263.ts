import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42263_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42263";

export const amwayProduct42263: AmwayProduct = {
  key: "amway-product-42263",
  skuCode: "42263",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "美白护理",
  name: "雅姿臻透系列乳霜套装",
  shortName: "雅姿臻透系列乳霜套装",
  subtitle: "焕亮三部曲，成套护肤",
  description:
    "套装包含雅姿臻透焕亮洁面乳125g、雅姿臻透焕白精华水200mL与雅姿臻透焕白精华乳霜50g。官方以微泡洁面、促白水、锁白霜组成焕亮三部曲，并配精美礼盒包装。",
  priceCny: 1358,
  officialPriceCny: 1358,
  salesText: "已售 2741",
  collectionCount: 148,
  badges: ["焕亮三部曲", "智慧玻尿酸矩阵", "精美礼盒"],
  galleryMode: "poster",
  theme: {
    forest: "#67516f",
    forestDeep: "#443949",
    green: "#b44b72",
    greenSoft: "#f5e9f0",
    heroBg: "#f6f4fc",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42263_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42263_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42263_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42263_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY RADIANCE ROUTINE",
    title: "三步成套，排好日常护理顺序",
    description: "微泡洁面、促白水、锁白霜，官方将三件正装组成焕亮三部曲，搭配精美礼盒包装。",
  },
  highlights: [
    {
      icon: "package",
      title: "三件正装，成套搭配",
      description:
        "套装包含洁面乳125g、精华水200mL、精华乳霜50g；官方详情问答说明内含均为正装产品。",
    },
    {
      icon: "droplets",
      title: "智慧玻尿酸矩阵标注",
      description:
        "官方以莲为基石与智慧玻尿酸矩阵作为关键标注；具体成分及含量以到货包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "精美礼盒包装",
      description:
        "官方详情问答说明套装带实体礼盒，产品搭配礼盒统一包装发货。",
    },
  ],
  story: {
    kicker: "SKIN CARE IN THREE STEPS",
    title: "让洁面、精华水与乳霜，依次就位",
    description: "把三件正装放在同一套护理流程中，从微泡洁面到促白水，再到锁白霜，依次完成日常护肤步骤。",
    note: "雅姿臻透系列乳霜套装以焕亮三部曲为产品标注，搭配实体礼盒包装；护肤效果与实际肤感因使用情况而异，请按包装标示使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "套装组成与关键标注",
    unit: "3件正装",
    note: "净含量、套装内容与名称整理自官方详情图及PDP；完整成分、使用与保存信息以到货包装标示为准。",
    items: [
      { label: "洁面乳", value: "125g", note: "雅姿臻透焕亮洁面乳" },
      { label: "精华水", value: "200mL", note: "雅姿臻透焕白精华水" },
      { label: "精华乳霜", value: "50g", note: "雅姿臻透焕白精华乳霜" },
      { label: "第一步", value: "微泡洁面", note: "官方主图标注：一洗开通路" },
      { label: "第二步", value: "促白水", note: "官方主图标注：二拍促渗透" },
      { label: "第三步", value: "锁白霜", note: "官方主图标注：三抹强锁白" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、保存条件及注意事项以到货包装标示为准；套装含三件正装与实体礼盒包装。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A THREE-STEP ROUTINE",
    title: "把焕亮三部曲，放进日常。",
    description: "洁面乳、精华水与精华乳霜依次使用，按包装标示的用量与频次完成日常护理。",
  },
  specs: [
    { label: "商品编号", value: "42263" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿臻透系列乳霜套装" },
    { label: "净含量", value: "雅姿臻透焕亮洁面乳125g + 雅姿臻透焕白精华水200mL + 雅姿臻透焕白精华乳霜50g" },
    { label: "产品类型", value: "面部护肤套装（洁面乳、精华水、精华乳霜）" },
    { label: "套装内容", value: "3件正装，搭配实体礼盒统一包装发货" },
    { label: "使用方法", value: "洁面乳 → 精华水 → 精华乳霜，依次使用；用量与频次以包装标示为准" },
    { label: "保存方法", value: "以到货包装标示为准" },
    { label: "官方定价", value: "¥1358.00" },
    { label: "洁面乳备案编号", value: "粤G妆网备字2025106986" },
    { label: "精华水注册编号", value: "国妆特字20252602" },
    { label: "精华乳霜注册编号", value: "国妆特字20252590" },
    { label: "官方注释提及成分", value: "苯乙基间苯二酚、抗坏血酸葡糖苷、烟酰胺；完整成分与含量以包装标示为准" },
    { label: "适用说明", value: "官方详情问答标注多种肤质均可使用" },
  ],
  usage: "按套装顺序，先使用雅姿臻透焕亮洁面乳，再使用雅姿臻透焕白精华水，最后使用雅姿臻透焕白精华乳霜。具体用量、使用频次及详细操作，请按包装标示使用。",
  storage: "请按到货包装标示的保存条件存放，具体保存要求以包装标示为准。",
  warning: "仅限外用，避免直接接触眼睛。请按包装标示使用；如出现不适，请暂停使用。具体成分、注意事项与使用期限以到货包装标示为准。",
  suitableFor: "官方详情问答标注多种肤质均可使用；适合希望按洁面、精华水、精华乳霜三步进行日常护肤的人群。",
  notSuitableFor: "对本品成分过敏者慎用；如出现肌肤不适，请暂停使用。",
  skus: [
    {
      id: "amway-product-42263-set",
      name: "雅姿臻透系列乳霜套装 · 3件正装",
      subtitle: "洁面乳125g + 精华水200mL + 精华乳霜50g",
      priceCny: 1358,
      netContentText: "雅姿臻透焕亮洁面乳125g+雅姿臻透焕白精华水200mL+雅姿臻透焕白精华乳霜50g",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42263",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

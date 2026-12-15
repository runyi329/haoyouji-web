import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40817_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40817";

export const amwayWomensProbiotic40817: AmwayProduct = {
  key: "amway-womens-probiotic-40817",
  skuCode: "40817",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "爱美女士",
  name: "纽崔莱女士益生菌固体饮料",
  shortName: "女士益生菌",
  subtitle: "3种进口菌株，双益生元",
  description:
    "从全球菌库中甄选嗜酸乳杆菌 NCFM、嗜酸乳杆菌 La-14 与鼠李糖乳酪杆菌 HN001 三种进口菌株，每包（2克）活菌添加量400亿，保质期内活菌量不少于100亿。配方加入菊粉与低聚果糖两种益生元，搭配天然蔓越莓果粉，独立条包，可用37℃以下温水、牛奶或果汁冲调。",
  priceCny: 349,
  officialPriceCny: 349,
  salesText: "已售 1.2 万",
  collectionCount: 2853,
  badges: ["400亿活菌", "3种进口菌株", "双益生元"],
  galleryMode: "poster",
  theme: {
    forest: "#8a1f38",
    forestDeep: "#56111f",
    green: "#c43b5c",
    greenSoft: "#fbe7ed",
    heroBg: "#fff6f7",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_40817_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_40817_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40817_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40817_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "3种进口菌株，每包400亿活菌",
    description:
      "从菌株、活菌量到益生元搭配，把一包2克的日常补充写得清楚、具体。",
  },
  highlights: [
    {
      icon: "flask",
      title: "3种进口菌株",
      description:
        "从全球菌库中甄选嗜酸乳杆菌 NCFM、嗜酸乳杆菌 La-14 与鼠李糖乳酪杆菌 HN001，三种进口菌株复配。",
    },
    {
      icon: "shield",
      title: "每包400亿活菌",
      description:
        "每包（2克）活菌添加量400亿，保质期内活菌量不少于100亿/包；官方产品资料标注其可耐胃酸、耐胆汁。",
    },
    {
      icon: "leaf",
      title: "双益生元与蔓越莓",
      description:
        "菊粉与低聚果糖两种益生元，低聚果糖添加量6.25%；搭配添加量3.0%的天然蔓越莓果粉，独立条包方便携带。",
    },
  ],
  story: {
    kicker: "A SACHET IN YOUR BAG",
    title: "一条，放进包里就好",
    description:
      "早高峰的地铁上，办公桌的水杯旁，出差行李箱的侧袋里——2克一小条，撕开倒进37℃以下的温水、牛奶或果汁，冲开就能喝。",
    note: "益生菌的关键在菌株与活菌量。纽崔莱女士益生菌选用3种进口菌株，每包添加400亿活菌，保质期内不少于100亿，再以菊粉与低聚果糖作为益生元，搭配天然蔓越莓果粉。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & SPECS",
    title: "配方与规格",
    unit: "每包 2 克",
    note: "数据整理自官方包装与产品侧面信息；不同批次包装可能略有不同，请以实物标示为准。",
    items: [
      { label: "活菌添加量", value: "400 亿", note: "每包 2 克" },
      {
        label: "保质期内活菌量",
        value: "≥100 亿/包",
        note: "活菌型，每包乳酸菌含量不少于100亿CFU",
      },
      {
        label: "进口菌株",
        value: "3 种",
        note: "NCFM、La-14、HN001",
      },
      {
        label: "双益生元",
        value: "菊粉 + 低聚果糖",
        note: "低聚果糖添加量6.25%，每包含菊粉0.8克",
      },
      { label: "蔓越莓果粉", value: "添加量 3.0%", note: "天然蔓越莓果粉" },
      { label: "规格", value: "2 克 × 30 包", note: "净含量 60 克" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、贮存条件和注意事项，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "NUTRILITE SINCE 1934",
    title: "守护微生态，从每天一条开始。",
    description: "30条装，按包装标示的食用量，随时冲调。",
  },
  specs: [
    { label: "商品编号", value: "40817" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱女士益生菌固体饮料" },
    { label: "净含量", value: "2克/包 × 30包（60克）" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "菊粉、乳糖醇、蔓越莓粉（麦芽糊精、蔓越莓粉（添加量3.0%））、低聚果糖（添加量6.25%）、嗜酸乳杆菌NCFM粉、嗜酸乳杆菌La-14粉、鼠李糖乳酪杆菌HN001粉、硅酸钙",
    },
    {
      label: "营养成分",
      value:
        "每100克：能量1594kJ、蛋白质2.6g、脂肪1.9g、碳水化合物87.0g、钠66mg；每份（2克）约含能量32kJ、蛋白质0.05g、脂肪0.04g、碳水化合物1.7g、钠1.3mg",
    },
    {
      label: "使用方法",
      value: "以37℃以下水或牛奶、果汁等冲调食用，食用分量参考产品标签",
    },
    { label: "保存方法", value: "贮存于阴凉干燥处，每包开封后请立即食用" },
    { label: "保质期", value: "18个月（生产日期及保质期至见产品包装盒底部）" },
    {
      label: "注意事项",
      value:
        "请放置于儿童触及不到的地方；菊粉每日食用量不超过15克，本品每包含菊粉0.8克",
    },
    { label: "官方定价", value: "¥349.00" },
  ],
  usage:
    "每次取1包（2克），加入37℃以下的温水、牛奶或果汁中冲调；也可撒在沙拉上、涂抹面包或加入冷咖啡。每日食用分量请以产品标签标示为准。",
  storage:
    "贮存于阴凉干燥处，避免阳光直射与高温。每包开封后请立即食用，避免受潮。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防、治疗作用。请放置于儿童触及不到的地方。菊粉每日食用量不超过15克，本品每包含菊粉0.8克。冲调水温请控制在37℃以下；每包开封后请立即食用。",
  suitableFor:
    "希望在日常饮食之外补充益生菌与益生元的成年女性；办公、出差或饮食不规律时，也可作为随身携带的日常补充。",
  notSuitableFor:
    "官方公开资料未标注特定不适宜人群。本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品；婴幼儿不建议食用，对配料中任一成分过敏者慎用，具体以包装标示为准。",
  skus: [
    {
      id: "amway-womens-probiotic-40817-2g-30",
      name: "2g × 30 包",
      subtitle: "固体饮料 · 3种进口菌株",
      priceCny: 349,
      netContentText: "2克/包 × 30包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40817",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

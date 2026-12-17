import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41103_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41103";

export const amwayProduct41103: AmwayProduct = {
  key: "amway-product-41103",
  skuCode: "41103",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "体重管理",
  name: "纽崔莱纤盈植萃益生菌",
  shortName: "纽崔莱纤盈®植萃益生菌",
  subtitle: "四菌专研，杭白菊相伴",
  description:
    "本品为益生菌与杭白菊原萃组合的固体饮料，甄选4款专研菌株，采用2克独立条包。可加入37°C以下温水、牛奶或果汁冲调，也可搭配沙拉、面包或冷饮食用。",
  priceCny: 429,
  officialPriceCny: 429,
  salesText: "已售 16887",
  collectionCount: 4275,
  badges: ["四菌专研", "杭白菊原萃", "独立条包"],
  galleryMode: "poster",
  theme: {
    forest: "#215c58",
    forestDeep: "#184740",
    green: "#2c867f",
    greenSoft: "#e7f5f1",
    heroBg: "#f4faf8",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41103_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41103_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41103_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41103_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE BODY LIFT",
    title: "四菌专研，杭白菊相伴",
    description:
      "从一盒独立条包开始，把益生菌补充放进日常；搭配温水、牛奶或熟悉的餐食，按包装标示安排食用。",
  },
  highlights: [
    {
      icon: "flask",
      title: "四菌专研配方",
      description:
        "甄选4款专研菌株，益生菌与杭白菊原萃组合，采用独立条包设计。",
    },
    {
      icon: "leaf",
      title: "低聚果糖与菊粉",
      description:
        "官方产品资料标注低聚果糖与菊粉组成双益生元组合，具体配方与含量以包装标示为准。",
    },
    {
      icon: "package",
      title: "每包2克，独立包装",
      description:
        "每盒30包，开包后请立即食用；可搭配温水、牛奶、果汁或熟悉的餐食。",
    },
  ],
  story: {
    kicker: "DAILY PROBIOTIC",
    title: "一条益生菌，融入日常饮食",
    description:
      "早餐旁放一盒牛奶，午餐沙拉撒上一条，或在工作间隙冲一杯温水。小条包装，让日常搭配更简单。",
    note:
      "纤盈植萃益生菌以四菌专研、杭白菊原萃与独立条包为特色。官方图文中的成分科普不代表产品功效，本品作为普通食品，请按包装标示的食用方式与分量安排。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PACK & DAILY USE",
    title: "条包规格与食用要点",
    unit: "每包2克",
    note:
      "规格整理自官方包装及产品展示图；配料、食用方法与保质期以到货包装标示为准。",
    items: [
      { label: "产品类型", value: "固体饮料", note: "独立条包，每盒30包" },
      { label: "净含量", value: "2克/包×30包", note: "官方包装标示" },
      { label: "专研菌株", value: "4款", note: "益生菌与杭白菊原萃组合" },
      {
        label: "食用方式",
        value: "冲调或搭配",
        note: "37°C以下；具体食用分量参考产品标签",
      },
      {
        label: "保质期",
        value: "18个月",
        note: "生产日期及保质期至见包装盒底部",
      },
      {
        label: "菊粉",
        value: "1.43克/包",
        note: "每日摄入限量请参考包装标示",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品为普通食品，食用方式、保存要求与食品边界请先确认；具体规格及限量以到货包装标示为准。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "A LIGHT DAILY ROUTINE",
    title: "让日常饮食，多一份从容。",
    description:
      "益生菌与杭白菊原萃，独立条包随身携带；食用方法与分量以包装标示为准。",
  },
  specs: [
    { label: "商品编号", value: "41103" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱纤盈植萃益生菌" },
    { label: "净含量", value: "2克/包×30包" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "主要配料",
      value: "益生菌、杭白菊提取物、低聚果糖、菊粉等；完整配料以包装标示为准",
    },
    { label: "专研菌株", value: "4款" },
    {
      label: "食用方法",
      value:
        "以37°C以下水或牛奶、果汁等冲调食用，也可搭配沙拉、面包果酱或冷咖啡；食用方法与分量参考产品标签",
    },
    {
      label: "保存方法",
      value: "贮存于阴凉干燥处，每次开包后请立即食用",
    },
    { label: "保质期", value: "18个月；生产日期及保质期至见包装盒底部" },
    { label: "注意事项", value: "请置于儿童触及不到的地方" },
    { label: "官方定价", value: "¥429.00" },
  ],
  usage:
    "可加入37°C以下温水、牛奶或果汁中冲调食用，也可撒在沙拉上、涂抹在面包或果酱上，或倒入冷咖啡等饮品中。食用方法与食用分量请参考产品标签。",
  storage:
    "存放于阴凉干燥处，每次开包后请立即食用。生产日期与保质期见包装盒底部，具体以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防、治疗功能。请置于儿童触及不到的地方，食用菊粉需留意每日摄入量，具体限量以包装标示为准。",
  suitableFor:
    "关注体重管理，希望在日常饮食中搭配益生菌的人群，食用前请参考包装标示。",
  notSuitableFor:
    "对本品成分过敏者请勿食用；特殊人群或食用后有不适者，请先咨询专业人士。",
  skus: [
    {
      id: "amway-probiotic-41103-2g-30",
      name: "2g/包 × 30包",
      subtitle: "四菌专研 · 独立条包",
      priceCny: 429,
      netContentText: "2克/包×30包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41103",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

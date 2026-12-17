import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41601_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41601";

export const amwayProduct41601: AmwayProduct = {
  key: "amway-product-41601",
  skuCode: "41601",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱粉剂密封袋",
  shortName: "纽崔莱粉剂密封袋",
  subtitle: "粉剂分装，刻度清晰",
  description:
    "采用食品级PE材料，袋体为漏斗式设计，并印有容量参考刻度。适合按需分装营养粉剂，装填后压紧密封条，短时间随身携带使用。",
  priceCny: 26,
  officialPriceCny: 26,
  salesText: "已售 62",
  collectionCount: 123,
  badges: ["食品级PE", "多容量刻度", "30个/盒"],
  galleryMode: "poster",
  theme: {
    forest: "#416238",
    forestDeep: "#2d4928",
    green: "#70a437",
    greenSoft: "#eaf2df",
    heroBg: "#fbf7ef",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41601_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41601_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41601_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41601_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PACKAGING",
    title: "分装粉剂，从装填到取用",
    description:
      "食品级PE材料、容量参考刻度与漏斗式袋体，为短时间分装营养粉剂提供清晰的使用步骤。",
  },
  highlights: [
    {
      icon: "package",
      title: "食品级PE材质",
      description:
        "官方详情标注采用食品级PE材料，用于按需分装营养粉剂。",
    },
    {
      icon: "flask",
      title: "多容量参考刻度",
      description:
        "袋体印有10、20、30、40、50ml等参考刻度，方便对照不同用量。",
    },
    {
      icon: "package",
      title: "漏斗式袋口结构",
      description:
        "上方宽口便于装填，下方收窄；取用时从下端撕开，将粉剂倒入杯中。",
    },
  ],
  story: {
    kicker: "POWDER, PACKED FOR THE DAY",
    title: "把一次用量，分装带走",
    description:
      "早晨在厨房分装营养粉，出门时放入随身包；需要冲调时取出，撕开下端倒入杯中。",
    note: "这款袋子把分装与取出放进一条清晰的使用流程，适合短时间携带营养粉剂；具体用量与粉剂保存条件，仍请参考原产品说明。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、规格与使用结构",
    unit: "每盒30个",
    note: "产品参数整理自官方详情长图；未标示的适用条件请以包装标示及原产品说明为准。",
    items: [
      { label: "材质", value: "食品级PE", note: "官方标注为聚乙烯" },
      { label: "规格", value: "100×200mm", note: "每盒30个" },
      { label: "容量参考", value: "10–50ml", note: "袋体标注10、20、30、40、50ml等刻度" },
      { label: "袋体设计", value: "漏斗式", note: "上方宽口装填，下方收窄" },
      { label: "产品编号", value: "325363CH", note: "官方详情图标示的产品编号" },
      { label: "执行标准", value: "GB 4806.7-2023", note: "生产许可证号：粤XK16-204-06893" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "这款密封袋用于短期分装营养粉剂；使用与存放请同时参考原营养品说明。",
    usageTitle: "怎么分装",
    storageTitle: "怎么存放",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A SMALL PACK FOR EVERYDAY",
    title: "分装一小袋，随身更从容",
    description: "按需分装、密封与取用各有步骤，请按原产品说明安排用量与存放时间。",
  },
  specs: [
    { label: "商品编号", value: "41601" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱粉剂密封袋" },
    { label: "净含量", value: "100×200mm×30个" },
    { label: "产品类型", value: "粉剂密封袋" },
    {
      label: "使用方法",
      value: "沿上端虚线撕开，装入适量营养粉剂，排出空气后压紧密封条；取用时沿下端虚线撕开，将粉剂倒入杯中",
    },
    {
      label: "保存方法",
      value: "避光、低温及干燥环境，保持袋口密封；短期存放，具体条件参考原营养品说明书",
    },
    { label: "官方定价", value: "¥26.00" },
    { label: "官方产品编号", value: "325363CH" },
    { label: "规格尺寸", value: "100×200mm×30个" },
    { label: "材质", value: "食品级PE（聚乙烯）" },
    { label: "袋体结构", value: "漏斗式设计；上端装填，下端虚线撕开取用" },
    { label: "容量参考刻度", value: "10、20、30、40、50ml等袋体刻度" },
    {
      label: "产品执行的标准",
      value: "GB 4806.7-2023《食品安全国家标准 食品接触用塑料材料及制品》",
    },
    { label: "生产许可证号", value: "粤XK16-204-06893" },
  ],
  usage:
    "沿上端虚线撕开，装入适量营养粉剂，排出空气后压紧密封条；使用时沿下端虚线撕开，将粉剂倒入杯中。营养粉剂用量与冲调方式请参考原产品说明。",
  storage:
    "在避光、低温及干燥的环境下贮存，保持袋口密封。密封袋仅供短期存放营养品，如存放时间超过3天，可能出现受潮；建议参考原营养品说明书的储存条件。",
  warning:
    "避免阳光直射、高温及潮湿环境；尖锐物品可能破坏密封袋。请置于儿童触及不到的地方。本品为营养品分装袋，不能代替原营养品的包装或说明书规定的贮存条件。",
  suitableFor: "需要短时间分装、携带营养粉剂的日常使用场景。",
  notSuitableFor: "不建议作为营养粉剂的长期存放方式；超过3天可能存在受潮风险，请参考原产品说明安排存放。",
  skus: [
    {
      id: "amway-product-41601-30",
      name: "100×200mm × 30个",
      subtitle: "食品级PE · 漏斗式分装袋",
      priceCny: 26,
      netContentText: "100×200mm×30个",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41601",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

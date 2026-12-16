import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42115_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42115";

export const amwayProduct42115: AmwayProduct = {
  key: "amway-product-42115",
  skuCode: "42115",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "眼妆",
  name: "雅姿防水眼线笔（自然黑）",
  shortName: "防水眼线笔黑",
  subtitle: "精细笔尖，自然黑色调",
  description:
    "雅姿防水眼线笔（自然黑）采用柔滑配方与精细笔尖，官方详情标示笔尖为 2mm，可用于描绘内眼线或外眼线。自然黑色调适配职业妆、烟熏妆，笔芯采用旋出式设计，使用后请闭紧笔盖并妥善存放。",
  priceCny: 150,
  officialPriceCny: 150,
  salesText: "已售 314",
  collectionCount: 149,
  badges: ["新手易用", "2mm精细笔尖", "防水防汗"],
  galleryMode: "poster",
  theme: {
    forest: "#3a3948",
    forestDeep: "#252530",
    green: "#786c9d",
    greenSoft: "#efedf4",
    heroBg: "#fbfbfd",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42115_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_42115_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42115_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42115_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "精细笔尖，描绘自然黑色调",
    description:
      "把精准着色与柔滑笔触放进一支旋出式眼线笔，为内眼线、外眼线提供日常描画选择。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "2mm 精细笔尖",
      description:
        "官方详情标示精细笔尖为 2mm；描绘内眼线时沿睫毛根部均匀填色，描画外眼线时顺着眼皮弧度拉长眼尾。",
    },
    {
      icon: "shield",
      title: "防水防汗，长效持妆",
      description:
        "官方详情标示防水防汗及 10 小时长效持妆；实际持妆效果因使用环境和个体情况而异。",
    },
    {
      icon: "flask",
      title: "自然黑色调与柔滑配方",
      description:
        "官方详情标示专研柔滑配方，自然黑色调可用于职业妆、烟熏妆，描绘清晰黑色眼线。",
    },
  ],
  story: {
    kicker: "EYELINER ROUTINE",
    title: "从睫毛根部，描出日常眼线",
    description:
      "先用散粉轻扫眼周，再沿睫毛根部填色或顺着眼皮弧度描绘眼尾；完成后可轻扫散粉定妆。",
    note: "官方产品资料把精细笔尖、柔滑配方与自然黑色调放在同一支眼线笔中。日常描画时控制笔芯旋出长度，结束后闭紧笔盖，妥善存放。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "色号与使用细节",
    unit: "官方资料",
    note: "色号、笔尖及持妆资料整理自官方主图与详情长图；成分表未在可见官方图中列示，具体成分及标注以包装标示为准。",
    items: [
      { label: "色号", value: "自然黑", note: "Natural Black；适配职业妆、烟熏妆" },
      { label: "笔尖规格", value: "2mm", note: "官方详情标示精细笔尖" },
      { label: "防水性能", value: "防水防汗", note: "官方详情标示" },
      { label: "持妆标示", value: "10 小时", note: "官方详情标示；实际效果因人及使用环境而异" },
      { label: "描画配方", value: "专研柔滑配方", note: "官方详情标示，具体成分以包装标示为准" },
      { label: "净含量", value: "0.1g", note: "包装标示为 Cont. Net.: 0.1g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "笔芯旋出长度、保存方式与卸妆建议，使用前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "A CLEAR EYELINE",
    title: "一笔一笔，描出自然黑色调。",
    description: "沿睫毛根部填色，或顺着眼皮弧度描绘眼尾；从准备到卸妆，按产品说明完成日常眼妆。",
  },
  specs: [
    { label: "商品编号", value: "42115" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿防水眼线笔（自然黑）" },
    { label: "净含量", value: "0.1g" },
    { label: "产品类型", value: "眼线胶笔（旋出式笔芯）" },
    { label: "色号", value: "自然黑 / Natural Black" },
    { label: "笔尖规格", value: "2mm 精细笔尖（官方详情标示）" },
    { label: "使用长度", value: "笔芯旋出建议不超过 1.5mm" },
    {
      label: "主要成分",
      value: "官方可见主图及包装信息未列示完整成分表，具体成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "眼周基础妆容完成后，旋出适量笔芯描绘内眼线或外眼线；用后闭紧笔盖",
    },
    {
      label: "保存方法",
      value: "避免高温、寒冷或阳光直射处存放；使用后闭紧笔盖，避免跌落及笔芯干涸",
    },
    { label: "卸妆建议", value: "官方详情建议搭配雅姿洁面卸妆液卸除眼线笔" },
    { label: "官方定价", value: "¥150.00" },
  ],
  usage:
    "建议在眼周基础妆容完成后使用。旋出不超过 1.5mm 笔芯，描绘内眼线时沿睫毛根部均匀填色，描绘外眼线时顺着眼皮弧度拉长眼尾。画线前可用散粉轻扫眼周，画好后可再用散粉定妆；使用后请闭紧笔盖。",
  storage:
    "避免在高温、寒冷或阳光直射处存放，使用后务必闭紧笔盖。避免碰撞和跌落，妥善存放；笔芯旋出不宜超过 1.5mm，以免断裂。",
  warning:
    "仅限眼部彩妆用途，避免接触眼球。使用前请检查皮肤是否异常，不在疤痕、肿痛、湿疹等异常部位使用；如出现发红、肿胀、瘙痒、刺激等不适，请暂停使用并咨询医生。请置于儿童不易触及处，卸妆时避免产品入眼。",
  suitableFor: "有眼线描画需求，希望使用自然黑色调精细笔尖眼线笔的人群。",
  notSuitableFor:
    "使用部位有疤痕、肿痛、湿疹等异常情况时请勿使用；出现刺激或其他不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-42115-natural-black",
      name: "自然黑 / 0.1g",
      subtitle: "精细笔尖 · 防水防汗",
      priceCny: 150,
      netContentText: "0.1g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42115",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42396_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42396";

export const amwayProduct42396: AmwayProduct = {
  key: "amway-product-42396",
  skuCode: "42396",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿X左点砭石按摩仪",
  shortName: "雅姿砭石按摩仪",
  subtitle: "红光温感，砭石轻养护",
  description:
    "以厚切红砭与圆润弧面为核心，机身提供红光与温感调节。官方展示可搭配雅姿超萃菁纯精华油，用于面部、头部及身体轻刮按摩。",
  priceCny: 308,
  officialPriceCny: 308,
  salesText: "已售 42",
  collectionCount: 34,
  badges: ["厚切红砭", "光热SPA", "多档温感"],
  galleryMode: "poster",
  theme: {
    forest: "#743726",
    forestDeep: "#4e211b",
    green: "#ad664d",
    greenSoft: "#f6e6df",
    heroBg: "#fcf6f2",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42396_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_42396_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42396_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42396_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "红光与温感，融入日常轻按摩",
    description:
      "暖红色机身搭配圆润砭石面，官方图文展示红光、温感及振动调节；按摩步骤与搭配用品可结合产品资料了解。",
  },
  highlights: [
    {
      icon: "heart",
      title: "厚切红砭材质",
      description:
        "官方图文称其为超大厚切红砭，采用圆润弧面设计，可贴合身体多处线条进行轻刮按摩；具体尺寸以包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "红光与温感组合",
      description:
        "官方图示为 8 颗红光组件，并设有 3 档温感；标示范围为 40°C–45°C、45°C–50°C、50°C–55°C。",
    },
    {
      icon: "shield",
      title: "使用前先充电",
      description:
        "使用 5V 普通充电器充电，不使用快充充电器。充电过程中机器无法开机，电量指示图标不再闪动表示充电完成。",
    },
  ],
  story: {
    kicker: "MASSAGE RITUAL",
    title: "沿着面部线条，慢慢轻刮",
    description:
      "官方展示从下巴至耳后，再至面中、眉头、眉心，逐步完成面部轻刮；每一步可按建议重复 3–5 次。",
    note: "砭石按摩仪用于日常轻刮按摩，不能代替药品或医疗器械。精油属于官方展示的搭配用品，是否包含在配件或套装中，请以下单页面及到货包装清单为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装与使用说明以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质与调节设置",
    unit: "关键信息",
    note: "信息整理自官方产品图；尺寸、材质细节、温度表现及配件清单以实物标示与说明书为准。",
    items: [
      { label: "主体材质", value: "厚切红砭", note: "官方称超大厚切红砭，尺寸以包装标示为准" },
      { label: "温感设置", value: "3 档", note: "40°C–45°C、45°C–50°C、50°C–55°C" },
      { label: "红光组件", value: "8 颗", note: "官方图文未标示波长" },
      { label: "振动调节", value: "3 档", note: "身体推刮、浅层放松、按摩经络" },
      { label: "充电要求", value: "5V 普通充电", note: "不使用 20W、66W 等快充充电器" },
      { label: "使用前提示", value: "先充电", note: "充电时无法开机，图标不再闪动表示电量充足" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用前请确认充电要求、适用人群、配件内容及说明书中的操作提示。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存与维护",
    warningTitle: "谁不适合",
  },
  closing: {
    kicker: "A GENTLE EVERYDAY RITUAL",
    title: "把轻刮按摩，放进日常护理。",
    description: "先确认使用说明与配件内容，再按官方展示的步骤开始，让每次按摩都有清晰依据。",
  },
  specs: [
    { label: "商品编号", value: "42396" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿X左点砭石按摩仪" },
    { label: "净含量", value: "净含量不适用（按摩仪 1 件）" },
    { label: "产品类型", value: "砭石按摩仪" },
    {
      label: "配件与套装内容",
      value: "按摩仪 1 件；具体配件、包装清单及套装内容以到货实物标示为准。精油为官方展示的搭配用品，不据此认定包含。",
    },
    {
      label: "主体材质",
      value: "砭石（官方称厚切红砭）；尺寸、等级与完整材质以包装标示为准",
    },
    {
      label: "温度设置",
      value: "3 档：40°C–45°C、45°C–50°C、50°C–55°C（以产品实际与说明书为准）",
    },
    { label: "红光与振动", value: "官方图文称红光组件 8 颗，未标示波长；振动 3 档" },
    {
      label: "使用方法",
      value: "面部、头部、肩颈及四肢轻刮按摩；官方步骤建议每步重复 3–5 次",
    },
    {
      label: "充电要求",
      value: "仅使用 5V 普通充电器；不使用 20W、66W 等快充充电器；充电时机器无法开机",
    },
    {
      label: "保存方法",
      value: "保存环境、清洁及维护方式以说明书与包装标示为准",
    },
    { label: "官方定价", value: "¥308.00" },
  ],
  usage:
    "先充电，充电仅使用 5V 普通充电器，不使用 20W、66W 等快充充电器；充电时机器无法开机，电量指示图标不再闪动表示充电完成。可在面部、头部、肩颈及四肢轻刮。官方步骤为：从下巴至耳后，再向下轻刮；从面中至太阳穴轻刮；从眉头顺眉骨至太阳穴轻刮；从眉心至发际线向上轻刮；点按 3 个穴位，每个步骤可重复 3–5 次。完整操作与强度请以说明书为准。",
  storage: "具体保存环境、清洁及维护方式以说明书与包装标示为准。",
  warning:
    "本品不能代替药品或医疗器械使用。以下人群不建议使用：出血性疾病或凝血功能障碍者；恶性肿瘤病灶区域及相关经络区域；严重心脑血管疾病急性期；体内装有金属植入物或电子设备的区域。体内有金属植入物或电子设备者，使用前务必咨询医生。具体禁用及注意事项以包装与说明书为准。",
  suitableFor: "希望使用砭石进行日常轻刮按摩，且不属于官方提示的不建议使用人群。",
  notSuitableFor:
    "出血性疾病或凝血功能障碍者、恶性肿瘤病灶区域及相关经络区域、严重心脑血管疾病急性期，以及体内装有金属植入物或电子设备的区域不建议使用；相关人群使用前请先咨询医生。",
  skus: [
    {
      id: "amway-product-42396-device",
      name: "按摩仪 1 件",
      subtitle: "厚切红砭 · 红光温感 · 配件以实物为准",
      priceCny: 308,
      netContentText: "净含量不适用（按摩仪 1 件）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42396",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

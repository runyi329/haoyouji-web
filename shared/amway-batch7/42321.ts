import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42321_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42321";

export const amwaySleepCapsules42321: AmwayProduct = {
  key: "amway-sleep-capsules-42321",
  skuCode: "42321",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "改善睡眠",
  name: "纽崔莱健康睡眠胶囊",
  shortName: "健康睡眠胶囊",
  subtitle: "植物褪黑素，睡前 1 粒",
  description:
    "以番茄提取物和纽崔莱农场洋甘菊组成植萃配方，每粒含 3mg 植物褪黑素、18mg 番茄提取物与 11.5mg 洋甘菊提取物，装于植物硬胶囊中。睡前 1 粒，定位为短期、偶尔使用，不建议作为长期每日补充的产品。",
  priceCny: 198,
  officialPriceCny: 198,
  salesText: "已售 3.8 万",
  collectionCount: 636,
  badges: ["植物褪黑素", "每粒 3mg", "美国 NSF 认证"],
  galleryMode: "poster",
  theme: {
    forest: "#22344f",
    forestDeep: "#152338",
    green: "#9a7444",
    greenSoft: "#f1ece2",
    heroBg: "#f7f4ee",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42321_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42321_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42321_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42321_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "一粒胶囊，两种植物",
    description:
      "番茄提取物提供 3mg 植物褪黑素，洋甘菊来自纽崔莱自有农场；睡前 1 粒，为夜晚留一点从容。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "每粒 3mg 植物褪黑素",
      description:
        "番茄提取物每粒 18mg，其中含 3mg 植物褪黑素；官方页面称其有助于睡眠节律。",
    },
    {
      icon: "flask",
      title: "纽崔莱农场洋甘菊",
      description:
        "每粒含 11.5mg 洋甘菊提取物（母菊，花），原料来自纽崔莱自有农场，官方说明不含农药等化学药剂。",
    },
    {
      icon: "shield",
      title: "美国 NSF 认证",
      description:
        "产品通过美国 NSF 营养膳食补充剂质量与安全认证；无麸质、不含乳制品与大豆、非转基因、纯素友好。",
    },
  ],
  story: {
    kicker: "NIGHT ROUTINE",
    title: "睡前那一粒，给夜晚一个信号",
    description:
      "把卧室的灯调暗，手机放到够不着的地方，温水泡个脚；睡前 1 粒，然后关灯躺下。",
    note: "健康睡眠胶囊把两种植物放进一粒胶囊：番茄提取物带来 3mg 植物褪黑素，纽崔莱农场洋甘菊带来 11.5mg 提取物。它面向短期、偶尔的睡眠节律调整，不是长期每日补充的方案；若长期睡不好，先咨询专业人士更稳妥。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "每粒成分与用量",
    unit: "每粒含量",
    note: "数据整理自官方营养成分表与包装英文标签；每日参考摄入量尚未建立，具体以包装标示为准。",
    items: [
      { label: "植物褪黑素", value: "3mg", note: "来自番茄提取物" },
      { label: "番茄提取物", value: "18mg", note: "每粒含量（番茄，水果）" },
      { label: "洋甘菊提取物", value: "11.5mg", note: "每粒含量（母菊，花）" },
      { label: "总碳水", value: "<1g", note: "每粒，低于每日参考摄入量 1%" },
      { label: "每日用量", value: "1 粒", note: "睡前食用" },
      { label: "每瓶粒数", value: "30 粒", note: "每瓶 30 份" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款安利海外购的普通食品：食用方法、保存方式与不适宜人群，下单前请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A QUIETER NIGHT",
    title: "把夜晚，过得慢一点。",
    description: "睡前 1 粒，调暗灯光，放下手机，让身体自己找到节奏。",
  },
  specs: [
    { label: "商品编号", value: "42321" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱健康睡眠胶囊" },
    { label: "净含量", value: "30 粒/瓶" },
    { label: "产品类型", value: "普通食品（植物硬胶囊）" },
    { label: "主要成分", value: "番茄提取物、洋甘菊提取物" },
    {
      label: "其他成分",
      value:
        "有机木薯麦芽糊精、有机普鲁兰多糖、阿拉伯胶、木薯糊精、麦芽糊精、海藻酸钠",
    },
    {
      label: "每粒含量",
      value: "植物褪黑素 3mg（番茄提取物 18mg）、洋甘菊提取物 11.5mg",
    },
    { label: "食用方法", value: "睡前 1 粒" },
    {
      label: "保存方法",
      value: "储存于阴凉干燥处，置于儿童触及不到的地方",
    },
    { label: "不适宜人群", value: "未成年人、孕妇及哺乳期女性" },
    { label: "产地", value: "美国" },
    { label: "官方定价", value: "¥198.00" },
  ],
  usage:
    "睡前食用，每次 1 粒。请勿在驾驶或操作机械前食用，请勿与酒精同服。本品仅限短期、偶尔使用，不建议作为长期每日使用的产品。",
  storage:
    "储存于阴凉干燥处，请置于儿童触及不到的地方。",
  warning:
    "本品为普通食品，不具备保健功能或疾病预防、治疗作用。仅供成人使用；不建议孕妇或哺乳期女性使用。褪黑素可能引起嗜睡，若感到昏沉，请勿驾驶或操作机械；请勿与酒精同服。仅限短期偶尔使用，若长期存在睡眠困难、患有疾病或需连续使用超过 3 个月，请咨询专业人士。",
  suitableFor:
    "有睡眠健康困扰、需要短期偶尔补充的成年人。",
  notSuitableFor:
    "未成年人、孕妇及哺乳期女性不宜食用。长期存在睡眠困难、患有疾病或需连续使用超过 3 个月者，请先咨询专业人士。",
  skus: [
    {
      id: "amway-sleep-capsules-42321-30",
      name: "30 粒/瓶",
      subtitle: "植物硬胶囊 · 睡前 1 粒",
      priceCny: 198,
      netContentText: "30 粒/瓶",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42321",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40469_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40469";

export const amwayProduct40469: AmwayProduct = {
  key: "amway-product-40469",
  skuCode: "40469",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿紧致面膜",
  shortName: "雅姿紧致面膜",
  subtitle: "温感发热，7 分钟紧塑轮廓",
  description:
    "以甘油等保湿成分为基底，上脸后产生温感，半透明蜜状凝胶在按摩中转为丰润脂质乳液，配方含石榴（PUNICA GRANATUM）果提取物与石榴甾醇类。洁面后薄涂全脸、避开眼周与唇部，向上按摩 1–2 分钟，停留约 7 分钟后用温水洗净，可每天使用。",
  priceCny: 285,
  officialPriceCny: 285,
  salesText: "已售 1,948",
  collectionCount: 2304,
  badges: ["温感紧塑", "提拉轮廓", "紧致柔滑"],
  galleryMode: "poster",
  theme: {
    forest: "#7a1c2b",
    forestDeep: "#4a1019",
    green: "#b7364a",
    greenSoft: "#f7e3e5",
    heroBg: "#fdf4f3",
  },
  galleryImages: Array.from(
    { length: 12 },
    (_, index) => `${AMWAY_40469_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_40469_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40469_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40469_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一罐温热，七分钟紧塑",
    description:
      "官方把温感、提拉与柔滑放在同一罐面膜里：涂上后慢慢发热，配合向上的按摩手法，七分钟后洗去。",
  },
  highlights: [
    {
      icon: "flask",
      title: "温感来自甘油",
      description:
        "官方注释说明，上脸后的温感指成分表中的甘油及其放热反应；涂抹后慢慢发热，是这罐面膜最直接的体感。",
    },
    {
      icon: "sparkles",
      title: "凝胶转为乳液",
      description:
        "红色凝胶初触为半透明蜜状，按摩中转为丰润脂质乳液；官方称其帮助提拉紧致、上扬轮廓。",
    },
    {
      icon: "leaf",
      title: "红石榴植萃",
      description:
        "官方称其为纽崔莱红石榴植萃，注释指向成分表中的石榴（PUNICA GRANATUM）果提取物；配方中另含石榴甾醇类。",
    },
  ],
  story: {
    kicker: "SEVEN MINUTES",
    title: "七分钟，给自己一罐温热",
    description:
      "洁面、擦干，取一小勺红色凝胶薄薄推开；指腹从下颌往太阳穴慢慢提拉，脸上渐渐暖起来，等七分钟，再用温水洗掉。",
    note: "紧致面膜把温感与按摩放在一起：甘油带来的温热让敷面膜的七分钟更容易被感知，向上的手法配合凝胶转乳液的质地，是官方建议的使用方式。官方建议单次停留约 7 分钟，可每天使用；实际效果因人而异。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "规格、质地与用法",
    unit: "关键信息",
    note: "整理自官方详情页与包装标示；成分、含量与包装版本以实物为准。",
    items: [
      { label: "净含量", value: "125g/罐", note: "官方规格 125g/罐" },
      {
        label: "温感来源",
        value: "甘油",
        note: "官方注释：温感指成分表中的甘油及其放热反应",
      },
      {
        label: "核心植萃",
        value: "石榴果提取物",
        note: "官方称纽崔莱红石榴植萃；配方另含石榴甾醇类",
      },
      {
        label: "质地",
        value: "凝胶转乳液",
        note: "半透明蜜状凝胶，按摩后转为丰润脂质乳液",
      },
      {
        label: "建议停留",
        value: "约 7 分钟",
        note: "按摩 1–2 分钟，停留 7 分钟后用温水洗净",
      },
      {
        label: "第三方评估",
        value: "90% / 89% / 85%",
        note: "110 位 21–50 岁受访者参与 14 天体验、至少使用 3 次，分别认同肌肤更有活力、焕然一新、更紧致；实际效果因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "温感面膜的敷法、保存与注意，下单前先看一遍。",
    usageTitle: "怎么敷",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "SEVEN MINUTE RITUAL",
    title: "把七分钟，留给自己。",
    description:
      "洁面、薄涂、向上按摩，等一罐面膜慢慢发热，再用温水洗去。",
  },
  specs: [
    { label: "商品编号", value: "40469" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿紧致面膜" },
    { label: "净含量", value: "125g/罐" },
    { label: "产品类型", value: "面膜（涂抹后以温水洗净）" },
    {
      label: "主要成分",
      value:
        "甘油、双甘油、聚甘油-10 硬脂酸酯、聚乙二醇-8、石榴（PUNICA GRANATUM）甾醇类、石榴（PUNICA GRANATUM）果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "洁面后取适量薄涂全脸，避开眼周与唇部，向上轻柔按摩 1–2 分钟，停留约 7 分钟后用温水洗净",
    },
    {
      label: "使用频率",
      value: "可每天使用；熬夜急救或密集护理时可每天涂敷，之后按肌肤状态调整",
    },
    { label: "保存方法", value: "使用后保持瓶盖封闭，贮存于干燥处" },
    {
      label: "香调",
      value: "前调红色水果、柑橘；中调绿色花香；尾调浅色木质",
    },
    { label: "官方定价", value: "¥285.00" },
  ],
  usage:
    "洁面后用布巾吸干水分，取适量产品薄涂整个面部，避开眼周与唇部区域；用指腹向上轻柔按摩 1–2 分钟，停留约 7 分钟，再以温水冲洗干净，随后继续日常护肤流程。可每天使用，熬夜后或需要密集护理时也可每天涂敷。",
  storage:
    "使用后请保持瓶盖封闭，贮存于干燥处。",
  warning:
    "仅限外用，避免直接接触眼睛，涂抹时避开眼周与唇部；如有不适，请暂停使用。请置于儿童不易触及处。敏感肌人群使用前，建议先在耳后试用并观察后续反应。",
  suitableFor:
    "官方说明适合各种肤质，男女均可使用；关注轮廓松弛、肌肤干燥与细纹的日常护肤人群，也可与雅姿其他护肤品搭配。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；敏感肌建议先在耳后试用。",
  skus: [
    {
      id: "amway-product-40469-125g",
      name: "125g/罐",
      subtitle: "紧致小红罐 · 温感凝胶",
      priceCny: 285,
      netContentText: "125g/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40469",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

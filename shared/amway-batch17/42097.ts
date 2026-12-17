import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42097_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42097";

export const amwayProduct42097: AmwayProduct = {
  key: "amway-product-42097",
  skuCode: "42097",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "工具",
  name: "雅姿小熨斗滚珠按摩仪",
  shortName: "雅姿小熨斗滚珠按摩仪",
  subtitle: "玉石滚珠，贴合面部轮廓",
  description:
    "按摩头采用玉石滚珠，手柄为白色ABS材质，搭配小熨斗造型与金色底托。适合日常面部按摩，也可在敷面膜的等待间隙配合轻柔提拉动作使用。",
  priceCny: 98,
  officialPriceCny: 98,
  salesText: "已售 102",
  collectionCount: 265,
  badges: ["玉石滚珠", "小熨斗造型", "360°按摩"],
  galleryMode: "poster",
  theme: {
    forest: "#81544d",
    forestDeep: "#59372f",
    green: "#b08b77",
    greenSoft: "#f1e5dd",
    heroBg: "#faf5f1",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42097_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42097_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42097_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42097_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "玉石滚珠，搭配贴合手部的造型",
    description:
      "官方图强调精密滚珠构造与人体工学设计；在日常护肤中，留一段轻柔按摩时间。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "玉石滚珠，多点联动按揉",
      description:
        "官方详情图标注精密滚珠构造、360°多方位按摩与多点联动按揉。天然玉石滚珠可能存在色泽与纹理差异。",
    },
    {
      icon: "heart",
      title: "小熨斗造型，握持顺手",
      description:
        "人体工学设计贴合手部自然曲线，官方标注尺寸小巧、握持省力，操作流畅自如。",
    },
    {
      icon: "leaf",
      title: "日常护理与敷膜时刻",
      description:
        "官方展示围绕眼周打圈、轻按面中肌肤向上提拉，以及画圈轻按咬肌及唇周；也可在敷面膜等待间隙配合提拉按摩。",
    },
  ],
  story: {
    kicker: "ARTISTRY DAILY MASSAGE",
    title: "在护肤时刻，留一段轻柔按揉",
    description:
      "围绕眼周、面中、咬肌及唇周，按个人舒适度轻柔操作。敷面膜的等待间隙，也可以配合提拉按摩。",
    note: "小熨斗造型搭配玉石滚珠，官方展示日常焕活与敷膜护理两类场景。让面部按摩成为护肤流程中的一步，具体手法与使用时长以包装标示及产品说明为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、尺寸与养护要点",
    unit: "官方产品参数",
    note: "产品尺寸为官方图标注的手工测量值，存在少许误差；天然玉石可能存在色泽、纹理及内部结构差异。",
    items: [
      {
        label: "产品材质",
        value: "手柄ABS、玉石滚珠",
        note: "按摩头选用天然玉石材质的滚珠",
      },
      {
        label: "产品颜色",
        value: "手柄白色、粉色滚珠",
        note: "具体外观以实际产品及包装标示为准",
      },
      {
        label: "底托规格",
        value: "6.3 × 4.2 × 3.85cm",
        note: "官方产品参数标注，手工测量存在少许误差",
      },
      {
        label: "滚珠主体规格",
        value: "5.9 × 3.8 × 5.7cm",
        note: "官方产品参数标注，手工测量存在少许误差",
      },
      {
        label: "按摩构造",
        value: "精密滚珠构造",
        note: "官方详情图标注360°多方位按摩、多点联动按揉",
      },
      {
        label: "清洁养护",
        value: "清水冲洗滚珠，软布擦干",
        note: "避免长时间浸泡或暴晒",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本页按官方零售价展示，不包含换购活动信息；使用手法、清洁保养与注意事项，请以包装及产品说明为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与存放",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A GENTLE MOMENT",
    title: "在护肤时刻，留一段轻柔按揉。",
    description:
      "玉石滚珠与小熨斗造型，为日常护肤留出一段轻柔按摩时间。",
  },
  specs: [
    { label: "商品编号", value: "42097" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿小熨斗滚珠按摩仪" },
    {
      label: "净含量",
      value: "1件（官方页面未提供净含量字段，具体以包装标示为准）",
    },
    { label: "产品类型", value: "面部按摩工具（滚珠按摩仪）" },
    { label: "产品材质", value: "手柄ABS、玉石滚珠" },
    { label: "产品颜色", value: "手柄白色、粉色滚珠" },
    { label: "底托规格", value: "6.3 × 4.2 × 3.85cm（手工测量，存在少许误差）" },
    { label: "滚珠主体规格", value: "5.9 × 3.8 × 5.7cm（手工测量，存在少许误差）" },
    { label: "按摩构造", value: "精密滚珠构造，官方标注360°多方位按摩、多点联动按揉" },
    { label: "握持设计", value: "人体工学设计，贴合手部自然曲线；尺寸小巧、握持省力" },
    {
      label: "使用方法",
      value: "围绕眼周打圈；轻按面中肌肤向上提拉；画圈轻按咬肌及唇周。也可在敷面膜等待间隙配合提拉按摩，具体以包装标示及产品说明为准",
    },
    {
      label: "保存方法",
      value: "使用后可用清水冲洗滚珠部分，并用软布擦干；避免长时间浸泡或暴晒，存放于干燥处",
    },
    { label: "官方定价", value: "¥98.00" },
  ],
  usage:
    "日常使用时，围绕眼周打圈，轻按面中肌肤并向上提拉，或画圈轻按咬肌及唇周；官方展示也可在敷面膜等待间隙配合提拉按摩。请按个人舒适度轻柔操作，具体手法及使用时长以包装标示与产品说明为准。",
  storage:
    "使用后可用清水冲洗滚珠部分，并用软布擦干。避免长时间浸泡或暴晒，保持卫生与使用寿命；存放于干燥处，具体清洁及保存要求以包装标示与产品说明为准。",
  warning:
    "请轻柔操作，避免长时间浸泡或暴晒。官方资料未提供详细使用禁忌及不适宜人群，使用前请确认自身情况；如有不适，请停止使用。具体注意事项以包装标示与实际产品说明为准。",
  suitableFor:
    "希望在日常护肤流程中加入面部按摩，或在敷面膜等待间隙配合提拉按摩的人群。",
  notSuitableFor:
    "官方资料未提供详细不适宜人群。具体使用禁忌请以包装标示与实际产品说明为准；如有不适，请停止使用。",
  skus: [
    {
      id: "amway-product-42097-main",
      name: "雅姿小熨斗滚珠按摩仪 · 1件",
      subtitle: "玉石滚珠 · 小熨斗造型",
      priceCny: 98,
      netContentText: "1件（官方页面未提供净含量字段，具体以包装标示为准）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42097",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

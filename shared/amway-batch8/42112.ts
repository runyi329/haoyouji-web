import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42112_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42112";

export const amwayProduct42112: AmwayProduct = {
  key: "amway-product-42112",
  skuCode: "42112",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿琉光冰肌勺",
  shortName: "琉光冰肌勺",
  subtitle: "冷藏冰敷，三区提拉",
  description:
    "以高硼硅玻璃为勺体，内部封装冰肌精华液，辅料为流沙珠光粉，手柄包覆硅胶；蝶翼造型带 V 形边、凹凸面与贴合面三处细节，S 流线手柄贴合手部弧度。使用前 30 分钟放入冰箱冷藏，护肤后沿上庭、中庭、下庭三个区域做冰敷与提拉按摩。",
  priceCny: 168,
  officialPriceCny: 168,
  salesText: "已售 1",
  collectionCount: 12,
  badges: ["高硼硅玻璃", "冰肌精华液", "三区提拉"],
  galleryMode: "poster",
  theme: {
    forest: "#6c3b40",
    forestDeep: "#47252a",
    green: "#c28b7b",
    greenSoft: "#f9e9e3",
    heroBg: "#fdf7f3",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42112_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_42112_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42112_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42112_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一件工具，三种着力点",
    description:
      "玻璃勺体冷藏后带凉感，蝶翼造型把轮廓提拉、面部按压与冰敷贴合放在同一支勺子上。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "高硼硅玻璃，内蕴琉光液体",
      description:
        "勺体为高硼硅玻璃，内部封装冰肌精华液，辅料为流沙珠光粉，冷藏后触感清凉；液体的具体成分以包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "蝶翼造型，三处细节",
      description:
        "V 形边沿轮廓线提拉，凹凸面贴合面部做按压，蝶身弧面用于冰敷；S 流线手柄包覆硅胶，握持省力。",
    },
    {
      icon: "heart",
      title: "上庭、中庭、下庭三区手法",
      description:
        "额部向两侧平推舒展，眼下与面中向太阳穴提拉，嘴角与下颚向耳后提拉并顺延至颈部，每步重复 3–5 次。",
    },
  ],
  story: {
    kicker: "EVENING RITUAL",
    title: "护肤之后，给脸一点凉意",
    description:
      "洁面、精华、面霜按顺序抹好，从冰箱取出冰肌勺，指尖捏住硅胶手柄，先从额头中间向两侧推开，再沿颧骨下方往上提，最后顺着下颌推到耳后。勺体慢慢回温，脸上的凉意也一点点散开。",
    note: "琉光冰肌勺把冰敷和提拉放在同一件工具上：高硼硅玻璃勺体冷藏后带凉感，蝶翼造型的 V 形边、凹凸面与贴合面分别对应轮廓、按压与冰敷；配合官方三步手法，护肤后的按摩更有着力点。它本身不含护肤品，搭配雅姿三维御时系列使用更贴近官方演示。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质与使用参数",
    unit: "官方参数",
    note: "参数整理自官方详情长图与包装标示；未标注项以包装标示为准。",
    items: [
      { label: "勺体材质", value: "高硼硅玻璃", note: "产品主体" },
      {
        label: "内置液体",
        value: "冰肌精华液",
        note: "辅料为流沙珠光粉",
      },
      { label: "手柄", value: "硅胶", note: "S 流线造型，握持舒适" },
      {
        label: "规格",
        value: "宽 5.5cm × 长约 15.5cm",
        note: "包装标示，单支尺寸",
      },
      {
        label: "使用方式",
        value: "面部冰敷与提拉按摩",
        note: "使用前 30 分钟放入冰箱冷藏",
      },
      {
        label: "使用频率",
        value: "隔日 1 次或每日 1 次",
        note: "敏感肌及初用者隔日，正常肌肤每日",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一件美容按摩工具，不是护肤品：怎么用、怎么清洁、哪些情况要停用，下单前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与存放",
    warningTitle: "要注意什么",
  },
  closing: {
    kicker: "COOL & LIFTED",
    title: "把冰敷，做成每天的一小段。",
    description: "冷藏 30 分钟，三步手法，每步三五次，护肤的最后一步有了着力点。",
  },
  specs: [
    { label: "商品编号", value: "42112" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿琉光冰肌勺" },
    { label: "产品型号", value: "341650CH" },
    { label: "净含量", value: "1 件（礼盒装）" },
    { label: "产品类型", value: "面部冰敷与提拉按摩工具（美容勺）" },
    {
      label: "材质",
      value:
        "主体：高硼硅玻璃；液体：冰肌精华液；辅料：流沙珠光粉；手柄：硅胶",
    },
    {
      label: "规格尺寸",
      value: "宽 5.5cm × 长约 15.5cm（单支，包装标示）",
    },
    { label: "产品执行标准", value: "Q/SSMY 2-2023" },
    { label: "保质期", value: "三年（生产日期见包装）" },
    {
      label: "使用方法",
      value:
        "使用前 30 分钟放入冰箱冷藏；护肤后以 V 形边、凹凸面与蝶身做冰敷及提拉按摩，按上庭、中庭、下庭三区各重复 3–5 次",
    },
    {
      label: "保存方法",
      value:
        "使用后即时清洁，单独存放防碰撞，置于阴凉干燥处；勿暴晒，勿长时间置于冷藏室或冷冻柜",
    },
    { label: "包装", value: "ARTISTRY 礼盒" },
    { label: "官方定价", value: "¥168.00" },
  ],
  usage:
    "使用前将冰肌勺放入冰箱冷藏室 30 分钟（若置于冷冻室，时长不超过 10 分钟）。护肤后按官方三步手法使用：额部从眉骨上方、额中向发际线两侧平推舒展；眼下与面中向太阳穴提拉；嘴角向太阳穴、下颚向耳后提拉并顺延至颈部，由内至外打圈，每步重复 3–5 次。敏感肌及初用者建议隔日 1 次，正常肌肤可每日 1 次。",
  storage:
    "使用后即时清洁并擦干，单独存放以防碰撞，置于阴凉干燥处；请勿暴晒或长时间置于冷藏室、冷冻柜中。官方页面未标注专用清洁剂，具体清洁方式以包装标示为准。",
  warning:
    "本品含玻璃部件，属易碎品，搬运及使用时请轻拿轻放，避免碰撞、跌落或重压；如遇破损，请佩戴手套清理玻璃碎渣与液体，以免伤及双手。请勿用力拉扯球头与手柄的连接处。使用过程中建议温和升温或冷藏，切勿骤冷骤热；冷藏室不超过 30 分钟，冷冻室不超过 10 分钟，以免勺体破裂。不使用时请放在儿童不直接接触的地方。面部有破损、红肿或明显不适时请暂停使用，使用中如有不适请停止。",
  suitableFor:
    "希望在护肤后加入冰敷与提拉按摩步骤的人群；敏感肌与初用者可先从隔日 1 次开始，正常肌肤可每日 1 次。搭配雅姿三维御时系列护肤品使用更贴近官方演示。",
  notSuitableFor:
    "面部有伤口、破损、红肿或明显不适者暂不建议使用；对玻璃、硅胶接触不适或对温度变化敏感者慎用；儿童不宜单独使用。",
  skus: [
    {
      id: "amway-product-42112",
      name: "雅姿琉光冰肌勺 1 件",
      subtitle: "高硼硅玻璃 · 冷藏冰敷",
      priceCny: 168,
      netContentText: "1 件（礼盒装）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42112",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

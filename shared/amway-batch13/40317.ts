import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40317_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40317";

export const amwayProduct40317: AmwayProduct = {
  key: "amway-product-40317",
  skuCode: "40317",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "雅姿®细致修护精华乳",
  shortName: "细致修护精华",
  subtitle: "多重植萃，细致修护毛孔",
  description:
    "以兵豆果提取物、三重光学粒子系统与爪哇茶叶及花提取物为核心，组成毛孔护理配方。白色乳液质地，官方资料描述为易推开、清爽不黏腻，适合日常早晚护肤。",
  priceCny: 536,
  officialPriceCny: 536,
  salesText: "已售 864",
  collectionCount: 3053,
  badges: ["多重植物精粹", "三重光学粒子", "白色乳液质地"],
  galleryMode: "poster",
  theme: {
    forest: "#244f5d",
    forestDeep: "#183c48",
    green: "#487b83",
    greenSoft: "#e7f2f3",
    heroBg: "#f3f8f8",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_40317_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40317_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40317_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40317_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "从肌底到表层，关注毛孔护理",
    description:
      "兵豆果、三重光学粒子系统与爪哇茶叶及花，分别对应官方资料中的肌底、表层修饰与控油方向。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "兵豆果提取物",
      description:
        "官方详情将兵豆果列为强韧肌底的成分；成分表指向兵豆果提取物。",
    },
    {
      icon: "sparkles",
      title: "三重光学粒子系统",
      description:
        "官方资料将其定位为表层修饰，并与改善毛孔瑕疵相关联；具体成分以包装标示为准。",
    },
    {
      icon: "droplets",
      title: "清爽乳液质地",
      description:
        "白色乳液质地，官方资料描述为易推开、吸收度高，使用后清爽不黏腻。",
    },
  ],
  story: {
    kicker: "DAILY SKIN REFINISHER",
    title: "把乳液护理，融入早晚日常",
    description:
      "白色乳液在指尖铺开，早晚护肤从全脸涂抹开始。按包装说明使用，让毛孔护理成为日常步骤的一部分。",
    note: "官方资料将兵豆果、光学粒子与爪哇茶列为重点配方，搭配清爽乳液质地，面向日常毛孔护理需求。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "官方产品资料",
    note: "配方与用法整理自官方详情长图及包装图；具体成分、含量与包装版本以实物标示为准。",
    items: [
      {
        label: "肌底成分",
        value: "兵豆果提取物",
        note: "官方资料列为强韧肌底方向",
      },
      {
        label: "表层修饰",
        value: "三重光学粒子系统",
        note: "官方资料将其与改善毛孔瑕疵相关联",
      },
      {
        label: "控油方向",
        value: "爪哇茶叶及花",
        note: "官方脚注指向肾茶（ORTHOSIPHON STAMINEUS）提取物",
      },
      {
        label: "产品质地",
        value: "白色乳液",
        note: "官方资料描述为易推开、清爽不黏腻",
      },
      { label: "净含量", value: "30mL", note: "来自官方产品规格与包装图" },
      {
        label: "每日用量",
        value: "2 泵",
        note: "早晚洁面后用于全脸，避开眼周",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "核对规格、成分来源、使用方法与外用提示。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A DAILY SKIN CARE STEP",
    title: "从早晚护肤，关注细致修护。",
    description: "按包装说明使用，配合日常护肤流程，关注肌肤的真实状态。",
  },
  specs: [
    { label: "商品编号", value: "40317" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®细致修护精华乳" },
    { label: "净含量", value: "30mL" },
    { label: "产品类型", value: "面部精华乳（日常护肤）" },
    {
      label: "核心成分",
      value: "兵豆果提取物、三重光学粒子系统、爪哇茶叶及花（肾茶）提取物；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "每日早晚洁面后，取2泵用量均匀涂抹于全脸，避开眼周；之后可按需叠加日常精华与面霜",
    },
    { label: "使用频次", value: "每日早晚各一次" },
    { label: "保存方法", value: "具体保存条件以包装标示为准" },
    { label: "产品执行的标准编号", value: "粤妆20160506" },
    { label: "执行标准编号", value: "Q/ALZG 108" },
    { label: "官方定价", value: "¥536.00" },
  ],
  usage:
    "每日早晚洁面后，取2泵用量均匀涂抹于全脸，避开眼周。之后可按需叠加日常精华与面霜；具体用法以包装标示为准。",
  storage: "具体保存条件以包装标示为准。",
  warning: "仅限外用，避免直接接触眼睛；如有不适，请停止使用。",
  suitableFor: "官方资料显示适合多数肤质，尤其油性肌肤及毛孔粗大肌肤。",
  notSuitableFor: "对本品成分过敏者慎用；肌肤出现不适时请停止使用。",
  skus: [
    {
      id: "amway-product-40317-30ml",
      name: "30mL 一件装",
      subtitle: "面部精华乳 · 日常护肤",
      priceCny: 536,
      netContentText: "30mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40317",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_28364_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/28364";

export const amwayProduct28364: AmwayProduct = {
  key: "amway-product-28364",
  skuCode: "28364",
  status: "preview",
  brand: "XS",
  brandEn: "XS",
  category: "运动营养",
  name: "XS 运动乳清蛋白棒布朗尼口味",
  shortName: "XS蛋白棒－布朗尼",
  subtitle: "布朗尼风味，30克独立包装，随身补充更方便",
  description:
    "XS运动乳清蛋白棒布朗尼口味，单盒7条，每条净含量30克。官方商品资料标示每条含蛋白质10.0克、能量473千焦（约113千卡），并标示低糖及0克反式脂肪酸。适合将独立包装作为日常饮食与运动安排中的便携选择；营养信息及食用建议以实物包装为准。",
  priceCny: 99,
  officialPriceCny: 99,
  salesText: "官网参考价 ¥99",
  collectionCount: 0,
  badges: ["布朗尼口味", "30克×7条", "每条蛋白质10克", "便携独立包装"],
  galleryMode: "product",
  theme: {
    forest: "#8e543b",
    forestDeep: "#583322",
    green: "#b97853",
    greenSoft: "#f8e9df",
    heroBg: "#f4dfd0",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_28364_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_28364_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_28364_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "XS运动营养",
    title: "布朗尼风味，随身带上一条",
    description:
      "每盒7条，每条30克。独立小包装便于携带；官方详情资料列出每条蛋白质10克及能量473千焦。",
  },
  highlights: [
    {
      icon: "package",
      title: "独立包装好携带",
      description:
        "一盒7条、每条30克，外出或运动时可按需携带。单条开封后请立即食用。",
    },
    {
      icon: "sparkles",
      title: "布朗尼风味",
      description:
        "包装标示布朗尼口味，适合作为日常便携食品选择；风味感受因人而异。",
    },
    {
      icon: "leaf",
      title: "每条蛋白质10克",
      description:
        "官方营养成分资料以每份30克为单位，标示蛋白质10.0克。具体营养信息以实物标签为准。",
    },
  ],
  story: {
    kicker: "随身补给",
    title: "忙碌间隙，也能轻松带着走",
    description:
      "单条小包装方便收进随身包，可按个人日常饮食和运动计划安排食用。布朗尼口味提供不同于粉剂的便携形式，无需冲调，撕开包装即可食用。",
    note:
      "本商品为XS运动乳清蛋白棒布朗尼口味，规格为30克×7条/盒。图片中的运动场景、人物与甜品仅作示意，不属于商品内容；请勿将食品作为替代均衡膳食或治疗用途。",
    captionLabel: "官方产品资料",
    captionNote:
      "商品名称、规格、食用方法与营养数据依据安利云购商品资料及可读包装详情图整理；实际信息请以到货包装标示为准。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "每份营养与包装信息",
    unit: "每份30克；每盒7份",
    note:
      "以下每份数据摘录自官方详情图所示营养成分表。产品资料同时标示低糖、约含33%蛋白质；相关描述及具体营养数值以实物包装为准。",
    items: [
      { label: "能量", value: "473千焦（约113千卡）", note: "每份30克" },
      { label: "蛋白质", value: "10.0克", note: "每份30克" },
      { label: "脂肪", value: "2.6克", note: "每份30克" },
      { label: "碳水化合物", value: "12.2克", note: "每份30克" },
      { label: "钠", value: "52毫克", note: "每份30克" },
      { label: "反式脂肪酸", value: "0克", note: "每份30克" },
      { label: "净含量", value: "30克×7条", note: "一盒7条独立包装" },
    ],
  },
  specs: [
    { label: "商品编号", value: "28364" },
    { label: "品牌", value: "XS" },
    { label: "产品名称", value: "XS运动乳清蛋白棒布朗尼口味" },
    { label: "产品类别", value: "运动营养食品－补充蛋白质类" },
    { label: "口味", value: "布朗尼口味" },
    { label: "规格", value: "净含量30克×7条/盒" },
    { label: "包装形式", value: "独立小包装，7条/盒" },
    {
      label: "配料",
      value:
        "浓缩乳清蛋白、麦芽糖醇液、甘油、浓缩牛奶蛋白、大豆脆片（大豆组织蛋白、木薯淀粉、碳酸钙）、可可粉、氢化植物油、杏仁、大豆分离蛋白、抗性糊精、低聚异麦芽糖、食用植物油、水、食品用香精、甜菊糖苷。完整配料及过敏原提示以包装标示为准。",
    },
    {
      label: "食用方法及食用量",
      value: "官方详情图标示每日两条；每包开封后请立即食用。请以实物包装上的最新标示为准。",
    },
    { label: "官方参考价格", value: "人民币99元/盒" },
  ],
  notice: {
    kicker: "食用前须知",
    title: "先了解规格、配料与食用方式",
    description:
      "本品为每盒7条的布朗尼口味乳清蛋白棒。食用前请阅读外包装的完整配料、营养成分及食用说明。",
    usageTitle: "怎么食用",
    storageTitle: "怎么保存",
    warningTitle: "需要留意什么",
  },
  closing: {
    kicker: "随身一条",
    title: "布朗尼风味，方便装进行程",
    description:
      "每盒7条独立包装，每条30克；官方营养资料标示每条含蛋白质10克。食用与营养信息以产品包装标示为准。",
  },
  usage:
    "官方详情图标示每日两条，每包30克；食用前撕开单条包装，开封后立即食用。请勿超过包装建议食用量，实际食用方法以到货产品标签为准。",
  storage:
    "详情图未能清晰确认具体储存条件，请按实物包装标示保存；避免包装破损或受潮，并留意保质期及贮存说明。",
  warning:
    "配料中含浓缩乳清蛋白、浓缩牛奶蛋白及大豆相关原料，并含杏仁；对相关原料敏感者请先核对包装完整配料及过敏原提示。详情图未提供可可靠读取的特别禁忌信息，其他注意事项以实物标签为准。如食用后感到不适，请停止食用并寻求专业意见。本品为普通食品，不用于疾病预防或治疗。",
  suitableFor:
    "希望选购便携式布朗尼口味蛋白棒、并根据个人饮食与运动安排选择食品的消费者。是否适合个人食用请结合自身情况及包装标示判断。",
  notSuitableFor:
    "官方商品资料未标示特定不适宜人群。配料中含乳制品、大豆及杏仁等原料，对这些原料不耐受或过敏者应先核对完整包装标签并谨慎选择。",
  skus: [
    {
      id: "amway-product-28364-30g-7",
      name: "30克×7条/盒",
      subtitle: "布朗尼口味运动乳清蛋白棒",
      priceCny: 99,
      netContentText: "30克×7条",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=28364",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

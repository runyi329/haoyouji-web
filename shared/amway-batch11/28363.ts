import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_28363_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/28363";

export const amwayProduct28363: AmwayProduct = {
  key: "amway-product-28363",
  skuCode: "28363",
  status: "preview",
  brand: "XS",
  brandEn: "XS",
  category: "运动营养",
  name: "XS 运动乳清蛋白棒 香草口味",
  shortName: "运动乳清蛋白棒·香草味",
  subtitle: "30克独立包装，香草口味；每盒7条",
  description:
    "XS运动乳清蛋白棒香草口味，独立包装，每条净含量30克，每盒7条。官方商品资料将其列为运动营养食品—补充蛋白质类；详情页展示每份蛋白质10.0克、能量474千焦，并标注每日两条、每包开封后立即食用。",
  priceCny: 99,
  officialPriceCny: 99,
  salesText: "官网参考价 ¥99",
  collectionCount: 0,
  badges: ["香草口味", "30克×7条", "每份蛋白质10.0克", "独立包装"],
  galleryMode: "product",
  theme: {
    forest: "#5A4C91",
    forestDeep: "#382D6D",
    green: "#8874C7",
    greenSoft: "#F0EAFE",
    heroBg: "#F5F0FF",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_28363_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_28363_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_28363_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "XS 运动营养",
    title: "香草口味，独立一条随身带",
    description:
      "白色单条包装搭配淡紫色XS图案与黄色点缀。每盒7条，每条30克；官方资料列有每份营养成分及建议食用量。",
  },
  highlights: [
    {
      icon: "package",
      title: "单条独立包装",
      description:
        "一盒7条，每条净含量30克，便于分次携带。开封后按官方标示立即食用。",
    },
    {
      icon: "flask",
      title: "每份蛋白质10.0克",
      description:
        "官方营养成分表按每份30克标注蛋白质10.0克、能量474千焦；实际摄入量以食用份量为准。",
    },
    {
      icon: "sparkles",
      title: "香草口味",
      description:
        "商品名称及包装标示为香草口味。详情图呈现为方便携带的即食蛋白棒，不需冲调。",
    },
    {
      icon: "heart",
      title: "营养信息清晰",
      description:
        "官方资料列出脂肪、碳水化合物、钠及反式脂肪酸数据，可对照自身饮食需要查看包装营养标签。",
    },
  ],
  story: {
    kicker: "便携补充",
    title: "运动与日常间，带上一条香草蛋白棒",
    description:
      "这款XS香草味乳清蛋白棒为独立小包装即食食品。运动后、外出或工作间隙，可按包装建议取用；无需加水冲调，拆开包装即可食用。",
    note:
      "本商品为香草口味单盒，内含7条，每条30克；不含图片中的饮品、餐点或其他配搭商品。详情图中的场景文字仅为官方商品介绍，不构成体型改变、训练效果或健康结果承诺。",
    captionLabel: "商品资料",
    captionNote:
      "品名、规格及食用方法依据安利云购商品资料与详情图整理；营养数值为官方图示每份30克数据，原料、营养标签及实际包装以到货实物标示为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份30克营养成分",
    unit: "每份 30克",
    note:
      "以下数值抄录自该商品官方详情图每份30克营养成分表。每盒共7份；不同实际食用量对应的摄入量不同，请以包装标签为准。",
    items: [
      { label: "能量", value: "474千焦", note: "每份30克" },
      { label: "蛋白质", value: "10.0克", note: "每份30克" },
      { label: "脂肪", value: "2.6克", note: "每份30克" },
      { label: "碳水化合物", value: "12.3克", note: "每份30克" },
      { label: "钠", value: "60毫克", note: "每份30克" },
      { label: "反式脂肪酸", value: "0克", note: "每份30克" },
    ],
  },
  specs: [
    { label: "商品编号", value: "28363" },
    { label: "品牌", value: "XS" },
    { label: "产品名称", value: "XS 运动乳清蛋白棒 香草口味" },
    { label: "产品类别", value: "运动营养食品—补充蛋白质类" },
    { label: "口味", value: "香草口味" },
    { label: "净含量", value: "30克/条×7条/盒" },
    { label: "包装形式", value: "单条独立包装，7条/盒" },
    { label: "食用方法及食用量", value: "每日两条；每包开封后请立即食用" },
    { label: "官方参考价格", value: "人民币99元/盒" },
    { label: "配料", value: "浓缩乳清蛋白、麦芽糖醇液、甘油、浓缩牛奶蛋白、大豆脆片（大豆组织蛋白、木薯淀粉、碳酸钙）、大豆分离蛋白、抗性糊精、氢化植物油、阿拉伯胶、低聚异麦芽糖、水、食用植物油、食品用香精、甜菊糖苷；完整配料及过敏原提示以包装标示为准" },
  ],
  notice: {
    kicker: "食用与保存提示",
    title: "食用前请查看包装标签",
    description:
      "本品为食品。请确认口味、每条规格、建议食用量、配料及营养信息，并按包装要求保存。",
    usageTitle: "怎么食用",
    storageTitle: "怎么保存",
    warningTitle: "需要留意",
  },
  closing: {
    kicker: "XS 香草味蛋白棒",
    title: "一盒七条，独立包装方便携带",
    description:
      "每条30克，香草口味；营养数值、食用方法及适用情况请结合包装标签和个人饮食需要确认。",
  },
  usage:
    "官方详情图标示每日两条，每包开封后请立即食用。按个人需要取用，撕开单条包装后直接食用，无需冲调；不要食用已开封后存放的剩余部分。",
  storage:
    "当前可核验的详情图未能清晰读出具体储存条件；请依据到货包装上的储存说明保存，并留意保质期及包装完整性。",
  warning:
    "食品标签所示配料含乳清蛋白、浓缩牛奶蛋白及大豆相关原料。对乳或大豆等成分敏感者，食用前应仔细核对实物包装配料及过敏原信息；如有特殊饮食限制或食用疑问，请先咨询专业人士。包装背面的小字不作额外推断，具体以包装标示为准。",
  suitableFor:
    "希望在日常饮食中选择便携式蛋白质食品、且确认适合自身饮食安排的成年人。产品详情页列举健身、户外活动及日常携带等使用场景，但不代表对个人效果的保证。",
  notSuitableFor:
    "对产品配料或过敏原不耐受者不宜食用。详情资料未清晰列出其他专门不适宜人群；儿童、孕哺期人士或有特殊饮食及健康管理需求者，请先核对包装标示并咨询专业人士。",
  skus: [
    {
      id: "amway-product-28363-vanilla-7x30g",
      name: "香草味 7条装",
      subtitle: "XS运动乳清蛋白棒·30克×7条/盒",
      priceCny: 99,
      netContentText: "30克×7条",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=28363",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

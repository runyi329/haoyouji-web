import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41054_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41054";

export const amwayProduct41054: AmwayProduct = {
  key: "amway-product-41054",
  skuCode: "41054",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健即用漱口水便携装",
  shortName: "漱口水便携装",
  subtitle: "独立条包装，随身即用；薄荷香型，每条13mL",
  description:
    "丽齿健即用漱口水便携装，13mL独立条装，共14条。撕开单条即可使用，无需兑水；官方资料标示含CPC（西吡氯铵），薄荷香型，并注明配方不含酒精、蔗糖、色素、过氧化物、SLS类表活及尼泊金酯类防腐剂。每次漱口约30秒后吐出，无需再以清水漱口。",
  priceCny: 60,
  officialPriceCny: 60,
  salesText: "官网参考价 ¥60",
  collectionCount: 0,
  badges: ["13mL×14条", "独立便携包装", "薄荷香型", "即开即用"],
  galleryMode: "product",
  theme: {
    forest: "#4d8fbd",
    forestDeep: "#356f9d",
    green: "#8bbf55",
    greenSoft: "#eef7fc",
    heroBg: "#f3faff",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41054_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41054_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41054_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "随身口腔护理",
    title: "一条一用，清新步骤随手完成",
    description:
      "每条13mL独立包装，共14条；不必携带整瓶或兑水，外出、餐后可按需取用。",
  },
  highlights: [
    {
      icon: "package",
      title: "独立条装，方便携带",
      description:
        "每条13mL，撕开即用；官方详情图展示其便携条装与易撕开口设计。",
    },
    {
      icon: "droplets",
      title: "按说明漱口约30秒",
      description:
        "打开一条，将漱口液倒入口中漱约30秒后吐出；官方图示说明无需再用清水漱口。",
    },
    {
      icon: "sparkles",
      title: "薄荷香型，含CPC",
      description:
        "详情图标示薄荷香型及CPC（西吡氯铵）减菌因子；相关实验表述为官方资料所述，不代表医疗效果或对个人效果的保证。",
    },
  ],
  story: {
    kicker: "外出随身",
    title: "带上一条，临时需要时即开即用",
    description:
      "独立小包装适合放进随身包，餐后或外出时，无需找量杯或兑水。按产品图示，一次使用一条，漱口约30秒后吐出。",
    note:
      "本SKU为丽齿健即用漱口水便携装14条装，不包含详情图中出现的牙膏、牙刷、大瓶漱口水或其他商品。关于减菌和牙菌斑的数字为官方资料引用的体外或临床研究结果，使用体验因人而异，不应视作疾病预防或治疗承诺。",
    captionLabel: "官方产品资料",
    captionNote:
      "图文依据安利云购官方商品资料及官方详情图整理；外包装、成分、使用注意事项和保存要求以收到的商品标示为准。官方核验日期：2026年12月16日。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "包装与产品要点",
    unit: "每条13mL，共14条",
    note:
      "规格、香型和配方特点据官方详情长图读取；并非食品或营养补充剂，不适用营养成分表。完整成分与标签信息以实物包装为准。",
    items: [
      { label: "净含量", value: "13mL×14条", note: "每条独立包装" },
      { label: "产品类型", value: "即用漱口水便携装", note: "无需兑水" },
      { label: "香型", value: "薄荷香型", note: "详情图产品信息标示" },
      { label: "特色成分", value: "CPC（西吡氯铵）", note: "官方详情图所标示的减菌因子" },
      {
        label: "配方特点",
        value: "图示标注不含酒精、蔗糖、色素、过氧化物、SLS类表活及尼泊金酯类防腐剂",
        note: "以官方详情图表述为准，实际配方与标签以包装标示为准",
      },
      { label: "使用时间", value: "约30秒", note: "漱口后吐出，无需清水漱口" },
    ],
  },
  specs: [
    { label: "商品编号", value: "41054" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健即用漱口水便携装" },
    { label: "净含量", value: "13mL×14条（共182mL）" },
    { label: "包装形式", value: "一次一条的独立包装，14条/盒" },
    { label: "香型", value: "薄荷香型" },
    { label: "特色成分", value: "CPC（西吡氯铵；官方详情图标注）" },
    {
      label: "配方信息",
      value:
        "官方详情图标示不含酒精、蔗糖、色素、过氧化物、SLS类表活及尼泊金酯类防腐剂；完整成分表以实物包装标示为准",
    },
    { label: "使用方法", value: "撕开一条，将漱口液倒入口中漱约30秒后吐出；无需清水漱口。请勿吞咽。" },
    { label: "保存要求", value: "官方详情图片未清晰列出具体储存条件，请按外包装标示保存。" },
    {
      label: "使用注意",
      value:
        "详情图提示不建议6岁以下儿童使用；孕妇、乳母、有口腔问题者及服用药物或手术人群，建议使用前咨询医生；对产品或成分过敏者禁用或慎用。",
    },
    { label: "营养成分表", value: "本品为漱口水，不适用营养成分表。" },
    { label: "官方参考价格", value: "¥60" },
  ],
  notice: {
    kicker: "使用前须知",
    title: "请先确认规格与使用注意",
    description:
      "本品为漱口水，不可吞咽；请按包装所示方法使用。有关人群注意事项以官方详情图及到货包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "哪些情况需留意",
  },
  closing: {
    kicker: "随身口腔护理",
    title: "独立条装，临时使用更方便",
    description:
      "13mL×14条，撕开一条漱口约30秒后吐出。请依商品标签使用，并留意适用人群提示。",
  },
  usage:
    "每次撕开一条，将漱口液倒入口中，漱约30秒后吐出；官方详情图注明无需再以清水漱口。请勿吞咽。具体以包装标示为准。",
  storage:
    "官方详情图片未清晰列出具体储存条件，请按外包装标示保存，并置于儿童不易触及处。",
  warning:
    "请勿吞咽。如不慎入眼，立即用大量清水冲洗。官方详情图提示不建议6岁以下儿童使用；孕妇、乳母、有口腔问题者及服用药物或手术人群，建议使用前咨询医生；对本品或成分过敏者禁用或慎用。请置于儿童不易触及处。",
  suitableFor:
    "有便携漱口需求、希望随身携带独立小包装的成年人；请根据自身情况并依包装说明使用。",
  notSuitableFor:
    "官方详情图提示不建议6岁以下儿童使用；孕妇、乳母、有口腔问题者及服用药物或手术人群，使用前建议咨询医生；对本品或成分过敏者禁用或慎用。",
  skus: [
    {
      id: "amway-product-41054-13ml-14",
      name: "13mL×14条",
      subtitle: "即用漱口水便携装 · 14条/盒",
      priceCny: 60,
      netContentText: "13mL×14条（共182mL）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41054",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

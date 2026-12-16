import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42186_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42186";

export const amwayProduct42186: AmwayProduct = {
  key: "amway-product-42186",
  skuCode: "42186",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "雅姿",
  name: "雅姿玫瑰精油",
  shortName: "玫瑰精油",
  subtitle: "大马士革玫瑰花萃精油",
  description:
    "从大马士革玫瑰花萃取，呈现浓郁玫瑰香气；官方图文介绍采用分段式蒸馏工艺，并提供与雅姿超萃菁纯精华油搭配使用的方案。3.5mL 单方精油，使用前需与基础油按建议比例充分混合，不可直接涂抹肌肤。",
  priceCny: 2188,
  officialPriceCny: 2188,
  salesText: "已售 623",
  collectionCount: 32,
  badges: ["大马士革玫瑰", "浓郁玫瑰香", "单方精油"],
  galleryMode: "poster",
  theme: {
    forest: "#804554",
    forestDeep: "#5b2c39",
    green: "#ad5b77",
    greenSoft: "#f8e6ee",
    heroBg: "#fff6fa",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42186_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_42186_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42186_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42186_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一缕玫瑰香，一份日常调和选择",
    description:
      "以单方精油形式提供大马士革玫瑰香气；搭配雅姿超萃菁纯精华油使用，需按建议比例充分混合。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "大马士革玫瑰花材",
      description:
        "官方资料标示植物品种为大马士革玫瑰，萃取部位为花，原料产地为四川绵竹玫瑰谷。",
    },
    {
      icon: "sparkles",
      title: "浓郁玫瑰香气",
      description:
        "官方香型为浓郁玫瑰香。不同批次的香气可能略有差异，个人嗅觉感受也有所不同。",
    },
    {
      icon: "flask",
      title: "分段式蒸馏工艺",
      description:
        "官方详情图介绍采用分段式蒸馏工艺，将玫瑰花材制成精油。",
    },
  ],
  story: {
    kicker: "ROSE ESSENTIAL OIL",
    title: "让玫瑰香，融入日常护肤步骤",
    description:
      "取1-2滴玫瑰精油，加入10mL雅姿超萃菁纯精华油，充分混合；将混合后的产品放于掌心，揉搓至掌心温热后，于面部轻柔按摩至吸收。",
    note: "这款精油以花萃香气为特点。它不可直接涂抹肌肤，也不可内服；日常使用请先与雅姿超萃菁纯精华油按建议比例调和。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PROFILE",
    title: "原料与使用信息",
    unit: "官方资料",
    note: "植物、产地与工艺整理自官方详情图；具体成分、包装及标签信息以到货实物标示为准。",
    items: [
      { label: "植物品种", value: "大马士革玫瑰", note: "官方精油身份卡标示" },
      { label: "原料产地", value: "四川玫瑰谷", note: "四川省绵竹市龙门山脚下" },
      { label: "萃取部位", value: "花", note: "大马士革玫瑰花材" },
      { label: "香型", value: "浓郁玫瑰香", note: "不同批次香气可能略有差异" },
      { label: "净含量", value: "3.5mL", note: "按官方瓶身及包装标示" },
      { label: "搭配比例", value: "10mL + 1-2滴", note: "10mL雅姿超萃菁纯精华油搭配1-2滴玫瑰精油" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本款为单方精油，需搭配基础油使用。使用禁忌、保存方式与用量比例，请先确认。",
    usageTitle: "怎么调和与使用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A ROSE IN DAILY CARE",
    title: "玫瑰香气，给日常多一份细致。",
    description: "按官方建议方法与雅姿超萃菁纯精华油调和，将玫瑰香气融入日常护肤步骤。",
  },
  specs: [
    { label: "商品编号", value: "42186" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿玫瑰精油" },
    { label: "净含量", value: "3.5mL" },
    { label: "产品类型", value: "单方精油" },
    { label: "主要成分", value: "突厥蔷薇（ROSA DAMASCENA）花油" },
    {
      label: "使用方法",
      value: "不可直接接触皮肤，需搭配基础油使用。官方建议每10mL雅姿超萃菁纯精华油加入1-2滴，充分混合后于掌心揉搓至温热，于面部轻柔按摩至吸收",
    },
    { label: "保存方法", value: "建议在阴凉避光处保存，避免高温和阳光直射" },
    {
      label: "注意事项",
      value: "不可内服；避免直接接触皮肤及黏膜；6岁以下儿童、孕妇、哺乳期妇女及皮肤破损处请勿使用；皮肤敏感者需先做皮试，合格后方可使用",
    },
    { label: "官方定价", value: "¥2188.00" },
  ],
  usage:
    "单方精油不可直接涂抹皮肤。官方建议每10mL雅姿超萃菁纯精华油调和1-2滴玫瑰精油，充分混合后将产品放于掌心，双手揉搓至掌心温热，再于面部轻柔按摩至吸收。具体用法以包装标示为准。",
  storage: "建议在阴凉避光处保存，避免高温和阳光直射；远离火源，放置于儿童不易取得之处。",
  warning:
    "仅限外用，严禁内服。避免直接接触皮肤及黏膜，不可单独使用；如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。6岁以下儿童、孕妇、哺乳期妇女及皮肤破损处请勿使用。皮肤敏感者需先做皮试，合格后方可使用；如有不适，请暂停使用。",
  suitableFor: "希望将玫瑰精油与雅姿超萃菁纯精华油搭配使用的护肤人群；皮肤敏感者应先做皮试。",
  notSuitableFor: "6岁以下儿童、孕妇、哺乳期妇女及皮肤破损处，官方标示请勿使用；对本品成分过敏者请勿使用。",
  skus: [
    {
      id: "amway-product-42186-3.5ml",
      name: "3.5mL 正装",
      subtitle: "单方精油 · 需搭配基础油",
      priceCny: 2188,
      netContentText: "3.5mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42186",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

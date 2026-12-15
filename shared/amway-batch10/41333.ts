import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41333_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41333";

export const amwayProduct41333: AmwayProduct = {
  key: "amway-product-41333",
  skuCode: "41333",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱汉本萃®破壁灵芝孢子粉（60条）",
  shortName: "汉本萃破壁灵芝孢子粉",
  subtitle: "破壁率≥99%，每盒2g × 60条",
  description:
    "本品为保健食品，以破壁灵芝孢子粉为原料，二氧化硅为辅料。每100g破壁灵芝孢子粉标示含多糖1300mg、总三萜3050mg；包装标示孢子粉破壁率≥99%。每包2g，一盒60包，日常按标示冲调饮用。",
  priceCny: 1699,
  officialPriceCny: 1699,
  salesText: "官网参考销量 3412",
  collectionCount: 0,
  badges: ["保健食品", "破壁率≥99%", "2g × 60条", "有机认证"],
  galleryMode: "product",
  theme: {
    forest: "#5c4a73",
    forestDeep: "#34283f",
    green: "#58794c",
    greenSoft: "#eee8f3",
    heroBg: "#f7f2e8",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41333_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41333_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41333_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "产品亮点",
    title: "一条2g，包装与原料信息清晰呈现",
    description:
      "独立条包搭配破壁灵芝孢子粉原料，包装标示保健功能为增强免疫力，产品不是药物。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "低温物理破壁",
      description:
        "官方详情图标示采用低温物理破壁技术，孢子粉破壁率≥99%；具体检测信息以包装标示为准。",
    },
    {
      icon: "flask",
      title: "两种标志性成分",
      description:
        "每100g破壁灵芝孢子粉标示含多糖1300mg、总三萜3050mg，每包2g、一盒60包。",
    },
    {
      icon: "shield",
      title: "有机认证与产品资质",
      description:
        "官方详情图标示原料通过中、美、日、欧四地有机认证，产品通过中国产品有机认证；有效证书及有效期以实际标示为准。",
    },
  ],
  story: {
    kicker: "产品故事",
    title: "把补充步骤，收进一条独立包装",
    description:
      "1包2g，加入150–200ml、40–60℃温水，搅拌均匀即可饮用；每天按标示冲调。",
    note:
      "产品标签标示原料为破壁灵芝孢子粉，辅料为二氧化硅。官方详情图介绍低温物理破壁技术，并将孢子粉制成独立条包，方便按每次1包的食用量取用。",
    captionLabel: "官方包装与详情资料",
    captionNote:
      "名称、原料、规格及食用信息依据本商品真实包装与详情图整理；具体内容以实物包装标示为准。",
  },
  facts: {
    kicker: "标志性成分",
    title: "每100g的标示含量",
    unit: "每100g破壁灵芝孢子粉",
    note:
      "含量单位及数值依据官方详情图填写，不是每包含量。图示未展示完整营养成分表，不补写其他营养数据；具体以包装标示为准。",
    items: [
      { label: "多糖", value: "1300mg", note: "每100g破壁灵芝孢子粉" },
      { label: "总三萜", value: "3050mg", note: "每100g破壁灵芝孢子粉" },
      { label: "独立条包规格", value: "2g/包", note: "每盒60包" },
    ],
  },
  notice: {
    kicker: "购买须知",
    title: "先确认食用人群与保存方式",
    description:
      "本品为保健食品，不是药物。按标示食用，并放置于儿童触及不到的地方。",
    usageTitle: "食用与冲调",
    storageTitle: "如何保存",
    warningTitle: "人群与注意事项",
  },
  closing: {
    kicker: "按标示食用，先确认再选择",
    title: "一条2g，60条的日常补充选择。",
    description:
      "确认适宜人群、食用方法与保存要求，再把破壁灵芝孢子粉放进日常补充清单。",
  },
  specs: [
    { label: "商品编号", value: "41333" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃®破壁灵芝孢子粉（60条）" },
    { label: "净含量", value: "2克/包 × 60包" },
    { label: "产品类型", value: "保健食品" },
    { label: "原料", value: "破壁灵芝孢子粉" },
    { label: "辅料", value: "二氧化硅" },
    {
      label: "标志性成分",
      value: "每100g含多糖1300mg、总三萜3050mg",
    },
    { label: "保健功能", value: "增强免疫力（包装及官方详情标示）" },
    {
      label: "食用量及食用方法",
      value: "每日1次，每次1包，口服；详情图建议150–200ml、40–60℃温水冲调",
    },
    { label: "贮存方法", value: "贮存于30℃以下阴凉干燥处" },
    { label: "保质期", value: "24个月" },
    { label: "适宜人群", value: "免疫力低下者" },
    { label: "不适宜人群", value: "少年儿童、孕妇、乳母" },
    {
      label: "注意事项",
      value:
        "本品不能代替药物；适宜人群外的人群不推荐食用；请放置于儿童触及不到的地方",
    },
    { label: "保健食品备案号", value: "食健备G202242000955" },
    {
      label: "有机认证",
      value:
        "官方详情图标示原料通过中、美、日、欧四地有机认证，产品通过中国产品有机认证；有效证书及有效期以实际标示为准",
    },
    { label: "官方定价", value: "¥1699.00" },
  ],
  usage:
    "每日1次，每次1包，口服。详情图建议将1包2g孢子粉倒入杯中，加入150–200ml、40–60℃温水，搅拌均匀后饮用；具体食用方法以包装标示为准。",
  storage:
    "贮存于30℃以下阴凉干燥处，保质期24个月。开封后的处理与具体保存要求以包装标示为准。",
  warning:
    "本品为保健食品，不是药物，不能代替药物治疗疾病。适宜人群外的人群不推荐食用；请放置于儿童触及不到的地方。产品标示保健功能为增强免疫力，不代表可以治疗疾病。",
  suitableFor: "免疫力低下者（产品标签标示的适宜人群）。",
  notSuitableFor: "少年儿童、孕妇、乳母；适宜人群外的人群不推荐食用本品。",
  skus: [
    {
      id: "amway-product-41333-2g-60",
      name: "2克 × 60包",
      subtitle: "60条 · 独立条包",
      priceCny: 1699,
      netContentText: "2克/包 × 60包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41333",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

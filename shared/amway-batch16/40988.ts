import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40988_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40988";

export const amwayProduct40988: AmwayProduct = {
  key: "amway-product-40988",
  skuCode: "40988",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "成长营养",
  name: "纽崔莱核桃肽高蛋白饮品",
  shortName: "纽崔莱®核桃肽高蛋白饮品",
  subtitle: "核桃肽与PS，植物蛋白",
  description:
    "在纽崔莱高蛋白饮品配方基础上，添加核桃肽与PS磷脂酰丝氨酸，以大豆分离蛋白提供植物蛋白。每份20克，取1勺加入40°C温水或牛奶冲调，包装标示为清甜核桃燕麦香。",
  priceCny: 498,
  officialPriceCny: 498,
  salesText: "已售 10956",
  collectionCount: 5673,
  badges: ["核桃肽", "植物蛋白", "磷脂酰丝氨酸"],
  galleryMode: "poster",
  theme: {
    forest: "#426438",
    forestDeep: "#2c4626",
    green: "#8aab50",
    greenSoft: "#eef4dc",
    heroBg: "#fafbf1",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_40988_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40988_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40988_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40988_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WALNUT PEPTIDE NUTRITION",
    title: "核桃肽与PS，营养组合",
    description:
      "以大豆分离蛋白为基础，添加核桃肽与PS磷脂酰丝氨酸；为日常冲调蛋白饮品提供一种选择。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "核桃肽与PS",
      description:
        "官方详情图标注添加核桃肽与PS磷脂酰丝氨酸，组成核桃肽与PS的营养组合。",
    },
    {
      icon: "flask",
      title: "植物蛋白配方",
      description:
        "以大豆分离蛋白提供植物蛋白，官方详情图标注其添加量约60%；每份20克含蛋白质10.5克。",
    },
    {
      icon: "package",
      title: "日常冲调方便",
      description:
        "取1勺蛋白粉加入40°C温水或牛奶，充分搅拌至完全溶解；包装标示为清甜核桃燕麦香。",
    },
  ],
  story: {
    kicker: "DAILY NUTRITION MOMENT",
    title: "为每日营养，留一杯冲调时间",
    description:
      "早晨冲一杯蛋白饮，午后加入酸奶与燕麦杯，按包装标示将温水或牛奶与蛋白粉充分搅拌。",
    note: "每份20克，每日1次；核桃肽、PS磷脂酰丝氨酸与大豆分离蛋白组成日常营养饮品配方，食用量与适用情况按包装标示。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY PRODUCT FACTS",
    title: "净含量与每份营养",
    unit: "每份20克",
    note: "净含量来自官方规格字段；营养数据与配方信息整理自官方详情长图，完整配料、食用限量及适用情况以包装标示为准。",
    items: [
      { label: "净含量", value: "500g", note: "每罐1件" },
      { label: "每份用量", value: "20g", note: "官方营养表以每份20克标示" },
      { label: "蛋白质", value: "10.5g", note: "每份20克" },
      { label: "必需氨基酸", value: "9种", note: "官方详情图标注" },
      { label: "大豆分离蛋白", value: "添加量约60%", note: "官方产品信息标注" },
      { label: "口味", value: "核桃燕麦", note: "官方详情图标注为清甜核桃燕麦香" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "请按包装标示冲调与食用；配料、贮存条件和食用边界请先确认。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "食用注意",
  },
  closing: {
    kicker: "A DAILY PROTEIN MOMENT",
    title: "把每日营养，冲进日常。",
    description: "核桃肽与植物蛋白组合，温水或牛奶冲调，按包装标示安排每日食用。",
  },
  specs: [
    { label: "商品编号", value: "40988" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱核桃肽高蛋白饮品" },
    { label: "净含量", value: "500g" },
    { label: "产品类型", value: "普通食品（蛋白粉，冲调饮用）" },
    { label: "使用方法", value: "每日1次，每次1勺，加入40°C温水或牛奶，充分搅拌至完全溶解；液体用量以包装标示为准" },
    { label: "保存方法", value: "请按包装标示的贮存条件保存；开封后盖紧罐盖，注意防潮" },
    { label: "官方定价", value: "¥498.00" },
    { label: "营养表基准", value: "每份20克" },
    { label: "配方组成", value: "大豆分离蛋白、核桃肽、PS磷脂酰丝氨酸；完整配料以包装标示为准" },
    { label: "冲调水温", value: "40°C" },
    { label: "每日食用次数", value: "1次；每日食用量以包装标示为准" },
  ],
  usage:
    "每日1次，每次取1勺蛋白粉，加入40°C温水或牛奶，充分搅拌至完全溶解后饮用。冲调液体用量与每日食用量请按包装标示执行。",
  storage:
    "请按包装标示的贮存条件保存，开封后盖紧罐盖并注意防潮；具体保存要求以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防、治疗功能。图文中的营养科普不代表产品功效，请按包装标示食用。",
  suitableFor:
    "需要日常冲调蛋白饮品或加餐场景的人群；具体适用人群与食用量请按包装标示确认。",
  notSuitableFor:
    "需要特殊医学用途配方食品、婴幼儿配方食品或保健食品者，本品不能替代上述特殊食品，请按专业建议选择。",
  skus: [
    {
      id: "amway-product-40988-500g",
      name: "500g 包装",
      subtitle: "核桃肽 · PS磷脂酰丝氨酸",
      priceCny: 498,
      netContentText: "500g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40988",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

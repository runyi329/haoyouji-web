import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40816_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40816";

export const amwayProbioticComplex40816: AmwayProduct = {
  key: "amway-probiotic-complex-40816",
  skuCode: "40816",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "肠胃健康",
  name: "纽崔莱复合益生菌固体饮料",
  shortName: "复合益生菌",
  subtitle: "五菌双元，守护肠道好状态",
  description:
    "甄选嗜酸乳杆菌NCFM、干酪乳杆菌Lc-11等5款进口菌株，搭配菊粉与低聚果糖双益生元，每包（2克）活菌添加量500亿。独立条包可加入37℃以下的水、牛奶或果汁冲调，也可撒在沙拉、涂抹面包，适合日常随身补充。",
  priceCny: 299,
  officialPriceCny: 299,
  salesText: "已售 5.2 万",
  collectionCount: 4399,
  badges: ["5款进口菌株", "500亿活菌", "双益生元"],
  galleryMode: "poster",
  theme: {
    forest: "#2c6b3f",
    forestDeep: "#173f26",
    green: "#5a9e4b",
    greenSoft: "#eaf3df",
    heroBg: "#faf9f0",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_40816_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 17 },
    (_, index) =>
      `${AMWAY_40816_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40816_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40816_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "5菌双元，一条装进日常",
    description:
      "5款进口菌株、菊粉与低聚果糖双益生元，再加天然蓝莓果粉；每包2克，独立条包随身带。",
  },
  highlights: [
    {
      icon: "flask",
      title: "5款进口菌株",
      description:
        "嗜酸乳杆菌NCFM、干酪乳杆菌Lc-11、副干酪乳杆菌LpC-37，以及动物双歧杆菌乳亚种Bi-07、Bi-04，组成5菌复配配方。",
    },
    {
      icon: "shield",
      title: "每包500亿活菌",
      description:
        "每包（2克）活菌添加量500亿；原料菌株实验资料显示其具备耐胃酸、耐胆汁特性，包装标示每包乳酸菌含量不少于100亿CFU。",
    },
    {
      icon: "leaf",
      title: "双益生元与蓝莓果粉",
      description:
        "菊粉与低聚果糖两种益生元，搭配天然蓝莓果粉；独立条包，撕开即冲，携带方便。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "一条益生菌，放进日常",
    description:
      "早晨的温水杯、午后的牛奶杯，或出差包里的随身一格；撕开一条倒进去，搅一搅就能喝。",
    note: "纽崔莱复合益生菌把5款进口菌株、双益生元与天然蓝莓果粉装进2克条包；撕开即冲，让日常补充变成顺手的一件事。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & PACK",
    title: "配方与规格",
    unit: "每包 2 克",
    note: "数据整理自官方详情图产品侧面与营养成分表；不同批次包装标示可能略有差异，以实物为准。",
    items: [
      { label: "净含量", value: "2g × 30 包", note: "2克/包，共30包" },
      { label: "活菌添加量", value: "500 亿", note: "每包（2克）添加量" },
      { label: "乳酸菌含量", value: "≥ 100 亿 CFU", note: "每包（2克），活菌型" },
      {
        label: "进口菌株",
        value: "5 款",
        note: "NCFM、Lc-11、LpC-37、Bi-07、Bi-04",
      },
      {
        label: "双益生元",
        value: "菊粉 + 低聚果糖",
        note: "每包含菊粉0.8克，菊粉每日食用不超过15克",
      },
      { label: "能量", value: "30 kJ", note: "每份（2克）" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、贮存条件与注意事项，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY HABIT",
    title: "把肠道照顾，放进每一天。",
    description: "一条2克，37℃以下的水、牛奶或果汁，搅匀就是日常里的一杯。",
  },
  specs: [
    { label: "商品编号", value: "40816" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱复合益生菌固体饮料" },
    { label: "净含量", value: "2g/包 × 30 包" },
    { label: "产品类型", value: "固体饮料（活菌型）" },
    {
      label: "配料",
      value:
        "菊粉、乳糖醇、蓝莓粉（添加量3.5%）、低聚果糖（添加量6.25%）、动物双歧杆菌乳亚种Bi-07、嗜酸乳杆菌NCFM、干酪乳杆菌Lc-11、硅酸钙、副干酪乳杆菌LpC-37、动物双歧杆菌乳亚种Bi-04；完整配料以包装标示为准",
    },
    {
      label: "营养成分",
      value:
        "每100g：能量1522kJ、蛋白质2.5g、脂肪1.4g、碳水化合物84.0g、钠86mg；每份（2克）约含能量30kJ、蛋白质0.05g、脂肪0.03g、碳水化合物1.7g、钠1.7mg",
    },
    {
      label: "活菌含量",
      value:
        "每包（2克）活菌添加量不少于500亿CFU，乳酸菌含量不少于100亿CFU",
    },
    {
      label: "使用方法",
      value:
        "以37℃以下水或牛奶、果汁等冲调食用；也可撒在沙拉、涂抹在面包果酱上或倒入冷咖啡等饮品",
    },
    { label: "保存方法", value: "贮存于阴凉干燥处，每包开封后请立即食用" },
    { label: "保质期", value: "18个月（生产日期及保质期至见包装盒底部）" },
    {
      label: "注意事项",
      value:
        "菊粉每日食用量不超过15克，本品每包含菊粉0.8克；请放置于儿童触及不到的地方",
    },
    { label: "官方定价", value: "¥299.00" },
  ],
  usage:
    "撕开一条，加入37℃以下的水、牛奶或果汁中冲调；也可撒在沙拉上、涂抹在面包或果酱上，或倒入冷咖啡等饮品中。食用方法与食用分量请参考产品标签。",
  storage:
    "贮存于阴凉干燥处。每包开封后请立即食用，避免受潮；请放置于儿童触及不到的地方。",
  warning:
    "本品为普通食品，不具备保健功能或疾病预防、治疗作用，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。菊粉每日食用量不超过15克，本品每包含菊粉0.8克；请放置于儿童触及不到的地方。对本品配料过敏者不宜食用。",
  suitableFor:
    "希望在日常饮食中补充益生菌的成年人；久坐、差旅、饮食不规律等场景，可作为日常营养补充。",
  notSuitableFor:
    "对本品任一配料过敏者不宜食用；婴幼儿、孕妇及哺乳期妇女等特殊人群，建议食用前咨询医生或营养师，具体以包装标示为准。",
  skus: [
    {
      id: "amway-probiotic-complex-40816-2g-30",
      name: "2g × 30 包",
      subtitle: "固体饮料 · 独立条包",
      priceCny: 299,
      netContentText: "2g/包 × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40816",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

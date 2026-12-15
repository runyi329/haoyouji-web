import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_98574_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/98574";

export const amwayProduct98574: AmwayProduct = {
  key: "amway-product-98574",
  skuCode: "98574",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "营养油品",
  name: "安利皇后有机Ω 3-6-9油品系列",
  shortName: "有机369油",
  subtitle: "三瓶三味，换着吃油",
  description:
    "一盒三瓶，250mL 有机亚麻籽油、有机一级压榨核桃油与有机特级初榨橄榄油，分别对应 Omega-3、Omega-6 与 Omega-9。早餐各加 1.25mL，正餐按烟点换着用，把「多样化用油」放进日常三餐。",
  priceCny: 369,
  officialPriceCny: 369,
  salesText: "已售 5,522",
  collectionCount: 528,
  badges: ["中国有机认证", "物理冷榨", "Omega 3·6·9"],
  galleryMode: "poster",
  theme: {
    forest: "#1f4d32",
    forestDeep: "#12301f",
    green: "#a9792f",
    greenSoft: "#f0e9d8",
    heroBg: "#faf6ec",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_98574_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_98574_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_98574_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_98574_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "三瓶油，三种脂肪酸",
    description:
      "亚麻籽油、核桃油、橄榄油各管一段：Omega-3、Omega-6、Omega-9 分开装瓶，按烟点下锅，比长期只用一种油更有余地。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "中国有机认证",
      description:
        "全系列获中国有机认证，原料来自纽崔莱认证农场，官方称为「双重严把控」，从种子到成品全程可追溯。",
    },
    {
      icon: "flask",
      title: "物理冷榨，含量有据",
      description:
        "亚麻籽油 Omega-3 含量 56%~66%，核桃油 Omega-6 为 51%~66%，橄榄油 Omega-9 为 65%~78%；三瓶均采用物理冷榨工艺。",
    },
    {
      icon: "droplets",
      title: "按烟点换着用",
      description:
        "橄榄油 199℃ 中高烟点，适合煎炒与低温烘焙；核桃油 160℃，适合低温清蒸、慢火焖、炖；亚麻籽油 107℃，适合凉拌、浇淋。",
    },
  ],
  story: {
    kicker: "THREE OILS, ONE DAY",
    title: "早餐一勺，正餐一勺",
    description:
      "清晨的餐桌上，三只细长的深色油瓶并排放着，瓶身的 3、6、9 一眼可辨；各量 1.25mL 淋进早餐杯，午餐和晚餐再按做法挑一瓶，凉拌用 3，清蒸用 6，煎炒用 9。",
    note: "《中国居民膳食指南（2022）》建议食用油品种多样化。这盒油把三种油分开装，而不是调和成一瓶：每种油的 Omega 占比、烟点和适合的做法，官方资料里都有标示，用的时候各取所需。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "三瓶油的规格与用法",
    unit: "官方标示",
    note: "Omega 含量区间、烟点与建议用量整理自官方详情长图；营养成分以每瓶包装标示为准。",
    items: [
      {
        label: "组合规格",
        value: "3 × 250mL",
        note: "亚麻籽油、核桃油、橄榄油各 1 瓶，合计 750mL",
      },
      {
        label: "Omega-3 含量",
        value: "56%~66%",
        note: "有机亚麻籽油，官方标示区间",
      },
      {
        label: "Omega-6 含量",
        value: "51%~66%",
        note: "有机一级压榨核桃油，官方标示区间",
      },
      {
        label: "Omega-9 含量",
        value: "65%~78%",
        note: "有机特级初榨橄榄油，官方标示区间",
      },
      {
        label: "早餐建议",
        value: "各 1.25mL",
        note: "三种油各取 1.25mL 加入营养早餐",
      },
      {
        label: "正餐建议",
        value: "各 10mL",
        note: "午餐、晚餐建议用油各 10mL，按烹饪方式选油",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "三瓶油的烟点、建议用量与保存方式各不相同，下单前请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "COOK WITH THREE OILS",
    title: "三瓶油，各有各的位置。",
    description:
      "凉拌用 3，清蒸用 6，煎炒用 9；不必只守着一瓶油，也不必一次倒太多。",
  },
  specs: [
    { label: "商品编号", value: "98574" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "安利皇后有机Ω 3-6-9油品系列" },
    {
      label: "净含量",
      value: "750mL（有机亚麻籽油 250mL、有机一级压榨核桃油 250mL、有机特级初榨橄榄油 250mL）",
    },
    { label: "产品类型", value: "植物油（三瓶装组合）" },
    {
      label: "配料",
      value:
        "有机亚麻籽油、有机核桃油、有机特级初榨橄榄油（每瓶单一配料，以瓶身标示为准）",
    },
    {
      label: "Omega 含量",
      value:
        "亚麻籽油 Omega-3 56%~66%；核桃油 Omega-6 51%~66%；橄榄油 Omega-9 65%~78%",
    },
    {
      label: "烟点与适合做法",
      value:
        "橄榄油约 199℃，煎炒、低温烘焙；核桃油约 160℃，低温清蒸、慢火焖、炖；亚麻籽油约 107℃，凉拌、浇淋",
    },
    {
      label: "使用方法",
      value:
        "早餐三种油各取 1.25mL 加入营养早餐；午餐、晚餐建议用油各 10mL，按烹饪方式选择对应烟点的油",
    },
    {
      label: "保存方法",
      value:
        "未开封置于阴凉干燥处；亚麻籽油开瓶后建议冷藏，核桃油密封贮藏，橄榄油避光、25℃以下保存",
    },
    { label: "保质期", value: "亚麻籽油、核桃油 18 个月；橄榄油 24 个月" },
    {
      label: "原料产地",
      value:
        "亚麻籽油原料产自哈萨克斯坦；核桃油原料为「汾州核桃」；橄榄油原料为「武都油橄榄」（以包装标示为准）",
    },
    { label: "认证", value: "中国有机认证；原料来自纽崔莱认证农场" },
    { label: "官方定价", value: "¥369.00" },
  ],
  usage:
    "早餐：三种油各取 1.25mL，加入牛奶、酸奶或燕麦等营养早餐；午餐、晚餐：建议用油各 10mL，按烹饪方式选油——橄榄油适合煎炒与低温烘焙，核桃油适合低温清蒸、慢火焖、炖，亚麻籽油适合凉拌、浇淋。",
  storage:
    "未开封请置于阴凉干燥处。亚麻籽油开瓶后建议冷藏保存；核桃油密封贮藏于阴凉干燥处；橄榄油置于避光、25℃以下阴凉干燥处。低温下核桃油出现混浊或沉淀、橄榄油出现凝固或絮状沉淀，温度回升后即消失，属正常现象。",
  warning:
    "本品为植物油，不能代替药物，也不能代替特殊医学用途配方食品。请置于儿童触及不到的地方；开瓶后尽快食用，避免长时间高温加热。儿童青少年应避免过量摄入盐油糖。",
  suitableFor:
    "关注日常用油多样化、希望为全家三餐搭配不同食用油的家庭。",
  notSuitableFor:
    "对核桃等坚果或本品任一配料过敏者不宜食用；需要严格控制脂肪摄入的人群，请先咨询医生或营养师。",
  skus: [
    {
      id: "amway-product-98574-750ml",
      name: "750mL（250mL×3）",
      subtitle: "三瓶装 · 各 250mL",
      priceCny: 369,
      netContentText: "750mL（250mL×3）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=98574",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

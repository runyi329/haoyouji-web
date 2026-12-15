import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40985_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40985";

export const amwayProduct40985: AmwayProduct = {
  key: "amway-product-40985",
  skuCode: "40985",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "代谢健康",
  name: "纽崔莱汉本萃蘅怡饮品30条装",
  shortName: "汉本萃蘅怡饮品",
  subtitle: "四味草本，一撕即饮",
  description:
    "以桑叶、葫芦巴、肉桂、乌梅四种草本为原料，经科学配比与萃取浓缩制成植物饮料，每条 10g 独立包装，风味酸甜、口感馥郁。开袋直接食用，官方建议每日 1–2 包、随餐食用，装进包里就能带走。",
  priceCny: 388,
  officialPriceCny: 388,
  salesText: "已售 6,893",
  collectionCount: 1684,
  badges: ["四味草本", "10g × 30包", "一撕即饮"],
  galleryMode: "poster",
  theme: {
    forest: "#1f5a72",
    forestDeep: "#123c4e",
    green: "#5b9a72",
    greenSoft: "#e8f2f5",
    heroBg: "#f4fafc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40985_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40985_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40985_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40985_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY HANBENCUI",
    title: "四种草本，一条随餐",
    description:
      "桑叶、葫芦巴、肉桂、乌梅，按配比萃取浓缩后装进 10g 条包；一撕即饮，把草本带进日常每一餐。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "四味草本，科学配比",
      description:
        "配料以桑叶、葫芦巴、肉桂、乌梅为原料，包装标示桑叶提取物添加量约 1.5%、乌梅浓缩液约 1%、葫芦巴籽浸膏约 0.82%、肉桂提取物约 0.38%。",
    },
    {
      icon: "flask",
      title: "衡、唤、稳，三组思路",
      description:
        "官方详情以桑叶与乌梅、葫芦巴籽、肉桂分别对应平衡、唤醒、稳定三组调理思路；图中成分说明属原料科普，不代表产品功效。",
    },
    {
      icon: "package",
      title: "一撕即饮，随餐一条",
      description:
        "每条 10g 独立包装，开袋直接食用；官方建议每日 1–2 包、随餐食用，通勤、出差、加班都能随手带上。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把草本，装进一条随身包",
    description:
      "早餐的粥还冒着热气，午餐的米饭刚端上桌，加班时的一碗面正合适；撕开一条，直接入口，酸甜馥郁，不用冲、不用等。",
    note: "蘅怡饮品以传统药食同源草本为原料，把桑叶、葫芦巴、肉桂、乌梅做成 10g 条包，一盒 30 条。它的价值在于把草本配比与萃取浓缩收进一个随手可撕的小包装里，随餐即可；作为普通食品，它不承担保健或疾病预防的作用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FACTS",
    title: "规格、配料与每日用量",
    unit: "关键信息",
    note: "数据整理自官方包装与详情长图；营养成分按每 100g 标示，每条 10g 的数值为折算值，具体以包装标示为准。",
    items: [
      { label: "净含量", value: "10g × 30包", note: "每盒 30 条，独立条包" },
      {
        label: "桑叶提取物",
        value: "约 1.5%",
        note: "配料添加量，以包装标示为准",
      },
      {
        label: "肉桂提取物",
        value: "约 0.38%",
        note: "配料添加量，以包装标示为准",
      },
      {
        label: "能量",
        value: "636 kJ / 100g",
        note: "NRV 8%；每条约 64 kJ（折算）",
      },
      { label: "糖", value: "2.0 g / 100g", note: "每条约 0.2 g（折算）" },
      { label: "建议用量", value: "每日 1–2 包", note: "开袋直接食用，随餐" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "产品类型、食用方法、贮存条件与不适宜人群，下单前请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CALMER TABLE",
    title: "把草本，带进每一餐。",
    description: "一撕即饮，酸甜馥郁；三餐之间，给自己留一条从容。",
  },
  specs: [
    { label: "商品编号", value: "40985" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃蘅怡饮品30条装" },
    { label: "净含量", value: "10g/包 × 30包（共 300g）" },
    { label: "产品类型", value: "植物饮料" },
    {
      label: "配料",
      value:
        "水、抗性糊精、L-阿拉伯糖、桑叶提取物（添加量约1.5%）、乌梅浓缩液（水、乌梅）（添加量约1%）、葫芦巴籽浸膏（天然香料）（添加量约0.82%）、肉桂提取物（添加量约0.38%）、γ-环状糊精、磷酸、食品用香精",
    },
    {
      label: "营养成分（每100g）",
      value:
        "能量 636kJ（NRV 8%）、蛋白质 0g、脂肪 0g（饱和脂肪 0g）、碳水化合物 37.4g（NRV 12%）、糖 2.0g、钠 20mg（NRV 1%）",
    },
    {
      label: "使用方法",
      value: "开袋直接食用；建议每日1–2包，随餐食用",
    },
    {
      label: "保存方法",
      value: "阴凉干燥处保存；每包开封后请立即食用",
    },
    { label: "保质期", value: "18个月" },
    { label: "执行标准", value: "Q/JTX N 0408S" },
    { label: "食品生产许可证编号", value: "SC1064212000028" },
    {
      label: "生产企业",
      value: "捷通（咸宁）食品科技有限公司（安利（中国）日用品有限公司全资子公司）",
    },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "注意事项", value: "请放置在儿童触及不到的地方" },
    {
      label: "包装说明",
      value: "包装焕新，新旧包装将陆续更替，以实际收货为准",
    },
    { label: "官方定价", value: "¥388.00" },
  ],
  usage:
    "开袋直接食用，官方建议每日 1–2 包，随餐食用即可。独立条包便于随身携带，开封后请立即食用；袋内出现沉淀属自然现象，可安心饮用。",
  storage:
    "阴凉干燥处保存；每包开封后请立即食用。如遇包装破损或胀包，请勿饮用。",
  warning:
    "本品为普通食品，不具有疾病治疗、预防或保健功能，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。少年儿童、孕妇、哺乳期妇女，以及正在服药、做手术、过敏人群等特殊群体，建议食用前咨询医生意见。请置于儿童触及不到的地方。",
  suitableFor:
    "关注糖代谢健康、希望在日常饮食中做些平衡的成年人；三餐随餐搭配一条，作为草本植物饮料饮用。",
  notSuitableFor:
    "少年儿童、孕妇、哺乳期妇女不宜食用；正在服药、做手术、过敏人群等特殊群体，建议食用前咨询医生意见。",
  skus: [
    {
      id: "amway-product-40985-30",
      name: "10g/包 × 30包",
      subtitle: "植物饮料 · 独立条包",
      priceCny: 388,
      netContentText: "10g×30包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40985",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40987_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40987";

export const amwayHanbenCore40987: AmwayProduct = {
  key: "amway-hanben-core-40987",
  skuCode: "40987",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "心血管健康",
  name: "纽崔莱汉本萃葆芯饮品30条装",
  shortName: "汉本萃葆芯",
  subtitle: "三味本草，一撕即饮",
  description:
    "甄选当归、陈皮、沙棘三味药食同源植萃，配方灵感来源于《朱氏集验方》中的《果皮丸》，以现代工艺调配成植物饮料。每条 10 克独立包装，开袋直接饮用，一盒 30 条，放在办公室、通勤包或家里都方便取用。",
  priceCny: 388,
  officialPriceCny: 388,
  salesText: "已售 4.0 万",
  collectionCount: 7346,
  badges: ["药食同源", "道地本草", "一撕即饮"],
  galleryMode: "poster",
  theme: {
    forest: "#7c3428",
    forestDeep: "#4a1c15",
    green: "#b3834a",
    greenSoft: "#f7e8db",
    heroBg: "#fdf7f1",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40987_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40987_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40987_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40987_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "HERBAL FORMULA",
    title: "陈皮、当归、沙棘，各有其位",
    description:
      "三味药食同源原料对应官方所说的清、养、护三个方向，配方灵感来自《朱氏集验方》中的《果皮丸》，收进一条 10 克的饮品。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三味本草，各有其位",
      description:
        "陈皮、当归、沙棘三味药食同源原料；沙棘提取物与当归提取物添加量均约 2.5%，陈皮提取物约 1.25%。",
    },
    {
      icon: "flask",
      title: "道地产区，严选原料",
      description:
        "当归选自甘肃岷县，陈皮选自广东新会，沙棘选自新疆和田；官方详情图提到当归只取新货，陈皮经三翻三晒陈化。",
    },
    {
      icon: "package",
      title: "一撕即饮，30 条装",
      description:
        "每条 10 克独立条装，开袋直接饮用，不用冲泡；一盒 30 条，通勤包、办公桌抽屉都能放。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把一盒本草，收进日常节奏",
    description:
      "加班到深夜，或饭局散场走在路上，撕开一条：沙棘的酸甜先到，当归的香气与陈皮的果香随后。10 克的条装，不需要杯子，也不必特意停下来。",
    note: "汉本萃葆芯饮品的配方灵感来自《朱氏集验方》中的《果皮丸》，把当归、陈皮、沙棘三味药食同源原料的提取物收进一条 10 克的饮品；一盒 30 条，适合作为日常饮食里随手可饮的一口。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION FACTS",
    title: "营养成分标示",
    unit: "每 100 克",
    note: "营养数据整理自官方包装营养成分表；NRV% 为营养素参考值百分比，具体以实际包装标示为准。",
    items: [
      { label: "能量", value: "750 kJ", note: "NRV 9%" },
      { label: "蛋白质", value: "0 g", note: "NRV 0%" },
      { label: "脂肪", value: "0 g", note: "其中饱和脂肪 0.2 g" },
      { label: "碳水化合物", value: "43.7 g", note: "NRV 15%" },
      { label: "糖", value: "4.2 g", note: "未标示 NRV" },
      { label: "钠", value: "122 mg", note: "NRV 6%" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "开袋方式、保存条件和需要注意的人群，请先确认。",
    usageTitle: "怎么喝",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY HERBAL RITUAL",
    title: "每天一条，随手一点本草。",
    description: "不用冲泡，也不必特意准备；撕开就是一口，放进包里或抽屉，什么时候想起都来得及。",
  },
  specs: [
    { label: "商品编号", value: "40987" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃葆芯饮品30条装" },
    { label: "净含量", value: "10g/包 × 30 包（共 300g）" },
    { label: "产品类型", value: "植物饮料" },
    {
      label: "配料",
      value:
        "水、抗性糊精、L-阿拉伯糖、沙棘提取物（添加量约 2.5%）、当归提取物（添加量约 2.5%）、陈皮提取物（添加量约 1.25%）、γ-环状糊精、柠檬酸钠、食品用香精",
    },
    {
      label: "营养成分",
      value:
        "每 100 克：能量 750kJ、蛋白质 0g、脂肪 0g、饱和脂肪 0.2g、碳水化合物 43.7g、糖 4.2g、钠 122mg",
    },
    { label: "使用方法", value: "开袋直接饮用" },
    { label: "保存方法", value: "阴凉干燥处保存，每包开封后立即饮用" },
    { label: "保质期", value: "18 个月（生产日期和保质期至见包装盒底部）" },
    { label: "执行标准", value: "Q/JTXN 0409S" },
    { label: "食品生产许可证编号", value: "SC10642120000028" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "官方定价", value: "¥388.00" },
  ],
  usage: "开袋直接饮用，具体食用量以包装标示为准。",
  storage:
    "贮存于阴凉干燥处，避免阳光直射；每包开封后请立即饮用。沉淀物属自然现象，可安心饮用；如遇包装破损或胀包请勿饮用。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品，不具有疾病治疗、预防或保健功能。请置于儿童触及不到的地方；如遇包装破损或胀包，请勿饮用。",
  suitableFor:
    "希望以条装饮品安排日常本草饮用的成年人，通勤、出差、办公室等不方便冲泡的场景都适合。",
  notSuitableFor:
    "少年儿童、孕妇、哺乳期妇女、正在服药、做手术及过敏人群，建议食用前咨询医生意见。",
  skus: [
    {
      id: "amway-hanben-core-40987-30pack",
      name: "10g × 30 包",
      subtitle: "植物饮料 · 独立条装，开袋即饮",
      priceCny: 388,
      netContentText: "10g/包 × 30 包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40987",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

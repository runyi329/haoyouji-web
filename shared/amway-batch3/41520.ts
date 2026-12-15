import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41520_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41520";

export const amwayPlantPeptideProtein41520: AmwayProduct = {
  key: "amway-plant-peptide-protein-41520",
  skuCode: "41520",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "免疫健康",
  name: "纽崔莱植物双肽蛋白粉900g",
  shortName: "植物双肽蛋白粉",
  subtitle: "蛋白加双肽，肌活能量态",
  description:
    "以大豆分离蛋白、小麦蛋白与豌豆蛋白组成三重植物蛋白，特别添加大豆肽与豌豆肽，并搭配透明质酸钠。每份两勺约 15 克，提供 8 克蛋白质，可用温水冲调，也可加入牛奶、果汁或谷物中搭配食用。",
  priceCny: 889,
  officialPriceCny: 889,
  salesText: "已售 1.4 万",
  collectionCount: 1958,
  badges: ["三重植物蛋白", "植物双肽", "900g 大罐装"],
  galleryMode: "poster",
  theme: {
    forest: "#1f5130",
    forestDeep: "#12361f",
    green: "#4f8a3c",
    greenSoft: "#eaf2e1",
    heroBg: "#f8f8ee",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41520_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_41520_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41520_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41520_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "蛋白加双肽，三重营养协同",
    description:
      "三重植物蛋白打底，加入大豆肽与豌豆肽，再搭配透明质酸钠，把每天的蛋白质补充做得更完整。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三重植物蛋白",
      description:
        "大豆分离蛋白、小麦蛋白与豌豆蛋白复配，三重植物蛋白添加量约 58.9%，提供 9 种人体必需氨基酸。",
    },
    {
      icon: "flask",
      title: "植物双肽 3:1",
      description:
        "特别添加大豆肽与豌豆肽，植物双肽添加量约 8.87%，按 3:1 配比；小分子肽，更易吸收。",
    },
    {
      icon: "droplets",
      title: "透明质酸钠",
      description:
        "每份（15 克）添加透明质酸钠约 42 毫克，在蛋白质之外，为日常营养补充多一份考虑。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "把蛋白质，补进一日三餐",
    description:
      "早晨冲一杯，或加入牛奶、果汁与谷物中；两勺约 15 克，200 毫升温水调匀即可。",
    note: "植物蛋白的价值，在于氨基酸组成与吸收利用。纽崔莱植物双肽蛋白粉以大豆、小麦、豌豆三重植物蛋白为基础，加入大豆肽与豌豆肽，900g 大罐装更适合长期日常补充。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & NUTRITION",
    title: "配方与营养",
    unit: "每份 15 克",
    note: "数据整理自官方包装营养成分表与产品信息；每份约两勺，具体以实际包装标示为准。",
    items: [
      { label: "蛋白质", value: "8.0 g", note: "NRV 13%，每份 15 克" },
      {
        label: "三重植物蛋白",
        value: "约 58.9%",
        note: "大豆、小麦、豌豆蛋白添加量",
      },
      { label: "植物双肽", value: "约 8.87%", note: "大豆肽与豌豆肽，3:1 配比" },
      { label: "透明质酸钠", value: "约 42 mg", note: "每份添加量" },
      { label: "糖", value: "0 g", note: "每份 15 克" },
      { label: "能量", value: "230 kJ", note: "每份 15 克" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、贮存条件和不适宜人群，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY PROTEIN RITUAL",
    title: "每天两勺，把营养补到位。",
    description: "从早餐的一杯开始，让蛋白质补充成为日常里顺手的一件事。",
  },
  specs: [
    { label: "商品编号", value: "41520" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱植物双肽蛋白粉900g" },
    { label: "净含量", value: "900g" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "大豆分离蛋白（大豆分离蛋白、磷脂）、麦芽糊精、大豆肽、小麦蛋白、豌豆蛋白、豌豆肽、透明质酸钠、二氧化硅、瓜尔胶、阿拉伯胶",
    },
    {
      label: "营养成分",
      value:
        "每份 15 克：能量 230kJ、蛋白质 8.0g、脂肪 0.6g、碳水化合物 4.2g、糖 0g、钠 150mg",
    },
    {
      label: "使用方法",
      value:
        "每日 1 次，每次 2 勺（约 15 克），用约 200 毫升温水调匀后饮用；也可加入牛奶、果汁、谷物、蔬菜等配合食用",
    },
    { label: "保存方法", value: "保持罐盖密封，贮存于室温阴凉干燥处" },
    { label: "保质期", value: "24 个月（生产日期和保质期至见罐底）" },
    { label: "食品生产许可证编号", value: "SC12744011600647" },
    {
      label: "不适宜人群",
      value: "婴幼儿、孕妇及哺乳期妇女不宜食用",
    },
    { label: "官方定价", value: "¥889.00" },
  ],
  usage:
    "每日 1 次，每次 2 勺（约 15 克）。先用约 200 毫升温水调匀后饮用；也可加入牛奶、果汁、谷物、蔬菜等食物中搭配食用。",
  storage:
    "保持罐盖密封，贮存于室温阴凉干燥处，避免阳光直射。开罐后请尽快食用，取用后及时盖紧罐盖。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品，不具备保健功能或疾病预防治疗功能。请放置于儿童触及不到的地方；对大豆、小麦、豌豆等成分过敏者慎用。透明质酸钠每日食用量不超过 200mg，本品每份（15 克）添加约 42mg。",
  suitableFor:
    "日常饮食蛋白质摄入不足、希望方便补充优质蛋白的成年人。",
  notSuitableFor:
    "婴幼儿、孕妇及哺乳期妇女不宜食用；对大豆、小麦、豌豆等成分过敏者慎用。",
  skus: [
    {
      id: "amway-plant-peptide-protein-41520-900g",
      name: "900g 罐装",
      subtitle: "固体饮料 · 三重植物蛋白加双肽",
      priceCny: 889,
      netContentText: "900g",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41520",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

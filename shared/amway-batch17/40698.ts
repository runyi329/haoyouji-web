import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40698_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40698";

export const amwayProduct40698: AmwayProduct = {
  key: "amway-product-40698",
  skuCode: "40698",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "心血管健康",
  name: "纽崔莱辅酶Q10维生素E软胶囊",
  shortName: "纽崔莱®辅酶Q10维生素E软",
  subtitle: "辅酶Q10，添萃维生素E",
  description:
    "配方以辅酶Q10和维生素E油为原料，辅以迷迭香提取物，装于软胶囊中。每粒含辅酶Q10 40毫克，净含量为414毫克/粒×60粒，每日1次、每次1粒，随餐食用。",
  priceCny: 429,
  officialPriceCny: 429,
  salesText: "已售 44417",
  collectionCount: 7237,
  badges: ["每粒40毫克", "维生素E", "迷迭香添萃"],
  galleryMode: "poster",
  theme: {
    forest: "#285c37",
    forestDeep: "#1c472a",
    green: "#6a9b38",
    greenSoft: "#edf5e4",
    heroBg: "#f7faed",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_40698_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_40698_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40698_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40698_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE · Q10",
    title: "辅酶Q10与维生素E的配方组合",
    description:
      "每粒含辅酶Q10 40毫克，配方添加维生素E和迷迭香提取物；官方资料介绍微生物发酵提取工艺。",
  },
  highlights: [
    {
      icon: "flask",
      title: "每粒40毫克辅酶Q10",
      description:
        "官方详情图标注每粒含辅酶Q10 40毫克，包装与详情页规格均为414毫克/粒×60粒。",
    },
    {
      icon: "leaf",
      title: "维生素E与迷迭香提取物",
      description:
        "配方原料包含维生素E油，辅料列有迷迭香提取物；具体配料及含量以包装标示为准。",
    },
    {
      icon: "flask",
      title: "微生物发酵提取工艺",
      description:
        "官方产品资料介绍微生物发酵提取工艺，产品规格及完整配料请以包装标示为准。",
    },
  ],
  story: {
    kicker: "NUTRILITE DAILY CARE",
    title: "一粒随餐，按标示食用",
    description:
      "用餐时取出随附的软胶囊，按包装标示服用1粒；把每日1次放进熟悉的生活节奏里。",
    note: "本品为保健食品，不是药物；每日食用量应按包装标示执行。与同类营养素同时食用不宜超过推荐量。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "每粒含量与产品规格",
    unit: "官方产品资料",
    note: "每粒辅酶Q10 40毫克来自官方详情图；其余信息整理自产品信息页，实际标示以包装为准。",
    items: [
      { label: "辅酶Q10", value: "40毫克/粒", note: "官方详情图标注" },
      { label: "维生素E", value: "维生素E油", note: "原料标示为d-α-生育酚、大豆油" },
      { label: "迷迭香提取物", value: "配方添加", note: "官方详情图标示，含量以包装为准" },
      { label: "净含量", value: "414毫克/粒×60粒", note: "每瓶60粒" },
      { label: "每日食用量", value: "1次，每次1粒", note: "随餐食用" },
      { label: "保质期", value: "24个月", note: "生产日期与保质期至见包装瓶底" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、保存方法、不适宜人群与保健食品边界，请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "食用提醒",
  },
  closing: {
    kicker: "NUTRILITE · Q10",
    title: "让每日补充，回到清晰规格",
    description: "每粒40毫克辅酶Q10，60粒装；每日1次、每次1粒，随餐食用。",
  },
  specs: [
    { label: "商品编号", value: "40698" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱辅酶Q10维生素E软胶囊" },
    { label: "净含量", value: "414毫克/粒×60粒" },
    { label: "产品类型", value: "保健食品（软胶囊）" },
    { label: "每粒辅酶Q10", value: "40毫克/粒" },
    {
      label: "原料",
      value: "辅酶Q10、维生素E油（d-α-生育酚、大豆油）",
    },
    {
      label: "辅料",
      value: "米糠油、明胶、甘油、蜂蜡、磷脂、纯化水、迷迭香提取物、焦糖色",
    },
    { label: "保健食品批准号", value: "国食健注G20200355" },
    { label: "适宜人群", value: "免疫力低下者、易疲劳者" },
    { label: "不适宜人群", value: "少年儿童、孕妇、乳母、过敏体质人群" },
    { label: "食用方法", value: "每日1次，每次1粒，随餐食用" },
    {
      label: "保存方法",
      value: "保持瓶盖封闭，冷藏或贮存于30℃以下的阴凉干燥处",
    },
    { label: "保质期", value: "24个月" },
    { label: "执行标准", value: "Q/ALZG 1307S" },
    { label: "生产企业", value: "安利（中国）日用品有限公司" },
    { label: "官方定价", value: "¥429.00" },
  ],
  usage: "每日1次，每次1粒，随餐食用。",
  storage: "保持瓶盖封闭，冷藏或贮存于30℃以下的阴凉干燥处。",
  warning:
    "本品为保健食品，不是药物，不能代替药物治疗疾病。适宜人群以外的人群不推荐食用本品；本品添加了营养素，与同类营养素同时食用不宜超过推荐量；服用治疗药物的人群食用本品时应向医生咨询；置于儿童不易触及处。",
  suitableFor: "官方标示：免疫力低下者、易疲劳者。",
  notSuitableFor: "少年儿童、孕妇、乳母、过敏体质人群不推荐食用。",
  skus: [
    {
      id: "amway-product-40698-414mg-60",
      name: "纽崔莱辅酶Q10维生素E软胶囊",
      subtitle: "414毫克/粒×60粒 · 每粒辅酶Q10 40毫克",
      priceCny: 429,
      netContentText: "414毫克/粒×60粒",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40698",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

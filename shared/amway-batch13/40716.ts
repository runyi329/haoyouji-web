import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40716_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40716";

export const amwayProduct40716: AmwayProduct = {
  key: "amway-product-40716",
  skuCode: "40716",
  status: "preview",
  brand: "必速",
  brandEn: "PURSUE",
  category: "消毒护理",
  name: "必速®多用途消毒剂",
  shortName: "多用途消毒剂",
  subtitle: "一瓶多用，清新草本香",
  description:
    "以苯扎氯铵为主要有效成分，搭配清新草本迷迭香气味，适用于家居用品、衣物织物及个人用品消毒。根据使用对象按官方比例稀释，并按对应时长完成处理与清洗。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "已售 5575",
  collectionCount: 1520,
  badges: ["1瓶多用", "无毒级配方", "清新草本香"],
  galleryMode: "poster",
  theme: {
    forest: "#1d3f73",
    forestDeep: "#142d50",
    green: "#3574b8",
    greenSoft: "#eaf2fb",
    heroBg: "#f4f8fd",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40716_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40716_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40716_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40716_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY PURSUE",
    title: "一瓶多用，按场景分步处理",
    description:
      "家居用品、衣物织物与个人用品，按官方稀释比例和时长使用；完整皮肤消毒使用 1:40 比例。",
  },
  highlights: [
    {
      icon: "package",
      title: "一瓶应对多种场景",
      description:
        "可用于地板、桌椅等家居用品，以及衣物、床铺等织物和个人用品；完整皮肤消毒需按单独比例使用。",
    },
    {
      icon: "shield",
      title: "无毒级配方",
      description:
        "官方图示标注实际无毒级配方，主要有效成分为苯扎氯铵；仍请按包装标示稀释使用。",
    },
    {
      icon: "leaf",
      title: "清新草本迷迭香",
      description:
        "官方详情图称为清新草本迷迭香气味，用后留香，并注明去除异味。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "让日常消毒，有清楚的步骤",
    description:
      "从地板、桌椅到衣物与玩具，按对象完成稀释、处理与清洗，把每一步做得有条理。",
    note: "必速多用途消毒剂以苯扎氯铵为主要有效成分，搭配清新草本迷迭香气味；用多少水、处理多久，都可以按官方图示查对。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "关键使用信息",
    unit: "官方标示",
    note: "信息整理自官方详情图。1瓶盖=20ml；杀菌率以图示实验条件为准，不代表所有使用条件的效果。",
    items: [
      { label: "规格", value: "1L/瓶", note: "官方详情图规格信息" },
      { label: "主要有效成分", value: "苯扎氯铵", note: "官方详情图产品信息" },
      { label: "产品气味", value: "清新草本迷迭香", note: "官方详情图产品信息" },
      {
        label: "图示实验杀菌率",
        value: "99.999%",
        note: "经第三方检测机构测试；1:100稀释对金黄色葡萄球菌、大肠杆菌、白色念珠菌、肺炎克雷伯氏菌；1:40稀释对铜绿假单胞菌",
      },
      {
        label: "家居及个人用品消毒",
        value: "稀释比例 1:100",
        note: "浸泡或擦洗5分钟后用清水洗净；衣物织物同样按1:100稀释处理5分钟，再按常规方法清洗",
      },
      {
        label: "完整皮肤消毒",
        value: "稀释比例 1:40",
        note: "冲洗或涂擦3分钟后，用清水冲净",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用前请确认消毒对象、稀释比例与处理时长；保存条件以包装标示为准。",
    usageTitle: "怎么稀释与使用",
    storageTitle: "怎么保存",
    warningTitle: "使用时注意",
  },
  closing: {
    kicker: "A CLEAR DAILY ROUTINE",
    title: "日常消毒，按步骤来。",
    description: "从家居用品到衣物织物，按对象稀释使用，每一步都有官方说明可依。",
  },
  specs: [
    { label: "商品编号", value: "40716" },
    { label: "品牌", value: "必速 PURSUE" },
    { label: "产品名称", value: "必速®多用途消毒剂" },
    { label: "净含量", value: "1L/瓶" },
    { label: "产品类型", value: "消毒剂" },
    { label: "主要有效成分", value: "苯扎氯铵" },
    { label: "产品气味", value: "清新草本迷迭香" },
    {
      label: "使用范围",
      value: "家居用品、衣物织物、个人用品及完整皮肤消毒",
    },
    {
      label: "使用方法",
      value: "家居用品、衣物织物及个人用品按1:100稀释，浸泡或擦洗5分钟后按对应方法清洗；完整皮肤按1:40稀释，冲洗或涂擦3分钟后用清水冲净",
    },
    {
      label: "稀释量参考",
      value: "1瓶盖=20ml；1:100可按1.5瓶盖加3L水稀释；衣物直接机洗为3瓶盖，按6L水浸泡",
    },
    {
      label: "保存方法",
      value: "官方详情图未列明具体保存条件，以包装标示为准；使用后密封，置于儿童无法触及处",
    },
    { label: "官方定价", value: "¥75.00" },
  ],
  usage:
    "家居用品、衣物织物和个人用品消毒：按1:100稀释，浸泡或擦洗5分钟后，家居及个人用品用清水洗净，衣物按正常洗涤程序机洗或手洗。完整皮肤消毒：按1:40稀释，用于完整皮肤需要消毒的部位，冲洗或涂擦3分钟后用清水冲净。",
  storage:
    "官方资料未列明具体保存条件，请以包装标示为准；使用后密封，置于儿童无法触及处。",
  warning:
    "请按包装标示的使用范围和稀释比例使用，处理结束后按要求清洗；避免入眼，置于儿童无法触及处。皮肤消毒仅限官方图示的完整皮肤。",
  suitableFor:
    "需要进行家居用品、衣物织物、个人用品及完整皮肤日常消毒的人群。",
  notSuitableFor:
    "官方资料未列明不适宜人群，具体限制以包装标示为准；皮肤消毒仅限完整皮肤，请勿超范围使用。",
  skus: [
    {
      id: "amway-product-40716-1L",
      name: "1L/瓶 单瓶装",
      subtitle: "苯扎氯铵 · 清新草本迷迭香",
      priceCny: 75,
      netContentText: "1L/瓶",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40716",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

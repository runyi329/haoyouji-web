import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41743_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41743";

export const amwayProduct41743: AmwayProduct = {
  key: "amway-product-41743",
  skuCode: "41743",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "雅姿",
  name: "雅姿甜橙精油",
  shortName: "甜橙精油",
  subtitle: "甜橙果香，基础油调配",
  description:
    "以甜橙果皮为原料，原材料产地为巴西或美国，采用蒸馏工艺萃取，香型为元气柑橘香。15mL 单方精油，可搭配基础油按建议稀释使用，具体使用方法与保存要求请以包装标示为准。",
  priceCny: 348,
  officialPriceCny: 348,
  salesText: "已售 974",
  collectionCount: 22,
  badges: ["单方精油", "元气柑橘香", "蒸馏萃取"],
  galleryMode: "poster",
  theme: {
    forest: "#75451f",
    forestDeep: "#4a2a14",
    green: "#b86c22",
    greenSoft: "#fbe9d6",
    heroBg: "#fff7ef",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41743_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41743_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41743_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41743_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一份清晰的甜橙香气",
    description:
      "从原料产地、萃取部位到香型，把甜橙精油的资料与使用边界写清楚。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "甜橙果皮萃取",
      description:
        "植物品种为甜橙，萃取部位为果皮；官方标注原材料产地为巴西 / 美国。",
    },
    {
      icon: "droplets",
      title: "蒸馏工艺与柑橘香",
      description:
        "采用蒸馏工艺萃取，香型为元气柑橘香；不同批次的香气可能略有差异。",
    },
    {
      icon: "package",
      title: "基础油调配使用",
      description:
        "单方精油不直接涂抹于肌肤，需搭配基础油稀释。官方示例为每 10mL 雅姿超萃菁纯精华油加入 1–2 滴甜橙精油。",
    },
  ],
  story: {
    kicker: "AROMA ESSENTIAL",
    title: "把甜橙香气，落在具体的日常里",
    description:
      "琥珀色瓶中装着一份甜橙柑橘香。官方资料从果皮与蒸馏工艺讲起，为日常调香提供明确的原料与香型信息。",
    note: "这款 15mL 单方精油的重点，是清晰的植物来源、果皮萃取部位与柑橘香型；搭配基础油时，请先确认稀释比例与个人肤质是否适合。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT INFORMATION",
    title: "原料与产品规格",
    unit: "官方标示",
    note: "原料及规格整理自官方详情图与包装；具体批次、包装版本与完整成分以实物标示为准。",
    items: [
      { label: "核心成分", value: "橙皮油", note: "完整成分以包装标示为准" },
      { label: "净含量", value: "15mL", note: "单方精油" },
      { label: "原料产地", value: "巴西 / 美国", note: "官方标示，具体批次以包装为准" },
      { label: "萃取部位", value: "果皮", note: "植物品种为甜橙" },
      { label: "萃取工艺", value: "蒸馏工艺", note: "官方精油身份卡标注" },
      { label: "产品类型", value: "单方精油", note: "仅限外用，不可内服" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU USE",
    title: "使用须知",
    description: "使用前请确认稀释方法、保存要求与注意事项。",
    usageTitle: "怎么调配",
    storageTitle: "怎么保存",
    warningTitle: "使用边界",
  },
  closing: {
    kicker: "A CLEAR AROMA CHOICE",
    title: "香气可以具体，使用更需谨慎。",
    description: "按包装建议稀释，关注用量与防晒，让每一次使用都从清楚的说明开始。",
  },
  specs: [
    { label: "商品编号", value: "41743" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿甜橙精油" },
    { label: "净含量", value: "15mL" },
    { label: "产品类型", value: "单方精油" },
    { label: "成分", value: "橙皮油（完整成分以包装标示为准）" },
    { label: "植物品种", value: "甜橙" },
    { label: "原料产地", value: "巴西 / 美国（具体批次以包装标示为准）" },
    { label: "萃取部位", value: "果皮" },
    { label: "萃取工艺", value: "蒸馏工艺" },
    { label: "香型", value: "元气柑橘香" },
    {
      label: "使用方法",
      value:
        "不直接涂抹于肌肤，需搭配基础油按建议比例稀释；官方示例为每 10mL 雅姿超萃菁纯精华油加入 1–2 滴甜橙精油",
    },
    {
      label: "保存方法",
      value: "于干燥阴凉处储存，避免高温和阳光直射；置于儿童不易取得之处",
    },
    {
      label: "注意事项",
      value:
        "仅限外用，严禁口服、入眼及接触开放性伤口；甜橙精油具光敏性；6 岁以下儿童、孕妇和哺乳期妇女、高血压、肾病、癫痫、皮肤破损者勿用",
    },
    { label: "官方定价", value: "¥348.00" },
  ],
  usage:
    "单方精油不得直接涂抹于肌肤，需搭配基础油并按建议稀释。官方示例为每 10mL 雅姿超萃菁纯精华油加入 1–2 滴甜橙精油，充分混合后使用。易敏肤质或初次使用者建议先进行皮肤敏感测试；甜橙精油具光敏性，建议晚上使用，白天需注意防晒。",
  storage:
    "于干燥阴凉处储存，避免高温和阳光直射；请置于儿童不易取得之处。",
  warning:
    "仅限外用，严禁口服、入眼及接触开放性伤口。如不慎入眼，请立即用大量清水冲洗；如误入口，请勿自行灌水或催吐，建议及时就医处理。如出现持续或明显皮肤不适，请停止使用。本品请勿靠近火源，并置于儿童不易取得之处。",
  suitableFor:
    "适合按包装建议搭配基础油使用的成年消费者；初次使用者或敏感肌应先进行皮肤敏感测试。",
  notSuitableFor:
    "6 岁以下儿童、孕妇和哺乳期妇女、高血压、肾病、癫痫、皮肤破损者勿用。仅限外用，不可内服。",
  skus: [
    {
      id: "amway-product-41743-15ml",
      name: "15mL 正装",
      subtitle: "单方精油 · 元气柑橘香",
      priceCny: 348,
      netContentText: "15mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41743",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

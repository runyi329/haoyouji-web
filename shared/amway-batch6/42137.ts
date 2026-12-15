import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42137_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42137";

export const amwayHairComb42137: AmwayProduct = {
  key: "amway-hair-comb-42137",
  skuCode: "42137",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "其他",
  name: "丝婷洗发按摩梳",
  shortName: "丝婷洗发按摩梳",
  subtitle: "一梳净彻，一按舒缓",
  description:
    "以硅胶软齿代替指尖，洗发时帮助洗发水起泡，把泡沫带到发际线、头顶、发尾与后脑勺；加长加宽的梳齿，起泡、洗头、按摩一把完成。杏粉色硅胶机身约 85×85×68mm，握环贴合手部弧度，湿手拿捏也不打滑。",
  priceCny: 48,
  officialPriceCny: 48,
  salesText: "已售 958",
  collectionCount: 182,
  badges: ["软齿硅胶", "加长加宽梳齿", "分区清洁"],
  galleryMode: "poster",
  theme: {
    forest: "#543b45",
    forestDeep: "#38262e",
    green: "#b8837f",
    greenSoft: "#f5e5e0",
    heroBg: "#fcf4ef",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42137_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42137_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42137_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42137_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SATINIQUE",
    title: "一把梳子，替指尖完成洗头",
    description:
      "软齿、宽齿与握环三处细节，让洗发时的起泡、清洁与按摩更顺手。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "软齿硅胶，以梳代指",
      description:
        "硅胶软齿圆润有弹性，官方资料称其不伤头皮；洗发时以梳代指，帮助泡沫走到发际线与头顶，减少指甲直接抓挠。",
    },
    {
      icon: "sparkles",
      title: "加长加宽梳齿",
      description:
        "梳齿加长加宽，齿距较宽，湿发时不易把头发缠在齿间；起泡、洗头、按摩多功能合一，一把就能完成。",
    },
    {
      icon: "heart",
      title: "贴合手部弧度",
      description:
        "机身按手部弧度设计，掌心贴住梳背、手指穿过握环，湿手洗发时掌控不滑手。",
    },
  ],
  story: {
    kicker: "WASH DAY RITUAL",
    title: "洗头这件小事，也可以有点章法",
    description:
      "温水把头发打湿，洗发水在掌心揉开，拿起梳子从发际线开始，一路按到头顶、发尾和后脑勺；泡沫在齿间慢慢变多，冲净后头发顺下来，头皮也松快一些。",
    note: "丝婷洗发按摩梳用一把硅胶梳替代指尖：软齿贴合头皮，宽齿减少缠绕，握环保留手感。按发际线、头顶、发尾、后脑勺分区慢慢梳，洗发水起泡更均匀，洗完也不容易打结。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "产品规格与细节",
    unit: "官方参数",
    note: "参数整理自官方详情长图；尺寸为官方标示，实际以包装标示为准。",
    items: [
      { label: "材质", value: "硅胶", note: "软齿设计，触感柔和" },
      { label: "颜色", value: "杏粉色", note: "官方详情图标示" },
      { label: "尺寸", value: "85×85×68mm", note: "长×宽×高，官方标示" },
      {
        label: "梳齿",
        value: "加长加宽",
        note: "起泡、洗头、按摩多功能合一",
      },
      { label: "握持", value: "贴合手部弧度", note: "握环设计，掌控不滑手" },
      {
        label: "分区手法",
        value: "4 部曲",
        note: "发际线、头顶、发尾、后脑勺",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、清洁存放与注意事项，使用前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与存放",
    warningTitle: "要注意什么",
  },
  closing: {
    kicker: "A CLEANER WASH",
    title: "把洗头，梳成一件顺手的事。",
    description: "一把软齿梳，让泡沫走到该去的地方。",
  },
  specs: [
    { label: "商品编号", value: "42137" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷洗发按摩梳" },
    { label: "净含量", value: "1 件" },
    { label: "产品类型", value: "洗发按摩梳（硅胶洗头刷）" },
    { label: "材质", value: "硅胶" },
    { label: "颜色", value: "杏粉色" },
    { label: "产品尺寸", value: "85×85×68mm" },
    {
      label: "梳齿特点",
      value: "软齿硅胶、加长加宽梳齿，起泡、洗头、按摩多功能合一",
    },
    {
      label: "使用方法",
      value:
        "头发浸湿后涂上洗发水，短发左右上下刷洗，长发先梳顺再低头顺着发丝上下刷洗；按发际线、头顶、发尾、后脑勺分区清洁，请勿在头部打转",
    },
    {
      label: "保存方法",
      value: "使用后以清水冲净齿间泡沫，置于通风处晾干；长期不用时收纳于干燥处，避免阳光直射与高温",
    },
    { label: "官方定价", value: "¥48.00" },
  ],
  usage:
    "头发充分浸湿后涂上洗发水；短发可将梳子放在头部左右、上下刷洗，长发先梳顺头发，再低头顺着发丝上下刷洗。按发际线、头顶、发尾、后脑勺分区清洁，最后以清水冲净。使用时请勿在头部打转，以免刷齿与头发打结。",
  storage:
    "使用后用清水冲净齿间残留泡沫，甩去水分，置于通风处自然晾干；长期不用时收纳于干燥处，避免阳光直射与高温。官方页面未标注专用清洁剂，具体清洁方式以包装标示为准。",
  warning:
    "仅供洗发时辅助清洁与按摩使用，请勿用于头皮有破损、红肿或明显不适的部位；如使用中出现不适，请暂停使用。湿发时动作宜轻，头发打结处请先梳顺，不要用力拉扯；请勿在头部打转，以免刷齿与头发打结。请置于儿童不易触及的地方。",
  suitableFor:
    "希望洗发时减少指甲直接接触头皮、让洗发水更均匀起泡的人群；短发与长发均可按对应手法使用，也适合作为丝婷洗发产品的搭配工具。",
  notSuitableFor:
    "头皮有伤口、红肿或明显不适者暂不建议使用；对硅胶材质敏感者慎用。",
  skus: [
    {
      id: "amway-hair-comb-42137",
      name: "洗发按摩梳 1 件",
      subtitle: "杏粉色硅胶 · 软齿宽齿",
      priceCny: 48,
      netContentText: "1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42137",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

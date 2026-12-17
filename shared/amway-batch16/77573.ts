import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_77573_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/77573";

export const amwayProduct77573: AmwayProduct = {
  key: "amway-product-77573",
  skuCode: "77573",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "体重管理",
  name: "纽崔莱型体乐",
  shortName: "纽崔莱型体乐",
  subtitle: "番红花籽油来源CLA",
  description:
    "纽崔莱型体乐为美国原产普通食品，120粒/瓶，每4粒约含来自番红花籽油的共轭亚油酸900mg和柑橘生物类黄酮60mg。建议每日两次、每次四粒，置于阴凉干燥处；产品图文及食用信息以包装标示为准。",
  priceCny: 336,
  officialPriceCny: 336,
  salesText: "已售 2048",
  collectionCount: 3177,
  badges: ["120粒/瓶", "每4粒 CLA 约900mg", "美国原产"],
  galleryMode: "poster",
  theme: {
    forest: "#2E6A46",
    forestDeep: "#1B4832",
    green: "#79A84A",
    greenSoft: "#ECF5E5",
    heroBg: "#F7FAF1",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_77573_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_77573_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_77573_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_77573_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE DAILY FORMULA",
    title: "每份四粒，成分与用量明确",
    description:
      "一份为4粒，包装标示共轭亚油酸约900mg、柑橘生物类黄酮约60mg；建议每天分两次食用。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "番红花籽油来源",
      description:
        "官方资料标示，配方中的共轭亚油酸来自番红花籽油；每4粒约含900mg。",
    },
    {
      icon: "flask",
      title: "每份成分信息",
      description:
        "每4粒还约含柑橘生物类黄酮60mg；一份为4粒，约2.396克。",
    },
    {
      icon: "package",
      title: "120粒/瓶",
      description:
        "每瓶含30份食用量，包装标示建议每日两次、每次四粒。",
    },
  ],
  story: {
    kicker: "A DAILY ROUTINE",
    title: "为日常体重管理留一份规律",
    description:
      "将每日两次、每次四粒的安排放进饮食与运动节奏中，按包装标示食用。",
    note:
      "官方问答将本品列为普通食品，面向希望额外补充共轭亚油酸的人群；产品资料提示应在均衡饮食与适量运动的基础上安排日常体重管理。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "每份成分与包装信息",
    unit: "每食用份量 4 粒（2.396克）",
    note:
      "信息整理自官方详情长图的产品标签；包装可能更新，实际标示以到货实物为准。",
    items: [
      {
        label: "共轭亚油酸",
        value: "约900mg",
        note: "每4粒，来自番红花籽油",
      },
      {
        label: "柑橘生物类黄酮",
        value: "60mg",
        note: "每4粒",
      },
      {
        label: "食用份量",
        value: "4粒",
        note: "约2.396克",
      },
      {
        label: "每瓶食用份数",
        value: "30份",
        note: "包装标示",
      },
      {
        label: "净含量",
        value: "120粒/瓶",
        note: "官方规格",
      },
      {
        label: "建议用量",
        value: "每日2次",
        note: "每次4粒",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品为安利海外购普通食品；用量、保存条件、适宜与不适宜人群，请在下单前确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A BALANCED ROUTINE",
    title: "均衡饮食与适量运动，按规律食用。",
    description:
      "每份四粒，按每日两次的包装建议食用；具体食用与保存条件以瓶身标示为准。",
  },
  specs: [
    { label: "商品编号", value: "77573" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱型体乐" },
    { label: "净含量", value: "120粒/瓶" },
    { label: "产品类型", value: "普通食品（软胶囊）" },
    {
      label: "主要配料",
      value:
        "番红花籽油、凝胶、甘油、上光剂、柑橘生物类黄酮、乳化剂（大豆卵磷脂）、焦糖；完整配料以包装标示为准",
    },
    {
      label: "每4粒约含",
      value: "共轭亚油酸900mg（来自番红花籽油）、柑橘生物类黄酮60mg",
    },
    { label: "食用方法", value: "每日两次，每次四粒" },
    { label: "保存方法", value: "置于阴凉干燥处；最佳食用日期请参照瓶底" },
    { label: "原产地", value: "美国" },
    { label: "过敏原提示", value: "产品可能含有微量大豆及亚硫酸盐成分" },
    { label: "包装提示", value: "新老包装随机发货，实际以到货包装为准" },
    { label: "官方定价", value: "¥336.00" },
  ],
  usage:
    "建议每日两次，每次四粒。请按包装标示食用；每份为4粒，产品包装可能更新，以到货实物为准。",
  storage:
    "置于阴凉干燥处。最佳食用日期请参照瓶底；其他贮存要求以包装标示为准。",
  warning:
    "本品为普通食品，不具备保健功能或疾病预防、治疗功能，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。婴幼儿、孕妇及乳母不宜食用；配料表提示产品可能含有微量大豆及亚硫酸盐成分，对相关成分敏感者请以包装标示为准。",
  suitableFor:
    "希望额外补充共轭亚油酸，并配合均衡饮食及适量运动进行日常体重管理的成年人。",
  notSuitableFor:
    "婴幼儿、孕妇及乳母不宜食用；对配料或可能含有的大豆、亚硫酸盐成分敏感者请慎用并以包装标示为准。",
  skus: [
    {
      id: "amway-product-77573-120",
      name: "120粒/瓶",
      subtitle: "普通食品 · 每次4粒",
      priceCny: 336,
      netContentText: "120粒/瓶",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=77573",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

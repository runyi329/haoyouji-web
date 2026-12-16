import type { AmwayProduct } from '../amway-products';
import { AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE } from './shared';

const AMWAY_40830_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40830";

export const amwayProduct40830: AmwayProduct = {
  key: "amway-product-40830",
  skuCode: "40830",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "唇妆",
  name: "雅姿臻萃炫色唇膏蜜桃色(柔雾)",
  shortName: "臻萃炫色唇膏",
  subtitle: "蜜桃色柔雾，温婉日常",
  description:
    "SKU 40830 为雅姿臻萃炫色唇膏蜜桃色（柔雾）。官方详情图将其标示为“蜜桃色·温婉日常”，净含量为 3.8g；新旧包装随机发货，具体以到货实物为准。",
  priceCny: 210,
  officialPriceCny: 210,
  salesText: "已售 547",
  collectionCount: 41,
  badges: ["蜜桃色", "柔雾质地", "3.8g"],
  galleryMode: "poster",
  theme: {
    forest: "#6b2636",
    forestDeep: "#3a1520",
    green: "#c96579",
    greenSoft: "#f9e4e7",
    heroBg: "#fff8f8",
  },
  galleryImages: Array.from(
    { length: 11 },
    (_, index) => `${AMWAY_40830_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40830_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40830_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40830_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "OFFICIAL PRODUCT NOTES",
    title: "色号、质地与包装信息",
    description:
      "本页仅整理官方 PDP 与详情长图中可确认的信息：蜜桃色、柔雾质地、3.8g 净含量及包装标示的使用方式。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "蜜桃色",
      description:
        "官方详情图标示编号 40830 为蜜桃色，并以“温婉日常”描述该色号。",
    },
    {
      icon: "droplets",
      title: "柔雾质地",
      description:
        "官方名称、包装与详情展示均标示为“柔雾”，对应本 SKU 的质地信息。",
    },
    {
      icon: "package",
      title: "雅姿小方管",
      description:
        "官方注释说明“雅姿小方管”是雅姿臻萃炫色唇膏的昵称；本 SKU 对应白色方管包装。",
    },
  ],
  story: {
    kicker: "OFFICIAL DETAILS",
    title: "蜜桃色柔雾，小方管唇膏",
    description:
      "这款唇膏的官方名称已明确色号与质地：蜜桃色（柔雾）。详情长图同步展示了其色号编号、包装信息及使用说明。",
    note:
      "官方详情图显示新旧包装随机发货，包装焕新、品质如一。色号、包装外观及完整成分信息请以到货实物和包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "SKU 40830 核对信息",
    unit: "官方标示",
    note:
      "以下信息依据官方 PDP、详情长图与包装展示整理；新旧包装可能同时流通，完整信息以包装标示或官方说明为准。",
    items: [
      { label: "商品编号", value: "40830", note: "官方 PDP 标示" },
      { label: "色号", value: "蜜桃色", note: "详情图标示“编号 40830 蜜桃色”" },
      { label: "质地", value: "柔雾", note: "官方名称及包装标示" },
      { label: "净含量", value: "3.8g", note: "新旧包装展示均有标示" },
      {
        label: "使用方式",
        value: "旋出 1–2mm 膏体",
        note: "轻涂于唇部，直至均匀覆盖唇部",
      },
      {
        label: "包装提示",
        value: "新旧包装随机发货",
        note: "官方详情图标示“包装焕新，品质如一”",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买与使用提示",
    description:
      "下单前请确认色号、质地与包装提示；使用、储存及注意事项请以包装标示和官方说明为准。",
    usageTitle: "使用方法",
    storageTitle: "储存方法",
    warningTitle: "外用注意事项",
  },
  closing: {
    kicker: "COLOR AND FINISH",
    title: "以官方色号和包装标示为准",
    description:
      "本 SKU 为蜜桃色（柔雾）唇膏。新旧包装随机发货，色号、完整成分和其他产品信息请以到货实物及包装标示为准。",
  },
  specs: [
    { label: "商品编号", value: "40830" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿臻萃炫色唇膏蜜桃色(柔雾)" },
    { label: "官方分类", value: "时尚美妆 / 唇妆" },
    { label: "色号", value: "蜜桃色（编号 40830）" },
    { label: "质地", value: "柔雾" },
    { label: "净含量", value: "3.8g" },
    { label: "产品类型", value: "唇膏" },
    { label: "包装说明", value: "新旧包装随机发货，包装焕新、品质如一" },
    {
      label: "使用方法",
      value: "轻轻旋出 1–2mm 膏体，轻涂于唇部，直至均匀覆盖唇部",
    },
    {
      label: "储存方法",
      value: "请按包装标示条件储存，避免冷冻或阳光直射",
    },
    {
      label: "外用注意",
      value: "仅限外用；如有不适，请暂停使用；对本品成分过敏者请勿使用",
    },
    { label: "官方定价", value: "¥210" },
  ],
  usage:
    "轻轻旋出 1–2mm 膏体，轻涂于唇部，直至均匀覆盖唇部。",
  storage:
    "请按包装标示条件储存，避免冷冻或阳光直射；新旧包装随机发货，具体以到货实物标示为准。",
  warning:
    "仅限外用。如有不适，请暂停使用。对本品所列成分过敏者请勿使用。",
  suitableFor:
    "需要蜜桃色、柔雾质地唇妆的使用者；使用前请结合个人皮肤状况和包装说明判断。",
  notSuitableFor:
    "对本品所列成分过敏者不建议使用；如有不适，请停止使用。",
  skus: [
    {
      id: "amway-product-40830-peach-matte",
      name: "蜜桃色（柔雾）",
      subtitle: "3.8g 雅姿小方管唇膏",
      priceCny: 210,
      netContentText: "3.8g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40830",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE,
  },
};

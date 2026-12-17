import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42094_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42094";

export const amwayProduct42094: AmwayProduct = {
  key: "amway-product-42094",
  skuCode: "42094",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿美肤沙龙多功能纸巾盒",
  shortName: "雅姿美肤沙龙多功能纸巾盒",
  subtitle: "分区收纳，抽取顺滑",
  description:
    "雅姿美肤沙龙多功能纸巾盒采用亚克力材质，以黑色底盒搭配透明波浪亚克力，兼具纸巾抽取与小物件收纳。适用于梳妆区域与接待区域，可将化妆棉、棉签及常用小工具放在收纳区域。",
  priceCny: 98,
  officialPriceCny: 98,
  salesText: "已售 22",
  collectionCount: 104,
  badges: ["一盒双用", "分区收纳", "1.4cm抽口"],
  galleryMode: "poster",
  theme: {
    forest: "#574b40",
    forestDeep: "#322c28",
    green: "#ad8859",
    greenSoft: "#f1e8dc",
    heroBg: "#f7f3ec",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42094_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42094_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42094_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42094_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY TISSUE BOX",
    title: "纸巾与小物件，各有收纳位置",
    description:
      "一盒双用、分区收纳，搭配黑色底盒与透明波浪亚克力，为梳妆区域和接待区域留出整洁的桌面。",
  },
  highlights: [
    {
      icon: "package",
      title: "一盒双用，分区收纳",
      description:
        "纸巾抽取与收纳区域分开设置，可整理化妆棉、棉签与常用小工具，减少桌面翻找。",
    },
    {
      icon: "sparkles",
      title: "1.4cm 光滑抽口",
      description:
        "官方详情图标注抽口宽度为 1.4cm，强调抽取顺滑、不易卡顿的取用体验。",
    },
    {
      icon: "heart",
      title: "透明波浪亚克力",
      description:
        "黑色底盒搭配透明波浪亚克力，外立面印有 ARTISTRY 字样，适合梳妆区域与接待区域的桌面陈列。",
    },
  ],
  story: {
    kicker: "A TIDIER DESKTOP",
    title: "把日常取用，放回整齐的位置",
    description:
      "梳妆台上，纸巾与化妆棉、棉签和小工具各有收纳位置。伸手取用，让桌面整理变得简单有序。",
    note: "官方资料将本产品定位为一体式整合纸巾、棉签与化妆棉收纳。黑色底盒与透明波浪亚克力的组合，把实用收纳与桌面陈列放进同一件用品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、尺寸与收纳设计",
    unit: "1 件",
    note: "材质、颜色与尺寸整理自官方产品参数图；产品尺寸为手工测量，存在少许误差。",
    items: [
      { label: "产品材质", value: "亚克力", note: "官方产品参数图标示" },
      { label: "产品颜色", value: "黑色底盒、透明波浪亚克力", note: "官方产品参数图标示" },
      { label: "产品规格", value: "253 × 90 × 128 mm", note: "手工测量，存在少许误差" },
      { label: "纸巾抽口", value: "宽度 1.4cm", note: "官方常见问题说明标注为光滑抽口" },
      { label: "收纳区域", value: "可放化妆棉、棉签等", note: "官方详情图还展示小工具收纳场景" },
      { label: "包装数量", value: "1 件", note: "官方商品页规格数量；随附配件以包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "下单前请确认收纳需求与尺寸；官方详情图未列明专用保存方法和使用注意事项，具体以包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么放",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A TIDIER SPACE",
    title: "让桌面，收纳有序。",
    description:
      "纸巾与常用小物件各有位置，为梳妆区域与接待区域留出整洁、从容的桌面。",
  },
  specs: [
    { label: "商品编号", value: "42094" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿美肤沙龙多功能纸巾盒" },
    { label: "净含量", value: "1 件" },
    { label: "产品类型", value: "纸巾盒（多功能收纳用品）" },
    { label: "使用方法", value: "按包装标示用于纸巾抽取与小物件收纳；具体取放与安装方式以包装标示为准" },
    { label: "保存方法", value: "官方详情图未列明专用保存方法，具体以包装标示为准" },
    { label: "官方定价", value: "¥98.00" },
    { label: "产品材质", value: "亚克力" },
    { label: "产品颜色", value: "黑色底盒、透明波浪亚克力" },
    { label: "产品规格", value: "253 × 90 × 128 mm" },
    { label: "尺寸说明", value: "产品尺寸为手工测量，存在少许误差" },
    { label: "纸巾抽口", value: "宽度 1.4cm" },
    { label: "适用场景", value: "梳妆区域、接待区域的桌面收纳" },
    { label: "随附配件与套装", value: "以包装标示为准" },
  ],
  usage:
    "用于纸巾抽取及化妆棉、棉签、小工具等日常小物件的收纳。官方详情图未列明专用取放、清洁步骤或安装方法，具体以包装标示为准。",
  storage:
    "官方详情图未列明专用保存方法，具体保存与清洁条件请以包装标示为准。",
  warning:
    "官方详情图未列明专门使用注意事项，请按包装标示使用。产品尺寸为手工测量，存在少许误差。",
  suitableFor:
    "希望在梳妆区域、接待区域整理纸巾与常用小物件，改善桌面收纳的人。",
  notSuitableFor:
    "官方详情图未列明不适用人群或场景；请先确认收纳需求与产品尺寸，具体使用条件以包装标示为准。",
  skus: [
    {
      id: "amway-product-42094-main",
      name: "雅姿美肤沙龙多功能纸巾盒 · 1 件",
      subtitle: "亚克力材质 · 一盒双用",
      priceCny: 98,
      netContentText: "1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42094",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

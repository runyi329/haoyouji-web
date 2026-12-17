import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42093_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42093";

export const amwayProduct42093: AmwayProduct = {
  key: "amway-product-42093",
  skuCode: "42093",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿美肤沙龙高级收纳盘",
  shortName: "雅姿美肤沙龙高级收纳盘",
  subtitle: "雅致收纳，从容陈列",
  description:
    "雅姿美肤沙龙高级收纳盘以细腻 PU 皮革为内衬，外框采用防水密胶材质，表面光滑，日常使用后可用软布擦拭清洁。米色与棕色两种配色随机发货，可用于化妆品、护肤用品与美容工具整理陈列。",
  priceCny: 138,
  officialPriceCny: 138,
  salesText: "已售 13",
  collectionCount: 74,
  badges: ["细腻 PU 皮革", "双色美学", "底部防滑垫"],
  galleryMode: "poster",
  theme: {
    forest: "#65462f",
    forestDeep: "#402b20",
    green: "#a7784e",
    greenSoft: "#f1e5d8",
    heroBg: "#faf6ef",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42093_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_42093_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42093_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42093_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY BEAUTY ACCESSORIES",
    title: "为美妆用品，留一处有序陈列",
    description:
      "细腻 PU 皮革内衬搭配防水密胶外框，米色与棕色两种配色，为化妆品、护肤用品与美容工具提供日常摆放空间。",
  },
  highlights: [
    {
      icon: "package",
      title: "细腻 PU 内衬",
      description:
        "内衬采用细腻 PU 皮革，外框为防水密胶材质；表面光滑，日常使用后可用软布擦拭清洁。",
    },
    {
      icon: "sparkles",
      title: "米色与棕色双色美学",
      description:
        "米色温柔百搭，棕色低调奢华。两种配色随机发货，实际颜色以到货实物为准。",
    },
    {
      icon: "shield",
      title: "细节与防滑设计",
      description:
        "边缘设计精细光滑；底部设有防滑垫，帮助收纳盘平稳放置，不易滑动。",
    },
  ],
  story: {
    kicker: "A TIDY VANITY",
    title: "让收纳，回归从容有序",
    description:
      "把常用化妆品、护肤用品与美容工具放在手边的收纳盘中，为桌面留出一处清晰的陈列空间。",
    note: "收纳盘以细腻 PU 皮革内衬搭配防水密胶外框，兼顾表面质感与日常清洁。米色温柔百搭，棕色低调奢华；两种配色随机发货。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、尺寸与使用要点",
    unit: "收纳盘 1 件",
    note: "材质、尺寸与使用信息整理自官方详情长图；产品尺寸为手工测量，实际包装及尺寸以到货标示为准。",
    items: [
      { label: "内衬材质", value: "细腻 PU 皮革", note: "整理自官方材质图" },
      { label: "外框材质", value: "防水密胶材质", note: "官方详情图标示" },
      { label: "产品配色", value: "米色、棕色", note: "两种配色随机发货" },
      { label: "产品规格", value: "25cm × 35cm", note: "官方标注为长 × 宽，手工测量存在些许误差" },
      { label: "底部设计", value: "防滑垫", note: "帮助平稳放置，不易滑动" },
      { label: "日常清洁", value: "软布擦拭", note: "日常使用后可用软布擦拭清洁" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "下单前请确认双色随机发货、产品尺寸与日常清洁方式，具体以到货实物为准。",
    usageTitle: "怎么用与清洁",
    storageTitle: "怎么存放",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "AN ORDERLY BEAUTY CORNER",
    title: "把美妆用品，放回它的位置。",
    description: "为化妆品、护肤用品与美容工具留出一处雅致、清晰的陈列空间。",
  },
  specs: [
    { label: "商品编号", value: "42093" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿美肤沙龙高级收纳盘" },
    { label: "净含量", value: "收纳盘 1 件" },
    { label: "产品类型", value: "化妆品与美容工具收纳盘（辅销配件）" },
    { label: "内衬材质", value: "细腻 PU 皮革" },
    { label: "外框材质", value: "防水密胶材质" },
    { label: "产品颜色", value: "米色、棕色；两种配色随机发货" },
    { label: "产品规格", value: "25cm（长）× 35cm（宽）；尺寸为手工测量，存在些许误差" },
    { label: "底部设计", value: "防滑垫" },
    { label: "使用方法", value: "将收纳盘平稳放置，陈列化妆品、护肤用品与美容工具；日常使用后可用软布擦拭清洁" },
    { label: "保存方法", value: "具体存放条件以包装标示为准，保持表面清洁" },
    { label: "官方定价", value: "¥138.00" },
  ],
  usage:
    "将收纳盘平稳放置，可用于化妆品、护肤用品与美容工具整理陈列。日常使用后可用软布擦拭清洁。",
  storage:
    "请按包装标示妥善存放，保持表面清洁。具体存放条件以包装标示为准。",
  warning:
    "本产品为收纳辅助用品，米色与棕色两种配色随机发货。请按官方用途使用；其他用途的适配性与注意事项以包装标示为准。",
  suitableFor: "希望整理摆放化妆品、护肤用品与美容工具的用户。",
  notSuitableFor:
    "需要专用收纳或承载设计的物品，使用前请先确认适配性；具体以包装标示为准。",
  skus: [
    {
      id: "amway-product-42093-main",
      name: "雅姿美肤沙龙高级收纳盘 · 1 件",
      subtitle: "细腻 PU 内衬 · 双色随机发货",
      priceCny: 138,
      netContentText: "收纳盘 1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42093",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

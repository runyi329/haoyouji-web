import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42095_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42095";

export const amwayProduct42095: AmwayProduct = {
  key: "amway-product-42095",
  skuCode: "42095",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿美肤化妆镜",
  shortName: "雅姿美肤化妆镜",
  subtitle: "高清透亮，优雅映照",
  description:
    "镜面采用高清玻璃，搭配 PU 皮面外壳、纸板与海绵材质，呈黑色简约外观。支持 180° 多角度调节，可在桌面立放，也可合上镜套折叠收纳，适合化妆、护肤等日常场景。",
  priceCny: 88,
  officialPriceCny: 88,
  salesText: "已售 56",
  collectionCount: 36,
  badges: ["清晰镜面", "180°调节", "PU皮面"],
  galleryMode: "poster",
  theme: {
    forest: "#5a4b3d",
    forestDeep: "#32291f",
    green: "#a4845d",
    greenSoft: "#eee9df",
    heroBg: "#f8f5ee",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42095_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42095_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42095_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42095_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY MIRROR",
    title: "清晰映照，角度随心",
    description: "高清玻璃镜面搭配可调节镜套，为桌面化妆与护肤留出从容的角度。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "高清玻璃镜面",
      description: "镜面采用高清玻璃，官方图示成像清晰真实，便于查看面部与妆容细节。",
    },
    {
      icon: "package",
      title: "180°多角度调节",
      description: "支持 180° 多角度调节，可立可躺可折叠，适配化妆、护肤等使用场景。",
    },
    {
      icon: "shield",
      title: "黑色 PU 皮面镜套",
      description: "外壳采用 PU 皮面搭配纸板、海绵，黑色外观与桌面日常陈设相衬。",
    },
  ],
  story: {
    kicker: "A CLEAR VIEW",
    title: "把日常妆容，留在清晰镜面里",
    description: "在桌面立起化妆镜，按需要调整角度，查看妆容与护肤细节；使用后将镜套合上，为桌面留出简洁的一角。",
    note: "这款化妆镜以高清玻璃镜面与黑色 PU 皮面镜套组成日常化妆、护肤工具，折叠设计兼顾立放使用与合上收纳。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际产品与包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FEATURES",
    title: "镜面、材质与尺寸",
    unit: "官方参数",
    note: "材质与尺寸整理自官方详情图；尺寸为手工测量，可能存在少许误差，随附配件以包装标示为准。",
    items: [
      { label: "镜面材质", value: "高清玻璃", note: "官方图示：成像清晰真实、无色差、不变形" },
      { label: "镜套材质", value: "PU、纸板、海绵", note: "黑色 PU 皮面外观" },
      { label: "调节角度", value: "180°", note: "多角度调节，可立、可躺、可折叠" },
      { label: "镜面尺寸", value: "19.5cm × 14cm", note: "手工测量，可能存在少许误差" },
      { label: "皮套尺寸", value: "15.1cm × 20.5cm", note: "手工测量，可能存在少许误差" },
      { label: "产品颜色", value: "黑色", note: "以官方图示及到货实物为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用前请核对产品尺寸、镜套展开与折叠方式；随附配件及额外使用说明以包装标示为准。",
    usageTitle: "怎么使用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A SIMPLE VANITY",
    title: "一面清晰镜面，留一个从容角度。",
    description: "在化妆、护肤的日常时刻，立起镜面，按需要调整角度；不用时合上镜套，轻松收纳。",
  },
  specs: [
    { label: "商品编号", value: "42095" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿美肤化妆镜" },
    { label: "净含量", value: "化妆镜 1 件" },
    { label: "产品类型", value: "化妆镜" },
    { label: "使用方法", value: "展开镜套立放，按需要调节镜面角度；使用后可合上镜套折叠收纳" },
    { label: "保存方法", value: "官方公开资料未列明专用保存条件，以产品说明及包装标示为准" },
    { label: "官方定价", value: "¥88.00" },
    { label: "镜面材质", value: "高清玻璃" },
    { label: "镜套材质", value: "PU、纸板、海绵" },
    { label: "产品颜色", value: "黑色" },
    { label: "镜面尺寸", value: "19.5cm × 14cm（官方标示的手工测量值，可能存在少许误差）" },
    { label: "皮套尺寸", value: "15.1cm × 20.5cm（官方标示的手工测量值，可能存在少许误差）" },
    { label: "调节角度", value: "支持 180° 多角度调节，可立、可躺、可折叠" },
  ],
  usage: "按官方图示展开镜套，在平稳桌面立放，按需要调节镜面角度；使用后可合上镜套折叠收纳。具体展开、调节方式及使用注意事项请以产品说明和包装标示为准。",
  storage: "官方公开资料未列明专用保存条件，请按产品说明及包装标示保存；如需另行收纳，请先核对镜套折叠方式与包装标示。",
  warning: "官方公开资料未列明额外安全注意事项，请按产品说明及包装标示使用；如产品出现破损或异常，请停止使用并联系销售或售后服务确认。",
  suitableFor: "需要在桌面立放化妆镜，查看妆容及护肤细节，或使用后合上镜套收纳的用户。",
  notSuitableFor: "如需用于官方说明未确认的安装或使用方式，请先核对产品尺寸、产品说明及包装标示。",
  skus: [
    {
      id: "amway-product-42095-main",
      name: "雅姿美肤化妆镜 · 1 件",
      subtitle: "黑色 · 180°调节 · 可折叠",
      priceCny: 88,
      netContentText: "化妆镜 1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42095",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

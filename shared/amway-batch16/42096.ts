import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42096_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42096";

export const amwayProduct42096: AmwayProduct = {
  key: "amway-product-42096",
  skuCode: "42096",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿旅行化妆包",
  shortName: "雅姿旅行化妆包",
  subtitle: "一包尽收，优雅有序",
  description: "香芋紫外观搭配加宽提手与双拉头拉链，内部设置护肤、笔刷和化妆品收纳空间。面料标示防泼水等级≥3级，规格约20×12×12.5cm，适合出行及居家收纳护肤美妆用品。",
  priceCny: 158,
  officialPriceCny: 158,
  salesText: "已售 64",
  collectionCount: 55,
  badges: ["合理分区", "180°开合", "防泼水≥3级"],
  galleryMode: "poster",
  theme: {
    forest: "#74616d",
    forestDeep: "#54434f",
    green: "#a18a9d",
    greenSoft: "#eee8ef",
    heroBg: "#faf7f9",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42096_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_42096_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42096_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42096_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY TRAVEL BAG",
    title: "把美妆用品，收得井然有序",
    description: "香芋紫配色、分区收纳与加宽提手，为出行和居家使用保留一份从容。",
  },
  highlights: [
    {
      icon: "package",
      title: "180°躺式开合",
      description: "包身可展开收纳，内里分区一目了然，方便取放护肤及美妆用品。",
    },
    {
      icon: "shield",
      title: "三类收纳空间",
      description: "01护肤区可存放水乳精华，02笔刷工具区为独立空间，03化妆品区设置侧袋收纳小物。",
    },
    {
      icon: "heart",
      title: "防泼水与加宽提手",
      description: "官方标示防泼水等级≥3级，日常清洁可用软布轻擦；加宽提手方便随身携带。",
    },
  ],
  story: {
    kicker: "TRAVEL & DAILY USE",
    title: "出行与梳妆台，各有从容",
    description: "把护肤用品与彩妆、刷具分开放好，在出行途中从容取用；放在家中梳妆台旁，也能为日常整理留出清晰的位置。",
    note: "分区收纳、180°开合与加宽提手，让这款香芋紫化妆包兼顾出行携带和居家使用。它的价值在于整理与携带，不替代任何护肤品或化妆品的功效。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "BAG DETAILS",
    title: "产品配置与细节",
    unit: "化妆包 1 件",
    note: "材质、尺寸及防泼水等级整理自官方主图与详情图；尺寸为手工测量，可能存在误差，实际以实物为准。",
    items: [
      { label: "产品颜色", value: "香芋紫", note: "官方参数标示" },
      { label: "面料", value: "100%聚氨酯 + 100%聚酯纤维", note: "按官方材质参数原样整理" },
      { label: "里料", value: "100%聚氨酯", note: "官方材质参数标示" },
      { label: "产品尺寸", value: "20 × 12 × 12.5cm", note: "手工测量，存在少许误差" },
      { label: "防泼水等级", value: "≥3级", note: "官方标示，不等同于浸泡防水" },
      { label: "内部分区", value: "护肤区 / 笔刷工具区 / 化妆品区", note: "对应官方图示01、02、03" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "本商品为化妆包，页面展示的护肤美妆用品仅供收纳示意，随附内容以包装标示为准。日常请留意面料保养与清洁方式。",
    usageTitle: "怎么收纳与使用",
    storageTitle: "怎么清洁与保存",
    warningTitle: "材质保养注意",
  },
  closing: {
    kicker: "AN ORDERLY ESSENTIAL",
    title: "让随身的小物，各得其所。",
    description: "为出行准备一只分区清晰的化妆包，也为居家梳妆留一个整洁的角落。",
  },
  specs: [
    { label: "商品编号", value: "42096" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿旅行化妆包" },
    { label: "净含量", value: "1 件" },
    { label: "产品类型", value: "旅行化妆包" },
    { label: "使用方法", value: "拉开拉链，展开包身后按需要分区收纳；携带时可使用加宽提手" },
    { label: "保存方法", value: "使用后远离日晒、潮湿及热源；避免尖锐物品划伤或粗糙表面摩擦" },
    { label: "官方定价", value: "¥158.00" },
    { label: "产品颜色", value: "香芋紫" },
    { label: "面料", value: "100%聚氨酯 + 100%聚酯纤维" },
    { label: "里料", value: "100%聚氨酯" },
    { label: "产品尺寸", value: "20 × 12 × 12.5cm（手工测量，存在少许误差）" },
    { label: "防泼水等级", value: "≥3级" },
    { label: "包身开合", value: "180°躺式开合" },
    { label: "内部收纳", value: "01护肤区、02笔刷工具区、03化妆品区" },
    { label: "提手", value: "加宽提手" },
    { label: "清洁方式", value: "使用软布轻轻擦拭；避免使用酒精、溶剂等化学物品" },
    { label: "配件与包装规格", value: "化妆包 1 件；其他随附内容以包装标示为准" },
  ],
  usage: "拉开拉链并展开包身，将水乳精华等护肤用品放入01护肤区，笔刷放入02笔刷工具区，化妆品与小物放入03化妆品区。出行时可借助加宽提手携带；页面展示的护肤美妆用品仅供收纳示意，随附内容以包装标示为准。",
  storage: "使用后存放时，建议远离日晒、潮湿及热源。日常清洁时，只需用软布轻轻擦拭；避免使用酒精、溶剂等化学物品，以免损伤材质。请避免在粗糙表面乱擦或摩擦产品，并留意尖锐物品可能造成的划伤。",
  warning: "请避免尖锐物品划伤产品，勿在粗糙表面乱擦或摩擦。日常清洁避免使用酒精、溶剂等化学物品；使用与保存时请远离日晒、潮湿及热源。官方标示防泼水等级≥3级，请勿将其理解为可长时间浸水。",
  suitableFor: "需要分区收纳护肤用品、彩妆及刷具，并希望借助化妆包随身携带的出行或居家使用场景。",
  notSuitableFor: "需要长期接触酒精、溶剂等化学品，或长期承受浸泡、粗糙表面摩擦的使用场景，不建议使用。",
  skus: [
    {
      id: "amway-product-42096-main",
      name: "雅姿旅行化妆包 · 1 件",
      subtitle: "香芋紫 · 180°开合 · 分区收纳",
      priceCny: 158,
      netContentText: "1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42096",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

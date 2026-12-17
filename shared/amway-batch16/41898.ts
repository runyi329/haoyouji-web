import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41898_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41898";

export const amwayProduct41898: AmwayProduct = {
  key: "amway-product-41898",
  skuCode: "41898",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "净水器/配件",
  name: "益之源净水器Pro活性炭滤芯",
  shortName: "【新款】益之源净水器Pro活",
  subtitle: "高密度活性炭，定期换滤芯",
  description: "益之源净水器Pro专用活性炭滤芯，适配Pro净水器替换使用。官方资料将滤层标注为高密度活性炭，额定使用寿命为一年或过滤5000升水。",
  priceCny: 1580,
  officialPriceCny: 1580,
  salesText: "已售 1945",
  collectionCount: 191,
  badges: ["高密度活性炭", "0.2微米", "5000L"],
  galleryMode: "poster",
  theme: {
    forest: "#244258",
    forestDeep: "#132b40",
    green: "#238fab",
    greenSoft: "#e3f1f5",
    heroBg: "#f6fafc",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41898_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41898_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41898_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41898_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WTS PRO REPLACEMENT FILTER",
    title: "适配Pro，按时更换",
    description: "从滤芯类型到额定使用寿命，按官方资料确认替换需求，让Pro净水器的日常维护更有条理。",
  },
  highlights: [
    {
      icon: "flask",
      title: "高密度活性炭",
      description: "官方详情图将第三层标注为高密度活性炭滤芯，侧重吸附溶解性污染物，并可滤除小至0.2微米的微粒。",
    },
    {
      icon: "droplets",
      title: "一年或5000L",
      description: "活性炭滤芯额定使用寿命为一年或过滤5000升水；达到任一条件，都需更换新的活性炭滤芯。",
    },
    {
      icon: "package",
      title: "按说明进行更换",
      description: "请按益之源净水器Pro用户手册的指引进行安装与使用；不确定的操作，可向官方服务咨询。",
    },
  ],
  story: {
    kicker: "REPLACE IN TIME",
    title: "把滤芯更换，放进日常维护",
    description: "需要替换时，先确认适配机型，再按Pro净水器用户手册完成操作。额定使用寿命为一年或过滤5000升水。",
    note: "这款商品是替换用的活性炭滤芯。额定使用寿命是更换周期的重要参考；涉及水质、流量变化或具体安装步骤，请按产品说明确认。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FILTER DETAILS",
    title: "滤芯类型与更换参考",
    unit: "替换滤芯 1件",
    note: "滤芯类型、额定寿命与安装提示整理自官方详情图；滤芯净重、尺寸、随附配件及保存条件以包装标示为准。",
    items: [
      { label: "滤层类型", value: "高密度活性炭", note: "官方详情图标注为第三层" },
      { label: "额定使用寿命", value: "一年 / 5000L", note: "达到任一条件即需更换" },
      { label: "颗粒过滤", value: "小至0.2微米", note: "官方详情图标注的过滤微粒尺寸" },
      { label: "适配机型", value: "益之源净水器Pro", note: "官方主图标注适配Pro使用" },
      { label: "商品配置", value: "替换滤芯1件", note: "PDP单位为件；随附配件以包装标示为准" },
      { label: "更换操作", value: "按用户手册", note: "安装与使用须参照Pro净水器用户手册" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "下单前请确认Pro机型适配情况、额定使用寿命及当前滤芯状态。",
    usageTitle: "怎么更换",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "FILTER CARE",
    title: "按时替换，维护清晰有序。",
    description: "确认Pro机型与滤芯状态，按用户手册安排更换；涉及复杂维护，向官方服务咨询。",
  },
  specs: [
    { label: "商品编号", value: "41898" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "益之源净水器Pro活性炭滤芯" },
    { label: "净含量", value: "替换滤芯1件；滤芯净重及尺寸以包装标示为准" },
    { label: "产品类型", value: "净水器替换用活性炭滤芯" },
    { label: "使用方法", value: "按益之源净水器Pro用户手册指引进行安装、更换及使用" },
    { label: "保存方法", value: "保存条件以包装标示为准；未使用滤芯请按产品说明妥善保存" },
    { label: "官方定价", value: "¥1,580.00" },
    { label: "适配机型", value: "益之源净水器Pro" },
    { label: "滤层类型", value: "高密度活性炭滤芯（官方资料列为第三层）" },
    { label: "颗粒过滤", value: "小至0.2微米（官方详情图标注）" },
    { label: "额定使用寿命", value: "一年或过滤5000升水，达到任一条件均须更换" },
    { label: "服务咨询", value: "安利家居科技产品服务专线4008-333-333，或联系安利在线客服" },
  ],
  usage: "请先确认所用机型为益之源净水器Pro，再按照Pro净水器用户手册的指引进行滤芯安装、更换及使用。滤芯额定使用寿命为一年或过滤5000升水，达到任一条件都需更换。若出现净水流量减少甚至不出水等情况，请按产品说明确认原因并联系官方服务，不要仅凭外观判断滤芯状态。",
  storage: "未使用滤芯的保存条件、包装开启后的保管要求及有效期以包装标示为准。使用中的维护方式请按益之源净水器Pro用户手册执行。",
  warning: "本商品为净水器替换用活性炭滤芯，须搭配适配的益之源净水器Pro使用。请勿仅按其他机型或旧款产品的经验操作；非Pro机型的适配情况未经本页确认。安装与使用请遵照用户手册，遇到不确定的问题，请向官方服务咨询。",
  suitableFor: "持有益之源净水器Pro，并需要按额定使用周期更换活性炭滤芯的用户。",
  notSuitableFor: "非Pro机型或适配情况尚未确认的设备，不建议直接使用；具体适配、更换条件及滤芯状态请按产品说明与包装标示确认。",
  skus: [
    {
      id: "amway-product-41898-main",
      name: "益之源净水器Pro活性炭滤芯 · 1件",
      subtitle: "高密度活性炭 · 一年或5000L",
      priceCny: 1580,
      netContentText: "替换滤芯1件；滤芯净重及尺寸以包装标示为准",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41898",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

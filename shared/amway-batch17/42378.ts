import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42378_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42378";

export const amwayProduct42378: AmwayProduct = {
  key: "amway-product-42378",
  skuCode: "42378",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱·植愈拾色集",
  shortName: "纽崔莱·植愈拾色集",
  subtitle: "植物线稿，自由涂色",
  description:
    "套装包含 6 种花卉主题的 6 张植物实拍卡与 6 张手绘线稿涂色卡，并搭配立体浮雕收纳袋和 1 张内页说明卡。纸质卡片可用于线稿涂色与日常创作，实拍图提供色彩参考，也可留作手作陪伴或送礼选择。",
  priceCny: 46,
  officialPriceCny: 46,
  salesText: "已售 3",
  collectionCount: 71,
  badges: ["6种花卉", "6张涂色卡", "立体收纳袋"],
  galleryMode: "poster",
  theme: {
    forest: "#596b3f",
    forestDeep: "#3e4e2b",
    green: "#7b8748",
    greenSoft: "#edf0dc",
    heroBg: "#f8f5e9",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42378_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42378_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42378_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42378_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "PLANTS & COLOR",
    title: "把自然灵感，留在手绘卡片上",
    description:
      "植物摄影提供配色参考，手绘线稿留出创作空间，让日常涂色更从容。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "六种花卉主题",
      description:
        "精选 6 种花卉，以植物实拍照片卡与手绘线稿涂色卡呈现，可观察植物细节并自由配色。",
    },
    {
      icon: "sparkles",
      title: "清晰线稿创作",
      description:
        "官方详情图标注印刷清晰精致、线条细腻；涂色时可参考随附实拍卡的色彩。",
    },
    {
      icon: "package",
      title: "立体浮雕收纳袋",
      description:
        "搭配花卉立体浮雕收纳袋，可用于卡片收纳；配合纸质包装，也适合作为送礼之选。",
    },
  ],
  story: {
    kicker: "A MOMENT WITH PLANTS",
    title: "摊开线稿，为日常留一点创作时间",
    description:
      "摊开植物线稿卡，手边放几张花卉实拍卡，挑选配色，再沿线条慢慢填色。亲子共同创作、独处休闲或准备礼物，都能在卡片上留住一点自然灵感。",
    note:
      "植物实拍卡提供色彩参考，手绘线稿卡留出自由表达空间。一套卡片搭配立体浮雕收纳袋，把创作、收纳与送礼放进同一份套装。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "套装内容与数量",
    unit: "7张/套",
    note: "内容整理自官方详情长图产品信息；数量标示、实物尺寸及包装版本以到货标示为准。",
    items: [
      { label: "花卉主题", value: "6种", note: "精选花卉，搭配植物摄影参考" },
      { label: "植物实拍卡", value: "6张", note: "高清花卉摄影素材，色彩灵感参考" },
      { label: "手绘涂色卡", value: "6张", note: "线条清晰，可自由涂色创作" },
      { label: "立体浮雕收纳袋", value: "1个", note: "花卉浮雕工艺" },
      { label: "内页说明卡", value: "1张", note: "随套装附内页说明卡" },
      { label: "数量标示", value: "7张/套", note: "与官方产品信息一致，详见包装标示" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "下单前请核对套装内容、使用方式与实物尺寸标示。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A GIFT OF NATURE",
    title: "一份自然心意，留给日常与陪伴。",
    description: "从一张植物线稿开始，自由配色，完成属于自己的植物涂色作品。",
  },
  specs: [
    { label: "商品编号", value: "42378" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱·植愈拾色集" },
    { label: "净含量", value: "7张/套（官方数量标示）" },
    { label: "产品类型", value: "植物实拍与手绘涂色卡片套装" },
    { label: "使用方法", value: "按内页说明，将手绘线稿涂色卡展开自由涂色；可参考植物实拍卡配色" },
    { label: "保存方法", value: "按包装标示保存；官方图片未单独列出保存方法" },
    { label: "官方定价", value: "¥46.00" },
    { label: "植物实拍卡", value: "6张" },
    { label: "手绘涂色卡", value: "6张" },
    { label: "花卉主题", value: "6种精选花卉" },
    { label: "随附收纳", value: "1个立体浮雕收纳袋；1张内页说明卡" },
    { label: "包装尺寸", value: "196 × 303 mm" },
    { label: "内页尺寸", value: "184 × 291 mm" },
    { label: "主要材质", value: "优质纸张" },
    { label: "使用人群", value: "热爱自然、艺术创作，追求生活品质的人群" },
    { label: "尺寸说明", value: "手工测量存在轻微误差，请以实物为准" },
  ],
  usage:
    "将手绘线稿涂色卡展开，按自己的配色自由涂色；可同时参考随附的植物实拍卡。内页说明卡的具体使用方式以包装标示为准。",
  storage:
    "按包装标示保存，具体保存方法请以到货包装为准；官方图片未单独列出保存方法。",
  warning:
    "本品为植物实拍卡与手绘涂色卡片套装，具体使用、保存及注意事项请以内页说明卡和包装标示为准。",
  suitableFor: "热爱自然、艺术创作，追求生活品质的人群。",
  notSuitableFor: "官方图片未单独列出不适宜人群；具体适用条件以包装标示为准。",
  skus: [
    {
      id: "amway-product-42378-plant-coloring-set",
      name: "纽崔莱·植愈拾色集",
      subtitle: "植物实拍卡 6 张 · 手绘涂色卡 6 张 · 收纳袋 1 个",
      priceCny: 46,
      netContentText: "7张/套",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42378",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

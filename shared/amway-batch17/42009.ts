import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42009_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42009";

export const amwayProduct42009: AmwayProduct = {
  key: "amway-product-42009",
  skuCode: "42009",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "工具",
  name: "雅姿护肤碗刷组合",
  shortName: "雅姿护肤碗刷组合",
  subtitle: "精准取量，柔软涂抹",
  description:
    "组合包含面膜碗、双头计量勺与毛刷，可用于精华水、乳液或面膜的日常调配。碗身标示采用 TPE 材质，量勺为 PP；使用时先计量，再倒入碗中，用毛刷蘸取并轻柔涂抹。",
  priceCny: 38,
  officialPriceCny: 38,
  salesText: "已售 42",
  collectionCount: 109,
  badges: ["精准计量", "柔软毛刷", "安全防摔"],
  galleryMode: "poster",
  theme: {
    forest: "#2e659a",
    forestDeep: "#204b77",
    green: "#4b8fc3",
    greenSoft: "#e7f3fb",
    heroBg: "#f5faff",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42009_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42009_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42009_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42009_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "从取量到涂抹，一套完成调配",
    description:
      "计量勺、面膜碗与毛刷各司其职，让日常护肤多一套可按步骤操作的调配工具。",
  },
  highlights: [
    {
      icon: "flask",
      title: "双头计量勺",
      description:
        "量勺一侧用于盛乳液，一侧用于盛精华水；液体盛满至 25mL 刻度，官方标示误差 ≤0.5mL。",
    },
    {
      icon: "sparkles",
      title: "高密度毛刷",
      description:
        "刷毛为圆头尼龙纤维，官方资料描述为柔软亲肤；用于蘸取精华水、乳液或面膜后轻柔涂抹。",
    },
    {
      icon: "shield",
      title: "护肤调配搭档",
      description:
        "面膜碗标示采用 TPE 材质，量勺为 PP；三者可配合完成取量、倒入与涂抹。可装温水调配，严禁装沸水。",
    },
  ],
  story: {
    kicker: "DAILY SKIN CARE RITUAL",
    title: "给日常护肤，多一个调配步骤",
    description:
      "用量勺量取精华水或乳液，倒入面膜碗，再用毛刷蘸取上脸，完成从调配到涂抹的一套流程。",
    note: "这款组合为化妆用具，仅用于调配、涂抹面膜。使用时注意取量、器皿清洁与晾干，具体用量与适用范围请结合所搭配产品说明。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "TOOL DETAILS",
    title: "组合细节与使用参数",
    unit: "官方产品资料",
    note: "材质、尺寸及计量说明整理自官方详情长图；尺寸为手工测量，存在少许误差，具体以包装标示为准。",
    items: [
      { label: "计量勺容量", value: "25mL", note: "双头设计，液体盛满至刻度" },
      { label: "计量误差", value: "≤0.5mL", note: "官方标示为双头量勺盛满液体时" },
      { label: "面膜碗材质", value: "TPE", note: "碗身标示材质" },
      { label: "面膜碗尺寸", value: "65 × 105mm", note: "手工测量，以包装标示为准" },
      { label: "量勺尺寸", value: "112 × 40mm", note: "PP 材质；手工测量，以包装标示为准" },
      { label: "毛刷材质", value: "尼龙毛、铝管、PP", note: "尺寸 66 × 25mm；以包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "这是用于护肤调配的化妆工具，使用后及时清洁并晾干；请勿用于高温加热或煮沸。",
    usageTitle: "怎么调配与涂抹",
    storageTitle: "怎么清洁与存放",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A SIMPLE BEAUTY ROUTINE",
    title: "把取量、调配与涂抹，放进日常。",
    description: "一套护肤调配工具，配合使用后的清洁与晾干，完成每次涂抹面膜前后的基础操作。",
  },
  specs: [
    { label: "商品编号", value: "42009" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿护肤碗刷组合" },
    { label: "净含量", value: "1件组合装（面膜碗、量勺、毛刷；具体组合以包装标示为准）" },
    { label: "产品类型", value: "化妆用具（护肤调配工具）" },
    { label: "产品材质", value: "面膜碗 TPE；量勺 PP；毛刷 刷头尼龙毛、铝管与 PP" },
    { label: "产品尺寸", value: "面膜碗 65 × 105mm；量勺 112 × 40mm；毛刷 66 × 25mm；手工测量，存在少许误差" },
    { label: "计量容量", value: "25mL（双头量勺，液体盛满至刻度）" },
    { label: "使用方法", value: "用量勺取精华水或乳液，倒入面膜碗，用毛刷蘸取后轻刷上脸" },
    { label: "保存方法", value: "使用后及时用常温水清洗并晾干，毛刷置于阴凉通风处" },
    { label: "使用限制", value: "严禁装沸水、进消毒柜、蒸煮或长时间高温浸泡" },
    { label: "官方定价", value: "¥38.00" },
  ],
  usage:
    "用计量勺量取精华水或乳液，液体盛满至 25mL 刻度；倒入面膜碗中，用毛刷蘸取，轻刷上脸。用量与涂抹范围请结合所搭配产品说明。",
  storage:
    "使用后立即用常温水清洗并晾干。毛刷请用清水冲洗，置于阴凉通风处晾干。",
  warning:
    "本品为化妆用具，仅用于调配、涂抹面膜。严禁将面膜碗装沸水、放入消毒柜、蒸煮或长时间高温浸泡，以防变形损坏。",
  suitableFor:
    "需要自行调配精华水、乳液或涂抹面膜，使用计量勺、碗与毛刷进行护肤操作的人群。",
  notSuitableFor:
    "不宜用于装沸水、蒸煮、消毒柜加热或长时间高温浸泡等用途。",
  skus: [
    {
      id: "amway-product-42009-set",
      name: "护肤碗刷组合装",
      subtitle: "面膜碗、量勺与毛刷",
      priceCny: 38,
      netContentText: "1件组合装",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42009",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

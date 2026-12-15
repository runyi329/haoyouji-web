import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40748_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40748";

export const amwaySunscreen40748: AmwayProduct = {
  key: "amway-sunscreen-40748",
  skuCode: "40748",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "防晒",
  name: "雅姿轻透防晒隔离乳",
  shortName: "轻透防晒隔离乳",
  subtitle: "外防日光，内养透光",
  description:
    "以全光谱滤光技术覆盖 UVB、UVA 与可见光，包装标示浴前 SPF50+、浴后 SPF32、PA+++，满足日常通勤的防晒需求。配方加入「美花1号」菊花提取物与抗氧肌活酵素，并以二氧化钛、氧化锌等成分物理遮盖修正肤色，质地润而不油，可作妆前打底。",
  priceCny: 465,
  officialPriceCny: 465,
  salesText: "已售 7,233",
  collectionCount: 624,
  badges: ["SPF50+", "PA+++", "50g"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5a55",
    forestDeep: "#1b3a37",
    green: "#4a8f85",
    greenSoft: "#e7f2ef",
    heroBg: "#f3f8f6",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40748_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_40748_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40748_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40748_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "把防晒做成轻负担的日常",
    description:
      "全光谱滤光技术搭配养肤成分，通勤前薄薄一层，兼顾防护、舒缓与提亮。",
  },
  highlights: [
    {
      icon: "shield",
      title: "全光谱滤光，日常够用",
      description:
        "滤光范围覆盖 UVB、UVA 与可见光；包装标示浴前 SPF50+、浴后 SPF32、PA+++，官方说明 PA+++ 的 UVA 防护时长约为 8 倍以上。",
    },
    {
      icon: "leaf",
      title: "养肤成分，舒缓抗氧",
      description:
        "「美花1号」菊花提取物搭配抗氧肌活酵素（枸杞、狭叶越桔、大果越桔提取物），帮助中和自由基、舒缓日晒后的泛红；官方体外测试显示有助于降低氧化应激反应。",
    },
    {
      icon: "sparkles",
      title: "润而不油，修饰肤色",
      description:
        "质地润而不油，借助二氧化钛、氧化锌等成分的物理遮盖作用修正肤色、提亮气色，可作妆前打底，打造伪素颜。",
    },
  ],
  story: {
    kicker: "MORNING ROUTINE",
    title: "出门前的十五分钟，留给一层轻透",
    description:
      "早八出门，护肤的最后一步取一元硬币大小，点涂两颊、额头、鼻子与下巴，指腹轻轻推开，等它成膜。电梯、地铁、靠窗的工位，肌肤都带着一层薄薄的光泽。",
    note: "官方把这款防晒定位为日常通勤防护：全光谱滤光覆盖 UVB、UVA 与可见光，同时用物理遮盖修正肤色。想少一步底妆的早晨，它把防护、舒缓与提亮放在同一支里。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & USE",
    title: "防晒指数与用法",
    unit: "关键信息",
    note: "防晒指数、成分与用法整理自官方详情页；包装版本与标示以实物为准。",
    items: [
      {
        label: "防晒指数",
        value: "SPF50+",
        note: "包装标示浴前 SPF50+，浴后 SPF32",
      },
      {
        label: "UVA 防护",
        value: "PA+++",
        note: "官方说明：防护时长约为 8 倍以上",
      },
      {
        label: "滤光范围",
        value: "UVB · UVA · 可见光",
        note: "全光谱滤光技术",
      },
      {
        label: "修颜方式",
        value: "物理遮盖",
        note: "二氧化钛、氧化锌等成分修正肤色",
      },
      {
        label: "明星成分",
        value: "「美花1号」菊",
        note: "搭配枸杞、狭叶越桔、大果越桔提取的抗氧肌活酵素",
      },
      {
        label: "净含量",
        value: "50g",
        note: "软管装，一次约一元硬币大小",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "防晒指数、使用顺序与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHTER SHIELD",
    title: "防晒这一步，可以轻一点。",
    description: "从出门前的一元硬币开始，把防护、舒缓与提亮留在同一支里。",
  },
  specs: [
    { label: "商品编号", value: "40748" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®轻透防晒隔离乳" },
    { label: "净含量", value: "50g" },
    { label: "产品类型", value: "防晒隔离乳（特殊用途化妆品）" },
    {
      label: "防晒指数",
      value: "浴前 SPF50+，浴后 SPF32；PA+++（以包装标示为准）",
    },
    { label: "批准文号", value: "国妆特字202413462" },
    {
      label: "主要成分",
      value:
        "氧化锌、二氧化钛（纳米级）、CI 77891 等防晒与修色成分；含「美花1号」菊花提取物、枸杞提取物、狭叶越桔提取物、大果越桔提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "外出前 15–30 分钟，取约一元硬币大小，点涂于两颊、额头、鼻子、下巴，指腹轻柔推开抹匀，等待吸收成膜；按需随时补充涂抹",
    },
    {
      label: "适用场景",
      value: "日常通勤、妆前打底、办公室等室内外短时外出",
    },
    { label: "保存方法", value: "于阴凉干燥处储存，避免阳光直射" },
    { label: "官方定价", value: "¥465.00" },
  ],
  usage:
    "于外出前 15–30 分钟使用。护肤后取约一元硬币大小的防晒乳，分别点涂于两颊、额头、鼻子、下巴，用指腹轻柔推开抹匀，等待吸收成膜；长时间在户外或出汗后，按需随时补充涂抹。",
  storage: "于阴凉干燥处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。敏感肌建议首次使用前先在耳后或手腕内侧做局部测试。",
  suitableFor:
    "适合多种肤质日常使用，官方资料称多数敏感肌也可使用；尤其适合早八通勤、室内办公、短途外出等需要兼顾防晒与提亮气色的场景。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如出现过敏反应，请停止使用并咨询医生。",
  skus: [
    {
      id: "amway-sunscreen-40748-50g",
      name: "50g 正装",
      subtitle: "全光谱滤光 · 修饰肤色",
      priceCny: 465,
      netContentText: "50g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40748",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

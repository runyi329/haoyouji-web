import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41335_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41335";

export const amwayProduct41335: AmwayProduct = {
  key: "amway-product-41335",
  skuCode: "41335",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷头皮焕活精华液",
  shortName: "丝婷头皮精华",
  subtitle: "双肽焕活，舒缓头皮",
  description:
    "以豌豆肽与乙酰基四肽-3 双肽为核心，搭配红车轴草花、玛卡根与泛醇，做成清透的头皮精华。L 型喷头配合细腻水雾，干发湿发都能用，日常喷、揉、梳三步完成头皮护理。",
  priceCny: 395,
  officialPriceCny: 395,
  salesText: "已售 4,947",
  collectionCount: 2280,
  badges: ["双肽焕活", "L 型喷头", "干湿可用"],
  galleryMode: "poster",
  theme: {
    forest: "#3d6b45",
    forestDeep: "#27492f",
    green: "#6f9c55",
    greenSoft: "#e6f0da",
    heroBg: "#f6f9ef",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41335_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41335_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41335_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41335_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SATINIQUE",
    title: "把头皮养护，做成每天几分钟的小事",
    description:
      "头皮是头发的基础。清洁之外，再给头皮一点双肽与植萃的照顾，让日常护理从发根开始。",
  },
  highlights: [
    {
      icon: "flask",
      title: "双肽焕活配方",
      description:
        "以豌豆肽与乙酰基四肽-3 双肽为核心，搭配红车轴草花提取物；官方资料称有助于舒缓、改善头皮脆弱敏感。",
    },
    {
      icon: "leaf",
      title: "玛卡根与泛醇",
      description:
        "秘鲁高山玛卡根提取物帮助抗氧化、抵御自由基；泛醇滋润保湿，让头皮在养护后保持舒适。",
    },
    {
      icon: "droplets",
      title: "L 型喷头，干湿发可用",
      description:
        "L 型喷头可对准发缝精准喷洒，细腻水雾均匀覆盖；清透精华质地，喷后不粘腻。",
    },
  ],
  story: {
    kicker: "SCALP CARE RITUAL",
    title: "分一条发缝，喷一喷，揉一揉",
    description:
      "洗发前或洗发后都可以。把头发左右各分出一条发缝，每条发缝喷 4–5 泵，用指腹轻揉头皮，再用梳子慢慢梳过。",
    note: "头皮的状态，往往比发丝更早发出信号：紧绷、发痒、出油或敏感。丝婷头皮焕活精华液把双肽、玛卡根与泛醇装进一瓶 100ml 的精华里，让头皮养护不必额外占用太多时间。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "配方与用法整理自官方主图及详情页；具体成分、含量与包装版本以实物标示为准。",
    items: [
      {
        label: "核心成分",
        value: "豌豆肽 + 乙酰基四肽-3",
        note: "双肽搭配，官方称有助舒缓",
      },
      {
        label: "植萃舒缓",
        value: "红车轴草花提取物",
        note: "搭配四肽，改善头皮脆弱敏感",
      },
      {
        label: "抗氧化",
        value: "秘鲁高山玛卡根",
        note: "帮助抵御自由基",
      },
      {
        label: "保湿成分",
        value: "泛醇",
        note: "滋润保湿，呵护头皮",
      },
      {
        label: "净含量",
        value: "100ml",
        note: "喷雾型头皮精华",
      },
      {
        label: "使用时段",
        value: "晨间 / 日常 / 晚间",
        note: "干发、湿发均可使用",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品为安利海外购商品，跨境直购、仅限本人自用；使用方式、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CALMER SCALP",
    title: "让头皮，也有喘口气的时间。",
    description:
      "每天几分钟，喷一喷、揉一揉、梳一梳，把头皮养护留在日常里。",
  },
  specs: [
    { label: "商品编号", value: "41335" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷头皮焕活精华液" },
    { label: "净含量", value: "100ml" },
    { label: "产品类型", value: "头皮精华液（喷雾型，韩国原产）" },
    {
      label: "主要成分",
      value:
        "豌豆肽、乙酰基四肽-3、红车轴草花提取物、玛卡根提取物、泛醇等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "干湿发均可；头发左右各分出一条发缝，每条发缝喷 4–5 泵，指腹轻揉头皮后再以梳子按摩",
    },
    {
      label: "使用时段",
      value: "晨间焕活、日常养护或晚间放松时按需使用",
    },
    { label: "保存方法", value: "阴凉干燥处，避免阳光直射与高温" },
    { label: "产地", value: "韩国（MADE IN KOREA）" },
    { label: "商品属性", value: "安利海外购（跨境商品，仅限个人自用）" },
    { label: "官方定价", value: "¥395.00" },
  ],
  usage:
    "干湿发均可使用。将头发左右各分出一条发缝，在每条发缝处喷 4–5 泵，用指腹轻揉头皮，重点照顾穴位位置，帮助精华吸收；最后可用梳子由前向后梳理、按摩头皮至微微发热。晨间、日常或晚间护理时按需使用。",
  storage:
    "置于阴凉干燥处，避免阳光直射与高温；使用后请盖好喷头外盖，保持瓶口清洁。生产批号与使用期限以包装标示为准。",
  warning:
    "仅限外用，避免喷入眼睛；如不慎入眼，请立即用清水冲洗。头皮有破损、红肿、炎症或明显不适时请暂停使用；使用后如出现红斑、肿胀、瘙痒等异常，请停止使用并咨询专业人士。本品为化妆品，不能替代药品；如为病理性脱发，请及时就医。请置于儿童不易触及处，3 岁以下婴幼儿请勿使用。",
  suitableFor:
    "关注头皮脆弱敏感、干燥紧绷，希望在日常洗护之外增加头皮养护的成年人；干发、湿发状态下均可使用。",
  notSuitableFor:
    "头皮有破损、伤口、红肿或炎症时请勿使用；对本品任何成分过敏者慎用；3 岁以下婴幼儿请勿使用。",
  skus: [
    {
      id: "amway-product-41335-100ml",
      name: "100ml 正装",
      subtitle: "双肽焕活 · 干湿发可用",
      priceCny: 395,
      netContentText: "100ml",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41335",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

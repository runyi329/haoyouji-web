import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41558_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41558";

export const amwayProduct41558: AmwayProduct = {
  key: "amway-product-41558",
  skuCode: "41558",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "秀发护理",
  name: "丝婷密集修护发膜",
  shortName: "密集修护发膜",
  subtitle: "紫绷带升级，受损发质适用",
  description:
    "为受损发质设计的冲洗型发膜，250ml 单支装。官方详情说明以升级发丝焕芯科技、纽崔莱同源红石榴提取物与植萃复配玻尿酸，关注干枯、分叉毛躁、脆弱易断、暗淡无光及化学损伤等发丝问题。洗发护发后取适量使用，避开头皮发根，冲洗完成日常修护。",
  priceCny: 155,
  officialPriceCny: 155,
  salesText: "官网参考销量：3,850",
  collectionCount: 0,
  badges: ["丝婷紫绷带", "受损发质适用", "250ml", "植萃复配玻尿酸"],
  galleryMode: "poster",
  theme: {
    forest: "#746074",
    forestDeep: "#4b3e53",
    green: "#9c7b9e",
    greenSoft: "#eee8f1",
    heroBg: "#fbf8fc",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41558_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41558_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41558_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "SATINIQUE PURPLE BAND",
    title: "高能修护，照顾受损发丝",
    description:
      "从发芯、细胞膜间复合物到发丝表层，官方详情将修护科技与植萃营养搭配，让冲洗型发膜成为日常护理的一步。",
  },
  highlights: [
    {
      icon: "shield",
      title: "受损发质适用",
      description:
        "包装明确标示受损发质适用，关注干枯、分叉毛躁、脆弱易断、暗淡无光与化学损伤等发丝问题。",
    },
    {
      icon: "leaf",
      title: "红石榴与植萃玻尿酸",
      description:
        "添加纽崔莱同源红石榴提取物，搭配植萃复配玻尿酸；详情页说明天然植萃主要为葵花籽复合精萃。",
    },
    {
      icon: "droplets",
      title: "蛋白修护膜与锁水",
      description:
        "升级发丝焕芯科技包括添加植物蛋白形成修护膜、补充细胞膜间复合物及大分子玻尿酸锁水；护理时重点照顾发中至发尾。",
    },
  ],
  story: {
    kicker: "A TREATMENT MOMENT",
    title: "丝婷紫绷带，把修护留进日常",
    description:
      "洗发护发之后，留一点时间给受损发丝。取适量发膜，均匀涂抹于发中至发尾，按摩片刻，再用清水彻底冲洗。",
    note: "这款商品官方名称为丝婷密集修护发膜，详情页也称丝婷紫绷带发膜，规格为250ml。兰雾紫包装与升级修护配方，是本次商品资料的识别重点，不与其他丝婷规格或香型互借。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页；完整成分、包装与使用感受以实际商品标示为准。",
  },
  facts: {
    kicker: "FORMULA & SIZE",
    title: "核心配方与规格",
    unit: "250ml / 单支",
    note: "本品为冲洗型护发产品，详情页未提供营养成分表，不填写食品营养数值。配方为官方详情说明，完整成分、顺序及含量以包装标示为准。",
    items: [
      {
        label: "发丝焕芯科技",
        value: "内重构 / 中紧实 / 外修护",
        note: "官方详情说明：重构受损发芯、补充细胞膜间复合物、添加植物蛋白形成修护膜。",
      },
      {
        label: "红石榴提取物",
        value: "包装标示添加",
        note: "纽崔莱同源红石榴；为护发产品成分说明，不代表本品为营养补充食品。",
      },
      {
        label: "植萃复配玻尿酸",
        value: "玻尿酸 + 天然植萃",
        note: "大分子玻尿酸用于锁水说明；详情页指出天然植萃主要为葵花籽复合精萃。",
      },
      {
        label: "关注发丝问题",
        value: "5 类",
        note: "干枯、分叉毛躁、脆弱易断、暗淡无光、化学损伤；不等于保证一次解决全部问题。",
      },
      {
        label: "净含量",
        value: "250ml",
        note: "兰雾紫单支软管包装，商品单位为支。",
      },
      {
        label: "详情页调香说明",
        value: "清新果香 / 柔和花香 / 沉静木香",
        note: "依次对应前调、中调、基调；具体香感以实物与实际使用为准。",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、保存条件与安全提醒，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "安全提醒",
  },
  closing: {
    kicker: "A GENTLE HAIR RITUAL",
    title: "给自己几分钟，温柔照顾受损发丝。",
    description:
      "洗发护发后，取适量涂抹于发中至发尾，冲洗完成护理。250ml 单支，适合把发膜加入日常秀发护理步骤。",
  },
  usage:
    "洗发及护发后，取适量涂抹于头发上，按摩片刻，停留3-5分钟，再用清水彻底冲洗干净。建议每周使用1-2次。详情页建议从耳下开始，里外穿插、均匀涂抹，避开头皮发根；用量可按发长与发量调整。",
  storage:
    "按包装标示，放置于阳光照射不到处，避免高温。使用后请保持包装清洁，避免污染产品。",
  warning:
    "仅供外用，避免接触眼睛。如不慎入眼，请立即用大量清水冲洗；如有不适或出现刺激、过敏，请暂停使用，必要时咨询医生。请置于儿童不易触及处，儿童须在成人指导下使用。",
  suitableFor:
    "包装标示受损发质适用；关注干枯、分叉毛躁、脆弱易断、暗淡无光或化学损伤等发丝问题，希望日常使用冲洗型发膜护理发中至发尾的人群。",
  notSuitableFor:
    "包装未标示明确不适宜人群，不应理解为无禁忌。仅供外用，避免接触眼睛；儿童须在成人指导下使用。如出现刺激、过敏等不适，请暂停使用并咨询医生。",
  specs: [
    { label: "商品编号", value: "41558" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷密集修护发膜" },
    { label: "商品别名", value: "丝婷紫绷带发膜" },
    { label: "净含量", value: "250ml" },
    { label: "包装规格", value: "单支软管装，包装色为兰雾紫" },
    { label: "产品类型", value: "发膜（冲洗型护发产品）" },
    {
      label: "使用方式",
      value: "洗发及护发后，取适量涂抹于头发，按摩片刻，停留3-5分钟，清水彻底冲洗；避开头皮发根，建议每周使用1-2次",
    },
    {
      label: "核心配方说明",
      value: "升级发丝焕芯科技、纽崔莱同源红石榴提取物、植萃复配玻尿酸、植物蛋白",
    },
    {
      label: "成分标示",
      value: "成分表列明水、鲸蜡硬脂醇、辛酸/癸酸甘油三酯等；完整成分及含量以包装标示为准",
    },
    { label: "保存方法", value: "按包装标示，置于阳光照射不到处，避免高温" },
    { label: "产品执行的标准编号", value: "国妆网备进字（粤）2025000027" },
    { label: "产地", value: "韩国" },
    { label: "不适宜人群", value: "包装未标示明确不适宜人群，不应理解为无禁忌" },
    {
      label: "注意事项",
      value: "仅供外用，避免接触眼睛；入眼后立即用大量清水冲洗；如出现刺激、过敏等不适，暂停使用并咨询医生；儿童须在成人指导下使用",
    },
    { label: "官方定价", value: "¥155.00" },
  ],
  skus: [
    {
      id: "amway-product-41558-250ml",
      name: "250ml 单支装",
      subtitle: "丝婷紫绷带 · 受损发质适用",
      priceCny: 155,
      netContentText: "250ml",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41558",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40784_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40784";

export const amwayShampoo40784: AmwayProduct = {
  key: "amway-shampoo-40784",
  skuCode: "40784",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷丰盈修护洗发露",
  shortName: "丝婷丰盈洗发露",
  subtitle: "蓬松不塌，轻盈修护",
  description:
    "专为脆弱易扁塌发质设计，以 0% 硅油配方（不添加聚二甲基硅氧烷）搭配氨基酸表活，温和洗去头皮与发丝上的多余油脂，洗后发根立挺、发丝轻盈。吴茱萸提取物与柳杉芽提取物协同 ENERJUVE 修护因子，帮助改善毛躁与断发，日常洗护即可保持蓬松感。",
  priceCny: 160,
  officialPriceCny: 160,
  salesText: "已售 1.7 万",
  collectionCount: 4057,
  badges: ["0% 硅油", "氨基酸表活", "植萃香氛"],
  galleryMode: "poster",
  theme: {
    forest: "#0b503b",
    forestDeep: "#07382a",
    green: "#0c6953",
    greenSoft: "#cfeadd",
    heroBg: "#eef8f3",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40784_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40784_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40784_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40784_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SATINIQUE",
    title: "蓬松不塌，洗出轻盈发量",
    description: "从清洁到修护，把扁塌与油腻留在浴室里。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "0% 硅油，清爽去油",
      description:
        "不添加聚二甲基硅氧烷，洗后头发轻盈无负担；氨基酸表活带来细密泡沫，帮助带走头皮多余油脂，清爽而不紧绷。",
    },
    {
      icon: "leaf",
      title: "植萃养护，发根立挺",
      description:
        "吴茱萸提取物与柳杉芽提取物，官方称有助于维稳头皮健康、修护头皮屏障；发根成膜支撑技术让细软发根立挺丰盈。",
    },
    {
      icon: "sparkles",
      title: "柔顺弹韧，减少断发",
      description:
        "ENERJUVE 专利强化修复因子帮助对抗毛躁，发丝顺滑一梳到底；官方测试中，按每 2 天一次使用 14 天，断发根数减少 68.45%。",
    },
  ],
  story: {
    kicker: "A LIGHTER ROUTINE",
    title: "洗完之后，头发是轻的",
    description:
      "温水打湿头发，取一泵洗发露在掌心揉开，用指腹轻轻按摩头皮，让细密泡沫带走一天的油脂与灰尘；冲净后，发根自然立起，发丝留下淡淡的柑橘与雪松香气。",
    note: "丝婷丰盈修护洗发露把清洁、蓬松与修护放在同一瓶里：0% 硅油配方减轻发丝负担，氨基酸表活温和净澈，植萃成分与修护因子照顾毛躁与断发。日常洗护，也能保持清爽蓬松。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与洗感",
    unit: "关键信息",
    note: "成分、香调与数据整理自官方详情页及包装标示；功效数据来自 30 位 18–55 岁健康女性受试者，在实验室监管下每 2 天使用一次、测试 14 天，实际效果因人而异。",
    items: [
      {
        label: "净含量",
        value: "750 mL",
        note: "按压泵头，适合日常洗护",
      },
      {
        label: "适用发质",
        value: "脆弱易扁塌发质",
        note: "包装标示：专为脆弱易扁塌发质设计",
      },
      {
        label: "0% 硅油",
        value: "不添加聚二甲基硅氧烷",
        note: "洗后发丝轻盈，减少负担",
      },
      {
        label: "氨基酸表活",
        value: "月桂酰肌氨酸钠",
        note: "温和清洁，帮助带走多余油脂",
      },
      {
        label: "植萃成分",
        value: "吴茱萸 + 柳杉芽",
        note: "官方称维稳头皮健康、修护头皮屏障",
      },
      {
        label: "功效测试",
        value: "14 天 · 30 位受试者",
        note: "断发根数 -68.45%，控油力 +29.59%",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、保存条件和注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHTER EVERYDAY",
    title: "让发根，重新站起来。",
    description: "从一瓶洗发露开始，把清爽、蓬松与柔顺留在每天的洗护里。",
  },
  specs: [
    { label: "商品编号", value: "40784" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷丰盈修护洗发露" },
    { label: "净含量", value: "750mL" },
    { label: "产品类型", value: "洗发露" },
    { label: "适用发质", value: "脆弱、易扁塌发质" },
    {
      label: "核心成分",
      value:
        "氨基酸表活月桂酰肌氨酸钠、吴茱萸果提取物、柳杉芽提取物、库拉索芦荟叶汁、白池花籽油、神经酰胺 NS/NG/NP 等；完整成分以包装标示为准",
    },
    {
      label: "香调",
      value:
        "前调甜橙、佛手柑、柠檬、绿茶；中调百里香、薰衣草、玫瑰、鲜姜；后调雪松、广藿香、黑豆香",
    },
    {
      label: "使用方法",
      value:
        "将适量洗发露涂抹于湿发，轻轻按摩头发及头皮以产生泡沫，后用清水冲洗干净",
    },
    {
      label: "保存方法",
      value: "请放置于阴凉干燥处，避免阳光照射及高温处",
    },
    { label: "产品执行的标准编号", value: "粤G妆网备字2022099792" },
    { label: "产品标准号", value: "Q/ALZG 109" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥160.00" },
  ],
  usage:
    "将适量洗发露涂抹于湿发，轻轻按摩头发及头皮以产生泡沫，后用清水冲洗干净。建议搭配丝婷丰盈修护护发素，先洗后护。",
  storage:
    "请放置于阴凉干燥处，避免阳光照射及高温处。携带外出时，将泵嘴按压至初始位置并旋紧，避免挤压渗漏。",
  warning:
    "仅限外用。如有不适，请暂停使用；如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。请置于儿童不易触及的地方。",
  suitableFor: "发丝细软、发根易扁塌、头皮易出油，希望洗后保持蓬松清爽的人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；头皮有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-shampoo-40784-750ml",
      name: "750mL 正装",
      subtitle: "0% 硅油 · 蓬松修护",
      priceCny: 160,
      netContentText: "750mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40784",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

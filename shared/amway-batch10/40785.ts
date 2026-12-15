import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40785_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40785";

export const amwayProduct40785: AmwayProduct = {
  key: "amway-product-40785",
  skuCode: "40785",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷丰盈修护护发素",
  shortName: "丰盈修护护发素",
  subtitle: "ENERJUVE 修护配方，洗后柔顺蓬松",
  description:
    "丝婷丰盈修护护发素，750mL泵瓶装。以ENERJUVE专利强化修复因子与胡桃籽提取物为特色成分，包装标示润泽保湿、柔顺顺滑与蓬松修护表现。洗发后涂抹湿发，停留1–3分钟再冲洗，为日常洗护增加护发步骤。",
  priceCny: 160,
  officialPriceCny: 160,
  salesText: "官网参考销量 5,995",
  collectionCount: 0,
  badges: ["750mL 单瓶", "ENERJUVE 配方", "润泽柔顺"],
  galleryMode: "product",
  theme: {
    forest: "#0f5a3b",
    forestDeep: "#083b27",
    green: "#137548",
    greenSoft: "#eaf5ef",
    heroBg: "#f8fcfa",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40785_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40785_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40785_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "洗护日常",
    title: "洗后加一步，柔顺蓬松有度",
    description:
      "750mL单瓶护发素，深绿色泵头搭配白色瓶身。洗发后使用，把日常洗护做成简单的两步。",
  },
  highlights: [
    {
      icon: "shield",
      title: "ENERJUVE 修护配方",
      description:
        "官方详情图将ENERJUVE列为专利强化修复因子。它是这款丰盈修护护发素的特色成分，配合洗后护发步骤使用。",
    },
    {
      icon: "droplets",
      title: "润泽保湿，柔顺顺滑",
      description:
        "包装标示润泽保湿、柔顺顺滑与蓬松修护表现；官方图文介绍对干枯毛躁发丝的护理，实际效果因人而异。",
    },
    {
      icon: "sparkles",
      title: "清新香气，日常护发",
      description:
        "包装标示香气清新自然；官方详情图介绍柑橘前调、花香中调与木质后调。香氛感受与使用体验因人而异。",
    },
  ],
  story: {
    kicker: "护发小仪式",
    title: "洗发之后，留下柔顺的一步",
    description:
      "洗发后，将护发素均匀涂抹于湿发，轻柔按摩，停留1–3分钟再以清水冲净。无需额外拆分或调配，把护发放进日常洗护的顺序里。",
    note:
      "本品为750mL单瓶丰盈修护护发素，不包含洗发露、按摩梳或蒸发帽。官方图文中的洗护搭配及换购信息，不代表本商品包含这些商品。特色成分为ENERJUVE专利强化修复因子与胡桃籽提取物，具体使用表现以包装标示和个人体验为准。",
    captionLabel: "官方产品资料",
    captionNote:
      "以下图文整理自安利云购官方商品页及商品包装图，实际包装、效果与使用感受以到货实物及个人体验为准。",
  },
  facts: {
    kicker: "FORMULA",
    title: "配方与使用规格",
    unit: "单瓶 750mL",
    note:
      "配方与规格整理自官方详情图和包装标签；包装未见营养成分表，实际以包装标示为准。",
    items: [
      {
        label: "净含量",
        value: "750mL",
        note: "单瓶正装，非洗发水与护发素组合装",
      },
      {
        label: "产品类型",
        value: "护发素",
        note: "洗发后使用；包装未单列产品分类，以包装标示为准",
      },
      {
        label: "专利强化修复因子",
        value: "ENERJUVE",
        note: "官方详情图标注的特色修护成分",
      },
      {
        label: "植萃成分",
        value: "胡桃籽提取物",
        note: "官方详情图标注；具体成分及含量以包装标示为准",
      },
      {
        label: "主要成分",
        value: "水、硅氧烷与护发调理成分",
        note: "含环五聚二甲基硅氧烷、鲸蜡醇、硬脂醇、山嵛基三甲基氯化铵等",
      },
      {
        label: "使用时间",
        value: "1–3分钟",
        note: "涂抹湿发并轻柔按摩，停留后以清水冲净",
      },
    ],
  },
  notice: {
    kicker: "使用前须知",
    title: "购买与使用须知",
    description: "本商品为750mL单瓶护发素，请先确认规格、用法与保存要求。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "日常洗护",
    title: "洗后加一步，柔顺自然一点。",
    description:
      "750mL单瓶护发素，洗发后涂抹湿发，停留1–3分钟再冲净，把日常护发留在一个简单的步骤里。",
  },
  specs: [
    { label: "商品编号", value: "40785" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷丰盈修护护发素" },
    { label: "净含量", value: "750mL" },
    { label: "包装形式", value: "泵瓶装，单瓶正装" },
    {
      label: "产品类型",
      value: "护发素；标签未单列产品分类，具体以包装标示为准",
    },
    {
      label: "特色成分",
      value: "ENERJUVE专利强化修复因子、胡桃籽提取物（官方详情图标注）",
    },
    {
      label: "主要成分",
      value:
        "水、环五聚二甲基硅氧烷、鲸蜡醇、硬脂醇、山嵛基三甲基氯化铵、硬脂酰胺丙基二甲胺、聚二甲基硅氧烷、柠檬酸、羟乙基纤维素、异丙醇、（日用）香精等；完整配料以包装标示为准",
    },
    {
      label: "其他微量成分",
      value:
        "含白池花（LIMNANTHES ALBA）籽油、PCA钠、胡桃（JUGLANS REGIA）籽提取物、神经酰胺NS/NG/NP及多种氨基酸等；完整配料以包装标示为准",
    },
    {
      label: "使用方法",
      value: "洗发后，取适量产品均匀涂抹于湿发上，并轻柔按摩。停留1–3分钟后以清水冲净。",
    },
    { label: "储存条件", value: "请勿放置于阳光照射处及高温处。" },
    {
      label: "安全提示",
      value:
        "如有不适，请暂停使用。如不慎入眼，请立即用大量清水冲洗；症状持续或严重时，请咨询医生。请置于儿童不易触及的地方。",
    },
    { label: "不适宜人群", value: "包装未标示专门的不适宜人群。" },
    { label: "营养成分表", value: "包装未见营养成分表。" },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2021610482",
    },
    { label: "产品标准号", value: "Q/ALZG113" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "备案人", value: "安利（中国）日用品有限公司" },
    { label: "生产企业", value: "广州捷通日化制造有限公司" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥160.00" },
  ],
  usage:
    "洗发后，取适量产品均匀涂抹于湿发上，并轻柔按摩。停留1–3分钟后以清水冲净。",
  storage:
    "请勿放置于阳光照射处及高温处。使用后保持泵头和瓶口清洁，避免污染内容物。",
  warning:
    "如有不适，请暂停使用。如不慎入眼，请立即用大量清水冲洗；症状持续或严重时，请咨询医生。请置于儿童不易触及的地方。",
  suitableFor:
    "希望洗发后增加护发步骤、关注干枯毛躁与柔顺蓬松表现的消费者。具体适用情况以个人体验及包装标示为准。",
  notSuitableFor:
    "包装未标示专门的不适宜人群。如有不适，请暂停使用；请置于儿童不易触及的地方。",
  skus: [
    {
      id: "amway-product-40785-750ml",
      name: "750mL 正装",
      subtitle: "丰盈修护护发素 · 单瓶",
      priceCny: 160,
      netContentText: "750mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40785",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

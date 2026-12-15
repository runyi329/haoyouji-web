import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41461_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41461";

export const amwayEssenceOil41461: AmwayProduct = {
  key: "amway-essence-oil-41461",
  skuCode: "41461",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿超萃菁纯精华油",
  shortName: "超萃菁纯精华油",
  subtitle: "身心双养，油养年轻",
  description:
    "以乳香精油、超萃沙棘果油与 5 重御龄精华油复配，油类与油性成分组合，滋润感更强。轻旋瓶盖自动注满滴管，取适量于掌心温热后按压上脸，质地轻盈，配合按摩吸收后无浮油残留。",
  priceCny: 1138,
  officialPriceCny: 1138,
  salesText: "已售 6,417",
  collectionCount: 510,
  badges: ["养身心", "补脂质", "修光老"],
  galleryMode: "poster",
  theme: {
    forest: "#5c3a1a",
    forestDeep: "#3a220e",
    green: "#b07a2a",
    greenSoft: "#f6ead5",
    heroBg: "#fbf6ee",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41461_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41461_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41461_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41461_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "养身心，补脂质，修光老",
    description:
      "把放松的香气、脂质的滋养与淡纹护理，收进每晚的一管精华油里。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "液体黄金乳香精油",
      description:
        "乳香精油含单萜烯，带来温润木质香；官方评估显示，受试者使用 30 分钟后压力因子减少 37%。",
    },
    {
      icon: "flask",
      title: "5 重御龄精华油",
      description:
        "燕麦神经酰胺、千日菊油、白池花籽油、植物角鲨烷与灵芝孢子粉油复配，层层补脂质，润养皮脂膜。",
    },
    {
      icon: "sparkles",
      title: "超萃沙棘果油",
      description:
        "专研萃取技术保留成分高活性；官方 4 周实测显示，肌肤饱满度 +29%、弹性 +23%，脸颊皱纹 -16%。",
    },
  ],
  story: {
    kicker: "OIL NOURISHING RITUAL",
    title: "一滴油，把夜晚调回松弛",
    description:
      "轻旋瓶盖，滴管自动注满。把琥珀色的精华油滴在掌心搓热，先闻一闻温润的木质香，再轻轻按压上脸。",
    note: "雅姿首款「身心双养」面部精华油，把乳香精油的香气、5 重御龄精华油的脂质滋养与沙棘果油的修护放在一起。日常按压、按摩或 30 分钟油敷，都可以按自己的节奏来。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与实测数据",
    unit: "关键信息",
    note: "成分与数据整理自官方详情页及包装标示；胶原与弹性蛋白数据来自离体皮肤模型评估，4 周肌肤数据来自第三方人体评估，实际效果因人而异。",
    items: [
      { label: "净含量", value: "50mL", note: "深琥珀色玻璃瓶，金色瓶盖" },
      {
        label: "核心油脂",
        value: "5 重御龄精华油",
        note: "燕麦神经酰胺、千日菊油、白池花籽油、植物角鲨烷、灵芝孢子粉油",
      },
      { label: "香氛成分", value: "乳香精油", note: "含单萜烯，温润木质香" },
      { label: "修护成分", value: "超萃沙棘果油", note: "专研萃取，保留成分高活性" },
      {
        label: "4 周实测",
        value: "饱满度 +29%",
        note: "弹性 +23%，脸颊皱纹 -16%、法令纹 -20%",
      },
      {
        label: "取用设计",
        value: "滴管自动注满",
        note: "轻旋瓶盖即可取量，肤感轻盈",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "用量、使用方式、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CALMER EVENING",
    title: "把松弛，留给每晚的最后一滴油。",
    description: "从掌心的一点点温度开始，让滋养与香气一起慢慢落下。",
  },
  specs: [
    { label: "商品编号", value: "41461" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿超萃菁纯精华油" },
    { label: "净含量", value: "50mL" },
    { label: "产品类型", value: "面部精华油（化妆品）" },
    {
      label: "主要成分",
      value:
        "辛酸/癸酸甘油三酯、角鲨烷、灵芝提取物、白池花籽油、椰子果提取物、乳香油、聚硅氧烷-15、燕麦仁提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "轻旋瓶盖自动注满滴管，取适量于掌心，双手揉搓至掌心温热后于面部轻轻按压，轻柔按摩至吸收",
    },
    {
      label: "保存方法",
      value: "建议存放在阴凉、干燥、避光的地方，避免高温和阳光直射",
    },
    { label: "产品标准号", value: "GB/T 29990" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2025042408" },
    { label: "生产许可证号", value: "浙妆20220015" },
    { label: "产地", value: "浙江" },
    { label: "官方定价", value: "¥1,138.00" },
  ],
  usage:
    "轻旋瓶盖，滴管自动注满；取适量精华油于掌心，双手揉搓至掌心温热后，于面部轻轻按压，轻柔按摩至吸收即可。可搭配雅姿微晶水、雅姿仙草面膜做 30 分钟身心油敷护理，具体搭配与顺序以官方建议为准。",
  storage: "建议存放在阴凉、干燥、避光的地方，避免高温和阳光直射。",
  warning:
    "仅限外用，不可内服。请避免精华油直接接触眼睛；如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。请置于儿童不易触及处；如有不适，请暂停使用。",
  suitableFor:
    "有较强滋养、淡纹、嘭弹紧致需求的肌肤；官方资料显示本品经安全性测试，敏感肌适用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-essence-oil-41461-50ml",
      name: "50mL 正装",
      subtitle: "身心双养 · 5 重御龄精华油",
      priceCny: 1138,
      netContentText: "50mL",
      unitLabel: "瓶",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41461",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

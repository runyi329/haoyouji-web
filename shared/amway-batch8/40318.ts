import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40318_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40318";

export const amwayProduct40318: AmwayProduct = {
  key: "amway-product-40318",
  skuCode: "40318",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿®金粹焕能乳霜",
  shortName: "金粹焕能乳霜",
  subtitle: "奢养容颜，恒驻时光",
  description:
    "以珍稀栀子花干细胞精萃为核心护肤成分，搭配针叶樱桃、菠菜叶、红景天根提取物等多种活性成分，针对肌肤松弛、细纹与轮廓感做日常养护。柔润乳霜质地，易推开不挑肤，50mL 一罐，早晚用在精华之后、防晒之前。",
  priceCny: 2198,
  officialPriceCny: 2198,
  salesText: "已售 782",
  collectionCount: 3685,
  badges: ["栀子花精萃", "细胞动能科技", "柔润乳霜"],
  galleryMode: "poster",
  theme: {
    forest: "#3e2c16",
    forestDeep: "#241a0e",
    green: "#a9833f",
    greenSoft: "#f6eedd",
    heroBg: "#fbf7f0",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40318_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40318_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40318_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40318_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SUPREME LX",
    title: "一罐乳霜，照顾松弛与轮廓",
    description:
      "从栀子花精萃到细胞动能科技，把紧致、充盈与提拉收进每天早晚的最后一步。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "栀子花干细胞精萃",
      description:
        "官方详情页称其为核心护肤成分，指成分表中的栀子（GARDENIA FLORIDA）花提取物，用于改善肌肤松弛，再现紧致弹嫩。",
    },
    {
      icon: "flask",
      title: "高效细胞动能科技",
      description:
        "配方含纽崔莱针叶樱桃提取物、卵磷脂、菠菜叶提取物、红景天根提取物等多种活性成分；官方说明其对抗岁月痕迹、充盈紧实肌底。",
    },
    {
      icon: "droplets",
      title: "柔润乳霜，易推开",
      description:
        "滋养奢润，肤感优越；官方评估适合混合性、油性、干性与中性等多种肤质，早晚均可使用。",
    },
  ],
  story: {
    kicker: "SUPREME LX RITUAL",
    title: "把三分钟，留给脸和颈部",
    description:
      "挖勺取适量乳霜于指尖，均匀涂抹于面部与颈部；食指与中指弯曲，沿下巴向上刮至太阳穴，再从法令纹沿脸颊往眼角提拉，最后用两个大拇指从锁骨沿颈部往下巴处提拉。",
    note: "金粹焕能乳霜在雅姿的护肤步骤里排在精华之后、防晒之前，帮助锁住前序护肤的营养成分。官方人体功效评价显示，64 名受试者使用 4 周后全脸皱纹与紧致度、使用 8 周后面颈弹性较基线有改善；建议持续使用，效果因人而异。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "核心成分与用法",
    unit: "关键信息",
    note: "成分与用法整理自官方详情页与包装标示；测试数据来自官方人体功效评价，效果因人而异。",
    items: [
      {
        label: "核心成分",
        value: "栀子花干细胞精萃",
        note: "指成分表中的栀子（GARDENIA FLORIDA）花提取物",
      },
      {
        label: "活性成分",
        value: "针叶樱桃 + 菠菜 + 红景天",
        note: "另含卵磷脂等，组成高效细胞动能科技",
      },
      {
        label: "质地",
        value: "柔润乳霜",
        note: "滋养奢润，易推开不挑肤",
      },
      {
        label: "净含量",
        value: "50mL",
        note: "单罐装，以挖勺取用",
      },
      {
        label: "适用肤质",
        value: "多种肤质",
        note: "混合性、油性、干性、中性",
      },
      {
        label: "实测周期",
        value: "4 周 / 8 周",
        note: "64 名受试者人体功效评价，效果因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "TIMELESS, EVERY DAY",
    title: "把从容，留给每天的早晚。",
    description:
      "一罐 50mL，从精华之后到防晒之前，把紧致与充盈做成日常的收尾动作。",
  },
  specs: [
    { label: "商品编号", value: "40318" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    {
      label: "产品名称",
      value: "雅姿®金粹焕能乳霜（ARTISTRY SUPREME LX Regenerating Cream）",
    },
    { label: "净含量", value: "50mL" },
    { label: "产品类型", value: "面霜（乳霜）" },
    {
      label: "使用方法",
      value:
        "每日早晚在洁面润肤后，以挖勺取适量乳霜于指尖，在全脸与颈部以向上推抹方式轻柔抹匀",
    },
    {
      label: "使用顺序",
      value: "柔肤水、肌底液、精华之后，防晒之前；日间建议搭配雅姿防晒产品",
    },
    {
      label: "主要成分",
      value:
        "水、甘油、矿脂、丁二醇、角鲨烷、甘油三（乙基己酸）酯、聚二甲基硅氧烷、菠菜叶提取物、水解燕麦、栀子花提取物等；完整成分以包装标示为准",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 22" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2019078174" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "生产企业", value: "广州捷通日化制造有限公司" },
    { label: "产地", value: "广东" },
    {
      label: "包装版本",
      value: "新旧包装随机发货，纸盒外观与文字以实物为准",
    },
    { label: "官方定价", value: "¥2,198.00" },
  ],
  usage:
    "每日早晚在洁面、柔肤水、精华之后使用。以挖勺取适量乳霜于指尖，在全脸与颈部以向上推抹的方式轻柔抹匀；配合官方 3 分钟提拉手法：沿下巴向上刮至太阳穴，从法令纹沿脸颊往眼角提拉，再用两个大拇指从锁骨沿颈部往下巴处提拉。日间最后一步建议搭配雅姿防晒产品。",
  storage:
    "于干燥阴凉处储存，避免阳光直射。使用后请盖紧瓶盖，并请于包装标注的限期使用日期前用完。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。敏感肌经测试温和舒适，但个体敏感程度不同，初次使用建议先在耳后小面积试用；如敏感问题反复严重，请先咨询医生再选择护肤品。",
  suitableFor:
    "官方评估适合混合性、油性、干性与中性等多种肤质；适合关注肌肤松弛、细纹与轮廓感的日常抗老护理人群，早晚均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如敏感问题反复严重，请先咨询医生。",
  skus: [
    {
      id: "amway-product-40318-50ml",
      name: "50mL 正装",
      subtitle: "栀子花精萃 · 柔润乳霜",
      priceCny: 2198,
      netContentText: "50mL",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40318",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

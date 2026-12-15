import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40850_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40850";

export const amwayMakeupWipes40850: AmwayProduct = {
  key: "amway-makeup-wipes-40850",
  skuCode: "40850",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "卸妆",
  name: "雅姿净透水润卸妆巾 35片",
  shortName: "净透水润卸妆巾",
  subtitle: "植萃柔护，一片卸净日常妆",
  description:
    "以红石榴、山茶花、薰衣草、红景天、月见草等多种天然植萃搭配 Viscose 材料膜布，取出即可轻柔擦拭淡妆，浓妆处先轻敷 10–15 秒再顺着肌肤纹理擦拭。一片相当于卸妆水、化妆棉与洗面奶，减少反复拉扯，卸妆完毕后冲洗干净。",
  priceCny: 60,
  officialPriceCny: 60,
  salesText: "已售 6,172",
  collectionCount: 700,
  badges: ["洁净保湿", "植萃呵护", "柔软亲肤"],
  galleryMode: "poster",
  theme: {
    forest: "#6f3f5b",
    forestDeep: "#4b2a3d",
    green: "#b87c99",
    greenSoft: "#fbeef4",
    heroBg: "#fdf9fb",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_40850_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40850_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40850_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40850_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "植萃柔护，卸妆也可以养肤",
    description:
      "从日常淡妆到眼唇浓妆，一片带走彩妆，也把温和与水润留在脸上。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "一片三效，少一步拉扯",
      description:
        "一片相当于卸妆水、化妆棉与洗面奶；在妆容处轻敷 10–15 秒，再顺着肌肤纹理擦拭，日常淡妆与眼唇彩妆都能照顾到。",
    },
    {
      icon: "leaf",
      title: "多种天然植萃，温和清洁",
      description:
        "红石榴、山茶花、薰衣草、红景天、月见草、海水仙等植萃成分，配方温和清洁不刺激，卸妆的同时给肌肤一点柔润。",
    },
    {
      icon: "shield",
      title: "Viscose 膜布，柔润亲肤",
      description:
        "Viscose 由粘胶纤维纺织而成，膜布锁水亲肤、更柔软水润，减少擦拭时对娇嫩肌肤的拉扯；敏感肌可用，材料绿色可降解。",
    },
  ],
  story: {
    kicker: "MAKEUP OFF, CARE ON",
    title: "卸下妆容，也卸下一天的疲惫",
    description:
      "加班回家，或健身后想尽快清爽，抽出一片卸妆巾，在眼妆处轻敷十几秒，再顺着肌肤纹理擦过脸颊；用完后冲洗干净，镜子里的脸回到干净、柔软的状态。",
    note: "卸妆巾的价值，在于把卸妆水、化妆棉和洗面奶合成一步。雅姿净透水润卸妆巾以多种天然植萃搭配 Viscose 膜布，让日常卸妆少一点步骤，也少一点拉扯。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "使用参考",
    note: "参数与用法整理自官方详情长图及包装标示；实际包装、成分与使用效果以到货实物为准。",
    items: [
      { label: "净含量", value: "175g（35片）", note: "袋装，翻盖抽取" },
      {
        label: "膜布材质",
        value: "Viscose",
        note: "粘胶纤维纺织的亲肤面料",
      },
      {
        label: "植萃成分",
        value: "多种天然植萃",
        note: "红石榴、山茶花、薰衣草、红景天、月见草等",
      },
      {
        label: "一片三效",
        value: "卸妆水 + 化妆棉 + 洗面奶",
        note: "官方详情图示",
      },
      {
        label: "敷擦手法",
        value: "轻敷 10–15 秒",
        note: "妆容处先敷，再顺纹理擦拭",
      },
      { label: "卸后步骤", value: "冲洗干净", note: "按使用说明冲洗" },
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
    kicker: "A CLEANER EVERYDAY",
    title: "把卸妆，变成一步就完成的事。",
    description: "从抽出一片开始，让每天的清洁更简单，也更温和。",
  },
  specs: [
    { label: "商品编号", value: "40850" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿净透水润卸妆巾 35片" },
    { label: "净含量", value: "175g（35片）" },
    { label: "产品类型", value: "卸妆巾" },
    {
      label: "膜布材质",
      value: "Viscose（粘胶纤维纺织的亲肤面料）",
    },
    {
      label: "主要成分",
      value:
        "水、棕榈酸异丙酯、棕榈酸乙基己酯、双丙甘醇、甜菜碱、甘油等，含红石榴、山茶花、薰衣草、红景天等植萃；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "取出卸妆巾，沿脸部肌肤轻柔擦拭淡妆；遇浓妆时在妆容处先轻敷 10–15 秒再擦拭；卸妆完毕后冲洗干净",
    },
    { label: "保存方法", value: "存放于阴凉干燥处，注意密封" },
    {
      label: "注意事项",
      value: "避免直接接触眼睛；如有不适请暂停使用；请置于儿童不易触及的地方",
    },
    { label: "产品执行的标准编号", value: "粤G妆网备字2022010673" },
    { label: "产品标准号", value: "Q/ALZG 134" },
    { label: "生产许可证号", value: "粤妆20160081" },
    { label: "产地", value: "广东" },
    { label: "备案人", value: "广州捷通日化制造有限公司" },
    { label: "生产企业", value: "诺斯贝尔化妆品股份有限公司" },
    { label: "官方定价", value: "¥60.00" },
  ],
  usage:
    "取出卸妆巾，沿脸部肌肤轻柔擦拭淡妆；擦拭眼周时请闭上双眼，避免触及眼睛。遇浓妆时，在妆容处先轻敷 10–15 秒，再顺着肌肤纹理轻轻擦拭，卸妆完毕后冲洗干净。",
  storage:
    "请存放在阴凉干燥处，注意密封，避免阳光直射与高温；开封后请及时盖紧翻盖，取用后保持密封。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。肌肤有破损、红肿或明显不适时请暂停使用；如出现过敏反应，请停止使用并咨询医生。",
  suitableFor:
    "日常淡妆与眼唇彩妆的卸除；出差旅行、聚会改妆、健身前后等需要快速卸妆的场景；希望减少反复擦拭与拉扯的人群，敏感肌也可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；眼周使用时请闭上双眼，避免产品直接接触眼睛。",
  skus: [
    {
      id: "amway-makeup-wipes-40850-35",
      name: "35 片 正装",
      subtitle: "175g · Viscose 膜布",
      priceCny: 60,
      netContentText: "175g（35片）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40850",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

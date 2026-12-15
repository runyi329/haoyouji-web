import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41254_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41254";

export const amwayProduct41254: AmwayProduct = {
  key: "amway-product-41254",
  skuCode: "41254",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿®深透水润面膜[包装升级，美力焕新]",
  shortName: "深透水润面膜",
  subtitle: "24小时保湿，净润合一",
  description:
    "雅姿深透水润面膜为水洗式面膜，净含量100g。官方以挪威峡湾冰川水、浆果精粹与笼形补水因子组成三重补水搭配，搭配丝滑奶油质地；24小时保湿来自第三方测试，实际效果因人而异。",
  priceCny: 295,
  officialPriceCny: 295,
  salesText: "已售 5,299",
  collectionCount: 0,
  badges: ["24小时保湿", "三重补水搭配", "100g水洗面膜"],
  galleryMode: "product",
  theme: {
    forest: "#1d6670",
    forestDeep: "#104852",
    green: "#47b6b5",
    greenSoft: "#e5f6f5",
    heroBg: "#f2f8f7",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_41254_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41254_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41254_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "三重补水搭配",
    title: "把补水的不同层次，装进一支面膜",
    description:
      "冰川水、浆果精粹与笼形补水因子，配合丝滑奶油质地，按官方说明轻柔推抹后冲洗。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "挪威峡湾冰川水",
      description:
        "官方详情以挪威峡湾冰川水作为补水配方特色，配合水洗式面膜的日常面部护理。",
    },
    {
      icon: "leaf",
      title: "夏威夷浆果精粹",
      description:
        "官方所称浆果精粹对应成分表中的蔬食埃塔棕果油，作为配方中的浆果成分搭配。",
    },
    {
      icon: "shield",
      title: "笼形补水因子",
      description:
        "官方所称笼形补水因子指成分表中的甘油与甘油聚丙烯酸酯，配合其他保湿成分。",
    },
  ],
  story: {
    kicker: "水润面膜护理",
    title: "留5至10分钟，给面部一次水润护理",
    description:
      "洁面后取适量，轻柔推抹于全脸，避开眼周；停留后以温水冲洗干净。包装标示净含量100g，采用绿色调包装与浅灰包装盒。",
    note:
      "官方将配方概括为冰川水、浆果精粹与笼形补水因子三重搭配，并展示丝滑奶油质地。24小时保湿数据来自33位21至49岁测试者参与的第三方测试，实际效果因人而异；包装未标示专门的年龄或人群禁忌。",
    captionLabel: "官方产品资料",
    captionNote:
      "名称、规格、用法与图片整理自本SKU官方商品页及包装实拍；完整配料、批次与生产信息以到货实物包装标示为准。",
  },
  facts: {
    kicker: "配方与规格",
    title: "核心配方与产品信息",
    unit: "官方标示",
    note:
      "配方整理自官方详情图中的包装背面；该图注明夏威夷浆果精粹为蔬食埃塔棕果油，笼形补水因子为甘油与甘油聚丙烯酸酯。完整成分与微量成分以实物包装标示为准。",
    items: [
      {
        label: "挪威峡湾冰川水",
        value: "补水配方特色",
        note: "官方产品详情标示",
      },
      {
        label: "浆果精粹",
        value: "蔬食埃塔棕果油",
        note: "官方脚注对应成分表",
      },
      {
        label: "笼形补水因子",
        value: "甘油、甘油聚丙烯酸酯",
        note: "官方脚注对应成分表",
      },
      {
        label: "24小时保湿",
        value: "第三方测试数据",
        note: "33位21至49岁测试者参与；实际效果因人而异",
      },
      {
        label: "质地",
        value: "丝滑奶油质地",
        note: "官方产品展示",
      },
      {
        label: "净含量",
        value: "100g/支",
        note: "实物包装正面标示100g",
      },
    ],
  },
  notice: {
    kicker: "购买前须知",
    title: "使用方式与注意事项",
    description:
      "按包装背面说明洁面后使用，避开眼周，停留5至10分钟后用温水冲洗。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用时注意",
  },
  closing: {
    kicker: "日常水润护理",
    title: "把轻柔补水，留给面部日常。",
    description: "100g一支，按包装说明取量、停留与冲洗，让水洗面膜成为一次简单的面部护理。",
  },
  specs: [
    { label: "商品编号", value: "41254" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®深透水润面膜" },
    { label: "官方商品名称", value: "雅姿®深透水润面膜[包装升级，美力焕新]" },
    { label: "净含量", value: "100g/支" },
    {
      label: "产品类型",
      value: "水洗式面膜（官网关键词与使用说明整理；包装未单列产品类型）",
    },
    {
      label: "主要成分",
      value:
        "水、甘油、聚二甲基硅氧烷、硬脂酸、矿脂、丁二醇等；另有微量成分，完整配料以包装标示为准",
    },
    {
      label: "配方特色",
      value:
        "挪威峡湾冰川水、蔬食埃塔棕果油（浆果精粹）、甘油与甘油聚丙烯酸酯（笼形补水因子）；具体用量以包装标示为准",
    },
    {
      label: "使用说明",
      value: "洁面后，取适量产品轻柔推抹于全脸，避开眼周区域；停留5至10分钟后用温水冲洗干净",
    },
    { label: "储存条件", value: "请避免阳光直射，存放于阴凉处" },
    {
      label: "24小时保湿数据",
      value: "第三方评估，33位21至49岁测试者参与24小时肌肤表现测试；实际效果因人而异",
    },
    {
      label: "不适宜人群",
      value: "包装未标示专门的不适宜人群；如有不适，请暂停使用",
    },
    { label: "备案号", value: "粤G妆网备字2022032291" },
    { label: "包装", value: "绿色调软管；浅灰包装盒，正面标示100g" },
    { label: "官方定价", value: "¥295.00" },
  ],
  usage:
    "洁面后，取适量产品轻柔推抹于全脸，避开眼周区域。停留5至10分钟后，用温水冲洗干净。",
  storage: "请避免阳光直射，存放于阴凉处。",
  warning:
    "避免直接接触及眼睛。如有不适，请暂停使用。24小时保湿为第三方测试数据，实际效果因人而异；完整成分、批次信息与产品标示以实物包装为准。",
  suitableFor:
    "有面部保湿护理需求、能按包装说明使用水洗式面膜的消费者。",
  notSuitableFor:
    "包装未标示专门的不适宜人群；如对成分过敏或使用后出现不适，请暂停使用。",
  skus: [
    {
      id: "amway-product-41254-100g",
      name: "100g正装",
      subtitle: "水洗式面膜 · 24小时保湿",
      priceCny: 295,
      netContentText: "100g/支",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41254",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

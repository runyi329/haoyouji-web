import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41533_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41533";

export const amwayProduct41533: AmwayProduct = {
  key: "amway-product-41533",
  skuCode: "41533",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "雅姿三维御时粉金胶囊精华",
  shortName: "雅姿胶囊精华",
  subtitle: "一粒抚纹，三维御时",
  description:
    "以赤芝提取物、盐生杜氏藻提取物与红没药醇、姜根提取物组成三维配方，分别对应抗氧、抗糖与抗应激的日常护理。60 粒独立胶囊，质地润而不油，早晚清洁调肤后取一粒，涂抹面部与颈部。",
  priceCny: 1220,
  officialPriceCny: 1220,
  salesText: "已售 2,230",
  collectionCount: 3882,
  badges: ["1粒抚纹", "植物基胶囊", "三维御时"],
  galleryMode: "poster",
  theme: {
    forest: "#8c4a4b",
    forestDeep: "#4b2528",
    green: "#c08a6e",
    greenSoft: "#f6e3dc",
    heroBg: "#fdf4f1",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41533_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41533_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41533_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41533_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一粒胶囊，三个方向",
    description:
      "抗氧、抗糖、抗应激，被装进同一粒粉金色胶囊；早晚各一粒，给日常护肤一个明确的节奏。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三重成分，对应三维",
      description:
        "赤芝提取物对应抗氧，盐生杜氏藻提取物对应抗糖，红没药醇与姜根提取物对应抗应激；官方称 20g 灵芝孢子粉仅能萃取 1g 孢子油。",
    },
    {
      icon: "package",
      title: "雅姿首款胶囊形式精华",
      description:
        "每粒 380mg，一次一粒，扭转顶端即可开启；胶囊为植物基外壳，官方称其纯净安全。",
    },
    {
      icon: "droplets",
      title: "润而不油，各肤质适用",
      description:
        "官方称一抹好吸收、丰盈柔润，各肤质适用；敏感肌经过安全性测试，但个体差异仍需留意。",
    },
  ],
  story: {
    kicker: "3D ANTI-AGING",
    title: "把御时，收进一粒胶囊",
    description:
      "粉金色的胶囊躺在透明罐里，早晚各取一粒：捏住底部，扭转顶端两圈，向上打开，把精华挤到掌心，再抹上面部与颈部。",
    note: "雅姿把抗氧化、抗糖化与抗应激放在同一粒胶囊中，对应官方所说的三维御时；植物基外壳对储存条件较敏感，记得盖紧瓶盖、避开热源与阳光。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心成分与规格",
    unit: "关键信息",
    note: "成分、测试数据与用法整理自官方详情长图；完整成分表及包装版本以实物标示为准。",
    items: [
      {
        label: "抗氧成分",
        value: "赤芝提取物",
        note: "官方称 20g 灵芝孢子粉仅能萃取 1g 孢子油",
      },
      {
        label: "抗糖成分",
        value: "盐生杜氏藻提取物",
        note: "官方称粉红微藻菁萃源自死海等极境",
      },
      {
        label: "舒缓成分",
        value: "红没药醇 + 姜根提取物",
        note: "官方称为专研修敏因子",
      },
      {
        label: "净含量",
        value: "60 粒 × 380mg",
        note: "每粒 380mg，一盒 60 粒",
      },
      {
        label: "官方测试",
        value: "33 位受访者，4 周",
        note: "数据来自第三方评估，实际效果因人而异",
      },
      {
        label: "胶囊外壳",
        value: "植物基",
        note: "对储存条件较敏感，用后需拧紧瓶盖",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "用量、开启方式、储存条件与适用肤质，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "ONE CAPSULE, EVERY DAY",
    title: "每天两粒，慢慢御时。",
    description:
      "不急着在一夜之间改变，只把抗氧、抗糖与抗应激，放进早晚各一粒的日常里。",
  },
  specs: [
    { label: "商品编号", value: "41533" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿三维御时粉金胶囊精华" },
    { label: "净含量", value: "60 × 380mg" },
    { label: "产品类型", value: "面部精华（胶囊型）" },
    {
      label: "主要成分",
      value:
        "聚二甲基硅氧烷、霍霍巴籽油、红花籽油、赤芝提取物、盐生杜氏藻提取物、红没药醇、姜根提取物、神经酰胺 NP、生育酚等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "每日早晚清洁调肤后，取一粒，扭转胶囊顶端打开，挤压底部使精华流至掌心，涂抹于面部及颈部至吸收",
    },
    {
      label: "使用顺序",
      value:
        "清洁、调肤后使用；日间可搭配雅姿小橘灯精华，夜间可搭配雅姿抚痕紧致精华乳（官方搭配建议）",
    },
    {
      label: "保存方法",
      value: "阴凉干燥处，避免阳光直射和高湿度环境；用后拧紧瓶盖",
    },
    { label: "执行标准编号", value: "国妆网备进字（粤）2024001378" },
    { label: "原产国", value: "韩国" },
    { label: "官方定价", value: "¥1,220.00" },
  ],
  usage:
    "每日早晚清洁、调肤后，取一粒胶囊，轻轻捏住底部，扭转顶端两圈并向上打开（也可用剪刀剪开顶端）；挤压胶囊底部使精华流至掌心，用指尖均匀涂抹于面部及颈部，轻柔涂抹至吸收。",
  storage:
    "储存在阴凉干燥处，避免阳光直射和高湿度环境。胶囊为植物基外壳，对储存条件较敏感；每次使用后拧紧瓶盖，避免受潮导致胶囊黏连。",
  warning:
    "仅供外用，请勿吞食；避免直接接触眼睛。如有不适，请暂停使用；敏感问题反复或严重时，请先咨询医生。请置于儿童不易触及处。",
  suitableFor:
    "官方称各肤质适用，敏感肌也可使用；适合关注干纹、细纹、暗黄与松弛，希望早晚各加一粒精华的成年人。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；请勿吞服。",
  skus: [
    {
      id: "amway-product-41533-60caps",
      name: "60 粒装",
      subtitle: "三维御时 · 植物基胶囊",
      priceCny: 1220,
      netContentText: "60 × 380mg",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41533",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

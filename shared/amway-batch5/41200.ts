import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41200_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41200";

export const amwayBodyWash41200: AmwayProduct = {
  key: "amway-body-wash-41200",
  skuCode: "41200",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜滋润沐浴乳 400ML",
  shortName: "雅蜜沐浴乳 400ml",
  subtitle: "多效净润，浴见原生肌",
  description:
    "以橄榄油神经酰胺与透明质酸钠为核心，协同白奇亚籽植萃精华，兼顾清洁与滋润；氨基酸表活温和净透，洗后不干涩紧绷。清新花果调香，乳液质地易起泡、一冲即净，适合日常沐浴使用。",
  priceCny: 88,
  officialPriceCny: 88,
  salesText: "已售 2.4 万",
  collectionCount: 2683,
  badges: ["14 天净润", "氨基酸表活", "清新花果调"],
  galleryMode: "poster",
  theme: {
    forest: "#5c341d",
    forestDeep: "#3f2012",
    green: "#c67a3a",
    greenSoft: "#f9ecdd",
    heroBg: "#fdf7ed",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41200_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 17 },
    (_, index) =>
      `${AMWAY_41200_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41200_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41200_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY G&H",
    title: "一瓶多效，净润锁养",
    description: "从清洁到滋润，把沐浴后的干涩紧绷，交给一次温和的冲洗。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "温和洁净，洗后不紧绷",
      description:
        "含洁面级氨基酸表活月桂酰肌氨酸钠，云感泡沫帮助带走油腻、污渍与灰尘；官方消费者自测中，91% 认同沐浴后不会干涩紧绷。",
    },
    {
      icon: "leaf",
      title: "橄榄油神经酰胺 + 玻尿酸",
      description:
        "橄榄油神经酰胺（神经酰胺 NP）协同透明质酸钠，帮助强韧肌肤屏障、锁住水分；搭配白奇亚籽植萃精华，兼顾滋润与抗氧化护理。",
    },
    {
      icon: "sparkles",
      title: "清新花果调，芬芳沐浴",
      description:
        "前调多汁桃香与清新柑橘，中调百合、茉莉、玫瑰、橙花，后调日光菊、雪松与香草；沐浴时香气氤氲，给日常留一点松弛。",
    },
  ],
  story: {
    kicker: "A NOURISHING RITUAL",
    title: "把沐浴，变成一天里最松弛的几分钟",
    description:
      "温水打湿身体，取一泵乳液在浴球上揉开，云感泡沫铺满全身；深呼吸，让花果香在浴室里散开，再一冲即净。",
    note: "雅蜜滋润沐浴乳以橄榄油神经酰胺、透明质酸钠与白奇亚籽植萃精华，把清洁、补水与滋润放在同一瓶里；洗完不干涩紧绷，也不需要复杂的步骤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与肤感",
    unit: "关键信息",
    note: "成分与数据整理自官方详情页及包装标示；百分比数据来自 150 位 18–50 岁受访者为期 2 周的消费者自测，实际效果因人而异。",
    items: [
      {
        label: "氨基酸表活",
        value: "月桂酰肌氨酸钠",
        note: "洁面级表活，温和净透",
      },
      {
        label: "橄榄油神经酰胺",
        value: "神经酰胺 NP",
        note: "帮助强韧肌肤屏障",
      },
      {
        label: "透明质酸钠",
        value: "锁水滋润",
        note: "搭配神经酰胺，补水锁水",
      },
      {
        label: "白奇亚籽",
        value: "西班牙鼠尾草籽油",
        note: "协同抗氧化护理",
      },
      {
        label: "消费者自测",
        value: "150 位 · 2 周",
        note: "91% 认同沐浴后柔软丝滑",
      },
      {
        label: "纯净配方",
        value: "4 项不添加",
        note: "动物来源成分、硫酸盐表活、人工色素、卡松防腐剂",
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
    kicker: "A SOFTER EVERYDAY",
    title: "让每一次沐浴，都留下柔润。",
    description: "从一瓶沐浴乳开始，把清洁、滋润与清香留在每天的浴室里。",
  },
  specs: [
    { label: "商品编号", value: "41200" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜滋润沐浴乳 400ML" },
    { label: "净含量", value: "400mL" },
    { label: "产品类型", value: "沐浴乳" },
    {
      label: "香型",
      value:
        "清新花果调（前调桃香、柑橘；中调百合、茉莉、玫瑰、橙花；后调日光菊、雪松、香草）",
    },
    {
      label: "核心成分",
      value:
        "水、C14-16 烯烃磺酸钠、椰油酰胺丙基羟磺基甜菜碱、月桂酰肌氨酸钠、牛油果树果脂、神经酰胺 NP、透明质酸钠、西班牙鼠尾草籽油等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "湿润肌肤后，取适量涂于浴球或手中，涂抹于身体，轻轻按摩至起泡后冲洗干净",
    },
    { label: "保存方法", value: "储存在阴凉干燥处，避免阳光直射" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2023112048" },
    { label: "产品标准号", value: "Q/ALZG 114" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥88.00" },
  ],
  usage:
    "湿润肌肤后，取适量本品涂于浴球或手中，涂抹于身体，轻轻按摩至起泡后冲洗干净。",
  storage:
    "储存在阴凉干燥处，避免阳光直射。携带外出时，将泵嘴按压至初始位置并旋紧，避免撒漏。",
  warning:
    "仅限外用。如有不适，请暂停使用；如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。请置于儿童不易触及的地方。",
  suitableFor: "关注沐浴后肌肤干涩、紧绷，希望清洁同时兼顾滋润的成年人。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-body-wash-41200-400ml",
      name: "400mL 正装",
      subtitle: "清新花果调 · 净润养肤",
      priceCny: 88,
      netContentText: "400mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41200",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

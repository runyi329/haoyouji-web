import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_999785_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/999785";

export const amwayProduct999785: AmwayProduct = {
  key: "amway-product-999785",
  skuCode: "999785",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "身体护理",
  name: "个护洗护明星组合",
  shortName: "个护洗护组合",
  subtitle: "沐浴到口腔，四件配齐",
  description:
    "组合含雅蜜滋润沐浴乳 1L、雅蜜滋润身体乳 400ml，以及丽齿健多效白茶牙膏 200g 与薄荷口腔清新喷雾剂 11g，覆盖沐浴、润体与口腔护理。四款均为安利云购在售星品，按日常洗护顺序搭配，适合想一次配齐居家个护的人。",
  priceCny: 405,
  officialPriceCny: 405,
  salesText: "已售 4,579",
  collectionCount: 432,
  badges: ["四件组合", "1L 大瓶装", "香氛级调香"],
  galleryMode: "poster",
  theme: {
    forest: "#6d3a21",
    forestDeep: "#472414",
    green: "#c97a43",
    greenSoft: "#fbeadf",
    heroBg: "#fdf8f1",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_999785_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_999785_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_999785_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_999785_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY THIS SET",
    title: "把浴室到口腔，收进一套组合",
    description:
      "四件都是日常会用到的规格：大瓶沐浴乳、按压式身体乳、家用牙膏与随身喷雾，按洗护顺序各司其职。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "沐浴乳 + 身体乳，净润两步",
      description:
        "沐浴乳 1L 大橘瓶以乳木果油搭配橄榄油神经酰胺与玻尿酸，浴后补水不拔干；身体乳 400ml 以 3 倍乳木果油搭配神经酰胺与玻尿酸，帮助修护肌肤屏障。",
    },
    {
      icon: "sparkles",
      title: "香氛级调香，花果层次",
      description:
        "前调多汁桃香与清新柑橘，中调百合、茉莉、玫瑰与橙花，后调日光菊、雪松与香草；沐浴时留一点花果香气。",
    },
    {
      icon: "shield",
      title: "口腔两件，早晚与随身",
      description:
        "丽齿健多效白茶牙膏含益生菌 ADP-1 与含氟配方 REMINACT，照顾牙釉质与牙龈；薄荷口腔清新喷雾剂 11g，细密薄雾，需要时轻喷一下。",
    },
  ],
  story: {
    kicker: "HOME SPA ROUTINE",
    title: "把浴室，变成一天里最松弛的十分钟",
    description:
      "热水冲开沐浴乳的花果香，1L 大瓶按压两下就够全身；擦干后趁肌肤还带着水汽，涂上身体乳。最后挤一截白茶牙膏，出门前再喷一下薄荷喷雾。",
    note: "这套组合把沐浴、润体和口腔护理放在一起：雅蜜负责洗后不拔干的净润两步，丽齿健负责早晚的清洁与清新；四件都是日常会用到的规格，适合家庭常备。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "SET COMPOSITION",
    title: "套装组成与关键信息",
    unit: "四件套",
    note: "信息整理自官方详情长图；功效数据来自官方引用的第三方评估，实际效果因人而异。",
    items: [
      {
        label: "套装组成",
        value: "4 件",
        note: "沐浴乳 1L、身体乳 400ml、牙膏 200g、喷雾剂 11g",
      },
      {
        label: "沐浴乳",
        value: "1L 大橘瓶",
        note: "乳木果油添加量较旧款增加 50 倍，含橄榄油神经酰胺与玻尿酸",
      },
      {
        label: "身体乳",
        value: "400ml 小蜜橘",
        note: "3 倍乳木果油，搭配神经酰胺与玻尿酸",
      },
      {
        label: "保湿表现",
        value: "14 天水分流失 -50.10%",
        note: "第三方评估，150 位 18–50 岁受访者单用身体乳 2 周自测",
      },
      {
        label: "纯净美妆配方",
        value: "不含动物来源成分",
        note: "符合《化妆品纯净美妆通则》，不含 PP 防腐剂",
      },
      {
        label: "口腔护理",
        value: "ADP-1 + 含氟配方",
        note: "牙膏含益生菌 ADP-1；喷雾剂为 11g 细密薄雾",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "四件产品的使用方式、保存条件与适用人群各不相同，开封前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY RITUAL",
    title: "把精致，放进每天的洗护里。",
    description: "从浴室的热气到出门前的一喷，四件产品各司其职；日常的松弛感，往往就藏在这些小动作里。",
  },
  specs: [
    { label: "商品编号", value: "999785" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "个护洗护明星组合" },
    { label: "净含量", value: "1000ml + 400ml + 200g + 11g（四件套）" },
    {
      label: "产品类型",
      value: "个护洗护套装（沐浴乳、身体乳、牙膏、口腔清新喷雾剂）",
    },
    {
      label: "套装组成",
      value:
        "雅蜜®滋润沐浴乳「净润养肤大橘瓶」1000ml；雅蜜®滋润身体乳「润养修护小蜜橘」400ml；丽齿健™多效白茶牙膏 200g；丽齿健™薄荷口腔清新喷雾剂 11g",
    },
    {
      label: "主要成分",
      value:
        "沐浴乳与身体乳：乳木果油、橄榄油神经酰胺、玻尿酸、西班牙鼠尾草籽油等；牙膏：益生菌 ADP-1（副干酪乳杆菌 GMNL-33）、含氟配方；喷雾剂：薄荷精油；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "沐浴乳取适量揉搓起泡后冲洗；身体乳于浴后涂抹全身；牙膏每日早晚配合牙刷使用；喷雾剂需要时对准口腔轻喷",
    },
    {
      label: "香型",
      value:
        "沐浴乳与身体乳为花果香（前调多汁桃香、清新柑橘；中调百合、茉莉、玫瑰、橙花；后调日光菊、雪松、香草）；牙膏为白茶香",
    },
    {
      label: "保存方法",
      value: "阴凉干燥处保存，避免阳光直射与高温；开封后按包装标示期限使用",
    },
    { label: "官方定价", value: "¥405.00" },
  ],
  usage:
    "沐浴时取适量沐浴乳，加水揉搓起泡后涂抹全身，再以清水冲净；浴后趁肌肤微湿，取适量身体乳涂抹全身，手肘、小腿等干燥部位可重点叠加。牙膏每日早晚配合牙刷使用；薄荷口腔清新喷雾剂可随身携带，需要时对准口腔轻喷。",
  storage:
    "未开封时置于阴凉干燥处，避免阳光直射与高温；沐浴乳、身体乳开封后建议在包装标示期限内用完；喷雾剂使用后盖好瓶盖，与牙膏一同放在儿童不易取到的位置。",
  warning:
    "仅限外用，避免接触眼睛。肌肤有伤口、红肿或不适时请暂停使用沐浴乳与身体乳；如出现过敏反应，请停止使用并咨询医生。牙膏与喷雾剂仅供口腔使用，请勿吞食；儿童使用牙膏请在成人指导下控制用量。请置于儿童不易触及处。",
  suitableFor:
    "希望一次配齐沐浴、润体与口腔护理的成年人；适合家庭日常洗护，或作为居家个护的常备组合。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时，暂缓使用沐浴乳与身体乳；儿童使用请在成人指导下进行。",
  skus: [
    {
      id: "amway-product-999785-set",
      name: "四件套",
      subtitle: "沐浴乳 1L + 身体乳 400ml + 牙膏 200g + 喷雾剂 11g",
      priceCny: 405,
      netContentText: "1000ml + 400ml + 200g + 11g",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=999785",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

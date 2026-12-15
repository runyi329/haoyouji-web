import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41553_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41553";

export const amwayProduct41553: AmwayProduct = {
  key: "amway-product-41553",
  skuCode: "41553",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "秀发护理",
  name: "丝婷清爽去屑洗发露280ml",
  shortName: "清爽去屑洗发露 280mL",
  subtitle: "雾岩灰轻松瓶，2%水杨酸搭配姜根精萃",
  description:
    "丝婷清爽去屑洗发露采用雾岩灰丝婷轻松瓶包装，单瓶280mL。官方详情资料标示2%水杨酸，搭配姜根精萃与天然植萃，围绕头皮清洁与去屑设计；前调清新果香，中调柔和花香，基调沉静木香。完整配料与配方信息以包装标示为准。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "官网参考销量：已售 5,653 件",
  collectionCount: 0,
  badges: ["雾岩灰轻松瓶", "2%水杨酸", "姜根精萃", "280mL"],
  galleryMode: "poster",
  theme: {
    forest: "#5b6773",
    forestDeep: "#394752",
    green: "#8f7b50",
    greenSoft: "#e8edf1",
    heroBg: "#f6f8f9",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41553_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_41553_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41553_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "SATINIQUE 轻松瓶",
    title: "从洗发开始，把头皮照顾妥帖",
    description:
      "雾岩灰包装搭配水杨酸、姜根精萃与自然香调，围绕本款清爽去屑洗发露的日常洗护体验展开，不借用其他系列或护发素配方。",
  },
  highlights: [
    {
      icon: "flask",
      title: "2%水杨酸",
      description:
        "官方详情图标示2%水杨酸，围绕头皮油脂清洁与去屑设计；配方浓度及完整成分以实物包装标示为准。",
    },
    {
      icon: "leaf",
      title: "姜根与天然植萃",
      description:
        "详情图介绍新增纽崔莱同源姜根，并注明天然植萃主要指葵花籽复合精萃；具体成分与含量以包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "三层自然香调",
      description:
        "前调清新果香、中调柔和花香、基调沉静木香，让日常洗发多一份清新的自然感。",
    },
  ],
  story: {
    kicker: "A CLEANER HAIR-CARE RITUAL",
    title: "清爽，从一次细致的洗发开始",
    description:
      "温水浸湿头发，揉出泡沫，再用指腹轻柔按摩头皮。把去屑清洁、植萃搭配与清新的香调，放进每一次日常洗发里，不必把洗护过程变得复杂。",
    note: "官方详情图展示使用2周、4周后的头屑减少测试，数值分别为16%、41%；第三方测试由32名受试者参与，实际效果因人而异。以上为官方测试资料，不等同于医疗效果，不能替代针对头皮疾病的治疗。",
    captionLabel: "官方产品资料",
    captionNote:
      "以下图文整理自安利云购官方商品页。本页仅展示SKU 41553的280mL洗发露，不包含其他规格或护发素；实际配方、使用与保存要求以到货实物标示为准。",
  },
  facts: {
    kicker: "FORMULA & CARE",
    title: "本款配方与包装规格",
    unit: "官方配方资料",
    note: "本款为洗发露，所供详情资料未展示营养成分表。以下成分信息整理自官方详情图；测试结果受个体差异影响，具体配方与含量以包装标示为准。",
    items: [
      {
        label: "水杨酸",
        value: "2%",
        note: "官方详情图标示的浓度；完整配方与含量以实物包装标示为准。",
      },
      {
        label: "姜根精萃",
        value: "新增搭配",
        note: "详情图称纽崔莱同源姜根；具体原料形式与含量以包装标示为准。",
      },
      {
        label: "天然植萃",
        value: "葵花籽复合精萃",
        note: "官方脚注注明天然植萃主要指葵花籽复合精萃；具体含量以包装标示为准。",
      },
      {
        label: "香调",
        value: "果香·花香·木香",
        note: "前调清新果香，中调柔和花香，基调沉静木香。",
      },
      {
        label: "官方测试",
        value: "2周·4周",
        note: "详情图展示不同时间点测试；实际效果因人而异，不以宣传数值替代个人使用结果。",
      },
      {
        label: "产品规格",
        value: "280mL",
        note: "SKU 41553，单瓶丝婷轻松瓶包装，雾岩灰色。",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买前核对实物标签",
    description: "本品为洗发露，不是护发素，也不是成套洗护礼盒。完整配料、具体禁忌人群与注意事项请以到货包装标示为准。",
    usageTitle: "怎么洗",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "FRESH. CLEAN. EVERYDAY.",
    title: "把清爽，留给日常洗发。",
    description: "单瓶280mL，丝婷轻松瓶包装。确认自己的洗护需要，核对实物配方与使用要求，再开始每一次洗护。",
  },
  usage:
    "先用温水浸湿头发和发丝。取适量洗发露于掌心，揉搓出绵密泡沫后覆盖头皮和发丝，以指腹打圈按摩，再用温水冲洗干净。使用频率可根据个人需要调整；具体用量以包装标示为准。",
  storage:
    "使用后请盖紧瓶盖，置于阴凉干燥处，避免阳光直射及高温；具体保存条件以包装标示为准。",
  warning:
    "使用前请核对包装上的具体禁忌人群与注意事项。仅按标示用于洗发，不作其他用途。如使用中出现持续不适，请停止使用并咨询专业人士；不将包装未标示理解为无禁忌。",
  suitableFor:
    "希望进行日常去屑清洁的人群。是否适用需结合个人头皮状况，并核对包装标示；具体禁忌人群信息所供图片未能清晰确认。",
  notSuitableFor:
    "所供标签图未能清晰确认具体不适宜人群；请以实物包装标示为准，不将未标示理解为无禁忌。",
  specs: [
    { label: "商品编号", value: "41553" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷清爽去屑洗发露280ml" },
    { label: "净含量", value: "280mL，单瓶装" },
    { label: "包装", value: "丝婷轻松瓶，雾岩灰色；本SKU不包含750mL规格或其他产品" },
    { label: "产品类型", value: "洗发露（具体产品类型与包装标示以实物为准）" },
    {
      label: "特色成分",
      value:
        "官方详情图标示2%水杨酸、姜根精萃与天然植萃（主要指葵花籽复合精萃）；完整配料表与含量以包装标示为准",
    },
    { label: "香调", value: "前调清新果香、中调柔和花香、基调沉静木香" },
    { label: "备案号", value: "粤G妆网备字2024201265" },
    {
      label: "使用方法",
      value:
        "温水浸湿头发，取适量揉出泡沫，覆盖头皮和发丝并以指腹按摩，再冲净；具体用量与使用频率以包装标示为准",
    },
    {
      label: "保存方法",
      value: "使用后盖紧瓶盖，置于阴凉干燥处，避免阳光直射及高温；具体条件以包装标示为准",
    },
    {
      label: "注意事项",
      value:
        "所供标签图中的具体使用禁忌与注意事项未能清晰确认，请核对实物标示；使用中出现持续不适请停止使用",
    },
    {
      label: "不适宜人群",
      value:
        "所供图片未能清晰确认；以实物包装标示为准，不将未标示理解为无禁忌",
    },
    { label: "官方定价", value: "¥75.00" },
  ],
  skus: [
    {
      id: "amway-product-41553-280ml",
      name: "280mL 单瓶装",
      subtitle: "丝婷清爽去屑洗发露 · 雾岩灰轻松瓶",
      priceCny: 75,
      netContentText: "280mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41553",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

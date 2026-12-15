import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40471_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40471";

export const amwayProduct40471: AmwayProduct = {
  key: "amway-product-40471",
  skuCode: "40471",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿保湿面膜",
  shortName: "雅姿保湿面膜",
  subtitle: "7 分钟沁透，补水锁水",
  description:
    "以纽崔莱绿茶植萃、双分子玻尿酸、泛醇与白茅根提取物为核心，柔滑蛋奶凝乳质地，洁面后薄涂全脸，停留约 7 分钟再用温水洗净。适合熬夜后、换季时或约会前的日常补水护理，可每天使用。",
  priceCny: 255,
  officialPriceCny: 255,
  salesText: "已售 3,379",
  collectionCount: 2558,
  badges: ["保湿小绿罐", "双分子玻尿酸", "三重润护"],
  galleryMode: "poster",
  theme: {
    forest: "#33582b",
    forestDeep: "#1f3a1a",
    green: "#6f9c46",
    greenSoft: "#eaf3df",
    heroBg: "#f7faf2",
  },
  galleryImages: Array.from(
    { length: 13 },
    (_, index) => `${AMWAY_40471_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_40471_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40471_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40471_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "7 分钟，给肌肤一层水润",
    description:
      "从密集补水到锁水保湿，再到润养舒缓，一罐完成日常的补水敷护。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "三重润护，补水进阶",
      description:
        "密集补水让肌肤盈润，锁水保湿帮助牢锁水分，润养舒缓让肌肤远离紧绷，补水与锁水一步一步完成。",
    },
    {
      icon: "leaf",
      title: "多重养肤成分",
      description:
        "纽崔莱绿茶植萃（茶（CAMELLIA SINENSIS）叶提取物）、双分子玻尿酸（透明质酸钠）、泛醇与白茅根提取物搭配，为干燥肌肤补充水分与润泽。",
    },
    {
      icon: "sparkles",
      title: "柔滑凝乳，7 分钟敷护",
      description:
        "柔滑蛋奶凝乳质地，绵密润护每一寸肌肤；洁面后薄涂全脸，避开眼周与唇部，停留约 7 分钟后以温水洗净，可每天使用。",
    },
  ],
  story: {
    kicker: "7-MINUTE RITUAL",
    title: "7 分钟，把水润敷回脸上",
    description:
      "熬夜后的清晨、换季的午后，洁面后用布巾吸干水分，取适量薄涂全脸，等 7 分钟，再用温水洗净，接着日常护肤。",
    note: "保湿小绿罐把补水、锁水与舒缓放在同一罐里，质地柔滑，气味是绿茶与柑橘交织的清新香。它不是睡眠面膜，敷完需要洗净。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & USE",
    title: "核心成分与敷护方式",
    unit: "关键信息",
    note: "成分、用法与实测数据整理自官方详情页；完整成分及包装版本以实物标示为准。",
    items: [
      {
        label: "核心植萃",
        value: "纽崔莱绿茶植萃",
        note: "指成分表中的茶（CAMELLIA SINENSIS）叶提取物",
      },
      {
        label: "保湿成分",
        value: "双分子玻尿酸",
        note: "指成分表中的透明质酸钠",
      },
      {
        label: "舒缓成分",
        value: "泛醇",
        note: "指成分表中的泛醇",
      },
      {
        label: "植物提取",
        value: "白茅根提取物",
        note: "指成分表中的白茅（IMPERATA CYLINDRICA）根提取物",
      },
      {
        label: "建议敷护时间",
        value: "约 7 分钟",
        note: "官方建议单次使用时间 7 分钟左右，之后以温水洗净",
      },
      {
        label: "实测反馈",
        value: "94% / 94% / 91%",
        note: "105 位 21–50 岁受访者参与 14 天体验，至少使用 4 次；为自我评估，实际效果因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "敷护时间、清洗方式、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么敷",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A HYDRATED EVERYDAY",
    title: "7 分钟，把水润留给自己。",
    description:
      "从洁面后的薄涂开始，让补水、锁水与舒缓成为每天都能坚持的小事。",
  },
  specs: [
    { label: "商品编号", value: "40471" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®保湿面膜" },
    { label: "净含量", value: "100g/罐" },
    { label: "产品类型", value: "面膜（水洗型，非睡眠面膜）" },
    {
      label: "主要成分",
      value:
        "水、甘油、矿脂、辛酸/癸酸甘油三酯等；含茶（CAMELLIA SINENSIS）叶提取物、透明质酸钠、泛醇、白茅（IMPERATA CYLINDRICA）根提取物；完整成分以包装标示为准",
    },
    {
      label: "香气",
      value: "前调清新绿茶与柑橘果香，中调宁静花香，尾调温暖麝香",
    },
    { label: "质地", value: "柔滑蛋奶凝乳质地" },
    {
      label: "使用方法",
      value:
        "洁面后用布巾吸干水分，取适量产品薄涂整个面部，避开眼周及唇部区域；停留约 7 分钟后以温水清洗干净，随后延续其他护肤流程，可每天使用",
    },
    {
      label: "适用肤质",
      value: "适合各种肤质使用；敏感肌人群使用前建议先在耳后试用",
    },
    {
      label: "包装版本",
      value: "ARTISTRY SIGNATURE SELECT 个性化系列 100g；新旧包装交替，以实物为准",
    },
    {
      label: "保存方法",
      value: "使用后盖紧罐盖，贮存于阴凉干燥处，避免阳光直射与高温",
    },
    { label: "官方定价", value: "¥255.00" },
  ],
  usage:
    "洁面后用布巾吸干水分，取适量产品薄涂整个面部，避开眼周及唇部区域；等待约 7 分钟，让面膜滋润肌肤，再以温水清洗干净，随后延续其他护肤流程。可每天使用，也可根据肌肤状态调整使用频率。",
  storage:
    "使用后请盖紧罐盖，贮存于阴凉干燥处，避免阳光直射与高温。开封后的使用期限以包装标示为准。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。敏感肌人群使用前，建议先在耳后试用并等待后续结果。请置于儿童不易触及处。",
  suitableFor:
    "适合各种肤质使用，尤其适合熬夜后、换季时或约会前需要补水保湿的日常护理。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如出现过敏反应，请停止使用并咨询医生。",
  skus: [
    {
      id: "amway-hydrating-mask-40471-100g",
      name: "100g 正装",
      subtitle: "保湿小绿罐 · 7 分钟敷护",
      priceCny: 255,
      netContentText: "100g",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40471",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41069_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41069";

export const amwayArtistrySerum41069: AmwayProduct = {
  key: "amway-artistry-serum-41069",
  skuCode: "41069",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿玻尿酸钠维C多效精华液",
  shortName: "玻尿酸维C多效精华",
  subtitle: "鲜混10%维C，三重玻尿酸",
  description:
    "以 10% 精纯左旋维C 与三重玻尿酸钠为核心，采用鲜存双剂型设计，按下鲜存帽、摇匀 60 秒后使用。质地轻盈，适合日常早间护肤，在柔肤水、肌底液之后、面霜之前使用。",
  priceCny: 550,
  officialPriceCny: 550,
  salesText: "已售 2,097",
  collectionCount: 2213,
  badges: ["10%维C", "三重玻尿酸", "鲜存帽"],
  galleryMode: "poster",
  theme: {
    forest: "#6f3d18",
    forestDeep: "#3f2410",
    green: "#d9822b",
    greenSoft: "#f9e7d3",
    heroBg: "#fff8f1",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_41069_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41069_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41069_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41069_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一支精华，现混现用",
    description:
      "把维生素C粉与玻尿酸钠精华液分开保存，激活时再混合，给日常护肤多一步鲜活的多效抗氧化护理。",
  },
  highlights: [
    {
      icon: "flask",
      title: "10% 精纯左旋维C",
      description:
        "每支含 1.34g 维生素C粉，与 12ml 玻尿酸钠精华液混合后，维C浓度为 10%；鲜混鲜用，帮助减少维C因光照、受热而氧化。",
    },
    {
      icon: "droplets",
      title: "三重玻尿酸钠",
      description:
        "大分子、中分子、微分子透明质酸钠分层搭配，分别侧重锁水、充盈与深透，帮助肌肤保持水润饱满。",
    },
    {
      icon: "package",
      title: "鲜存帽设计，现混现用",
      description:
        "取下滴管帽，换上鲜存帽拧紧；按下帽顶，上下摇晃 60 秒充分混合，再换回滴管帽取用。",
    },
  ],
  story: {
    kicker: "FRESH MIX",
    title: "按下鲜存帽，摇出新鲜一支",
    description:
      "一取一换、一按一摇、一换一抹，三步完成激活：让 1.34g 维生素C粉落入 12ml 玻尿酸钠精华液，摇匀后取适量涂抹于全脸。",
    note: "维生素C遇光、遇热容易氧化，鲜存设计把粉末与精华液分开保存，用到时再混合；激活后建议低温避光，并在 30 天内用完。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分与用法信息整理自官方详情页；具体成分、含量及包装版本以实物标示为准。",
    items: [
      {
        label: "核心成分",
        value: "10% 精纯左旋维C",
        note: "1.34g 维生素C粉与 12ml 精华液混合后的浓度",
      },
      {
        label: "保湿体系",
        value: "三重玻尿酸钠",
        note: "大分子、中分子、微分子分层搭配",
      },
      {
        label: "紧致成分",
        value: "二重胜肽",
        note: "乙酰基八肽-3、二肽二氨基丁酰苄基酰胺二乙酸盐",
      },
      {
        label: "植萃成分",
        value: "白奇亚籽油",
        note: "宏邦奇亚白奇亚籽，采用微脂囊技术",
      },
      {
        label: "净含量",
        value: "12ml + 1.34g",
        note: "玻尿酸钠精华液 12ml，维生素C粉 1.34g",
      },
      {
        label: "使用期限",
        value: "激活后 30 天",
        note: "低温避光保存，变为深褐色时停用",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "鲜存帽混合、使用顺序、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么激活与使用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "FRESH DAILY GLOW",
    title: "把新鲜维C，留给每天的早晨。",
    description:
      "从激活那一刻开始计时，30 天内用完这一支，让早间护肤多一步鲜活的抗氧化护理。",
  },
  specs: [
    { label: "商品编号", value: "41069" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿玻尿酸钠维C多效精华液" },
    {
      label: "净含量",
      value: "12ml + 1.34g（2号玻尿酸钠精华液 12ml，1号维生素C粉 1.34g）",
    },
    {
      label: "产品类型",
      value: "面部精华液（双剂型：维生素C粉 + 玻尿酸钠精华液）",
    },
    {
      label: "主要成分",
      value:
        "抗坏血酸（维生素C）；水、透明质酸钠、泛醇、甘草酸二钾、人参根提取物、乙酰基八肽-3、二肽二氨基丁酰苄基酰胺二乙酸盐、西班牙鼠尾草籽油等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "取下滴管帽，换上鲜存帽拧紧；按下鲜存帽，上下摇晃 60 秒使其充分混合；换回滴管帽，取适量涂抹于全脸",
    },
    {
      label: "使用顺序",
      value: "柔肤水、肌底液之后，面霜之前；早间使用后搭配防晒",
    },
    {
      label: "保存方法",
      value:
        "混合前于阴凉避光处保存，不可冷冻；混合后放入冰箱冷藏室保存，并于 30 天内用完",
    },
    { label: "执行标准", value: "Q/ALZG 44（以包装标示为准）" },
    { label: "官方定价", value: "¥550.00" },
  ],
  usage:
    "首次使用时，取下滴管帽，换上鲜存帽并拧紧；按下鲜存帽，使帽中维生素C粉落入精华液，上下摇晃约 60 秒至充分混合，再换回滴管帽。取适量涂抹于全脸，建议在柔肤水、肌底液之后、面霜之前使用；早间使用后请搭配防晒。",
  storage:
    "混合前于阴凉避光处保存，不可冷冻；混合后放入冰箱冷藏室保存，并尽量在 30 天内用完。若精华液变为深褐色，请停止使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。维生素C混合后会随时间逐渐变黄，透明至黄色属正常，变为深褐色则不可使用。请置于儿童不易触及处。",
  suitableFor:
    "官方资料显示各类肤质可用，适合关注肌肤暗沉、干燥、细纹与松弛的日常护肤人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；精华液变为深褐色时请勿使用。",
  skus: [
    {
      id: "amway-artistry-serum-41069-12ml-1.34g",
      name: "一支装 12ml + 1.34g",
      subtitle: "鲜混维C · 三重玻尿酸",
      priceCny: 550,
      netContentText: "12ml + 1.34g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41069",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

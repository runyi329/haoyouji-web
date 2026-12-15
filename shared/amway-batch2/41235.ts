import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41235_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41235";

export const amwayBodyWash41235: AmwayProduct = {
  key: "amway-body-wash-41235",
  skuCode: "41235",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜水润沐浴露 1L",
  shortName: "水润沐浴露",
  subtitle: "植萃润养，洗出水光肌",
  description:
    "以双重氨基酸型表活温和清洁，搭配天冬滋润蛋白、锁水磁石与白奇亚籽植萃精华，泡沫丰富易冲洗，洗后水润不紧绷。佛手柑精油与清新花果调，让沐浴留下舒缓香气。",
  priceCny: 168,
  officialPriceCny: 168,
  salesText: "已售 2.9 万",
  collectionCount: 2772,
  badges: ["植萃润养", "大师调香", "温和净肤"],
  galleryMode: "poster",
  theme: {
    forest: "#1f4f63",
    forestDeep: "#143845",
    green: "#2f7f95",
    greenSoft: "#e3f3f6",
    heroBg: "#f4fafb",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_41235_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41235_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41235_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41235_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY YAMEI",
    title: "把沐浴，变成一场水光 SPA",
    description: "从温和净澈到植萃润养，再到一缕佛手柑香，一瓶照顾沐浴的三个层次。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "双重氨基酸，温和净透",
      description:
        "以氨基酸型表活清洁肌肤，泡沫丰富、易冲洗不假滑，洗后不紧绷。",
    },
    {
      icon: "leaf",
      title: "植萃润养，水润柔滑",
      description:
        "天冬滋润蛋白、锁水磁石与白奇亚籽植萃精华协同，帮助肌肤保持水润柔软。",
    },
    {
      icon: "sparkles",
      title: "大师调香，清新花果调",
      description:
        "佛手柑精油调香，柑橘、玫瑰与琥珀交织，沐浴后留下清新花果香。",
    },
  ],
  story: {
    kicker: "BATH RITUAL",
    title: "让浴室，留一小片水光",
    description:
      "水流冲走一天的灰尘与疲惫，柑橘与白花的香气在蒸汽里慢慢散开。洗完擦干，肌肤还是软的、润的，浴室里留一点清新的余香。",
    note: "雅蜜水润沐浴露把清洁与润养放在同一瓶里：双重氨基酸型表活负责温和净澈，天冬滋润蛋白、锁水磁石与白奇亚籽植萃精华负责留住水润；1L 按压装，适合日常使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方",
    unit: "官方标示",
    note: "配方与卖点整理自官方详情页；具体成分、含量及使用效果以包装标示为准。",
    items: [
      {
        label: "清洁体系",
        value: "双重氨基酸型表活",
        note: "温和净透，易冲洗不假滑",
      },
      {
        label: "润养成分",
        value: "天冬滋润蛋白",
        note: "润养肌底，洗后水润不紧绷",
      },
      {
        label: "保湿成分",
        value: "锁水磁石",
        note: "糖类同分异构体，帮助持续保湿",
      },
      {
        label: "植萃精华",
        value: "白奇亚籽",
        note: "西班牙鼠尾草籽油，帮助强韧肌肤屏障",
      },
      {
        label: "香氛",
        value: "佛手柑精油",
        note: "大师调香，清新花果调",
      },
      {
        label: "配方",
        value: "6 大不添加",
        note: "硫酸盐表活、尼泊金酯、卡松、人工色素等",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件和注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A HYDRATING RITUAL",
    title: "把水润，留在每一次沐浴之后。",
    description: "一瓶 1L 的日常沐浴露，温和洗净，也留一点清新香气。",
  },
  specs: [
    { label: "商品编号", value: "41235" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜水润沐浴露 1L" },
    { label: "净含量", value: "1L" },
    { label: "产品类型", value: "沐浴露" },
    { label: "香型", value: "清新花果调（佛手柑精油）" },
    {
      label: "主要成分",
      value:
        "水、C14-16 烯烃磺酸钠、甘油、椰油酰胺丙基甜菜碱、月桂醇聚醚磺基琥珀酸酯二钠、甲基椰油酰基牛磺酸钠、月桂酰肌氨酸钠等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "湿润肌肤后取适量于掌心或浴球，揉搓起泡后按摩全身，以清水冲净",
    },
    { label: "保存方法", value: "阴凉干燥处，避免高温与阳光直射" },
    { label: "备案号", value: "粤G妆网备字2023285737" },
    { label: "产品标准号", value: "Q/ALZG 114" },
    { label: "官方定价", value: "¥168.00" },
  ],
  usage:
    "湿润肌肤后，取适量于掌心或浴球，揉搓出丰富泡沫，按摩全身肌肤，再以清水冲洗干净。",
  storage: "使用后盖紧泵头，置于阴凉干燥处，避免高温与阳光直射。",
  warning:
    "仅限外用，避免接触眼睛；如不慎入眼，请立即用大量清水冲洗。肌肤有伤口、红肿或不适时请暂停使用；如出现过敏反应，请停止使用并咨询医生。请置于儿童无法触及处。",
  suitableFor:
    "适合各种肤质，关注身体肌肤干燥、紧绷，希望沐浴后保持水润柔软的成年人。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有伤口、红肿或明显不适时请暂停使用；儿童使用前请咨询专业人士。",
  skus: [
    {
      id: "amway-body-wash-41235-1l",
      name: "1L 正装",
      subtitle: "植萃润养 · 佛手柑香氛",
      priceCny: 168,
      netContentText: "1L",
      unitLabel: "瓶",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41235",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41380_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41380";

export const amwayMenopauseSupport41380: AmwayProduct = {
  key: "amway-menopause-support-41380",
  skuCode: "41380",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "充沛精力",
  name: "纽崔莱更年期保养片",
  shortName: "更年期保养片",
  subtitle: "更年期女性的每日营养",
  description:
    "以食用大黄（西伯利亚大黄）根部提取物为核心，搭配维生素D3、维生素K与镁，并加入有机接骨木莓与有机枸杞提取物。每瓶30片，每天1片、随餐用水吞服，面向绝经前期至绝经后期的女性，作为日常营养补充。",
  priceCny: 259,
  officialPriceCny: 259,
  salesText: "已售 9,712",
  collectionCount: 3378,
  badges: ["粉色密友", "30片/瓶", "每日1片"],
  galleryMode: "poster",
  theme: {
    forest: "#8a2344",
    forestDeep: "#521429",
    green: "#d2517a",
    greenSoft: "#fbe6ed",
    heroBg: "#fff7f9",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41380_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41380_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41380_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41380_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "一片里的配方搭配",
    description:
      "食用大黄提取物打底，搭配维生素D3、维生素K与镁，再加入有机接骨木莓与有机枸杞提取物；每天一片，随餐吞服。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "食用大黄提取物",
      description:
        "每片含食用大黄（西伯利亚大黄）根部提取物4毫克；官方资料称其来自纽崔莱认证农场，按九步有机生产标准种植管理。",
    },
    {
      icon: "flask",
      title: "维生素D3、K与镁",
      description:
        "每片含维生素D3 5微克、维生素K 45微克、镁64毫克，分别相当于建议每日摄入量的25%、38%与15%。",
    },
    {
      icon: "sparkles",
      title: "有机接骨木莓与枸杞",
      description:
        "配方中同时加入有机接骨木莓提取物与有机枸杞提取物，与食用大黄提取物一起，组成这款复配片剂。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "粉色小片，放在随餐那一刻",
    description:
      "白色瓶身、粉色片剂，片剂约12毫米，30片一瓶；官方建议每天1片，随餐用水吞服，一瓶大约是一个月的用量。",
    note: "纽崔莱更年期保养片面向绝经前期至绝经后期的女性，配方由食用大黄提取物、维生素D3、维生素K、镁，以及有机接骨木莓与有机枸杞提取物组合而成；产品原产地为美国，属于膳食补充剂，按包装标示的用量食用即可。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & NUTRITION",
    title: "每片配方与含量",
    unit: "每片",
    note: "数据整理自官方详情图营养成分表；百分比为建议每日摄入量占比，具体以实物包装标示为准。",
    items: [
      {
        label: "食用大黄提取物",
        value: "4 mg",
        note: "西伯利亚大黄根部提取物",
      },
      { label: "维生素D3", value: "5 μg", note: "建议每日摄入量 25%" },
      {
        label: "维生素K",
        value: "45 μg",
        note: "以植物甲萘醌标示，建议每日摄入量 38%",
      },
      {
        label: "镁",
        value: "64 mg",
        note: "以氧化镁标示，建议每日摄入量 15%",
      },
      {
        label: "有机植物提取物",
        value: "2 种",
        note: "有机接骨木莓、有机枸杞，添加量以包装标示为准",
      },
      { label: "规格", value: "30 片/瓶", note: "每天1片，约一个月用量" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、保存条件与不适宜人群，建议先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY RITUAL",
    title: "每天一片，随餐就好。",
    description:
      "30片一瓶，放在餐桌边或随身的包里；按包装标示的用量，随餐用水吞服。",
  },
  specs: [
    { label: "商品编号", value: "41380" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱更年期保养片" },
    { label: "净含量", value: "30片/瓶" },
    { label: "产品类型", value: "膳食补充剂（片剂）" },
    { label: "片剂外观", value: "粉色片剂，约12毫米" },
    {
      label: "主要成分",
      value:
        "食用大黄（西伯利亚大黄）根部提取物、维生素D3、维生素K、镁（氧化镁）、有机接骨木莓提取物、有机枸杞提取物",
    },
    {
      label: "营养成分",
      value:
        "每片：维生素D3 5微克（建议每日摄入量25%）、维生素K 45微克（38%）、镁 64毫克（15%）、食用大黄提取物 4毫克",
    },
    {
      label: "其他成分",
      value:
        "微晶纤维素、乙基纤维素、羟丙基甲基纤维素、葡萄糖浆、中链甘油三酯、硬脂酸钙、二氧化硅、海藻酸钠、阿拉伯胶、甜菜红、油酸、蔗糖、玉米淀粉、木薯糊精、巴西棕榈蜡、硬脂酸、磷酸三钙、dl-α-生育酚；完整配料以包装标示为准",
    },
    {
      label: "使用方法",
      value: "每天1片，随餐食用，用水吞服",
    },
    {
      label: "保存方法",
      value: "存放于阴凉干燥处，置于儿童触及不到的地方",
    },
    { label: "产品原产地", value: "美国" },
    {
      label: "不适宜人群",
      value: "孕妇、考虑怀孕及哺乳期妇女不适用；男士与儿童不适用",
    },
    { label: "过敏原提示", value: "官方包装提示本品含有坚果成分" },
    { label: "官方定价", value: "¥259.00" },
  ],
  usage:
    "每天1片，随餐食用，用水吞服。按包装标示的用量食用即可，不建议自行加量。",
  storage:
    "存放于阴凉干燥处，避免阳光直射；请置于儿童触及不到的地方。开封后请盖紧瓶盖，并按包装标示的期限食用。",
  warning:
    "本品为膳食补充剂，不能替代药物，也不能代替均衡饮食。官方包装注明：上述陈述未经食品药品监督管理机构评估，本品不能用于诊断、治疗、治愈或预防疾病。孕妇、考虑怀孕及哺乳期妇女，以及男士、儿童不适用；服用前请咨询医生。官方包装同时提示本品含有坚果成分。",
  suitableFor:
    "官方资料显示适用于绝经前期、绝经期与绝经后期的女性，作为日常营养补充；服用前请咨询医生。",
  notSuitableFor:
    "孕妇、考虑怀孕及哺乳期妇女不适用；男士与儿童不适用。对本品成分过敏者慎用。",
  skus: [
    {
      id: "amway-menopause-support-41380-30",
      name: "30片/瓶",
      subtitle: "膳食补充剂 · 每天1片",
      priceCny: 259,
      netContentText: "30片/瓶",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41380",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

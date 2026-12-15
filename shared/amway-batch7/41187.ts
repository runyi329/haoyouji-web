import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41187_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41187";

export const amwayHandCream30ml41187: AmwayProduct = {
  key: "amway-hand-cream-30ml-41187",
  skuCode: "41187",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜滋润护手霜30ml",
  shortName: "滋润护手霜30ml",
  subtitle: "16% 乳木果油，一抹柔润",
  description:
    "以 16% 天然乳木果油为核心，搭配油橄榄果油、橄榄油神经酰胺、尿素与纽崔莱白奇亚籽，为双手补充水分与油脂，帮助改善干燥粗糙。冰淇淋质地易推开、好吸收，日常涂抹或厚敷做手膜都适合。",
  priceCny: 45,
  officialPriceCny: 45,
  salesText: "已售 9,245",
  collectionCount: 491,
  badges: ["16% 乳木果油", "冰淇淋质地", "6 大不添加"],
  galleryMode: "poster",
  theme: {
    forest: "#7a3f1a",
    forestDeep: "#51260d",
    green: "#d9782f",
    greenSoft: "#fbe9d7",
    heroBg: "#fdf8f0",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41187_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_41187_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41187_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41187_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY G&H",
    title: "30ml，随身带着的柔润",
    description:
      "放在包里、办公桌抽屉或洗手台旁，洗完手就补一层，不必等到双手干到发紧。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "16% 乳木果油",
      description:
        "天然保湿成分，为干燥双手补充油脂；搭配油脂含量丰富的油橄榄果油，肤感柔润不紧绷。",
    },
    {
      icon: "droplets",
      title: "神经酰胺 + 尿素",
      description:
        "橄榄油神经酰胺帮助锁水，尿素作为保湿因子软化角质，照顾指节、虎口等容易粗糙的部位。",
    },
    {
      icon: "sparkles",
      title: "冰淇淋质地",
      description:
        "乳霜一抹化开，易涂抹、好吸收，涂后不油腻；清新花果调，抬手时留有淡淡香气。",
    },
  ],
  story: {
    kicker: "HAND CARE RITUAL",
    title: "洗完手的一分钟，留给双手",
    description:
      "挤一点在手背，从指缝推到指节，再轻轻按压虎口。30ml 的软管不占地方，办公室、通勤包和床头都能放一支。",
    note: "双手每天接触水、清洁剂和键盘，干燥、倒刺、细纹往往比脸上更早出现。雅蜜滋润护手霜把 16% 乳木果油与多重养护成分装进 30ml 便携装，想起来就补涂；夜里厚敷一层、戴上一次性手套，就是一次简单的手膜护理。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方",
    unit: "关键成分",
    note: "配方信息整理自官方详情页；具体成分与含量以包装标示为准。",
    items: [
      { label: "乳木果油", value: "16%", note: "天然保湿成分，滋润肌肤" },
      { label: "油橄榄果油", value: "丰盈弹润", note: "油脂含量丰富，令肌肤柔润" },
      { label: "橄榄油神经酰胺", value: "锁水", note: "帮助提高肌肤水分含量" },
      { label: "碳酰胺（尿素）", value: "软化角质", note: "保湿因子，帮助改善粗糙" },
      {
        label: "纽崔莱白奇亚籽",
        value: "修护",
        note: "西班牙鼠尾草籽油，官方介绍帮助修护脆弱肌肤、改善细纹",
      },
      {
        label: "配方特点",
        value: "6 大不添加",
        note: "不含动物来源成分、尼泊金酯类防腐剂、矿物油、人工色素、卡松防腐剂、酒精",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SOFTER EVERYDAY",
    title: "把柔润，带在手边。",
    description: "30ml 随身装，放包里、放桌上，想起来就补一次。",
  },
  specs: [
    { label: "商品编号", value: "41187" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜滋润护手霜30ml" },
    { label: "净含量", value: "30ml" },
    { label: "产品类型", value: "护手霜（化妆品）" },
    { label: "质地", value: "冰淇淋质地，易涂抹好吸收" },
    {
      label: "香型",
      value: "清新花果调：桃香、柑橘、茉莉、玫瑰、雪松、香草",
    },
    {
      label: "主要成分",
      value:
        "16% 乳木果油、油橄榄果油、橄榄油神经酰胺、碳酰胺（尿素）、纽崔莱白奇亚籽、维生素 E 等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "日常护理：取适量涂抹全手，十指交叉均匀涂抹，再用手指轻压指关节按摩至吸收；手膜护理：取稍多量涂满手部，戴上一次性手套或保鲜膜，5–10 分钟后取下按摩至吸收",
    },
    {
      label: "保存方法",
      value: "建议在常温、阴凉处储存，请于包装标注的限期使用日期前使用",
    },
    { label: "产品备案编号", value: "粤G妆网备字2023008140" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥45.00" },
  ],
  usage:
    "日常护理：取适量护手霜涂抹全手，十指交叉均匀涂抹，再用手指轻压指关节按摩至吸收。手膜护理：取稍多量均匀涂满手部，戴上一次性手套或保鲜膜，5–10 分钟后取下，按摩至吸收。",
  storage:
    "建议在常温、阴凉处储存；生产批号及限期使用日期见包装，请于标注日期前使用。",
  warning:
    "仅限外用。如不慎入眼，请立即用大量清水冲洗；皮肤有伤口时请勿使用。如有不适请暂停使用，敏感肌建议先在耳后做过敏测试，无不良反应再使用。请置于儿童不易触及的地方。",
  suitableFor:
    "手部干燥、粗糙、有倒刺或细纹，希望日常保湿滋润的成年人；频繁洗手、做家务、长时间待在空调房的人群可随身补涂。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；手部皮肤有伤口或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-hand-cream-30ml-41187-30ml",
      name: "30ml 便携装",
      subtitle: "16% 乳木果油 · 手膜级护手霜",
      priceCny: 45,
      netContentText: "30ml",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41187",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

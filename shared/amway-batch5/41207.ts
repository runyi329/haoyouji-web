import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41207_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41207";

export const amwaySoap41207: AmwayProduct = {
  key: "amway-soap-41207",
  skuCode: "41207",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜滋润美肤香皂 250G",
  shortName: "雅蜜美肤香皂",
  subtitle: "一皂多用，净润美肌",
  description:
    "以天然植物皂基配合乳木果油、橄榄油神经酰胺与透明质酸钠，洁净的同时为肌肤补水锁水；再协同纽崔莱白奇亚籽与维生素 E，洗后柔润不拔干。沐浴、洁面、洗手都能用，一盒 250 克共 3 块，浴室、洗手台各放一块，日常取用更顺手。",
  priceCny: 76,
  officialPriceCny: 76,
  salesText: "已售 3.7 万",
  collectionCount: 3459,
  badges: ["一皂多用", "净润合一", "清新花果调"],
  galleryMode: "poster",
  theme: {
    forest: "#2e4a38",
    forestDeep: "#1c3025",
    green: "#b07a3c",
    greenSoft: "#f3e6d3",
    heroBg: "#fbf6ec",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41207_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_41207_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41207_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41207_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY YAMEI",
    title: "一块皂，洁净也滋润",
    description:
      "天然植物皂基打底，乳木果油与神经酰胺补水锁水，再以清新花果调收尾。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "一皂多用，净润合一",
      description:
        "天然植物皂基，遇水揉出丰盈泡沫，沐浴、洁面、洗手一块就能完成；冲洗后清爽不假滑，肌肤也不拔干。",
    },
    {
      icon: "leaf",
      title: "乳木果油 + 橄榄油神经酰胺",
      description:
        "乳木果油带来天然保湿因子，橄榄油来源的神经酰胺与透明质酸钠协同锁水，帮助修护肌肤屏障，洗后仍是柔软的触感。",
    },
    {
      icon: "sparkles",
      title: "清新花果调",
      description:
        "桃香、橙香与佛手柑开场，中调小苍兰、天竺葵与依兰，尾调香草、雪松与愈创木；洗后身上留着一点淡淡的花果香气。",
    },
  ],
  story: {
    kicker: "BODY CARE RITUAL",
    title: "一块皂，洗去一天的黏腻",
    description:
      "浴室里放一块琥珀色的小方皂，遇水揉出细密泡沫，从肩膀到手臂，从脸颊到指尖，冲净之后留下干净、柔润，还有一点花果香。",
    note: "香皂的好处在于简单：不用分装、不用计量，拿起来就能用。雅蜜滋润美肤香皂把天然植物皂基、乳木果油与神经酰胺放进同一块皂里，让清洁与滋润合成一步，洗完不至于发干。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与规格",
    unit: "关键信息",
    note: "配方与规格整理自官方详情长图及包装标示；具体成分与含量以包装标示为准。",
    items: [
      { label: "净含量", value: "250 克 / 3 块", note: "一盒 3 块，具体以包装标示为准" },
      {
        label: "补水成分",
        value: "乳木果油",
        note: "天然保湿因子，滋润洗护不拔干",
      },
      {
        label: "锁水成分",
        value: "橄榄油神经酰胺 + 透明质酸钠",
        note: "帮助修护肌肤屏障，锁水更滋润",
      },
      {
        label: "植萃添加",
        value: "白奇亚籽 + 维生素 E",
        note: "协同抗氧化，肌肤更细腻柔滑",
      },
      {
        label: "香型",
        value: "清新花果调",
        note: "桃香、橙香、佛手柑开场，雪松与愈创木收尾",
      },
      {
        label: "配方坚持",
        value: "4 项不添加",
        note: "不含动物来源成分、尼泊金酯类防腐剂、人工色素、卡松防腐剂",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SIMPLE CLEANSE",
    title: "把清洁，做成一件简单的事。",
    description: "一块皂，一捧水，洗完是干净，也是柔软。",
  },
  specs: [
    { label: "商品编号", value: "41207" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜滋润美肤香皂 250G" },
    { label: "净含量", value: "250 克 / 3 块" },
    { label: "产品类型", value: "香皂（身体清洁用）" },
    { label: "香型", value: "清新花果调" },
    {
      label: "主要成分",
      value:
        "棕榈油酸钠、椰油酸钠、牛油果树果脂、油橄榄果油、神经酰胺 NP、透明质酸钠、西班牙鼠尾草籽油、生育酚等；完整成分以包装标示为准",
    },
    { label: "适用部位", value: "面部、身体与手部" },
    {
      label: "使用方法",
      value: "清水湿润肌肤后取皂揉出泡沫，轻柔按摩后以清水冲净；可用于沐浴、洁面与洗手",
    },
    { label: "保存方法", value: "储存于阴凉干燥处，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 16" },
    { label: "产地", value: "美国" },
    { label: "官方定价", value: "¥76.00" },
  ],
  usage:
    "先用清水湿润肌肤，取香皂在掌心揉出泡沫，轻柔按摩面部、身体或手部，再以清水冲洗干净；泡沫进入眼睛时，请立即用大量清水冲洗。",
  storage:
    "储存于阴凉干燥处，避免阳光直射；开封后请保持皂体干燥，避免长时间浸泡在水中。",
  warning:
    "仅限外用。如有不适，请暂停使用；如不慎入眼，请立即用大量清水冲洗，不适感持续或严重时请咨询医生。请置于儿童不易触及的地方。",
  suitableFor:
    "希望用一块香皂完成沐浴、洁面与洗手，并关注洗后滋润感的人群；也适合放在浴室、洗手台或出行时随身携带。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如使用后出现不适，请停止使用并咨询医生。",
  skus: [
    {
      id: "amway-soap-41207-250g",
      name: "250 克（3 块装）",
      subtitle: "清新花果调 · 一皂多用",
      priceCny: 76,
      netContentText: "250 克 / 3 块",
      unitLabel: "件",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41207",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH5_PREVIEW_AUTHORIZATION_NOTE,
  },
};

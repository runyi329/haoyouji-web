import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41206_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41206";

export const amwayHandCream41206: AmwayProduct = {
  key: "amway-hand-cream-41206",
  skuCode: "41206",
  status: "preview",
  brand: "雅蜜",
  brandEn: "BODY CARE",
  category: "身体护理",
  name: "雅蜜滋润护手霜 75ML",
  shortName: "雅蜜滋润护手霜",
  subtitle: "16%乳木果油，润养细嫩双手",
  description:
    "以 16% 天然乳木果油为核心，搭配油橄榄果油、橄榄油神经酰胺、碳酰胺（尿素）与纽崔莱白奇亚籽、维生素 E，为双手补充水分与油脂。冰激凌质地，易推开好吸收，日常涂抹或做手膜护理都适合。",
  priceCny: 98,
  officialPriceCny: 98,
  salesText: "已售 6,191",
  collectionCount: 409,
  badges: ["16% 乳木果油", "4 重养护精华", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#6b3a1e",
    forestDeep: "#4a2410",
    green: "#b35a24",
    greenSoft: "#fbe9d8",
    heroBg: "#fdf8f1",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41206_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41206_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41206_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41206_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY G&H",
    title: "把润养，留在每一次抬手",
    description:
      "从日常家务到换季干燥，给双手一层看不见的“滋养手套”。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "16% 乳木果油",
      description:
        "天然保湿成分，帮助滋润干燥双手；配合油脂含量丰富的油橄榄果油，肌肤更显丰盈弹润。",
    },
    {
      icon: "leaf",
      title: "纽崔莱白奇亚籽",
      description:
        "配方中的西班牙鼠尾草籽油，帮助修护脆弱肌肤；搭配维生素 E，缓解干燥，触感更细腻柔滑。",
    },
    {
      icon: "sparkles",
      title: "冰激凌质地，抬手生香",
      description:
        "一抹化开、易涂抹好吸收，润而不腻；前调多汁桃香与清新柑橘，后调日光菊、雪松与香草。",
    },
  ],
  story: {
    kicker: "HAND CARE RITUAL",
    title: "洗完手的那一分钟，先照顾双手",
    description:
      "取适量护手霜，从手背到指缝、指关节逐一推开；夜里可以厚涂一层，戴上一次性手套做 5–10 分钟手膜。",
    note: "双手每天频繁接触水、清洁剂与外界摩擦，干燥、倒刺和细纹往往先出现在指尖。雅蜜滋润护手霜以 16% 乳木果油与多重植萃精华，把补水、锁水与柔润收进一支随身可带的护手霜。",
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
      { label: "油橄榄果油", value: "丰盈弹润", note: "油脂含量丰富" },
      { label: "橄榄油神经酰胺", value: "锁水", note: "帮助提高肌肤水分含量" },
      { label: "碳酰胺（尿素）", value: "软化角质", note: "保湿因子" },
      { label: "纽崔莱白奇亚籽", value: "修护", note: "西班牙鼠尾草籽油，帮助改善手部泛红、细纹" },
      { label: "维生素 E", value: "缓解干燥", note: "肌肤更细腻柔滑" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件与适用人群，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SOFTER TOUCH",
    title: "双手被照顾好，日子也柔软一点。",
    description:
      "一支 75ml 放在洗手台、办公桌或随身包里，想起来就补一层。",
  },
  specs: [
    { label: "商品编号", value: "41206" },
    { label: "品牌", value: "雅蜜 BODY CARE" },
    { label: "产品名称", value: "雅蜜滋润护手霜 75ML" },
    { label: "净含量", value: "75ml" },
    { label: "产品类型", value: "护手霜（手部护理）" },
    { label: "质地", value: "冰激凌质地，易涂抹好吸收" },
    { label: "香型", value: "清新花果调：桃香、柑橘、茉莉、玫瑰、雪松、香草" },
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
    { label: "保存方法", value: "用后旋紧管盖，置于阴凉干燥处，避免阳光直射与高温" },
    { label: "官方定价", value: "¥98.00" },
  ],
  usage:
    "日常护理：取适量护手霜涂抹全手，十指交叉均匀涂抹，再用手指轻压指关节按摩至吸收。手膜护理：取稍多量均匀涂满手部，戴上一次性手套或保鲜膜，5–10 分钟后取下，按摩至吸收。",
  storage: "用后旋紧管盖，置于阴凉干燥处，避免阳光直射与高温。",
  warning:
    "仅限外用，避免接触眼睛与破损肌肤。如出现不适或过敏反应，请停止使用并咨询医生；敏感肌建议先在耳后做过敏测试，无不良反应再使用。请置于儿童不易触及处。",
  suitableFor:
    "手部干燥、粗糙、有倒刺或细纹，日常家务、频繁洗手后希望补水润养的成年人；四季可用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；手部有伤口、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-hand-cream-41206-75ml",
      name: "75ml 正装",
      subtitle: "16% 乳木果油 · 清新花果调",
      priceCny: 98,
      netContentText: "75ml",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41206",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

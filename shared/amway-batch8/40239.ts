import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40239_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40239";

export const amwayProduct40239: AmwayProduct = {
  key: "amway-product-40239",
  skuCode: "40239",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿男仕®净肤洁面乳",
  shortName: "净肤洁面乳",
  subtitle: "洁净醒肤，温和不干",
  description:
    "以 PCA 锌、鳄梨油酸丁酯与北美金缕梅提取物组成三重控油精粹，搭配甘油、透明质酸钠、神经酰胺 NP 等复合保湿成分与微脂囊技术，洗去多余油脂与毛孔污垢。膏体加水轻揉即得绵密泡沫，早晚洁面后清爽不紧绷，适合男士日常护肤。",
  priceCny: 248,
  officialPriceCny: 248,
  salesText: "已售 1,502",
  collectionCount: 3286,
  badges: ["3重控油精粹", "复合保湿", "绵密泡沫"],
  galleryMode: "poster",
  theme: {
    forest: "#4b3f3a",
    forestDeep: "#241d1a",
    green: "#5f7f8c",
    greenSoft: "#e8eef1",
    heroBg: "#f7f5f3",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40239_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40239_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40239_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40239_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY MEN",
    title: "为男士肌肤，做一支温和的洁面乳",
    description:
      "油光、换季干燥、疏于护理带来的粗糙紧绷，是男士洁面常见的三个难题。这支洁面乳把三重控油精粹与复合保湿成分放进同一支，清洁之后不紧绷。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "3 重控油精粹",
      description:
        "PCA 锌、鳄梨油酸丁酯与北美金缕梅树皮/嫩枝提取物搭配，帮助洗去皮肤多余油脂与毛孔污垢，减少面部油光。",
    },
    {
      icon: "shield",
      title: "复合保湿，洗后不紧绷",
      description:
        "甘油、酵母提取物、透明质酸钠、神经酰胺 NP、卵磷脂等保湿成分，配合微脂囊技术传输保湿精粹，洁面后肌肤保持水润。",
    },
    {
      icon: "sparkles",
      title: "绵密泡沫，掌心云朵",
      description:
        "挤出约 2cm 膏体，加水轻揉即产生绵密泡沫；覆于面部打圈按摩，再以清水冲净，清洁毛孔的同时保持清爽肤感。",
    },
  ],
  story: {
    kicker: "DAILY CLEANSE",
    title: "早晚两分钟，把清爽留在脸上",
    description:
      "打湿面部与双手，挤出约 2cm 膏体，在掌心揉出泡沫，覆于面部打圈按摩，再以清水冲净。深褐色软管配一枚简洁的 ARTISTRY men 标识，放在洗漱台上不张扬。",
    note: "官方资料显示，30 名 18–50 岁男性每天使用两次、连续使用 28 天后，100% 受试者认为清爽不紧绷，96% 认为控油效果好，90% 认为温和不刺激；数据来自第三方测试机构，使用效果因人而异。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "配方与使用要点",
    unit: "关键信息",
    note: "配方与测试信息整理自官方详情长图；具体成分、含量及包装版本以实物标示为准。",
    items: [
      {
        label: "控油精粹",
        value: "3 重",
        note: "PCA 锌、鳄梨油酸丁酯、北美金缕梅树皮/嫩枝提取物",
      },
      {
        label: "保湿成分",
        value: "复合配方",
        note: "甘油、酵母提取物、透明质酸钠、神经酰胺 NP、卵磷脂等",
      },
      {
        label: "传递技术",
        value: "微脂囊技术",
        note: "帮助有效传输保湿精粹",
      },
      {
        label: "清洁微粒",
        value: "霍霍巴微粒",
        note: "指成分表中的氢化霍霍巴油，清洁毛孔同时润泽肌肤",
      },
      {
        label: "净含量",
        value: "115g",
        note: "软管装，新旧包装随机发货",
      },
      {
        label: "使用感受",
        value: "4 周测试",
        note: "30 名 18–50 岁男性每天使用两次；100% 认为清爽不紧绷，96% 认为控油效果好，90% 认为温和不刺激",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "CLEAN AND COMFORTABLE",
    title: "洗干净，也洗得舒服。",
    description: "把早晚两次洁面，变成一件简单、清爽、不紧绷的小事。",
  },
  specs: [
    { label: "商品编号", value: "40239" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿男仕®净肤洁面乳" },
    { label: "净含量", value: "115g" },
    { label: "产品类型", value: "洁面乳（男士面部清洁）" },
    {
      label: "主要成分",
      value:
        "水、甘油、硬脂酸、肉豆蔻酸、甘油硬脂酸酯、氢氧化钾、月桂酸、椰油酰基谷氨酸 TEA 盐等；完整成分以包装标示为准",
    },
    {
      label: "香型",
      value:
        "前调：空气芬芳、小豆蔻；中调：苹果、柑橘、葡萄柚、鸢尾花；后调：檀香木、雪松、琥珀、麝香",
    },
    {
      label: "使用方法",
      value:
        "用水弄湿面部及双手，取约 2cm 膏体于掌心，揉出泡沫后于面部轻轻按摩，再以清水冲洗；早晚使用",
    },
    { label: "保存方法", value: "避免阳光直射，存放于阴凉处" },
    { label: "产品标准号", value: "Q/ALZG 23" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2017148053" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥248.00" },
  ],
  usage:
    "用水弄湿面部及双手，取约 2cm 膏体于掌心，加水轻揉至产生泡沫，将泡沫覆于面部打圈按摩，再以清水冲洗干净。早晚使用。",
  storage:
    "请避免阳光直射，存放于阴凉处；开封后建议在包装标注的限期使用日期前用完，使用后请旋紧管盖。",
  warning:
    "仅限外用，避免直接接触眼睛；如不慎入眼，请立即用清水冲洗。如有不适，请暂停使用。请置于儿童不易触及处。",
  suitableFor:
    "有日常洁面需求、关注面部油光与洗后紧绷感的成年男性；官方资料称适合男士每日护肤。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；面部肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-artistry-men-face-wash-40239-115g",
      name: "115g 正装",
      subtitle: "3 重控油精粹 · 复合保湿",
      priceCny: 248,
      netContentText: "115g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40239",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

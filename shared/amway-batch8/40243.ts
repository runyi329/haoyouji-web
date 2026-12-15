import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40243_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40243";

export const amwayProduct40243: AmwayProduct = {
  key: "amway-product-40243",
  skuCode: "40243",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿男仕®平衡保湿礼盒",
  shortName: "平衡保湿礼盒",
  subtitle: "控油保湿，三步到位",
  description:
    "礼盒内含雅姿男仕®净肤洁面乳 115 克、平衡保湿爽肤水 150 毫升与唤能保湿乳 150 毫升，按净肤、爽肤、保湿三步使用。配方围绕 3 重控油精粹与复合保湿成分设计，适合男士早晚的基础护理。",
  priceCny: 764,
  officialPriceCny: 764,
  salesText: "已售 725",
  collectionCount: 4602,
  badges: ["PCA锌控油", "复合保湿", "三步护理"],
  galleryMode: "poster",
  theme: {
    forest: "#2e2a28",
    forestDeep: "#171413",
    green: "#8b6b4f",
    greenSoft: "#ebe4dc",
    heroBg: "#f7f5f2",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40243_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40243_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40243_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40243_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY MEN",
    title: "一套三步，控油与保湿兼顾",
    description:
      "从洁面到爽肤再到保湿，把男士日常需要的清洁、控油与水润，收进一个礼盒。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "3 重控油精粹",
      description:
        "PCA 锌、鳄梨油酸丁酯与北美金缕梅提取物搭配，贯穿洁面、爽肤水与保湿乳，帮助改善油光。",
    },
    {
      icon: "flask",
      title: "复合保湿成分",
      description:
        "甘油、酵母提取物、透明质酸钠、神经酰胺 NP、卵磷脂等保湿成分，配合微脂囊技术，帮助肌肤保持水润。",
    },
    {
      icon: "package",
      title: "三步成套，早晚可用",
      description:
        "净肤洁面乳 115 克、平衡保湿爽肤水 150 毫升、唤能保湿乳 150 毫升，按顺序使用即可完成一套基础护理。",
    },
  ],
  story: {
    kicker: "THREE STEPS",
    title: "早上出门前，三步就够了",
    description:
      "先用净肤洁面乳揉出细密泡沫，洗去一夜的油光；再用平衡保湿爽肤水拍按面部与颈部，剃须后也能用；最后取唤能保湿乳轻涂，质地清润，不拖泥带水。",
    note: "男士肌肤角质层较厚、表面油脂分泌也更旺盛，清洁、控油与保湿往往需要同时兼顾。这套礼盒把三步做成固定顺序，早晚各一次，日常护理不必再费心搭配。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与三步用法",
    unit: "关键信息",
    note: "配方与用法整理自官方详情页及包装标示；成分表、标准编号与包装版本以实物为准。",
    items: [
      {
        label: "控油组合",
        value: "3 重控油精粹",
        note: "PCA 锌、鳄梨油酸丁酯、北美金缕梅提取物",
      },
      {
        label: "保湿组合",
        value: "复合保湿成分",
        note: "甘油、酵母提取物、透明质酸钠、神经酰胺 NP、卵磷脂等",
      },
      {
        label: "第 1 步",
        value: "净肤洁面乳 115g",
        note: "丰富泡沫，温和洁净，洗后不紧绷",
      },
      {
        label: "第 2 步",
        value: "平衡保湿爽肤水 150ml",
        note: "改善水油平衡，舒缓剃须后肌肤",
      },
      {
        label: "第 3 步",
        value: "唤能保湿乳 150ml",
        note: "轻柔乳液，缓解干燥，保湿修护",
      },
      {
        label: "香调",
        value: "前调小豆蔻",
        note: "中调苹果、柑橘、葡萄柚、鸢尾花；后调檀香木、雪松、琥珀、麝香",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "三步使用顺序、剃须后的使用时机、保存条件与包装版本，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "BALANCE, EVERY DAY",
    title: "把清爽与水润，留在每天早晚。",
    description: "洁面、爽肤、保湿，三步按顺序做完；一盒用完，也把护理变成习惯。",
  },
  specs: [
    { label: "商品编号", value: "40243" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿男仕®平衡保湿礼盒" },
    {
      label: "净含量",
      value:
        "净肤洁面乳 115 克 + 平衡保湿爽肤水 150 毫升 + 唤能保湿乳 150 毫升",
    },
    { label: "产品类型", value: "面部护理套装（洁面乳、爽肤水、保湿乳）" },
    {
      label: "礼盒内容",
      value:
        "雅姿男仕®净肤洁面乳 115g；雅姿男仕®平衡保湿爽肤水 150ml；雅姿男仕唤能®保湿乳 150ml",
    },
    {
      label: "主要成分",
      value:
        "洁面乳含 PCA 锌、氢化霍霍巴油、北美金缕梅树皮/嫩枝提取物等；爽肤水含 PCA 锌、北美金缕梅树皮/嫩枝提取物、库拉索芦荟叶汁、甘草酸二钾等；保湿乳含牛油果树果脂、PCA 锌、透明质酸钠、神经酰胺 NP、角鲨烷等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "早晚各一次：净肤洁面乳加水揉出泡沫后按摩面部并以温水冲净；平衡保湿爽肤水涂于面部和颈部；唤能保湿乳在爽肤水后轻涂于面部和颈部",
    },
    { label: "保存方法", value: "避免阳光直射，存放于阴凉处" },
    {
      label: "产品标准",
      value:
        "旧包装标示产品标准号 Q/ALZG 23、Q/ALZG 21、Q/ALZG 108；新包装标示产品执行的标准编号；以包装标示为准",
    },
    { label: "包装说明", value: "新旧包装随机发货，包装换新，品质如一" },
    { label: "官方定价", value: "¥764.00" },
  ],
  usage:
    "早晚各使用一次。第一步，以清水湿润面部及双手，取约 2 厘米净肤洁面乳于掌心，轻揉至产生丰富泡沫，在面部轻轻打圈按摩，再以温水冲净。第二步，取适量平衡保湿爽肤水涂于面部和颈部；剃须后使用可帮助舒缓，如使用电动剃须刀，也可在剃须前使用。第三步，取适量唤能保湿乳，在爽肤水后轻柔涂于面部和颈部。",
  storage:
    "请避免阳光直射，存放于阴凉处。新旧包装随机发货，包装换新，品质如一。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。肌肤有破损、红肿或明显不适时请暂停使用；对本品任何成分过敏者慎用。请置于儿童不易触及处。",
  suitableFor:
    "有出油、干燥、紧绷等日常肌肤困扰，希望用一套固定步骤完成清洁、控油与保湿的成年男性。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；儿童不建议使用。",
  skus: [
    {
      id: "amway-artistry-men-moisture-set-40243",
      name: "礼盒装 115g + 150ml + 150ml",
      subtitle: "控油保湿 · 三步护理",
      priceCny: 764,
      netContentText: "115g + 150ml + 150ml",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40243",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

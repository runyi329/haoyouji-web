import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_25911_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/25911";

export const amwayProduct25911: AmwayProduct = {
  key: "amway-product-25911",
  skuCode: "25911",
  status: "preview",
  brand: "XS",
  brandEn: "XS",
  category: "运动营养",
  name: "XS运动乳清蛋白粉（巧克力味）",
  shortName: "XS巧克力蛋白粉",
  subtitle: "每勺 22.6g，运动后补给",
  description:
    "以浓缩乳清蛋白、分离乳清蛋白与酪蛋白酸钙为主要蛋白来源，加入胶原蛋白肽与酵母β-葡聚糖，组成乳清蛋白、β-葡聚糖与胶原蛋白肽的三合一配方。每勺（约37克）提供22.6克蛋白质，可可巧克力风味，加入200毫升常温水或牛奶摇匀即可，适合运动后与日常蛋白补充。",
  priceCny: 399,
  officialPriceCny: 399,
  salesText: "已售 6,807",
  collectionCount: 5221,
  badges: ["22.6g 蛋白/勺", "三合一配方", "48 小时密封生产"],
  galleryMode: "poster",
  theme: {
    forest: "#5a2f1b",
    forestDeep: "#2e160c",
    green: "#b06a3c",
    greenSoft: "#f4e6d8",
    heroBg: "#fdf7f1",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_25911_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_25911_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_25911_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_25911_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY XS",
    title: "一勺蛋白，补在训练之后",
    description:
      "乳清蛋白负责蛋白补充，β-葡聚糖与胶原蛋白肽补上运动后的另一部分需要；先水后粉，摇 30 秒就是一杯可可味蛋白饮。",
  },
  highlights: [
    {
      icon: "flask",
      title: "每勺 22.6g 蛋白质",
      description:
        "每勺约 37 克，含蛋白质 22.6 克，含有人体所需的全部必需氨基酸；官方资料称可提升肌肉蛋白合成效率 40%。",
    },
    {
      icon: "leaf",
      title: "三合一平衡配方",
      description:
        "乳清蛋白帮助运动后恢复，酵母β-葡聚糖对应运动后的“抵抗力空窗期”，胶原蛋白肽补充关节肌腱需要的胶原蛋白营养。",
    },
    {
      icon: "shield",
      title: "48 小时密封生产",
      description:
        "采用进口原料，48 小时密封生产；无添加人造香料、合成色素与防腐剂。",
    },
  ],
  story: {
    kicker: "AFTER THE WORKOUT",
    title: "训练结束，给自己摇一杯",
    description:
      "收好器械，先往摇杯里倒 200 毫升常温水或牛奶，再舀一勺蛋白粉，盖紧后摇 30 秒。可可香慢慢散开，杯壁挂着一层细密的泡沫。",
    note: "蛋白粉的意义，是把一天里不容易吃够的蛋白质补上。XS 运动乳清蛋白粉每勺 22.6 克蛋白质，搭配胶原蛋白肽与酵母β-葡聚糖；官方建议每日一份，按体重与日常饮食计算需要补充的量，不要过量。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION",
    title: "每份营养",
    unit: "每份（37g）",
    note: "数据整理自官方产品信息图的营养成分表；每勺约 37 克，具体以包装标示为准。",
    items: [
      { label: "蛋白质", value: "22.6g", note: "每份，含全部必需氨基酸" },
      { label: "能量", value: "569kJ", note: "每份（37g）" },
      { label: "脂肪", value: "1.4g", note: "每份" },
      { label: "碳水化合物", value: "7.8g", note: "每份" },
      { label: "钠", value: "54mg", note: "每份" },
      { label: "肽", value: "1.0g", note: "每份" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "冲调水温、每日用量与贮存方式，下单前请先确认。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A STRONGER EVERYDAY",
    title: "把训练后的那一杯，补得完整。",
    description: "先水后粉，摇 30 秒；从今天开始，把蛋白质补进每一次训练之后。",
  },
  specs: [
    { label: "商品编号", value: "25911" },
    { label: "品牌", value: "XS" },
    { label: "产品名称", value: "XS运动乳清蛋白粉（巧克力味）" },
    {
      label: "英文名称",
      value: "XS SPORTS PROTEIN POWDER (CHOCOLATE FLAVORED)",
    },
    { label: "净含量", value: "795克（附量勺）" },
    { label: "产品类型", value: "固体饮料" },
    {
      label: "配料",
      value:
        "浓缩乳清蛋白粉（浓缩乳清蛋白粉、磷脂）、果糖、可可粉、胶原蛋白肽、酪蛋白酸钙、分离乳清蛋白粉、食品用香精、食用植物油粉（中链甘油三酯、淀粉糖）、瓜尔胶、黄原胶、酵母β-葡聚糖、甜菊糖苷、食用盐",
    },
    {
      label: "营养成分",
      value:
        "每份（37g）：能量 569kJ、蛋白质 22.6g、脂肪 1.4g、碳水化合物 7.8g、钠 54mg、肽 1.0g",
    },
    {
      label: "食用方法",
      value: "每日一份（37g），加入 200ml 常温水或牛奶等饮品中调匀后食用",
    },
    { label: "冲调水温", value: "不超过 40℃" },
    { label: "适宜人群", value: "运动人群" },
    {
      label: "保存方法",
      value: "阴凉干燥处密封保存，开罐后请盖紧罐盖；具体以包装标示为准",
    },
    { label: "官方定价", value: "¥399.00" },
  ],
  usage:
    "每日一份，取一勺（约 37 克）。先用摇杯或搅拌杯倒入 200 毫升常温水或牛奶，再加入蛋白粉，盖紧后搅拌或用力摇晃约 30 秒；冲泡水温不超过 40℃。",
  storage:
    "请置于阴凉干燥处，开罐后盖紧罐盖、避免受潮，并放在儿童触及不到的地方；具体贮存条件以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按建议量食用，不要过量补充；每日蛋白质需要量应结合体重与日常饮食计算。对牛奶蛋白或本品任一配料过敏者请勿食用。",
  suitableFor:
    "官方标注适宜运动人群：希望增肌塑形、热爱运动，或运动后需要补充蛋白质、帮助体力恢复的人。",
  notSuitableFor:
    "官方未标注不适宜人群；对牛奶蛋白或本品任一配料过敏者不宜食用，婴幼儿、孕期及哺乳期人群食用前请咨询专业人士。",
  skus: [
    {
      id: "amway-product-25911-795g",
      name: "795克/罐",
      subtitle: "巧克力味 · 附量勺",
      priceCny: 399,
      netContentText: "795克（附量勺）",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=25911",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

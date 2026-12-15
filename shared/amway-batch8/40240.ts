import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40240_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40240";

export const amwayProduct40240: AmwayProduct = {
  key: "amway-product-40240",
  skuCode: "40240",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿男仕®平衡保湿爽肤水",
  shortName: "男仕保湿爽肤水",
  subtitle: "水润清爽，保湿控油",
  description:
    "专为男士肌肤设计的复合平衡配方：PCA 锌、鳄梨油酸丁酯与北美金缕梅提取物组成三重控油精粹，甘油、酵母提取物、透明质酸钠、神经酰胺等保湿成分配合微脂囊技术传输。爽肤水质地清爽好吸收，早晚洁面或剃须后轻拍于面部与颈部，帮助肌肤保持水润与平衡。",
  priceCny: 266,
  officialPriceCny: 266,
  salesText: "已售 593",
  collectionCount: 1310,
  badges: ["保湿润泽", "平衡水油", "舒缓肌肤"],
  galleryMode: "poster",
  theme: {
    forest: "#3b3733",
    forestDeep: "#252220",
    green: "#8a6a4a",
    greenSoft: "#f0eae3",
    heroBg: "#faf7f3",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40240_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40240_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40240_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40240_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY MEN",
    title: "为男士肌肤，调一瓶水油平衡",
    description:
      "男士肌肤也会干燥起皮、泛油光，剃须后还可能泛红粗糙。控油、保湿与舒缓，被放进每天早晚的一步。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "三重控油精粹",
      description:
        "PCA 锌、鳄梨油酸丁酯与北美金缕梅树皮/嫩枝提取物搭配，帮助调节油脂，清爽不泛油光。",
    },
    {
      icon: "leaf",
      title: "复合保湿成分",
      description:
        "甘油、酵母提取物、透明质酸钠、神经酰胺等保湿成分，配合微脂囊技术传输保湿精粹。",
    },
    {
      icon: "shield",
      title: "紫苏与芦荟舒缓",
      description:
        "复配紫苏叶提取物与库拉索芦荟叶汁，帮助舒缓皮肤，让须后肌肤更舒适。",
    },
  ],
  story: {
    kicker: "BALANCE FOR MEN",
    title: "洁面之后，轻拍一层清爽",
    description:
      "早晚洁面后，倒约一元硬币大小于掌心，双手抹开，轻拍于面颊与颈部；使用电动剃须刀前，也可以先拍一层。水感质地吸收快，留下清爽与淡淡的木质香。",
    note: "配方没有走“越控越干”的路子：三重控油精粹负责清爽，复合保湿成分配合微脂囊技术补充水分，紫苏与芦荟让须后肌肤更舒适。一瓶爽肤水，把水油平衡做成每天愿意坚持的一步。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FORMULA",
    title: "配方与使用",
    unit: "关键信息",
    note: "配方信息整理自官方详情页与包装标示；具体成分与含量以包装标示为准。",
    items: [
      {
        label: "控油精粹",
        value: "PCA 锌等 3 重",
        note: "鳄梨油酸丁酯、北美金缕梅提取物",
      },
      {
        label: "保湿成分",
        value: "甘油、透明质酸钠",
        note: "并含酵母提取物、神经酰胺、卵磷脂等",
      },
      {
        label: "舒缓成分",
        value: "紫苏 + 芦荟",
        note: "紫苏叶提取物、库拉索芦荟叶汁",
      },
      { label: "传输技术", value: "微脂囊技术", note: "帮助传输保湿精粹" },
      { label: "净含量", value: "150ml", note: "早晚使用" },
      {
        label: "香氛",
        value: "木质柑橘调",
        note: "小豆蔻、柑橘、葡萄柚、檀香木、雪松",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、储存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "BALANCE EVERY DAY",
    title: "清爽与水润，可以同时拥有。",
    description: "早晚一步，把这瓶爽肤水拍进日常。",
  },
  specs: [
    { label: "商品编号", value: "40240" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿男仕®平衡保湿爽肤水" },
    { label: "净含量", value: "150ml" },
    { label: "产品类型", value: "爽肤水（面部护理）" },
    {
      label: "主要成分",
      value:
        "水、乙醇、甘油、PCA 锌、北美金缕梅树皮/嫩枝提取物、库拉索芦荟叶汁、透明质酸钠、神经酰胺、紫苏叶提取物等；新旧包装成分标示略有差异，完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "早晚洁面或剃须后，取约一元硬币大小于掌心，均匀涂抹并轻拍于面部和颈部",
    },
    { label: "保存方法", value: "避免阳光直射，存放于阴凉处" },
    {
      label: "执行标准",
      value: "Q/ALZG 21；备案编号 粤G妆网备字2017155107（以包装标示为准）",
    },
    { label: "官方定价", value: "¥266.00" },
  ],
  usage:
    "早晚洁面后，或使用电动剃须刀前，倒取约一元硬币大小于掌心，双手均匀抹开后轻拍于面部与颈部至吸收。官方建议早晚使用。",
  storage: "请避免阳光直射，存放于阴凉处。",
  warning:
    "仅限外用，避免直接触及眼睛；如有不适，请暂停使用。本品含乙醇，对酒精敏感者建议先小面积试用；请置于儿童不易触及处。",
  suitableFor:
    "关注肌肤干燥、出油与剃须后泛红粗糙，希望日常补水、平衡水油的男士。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40240-150ml",
      name: "150ml 正装",
      subtitle: "水润清爽 · 保湿控油",
      priceCny: 266,
      netContentText: "150ml",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40240",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

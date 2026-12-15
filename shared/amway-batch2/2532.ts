import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_2532_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/2532";

export const amwayLaundryLiquid2532: AmwayProduct = {
  key: "amway-laundry-liquid-2532",
  skuCode: "2532",
  status: "preview",
  brand: "安利优生活",
  brandEn: "AMWAY HOME",
  category: "衣物清洁",
  name: "安利优生活®多效倍洁洗衣液",
  shortName: "多效倍洁洗衣液",
  subtitle: "去渍柔顺，衣物鲜亮",
  description:
    "浓缩型洗衣液，含椰子油来源的高效洁净成分与去渍生物酶，帮助应对油渍、污渍与汗渍。洗后衣物柔顺、鲜亮，配方在冷水和硬水中也能快速溶解，手洗、机洗都适用。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "已售 3.9 万",
  collectionCount: 6656,
  badges: ["高效洁净", "护色柔顺", "清新留香"],
  galleryMode: "poster",
  theme: {
    forest: "#14505a",
    forestDeep: "#0b3a42",
    green: "#1c8f9a",
    greenSoft: "#e2f2f2",
    heroBg: "#f2faf9",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_2532_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_2532_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_2532_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_2532_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY HOME",
    title: "一瓶，洗好全家的日常换洗",
    description: "把洁净、柔顺、护色与清新留香收进一瓶，手洗、机洗都能从容应对。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "洗护合一，洁净焕新",
      description: "帮助清洁顽固污垢，洗后衣物柔顺簇新，减少发黄变硬与洗涤残留感。",
    },
    {
      icon: "leaf",
      title: "天然来源成分，温和亲肤",
      description:
        "含椰子油、玉米糖与棕榈油衍生物，经皮肤测试，性质温和，可降低对皮肤刺激的可能性。",
    },
    {
      icon: "sparkles",
      title: "护色固色，清新留香",
      description: "具防污渍再附着功能，减少洗涤过程中污渍重新沾染衣物，洗后留有清新香气。",
    },
  ],
  story: {
    kicker: "LAUNDRY ROUTINE",
    title: "日常换洗，也可以清爽有序",
    description:
      "从贴身衣物到运动服，从孩子的易脏衣物到全家的日常换洗，洗衣这件事不必复杂。",
    note: "多效倍洁洗衣液以椰子油衍生物与去渍生物酶应对常见污渍，兼顾柔顺与护色；速溶配方在冷水、硬水中也能快速溶解，漂洗更省心。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FEATURES",
    title: "核心特点",
    unit: "洗护表现",
    note: "产品信息整理自官方详情长图；具体成分、用量与适用范围以包装标示为准。",
    items: [
      { label: "洁净成分", value: "椰子油衍生物", note: "搭配去渍生物酶" },
      { label: "常见污渍", value: "油渍 / 污渍 / 汗渍", note: "日常衣物清洁" },
      { label: "柔顺护色", value: "棕榈油衍生物", note: "帮助衣物保持柔软鲜亮" },
      { label: "速溶漂洗", value: "冷、硬水中快速溶解", note: "洗涤更省心" },
      { label: "防锈", value: "减少纽扣、拉链锈蚀", note: "照顾衣物细节" },
      { label: "手洗 / 机洗", value: "两种方式", note: "按水量取用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、用量与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FRESH EVERYDAY",
    title: "让每一件衣服，都干净清爽。",
    description: "从一次日常换洗开始，把洁净与清新留给全家。",
  },
  specs: [
    { label: "商品编号", value: "2532" },
    { label: "品牌", value: "安利优生活 AMWAY HOME" },
    { label: "产品名称", value: "安利优生活®多效倍洁洗衣液" },
    { label: "净含量", value: "1升" },
    { label: "产品类型", value: "洗衣液（浓缩型）" },
    { label: "适用衣物", value: "棉麻、贴身衣物、运动衣物、儿童衣物等可水洗衣物" },
    { label: "保质期", value: "三年" },
    { label: "使用方法", value: "手洗或机洗，按水量取用（详见包装说明）" },
    { label: "保存方法", value: "阴凉干燥处，避免阳光直射；置于儿童不易触及处" },
    { label: "官方定价", value: "¥75.00" },
  ],
  usage:
    "手洗：将适量本品倒入清水中稀释，再放入衣物，揉搓后用清水漂净。机洗：按建议用量加入洗衣机内，再放入衣物，选择相应洗涤程序。参考用量：手洗 10 升水约 15 毫升；机洗 30、45、60 升水分别约 15、23、30 毫升。顽固污渍可先浸泡约 20 分钟再洗涤。",
  storage: "置于阴凉干燥处，避免阳光直射与高温；使用后盖紧瓶盖，请置于儿童不易触及的地方。",
  warning:
    "避免接触眼睛；如不慎入眼，请立即用大量清水冲洗，如仍有不适，请咨询医生。真丝、羊毛等纤维衣物建议使用安利优生活®多效纤细衣物洗涤剂。请置于儿童不易触及的地方。",
  suitableFor: "棉麻、贴身衣物、运动衣物、儿童衣物等可水洗衣物的日常洗涤，适合家庭手洗与机洗。",
  notSuitableFor: "真丝、羊毛等娇贵纤维衣物不建议使用；对本品成分过敏者慎用，肌肤敏感者建议佩戴手套。",
  skus: [
    {
      id: "amway-laundry-liquid-2532-1l",
      name: "1升 正装",
      subtitle: "浓缩配方 · 手洗机洗通用",
      priceCny: 75,
      netContentText: "1升",
      unitLabel: "瓶",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=2532",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

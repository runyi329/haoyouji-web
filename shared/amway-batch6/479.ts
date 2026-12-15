import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_479_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/479";

export const amwayDelicateDetergent479: AmwayProduct = {
  key: "amway-delicate-detergent-479",
  skuCode: "479",
  status: "preview",
  brand: "安利优生活",
  brandEn: "AMWAY HOME",
  category: "衣物清洁",
  name: "安利优生活®多效纤细衣物洗涤剂",
  shortName: "多效纤细洗涤剂",
  subtitle: "纤细衣物，更需精心洗护",
  description:
    "专为精致纤细的可水洗衣物设计，蕴含采自天然椰子油的高效洁净成分，冷洗即可温和洗净多种顽渍。配方经皮肤测试，性质温和，搭配速溶洗涤技术与防污渍再附着功能，洗后衣物柔顺鲜亮，也更易漂净。",
  priceCny: 85,
  officialPriceCny: 85,
  salesText: "已售 1.2 万",
  collectionCount: 2505,
  badges: ["护色保鲜亮", "速溶易漂净", "温和不伤手"],
  galleryMode: "poster",
  theme: {
    forest: "#1b5a74",
    forestDeep: "#123f52",
    green: "#3f9e46",
    greenSoft: "#e8f4f8",
    heroBg: "#f7fbfd",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_479_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_479_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_479_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_479_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY HOME",
    title: "纤细衣物，更需精心洗护",
    description:
      "从冷洗去渍到速溶漂净，让真丝、羊毛等精致衣物在温和的洗涤里保持鲜亮柔顺。",
  },
  highlights: [
    {
      icon: "flask",
      title: "冷洗去渍，呵护纤维",
      description:
        "蕴含采自天然椰子油的高效洁净成分，无需过多搓洗即可温和洗净油渍、化妆品渍等顽渍，减轻对精致衣物的损伤。",
    },
    {
      icon: "droplets",
      title: "速溶易漂，不易残留",
      description:
        "速溶洗涤技术在冷、硬水中均能快速溶解，衣物更易漂洗；防污渍再附着功能，避免洗出的污渍重新沾回衣物。",
    },
    {
      icon: "shield",
      title: "经皮肤测试，温和不伤手",
      description:
        "配方经皮肤测试，性质温和，可降低对皮肤刺激的可能性；也适合洗涤婴儿衣物和尿布。",
    },
  ],
  story: {
    kicker: "DELICATE CARE",
    title: "真丝与羊毛，值得更温和的洗法",
    description:
      "把真丝衬衫、羊毛针织衫和贴身内衣分出来，用冷水化开洗涤剂，轻轻浸泡五分钟，再交给轻柔程序；洗后的衣物依旧柔软，颜色也还在。",
    note: "大力搓洗和过强的洗涤程序，都可能让真丝或羊毛变形、掉色。多效纤细衣物洗涤剂以冷洗去渍配方和速溶洗涤技术，把清洁做得温和一些，让精致衣物在日常洗涤里少受一点损伤。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "使用参考",
    note: "参数与用法整理自官方详情长图及安利（中国）官方产品介绍；实际用量与适用面料以包装标示为准。",
    items: [
      { label: "净含量", value: "1 升", note: "瓶装，具体以包装标示为准" },
      { label: "保质期", value: "3 年", note: "以包装标示为准" },
      {
        label: "机洗用量",
        value: "30 毫升 / 30 升水",
        note: "约 1½ 瓶盖，冷水浸泡 5 分钟",
      },
      {
        label: "手洗用量",
        value: "5 毫升 / 5 升水",
        note: "约 1/4 瓶盖，浸泡 5 分钟",
      },
      {
        label: "适用面料",
        value: "丝、毛类等",
        note: "精致纤细的可水洗衣物",
      },
      {
        label: "安心认证",
        value: "Safer Choice",
        note: "符合美国环保署「安心之选」标准",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "要注意",
  },
  closing: {
    kicker: "A GENTLER WASH",
    title: "把精致衣物，交给温和的洗护。",
    description: "冷水、少量、轻柔程序，让真丝与羊毛在日常里保持柔软鲜亮。",
  },
  specs: [
    { label: "商品编号", value: "479" },
    { label: "品牌", value: "安利优生活 AMWAY HOME" },
    { label: "产品名称", value: "安利优生活®多效纤细衣物洗涤剂" },
    { label: "净含量", value: "1 升" },
    { label: "产品类型", value: "衣物洗涤剂（浓缩型液体）" },
    {
      label: "适用衣物",
      value:
        "精致纤细的可水洗衣物，包括丝、毛类衣物；仅限标签注明可水洗且不褪色的衣物",
    },
    {
      label: "使用方法",
      value:
        "机洗每 30 升冷水加入 30 毫升（约 1½ 瓶盖），浸泡 5 分钟后选择轻柔程序；手洗每 5 升冷水加入 5 毫升（约 1/4 瓶盖），浸泡 5 分钟后清洗",
    },
    {
      label: "保存方法",
      value: "存放于阴凉干燥处，避免阳光直射；请置于儿童不易触及的地方",
    },
    { label: "保质期", value: "3 年" },
    {
      label: "产品认证",
      value: "经美国环保署（EPA）审核，符合 Safer Choice「安心之选」标准",
    },
    { label: "包装说明", value: "新旧包装随机发货，包装换新、品质如一" },
    { label: "官方定价", value: "¥85.00" },
  ],
  usage:
    "使用前先在衣物不显眼处涂少量本品，测试是否褪色。机洗：先在洗衣机中加入冷水，每 30 升水加入 30 毫升（约 1½ 瓶盖），放入衣物浸泡 5 分钟后，选择轻柔程序洗涤。手洗：每 5 升冷水加入 5 毫升（约 1/4 瓶盖），搅动起泡后放入衣物浸泡 5 分钟，再进行清洗。",
  storage:
    "存放于阴凉干燥处，避免阳光直射；开封后请盖紧瓶盖，并置于儿童不易触及的地方。",
  warning:
    "本品只适用于标签注明可水洗且不褪色的衣物；标注「只可干洗」的衣物请勿使用。如不慎入眼，请立即用大量清水冲洗；如仍有不适，请咨询医生。请置于儿童不易触及的地方。",
  suitableFor:
    "真丝、羊毛、羊绒、针织品、手工编织品等精致纤细的可水洗衣物，以及内衣、棉质与化纤衣物；也适合洗涤婴儿衣物和尿布。",
  notSuitableFor:
    "标签注明「只可干洗」或不可水洗、易褪色的衣物；对本品成分敏感者请慎用。",
  skus: [
    {
      id: "amway-delicate-detergent-479-1l",
      name: "1 升 正装",
      subtitle: "SA8® Delicate · 冷洗护纤",
      priceCny: 85,
      netContentText: "1 升",
      unitLabel: "件",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=479",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

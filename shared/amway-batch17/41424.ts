import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41424_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41424";

export const amwayProduct41424: AmwayProduct = {
  key: "amway-product-41424",
  skuCode: "41424",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "代谢健康",
  name: "纽崔莱沛源蛋白调衡素",
  shortName: "纽崔莱沛源蛋白调衡素",
  subtitle: "植物蛋白，2勺冲调",
  description:
    "以绿豆蛋白、鹰嘴豆蛋白和大米（糙米）蛋白为蛋白来源，搭配青苹果浓缩汁果粉与菊粉等配料。粉剂冲调设计，每次约16克，用200毫升水搅拌均匀后饮用，也可搭配牛奶、果汁或谷物食用。",
  priceCny: 618,
  officialPriceCny: 618,
  salesText: "已售 18626",
  collectionCount: 6815,
  badges: ["科学配比", "MetX调衡科技", "甄选植萃精华"],
  galleryMode: "poster",
  theme: {
    forest: "#63512c",
    forestDeep: "#43371e",
    green: "#ad8a43",
    greenSoft: "#f3ecd8",
    heroBg: "#fbf8ee",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41424_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41424_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41424_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41424_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PROTEIN METX",
    title: "植物蛋白，专研MetX配方",
    description:
      "绿豆蛋白、鹰嘴豆蛋白与大米（糙米）蛋白组成蛋白来源；搭配青苹果浓缩汁果粉，按每次约16克冲调。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "三种植物蛋白",
      description:
        "配料标示绿豆蛋白、鹰嘴豆蛋白与大米（糙米）蛋白，组成产品的植物蛋白来源。",
    },
    {
      icon: "flask",
      title: "专研MetX调衡科技",
      description:
        "官方介绍MetX为专研配方，精选苹果多酚、鹰嘴豆蛋白、绿豆8S球蛋白与糙米蛋白等植物营养来源。",
    },
    {
      icon: "droplets",
      title: "2勺，200ml水",
      description:
        "每次2勺（约16克），用200ml水冲调，搅拌均匀后饮用；也可用温水或搭配牛奶、果汁、谷物、蔬菜等食用。",
    },
  ],
  story: {
    kicker: "A DAILY PROTEIN MOMENT",
    title: "给日常，一杯植物蛋白。",
    description:
      "把两勺植物蛋白粉倒入杯中，加入200毫升水，搅拌均匀。可与牛奶、果汁、谷物或蔬菜搭配，按自己的日常食用安排选择。",
    note: "沛源蛋白调衡素将绿豆蛋白、鹰嘴豆蛋白与大米（糙米）蛋白放入同一款粉剂配方，搭配青苹果浓缩汁果粉与菊粉。每罐460克，按包装标示的用量冲调，为日常营养补充提供一种具体选择。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "蛋白来源与冲调量",
    unit: "每份约16克",
    note: "配料和营养成分整理自官方产品信息表；冲调量整理自官方常见问题，实际标示以到货包装为准。",
    items: [
      { label: "绿豆蛋白", value: "植物蛋白来源", note: "官方配料表标示" },
      { label: "鹰嘴豆蛋白", value: "植物蛋白来源", note: "官方配料表标示" },
      { label: "大米（糙米）蛋白", value: "植物蛋白来源", note: "官方配料表标示" },
      { label: "每次用量", value: "2勺，约16克", note: "官方常见问题建议用量" },
      { label: "冲调用水", value: "200ml", note: "搅拌均匀后饮用" },
      { label: "净含量", value: "460克/罐", note: "官方产品规格" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冲调用量与保存方式来自官方图文；食用安排及特殊营养需求，请先确认产品说明和包装标示。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "PROTEIN IN EVERYDAY",
    title: "把植物蛋白，放进日常。",
    description:
      "每次约16克，用200毫升水冲调；按包装标示安排食用，不把冲调饮品作为特殊营养方案。",
  },
  specs: [
    { label: "商品编号", value: "41424" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱沛源蛋白调衡素" },
    { label: "净含量", value: "460克/罐" },
    { label: "产品类型", value: "粉剂；包装标示类别以实物为准" },
    {
      label: "配料",
      value:
        "绿豆蛋白、鹰嘴豆蛋白、异麦芽酮糖醇、大米（糙米）蛋白、青苹果浓缩汁果粉、菊粉、黄原胶、瓜尔胶、二氧化硅、食品用香精",
    },
    {
      label: "营养成分",
      value:
        "每份16克：能量233kJ、蛋白质8.0g、脂肪0.8g、胆固醇0mg、碳水化合物3.7g、糖0g、膳食纤维0.6g、钠115mg",
    },
    {
      label: "使用方法",
      value:
        "每次2勺（约16克），用200ml水冲调，搅拌均匀后饮用；可用温水，也可加入牛奶、果汁、谷物、蔬菜等配合食用",
    },
    {
      label: "保存方法",
      value: "保持罐盖封闭，贮存于室温阴凉干燥处",
    },
    { label: "保质期", value: "18个月" },
    {
      label: "注意事项",
      value:
        "请放置于儿童触及不到的地方；配料含异麦芽酮糖醇与菊粉，按包装标示食用，具体用量及食用限制以实物为准",
    },
    { label: "官方定价", value: "¥618.00" },
  ],
  usage:
    "每次2勺（约16克），用200ml水冲调，搅拌均匀后饮用。可用温水，也可加入牛奶、果汁、谷物、蔬菜等配合食用；具体食用安排以包装标示为准。",
  storage:
    "保持罐盖封闭，贮存于室温阴凉干燥处。开封后的食用与保存要求请按包装标示执行。",
  warning:
    "本品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按包装标示冲调食用，勿将本品作为异常指标或特殊营养需求的替代方案；指标异常或需长期管理时，请先咨询专业人士。配料含异麦芽酮糖醇与菊粉，请留意包装标示的用量及食用限制，并放置于儿童触及不到的地方。",
  suitableFor:
    "希望按包装说明冲调食用植物蛋白粉剂、并为日常营养补充做安排的成年人；有特殊营养需求者，请先咨询专业人士。",
  notSuitableFor:
    "需要特殊医学用途配方食品、婴幼儿配方食品或保健食品的人群，不能将本品作为上述特殊食品的替代品。",
  skus: [
    {
      id: "amway-product-41424-460g",
      name: "460克/罐",
      subtitle: "植物蛋白配方 · 每次约16克",
      priceCny: 618,
      netContentText: "460克/罐",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41424",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

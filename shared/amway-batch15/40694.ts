import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40694_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40694";

export const amwayProduct40694: AmwayProduct = {
  key: "amway-product-40694",
  skuCode: "40694",
  status: "preview",
  brand: "乐纤",
  brandEn: "BODYKEY",
  category: "体重管理",
  name: "乐纤植物营养蛋白代餐奶昔（香蕉牛油果味）",
  shortName: "乐纤®植物营养蛋白代餐奶昔（",
  subtitle: "香蕉牛油果味，营养代餐",
  description:
    "乐纤植物营养蛋白代餐奶昔香蕉牛油果味每瓶45克，以大豆分离蛋白等蛋白配方搭配维生素、矿物质和膳食纤维。已混合均匀，开瓶后按包装标示注入温水和常温饮用水，横着或侧着摇匀即可饮用。",
  priceCny: 159,
  officialPriceCny: 159,
  salesText: "已售 1376",
  collectionCount: 14,
  badges: ["营养均衡", "15种营养", "香蕉牛油果"],
  galleryMode: "poster",
  theme: {
    forest: "#315b3b",
    forestDeep: "#20452e",
    green: "#61a94c",
    greenSoft: "#edf4df",
    heroBg: "#eff8f4",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40694_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_40694_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40694_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40694_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "BODYKEY DAILY MEAL",
    title: "小纤瓶，营养代餐随身带",
    description:
      "每瓶45克，植物蛋白配方搭配维生素、矿物质与膳食纤维；香蕉牛油果口味，按包装标示加入饮水，摇匀饮用。",
  },
  highlights: [
    {
      icon: "flask",
      title: "每瓶45克的营养代餐",
      description:
        "官方详情图标注每瓶含15种优质营养，搭配蛋白质、膳食纤维及维生素、矿物质。",
    },
    {
      icon: "droplets",
      title: "开盖加水，摇匀饮用",
      description:
        "开瓶前先摇匀，按包装标示注入温水或常温饮用水，横着或侧着摇匀；开盖后建议在1小时内饮用完。",
    },
    {
      icon: "package",
      title: "小巧瓶装，单盒六瓶",
      description:
        "45克小瓶装，每盒6瓶，共270克；香蕉牛油果口味，方便随日常行程携带。",
    },
  ],
  story: {
    kicker: "A DAILY MEAL MOMENT",
    title: "把一杯代餐，放进忙碌间隙",
    description:
      "办公桌边、运动之后或外出途中，取出一小瓶乐纤小纤瓶，按包装标示加水，摇匀后饮用。",
    note: "这款香蕉牛油果味产品每瓶45克，营养表标示蛋白质12.2克、膳食纤维5.1克；瓶装搭配每瓶45克的食用量，让日常代餐安排更清晰。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUTRITION",
    title: "每瓶45克的营养数据",
    unit: "每瓶45克",
    note: "营养数据整理自官方香蕉牛油果口味营养表；实际包装版本与标示以到货实物为准。",
    items: [
      { label: "蛋白质", value: "12.2克", note: "每瓶45克" },
      { label: "膳食纤维", value: "5.1克", note: "每瓶45克" },
      { label: "能量", value: "约132千卡", note: "官方详情图标示，每瓶" },
      { label: "脂肪", value: "0克", note: "每瓶45克" },
      { label: "糖", value: "1.1克", note: "每瓶45克" },
      { label: "钙", value: "270毫克", note: "每瓶45克" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "食用方法、保存条件与配料过敏提示，请先确认；未标示的信息以包装为准。",
    usageTitle: "怎么饮用",
    storageTitle: "怎么保存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "BODYKEY DAILY MOMENT",
    title: "小瓶装代餐，留给忙碌日常。",
    description: "香蕉牛油果味，每瓶45克；开盖、加水、摇匀，按包装标示安排日常代餐时刻。",
  },
  specs: [
    { label: "商品编号", value: "40694" },
    { label: "品牌", value: "乐纤 BODYKEY" },
    { label: "产品名称", value: "乐纤植物营养蛋白代餐奶昔（香蕉牛油果味）" },
    { label: "净含量", value: "270克（45克x6瓶）" },
    { label: "产品类型", value: "植物营养蛋白代餐奶昔（液体）" },
    {
      label: "主要配料",
      value:
        "大豆分离蛋白、麦芽糊精、抗性糊精、植物脂肪粉、鸡蛋白粉、瓜尔胶、黄原胶等；完整配料以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "开瓶前先摇匀粉末，按包装标示注入温水或常温饮用水，横着或侧着摇匀；开盖后建议在1小时内饮用完",
    },
    { label: "保存方法", value: "请按包装标示保存；开盖后建议在1小时内饮用完" },
    { label: "保质期", value: "12个月" },
    {
      label: "注意事项",
      value:
        "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品；对本品任一配料过敏者不宜食用",
    },
    { label: "官方定价", value: "¥159.00" },
  ],
  usage:
    "先摇匀瓶中粉末，打开瓶盖后按包装标示注入温水或常温饮用水，再横着或侧着摇匀。开盖后建议在1小时内饮用完；食用频次请以包装标示为准。",
  storage:
    "请按到货包装标示的保存条件保存；开盖后建议在1小时内饮用完，实际保存要求以包装标示为准。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。对本品任一配料过敏者不宜食用；其他注意事项以包装标示为准。",
  suitableFor:
    "有日常代餐食用需求的人群，可在包装标示允许的食用场景中按需安排；具体适用情况以包装标示为准。",
  notSuitableFor:
    "对本品任一配料过敏者不宜食用；其他不适宜人群以包装标示为准。",
  skus: [
    {
      id: "amway-bodykey-shake-banana-avocado-40694-45g-6",
      name: "45克/瓶 × 6瓶",
      subtitle: "香蕉牛油果味 · 每瓶132千卡",
      priceCny: 159,
      netContentText: "270克（45克x6瓶）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40694",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

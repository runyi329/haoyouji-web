import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_82078_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/82078";

export const amwayMetalCleaner82078: AmwayProduct = {
  key: "amway-metal-cleaner-82078",
  skuCode: "82078",
  status: "preview",
  brand: "安利优生活",
  brandEn: "AMWAY HOME",
  category: "其他",
  name: "安利优生活金属亮洁剂",
  shortName: "金属亮洁剂",
  subtitle: "去污亮洁，清洁打光一次完成",
  description:
    "采用 BIOQUEST Formula™ 百优特洁净科技，蕴含源自天然矿物质的清洁成分，专为不锈钢锅具及各类铜制器皿设计。膏状质地，取适量用湿软布或海绵擦拭，清洁、抛光一次完成，冲洗擦干即可。",
  priceCny: 43,
  officialPriceCny: 43,
  salesText: "已售 3,650",
  collectionCount: 674,
  badges: ["去污光亮", "不伤锅具", "环保无害"],
  galleryMode: "poster",
  theme: {
    forest: "#3c4540",
    forestDeep: "#262e2a",
    green: "#8d9a7e",
    greenSoft: "#eef0e8",
    heroBg: "#f7f7f2",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_82078_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_82078_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_82078_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_82078_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY L.O.C.",
    title: "一抹一擦，锅具亮如新",
    description:
      "清洁与抛光一次完成，不锈钢锅具和铜制器皿都能用；温和配方，不含磷。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "高效光洁晶亮",
      description:
        "蕴含天然石英矿石、硅藻土、氯化钙等天然矿物质，有效除去不锈钢锅具上的青色斑痕与铜器上的顽固锈斑。",
    },
    {
      icon: "leaf",
      title: "温和不伤锅",
      description:
        "蕴含提取自玉米、高粱等谷物的柠檬酸等天然植物成分，性质温和，不具腐蚀性；清洁、打光一次完成。",
    },
    {
      icon: "shield",
      title: "环保配方",
      description:
        "不含磷和其他有害环境的成分，配方可生物降解；安利优生活系列获“中国南北极考察选用产品”称号。",
    },
  ],
  story: {
    kicker: "CLEAN & SHINE",
    title: "让不锈钢，回到刚买时的亮",
    description:
      "厨房里的不锈钢锅具，用久了锅底总会留下高温烧灼的痕迹，锅壁也泛出青色的斑。取一点亮洁剂，用湿软布或海绵轻轻擦拭，再以清水冲净、软布擦干，锅具就重新亮了起来。",
    note: "安利优生活金属亮洁剂专为不锈钢锅具与各类铜制器皿设计，250g 一支，清洁与打光一次完成；配方温和、不含磷，可生物降解。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT HIGHLIGHTS",
    title: "产品亮点",
    unit: "250g 膏状",
    note: "参数与成分整理自官方详情长图及包装标示；实际以到货实物为准。",
    items: [
      { label: "净含量", value: "250g", note: "单支膏状装" },
      { label: "适用材质", value: "不锈钢、铜制器皿", note: "锅具、餐具等" },
      { label: "核心成分", value: "天然矿物质", note: "石英矿石、硅藻土、氯化钙等" },
      { label: "植物成分", value: "柠檬酸", note: "提取自玉米、高粱等高糖谷物" },
      { label: "使用方式", value: "擦拭后冲洗", note: "湿软布或海绵擦拭，未干前冲净" },
      { label: "环保配方", value: "不含磷", note: "可生物降解" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "适用材质、使用步骤与禁忌表面，建议先确认再下单。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "哪些不能用",
  },
  closing: {
    kicker: "A BRIGHTER KITCHEN",
    title: "锅具亮一点，下厨顺手一点。",
    description: "把高温留下的痕迹擦掉，让每一次翻炒都从干净开始。",
  },
  specs: [
    { label: "商品编号", value: "82078" },
    { label: "品牌", value: "安利优生活 AMWAY HOME" },
    { label: "产品名称", value: "安利优生活®金属亮洁剂" },
    { label: "净含量", value: "250g" },
    { label: "产品类型", value: "金属清洁亮洁剂（膏状）" },
    {
      label: "主要成分",
      value:
        "摩擦剂、溶剂、助剂、表面活性剂、增稠剂等；含天然石英矿石、硅藻土、氯化钙等天然矿物质，完整成分以包装标示为准",
    },
    { label: "适用材质", value: "不锈钢锅具、不锈钢餐具及各类铜制器皿" },
    {
      label: "不适用材质",
      value:
        "除不锈钢锅具和铜制器皿外的其他金属制品；经过高度光亮、仿铜面、镜面处理及不粘涂层处理的表面",
    },
    {
      label: "使用方法",
      value:
        "待锅具冷却后，取适量于湿软布或浸湿的海绵上轻轻擦拭；在本品未干前用清水冲洗干净，再用软布擦干擦亮",
    },
    {
      label: "保存方法",
      value: "盖紧管盖，置于阴凉干燥处，避免阳光直射；请置于儿童不易触及之处",
    },
    { label: "保质期", value: "3 年（以包装标示为准）" },
    { label: "生产企业", value: "广州捷通日化制造有限公司（以包装标示为准）" },
    { label: "官方定价", value: "¥43.00" },
  ],
  usage:
    "待锅具冷却后，取适量本品于湿软布或浸湿的海绵上，轻轻擦拭金属表面；在本品未干前用清水冲洗干净，再用软布擦干擦亮。清洁、抛光一次完成，无需稀释。",
  storage:
    "使用后盖紧管盖，置于阴凉干燥处，避免阳光直射；请放在儿童不易触及之处，未用完的膏体避免进水。",
  warning:
    "本品仅适用于不锈钢锅具及各类铜制器皿，不适用于其他金属制品；请勿用于经过高度光亮、仿铜面、镜面处理及不粘涂层处理过的表面，以免刮花。如不慎与眼睛接触，请立即用大量清水冲洗，如有不适请咨询医生；请置于儿童不易触及之处。",
  suitableFor:
    "不锈钢锅具、不锈钢餐具及各类铜制器皿的日常清洁与保养；可用于安利皇后®不锈钢系列锅具内壁及底部的顽固污渍。",
  notSuitableFor:
    "不锈钢锅具及铜制器皿以外的其他金属制品；经过高度光亮、仿铜面、镜面处理及不粘涂层处理过的表面。",
  skus: [
    {
      id: "amway-metal-cleaner-82078-250g",
      name: "250g 单支装",
      subtitle: "膏状 · 不锈钢与铜器适用",
      priceCny: 43,
      netContentText: "250g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=82078",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

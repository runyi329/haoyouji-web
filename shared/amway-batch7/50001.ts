import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_50001_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/50001";

export const amwayQueen21Set50001: AmwayProduct = {
  key: "amway-queen-21-set-50001",
  skuCode: "50001",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "高档锅具/配件",
  name: "安利皇后锅具二十一件套",
  shortName: "锅具二十一件套",
  subtitle: "层叠煮食，一炉出多菜",
  description:
    "二十一件套以 18/8 不锈钢为主体，煎炒锅与 1.4 升煎锅锅身采用七层复合结构。1 升至 6 升的锅具可搭配承架、焙碟与蒸滤锅层叠使用，用一具炉火同时完成焖煮、蒸制与温热。",
  priceCny: 7600,
  officialPriceCny: 7600,
  salesText: "已售 123",
  collectionCount: 4693,
  badges: ["18/8 不锈钢", "多层复合结构", "NSF 认证"],
  galleryMode: "poster",
  theme: {
    forest: "#4a2427",
    forestDeep: "#2c1517",
    green: "#a3232b",
    greenSoft: "#f5e9e4",
    heroBg: "#faf6f0",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_50001_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_50001_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_50001_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_50001_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "一具炉火，层叠出多道菜",
    description:
      "从 1 升小锅到 6 升汤锅，二十一件按层叠煮食的思路组合；火候、蒸汽与时间，交给一套锅具打理。",
  },
  highlights: [
    {
      icon: "package",
      title: "二十一件，一炉多层",
      description:
        "1、2、3 升钢锅与 6 升汤锅可借多用途承架、焙碟、蒸滤锅层叠使用，一具炉火同时完成焖煮、水蒸与温热。",
    },
    {
      icon: "droplets",
      title: "VITALOK™ 蒸汽锁",
      description:
        "锅盖与锅身紧密贴合形成蒸汽锁，以中火或小火烹煮，更好保留食物本味与营养成分。",
    },
    {
      icon: "shield",
      title: "18/8 不锈钢与七层锅身",
      description:
        "18/8 不锈钢防锈、耐高温、耐腐蚀、易清洗；煎炒锅与 1.4 升煎锅锅身采用七层复合结构，性能优越、坚固安全。",
    },
  ],
  story: {
    kicker: "QUEEN KITCHEN",
    title: "一炉火，摆出一桌家常菜",
    description:
      "先把 6 升汤锅坐上炉火，再架上承架、焙碟与 1 升钢锅；汤在底层慢慢滚，菜在上一层蒸，饭在小锅里焖。等餐桌摆好，几道菜可以一起上桌。",
    note: "安利皇后锅具二十一件套按层叠煮食的思路设计：锅盖与锅身贴合形成蒸汽锁，以中小火完成焖、蒸、煮；二十一件各有分工，日常两三口人的饭桌也能一次备齐。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "套装规格",
    unit: "21 件",
    note: "参数整理自官方产品详情图；不同锅具采用不同的多层结构，实际以包装标示为准。",
    items: [
      { label: "套装件数", value: "21 件", note: "11 类组件，含锅盖与配件" },
      { label: "钢锅容量", value: "1L / 2L / 3L", note: "各 2 只，均连盖" },
      { label: "煎锅规格", value: "1.4L / 28cm", note: "1.4 升煎锅、煎炒锅各 2 只" },
      { label: "汤锅容量", value: "6L", note: "1 只，配正反两用锅盖" },
      { label: "锅身材质", value: "18/8 不锈钢", note: "煎炒锅、1.4 升煎锅为七层结构" },
      { label: "耐温", value: "204°C", note: "锅柄、锅带、锅耳可耐此温度" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "首次清洁、炉具匹配与日常保养，都会影响不锈钢锅具的状态，拆封后请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么保养",
    warningTitle: "要注意什么",
  },
  closing: {
    kicker: "A TABLE FOR EVERY DAY",
    title: "把一桌菜，交给一炉火。",
    description:
      "从汤到饭，从蒸到焖，二十一件各就各位；餐桌上的热气，就是日常的踏实。",
  },
  specs: [
    { label: "商品编号", value: "50001" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "安利皇后锅具二十一件套" },
    { label: "净含量", value: "21 件（11 类组件，含锅盖与配件）" },
    { label: "产品类型", value: "不锈钢锅具套装" },
    {
      label: "套装组成",
      value:
        "1 升钢锅连盖 2、2 升钢锅连盖 2、3 升钢锅连盖 2、煎炒锅连盖 2、1.4 升煎锅连盖 2、6 升汤锅 1、正反两用锅盖 1、多用途承架 1、锅杯 6、焙碟 1、蒸滤锅 1",
    },
    {
      label: "主要材质",
      value:
        "18/8 不锈钢；煎炒锅、1.4 升煎锅锅身为七层复合结构；完整材质以包装标示为准",
    },
    {
      label: "锅具规格",
      value:
        "1 升 18×6×11cm、2 升 20×8×13cm、3 升 22×10×15cm、煎炒锅 28×6×13cm、1.4 升煎锅 22×6×11cm、6 升汤锅 27×13×19cm（直径×深度×含盖深度）",
    },
    {
      label: "配件规格",
      value:
        "正反两用锅盖 26×8cm、多用途承架 25×1cm、锅杯 6 只 7×3cm、焙碟 23×6cm、蒸滤锅 26×11cm",
    },
    {
      label: "适用炉具",
      value: "燃气灶、电磁炉、电炉等（官方以 3 升钢锅连盖为例说明）",
    },
    {
      label: "使用方法",
      value:
        "首次使用前以温水加洗洁精洗净擦干；烹调用中火或小火，锅具与炉具口径匹配，燃气火焰不宜蔓延过锅底边缘",
    },
    {
      label: "保存方法",
      value: "清洗后擦干，置于通风干燥处；锅柄悬挂孔可悬挂收纳",
    },
    { label: "官方定价", value: "¥7,600.00" },
  ],
  usage:
    "首次使用前，用温水加入浓缩洗洁精彻底清洗所有锅具，去除生产过程中可能残留的油渍和金属抛光剂，冲洗干净后擦干。烹调用中火或小火，中火用于烹调开始或预热；锅具应与炉具口径匹配，使用燃气炉时火焰不宜蔓延过锅底边缘。层叠煮食时按口径依次叠放，取放时留意锅身与锅盖的温度。",
  storage:
    "每次使用后及时用浓缩洗洁精和温水清洗并擦干，待锅具冷却后再清洗，避免骤冷骤热造成锅体变形。擦干后置于通风干燥处，锅柄悬挂孔可悬挂收纳。",
  warning:
    "请勿在锅内切割食物，勿直接往锅面撒盐，勿用锅具长时间存放食物，勿让锅具长时间接触碱性或酸性食物。请勿空烧；请勿将锅具放入超过 204°C 的烤箱。热锅盖若紧贴灶台或玻璃炉面，可顺时针轻旋或用热湿毛巾捂约 1 分钟后再拿起，切勿强行掀开。请勿使用自动洗碗机清洗。",
  suitableFor:
    "家庭日常焖、煮、蒸、煎、炒；希望用一套锅具完成多道菜，厨房使用燃气灶、电磁炉、电炉等炉面的家庭。",
  notSuitableFor:
    "微波炉、洗碗机及超过 204°C 的烤箱环境；不宜长时间存放酸性或碱性食物。",
  skus: [
    {
      id: "amway-queen-21-set-50001",
      name: "二十一件套",
      subtitle: "11 类组件 · 共 21 件",
      priceCny: 7600,
      netContentText: "21 件（11 类组件）",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=50001",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH7_PREVIEW_AUTHORIZATION_NOTE,
  },
};

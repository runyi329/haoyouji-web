import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_999818_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/999818";

export const amwayKitchenSet999818: AmwayProduct = {
  key: "amway-kitchen-set-999818",
  skuCode: "999818",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "高档锅具/配件",
  name: "厨房6件宝",
  shortName: "厨房6件宝",
  subtitle: "两锅一油，三件清洁",
  description:
    "安利皇后厨房6件宝把烹饪、清洁与保养配成一套：28cm 煎炒锅连盖以 18/8 不锈钢结合多种金属的七层结构打造，22cm 3升钢锅连盖为多层复合不锈钢锅身，煎、炒、煮、炸、烤都能应对。套装还含 250ml 有机特级初榨橄榄油，以及浓缩洗洁精、不锈钢软丝刷、金属亮洁剂三件清洁用品，开火与洗刷保养一并备齐。",
  priceCny: 3195,
  officialPriceCny: 3195,
  salesText: "已售 309",
  collectionCount: 170,
  badges: ["18/8 不锈钢", "VITALOK™ 蒸汽锁", "NSF 国际认证"],
  galleryMode: "poster",
  theme: {
    forest: "#4a2f2c",
    forestDeep: "#2e1d1b",
    green: "#a3232a",
    greenSoft: "#f6e8e2",
    heroBg: "#fbf5ef",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_999818_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_999818_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_999818_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_999818_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "一口锅开火，一套配齐",
    description:
      "从煎炒到洗刷，六件用品各司其职；不锈钢锅身负责火候，清洁三件负责收尾。",
  },
  highlights: [
    {
      icon: "package",
      title: "6 件成套，烹饪清洁齐备",
      description:
        "煎炒锅、3升钢锅、250ml 橄榄油与三件清洁用品一次配齐，煎炒煮炸与洗刷保养都在一套里。",
    },
    {
      icon: "shield",
      title: "18/8 不锈钢七层锅身",
      description:
        "煎炒锅以 18/8 不锈钢结合多种金属，七层结构坚固安全；安利皇后®锅具获 NSF International 国际认证。",
    },
    {
      icon: "droplets",
      title: "VITALOK™ 蒸汽锁",
      description:
        "烹饪时锅盖与锅身紧密结合形成蒸汽锁，让蒸汽在锅内循环，更好保留食物本味与营养成分。",
    },
  ],
  story: {
    kicker: "FROM STOVE TO SINK",
    title: "从灶台到水槽，一套走完",
    description:
      "周末把锅烧热，先煎后煮；饭后锅还温着，洗洁精兑温水，软丝刷顺着锅壁走一圈，最后用布擦干。厨房的声响，从开火一直延续到收拾停当。",
    note: "安利皇后厨房6件宝把烹饪与善后放在一起：七层不锈钢锅身负责火候，VITALOK™ 蒸汽锁留住本味；橄榄油为日常添一味，清洁三件让锅具在每次使用后回到干净状态。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "套装内容与规格",
    unit: "官方参数",
    note: "参数整理自官方产品参数图与套装清单；未标注项目以包装标示为准。",
    items: [
      { label: "套装件数", value: "6 件", note: "2 口锅 + 1 瓶橄榄油 + 3 件清洁用品" },
      { label: "煎炒锅", value: "直径 28cm", note: "锅深 6cm，含盖深度 13cm" },
      { label: "3升钢锅", value: "直径 22cm", note: "锅深 10cm，含盖深度 15cm，容量 3L" },
      {
        label: "锅身材质",
        value: "18/8 不锈钢",
        note: "煎炒锅为七层结构，3升钢锅为多层复合不锈钢",
      },
      {
        label: "适用炉具",
        value: "燃气灶、电磁炉、电炉等",
        note: "官方建议使用电磁炉，便于控制火候",
      },
      {
        label: "随附用品",
        value: "橄榄油 250ml",
        note: "另含洗洁精 1L、软丝刷 4 个/盒、亮洁剂 250g",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "首次使用、火候控制与清洁保养，都会影响不锈钢锅的表现；套装内的清洁用品也各有使用范围，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与存放",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A BETTER EVERYDAY COOK",
    title: "一套配齐，把厨房的事一次做完。",
    description: "锅负责火候，油负责味道，清洁三件负责收尾。",
  },
  specs: [
    { label: "商品编号", value: "999818" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "厨房6件宝" },
    {
      label: "净含量",
      value:
        "1 组 6 件（煎炒锅连盖、3升钢锅连盖、有机特级初榨橄榄油 250ml、浓缩洗洁精 1L、不锈钢软丝刷 4 个/盒、金属亮洁剂 250g）",
    },
    { label: "产品类型", value: "厨房锅具与清洁组合套装" },
    { label: "煎炒锅尺寸", value: "锅身直径 28cm、锅深 6cm、含盖深度 13cm" },
    { label: "3升钢锅尺寸", value: "直径 22cm、锅深 10cm、含盖深度 15cm；容量 3L" },
    {
      label: "锅身材质",
      value:
        "煎炒锅为 18/8 不锈钢结合多种金属的七层结构；3升钢锅为多层复合不锈钢；完整材质以包装标示为准",
    },
    { label: "认证", value: "NSF International 国际认证（安利皇后®锅具）" },
    {
      label: "适用炉具",
      value: "燃气灶、电磁炉、电炉等大多数炉面，官方建议使用电磁炉",
    },
    {
      label: "随附橄榄油",
      value:
        "安利皇后™ 有机特级初榨橄榄油 250ml/瓶；物理冷榨，Omega 9 含量 65%~78%",
    },
    {
      label: "使用方法",
      value:
        "首次使用前用洗洁精与温水清洗擦干，确认锅具平稳置于炉具；烹调以中火或小火，火焰不宜蔓延过锅底边缘",
    },
    {
      label: "保存方法",
      value:
        "锅具清洗擦干后置于通风干燥处；橄榄油与清洁用品按包装标示存放",
    },
    { label: "官方定价", value: "¥3,195.00" },
  ],
  usage:
    "首次使用前，用温水加入安利优生活®浓缩洗洁精清洗锅身、锅盖与配件，去除生产过程中可能残留的油渍和金属抛光剂，冲洗干净后擦干，并确认锅具可平稳置于炉具上。烹调以中火或小火进行，中火用于烹调开始或预热；使用燃气炉时，炉火不宜蔓延过锅底边缘。官方建议使用电磁炉，以更好地控制火候与温度，形成蒸汽锁，利用 VITALOK™ 煮食法烹饪。每次使用后及时用洗洁精及温水清洗，推荐配合不锈钢软丝刷；锅具内壁出现白垢或热斑时，可用金属亮洁剂及少许食用醋清洗后冲净。",
  storage:
    "锅具清洗后用布擦干，置于通风干燥处，锅盖可反向放置以节省空间。不锈钢软丝刷用后冲净、甩干水分，置于通风处晾干；浓缩洗洁精与金属亮洁剂按包装标示存放。有机特级初榨橄榄油置于阴凉避光处，开封后按包装标示保存。",
  warning:
    "切勿将热锅盖直接平放在灶台或玻璃炉面上，如粘连可顺时针轻旋锅盖，或用热的湿毛巾捂住约 1 分钟后拿起；切勿在锅内切割食物，勿直接往锅面撒盐，勿空烧，勿用锅具长时间存放食物，勿让锅具长时间接触碱性或酸性食物；勿将锅具放入超过 204°C 的烤箱。切勿使用自动洗碗机清洗，勿用冷水冲洗热锅。钢丝刷、百洁布等含研磨成分的清洁用品只用于锅具内壁、底部与锅柄锅蒂，勿刷洗外部抛光镜面。清洁用品请避免入眼，置于儿童不易触及处。",
  suitableFor:
    "希望一次配齐锅具、食用油与清洁用品的家庭；使用燃气灶、电磁炉或电炉，日常以煎、炒、煮、炸、烤为主，并愿意按不锈钢锅具的方式清洁保养。",
  notSuitableFor:
    "需要将锅具放入超过 204°C 烤箱的场景；习惯用自动洗碗机清洗锅具的家庭；锅具与炉具口径不匹配、无法平稳放置时不宜使用。",
  skus: [
    {
      id: "amway-kitchen-set-999818",
      name: "厨房6件宝 1 组",
      subtitle: "28cm 煎炒锅 + 22cm 3升钢锅 + 橄榄油与清洁三件",
      priceCny: 3195,
      netContentText: "1 组 6 件",
      unitLabel: "组",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=999818",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_54695_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/54695";

export const amwayQueenCookware54695: AmwayProduct = {
  key: "amway-queen-cookware-54695",
  skuCode: "54695",
  status: "preview",
  brand: "安利皇后",
  brandEn: "AMWAY QUEEN",
  category: "高档锅具/配件",
  name: "安利皇后®不粘锅连盖",
  shortName: "不粘锅连盖",
  subtitle: "七层结构，持久不粘",
  description:
    "安利皇后不粘锅采用七层复合结构，以 1500°C 等离子钛熔喷工艺衔接不粘涂层与锅身。28cm 口径、7cm 锅深、4L 容量，适合 1–4 人的日常煎炒。",
  priceCny: 1528,
  officialPriceCny: 1528,
  salesText: "已售 498",
  collectionCount: 7034,
  badges: ["七层复合结构", "6.5 万次测试", "NSF/CQC 认证"],
  galleryMode: "poster",
  theme: {
    forest: "#3b302a",
    forestDeep: "#241d19",
    green: "#a9743f",
    greenSoft: "#f2e9de",
    heroBg: "#faf6ef",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_54695_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_54695_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_54695_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_54695_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY QUEEN",
    title: "把不粘，做进每一层锅身",
    description: "从涂层到锅底，七层结构各司其职；日常煎炒，少油也能从容翻面。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "持久不粘",
      description:
        "经 6.5 万次平面耐磨测试后再做煎蛋测试，不粘表现符合一级标准；煎蛋、煎鱼更从容。",
    },
    {
      icon: "shield",
      title: "七层复合结构",
      description:
        "从 PTFE 不粘面层到 430 不锈钢全覆盖锅底，七层结构兼顾耐磨、导热与锅身强度。",
    },
    {
      icon: "droplets",
      title: "轻油少烟",
      description:
        "控制火候、低温少油，减少呛人油烟；28cm 锅身配玻璃锅盖，煎炒更顺手。",
    },
  ],
  story: {
    kicker: "COOKWARE CRAFT",
    title: "一口好锅，从中式厨房出发",
    description:
      "从早餐的煎蛋到晚餐的小炒，火候与不粘，都在一口锅里完成。",
    note: "安利皇后不粘锅以七层复合结构承托日常中式烹饪：等离子钛熔喷层与不粘涂层配合，28cm 口径、7cm 锅深、4L 容量，适合 1–4 人的家庭餐桌。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "锅具规格",
    note: "参数整理自官方产品参数图；首次使用前请按包装说明完成清洁与开锅。",
    items: [
      { label: "口径", value: "28cm", note: "日常煎炒容量充足" },
      { label: "锅深", value: "7cm", note: "防漏锅身设计" },
      { label: "容量", value: "4L", note: "适宜 1–4 人" },
      { label: "净重", value: "2.224kg", note: "含玻璃锅盖" },
      { label: "结构", value: "七层复合", note: "1500°C 等离子钛熔喷工艺" },
      { label: "炉具", value: "多炉通用", note: "燃气灶、电磁炉、电陶炉等" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "首次使用、日常清洁与火候控制，都会影响不粘涂层的寿命，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A BETTER EVERYDAY COOK",
    title: "一口好锅，让家常菜更从容。",
    description: "从煎蛋开始，把火候与不粘交给锅，把心思留给味道。",
  },
  specs: [
    { label: "商品编号", value: "54695" },
    { label: "品牌", value: "安利皇后 AMWAY QUEEN" },
    { label: "产品名称", value: "安利皇后®不粘锅连盖" },
    { label: "净含量", value: "1 组（锅身、玻璃锅盖、硅胶锅铲）" },
    { label: "产品类型", value: "不粘煎锅（连盖）" },
    { label: "尺寸", value: "直径 28cm，锅深 7cm" },
    { label: "容量", value: "4L，适宜 1–4 人" },
    { label: "净重", value: "2.224kg（含锅盖）" },
    {
      label: "材质",
      value: "铝合金锅身、430 不锈钢锅底、PTFE 不粘涂层；完整材质以包装标示为准",
    },
    { label: "适用炉具", value: "燃气灶、电磁炉、电陶炉等" },
    {
      label: "使用方法",
      value: "首次使用以洗洁精或白醋搭配温水洗净擦干；烹饪时火焰不超过锅底，建议使用硅胶、木质或塑料锅铲",
    },
    { label: "保存方法", value: "清洗擦干后置于通风干燥处；锅盖可反向放置，锅柄挂孔可悬挂" },
    { label: "官方定价", value: "¥1,528.00" },
  ],
  usage:
    "首次使用前拆去包装，用洗洁精或白醋搭配温水将锅具冲洗干净，内外擦净并擦干。烹饪时控制火焰不超过锅底，建议使用硅胶、木质或塑料锅铲；使用后待锅具自然冷却，再用软布或海绵搭配中性洗洁精清洗。",
  storage:
    "清洗后擦干水渍，置于通风干燥处；锅盖可反向放置以节省收纳空间，锅柄挂孔便于悬挂。",
  warning:
    "请勿长时间空烧，火焰不宜超过锅底，避免过热使用（不超过 232°C）；勿用金属锅铲或筷子用力刮擦涂层，勿在锅内切割食物；热锅勿用冷水冲洗，勿放入洗碗机清洗。",
  suitableFor: "1–4 人家庭的日常煎、炒、烹等中式烹饪；适配燃气灶、电磁炉、电陶炉等炉具。",
  notSuitableFor:
    "不适用于微波炉；避免烹饪带尖锐棱角或坚硬外壳的食物；不粘锅不宜长时间存放食物。",
  skus: [
    {
      id: "amway-queen-cookware-54695-28cm",
      name: "28cm 连盖套装",
      subtitle: "含玻璃锅盖与硅胶锅铲",
      priceCny: 1528,
      netContentText: "1 组",
      unitLabel: "组",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=54695",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

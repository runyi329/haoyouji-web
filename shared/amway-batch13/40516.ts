import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40516_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40516";

export const amwayProduct40516: AmwayProduct = {
  key: "amway-product-40516",
  skuCode: "40516",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "平衡",
  name: "雅姿®平衡爽肤水",
  shortName: "平衡爽肤水",
  subtitle: "摇匀控油，平衡水油",
  description:
    "以 PCA 锌、白柳树皮提取物与北美金缕梅水组成配方，搭配益生元及白奇亚籽植萃，帮助平衡肌肤水油状态。水粉双层质地，使用前摇匀，适合混油及偏油性肌肤在洁面后使用。",
  priceCny: 270,
  officialPriceCny: 270,
  salesText: "已售 530",
  collectionCount: 617,
  badges: ["双重控油", "细腻毛孔", "水粉双层"],
  galleryMode: "poster",
  theme: {
    forest: "#3d6d5c",
    forestDeep: "#264b40",
    green: "#83b797",
    greenSoft: "#e8f4e9",
    heroBg: "#f4faf3",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40516_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40516_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40516_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40516_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "平衡护理，摇匀再轻拍",
    description:
      "双重控油成分与植物精粹搭配，把洁面后的日常护理做得具体而有条理。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "PCA 锌与白柳树皮",
      description:
        "核心控油成分搭配北美金缕梅水，官方说明有助于调节皮脂分泌、吸附多余油脂。",
    },
    {
      icon: "leaf",
      title: "益生元与白奇亚籽",
      description:
        "添加益生元及白奇亚籽植萃，配合透明质酸钠、神经酰胺等成分，提供水润与日常护理。",
    },
    {
      icon: "sparkles",
      title: "使用前先摇匀",
      description:
        "水粉双层设计，白色沉淀为吸油粉末；使用前先摇一摇，再取适量轻拍面部与颈部。",
    },
  ],
  story: {
    kicker: "BALANCED SKINCARE",
    title: "洁面之后，摇匀再轻拍",
    description:
      "卸妆、洁面之后，用化妆棉或双手承接适量爽肤水，轻拍面部与颈部。把水粉摇匀，让清新质地落在日常护肤的第二步。",
    note:
      "官方推荐顺序为洁面、爽肤水、肌底液、精华、眼霜、面霜/乳液、防晒。本品以双重控油成分、益生元与白奇亚籽植萃组合，面向混油及偏油性肌肤的基础护理。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与使用信息",
    unit: "官方资料",
    note: "成分与用法信息整理自官方详情长图及包装标签；完整成分与微量成分以实物包装标示为准。",
    items: [
      {
        label: "核心控油成分",
        value: "PCA 锌 + 白柳树皮",
        note: "白柳树皮指树皮提取物",
      },
      {
        label: "双重控油搭配",
        value: "金缕梅 + 吸油粉末",
        note: "金缕梅指北美金缕梅水；粉末为硅石颗粒",
      },
      {
        label: "保湿成分",
        value: "透明质酸钠",
        note: "配方另含甘油、丁二醇及益生元",
      },
      {
        label: "植萃成分",
        value: "白奇亚籽",
        note: "官方说明含奇亚籽凝胶与微脂囊技术",
      },
      { label: "产品规格", value: "200 mL", note: "单件装" },
      {
        label: "使用前",
        value: "摇匀",
        note: "白色沉淀为吸油粉末，摇匀后取用",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "核对 200 mL 规格、核心成分、使用顺序与注意事项；新旧包装随机发货，具体标签以实物为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A BALANCED DAILY ROUTINE",
    title: "把清爽质地，留在日常护理里。",
    description: "洁面后摇匀、轻拍，按自己的护肤步骤从容安排每一步。",
  },
  specs: [
    { label: "商品编号", value: "40516" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®平衡爽肤水" },
    { label: "净含量", value: "200 mL" },
    { label: "产品类型", value: "爽肤水" },
    {
      label: "核心成分",
      value:
        "PCA 锌、白柳树皮提取物、北美金缕梅水、益生元（乳酸菌发酵产物、西班牙鼠尾草籽提取物）、白奇亚籽植萃；另含透明质酸钠、神经酰胺 NP 等。完整成分及微量成分以包装标示为准",
    },
    {
      label: "使用说明",
      value:
        "洁面后，摇匀本品并取适量倒于化妆棉或手上，轻柔拍打于面部及颈部。避免眼周区域",
    },
    {
      label: "使用前提醒",
      value: "白色沉淀为吸油粉末，属正常情况；使用前先摇匀",
    },
    { label: "保存方法", value: "干燥阴凉处储存，避免阳光直射" },
    {
      label: "注意事项",
      value:
        "避免直接接触眼睛；如有不适，请暂停使用；请置于儿童不易触及的地方。请于包装标注的限期使用日期前使用",
    },
    { label: "包装说明", value: "新旧包装随机发货，品质如一" },
    { label: "官方定价", value: "¥270.00" },
  ],
  usage:
    "洁面后，摇匀本品并取适量倒于化妆棉或手上，轻柔拍打于面部及颈部。避免眼周区域；官方推荐在洁面之后、肌底液之前使用。",
  storage:
    "干燥阴凉处储存，避免阳光直射；请于包装标注的限期使用日期前使用。",
  warning:
    "仅限外用，避免眼周区域及直接接触眼睛。如使用后出现不适，请暂停使用；对本品任何成分过敏者慎用。请置于儿童不易触及的地方。新旧包装随机发货，具体成分以实物包装标示为准。",
  suitableFor: "混油及偏油性肌肤，尤其是毛孔粗大的肌肤。",
  notSuitableFor:
    "避免直接接触眼睛，避免眼周区域；对本品任何成分过敏者慎用，如使用后出现不适，请暂停使用。",
  skus: [
    {
      id: "amway-product-40516-200ml",
      name: "200 mL 单件装",
      subtitle: "双重控油 · 水粉双层",
      priceCny: 270,
      netContentText: "200 mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40516",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

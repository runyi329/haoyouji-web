import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42010_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42010";

export const amwayProduct42010: AmwayProduct = {
  key: "amway-product-42010",
  skuCode: "42010",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "工具",
  name: "雅姿敷脸毛巾",
  shortName: "雅姿敷脸毛巾",
  subtitle: "柔软贴合，冷热双用",
  description:
    "采用90%聚酯纤维与10%锦纶，规格为25×25cm，双层结构搭配挂耳设计。可浸湿后热敷，或冷藏后冷敷，用于日常面部护理。",
  priceCny: 28,
  officialPriceCny: 28,
  salesText: "已售 275",
  collectionCount: 253,
  badges: ["6A级抗菌", "冷热双用", "挂耳设计"],
  galleryMode: "poster",
  theme: {
    forest: "#715244",
    forestDeep: "#4f382c",
    green: "#b27b4e",
    greenSoft: "#f6e7d9",
    heroBg: "#fff8f1",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42010_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42010_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42010_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42010_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY FACE TOWEL",
    title: "一块敷脸毛巾，两种温度",
    description:
      "暖杏色的柔软织物搭配挂耳设计，按日常面部护理需要选择热敷或冷敷。",
  },
  highlights: [
    {
      icon: "shield",
      title: "6A级抗菌",
      description:
        "官方详情图标注产品具有6A级抗菌性能，并展示水洗后仍有效的资料；具体测试范围与报告以包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "双层结构",
      description:
        "外层用于保持冷热，内层毛圈强调亲肤与吸水体验；官方详情图标示单件重量为30g。",
    },
    {
      icon: "heart",
      title: "挂耳设计",
      description:
        "左右挂耳可辅助固定敷脸毛巾，使用时不用持续用手扶住；佩戴松紧以实际感受为准。",
    },
  ],
  story: {
    kicker: "FACE CARE ROUTINE",
    title: "把冷热两种护理，放进日常",
    description:
      "热水浸湿、拧干后使用，或将毛巾冷藏后再用于面部护理；柔软的织物与挂耳设计，让使用方式简单明了。",
    note: "产品规格为25×25cm，材质为90%聚酯纤维与10%锦纶。使用后以常温清水洗净，置于干燥通风处晾干；重复使用前请确认毛巾洁净、干燥。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "尺寸、材质与使用要点",
    unit: "单件 1 件",
    note: "尺寸、材质与重量整理自官方产品参数图；净含量及包装版本以到货标示为准。",
    items: [
      {
        label: "抗菌性能",
        value: "6A级",
        note: "官方详情图标注；检测条件与报告以包装标示为准",
      },
      {
        label: "纤维配比",
        value: "90%聚酯纤维 / 10%锦纶",
        note: "来自官方产品参数",
      },
      {
        label: "产品尺寸",
        value: "25×25cm",
        note: "产品尺寸为手工测量，存在少许误差",
      },
      { label: "单件重量", value: "30g", note: "官方详情图标注" },
      {
        label: "双层结构",
        value: "外层 + 内层毛圈",
        note: "外层面料保持冷热，内层毛圈强调亲肤吸水",
      },
      {
        label: "挂耳设计",
        value: "辅助固定",
        note: "官方图称松紧适中、舒适不勒耳；以实际佩戴为准",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冷热使用方式、清洁晾干要求与产品规格，购买前请先确认；净含量以包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A SIMPLE FACE CARE TOOL",
    title: "把冷热两种护理，放进日常。",
    description:
      "浸湿、拧干、敷于面部；用后将毛巾洗净晾干，留待下一次使用。",
  },
  specs: [
    { label: "商品编号", value: "42010" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿敷脸毛巾" },
    {
      label: "净含量",
      value: "1件（官方商品单位为“件”；未单独标示净含量）",
    },
    { label: "产品类型", value: "敷脸毛巾（冷热双用）" },
    { label: "产品材质", value: "90%聚酯纤维、10%锦纶" },
    { label: "产品规格", value: "25×25cm；手工测量存在少许误差" },
    { label: "单件重量", value: "30g" },
    {
      label: "使用方法",
      value: "热敷：用热水浸湿后拧干使用；冷敷：浸湿后放入保鲜袋，冰箱冷藏至所需温度后使用",
    },
    {
      label: "清洁与保存",
      value: "使用后以常温清水洗净，置于干燥通风处晾干",
    },
    {
      label: "抗菌性能",
      value: "官方详情图标注6A级抗菌；具体测试范围与报告以包装标示为准",
    },
    {
      label: "工艺信息",
      value: "采用机器热压边及车缝工艺；官方图标注无荧光剂、无粘合剂",
    },
    { label: "官方定价", value: "¥28.00" },
  ],
  usage:
    "热敷时，将敷脸毛巾用热水浸湿后拧干使用。冷敷时，先将毛巾浸湿，放入保鲜袋后置于冰箱冷藏，至所需温度后使用。使用后以常温清水洗净，置于干燥通风处晾干；重复使用前请确认毛巾洁净、干燥。",
  storage:
    "使用后以常温清水洗净，置于干燥通风处晾干，保持洁净。其他保存要求以包装标示为准。",
  warning:
    "请按包装标示使用；使用后及时以常温清水洗净，并置于干燥通风处晾干。佩戴或使用过程中如有不适，请停止使用。",
  suitableFor:
    "需要冷敷或热敷面部护理、可使用挂耳敷脸毛巾的人群；使用前请确认个人舒适度。",
  notSuitableFor:
    "官方资料未标注特定不适宜人群；佩戴时如有不适，请停止使用。其他禁忌及适用范围以包装标示为准。",
  skus: [
    {
      id: "amway-product-42010-single",
      name: "雅姿敷脸毛巾[冷热双用]",
      subtitle: "25×25cm · 双层结构 · 挂耳设计",
      priceCny: 28,
      netContentText: "1件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42010",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

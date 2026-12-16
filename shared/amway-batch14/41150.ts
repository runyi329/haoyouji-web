import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41150_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41150";

export const amwayProduct41150: AmwayProduct = {
  key: "amway-product-41150",
  skuCode: "41150",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "肝脏健康",
  name: "纽崔莱奶蓟草片",
  shortName: "奶蓟草片",
  subtitle: "双植物配方，片剂补充",
  description:
    "以奶蓟草提取物和蒲公英根提取物组成双植物配方，搭配B族维生素，每片561.18mg。每瓶60片，总净含量33.67g，每次1片、每日2次，用餐时请与水一起服用；本品为普通食品，不是药品。",
  priceCny: 289,
  officialPriceCny: 289,
  salesText: "已售 13748",
  collectionCount: 5289,
  badges: ["奶蓟草", "蒲公英根", "B族维生素"],
  galleryMode: "poster",
  theme: {
    forest: "#46375d",
    forestDeep: "#302342",
    green: "#765c88",
    greenSoft: "#eee8f4",
    heroBg: "#f8f6fc",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41150_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41150_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41150_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41150_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "奶蓟草与蒲公英根，搭配B族维生素",
    description: "从两种植物提取物到每日片剂用量，产品信息以官方包装与详情资料为准。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "奶蓟草提取物",
      description: "奶蓟草提取物经标准化处理，官方详情图说明其含有稳定数量的水飞蓟素。",
    },
    {
      icon: "flask",
      title: "蒲公英根提取物",
      description: "配方中加入蒲公英根提取物，与奶蓟草提取物组成双植物组合。",
    },
    {
      icon: "package",
      title: "随餐片剂，用量明确",
      description: "每片561.18mg，瓶装60片；官方建议每次1片，每日2次，用餐时与水一起服用。",
    },
  ],
  story: {
    kicker: "DAILY NUTRITION",
    title: "把每日营养补充，放进用餐时光",
    description: "用餐时取1片，配一杯水，按官方建议完成每日2次食用。",
    note: "奶蓟草与蒲公英根双植物配方搭配B族维生素，以瓶装片剂呈现；具体用量与成分以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "每片成分与食用用量",
    unit: "每片含量",
    note: "规格与成分来自官方详情长图中文电子标签；本品为普通食品，具体信息以包装标示为准。",
    items: [
      { label: "奶蓟草提取物", value: "标准化提取", note: "详情图说明含有稳定数量的水飞蓟素" },
      { label: "水飞蓟素", value: "65mg", note: "中文电子标签标示的每片含量" },
      { label: "蒲公英根提取物", value: "已添加", note: "与奶蓟草提取物组成双植物组合" },
      { label: "维生素B1 / B2", value: "0.2mg / 0.23mg", note: "每片含量" },
      { label: "维生素B12", value: "0.8μg", note: "每片含量" },
      { label: "每日用量", value: "2片", note: "每次1片，每日2次，用餐时与水一起服用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "这是安利海外购的普通食品，下单前请确认用量、保存方法与食用注意事项。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A SIMPLE DAILY ROUTINE",
    title: "把每日营养补充，放进用餐时光。",
    description: "按标示用量食用，留意身体反应；食品补充不能代替药物或日常饮食。",
  },
  specs: [
    { label: "商品编号", value: "41150" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱奶蓟草片" },
    { label: "净含量", value: "60片（33.67g）" },
    { label: "产品类型", value: "普通食品（片剂）" },
    {
      label: "主要成分",
      value: "奶蓟草提取物、蒲公英根提取物、烟酰胺、D-泛酸钙、维生素B1/B2/B12相关混合物；完整配料以包装标示为准",
    },
    {
      label: "每片成分",
      value: "水飞蓟素65mg；维生素B1 0.2mg、B2 0.23mg、B12 0.8μg、烟酸2.57mgNE、泛酸1.25mg",
    },
    { label: "每片重量", value: "561.18mg" },
    { label: "食用方法", value: "每次1片，每日2次，用餐时请与水一起服用" },
    { label: "保存方法", value: "拧紧盖子，置于干燥、阴凉处保管" },
    { label: "保质期", value: "见产品底部单独注明日期" },
    { label: "产地", value: "美国" },
    { label: "官方定价", value: "¥289.00" },
  ],
  usage: "每次1片，每日2次，用餐时请与水一起服用。",
  storage: "请拧紧盖子并置于干燥、阴凉处保管；请置于儿童无法触及的地方。",
  warning: "本品为普通食品，不是药品，不能预防或治疗疾病，不能代替药物或特殊医学用途配方食品。儿童、孕妇及哺乳期人群请勿服用。出现异常反应时，请中断食用并咨询专业人士；出现过敏反应时请停止食用，出现腹泻、胃痛、腹部膨胀等不适时请注意食用。",
  suitableFor: "希望以片剂形式补充奶蓟草提取物、蒲公英根提取物及B族维生素的成年人。",
  notSuitableFor: "儿童、孕妇及哺乳期人群请勿服用。对本品成分过敏者不宜食用；出现腹泻、胃痛、腹部膨胀等不适时请注意食用。",
  skus: [
    {
      id: "amway-product-41150-60",
      name: "60片（33.67g）",
      subtitle: "奶蓟草 + 蒲公英根 · B族维生素",
      priceCny: 289,
      netContentText: "60片（33.67g）",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41150",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

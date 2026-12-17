import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42008_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42008";

export const amwayProduct42008: AmwayProduct = {
  key: "amway-product-42008",
  skuCode: "42008",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "工具",
  name: "雅姿可拉伸湿敷化妆棉",
  shortName: "雅姿可拉伸湿敷化妆棉",
  subtitle: "透气锁水，柔软轻薄",
  description:
    "采用100%莱赛尔纤维，单片规格为10 × 12cm；包装内含120片开孔款与120片不开孔款。可用于精华或水的湿敷，开孔款适合口鼻周围，不开孔款可用于额头、脖子等部位。",
  priceCny: 38,
  officialPriceCny: 38,
  salesText: "已售 131",
  collectionCount: 150,
  badges: ["100%莱赛尔纤维", "透气锁水", "柔软轻薄"],
  galleryMode: "poster",
  theme: {
    forest: "#356c86",
    forestDeep: "#244e65",
    green: "#4b92b7",
    greenSoft: "#e8f3f9",
    heroBg: "#f4faff",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42008_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_42008_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42008_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42008_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "让湿敷，贴合成日常尺寸",
    description:
      "100%莱赛尔纤维配合可拉伸设计，以开孔与不开孔两种棉片搭配，为精华或水的日常湿敷提供选择。",
  },
  highlights: [
    {
      icon: "package",
      title: "100%莱赛尔纤维",
      description:
        "官方参数标示为100%莱赛尔纤维；纤维柔软，棉片轻薄。",
    },
    {
      icon: "sparkles",
      title: "轻轻拉伸，贴合脸部",
      description:
        "官方图示展示可拉伸设计，浸湿后可轻轻拉扯到适合脸部的尺寸。",
    },
    {
      icon: "droplets",
      title: "开孔与不开孔搭配",
      description:
        "每盒含120片开孔款和120片不开孔款；开孔款适合口鼻周围，不开孔款可用于额头、脖子等部位。",
    },
  ],
  story: {
    kicker: "DAILY WET COMPRESS",
    title: "浸湿、拉伸，开始一段湿敷时光",
    description:
      "把日常使用的精华或水沁入棉片，轻轻拉伸后敷在脸部；按部位选择开孔或不开孔款，让准备湿敷的步骤更具体。",
    note: "官方图示建议日常以3片完成全脸湿敷，也可增加1片不开孔棉片敷脖子。棉片建议单次使用，吸满精华后不要过度拉扯，避免纤维断裂。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "材质、规格与用法",
    unit: "120片开孔 + 120片不开孔",
    note: "材质、尺寸和用法整理自官方产品参数及详情图；单片尺寸为手工测量，存在少许误差，其他参数以包装标示为准。",
    items: [
      {
        label: "产品材质",
        value: "100%莱赛尔纤维",
        note: "官方产品参数标示，纤维具体组成以包装标示为准",
      },
      {
        label: "单片尺寸",
        value: "10 × 12cm",
        note: "官方标注为手工测量，存在少许误差",
      },
      {
        label: "开孔款",
        value: "120片",
        note: "官方图示建议用于嘴巴、鼻子周围",
      },
      {
        label: "不开孔款",
        value: "120片",
        note: "官方图示建议用于额头、脖子等部位",
      },
      {
        label: "日常用量",
        value: "3片完成全脸湿敷",
        note: "可增加1片不开孔棉片用于脖子",
      },
      {
        label: "使用注意",
        value: "建议单次使用",
        note: "吸满精华后勿过度拉扯，避免纤维断裂",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "确认棉片规格、搭配护肤品的用法与卫生边界，再进行日常湿敷。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A LIGHT DAILY STEP",
    title: "把湿敷准备，做得更从容。",
    description:
      "按脸部尺寸轻轻拉伸，按敷用部位选择棉片，为日常精华或水的湿敷留一点轻盈与从容。",
  },
  specs: [
    { label: "商品编号", value: "42008" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿可拉伸湿敷化妆棉" },
    {
      label: "净含量",
      value: "每片10 × 12cm；120片开孔 + 120片不开孔",
    },
    { label: "产品类型", value: "湿敷化妆棉" },
    { label: "产品材质", value: "100%莱赛尔纤维" },
    {
      label: "产品规格",
      value: "10 × 12cm（手工测量，存在少许误差）",
    },
    { label: "开孔款数量", value: "120片" },
    { label: "不开孔款数量", value: "120片" },
    {
      label: "使用方法",
      value: "用精华或水沁湿棉片，轻轻拉伸至适合脸部的尺寸，日常取3片完成全脸湿敷；开孔款用于口鼻周围，不开孔款可用于额头、脖子等部位",
    },
    {
      label: "保存方法",
      value: "使用后盖好盒盖；具体保存方法及保存期限以包装标示为准",
    },
    { label: "包装说明", value: "新旧包装随机发货，品质如一" },
    { label: "官方定价", value: "¥38.00" },
  ],
  usage:
    "参考官方图示，以精华或水沁湿湿敷棉，轻轻拉扯到适合脸部的尺寸；日常可取3片完成全脸湿敷，也可增加1片不开孔棉片敷脖子。开孔款建议用于嘴巴、鼻子周围，不开孔款建议用于额头、脖子等部位。",
  storage:
    "使用后请盖好盒盖；具体保存方法及保存期限以包装标示为准。",
  warning:
    "建议单次使用，吸满精华后请勿过度拉扯，避免纤维断裂。使用精华或水后如出现不适，请停止使用；具体适用条件及注意事项以包装标示为准。",
  suitableFor:
    "需要配合精华或水进行面部及肌肤湿敷的用户；使用前请确认所搭配护肤品的用法及适用条件。",
  notSuitableFor:
    "对本品纤维材料或所搭配护肤品存在不适者请停止使用；具体不适用条件以包装标示为准。",
  skus: [
    {
      id: "amway-product-42008-main",
      name: "每片10 × 12cm · 120片开孔 + 120片不开孔",
      subtitle: "100%莱赛尔纤维 · 可拉伸湿敷棉",
      priceCny: 38,
      netContentText: "每片10 × 12cm；120片开孔 + 120片不开孔",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42008",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41510_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41510";

export const amwayCushion41510: AmwayProduct = {
  key: "amway-cushion-41510",
  skuCode: "41510",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面部彩妆",
  name: "雅姿养肤精华气垫粉底液",
  shortName: "养肤精华气垫",
  subtitle: "精华入妆，一拍年轻透亮",
  description:
    "把透明质酸钠、烟酰胺、水飞蓟提取物与菜蓟叶提取物四重精粹融入粉底，上妆的同时兼顾保湿与光泽。N21 粉贝色专为亚洲肤色研制，配合 SPF50+/PA++++ 防晒，粉扑轻拍即可铺开自然的缎光妆效。",
  priceCny: 375,
  officialPriceCny: 375,
  salesText: "已售 1,290",
  collectionCount: 1077,
  badges: ["4重精粹", "SPF50+/PA++++", "N21粉贝色"],
  galleryMode: "poster",
  theme: {
    forest: "#5b3a2a",
    forestDeep: "#3c2418",
    green: "#c08a63",
    greenSoft: "#f6e4d7",
    heroBg: "#fdf7f1",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41510_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_41510_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41510_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41510_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "精华入妆，一拍透亮",
    description:
      "四重精粹、缎光妆效与 SPF50+ 防晒，收进一只随身气垫。",
  },
  highlights: [
    {
      icon: "flask",
      title: "4 重养肤精粹",
      description:
        "透明质酸钠帮助保湿，烟酰胺提升光泽，搭配水飞蓟提取物与菜蓟叶提取物，上妆的同时养护肌肤。",
    },
    {
      icon: "sparkles",
      title: "RADIANT GLOW 科技",
      description:
        "官方资料称以高折光率油珠与成膜技术打造莹亮缎光肌；持妆表现因人而异，以实际使用为准。",
    },
    {
      icon: "shield",
      title: "SPF50+/PA++++",
      description:
        "气垫自带 SPF50+/PA++++ 防晒，出门前一拍兼顾底妆与防晒；防晒指数以包装标示为准。",
    },
  ],
  story: {
    kicker: "A TAP OF GLOW",
    title: "一拍，把精华拍进底妆",
    description:
      "用粉扑在网纱上轻点取粉，先在翻盖上拍匀，再以垂直轻拍的方式上妆。少量多次层层叠加，让粉底自然覆盖全脸。",
    note: "雅姿把养肤精华的思路放进气垫：四重精粹兼顾保湿与光泽，RADIANT GLOW 科技打造莹亮缎光肌，并配有 SPF50+/PA++++ 防晒。15g×2 双芯装，色号为 N21 粉贝色。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "色号、防晒与核心成分",
    unit: "关键信息",
    note: "信息整理自官方详情长图与包装标示；成分含量与包装版本以实物标示为准。",
    items: [
      { label: "色号", value: "N21 粉贝色", note: "专为亚洲肤色研制" },
      { label: "防晒指数", value: "SPF50+/PA++++", note: "气垫自带防晒" },
      {
        label: "净含量",
        value: "30g（15g×2）",
        note: "15g×2 双芯装，含专用粉盒",
      },
      {
        label: "四重精粹",
        value: "透明质酸钠、烟酰胺",
        note: "另含水飞蓟提取物、菜蓟叶提取物",
      },
      { label: "妆效", value: "莹亮缎光", note: "官方称莹亮无瑕缎光肌" },
      { label: "产地", value: "韩国", note: "包装标示原产国" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "色号、上妆手法、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A TAP OF GLOW",
    title: "一拍，就有好气色。",
    description: "把养肤精华与防晒一起放进随身粉盒，出门前轻拍两下就好。",
  },
  specs: [
    { label: "商品编号", value: "41510" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿养肤精华气垫粉底液" },
    { label: "净含量", value: "30g（15g×2）" },
    { label: "产品类型", value: "气垫粉底液（化妆品）" },
    { label: "色号", value: "N21 粉贝色（专为亚洲肤色研制）" },
    { label: "防晒指数", value: "SPF50+/PA++++" },
    {
      label: "主要成分",
      value:
        "水、二氧化钛、氧化锌、烟酰胺、透明质酸钠、水飞蓟提取物、菜蓟叶提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "将粉扑轻轻按压在网纱上，沾取适量粉底液，均匀轻拍于面部肌肤",
    },
    {
      label: "保存方法",
      value: "建议在干燥、清洁、阴凉、通风的地方储存，避免高温和潮湿",
    },
    { label: "产地", value: "韩国" },
    { label: "官方定价", value: "¥375.00" },
  ],
  usage:
    "用粉扑轻点网纱取粉，先在翻盖上拍匀，再以垂直轻拍的方式上妆；可少量多次层层叠加，直至粉底自然覆盖全脸。",
  storage:
    "建议在干燥、清洁、阴凉、通风的地方储存，避免高温和潮湿。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "官方资料称适合各种肤质人群，油皮、干皮与混合肌均可使用；希望底妆同时兼顾保湿、光泽与日常防晒的人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；使用中如有不适，请暂停使用。",
  skus: [
    {
      id: "amway-cushion-41510-n21",
      name: "N21 粉贝色 15g×2",
      subtitle: "精华入妆 · SPF50+/PA++++",
      priceCny: 375,
      netContentText: "30g（15g×2）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41510",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

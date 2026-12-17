import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41365_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41365";

export const amwayProduct41365: AmwayProduct = {
  key: "amway-product-41365",
  skuCode: "41365",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精油",
  name: "ARTISTRY乳香精油15mL",
  shortName: "Artistry乳香精油15",
  subtitle: "温暖木质香，自在芬芳",
  description:
    "甄选索马里乳香树脂，采用传统蒸馏工艺萃取，呈现温暖空灵的木质香调。经正确稀释后，可用于面部与身体护理，也可按官方建议搭配无味香薰片或香薰机使用。",
  priceCny: 758,
  officialPriceCny: 758,
  salesText: "已售 208",
  collectionCount: 384,
  badges: ["COSMOS有机", "单方精油", "索马里乳香"],
  galleryMode: "poster",
  theme: {
    forest: "#5c3c20",
    forestDeep: "#382514",
    green: "#b77835",
    greenSoft: "#f3e8d4",
    heroBg: "#fff8ea",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_41365_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41365_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41365_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41365_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ABOUT FRANKINCENSE",
    title: "单方乳香精油",
    description:
      "从索马里乳香树脂到温暖空灵的木质香，为日常护理与香氛使用提供不同选择。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "索马里乳香树脂",
      description:
        "官方资料显示选用索马里乳香，以树脂部位经蒸馏法萃取，呈现温暖空灵的木质香调。",
    },
    {
      icon: "flask",
      title: "COSMOS有机标示",
      description:
        "官方详情图标示产品通过欧盟ECOCERT的COSMOS有机认证，具体认证信息以实际包装标示为准。",
    },
    {
      icon: "droplets",
      title: "正确稀释，多种用法",
      description:
        "面部与身体护理需与基础护理油正确稀释后使用，也可按官方建议用于香薰片或香薰机。",
    },
  ],
  story: {
    kicker: "WOODY AROMA",
    title: "温暖木质香，融入日常时光",
    description:
      "乳香树脂的纹理与琥珀色瓶身，搭配温暖空灵的木质香调，为日常护理与香氛场景带来柔和的层次感。",
    note: "甄选索马里乳香树脂，以传统蒸馏工艺萃取。按照官方建议正确稀释后，可搭配基础护理油使用，也可用于香薰片或香薰机。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "精油身份卡",
    unit: "官方资料",
    note: "原产地、香调与萃取信息整理自官方详情长图；成分数据以图示检测结果及实际包装标示为准。",
    items: [
      { label: "原产地", value: "索马里", note: "官方精油身份卡标示" },
      { label: "萃取方式", value: "蒸馏法", note: "萃取部位为树脂" },
      { label: "香调", value: "温暖空灵木质香", note: "香味描述整理自官方精油身份卡" },
      {
        label: "指纹图谱主要成分",
        value: "33种",
        note: "数据整理自官方SGS检测分析图示",
      },
      {
        label: "有机标示",
        value: "100%有机",
        note: "官方详情图标示；具体认证信息以包装标示为准",
      },
      {
        label: "调配使用期限",
        value: "建议3个月内用完",
        note: "指单独调配好的精油；原装产品的限期使用日期以包装标示为准",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本商品为安利海外购单方精油，使用前请确认稀释方式、使用场景及注意事项。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "A WOODY AROMA",
    title: "悦享日间，自在安宁。",
    description:
      "温暖木质香，搭配正确的稀释与使用方式，为日常护理和香氛使用留一段从容时光。",
  },
  specs: [
    { label: "商品编号", value: "41365" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "ARTISTRY乳香精油15mL" },
    { label: "净含量", value: "15ml" },
    { label: "产品类型", value: "单方精油（海外购）" },
    {
      label: "使用方法",
      value: "面部与身体护理需与基础护理油正确稀释后使用，也可按官方建议用于香薰片或香薰机",
    },
    { label: "保存方法", value: "阴凉处、避光保存；原装产品限期使用日期以包装标示为准" },
    { label: "官方定价", value: "¥758.00" },
    { label: "英文名", value: "Frankincense（FRANKINCENSE ESSENTIAL OIL）" },
    { label: "拉丁学名", value: "Boswellia Carterii" },
    { label: "原产地", value: "索马里" },
    { label: "植物来源", value: "橄榄科乳香属；萃取部位为树脂" },
    { label: "萃取方式", value: "传统蒸馏法" },
    { label: "香调", value: "温暖空灵木质香" },
    { label: "有机认证标示", value: "ECOCERT COSMOS ORGANIC（以包装标示为准）" },
  ],
  usage:
    "首次使用前先进行皮肤测试：按官方方法与基础护理油调配稀释，用棉花棒小范围涂抹于手腕、耳后或手臂内侧，至少24小时后没有过敏现象才可使用。面部护理可按官方建议取1–2滴与10ml基础护理油混合，面部使用建议浓度不超过1%；身体护理可按建议取6–10滴与10ml基础护理油混合后按摩，身体使用建议浓度为3%–5%。随身香薰可将1–2滴精油滴至无味香薰片，拧上封盖，佩戴于领口、袖口或口罩上，香薰片建议每周更换一片。柔雾扩香可按官方建议，每200ml纯净水加入4–6滴精油后启动香薰机，结合设备说明书操作；单次使用时长不可超过2小时，每日不可超过2次。",
  storage:
    "精油需储存于阴凉处、避光的环境；单独调配好的精油建议3个月内使用完毕。原装产品的生产批号及限期使用日期以包装标示为准。",
  warning:
    "本品不可内服，单方精油不可直接涂抹于皮肤；避免接触眼部四周。孕妇、6岁以下婴幼儿，以及高血压、肾病、癫痫、皮肤破损者勿用。香薰片勿高浓度或长时间使用同一种单方精油，扩香时请遵守官方建议的使用时长与频次。精油不是药品，不可代替药品使用。如有不适，请立即停止使用。如不慎入口，请勿自行灌水或其他物质催吐，建议就近及时就医处理。",
  suitableFor:
    "希望在日常护理或香氛场景中使用乳香精油的成年人；使用前请按官方方法稀释，并完成皮肤测试。",
  notSuitableFor:
    "孕妇、6岁以下婴幼儿，以及高血压、肾病、癫痫、皮肤破损者勿用。",
  skus: [
    {
      id: "amway-product-41365-15ml",
      name: "15ml 正装",
      subtitle: "单方乳香精油 · 温暖木质香",
      priceCny: 758,
      netContentText: "15ml",
      unitLabel: "套",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41365",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH16_PREVIEW_AUTHORIZATION_NOTE,
  },
};

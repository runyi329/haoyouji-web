import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41546_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41546";

export const amwayProduct41546: AmwayProduct = {
  key: "amway-product-41546",
  skuCode: "41546",
  status: "preview",
  brand: "丝婷",
  brandEn: "satinique",
  category: "秀发护理",
  name: "丝婷柔顺保湿洗发露280ml",
  shortName: "柔顺保湿洗发露 280ml",
  subtitle: "水光瓶配方，给发丝水润与光泽",
  description:
    "丝婷水光瓶系列柔顺保湿洗发露，280ml一瓶。详情图介绍发丝焕芯科技，并搭配植物蛋白、植萃复配玻尿酸与纽崔莱同源甜杏仁油，面向发丝干、脆、暗及毛糙的日常洗发护理需求。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "官网参考已售 6,605",
  collectionCount: 0,
  badges: ["280ml 单瓶", "植萃复配玻尿酸", "纽崔莱同源甜杏仁油"],
  galleryMode: "product",
  theme: {
    forest: "#79515e",
    forestDeep: "#523845",
    green: "#b7828e",
    greenSoft: "#f3e6e8",
    heroBg: "#faf4f3",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41546_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41546_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41546_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "水光瓶配方",
    title: "发丝护理，加入三类关键成分",
    description:
      "植物蛋白、植萃复配玻尿酸与甜杏仁油，构成产品详情图介绍的护理配方。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "发丝焕芯科技＋植物蛋白",
      description:
        "详情图介绍升级发丝焕芯科技，并特别添加植物蛋白，围绕发丝表层护理进行说明。",
    },
    {
      icon: "droplets",
      title: "植萃复配玻尿酸",
      description:
        "大分子玻尿酸与天然植萃搭配，官方图示将天然植萃指为葵花籽复合精萃，用于日常保湿护理说明。",
    },
    {
      icon: "heart",
      title: "纽崔莱同源甜杏仁油",
      description:
        "加入甜杏仁油，为洗发护理配方提供油润滋养；具体成分与用量以包装标示为准。",
    },
  ],
  story: {
    kicker: "丝婷水光瓶",
    title: "把水润与光泽，放进日常洗发",
    description:
      "280ml一瓶，从日常洗发开始，为发丝提供柔顺与保湿护理，针对干、脆、暗及毛糙问题介绍配方。",
    note:
      "丝婷柔顺保湿洗发露280ml以发丝焕芯科技、植物蛋白、植萃复配玻尿酸和甜杏仁油为核心成分介绍。完整配料、使用步骤与保存条件请核对实物包装。",
    captionLabel: "官方产品资料",
    captionNote:
      "以下图文整理自安利云购官方商品页；包装为丝婷水光瓶系列柔顺保湿洗发露，规格280ml。",
  },
  facts: {
    kicker: "关键配方",
    title: "280ml 洗发露的护理成分",
    unit: "产品详情图标示",
    note:
      "本品为洗发护理用品，不适用营养表；完整配料及排序、成分含量以包装标示为准。",
    items: [
      {
        label: "发丝焕芯科技",
        value: "发丝修护护理",
        note: "官方详情图介绍升级发丝焕芯科技。",
      },
      {
        label: "植物蛋白",
        value: "特别添加",
        note: "官方详情图介绍其用于发丝表层护理。",
      },
      {
        label: "植萃复配玻尿酸",
        value: "玻尿酸＋天然植萃",
        note: "图示指大分子玻尿酸与葵花籽复合精萃搭配。",
      },
      {
        label: "甜杏仁油",
        value: "纽崔莱同源",
        note: "官方详情图介绍其油润滋养作用。",
      },
      {
        label: "净含量",
        value: "280ml",
        note: "单瓶柔顺保湿洗发露；护发素不属于本SKU的随附组成。",
      },
    ],
  },
  notice: {
    kicker: "使用与保存",
    title: "使用前，先看包装说明",
    description:
      "本商品仅为洗发露280ml；使用、保存和不适宜人群以实物包装标示为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "日常洗发护理",
    title: "让发丝，在每次洗发后更柔顺。",
    description:
      "丝婷柔顺保湿洗发露280ml，把植物蛋白、植萃复配玻尿酸与甜杏仁油融入日常洗发护理。",
  },
  usage: "按包装标示的用量和方法用于洗发护理；具体使用步骤以实物标签为准。",
  storage:
    "使用后盖紧瓶盖，置于阴凉干燥处，避免阳光直射；具体保存条件以包装标示为准。",
  warning:
    "本品为日常洗发护理用品。使用前请核对包装标示；成分过敏及其他使用限制请按实物标签确认。如出现不适，请停止使用并咨询医生。",
  suitableFor:
    "有日常洗发护理需求，关注发丝干、脆、暗及毛糙问题的人群；具体适用人群以包装标示为准。",
  notSuitableFor:
    "包装背标小字未能清晰辨认，儿童、成分过敏等具体限制请核对实物标示。",
  specs: [
    { label: "商品编号", value: "41546" },
    { label: "品牌", value: "丝婷 satinique" },
    { label: "产品名称", value: "丝婷柔顺保湿洗发露280ml" },
    { label: "净含量", value: "280ml" },
    { label: "产品类型", value: "洗发露；具体包装标示类别以实物为准" },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2024201912",
    },
    {
      label: "特色成分",
      value:
        "植物蛋白、植萃复配玻尿酸、纽崔莱同源甜杏仁油；完整配料与排序以包装标示为准",
    },
    {
      label: "使用说明",
      value: "按包装标示的用量和方法用于洗发护理；具体步骤以实物标签为准",
    },
    {
      label: "保存方法",
      value: "使用后盖紧瓶盖，阴凉干燥处保存，避免阳光直射；具体条件以包装标示为准",
    },
    {
      label: "适用人群",
      value: "以包装标示为准；详情图面向干、脆、暗及毛糙发丝的日常护理需求",
    },
    {
      label: "不适宜人群",
      value: "以包装标示为准；包装背标小字未能清晰核验，具体限制请核对实物",
    },
    { label: "官方定价", value: "¥75.00" },
  ],
  skus: [
    {
      id: "amway-product-41546-280ml",
      name: "丝婷柔顺保湿洗发露 280ml",
      subtitle: "丝婷水光瓶 · 柔顺保湿洗发露",
      priceCny: 75,
      netContentText: "280ml",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41546",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

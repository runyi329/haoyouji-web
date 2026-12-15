import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41366_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41366";

export const amwayProduct41366: AmwayProduct = {
  key: "amway-product-41366",
  skuCode: "41366",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精油",
  name: "Artistry薰衣草精油15mL",
  shortName: "薰衣草精油",
  subtitle: "舒享甜梦，惬意悠然",
  description:
    "选用保加利亚真实薰衣草（Lavandula angustifolia）花朵，以传统蒸馏工艺萃取的单方精油，包装标示通过欧盟 ECOCERT 有机认证。15mL 深琥珀色玻璃瓶，可用于睡前护理的调配、枕边香、香薰机扩香与泡浴，香气温暖甜美。",
  priceCny: 318,
  officialPriceCny: 318,
  salesText: "已售 579",
  collectionCount: 518,
  badges: ["单方精油", "保加利亚", "有机认证"],
  galleryMode: "poster",
  theme: {
    forest: "#4a3570",
    forestDeep: "#2d1f4a",
    green: "#8a6fb3",
    greenSoft: "#efe9f7",
    heroBg: "#f7f4fb",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41366_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_41366_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41366_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41366_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一瓶单方精油，照顾夜晚",
    description:
      "从保加利亚薰衣草到传统蒸馏，再落到枕边、香薰机与浴缸的几种用法里。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "保加利亚真实薰衣草",
      description:
        "选用保加利亚产区的真实薰衣草品种，当地山谷气候、400–500 米海拔；官方说明约 60kg 薰衣草鲜花仅能萃取 1kg 精油。",
    },
    {
      icon: "shield",
      title: "三重实力认证",
      description:
        "官方资料标示第三方实验室认证、SGS 指纹图谱认证（23 种主要活性成分）与欧盟 ECOCERT 有机认证（COSMOS ORGANIC）。",
    },
    {
      icon: "flask",
      title: "传统蒸馏，滴滴精粹",
      description:
        "以传统蒸馏工艺从花朵中萃取，官方说明自然工艺萃取、无添加、无防腐；深琥珀色玻璃瓶，便于避光存放。",
    },
  ],
  story: {
    kicker: "LAVENDER AT NIGHT",
    title: "把夜晚，交给一缕薰衣草香",
    description:
      "睡前在掌心滴上一两滴，搓热后放在枕边；或者让香薰机把香气慢慢散开，把灯调暗一点，呼吸也跟着慢下来。",
    note: "这是雅姿精油系列的海外购单品：保加利亚真实薰衣草、传统蒸馏萃取，一瓶 15mL 可以调配面部与身体护理油，也能做枕边香、香薰扩香和泡浴。单方精油浓度高，记得先稀释、先做皮肤测试。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PROFILE",
    title: "精油档案",
    unit: "关键信息",
    note: "信息整理自官方详情长图与包装标示；测试数据来自官方注释，实际感受因人而异。",
    items: [
      {
        label: "净含量",
        value: "15mL",
        note: "深琥珀色玻璃瓶，配黑色瓶盖与紫色纸盒",
      },
      {
        label: "拉丁学名",
        value: "Lavandula angustifolia",
        note: "唇形科薰衣草属，真实薰衣草",
      },
      {
        label: "产地",
        value: "保加利亚",
        note: "山谷气候、400–500 米海拔的薰衣草产区",
      },
      {
        label: "萃取",
        value: "花朵 · 蒸馏法",
        note: "约 60kg 薰衣草鲜花萃取 1kg 精油",
      },
      {
        label: "香味",
        value: "温暖甜美草本香",
        note: "相较醒目薰衣草，气味更细腻甜美",
      },
      {
        label: "官方测试",
        value: "困意指数 +25.45%",
        note: "30 名 36–55 岁受试者嗅吸 5 分钟后的仪器测试结果，实际效果因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "稀释比例、使用方式、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A QUIETER NIGHT",
    title: "今晚，留一点香气给自己。",
    description: "一两滴，放在枕边或扩香机里；灯暗下来，夜晚就慢了一点。",
  },
  specs: [
    { label: "商品编号", value: "41366" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "Artistry薰衣草精油15mL" },
    { label: "净含量", value: "15mL" },
    { label: "产品类型", value: "单方精油（芳香护理用，海外购商品）" },
    { label: "英文名称", value: "Lavender Organic Essential Oil" },
    { label: "拉丁学名", value: "Lavandula angustifolia" },
    { label: "产地", value: "保加利亚" },
    { label: "萃取部位与方式", value: "花朵；蒸馏法" },
    { label: "香味", value: "温暖甜美草本香" },
    {
      label: "使用方法",
      value:
        "与基础护理油稀释后用于面部、身体；或滴于手帕置于枕边、加入香薰机扩香、稀释后泡浴（比例见用法说明）",
    },
    {
      label: "保存方法",
      value: "储存在阴凉、避光的环境中，避免高温和阳光直射",
    },
    {
      label: "注意事项",
      value:
        "单方精油浓度高，不可直接涂抹皮肤、不可内服；孕妇、6 岁以下婴幼儿、高血压、肾病、癫痫及皮肤破损者勿用",
    },
    { label: "官方定价", value: "¥318.00" },
  ],
  usage:
    "睡前护理：面部取 1–2 滴与 10mL 基础护理油混合后涂抹，建议浓度不超过 1%；身体取 6–10 滴与 10mL 基础护理油混合按摩，建议浓度 3%–5%。安睡枕：将 1–2 滴滴于手掌后放在枕边，手帕建议每周更换一次。甜梦香薰：每 100mL 纯净水加入 2–3 滴，启动香薰机。泡浴：先用牛奶或浴油稀释 6–8 滴，再滴入浴缸搅匀。首次使用前请先做皮肤测试。",
  storage:
    "储存在阴凉、避光的环境中，避免高温和阳光直射；调配好的精油建议 3 个月内使用完毕。",
  warning:
    "本品不可内服，精油不可直接涂抹皮肤，需稀释后使用；避免接触眼部四周。孕妇、婴幼儿（6 岁以下）、高血压、肾病、癫痫及皮肤破损者勿用。首次使用前先做皮肤测试，至少 24 小时无过敏现象再使用；如不慎入口，请勿自行灌水或催吐，建议就近及时就医；如有不适，请立即停止使用。精油不是药品，不可代替药品使用。",
  suitableFor:
    "希望用薰衣草香气做睡前放松、枕边香或香薰扩香，以及有面部、身体精油调配护理需求的成年人。",
  notSuitableFor:
    "孕妇、婴幼儿（6 岁以下）、高血压、肾病、癫痫及皮肤破损者勿用；对本品成分过敏者禁用。",
  skus: [
    {
      id: "amway-product-41366-15ml",
      name: "15mL 正装",
      subtitle: "保加利亚真实薰衣草 · 单方精油",
      priceCny: 318,
      netContentText: "15mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41366",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

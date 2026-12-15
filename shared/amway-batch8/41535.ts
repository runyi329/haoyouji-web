import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41535_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41535";

export const amwayProduct41535: AmwayProduct = {
  key: "amway-product-41535",
  skuCode: "41535",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿三维御时丝绒凝珠面霜",
  shortName: "丝绒凝珠面霜",
  subtitle: "面颈同养，5大支撑蛋白",
  description:
    "以 5 大支撑蛋白与抗氧、抗糖、抗应激三组成分为核心，霜体中藏着细小的红色抗氧凝珠，触肤即融、绵密奢润。每日早晚取适量，在面部与颈部以向上提抹的方式抹匀，适合有紧致与淡纹需求的日常抗老护理。",
  priceCny: 1500,
  officialPriceCny: 1500,
  salesText: "已售 1,376",
  collectionCount: 402,
  badges: ["5大支撑蛋白", "面颈同养", "丝绒凝珠"],
  galleryMode: "poster",
  theme: {
    forest: "#7a4a44",
    forestDeep: "#452624",
    green: "#c88f7c",
    greenSoft: "#f7e5de",
    heroBg: "#fff8f5",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41535_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41535_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41535_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41535_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "5 大支撑蛋白，面与颈一起照顾",
    description:
      "把紧致与抗氧、抗糖、抗应激放在同一罐霜里，护肤最后一步，从面部延伸到颈部。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "5 大支撑蛋白",
      description:
        "官方以修、紧、弹三层护理对应表皮层、连接层与肌底层，分别搭配封闭蛋白-1、闭锁小带蛋白-1、IV型胶原蛋白、波形蛋白与弹性蛋白。",
    },
    {
      icon: "leaf",
      title: "三抗配方",
      description:
        "抗氧用抗氧凝珠与丝瓜根提取物，抗糖用丹参叶与烟酰胺组合、盐生杜氏藻提取物，抗应激用红没药醇与姜根提取物。",
    },
    {
      icon: "heart",
      title: "面颈同养",
      description:
        "官方称其为雅姿首款面颈同养丝绒面霜；每日早晚取适量，在面部与颈部以向上提抹的方式轻柔抹匀至吸收。",
    },
  ],
  story: {
    kicker: "VELVET TEXTURE",
    title: "一罐丝绒，照顾面与颈",
    description:
      "霜体乳白绵密，细小的红色凝珠藏在其中，取用时触肤即融。每日早晚，从面颊到下颌，再向上带到颈部，把护肤最后一步做得从容一些。",
    note: "面霜在护肤流程里负责封存前面的养分；官方建议搭配同系列微晶水与时光胶囊，按水、精华、面霜的顺序使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分与用法整理自官方详情页；具体配方与包装版本以实物标示为准。",
    items: [
      {
        label: "紧塑体系",
        value: "5 大支撑蛋白",
        note: "对应表皮层、连接层、肌底层的修、紧、弹三层护理",
      },
      {
        label: "抗氧",
        value: "双重抗氧菁萃",
        note: "抗氧凝珠以微纤维包裹，搭配丝瓜根提取物",
      },
      {
        label: "抗糖",
        value: "丹参叶 + 烟酰胺",
        note: "搭配盐生杜氏藻提取物，官方称粉红微藻菁萃",
      },
      {
        label: "抗应激",
        value: "红没药醇 + 姜根提取物",
        note: "官方称可修护肌肤、强韧肌底",
      },
      {
        label: "质地",
        value: "丝绒凝珠配方",
        note: "触肤即融，绵密奢润",
      },
      {
        label: "净含量",
        value: "50g",
        note: "罐装，每日早晚使用",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、肤质适配与保存方式，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "LAST STEP, EVERY DAY",
    title: "把最后一步，留给面与颈。",
    description:
      "每天早晚多花一点时间，从面颊带到颈部，让紧致护理不止停在脸上。",
  },
  specs: [
    { label: "商品编号", value: "41535" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿三维御时丝绒凝珠面霜" },
    { label: "净含量", value: "50g" },
    { label: "产品类型", value: "面霜（面部及颈部用）" },
    {
      label: "主要成分",
      value:
        "水、C15-19 烷、丁二醇、鲸蜡硬脂醇乙基己酸酯、甘油、牛油果树果脂、霍霍巴籽油、石榴甾醇类、麦冬根提取物、丹参提取物、烟酰胺、丝瓜根提取物、盐生杜氏藻提取物、姜根提取物、透明质酸钠等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "每日早晚，取适量本品，在面部及颈部以向上提抹的方式轻柔抹匀至吸收",
    },
    { label: "保存方法", value: "储存在阴凉干燥处，避免阳光直射" },
    { label: "执行标准", value: "Q/ALZG 22（以包装标示为准）" },
    { label: "备案编号", value: "粤G妆网备字2025060257（以包装标示为准）" },
    { label: "官方定价", value: "¥1,500.00" },
  ],
  usage:
    "每日早晚，取适量本品，在面部及颈部以向上提抹的方式轻柔抹匀至吸收。可按同系列顺序使用：雅姿时光微晶水打开通路，雅姿时光胶囊先行，再以丝绒面霜封存。",
  storage:
    "请储存在阴凉干燥处，避免阳光直射。开封后请尽快用完，具体使用期限以包装标示为准。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用；请置于儿童不易触及的地方。敏感肌虽经官方安全性测试适用，但个体差异存在，如敏感问题反复严重，请先咨询医生。",
  suitableFor:
    "官方资料显示适合混合性、油性、干性、中性等多种肤质，以及有肌肤抗老需求的多年龄段女性；敏感肌经安全性测试适用，但个体差异存在。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如敏感问题反复严重，请先咨询医生。",
  skus: [
    {
      id: "amway-product-41535-50g",
      name: "一罐装 50g",
      subtitle: "面颈同养 · 丝绒凝珠",
      priceCny: 1500,
      netContentText: "50g",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41535",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

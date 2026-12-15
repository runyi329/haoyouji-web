import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41534_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41534";

export const amwayProduct41534: AmwayProduct = {
  key: "amway-product-41534",
  skuCode: "41534",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿三维御时琉光微晶水",
  shortName: "雅姿微晶水",
  subtitle: "4万颗琉光油珠，一抹细透韧",
  description:
    "以水油双相配方把约 4 万颗琉光油珠悬浮在精华水中，一瓶兼顾补水与补油；洁面后早晚取适量轻拍于面部及颈部，也可在敷面膜前作为打底，为后续精华与面霜打开吸收通路。",
  priceCny: 960,
  officialPriceCny: 960,
  salesText: "已售 2,129",
  collectionCount: 452,
  badges: ["水油同补", "琉光油珠", "专研紧链因子"],
  galleryMode: "poster",
  theme: {
    forest: "#7d3f45",
    forestDeep: "#4a2228",
    green: "#b06a5e",
    greenSoft: "#f8e5df",
    heroBg: "#fdf4f1",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41534_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41534_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41534_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41534_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一瓶，水与油同时补",
    description:
      "把三抗琉光油珠悬浮在清透的精华水里，倒在掌心轻拍上脸，油珠触肤即溶，水与油一起渗进肌底。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "水油同补，深透肌底",
      description:
        "雅姿首款水油同补精华水：水相负责滋润充盈，油相包裹三抗成分。官方称一瓶约含 4.8 万颗微油珠，宣传语写作 4 万颗琉光油珠，具体以实物为准。",
    },
    {
      icon: "leaf",
      title: "三抗琉光油珠",
      description:
        "注能抗氧菁萃（丝瓜根提取物）高浓抗氧，官方称可激活 4 大抗氧化酶；粉红微藻菁萃（盐生杜氏藻提取物）帮助提升肌肤自主抗糖力；专研修敏因子（红没药醇、姜根提取物）抵抗应激、强韧肌底。",
    },
    {
      icon: "shield",
      title: "专研紧链因子",
      description:
        "由水、1,2-戊二醇、水解酵母提取物组成，让表皮层连接更紧密；官方体外测试显示，0.4% 专研紧链因子下表皮连接蛋白活性提升 82%。",
    },
  ],
  story: {
    kicker: "WATER MEETS OIL",
    title: "把油珠，藏进一瓶精华水",
    description:
      "瓶身里，粉色的微油珠悬浮在清透的水相中；倒在掌心，轻拍上脸，油珠在指尖化开，水与油一起被肌肤接住。",
    note: "水油双相设计让补水与补油同步完成：水相负责湿润与充盈，油相包裹三抗成分，专研紧链因子帮助表皮连接更紧密。官方第三方评估中，33 位受访者连续使用 4 周，脸颊皱纹、抬头纹等指标有所改善，实际效果因人而异。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "一瓶里的关键数字",
    unit: "关键信息",
    note: "成分与数据整理自官方详情页与包装标签；测试数据来自第三方评估，实际效果因人而异。",
    items: [
      {
        label: "净含量",
        value: "120mL",
        note: "一瓶约可使用早晚各一次，具体以使用量而定",
      },
      {
        label: "琉光油珠",
        value: "4 万颗",
        note: "官方注释：每瓶约含 4.8 万颗微油珠，因生产运输等因素以实物为准",
      },
      {
        label: "专研紧链因子",
        value: "0.4%",
        note: "体外测试中表皮连接蛋白活性 +82%",
      },
      {
        label: "三抗方向",
        value: "抗氧 · 抗糖 · 抗应激",
        note: "分别对应注能抗氧菁萃、粉红微藻菁萃、专研修敏因子",
      },
      {
        label: "使用频次",
        value: "每日早晚",
        note: "洁面后取适量轻拍于面部及颈部至吸收",
      },
      {
        label: "4 周测试",
        value: "脸颊皱纹 -27%",
        note: "33 位受访者，第三方评估，实际效果因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方式、搭配建议、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "DAILY GLOW",
    title: "每天早晚两拍，把水油补进肌底。",
    description:
      "从洁面后的第一下轻拍开始，让琉光油珠在掌心化开，为后续的胶囊与面霜打开通路。",
  },
  specs: [
    { label: "商品编号", value: "41534" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿三维御时琉光微晶水" },
    { label: "净含量", value: "120mL" },
    {
      label: "产品类型",
      value: "面部精华水（水油双相型，抗老类护肤水）",
    },
    {
      label: "主要成分",
      value:
        "水、1,3-丙二醇、甘油、甲基丙二醇、辛酸/癸酸甘油三酯、霍霍巴籽油、低聚果糖、甜菜根提取物、红没药醇、姜根提取物、丝瓜根提取物、盐生杜氏藻提取物、水解酵母提取物、透明质酸钠等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "每日早晚洁面后，取适量本品，轻柔拍打于面部及颈部至吸收",
    },
    {
      label: "保存方法",
      value: "请储存在阴凉干燥处，避免阳光直射",
    },
    {
      label: "产品执行的标准编号",
      value: "粤G妆网备字2025279427",
    },
    { label: "产品标准号", value: "Q/ALZG 21" },
    { label: "生产许可证号", value: "浙妆20190030" },
    { label: "产地", value: "浙江" },
    { label: "官方定价", value: "¥960.00" },
  ],
  usage:
    "每日早晚洁面后，取适量本品，轻柔拍打于面部及颈部至吸收。不建议搭配化妆棉使用：油珠会被化妆棉纤维吸收，影响触肤即溶的体验。如使用时感到油感，可先在掌心温热，再轻压面部帮助吸收。也可在敷面膜前使用，为后续护理打开吸收通路。",
  storage:
    "请储存在阴凉干燥处，避免阳光直射。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。官方说明产品经过安全性测试、敏感肌适用；如敏感问题反复且较为严重，建议先咨询医生再选择护肤品。",
  suitableFor:
    "关注肌肤干燥、暗沉、粗糙与松弛，希望在日常护理中加入水油同补精华水的成年人；官方说明产品经过安全性测试，敏感肌适用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；敏感问题反复且严重者，建议先咨询医生后再选择护肤品。",
  skus: [
    {
      id: "amway-product-41534-120ml",
      name: "120mL/瓶",
      subtitle: "水油同补 · 4 万颗琉光油珠",
      priceCny: 960,
      netContentText: "120mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41534",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

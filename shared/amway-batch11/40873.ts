import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40873_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40873";

export const amwayProduct40873: AmwayProduct = {
  key: "amway-product-40873",
  skuCode: "40873",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "营养健康",
  name: "纽崔莱汉本萃葆蔚饮品30条装",
  shortName: "汉本萃葆蔚饮品",
  subtitle: "10克独立条包，撕开即食的汉本萃饮品",
  description:
    "纽崔莱汉本萃葆蔚饮品，30条独立包装，每条10克。配方包含红枣提取物、生姜提取物、小麦低聚肽与岩藻多糖等，官方图文以传统食材与现代营养精萃组合为产品介绍。单条便携，开袋即可食用；本品为普通食品，不具有保健功能或疾病预防、治疗作用。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "官网参考销量 15,457",
  collectionCount: 0,
  badges: ["10克×30包", "独立条包", "撕开即食"],
  galleryMode: "product",
  theme: {
    forest: "#76553b",
    forestDeep: "#4f3828",
    green: "#6d8a43",
    greenSoft: "#f3eddf",
    heroBg: "#fbf7ed",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40873_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40873_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40873_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "汉本萃系列",
    title: "日常随身带，独立一条即食",
    description:
      "30条10克独立装，撕开即可食用。暖米白、浅金与棕色的包装呈现红枣、生姜及谷物意象；产品信息和使用提示请以实物标签为准。",
  },
  highlights: [
    {
      icon: "package",
      title: "独立条包装",
      description:
        "每盒30包，每包净含量10克。单条封装便于携带；开袋后请立即食用。",
    },
    {
      icon: "leaf",
      title: "传统食材组合",
      description:
        "官方配料信息列有红枣提取物、生姜提取物、苹果粉、麦芽糊精、小麦低聚肽及岩藻多糖等，配料与含量以包装标示为准。",
    },
    {
      icon: "sparkles",
      title: "撕开即食",
      description:
        "无需冲调，打开单条包装即可食用。产品图文介绍口感温润；个人口感体验可能不同。",
    },
  ],
  story: {
    kicker: "便携日常",
    title: "把一条小包装，放进日常节奏",
    description:
      "每条独立封装，携带时无需另备冲调工具。按包装提示开袋即食，未开封部分请在阴凉干燥处保存。",
    note:
      "本品为纽崔莱汉本萃葆蔚饮品30条装，净含量10克/包×30包；并非多规格组合。官方宣传图中的生活场景仅作产品展示，不构成保健功效承诺。",
    captionLabel: "官方产品资料",
    captionNote:
      "文案依据安利云购官方商品资料及包装图片整理。产品配料、营养成分、保质期与注意事项以到货实物标签为准。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "配方信息与营养标示",
    unit: "每100克",
    note:
      "以下营养数据按官方详情包装图所示每100克列出；本品单包为10克。配料及标示可能随包装更新，以实物为准。",
    items: [
      { label: "净含量", value: "10克/包×30包", note: "每盒共30条独立包装" },
      {
        label: "配料",
        value:
          "水、抗性糊精、苹果粉（麦芽糊精、苹果粉）、红枣提取物（红枣提取物，添加量约1.88%）、麦芽糊精、小麦低聚肽（添加量约2.5%）、岩藻多糖（添加量约0.75%）、生姜提取物（添加量约0.075%）、蜂蜜、罗汉果甜苷、γ-环状糊精、橙汁粉（橙汁粉、麦芽糊精）、食用盐、食品用香精",
      },
      { label: "能量", value: "547千焦", note: "每100克，NRV% 7%" },
      { label: "蛋白质", value: "2.2克", note: "每100克，NRV% 4%" },
      { label: "脂肪 / 饱和脂肪", value: "0克 / 0克", note: "每100克，NRV%均为0%" },
      { label: "碳水化合物", value: "30.0克", note: "每100克，NRV% 10%" },
      { label: "糖", value: "8.6克", note: "每100克" },
      { label: "钠", value: "68毫克", note: "每100克，NRV% 3%" },
      { label: "保质期", value: "18个月", note: "以包装标示及生产日期为准" },
    ],
  },
  notice: {
    kicker: "使用前须知",
    title: "食用、保存与注意事项",
    description:
      "本品为普通食品，请按包装标示食用和保存；若对配料有特殊关注，请先核对实物配料表。",
    usageTitle: "怎么食用",
    storageTitle: "怎么保存",
    warningTitle: "哪些人需注意",
  },
  closing: {
    kicker: "独立条包",
    title: "开袋即食，规格信息清楚",
    description:
      "每盒30条，每条10克。食用量请遵照产品包装标示；本品为普通食品，不替代均衡膳食或必要的医疗建议。",
  },
  specs: [
    { label: "商品编号", value: "40873" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "汉本萃葆蔚饮品30条装" },
    { label: "净含量", value: "10克/包×30包" },
    { label: "包装形式", value: "30条独立小包装，盒装" },
    { label: "产品类别", value: "普通食品；具体以包装标示为准" },
    { label: "保质期", value: "18个月；以实物包装日期标示为准" },
    {
      label: "配料要点",
      value: "红枣提取物、生姜提取物、小麦低聚肽、岩藻多糖等；完整配料见包装",
    },
    { label: "储存条件", value: "阴凉干燥处；每包开封后请立即食用" },
    { label: "官方参考价格", value: "人民币368元" },
  ],
  usage:
    "每包独立包装，沿包装撕口打开后直接食用，无需冲调；开袋后请立即食用。每日食用量及其他具体要求请以产品包装标示为准。",
  storage:
    "置于阴凉干燥处。每包开封后请立即食用。包装破损或胀包时请勿食用；包装图提示出现少量沉淀属于自然现象。",
  warning:
    "3岁以下婴幼儿不宜食用。儿童青少年应避免过量摄入盐、油、糖。本品为普通食品，不具有保健功能或疾病预防、治疗作用。对配料有特殊注意事项者请先阅读实物标签；如有不适请停止食用。",
  suitableFor:
    "官方资料将本品描述为普通食品，原则上适合不属于不适宜人群者；可按个人饮食习惯和包装说明选择。",
  notSuitableFor:
    "3岁以下婴幼儿不宜食用。其他特殊饮食或健康情况，请先核对包装配料并根据自身情况谨慎选择；官方资料未列出更多特定不适宜人群。",
  skus: [
    {
      id: "amway-product-40873-30-sachets",
      name: "10克×30包",
      subtitle: "汉本萃葆蔚饮品 · 盒装",
      priceCny: 368,
      netContentText: "10克/包×30包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40873",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

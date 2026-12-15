import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_77085_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/77085";

export const amwayProduct77085: AmwayProduct = {
  key: "amway-product-77085",
  skuCode: "77085",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "体重管理",
  name: "纽崔莱纤脂乐",
  shortName: "纤脂乐",
  subtitle: "绿茶 EGCG，随餐一粒",
  description:
    "以绿茶多酚磷脂复合物为核心，每粒含 50mg 绿茶提取物（EGCG ≥40%）与 100mg 大豆卵磷脂，用 GSP 技术把 EGCG 包埋成磷脂复合物。每日两次、每次一粒，随饭餐进食，适合关注体型与腰线的人放进日常饮食节奏里。",
  priceCny: 239,
  officialPriceCny: 239,
  salesText: "已售 1.2 万",
  collectionCount: 6089,
  badges: ["绿茶提取物", "EGCG ≥40%", "GSP 技术"],
  galleryMode: "poster",
  theme: {
    forest: "#2f5d3a",
    forestDeep: "#1e3f27",
    green: "#6a9c3f",
    greenSoft: "#eef4e3",
    heroBg: "#f7faf1",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_77085_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_77085_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_77085_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_77085_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY GREEN TEA",
    title: "一粒绿茶，一份磷脂",
    description:
      "50mg 绿茶提取物与 100mg 大豆卵磷脂组成绿茶多酚磷脂复合物；每日两粒，随餐融入日常。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "每粒 50mg 绿茶提取物",
      description:
        "官方标注每粒含 50 毫克绿茶提取物，EGCG 含量不低于 40%，约合 20 毫克儿茶素。",
    },
    {
      icon: "flask",
      title: "绿茶多酚磷脂复合物",
      description:
        "大豆卵磷脂每粒 100 毫克，与绿茶提取物组成复合物；官方说明 EGCG 可减少脂肪吸收、增强脂肪代谢，有助减少身体包括腰腹脂肪堆积。",
    },
    {
      icon: "shield",
      title: "GSP 专利技术",
      description:
        "应用 GSP 技术，把不易被肠道吸收的 EGCG 用磷脂包埋成绿茶提取物磷脂复合物，有助提升 EGCG 的吸收（美国发明专利 US5043323）。",
    },
  ],
  story: {
    kicker: "DAILY RHYTHM",
    title: "把一杯绿茶，收进一粒里",
    description:
      "早餐的粥还冒着热气，午餐的便当刚打开；把纤脂乐放在餐桌边，随饭餐各一粒，不用冲泡，也不必改变原本的饮食节奏。",
    note: "纤脂乐的核心是绿茶多酚磷脂复合物：绿茶提取物提供 EGCG，大豆卵磷脂把它包埋成更易吸收的形态。它面向希望管理体重、关注体型和腰线的人群，是饮食与运动之外的日常补充，而不是替代。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "每粒成分与用量",
    unit: "每粒含量",
    note: "数据整理自官方产品信息页与营养资料；每日参考摄入量未作标示，具体以包装标示为准。",
    items: [
      { label: "绿茶提取物", value: "50mg", note: "EGCG 含量 ≥40%" },
      { label: "大豆卵磷脂", value: "100mg", note: "绿茶多酚磷脂复合物" },
      { label: "儿茶素", value: "约 20mg", note: "含于绿茶提取物" },
      { label: "能量", value: "1 千卡", note: "每粒" },
      { label: "每日用量", value: "2 粒", note: "每日两次，每次一粒" },
      { label: "每瓶粒数", value: "60 粒", note: "约 30 天用量" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款通过安利海外购销售的进口食品：随餐食用方法、30℃ 以下保存要求与不适宜人群，下单前请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHTER ROUTINE",
    title: "把腰线，交还给日常。",
    description: "每日两次，随餐一粒；吃得认真，也动得认真。",
  },
  specs: [
    { label: "商品编号", value: "77085" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱纤脂乐" },
    { label: "净含量", value: "60 粒/瓶" },
    { label: "产品类型", value: "进口膳食补充食品（片剂）" },
    {
      label: "主要成分",
      value: "绿茶多酚磷脂复合物（大豆卵磷脂、绿茶提取物）",
    },
    {
      label: "每粒含量",
      value: "绿茶提取物 50mg（EGCG ≥40%，约含 20mg 儿茶素）、大豆卵磷脂 100mg",
    },
    { label: "使用方法", value: "每日两次，每次一粒，随饭餐进食" },
    {
      label: "保存方法",
      value: "旋转瓶盖密封，置于 30℃ 以下阴凉干燥处",
    },
    {
      label: "不适宜人群",
      value: "12 岁以下儿童、孕妇、哺乳期妇女及正服用药物人士",
    },
    { label: "产地", value: "美国" },
    { label: "制造商", value: "Access Business Group LLC，美国加州 Buena Park" },
    { label: "分销商", value: "美国安利（香港）日用品有限公司" },
    { label: "专利技术", value: "GSP 技术，美国发明专利 US5043323" },
    { label: "官方定价", value: "¥239.00" },
  ],
  usage:
    "每日两次，每次一粒，随饭餐进食。官方建议用量为每日两粒，请勿自行加量。",
  storage:
    "旋转瓶盖密封，置于 30℃ 以下阴凉干燥处保存；开封后请保持瓶盖紧闭，并放在儿童伸手可及之处以外。",
  warning:
    "本品为进口膳食补充食品，不能代替药物，也不能代替均衡饮食与规律运动。12 岁以下儿童、孕妇、哺乳期妇女或正服用药物之人士，食用前请先咨询医生意见；请勿超过建议用量。本品含大豆制品，对大豆过敏者请留意。",
  suitableFor:
    "希望管理体重、关注体型与腰线，日常饮食较难完全控制的成年人。",
  notSuitableFor:
    "12 岁以下儿童、孕妇及哺乳期妇女不宜自行食用；正服用药物或患有疾病者，请先咨询医生。",
  skus: [
    {
      id: "amway-product-77085-60",
      name: "60 粒/瓶",
      subtitle: "片剂 · 每日两次，每次一粒",
      priceCny: 239,
      netContentText: "60 粒/瓶",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=77085",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

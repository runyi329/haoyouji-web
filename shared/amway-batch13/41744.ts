import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41744_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41744";

export const amwayProduct41744: AmwayProduct = {
  key: "amway-product-41744",
  skuCode: "41744",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "雅姿",
  name: "雅姿茶树精油",
  shortName: "茶树精油",
  subtitle: "草木清香，15ml单方精油",
  description:
    "以互生叶白千层的叶子为原料，采用传统蒸馏法萃取出清冽草木香。15ml单方精油，可与雅姿超萃菁纯精华油按官方建议比例调配，不直接涂抹于肌肤。",
  priceCny: 348,
  officialPriceCny: 348,
  salesText: "已售 607",
  collectionCount: 26,
  badges: ["15ml", "传统蒸馏法", "清冽草木香"],
  galleryMode: "poster",
  theme: {
    forest: "#6c4736",
    forestDeep: "#423025",
    green: "#7b853d",
    greenSoft: "#eeefe0",
    heroBg: "#fbf7ed",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41744_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41744_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41744_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41744_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY TEA TREE",
    title: "草木清香，与基础油搭配使用",
    description:
      "源自植物叶部的茶树精油，按官方建议比例加入基础油，不直接涂抹于肌肤。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "互生叶白千层叶部原料",
      description:
        "精油身份卡标示植物品种为互生叶白千层，萃取部位为叶子，原材料来自中国两广地区。",
    },
    {
      icon: "flask",
      title: "传统蒸馏法萃取",
      description:
        "采用传统蒸馏工艺，呈现清冽草木香；具体香气感受因人而异，以实际使用体验为准。",
    },
    {
      icon: "droplets",
      title: "建议与基础油调配",
      description:
        "每10ml雅姿超萃菁纯精华油加入1–2滴茶树精油，充分混合后使用，不直接涂抹单方精油。",
    },
  ],
  story: {
    kicker: "A BOTANICAL ROUTINE",
    title: "把草木香，融入日常调配",
    description:
      "将茶树精油与基础油按建议比例混合，在掌心轻轻揉匀，再按压于面部肌肤。清冽草木香气，为日常护肤增添一段自然的香氛体验。",
    note:
      "本款为15ml单方精油，需与基础油搭配使用。具体调配比例、护肤顺序及适用情况，以包装标示、说明书及所搭配基础油的官方说明为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "ESSENTIAL OIL PROFILE",
    title: "精油身份与规格",
    unit: "官方资料",
    note:
      "植物原料、工艺与规格整理自官方精油身份卡及包装标示；不同批次的香气可能略有差异。",
    items: [
      { label: "植物品种", value: "互生叶白千层", note: "学名：MELALEUCA ALTERNIFOLIA" },
      { label: "原材料产地", value: "中国两广地区", note: "官方标示广东、广西" },
      { label: "萃取部位", value: "叶子", note: "以植物叶部为原料" },
      { label: "萃取工艺", value: "传统蒸馏法", note: "官方精油身份卡标示" },
      { label: "香型", value: "清冽草木香", note: "香气感受因人而异" },
      { label: "净含量", value: "15ml", note: "单方精油，需与基础油调配使用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款需调配使用的单方精油，用量、保存方式与注意事项，请先确认。",
    usageTitle: "怎么调配与使用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LITTLE BOTANICAL CARE",
    title: "清冽草木香，留给日常护肤。",
    description:
      "按建议比例与基础油调配，敏感肌或首次使用前先做皮肤敏感测试，再开始使用。",
  },
  specs: [
    { label: "商品编号", value: "41744" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿茶树精油" },
    { label: "净含量", value: "15ml" },
    { label: "产品类型", value: "单方精油" },
    {
      label: "主要成分",
      value: "互生叶白千层（MELALEUCA ALTERNIFOLIA）叶提取物；完整成分以包装标示为准",
    },
    { label: "原材料产地", value: "广东、广西" },
    { label: "萃取部位", value: "叶子" },
    { label: "萃取工艺", value: "传统蒸馏法" },
    {
      label: "使用方法",
      value:
        "不得直接涂抹于肌肤；面部护理时，每10ml雅姿超萃菁纯精华油加入1–2滴茶树精油，充分混合后取适量，揉搓至掌心温热，于面部轻轻按压、按摩至吸收",
    },
    {
      label: "保存方法",
      value: "于干燥阴凉处储存，避免高温和阳光直射，置于儿童不能触及之处",
    },
    {
      label: "注意事项",
      value:
        "仅限外用，不可食用，严禁入眼及接触开放性伤口；勿靠近火源。6岁以下儿童、孕妇和哺乳期妇女、蚕豆病、癫痫、皮肤破损者勿用；敏感肌或首次使用前先做皮肤敏感测试",
    },
    { label: "官方定价", value: "¥348.00" },
  ],
  usage:
    "单方精油不得直接用于皮肤。面部护理时，按照官方建议，每10ml雅姿超萃菁纯精华油加入1–2滴茶树精油，充分混合；取适量置于掌心，揉搓至掌心温热后于面部轻轻按压，按摩至吸收即可。敏感肌或首次使用者，建议先进行皮肤敏感测试。",
  storage:
    "于干燥阴凉处储存，避免高温和阳光直射。请置于儿童不能触及之处，并远离火源。",
  warning:
    "仅限外用，不可食用，严禁入眼及接触开放性伤口。勿靠近火源，避免阳光直射。单方精油不得直接涂抹，需按官方建议与基础油调配使用。6岁以下儿童、孕妇和哺乳期妇女、蚕豆病、癫痫、皮肤破损者勿用；皮肤敏感者须经皮肤敏感测试合格后使用。如不慎入眼，请立即用大量清水冲洗，症状持续或严重时咨询医生；如不慎入口，请勿自行灌水或使用其他物质催吐，建议及时就医。如有不适，请暂停使用。",
  suitableFor:
    "希望按官方建议将茶树精油与基础油调配，用于日常面部护理的人群；使用前请确认调配方法及皮肤敏感测试要求。",
  notSuitableFor:
    "6岁以下儿童、孕妇和哺乳期妇女、蚕豆病、癫痫、皮肤破损者勿用。",
  skus: [
    {
      id: "amway-product-41744-15ml",
      name: "15ml 单件装",
      subtitle: "单方精油 · 需与基础油调配使用",
      priceCny: 348,
      netContentText: "15ml",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41744",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40246_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40246";

export const amwayProduct40246: AmwayProduct = {
  key: "amway-product-40246",
  skuCode: "40246",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿®抚痕紧致精华乳",
  shortName: "抚痕精华乳",
  subtitle: "御龄抗皱，年轻力加乘",
  description:
    "以视黄醇（A醇）、维C衍生物与合成肽组成晚间抗皱配方，分别对应胶原的自生、合成与塑紧；暖米黄乳液质地，滋润不黏腻。在洁肤、调肤后取少量涂抹于面部，避开眼周，之后搭配晚霜使用。",
  priceCny: 695,
  officialPriceCny: 695,
  salesText: "已售 3,551",
  collectionCount: 4204,
  badges: ["胶原源生A醇", "维C衍生物", "合成肽"],
  galleryMode: "poster",
  theme: {
    forest: "#1d4d55",
    forestDeep: "#12343b",
    green: "#3f8d94",
    greenSoft: "#e2f2f3",
    heroBg: "#f5fbfb",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40246_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_40246_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40246_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40246_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "三步，把胶原留住",
    description:
      "从促生、合成到塑紧，把 A醇、维C衍生物与合成肽放进同一支晚间精华乳里。",
  },
  highlights: [
    {
      icon: "flask",
      title: "胶原源生A醇",
      description:
        "视黄醇作用于肌肤表层，帮助改善粗糙纹理；官方说明其可促进肌肤自身胶原蛋白的表达，让肌底支撑更稳固。",
    },
    {
      icon: "sparkles",
      title: "维C衍生物",
      description:
        "抗坏血酸棕榈酸酯与四己基癸醇抗坏血酸酯搭配，帮助修护皮肤状态、改善暗沉，并参与胶原合成。相关数据来自原料商体外测试，实际效果因人而异。",
    },
    {
      icon: "droplets",
      title: "合成肽 + 暖米黄乳液",
      description:
        "棕榈酰六肽-12、三肽-10 瓜氨酸等合成肽帮助构建紧实弹力网；暖米黄乳液质地，滋润不黏腻。",
    },
  ],
  story: {
    kicker: "NIGHT RITUAL",
    title: "把抗皱，留给夜晚的几分钟",
    description:
      "卸妆、洁面、柔肤水、肌底液之后，取少量精华乳在掌心温热，均匀涂抹全脸与颈部，避开眼周，再叠一层面霜。",
    note: "A醇暴露于氧气和日光时容易分解，官方建议夜间使用：开始的前两周隔天夜晚一次，待肌肤适应后再调整为每晚。使用期间配合防晒，是这套晚间护理里不能省的一步。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分整理自官方包装标示与详情页；完整成分表以实物包装为准。",
    items: [
      { label: "核心成分", value: "视黄醇（A醇）", note: "胶原源生 A醇" },
      {
        label: "维C衍生物",
        value: "抗坏血酸棕榈酸酯",
        note: "另含四己基癸醇抗坏血酸酯",
      },
      {
        label: "合成肽",
        value: "棕榈酰六肽-12",
        note: "另含三肽-10 瓜氨酸",
      },
      {
        label: "保湿修护",
        value: "角鲨烷 + 牛油果树果脂",
        note: "搭配神经酰胺、透明质酸钠",
      },
      { label: "净含量", value: "30mL", note: "管装，旋盖" },
      { label: "使用频率", value: "前两周隔天夜晚", note: "适应后可每晚使用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、使用周期、防晒搭配与保存方式，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FIRMER EVERYDAY",
    title: "把紧致，交给每一个夜晚。",
    description: "从隔天一次的适应期开始，慢慢养成每晚的护理习惯。",
  },
  specs: [
    { label: "商品编号", value: "40246" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®抚痕紧致精华乳" },
    { label: "净含量", value: "30mL" },
    { label: "产品类型", value: "面部精华乳（抗皱紧致类）" },
    {
      label: "主要成分",
      value:
        "视黄醇、抗坏血酸棕榈酸酯、四己基癸醇抗坏血酸酯、棕榈酰六肽-12、三肽-10 瓜氨酸、角鲨烷、牛油果树果脂、神经酰胺等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "洁肤、调肤后取少量涂抹于面部，避开眼周，之后使用晚霜类产品；开始两周隔天夜晚一次，肌肤适应后可每晚使用",
    },
    {
      label: "保存方法",
      value: "使用后拧紧瓶盖，于干燥阴凉处储存，避免阳光直射",
    },
    {
      label: "使用提醒",
      value: "使用期间建议配合防晒产品；避免直接触及眼睛",
    },
    { label: "产品执行的标准编号", value: "粤G妆网备字2017153297" },
    { label: "产品标准号", value: "Q/ALZG 108" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥695.00" },
  ],
  usage:
    "在开始使用的两周，隔天夜晚使用一次。在洁肤和调肤后，取少量精华乳涂抹于面部，避开眼周，之后使用晚霜类产品；待肌肤适应后，可调整为每晚使用。使用期间建议配合防晒。",
  storage:
    "使用后拧紧瓶盖，于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接触及眼睛；如有不适，请暂停使用。使用期间建议配合防晒产品；A醇暴露于氧气和日光时会分解，建议夜间使用。请置于儿童不易触及的地方。",
  suitableFor:
    "关注细纹、皱纹与肌肤松弛，希望建立晚间抗皱紧致护理的成年人。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。孕期、哺乳期人群使用含视黄醇产品前，建议先咨询专业人士。",
  skus: [
    {
      id: "amway-artistry-firming-serum-40246-30ml",
      name: "30mL 正装",
      subtitle: "A醇 · 维C衍生物 · 合成肽",
      priceCny: 695,
      netContentText: "30mL",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40246",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

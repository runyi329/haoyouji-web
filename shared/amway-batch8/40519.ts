import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40519_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40519";

export const amwayProduct40519: AmwayProduct = {
  key: "amway-product-40519",
  skuCode: "40519",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "平衡",
  name: "雅姿®平衡啫喱乳",
  shortName: "平衡啫喱乳",
  subtitle: "8 小时控油，哑光不干",
  description:
    "以 PCA 锌与法国天然海湾浮游藻类为核心，搭配宏邦奇亚白奇亚籽植粹，凝胶乳液质地清爽好吸收。早晚取适量，在面部及颈部以向上推抹方式轻柔抹匀，帮助减少油光、留住水分，适合油性与混合性肌肤的日常控油保湿。",
  priceCny: 350,
  officialPriceCny: 350,
  salesText: "已售 264",
  collectionCount: 427,
  badges: ["8H控油", "PCA锌", "浮游藻类"],
  galleryMode: "poster",
  theme: {
    forest: "#33684f",
    forestDeep: "#1f4434",
    green: "#6fae86",
    greenSoft: "#e6f2ea",
    heroBg: "#f6fbf7",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40519_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40519_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40519_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40519_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "控油，也要留住水分",
    description:
      "油光与拔干常常同时出现。平衡啫喱乳把吸油与补水放进同一支凝胶乳液，薄薄一层，哑光但不紧绷。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "8 小时控油",
      description:
        "官方详情页称，使用后控油可持续 8 小时；测试以 20–34 岁亚洲女性为对象，每天使用 2 次，实际效果因人而异。",
    },
    {
      icon: "flask",
      title: "PCA 锌 + 浮游藻类",
      description:
        "PCA 锌有助于保持肌肤清爽；浮游藻类取自法国天然海湾 ABER 温泉水域，其糖类同分异构体有助于吸收多余油脂，同时让肌肤保持自然水润。",
    },
    {
      icon: "leaf",
      title: "宏邦奇亚白奇亚籽",
      description:
        "配方含西班牙鼠尾草籽油与籽提取物，即雅姿所称的宏邦奇亚白奇亚籽；官方介绍其精选自纽崔莱农场，可“从种子到肌肤”溯源。",
    },
  ],
  story: {
    kicker: "BALANCE RITUAL",
    title: "早上那一层，让脸安静下来",
    description:
      "洁面、柔肤水之后，挤出一粒珍珠大小的啫喱乳，由下往上、由内向外轻轻推匀；几分钟后再摸，是干爽的，而不是紧绷的。",
    note: "对油性与混合性肌肤来说，控油太猛容易拔干，放任不管又会泛油光。这支啫喱乳把 PCA 锌、浮游藻类与白奇亚籽放在一起，官方定位是“既控油又保湿”，可与同系列平衡洁面啫喱、平衡爽肤水组成肌肤平衡三部曲。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & TEXTURE",
    title: "核心配方与质地",
    unit: "关键信息",
    note: "成分、用法与测试信息整理自官方详情页及包装图示；完整成分、含量与包装版本以实物标示为准。",
    items: [
      {
        label: "控油成分",
        value: "PCA 锌",
        note: "有助于保持肌肤清爽",
      },
      {
        label: "植萃成分",
        value: "浮游藻类",
        note: "源自法国天然海湾 ABER 温泉水域，有助于吸收多余油脂",
      },
      {
        label: "专利植萃",
        value: "宏邦奇亚白奇亚籽",
        note: "西班牙鼠尾草籽油与籽提取物，精选自纽崔莱农场",
      },
      {
        label: "控油时长",
        value: "8 小时",
        note: "官方测试：20–34 岁亚洲女性每天使用 2 次；实际效果因人而异",
      },
      {
        label: "质地",
        value: "清爽凝胶乳液",
        note: "好吸收，上妆不搓泥；官方称多种肤质均可使用",
      },
      {
        label: "净含量",
        value: "50g",
        note: "一支装，早晚各一次",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、用量、保存条件与包装版本，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CLEARER EVERYDAY",
    title: "清爽，而不紧绷。",
    description: "早晚各一次，薄薄一层；把油光交给配方，把水润留给肌肤。",
  },
  specs: [
    { label: "商品编号", value: "40519" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®平衡啫喱乳" },
    { label: "净含量", value: "50g" },
    { label: "产品类型", value: "面部乳液（凝胶乳液质地）" },
    {
      label: "主要成分",
      value:
        "水、1,3-丙二醇、西班牙鼠尾草（SALVIA HISPANICA）籽油、甘油、角鲨烷、白茅根提取物、凹缘金虎尾果提取物等；微量成分含 PCA 锌、透明质酸钠、甘草酸二钾、神经酰胺 NP、枸杞果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "取适量本品，在面部及颈部以向上推抹方式轻柔抹匀",
    },
    {
      label: "使用顺序",
      value: "洁面 → 柔肤水 → 肌底液 → 精华 → 眼霜 → 乳液；白天最后搭配防晒",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "包装说明", value: "新旧包装随机发货，包装焕新、品质如一" },
    { label: "备案编号", value: "粤G妆网备字2021108435" },
    { label: "产品标准号", value: "Q/ALZG 95" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥350.00" },
  ],
  usage:
    "早晚洁面、柔肤水之后，取适量（约一粒珍珠大小）于掌心，在面部及颈部以向上推抹方式轻柔抹匀。油光较明显的 T 区可少量叠加；白天使用后请搭配防晒。",
  storage:
    "于干燥阴凉处储存，避免阳光直射。开封后建议在包装标示的期限内用完。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及处。使用后如出现过敏反应，请停止使用并咨询医生。新旧包装随机发货，包装与批号以到货实物为准。",
  suitableFor:
    "油性、混合性肌肤，以及希望日常控油同时保持水润的人群；官方资料称多种肤质均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40519-50g",
      name: "50g/支",
      subtitle: "凝胶乳液 · 控油保湿",
      priceCny: 350,
      netContentText: "50g",
      unitLabel: "支",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40519",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40526_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40526";

export const amwayFirmingCream40526: AmwayProduct = {
  key: "amway-firming-cream-40526",
  skuCode: "40526",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿®紧致面霜",
  shortName: "雅姿紧致面霜",
  subtitle: "紧致淡纹，改善肌肤老化",
  description:
    "以六胜肽（棕榈酰六肽-12）与小球藻提取物为核心，搭配枸杞、蓝莓、越桔三重浆果发酵的抗氧肌活酵素，以及白奇亚籽油与葛枣猕猴桃提取物，帮助紧致淡纹、密集润养。丰盈乳霜质地，在洁面、柔肤水与精华之后作为护肤最后一步使用，早晚均可，帮助锁住前序营养。",
  priceCny: 695,
  officialPriceCny: 695,
  salesText: "已售 5,380",
  collectionCount: 1867,
  badges: ["紧致淡纹", "六胜肽", "50g"],
  galleryMode: "poster",
  theme: {
    forest: "#1f3352",
    forestDeep: "#14223a",
    green: "#b08d57",
    greenSoft: "#eef1f5",
    heroBg: "#f8f6f1",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_40526_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_40526_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40526_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40526_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "护肤最后一步，把紧致留住",
    description:
      "六胜肽与小球藻为核心，三重浆果发酵抗氧，白奇亚籽润养屏障，收进一罐丰盈面霜。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "紧致淡纹，改善老化",
      description:
        "六胜肽（棕榈酰六肽-12）与小球藻提取物组合，官方资料称有助于改善皱纹、紧实肌肤；丰盈乳霜质地，帮助肌肤呈现紧致、弹润的状态。",
    },
    {
      icon: "leaf",
      title: "三重浆果，抗氧肌活",
      description:
        "枸杞、蓝莓、越桔三重浆果发酵而成抗氧肌活酵素，搭配姜黄、桂花、菠菜三重年轻因子，帮助抵御氧化侵害，提升肌肤活力状态。",
    },
    {
      icon: "droplets",
      title: "白奇亚籽，润养屏障",
      description:
        "宏邦奇亚白奇亚籽油富含 Omega-3、Omega-6，配合神经酰胺与透明质酸钠，帮助改善肌肤屏障功能，减少外部环境侵袭，让肌肤保持盈润。",
    },
  ],
  story: {
    kicker: "FIRMING RITUAL",
    title: "护肤最后一步，留给紧致",
    description:
      "洁面、柔肤水、精华依次落定，最后取适量面霜，在面部与颈部以向上推抹的方式轻柔抹匀；丰盈的乳霜在掌心化开，留下一层安静的光泽。",
    note: "面霜处在护肤流程的最后一步，负责把前面的水分与营养留在肌肤里。雅姿紧致面霜以六胜肽、小球藻与白奇亚籽为核心，兼顾紧致、润养与屏障呵护，适合有抗老需求的熟龄肌日常使用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与使用",
    unit: "关键信息",
    note: "成分、用法与测试信息整理自官方详情长图及包装标示；测试数据来自官方消费者测试，实际效果因人而异。",
    items: [
      { label: "净含量", value: "50g", note: "瓶装，单瓶" },
      { label: "核心胜肽", value: "六胜肽", note: "棕榈酰六肽-12" },
      {
        label: "核心成分",
        value: "小球藻 + 葛枣猕猴桃",
        note: "密集润养，改善老化痕迹",
      },
      {
        label: "抗氧组合",
        value: "枸杞 / 蓝莓 / 越桔",
        note: "三重浆果发酵，抗氧肌活酵素",
      },
      {
        label: "使用顺序",
        value: "护肤最后一步",
        note: "早晚均可，洁面、柔肤水、精华之后",
      },
      {
        label: "消费者测试",
        value: "154 位女性",
        note: "18–55 岁，每日 2 次、连续 4 周；87% 认为肌肤更紧致",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FIRMER EVERYDAY",
    title: "把紧致，交给每天的最后一抹。",
    description: "从面部到颈部，向上推抹的几十秒，是护肤流程里最从容的收尾。",
  },
  specs: [
    { label: "商品编号", value: "40526" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®紧致面霜" },
    { label: "净含量", value: "50g" },
    { label: "产品类型", value: "面霜（紧致面霜）" },
    {
      label: "核心成分",
      value:
        "六胜肽（棕榈酰六肽-12）、小球藻提取物、白奇亚籽油、葛枣猕猴桃果提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "取适量本品，在面部及颈部以向上推抹方式轻柔抹匀",
    },
    { label: "使用顺序", value: "早晚护肤最后一步，洁面、柔肤水、精华之后" },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "包装", value: "新旧包装随机发货，品质如一" },
    { label: "官方定价", value: "¥695.00" },
  ],
  usage:
    "早晚均可使用。完成洁面、柔肤水与精华后，取适量本品，在面部及颈部以向上推抹方式轻柔抹匀，作为护肤步骤的最后一步，帮助锁住前序营养。",
  storage: "于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用。避免直接触及眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "多种肤质均可使用，尤其适合有抗老需求、关注顽固皱纹与面部线条松弛的熟龄肌人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如出现过敏反应，请停止使用并咨询医生。",
  skus: [
    {
      id: "amway-firming-cream-40526-50g",
      name: "50g 正装",
      subtitle: "紧致淡纹 · 改善肌肤老化",
      priceCny: 695,
      netContentText: "50g",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40526",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

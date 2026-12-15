import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40909_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40909";

export const amwayProduct40909: AmwayProduct = {
  key: "amway-product-40909",
  skuCode: "40909",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿®紧致方案套装",
  shortName: "紧致方案套装",
  subtitle: "一套三步，紧致充盈",
  description:
    "雅姿紧致方案套装包含焕活洁面乳 125g、焕活柔肤水 200mL 与紧致面霜 50g，按清洁、调理、紧致三步组成一套日常护理。紧致面霜以胜肽与小球藻提取物为核心，搭配「宏邦奇亚」白奇亚籽植萃，帮助改善皱纹与松弛；早晚按 1-2-3 的顺序使用即可。",
  priceCny: 1275,
  officialPriceCny: 1275,
  salesText: "已售 5,518",
  collectionCount: 3635,
  badges: ["三步紧致", "六胜肽+小球藻", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#0b5a66",
    forestDeep: "#063b44",
    green: "#22a3ae",
    greenSoft: "#ddf3f5",
    heroBg: "#f4fbfc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40909_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40909_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40909_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40909_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一套三步，紧致充盈",
    description:
      "把日常抗老拆成三个可以坚持的步骤：先清洁，再调理，最后紧致。每一步都有明确的成分与分工。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "三步成套使用",
      description:
        "焕活洁面乳深层洁净、温和净颜，焕活柔肤水锁水保湿、细腻润泽，紧致面霜紧致面部；按 1-2-3 的顺序，早晚各走一遍。",
    },
    {
      icon: "flask",
      title: "胜肽与小球藻",
      description:
        "紧致面霜含棕榈酰六肽-12 与小球藻提取物；官方体外测试显示，有助于提升 I、III、IV、VI 型胶原蛋白和弹性蛋白。",
    },
    {
      icon: "leaf",
      title: "白奇亚籽植萃",
      description:
        "「宏邦奇亚」白奇亚籽为雅姿研发的专利品种，奇亚籽凝胶、奇亚籽油与微脂囊技术分别对应调理、屏障与深润。",
    },
  ],
  story: {
    kicker: "THREE STEPS",
    title: "一套三步，把紧致放回日常",
    description:
      "洁面、柔肤水、面霜，按顺序摆在洗手台上。早上几分钟，晚上几分钟，流程不必复杂，重要的是每天都走完。",
    note: "皱纹与松弛很少一夜出现。雅姿把清洁、调理与紧致收进一套：从抵御氧化、修护活力到焕活紧致，按 1-2-3 走完，让抗老成为可以坚持的日常。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "SET & FORMULA",
    title: "套装组成与核心成分",
    unit: "关键信息",
    note: "信息整理自官方详情页与包装标示；实验数据在特定条件下产生，实际使用效果因人而异；完整成分以包装标示为准。",
    items: [
      {
        label: "套装组成",
        value: "洁面乳 + 柔肤水 + 面霜",
        note: "焕活洁面乳 125g、焕活柔肤水 200mL、紧致面霜 50g",
      },
      {
        label: "紧致核心",
        value: "胜肽 + 小球藻",
        note: "棕榈酰六肽-12 与小球藻提取物，用于紧致面霜",
      },
      {
        label: "修护组合",
        value: "三重年轻因子",
        note: "菠菜叶、桂花花、姜黄根提取物",
      },
      {
        label: "抵御组合",
        value: "三重浆果发酵",
        note: "枸杞、蓝莓、越桔，组成抗氧肌活酵素",
      },
      {
        label: "专利植萃",
        value: "「宏邦奇亚」白奇亚籽",
        note: "美国发明专利号 10,357,006、9,445,975",
      },
      {
        label: "套装价格",
        value: "¥1,275",
        note: "官方标注相较单独购买优惠 10%",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "FIRM, EVERY DAY",
    title: "把紧致，交给每天的三步。",
    description:
      "清洁、补水与紧致各归其位；坚持早晚使用，给肌肤一份稳定的照顾。",
  },
  specs: [
    { label: "商品编号", value: "40909" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®紧致方案套装（FIRMING CTM SET）" },
    {
      label: "套装内容",
      value: "雅姿焕活洁面乳 125g + 雅姿焕活柔肤水 200mL + 雅姿®紧致面霜 50g",
    },
    { label: "净含量", value: "125g + 200mL + 50g" },
    { label: "产品类型", value: "面部护理套装（洁面乳、柔肤水、面霜）" },
    {
      label: "核心成分",
      value:
        "紧致面霜：棕榈酰六肽-12、小球藻提取物、菠菜叶提取物、桂花花提取物、姜黄根提取物、西班牙鼠尾草籽油等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "洁面乳：温水湿润肌肤后取适量加水揉出泡沫，按摩全脸后洗净；柔肤水：取适量于掌心或化妆棉，轻拍面部及颈部；紧致面霜：取适量在面部及颈部以向上推抹方式轻柔抹匀",
    },
    {
      label: "使用顺序",
      value: "卸妆 → 洁面 → 柔肤水 → 肌底液 → 精华 → 眼霜 → 面霜 → 防晒",
    },
    { label: "保存方法", value: "于干燥阴凉处保存，避免阳光直射" },
    {
      label: "包装版本",
      value: "新旧包装随机发货，包装焕新、品质如一",
    },
    { label: "官方定价", value: "¥1,275.00" },
  ],
  usage:
    "早晚按 1-2-3 顺序使用：先用温水湿润面部，取适量焕活洁面乳加水揉出泡沫，按摩全脸后洗净；再取焕活柔肤水于掌心或化妆棉，轻拍面部及颈部，避开眼周；最后取适量紧致面霜，在面部及颈部以向上推抹方式轻柔抹匀。洁面乳与柔肤水的具体用量与方法以包装标示为准。",
  storage:
    "于干燥阴凉处保存，避免阳光直射。使用后请盖紧瓶盖，并请于包装标注日期前使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及处。对本品任何成分过敏者慎用，初次使用建议先在耳后小面积试用。新旧包装随机发货，以实物为准。",
  suitableFor:
    "官方说明有抗老需求、熟龄肌人群均可使用；产品采用天然植萃成分，多种肤质均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-artistry-firming-set-40909-3pcs",
      name: "三件套 125g + 200mL + 50g",
      subtitle: "洁面 + 柔肤水 + 紧致面霜",
      priceCny: 1275,
      netContentText: "125g + 200mL + 50g",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40909",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

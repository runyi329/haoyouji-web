import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40562_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40562";

export const amwayProduct40562: AmwayProduct = {
  key: "amway-product-40562",
  skuCode: "40562",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿臻萃美肌系列旅行装（焕活方案）",
  shortName: "焕活旅行装",
  subtitle: "淡细纹 现弹润 3步焕活",
  description:
    "雅姿宏邦奇亚系列焕活方案旅行装，一次收齐焕活洁面乳 40g、焕活柔肤水 50ml 与焕活面霜 15g，按洁净、调理、润养三步完成日常护肤。配方围绕抵御、修护、焕活三段式思路，搭配宏邦奇亚白奇亚籽精粹，适合出行携带或首次试用。",
  priceCny: 349,
  officialPriceCny: 349,
  salesText: "已售 522",
  collectionCount: 883,
  badges: ["淡细纹", "深保湿", "现弹润"],
  galleryMode: "poster",
  theme: {
    forest: "#166a72",
    forestDeep: "#0b3f46",
    green: "#2a9aa3",
    greenSoft: "#e2f3f4",
    heroBg: "#f4fbfb",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40562_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40562_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40562_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40562_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "三步焕活，一套带走",
    description:
      "把洁面、柔肤水、面霜装进一只旅行盒，早晚按同一套顺序使用，淡纹与保湿不必分开准备。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "三步成套，顺序清晰",
      description:
        "焕活洁面乳深层洁净、温和净颜；焕活柔肤水锁水保湿、细腻润泽；焕活面霜抚平细纹、愈见年轻。三步对应洁净、调理与润养，早晚都能按同一套顺序完成。",
    },
    {
      icon: "leaf",
      title: "抵御、修护、焕活",
      description:
        "抗氧肌活酵素由枸杞、蓝莓、越桔三重浆果发酵而来，帮助抵御氧化侵害；姜黄、桂花、菠菜三重年轻因子与二胜肽、小球藻，分别侧重修护与胶原护理。",
    },
    {
      icon: "sparkles",
      title: "宏邦奇亚白奇亚籽",
      description:
        "柔肤水添加奇亚籽凝胶，帮助平衡调理肌肤；面霜含奇亚籽油与奇亚籽提取物，富含 Omega-3、Omega-6，配合微脂囊技术，帮助改善肌肤屏障、促进吸收。",
    },
  ],
  story: {
    kicker: "3-STEP RITUAL",
    title: "把三步护肤，装进一只旅行盒",
    description:
      "拧开洁面乳，加水揉出细密泡沫；洗净后拍上柔肤水，再取适量面霜由内向外推开。40g、50ml、15g 三件小规格，刚好放进洗漱包，出差与短途旅行也能按完整三步走完。",
    note: "旅行装不是把正装简单缩小，而是把焕活方案压缩成可携带的尺寸：第一次尝试雅姿，或不想在旅途中打乱护肤节奏，都可以从这一盒开始。官方资料称，雅姿围绕宏邦奇亚白奇亚籽开展近 10 年专研，累计 93,888 次科学测量，并有 14 篇学术论文。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & RITUAL",
    title: "核心配方与护肤节奏",
    unit: "关键信息",
    note: "成分、用法与测试信息整理自官方详情页；完整成分、专利号及包装版本以实物标示为准。",
    items: [
      {
        label: "套装内容",
        value: "40g + 50ml + 15g",
        note: "焕活洁面乳、焕活柔肤水、焕活面霜",
      },
      {
        label: "护肤步骤",
        value: "洁净 · 调理 · 润养",
        note: "三步对应净化、平衡、稳固、润养、防御五重屏障护理",
      },
      {
        label: "抵御成分",
        value: "抗氧肌活酵素",
        note: "枸杞、蓝莓、越桔三重浆果发酵",
      },
      {
        label: "修护成分",
        value: "三重年轻因子",
        note: "姜黄、桂花、菠菜，见于焕活面霜成分表",
      },
      {
        label: "焕活成分",
        value: "二胜肽 + 小球藻",
        note: "焕活面霜含二肽-4与小球藻提取物",
      },
      {
        label: "亲测数据",
        value: "56 天 · 34 人",
        note: "34 名 18–50 岁亚洲女性每天两次使用，鱼尾纹数量 -18.50%、皮肤弹性 +21.35%；实际效果因人而异",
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
    kicker: "A RITUAL TO GO",
    title: "把完整的焕活方案，带在路上。",
    description:
      "一只旅行盒，三步日常护理；无论在家还是出门，都按熟悉的顺序，把洁净、保湿与弹润留给肌肤。",
  },
  specs: [
    { label: "商品编号", value: "40562" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿臻萃美肌系列旅行装（焕活方案）" },
    {
      label: "净含量",
      value: "焕活洁面乳 40g + 焕活柔肤水 50ml + 焕活面霜 15g",
    },
    { label: "产品类型", value: "护肤套装（洁面乳 + 柔肤水 + 面霜）" },
    {
      label: "主要成分",
      value:
        "洁面乳含氨基酸、甘油；柔肤水含益生元、水解燕麦与奇亚籽凝胶；面霜含玻尿酸、胜肽、二肽-4、小球藻提取物、姜黄根提取物、桂花花提取物、菠菜叶提取物、奇亚籽油与奇亚籽提取物等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "早晚取适量洁面乳清洁面部，再取柔肤水轻拍至吸收，最后涂抹面霜",
    },
    {
      label: "使用顺序",
      value: "洁面 → 柔肤水 → 肌底液 → 精华 → 眼霜 → 面霜；白天最后搭配防晒",
    },
    { label: "保存方法", value: "置于干燥阴凉处，避免阳光直射与高温" },
    { label: "包装说明", value: "新旧包装随机发货，包装换新、品质如一" },
    {
      label: "专利信息",
      value:
        "美国发明专利 10,357,006、9,445,975（据官方详情页脚注，以包装及官方说明为准）",
    },
    { label: "官方定价", value: "¥349.00" },
  ],
  usage:
    "早晚取适量焕活洁面乳，加水揉出泡沫后轻柔清洁面部，再以清水洗净；取适量焕活柔肤水轻拍于面部至吸收；最后取适量焕活面霜，沿肌肤纹理涂抹并轻柔按压。可按官方推荐顺序，在洁面后依次使用柔肤水、肌底液、精华、眼霜、面霜，白天最后搭配防晒。",
  storage:
    "置于干燥阴凉处，避免阳光直射与高温。开封后建议按包装标示的期限内用完。",
  warning:
    "仅限外用，避免直接接触眼睛；肌肤有破损、红肿或明显不适时请暂停使用；使用后如出现过敏反应，请停止使用并咨询医生。请置于儿童不易触及处。新旧包装随机发货，以到货实物为准。",
  suitableFor:
    "适合关注细纹、干燥与肌肤弹性，希望按完整三步做日常抗老护理的人群；也适合出行携带或首次尝试雅姿焕活方案。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40562-travel-set",
      name: "旅行装一套（40g + 50ml + 15g）",
      subtitle: "3步焕活 · 淡纹弹润",
      priceCny: 349,
      netContentText: "40g + 50ml + 15g",
      unitLabel: "套",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40562",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

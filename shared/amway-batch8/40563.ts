import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40563_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40563";

export const amwayProduct40563: AmwayProduct = {
  key: "amway-product-40563",
  skuCode: "40563",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿臻萃美肌系列旅行装（紧致方案）",
  shortName: "紧致旅行装",
  subtitle: "一套三步，紧致淡纹",
  description:
    "焕活洁面乳 40g、焕活柔肤水 50ml 与紧致面霜 15g 三件成一套，按洁净、调理、紧致的顺序使用。配方围绕抵御、修护、焕活三段式御龄思路，并加入宏邦奇亚白奇亚籽成分；旅行规格，适合出差、旅行时把护理带在身边。",
  priceCny: 389,
  officialPriceCny: 389,
  salesText: "已售 636",
  collectionCount: 892,
  badges: ["三步紧致", "宏邦奇亚白奇亚籽", "轻装随行"],
  galleryMode: "poster",
  theme: {
    forest: "#0e5b58",
    forestDeep: "#073b39",
    green: "#19a89e",
    greenSoft: "#dcf3ef",
    heroBg: "#f2fbf9",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40563_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40563_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40563_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40563_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一套三步，把紧致留在路上",
    description:
      "不是单件凑数，而是按洁净、调理、紧致排好顺序的三件套；旅行规格，行程再紧也能照常护理。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "三步成套，顺序清楚",
      description:
        "第 1 步焕活洁面乳 40g，深层洁净、温和净颜；第 2 步焕活柔肤水 50ml，锁水保湿、细腻润泽；第 3 步紧致面霜 15g，紧致面部、改善老化。",
    },
    {
      icon: "leaf",
      title: "宏邦奇亚白奇亚籽",
      description:
        "奇亚籽凝胶帮助平衡调理肌肤，奇亚籽油富含 Omega-3 与 Omega-6，奇亚籽提取物配合石榴提取物，用于抗氧提亮。",
    },
    {
      icon: "sparkles",
      title: "抵御、修护、焕活",
      description:
        "枸杞、蓝莓、越桔三重浆果发酵带来抗氧化力；姜黄、桂花、菠菜三重年轻因子；六胜肽与小球藻，帮助肌肤紧致、弹润、上扬。",
    },
  ],
  story: {
    kicker: "TRAVEL RITUAL",
    title: "把三步护理，装进一只化妆包",
    description:
      "出差或旅行，洗手台上只摆三件：一支洁面乳、一瓶柔肤水、一罐面霜。早晚按 1、2、3 的顺序用完，护理节奏不必因为换城市而中断。",
    note: "雅姿把宏邦奇亚系列的紧致方案做成旅行规格：40g、50ml、15g，容量刚好，携带方便。配方思路与正装一致——先洁净，再调理，最后紧致润养。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "FORMULA & STEPS",
    title: "一套三步的核心信息",
    unit: "关键信息",
    note: "套装内容、成分与测试数据整理自官方详情长图；完整成分与包装版本以实物标示为准。",
    items: [
      {
        label: "套装内容",
        value: "3 件",
        note: "焕活洁面乳 40g、焕活柔肤水 50ml、紧致面霜 15g",
      },
      {
        label: "核心植萃",
        value: "宏邦奇亚白奇亚籽",
        note: "奇亚籽凝胶、奇亚籽油、奇亚籽提取物，分别用于调理、屏障与提亮",
      },
      {
        label: "御龄思路",
        value: "抵御 · 修护 · 焕活",
        note: "三段式护理思路，对应套装的洁净、调理、紧致三步",
      },
      {
        label: "紧致配方",
        value: "六胜肽 + 小球藻",
        note: "紧致面霜成分，官方称有助于促生胶原蛋白和弹性蛋白",
      },
      {
        label: "屏障护理",
        value: "五重屏障",
        note: "净化、平衡、稳固、润养、防御，对应洁净、调理、弹韧、盈润、呵护",
      },
      {
        label: "官方测试数据",
        value: "紧致度 +7.69%",
        note: "抬头纹面积 -28.16%、嘴角纹程度 -8.70%、下垂度 -12.79%；整理自官方详情图，使用感受因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "套装内容、使用顺序、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FIRMER EVERYDAY",
    title: "行程再满，也留三分钟给自己。",
    description: "从洁面到面霜，按顺序做完这一套，把紧致护理带在路上。",
  },
  specs: [
    { label: "商品编号", value: "40563" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿臻萃美肌系列旅行装（紧致方案）" },
    {
      label: "净含量",
      value: "焕活洁面乳 40g + 焕活柔肤水 50ml + 紧致面霜 15g",
    },
    {
      label: "产品类型",
      value: "面部护理旅行套装（洁面乳 + 柔肤水 + 面霜）",
    },
    {
      label: "套装内容",
      value: "3 件：雅姿焕活洁面乳、雅姿焕活柔肤水、雅姿紧致面霜",
    },
    {
      label: "主要成分",
      value:
        "宏邦奇亚白奇亚籽（奇亚籽凝胶、奇亚籽油、奇亚籽提取物）、枸杞、蓝莓、越桔、姜黄、桂花、菠菜、六胜肽、小球藻等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "早晚洁面后，依次使用焕活洁面乳清洁、焕活柔肤水轻拍、紧致面霜涂抹面部及颈部",
    },
    { label: "使用顺序", value: "洁面 → 柔肤水 → 紧致面霜" },
    { label: "保存方法", value: "阴凉干燥处，避免阳光直射与高温" },
    {
      label: "包装说明",
      value: "新旧包装随机发货，包装换新、品质如一",
    },
    { label: "官方定价", value: "¥389.00" },
  ],
  usage:
    "早晚各一次。取适量焕活洁面乳于湿润的面部，轻柔打圈清洁后用清水洗净；取适量焕活柔肤水轻拍于面部；再取适量紧致面霜点涂于面部及颈部，向上提拉按摩至吸收。",
  storage:
    "置于阴凉干燥处，避免阳光直射与高温；开封后请盖紧瓶盖，并在包装标示的期限内用完。",
  warning:
    "仅限外用，避免直接接触眼睛；如出现不适，请暂停使用。肌肤有破损、红肿或明显不适时请勿使用；请置于儿童不易触及处。新旧包装随机发货，以实际到货为准。",
  suitableFor:
    "关注皱纹、松弛与干燥，希望按步骤做日常紧致护理的成年人；40g、50ml、15g 的旅行规格，也适合出差、旅行携带。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-artistry-firming-mini-set-40563",
      name: "紧致方案旅行装 1 套",
      subtitle: "洁面乳 40g + 柔肤水 50ml + 面霜 15g",
      priceCny: 389,
      netContentText: "40g + 50ml + 15g",
      unitLabel: "套",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40563",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

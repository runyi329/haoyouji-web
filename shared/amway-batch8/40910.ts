import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40910_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40910";

export const amwayProduct40910: AmwayProduct = {
  key: "amway-product-40910",
  skuCode: "40910",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿焕活方案套装",
  shortName: "焕活方案套装",
  subtitle: "三步焕活，淡细纹现弹润",
  description:
    "套装包含焕活洁面乳 125g、焕活柔肤水 200ml 与焕活面霜 50g，按清洁、调理、润养三步组成一套日常护理。洁面乳以氨基酸衍生物配合甘油，柔肤水以益生元配合水解燕麦，面霜以玻尿酸配合迷迭香；早晚按 1-2-3 的顺序使用即可。",
  priceCny: 1145,
  officialPriceCny: 1145,
  salesText: "已售 2,155",
  collectionCount: 1950,
  badges: ["三步焕活", "5大屏障", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#265f7a",
    forestDeep: "#143c52",
    green: "#5aa8bd",
    greenSoft: "#e3f2f7",
    heroBg: "#f6fbfd",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40910_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40910_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40910_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40910_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "三步，把焕活走完整",
    description:
      "把日常护理拆成清洁、调理、润养三步，每一步都有对应的成分与分工，早晚各走一遍。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "三步成套，按序使用",
      description:
        "焕活洁面乳深层洁净、温和净颜；焕活柔肤水锁水保湿、细腻润泽；焕活面霜淡化细纹、又见年轻。",
    },
    {
      icon: "leaf",
      title: "白奇亚籽与 5 大屏障",
      description:
        "「宏邦奇亚」白奇亚籽植萃，配合净化、平衡、稳固、润养、防御 5 大屏障的护理思路，从洁净到呵护层层衔接。",
    },
    {
      icon: "shield",
      title: "成分可溯源，使用安心",
      description:
        "官方资料显示，成分可从原料供应商追溯到详细的成分档案；套装内三款产品的使用说明与注意事项均标示于包装。",
    },
  ],
  story: {
    kicker: "THREE-STEP RITUAL",
    title: "从一捧泡沫，到一层柔润",
    description:
      "先用温水润湿面部，把洁面乳揉出绵密泡沫，轻轻按摩后冲净；再取柔肤水轻拍于面部与颈部；最后以向上推抹的方式抹匀面霜。三步走完，是一天里很短、也很完整的一段护理时间。",
    note: "雅姿焕活方案把清洁、调理、润养收进一套三件里，适合想用固定顺序完成日常基础护理的人；早晚各一次，比零散挑选单品更容易坚持。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "套装组成与核心成分",
    unit: "关键信息",
    note: "成分与规格信息整理自官方产品页与包装标示；具体成分、含量及包装版本以实物为准。",
    items: [
      {
        label: "套装组成",
        value: "洁面乳 125g + 柔肤水 200ml + 面霜 50g",
        note: "第 1 步清洁、第 2 步调理、第 3 步润养",
      },
      {
        label: "洁面乳核心",
        value: "氨基酸衍生物 + 甘油",
        note: "加水揉搓出泡沫，温和洁净",
      },
      {
        label: "柔肤水核心",
        value: "益生元 + 水解燕麦",
        note: "洁面后轻拍，帮助锁水保湿",
      },
      {
        label: "面霜核心",
        value: "玻尿酸 + 迷迭香",
        note: "向上推抹，帮助淡化细纹",
      },
      {
        label: "5 大屏障",
        value: "洁净 · 调理 · 弹韧 · 盈润 · 呵护",
        note: "对应净化、平衡、稳固、润养、防御屏障",
      },
      {
        label: "包装说明",
        value: "新旧包装随机发货",
        note: "包装换新，品质如一",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "套装组成、使用顺序、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A DAILY RENEWAL",
    title: "每天三步，把焕活留给肌肤。",
    description: "从清洁、调理到润养，让一套护理成为可以坚持的日常。",
  },
  specs: [
    { label: "商品编号", value: "40910" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿焕活方案套装" },
    {
      label: "净含量",
      value: "焕活洁面乳 125g + 焕活柔肤水 200ml + 焕活面霜 50g",
    },
    {
      label: "产品类型",
      value: "面部护理套装（洁面乳 + 柔肤水 + 面霜）",
    },
    {
      label: "套装组成",
      value:
        "第 1 步 雅姿焕活洁面乳 125g；第 2 步 雅姿焕活柔肤水 200ml；第 3 步 雅姿焕活面霜 50g",
    },
    {
      label: "主要成分",
      value:
        "洁面乳：氨基酸衍生物、甘油等；柔肤水：益生元、水解燕麦等；面霜：玻尿酸、迷迭香等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "温水润湿面部后取洁面乳揉搓出泡沫，按摩全脸再洗净；洁面后取柔肤水轻拍面部及颈部，避开眼周；最后取面霜在面部及颈部向上推抹匀开",
    },
    {
      label: "保存方法",
      value: "于干燥阴凉处储存，避免阳光直射",
    },
    {
      label: "执行标准",
      value: "洁面乳 Q/ALZG 23；柔肤水 Q/ALZG 21；面霜 Q/ALZG 22（以包装标示为准）",
    },
    { label: "包装说明", value: "新旧包装随机发货，包装换新、品质如一" },
    { label: "官方定价", value: "¥1,145.00" },
  ],
  usage:
    "早晚按 1-2-3 顺序使用。先用温水润湿面部，取适量焕活洁面乳于掌心，加水揉搓出泡沫后轻轻按摩整个脸部，再以清水洗净；洁面后取适量焕活柔肤水倒于化妆棉或手上，轻柔拍打于面部及颈部，避开眼周区域；最后取适量焕活面霜，在面部及颈部以向上推抹方式轻柔抹匀。白天在面霜之后建议搭配防晒。",
  storage: "于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。肌肤有破损、红肿或明显不适时请暂停使用。",
  suitableFor:
    "有抗初老需求、希望用一套三步完成日常清洁与基础护理的人群；官方资料显示多种肤质均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40910-set",
      name: "焕活方案套装 三件套",
      subtitle: "洁面乳 125g + 柔肤水 200ml + 面霜 50g",
      priceCny: 1145,
      netContentText: "125g + 200ml + 50g",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40910",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40911_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40911";

export const amwayProduct40911: AmwayProduct = {
  key: "amway-product-40911",
  skuCode: "40911",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "平衡",
  name: "雅姿®平衡方案套装",
  shortName: "平衡方案套装",
  subtitle: "控油细毛孔，三步哑光肌",
  description:
    "套装包含平衡洁面啫喱 125g、平衡爽肤水 200ml 与平衡啫喱乳 50g，按洁净、调理、弹韧盈润呵护三步搭配使用。洁面以氨基酸衍生物与芦荟配方，爽肤水含水粉双层吸油粉末，啫喱乳以 PCA 锌与浮游藻类配方，针对混油与偏油性肌肤常见的毛孔粗大、外油内干与水油失衡。",
  priceCny: 780,
  officialPriceCny: 780,
  salesText: "已售 416",
  collectionCount: 1672,
  badges: ["控油细毛孔", "5大屏障", "白奇亚籽"],
  galleryMode: "poster",
  theme: {
    forest: "#3f7a5c",
    forestDeep: "#26503b",
    green: "#86c4a1",
    greenSoft: "#e4f4ea",
    heroBg: "#f5fbf7",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40911_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40911_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40911_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40911_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "三步，把清爽留住",
    description:
      "从洁净、调理到弹韧盈润呵护，把一套控油方案收进三件日常护肤品里。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "一套三步，5 大屏障",
      description:
        "洁面啫喱、爽肤水、啫喱乳依次对应洁净、调理与弹韧盈润呵护，为肌肤的净化、平衡、稳固、润养、防御 5 大屏障提供日常支持。",
    },
    {
      icon: "leaf",
      title: "氨基酸洁面 + 芦荟",
      description:
        "平衡洁面啫喱以氨基酸衍生物与芦荟配方，加水揉搓出泡沫后按摩全脸，深层清洁的同时舒缓爽肤。",
    },
    {
      icon: "sparkles",
      title: "水粉双层，用前摇一摇",
      description:
        "平衡爽肤水中的白色沉淀为硅石吸油粉末，静置后呈水粉双层；摇匀后轻拍，帮助吸附油脂、细腻毛孔。",
    },
  ],
  story: {
    kicker: "BALANCE RITUAL",
    title: "出油的下午，也能保持清爽。",
    description:
      "早上用温水洗脸，揉出细密的泡沫；摇一摇爽肤水，让吸油粉末重新散开；最后薄薄抹一层啫喱乳，哑光却不紧绷。三步做完，再出门。",
    note: "混油与偏油性肌肤的困扰，常常是外油内干、毛孔显大与粘腻感并存。雅姿平衡方案套装把洁净、调理与润养放进一套流程，配合源自纽崔莱农场的白奇亚籽植粹，让日常护肤回到简单而稳定的节奏。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "信息整理自官方详情页与包装标示；具体成分、含量及包装版本以实物为准。",
    items: [
      {
        label: "套装组成",
        value: "3 件",
        note: "洁面啫喱 125g、爽肤水 200ml、啫喱乳 50g",
      },
      {
        label: "适用肌肤",
        value: "混油与偏油性",
        note: "官方 Q&A 特别提到毛孔粗大的肌肤",
      },
      {
        label: "核心植粹",
        value: "白奇亚籽",
        note: "源自纽崔莱农场，从种子到肌肤可溯源",
      },
      {
        label: "屏障支持",
        value: "5 大屏障",
        note: "净化、平衡、稳固、润养、防御",
      },
      {
        label: "使用顺序",
        value: "洁净 → 调理 → 弹韧盈润呵护",
        note: "对应洁面啫喱、爽肤水、啫喱乳",
      },
      {
        label: "控油测试",
        value: "8 小时",
        note: "199 位 20–34 岁亚洲女性，第三方实验室报告 71409",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "三件产品的使用顺序、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "CLEAR & MATTE",
    title: "清爽一点，毛孔细一点。",
    description: "每天早晚三步，把清洁、控油与润养放进同一套流程里。",
  },
  specs: [
    { label: "商品编号", value: "40911" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®平衡方案套装" },
    {
      label: "净含量",
      value: "平衡洁面啫喱 125g、平衡爽肤水 200ml、平衡啫喱乳 50g",
    },
    {
      label: "产品类型",
      value: "面部护理套装（洁面啫喱 + 爽肤水 + 啫喱乳）",
    },
    {
      label: "主要成分",
      value:
        "氨基酸衍生物、芦荟、益生元、金缕梅、PCA 锌、浮游藻类、白奇亚籽植粹等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "洁面啫喱加水揉搓出泡沫按摩全脸后洗净；爽肤水摇匀后倒于化妆棉或手心，轻拍面部与颈部，避开眼周；啫喱乳在面部及颈部以向上推抹方式抹匀",
    },
    {
      label: "保存方法",
      value: "于干燥阴凉处储存，避免阳光直射",
    },
    {
      label: "产品执行的标准编号",
      value:
        "粤G妆网备字2021119578（洁面啫喱）、粤G妆网备字2021108437（爽肤水）、粤G妆网备字2021108435（啫喱乳）",
    },
    {
      label: "产品标准号",
      value: "Q/ALZG 23、Q/ALZG 21、Q/ALZG 95",
    },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥780.00" },
  ],
  usage:
    "早晚使用。先用温水湿润面部，取适量平衡洁面啫喱于掌心，加水揉搓出泡沫，轻轻按摩整个脸部后清洗干净；再摇匀平衡爽肤水，倒于化妆棉或手上，轻柔拍打面部与颈部，避开眼周区域；最后取适量平衡啫喱乳，在面部及颈部以向上推抹方式轻柔抹匀。",
  storage: "于干燥阴凉处储存，避免阳光直射。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "官方资料显示适合混油与偏油性肌肤，尤其是毛孔粗大、外油内干、水油失衡的肌肤。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；如出现不适，请停止使用。",
  skus: [
    {
      id: "amway-artistry-balancing-set-40911",
      name: "三件套 125g + 200ml + 50g",
      subtitle: "洁净 · 调理 · 弹韧盈润呵护",
      priceCny: 780,
      netContentText: "125g + 200ml + 50g",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40911",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

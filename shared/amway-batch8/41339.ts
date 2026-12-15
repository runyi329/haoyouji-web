import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41339_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41339";

export const amwayProduct41339: AmwayProduct = {
  key: "amway-product-41339",
  skuCode: "41339",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "雅姿御妍精华液迷你装",
  shortName: "御妍精华迷你",
  subtitle: "5分钟维稳，8周淡纹",
  description:
    "以白奇亚籽蛋白肽、白奇亚籽微脂囊技术与掌状海带提取物为核心，复配油橄榄果、羽衣甘蓝叶、圣罗勒叶等植萃，定位为日常屏障修护与淡纹精华。迷你装为 3mL×2 支，早晚护肤时取适量使用，适合随身携带或初次试用。",
  priceCny: 168,
  officialPriceCny: 168,
  salesText: "已售 194",
  collectionCount: 306,
  badges: ["白奇亚籽", "微脂囊技术", "敏感肌测试"],
  galleryMode: "poster",
  theme: {
    forest: "#0e5c58",
    forestDeep: "#073d3b",
    green: "#2a9d94",
    greenSoft: "#dcf2ee",
    heroBg: "#f3fbf8",
  },
  galleryImages: Array.from(
    { length: 9 },
    (_, index) => `${AMWAY_41339_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 18 },
    (_, index) =>
      `${AMWAY_41339_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41339_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41339_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一支精华，两道修护",
    description:
      "从屏障维稳到淡纹，围绕脆弱肌肤的日常护理，早晚各一次，把修护放回护肤步骤里。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "白奇亚籽蛋白肽",
      description:
        "源自纽崔莱同源白奇亚籽，官方称其为雅姿首用的白奇亚籽蛋白肽，定位温和舒缓，帮助抵御内外刺激。",
    },
    {
      icon: "flask",
      title: "微脂囊技术 + 深海褐藻",
      description:
        "白奇亚籽微脂囊技术帮助强韧屏障、长效锁水；掌状海带提取物在体外测试条件下显示可提升 SIRT1/3/6 活性。",
    },
    {
      icon: "shield",
      title: "通过敏感肌测试",
      description:
        "配方不添加尼泊金酯类防腐剂、邻苯二甲酸盐、矿物油、硫酸盐表面活性剂与环状硅油，官方称温和无刺激。",
    },
  ],
  story: {
    kicker: "SKIN NUTRITION",
    title: "把修护，放进口袋里",
    description:
      "3mL×2 的迷你装，出差、旅行或第一次尝试时，都能把熟悉的早晚护肤步骤带上。",
    note: "雅姿御妍精华液以白奇亚籽、深海褐藻与多重植萃组成配方，官方资料将其定位为屏障修护与淡纹的日常精华；迷你装让试用与携带都更轻便。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与数据",
    unit: "关键信息",
    note: "配方与数据整理自官方详情页；实验数据来自第三方检测机构，实际效果因人而异，具体成分以包装标示为准。",
    items: [
      {
        label: "核心成分",
        value: "白奇亚籽蛋白肽",
        note: "官方称雅姿首用，定位温和舒缓",
      },
      {
        label: "屏障技术",
        value: "白奇亚籽微脂囊技术",
        note: "官方称帮助强韧屏障、增强抵御力、长效锁水",
      },
      {
        label: "淡纹成分",
        value: "掌状海带提取物",
        note: "体外测试显示 SIRT1/3/6 活性分别提升 59%、29%、22%",
      },
      {
        label: "复配植萃",
        value: "多重植物修红因子",
        note: "油橄榄果、羽衣甘蓝叶、圣罗勒叶、睡茄根、西班牙鼠尾草籽、乳酸杆菌发酵产物",
      },
      {
        label: "净含量",
        value: "3mL × 2",
        note: "迷你装两支，早晚护肤使用",
      },
      {
        label: "人体功效评价",
        value: "8 周淡纹 -21%",
        note: "37 名女性受试者 8 周人体功效评价",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、保存方式与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CALMER EVERYDAY",
    title: "先稳住屏障，再谈年轻。",
    description: "早晚各一次，把修护放进日常护肤的第五步。",
  },
  specs: [
    { label: "商品编号", value: "41339" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿御妍精华液迷你装" },
    { label: "净含量", value: "3mL×2" },
    { label: "产品类型", value: "面部精华液" },
    {
      label: "成分",
      value:
        "水、异壬酸异壬酯、1,3-丙二醇、聚二甲基硅氧烷、白柳树皮提取物等；另含掌状海带提取物、油橄榄果提取物、羽衣甘蓝叶提取物、圣罗勒叶提取物、睡茄根提取物、西班牙鼠尾草籽提取物、乳酸杆菌发酵产物等微量成分；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "清洁调肤后，取适量均匀涂抹于面部及颈部，每天早晚使用",
    },
    {
      label: "使用顺序",
      value: "柔肤水、肌底液之后，眼霜、面霜之前；早间使用后搭配防晒",
    },
    { label: "保存方法", value: "储存在阴凉干燥处，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 108" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2023474526" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥168.00" },
  ],
  usage:
    "清洁调肤后，取适量精华液均匀涂抹于面部及颈部，每天早晚使用。建议在柔肤水、肌底液之后，眼霜、面霜之前使用；早间使用后请搭配防晒。",
  storage:
    "储存在阴凉干燥处，避免阳光直射。生产批号及限期使用日期见包装。",
  warning:
    "仅限外用，避免直接触及眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方；敏感肌肤建议先在耳后或手腕内侧小范围试用。",
  suitableFor:
    "官方资料显示各种肤质均适用，可作为日常护肤精华早晚使用；尤其适合肌肤出现敏感泛红、干燥细纹等脆弱状态时持续护理。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-41339-3ml-2",
      name: "3mL × 2 迷你装",
      subtitle: "早晚使用 · 随身携带",
      priceCny: 168,
      netContentText: "3mL×2",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41339",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

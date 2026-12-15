import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41096_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41096";

export const amwayArtistryMask41096: AmwayProduct = {
  key: "amway-artistry-mask-41096",
  skuCode: "41096",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿养颜透亮双效面膜",
  shortName: "养颜透亮双效面膜",
  subtitle: "糖氧双抗，减黄更紧致",
  description:
    "以脱羧肌肽、后生元 SymReboot™ L19，搭配金钗石斛茎提取物与白奇亚籽油等植萃，帮助肌肤抵御糖化与氧化，改善暗黄、松弛的外观。超细纤维膜布承载 25mL 精华，敷 15 分钟，适合熬夜后、晒后或重要场合前的密集护理。",
  priceCny: 230,
  officialPriceCny: 230,
  salesText: "已售 2,034",
  collectionCount: 1221,
  badges: ["抗糖面膜", "敏感肌适用", "25mL × 5片"],
  galleryMode: "poster",
  theme: {
    forest: "#4a3568",
    forestDeep: "#332247",
    green: "#9478b8",
    greenSoft: "#efe8f7",
    heroBg: "#fbf8fe",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_41096_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 20 },
    (_, index) =>
      `${AMWAY_41096_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41096_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41096_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "糖氧双抗，敷出透亮与紧致",
    description:
      "从配方到膜布，为暗黄、松弛的肌肤准备的一次 15 分钟密集护理。",
  },
  highlights: [
    {
      icon: "flask",
      title: "脱羧肌肽 + 后生元",
      description:
        "脱羧肌肽分子结构更稳定、不易被酶解，帮助抵御肌肤糖化；后生元 SymReboot™ L19 舒缓泛红，强韧肌肤屏障。",
    },
    {
      icon: "leaf",
      title: "金钗石斛 + 白奇亚籽",
      description:
        "金钗石斛茎提取物与西班牙鼠尾草籽油等植萃，为肌肤补充水分与脂质，敷后柔软饱满。",
    },
    {
      icon: "droplets",
      title: "4 微米超细纤维膜布",
      description:
        "膜布纤维细至 4 微米，立体剪裁贴合面部轮廓，每片承载 25mL 精华，敷 15 分钟依然水润。",
    },
  ],
  story: {
    kicker: "DAILY RESET",
    title: "熬夜之后，给肌肤一次深呼吸",
    description:
      "洁面、调肤后取出面膜，网衬布朝外敷于面部，揭下网衬布调整贴合，静待 15 分钟取下，用指腹按摩帮助吸收。",
    note: "配方围绕抗糖与抗氧两条路径：一边帮助抵御糖化产物，一边减少自由基带来的暗沉。加班、熬夜、晒后或出行时，都可以把它当作一周数次的密集护理。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分与用法整理自官方详情页及包装标示；实际效果因人而异，具体成分以实物为准。",
    items: [
      { label: "核心成分", value: "脱羧肌肽", note: "帮助抵御肌肤糖化" },
      { label: "舒缓成分", value: "SymReboot™ L19", note: "后生元，舒缓泛红、强韧屏障" },
      { label: "植萃成分", value: "金钗石斛", note: "搭配白奇亚籽油、神经酰胺 NP 等" },
      { label: "膜布", value: "4 微米超细纤维", note: "立体剪裁，贴合面部轮廓" },
      { label: "规格", value: "25mL × 5片", note: "单片面贴膜，盒装" },
      { label: "使用时长", value: "15 分钟", note: "取下后按摩吸收，是否清洗可按习惯" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用时长、保存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A BRIGHTER MOMENT",
    title: "15 分钟，把状态敷回来。",
    description: "在熬夜、晒后或重要场合之前，给肌肤一次集中的补水与提亮护理。",
  },
  specs: [
    { label: "商品编号", value: "41096" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿养颜透亮双效面膜" },
    { label: "净含量", value: "25mL × 5片" },
    { label: "产品类型", value: "面贴膜（面膜）" },
    {
      label: "主要成分",
      value:
        "脱羧肌肽盐酸盐、乳酸杆菌发酵产物、金钗石斛茎提取物、西班牙鼠尾草籽油、神经酰胺 NP 等；完整成分以包装标示为准",
    },
    { label: "膜布", value: "4 微米超细纤维膜布" },
    {
      label: "使用方法",
      value: "网衬布朝外敷于面部，揭下网衬布调整贴合，15 分钟后取下按摩吸收",
    },
    { label: "使用频率", value: "可按肌肤状态安排；官方体验评估中每周 4 片" },
    { label: "保存方法", value: "干燥阴凉处存放，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 26" },
    { label: "执行标准编号", value: "粤G妆网备字2023034435" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥230.00" },
  ],
  usage:
    "洁面、调肤后取出面膜并展开，将网衬布朝外敷于面部，揭下网衬布并调整至贴合肌肤轮廓，静待 15 分钟后取下，用指腹轻柔按摩帮助吸收，再按日常流程进行后续保养。官方 28 天体验评估中，受访者每周使用 4 片；日常频率可按肌肤状态安排。",
  storage:
    "请将产品置于干燥阴凉处，避免阳光直射；生产批号及限期使用日期见包装标注。",
  warning:
    "仅限外用，避免直接触及眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方；肌肤有破损、红肿或明显不适时请暂停使用。",
  suitableFor:
    "有抗老需求的人群及熟龄肌均可使用；配方温和，包括敏感肌在内的各种肤质均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-artistry-mask-41096-5pcs",
      name: "25mL × 5片 盒装",
      subtitle: "糖氧双抗 · 敏感肌适用",
      priceCny: 230,
      netContentText: "25mL × 5片",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41096",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

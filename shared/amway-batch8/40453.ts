import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40453_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40453";

export const amwayProduct40453: AmwayProduct = {
  key: "amway-product-40453",
  skuCode: "40453",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿®弹润紧致面膜",
  shortName: "弹润紧致面膜",
  subtitle: "提拉紧致，一片轮廓管理",
  description:
    "以黄金复合胜肽、双分子玻尿酸与针叶樱桃精纯维C组成紧致配方，搭配高弹力双层立体膜布，横向抚纹、纵向提拉。每片 25mL 精华，敷 10–15 分钟，适合日常护肤、熬夜后与妆前的密集护理。",
  priceCny: 289,
  officialPriceCny: 289,
  salesText: "已售 1,618",
  collectionCount: 1448,
  badges: ["黄金复合胜肽", "双层立体膜布", "精纯维C"],
  galleryMode: "poster",
  theme: {
    forest: "#1b3e73",
    forestDeep: "#0c2244",
    green: "#2f6cb8",
    greenSoft: "#e7effa",
    heroBg: "#f4f8fd",
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_40453_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40453_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40453_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40453_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "一片面膜，做一次轮廓管理",
    description:
      "横向抚纹、纵向提拉：黄金复合胜肽、双分子玻尿酸与针叶樱桃精纯维C，配合双层立体膜布，把紧致护理收进 15 分钟里。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "黄金复合胜肽",
      description:
        "信号肽四肽（成分表中的乙酰基四肽-2）侧重提升肌肤内聚力、撑起轮廓；类肉毒复合双肽侧重抚平纹路、淡化细纹。",
    },
    {
      icon: "droplets",
      title: "双分子玻尿酸 + 精纯维C",
      description:
        "玻尿酸帮助锁住水分、瞬时充盈肌肤；纽崔莱针叶樱桃来源的精纯维C，为日常抗氧护理多走一步。",
    },
    {
      icon: "package",
      title: "高弹力双层立体膜布",
      description:
        "外层弹力层负责提拉，内层超导层为超细柔软纤维；小耳朵用来分辨内外侧，小翅膀帮助贴合下颌与轮廓，服帖不易变形。",
    },
  ],
  story: {
    kicker: "CONTOUR RITUAL",
    title: "敷上的 15 分钟，交给轮廓",
    description:
      "温水洁面后取出膜布，把小耳朵对准左额角贴好，再把下半部拉开、紧紧包住下巴，两侧向上提拉到太阳穴附近。静享 10–15 分钟，取下后把残留的精华用指腹按匀。",
    note: "雅姿把这张面膜定位为「脸部轮廓管理」：横向抚纹，纵向提拉。日常护肤、熬夜加班后、妆前紧塑或约会前敷一片，都是它被设计出来的场景。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "配方与用法整理自官方详情页及包装标示；测试数据来自第三方评估，实际效果因人而异；具体成分以包装标示为准。",
    items: [
      {
        label: "紧致胜肽",
        value: "黄金复合胜肽",
        note: "信号肽四肽（乙酰基四肽-2）+ 类肉毒复合双肽",
      },
      {
        label: "保湿成分",
        value: "双分子玻尿酸",
        note: "官方资料称可锁住 1000 倍水分，瞬时充盈肌肤",
      },
      {
        label: "抗氧成分",
        value: "针叶樱桃精纯维C",
        note: "纽崔莱针叶樱桃来源，官方称为抗氧「实力派」",
      },
      {
        label: "膜布结构",
        value: "双层立体膜布",
        note: "外层弹力层 + 内层超导层（超细柔软纤维）",
      },
      {
        label: "净含量",
        value: "25mL × 6 片",
        note: "每片 25mL 精华液，一盒 6 片",
      },
      {
        label: "紧致度",
        value: "+23.77%",
        note: "第三方评估：30 位 34–50 岁受访者使用 28 天后的变化",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "敷用步骤、敷用时长、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么敷",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "LIFT AND FIRM",
    title: "把轮廓，交给每周的一片。",
    description:
      "从清洁到提拉，15 分钟完成一次密集护理；取下面膜布后，把剩下的精华按进肌肤里。",
  },
  specs: [
    { label: "商品编号", value: "40453" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®弹润紧致面膜" },
    { label: "净含量", value: "25mL × 6 片/盒" },
    { label: "产品类型", value: "面贴膜（面膜类护肤品）" },
    {
      label: "核心成分",
      value:
        "黄金复合胜肽（信号肽四肽、类肉毒复合双肽）、玻尿酸、针叶樱桃精纯维C",
    },
    {
      label: "主要成分",
      value:
        "水、丁二醇、甲基葡糖醇聚醚-20、角鲨烷、苯基聚三甲基硅氧烷、聚山梨醇酯-60 等；微量成分含透明质酸钠、甘草酸二钾、红叶金虎尾（针叶樱桃）果提取物、乙酰基四肽-2、二肽二氨基丁酰苄基酰胺二乙酸盐、乙酰基八肽-3 等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "温水清洁面部后取出膜布，小耳朵对准左额角贴合，下半部包住下巴、两侧向上提拉至太阳穴附近，避开眼周；静享 10–15 分钟后取下，用指腹按摩至精华吸收",
    },
    {
      label: "膜布结构",
      value: "高弹力双层立体膜布：外层弹力层 + 内层超导层；小耳朵分辨内外侧，小翅膀塑造立体轮廓",
    },
    { label: "保存方法", value: "置于干燥阴凉处，避免阳光直射" },
    { label: "产品标准号", value: "Q/ALZG 26" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2021510356" },
    { label: "备案人", value: "安利（中国）日用品有限公司" },
    {
      label: "生产企业",
      value: "诺斯贝尔化妆品股份有限公司（生产许可证号：粤妆20160081）",
    },
    { label: "包装说明", value: "新旧包装随机发货，包装焕新、品质如一" },
    { label: "官方定价", value: "¥289.00" },
  ],
  usage:
    "温水清洁面部后取出膜布并展开，将小耳朵方向对准面部左额角，先贴合于面部上方；再把下半部拉开、紧紧包住下巴，两侧向上提拉至太阳穴附近，使其完整贴合，避开眼周区域。静享 10–15 分钟后取下面膜布，将脸上残留的精华液用指腹涂抹均匀，使精华充分吸收。日常护肤、熬夜后、妆前与约会前均可按需使用。",
  storage:
    "置于干燥阴凉处，避免阳光直射。生产批号及限期使用日期见包装标注。",
  warning:
    "仅限外用，避免直接触及眼睛；三岁以下儿童勿用。如有不适，请暂停使用。请置于儿童不易触及处。新旧包装随机发货，包装焕新、品质如一。",
  suitableFor:
    "关注面部轮廓、松弛与细纹，希望做密集紧致护理的成年人；日常护肤、熬夜加班后、妆前紧塑与约会前均可按需使用。",
  notSuitableFor:
    "三岁以下儿童勿用；对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时，请暂停使用。",
  skus: [
    {
      id: "amway-product-40453-25ml-6",
      name: "25mL × 6 片/盒",
      subtitle: "双层立体膜布 · 轮廓管理",
      priceCny: 289,
      netContentText: "25mL × 6 片",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40453",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

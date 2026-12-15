import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40470_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40470";

export const amwayPurifyingMask40470: AmwayProduct = {
  key: "amway-purifying-mask-40470",
  skuCode: "40470",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "面膜",
  name: "雅姿洁净面膜",
  shortName: "雅姿洁净面膜",
  subtitle: "7分钟净澈毛孔，清爽控油",
  description:
    "以高岭土与伊利水云母（法国泥）为清洁基底，搭配燕麦仁细粉与纽崔莱柑橘类植萃，矿泥质地光滑细腻，易推开也易洗净。洁面后薄涂全脸，停留约 7 分钟再以温水冲净，帮助净澈毛孔、带走多余油脂，敷后清爽不紧绷。",
  priceCny: 255,
  officialPriceCny: 255,
  salesText: "已售 3,595",
  collectionCount: 2427,
  badges: ["7分钟清洁", "净澈毛孔", "清爽控油"],
  galleryMode: "poster",
  theme: {
    forest: "#5b4210",
    forestDeep: "#3a2a08",
    green: "#a9761a",
    greenSoft: "#f8eed8",
    heroBg: "#fffaf0",
  },
  galleryImages: Array.from(
    { length: 12 },
    (_, index) => `${AMWAY_40470_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 14 },
    (_, index) =>
      `${AMWAY_40470_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40470_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40470_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "7 分钟，给毛孔做一次清洁",
    description:
      "高岭土与法国泥吸附残留，燕麦仁细粉与柑橘植萃兼顾温和，敷完是清爽不紧绷的干净。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "净澈毛孔，多方位吸附",
      description:
        "高岭土与伊利水云母（法国泥）组成矿泥基底，多方位吸附毛孔内的残留与多余油脂；官方实测中，94% 的受访者认同使用后肌肤得到深层清洁。",
    },
    {
      icon: "shield",
      title: "清爽控油，敷后不紧绷",
      description:
        "帮助减少肌肤油光，敷后清爽净透；96% 的受访者认同使用后油光减少，94% 认同肌肤油脂被去除，净澈油光的同时保持亲肤柔和。",
    },
    {
      icon: "leaf",
      title: "燕麦与柑橘植萃，温和收尾",
      description:
        "燕麦（AVENA SATIVA）仁细粉与纽崔莱柑橘类植萃（柑橘果提取物）搭配，矿泥质地光滑细腻，易推开、易洗净，净透不残留。",
    },
  ],
  story: {
    kicker: "CLEANSE RITUAL",
    title: "每周三到四次，留七分钟给毛孔",
    description:
      "洁面、吸干水分，指尖取一层面膜薄薄铺开，避开眼周与唇部；等七分钟，温水冲净，再接着做后面的护肤。",
    note: "清洁面膜的价值，在于把日常洁面照顾不到的地方再清一遍。高岭土与法国泥负责吸附，燕麦仁细粉与柑橘植萃负责温和，敷完不拔干，才愿意一周用上三四次。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "TEST & SPEC",
    title: "实测数据与使用节奏",
    unit: "关键信息",
    note: "数据来自第三方评估：103 位 21–50 岁受访者参与为期 14 天的体验，期间至少使用 4 次，于随访点自评所得，实际效果因人而异。",
    items: [
      { label: "净含量", value: "100g / 罐", note: "罐装，黑色罐身配金色标签" },
      { label: "单次敷用", value: "约 7 分钟", note: "待面膜干透后以温水冲净" },
      { label: "使用频率", value: "每周 3–4 次", note: "不可连续使用" },
      {
        label: "实测样本",
        value: "103 位",
        note: "21–50 岁，14 天，至少使用 4 次",
      },
      { label: "认同减少油光", value: "96%", note: "使用后自我评估" },
      {
        label: "认同去除油脂 / 深层清洁",
        value: "94% / 94%",
        note: "使用后自我评估",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用时长、使用频率、保存方式与注意事项，建议先确认。",
    usageTitle: "怎么敷",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CLEAN START",
    title: "把清洁，留给每周的七分钟。",
    description: "敷完冲净，镜子里的肌肤清爽、干净，也柔软。",
  },
  specs: [
    { label: "商品编号", value: "40470" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿洁净面膜" },
    { label: "净含量", value: "100g/罐" },
    { label: "产品类型", value: "面膜（清洁面膜）" },
    {
      label: "核心成分",
      value:
        "高岭土、伊利水云母、燕麦（AVENA SATIVA）仁细粉、柑橘（CITRUS RETICULATA）果提取物",
    },
    {
      label: "主要成分",
      value:
        "水、高岭土、甘油、燕麦（AVENA SATIVA）仁细粉、地蜡、硅酸铝镁、苯基葡糖苷、1,2-戊二醇、伊利水云母、玉米（ZEA MAYS）淀粉等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "洁面后薄涂全脸，避开眼周及唇部，停留约 7 分钟后以温水冲净",
    },
    { label: "使用频率", value: "每周 3–4 次，不可连续使用" },
    { label: "保存方法", value: "使用后保持瓶盖封闭，贮存于干燥处" },
    {
      label: "适用肤质",
      value: "各种肤质，男女均可；敏感肌建议先在耳后试用",
    },
    { label: "香调", value: "前调橙、柠檬、葡萄柚；中调水香调；尾调麝香" },
    { label: "官方定价", value: "¥255.00" },
  ],
  usage:
    "洁面后用布巾吸干水分，用指尖取适量产品薄涂于整个面部，避开眼周及唇部区域；停留约 7 分钟待面膜干透，再以温水清洗干净，随后继续其他护肤流程。每周使用 3–4 次，不可连续使用。",
  storage: "使用后请保持瓶盖封闭，贮存于干燥处。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。不可连续使用，建议每周使用 3–4 次。请置于儿童不易触及的地方。",
  suitableFor:
    "官方资料显示适合各种肤质使用，男女均可；适合关注毛孔清洁、肌肤油光与 T 区卡粉，希望日常清洁控油的人群。敏感肌人群使用前，建议先在耳后试用并等待后续结果。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；使用后如有不适，请暂停使用；眼周及唇部区域请避开。",
  skus: [
    {
      id: "amway-purifying-mask-40470-100g",
      name: "100g 正装",
      subtitle: "7分钟清洁 · 净澈毛孔",
      priceCny: 255,
      netContentText: "100g",
      unitLabel: "罐",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40470",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41410_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41410";

export const amwayAromaDiffuser41410: AmwayProduct = {
  key: "amway-aroma-diffuser-41410",
  skuCode: "41410",
  status: "preview",
  brand: "Artistry",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "Artistry 精油香薰机",
  shortName: "精油香薰机",
  subtitle: "微米细雾，暖灯静伴",
  description:
    "以 PP 机身搭配陶瓷外罩，采用微米级雾化技术，雾化颗粒约 5–7μm，搭配 ARTISTRY 单方精油使用。100ml 储水量，加一次水约可持续喷雾 8 小时，并设有睡眠氛围灯与双重缺水保护。",
  priceCny: 398,
  officialPriceCny: 398,
  salesText: "已售 47",
  collectionCount: 377,
  badges: ["微米级雾化", "陶瓷外罩", "睡眠氛围灯"],
  galleryMode: "poster",
  theme: {
    forest: "#4a3623",
    forestDeep: "#2f2115",
    green: "#b07a3f",
    greenSoft: "#f6ead8",
    heroBg: "#fbf5ec",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41410_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41410_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41410_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41410_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "让香气，在房间里慢慢散开",
    description: "一台为精油香薰打造的雾化香薰机，把细雾、暖光与安静运行放进日常。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "微米级细雾",
      description:
        "雾化颗粒约 5–7μm，官方标称平均出雾量 12ml/h，帮助精油均匀扩散，减少不必要的消耗。",
    },
    {
      icon: "sparkles",
      title: "睡眠氛围灯",
      description:
        "机身底部暖光可亮可灭，夜里留一盏柔和小灯；官方标注 38dB 低分贝运行，适合放在床头或书桌旁。",
    },
    {
      icon: "shield",
      title: "双重缺水保护",
      description:
        "换能片或感应弹簧表面没水后，3 秒内整机自动关闭进入待机状态，日常使用更省心。",
    },
  ],
  story: {
    kicker: "AROMA RITUAL",
    title: "一间屋子，一点香气，一段慢下来的时间",
    description:
      "睡前、阅读或泡澡时，滴几滴精油，看细雾从陶瓷机身里缓缓升起，暖光落在桌面上。",
    note: "ARTISTRY 精油香薰机以 PP 机身搭配陶瓷外罩，100ml 储水量，加一次水约可持续喷雾 8 小时。搭配辣薄荷、卡式乳香、真实薰衣草等单方精油，按房间大小与个人喜好调整滴数即可。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT HIGHLIGHTS",
    title: "产品要点",
    unit: "官方参数",
    note: "参数整理自官方详情图；实际雾量与运行时长因室温、湿度与精油用量而异。",
    items: [
      { label: "雾化颗粒", value: "5–7μm", note: "微米级细腻雾化" },
      { label: "出雾量", value: "12±5ml/h", note: "官方标称平均 12ml/h" },
      { label: "储水量", value: "100ml", note: "加一次水约可持续 8 小时" },
      { label: "运行噪音", value: "38dB", note: "官方标注低分贝运行" },
      { label: "机身", value: "PP + 陶瓷", note: "陶瓷外罩，直径 118.5mm" },
      { label: "安全保护", value: "双重缺水保护", note: "缺水 3 秒内自动待机" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "电源、用水、清洁与安全事项，使用前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么保养",
    warningTitle: "要注意什么",
  },
  closing: {
    kicker: "A QUIETER EVENING",
    title: "让房间，先安静下来。",
    description: "一盏暖灯，一缕细雾，把夜晚还给自己。",
  },
  specs: [
    { label: "商品编号", value: "41410" },
    { label: "品牌", value: "Artistry ARTISTRY" },
    { label: "产品名称", value: "Artistry 精油香薰机" },
    { label: "净含量", value: "1 件（储水量 100ml）" },
    { label: "产品类型", value: "精油香薰机（超声波雾化）" },
    { label: "产品型号", value: "KW059" },
    { label: "额定电压 / 功率", value: "5V / 5W" },
    { label: "雾化量", value: "12±5ml/h" },
    { label: "产品尺寸", value: "Φ118.5mm × 104.8mm" },
    { label: "产品材质", value: "PP + 陶瓷" },
    {
      label: "使用方法",
      value: "揭盖加水（自来水或矿泉水，勿用纯净水），每 100ml 水滴入 2–3 滴单方精油，最多不超过 6 滴",
    },
    {
      label: "保存方法",
      value: "干燥通风处收纳，长期不用前清洁换能片并倒出残留液",
    },
    { label: "官方定价", value: "¥398.00" },
  ],
  usage:
    "揭开陶瓷外罩，接通电源，加入不超过最高水位线的洁净自来水或矿泉水；每 100ml 水滴入 2–3 滴 ARTISTRY 单方精油（最多不超过 6 滴），盖上外罩后开启主机。",
  storage:
    "长期不用时关闭电源并拔下电源线，倒出残留液，用棉签清洁换能片，待机身干燥后收纳于干燥通风处。",
  warning:
    "本机需连接电源线使用，没有充电功能。插头松动时请勿使用，不使用时请拔下电源；如出现冒烟、异味、异音，请立即拔掉电源并联系客服。机器工作时请勿取下陶瓷外罩、向雾化腔放入异物或把手指伸入。切勿加入纯净水或酸、碱等化学品，不可用腐蚀性清洁剂擦拭外壳，不可擅自拆解。请放在儿童接触不到的地方。",
  suitableFor:
    "卧室、书房、客厅、浴室等居家空间的日常扩香，搭配 ARTISTRY 单方精油使用。",
  notSuitableFor:
    "需要无线或充电使用的场景（本机无充电功能）；家中有宠物、老年人时，滴加精油宜酌情减量。",
  skus: [
    {
      id: "amway-aroma-diffuser-41410",
      name: "香薰机 1 件",
      subtitle: "暖白陶瓷外罩 · 100ml 储水",
      priceCny: 398,
      netContentText: "1 件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41410",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH2_PREVIEW_AUTHORIZATION_NOTE,
  },
};

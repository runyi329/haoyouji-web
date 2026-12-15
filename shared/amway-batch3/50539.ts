import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_50539_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/50539";

export const amwayAirPurifier50539: AmwayProduct = {
  key: "amway-air-purifier-50539",
  skuCode: "50539",
  status: "preview",
  brand: "逸新",
  brandEn: "ATMOSPHERE",
  category: "空气净化器/配件",
  name: "升级版逸新空气净化器",
  shortName: "逸新空气净化器",
  subtitle: "细至 0.0024 微米，净在掌握",
  description:
    "升级版逸新空气净化器采用前置滤网、HEPA 高效率微粒滤网与气味滤网三层结构，HEPA 层新增高效除醛反应层，气味滤网采用 3D 龙骨结构，官方标称可滤除小至 0.0024 微米的颗粒物。5 档风速下 CADR 可达 510 立方米/小时，最大适用面积约 43 平方米，适合客厅、卧室等居家空间日常使用。",
  priceCny: 9900,
  officialPriceCny: 9900,
  salesText: "已售 2,561",
  collectionCount: 2654,
  badges: ["医护级标准", "三层滤网", "一级能效"],
  galleryMode: "poster",
  theme: {
    forest: "#12454f",
    forestDeep: "#0b2f37",
    green: "#2e8b99",
    greenSoft: "#e3f2f4",
    heroBg: "#f3f9fa",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_50539_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_50539_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_50539_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_50539_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ATMOSPHERE",
    title: "把空气，一层一层滤干净",
    description:
      "前置、HEPA 与气味滤网三层配合，从尘埃毛发到甲醛异味，各自负责一段。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "0.0024 微米滤净",
      description:
        "HEPA 高效率微粒滤网新增高效除醛反应层，官方标称可滤除小至 0.0024 微米的颗粒物，比常规滤网可滤除的最小直径小 125 倍。",
    },
    {
      icon: "shield",
      title: "三层滤网结构",
      description:
        "前置滤网拦截尘埃、毛发与棉絮；HEPA 层滤除细颗粒物；气味滤网以 3D 龙骨结构承载活性炭，吸附甲醛、二氧化硫、臭氧与常见异味。",
    },
    {
      icon: "leaf",
      title: "5 档风速，安静运行",
      description:
        "5 档风速下 CADR 可达 510 立方米/小时，1 档声响约 23.1 分贝；连接安利健康家小程序，可远程开关、调节风速并查看滤网寿命。",
    },
  ],
  story: {
    kicker: "ATMOSPHERE SKY",
    title: "回家以后，先把空气换一遍",
    description:
      "推门进屋，窗外的车流、厨房的油烟、宠物的气味还留在空气里；按下开关，机器低声运转，风从顶部缓缓送出。",
    note: "升级版逸新空气净化器以三层滤网与 5 档风速应对日常空气变化：超高速模式约 30 分钟可净化 43 平方米空间，夜间模式让机器低声运行，1 档声响约 23.1 分贝。滤网寿命可在机身指示灯或小程序中查看，按提示清洁、更换即可。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "核心参数",
    unit: "官方参数",
    note: "参数整理自官方详情图与产品手册；实际净化效果因房间面积、密闭程度与使用环境而异。",
    items: [
      { label: "CADR", value: "510 m³/h", note: "5 档风速，每分钟洁净空气 8.5m³" },
      { label: "最大适用面积", value: "约 43㎡", note: "超高速模式约 30 分钟净化" },
      { label: "过滤精度", value: "0.0024 微米", note: "HEPA 层新增高效除醛反应层" },
      { label: "额定功率", value: "45W", note: "220–240V，50/60Hz" },
      { label: "运行声响", value: "23.1 分贝", note: "1 档风速声压级" },
      { label: "机身规格", value: "47.9×39.4×82.3cm", note: "含包装，重 14.5kg" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "摆放位置、电源使用、滤网维护与保修范围，购买前请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么保养",
    warningTitle: "安全提醒",
  },
  closing: {
    kicker: "CLEAN AIR, EVERY DAY",
    title: "让家里的空气，回到清爽的样子。",
    description: "开机、调档，剩下的交给三层滤网。",
  },
  specs: [
    { label: "商品编号", value: "50539" },
    { label: "品牌", value: "逸新 ATMOSPHERE" },
    { label: "产品名称", value: "升级版逸新空气净化器" },
    { label: "净含量", value: "1 台（主机及随机配件，具体以包装清单为准）" },
    { label: "产品类型", value: "家用空气净化器（落地式）" },
    { label: "型号", value: "120539CH" },
    { label: "额定电压 / 功率", value: "220–240V，50/60Hz，45W" },
    { label: "洁净空气量", value: "CADR 510 m³/h（5 档风速）" },
    { label: "最大适用面积", value: "约 43㎡" },
    { label: "运行声响", value: "23.1–51.2 分贝（1–5 档声压级）" },
    { label: "机身规格", value: "宽 47.9cm × 厚 39.4cm × 高 82.3cm（含包装）" },
    { label: "重量", value: "14.5kg（含包装）" },
    { label: "电源线长度", value: "2.8m" },
    {
      label: "滤网结构",
      value:
        "前置滤网 + HEPA 高效率微粒滤网（新增高效除醛反应层）+ 气味滤网（3D 龙骨结构）",
    },
    {
      label: "滤网寿命",
      value:
        "HEPA 滤网 3 个月至 5 年，至少每 5 年更换 1 次；气味滤网 4–12 个月，至少每年更换 1 次",
    },
    { label: "能效等级", value: "国家一级能效" },
    {
      label: "认证标准",
      value: "医护级空气净化器 T/CAQI 266-2022（证书编号 CQC/PJ2602YH034）",
    },
    {
      label: "保修服务",
      value: "整机 5 年（购机 90 天内注册；滤网不享受免费保修），30 天购物保障",
    },
    {
      label: "使用方法",
      value:
        "置于平稳通风处，四周留出空间并避开进出风口；插电后通过顶部触控面板或安利健康家小程序开机、选择风速与模式",
    },
    {
      label: "保存方法",
      value: "长期不用时断电，清洁前置滤网并待完全干燥后装回，遮盖后存放于干燥通风处",
    },
    { label: "官方定价", value: "¥9,900.00" },
  ],
  usage:
    "将机器放在平稳、通风的地面，四周留出空间，不要贴墙或挡住进出风口；插上电源后，通过顶部触控面板或安利健康家小程序开机、选择风速与模式。人在室内时保持开启，潮湿地区及潮湿季节可全天运行，保持气流畅通，有助于滤网蓄积的湿气及时排出。",
  storage:
    "长期不用时先关机并拔下电源，清洁前置滤网，待滤网与机身完全干燥后装回；用防尘罩或包装袋遮盖，存放在干燥通风处，避免阳光直射与潮湿环境。",
  warning:
    "清洁、更换滤网或移动机器前，请先关机并拔下电源，待机器停止运转后再操作。请使用与铭牌匹配的电源插座，勿用湿手插拔插头，电源线避免受压、缠绕或靠近热源。机器不可放在浴室、水槽旁等潮湿处，也不可靠近明火、暖器或窗帘等易被吸入的物品；请勿覆盖进出风口，勿将手指、异物伸入风口。儿童应在成人看护下使用，不要攀爬或倚靠机身。机器出现异响、异味、冒烟或进水时，请立即断电并停止使用，联系安利家居科技产品服务专线 4008-333-333；请勿自行拆解或交由非指定维修点修理，以免影响保修。本机为插电即用的落地式机型，通常无需另行安装，售后与保修范围以官方说明为准。",
  suitableFor:
    "客厅、卧室、书房、儿童房等居家空间的日常空气净化；有宠物、临街、新装修或关注室内空气质量的个人与家庭可参考使用。",
  notSuitableFor:
    "浴室、厨房油烟直排处等潮湿或高油污环境；无人看管且儿童可随意触碰的场所；需要覆盖大面积开放式空间的场景，建议按房间面积与官方参数评估。",
  skus: [
    {
      id: "amway-air-purifier-50539",
      name: "逸新空气净化器 SKY1（1 台）",
      subtitle: "型号 120539CH · 三层滤网 · 5 档风速",
      priceCny: 9900,
      netContentText: "1 台",
      unitLabel: "台",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=50539",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH3_PREVIEW_AUTHORIZATION_NOTE,
  },
};

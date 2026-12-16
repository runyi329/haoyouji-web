import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41988_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41988";

export const amwayProduct41988: AmwayProduct = {
  key: "amway-product-41988",
  skuCode: "41988",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "体重管理",
  name: "体重管理-智能围度尺",
  shortName: "智能围度尺",
  subtitle: "多围测量，一键记录",
  description:
    "可用于记录腰围、胸围、臀围等身体围度，支持 cm/in 单位显示与一键确认。测量数据可在小安营养师小程序同步查看，为日常体重管理提供围度记录参考。",
  priceCny: 95,
  officialPriceCny: 95,
  salesText: "已售 38",
  collectionCount: 102,
  badges: ["多围测量", "一键记录", "小程序连接"],
  galleryMode: "poster",
  theme: {
    forest: "#7a451a",
    forestDeep: "#4a2c13",
    green: "#e57921",
    greenSoft: "#fff0df",
    heroBg: "#fff8ed",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41988_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41988_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41988_ASSET_BASE}/card.webp`,
  listImage: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41988/list-official.webp",
  highlightsCopy: {
    kicker: "WHY NUTRILITE",
    title: "把围度变化，放进日常记录",
    description:
      "从腰围到胸围、臀围，一按一拉完成测量，确认后同步至小程序。",
  },
  highlights: [
    {
      icon: "package",
      title: "一按一拉，轻松测量",
      description:
        "按压尺钩后拉出尺带，环绕测量部位，固定后收紧尺带，再按确认键确认读数。",
    },
    {
      icon: "sparkles",
      title: "多围测量，灵活切换单位",
      description:
        "可用于腰围、胸围、臀围及手臂等身体围度测量，支持 cm/in 单位切换。",
    },
    {
      icon: "heart",
      title: "连接小程序，查看记录",
      description:
        "通过小安营养师小程序连接设备，确认后的测量数据自动同步，便于回看围度记录。",
    },
  ],
  story: {
    kicker: "BODY MEASUREMENT",
    title: "一按一拉一扣一收，轻松测",
    description:
      "围绕腰围、胸围、臀围或手臂测量，按键确认后，在手机里留下记录。每一寸变化，都可以回看。",
    note: "智能围度尺采用磁感应数显卷尺设计，配合小安营养师小程序记录围度数据。它是一款日常测量工具，用于记录身体围度变化，不用于医疗诊断。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际配件及使用请以包装、说明书为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数与套装内容",
    unit: "官方资料",
    note: "配件数量与产品参数整理自官方详情长图；实际以包装标示为准。",
    items: [
      { label: "测量范围", value: "150cm / 60in", note: "支持 cm/in 两种单位" },
      { label: "分度值", value: "1mm / 0.1in", note: "按对应显示单位区分" },
      { label: "产品尺寸", value: "78 × 70 × 28mm", note: "产品型号 ER307UWB" },
      { label: "电池容量", value: "300mAh", note: "具体充电说明以说明书为准" },
      { label: "充电输入", value: "5V / 0.5A", note: "使用配套 USB-C 充电线充电" },
      { label: "套装内容", value: "4 件", note: "围度尺、USB-C 充电线、使用说明书、挂绳" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "使用前请核对套装内容，并按说明书完成测量、充电与小程序连接；USB-C 充电线仅用于充电。",
    usageTitle: "怎么测量",
    storageTitle: "怎么收纳与充电",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "A MEASURABLE EVERYDAY",
    title: "从今天开始，记录每寸变化。",
    description: "把围度放进日常记录，关注身体变化，也给自己一个可持续的管理节奏。",
  },
  specs: [
    { label: "商品编号", value: "41988" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "体重管理-智能围度尺" },
    { label: "净含量", value: "1 件（套装）" },
    { label: "产品类型", value: "智能围度尺" },
    { label: "官方包装名称", value: "纽崔莱智能围度尺" },
    { label: "产品型号", value: "ER307UWB" },
    { label: "产品尺寸", value: "78 × 70 × 28mm" },
    { label: "测量范围", value: "150cm / 60in" },
    { label: "支持单位", value: "cm / in" },
    { label: "分度值", value: "1mm / 0.1in" },
    { label: "电池容量", value: "300mAh" },
    { label: "充电输入", value: "5V / 0.5A" },
    { label: "额定功率", value: "2.5W" },
    { label: "工作温度", value: "0°C ~ 40°C（32°F ~ 104°F）" },
    { label: "工作湿度", value: "40% ~ 85%" },
    { label: "执行标准", value: "Q/IHCB07《智能卷尺》" },
    {
      label: "套装内容",
      value: "智能围度尺 × 1、USB-C 充电线 × 1、使用说明书 × 1、挂绳 × 1",
    },
    { label: "充电线用途", value: "仅用于充电，不可用于数据传输" },
    {
      label: "使用方法",
      value: "按压尺钩，拉出尺带并环绕测量部位；固定尺钩后收紧尺带，按确认键确认读数；连接小安营养师小程序同步记录",
    },
    {
      label: "保存方法",
      value: "测量后收回尺带，置于干燥处，避免重压、过度拉扯或接触尖锐物；具体以说明书为准",
    },
    { label: "官方定价", value: "¥95.00" },
  ],
  usage:
    "一按：按压尺钩；一拉：拉出尺带并环绕测量部位；一扣：将尺钩插入固定；一收：点击侧边按钮收紧尺带，最后按确认键确认测量数据。在小安营养师小程序中完成设备连接后，测量数据可自动同步。首次使用前请先阅读说明书。",
  storage:
    "测量完成后收回尺带，置于干燥处，避免重压、过度拉扯或接触尖锐物。充电时请使用配套 USB-C 充电线；该线仅用于充电，不可用于数据传输。具体充电与收纳要求以说明书为准。",
  warning:
    "本品为日常围度测量工具，不用于医疗诊断或健康判定，测量结果仅供参考。请按说明书操作，避免尺带缠绕颈部；儿童使用时需由成年人陪同。请勿自行拆解设备或使用非配套充电设备。",
  suitableFor:
    "需要在日常体重管理中记录腰围、胸围、臀围或手臂等身体围度的成年人。",
  notSuitableFor:
    "需要医疗级测量或健康诊断的场景，请使用符合相应要求的专业设备。儿童使用需由成年人陪同，并先阅读说明书。",
  skus: [
    {
      id: "amway-smart-body-measuring-ruler-41988-1",
      name: "智能围度尺套装",
      subtitle: "型号 ER307UWB · 1 件套装",
      priceCny: 95,
      netContentText: "1 件（套装）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41988",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

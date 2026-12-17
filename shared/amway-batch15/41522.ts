import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41522_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41522";

export const amwayProduct41522: AmwayProduct = {
  key: "amway-product-41522",
  skuCode: "41522",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "体重管理",
  name: "小安人体成分分析仪",
  shortName: "小安人体成分分析仪",
  subtitle: "多频测量，多人共用",
  description:
    "小安人体成分分析仪采用三频生物电阻抗测量，可输出18项身体数据指标，并支持自动识别多用户。通过小安营养师小程序完成设备连接，测量后可查看电子数据报告，便于记录不同阶段的身体数据。",
  priceCny: 3380,
  officialPriceCny: 3380,
  salesText: "已售 3",
  collectionCount: 327,
  badges: ["三频测量", "18项指标", "多人共用"],
  galleryMode: "poster",
  theme: {
    forest: "#3f6754",
    forestDeep: "#294638",
    green: "#72a94b",
    greenSoft: "#e5f1dc",
    heroBg: "#f6faf3",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_41522_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_41522_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41522_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41522_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "DAILY BODY DATA",
    title: "把日常身体数据，记录清楚",
    description:
      "三频测量、核心数据指标与电子报告，搭配多人使用记录，为日常测量提供具体的数据依据。",
  },
  highlights: [
    {
      icon: "flask",
      title: "三频测量",
      description:
        "采用5kHz、50kHz、200kHz三个频段，官方详情图标注可分别测量细胞外与细胞内水分。",
    },
    {
      icon: "sparkles",
      title: "18项核心指标",
      description:
        "官方详情图标注精选18项核心数据指标；测量后可查看电子数据报告，方便对照不同阶段的身体数据。",
    },
    {
      icon: "heart",
      title: "自动识别多用户",
      description:
        "官方详情图标注自动识别多用户、一机多人使用；通过小安营养师查看对应的测量记录。",
    },
  ],
  story: {
    kicker: "MEASURE & REVIEW",
    title: "测量之后，把数据留作记录",
    description:
      "站上秤面，握住手柄，按图示保持测量姿势；测量完成后，在小安营养师里查看这次的数据报告。",
    note: "将测量设备与电子报告放进日常记录流程，方便对照不同阶段的数据；结果仅作参考，不用于疾病诊断。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "型号、指标与测量参数",
    unit: "型号 InBody H30",
    note: "产品参数整理自官方详情图；随附配件、实际包装与使用条件以说明书及包装标示为准。",
    items: [
      { label: "测量技术", value: "三频 BIA", note: "5kHz、50kHz、200kHz 三个频段" },
      { label: "核心指标", value: "18项", note: "官方详情图标注精选18项核心数据指标" },
      { label: "电极方式", value: "4极8点", note: "接触式电极" },
      { label: "电阻抗测量", value: "15种", note: "三个频段分别对五个节段测量" },
      { label: "阻抗测量时间", value: "20秒以内", note: "产品信息栏标注的阻抗测量时间" },
      { label: "售后保修", value: "18个月", note: "自购买日起，保修范围以官方说明为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "使用前请确认适用人群、连接方式及摆放环境；请按官方图示保持测量姿势，并遵循重要禁用提示。",
    usageTitle: "怎么连接与测量",
    storageTitle: "摆放与保存",
    warningTitle: "重要禁用提示",
  },
  closing: {
    kicker: "DAILY DATA RECORDS",
    title: "把每一次测量，留在日常记录里。",
    description:
      "保持相近的测量时段与条件，在小程序里查看电子报告，方便对照不同阶段的身体数据。",
  },
  specs: [
    { label: "商品编号", value: "41522" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "小安人体成分分析仪" },
    { label: "净含量", value: "1件（官方销售规格）" },
    { label: "产品类型", value: "人体成分分析仪（家用）" },
    {
      label: "使用方法",
      value: "通过小安营养师小程序连接手机蓝牙与 Wi-Fi，按官方图示赤脚站上秤面并握持手柄，测量完成后查看电子报告",
    },
    {
      label: "保存方法",
      value: "置于室内平坦、光滑、干燥处，远离电器；不要放在地毯或软质垫面上",
    },
    { label: "官方定价", value: "¥3,380.00" },
    { label: "型号", value: "InBody H30" },
    { label: "产地", value: "韩国原装进口" },
    { label: "颜色", value: "白色" },
    { label: "电极方式", value: "4极8点接触式电极" },
    { label: "测量方法", value: "直接节段多频率生物电阻抗测试法（DSM-BIA）" },
    { label: "测量频段", value: "5kHz、50kHz、200kHz" },
    { label: "核心数据指标", value: "18项" },
    { label: "连接方式", value: "手机蓝牙、Wi-Fi；首次连接需使用小安营养师小程序" },
    { label: "阻抗测量时间", value: "20秒以内" },
    { label: "体重范围", value: "10–150kg" },
    { label: "身高范围", value: "50–300cm" },
    { label: "年龄范围", value: "18岁以上成年人" },
    { label: "产品尺寸", value: "318 × 361 × 56mm（长 × 宽 × 高）" },
    { label: "重量", value: "2.5kg" },
    { label: "显示屏", value: "2.25英寸 TFT LCD" },
    { label: "电源条件", value: "DC 6V（1.5V AA 5号电池4节）；是否随附电池以包装标示为准" },
    { label: "工作环境", value: "10–40°C，30–75% RH，70–106kPa" },
    { label: "保存环境", value: "-10–70°C，10–95% RH，50–106kPa（无凝结）" },
    { label: "防护等级", value: "IP21" },
    { label: "售后保修", value: "自购买日起18个月；保修范围以官方说明为准" },
    { label: "套装内容", value: "主机1件；随附配件及套装内容以包装标示为准" },
  ],
  usage:
    "将设备放在室内平坦、光滑且远离电器的地方，不要放在地毯或软质垫面上。微信扫描小安太阳码或搜索“小安营养师”小程序，点击按钮开机，连接手机蓝牙与 Wi-Fi。按官方图示赤脚站上秤面，确认屏幕中的识别信息，握住手柄并伸直手臂，按图示调整手部和双脚位置后完成测量；进度达到100%后，可在小程序查看电子数据报告。建议晨起排尿后测量，避免大量饮水、剧烈运动后大量出汗、佩戴首饰、生病或经期，以及久坐久站后测量；建议每天最多测量一次，并尽量保持相同的测量时段、穿着与条件。",
  storage:
    "置于室内平坦、光滑、干燥处，远离电器，不要放在地毯或软质垫面上。官方标定的保存环境为 -10–70°C、10–95% RH、50–106kPa（无凝结）。清洁维护及随附配件要求请按说明书和包装标示操作。",
  warning:
    "体内装有人工心脏起搏器（PACEMAKER）等植入式医疗器械，或患者监测装置等维持生命必需的医疗器械者，请勿使用本产品。本产品不是医疗器械，不能判断有无疾病；如需判断有无疾病，请咨询医生。测量结果仅作日常身体数据记录与参考，不用于疾病诊断。如遇连接异常或产品故障，请联系安利家居科技产品或 InBody 客服按官方说明处理。",
  suitableFor:
    "18岁以上、身高50–300cm、体重10–150kg，希望在室内平坦环境中记录日常身体成分数据的成年人。首次连接需使用手机及小安营养师小程序，连接与网络条件以设备及页面说明为准。",
  notSuitableFor:
    "体内装有心脏起搏器等植入式医疗器械或生命支持监测装置者请勿使用；18岁以下、身高或体重超出50–300cm或10–150kg范围者不适用。",
  skus: [
    {
      id: "amway-product-41522-main",
      name: "小安人体成分分析仪",
      subtitle: "InBody H30 · 三频测量 · 18项指标",
      priceCny: 3380,
      netContentText: "1件",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41522",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

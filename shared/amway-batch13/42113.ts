import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42113_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42113";

export const amwayProduct42113: AmwayProduct = {
  key: "amway-product-42113",
  skuCode: "42113",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "辅销产品",
  name: "智能肌肤检测仪",
  shortName: "肌肤检测仪",
  subtitle: "六维检测，三光谱成像",
  description:
    "采用三光谱成像，支持皮肤水分、纹理、弹力、毛孔、敏感及色斑色素六项维度检测。配合专用分析系统与手柄数据线连接兼容设备，依次拍摄指定部位后生成检测报告，主要用于日常护肤状态记录。",
  priceCny: 950,
  officialPriceCny: 950,
  salesText: "官网暂无销量数据",
  collectionCount: 32,
  badges: ["六维检测", "三光谱成像", "便携测肤"],
  galleryMode: "poster",
  theme: {
    forest: "#36434e",
    forestDeep: "#26313b",
    green: "#568397",
    greenSoft: "#eaf1f5",
    heroBg: "#f5f9fc",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42113_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_42113_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42113_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42113_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SKINRUN",
    title: "从成像到报告，记录肌肤状态",
    description:
      "六项检测维度、三光谱成像与智能分析，配合便携手柄开展日常测肤。",
  },
  highlights: [
    {
      icon: "flask",
      title: "三光谱成像",
      description:
        "通过标准白光、偏振光与紫外光进行肌肤图像采集，清晰呈现检测画面。",
    },
    {
      icon: "sparkles",
      title: "智能分析报告",
      description:
        "围绕六项肌肤维度开展检测；软件自动分析检测数据并生成专属肌肤报告，支持用户管理与同一设备上的历史数据对比。",
    },
    {
      icon: "package",
      title: "手持便携设计",
      description:
        "手柄与拍照按键采用符合人体工学的设计，可通过手柄数据线连接兼容设备，便于开展居家或外出测肤流程。",
    },
  ],
  story: {
    kicker: "DAILY SKIN CHECK",
    title: "把护肤前的状态，记录下来",
    description:
      "连接手柄，轻触面部指定点位，依次拍摄；检测完成后，通过分析系统查看肌肤状态报告。",
    note:
      "这是一款雅姿与 SKINRUN 联合的肌肤检测仪，重点在于六维状态记录与便携测肤体验。检测结果仅作日常护肤参考，不代替专业诊断；软件兼容性、配件及操作细节请以实物说明为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装及使用请以到货实物和说明书为准。",
  },
  facts: {
    kicker: "KEY FEATURES",
    title: "检测维度与连接条件",
    unit: "官方图示",
    note:
      "信息整理自官方主图与详情长图；未提供检测精度、实验数据或结果准确性的量化依据。",
    items: [
      {
        label: "皮肤水分",
        value: "检测维度",
        note: "六项肌肤检测维度之一",
      },
      {
        label: "纹理与毛孔",
        value: "纹理分析 / 毛孔状态",
        note: "分别作为独立检测维度",
      },
      {
        label: "弹力与敏感",
        value: "肌肤弹力 / 肌肤敏感",
        note: "结合检测结果查看肌肤状态",
      },
      {
        label: "色斑色素",
        value: "色素观察",
        note: "六项肌肤检测维度之一",
      },
      {
        label: "智能分析",
        value: "AI 分析",
        note: "自动分析检测数据，生成专属肌肤报告",
      },
      {
        label: "设备兼容",
        value: "专用显示器及 Android 设备",
        note: "不支持 iOS；配件是否包含显示器以包装标示为准",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本商品使用专用测肤系统，购买前请确认设备兼容性；页面未列完整配件或套装清单，具体内容以包装及说明书为准。",
    usageTitle: "怎么连接与检测",
    storageTitle: "怎么维护与存放",
    warningTitle: "使用前注意",
  },
  closing: {
    kicker: "SKIN CHECK, AT YOUR PACE",
    title: "把每一次测肤，留在日常里。",
    description: "从指定点位拍摄到检测报告，让护肤前的状态记录更有条理。",
  },
  specs: [
    { label: "商品编号", value: "42113" },
    { label: "品牌", value: "雅姿 ARTISTRY（ARTISTRY × SKINRUN）" },
    { label: "产品名称", value: "智能肌肤检测仪" },
    { label: "净含量", value: "1件（官方销售单位标示）" },
    { label: "产品类型", value: "手持肌肤检测仪" },
    {
      label: "兼容设备",
      value: "仅适配 ARTISTRY × SKINRUN 智能美肤显示器及其他 Android 系统手机、平板；iOS 系统不兼容",
    },
    {
      label: "检测维度",
      value: "皮肤水分、纹理分析、肌肤弹力、毛孔状态、肌肤敏感、色斑色素",
    },
    { label: "成像模式", value: "标准白光、偏振光、紫外光" },
    {
      label: "使用方法",
      value: "扫码下载 APP 并连接手柄数据线；净爽肌肤与双手状态下轻触指定点位拍摄；完成 3–6 项后点击综合分析获取报告",
    },
    {
      label: "配件与套装内容",
      value: "官方 PDP 未列完整包装清单；手柄数据线连接方式见详情图，是否包含显示器、支架等配件以包装及说明书为准",
    },
    {
      label: "保存方法",
      value: "使用后保持清洁干燥，妥善存放；具体保存与维护要求以说明书及包装标示为准",
    },
    { label: "官方定价", value: "¥950.00" },
  ],
  usage:
    "先扫码下载 APP，通过手柄数据线连接兼容设备，打开系统登录。在肌肤和双手净爽的状态下，探头轻触面部指定点位，依次拍摄检测；完成 3–6 项后点击“综合分析”获取结果。具体连接方式及操作步骤请以 APP 指引和说明书为准。",
  storage:
    "使用后保持清洁干燥，避免受潮，妥善存放。具体保存、清洁及维护要求请以说明书和包装标示为准。",
  warning:
    "检测结果仅作日常护肤参考，不用于医疗诊断，不能代替专业诊断。请勿将主机浸入水中，使用中避免跌落、碰撞，远离儿童单独操作。系统不支持 iOS；请先确认专用显示器或其他 Android 手机、平板等兼容条件。历史数据对比仅限同一设备，配件是否包含显示器等请以包装及说明书为准。",
  suitableFor:
    "希望记录肌肤状态、配合日常护肤交流的人群；官方图示包含居家自用、线下体验与销售辅助场景。",
  notSuitableFor:
    "使用 iOS 设备，或无法提供兼容显示器、Android 手机或平板连接条件的人群；不用于医疗诊断。",
  skus: [
    {
      id: "amway-product-42113",
      name: "一件装",
      subtitle: "手持肌肤检测仪 · 配件清单以包装标示为准",
      priceCny: 950,
      netContentText: "1件",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42113",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

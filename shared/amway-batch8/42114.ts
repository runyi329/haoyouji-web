import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42114_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42114";

export const amwayProduct42114: AmwayProduct = {
  key: "amway-product-42114",
  skuCode: "42114",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "ARTISTRY x SKINRUN智能美肤显示器",
  shortName: "智能美肤显示器",
  subtitle: "三光谱成像，六维肌肤检测",
  description:
    "ARTISTRY 与 SKINRUN 合作推出的智能美肤显示器，搭载定制皮肤智能分析系统，连接测肤仪手柄后可完成三光谱成像与 6 大肌肤维度检测，结果一键生成图文报告。64G 内存支持本机建档，会员资料、历史曲线与综合评分同屏呈现，适合居家自测与线下体验场景。",
  priceCny: 1450,
  officialPriceCny: 1450,
  salesText: "新品上架",
  collectionCount: 12,
  badges: ["三光谱成像", "6 大肌肤维度", "64G 内存"],
  galleryMode: "poster",
  theme: {
    forest: "#2f3b4c",
    forestDeep: "#1d2531",
    green: "#6f8fb8",
    greenSoft: "#e7eef6",
    heroBg: "#f5f8fb",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42114_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_42114_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42114_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42114_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY x SKINRUN",
    title: "把肌肤状态，变成一份看得懂的报告",
    description:
      "从探头取样到评分报告，测肤的每一步都在这块屏幕上完成；数据留在本机，方便下一次对照。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "三光谱成像，细节放大 50 倍",
      description:
        "标准白光观察纹理、毛孔与泛红，偏振光观察隐藏性泛红与血管，紫外光观察紫外线损伤与色素；配合 50 倍放大，探头下的肌肤细节清晰呈现。",
    },
    {
      icon: "flask",
      title: "6 大维度，智能评分",
      description:
        "皮肤水分、纹理分析、肌肤弹力、毛孔状态、肌肤敏感、色斑色素逐项检测，软件结合千万级亚洲数据库自动分析，生成专属肌肤报告。",
    },
    {
      icon: "package",
      title: "会员建档，历史数据同屏对比",
      description:
        "姓名、手机、年龄一键建档，检测记录保存在本机；同一设备上的历史曲线与综合评分可同屏对照，让护肤与产品推荐有据可依。",
    },
  ],
  story: {
    kicker: "SKIN ANALYSIS AT HOME",
    title: "先看清肌肤，再谈护理",
    description:
      "把显示器立在桌面，数据线连上测肤仪手柄，APP 打开后是一张面部示意图。肌肤与双手净爽，探头依次轻触面部指定点位，标准白光、偏振光、紫外光下的画面被逐一拍下，屏幕上慢慢拼出六边形的检测结果。",
    note: "测肤的意义不在分数本身，而在于把“感觉最近有点干”“好像有点暗”变成可以对照的记录。水分、纹理、弹力、毛孔、敏感与色素六项同屏，历史曲线留在一台设备里，下次检测就能看到变化，护理与产品选择也更有方向。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY SPECS",
    title: "检测能力与硬件要点",
    unit: "关键参数",
    note: "参数整理自官方详情长图与商品页；屏幕尺寸、重量、电池等信息官方页面未标注，以包装与说明书标示为准。",
    items: [
      {
        label: "成像光谱",
        value: "3 种",
        note: "标准白光、偏振光、紫外光",
      },
      {
        label: "检测维度",
        value: "6 项",
        note: "皮肤水分、纹理分析、肌肤弹力、毛孔状态、肌肤敏感、色斑色素",
      },
      {
        label: "图像放大",
        value: "50 倍",
        note: "放大肌肤细节，成像清晰",
      },
      {
        label: "本机内存",
        value: "64G",
        note: "官方称约可储存 10 万人次数据，按内存容量估算，实际以使用情况为准",
      },
      {
        label: "系统兼容",
        value: "Android",
        note: "测肤仪仅适配连接本显示器及其他安卓系统手机、平板；iOS 系统不兼容",
      },
      {
        label: "报告生成",
        value: "一键",
        note: "测完 3–6 项后点击“综合分析”，获取评分与状态分析",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用步骤、存放条件与兼容范围，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "SEE YOUR SKIN CLEARLY",
    title: "先看清，再护理。",
    description: "让每一次检测与推荐，都从一份清晰的肌肤报告开始。",
  },
  specs: [
    { label: "商品编号", value: "42114" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "ARTISTRY x SKINRUN智能美肤显示器" },
    { label: "净含量", value: "1 件（显示器 1 台）" },
    { label: "产品类型", value: "智能美肤显示器（肌肤检测辅助设备）" },
    { label: "存储容量", value: "64G" },
    {
      label: "成像方式",
      value: "三光谱成像：标准白光、偏振光、紫外光；图像放大 50 倍",
    },
    { label: "检测维度", value: "6 大肌肤维度：水分、纹理、弹力、毛孔、敏感、色斑色素" },
    {
      label: "兼容系统",
      value: "Android 系统手机及平板；测肤仪需连接本显示器或其他安卓设备使用，iOS 系统不兼容",
    },
    {
      label: "使用方法",
      value:
        "扫码下载 APP，用数据线连接测肤仪手柄并登录系统；保持肌肤与双手净爽，探头轻触面部指定点位依次拍摄；测完 3–6 项后点击“综合分析”生成报告",
    },
    {
      label: "保存方法",
      value: "存放于干燥通风处，避免阳光直射、高温、潮湿与剧烈震动",
    },
    { label: "官方定价", value: "¥1450.00" },
  ],
  usage:
    "第一步，扫描官方页面二维码下载 APP，用数据线连接测肤仪手柄，打开系统完成登录。第二步，在肌肤与双手净爽的状态下，用探头轻触面部指定点位，依次拍摄检测。第三步，测完 3–6 项后点击“综合分析”获取评分与状态分析；需要建档时，可在用户管理中录入姓名、手机与年龄。",
  storage:
    "存放于干燥通风处，避免阳光直射、高温、潮湿与剧烈震动；屏幕避免重压与硬物刮擦，长期不用时建议定期充电，电池与充电规格以包装及说明书标示为准。",
  warning:
    "本品为肌肤检测辅助设备，检测结果仅供日常护肤参考，不能替代皮肤科诊断。测肤仪仅适配连接本显示器及其他安卓系统手机、平板，iOS 系统不兼容。请勿自行拆机或使用非原装配件，屏幕与探头避免进水、跌落；儿童请在成人陪同下使用。配件清单、保修与使用限制以包装及说明书标示为准。",
  suitableFor:
    "希望在居家或门店场景中了解肌肤水分、纹理、弹力、毛孔、敏感与色斑状态的成年消费者，以及需要为客户建档、做前后对比与产品推荐的雅姿美容顾问。",
  notSuitableFor:
    "手边只有 iOS 设备、没有安卓手机或平板可配合的用户暂不适用；面部有破损、红肿或急性不适时请暂缓检测；对检测光源敏感者请先咨询专业人士。",
  skus: [
    {
      id: "amway-artistry-skinrun-display-42114",
      name: "智能美肤显示器",
      subtitle: "三光谱成像 · 6 大肌肤维度",
      priceCny: 1450,
      netContentText: "1 件",
      unitLabel: "台",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42114",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41552_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41552";

export const amwayProduct41552: AmwayProduct = {
  key: "amway-product-41552",
  skuCode: "41552",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "秀发护理",
  name: "丝婷净护二合一洗发露 280ml",
  shortName: "丝婷懒人瓶",
  subtitle: "洗发即护发，1步全搞定",
  description:
    "丝婷净护二合一洗发露280mL，采用暖砂色懒人瓶包装，标签标示各种发质适用。添加纽崔莱同源南瓜籽油，搭配植萃复配玻尿酸等成分；取适量揉搓出泡沫，清洁头皮与发丝后温水冲净，将洗发与护发放进日常一步中。",
  priceCny: 75,
  officialPriceCny: 75,
  salesText: "官网参考销量 7,388 件",
  collectionCount: 0,
  badges: ["二合一洗护", "各种发质适用", "280mL"],
  galleryMode: "product",
  theme: {
    forest: "#686353",
    forestDeep: "#403c30",
    green: "#8b8063",
    greenSoft: "#f1efe5",
    heroBg: "#f7f5ed",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41552_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_41552_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41552_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "一步洗护",
    title: "洗发与护发，收进同一次日常",
    description:
      "这款280mL懒人瓶采用二合一洗发露设计，标签标示各种发质适用。把日常洗护的步骤简化，也保留对头皮和发丝的温和照顾。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "南瓜籽油添加",
      description:
        "官方详情标示添加纽崔莱同源南瓜籽油；与柔顺、易打理的日常使用体验相结合，不改变原有洗发步骤。",
    },
    {
      icon: "leaf",
      title: "植萃复配玻尿酸",
      description:
        "官方详情标示植萃复配玻尿酸，包含大分子玻尿酸；天然植萃主要指葵花籽复合精萃，具体含量以包装标示为准。",
    },
    {
      icon: "shield",
      title: "发丝焕芯科技",
      description:
        "官方详情介绍内重构、中紧实与植物蛋白护理：重构受损发芯、补充细胞膜间复合物，并在发丝表层形成蛋白修护膜。",
    },
  ],
  story: {
    kicker: "懒人瓶的日常",
    title: "让洗护，回到简单的节奏",
    description:
      "二合一洗发露、280mL便携规格，洗头时少一次来回取用。适合忙碌日常里，想保留洗护仪式感的你。",
    note:
      "包装采用暖砂色。官方设计说明以燕麦与砂岩的天然肌理为灵感：取自砂岩的洁净感，借燕麦的柔顺光泽，让日常洗护的视觉表达更温和、安静。",
    captionLabel: "官方产品与包装资料",
    captionNote:
      "名称、规格、用法及成分信息整理自安利云购官方商品页与提供的包装实拍；完整配料、贮存条件及具体使用限制以实物包装标示为准。",
  },
  facts: {
    kicker: "成分与规格",
    title: "这瓶懒人瓶，有哪些信息",
    unit: "关键成分 · 280mL",
    note:
      "本品为洗护类产品，所提供图片未见营养成分表，不列示食品营养数值。以下为官方详情明确展示的关键成分与规格，非完整配料表；顺序和含量以包装标示为准。",
    items: [
      {
        label: "南瓜籽油",
        value: "纽崔莱同源",
        note: "官方详情标示添加，非南瓜籽食用产品",
      },
      {
        label: "植萃复配玻尿酸",
        value: "大分子玻尿酸",
        note: "天然植萃主要指葵花籽复合精萃",
      },
      {
        label: "细胞膜间复合物",
        value: "官方详情标示补充",
        note: "配合发丝焕芯科技的护理介绍",
      },
      {
        label: "植物蛋白",
        value: "官方详情标示特别添加",
        note: "用于发丝表层护理介绍",
      },
      {
        label: "包装规格",
        value: "280mL",
        note: "本商品仅整理SKU 41552的280mL规格",
      },
      {
        label: "适用发质",
        value: "各种发质",
        note: "包装与官方详情标示；特殊使用限制以实物为准",
      },
    ],
  },
  notice: {
    kicker: "购买前请确认",
    title: "使用与保存说明",
    description:
      "用法参考官方使用问答；保存条件、完整配料及特殊使用限制请核对实物包装标示。",
    usageTitle: "怎么洗",
    storageTitle: "怎么存",
    warningTitle: "使用提醒",
  },
  closing: {
    kicker: "把洗护交给日常",
    title: "洗发即护发，轻松完成一步。",
    description:
      "280mL懒人瓶，适合日常洗护；使用时按发量取适量，揉搓出泡沫后清洁头皮与发丝，再用温水冲净。",
  },
  usage:
    "先用温水浸湿头皮和发丝，取适量净护二合一洗发露于手心，揉搓出绵密泡沫后覆盖头皮和发丝，以指腹打圈按摩头皮，后用温水冲净泡沫。使用频率可根据个人需求调整。",
  storage: "贮存条件以包装实物标示为准。",
  warning:
    "本品为日常洗护产品，不能替代药物治疗。如使用后出现不适，请停止使用并咨询专业人士。标签未明确展示的禁用人群、发质及成分限制，请核对包装标示。官方详情中的顺滑度、光泽度等百分比为实验室或受试者评估结果，实际效果因个人发质、使用方式及环境条件而异，不作为功效保证。",
  suitableFor:
    "包装及官方详情标示各种发质适用，适合希望将洗发与护发合并到日常步骤中的用户。标签未标示年龄限制，具体适用情况请结合个人发质与成分耐受情况确认。",
  notSuitableFor:
    "所提供包装图片未明确标示禁用人群或发质，不能据此认定无使用禁忌；请核对完整配料与包装警示，成分敏感或不确定是否适用时先确认后再使用。",
  specs: [
    { label: "商品编号", value: "41552" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷净护二合一洗发露 280ml" },
    { label: "净含量", value: "280mL" },
    { label: "包装规格", value: "280mL懒人瓶，暖砂色" },
    {
      label: "产品类型",
      value: "二合一洗发露（包装名称及官方备案信息支持）；具体产品分类标示以实物为准",
    },
    { label: "产品执行的标准编号", value: "粤G妆网备字2024201915" },
    { label: "适用发质", value: "各种发质（包装及官方详情标示）" },
    {
      label: "关键成分",
      value:
        "纽崔莱同源南瓜籽油、植萃复配玻尿酸（含大分子玻尿酸）、葵花籽复合精萃、植物蛋白、细胞膜间复合物；完整配料与含量以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "温水浸湿头皮与发丝，取适量揉搓出泡沫，覆盖头皮和发丝，以指腹打圈按摩后用温水冲净；频率按个人需求调整",
    },
    { label: "贮存条件", value: "以包装实物标示为准" },
    { label: "保质期", value: "以包装实物标示为准" },
    { label: "不适宜人群", value: "所提供图片未明确标示；请以包装标示为准" },
    { label: "官方当前价", value: "¥75.00/瓶（280mL）" },
  ],
  skus: [
    {
      id: "amway-product-41552-280ml",
      name: "280mL 懒人瓶",
      subtitle: "丝婷净护二合一洗发露 · 各种发质适用",
      priceCny: 75,
      netContentText: "280mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41552",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

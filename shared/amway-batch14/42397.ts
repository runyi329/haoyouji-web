import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42397_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42397";

export const amwayProduct42397: AmwayProduct = {
  key: "amway-product-42397",
  skuCode: "42397",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "雅姿千金星悦氛围音箱",
  shortName: "星悦音箱",
  subtitle: "柔暖月光，双闹钟相伴",
  description:
    "以月球造型灯体搭配自然声效与轻音乐，提供暖光、彩光及16档音量调节；可设置双闹钟、贪睡模式与3档自由定时。按键采用分区设计，支持先光后声的唤醒设置；使用时需自行搭配匹配的9V电源适配器。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "已售 18",
  collectionCount: 22,
  badges: ["3档暖光", "多重声效", "双闹钟"],
  galleryMode: "poster",
  theme: {
    forest: "#5b4637",
    forestDeep: "#392c24",
    green: "#b58a51",
    greenSoft: "#eee5d7",
    heroBg: "#faf6ed",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42397_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_42397_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42397_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42397_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "月光与声音，陪伴居家时光",
    description:
      "月球灯体搭配多重自然声效，以分区按键调节灯光、声音与闹钟，让床头、护肤或瑜伽时刻多一份从容。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "3档暖光，多种彩光",
      description:
        "月球造型灯体支持3档暖光随心调，并提供多种彩光。官方图示同时展示0%、30%、65%、100%亮度设置。",
    },
    {
      icon: "heart",
      title: "自然声效与轻音乐",
      description:
        "提供鸟鸣、溪流、篝火、雷雨、风扇、海浪、细雨等声效，以及两段轻音乐与滴答声；支持16档音量调节。",
    },
    {
      icon: "shield",
      title: "双闹钟与先光后声",
      description:
        "可设置双闹钟，自带贪睡模式。官方说明闹钟可提前10分钟渐亮灯光，模拟日出过程，随后以声音唤醒。",
    },
  ],
  story: {
    kicker: "AMBIENT DAILY MOMENTS",
    title: "把暖光与自然声，放进居家片刻",
    description:
      "床头亮起一团柔暖月光，配上自然声效或轻音乐；在居家护肤与瑜伽时光里，让灯光和声音按自己的节奏相伴。",
    note: "星悦氛围音箱将月球灯体、自然声效与时钟闹钟组合在一起，支持3档自由定时。它需要自行搭配9V电源适配器；具体配件、设置步骤与保存方式，请以包装和说明书为准。",
    captionLabel: "官方产品资料",
    captionNote:
      "以下图文整理自安利云购官方商品页，实际包装与配件以到货实物为准；官方宣传人物为 AI 生成示意。",
  },
  facts: {
    kicker: "KEY FEATURES",
    title: "灯光、声音与唤醒设置",
    unit: "功能配置",
    note: "功能整理自官方详情图；定时档位时长、适配器插头规格及其他未列明参数，请以说明书和包装标示为准。",
    items: [
      {
        label: "暖光调节",
        value: "3档",
        note: "3档暖光随心调，多种彩光随心搭",
      },
      {
        label: "音量调节",
        value: "16档",
        note: "顶部按键采用分区设计",
      },
      {
        label: "自然声效",
        value: "多重声境",
        note: "包括鸟鸣、溪流、篝火、雷雨、风扇、海浪、细雨等",
      },
      {
        label: "轻音乐",
        value: "两段",
        note: "官方音效图示列有轻音乐*2及滴答声",
      },
      {
        label: "自由定时",
        value: "3档",
        note: "定时时长以说明书或控制面板标示为准",
      },
      {
        label: "双闹钟唤醒",
        value: "提前10分钟亮灯",
        note: "模拟日出渐亮，先光后声；自带贪睡模式",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本页展示官方标准定价¥368。官方详情另列示¥188换购价，并注明需在订单中购买雅姿超萃菁纯精华油；该条件不适用于直接购买音箱，换购活动与库存请以安利官方说明为准。",
    usageTitle: "怎么连接与设置",
    storageTitle: "收纳与保存",
    warningTitle: "电源配件注意",
  },
  closing: {
    kicker: "A WARMER EVERYDAY",
    title: "让柔暖月光，留在日常里。",
    description:
      "睡前调好灯光与声音，清晨用渐亮灯光与闹钟开启新一天；先确认电源适配器，再享受居家片刻。",
  },
  specs: [
    { label: "商品编号", value: "42397" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿千金星悦氛围音箱" },
    { label: "净含量", value: "1件（按官方销售单位）" },
    { label: "产品类型", value: "氛围音箱" },
    {
      label: "使用方法",
      value: "分区按键操作；灯光、音量、定时及闹钟设置以说明书和面板标示为准",
    },
    {
      label: "保存方法",
      value: "按说明书要求收纳保存；具体保存方式以包装和说明书标示为准",
    },
    { label: "官方定价", value: "¥368.00" },
    {
      label: "电源配件",
      value: "需自行搭配9V电源适配器（9V插座头），并持续通电使用",
    },
    {
      label: "适配要求",
      value: "确保适配器插头规格与音响电源接口相匹配；其他电气参数以说明书标示为准",
    },
    { label: "灯光功能", value: "3档暖光调节，多种彩光可选" },
    {
      label: "声效功能",
      value: "多重自然声效、两段轻音乐及滴答声；16档音量调节",
    },
    {
      label: "定时与闹钟",
      value: "3档自由定时，双闹钟，自带贪睡模式；定时时长以说明书标示为准",
    },
    {
      label: "唤醒设置",
      value: "模拟日出渐亮，比闹钟时间提前10分钟亮灯，先光后声",
    },
    {
      label: "操作方式",
      value: "顶部按键分区设计，各功能独立划分",
    },
    {
      label: "配件与包装",
      value: "销售单位为1件；随附配件及其他包装内容以实物标示为准",
    },
  ],
  usage:
    "使用时请自行搭配9V电源适配器（9V插座头），确认插头规格与音响电源接口相匹配，并持续通电使用。通过顶部分区按键操作灯光、音量、定时及闹钟；各功能的具体设置步骤，以说明书和控制面板标示为准。",
  storage:
    "未使用时，请按产品说明书要求收纳与保存。官方详情未列明具体清洁、收纳或长期保存方法，请勿按未经确认的方式操作。",
  warning:
    "音箱需自行搭配9V电源适配器，使用非9V适配器可能导致无法开机，甚至损坏设备。请先确认插头规格与音响电源接口相匹配，再连接使用。官方图示未列明随附适配器、充电线等配件，实际配件与套装内容以包装标示为准；其他安全使用要求请遵循说明书。",
  suitableFor:
    "希望在卧室床头、居家护肤或冥想瑜伽时，搭配暖光与自然声效使用的人群。",
  notSuitableFor:
    "官方资料未列明特定不适宜人群。无法确认9V电源适配器与电源接口匹配，或不符合说明书使用要求时，请先确认后再使用。",
  skus: [
    {
      id: "amway-product-42397-1",
      name: "星悦氛围音箱 1件",
      subtitle: "3档暖光 · 多重声效 · 双闹钟",
      priceCny: 368,
      netContentText: "1件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42397",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

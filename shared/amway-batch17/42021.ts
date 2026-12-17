import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42021_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42021";

export const amwayProduct42021: AmwayProduct = {
  key: "amway-product-42021",
  skuCode: "42021",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "营养早餐",
  name: "吨吨随行榨汁杯",
  shortName: "吨吨随行榨汁杯",
  subtitle: "随行搅拌，一杯早餐搭档",
  description:
    "以食品级 PET 杯身与 14 叶精钢刀头配合搅拌，带有可视电量和容量刻度；可加入食材与饮用水搅打饮品，适用于早餐、外出与聚会分享等日常场景。",
  priceCny: 158,
  officialPriceCny: 158,
  salesText: "官网暂无销量数据",
  collectionCount: 953,
  badges: ["1L 容量", "14叶刀头", "IPX6 防水"],
  galleryMode: "poster",
  theme: {
    forest: "#365b45",
    forestDeep: "#234332",
    green: "#568265",
    greenSoft: "#e9f1e4",
    heroBg: "#faf9f0",
  },
  galleryImages: Array.from(
    { length: 3 },
    (_, index) => `${AMWAY_42021_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_42021_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42021_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42021_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "MORNING NUTRITION",
    title: "食材入杯，轻松搅打",
    description:
      "从早餐饮品到外出分享，杯身容量、搅打容量和操作细节分开说明，按日常需要准备一杯。",
  },
  highlights: [
    {
      icon: "package",
      title: "1L 杯身容量",
      description:
        "最大水位 1000mL，搅打容量为 250–500mL；请按杯身容量线控制食材与饮用水用量。",
    },
    {
      icon: "flask",
      title: "14叶精钢刀头",
      description:
        "采用 14 叶精钢刀头多维搅打；搅打食材建议大小约 1.5cm × 1.5cm，具体按食材情况处理。",
    },
    {
      icon: "shield",
      title: "可视电量与容量刻度",
      description:
        "官方标示 IPX6 级防水，并配备可视电量与容量刻度，帮助查看电量与冲泡比例。",
    },
  ],
  story: {
    kicker: "MORNING ROUTINE",
    title: "把早餐饮品，放进一杯里",
    description:
      "早晨准备食材与饮用水，拧好杯盖后按说明搅打，完成后再使用饮用盖。外出或聚会时，一杯饮品也便于按需分享。",
    note: "这款榨汁杯的 1L 为杯身容量，最大水位 1000mL；搅打容量为 250–500mL，不是每次可搅打 1L 食材。使用时请先确认食材大小与容量线，并按产品说明操作。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY NUMBERS",
    title: "杯身容量与搅拌参数",
    unit: "官方产品信息",
    note: "参数整理自官方详情长图产品信息页；随附配件与包装版本以到货实物及包装标示为准。",
    items: [
      { label: "最大水位", value: "1000mL", note: "对应 1L 杯身容量" },
      { label: "搅打容量", value: "250–500mL", note: "最小 250mL，最大 500mL" },
      { label: "刀头", value: "14叶精钢刀头", note: "官方标示为多维搅打" },
      { label: "电机转速", value: "18000rpm", note: "官方产品信息页标注" },
      { label: "工作电压", value: "7.4V ⎓", note: "官方产品信息页标注" },
      { label: "产品尺寸", value: "119 × 115 × 277mm", note: "官方产品信息页标注" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "请先确认杯身容量与搅打容量的区别，并遵守食材大小和热水使用限制；官方页面当前显示缺货，实际供应状态以官方页面为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么清洁与保存",
    warningTitle: "使用安全注意",
  },
  closing: {
    kicker: "A CUP FOR MORNING",
    title: "准备一杯，开启早餐时光。",
    description:
      "把食材与饮用水放入杯中，按说明搅打；日常饮品准备，也从清晰的容量刻度开始。",
  },
  specs: [
    { label: "商品编号", value: "42021" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "吨吨随行榨汁杯" },
    { label: "包装标示名称", value: "纽崔莱吨吨随行榨汁杯" },
    { label: "净含量", value: "主机 1 件；随附配件与套装内容以包装标示为准" },
    { label: "产品类型", value: "随行榨汁杯" },
    { label: "产品型号", value: "341057CH" },
    { label: "杯身容量", value: "1L（最大水位 1000mL）" },
    { label: "搅打容量", value: "最小 250mL；最大 500mL" },
    { label: "刀头", value: "14叶精钢刀头" },
    { label: "电机转速", value: "18000rpm" },
    { label: "工作电压", value: "7.4V ⎓" },
    { label: "产品尺寸", value: "119 × 115 × 277mm" },
    { label: "杯身材质", value: "食品级 PET" },
    { label: "防水标示", value: "IPX6 级" },
    {
      label: "充电与续航",
      value: "充电 5 小时；官方标注满电可榨 8 杯，混合食材因负载增加续航可能缩短",
    },
    {
      label: "使用方法",
      value: "放入食材与饮用水，食材建议大小约 1.5cm × 1.5cm；拧紧并对齐杯盖，按图示意倒置机身，双击按钮开始搅打",
    },
    {
      label: "保存方法",
      value: "搅打完成后请断电清洗；清洁与保存细节以产品说明书及包装标示为准",
    },
    {
      label: "热水使用限制",
      value: "禁止使用 60°C 及以上热水清洗杯身、搅打食物、微波炉加热或消毒",
    },
    {
      label: "官方供应状态",
      value: "官方页面当前显示缺货；实际供应状态以官方页面为准",
    },
    { label: "官方定价", value: "¥158.00" },
  ],
  usage:
    "放入食材与饮用水，食材建议大小约 1.5cm × 1.5cm；拧紧并对齐杯盖，按官方图示意倒置机身，双击按钮开始搅打，搅打完成后请断电清洗。食材与饮用水不要超过杯身搅打容量线，具体操作请按产品说明进行。",
  storage:
    "搅打完成后请断电清洗。其他清洁、收纳与保养要求请按产品说明书及包装标示操作。",
  warning:
    "禁止使用 60°C 及以上热水清洗杯身、搅打食物、微波炉加热或消毒，以免杯体过热变形损坏，或高速搅打引发内部压力升高而造成人身伤害。食材与饮用水不要超过杯身搅打容量线；食材建议大小约 1.5cm × 1.5cm。请按产品说明及包装标示使用。",
  suitableFor: "希望在日常早餐、外出或聚会场景，使用食材与饮用水制作搅拌饮品的人群。",
  notSuitableFor: "需要加热、烹饪，或无法遵守容量限制与 60°C 及以上热水禁令的使用场景，不适用本品。",
  skus: [
    {
      id: "amway-product-42021-main",
      name: "吨吨随行榨汁杯 · 主机 1 件",
      subtitle: "1L 杯身容量 · 250–500mL 搅打容量",
      priceCny: 158,
      netContentText: "主机 1 件；随附配件与套装内容以包装标示为准",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42021",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH17_PREVIEW_AUTHORIZATION_NOTE,
  },
};

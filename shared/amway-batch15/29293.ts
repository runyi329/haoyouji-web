import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_29293_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/29293";

export const amwayProduct29293: AmwayProduct = {
  key: "amway-product-29293",
  skuCode: "29293",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "爱美女士",
  name: "纽崔莱胶原蛋白肽饮品",
  shortName: "纽崔莱®胶原蛋白肽饮品",
  subtitle: "小分子肽，动植物双肽",
  description:
    "以海洋鱼低聚肽粉与大豆肽粉为双肽原料，搭配杭菊提取物，每盒30包，每包5g。独立小包装便于温水冲调，适合按包装标示安排日常饮用。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "已售 24352",
  collectionCount: 10310,
  badges: ["小分子活性肽", "动植物双肽", "有机杭菊"],
  galleryMode: "poster",
  theme: {
    forest: "#854846",
    forestDeep: "#633735",
    green: "#b65f63",
    greenSoft: "#f7e4df",
    heroBg: "#fff6f3",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_29293_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_29293_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_29293_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_29293_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "NUTRILITE PEPTIDE",
    title: "把双肽原料，装进独立小包装",
    description:
      "海洋鱼低聚肽粉与大豆肽粉组成双肽原料，搭配杭菊提取物；每包5g，用温水冲调，步骤清晰。",
  },
  highlights: [
    {
      icon: "flask",
      title: "小分子活性肽",
      description:
        "官方包装以“小分子活性肽”描述肽原料，详情图标注分子量300–850；具体参数与含量以包装标示为准。",
    },
    {
      icon: "leaf",
      title: "动植物双肽组合",
      description:
        "选用海洋鱼低聚肽粉与大豆肽粉，搭配杭菊提取物，组成产品标示的双肽原料组合。",
    },
    {
      icon: "droplets",
      title: "独立条包，温水冲调",
      description:
        "每包5g，倒入杯中，加入100–150毫升温开水，搅匀后饮用；每日食用建议以包装标示为准。",
    },
  ],
  story: {
    kicker: "A DAILY DRINK MOMENT",
    title: "早餐旁或晚间，留一杯冲调时间",
    description:
      "取出一条独立包装，倒入杯中，加入100–150毫升温开水，搅匀后饮用，把这份饮品放进日常。",
    note:
      "这款产品以双肽原料搭配杭菊提取物，采用5g独立小包装，每盒30包；让日常饮用少一点准备步骤。具体配料、食用频次与包装版本请以到货实物标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "NUTRITION FACTS",
    title: "官方每100g营养表",
    unit: "每100g",
    note:
      "数据整理自官方产品信息图；此处为每100g标示值，并非每包5g含量。具体营养数据以包装标示为准。",
    items: [
      { label: "能量", value: "1496kJ", note: "每100g；营养素参考值18%" },
      { label: "蛋白质", value: "48.0g", note: "每100g；营养素参考值80%" },
      { label: "脂肪", value: "0g", note: "每100g；营养素参考值0%" },
      { label: "碳水化合物", value: "40.0g", note: "每100g；营养素参考值13%" },
      { label: "钠", value: "800mg", note: "每100g；营养素参考值40%" },
      { label: "净含量", value: "5g×30包", note: "每盒30包，每包5g" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "冲调水量、储存条件与食品边界，请先确认；具体配料、食用量及包装版本以到货实物标示为准。",
    usageTitle: "怎么冲",
    storageTitle: "怎么存",
    warningTitle: "食品边界",
  },
  closing: {
    kicker: "A CUP OF EVERYDAY",
    title: "给日常，一杯温水冲调。",
    description:
      "5g独立小包装，每盒30包；按包装标示安排饮用，把冲调步骤放进早餐旁或晚间日常。",
  },
  specs: [
    { label: "商品编号", value: "29293" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱胶原蛋白肽饮品" },
    { label: "净含量", value: "5g/包×30包" },
    { label: "产品类型", value: "饮品（独立小包装）" },
    {
      label: "主要原料",
      value:
        "海洋鱼低聚肽粉、大豆肽粉、杭菊提取物；完整配料与各成分含量以包装标示为准",
    },
    {
      label: "其他配料",
      value:
        "木糖醇、柠檬酸、食品用香精（梨味、菠萝味、桃子味）、甜菊糖苷等；完整配料以包装标示为准",
    },
    {
      label: "每100g营养数据",
      value:
        "能量1496kJ、蛋白质48.0g、脂肪0g、碳水化合物40.0g、钠800mg；均为官方每100g标示值",
    },
    {
      label: "使用方法",
      value:
        "每包倒入杯中，加入100–150毫升温开水，搅匀后饮用；每日可饮用1次，每次食用1–2包为宜",
    },
    {
      label: "保存方法",
      value:
        "冷藏或30℃以下阴凉干燥处保存，每包开封后请立即食用；具体以包装标示为准",
    },
    { label: "保质期", value: "24个月" },
    {
      label: "注意事项",
      value:
        "本品为食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品；请置于儿童触及不到的地方",
    },
    { label: "官方定价", value: "¥368.00" },
  ],
  usage:
    "每包倒入杯中，加入100–150毫升温开水，搅匀后饮用。官方建议每日可饮用1次，每次食用1–2包为宜；也可在早餐旁或晚间场景饮用，具体食用安排以包装标示为准。",
  storage:
    "冷藏或30℃以下阴凉干燥处保存，每包开封后请立即食用。请置于儿童触及不到的地方；生产日期、保质期与具体贮存要求以包装标示为准。",
  warning:
    "本品为食品，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。请按包装标示食用；对本品成分过敏者不宜食用，如需特殊医学用途配方食品，请勿以本品替代。请置于儿童触及不到的地方。页面中的营养科普不作为产品功效承诺。",
  suitableFor:
    "希望日常选择独立小包装饮品、按包装标示安排冲调饮用的人群；具体适宜人群以包装标示为准。",
  notSuitableFor:
    "对本品成分过敏者不宜食用；需要特殊医学用途配方食品、婴幼儿配方食品或保健食品的人群，不能将本品作为上述特殊食品的替代品。",
  skus: [
    {
      id: "amway-product-29293-5g-30",
      name: "5g/包×30包",
      subtitle: "双肽原料 · 杭菊提取物 · 独立小包装",
      priceCny: 368,
      netContentText: "5g/包×30包",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=29293",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

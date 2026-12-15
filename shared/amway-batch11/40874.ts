import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40874_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40874";

export const amwayProduct40874: AmwayProduct = {
  key: "amway-product-40874",
  skuCode: "40874",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "营养健康",
  name: "纽崔莱汉本萃葆明饮品30条装",
  shortName: "汉本萃葆明饮品",
  subtitle: "汉方灵感与草本原料，独立条包方便携带",
  description:
    "纽崔莱汉本萃葆明饮品为普通食品，盒装30包，每包10g。官方资料介绍其配方灵感来自汉方《杞菊地黄丸》，并列出杭菊、枸杞、黑加仑、叶黄素酯及玉米黄质等原料或成分。独立条包撕开即食；本品不具有疾病治疗、预防或保健功能，产品资料中的原料科普不代表产品功效。",
  priceCny: 368,
  officialPriceCny: 368,
  salesText: "官网参考价 ¥368",
  collectionCount: 0,
  badges: ["30包独立条装", "每包10g", "普通食品"],
  galleryMode: "product",
  theme: {
    forest: "#9b6b19",
    forestDeep: "#66440f",
    green: "#bd861e",
    greenSoft: "#fbf2dd",
    heroBg: "#fffaf0",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40874_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40874_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40874_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "产品特点",
    title: "汉方灵感，独立条包装",
    description:
      "30条小包装，每包10g；按包装说明每包开封后立即食用，方便随身携带。",
  },
  highlights: [
    {
      icon: "package",
      title: "独立条包",
      description:
        "一盒30包，每包净含量10g。撕开单包即可食用，无需冲调；开封后应立即食用。",
    },
    {
      icon: "leaf",
      title: "多种植物来源原料",
      description:
        "官方配料标示含混合莓果粉、杭菊提取物和枸杞提取物；配方还标示叶黄素酯与玉米黄质。具体原料组成以包装配料表为准。",
    },
    {
      icon: "sparkles",
      title: "汉方灵感配方",
      description:
        "官方详情以《杞菊地黄丸》作为配方灵感来源介绍。本品为普通食品，不能据此理解为药品或具有疾病预防、治疗或保健功能。",
    },
  ],
  story: {
    kicker: "随身一条",
    title: "小包装设计，食用步骤简单",
    description:
      "独立条包适合收纳与携带。食用前撕开包装，按产品标签所示直接食用；无需把商品中的体验描述理解为健康功效承诺。",
    note:
      "商品为纽崔莱汉本萃葆明饮品30条装，净含量10g/包×30包。官方资料所示配方及包装可能因批次更新；图片文字说明以到货实物标签为准。详情页明确说明本品为普通食品，不具有疾病治疗、预防或保健功能。",
    captionLabel: "官方商品资料",
    captionNote:
      "产品信息整理自安利云购官方商品详情、包装信息及本 SKU 全部商品图和详情图；包装换新期间请以实际收货包装及标签为准。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "规格、配方与营养标示",
    unit: "10g/包 × 30包",
    note:
      "以下配料与营养数据按官方包装图片读取；营养数据按每100g标示，不等同于单包数据。",
    items: [
      {
        label: "净含量",
        value: "10g/包 × 30包",
        note: "一盒30包独立包装",
      },
      {
        label: "配料概览",
        value: "混合莓果粉、叶黄素酯、玉米黄质、黑加仑果粉、杭菊提取物、枸杞提取物",
        note: "另含水、抗性糊精、赤藓糖醇及麦芽糊精等；完整配料及添加量以包装标示为准",
      },
      {
        label: "能量",
        value: "634kJ/100g",
        note: "营养成分表标示，NRV% 8%",
      },
      {
        label: "蛋白质",
        value: "0g/100g",
        note: "营养成分表标示，NRV% 0%",
      },
      {
        label: "脂肪及碳水化合物",
        value: "脂肪0.6g；碳水化合物36.0g/100g",
        note: "营养成分表标示；饱和脂肪0.4g/100g，糖5.2g/100g",
      },
      {
        label: "钠",
        value: "19mg/100g",
        note: "营养成分表标示，NRV% 1%",
      },
      {
        label: "保质期",
        value: "18个月",
        note: "包装标示；实际日期请查看外盒",
      },
    ],
  },
  specs: [
    { label: "商品编号", value: "40874" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱汉本萃葆明饮品30条装" },
    { label: "产品类别", value: "普通食品；饮品" },
    { label: "净含量", value: "10g/包 × 30包" },
    { label: "包装形式", value: "盒装，内含30包独立条包" },
    { label: "保质期", value: "18个月，以外包装日期标示为准" },
    {
      label: "配料",
      value:
        "水、抗性糊精、赤藓糖醇、混合莓果粉（草莓粉、蔓越莓果粉、蓝莓果粉、黑加仑果粉）、叶黄素酯、玉米黄质〔(3R,3'R)-二羟基-β-胡萝卜素〕、黑加仑果粉、麦芽糊精、杭菊提取物、枸杞提取物；完整配料及添加量以包装标示为准",
    },
    {
      label: "营养成分（每100g）",
      value:
        "能量634kJ、蛋白质0g、脂肪0.6g（饱和脂肪0.4g）、碳水化合物36.0g（糖5.2g）、钠19mg；以包装营养成分表为准",
    },
    {
      label: "包装提示",
      value:
        "阴凉干燥处保存；每包开封后立即食用。沉淀属于自然现象；包装破损或胀包请勿食用。",
    },
    {
      label: "注意事项",
      value:
        "请置于儿童触及不到的地方；3岁以下婴幼儿不宜食用。儿童青少年应避免过量摄入盐油糖。叶黄素酯每日食用量不超过12mg；玉米黄质每日食用量不超过4mg（以(3R,3'R)-二羟基-β-胡萝卜素计）。",
    },
    { label: "官方参考价格", value: "¥368" },
  ],
  notice: {
    kicker: "食用前请阅读",
    title: "商品规格与包装提示",
    description:
      "本品为普通食品，不具有疾病治疗、预防或保健功能；原料介绍不代表产品功效。请按包装标示食用并留意年龄提示。",
    usageTitle: "食用方法",
    storageTitle: "保存方法",
    warningTitle: "注意事项",
  },
  closing: {
    kicker: "日常饮品",
    title: "独立条包，简单携带与食用",
    description:
      "每盒30包、每包10g。开封后立即食用，配料、食用注意事项与保质期以到货包装标示为准。",
  },
  usage:
    "撕开一包后直接食用；官方包装提示每包开封后立即食用。详情未标示需要加水冲调，不额外推断冲调方法。",
  storage:
    "请置于阴凉干燥处保存。每包开封后立即食用；如有沉淀属于包装所述自然现象。",
  warning:
    "3岁以下婴幼儿不宜食用；请置于儿童触及不到的地方。包装注明叶黄素酯每日食用量不超过12mg、玉米黄质每日食用量不超过4mg（以(3R,3'R)-二羟基-β-胡萝卜素计）。包装破损或胀包请勿食用；儿童青少年应避免过量摄入盐油糖。",
  suitableFor:
    "适合需要该类普通食品且符合包装标示食用条件的消费者；商品详情建议结合个人情况选择。若不确定是否适合本人，请先咨询专业人士并以产品标签为准。",
  notSuitableFor:
    "3岁以下婴幼儿不宜食用。对配料不耐受者请先核对包装配料表；本品不是药品，不用于疾病治疗、预防或保健。",
  skus: [
    {
      id: "amway-product-40874-30-sachets",
      name: "30条装",
      subtitle: "10g/包 × 30包",
      priceCny: 368,
      netContentText: "10g/包 × 30包",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40874",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

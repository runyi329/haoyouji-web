import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41378_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41378";

export const amwayProduct41378: AmwayProduct = {
  key: "amway-product-41378",
  skuCode: "41378",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "营养健康·代谢健康",
  name: "纽崔莱舒苓易固体饮料",
  shortName: "纽崔莱舒苓易",
  subtitle: "五种植物来源成分，独立小包装冲调饮用",
  description:
    "纽崔莱舒苓易固体饮料，每盒30包、每包5克。产品资料标示含白毛银露梅、荷叶、芹菜籽、酸樱桃与菊苣等植物来源成分；建议每日1–2包，每包以200–250毫升温水冲泡。它是普通食品，不具有疾病预防、治疗功能，不能替代特殊医学用途配方食品、婴幼儿配方食品或保健食品。",
  priceCny: 659,
  officialPriceCny: 659,
  salesText: "官网参考价 ¥659；参考销量 3,604（采集于2026-12-16）",
  collectionCount: 0,
  badges: ["5克×30包", "五种植物来源成分", "普通食品"],
  galleryMode: "product",
  theme: {
    forest: "#087c70",
    forestDeep: "#07594f",
    green: "#11a99d",
    greenSoft: "#e8f8f7",
    heroBg: "#effbfc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41378_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_41378_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41378_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "植物来源配方",
    title: "独立分包，温水冲调更方便",
    description:
      "白色外盒配以清透浅蓝底色和青绿色弧线，包装呈现白毛银露梅、荷叶、芹菜籽、酸樱桃与菊苣图示。每盒30包，适合按标示单包冲调。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "五种植物来源成分",
      description:
        "包装及官方详情图列出白毛银露梅、荷叶、芹菜籽、酸樱桃和菊苣相关原料；配方名称与具体配料以实物包装标示为准。",
    },
    {
      icon: "package",
      title: "5克独立小包",
      description:
        "一盒30包，每包净含量5克。单包冲泡，外出携带和按建议份量使用都更直观。",
    },
    {
      icon: "droplets",
      title: "温水冲泡饮用",
      description:
        "产品资料建议每包加入200–250毫升温水冲泡，每日1–2包。详情图提及粉末细腻、易溶并建议多加水冲泡；饮用感受因人而异。",
    },
  ],
  story: {
    kicker: "日常冲调",
    title: "按包冲泡，把饮用步骤安排得简单些",
    description:
      "取一包粉末，以200–250毫升温水冲调；官方资料建议每日1–2包。包装为30包盒装，开封后按说明及时饮用，并以实物标签为准。",
    note:
      "本品为普通食品。详情图中的尿酸代谢科普、原料说明及生活场景仅作资料介绍，不应理解为产品具有降低尿酸、预防或治疗疾病的功效。商品不包含图示饮品杯及场景道具。",
    captionLabel: "官方产品资料",
    captionNote:
      "商品说明据安利云购官方商品资料及包装、详情图整理；若线上图文与到货包装有差异，请以实物标签为准。官方核验日期：2026-12-16。",
  },
  facts: {
    kicker: "PRODUCT FACTS",
    title: "规格与包装标示信息",
    unit: "每盒30包；每包5克",
    note:
      "以下为官方详情图可读的产品信息与营养标示摘录，并非单包营养含量；完整配料、营养信息及食用提示请以实际包装为准。",
    items: [
      { label: "产品类型", value: "固体饮料", note: "普通食品" },
      { label: "净含量", value: "5克/包×30包", note: "每盒净含量共150克" },
      {
        label: "建议食用量",
        value: "每日1–2包",
        note: "详情图标示的建议用量；按包装说明食用",
      },
      {
        label: "冲调方式",
        value: "每包以200–250毫升温水冲泡",
        note: "详情图标示的食用方法",
      },
      {
        label: "植物来源原料",
        value: "白毛银露梅、荷叶、芹菜籽、酸樱桃、菊苣",
        note: "以包装配料表所列原料名称为准",
      },
      {
        label: "营养成分（每100克）",
        value: "能量944千焦；蛋白质3.0克；脂肪0.7克；碳水化合物82.0克；钠280毫克",
        note: "摘录自官方详情图营养表；图注说明部分碳水化合物来源于赤藓糖醇，赤藓糖醇能量系数为0",
      },
      { label: "保质期", value: "18个月", note: "详情图产品信息标示" },
      {
        label: "储存条件",
        value: "30℃以下阴凉干燥处保存",
        note: "每包开封后请立即食用",
      },
    ],
  },
  notice: {
    kicker: "购买与食用须知",
    title: "先确认食用方法及适用情况",
    description:
      "本品为普通食品，按包装建议冲调饮用。服用药物、患有疾病或处于特殊生理阶段者，食用前请咨询专业医生。",
    usageTitle: "怎么冲调",
    storageTitle: "怎么保存",
    warningTitle: "哪些人需留意",
  },
  closing: {
    kicker: "纽崔莱舒苓易",
    title: "一盒30包，依标示温水冲泡",
    description:
      "每包5克，每日建议1–2包，以200–250毫升温水冲泡。普通食品不替代均衡饮食，也不用于疾病预防或治疗。",
  },
  usage:
    "建议每日1–2包，每包用200–250毫升温水冲泡饮用。详情图建议多加水冲泡；每包开封后请立即食用。请遵照到货包装上的食用量及食用方法。",
  storage:
    "贮存于30℃以下阴凉干燥处，避免受潮及高温；请放置于儿童触及不到的地方。每包开封后请立即食用。",
  warning:
    "本品为普通食品，不能代替特殊医学用途配方食品、婴幼儿配方食品或保健食品，亦不具有疾病预防、治疗功能。详情图提示婴幼儿、孕妇和哺乳期妇女不适宜食用；服用药物或患有疾病者食用前建议咨询专业医生，并遵医嘱合理调整饮食。请避免可能影响病情的食物；如有不适，停止食用并咨询专业人士。",
  suitableFor:
    "详情图称本品原则上适用于一般人群；配方设计理念与尿酸健康相关。需要管理饮食的人群可先阅读完整配料及标签，并结合自身情况决定是否食用。相关内容不构成产品功效承诺。",
  notSuitableFor:
    "官方详情图注明婴幼儿、孕妇和哺乳期妇女不适宜食用。服用药物、患有疾病或处于特殊健康状态者，应先咨询专业医生；其他情况请按包装提示判断。",
  skus: [
    {
      id: "amway-product-41378-5g-30pack",
      name: "5克×30包",
      subtitle: "纽崔莱舒苓易固体饮料·盒装",
      priceCny: 659,
      netContentText: "5克/包×30包（净含量150克）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  specs: [
    { label: "商品编号", value: "41378" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱舒苓易固体饮料" },
    { label: "产品类型", value: "固体饮料；普通食品" },
    { label: "净含量", value: "5克/包×30包（每盒共150克）" },
    { label: "包装形式", value: "纸盒装，内含30包独立小袋" },
    {
      label: "配料",
      value:
        "抗性糊精、赤藓糖醇、芹菜籽提取物、菊苣提取物、荷叶提取物、γ-环状糊精、食品用香精、白毛银露梅提取物、酸樱桃粉、甜菊糖苷、二氧化硅；以实物包装配料表为准",
    },
    {
      label: "营养成分（每100克）",
      value: "能量944千焦、蛋白质3.0克、脂肪0.7克、碳水化合物82.0克、钠280毫克；以包装营养成分表为准",
    },
    { label: "食用方法", value: "每日1–2包，每包以200–250毫升温水冲泡；开封后立即食用" },
    { label: "保质期", value: "18个月" },
    { label: "贮存条件", value: "30℃以下阴凉干燥处；置于儿童触及不到的地方" },
    { label: "执行标准", value: "Q/JTXN 1205S" },
    { label: "食品生产许可证编号", value: "SC10642120000028" },
    { label: "生产企业", value: "捷通（咸宁）食品科技有限公司（安利（中国）日用品有限公司全资子公司）" },
    { label: "产地", value: "湖北省咸宁市" },
    { label: "官方参考价格", value: "人民币659元" },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41378",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

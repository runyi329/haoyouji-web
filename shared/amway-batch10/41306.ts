import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41306_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41306";

export const amwayProduct41306: AmwayProduct = {
  key: "amway-product-41306",
  skuCode: "41306",
  status: "preview",
  brand: "丽齿健",
  brandEn: "GLISTER",
  category: "口腔护理",
  name: "丽齿健智能电动牙刷晴空蓝",
  shortName: "智能电动牙刷 晴空蓝",
  subtitle: "晴空蓝配色，5种模式搭配3档强度",
  description:
    "智能小蓝钻晴空蓝套装，主机型号 GET-1，搭配便携除菌盒；含牙刷手柄、两枚刷头和充电线。磁悬浮声波马达最高振频48000次/分钟，5种清洁模式可搭配3档强度。",
  priceCny: 1599,
  officialPriceCny: 1599,
  salesText: "官网参考销量 68",
  collectionCount: 0,
  badges: ["晴空蓝", "5种模式×3档强度", "IPX7防水"],
  galleryMode: "poster",
  theme: {
    forest: "#24466d",
    forestDeep: "#173653",
    green: "#4e84bf",
    greenSoft: "#e8f2fd",
    heroBg: "#f5f9ff",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41306_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_41306_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41306_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "智能洁齿配置",
    title: "清洁、护龈与智能提醒，搭配使用",
    description:
      "双效刷头对应不同洁齿需求；5种模式与3档强度组合出最多15种个性化方案，让刷牙选择更贴合日常状态。",
  },
  highlights: [
    {
      icon: "sparkles",
      title: "最高48000次/分钟",
      description:
        "磁悬浮声波马达提供高频洁净，官方详情标示最高振频48000次/分钟，实际体验与模式、强度及刷牙方式有关。",
    },
    {
      icon: "shield",
      title: "双效刷头与智能控压",
      description:
        "亮白清洁刷头搭配敏感护龈刷头；敏感模式配合轻柔刷毛，压感提醒帮助留意刷牙力度。",
    },
    {
      icon: "heart",
      title: "2分钟计时，30秒换区",
      description:
        "首次使用前绑定小安小程序，可查看刷牙引导、刷头匹配与寿命信息，并按2分钟计时和30秒换区提醒安排刷牙。",
    },
  ],
  story: {
    kicker: "晴空蓝的日常洁齿方案",
    title: "把刷牙习惯，交给清晰的引导",
    description:
      "从选择模式和强度，到刷头匹配、计时换区与力度提醒，让每一步都有可参考的提示。",
    note:
      "这款晴空蓝套装将电动牙刷手柄、两枚刷头与便携除菌盒一同配置。便携除菌盒型号为 GSC-1，官方详情标示5分钟除菌测试中，对金黄色葡萄球菌、大肠杆菌与铜绿假单胞菌的灭菌率均达99.9%；测试结果不代表所有微生物或日常使用环境下的效果。",
    captionLabel: "官方产品资料",
    captionNote:
      "产品信息与图片整理自安利云购41306官方资料及晴空蓝套装详情图，实际包装、配件和说明书以到货实物为准。",
  },
  facts: {
    kicker: "套装结构与核心参数",
    title: "先看清型号与配置",
    unit: "电动牙刷套装",
    note:
      "本品为电动牙刷套装，无食品营养成分表。参数整理自官方详情图；最高振频、续航和除菌数据均有测试条件，实际使用效果因刷牙方式、模式及个体情况而异。",
    items: [
      { label: "电动牙刷型号", value: "GET-1", note: "晴空蓝" },
      { label: "个性化洁齿方案", value: "最多15种", note: "5种模式 × 3档强度" },
      { label: "最高振频", value: "48000次/分钟", note: "官方详情标示，非每分钟刷头行程距离" },
      { label: "标准配置", value: "手柄×1、刷头×2、除菌盒×1、充电线×1、说明书×1", note: "刷头为亮白清洁与敏感护龈两类" },
      { label: "牙刷手柄输入", value: "5V⎓1A", note: "防水等级 IPX7；充电时间约12h" },
      { label: "除菌盒型号与输入", value: "GSC-1；5V⎓1A", note: "充电时间约3h" },
      { label: "电池容量", value: "3000mAh", note: "敏感模式下每天2次、每次2分钟测试可续航180天；其他条件可能影响续航" },
    ],
  },
  notice: {
    kicker: "使用前请确认",
    title: "购买与使用须知",
    description:
      "先确认适用年龄、充电方式和刷头更换提醒；具体操作、保管与故障处理以随附说明书为准。",
    usageTitle: "怎么使用",
    storageTitle: "怎么存放",
    warningTitle: "适用与注意",
  },
  closing: {
    kicker: "让智能提醒陪伴每次刷牙",
    title: "选好模式，跟着引导，认真刷满2分钟。",
    description:
      "官方演示为每天2次、每次2分钟；结合30秒换区提醒与压感提示，按说明书建立适合自己的刷牙习惯。",
  },
  specs: [
    { label: "商品编号", value: "41306" },
    { label: "品牌", value: "丽齿健 GLISTER" },
    { label: "产品名称", value: "丽齿健智能电动牙刷晴空蓝" },
    { label: "销售名称", value: "丽齿健智能电动牙刷 晴空蓝[智能小蓝钻]" },
    { label: "配色", value: "晴空蓝" },
    { label: "产品类型", value: "电动牙刷套装" },
    { label: "主机型号", value: "GET-1" },
    { label: "除菌盒型号", value: "GSC-1" },
    {
      label: "标准配置",
      value: "电动牙刷手柄×1、刷头×2、便携除菌盒×1、充电线×1、说明书×1",
    },
    { label: "洁齿模式与强度", value: "5种模式：清洁、敏感、美白、强力清洁、按摩；3档强度" },
    { label: "刷头配置", value: "亮白清洁刷头、敏感护龈刷头；官方建议每3个月更换刷头" },
    { label: "电动牙刷输入电流电压", value: "5V⎓1A" },
    { label: "电动牙刷防水等级", value: "IPX7" },
    { label: "充电时间", value: "电动牙刷约12h；便携除菌盒约3h" },
    { label: "电池容量", value: "3000mAh" },
    {
      label: "续航测试条件",
      value: "敏感模式下每天2次、每次2分钟，测试可续航180天；模式、强度及使用方式等可能影响续航",
    },
    { label: "充电接口", value: "USB Type-C；建议使用原装配套充电线及符合国家标准、适配的充电设备" },
    {
      label: "除菌性能",
      value: "官方详情标示：一个除菌周期5分钟，对金黄色葡萄球菌、大肠杆菌、铜绿假单胞菌的灭菌率均达99.9%；其他微生物未标示",
    },
    {
      label: "执行标准",
      value: "电动牙刷：GB 4706.1-2005、GB 4706.59-2008；除菌盒：GB 4706.1-2005",
    },
    { label: "无线发电设备销售备案主体编号", value: "44202310000047" },
    {
      label: "保修政策",
      value: "正常使用、非人为损坏或丢失，自购买起享2年免费维修服务；具体除外责任以官方售后条款为准",
    },
    { label: "建议使用年龄", value: "12岁及以上；具体以实物及说明书标示为准" },
    { label: "官方定价", value: "¥1,599.00" },
  ],
  usage:
    "建议12岁及以上人员使用。首次使用前先按说明书为手柄与除菌盒充电，并绑定小安小程序。选择适合的刷头、清洁模式和强度后刷牙；官方演示每天2次、每次2分钟，每30秒按提醒换区，并留意压感提示。除菌盒按说明书操作，官方除菌周期为5分钟。",
  storage:
    "具体存放条件未标示，请以实物包装及说明书为准。充电、长期不用时的保管、清洁与刷头更换均按说明书操作，勿超出产品标示的使用环境。",
  warning:
    "仅限按说明书使用，不能替代口腔疾病治疗。详情建议12岁及以上人员使用，12岁以下不适宜；未标示其他不适宜人群，不表示无使用禁忌。出现持续牙龈出血、肿痛等情况请及时就医。拔掉电源后按说明书充电与清洁，勿使用不符合要求或损坏的充电线；官方保修不含人为损坏、异常使用等情况。",
  suitableFor:
    "建议12岁及以上，希望按不同口腔状态选择洁齿模式、强度，并借助计时换区与力度提示安排日常刷牙的人群。",
  notSuitableFor: "12岁以下人员不适宜使用；其他不适宜人群未标示，请结合包装、说明书及专业人士建议确认。",
  skus: [
    {
      id: "amway-product-41306-get-1-light-blue-set",
      name: "晴空蓝套装 · 智能小蓝钻",
      subtitle: "主机 GET-1 · 两枚刷头 · 便携除菌盒 GSC-1",
      priceCny: 1599,
      netContentText: "电动牙刷手柄×1、刷头×2、便携除菌盒×1、充电线×1、说明书×1",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41306",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

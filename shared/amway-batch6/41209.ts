import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41209_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41209";

export const amwayHandSoap41209: AmwayProduct = {
  key: "amway-hand-soap-41209",
  skuCode: "41209",
  status: "preview",
  brand: "必速",
  brandEn: "PURSUE",
  category: "消毒护理",
  name: "必速抑菌洗手液",
  shortName: "必速抑菌洗手液",
  subtitle: "抑菌净手，洗后水润不紧绷",
  description:
    "以苯扎氯铵为有效抑菌成分，实验条件下原液作用 1 分钟，对金黄色葡萄球菌、大肠杆菌、白色念珠菌的抑菌率达 99.9%；弱酸性配方搭配植物来源甘油与神经酰胺，洗后滋润不紧绷。轻压泵头取适量揉搓约 1 分钟，再以清水冲净，适合用餐前后、做家务后、外出回家与接触宠物后的日常手部清洁。",
  priceCny: 54,
  officialPriceCny: 54,
  salesText: "已售 1.3 万",
  collectionCount: 574,
  badges: ["99.9% 抑菌", "弱酸性配方", "5 大不添加"],
  galleryMode: "poster",
  theme: {
    forest: "#1b4f6b",
    forestDeep: "#103648",
    green: "#2e93c4",
    greenSoft: "#dff2fd",
    heroBg: "#f5fbfe",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41209_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 16 },
    (_, index) =>
      `${AMWAY_41209_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41209_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41209_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY PURSUE",
    title: "抑菌 99.9%，洗后水润不紧绷",
    description:
      "苯扎氯铵抑菌，弱酸性温和配方，再以植物来源甘油与神经酰胺留住水分。",
  },
  highlights: [
    {
      icon: "shield",
      title: "99.9% 抑菌，实验验证",
      description:
        "以苯扎氯铵为有效抑菌成分，含量 0.09%–0.11%（W/W）；实验条件下原液作用 1 分钟，对金黄色葡萄球菌、大肠杆菌、白色念珠菌的抑菌率达 99.9%。",
    },
    {
      icon: "droplets",
      title: "洗后水润，不干不紧绷",
      description:
        "植物来源甘油滋润肌肤，神经酰胺帮助锁住水分；弱酸性配方温和亲肤，官方消费者自测中 97% 认同产品保湿效果好。",
    },
    {
      icon: "leaf",
      title: "五重植萃，温和护手",
      description:
        "积雪草、迷迭香、紫苏叶、芦荟与纽崔莱绿茶提取物；配方不含硫酸盐表面活性剂、邻苯二甲酸盐、苯甲酸酯类防腐剂、矿物油与人工色素。",
    },
  ],
  story: {
    kicker: "A DAILY CLEAN",
    title: "一泵洗手液，把洗手这件事做完整",
    description:
      "下班回家，先在水龙头下打湿双手，轻压两泵淡蓝色洗手液，揉出细密泡沫；指缝、指尖、拇指逐一搓过，约一分钟后冲净，手上只留下一点清冷的植物香气。",
    note: "洗手液的价值不只在配方：取够量、搓够约 1 分钟、用清水冲净，三步都到位，才算一次认真清洁。必速把抑菌成分、保湿与植萃放在同一瓶里，让日常洗手不再是一件敷衍的小事。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与规格",
    unit: "关键信息",
    note: "配方、规格与数据整理自官方详情长图及包装标示；百分比数据来自官方消费者自测，实际效果因人而异，具体以包装标示为准。",
    items: [
      {
        label: "净含量",
        value: "250mL",
        note: "泵头瓶装，单瓶",
      },
      {
        label: "有效成分",
        value: "苯扎氯铵",
        note: "含量 0.09%–0.11%（W/W）",
      },
      {
        label: "抑菌率",
        value: "99.9%",
        note: "金黄色葡萄球菌、大肠杆菌、白色念珠菌，原液作用 1 分钟",
      },
      {
        label: "保湿组合",
        value: "植物来源甘油 + 神经酰胺",
        note: "洗后滋润，不干不紧绷",
      },
      {
        label: "植萃组合",
        value: "积雪草 / 迷迭香 / 紫苏叶 / 芦荟 / 绿茶",
        note: "温和护手，绿茶提取物源自纽崔莱",
      },
      {
        label: "5 大不添加",
        value: "5 项不添加",
        note: "不含硫酸盐表面活性剂、邻苯二甲酸盐、苯甲酸酯类防腐剂、矿物油、人工色素",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "要注意",
  },
  closing: {
    kicker: "A SIMPLER DEFENSE",
    title: "认真洗手，是最简单的守护。",
    description: "从餐前、回家到接触宠物后，给双手一次约一分钟的清洁。",
  },
  specs: [
    { label: "商品编号", value: "41209" },
    { label: "品牌", value: "必速 PURSUE" },
    { label: "产品名称", value: "必速抑菌洗手液" },
    { label: "净含量", value: "250mL" },
    { label: "产品类型", value: "抑菌洗手液（消毒产品）" },
    {
      label: "主要有效成分及含量",
      value: "苯扎氯铵 0.09%–0.11%（W/W）",
    },
    {
      label: "抑制微生物类别",
      value: "肠道致病菌、化脓性球菌、致病性酵母菌（以包装标示为准）",
    },
    {
      label: "使用方法",
      value:
        "轻压泵头，按出适量洗手液于双手，充分揉搓约 1 分钟，然后用清水冲净",
    },
    { label: "保存方法", value: "请于阴凉干燥处存放" },
    { label: "保质期", value: "两年" },
    { label: "卫生许可证号", value: "粤卫消证字[2020]-01-第8010号" },
    { label: "执行标准编号", value: "Q/ALZG 142" },
    { label: "产品责任单位", value: "安利（中国）日用品有限公司" },
    { label: "生产企业", value: "广州市雪蕾化妆品有限公司" },
    { label: "官方定价", value: "¥54.00" },
  ],
  usage:
    "用于手部清洁抑菌。轻压泵头，按出适量洗手液于双手，充分揉搓约 1 分钟，然后用清水冲净；指缝、指尖与拇指也要搓洗到位。",
  storage: "请于阴凉干燥处存放；保质期两年，生产日期见包装。",
  warning:
    "仅限外用，请勿口服。本品不是药品，不具备治疗、护理、保健作用。如不慎入眼，请立即用清水冲洗；使用后如有不适，请暂停使用并咨询医生。请置于儿童不易触及的地方。",
  suitableFor:
    "日常手部清洁与抑菌，适合用餐前后、做家务后、外出回家、接触宠物后使用；也适合放在洗手台、厨房与办公室随手取用。",
  notSuitableFor:
    "对本品成分过敏者慎用；手部皮肤有破损、红肿或明显不适时请暂停使用；如使用后出现不适，请停止使用并咨询医生。",
  skus: [
    {
      id: "amway-hand-soap-41209-250ml",
      name: "250mL 正装",
      subtitle: "99.9% 抑菌 · 弱酸性温和配方",
      priceCny: 54,
      netContentText: "250mL",
      unitLabel: "件",
      maxPurchaseQty: 20,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41209",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH6_PREVIEW_AUTHORIZATION_NOTE,
  },
};

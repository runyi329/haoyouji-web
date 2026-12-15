import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41208_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41208";

export const amwayProduct41208: AmwayProduct = {
  key: "amway-product-41208",
  skuCode: "41208",
  status: "preview",
  brand: "必速",
  brandEn: "PURSUE",
  category: "消毒护理",
  name: "必速净手消毒凝胶400mL",
  shortName: "必速消毒凝胶",
  subtitle: "免洗速干，杀菌不湿手",
  description:
    "以含量 63%–77%（W/W）的乙醇为有效消毒成分，实验条件下原液作用 1 分钟，对金黄色葡萄球菌、大肠杆菌等杀菌率达 99.999%。凝胶质地一挤一擦即可，无需水洗；搭配积雪草、迷迭香与纽崔莱绿茶提取物，用后手部不紧绷。",
  priceCny: 74,
  officialPriceCny: 74,
  salesText: "已售 4,710",
  collectionCount: 468,
  badges: ["99.999% 杀菌", "免洗速干", "4 大不添加"],
  galleryMode: "poster",
  theme: {
    forest: "#1d4f7a",
    forestDeep: "#123a5c",
    green: "#3f86c6",
    greenSoft: "#e6f1fa",
    heroBg: "#f6fbff",
  },
  galleryImages: Array.from(
    { length: 8 },
    (_, index) => `${AMWAY_41208_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41208_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41208_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41208_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY PURSUE",
    title: "一挤一擦，随时净手",
    description:
      "不必每次都找到水龙头。把消毒、保湿与清新香气收进一瓶凝胶，让手部清洁跟着你走。",
  },
  highlights: [
    {
      icon: "shield",
      title: "99.999% 杀菌",
      description:
        "以乙醇为有效成分，经第三方检测机构测试，实验条件下原液作用 1 分钟，对金黄色葡萄球菌、大肠杆菌、白色念珠菌、人结核分枝杆菌的杀菌率达 99.999%。",
    },
    {
      icon: "droplets",
      title: "免洗速干，用后手不干",
      description:
        "取约 2 毫升涂抹双手揉搓约 1 分钟即干，无需水洗；植物来源甘油与神经酰胺帮助保湿，用后手部水润不紧绷。",
    },
    {
      icon: "leaf",
      title: "植萃舒缓，清新留香",
      description:
        "积雪草提取物呵护娇嫩肌肤，迷迭香提取物镇定易敏肌肤，配合纽崔莱绿茶提取物；清冷植物调香气，前调佛手柑、柠檬，后调雪松。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "出门在外，也能随时净手",
    description:
      "地铁扶手、电梯按钮、取餐扫码、亲友聚餐，一天里总有几次想洗手却找不到水。桌上一瓶、包里一瓶，按下泵头就能完成一次手部清洁。",
    note: "必速净手消毒凝胶把三件事放在同一瓶里：乙醇负责消毒杀菌，植物来源甘油与神经酰胺负责用后不干，积雪草、迷迭香与纽崔莱绿茶提取物负责温和舒缓。免洗速干，连续多次使用如有轻微粘腻感，用水冲洗即可。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方",
    unit: "关键信息",
    note: "配方、检测与规格信息整理自官方产品页及包装标示；实际以到货包装为准。",
    items: [
      { label: "有效成分", value: "乙醇 63%–77%", note: "W/W，重量比" },
      { label: "杀菌率", value: "99.999%", note: "原液作用 1 分钟，实验条件下" },
      { label: "植物精粹", value: "积雪草 · 迷迭香", note: "搭配纽崔莱绿茶提取物" },
      { label: "保湿成分", value: "植物来源甘油 · 神经酰胺", note: "滋润肌肤，不带走水分" },
      {
        label: "4 大不添加",
        value: "4 项",
        note: "邻苯二甲酸盐、苯甲酸酯类防腐剂、矿物油、人工色素",
      },
      { label: "香调", value: "清冷植物调", note: "佛手柑、柠檬前调，雪松后调" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、保存条件和注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "CLEAN HANDS, ANYWHERE",
    title: "把干净，随身带着。",
    description: "从通勤到聚餐，一挤一擦，给双手一份随时可用的清洁。",
  },
  specs: [
    { label: "商品编号", value: "41208" },
    { label: "品牌", value: "必速 PURSUE" },
    { label: "产品名称", value: "必速净手消毒凝胶400mL" },
    { label: "净含量", value: "400 mL" },
    { label: "产品类型", value: "手部消毒凝胶（免洗型）" },
    { label: "主要有效成分及含量", value: "乙醇 63%–77%（W/W）" },
    {
      label: "杀灭微生物类别",
      value: "肠道致病菌、化脓性球菌、致病性酵母菌、人结核分枝杆菌",
    },
    { label: "使用范围", value: "用于手部的卫生消毒" },
    {
      label: "使用方法",
      value: "取本品约 2 毫升涂抹手部皮肤 1 分钟，待干即可，无需水洗",
    },
    {
      label: "保存方法",
      value: "贮存于干燥、室温处；置于 50℃ 以下干燥阴凉处，避免阳光直射",
    },
    { label: "保质期", value: "两年；开瓶后使用有效期 60 天" },
    { label: "执行标准编号", value: "Q/ALZG 143" },
    { label: "生产企业卫生许可证号", value: "粤卫消证字[2020]-01-第8010号" },
    { label: "产品责任单位", value: "安利（中国）日用品有限公司" },
    { label: "实际生产企业", value: "广州市雪蕾化妆品有限公司" },
    { label: "官方定价", value: "¥74.00" },
  ],
  usage:
    "取约 2 毫升于掌心，双手均匀揉搓约 1 分钟至干爽即可，无需水洗。指尖、指缝、手背与手腕都要揉到；连续多次使用如出现轻微粘腻感，可用水冲洗。",
  storage:
    "用后盖好瓶盖，避免挥发。置于 50℃ 以下干燥阴凉处，避免阳光直射；开瓶后建议 60 天内用完。",
  warning:
    "易燃品，务必远离火源。外用，请勿口服；避免接触眼睛，如不慎入眼，请立即用大量清水冲洗，症状持续或严重时请咨询医生。酒精过敏者慎用；如有不适请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "通勤、办公、聚餐、外出游玩等不便水洗的场景，以及希望随时清洁双手的成年人。",
  notSuitableFor:
    "酒精过敏者慎用；小朋友需在成年人监护下使用。手部有明显伤口时请避开使用。",
  skus: [
    {
      id: "amway-product-41208-400ml",
      name: "必速净手消毒凝胶 400mL",
      subtitle: "免洗速干 · 泵头瓶装",
      priceCny: 74,
      netContentText: "400 mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41208",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

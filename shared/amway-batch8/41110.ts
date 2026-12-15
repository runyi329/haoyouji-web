import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41110_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41110";

export const amwayProduct41110: AmwayProduct = {
  key: "amway-product-41110",
  skuCode: "41110",
  status: "preview",
  brand: "丝婷",
  brandEn: "SATINIQUE",
  category: "美发护理",
  name: "丝婷持久塑型喷雾",
  shortName: "持久塑型喷雾",
  subtitle: "一喷速干，24 小时持久塑型",
  description:
    "轻盈快干配方，造型完成后充分摇匀，在距头发 15–20cm 处直接喷洒于干发表面，帮助抵御空气湿度影响，保持立体蓬松的造型。配方含聚二甲基硅氧烷 PEG-8 白池花籽油酸酯等润养成分，表层顺亮、深层柔软，用后清爽不粘腻，日常洗发也易于清洗。",
  priceCny: 99,
  officialPriceCny: 99,
  salesText: "已售 3,931",
  collectionCount: 873,
  badges: ["一喷速干", "持久 24 小时", "大广角喷头"],
  galleryMode: "poster",
  theme: {
    forest: "#234a44",
    forestDeep: "#142f2b",
    green: "#2f6b63",
    greenSoft: "#e6efec",
    heroBg: "#f6f7f4",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_41110_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41110_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41110_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41110_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY SATINIQUE",
    title: "造型最后一步，把持久交给一喷",
    description:
      "从速干、定型到润养，为日常造型收尾；喷完等它干，发型就定住了。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "一喷速干，清爽不粘腻",
      description:
        "速干科技搭配快速定型成分，喷后发丝清爽不结块；易洗配方，洗发时不留屑、易清洗。",
    },
    {
      icon: "shield",
      title: "实测 24 小时持久定型",
      description:
        "第三方发束测试显示，使用后 8h、12h、24h 的造型保持率均高于对照组，耐汗抗湿、不易扁塌；实际效果因人而异。",
    },
    {
      icon: "sparkles",
      title: "蓬松亮泽，润养发丝",
      description:
        "强效修护因子（聚二甲基硅氧烷 PEG-8 白池花籽油酸酯）帮助表层顺亮、改善暗哑，深层修护、柔软发丝；大广角喷头让喷雾更细腻均匀。",
    },
  ],
  story: {
    kicker: "FINISHING TOUCH",
    title: "造型的最后一步，是一喷的距离",
    description:
      "吹整、抓出纹理之后，摇匀罐身，在 15–20cm 外环喷一圈；等它干，蓬松与挺立就留在发丝上。",
    note: "丝婷持久塑型喷雾为造型收尾而设：速干配方让头发保持清爽，第三方发束测试中 24 小时造型保持率高于对照组；银色罐身搭配大广角喷头，喷雾细而均匀，不靠厚重产品堆出形状。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "产品要点",
    unit: "关键信息",
    note: "信息整理自官方详情页与包装标示；测试数据来自第三方机构，使用效果因人而异。",
    items: [
      {
        label: "定型表现",
        value: "24 小时",
        note: "第三方发束测试，8h、12h、24h 保持率高于对照组",
      },
      {
        label: "配方特点",
        value: "速干不粘腻",
        note: "快速定型成分，发丝清爽不结块",
      },
      {
        label: "润养成分",
        value: "修护因子",
        note: "聚二甲基硅氧烷 PEG-8 白池花籽油酸酯",
      },
      {
        label: "喷头",
        value: "大广角",
        note: "喷雾细腻，顺畅喷洒不堵塞",
      },
      {
        label: "香调",
        value: "花果香",
        note: "前调树莓；中调森林草莓、柠檬、玫瑰；尾调白花、麝香、桃子、杏",
      },
      {
        label: "净含量",
        value: "250mL",
        note: "气雾罐装，推进剂为二甲醚",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "使用距离、喷洒时机与气雾罐的保存方式，都会影响定型效果，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A FINISHED LOOK",
    title: "最后一喷，让造型从容收尾。",
    description: "从晨间出门到晚间聚会，把蓬松与挺立留在发丝上。",
  },
  specs: [
    { label: "商品编号", value: "41110" },
    { label: "品牌", value: "丝婷 SATINIQUE" },
    { label: "产品名称", value: "丝婷持久塑型喷雾" },
    { label: "净含量", value: "250mL" },
    { label: "产品类型", value: "发用定型喷雾（化妆品）" },
    {
      label: "主要成分",
      value:
        "乙醇、水、辛基丙烯酰胺/丙烯酸（酯）类/甲基丙烯酸丁氨基乙酯共聚物、氨甲基丙醇、聚二甲基硅氧烷 PEG-8 白池花籽油酸酯、（日用）香精、PEG/PPG-18/18 聚二甲基硅氧烷、柠檬酸三乙酯等；完整成分以包装标示为准",
    },
    { label: "推进剂", value: "二甲醚" },
    {
      label: "香调",
      value: "前调树莓；中调森林草莓、柠檬、玫瑰；尾调白花香调、麝香、桃子、杏",
    },
    {
      label: "使用方法",
      value:
        "造型完成后，充分摇匀，距头发 15–20cm 处喷洒于干发表面，调整细节后环喷定型",
    },
    {
      label: "保存方法",
      value: "置于 50℃ 以下干燥阴凉处，避免阳光暴晒，远离火源、热源",
    },
    { label: "产品标准号", value: "QB/T 1644" },
    { label: "备案编号", value: "粤G妆网备字2022260367" },
    { label: "生产企业", value: "中山市天图精细化工有限公司" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥99.00" },
  ],
  usage:
    "造型完成后，先将罐身充分摇匀，在距头发 15–20cm 处直接喷洒于干发表面；用手抓出想要的纹理，最后绕头部环喷一圈定型。日常洗发时按常规清洁即可。",
  storage:
    "置于 50℃ 以下干燥阴凉处，避免阳光暴晒，远离火源、热源；请勿存放在车内。",
  warning:
    "仅限外用。本品为极易燃气溶胶，带压力容器，受热可能爆裂；勿撞击罐身，勿向火焰或高温物体喷射，用后的空罐勿刺穿或投入火中。避免接触眼睛，如不慎入眼，请立即用大量清水冲洗并尽快诊治。请置于儿童不易触及的地方。",
  suitableFor:
    "希望造型更持久、头发容易扁塌或毛躁，需要快速定型的人群；日常通勤、约会或聚会前使用都合适。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；头皮有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-styling-spray-41110-250ml",
      name: "250mL 正装",
      subtitle: "持久塑型 · 大广角喷头",
      priceCny: 99,
      netContentText: "250mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41110",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

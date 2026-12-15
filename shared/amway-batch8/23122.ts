import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_23122_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/23122";

export const amwayProduct23122: AmwayProduct = {
  key: "amway-product-23122",
  skuCode: "23122",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "健康组合",
  name: "纽崔莱男士活力组合",
  shortName: "男士活力组合",
  subtitle: "分人群定制，早晚各一袋",
  description:
    "为男士日常营养补充设计的组合装：每袋含倍立健片 6 片、深海鱼油胶囊 2 粒与奶蓟草片 1 片，涵盖 14 种维生素、10 种矿物质与 20 种植物提取物。早晚各一袋，独立小袋分装，放进包里随身带走，用水随餐服用。",
  priceCny: 880,
  officialPriceCny: 880,
  salesText: "已售 6,211",
  collectionCount: 4287,
  badges: ["早晚各一袋", "14 种维生素", "鱼油焕新"],
  galleryMode: "poster",
  theme: {
    forest: "#1f3a6e",
    forestDeep: "#122547",
    green: "#4f8f3c",
    greenSoft: "#e7edf7",
    heroBg: "#f5f7fb",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_23122_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_23122_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_23122_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_23122_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY MEN'S ENERGY PACK",
    title: "把一天的营养，装进两只小袋",
    description:
      "分人群定制的口袋装组合：早上 AM 袋、晚上 PM 袋，维生素、矿物质、鱼油与奶蓟草一次备齐。",
  },
  highlights: [
    {
      icon: "package",
      title: "一袋 9 粒，早晚各一袋",
      description:
        "每袋含倍立健片 6 片（维生素片、矿物质片、植物营养素片各 2 片）、深海鱼油胶囊 2 粒与奶蓟草片 1 片；每天两次，每次一袋，用水随餐服用。",
    },
    {
      icon: "leaf",
      title: "14 种维生素与 10 种矿物质",
      description:
        "倍立健片结合 20 种植物提取物，涵盖维生素 A、B 族、C、D、E、K 与钙、铁、锌、镁、硒等矿物质；每份含量以包装营养信息表为准。",
    },
    {
      icon: "droplets",
      title: "深海鱼油，小颗粒焕新",
      description:
        "深海鱼油胶囊采用 PhytoMarineCelle 复合物，每份 2 粒提供 DHA+EPA 0.5g，并添加有机奇亚籽油（富含 ALA）；官方页面称鱼油颗粒长度较上一代缩小 40%。",
    },
  ],
  story: {
    kicker: "POCKET NUTRITION",
    title: "早晚各一袋，随身带着走",
    description:
      "早上出门前撕开 AM 袋，晚上回家再撕开 PM 袋；小小一袋放进公文包、健身包或办公室抽屉，用水送服即可。",
    note: "男士活力组合把倍立健片、深海鱼油胶囊与奶蓟草片按早晚分装，省去一瓶瓶数着吃的麻烦。它是安利海外购的健康功能食品，定位为日常营养补充，不用于预防或治疗疾病。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "WHAT'S IN A PACK",
    title: "一袋里有什么",
    unit: "每袋 9 粒",
    note: "数据整理自官方包装与营养信息表，营养素含量以每份（1 袋）计；具体以包装标示为准。",
    items: [
      {
        label: "倍立健片",
        value: "6 片/袋",
        note: "维生素片、矿物质片、植物营养素片各 2 片",
      },
      {
        label: "维生素与矿物质",
        value: "14 种 + 10 种",
        note: "另含 20 种植物提取物",
      },
      {
        label: "深海鱼油胶囊",
        value: "2 粒/袋",
        note: "DHA+EPA 0.5g，添加奇亚籽油",
      },
      {
        label: "奶蓟草片",
        value: "1 片/袋",
        note: "含水飞蓟素 65mg 与 5 种 B 族维生素",
      },
      {
        label: "食用方法",
        value: "每天 2 次",
        note: "每次 1 袋，用水随餐服用",
      },
      {
        label: "净含量",
        value: "246g",
        note: "4.12g × 60 袋",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "这是一款安利海外购的健康功能食品：食用方法、保存方式与注意事项，下单前请先确认。",
    usageTitle: "怎么吃",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A PACK A DAY",
    title: "把营养，放进每天的口袋里。",
    description: "早晚各一袋，用水随餐；忙碌的日子里，也能把日常营养补得有条理。",
  },
  specs: [
    { label: "商品编号", value: "23122" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱男士活力组合" },
    { label: "净含量", value: "246g（4.12g × 60 袋）" },
    { label: "产品类型", value: "健康功能食品（组合装）" },
    {
      label: "组合内容",
      value: "倍立健片 6 片 + 深海鱼油胶囊 2 粒 + 奶蓟草片 1 片 / 袋",
    },
    {
      label: "主要成分",
      value: "多种维生素、多种矿物质、含 EPA 和 DHA 的可食用鱼油、奶蓟草",
    },
    {
      label: "营养成分（每袋）",
      value:
        "维生素 A 350µg RE、维生素 C 100mg、维生素 E 11mg α-TE、钙 350mg、镁 110mg、锌 6mg、DHA+EPA 0.5g 等",
    },
    { label: "使用方法", value: "每天 2 次，每次 1 袋，用水随餐服用" },
    {
      label: "保存方法",
      value: "请存放于干燥阴凉处，置于儿童触及不到的地方",
    },
    { label: "保质期", value: "见产品底部单独注明的日期" },
    { label: "原产国", value: "美国" },
    { label: "制造商", value: "Access Business Group LLC, USA" },
    { label: "进口商/经销商", value: "安利韩国有限公司（安利海外购）" },
    { label: "官方定价", value: "¥880.00" },
  ],
  usage:
    "每天 2 次，每次 1 袋，用水随餐服用；早晚各一袋。请以足量水送服，不要干吞。",
  storage:
    "请存放于干燥阴凉处，避免阳光直射；开封后请尽快食用，并置于儿童触及不到的地方。",
  warning:
    "本品为安利海外购的健康功能食品，不用于预防或治疗疾病，也不能代替药物或特殊医学用途配方食品。孕妇、哺乳期妇女、高血脂症患者，或正在服用抗凝剂、抗血小板药、镇静剂等药物者，食用前请咨询专业人士。产品含鱼油（凤尾鱼、沙丁鱼、鳀鱼）及大豆、猪来源明胶，对相关成分过敏者慎用；如出现过敏或任何不适，请停止食用并咨询专业人士。有腹泻、胃痛、腹胀等胃肠道不适时请谨慎食用。请置于儿童触及不到的地方，不要让还不能吞咽片剂或胶囊的儿童食用；6 岁以下儿童需注意铁的过量摄入。",
  suitableFor:
    "关注日常维生素、矿物质与 Omega-3 补充的成年男性，尤其是三餐不规律、经常外食或出差的人群。",
  notSuitableFor:
    "孕妇、哺乳期妇女、高血脂症患者及正在服用抗凝剂、抗血小板药、镇静剂等药物者，食用前请咨询专业人士；对本品成分过敏者不宜食用；还不能吞咽片剂或胶囊的儿童不宜食用。",
  skus: [
    {
      id: "amway-mens-energy-pack-23122-60",
      name: "246g（4.12g × 60 袋）",
      subtitle: "早晚各一袋 · 倍立健 + 深海鱼油 + 奶蓟草",
      priceCny: 880,
      netContentText: "246g（4.12g × 60 袋）",
      unitLabel: "盒",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=23122",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40513_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40513";

export const amwayProduct40513: AmwayProduct = {
  key: "amway-product-40513",
  skuCode: "40513",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "卸妆",
  name: "雅姿®洁面卸妆液",
  shortName: "洁面卸妆液",
  subtitle: "水油双相，一瓶卸全脸",
  description:
    "上层油相溶解油溶性彩妆，下层水相带走粉类与水溶性杂质，用前摇匀，以化妆棉轻拭即可，官方说明无需冲洗。配方加入西瓜果提取物、枸杞与越橘等植萃成分，以及宏邦奇亚白奇亚籽油，质地清爽不粘腻。",
  priceCny: 220,
  officialPriceCny: 220,
  salesText: "已售 1,635",
  collectionCount: 910,
  badges: ["胶束科技", "水油双相", "无需冲洗"],
  galleryMode: "poster",
  theme: {
    forest: "#2f3a33",
    forestDeep: "#1f2723",
    green: "#56705f",
    greenSoft: "#e9efe6",
    heroBg: "#f4f6f1",
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_40513_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40513_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40513_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40513_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "摇匀之后，卸妆也是洁面",
    description:
      "水油双相配方把卸妆与清洁放在一瓶里：油相带走彩妆，水相带走粉类与杂质，用化妆棉轻拭即可，无需冲洗。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "胶束科技，吸附彩妆",
      description:
        "聚季铵盐-7 与癸基葡糖苷在水中形成微小清洁粒子，官方称可有效吸附肌肤杂质，帮助溶解全脸彩妆。",
    },
    {
      icon: "leaf",
      title: "水油双相，摇匀即用",
      description:
        "上层油相溶解油溶性彩妆，下层水相带走粉类与水溶性杂质；质地清爽不粘腻，官方说明日常使用无需冲洗。",
    },
    {
      icon: "sparkles",
      title: "植萃与奇亚籽油",
      description:
        "西瓜果提取物、枸杞、蓝莓与越橘三重浆果发酵成分，搭配宏邦奇亚白奇亚籽油（西班牙鼠尾草籽油），卸妆同时呵护肌肤。",
    },
  ],
  story: {
    kicker: "CLEANSING RITUAL",
    title: "摇一摇，把一天的妆卸干净",
    description:
      "拧开瓶盖前先摇匀，让水相与油相短暂交汇；倒适量在化妆棉上，闭眼轻敷眼部片刻，再由内向外轻拭全脸。",
    note: "洁面卸妆液把卸妆与清洁合成一步。官方资料称，水油双相配方中油相负责溶解油溶性彩妆，水相负责带走粉类与水溶性杂质；日常使用后无需冲洗，若想再清洁一层，可搭配洁面乳。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "配方与用法",
    unit: "关键信息",
    note: "信息整理自官方详情长图与包装标示；具体成分、含量与包装版本以到货实物为准。",
    items: [
      {
        label: "清洁科技",
        value: "胶束科技",
        note: "聚季铵盐-7 与癸基葡糖苷形成微小清洁粒子",
      },
      {
        label: "双相质地",
        value: "水油分离",
        note: "用前摇匀，油相溶彩妆、水相净杂质",
      },
      {
        label: "植萃成分",
        value: "西瓜果提取物",
        note: "甄选植萃成分，有助于呵护肌肤",
      },
      {
        label: "抗氧组合",
        value: "枸杞、蓝莓、越橘",
        note: "三重浆果发酵成分，搭配酵母提取物",
      },
      {
        label: "屏障成分",
        value: "奇亚籽油",
        note: "含 Omega-3（α-亚麻酸）与 Omega-6（亚油酸）；白奇亚籽品种标注美国发明专利号 10,357,006",
      },
      {
        label: "净含量",
        value: "200mL",
        note: "产地广东，产品执行的标准编号 粤G妆网备字2021125379",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "水油双相需要先摇匀，眼唇部位要轻敷而非揉搓，保存条件与注意事项请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A CLEAN START",
    title: "卸下妆容，也卸下一天的疲惫。",
    description: "摇匀、蘸取、轻拭，让清洁成为护肤里安静的第一步。",
  },
  specs: [
    { label: "商品编号", value: "40513" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®洁面卸妆液" },
    { label: "净含量", value: "200mL" },
    { label: "产品类型", value: "卸妆液（水油双相）" },
    {
      label: "主要成分",
      value:
        "水、异十六烷、异十二烷、己二醇、苯甲醇、聚季铵盐-7、EDTA 二钠等；完整成分以包装标示为准",
    },
    {
      label: "植萃成分",
      value:
        "西瓜果提取物、枸杞果提取物、狭叶越桔果提取物、大果越橘果提取物、西班牙鼠尾草籽油等",
    },
    {
      label: "使用方法",
      value: "摇匀后，用化妆棉蘸取适量轻拭；眼部先轻敷片刻再轻拭，无需冲洗",
    },
    { label: "保存方法", value: "干燥阴凉处储存，避免阳光直射" },
    {
      label: "执行标准",
      value: "产品标准号 Q/ALZG 34；产品执行的标准编号 粤G妆网备字2021125379",
    },
    { label: "产地", value: "广东（备案人：安利（中国）日用品有限公司）" },
    { label: "包装说明", value: "新旧包装随机发货，包装换新、品质如一" },
    { label: "官方定价", value: "¥220.00" },
  ],
  usage:
    "使用前摇匀，用化妆棉蘸取适量。眼部卸妆时闭上眼睛，将沾湿的化妆棉轻敷于眼部片刻后轻拭，不要用力揉搓；肌肤清洁及卸妆时，用沾湿的化妆棉轻拭需要清洁的部位。日常卸妆无需冲洗；如需进一步清洁，可搭配洁面乳使用。",
  storage:
    "于干燥阴凉处储存，避免阳光直射；请于包装标注的限期使用日期前使用。",
  warning:
    "仅限外用，避免直接触及眼睛；如不慎入眼，请立即用清水冲洗。如有不适，请暂停使用；请置于儿童不易触及的地方。",
  suitableFor:
    "日常使用彩妆或防晒、希望一步完成卸妆与清洁的成年人。官方说明全脸适用，眼唇部位同样适用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40513-200ml",
      name: "200mL 正装",
      subtitle: "水油双相 · 无需冲洗",
      priceCny: 220,
      netContentText: "200mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40513",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

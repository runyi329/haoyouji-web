import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42395_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42395";

export const amwayProduct42395: AmwayProduct = {
  key: "amway-product-42395",
  skuCode: "42395",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "其他",
  name: "ARTISTRY云缎奢柔束发带",
  shortName: "ARTISTRY云缎奢柔束发",
  subtitle: "云缎轻束，优雅从容",
  description:
    "以棕色色丁布搭配软糯短绒面，双面材质设计兼顾柔滑与亲肤体验。可在护肤、化妆及日常整理碎发时使用，佩戴时按头围和发量调节重叠长度。",
  priceCny: 58,
  officialPriceCny: 58,
  salesText: "已售 55",
  collectionCount: 14,
  badges: ["云缎柔润", "软糯短绒面", "静音魔术贴"],
  galleryMode: "poster",
  theme: {
    forest: "#6b4637",
    forestDeep: "#453025",
    green: "#a6794d",
    greenSoft: "#f1e7da",
    heroBg: "#f8f1e8",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_42395_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42395_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42395_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42395_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY HAIR BAND",
    title: "云缎轻束，留一份从容",
    description:
      "棕色色丁布与软糯短绒面双面搭配，魔术贴连接可按头围、发量和佩戴位置调整。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "棕色色丁布，柔软短绒面",
      description:
        "正面采用棕色色丁布，背面为软糯短绒面；官方标注光泽柔和、柔和亲肤。",
    },
    {
      icon: "shield",
      title: "静音魔术贴，便捷戴取",
      description:
        "魔术贴连接方便开合。戴取时沿发带方向轻揭，降低勾扯，柔护发丝。",
    },
    {
      icon: "sparkles",
      title: "松紧有度，调节重叠长度",
      description:
        "根据头围、发量和佩戴位置调整重叠长度。从耳后向前围合，将魔术贴调至舒适位置。",
    },
  ],
  story: {
    kicker: "A DAILY MOMENT",
    title: "束起碎发，专注日常时刻",
    description:
      "护肤时整理额前碎发，化妆时留出清爽视线，洗漱或阅读时束起发丝；一条发带，陪在日常整理里。",
    note: "云缎奢柔束发带把棕色色丁布与软糯短绒面组合在一起，并通过可调节的魔术贴连接贴合日常佩戴。具体尺寸与材质成分以包装标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "双面材质与佩戴要点",
    unit: "单件日常配饰",
    note: "信息整理自官方主图和详情长图；尺寸、材质成分及实际包装版本以到货标示为准。",
    items: [
      { label: "正面材质", value: "棕色色丁布", note: "官方标注光泽柔和、简洁利落" },
      { label: "背面材质", value: "软糯短绒面", note: "官方标注柔和亲肤、稳固碎发" },
      { label: "连接结构", value: "静音魔术贴", note: "便捷戴取，沿发带方向轻揭" },
      { label: "尺寸调节", value: "调节重叠长度", note: "按头围、发量和佩戴位置调整" },
      { label: "使用场景", value: "日常束发", note: "护肤、化妆、洗漱、阅读、休息及家务" },
      { label: "清洗建议", value: "冷水或不高于30°C的温水", note: "轻柔手洗，使用中性洗涤剂" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "佩戴调节、清洗养护与熨烫注意事项，请先确认；具体尺寸和材质成分以包装标示为准。",
    usageTitle: "怎么佩戴",
    storageTitle: "怎么清洗与收纳",
    warningTitle: "养护注意",
  },
  closing: {
    kicker: "A GENTLE HAIR MOMENT",
    title: "束起碎发，留一份从容。",
    description: "云缎轻束，绒面柔和；在日常护肤与整理时刻，为发丝留一份舒适。",
  },
  specs: [
    { label: "商品编号", value: "42395" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "ARTISTRY云缎奢柔束发带" },
    { label: "净含量", value: "1件" },
    { label: "产品类型", value: "束发带（日常配饰）" },
    {
      label: "使用方法",
      value: "展开发带，绒面朝内；从耳后向前围合，按头围、发量和佩戴位置调整重叠长度，将魔术贴调至舒适位置",
    },
    {
      label: "保存方法",
      value: "洗净后轻压吸水，整理平展，置于阴凉通风处自然晾干；收纳时避免与尖锐物接触",
    },
    { label: "官方定价", value: "¥58.00" },
    { label: "正面材质", value: "棕色色丁布" },
    { label: "背面材质", value: "软糯短绒面" },
    { label: "连接结构", value: "静音魔术贴" },
    { label: "尺寸规格", value: "官方图未标示具体尺寸，以包装标示为准" },
    { label: "洗涤方法", value: "冷水或不高于30°C的温水轻柔手洗，使用中性洗涤剂；避免漂白剂、强力揉搓，不与深色衣物同洗" },
    { label: "熨烫注意", value: "如需熨烫，缎面侧垫布低温轻熨；避开绒面、刺绣和魔术贴区域，禁止高温蒸汽熨烫" },
    { label: "收纳注意", value: "避免产品与尖锐物接触，以免勾丝及损坏" },
  ],
  usage:
    "展开发带，使绒面朝内；发带从耳后向前围合，调整魔术贴至舒适位置，并根据头围、发量和佩戴位置调节重叠长度。戴取时沿发带方向轻揭，避免用力拉扯。",
  storage:
    "建议使用冷水或不高于30°C的温水轻柔手洗，使用中性洗涤剂；避免漂白剂、强力揉搓，不与深色衣物同洗。洗后轻压吸水，不要拧绞；整理平展后置于阴凉通风处自然晾干，避免长时间暴晒。收纳时避免与尖锐物接触。",
  warning:
    "如需熨烫，仅在缎面侧垫布低温轻熨，避开绒面、刺绣和魔术贴区域，禁止高温蒸汽熨烫。请勿强力揉搓或用力拉扯；对本品材质有已知不适或过敏者，请停止佩戴。具体尺寸、材质成分与养护条件以包装标示为准。",
  suitableFor:
    "希望在护肤、化妆、洗漱、阅读、休息及家务时整理碎发、束起发丝的人群，可按头围和发量调节重叠长度。",
  notSuitableFor:
    "无法调节至稳固、舒适位置或无法贴合束发的场景，不建议强行佩戴；对本品材质有已知不适或过敏者，请勿使用。",
  skus: [
    {
      id: "amway-product-42395-1",
      name: "ARTISTRY云缎奢柔束发带 · 1件",
      subtitle: "棕色色丁布 · 软糯短绒面 · 静音魔术贴",
      priceCny: 58,
      netContentText: "1件",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42395",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

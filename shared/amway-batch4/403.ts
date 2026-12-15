import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_403_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/403";

export const amwayPrewash403: AmwayProduct = {
  key: "amway-prewash-403",
  skuCode: "403",
  status: "preview",
  brand: "安利优生活",
  brandEn: "AMWAY HOME",
  category: "衣物清洁",
  name: "安利优生活®预洗喷洁剂",
  shortName: "预洗喷洁剂",
  subtitle: "洗衣前一步，顽渍先松脱",
  description:
    "气雾型衣物预洗喷雾，含强力洁净成分，洗衣前直接喷于污渍处，静置 1 至 2 分钟，让污渍松脱后再按正常程序洗涤。领口、袖口等难洗部位可先行处理，汗渍、茶渍、油渍、墨水渍、奶油渍与化妆品渍都在适用范围之内。",
  priceCny: 54,
  officialPriceCny: 54,
  salesText: "已售 3.8 万",
  collectionCount: 4092,
  badges: ["强力洁净成分", "预洗免搓", "环保推进剂"],
  galleryMode: "poster",
  theme: {
    forest: "#12546d",
    forestDeep: "#0b3b4d",
    green: "#1a93ad",
    greenSoft: "#e1f2f6",
    heroBg: "#f5fafb",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_403_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 18 },
    (_, index) =>
      `${AMWAY_403_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_403_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_403_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY AMWAY HOME",
    title: "洗衣前多一步，顽渍少一点",
    description:
      "不必反复揉搓，也不用把整件衣服泡进水里；喷一喷，让污渍先松脱，再交给日常洗衣程序。",
  },
  highlights: [
    {
      icon: "flask",
      title: "强力洁净成分",
      description:
        "针对汗渍、茶渍、油渍、墨水渍、奶油渍与化妆品渍等常见污渍，洗衣前先喷一喷，帮助顽渍松脱。",
    },
    {
      icon: "droplets",
      title: "免搓局部预洗",
      description:
        "距离衣物约 15 公分直接喷洒，静置 1 至 2 分钟即可，无须擦刷揉搓，领口、袖口等难洗部位也能从容处理。",
    },
    {
      icon: "leaf",
      title: "环保推进剂",
      description:
        "采用环保推进剂，避免破坏臭氧层；搭配安利优生活®衣洁系列洗衣产品使用，效果更佳。",
    },
  ],
  story: {
    kicker: "LAUNDRY ROUTINE",
    title: "白衬衫的领口，先喷一喷",
    description:
      "周五晚上，把换下来的衣服摊开：领口留着一圈汗渍，前襟溅上了火锅油点，袖口也已经发黑。先在这些地方喷一喷，等上一两分钟，再放进洗衣机，剩下的交给日常洗涤。",
    note: "污渍放得越久越难洗。预洗喷洁剂把「预处理」这一步做得足够简单：不用调配，不用揉搓，喷完静置，未干前按正常程序洗涤即可。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT PARAMETERS",
    title: "产品参数",
    unit: "使用参考",
    note: "参数与用法整理自官方详情长图；实际用量与适用面料以包装标示为准。",
    items: [
      { label: "净含量", value: "350 克", note: "气雾罐装" },
      { label: "保质期", value: "三年", note: "以包装标示为准" },
      { label: "喷洒距离", value: "约 15 公分", note: "直接喷于污渍处" },
      { label: "静置时间", value: "1–2 分钟", note: "无须擦拭，未干前洗涤" },
      {
        label: "常见污渍",
        value: "汗渍 / 茶渍 / 油渍",
        note: "另有墨水渍、奶油渍、化妆品渍",
      },
      {
        label: "使用温度",
        value: "5°C 以上",
        note: "低于 5°C 可能影响产品效果发挥",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用方法、存放条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "要注意",
  },
  closing: {
    kicker: "CLEAN BEFORE THE WASH",
    title: "洗衣前一步，白衣更从容。",
    description: "从领口和袖口开始，把难洗的污渍留在预洗这一步。",
  },
  specs: [
    { label: "商品编号", value: "403" },
    { label: "品牌", value: "安利优生活 AMWAY HOME" },
    { label: "产品名称", value: "安利优生活®预洗喷洁剂" },
    { label: "净含量", value: "350 克" },
    { label: "产品类型", value: "衣物预洗喷洁剂（气雾剂）" },
    {
      label: "适用衣物",
      value: "可水洗衣物；深色或易褪色衣物请先在不显眼处测试",
    },
    {
      label: "使用方法",
      value:
        "洗衣前距衣物约 15 公分喷于污渍，静置 1–2 分钟，无须擦拭，未干前按正常程序洗涤",
    },
    { label: "保质期", value: "三年" },
    {
      label: "保存方法",
      value: "50°C 以下干燥阴凉处，避免阳光暴晒；置于儿童不易触及处",
    },
    {
      label: "注意事项",
      value: "易燃气雾剂，勿向火焰或高温物体喷射，不可焚烧或刺穿罐身",
    },
    { label: "官方定价", value: "¥54.00" },
  ],
  usage:
    "洗衣前使用。将本品距离衣物约 15 公分，直接喷于污渍处；待 1 至 2 分钟让本品渗透衣物，无须擦拭，未干前按正常洗衣程序清洗。特别顽固的污渍可重复上述处理。使用前请先在衣物不显眼处喷上本品，再以湿布擦拭，测试是否褪色。",
  storage:
    "内含高压状态物，应置于 50°C 以下干燥阴凉处，避免阳光暴晒；为保证产品效果正常发挥，请于 5°C 以上使用。气雾容器不得再次灌装，不可焚烧或刺穿罐身；请置于儿童不易触及的地方。",
  warning:
    "本品为易燃气雾剂：勿向火焰或高温物体喷射，不可焚烧或刺穿罐身。避免接触眼睛，如不慎入眼，请立即用大量清水冲洗，并尽快诊治；大量吸入可能对身体有害，建议在通风处使用。请置于儿童不易触及的地方。",
  suitableFor:
    "领口、袖口等局部易脏部位的预处理，以及汗渍、茶渍、油渍、墨水渍、奶油渍、化妆品渍等常见污渍；适合有宝宝的家庭、上班族和常在外用餐的人群。",
  notSuitableFor:
    "深色、易褪色或娇贵面料衣物，建议先在不显眼处测试是否褪色后再使用；对本品成分敏感者请慎用。",
  skus: [
    {
      id: "amway-prewash-403-350g",
      name: "350 克 正装",
      subtitle: "气雾喷罐 · 局部预洗",
      priceCny: 54,
      netContentText: "350 克",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=403",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};

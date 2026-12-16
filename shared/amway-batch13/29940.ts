import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_29940_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/29940";

export const amwayProduct29940: AmwayProduct = {
  key: "amway-product-29940",
  skuCode: "29940",
  status: "preview",
  brand: "植小颜",
  brandEn: "ZHIXIAOYAN",
  category: "健康零食",
  name: "植小颜藤茶记",
  shortName: "有机藤茶",
  subtitle: "有机藤茶，独立小袋冲泡",
  description: "植小颜藤茶记选用有机藤茶原料，配料标示为显齿蛇葡萄叶，采用每袋 2.5g 的独立包装。每盒共 16 袋，适合以热水冲泡的日常饮茶场景。",
  priceCny: 99,
  officialPriceCny: 99,
  salesText: "已售 8453",
  collectionCount: 2401,
  badges: ["有机藤茶", "独立包装", "16 袋装"],
  galleryMode: "poster",
  theme: {
    forest: "#285944",
    forestDeep: "#173b2e",
    green: "#588b53",
    greenSoft: "#eef4e6",
    heroBg: "#f8faf3",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_29940_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_29940_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_29940_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_29940_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY VINE TEA",
    title: "一小袋，一杯日常藤茶",
    description: "配料、净含量与热水冲泡建议整理自官方产品资料；冲泡与贮存以包装标示为准。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "原料：有机藤茶",
      description: "产品规格标示的配料为有机藤茶（显齿蛇葡萄叶），每盒含 16 袋，每袋 2.5g。",
    },
    {
      icon: "package",
      title: "独立小袋，热水冲泡",
      description: "官方常见问题建议，每小包使用约 200ml、90°C 以上热水，冲泡 30 秒后饮用。",
    },
    {
      icon: "shield",
      title: "密封避光保存",
      description: "产品规格标示保质期为一年；贮存时置于阴凉干燥处，密封避光保存。",
    },
  ],
  story: {
    kicker: "A CUP IN EVERYDAY LIFE",
    title: "把一杯藤茶，放进日常",
    description: "工作间隙，取一只杯子，放入一小袋藤茶，加入热水，稍候片刻即可饮用。包装上的绿色植物图案，为日常茶饮添一点自然气息。",
    note: "每袋 2.5g、每盒 16 袋，净含量 40g；采用独立小袋包装，官方冲泡建议为约 200ml、90°C 以上热水。包装以植物图案与“藤茶记”字样呈现，适合日常冲泡饮用。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PACK & BREWING",
    title: "包装规格与冲泡参考",
    unit: "每盒规格",
    note: "净含量、配料、保质期与贮存方法整理自官方详情长图；冲泡建议整理自官方常见问题，具体以包装标示为准。",
    items: [
      { label: "配料", value: "有机藤茶", note: "显齿蛇葡萄叶" },
      { label: "每盒净含量", value: "40g", note: "以包装标示为准" },
      { label: "单袋规格", value: "2.5g", note: "16 袋/盒" },
      { label: "冲泡用水", value: "约 200ml", note: "每小包，官方常见问题建议" },
      { label: "冲泡水温", value: "90°C 以上", note: "冲泡 30 秒后饮用" },
      { label: "贮存方法", value: "阴凉干燥处", note: "密封避光保存" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "官方资料提供了热水冲泡建议及配料、净含量、保质期信息；保存与个人饮用习惯请结合包装标示确认。",
    usageTitle: "怎么冲泡",
    storageTitle: "怎么保存",
    warningTitle: "饮用前注意",
  },
  closing: {
    kicker: "A MOMENT FOR TEA",
    title: "让一杯藤茶，进入日常。",
    description: "热水冲泡，静候片刻；工作间隙或居家闲暇，为自己留一杯茶的时间。",
  },
  specs: [
    { label: "商品编号", value: "29940" },
    { label: "品牌", value: "植小颜 ZHIXIAOYAN" },
    { label: "产品名称", value: "植小颜藤茶记" },
    { label: "净含量", value: "40g（2.5g×16 袋）" },
    { label: "产品类型", value: "藤茶（日常冲泡饮用）" },
    { label: "使用方法", value: "每小包约 200ml、90°C 以上热水冲泡 30 秒后饮用" },
    { label: "保存方法", value: "置于阴凉干燥处，密封避光保存" },
    { label: "配料", value: "有机藤茶（显齿蛇葡萄叶）" },
    { label: "保质期", value: "一年" },
    { label: "官方定价", value: "¥99.00" },
  ],
  usage: "每小包使用约 200ml、90°C 以上热水冲泡，30 秒后饮用。独立小袋便于按袋取用；每日饮用量与冲泡细节以包装标示为准。",
  storage: "置于阴凉干燥处，密封避光保存。开封后请按包装标示妥善贮存。",
  warning: "本品为日常冲泡饮用的普通食品，不能代替特殊医学用途配方食品。饮用前请查看包装标示，并遵循包装说明冲泡及贮存。",
  suitableFor: "有日常冲泡饮茶习惯的消费者，可参考包装标示冲泡饮用。",
  notSuitableFor: "具体不适宜人群以包装标示为准。",
  skus: [
    {
      id: "amway-product-29940-40g-16",
      name: "40g（2.5g×16 袋）",
      subtitle: "独立小袋 · 热水冲泡",
      priceCny: 99,
      netContentText: "40g（2.5g×16 袋）",
      unitLabel: "盒",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=29940",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

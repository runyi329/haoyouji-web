import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41618_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41618";

export const amwayProduct41618: AmwayProduct = {
  key: "amway-product-41618",
  skuCode: "41618",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱健康梦之队纪念徽章礼盒",
  shortName: "徽章礼品套装",
  subtitle: "五款纪念徽章与相框陈列",
  description:
    "礼盒呈现五款纪念徽章，并配有仿胡桃木相框与UV铝底板。以巴黎塞纳河为背景，结合训练、凯旋门、跳台、领奖台与90周年纪念主题，适合收藏和陈列。",
  priceCny: 420,
  officialPriceCny: 420,
  salesText: "官网暂无销量数据",
  collectionCount: 39,
  badges: ["90周年纪念", "五款徽章", "锌合金工艺"],
  galleryMode: "poster",
  theme: {
    forest: "#514c38",
    forestDeep: "#353125",
    green: "#697c48",
    greenSoft: "#ecebdd",
    heroBg: "#faf8f0",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41618_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41618_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41618_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41618_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "90TH ANNIVERSARY",
    title: "把健康梦想，留进一方纪念盒",
    description: "礼盒以五款徽章与河岸主题底板，呈现纽崔莱90周年纪念与日常健康梦想。",
  },
  highlights: [
    {
      icon: "package",
      title: "五款纪念徽章",
      description: "90周年、日常训练、凯旋门、跳台与领奖台款组成纪念套装，搭配仿胡桃木相框陈列。",
    },
    {
      icon: "heart",
      title: "巴黎河岸主题",
      description: "底板以巴黎塞纳河为背景，将河岸与赛道线条融入画面，点缀植物图案与运动元素。",
    },
    {
      icon: "sparkles",
      title: "锌合金与烤玻璃漆",
      description: "徽章采用锌合金电镀与烤玻璃漆工艺，配蝴蝶扣；礼盒内配有UV铝底板。",
    },
  ],
  story: {
    kicker: "COMMEMORATIVE DISPLAY",
    title: "把一份纪念，摆在看得见的地方",
    description: "仿胡桃木相框与金色系底板相配，五款主题徽章点缀在巴黎塞纳河的画面中，既是收藏，也可融入桌面与墙面陈列。",
    note: "礼盒以90周年纪念与健康梦想为主题，将日常训练、凯旋门、跳台、领奖台四款运动主题徽章与周年徽章纳入同一画面。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "GIFT BOX COMPONENTS",
    title: "套装构成与材质",
    unit: "纪念礼盒",
    note: "套装与工艺资料来自官方详情长图；徽章数量、具体尺寸及包装以到货实物标示为准。",
    items: [
      { label: "纪念徽章", value: "5款", note: "90周年、日常训练、凯旋门、跳台、领奖台款" },
      { label: "徽章材质", value: "锌合金", note: "官方详情长图常见问答" },
      { label: "徽章工艺", value: "锌合金电镀", note: "烤玻璃漆，配蝴蝶扣" },
      { label: "相框", value: "仿胡桃木", note: "材质：饰面人造板；尺寸390×350mm±5mm" },
      { label: "展示底板", value: "UV铝底板", note: "材质：铝；尺寸350×310mm±5mm" },
      { label: "礼盒材质", value: "灰板裱充皮纸", note: "尺寸400×350×35mm±10mm" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "收藏与清洁须知",
    description: "下单前请确认套装构成、陈列方式与徽章保养说明。",
    usageTitle: "如何陈列与清洁",
    storageTitle: "如何存放",
    warningTitle: "保养注意事项",
  },
  closing: {
    kicker: "A COMMEMORATIVE BOX",
    title: "把健康梦想，留成一份纪念。",
    description: "90周年纪念款与四款运动主题徽章，配以相框陈列，为日常留下一方看得见的纪念。",
  },
  specs: [
    { label: "商品编号", value: "41618" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱健康梦之队纪念徽章礼盒" },
    { label: "净含量", value: "1 件（礼盒套装，官方未提供净重）" },
    { label: "产品类型", value: "纪念徽章礼品套装（辅销产品）" },
    {
      label: "套装构成",
      value: "90周年纪念、日常训练、凯旋门、跳台、领奖台五款徽章；仿胡桃木相框、UV铝底板及礼盒",
    },
    { label: "使用方法", value: "用于收藏与陈列；徽章配蝴蝶扣，清洁后充分冲净并擦干" },
    {
      label: "保存方法",
      value: "干燥通风、避光处存放，避免高温、潮湿及徽章间摩擦",
    },
    { label: "相框尺寸", value: "390 × 350mm ±5mm（以包装标示为准）" },
    { label: "UV铝底板尺寸", value: "350 × 310mm ±5mm（以包装标示为准）" },
    { label: "礼盒尺寸", value: "400 × 350 × 35mm ±10mm（以包装标示为准）" },
    { label: "徽章材质与工艺", value: "锌合金电镀、烤玻璃漆，配蝴蝶扣" },
    { label: "官方定价", value: "¥420.00" },
  ],
  usage:
    "用于收藏与陈列。徽章平时可用软毛刷轻轻刷去尘垢，切勿用力过猛，以免刮伤表面。较脏时可浸入清水，配合中性清洁剂清洁，避免使用酸性、碱性等刺激性清洁剂；充分冲洗干净后擦干水分。油污可使用酒精棉球擦拭，避免含酸、碱等腐蚀性物质。",
  storage:
    "存放于干燥通风、避光处，避免暴晒、高温和潮湿环境。避免与其他金属，尤其是不同材质的徽章摩擦，以免造成氧化、划痕。长期未使用时，建议定期检查。",
  warning:
    "徽章采用锌合金材质，避免碰撞，尤其是刻有字样、图案的部分。避免使用过硬、锋利或有刺激性的物品擦拭；清洁时避免酸性、碱性等腐蚀性物质。礼盒及徽章为纪念收藏用品，请勿作为食品或营养补充产品使用。",
  suitableFor: "适合用于90周年纪念收藏、桌面或墙面陈列与礼品用途。",
  notSuitableFor: "本品为纪念徽章礼盒，非食品、非营养补充产品，不作食用用途。",
  skus: [
    {
      id: "amway-badge-gift-set-41618",
      name: "纪念徽章礼盒",
      subtitle: "五款纪念徽章 · 仿胡桃木相框",
      priceCny: 420,
      netContentText: "1 件（礼盒套装）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41618",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH14_PREVIEW_AUTHORIZATION_NOTE,
  },
};

import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40515_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40515";

export const amwayProduct40515: AmwayProduct = {
  key: "amway-product-40515",
  skuCode: "40515",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "美肤护理 · 洁面",
  name: "雅姿®保湿洁面慕斯",
  shortName: "保湿洁面慕斯",
  subtitle: "一按绵密奶泡，温和洁净日常肌肤",
  description:
    "雅姿®保湿洁面慕斯为145毫升单瓶泡沫洁面。按压泵头即可取用绵密泡沫，清洁面部后以清水冲净。官方商品资料介绍了氨基酸衍生物及紫苏、芦荟提取物等特色信息；实际成分、使用感受和效果以到货包装标示及个人体验为准。",
  priceCny: 248,
  officialPriceCny: 248,
  salesText: "官网参考价 ¥248 · 净含量145ml",
  collectionCount: 0,
  badges: ["145ml 单瓶", "按压即出泡沫", "雅姿日常洁面"],
  galleryMode: "product",
  theme: {
    forest: "#167f83",
    forestDeep: "#07585e",
    green: "#36aeb0",
    greenSoft: "#e4f7f7",
    heroBg: "#effbfc",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40515_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_40515_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40515_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "洁面日常",
    title: "一按即出泡，轻松完成洁面",
    description:
      "浅水蓝色调的按压式泡沫洁面，净含量145ml。官方图文强调绵密泡沫、温和洁净与舒适的洁面体验。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "按压即出绵密泡沫",
      description:
        "泵头按压即可取用泡沫，省去手动起泡步骤；官方商品图标示一按取泡、可精准掌握用量。",
    },
    {
      icon: "sparkles",
      title: "洁净与水润体验",
      description:
        "官方资料将产品定位为保湿洁面慕斯，并介绍温和洁净、清洁后不紧绷的使用体验。个体感受可能不同。",
    },
    {
      icon: "leaf",
      title: "详情图所示植萃信息",
      description:
        "官方详情图列出复合植萃紫苏与芦荟提取物；另介绍宏邦奇亚白奇亚籽相关内容。具体成分表与含量以产品包装标示为准。",
    },
  ],
  story: {
    kicker: "洁面小步骤",
    title: "按一下，让泡沫接手日常清洁",
    description:
      "先以清水润湿面部，按压泵头取适量慕斯，在面部轻柔打圈清洁，再用清水充分冲洗。随后按日常护肤步骤继续使用爽肤水等产品。",
    note:
      "本商品为雅姿®保湿洁面慕斯单瓶，不包含详情图中搭配展示的爽肤水、面霜、按摩膏或其他护肤品。商品页面及图片中的产品搭配仅用于展示护肤步骤，不代表随商品附赠。",
    captionLabel: "官方商品资料",
    captionNote:
      "商品名称、规格、价格与特色信息整理自安利云购商品资料及本SKU官方图片；实际包装版本、成分与使用说明以收到的实物标示为准。",
  },
  facts: {
    kicker: "PRODUCT DETAILS",
    title: "单瓶规格与洁面特点",
    unit: "单瓶 145ml",
    note:
      "本品为面部清洁化妆品，不适用营养成分表。详情图中可确认的特色成分名称仅作官方图文信息整理，完整配方和标示以包装为准。",
    items: [
      {
        label: "净含量",
        value: "145ml",
        note: "官方商品资料及包装图标示；单瓶规格",
      },
      {
        label: "产品形态",
        value: "泡沫洁面慕斯",
        note: "泵头按压取泡，非洁面皂或组合套装",
      },
      {
        label: "洁面成分信息",
        value: "氨基酸衍生物",
        note: "官方详情图标注；不据此推断完整配方或成分含量",
      },
      {
        label: "详情图植萃信息",
        value: "紫苏、芦荟提取物",
        note: "官方详情图标注的复合植萃信息；以实物包装成分表为准",
      },
      {
        label: "商品备案号",
        value: "粤G妆网备字2021108438",
        note: "官方商品资料所列",
      },
    ],
  },
  specs: [
    { label: "商品编号", value: "40515" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®保湿洁面慕斯" },
    { label: "产品类别", value: "泡沫洁面" },
    { label: "净含量", value: "145ml" },
    { label: "包装形式", value: "按压泵瓶，单瓶" },
    { label: "官方参考价格", value: "¥248" },
    { label: "化妆品备案号", value: "粤G妆网备字2021108438" },
    {
      label: "成分与包装说明",
      value: "详情图介绍氨基酸衍生物、紫苏与芦荟提取物等信息；完整成分表及实际包装标示以到货商品为准",
    },
  ],
  notice: {
    kicker: "使用前须知",
    title: "规格、用法与包装请以实物为准",
    description:
      "本商品为145ml单瓶面部洁面慕斯。详情展示的其他雅姿护肤品不包含在本商品内；购买前请核对商品名称、规格和到货包装。",
    usageTitle: "怎么用",
    storageTitle: "怎么保存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "日常洁面",
    title: "从一泵泡沫开始，完成清爽洁面",
    description:
      "145ml按压式洁面慕斯，取泡后轻柔清洁面部并用清水冲净；后续护肤按个人日常习惯进行。",
  },
  usage:
    "先用清水润湿面部，按压泵头取适量泡沫，轻柔按摩清洁面部，再以清水充分冲洗干净。避免将产品直接用于眼睛周围；若不慎入眼，立即用清水冲洗。具体使用频次及注意事项请遵循实物包装说明。",
  storage:
    "请按产品包装标示保存，避免阳光直射及高温环境；使用后盖好瓶盖并放在儿童不易触及处。详情图片未能清晰辨读更具体的储存条件，以到货包装说明为准。",
  warning:
    "仅供外用。使用过程中如出现不适，请停止使用；如不慎入眼，立即用清水冲洗。包装背面小字在现有图片中无法可靠辨读，其他注意事项和适用说明请以到货包装标示为准。",
  suitableFor:
    "适合寻找日常面部泡沫洁面产品、偏好按压取泡形式的消费者。官方资料未提供更具体的适用肤质承诺，请结合个人肤质及实物包装说明选择。",
  notSuitableFor:
    "官方可读资料未标示专门的不适宜人群；不对特定肤质或人群作额外排除判断。对化妆品成分有已知敏感情况者，使用前请核对完整包装成分并谨慎选择；使用不适时停止使用。",
  skus: [
    {
      id: "amway-product-40515-145ml",
      name: "145ml 单瓶",
      subtitle: "雅姿®保湿洁面慕斯",
      priceCny: 248,
      netContentText: "145ml",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40515",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

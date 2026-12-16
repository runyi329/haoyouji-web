import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_82855_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/82855";

export const amwayProduct82855: AmwayProduct = {
  key: "amway-product-82855",
  skuCode: "82855",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "精华",
  name: "ARTISTRY雅姿美肤定制精华液",
  shortName: "美肤定制精华",
  subtitle: "基础精华 · 搭配定制",
  description:
    "雅姿美肤定制精华液以 24mL 基础精华液为产品定位，官方资料列出黑加仑、绿茶、红石榴、针叶樱桃与菠菜五大植物精粹。本品需搭配精华原液使用，官方提示不可单独使用；五款搭配使用的精华原液现已停售，购买前请结合实际需求确认。",
  priceCny: 225,
  officialPriceCny: 225,
  salesText: "已售 188",
  collectionCount: 66,
  badges: ["24mL", "五种植萃", "搭配定制"],
  galleryMode: "poster",
  theme: {
    forest: "#5f5245",
    forestDeep: "#332f2a",
    green: "#a78b66",
    greenSoft: "#f0ebe4",
    heroBg: "#faf9f7",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_82855_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 18 },
    (_, index) =>
      `${AMWAY_82855_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_82855_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_82855_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "PERSONALIZED SERUM",
    title: "基础精华，留待搭配",
    description:
      "官方将本品定位为定制精华的基础，强调需混入精华原液后使用；先确认当前配套与使用条件。",
  },
  highlights: [
    {
      icon: "package",
      title: "基础精华 · 24mL",
      description:
        "官方规格标示为 24mL。基础精华液定位，为精华原液搭配提供稳定的皮肤基础，不能单独使用。",
    },
    {
      icon: "leaf",
      title: "五大植物精粹",
      description:
        "官方资料列出黑加仑、绿茶、红石榴、针叶樱桃与菠菜五大植物精粹。本品为需要搭配使用的基础精华液。",
    },
    {
      icon: "droplets",
      title: "定制混合步骤",
      description:
        "官方旧定制步骤为混入 1–3 支不同精华原液，混合后晃动 60 秒。当前五款搭配原液已停售，使用前请先确认。",
    },
  ],
  story: {
    kicker: "CUSTOM SKINCARE",
    title: "一份基础，先确认如何搭配",
    description:
      "透明瓶身与银色泵头，官方资料将五种植物精粹与基础精华液配方联系在一起。",
    note:
      "本品官方定位是定制精华的基础，不是可以单独使用的精华原液。主图与详情页明确提示五款搭配精华原液现已停售；包装版本、保存条件及后续使用情况，请以官方说明和实物标示为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY INFORMATION",
    title: "规格与定制用法",
    unit: "官方资料",
    note:
      "规格来自官方属性，植物与步骤来自详情长图。以下为官方历史搭配说明，不代表配套原液当前仍有供应。",
    items: [
      {
        label: "官方规格",
        value: "24mL",
        note: "官方规格属性标示；实际净含量以包装标示为准",
      },
      {
        label: "产品定位",
        value: "基础精华液",
        note: "为精华原液搭配提供皮肤基础",
      },
      {
        label: "植物精粹",
        value: "五大植物",
        note: "黑加仑、绿茶、红石榴、针叶樱桃、菠菜",
      },
      {
        label: "单瓶搭配",
        value: "1–3 支",
        note: "官方旧定制说明；五款搭配精华原液现已停售",
      },
      {
        label: "混合时间",
        value: "60 秒",
        note: "原液释放后装回泵头，晃动瓶身使其混合均匀",
      },
      {
        label: "使用顺序",
        value: "水、肌底液之后",
        note: "眼霜、面霜或乳液之前；白天使用后建议搭配防晒",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "本品不可单独使用，五款搭配精华原液已停售。混合步骤、使用顺序与保存要求，请先确认。",
    usageTitle: "混合与使用步骤",
    storageTitle: "保存与使用期限",
    warningTitle: "安全使用",
  },
  closing: {
    kicker: "CHECK BEFORE USE",
    title: "购买前，先确认搭配。",
    description:
      "官方明确提示本品不可单独使用，五款搭配精华原液现已停售。请结合实际需求，并先向官方客服确认配套与使用情况。",
  },
  specs: [
    { label: "商品编号", value: "82855" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "ARTISTRY雅姿美肤定制精华液" },
    { label: "净含量", value: "24mL（官方规格标示，以包装标示为准）" },
    {
      label: "产品类型",
      value: "面部精华液（基础精华，需搭配精华原液使用，不可单独使用）",
    },
    {
      label: "官方系列",
      value: "雅姿个性化系列；官方 SKU 名称为雅姿美肤定制精华液-基础精华[定制精华]",
    },
    {
      label: "主要植物",
      value:
        "官方资料列出黑加仑、绿茶、红石榴、针叶樱桃、菠菜五大植物精粹；完整成分及含量以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "取下泵头；将 1–3 支精华原液分别拧紧至瓶口，缓慢反向拧松使原液充分释放，拧开并丢弃空容器；将泵头插入瓶口，用力旋转卡牢；晃动瓶身 60 秒至混合均匀，取用量以包装标示为准",
    },
    {
      label: "使用顺序",
      value: "柔肤水、肌底液之后，眼霜与面霜或乳液之前；白天使用后建议搭配防晒",
    },
    {
      label: "保存方法",
      value: "使用前按包装标示保存，开封后注意避免污染；具体保存条件与使用期限以包装标示为准",
    },
    {
      label: "搭配提示",
      value: "本品不可单独使用；官方主图及详情页提示五款搭配使用的精华原液现已停售，购买前请先确认配套与使用情况",
    },
    {
      label: "安全提示",
      value: "仅限外用，避免直接接触眼睛；如出现过敏或不适请停止使用，置于儿童不易触及处",
    },
    { label: "官方定价", value: "¥225.00" },
  ],
  usage:
    "本品须搭配精华原液使用，不可单独使用。按官方混合步骤取下泵头，将 1–3 支精华原液分别拧紧至瓶口，缓慢反向拧松使原液释放，待充分释放后拧开并丢弃空容器；将泵头插入瓶口并旋转卡牢，晃动瓶身 60 秒使混合均匀。随后于柔肤水、肌底液之后，眼霜与面霜或乳液之前使用，具体取用量与频率以包装标示为准；白天使用后建议搭配防晒。官方同时提示五款搭配使用的精华原液现已停售，开始使用前请先向官方客服确认。",
  storage:
    "使用前请按包装标示保存，开封后注意保持瓶口清洁，避免污染。官方图片未列明具体保存温度或开封使用期限，请以到货包装标示为准，不自行延长标示使用期限。",
  warning:
    "本品不可单独使用。仅限外用，避免直接接触眼睛；如出现过敏或不适，请停止使用。请置于儿童不易触及处。主图与详情页提示五款搭配使用的精华原液现已停售，在未确认配套与使用条件前，不建议购买或直接使用；具体成分、用量与使用期限以包装标示为准。",
  suitableFor:
    "官方资料将本品定位为搭配精华原液定制使用的基础精华液。是否适合个人肌肤需求，请结合实物标示与官方客服说明确认。",
  notSuitableFor:
    "不可单独使用；官方标注五款搭配精华原液现已停售，配套未确认时请勿直接使用或购买。",
  skus: [
    {
      id: "amway-product-82855-base-24ml",
      name: "基础精华 · 24mL",
      subtitle: "基础精华液 · 需搭配使用",
      priceCny: 225,
      netContentText: "24mL",
      unitLabel: "套",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=82855",
    collectedAt: "2026-12-16",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH13_PREVIEW_AUTHORIZATION_NOTE,
  },
};

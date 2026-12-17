import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_98673_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/98673";

export const amwayProduct98673: AmwayProduct = {
  key: "amway-product-98673",
  skuCode: "98673",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿爱己礼盒套装",
  shortName: "雅姿爱己礼盒套装",
  subtitle: "爱己礼盒，三款正装",
  description:
    "雅姿爱己礼盒以红金爱心造型呈现，内含臻透焕白精华乳霜、玻尿酸钠维C多效精华液与三维御时粉金胶囊精华三款正装单品。官方图示购买一件礼盒附赠雅姿小莲蓬按摩棒一件，适合日常护肤组合与礼盒购买场景。",
  priceCny: 2370,
  officialPriceCny: 2370,
  salesText: "已售 122",
  collectionCount: 293,
  badges: ["三款正装", "专属礼赠", "红金爱心"],
  galleryMode: "poster",
  theme: {
    forest: "#9d2943",
    forestDeep: "#5c2536",
    green: "#c44562",
    greenSoft: "#fbe7ec",
    heroBg: "#fff7f9",
  },
  galleryImages: Array.from(
    { length: 4 },
    (_, index) => `${AMWAY_98673_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 7 },
    (_, index) =>
      `${AMWAY_98673_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_98673_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_98673_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "ARTISTRY SELF-CARE SET",
    title: "为自己准备的护肤礼盒",
    description:
      "官方清单列出三款正装护肤单品，以红金爱心礼盒收纳；具体护肤组合与购买方式，按各单品包装及官方页面标示使用。",
  },
  highlights: [
    {
      icon: "package",
      title: "三款正装，组合入盒",
      description:
        "官方详情清单列出臻透焕白精华乳霜50g、玻尿酸钠维C多效精华液12ml+1.34g，以及三维御时粉金胶囊精华60粒。",
    },
    {
      icon: "droplets",
      title: "按步骤，安排夜间护肤",
      description:
        "官方建议每晚使用。先取3滴管小橘灯分别滴于两颊、额头、下巴，搓热双手平推按压；再取2勺锁白霜与1粒时光胶囊混合上脸，延展推开。",
    },
    {
      icon: "heart",
      title: "专属小莲蓬按摩棒",
      description:
        "官方图示每件礼盒附赠雅姿小莲蓬按摩棒1件，赠品随礼盒发出，不放在礼盒内。礼盒数量有限，具体赠礼以购买页面及包装标示为准。",
    },
  ],
  story: {
    kicker: "LOVE YOURSELF",
    title: "爱己生光，把礼盒留给自己",
    description:
      "红色爱心礼盒与金色线条相衬，双开门打开后是三款护肤正装，为夜间护肤留出完整的一段日常。",
    note:
      "官方详情标注礼盒尺寸为25×25×10cm，盒内采用镂空爱心艺术呈现；三款正装搭配专属小莲蓬按摩棒赠礼，具体内容及赠礼以购买页面和到货实物为准。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "BUNDLE CONTENTS",
    title: "礼盒内容与使用安排",
    unit: "三款正装",
    note: "净含量、套装清单及礼盒尺寸整理自官方详情图；各单品完整成分及包装信息以实物标示为准。",
    items: [
      { label: "套装构成", value: "三款正装", note: "另有雅姿小莲蓬按摩棒赠礼1件" },
      { label: "锁白霜", value: "50g", note: "雅姿臻透焕白精华乳霜，官方清单标示编号41224" },
      { label: "小橘灯", value: "12ml + 1.34g", note: "雅姿玻尿酸钠维C多效精华液，官方清单标示编号41069" },
      { label: "时光胶囊", value: "60粒", note: "雅姿三维御时粉金胶囊精华，官方清单标示编号41533" },
      { label: "礼盒尺寸", value: "25×25×10cm", note: "官方详情标注，实际以包装标示为准" },
      { label: "专属赠礼", value: "小莲蓬按摩棒1件", note: "随礼盒发出，不放在礼盒内；以购买页面标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "护肤步骤、单品保存要求与礼赠发货方式，请先确认。",
    usageTitle: "怎么安排护肤步骤",
    storageTitle: "怎么保存单品",
    warningTitle: "使用与赠礼注意",
  },
  closing: {
    kicker: "A MOMENT FOR YOURSELF",
    title: "留一点时间，照顾自己。",
    description: "打开爱己礼盒，按官方建议的护肤步骤，完成今天的夜间护肤日常。",
  },
  specs: [
    { label: "商品编号", value: "98673" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿爱己礼盒套装" },
    {
      label: "净含量",
      value: "臻透焕白精华乳霜50g + 玻尿酸钠维C多效精华液12ml+1.34g + 三维御时粉金胶囊精华60粒",
    },
    { label: "产品类型", value: "护肤礼盒套装（三款正装）" },
    {
      label: "礼盒内容",
      value: "雅姿臻透焕白精华乳霜50g（锁白霜，编号41224）；雅姿玻尿酸钠维C多效精华液12ml+1.34g（小橘灯，编号41069）；雅姿三维御时粉金胶囊精华60粒（时光胶囊，编号41533）",
    },
    {
      label: "专属赠礼",
      value: "雅姿小莲蓬按摩棒1件，随礼盒发出，不放在礼盒内；具体以购买页面标示为准",
    },
    { label: "礼盒尺寸", value: "25×25×10cm（以包装标示为准）" },
    {
      label: "使用方法",
      value: "官方建议每晚使用。Step1：取3滴管小橘灯，分别滴于两颊、额头、下巴，搓热双手，平推按压；Step2：取2勺锁白霜与1粒时光胶囊，混合上脸，延展推开",
    },
    {
      label: "保存方法",
      value: "以各单品包装标示为准；避免高温、阳光直射，开封后按单品标示使用",
    },
    { label: "官方定价", value: "¥2,370.00" },
  ],
  usage:
    "官方建议每晚使用。Step1：取3滴管雅姿小橘灯，分别滴于两颊、额头、下巴，搓热双手，平推按压促渗；Step2：取2勺雅姿锁白霜与1粒雅姿时光胶囊，混合上脸，延展推开。",
  storage:
    "各单品保存方式、生产批号及限期使用日期，以包装标示为准。避免高温、阳光直射，开封后按单品标示使用。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。礼盒与赠礼数量有限，购买及发货内容以官方页面标示为准；赠品随礼盒发出，不放在礼盒内。",
  suitableFor:
    "关注精华、乳霜及胶囊护肤组合，并有礼盒购买需求的成年人。各单品适用肤质以包装标示为准。",
  notSuitableFor:
    "肌肤有破损、红肿或其他不适时请暂停使用；对任一单品成分过敏者请勿使用。具体适用与不适用人群以各单品包装标示为准。",
  skus: [
    {
      id: "amway-product-98673-gift-set",
      name: "雅姿爱己礼盒套装 · 三款正装",
      subtitle: "附雅姿小莲蓬按摩棒1件（以页面标示为准）",
      priceCny: 2370,
      netContentText:
        "臻透焕白精华乳霜50g + 玻尿酸钠维C多效精华液12ml+1.34g + 三维御时粉金胶囊精华60粒",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=98673",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

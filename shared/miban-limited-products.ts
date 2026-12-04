/**
 * 米伴静态限时商品目录。
 *
 * 仅用于一次性上架、不提供运营后台编辑的商品。前后端共同使用：
 * - 前端仅展示公开商品内容；
 * - 服务端按此配置核验 SKU、数量和价格，绝不信任浏览器传入的金额。
 */
import { HERBALIFE_THEME } from "./herbalife-theme";
import {
  LINGCHUANG_THEME,
  MAJIAYOU_THEME,
  MIDANIANG_THEME,
  TUOQUETANG_THEME,
  WANGKA_THEME,
  majiayouImage,
  tuoquetangImage,
} from "./miban-limited-brand-config";
import { midaniangSelectionAssets } from "./midaniang-selection-assets";
import type { ProductBasicInformation, ProductShippingPolicy } from "./miban-product-basics";
import type { D19PhysicalQuota } from "./miban-architecture-d19-physical-quota";
import { mibanSpanishWineProducts } from "./miban-spanish-wines";
import { mibanSpanishHamProduct, mibanSpanishHamProducts } from "./miban-spanish-ham";
import { mibanNextHerbalifeProducts } from "./miban-herbalife-next";
import { mibanHerbalifeSkinProducts } from "./miban-herbalife-skin";
import { WANGKA_ASSETS } from "./wangka-selection-assets";
import { mibanJianghaiProducts } from "./miban-jianghai-products";

export type LimitedProductSku = {
  id: string;
  /** 新增规格只能从本商品既有模板SKU继承图片；身份一经保存不可变。 */
  sourceSkuId?: string;
  /** D19: only declarations/review evidence, NEVER a second quantity ledger. */
  physicalQuota?: D19PhysicalQuota;
  /** 新SKU首次保存不可售，库存运营由独立库存状态表明确配置。 */
  productBasics?: { isNew: true; sourceSkuId: string };
  name: string;
  subtitle: string;
  priceCny: number;
  marketPriceCny?: number;
  featured?: boolean;
  quantityPerOrder: number;
  unitLabel: "盒" | "瓶" | "套" | "箱" | "袋" | "包" | "支" | "个" | "份" | "件" | "只" | "罐";
  netContentText: string;
  packagingText?: string;
  compositionText?: string;
  /** 鲜果每个售卖单位的准确颗数，下单时快照保存，不由价格/重量反推。 */
  fruitCountPerUnit?: number;
  /** 酒类每个售卖单位包含的瓶数；购买数量仍以unitLabel为计价与库存单位。 */
  bottleCountPerUnit?: number;
  maxPurchaseQty: number;
  active: boolean;
  /** 多口味商品在选择规格后展示对应包装图。 */
  image?: string;
  /** 详情页首屏使用的独立轮播视觉，未设置时沿用包装图。 */
  heroImages?: string[];
  /** 选择此规格后在图文详情区展示的官方包装或详情海报。 */
  detailImage?: string;
  /** 选择此规格后按官方页面顺序纵向展示的全部商品图片。 */
  detailImages?: string[];
  /** 未核实新版包装图的口味不展示旧图，价格与口味仍可选。 */
  packagingImagePending?: boolean;
  /** 同款不同口味分别保留各自的官方简介、用法及注意事项。 */
  description?: string;
  usage?: string;
  warning?: string;
};

export type LimitedProduct = {
  key: string;
  status: "draft" | "on_sale" | "off_sale";
  /** 非品牌型频道（如江海鲜选）的主归属；未设置时按品牌名解析。 */
  collectionSlug?: string;
  /** 除主品牌频道外，商品还可同时归属的产地/主题频道。 */
  collections?: string[];
  /** 独立设计的商品故事页；设置后列表直接进入该页，购买仍走统一结算路由。 */
  detailPath?: string;
  /** 退场商品从前台列表彻底隐藏，后台与历史订单身份仍保留。 */
  hiddenFromStorefront?: boolean;
  /** 只读解析后的基础资料版本，报价指纹必须包含version与shipping。 */
  productBasics?: {
    version: number;
    information: ProductBasicInformation;
    /** Explicit removal tombstones suppress erroneous template fallbacks. */
    removeInformation?: (keyof ProductBasicInformation)[];
    shipping: ProductShippingPolicy;
    shippingText: string;
    addedSkuIds: string[];
  };
  /** 可在正式前台展示资料页，但仍保持draft，绝不初始化库存或开放购买。 */
  publicPreview?: boolean;
  brand: string;
  /** 同一键下的商品可加入同一张限时订单；未配置时仅允许本商品自身合单。 */
  checkoutGroupKey?: string;
  category: string;
  card: {
    badge: string;
    title: string;
    subtitle: string;
    highlights: string[];
    image: string;
    theme: { accent: string; background: string };
  };
  detail: {
    title: string;
    subtitle: string;
    tags: string[];
    /** 多SKU商品在前台选择区的称呼；食品口味、箱装规格与价格可分别准确表述。 */
    skuSelectionLabel?: "口味" | "规格" | "价格";
    heroImages: string[];
    /** 首屏商品图比例；独立故事页常用的 4:5 竖图可满铺显示。 */
    heroAspect?: "1/1" | "4/5" | "3/2";
    /** 首屏使用真实透明产品图时，可单独提供背景层，避免重绘包装。 */
    heroBackgroundImage?: string;
    detailImage?: string;
    detailImages?: string[];
    /** 商品详情图区域的来源说明；未设置时沿用官方资料的通用说明。 */
    detailImagesCaption?: string;
    /** 多张独立竖图通过透明异形素材跨接缝连接，不裁切正文图片。 */
    posterPresentation?: { background: string; connectorImage: string };
    /** 将准确参数以可读文字呈现，不把年份、规格等仅烘焙进宣传图。 */
    factSheet?: { title: string; items: Array<{ label: string; value: string }> };
    /** 商品品鉴/保存建议；与酒庄官方参数分开标注来源性质。 */
    servingGuide?: {
      title: string;
      note?: string;
      items: Array<{ title: string; description: string }>;
    };
    /** 无缝衔接的手机端商品故事海报分段，用于承载产地、时令、风味等图文资料。 */
    storySections?: Array<{
      eyebrow: string;
      title: string;
      body: string;
      image: string;
      facts?: string[];
      align?: "left" | "right";
    }>;
    /** 竖版沉浸式商品故事的画布与文字遮罩；未配置时使用普通图文故事。 */
    storyPresentation?: {
      background: string;
      overlay: string;
    };
    /** 置于产品简介内的说明图片，例如使用方法或成分说明。 */
    introImage?: string;
    introImageAlt?: string;
    consumerNoticeImage?: string;
    productImage: string;
    /** 商品资料来源说明；未设置时使用品牌公开资料的通用提示。 */
    sourceNote?: string;
    description?: string;
    usage?: string;
    warning?: string;
    isOverseas?: boolean;
    logistics: Array<{ title: string; description: string }>;
    notices: Array<{ label: string; text: string }>;
  };
  skus: LimitedProductSku[];
  orderPolicy: {
    commissionEligible: boolean;
    allowAddressBook: boolean;
    allowFavorite: boolean;
    enableReview: boolean;
  };
};

const RED_GINSENG_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife-red-ginseng/v1";
const RED_GINSENG_MOBILE_IMAGE = `${RED_GINSENG_COS_BASE}/product-pack-mobile.png`;
const HERBALIFE_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v1";
const herbalifeImage = (product: string, file: string) =>
  `${HERBALIFE_COS_BASE}/${product}/${file}`;
const herbalifeTeaLemonDetailImage = (file: string) =>
  herbalifeImage("herbal-tea-lemon/user-detail-v2", file);
const herbalifeAloeDetailImage = (file: string) =>
  herbalifeImage("aloe-nutrition/user-detail-v2", file);
const herbalifeNingyouranDetailImage = (file: string) =>
  herbalifeImage("ningyouran-sleep-5in1/user-detail-v3", file);
const LINGCHUANG_PREVIEW_ASSET_BASE = "/miban-lingchuang-preview/v2";
const lingchuangPreviewImage = (file: string) =>
  `${LINGCHUANG_PREVIEW_ASSET_BASE}/${file}`;
const LINGCHUANG_IMMERSIVE_ASSET_BASE = "/miban-lingchuang-preview/v4";
const lingchuangImmersiveImage = (file: string) =>
  `${LINGCHUANG_IMMERSIVE_ASSET_BASE}/${file}`;
const LINGCHUANG_DETAIL_POSTER_ASSET_BASE = "/miban-lingchuang-preview/v5";
const lingchuangDetailPosterImage = (file: string) =>
  `${LINGCHUANG_DETAIL_POSTER_ASSET_BASE}/${file}`;
const LINGCHUANG_PQQ_ASSET_BASE = "/miban-lingchuang-preview/pqq-v1";
const lingchuangPqqImage = (file: string) =>
  `${LINGCHUANG_PQQ_ASSET_BASE}/${file}`;
const NINGYOURAN_DETAIL_IMAGES = [
  herbalifeNingyouranDetailImage("detail-01.jpg"),
  herbalifeNingyouranDetailImage("detail-02.jpg"),
  herbalifeNingyouranDetailImage("detail-03.jpg"),
  herbalifeNingyouranDetailImage("detail-04.jpg"),
  herbalifeNingyouranDetailImage("detail-05.jpg"),
  herbalifeNingyouranDetailImage("detail-06.jpg"),
  herbalifeNingyouranDetailImage("detail-07.jpg"),
  herbalifeNingyouranDetailImage("detail-08.jpg"),
  herbalifeNingyouranDetailImage("detail-09.jpg"),
  herbalifeNingyouranDetailImage("detail-10.jpg"),
  herbalifeNingyouranDetailImage("detail-11.jpg"),
];
const herbalifeRedBeanShakeDetailImage = (file: string) =>
  herbalifeImage("shake-red-bean/user-detail-v2", file);
const youthProteinMobileDetailImage = (file: string) =>
  herbalifeImage("youth-protein-portable/mobile-detail", file);
const youthProteinMobileHeroImage = (file: string) =>
  herbalifeImage("youth-protein-portable/mobile-hero", file);

const domesticLogistics: LimitedProduct["detail"]["logistics"] = [
  {
    title: "正品来源",
    description: "商品信息依据康宝莱官网公开资料整理，实际包装以到货实物为准。",
  },
  {
    title: "订单处理",
    description: "付款后由工作人员核对订单并安排后续发货。",
  },
  {
    title: "售后咨询",
    description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。",
  },
  {
    title: "适用提示",
    description:
      "请按商品包装及页面说明使用；如有特殊健康情况，请先咨询专业人士。",
  },
];

const tuoquetangLogistics: LimitedProduct["detail"]["logistics"] = [
  {
    title: "商品信息",
    description: "商品图片与资料由供货方提供，实际包装以到货实物为准。",
  },
  {
    title: "订单处理",
    description: "付款后由工作人员核对订单并安排后续发货。",
  },
  {
    title: "售后咨询",
    description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。",
  },
  {
    title: "使用提示",
    description: "请按商品实物包装及随附说明使用。",
  },
];

const majiayouLogistics: LimitedProduct["detail"]["logistics"] = [
  {
    title: "产区资料",
    description:
      "商品资料参照江西上饶广丰马家柚公开报道整理；实际发货鲜果以当季实物为准。",
  },
  {
    title: "订单处理",
    description: "付款后由工作人员核对订单并安排后续发货。",
  },
  {
    title: "鲜果收货",
    description:
      "鲜果在运输中会有自然成熟度差异，请签收时检查外箱和果品状态；如有问题请通过米伴订单页提交申请。",
  },
  {
    title: "售后咨询",
    description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。",
  },
];

const domesticOrderPolicy: LimitedProduct["orderPolicy"] = {
  commissionEligible: false,
  allowAddressBook: true,
  allowFavorite: true,
  enableReview: false,
};
const lingchuangLogistics: LimitedProduct["detail"]["logistics"] = [
  {
    title: "包装信息",
    description: "页面依据用户提供的真实商品包装整理，实际到货包装以实物为准。",
  },
  {
    title: "订单处理",
    description: "付款订单将由工作人员核对并安排后续发货。",
  },
  {
    title: "售后咨询",
    description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。",
  },
  {
    title: "食用提示",
    description: "请按商品销售包装标注的食用方法、食用量及注意事项使用。",
  },
];

const midaniangLogistics: LimitedProduct["detail"]["logistics"] = [
  {
    title: "订单处理",
    description: "付款后由工作人员核对订单并安排后续发货。",
  },
  {
    title: "售后咨询",
    description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。",
  },
];
const midaniangImageNotice = "页面图片为设计展示，实际商品包装以到货实物为准。";
const midaniangOrganicNote = "商家已确认获有机认证，具体认证信息以实物包装及商家提供资料为准。";

const HERBALIFE_NEW_PRODUCT_IMAGES = {
  protein: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/protein-400g/01.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/protein-400g/02.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/protein-400g/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/protein-400g/04.jpg",
  ],
  leftCarnitine: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/left-carnitine-1309/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/left-carnitine-1309/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/left-carnitine-1309/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/left-carnitine-1309/04.jpg",
  ],
  fiber: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fiber-1330/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fiber-1330/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fiber-1330/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fiber-1330/04.jpg",
  ],
  vitaminB: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/vitamin-b-1345/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/vitamin-b-1345/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/vitamin-b-1345/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/vitamin-b-1345/04.jpg",
  ],
  probiotic: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/01.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/02.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/03.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/04.png",
  ],
  vitaminC: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/vitamin-c/strawberry.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/vitamin-c/orange.png",
  ],
  garden9: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/04.jpg",
  ],
  fishOil: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fish-oil-l879/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fish-oil-l879/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fish-oil-l879/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/fish-oil-l879/04.jpg",
  ],
  arginineTaurine: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/arginine-taurine-1398/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/arginine-taurine-1398/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/arginine-taurine-1398/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/arginine-taurine-1398/04.jpg",
  ],
  cordyceps: [
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/cordyceps-1307/01.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/cordyceps-1307/02.png",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/cordyceps-1307/03.jpg",
    "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/cordyceps-1307/04.jpg",
  ],
} as const;

// User-supplied Garden9 posters, retained in original order and at original resolution.
const HERBALIFE_GARDEN9_USER_DETAIL_IMAGES = [
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/user-20261202/01-68c0c39ced8a.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/user-20261202/02-9ac4a375911c.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/user-20261202/03-1d3ea6561961.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/user-20261202/04-99446aad0e63.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/user-20261202/05-9f126560163f.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/garden9-1229/user-20261202/06-6fdf47771d78.png",
];

// User-supplied probiotic posters: preserve all nine originals and their supplied order.
const HERBALIFE_PROBIOTIC_USER_DETAIL_IMAGES = [
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/01-7e8619290743.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/02-859ed1a7773c.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/03-1f15b9dc12b8.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/04-5360af7ae914.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/05-0563441fc287.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/06-7195ac7ab551.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/07-eefd8ed91bb3.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/08-f77a44cc6011.jpg",
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/probiotic-1829/user-probiotic-20261202/09-86eac0367b78.jpg",
];

type HerbalifeNewConfig = {
  key: string;
  title: string;
  subtitle: string;
  category: string;
  asset: keyof typeof HERBALIFE_NEW_PRODUCT_IMAGES;
  badge: string;
  cardSubtitle: string;
  highlights: string[];
  tags: string[];
  description: string;
  usage: string;
  warning: string;
  sourceNote?: string;
  detailImages?: string[];
  detailImagesCaption?: string;
  selectionLabel?: "口味" | "规格";
  variants: Array<{ id: string; name: string; subtitle: string; priceCny: number; netContentText: string; imageIndex?: number }>;
};

// Transparent cutouts are list-only. Official detail and SKU photographs stay intact.
const HERBALIFE_LIST_CARD_IMAGE_OVERRIDES: Partial<Record<HerbalifeNewConfig["asset"], string>> = {
  protein: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/imported-20261204/herbalife-protein-400g/pack-4310dde65c.webp",
  probiotic: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/imported-20261204/herbalife-probiotic-1829/pack-332d49ab65.webp",
};

function createHerbalifeNewProduct(config: HerbalifeNewConfig): LimitedProduct {
  const images = [...HERBALIFE_NEW_PRODUCT_IMAGES[config.asset]];
  const detailImages = config.detailImages ?? (config.key === "herbalife-probiotic-1829" ? HERBALIFE_PROBIOTIC_USER_DETAIL_IMAGES : images);
  const detailImagesCaption = config.detailImagesCaption ?? (config.key === "herbalife-probiotic-1829" ? "以下图文由商家提供，实际商品信息以实物标签为准。" : "以下图片依据康宝莱中国官网公开商品资料整理，实际包装以到货实物为准。");
  return {
    key: config.key,
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: config.category,
    card: {
      badge: config.badge,
      title: config.title,
      subtitle: config.cardSubtitle,
      highlights: config.highlights,
      image: HERBALIFE_LIST_CARD_IMAGE_OVERRIDES[config.asset] ?? images[0],
      theme: { accent: HERBALIFE_THEME.primary, background: HERBALIFE_THEME.surfaceMuted },
    },
    detail: {
      title: config.title,
      subtitle: config.subtitle,
      tags: config.tags,
      skuSelectionLabel: config.selectionLabel ?? "规格",
      heroImages: images.slice(0, 2),
      detailImages,
      detailImagesCaption,
      productImage: images[0],
      sourceNote: config.sourceNote ?? "商品规格、价格与用法依据康宝莱中国官网公开资料整理；实际包装以到货实物为准。",
      description: config.description,
      usage: config.usage,
      warning: config.warning,
      logistics: domesticLogistics,
      notices: [
        { label: "官方资料", text: "中国商品价格与规格以康宝莱中国官网公开资料为准。" },
        ...(config.sourceNote ? [{ label: "包装提示", text: config.sourceNote }] : []),
      ],
    },
    skus: config.variants.map((variant, index) => {
      const image = images[variant.imageIndex ?? index % images.length];
      return {
        id: variant.id,
        name: variant.name,
        subtitle: variant.subtitle,
        priceCny: variant.priceCny,
        featured: index === 0,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: variant.netContentText,
        maxPurchaseQty: 10,
        active: true,
        image,
        heroImages: [image],
        detailImages,
      };
    }),
    orderPolicy: domesticOrderPolicy,
  };
}

const mibanNewHerbalifeProducts: LimitedProduct[] = [
  createHerbalifeNewProduct({ key: "herbalife-protein-400g", title: "蛋白粉", subtitle: "400g · 大豆分离蛋白与乳清蛋白双蛋白", category: "营养健康", asset: "protein", badge: "双蛋白", cardSubtitle: "400g · 大豆分离蛋白与乳清蛋白", highlights: ["400g", "双蛋白", "中国官方商品"], tags: ["双蛋白", "400g", "中国官方"], description: "蛋白粉含大豆分离蛋白和乳清蛋白，规格为400g。", usage: "每日1次，每次10g；请按包装及页面说明冲调食用。", warning: "请按商品包装说明使用；如有特殊健康情况，请先咨询专业人士。", variants: [{ id: "protein-400g", name: "400g/罐", subtitle: "400g · 产品编号 L1331", priceCny: 240, netContentText: "400g" }] }),
  createHerbalifeNewProduct({ key: "herbalife-left-carnitine-1309", title: "左旋肉碱红景天黄芪片", subtitle: "90片 · 产品编号1309", category: "营养健康", asset: "leftCarnitine", badge: "新旧包装替换中", cardSubtitle: "90片 · 中国官方商品", highlights: ["90片", "产品编号1309", "新旧包装替换中"], tags: ["90片", "产品编号1309", "新旧包装替换中"], description: "康宝莱牌左旋肉碱红景天黄芪片，90片装；中国官方资料标注保健功能为缓解体力疲劳。", usage: "每日2次，每次2片；请按包装及页面说明食用。", warning: "保健食品不是药物，不能代替药物；请按标签及说明书食用。", sourceNote: "中国官网显示该产品处于新旧包装替换中，实际包装以到货实物为准。", variants: [{ id: "left-carnitine-1309-90", name: "90片", subtitle: "产品编号1309", priceCny: 437, netContentText: "90片" }] }),
  createHerbalifeNewProduct({ key: "herbalife-fiber-1330", title: "草本膳食纤维粉", subtitle: "210g · 含菊粉", category: "营养健康", asset: "fiber", badge: "膳食纤维", cardSubtitle: "210g · 含菊粉", highlights: ["210g", "含菊粉", "中国官方商品"], tags: ["210g", "含菊粉", "冲调饮用"], description: "草本膳食纤维粉规格为210g，官方资料显示含菊粉。", usage: "每次约6g冲调饮用；每日食用量不宜超过153g。", warning: "请按包装及页面说明食用；如有特殊健康情况，请先咨询专业人士。", variants: [{ id: "fiber-1330-210g", name: "210g", subtitle: "产品编号1330", priceCny: 281, netContentText: "210g" }] }),
  createHerbalifeNewProduct({ key: "herbalife-vitamin-b-1345", title: "多种B族维生素片（橙子味）", subtitle: "橙子味 · 90片 · 产品编号1345", category: "维生素矿物质", asset: "vitaminB", badge: "橙子味", cardSubtitle: "橙子味 · 90片", highlights: ["橙子味", "90片", "每日1片"], tags: ["橙子味", "90片", "产品编号1345"], description: "多种B族维生素片（橙子味），90片装。", usage: "每日1次，每次1片；请按包装及页面说明食用。", warning: "请按商品包装说明使用；如有特殊健康情况，请先咨询专业人士。", variants: [{ id: "vitamin-b-1345-90", name: "橙子味", subtitle: "90片 · 产品编号1345", priceCny: 110, netContentText: "90片" }] }),
  createHerbalifeNewProduct({ key: "herbalife-probiotic-1829", title: "益生菌粉", subtitle: "30g · 至少300亿CFU活性益生菌", category: "营养健康", asset: "probiotic", badge: "2026新版素材", cardSubtitle: "30g · 无需冷藏", highlights: ["30g", "至少300亿CFU", "无需冷藏"], tags: ["30g", "活性益生菌", "无需冷藏"], description: "益生菌粉规格为30g，官方资料显示至少含300亿CFU活性益生菌，并含菊粉。", usage: "1平勺约1g兑约350ml饮品；无需冷藏，请按包装说明使用。", warning: "请勿使用过热饮品冲调；请按商品包装说明保存和食用。", sourceNote: "中国官网有2026年8月31日上传的新素材，页面未发布明确换新公告；实际包装以到货实物为准。", variants: [{ id: "probiotic-1829-30g", name: "30g", subtitle: "产品编号1829", priceCny: 269, netContentText: "30g" }] }),
  createHerbalifeNewProduct({ key: "herbalife-vitamin-c-1346", title: "维生素C片", subtitle: "90片 · 草莓味/橙子味可选 · 每片60mg", category: "维生素矿物质", asset: "vitaminC", badge: "两种口味", cardSubtitle: "草莓味/橙子味 · 90片", highlights: ["草莓味", "橙子味", "每片60mg"], tags: ["两种口味", "90片", "每片60mg"], selectionLabel: "口味", description: "维生素C片合并商品，草莓味和橙子味各为90片，每片含维生素C 60mg。", usage: "成人、孕妇及乳母按官方页面每日2次、每次1片；请以实物包装说明为准。", warning: "中国官网前台当前未稳定展示该商品，资料依据中国官方信息披露页整理；实际包装与标签为准。", sourceNote: "草莓味与橙子味均来自中国官方信息披露页，两个口味合并为一个商品选择。", variants: [{ id: "vitamin-c-1346-strawberry", name: "草莓味", subtitle: "90片 · 每片60mg", priceCny: 100, netContentText: "90片" , imageIndex: 0}, { id: "vitamin-c-1346-orange", name: "橙子味", subtitle: "90片 · 每片60mg", priceCny: 100, netContentText: "90片", imageIndex: 1 }] }),
  createHerbalifeNewProduct({ key: "herbalife-garden9-1229", title: "番茄红素葡萄籽蓝莓片", subtitle: "90g/120粒 · Garden 9", category: "营养健康", asset: "garden9", detailImages: HERBALIFE_GARDEN9_USER_DETAIL_IMAGES, detailImagesCaption: "以下图文及注册证书由商家提供，实际商品信息以实物标签为准。", badge: "Garden 9", cardSubtitle: "90g/120粒 · 9种植物来源", highlights: ["90g/120粒", "9种植物来源", "5重抗氧化"], tags: ["Garden 9", "120粒", "植物来源"], description: "康宝莱牌番茄红素葡萄籽蓝莓片，90g/120粒；官方资料介绍9种植物来源、7种膳食颜色与5重抗氧化。", usage: "每日2次，每次2片；请按包装及页面说明食用。", warning: "请按商品包装说明使用；如有特殊健康情况，请先咨询专业人士。", variants: [{ id: "garden9-1229-120", name: "90g/120粒", subtitle: "产品编号1229", priceCny: 460, netContentText: "90g/120粒" }] }),
  createHerbalifeNewProduct({ key: "herbalife-fish-oil-l879", title: "鱼油软胶囊", subtitle: "60粒 · DHA+EPA含量>70%", category: "营养健康", asset: "fishOil", badge: "挪威来源", cardSubtitle: "60粒 · DHA+EPA含量>70%", highlights: ["60粒", "DHA+EPA>70%", "甘油三酯型"], tags: ["60粒", "DHA+EPA", "鱼油软胶囊"], description: "康宝莱鱼油软胶囊，60粒；官方资料显示DHA+EPA含量超过70%，甘油三酯型占比90%以上。", usage: "每日1次，每次2粒；请按包装及页面说明食用。", warning: "请按商品包装说明使用；如有特殊健康情况，请先咨询专业人士。", variants: [{ id: "fish-oil-l879-60", name: "60粒", subtitle: "产品编号L879", priceCny: 355, netContentText: "60粒" }] }),
  createHerbalifeNewProduct({ key: "herbalife-arginine-taurine-1398", title: "奈沃科粉（精氨酸牛磺酸粉）", subtitle: "300g · 新旧包装替换中", category: "营养健康", asset: "arginineTaurine", badge: "新旧包装替换中", cardSubtitle: "300g · 官方更新名称", highlights: ["300g", "产品编号1398", "新旧包装替换中"], tags: ["300g", "精氨酸牛磺酸粉", "包装替换"], description: "用户称耐沃克粉，中国官方页面对应康宝莱牌奈沃科粉，名称更新为康宝莱牌精氨酸牛磺酸粉。", usage: "每日1次，每次10g；请按包装及页面说明冲调食用。", warning: "请按商品包装说明使用；如有特殊健康情况，请先咨询专业人士。", sourceNote: "中国官网明确显示新旧包装替换中，实际包装以到货实物为准。", variants: [{ id: "arginine-taurine-1398-300g", name: "300g", subtitle: "产品编号1398", priceCny: 1101, netContentText: "300g" }] }),
  createHerbalifeNewProduct({ key: "herbalife-cordyceps-1307", title: "科迪赛胶囊", subtitle: "30g/60粒 · 蝙蝠蛾拟青霉菌丝体粉胶囊", category: "营养健康", asset: "cordyceps", badge: "新旧包装替换中", cardSubtitle: "30g/60粒 · 中国官方商品", highlights: ["30g/60粒", "产品编号1307", "新旧包装替换中"], tags: ["30g/60粒", "科迪赛", "包装替换"], description: "用户称柯蒂赛胶囊，中国官方页面对应科迪赛胶囊，正式名称为康宝莱牌蝙蝠蛾拟青霉菌丝体粉胶囊。", usage: "每日2次，每次1粒；请按包装及页面说明食用。", warning: "请按商品包装说明使用；如有特殊健康情况，请先咨询专业人士。", sourceNote: "中国官网明确显示新旧包装替换中，实际包装以到货实物为准。", variants: [{ id: "cordyceps-1307-60", name: "30g/60粒", subtitle: "产品编号1307", priceCny: 383, netContentText: "30g/60粒" }] }),
];

type MidaniangRiceGiftConfig = {
  key: string;
  skuId: string;
  title: string;
  packagingText: string;
  netContentText: string;
  image: string;
  detailImages: string[];
};

function createMidaniangRiceGift(config: MidaniangRiceGiftConfig): LimitedProduct {
  const heroImages = [config.detailImages[0]];
  return {
    key: config.key,
    status: "on_sale",
    brand: "米大娘",
    checkoutGroupKey: "midaniang-limited",
    category: "大米礼盒",
    card: {
      badge: "有机认证",
      title: config.title,
      subtitle: config.netContentText,
      highlights: ["有机认证", config.packagingText, "1盒装"],
      image: config.image,
      theme: {
        accent: MIDANIANG_THEME.primary,
        background: MIDANIANG_THEME.surfaceMuted,
      },
    },
    detail: {
      title: config.title,
      subtitle: config.netContentText,
      tags: ["有机认证", "大米礼盒", config.packagingText],
      skuSelectionLabel: "规格",
      heroImages,
      detailImages: config.detailImages,
      detailImagesCaption: midaniangImageNotice,
      productImage: config.image,
      sourceNote: `${midaniangOrganicNote}${midaniangImageNotice}`,
      description: `米大娘${config.title}，每盒${config.netContentText}。${midaniangOrganicNote}`,
      usage: "请按实物包装标注的食用方法烹煮食用。",
      logistics: midaniangLogistics,
      notices: [
        { label: "包装规格", text: `${config.netContentText}，按1盒为一个售卖单位。` },
        { label: "有机认证", text: midaniangOrganicNote },
        { label: "图片说明", text: midaniangImageNotice },
      ],
    },
    skus: [
      {
        id: config.skuId,
        name: config.packagingText,
        subtitle: `${config.netContentText} · 1盒装`,
        priceCny: 228,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: config.netContentText,
        // 沿用现有商城SKU的单笔数量上限；此值不表示实际库存。
        maxPurchaseQty: 10,
        active: true,
        image: config.image,
        heroImages,
        detailImages: config.detailImages,
      },
    ],
    orderPolicy: domesticOrderPolicy,
  };
}

const midaniangRiceGiftProducts: LimitedProduct[] = [
  createMidaniangRiceGift({
    key: "midaniang-classic-rice-gift",
    skuId: "classic-500g-6",
    title: "经典大米礼盒",
    packagingText: "500g × 6包",
    netContentText: "500g × 6包 · 3000g（6斤）",
    image: midaniangSelectionAssets.grid["classic-rice-gift"],
    detailImages: [
      midaniangSelectionAssets.posters.classicHero,
      midaniangSelectionAssets.posters.organicStory,
      midaniangSelectionAssets.posters.classicPackaging,
      midaniangSelectionAssets.posters.classicGift,
      midaniangSelectionAssets.posters.cookingStory,
    ],
  }),
  createMidaniangRiceGift({
    key: "midaniang-family-rice-gift",
    skuId: "family-300g-9",
    title: "给孩子的一份礼物",
    packagingText: "300g × 9包",
    netContentText: "300g × 9包 · 2700g（5.4斤）",
    image: midaniangSelectionAssets.grid["family-rice-gift"],
    detailImages: [
      midaniangSelectionAssets.posters.familyHero,
      midaniangSelectionAssets.posters.organicStory,
      midaniangSelectionAssets.posters.familyPackaging,
      midaniangSelectionAssets.posters.familyMeal,
      midaniangSelectionAssets.posters.cookingStory,
    ],
  }),
];

export const mibanLimitedProducts: LimitedProduct[] = [
  {
    key: "herbalife-red-ginseng",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "营养健康",
    card: {
      badge: "精选",
      title: "康宝莱红参饮",
      subtitle: "韩国原装 · 红参浓缩液饮品",
      highlights: ["10g × 30条", "一盒装", "海外购"],
      image: RED_GINSENG_MOBILE_IMAGE,
      theme: {
        accent: HERBALIFE_THEME.primary,
        background: HERBALIFE_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "康宝莱红参饮",
      subtitle: "韩国原装 · 10g × 30条（300g）",
      tags: ["海外购", "韩国原装", "红参浓缩液饮品"],
      heroImages: [
        RED_GINSENG_MOBILE_IMAGE,
        `${RED_GINSENG_COS_BASE}/hero.jpg`,
      ],
      detailImage: `${RED_GINSENG_COS_BASE}/detail.png`,
      consumerNoticeImage: `${RED_GINSENG_COS_BASE}/consumer-notice.jpg`,
      productImage: RED_GINSENG_MOBILE_IMAGE,
      isOverseas: true,
      logistics: [
        {
          title: "正品来源",
          description: "按订单安排供货，请以实际发货商品与包装标识为准。",
        },
        {
          title: "订单处理",
          description: "付款后由工作人员核对订单并安排后续发货。",
        },
        {
          title: "售后咨询",
          description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。",
        },
        {
          title: "海外购提示",
          description: "跨境商品税费、清关与到货时间以实际订单处理为准。",
        },
      ],
      notices: [
        {
          label: "食用提示",
          text: "请按商品包装及消费者告知书指引食用；如有特殊健康情况，请先咨询专业人士。",
        },
        {
          label: "图片说明",
          text: "页面图片及图文介绍以商品方公开资料为依据；实际包装以到货实物为准。",
        },
      ],
    },
    skus: [
      {
        id: "red-ginseng-10g-30",
        name: "红参饮 10g × 30条",
        subtitle: "300g · 1盒装",
        priceCny: 859,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "10g × 30条（300g）",
        maxPurchaseQty: 10,
        active: true,
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "herbalife-herbal-tea-lemon",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "草本茶饮",
    card: {
      badge: "条装易享",
      title: "草本浓缩速溶茶饮",
      subtitle: "柠檬口味 · 口袋里的草本茶饮",
      highlights: ["3.4g × 14条", "柠檬口味", "冲泡饮用"],
      image: herbalifeImage("herbal-tea-lemon", "product-main.png"),
      theme: {
        accent: HERBALIFE_THEME.primary,
        background: HERBALIFE_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "草本浓缩速溶茶饮易享装",
      subtitle: "柠檬口味 · 3.4g × 14条/盒",
      tags: ["条装易享", "柠檬口味", "含咖啡因"],
      heroImages: [
        herbalifeTeaLemonDetailImage("detail-01-lifestyle-lemon.jpg"),
      ],
      detailImages: [
        herbalifeTeaLemonDetailImage("detail-01-lifestyle-lemon.jpg"),
        herbalifeTeaLemonDetailImage("detail-02-portable-pack.jpg"),
        herbalifeTeaLemonDetailImage("detail-03-botanical-ingredients.jpg"),
        herbalifeTeaLemonDetailImage("detail-04-calorie-comparison.png"),
        herbalifeTeaLemonDetailImage("detail-05-quality-assurance.webp"),
        herbalifeTeaLemonDetailImage("detail-06-life-scenarios.jpg"),
      ],
      productImage: herbalifeImage("herbal-tea-lemon", "product-main.png"),
      description:
        "本品由草本植物精制而成，是一款可用热水或冷水冲泡的草本饮品。",
      usage:
        "将半条（1.7g）或一条（3.4g）加入250ml或500ml热水或冷水中，搅拌均匀后饮用。",
      warning:
        "本品含咖啡因；不建议儿童、孕妇、哺乳期妇女及对咖啡因敏感人群食用。",
      logistics: domesticLogistics,
      notices: [
        {
          label: "商品说明",
          text: "当前上架的是条装易享装柠檬口味；瓶装及其他口味不在本次商品页内。",
        },
      ],
    },
    skus: [
      {
        id: "herbal-tea-lemon-3-4g-14",
        name: "柠檬口味",
        subtitle: "3.4g × 14条/盒",
        priceCny: 230,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "3.4g × 14条/盒",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("herbal-tea-lemon", "product-main.png"),
        heroImages: [
          herbalifeTeaLemonDetailImage("detail-01-lifestyle-lemon.jpg"),
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "herbalife-aloe-nutrition",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "营养健康",
    card: {
      badge: "条装易享",
      title: "芦荟营养粉",
      subtitle: "库拉索芦荟凝胶粉 · 富含膳食纤维",
      highlights: ["4g × 14条", "易享装", "芦荟营养"],
      image: herbalifeImage("aloe-nutrition", "product-main.png"),
      theme: {
        accent: HERBALIFE_THEME.primary,
        background: HERBALIFE_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "芦荟营养粉易享装",
      subtitle: "4g × 14条/盒 · 条装芦荟营养饮品",
      tags: ["条装易享", "芦荟凝胶粉", "膳食纤维"],
      heroImages: [herbalifeImage("aloe-nutrition", "product-main.png")],
      detailImages: [
        herbalifeAloeDetailImage("detail-01-pocket-nutrition.jpg"),
        herbalifeAloeDetailImage("detail-02-portable-pack.jpg"),
        herbalifeAloeDetailImage("detail-03-lifestyle-concerns.jpg"),
        herbalifeAloeDetailImage("detail-04-nutrition-support.jpg"),
        herbalifeAloeDetailImage("detail-05-product-pack.jpg"),
        herbalifeAloeDetailImage("detail-06-material-formula-taste.jpg"),
        herbalifeAloeDetailImage("detail-07-usage-and-lifestyles.jpg"),
        herbalifeAloeDetailImage("detail-08-product-information-b28bbec7fdc5.jpg"),
        herbalifeAloeDetailImage("detail-09-product-label-and-qa-61873cd660ba.jpg"),
      ],
      productImage: herbalifeImage("aloe-nutrition", "product-main.png"),
      description:
        "本品以库拉索芦荟凝胶粉及益生元为主要原料精制而成，富含膳食纤维。",
      usage: "将一条（4g）溶于240ml水、茶饮、果汁或营养奶昔中。",
      warning: "本品添加芦荟，孕妇与婴幼儿慎用；每日食用不宜超过4g。含乳制品。",
      logistics: domesticLogistics,
      notices: [
        {
          label: "商品说明",
          text: "当前上架的是4g × 14条的易享装，并非罐装芦荟营养粉。",
        },
      ],
    },
    skus: [
      {
        id: "aloe-nutrition-4g-14",
        name: "易享装",
        subtitle: "4g × 14条/盒",
        priceCny: 143,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "4g × 14条/盒",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("aloe-nutrition", "product-main.png"),
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "herbalife-protein-shake-portable",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "营养奶昔",
    card: {
      badge: "三味可选",
      title: "蛋白营养奶昔（随享装）",
      subtitle: "39g × 7袋 · 三种口味可选",
      highlights: ["三种口味", "红豆薏苡仁", "芒果", "奶油曲奇"],
      image: herbalifeImage("shake-red-bean", "product-legacy.png"),
      theme: {
        accent: HERBALIFE_THEME.primary,
        background: HERBALIFE_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "蛋白营养奶昔（随享装）",
      subtitle: "39g × 7袋/盒 · 三种口味任选",
      tags: ["随享装", "三种口味", "蛋白营养奶昔"],
      heroImages: [herbalifeImage("shake-red-bean", "product-legacy.png")],
      productImage: herbalifeImage("shake-red-bean", "product-legacy.png"),
      description:
        "本品由大豆分离蛋白和乳清蛋白等原料精制而成，添加膳食纤维、维生素和矿物质；袋内含摇摇珠，便于摇匀。",
      usage:
        "撑开袋子底部并打开盖子，加入牛奶、豆浆或水至瓶口下方；扭紧瓶口后摇晃约1分钟即可饮用。",
      warning: "本品含菊粉，每天食用不宜超过250克；婴幼儿不宜食用。",
      logistics: domesticLogistics,
      notices: [
        {
          label: "口味选择",
          text: "请在本商品详情页选择红豆薏苡仁、芒果或奶油曲奇口味；价格与规格一致。",
        },
      ],
    },
    skus: [
      {
        id: "portable-shake-red-bean",
        name: "红豆薏苡仁口味",
        subtitle: "39g × 7袋/盒 · 产品编号 L866",
        priceCny: 175,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "39g × 7袋/盒",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("shake-red-bean", "product-legacy.png"),
        detailImages: [
          herbalifeRedBeanShakeDetailImage(
            "detail-01-product-info-scenarios.jpg"
          ),
          herbalifeRedBeanShakeDetailImage("detail-02-calorie-comparison.jpg"),
          herbalifeRedBeanShakeDetailImage("detail-03-nutrition-features.jpg"),
          herbalifeRedBeanShakeDetailImage("detail-04-two-step-usage.jpg"),
          herbalifeRedBeanShakeDetailImage("detail-05-shake-lifestyle.jpg"),
          herbalifeRedBeanShakeDetailImage("detail-06-product-visual.jpg"),
          herbalifeRedBeanShakeDetailImage("detail-07-brand-story.jpg"),
        ],
      },
      {
        id: "portable-shake-mango",
        name: "芒果口味",
        subtitle: "39g × 7袋/盒 · 产品编号 L867",
        priceCny: 175,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "39g × 7袋/盒",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("shake-mango", "product-legacy.png"),
        detailImages: [
          herbalifeImage("shake-mango", "product-main.jpg"),
          herbalifeImage("shake-mango", "product-hero.jpg"),
          herbalifeImage("shake-mango", "product-legacy.png"),
          herbalifeImage("shake-mango", "shake-bead.jpg"),
          herbalifeImage("shake-mango", "product-icon.jpg"),
        ],
      },
      {
        id: "portable-shake-cookie",
        name: "奶油曲奇口味",
        subtitle: "39g × 7袋/盒 · 产品编号 L870",
        priceCny: 175,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "39g × 7袋/盒",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("shake-cookie", "product-legacy.png"),
        detailImages: [
          herbalifeImage("shake-cookie", "product-main.jpg"),
          herbalifeImage("shake-cookie", "product-hero.jpg"),
          herbalifeImage("shake-cookie", "product-legacy.png"),
          herbalifeImage("shake-cookie", "product-carousel.jpg"),
          herbalifeImage("shake-cookie", "product-icon.jpg"),
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "herbalife-ningyouran-sleep-5in1",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "睡眠营养",
    card: {
      badge: "每日一条",
      title: "宁悠然恬梦™五合饮",
      subtitle: "低糖0脂肪 · 1.5g × 30条",
      highlights: ["PQQ、GABA等五合一", "每日一条", "睡前食用"],
      image: herbalifeImage("ningyouran-sleep-5in1", "product-main.png"),
      theme: {
        accent: HERBALIFE_THEME.primary,
        background: HERBALIFE_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "宁悠然恬梦™五合饮",
      subtitle: "1.5g × 30条/盒 · 低糖0脂肪",
      tags: ["每日一条", "五合一科学复配", "睡前食用"],
      heroImages: [herbalifeImage("ningyouran-sleep-5in1", "product-main.png")],
      detailImages: NINGYOURAN_DETAIL_IMAGES,
      productImage: herbalifeImage("ningyouran-sleep-5in1", "product-main.png"),
      description:
        "本品采用 PQQ、GABA（γ-氨基丁酸）、茶叶茶氨酸、酸枣仁粉及葡萄糖酸镁五重科学复配，支持身心舒缓与安享宁静时光。",
      usage: "每日一条，可溶于500ml水中饮用或直接倒入口中食用，推荐睡前食用。",
      warning:
        "本品中添加吡咯并喹啉醌二钠盐、γ-氨基丁酸及茶叶茶氨酸，每天食用不宜超过一条；婴幼儿、孕妇和哺乳期妇女不宜食用。",
      logistics: domesticLogistics,
      notices: [
        {
          label: "商品说明",
          text: "商品资料整理自品牌公开信息，包装以到货实物为准。",
        },
      ],
    },
    skus: [
      {
        id: "ningyouran-sleep-5in1-1-5g-30",
        name: "1.5g × 30条/盒",
        subtitle: "产品编号 L930",
        priceCny: 350,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "1.5g × 30条/盒",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("ningyouran-sleep-5in1", "product-main.png"),
        detailImages: NINGYOURAN_DETAIL_IMAGES,
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "herbalife-youth-protein-portable",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "儿童青少年营养",
    card: {
      badge: "易享装",
      title: "智满星®蛋白营养粉",
      subtitle: "儿童及青少年营养 · 25g × 20袋",
      highlights: ["动植物双蛋白", "10种维生素", "4种矿物质"],
      image: herbalifeImage("youth-protein-portable", "product-legacy.png"),
      theme: {
        accent: HERBALIFE_THEME.primary,
        background: HERBALIFE_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "智满星®蛋白营养粉（易享装）",
      subtitle: "500g（25g × 20袋） · 动植物双蛋白",
      tags: ["儿童及青少年营养", "易享装", "不额外添加蔗糖"],
      heroImages: [
        youthProteinMobileHeroImage("01-main-visual.jpg"),
        youthProteinMobileHeroImage("02-portable-formula.jpg"),
        youthProteinMobileHeroImage("03-growth-nutrients.jpg"),
        youthProteinMobileHeroImage("04-multiple-nutrients.jpg"),
      ],
      detailImages: [
        youthProteinMobileDetailImage("01-hero-poster.jpg"),
        youthProteinMobileDetailImage("02-core-benefits.jpg"),
        youthProteinMobileDetailImage("03-multi-nutrients.jpg"),
        youthProteinMobileDetailImage("04-growth-nutrients.jpg"),
        youthProteinMobileDetailImage("05-product-and-flavor.jpg"),
        youthProteinMobileDetailImage("06-daily-scenarios.jpg"),
        youthProteinMobileDetailImage("07-product-information.jpg"),
        youthProteinMobileDetailImage("08-questions-and-answers.jpg"),
      ],
      productImage: herbalifeImage(
        "youth-protein-portable",
        "product-legacy.png"
      ),
      description:
        "本品以浓缩牛奶蛋白和大豆分离蛋白为主要原料，添加膳食纤维、维生素及矿物质，特别添加叶黄素酯和钙。",
      usage:
        "将25克（一包）蛋白营养粉与240毫升水、牛奶或豆浆等充分摇匀后即可享用。",
      warning: "本品含大豆制品和乳制品；每天食用不宜超过一包；婴幼儿不宜食用。",
      logistics: domesticLogistics,
      notices: [
        {
          label: "商品说明",
          text: "商品资料整理自品牌公开信息，包装以到货实物为准。",
        },
      ],
    },
    skus: [
      {
        id: "youth-protein-portable-25g-20",
        name: "25g × 20袋/盒",
        subtitle: "产品编号 L864 · 500g",
        priceCny: 410,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "500g（25g × 20袋）",
        maxPurchaseQty: 10,
        active: true,
        image: herbalifeImage("youth-protein-portable", "product-legacy.png"),
        heroImages: [
          youthProteinMobileHeroImage("01-main-visual.jpg"),
          youthProteinMobileHeroImage("02-portable-formula.jpg"),
          youthProteinMobileHeroImage("03-growth-nutrients.jpg"),
          youthProteinMobileHeroImage("04-multiple-nutrients.jpg"),
        ],
        detailImages: [
          youthProteinMobileDetailImage("01-hero-poster.jpg"),
          youthProteinMobileDetailImage("02-core-benefits.jpg"),
          youthProteinMobileDetailImage("03-multi-nutrients.jpg"),
          youthProteinMobileDetailImage("04-growth-nutrients.jpg"),
          youthProteinMobileDetailImage("05-product-and-flavor.jpg"),
          youthProteinMobileDetailImage("06-daily-scenarios.jpg"),
          youthProteinMobileDetailImage("07-product-information.jpg"),
          youthProteinMobileDetailImage("08-questions-and-answers.jpg"),
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "tuoquetang-blue-cloth-herbal-toothpaste",
    status: "on_sale",
    brand: "佗鹊堂",
    checkoutGroupKey: "tuoquetang-limited",
    category: "口腔清洁",
    card: {
      badge: "10支组合装",
      title: "蓝布正植物牙膏",
      subtitle: "10支组合装 · 日常刷牙清洁",
      highlights: ["10支组合装", "草本植物牙膏", "日常清洁"],
      image: tuoquetangImage("card-visuals", "toothpaste-mobile-card.webp"),
      theme: {
        accent: TUOQUETANG_THEME.primary,
        background: TUOQUETANG_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "佗鹊堂蓝布正植物牙膏",
      subtitle: "10支组合装 · 商品信息以实物包装标签为准",
      tags: ["10支组合装", "草本植物牙膏", "日常口腔清洁"],
      heroImages: [
        tuoquetangImage("hero-visuals", "toothpaste-square-hero.webp"),
      ],
      detailImages: [
        tuoquetangImage("toothpaste", "detail-01-foam.jpg"),
        tuoquetangImage("toothpaste", "detail-02-plant-care.jpg"),
      ],
      detailImagesCaption: "以下图文根据供货方提供的商品资料展示",
      productImage: tuoquetangImage("toothpaste", "detail-01-foam.jpg"),
      sourceNote: "商品图片与资料由供货方提供，包装以到货实物为准。",
      description:
        "蓝布正植物牙膏为10支组合装，适用于日常刷牙清洁。成分、使用方法、注意事项及生产信息请以实物销售包装标签为准。",
      usage: "请按实物包装标注的使用方法使用。",
      warning:
        "请按实物包装或说明书指引使用；如出现口腔不适，请及时咨询牙科专业人士。",
      logistics: tuoquetangLogistics,
      notices: [
        {
          label: "商品说明",
          text: "本次上架为10支组合装；单支净含量及商品标签以到货实物为准。",
        },
      ],
    },
    skus: [
      {
        id: "blue-cloth-herbal-toothpaste-10-pack",
        name: "10支组合装",
        subtitle: "日常刷牙清洁 · 单支规格以实物包装为准",
        priceCny: 199,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "套",
        netContentText: "10支组合装",
        maxPurchaseQty: 10,
        active: true,
        image: tuoquetangImage("toothpaste", "detail-01-foam.jpg"),
        heroImages: [
          tuoquetangImage("hero-visuals", "toothpaste-square-hero.webp"),
        ],
        detailImages: [
          tuoquetangImage("toothpaste", "detail-01-foam.jpg"),
          tuoquetangImage("toothpaste", "detail-02-plant-care.jpg"),
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "tuoquetang-revigor-one",
    status: "on_sale",
    brand: "佗鹊堂",
    checkoutGroupKey: "tuoquetang-limited",
    category: "品牌精选",
    card: {
      badge: "单瓶装",
      title: "复生1号",
      subtitle: "单瓶装 · ¥980/瓶",
      highlights: ["单瓶装", "¥980/瓶", "详情以实物包装为准"],
      image: tuoquetangImage("card-visuals", "revigor-mobile-card.webp"),
      theme: {
        accent: TUOQUETANG_THEME.primary,
        background: TUOQUETANG_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "佗鹊堂复生1号",
      subtitle: "单瓶装 · 商品信息以实物包装标签为准",
      tags: ["单瓶装", "品牌精选", "商品信息以实物包装为准"],
      heroImages: [
        tuoquetangImage("hero-visuals", "revigor-authentic-bottle-cutout.webp"),
      ],
      heroBackgroundImage: tuoquetangImage(
        "hero-visuals",
        "revigor-authentic-hero-background.webp"
      ),
      detailImages: [
        tuoquetangImage("revigor-one", "detail-01-origin.jpg"),
        tuoquetangImage("revigor-one", "detail-02-research.jpg"),
      ],
      detailImagesCaption: "以下图文根据供货方提供的商品资料展示",
      productImage: tuoquetangImage("revigor-one", "product-bottle-focus.jpg"),
      sourceNote: "商品图片与资料由供货方提供，包装以到货实物为准。",
      description:
        "佗鹊堂复生1号为单瓶装。净含量、配料或成分、生产信息、产品类别及使用说明均以实物销售包装和随附说明为准。",
      warning:
        "请按实物包装或随附说明使用；如有特殊健康情况，请先咨询专业人士。",
      logistics: tuoquetangLogistics,
      notices: [
        {
          label: "商品说明",
          text: "本次上架为单瓶装，商品包装、标签和说明以到货实物为准。",
        },
      ],
    },
    skus: [
      {
        id: "revigor-one-single-unit",
        name: "单瓶装",
        subtitle: "¥980/瓶 · 规格以实物包装为准",
        priceCny: 980,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "瓶",
        netContentText: "单瓶装",
        maxPurchaseQty: 10,
        active: true,
        image: tuoquetangImage("revigor-one", "product-bottle-focus.jpg"),
        heroImages: [
          tuoquetangImage(
            "hero-visuals",
            "revigor-authentic-bottle-cutout.webp"
          ),
        ],
        detailImages: [
          tuoquetangImage("revigor-one", "detail-01-origin.jpg"),
          tuoquetangImage("revigor-one", "detail-02-research.jpg"),
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "lingchuang-amino-sugar-hyaluronate",
    status: "on_sale",
    brand: "凌创生物",
    checkoutGroupKey: "lingchuang-limited",
    category: "营养固体饮料",
    card: {
      badge: "新品上架",
      title: "氨糖透明质酸钠营养固体饮料",
      subtitle: "10g × 30袋 · 盒装独立条包",
      highlights: ["净含量300g", "温开水冲调", "10g × 30袋"],
      image: lingchuangPreviewImage("product-card-v2.jpg"),
      theme: {
        accent: LINGCHUANG_THEME.primary,
        background: LINGCHUANG_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "凌创®氨糖透明质酸钠营养固体饮料",
      subtitle: "10g × 30袋 · 净含量300g",
      tags: ["营养固体饮料", "独立袋装", "温开水冲调"],
      heroImages: [lingchuangImmersiveImage("hero-accepted.jpg")],
      detailImagesCaption:
        "以下为二次创作的沉浸式产品故事海报；顶部主视觉保留真实产品外观，页面信息以销售包装标签为准。",
      storyPresentation: {
        background: "#252A78",
        overlay:
          "linear-gradient(to top, rgba(2, 9, 30, 0.95), rgba(6, 19, 63, 0.45), transparent)",
      },
      storySections: [
        {
          eyebrow: "BRAND & RESEARCH",
          title: "品牌资料中的研发信息",
          body: "用户提供的包装与品牌资料标示，本品由国际欧亚科学院凌沛院士团队研发；品牌资料聚焦透明质酸系列产品的研发与应用探索。",
          image: lingchuangDetailPosterImage("01-research-team.jpg"),
          facts: ["研发信息来自包装与品牌资料", "以正式资料为准"],
        },
        {
          eyebrow: "FORMULA MATERIAL",
          title: "透明质酸钠配方资料",
          body: "销售包装配料表列有透明质酸钠、壳寡糖、N-乙酰氨基葡萄糖、全脂乳粉及鳕鱼胶原蛋白肽等，完整配料以销售包装标签为准。",
          image: lingchuangDetailPosterImage("02-ingredients-water.jpg"),
          facts: ["透明质酸钠", "壳寡糖", "N-乙酰氨基葡萄糖"],
        },
        {
          eyebrow: "DAILY MOMENT",
          title: "一袋，融入日常节奏",
          body: "本品为10g独立袋装营养固体饮料，每盒30袋，净含量300g。日常食用请结合自身饮食习惯，并以销售包装说明为准。",
          image: lingchuangDetailPosterImage("03-daily-drinking.jpg"),
          facts: ["10g × 30袋", "净含量300g"],
        },
        {
          eyebrow: "HOW TO PREPARE",
          title: "温开水冲调，按标签食用",
          body: "销售包装建议每日食用1袋，用温开水冲调后饮用。请勿超过包装标注的建议食用量。",
          image: lingchuangDetailPosterImage("04-warm-water-prep.jpg"),
          facts: ["每日1袋", "温开水冲调"],
        },
        {
          eyebrow: "DAILY ROUTINE",
          title: "为日常营养留出一份从容",
          body: "请密封置于阴凉、干燥、通风处。产品含有鱼、大豆、乳、鸡蛋成分；婴幼儿、孕妇和哺乳期妇女不宜食用。",
          image: lingchuangDetailPosterImage("05-active-daily.jpg"),
          facts: ["保质期24个月", "以包装提示为准"],
        },
      ],
      productImage: lingchuangPreviewImage("product-card-v2.jpg"),
      sourceNote:
        "顶部主视觉以用户提供的真实包装素材为参考；商品信息依据包装标签与用户提供资料整理，配料、生产信息及包装内容以实际销售包装为准。",
      description:
        "本品为盒装营养固体饮料，每盒30袋，每袋10g，净含量300g。详情图文依据用户提供的包装与品牌资料整理。",
      usage: "建议每日食用1袋，用温开水冲调后饮用。",
      warning:
        "本品含有鱼、大豆、乳、鸡蛋成分；婴幼儿、孕妇和哺乳期妇女不宜食用。请密封置于阴凉、干燥、通风处。",
      logistics: lingchuangLogistics,
      notices: [
        {
          label: "保质期",
          text: "24个月。",
        },
        {
          label: "执行标准",
          text: "GB/T 29602。",
        },
        {
          label: "生产许可证编号",
          text: "SC11337132913465。",
        },
        {
          label: "特别提示",
          text: "本品为营养固体饮料，不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。",
        },
      ],
    },
    skus: [
      {
        id: "lingchuang-10g-30",
        name: "10g × 30袋/盒",
        subtitle: "净含量300g · ¥1,198/盒",
        priceCny: 1198,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "10g × 30袋（300g）",
        maxPurchaseQty: 10,
        active: true,
        image: lingchuangPreviewImage("product-card-v2.jpg"),
        heroImages: [lingchuangImmersiveImage("hero-accepted.jpg")],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "lingchuang-pqq-sodium-hyaluronate-brightening",
    status: "on_sale",
    brand: "凌创生物",
    checkoutGroupKey: "lingchuang-limited",
    category: "营养固体饮料",
    card: {
      badge: "新品上架",
      title: "PQQ透明质酸钠焕亮固体饮料",
      subtitle: "10g × 30袋 · 红色盒装独立条包",
      highlights: ["净含量300g", "10g × 30袋", "温开水冲调"],
      image: lingchuangPqqImage("product-card.png"),
      theme: {
        accent: "#A92437",
        background: "#FFF1F3",
      },
    },
    detail: {
      title: "凌创®PQQ透明质酸钠焕亮固体饮料",
      subtitle: "10g × 30袋 · 净含量300g",
      tags: ["营养固体饮料", "独立袋装", "温开水冲调"],
      heroImages: [lingchuangPqqImage("hero-real-package.jpg")],
      detailImagesCaption:
        "以下为以真实包装外观为基准的二次创作商品详情；品名、规格、配料及食用提示以实际销售包装标签为准。",
      storyPresentation: {
        background: "#2A0710",
        overlay:
          "linear-gradient(to top, rgba(36, 2, 9, 0.96), rgba(79, 9, 22, 0.52), transparent)",
      },
      storySections: [
        {
          eyebrow: "PRODUCT ARCHIVE",
          title: "红色独立条包，清晰的包装资料",
          body: "销售包装标示本品为PQQ透明质酸钠焕亮固体饮料，采用10g独立条包，每盒30袋，净含量300g。",
          image: lingchuangPqqImage("story-01-research.jpg"),
          facts: ["10g × 30袋", "净含量300g"],
        },
        {
          eyebrow: "FORMULA LABEL",
          title: "配料信息，以销售包装标签为准",
          body: "包装配料表列有D-阿洛酮糖、鳕鱼胶原蛋白肽、塔格糖、白桃粉固体饮料、透明质酸钠、维生素C、PQQ二钠盐及烟酰胺等，完整信息以同批次包装为准。",
          image: lingchuangPqqImage("story-02-formula.jpg"),
          facts: ["透明质酸钠", "PQQ二钠盐", "包装配料表列示"],
        },
        {
          eyebrow: "DAILY FORMAT",
          title: "一袋一包，收纳与携带更从容",
          body: "盒装内为30袋独立条包，单袋净含量10g。包装形式和具体内容以实际到货商品为准。",
          image: lingchuangPqqImage("story-03-daily.jpg"),
          facts: ["独立条包", "30袋/盒"],
        },
        {
          eyebrow: "HOW TO PREPARE",
          title: "温开水冲调，按包装提示食用",
          body: "销售包装标示可用温开水冲调后饮用，建议每日食用1袋；请勿超过包装标注的建议食用量。",
          image: lingchuangPqqImage("story-04-preparation.jpg"),
          facts: ["温开水冲调", "建议每日1袋"],
        },
        {
          eyebrow: "PACKING NOTES",
          title: "关键信息，请在下单前核对包装",
          body: "包装标示本品含鱼成分，婴幼儿、孕妇和哺乳期妇女不宜食用。详细配料、食用量及批次信息请以实际销售包装为准。",
          image: lingchuangPqqImage("story-05-quality.jpg"),
          facts: ["含鱼成分", "以同批次包装为准"],
        },
      ],
      productImage: lingchuangPqqImage("product-card.png"),
      sourceNote:
        "商品视觉依据用户提供的真实红色包装素材制作；品名、规格、配料和食用信息均以同批次实际销售包装标签为准。",
      description:
        "本品为盒装营养固体饮料，每盒30袋，每袋10g，净含量300g。页面资料依据用户提供的包装、侧标实拍和商品长图整理。",
      usage: "销售包装建议每日食用1袋，用温开水冲调后饮用。",
      warning:
        "本品含鱼成分；婴幼儿、孕妇和哺乳期妇女不宜食用。请以同批次实际销售包装的配料、食用方法及注意事项为准。",
      logistics: lingchuangLogistics,
      notices: [
        {
          label: "食品属性",
          text: "固体饮料。",
        },
        {
          label: "包装规格",
          text: "300g（10g × 30袋）。",
        },
        {
          label: "包装列示配料",
          text: "D-阿洛酮糖、鳕鱼胶原蛋白肽、塔格糖、白桃粉固体饮料、透明质酸钠、维生素C、DL-苹果酸、柠檬酸、PQQ二钠盐、烟酰胺、甜菊糖苷、红曲红及食用香精等；完整配料以同批次销售包装为准。",
        },
        {
          label: "食用方法",
          text: "温开水冲调后饮用；建议每日食用1袋。",
        },
        {
          label: "生产信息",
          text: "用户提供侧标实拍显示产地为山东省临沂市，生产商为山东贯天下生物科技有限公司；以实际到货包装为准。",
        },
        {
          label: "特别提示",
          text: "本产品不能代替特殊医学用途配方食品、婴幼儿配方食品、保健食品等特殊食品。",
        },
      ],
    },
    skus: [
      {
        id: "lingchuang-pqq-10g-30",
        name: "10g × 30袋/盒",
        subtitle: "净含量300g · ¥1,398/盒",
        priceCny: 1398,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "10g × 30袋（300g）",
        maxPurchaseQty: 10,
        active: true,
        image: lingchuangPqqImage("product-card.png"),
        heroImages: [lingchuangPqqImage("hero-real-package.jpg")],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "guangfeng-majiayou",
    status: "on_sale",
    brand: "四季水果精选",
    checkoutGroupKey: "seasonal-fruits",
    category: "产地鲜果",
    card: {
      badge: "产地鲜果",
      title: "广丰马家柚",
      subtitle: "江西上饶广丰 · 玫红果肉特色鲜果",
      highlights: ["5种箱装规格", "玫红果肉", "当季供应"],
      image: majiayouImage("majiayou-hero.webp"),
      theme: {
        accent: MAJIAYOU_THEME.primary,
        background: MAJIAYOU_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "广丰马家柚",
      subtitle: "江西上饶广丰 · 厚皮玫红果肉的当季鲜果",
      tags: ["产地鲜果", "玫红果肉", "多规格箱装"],
      skuSelectionLabel: "价格",
      heroImages: [
        majiayouImage("majiayou-hero.webp"),
        majiayouImage("majiayou-flesh-detail.webp"),
      ],
      detailImages: [majiayouImage("majiayou-mobile-story.webp")],
      detailImagesCaption:
        "连续长图从整果、果肉、果园到鲜食场景自然衔接；果形、果皮与果肉状态以当季收到的鲜果为准。",
      storySections: [
        {
          eyebrow: "产地与地标",
          title: "长在江西上饶广丰的风土里",
          body: "马家柚是广丰地方优良品种。公开报道显示，广丰马家柚已获得国家地理标志保护产品和农产品地理标志保护双重认定。",
          image: majiayouImage("story-v2/origin-orchard.webp"),
          facts: ["江西上饶广丰", "地方优良品种", "地理标志保护"],
        },
        {
          eyebrow: "打开一颗柚子",
          title: "厚白果瓤，玫红果肉",
          body: "黄绿至金黄的果皮、较厚的白色果瓤层、玫红果肉与可见籽粒，是马家柚常见的实物特征。每一颗果实会随自然成熟度呈现不同状态。",
          image: majiayouImage("story-v2/flesh-anatomy.webp"),
          facts: ["黄绿果皮", "玫红果肉", "籽粒可见"],
          align: "right",
        },
        {
          eyebrow: "秋冬时令",
          title: "等到成熟，才有清甜微酸的平衡",
          body: "公开报道显示，广丰马家柚通常在11月中旬后陆续采摘上市。日照、降水和成熟度都会影响每一批鲜果的色泽、甜感与酸感，实际口感以收到的当季果实为准。",
          image: majiayouImage("story-v2/autumn-harvest.webp"),
          facts: ["秋冬成熟", "按批次上市", "自然风味差异"],
        },
        {
          eyebrow: "日常鲜食",
          title: "把一份清爽，放进日常餐桌",
          body: "新鲜水果是平衡膳食的一部分。可将马家柚作为日常鲜果，与多样化的蔬菜、全谷物和奶类搭配；它不是药品，也不能替代正常膳食或专业健康建议。",
          image: majiayouImage("story-v2/fresh-serving.webp"),
          facts: ["鲜果为宜", "搭配多样膳食", "不替代正餐"],
          align: "right",
        },
      ],
      productImage: majiayouImage("majiayou-hero.webp"),
      sourceNote:
        "商品资料参照广丰马家柚公开报道整理，规格、果重及外观以实际到货鲜果为准。",
      description:
        "广丰马家柚为江西上饶市广丰区地方优良品种。其黄绿果皮、较厚白色果瓤层与玫红果肉是常见外观特点；公开报道将其概括为肉质脆嫩、酸甜适中、清脆爽口。鲜果会随自然成熟度呈现不同的果形、色泽、籽粒和口感。",
      usage:
        "鲜果收到后可先置于阴凉通风处短暂静置；食用前清洗果皮外表，剥开后取果肉食用。",
      warning:
        "天然鲜果的单果重量、果皮颜色、果肉深浅、籽粒数量及口感存在合理差异。规格标示为整箱参考范围，请以实际到货为准。",
      logistics: majiayouLogistics,
      notices: [
        {
          label: "规格说明",
          text: "各规格按整箱销售，页面重量为整箱参考范围，不承诺每个果实重量完全一致。",
        },
        {
          label: "鲜果特点",
          text: "马家柚果皮和白色果瓤层较厚，玫红果肉及可见籽粒均以实际鲜果状态为准。",
        },
        {
          label: "商品图片",
          text: "页面为原创视觉及资料图文展示，不代表每一箱鲜果的果形、色泽完全一致。",
        },
      ],
    },
    skus: [
      {
        id: "majiayou-large-6",
        name: "大果 6个装",
        subtitle: "约17.5–18斤/箱",
        priceCny: 188,
        quantityPerOrder: 1,
        unitLabel: "箱",
        netContentText: "6个装 · 约17.5–18斤/箱",
        fruitCountPerUnit: 6,
        maxPurchaseQty: 10,
        active: true,
        image: majiayouImage("majiayou-hero.webp"),
      },
      {
        id: "majiayou-small-4",
        name: "小果 4个装",
        subtitle: "约8.5–9.5斤/箱",
        priceCny: 66,
        quantityPerOrder: 1,
        unitLabel: "箱",
        netContentText: "4个装 · 约8.5–9.5斤/箱",
        fruitCountPerUnit: 4,
        maxPurchaseQty: 10,
        active: true,
        image: majiayouImage("majiayou-hero.webp"),
      },
      {
        id: "majiayou-medium-2",
        name: "中果 2个装",
        subtitle: "约5.0–5.5斤/箱",
        priceCny: 49,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "箱",
        netContentText: "2个装 · 约5.0–5.5斤/箱",
        fruitCountPerUnit: 2,
        maxPurchaseQty: 10,
        active: true,
        image: majiayouImage("majiayou-hero.webp"),
      },
      {
        id: "majiayou-small-2",
        name: "小果 2个装",
        subtitle: "约3.6–4斤/箱",
        priceCny: 19.9,
        quantityPerOrder: 1,
        unitLabel: "箱",
        netContentText: "2个装 · 约3.6–4斤/箱",
        fruitCountPerUnit: 2,
        maxPurchaseQty: 10,
        active: true,
        image: majiayouImage("majiayou-hero.webp"),
      },
      {
        id: "majiayou-large-2",
        name: "大果 2个装",
        subtitle: "约6.8–7.5斤/箱",
        priceCny: 76,
        quantityPerOrder: 1,
        unitLabel: "箱",
        netContentText: "2个装 · 约6.8–7.5斤/箱",
        fruitCountPerUnit: 2,
        maxPurchaseQty: 10,
        active: true,
        image: majiayouImage("majiayou-hero.webp"),
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  ...midaniangRiceGiftProducts,
  ...mibanSpanishWineProducts,
  ...mibanSpanishHamProducts,
  mibanSpanishHamProduct,
  ...mibanNewHerbalifeProducts,
  ...mibanNextHerbalifeProducts,
  ...mibanHerbalifeSkinProducts,
  {
    key: "wangka-granatapet-surf-turf",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "Summer Edition",
      title: "GranataPet 牛肉海鲜成猫主食罐",
      subtitle: "DeliCATessen Surf'n'Turf · 200g/罐",
      highlights: ["牛肉60% · 海鲜10%", "成猫全价湿粮", "德国制造"],
      image: WANGKA_ASSETS.official,
      theme: {
        accent: WANGKA_THEME.primary,
        background: WANGKA_THEME.surfaceMuted,
      },
    },
    detail: {
      title: "GranataPet DeliCATessen Summer Edition Surf'n'Turf 牛肉海鲜成猫主食罐",
      subtitle: "200g/罐 · 成猫全价湿粮 · Pâté肉泥",
      tags: ["牛肉60%", "海鲜10%", "成猫全价湿粮", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_ASSETS.card],
      detailImages: [
        WANGKA_ASSETS.detail01,
        WANGKA_ASSETS.detail02,
        WANGKA_ASSETS.detail03,
        WANGKA_ASSETS.detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_ASSETS.card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据商品资料整理，实际信息以实物标签为准。",
      description: "GranataPet DeliCATessen Summer Edition Surf'n'Turf 牛肉海鲜配方，牛肉60%、海鲜10%；为成猫全价湿粮，Pâté肉泥质地，200g/罐，德国制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，Pâté肉泥质地。" },
        { label: "配方比例", text: "牛肉60%、海鲜10%，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国制造。" },
      ],
    },
    skus: [
      {
        id: "surf-turf-beef-seafood-200g",
        name: "牛肉海鲜 200g/罐",
        subtitle: "Summer Edition Surf'n'Turf · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        // 沿用现有默认每单上限，不表示实际库存；库存继续由现有运营与核对流程管理。
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_ASSETS.official,
        heroImages: [WANGKA_ASSETS.card],
        detailImages: [
          WANGKA_ASSETS.detail01,
          WANGKA_ASSETS.detail02,
          WANGKA_ASSETS.detail03,
          WANGKA_ASSETS.detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  ...mibanJianghaiProducts,
];

export function getMibanLimitedProduct(
  key: string
): LimitedProduct | undefined {
  return mibanLimitedProducts.find(product => product.key === key);
}

export function getMibanLimitedProductSku(
  product: LimitedProduct,
  skuId: string
): LimitedProductSku | undefined {
  return product.skus.find(sku => sku.id === skuId && sku.active);
}

/** 仅供历史订单/售后只读识别，包含已停用SKU；购买校验仍须使用上方active-only helper。 */
export function getMibanLimitedProductSkuIncludingInactive(
  product: LimitedProduct,
  skuId: string
): LimitedProductSku | undefined {
  return product.skus.find(sku => sku.id === skuId);
}

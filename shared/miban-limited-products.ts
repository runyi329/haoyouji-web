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
import { WANGKA_ASSETS, WANGKA_BATCH1_ASSETS, WANGKA_BATCH2_ASSETS, WANGKA_BATCH3_ASSETS } from "./wangka-selection-assets";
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
  unitLabel: "盒" | "瓶" | "套" | "箱" | "袋" | "包" | "支" | "个" | "份" | "件" | "只" | "罐" | "管";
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

const MIXIANGCHENG_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guangxi-mixiangcheng/v1";
const mixiangchengImage = (file: string) => `${MIXIANGCHENG_COS_BASE}/${file}`;
const MOUTAI_COS = {
  hero: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guizhou/feitian/v1/feitian-hero-purchase-v3-65a7c3dfe3fe.jpg",
  story: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/guizhou/feitian/v1/feitian-story-purchase-v3-fc7321aeeced.jpg",
};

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
  {
    // 飞天茅台：仅 2025 年开放价格下单；其余年份在详情页显示“咨询客服”。
    key: "moutai-feitian",
    status: "on_sale",
    brand: "贵州精选",
    collectionSlug: "guizhou",
    checkoutGroupKey: "guizhou",
    category: "白酒",
    card: {
      badge: "贵州精选",
      title: "贵州茅台酒 · 飞天",
      subtitle: "53%vol · 500mL · 生产年份自选",
      highlights: ["酱香型白酒", "年份自选", "每单最多6瓶"],
      image: MOUTAI_COS.hero,
      theme: {
        accent: "#9E2528",
        background: "#F7F0E6",
      },
    },
    detail: {
      title: "贵州茅台酒 · 飞天",
      subtitle: "大曲酱香 · 53%vol · 500mL / 瓶",
      tags: ["酱香型白酒", "年份自选"],
      skuSelectionLabel: "生产年份",
      heroImages: [MOUTAI_COS.hero],
      detailImages: [MOUTAI_COS.story],
      detailImagesCaption: "产品故事为设计展示示意，包装与批次以实际商品为准。",
      productImage: MOUTAI_COS.hero,
      sourceNote: "商品资料依据茅台官方产品规格整理，价格以米伴页面为准。",
      description: "贵州茅台酒（飞天）为大曲酱香型白酒，酒精度 53%vol，每瓶 500mL。",
      usage: "仅限成年人饮用，请理性饮酒，饮酒后请勿驾车。",
      warning: "年份指瓶身标注的生产年份，不代表陈酿年限；未标价年份请联系米伴客服咨询。",
      logistics: [
        { title: "发货方式", description: "付款后由工作人员核对订单并安排发货，全国包邮；新疆、内蒙古、西藏等偏远地区除外。" },
        { title: "订单处理", description: "付款后由工作人员核对订单，按所选生产年份备货发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "规格说明", text: "53%vol · 500mL / 瓶，整箱 6 瓶，每单最多 6 瓶。" },
        { label: "年份说明", text: "生产年份由购买者自选；仅页面标价年份可直接下单，其余年份请咨询客服。" },
        { label: "发货说明", text: "全国包邮；新疆、内蒙古、西藏等偏远地区除外。" },
      ],
    },
    skus: [
      {
        id: "moutai-feitian-2025",
        name: "2025 年",
        subtitle: "53%vol · 500mL / 瓶",
        priceCny: 1850,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "瓶",
        netContentText: "500mL / 瓶 · 整箱6瓶",
        maxPurchaseQty: 6,
        active: true,
        image: MOUTAI_COS.hero,
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "guangxi-mixiangcheng",
    status: "on_sale",
    brand: "四季水果精选",
    checkoutGroupKey: "seasonal-fruits",
    category: "产地鲜果",
    card: {
      badge: "产地鲜果",
      title: "广西蜜香橙",
      subtitle: "广西 · 纯甜无酸 · 每箱10斤以上",
      highlights: ["纯甜无酸", "每箱10斤以上", "全国包邮"],
      image: mixiangchengImage("card.webp"),
      theme: {
        accent: "#F5A00F",
        background: "#FFF6E8",
      },
    },
    detail: {
      title: "广西蜜香橙",
      subtitle: "广西产地直发 · 纯甜无酸的当季鲜橙",
      tags: ["产地鲜果", "纯甜无酸", "鲜榨"],
      skuSelectionLabel: "规格",
      heroImages: [mixiangchengImage("card.webp")],
      detailImages: [
        mixiangchengImage("detail-01.webp"),
        mixiangchengImage("detail-02.webp"),
        mixiangchengImage("detail-03.webp"),
        mixiangchengImage("detail-04.webp"),
        mixiangchengImage("detail-05.webp"),
        mixiangchengImage("detail-06.webp"),
        mixiangchengImage("detail-07.webp"),
        mixiangchengImage("detail-08.webp"),
        mixiangchengImage("detail-09.webp"),
        mixiangchengImage("detail-10.webp"),
        mixiangchengImage("detail-11.webp"),
        mixiangchengImage("detail-12.webp"),
        mixiangchengImage("detail-13.webp"),
      ],
      detailImagesCaption:
        "连续长图从整果、果肉、榨汁、产地、生长四季到采摘、挑果与吃法依次衔接；果形、果皮与果肉状态以当季收到的鲜果为准。",
      storySections: [
        {
          eyebrow: "关于这颗橙子",
          title: "来自广西的一颗甜橙",
          body: "果形圆润、果皮橙亮，成熟度足够的果子入口几乎尝不到酸味。",
          image: mixiangchengImage("detail-03.webp"),
          facts: ["产地广西", "每箱10斤以上", "纯甜无酸"],
        },
        {
          eyebrow: "产地",
          title: "广西 · 北回归线上的甜蜜产区",
          body: "亚热带季风气候，雨量充沛，日照充足，昼夜温差让果子慢慢积累糖分。",
          image: mixiangchengImage("detail-06.webp"),
          facts: ["亚热带季风", "雨量充沛", "日照充足"],
          align: "right",
        },
        {
          eyebrow: "采摘与挑果",
          title: "挑过的果子，才装进箱里",
          body: "成熟一批摘一批，摘完就挑，挑完就发。装箱前逐个挑果，剔除坏果和小果，同一箱的果子大小更接近。",
          image: mixiangchengImage("detail-09.webp"),
          facts: ["人工挑果", "不混装", "新鲜直达"],
        },
      ],
      productImage: mixiangchengImage("card.webp"),
      sourceNote:
        "商品资料依据产地与品种公开资料整理，规格、重量及外观以实际到货鲜果为准。",
      description:
        "广西蜜香橙产自广西柑橘产区，果形圆润、果皮橙亮，属于低酸橙类品种，在树上挂足熟度后采摘，入口纯甜无酸，鲜食细腻，也适合榨汁。",
      usage:
        "鲜果收到后可直接鲜食或榨汁；鲜食前清洗果皮外表，切开食用。",
      warning:
        "天然鲜果的单果重量、果皮颜色及口感存在合理差异。规格标示为每箱10斤以上，请以实际到货为准。",
      logistics: [
        {
          title: "产区资料",
          description: "商品资料依据广西产地与品种公开资料整理；实际发货鲜果以当季实物为准。",
        },
        {
          title: "发货方式",
          description: "产地直发，全国包邮；新疆、内蒙古、西藏等偏远地区除外。",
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
      ],
      notices: [
        {
          label: "规格说明",
          text: "每箱10斤以上，不标注固定个数，单果重量存在自然差异。",
        },
        {
          label: "口感说明",
          text: "蜜香橙纯甜无酸；果皮偶尔有轻微斑点或颜色深浅不一，属于自然生长痕迹。",
        },
        {
          label: "发货说明",
          text: "产地直发，全国包邮；新疆、内蒙古、西藏等偏远地区除外。",
        },
        {
          label: "商品图片",
          text: "页面为原创视觉展示，果形、色泽以实际收到的当季鲜果为准。",
        },
      ],
    },
    skus: [
      {
        id: "mixiangcheng-standard-10",
        name: "标准箱",
        subtitle: "每箱10斤以上",
        priceCny: 52,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "箱",
        netContentText: "每箱10斤以上",
        maxPurchaseQty: 10,
        active: true,
        image: mixiangchengImage("card.webp"),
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
  {
    key: "wangka-bubalicious-roe-sarna",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "单一蛋白",
      title: "BUBYlicious 狍鹿肉单一蛋白成猫主食罐",
      subtitle: "More Meat · 185g/罐",
      highlights: ["98.8% 狍鹿肉", "单一动物蛋白", "无谷配方"],
      image: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].card,
      theme: {
        accent: "#b23a3f",
        background: "#f5eee6",
      },
    },
    detail: {
      title: "BUBYlicious More Meat 狍鹿肉单一蛋白成猫主食罐",
      subtitle: "185g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["98.8% 狍鹿肉", "单一动物蛋白", "无谷配方", "成猫全价湿粮"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "BUBYlicious More Meat 狍鹿肉单一蛋白配方，含 98.8% 狍鹿肉（70% 肌肉肉、28.8% 肉汤）、1% 矿物质与 0.2% 磷虾油；无谷、单一动物蛋白，185g/罐，适合成猫。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，细腻肉泥质地。" },
        { label: "配方比例", text: "98.8% 狍鹿肉、1% 矿物质、0.2% 磷虾油，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "185g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "波兰品牌，官网未披露生产工厂。" },
      ],
    },
    skus: [
      {
        id: "roe-sarna-185g",
        name: "狍鹿肉 185g/罐",
        subtitle: "More Meat · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "185g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-bubalicious-roe-sarna"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-goodstuff-pferd-apfel",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "单一蛋白",
      title: "The Good Stuff 马肉配苹果成猫主食罐",
      subtitle: "Pferd mit Apfel · 200g/罐",
      highlights: ["70% 马肉", "单一动物蛋白", "无谷配方"],
      image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].card,
      theme: {
        accent: "#8a6880",
        background: "#f4efe9",
      },
    },
    detail: {
      title: "The Good Stuff 马肉配苹果成猫主食罐",
      subtitle: "200g/罐 · 成猫全价湿粮 · 肉泥",
      tags: ["70% 马肉", "单一动物蛋白", "无谷配方", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "The Good Stuff 马肉配苹果，70% 马肉与内脏单一蛋白，搭配 4% 苹果、24.9% 肉汤、1% 矿物质与 0.1% 猫薄荷；无谷，200g/罐，德国制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，肉泥质地。" },
        { label: "配方比例", text: "70% 马肉、24.9% 肉汤、4% 苹果、1% 矿物质、0.1% 猫薄荷，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国制造。" },
      ],
    },
    skus: [
      {
        id: "pferd-apfel-200g",
        name: "马肉配苹果 200g/罐",
        subtitle: "Pferd mit Apfel · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-pferd-apfel"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-goodstuff-ente-huhn-kuerbis",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "双肉配方",
      title: "The Good Stuff 鸭肉鸡肉配南瓜成猫主食罐",
      subtitle: "Ente & Huhn mit Kürbis · 200g/罐",
      highlights: ["66% 肉含量", "双肉配方", "无谷"],
      image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].card,
      theme: {
        accent: "#c4702e",
        background: "#fbf1e5",
      },
    },
    detail: {
      title: "The Good Stuff 鸭肉鸡肉配南瓜成猫主食罐",
      subtitle: "200g/罐 · 成猫全价湿粮 · 肉泥",
      tags: ["66% 肉含量", "双肉配方", "无谷配方", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "The Good Stuff 鸭肉与鸡肉配南瓜，40% 鸡肉加 26% 鸭肉，合计 66% 肉含量，搭配 4% 南瓜、29% 肉汤、0.9% 矿物质与 0.1% 猫薄荷；无谷，200g/罐，德国制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，肉泥质地。" },
        { label: "配方比例", text: "40% 鸡肉、26% 鸭肉、29% 肉汤、4% 南瓜、0.9% 矿物质、0.1% 猫薄荷，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国制造。" },
      ],
    },
    skus: [
      {
        id: "ente-huhn-kuerbis-200g",
        name: "鸭肉鸡肉配南瓜 200g/罐",
        subtitle: "Ente & Huhn mit Kürbis · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-ente-huhn-kuerbis"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-granatapet-wild-huhn",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "20周年限定",
      title: "GranataPet 野味鸡心成猫主食罐",
      subtitle: "Wild & Hühnerherzen · 200g/罐",
      highlights: ["70% 野味与鸡心", "无谷", "20周年限定"],
      image: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].card,
      theme: {
        accent: "#b08a4a",
        background: "#f6efe2",
      },
    },
    detail: {
      title: "GranataPet 野味鸡心成猫主食罐",
      subtitle: "200g/罐 · 成猫全价湿粮 · Pâté 肉泥",
      tags: ["70% 野味与鸡心", "20周年限定", "无谷配方", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "GranataPet 20 周年限定 DeliCATessen 野味与鸡心，70% 野味与鸡心（野味 60%，鸡心 10%），搭配石榴籽、三文鱼油与新西兰绿唇贻贝；无谷，200g/罐，德国制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，Pâté 肉泥质地。" },
        { label: "配方比例", text: "70% 野味与鸡心、27.4% 肉汤、1% 石榴籽、1% 矿物质、0.5% 三文鱼油、0.1% 绿唇贻贝，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国制造。" },
      ],
    },
    skus: [
      {
        id: "wild-huehnerherzen-200g",
        name: "野味鸡心 200g/罐",
        subtitle: "Wild & Hühnerherzen · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-granatapet-wild-huhn"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-mjamjam-duett-pute",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "分层工艺",
      title: "MjAMjAM 鸡胸肉配火鸡成猫主食罐",
      subtitle: "Hühnchen-Filet küsst Pute · 190g/罐",
      highlights: ["30% 火鸡 + 20% 鸡胸肉", "无谷", "分层工艺"],
      image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].card,
      theme: {
        accent: "#4f8b82",
        background: "#eef5f2",
      },
    },
    detail: {
      title: "MjAMjAM 鸡胸肉配火鸡成猫主食罐",
      subtitle: "190g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["30% 火鸡 + 20% 鸡胸肉", "无谷配方", "分层工艺", "德国研发"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "MjAMjAM Duett 鸡胸肉配火鸡，30% 火鸡肉（含心、肝）与 20% 鸡胸肉分层，搭配矿物质、乳蛋白粉与向日葵油；无谷，190g/罐。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，细腻肉泥质地。" },
        { label: "配方比例", text: "30% 火鸡肉（含火鸡心、火鸡肝）、20% 鸡胸肉、矿物质、乳蛋白粉、向日葵油，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "190g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国研发，生产地以实物包装标注为准。" },
      ],
    },
    skus: [
      {
        id: "duett-pute-190g",
        name: "鸡胸肉配火鸡 190g/罐",
        subtitle: "Hühnchen-Filet küsst Pute · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "190g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-pute"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-mjamjam-duett-rind",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "分层工艺",
      title: "MjAMjAM 鸡胸肉配牛肉成猫主食罐",
      subtitle: "Hühnchen-Filet küsst Rind · 190g/罐",
      highlights: ["30% 牛肉 + 20% 鸡胸肉", "无谷", "分层工艺"],
      image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].card,
      theme: {
        accent: "#6f8f4e",
        background: "#f1f5ea",
      },
    },
    detail: {
      title: "MjAMjAM 鸡胸肉配牛肉成猫主食罐",
      subtitle: "190g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["30% 牛肉 + 20% 鸡胸肉", "无谷配方", "分层工艺", "德国研发"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "MjAMjAM Duett 鸡胸肉配牛肉，30% 牛肉（含牛肺、牛肝）与 20% 鸡胸肉分层，搭配矿物质、乳蛋白粉与向日葵油；无谷，190g/罐。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，细腻肉泥质地。" },
        { label: "配方比例", text: "30% 牛肉（含牛肺、牛肝）、20% 鸡胸肉、矿物质、乳蛋白粉、向日葵油，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "190g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国研发，生产地以实物包装标注为准。" },
      ],
    },
    skus: [
      {
        id: "duett-rind-190g",
        name: "鸡胸肉配牛肉 190g/罐",
        subtitle: "Hühnchen-Filet küsst Rind · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "190g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-mjamjam-duett-rind"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-goodstuff-wild-huhn",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "66% 肉含量",
      title: "The Good Stuff 野味鸡肉配蔓越莓成猫主食罐",
      subtitle: "Wild & Huhn mit Preiselbeeren · 200g/罐",
      highlights: ["66% 肉含量", "无谷", "德国制造"],
      image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].card,
      theme: {
        accent: "#7d3f52",
        background: "#f7edf0",
      },
    },
    detail: {
      title: "The Good Stuff 野味鸡肉配蔓越莓成猫主食罐",
      subtitle: "200g/罐 · 成猫全价湿粮 · 肉泥",
      tags: ["66% 肉含量", "无谷配方", "德国制造", "成猫"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "The Good Stuff 野味与鸡肉配蔓越莓，40% 鸡肉加 26% 野味，合计 66% 肉含量，搭配 4% 蔓越莓、29% 肉汤、0.9% 矿物质与 0.1% 猫薄荷；无谷，200g/罐，德国制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用阶段", text: "成猫全价湿粮，肉泥质地。" },
        { label: "配方比例", text: "40% 鸡肉、26% 野味、29% 肉汤、4% 蔓越莓、0.9% 矿物质、0.1% 猫薄荷，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "产地", text: "德国制造。" },
      ],
    },
    skus: [
      {
        id: "wild-huhn-preiselbeeren-200g",
        name: "野味鸡肉配蔓越莓 200g/罐",
        subtitle: "Wild & Huhn mit Preiselbeeren · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-goodstuff-wild-huhn"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-katzenliebe-bio-ente",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫补充罐",
    card: {
      badge: "EU 有机",
      title: "KatzenLiebe 有机鸭肉配西葫芦补充罐",
      subtitle: "Bio-Ente mit Bio-Zucchini · 200g/罐",
      highlights: ["93% 有机鸭肉", "EU 有机认证", "补充性湿粮"],
      image: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].card,
      theme: {
        accent: "#5f7a3a",
        background: "#f2f5ea",
      },
    },
    detail: {
      title: "KatzenLiebe 有机鸭肉配西葫芦补充罐",
      subtitle: "200g/罐 · 猫用补充性湿粮 · 肉泥",
      tags: ["93% 有机鸭肉", "EU 有机认证", "无麸质", "补充性湿粮"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].card],
      detailImages: [
        WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail01,
        WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail02,
        WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail03,
        WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail04,
      ],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].card,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "KatzenLiebe 有机鸭肉配西葫芦，93% 有机鸭肉搭配 3% 有机西葫芦、3% 有机小米与 1% 有机椰子片，额外添加 0.1% 牛磺酸；EU 有机认证，200g/罐。本品为补充性湿粮，并非全价主食，建议与全价粮搭配或轮换。",
      usage: "供成猫食用，建议作为补充性湿粮与全价主食搭配或轮换，喂食量及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "食品类型", text: "猫用补充性湿粮（Ergänzungsfuttermittel），非全价主食，不建议作为唯一主食长期单独喂养。" },
        { label: "配方比例", text: "93% 有机鸭肉、3% 有机西葫芦、3% 有机小米、1% 有机椰子片，额外添加 0.1% 牛磺酸，完整配方以实物包装标签为准。" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "产地与认证", text: "德国制造，EU 有机认证 DE-ÖKO-006。" },
      ],
    },
    skus: [
      {
        id: "bio-ente-200g",
        name: "有机鸭肉配西葫芦 200g/罐",
        subtitle: "Bio-Ente mit Bio-Zucchini · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].official,
        heroImages: [WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].card],
        detailImages: [
          WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail01,
          WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail02,
          WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail03,
          WANGKA_BATCH1_ASSETS["wangka-katzenliebe-bio-ente"].detail04,
        ],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-puro-miau-fiesta",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食包",
    card: {
      badge: "圣诞限定",
      title: "Puro Menu 鸡肉虾仁圣诞餐成猫主食包",
      subtitle: "Miau, qué Fiesta BIO · 100g/包",
      highlights: ["圣诞限定", "西班牙制造", "有机"],
      image: WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].card,
      theme: { accent: "#a82c5c", background: "#faf0f3" },
    },
    detail: {
      title: "Puro Menu 鸡肉虾仁圣诞餐",
      subtitle: "100g/包 · 成猫全价湿粮 · Pâté 肉泥",
      tags: ["圣诞限定", "西班牙制造", "有机"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail01, WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail02, WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail03, WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Puro Menu 鸡肉虾仁圣诞餐，鸡胸肉 49.5%，鸡高汤 20%，虾 10%，鸡肝 6.6%，鸡骨架与鸡颈 6.6%，鸡心 3.3%，蔓越莓 1.2%，亚麻籽、啤酒酵母、绿唇贻贝、鳕鱼肝油、泡叶藻。 100g/包，圣诞限定、西班牙制造、有机。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：鸡肉、虾仁与蔓越莓；制造地：西班牙；净含量：100g/包；质地：Pâté 肉泥" },
        { label: "配料", text: "鸡胸肉 49.5%，鸡高汤 20%，虾 10%，鸡肝 6.6%，鸡骨架与鸡颈 6.6%，鸡心 3.3%，蔓越莓 1.2%，亚麻籽、啤酒酵母、绿唇贻贝、鳕鱼肝油、泡叶藻。" },
        { label: "包装规格", text: "100g/包，按1包为一个售卖单位。" },
        { label: "保存与喂食", text: "开袋后冷藏，建议 2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "puro-miau-fiesta-100g",
        name: "鸡肉虾仁圣诞餐 100g/包",
        subtitle: "Miau, qué Fiesta BIO · 1包装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "包",
        netContentText: "100g/包",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail01, WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail02, WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail03, WANGKA_BATCH2_ASSETS["wangka-puro-miau-fiesta"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-felia-winter-gefluegel",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食盒",
    card: {
      badge: "冬季限定",
      title: "FELIA 冬季家禽炖肉成猫主食盒",
      subtitle: "by FRED & FELIA · 190g/盒",
      highlights: ["冬季限定", "德国制造", "成猫"],
      image: WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].card,
      theme: { accent: "#be8022", background: "#f8f1e4" },
    },
    detail: {
      title: "FELIA 冬季家禽炖肉",
      subtitle: "190g/盒 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["冬季限定", "德国制造", "成猫"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FELIA 冬季家禽炖肉，家禽肉 62%（40% 鸡肌肉、15% 鸡心、7% 火鸡肌肉），水 25%，南瓜 8.5%，苹果 2%，三文鱼油 0.4%，红花籽油 0.3%，车前子壳 0.2%，亚麻籽油 0.1%，矿物质 1%。 190g/盒，冬季限定、德国制造、成猫。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：家禽（鸡与火鸡）；制造地：德国；净含量：190g/盒；质地：细腻肉泥" },
        { label: "配料", text: "家禽肉 62%（40% 鸡肌肉、15% 鸡心、7% 火鸡肌肉），水 25%，南瓜 8.5%，苹果 2%，三文鱼油 0.4%，红花籽油 0.3%，车前子壳 0.2%，亚麻籽油 0.1%，矿物质 1%。" },
        { label: "包装规格", text: "190g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "开盒后冷藏，2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "felia-winter-190g",
        name: "冬季家禽炖肉 190g/盒",
        subtitle: "by FRED & FELIA · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "190g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-winter-gefluegel"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-felia-junior-huhn",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "幼猫主食盒",
    card: {
      badge: "幼猫",
      title: "FELIA 幼猫鸡肉主食盒",
      subtitle: "JUNIOR · 190g/盒",
      highlights: ["幼猫", "德国制造", "成长配方"],
      image: WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].card,
      theme: { accent: "#be8022", background: "#f8f1e4" },
    },
    detail: {
      title: "FELIA 幼猫鸡肉",
      subtitle: "190g/盒 · 幼猫全价湿粮 · 细腻肉泥",
      tags: ["幼猫", "德国制造", "成长配方"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FELIA 幼猫鸡肉，家禽肉 62%（40% 鸡肌肉、15% 鸡心、7% 火鸡肌肉），水 25%，甘薯 8.5%，苹果 2%，三文鱼油、红花籽油、车前子壳、亚麻籽油、矿物质。 190g/盒，幼猫、德国制造、成长配方。",
      usage: "供幼猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：幼猫全价湿粮；配方口味：鸡肉与火鸡；制造地：德国；净含量：190g/盒；质地：细腻肉泥" },
        { label: "配料", text: "家禽肉 62%（40% 鸡肌肉、15% 鸡心、7% 火鸡肌肉），水 25%，甘薯 8.5%，苹果 2%，三文鱼油、红花籽油、车前子壳、亚麻籽油、矿物质。" },
        { label: "包装规格", text: "190g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "幼猫处于生长期，建议少量多餐，并随体重增长及时调整。" },
      ],
    },
    skus: [
      {
        id: "felia-junior-190g",
        name: "幼猫鸡肉 190g/盒",
        subtitle: "JUNIOR · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "190g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-junior-huhn"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-felia-huhn",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食盒",
    card: {
      badge: "单一蛋白",
      title: "FELIA 鸡肉主食成猫主食盒",
      subtitle: "by FRED & FELIA · 190g/盒",
      highlights: ["单一蛋白", "德国制造", "成猫"],
      image: WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].card,
      theme: { accent: "#be8022", background: "#f8f1e4" },
    },
    detail: {
      title: "FELIA 鸡肉主食",
      subtitle: "190g/盒 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["单一蛋白", "德国制造", "成猫"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FELIA 鸡肉主食，鸡肉 69%（57% 肌肉、12% 鸡心），水 14%，土豆 8%，胡萝卜 6.8%，三文鱼油、葵花籽油、车前子壳、猫薄荷。 190g/盒，单一蛋白、德国制造、成猫。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：鸡肉；制造地：德国；净含量：190g/盒；质地：细腻肉泥" },
        { label: "配料", text: "鸡肉 69%（57% 肌肉、12% 鸡心），水 14%，土豆 8%，胡萝卜 6.8%，三文鱼油、葵花籽油、车前子壳、猫薄荷。" },
        { label: "包装规格", text: "190g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "开盒后冷藏，2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "felia-huhn-190g",
        name: "鸡肉主食 190g/盒",
        subtitle: "by FRED & FELIA · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "190g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-huhn"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-felia-seehecht",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食盒",
    card: {
      badge: "低脂",
      title: "FELIA 鳕鱼主食成猫主食盒",
      subtitle: "by FRED & FELIA · 190g/盒",
      highlights: ["低脂", "德国制造", "成猫"],
      image: WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].card,
      theme: { accent: "#be8022", background: "#f8f1e4" },
    },
    detail: {
      title: "FELIA 鳕鱼主食",
      subtitle: "190g/盒 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["低脂", "德国制造", "成猫"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FELIA 鳕鱼主食，无须鳕肌肉 35%，鸡心 25%，水 25%，欧防风 8.5%，胡萝卜 1.8%，红花籽油，苹果 1%，车前子壳，亚麻籽油，矿物质。 190g/盒，低脂、德国制造、成猫。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：鳕鱼与鸡心；制造地：德国；净含量：190g/盒；质地：细腻肉泥" },
        { label: "配料", text: "无须鳕肌肉 35%，鸡心 25%，水 25%，欧防风 8.5%，胡萝卜 1.8%，红花籽油，苹果 1%，车前子壳，亚麻籽油，矿物质。" },
        { label: "包装规格", text: "190g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "开盒后冷藏，2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "felia-seehecht-190g",
        name: "鳕鱼主食 190g/盒",
        subtitle: "by FRED & FELIA · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "190g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-seehecht"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-felia-hirsch",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食盒",
    card: {
      badge: "单一蛋白",
      title: "FELIA 鹿肉主食成猫主食盒",
      subtitle: "by FRED & FELIA · 190g/盒",
      highlights: ["单一蛋白", "德国制造", "成猫"],
      image: WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].card,
      theme: { accent: "#be8022", background: "#f8f1e4" },
    },
    detail: {
      title: "FELIA 鹿肉主食",
      subtitle: "190g/盒 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["单一蛋白", "德国制造", "成猫"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FELIA 鹿肉主食，鹿肌肉 70%，水 13%，土豆 8%，芜菁甘蓝 4%，梨 2%，葵花籽油、三文鱼油、车前子壳、猫薄荷、矿物质。 190g/盒，单一蛋白、德国制造、成猫。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：鹿肉；制造地：德国；净含量：190g/盒；质地：细腻肉泥" },
        { label: "配料", text: "鹿肌肉 70%，水 13%，土豆 8%，芜菁甘蓝 4%，梨 2%，葵花籽油、三文鱼油、车前子壳、猫薄荷、矿物质。" },
        { label: "包装规格", text: "190g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "开盒后冷藏，2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "felia-hirsch-190g",
        name: "鹿肉主食 190g/盒",
        subtitle: "by FRED & FELIA · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "190g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail01, WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail02, WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail03, WANGKA_BATCH2_ASSETS["wangka-felia-hirsch"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-cookas-beef-salmon",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "人食级",
      title: "Cooka's Cookies 牛肉配三文鱼油成猫主食罐",
      subtitle: "Purrfect Pâté · 100g/罐",
      highlights: ["人食级", "葡萄牙制造", "无谷"],
      image: WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].card,
      theme: { accent: "#38706c", background: "#eef5f2" },
    },
    detail: {
      title: "Cooka's Cookies 牛肉配三文鱼油",
      subtitle: "100g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["人食级", "葡萄牙制造", "无谷"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail01, WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail02, WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail03, WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Cooka's Cookies 牛肉配三文鱼油，牛肉 92%（肌肉、心、肝、肺；其中肌肉约 70%）、南瓜 3%、西兰花、三文鱼油 2%、绿唇贻贝、蛋壳粉、海藻、维生素与螯合矿物质。 100g/罐，人食级、葡萄牙制造、无谷。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：牛肉与三文鱼油；制造地：葡萄牙；净含量：100g/罐；质地：细腻肉泥" },
        { label: "配料", text: "牛肉 92%（肌肉、心、肝、肺；其中肌肉约 70%）、南瓜 3%、西兰花、三文鱼油 2%、绿唇贻贝、蛋壳粉、海藻、维生素与螯合矿物质。" },
        { label: "包装规格", text: "100g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "开罐后冷藏，48 小时内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "cookas-beef-100g",
        name: "牛肉配三文鱼油 100g/罐",
        subtitle: "Purrfect Pâté · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "100g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail01, WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail02, WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail03, WANGKA_BATCH2_ASSETS["wangka-cookas-beef-salmon"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-cookas-chicken-catnip",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成猫主食罐",
    card: {
      badge: "人食级",
      title: "Cooka's Cookies 鸡肉配猫薄荷成猫主食罐",
      subtitle: "Purrfect Pâté · 100g/罐",
      highlights: ["人食级", "葡萄牙制造", "无谷"],
      image: WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].card,
      theme: { accent: "#38706c", background: "#eef5f2" },
    },
    detail: {
      title: "Cooka's Cookies 鸡肉配猫薄荷",
      subtitle: "100g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["人食级", "葡萄牙制造", "无谷"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail01, WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail02, WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail03, WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Cooka's Cookies 鸡肉配猫薄荷，鸡肉 92%（肌肉、心、肝、胗；其中肌肉约 85%）、甘薯、西葫芦、姜黄、蛋壳粉、海藻、维生素与螯合矿物质、猫薄荷 0.1%。 100g/罐，人食级、葡萄牙制造、无谷。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮；配方口味：鸡肉与猫薄荷；制造地：葡萄牙；净含量：100g/罐；质地：细腻肉泥" },
        { label: "配料", text: "鸡肉 92%（肌肉、心、肝、胗；其中肌肉约 85%）、甘薯、西葫芦、姜黄、蛋壳粉、海藻、维生素与螯合矿物质、猫薄荷 0.1%。" },
        { label: "包装规格", text: "100g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "开罐后冷藏，48 小时内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "cookas-chicken-100g",
        name: "鸡肉配猫薄荷 100g/罐",
        subtitle: "Purrfect Pâté · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "100g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail01, WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail02, WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail03, WANGKA_BATCH2_ASSETS["wangka-cookas-chicken-catnip"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-baltica-cielecina",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "绝育猫主食罐",
    card: {
      badge: "98%含肉量",
      title: "Baltica 小牛肉绝育猫主食罐",
      subtitle: "Smaki Regionów · 185g/罐",
      highlights: ["单一蛋白", "绝育猫", "波兰制造"],
      image: WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].card,
      theme: { accent: "#445c7c", background: "#eef1f6" },
    },
    detail: {
      title: "Baltica 小牛肉",
      subtitle: "185g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["单一蛋白", "绝育猫", "波兰制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail01, WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail02, WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail03, WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Baltica 小牛肉，小牛肉 98%（63% 肌肉、25% 小牛肉高汤、5% 肾脏、5% 肝脏），矿物质 1%，南瓜 0.5%，欧芹根 0.4%，欧芹叶 0.1%。 185g/罐，单一蛋白、绝育猫、波兰制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮（绝育猫）；配方口味：小牛肉；制造地：波兰；净含量：185g/罐；质地：细腻肉泥" },
        { label: "配料", text: "小牛肉 98%（63% 肌肉、25% 小牛肉高汤、5% 肾脏、5% 肝脏），矿物质 1%，南瓜 0.5%，欧芹根 0.4%，欧芹叶 0.1%。" },
        { label: "包装规格", text: "185g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "开罐后冷藏，建议 2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "baltica-cielecina-185g",
        name: "小牛肉 185g/罐",
        subtitle: "Smaki Regionów · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "185g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail01, WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail02, WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail03, WANGKA_BATCH2_ASSETS["wangka-baltica-cielecina"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-baltica-gesina",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "泌尿支持主食罐",
    card: {
      badge: "98%含肉量",
      title: "Baltica 鹅肉泌尿支持主食罐",
      subtitle: "Smaki Regionów · 185g/罐",
      highlights: ["单一蛋白", "泌尿支持", "波兰制造"],
      image: WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].card,
      theme: { accent: "#445c7c", background: "#eef1f6" },
    },
    detail: {
      title: "Baltica 鹅肉",
      subtitle: "185g/罐 · 成猫全价湿粮 · 细腻肉泥",
      tags: ["单一蛋白", "泌尿支持", "波兰制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].hero],
      detailImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail01, WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail02, WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail03, WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Baltica 鹅肉，鹅肉 98%（63% 肌肉、25% 鹅肉高汤、5% 肾脏、5% 肝脏），矿物质 1%，欧芹根 0.5%，蔓越莓 0.4%，猫薄荷 0.1%。 185g/罐，单一蛋白、泌尿支持、波兰制造。",
      usage: "供成猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：成猫全价湿粮（泌尿支持）；配方口味：鹅肉；制造地：波兰；净含量：185g/罐；质地：细腻肉泥" },
        { label: "配料", text: "鹅肉 98%（63% 肌肉、25% 鹅肉高汤、5% 肾脏、5% 肝脏），矿物质 1%，欧芹根 0.5%，蔓越莓 0.4%，猫薄荷 0.1%。" },
        { label: "包装规格", text: "185g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "开罐后冷藏，建议 2 天内食用；室温喂食。" },
      ],
    },
    skus: [
      {
        id: "baltica-gesina-185g",
        name: "鹅肉 185g/罐",
        subtitle: "Smaki Regionów · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "185g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].official,
        heroImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].hero],
        detailImages: [WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail01, WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail02, WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail03, WANGKA_BATCH2_ASSETS["wangka-baltica-gesina"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
{
    key: "wangka-eden-organic-trout",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫辅食罐",
    card: {
      badge: "限量版",
      title: "Eden Food 有机鳟鱼柳",
      subtitle: "Bio Forelle · 370 g/罐",
      highlights: ["有机 BIO", "单一蛋白", "限量版"],
      image: WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].card,
      theme: { accent: "#1f3a5f", background: "#eef3f8" },
    },
    detail: {
      title: "Eden Food 有机鳟鱼柳",
      subtitle: "370 g/罐 · Limited Edition（限量版）",
      tags: ["有机 BIO", "单一蛋白", "限量版"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail01, WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail02, WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail03, WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Eden Food 有机鳟鱼柳，100% Bio-Forellenfilet aus Deutschland（100% 德国产有机鳟鱼柳） 370 g/罐，有机 BIO、单一蛋白、限量版。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Eden Food（Edenfood GmbH）；官方德文全名：100% Bio-Forellenfilet - limited edition (370g)；英文名（译名）：100% Organic Trout Fillet - Limited Edition (370g)；产品系列：Pur / Reinfleisch 单一原料系列，五款限量口味之一（Bio-Ente、Bio-Forellenfilet、Strauß、Bison、Holledauer Wild）；产品类型：Einzelfuttermittel für Hunde und Katzen（犬猫单一饲料/辅食），非全价主食；净含量：370 g；包装形式：玻璃罐，金色旋盖；蓝色标签配金色 Eden Food 标识与 Edenfood Kodex 封签；配料：100% Bio-Forellenfilet aus Deutschland（单一原料，无其他添加）" },
        { label: "配料", text: "100% Bio-Forellenfilet aus Deutschland（100% 德国产有机鳟鱼柳）" },
        { label: "包装规格", text: "370 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "建议与蔬菜、水果以及适量碳水化合物混合，作为均衡膳食的一部分。" },
      ],
    },
    skus: [
      {
        id: "eden-organic-trout",
        name: "有机鳟鱼柳 370 g/罐",
        subtitle: "#003B60 · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "370 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail01, WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail02, WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail03, WANGKA_BATCH3_ASSETS["wangka-eden-organic-trout"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-bettys-wild-gefluegel-prei",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食罐",
    card: {
      badge: "成犬主食",
      title: "Betty's 野味与家禽配越橘",
      subtitle: "Landhausküche · 400 g/罐",
      highlights: ["野味家禽", "越橘", "德国制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].card,
      theme: { accent: "#6b5a8e", background: "#f5f1f7" },
    },
    detail: {
      title: "Betty's 野味与家禽配越橘",
      subtitle: "400 g/罐 · 红标经典款（Landhausküche 400 g 系列，另有 6×400 g、12×400 g 箱装）",
      tags: ["野味家禽", "越橘", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Betty's 野味与家禽配越橘，Zusammensetzung: 47 % Geflügelfleisch, -leber, -herz, magen; 24 % Fleischbrühe; 23 % Wildfleisch; 2 % Kartoffeln; 1 % Erbsen; 1 % Wildpreiselbeeren; 0,5 % Eierschalenpulver; 0,9 % Mineralstoffe; 0,2 % Distelöl; 0,2 % Kräutermischung; 0,1 % Inulin aus Zichorien; 0,1 % Seealgen 400 g/罐，野味家禽、越橘、德国制造。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Betty's；产品线：Landhausküche（农家厨房）；德文全名：Betty's Landhausküche – Wild & Geflügel mit Preiselbeeren；英文通称：Betty's Country Kitchen – Game & Poultry with Lingonberries（国际市场通称，非官网页面名）；适用对象：成犬（正常活动量），所有犬种；类型：全价主食（Alleinfuttermittel），湿粮；净含量：400 g；含肉量：70%（47% 家禽 + 23% 野味）" },
        { label: "配料", text: "Zusammensetzung: 47 % Geflügelfleisch, -leber, -herz, magen; 24 % Fleischbrühe; 23 % Wildfleisch; 2 % Kartoffeln; 1 % Erbsen; 1 % Wildpreiselbeeren; 0,5 % Eierschalenpulver; 0,9 % Mineralstoffe; 0,2 % Distelöl; 0,2 % Kräutermischung; 0,1 % Inulin aus Zichorien; 0,1 % Seealgen" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "表中为成犬、正常活动量的平均参考值，官网建议通过定期称重调整喂食量。" },
      ],
    },
    skus: [
      {
        id: "bettys-wild-gefluegel-prei",
        name: "野味与家禽配越橘 400 g/罐",
        subtitle: "Landhausküche · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-wild-gefluegel-prei"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-bettys-hirsch-kartoffel",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食罐",
    card: {
      badge: "成犬主食",
      title: "Betty's 驯鹿肉配土豆",
      subtitle: "Landhausküche · 400 g/罐",
      highlights: ["驯鹿肉", "无谷", "成犬"],
      image: WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].card,
      theme: { accent: "#6b5a8e", background: "#f5f1f7" },
    },
    detail: {
      title: "Betty's 驯鹿肉配土豆",
      subtitle: "400 g/罐 · 常规款（Landhausküche 400 g 系列）",
      tags: ["驯鹿肉", "无谷", "成犬"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Betty's 驯鹿肉配土豆，Zusammensetzung: 49 % Rindfleisch, -herz, -lunge, -leber, -niere; 25 % Fleischbrühe vom Rind und Rentier; 20 % Rentierfleisch; 5 % Kartoffeln; 0,5 % Eierschalen, getrocknet; 0,5 % Mineralstoffe 400 g/罐，驯鹿肉、无谷、成犬。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Betty's；产品线：Landhausküche（农家厨房）；德文全名：Betty's Landhausküche – Mit Rentier & Kartoffel；英文通称：Betty's Country Kitchen – Reindeer & Potato（国际市场通称，非官网页面名）；适用对象：成犬（正常活动量），所有犬种；类型：全价主食（Alleinfuttermittel），湿粮；净含量：400 g；含肉量：69%" },
        { label: "配料", text: "Zusammensetzung: 49 % Rindfleisch, -herz, -lunge, -leber, -niere; 25 % Fleischbrühe vom Rind und Rentier; 20 % Rentierfleisch; 5 % Kartoffeln; 0,5 % Eierschalen, getrocknet; 0,5 % Mineralstoffe" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "官网提示：最适合的喂食量应通过定期给犬只称重来确定。" },
      ],
    },
    skus: [
      {
        id: "bettys-hirsch-kartoffel",
        name: "驯鹿肉配土豆 400 g/罐",
        subtitle: "Landhausküche · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-hirsch-kartoffel"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-bettys-pferd-kartoffel-distel",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食罐",
    card: {
      badge: "敏感配方",
      title: "Betty's Landhausküche 马肉配土豆与蓟油",
      subtitle: "Betty's · 400 g/罐",
      highlights: ["马肉", "敏感配方", "蓟油"],
      image: WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].card,
      theme: { accent: "#5f6f6a", background: "#f3f6f4" },
    },
    detail: {
      title: "Betty's Landhausküche 马肉配土豆与蓟油",
      subtitle: "400 g/罐 · Sensitiv 敏感系列（常规款）",
      tags: ["马肉", "敏感配方", "蓟油"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Betty's Landhausküche 马肉配土豆与蓟油，60% 马肉（含马心、马肺、马胃、马肝） 400 g/罐，马肉、敏感配方、蓟油。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Betty's Landhausküche；品牌方：Soultec Petcare GmbH（德国巴伐利亚州 Mühldorf）；品牌理念：以“乡村厨房”（Landhausküche）的家常烹饪为灵感，强调优质原料、温和烹煮与自然营养；产品定位：面向肠胃敏感、食物敏感犬只的低敏单一蛋白主食罐；配方特点：单一动物蛋白（马肉）、无谷、不含色素、香精与防腐剂；制作工艺：以肉汤而非清水温和烹煮，保留原料天然营养" },
        { label: "配料", text: "60% 马肉（含马心、马肺、马胃、马肝）" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为平均参考值，建议通过定期体重监测调整喂食量。" },
      ],
    },
    skus: [
      {
        id: "bettys-pferd-kartoffel-distel",
        name: "马肉配土豆与蓟油 400 g/罐",
        subtitle: "Betty's · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-pferd-kartoffel-distel"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-bettys-kangaroo-kartoffel",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食罐",
    card: {
      badge: "成犬主食",
      title: "Betty's Landhausküche 袋鼠肉配土豆",
      subtitle: "Betty's · 400 g/罐",
      highlights: ["袋鼠肉", "无谷", "成犬"],
      image: WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].card,
      theme: { accent: "#5f6f6a", background: "#f3f6f4" },
    },
    detail: {
      title: "Betty's Landhausküche 袋鼠肉配土豆",
      subtitle: "400 g/罐 · Landhausküche 常规系列",
      tags: ["袋鼠肉", "无谷", "成犬"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Betty's Landhausküche 袋鼠肉配土豆，50% 鸡肉（含鸡肝、鸡心、鸡胃） 400 g/罐，袋鼠肉、无谷、成犬。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Betty's Landhausküche；品牌方：Soultec Petcare GmbH（德国巴伐利亚州 Mühldorf）；品牌理念：以“乡村厨房”的家常烹饪为灵感，强调德国制造、不额外添加色素香精防腐剂与像家常菜一样自然的宠物食品；产品定位：面向敏感犬只，也适合所有正常活动的成年犬；配方特点：65% 含肉量（50% 鸡肉与 15% 袋鼠肉），无牛肉、无谷，不含色素、香精与防腐剂；制作工艺：以肉汤而非清水温和烹煮，保留原料天然营养；适用犬种：所有犬种" },
        { label: "配料", text: "50% 鸡肉（含鸡肝、鸡心、鸡胃）" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为平均参考值，建议通过定期体重监测调整喂食量。" },
      ],
    },
    skus: [
      {
        id: "bettys-kangaroo-kartoffel",
        name: "袋鼠肉配土豆 400 g/罐",
        subtitle: "Betty's · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail01, WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail02, WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail03, WANGKA_BATCH3_ASSETS["wangka-bettys-kangaroo-kartoffel"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-ruitomo-seafood",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食袋",
    card: {
      badge: "犬猫零食",
      title: "RUITOMO 鲶鱼蒸煮软包",
      subtitle: "Quality since '06 · 80 g/袋",
      highlights: ["鲶鱼", "蒸煮软包", "日本制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].card,
      theme: { accent: "#b04a5a", background: "#faf0f2" },
    },
    detail: {
      title: "RUITOMO 鲶鱼蒸煮软包",
      subtitle: "80 g/袋 · 常规款 · 现行包装 80g",
      tags: ["鲶鱼", "蒸煮软包", "日本制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail01, WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail02, WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail03, WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "RUITOMO 鲶鱼蒸煮软包，鲶鱼鱼柳（なまずフィレ，越南产）。 80 g/袋，鲶鱼、蒸煮软包、日本制造。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：犬猫用零食/拌粮（包装标示“犬・猫用目的食”，非综合营养食）；产品形态：蒸煮袋软包（レトルト），开袋即食的鱼肉碎；原料：鲶鱼鱼柳（なまずフィレ，越南产，单一原料）；适用对象：犬、猫；净含量：80g/袋；原产国：日本（原料产地越南）；销售者：株式会社ルイトモ；质地：柔软（官网标注“柔らかめ”）" },
        { label: "配料", text: "鲶鱼鱼柳（なまずフィレ，越南产）。" },
        { label: "包装规格", text: "80 g/袋，按1袋为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为官网商品页标注的每日喂食上限参考，需按体重在区间内增减，并相应减少主食量。" },
      ],
    },
    skus: [
      {
        id: "ruitomo-seafood",
        name: "鲶鱼蒸煮软包 80 g/袋",
        subtitle: "Quality since '06 · 1袋装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "袋",
        netContentText: "80 g/袋",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail01, WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail02, WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail03, WANGKA_BATCH3_ASSETS["wangka-ruitomo-seafood"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-ruitomo-hirsch",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食袋",
    card: {
      badge: "犬猫零食",
      title: "RUITOMO 鹿肉蒸煮软包",
      subtitle: "Quality since '06 · 80 g/袋",
      highlights: ["鹿肉", "蒸煮软包", "日本制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].card,
      theme: { accent: "#b04a5a", background: "#faf0f2" },
    },
    detail: {
      title: "RUITOMO 鹿肉蒸煮软包",
      subtitle: "80 g/袋 · 常规款 · 现行新包装 80g",
      tags: ["鹿肉", "蒸煮软包", "日本制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail01, WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail02, WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail03, WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "RUITOMO 鹿肉蒸煮软包，鹿肉（日本国产）。 80 g/袋，鹿肉、蒸煮软包、日本制造。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：犬猫用零食/拌粮（包装标示“犬・猫用目的食”，官网定位为拌粮）；产品形态：蒸煮袋软包（レトルト）；原料：鹿肉（日本国产，单一肉源）；适用对象：犬、猫；净含量：80g/袋；原产国：日本；销售者：株式会社ルイトモ；质地：柔软（官网标注“柔らかめ”）" },
        { label: "配料", text: "鹿肉（日本国产）。" },
        { label: "包装规格", text: "80 g/袋，按1袋为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为官网标注的每日喂食上限参考，需按体重在区间内增减，并相应减少主食量。" },
      ],
    },
    skus: [
      {
        id: "ruitomo-hirsch",
        name: "鹿肉蒸煮软包 80 g/袋",
        subtitle: "Quality since '06 · 1袋装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "袋",
        netContentText: "80 g/袋",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail01, WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail02, WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail03, WANGKA_BATCH3_ASSETS["wangka-ruitomo-hirsch"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-ruitomo-pferd",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食袋",
    card: {
      badge: "犬猫零食",
      title: "RUITOMO 马肉蒸煮软包",
      subtitle: "Quality since '06 · 80 g/袋",
      highlights: ["马肉", "蒸煮软包", "日本制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].card,
      theme: { accent: "#b04a5a", background: "#faf0f2" },
    },
    detail: {
      title: "RUITOMO 马肉蒸煮软包",
      subtitle: "80 g/袋 · 常规款 · 现行新包装 80g",
      tags: ["马肉", "蒸煮软包", "日本制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail01, WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail02, WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail03, WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "RUITOMO 马肉蒸煮软包，馬肉（アルゼンチン産）。 80 g/袋，马肉、蒸煮软包、日本制造。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：犬猫用零食/拌粮（包装标示“犬・猫用目的食”，官网定位为拌粮）；产品形态：蒸煮袋软包（レトルト）；原料：马肉（阿根廷产，单一肉源）；适用对象：犬、猫；净含量：80g/袋；原产国：日本；销售者：株式会社ルイトモ；质地：柔软（官网标注“柔らかめ”）" },
        { label: "配料", text: "馬肉（アルゼンチン産）。" },
        { label: "包装规格", text: "80 g/袋，按1袋为一个售卖单位。" },
        { label: "保存与喂食", text: "以上喂食量为包装标签标示的参考值；官网产品页未提供按体重细分的喂食表，也未给出猫的单独用量。" },
      ],
    },
    skus: [
      {
        id: "ruitomo-pferd",
        name: "马肉蒸煮软包 80 g/袋",
        subtitle: "Quality since '06 · 1袋装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "袋",
        netContentText: "80 g/袋",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail01, WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail02, WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail03, WANGKA_BATCH3_ASSETS["wangka-ruitomo-pferd"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-fred-champions-turkey-pumpkin",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食盒",
    card: {
      badge: "世界杯限定",
      title: "FRED & FELIA 冠军菜单 火鸡配南瓜",
      subtitle: "FRED · 390 g/盒",
      highlights: ["2026 世界杯", "火鸡南瓜", "限量版"],
      image: WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].card,
      theme: { accent: "#5f6f6a", background: "#f3f6f4" },
    },
    detail: {
      title: "FRED & FELIA 冠军菜单 火鸡配南瓜",
      subtitle: "390 g/盒 · 2026 年世界杯限量版（WM 2026 Sonderedition），严格限量、售完即止",
      tags: ["2026 世界杯", "火鸡南瓜", "限量版"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FRED & FELIA 冠军菜单 火鸡配南瓜，官方公布的功能性配料要点：火鸡（Pute）、南瓜（Kürbis）、绿唇贻贝（Grünlippmuschel）、三文鱼油（Lachsöl）；功能性添加包括左旋肉碱（L-Carnitin）、B 族维生素以及 Omega-3 与 Omega-6 脂肪酸。 390 g/盒，2026 世界杯、火鸡南瓜、限量版。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌定位：Tierliebe vom Allerfeinsten（至臻之爱）；产品定位：面向活跃犬只的功能性主食（Funktionsmenü），2026 年世界杯限定版；核心配方：火鸡配南瓜；功能卖点：左旋肉碱支持能量代谢；B 族维生素支持代谢；绿唇贻贝支持关节与活动力；Omega-3 与 Omega-6 支持皮肤、毛发与赛后恢复；原料标准：食品级原料；品牌通用标准为不使用屠宰副产品、不添加糖、不含色素、防腐剂与增味剂；适用对象：成犬；包装：390 克利乐包，可回收，常温储存；产地：德国班贝格自有工厂" },
        { label: "配料", text: "官方公布的功能性配料要点：火鸡（Pute）、南瓜（Kürbis）、绿唇贻贝（Grünlippmuschel）、三文鱼油（Lachsöl）；功能性添加包括左旋肉碱（L-Carnitin）、B 族维生素以及 Omega-3 与 Omega-6 脂肪酸。" },
        { label: "包装规格", text: "390 g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "FRED 官网对其他 390 克利乐包主食给出按体重计算的每日喂食量，但该数据不适用于本品，故不引用。" },
      ],
    },
    skus: [
      {
        id: "fred-champions-turkey-pumpkin",
        name: "冠军菜单 火鸡配南瓜 390 g/盒",
        subtitle: "FRED · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "390 g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-champions-turkey-pumpkin"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-fred-tricolore",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食盒",
    card: {
      badge: "成犬主食",
      title: "FRED 三色旗菜单",
      subtitle: "Tierliebe vom Allerfeinsten（至臻宠爱） · 390g/盒",
      highlights: ["牛肉青豆", "蓝莓", "德国制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].card,
      theme: { accent: "#2f7a56", background: "#eef6f1" },
    },
    detail: {
      title: "FRED 三色旗菜单",
      subtitle: "390g/盒 · Limited Edition（限量版）",
      tags: ["牛肉青豆", "蓝莓", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FRED 三色旗菜单，38% 牛肉（19% 肌肉、19% 心脏）、水 24.6%、西葫芦 10%、扁豆 7.8%、青豆角（grüne Bohnen）8%、野生蓝莓 8%、菜籽油 2.2%、洋车前子壳、马郁兰、百里香、矿物质；所有原料均为食品级 390g/盒，牛肉青豆、蓝莓、德国制造。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：FRED（FRED & FELIA）；官方原名：Tricolore Menü – Rind, Bohnen & Heidelbeeren；品牌口号：Tierliebe vom Allerfeinsten；产品线：FRED 犬用湿粮 · 限量版；产品类型：全价主食湿粮（Alleinfutter）；适用对象：成年犬；口味：牛肉、青豆角与蓝莓；蛋白来源：单一动物蛋白：牛肉" },
        { label: "配料", text: "38% 牛肉（19% 肌肉、19% 心脏）、水 24.6%、西葫芦 10%、扁豆 7.8%、青豆角（grüne Bohnen）8%、野生蓝莓 8%、菜籽油 2.2%、洋车前子壳、马郁兰、百里香、矿物质；所有原料均为食品级" },
        { label: "包装规格", text: "390g/盒，按1盒为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为参考值，个体需求因年龄、品种、饲养条件和活动量而异。" },
      ],
    },
    skus: [
      {
        id: "fred-tricolore",
        name: "三色旗菜单 390g/盒",
        subtitle: "Tierliebe vom Allerfeinsten（至臻宠爱） · 1盒装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "盒",
        netContentText: "390g/盒",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-tricolore"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-fred-halloween-biscuits",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬零食罐",
    card: {
      badge: "万圣节限定",
      title: "FRED 万圣节狗狗饼干",
      subtitle: "Tierliebe vom Allerfeinsten（至臻宠爱） · 250g/罐（约 50 块）",
      highlights: ["万圣节", "烘焙饼干", "犬零食"],
      image: WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].card,
      theme: { accent: "#2f7a56", background: "#eef6f1" },
    },
    detail: {
      title: "FRED 万圣节狗狗饼干",
      subtitle: "250g/罐（约 50 块） · 万圣节季节限定（限量发售；本次核对为 2026 年版本）",
      tags: ["万圣节", "烘焙饼干", "犬零食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FRED 万圣节狗狗饼干，小麦粉（Typ 550）、全麦小麦粉、食用燕麦片（1A Blatt）、食用燕麦粉、鱼酸奶（Fischjogurt）、玉米、禽肉粉、菠菜（5%）、红菜头（5.3%）、兔肉粉（4%）、羊肉粉（5%）、菜籽油、肉桂、迷迭香 250g/罐（约 50 块），万圣节、烘焙饼干、犬零食。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：FRED（FRED & FELIA）；官方原名：Happy Halloween Kekse；品牌口号：Tierliebe vom Allerfeinsten；产品线：FRED 犬用零食 · 万圣节限定；产品类型：补充性犬零食（Ergänzungsfutter）；适用对象：犬，全年龄；包装形式：黑色圆柱罐；净含量：250 g（约 50 块）" },
        { label: "配料", text: "小麦粉（Typ 550）、全麦小麦粉、食用燕麦片（1A Blatt）、食用燕麦粉、鱼酸奶（Fischjogurt）、玉米、禽肉粉、菠菜（5%）、红菜头（5.3%）、兔肉粉（4%）、羊肉粉（5%）、菜籽油、肉桂、迷迭香" },
        { label: "包装规格", text: "250g/罐（约 50 块），按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "官网未提供按体重或年龄的每日喂食量表。" },
      ],
    },
    skus: [
      {
        id: "fred-halloween-biscuits",
        name: "万圣节狗狗饼干 250g/罐（约 50 块）",
        subtitle: "Tierliebe vom Allerfeinsten（至臻宠爱） · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "250g/罐（约 50 块）",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-halloween-biscuits"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-fred-veggie-squares",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬零食管",
    card: {
      badge: "六周年限定",
      title: "FRED & FELIA 六周年 Veggie 方块",
      subtitle: "Tierliebe vom Allerfeinsten（至臻宠爱） · 净含量未披露",
      highlights: ["六周年", "Veggie", "犬零食"],
      image: WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].card,
      theme: { accent: "#5f6f6a", background: "#f3f6f4" },
    },
    detail: {
      title: "FRED & FELIA 六周年 Veggie 方块",
      subtitle: "净含量未披露 · Limited Edition（FRED & FELIA 六周年限量纪念版）",
      tags: ["六周年", "Veggie", "犬零食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "FRED & FELIA 六周年 Veggie 方块，官网未披露 净含量未披露，六周年、Veggie、犬零食。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：FRED & FELIA（F&F Pet Food GmbH）；官方原名：Jubiläumssnacks – Veggie-Würfel；品牌口号：Tierliebe vom Allerfeinsten；产品线：FRED 犬用零食 · 六周年限量纪念版；产品类型：犬用奖励零食（Leckerli）；适用对象：犬（官方描述未限定年龄）；原料方向：蔬菜与水果（Gemüse und Obst）；形状：小方块（Veggie-Würfel）" },
        { label: "配料", text: "官网未披露" },
        { label: "包装规格", text: "净含量未披露，按1管为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为官方产品描述的定性说明，不是按体重计算的喂食建议。" },
      ],
    },
    skus: [
      {
        id: "fred-veggie-squares",
        name: "六周年 Veggie 方块 净含量未披露",
        subtitle: "Tierliebe vom Allerfeinsten（至臻宠爱） · 1管装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "管",
        netContentText: "净含量未披露",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail01, WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail02, WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail03, WANGKA_BATCH3_ASSETS["wangka-fred-veggie-squares"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-cookas-rainbow-dogfetti",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬零食罐",
    card: {
      badge: "拌粮撒料",
      title: "Cooka's Cookies 彩虹彩针超级食物撒料",
      subtitle: "Cooka's · 90 g/罐",
      highlights: ["彩虹彩针", "超级食物", "拌粮"],
      image: WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].card,
      theme: { accent: "#6a7a3a", background: "#f5f6ec" },
    },
    detail: {
      title: "Cooka's Cookies 彩虹彩针超级食物撒料",
      subtitle: "90 g/罐 · 常规版（粉色标签 · 99% Oats）",
      tags: ["彩虹彩针", "超级食物", "拌粮"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail01, WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail02, WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail03, WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Cooka's Cookies 彩虹彩针超级食物撒料，燕麦（99.8%） 90 g/罐，彩虹彩针、超级食物、拌粮。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Cooka's Cookies（葡萄牙辛特拉）；英文全名：Rainbow Dogfetti Superfood Sprinkles；中文名：狗狗彩虹彩针超级食物撒料；产品定位：犬用佐餐撒料，官网标注为补充性食物（complementary food for dogs），用于日常餐食或派对装饰；适用对象：犬；净含量：90 g（玻璃罐装）；清单渠道线索称 200 g，与官网不符；包装：透明玻璃罐，金色金属旋盖，粉色环形纸标签；配料：99.8% 燕麦、超级食物粉（绿螺旋藻、蓝螺旋藻、姜黄、甜菜根）、迷迭香提取物" },
        { label: "配料", text: "燕麦（99.8%）" },
        { label: "包装规格", text: "90 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "官网未公布按体重或餐次计算的克数、勺数建议，也未标注适用年龄与每日上限。" },
      ],
    },
    skus: [
      {
        id: "cookas-rainbow-dogfetti",
        name: "彩虹彩针超级食物撒料 90 g/罐",
        subtitle: "Cooka's · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "90 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail01, WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail02, WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail03, WANGKA_BATCH3_ASSETS["wangka-cookas-rainbow-dogfetti"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-terra-canis-puppy-chicken-pumpkin",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "幼犬主食罐",
    card: {
      badge: "幼犬主食",
      title: "Terra Canis 幼犬鸡肉配南瓜",
      subtitle: "Terra Canis · 200 g/罐",
      highlights: ["幼犬", "鸡肉南瓜", "德国制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].card,
      theme: { accent: "#4a7fa8", background: "#eef5fa" },
    },
    detail: {
      title: "Terra Canis 幼犬鸡肉配南瓜",
      subtitle: "200 g/罐 · Welpe 幼犬系列（常规款）",
      tags: ["幼犬", "鸡肉南瓜", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail01, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail02, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail03, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Terra Canis 幼犬鸡肉配南瓜，鸡肉 47%（鸡胃 23%、鸡心 14%、鸡肉 5%、鸡皮 3%、鸡肝 2%） 200 g/罐，幼犬、鸡肉南瓜、德国制造。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：犬用全价湿粮主食（Alleinfuttermittel für Hunde）；适用对象：幼犬及 12 月龄以下年轻犬；妊娠后半期与哺乳期母犬也可喂食；主要原料：鸡肉 47%、肉汤 17%、南瓜 12%、小米 7%、苹果 6%、番茄 6%、菜籽油 2%；净含量：200 g/罐；产地/制造：德国巴伐利亚，慕尼黑附近自有工厂；制造商：Terra Canis GmbH，Parkring 29, 85748 Garching bei München；配方开发：与兽医共同开发，所有原料为 100% 食品级；营养基准：原样基础（As Fed），官网未提供干物质换算" },
        { label: "配料", text: "鸡肉 47%（鸡胃 23%、鸡心 14%、鸡肉 5%、鸡皮 3%、鸡肝 2%）" },
        { label: "包装规格", text: "200 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "官网提示：以上为近似参考值，建议定期称重，并由兽医绘制生长曲线后调整喂食量。" },
      ],
    },
    skus: [
      {
        id: "terra-canis-puppy-chicken-pumpkin",
        name: "幼犬鸡肉配南瓜 200 g/罐",
        subtitle: "Terra Canis · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail01, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail02, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail03, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-chicken-pumpkin"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-terra-canis-puppy-beef-apple",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "幼犬主食罐",
    card: {
      badge: "幼犬主食",
      title: "Terra Canis 幼犬牛肉配苹果",
      subtitle: "Terra Canis · 200g/罐",
      highlights: ["幼犬", "牛肉苹果", "德国制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].card,
      theme: { accent: "#4a7fa8", background: "#eef5fa" },
    },
    detail: {
      title: "Terra Canis 幼犬牛肉配苹果",
      subtitle: "200g/罐 · Puppy 幼犬系列（常规罐装，含少量无麸质谷物）",
      tags: ["幼犬", "牛肉苹果", "德国制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail01, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail02, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail03, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Terra Canis 幼犬牛肉配苹果，牛肉 47%（牛心 25%、牛肺 12%、牛肝 6%、牛肌肉 4%）、肉汤 16%、西葫芦 12%、胡萝卜 9%、小米 6%、苹果 4%、菜籽油 2%、矿物质 1%*、南瓜籽粉*、牡蛎壳*、越橘、啤酒酵母*、罗勒*、欧芹*、玫瑰果皮*、二氧化硅*、安第斯盐*、矿物黏土*、螺旋藻*（带 * 为干燥原料） 200g/罐，幼犬、牛肉苹果、德国制造。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Terra Canis（德国）；德文原名：Rind mit Apfel, Karotte und Hagebutte – Welpe；英文全名：Beef with apple, carrot and rose hip – Puppy；产品定位：全价湿粮（Complete food for dogs），兽医参与研制的幼犬菜单；适用对象：幼犬与青年犬，约 1 岁以下；官网另给出妊娠期与哺乳期母犬喂食量；净含量：200g（同配方另有 400g、800g 及 6 罐/12 罐套装）；官网货号：120051（200g）；400g 为 140051，800g 为 180051；肉类占比：牛肉 47%（牛心 25%、牛肺 12%、牛肝 6%、牛肌肉 4%）" },
        { label: "配料", text: "牛肉 47%（牛心 25%、牛肺 12%、牛肝 6%、牛肌肉 4%）、肉汤 16%、西葫芦 12%、胡萝卜 9%、小米 6%、苹果 4%、菜籽油 2%、矿物质 1%*、南瓜籽粉*、牡蛎壳*、越橘、啤酒酵母*、罗勒*、欧芹*、玫瑰果皮*、二氧化硅*、安第斯盐*、矿物黏土*、螺旋藻*（带 * 为干燥原料）" },
        { label: "包装规格", text: "200g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "表中为每日喂食总量（克），200g 罐可按每日总量换算成罐数。" },
      ],
    },
    skus: [
      {
        id: "terra-canis-puppy-beef-apple",
        name: "幼犬牛肉配苹果 200g/罐",
        subtitle: "#571C37 · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "200g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail01, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail02, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail03, WANGKA_BATCH3_ASSETS["wangka-terra-canis-puppy-beef-apple"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-pets-truly-wipes",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "宠物护理",
    card: {
      badge: "80 抽",
      title: "Pets Truly 有机竹纤维宠物湿巾",
      subtitle: "Bamboo Wipes · 80抽/包",
      highlights: ["有机竹纤维", "低敏", "80 抽"],
      image: WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].card,
      theme: { accent: "#5f6f6a", background: "#f3f6f4" },
    },
    detail: {
      title: "Pets Truly 有机竹纤维宠物湿巾",
      subtitle: "80抽/包 · 2026 新包装（New & Improved）",
      tags: ["有机竹纤维", "低敏", "80 抽"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail01, WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail02, WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail03, WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Pets Truly 有机竹纤维宠物湿巾，去离子水（Type 2）、泛醇（维生素 B5）、椰油基葡糖苷、碳酸氢钠、甘油（100% 植物来源）、橄榄苦苷（油橄榄果提取物） 80抽/包，有机竹纤维、低敏、80 抽。",
      usage: "按实物包装说明使用。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌背景：Pets Truly 是新加坡纳米科技公司，官网自述专注医疗级宠物护理产品，核心为 CSEW™ 胶体银电解水技术；产品定位：官网称其为 all-in-one body, eye and oral wipes，即身体、眼部与口腔通用的日常湿巾；官网信息图另称可用于耳部；配方体系：官网称为 NATUEREALSHIELD™，只用椰子来源与植物来源成分，兼顾清洁、保湿与皮肤保护；核心成分：去离子水（Type 2）、泛醇（维生素 B5）、椰油基葡糖苷、碳酸氢钠、植物来源甘油、橄榄苦苷；明确不含：对羟基苯甲酸酯、苯氧乙醇、硫酸盐、邻苯二甲酸盐、氯、羊毛脂、酒精、色素；另拒绝氯苯甘醚、苯扎氯铵、聚氨丙基双胍、脱氢乙酸、EDTA 及其盐类、二甲硅油；肤质与安全性：pH 平衡，适合所有肤质，官网称有助于缓解过敏、减少皮肤刺激，并对舔舐安全；使用部位：身体、眼部、口腔、耳部；官网产品指南另用于伤口、猫下巴、皮疹与热点的前置清洁；适用年龄：幼犬与幼猫可用，包装正面标注 Safe for Use on Puppies & Kittens" },
        { label: "配料", text: "去离子水（Type 2）、泛醇（维生素 B5）、椰油基葡糖苷、碳酸氢钠、甘油（100% 植物来源）、橄榄苦苷（油橄榄果提取物）" },
        { label: "包装规格", text: "80抽/包，按1包为一个售卖单位。" },
        { label: "保存与喂食", text: "日常清洁：擦拭身体、眼部、口腔与耳部；官网称其为 all-in-one body, eye and oral wipes，信息图另标注耳部可用。" },
      ],
    },
    skus: [
      {
        id: "pets-truly-wipes",
        name: "有机竹纤维宠物湿巾 80抽/包",
        subtitle: "#98F0D0 · 1包装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "包",
        netContentText: "80抽/包",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail01, WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail02, WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail03, WANGKA_BATCH3_ASSETS["wangka-pets-truly-wipes"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-strayz-salmon-potato",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食罐",
    card: {
      badge: "有机主食",
      title: "STRAYZ 三文鱼配土豆与莓果",
      subtitle: "Du fütterst. Du hilfst. · 400 g/罐",
      highlights: ["有机 BIO", "单一蛋白", "巴伐利亚制造"],
      image: WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].card,
      theme: { accent: "#5a8a5a", background: "#f0f7ef" },
    },
    detail: {
      title: "STRAYZ 三文鱼配土豆与莓果",
      subtitle: "400 g/罐 · BIO 有机系列 · 400 g 单罐",
      tags: ["有机 BIO", "单一蛋白", "巴伐利亚制造"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail01, WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail02, WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail03, WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "STRAYZ 三文鱼配土豆与莓果，50% 三文鱼*、34.5% 煮制原汤*、10% 土豆*、2% 菠菜*、2% 莓果*（红醋栗、黑醋栗、蓝莓、黑莓、覆盆子）、0.55% 矿物质、0.5% 大麻籽油*、0.45% 啤酒酵母。 400 g/罐，有机 BIO、单一蛋白、巴伐利亚制造。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：犬用有机湿粮（主食罐）；配方口味：三文鱼配土豆、菠菜与莓果；动物蛋白：单一蛋白，仅含三文鱼；净含量：400 g/罐；质地：粗粒肉泥（Grobes Paté）；有机认证：欧盟有机标志，官网产品图标注 DE-ÖKO-006；制造地：德国巴伐利亚；三文鱼产地：挪威" },
        { label: "配料", text: "50% 三文鱼*、34.5% 煮制原汤*、10% 土豆*、2% 菠菜*、2% 莓果*（红醋栗、黑醋栗、蓝莓、黑莓、覆盆子）、0.55% 矿物质、0.5% 大麻籽油*、0.45% 啤酒酵母。" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "每只犬的能量与营养需求不同，应按个体状况调整喂食量。" },
      ],
    },
    skus: [
      {
        id: "strayz-salmon-potato",
        name: "三文鱼配土豆与莓果 400 g/罐",
        subtitle: "Du fütterst. Du hilfst. · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail01, WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail02, WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail03, WANGKA_BATCH3_ASSETS["wangka-strayz-salmon-potato"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-deserve-crocodile",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食包",
    card: {
      badge: "单一原料",
      title: "Deserve 冻干鳄鱼肉",
      subtitle: "For Every Deserve Moment · 35g/包",
      highlights: ["100% 鳄鱼", "冻干", "犬猫零食"],
      image: WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].card,
      theme: { accent: "#4a7a3a", background: "#f1f7ec" },
    },
    detail: {
      title: "Deserve 冻干鳄鱼肉",
      subtitle: "35g/包 · 常规款 · 现行 35g 包装",
      tags: ["100% 鳄鱼", "冻干", "犬猫零食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail01, WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail02, WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail03, WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Deserve 冻干鳄鱼肉，100% 鳄鱼肉（里脊，tenderloin），不添加其他成分。 35g/包，100% 鳄鱼、冻干、犬猫零食。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：单一成分冻干零食（非全价主食）；适用对象：3 月龄以上或已断奶的犬与猫；主要原料：100% 鳄鱼肉（里脊，tenderloin）；净含量：35g/袋；包装：自立拉链袋，正面带透明视窗；工艺：冻干，官网称不经过加热；制造地：泰国龙仔厝府（Samut Sakhon），制造商 SIAM AGRI SUPPLY CO., LTD.；质地：冻干块状，轻脆，大小不完全均匀" },
        { label: "配料", text: "100% 鳄鱼肉（里脊，tenderloin），不添加其他成分。" },
        { label: "包装规格", text: "35g/包，按1包为一个售卖单位。" },
        { label: "保存与喂食", text: "适用 3 月龄以上或已断奶的犬猫。" },
      ],
    },
    skus: [
      {
        id: "deserve-crocodile",
        name: "冻干鳄鱼肉 35g/包",
        subtitle: "For Every Deserve Moment · 1包装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "包",
        netContentText: "35g/包",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail01, WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail02, WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail03, WANGKA_BATCH3_ASSETS["wangka-deserve-crocodile"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-muvore-shrimp",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食袋",
    card: {
      badge: "冻干零食",
      title: "MuVore 冻干带尾大虾",
      subtitle: "Freeze-Dried Treats · 50g/袋",
      highlights: ["带尾大虾", "冻干", "犬猫零食"],
      image: WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].card,
      theme: { accent: "#3a7aa8", background: "#eef6fb" },
    },
    detail: {
      title: "MuVore 冻干带尾大虾",
      subtitle: "50g/袋 · 常规款",
      tags: ["带尾大虾", "冻干", "犬猫零食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail01, WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail02, WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail03, WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "MuVore 冻干带尾大虾，100% 虾（带尾，进口原料，未使用 E451）。 50g/袋，带尾大虾、冻干、犬猫零食。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：单一成分冻干零食（非全价主食）；适用对象：3 月龄以上猫与犬；主要原料：100% 带尾虾（进口原料）；净含量：50g/袋；制造地：澳大利亚昆士兰（进口原料，澳洲冻干）；质地：整只带尾，轻脆；营养基准：保证分析值（As Fed，原样基础）" },
        { label: "配料", text: "100% 虾（带尾，进口原料，未使用 E451）。" },
        { label: "包装规格", text: "50g/袋，按1袋为一个售卖单位。" },
        { label: "保存与喂食", text: "适用 3 月龄以上的猫与犬；首次喂食建议少量试吃，观察是否有海鲜过敏反应。" },
      ],
    },
    skus: [
      {
        id: "muvore-shrimp",
        name: "冻干带尾大虾 50g/袋",
        subtitle: "Freeze-Dried Treats · 1袋装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "袋",
        netContentText: "50g/袋",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail01, WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail02, WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail03, WANGKA_BATCH3_ASSETS["wangka-muvore-shrimp"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-muvore-quail-neck",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食袋",
    card: {
      badge: "冻干零食",
      title: "MuVore 冻干鹌鹑脖",
      subtitle: "Freeze-Dried Treats · 60g/袋",
      highlights: ["鹌鹑脖", "冻干", "犬猫零食"],
      image: WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].card,
      theme: { accent: "#3a7aa8", background: "#eef6fb" },
    },
    detail: {
      title: "MuVore 冻干鹌鹑脖",
      subtitle: "60g/袋 · 常规款",
      tags: ["鹌鹑脖", "冻干", "犬猫零食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail01, WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail02, WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail03, WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "MuVore 冻干鹌鹑脖，100% 澳洲鹌鹑脖。 60g/袋，鹌鹑脖、冻干、犬猫零食。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：单一原料冻干零食（非全价主食）；适用对象：3 月龄以上的猫与犬；主要原料：100% 澳洲鹌鹑脖；净含量：60g/袋（约 30 根）；产地/制造地：澳大利亚（Safe Food Queensland 认证工厂冻干；包装标注 Made in Australia from 100% Australian ingredients）；工艺：温和冻干，保留天然营养、口感与香气；质地：轻、脆、带天然骨，可掰断；包装结构：外层避光自立袋 + 内层 BPA-free 真空袋" },
        { label: "配料", text: "100% 澳洲鹌鹑脖。" },
        { label: "包装规格", text: "60g/袋，按1袋为一个售卖单位。" },
        { label: "保存与喂食", text: "适用 3 月龄以上的猫与犬；首次喂食建议少量试吃，观察是否有禽类过敏反应。" },
      ],
    },
    skus: [
      {
        id: "muvore-quail-neck",
        name: "冻干鹌鹑脖 60g/袋",
        subtitle: "Freeze-Dried Treats · 1袋装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "袋",
        netContentText: "60g/袋",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail01, WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail02, WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail03, WANGKA_BATCH3_ASSETS["wangka-muvore-quail-neck"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-muvore-crocodile",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬猫零食袋",
    card: {
      badge: "冻干零食",
      title: "MuVore 冻干鳄鱼肉",
      subtitle: "Nom Nom the Wild! · 50g/袋",
      highlights: ["鳄鱼肉", "冻干", "犬猫零食"],
      image: WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].card,
      theme: { accent: "#3a7aa8", background: "#eef6fb" },
    },
    detail: {
      title: "MuVore 冻干鳄鱼肉",
      subtitle: "50g/袋 · 常规款 · 现行 50g 插画包装（插画署名 @GUNNA.SUNDAE）",
      tags: ["鳄鱼肉", "冻干", "犬猫零食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail01, WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail02, WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail03, WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "MuVore 冻干鳄鱼肉，100% 澳洲鳄鱼肉，单一成分，制作时去除几乎全部可见脂肪。 50g/袋，鳄鱼肉、冻干、犬猫零食。",
      usage: "供犬猫食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：单一成分冻干零食（非全价主食）；适用对象：3 月龄以上的猫与犬；主要原料：100% 澳洲鳄鱼肉；净含量：50g/袋（官网单价 A$21.00/50g）；包装：避光自立拉链袋，带挂孔；内为 BPA-free 真空密封袋，配 100cc 脱氧剂与食品级干燥剂；工艺：先按规定进行受控热处理以达到微生物指标，再冻干；成品呈鳄鱼肉特有的金黄至浅黄色；原料产地：澳洲鳄鱼，来自昆士兰持牌鳄鱼肉加工商，符合 AS 4467:1998 鳄鱼肉卫生生产标准；制造地：澳大利亚昆士兰（Safe Food QLD 认证冻干工厂），包装印 Australian Made 标志" },
        { label: "配料", text: "100% 澳洲鳄鱼肉，单一成分，制作时去除几乎全部可见脂肪。" },
        { label: "包装规格", text: "50g/袋，按1袋为一个售卖单位。" },
        { label: "保存与喂食", text: "适用 3 月龄以上的猫与犬；首次喂食建议少量试吃，观察是否有肉类过敏反应。" },
      ],
    },
    skus: [
      {
        id: "muvore-crocodile",
        name: "冻干鳄鱼肉 50g/袋",
        subtitle: "Nom Nom the Wild! · 1袋装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "袋",
        netContentText: "50g/袋",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail01, WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail02, WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail03, WANGKA_BATCH3_ASSETS["wangka-muvore-crocodile"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-herzenshund-winter-zauber",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "犬辅食罐",
    card: {
      badge: "冬季限定",
      title: "HerzensHund 冬季魔法鹅肉菜单",
      subtitle: "ehrlich · schmackhaft · einzigartig · 400 g/罐",
      highlights: ["有机鹅肉", "烤苹果", "冬季限定"],
      image: WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].card,
      theme: { accent: "#a83a4a", background: "#faf0f2" },
    },
    detail: {
      title: "HerzensHund 冬季魔法鹅肉菜单",
      subtitle: "400 g/罐 · 冬季/圣诞季节款 · Winterzauber 系列 · 400 g 单罐",
      tags: ["有机鹅肉", "烤苹果", "冬季限定"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail01, WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail02, WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail03, WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "HerzensHund 冬季魔法鹅肉菜单，有机鹅肉 60%（其中 80% 胸肉、5% 心脏、5% 颈部、5% 胴体、5% 肝脏），有机南瓜 20%，有机红薯 10%，有机苹果 5%，有机红甜菜 3%，有机亚麻籽油 2%。 400 g/罐，有机鹅肉、烤苹果、冬季限定。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "食品类型：犬用补充性湿粮（Ergänzungsfuttermittel），非全价主食；适用对象：成年犬（官网标注 für erwachsene Hunde）；配方口味：有机鹅肉配有机烤苹果、南瓜、红薯与红甜菜；季节定位：冬季与圣诞季节菜单（官网称 für die kalte Jahreszeit，包装称 Bio-Weihnachtsmenü）；动物蛋白：单一动物蛋白，仅含有机鹅肉；净含量：400 g/罐；另有 12×400 g 箱装；质地：湿润细碎肉泥（官网称 fein zerkleinert）；有机认证：欧盟有机认证，官方目录标注 DE-ÖKO-006" },
        { label: "配料", text: "有机鹅肉 60%（其中 80% 胸肉、5% 心脏、5% 颈部、5% 胴体、5% 肝脏），有机南瓜 20%，有机红薯 10%，有机苹果 5%，有机红甜菜 3%，有机亚麻籽油 2%。" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "表中数值按官网计算器公式与 129.9 kcal/100 g 换算并四舍五入，是成年犬最低维持需求参考，不是官网固定喂食表。" },
      ],
    },
    skus: [
      {
        id: "herzenshund-winter-zauber",
        name: "冬季魔法鹅肉菜单 400 g/罐",
        subtitle: "ehrlich · schmackhaft · einzigartig · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail01, WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail02, WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail03, WANGKA_BATCH3_ASSETS["wangka-herzenshund-winter-zauber"].detail04],
      },
    ],
    orderPolicy: domesticOrderPolicy,
  },
  {
    key: "wangka-cookas-real-venison",
    status: "on_sale",
    brand: "旺咔",
    checkoutGroupKey: "wangka-limited",
    category: "成犬主食罐",
    card: {
      badge: "成犬主食",
      title: "Cooka's Cookies 鹿肉配欧防风与苹果",
      subtitle: "Cooka's · 400 g/罐",
      highlights: ["鹿肉", "欧防风", "成犬主食"],
      image: WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].card,
      theme: { accent: "#6a7a3a", background: "#f5f6ec" },
    },
    detail: {
      title: "Cooka's Cookies 鹿肉配欧防风与苹果",
      subtitle: "400 g/罐 · Real Food 系列 · 400 g 单罐",
      tags: ["鹿肉", "欧防风", "成犬主食"],
      skuSelectionLabel: "规格",
      heroImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].hero],
      detailImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail01, WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail02, WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail03, WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail04],
      detailImagesCaption: "页面图文用于商品介绍，实际商品信息及包装以到货实物标签为准。",
      productImage: WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].hero,
      sourceNote: "商品名称、配方比例、规格及适用阶段依据官网资料与实物标签整理，实际信息以实物标签为准。",
      description: "Cooka's Cookies 鹿肉配欧防风与苹果，鹿肉 92% 400 g/罐，鹿肉、欧防风、成犬主食。",
      usage: "供犬食用，喂食量、喂食方法及保存方式请遵循实物包装说明。",
      logistics: [
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "适用与配方", text: "品牌：Cooka's Cookies（葡萄牙辛特拉）；英文全名：Real Venison, Parsnip & Apples；中文名：鹿肉配欧防风与苹果；产品定位：犬用全价湿粮主食（官网多语标签标注 Complete Meals for Dogs）；适用对象：犬（官网未细分幼犬、成犬或老年犬）；净含量：400 g/罐；包装：马口铁罐头；官网可选 1 罐、6 罐、12 罐；配料：鹿肉 92%（其中 50% 肌肉肉、50% 肝脏/肾脏/肺）、欧防风 3%、土豆 3%、苹果 2%" },
        { label: "配料", text: "鹿肉 92%" },
        { label: "包装规格", text: "400 g/罐，按1罐为一个售卖单位。" },
        { label: "保存与喂食", text: "以上为官网列出的每日喂食量，官网未注明是否需按活动量或体况调整。" },
      ],
    },
    skus: [
      {
        id: "cookas-real-venison",
        name: "鹿肉配欧防风与苹果 400 g/罐",
        subtitle: "Cooka's · 1罐装",
        priceCny: 45,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "罐",
        netContentText: "400 g/罐",
        maxPurchaseQty: 10,
        active: true,
        image: WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].official,
        heroImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].hero],
        detailImages: [WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail01, WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail02, WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail03, WANGKA_BATCH3_ASSETS["wangka-cookas-real-venison"].detail04],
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

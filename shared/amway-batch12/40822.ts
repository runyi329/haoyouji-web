import type { AmwayProduct } from '../amway-products';
import { AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE } from './shared';

const AMWAY_40822_ASSET_BASE =
  'https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40822';

export const amwayProduct40822: AmwayProduct = {
  key: 'amway-product-40822',
  skuCode: '40822',
  status: 'preview',
  brand: '雅姿',
  brandEn: 'ARTISTRY',
  category: '唇妆',
  name: '雅姿臻萃炫色唇膏玫瑰色(缎光)',
  shortName: '臻萃炫色唇膏·玫瑰色',
  subtitle: '玫瑰色缎光，温柔盛放',
  description:
    'SKU 40822 为雅姿臻萃炫色唇膏玫瑰色(缎光)，净含量 3.8g。官方色号图标注为“玫瑰色·温柔盛放”，详情页展示缎光质地及水感亮泽妆效。具体使用方法、储存条件与完整成分以包装标示或官方说明为准。',
  priceCny: 210,
  officialPriceCny: 210,
  salesText: '已售 994',
  collectionCount: 1400,
  badges: ['40822 玫瑰色', '缎光质地', '净含量 3.8g'],
  galleryMode: 'poster',
  theme: {
    forest: '#7C2940',
    forestDeep: '#4F1726',
    green: '#C95B76',
    greenSoft: '#F8E8EC',
    heroBg: '#FFF7F8',
  },
  galleryImages: Array.from(
    { length: 11 },
    (_, index) => `${AMWAY_40822_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_40822_ASSET_BASE}/detail-${String(index + 1).padStart(2, '0')}.webp`
  ),
  cardImage: `${AMWAY_40822_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40822_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: 'ROSE SATIN',
    title: '玫瑰色缎光，温柔盛放',
    description:
      '本 SKU 对应官方色号 40822 玫瑰色。产品名称、色号图与详情页均指向缎光妆效；色彩观感请以实物及个人唇色为准。',
  },
  highlights: [
    {
      icon: 'sparkles',
      title: '玫瑰色 40822',
      description: '官方色号图标注“玫瑰色·温柔盛放”，本模块仅对应该色号。',
    },
    {
      icon: 'droplets',
      title: '缎光质地',
      description: '官方名称及详情页标示为缎光质地，并展示水感亮泽妆效。',
    },
    {
      icon: 'package',
      title: '3.8g 小方管',
      description: '官方规格标示净含量 3.8g；详情页展示雅姿小方管包装。',
    },
  ],
  story: {
    kicker: 'OFFICIAL SHADE NOTE',
    title: '玫瑰色，缎光质地',
    description:
      '官方详情页将 40822 标示为玫瑰色，并以“温柔盛放”作为色号说明；该页同时呈现缎光质地与水感亮泽的视觉资料。',
    note:
      '本条目只对应 SKU 40822 雅姿臻萃炫色唇膏玫瑰色(缎光)，不将同系列正红色、酒红色、西柚色或蜜橘色的信息并入本 SKU。',
    captionLabel: '官方产品资料',
    captionNote: '以下图文整理自安利云购官方商品页，实际包装以到货实物为准。',
  },
  facts: {
    kicker: 'OFFICIAL PRODUCT DETAILS',
    title: '色号与规格',
    unit: '本 SKU',
    note:
      '信息整理自官方商品页与详情长图。色彩呈现会受屏幕、光线及个人唇色影响，实际以实物为准；未明确标示的使用、储存及注意事项以包装或官方说明为准。',
    items: [
      { label: '商品编号', value: '40822', note: '安利云购官方商品页' },
      { label: '色号', value: '玫瑰色', note: '官方名称标示' },
      { label: '色号说明', value: '温柔盛放', note: '官方详情图标注' },
      { label: '质地', value: '缎光', note: '官方名称及详情页标示' },
      { label: '净含量', value: '3.8g', note: '官方规格标示' },
      { label: '官方定价', value: '¥210', note: '采集日官方商品页价格' },
    ],
  },
  notice: {
    kicker: 'BEFORE YOU BUY',
    title: '购买须知',
    description:
      '本品为唇部彩妆。官方图文未提供可辨识的具体使用与储存步骤，请在使用前核对包装标示或官方说明。',
    usageTitle: '使用方法',
    storageTitle: '保存方法',
    warningTitle: '外用提示',
  },
  closing: {
    kicker: 'THE 40822 SHADE',
    title: '玫瑰色缎光，一支本 SKU',
    description:
      '选择 40822 时，请以“玫瑰色(缎光)”、净含量 3.8g 与商品编号核对；实际包装和色彩以到货实物为准。',
  },
  specs: [
    { label: '商品编号', value: '40822' },
    { label: '品牌', value: '雅姿 ARTISTRY' },
    { label: '产品名称', value: '雅姿臻萃炫色唇膏玫瑰色(缎光)' },
    { label: '官方一级分类', value: '时尚美妆' },
    { label: '官方二级分类', value: '唇妆' },
    { label: '产品类型', value: '唇膏（唇部彩妆）' },
    { label: '色号', value: '玫瑰色（40822）' },
    { label: '质地', value: '缎光' },
    { label: '色号说明', value: '温柔盛放（官方详情图标注）' },
    { label: '净含量', value: '3.8g' },
    { label: '使用方法', value: '官方图文未提供具体步骤；以包装标示或官方说明为准' },
    { label: '保存方法', value: '以包装标示或官方说明为准' },
    { label: '官方定价', value: '¥210' },
  ],
  usage:
    '官方 PDP 及详情长图未提供可辨识的具体使用步骤；请按包装标示或官方说明使用。仅限外用。',
  storage: '官方图文未提供明确储存条件；请以包装标示或官方说明为准。',
  warning:
    '仅限外用。对本品或其成分敏感者请谨慎使用；如有不适请停止使用。其他注意事项以包装标示或官方说明为准。',
  suitableFor: '偏好玫瑰色缎光唇妆的人群；购买前请以包装标示或官方说明核对适用信息。',
  notSuitableFor: '对本品或其成分敏感者不建议使用；其他不适用情况以包装标示或官方说明为准。',
  skus: [
    {
      id: 'amway-product-40822',
      name: '40822 玫瑰色(缎光)',
      subtitle: '净含量 3.8g',
      priceCny: 210,
      netContentText: '3.8g',
      unitLabel: '件',
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: '安利云购官方商品页',
    url: 'https://mall.amway.com.cn/productDetail?skuCode=40822',
    collectedAt: '2026-12-15',
    authorizationStatus: 'preview_only',
    authorizationNote: AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE,
  },
};

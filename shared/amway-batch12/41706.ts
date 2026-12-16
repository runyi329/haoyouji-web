import type { AmwayProduct } from '../amway-products';
import { AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE } from './shared';

const AMWAY_41706_ASSET_BASE =
  'https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41706';

export const amwayProduct41706: AmwayProduct = {
  key: 'amway-product-41706',
  skuCode: '41706',
  status: 'preview',
  brand: '雅姿',
  brandEn: 'ARTISTRY',
  category: '面部彩妆',
  name: '雅姿臻萃双色腮红（元气暖桃）',
  shortName: '腮红元气暖桃',
  subtitle: '深浅双色，元气暖桃',
  description:
    '雅姿臻萃双色腮红（元气暖桃）为膏霜与粉状双质地的双色腮红。官方详情页标示色号为 SPRING FLING；粉状腮红可沿颧骨至苹果肌晕染，腮红膏可用于颧骨点涂，亦标示为唇颊两用。净含量 9g（膏霜 5g + 粉状 4g）。',
  priceCny: 250,
  officialPriceCny: 250,
  salesText: '已售 235',
  collectionCount: 640,
  badges: ['双色双质地', '元气暖桃', '唇颊两用'],
  galleryMode: 'poster',
  theme: {
    forest: '#7A3948',
    forestDeep: '#4C2730',
    green: '#D9647A',
    greenSoft: '#F9E1E6',
    heroBg: '#FFF5F6',
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_41706_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 13 },
    (_, index) =>
      `${AMWAY_41706_ASSET_BASE}/detail-${String(index + 1).padStart(2, '0')}.webp`
  ),
  cardImage: `${AMWAY_41706_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41706_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: 'GO VIBRANT BLUSH',
    title: '双色搭配，元气暖桃',
    description:
      '一盘组合粉状腮红与腮红膏两种质地。官方图文建议可分别使用，也可按需叠加，实际妆效因肤色、用量和上妆手法而异。',
  },
  highlights: [
    {
      icon: 'sparkles',
      title: '双色双质地',
      description:
        '官方详情页标示为双重质地：粉状腮红与腮红膏可单色使用，亦可叠加呈现立体妆效。',
    },
    {
      icon: 'heart',
      title: '元气暖桃色号',
      description:
        '本SKU色号为 SPRING FLING 元气暖桃；一盘内为深浅双色组合，便于按个人偏好搭配。',
    },
    {
      icon: 'droplets',
      title: '唇颊两用',
      description:
        '官方详情页标示腮红膏可用于唇颊；粉状腮红可沿颧骨至苹果肌位置晕染。',
    },
  ],
  story: {
    kicker: 'COLOR ROUTINE',
    title: '由浅至深，按需叠加',
    description:
      '官方上妆示意中，粉状腮红用于沿颧骨到苹果肌晕染；腮红膏则以指腹在颧骨处小范围点涂、晕染。',
    note: '元气暖桃为本SKU对应色号。官方详情图将浅色腮红粉用于面中气色打底，深色腮红膏用于柔和轮廓；腮红膏也标示为唇颊两用。实际呈色和妆效因人而异。',
    captionLabel: '官方产品资料',
    captionNote: '以下图文整理自安利云购官方商品页，实际包装以到货实物为准。',
  },
  facts: {
    kicker: 'PRODUCT DETAILS',
    title: '色号与规格',
    unit: '官方资料',
    note: '信息整理自官方详情图和包装图。完整成分、储存条件及注意事项以实际包装标示或官方说明为准。',
    items: [
      {
        label: '色号',
        value: '元气暖桃',
        note: '官方英文标示为 SPRING FLING',
      },
      {
        label: '配色',
        value: '深浅双色',
        note: '详情页展示一盘双色组合',
      },
      {
        label: '净含量',
        value: '9g',
        note: '膏霜 5g + 粉状 4g',
      },
      {
        label: '双重质地',
        value: '粉状腮红 + 腮红膏',
        note: '官方详情页标示可单色使用或叠加',
      },
      {
        label: '颜料信息',
        value: '天然矿物颜料',
        note: '官方详情页标示',
      },
      {
        label: '配方提及',
        value: '维他命复配（E+B5）',
        note: '完整成分以包装标示为准',
      },
    ],
  },
  notice: {
    kicker: 'BEFORE YOU BUY',
    title: '购买须知',
    description: '使用方式、储存条件与注意事项，请以包装标示及官方说明为准。',
    usageTitle: '如何使用',
    storageTitle: '如何保存',
    warningTitle: '使用前请留意',
  },
  closing: {
    kicker: 'YOUR COLOR, YOUR WAY',
    title: '轻扫、点涂，叠出自己的气色',
    description:
      '从粉状腮红的轻扫到腮红膏的点涂，按个人习惯搭配使用。实际呈色因肤色、上妆工具和用量而异。',
  },
  specs: [
    { label: '商品编号', value: '41706' },
    { label: '品牌', value: '雅姿 ARTISTRY' },
    { label: '产品名称', value: '雅姿臻萃双色腮红（元气暖桃）' },
    { label: '官方一级分类', value: '时尚美妆' },
    { label: '官方二级分类', value: '面部彩妆' },
    { label: '色号', value: '元气暖桃（SPRING FLING）' },
    { label: '净含量', value: '9g（膏霜 5g + 粉状 4g）' },
    { label: '产品类型', value: '双色腮红（膏霜与粉状双质地）' },
    {
      label: '使用方法',
      value: '粉状腮红沿颧骨至苹果肌晕染；腮红膏以指腹于颧骨处小范围点涂并晕染',
    },
    { label: '产地', value: '韩国' },
    { label: '保存方法', value: '以包装标示或官方说明为准' },
    { label: '官方定价', value: '¥250' },
  ],
  usage:
    '使用粉状腮红时，蘸取腮红粉，沿着颧骨到苹果肌位置晕染；使用腮红膏时，以指腹蘸取，于颧骨处小范围点涂并晕染。可单色使用，亦可按需叠加。',
  storage: '储存条件请以包装标示或官方说明为准。',
  warning:
    '仅限外用。对本品任何成分过敏者请勿使用；如出现过敏或其他不适，请停止使用。避免接触眼睛，如不慎入眼，请用清水冲洗。请置于儿童不易触及处。',
  suitableFor:
    '希望使用元气暖桃色号，并按个人喜好以粉状腮红与腮红膏搭配完成面颊或唇部妆容的成年人。实际适配肤色和呈色请以试色与个人偏好为准。',
  notSuitableFor:
    '对本品任何成分过敏者；面部或唇部肌肤处于破损、红肿或明显不适状态者。完整成分及注意事项请以包装标示或官方说明为准。',
  skus: [
    {
      id: 'amway-product-41706-9g',
      name: '元气暖桃',
      subtitle: '膏霜 5g + 粉状 4g',
      priceCny: 250,
      netContentText: '9g（膏霜 5g + 粉状 4g）',
      unitLabel: '件',
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: '安利云购官方商品页',
    url: 'https://mall.amway.com.cn/productDetail?skuCode=41706',
    collectedAt: '2026-12-15',
    authorizationStatus: 'preview_only',
    authorizationNote: AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE,
  },
};

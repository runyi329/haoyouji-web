import type { AmwayProduct } from '../amway-products';
import { AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE } from './shared';

const AMWAY_42392_ASSET_BASE =
  'https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42392';

export const amwayProduct42392: AmwayProduct = {
  key: 'amway-product-42392',
  skuCode: '42392',
  status: 'preview',
  brand: '安利',
  brandEn: 'AMWAY',
  category: '其他',
  name: '美花花仔擦手巾盲盒（1个装）',
  shortName: '花仔擦手巾1',
  subtitle: '随机 1 个，拆开才知道的花仔擦手巾',
  description:
    '美花花仔擦手巾盲盒（1个装）为单只随机发货的擦手巾。官方详情页标示主要材质为珊瑚绒（聚酯纤维），产品配有挂绳；共 5 款花色，其中 4 款常规、1 款隐藏，款式不可指定。',
  priceCny: 22,
  officialPriceCny: 22,
  salesText: '已售 405',
  collectionCount: 21,
  badges: ['随机 1 个', '珊瑚绒（聚酯纤维）', '自带挂绳'],
  galleryMode: 'poster',
  theme: {
    forest: '#225a80',
    forestDeep: '#17425f',
    green: '#4aa9df',
    greenSoft: '#e5f6ff',
    heroBg: '#f1faff',
  },
  galleryImages: Array.from(
    { length: 7 },
    (_, index) => `${AMWAY_42392_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_42392_ASSET_BASE}/detail-${String(index + 1).padStart(2, '0')}.webp`
  ),
  cardImage: `${AMWAY_42392_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42392_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: 'HUAZAI HAND TOWEL',
    title: '随机拆开，一条花仔擦手巾',
    description:
      '本 SKU 为随机 1 个装。盲盒属性、主要材质、尺寸与清洁提示均以安利官方详情页公开信息整理。',
  },
  highlights: [
    {
      icon: 'package',
      title: '随机 1 个盲盒',
      description:
        '单只购买随机发货，不支持指定款式。官方公开 5 款花色，含 4 款常规与 1 款隐藏；不保证抽到任何特定款式。',
    },
    {
      icon: 'droplets',
      title: '珊瑚绒与挂绳设计',
      description:
        '主要材质为珊瑚绒（聚酯纤维）。官方图文展示精致刺绣与小挂绳，可在洗手台、厨房等场景悬挂使用。',
    },
    {
      icon: 'sparkles',
      title: '小巧擦手尺寸',
      description:
        '展开约 140×160 mm，折叠约 65×90 mm；随机 1 个装包装尺寸约 120×160×60 mm。',
    },
  ],
  story: {
    kicker: 'OFFICIAL PRODUCT STORY',
    title: '把擦手日常，做成一份随机小惊喜',
    description:
      '官方详情页以美花花仔主题展示擦手巾的不同花色、挂绳与居家悬挂场景。单只装为随机发货，拆封前无法指定款式。',
    note:
      '官方公开 5 款花色：4 款常规、1 款隐藏。常规款各抽取概率为 9/41，隐藏款抽取概率为 5/41；概率不代表每次购买均能获得特定款式。',
    captionLabel: '官方产品资料',
    captionNote: '以下图文整理自安利云购官方商品页，实际包装以到货实物为准。',
  },
  facts: {
    kicker: 'PRODUCT FACTS',
    title: '规格与盲盒信息',
    unit: '关键信息',
    note: '尺寸、材质与抽盒概率整理自官方详情长图；实际包装与产品信息以官方说明为准。',
    items: [
      { label: '销售规格', value: '随机 1 个', note: '本 SKU 为单只购买随机发货' },
      { label: '主要材质', value: '珊瑚绒（聚酯纤维）', note: '官方详情页标示' },
      { label: '展开尺寸', value: '约 140×160 mm', note: '以官方说明为准' },
      { label: '折叠尺寸', value: '约 65×90 mm', note: '以官方说明为准' },
      { label: '款式数量', value: '5 款', note: '4 款常规、1 款隐藏' },
      {
        label: '抽盒概率',
        value: '常规各 9/41；隐藏 5/41',
        note: '随机发货，不支持指定款式',
      },
    ],
  },
  notice: {
    kicker: 'BEFORE YOU BUY',
    title: '购买与养护须知',
    description:
      '请在下单前确认随机发货规则、清洗方式及儿童安全提示；盲盒款式和包装以实际收到的官方产品为准。',
    usageTitle: '怎么用',
    storageTitle: '怎么洗和保存',
    warningTitle: '谁要注意',
  },
  closing: {
    kicker: 'RANDOM ONE',
    title: '随机一份，不指定款式',
    description: '选择本 SKU 即代表接受随机发货；隐藏款仅为随机款式之一，不作获得承诺。',
  },
  specs: [
    { label: '商品编号', value: '42392' },
    { label: '品牌', value: '安利 AMWAY' },
    { label: '产品名称', value: '美花花仔擦手巾盲盒（1个装）' },
    { label: '销售规格', value: '随机 1 个；单只购买随机发货' },
    { label: '产品类型', value: '擦手巾盲盒' },
    { label: '主要材质', value: '珊瑚绒（聚酯纤维）' },
    { label: '展开尺寸', value: '约 140×160 mm' },
    { label: '折叠尺寸', value: '约 65×90 mm' },
    { label: '随机 1 个装包装尺寸', value: '约 120×160×60 mm' },
    { label: '款式与概率', value: '共 5 款；常规各 9/41，隐藏款 5/41' },
    { label: '随机规则', value: '不支持指定款式；不保证出现隐藏款或任何特定款式' },
    {
      label: '清洗建议',
      value: '建议使用中性洗涤剂，水温不高于 30°C，轻柔手洗或轻柔机洗，避免长时间浸泡和大力拧绞',
    },
    { label: '保存方法', value: '使用后及时挂起通风晾干，避免在潮湿密闭环境长期堆放' },
    { label: '官方定价', value: '¥22' },
  ],
  usage:
    '首次使用前，建议用清水漂洗一遍，晾干后再使用。日常可用于擦手；产品配有挂绳，使用后可悬挂晾干。',
  storage:
    '建议使用中性洗涤剂清洗，水温不高于 30°C；不要长时间浸泡，尽量轻柔手洗或轻柔机洗，避免大力拧绞。请勿使用漂白剂或含氯消毒液。使用后及时挂起通风晾干，保持干爽；避免在潮湿密闭环境长期堆放。若出现发硬、破损或霉斑，请及时更换。',
  warning:
    '本 SKU 单只购买为随机发货，不支持指定款式；共 5 款，不保证出现隐藏款或任何特定款式。产品内含小物件，请避免 3 岁以下婴幼儿接触，以免发生吞咽危险；未成年人购买需在监护人同意下进行，8 周岁及以上未成年人购买盲盒亦需取得相关监护人同意。',
  suitableFor:
    '需要日常擦手、希望通过挂绳悬挂收纳，并接受随机款式的用户。',
  notSuitableFor:
    '不适合需要指定花色、希望保证获得隐藏款或任一特定款式的用户；不建议让 3 岁以下婴幼儿接触。',
  skus: [
    {
      id: 'amway-product-42392',
      name: '美花花仔擦手巾盲盒（1个装）',
      subtitle: '随机 1 个，不支持指定款式',
      priceCny: 22,
      netContentText: '随机 1 个',
      unitLabel: '件',
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: '安利云购官方商品页',
    url: 'https://mall.amway.com.cn/productDetail?skuCode=42392',
    collectedAt: '2026-12-15',
    authorizationStatus: 'preview_only',
    authorizationNote: AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE,
  },
};

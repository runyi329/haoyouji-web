import type { AmwayProduct } from '../amway-products';
import { AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE } from './shared';

const AMWAY_41300_ASSET_BASE =
  'https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41300';

export const amwayProduct41300: AmwayProduct = {
  key: 'amway-product-41300',
  skuCode: '41300',
  status: 'preview',
  brand: '雅姿',
  brandEn: 'ARTISTRY',
  category: '底妆',
  name: '养肤精华粉底液SPF 粉贝色',
  shortName: '粉贝色粉底液',
  subtitle: '粉贝色 · SPF36 PA+++ · 30mL',
  description:
    '雅姿 ARTISTRY 养肤精华粉底液SPF 粉贝色，包装标示 SPF36 PA+++、净含量 30mL。官方色卡将粉贝色描述为“粉嫩通透”，适合冷皮偏白肤色；本页仅对应 SKU 41300，色泽与使用感以实际包装及个人情况为准。',
  priceCny: 490,
  officialPriceCny: 490,
  salesText: '已售 4,543',
  collectionCount: 742,
  badges: ['粉贝色', 'SPF36 PA+++', '30mL'],
  galleryMode: 'poster',
  theme: {
    forest: '#5E3A2A',
    forestDeep: '#392016',
    green: '#B66F4A',
    greenSoft: '#F7E5D6',
    heroBg: '#FFF7F1',
  },
  galleryImages: Array.from(
    { length: 10 },
    (_, index) => `${AMWAY_41300_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 15 },
    (_, index) =>
      `${AMWAY_41300_ASSET_BASE}/detail-${String(index + 1).padStart(2, '0')}.webp`
  ),
  cardImage: `${AMWAY_41300_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41300_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: 'OFFICIAL PRODUCT NOTES',
    title: '粉贝色的规格与上妆参考',
    description:
      '本页根据官方色卡、包装图与使用步骤整理，重点呈现色号、SPF/PA 标示、净含量及日常使用方法。',
  },
  highlights: [
    {
      icon: 'sparkles',
      title: '粉贝色',
      description:
        '官方色卡描述为“粉嫩通透”，适合冷皮偏白肤色。本 SKU 仅对应粉贝色，不含其他色号。',
    },
    {
      icon: 'shield',
      title: 'SPF36 PA+++ 标示',
      description:
        '产品包装正面及官方详情页均标示 SPF36 PA+++；具体使用与标示信息以实际包装为准。',
    },
    {
      icon: 'droplets',
      title: '官方四步上妆',
      description:
        '摇匀后按压取量，指腹由内向外推开，以美妆蛋或底妆工具轻拍，局部可少量补涂。',
    },
  ],
  story: {
    kicker: 'SHADE GUIDE',
    title: '粉贝色，冷皮偏白肤色可参考',
    description:
      '官方详情页的色号参考中，粉贝色与象牙色、暖白色并列；其中粉贝色标注为粉嫩通透，适合冷皮偏白肤色。',
    note:
      '本 SKU 为雅姿养肤精华粉底液（粉贝色），包装标示 SPF36 PA+++、净含量 30mL。选色及实际呈现会受个人肤色、上妆工具与环境影响，请以实际试用和包装标示为准。',
    captionLabel: '官方产品资料',
    captionNote: '以下图文整理自安利云购官方商品页，实际包装以到货实物为准。',
  },
  facts: {
    kicker: 'PRODUCT FACTS',
    title: '色号、规格与用法',
    unit: '官方标示',
    note:
      '信息整理自安利云购官方商品页、官方详情图与包装图；实际包装、批次与产品信息以实物标示为准。',
    items: [
      {
        label: '色号',
        value: '粉贝色',
        note: '官方描述：粉嫩通透，适合冷皮偏白肤色',
      },
      {
        label: 'SPF/PA 标示',
        value: 'SPF36 PA+++',
        note: '包装正面与官方详情页均有标示',
      },
      {
        label: '净含量',
        value: '30mL',
        note: '以包装标示为准',
      },
      {
        label: '产品类型',
        value: '粉底液',
        note: '包装名称为雅姿养肤精华粉底液',
      },
      {
        label: '上妆方法',
        value: '4 步',
        note: '摇匀、推开、轻拍、局部补涂',
      },
      {
        label: '官方计价单位',
        value: '件',
        note: '安利云购官方 PDP 标示',
      },
    ],
  },
  notice: {
    kicker: 'BEFORE YOU BUY',
    title: '购买与使用须知',
    description:
      '请在购买前确认本 SKU 的粉贝色、SPF/PA 标示和 30mL 规格；使用、保存与注意事项请以包装及官方说明为准。',
    usageTitle: '怎么用',
    storageTitle: '怎么存',
    warningTitle: '谁要注意',
  },
  closing: {
    kicker: 'SHADE FIRST',
    title: '先确认色号，再开始上妆。',
    description:
      '粉贝色对应冷皮偏白肤色的官方色卡参考。上妆前摇匀，按需少量叠加；实际呈现以个人肤色与包装标示为准。',
  },
  specs: [
    { label: '商品编号', value: '41300' },
    { label: '品牌', value: '雅姿 / ARTISTRY' },
    { label: '官方名称', value: '养肤精华粉底液SPF 粉贝色' },
    { label: '包装名称', value: '雅姿养肤精华粉底液（粉贝色）' },
    { label: '产品类型', value: '粉底液' },
    {
      label: '色号',
      value: '粉贝色（官方描述：粉嫩通透，适合冷皮偏白肤色）',
    },
    { label: 'SPF/PA 标示', value: 'SPF36 PA+++（以包装标示为准）' },
    { label: '净含量', value: '30mL' },
    { label: '官方分类', value: '美肤护理 · 底妆' },
    {
      label: '使用方法',
      value:
        '使用前摇匀，按压取适量于手背；用指腹蘸取涂抹上脸，由内向外轻柔推开，再以美妆蛋或底妆工具轻拍全脸；局部瑕疵处可少量补涂',
    },
    {
      label: '卸妆建议',
      value: '官方图文未提供专项卸妆步骤，请以包装标示或官方说明为准',
    },
    {
      label: '保存方法',
      value: '常温避光通风干燥处保存，避免冷冻、高温或阳光直射，不得靠近火源或暖气',
    },
    {
      label: '外用注意事项',
      value: '仅限外用；避免触及眼睛，如有不适请暂停使用；请置于儿童触及不到的地方',
    },
    { label: '官方定价', value: '¥490' },
  ],
  usage:
    '使用前请先摇匀。按压取适量粉底液于手背，以手指、海绵或粉底刷蘸取涂抹上脸；可先用指腹由内向外轻柔推开，再使用美妆蛋或底妆工具轻拍全脸，局部瑕疵处可少量补涂。',
  storage:
    '常温避光通风干燥处保存，避免冷冻、高温或阳光直射，不得靠近火源或暖气。生产批号、使用期限及其他贮存信息以包装标示为准。',
  warning:
    '仅限外用。避免触及眼睛；如有不适，请暂停使用。对本品任何成分过敏者不宜使用。请置于儿童触及不到的地方。',
  suitableFor:
    '官方色卡中适合冷皮偏白肤色、希望选择粉贝色粉底液的人群。实际色泽与适配度受个人肤色影响，建议以实际试用和包装标示为准。',
  notSuitableFor:
    '对本品任何成分过敏者不宜使用；肌肤有破损、红肿或使用后感到不适时，请停止使用并咨询专业人士。',
  skus: [
    {
      id: 'amway-product-41300-shell',
      name: '粉贝色 30mL',
      subtitle: 'SPF36 PA+++',
      priceCny: 490,
      netContentText: '30mL',
      unitLabel: '件',
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: '安利云购官方商品页',
    url: 'https://mall.amway.com.cn/productDetail?skuCode=41300',
    collectedAt: '2026-12-15',
    authorizationStatus: 'preview_only',
    authorizationNote: AMWAY_BATCH12_PREVIEW_AUTHORIZATION_NOTE,
  },
};

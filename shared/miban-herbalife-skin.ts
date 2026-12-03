/** Merchant-supplied HL/Skin product. Keep original posters and the primary PNG intact. */
import type { LimitedProduct } from "./miban-limited-products";
import { HERBALIFE_THEME } from "./herbalife-theme";

const assetBase = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/niacinamide-30ml/user-niacinamide-20261203";
const primaryImage = `${assetBase}/08-2e3229cc2aaf.png`;
const detailImages = [
  `${assetBase}/01-520f2ea1cd7a.jpg`,
  `${assetBase}/02-ea468ac52d44.jpg`,
  `${assetBase}/03-d2df81300ca3.jpg`,
  `${assetBase}/04-f39fb509e31f.jpg`,
  `${assetBase}/05-4af219dfe874.jpg`,
  `${assetBase}/06-7c0af754b324.jpg`,
  `${assetBase}/07-408b436e322b.jpg`,
];

const daycreamAssetBase = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/daycream-spf30-50ml/user-daycream-20261203";
const daycreamPrimaryImage = `${daycreamAssetBase}/08-dae16ee31b07.png`;
const daycreamDetailImages = [
  `${daycreamAssetBase}/01-159e966b1f5b.jpg`,
  `${daycreamAssetBase}/02-39c269a7ef4d.jpg`,
  `${daycreamAssetBase}/03-7ac4b1eb11d7.jpg`,
  `${daycreamAssetBase}/04-59d2c2720106.jpg`,
  `${daycreamAssetBase}/05-bdb960533dd6.jpg`,
  `${daycreamAssetBase}/06-cccea0bf98b5.jpg`,
  `${daycreamAssetBase}/07-ca00d78db75d.jpg`,
];

const cleanserAssetBase = "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/herbalife/v2/cleanser-147ml/user-cleanser-20261203";
const cleanserPrimaryImage = `${cleanserAssetBase}/08-f53d9b06bdf0.png`;
const cleanserDetailImages = [
  `${cleanserAssetBase}/01-c19efed09367.jpg`,
  `${cleanserAssetBase}/02-abd7a0c13890.jpg`,
  `${cleanserAssetBase}/03-38b1f71132b3.jpg`,
  `${cleanserAssetBase}/04-cce3bffc9283.jpg`,
  `${cleanserAssetBase}/05-7ba335c64f7f.jpg`,
  `${cleanserAssetBase}/06-18f859aaac39.jpg`,
  `${cleanserAssetBase}/07-88234a06e8ae.jpg`,
];

export const HERBALIFE_SKIN_PRODUCT_PRIORITY = [
  "herbalife-niacinamide-30ml",
  "herbalife-daycream-spf30-50ml",
  "herbalife-cleanser-147ml",
] as const;

/** Prioritize only products already visible; preserve every other product's order. */
export function prioritizeHerbalifeSkinProducts<T extends { key: string }>(products: T[]): T[] {
  const priority = new Map<string, number>(HERBALIFE_SKIN_PRODUCT_PRIORITY.map((key, index) => [key, index]));
  return [...products].sort((a, b) =>
    (priority.get(a.key) ?? priority.size) - (priority.get(b.key) ?? priority.size)
  );
}

export const mibanHerbalifeSkinProducts: LimitedProduct[] = [
  {
    key: "herbalife-niacinamide-30ml",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "智慧美肤",
    card: {
      badge: "提亮肤色 改善皮肤屏障",
      title: "康宝莱10%烟酰胺精华",
      subtitle: "30ml · HL/Skin · 海外购",
      highlights: ["提亮肤色", "改善皮肤屏障", "30ml"],
      image: primaryImage,
      theme: { accent: HERBALIFE_THEME.primary, background: HERBALIFE_THEME.surfaceMuted },
    },
    detail: {
      title: "康宝莱10%烟酰胺精华",
      subtitle: "30ml · HL/Skin 水光焕亮系列",
      tags: ["提亮肤色", "改善皮肤屏障", "海外购"],
      skuSelectionLabel: "规格",
      heroImages: [primaryImage],
      productImage: primaryImage,
      detailImages,
      detailImagesCaption: "以下图文由商家提供，实际商品信息以实物标签为准。",
      sourceNote: "商品名称、170元人民币售价和展示标签按商家提供资料设置；海外购商品，实际信息以实物标签为准。",
      description: "康宝莱10%烟酰胺精华，HL/Skin 水光焕亮系列，净含量30ml。含10%烟酰胺与维生素B5（泛醇），产品介绍、使用方法、标签及消费者告知见下方商家提供的完整原图。",
      usage: "洁面并拭干水分后，取几滴精华轻涂于面部与颈部，轻轻按压至吸收。建议每日使用一次，日间使用后请做好防晒。",
      warning: "仅供外用，避免直接接触眼睛；如不慎入眼，请立即用清水冲洗。初次使用可能会有轻微刺激感，建议从少量开始、逐步建立耐受；敏感肌建议先做小面积测试。请置于儿童无法接触处。",
      isOverseas: true,
      logistics: [
        { title: "商品信息", description: "首图与详情海报由商家提供，实际包装及商品信息以到货实物为准。" },
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "海外购提示", description: "请购买前阅读详情原图中的消费者告知书，商品标签及标准可能与境内商品不同。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "消费者告知", text: "本款为海外购商品，完整消费者告知书按商家提供原图保留在商品详情中，请下单前阅读。" },
        { label: "使用提示", text: "请按实物包装与随附说明使用，注意防晒及个人皮肤耐受情况。" },
      ],
    },
    skus: [
      {
        id: "niacinamide-30ml",
        name: "30ml/瓶",
        subtitle: "HL/Skin · 10%烟酰胺精华",
        priceCny: 170,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "瓶",
        netContentText: "30ml",
        maxPurchaseQty: 10,
        active: true,
        image: primaryImage,
        heroImages: [primaryImage],
        detailImages,
      },
    ],
    orderPolicy: {
      commissionEligible: false,
      allowAddressBook: true,
      allowFavorite: true,
      enableReview: false,
    },
  },
  {
    key: "herbalife-daycream-spf30-50ml",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "智慧美肤",
    card: {
      badge: "保湿+防晒 双效护肤",
      title: "康宝莱水润日间防护面霜SPF30",
      subtitle: "50ml · HL/Skin · 海外购",
      highlights: ["保湿", "SPF30 UVA/UVB广谱防晒", "50ml"],
      image: daycreamPrimaryImage,
      theme: { accent: HERBALIFE_THEME.primary, background: HERBALIFE_THEME.surfaceMuted },
    },
    detail: {
      title: "康宝莱水润日间防护面霜SPF30",
      subtitle: "50ml · HL/Skin 深润补水系列",
      tags: ["保湿", "SPF30 UVA/UVB广谱防晒", "海外购"],
      skuSelectionLabel: "规格",
      heroImages: [daycreamPrimaryImage],
      productImage: daycreamPrimaryImage,
      detailImages: daycreamDetailImages,
      detailImagesCaption: "以下图文由商家提供，实际商品信息以实物标签为准。",
      sourceNote: "商品名称、209元人民币售价和展示标签按商家提供资料设置；海外购商品，实际信息以实物标签为准。",
      description: "康宝莱水润日间防护面霜SPF30，HL/Skin 深润补水系列，净含量50ml。保湿与SPF30 UVA/UVB广谱防晒双效护肤，产品介绍、使用方法、标签及消费者告知见下方商家提供的完整原图。",
      usage: "每日早晨护肤最后一步，取适量均匀涂于清洁后的面部与颈部，轻轻按压至吸收。防晒请在出门前至少15分钟涂抹，每2小时补涂；出汗或游泳后及时补涂。",
      warning: "仅供外用，避免接触眼睛；如不慎入眼，请立即用清水冲洗。请置于儿童无法接触处。阳光过度暴晒会对健康造成严重伤害；长时间户外活动需足量补涂或使用更高防护产品。",
      isOverseas: true,
      logistics: [
        { title: "商品信息", description: "首图与详情海报由商家提供，实际包装及商品信息以到货实物为准。" },
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "海外购提示", description: "请购买前阅读详情原图中的消费者告知书，商品标签及标准可能与境内商品不同。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "消费者告知", text: "本款为海外购商品，完整消费者告知书按商家提供原图保留在商品详情中，请下单前阅读。" },
        { label: "使用提示", text: "请按实物包装与随附说明使用，防晒需在出门前至少15分钟涂抹，每2小时及出汗或游泳后及时补涂；长时间户外活动需足量补涂或使用更高防护产品。" },
      ],
    },
    skus: [
      {
        id: "daycream-spf30-50ml",
        name: "50ml/瓶",
        subtitle: "HL/Skin · 水润日间防护面霜SPF30",
        priceCny: 209,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "瓶",
        netContentText: "50ml",
        maxPurchaseQty: 10,
        active: true,
        image: daycreamPrimaryImage,
        heroImages: [daycreamPrimaryImage],
        detailImages: daycreamDetailImages,
      },
    ],
    orderPolicy: {
      commissionEligible: false,
      allowAddressBook: true,
      allowFavorite: true,
      enableReview: false,
    },
  },
  {
    key: "herbalife-cleanser-147ml",
    status: "on_sale",
    brand: "康宝莱",
    checkoutGroupKey: "herbalife-limited",
    category: "智慧美肤",
    card: {
      badge: "洗卸合一 水润不紧绷",
      title: "康宝莱焕肤凝胶洁面乳",
      subtitle: "147ml · HL/Skin · 海外购",
      highlights: ["洗卸合一", "水润不紧绷", "147ml"],
      image: cleanserPrimaryImage,
      theme: { accent: HERBALIFE_THEME.primary, background: HERBALIFE_THEME.surfaceMuted },
    },
    detail: {
      title: "康宝莱焕肤凝胶洁面乳",
      subtitle: "147ml · HL/Skin",
      tags: ["洗卸合一", "水润不紧绷", "海外购"],
      skuSelectionLabel: "规格",
      heroImages: [cleanserPrimaryImage],
      productImage: cleanserPrimaryImage,
      detailImages: cleanserDetailImages,
      detailImagesCaption: "以下图文由商家提供，实际商品信息以实物标签为准。",
      sourceNote: "商品名称、151元人民币售价和展示标签按商家提供资料设置；海外购商品，实际信息以实物标签为准。",
      description: "康宝莱焕肤凝胶洁面乳，HL/Skin，净含量147ml。洗卸合一，水润不紧绷，可清洁日常淡妆和防晒；浓妆建议先使用专门卸妆产品。产品介绍、使用方法、标签及消费者告知见下方商家提供的完整原图。",
      usage: "每日早晚，取适量于湿润掌心轻揉起泡，在面部打圈按摩，避开眼周，再用清水冲洗干净。可清洁日常淡妆和防晒；浓妆建议先使用专门卸妆产品。",
      warning: "仅供外用，请置于儿童无法接触处。避免直接接触眼睛；如不慎入眼，请立即用清水冲洗。",
      isOverseas: true,
      logistics: [
        { title: "商品信息", description: "首图与详情海报由商家提供，实际包装及商品信息以到货实物为准。" },
        { title: "订单处理", description: "付款后由工作人员核对订单并安排后续发货。" },
        { title: "海外购提示", description: "请购买前阅读详情原图中的消费者告知书，商品标签及标准可能与境内商品不同。" },
        { title: "售后咨询", description: "如有订单、物流或售后问题，请通过米伴订单页提交申请。" },
      ],
      notices: [
        { label: "消费者告知", text: "本款为海外购商品，完整消费者告知书按商家提供原图保留在商品详情中，请下单前阅读。" },
        { label: "使用提示", text: "请按实物包装与随附说明使用，避开眼周；可清洁日常淡妆和防晒，浓妆建议先使用专门卸妆产品。" },
      ],
    },
    skus: [
      {
        id: "cleanser-147ml",
        name: "147ml/瓶",
        subtitle: "HL/Skin · 焕肤凝胶洁面乳",
        priceCny: 151,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "瓶",
        netContentText: "147ml",
        maxPurchaseQty: 10,
        active: true,
        image: cleanserPrimaryImage,
        heroImages: [cleanserPrimaryImage],
        detailImages: cleanserDetailImages,
      },
    ],
    orderPolicy: {
      commissionEligible: false,
      allowAddressBook: true,
      allowFavorite: true,
      enableReview: false,
    },
  },
];

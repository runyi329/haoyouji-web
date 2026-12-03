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
];

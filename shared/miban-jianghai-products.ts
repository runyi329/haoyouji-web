import type { LimitedProduct } from "./miban-limited-products";

/**
 * 江海鲜选第一批：北海干贝瑶柱。
 *
 * 主归属是江海鲜选，附加归属广西精选；列表卡、购物车、库存与结算仍按主归属
 * jianghai 校验，广西精选只增加一个展示入口。
 */
export const JIANGHAI_GANBEI_COS_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-shebei/jianghai/ganbei/v1";

export const jianghaiGanbeiImage = (file: string) =>
  `${JIANGHAI_GANBEI_COS_BASE}/${file}`;

const domesticOrderPolicy: LimitedProduct["orderPolicy"] = {
  commissionEligible: false,
  allowAddressBook: true,
  allowFavorite: true,
  enableReview: false,
};

const ganbeiLogistics: LimitedProduct["detail"]["logistics"] = [
  {
    title: "产地与工艺",
    description:
      "广西北海北部湾海域，渔民自晒、淡干不糖干；野生或养殖以实际批次为准。",
  },
  {
    title: "规格与包装",
    description:
      "150g/份，大粒、中粒、小粒三档同价；包装以实际发货为准，规格以实际称重为准。",
  },
  {
    title: "发货与售后",
    description:
      "顺丰包邮，付款后按订单顺序发货；如有物流或售后问题，请通过米伴订单页提交申请。",
  },
];

const ganbeiNotices: LimitedProduct["detail"]["notices"] = [
  {
    label: "保存方式",
    text: "阴凉干燥处密封保存，开封后建议冷藏，避免受潮。",
  },
  {
    label: "泡发提示",
    text: "清水泡发约 2-4 小时，蒸制前可加姜片或少许料酒去腥。",
  },
  {
    label: "食用提示",
    text: "本品为食品，不作功效宣传；对海鲜过敏者请慎食。",
  },
  {
    label: "价格说明",
    text: "当前价格为演示价，正式售价以商品页和结算页为准。",
  },
];

const ganbeiSku = (
  id: string,
  name: string,
  featured = false,
): LimitedProduct["skus"][number] => ({
  id,
  name,
  subtitle: "150g/份 · 淡干",
  priceCny: 100,
  featured,
  quantityPerOrder: 1,
  unitLabel: "份",
  netContentText: "150g/份",
  maxPurchaseQty: 10,
  active: true,
  image: jianghaiGanbeiImage("list-card.jpg"),
  heroImages: [jianghaiGanbeiImage("hero-oldshop.jpg")],
});

export const mibanJianghaiProducts: LimitedProduct[] = [
  {
    key: "jianghai-ganbei-yaozhu",
    status: "on_sale",
    collectionSlug: "jianghai",
    collections: ["guangxi"],
    detailPath: "/miban-jianghai/ganbei.html",
    brand: "江海鲜选",
    checkoutGroupKey: "jianghai-ganbei",
    category: "海味干货",
    card: {
      badge: "北部湾",
      title: "干贝瑶柱",
      subtitle: "广西北海 · 大中小三档 · 150g/份",
      highlights: ["渔民自晒 · 淡干", "无污染水域", "手工挑选"],
      image: jianghaiGanbeiImage("list-card.jpg"),
      theme: { accent: "#9A6B2F", background: "#F3EBDD" },
    },
    detail: {
      title: "干贝瑶柱",
      subtitle: "广西北海北部湾 · 渔民自晒 · 大中小三档",
      tags: ["广西北海", "北部湾", "渔民自晒", "淡干不糖干"],
      skuSelectionLabel: "规格",
      heroImages: [jianghaiGanbeiImage("hero-oldshop.jpg")],
      heroAspect: "4/5",
      detailImage: jianghaiGanbeiImage("detail-01.jpg"),
      detailImages: [
        jianghaiGanbeiImage("detail-01.jpg"),
        jianghaiGanbeiImage("detail-02.jpg"),
        jianghaiGanbeiImage("detail-03.jpg"),
        jianghaiGanbeiImage("detail-04.jpg"),
        jianghaiGanbeiImage("detail-05.jpg"),
        jianghaiGanbeiImage("detail-06.jpg"),
        jianghaiGanbeiImage("detail-07.jpg"),
        jianghaiGanbeiImage("detail-08.jpg"),
      ],
      detailImagesCaption:
        "干贝瑶柱的挑选、营养、吃法与产地记录；图片为原料和吃法示意，包装以实际发货为准。",
      productImage: jianghaiGanbeiImage("list-card.jpg"),
      description:
        "广西北海北部湾的干贝瑶柱，渔民自晒、淡干不糖干。大中小三档同价，适合煲粥、蒸蛋、炖汤和做菜。",
      usage:
        "清水泡发约 2-4 小时，蒸制前可加姜片或少许料酒；泡发后的原汤可一起入粥入汤。",
      warning: "本品为食品，不作功效宣传；对海鲜过敏者请慎食。",
      isOverseas: false,
      logistics: ganbeiLogistics,
      notices: ganbeiNotices,
    },
    skus: [
      ganbeiSku("large-40-60", "大粒 40-60 头/斤", true),
      ganbeiSku("medium-80-120", "中粒 80-120 头/斤"),
      ganbeiSku("small-200-500", "小粒 200-500 头/斤"),
    ],
    orderPolicy: domesticOrderPolicy,
  },
];

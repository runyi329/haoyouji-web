import type { LimitedProduct } from "./miban-limited-products";
import { SPAIN_THEME } from "./miban-limited-brand-config";

const visual = (file: string) => `/miban-spain/ham/v1/${file}.webp`;

/** 旧款已退出前台售卖；原ID、价格、包装图仅为历史订单与售后识别保留。 */
export const mibanSpanishHamProduct: LimitedProduct = {
  key: "spain-iberian-ham",
  status: "off_sale",
  hiddenFromStorefront: true,
  brand: "西班牙",
  checkoutGroupKey: "spain-ham",
  category: "西班牙火腿",
  card: {
    badge: "西班牙火腿",
    title: "西班牙火腿",
    subtitle: "整只与切片单包 · 两种规格",
    highlights: ["整只现切 · 单包摆盘", "干腌熟成", "薄切品鉴"],
    image: visual("list"),
    theme: { accent: SPAIN_THEME.primary, background: SPAIN_THEME.surfaceMuted },
  },
  detail: {
    title: "西班牙火腿",
    subtitle: "从伊比利亚猪，到餐桌上的薄片",
    tags: ["西班牙原产", "整只与切片", "两种规格"],
    skuSelectionLabel: "规格",
    heroImages: [visual("sliced-hero"), visual("whole-hero")],
    productImage: visual("list"),
    sourceNote: "整只与切片为两种规格，按所选规格和数量下单。",
    detailImages: Array.from({ length: 9 }, (_, i) => visual(`story-${String(i + 1).padStart(2, "0")}`)),
    posterPresentation: {
      background: "#F4EAD8",
      connectorImage: visual("connector"),
    },
    logistics: [],
    notices: [],
  },
  skus: [
    {
      id: "spain-ham-sliced-single",
      name: "切片单包",
      subtitle: "轻松摆盘 · 单包享用",
      priceCny: 60,
      featured: true,
      quantityPerOrder: 1,
      unitLabel: "包",
      netContentText: "切片单包，净含量以实物包装为准",
      maxPurchaseQty: 10,
      active: false,
      image: visual("sliced-hero"),
      heroImages: [visual("sliced-hero")],
    },
    {
      id: "spain-ham-whole-leg",
      name: "整只火腿",
      subtitle: "现切分享 · 整只装",
      priceCny: 2400,
      quantityPerOrder: 1,
      unitLabel: "只",
      netContentText: "整只装，实际重量以实物标签为准",
      maxPurchaseQty: 10,
      active: false,
      image: visual("whole-hero"),
      heroImages: [visual("whole-hero")],
    },
  ],
  orderPolicy: {
    commissionEligible: false,
    allowAddressBook: true,
    allowFavorite: true,
    enableReview: false,
  },
};

type SpanishHamSource = {
  key: string;
  visualKey: "white" | "green" | "red" | "black" | "rodriguez";
  title: string;
  sourceUrl: string;
  priceCny: number;
  classification: string;
  bloodline: string;
  ageing: string;
  highlights: string[];
  description: string;
};

function createSpanishHamProduct(source: SpanishHamSource): LimitedProduct {
  const image = (file: string) => `/miban-spain/ham/v2/${source.visualKey}/${file}.webp`;
  const listImage = image("list-centered");
  const heroImages = [image("hero")];
  // hero即story-01；九张详情均为本款v2新图，v1仅保留装饰连接符。
  const detailImages = [
    ...heroImages,
    ...Array.from({ length: 8 }, (_, i) => image(`story-${String(i + 2).padStart(2, "0")}`)),
  ];
  return {
    key: source.key,
    // 五款已授权上架；库存沿用平台默认管理策略，不在目录设置数量。
    status: "on_sale",
    brand: "西班牙",
    checkoutGroupKey: "spain-ham",
    category: "西班牙火腿",
    card: {
      badge: "西班牙火腿",
      title: source.title,
      subtitle: source.classification,
      highlights: source.highlights,
      image: listImage,
      theme: { accent: SPAIN_THEME.primary, background: SPAIN_THEME.surfaceMuted },
    },
    detail: {
      title: source.title,
      subtitle: source.classification,
      tags: source.highlights,
      skuSelectionLabel: "规格",
      heroImages,
      productImage: listImage,
      detailImages,
      posterPresentation: {
        background: "#F4EAD8",
        connectorImage: visual("connector"),
      },
      factSheet: {
        title: "商品资料",
        items: [
          { label: "商品名称", value: source.title },
          { label: "官网来源", value: source.sourceUrl },
          { label: "官网标价", value: `${source.priceCny}元（人民币）` },
          { label: "官网分类", value: source.classification },
          { label: "血统", value: source.bloodline },
          { label: "熟成", value: source.ageing },
          { label: "重量", value: "实际重量以商品标签为准" },
        ],
      },
      description: source.description,
      sourceNote: `商品资料依据CACHARES官网对应商品页整理：${source.sourceUrl}。熟成与分类采用本款官网标注；页面场景为设计展示，实际包装与信息以商品标签为准。`,
      logistics: [],
      notices: [
        {
          label: "价格说明",
          text: "人民币展示价采用官网标价，USDT展示价按平台实时汇率换算，最终扣款以有效支付报价为准。",
        },
        {
          label: "展示与规格",
          text: "当前为商品资料预览，以整只实物形式展示；正式开启购买前须确认售卖单位与净重，实际重量以商品标签为准。",
        },
        {
          label: "商品标签",
          text: "配料、食用和保存方法以实物商品标签及随附说明为准。",
        },
      ],
    },
    skus: [
      {
        id: `${source.key}-whole`,
        name: source.title,
        subtitle: "整只展示 · 实际重量以商品标签为准",
        priceCny: source.priceCny,
        featured: true,
        quantityPerOrder: 1,
        unitLabel: "只",
        netContentText: "实际重量以商品标签为准",
        // 沿用目录数量上限，不表示库存，也不确认官网价格的售卖单位。
        maxPurchaseQty: 10,
        active: true,
        image: listImage,
        heroImages,
        detailImages,
      },
    ],
    orderPolicy: {
      commissionEligible: false,
      allowAddressBook: true,
      allowFavorite: true,
      enableReview: false,
    },
  };
}

/** 五款独立官网商品：价格存CNY，款式差异不映射成旧商品的包装规格。 */
export const mibanSpanishHamProducts: LimitedProduct[] = [
  createSpanishHamProduct({
    key: "spain-ham-clover-white",
    visualKey: "white",
    title: "四叶草火腿白标",
    sourceUrl: "http://cachares.com/id-123.html?t=zh-cn",
    priceCny: 3000,
    classification: "Cebo Ibérico（白标）",
    bloodline: "50%血统伊比利亚黑猪（官网标注）",
    ageing: "36个月（官网标注）",
    highlights: ["Cebo Ibérico", "50%血统", "官网标注36个月"],
    description: "四叶草火腿白标，官网标注Cebo Ibérico、50%血统伊比利亚黑猪，熟成36个月。实际重量以商品标签为准。",
  }),
  createSpanishHamProduct({
    key: "spain-ham-clover-green",
    visualKey: "green",
    title: "四叶草火腿绿标",
    sourceUrl: "http://cachares.com/id-126.html?t=zh-cn",
    priceCny: 3500,
    classification: "Campo Ibérico（绿标）",
    bloodline: "50%血统伊比利亚黑猪（官网标注）",
    ageing: "42个月（官网标注）",
    highlights: ["Campo Ibérico", "50%血统", "官网标注42个月"],
    description: "四叶草火腿绿标，官网标注Campo Ibérico、50%血统伊比利亚黑猪，熟成42个月。实际重量以商品标签为准。",
  }),
  createSpanishHamProduct({
    key: "spain-ham-clover-red",
    visualKey: "red",
    title: "四叶草火腿红标",
    sourceUrl: "http://cachares.com/id-125.html?t=zh-cn",
    priceCny: 4300,
    classification: "Bellota Ibérico（红标）",
    bloodline: "50%血统伊比利亚黑猪（官网标注）",
    ageing: "60个月（官网本款参数标注）",
    highlights: ["Bellota Ibérico", "50%血统", "官网标注60个月"],
    description: "四叶草火腿红标，官网标注Bellota Ibérico、50%血统伊比利亚黑猪，本款熟成参数为60个月。实际重量以商品标签为准。",
  }),
  createSpanishHamProduct({
    key: "spain-ham-clover-black",
    visualKey: "black",
    title: "四叶草火腿黑标",
    sourceUrl: "http://cachares.com/id-124.html?t=zh-cn",
    priceCny: 4800,
    classification: "Bellota 100% Ibérico（黑标）",
    bloodline: "100%血统伊比利亚黑猪（官网标注）",
    ageing: "60个月（官网本款参数标注）",
    highlights: ["Bellota 100% Ibérico", "100%血统", "官网标注60个月"],
    description: "四叶草火腿黑标，官网标注Bellota 100% Ibérico、100%血统伊比利亚黑猪，本款熟成参数为60个月。实际重量以商品标签为准。",
  }),
  createSpanishHamProduct({
    key: "spain-ham-rodriguez",
    visualKey: "rodriguez",
    title: "罗德里格斯火腿",
    sourceUrl: "http://cachares.com/id-122.html?t=zh-cn",
    priceCny: 2800,
    classification: "Rodriguez（官网品牌标识）",
    bloodline: "官网未明确提供血统比例与饲养信息",
    ageing: "+24 MESES（官网海报标注）",
    highlights: ["Rodriguez", "官网标注+24 MESES", "重量以标签为准"],
    description: "罗德里格斯火腿，官网海报标注Rodriguez与+24 MESES；血统比例和饲养信息未明确提供。实际重量以商品标签为准。",
  }),
];

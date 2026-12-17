import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42172_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42172";

export const amwayProduct42172: AmwayProduct = {
  key: "amway-product-42172",
  skuCode: "42172",
  status: "preview",
  brand: "安利",
  brandEn: "AMWAY",
  category: "体重管理",
  name: "体重管理燃料包",
  shortName: "体重管理“燃料包”",
  subtitle: "软薄网格，随行收纳",
  description:
    "体重管理燃料包采用聚酯纤维面料与透视网格设计，尺寸 20.5 × 13cm，官方产品信息图标注颜色为橘色。包袋配有双层拉链与可拆卸背带，可随行收纳条包及日常小物；仅售卖包袋，不含图中食品等产品。",
  priceCny: 39,
  officialPriceCny: 39,
  salesText: "已售 19",
  collectionCount: 102,
  badges: ["材质软薄", "双层拉链", "透视网格"],
  galleryMode: "poster",
  theme: {
    forest: "#70442c",
    forestDeep: "#45291f",
    green: "#819741",
    greenSoft: "#edf1dc",
    heroBg: "#fff7ef",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_42172_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 8 },
    (_, index) =>
      `${AMWAY_42172_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42172_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_42172_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "PORTABLE STORAGE BAG",
    title: "软薄网格，随行收纳",
    description:
      "20.5 × 13cm 包袋，搭配双层拉链、透视网格与可拆卸背带，为条包等随身小物留一个收纳位置。",
  },
  highlights: [
    {
      icon: "package",
      title: "材质软薄，随行轻便",
      description:
        "官方产品信息图标注面料成分为聚酯纤维，主图标注材质软薄、随行轻便；净重以包装标示为准。",
    },
    {
      icon: "shield",
      title: "双层拉链，分类有序",
      description:
        "官方图片标注双层拉链结构，便于按收纳需要分类放置条包及随身小物。",
    },
    {
      icon: "heart",
      title: "透视网格与可拆背带",
      description:
        "透视网格设计便于查找条包；背带可拆卸，官方图片标注双手自由，携带方式可按需要调整。",
    },
  ],
  story: {
    kicker: "A POCKET FOR EVERYDAY",
    title: "把随身小物，放进一只包",
    description:
      "出门前把条包与日常小物收进网格包袋，拉上拉链；背带按需要装上或卸下，为随行收纳留一个位置。",
    note: "官方产品资料将其定位为体重管理随身收纳包，并标注小身材、大容量、随行无负担。本商品仅售卖包袋，不含图中食品及其他产品。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "PRODUCT INFORMATION",
    title: "产品信息与结构",
    unit: "包袋 1 件",
    note: "尺寸、颜色、面料与结构信息整理自官方产品信息图及主图；净重、完整随附配件和包装版本以包装标示为准。",
    items: [
      { label: "产品名称", value: "体重管理“燃料包”", note: "官方产品信息图标示名称" },
      { label: "产品尺寸", value: "20.5 × 13cm", note: "官方产品信息图" },
      { label: "产品颜色", value: "橘色", note: "官方产品信息图" },
      { label: "面料成分", value: "聚酯纤维", note: "官方产品信息图" },
      { label: "拉链结构", value: "双层拉链", note: "官方图片标注分类有序" },
      { label: "销售范围", value: "仅售卖包袋", note: "不含图中产品；净重与配件以包装标示为准" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "请先确认本商品仅售卖包袋；净重、完整配件及养护方式以包装标示为准。",
    usageTitle: "怎么使用",
    storageTitle: "怎么收纳",
    warningTitle: "购买注意",
  },
  closing: {
    kicker: "A SIMPLE EVERYDAY BAG",
    title: "轻便随行，收纳有序。",
    description: "将条包与日常小物放入网格包袋，按需要搭配可拆卸背带。",
  },
  specs: [
    { label: "商品编号", value: "42172" },
    { label: "品牌", value: "安利 AMWAY" },
    { label: "产品名称", value: "体重管理燃料包" },
    { label: "净含量", value: "1 件；净重以包装标示为准" },
    { label: "产品类型", value: "辅销产品 · 收纳包" },
    { label: "使用方法", value: "打开拉链，放入条包及随身小物；背带可按需要拆卸，具体使用以包装标示为准" },
    { label: "保存方法", value: "妥善收纳，保持干燥清洁；具体养护方式以包装标示为准" },
    { label: "官方定价", value: "¥39.00" },
    { label: "包装标示名称", value: "体重管理“燃料包”" },
    { label: "产品尺寸", value: "20.5 × 13cm" },
    { label: "产品颜色", value: "橘色" },
    { label: "面料成分", value: "聚酯纤维" },
    { label: "结构特点", value: "材质软薄、双层拉链、透视网格、背带可拆" },
    { label: "随附配件", value: "完整配件及背带安装方式以包装标示为准" },
    { label: "销售范围", value: "仅售卖包袋，不含图中食品及其他产品" },
  ],
  usage:
    "打开拉链，将条包及随身小物放入包袋。背带可按需要拆卸；具体使用与安装方式请以包装标示为准。",
  storage:
    "按包装标示妥善收纳，保持干燥清洁。具体清洁及养护方式以包装标示为准。",
  warning:
    "本商品仅售卖包袋，不含图中食品及其他产品。请按包装标示使用与养护；本商品并非食品，也不能代替任何食品或特殊食品。",
  suitableFor:
    "需要随行收纳条包及日常小物的场景；实际使用条件与适配物品以包装标示为准。",
  notSuitableFor:
    "儿童使用、背带安装与养护等特殊使用条件请以包装标示为准；未确认的携带方式请勿尝试。",
  skus: [
    {
      id: "amway-product-42172-bag-1",
      name: "体重管理“燃料包” · 1 件",
      subtitle: "橘色聚酯纤维 · 双层拉链 · 背带可拆",
      priceCny: 39,
      netContentText: "1 件（净重以包装标示为准）",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42172",
    collectedAt: "2026-12-17",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH15_PREVIEW_AUTHORIZATION_NOTE,
  },
};

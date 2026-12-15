import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41532_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41532";

export const amwayProduct41532: AmwayProduct = {
  key: "amway-product-41532",
  skuCode: "41532",
  status: "preview",
  brand: "纽崔莱",
  brandEn: "NUTRILITE",
  category: "其他",
  name: "纽崔莱小小未莱全能成长礼包",
  shortName: "小小未莱成长礼包",
  subtitle: "陪孩子把成长装进行囊",
  description:
    "把出行、运动与记录收进一套礼包：16 寸儿童拉杆行李箱配定制行李名牌，两用儿童跳绳自带屏显计数，卷式收纳身高尺可挂墙书写。四件装备围绕儿童日常设计，适合作为成长礼物，也适合亲子出行时一起用。",
  priceCny: 392,
  officialPriceCny: 392,
  salesText: "新品上架",
  collectionCount: 169,
  badges: ["16寸行李箱", "360°万向轮", "一绳两用"],
  galleryMode: "poster",
  theme: {
    forest: "#2f6b35",
    forestDeep: "#1e4623",
    green: "#7cb342",
    greenSoft: "#eaf4d8",
    heroBg: "#f6faee",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_41532_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 12 },
    (_, index) =>
      `${AMWAY_41532_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41532_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41532_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHAT'S IN THE BOX",
    title: "一套四件，陪孩子长大",
    description:
      "出门有行李箱和行李牌，在家有跳绳和身高尺；四件小装备，对应成长路上的不同场景。",
  },
  highlights: [
    {
      icon: "package",
      title: "一套四件，出行有伴",
      description:
        "16 寸儿童拉杆行李箱、两用儿童跳绳、卷式收纳身高尺与定制行李名牌，装进同一套礼包。",
    },
    {
      icon: "shield",
      title: "为孩子挑选的材质",
      description:
        "箱体采用 ABS/PC 材质，抗摔耐刮、防水易洁；官方资料显示，儿童行李箱经第三方检测，符合欧洲 3 岁以上儿童玩具安全标准。",
    },
    {
      icon: "sparkles",
      title: "把成长记下来",
      description:
        "身高尺布面可书写，附 1 个无痕粘钩，挂在平整墙面即可；跳绳支持有线与无绳两种模式，手柄自带屏显计数。",
    },
  ],
  story: {
    kicker: "GROW WITH JUNIOR",
    title: "拉着小箱子，去追一厘米",
    description:
      "孩子拉着印有瓢虫、蝴蝶与小鸟的行李箱走过草地，箱子里装着自己的小相机和绘本；回到家，身高尺贴在门边，跳绳挂在墙钩上。",
    note: "礼包把出行、运动与记录三件事放进一套装备：出门有 16 寸行李箱与行李牌，在家有跳绳和身高尺。刻度一格格往上，装备也跟着孩子用上几年。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "WHAT'S INSIDE",
    title: "礼包构成",
    unit: "1 套 4 件",
    note: "规格整理自官方产品信息表；尺寸与重量为官方标示，实际以包装及说明书为准。",
    items: [
      { label: "儿童拉杆行李箱", value: "16 寸", note: "23×32×47cm，自重约 3kg" },
      { label: "两用儿童跳绳", value: "有线 / 无绳", note: "手柄 14.5cm，自带屏显计数" },
      { label: "卷式收纳身高尺", value: "60–180cm", note: "1385×280mm，附无痕粘钩 1 个" },
      { label: "定制行李名牌", value: "113×113mm", note: "PVC 材质，可挂在行李箱上" },
      { label: "主要材质", value: "ABS/PC 箱体", note: "里料 100% 聚酯纤维；身高尺布面涤纶、边框松木" },
      { label: "质保期", value: "1 年", note: "行李箱、跳绳、身高尺、行李牌均适用" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description:
      "礼包含行李箱、跳绳、身高尺与行李牌，使用前请先阅读内含说明书；礼包同时参与官方加价购活动，规则与库存以安利云购页面为准。",
    usageTitle: "怎么用",
    storageTitle: "怎么收纳",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "GROW TOGETHER",
    title: "陪孩子，一程一程长大。",
    description:
      "从第一次自己拉箱子，到跳绳计数破百，再到身高尺上多出的一厘米。",
  },
  specs: [
    { label: "商品编号", value: "41532" },
    { label: "品牌", value: "纽崔莱 NUTRILITE" },
    { label: "产品名称", value: "纽崔莱小小未莱全能成长礼包" },
    { label: "净含量", value: "4 件套（行李箱×1、跳绳×1、身高尺×1、行李牌×1）" },
    { label: "产品类型", value: "儿童成长礼包（辅销产品）" },
    {
      label: "礼包内含",
      value:
        "16 寸儿童拉杆行李箱 1 个；计数跳绳手柄 1 付、负重球 1 对、长绳 1 条、说明书 1 份；身高尺 1 份、无痕粘钩 1 个；行李牌 1 个",
    },
    {
      label: "行李箱规格",
      value: "16 寸，23×32×47cm，自重约 3kg，360° 万向轮，拉杆 3 档调节",
    },
    { label: "跳绳规格", value: "手柄 14.5cm，有线 / 无绳两用，屏显计数" },
    { label: "身高尺规格", value: "1385×280mm，测量范围 60–180cm" },
    { label: "行李牌规格", value: "113×113mm，PVC 材质" },
    {
      label: "主要材质",
      value:
        "箱体 ABS/PC，里料 100% 聚酯纤维；跳绳手柄 ABS、亚克力、电子元件，绳子 PVC、钢丝；身高尺布面涤纶、边框松木",
    },
    {
      label: "执行标准",
      value:
        "GB/T 41002-2022；Q/310116GDZZ 036-2024；Q/310116GDZZ 035-2024；QB/T 1619-2018",
    },
    { label: "质保期", value: "1 年（行李箱、跳绳、身高尺、行李牌）" },
    {
      label: "使用方法",
      value:
        "行李箱拉杆可做 3 档高度调节；跳绳可在有线与无绳模式间切换；身高尺用无痕粘钩挂在平整墙面指定高度",
    },
    { label: "保存方法", value: "擦干后收纳于阴凉干燥处，避免暴晒与受潮" },
    { label: "官方定价", value: "¥392.00" },
  ],
  usage:
    "行李箱拉杆可做 3 档高度调节，推行时使用 360° 万向轮；跳绳可在有线与无绳模式间切换，计数手柄按说明书装取电池，电量低时屏显读数可能无法显示；身高尺用附带的 1 个无痕粘钩挂在平整墙面指定高度，布面可用笔书写记录。",
  storage:
    "行李箱使用后擦干箱体与轮子，收纳于阴凉干燥处，避免长时间暴晒；跳绳与身高尺卷起收好，计数手柄避免进水、受潮；身高尺卷回时沿原有折痕收拢，以免布面起皱。",
  warning:
    "内含绳索与小零件，3 岁以下婴幼儿不建议使用，儿童使用时应由成人看护；跳绳请避开灯具、吊扇与家具，留出足够活动空间；身高尺请确认粘钩粘牢后再悬挂，避免安装在潮湿、起皮或不平整的墙面；行李箱请勿超载或拖行上下楼梯，出现破损请停止使用。具体以包装及内含说明书标示为准。",
  suitableFor:
    "适合学龄前及学龄儿童在成人陪同下使用，用于日常出行、居家运动与身高记录；也适合作为成长礼物。",
  notSuitableFor:
    "3 岁以下婴幼儿不建议使用；身高尺不适合安装在潮湿、起皮或不平整的墙面。",
  skus: [
    {
      id: "amway-junior-grow-giftpack-41532",
      name: "全能成长礼包 4 件套",
      subtitle: "16 寸行李箱 + 跳绳 + 身高尺 + 行李牌",
      priceCny: 392,
      netContentText: "4 件套（行李箱×1、跳绳×1、身高尺×1、行李牌×1）",
      unitLabel: "件",
      maxPurchaseQty: 5,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41532",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

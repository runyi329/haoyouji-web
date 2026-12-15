import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40527_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40527";

export const amwayProduct40527: AmwayProduct = {
  key: "amway-product-40527",
  skuCode: "40527",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "抗老",
  name: "雅姿焕活乳液",
  shortName: "雅姿焕活乳液",
  subtitle: "保湿修护，焕现柔润弹韧",
  description:
    "以维生素E与角鲨烷为核心，搭配专利“宏邦奇亚”白奇亚籽提取物，以及枸杞、蓝莓、越桔三重浆果发酵的抗氧肌活酵素，帮助保湿修护、强韧屏障。轻盈柔润的乳液质地，好推开、易吸收，在洁面、柔肤水、精华之后作为日常护肤最后一步使用。",
  priceCny: 550,
  officialPriceCny: 550,
  salesText: "已售 2,552",
  collectionCount: 514,
  badges: ["24h 保湿", "维生素E", "角鲨烷"],
  galleryMode: "poster",
  theme: {
    forest: "#174a55",
    forestDeep: "#0e3540",
    green: "#2b8b92",
    greenSoft: "#e5f2f3",
    heroBg: "#f3fafb",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_40527_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 19 },
    (_, index) =>
      `${AMWAY_40527_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40527_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40527_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "护肤最后一步，留下一层柔润",
    description:
      "维生素E、角鲨烷与白奇亚籽协同，把保湿、修护与轻盈的肤感收进一瓶日常乳液。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "维生素E + 角鲨烷",
      description:
        "维生素E保湿补水、嫩肤亮颜，角鲨烷为天然植物提取，润养保湿、柔滑肌肤；官方资料称可带来 24 小时长效保湿。",
    },
    {
      icon: "leaf",
      title: "专利“宏邦奇亚”白奇亚籽",
      description:
        "白奇亚籽提取物侧重舒缓修护，以微脂囊技术包裹的白奇亚籽油帮助强韧保湿屏障；原料精选自纽崔莱农场的白奇亚籽，强调“从种子到肌肤”的品质溯源。",
    },
    {
      icon: "sparkles",
      title: "抗氧肌活酵素",
      description:
        "枸杞、蓝莓、越桔三重浆果发酵而成，官方资料称有助于激活自然抗氧化力，减缓肌肤老化进程。",
    },
  ],
  story: {
    kicker: "RENEWING RITUAL",
    title: "护肤最后一步，留住柔润",
    description:
      "清晨洁面之后，柔肤水与精华一层层铺好，再倒出一点乳液，从面部轻轻向上推到颈部。质地轻盈不厚重，推开后很快贴合肌肤，接着上妆也不用担心过于滋润。",
    note: "雅姿焕活乳液属于雅姿臻萃美肌系列，官方资料称其有助于满足 5 大屏障中的润养屏障需求；官方建议早上用乳液轻养、晚上换用质地更丰润的面霜，日间轻养、夜间润补。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "KEY FORMULA",
    title: "核心配方与实测",
    unit: "关键信息",
    note: "成分与实验数据整理自官方详情页；具体成分、含量及包装版本以实物标示为准。",
    items: [
      {
        label: "维生素E",
        value: "保湿补水",
        note: "指成分表中的生育酚，帮助嫩肤亮颜",
      },
      {
        label: "角鲨烷",
        value: "润养柔滑",
        note: "天然植物提取，润养保湿",
      },
      {
        label: "白奇亚籽",
        value: "专利品种",
        note: "美国发明专利，专利号 10,357,006",
      },
      {
        label: "抗氧肌活酵素",
        value: "三重浆果发酵",
        note: "枸杞、蓝莓、越桔",
      },
      {
        label: "24 小时",
        value: "长效保湿",
        note: "32 名 18–65 岁受试者使用 24 小时后，角质层含水量与空白对照组有显著差异",
      },
      {
        label: "功效实测",
        value: "4 项改善",
        note: "34 名 20–60 岁亚洲女性早晚各 1 次、连续 56 天：屏障 +17.78%、光泽 +8.39%、粗糙度 -7.48%、弹性 +15.99%",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A LIGHT DAILY LAYER",
    title: "把柔润，留在每天的护肤最后一步。",
    description: "早上轻盈一层，晚上交给面霜；日间轻养，夜间润补。",
  },
  specs: [
    { label: "商品编号", value: "40527" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿焕活乳液" },
    { label: "净含量", value: "120mL" },
    { label: "产品类型", value: "面部乳液（乳液类护肤品）" },
    {
      label: "核心成分",
      value:
        "维生素E（生育酚）、角鲨烷、白奇亚籽提取物、抗氧肌活酵素（枸杞、蓝莓、越桔三重浆果发酵）",
    },
    {
      label: "主要成分",
      value:
        "水、角鲨烷、1,3-丙二醇、辛酸/癸酸甘油三酯、白池花籽油、甘油、西班牙鼠尾草籽油、生育酚乙酸酯等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "取适量本品，在面部及颈部以向上推抹的方式轻柔抹匀",
    },
    {
      label: "使用顺序",
      value: "洁面、柔肤水、精华之后，作为日常护肤最后一步；早间使用后搭配防晒",
    },
    { label: "保存方法", value: "于干燥阴凉处储存，避免阳光直射" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2023231698" },
    { label: "产品标准号", value: "Q/ALZG 108" },
    { label: "官方定价", value: "¥550.00" },
  ],
  usage:
    "每日早晚于洁面、柔肤水、精华之后使用。取适量本品，在面部及颈部以向上推抹的方式轻柔抹匀；早间使用后请搭配防晒。官方建议早上用乳液轻养，晚上可换用质地更丰润的面霜。",
  storage: "于干燥阴凉处储存，避免阳光直射。生产批号及限期使用日期见包装。",
  warning:
    "仅限外用，避免直接接触眼睛。如有不适，请暂停使用；请置于儿童不易触及的地方。",
  suitableFor:
    "官方资料显示质地轻盈，适合多种肤质，油性肌肤使用也不易感觉油腻；25 岁以上有日常护肤与抗初老需求的人群均可使用。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时，请暂停使用。",
  skus: [
    {
      id: "amway-product-40527-120ml",
      name: "120mL 正装",
      subtitle: "维生素E + 角鲨烷 · 轻盈柔润",
      priceCny: 550,
      netContentText: "120mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40527",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

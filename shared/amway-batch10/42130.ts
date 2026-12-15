import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_42130_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/42130";

export const amwayProduct42130: AmwayProduct = {
  key: "amway-product-42130",
  skuCode: "42130",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "防晒",
  name: "雅姿多效轻透防晒乳",
  shortName: "多效轻透防晒乳",
  subtitle: "SPF50+ · PA++++，轻透日常防晒",
  description:
    "雅姿多效轻透防晒乳，官方昵称雅姿小蓝管。净含量50g，防晒指数标示为SPF50+、UVA防护等级为PA++++；采用水包油质地，搭配多重植萃成分，官方宣传覆盖UVA、UVB与可见光等波段。护肤后、化妆前均匀涂抹面部与颈部，长时间户外活动时注意及时补涂。",
  priceCny: 499,
  officialPriceCny: 499,
  salesText: "官网参考销量：902",
  collectionCount: 0,
  badges: ["SPF50+", "PA++++", "50g", "水包油质地"],
  galleryMode: "poster",
  theme: {
    forest: "#173f5b",
    forestDeep: "#102f46",
    green: "#3d87b9",
    greenSoft: "#e8f4fb",
    heroBg: "#f4faff",
  },
  galleryImages: Array.from(
    { length: 6 },
    (_, index) => `${AMWAY_42130_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 10 },
    (_, index) =>
      `${AMWAY_42130_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_42130_ASSET_BASE}/card.webp`,
  highlightsCopy: {
    kicker: "DAILY UV PROTECTION",
    title: "把防晒，放进出门前的准备",
    description:
      "SPF50+、PA++++与50g规格，结合水包油质地和植萃复配，构成雅姿小蓝管的官方产品信息。",
  },
  highlights: [
    {
      icon: "shield",
      title: "SPF50+ · PA++++",
      description:
        "包装与官方产品信息图分别标示SPF50+防晒指数和PA++++ UVA防护等级，实际防护表现与涂抹量、使用环境及补涂情况有关。",
    },
    {
      icon: "droplets",
      title: "水包油质地",
      description:
        "官方详情介绍水包油质地，强调清爽不闷肤与轻透肤感；这是产品质地说明，不代表所有肤质都不会出现不适。",
    },
    {
      icon: "leaf",
      title: "植萃复配与全光谱滤光",
      description:
        "官方介绍三重防御因子，包括凹缘金虎尾果提取物、黑莓叶提取物和石胡荽提取物，并搭配石榴等植萃；全光谱滤光宣传涵盖UVA、UVB与可见光等波段。",
    },
  ],
  story: {
    kicker: "PRODUCT STORY",
    title: "出门前的一步，也值得认真准备",
    description:
      "护肤之后、化妆之前，取适量防晒乳分点涂抹于面部与颈部，轻柔推开并等待吸收成膜，让日常防晒成为清晰的步骤。",
    note:
      "官方详情将小蓝管定位为户外长效防晒场景。本页依据产品信息图和包装标签整理50g规格、SPF50+、PA++++、使用与保存说明；不将同品牌其他防晒产品的色修、适用人群或注册信息混入本品。",
    captionLabel: "官方产品资料",
    captionNote:
      "以下图文整理自安利云购官方商品页。实验数据及宣传表述来自官方资料，实验条件与个人实际使用效果可能不同；实际包装、完整配料及使用要求以包装标示为准。",
  },
  facts: {
    kicker: "PRODUCT INFORMATION",
    title: "防晒标示与产品规格",
    unit: "产品标示与配方",
    note:
      "本品为防晒乳，官方详情未提供营养成分表；以下整理真实防晒标示、配方与规格，不代表营养摄入数据。实验说明不能直接等同于人体使用效果，具体以包装标示为准。",
    items: [
      { label: "SPF50+", value: "UVB防护标示", note: "包装与官方产品信息图标示" },
      { label: "PA++++", value: "UVA防护等级", note: "包装与官方产品信息图标示" },
      { label: "净含量", value: "50g", note: "中文产品标签标示" },
      { label: "质地", value: "水包油", note: "官方详情页标示，强调清爽与轻透肤感" },
      {
        label: "三重防御因子",
        value: "植萃复配",
        note: "凹缘金虎尾果提取物、黑莓叶提取物、石胡荽提取物；见官方详情注释",
      },
      {
        label: "全光谱滤光",
        value: "多波段防护宣传",
        note: "官方资料涵盖UVA、UVB与可见光等波段，实际防护依使用情况而定",
      },
    ],
  },
  notice: {
    kicker: "BEFORE USE",
    title: "使用须知",
    description: "使用顺序、保存条件及标签注意事项，请按包装标示执行。",
    usageTitle: "怎么涂",
    storageTitle: "怎么存",
    warningTitle: "使用注意",
  },
  closing: {
    kicker: "READY FOR THE DAY",
    title: "护肤之后，防晒再出门。",
    description:
      "把用量、均匀涂抹与及时补涂做好，让50g的小蓝管融入每天出门前的准备。",
  },
  specs: [
    { label: "商品编号", value: "42130" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿多效轻透防晒乳" },
    { label: "官方昵称", value: "雅姿小蓝管" },
    { label: "净含量", value: "50g" },
    { label: "产品类型", value: "防晒乳（化妆品）；具体分类以包装标示为准" },
    { label: "防晒指数", value: "SPF50+" },
    { label: "UVA防护等级", value: "PA++++" },
    { label: "质地", value: "水包油" },
    {
      label: "主要成分",
      value: "水、丁二醇、甘油、酒精、异壬酸异壬酯、C20-22醇等；完整配料以包装标示为准",
    },
    {
      label: "官方介绍植萃成分",
      value: "凹缘金虎尾果提取物、黑莓叶提取物、石胡荽提取物等；完整配料及含量以包装标示为准",
    },
    {
      label: "使用方法",
      value: "每日白天，在任何日间保养品之后、化妆之前，均匀涂抹于面部和颈部肌肤",
    },
    { label: "保存方法", value: "避光、室温存放" },
    { label: "使用期限", value: "请在包装标示指定日期前使用" },
    { label: "不适宜人群", value: "包装及官方详情未标示具体不适宜人群；具体以包装标示为准" },
    { label: "官方定价", value: "¥499.00" },
  ],
  usage:
    "每日白天，在任何日间保养品之后、化妆之前，取适量防晒乳，分别点涂于两颊、额头、鼻子、下巴等部位，再轻柔推开抹匀面部与颈部，等待吸收成膜；官方图示取用量约为1元硬币大小。长时间户外活动、出汗或游泳后，建议及时补涂。",
  storage: "避光、室温存放。使用后保持容器清洁，并在包装标示指定日期前使用。",
  warning:
    "避免直接接触眼睛，如有不慎入眼，立即用水冲洗。使用中如有不适，请暂停使用；请置于儿童不易触及的地方。长时间户外活动仍应结合遮阳措施并及时补涂。",
  suitableFor:
    "有日常防晒需求、希望参考SPF50+与PA++++标示选择防晒乳的用户；实际适用情况请结合包装标示和个人使用情况确认。",
  notSuitableFor:
    "包装及官方详情未标示具体不适宜人群。对产品成分或使用感受存在疑虑时，请先核对完整配料并咨询专业人士，不以无标示等同于无使用限制。",
  skus: [
    {
      id: "amway-product-42130-50g",
      name: "50g 正装",
      subtitle: "雅姿小蓝管 · SPF50+ · PA++++",
      priceCny: 499,
      netContentText: "50g",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=42130",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH10_PREVIEW_AUTHORIZATION_NOTE,
  },
};

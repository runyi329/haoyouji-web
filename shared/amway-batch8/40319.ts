import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_40319_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/40319";

export const amwayProduct40319: AmwayProduct = {
  key: "amway-product-40319",
  skuCode: "40319",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "眼部护理",
  name: "雅姿®金粹焕能眼霜",
  shortName: "金粹焕能眼霜",
  subtitle: "栀子花精萃，紧致眼周",
  description:
    "以珍稀栀子花干细胞精萃与多种活性成分组成配方，围绕眼周的紧致、细纹与润泽做日常护理。粉色乳霜质地细腻柔润，易涂好延展，在精华之后、面霜之前取适量点涂眼周。",
  priceCny: 898,
  officialPriceCny: 898,
  salesText: "已售 2,845",
  collectionCount: 3114,
  badges: ["栀子花精萃", "细胞动能科技", "细腻柔润"],
  galleryMode: "poster",
  theme: {
    forest: "#6d4f1c",
    forestDeep: "#3a2a10",
    green: "#b78a3e",
    greenSoft: "#f3e7d2",
    heroBg: "#fdfaf3",
  },
  galleryImages: Array.from(
    { length: 5 },
    (_, index) => `${AMWAY_40319_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 11 },
    (_, index) =>
      `${AMWAY_40319_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_40319_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_40319_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY SUPREME LX",
    title: "从细胞能量，照顾眼周",
    description:
      "眼周肌肤相对较薄，对能量变化更敏感。这支眼霜把栀子花干细胞精萃与多种活性成分放在同一瓶里，把紧致、细纹与润泽交给每天的两次点涂。",
  },
  highlights: [
    {
      icon: "leaf",
      title: "栀子花干细胞精萃",
      description:
        "官方资料称，栀子花干细胞精萃有助提升线粒体能量代谢；成分表中对应栀子（GARDENIA FLORIDA）花提取物。",
    },
    {
      icon: "sparkles",
      title: "前沿细胞动能科技",
      description:
        "配方中另含针叶樱桃提取物、卵磷脂、菠菜叶提取物、红景天根提取物与肌肽等多种活性成分，帮助焕活眼周肌底活力。",
    },
    {
      icon: "droplets",
      title: "滋养奢润，细腻柔润",
      description:
        "粉色乳霜质地细腻柔润，易涂好延展；取适量点涂眼周，配合由内眼角向外眼角的轻柔提拉，帮助吸收。",
    },
  ],
  story: {
    kicker: "SUPREME LX EYE CARE",
    title: "绽放「睛」彩，眸若新生",
    description:
      "金色瓶身与黑色瓶盖相扣，官方主图让这支眼霜与白色栀子花同框。产品名中的「金」，指包装设计中使用的金色元素；栀子花，则是配方里的核心植物来源。",
    note: "眼周肌肤相对较薄，往往更早显露出暗沉、松弛与细纹。金粹焕能眼霜以栀子花干细胞精萃与多种活性成分组成配方，搭配细腻柔润的质地，把紧致、细纹与润泽的日常护理收进 15mL 的一瓶。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与用法",
    unit: "关键信息",
    note: "成分、规格与使用信息整理自官方详情页与包装标示；具体配方版本以实物标示为准。",
    items: [
      {
        label: "核心成分",
        value: "栀子花干细胞精萃",
        note: "成分表中为栀子（GARDENIA FLORIDA）花提取物",
      },
      {
        label: "复配成分",
        value: "多种活性成分",
        note: "针叶樱桃提取物、卵磷脂、菠菜叶提取物、红景天根提取物、肌肽等",
      },
      { label: "净含量", value: "15mL", note: "官方规格标示" },
      { label: "质地", value: "细腻柔润", note: "粉色乳霜，易涂好延展" },
      { label: "使用步骤", value: "精华之后、面霜之前", note: "早间最后一步搭配防晒" },
      {
        label: "连续使用 14 天",
        value: "眼周弹性、紧致与细纹",
        note: "官方资料显示有改善，效果因人而异",
      },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、按摩手法、保存条件与注意事项，建议先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "EYE CONTOUR CARE",
    title: "让眼周，留住神采。",
    description:
      "每天早晚各一次，取适量点涂、轻轻提拉，把紧致与柔润留给眼周。",
  },
  specs: [
    { label: "商品编号", value: "40319" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿®金粹焕能眼霜" },
    { label: "净含量", value: "15mL" },
    { label: "产品类型", value: "眼霜" },
    {
      label: "主要成分",
      value:
        "水、甘油、牛油果树果脂、角鲨烷、菠菜叶提取物、栀子花提取物、红景天根提取物、肌肽、透明质酸钠等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value:
        "早晚洁面、柔肤水、肌底液、精华之后，取适量点涂眼周，由内眼角向外眼角轻柔提拉至吸收",
    },
    {
      label: "使用顺序",
      value: "精华之后、面霜之前；早间最后一步搭配防晒",
    },
    { label: "保存方法", value: "置于阴凉干燥处，避免阳光直射" },
    {
      label: "注意事项",
      value: "避免直接接触眼睛；如有不适，请暂停使用；请置于儿童不易触及的地方",
    },
    { label: "官方定价", value: "¥898.00" },
  ],
  usage:
    "早晚使用。按官方推荐顺序，卸妆、洁面、柔肤水、肌底液、精华之后，取适量眼霜点涂于眼周，再由内眼角向外眼角轻柔提拉至吸收，之后使用乳霜；早间最后一步搭配防晒。官方另附 5 分钟按摩手法：先提拉眉骨、放松眼周肌肉群；再按下眼皮从外到内、上眼皮从内到外画圈按摩；最后以中指与无名指轻抚上下眼皮，由内眼角向外眼角滑动提拉。",
  storage:
    "请将产品置于阴凉干燥处，避免阳光直射；使用后旋紧瓶盖。",
  warning:
    "仅限外用，避免直接接触眼睛。如有不适，请暂停使用；如敏感问题反复严重，请先咨询医生再选择护肤品。请置于儿童不易触及的地方。",
  suitableFor:
    "官方资料显示敏感肌适用，适合有紧致眼周、淡化眼纹等需求的不同年龄段女性。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；眼周肌肤有破损、红肿或明显不适时请暂停使用。",
  skus: [
    {
      id: "amway-product-40319-15ml",
      name: "15mL 正装",
      subtitle: "栀子花精萃 · 细腻柔润",
      priceCny: 898,
      netContentText: "15mL",
      unitLabel: "件",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=40319",
    collectedAt: "2026-12-15",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH8_PREVIEW_AUTHORIZATION_NOTE,
  },
};

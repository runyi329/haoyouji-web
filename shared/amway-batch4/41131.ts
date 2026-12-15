import type { AmwayProduct } from "../amway-products";
import { AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE } from "./shared";

const AMWAY_41131_ASSET_BASE =
  "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-official/amway/41131";

export const amwayToner41131: AmwayProduct = {
  key: "amway-toner-41131",
  skuCode: "41131",
  status: "preview",
  brand: "雅姿",
  brandEn: "ARTISTRY",
  category: "补水",
  name: "雅姿水润保湿精粹水",
  shortName: "水润保湿精粹水",
  subtitle: "精粹润养，24小时保湿",
  description:
    "以皱波角叉菜提取物与复合保湿因子为核心，搭配挪威峡湾纯净水源，轻透水感质地清爽易吸收，帮助调理肌肤、轻柔补水，并保持 24 小时长效保湿。洁面后倒于掌心或浸透化妆棉，轻轻拍遍面部及颈部，作为日常护肤的第一步。",
  priceCny: 295,
  officialPriceCny: 295,
  salesText: "已售 9,815",
  collectionCount: 1700,
  badges: ["24小时保湿", "皱波角叉菜", "200mL"],
  galleryMode: "poster",
  theme: {
    forest: "#1f5a66",
    forestDeep: "#123c46",
    green: "#5aa3ae",
    greenSoft: "#e6f3f4",
    heroBg: "#f5fbfb",
  },
  galleryImages: Array.from(
    { length: 13 },
    (_, index) => `${AMWAY_41131_ASSET_BASE}/gallery-${index + 1}.webp`
  ),
  detailImages: Array.from(
    { length: 9 },
    (_, index) =>
      `${AMWAY_41131_ASSET_BASE}/detail-${String(index + 1).padStart(2, "0")}.webp`
  ),
  cardImage: `${AMWAY_41131_ASSET_BASE}/card.webp`,
  listImage: `${AMWAY_41131_ASSET_BASE}/list-official.webp`,
  highlightsCopy: {
    kicker: "WHY ARTISTRY",
    title: "精粹润养，24 小时保湿",
    description:
      "洁面后的第一步补水，以皱波角叉菜与复合保湿因子，把水润留在肌肤里。",
  },
  highlights: [
    {
      icon: "droplets",
      title: "24 小时长效保湿",
      description:
        "24 小时肌肤表现测试由 32 位测试者参与；一次使用后肌肤水润度 +91.87%，数据来自第三方评估，实际效果因人而异。",
    },
    {
      icon: "leaf",
      title: "皱波角叉菜 + 复合保湿因子",
      description:
        "皱波角叉菜提取物帮助保持肌肤水润；复合保湿因子由甘油、尿素、PCA 钠、海藻糖、透明质酸钠与聚季铵盐-51 复配，协同保湿。",
    },
    {
      icon: "sparkles",
      title: "轻透质地，清爽易吸收",
      description:
        "水感质地，倒在掌心或浸透化妆棉后轻拍上脸，清爽易吸收，为后续护肤打底。",
    },
  ],
  story: {
    kicker: "HYDRATION FIRST",
    title: "洁面之后，先把水补进去",
    description:
      "洁面后的第一步，把精粹水倒于掌心或浸透化妆棉，轻轻拍遍面部与颈部；水感质地铺开，留下清爽的水润感。",
    note: "精粹水处在洁面与精华之间，负责调理肌肤、轻柔补水。皱波角叉菜与复合保湿因子协同，让这一步不只是打湿脸，而是为后续的保湿与精华护理做准备。",
    captionLabel: "官方产品资料",
    captionNote: "以下图文整理自安利云购官方商品页，实际包装以到货实物为准。",
  },
  facts: {
    kicker: "CORE FORMULA",
    title: "核心配方与保湿数据",
    unit: "关键信息",
    note: "成分与数据整理自官方详情页及包装标示；24 小时保湿与百分比数据来自第三方评估，实际效果因人而异。",
    items: [
      { label: "保湿明星", value: "皱波角叉菜", note: "提取物，帮助保持肌肤水润" },
      {
        label: "复合保湿因子",
        value: "6 重复配",
        note: "甘油、尿素、PCA 钠、海藻糖、透明质酸钠、聚季铵盐-51",
      },
      { label: "水源", value: "挪威峡湾", note: "纯净水源，焕发肌肤水嫩光泽" },
      { label: "保湿时长", value: "24 小时", note: "第三方评估，32 位测试者参与" },
      { label: "一次使用", value: "+91.87%", note: "肌肤水润度，30 分钟后仪器评估" },
      { label: "净含量", value: "200mL", note: "瓶装，银色瓶盖" },
    ],
  },
  notice: {
    kicker: "BEFORE YOU BUY",
    title: "购买须知",
    description: "使用顺序、储存条件与注意事项，请先确认。",
    usageTitle: "怎么用",
    storageTitle: "怎么存",
    warningTitle: "谁要注意",
  },
  closing: {
    kicker: "A WATERFUL START",
    title: "把补水，放在护肤的第一步。",
    description: "从洁面后的这一步开始，让肌肤在日常护理里保持水润与柔软。",
  },
  specs: [
    { label: "商品编号", value: "41131" },
    { label: "品牌", value: "雅姿 ARTISTRY" },
    { label: "产品名称", value: "雅姿水润保湿精粹水" },
    { label: "净含量", value: "200mL" },
    { label: "产品类型", value: "化妆水（保湿精粹水）" },
    {
      label: "核心成分",
      value:
        "水、甘油、丁二醇、皱波角叉菜提取物、透明质酸钠、海藻糖等；完整成分以包装标示为准",
    },
    {
      label: "使用方法",
      value: "洁面后，取适量倒于化妆棉或手心，轻柔拍打于面部及颈部，避开眼周区域",
    },
    { label: "保存方法", value: "避免阳光直射，存放于阴凉处" },
    { label: "包装", value: "绿色环保包装（官方焕新升级）" },
    { label: "产品执行的标准编号", value: "粤G妆网备字2023017568" },
    { label: "产品标准号", value: "Q/ALZG 21" },
    { label: "生产许可证号", value: "粤妆20160506" },
    { label: "产地", value: "广东" },
    { label: "官方定价", value: "¥295.00" },
  ],
  usage:
    "洁面后，取适量本品倒于化妆棉上或手上，轻柔拍打于面部及颈部，避开眼周区域。",
  storage: "请避免阳光直射，存放于阴凉处。",
  warning:
    "仅限外用，避免直接接触眼睛；如有不适，请暂停使用。请置于儿童不易触及的地方。",
  suitableFor:
    "适合关注肌肤干燥、紧绷、粗糙、内干外油或浮粉卡粉等状态，希望日常补水保湿的人群。",
  notSuitableFor:
    "对本品任何成分过敏者慎用；肌肤有破损、红肿或明显不适时请暂停使用；眼周区域请避开。",
  skus: [
    {
      id: "amway-toner-41131-200ml",
      name: "200mL 正装",
      subtitle: "24小时保湿 · 轻透质地",
      priceCny: 295,
      netContentText: "200mL",
      unitLabel: "瓶",
      maxPurchaseQty: 10,
      active: true,
    },
  ],
  source: {
    label: "安利云购官方商品页",
    url: "https://mall.amway.com.cn/productDetail?skuCode=41131",
    collectedAt: "2026-12-14",
    authorizationStatus: "preview_only",
    authorizationNote: AMWAY_BATCH4_PREVIEW_AUTHORIZATION_NOTE,
  },
};
